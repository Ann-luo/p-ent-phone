// 日历 + 日期备注（整理版）：点日期选中，下方清爽面板添加/编辑/删除备注；
// 本月备注列表按日排序，可点选/编辑/删除。数据仍是 pent_cn {'Y-M-D': 文本}，
// 旧数据原样兼容。备注文本全部转义，不再用 prompt/confirm 乱序流程。
var _calY = null, _calM = null, _calSel = null, _calEditing = false;

function pcalNotes() {
  try {
    var a = PStore.ls.getJSON('pent_cn', {});
    return (a && typeof a === 'object' && !Array.isArray(a)) ? a : {};
  } catch (e) { return {}; }
}
// 合法日期键校验：格式 Y-M-D 且是真实存在的日期（2026-2-30 不算）
function pcalValidKey(key) {
  var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(key || ''));
  if (!m) return null;
  var y = +m[1], mo = +m[2], d = +m[3];
  if (y < 1970 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  var dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return y + '-' + mo + '-' + d;
}
function pcalSaveNotes(a) { try { PStore.ls.setJSON('pent_cn', a); } catch (e) {} }
function pcalKey(y, m, d) { return y + '-' + (m + 1) + '-' + d; }
function pcalEsc(t) {
  return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function pcalSelParts() {
  var p = String(_calSel || '').split('-');
  return { y: +p[0], m: (+p[1]) - 1, d: +p[2] };
}

function prCalLegacy(y, m) {
  var today = new Date();
  _calSel = pcalValidKey(_calSel) || pcalKey(today.getFullYear(), today.getMonth(), today.getDate());
  if (y === undefined) {
    // 重开日历保留上次看的月份（选中日在该月时尤其如此），不再跳回本月
    // 却留着别的月份的选中日面板；首次打开看选中日所在月。
    if (_calY == null || _calM == null || !isFinite(_calY) || !isFinite(_calM)) {
      var sp0 = pcalSelParts(); _calY = sp0.y; _calM = sp0.m;
    }
  } else if (isFinite(y) && isFinite(m)) {
    var nd = new Date(Math.min(2100, Math.max(1970, Math.floor(y))), Math.floor(m), 1);
    _calY = nd.getFullYear(); _calM = nd.getMonth();
  } else if (_calY == null) { _calY = today.getFullYear(); _calM = today.getMonth(); }
  var notes = pcalNotes();
  var fd = new Date(_calY, _calM, 1).getDay();
  var dim = new Date(_calY, _calM + 1, 0).getDate();

  var h = '<div style="display:flex;align-items:center;justify-content:space-between;padding:2px 4px 12px">' +
    '<button class="pent-btn" style="min-width:44px" onclick="prCal(' + _calY + ',' + (_calM - 1) + ')">◀</button>' +
    '<span style="font-size:18px;font-weight:700">' + _calY + '年' + (_calM + 1) + '月</span>' +
    '<button class="pent-btn" style="min-width:44px" onclick="prCal(' + _calY + ',' + (_calM + 1) + ')">▶</button></div>';

  h += '<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center;' +
    'font-size:12px;color:var(--ink-soft);padding-bottom:6px">' +
    ['日', '一', '二', '三', '四', '五', '六'].map(function (d) { return '<span>' + d + '</span>'; }).join('') + '</div>';

  h += '<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center">';
  for (var i = 0; i < fd; i++) h += '<span></span>';
  for (var d = 1; d <= dim; d++) {
    var key = pcalKey(_calY, _calM, d);
    var isToday = today.getFullYear() === _calY && today.getMonth() === _calM && today.getDate() === d;
    var isSel = key === _calSel;
    var note = notes[key];
    var style = 'padding:7px 1px 5px;border-radius:10px;cursor:pointer;min-height:44px;box-sizing:border-box;' +
      (isSel ? 'background:var(--accent);color:var(--on-accent,#fff);font-weight:700;'
             : isToday ? 'box-shadow:inset 0 0 0 2px var(--accent);font-weight:700;' : '');
    h += '<span onclick="pcalSelect(\'' + key + '\')" style="' + style + '">' + d +
      (note ? '<span style="display:block;font-size:9px;line-height:1.25;overflow:hidden;text-overflow:ellipsis;' +
        'white-space:nowrap;max-width:100%;color:' + (isSel ? 'inherit' : 'var(--accent)') + '">📌 ' +
        pcalEsc(note) + '</span>'
        : '<span style="display:block;font-size:9px;line-height:1.25">&nbsp;</span>') +
      '</span>';
  }
  h += '</div>';

  // ── 选中日备注面板 ──
  var sp = pcalSelParts();
  var selNote = notes[_calSel] || '';
  var week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][new Date(sp.y, sp.m, sp.d).getDay()];
  h += '<div style="margin-top:16px;border:1px solid var(--line);border-radius:14px;padding:14px;background:var(--cream-card)">';
  h += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">' +
    '<span style="font-weight:700;flex:1">📅 ' + sp.y + '年' + (sp.m + 1) + '月' + sp.d + '日 ' + week + '</span>' +
    '<button class="pent-btn" onclick="pcalToday()">📍 回到今天</button></div>' +
    ((sp.y !== _calY || sp.m !== _calM)
      ? '<div style="font-size:12px;color:var(--ink-soft);margin-bottom:8px">选中日在 ' + sp.y + '年' + (sp.m + 1) +
        '月，不在当前显示的月份。<button class="pent-btn" style="padding:4px 10px;margin-left:6px" onclick="prCal(' +
        sp.y + ',' + sp.m + ')">跳到该月</button></div>' : '');
  if (_calEditing) {
    h += '<textarea id="pcalNoteInp" rows="3" placeholder="写点备注…（比如生日、纪念日、要做的事）" ' +
      'style="width:100%;box-sizing:border-box;padding:11px 12px;border-radius:12px;border:1px solid var(--line);' +
      'background:var(--cream,#fff);color:var(--ink);font-size:14px;resize:vertical">' + pcalEsc(selNote) + '</textarea>' +
      '<div style="display:flex;gap:8px;margin-top:10px">' +
      '<button class="pent-btn" style="flex:1;padding:12px;font-weight:600" onclick="pcalSaveNote()">💾 保存备注</button>' +
      '<button class="pent-btn" style="flex:1;padding:12px;background:transparent;box-shadow:none;border:1px solid var(--line);color:var(--ink-soft)" onclick="pcalCancelEdit()">取消</button></div>' +
      '<div style="font-size:11px;color:var(--ink-soft);margin-top:8px">清空内容保存 = 删除这条备注</div>';
  } else if (selNote) {
    h += '<div style="font-size:15px;line-height:1.6;word-break:break-word;white-space:pre-wrap">📌 ' + pcalEsc(selNote) + '</div>' +
      '<div style="display:flex;gap:8px;margin-top:12px">' +
      '<button class="pent-btn" style="flex:1;padding:11px" onclick="pcalEdit()">✏️ 编辑</button>' +
      '<button class="pent-btn" style="flex:1;padding:11px;background:transparent;color:#c0392b;box-shadow:none;border:1px solid rgba(192,57,43,.4)" onclick="pcalDeleteNote()">🗑️ 删除</button></div>';
  } else {
    h += '<div style="color:var(--ink-soft);font-size:13px;margin-bottom:10px">这一天还没有备注</div>' +
      '<button class="pent-btn" style="width:100%;padding:12px;font-weight:600" onclick="pcalEdit()">➕ 添加备注</button>';
  }
  h += '</div>';

  // ── 本月备注列表（按日排序） ──
  var monthNotes = Object.keys(notes).filter(function (k) {
    var p = k.split('-');
    return pcalValidKey(k) === k && +p[0] === _calY && +p[1] === _calM + 1 && notes[k];
  }).sort(function (a, b) { return (+a.split('-')[2]) - (+b.split('-')[2]); });
  h += '<div style="margin-top:18px;font-size:13px;font-weight:600;color:var(--ink-soft)">📌 本月备注' +
    (monthNotes.length ? '（' + monthNotes.length + '）' : '') + '</div>';
  if (!monthNotes.length) {
    h += '<div style="color:var(--ink-soft);font-size:13px;padding:10px 4px">本月还没有备注，点上面任意一天添加。</div>';
  }
  monthNotes.forEach(function (k) {
    var day = +k.split('-')[2];
    h += '<div class="list-item" style="align-items:flex-start' + (k === _calSel ? ';outline:2px solid var(--accent)' : '') + '">' +
      '<span onclick="pcalSelect(\'' + k + '\')" style="cursor:pointer;flex:none;min-width:40px;text-align:center;' +
      'font-weight:700;color:var(--accent)">' + (_calM + 1) + '/' + day + '</span>' +
      '<span onclick="pcalSelect(\'' + k + '\')" style="flex:1;cursor:pointer;word-break:break-word">' + pcalEsc(notes[k]) + '</span>' +
      '<span onclick="pcalSelect(\'' + k + '\',true)" style="cursor:pointer;padding:2px" title="编辑">✏️</span>' +
      '<span onclick="pcalDeleteNote(\'' + k + '\')" style="cursor:pointer;color:#c0392b;padding:2px" title="删除">🗑️</span></div>';
  });

  // ── 纪念日倒计时 ──
  var _anns = (typeof pannList === 'function') ? pannList() : [];
  h += '<div style="margin-top:18px;border:1px solid var(--line);border-radius:14px;padding:14px;background:var(--cream-card)">' +
    '<div style="font-weight:700;margin-bottom:8px">🎂 纪念日倒计时</div>';
  if (!_anns.length) h += '<div style="color:var(--ink-soft);font-size:13px;margin-bottom:10px">还没有纪念日。加一个生日/相识日/重要日子，桌面会倒计时提醒。</div>';
  _anns.map(function (x) { var n = pannNext(x); return { x: x, n: n }; })
    .sort(function (a, b) { return a.n.days - b.n.days; })
    .forEach(function (o) {
      h += '<div class="list-item" style="align-items:center"><span style="flex:1"><b>' + pcalEsc(o.x.name) + '</b>' +
        '<span style="color:var(--ink-soft);font-size:12px"> · ' + pcalEsc(o.x.date) +
        (o.n.sinceDays > 0 ? ' · 已 ' + o.n.sinceDays + ' 天' : '') + '</span></span>' +
        '<span style="font-weight:700;color:var(--accent)">' +
        (o.n.days === 0 ? '就是今天！' : o.n.days > 0 ? '还有 ' + o.n.days + ' 天' : '已过 ' + (-o.n.days) + ' 天') + '</span>' +
        '<span onclick="pannDelete(\'' + pcalEsc(o.x.id) + '\')" style="cursor:pointer;color:#c0392b;padding:2px 6px" title="删除">🗑️</span></div>';
    });
  h += '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
    '<input id="pannName" class="pent-inp" placeholder="名称，如 相识日" maxlength="20" style="flex:1;min-width:110px">' +
    '<input id="pannDate" type="date" class="pent-inp" style="flex:1;min-width:140px">' +
    '<button class="pent-btn" onclick="pannAdd()">➕ 添加</button></div>' +
    '<div style="font-size:11px;color:var(--ink-soft);margin-top:6px">默认每年循环倒计时；桌面小卡片会显示最近的一个。</div></div>';

  var _calEl = document.getElementById('paCalB'); if (!_calEl) return;
  PUI.setHTML(_calEl, h, 'calendar');
  if (_calEditing) {
    var inp = document.getElementById('pcalNoteInp');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  }
}
function pcalSelect(key, edit) {
  var k = pcalValidKey(key);
  if (!k) return;   // 非法日期不选中、不写备注
  _calSel = k;
  _calEditing = !!edit;
  var p = k.split('-');
  prCal(+p[0], (+p[1]) - 1);
}
function pcalToday() {
  var n = new Date();
  _calSel = pcalKey(n.getFullYear(), n.getMonth(), n.getDate());
  _calEditing = false;
  prCal();
}
function pcalEdit() { _calEditing = true; prCal(_calY, _calM); }
function pcalCancelEdit() { _calEditing = false; prCal(_calY, _calM); }
function pcalSaveNote() {
  if (!pcalValidKey(_calSel)) { _calEditing = false; prCal(_calY, _calM); return; }
  var inp = document.getElementById('pcalNoteInp');
  var t = inp ? inp.value.trim() : '';
  var a = pcalNotes();
  if (t) a[_calSel] = t; else delete a[_calSel];
  pcalSaveNotes(a);
  _calEditing = false;
  prCal(_calY, _calM);
  if (typeof pnotify === 'function')
    pnotify({ title: '📅 日历备注', text: t || '已删除', icon: '📅' });
}
function pcalDeleteNote(key) {
  key = pcalValidKey(key || _calSel);
  if (!key) return;
  var a = pcalNotes();
  if (!a[key]) return;
  if (!confirm('删除 ' + key + ' 的备注「' + a[key] + '」？')) return;
  delete a[key];
  pcalSaveNotes(a);
  if (key === _calSel) _calEditing = false;
  prCal(_calY, _calM);
  if (typeof pnotify === 'function') pnotify({ title: '📅 日历备注', text: '已删除', icon: '📅' });
}
// 旧入口兼容：选中该日并直接进编辑
function paddCN(ds) { pcalSelect(ds, true); }

function pannAdd() {
  var nameEl = document.getElementById('pannName'), dateEl = document.getElementById('pannDate');
  var name = nameEl ? nameEl.value.trim().slice(0, 20) : '';
  var date = dateEl ? dateEl.value : '';
  if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    if (typeof showToast === 'function') showToast('🎂 填名称和日期再添加'); return;
  }
  var list = pannList();
  list.push({ id: 'ann_' + Date.now().toString(36), name: name, date: date, yearly: true });
  pannSave(list);
  if (typeof punlockAchievement === 'function') punlockAchievement('anniversary_set');
  if (typeof showToast === 'function') showToast('🎂 纪念日已添加：' + pannText());
  prCal(_calY, _calM);
}
function pannDelete(id) {
  var list = pannList().filter(function (x) { return x.id !== id; });
  pannSave(list);
  prCal(_calY, _calM);
}

// 第10.6第三批分发器：设置开关双向切，Vue挂载失败回旧页；页面内不再放返回旧版入口。
function prCal(y,m){if(isFinite(y)&&isFinite(m)){var nd=new Date(Math.min(2100,Math.max(1970,Math.floor(y))),Math.floor(m),1);_calY=nd.getFullYear();_calM=nd.getMonth();}try{var on=(typeof pvuePilotCfg==='function')?pvuePilotCfg().calendar:true;if(on&&window.PVuePages&&window.PVuePages.mount('calendar'))return;}catch(e){}prCalLegacy(y,m);}
