/* ═══ 阶段3 组件层 PUI ═══
   可复用 UI 组件：图标 / 卡片 / 列表 / 空状态 / 按钮 / 弹窗。
   只拼 HTML 字符串与开关 overlay，不持有状态；样式走 css/style.css
   的 .pui-* 类 + 语义主题变量（--p-*），5 主题自动跟随。
   旧类名（papp/list-item/pent-btn/settings-overlay）保留，行为不变。 */
var PUI = (function () {
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  /* 桌面/Dock 图标。opts: {id,label,icon,onclick,idx,badge,extra} icon/extra 为可信 HTML */
  function appIcon(o) {
    o = o || {};
    return '<div class="papp pui-appicon"' +
      (o.id ? ' data-id="' + esc(o.id) + '"' : '') +
      (o.idx != null ? ' id="papp_' + esc(o.idx) + '"' : '') +
      (o.label ? ' role="button" aria-label="' + esc(o.label) + '" draggable="false"' : '') +
      (o.onclick ? ' onclick="' + esc(o.onclick) + '"' : '') + '>' +
      '<div class="papp-img">' + (o.icon || '') + (o.extra || '') +
      (o.badge ? '<span class="papp-badge" id="badge_' + esc(o.id) + '" style="display:none"></span>' : '') +
      '</div><div class="papp-label">' + esc(o.label || '') + '</div></div>';
  }
  /* 文件夹图标：mini 为可信 HTML（内部小图标串） */
  function folderIcon(o) {
    o = o || {};
    return appIcon({ id: o.id, idx: o.idx, label: o.label, onclick: o.onclick,
      icon: '📁', extra: '<span style="position:absolute;bottom:-2px;right:-2px;font-size:11px">' + (o.mini || '') + '</span>' });
  }
  /* 列表项。opts: {icon(HTML),title,sub,right(HTML),onclick,cls,style,titleStyle} title/sub 已转义 */
  function listItem(o) {
    o = o || {};
    var h = '<div class="list-item pui-list' + (o.cls ? ' ' + esc(o.cls) : '') + '"' +
      (o.onclick ? ' onclick="' + esc(o.onclick) + '"' : '') +
      (o.style ? ' style="' + esc(o.style) + '"' : '') + '>';
    if (o.icon) h += o.icon;
    h += '<div class="pui-list-main"><div class="pui-list-title"' +
      (o.titleStyle ? ' style="' + esc(o.titleStyle) + '"' : '') + '>' + esc(o.title || '') + '</div>';
    if (o.sub) h += '<div class="pui-list-sub">' + esc(o.sub) + '</div>';
    h += '</div>';
    if (o.right) h += o.right;
    return h + '</div>';
  }
  /* 原始内容列表项（调用方自拼内部 HTML 时用，仍统一外壳） */
  function listRaw(inner, o) {
    o = o || {};
    return '<div class="list-item pui-list' + (o.cls ? ' ' + esc(o.cls) : '') + '"' +
      (o.onclick ? ' onclick="' + esc(o.onclick) + '"' : '') +
      (o.style ? ' style="' + esc(o.style) + '"' : '') + '>' + (inner || '') + '</div>';
  }
  function card(inner, o) {
    o = o || {};
    return '<div class="pui-card' + (o.cls ? ' ' + esc(o.cls) : '') + '"' +
      (o.onclick ? ' onclick="' + esc(o.onclick) + '"' : '') +
      (o.style ? ' style="' + esc(o.style) + '"' : '') + '>' + (inner || '') + '</div>';
  }
  function empty(icon, title, hint) {
    return '<div class="pui-empty"><div class="big-icon">' + esc(icon || '📭') + '</div>' +
      '<div class="empty-title">' + esc(title || '') + '</div>' +
      (hint ? '<div class="empty-hint">' + esc(hint) + '</div>' : '') + '</div>';
  }
  function sectionTitle(text) { return '<div class="pui-section">' + esc(text || '') + '</div>'; }
  function button(label, onclick, o) {
    o = o || {};
    return '<button class="pent-btn pui-btn' + (o.cls ? ' ' + esc(o.cls) : '') + '"' +
      (o.style ? ' style="' + esc(o.style) + '"' : '') +
      (onclick ? ' onclick="' + esc(onclick) + '"' : '') + '>' + esc(label || '') + '</button>';
  }
  /* 弹窗：统一开关 .settings-overlay（.show 显示），并登记路由层栈，
     安卓返回键先关最上层弹窗（阶段4 PRouter）。 */
  function showSheet(id) {
    var el = document.getElementById(id); if (!el) return el;
    el.classList.add('show');
    if (typeof PRouter !== 'undefined') PRouter.push('sheet:' + id, function () {
      el.classList.remove('show');
    });
    return el;
  }
  function hideSheet(id) {
    var el = document.getElementById(id); if (el) el.classList.remove('show');
    if (typeof PRouter !== 'undefined') PRouter.remove('sheet:' + id);
    return el;
  }
  function toggleSheet(id, on) {
    var el = document.getElementById(id); if (!el) return null;
    var show = on == null ? !el.classList.contains('show') : !!on;
    return show ? showSheet(id) : hideSheet(id);
  }
  /* 整页重渲染保滚动：同视图改动保持位置；切子视图回顶部；
     返回旧视图恢复离开时的位置。view 为视图标识字符串。 */
  function setHTML(el, html, view) {
    if (!el) return el;
    var map = el._pScrollMap || (el._pScrollMap = {});
    if (el._pView) map[el._pView] = el.scrollTop;
    el.innerHTML = html;
    if (view) el._pView = view;
    var top = (view && map[view]) || 0;
    el.scrollTop = top;
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(function () { if (el._pView === view) el.scrollTop = top; });
    }
    return el;
  }
  return { esc: esc, setHTML: setHTML, appIcon: appIcon, folderIcon: folderIcon, listItem: listItem,
    listRaw: listRaw, card: card, empty: empty, sectionTitle: sectionTitle,
    button: button, showSheet: showSheet, hideSheet: hideSheet, toggleSheet: toggleSheet };
})();

// 全局转义（记忆宫殿/地图/模型管理共用，常驻）
function pmEsc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')}
