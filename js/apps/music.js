// 音乐：导入文件 / 添加链接 / 播放。
// 修复要点：曲目名与链接转义、链接协议白名单（javascript: 等不进 DOM）；
// 播放竞态用代次令牌（连点只认最后一次，旧曲 onended 不串下一首）；
// 当前曲按稳定 id 跟踪；到上限拒绝新增不静默删；IDB 读失败不整表覆盖。
var _pcurTrack = null;   // 当前曲 id（字符串），不再是下标
var _pAudio = null;
var _pPlayGen = 0;
var _P_MUSIC_CAP = 100;
function _pmEsc2(t) {
  return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function _pmArg(t) {
  return encodeURIComponent(String(t)).replace(/'/g, '%27').replace(/"/g, '%22');
}
async function _pmList() {
  try {
    var v = await idbGet('pent_music');
    if (v == null) return [];
    return Array.isArray(v) ? v : null;
  } catch (e) { return null; }
}
function _pmId(t, seen) {
  var base;
  if (t && (typeof t.id === 'string' || typeof t.id === 'number') && String(t.id)) base = 'id:' + t.id;
  else {
    var s = String((t && (t.src || t.data)) || '');
    var h = 5381, step = Math.max(1, Math.floor(s.length / 512));
    for (var i = 0; i < s.length; i += step) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    base = 'trk:' + ((t && t.time) || '') + ':' + ((t && t.name) || '') + ':' + s.length + '.' + h.toString(36);
  }
  if (seen) {
    var n = (seen[base] = (seen[base] || 0) + 1);
    if (n > 1) base += '#' + n;
  }
  return base;
}
function _pmIds(a) { var seen = {}; return a.map(function (t) { return _pmId(t, seen); }); }
function _pmFind(a, id) {
  var idx = _pmIds(a).indexOf(String(id));
  if (idx < 0 && typeof id === 'number' && a[id]) idx = id;
  return idx;
}
// 只允许 http(s) / data:audio|video / blob: 进播放器与外链
function _pmSafeSrc(src) {
  if (typeof src !== 'string' || !src) return '';
  if (/^https?:\/\//i.test(src) || /^blob:/i.test(src)) return src;
  if (/^data:(audio|video)\/[a-z0-9.+-]+[;,]/i.test(src)) return src;
  return '';
}
// 内嵌播放器只认已知平台域名，防存量/导入数据塞任意 iframe
function _pmEmbedSrc(t) {
  var src = _pmSafeSrc(t && t.src);
  if (!src) return '';
  var ok = {
    netease: /^https:\/\/music\.163\.com\//i,
    qqmusic: /^https:\/\/i\.y\.qq\.com\//i,
    bilibili: /^https:\/\/player\.bilibili\.com\//i,
    youtube: /^https:\/\/(www\.)?youtube(-nocookie)?\.com\/embed\//i
  }[t.type];
  return ok && ok.test(src) ? src : '';
}
function _pmReadFail() {
  pnotify({ title: '读取失败', text: '音乐数据没读出来，已取消操作（不会覆盖原数据）', icon: '⚠️' });
}
async function prMusicLegacy() {
  var el = document.getElementById('pvueMusicHost') || document.getElementById('paMusicB'); if (!el) return;
  var a = await _pmList();
  if (!a) {
    PUI.setHTML(el, '<div style="color:#888;text-align:center;padding:40px">⚠️ 音乐读取失败<br>' +
      '<button class="pent-btn" style="margin-top:12px" onclick="prMusic()">重试</button></div>', 'music');
    return;
  }
  var ids = _pmIds(a);
  var h = '<div style="display:flex;gap:8px;margin-bottom:12px">' +
    '<button class="pent-btn" onclick="paddMusic()" style="flex:1">🎵 导入音乐</button>' +
    '<button class="pent-btn" onclick="paddMusicURL()" style="flex:1">🔗 添加链接</button></div>';
  if (typeof window.plistenBarHtml === 'function') h += '<div id="pmListenBarWrap">' + window.plistenBarHtml('pmListenBar') + '</div>';
  if (a.length) {
    var _mq = String(window._pmSearch || '').trim().toLowerCase();
    h += '<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">'
      + '<input id="pmSearchInput" type="text" placeholder="🔍 搜曲名" value="' + _pmEsc2(window._pmSearch || '') + '" oninput="window._pmSearch=this.value;var p=this.selectionStart;prMusic().then(function(){var e=document.getElementById(\'pmSearchInput\');if(e){e.focus();try{e.setSelectionRange(p,p)}catch(x){}}})" style="flex:1;padding:8px 12px;border-radius:16px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:#fff;font-size:14px;outline:none;box-sizing:border-box">'
      + '<span style="font-size:12px;color:#888;white-space:nowrap">' + a.length + ' / ' + _P_MUSIC_CAP + ' 首</span></div>';
    var _shown = 0;
    a.forEach(function (t, i) {
      if (_mq && String((t && t.name) || '').toLowerCase().indexOf(_mq) < 0) return;
      _shown++;
      var isV = /\.(mp4|webm|mov|mkv|avi)$/i.test((t && t.name) || '');
      var badge = ({ netease: '🎶', qqmusic: '🎶', kugou: '🎶', kuwo: '🎶', bilibili: '🎬', youtube: '🎬', douyin: '🎬', direct: '🌐' })[t && t.type] ||
        (t && t.src ? '🌐' : '📁');
      var _playing = _pcurTrack === ids[i];
      h += '<div class="list-item" style="' + (_playing ? 'background:rgba(7,193,96,.18);border-radius:10px' : '') + '" onclick="pplayTrack(decodeURIComponent(\'' + _pmArg(ids[i]) + '\'))">' +
        '<span>' + (_playing ? '🎧' : isV ? '🎬' : '🎵') + '</span>' +
        '<span style="flex:1;word-break:break-all">' + _pmEsc2(t && t.name) + '</span>' +
        '<span style="font-size:11px;color:#888">' + badge + '</span>' +
        '<span onclick="event.stopPropagation();pdelTrack(decodeURIComponent(\'' + _pmArg(ids[i]) + '\'))" style="cursor:pointer;color:#ff3b30;padding:4px">✕</span></div>';
    });
    if (!_shown) h += '<div style="color:#888;text-align:center;padding:24px">没找到这首 🔍</div>';
    h += '<div style="margin-top:8px"><button class="pent-btn" onclick="pshuffleAll()" style="width:100%">🔀 随机播放全部</button></div>';
  } else {
    h += '<div style="color:#888;text-align:center;padding:40px">🎵<br>导入 MP3/MP4 或添加在线链接</div>';
  }
  h += '<div id="pmPlayer" style="margin-top:12px;display:none;background:rgba(255,255,255,.05);border-radius:12px;padding:12px">' +
    '<div id="pmNow" style="font-size:14px;color:#fff;text-align:center;margin-bottom:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></div>' +
    '<div id="pmVid" style="display:none;width:100%;aspect-ratio:16/9;background:#000;border-radius:8px;overflow:hidden;margin-bottom:8px"></div>' +
    '<div style="display:flex;align-items:center;gap:12px"><input type="range" id="pmSeek" min="0" max="100" value="0" style="flex:1;accent-color:#07c160" oninput="pseek(this.value)">' +
    '<span id="pmTime" style="font-size:11px;color:#888;min-width:80px;text-align:right">0:00 / 0:00</span></div>' +
    '<div style="display:flex;justify-content:center;gap:20px;margin-top:8px">' +
    '<button onclick="pprevTrack()" class="pent-btn">⏮</button>' +
    '<button onclick="ptogglePlay()" class="pent-btn" id="pmPlayBtn">▶️</button>' +
    '<button onclick="pnextTrack()" class="pent-btn">⏭</button>' +
    '<button onclick="pmCycleMode()" class="pent-btn" id="pmModeBtn" title="播放模式">' + pmModeLabel() + '</button></div></div>';
  PUI.setHTML(el, h, 'music');
  if (_pcurTrack !== null) prenderPlayer();
}
async function _pmAdd(item) {
  var a = await _pmList();
  if (!a) { _pmReadFail(); return false; }
  if (a.length >= _P_MUSIC_CAP) {
    pnotify({ title: '🎵 曲库已满', text: '最多 ' + _P_MUSIC_CAP + ' 首，先删几首再添加', icon: '⚠️' });
    return false;
  }
  var _dup = a.some(function (t) {
    return (item.src && t.src && t.src === item.src) || (item.size && t.size === item.size && t.name === item.name);
  });
  if (_dup) { pnotify({ title: '🎵 已经有了', text: '这首已在曲库里，不重复添加', icon: '🎵' }); return false; }
  item.id = 'mu_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  a.unshift(item);
  try { await idbPut('pent_music', a); } catch (e) {
    pnotify({ title: '存储失败', text: '文件太大，请尝试更小的文件', icon: '⚠️' });
    return false;
  }
  return true;
}
function paddMusic() {
  var inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'audio/*,video/*';
  inp.onchange = function () {
    var f = inp.files && inp.files[0]; if (!f) return;
    if (f.size > 200 * 1024 * 1024) { pnotify({ title: '文件过大', text: '不能超过 200MB', icon: '⚠️' }); return; }
    pnotify({ title: '⏳ 导入中...', text: f.name, icon: '🎵' });
    var r = new FileReader();
    r.onerror = function () { pnotify({ title: '读取文件失败', icon: '⚠️' }); };
    r.onload = async function (e) {
      if (await _pmAdd({ name: f.name, size: f.size, data: e.target.result, src: '', time: Date.now() })) {
        prMusic();
        pnotify({ title: '🎵 已导入', text: f.name, icon: '🎵' });
      }
    };
    r.readAsDataURL(f);
  };
  inp.click();
}
function paddMusicURL() {
  var url = prompt('粘贴链接（网易云·QQ音乐·酷狗·酷我·B站·YouTube·抖音·直链）:');
  if (!url || !url.trim()) return;
  url = url.trim();
  if (!/^https?:\/\//i.test(url)) {
    pnotify({ title: '🔗 链接不合法', text: '只支持 http/https 链接', icon: '⚠️' });
    return;
  }
  var name = '', type = '', src = '';
  var m163 = url.match(/music\.163\.com.*[?&;]id=(\d+)/i);
  var mQQ = url.match(/y\.qq\.com.*song(?:Detail|id)[=/](\w+)/i) || url.match(/i\.y\.qq\.com.*songmid=(\w+)/i);
  var mKG = url.match(/kugou\.com.*[?&;]hash=([A-F0-9]+)/i) || url.match(/t\d\.kugou\.com\/(\w+)/i);
  var mKW = url.match(/kuwo\.cn\/play_detail\/(\d+)/i) || url.match(/kuwo\.com.*(?:rid|musicid)=(\d+)/i);
  var mBili = url.match(/bilibili\.com\/video\/(BV\w+)/i) || url.match(/b23\.tv\/(\w+)/i);
  var mYT = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/i);
  var mDY = url.match(/douyin\.com\/video\/(\d+)/i) || url.match(/v\.douyin\.com\/(\w+)/i);
  if (m163) { name = '🎶 网易云 #' + m163[1]; type = 'netease'; src = 'https://music.163.com/outchain/player?type=2&id=' + m163[1] + '&auto=0&height=66'; }
  else if (mQQ) { name = '🎶 QQ音乐 ' + mQQ[1]; type = 'qqmusic'; src = 'https://i.y.qq.com/v8/playsong.html?songmid=' + mQQ[1] + '&source=yqq'; }
  else if (mKG) { name = '🎶 酷狗 ' + mKG[1]; type = 'kugou'; src = 'https://www.kugou.com/song/#hash=' + mKG[1]; }
  else if (mKW) { name = '🎶 酷我 ' + mKW[1]; type = 'kuwo'; src = 'https://www.kuwo.cn/play_detail/' + mKW[1]; }
  else if (mBili) { name = '🎬 B站 ' + mBili[1]; type = 'bilibili'; src = 'https://player.bilibili.com/player.html?bvid=' + mBili[1] + '&autoplay=0'; }
  else if (mYT) { name = '🎬 YouTube ' + mYT[1]; type = 'youtube'; src = 'https://www.youtube.com/embed/' + mYT[1]; }
  else if (mDY) { name = '🎬 抖音 ' + mDY[1]; type = 'douyin'; src = url; }
  else {
    try { name = decodeURIComponent(url.split('/').pop().split('?')[0]) || '在线资源'; }
    catch (e) { name = url.split('/').pop().split('?')[0] || '在线资源'; }
    if (!/\.(mp3|wav|ogg|flac|aac|m4a|mp4|webm|mov|mkv|avi|wmv|flv)$/i.test(name)) name += '.mp3';
    type = 'direct'; src = url;
  }
  _pmAdd({ name: name, size: 0, data: '', src: src, type: type, time: Date.now() }).then(function (ok) {
    if (!ok) return;
    prMusic();
    var icons = { netease: '🎶', qqmusic: '🎶', kugou: '🎶', kuwo: '🎶', bilibili: '🎬', youtube: '🎬', douyin: '🎬', direct: '🎵' };
    pnotify({ title: '🔗 已添加', text: name, icon: icons[type] || '🎵' });
  });
}
async function pdelTrack(id) {
  var a = await _pmList();
  if (!a) { _pmReadFail(); return; }
  var i = _pmFind(a, id);
  if (i < 0) return;
  var removedId = _pmIds(a)[i];
  var removed = a[i];
  a.splice(i, 1);
  try { await idbPut('pent_music', a); } catch (e) { pnotify({ title: '删除失败', icon: '⚠️' }); return; }
  if (_pcurTrack === removedId) { _pPlayGen++; pstop(); _pcurTrack = null; if (typeof window.plistenStop === 'function') window.plistenStop(); }
  prMusic();
  if (typeof window.pUndoToast === 'function') window.pUndoToast('已删除《' + String(removed.name || '').slice(0, 20) + '》', async function () {
    var cur = await _pmList(); if (!cur) return;
    cur.splice(Math.min(i, cur.length), 0, removed);
    try { await idbPut('pent_music', cur); } catch (e) { return; }
    prMusic();
  });
}
async function pplayTrack(id) {
  var gen = ++_pPlayGen;
  var a = await _pmList();
  if (gen !== _pPlayGen) return;   // 连点：旧请求不覆盖新选择
  if (!a) { _pmReadFail(); return; }
  var i = _pmFind(a, id);
  var t = i >= 0 ? a[i] : null;
  if (!t) { pnotify({ title: '🎵 这首已不存在', icon: '⚠️' }); return; }
  _pcurTrack = _pmIds(a)[i];
  pstop();
  var vid = document.getElementById('pmVid');
  var playBtn = document.getElementById('pmPlayBtn');
  if (!vid) return;
  var vt = t.type || '';
  function showEmbed(heightStyle, allowFull) {
    var src = _pmEmbedSrc(t);
    if (!src) { showExternal(); return; }
    vid.style.display = 'block';
    vid.innerHTML = '<iframe src="' + _pmEsc2(src) + '" title="播放器" width="100%" ' + heightStyle +
      ' frameborder="0" referrerpolicy="strict-origin-when-cross-origin"' +
      ' sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"' +
      (allowFull ? ' allowfullscreen' : '') + '></iframe>';
    _pAudio = null;
    if (playBtn) playBtn.textContent = '▶️';
  }
  function showExternal() {
    var src = _pmSafeSrc(t.src);
    vid.style.display = 'block';
    vid.innerHTML = '<div style="text-align:center;padding:20px;color:#aaa">' +
      '<div style="font-size:48px;margin-bottom:12px">🔗</div>' +
      '<div style="margin-bottom:8px">' + _pmEsc2(t.name) + '</div>' +
      (src ? '<a href="' + _pmEsc2(src) + '" target="_blank" rel="noopener noreferrer" ' +
        'style="color:#007aff;font-size:14px;padding:8px 24px;border:1px solid #007aff;border-radius:20px;text-decoration:none">📥 在浏览器中打开</a>'
        : '<div>链接不合法，无法打开</div>') + '</div>';
    _pAudio = null;
    if (playBtn) playBtn.textContent = '▶️';
  }
  if (vt === 'netease' || vt === 'qqmusic') {
    showEmbed('height="66" style="border-radius:8px"', false);
  } else if (vt === 'bilibili' || vt === 'youtube') {
    showEmbed('style="aspect-ratio:16/9;border-radius:8px"', true);
  } else if (vt === 'kugou' || vt === 'kuwo' || vt === 'douyin') {
    showExternal();
  } else {
    var src = _pmSafeSrc(t.src) || _pmSafeSrc(t.data);
    if (!src) { showExternal(); prenderPlayer(); return; }
    var isV = /\.(mp4|webm|mov|mkv|avi)$/i.test(t.name || '');
    if (isV) {
      vid.style.display = 'block';
      vid.innerHTML = '<video id="pmVideo" src="' + _pmEsc2(src) + '" style="width:100%;height:100%;object-fit:contain" controls></video>';
      _pAudio = document.getElementById('pmVideo');
      if (_pAudio) {
        _pAudio.ontimeupdate = function () { if (gen === _pPlayGen) { pvtimeupdate(); if (typeof window.plistenTick === 'function' && _pAudio) window.plistenTick(_pAudio.currentTime, _pAudio.duration); } };
        _pAudio.onended = function () { if (gen === _pPlayGen) pmOnEnded(); };
      }
    } else {
      vid.style.display = 'none';
      vid.innerHTML = '';
      _pAudio = new Audio(src);
      _pAudio.ontimeupdate = function () {
        if (gen !== _pPlayGen || !_pAudio) return;
        var s = document.getElementById('pmSeek');
        var tm = document.getElementById('pmTime');
        if (s) s.value = _pAudio.duration ? _pAudio.currentTime / _pAudio.duration * 100 : 0;
        if (tm) tm.textContent = pft(_pAudio.currentTime) + ' / ' + pft(_pAudio.duration);
        if (typeof window.plistenTick === 'function') window.plistenTick(_pAudio.currentTime, _pAudio.duration);
      };
      _pAudio.onended = function () { if (gen === _pPlayGen) pmOnEnded(); };
      var pr = _pAudio.play();
      if (pr && pr.catch) pr.catch(function () {
        if (gen === _pPlayGen && playBtn) playBtn.textContent = '▶️';
      });
    }
    if (playBtn) playBtn.textContent = '⏸';
  }
  prenderPlayer();
  if (typeof window.plistenStart === 'function') window.plistenStart(t.name || '未知歌曲', 'music');
}
function pmMode() {
  try { var m = PStore.ls.getRaw('pent_music_mode'); return (m === 'shuffle' || m === 'loop1') ? m : 'seq'; } catch (e) { return 'seq'; }
}
function pmModeLabel() { return { seq: '➡️ 顺序', shuffle: '🔀 随机', loop1: '🔂 单曲' }[pmMode()]; }
function pmCycleMode() {
  var order = ['seq', 'shuffle', 'loop1'];
  var next = order[(order.indexOf(pmMode()) + 1) % 3];
  try { PStore.ls.setRaw('pent_music_mode', next); } catch (e) {}
  var b = document.getElementById('pmModeBtn'); if (b) b.textContent = pmModeLabel();
  if (typeof showToast === 'function') showToast('播放模式：' + pmModeLabel());
}
window.pmCycleMode = pmCycleMode; window.pmMode = pmMode;
function pmOnEnded() {
  if (typeof window.plistenEvent === 'function') window.plistenEvent('end');
  var m = pmMode();
  if (m === 'loop1' && _pcurTrack) { pplayTrack(_pcurTrack); return; }
  if (m === 'shuffle') { pshuffleAll(); return; }
  pnextTrack();
}
function ptogglePlay() {
  if (!_pAudio) return;
  var btn = document.getElementById('pmPlayBtn');
  if (_pAudio.paused) {
    var pr = _pAudio.play();
    if (pr && pr.catch) pr.catch(function () { if (btn) btn.textContent = '▶️'; });
    if (btn) btn.textContent = '⏸';
    if (typeof window.plistenEvent === 'function') window.plistenEvent('resume');
  } else {
    _pAudio.pause();
    if (btn) btn.textContent = '▶️';
    if (typeof window.plistenEvent === 'function') window.plistenEvent('pause');
  }
}
function pstop() {
  if (_pAudio) {
    try { _pAudio.pause(); } catch (e) {}
    _pAudio.onended = null; _pAudio.ontimeupdate = null;
    _pAudio = null;
  }
  var ve = document.getElementById('pmVid');
  if (ve) { ve.innerHTML = ''; ve.style.display = 'none'; }
}
function pseek(v) {
  if (!_pAudio || !_pAudio.duration || !isFinite(_pAudio.duration)) return;
  _pAudio.currentTime = Math.min(1, Math.max(0, Number(v) / 100)) * _pAudio.duration;
}
function pvtimeupdate() {
  var v = document.getElementById('pmVideo'); if (!v) return;
  var s = document.getElementById('pmSeek');
  var t = document.getElementById('pmTime');
  if (s) s.value = v.duration ? v.currentTime / v.duration * 100 : 0;
  if (t) t.textContent = pft(v.currentTime) + ' / ' + pft(v.duration);
}
function pft(sec) {
  if (!sec || !isFinite(sec)) return '0:00';
  var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return m + ':' + (s < 10 ? '0' : '') + s;
}
async function _pmStep(delta) {
  var a = await _pmList();
  if (!a || !a.length) return;
  var ids = _pmIds(a);
  var cur = ids.indexOf(_pcurTrack);
  var next = cur < 0 ? 0 : (cur + delta + a.length) % a.length;
  pplayTrack(ids[next]);
}
function pnextTrack() { return _pmStep(1); }
function pprevTrack() { return _pmStep(-1); }
async function pshuffleAll() {
  var a = await _pmList();
  if (!a || !a.length) return;
  var ids = _pmIds(a);
  pplayTrack(ids[Math.floor(Math.random() * ids.length)]);
}
function prenderPlayer() {
  var el = document.getElementById('pmPlayer');
  if (el) el.style.display = 'block';
  var n = document.getElementById('pmNow');
  if (!n || _pcurTrack === null) return;
  var want = _pcurTrack;
  _pmList().then(function (a) {
    if (!a || _pcurTrack !== want) return;   // 旧渲染不覆盖新曲名
    var i = _pmFind(a, want);
    var el2 = document.getElementById('pmNow');
    if (i >= 0 && el2) el2.textContent = '▶ ' + (a[i].name || '');
  });
}

function prMusic(){try{var on=(typeof pvuePilotCfg==='function')?pvuePilotCfg().music:true;if(on&&window.PVuePages&&window.PVuePages.mount('music'))return window.__pvueHostPromise||Promise.resolve();}catch(e){}return prMusicLegacy();}
