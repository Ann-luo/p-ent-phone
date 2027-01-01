// ===== shared safety helpers (features + lazy apps) =====
function pEscAll(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')}
// Safe JS-string argument inside an inline onclick="f(...)": JSON quotes, HTML-escaped.
function pJsArg(v){return pEscAll(JSON.stringify(String(v==null?'':v)))}
function pSafeImgSrc(s){
  if(typeof s!=='string')return '';
  s=s.trim();
  if(/^data:image\/(png|jpe?g|gif|webp|bmp|svg\+xml);base64,[A-Za-z0-9+/=\s]+$/i.test(s))return s;
  if(/^blob:[^\s"'<>]+$/i.test(s))return s;
  if(/^data:image\/svg\+xml;utf8,/i.test(s)&&s.length<=60000){try{if(!/script|on\w+\s*=|javascript:/i.test(decodeURIComponent(s.slice(20))))return s}catch(e){}return ''}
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
  { name: '酷狗',      pattern: /kugou\.com\//i,                                   icon: '🎤', example: 'kugou.com/song/#hash=6D80B2E0F43C8D4A…（无内嵌，跳转听）', embed: null, extract: null, external: '酷狗没有官方内嵌播放器，点歌会跳转去酷狗听' },
  { name: '汽水音乐',  pattern: /(qishui|music)\.douyin\.com\//i,                   icon: '🥤', example: 'qishui.douyin.com/…（无内嵌，跳转听）', embed: null, extract: null, external: '汽水音乐没有官方内嵌播放器，点歌会跳转去汽水音乐听' },
  { name: '抖音',      pattern: /douyin\.com\//i,                                  icon: '🎬', example: 'douyin.com/video/…（无内嵌，跳转看）', embed: null, extract: null, external: '抖音没有官方内嵌播放器，点歌会跳转去抖音看' },
  { name: '酷我',      pattern: /kuwo\.(cn|com)\//i,                               icon: '🎶', example: 'kuwo.cn/play_detail/…（无内嵌，跳转听）', embed: null, extract: null, external: '酷我没有官方内嵌播放器，点歌会跳转去酷我听' },
];

function detectPlatform() {
  var url = document.getElementById('plUrlInput').value.trim();
  var hint = document.getElementById('plPlatformHint');
  if (!url) { hint.innerHTML = "<!--pi:3f71d8237049eb-->💡 内嵌播：▶️YouTube · 📺B站 · 🎶网易云 · 🎵QQ音乐 · 🎵MP3/MP4直链；跳转听：🎤酷狗 · 🥤汽水 · 🎬抖音 · 🎶酷我（无官方内嵌播放器）<!--/pi--><br><span style=\"font-size:10px;color:#bbb;\"><!--pi:69ba3531096612-->📋 格式：youtube.com/watch?v=xxx · bilibili.com/video/BVxxx · music.163.com/#/song?id=xxx · kugou.com/song/#hash=xxx<!--/pi--></span>"; hint.style.color = '#aaa'; return null; }
  for (var i = 0; i < PLATFORM_DETECT.length; i++) {
    if (PLATFORM_DETECT[i].pattern.test(url)) {
      hint.innerHTML = '✅ 检测到：' + PLATFORM_DETECT[i].icon + ' ' + PLATFORM_DETECT[i].name + (PLATFORM_DETECT[i].external ? "<!--pi:939f8e03ea2f4f-->（跳转播放）<!--/pi--><br><span style=\"font-size:10px;color:#888;\">" + PLATFORM_DETECT[i].external + '</span>' : "<br><span style=\"font-size:10px;color:#888;\"><!--pi:371b645de331d1-->📋 示例：<!--/pi-->" + PLATFORM_DETECT[i].example + '</span>');
      hint.style.color = 'var(--wechat-green)';
      return PLATFORM_DETECT[i];
    }
  }
  hint.innerHTML = "<!--pi:79004f84598a3c-->⚠️ 未识别平台，将作为普通链接保存<!--/pi--><br><span style=\"font-size:10px;color:#aaa;\"><!--pi:de383808c49249-->📋 内嵌播：YouTube · B站 · 网易云 · QQ音乐 · MP3/MP4直链；跳转听：酷狗 · 汽水音乐 · 抖音 · 酷我<!--/pi--></span>";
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

  if (!itemUrl) { showToast(PI18n.t("b29aa5a866afa2")); return; }
  itemUrl = pSafeHttpUrl(itemUrl);
  if (!itemUrl) { showToast(PI18n.t("67b97e98ba412e")); return; }
  itemTitle = itemTitle.slice(0, 120);
  if (!itemTitle) { itemTitle = '未命名歌曲'; }

  if (playlist.length >= 500) { showToast(PI18n.t("65d79632f6c31c")); return; }
  // Check duplicate URL
  for (var i = 0; i < playlist.length; i++) {
    if (playlist[i].url === itemUrl) { showToast(PI18n.t("0239150b3ecca5")); return; }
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
  document.getElementById('plPlatformHint').innerHTML = "<!--pi:3f71d8237049eb-->💡 内嵌播：▶️YouTube · 📺B站 · 🎶网易云 · 🎵QQ音乐 · 🎵MP3/MP4直链；跳转听：🎤酷狗 · 🥤汽水 · 🎬抖音 · 🎶酷我（无官方内嵌播放器）<!--/pi--><br><span style=\"font-size:10px;color:#bbb;\"><!--pi:69ba3531096612-->📋 格式：youtube.com/watch?v=xxx · bilibili.com/video/BVxxx · music.163.com/#/song?id=xxx · kugou.com/song/#hash=xxx<!--/pi--></span>";
  document.getElementById('plPlatformHint').style.color = '#aaa';

  saveData();
  renderPlaylistPage();
  showToast(PI18n.t("7b107e001da462") + itemTitle + ' 🎵');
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
  if (typeof pUndoToast === 'function') pUndoToast(PI18n.t("4b690170aa1d93") + String(target.title).slice(0, 20) + '》', function () {
    playlist.splice(Math.min(idx, playlist.length), 0, target);
    saveData(); renderPlaylistPage(); showToast(PI18n.t("e685c97540d3e0"));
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
  } else if (/\.(mp4|webm|mov|m4v|mp3|wav|ogg|m4a|aac|flac)(\?|#|$)/i.test(item.url)) {
    // MP3/MP4 直链在歌单内直接播（视频带画面）
    var safeM = pSafeHttpUrl(item.url);
    if (!safeM) { showToast(PI18n.t("b0561806b25799")); return; }
    _currentPlayingId = plId;
    var pd = document.getElementById('playlistNowPlaying');
    var fr = document.getElementById('playlistIframe');
    if (!pd || !fr) return;
    var isVid = /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(item.url);
    var doc = '<!doctype html><body style="margin:0;background:#000;display:flex;align-items:center;justify-content:center;height:100vh">'
      + (isVid ? '<video src="' + pEscAll(safeM) + '" controls autoplay playsinline style="width:100%;height:100%;object-fit:contain"></video>'
               : '<audio src="' + pEscAll(safeM) + '" controls autoplay style="width:92%"></audio>') + '</body>';
    fr.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
    fr.removeAttribute('referrerpolicy');
    fr.srcdoc = doc;
    pd.classList.add('show');
    renderPlaylistPage();
    if (typeof plistenStart === 'function') plistenStart(item.title, 'playlist');
  } else {
    var safe = pSafeHttpUrl(item.url);
    if (!safe) { showToast(PI18n.t("b0561806b25799")); return; }
    window.open(safe, '_blank', 'noopener,noreferrer');
    showToast(platform && platform.external
      ? '↗ ' + platform.external + PI18n.t("f459c396319b10")
      : PI18n.t("453015a4a00cfb"));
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
    + "<input id=\"plSearchInput\" type=\"text\" placeholder=\"🔍 搜歌名\" data-pi-placeholder=\"1fdd052ef0c88b\" value=\"" + pEscAll(window._plSearch || '') + '" oninput="pplaylistSearchInput(this.value)" style="flex:1;padding:8px 12px;border-radius:16px;border:1px solid var(--border-color,#e8e8e8);background:var(--cream-card,#fff);color:var(--ink,#333);font-size:14px;outline:none;box-sizing:border-box">'
    + "<button onclick=\"pplaylistShuffle()\" title=\"随机播放\" style=\"padding:8px 14px;border-radius:16px;border:1px solid var(--border-color,#e8e8e8);background:var(--cream-card,#fff);cursor:pointer\" data-pi-title=\"f34b7ce61098e5\"><!--pi:528f0fb51c46f2-->🔀 随机<!--/pi--></button>"
    + "<button onclick=\"pplaylistStep(1)\" title=\"下一首\" style=\"padding:8px 14px;border-radius:16px;border:1px solid var(--border-color,#e8e8e8);background:var(--cream-card,#fff);cursor:pointer\" data-pi-title=\"486e42475adb45\">⏭</button>"
    + '</div>';
  if (!playlist.length) {
    list.innerHTML = '<div class="playlist-empty">'
      + '<div class="big-icon">🎵</div>'
      + "<div class=\"empty-title\"><!--pi:103aa878972baa-->还没有歌曲<!--/pi--></div>"
      + "<div class=\"empty-hint\"><!--pi:d7fbb9bca54a4e-->粘贴音乐链接 + 输入歌名<!--/pi--><br><!--pi:58b72242b6271f-->内嵌播：YouTube · B站 · 网易云 · QQ音乐 · MP3/MP4直链；跳转听：酷狗 · 汽水音乐 · 抖音 · 酷我<!--/pi--><br><!--pi:c2c1136372ea6b-->AI 聊天时能看到你的歌单<!--/pi--></div>"
      + '</div>';
    list.innerHTML = _bar + list.innerHTML;
  } else {
    var _q = String(window._plSearch || '').trim().toLowerCase();
    var _view = _q ? playlist.filter(function (p) { return String(p.title || '').toLowerCase().indexOf(_q) >= 0; }) : playlist;
    var html = _bar + _tools;
    if (!_view.length) html += "<div style=\"text-align:center;padding:28px;color:#999;font-size:14px\"><!--pi:cc7523ec142f09-->没找到这首歌 🔍<!--/pi--></div>";
    for (var i = 0; i < _view.length; i++) {
      var p = _view[i];
      var isPlaying = _currentPlayingId === p.id;
      var _icons = { 'YouTube': '▶️', 'B站': '📺', '网易云': '🎶', 'QQ音乐': '🎵', '酷狗': '🎤', '汽水音乐': '🥤', '抖音': '🎬', '酷我': '🎶' };
      var _icon = _icons[p.platform] || '🔗';
      html += '<div class="pl-item' + (isPlaying ? ' playing' : '') + '" onclick="playPlaylistItem(' + pJsArg(p.id) + ')">'
        + '<div class="pl-thumb">' + _icon + '</div>'
        + '<div class="pl-info">'
        + '<div class="pl-title">' + pEscAll(p.title) + '</div>'
        + '<div class="pl-meta">'
        + '<span class="pl-platform-tag">' + _icon + ' ' + pEscAll(p.platform || '其他') + ((p.platform === '酷狗' || p.platform === '汽水音乐' || p.platform === '抖音' || p.platform === '酷我') ? PI18n.t("c57fb52bcce6fb") : '') + '</span>'
        + '<span>' + (p.addedBy === 'ai' ? PI18n.t("481656196df043") : '👤') + '</span>'
        + '</div>'
        + '</div>'
        + '<button class="pl-delete" onclick="event.stopPropagation();removePlaylistItem(' + pJsArg(p.id) + ')">✕</button>'
        + '</div>';
    }
    list.innerHTML = html;
  }
}

function exportPlaylist() {
  if (!playlist.length) { showToast(PI18n.t("43dabb51a87b82")); return; }
  var data = { exportTime: new Date().toISOString(), version: 1, roomId: activeRoomId, agentId: activeAgentId, playlist: playlist };
  var json = JSON.stringify(data, null, 2);
  saveFileToDevice('共享歌单_' + new Date().toISOString().slice(0,10) + '.json', json, 'application/json;charset=utf-8');
}
function importPlaylist(input) {
  var file = input.files && input.files[0]; if (!file) return;
  if (file.size > 2 * 1024 * 1024) { showToast(PI18n.t("31c61dbc7cc3f4")); input.value = ''; return; }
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
      showToast(PI18n.t("2a9010137d7ba1") + newItems.length + PI18n.t("0776765b7e9c4c") + data.playlist.length + PI18n.t("78411ec3802a36"));
    } catch(err) { showToast(PI18n.t("4f9bfc339858b6")); }
  };
  reader.readAsText(file); input.value = '';
}


// ===== 一起听（本地/API 双套点评）=====
// 一起听开关默认关；API 点评开关也默认关：关=本地模板点评不烧 API，
// 开=每次点评（开歌/切歌/里程碑/暂停继续/结束）调用一次当前模型 API，按人设+歌名生成，
// 产生少量 token 费用；调用失败/没配模型自动降级本地点评，不卡播放。
function plistenCfg() {
  try { var c = PStore.ls.getJSON('pent_listen_together', {}) || {}; return { on: !!c.on, apiOn: c.apiOn === true }; }
  catch (e) { return { on: false, apiOn: false }; }
}
function _plistenSaveCfg(patch) {
  var c = Object.assign(plistenCfg(), patch || {});
  try { PStore.ls.setJSON('pent_listen_together', c); } catch (e) {}
  return c;
}
function plistenSet(on) {
  on = !!on;
  var c = _plistenSaveCfg({ on: on });
  if (!on && typeof plistenStop === 'function') { try { plistenStop(true); } catch (e) {} }
  // 只就地刷新陪听条一次：整页重渲染歌单/音乐 App 会让开关闪现、列表跳动，
  // 且陪听开关状态只影响陪听条本身，不需要重建整页（v4.6.2 修闪现）
  try { if (typeof _plistenRefreshBars === 'function') _plistenRefreshBars(); } catch (e) {}
  if (typeof showToast === 'function') showToast(on ? PI18n.t("91337a0a6d9334") + (typeof getAgentName === 'function' ? getAgentName() : 'AI') + PI18n.t("0d851202b9c8ae") + (c.apiOn ? PI18n.t("6ea2381a6ca3d9") : PI18n.t("586209c4d5520a")) + '）' : PI18n.t("a6eb57e0532c68"));
}
function plistenApiSet(on) {
  on = !!on;
  _plistenSaveCfg({ apiOn: on });
  try { if (typeof _plistenRefreshBars === 'function') _plistenRefreshBars(); } catch (e) {}
  if (typeof showToast === 'function') showToast(on ? PI18n.t("bd200fa18f5bf0") : PI18n.t("d238ac4e86ce2f"));
}
window.plistenCfg = plistenCfg; window.plistenSet = plistenSet; window.plistenApiSet = plistenApiSet;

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

// API 点评：按人设+歌名+场景生成一句；防并发/防过期（切歌后旧回复不覆盖），失败保留本地点评
var _plistenApiGen = 0;
function _plistenSetComment(kind, title) {
  var local = plistenComment(kind, title);
  _plisten.comment = local;
  if (!plistenCfg().apiOn || typeof pchatCompletion !== 'function') return;
  var gen = ++_plistenApiGen;
  var agent = (typeof getCurrentAgent === 'function') ? getCurrentAgent() : {};
  var scene = { start: '刚开始播放', switch: '刚切到这首', mid: '听了一会儿', pause: '她暂停了', resume: '她继续播放了', end: '这首听完了', milestone: '听到了一个进度节点' }[kind] || '陪听中';
  var sys = '你是「' + (agent.name || 'AI助手') + '」。人设：' + String(agent.personaTemplate || agent.persona || '').slice(0, 800)
    + '\n你正陪她一起听歌。场景：' + scene + '，歌名：《' + String(title || '未知歌曲').slice(0, 60) + '》。'
    + '请按你的人设说一句陪听点评，15到45个汉字，像真人一起听时随口说的话，不要套模板、不要解释、不要引号、不要假装听到了具体歌词细节（你只知道歌名），只输出点评本身。';
  try {
    pchatCompletion([{ role: 'system', content: sys }, { role: 'user', content: '说一句陪听点评。' }], { stream: false, maxTokens: 120, temperature: 0.9 }).then(function (t) {
      var txt = String(t || '').trim().replace(/^["“]|["”]$/g, '').split('\n')[0].slice(0, 90);
      // 过期守卫：已切歌/已关一起听/已关 API 点评，旧回复丢弃，不覆盖当前点评
      if (!txt || gen !== _plistenApiGen || !_plisten.title || _plisten.title !== title) return;
      if (!plistenCfg().on || !plistenCfg().apiOn) return;
      _plisten.comment = txt;
      _plistenRefreshBars();
    }).catch(function () { /* 失败保留本地点评 */ });
  } catch (e) { /* 同步抛错也保留本地点评 */ }
}
window._plistenSetComment = _plistenSetComment;

var _plisten = { title: '', source: '', startedAt: 0, timer: null, comment: '', milestones: {}, elapsedBase: 0 };
function _plistenFmt(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function plistenBarHtml(id) {
  var on = plistenCfg().on;
  var name = (typeof getAgentName === 'function' ? getAgentName() : 'AI');
  var h = '<div id="' + id + '" style="margin:8px 12px;padding:10px 12px;border-radius:14px;background:var(--cream-card,#fff);border:1px solid var(--border-color,#eee)">'
    + '<div style="display:flex;align-items:center;gap:8px">'
    + '<span style="font-size:18px">🎧</span>'
    + "<div style=\"flex:1;min-width:0\"><div style=\"font-size:14px;font-weight:700\"><!--pi:c10957a0967e86-->一起听<!--/pi--></div>"
    + '<div style="font-size:11px;color:#999">' + pEscAll(name) + PI18n.t("1f111663b0caf5") + (plistenCfg().apiOn ? PI18n.t("549eb18990f891") : PI18n.t("76f590a748baed")) + " <!--pi:79d075d434c6b9-->· 默认关<!--/pi--></div></div>"
    + '<button type="button" aria-pressed="' + on + '" onclick="plistenSet(' + (!on) + ')" style="min-width:52px;min-height:44px;padding:6px 14px;border-radius:16px;border:none;cursor:pointer;font-size:13px;font-weight:700;'
    + (on ? 'background:var(--accent,#07c160);color:#fff' : 'background:#eee;color:#666') + '">' + (on ? PI18n.t("39eae64cfc41ef") : PI18n.t("5d0ae622f61f8e")) + '</button></div>'
    // API 点评开关行常驻渲染（开/关同高，陪听条不跳）：默认关=本地点评，开=每次点评调用模型少量 token
    + '<div style="display:flex;align-items:center;gap:8px;margin-top:8px"><span style="font-size:13px">🤖</span>'
    + "<div style=\"flex:1;min-width:0\"><div style=\"font-size:13px;font-weight:600\"><!--pi:2e477626f6d365-->API 点评<!--/pi--></div>"
    + '<div style="font-size:11px;color:#999"><!--pi:3142770b12db13-->默认关=本地点评不烧 API；开=按人设生成，每次点评少量 token，失败自动降级本地<!--/pi--></div></div>'
    + '<button type="button" aria-pressed="' + plistenCfg().apiOn + '" onclick="plistenApiSet(' + (!plistenCfg().apiOn) + ')" style="min-width:52px;min-height:44px;padding:6px 14px;border-radius:16px;border:none;cursor:pointer;font-size:13px;font-weight:700;'
    + (plistenCfg().apiOn ? 'background:var(--accent,#07c160);color:#fff' : 'background:#eee;color:#666') + '">' + (plistenCfg().apiOn ? PI18n.t("39eae64cfc41ef") : PI18n.t("5d0ae622f61f8e")) + '</button></div>';
  if (on && _plisten.title) {
    h += '<div style="margin-top:8px;font-size:13px;line-height:1.5"><b>' + pEscAll(name) + '：</b>' + pEscAll(_plisten.comment || '陪你听中…') + '</div>'
      + '<div style="margin-top:4px;font-size:12px;color:#999">🎵 ' + pEscAll(_plisten.title.slice(0, 40)) + " · <span class=\"plisten-clock\"><!--pi:c0adb88dcb5291-->一起听了<!--/pi--> " + _plistenFmt(_plisten.elapsedBase + (Date.now() - _plisten.startedAt) / 1000) + '</span></div>';
    if (_plisten.source === 'playlist') {
      h += '<div style="display:flex;gap:8px;margin-top:8px">'
        + "<button onclick=\"pplaylistStep(-1)\" style=\"flex:1;padding:7px;border-radius:12px;border:1px solid var(--border-color,#e8e8e8);background:none;cursor:pointer\"><!--pi:0fa147c959ec0a-->⏮ 上一首<!--/pi--></button>"
        + "<button onclick=\"pplaylistStep(1)\" style=\"flex:1;padding:7px;border-radius:12px;border:1px solid var(--border-color,#e8e8e8);background:none;cursor:pointer\"><!--pi:a547e5804f1c30-->下一首 ⏭<!--/pi--></button></div>";
    }
  } else if (on) {
    h += '<div style="margin-top:8px;font-size:13px;color:#999">' + pEscAll(name) + " <!--pi:0d551d0e740455-->已就座，点一首歌开始陪听 🎶<!--/pi--></div>";
  } else {
    // 关状态留同高提示行：开关开/关陪听条高度不变，下面列表不跳、不闪
    h += "<div style=\"margin-top:8px;font-size:13px;color:#999\"><!--pi:852a71db29a6f6-->打开后<!--/pi--> " + pEscAll(name) + PI18n.t("5cf886121dd172") + (plistenCfg().apiOn ? PI18n.t("f867cab1c45d50") : PI18n.t("76f590a748baed")) + ' 🎶</div>';
  }
  return h + '</div>';
}
window.plistenBarHtml = plistenBarHtml;
function _plistenRefreshBars() {
  // 内容没变就不换 DOM：定时点评/重复刷新时避免陪听条闪现、按钮节点被换掉丢焦点
  [['plListenBarWrap', 'plListenBar'], ['pmListenBarWrap', 'pmListenBar']].forEach(function (pair) {
    var wrap = document.getElementById(pair[0]);
    if (!wrap) return;
    var html = plistenBarHtml(pair[1]);
    if (wrap.__plistenHtml === html && wrap.firstChild) return;
    wrap.__plistenHtml = html;
    wrap.innerHTML = html;
  });
}
function plistenStart(title, source, kind) {
  if (!plistenCfg().on) return;
  var switching = !!_plisten.title && _plisten.title !== title;
  _plisten.title = String(title || '未知歌曲');
  _plisten.source = source || '';
  _plisten.startedAt = Date.now();
  _plisten.elapsedBase = 0;
  _plisten.milestones = {};
  _plistenSetComment(kind || (switching ? 'switch' : 'start'), _plisten.title);
  if (_plisten.timer) clearInterval(_plisten.timer);
  var lastCommentAt = Date.now();
  _plisten.timer = setInterval(function () {
    if (!plistenCfg().on || !_plisten.title) { clearInterval(_plisten.timer); _plisten.timer = null; return; }
    var elapsed = _plisten.elapsedBase + (Date.now() - _plisten.startedAt) / 1000;
    document.querySelectorAll('.plisten-clock').forEach(function (el) { el.textContent = PI18n.t("4187eb498d49cc") + _plistenFmt(elapsed); });
    // 里程碑点评（本地陪听同步进度感）
    var marks = [60, 180, 300];
    for (var i = 0; i < marks.length; i++) {
      if (elapsed >= marks[i] && !_plisten.milestones[marks[i]]) {
        _plisten.milestones[marks[i]] = true;
        if (plistenCfg().apiOn) _plistenSetComment('milestone', _plisten.title);
        else _plisten.comment = marks[i] === 60 ? '听了一分钟了，这首渐入佳境 🎵' : marks[i] === 180 ? '三分钟了，我完全沉浸了' : '五分钟！这首是真爱吧，我陪你循环';
        lastCommentAt = Date.now();
        _plistenRefreshBars();
      }
    }
    if (Date.now() - lastCommentAt > 75000) {
      lastCommentAt = Date.now();
      _plistenSetComment('mid', _plisten.title);
      _plistenRefreshBars();
    }
  }, 1000);
  _plistenRefreshBars();
}
function plistenEvent(kind) {
  if (!plistenCfg().on || !_plisten.title) return;
  if (kind === 'pause') { _plisten.elapsedBase += (Date.now() - _plisten.startedAt) / 1000; _plisten.startedAt = Date.now(); }
  if (kind === 'resume') { _plisten.startedAt = Date.now(); }
  _plistenSetComment(kind, _plisten.title);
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
      if (plistenCfg().apiOn) _plistenSetComment('milestone', _plisten.title);
      else _plisten.comment = marks[i][1];
      _plistenRefreshBars();
    }
  }
  document.querySelectorAll('.plisten-clock').forEach(function (el) {
    el.textContent = PI18n.t("755ca1516d681c") + _plistenFmt(cur) + ' / ' + _plistenFmt(dur) + '（' + Math.round(pct * 100) + '%）';
  });
}
function plistenStop(silent) {
  if (_plisten.timer) { clearInterval(_plisten.timer); _plisten.timer = null; }
  _plisten.title = ''; _plisten.comment = ''; _plisten.milestones = {};
  // silent=调用方（plistenSet）随后统一刷新一次，这里再刷会连换两遍 DOM 闪现
  if (!silent) _plistenRefreshBars();
}
window.plistenStart = plistenStart; window.plistenEvent = plistenEvent;
window.plistenTick = plistenTick; window.plistenStop = plistenStop;

function pplaylistStep(dir) {
  if (!playlist.length) { showToast(PI18n.t("f76821b64c3ffb")); return; }
  var idx = playlist.findIndex(function (p) { return p.id === _currentPlayingId; });
  var next = idx < 0 ? playlist[0] : playlist[(idx + dir + playlist.length) % playlist.length];
  playPlaylistItem(next.id);
}
window.pplaylistStep = pplaylistStep;
function pplaylistShuffle() {
  if (!playlist.length) { showToast(PI18n.t("f76821b64c3ffb")); return; }
  playPlaylistItem(playlist[Math.floor(Math.random() * playlist.length)].id);
}
window.pplaylistShuffle = pplaylistShuffle;
