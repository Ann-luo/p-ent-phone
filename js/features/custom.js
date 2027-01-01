// ===== 自定义简单小组件 + 自定义简单 App（模板式，不运行用户代码）=====
// 入口：桌面「自定义工坊」；工坊首屏四大入口（新建小组件/新建 App/模板库/AI 锁设置），
// 导入导出在下方与「导入导出」页。自定义项默认不进应用商店、不是系统应用；
// 每个自定义 App/小组件可在工坊「AI 锁设置」专页单独设定能否被 AI 锁（默认关）。
// 本地/API 双套：本地永远可用；useApi 开且手动点生成才调模型，失败保留本地。
var PCUSTOM_WKEY = 'pent_custom_widgets', PCUSTOM_AKEY = 'pent_custom_apps';
var PCUSTOM_WTYPES = { text:'文字', count:'计数器', check:'清单', quote:'每日一句', progress:'进度条', habit:'习惯打卡', countdown:'倒计时', mood:'心情记录', link:'链接卡' };
var PCUSTOM_ATYPES = { note:'记事本', list:'清单', link:'链接', ai:'AI 生成页', diary:'每日日记', habit:'习惯追踪', counter:'计数收藏', goal:'目标进度' };
function _pcEsc(s) { return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
function _pcId() { return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function _pcLoad(k) { try { var v = PStore.ls.getJSON(k, []); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function _pcSave(k, v) { try { PStore.ls.setJSON(k, v); } catch (e) {} }
function _pcItems(v, max, len) {
  return (Array.isArray(v) ? v : []).slice(0, max).map(function (i) {
    return { text: String((i && i.text) || '').slice(0, len), done: !!(i && i.done) };
  }).filter(function (i) { return i.text; });
}
function _pcCommon(o, types, defType, defName, defIcon) {
  return { id: String(o.id || _pcId()).slice(0, 64), name: String(o.name || defName).slice(0, 30),
    icon: String(o.icon || defIcon).slice(0, 8), type: types[o.type] ? o.type : defType,
    desc: String(o.desc || '').slice(0, 200), content: String(o.content || '').slice(0, 5000),
    count: Math.max(0, Math.min(999999, parseInt(o.count, 10) || 0)),
    target: Math.max(1, Math.min(999999, parseInt(o.target, 10) || 10)),
    unit: String(o.unit || '').slice(0, 12),
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(o.date || '')) ? String(o.date) : '',
    url: (typeof pSafeHttpUrl === 'function') ? pSafeHttpUrl(o.url || '') : '',
    useApi: o.useApi === true, apiPrompt: String(o.apiPrompt || '').slice(0, 500),
    aiLockable: o.aiLockable === true,
    templateId: String(o.templateId || '').slice(0, 40),
    lastApi: String(o.lastApi || '').slice(0, 5000), updatedAt: +o.updatedAt || Date.now() };
}
function _pcNormWidget(w) {
  if (!w || typeof w !== 'object' || Array.isArray(w)) return null;
  var o = _pcCommon(w, PCUSTOM_WTYPES, 'text', '我的小组件', '🧩');
  o.content = o.content.slice(0, 1000); o.lastApi = o.lastApi.slice(0, 2000);
  o.items = _pcItems(w.items, 30, 120); return o;
}
function _pcNormApp(a) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) return null;
  var o = _pcCommon(a, PCUSTOM_ATYPES, 'note', '我的 App', '📱');
  o.items = _pcItems(a.items, 100, 200); return o;
}
function pcustomWidgets() { return _pcLoad(PCUSTOM_WKEY).map(_pcNormWidget).filter(Boolean); }
function pcustomApps() { return _pcLoad(PCUSTOM_AKEY).map(_pcNormApp).filter(Boolean); }
function pcustomLockId(kind, id) { return kind === 'w' ? 'pcustomw_' + id : 'pcustom_' + id; }
function pcustomFindLockable(appId) {
  var s = String(appId || '');
  if (s.indexOf('pcustomw_') === 0) {
    var w = pcustomWidgets().find(function (x) { return x.id === s.slice(9); });
    return w ? { kind:'w', item:w, lockId:s, label:w.name, aiLockable:w.aiLockable === true } : null;
  }
  if (s.indexOf('pcustom_') === 0) {
    var a = pcustomApps().find(function (x) { return x.id === s.slice(8); });
    return a ? { kind:'a', item:a, lockId:s, label:a.name, aiLockable:a.aiLockable === true } : null;
  }
  return null;
}
function _pcPurgeLock(lockId) {
  try {
    PStore.ls.keys('pent_applock_').forEach(function (k) {
      var c = PStore.ls.getJSON(k, null); if (!c || typeof c !== 'object') return;
      var changed = false;
      ['allow','allowUninstall','locked','lastToggle'].forEach(function (f) {
        if (c[f] && Object.prototype.hasOwnProperty.call(c[f], lockId)) { delete c[f][lockId]; changed = true; }
      });
      if (changed) PStore.ls.setJSON(k, c);
    });
  } catch (e) {}
}
function pcustomSetAiLockable(kind, id, on) {
  var list = kind === 'w' ? pcustomWidgets() : pcustomApps();
  var it = list.find(function (x) { return x.id === id; }); if (!it) return;
  it.aiLockable = !!on; it.updatedAt = Date.now();
  _pcSave(kind === 'w' ? PCUSTOM_WKEY : PCUSTOM_AKEY, list);
  var lockId = pcustomLockId(kind, id);
  if (on) {
    if (typeof window !== 'undefined' && typeof window.penhLockApp === 'function') window.penhLockApp(lockId, true, null);
  } else {
    _pcPurgeLock(lockId);
    if (typeof showToast === 'function') showToast(PI18n.t("a3989af576f42a") + it.name + PI18n.t("5d49424af977ef"));
  }
  prCustom(); if (typeof prenderDT === 'function') prenderDT();
}
// ── 模板库 ──
var PCUSTOM_TEMPLATES = [
  { tid:'w-water', kind:'w', name:'喝水计数', icon:'💧', type:'count', count:0, target:8, unit:'杯', desc:'点＋1记录今天喝了几杯' },
  { tid:'w-today3', kind:'w', name:'今日三件事', icon:'✅', type:'check', items:[{text:'最重要的事',done:false},{text:'散步十分钟',done:false},{text:'早点休息',done:false}], desc:'桌面直接勾选' },
  { tid:'w-quote', kind:'w', name:'每日一句', icon:'🌸', type:'quote', content:'慢慢来，也是一种前进。', useApi:true, apiPrompt:'生成一句简短温暖的中文鼓励，不要解释', desc:'本地一句或手动 AI 生成' },
  { tid:'w-read', kind:'w', name:'阅读进度', icon:'📖', type:'progress', count:20, target:100, unit:'页', desc:'进度条看得见' },
  { tid:'w-habit', kind:'w', name:'习惯打卡', icon:'🌱', type:'habit', items:[{text:'喝水',done:false},{text:'运动',done:false},{text:'阅读',done:false}], desc:'完成率自动算' },
  { tid:'w-countdown', kind:'w', name:'重要日子倒计时', icon:'⏳', type:'countdown', date:'', content:'重要日子', desc:'填日期后显示还剩几天' },
  { tid:'w-mood', kind:'w', name:'今日心情', icon:'🫧', type:'mood', content:'还没记录', desc:'桌面点一下记录心情' },
  { tid:'w-link', kind:'w', name:'常用链接', icon:'🔗', type:'link', content:'点开常用网站', url:'', desc:'只认 http/https' },
  { tid:'w-note', kind:'w', name:'桌面小纸条', icon:'📌', type:'text', content:'把提醒写在这里。', desc:'最简单的文字卡' },
  { tid:'a-idea', kind:'a', name:'灵感本', icon:'💡', type:'note', content:'把想到的点子先记下来。', desc:'记事本' },
  { tid:'a-shop', kind:'a', name:'购物清单', icon:'🛒', type:'list', items:[{text:'牛奶',done:false},{text:'鸡蛋',done:false}], desc:'清单勾选' },
  { tid:'a-diary', kind:'a', name:'每日日记', icon:'📔', type:'diary', content:'', desc:'打开就能写今天' },
  { tid:'a-habit', kind:'a', name:'习惯追踪', icon:'🌿', type:'habit', items:[{text:'早睡',done:false},{text:'运动',done:false},{text:'阅读',done:false}], desc:'习惯清单与完成率' },
  { tid:'a-counter', kind:'a', name:'收藏计数', icon:'⭐', type:'counter', count:0, unit:'个', desc:'数一数收藏了多少' },
  { tid:'a-links', kind:'a', name:'链接收藏', icon:'🧭', type:'link', content:'常用链接放这里', url:'', desc:'链接页' },
  { tid:'a-goal', kind:'a', name:'目标进度', icon:'🎯', type:'goal', count:0, target:30, unit:'天', desc:'目标进度条' },
  { tid:'a-ai', kind:'a', name:'AI 小纸条', icon:'✨', type:'ai', content:'本地先写一句，AI 生成失败也不丢。', useApi:true, apiPrompt:'生成一张简短温暖的中文小纸条', desc:'本地/API 双套' }
];
function pcustomUseTemplate(tid) {
  var t = PCUSTOM_TEMPLATES.find(function (x) { return x.tid === tid; }); if (!t) return;
  var raw = JSON.parse(JSON.stringify(t)); delete raw.tid; raw.id = _pcId(); raw.templateId = tid; raw.aiLockable = false; raw.updatedAt = Date.now();
  if (t.kind === 'w') { var ws = pcustomWidgets(); ws.push(_pcNormWidget(raw)); _pcSave(PCUSTOM_WKEY, ws.slice(0, 50)); }
  else { var as = pcustomApps(); as.push(_pcNormApp(raw)); _pcSave(PCUSTOM_AKEY, as.slice(0, 50)); }
  _pcView = t.kind === 'w' ? 'widgets' : 'apps'; _pcEdit = null; prCustom();
  if (typeof prenderDT === 'function') prenderDT();
  if (typeof showToast === 'function') showToast(PI18n.t("3819d5bc35d62e") + t.name + PI18n.t("62e4199f2f22f6"));
}
// ── 桌面小组件积木 ──
function _pcDaysLeft(date) {
  if (!date) return null;
  var d = new Date(date + 'T00:00:00'), now = new Date(); now.setHours(0,0,0,0);
  return Math.round((d - now) / 86400000);
}
function _pcProgress(it) {
  var pct = Math.max(0, Math.min(100, Math.round(it.count / Math.max(1, it.target) * 100)));
  return '<div style="height:10px;border-radius:99px;background:rgba(0,0,0,.12);overflow:hidden;margin:8px 0"><div style="height:100%;width:' + pct + '%;background:var(--accent,#e05a7a);border-radius:99px"></div></div>'
    + '<div style="font-size:13px">' + it.count + ' / ' + it.target + _pcEsc(it.unit) + ' · ' + pct + '%</div>';
}
function pcustomBlockHTML() {
  var ws = pcustomWidgets();
  if (!ws.length) return "<div class=\"pdt-w-custom\" onclick=\"popenApp('paCustom')\" style=\"margin:0 14px 6px;padding:14px;border-radius:16px;background:var(--cream-card);color:var(--ink);cursor:pointer\"><b><!--pi:3807854d0493b8-->🧩 自定义小组件<!--/pi--></b><div style=\"font-size:12px;color:var(--ink-soft);margin-top:4px\"><!--pi:c9b7dad1007603-->点这里进工坊：新建小组件 / 新建 App / 选模板 / AI 锁设置<!--/pi--></div></div>";
  return '<div class="pdt-w-custom" style="margin:0 14px 6px;display:grid;gap:8px">' + ws.slice(0, 4).map(function (w) {
    var locked = typeof window !== 'undefined' && typeof window.penhIsLocked === 'function' && window.penhIsLocked(pcustomLockId('w', w.id));
    if (locked) return '<div style="padding:14px;border-radius:16px;background:var(--cream-card);color:var(--ink)"><b>🔐 ' + _pcEsc(w.icon) + ' ' + _pcEsc(w.name) + "</b><div style=\"font-size:12px;color:var(--ink-soft);margin-top:4px\"><!--pi:be0ef799d0a7d1-->被 AI 锁住了，去聊天求解锁，或进工坊「AI 锁设置」关掉<!--/pi--></div><button class=\"pent-btn\" style=\"margin-top:8px\" onclick=\"popenApp('paCustom')\"><!--pi:fde00237f393d0-->进工坊锁设置<!--/pi--></button></div>";
    var body = '';
    if (w.type === 'count') body = '<div style="font-size:26px;font-weight:800">' + w.count + '<span style="font-size:13px"> ' + _pcEsc(w.unit) + '</span></div><button class="pent-btn" onclick="event.stopPropagation();pcustomCount(\'w\',\'' + w.id + '\',1)">＋1</button> <button class="pent-btn" onclick="event.stopPropagation();pcustomCount(\'w\',\'' + w.id + '\',-1)">−1</button>';
    else if (w.type === 'progress') body = _pcProgress(w) + '<button class="pent-btn" onclick="event.stopPropagation();pcustomCount(\'w\',\'' + w.id + '\',1)">＋1</button> <button class="pent-btn" onclick="event.stopPropagation();pcustomCount(\'w\',\'' + w.id + '\',-1)">−1</button>';
    else if (w.type === 'check' || w.type === 'habit') {
      var done = w.items.filter(function (i) { return i.done; }).length;
      body = (w.type === 'habit' ? "<div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:c0b3fbff51ccc4-->完成<!--/pi--> " + done + '/' + w.items.length + '</div>' : '')
        + w.items.slice(0, 5).map(function (i, n) {
          return '<label style="display:block;font-size:13px;padding:2px 0"><input type="checkbox" ' + (i.done ? 'checked' : '') + ' onchange="pcustomCheck(\'w\',\'' + w.id + '\',' + n + ',this.checked)"> ' + _pcEsc(i.text) + '</label>'; }).join('')
        || "<div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:bc1e08d7abd45d-->空清单，去工坊加<!--/pi--></div>";
    }
    else if (w.type === 'countdown') { var dl = _pcDaysLeft(w.date); body = '<div style="font-size:24px;font-weight:800">' + (dl === null ? PI18n.t("7965c9433e243e") : dl > 0 ? PI18n.t("8ce9a76b193dea") + dl + PI18n.t("4ce3054e7c4d02") : dl === 0 ? PI18n.t("95ca02b17a7ce7") : PI18n.t("f9751fcf42d949") + (-dl) + PI18n.t("4ce3054e7c4d02")) + '</div><div style="font-size:12px;color:var(--ink-soft)">' + _pcEsc(w.content || w.date) + '</div>'; }
    else if (w.type === 'mood') body = '<div style="font-size:14px;margin:6px 0">' + _pcEsc(w.content || '还没记录') + '</div>' + ['😀 开心','😐 平静','😢 低落','😴 疲惫'].map(function (m) {
      return '<button class="pent-btn" style="margin:2px" onclick="event.stopPropagation();pcustomMood(\'' + w.id + '\',\'' + m + '\')">' + m + '</button>'; }).join('');
    else if (w.type === 'link') body = '<div style="font-size:14px;line-height:1.6">' + _pcEsc(w.content || '常用链接') + '</div>' + (w.url ? '<button class="pent-btn" style="margin-top:8px" onclick="event.stopPropagation();window.open(' + JSON.stringify(w.url).replace(/"/g, '&quot;') + ')">打开链接</button>' : "<div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:d747b596f71d87-->去工坊填 https:// 链接<!--/pi--></div>");
    else body = '<div style="font-size:14px;line-height:1.6;white-space:pre-wrap">' + _pcEsc(w.useApi && w.lastApi ? w.lastApi : (w.content || '（空）')) + '</div>';
    return '<div onclick="popenApp(\'paCustom\')" style="padding:12px;border-radius:16px;background:var(--cream-card);color:var(--ink);cursor:pointer"><b>' + _pcEsc(w.icon) + ' ' + _pcEsc(w.name) + '</b>' + body + '</div>';
  }).join('') + '</div>';
}
function _pcRerenderDT(){var pg=document.getElementById('pdtpages'),sl=pg?pg.scrollLeft:0;if(typeof prenderDT==='function')prenderDT();var pg2=document.getElementById('pdtpages');if(pg2)pg2.scrollLeft=sl}
function pcustomCount(kind, id, d) {
  if (typeof kind === 'string' && typeof id === 'number') { d = id; id = kind; kind = 'w'; }
  var list = kind === 'w' ? pcustomWidgets() : pcustomApps();
  var it = list.find(function (x) { return x.id === id; }); if (!it) return;
  it.count = Math.max(0, it.count + d); it.updatedAt = Date.now();
  _pcSave(kind === 'w' ? PCUSTOM_WKEY : PCUSTOM_AKEY, list);
  if (kind === 'w') _pcRerenderDT(); else prCustomApp(id);
}
function pcustomMood(id, mood) {
  var ws = pcustomWidgets(), w = ws.find(function (x) { return x.id === id; }); if (!w) return;
  w.content = mood + ' · ' + new Date().toLocaleDateString(); w.updatedAt = Date.now(); _pcSave(PCUSTOM_WKEY, ws); _pcRerenderDT();
}
function pcustomCheck(kind, id, idx, done) {
  var list = kind === 'w' ? pcustomWidgets() : pcustomApps();
  var it = list.find(function (x) { return x.id === id; }); if (!it || !it.items[idx]) return;
  it.items[idx].done = !!done; it.updatedAt = Date.now();
  _pcSave(kind === 'w' ? PCUSTOM_WKEY : PCUSTOM_AKEY, list);
  if (kind === 'w') _pcRerenderDT();
}
// ── 自定义 App 桌面注册（不进商店、非系统应用）──
function pcustomSyncApps() {
  try {
    var removed = PStore.ls.getJSON('pent_removed', []);
    if (Array.isArray(removed)) {
      var clean = removed.filter(function (id) { return id !== 'paCustom' && String(id).indexOf('pcustom_') !== 0 && String(id).indexOf('pcustomw_') !== 0; });
      if (clean.length !== removed.length) PStore.ls.setJSON('pent_removed', clean);
    }
  } catch (e) {}
  if (typeof PAPPS === 'undefined') return;
  for (var i = PAPPS.length - 1; i >= 0; i--) if (String(PAPPS[i].id).indexOf('pcustom_') === 0) PAPPS.splice(i, 1);
  pcustomApps().forEach(function (a) {
    PAPPS.push({ id: 'pcustom_' + a.id, icon: _pcEsc(a.icon), label: a.name, custom: true });
  });
}
// ── AI 生成（手动触发，失败保留本地）──
async function _pcAiGen(item) {
  if (typeof pchatCompletion !== 'function') throw new Error('模型入口不可用');
  var prompt = item.apiPrompt || ('为「' + item.name + '」生成一段简短内容');
  var text = await pchatCompletion([
    { role: 'system', content: '你为手机小组件/App 生成简短中文内容，只输出内容本身，不要解释，不要 Markdown 标题。' },
    { role: 'user', content: prompt + (item.content ? '\n参考本地内容：' + item.content.slice(0, 500) : '') }
  ], { stream: false, maxTokens: 500 });
  return String(text || '').trim().slice(0, 5000);
}
async function pcustomAi(kind, id) {
  var list = kind === 'w' ? pcustomWidgets() : pcustomApps();
  var it = list.find(function (x) { return x.id === id; }); if (!it) return;
  if (!it.useApi) { if (typeof showToast === 'function') showToast(PI18n.t("94f7a3d3165af1")); return; }
  if (typeof showToast === 'function') showToast(PI18n.t("2f5077deb0c79d"));
  try {
    it.lastApi = await _pcAiGen(it); it.updatedAt = Date.now();
    _pcSave(kind === 'w' ? PCUSTOM_WKEY : PCUSTOM_AKEY, list);
    if (typeof showToast === 'function') showToast(PI18n.t("2f9fde9c2a7c59"));
  } catch (e) {
    if (typeof showToast === 'function') showToast(PI18n.t("b9f99f6534975e") + (e.message || e));
  }
  prCustom();
  if (typeof prenderDT === 'function') prenderDT();
}
// ── 导入导出：全部小组件/App + 锁设置，校验、去重、单项与整包 ──
function _pcChecksum(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }
function _pcLockSettings(ws, as) {
  var out = { widgets: {}, apps: {} };
  ws.forEach(function (w) { out.widgets[w.id] = { aiLockable: w.aiLockable === true }; });
  as.forEach(function (a) { out.apps[a.id] = { aiLockable: a.aiLockable === true }; });
  return out;
}
function _pcPack(ws, as) {
  var pack = { v: 2, kind: 'pent-custom', format: 'p-ent-phone 自定义工坊包 v2（JSON）',
    widgets: ws, apps: as, lockSettings: _pcLockSettings(ws, as), t: Date.now() };
  pack.checksum = _pcChecksum(JSON.stringify([pack.widgets, pack.apps, pack.lockSettings]));
  return pack;
}
function _pcDownload(pack, name) {
  var blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
  var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
}
function pcustomExport() { _pcDownload(_pcPack(pcustomWidgets(), pcustomApps()), 'p-ent-phone-自定义工坊.json'); }
function pcustomExportOne(kind, id) {
  var it = (kind === 'w' ? pcustomWidgets() : pcustomApps()).find(function (x) { return x.id === id; }); if (!it) return;
  _pcDownload(_pcPack(kind === 'w' ? [it] : [], kind === 'a' ? [it] : []),
    'p-ent-phone-自定义-' + it.name.replace(/[\\/:*?"<>|]/g, '_') + '.json');
}
function _pcSignature(kind, it) {
  return [kind, it.type, it.name, it.icon, it.content, it.url, it.date, it.count, it.target,
    it.items.map(function (i) { return i.text + ':' + (i.done ? 1 : 0); }).join('|')].join('\u0001');
}
function pcustomImportPack(pack) {
  if (!pack || typeof pack !== 'object' || Array.isArray(pack) || pack.kind !== 'pent-custom') throw new Error('不是自定义工坊包');
  if (!Array.isArray(pack.widgets) || !Array.isArray(pack.apps)) throw new Error('工坊包格式不对：widgets/apps 必须是数组');
  if (pack.widgets.length > 50 || pack.apps.length > 50) throw new Error('工坊包条目太多（每类最多 50）');
  var lockSettings = (pack.lockSettings && typeof pack.lockSettings === 'object') ? pack.lockSettings : { widgets:{}, apps:{} };
  var expect = pack.v >= 2
    ? _pcChecksum(JSON.stringify([pack.widgets, pack.apps, lockSettings]))
    : _pcChecksum(JSON.stringify([pack.widgets, pack.apps]));
  if (pack.checksum !== expect) throw new Error('校验和不对，文件可能损坏或被改过');
  var ws = pcustomWidgets(), as = pcustomApps(), added = 0, skipped = 0, invalid = 0;
  function merge(kind, rawList, list, norm, lockMap) {
    var ids = {}, sigs = {};
    list.forEach(function (x) { ids[x.id] = true; sigs[_pcSignature(kind, x)] = true; });
    rawList.forEach(function (raw) {
      var it = norm(raw);
      if (!it || !raw || typeof raw !== 'object') { invalid++; return; }
      var ls = lockMap && lockMap[it.id];
      if (ls && typeof ls === 'object' && typeof ls.aiLockable === 'boolean') it.aiLockable = ls.aiLockable;
      var sig = _pcSignature(kind, it);
      if (ids[it.id] || sigs[sig] || list.length >= 50) { skipped++; return; }
      list.push(it); ids[it.id] = true; sigs[sig] = true; added++;
    });
  }
  merge('w', pack.widgets, ws, _pcNormWidget, lockSettings.widgets);
  merge('a', pack.apps, as, _pcNormApp, lockSettings.apps);
  _pcSave(PCUSTOM_WKEY, ws.slice(0, 50)); _pcSave(PCUSTOM_AKEY, as.slice(0, 50));
  return { added: added, skipped: skipped, invalid: invalid };
}
function pcustomImportFile(input) {
  var f = input && input.files && input.files[0]; if (!f) return;
  if (f.size > 2 * 1024 * 1024) { if (typeof showToast === 'function') showToast(PI18n.t("93bbc7d1eddc79")); input.value=''; return; }
  f.text().then(function (txt) {
    var r = pcustomImportPack(JSON.parse(txt));
    if (typeof showToast === 'function') showToast(PI18n.t("3843cad22710d6") + r.added + PI18n.t("22015e92570576") + r.skipped + PI18n.t("7aaf96ad52e049") + (r.invalid ? PI18n.t("caa9affd03e83f") + r.invalid + PI18n.t("7aaf96ad52e049") : ''));
    prCustom(); if (typeof prenderDT === 'function') prenderDT();
  }).catch(function (e) { if (typeof showToast === 'function') showToast(PI18n.t("1c2f2f34767084") + (e.message || e)); });
  input.value = '';
}
// ── 工坊 UI ──
var _pcEdit = null; // {kind,id}
var _pcView = 'home'; // home|widgets|apps|templates|locks|transfer
function pcustomGo(view) { _pcView = view; _pcEdit = null; prCustom(); }
function pcustomNew(kind) { _pcEdit = { kind: kind, id: null }; _pcView = kind === 'w' ? 'widgets' : 'apps'; prCustom(); }
function prCustom() {
  var el = document.getElementById('pvueCustomHost') || document.getElementById('paCustomB');
  if (!el) return;
  var ws = pcustomWidgets(), as = pcustomApps();
  var inp = 'width:100%;padding:10px;border-radius:12px;border:1px solid var(--line);background:var(--cream-card);color:var(--ink);box-sizing:border-box';
  function card(html) { return '<div style="background:var(--cream-card);border-radius:16px;padding:14px;margin-bottom:12px;color:var(--ink)">' + html + '</div>'; }
  function typeName(kind, type) { return (kind === 'w' ? PCUSTOM_WTYPES : PCUSTOM_ATYPES)[type] || type; }
  function editForm(kind, it) {
    var isW = kind === 'w', types = isW ? PCUSTOM_WTYPES : PCUSTOM_ATYPES;
    return card('<b>' + (it ? PI18n.t("051836569928a9") : PI18n.t("50ef2f4cf6a469")) + (isW ? PI18n.t("e8898c88f02631") : PI18n.t("6810e3ef1b6882")) + '</b>'
      + "<div style=\"font-size:12px;color:var(--ink-soft);margin-top:4px\"><!--pi:4af8dfec04799c-->入口在桌面「自定义工坊」；<!--/pi-->" + (isW ? PI18n.t("d9ac8016d4c045") : PI18n.t("487419fd072ce9")) + '。</div>'
      + '<div style="display:flex;gap:8px;margin-top:10px"><input id="pcIcon" value="' + _pcEsc(it ? it.icon : (isW ? '🧩' : '📱')) + '" style="' + inp + ';width:64px;text-align:center">'
      + '<input id="pcName" value="' + _pcEsc(it ? it.name : '') + "\" placeholder=\"名字\" data-pi-placeholder=\"6773310492a96f\" style=\"" + inp + '"></div>'
      + '<select id="pcType" style="' + inp + ';margin-top:8px">' + Object.keys(types).map(function (t) {
          return '<option value="' + t + '"' + (it && it.type === t ? ' selected' : '') + '>' + types[t] + '</option>'; }).join('') + '</select>'
      + "<textarea id=\"pcContent\" rows=\"3\" placeholder=\"本地内容（文字/记事/日记；清单/习惯每行一条；倒计时填提醒文字）\" data-pi-placeholder=\"6cb212bc46d1a6\" style=\"" + inp + ';margin-top:8px">' + _pcEsc(it ? ((it.type === 'check' || it.type === 'list' || it.type === 'habit') ? it.items.map(function (i) { return i.text; }).join('\n') : it.content) : '') + '</textarea>'
      + '<div style="display:flex;gap:8px;margin-top:8px"><input id="pcTarget" type="number" min="1" value="' + (it ? it.target : 10) + "\" placeholder=\"目标数\" data-pi-placeholder=\"0584597d86a353\" style=\"" + inp + '">'
      + '<input id="pcUnit" value="' + _pcEsc(it ? it.unit : '') + "\" placeholder=\"单位（如杯/页/天）\" data-pi-placeholder=\"9c4df51b50f0d8\" style=\"" + inp + '">'
      + '<input id="pcDate" type="date" value="' + _pcEsc(it ? it.date : '') + '" style="' + inp + '"></div>'
      + '<input id="pcUrl" value="' + _pcEsc(it ? it.url : '') + "\" placeholder=\"链接型填 https://…（可空，只认 http/https）\" data-pi-placeholder=\"4afbf7f2ad3234\" style=\"" + inp + ';margin-top:8px">'
      + '<label style="display:flex;gap:8px;align-items:center;margin-top:10px;font-size:14px"><input type="checkbox" id="pcUseApi" ' + (it && it.useApi ? 'checked' : '') + "> <!--pi:a5252f05b24129-->AI 生成（本地/API 双套：关=纯本地免费；开=手动点生成才烧 API，失败保留本地）<!--/pi--></label>"
      + '<input id="pcPrompt" value="' + _pcEsc(it ? it.apiPrompt : '') + "\" placeholder=\"AI 生成要求，如：每天一句鼓励的话\" data-pi-placeholder=\"66dc84aa115025\" style=\"" + inp + ';margin-top:8px">'
      + '<label style="display:flex;gap:8px;align-items:center;margin-top:10px;font-size:14px"><input type="checkbox" id="pcAiLockable" ' + (it && it.aiLockable ? 'checked' : '') + "> <!--pi:a1129a4692b06a-->允许 AI 锁这个<!--/pi-->" + (isW ? PI18n.t("e8898c88f02631") : ' App') + "<!--pi:22478ea48f8204-->（默认关；也可在「AI 锁设置」专页改）<!--/pi--></label>"
      + '<div style="display:flex;gap:8px;margin-top:12px"><button class="pent-btn" style="flex:1" onclick="pcustomSave(\'' + kind + '\')">保存</button>'
      + "<button class=\"pent-btn\" style=\"flex:1\" onclick=\"_pcEdit=null;prCustom()\"><!--pi:2cd0f3be8738a8-->取消<!--/pi--></button></div>");
  }
  function row(kind, it) {
    var lockId = pcustomLockId(kind, it.id);
    var locked = typeof window !== 'undefined' && typeof window.penhIsLocked === 'function' && window.penhIsLocked(lockId);
    return card('<div style="display:flex;align-items:center;gap:10px"><span style="font-size:26px">' + _pcEsc(it.icon) + '</span>'
      + '<div style="flex:1;min-width:0"><b>' + _pcEsc(it.name) + '</b><div style="font-size:12px;color:var(--ink-soft)">'
      + _pcEsc(typeName(kind, it.type)) + (it.useApi ? PI18n.t("bcbacfa3f7b48b") : PI18n.t("ff1712ba65fd51"))
      + (it.aiLockable ? PI18n.t("cc6105285bd90c") : PI18n.t("6fd3203f98c269")) + (locked ? PI18n.t("4c8c81e9681991") : '') + '</div></div></div>'
      + (it.desc ? '<div style="font-size:12px;color:var(--ink-soft);margin-top:6px">' + _pcEsc(it.desc) + '</div>' : '')
      + (it.lastApi ? '<div style="font-size:13px;margin-top:8px;white-space:pre-wrap">' + _pcEsc(it.lastApi.slice(0, 300)) + '</div>' : '')
      + '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">'
      + (kind === 'a' ? '<button class="pent-btn" onclick="popenApp(\'pcustom_' + it.id + '\')">打开</button>' : '')
      + '<button class="pent-btn" onclick="_pcEdit={kind:\'' + kind + '\',id:\'' + it.id + '\'};prCustom()">编辑</button>'
      + '<button class="pent-btn" onclick="pcustomExportOne(\'' + kind + '\',\'' + it.id + '\')">导出这个</button>'
      + (it.useApi ? '<button class="pent-btn" onclick="pcustomAi(\'' + kind + '\',\'' + it.id + '\')">✨ AI 生成</button>' : '')
      + '<button class="pent-btn" onclick="pcustomDel(\'' + kind + '\',\'' + it.id + '\')">删除</button></div>');
  }
  function lockRow(kind, it) {
    var lockId = pcustomLockId(kind, it.id);
    var locked = typeof window !== 'undefined' && typeof window.penhIsLocked === 'function' && window.penhIsLocked(lockId);
    return card('<label style="display:flex;gap:10px;align-items:center;cursor:pointer">'
      + '<input type="checkbox" ' + (it.aiLockable ? 'checked' : '') + ' onchange="pcustomSetAiLockable(\'' + kind + '\',\'' + it.id + '\',this.checked)" style="width:22px;height:22px">'
      + '<span style="font-size:24px">' + _pcEsc(it.icon) + '</span><span style="flex:1"><b>' + _pcEsc(it.name) + '</b>'
      + '<div style="font-size:12px;color:var(--ink-soft)">' + (kind === 'w' ? PI18n.t("e8898c88f02631") : PI18n.t("6810e3ef1b6882")) + ' · ' + _pcEsc(typeName(kind, it.type))
      + (locked ? PI18n.t("e2b6734b8cc48f") : it.aiLockable ? PI18n.t("82d7ab125cbb70") : PI18n.t("4c780af8206bca")) + '</div></span></label>'
      + (locked ? '<button class="pent-btn" style="margin-top:8px" onclick="penhLockForceUnlock(\'' + lockId + '\');setTimeout(prCustom,80)">🔓 强制解锁</button>' : ''));
  }
  var tabs = [['home','工坊首页'],['widgets','小组件'],['apps','自定义 App'],['templates','模板库'],['locks','🔐 AI 锁设置'],['transfer','导入导出']];
  var h = '<div style="padding:14px 16px 32px;color:var(--ink)">'
    + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">' + tabs.map(function (t) {
        return '<button class="pent-btn" style="' + (_pcView === t[0] ? 'font-weight:800;outline:2px solid var(--accent,#e05a7a)' : '') + '" onclick="pcustomGo(\'' + t[0] + '\')">' + PI18n.s(t[1]) + '</button>'; }).join('') + '</div>';
  if (_pcEdit) {
    var list = _pcEdit.kind === 'w' ? ws : as;
    h += editForm(_pcEdit.kind, _pcEdit.id ? list.find(function (x) { return x.id === _pcEdit.id; }) : null);
  } else if (_pcView === 'home') {
    h += card("<div style=\"font-size:20px;font-weight:800\"><!--pi:f241c40c867ab4-->🧩 自定义工坊<!--/pi--></div>"
      + "<div style=\"font-size:13px;color:var(--ink-soft);line-height:1.7;margin-top:6px\"><!--pi:5fb0378dcde07b-->入口就是桌面「自定义工坊」。先选下面四个大入口：做小组件、做 App、用模板，或设定 AI 能不能锁。导入导出在最下方，不会挡住新建。<!--/pi--></div>"
      + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px">'
      + "<button class=\"pent-btn\" style=\"padding:18px 8px;font-size:16px\" onclick=\"pcustomNew('w')\"><!--pi:66b7f58b6b5af2-->＋ 新建小组件<!--/pi--><br><span style=\"font-size:12px\"><!--pi:485581957f022d-->放桌面第二页<!--/pi--></span></button>"
      + "<button class=\"pent-btn\" style=\"padding:18px 8px;font-size:16px\" onclick=\"pcustomNew('a')\"><!--pi:8de2513a4b3d7e-->＋ 新建 App<!--/pi--><br><span style=\"font-size:12px\"><!--pi:189bd9ced5c5f4-->出现在桌面图标<!--/pi--></span></button>"
      + "<button class=\"pent-btn\" style=\"padding:18px 8px;font-size:16px\" onclick=\"pcustomGo('templates')\"><!--pi:746348dcef0da3-->🎨 模板库<!--/pi--><br><span style=\"font-size:12px\">" + PCUSTOM_TEMPLATES.length + " <!--pi:8d6bb7c4fa3c9b-->个现成模板<!--/pi--></span></button>"
      + "<button class=\"pent-btn\" style=\"padding:18px 8px;font-size:16px\" onclick=\"pcustomGo('locks')\"><!--pi:3e4587482f7917-->🔐 AI 锁设置<!--/pi--><br><span style=\"font-size:12px\"><!--pi:fa38016a24574c-->逐个设定能不能锁<!--/pi--></span></button></div>"
      + "<div style=\"font-size:12px;color:var(--ink-soft);line-height:1.7;margin-top:12px\"><!--pi:6226de6d3ca236-->已有小组件<!--/pi--> " + ws.length + PI18n.t("d86d310cdd0731") + as.length + " <!--pi:e506c7124ac3d9-->个。自定义项默认不进应用商店、不是系统应用；本地内容永远可用，AI 生成手动点才烧 API，不运行自定义代码。<!--/pi--></div>");
    h += card("<b><!--pi:a173733f1faa78-->导入 / 导出<!--/pi--></b><div style=\"font-size:12px;color:var(--ink-soft);margin:6px 0\"><!--pi:e23dea496c84b6-->整包 JSON 含全部小组件、App、内容与锁设置，带校验和；导入自动去重。<!--/pi--></div>"
      + "<div style=\"display:flex;gap:8px;flex-wrap:wrap\"><button class=\"pent-btn\" onclick=\"pcustomExport()\"><!--pi:f01ede72977a5a-->📤 导出全部<!--/pi--></button>"
      + "<label class=\"pent-btn\" style=\"cursor:pointer\"><!--pi:5d3a92a584f1e1-->📥 导入工坊包<!--/pi--><input type=\"file\" accept=\".json,application/json\" style=\"display:none\" onchange=\"pcustomImportFile(this)\"></label>"
      + "<button class=\"pent-btn\" onclick=\"pcustomGo('transfer')\"><!--pi:5359563ca4d99e-->格式说明<!--/pi--></button></div>");
  } else if (_pcView === 'widgets') {
    h += "<button class=\"pent-btn\" style=\"width:100%;padding:14px;margin-bottom:12px\" onclick=\"pcustomNew('w')\"><!--pi:66b7f58b6b5af2-->＋ 新建小组件<!--/pi--></button>"
      + "<h3><!--pi:5f25142e43689d-->桌面小组件（<!--/pi-->" + ws.length + '）</h3>' + (ws.map(function (w) { return row('w', w); }).join('') || card('还没有小组件。点上面新建，或去模板库一键做一个。'));
  } else if (_pcView === 'apps') {
    h += "<button class=\"pent-btn\" style=\"width:100%;padding:14px;margin-bottom:12px\" onclick=\"pcustomNew('a')\"><!--pi:3cc074fc707524-->＋ 新建自定义 App<!--/pi--></button>"
      + "<h3><!--pi:c2b352f5c6ade5-->自定义 App（<!--/pi-->" + as.length + '）</h3>' + (as.map(function (a) { return row('a', a); }).join('') || card('还没有自定义 App。点上面新建，或去模板库一键做一个。'));
  } else if (_pcView === 'templates') {
    h += "<h3><!--pi:054f535616d76c-->模板库（一键新建，可再编辑）<!--/pi--></h3>"
      + "<h4><!--pi:be3b8c3bda9f58-->小组件模板<!--/pi--></h4>" + PCUSTOM_TEMPLATES.filter(function (t) { return t.kind === 'w'; }).map(function (t) {
          return card('<b>' + _pcEsc(t.icon) + ' ' + _pcEsc(t.name) + '</b> <span style="font-size:12px;color:var(--ink-soft)">' + _pcEsc(PCUSTOM_WTYPES[t.type]) + '</span><div style="font-size:12px;color:var(--ink-soft);margin:6px 0">' + _pcEsc(t.desc) + '</div><button class="pent-btn" onclick="pcustomUseTemplate(\'' + t.tid + '\')">用这个模板</button>'); }).join('')
      + "<h4><!--pi:387d4348170398-->自定义 App 模板<!--/pi--></h4>" + PCUSTOM_TEMPLATES.filter(function (t) { return t.kind === 'a'; }).map(function (t) {
          return card('<b>' + _pcEsc(t.icon) + ' ' + _pcEsc(t.name) + '</b> <span style="font-size:12px;color:var(--ink-soft)">' + _pcEsc(PCUSTOM_ATYPES[t.type]) + '</span><div style="font-size:12px;color:var(--ink-soft);margin:6px 0">' + _pcEsc(t.desc) + '</div><button class="pent-btn" onclick="pcustomUseTemplate(\'' + t.tid + '\')">用这个模板</button>'); }).join('');
  } else if (_pcView === 'locks') {
    var cfg = (typeof window !== 'undefined' && window._penhLock && typeof window._penhLock.cfg === 'function') ? window._penhLock.cfg() : null;
    h += card("<div style=\"font-size:18px;font-weight:800\"><!--pi:b1f61f34043fb6-->🔐 自定义 AI 锁设置<!--/pi--></div>"
      + "<div style=\"font-size:13px;color:var(--ink-soft);line-height:1.7;margin-top:6px\"><!--pi:f5261c1f9141ae-->这里专门管自定义小组件和自定义 App。它们默认<!--/pi--><b><!--pi:933c46347861b6-->不进应用商店、不是系统应用<!--/pi--></b><!--pi:719ba64f7a87a7-->，也不会出现在商店卸载列表。逐个打开开关，才允许 AI 锁；默认关。关掉会立刻释放它现有的锁。<!--/pi-->"
      + (cfg ? "<br><!--pi:3d2461a935e782-->当前话题 AI 锁总权限：<!--/pi--><b>" + (cfg.aiEnabled ? PI18n.t("05b5fed6fb0a36") : PI18n.t("d777c67f6982fc")) + "</b><!--pi:746a8935704dc9-->。总权限没开时，下面勾了也不会真锁。<!--/pi-->" : '') + '</div>'
      + (cfg ? '<label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" ' + (cfg.aiEnabled ? 'checked' : '') + ' onchange="penhLockEnable(this.checked,this);setTimeout(prCustom,80)" style="width:22px;height:22px"> 给 AI 锁应用总权限（当前话题）</label>' : ''));
    h += "<h3><!--pi:cc2eefcbc5022b-->自定义 App（逐个设定）<!--/pi--></h3>" + (as.map(function (a) { return lockRow('a', a); }).join('') || card('还没有自定义 App，先新建或用模板。'));
    h += "<h3><!--pi:eb2c32ca0114db-->小组件（逐个设定）<!--/pi--></h3>" + (ws.map(function (w) { return lockRow('w', w); }).join('') || card('还没有小组件，先新建或用模板。'));
  } else if (_pcView === 'transfer') {
    h += card("<b><!--pi:6165af59255bd6-->导入 / 导出格式<!--/pi--></b><div style=\"font-size:13px;color:var(--ink-soft);line-height:1.8;margin-top:6px\">"
      + "<!--pi:4385c516507774-->文件是 JSON 工坊包：<!--/pi--><code>kind: \"pent-custom\"</code>、<code>v: 2</code><!--pi:d5bad8708c1cd4-->，含<!--/pi--> <code>widgets</code><!--pi:bc266cffee2dc2-->（全部小组件）、<!--/pi--><code>apps</code><!--pi:28307e0e103a8b-->（全部自定义 App）、<!--/pi--><code>lockSettings</code><!--pi:0deb7d428fd087-->（每个的 AI 可锁设置）和<!--/pi--> <code>checksum</code> <!--pi:665a082a602ddc-->校验和。<!--/pi--><br>"
      + "<!--pi:365b7050a28b74-->每个小组件/App 卡片上也能「导出这个」单项包，格式相同。<!--/pi--><br>"
      + "<!--pi:ed47aac99d46dd-->导入时会校验格式、条数、校验和，清洗类型与链接；同 id 或同内容自动去重跳过，并报告导入/跳过/无效数量。旧版 v1 工坊包也能导入。工坊包不含 API Key。<!--/pi--></div>"
      + "<div style=\"display:flex;gap:8px;flex-wrap:wrap;margin-top:10px\"><button class=\"pent-btn\" onclick=\"pcustomExport()\"><!--pi:f01ede72977a5a-->📤 导出全部<!--/pi--></button>"
      + "<label class=\"pent-btn\" style=\"cursor:pointer\"><!--pi:5d3a92a584f1e1-->📥 导入工坊包<!--/pi--><input type=\"file\" accept=\".json,application/json\" style=\"display:none\" onchange=\"pcustomImportFile(this)\"></label></div>");
  }
  el.innerHTML = h + '</div>';
}
function pcustomSave(kind) {
  var g = function (id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; };
  var type = g('pcType'), content = g('pcContent');
  var isList = type === 'check' || type === 'list' || type === 'habit';
  var base = { id: (_pcEdit && _pcEdit.id) || _pcId(), name: g('pcName') || '未命名',
    icon: g('pcIcon') || '🧩', type: type,
    content: isList ? '' : content,
    items: isList ? content.split('\n').map(function (t) { return { text: t.trim(), done: false }; }).filter(function (i) { return i.text; }) : [],
    target: parseInt(g('pcTarget'), 10) || 10, unit: g('pcUnit'), date: g('pcDate'), url: g('pcUrl'),
    useApi: !!(document.getElementById('pcUseApi') || {}).checked,
    aiLockable: !!(document.getElementById('pcAiLockable') || {}).checked,
    apiPrompt: g('pcPrompt'), updatedAt: Date.now() };
  var list = kind === 'w' ? pcustomWidgets() : pcustomApps();
  var old = list.find(function (x) { return x.id === base.id; });
  if (old) { base.lastApi = old.lastApi; base.count = old.count; base.desc = old.desc; base.templateId = old.templateId; }
  list = list.filter(function (x) { return x.id !== base.id; });
  list.push(kind === 'w' ? _pcNormWidget(base) : _pcNormApp(base));
  _pcSave(kind === 'w' ? PCUSTOM_WKEY : PCUSTOM_AKEY, list.slice(0, 50));
  var lockId = pcustomLockId(kind, base.id);
  if (base.aiLockable) { if (typeof window !== 'undefined' && typeof window.penhLockApp === 'function') window.penhLockApp(lockId, true, null); }
  else _pcPurgeLock(lockId);
  _pcEdit = null; _pcView = kind === 'w' ? 'widgets' : 'apps'; prCustom();
  if (typeof prenderDT === 'function') prenderDT();
  if (typeof showToast === 'function') showToast(PI18n.t("30b64241c71085"));
}
function pcustomDel(kind, id) {
  if (typeof confirm === 'function' && !confirm(PI18n.t("65b5c78b9af3e5") + (kind === 'w' ? PI18n.t("e8898c88f02631") : ' App') + '？')) return;
  var list = (kind === 'w' ? pcustomWidgets() : pcustomApps()).filter(function (x) { return x.id !== id; });
  _pcSave(kind === 'w' ? PCUSTOM_WKEY : PCUSTOM_AKEY, list);
  _pcPurgeLock(pcustomLockId(kind, id));
  prCustom(); if (typeof prenderDT === 'function') prenderDT();
}
function pcustomSaveDiary(id) {
  var e = document.getElementById('pcDiaryText'); if (!e) return;
  var as = pcustomApps(), a = as.find(function (x) { return x.id === id; }); if (!a) return;
  a.content = e.value.slice(0, 5000); a.updatedAt = Date.now(); _pcSave(PCUSTOM_AKEY, as);
  if (typeof showToast === 'function') showToast(PI18n.t("beb432ef21e9c9"));
}
// ── 自定义 App 打开页 ──
function prCustomApp(id) {
  var el = document.getElementById('pvueCustomHost') || document.getElementById('paCustomB');
  if (!el) return;
  var a = pcustomApps().find(function (x) { return x.id === id; });
  if (!a) { prCustom(); return; }
  var body = '';
  if (a.type === 'list' || a.type === 'habit') {
    var done = a.items.filter(function (i) { return i.done; }).length;
    body = (a.type === 'habit' ? "<div style=\"font-size:13px;color:var(--ink-soft)\"><!--pi:c0b3fbff51ccc4-->完成<!--/pi--> " + done + '/' + a.items.length + '</div>' : '')
      + a.items.map(function (i, n) {
        return '<label style="display:block;padding:8px 0;font-size:15px"><input type="checkbox" ' + (i.done ? 'checked' : '') + ' onchange="pcustomCheck(\'a\',\'' + a.id + '\',' + n + ',this.checked);setTimeout(function(){prCustomApp(\'' + a.id + '\')},50)"> ' + _pcEsc(i.text) + '</label>'; }).join('') || '空清单';
  }
  else if (a.type === 'link') body = '<div style="white-space:pre-wrap;line-height:1.7">' + _pcEsc(a.content) + '</div>'
    + (a.url ? '<button class="pent-btn" style="margin-top:12px" onclick="window.open(' + JSON.stringify(a.url).replace(/"/g, '&quot;') + ')">打开链接</button>' : '');
  else if (a.type === 'diary') body = '<div style="font-size:12px;color:var(--ink-soft);margin-bottom:8px">' + new Date().toLocaleDateString() + '</div>'
    + "<textarea id=\"pcDiaryText\" rows=\"8\" style=\"width:100%;padding:10px;border-radius:12px;border:1px solid var(--line);background:var(--cream-card);color:var(--ink);box-sizing:border-box\" placeholder=\"写今天…\" data-pi-placeholder=\"cbc497e97c1c4c\">" + _pcEsc(a.content) + '</textarea>'
    + '<button class="pent-btn" style="margin-top:10px" onclick="pcustomSaveDiary(\'' + a.id + '\')">保存日记</button>';
  else if (a.type === 'counter') body = '<div style="font-size:42px;font-weight:800;text-align:center">' + a.count + '<span style="font-size:15px"> ' + _pcEsc(a.unit) + '</span></div>'
    + '<div style="text-align:center;margin-top:10px"><button class="pent-btn" onclick="pcustomCount(\'a\',\'' + a.id + '\',1)">＋1</button> <button class="pent-btn" onclick="pcustomCount(\'a\',\'' + a.id + '\',-1)">−1</button></div>';
  else if (a.type === 'goal') body = _pcProgress(a)
    + '<button class="pent-btn" onclick="pcustomCount(\'a\',\'' + a.id + '\',1)">＋1</button> <button class="pent-btn" onclick="pcustomCount(\'a\',\'' + a.id + '\',-1)">−1</button>';
  else body = '<div style="white-space:pre-wrap;line-height:1.8;font-size:15px">' + _pcEsc(a.useApi && a.lastApi ? a.lastApi : (a.content || '（空，去工坊编辑）')) + '</div>';
  el.innerHTML = '<div style="padding:14px 16px 32px;color:var(--ink)">'
    + '<div style="font-size:22px;font-weight:800">' + _pcEsc(a.icon) + ' ' + _pcEsc(a.name) + '</div>'
    + "<div style=\"font-size:12px;color:var(--ink-soft);margin-top:4px\"><!--pi:3fee5e84b75a65-->自定义 App · 不进商店 ·<!--/pi--> " + (a.aiLockable ? PI18n.t("71990b9dd36b99") : PI18n.t("2e37aa525504c7")) + '</div>'
    + '<div style="background:var(--cream-card);border-radius:16px;padding:16px;margin-top:12px">' + body + '</div>'
    + '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">'
    + (a.useApi ? '<button class="pent-btn" onclick="pcustomAi(\'a\',\'' + a.id + '\').then(function(){prCustomApp(\'' + a.id + '\')})">✨ AI 生成</button>' : '')
    + '<button class="pent-btn" onclick="pcustomExportOne(\'a\',\'' + a.id + '\')">导出这个</button>'
    + "<button class=\"pent-btn\" onclick=\"pcustomGo('locks')\"><!--pi:76f4791d6f0b86-->🔐 锁设置<!--/pi--></button>"
    + "<button class=\"pent-btn\" onclick=\"pcustomGo('home')\"><!--pi:df28c6743bcbd2-->🧩 回工坊<!--/pi--></button></div></div>";
}
