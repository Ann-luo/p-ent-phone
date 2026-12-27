// ===== shared safety helpers (features + lazy apps) =====
function pEscAll(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')}
// Safe JS-string argument inside an inline onclick="f(...)": JSON quotes, HTML-escaped.
function pJsArg(v){return pEscAll(JSON.stringify(String(v==null?'':v)))}
function pSafeImgSrc(s){
  if(typeof s!=='string')return '';
  s=s.trim();
  if(/^data:image\/(png|jpe?g|gif|webp|bmp);base64,[A-Za-z0-9+/=\s]+$/i.test(s))return s;
  if(/^blob:[^\s"'<>]+$/i.test(s))return s;
  try{var u=new URL(s);if(u.protocol==='https:'||u.protocol==='http:')return u.href}catch(e){}
  return '';
}
function pSafeHttpUrl(s){
  if(typeof s!=='string')return '';
  try{var u=new URL(s.trim());if(u.protocol==='https:'||u.protocol==='http:')return u.href}catch(e){}
  return '';
}
function pSafeNum(v,def){var n=Number(v);return isFinite(n)?n:(def||0)}
// ===== js/features/playlist.js — 歌单 =====
// 阶段1拆分: 原 index.html 内联脚本第 3091-3269 行, 顺序与全局作用域不变。
// ====================================================================
//  Playlist System
// ====================================================================
const PLATFORM_DETECT = [
  { name: 'YouTube',   pattern: /youtube\.com\/(watch\?v=|shorts\/|live\/|embed\/)|youtu\.be\//i, icon: '▶️', example: 'youtube.com/watch?v=dQw4w9WgXcQ', embed: function(id) { return 'https://www.youtube.com/embed/' + id + '?autoplay=1'; }, extract: function(url) { var m = url.match(/(?:youtube\.com\/(?:watch\?[^#]*v=|shorts\/|live\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i); return m ? m[1] : null; } },
  { name: 'B站',       pattern: /bilibili\.com\/video\//i,                       icon: '📺', example: 'bilibili.com/video/BV1xx411c7mD', embed: function(id) { return 'https://player.bilibili.com/player.html?bvid=' + id + '&autoplay=1'; }, extract: function(url) { var m = url.match(/\/video\/(BV[a-zA-Z0-9]+)/); return m ? m[1] : null; } },
  { name: '网易云',    pattern: /music\.163\.com\//i,                             icon: '🎶', example: 'music.163.com/#/song?id=186016', embed: function(id) { return 'https://music.163.com/outchain/player?type=2&id=' + id + '&auto=1&height=66'; }, extract: function(url) { var m = url.match(/[?&]id=(\d+)/); return m ? m[1] : null; } },
  { name: 'QQ音乐',    pattern: /(^|\.)qq\.com\//i,                               icon: '🎵', example: 'y.qq.com/n/ryqq/songDetail/000GpoVM3c3c9z', embed: function(id) { return 'https://i.y.qq.com/v8/playsong.html?songmid=' + encodeURIComponent(id) + '&source=yqq'; }, extract: function(url) { var m = url.match(/songDetail\/([A-Za-z0-9]+)/i) || url.match(/[?&#]songmid=([A-Za-z0-9]+)/i) || url.match(/[?&#]songid=(\d+)/i); return m ? m[1] : null; } },
  { name: '酷狗',      pattern: /kugou\.com\//i,                                   icon: '🎤', example: 'kugou.com/song/#hash=6D80B2E0F43C8D4A…', embed: null, extract: null },
];

function detectPlatform() {
  var url = document.getElementById('plUrlInput').value.trim();
  var hint = document.getElementById('plPlatformHint');
  if (!url) { hint.innerHTML = '💡 支持：▶️YouTube · 📺B站 · 🎶网易云 · 🎵QQ音乐 · 🎤酷狗<br><span style="font-size:10px;color:#bbb;">📋 格式：youtube.com/watch?v=xxx · bilibili.com/video/BVxxx · music.163.com/#/song?id=xxx · kugou.com/song/#hash=xxx</span>'; hint.style.color = '#aaa'; return null; }
  for (var i = 0; i < PLATFORM_DETECT.length; i++) {
    if (PLATFORM_DETECT[i].pattern.test(url)) {
      hint.innerHTML = '✅ 检测到：' + PLATFORM_DETECT[i].icon + ' ' + PLATFORM_DETECT[i].name + '<br><span style="font-size:10px;color:#888;">📋 示例：' + PLATFORM_DETECT[i].example + '</span>';
      hint.style.color = 'var(--wechat-green)';
      return PLATFORM_DETECT[i];
    }
  }
  hint.innerHTML = '⚠️ 未识别平台，将作为普通链接保存<br><span style="font-size:10px;color:#aaa;">📋 支持：YouTube · B站 · 网易云 · QQ音乐 · 酷狗</span>';
  hint.style.color = '#ffa940';
  return null;
}

function getPlatformInfo(url) {
  if (!url) return null;
  for (var i = 0; i < PLATFORM_DETECT.length; i++) {
    if (PLATFORM_DETECT[i].pattern.test(url)) {
      return PLATFORM_DETECT[i];
    }
  }
  return null;
}

function addPlaylistItem(title, url) {
  var urlInput = document.getElementById('plUrlInput');
  var titleInput = document.getElementById('plTitleInput');
  var itemUrl = (url || (urlInput ? urlInput.value.trim() : '')).trim();
  var itemTitle = (title || (titleInput ? titleInput.value.trim() : '')).trim();

  if (!itemUrl) { showToast('请粘贴音乐链接 🔗'); return; }
  itemUrl = pSafeHttpUrl(itemUrl);
  if (!itemUrl) { showToast('链接不安全或格式不对，只支持 http/https 🔗'); return; }
  itemTitle = itemTitle.slice(0, 120);
  if (!itemTitle) { itemTitle = '未命名歌曲'; }

  if (playlist.length >= 500) { showToast('歌单满了（上限 500 首）🎵'); return; }
  // Check duplicate URL
  for (var i = 0; i < playlist.length; i++) {
    if (playlist[i].url === itemUrl) { showToast('这首歌已经在歌单里了 🎵'); return; }
  }

  var platform = getPlatformInfo(itemUrl);
  playlist.unshift({
    id: 'pl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    title: itemTitle,
    url: itemUrl,
    platform: platform ? platform.name : '其他',
    platformIcon: platform ? platform.icon : '🔗',
    addedBy: 'user',
    addedAt: Date.now(),
  });

  if (urlInput) urlInput.value = '';
  if (titleInput) titleInput.value = '';
  document.getElementById('plPlatformHint').innerHTML = '💡 支持：▶️YouTube · 📺B站 · 🎶网易云 · 🎵QQ音乐 · 🎤酷狗<br><span style="font-size:10px;color:#bbb;">📋 格式：youtube.com/watch?v=xxx · bilibili.com/video/BVxxx · music.163.com/#/song?id=xxx · kugou.com/song/#hash=xxx</span>';
  document.getElementById('plPlatformHint').style.color = '#aaa';

  saveData();
  renderPlaylistPage();
  showToast('已添加到歌单：' + itemTitle + ' 🎵');
}

function removePlaylistItem(plId) {
  var target = null;
  for (var i = 0; i < playlist.length; i++) {
    if (playlist[i].id === plId) { target = playlist[i]; break; }
  }
  if (!target) return;
  var idx = playlist.indexOf(target);
  playlist = playlist.filter(function(p) { return p.id !== plId; });
  if (_currentPlayingId === plId) { closePlaylistPlayer(); }
  saveData();
  renderPlaylistPage();
  if (typeof pUndoToast === 'function') pUndoToast('已从歌单删除《' + String(target.title).slice(0, 20) + '》', function () {
    playlist.splice(Math.min(idx, playlist.length), 0, target);
    saveData(); renderPlaylistPage(); showToast('已恢复 🎵');
  });
}

function playPlaylistItem(plId) {
  var item = null;
  for (var i = 0; i < playlist.length; i++) {
    if (playlist[i].id === plId) { item = playlist[i]; break; }
  }
  if (!item) return;

  var platform = getPlatformInfo(item.url);
  var embedUrl = null;

  if (platform && platform.extract && platform.embed) {
    var id = platform.extract(item.url);
    if (id) { embedUrl = platform.embed(id); }
  }

  if (embedUrl) {
    _currentPlayingId = plId;
    var playerDiv = document.getElementById('playlistNowPlaying');
    var iframe = document.getElementById('playlistIframe');
    if (!playerDiv || !iframe) return;
    iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
    iframe.setAttribute('referrerpolicy', 'no-referrer');
    iframe.src = embedUrl;
    playerDiv.classList.add('show');
    renderPlaylistPage(); // Update playing highlight
    if (typeof plistenStart === 'function') plistenStart(item.title, 'playlist');
  } else {
    var safe = pSafeHttpUrl(item.url);
    if (!safe) { showToast('这个链接不安全，已拦截 ⚠️'); return; }
    window.open(safe, '_blank', 'noopener,noreferrer');
    showToast('已在新标签页打开 🔗');
  }
}

function closePlaylistPlayer() {
  _currentPlayingId = null;
  if (typeof plistenStop === 'function' && _plisten.source === 'playlist') plistenStop();
  var playerDiv = document.getElementById('playlistNowPlaying');
  var iframe = document.getElementById('playlistIframe');
  if (iframe) iframe.src = 'about:blank';
  if (playerDiv) playerDiv.classList.remove('show');
  renderPlaylistPage();
}

var _currentPlayingId = null;

function pplaylistSearchInput(v) {
  window._plSearch = v;
  var pos = document.activeElement && document.activeElement.selectionStart;
  renderPlaylistPage();
  var el = document.getElementById('plSearchInput');
  if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} }
}
window.pplaylistSearchInput = pplaylistSearchInput;
function renderPlaylistPage() {
  var list = document.getElementById('playlistList');
  if (!list) return;
  var _bar = (typeof plistenBarHtml === 'function') ? '<div id="plListenBarWrap">' + plistenBarHtml('plListenBar') + '</div>' : '';
  var _tools = '<div style="display:flex;gap:8px;padding:8px 12px 4px">'
    + '<input id="plSearchInput" type="text" placeholder="🔍 搜歌名" value="' + pEscAll(window._plSearch || '') + '" oninput="pplaylistSearchInput(this.value)" style="flex:1;padding:8px 12px;border-radius:16px;border:1px solid var(--border-color,#e8e8e8);background:var(--cream-card,#fff);color:var(--ink,#333);font-size:14px;outline:none;box-sizing:border-box">'
    + '<button onclick="pplaylistShuffle()" title="随机播放" style="padding:8px 14px;border-radius:16px;border:1px solid var(--border-color,#e8e8e8);background:var(--cream-card,#fff);cursor:pointer">🔀 随机</button>'
    + '<button onclick="pplaylistStep(1)" title="下一首" style="padding:8px 14px;border-radius:16px;border:1px solid var(--border-color,#e8e8e8);background:var(--cream-card,#fff);cursor:pointer">⏭</button>'
    + '</div>';
  if (!playlist.length) {
    list.innerHTML = '<div class="playlist-empty">'
      + '<div class="big-icon">🎵</div>'
      + '<div class="empty-title">还没有歌曲</div>'
      + '<div class="empty-hint">粘贴音乐链接 + 输入歌名<br>支持：YouTube · B站 · 网易云 · QQ音乐 · 酷狗<br>AI 聊天时能看到你的歌单</div>'
      + '</div>';
    list.innerHTML = _bar + list.innerHTML;
  } else {
    var _q = String(window._plSearch || '').trim().toLowerCase();
    var _view = _q ? playlist.filter(function (p) { return String(p.title || '').toLowerCase().indexOf(_q) >= 0; }) : playlist;
    var html = _bar + _tools;
    if (!_view.length) html += '<div style="text-align:center;padding:28px;color:#999;font-size:14px">没找到这首歌 🔍</div>';
    for (var i = 0; i < _view.length; i++) {
      var p = _view[i];
      var isPlaying = _currentPlayingId === p.id;
      var _icons = { 'YouTube': '▶️', 'B站': '📺', '网易云': '🎶', 'QQ音乐': '🎵', '酷狗': '🎤' };
      var _icon = _icons[p.platform] || '🔗';
      html += '<div class="pl-item' + (isPlaying ? ' playing' : '') + '" onclick="playPlaylistItem(' + pJsArg(p.id) + ')">'
        + '<div class="pl-thumb">' + _icon + '</div>'
        + '<div class="pl-info">'
        + '<div class="pl-title">' + pEscAll(p.title) + '</div>'
        + '<div class="pl-meta">'
        + '<span class="pl-platform-tag">' + _icon + ' ' + pEscAll(p.platform || '其他') + '</span>'
        + '<span>' + (p.addedBy === 'ai' ? '🤖 推荐' : '👤') + '</span>'
        + '</div>'
        + '</div>'
        + '<button class="pl-delete" onclick="event.stopPropagation();removePlaylistItem(' + pJsArg(p.id) + ')">✕</button>'
        + '</div>';
    }
    list.innerHTML = html;
  }
}

function exportPlaylist() {
  if (!playlist.length) { showToast('没有歌曲可导出'); return; }
  var data = { exportTime: new Date().toISOString(), version: 1, roomId: activeRoomId, agentId: activeAgentId, playlist: playlist };
  var json = JSON.stringify(data, null, 2);
  saveFileToDevice('共享歌单_' + new Date().toISOString().slice(0,10) + '.json', json, 'application/json;charset=utf-8');
}
function importPlaylist(input) {
  var file = input.files && input.files[0]; if (!file) return;
  if (file.size > 2 * 1024 * 1024) { showToast('文件过大（上限 2MB）❌'); input.value = ''; return; }
  var reader = new FileReader();
  reader.onload = function(e) {
    try {
      var data = JSON.parse(e.target.result);
      if (!data.playlist || !Array.isArray(data.playlist)) throw new Error('格式错误');
      var existUrls = new Set(playlist.map(function(p) { return p.url; }));
      var newItems = [];
      data.playlist.slice(0, 200).forEach(function(p) {
        if (!p || typeof p !== 'object') return;
        var url = pSafeHttpUrl(p.url);
        if (!url || existUrls.has(url)) return;
        existUrls.add(url);
        var platform = getPlatformInfo(url);
        newItems.push({
          id: 'pl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
          title: String(p.title || '未命名歌曲').slice(0, 120),
          url: url,
          platform: platform ? platform.name : '其他',
          platformIcon: platform ? platform.icon : '🔗',
          addedBy: p.addedBy === 'ai' ? 'ai' : 'user',
          addedAt: pSafeNum(p.addedAt, Date.now()),
        });
      });
      playlist = playlist.concat(newItems).slice(0, 500);
      saveData(); renderPlaylistPage();
      showToast('已导入 ' + newItems.length + ' 首歌（共 ' + data.playlist.length + ' 首）📥');
    } catch(err) { showToast('导入失败：格式不正确 ❌'); }
  };
  reader.readAsText(file); input.value = '';
}


// ===== 一起听（本地陪听，不烧 API）=====
function plistenCfg() {
  try { var c = JSON.parse(localStorage.getItem('pent_listen_together') || '{}'); return { on: !!c.on }; }
  catch (e) { return { on: false }; }
}
function plistenSet(on) {
  try { localStorage.setItem('pent_listen_together', JSON.stringify({ on: !!on })); } catch (e) {}
  if (!on) plistenStop(true);
  if (typeof renderPlaylistPage === 'function') renderPlaylistPage();
  if (typeof window.prMusic === 'function' && document.getElementById('pageAppMusic')) { try { window.prMusic(); } catch (e) {} }
  showToast(on ? '🎧 一起听已开：' + (typeof getAgentName === 'function' ? getAgentName() : 'AI') + ' 陪你听（本地点评，不烧 API）' : '🎧 一起听已关');
}
window.plistenCfg = plistenCfg; window.plistenSet = plistenSet;

var PLISTEN_KEYWORD = [
  [/夜|晚安|月亮|星空|星星|midnight|night/i, ['夜里的歌最有味道，灯关小一点听 🌙', '这首适合夜里循环，我陪你一起沉下去', '听着听着就想起深夜没睡的那些天']],
  [/雨|rain/i, ['下雨天的歌，窗外要是真下雨就绝了 🌧️', '这首有雨声的质感，适合发呆']],
  [/爱|心动|喜欢|love|恋/i, ['哎呀，这首有点甜，我假装没听见歌词 💕', '心动预警！你是不是有情况（八卦脸）']],
  [/梦|dream/i, ['梦里的旋律，听完今晚做个好梦 💭', '这首像梦一样飘，我跟着晃']],
  [/海|ocean|sea|浪/i, ['海风的味道来了 🌊 想去海边', '这首一响就想踩沙滩']],
  [/夏|summer/i, ['夏天的歌，汽水和晚风的味道 🍉', '听着就热起来了，空调开大点']],
  [/冬|雪|snow|winter/i, ['冬天的歌，适合裹着被子听 ❄️', '冷冷的旋律，心里倒是暖的']],
  [/风|wind/i, ['风把旋律吹过来了 🍃', '这首适合骑车的时候听']],
  [/光|sun|阳光/i, ['亮亮的一首，心情跟着亮了 ☀️', '这首适合早上听，提神']],
  [/哭|泪|伤|痛|遗憾|分手/i, ['这首有点刀…我陪你听完，不说话也行 🫂', '难过的时候听难过的歌，是种安慰']],
  [/燃|战|fight|power|热血/i, ['燃起来了！🔥 我跟着抖腿', '这首适合干活前打气']],
  [/lofi|lo-fi|jazz|爵士|钢琴|piano/i, ['这种适合当背景音，陪你干活 ☕', '安安静静的，我也跟着安静']],
];
var PLISTEN_START = [
  '《{t}》？选得不错，我把耳朵凑过来了 🎧',
  '开始听《{t}》，我陪你，前奏先别说话',
  '《{t}》！这首我也要听，坐好',
  '嗯，《{t}》，品味在线 ✨',
  '播放《{t}》——我宣布这是我们的歌单时间',
];
var PLISTEN_MID = [
  '这段旋律绝了，记下来 🎵', '跟着节奏点头中…', '副歌要来了吧，我准备好了',
  '听着听着就放松了，你也是吧', '这首越听越有味道', '我偷偷把音量在心里调大了',
  '这段歌词写得真好', '嗯…就是这个感觉', '陪听中，勿扰（但你可以切歌）',
];
var PLISTEN_SWITCH = [
  '切到《{t}》啦，上一首我还没听够呢', '好，换《{t}》，新心情新歌',
  '《{t}》来了，这首我期待一下', '切歌成功，《{t}》走起 🎶',
];
var PLISTEN_PAUSE = ['暂停了？我正听得入神呢 👀', '好，先歇会儿，我等你', '暂停收到，陪听待机中'];
var PLISTEN_RESUME = ['继续！刚才那段我记着呢 🎧', '回来了回来了，接着听', '播放继续，我耳朵没走'];
var PLISTEN_END = ['听完了，还想再来一遍吗 🔁', '一首结束，我鼓掌 👏 下一首？', '余音绕梁…你选下一首吧'];
function _plPick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function plistenComment(kind, title) {
  var t = String(title || '这首歌').slice(0, 40);
  if (kind === 'start' || kind === 'switch') {
    for (var i = 0; i < PLISTEN_KEYWORD.length; i++) {
      if (PLISTEN_KEYWORD[i][0].test(t) && Math.random() < 0.75) return _plPick(PLISTEN_KEYWORD[i][1]);
    }
    return _plPick(kind === 'switch' ? PLISTEN_SWITCH : PLISTEN_START).replace('{t}', t);
  }
  if (kind === 'pause') return _plPick(PLISTEN_PAUSE);
  if (kind === 'resume') return _plPick(PLISTEN_RESUME);
  if (kind === 'end') return _plPick(PLISTEN_END);
  return _plPick(PLISTEN_MID);
}
window.plistenComment = plistenComment;

var _plisten = { title: '', source: '', startedAt: 0, timer: null, comment: '', milestones: {}, elapsedBase: 0 };
function _plistenFmt(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function plistenBarHtml(id) {
  var on = plistenCfg().on;
  var name = (typeof getAgentName === 'function' ? getAgentName() : 'AI');
  var h = '<div id="' + id + '" style="margin:8px 12px;padding:10px 12px;border-radius:14px;background:var(--cream-card,#fff);border:1px solid var(--border-color,#eee)">'
    + '<div style="display:flex;align-items:center;gap:8px">'
    + '<span style="font-size:18px">🎧</span>'
    + '<div style="flex:1;min-width:0"><div style="font-size:14px;font-weight:700">一起听</div>'
    + '<div style="font-size:11px;color:#999">' + pEscAll(name) + ' 陪听 · 本地点评不烧 API · 默认关</div></div>'
    + '<button onclick="plistenSet(' + (!on) + ')" style="padding:6px 14px;border-radius:16px;border:none;cursor:pointer;font-size:13px;font-weight:700;'
    + (on ? 'background:var(--accent,#07c160);color:#fff' : 'background:#eee;color:#666') + '">' + (on ? '开' : '关') + '</button></div>';
  if (on && _plisten.title) {
    h += '<div style="margin-top:8px;font-size:13px;line-height:1.5"><b>' + pEscAll(name) + '：</b>' + pEscAll(_plisten.comment || '陪你听中…') + '</div>'
      + '<div style="margin-top:4px;font-size:12px;color:#999">🎵 ' + pEscAll(_plisten.title.slice(0, 40)) + ' · <span class="plisten-clock">一起听了 ' + _plistenFmt(_plisten.elapsedBase + (Date.now() - _plisten.startedAt) / 1000) + '</span></div>';
    if (_plisten.source === 'playlist') {
      h += '<div style="display:flex;gap:8px;margin-top:8px">'
        + '<button onclick="pplaylistStep(-1)" style="flex:1;padding:7px;border-radius:12px;border:1px solid var(--border-color,#e8e8e8);background:none;cursor:pointer">⏮ 上一首</button>'
        + '<button onclick="pplaylistStep(1)" style="flex:1;padding:7px;border-radius:12px;border:1px solid var(--border-color,#e8e8e8);background:none;cursor:pointer">下一首 ⏭</button></div>';
    }
  } else if (on) {
    h += '<div style="margin-top:8px;font-size:13px;color:#999">' + pEscAll(name) + ' 已就座，点一首歌开始陪听 🎶</div>';
  }
  return h + '</div>';
}
window.plistenBarHtml = plistenBarHtml;
function _plistenRefreshBars() {
  var a = document.getElementById('plListenBarWrap');
  if (a) a.innerHTML = plistenBarHtml('plListenBar');
  var b = document.getElementById('pmListenBarWrap');
  if (b) b.innerHTML = plistenBarHtml('pmListenBar');
}
function plistenStart(title, source, kind) {
  if (!plistenCfg().on) return;
  var switching = !!_plisten.title && _plisten.title !== title;
  _plisten.title = String(title || '未知歌曲');
  _plisten.source = source || '';
  _plisten.startedAt = Date.now();
  _plisten.elapsedBase = 0;
  _plisten.milestones = {};
  _plisten.comment = plistenComment(kind || (switching ? 'switch' : 'start'), _plisten.title);
  if (_plisten.timer) clearInterval(_plisten.timer);
  var lastCommentAt = Date.now();
  _plisten.timer = setInterval(function () {
    if (!plistenCfg().on || !_plisten.title) { clearInterval(_plisten.timer); _plisten.timer = null; return; }
    var elapsed = _plisten.elapsedBase + (Date.now() - _plisten.startedAt) / 1000;
    document.querySelectorAll('.plisten-clock').forEach(function (el) { el.textContent = '一起听了 ' + _plistenFmt(elapsed); });
    // 里程碑点评（本地陪听同步进度感）
    var marks = [60, 180, 300];
    for (var i = 0; i < marks.length; i++) {
      if (elapsed >= marks[i] && !_plisten.milestones[marks[i]]) {
        _plisten.milestones[marks[i]] = true;
        _plisten.comment = marks[i] === 60 ? '听了一分钟了，这首渐入佳境 🎵' : marks[i] === 180 ? '三分钟了，我完全沉浸了' : '五分钟！这首是真爱吧，我陪你循环';
        lastCommentAt = Date.now();
        _plistenRefreshBars();
      }
    }
    if (Date.now() - lastCommentAt > 75000) {
      lastCommentAt = Date.now();
      _plisten.comment = plistenComment('mid', _plisten.title);
      _plistenRefreshBars();
    }
  }, 1000);
  _plistenRefreshBars();
}
function plistenEvent(kind) {
  if (!plistenCfg().on || !_plisten.title) return;
  if (kind === 'pause') { _plisten.elapsedBase += (Date.now() - _plisten.startedAt) / 1000; _plisten.startedAt = Date.now(); }
  if (kind === 'resume') { _plisten.startedAt = Date.now(); }
  _plisten.comment = plistenComment(kind, _plisten.title);
  _plistenRefreshBars();
}
function plistenTick(cur, dur) {
  // 音乐 App 真实进度同步：25/50/75% 里程碑点评
  if (!plistenCfg().on || !_plisten.title || !dur || !isFinite(dur)) return;
  var pct = cur / dur;
  var marks = [[0.25, '四分之一了，前奏的铺垫没白等 🎵'], [0.5, '一半了，副歌应该封神了吧'], [0.75, '快听完了，有点舍不得']];
  for (var i = 0; i < marks.length; i++) {
    var key = 'pct' + marks[i][0];
    if (pct >= marks[i][0] && !_plisten.milestones[key]) {
      _plisten.milestones[key] = true;
      _plisten.comment = marks[i][1];
      _plistenRefreshBars();
    }
  }
  document.querySelectorAll('.plisten-clock').forEach(function (el) {
    el.textContent = '进度 ' + _plistenFmt(cur) + ' / ' + _plistenFmt(dur) + '（' + Math.round(pct * 100) + '%）';
  });
}
function plistenStop(silent) {
  if (_plisten.timer) { clearInterval(_plisten.timer); _plisten.timer = null; }
  var had = !!_plisten.title;
  _plisten.title = ''; _plisten.comment = ''; _plisten.milestones = {};
  if (had && !silent) _plistenRefreshBars();
  else _plistenRefreshBars();
}
window.plistenStart = plistenStart; window.plistenEvent = plistenEvent;
window.plistenTick = plistenTick; window.plistenStop = plistenStop;

function pplaylistStep(dir) {
  if (!playlist.length) { showToast('歌单是空的 🎵'); return; }
  var idx = playlist.findIndex(function (p) { return p.id === _currentPlayingId; });
  var next = idx < 0 ? playlist[0] : playlist[(idx + dir + playlist.length) % playlist.length];
  playPlaylistItem(next.id);
}
window.pplaylistStep = pplaylistStep;
function pplaylistShuffle() {
  if (!playlist.length) { showToast('歌单是空的 🎵'); return; }
  playPlaylistItem(playlist[Math.floor(Math.random() * playlist.length)].id);
}
window.pplaylistShuffle = pplaylistShuffle;
