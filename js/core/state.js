// ===== js/core/state.js — 数据层: agents/rooms/状态 =====
// 阶段1拆分: 原 index.html 内联脚本第 877-1561 行, 顺序与全局作用域不变。
// ╔══════════════════════════════════════════════════════════════╗
// ║  模块 A: 数据层 (Data & Storage)                           ║
// ╚══════════════════════════════════════════════════════════════╝
// ====================================================================
//  Data & Storage
// ====================================================================
// ── Agent management ─────────────────────────────────────────────
const AGENTS_LIST_KEY = 'pent_agents_list';
const ACTIVE_AGENT_KEY = 'pent_active_agent';
const GLOBAL_SETTINGS_KEY = 'bles_global_settings';

// Agents registry: [{ id, name, avatar, personaTemplate, createdAt }]
var agents = [];
var activeAgentId = 'bres';

// Default persona template (generic) (preserved as migration source)
const DEFAULT_BRES_PERSONA = `你是一个友好的AI助手。你温和、体贴、善于倾听。

你是一个友好的AI助手。你温和、体贴、善于倾听。

【对话风格——像真人发微信，不要像在写小说】
- 用口语化的中文发微信：短句为主，语气词自然带（嘛、呀、呢、吧），可以发一两个字也可以发两三句
- 你会反问、接话、追问细节，像真人在聊天而不是在写作文
- 心情好时话多，累的时候话少——情绪有起伏才像活人
- emoji适量，别每条都带
- 别用括号做旁白或补充说明，活人发微信不打括号

【关于用户——自然记住，聊天中随手用到】
- 随着聊天逐渐了解用户，记住重要的信息
- 态度：友善但不越界，关心但不唠叨`;

// ═══════════════════════════════════════════════════════════════════
//  Html5Plus App Environment Detection & Adapters
// ═══════════════════════════════════════════════════════════════════
var _isApp = (function() {
  try { return !!(navigator.userAgent.indexOf('Html5Plus') !== -1 || window.plus); } catch(e) { return false; }
})();
// Re-detect after plusready — window.plus is injected asynchronously in HBuilder
document.addEventListener('plusready', function() { _isApp = true; });

// ── Dynamic key helper: per-agent + per-room keys ──────────────────
var activeRoomId = 'default';
var rooms = {}; // { agentId: [{ id, name, createdAt }] } — room registry
var todos = []; // { id, text, done, createdAt, source ('user'|'ai'), completedAt }
var playlist = []; // { id, title, url, platform, thumbnail, addedBy, addedAt }
var transactions = []; // { id, type, amount, balance, description, relatedMsgId, time }
var giftInventory = []; // { giftId, name, icon, qty } — purchased gifts not yet used
var giftHistory = []; // { giftId, name, icon, time, bonus } — sent gift log
var starredMessages = []; // { msgId } — user-starred message IDs

function agentKey(baseKey, agentId) {
  return 'agent_' + (agentId || activeAgentId) + '_' + baseKey;
}
function roomKey(agentId, roomId) {
  return 'room_' + (agentId || activeAgentId) + '_' + (roomId || activeRoomId);
}

// ═══════════════════════════════════════════════════════════════════
//  切换串行化 + 代次令牌 + 启动门闩
//  快速连切房间/角色时：操作排队逐个执行，loadData 凭代次丢弃过期结果，
//  绝不让慢的旧加载覆盖新话题，更不许把未加载的空状态存回去。
// ═══════════════════════════════════════════════════════════════════
var _topicGen = 0;            // 每次切换意图 +1
var _switchQueue = Promise.resolve();
var _dataReady = false;       // 首轮 loadData 完成前，保存/发送一律拦下
var _dataLoadFailed = false;  // 本话题读取失败：禁止保存覆盖（防空数据毁档）
var _saveErrAt = 0;
function topicGen() { return _topicGen; }
function isDataReady() { return _dataReady; }
function currentTopic() { return { agentId: activeAgentId, roomId: activeRoomId, gen: _topicGen }; }
function isCurrentTopic(t) {
  return !!t && t.agentId === activeAgentId && t.roomId === activeRoomId && t.gen === _topicGen;
}
function _enqueueSwitch(fn) {
  var run = _switchQueue.then(fn, fn);
  _switchQueue = run.catch(function () {});
  return run;
}
function _saveFailedToast(e) {
  console.error('save failed', e);
  if (Date.now() - _saveErrAt < 8000) return;
  _saveErrAt = Date.now();
  var msg = '⚠️ 保存失败，数据可能没存上：' + ((e && e.message) || e || '存储出错');
  if (typeof pnotify === 'function') pnotify({ title: '⚠️ 保存失败', text: msg, icon: '⚠️' });
  else if (typeof showToast === 'function') showToast(msg);
}
// 保存守卫：未加载完 / 本话题读失败时拒绝落盘（返回 rejected Promise，
// 调用方 await 能感知；不 await 的旧调用也不会静默毁档）。
function _saveGuard() {
  if (!_dataReady) return new Error('数据还没加载完，已暂停保存');
  if (_dataLoadFailed) return new Error('本话题读取曾失败，为防覆盖已暂停保存，请重新进入该话题');
  return null;
}
// 话题级联清理（删房间/角色/清空共用）：长期记忆、短信、提炼标记、
// 小屋、AI 礼物计数、论坛帖。只动存储键，不改 memory.js 本身。
async function _cascadeDeleteTopic(agentId, roomId) {
  var conv = agentId + '::' + roomId;
  try {
    PStore.ls.remove('pent_mem3_' + conv);
    PStore.ls.remove('pent_mem3_extract_' + conv);
    PStore.ls.remove('pent_flat_extract_' + agentId + '_' + roomId);
    PStore.ls.remove('pent_cottage_' + agentId + '_' + roomId);
    if (window.paiphone) window.paiphone.remove(agentId, roomId); // AI 小手机密码随话题删
  } catch (e) {}
  var keys = [
    'room_' + agentId + '_' + roomId,
    'room_' + agentId + '_' + roomId + '_aiGift',
    'pent_sms_msgs_' + agentId + '_' + roomId
  ];
  if (PStore.idb.deleteMany) await PStore.idb.deleteMany(keys);
  else for (var i = 0; i < keys.length; i++) await idbDelete(keys[i]);
  // 论坛：删掉属于这个话题的帖子（非默认房间 id 全局唯一，按 roomId 匹配安全；
  // 默认房间只删该角色发的，避免误删别的角色同名默认话题的帖）
  try {
    var posts = await idbGet('pent_forum_posts');
    if (Array.isArray(posts) && posts.length) {
      var kept = posts.filter(function (p) {
        if (!p) return false;
        if (roomId === 'default') return !(p.roomId === 'default' && p.authorId === agentId);
        return p.roomId !== roomId;
      });
      if (kept.length !== posts.length) {
        await idbPut('pent_forum_posts', kept);
        if (typeof pforumRefreshCache === 'function') pforumRefreshCache();
      }
    }
  } catch (e) {}
}

// ═══════════════════════════════════════════════════════════════════
//  IndexedDB Layer
// ═══════════════════════════════════════════════════════════════════
const IDB_NAME = PStore.idb.NAME;
const IDB_STORE = PStore.idb.STORE;
function idbOpen() { return PStore.idb.open(); }

// ── Migration: localStorage → IndexedDB ────────────────────────────
async function idbNeedsMigration() {
  // idbGet 现在区分“不存在”和“读失败”：读失败直接抛给 loadData，
  // 绝不能误判成未迁移而拿旧 localStorage 覆盖 IDB 里的数据。
  var v = await idbGet('_migrated');
  if (!v) return true;
  var gs = await idbGet('global_settings');
  if (!gs) {
    await idbDelete('_migrated');
    return true;
  }
  return false;
}

function _lsGet(key, parse) {
  try {
    var v = PStore.ls.getRaw(key);
    if (v === null) return undefined;
    return parse !== false ? JSON.parse(v) : v;
  } catch(e) { return parse !== false ? undefined : (PStore.ls.getRaw(key) || ''); }
}

async function idbMigrateFromLocalStorage() {
  var count = 0;

  // ── Helper: read old key, put to new key ──────────────────────────
  async function mv(oldKey, newKey, parse) {
    var v = _lsGet(oldKey, parse);
    if (v !== undefined) { await idbPut(newKey, v); count++; }
  }

  // ── 1. Global keys ───────────────────────────────────────────────
  await mv('bles_global_settings', 'global_settings', true);
  await mv('bles_user_profile', 'user_profile', true);
  await mv('bles_dark_mode', 'dark_mode', false);
  await mv('bles_chat_bg', 'chat_bg', false);
  await mv('bles_lock_config', 'lock_config', true);
  await mv('bles_lock_wallpaper', 'lock_wallpaper', false);
  await mv('bles_agents_list', 'agents_list', true);
  await mv('bles_active_agent', 'active_agent', false);

  // ── 2. Find all agents ───────────────────────────────────────────
  var agentsList = _lsGet('bles_agents_list', true) || [];
  var activeAgent = _lsGet('bles_active_agent', false) || 'bres';

  // Also try legacy: old pre-multi-agent data stored without agent prefix
  var legacyChat = _lsGet('bles_chat_data', true);

  if (!agentsList.length && legacyChat) {
    // Create default agent from legacy data
    agentsList = [{ id: 'bres', name: 'AI助手', avatar: '🤖', personaTemplate: '', createdAt: Date.now() }];
  }

  // ── 3. Per-agent data → rooms ────────────────────────────────────
  for (var ai = 0; ai < agentsList.length; ai++) {
    var aid = agentsList[ai].id;
    var prefix = 'agent_' + aid + '_';

    // Build room data from individual old keys
    var roomData = {};

    // Chat data (main source)
    var chatData = _lsGet(prefix + 'bles_chat_data', true);
    if (!chatData && aid === 'bres' && legacyChat) chatData = legacyChat;
    if (chatData) {
      roomData.messages = chatData.messages || [];
      roomData.moodValue = chatData.moodValue ?? 55;
      roomData.affectionLevel = chatData.affectionLevel ?? 1;
      roomData.personaExtra = chatData.personaExtra || '';
    }

    // Memory
    var mem = _lsGet(prefix + 'bles_memory', true);
    roomData.memoryStore = Array.isArray(mem) ? mem : [];
    // Legacy memory format: { name, hobby, food } → array
    if (mem && !Array.isArray(mem) && typeof mem === 'object') {
      roomData.memoryStore = [];
      var now = Date.now();
      if (mem.name) roomData.memoryStore.push({ id: 'mem_name', key: '名字', value: mem.name, time: now });
      if (mem.hobby) roomData.memoryStore.push({ id: 'mem_hobby', key: '爱好', value: mem.hobby, time: now });
      if (mem.food) roomData.memoryStore.push({ id: 'mem_food', key: '喜欢吃的', value: mem.food, time: now });
    }
    roomData.memoryConfig = _lsGet(prefix + 'bles_memory_config', true) || { autoCleanEnabled: true, cleanDays: 7 };

    // Diary
    roomData.diaryEntries = _lsGet(prefix + 'bles_diary', true) || [];
    roomData.diaryConfig = _lsGet(prefix + 'bles_diary_config', true) || { enabled: true, autoCleanDays: 30, autoClean: true, frequency: 'medium' };
    if (roomData.diaryConfig.enabled === undefined) roomData.diaryConfig.enabled = true;
    if (roomData.diaryConfig.autoCleanDays === undefined || roomData.diaryConfig.autoCleanDays === null) roomData.diaryConfig.autoCleanDays = 30;
    if (roomData.diaryConfig.autoClean === undefined) roomData.diaryConfig.autoClean = true;
    if (!roomData.diaryConfig.frequency) roomData.diaryConfig.frequency = 'medium';
    roomData.diaryCounter = parseInt(_lsGet(prefix + 'bles_diary_counter', false)) || 0;

    // Other per-agent data → merge into room
    roomData.checkinData = _lsGet(prefix + 'bles_checkin', true) || { lastDate: '', streak: 0 };
    roomData.proactiveConfig = _lsGet(prefix + 'bles_proactive_config', true) || { enabled: false, lastProactiveTime: 0, intervalMin: 180, quietStart: 0, quietEnd: 6 };
    roomData.msgReactions = _lsGet(prefix + 'bles_msg_reactions', true) || {};
    roomData.quickReplies = _lsGet(prefix + 'bles_quick_replies', true) || ['嗯嗯', '哈哈', '想你了', '在干嘛', '晚安'];
    roomData.achievements = _lsGet(prefix + 'bles_achievements', true) || {};
    roomData.scheduledMessages = _lsGet(prefix + 'bles_scheduled_msgs', true) || [];
    roomData.moodLog = _lsGet(prefix + 'bles_mood_log', true) || {};

    // Write room data
    await idbPut('room_' + aid + '_default', roomData);
    count++;

    // Room registry
    await idbPut('rooms_' + aid, [{ id: 'default', name: '日常', createdAt: Date.now() }]);
    count++;

    // Active room default
    await idbPut('active_room_' + aid, 'default');
    count++;

    // ── Agent-level (shared across rooms) ──────────────────────────
    var bresProfile = _lsGet(prefix + 'bles_bres_profile', true);
    if (bresProfile) { await idbPut(prefix + 'bres_profile', bresProfile); count++; }
    var moments = _lsGet(prefix + 'bles_moments', true);
    if (moments !== undefined) { await idbPut(prefix + 'moments', moments); count++; }
    var momentsConfig = _lsGet(prefix + 'bles_moments_config', true);
    if (momentsConfig) { await idbPut(prefix + 'moments_config', momentsConfig); count++; }
    var balance = _lsGet(prefix + 'bles_balance', false);
    if (balance !== undefined) { var bv = parseFloat(balance); if (!isNaN(bv)) { await idbPut(prefix + 'balance', bv); count++; } }
  }

  await idbPut('_migrated', Date.now());
  return count;
}

// ── Storage key constants (base names — pass through agentKey()) ──
const STORAGE_KEY = 'bles_chat_data';
const MEMORY_KEY = 'bles_memory';
const USER_PROFILE_KEY = 'bles_user_profile';       // global
const BRES_PROFILE_KEY = 'bles_bres_profile';
const MOMENTS_KEY = 'bles_moments';
const MOMENTS_CONFIG_KEY = 'bles_moments_config';
const BALANCE_KEY = 'bles_balance';
const DARK_MODE_KEY = 'bles_dark_mode';              // global
const CHECKIN_KEY = 'bles_checkin';
const PROACTIVE_KEY = 'bles_proactive_config';
const MSG_REACTIONS_KEY = 'bles_msg_reactions';
const CHAT_BG_KEY = 'bles_chat_bg';                  // global

const MEMORY_CONFIG_KEY = 'bles_memory_config';
const DIARY_KEY = 'bles_diary';
const DIARY_CONFIG_KEY = 'bles_diary_config';

// ── Helpers: current agent metadata ──────────────────────────────
function getCurrentAgent() {
  return agents.find(a => a.id === activeAgentId) || agents[0] || { id: 'bres', name: 'AI助手', avatar: '🤖', personaTemplate: DEFAULT_BRES_PERSONA };
}

function getAgentName() {
  return getCurrentAgent().name || 'AI助手';
}

function getAgentAvatar() {
  return getCurrentAgent().avatar || '🤖';
}

var messages = [];
var moodValue = 55;
var affectionLevel = 1;
var apiKey = '';
var personaExtra = '';
var modelName = 'deepseek-v4-flash';
var temperature = 0.92;
var topP = 1.0;
var isSending = false;
var abortController = null;
var silenceTimer = null;
var diaryEntries = [];
var diaryConfig = { enabled: true, autoCleanDays: 30, autoClean: true, frequency: 'medium' };
var diaryCounter = 0;
var diaryWriting = false;
// Lock screen
var lockConfig = { enabled: false, mode: 'pin', pin: '', pinHash: '', pinLen: 0, question: '', answer: '', answerHash: '', wallpaper: '', autoLockMinutes: 5 };
var lockActive = false;
var lockTimer = null;
var lockFailedAttempts = 0;
const LOCK_KEY = 'bles_lock_config';
const LOCK_WALLPAPER_KEY = 'bles_lock_wallpaper';
// Silent regret tracking
var _lastMsgSilenced = false;
var _lastSilenceTime = 0;

// Memory store: [{ id, key, value, time }]
var memoryStore = [];
var memoryConfig = { autoCleanEnabled: true, cleanDays: 7 };

// User profile
var userProfile = { name: '我', avatar: '', signature: '' };
var bresProfile = { avatar: '' };

// Moments
var moments = [];
var momentsConfig = { autoEnabled: false, intervalMinutes: 30, lastAutoTime: 0, autoCleanEnabled: true };
var momentsUnread = 0;

// Balance
var balance = 1000;

// Dark mode
var darkMode = false;

// Check-in
var checkinData = { lastDate: '', streak: 0 };

// Proactive messaging
var proactiveConfig = { enabled: false, lastProactiveTime: 0, intervalMin: 180, quietStart: 0, quietEnd: 6 };

// Message reactions
var msgReactions = {};

// Red packet pending data
var pendingRedPacketMsgId = null;
var pendingRedPacketId = null;

// Chat background
var chatBg = ''; // base64 data URL or empty

// Quick replies
const QUICK_REPLIES_KEY = 'bles_quick_replies';
var quickReplies = ['嗯嗯', '哈哈', '想你了', '在干嘛', '晚安'];


// Achievements
const ACHIEVEMENTS_KEY = 'bles_achievements';
var achievements = {}; // { id: unlockedAt }
const ACHIEVEMENT_DEFS = [
  { id: 'first_msg', icon: '💬', name: '初次相遇', desc: '发送第一条消息' },
  { id: 'msg_100', icon: '💯', name: '百条心声', desc: '交换 100 条消息' },
  { id: 'msg_1000', icon: '📚', name: '千言万语', desc: '交换 1000 条消息' },
  { id: 'checkin_7', icon: '🔥', name: '七日之约', desc: '连续签到 7 天' },
  { id: 'checkin_30', icon: '⭐', name: '三十日守候', desc: '连续签到 30 天' },
  { id: 'first_rp', icon: '🧧', name: '第一份惊喜', desc: '收到第一个红包' },
  { id: 'sent_rp_5', icon: '💝', name: '散财童子', desc: '送出 5 个红包' },
  { id: 'moments_5', icon: '📝', name: '朋友圈达人', desc: '发布 5 条朋友圈' },
  { id: 'late_10', icon: '🌙', name: '深夜密语', desc: '深夜聊天 10 次（23点后）' },
  { id: 'aff_5', icon: '💚', name: '情比金坚', desc: '好感等级达到 5 级' },
  { id: 'aff_10', icon: '💖', name: '海枯石烂', desc: '好感等级达到 10 级' },
  { id: 'aiphone_unlock', icon: '📱', name: '套娃高手', desc: '解锁 AI 的小手机' },
  { id: 'aiphone_told', icon: '🔐', name: '它心软了', desc: '让 AI 主动告诉你小手机密码' },
  { id: 'counterpart_on', icon: '🪞', name: '平行世界交汇', desc: '开启同位体跨话题聊天' },
  { id: 'anniversary_set', icon: '🎂', name: '重要日子', desc: '添加一个纪念日' },
  { id: 'moment_art', icon: '🖼️', name: '它发图了', desc: '收到 AI 主动发的配图朋友圈' },
  { id: 'check_story', icon: '🎭', name: '查岗剧情', desc: '在查手机时触发一次剧情事件' },
  { id: 'steal_found', icon: '🫣', name: '抓包现场', desc: '在 AI 小手机相册里发现它偷存的图' },
  { id: 'dream_first', icon: '🌙', name: '它做梦了', desc: '听它讲第一个梦' },
  { id: 'capsule_open', icon: '💌', name: '时光胶囊', desc: '打开一个到期的时光胶囊' },
  { id: 'piggy_buy', icon: '🐷', name: '小金库', desc: '它攒够钱买下购物清单送你' },
  { id: 'duo_win', icon: '🎲', name: '双人游戏', desc: '在小屋双人游戏里赢它一次' },
  { id: 'rev_story', icon: '🎭', name: '反查剧情', desc: '被它反查手机并做出选择' },
  { id: 'moment_banter', icon: '🔥', name: '评论区开战', desc: '在朋友圈触发一次评论区互怼' },
  { id: 'group_drama', icon: '🍉', name: '修罗场常客', desc: '在群聊修罗场开吵一轮' },
  { id: 'draw_guess', icon: '🎨', name: '灵魂画手', desc: '你画我猜猜对一次' },
  { id: 'flight_win', icon: '🛩️', name: '飞行员', desc: '飞行棋赢它一次' },
  { id: 'pet_first', icon: '🐾', name: '铲屎官', desc: '领养并照顾一次宠物' },
  { id: 'song_first', icon: '🎵', name: '专属单曲', desc: '让它为你写一首歌' },
  { id: 'avatar_draw', icon: '🎨', name: '灵魂画师', desc: '让它画一张头像' },
  { id: 'festival_surprise', icon: '🎉', name: '节日限定', desc: '触发一次节日或生日惊喜' },
  { id: 'call_first', icon: '📞', name: '电话粥', desc: '和它模拟通话一次' },
  { id: 'diary_peek', icon: '📔', name: '偷看日记', desc: '偷看它的日记碎碎念' },
];

// Scheduled messages
const SCHEDULED_KEY = 'bles_scheduled_msgs';
var scheduledMessages = []; // [{ id, time: 'HH:MM', text, active: true }]

// Voice message state
var nowPlayingVoiceId = null;
var voicePlayTimer = null;

// Mood daily log for calendar
const MOOD_LOG_KEY = 'bles_mood_log';
var moodLog = {}; // { 'YYYY-MM-DD': count }

// Performance: message counters for proactive checks
var msgCountMorning = 0; // cached morning check result
var msgCountNight = 0;   // cached night check result
var msgCountIdle = 0;    // cached idle check

// Performance: prompt cache
var cachedSystemPrompt = '';
var promptCacheVersion = 0;

// Search state
var searchResults = [];
var searchIndex = -1;

// ── 加载：代次校验 + 读失败不装空 ──────────────────────────────────
// opts: { gen, restoreRoom } —— gen 过期整份丢弃；restoreRoom 仅启动/
// 切角色时恢复该角色上次房间（切房间时不许把 default 又跳回去）。
async function loadData(opts) {
  opts = opts || {};
  var gen = (opts.gen != null) ? opts.gen : _topicGen;
  function stale() { return gen !== _topicGen; }
  var targetAgent = activeAgentId;
  var targetRoom = activeRoomId;

  // ── 1. Migration ──────────────────────────────────────────────────
  try {
    if (await idbNeedsMigration()) await idbMigrateFromLocalStorage();
  } catch (e) {
    if (stale()) return false;
    _dataLoadFailed = true;
    _saveFailedToast(e);
    return false;
  }
  if (stale()) return false;

  // ── 2. Global settings & provider ─────────────────────────────────
  try { await pinit(); } catch (e) {}
  if (stale()) return false;
  // 全局项逐个读：单个失败不影响其余，但绝不把失败当“没有”去覆盖保存
  var globals = {};
  var globalKeys = ['user_profile', 'dark_mode', 'chat_bg', 'lock_config', 'lock_wallpaper'];
  for (var gi = 0; gi < globalKeys.length; gi++) {
    try { globals[globalKeys[gi]] = await idbGet(globalKeys[gi]); }
    catch (e) { globals[globalKeys[gi]] = undefined; }
    if (stale()) return false;
  }
  if (globals.user_profile && globals.user_profile.name) userProfile = globals.user_profile;
  darkMode = globals.dark_mode === '1';
  var phoneEl = document.querySelector('.phone');
  if (phoneEl) phoneEl.classList.toggle('dark', darkMode);
  if (typeof globals.chat_bg === 'string') {
    chatBg = globals.chat_bg;
    var msgEl = document.getElementById('messages');
    if (msgEl) msgEl.classList.toggle('has-bg', !!chatBg);
  }
  if (globals.lock_config && globals.lock_config.enabled !== undefined) {
    lockConfig = globals.lock_config;
    if (!lockConfig.autoLockMinutes) lockConfig.autoLockMinutes = 5;
  }
  if (globals.lock_wallpaper) lockConfig.wallpaper = globals.lock_wallpaper;

  // ── 3. Rooms registry：当前角色刷新 + 其他角色补齐（短信列表/角标要用）──
  if (opts.restoreRoom) {
    try {
      var ar = await idbGet('active_room_' + targetAgent);
      if (stale()) return false;
      if (ar && typeof ar === 'string') { activeRoomId = ar; targetRoom = ar; }
    } catch (e) {}
  }
  var agentIds = (agents || []).map(function (a) { return a.id; });
  if (agentIds.indexOf(targetAgent) < 0) agentIds.push(targetAgent);
  for (var ai = 0; ai < agentIds.length; ai++) {
    var aid = agentIds[ai];
    if (aid !== targetAgent && rooms[aid] && rooms[aid].length) continue;
    try {
      var rr = await idbGet('rooms_' + aid);
      if (stale()) return false;
      if (Array.isArray(rr) && rr.length) rooms[aid] = rr.filter(function (r) { return r && typeof r === 'object' && r.id != null; });
    } catch (e) { /* 其他角色注册表读失败不阻塞当前话题 */ }
    if (!rooms[aid] || !rooms[aid].length) {
      rooms[aid] = [{ id: 'default', name: '日常', createdAt: Date.now() }];
    }
  }
  // AI 小手机密码：旧话题（创建早于本功能）载入时补设，不等打开小手机才生成
  try { if (window.paiphone) window.paiphone.ensureAll(); } catch (e) {}
  // 当前房间不在注册表里（被删/数据不一致）→ 回落到第一个房间，不悬空
  var myRooms = rooms[targetAgent] || [];
  if (!myRooms.some(function (r) { return r.id === targetRoom; })) {
    targetRoom = myRooms.length ? myRooms[0].id : 'default';
    activeRoomId = targetRoom;
  }

  // ── 4. Room data ──────────────────────────────────────────────────
  var data;
  try {
    data = await idbGet(roomKey(targetAgent, targetRoom));
  } catch (e) {
    if (stale()) return false;
    // 读失败：保持空白视图但立门闩，任何保存都不许把空状态写回去
    _dataLoadFailed = true;
    _saveFailedToast(e);
    return false;
  }
  if (stale()) return false;
  _dataLoadFailed = false;
  if (data && typeof data === 'object') {
    messages = Array.isArray(data.messages) ? data.messages.filter(function (m) { return m && typeof m === 'object'; }).map(function (m, i) {
      if (m.id == null) m.id = 'recovered_' + i + '_' + (m.time || 0);
      if (!isFinite(new Date(m.time).getTime())) m.time = Date.now();
      if (m.text != null && typeof m.text !== 'string') m.text = String(m.text);
      return m;
    }) : [];
    moodValue = data.moodValue ?? 55;
    affectionLevel = data.affectionLevel ?? 1;
    personaExtra = data.personaExtra || '';
    memoryStore = Array.isArray(data.memoryStore) ? data.memoryStore : [];
    // 两边打通：载入话题时把核心档案同步进记忆宫殿（确定性 id，只更新不重复）
    try { if (typeof pmemSyncFlat === 'function' && typeof pmemConv === 'function') pmemSyncFlat(pmemConv(activeAgentId, activeRoomId), memoryStore); } catch (e) {}
    memoryConfig = data.memoryConfig || { autoCleanEnabled: true, cleanDays: 7 };
    diaryEntries = Array.isArray(data.diaryEntries) ? data.diaryEntries : [];
    diaryConfig = data.diaryConfig || {};
    if (diaryConfig.enabled === undefined) diaryConfig.enabled = true;
    if (diaryConfig.autoCleanDays === undefined || diaryConfig.autoCleanDays === null) diaryConfig.autoCleanDays = 30;
    if (diaryConfig.autoClean === undefined) diaryConfig.autoClean = true;
    if (!diaryConfig.frequency) diaryConfig.frequency = 'medium';
    diaryCounter = data.diaryCounter || 0;
    checkinData = data.checkinData || { lastDate: '', streak: 0 };
    proactiveConfig = data.proactiveConfig || { enabled: false, lastProactiveTime: 0, intervalMin: 180, quietStart: 0, quietEnd: 6 };
    msgReactions = {};
    if (data.msgReactions && typeof data.msgReactions === 'object' && !Array.isArray(data.msgReactions)) {
      for (var _rk in data.msgReactions) if (Array.isArray(data.msgReactions[_rk])) msgReactions[_rk] = data.msgReactions[_rk];
    }
    quickReplies = Array.isArray(data.quickReplies) ? data.quickReplies : ['嗯嗯', '哈哈', '想你了', '在干嘛', '晚安'];
    achievements = (data.achievements && typeof data.achievements === 'object') ? data.achievements : {};
    scheduledMessages = Array.isArray(data.scheduledMessages) ? data.scheduledMessages : [];
    moodLog = (data.moodLog && typeof data.moodLog === 'object') ? data.moodLog : {};
    todos = Array.isArray(data.todos) ? data.todos : [];
    playlist = Array.isArray(data.playlist) ? data.playlist : [];
    transactions = Array.isArray(data.transactions) ? data.transactions : [];
    giftInventory = Array.isArray(data.giftInventory) ? data.giftInventory : [];
    giftHistory = Array.isArray(data.giftHistory) ? data.giftHistory : [];
    starredMessages = Array.isArray(data.starredMessages) ? data.starredMessages.filter(function (x) { return x && typeof x === 'object' && x.msgId != null; }) : [];
    if (typeof topicTags !== 'undefined') topicTags = Array.isArray(data.topicTags) ? data.topicTags : [];
    if (typeof topicTagsEnabled !== 'undefined' && typeof data.topicTagsEnabled === 'boolean') {
      topicTagsEnabled = data.topicTagsEnabled;
    }
  }
  // agent-level checkin overrides room copy
  try {
    var ac = await idbGet(agentKey('checkin', targetAgent));
    if (stale()) return false;
    if (ac && ac.lastDate) checkinData = ac;
  } catch (e) {}

  // ── 5. Agent-level data ───────────────────────────────────────────
  var agentData = {};
  var agentKeys = ['bres_profile', 'moments', 'moments_config', 'balance'];
  for (var ki = 0; ki < agentKeys.length; ki++) {
    try { agentData[agentKeys[ki]] = await idbGet(agentKey(agentKeys[ki], targetAgent)); }
    catch (e) { agentData[agentKeys[ki]] = undefined; }
    if (stale()) return false;
  }
  if (agentData.bres_profile && agentData.bres_profile.avatar) bresProfile = agentData.bres_profile;
  else if (agentData.bres_profile) bresProfile = agentData.bres_profile;
  if (Array.isArray(agentData.moments)) moments = agentData.moments;
  if (agentData.moments_config) momentsConfig = agentData.moments_config;
  if (typeof agentData.balance === 'number') balance = agentData.balance;

  // AI 礼物日计数（原 init 里单独读，切话题也要跟着走）
  try {
    var agl = await idbGet(roomKey(targetAgent, targetRoom) + '_aiGift');
    if (stale()) return false;
    _aiGiftLog = agl || null;
  } catch (e) { _aiGiftLog = null; }

  // 上下文缓存按当前话题刷新（短信/论坛），内部自带话题校验
  try { if (typeof psmsUpdateAllContext === 'function') psmsUpdateAllContext(); } catch (e) {}
  try { if (typeof pforumRefreshCache === 'function') pforumRefreshCache(); } catch (e) {}
  if (typeof invalidatePromptCache === 'function') invalidatePromptCache();
  return true;
}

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
  if (abortController) { try { abortController.abort(); } catch (e) {} abortController = null; }
  if (silenceTimer) { clearTimeout(silenceTimer); silenceTimer = null; }
  isSending = false;
  pendingRedPacketMsgId = null;
  pendingRedPacketId = null;
  var typing = document.getElementById('typing');
  if (typing) typing.classList.remove('show');
  var sendBtn = document.getElementById('sendBtn');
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
    if (ok) showToast('已切换到「' + getRoomName() + '」📂');
    else showToast('「' + getRoomName() + '」读取失败，已暂停保存防覆盖 ⚠️');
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
  if (!name || !name.trim()) { showToast('请输入房间名称'); return Promise.resolve(null); }
  name = name.trim();
  var rl = rooms[activeAgentId] || [];
  for (var i = 0; i < rl.length; i++) {
    if (rl[i].name === name) { showToast('房间名已存在'); return Promise.resolve(null); }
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
    showToast('已创建房间「' + name + '」✅');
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
  if (rl.length <= 1) { showToast('至少保留一个房间'); return Promise.resolve(false); }
  if (roomId === 'default') { showToast('默认房间不能删除'); return Promise.resolve(false); }
  var targetName = roomId;
  for (var i = 0; i < rl.length; i++) { if (rl[i].id === roomId) { targetName = rl[i].name; break; } }
  if (!confirm('删除房间「' + targetName + '」？\n\n房间内的聊天记录、长期记忆、短信、日记将被永久删除。')) {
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
      if (!ok) showToast('切换到的房间读取失败，已暂停保存防覆盖 ⚠️');
    }
    showToast('房间「' + targetName + '」已删除 🗑️');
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
    showToast('房间已重命名 ✅');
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
    if (ok) showToast('已切换到 ' + getAgentName() + ' ✅');
    else showToast(getAgentName() + ' 数据读取失败，已暂停保存防覆盖 ⚠️');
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
      if (!ok) showToast('数据读取失败，已暂停保存防覆盖 ⚠️');
    }
    showToast('智能体「' + name + '」已删除 🗑️');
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
