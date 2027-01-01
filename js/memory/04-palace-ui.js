
function _pmemFiltered(list, now) {
  var q = _pmemQ.trim().toLowerCase();
  var out = list.filter(function (e) {
    if (_pmemFilterDate && pmemDateKey(e.time) !== _pmemFilterDate) return false;
    if (_pmemFilterCat === 'pinned' && !e.pinned) return false;
    else if (_pmemFilterCat === 'archived' && !e.archived) return false;
    else if (_pmemFilterCat === 'open' && e.status !== 'open') return false;
    else if (_pmemFilterCat && ['pinned','archived','open'].indexOf(_pmemFilterCat) < 0
        && e.category !== _pmemFilterCat && e.tier !== _pmemFilterCat) return false;
    if (_pmemFilterCat !== 'archived' && e.archived && !_pmemQ) return false;
    if (_pmemFilterSrc && e.source !== _pmemFilterSrc
        && !(e.sources || []).some(function (s) { return s.source === _pmemFilterSrc; })) return false;
    if (q) {
      var hay = (e.text + ' ' + (e.tags || []).join(' ') + ' ' + (e.emotion || '') + ' '
        + (PMEM_CATS[e.category] || '') + ' ' + pmemSourceLabel(e.source)).toLowerCase();
      if (hay.indexOf(q) < 0) return false;
    }
    return true;
  });
  var by = {
    time: function (a, b) { return (b.lastSeen || b.time) - (a.lastSeen || a.time); },
    importance: function (a, b) { return (b.importance - a.importance) || (b.time - a.time); },
    strength: function (a, b) { return pmemStrength(b, now) - pmemStrength(a, now); },
    recall: function (a, b) { return (b.recallCount - a.recallCount) || ((b.lastRecall || 0) - (a.lastRecall || 0)); },
    lastRecall: function (a, b) { return (b.lastRecall || 0) - (a.lastRecall || 0); },
    emotion: function (a, b) { return (b.emotionIntensity || 0) - (a.emotionIntensity || 0); }
  };
  return out.sort(by[_pmemSort] || by.time);
}

var _pmemStarById = {};
function pmemStarOpen(encId) {
  var id = decodeURIComponent(encId || ''), e = _pmemStarById[id];
  var box = document.getElementById('pmemStarDetail');
  if (!e || !box) return;
  var now = Date.now();
  box.innerHTML = "<div style=\"display:flex;gap:8px;align-items:flex-start\"><b style=\"flex:1\"><!--pi:0b7dce15a89305-->✨ 记忆原文<!--/pi--></b>"
    + "<button class=\"pent-btn\" style=\"padding:4px 10px\" onclick=\"document.getElementById('pmemStarDetail').style.display='none'\"><!--pi:3fd47edce45b36-->关闭<!--/pi--></button></div>"
    + '<div style="font-size:15px;line-height:1.8;white-space:pre-wrap;margin-top:8px">' + pmEsc(e.text) + '</div>'
    + '<div style="font-size:12px;color:var(--ink-soft);line-height:1.8;margin-top:8px">'
    + (e.tier === 'must' ? PI18n.t("23fe51a15d55a2") : PI18n.t("e7edb5bb675676")) + ' · ' + pmEsc(PMEM_CATS[e.category] || e.category)
    + PI18n.t("59acc1d019480b") + e.importance + PI18n.t("bcb483b1202163") + Math.round(pmemStrength(e, now) * 100) + '%<br>'
    + PI18n.t("ade40c8a060375") + _pmemFmtDateTime(e.time) + PI18n.t("26eea7779381bc") + (e.recallCount || 0) + PI18n.t("f81526efce1907")
    + ((e.tags && e.tags.length) ? "<br><!--pi:1d0fd5f9336d91-->标签<!--/pi--> " + e.tags.map(function (t) { return '#' + pmEsc(t); }).join(' ') : '')
    + (e.why ? "<br><!--pi:54d2d549b69603-->为什么记：<!--/pi-->" + pmEsc(e.why) : '')
    + '</div>' + _pmemLinksHTML(e);
  box.style.display = 'block';
  try { box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (err) {}
}
function _pmemStarHTML(list, now) {
  _pmemStarById = {};
  if (!list.length) return '';
  var cats = Object.keys(PMEM_CATS), W = 360, H = 300, pts = [];
  list.slice(0, 120).forEach(function(e,i){
    var ci = Math.max(0,cats.indexOf(e.category)), ang = ci / Math.max(1,cats.length) * Math.PI*2;
    var seed = 0; String(e.id||e.text).split('').forEach(function(ch){seed=(seed*31+ch.charCodeAt(0))%997});
    var rad = 42 + (seed % 72), x = W/2 + Math.cos(ang)*rad + ((seed%29)-14), y = H/2 + Math.sin(ang)*rad*.72 + ((seed%23)-11);
    _pmemStarById[e.id]=e; pts.push({e:e,x:Math.max(14,Math.min(W-14,x)),y:Math.max(14,Math.min(H-14,y)),ci:ci});
  });
  var lines='';
  for(var i=0;i<pts.length;i++)for(var j=i+1;j<pts.length;j++){
    var a=pts[i].e,b=pts[j].e,shared=(a.tags||[]).some(function(t){return (b.tags||[]).indexOf(t)>=0});
    if(shared||a.category===b.category)lines+='<line x1="'+pts[i].x+'" y1="'+pts[i].y+'" x2="'+pts[j].x+'" y2="'+pts[j].y+'" stroke="var(--accent,#7a9e7e)" stroke-opacity=".16" pointer-events="none"/>';
  }
  var stars=pts.map(function(p){var e=p.e,r=3+(e.importance||5)*.7,op=.25+pmemStrength(e,now)*.75;
    var col=e.emotionValence>0.05?'#e8a33d':(e.emotionValence<-0.05?'#6a8caf':'#9b8ec4');
    return '<g class="pmem-star" data-memory-id="'+pmEsc(e.id)+'" onclick="pmemStarOpen(\''+encodeURIComponent(e.id)+"')\" style=\"cursor:pointer\" role=\"button\" tabindex=\"0\" aria-label=\"打开记忆原文\" data-pi-aria-label=\"69828c299f63fc\">"
      +'<circle cx="'+p.x+'" cy="'+p.y+'" r="'+Math.max(16,r+10)+'" fill="transparent" pointer-events="all"/>'
      +'<circle cx="'+p.x+'" cy="'+p.y+'" r="'+r+'" fill="'+col+'" fill-opacity="'+op+'" pointer-events="none"><title>'+pmEsc(e.text)+PI18n.t("0cbb07cfb6c218")+e.importance+PI18n.t("f307571cd995d8")+(e.recallCount||0)+" <!--pi:2ee6b69fc2b576-->次）<!--/pi--></title></circle></g>"}).join('');
  var legend=cats.map(function(c,i){return '<span style="margin-right:8px">'+pmEsc(PMEM_CATS[c])+'</span>'}).join('');
  return '<div style="border:1px solid var(--line);border-radius:16px;padding:10px;margin-bottom:12px;background:radial-gradient(circle at 50% 45%,rgba(122,158,126,.16),transparent 65%)">'
    +'<svg viewBox="0 0 '+W+' '+H+"\" style=\"width:100%;height:auto;display:block\" role=\"img\" aria-label=\"记忆星图\" data-pi-aria-label=\"da82d958421af5\">"+lines+stars+'</svg>'
    +"<div style=\"font-size:11px;color:var(--ink-soft);line-height:1.7\"><!--pi:b55825d826c728-->✨ 星越大越重要，越亮记得越牢；同类别/同标签连线。点按星星打开原文。最多显示120颗。<!--/pi--><br>"+legend+'</div><div id="pmemStarDetail" style="display:none;margin-top:10px;padding:12px;border-radius:14px;background:var(--cream-card);color:var(--ink)"></div></div>';
}
function prMemoryContent() {
  var el = document.getElementById('pvueMemoryHost') || document.getElementById('paSettingsB'); if (!el) return;
  var convs = pmemConversations();
  if (!_pmemConvSel || !convs.some(function (c) { return c.conv === _pmemConvSel; })) {
    _pmemConvSel = pmemCurrentConv();
    if (!convs.some(function (c) { return c.conv === _pmemConvSel; })) _pmemConvSel = convs[0].conv;
  }
  var now = Date.now();
  var all = pmemLoad(_pmemConvSel);
  // 筛选值已不存在（删光该来源/切话题）时重置，避免下拉显示「全部」却实际在过滤
  if (_pmemFilterCat && _pmemFilterCat !== 'must' && _pmemFilterCat !== 'optional'
      && !PMEM_CATS[_pmemFilterCat]) _pmemFilterCat = '';
  if (_pmemFilterSrc && !all.some(function (e) {
    return (e.sources || []).some(function (x) { return x.source === _pmemFilterSrc; });
  })) _pmemFilterSrc = '';
  var list = _pmemFiltered(all, now);
  var _toolsOpen = !!(el.querySelector && el.querySelector('.af-tools') && el.querySelector('.af-tools').open);
  var h = "<div class=\"af-hero\"><div class=\"af-hero-copy\"><small>MEMORY PALACE</small><strong><!--pi:4e7fb344d10027-->记忆宫殿<!--/pi--></strong><p>" +
    (list.length === all.length ? all.length + PI18n.t("683fb2d8b04ec7") : list.length + ' / ' + all.length + PI18n.t("683fb2d8b04ec7")) + '</p></div><span class="af-hero-glyph" aria-hidden="true">✧</span></div>';
  var _helpStart = h.length;
  h += '<details style="font-size:12px;color:var(--ink-soft);margin-bottom:12px;line-height:1.7">' +
    "<summary style=\"cursor:pointer\"><!--pi:69283477f52a77-->ℹ️ 记忆是怎么工作的？<!--/pi--></summary>" +
    PI18n.t("85300681ebd5f5") +
    "<!--pi:fce2a972e12299-->身份/偏好禁忌/重要事件/承诺/关系变化必须记，琐事情绪梗按角色性格看情况记；说「记住……」立即记下。<!--/pi--><br>" +
    PI18n.t("dca6ef32029e1a") +
    PI18n.t("7819abd7ffe759") +
    PI18n.t("8aa14bb156e977") +
    '</details>';
  var _helpHtml=h.slice(_helpStart); h=h.slice(0,_helpStart);
  if (pmemHasQuarantine(_pmemConvSel)) {
    h += "<div style=\"font-size:12px;color:#c0392b;margin-bottom:12px\"><!--pi:c286f75ad29319-->⚠️ 这个话题有一份损坏的旧记忆数据，已隔离保存、不会被覆盖；下面显示的是完好的部分。<!--/pi--></div>";
  }
  // 房间 (upper) -> 话题 (under the room)
  var _roomOrder = [], _byRoom = {};
  convs.forEach(function (c) {
    if (!_byRoom[c.roomId]) { _byRoom[c.roomId] = { name: c.roomName, topics: [] }; _roomOrder.push(c.roomId); }
    _byRoom[c.roomId].topics.push(c);
  });
  _roomOrder.forEach(function (rid) {
    var g = _byRoom[rid];
    h += '<div class="af-room"><div class="af-room-title">🏠 ' + pmEsc(g.name) + '</div>';
    h += '<div class="af-room-topics">';
    g.topics.forEach(function (c) {
      var cnt = pmemLoad(c.conv).length;
      h += '<button class="pent-btn" aria-pressed="' + (_pmemConvSel === c.conv) + '" style="padding:6px 12px;font-size:12px;" onclick="pmemSelectConv(\'' + encodeURIComponent(c.conv) + '\')">💬 ' + pmEsc(c.topicName) + ' ' + cnt + '</button>';
    });
    h += '</div></div>';
  });
  var _toolStart=h.length;
  h += "<div class=\"af-actions\"><button class=\"pent-btn\" style=\"flex:1\" onclick=\"pmemExportTopic()\"><!--pi:dc459ca35b1064-->📤 导出本话题<!--/pi--></button>" +
    "<button class=\"pent-btn\" style=\"flex:1\" onclick=\"pmemImportTopic()\"><!--pi:c850a75f3a6e20-->📥 导入到本话题<!--/pi--></button>" +
    "<button class=\"pent-btn\" style=\"flex:1\" onclick=\"pmemExportAll()\"><!--pi:b293c30be8d7e3-->📦 导出全部<!--/pi--></button></div>";
  var _gc = pmemGraphCfg(), _dream = pmemLastDream(_pmemConvSel);
  h += "<div class=\"af-flow\"><button class=\"pent-btn af-secondary\" style=\"flex:1\" onclick=\"pmemDreamUI()\"><!--pi:1c87070ef035c0-->🌙 做梦整理<!--/pi--></button>"
    + "<button class=\"pent-btn af-secondary\" style=\"flex:1\" onclick=\"pmemExportObsidian()\"><!--pi:c5ef85afeda2d8-->🪨 导出 Obsidian<!--/pi--></button></div>";
  if (_dream && _dream.text) h += '<div style="font-size:12px;color:var(--ink-soft);white-space:pre-wrap;line-height:1.7;margin-bottom:8px">' + pmEsc(_dream.text) + '</div>';
  h += "<div style=\"font-size:11px;color:var(--ink-soft);margin-bottom:8px\"><!--pi:31b4a229d189c7-->📅 每日小账：<!--/pi-->"
    + pmemDailyLedger(_pmemConvSel, 7).map(function (d) { return d.date.slice(5) + (PI18n.lang()==='en'?' · ':' 记') + d.count + (d.must ? '(⭐' + d.must + ')' : ''); }).join(' · ') + '</div>';
  h += '<div style="display:flex;gap:12px;flex-wrap:wrap;font-size:12px;margin-bottom:12px">'
    + '<label><input type="checkbox" ' + (_gc.links ? 'checked' : '') + ' onchange="pmemGraphToggle(\'links\',this.checked)"> '+PI18n.s('🔗 双链联想')+'</label>'
    + '<label><input type="checkbox" ' + (_gc.serendipity ? 'checked' : '') + ' onchange="pmemGraphToggle(\'serendipity\',this.checked)"> '+PI18n.s('✨ 随机浮现')+'</label>'
    + '<label><input type="checkbox" ' + (_gc.mood ? 'checked' : '') + ' onchange="pmemGraphToggle(\'mood\',this.checked)"> '+PI18n.s('💗 心境共鸣')+'</label></div>';
  h += "<div class=\"af-search\"><input id=\"pmemRecallQ\" class=\"pent-inp\" style=\"flex:1;min-width:0\" placeholder=\"🔎 试召回：输入一句话，看它会想起什么…\" data-pi-placeholder=\"5572a79c1d5256\"><button class=\"pent-btn\" onclick=\"pmemRecallTestUI()\"><!--pi:30ab0aa6ecef15-->试召回<!--/pi--></button></div><div id=\"pmemRecallOut\"></div>";
  var _toolHtml=h.slice(_toolStart);h=h.slice(0,_toolStart);
  h += "<div class=\"af-add\"><input id=\"pmemAddInp\" class=\"pent-inp\" maxlength=\"500\" style=\"flex:1;min-width:0\" placeholder=\"手动记一条到这个话题…（每条最多500字）\" data-pi-placeholder=\"7d7db66eb74b2c\"><button class=\"pent-btn\" onclick=\"pmemManualAdd()\"><!--pi:393d172828bdb9-->记下<!--/pi--></button>" +
    "<button class=\"pent-btn af-secondary\" onclick=\"pmemConsolidateUI()\" title=\"把相似的记忆合并成一条\" data-pi-title=\"2b170771de2881\"><!--pi:84f836bc2412b3-->🧩 整理巩固<!--/pi--></button></div>";
  // 搜索 / 筛选 / 排序
  var srcs = {};
  all.forEach(function (e) { (e.sources || []).forEach(function (s) { srcs[s.source] = 1; }); });
  function sel(id, field, cur, options) {
    var s = '<select id="' + id + '" class="pent-inp" style="flex:1;min-width:0" onchange="pmemUISet(\'' + field + '\',this.value)">';
    options.forEach(function (o) {
      s += '<option value="' + pmEsc(o[0]) + '"' + (cur === o[0] ? ' selected' : '') + '>' + pmEsc(PI18n.s(o[1])) + '</option>';
    });
    return s + '</select>';
  }
  h += "<input id=\"pmemSearch\" class=\"pent-inp\" style=\"width:100%;margin-bottom:8px;box-sizing:border-box\" placeholder=\"🔍 搜索记忆（内容/标签/情感）…\" data-pi-placeholder=\"56d14db372e0db\" value=\""
    + pmEsc(_pmemQ) + '" oninput="pmemUISet(\'q\',this.value,event)" oncompositionend="pmemUISet(\'q\',this.value)">';
  h += '<div class="af-filters">'
    + sel('pmemCatSel', 'cat', _pmemFilterCat,
        [['', '全部类别'], ['must', '⭐必须记'], ['optional', '🍃看情况'], ['pinned', '📌钉选核心'], ['open', '⏳未解决'], ['archived', '🗄️已归档']]
          .concat(Object.keys(PMEM_CATS).map(function (k) { return [k, PMEM_CATS[k]]; })))
    + sel('pmemSrcSel', 'src', _pmemFilterSrc,
        [['', '全部来源']].concat(Object.keys(srcs).map(function (k) { return [k, pmemSourceLabel(k)]; })))
    + sel('pmemSortSel', 'sort', _pmemSort,
        [['time', '最近记录'], ['importance', '重要度'], ['strength', '当前强度'],
         ['recall', '想起次数'], ['lastRecall', '最近想起'], ['emotion', '情感强度']])
    + '</div>';
  h += '<div class="af-segment">' +
    [['list','📋 列表'],['timeline','🕰️ 时间线'],['calendar','📅 日历'],['star','✨ 星图']].map(function (v) {
      return '<button class="pent-btn" aria-pressed="' + (_pmemView === v[0]) + '" style="flex:1;padding:7px 4px;" onclick="pmemUISet(\'view\',\'' + v[0] + '\')">' + PI18n.s(v[1]) + '</button>';
    }).join('') + '</div>';
  h += '<details class="af-tools"' + (_toolsOpen ? ' open' : '') + "><summary><!--pi:d9ba464f68a6af-->记忆工具 · 导入导出 / 做梦 / 召回<!--/pi--></summary><div class=\"af-tools-inner\">" + _toolHtml + _helpHtml + '</div></details>';
  if (_pmemView === 'calendar') h += _pmemCalendarHTML(all);
  else if (_pmemView === 'star') h += _pmemStarHTML(list, now);
  else if (_pmemFilterDate) h += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;font-size:12px">' +
    "<span style=\"flex:1\"><!--pi:c85b21860df9ce-->📅 只看<!--/pi--> " + pmEsc(_pmemFilterDate) + " <!--pi:48a259dd11949d-->记下的记忆<!--/pi--></span>" +
    "<button class=\"pent-btn\" style=\"padding:4px 10px\" onclick=\"pmemUISet('date','')\"><!--pi:d68c450b1104f1-->清除日期<!--/pi--></button></div>";
  if (!all.length) h += PUI.empty('🏛️', PI18n.t("ad2c6f11a8a083"), PI18n.t("89f90c69edf6c3"));
  else if (!list.length) h += PUI.empty('🔍', PI18n.t("d3ec1b9a7bc310"), PI18n.t("60090832e00757"));
  var shownList = list.slice(0, _pmemShown);
  if (_pmemView === 'timeline') shownList = shownList.slice().sort(function (a, b) { return (b.time || 0) - (a.time || 0); });
  var _lastDay = '';
  shownList.forEach(function (e) {
    if (_pmemView === 'timeline') {
      var _day = pmemDateKey(e.time);
      if (_day !== _lastDay) { _lastDay = _day; h += '<div style="font-size:13px;font-weight:700;margin:14px 0 7px">🕰️ ' + pmEsc(_day || '日期未知') + '</div>'; }
    }
    var strength = Math.round(pmemStrength(e, now) * 100);
    var valenceTxt = e.emotionValence > 0.05 ? '偏积极 +' + e.emotionValence.toFixed(2)
      : (e.emotionValence < -0.05 ? '偏消极 ' + e.emotionValence.toFixed(2) : '中性');
    var srcTxt = (e.sources || []).map(function (s) {
      return pmemSourceLabel(s.source) + (s.count > 1 ? '×' + s.count : '');
    }).join('、') || pmemSourceLabel(e.source);
    var spanTxt = (e.lastSeen && e.firstSeen && e.lastSeen - e.firstSeen > 86400000)
      ? ' · 时间跨度 ' + _pmemFmtDate(e.firstSeen) + ' ~ ' + _pmemFmtDate(e.lastSeen) : '';
    var evidenceTxt = (e.evidence && e.evidence.length)
      ? "<div style=\"font-size:11px;color:var(--ink-soft);margin-top:2px\"><!--pi:70abff0b8cbb7a-->证据：「<!--/pi-->" + pmEsc(e.evidence[0].text) + '」</div>' : '';
    h += PUI.listRaw('<div style="flex:1;min-width:0">' +
      '<span class="af-memory-tag">' + (e.pinned ? PI18n.t("4c30571e984fe7") : '') + pmEsc(PMEM_KINDS[e.kind] || '经历') + '</span><div class="af-memory-text">' + pmEsc(e.text) + '</div>' +
      ((e.conflictWith && e.conflictWith.length) ? "<div style=\"font-size:11px;color:#c0392b\"><!--pi:6f36d9dbc3b6b5-->⚠️ 与另一条记忆有出入，以较新的为准，可手动删旧的<!--/pi--></div>" : '') +
      (e.why ? "<div style=\"font-size:11px;color:var(--ink-soft)\"><!--pi:54d2d549b69603-->为什么记：<!--/pi-->" + pmEsc(e.why) + '</div>' : '') +
      "<details class=\"af-meta\"><summary><!--pi:7df1f5dfc77726-->记忆详情 ·<!--/pi--> " + pmEsc(_pmemFmtDate(e.time)) + '</summary><div style="font-size:11px;color:var(--ink-soft);margin-top:3px;line-height:1.7">' +
      (e.tier === 'must' ? PI18n.t("23fe51a15d55a2") : PI18n.t("e7edb5bb675676")) + '·' + pmEsc(PMEM_CATS[e.category] || e.category) + '·' + pmEsc(PMEM_KINDS[e.kind] || '经历')
      + (e.status === 'open' ? PI18n.t("35d5131deeb62b") : (e.status === 'done' ? PI18n.t("b830aafcadb7ff") : ''))
      + (e.triggerAt ? ' · ⏰' + _pmemFmtDate(e.triggerAt) + PI18n.t("8f1b019dcf969f") : '')
      + ((e.links && e.links.length) ? PI18n.t("87148141b411bb") + e.links.length + PI18n.t("f004f1d84cf962") : '') +
      PI18n.t("59acc1d019480b") + e.importance + PI18n.t("d15610d1f93efa") + Math.round((e.confidence == null ? 0.7 : e.confidence) * 100) + '%<br>' +
      PI18n.t("6181ed6f97342c") + pmEsc(srcTxt) + PI18n.t("a1ce6a3640f972") + _pmemFmtDateTime(e.time) + spanTxt + '<br>' +
      PI18n.t("7ebc82d137c52f") + pmEsc(e.emotion || '无') + '（' + valenceTxt + PI18n.t("5d0653cdaaf583") + Math.round((e.emotionIntensity || 0) * 100) + '%）' +
      ((e.tags && e.tags.length) ? PI18n.t("c7218669096510") + e.tags.map(function (t) { return '#' + pmEsc(t); }).join(' ') : '') + '<br>' +
      PI18n.t("a24a624cb85f43") + (e.recallCount || 0) + PI18n.t("4f03a61d17c945") + _pmemFmtDateTime(e.lastRecall) +
      PI18n.t("70a45c72286070") + (e.occurrenceCount || 1) + PI18n.t("f81526efce1907") +
      ((e.consolidateCount || e.mergedCount) ? PI18n.t("fbc59ba91ba014") + Math.max(e.consolidateCount || 0, 0) + PI18n.t("7c49f49a9392e2") + (e.mergedCount || 0) + PI18n.t("624bee9cbd8427") : '') +
      ((e.revisions && e.revisions.length) ? PI18n.t("41188a4903a05b") + e.revisions.length + PI18n.t("f81526efce1907") : '') +
      '</div>' + evidenceTxt + '</details>' +
      '<div style="display:flex;align-items:center;gap:6px;margin-top:4px">' +
      '<div style="flex:1;height:5px;border-radius:3px;background:rgba(128,128,128,.25);overflow:hidden">' +
      '<div style="width:' + strength + '%;height:100%;background:var(--accent,#7a9e7e)"></div></div>' +
      "<span style=\"font-size:11px;color:var(--ink-soft)\"><!--pi:d358b496f9caca-->当前强度<!--/pi--> " + strength + '% · ' + pmemDecayState(e, now) + '</span></div>' +
      '</div>' +
      '<div class="af-mem-actions" style="display:flex;flex-direction:column;gap:2px;align-items:center">'
      + '<span onclick="pmemToggleField(\'' + pmEsc(e.id) + "','pinned')\" title=\"钉选核心（永不衰减、一直记着）\" data-pi-title=\"f71d5d9c92a807\" style=\"cursor:pointer;padding:3px;opacity:" + (e.pinned ? '1' : '.35') + '">📌</span>'
      + ((e.status === 'open' || e.status === 'done') ? '<span onclick="pmemToggleField(\'' + pmEsc(e.id) + "','status')\" title=\"标记已解决/未解决\" data-pi-title=\"7de93436219489\" style=\"cursor:pointer;padding:3px\">" + (e.status === 'open' ? '⏳' : '✅') + '</span>' : '')
      + '<span onclick="pmemToggleField(\'' + pmEsc(e.id) + "','archived')\" title=\"归档（淡去不删除，可恢复）/恢复\" data-pi-title=\"e915457a065769\" style=\"cursor:pointer;padding:3px;opacity:" + (e.archived ? '1' : '.35') + '">🗄️</span>'
      + '<span onclick="pmemDelete(\'' + pmEsc(e.id) + '\')" style="cursor:pointer;color:#c0392b;padding:3px">✕</span></div>',
      { cls: 'af-memory-card'+(e.pinned?' af-pinned':''), style: 'align-items:flex-start' });
  });
  if (list.length > shownList.length) h += "<button class=\"pent-btn\" onclick=\"pmemUISet('more','1')\" style=\"width:100%;margin-top:12px\"><!--pi:20c13d03e43ffc-->⬇️ 加载更多（已显示<!--/pi--> " + shownList.length + ' / ' + list.length + " <!--pi:34265e57698b1a-->条）<!--/pi--></button>";
  else if (list.length > PMEM_PAGE_SIZE) h += "<div style=\"text-align:center;font-size:12px;color:var(--ink-soft);margin-top:12px\"><!--pi:80de9ed46bbddc-->已显示全部<!--/pi--> " + list.length + " <!--pi:f004f1d84cf962-->条<!--/pi--></div>";
  if (all.length) h += "<button class=\"pent-btn af-danger\" onclick=\"pmemClearAll()\" style=\"width:100%;margin-top:14px;background:transparent;color:#c0392b;box-shadow:none;border:1px solid rgba(192,57,43,.4)\"><!--pi:7a06168e6e841b-->🗑️ 清空这个话题的记忆<!--/pi--></button>";
  el.style.overflow = 'auto'; PUI.setHTML(el, h, 'memory');
}
function pmemManualAdd() {
  var inp = document.getElementById('pmemAddInp');
  if (!inp || !inp.value.trim()) return;
  var ok = pmemAdd(_pmemConvSel || pmemCurrentConv(),
    { text: inp.value.trim().slice(0, PMEM_TEXT_MAX), importance: 7, tier: 'must', category: 'explicit', source: 'manual', confidence: 0.95 });
  prMemoryManager();
  if (typeof pnotify === 'function') {
    pnotify(ok ? { title: '🏛️ 已记下', icon: '✅' }
               : { title: '❌ 没记下', text: '保存失败（空间不足或数据损坏已隔离）', icon: '⚠️' });
  }
}
function pmemDelete(id) {
  var conv = _pmemConvSel || pmemCurrentConv();
  var victim = pmemLoad(conv).find(function (e) { return e.id === id; });
  pmemSave(conv, pmemLoad(conv).filter(function (e) { return e.id !== id; }));
  // 两边打通：删宫殿里的核心档案条目，聊天内记忆同步删（仅当前话题）
  if (victim && String(id).indexOf('flat_') === 0 && conv === pmemCurrentConv()
      && typeof memoryStore !== 'undefined' && Array.isArray(memoryStore)) {
    var k = (victim.tags && victim.tags[0]) || '';
    var before = memoryStore.length;
    memoryStore = memoryStore.filter(function (m) { return m.key !== k; });
    if (memoryStore.length < before && typeof saveData === 'function') saveData();
  }
  prMemoryManager();
}
async function pmemClearAll() {
  var conv = _pmemConvSel || pmemCurrentConv();
  var gen = typeof PRouter !== 'undefined' ? PRouter.generation() : null;
  var yes = typeof PUI !== 'undefined' && PUI.confirmAction
    ? await PUI.confirmAction(PI18n.t("6e25841e96d412"), {title:'清空话题记忆',confirmLabel:'清空'})
    : confirm(PI18n.t("809578621749ba"));
  if (!yes || (gen !== null && PRouter.generation() !== gen) || conv !== (_pmemConvSel || pmemCurrentConv())) return;
  pmemSave(conv, []);
  prMemoryManager();
}

// ── Export / import, per 房间 -> 话题 ──────────────────────────────
// 导出格式与旧版兼容（type/version/memories 不变，新字段是超集）。
function pmemTopicMeta(conv) {
  var c = pmemConversations().find(function (x) { return x.conv === conv; });
  if (c) return c;
  var pp = String(conv).split('::');
  return { conv: conv, roomId: pp[0], roomName: pp[0], topicId: pp[1] || 'default', topicName: pp[1] || 'default' };
}
function _pmemChecksum(data) {
  var s = JSON.stringify({ type: data.type, topics: data.topics || null,
    conv: data.conv || '', memories: data.memories || null, settings: data.settings || null });
  return (typeof phard !== 'undefined' && phard.checksum) ? phard.checksum(s) : _pmemHash(s);
}
function pmemExportTopic(conv) {
  conv = conv || _pmemConvSel || pmemCurrentConv();
  var meta = pmemTopicMeta(conv);
  var data = { type: 'pent-memory', version: 1, schema: 3, exportedAt: new Date().toISOString(),
    room: { id: meta.roomId, name: meta.roomName },
    topic: { id: meta.topicId, name: meta.topicName },
    conv: conv, memories: pmemLoad(conv),
    settings: { graph: pmemGraphCfg(), dream: pmemLastDream(conv) } };
  data.checksum = _pmemChecksum(data);
  var label = meta.roomName + '-' + meta.topicName + '-记忆-' + new Date().toISOString().slice(0, 10) + '.json';
  if (typeof saveFileToDevice === 'function') saveFileToDevice(label, JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
  return data;
}
function pmemExportAll() {
  var topics = pmemConversations().map(function (c) {
    return { room: { id: c.roomId, name: c.roomName }, topic: { id: c.topicId, name: c.topicName },
             conv: c.conv, memories: pmemLoad(c.conv), dream: pmemLastDream(c.conv) };
  });
  var data = { type: 'pent-memory-all', version: 1, schema: 3, exportedAt: new Date().toISOString(),
    topics: topics, settings: { graph: pmemGraphCfg() } };
  data.checksum = _pmemChecksum(data);
  if (typeof saveFileToDevice === 'function')
    saveFileToDevice('记忆宫殿-全部房间话题-' + new Date().toISOString().slice(0, 10) + '.json',
                     JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
  return data;
}
// 导入合并：逐条校验归一化（类型/范围/长度），按 id/原文/近重复去重合并，
// 超上限按价值截断（必须记/重要度/置信度/鲜活优先），不按新旧一刀切。
// 返回新增条数；statsOut 可选，带回 {added, merged, skipped, ok}。
function pmemMergeInto(conv, memories, statsOut) {
  var stats = { added: 0, merged: 0, skipped: 0, ok: true };
  if (!Array.isArray(memories)) { stats.ok = false; if (statsOut) Object.assign(statsOut, stats); return 0; }
  var cur = pmemLoad(conv), ids = {}, now = Date.now();
  cur.forEach(function (e) { ids[e.id] = 1; });
  memories.slice(0, 10000).forEach(function (raw) {
    var ev = pmemNormalize(raw, now);
    if (!ev) { stats.skipped++; return; }
    if (!raw.source) ev.source = 'import';
    if (ids[ev.id]) {
      // 同 id 视为同一条：内容没更新就跳过（同一文件重复导入不灌次数/置信度），
      // 更新版才合并，且次数取大不叠加。
      var same = cur.find(function (e) { return e.id === ev.id; });
      if (same) {
        if (same.text === ev.text && (ev.updatedAt || 0) <= (same.updatedAt || 0)
            && (ev.occurrenceCount || 1) <= (same.occurrenceCount || 1)) { stats.skipped++; return; }
        _pmemMergeIntoEvent(same, ev, { now: now, countMode: 'max',
          preferText: (ev.updatedAt || 0) > (same.updatedAt || 0) ? 'incoming' : 'longer' });
        stats.merged++; return;
      }
    }
    var exact = cur.find(function (e) { return e.text === ev.text; });
    if (exact) {
      if ((ev.occurrenceCount || 1) <= (exact.occurrenceCount || 1)
          && (ev.updatedAt || 0) <= (exact.updatedAt || 0)) { stats.skipped++; return; }
      _pmemMergeIntoEvent(exact, ev, { now: now, countMode: 'max' });
      stats.merged++; return;
    }
    var before = cur.length;
    var r = _pmemAddToList(cur, Object.assign({}, ev, { evidence: ev.evidence }), now);
    if (!r) { stats.skipped++; return; }
    ids[r.item.id] = 1;
    if (cur.length > before) stats.added++; else stats.merged++;
  });
  if (memories.length > 10000) stats.skipped += memories.length - 10000;
  // 清掉指向不存在记忆的双链/矛盾标记（导入子集时不留悬空引用）
  var _live = {}; cur.forEach(function (e) { _live[e.id] = 1; });
  cur.forEach(function (e) {
    e.links = (e.links || []).filter(function (x) { return _live[x] && x !== e.id; });
    e.conflictWith = (e.conflictWith || []).filter(function (x) { return _live[x] && x !== e.id; });
  });
  cur = _pmemTrimByValue(cur, PMEM_CAP, now);
  if ((stats.added || stats.merged) && !pmemSave(conv, cur)) stats.ok = false;
  if (statsOut) Object.assign(statsOut, stats);
  return stats.ok ? stats.added : 0;
}
function _pmemSafeIdPart(v) {
  return _pmemStr(v, 80).replace(/::/g, '_').trim() || 'default';
}
// 导入的房间 id 若以 extract_/migrated_ 开头，会撞上旧游标/迁移标记键
// （pent_mem3_extract_<conv> 等），加前缀避开，记忆不丢也不串键。
function _pmemSafeRoomPart(v) {
  var s = _pmemSafeIdPart(v);
  return /^(extract_|migrated_)/.test(s) ? 'r_' + s : s;
}
function _pmemRestoreSettings(data, convForDream) {
  try {
    var g = data && data.settings && data.settings.graph;
    if (g && typeof g === 'object') {
      PStore.ls.setJSON('pent_memgraph_cfg',
        { links: g.links !== false, serendipity: g.serendipity !== false, mood: g.mood !== false });
    }
    var dream = data && data.settings && data.settings.dream;
    if (dream && dream.text && convForDream)
      PStore.ls.setJSON('pent_mem4_dream_' + convForDream,
        { at: +dream.at || Date.now(), text: _pmemStr(dream.text, 4000) });
  } catch (e) {}
}
function pmemImportData(data, targetConv, statsOut) {
  targetConv = targetConv || _pmemConvSel || pmemCurrentConv();
  var agg = { added: 0, merged: 0, skipped: 0, ok: true };
  function done(n) { if (statsOut) Object.assign(statsOut, agg); return n; }
  if (!data || typeof data !== 'object') { agg.ok = false; return done(-1); }
  // 带校验和的导出先验：文件损坏/被改过整份拒绝，不写一半（旧导出无校验和照常导）
  if (!Array.isArray(data) && data.checksum && data.checksum !== _pmemChecksum(data)) {
    agg.ok = false; agg.checksumBad = true; return done(-2);
  }
  if (Array.isArray(data)) {   // 裸数组旧导出
    var st0 = {}; var n0 = pmemMergeInto(targetConv, data, st0);
    agg.added += st0.added || 0; agg.merged += st0.merged || 0; agg.skipped += st0.skipped || 0;
    if (!st0.ok) agg.ok = false;
    return done(n0);
  }
  if (data.type === 'pent-memory-all' && Array.isArray(data.topics)) {
    var total = 0;
    data.topics.slice(0, 200).forEach(function (t) {
      if (!t || !Array.isArray(t.memories)) { agg.skipped++; return; }
      var conv = (t.room && t.topic)
        ? pmemConv(_pmemSafeRoomPart(t.room.id), _pmemSafeIdPart(t.topic.id))
        : (typeof t.conv === 'string' && t.conv.indexOf('::') > 0
            ? pmemConv(_pmemSafeRoomPart(t.conv.split('::')[0]),
                       _pmemSafeIdPart(t.conv.split('::').slice(1).join('_')))
            : null);
      if (!conv) { agg.skipped++; return; }
      var st = {}; total += pmemMergeInto(conv, t.memories, st);
      agg.added += st.added || 0; agg.merged += st.merged || 0; agg.skipped += st.skipped || 0;
      if (!st.ok) agg.ok = false;
      if (t.dream && t.dream.text) {
        try { PStore.ls.setJSON('pent_mem4_dream_' + conv,
          { at: +t.dream.at || Date.now(), text: _pmemStr(t.dream.text, 4000) }); } catch (e) {}
      }
    });
    _pmemRestoreSettings(data, null);
    return done(total);
  }
  var mems = data.memories || data.memoryStore;
  if (!Array.isArray(mems)) { agg.ok = false; return done(-1); }
  // Old memoryStore entries are {key,value}; pmemNormalize handles them.
  var st1 = {}; var n1 = pmemMergeInto(targetConv, mems, st1);
  agg.added += st1.added || 0; agg.merged += st1.merged || 0; agg.skipped += st1.skipped || 0;
  if (!st1.ok) agg.ok = false;
  if (agg.ok) _pmemRestoreSettings(data, targetConv);
  return done(n1);
}
function pmemImportTopic() {
  var inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'application/json,.json';
  inp.onchange = function () {
    var f = inp.files && inp.files[0]; if (!f) return;
    if (f.size > 32 * 1024 * 1024) {
      if (typeof pnotify === 'function') pnotify({ title: PI18n.t("cb6e6369cca023"), text: PI18n.t("43fdb171fa3c75"), icon: '⚠️' });
      return;
    }
    var r = new FileReader();
    r.onload = function (e) {
      try {
        var data = JSON.parse(e.target.result);
        var target = _pmemConvSel || pmemCurrentConv();
        var meta = pmemTopicMeta(target);
        var isAll = data && data.type === 'pent-memory-all';
        if (!confirm(isAll ? PI18n.t("d66bb5c8ccea30")
                           : PI18n.t("a283e9ef78d4aa") + meta.roomName + ' → ' + meta.topicName + PI18n.t("2f244d382c1e1f"))) return;
        var stats = {};
        var n = pmemImportData(data, target, stats);
        if (n === -2) { if (typeof pnotify === 'function') pnotify({ title: PI18n.t("09209eb70a6bca"), text: PI18n.t("7d3186025f9445"), icon: '⚠️' }); return; }
        if (n < 0) { if (typeof pnotify === 'function') pnotify({ title: PI18n.t("cee517136e46e7"), icon: '⚠️' }); return; }
        prMemoryManager();
        if (typeof pnotify === 'function') pnotify({ title: PI18n.t("c472f22b599935"),
          text: PI18n.t("d763c8f36471b6") + (stats.added || 0) + PI18n.t("6479f57b453b8f") + (stats.merged || 0) +
                PI18n.t("3d58346bb148f4") + (stats.skipped || 0) + PI18n.t("e80755c8f42d12"), icon: '✅' });
      } catch (ex) {
        if (typeof pnotify === 'function') pnotify({ title: PI18n.t("db2d032b82645f"), text: ex.message, icon: '⚠️' });
      }
    };
    r.readAsText(f);
  };
  inp.click();
}
// Note an interaction event into a topic's long-term memory
// (forum / moments / sms / games), so it is not forgotten.
// opts 可选：{source, category, tier, confidence, tags, emotion...}
function pmemNote(conv, text, importance, opts) {
  try {
    opts = opts || {};
    return pmemAdd(conv || pmemCurrentConv(), Object.assign({}, opts, {
      text: text, importance: importance || opts.importance || 5,
      tier: opts.tier || 'optional', category: opts.category || 'daily',
      source: opts.source || 'interaction'
    }));
  } catch (e) { return null; }
}

// ── 两边打通：聊天内记忆(memoryStore 核心档案) ⇄ 记忆宫殿(唯一长期库) ──
// 宫殿是 source of truth；核心档案是它的镜像视图（名字/爱好等快查事实）。
// 同步用确定性 id flat_<key哈希>，重复同步只更新不新增；删除双向同步；
// 自动清理只清镜像，宫殿长期保留，不会因镜像清理丢记忆，也不会复活。
function pmemFlatId(key) { return 'flat_' + _pmemHash('flat|' + String(key || '')); }
var _PMEM_FLAT_CORE = ['名字','身份信息','爱好','喜欢吃的','重要日期','健康相关','生活状态','性格特点'];
function pmemSyncFlat(conv, flatList) {
  try {
    if (!Array.isArray(flatList) || !flatList.length) return 0;
    conv = conv || pmemCurrentConv();
    var list = pmemLoad(conv), now = Date.now(), n = 0;
    flatList.slice(-500).forEach(function (m) {
      if (!m || !m.key || m.value == null || !String(m.value).trim()) return;
      var core = _PMEM_FLAT_CORE.indexOf(m.key) >= 0;
      var r = _pmemAddToList(list, {
        id: pmemFlatId(m.key), text: m.key + '：' + String(m.value).slice(0, 280),
        tier: 'must', category: core ? 'identity' : 'preference',
        importance: core ? 9 : 7, source: 'flat', confidence: 0.9,
        tags: [String(m.key).slice(0, 24)], time: m.time || now
      }, now);
      if (r) n++;
    });
    if (n) pmemSave(conv, _pmemTrimByValue(list, PMEM_CAP, now));
    return n;
  } catch (e) { return 0; }
}
function pmemRemoveFlat(conv, key) {
  try {
    conv = conv || pmemCurrentConv();
    var id = pmemFlatId(key);
    pmemSave(conv, pmemLoad(conv).filter(function (e) { return e.id !== id; }));
  } catch (e) {}
}

function prMemoryManager(){pentVueMount('memory');}

// ── v4.6 记忆大改造 UI 动作 ─────────────────────────────────────
function pmemToggleField(id, field) {
  var conv = _pmemConvSel || pmemCurrentConv();
  var list = pmemLoad(conv), hit = null;
  list.forEach(function (e) {
    if (e.id !== id) return; hit = e;
    if (field === 'pinned') e.pinned = !e.pinned;
    else if (field === 'archived') e.archived = !e.archived;
    else if (field === 'status') e.status = e.status === 'open' ? 'done' : 'open';
    e.updatedAt = Date.now();
  });
  if (hit && pmemSave(conv, list) && typeof showToast === 'function') {
    showToast(field === 'pinned' ? (hit.pinned ? PI18n.t("a0714edf542752") : PI18n.t("b670c051de177b"))
      : field === 'archived' ? (hit.archived ? PI18n.t("5a581d087ccd77") : PI18n.t("3617f737f437e9"))
      : (hit.status === 'done' ? PI18n.t("1759e8ef8cad35") : PI18n.t("eb45e62f534805")));
  }
  prMemoryManager();
}
function _pmemLinksHTML(e) {
  var list = pmemLoad(_pmemConvSel || pmemCurrentConv());
  var byId = {}; list.forEach(function (x) { byId[x.id] = x; });
  var out = (e.links || []).map(function (id) { return byId[id]; }).filter(Boolean);
  var back = pmemBacklinks(list, e.id).filter(function (x) { return (e.links || []).indexOf(x.id) < 0; });
  if (!out.length && !back.length) return '';
  function row(x, label) {
    return '<div style="font-size:12px;margin-top:4px">' + label + ' <span style="cursor:pointer;text-decoration:underline" onclick="pmemStarOpen(\'' + encodeURIComponent(x.id) + '\')">' + pmEsc(x.text.slice(0, 40)) + '…</span></div>';
  }
  // 点开关联记忆前先把星图索引补全（列表视图里 _pmemStarById 可能没这条）
  out.concat(back).forEach(function (x) { _pmemStarById[x.id] = x; });
  return '<div style="margin-top:8px">' + out.map(function (x) { return row(x, '🔗 连着'); }).join('')
    + back.map(function (x) { return row(x, '↩ 被连着'); }).join('') + '</div>';
}
function pmemDreamUI() {
  var text = pmemDreamDigest(_pmemConvSel || pmemCurrentConv());
  if (typeof showToast === 'function') showToast(PI18n.t("2e080c9acc869b"));
  prMemoryManager();
  return text;
}
function pmemRecallTestUI() {
  var inp = document.getElementById('pmemRecallQ'), out = document.getElementById('pmemRecallOut');
  if (!inp || !out) return;
  var rows = pmemRecallExplain(_pmemConvSel || pmemCurrentConv(), inp.value, 6);
  out.innerHTML = rows.length ? rows.map(function (r) {
    var p = r.parts;
    return '<div style="font-size:12px;line-height:1.7;margin-bottom:6px">· ' + pmEsc(r.ev.text.slice(0, 60))
      + "<br><span style=\"color:var(--ink-soft)\"><!--pi:e7a8b80ee9e51c-->总分<!--/pi--> " + p.total.toFixed(2) + ' = 相关 ' + p.relevance.toFixed(2)
      + PI18n.t("f642757ffccab6") + p.importance.toFixed(2) + PI18n.t("895f5ba6fe40f7") + p.freshness.toFixed(2)
      + PI18n.t("f04b660177a817") + p.emotion.toFixed(2) + PI18n.t("6b96d66bdaf7c4") + (p.mood || 0).toFixed(2)
      + PI18n.t("26eea7779381bc") + p.recall.toFixed(2) + '</span></div>';
  }).join('') : "<div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:ab8de9debe1407-->没有可召回的记忆<!--/pi--></div>";
}
// 导出 Obsidian 兼容 Markdown：frontmatter 元数据 + [[双链]]，本地生成不联网
function pmemExportObsidian(conv) {
  conv = conv || _pmemConvSel || pmemCurrentConv();
  var list = pmemLoad(conv), byId = {};
  list.forEach(function (e) { byId[e.id] = e; });
  function title(e) { return e.text.replace(/[\[\]#|\\]/g, '').slice(0, 30); }
  var md = list.map(function (e) {
    var fm = ['---', 'id: ' + e.id, 'kind: ' + (e.kind || 'episode'), 'category: ' + e.category,
      'importance: ' + e.importance, 'valence: ' + e.emotionValence, 'arousal: ' + e.emotionIntensity,
      'pinned: ' + !!e.pinned, 'status: ' + (e.status || ''), 'archived: ' + !!e.archived,
      'tags: [' + (e.tags || []).join(', ') + ']', 'created: ' + new Date(e.time).toISOString(), '---'].join('\n');
    var links = (e.links || []).map(function (id) { return byId[id] ? '[[' + title(byId[id]) + ']]' : ''; }).filter(Boolean);
    return fm + '\n\n# ' + title(e) + '\n\n' + e.text + (e.why ? '\n\n> 为什么记：' + e.why : '')
      + (links.length ? '\n\n关联：' + links.join(' ') : '');
  }).join('\n\n---\n\n');
  if (typeof saveFileToDevice === 'function')
    saveFileToDevice('记忆宫殿-Obsidian-' + new Date().toISOString().slice(0, 10) + '.md', md, 'text/markdown;charset=utf-8');
  return md;
}
