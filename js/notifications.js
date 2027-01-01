// ===== js/notifications.js — 通知中心 =====
// 安全：标题/正文/图标/分类/id 一律转义或白名单校验后才进 innerHTML。
// 兼容现有 pnotify({title,text,icon,silent,sys,target}) 调用，新增可选
// cat/category/type（msg|social|sys|other 或中文名）；不传则按
// target/sys/icon/标题推断。打开通知中心不再自动全标已读：单条点击
// 标已读并跳 target，「全部已读/清理已读/清除全部」各自独立。
var _PN_MAX = 50;
var _PN_CATS = [
  { id: 'all', label: '全部' }, { id: 'msg', label: '消息' },
  { id: 'social', label: '互动' }, { id: 'sys', label: '系统' },
  { id: 'other', label: '其他' }
];
var _pnFilter = 'all';
var _pnBannerTimer = null;
var _pnBannerGen = 0; // 横幅代次：旧定时器/旧点击不许关掉新横幅
var _pnSeq = 0;

function _pnEsc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
// 按码点截断，避免把 emoji 的代理对切一半显示成乱码
function _pnSlice(s, n) { return Array.from(String(s == null ? '' : s)).slice(0, n).join(''); }
function _pnCatOf(o) {
  o = o || {};
  var raw = String(o.cat || o.category || o.type || '').toLowerCase();
  var alias = { message: 'msg', '消息': 'msg', interaction: 'social', forum: 'social',
    '互动': 'social', '论坛': 'social', system: 'sys', '系统': 'sys' };
  if (alias[raw]) return alias[raw];
  if (raw === 'msg' || raw === 'social' || raw === 'sys' || raw === 'other') return raw;
  var t = String(o.target || ''), s = String(o.title || '') + ' ' + String(o.text || '');
  if (t === 'paMessages' || t === 'phone' || /短信|私信|发来消息|主动找你/.test(s)) return 'msg';
  if (t === 'paForum' || t === 'paCottage' || /论坛|新回复|回复了|点赞|朋友圈|小屋/.test(s)) return 'social';
  if (o.sys === true || t === 'paClock' || t === 'paSettings' || /闹钟|倒计时|系统|失败|未设置|过大|上限|警告/.test(s) || o.icon === '⚠️' || o.icon === '⏰') return 'sys';
  return 'other';
}
function _pnSanitize(n, i) {
  if (!n || typeof n !== 'object' || Array.isArray(n)) return null;
  var time = Number(n.time);
  return {
    id: (typeof n.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(n.id)) ? n.id
      : 'nt_legacy_' + (isFinite(time) ? Math.floor(time) : 0) + '_' + i,
    title: _pnSlice(n.title == null ? '通知' : n.title, 120),
    text: _pnSlice(n.text == null ? '' : n.text, 500),
    icon: (typeof n.icon === 'string' && n.icon.indexOf('<') < 0) ? _pnSlice(n.icon, 4) : '🔔',
    time: (isFinite(time) && time > 0) ? time : Date.now(),
    read: n.read === true,
    target: (typeof n.target === 'string' && /^[A-Za-z0-9_]+$/.test(n.target)) ? n.target : '',
    cat: _pnCatOf(n),
    agentId: (typeof n.agentId === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(n.agentId)) ? n.agentId : '',
    important: n.important === true
  };
}
var _pnotifs = [];
try {
  var _pnSaved = PStore.ls.getJSON('pent_notifs', []);
  if (Array.isArray(_pnSaved)) {
    var _pnSeen = {};
    _pnSaved.forEach(function (n, i) {
      var s = _pnSanitize(n, i);
      if (s && !_pnSeen[s.id]) { _pnSeen[s.id] = 1; _pnotifs.push(s); }
    });
    _pnotifs = _pnotifs.slice(0, _PN_MAX);
  }
} catch (e) { _pnotifs = []; }

function _pnotifSave() {
  _pnotifs = _pnotifs.slice(0, _PN_MAX);
  try { PStore.ls.setJSON('pent_notifs', _pnotifs); }
  catch (e) { // 配额满：砍到最近 20 条再试一次，不抛错打断调用方
    try { _pnotifs = _pnotifs.slice(0, 20); PStore.ls.setJSON('pent_notifs', _pnotifs); } catch (e2) {}
  }
}
function _pnotifUnread(cat) {
  return _pnotifs.filter(function (n) { return !n.read && (!cat || cat === 'all' || n.cat === cat); }).length;
}
// 角标：只数未读。注意 shell.js（后加载）也定义了 pupdateBadges，会覆盖
// 本文件版本，且它数的是通知总数还带 4 秒节流——已读后角标不消、连发不更新。
// 对策：本文件内部走 _pnUpdateBadge；DOMContentLoaded 时把 shell 版包一层
// （保留它更新短信角标的部分，通知角标随后用未读数覆盖校准）。
function _pnUpdateBadge() {
  var c = _pnotifUnread();
  var label = c > 99 ? '99+' : String(c);
  try {
    // 桌面页与 Dock 可能各有一份 badge_paNotify（重复 id），全部更新
    var els = [];
    document.querySelectorAll('[id="badge_paNotify"],[data-notif-badge]')
      .forEach(function (el) { els.push(el); });
    if (!els.length) {
      var b = document.getElementById('badge_paNotify');
      if (b) els.push(b);
    }
    els.forEach(function (el) {
      el.textContent = c ? label : '';
      el.style.display = c ? 'flex' : 'none';
    });
  } catch (e) {}
  return c;
}
function pupdateBadges() { return _pnUpdateBadge(); }
var _pnOwnUpdateBadges = pupdateBadges;   // shell.js 加载前先存住本文件版本
var _pnBadgeWrapped = false;
function _pnWrapShellBadges() {
  if (_pnBadgeWrapped || typeof window === 'undefined') return;
  _pnBadgeWrapped = true;
  var shellFn = window.pupdateBadges;
  if (typeof shellFn === 'function' && shellFn !== _pnOwnUpdateBadges) {
    window.pupdateBadges = function () {
      try { shellFn(); } catch (e) {}   // shell 版同步写通知总数+异步短信角标
      return _pnUpdateBadge();           // 随即用未读数校准通知角标（不受其节流影响）
    };
  }
  _pnUpdateBadge();
}
function _pnRefreshOpen() {
  var nc = document.getElementById('pnc');
  if (nc && nc.classList.contains('show')) _pnRenderNC();
  var app = document.getElementById('paNotify');
  if (app && (app.classList.contains('show') || app.classList.contains('pent-show')
    || (typeof _pcurApp !== 'undefined' && _pcurApp === 'paNotify'))) prNotify();
}
function _pnAfterChange() { _pnotifSave(); _pnUpdateBadge(); _pnRefreshOpen(); }

function pnotifCfg(){try{var c=PStore.ls.getJSON('pent_notif_cfg',{})||{};return{quietOn:c.quietOn===true,quietStart:Math.min(23,Math.max(0,parseInt(c.quietStart,10)||23)),quietEnd:Math.min(23,Math.max(0,parseInt(c.quietEnd,10)||8)),importantOnly:c.importantOnly===true}}catch(e){return{quietOn:false,quietStart:23,quietEnd:8,importantOnly:false}}}
function pnotifSetCfg(patch){var c=Object.assign(pnotifCfg(),patch||{});try{PStore.ls.setJSON('pent_notif_cfg',c)}catch(e){} _pnRefreshOpen();return c}
function _pnQuietNow(cfg){if(!cfg.quietOn)return false;var h=new Date().getHours();return cfg.quietStart<=cfg.quietEnd?(h>=cfg.quietStart&&h<cfg.quietEnd):(h>=cfg.quietStart||h<cfg.quietEnd)}
function pnotify(o) {
  o = o || {};
  var n = _pnSanitize({
    id: 'nt_' + Date.now().toString(36) + '_' + (++_pnSeq) + Math.floor(Math.random() * 1e4).toString(36),
    title: o.title || '通知', text: o.text || '', icon: o.icon || '🔔',
    time: Date.now(), read: false, target: o.target, cat: _pnCatOf(o),
    agentId: o.agentId || ((_pnCatOf(o)==='msg' && typeof activeAgentId!=='undefined') ? activeAgentId : ''),
    important: o.important===true || _pnCatOf(o)==='msg'
  }, 0);
  _pnotifs.unshift(n);
  _pnotifSave();
  _pnUpdateBadge(); // silent 也更新角标，否则角标与未读数对不上
  _pnRefreshOpen();
  var _cfg=pnotifCfg();
  if (o.silent === true || (_pnQuietNow(_cfg) && (_cfg.importantOnly ? !n.important : n.cat!=='msg'))) return n;
  var b = document.getElementById('pnb');
  var titleEl = document.getElementById('pnbtitle');
  var textEl = document.getElementById('pnbtext');
  if (titleEl) titleEl.textContent = (n.icon || '') + ' ' + n.title;
  if (textEl) textEl.textContent = n.text || '';
  var avEl=document.getElementById('pnbavatar');
  if(avEl)avEl.innerHTML=(n.agentId&&typeof pavatarHTML==='function')?pavatarHTML((typeof pagentAvatar==='function'?pagentAvatar(n.agentId):'🤖'),'🤖',28):_pnEsc(n.icon||'🔔');
  var qEl=document.getElementById('pnbquick');
  if(qEl){qEl.style.display=(n.target==='phone')?'':'none';qEl.onclick=function(e){e.stopPropagation();if(b)b.classList.remove('show');pmarkNotifRead(n.id);if(typeof popenApp==='function')popenApp('phone');setTimeout(function(){var inp=document.getElementById('msgInput');if(inp)inp.focus()},350)}}
  if (b) {
    var gen = ++_pnBannerGen;
    b.classList.add('show');
    b.onclick = function () {
      if (gen !== _pnBannerGen) return;
      _pnBannerGen++;
      if (_pnBannerTimer) { clearTimeout(_pnBannerTimer); _pnBannerTimer = null; }
      b.classList.remove('show');
      pmarkNotifRead(n.id);
      if (n.target && typeof popenApp === 'function') popenApp(n.target);
      else pshowNC();
    };
    if (_pnBannerTimer) clearTimeout(_pnBannerTimer);
    _pnBannerTimer = setTimeout(function () {
      if (gen !== _pnBannerGen) return; // 已被更新的横幅取代
      _pnBannerTimer = null;
      b.classList.remove('show');
    }, 3000);
  }
  return n;
}

function pmarkNotifRead(id) {
  var n = _pnotifs.find(function (x) { return x.id === id; });
  if (n && !n.read) { n.read = true; _pnAfterChange(); }
  return n || null;
}
function pmarkAllNotifsRead() {
  var changed = false;
  _pnotifs.forEach(function (n) { if (!n.read) { n.read = true; changed = true; } });
  if (changed) _pnAfterChange(); else _pnUpdateBadge();
}
function _pnMarkAllRead() { pmarkAllNotifsRead(); } // 旧内部名兼容
function pclearReadNotifs() {
  var before = _pnotifs.length;
  _pnotifs = _pnotifs.filter(function (n) { return !n.read; });
  if (_pnotifs.length !== before) _pnAfterChange(); else _pnUpdateBadge();
}
function pclearNotifs() {
  _pnotifs = [];
  _pnAfterChange(); // 真清空，不再自产一条“已清除”
}
function pdelNotif(idOrIndex) {
  var idx = (typeof idOrIndex === 'number') ? idOrIndex
    : _pnotifs.findIndex(function (n) { return n.id === idOrIndex; });
  if (idx < 0 || idx >= _pnotifs.length) return;
  _pnotifs.splice(idx, 1);
  _pnAfterChange();
}
function psetNotifFilter(cat) {
  if (!_PN_CATS.some(function (c) { return c.id === cat; })) return;
  _pnFilter = cat;
  _pnRefreshOpen();
  // 通知 App 已渲染但父级 class 不明时也刷新（prNotify 不再自动标已读，安全）
  var app = document.getElementById('paNotifyB');
  var nc = document.getElementById('pnc');
  if (app && app.innerHTML && !(nc && nc.classList.contains('show'))) prNotify();
}

function _pnTimeLabel(time) {
  var t = new Date(time), now = new Date();
  var hm = String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0');
  if (t.toDateString() === now.toDateString()) return hm;
  var y = new Date(now); y.setDate(now.getDate() - 1);
  if (t.toDateString() === y.toDateString()) return '昨天 ' + hm;
  return (t.getMonth() + 1) + '/' + t.getDate() + ' ' + hm;
}
function _pnCatLabel(cat) {
  var c = _PN_CATS.find(function (x) { return x.id === cat; });
  return PI18n.s(c ? c.label : '其他');
}
function _pnRowHTML(n) {
  return '<div class="pn-row' + (n.read ? '' : ' unread') + '" data-notif-id="' + _pnEsc(n.id) + '"'
    + (n.target ? ' data-notif-target="' + _pnEsc(n.target) + '"' : '') + '>'
    + '<span class="pn-icon">' + ((n.agentId&&typeof pavatarHTML==='function')?pavatarHTML((typeof pagentAvatar==='function'?pagentAvatar(n.agentId):'🤖'),'🤖',24):_pnEsc(n.icon || '🔔')) + '</span>'
    + '<div class="pn-main"><b>' + _pnEsc(n.cat==='system'?PI18n.s(n.title):n.title) + '</b>'
    + '<div class="pn-text">' + _pnEsc(n.text) + '</div>'
    + '<div class="pn-meta"><span class="pn-cat">' + _pnEsc(_pnCatLabel(n.cat)) + '</span>'
    + (n.target ? "<span><!--pi:b5a6cf611a0892-->点开前往 ›<!--/pi--></span>" : '') + '</div></div>'
    + '<span class="pn-time">' + _pnEsc(_pnTimeLabel(n.time)) + '</span>'
    + (n.read ? '' : "<span class=\"pn-dot\" aria-label=\"未读\" data-pi-aria-label=\"4d0680f9efaef1\"></span>")
    + '<span data-notif-del="' + _pnEsc(n.id) + "\" class=\"pn-del\" title=\"删除\" data-pi-title=\"2f9daa828907b9\">✕</span></div>";
}
function _pnTabsHTML() {
  return '<div class="pn-tabs">' + _PN_CATS.map(function (c) {
    var un = _pnotifUnread(c.id);
    return '<span class="pn-tab' + (_pnFilter === c.id ? ' on' : '') + '" data-notif-filter="' + c.id + '">'
      + PI18n.s(c.label) + (un ? ' <b>' + (un > 99 ? '99+' : un) + '</b>' : '') + '</span>';
  }).join('') + '</div>'
    + '<div class="pn-actions">'
    + "<button class=\"pent-btn\" data-notif-act=\"readAll\"><!--pi:231cbc4337c5a6-->全部已读<!--/pi--></button>"
    + "<button class=\"pent-btn\" data-notif-act=\"clearRead\"><!--pi:0a9605b24fb48d-->清理已读<!--/pi--></button>"
    + "<button class=\"pent-btn\" data-notif-act=\"clearAll\"><!--pi:55f1033fab6998-->清除全部<!--/pi--></button></div>"
    + (function(){var c=pnotifCfg();return "<details style=\"margin:8px 0\"><summary style=\"cursor:pointer\"><!--pi:c73d1cca9ab8e7-->🌙 免打扰与重要通知<!--/pi--></summary><div style=\"display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px;font-size:13px\"><label><input type=\"checkbox\" data-notif-cfg=\"quietOn\" "+(c.quietOn?'checked':'')+"> <!--pi:9cabb21770877b-->免打扰<!--/pi--></label><label><!--pi:2719a8ea304b8c-->从<!--/pi--> <input type=\"number\" min=\"0\" max=\"23\" value=\""+c.quietStart+'" data-notif-cfg="quietStart" style="width:52px"> <!--pi:08dddeac1319d6-->点<!--/pi--></label><label><!--pi:b56f36b529dbcd-->到<!--/pi--> <input type="number" min="0" max="23" value="'+c.quietEnd+'" data-notif-cfg="quietEnd" style="width:52px"> <!--pi:08dddeac1319d6-->点<!--/pi--></label><label><input type="checkbox" data-notif-cfg="importantOnly" '+(c.importantOnly?'checked':'')+"> <!--pi:3af082c28f98c3-->只弹重要<!--/pi--></label></div><div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:a1bb0951bec914-->免打扰时系统/互动通知只进列表不弹横幅；消息类仍弹，勾只弹重要后非重要消息也不弹。<!--/pi--></div></details>"})();
}
function _pnListHTML() {
  var list = _pnotifs.filter(function (n) { return _pnFilter === 'all' || n.cat === _pnFilter; });
  return _pnTabsHTML() + (list.map(_pnRowHTML).join('')
    || '<div style="color:#888;text-align:center;padding:32px 0">🔔<br>'
      + (_pnFilter === 'all' ? PI18n.t("051ea7bfba93e9") : '「' + _pnCatLabel(_pnFilter) + PI18n.t("9c458fa88245cd")) + '</div>');
}
function _pnBind(container) {
  if (!container) return;
  container.querySelectorAll('[data-notif-filter]').forEach(function (el) {
    el.onclick = function () { psetNotifFilter(el.getAttribute('data-notif-filter')); };
  });
  container.querySelectorAll('[data-notif-act]').forEach(function (el) {
    el.onclick = function () {
      var act = el.getAttribute('data-notif-act');
      if (act === 'readAll') pmarkAllNotifsRead();
      else if (act === 'clearRead') pclearReadNotifs();
      else if (act === 'clearAll') pclearNotifs();
    };
  });
  container.querySelectorAll('[data-notif-cfg]').forEach(function(el){el.onchange=function(){var k=el.getAttribute('data-notif-cfg');var v=(el.type==='checkbox')?el.checked:parseInt(el.value,10);var patch={};patch[k]=v;pnotifSetCfg(patch)}});
  container.querySelectorAll('[data-notif-del]').forEach(function (el) {
    el.onclick = function (e) { e.stopPropagation(); pdelNotif(el.getAttribute('data-notif-del')); };
  });
  container.querySelectorAll('[data-notif-id]').forEach(function (el) {
    el.onclick = function () {
      var id = el.getAttribute('data-notif-id');
      var target = el.getAttribute('data-notif-target') || '';
      pmarkNotifRead(id); // 会刷新列表；先取 target 再跳
      if (target && typeof popenApp === 'function') { phideNC(); popenApp(target); }
    };
  });
}
function _pnRenderNC() {
  var list = document.getElementById('pnclist');
  if (!list) return;
  list.innerHTML = _pnListHTML();
  _pnBind(list);
}
function pshowNC() {
  var el = document.getElementById('pnc');
  if (!el) return;
  _pnRenderNC();
  el.classList.add('show');
  _pnUpdateBadge(); // 只校准角标，不自动标已读
}
function phideNC() {
  var el = document.getElementById('pnc');
  if (el) el.classList.remove('show');
}
function prNotifyContent() {
  var el = document.getElementById('pvueNotifyHost');
  if (!el) return;
  el.innerHTML = _pnListHTML();
  _pnBind(el);
  _pnUpdateBadge();
}
if (typeof document !== 'undefined' && document.addEventListener) {
  // shell.js 在本文件之后加载并覆盖 pupdateBadges，DOM 就绪时再包装校准
  document.addEventListener('DOMContentLoaded', _pnWrapShellBadges);
}

function prNotify(){pentVueMount('notify');}
