

// 当前房间数据快照（显式话题参数：在途回复落盘到原话题时用）
function _roomSnapshot() {
  return {
    messages: messages, moodValue: moodValue, affectionLevel: affectionLevel,
    personaExtra: personaExtra, memoryStore: memoryStore, memoryConfig: memoryConfig,
    diaryEntries: diaryEntries, diaryConfig: diaryConfig, diaryCounter: diaryCounter,
    checkinData: checkinData, proactiveConfig: proactiveConfig,
    msgReactions: msgReactions, quickReplies: quickReplies,
    achievements: achievements, scheduledMessages: scheduledMessages,
    moodLog: moodLog, todos: todos, playlist: playlist,
    transactions: transactions, giftInventory: giftInventory, giftHistory: giftHistory,
    starredMessages: starredMessages,
    topicTags: (typeof topicTags !== 'undefined' ? topicTags : []),
    topicTagsEnabled: (typeof topicTagsEnabled !== 'undefined' ? topicTagsEnabled : true),
  };
}
function saveRoomData() {
  if (typeof _pendingSave !== 'undefined' && _pendingSave) {
    return _flushPendingSave().catch(function () {}).then(function () { return saveRoomData(); });
  }
  var guard = _saveGuard();
  if (guard) {
    if (_dataLoadFailed) _saveFailedToast(guard);
    var p = Promise.reject(guard); p.catch(function () {}); return p;
  }
  var key = roomKey();
  var snap = _roomSnapshot();
  return idbPut(key, snap).catch(function (e) { _saveFailedToast(e); throw e; });
}
// 把一份房间快照写回指定话题（不经过当前全局状态）。
// 在途回复在用户切走后完成时，用它把回复存回原话题而不是串话/丢失。
async function saveRoomSnapshot(agentId, roomId, snap) {
  await idbPut(roomKey(agentId, roomId), snap);
}
// 读-改-写指定话题的房间数据（串行化在切换队列里，避免与切换竞态）
function mutateRoomData(agentId, roomId, mutator) {
  return _enqueueSwitch(async function () {
    if (agentId === activeAgentId && roomId === activeRoomId && _dataReady && !_dataLoadFailed) {
      // 还是当前话题：直接改全局状态并正常保存
      mutator(null);
      await saveData();
      return true;
    }
    var data = await idbGet(roomKey(agentId, roomId));
    if (!data || typeof data !== 'object') data = { messages: [] };
    mutator(data);
    await idbPut(roomKey(agentId, roomId), data);
    return true;
  });
}

// 保存合并防抖：长对话时房间数据是整表一条记录，每次 saveData 都要把
// 全部消息重新序列化写 IndexedDB。发送一轮会连环调用好几次，旧版每次
// 都全量重写，消息越多越卡。现 300ms 内的同话题保存合并成一次（用最新
// 快照），所有调用方的 Promise 都等这次落盘；切话题/导出/切后台强制刷。
var _pendingSave = null; // {agentId, roomId, entries, wallpaper, waiters:[{res,rej}], timer}
function _execSave(job) {
  try { return _execSaveInner(job); } catch (e) { _saveFailedToast(e); return Promise.reject(e); }
}
function _execSaveInner(job) {
  try { PStore.ls.setRaw(AGENTS_LIST_KEY, JSON.stringify(agents)); } catch (e) {}
  try { PStore.ls.setRaw(ACTIVE_AGENT_KEY, job.agentId); } catch (e) {}
  var jobs = [];
  try { jobs.push(Promise.resolve(psave())); } catch (e) { jobs.push(Promise.reject(e)); }
  if (PStore.idb.putMany) jobs.push(PStore.idb.putMany(job.entries));
  else job.entries.forEach(function (en) { jobs.push(idbPut(en[0], en[1])); });
  if (job.wallpaper) jobs.push(idbPut('lock_wallpaper', job.wallpaper));
  else jobs.push(idbDelete('lock_wallpaper'));
  return Promise.all(jobs).then(function () { return true; }).catch(function (e) {
    _saveFailedToast(e);
    throw e;
  });
}
function _flushPendingSave() {
  var job = _pendingSave;
  if (!job) return Promise.resolve(true);
  _pendingSave = null;
  if (job.timer) clearTimeout(job.timer);
  var p = _execSave(job);
  p.then(function (v) { job.waiters.forEach(function (w) { w.res(v); }); },
         function (e) { job.waiters.forEach(function (w) { w.rej(e); }); });
  return p;
}
function saveData() {
  var guard = _saveGuard();
  if (guard) {
    if (_dataLoadFailed) _saveFailedToast(guard);
    var p = Promise.reject(guard); p.catch(function () {}); return p;
  }
  // 捕获当前话题身份：保存是异步的，中途切走也不许写错话题
  var agentId = activeAgentId, roomId = activeRoomId;
  var entries = [
    ['user_profile', userProfile],
    ['dark_mode', darkMode ? '1' : '0'],
    ['chat_bg', chatBg],
    ['lock_config', (function () {
      if (typeof _lsMigrate === 'function') _lsMigrate(); // 旧明文迁移为哈希再落盘
      return { enabled: lockConfig.enabled, mode: lockConfig.mode, pinHash: lockConfig.pinHash || '', pinLen: lockConfig.pinLen || 0, question: lockConfig.question, answerHash: lockConfig.answerHash || '', autoLockMinutes: lockConfig.autoLockMinutes };
    })()],
    [roomKey(agentId, roomId), _roomSnapshot()],
    [agentKey('bres_profile', agentId), bresProfile],
    [agentKey('moments', agentId), moments],
    [agentKey('moments_config', agentId), momentsConfig],
    [agentKey('balance', agentId), balance],
    [agentKey('checkin', agentId), checkinData],
    ['agents_list', agents],
    ['active_agent', agentId],
    ['active_room_' + agentId, roomId],
    ['rooms_' + agentId, rooms[agentId] || [{ id: 'default', name: '日常', createdAt: Date.now() }]],
  ];
  var wallpaper = lockConfig.wallpaper || '';
  // 已有待保存且话题不同：先把旧的刷掉，不许新快照盖到旧话题上
  if (_pendingSave && (_pendingSave.agentId !== agentId || _pendingSave.roomId !== roomId)) {
    _flushPendingSave().catch(function () {});
  }
  if (!_pendingSave) {
    _pendingSave = { agentId: agentId, roomId: roomId, entries: entries, wallpaper: wallpaper, waiters: [], timer: null };
  } else {
    _pendingSave.entries = entries;
    _pendingSave.wallpaper = wallpaper;
  }
  var job = _pendingSave;
  if (job.timer) clearTimeout(job.timer);
  job.timer = setTimeout(function () { _flushPendingSave().catch(function () {}); }, 300);
  return new Promise(function (res, rej) { job.waiters.push({ res: res, rej: rej }); });
}
// 导出/切换前把待落盘的保存全部等完
function flushSaves() {
  return _switchQueue.then(function () {
    var p = saveData();
    _flushPendingSave().catch(function () {});
    return p;
  });
}
// 切后台/关页面前把合并中的保存立刻落盘，防丢最后一轮
try {
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && _pendingSave) _flushPendingSave().catch(function () {});
  });
  window.addEventListener('pagehide', function () {
    if (_pendingSave) _flushPendingSave().catch(function () {});
  });
} catch (e) {}

// ═══════════════════════════════════════════════════════════════
//  Agent switching & management
// ═══════════════════════════════════════════════════════════════
// ── Room / Agent management（全部串行化 + 代次）─────────────────────
function _resetRoomVolatile() {
  messages = []; moodValue = 55; affectionLevel = 1; personaExtra = '';
  memoryStore = []; diaryEntries = []; diaryCounter = 0;
  msgReactions = {}; achievements = {}; moodLog = {};
  quickReplies = ['嗯嗯', '哈哈', '想你了', '在干嘛', '晚安'];
  proactiveConfig = { enabled: false, lastProactiveTime: 0, intervalMin: 180, quietStart: 0, quietEnd: 6 };
  scheduledMessages = [];
  msgCountMorning = 0; msgCountNight = 0; msgCountIdle = 0;
  _lastMsgSilenced = false; _lastSilenceTime = 0;
  todos = []; playlist = []; transactions = [];
  giftInventory = []; giftHistory = []; starredMessages = [];
  if (typeof topicTags !== 'undefined') topicTags = [];
  if (typeof _pendingGifts !== 'undefined') _pendingGifts = [];
  if (typeof _pendingQuote !== 'undefined') _pendingQuote = null;
  _aiGiftLog = null;
  if (typeof _claimedGifts !== 'undefined') _claimedGifts = {};
  if (typeof _currentPlayingId !== 'undefined') _currentPlayingId = null;
  if (typeof _timelineDate !== 'undefined') {
    _timelineDate = null; _timelineMsgs = []; _timelineYear = 0; _timelineMonth = 0;
  }
  searchResults = []; searchIndex = -1;
  renderShowAll = false;
  if (typeof presetMsgWindow === 'function') presetMsgWindow();
  var ppDiv = document.getElementById('playlistNowPlaying');
  if (ppDiv) ppDiv.classList.remove('show');
  var ppIframe = document.getElementById('playlistIframe');
  if (ppIframe) ppIframe.src = '';
  if (typeof invalidatePromptCache === 'function') invalidatePromptCache();
}
function _afterTopicLoad() {
  updateChatHeader();
  if (typeof updateAvatars === 'function') updateAvatars();
  updateMoodUI();
  updateCharacterStatus();
  renderMessages();
  renderQuickReplies();
  if (typeof renderMoments === 'function') renderMoments();
  if (typeof renderMoodCalendar === 'function') renderMoodCalendar();
  if (typeof renderAchievementSummary === 'function') renderAchievementSummary();
  if (typeof applyChatBg === 'function') applyChatBg();
  var tl = document.getElementById('pageTimeline');
  if (tl && tl.classList.contains('active') && typeof renderTimelineCalendar === 'function') {
    renderTimelineCalendar();
  }
}
// 在途发送的收尾：切话题时中止当前请求并复位发送 UI。
// 旧回调凭发送令牌识别自己已过期，不会再清掉新话题的 isSending。
function _interruptSending() {
  if (typeof _sendSeq !== 'undefined') _sendSeq++;
  if(typeof _chatCancelPending!=='undefined')_chatCancelPending=null;
  if (abortController) { try { abortController.abort(); } catch (e) {} abortController = null; }
  if (silenceTimer) { clearTimeout(silenceTimer); silenceTimer = null; }
  isSending = false;
  pendingRedPacketMsgId = null;
  pendingRedPacketId = null;
  var typing = document.getElementById('typing');
  if (typing && typeof pchatSetTyping==='function') pchatSetTyping(false);
  var sendBtn = document.getElementById('sendBtn');
  if(sendBtn)sendBtn.disabled=false;
  if (sendBtn && sendBtn.classList.contains('stop')) {
    sendBtn.textContent = '➤';
    sendBtn.classList.remove('stop');
    sendBtn.onclick = function () { sendMsg(); };
  }
  nowPlayingVoiceId = null;
  if (voicePlayTimer) { clearTimeout(voicePlayTimer); voicePlayTimer = null; }
}

function switchRoom(roomId) {
  if (roomId === activeRoomId && _dataReady) return Promise.resolve(true);
  var gen = ++_topicGen;
  return _enqueueSwitch(async function () {
    if (gen !== _topicGen) return false;   // 已有更新的切换意图，本次作废
    // 先把当前房间存完（等事务完成）再切，快速连切不丢/不串
    if (_dataReady && !_dataLoadFailed) {
      try { await saveRoomData(); } catch (e) { /* 已提示，继续切换 */ }
    }
    if (gen !== _topicGen) return false;
    _interruptSending();
    _dataReady = false;
    activeRoomId = roomId;
    _resetRoomVolatile();
    renderMessages();
    var ok = await loadData({ gen: gen });
    if (gen !== _topicGen) return false;
    _dataReady = true;
    try { await idbPut('active_room_' + activeAgentId, activeRoomId); } catch (e) {}
    _afterTopicLoad();
    if (ok) showToast(PI18n.t("355f8b2b9036c4") + getRoomName() + '」📂');
    else showToast('「' + getRoomName() + PI18n.t("387edafc1e8441"));
    return ok;
  });
}

function getRoomName() {
  var rl = rooms[activeAgentId] || [];
  for (var i = 0; i < rl.length; i++) {
    if (rl[i].id === activeRoomId) return rl[i].name;
  }
  return '日常';
}

function createRoom(name) {
  if (!name || !name.trim()) { showToast(PI18n.t("036f642fa9c08b")); return Promise.resolve(null); }
  name = name.trim();
  var rl = rooms[activeAgentId] || [];
  for (var i = 0; i < rl.length; i++) {
    if (rl[i].name === name) { showToast(PI18n.t("6a6b2c236733f7")); return Promise.resolve(null); }
  }
  var newRoom = {
    id: 'room_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: name, createdAt: Date.now()
  };
  rl.push(newRoom);
  rooms[activeAgentId] = rl;
  // AI 创建那一刻就默认设小手机密码（没创建的话题没有密码）
  try { if (window.paiphone) window.paiphone.ensure(activeAgentId, newRoom.id); } catch (e) {}
  return idbPut('rooms_' + activeAgentId, rl).then(function () {
    try { PStore.ls.setRaw('rooms_' + activeAgentId, JSON.stringify(rl)); } catch (e) {}
    showToast(PI18n.t("b05f1de2ec84ed") + name + '」✅');
    return switchRoom(newRoom.id).then(function () { return newRoom; });
  }).catch(function (e) {
    rooms[activeAgentId] = rl.filter(function (r) { return r.id !== newRoom.id; });
    try { if (window.paiphone) window.paiphone.remove(activeAgentId, newRoom.id); } catch (e) {}
    _saveFailedToast(e);
    return null;
  });
}

function deleteRoom(roomId) {
  var agentId = activeAgentId;
  var rl = rooms[agentId] || [];
  if (rl.length <= 1) { showToast(PI18n.t("3575b69a87b31a")); return Promise.resolve(false); }
  if (roomId === 'default') { showToast(PI18n.t("2611b6814989be")); return Promise.resolve(false); }
  var targetName = roomId;
  for (var i = 0; i < rl.length; i++) { if (rl[i].id === roomId) { targetName = rl[i].name; break; } }
  if (!confirm(PI18n.t("5042b65bb323c3") + targetName + PI18n.t("6c0697d2ead75e"))) {
    return Promise.resolve(false);
  }
  var gen = ++_topicGen;
  return _enqueueSwitch(async function () {
    var wasCurrent = (activeRoomId === roomId && activeAgentId === agentId);
    if (wasCurrent) { _interruptSending(); _dataReady = false; }
    // 级联：房间数据 + 长期记忆 + 短信 + 提炼标记 + 小屋 + 论坛帖
    await _cascadeDeleteTopic(agentId, roomId);
    rooms[agentId] = (rooms[agentId] || []).filter(function (r) { return r.id !== roomId; });
    await idbPut('rooms_' + agentId, rooms[agentId]);
    try { PStore.ls.setRaw('rooms_' + agentId, JSON.stringify(rooms[agentId])); } catch (e) {}
    if (wasCurrent) {
      activeRoomId = (rooms[agentId][0] && rooms[agentId][0].id) || 'default';
      _resetRoomVolatile();
      var ok = await loadData({ gen: gen });
      _dataReady = true;
      try { await idbPut('active_room_' + agentId, activeRoomId); } catch (e) {}
      _afterTopicLoad();
      if (!ok) showToast(PI18n.t("85895fb2780f57"));
    }
    showToast(PI18n.t("5eabb3cc3494fe") + targetName + PI18n.t("1f2bcf2a22ad0c"));
    return true;
  }).catch(function (e) { _saveFailedToast(e); return false; });
}

function renameRoom(roomId, newName) {
  if (!newName || !newName.trim()) return Promise.resolve(false);
  newName = newName.trim();
  var rl = rooms[activeAgentId] || [];
  var found = false;
  for (var i = 0; i < rl.length; i++) {
    if (rl[i].id === roomId) { rl[i].name = newName; found = true; break; }
  }
  if (!found) return Promise.resolve(false);
  rooms[activeAgentId] = rl;
  return idbPut('rooms_' + activeAgentId, rl).then(function () {
    try { PStore.ls.setRaw('rooms_' + activeAgentId, JSON.stringify(rl)); } catch (e) {}
    updateChatHeader();
    showToast(PI18n.t("1cbd94a8725ad3"));
    return true;
  }).catch(function (e) { _saveFailedToast(e); return false; });
}

function switchAgent(newAgentId) {
  if (newAgentId === activeAgentId && _dataReady) return Promise.resolve(true);
  if (!agents.some(function (a) { return a.id === newAgentId; })) return Promise.resolve(false);
  var gen = ++_topicGen;
  return _enqueueSwitch(async function () {
    if (gen !== _topicGen) return false;
    if (_dataReady && !_dataLoadFailed) {
      try { await saveData(); } catch (e) { /* 已提示 */ }
    }
    if (gen !== _topicGen) return false;
    _interruptSending();
    _dataReady = false;
    activeAgentId = newAgentId;
    activeRoomId = 'default';   // loadData(restoreRoom) 会换成该角色上次的房间
    _resetRoomVolatile();
    moments = []; checkinData = { lastDate: '', streak: 0 };
    balance = 1000; bresProfile = {};
    renderMessages();
    var ok = await loadData({ gen: gen, restoreRoom: true });
    if (gen !== _topicGen) return false;
    _dataReady = true;
    try { PStore.ls.setRaw(ACTIVE_AGENT_KEY, activeAgentId); } catch (e) {}
    try { await idbPut('active_agent', activeAgentId); } catch (e) {}
    var searchBar = document.getElementById('searchBarWrap');
    if (searchBar) searchBar.classList.remove('show');
    _afterTopicLoad();
    if (ok) showToast(PI18n.t("543b8d1935f064") + getAgentName() + ' ✅');
    else showToast(getAgentName() + PI18n.t("10c8f552467282"));
    return ok;
  });
}

function createAgent(name, avatar, personaTemplate) {
  var agent = {
    id: 'agent_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: name || '新智能体',
    avatar: avatar || '🤖',
    personaTemplate: personaTemplate || '你是一个友善的AI助手。请用简短自然的语气回复，像真人聊天一样。',
    createdAt: Date.now()
  };
  agents.push(agent);
  rooms[agent.id] = [{ id: 'default', name: '日常', createdAt: Date.now() }];
  // AI 创建那一刻就默认设小手机密码（默认话题一台）
  try { if (window.paiphone) window.paiphone.ensure(agent.id, 'default'); } catch (e) {}
  saveAgents();
  idbPut('rooms_' + agent.id, rooms[agent.id]).catch(function (e) { _saveFailedToast(e); });
  return agent;
}

function updateAgent(id, updates) {
  var idx = agents.findIndex(function (a) { return a.id === id; });
  if (idx === -1) return;
  if (updates.name !== undefined) agents[idx].name = updates.name;
  if (updates.avatar !== undefined) agents[idx].avatar = updates.avatar;
  if (updates.personaTemplate !== undefined) agents[idx].personaTemplate = updates.personaTemplate;
  saveAgents();
}

function deleteAgent(id) {
  if (id === 'bres') return Promise.resolve(false);
  var idx = agents.findIndex(function (a) { return a.id === id; });
  if (idx === -1) return Promise.resolve(false);
  var name = agents[idx].name || id;
  // 确认框由调用方（角色列表）负责，这里只做级联删除，避免双弹框
  var gen = ++_topicGen;
  return _enqueueSwitch(async function () {
    var wasCurrent = (activeAgentId === id);
    if (wasCurrent) { _interruptSending(); _dataReady = false; }
    // 先拿到该角色全部房间（注册表可能还没加载，先读一遍）
    var rl = rooms[id];
    if (!rl || !rl.length) {
      try { rl = await idbGet('rooms_' + id); } catch (e) { rl = null; }
      if (!Array.isArray(rl) || !rl.length) rl = [{ id: 'default' }];
    }
    for (var i = 0; i < rl.length; i++) {
      await _cascadeDeleteTopic(id, rl[i].id);
    }
    // 角色级数据 + 注册表 + 主动配置里的残留开关
    var agentKeys = ['bres_profile', 'moments', 'moments_config', 'balance', 'checkin'].map(function (k) {
      return agentKey(k, id);
    }).concat(['rooms_' + id, 'active_room_' + id]);
    if (PStore.idb.deleteMany) await PStore.idb.deleteMany(agentKeys);
    try {
      PStore.ls.remove('rooms_' + id);
      PStore.ls.remove('pent_mem2_' + id);
      PStore.ls.remove('pent_mem3_migrated_' + id);
    } catch (e) {}
    for (var ci = 0; ci < 2; ci++) {
      var cfgKey = ci === 0 ? 'pent_sms_cfg' : 'pent_forum_cfg';
      try {
        var cfg = await idbGet(cfgKey);
        if (cfg && cfg.proactiveEnabled && cfg.proactiveEnabled[id] !== undefined) {
          delete cfg.proactiveEnabled[id];
          await idbPut(cfgKey, cfg);
        }
      } catch (e) {}
    }
    agents = agents.filter(function (a) { return a.id !== id; });
    delete rooms[id];
    await saveAgents();
    if (wasCurrent) {
      activeAgentId = agents.length ? agents[0].id : 'bres';
      activeRoomId = 'default';
      _resetRoomVolatile();
      moments = []; checkinData = { lastDate: '', streak: 0 };
      balance = 1000; bresProfile = {};
      var ok = await loadData({ gen: gen, restoreRoom: true });
      _dataReady = true;
      try { PStore.ls.setRaw(ACTIVE_AGENT_KEY, activeAgentId); } catch (e) {}
      try { await idbPut('active_agent', activeAgentId); } catch (e) {}
      _afterTopicLoad();
      if (!ok) showToast(PI18n.t("02cc00ad768d31"));
    }
    showToast(PI18n.t("0d57611710beaa") + name + PI18n.t("1f2bcf2a22ad0c"));
    return true;
  }).catch(function (e) { _saveFailedToast(e); return false; });
}

function saveAgents() {
  try { PStore.ls.setRaw(AGENTS_LIST_KEY, JSON.stringify(agents)); } catch (e) {}
  return idbPut('agents_list', agents).catch(function (e) { _saveFailedToast(e); throw e; });
}

// ╔══════════════════════════════════════════════════════════════╗


// ╔══════════════════════════════════════════════════════════════╗
// ║  模块 B: 导航 & 消息渲染 & AI (Tab + Messages + DeepSeek)  ║
// ╚══════════════════════════════════════════════════════════════╝
