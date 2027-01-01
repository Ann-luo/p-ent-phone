// ===== js/chat/send.js — 发送消息/快捷命令/游戏指令 =====
// 阶段1拆分: 原 index.html 内联脚本第 2409-2710 行, 顺序与全局作用域不变。
// ====================================================================
//  Send Message
// ====================================================================
var QUICK_COMMANDS = {
  '/总结': '请用2-3句话总结我们最近的聊天内容，抓重点。',
  '/翻译': '请把下面这句话翻译成英文：',
  '/天气': '假装你知道今天的天气，编一个有趣的天气预报回复我。',
  '/笑话': '给我讲一个短笑话。',
  '/夸我': '请用温暖的话夸夸我，2-3句就好。',
  '/晚安': '跟我说晚安，温暖一点。',
  '/早安': '跟我说早安，元气一点。',
};
var GAMES = [
  {cat:'对抗',list:[
    {id:'guess',name:'🎯 猜数字',cmd:'/guess',desc:'AI想一个数，你来猜'},
    {id:'rps',name:'✊ 石头剪刀布',cmd:'/rps',desc:'出石头/剪刀/布'},
    {id:'tictactoe',name:'#️⃣ 井字棋',cmd:'/ttt',desc:'坐标落子，三连胜'},
  ]},
  {cat:'合作',list:[
    {id:'story',name:'📖 一起编故事',cmd:'/story',desc:'轮流续写，AI记情节'},
    {id:'escape',name:'🏚️ 密室逃脱',cmd:'/escape',desc:'AI描述房间，你解谜'},
  ]},
  {cat:'表演',list:[
    {id:'joke',name:'❄️ 冷笑话大赛',cmd:'/coldjoke',desc:'AI讲笑话，你打分'},
    {id:'rp',name:'🎭 角色扮演',cmd:'/rp',desc:'AI扮演角色即兴演出'},
    {id:'rap',name:'🎤 说唱Battle',cmd:'/rap',desc:'AI押韵回击'},
  ]},
  {cat:'知识',list:[
    {id:'idiom',name:'🎤 成语接龙',cmd:'/idiom',desc:'尾字接龙，接不上输'},
    {id:'poem',name:'📜 诗词接龙',cmd:'/poem',desc:'尾字/尾词续诗'},
    {id:'feihua',name:'🌸 飞花令',cmd:'/feihua',desc:'含某字的诗句'},
    {id:'riddle',name:'🧩 猜谜语',cmd:'/riddle',desc:'AI出谜面，你来猜'},
    {id:'quiz',name:'❓ 冷知识问答',cmd:'/quiz',desc:'AI出题，你回答'},
  ]},
  {cat:'策略',list:[
    {id:'blackjack',name:'🃏 21点',cmd:'/bj',desc:'接近21点，不能爆'},
    {id:'gamble',name:'💰 猜拳赌博',cmd:'/gamble',desc:'虚拟筹码，押注猜拳'},
  ]},
];
var _activeGame = null;
function showGamePanel() {
  var html = '';
  for (var c = 0; c < GAMES.length; c++) {
    html += '<div style="font-weight:600;font-size:14px;margin:8px 0 4px;color:var(--wechat-green);">' + GAMES[c].cat + '</div>';
    for (var g = 0; g < GAMES[c].list.length; g++) {
      var gm = GAMES[c].list[g];
      html += '<div onclick="startGame(\''+gm.id+'\',\''+gm.name+'\',\''+gm.cmd+'\');hideGamePanel();" style="padding:10px;margin:4px 0;border-radius:10px;background:var(--input-bg);cursor:pointer;display:flex;align-items:center;gap:8px;"><span style="font-size:20px;">'+gm.name.slice(0,2)+'</span><div><div style="font-size:14px;font-weight:500;">'+PI18n.s(gm.name)+'</div><div style="font-size:11px;color:#999;">'+PI18n.s(gm.desc)+'</div></div></div>';
    }
  }
  document.getElementById('gameList').innerHTML = html;
  PUI.showSheet('gamePanel');
}
function hideGamePanel() { PUI.hideSheet('gamePanel'); }
function startGame(id, name, cmd) {
  _activeGame = {id:id, name:name};
  document.getElementById('gameActiveBar').style.display = 'block';
  document.getElementById('gameActiveName').textContent = name;
  document.getElementById('msgInput').value = cmd;
  if (typeof pmsgAutoResize === 'function') pmsgAutoResize();
  document.getElementById('sendBtn').classList.add('active');
  sendMsg(cmd);
}
function endGame() {
  _activeGame = null;
  document.getElementById('gameActiveBar').style.display = 'none';
  showToast(PI18n.t("d3da09104c2062"));
}
var GAME_PROMPTS = {
  guess:   '我们来玩猜数字！我心里想了一个1-100之间的数字，你来猜。每轮你报一个数，我回复"大了""小了"或"对了！"。开始猜吧~',
  rps:     '我们来玩石头剪刀布！你说"石头""剪刀"或"布"，我立刻出拳回应。三局两胜还是一局定胜负？准备好了就出拳吧~',
  ttt:     '我们来玩井字棋！用这个坐标：A1 A2 A3（第一行）/ B1 B2 B3（第二行）/ C1 C2 C3（第三行）。你是X，先手。你要下在哪个坐标？（我会帮你记棋盘，每轮报当前棋盘状态）',
  story:   '我们来一起编故事！你开头写一段，我续写下一段。一人一段接下去。风格随你定。你开头吧~',
  escape:  '密室逃脱！你被困在一个房间里，我给你描述周围环境，你说行动指令（如"看看桌子""打开抽屉""检查门"）。目标是找到钥匙逃出去。准备好了吗？\n\n你醒来发现自己在一间昏暗的房间里。房间里有一扇锁着的铁门、一张旧木桌（上面好像放着什么）、一个落满灰尘的书架、墙角有一盆枯死的植物。你要怎么做？',
  coldjoke:'冷笑话大赛！规则：每人轮流讲一个冷笑话，另一方打分"冷🥶""还行😐""好笑😂"。谁先讲满5个算谁赢。你先来还是我先来？',
  rp:      '现在进入角色扮演模式！你指定一个角色让我扮演（比如医生、侦探、古代侠客、霸道总裁……任何角色都行），我来即兴演出。你说角色，我立刻入戏。准备好了吗？你想让我演什么？',
  rap:     '说唱Battle！规则：每人一段，要押韵。你先来一段，我接一段。主题随你定，准备好了就开火！',
  idiom:   '成语接龙！规则：我说一个成语，你用它的最后一个字（或谐音字）作为开头，接下一个成语。接不上、重复了、或者不是四字成语就算输。我先来：一心一意。该你了~',
  poem:    '诗词接龙！规则：我说一句古诗（或词），你接一句，下一句的首字必须和上一句的尾字相同（可用谐音）。不限朝代和作者。我先来：床前明月光。该你了~',
  feihua:  '飞花令！规则：你说一个字（如"花""月""春""酒"），我接一句含有这个字的古诗词。然后你接下一句（含同一个字），直到一方接不出为止。你先出字吧~',
  riddle:  '猜谜语！规则：我出一个谜语让你猜，你说答案。猜对了我夸你，猜错了可以继续猜或者说"答案"看谜底。你也可以出谜语给我猜。准备好了吗？第一题：上边毛，下边毛，中间一颗黑葡萄。（打一人体器官）',
  quiz:    '冷知识问答！规则：我问你一个冷知识问题，你回答。答完后我揭晓答案并解释原因。每题答对记1分，看看你能拿几分。准备好了吗？第一题：人体最大的器官是什么？',
  blackjack:'21点！规则：我发牌，初始2张。你说"要牌"加一张，"停牌"不加。超过21点爆牌直接输。J/Q/K算10点，A可算1或11。每轮结束报点数。准备好了吗？你的起始两张牌是：7和5，共12点。要牌还是停牌？',
  gamble:  '猜拳赌博！规则：初始筹码100。每轮你先下注（10/20/50），然后出"石头""剪刀""布"。赢了翻倍，输了扣注。说"余额"查看筹码，"结束"退出。准备好了吗？请下注~',
};
// 把最终回复（1~3 段）写入指定话题的消息表。
// data=null 表示 mutateRoomData 判定仍是当前话题、改全局 messages；
// 否则改原话题落盘数据。按 id 找占位：找不到就补插（切走又切回时
// 占位可能不在新加载的 messages 里），绝不用 pop() 误删别人的消息。
function pinnerParse(text){var inner='';var clean=String(text||'').replace(/\[INNER\]([\s\S]*?)\[\/INNER\]/gi,function(m,g){if(!inner)inner=String(g||'').trim().slice(0,120);return ''}).trim();return {inner:inner,cleanText:clean}}
function _applyReplyParts(data, aiMsg, parts, mark) {
  var list = data ? (Array.isArray(data.messages) ? data.messages : (data.messages = [])) : messages;
  var idx = -1;
  for (var i = 0; i < list.length; i++) { if (list[i].id === aiMsg.id) { idx = i; break; } }
  if (!parts || !parts.length) {
    if (idx >= 0) list.splice(idx, 1);
    return;
  }
  var first = list[idx] || aiMsg;
  first.text = parts[0]; if (mark && mark.inner) first.inner = mark.inner;
  delete first._pending;
  if (mark && mark.offline) { first.offline = true; first.excludeFromContext = true; }
  else { delete first.offline; delete first.excludeFromContext; }
  if (idx < 0) list.push(first);
  for (var pi = 1; pi < parts.length; pi++) {
    var pid = aiMsg.id + '_p' + pi;
    if (list.some(function (m) { return m.id === pid; })) continue;
    list.push({
      id: pid, role: 'ai', text: parts[pi],
      time: (aiMsg.time || Date.now()) + pi, isSticker: false,
    });
  }
}
// 把一次回复拆成多条（像真人连发）：优先按 |||；模型没拆但写了多段
// 空行分段且不是清单/代码/表格时，也按段拆。超上限的合并进最后一条，
// 绝不丢字（旧版 slice(0,3) 会把第 4 段以后直接扔掉）。
function psplitReplyParts(fullText, cfg) {
  cfg = cfg || (typeof pmultiCfg === 'function' ? pmultiCfg() : { on: true, max: 5 });
  var text = String(fullText || '').trim();
  if (!text) return [];
  if (!cfg.on) return [text.replace(/\|\|\|/g, '\n').trim()];
  var max = Math.max(2, Math.min(6, parseInt(cfg.max, 10) || 5));
  var parts = null;
  if (text.indexOf('|||') !== -1) {
    parts = text.split('|||').map(function (p) { return p.trim(); }).filter(Boolean);
  } else if (text.length > 90 && /\n\s*\n/.test(text) &&
             !/```/.test(text) && !/^\s*([-*+]|\d+[.、)])\s/m.test(text) && !/^\s*\|/m.test(text)) {
    var paras = text.split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean);
    if (paras.length >= 2 && paras.every(function (p) { return p.length <= 220; })) parts = paras;
  }
  if (!parts || !parts.length) return [text];
  if (parts.length > max) {
    parts = parts.slice(0, max - 1).concat([parts.slice(max - 1).join('\n')]);
  }
  return parts;
}
// 每条之间的停顿：短句（？/……）蹦得快，长句像打字一样慢一点；节奏可调
function ppartDelay(part, cfg, rand) {
  cfg = cfg || { pace: 'natural' };
  var len = String(part || '').length;
  var base = len <= 4 ? 550 : len <= 15 ? 800 : Math.min(2300, 750 + len * 26);
  var mul = cfg.pace === 'fast' ? 0.5 : cfg.pace === 'slow' ? 1.6 : 1;
  var jitter = 0.85 + (typeof rand === 'number' ? rand : Math.random()) * 0.4;
  return Math.round(base * mul * jitter);
}
window.psplitReplyParts = psplitReplyParts; window.ppartDelay = ppartDelay;
// 连发途中用户又发新消息：把还没蹦出来的条立刻补齐，不和新回复交错
var _pendingPartsFlush = null;
function pflushPendingParts() {
  if (_pendingPartsFlush) { var f = _pendingPartsFlush; _pendingPartsFlush = null; try { f(); } catch (e) {} }
}

function _removeMsgById(data, id) {
  var list = data ? (Array.isArray(data.messages) ? data.messages : []) : messages;
  for (var i = list.length - 1; i >= 0; i--) {
    if (list[i].id === id) { list.splice(i, 1); return true; }
  }
  return false;
}

// User message durability is independent of the model request. Flush the
// coalesced save immediately and await its actual IndexedDB commit.
function pchatPersistNow() {
  try { var pending=saveData(); if(typeof _flushPendingSave==='function')_flushPendingSave().catch(function(){});return Promise.resolve(pending); }
  catch(e){return Promise.reject(e)}
}
function pchatReplyErrorLabel(code) {
  return ({key:'API Key 未通过验证',noKey:'尚未配置 API Key',busy:'API 请求过于频繁',timeout:'API 请求超时',server:'API 服务出错',empty:'API 未返回有效内容',network:'API 连接失败',budget:'本次调用超出 Token 预算',cancelled:'已停止生成',interrupted:'回复中断',save:'本地保存失败，尚未请求 API',unknown:'回复失败'})[code]||'回复失败';
}
function pchatMarkUser(list,id,code) {
  var user=list.find(function(m){return m&&m.id===id&&m.role==='user'});
  if(!user)return false;
  if(code){user._replyState='failed';user._replyError=code}else{delete user._replyState;delete user._replyError}
  return true;
}
function pchatPartialText(text){
  return String(text||'').replace(/\[(?:PHONEPIN|FINE|TRANSFER|GIFT|LOCK|UNLOCK|UNINSTALL|INSTALL|REINSTALL|REMEMBER|INNER)\][\s\S]*?(?:\[\/(?:PHONEPIN|FINE|TRANSFER|GIFT|LOCK|UNLOCK|UNINSTALL|INSTALL|REINSTALL|REMEMBER|INNER)\]|$)/gi,'').replace(/\[CALL:(voice|video)\]/gi,'').replace(/\|\|\|/g,'\n').trim();
}
var _chatCancelPending=null;
function retryChatMessage(id){sendMsg(null,id);}
function sendMsg(text,retryId,sticker) {
  const input = document.getElementById('msgInput');
  if(!input)return;
  var retry=retryId&&messages.find(function(m){return m&&m.id===retryId&&m.role==='user'&&m._replyState==='failed'});
  if(retryId&&!retry)return;
  var draft=input.value, msgText=retry?retry.text:(text||draft.trim());
  if (!msgText || isSending) return;
  if (typeof isDataReady === 'function' && !isDataReady()) {
    showToast(PI18n.t("353edab7d4b5ef"));
    return;
  }

  if(typeof _saveGuard==='function'&&_saveGuard()){showToast(PI18n.t("224e51c6eef7af"));return}
  // If a save failed and the original draft is still in the composer,
  // pressing Send again retries the same visible message, not a duplicate.
  if(!retry && !text){var last=messages[messages.length-1];if(last&&last.role==='user'&&last._replyError==='save'&&last.text===msgText)retry=last}
  // Quick command: /xxx or game commands
  if (!retry&&msgText[0] === '/') {
    if (QUICK_COMMANDS[msgText]) { msgText = QUICK_COMMANDS[msgText]; }
    else if (GAME_PROMPTS[msgText.substring(1)]) { msgText = GAME_PROMPTS[msgText.substring(1)]; }
    else if (msgText === '/endgame' && _activeGame) { endGame(); return; }
  }

  // 发送瞬间捕获话题与令牌：在途期间用户切话题，旧回调凭它们落回原话题，
  // 不 pop 新话题消息、不清新话题 isSending/按钮/typing。
  var topic = (typeof currentTopic === 'function')
    ? currentTopic() : { agentId: activeAgentId, roomId: activeRoomId, gen: 0 };
  var seq = ++_sendSeq;
  function stillCurrent() {
    return seq === _sendSeq &&
      (typeof isCurrentTopic !== 'function' || isCurrentTopic(topic));
  }
  function sameRoom() {
    return topic.agentId === activeAgentId && topic.roomId === activeRoomId;
  }
  function resetSendUI() {
    if (!stillCurrent()) return;
    if(_chatCancelPending===cancelThis)_chatCancelPending=null;
    isSending = false;
    var t = document.getElementById('typing');
    if (t) pchatSetTyping(false);
    var btn = document.getElementById('sendBtn');
    if (btn) {
      btn.disabled=false;btn.textContent = '➤';
      btn.classList.remove('stop');
      btn.onclick = function() { sendMsg(); };
    }
  }

  var quoteAtSend=!retry?_pendingQuote:null;
  if(quoteAtSend)msgText='[引用：'+quoteAtSend.author+'「'+quoteAtSend.text+'」]\n'+msgText;
  pflushPendingParts();
  const userMsg=retry||{
    id:'msg_'+Date.now()+'_'+Math.random().toString(36).slice(2,6),
    role:'user',text:msgText,time:Date.now(),isSticker:false
  };
  var retryWasSave=!!(retry&&retry._replyError==='save');
  if(sticker&&!retry){userMsg.isSticker=true;userMsg.stickerEmoji=sticker.emoji;userMsg.stickerLabel=sticker.label}
  userMsg._replyState='pending';delete userMsg._replyError;
  if(!retry)messages.push(userMsg);
  isSending=true;
  var commitBtn=document.getElementById('sendBtn');
  if(commitBtn)commitBtn.disabled=true;
  var aiMsg=null,aiMsgId=null,callOpts=null,finished=false;
  function cancelThis(){if(!stillCurrent()||finished)return false;if(silenceTimer){clearTimeout(silenceTimer);silenceTimer=null}if(abortController)try{abortController.abort()}catch(e){};failed('cancelled',pchatPartialText(aiMsg&&aiMsg.text));return true}
  function persistQuiet(){pchatPersistNow().catch(function(){})}
  function applyFailure(data,code,partial){
    var list=data?(Array.isArray(data.messages)?data.messages:(data.messages=[])):messages;
    if(!pchatMarkUser(list,userMsg.id,code))return;
    // No invented offline bubble; actual visible partial output is retained
    // as interrupted, excluded from prompts and all model side effects.
    if(aiMsgId){
      if(partial&&aiMsg)_applyReplyParts(data,aiMsg,[partial],{offline:true});
      else _removeMsgById(data,aiMsgId);
    }
  }
  function failed(code,partial){
    if(finished)return;finished=true;
    var here=stillCurrent();
    resetSendUI();
    if(aiMsgId&&typeof _chatDrafts!=='undefined')_chatDrafts.delete(aiMsgId);
    if(here){
      if(!messages.some(function(m){return m.id===userMsg.id}))return;
      applyFailure(null,code,partial);
      renderMessages(false);
      persistQuiet();
      if(typeof pmirrorCancel==='function')try{pmirrorCancel()}catch(e){}
      showToast(pchatReplyErrorLabel(code)+PI18n.t("11ac607c9fe0f0"));
    }else if(typeof mutateRoomData==='function'){
      mutateRoomData(topic.agentId,topic.roomId,function(data){applyFailure(data,code,partial)}).then(function(){
        if(sameRoom()&&typeof renderMessages==='function')renderMessages(false);
      }).catch(function(){});
    }
  }
  function completeUser(data){
    var list=data?(Array.isArray(data.messages)?data.messages:[]):messages;
    return pchatMarkUser(list,userMsg.id,null);
  }
  try{if(retry)renderMessages(false);else appendMessageRow(userMsg)}catch(e){try{renderMessages(true,{latest:true})}catch(x){}}
  // A request must not start until the exact user's message is stored.
  // Keep the original draft until the commit succeeds.
  pchatPersistNow().then(function(){
    if(!stillCurrent()){failed('interrupted','');return}
    if(!messages.some(function(m){return m.id===userMsg.id})){resetSendUI();return}
    if(!retry&&input.value===draft || retryWasSave&&input.value.trim()===userMsg.text)input.value='';
    if(quoteAtSend===_pendingQuote){_pendingQuote=null;renderQuoteBar()}
    if(typeof pmsgAutoResize==='function')pmsgAutoResize();
    if(commitBtn){commitBtn.disabled=false;commitBtn.classList.remove('active')}
    document.getElementById('emojiPanel').classList.remove('show');hidePlusMenu();
    try{beginRequest()}catch(e){failed('unknown','')}
  },function(){
    if(!stillCurrent()){failed('save','');return}
    resetSendUI();
    pchatMarkUser(messages,userMsg.id,'save');renderMessages(false);
    // No model request has happened. Leave the original input text intact.
    showToast(PI18n.t("0b8f9b14c92093"));
  });
  function beginRequest(){
  _chatCancelPending=cancelThis;
  // 偷图开关开着时，它偶尔偷偷截图收藏这句（全本地，默认关）
  if (window.psteal) { try { window.psteal.maybeScreenshot(topic.agentId, topic.roomId, msgText).catch(function(){}); } catch(e){} }
  scrollChatToBottom();
  logMoodActivity();
  invalidatePromptCache();
  checkAchievements();

  // Direct regex-based detection for name and key personal info
  if(!retry)(function detectSelfInfo(text) {
    const namePatterns = [
      /(?:我叫|我是|我叫?名字[叫是]|你可以叫我|称呼我)\s*(\S{1,8})/,
      /我的名字\S{0,2}(?:是|叫)\s*(\S{1,8})/,
    ];
    for (const p of namePatterns) {
      const m = text.match(p);
      if (m && m[1] && !new RegExp(getAgentName() + '|AI|机器人|助手').test(m[1])) {
        saveMemory('名字', m[1]);
        break;
      }
    }
    const datePatterns = [
      /(?:生日|纪念日).{0,4}(\d{1,2}月\d{1,2}[日号])/,
      /(?:生日|纪念日).{0,4}(\d{4}[年\-\/]\d{1,2}[月\-\/]\d{1,2})/,
    ];
    for (const p of datePatterns) {
      const m = text.match(p);
      if (m && m[1]) {
        saveMemory('重要日期', m[1]);
        break;
      }
    }
  })(msgText);

  isSending = true;
  pchatSetTyping(true);

  // Capture message context snapshot BEFORE the async call
  const msgSnapshot = [...messages];

  const sendBtn = document.getElementById('sendBtn');
  sendBtn.textContent = '⏹';
  sendBtn.classList.add('stop');
  sendBtn.onclick = cancelSend;

  var breakthrough = false;
  if (_lastMsgSilenced && (Date.now() - _lastSilenceTime) < 120000) {
    breakthrough = true;
  }
  _lastMsgSilenced = false;
  _lastSilenceTime = 0;

  var silenceThreshold = (breakthrough||retry) ? 0 : (moodValue < 8 ? 0.7 : moodValue < 15 ? 0.45 : moodValue < 20 ? 0.2 : 0);
  if (silenceThreshold > 0 && Math.random() < silenceThreshold) {
    silenceTimer = setTimeout(function() {
      // 已切话题/已有新发送：core 已复位 UI，这个旧定时器什么都不许碰
      if (!stillCurrent()) return;
      silenceTimer = null;finished=true;resetSendUI();
      completeUser(null);persistQuiet();
      showSilentReply(seq, topic);
    }, 1000 + Math.random() * 1000);
    return;
  }

  // Empty placeholder AI bubble — _pending 标记保证它不进上下文、
  // 即使被别的 saveData 顺带落盘也不会被当成一条空回复
  aiMsgId = 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  aiMsg = {
    id: aiMsgId,replyToUserId:userMsg.id,
    role: 'ai',
    text: '',
    time: Date.now(),
    isSticker: false,
    _pending: true,
    excludeFromContext: true,
  };
  messages.push(aiMsg);
  appendMessageRow(aiMsg);
  scrollChatToBottom();

  var effectiveMsg = breakthrough
    ? msgText + '\n\n[刚才她发消息你没回，现在她又发了一条。你有点过意不去，心软了，决定还是回复她。用带一点点傲娇或愧疚的语气回应，但不要直接说"刚才不想理你"之类的话，要自然。]'
    : msgText;

  callOpts = {
    topic: topic,
    excludeIds: [userMsg.id, aiMsgId], mcpHistoryAnchor: userMsg.id,
    userTextRaw: msgText,
  };

  if (typeof pmirrorStart === 'function') pmirrorStart();
  Promise.resolve().then(function(){if(!stillCurrent())throw Object.assign(new Error('cancelled'),{name:'AbortError'});return callDeepSeek(effectiveMsg, function(token) {
    if(finished)return;aiMsg.text += token;
    if (!stillCurrent()) return;   // 已切走：只累积文本，不碰新话题 DOM
    var firstChunk=aiMsg.text===token;
    var displayText = aiMsg.text;
    var sepIdx = displayText.indexOf('|||');
    if (sepIdx !== -1) displayText = displayText.substring(0, sepIdx);
    displayText = displayText.replace(/\[PHONEPIN\][\s\S]*?\[\/PHONEPIN\]/gi, '').replace(/\[FINE\][\s\S]*?\[\/FINE\]/gi, '').replace(/\[TRANSFER\][\s\S]*?\[\/TRANSFER\]/gi, '').replace(/\[GIFT\][\s\S]*?\[\/GIFT\]/gi, '').replace(/\[(LOCK|UNLOCK|UNINSTALL|INSTALL|REINSTALL)\][\s\S]*?\[\/\1\]/gi, '').replace(/\[CALL:(voice|video)\]/gi, '').replace(/\[REMEMBER\][\s\S]*?\[\/REMEMBER\]/gi, '').replace(/\[INNER\][\s\S]*?(\[\/INNER\]|$)/gi, '');
    if (typeof pmirrorDraft === 'function') pmirrorDraft(displayText);
    queueBubbleText(aiMsgId, displayText,firstChunk);
  }, callOpts)}).then(function(fullReply) {
    if(finished)return;
    var here = stillCurrent();
    resetSendUI();

    var finalRaw = (fullReply && fullReply.trim()) ? fullReply.trim()
      : (aiMsg.text && aiMsg.text.trim() ? aiMsg.text.trim() : '');
    var offline=!!callOpts.offline;
    if(callOpts.aborted||offline||callOpts.noKey||!finalRaw){
      var code=callOpts.aborted?'cancelled':callOpts.noKey?'noKey':offline?(callOpts.errorType==='default'?'network':callOpts.errorType||'network'):'empty';
      var actual=pchatPartialText(aiMsg.text||callOpts.partialText||'');
      failed(code,actual);return;
    }
    if(here&&!messages.some(function(m){return m.id===userMsg.id}))return;
    if(!here&&sameRoom()&&!messages.some(function(m){return m.id===userMsg.id}))return;
    // 钱包/礼物标记：离线兜底与被中止的部分回复不触发副作用
    var walletResult = parseWalletMarkers(finalRaw);
    var fullText = walletResult.cleanText;
    // AI 应用锁标记：离线兜底/被中止只剥标记不执行；正常回复按所属话题
    // 执行（切走不串话），状态机在 enhance.js 里防重复/冲突/冷却。
    if (typeof window.penhParseLockMarkers === 'function') {
      if (!offline && !callOpts.aborted) {
        fullText = window.penhParseLockMarkers(fullText, topic).cleanText;
      } else {
        fullText = fullText.replace(/\[(LOCK|UNLOCK|UNINSTALL|INSTALL|REINSTALL)\][\s\S]*?\[\/\1\]/gi, '').trim();
      }
    }
    // AI 小手机密码：问答在聊天里打通——它亲口说出密码记为已透露；
    // [PHONEPIN] 标记是它自己改密码（announce 亲口告诉 / silent 悄悄改）。
    // 离线兜底/被中止只剥标记不执行。另有低概率心情随机改（12 小时冷却）。
    if (window.paiphone) {
      if (!offline && !callOpts.aborted) {
        fullText = window.paiphone.parseReply(fullText, topic, msgText).cleanText;
        var _mood = window.paiphone.maybeMoodChange(topic.agentId, topic.roomId);
        if (_mood && _mood.revealed) {
          fullText = (fullText ? fullText + '\n' : '') +
            '对了，我刚把小手机密码改了，新密码是 ' + _mood.pin + '，只告诉你一个人哦。';
        }
      } else {
        fullText = fullText.replace(/\[(PHONEPIN|PHONETHEME)\][\s\S]*?\[\/\1\]/gi, '').trim();
      }
    }
    if (!offline && !callOpts.aborted) {
      if (walletResult.fine || walletResult.transfer) {
        executeWalletMarkers(walletResult.fine, walletResult.transfer, topic);
      }
      if (walletResult.gift) {
        executeGiftMarker(walletResult.gift, topic);
      }
    }

    // [SILENT]：按 id 删占位（当前/原话题），沉默 UI 只在当前话题
    if (!offline && (fullText === '[SILENT]' || fullText.indexOf('[SILENT]') === 0)) {
      if (here) {
        completeUser(null);_removeMsgById(null, aiMsgId);renderMessages(false);persistQuiet();
      } else if (typeof mutateRoomData === 'function') {
        mutateRoomData(topic.agentId, topic.roomId, function (data) {
          completeUser(data);_removeMsgById(data, aiMsgId);
        }).catch(function () {});
      }
      if (typeof pmirrorCancel === 'function') pmirrorCancel();
      if (here) showSilentReply(seq, topic);
      finished=true;return;
    }

    if (typeof window.pcallParseReply === 'function') {
      if (!offline && !callOpts.aborted && here) fullText = window.pcallParseReply(fullText, topic).cleanText;
      else fullText = fullText.replace(/\[CALL:(voice|video)\]/gi, '').trim();
    }
    // AI 主动记：标记剥离不进气泡；离线/中止只剥不记，切话题也记回原话题
    if (typeof window.pmemParseReply === 'function') {
      fullText = window.pmemParseReply(fullText, topic, { execute: !offline && !callOpts.aborted, hint: here, userText: msgText }).cleanText;
    } else {
      fullText = fullText.replace(/\[REMEMBER\][\s\S]*?\[\/REMEMBER\]/gi, '').trim();
    }
    var _innerRes = pinnerParse(fullText); fullText = _innerRes.cleanText; var _innerText = (typeof pchatExtrasCfg==='function'&&pchatExtrasCfg().innerOn)?_innerRes.inner:''; if (_innerText) aiMsg.inner=_innerText;
    var _mcfg = (typeof pmultiCfg === 'function') ? pmultiCfg() : { on: true, max: 5, pace: 'natural' };
    var parts = psplitReplyParts(fullText, _mcfg);
    if (!parts.length) parts = [fullText];

    if (here) {
      if (typeof pmirrorFinish === 'function' && !callOpts.aborted) pmirrorFinish(parts[0]);
      else if (typeof pmirrorCancel === 'function') pmirrorCancel();
      // 当前话题：第一段立即上屏，其余段延迟逐条出现；
      // 延迟期间若切走，剩余段落回原话题而不是串进新话题。
      completeUser(null);
      _applyReplyParts(null, aiMsg, [parts[0]], { offline: offline, inner: _innerText });
      updateBubbleText(aiMsgId, parts[0]);
      finished=true;persistQuiet();
      if (!offline) {
        try{maybeExtractMemories(msgText, msgSnapshot, topic)}catch(e){}
        try{maybeAISendRedPacket()}catch(e){}
        try{maybeWriteDiary()}catch(e){}
        setTimeout(function() {
          if (sameRoom() && typeof maybeExtractTopicTags === 'function') maybeExtractTopicTags();
        }, 3000);
      }
      if (parts.length > 1) {
        var _timers = [], _delivered = 1;
        var _typingEl = document.getElementById('typing');
        var deliverPart = function (idx) {
          var pid = aiMsgId + '_p' + idx;
          if (sameRoom()) {
            if (messages.some(function(m){return m.id===userMsg.id})&&!messages.some(function (m) { return m.id === pid; })) {
              var newMsg = { id: pid, role: 'ai', text: parts[idx], time: Date.now(), isSticker: false };
              messages.push(newMsg);
              saveData();
              appendMessageRow(newMsg);
              scrollChatToBottom();
            }
          } else if (typeof mutateRoomData === 'function') {
            mutateRoomData(topic.agentId, topic.roomId, function (data) {
              if(completeUser(data))_applyReplyParts(data, aiMsg, parts.slice(0, idx + 1), { offline: offline, inner: _innerText });
            }).catch(function () {});
          }
          _delivered = Math.max(_delivered, idx + 1);
          if (_delivered >= parts.length) {
            _pendingPartsFlush = null;
            if (_typingEl && sameRoom()) pchatSetTyping(false);
          }
        };
        _pendingPartsFlush = function () {
          _timers.forEach(function (t) { clearTimeout(t); });
          for (var fi = _delivered; fi < parts.length; fi++) deliverPart(fi);
        };
        var _cum = 0;
        for (var pi = 1; pi < parts.length; pi++) {
          _cum += ppartDelay(parts[pi], _mcfg);
          (function (idx, d) {
            if (_typingEl && sameRoom()) pchatSetTyping(true); // 连发间隙显示「正在输入」
            _timers.push(setTimeout(function () { deliverPart(idx); }, d));
          })(pi, _cum);
        }
      }
      return;
    }

    if (typeof pmirrorCancel === 'function') pmirrorCancel();
    // 已切走（或切走又切回、代次已变）：整份回复落回原话题，不碰当前 UI。
    // 日记/红包等依赖当前全局状态的副作用跳过，避免串话；记忆提炼带话题落回。
    if (typeof mutateRoomData === 'function') {
      mutateRoomData(topic.agentId, topic.roomId, function (data) {
        if(completeUser(data))_applyReplyParts(data, aiMsg, parts, { offline: offline, inner: _innerText });
      }).then(function () {
        if (sameRoom()) renderMessages(false);
      }).catch(function () {});
    }
    finished=true;
    if (!offline)try{maybeExtractMemories(msgText, msgSnapshot, topic)}catch(e){}
  }).catch(function(e) {
    failed(e&&e.name==='AbortError'?'cancelled':'network',pchatPartialText(aiMsg&&aiMsg.text));
  });
  } // beginRequest
}
