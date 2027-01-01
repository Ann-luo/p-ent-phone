// 查手机 / 反查手机共用层（借鉴糯米机「AI 看手机、用户反看 AI」的思路，
// 自行实现，不抄代码）。隔离规则：层级 房间（角色）-> 话题；一次查阅只
// 收集所选房间下所选话题的数据，同位体（同角色其他话题）和其他角色
// 一律不读。结果只写回所选话题，绝不串到当前话题。每次查阅留痕，
// 界面可见（pent_chk_log，本机保存，最多 50 条）。
function pchkAgentOf(aid) {
  return (typeof agents !== 'undefined' && Array.isArray(agents) && agents.find(function (a) { return a.id === aid; }))
    || { id: aid, name: 'AI', avatar: '🤖', personaTemplate: '' };
}
function pchkTopicName(aid, rid) {
  var rms = (typeof rooms !== 'undefined' && rooms && rooms[aid]) ? rooms[aid] : [{ id: 'default', name: '日常' }];
  var r = rms.find(function (x) { return x.id === rid; });
  return r ? (r.name || r.id) : rid;
}
function pchkEsc(t) {
  return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function _pchkArr(v) { return Array.isArray(v) ? v : []; }
// ── 查阅痕迹 ──────────────────────────────────────────────────────
function pchkLogLoad() {
  try { var a = PStore.ls.getJSON('pent_chk_log', []); return Array.isArray(a) ? a : []; }
  catch (e) { return []; }
}
function pchkLogAdd(type, aid, rid, summary) {
  var log = pchkLogLoad();
  log.unshift({
    id: 'log_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    type: type, // check 查手机 / reverse 反查 / proactive 定时查
    roomId: aid, roomName: pchkAgentOf(aid).name,
    topicId: rid, topicName: pchkTopicName(aid, rid),
    time: Date.now(), summary: String(summary || '').slice(0, 120)
  });
  try { PStore.ls.setJSON('pent_chk_log', log.slice(0, 50)); } catch (e) {}
  return log[0];
}
function pchkLogHTML() {
  var log = pchkLogLoad();
  var names = { check: '📊 查手机', reverse: '📱 AI小手机', proactive: '⏰ 定时查手机' };
  var h = "<div style=\"font-size:12px;color:#aaa;margin:10px 4px 6px\"><!--pi:18ed5cfb939952-->🧾 查阅痕迹（谁查了哪个话题，界面可见）<!--/pi--></div>";
  if (!log.length) return h + "<div style=\"font-size:12px;color:#777;margin:0 4px\"><!--pi:0a76fb7b4cc54c-->还没有查阅记录<!--/pi--></div>";
  log.slice(0, 10).forEach(function (e) {
    var d = new Date(e.time);
    h += '<div style="font-size:12px;color:#bbb;padding:6px 4px;border-bottom:1px solid rgba(255,255,255,.06)">' +
      PI18n.s(names[e.type] || e.type) + ' · 🏠 ' + pchkEsc(e.roomName) + ' → 💬 ' + pchkEsc(e.topicName) +
      ' · ' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' +
      String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') +
      (e.summary ? '<div style="color:#888;margin-top:2px">' + pchkEsc(e.type==='reverse'&&e.summary==='拿起了它的小手机（锁屏）'?PI18n.s(e.summary):e.summary) + '</div>' : '') + '</div>';
  });
  return h;
}
// ── 数据收集：只读所选 房间->话题 ────────────────────────────────
async function pchkCollect(aid, rid) {
  try {
    var ag = pchkAgentOf(aid);
    var d = '时间：' + new Date().toLocaleString('zh-CN') + '。\n';
    d += '查阅范围：🏠 房间「' + ag.name + '」→ 💬 话题「' + pchkTopicName(aid, rid) +
      '」（只看这个话题，其他话题和角色不在范围内）。\n';
    var rd = null;
    try { rd = await idbGet('room_' + aid + '_' + rid); } catch (e) {}
    if (rd && Array.isArray(rd.messages) && rd.messages.length) {
      var u = rd.messages.filter(function (m) { return m.role === 'user'; }).length;
      d += '\n本话题消息：' + rd.messages.length + ' 条（她 ' + u + '，你 ' + (rd.messages.length - u) + '）。\n';
      d += '【最近聊天】\n';
      rd.messages.slice(-5).forEach(function (m) {
        d += (m.role === 'user' ? '她' : '你') + '：' + String(m.text || '').substring(0, 80) + '\n';
      });
    } else d += '\n本话题还没有聊天记录。\n';
    if (rd && Array.isArray(rd.memoryStore) && rd.memoryStore.length) {
      d += '\n【本话题记忆条目】\n';
      rd.memoryStore.slice(-10).forEach(function (m) { if (m) d += '- ' + m.key + '：' + m.value + '\n'; });
    }
    if (typeof pmemLoad === 'function') {
      var palace = _pchkArr(pmemLoad(pmemConv(aid, rid)));
      if (palace.length) {
        d += '\n【记忆宫殿·本话题 ' + palace.length + ' 条】\n';
        palace.slice().sort(function (a, b) { return (b.importance || 5) - (a.importance || 5); })
          .slice(0, 8).forEach(function (e) {
            d += '- ' + (e.tier === 'must' ? '⭐' : '') + e.text + '\n';
          });
      }
    }
    if (rd && Array.isArray(rd.diaryEntries) && rd.diaryEntries.length) {
      d += '\n【最近日记】\n';
      rd.diaryEntries.slice(-3).forEach(function (e) {
        d += '- ' + String(e.content || '').substring(0, 80) + '\n';
      });
    }
    if (rd && Array.isArray(rd.todos) && rd.todos.length) {
      var open = rd.todos.filter(function (t) { return !t.done; });
      if (open.length) d += '\n待办：' + open.length + ' 个未完成\n';
    }
    if (rd && rd.moodValue !== undefined)
      d += '\n心情：' + (rd.moodValue >= 80 ? '很好' : rd.moodValue >= 60 ? '不错' : '一般') + '\n';
    try {
      var sms = (typeof psmsGetMsgs === 'function') ? await psmsGetMsgs(aid, rid) : [];
      if (sms && sms.length) {
        d += '\n【最近短信·本话题】\n';
        sms.slice(-5).forEach(function (m) {
          d += (m.role === 'ai' ? '你' : '她') + '：' + String(m.text || '').substring(0, 80) + '\n';
        });
      }
    } catch (e) {}
    // 朋友圈按房间（角色）共享，注明范围，不读其他角色的。
    try {
      var md = await idbGet('agent_' + aid + '_moments');
      if (Array.isArray(md) && md.length) {
        d += '\n【最近朋友圈·本房间共享】\n';
        md.slice(-3).forEach(function (m) { d += '- ' + String(m.content || '').substring(0, 80) + '\n'; });
      }
    } catch (e) {}
    // 论坛只带归属本话题的帖子。
    try {
      var posts = (typeof pforumGetPosts === 'function') ? await pforumGetPosts() : [];
      var mine = _pchkArr(posts).filter(function (p) { return p && p.agentId === aid && p.roomId === rid; });
      if (mine.length) {
        d += '\n【论坛·归属本话题的帖子 ' + mine.length + ' 篇】\n';
        mine.slice(-3).forEach(function (p) { d += '- 《' + (p.title || '') + '》\n'; });
      }
    } catch (e) {}
    // 相册/文件/音乐是全机共用，只报数量不读内容。
    var counts = [];
    try { counts.push('相册 ' + _pchkArr(await idbGet('pent_photos')).length + ' 张'); } catch (e) {}
    try { counts.push('文件 ' + _pchkArr(await idbGet('pent_files')).length + ' 个'); } catch (e) {}
    try { counts.push('音乐 ' + _pchkArr(await idbGet('pent_music')).length + ' 首'); } catch (e) {}
    if (counts.length) d += '\n全机计数（只数数量）：' + counts.join('、') + '。';
    // 查手机限长：收集内容封顶，防上下文滚雪球烧 token
    if (typeof phard !== 'undefined') d = phard.compressText(d, pctx('checkChars'));
    return d;
  } catch (e) { return '数据收集出错：' + (e.message || '未知错误'); }
}
// 结果只写回所选话题：选中话题就是当前话题才走全局 messages，
// 否则直接写那个话题的存档，绝不串到当前话题。
var _pchkPostChain = {};
function pchkPostToTopic(aid, rid, msg) {
  // 同话题写回串行化：并发 read-modify-write 不互相覆盖丢消息
  var ck = aid + '\n' + rid;
  var run = (_pchkPostChain[ck] || Promise.resolve()).then(function () {
    return _pchkPostToTopicNow(aid, rid, msg);
  });
  _pchkPostChain[ck] = run.catch(function () {});
  return run;
}
async function _pchkPostToTopicNow(aid, rid, msg) {
  if (aid === (typeof activeAgentId !== 'undefined' && activeAgentId) &&
      rid === (typeof activeRoomId !== 'undefined' && activeRoomId) &&
      typeof messages !== 'undefined' && Array.isArray(messages)) {
    messages.push(msg);
    if (typeof appendMessageRow === 'function') try { appendMessageRow(msg); } catch (e) {}
    if (typeof saveRoomData === 'function') try { saveRoomData(); } catch (e) {}
    return 'current';
  }
  var key = 'room_' + aid + '_' + rid;
  var rd;
  try { rd = await idbGet(key); }
  catch (e) { throw e; }   // 读失败绝不拿空存档整表覆盖该话题
  if (rd != null && (typeof rd !== 'object' || Array.isArray(rd))) throw new Error('话题存档数据异常，未写入');
  rd = rd || { messages: [] };
  if (!Array.isArray(rd.messages)) rd.messages = [];
  rd.messages.push(msg);
  await idbPut(key, rd);
  return 'stored';
}
// 三格式统一接入（pchatCompletion），不再依赖旧 apiKey/DeepSeek 路径。
async function pchkRunAI(type, aid, rid) {
  var ag = pchkAgentOf(aid);
  var data = await pchkCollect(aid, rid);
  var persona = ag.personaTemplate ? String(ag.personaTemplate).substring(0, 500) : '你是一个AI助手';
  var scene = type === 'reverse'
    ? ag.name + '正在被用户反查手机——用户想看你对她的了解程度。请以' + ag.name +
      '的身份和性格展示你掌握的关于她的信息，像朋友聊天，不要像机器人汇报。控制在5-8句话。'
    : ag.name + '正在使用查手机功能查看这个话题的数据。请以' + ag.name +
      '的身份和性格来分析——可以吐槽、关心、开玩笑，不要像机器人汇报。控制在5-8句话。';
  var sys = persona + '\n\n现在是' + new Date().toLocaleString('zh-CN') + '。' + scene +
    '\n只能依据下面这个话题的数据，不要提其他话题或角色的事。\n\n' + data;
  var fullText = await pchatCompletion(
    [{ role: 'system', content: sys }, { role: 'user', content: type === 'reverse' ? '你都了解我什么？' : '看看我的手机吧' }],
    { stream: false, temperature: 0.8, maxTokens: 600 });
  return { data: data, text: String(fullText || '').trim() };
}
function pchkBubbleHTML(label, text) {
  return '<div style="display:flex;flex-direction:column;align-items:flex-start;margin:8px 0">' +
    '<span style="font-size:10px;color:var(--ink-soft)">' + pchkEsc(label) + '</span>' +
    '<div style="max-width:90%;padding:10px 14px;border-radius:2px 12px 12px 12px;background:var(--bubble-other);color:var(--ink);border:1px solid var(--line);font-size:14px;line-height:1.6;word-break:break-word">' +
    pchkEsc(text).replace(/\n/g, '<br>') + '</div></div>';
}
function pchkSelHTML(prefix, aid, rid) {
  var sel = '<select id="' + prefix + 'Agent" onchange="' + prefix + 'UpdateRooms()" style="font-size:13px;padding:4px 8px;background:rgba(255,255,255,.08);color:#fff;border:none;border-radius:8px;max-width:150px">';
  (typeof agents !== 'undefined' && Array.isArray(agents) ? agents : []).forEach(function (a) {
    sel += '<option value="' + pchkEsc(a.id) + '"' + (a.id === aid ? ' selected' : '') + '>🏠 ' +
      pchkEsc(/^(data:|https?:|blob:)/i.test(a.avatar||'')?'🤖':(a.avatar||'🤖')) + ' ' + pchkEsc(a.name) + '</option>';
  });
  sel += '</select>';
  var rms = (typeof rooms !== 'undefined' && rooms && rooms[aid]) ? rooms[aid] : [{ id: 'default', name: '日常' }];
  var rsel = '<select id="' + prefix + 'Room" style="font-size:12px;padding:4px 6px;background:rgba(255,255,255,.08);color:#fff;border:none;border-radius:8px;max-width:110px">';
  rms.forEach(function (r) {
    rsel += '<option value="' + pchkEsc(r.id) + '"' + (r.id === rid ? ' selected' : '') + '>💬 ' + pchkEsc(r.name || r.id) + '</option>';
  });
  return sel + rsel + '</select>';
}
function pchkUpdateRoomsFor(prefix) {
  var sel = document.getElementById(prefix + 'Agent');
  var aid = sel ? sel.value : activeAgentId;
  var rsel = document.getElementById(prefix + 'Room');
  if (!rsel) return;
  rsel.innerHTML = '';
  var rms = (typeof rooms !== 'undefined' && rooms && rooms[aid]) ? rooms[aid] : [{ id: 'default', name: '日常' }];
  rms.forEach(function (r) {
    var o = document.createElement('option');
    o.value = r.id; o.textContent = '💬 ' + (r.name || r.id);
    if (aid === activeAgentId && r.id === activeRoomId) o.selected = true;
    rsel.appendChild(o);
  });
}
// ── 查手机 App ────────────────────────────────────────────────────
async function prCheckContent() {
  var el = (document.getElementById('pvueCheckHost')); if (!el) return;
  el.style.overflow = 'hidden';
  el.innerHTML = '<div style="display:flex;flex-direction:column;height:100%">' +
    '<div style="display:flex;align-items:center;padding:8px 12px;gap:6px;border-bottom:1px solid rgba(255,255,255,.08);flex-shrink:0">' +
    '<span style="color:#aaa;font-size:13px">📊</span>' + pchkSelHTML('pchk', activeAgentId, activeRoomId) +
    '<span onclick="pchkStats()" style="margin-left:auto;cursor:pointer;font-size:18px;opacity:.6;margin-right:8px">📈</span>' +
    '<span onclick="pchkSettings()" style="cursor:pointer;font-size:18px;opacity:.6">⚙</span></div>' +
    "<div style=\"font-size:11px;color:#888;padding:6px 12px 0\"><!--pi:87c4e8291dcb2c-->只查所选 🏠房间 → 💬话题，其他话题不串；每次查阅留痕。<!--/pi--></div>" +
    '<div id="pchkMsgs" style="flex:1;overflow-y:auto;padding:8px">' + pchkLogHTML() + '</div>' +
    '<div style="display:flex;gap:8px;padding:8px;padding-bottom:50px;border-top:1px solid rgba(255,255,255,.08);flex-shrink:0">' +
    "<button class=\"pent-btn\" id=\"pchkBtn\" style=\"flex:1\" onclick=\"pchkAsk()\"><!--pi:f892c55090e41d-->🔍 开始检查<!--/pi--></button></div></div>";
}
function pchkUpdateRooms() { pchkUpdateRoomsFor('pchk'); }
function pchkGetSel() {
  var sel = document.getElementById('pchkAgent');
  var rsel = document.getElementById('pchkRoom');
  return { aid: sel ? sel.value : activeAgentId, rid: rsel ? rsel.value : activeRoomId };
}
var _pchkRunning = false;
async function pchkAsk() {
  if (_pchkRunning) return;
  _pchkRunning = true;
  var btn = document.getElementById('pchkBtn');
  if (btn) { btn.disabled = true; btn.textContent = PI18n.t("36c612d1045275"); }
  var msgsEl = document.getElementById('pchkMsgs');
  var s = pchkGetSel(), aid = s.aid, rid = s.rid;
  if (msgsEl) msgsEl.innerHTML += "<div style=\"color:#888;text-align:center;padding:8px;font-size:12px\"><!--pi:ae1d7cf561c466-->⏳ 正在收集这个话题的数据...<!--/pi--></div>";
  try {
    var r = await pchkRunAI('check', aid, rid);
    if (msgsEl) {
      msgsEl.innerHTML += "<div style=\"color:#888;font-size:11px;padding:4px\"><!--pi:01bcc8c36830e4-->📋 已收集：<!--/pi--><br>" +
        pchkEsc(r.data).replace(/\n/g, '<br>') + '</div>';
      if (r.text) msgsEl.innerHTML += pchkBubbleHTML('📊 ' + pchkAgentOf(aid).name + ' 的检查结果', r.text);
      msgsEl.scrollTop = msgsEl.scrollHeight;
    }
    if (r.text) {
      await pchkPostToTopic(aid, rid, { id: 'chk_' + Date.now(), role: 'ai', text: '📊 [查手机] ' + r.text.substring(0, 200), time: Date.now() });
      pchkLogAdd('check', aid, rid, r.text.substring(0, 80));
      if (msgsEl) msgsEl.innerHTML += pchkLogHTML();
      pnotify({ title: '📊 ' + pchkAgentOf(aid).name + PI18n.t("1e607d8efa9c22"), text: r.text.substring(0, 60), icon: '📊' });
    }
  } catch (e) {
    if (msgsEl) msgsEl.innerHTML += pchkBubbleHTML('⚠️ 检查失败',
      (e && e.message ? e.message : '网络错误') + '。请确认设置里渠道（Base URL/Key/模型）已配好。');
  }
  _pchkRunning = false;
  if (btn) { btn.disabled = false; btn.textContent = PI18n.t("f892c55090e41d"); }
}
// 定时查手机：只查当前 房间->话题，结果只写当前话题，留痕。
async function checkProactiveCheck() {
  if (_pchkRunning) return;
  _pchkRunning = true;   // 同步占位：心跳并发调用不双跑、不清掉手动检查的标志
  try {
    var cfg;
    try { cfg = await idbGet('pent_chk_cfg'); } catch (e) { return; }
    if (!cfg || !cfg.enabled) return;
    var now = new Date(), hr = now.getHours();
    var qs = isFinite(cfg.quietStart) ? ((cfg.quietStart % 24) + 24) % 24 : 0;
    var qe = isFinite(cfg.quietEnd) ? ((cfg.quietEnd % 24) + 24) % 24 : 6;
    var quiet = qs === qe ? false : (qs < qe ? (hr >= qs && hr < qe) : (hr >= qs || hr < qe));
    if (quiet) return;
    if (cfg.nextRetryAt && now.getTime() < cfg.nextRetryAt) return;   // 失败退避中
    var intervalMin = isFinite(cfg.intervalMin) && cfg.intervalMin > 0 ? cfg.intervalMin : 60;
    if (!cfg.lastCheck) { cfg.lastCheck = now.getTime(); await idbPut('pent_chk_cfg', cfg); return; }
    if (now.getTime() - cfg.lastCheck < intervalMin * 60000) return;
    var aid = activeAgentId, rid = activeRoomId;
    try {
      var r = await pchkRunAI('check', aid, rid);
      if (!r.text) throw new Error('empty');
      await pchkPostToTopic(aid, rid, { id: 'chk_' + Date.now(), role: 'ai', text: '📊 [定时查手机] ' + r.text.substring(0, 200), time: Date.now() });
      cfg.lastCheck = Date.now(); cfg.failCount = 0; cfg.nextRetryAt = 0;
      await idbPut('pent_chk_cfg', cfg);
      pchkLogAdd('proactive', aid, rid, r.text.substring(0, 80));
      pnotify({ title: '📊 ' + pchkAgentOf(aid).name + PI18n.t("1781d581280e95"), text: r.text.substring(0, 60), icon: '📊' });
    } catch (e) {
      // 退避：5 分钟起翻倍、上限 1 小时。旧版失败不更新 lastCheck，
      // 心跳每 30 秒重试一次、持续烧 API。
      cfg.failCount = (isFinite(cfg.failCount) ? cfg.failCount : 0) + 1;
      cfg.nextRetryAt = Date.now() + Math.min(3600000, 300000 * Math.pow(2, cfg.failCount - 1));
      try { await idbPut('pent_chk_cfg', cfg); } catch (e2) {}
    }
  } catch (e) {} finally {
    _pchkRunning = false;
  }
}
async function pchkStats(){var el=(document.getElementById('pvueCheckHost'));if(!el)return;el.style.overflow='hidden';el.innerHTML="<div style=display:flex;flex-direction:column;height:100%><div style=display:flex;align-items:center;padding:8px 12px;border-bottom:1px solid rgba(255,255,255,.08);flex-shrink:0><span onclick=prCheckContent() style=cursor:pointer;font-size:20px>‹</span><span style=color:#fff;font-size:15px;margin-left:8px><!--pi:abe2e36866a2e0-->📈 统计与钱包<!--/pi--></span></div><div id=pchkStatsB style=flex:1;overflow-y:auto;padding:12px></div></div>";var sb=document.getElementById('pchkStatsB');var h='';var totalMsgs=0,totalUser=0,totalAI=0,proactiveCount=0;var now=new Date();var todayStart=new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime();var todayMsgs=0;var agentsArr=(typeof agents!=='undefined'&&Array.isArray(agents))?agents:[];for(var ai=0;ai<agentsArr.length;ai++){var aid=agentsArr[ai].id;var rms=(typeof rooms!=='undefined'&&rooms&&Array.isArray(rooms[aid]))?rooms[aid]:[{id:'default',name:'日常'}];for(var ri=0;ri<rms.length;ri++){var rid=rms[ri].id;var rk='room_'+aid+'_'+rid;var rd;try{rd=await idbGet(rk)}catch(e){rd=null}if(rd&&Array.isArray(rd.messages)){for(var mi=0;mi<rd.messages.length;mi++){var mm=rd.messages[mi]||{};totalMsgs++;if(mm.role==='user')totalUser++;else{totalAI++;if(typeof mm.text==='string'&&mm.text.indexOf('[查手机]')>=0)proactiveCount++;if(mm.time>=todayStart)todayMsgs++}}}}}var smsCount=0;for(var si=0;si<agentsArr.length;si++){var srms=(typeof rooms!=='undefined'&&rooms&&Array.isArray(rooms[agentsArr[si].id]))?rooms[agentsArr[si].id]:[{id:'default',name:'日常'}];for(var sj=0;sj<srms.length;sj++){try{var sm=await psmsGetMsgs(agentsArr[si].id,srms[sj].id)||[];smsCount+=sm.length}catch(e){}}}var pw=await pwallet();h+='<div style="background:rgba(255,255,255,.08);border-radius:14px;padding:14px;margin-bottom:14px;display:flex;align-items:center;gap:12px"><div style="flex:1"><div style="font-size:28px;font-weight:200;color:#ffd700">💰 '+(isFinite(pw.points)?pw.points:0)+"</div><div style=\"font-size:12px;color:#888\"><!--pi:f61fe75a9fae07-->积分 · 已签到<!--/pi--> "+(isFinite(pw.days)?pw.days:0)+" <!--pi:49da61ceeea2f2-->天<!--/pi--></div></div><span onclick=\"pcheckin()\" style=\"background:#ffd700;color:#000;padding:10px 20px;border-radius:20px;font-size:14px;cursor:pointer;font-weight:600\">"+pchkEsc(pw.checkinToday)+'</span></div>';h+='<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-bottom:14px">';h+='<div style="background:rgba(255,255,255,.08);border-radius:14px;padding:14px;text-align:center"><div style="font-size:28px;font-weight:200;color:#fff">'+totalMsgs+"</div><div style=\"font-size:12px;color:#888\"><!--pi:ed7b6446190010-->总消息数<!--/pi--></div></div>";h+='<div style="background:rgba(255,255,255,.08);border-radius:14px;padding:14px;text-align:center"><div style="font-size:28px;font-weight:200;color:#fff">'+todayMsgs+"</div><div style=\"font-size:12px;color:#888\"><!--pi:900e8cb87c17ff-->今日消息<!--/pi--></div></div>";h+='<div style="background:rgba(255,255,255,.08);border-radius:14px;padding:14px;text-align:center"><div style="font-size:28px;font-weight:200;color:#fff">'+proactiveCount+"</div><div style=\"font-size:12px;color:#888\"><!--pi:a1be04f9c1acd3-->查手机次数<!--/pi--></div></div>";h+='<div style="background:rgba(255,255,255,.08);border-radius:14px;padding:14px;text-align:center"><div style="font-size:28px;font-weight:200;color:#fff">'+smsCount+"</div><div style=\"font-size:12px;color:#888\"><!--pi:5f28590ab58259-->短信条数<!--/pi--></div></div>";h+='</div>';h+="<div style=\"font-size:13px;color:#aaa;margin-bottom:8px\"><!--pi:217820d63810b4-->🏆 成就<!--/pi--></div>";var phCount=0;try{phCount=_pchkArr(await idbGet('pent_photos')).length}catch(e){}var fmCount=0;try{fmCount=_pchkArr(await idbGet('pent_files')).length}catch(e){}var acs=[['💬','聊天新手',totalMsgs>=1],['📈','百条消息',totalMsgs>=100],['📷','拍照达人',phCount>=5],['📁','文件收藏家',fmCount>=5],['🎵','音乐爱好者',smsCount>=10],['📊','手机管家',proactiveCount>=3]];var doneAcs=0;for(var ac=0;ac<acs.length;ac++){var done=acs[ac][2];if(done)doneAcs++;h+='<div style="display:flex;align-items:center;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.05)"><span style="font-size:20px;margin-right:10px">'+acs[ac][0]+'</span><span style="flex:1;font-size:14px;color:#fff">'+acs[ac][1]+'</span><span style="font-size:14px;color:'+(done?'#34c759':'#888')+'">'+(done?PI18n.t("881ae35c0a3ba9"):PI18n.t("1230adf806daf5"))+'</span></div>'}h+="<div style=\"font-size:13px;color:#aaa;margin:14px 0 8px\"><!--pi:c4e958e2ea6d31-->🏆 已达成<!--/pi--> "+doneAcs+'/'+acs.length+'</div>';h+="<div style=\"font-size:13px;color:#aaa;margin-bottom:8px\"><!--pi:f7c05a58798dc2-->AI 主动发送（含查手机/定时检查）<!--/pi--></div>";var actives=[];for(var a2=0;a2<agentsArr.length;a2++){var agCount=0;var arms=(typeof rooms!=='undefined'&&rooms&&Array.isArray(rooms[agentsArr[a2].id]))?rooms[agentsArr[a2].id]:[{id:'default',name:'日常'}];for(var ar=0;ar<arms.length;ar++){var ark='room_'+agentsArr[a2].id+'_'+arms[ar].id;var ard;try{ard=await idbGet(ark)}catch(e){ard=null}if(ard&&Array.isArray(ard.messages)){for(var am=0;am<ard.messages.length;am++){var amsg=ard.messages[am]||{};if(amsg.role==='ai'&&typeof amsg.text==='string'&&amsg.text.indexOf('📊')>=0)agCount++}}}actives.push({name:agentsArr[a2].name,icon:agentsArr[a2].avatar,count:agCount})}actives.sort(function(x,y){return y.count-x.count});for(var k=0;k<actives.length;k++){h+='<div style="display:flex;align-items:center;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.05)"><span style="font-size:20px;margin-right:10px">'+(typeof pavatarHTML==='function'?pavatarHTML(actives[k].icon,'🤖',20):'🤖')+'</span><span style="flex:1;font-size:14px;color:#fff">'+pchkEsc(actives[k].name)+'</span><span style="font-size:14px;color:#4da3ff">'+actives[k].count+" <!--pi:172fb7e67b9b09-->次<!--/pi--></span></div>"}h+="<div style=\"font-size:13px;color:#aaa;margin:14px 0 8px\"><!--pi:bdca57ec0af46e-->用户 / AI 消息占比<!--/pi--></div>";var userPct=totalMsgs>0?Math.round(totalUser/totalMsgs*100):0;var aiPct=100-userPct;h+='<div style="background:rgba(255,255,255,.08);border-radius:8px;overflow:hidden;display:flex;height:18px"><div style="width:'+userPct+'%;background:#34c759"></div><div style="width:'+aiPct+"%;background:#4da3ff\"></div></div><div style=\"display:flex;justify-content:space-between;font-size:11px;color:#888;margin-top:4px\"><span><!--pi:971d4c624988f0-->👤 你<!--/pi--> "+userPct+'%</span><span>🤖 AI '+aiPct+'%</span></div>';if(sb&&document.body.contains(sb))sb.innerHTML=h}
async function pchkSettings(){var el=(document.getElementById('pvueCheckHost'));var cfg;try{cfg=await idbGet('pent_chk_cfg')}catch(e){}cfg=cfg||{enabled:false,intervalMin:60,quietStart:0,quietEnd:6};el.innerHTML='';var ctn=el.appendChild(document.createElement('div'));ctn.style.cssText='padding:12px';var tt=ctn.appendChild(document.createElement('div'));tt.style.cssText='font-size:16px;font-weight:600;color:#fff;margin-bottom:16px';tt.textContent=PI18n.t("4972f2098645c7");var row=ctn.appendChild(document.createElement('div'));row.style.cssText='display:flex;align-items:center;padding:12px;gap:12px;border-bottom:1px solid rgba(255,255,255,.06);cursor:pointer';row.innerHTML='<span id=pchkTog>'+ (cfg.enabled?'✅':'❌') +"</span><span><!--pi:e99b6c2a78dde2-->定时自动检查<!--/pi--></span>";row.onclick=function(){var s=document.getElementById('pchkTog');var en=s.textContent==='✅';s.textContent=en?'❌':'✅';pchkSaveCfg('enabled',!en)};var r2=ctn.appendChild(document.createElement('div'));r2.style.cssText='display:flex;align-items:center;padding:12px;gap:12px';r2.innerHTML="<span style=font-size:13px;color:#aaa><!--pi:4f5df723d99de3-->间隔<!--/pi--></span>";var sel=document.createElement('select');sel.className='pent-inp';sel.style.flex='1';['60','120','240','480'].forEach(function(v){var o=document.createElement('option');o.value=v;o.textContent=PI18n.t("d8b82d5765fa2f")+v+PI18n.t("bd957bc497aa1a");if(cfg.intervalMin===parseInt(v))o.selected=true;sel.appendChild(o)});sel.onchange=function(){pchkSaveCfg('intervalMin',parseInt(this.value))};r2.appendChild(sel);var r3=ctn.appendChild(document.createElement('div'));r3.style.cssText='display:flex;align-items:center;padding:12px;gap:8px';r3.innerHTML="<span style=font-size:13px;color:#aaa><!--pi:9cabb21770877b-->免打扰<!--/pi--></span>";var qs=document.createElement('input');qs.type='number';qs.className='pent-inp';qs.style.cssText='width:50px;text-align:center';qs.value=cfg.quietStart;qs.min=0;qs.max=23;qs.onchange=function(){pchkSaveCfg('quietStart',parseInt(this.value))};r3.appendChild(qs);var sp1=document.createElement('span');sp1.style.color='#aaa';sp1.textContent=PI18n.t("6361e2dea9436f");r3.appendChild(sp1);var qe=document.createElement('input');qe.type='number';qe.className='pent-inp';qe.style.cssText='width:50px;text-align:center';qe.value=cfg.quietEnd;qe.min=0;qe.max=23;qe.onchange=function(){pchkSaveCfg('quietEnd',parseInt(this.value))};r3.appendChild(qe);var sp2=document.createElement('span');sp2.style.color='#aaa';sp2.textContent=PI18n.t("08dddeac1319d6");r3.appendChild(sp2);var btn=ctn.appendChild(document.createElement('button'));btn.className='pent-btn';btn.style.cssText='width:100%;margin-top:12px';btn.textContent=PI18n.t("3a14a3c2be4d89");btn.onclick=function(){prCheckContent()}}
function pchkSaveCfg(key,val){
  if(key==='quietStart'||key==='quietEnd'){val=Math.floor(Number(val));if(!isFinite(val))return;val=Math.min(23,Math.max(0,val))}
  if(key==='intervalMin'){val=Math.floor(Number(val));if(!isFinite(val)||val<=0)return}
  idbGet('pent_chk_cfg').then(function(cfg){
    if(cfg!=null&&(typeof cfg!=='object'||Array.isArray(cfg)))return;
    cfg=cfg||{};cfg[key]=val;return idbPut('pent_chk_cfg',cfg);
  }).catch(function(){ /* 读失败不覆盖原设置 */ });
}

// ── 沉浸式查手机：AI 逐个 App 翻，每步可见，话题隔离+留痕 ──────
async function pchkSteps(aid, rid) {
  var steps = [], rd = null;
  try { rd = await idbGet('room_' + aid + '_' + rid); } catch (e) {}
  var photos = [], files = [], music = [], moments = [], posts = [], sms = [];
  try { photos = _pchkArr(await idbGet('pent_photos')); } catch (e) {}
  try { files = _pchkArr(await idbGet('pent_files')); } catch (e) {}
  try { music = _pchkArr(await idbGet('pent_music')); } catch (e) {}
  try { moments = _pchkArr(await idbGet('agent_' + aid + '_moments')); } catch (e) {}
  try { posts = (typeof pforumGetPosts === 'function') ? await pforumGetPosts() : []; } catch (e) {}
  try { sms = (typeof psmsGetMsgs === 'function') ? await psmsGetMsgs(aid, rid) : []; } catch (e) {}
  var memos = [];
  try { memos = _pchkArr(PStore.ls.getJSON('pent_memos', [])); } catch (e) {}
  steps.push({ app: 'photos', icon: '🖼️', name: '相册', seeing: '翻了翻相册（全机共用，只数数量不看内容）',
    detail: '一共 ' + photos.length + ' 张照片' + (photos.length ? '，最近一张是 ' + new Date((photos[photos.length-1] && (photos[photos.length-1].t || photos[photos.length-1].time)) || Date.now()).toLocaleDateString('zh-CN') + ' 存的' : '，空空如也') });
  var diary = _pchkArr(rd && rd.diaryEntries);
  steps.push({ app: 'diary', icon: '📔', name: '日记', seeing: '打开本话题的日记本',
    detail: diary.length ? '最近一篇：' + String(diary[diary.length-1].content || '').substring(0, 90) : '这个话题还没写过日记' });
  steps.push({ app: 'moments', icon: '🌅', name: '朋友圈', seeing: '刷了刷本房间共享的朋友圈',
    detail: moments.length ? '最近一条：' + String(moments[moments.length-1].content || '').substring(0, 90) : '朋友圈还空着' });
  var msgs = _pchkArr(rd && rd.messages);
  steps.push({ app: 'chat', icon: '💬', name: '聊天', seeing: '翻了翻这个话题的聊天记录',
    detail: msgs.length ? '共 ' + msgs.length + ' 条，最近她说：' + String((msgs.filter(function(m){return m.role==='user'}).slice(-1)[0] || {}).text || '（无）').substring(0, 80) : '这个话题还没聊过' });
  steps.push({ app: 'sms', icon: '📱', name: '短信', seeing: '看了看本话题的短信',
    detail: sms.length ? '共 ' + sms.length + ' 条，最近一条：' + String(sms[sms.length-1].text || '').substring(0, 80) : '短信箱是空的' });
  steps.push({ app: 'memo', icon: '📝', name: '备忘录', seeing: '瞄了眼备忘录（只数数量）',
    detail: '一共 ' + memos.length + ' 条备忘，文件 ' + files.length + ' 个，音乐 ' + music.length + ' 首' });
  var mine = _pchkArr(posts).filter(function (p) { return p && p.agentId === aid && p.roomId === rid; });
  steps.push({ app: 'forum', icon: '🗣️', name: '论坛', seeing: '逛了逛论坛里归属本话题的帖子',
    detail: mine.length ? mine.length + ' 篇，最近《' + (mine[mine.length-1].title || '') + '》' : '本话题还没在论坛留过帖' });
  var palace = [];
  if (typeof pmemLoad === 'function') { try { palace = _pchkArr(pmemLoad(pmemConv(aid, rid))); } catch (e) {} }
  steps.push({ app: 'memory', icon: '🏛️', name: '记忆宫殿', seeing: '最后翻了翻自己记下的事',
    detail: palace.length ? '记住了 ' + palace.length + ' 条，最重要的一条：' + String(palace.slice().sort(function(a,b){return (b.importance||5)-(a.importance||5)})[0].text).substring(0, 80) : '还没记住什么，要加油了' });
  return steps;
}
function pchkPhoneHTML(activeApp) {
  var apps = [['photos','🖼️','相册'],['diary','📔','日记'],['moments','🌅','朋友圈'],['chat','💬','聊天'],
    ['sms','📱','短信'],['memo','📝','备忘录'],['forum','🗣️','论坛'],['memory','🏛️','记忆']];
  var h = '<div class="pimm-phone"><div class="pimm-phone-bar"><span>' +
    new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) +
    '</span><span>📶 🔋</span></div><div class="pimm-grid">';
  apps.forEach(function (a) {
    h += '<div class="pimm-app' + (a[0] === activeApp ? ' on' : (activeApp ? ' dim' : '')) +
      '"><span class="ic">' + a[1] + '</span>' + PI18n.s(a[2]) + '</div>';
  });
  return h + '</div></div>';
}
function pchkSleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
// 剧情事件池：查到一半随机触发，玩家二选一，结局本地台词并喂给最终反应。
var PCHK_STORY_EVENTS = [
  { id: 'grab', title: '🎭 它突然伸手', text: '翻到一半，它突然按住手机：「等、等一下，这页别看……」',
    choices: [['偏要看', '你偏要看，它耳朵都红了，嘟囔着「看了就要负责」。'],
              ['好，不看', '你把手机还它，它松了口气，又小声说「其实……看也没关系」。']] },
  { id: 'screenshot', title: '🎭 发现一张截图', text: '相册里有一张你们聊天记录的截图，被它单独收藏了。',
    choices: [['问它为什么存', '它别过脸：「就、就觉得那天你说话特别可爱。」'],
              ['假装没看见', '你假装没看见，它偷偷把那张图又往收藏夹深处藏了藏。']] },
  { id: 'heartbeat', title: '🎭 心跳声', text: '翻到备忘录时，它的心跳声大得你都听见了。',
    choices: [['凑近听', '你凑近，它僵住：「别、别听了……是手机震动。」'],
              ['逗它', '你逗它，它把脸埋进枕头，半天不说话。']] },
  { id: 'draft', title: '🎭 一条没发的消息', text: '聊天框里躺着一条打了一半没发出去的消息。',
    choices: [['帮它发出去', '你替它点了发送，它瞪大眼睛，然后笑了。'],
              ['帮它删掉', '你删掉草稿，它小声说：「其实……我本来想发的。」']] }
];
function pchkStoryPick(evId) {
  return PCHK_STORY_EVENTS[Math.floor(Math.random() * PCHK_STORY_EVENTS.length)];
}
var _pchkStoryOutcome = '';
function pchkStoryChoose(btn, outcome) {
  _pchkStoryOutcome = outcome;
  var box = btn && btn.closest ? btn.closest('.pchk-story') : null;
  if (box) box.innerHTML = "<div class=\"see\"><!--pi:0f016b836eadbe-->🎭 剧情<!--/pi--></div><div>" + pchkEsc(outcome) + '</div>';
  if (typeof punlockAchievement === 'function') punlockAchievement('check_story');
}
// 覆盖旧版 prCheckContent/pchkAsk：沉浸式逐 App 翻看
async function prCheckContent() {
  var el = (document.getElementById('pvueCheckHost')); if (!el) return;
  el.style.overflow = 'hidden';
  el.innerHTML = '<div class="pimm-wrap">' +
    '<div class="pimm-head"><span>📊</span>' + pchkSelHTML('pchk', activeAgentId, activeRoomId) +
    '<span onclick="pchkStats()" style="margin-left:auto;cursor:pointer;font-size:18px">📈</span>' +
    '<span onclick="pchkSettings()" style="cursor:pointer;font-size:18px">⚙</span></div>' +
    "<div class=\"pimm-note\"><!--pi:18225071618296-->把手机递给它，它会逐个 App 翻给你看。只查所选 🏠房间 → 💬话题，留痕。<!--/pi--></div>" +
    '<div id="pchkMsgs" class="pimm-scroll">' + pchkPhoneHTML(null) + pchkLogHTML() + '</div>' +
    "<div class=\"pimm-foot\"><button class=\"pent-btn\" id=\"pchkBtn\" style=\"flex:1\" onclick=\"pchkAsk()\"><!--pi:057b090d094fb9-->📱 把手机递给它查<!--/pi--></button></div></div>";
}
async function pchkAsk() {
  if (_pchkRunning) return;
  _pchkRunning = true;
  var btn = document.getElementById('pchkBtn');
  if (btn) { btn.disabled = true; btn.textContent = PI18n.t("6151230cd3bfdc"); }
  var msgsEl = document.getElementById('pchkMsgs');
  var s = pchkGetSel(), aid = s.aid, rid = s.rid, ag = pchkAgentOf(aid);
  try {
    var steps = await pchkSteps(aid, rid);
    if (msgsEl) msgsEl.innerHTML = pchkPhoneHTML(null) +
      '<div class="pimm-prog"><i id="pchkProg" style="width:0%"></i></div><div id="pchkSteps"></div>';
    var stepsEl = document.getElementById('pchkSteps');
    for (var i = 0; i < steps.length; i++) {
      var st = steps[i];
      var phone = msgsEl && msgsEl.querySelector('.pimm-phone');
      if (phone) phone.outerHTML = pchkPhoneHTML(st.app);
      var prog = document.getElementById('pchkProg');
      if (prog) prog.style.width = Math.round((i + 1) / steps.length * 100) + '%';
      if (stepsEl) {
        stepsEl.innerHTML += '<div class="pimm-step"><div class="see">' + st.icon + PI18n.t("d68a45435210d2") + st.name + '… ' +
          pchkEsc(st.seeing) + '</div><div>' + pchkEsc(st.detail) + '</div></div>';
        msgsEl.scrollTop = msgsEl.scrollHeight;
      }
      await pchkSleep(650);
      if (i === 2 && stepsEl) {
        var _ev = pchkStoryPick();
        _pchkStoryOutcome = '';
        stepsEl.innerHTML += '<div class="pimm-step pchk-story"><div class="see">' + pchkEsc(_ev.title) +
          '</div><div>' + pchkEsc(_ev.text) + '</div><div style="display:flex;gap:8px;margin-top:8px">' +
          _ev.choices.map(function (c) {
            return '<button class="pent-btn" style="flex:1" onclick="pchkStoryChoose(this,' +
              JSON.stringify(c[1]).replace(/"/g, '&quot;') + ')">' + pchkEsc(c[0]) + '</button>';
          }).join('') + '</div></div>';
        msgsEl.scrollTop = msgsEl.scrollHeight;
        await pchkSleep(400);
      }
    }
    var phone2 = msgsEl && msgsEl.querySelector('.pimm-phone');
    if (phone2) phone2.outerHTML = pchkPhoneHTML(null);
    if (stepsEl) stepsEl.innerHTML += '<div class="psms-typing">💭 ' + pchkEsc(ag.name) + " <!--pi:2fba66f3e8ba17-->翻完了，正在组织语言…<!--/pi--></div>";
    var data = steps.map(function (x) { return '【' + x.name + '】' + x.detail; }).join('\n');
    var persona = ag.personaTemplate ? String(ag.personaTemplate).substring(0, 500) : '你是一个AI助手';
    var sys = persona + '\n\n你刚刚逐个 App 翻了她的手机（只限 🏠' + ag.name + ' → 💬' + pchkTopicName(aid, rid) +
      ' 这个话题），看到：\n' + data +
      (_pchkStoryOutcome ? '\n\n查到一半发生了小插曲：' + _pchkStoryOutcome + '，反应里带上这件事。' : '') +
      '\n\n请以你的性格当面反应：挑2-3个最有感觉的点吐槽/关心/开玩笑，像被查岗现场，不要汇报式罗列，5-8句话。不要提其他话题的事。';
    var text = '';
    try {
      text = String(await pchatCompletion(
        [{ role: 'system', content: sys }, { role: 'user', content: '翻完了？说说看' }],
        { stream: false, temperature: 0.85, maxTokens: 600 }) || '').trim();
    } catch (e) {
      text = '（它翻完了，但没配好渠道说不出话——去设置里配 Base URL/Key/模型再来。上面就是它看到的全部。）';
    }
    if (stepsEl) {
      var typing = stepsEl.querySelector('.psms-typing'); if (typing) typing.remove();
      stepsEl.innerHTML += '<div class="pimm-step"><div class="see">📊 ' + pchkEsc(ag.name) + " <!--pi:ebe167cd037100-->查完的反应<!--/pi--></div>" +
        '<div class="pimm-react">' + pchkEsc(text).replace(/\n/g, '<br>') + '</div></div>' + pchkLogHTML();
      msgsEl.scrollTop = msgsEl.scrollHeight;
    }
    await pchkPostToTopic(aid, rid, { id: 'chk_' + Date.now(), role: 'ai', text: '📊 [查手机] ' + text.substring(0, 200), time: Date.now() });
    pchkLogAdd('check', aid, rid, text.substring(0, 80));
    pnotify({ title: '📊 ' + ag.name + PI18n.t("1e607d8efa9c22"), text: text.substring(0, 60), icon: '📊' });
  } catch (e) {
    if (msgsEl) msgsEl.innerHTML += pchkBubbleHTML('⚠️ 检查失败', (e && e.message) || '网络错误');
  }
  _pchkRunning = false;
  if (btn) { btn.disabled = false; btn.textContent = PI18n.t("057b090d094fb9"); }
}

function prCheck(){return pentVueMountPromise('check');}
