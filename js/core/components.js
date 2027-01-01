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
    if(o.id&&typeof PI18n!=='undefined')o=Object.assign({},o,{label:PI18n.appLabel(o.id,o.label)});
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

  /* 方案C第0批：统一 SVG 图标集（描边体系，主题换底座不换形状） */
  var ICONS={
    chat:'<path d="M4 5h16v11H9l-5 4z"/>',phone:'<path d="M5 4h4l2 5-3 2a13 13 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    camera:'<rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="12" cy="13" r="3.5"/><path d="M8 7l1.5-3h5L16 7"/>',
    music:'<path d="M9 18V6l10-2v11"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="15" r="2.5"/>',
    folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    store:'<path d="M4 7l1.5-3h13L20 7a3 3 0 0 1-6 0 3 3 0 0 1-4 0 3 3 0 0 1-6 0z"/><path d="M5 10v10h14V10M9 20v-6h6v6"/>',
    gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.5 4.5l2 2M17.5 17.5l2 2M19.5 4.5l-2 2M6.5 17.5l-2 2"/>',
    heart:'<path d="M12 20s-7-4.5-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.5-9 9-9 9z"/>',
    star:'<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6L12 16.8 6.6 19.6l1.1-6L3.2 9.4l6.1-.8z"/>',
    moon:'<path d="M20 14A8.5 8.5 0 1 1 10 4a7 7 0 0 0 10 10z"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.5 4.5l1.5 1.5M18 18l1.5 1.5M19.5 4.5L18 6M6 18l-1.5 1.5"/>',
    search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',back:'<path d="M15 5l-7 7 7 7"/>',
    send:'<path d="M3 11l18-7-5 17-4-7z"/><path d="M12 14l9-10"/>',
    mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    image:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M3 17l5-5 4 4 3-3 6 6"/>',
    file:'<path d="M6 2h8l4 4v16H6z"/><path d="M14 2v4h4"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    note:'<path d="M5 3h14v18H5z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
    map:'<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
    book:'<path d="M5 3h13v18H5z"/><path d="M5 3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2"/>',
    game:'<rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 11v4M5 13h4"/><circle cx="16" cy="11.5" r=".8"/><circle cx="18.5" cy="14.5" r=".8"/>',
    wallet:'<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16 15h2"/>',
    bell:'<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15z"/><path d="M10 21a2 2 0 0 0 4 0"/>',
    shield:'<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/>',
    sparkle:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>'
  };
  function icon(name,o){o=o||{};var d=ICONS[name]||ICONS.sparkle;
    return '<span class="pds-icon'+(o.cls?' '+esc(o.cls):'')+'" aria-hidden="true"><svg viewBox="0 0 24 24">'+d+'</svg></span>';}
  function block(inner,o){o=o||{};var size=['s','m','l','xl'].indexOf(o.size)>=0?o.size:'m';
    return '<section class="pds-block pds-block--'+size+(o.tall?' pds-block--tall':'')+(o.cls?' '+esc(o.cls):'')+'"'+
      (o.onclick?' onclick="'+esc(o.onclick)+'" role="button"':'')+(o.style?' style="'+esc(o.style)+'"':'')+'>'+(inner||'')+'</section>';}
  function chip(label,o){o=o||{};return '<button type="button" class="pds-chip'+(o.on?' on':'')+'"'+
    (o.onclick?' onclick="'+esc(o.onclick)+'"':'')+'>'+esc(label||'')+'</button>';}
  function badge(text){return '<span class="pds-badge">'+esc(text||'')+'</span>';}
  function field(label,control,o){o=o||{};return '<label class="pds-field"><span class="pds-field-label">'+esc(label||'')+'</span>'+(control||'')+
    (o.error?'<span class="pds-field-error">'+esc(o.error)+'</span>':o.hint?'<span class="pds-field-hint">'+esc(o.hint)+'</span>':'')+'</label>';}
  function menuItem(label,o){o=o||{};return '<div class="pds-menu-item'+(o.danger?' pds-menu-item--danger':'')+'" role="button" tabindex="0"'+
    (o.onclick?' onclick="'+esc(o.onclick)+'"':'')+'>'+(o.icon?icon(o.icon):'')+'<span style="flex:1">'+esc(label||'')+'</span>'+(o.right||'')+'</div>';}
  function skeleton(o){o=o||{};return '<div class="pds-skeleton" aria-hidden="true" style="height:'+(o.h||18)+'px'+(o.style?';'+esc(o.style):'')+'"></div>';}
  /* 主题确认框：保留原有二次确认；仅显式接入的页面使用。旧 WebView 无 dialog 时回退系统确认。 */
  function confirmAction(message, options) {
    options = options || {};
    if (typeof document === 'undefined' || !document.body || !document.createElement) return Promise.resolve(false);
    var old = document.getElementById('afConfirmDialog');
    if (old) return Promise.resolve(false);
    var d = document.createElement('dialog');
    if (typeof d.showModal !== 'function') return Promise.resolve(window.confirm(message));
    d.id = 'afConfirmDialog'; d.className = 'af-confirm'; d.setAttribute('aria-labelledby','afConfirmTitle');
    var h = document.createElement('h3'); h.id='afConfirmTitle'; h.textContent=options.title || PI18n.t("f8347f9a9dccb2");
    var p = document.createElement('p'); p.textContent=String(message || '');
    var row = document.createElement('div'); row.className='af-confirm-row';
    var cancel = document.createElement('button'); cancel.type='button'; cancel.className='af-confirm-cancel';cancel.textContent=PI18n.t("2cd0f3be8738a8");
    var confirmBtn = document.createElement('button');confirmBtn.type='button';confirmBtn.className='af-confirm-ok';confirmBtn.textContent=options.confirmLabel || PI18n.t("fac2a67ad87807");
    row.appendChild(cancel);row.appendChild(confirmBtn);d.appendChild(h);d.appendChild(p);d.appendChild(row);document.body.appendChild(d);
    var beforeFocus=document.activeElement,done=false;
    return new Promise(function(resolve){
      function finish(ok){
        if(done)return;done=true;
        if(typeof PRouter!=='undefined')PRouter.remove('sheet:afConfirmDialog');
        document.removeEventListener('visibilitychange',onHide);
        try{if(d.open)d.close()}catch(e){}
        d.remove();try{if(beforeFocus&&beforeFocus.isConnected)beforeFocus.focus({preventScroll:true})}catch(e){}
        resolve(!!ok);
      }
      function onHide(){if(document.hidden)finish(false)}
      cancel.onclick=function(){finish(false)};confirmBtn.onclick=function(){finish(true)};
      d.addEventListener('cancel',function(e){e.preventDefault();finish(false)});
      d.addEventListener('close',function(){finish(false)});
      document.addEventListener('visibilitychange',onHide);
      try{d.showModal();cancel.focus();if(typeof PRouter!=='undefined') PRouter.push('sheet:afConfirmDialog',function(){finish(false)});}
      catch(e){finish(false)}
    });
  }
  return { confirmAction: confirmAction, esc: esc, icon: icon, block: block, chip: chip, badge: badge, field: field, menuItem: menuItem, skeleton: skeleton, setHTML: setHTML, appIcon: appIcon, folderIcon: folderIcon, listItem: listItem,
    listRaw: listRaw, card: card, empty: empty, sectionTitle: sectionTitle,
    button: button, showSheet: showSheet, hideSheet: hideSheet, toggleSheet: toggleSheet };
})();

// 全局转义（记忆宫殿/地图/模型管理共用，常驻）
function pmEsc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')}
