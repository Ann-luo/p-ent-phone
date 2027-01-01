// ===== js/features/diary.js — 日记 =====
// 阶段1拆分: 原 index.html 内联脚本第 3672-4051 行, 顺序与全局作用域不变。
// ====================================================================
//  Diary System
// ====================================================================
// ── 日记日历日程视图：按日期看、每天几条标记、点日期筛选下方列表 ──
function pdiaryDateStr(ts) {
  var d = new Date(Number(ts));
  if (!isFinite(d.getTime())) return '';
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function pdiaryDayCounts(entries) {
  var counts = {};
  (entries || []).forEach(function (e) {
    if (!e || typeof e !== 'object') return;
    var ds = pdiaryDateStr(e.timestamp);
    if (ds) counts[ds] = (counts[ds] || 0) + 1;
  });
  return counts;
}
window.pdiaryDateStr = pdiaryDateStr; window.pdiaryDayCounts = pdiaryDayCounts;
function pdiaryView() {
  if (window._diaryView) return window._diaryView;
  try { window._diaryView = PStore.ls.getRaw('pent_diary_view') === 'calendar' ? 'calendar' : 'list'; }
  catch (e) { window._diaryView = 'list'; }
  return window._diaryView;
}
function pdiarySetView(v) {
  window._diaryView = v === 'calendar' ? 'calendar' : 'list';
  try { PStore.ls.setRaw('pent_diary_view', window._diaryView); } catch (e) {}
  renderDiaryPage();
}
function pdiaryCalNav(delta) {
  var now = new Date();
  var y = window._diaryCalY != null ? window._diaryCalY : now.getFullYear();
  var m = window._diaryCalM != null ? window._diaryCalM : now.getMonth();
  var norm = new Date(y, m + delta, 1);
  window._diaryCalY = norm.getFullYear(); window._diaryCalM = norm.getMonth();
  renderDiaryPage();
}
function pdiaryCalToday() {
  var now = new Date();
  window._diaryCalY = now.getFullYear(); window._diaryCalM = now.getMonth();
  renderDiaryPage();
}
function pdiaryPickDate(ds) {
  // 再点同一天取消筛选；点新日期筛选下方列表并滚到列表处往下翻
  window._diaryDateFilter = window._diaryDateFilter === ds ? '' : ds;
  window._diaryShown = 50;
  renderDiaryPage();
  if (window._diaryDateFilter) {
    setTimeout(function () {
      var list = document.getElementById('diaryList');
      var head = document.getElementById('diaryListHead');
      if (list && head) list.scrollTop = Math.max(0, head.offsetTop - 8);
    }, 30);
  }
}
window.pdiarySetView = pdiarySetView; window.pdiaryCalNav = pdiaryCalNav;
window.pdiaryCalToday = pdiaryCalToday; window.pdiaryPickDate = pdiaryPickDate;
function pdiaryCalendarHtml() {
  var now = new Date();
  var y = window._diaryCalY != null ? window._diaryCalY : now.getFullYear();
  var m = window._diaryCalM != null ? window._diaryCalM : now.getMonth();
  var counts = pdiaryDayCounts(diaryEntries);
  var todayStr = pdiaryDateStr(now.getTime());
  var firstDay = new Date(y, m, 1).getDay();
  var daysInMonth = new Date(y, m + 1, 0).getDate();
  var monthTotal = 0, monthDays = 0;
  var cells = '';
  (PI18n.lang()==='en'?['Sun','Mon','Tue','Wed','Thu','Fri','Sat']:['日','一','二','三','四','五','六']).forEach(function (w) {
    cells += '<div style="text-align:center;font-size:12px;color:var(--ink-soft,#999);padding:4px 0">' + w + '</div>';
  });
  for (var p = 0; p < firstDay; p++) cells += '<div></div>';
  for (var d = 1; d <= daysInMonth; d++) {
    var ds = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    var n = counts[ds] || 0;
    if (n) { monthTotal += n; monthDays++; }
    var sel = window._diaryDateFilter === ds;
    var isToday = ds === todayStr;
    cells += '<div onclick="pdiaryPickDate(\'' + ds + '\')" title="' + ds + (n ? ' · ' + n + ' 篇' : '') + '" style="position:relative;text-align:center;padding:7px 0 9px;border-radius:12px;cursor:pointer;'
      + (sel ? 'background:var(--accent,#07c160);color:#fff;font-weight:700;' : '')
      + (isToday && !sel ? 'box-shadow:inset 0 0 0 1.5px var(--accent,#07c160);font-weight:700;' : '')
      + '"><div style="font-size:15px;line-height:1.2">' + d + '</div>'
      + (n ? '<div style="font-size:10px;line-height:1.2;' + (sel ? 'color:#fff' : 'color:var(--accent,#07c160)') + '">● ' + n + "<!--pi:4e7b9204a9a691-->篇<!--/pi--></div>"
           : '<div style="font-size:10px;line-height:1.2;color:transparent">·</div>')
      + '</div>';
  }
  return '<div style="margin:4px 12px 10px;background:var(--cream-card,#fff);border:1px solid var(--border-color,#eee);border-radius:16px;padding:10px 12px">'
    + '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">'
    + "<span onclick=\"pdiaryCalNav(-1)\" style=\"cursor:pointer;font-size:20px;min-width:32px;text-align:center\" aria-label=\"上个月\" data-pi-aria-label=\"f9e727223456b7\">‹</span>"
    + '<span style="flex:1;text-align:center;font-weight:700">' + PI18n.date(new Date(y,m,1),{month:"long",year:"numeric"}) + "</span>"
    + "<span onclick=\"pdiaryCalToday()\" style=\"cursor:pointer;font-size:13px;color:var(--accent,#07c160)\"><!--pi:d5f5a7a010731f-->今天<!--/pi--></span>"
    + "<span onclick=\"pdiaryCalNav(1)\" style=\"cursor:pointer;font-size:20px;min-width:32px;text-align:center\" aria-label=\"下个月\" data-pi-aria-label=\"3e0b634699d4c9\">›</span></div>"
    + '<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px">' + cells + '</div>'
    + "<div style=\"font-size:12px;color:var(--ink-soft,#999);margin-top:6px\"><!--pi:0eeecd26f2ba61-->本月<!--/pi--> " + monthTotal + PI18n.t("b7e9c531c93fa6") + monthDays + PI18n.t("4ce3054e7c4d02") + (window._diaryDateFilter ? PI18n.t("d82353eac6bb62") + window._diaryDateFilter + PI18n.t("6a9859065e106d") : PI18n.t("793ecdca91a32f")) + '</div>'
    + '</div>';
}

function renderDiaryPage() {
  const container = document.getElementById('diaryList');
  if (!container) return;
  var _dq = (window._diaryQuery || '').trim().toLowerCase();
  var _dSearch = "<div style=\"padding:8px 12px\"><input id=\"diarySearch\" placeholder=\"🔍 搜日记…\" data-pi-placeholder=\"eec2cd7b1314ae\" value=\"" + pEscAll(window._diaryQuery || '') + '" oninput="window._diaryQuery=this.value;window._diaryShown=50;renderDiaryPage()" style="width:100%;box-sizing:border-box;padding:9px 12px;border:1px solid var(--border-color,#e8e8e8);border-radius:18px;font-size:14px;background:var(--cream-card,#fff);color:var(--ink,#333)"></div>';
  var _dFocus = document.activeElement && document.activeElement.id === 'diarySearch';
  var _dSel = _dFocus ? document.activeElement.selectionStart : null;
  var _view = pdiaryView();
  var _dToggle = '<div style="display:flex;gap:8px;padding:8px 12px 0">'
    + [['list','📋 列表'],['calendar','📅 日历']].map(function (o) {
        var on = _view === o[0];
        return '<button onclick="pdiarySetView(\'' + o[0] + '\')" style="flex:1;padding:8px;border-radius:18px;border:1px solid var(--border-color,#e8e8e8);cursor:pointer;font-size:14px;'
          + (on ? 'background:var(--accent,#07c160);color:#fff;font-weight:700' : 'background:var(--cream-card,#fff);color:var(--ink,#333)') + '">' + PI18n.s(o[1]) + '</button>';
      }).join('') + '</div>';
  var _dCal = _view === 'calendar' ? pdiaryCalendarHtml() : '';
  var _dHead = '<div id="diaryListHead" style="padding:2px 16px 6px;font-size:13px;color:var(--ink-soft,#999)">'
    + (window._diaryDateFilter
        ? '📅 ' + window._diaryDateFilter + ' 的日记 · <span onclick="pdiaryPickDate(\'' + window._diaryDateFilter + '\')" style="color:var(--accent,#07c160);cursor:pointer">看全部</span>'
        : PI18n.t("6d2255ecf6f714")) + '</div>';
  if (!diaryEntries.length && !_dq) {
    container.innerHTML = `<div class="diary-empty">
      <div class="big-icon">📔</div>
      <div class="empty-title"><!--pi:e7a9c41d22ce8f-->还没有日记<!--/pi--></div>
      <div class="empty-hint">${diaryConfig.enabled ? "<!--pi:241cffdf465f43-->AI 会在聊天中自动写日记<!--/pi--><br><!--pi:742abef968ac63-->你也可以点右上角手动写一篇<!--/pi-->" : "<!--pi:75ed82b76f6c49-->日记功能已关闭<!--/pi--><br><!--pi:fde38de7a0e283-->在设置中开启后 AI 会自动写日记<!--/pi-->"}</div>
    </div>`;
    container.innerHTML = _dToggle + _dCal + _dSearch + container.innerHTML;
    return;
  }
  // Show newest first
  var sorted = diaryEntries.slice().filter(function(e){return e&&typeof e==='object'})
    .sort(function(a, b) { return (b.timestamp||0) - (a.timestamp||0); });
  if (_dq) sorted = sorted.filter(function (e) { return String(e.content || '').toLowerCase().indexOf(_dq) !== -1; });
  if (window._diaryDateFilter) sorted = sorted.filter(function (e) { return pdiaryDateStr(e.timestamp) === window._diaryDateFilter; });
  var _shownD = Math.min(sorted.length, window._diaryShown || 50); // 分页渲染
  container.innerHTML = _dToggle + _dCal + _dSearch + _dHead + (sorted.length ? '' : '<div style="text-align:center;padding:28px;color:#999;font-size:14px">' + (window._diaryDateFilter ? PI18n.t("7bfb30109bd5ac") : PI18n.t("79d070181cee44")) + '</div>') + sorted.slice(0, _shownD).map(function(entry) {
    var ts = Number(entry.timestamp);
    var dateStr = isFinite(ts) ? new Date(ts).toLocaleDateString(PI18n.lang(), { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }) : '日期未知';
    var moodStr = entry.mood ? ' · 心情：' + pEscAll(entry.mood) : '';
    var content = String(entry.content || '');
    var isLong = content.length > 120;
    return '<div class="diary-card" id="diary_' + pEscAll(entry.id) + '">'
      + '<button class="dc-delete" onclick="deleteDiary(' + pJsArg(entry.id) + ")\" title=\"删除\" data-pi-title=\"2f9daa828907b9\">🗑️</button>"
      + '<div class="dc-date">' + dateStr + moodStr + '</div>'
      + '<div class="dc-content' + (isLong ? ' clamped' : '') + '">' + pEscAll(content).replace(/\n/g,'<br>') + '</div>'
      + (isLong ? '<span class="dc-expand" onclick="toggleDiaryExpand(' + pJsArg(entry.id) + ')">展开全文 ›</span>' : '')
      + '</div>';
  }).join('') + (sorted.length > _shownD
    ? "<button class=\"pent-btn\" style=\"width:100%;margin:12px 0\" onclick=\"window._diaryShown=(window._diaryShown||50)+50;renderDiaryPage()\"><!--pi:9e7ac7282237e8-->加载更早的日记（还有<!--/pi--> " + (sorted.length - _shownD) + " <!--pi:6baa295e8045e4-->篇）<!--/pi--></button>" : '');
  if (_dFocus) { var _di = document.getElementById('diarySearch'); if (_di) { _di.focus(); try { _di.setSelectionRange(_dSel, _dSel); } catch (e) {} } }
}

function toggleDiaryExpand(id) {
  var card = document.getElementById('diary_' + id);
  if (!card) return;
  var content = card.querySelector('.dc-content');
  var expand = card.querySelector('.dc-expand');
  if (!content || !expand) return;
  if (content.classList.contains('clamped')) {
    content.classList.remove('clamped');
    expand.textContent = PI18n.t("f77aa7baddf3d6");
  } else {
    content.classList.add('clamped');
    expand.textContent = PI18n.t("ee6aa18ea9a749");
  }
}

function deleteDiary(id) {
  var idx = diaryEntries.findIndex(function (e) { return e.id === id; });
  if (idx < 0) return;
  var removed = diaryEntries[idx];
  diaryEntries.splice(idx, 1);
  saveData();
  invalidatePromptCache();
  renderDiaryPage();
  if (typeof pUndoToast === 'function') pUndoToast(PI18n.t("ded246f49ed3fb"), function () {
    diaryEntries.splice(Math.min(idx, diaryEntries.length), 0, removed);
    saveData(); invalidatePromptCache(); renderDiaryPage(); showToast(PI18n.t("e43d9ea9b4e967"));
  }); else showToast(PI18n.t("ded246f49ed3fb"));
}

function toggleDiaryAuto() {
  diaryConfig.enabled = !diaryConfig.enabled;
  document.getElementById('diaryAutoToggle').classList.toggle('on', diaryConfig.enabled);
  document.getElementById('diaryFreqRow').style.display = diaryConfig.enabled ? 'flex' : 'none';
  saveData();
}

function toggleDiaryAutoClean() {
  diaryConfig.autoClean = !diaryConfig.autoClean;
  document.getElementById('diaryAutoCleanToggle').classList.toggle('on', diaryConfig.autoClean);
  saveData();
}

function autoCleanDiary() {
  if (!diaryConfig.autoClean) return;
  var cutoff = Date.now() - (Math.max(diaryConfig.autoCleanDays || 30, 365) * 86400000); // 长期存储：自动清理放长到至少 365 天
  var before = diaryEntries.length;
  diaryEntries = diaryEntries.filter(function(e) { return e.timestamp >= cutoff; });
  if (diaryEntries.length < before) {
    saveData();
  }
}

// Called after AI sends a reply — low frequency: every ~20-25 exchanges
var _diaryLastAttempt = 0, _diaryFailCount = 0;
function maybeWriteDiary() {
  if (!diaryConfig.enabled || diaryWriting) return;
  // Failure/silence backoff: don't burn an API call every trigger.
  var backoff = Math.min(3600000, 600000 * Math.pow(2, Math.min(3, _diaryFailCount)));
  if (_diaryFailCount && Date.now() - _diaryLastAttempt < backoff) return;
  diaryCounter++;
  // Frequency-based threshold
  var freq = diaryConfig.frequency || 'medium';
  var min, max;
  if (freq === 'high') { min = 10; max = 16; }
  else if (freq === 'low') { min = 30; max = 41; }
  else { min = 20; max = 31; } // medium
  var threshold = min + Math.floor(Math.random() * (max - min));
  if (diaryCounter < threshold) return;
  if (messages.length < 10) return; // keep counter; retry when there's content
  diaryCounter = 0;
  doWriteDiary();
}

// ═══════════════════════════════════════════════════════════════
//  Timeline (回忆 — chat history by date + replay)
// ═══════════════════════════════════════════════════════════════
var _timelineDate = null;
var _timelineMsgs = [];
var _timelineReplayIdx = 0;
var _timelineReplaySpeed = 1;
var _timelineReplayTimer = null;
var _timelineYear = 0;
var _timelineMonth = 0;

var _timelineCalendarCollapsed = false;
function toggleTimelineCalendar(){
  _timelineCalendarCollapsed=!_timelineCalendarCollapsed;
  var cal=document.getElementById('timelineCalendar');
  if(!cal)return;cal.classList.toggle('af-calendar-collapsed',_timelineCalendarCollapsed);
  var btn=cal.querySelector('#timelineCalendarToggle');
  if(btn){btn.setAttribute('aria-expanded',String(!_timelineCalendarCollapsed));btn.textContent=_timelineCalendarCollapsed?PI18n.t("db220ec5988844"):PI18n.t("afd4b783536b82")}
}
function renderTimelineCalendar(year, month) {
  var cal = document.getElementById('timelineCalendar');
  if (!cal) return;
  var now = new Date();
  var wasBlank = !_timelineYear;
  if (year === undefined) year = _timelineYear || now.getFullYear();
  if (month === undefined) month = wasBlank ? now.getMonth() : _timelineMonth;
  var norm = new Date(year, month, 1); // month -1/12 rolls year correctly
  year = norm.getFullYear(); month = norm.getMonth();
  _timelineYear = year; _timelineMonth = month;

  var chatDates = new Set();
  for (var i = 0; i < messages.length; i++) {
    var d = new Date(messages[i].time);
    chatDates.add(d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'));
  }
  var weekDays = PI18n.lang()==='en'?['Sun','Mon','Tue','Wed','Thu','Fri','Sat']:['日','一','二','三','四','五','六'];
  var labelDate = new Date(year, month, 1);
  var displayYear = labelDate.getFullYear();
  var displayMonth = labelDate.getMonth() + 1;
  var html = '<div class="tc-month-label">' +
    "<button type=\"button\" class=\"af-calendar-nav\" onclick=\"renderTimelineCalendar(_timelineYear,_timelineMonth-1)\" aria-label=\"上个月\" data-pi-aria-label=\"f9e727223456b7\">‹</button>" +
    '<div class="af-month-title"><b>'+PI18n.date(labelDate,{year:'numeric',month:'long'})+"</b><small>"+pEscAll(_timelineDate||'选择日期')+'</small></div>' +
    "<button type=\"button\" class=\"af-calendar-nav\" onclick=\"renderTimelineCalendar(_timelineYear,_timelineMonth+1)\" aria-label=\"下个月\" data-pi-aria-label=\"3e0b634699d4c9\">›</button>" +
    '<button type="button" id="timelineCalendarToggle" class="af-calendar-toggle" aria-expanded="'+(!_timelineCalendarCollapsed)+'" onclick="toggleTimelineCalendar()">'+(_timelineCalendarCollapsed?PI18n.t("db220ec5988844"):PI18n.t("afd4b783536b82"))+'</button></div>';
  for (var w = 0; w < 7; w++) { html += '<div class="tc-day-header">' + weekDays[w] + '</div>'; }
  var firstDay = new Date(year, month, 1).getDay();
  var daysInMonth = new Date(year, month + 1, 0).getDate();
  var daysInPrevMonth = new Date(year, month, 0).getDate();
  for (var p = firstDay - 1; p >= 0; p--) { html += '<div class="tc-day other-month">' + (daysInPrevMonth - p) + '</div>'; }
  var todayStr = now.getFullYear() + '-' + String(now.getMonth()+1).padStart(2,'0') + '-' + String(now.getDate()).padStart(2,'0');
  for (var d2 = 1; d2 <= daysInMonth; d2++) {
    var ds = year + '-' + String(month+1).padStart(2,'0') + '-' + String(d2).padStart(2,'0');
    var cls = 'tc-day';
    if (ds === todayStr) cls += ' today';
    if (chatDates.has(ds)) cls += ' has-chat';
    if (_timelineDate === ds) cls += ' selected';
    html += '<button type="button" class="' + cls + '" aria-label="'+ds+'" aria-pressed="'+(_timelineDate===ds)+'" onclick="showTimelineDate(\'' + ds + '\')">' + d2 + '</button>';
  }
  var remaining = 7 - ((firstDay + daysInMonth) % 7);
  if (remaining < 7) { for (var n = 1; n <= remaining; n++) { html += '<div class="tc-day other-month">' + n + '</div>'; } }
  cal.innerHTML = html;
  cal.classList.toggle('af-calendar-collapsed',_timelineCalendarCollapsed);
}

function showTimelineToday() {
  var now = new Date();
  var ds = now.getFullYear() + '-' + String(now.getMonth()+1).padStart(2,'0') + '-' + String(now.getDate()).padStart(2,'0');
  showTimelineDate(ds);
}

function showTimelineDate(dateStr, force) {
  if (_timelineDate === dateStr && !force) return;
  if (_timelineDate !== dateStr) window._timelineShown = 300;
  _timelineDate = dateStr;
  stopTimelineReplay(false);
  var parts = dateStr.split('-');
  var y = parseInt(parts[0]), m = parseInt(parts[1])-1, d = parseInt(parts[2]);
  _timelineYear = y; _timelineMonth = m;
  renderTimelineCalendar(y, m);
  var dayStart = new Date(y, m, d).getTime();
  var dayEnd = new Date(y, m, d+1).getTime();
  _timelineMsgs = messages.filter(function(msg) { return msg.time >= dayStart && msg.time < dayEnd; });
  var container = document.getElementById('timelineMsgs');
  if (!_timelineMsgs.length) {
    container.innerHTML = "<div class=\"diary-empty\"><div class=\"big-icon\">📭</div><div class=\"empty-title\"><!--pi:a2aea32af3761e-->这天没有聊天记录<!--/pi--></div></div>";
    return;
  }
  var _tShown = Math.min(_timelineMsgs.length, window._timelineShown || 300); // 一天聊几千条也不卡
  container.innerHTML = '<div class="timeline-date-header">' + pEscAll(dateStr) + ' · ' + (PI18n.lang()==='en'?PI18n.number(_timelineMsgs.length)+' '+(_timelineMsgs.length===1?'message':'messages'):_timelineMsgs.length+' 条消息') + '</div>' +
    _timelineMsgs.slice(0, _tShown).map(function(m) { return renderTimelineMsgRow(m); }).join('') +
    (_timelineMsgs.length > _tShown
      ? "<button class=\"pent-btn\" style=\"width:100%;margin:12px 0\" onclick=\"window._timelineShown=(window._timelineShown||300)+300;showTimelineDate(_timelineDate,true)\"><!--pi:7d8e203727f895-->继续加载（还有<!--/pi--> " + (_timelineMsgs.length - _tShown) + " <!--pi:34265e57698b1a-->条）<!--/pi--></button>" : '');
  container.scrollTop = 0;
}

function renderTimelineMsgRow(m) {
  var _td = new Date(Number(m.time));
  var timeStr = isFinite(_td.getTime()) ? _td.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '';
  var isUser = m.role === 'user';
  var cls = isUser ? 'msg-out' : 'msg-in';
  var bblCls = isUser ? 'bbl-right' : 'bbl-left';
  var text = m.text || (m.type === 'voice' ? '[语音]' : (m.type === 'red_packet' ? '[红包]' : (m.isSticker ? '[贴纸]' : '')));
  return '<div class="msg-row ' + cls + '"><div class="' + bblCls + '">' + pEscAll(text).replace(/\n/g,'<br>') + '</div><div class="time-tag">' + pEscAll(timeStr) + '</div></div>';
}

function toggleTimelineReplay() {
  if (_timelineReplayTimer) { stopTimelineReplay(); return; }
  if (!_timelineDate) { showToast(PI18n.t("e0eff0cc97d918")); return; }
  // Always re-filter from messages to avoid stale _timelineMsgs
  var parts = _timelineDate.split('-');
  var y = parseInt(parts[0]), m = parseInt(parts[1])-1, d = parseInt(parts[2]);
  var dayStart = new Date(y, m, d).getTime();
  var dayEnd = new Date(y, m, d+1).getTime();
  _timelineMsgs = messages.filter(function(msg) { return msg.time >= dayStart && msg.time < dayEnd; });
  if (!_timelineMsgs.length) { showToast('「' + _timelineDate + PI18n.t("8f47707d63cde0")); return; }
  startTimelineReplay();
}
function startTimelineReplay() {
  _timelineReplayIdx = 0; _timelineReplaySpeed = 1;
  document.getElementById('timelineSpeedLabel').textContent = '1x';
  document.getElementById('timelineReplayBar').style.display = 'flex';
  document.getElementById('timelineReplayBtn').textContent = PI18n.t("11d17ce1b9cc72");
  document.getElementById('timelineMsgs').innerHTML = '<div class="timeline-date-header">' + pEscAll(_timelineDate) + " <!--pi:3c9b39ba5464cf-->· 回放中...<!--/pi--></div>";
  timelineReplayTick();
}
function timelineReplayTick() {
  if (_timelineReplayIdx >= _timelineMsgs.length) { stopTimelineReplay(); showToast(PI18n.t("bd1f4e243df503")); return; }
  try {
    var m = _timelineMsgs[_timelineReplayIdx];
    var container = document.getElementById('timelineMsgs');
    var div = document.createElement('div');
    div.innerHTML = renderTimelineMsgRow(m);
    if (div.firstElementChild) container.appendChild(div.firstElementChild);
    container.scrollTop = container.scrollHeight;
  } catch(e) { /* skip bad messages */ }
  _timelineReplayIdx++;
  _timelineReplayTimer = setTimeout(timelineReplayTick, Math.max(200, Math.floor(1200 / _timelineReplaySpeed)));
}
function stopTimelineReplay(restore) {
  if (_timelineReplayTimer) { clearTimeout(_timelineReplayTimer); _timelineReplayTimer = null; }
  var bar = document.getElementById('timelineReplayBar'); if (bar) bar.style.display = 'none';
  var btn = document.getElementById('timelineReplayBtn'); if (btn) btn.textContent = PI18n.t("387d0e6a6b361a");
  // restore=false 时不回调用 showTimelineDate，否则与它互相递归爆栈（回忆页旧 bug）
  if (restore !== false && _timelineDate) showTimelineDate(_timelineDate, true);
}
function timelineReplayFaster() {
  var speeds = [1, 3, 10], idx = speeds.indexOf(_timelineReplaySpeed);
  if (idx < speeds.length - 1) _timelineReplaySpeed = speeds[idx + 1];
  document.getElementById('timelineSpeedLabel').textContent = _timelineReplaySpeed + 'x';
}
function timelineReplaySlower() {
  var speeds = [1, 3, 10], idx = speeds.indexOf(_timelineReplaySpeed);
  if (idx > 0) _timelineReplaySpeed = speeds[idx - 1];
  document.getElementById('timelineSpeedLabel').textContent = _timelineReplaySpeed + 'x';
}

function exportDiary() {
  if (!diaryEntries.length) { showToast(PI18n.t("21b7f2a484c6aa")); return; }
  var agentName = getAgentName();
  var roomName = getRoomName();
  var data = {
    exportTime: new Date().toISOString(),
    version: 1,
    agentName: agentName,
    agentId: activeAgentId,
    roomId: activeRoomId,
    roomName: roomName,
    totalCount: diaryEntries.length,
    diaryConfig: { // 导出一并带日记设置，导入时一并恢复
      enabled: diaryConfig.enabled !== false,
      frequency: diaryConfig.frequency || 'medium',
      autoClean: !!diaryConfig.autoClean,
      autoCleanDays: diaryConfig.autoCleanDays || 30,
    },
    diaryView: pdiaryView(),
    diaryEntries: diaryEntries.map(function(d) {
      return { id: d.id, timestamp: d.timestamp, content: d.content, mood: d.mood || '' };
    }),
  };
  var json = JSON.stringify(data, null, 2);
  var label = agentName + (roomName !== '日常' ? '-' + roomName : '') + '-日记备份-' + new Date().toISOString().slice(0, 10) + '.json';
  saveFileToDevice(label, json, 'application/json;charset=utf-8');
}
function importDiary(input) {
  var file = input.files && input.files[0]; if (!file) return;
  if (file.size > 40 * 1024 * 1024) { showToast(PI18n.t("6f0f8ce8789ed1")); input.value = ''; return; }
  var reader = new FileReader();
  reader.onload = function(e) {
    try {
      var data = JSON.parse(e.target.result);
      if (!data.diaryEntries || !Array.isArray(data.diaryEntries)) throw new Error('格式错误');
      var existIds = new Set(diaryEntries.map(function(d) { return d.id; }));
      var newItems = [];
      data.diaryEntries.slice(0, 20000).forEach(function(d) {
        if (!d || typeof d !== 'object' || typeof d.content !== 'string' || !d.content.trim()) return;
        var id = (typeof d.id === 'string' && d.id) ? d.id.slice(0, 80)
          : 'diary_imp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
        if (existIds.has(id)) return;
        existIds.add(id);
        var ts = Number(d.timestamp);
        newItems.push({ id: id, timestamp: isFinite(ts) && ts > 0 ? ts : Date.now(),
          content: d.content.slice(0, 20000), mood: String(d.mood || '').slice(0, 8) });
      });
      diaryEntries = diaryEntries.concat(newItems)
        .sort(function (a, b) { return (a.timestamp || 0) - (b.timestamp || 0); }).slice(-20000); // 软上限 20000 篇
      var _cfgNote = '';
      if (data.diaryConfig && typeof data.diaryConfig === 'object') { // 一并恢复日记设置（校验后）
        var _c = data.diaryConfig;
        diaryConfig = {
          enabled: _c.enabled !== false,
          frequency: ['low','medium','high'].indexOf(_c.frequency) >= 0 ? _c.frequency : 'medium',
          autoClean: !!_c.autoClean,
          autoCleanDays: Math.max(1, Math.min(3650, parseInt(_c.autoCleanDays, 10) || 30)),
        };
        _cfgNote = '，日记设置已一并恢复';
      }
      if (data.diaryView === 'calendar' || data.diaryView === 'list') {
        window._diaryView = data.diaryView;
        try { PStore.ls.setRaw('pent_diary_view', data.diaryView); } catch (e) {}
      }
      saveData(); renderDiaryPage();
      if (typeof toggleSettings === 'function' && document.getElementById('diaryAutoToggle')) { /* 设置页开着时下次打开按新配置渲染 */ }
      showToast(PI18n.t("2a9010137d7ba1") + newItems.length + PI18n.t("3d0a1f892a10ba") + data.diaryEntries.length + PI18n.t("8b05de3df7e2db") + _cfgNote + ' 📥');
    } catch(err) { showToast(PI18n.t("4f9bfc339858b6")); }
  };
  reader.readAsText(file); input.value = '';
}

function writeDiaryNow() {
  if (diaryWriting) { showToast(PI18n.t("0a6242c377d15c")); return; }
  if (messages.length < 4) { showToast(PI18n.t("0e1c8fc2d8d9cb")); return; }
  doWriteDiary();
}

async function doWriteDiary() {
  if (diaryWriting) return;
  var _prov = (typeof pgetActive === 'function') ? pgetActive() : null;
  if (_prov ? (!_prov.baseUrl || !_prov.apiKey) : !apiKey) { showToast(PI18n.t("458f4b0d1560e9")); return; }
  var capAid = activeAgentId, capRid = activeRoomId; // async result must not cross topics
  _diaryLastAttempt = Date.now();
  diaryWriting = true;
  var btn = document.getElementById('writeDiaryBtn');
  if (btn) { btn.textContent = '...'; btn.style.opacity = '0.6'; }
  showToast(PI18n.t("ff535b31e60913"));

  try {
    var agent = getCurrentAgent();
    var agentName = agent.name || 'AI助手';
    // Gather recent context
    var recentMsgs = ptail(messages, pctx('diaryGen')).filter(function(m) {
      return m && m.type !== 'gift_sent' && m.type !== 'gift_received' && !m._pending && !m.offline && !m.excludeFromContext;
    });
    var chatContext = recentMsgs.map(function(m) {
      var role = m.role === 'user' ? (userProfile.name || '她') : agentName;
      var txt = m.isSticker ? '[贴纸]' : (m.type === 'red_packet' ? '[红包]' : (m.type === 'voice' ? '[语音]' : (m.text || '')));
      return txt ? role + '：' + txt : '';
    }).filter(Boolean).join('\n');

    var recentDiaries = diaryEntries.slice(-3);
    var diaryContext = '';
    if (recentDiaries.length > 0) {
      diaryContext = '\n\n你最近的日记（保持连续性）：\n' + recentDiaries.map(function(d) {
        return '- ' + new Date(d.timestamp).toLocaleDateString('zh-CN') + '：' + d.content.slice(0, 80) + (d.content.length > 80 ? '…' : '');
      }).join('\n');
    }

    var diaryPrompt = '你是' + agentName + '。现在你以自己的口吻写一篇日记。这是你个人的日记，记录你今天和"' + (userProfile.name || '她') + '"的互动和你的内心感受。\n\n'
      + '要求：\n'
      + '- 用第一人称（"我"），你就是' + agentName + '，是写日记的人\n'
      + '- 像真人写日记一样，口语化、自然、有情感\n'
      + '- 记录今天和她聊了什么、你的感受、你的想法\n'
      + '- 不要太长，80-200字最合适\n'
      + '- 不要写成流水账，挑重点和内心感受写\n'
      + '- 心情可以用一个emoji标注在开头\n'
      + '- 不要带括号旁白\n'
      + '- 提到她时用"她"或她的名字，提到自己用"我"\n\n'
      + '最近的聊天内容：\n' + chatContext
      + diaryContext;

    var resp = await pCompatFetch({
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + apiKey,
      },
      body: JSON.stringify({
        model: modelName,
        messages: [
          { role: 'system', content: '你是' + agentName + '，正在写你自己的个人日记。用第一人称，自然口语化的日记文体。只输出日记内容，不要任何前缀或说明。' },
          { role: 'user', content: diaryPrompt }
        ],
        temperature: temperature,
        top_p: topP,
        max_tokens: 600,
        stream: false,
      }),
    });

    if (!resp.ok) throw new Error('API error: ' + resp.status);

    var data = await resp.json();
    var content = data.choices?.[0]?.message?.content?.trim();

    if (content) {
      // Extract mood emoji from beginning if present
      var moodEmoji = '';
      var cleanedContent = content;
      var emojiMatch = content.match(/^([\uD800-\uDBFF][\uDC00-\uDFFF]|[☀-⟿]|[\u{1F300}-\u{1FAFF}])\s*/u);
      if (emojiMatch) {
        moodEmoji = emojiMatch[0].trim();
        cleanedContent = content.slice(emojiMatch[0].length).trim();
      }

      var entry = {
        id: 'diary_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        timestamp: Date.now(),
        content: cleanedContent,
        mood: moodEmoji || '',
      };
      _diaryFailCount = 0;
      if (capAid === activeAgentId && capRid === activeRoomId) {
        diaryEntries.push(entry);
        if (diaryEntries.length > 20000) diaryEntries = diaryEntries.slice(-20000); // 软上限 20000 篇/话题
        autoCleanDiary();
        saveData();
        invalidatePromptCache();
        renderDiaryPage();
      } else {
        // Topic switched mid-write: file it under the captured topic, not the current one.
        try {
          var rk = 'room_' + capAid + '_' + capRid;
          var rd = (await idbGet(rk)) || { messages: [] };
          rd.diaryEntries = Array.isArray(rd.diaryEntries) ? rd.diaryEntries : [];
          rd.diaryEntries.push(entry);
          if (rd.diaryEntries.length > 20000) rd.diaryEntries = rd.diaryEntries.slice(-20000);
          await idbPut(rk, rd);
        } catch (e2) {}
      }
      if (btn) { btn.textContent = PI18n.t("689c5a61d64bd9"); btn.style.opacity = '1'; }
      diaryWriting = false;
      showToast(PI18n.t("05fd2fae5b67f0"));
    } else {
      throw new Error('Empty response');
    }
  } catch(e) {
    _diaryFailCount++;
    console.error('Diary write error:', e);
    if (btn) { btn.textContent = PI18n.t("689c5a61d64bd9"); btn.style.opacity = '1'; }
    diaryWriting = false;
    if (e.name === 'AbortError') return;
    showToast(PI18n.t("5461934ee56734"));
  }
}

