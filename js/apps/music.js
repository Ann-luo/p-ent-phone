// 音乐：导入文件 / 添加链接 / 播放。
// 修复要点：曲目名与链接转义、链接协议白名单（javascript: 等不进 DOM）；
// 播放竞态用代次令牌（连点只认最后一次，旧曲 onended 不串下一首）；
// 当前曲按稳定 id 跟踪；到上限拒绝新增不静默删；IDB 读失败不整表覆盖。
var _pcurTrack = null;   // 当前曲 id（字符串），不再是下标
var _pAudio = null;
var _pPlayGen = 0;
var _pcurMeta = null;    // 当前曲轻量元数据（不含 data URL）
var _pPlayKind = '';     // audio / video / embed / external
var _pPlayError = '';
var _pmStateListeners = [];
var _pmLastNotifyAt = 0;
function _pmMetaOf(t, id) {
  if (!t) return null;
  return { id: String(id || ''), name: String(t.name || '未命名歌曲'), type: String(t.type || ''),
    time: +t.time || 0, size: +t.size || 0, hasData: !!t.data, hasSrc: !!t.src };
}
function _pmCacheMeta(a) {
  try {
    var ids = _pmIds(a || []);
    var meta = (a || []).map(function (t, i) { return _pmMetaOf(t, ids[i]); });
    PStore.ls.setJSON('pent_music_meta_cache', { at: Date.now(), tracks: meta });
    return meta;
  } catch (e) { return []; }
}
function pmusicMetaCache() {
  try {
    var c = PStore.ls.getJSON('pent_music_meta_cache', null);
    return c && Array.isArray(c.tracks) ? c.tracks : null;
  } catch (e) { return null; }
}
function pmusicState() {
  var a = _pAudio;
  return {
    currentId: _pcurTrack, meta: _pcurMeta, kind: _pPlayKind, error: _pPlayError,
    playing: !!(a && !a.paused && !a.ended),
    paused: !!(a && a.paused),
    currentTime: a && isFinite(a.currentTime) ? a.currentTime : 0,
    duration: a && isFinite(a.duration) ? a.duration : 0,
    mode: (typeof pmMode === 'function' ? pmMode() : 'seq'),
    modeLabel: (typeof pmModeLabel === 'function' ? pmModeLabel() : '顺序')
  };
}
function pmusicOnState(fn) {
  if (typeof fn !== 'function') return function () {};
  _pmStateListeners.push(fn);
  try { fn(pmusicState()); } catch (e) {}
  return function () { _pmStateListeners = _pmStateListeners.filter(function (x) { return x !== fn; }); };
}
function _pmNotifyState(force) {
  var now = Date.now();
  if (!force && now - _pmLastNotifyAt < 240) return;
  _pmLastNotifyAt = now;
  var st = pmusicState();
  _pmStateListeners.slice().forEach(function (fn) { try { fn(st); } catch (e) {} });
  try { document.dispatchEvent(new CustomEvent('pent-music-state', { detail: st })); } catch (e) {}
}
function _pmSyncAppControls() {
  var st = pmusicState();
  var btn = document.getElementById('pmPlayBtn');
  if (btn) { btn.textContent = st.playing ? '⏸' : '▶️'; if(btn.setAttribute){btn.setAttribute('data-playing',String(st.playing));btn.setAttribute('aria-label',st.playing?PI18n.t("8d12fc0d4eb260"):PI18n.t("c3396195e91ccd"));} }
  var seek = document.getElementById('pmSeek');
  if (seek && document.activeElement !== seek) seek.value = st.duration ? st.currentTime / st.duration * 100 : 0;
  var tm = document.getElementById('pmTime');
  if (tm) tm.textContent = pft(st.currentTime) + ' / ' + pft(st.duration);
  var mode = document.getElementById('pmModeBtn');
  if (mode) mode.textContent = pmModeLabel().replace(/^\S+\s+/, '');
}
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
  pnotify({ title: PI18n.t("6aa27f14bff16f"), text: PI18n.t("c84da26c74054f"), icon: '⚠️' });
}
async function prMusicContent() {
  var el = document.getElementById('pvueMusicHost'); if (!el) return;
  var a = await _pmList();
  if (!a) {
    PUI.setHTML(el, "<div style=\"color:#888;text-align:center;padding:40px\"><!--pi:9fcfff946332b1-->⚠️ 音乐读取失败<!--/pi--><br>" +
      "<button class=\"pent-btn\" style=\"margin-top:12px\" onclick=\"prMusic()\"><!--pi:b8784c8dd5636f-->重试<!--/pi--></button></div>", 'music');
    return;
  }
  var ids = _pmIds(a);
  _pmCacheMeta(a);
  var h = '<div class="af-hero" id="afMusicIdle"' + (_pcurTrack ? ' hidden' : '') + "><div class=\"af-hero-copy\"><small>YOUR MUSIC</small><strong><!--pi:18b45e63f215ed-->音乐收藏<!--/pi--></strong><p>" + a.length + " <!--pi:cdffe91f3f9262-->首曲目 · 点一首开始播放<!--/pi--></p></div><span class=\"af-hero-glyph\" aria-hidden=\"true\">♫</span></div>" +
    '<div class="af-flow" style="margin-bottom:12px">' +
    "<button class=\"pent-btn\" onclick=\"paddMusic()\" style=\"flex:1\"><!--pi:e3d9cd8054846b-->🎵 导入音乐<!--/pi--></button>" +
    "<button class=\"pent-btn af-secondary\" onclick=\"paddMusicURL()\" style=\"flex:1\"><!--pi:b9ae62a16c2566-->🔗 添加链接<!--/pi--></button></div>";
  h += '<div id="pmPlayer" class="af-music-player" style="display:none">' +
    "<div class=\"af-nowrow\"><div class=\"af-music-art\" aria-hidden=\"true\"></div><div class=\"af-nowcopy\"><small><!--pi:edd3b9b0ce0859-->NOW PLAYING · 正在播放<!--/pi--></small><div id=\"pmNow\"></div></div></div>" +
    '<div id="pmVid" style="display:none;width:100%;aspect-ratio:16/9;background:#000;border-radius:8px;overflow:hidden;margin-bottom:8px"></div>' +
    '<div style="display:flex;align-items:center;gap:12px"><input type="range" id="pmSeek" min="0" max="100" value="0" style="flex:1;accent-color:#07c160" oninput="pseek(this.value)">' +
    '<span id="pmTime" style="font-size:11px;color:#888;min-width:80px;text-align:right">0:00 / 0:00</span></div>' +
    '<div class="af-transport">' +
    "<button onclick=\"pprevTrack()\" class=\"pent-btn af-secondary\" aria-label=\"上一首\" data-pi-aria-label=\"8c747908bf69fc\">⏮</button>" +
    "<button onclick=\"ptogglePlay()\" class=\"pent-btn\" id=\"pmPlayBtn\" aria-label=\"播放\" data-playing=\"false\" data-pi-aria-label=\"c3396195e91ccd\">▶️</button>" +
    "<button onclick=\"pnextTrack()\" class=\"pent-btn af-secondary\" aria-label=\"下一首\" data-pi-aria-label=\"486e42475adb45\">⏭</button>" +
    "<button onclick=\"pmCycleMode()\" class=\"pent-btn af-secondary\" id=\"pmModeBtn\" title=\"播放模式\" data-pi-title=\"e6feabea2ca5bb\">" + pmModeLabel().replace(/^\S+\s+/, '') + '</button></div></div>';
  if (typeof window.plistenBarHtml === 'function') h += '<div id="pmListenBarWrap">' + window.plistenBarHtml('pmListenBar') + '</div>';
  if (a.length) {
    h += "<div class=\"af-section-label\"><!--pi:e39e2bd18e8aeb-->曲库 ·<!--/pi--> " + a.length + " <!--pi:6b648d7bd1e4fe-->首<!--/pi--></div>";
    var _mq = String(window._pmSearch || '').trim().toLowerCase();
    h += '<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">'
      + "<input id=\"pmSearchInput\" type=\"text\" placeholder=\"🔍 搜曲名\" data-pi-placeholder=\"a750de709e01f6\" value=\"" + _pmEsc2(window._pmSearch || '') + '" oninput="window._pmSearch=this.value;var p=this.selectionStart;prMusic().then(function(){var e=document.getElementById(\'pmSearchInput\');if(e){e.focus();try{e.setSelectionRange(p,p)}catch(x){}}})" style="flex:1;padding:8px 12px;border-radius:16px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:#fff;font-size:14px;outline:none;box-sizing:border-box">'
      + '<span style="font-size:12px;color:#888;white-space:nowrap">' + a.length + ' / ' + _P_MUSIC_CAP + " <!--pi:6b648d7bd1e4fe-->首<!--/pi--></span></div>";
    var _shown = 0;
    a.forEach(function (t, i) {
      if (_mq && String((t && t.name) || '').toLowerCase().indexOf(_mq) < 0) return;
      _shown++;
      var isV = /\.(mp4|webm|mov|mkv|avi)$/i.test((t && t.name) || '');
      var badge = ({ netease: '🎶内嵌', qqmusic: '🎶内嵌', kugou: '🎤酷狗·跳转', kuwo: '🎶酷我·跳转', qishui: '🥤汽水·跳转', bilibili: '🎬内嵌', youtube: '🎬内嵌', douyin: '🎬抖音·跳转', direct: '🌐直链' })[t && t.type] ||
        (t && t.src ? '🌐' : '📁');
      var _playing = _pcurTrack === ids[i];
      h += '<div class="list-item af-track' + (_playing ? ' af-playing' : '') + '" onclick="pplayTrack(decodeURIComponent(\'' + _pmArg(ids[i]) + '\'))">' +
        '<span class="af-track-art" aria-hidden="true"></span>' +
        '<span class="af-track-title">' + _pmEsc2(t && t.name) + '</span>' +
        '<span style="font-size:11px;color:#888">' + badge + '</span>' +
        '<span class="af-track-remove" onclick="event.stopPropagation();pdelTrack(decodeURIComponent(\'' + _pmArg(ids[i]) + "'))\" style=\"cursor:pointer\" role=\"button\" aria-label=\"移除曲目\" data-pi-aria-label=\"72dee207f2c256\">✕</span></div>";
    });
    if (!_shown) h += "<div style=\"color:#888;text-align:center;padding:24px\"><!--pi:8ceb1104dfff03-->没找到这首 🔍<!--/pi--></div>";
    h += "<div style=\"margin-top:8px\"><button class=\"pent-btn\" onclick=\"pshuffleAll()\" style=\"width:100%\"><!--pi:9349f28e244e05-->🔀 随机播放全部<!--/pi--></button></div>";
  } else {
    h += "<div class=\"af-section-label\"><!--pi:2641d6c21f022b-->曲库<!--/pi--></div>" + PUI.empty('🎵',PI18n.t("7c116f5035b6fc"),PI18n.t("e9034eacde3241"));
  }
  PUI.setHTML(el, h, 'music');
  if (_pcurTrack !== null) prenderPlayer();
}
async function _pmAdd(item) {
  var a = await _pmList();
  if (!a) { _pmReadFail(); return false; }
  if (a.length >= _P_MUSIC_CAP) {
    pnotify({ title: PI18n.t("37c3b5ab5dfa2f"), text: PI18n.t("c6807d67c7d9c2") + _P_MUSIC_CAP + PI18n.t("b5dd84d134c608"), icon: '⚠️' });
    return false;
  }
  var _dupIdx = a.findIndex(function (t) {
    return (item.src && t.src && t.src === item.src) || (item.size && t.size === item.size && t.name === item.name);
  });
  if (_dupIdx >= 0) {
    pnotify({ title: PI18n.t("13f97f8b529e7f"), text: PI18n.t("b66fc1d2ea9f88"), icon: '🎵' });
    _pmCacheMeta(a);
    return _pmIds(a)[_dupIdx];
  }
  item.id = 'mu_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  a.unshift(item);
  try { await idbPut('pent_music', a); } catch (e) {
    pnotify({ title: PI18n.t("c0f97d5bfbfa95"), text: PI18n.t("45b35f6734a9be"), icon: '⚠️' });
    return false;
  }
  _pmCacheMeta(a);
  _pmNotifyState(true);
  return _pmIds(a)[0];
}
function paddMusic(onDone) {
  var inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'audio/*,video/*';
  inp.onchange = function () {
    var f = inp.files && inp.files[0]; if (!f) { if (onDone) onDone(false); return; }
    if (f.size > 200 * 1024 * 1024) { pnotify({ title: PI18n.t("5bfcab76a60145"), text: PI18n.t("8866603ef82f75"), icon: '⚠️' }); if (onDone) onDone(false); return; }
    pnotify({ title: PI18n.t("b065cf2948814c"), text: f.name, icon: '🎵' });
    var r = new FileReader();
    r.onerror = function () { pnotify({ title: PI18n.t("0fec6e87c85a61"), icon: '⚠️' }); if (onDone) onDone(false); };
    r.onload = async function (e) {
      var addedId = await _pmAdd({ name: f.name, size: f.size, data: e.target.result, src: '', time: Date.now() });
      if (addedId) {
        if (document.getElementById('pvueMusicHost')) prMusic();
        pnotify({ title: PI18n.t("847a6ec04784b2"), text: f.name, icon: '🎵' });
      }
      if (onDone) onDone(addedId || false);
    };
    r.readAsDataURL(f);
  };
  inp.click();
}
function paddMusicURL() {
  var url = prompt(PI18n.t("bf0773ae78ee19"));
  if (!url || !url.trim()) return;
  url = url.trim();
  if (!/^https?:\/\//i.test(url)) {
    pnotify({ title: PI18n.t("036478c6ac8da8"), text: PI18n.t("859b00c205b457"), icon: '⚠️' });
    return;
  }
  var name = '', type = '', src = '';
  var m163 = url.match(/music\.163\.com.*[?&;]id=(\d+)/i);
  var mQQ = url.match(/y\.qq\.com.*song(?:Detail|id)[=/](\w+)/i) || url.match(/i\.y\.qq\.com.*songmid=(\w+)/i);
  var mKG = url.match(/kugou\.com.*[?&;#]hash=([A-F0-9]+)/i) || url.match(/t\d\.kugou\.com\/(\w+)/i)
    || (/^https?:\/\/([a-z0-9-]+\.)*kugou\.com\//i.test(url) ? [null, '链接'] : null);
  var mQS = /^https?:\/\/([a-z0-9-]+\.)*(qishui\.douyin\.com|music\.douyin\.com)\//i.test(url)
    || /汽水音乐/.test(url);
  var mKW = url.match(/kuwo\.cn\/play_detail\/(\d+)/i) || url.match(/kuwo\.com.*(?:rid|musicid)=(\d+)/i);
  var mBili = url.match(/bilibili\.com\/video\/(BV\w+)/i) || url.match(/b23\.tv\/(\w+)/i);
  var mYT = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/i);
  var mDY = url.match(/douyin\.com\/video\/(\d+)/i) || url.match(/v\.douyin\.com\/(\w+)/i)
    || (/^https?:\/\/([a-z0-9-]+\.)*douyin\.com\//i.test(url) ? [null, '链接'] : null);
  if (m163) { name = '🎶 网易云 #' + m163[1]; type = 'netease'; src = 'https://music.163.com/outchain/player?type=2&id=' + m163[1] + '&auto=0&height=66'; }
  else if (mQQ) { name = '🎶 QQ音乐 ' + mQQ[1]; type = 'qqmusic'; src = 'https://i.y.qq.com/v8/playsong.html?songmid=' + mQQ[1] + '&source=yqq'; }
  else if (mQS) { name = '🥤 汽水音乐链接'; type = 'qishui'; src = url; }
  else if (mKG) { name = '🎤 酷狗 ' + mKG[1]; type = 'kugou';
    src = /^[A-F0-9]{16,}$/i.test(mKG[1]) ? 'https://www.kugou.com/song/#hash=' + mKG[1] : url; }
  else if (mKW) { name = '🎶 酷我 ' + mKW[1]; type = 'kuwo'; src = 'https://www.kuwo.cn/play_detail/' + mKW[1]; }
  else if (mBili) { name = '🎬 B站 ' + mBili[1]; type = 'bilibili'; src = 'https://player.bilibili.com/player.html?bvid=' + mBili[1] + '&autoplay=0'; }
  else if (mYT) { name = '🎬 YouTube ' + mYT[1]; type = 'youtube'; src = 'https://www.youtube.com/embed/' + mYT[1]; }
  else if (mDY) { name = '🎬 抖音 ' + mDY[1]; type = 'douyin'; src = url; }
  else {
    try { name = decodeURIComponent(url.split('/').pop().split('?')[0]) || '在线资源'; }
    catch (e) { name = url.split('/').pop().split('?')[0] || '在线资源'; }
    if (!/\.(mp3|wav|ogg|flac|aac|m4a|mp4|webm|mov|m4v|mkv|avi|wmv|flv)$/i.test(name)
        && /\.(mp3|wav|ogg|flac|aac|m4a)(\?|#|$)/i.test(url)) name += '.mp3';
    type = 'direct'; src = url;
  }
  _pmAdd({ name: name, size: 0, data: '', src: src, type: type, time: Date.now() }).then(function (ok) {
    if (!ok) return;
    prMusic();
    var icons = { netease: '🎶', qqmusic: '🎶', kugou: '🎤', kuwo: '🎶', qishui: '🥤', bilibili: '🎬', youtube: '🎬', douyin: '🎬', direct: '🎵' };
    var _ext = { kugou: '酷狗', kuwo: '酷我', qishui: '汽水音乐', douyin: '抖音' }[type];
    pnotify(_ext
      ? { title: '🔗 已添加（跳转播放）', text: _ext + '没有官方内嵌播放器，点这首歌会提示你跳转去' + _ext + '听，App 内不能直接播', icon: icons[type] }
      : { title: '🔗 已添加', text: name, icon: icons[type] || '🎵' });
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
  try { await idbPut('pent_music', a); } catch (e) { pnotify({ title: PI18n.t("c228558cf257fc"), icon: '⚠️' }); return; }
  _pmCacheMeta(a);
  if (_pcurTrack === removedId) { _pPlayGen++; pstop(); _pcurTrack = null; _pcurMeta = null; _pPlayKind = ''; if (typeof window.plistenStop === 'function') window.plistenStop(); }
  _pmNotifyState(true);
  prMusic();
  if (typeof window.pUndoToast === 'function') window.pUndoToast(PI18n.t("57ad96c91a99d5") + String(removed.name || '').slice(0, 20) + '》', async function () {
    var cur = await _pmList(); if (!cur) return;
    cur.splice(Math.min(i, cur.length), 0, removed);
    try { await idbPut('pent_music', cur); } catch (e) { return; }
    _pmCacheMeta(cur); _pmNotifyState(true);
    prMusic();
  });
}
async function pplayTrack(id, opts) {
  opts = opts || {};
  var gen = ++_pPlayGen;
  var a = await _pmList();
  if (gen !== _pPlayGen) return false;
  if (!a) { _pmReadFail(); return false; }
  _pmCacheMeta(a);
  var i = _pmFind(a, id);
  var t = i >= 0 ? a[i] : null;
  if (!t) { pnotify({ title: PI18n.t("e3f8f5d797ed2d"), icon: '⚠️' }); return false; }
  _pcurTrack = _pmIds(a)[i];
  _pcurMeta = _pmMetaOf(t, _pcurTrack);
  _pPlayError = '';
  pstop(true);
  var vid = document.getElementById('pmVid');
  var vt = t.type || '';

  function showEmbed(heightStyle, allowFull) {
    _pPlayKind = 'embed'; _pAudio = null;
    var src = _pmEmbedSrc(t);
    if (!src) { showExternal(); return; }
    if (vid) {
      vid.style.display = 'block';
      vid.style.background = '#000';
      vid.innerHTML = '<iframe src="' + _pmEsc2(src) + "\" title=\"播放器\" data-pi-title=\"deed64d8463284\" width=\"100%\" " + heightStyle +
        ' frameborder="0" referrerpolicy="strict-origin-when-cross-origin"' +
        ' sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"' +
        (allowFull ? ' allowfullscreen' : '') + '></iframe>';
    } else if (opts.openEmbed !== false && typeof popenApp === 'function') {
      // 桌面点到平台内嵌曲：打开音乐 App 用原播放器播，不假装桌面已播放。
      setTimeout(function () { if (gen === _pPlayGen) popenApp('paMusic'); }, 0);
    }
    _pmSyncAppControls(); _pmNotifyState(true);
  }
  function showExternal() {
    _pPlayKind = 'external'; _pAudio = null;
    var src = _pmSafeSrc(t.src);
    var plat = { kugou: '酷狗', kuwo: '酷我', qishui: '汽水音乐', douyin: '抖音' }[vt] || '';
    var why = plat
      ? plat + '无官方内嵌播放器、歌曲页也不是直链，App 内播不了（不是链接填错）。点按钮跳转去听；想在 App 内播请导入 MP3/MP4，或用网易云/QQ/B站/YouTube 链接。'
      : '这个链接不是可直接播放的音频/视频直链，App 内播不了。点下面按钮在浏览器打开；想在 App 内播请导入 MP3/MP4 文件或粘贴直链。';
    if (vid) {
      vid.style.display = 'block';
      vid.style.aspectRatio = 'auto';
      vid.style.background = 'var(--cream-card,#fff)';
      vid.innerHTML = '<div style="text-align:center;padding:20px;color:var(--ink-soft,#aaa);line-height:1.7">' +
        '<div style="font-size:40px;margin-bottom:8px">🔗</div>' +
        '<div style="margin-bottom:6px;color:var(--ink,#fff);font-weight:700">' + _pmEsc2(t.name) + (plat ? PI18n.t("939f8e03ea2f4f") : '') + '</div>' +
        '<div style="font-size:13px;margin-bottom:14px">' + _pmEsc2(why) + '</div>' +
        (src ? '<a href="' + _pmEsc2(src) + '" target="_blank" rel="noopener noreferrer" ' +
          'style="display:inline-block;color:#fff;background:var(--accent,#007aff);font-size:15px;font-weight:700;padding:12px 28px;border-radius:999px;text-decoration:none">↗ 去' + (plat || PI18n.t("e19c3b9e266c69")) + (plat === '抖音' ? PI18n.t("61f43315f98a4b") : PI18n.t("1f2eb2608d2362")) + "<!--pi:bcbfad7b93823f-->（跳转）<!--/pi--></a>"
          : "<div><!--pi:2109cdd0dc137f-->链接不合法，无法打开<!--/pi--></div>") + '</div>';
    } else if (opts.openEmbed !== false && typeof popenApp === 'function') {
      setTimeout(function () { if (gen === _pPlayGen) popenApp('paMusic'); }, 0);
    }
    _pmSyncAppControls(); _pmNotifyState(true);
  }
  function bindMedia(el) {
    if (!el) return;
    el.ontimeupdate = function () {
      if (gen !== _pPlayGen || _pAudio !== el) return;
      _pmSyncAppControls(); _pmNotifyState(false);
      if (typeof window.plistenTick === 'function') window.plistenTick(el.currentTime, el.duration);
    };
    el.ondurationchange = function () { if (gen === _pPlayGen && _pAudio === el) { _pmSyncAppControls(); _pmNotifyState(true); } };
    el.onplay = function () { if (gen === _pPlayGen && _pAudio === el) { _pPlayError = ''; _pmSyncAppControls(); _pmNotifyState(true); } };
    el.onpause = function () { if (gen === _pPlayGen && _pAudio === el) { _pmSyncAppControls(); _pmNotifyState(true); } };
    el.onended = function () { if (gen === _pPlayGen && _pAudio === el) { _pmNotifyState(true); pmOnEnded(); } };
    el.onerror = function () {
      if (gen !== _pPlayGen || _pAudio !== el) return;
      _pPlayError = '这首没能播放，文件或链接可能已失效';
      _pmSyncAppControls(); _pmNotifyState(true);
      pnotify({ title: PI18n.t("74c5398587147b"), text: _pPlayError, icon: '⚠️' });
    };
  }

  if (vt === 'netease' || vt === 'qqmusic') {
    showEmbed('height="66" style="border-radius:8px"', false);
  } else if (vt === 'bilibili' || vt === 'youtube') {
    showEmbed('style="aspect-ratio:16/9;border-radius:8px"', true);
  } else if (vt === 'kugou' || vt === 'kuwo' || vt === 'douyin' || vt === 'qishui') {
    showExternal();
  } else {
    var src = _pmSafeSrc(t.src) || _pmSafeSrc(t.data);
    if (!src) { _pPlayError = '链接不合法，无法播放'; showExternal(); prenderPlayer(); return false; }
    var isV = /\.(mp4|webm|mov|m4v|mkv|avi)$/i.test(t.name || '')
      || /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(src) || /^data:video\//i.test(src);
    _pPlayKind = isV ? 'video' : 'audio';
    if (isV && !vid && opts.openEmbed !== false && typeof popenApp === 'function') {
      // 桌面点到视频：打开音乐 App 看画面，不只放声音假装播了
      setTimeout(function () { if (gen === _pPlayGen) popenApp('paMusic'); }, 0);
    }
    if (isV && vid) {
      vid.style.display = 'block';
      vid.style.aspectRatio = '16/9'; vid.style.background = '#000';
      vid.innerHTML = '<video id="pmVideo" src="' + _pmEsc2(src) + '" style="width:100%;height:100%;object-fit:contain" controls playsinline preload="metadata"></video>';
      _pAudio = document.getElementById('pmVideo');
    } else {
      // 桌面/后台没有音乐 App DOM 时也真播：本地 MP3、直链音频、视频音轨都走 Audio。
      if (vid) { vid.style.display = 'none'; vid.innerHTML = ''; }
      _pAudio = new Audio(src);
      _pAudio.preload = 'auto';
    }
    bindMedia(_pAudio);
    var pr = _pAudio && _pAudio.play();
    if (pr && pr.catch) pr.catch(function () {
      if (gen !== _pPlayGen) return;
      _pPlayError = '浏览器拦下了自动播放，点播放键再试';
      _pmSyncAppControls(); _pmNotifyState(true);
    });
    _pmSyncAppControls(); _pmNotifyState(true);
  }
  prenderPlayer();
  if (typeof window.plistenStart === 'function') window.plistenStart(t.name || '未知歌曲', 'music');
  return true;
}
function pmMode() {
  try { var m = PStore.ls.getRaw('pent_music_mode'); return (m === 'shuffle' || m === 'loop1') ? m : 'seq'; } catch (e) { return 'seq'; }
}
function pmModeLabel() { return { seq: '➡️ 顺序', shuffle: '🔀 随机', loop1: '🔂 单曲' }[pmMode()]; }
function pmCycleMode() {
  var order = ['seq', 'shuffle', 'loop1'];
  var next = order[(order.indexOf(pmMode()) + 1) % 3];
  try { PStore.ls.setRaw('pent_music_mode', next); } catch (e) {}
  _pmSyncAppControls(); _pmNotifyState(true);
  if (typeof showToast === 'function') showToast(PI18n.t("de90451912b9b6") + pmModeLabel());
  return next;
}
window.pmCycleMode = pmCycleMode; window.pmMode = pmMode;
function pmOnEnded() {
  if (typeof window.plistenEvent === 'function') window.plistenEvent('end');
  var m = pmMode();
  if (m === 'loop1' && _pcurTrack) { pplayTrack(_pcurTrack); return; }
  if (m === 'shuffle') { pshuffleAll(); return; }
  pnextTrack();
}
async function ptogglePlay() {
  if (!_pAudio) {
    if (_pcurTrack && (_pPlayKind === 'embed' || _pPlayKind === 'external')) {
      if (typeof popenApp === 'function') popenApp('paMusic');
      return false;
    }
    var a = await _pmList();
    if (!a || !a.length) {
      pnotify({ title: PI18n.t("f124eed2e55067"), text: PI18n.t("1ecaf16bd04a39"), icon: '🎵' });
      return false;
    }
    _pmCacheMeta(a);
    return pplayTrack(_pcurTrack || _pmIds(a)[0]);
  }
  if (_pAudio.paused) {
    try { await _pAudio.play(); } catch (e) {
      _pPlayError = '这首没能播放，点开音乐 App 看看文件或链接';
      pnotify({ title: PI18n.t("74c5398587147b"), text: _pPlayError, icon: '⚠️' });
    }
    if (typeof window.plistenEvent === 'function') window.plistenEvent('resume');
  } else {
    _pAudio.pause();
    if (typeof window.plistenEvent === 'function') window.plistenEvent('pause');
  }
  _pmSyncAppControls(); _pmNotifyState(true);
  return true;
}
function pstop(silent) {
  if (_pAudio) {
    try { _pAudio.pause(); } catch (e) {}
    _pAudio.onended = null; _pAudio.ontimeupdate = null;
    _pAudio.onplay = null; _pAudio.onpause = null;
    _pAudio.ondurationchange = null; _pAudio.onerror = null;
    _pAudio = null;
  }
  var ve = document.getElementById('pmVid');
  if (ve) { ve.innerHTML = ''; ve.style.display = 'none'; }
  _pmSyncAppControls(); if (!silent) _pmNotifyState(true);
}
function pseek(v) {
  if (!_pAudio || !_pAudio.duration || !isFinite(_pAudio.duration)) return false;
  _pAudio.currentTime = Math.min(1, Math.max(0, Number(v) / 100)) * _pAudio.duration;
  _pmSyncAppControls(); _pmNotifyState(true);
  return true;
}
function pvtimeupdate() { _pmSyncAppControls(); _pmNotifyState(false); }
function pft(sec) {
  if (!sec || !isFinite(sec)) return '0:00';
  var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return m + ':' + (s < 10 ? '0' : '') + s;
}
async function _pmStep(delta) {
  var a = await _pmList();
  if (!a || !a.length) { pnotify({ title: PI18n.t("f124eed2e55067"), text: PI18n.t("50c3f92fb212a7"), icon: '🎵' }); return false; }
  _pmCacheMeta(a);
  var ids = _pmIds(a);
  var cur = ids.indexOf(_pcurTrack);
  var next = cur < 0 ? 0 : (cur + delta + a.length) % a.length;
  return pplayTrack(ids[next]);
}
function pnextTrack() { return _pmStep(1); }
function pprevTrack() { return _pmStep(-1); }
async function pshuffleAll() {
  var a = await _pmList();
  if (!a || !a.length) return false;
  _pmCacheMeta(a);
  var ids = _pmIds(a);
  return pplayTrack(ids[Math.floor(Math.random() * ids.length)]);
}
function prenderPlayer() {
  var el = document.getElementById('pmPlayer');
  if (el) el.style.display = _pcurTrack ? 'block' : 'none';
  var idle = document.getElementById('afMusicIdle'); if(idle) idle.hidden=!!_pcurTrack;
  var n = document.getElementById('pmNow');
  if (n && _pcurMeta) n.textContent = (pmusicState().playing ? '▶ ' : '♪ ') + (_pcurMeta.name || '');
  var _vid0 = document.getElementById('pmVid');
  if (_vid0 && _pcurTrack && (_pPlayKind === 'embed' || _pPlayKind === 'external') && !_vid0.innerHTML) {
    pplayTrack(_pcurTrack, { openEmbed: false });
    return;
  }
  _pmSyncAppControls();
  // 桌面先播的视频打开音乐 App 后，把同一进度交给画面播放器，不重头播。
  var vid = document.getElementById('pmVid');
  if (vid && _pPlayKind === 'video' && _pAudio && _pAudio.tagName === 'AUDIO' && _pAudio.src) {
    var old = _pAudio, at = old.currentTime || 0, wasPlaying = !old.paused, gen = _pPlayGen;
    vid.style.display = 'block';
    vid.innerHTML = '<video id="pmVideo" src="' + _pmEsc2(old.src) + '" style="width:100%;height:100%;object-fit:contain" controls playsinline></video>';
    var v = document.getElementById('pmVideo');
    if (v) {
      _pAudio = v;
      v.onloadedmetadata = function () {
        if (gen !== _pPlayGen || _pAudio !== v) return;
        try { v.currentTime = Math.min(at, v.duration || at); } catch (e) {}
        if (wasPlaying) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
        _pmSyncAppControls(); _pmNotifyState(true);
      };
      v.ontimeupdate = function () { if (gen === _pPlayGen && _pAudio === v) { _pmSyncAppControls(); _pmNotifyState(false); } };
      v.onplay = v.onpause = function () { if (gen === _pPlayGen && _pAudio === v) { _pmSyncAppControls(); _pmNotifyState(true); } };
      v.onended = function () { if (gen === _pPlayGen && _pAudio === v) pmOnEnded(); };
      try { old.pause(); } catch (e) {}
    }
  }
}
function prMusic(){return pentVueMountPromise('music');}
