// v4.3.0 五主题统一方案C积木桌面 + 聊天（樱桃验收布局为共同基础，各主题独立美术）。
// 功能模块采用定版构图尺寸（保概念图比例与可用性）；App / 文件夹 / Dock 全适配大小槽位：
// 首页 6 小槽 + 5 大槽、后续页、Dock 之间可移动交换，商店卸载保留占位、装回原位，数据不丢。
(function () {
  'use strict';
  var SLOT_KEY = 'pent_cherry_home_slots';
  var DEFAULT_SLOTS = ['phone', 'paMessages', 'paDialer', 'camera', 'paPhotos', 'paFiles',
    'paMusic', 'paMemo', 'paNotify', 'paCalendar', 'paClock'];
  var THEME_META = {
    cherry: { art: 'assets/cherry-soda-art.svg', memory: 'assets/cherry-memory-art.svg', eyebrow: 'CHERRY SODA', name: '樱桃汽水' },
    moonlight: { art: 'assets/moonlight-art.webp', memory: 'assets/moonlight-art.webp', eyebrow: 'MOONLIGHT', name: '月夜星尘' },
    matcha: { art: 'assets/matcha-art.webp', memory: 'assets/matcha-art.webp', eyebrow: 'MATCHA CREAM', name: '抹茶奶盖' },
    pixel: { art: 'assets/pixel-art.webp', memory: 'assets/pixel-art.webp', eyebrow: 'PIXEL PALACE', name: '像素王宫' },
    mist: { art: 'assets/mist-art.webp', memory: 'assets/mist-art.webp', eyebrow: 'MIST SEA SALT', name: '雾蓝海盐' }
  };
  function themeMeta() { return THEME_META[document.body && document.body.dataset.ptheme] || THEME_META.cherry; }
  var memCache = { conv: '', list: [], idx: 0, at: 0 };
  var todoCache = { conv: '', list: [], ready: false };
  var photoThumb = null, photoTriedAt = 0;
  var musicBound = false, musicLoading = null;
  var noteTimer = null, todayTimer = null;
  var chatEnhanced = false;

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function isCherry() { return !!(document.body && THEME_META[document.body.dataset.ptheme]); } /* v4.2: 五主题共用积木交互 */
  function toast(t) { if (typeof showToast === 'function') showToast(t); }
  function apps() { return (typeof PAPPS !== 'undefined' && Array.isArray(PAPPS)) ? PAPPS : []; }
  function appById(id) { return apps().find(function (a) { return a.id === id; }) || null; }
  function folders() {
    try { var f = PStore.ls.getJSON('pent_folders', []); return Array.isArray(f) ? f : []; }
    catch (e) { return []; }
  }
  function folderById(id) { return folders().find(function (f) { return f.id === id; }) || null; }
  function removedIds() {
    try { var r = PStore.ls.getJSON('pent_removed', []); return Array.isArray(r) ? r : []; }
    catch (e) { return []; }
  }
  function icon(name) {
    var p = {
      back: '<path d="M15 5l-7 7 7 7"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.8-3.8"/>',
      phone: '<path d="M5 4h4l2 5-2.5 1.5a12 12 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
      more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/><circle cx="9" cy="10" r=".6"/><circle cx="15" cy="10" r=".6"/>',
      mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
      send: '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>',
      play: '<path d="M8 5v14l11-7z"/>',
      pause: '<path d="M8 5v14M16 5v14"/>',
      prev: '<path d="M6 5v14M19 6l-9 6 9 6z"/>',
      next: '<path d="M18 5v14M5 6l9 6-9 6z"/>',
      refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.6M20 3v5h-5"/>',
      clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/>',
      heart: '<path d="M12 20s-7-4.5-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.5-9 9-9 9z"/>',
      check: '<path d="M4 12.5l5 5L20 6.5"/>',
      chat: '<path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2-5.6A8.5 8.5 0 1 1 21 11.5z"/>',
      camera: '<rect x="3" y="7" width="18" height="13" rx="3"/><circle cx="12" cy="13.5" r="3.5"/><path d="M8.5 7l1.2-2.5h4.6L15.5 7"/>',
      book: '<path d="M5 4h13v16H5z"/><path d="M5 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2M8 8h6M8 12h6"/>',
      calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
      todo: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 12l2.5 2.5L16 9M8 17h8"/>',
      music: '<path d="M9 18V6l10-2v11"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="15" r="2.5"/>',
      wallet: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M16.5 15h.01"/>',
      user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
      folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8A2 2 0 0 1 21 9.5v8A2 2 0 0 1 19 19.5H5A2 2 0 0 1 3 17.5z"/>',
      download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>'
    };
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (p[name] || p.more) + '</svg>';
  }

  // ── 槽位模型 ──
  function normalizeSlots(raw) {
    var src = Array.isArray(raw) ? raw : DEFAULT_SLOTS;
    var seen = {}, out = [];
    for (var i = 0; i < 11; i++) {
      var id = src[i];
      if (typeof id !== 'string' || !id || seen[id]) { out.push(null); continue; }
      if (!appById(id) && !folderById(id)) { out.push(null); continue; }
      seen[id] = 1; out.push(id);
    }
    return out;
  }
  function getSlots() {
    var raw = null;
    try { raw = PStore.ls.getJSON(SLOT_KEY, null); } catch (e) {}
    var slots = normalizeSlots(raw);
    if (JSON.stringify(raw) !== JSON.stringify(slots)) saveSlots(slots);
    return slots;
  }
  function saveSlots(slots) {
    try { PStore.ls.setJSON(SLOT_KEY, normalizeSlots(slots)); } catch (e) {}
  }
  function assignedIds() {
    var s = {};
    getSlots().forEach(function (id) { if (id) s[id] = 1; });
    return s;
  }
  window.pcherryAssignedIds = assignedIds;
  window.pcherryGetSlots = getSlots;

  function slotHTML(id, idx, removed) {
    var size = idx < 6 ? 'small' : 'large';
    if (!id) {
      return '<button type="button" class="papp pcherry-slot is-empty" data-cherry-slot="' + idx + '" data-slot-size="' + size + "\" aria-label=\"空槽位，点选 App 放进来\" data-pi-aria-label=\"76899adf7569c0\">" +
        '<span class="pcherry-slot-ico">' + icon('plus') + "</span><span class=\"papp-label\"><!--pi:7a8a11ead50742-->添加<!--/pi--></span></button>";
    }
    var fld = folderById(id);
    if (fld) {
      var minis = (fld.appIds || []).filter(function (x) { return removed.indexOf(x) < 0; }).slice(0, 4)
        .map(function (x) { var a = appById(x); return a ? '<span>' + a.icon + '</span>' : ''; }).join('');
      return '<button type="button" class="papp pcherry-slot is-folder" data-id="' + esc(id) + '" data-cherry-slot="' + idx + '" data-slot-size="' + size + '" title="' + esc(fld.name) + '" aria-label="文件夹 ' + esc(fld.name) + '">' +
        '<span class="pcherry-slot-ico pcherry-folder-mini">' + (minis || icon('folder')) + '</span>' +
        '<span class="papp-label">' + esc(fld.name) + '</span></button>';
    }
    var app = appById(id);
    if (!app) return slotHTML(null, idx, removed);
    var gone = removed.indexOf(id) >= 0;
    return '<button type="button" class="papp pcherry-slot' + (gone ? ' is-removed' : '') + '" data-id="' + esc(id) + '" data-cherry-slot="' + idx + '" data-slot-size="' + size + '" title="' + esc(PI18n.appLabel(app.id,app.label)) + (gone ? '（已卸载，点去商店装回原位）' : '') + '" aria-label="' + esc(PI18n.appLabel(app.id,app.label)) + (gone ? '，已卸载，点去商店装回' : '') + '">' +
      '<span class="pcherry-slot-ico">' + app.icon + (gone ? '<i class="pcherry-gone">' + icon('download') + '</i>' : '') + '</span>' +
      '<span class="papp-label">' + esc(PI18n.lang()==='en'&&({paMemory:'Memory',paMessages:'SMS',paNotify:'Alerts',paCardShop:'Cards',paWorldbook:'Worldbook',paCalculator:'Calc',paSettings:'Settings',paForum:'Forum'})[app.id]||PI18n.appLabel(app.id,app.label)) + '</span>' +
      (gone ? "<span class=\"pcherry-slot-sub\"><!--pi:bedb70ed8facf3-->已卸载 · 装回原位<!--/pi--></span>" : '') +
      '<span class="papp-badge" data-badge-for="' + esc(id) + '" hidden></span></button>';
  }

  function weatherHTML() {
    return "<section class=\"pcherry-card pcherry-weather\" aria-label=\"天气小组件\" data-pi-aria-label=\"c2829a618191fd\">" +
      '<img class="pcherry-weather-art" src="' + themeMeta().art + '" alt="" draggable="false">' +
      "<div class=\"pcherry-weather-top\"><span><!--pi:4d947325473f5b-->天气<!--/pi--></span>" +
      "<label class=\"pcherry-switch\" title=\"开：当地真实天气；关：虚拟天气\" data-pi-title=\"ff20b7081f22d9\"><input type=\"checkbox\" data-cherry-weather-switch aria-label=\"真实天气开关\" data-pi-aria-label=\"df370e6b344f94\"><i></i><em data-cherry-weather-mode><!--pi:377702d9a88af7-->真实<!--/pi--></em></label></div>" +
      "<button type=\"button\" class=\"pcherry-weather-main\" data-cherry-open=\"paWeather\" aria-label=\"打开天气 App\" data-pi-aria-label=\"46f5a014812724\">" +
      '<span class="pcherry-weather-temp" data-cherry-wx-temp>—°</span>' +
      "<span class=\"pcherry-weather-desc\" data-cherry-wx-desc><!--pi:146da2e2a99149-->获取中…<!--/pi--></span>" +
      '<span class="pcherry-weather-area" data-cherry-wx-area></span></button>' +
      '<div class="pcherry-weather-foot"><span data-cherry-wx-time></span>' +
      "<button type=\"button\" data-cherry-weather-refresh aria-label=\"刷新天气\" data-pi-aria-label=\"7a7e951a63ab5f\">" + icon('refresh') + '</button></div></section>';
  }

  function homeHTML(ctx) {
    ctx = ctx || {};
    var removed = ctx.removed || removedIds();
    var slots = getSlots();
    var small = slots.slice(0, 6).map(function (id, i) { return slotHTML(id, i, removed); }).join('');
    var large = slots.slice(6).map(function (id, i) { return slotHTML(id, i + 6, removed); }).join('');
    return '<div class="pcherry-home">' +
      '<div class="pcherry-row pcherry-row-top">' +
        "<section class=\"pcherry-card pcherry-clock\" aria-label=\"时钟小组件\" data-pi-aria-label=\"4c89d92c326b86\">" +
          '<div class="pcherry-clock-head"><span class="pcherry-eyebrow">'+(PI18n.lang()==="en"?themeMeta().eyebrow:themeMeta().name)+'</span><span data-cherry-date></span></div>' +
          "<button type=\"button\" class=\"pcherry-clock-main\" data-cherry-open=\"paClock\" aria-label=\"打开时钟 App\" data-pi-aria-label=\"ea66925a0fde56\">" +
            '<span class="pcherry-clock-time" data-cherry-time>--:--</span>' +
            '<span class="pcherry-clock-sub" data-cherry-week></span></button>' +
          '<div class="pcherry-clock-capsule" data-cherry-clock-wx></div>' +
          '<form class="pcherry-alarm" data-cherry-alarm-form>' +
            '<span class="pcherry-alarm-next">' + icon('bell') + "<b data-cherry-alarm-next><!--pi:121e2f0f962939-->暂无闹钟<!--/pi--></b></span>" +
            "<input type=\"time\" data-cherry-alarm-input aria-label=\"闹钟时间\" required data-pi-aria-label=\"a050aa106f1ff9\">" +
            "<button type=\"submit\" aria-label=\"添加闹钟\" data-pi-aria-label=\"bdb509db1ce0c0\">" + icon('plus') + '</button></form>' +
        '</section>' + weatherHTML() +
      '</div>' +
      '<div class="pcherry-row pcherry-row-mid">' +
        "<section class=\"pcherry-card pcherry-music\" aria-label=\"音乐小组件\" data-pi-aria-label=\"3c9fb096aaf111\">" +
          '<div class="pcherry-music-top"><img class="pcherry-music-cover" src="' + themeMeta().art + '" alt="" draggable="false">' +
            "<div class=\"pcherry-music-copy\"><small><!--pi:0bc9f82fb6afad-->音乐 ·<!--/pi--> <span data-cherry-music-count><!--pi:9db8e30f4dd52f-->曲库读取中<!--/pi--></span></small>" +
            "<b data-cherry-music-title><!--pi:103aa878972baa-->还没有歌曲<!--/pi--></b><i data-cherry-music-state><!--pi:d3920fbbb7a461-->导入 MP3 后可直接播放<!--/pi--></i></div>" +
            "<button type=\"button\" class=\"pcherry-music-import\" data-cherry-music-import><!--pi:158850d9558a5a-->导入 MP3<!--/pi--></button></div>" +
          '<div class="pcherry-music-seek"><span data-cherry-music-cur>0:00</span>' +
            "<input type=\"range\" min=\"0\" max=\"100\" step=\"0.1\" value=\"0\" data-cherry-music-seek aria-label=\"播放进度\" data-pi-aria-label=\"fc16e2a0fca668\">" +
            '<span data-cherry-music-dur>0:00</span></div>' +
          '<div class="pcherry-music-controls">' +
            "<button type=\"button\" data-cherry-music-prev aria-label=\"上一首\" data-pi-aria-label=\"8c747908bf69fc\">" + icon('prev') + '</button>' +
            "<button type=\"button\" class=\"is-play\" data-cherry-music-toggle aria-label=\"播放或暂停\" data-pi-aria-label=\"51d7421e0de2ba\">" + icon('play') + '</button>' +
            "<button type=\"button\" data-cherry-music-next aria-label=\"下一首\" data-pi-aria-label=\"486e42475adb45\">" + icon('next') + '</button>' +
            "<button type=\"button\" class=\"pcherry-music-mode\" data-cherry-music-mode><!--pi:9249ca6c2aab55-->顺序<!--/pi--></button>" +
            '<span class="pcherry-wave" data-cherry-music-wave aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>' +
          '</div></section>' +
        "<section class=\"pcherry-card pcherry-note\" aria-label=\"便签小组件\" data-pi-aria-label=\"f71f61cbf49a88\">" +
          "<div class=\"pcherry-note-head\"><span><!--pi:e3c5f4c93febd3-->便签<!--/pi--></span><em data-cherry-note-state><!--pi:f2db3712a68591-->自动保存<!--/pi--></em></div>" +
          "<textarea data-cherry-note maxlength=\"2000\" placeholder=\"写点什么，马上存好…\" aria-label=\"桌面便签\" data-pi-placeholder=\"cb7aa0f8e0d47e\" data-pi-aria-label=\"db111acb0cdb00\"></textarea>" +
          "<button type=\"button\" data-cherry-note-clear><!--pi:1ef3de06b32e52-->清空<!--/pi--></button></section>" +
      '</div>' +
      '<div class="pcherry-row pcherry-row-memory">' +
        "<section class=\"pcherry-card pcherry-memory\" aria-label=\"记忆小组件\" data-pi-aria-label=\"8e32414f84f496\">" +
          '<div class="pcherry-memory-photo"><img data-cherry-memory-img src="' + themeMeta().memory + '" alt="" draggable="false">' +
            "<span data-cherry-memory-count><!--pi:7a6335b379b9a1-->记忆<!--/pi--></span>" +
            "<button type=\"button\" class=\"pcherry-memory-image-btn\" data-cherry-memory-image aria-label=\"设置记忆图片\" data-pi-aria-label=\"e96e5ce70e524c\"><!--pi:0170fcbf953965-->换图<!--/pi--></button></div>" +
          "<div class=\"pcherry-memory-body\"><p data-cherry-memory-text><!--pi:8f106845000405-->正在读取当前话题的真实记忆…<!--/pi--></p>" +
            '<div class="pcherry-memory-meta" data-cherry-memory-meta></div>' +
            '<div class="pcherry-memory-actions">' +
              "<button type=\"button\" data-cherry-memory-prev aria-label=\"上一条记忆\" data-pi-aria-label=\"00b00b3fe2f3c5\">" + icon('back') + '</button>' +
              "<button type=\"button\" data-cherry-memory-next aria-label=\"下一条记忆\" data-pi-aria-label=\"e5bd2f20b827f4\">" + icon('next') + '</button>' +
              "<button type=\"button\" data-cherry-memory-open><!--pi:4e7fb344d10027-->记忆宫殿<!--/pi--></button></div>" +
            "<form class=\"pcherry-memory-add\" data-cherry-memory-form><input maxlength=\"500\" placeholder=\"记一条新的…\" aria-label=\"新增记忆\" data-pi-placeholder=\"4af67830df1d8f\" data-pi-aria-label=\"ec5500c1364239\"><button type=\"submit\" aria-label=\"保存记忆\" data-pi-aria-label=\"f4fdd80a74f413\">" + icon('plus') + '</button></form>' +
          '</div></section>' +
        "<div class=\"pcherry-cluster\" aria-label=\"应用簇（小槽位）\" data-pi-aria-label=\"dadd5b684ebc07\">" + small + '</div>' +
      '</div>' +
      "<div class=\"pcherry-five\" aria-label=\"五应用行（大槽位）\" data-pi-aria-label=\"056ec22e9fe999\">" + large + '</div>' +
      "<section class=\"pcherry-card pcherry-today\" aria-label=\"今日日历与待办\" data-pi-aria-label=\"8546f99099443b\">" +
        "<div class=\"pcherry-today-cal\"><button type=\"button\" data-cherry-open=\"paCalendar\" aria-label=\"打开日历\" data-pi-aria-label=\"76cb0757cfc3b6\"><b data-cherry-today-day></b><span data-cherry-today-week></span></button>" +
          "<input data-cherry-today-note maxlength=\"120\" placeholder=\"今日备注…\" aria-label=\"今日日历备注\" data-pi-placeholder=\"edb538ea7fb5ed\" data-pi-aria-label=\"b2f995d4ea2737\"></div>" +
        "<div class=\"pcherry-today-todo\"><div class=\"pcherry-today-todo-head\"><span><!--pi:52fdbbaeda4c94-->待办<!--/pi--></span><em data-cherry-todo-count></em></div>" +
          '<div class="pcherry-todo-next" data-cherry-todo-next></div>' +
          "<form data-cherry-todo-form><input maxlength=\"200\" placeholder=\"加一条待办…\" aria-label=\"新增待办\" data-pi-placeholder=\"4a222a7e779362\" data-pi-aria-label=\"f8ef14428ca701\"><button type=\"submit\" aria-label=\"添加待办\" data-pi-aria-label=\"4ba5695319ee34\">" + icon('plus') + '</button></form></div>' +
      '</section></div>';
  }
  window.pcherryHomeHTML = homeHTML;

  function dockHTML(ctx) {
    ctx = ctx || {};
    var dock = (ctx.dock && ctx.dock.length) ? ctx.dock.slice(0, 8) : ['phone', 'paMessages', 'paPhotos', 'paSettings'];
    var removed = ctx.removed || removedIds();
    return '<div class="pcherry-dock" style="--dock-n:' + dock.length + '">' + dock.map(function (id) {
      var fld = folderById(id);
      if (fld) {
        var minis = (fld.appIds || []).filter(function (x) { return removed.indexOf(x) < 0; }).slice(0, 4)
          .map(function (x) { var a = appById(x); return a ? '<span>' + a.icon + '</span>' : ''; }).join('');
        return '<button type="button" class="papp pcherry-dock-item is-folder" data-id="' + esc(id) + '" title="' + esc(fld.name) + '" aria-label="文件夹 ' + esc(fld.name) + '">' +
          '<span class="pcherry-dock-ico pcherry-folder-mini">' + (minis || icon('folder')) + '</span></button>';
      }
      var app = appById(id);
      if (!app) return '';
      var gone = removed.indexOf(id) >= 0;
      return '<button type="button" class="papp pcherry-dock-item' + (gone ? ' is-removed' : '') + '" data-id="' + esc(id) + '" title="' + esc(PI18n.appLabel(app.id,app.label)) + (gone ? '（已卸载，长按换 App，点去商店装回原位）' : '') + '" aria-label="' + esc(PI18n.appLabel(app.id,app.label)) + '">' +
        '<span class="pcherry-dock-ico">' + app.icon + (gone ? '<i class="pcherry-gone">' + icon('download') + '</i>' : '') + '</span>' +
        '<span class="papp-badge" data-badge-for="' + esc(id) + '" hidden></span></button>';
    }).join('') + '</div>';
  }
  window.pcherryDockHTML = dockHTML;

  // ── 桌面刷新（只改文字节点，不重建 DOM，编辑中不打断）──
  function q(sel) { return document.querySelector('.pcherry-home ' + sel); }
  function setText(sel, t) { var el = q(sel); if (el && el.textContent !== String(t)) el.textContent = t; }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(sec) {
    if (!sec || !isFinite(sec)) return '0:00';
    var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return m + ':' + p2(s);
  }
  function nextAlarmText() {
    var list = [];
    try { list = (typeof _pAlarms !== 'undefined' && Array.isArray(_pAlarms)) ? _pAlarms : PStore.ls.getJSON('pent_alarms', []); } catch (e) {}
    var times = (list || []).map(function (a) { return typeof _palValid === 'function' ? _palValid(a && a.t) : (a && a.t); }).filter(Boolean).sort();
    if (!times.length) return '暂无闹钟';
    var now = new Date(), cur = p2(now.getHours()) + ':' + p2(now.getMinutes());
    var next = times.find(function (t) { return t > cur; });
    return '闹钟 ' + (next || times[0]) + (next ? '' : ' 明天');
  }
  function weatherView() {
    var snap = (typeof pwxSnapshot === 'function') ? pwxSnapshot() : { real: true, ctx: null, virtual: null, city: '' };
    if (!snap.real) {
      var v = snap.virtual || { type: '晴', high: 26, low: 17 };
      return { real: false, temp: v.high + '°', desc: PI18n.s(v.type) + ' · ' + v.low + '°~' + v.high + '°',
        area: PI18n.s('虚拟天气（不是当地天气）'), time: PI18n.s('开关关闭中'), capsule: PI18n.s('虚拟天气 ') + PI18n.s(v.type) + ' ' + v.high + '°' };
    }
    var c = snap.ctx;
    if (c && !snap.expired) {
      var d = new Date(c.t);
      return { real: true, temp: c.temp + '°', desc: pwxDisplayDesc(c) + (c.feels != null && String(c.feels) !== String(c.temp) ? PI18n.s(' · 体感 ') + c.feels + '°' : ''),
        area: c.area || snap.city || PI18n.s('当地'), time: p2(d.getHours()) + ':' + p2(d.getMinutes()) + PI18n.s('更新') + (snap.stale ? PI18n.s(' · 刷新中') : ''),
        capsule: (c.area || PI18n.s('当地')) + ' ' + pwxDisplayDesc(c) + ' ' + c.temp + '°' };
    }
    return { real: true, temp: '—°', desc: snap.city ? PI18n.s('正在获取真实天气…') : PI18n.s('正在按 IP 定位获取…'),
      area: snap.city || PI18n.s('当地（IP 定位可能不准）'), time: PI18n.s('点刷新重试'), capsule: PI18n.s('真实天气获取中…') };
  }
  function refreshClockWeather() {
    if (!q('[data-cherry-time]')) return;
    var n = new Date(), wk = ['日', '一', '二', '三', '四', '五', '六'][n.getDay()];
    setText('[data-cherry-time]', p2(n.getHours()) + ':' + p2(n.getMinutes()));
    setText('[data-cherry-date]', PI18n.lang()==='en'?PI18n.date(n,{month:'short',day:'numeric'}):(n.getMonth() + 1) + PI18n.t("1625179badc027") + n.getDate() + PI18n.t("85217f7aff7784"));
    setText('[data-cherry-week]', PI18n.lang()==='en'?PI18n.date(n,{weekday:'long',year:'numeric'}):PI18n.t("c398134d7d1f58") + wk + ' · ' + n.getFullYear() + PI18n.t("62ef900a8f5d5b"));
    setText('[data-cherry-alarm-next]', nextAlarmText());
    setText('[data-cherry-today-day]', n.getDate());
    setText('[data-cherry-today-week]', PI18n.lang()==='en'?PI18n.date(n,{month:'short',weekday:'short'}):(n.getMonth() + 1) + PI18n.t("960ce79dc140b5") + wk);
    var w = weatherView();
    setText('[data-cherry-wx-temp]', w.temp);
    setText('[data-cherry-wx-desc]', w.desc);
    setText('[data-cherry-wx-area]', w.area);
    setText('[data-cherry-wx-time]', w.time);
    setText('[data-cherry-clock-wx]', w.capsule);
    setText('[data-cherry-weather-mode]', w.real ? PI18n.t("377702d9a88af7") : PI18n.t("9d82dd6c9d3dad"));
    var sw = q('[data-cherry-weather-switch]');
    if (sw && document.activeElement !== sw) sw.checked = w.real;
    if (w.real && typeof pwxRefreshSilent === 'function') pwxRefreshSilent();
  }
  function refreshNote() {
    var ta = q('[data-cherry-note]');
    if (!ta || document.activeElement === ta) return;
    var v = '';
    try { v = PStore.ls.getRaw('pent_note') || ''; } catch (e) {}
    if (ta.value !== v) ta.value = v;
  }
  function todayKey() { var n = new Date(); return n.getFullYear() + '-' + (n.getMonth() + 1) + '-' + n.getDate(); }
  function refreshTodayNote() {
    var inp = q('[data-cherry-today-note]');
    if (!inp || document.activeElement === inp) return;
    var notes = {};
    try { notes = PStore.ls.getJSON('pent_cn', {}) || {}; } catch (e) {}
    var v = String(notes[todayKey()] || '');
    if (inp.value !== v) inp.value = v; inp.title = v;
  }
  function currentConv() {
    return (typeof pmemCurrentConv === 'function') ? pmemCurrentConv() :
      ((typeof activeAgentId !== 'undefined' ? activeAgentId : 'default') + '::' + (typeof activeRoomId !== 'undefined' ? activeRoomId : 'default'));
  }
  function loadMemories(force) {
    var conv = currentConv();
    if (!force && memCache.conv === conv && Date.now() - memCache.at < 60000) return memCache.list;
    var list = [];
    try { list = (typeof pmemLoad === 'function') ? pmemLoad(conv) : []; } catch (e) {}
    list = (list || []).slice().sort(function (a, b) {
      return ((b.importance || 0) - (a.importance || 0)) || ((b.time || 0) - (a.time || 0));
    });
    memCache = { conv: conv, list: list, idx: Math.min(memCache.idx || 0, Math.max(0, list.length - 1)), at: Date.now() };
    return list;
  }
  function refreshMemory() {
    if (!q('[data-cherry-memory-text]')) return;
    var list = loadMemories(false);
    setText('[data-cherry-memory-count]', list.length ? (PI18n.lang()==='en'?'Memories · '+list.length:PI18n.t("b9c7cd87d8872b")+list.length+PI18n.t("6fb2840d568a34")) : PI18n.s('记忆 · 暂无'));
    if (!list.length) {
      setText('[data-cherry-memory-text]', PI18n.s('当前话题还没有真实记忆。在下面记一条，或去记忆宫殿看看。'));
      setText('[data-cherry-memory-meta]', PI18n.s('按房间 → 话题隔离，不串话'));
      return;
    }
    memCache.idx = ((memCache.idx % list.length) + list.length) % list.length;
    var m = list[memCache.idx];
    setText('[data-cherry-memory-text]', m.text);
    var cat = (typeof PMEM_CATS !== 'undefined' && PMEM_CATS[m.category]) || m.category || '日常';
    var d = new Date(m.time || Date.now());
    setText('[data-cherry-memory-meta]', cat + PI18n.t("59acc1d019480b") + (m.importance || 5) + ' · ' +
      d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' · ' + (memCache.idx + 1) + '/' + list.length);
  }
  function memoryImageSetting() {
    try { return PStore.ls.getJSON('pent_cherry_memory_image', null); } catch (e) { return null; }
  }
  function applyMemoryImage() {
    var img = q('[data-cherry-memory-img]'); if (!img) return;
    var cfg = memoryImageSetting();
    img.src = (cfg && cfg.mode === 'custom' && /^data:image\//.test(cfg.d || '')) ? cfg.d : themeMeta().memory;
  }
  function loadPhotoThumb() { applyMemoryImage(); }
  function compressMemoryImage(src, done) {
    var im = new Image();
    im.onload = function () {
      try {
        var scale = Math.min(1, 720 / Math.max(im.width, im.height));
        var cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(im.width * scale));
        cv.height = Math.max(1, Math.round(im.height * scale));
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
        done(cv.toDataURL('image/jpeg', 0.82));
      } catch (e) { done(null); }
    };
    im.onerror = function () { done(null); };
    im.src = src;
  }
  function setMemoryImage(src) {
    compressMemoryImage(src, function (d) {
      if (!d) { toast(PI18n.t("9b729e03f54f03")); return; }
      try { PStore.ls.setJSON('pent_cherry_memory_image', { mode: 'custom', at: Date.now(), d: d }); }
      catch (e) { toast(PI18n.t("c51fafe63dfb8f")); return; }
      applyMemoryImage(); closeMemoryImagePicker(); toast(PI18n.t("287219abe26056"));
    });
  }
  function restoreMemoryImage() {
    try { PStore.ls.setJSON('pent_cherry_memory_image', { mode: 'default', at: Date.now() }); } catch (e) {}
    applyMemoryImage(); closeMemoryImagePicker(); toast(PI18n.t("b047bf296adacd") + themeMeta().name + PI18n.t("2338d34747434e"));
  }
  function closeMemoryImagePicker() {
    var el = document.getElementById('pcherryMemoryImagePicker'); if (el) el.remove();
  }
  function openMemoryImagePicker() {
    closeMemoryImagePicker();
    var box = document.createElement('div');
    box.id = 'pcherryMemoryImagePicker'; box.className = 'pcherry-image-picker';
    box.innerHTML = "<div class=\"pcherry-image-sheet\" role=\"dialog\" aria-label=\"设置桌面记忆图片\" data-pi-aria-label=\"df09d148282f32\">" +
      "<div class=\"pcherry-image-head\"><b><!--pi:3d2250658b3798-->桌面记忆图片<!--/pi--></b><button type=\"button\" data-memory-image-close aria-label=\"关闭\" data-pi-aria-label=\"3fd47edce45b36\">✕</button></div>" +
      "<p><!--pi:e5e9425152e407-->从小手机相册选一张，或从系统相册导入；也可以恢复默认的樱桃汽水插画。<!--/pi--></p>" +
      "<div class=\"pcherry-image-grid\" data-memory-image-grid><span><!--pi:cbe7e4cf6ca828-->正在读取相册…<!--/pi--></span></div>" +
      "<label class=\"pcherry-image-file\"><!--pi:5153f4b344d134-->从系统相册选择<!--/pi--><input type=\"file\" accept=\"image/*\" data-memory-image-file></label>" +
      "<button type=\"button\" class=\"pcherry-image-default\" data-memory-image-default><!--pi:4a6a45136b8513-->恢复默认图像<!--/pi--></button></div>";
    document.body.appendChild(box);
    box.addEventListener('click', function (e) {
      if (e.target === box || e.target.closest('[data-memory-image-close]')) closeMemoryImagePicker();
      else if (e.target.closest('[data-memory-image-default]')) restoreMemoryImage();
      var pick = e.target.closest('[data-memory-image-pick]');
      if (pick) setMemoryImage(pick.getAttribute('data-memory-image-pick'));
    });
    box.querySelector('[data-memory-image-file]').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () { setMemoryImage(String(r.result || '')); };
      r.onerror = function () { toast(PI18n.t("ddc0de2f423d05")); };
      r.readAsDataURL(f);
    });
    var grid = box.querySelector('[data-memory-image-grid]');
    if (typeof idbGet !== 'function') { grid.innerHTML = "<span><!--pi:e6610193eaf209-->小手机相册暂不可用，可从系统相册选择。<!--/pi--></span>"; return; }
    idbGet('pent_photos').then(function (a) {
      var list = (Array.isArray(a) ? a : []).filter(function (x) { return x && x.d; })
        .sort(function (x, y) { return (y.t || 0) - (x.t || 0); }).slice(0, 24);
      grid.innerHTML = list.length ? list.map(function (x) {
        return '<button type="button" data-memory-image-pick="' + esc(x.d) + "\" aria-label=\"选这张相册图片\" data-pi-aria-label=\"1910c3022df178\"><img src=\"" + esc(x.d) + '" alt=""></button>';
      }).join('') : "<span><!--pi:97200b51012de2-->小手机相册里还没有图片，可从系统相册选择。<!--/pi--></span>";
    }).catch(function () { grid.innerHTML = "<span><!--pi:93435d7c4f0a28-->相册读取失败，可从系统相册选择。<!--/pi--></span>"; });
  }
  function refreshTodo() {
    var box = q('[data-cherry-todo-next]');
    if (!box) return;
    var conv = currentConv();
    var list = null;
    if (typeof todos !== 'undefined' && Array.isArray(todos) &&
        (typeof activeAgentId === 'undefined' || conv === currentConv())) list = todos;
    if (list) { todoCache = { conv: conv, list: list, ready: true }; }
    else if (todoCache.conv !== conv || !todoCache.ready) {
      todoCache = { conv: conv, list: [], ready: false };
      if (typeof idbGet === 'function' && typeof roomKey === 'function') {
        idbGet(roomKey()).then(function (d) {
          todoCache = { conv: conv, list: (d && Array.isArray(d.todos)) ? d.todos : [], ready: true };
          refreshTodo();
        }).catch(function () { todoCache.ready = true; refreshTodo(); });
      } else todoCache.ready = true;
    }
    var all = todoCache.list || [];
    var open = all.filter(function (t) { return !t.done; });
    setText('[data-cherry-todo-count]', todoCache.ready ? (PI18n.t("c84f164695da98") + open.length + PI18n.t("0e9b335e520c68") + all.length) : PI18n.t("465c03b272eafb"));
    if (!todoCache.ready) { box.innerHTML = "<span class=\"pcherry-todo-empty\"><!--pi:b0252f2cf5c097-->正在读取当前话题待办…<!--/pi--></span>"; return; }
    if (!open.length) { box.innerHTML = "<span class=\"pcherry-todo-empty\"><!--pi:4da96c7b1ab38f-->都做完了，歇一会儿。<!--/pi--></span>"; return; }
    var t = open.slice().sort(function (a, b) {
      return ((b.priority ? 1 : 0) - (a.priority ? 1 : 0)) ||
        String(a.due || '9999').localeCompare(String(b.due || '9999')) ||
        ((a.createdAt || 0) - (b.createdAt || 0));
    })[0];
    var today = new Date(), ts = today.getFullYear() + '-' + p2(today.getMonth() + 1) + '-' + p2(today.getDate());
    var due = t.due ? (t.due < ts ? '已过期 ' + t.due : (t.due === ts ? '今天到期' : t.due)) : '';
    box.innerHTML = '<button type="button" data-cherry-todo-toggle="' + esc(t.id) + '" aria-label="完成待办：' + esc(t.text) + '">' + icon('check') + '</button>' +
      '<span title="' + esc(t.text) + '">' + esc(t.text) + (due ? '<em>' + esc(due) + '</em>' : '') + '</span>';
  }
  function musicMeta() {
    try {
      var c = PStore.ls.getJSON('pent_music_meta_cache', null);
      return c && Array.isArray(c.tracks) ? c.tracks : null;
    } catch (e) { return null; }
  }
  function refreshMusic(state) {
    if (!q('[data-cherry-music-title]')) return;
    var st = state || (typeof pmusicState === 'function' ? pmusicState() : null);
    var meta = musicMeta();
    var count = meta ? meta.length : null;
    setText('[data-cherry-music-count]', count == null ? PI18n.t("9db8e30f4dd52f") : (PI18n.t("8469e9355d94a1") + count + PI18n.t("d332f9dc169345")));
    var cur = (st && st.meta) || (meta && meta[0]) || null;
    setText('[data-cherry-music-title]', cur ? cur.name : PI18n.t("103aa878972baa"));
    var label = '导入 MP3 后可直接播放';
    if (st && st.error) label = st.error;
    else if (st && (st.kind === 'embed' || st.kind === 'external')) label = '内嵌/外链曲 · 点播放打开音乐 App';
    else if (st && st.playing) label = '正在播放';
    else if (st && st.currentId) label = '已暂停';
    else if (cur) label = '点播放开始';
    setText('[data-cherry-music-state]', PI18n.s(label));
    var curT = st ? st.currentTime : 0, dur = st ? st.duration : 0;
    setText('[data-cherry-music-cur]', fmtTime(curT));
    setText('[data-cherry-music-dur]', fmtTime(dur));
    var seek = q('[data-cherry-music-seek]');
    if (seek && document.activeElement !== seek) seek.value = dur ? (curT / dur * 100) : 0;
    var toggle = q('[data-cherry-music-toggle]');
    if (toggle) toggle.innerHTML = icon(st && st.playing ? 'pause' : 'play');
    var mode = q('[data-cherry-music-mode]');
    if (mode) mode.textContent = st ? PI18n.s(String(st.modeLabel || '顺序').replace(/^\S+\s*/, '')) : PI18n.t("9249ca6c2aab55");
    var wave = q('[data-cherry-music-wave]');
    if (wave) wave.classList.toggle('is-playing', !!(st && st.playing));
    var imp = q('[data-cherry-music-import]');
    if (imp) imp.textContent = count ? PI18n.t("576d81bb0631b1") : PI18n.t("158850d9558a5a");
  }
  function ensureMusic() {
    if (typeof pmusicState === 'function') { bindMusic(); return Promise.resolve(true); }
    if (musicLoading) return musicLoading;
    if (typeof PLazy === 'undefined' || !PLazy.load) return Promise.reject(new Error('音乐模块不可用'));
    musicLoading = PLazy.load('js/apps/music.js', 'prMusic').then(function () {
      bindMusic(); refreshMusic(); return true;
    }).catch(function (e) { musicLoading = null; throw e; });
    return musicLoading;
  }
  function bindMusic() {
    if (musicBound || typeof pmusicOnState !== 'function') return;
    musicBound = true;
    pmusicOnState(function (st) { refreshMusic(st); });
  }
  function refreshDesktop() {
    if (!isCherry()) return;
    refreshClockWeather(); refreshNote(); refreshTodayNote(); refreshMemory(); refreshTodo(); refreshMusic(); loadPhotoThumb();
  }
  window.pcherryRefreshDesktop = refreshDesktop;
  window.pcherryAfterDesktopRender = function () {
    refreshDesktop();
    // 预加载音乐播放核心：首点播放不被异步加载断掉手势链
    if (window.requestIdleCallback) requestIdleCallback(function(){ensureMusic().catch(function(){});},{timeout:2500});
    else setTimeout(function(){ensureMusic().catch(function(){});},600);
    if (typeof pupdateBadges === 'function') pupdateBadges(true);
  };

  // ── 槽位选择器 / 拖拽交换 ──
  function openSlotPicker(idx) {
    var slots = getSlots(), assigned = assignedIds(), removed = removedIds();
    var old = document.getElementById('pcherrySlotPicker'); if (old) old.remove();
    var ov = document.createElement('div');
    ov.id = 'pcherrySlotPicker'; ov.className = 'pcherry-picker';
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', PI18n.t("6db6c63ba34706"));
    var items = [];
    folders().forEach(function (f) {
      if (!assigned[f.id] || slots[idx] === f.id) items.push({ id: f.id, label: f.name, sub: '文件夹', icon: icon('folder') });
    });
    apps().forEach(function (a) {
      if (assigned[a.id] && slots[idx] !== a.id) return;
      items.push({ id: a.id, label: a.label, sub: removed.indexOf(a.id) >= 0 ? '已卸载 · 选它先装回' : 'App', icon: a.icon });
    });
    ov.innerHTML = "<div class=\"pcherry-picker-sheet\"><div class=\"pcherry-picker-head\"><b><!--pi:30842609977fcf-->放进<!--/pi-->" + (idx < 6 ? PI18n.t("6a7339bb759788") : PI18n.t("7d4ca7f48effd6")) + "<!--pi:6c464091f28471-->槽位<!--/pi--></b>" +
      "<button type=\"button\" data-picker-close aria-label=\"关闭\" data-pi-aria-label=\"3fd47edce45b36\">✕</button></div>" +
      "<input data-picker-search placeholder=\"搜索 App / 文件夹…\" aria-label=\"搜索 App\" data-pi-placeholder=\"0c9203c8a77f68\" data-pi-aria-label=\"a7db672549b9f2\">" +
      '<div class="pcherry-picker-list">' + items.map(function (it) {
        return '<button type="button" data-picker-id="' + esc(it.id) + '"><span>' + it.icon + '</span><b title="' + esc(it.label) + '">' + esc(it.label) + '</b><em>' + esc(it.sub) + '</em></button>';
      }).join('') + '</div>' +
      (slots[idx] ? "<button type=\"button\" class=\"pcherry-picker-clear\" data-picker-clear><!--pi:8e7eb73590c983-->清空这个槽位（App 回到后续页）<!--/pi--></button>" : '') +
      '</div>';
    ov.addEventListener('click', function (e) {
      if (e.target === ov || e.target.closest('[data-picker-close]')) { ov.remove(); return; }
      if (e.target.closest('[data-picker-clear]')) {
        var s = getSlots(); s[idx] = null; saveSlots(s); ov.remove();
        if (typeof prenderDT === 'function') prenderDT();
        toast(PI18n.t("882a4c8b0ba308"));
        return;
      }
      var btn = e.target.closest('[data-picker-id]');
      if (!btn) return;
      var id = btn.getAttribute('data-picker-id');
      if (removedIds().indexOf(id) >= 0 && typeof preinstallApp === 'function') preinstallApp(id);
      var s2 = getSlots(); s2[idx] = id; saveSlots(s2); ov.remove();
      if (typeof prenderDT === 'function') prenderDT();
      toast(PI18n.t("9e899949505326") + (idx < 6 ? PI18n.t("6a7339bb759788") : PI18n.t("7d4ca7f48effd6")) + PI18n.t("7552f8f8625d18"));
    });
    ov.addEventListener('input', function (e) {
      if (!e.target.matches('[data-picker-search]')) return;
      var kw = e.target.value.trim().toLowerCase();
      ov.querySelectorAll('[data-picker-id]').forEach(function (b) {
        b.style.display = !kw || b.textContent.toLowerCase().indexOf(kw) >= 0 ? '' : 'none';
      });
    });
    document.body.appendChild(ov);
    var inp = ov.querySelector('[data-picker-search]'); if (inp) inp.focus();
  }
  window.pcherryOpenSlotPicker = openSlotPicker;

  function handleDrop(dragEl, overEl) {
    if (!isCherry() || !dragEl || !overEl) return false;
    var fromSlot = dragEl.getAttribute('data-cherry-slot');
    var toSlot = overEl.getAttribute('data-cherry-slot');
    var dragId = dragEl.getAttribute('data-id');
    var overId = overEl.getAttribute('data-id');
    if (fromSlot == null && toSlot == null) return false; // 后续页之间走原顺序交换
    var slots = getSlots();
    if (fromSlot != null && toSlot != null) {
      var a = +fromSlot, b = +toSlot, tmp = slots[a]; slots[a] = slots[b]; slots[b] = tmp;
    } else if (fromSlot != null && overId) {
      // 首页槽位 ↔ 后续页：被换下的回后续页（从槽位移除即自动出现在后续页）
      slots[+fromSlot] = overId;
    } else if (toSlot != null && dragId) {
      slots[+toSlot] = dragId;
    } else return false;
    saveSlots(slots);
    if (typeof prenderDT === 'function') prenderDT();
    toast(PI18n.t("cab226f8a4e1ab"));
    return true;
  }
  window.pcherryHandleDrop = handleDrop;

  function openSlotTarget(el) {
    var idx = +el.getAttribute('data-cherry-slot');
    var id = el.getAttribute('data-id');
    var editing = document.getElementById('pdt') && document.getElementById('pdt').classList.contains('pdt-edit');
    if (!id || editing) { openSlotPicker(idx); return; }
    if (folderById(id)) { if (typeof pfolderOpen === 'function') pfolderOpen(id); return; }
    if (removedIds().indexOf(id) >= 0) {
      toast(PI18n.t("1f3d2d90812495"));
      if (typeof popenApp === 'function') popenApp('paStore');
      return;
    }
    if (typeof popenApp === 'function') popenApp(id);
  }

  // ── 聊天增强（只换图标/标签，不重建骨架，草稿与监听不丢）──
  function roomName() {
    try {
      var rl = (typeof rooms !== 'undefined' && rooms[activeAgentId]) || [];
      var r = rl.find(function (x) { return x.id === activeRoomId; });
      return r ? (r.name || r.id) : '日常';
    } catch (e) { return '日常'; }
  }
  function setBtn(el, html, label, title) {
    if (!el) return;
    if (el.dataset.cherryOrig == null) el.dataset.cherryOrig = el.innerHTML;
    el.innerHTML = html;
    if (label) { el.removeAttribute('data-pi-aria-label'); el.setAttribute('aria-label', PI18n.s(label)); }
    if (title) { el.removeAttribute('data-pi-title'); el.title = PI18n.s(title); }
  }
  function restoreBtn(el) {
    if (el && el.dataset.cherryOrig != null) { el.innerHTML = el.dataset.cherryOrig; delete el.dataset.cherryOrig; }
  }
  var TAB_ICONS = { chat: 'chat', moments: 'camera', diary: 'book', timeline: 'calendar', todo: 'todo', playlist: 'music', wallet: 'wallet', profile: 'user' };
  function enhanceChat() {
    var strip = document.querySelector('.chat-stage-strip');
    if (!isCherry()) {
      if (!chatEnhanced) return;
      chatEnhanced = false;
      document.querySelectorAll('.chat-header .back,.chat-header .room-btn,.chat-header .search-btn,.chat-header .menu-btn,.chat-input-area .plus-btn,.chat-input-area .emoji-btn,.chat-input-area .send-btn,.tab-item .tab-icon')
        .forEach(restoreBtn);
      var roomBtn0 = document.querySelector('.chat-header .room-btn');
      if (roomBtn0) { roomBtn0.onclick = function () { showRoomList(); }; roomBtn0.title = PI18n.t("45df2f09e3805f"); roomBtn0.setAttribute('aria-label',PI18n.t("45df2f09e3805f")); }
      if (strip) {
        var b0 = strip.querySelectorAll('button');
        if (b0[0]) b0[0].innerHTML = "<span><!--pi:a2c81c5a9b9ded-->话题<!--/pi--></span><b><!--pi:4949df813855a0-->切换话题<!--/pi--></b>";
        if (b0[1]) { b0[1].innerHTML = "<span><!--pi:7a6335b379b9a1-->记忆<!--/pi--></span><b><!--pi:f46365acc5937b-->点看记忆<!--/pi--></b>"; b0[1].onclick = function () { openMemoryPanel(); }; }
        if (b0[2]) b0[2].innerHTML = "<span><!--pi:df3d58c7d84b85-->设置<!--/pi--></span><b><!--pi:1e06eb86f671e4-->聊天设置<!--/pi--></b>";
      }
      var inp0 = document.getElementById('msgInput');
      if (inp0) inp0.placeholder = PI18n.t("ea9e6169bc3f72");
      return;
    }
    chatEnhanced = true;
    setBtn(document.querySelector('.chat-header .back'), icon('back'), '返回桌面', '返回桌面');
    var roomBtn = document.querySelector('.chat-header .room-btn');
    setBtn(roomBtn, icon('phone'), '语音通话', '语音通话');
    if (roomBtn) roomBtn.onclick = function () { if (typeof pcallStart === 'function') pcallStart('voice'); };
    setBtn(document.querySelector('.chat-header .search-btn'), icon('search'), '搜索消息', '搜索消息');
    setBtn(document.querySelector('.chat-header .menu-btn'), icon('more'), '聊天设置', '聊天设置');
    setBtn(document.querySelector('.chat-input-area .plus-btn'), icon('plus'), '更多功能');
    setBtn(document.getElementById('emojiToggle'), icon('smile'), '表情');
    setBtn(document.getElementById('penhMicBtn'), icon('mic'), '语音转文字');
    setBtn(document.getElementById('sendBtn'), icon('send'), '发送消息', '发送');
    document.querySelectorAll('.tab-item').forEach(function (t) {
      var ic = t.querySelector('.tab-icon');
      if (ic && TAB_ICONS[t.dataset.page]) setBtn(ic, icon(TAB_ICONS[t.dataset.page]));
    });
    if (strip) {
      var btns = strip.querySelectorAll('button');
      var memCount = loadMemories(false).length;
      if (btns[0]) { btns[0].innerHTML = "<span><!--pi:a2c81c5a9b9ded-->话题<!--/pi--></span><b>" + esc(roomName()) + '</b>'; btns[0].onclick = function () { showRoomList(); }; }
      if (btns[1]) { btns[1].innerHTML = "<span><!--pi:7a6335b379b9a1-->记忆<!--/pi--></span><b>" + memCount + " <!--pi:2d211399c8dc49-->条 · 点看<!--/pi--></b>"; btns[1].onclick = function () { openMemoryPanel(); }; }
      if (btns[2]) { btns[2].innerHTML = "<span><!--pi:df3d58c7d84b85-->设置<!--/pi--></span><b><!--pi:1e06eb86f671e4-->聊天设置<!--/pi--></b>"; btns[2].onclick = function () { toggleSettings(); }; }
    }
    var inp = document.getElementById('msgInput');
    if (inp) inp.placeholder = PI18n.t("72a70e767e8cd1");
  }
  window.pcherryEnhanceChat = enhanceChat;

  function openMemoryPanel() {
    var old = document.getElementById('pcherryMemoryPanel'); if (old) old.remove();
    var list = loadMemories(true);
    var ov = document.createElement('div');
    ov.id = 'pcherryMemoryPanel'; ov.className = 'pcherry-picker';
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', PI18n.t("a24c141f294edb"));
    function rows(kw) {
      var hit = list.filter(function (m) { return !kw || m.text.toLowerCase().indexOf(kw) >= 0; }).slice(0, 50);
      if (!hit.length) return "<p class=\"pcherry-picker-empty\"><!--pi:c9ba0ce37c6e81-->没有符合的记忆。<!--/pi--></p>";
      return hit.map(function (m) {
        var cat = (typeof PMEM_CATS !== 'undefined' && PMEM_CATS[m.category]) || m.category || '日常';
        var d = new Date(m.time || Date.now());
        return '<article><p>' + esc(m.text) + '</p><em>' + esc(cat) + PI18n.t("59acc1d019480b") + (m.importance || 5) + ' · ' +
          d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + '</em></article>';
      }).join('');
    }
    ov.innerHTML = "<div class=\"pcherry-picker-sheet\"><div class=\"pcherry-picker-head\"><b><!--pi:db2c4308a45243-->当前话题记忆 ·<!--/pi--> " + list.length + " <!--pi:f004f1d84cf962-->条<!--/pi--></b>" +
      "<button type=\"button\" data-picker-close aria-label=\"关闭\" data-pi-aria-label=\"3fd47edce45b36\">✕</button></div>" +
      "<input data-mem-search placeholder=\"搜记忆…\" aria-label=\"搜索记忆\" data-pi-placeholder=\"0cda40e22d05b4\" data-pi-aria-label=\"946eddd502443a\">" +
      "<form data-mem-add class=\"pcherry-mem-add\"><input maxlength=\"500\" placeholder=\"记一条新的…\" aria-label=\"新增记忆\" data-pi-placeholder=\"4af67830df1d8f\" data-pi-aria-label=\"ec5500c1364239\"><button type=\"submit\"><!--pi:393d172828bdb9-->记下<!--/pi--></button></form>" +
      '<div class="pcherry-mem-list" data-mem-list>' + rows('') + '</div>' +
      "<button type=\"button\" class=\"pcherry-picker-clear\" data-mem-palace><!--pi:27c28725a05a3e-->打开完整记忆宫殿<!--/pi--></button></div>";
    var timer = null;
    ov.addEventListener('input', function (e) {
      if (!e.target.matches('[data-mem-search]')) return;
      clearTimeout(timer);
      var kw = e.target.value.trim().toLowerCase();
      timer = setTimeout(function () {
        var box = ov.querySelector('[data-mem-list]'); if (box) box.innerHTML = rows(kw);
      }, 160);
    });
    ov.addEventListener('submit', function (e) {
      e.preventDefault();
      var inp = ov.querySelector('[data-mem-add] input');
      var text = inp.value.trim(); if (!text) return;
      if (typeof pmemNote === 'function') pmemNote(currentConv(), text, 6, { source: 'manual', category: 'daily' });
      inp.value = '';
      list = loadMemories(true);
      ov.querySelector('[data-mem-list]').innerHTML = rows('');
      ov.querySelector('.pcherry-picker-head b').textContent = PI18n.t("cbc65b64267066") + list.length + PI18n.t("6fb2840d568a34");
      refreshMemory(); enhanceChat();
      toast(PI18n.t("44464ca1fb7aec"));
    });
    ov.addEventListener('click', function (e) {
      if (e.target === ov || e.target.closest('[data-picker-close]')) ov.remove();
      else if (e.target.closest('[data-mem-palace]')) { ov.remove(); if (typeof popenApp === 'function') popenApp('paMemory'); }
    });
    document.body.appendChild(ov);
  }
  window.pcherryOpenMemoryPanel = openMemoryPanel;

  // ── 事件委托 ──
  document.addEventListener('click', function (e) {
    if (!isCherry()) return;
    var slot = e.target.closest('.pcherry-slot');
    if (slot) {
      if (window._pdtJustDragged || window._pfJustMenu || window._pdtJustLong) return;
      openSlotTarget(slot); return;
    }
    var dockItem = e.target.closest('.pcherry-dock-item');
    if (dockItem) {
      if (window._pdtJustDragged || window._pfJustMenu || window._pdtJustLong) return;
      var did = dockItem.getAttribute('data-id');
      if (folderById(did)) { if (typeof pfolderOpen === 'function') pfolderOpen(did); return; }
      if (removedIds().indexOf(did) >= 0) {
        toast(PI18n.t("97713d22276bbf"));
        if (typeof popenApp === 'function') popenApp('paStore');
        return;
      }
      if (typeof popenApp === 'function') popenApp(did);
      return;
    }
    var open = e.target.closest('[data-cherry-open]');
    if (open) { if (typeof popenApp === 'function') popenApp(open.getAttribute('data-cherry-open')); return; }
    if (e.target.closest('[data-cherry-weather-refresh]')) {
      if (typeof pwxRefreshSilent === 'function') {
        var p = pwxRefreshSilent({ force: true });
        toast(PI18n.t("a5341086881a77"));
        if (p && p.then) p.then(function (ok) { refreshClockWeather(); toast(ok ? PI18n.t("26bc1091a5f856") : PI18n.t("391291e219ea62")); });
      }
      return;
    }
    if (e.target.closest('[data-cherry-note-clear]')) {
      try { PStore.ls.remove('pent_note'); PStore.ls.remove('pent_note_meta'); } catch (err) {}
      var ta = q('[data-cherry-note]'); if (ta) ta.value = '';
      setText('[data-cherry-note-state]', PI18n.t("9790c6e72a16f4"));
      if (typeof pnoteLoad === 'function') pnoteLoad();
      return;
    }
    if (e.target.closest('[data-cherry-memory-prev]')) { memCache.idx--; refreshMemory(); return; }
    if (e.target.closest('[data-cherry-memory-next]')) { memCache.idx++; refreshMemory(); return; }
    if (e.target.closest('[data-cherry-memory-image]')) { openMemoryImagePicker(); return; }
    if (e.target.closest('[data-cherry-memory-open]')) { if (typeof popenApp === 'function') popenApp('paMemory'); return; }
    var todoBtn = e.target.closest('[data-cherry-todo-toggle]');
    if (todoBtn) {
      var tid = todoBtn.getAttribute('data-cherry-todo-toggle');
      if (typeof toggleTodo === 'function' && typeof todos !== 'undefined' && todos.some(function (t) { return t.id === tid; })) {
        toggleTodo(tid);
      } else if (typeof mutateRoomData === 'function') {
        mutateRoomData(activeAgentId, activeRoomId, function (data) {
          var list = data ? data.todos : todos;
          (list || []).forEach(function (t) { if (t.id === tid) { t.done = !t.done; t.completedAt = t.done ? Date.now() : null; } });
        }).then(function () { todoCache.ready = false; refreshTodo(); });
      }
      setTimeout(refreshTodo, 60);
      toast(PI18n.t("f45f7689481c80"));
      return;
    }
    var musicBtn = e.target.closest('[data-cherry-music-import],[data-cherry-music-toggle],[data-cherry-music-prev],[data-cherry-music-next],[data-cherry-music-mode]');
    if (musicBtn) {
      ensureMusic().then(function () {
        if (musicBtn.hasAttribute('data-cherry-music-import')) {
          paddMusic(function (id) {
            refreshMusic();
            if (id) pplayTrack(id);
          });
        } else if (musicBtn.hasAttribute('data-cherry-music-toggle')) ptogglePlay();
        else if (musicBtn.hasAttribute('data-cherry-music-prev')) pprevTrack();
        else if (musicBtn.hasAttribute('data-cherry-music-next')) pnextTrack();
        else if (musicBtn.hasAttribute('data-cherry-music-mode')) { pmCycleMode(); refreshMusic(); }
      }).catch(function () { toast(PI18n.t("85d484ab175b77")); });
    }
  });
  document.addEventListener('change', function (e) {
    if (!isCherry()) return;
    if (e.target.matches('[data-cherry-weather-switch]')) {
      if (typeof pwxSetRealEnabled === 'function') pwxSetRealEnabled(e.target.checked);
      refreshClockWeather();
    }
    if (e.target.matches('[data-cherry-music-seek]')) {
      ensureMusic().then(function () { pseek(e.target.value); refreshMusic(); }).catch(function () {});
    }
  });
  document.addEventListener('input', function (e) {
    if (!isCherry()) return;
    if (e.target.matches('[data-cherry-note]')) {
      setText('[data-cherry-note-state]', PI18n.t("ff509c9ba052a2"));
      clearTimeout(noteTimer);
      var v = e.target.value;
      noteTimer = setTimeout(function () {
        try {
          if (v.trim()) PStore.ls.setRaw('pent_note', v); else PStore.ls.remove('pent_note');
          PStore.ls.setJSON('pent_note_meta', { at: Date.now() });
        } catch (err) {}
        setText('[data-cherry-note-state]', PI18n.t("1bd91a7d0c53c9"));
        if (typeof pnoteLoad === 'function') pnoteLoad();
      }, 350);
    }
    if (e.target.matches('[data-cherry-today-note]')) {
      clearTimeout(todayTimer);
      var nv = e.target.value;
      todayTimer = setTimeout(function () {
        var notes = {};
        try { notes = PStore.ls.getJSON('pent_cn', {}) || {}; } catch (err) {}
        if (nv.trim()) notes[todayKey()] = nv.trim(); else delete notes[todayKey()];
        try { PStore.ls.setJSON('pent_cn', notes); } catch (err) {}
        toast(nv.trim() ? PI18n.t("54cf131055ba3b") : PI18n.t("4960b04ffb15c5"));
      }, 450);
    }
    if (e.target.matches('[data-cherry-music-seek]')) {
      var st = (typeof pmusicState === 'function') ? pmusicState() : null;
      if (st && st.duration) setText('[data-cherry-music-cur]', fmtTime(st.duration * e.target.value / 100));
    }
  });
  document.addEventListener('submit', function (e) {
    if (!isCherry()) return;
    if (e.target.matches('[data-cherry-alarm-form]')) {
      e.preventDefault();
      var inp = e.target.querySelector('[data-cherry-alarm-input]');
      var t = (typeof _palValid === 'function') ? _palValid(inp.value) : inp.value;
      if (!t) { toast(PI18n.t("9f414eab30da91")); return; }
      var list = (typeof _pAlarms !== 'undefined' && Array.isArray(_pAlarms)) ? _pAlarms : [];
      if (list.some(function (a) { return a && a.t === t; })) { toast(t + PI18n.t("b94efe85f4c0de")); return; }
      list.push({ t: t });
      if (typeof _palSave === 'function') _palSave();
      if (typeof _palArm === 'function') _palArm(t);
      refreshClockWeather();
      toast(PI18n.t("b83777f6e40fb2") + t);
    }
    if (e.target.matches('[data-cherry-memory-form]')) {
      e.preventDefault();
      var mi = e.target.querySelector('input');
      var text = mi.value.trim(); if (!text) return;
      if (typeof pmemNote === 'function') pmemNote(currentConv(), text, 6, { source: 'manual', category: 'daily' });
      mi.value = '';
      memCache.idx = 0;
      loadMemories(true); refreshMemory(); enhanceChat();
      toast(PI18n.t("44464ca1fb7aec"));
    }
    if (e.target.matches('[data-cherry-todo-form]')) {
      e.preventDefault();
      var ti = e.target.querySelector('input');
      var tt = ti.value.trim(); if (!tt) return;
      var added = (typeof addTodo === 'function') ? addTodo(tt, { source: 'user', silent: true }) : null;
      if (added) { ti.value = ''; todoCache.ready = false; refreshTodo(); toast(PI18n.t("3e6a9be8938b57")); }
      else toast(PI18n.t("49f493dc161560"));
    }
  });

  window.addEventListener('pent:languagechange',function(){enhanceChat();});
  document.addEventListener('pent-weather-mode', function () { refreshClockWeather(); });
  document.addEventListener('pent-weather-updated', function () { refreshClockWeather(); });
  document.addEventListener('pent-memory-changed', function (e) {
    if (!e.detail || e.detail.conv === currentConv()) { loadMemories(true); refreshMemory(); if (isCherry()) enhanceChat(); }
  });
  document.addEventListener('pent-music-state', function (e) { refreshMusic(e.detail); });

  var themeTimer = null;
  new MutationObserver(function () {
    clearTimeout(themeTimer);
    themeTimer = setTimeout(function () {
      if (typeof prenderDT === 'function') prenderDT();
      enhanceChat();
    }, 30);
  }).observe(document.body, { attributes: true, attributeFilter: ['data-ptheme'] });

  setInterval(function () {
    if (isCherry() && !document.hidden) { refreshClockWeather(); }
  }, 20000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshDesktop(); });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { enhanceChat(); });
  } else enhanceChat();
})();
