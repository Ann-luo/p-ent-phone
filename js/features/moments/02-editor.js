

function updateMomentsBadge() {
  const badge = document.getElementById('momentsBadge');
  if (momentsUnread > 0) {
    badge.classList.add('show');
    badge.textContent = '•';
  } else {
    badge.classList.remove('show');
  }
}

// Auto-interact: AI likes/comments on user posts & replies to user comments
// Now supports multi-turn replies up to MAX_REPLY_CHAIN exchanges per post
const MAX_REPLY_CHAIN = 6;
var lastInteractionTime = 0;
var _interactErrorCount = 0;
var _interactInFlight = false, _interactBackoffUntil = 0;

function autoInteractMoments() {
  if (!apiKey || !moments.length || isSending || _interactInFlight) return;
  if (Date.now() < _interactBackoffUntil) return;
  // Throttle: run at most once per 60 seconds (heartbeat ticks every 30s)
  if (Date.now() - lastInteractionTime < 60000) return;

  const now = Date.now();
  var didSomething = false;
  var agentName = getAgentName();

  // Phase 1: Auto-like ONE user post per tick agent hasn't liked yet (no API needed)
  for (const m of moments) {
    if (m.author !== 'user') continue;
    if (now - m.time < 10000) continue; // wait 10s after post
    if (now - m.time > 7 * 86400000) continue; // 只点赞最近 7 天，不翻旧账
    if (!m.likes) m.likes = [];
    if (m.likes.includes(agentName)) continue;
    m.likes.push(agentName);
    didSomething = true;
    break;
  }

  // Phase 2: Find one post that needs an AI interaction (comment or reply)
  var actionTarget = null;
  var actionType = ''; // 'comment_user_post' | 'reply_user_comment'

  // Priority 1: User posts where agent hasn't commented yet
  for (const m of moments) {
    if (m.author !== 'user') continue;
    if (now - m.time < 10000) continue;
    if (now - m.time > 48 * 3600000) continue; // 只评论最近 48 小时的，不逐条补评历史烧 API
    const bresCommented = (m.comments || []).some(c => c.author === agentName);
    if (!bresCommented) {
      actionTarget = m;
      actionType = 'comment_user_post';
      break;
    }
  }

  // Priority 2: Any post (user or bres) where user commented last,
  // agent hasn't replied yet, and reply chain not exhausted
  if (!actionTarget) {
    for (const m of moments) {
      const cmts = m.comments || [];
      if (!cmts.length) continue;
      const lastCmt = cmts[cmts.length - 1];
      if (lastCmt.author === agentName) continue; // already replied
      if (now - lastCmt.time < 10000) continue; // wait 10s after comment
      if (now - lastCmt.time > 7 * 86400000) continue; // 一周前的评论不回了
      // Check reply chain length — cap at MAX_REPLY_CHAIN bres replies per post
      const bresReplyCount = cmts.filter(c => c.author === agentName).length;
      if (bresReplyCount >= MAX_REPLY_CHAIN) continue;
      actionTarget = m;
      actionType = 'reply_user_comment';
      break;
    }
  }

  if (!actionTarget) {
    if (didSomething) { saveData(); renderMoments(); }
    return;
  }

  lastInteractionTime = now;
  _interactInFlight = true;
  const capAid2 = activeAgentId, capTargetId = actionTarget.id;

  // Build prompt — keep it simple, don't confuse the model
  var sysMsg = '';
  var usrMsg = '';
  if (actionType === 'comment_user_post') {
    sysMsg = '你是' + agentName + '。用温柔自然的语气回复朋友圈，8-25字。只回复内容本身，不要加引号或前缀。';
    usrMsg = '她发了朋友圈："' + actionTarget.content + '"\n\n请以' + agentName + '的身份评论：';
  } else {
    const lastCmt = (actionTarget.comments || []).slice(-1)[0];
    sysMsg = '你是' + agentName + '。用温柔自然的语气回复朋友圈评论，8-25字。只回复内容本身，不要加引号或前缀。';
    usrMsg = '你发了："' + actionTarget.content + '"\n她评论："' + lastCmt.text + '"\n\n请以' + agentName + '的身份回复她：';
  }

  pCompatFetch({
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
    body: JSON.stringify({
      model: modelName,
      messages: [
        { role: 'system', content: sysMsg },
        { role: 'user', content: usrMsg },
      ],
      temperature: temperature,
      top_p: topP,
      max_tokens: 200,
      stream: false,
    }),
  })
  .then(r => {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  })
  .then(data => {
    const rawContent = data.choices?.[0]?.message?.content;
    _interactInFlight = false;
    const reply = (rawContent || '').trim();
    if (!reply) { _interactBackoffUntil = Date.now() + 10 * 60000; return; } // silence: back off, don't retry every tick
    if (capAid2 !== activeAgentId) return;
    actionTarget = moments.find(function(m){return m.id===capTargetId});
    if (!actionTarget) return;
    if (!actionTarget.comments) actionTarget.comments = [];
    actionTarget.comments.push({
      id: 'c_' + Date.now() + '_' + Math.random().toString(36).slice(2,6),
      author: agentName,
      text: reply,
      time: Date.now(),
    });
    saveData();
    momentsUnread++;
    updateMomentsBadge();
    _interactErrorCount = 0;
    renderMoments();
  })
  .catch(err => {
    _interactInFlight = false;
    _interactBackoffUntil = Date.now() + Math.min(3600000, 300000 * Math.pow(2, Math.min(3, _interactErrorCount)));
    _interactErrorCount++;
    console.error('autoInteractMoments error:', err.message);
    // Only show toast on first error, then every 5 failures
    if (_interactErrorCount === 1 || _interactErrorCount % 5 === 0) {
      showToast(PI18n.t("b47733b1a5e763") + (err.message || PI18n.t("88c035ff99b670")) + PI18n.t("5f4c76c4418a01") + _interactErrorCount + PI18n.t("2ee6b69fc2b576"));
    }
  });

  if (didSomething && !actionTarget) { saveData(); renderMoments(); }
  else if (didSomething) { saveData(); }
}

// AI auto-cleans own old moments (older than 3 days) — configurable
function autoCleanMoments() {
  if (!momentsConfig.autoCleanEnabled) return;
  const cutoff = Date.now() - 90 * 86400000; // 长期存储：自动清理放长到 90 天
  const before = moments.length;
  moments = moments.filter(m => !(m.author === 'bres' && m.time < cutoff));
  if (moments.length < before) saveData();
}

// AI auto-cleans old memories (older than configured days) — toggleable
function autoCleanMemories() {
  if (!memoryConfig.autoCleanEnabled) return;
  const cutoff = Date.now() - Math.max(memoryConfig.cleanDays || 7, 90) * 86400000; // 镜像清理放长到至少 90 天，宫殿不受影响
  const before = memoryStore.length;
  // Only clean auto-extracted memories (not the 3 core ones)
  const coreKeys = ['名字', '身份信息', '爱好', '喜欢吃的', '重要日期', '健康相关', '生活状态', '性格特点'];
  memoryStore = memoryStore.filter(m => coreKeys.includes(m.key) || m.time >= cutoff);
  if (memoryStore.length < before) saveData();
}

// Unified heartbeat: replaces 4+ scattered setIntervals with one 15-second tick
// Each subsystem uses a "last run" timestamp to decide if it should fire
var _heartbeatId = null;
var _heartbeatLast = {
  fast: 0,    // scheduled messages, status — every 60s
  moments: 0, // autoPost, autoInteract, proactive — every 60s
  redpack: 0, // AI red packet send/claim — every 60s
  cleanup: 0, // autoClean moments + memories — every 5 min
  clock: 0,   // status bar clock — every 30s
};

function startHeartbeat() {
  if (_heartbeatId) return; // already running
  _heartbeatId = setInterval(() => {
    const now = Date.now();
    // Fast tick (60s): scheduled messages + character status
    if (now - _heartbeatLast.fast >= 60000) {
      _heartbeatLast.fast = now;
      checkScheduledMessages();
      updateCharacterStatus();
    }
    // Moments tick (30s): auto post, auto interact, proactive
    if (now - _heartbeatLast.moments >= 30000) {
      _heartbeatLast.moments = now;
      autoPostMoment();
      autoInteractMoments();
      checkProactiveMessage();
      checkSMSProactive();checkProactiveCheck();checkForumProactive();if(typeof checkCottageBackground==='function')checkCottageBackground();
    }
    // Red packet tick (60s)
    if (now - _heartbeatLast.redpack >= 60000) {
      _heartbeatLast.redpack = now;
      maybeAISendRedPacket();
      maybeAIClaimRedPacket();
    }
    // Cleanup tick (5 min)
    if (now - _heartbeatLast.cleanup >= 300000) {
      _heartbeatLast.cleanup = now;
      autoCleanMoments();
      autoCleanMemories();
      saveRoomData(); // Persist moodLog via IDB
    }
    // Clock tick (30s)
    if (now - _heartbeatLast.clock >= 30000) {
      _heartbeatLast.clock = now;
      updateClock();
    }
  }, 15000);
}

function stopHeartbeat() {
  if (_heartbeatId) { clearInterval(_heartbeatId); _heartbeatId = null; }
}

// Proactive messaging: AI 主动找用户（按当前 房间→话题）。
// 开关默认关（state.js 默认 enabled:false），开启会消耗一点 API，设置页已明示。
function checkProactiveMessage() {
  if (!proactiveConfig.enabled || isSending) return;
  if (typeof pgetActive === 'function') {
    var _p = pgetActive();
    if (!_p || !_p.baseUrl || !_p.apiKey) return; // 没配渠道不烧、不报错
  } else if (!apiKey) return;
  var intervalMs = Math.max(30, proactiveConfig.intervalMin || 180) * 60000;
  if (Date.now() - (proactiveConfig.lastProactiveTime || 0) < intervalMs) return;
  const hour = new Date().getHours();
  var qs = (proactiveConfig.quietStart != null ? proactiveConfig.quietStart : 0);
  var qe = (proactiveConfig.quietEnd != null ? proactiveConfig.quietEnd : 6);
  if (qs !== qe && ((qs < qe && hour >= qs && hour < qe) || (qs > qe && (hour >= qs || hour < qe)))) return;
  var reason = '', msgTag = '';
  if (msgCountMorning === 0 && msgCountNight === 0) {
    msgCountMorning = messages.some(m => m.role === 'ai' && m.isProactive === 'morning') ? 1 : -1;
    msgCountNight = messages.some(m => m.role === 'ai' && m.isProactive === 'night') ? 1 : -1;
  }
  if (hour >= 6 && hour <= 9 && msgCountMorning !== 1) {
    reason = '现在是早上，主动跟她打个招呼，开启新的一天，1-2句自然口语';
    msgTag = 'morning';
  } else if (hour >= 21 && hour <= 23 && msgCountNight !== 1) {
    reason = '现在是晚上，主动关心她一下，叮嘱早点休息，1-2句自然口语';
    msgTag = 'night';
  } else {
    const lastMsgTime = messages.length ? messages[messages.length - 1].time : 0;
    if (Date.now() - lastMsgTime < 3 * 3600000) return; // 聊得正热不打扰
    reason = '她有一阵没说话了，主动找她聊一句，可以分享小事或关心近况，1-2句自然口语';
    msgTag = 'idle';
  }
  proactiveConfig.lastProactiveTime = Date.now(); // attempt stamp: failure/silence backs off a full interval
  saveData();
  var capAid3 = activeAgentId, capRid3 = activeRoomId;
  const context = messages.slice(-6)
    .filter(function (m) { return m.type !== 'gift_sent' && m.type !== 'gift_received' && m.text; })
    .map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text }));
  pchatCompletion(
    [{ role: 'system', content: buildSystemPrompt() + '\n【主动消息】' + reason + '。只输出消息本身，不要解释，不要加引号。' }].concat(context),
    { stream: false, temperature: temperature, maxTokens: 120 }
  ).then(function (reply) {
    reply = String(reply || '').trim();
    if (!reply) return;
    if (capAid3 !== activeAgentId || capRid3 !== activeRoomId) return; // don't drop into another topic
    var _pparts = (typeof psplitReplyParts === 'function')
      ? psplitReplyParts(reply, Object.assign({}, (typeof pmultiCfg === 'function' ? pmultiCfg() : {}), { max: 3 }))
      : [reply];
    var _pbase = 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    _pparts.forEach(function (part, pi) {
      setTimeout(function () {
        if (capAid3 !== activeAgentId || capRid3 !== activeRoomId) return;
        var _pm = { id: pi ? _pbase + '_p' + pi : _pbase, role: 'ai', text: part, time: Date.now(), isSticker: false, isProactive: msgTag };
        if (messages.some(function (m) { return m.id === _pm.id; })) return;
        messages.push(_pm);
        saveData();
        if (typeof appendMessageRow === 'function') { appendMessageRow(_pm); scrollChatToBottom(); }
        else renderMessages(false);
      }, pi * ((typeof ppartDelay === 'function') ? ppartDelay(part) : 800));
    });
    if (msgTag === 'morning') msgCountMorning = 1;
    if (msgTag === 'night') msgCountNight = 1;
    setMood(moodValue + 3);
    if (typeof pnotify === 'function') pnotify({ title: '💬 ' + getAgentName() + PI18n.t("52236c628eb2a5"), text: reply.slice(0, 60), icon: '💬', sys: true, target: 'phone' });
    if (typeof pmemNote === 'function') pmemNote(pmemCurrentConv(), '我主动给她发了消息：' + reply.slice(0, 60), 4);
  }).catch(function () { /* silent: 下个间隔再试 */ });
}

// ── Transaction recording ────────────────────────────────────────────
function addTransaction(type, amount, description, relatedMsgId) {
  transactions.unshift({
    id: 'txn_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    type: type,        // 'redpacket_in' | 'redpacket_out' | 'checkin' | 'gift_buy' | 'fine' | 'transfer_in' | 'transfer_out'
    amount: amount,    // + for income, - for expense
    balance: balance,   // balance AFTER the change
    description: description,
    relatedMsgId: relatedMsgId || null,
    time: Date.now(),
  });
  saveData();
}

// AI sends red packet occasionally when mood is high
function maybeAISendRedPacket() {
  if (!apiKey || moodValue < 60 || affectionLevel < 2) return;
  if (Math.random() > 0.03) return; // 3% chance per tick to send
  if (messages.some(m => m.type === 'red_packet' && m.role === 'ai' && Date.now() - m.time < 21600000)) return;

  var amount = Math.floor(Math.random() * 15) + 5;
  var agentName = getAgentName();
  var fallbacks = ['一点小心意 💕', '拿去买好吃的 🍰', '今天也要开心呀 ✨', '给你的小惊喜 🎁'];

  var capAid4 = activeAgentId, capRid4 = activeRoomId;
  // Generate persona-appropriate blessing via AI
  var prompt = '你给' + (userProfile.name || '她') + '发了一个小额红包（' + amount + '元）。请用一句15字以内的话作为红包祝福语，必须符合你的角色性格和说话风格。只返回祝福语本身，不要引号不要解释。';
  pCompatFetch({
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
    body: JSON.stringify({
      model: modelName,
      messages: [
        { role: 'system', content: buildSystemPrompt() },
        { role: 'user', content: prompt },
      ],
      temperature: 0.9, max_tokens: 30, stream: false,
    }),
  })
  .then(function(r) { return r.json(); })
  .then(function(data) {
    if (capAid4 !== activeAgentId || capRid4 !== activeRoomId) return;
    var blessing = ((data.choices?.[0]?.message?.content?.trim() || '').replace(/\s+/g, ' ').slice(0, 20)) || fallbacks[Math.floor(Math.random() * fallbacks.length)];
    messages.push({
      id: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2,6),
      role: 'ai', type: 'red_packet',
      redPacketData: { id: 'rp_' + Date.now(), amount: amount, blessing: blessing, opened: false, from: 'bres', to: 'user' },
      time: Date.now(),
    });
    saveData();
    renderMessages(false);
    if (typeof pnotify === 'function') pnotify({ title: '🧧 ' + agentName + PI18n.t("e589c7c43a989f"), text: blessing, icon: '🧧', sys: true, target: 'phone' });
  })
  .catch(function() {
    if (capAid4 !== activeAgentId || capRid4 !== activeRoomId) return;
    // API failed — use generic fallback
    var blessing = fallbacks[Math.floor(Math.random() * fallbacks.length)];
    messages.push({
      id: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2,6),
      role: 'ai', type: 'red_packet',
      redPacketData: { id: 'rp_' + Date.now(), amount: amount, blessing: blessing, opened: false, from: 'bres', to: 'user' },
      time: Date.now(),
    });
    saveData();
    renderMessages(false);
  });
}

// AI claims red packets sent by user after a short delay
function maybeAIClaimRedPacket() {
  // 领红包是本地动作，不需要 API；旧版要求 apiKey 且超 90 秒静默领取不道谢
  const now = Date.now();
  for (const msg of messages) {
    if (msg.type !== 'red_packet' || msg.role !== 'user') continue;
    if (!msg.redPacketData || msg.redPacketData.opened) continue;
    if (msg.redPacketData.from !== 'user' || msg.redPacketData.to !== 'bres') continue;
    if (now - msg.time < 20000) continue; // 发出 20 秒后再领，像真人看到
    if (Math.random() > 0.5) continue;    // 每分钟心跳约一半概率，通常 1-2 分钟内领
    msg.redPacketData.opened = true;
    msg.redPacketData.claimedAt = now;
    saveData();
    renderMessages(false);
    const thanks = ['谢谢你的红包 🧧💕', '收到啦，真是个惊喜 ✨', '你的心意我收到了 💚', '谢谢你 🥰'];
    showToast(getAgentName() + PI18n.t("9773ba96a56e8b") + thanks[Math.floor(Math.random() * thanks.length)]);
    if (typeof pmemNote === 'function') pmemNote(pmemCurrentConv(), '她给我发了红包（¥' + msg.redPacketData.amount + '），我领了', 4);
    break; // Only claim one per tick
  }
}

// Nudge (拍一拍): double-click bres avatar in chat header
// Uses a click timer to distinguish single-click (agent list) vs double-click (nudge)
var _nudgeClickTimer = null;
function handleAvatarClick() {
  if (_nudgeClickTimer) {
    // Second click within 350ms → double-click → nudge
    clearTimeout(_nudgeClickTimer);
    _nudgeClickTimer = null;
    doNudge();
    return;
  }
  // First click → wait before showing agent list
  _nudgeClickTimer = setTimeout(function() {
    _nudgeClickTimer = null;
    showAgentList();
  }, 350);
}
function doNudge() {
  const avatar = document.getElementById('bresAvatar');
  avatar.classList.remove('nudge-shake');
  void avatar.offsetWidth;
  avatar.classList.add('nudge-shake');
  // Generate cute response based on mood
  var agentName = getAgentName();
  const nudges = moodValue > 70
    ? [agentName + '回头对你温柔一笑 💕', agentName + '轻轻握住了你的手 ✨', agentName + '眼里满是宠溺 🥰']
    : moodValue > 40
    ? [agentName + '抬起头看向你 😊', agentName + '轻声说：我在呢', agentName + '对你微微点头 💚']
    : [agentName + '从沉思中回过神…', agentName + '的眼神有些疲惫，但还是温柔地看向你', agentName + '淡淡地笑了笑'];
  const msg = nudges[Math.floor(Math.random() * nudges.length)];
  showToast(PI18n.t("58823a2c06d03a") + agentName + ' · ' + msg);
}

// Message reaction system
var pendingReactionMsgId = null;

function showReactionBar(msgId, event) {
  pendingReactionMsgId = msgId;
  const bar = document.getElementById('reactionBar');
  const rect = event.target.getBoundingClientRect();
  const phoneRect = document.querySelector('.phone').getBoundingClientRect();
  const top = rect.top - phoneRect.top - 36;
  const left = Math.min(rect.left - phoneRect.left, phoneRect.width - 160);
  bar.style.top = top + 'px';
  bar.style.left = Math.max(4, left) + 'px';
  bar.classList.add('show');
  event.stopPropagation();
}

function hideReactionBar() {
  document.getElementById('reactionBar').classList.remove('show');
  pendingReactionMsgId = null;
}

function addReaction(emoji) {
  if (!pendingReactionMsgId) return;
  if (!msgReactions[pendingReactionMsgId]) msgReactions[pendingReactionMsgId] = [];
  const idx = msgReactions[pendingReactionMsgId].indexOf(emoji);
  if (idx > -1) msgReactions[pendingReactionMsgId].splice(idx, 1);
  else msgReactions[pendingReactionMsgId].push(emoji);
  hideReactionBar();
  saveData();
  renderMessages();
}



