// ===== js/core/init.js — Toast/输入/状态栏时钟/初始化 =====
// 阶段1拆分: 原 index.html 内联脚本第 7003-7175 行, 顺序与全局作用域不变。
// ====================================================================
//  Toast
// ====================================================================
var toastTimer = null;
function showToast(msg) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
}
// 带「撤销」的提示：误删朋友圈/日记/消息后 5 秒内可恢复
function pUndoToast(msg, undoFn) {
  const t = document.getElementById('toast');
  if (!t) { showToast(msg); return; }
  t.textContent = '';
  t.appendChild(document.createTextNode(msg + ' '));
  var btn = document.createElement('button');
  btn.textContent = PI18n.t("926a50b98ece26");
  btn.style.cssText = 'border:none;background:none;color:#ffd76a;font-weight:700;cursor:pointer;font-size:14px;padding:2px 4px;';
  btn.onclick = function () {
    clearTimeout(toastTimer);
    t.classList.remove('show');
    try { undoFn(); } catch (e) {}
  };
  t.appendChild(btn);
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 5000);
}
window.pUndoToast = pUndoToast;



// ====================================================================
//  Input handling
// ====================================================================
// 多行输入框：自适应高度（长小作文长到上限后框内滚动，不遮消息区），
// 回车只换行，发送走输入框外面的发送键（Ctrl/Cmd+回车也可发送）。
var MSG_INPUT_MAX_H = 140;
function pmsgAutoResize() {
  var inp = document.getElementById('msgInput');
  if (!inp) return;
  inp.style.height = 'auto';
  var cap = Math.min(MSG_INPUT_MAX_H, Math.round((window.innerHeight || 700) * 0.32));
  var h = Math.min(inp.scrollHeight || 42, cap);
  inp.style.height = Math.max(42, h) + 'px';
  inp.style.overflowY = (inp.scrollHeight > cap) ? 'auto' : 'hidden';
  inp.classList.toggle('multiline', h > 48);
  var btn = document.getElementById('sendBtn');
  if (btn && !btn.classList.contains('stop')) {
    btn.classList.toggle('active', inp.value.trim().length > 0);
  }
}
window.pmsgAutoResize = pmsgAutoResize;
document.getElementById('msgInput').addEventListener('input', pmsgAutoResize);
document.getElementById('msgInput').addEventListener('keydown', function(e) {
  // 输入法回车 = 换行（不拦截）；只有 Ctrl/Cmd+回车才发送
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendMsg(); }
});
// 长按空输入框 → 切到微信式「按住说话」语音框（有文字时不抢，长按留给选字）
(function () {
  var inp = document.getElementById('msgInput');
  var timer = null, sx = 0, sy = 0;
  function cancel() { if (timer) { clearTimeout(timer); timer = null; } }
  inp.addEventListener('pointerdown', function (e) {
    if (inp.value.trim()) return;
    sx = e.clientX; sy = e.clientY; cancel();
    timer = setTimeout(function () {
      timer = null;
      if (inp.value.trim()) return;
      try { if (navigator.vibrate) navigator.vibrate(20); } catch (err) {}
      inp.blur();
      if (typeof enterVoiceMode === 'function') enterVoiceMode();
    }, 600);
  });
  inp.addEventListener('pointermove', function (e) {
    if (timer && (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10)) cancel();
  });
  ['pointerup', 'pointercancel', 'blur'].forEach(function (ev) {
    inp.addEventListener(ev, cancel);
  });
  inp.addEventListener('contextmenu', function (e) {
    if (!inp.value.trim()) e.preventDefault();
  });
})();
pmsgAutoResize();

// Close emoji panel, plus menu, and reaction bar when tapping outside
document.addEventListener('click', (e) => {
  const panel = document.getElementById('emojiPanel');
  if (panel.classList.contains('show') && !e.target.closest('.chat-input-area') && !e.target.closest('.emoji-panel')) {
    panel.classList.remove('show');
  }
  const menu = document.getElementById('plusMenu');
  if (menu.classList.contains('show') && !e.target.closest('.plus-menu') && !e.target.closest('.plus-btn')) {
    menu.classList.remove('show');
  }
  const rBar = document.getElementById('reactionBar');
  if (rBar.classList.contains('show') && !e.target.closest('.reaction-bar') && !e.target.closest('.bubble')) {
    hideReactionBar();
  }
});

// Close overlays when tapping background
document.getElementById('settingsOverlay').addEventListener('click', () => toggleSettings());
document.getElementById('momentsEditor').addEventListener('click', () => hideMomentsEditor());
document.getElementById('profileEditor').addEventListener('click', () => hideProfileEditor());
document.getElementById('rpEditor').addEventListener('click', () => hideRedPacketEditor());
document.getElementById('scheduledEditor').addEventListener('click', () => hideScheduledMsgEditor());
document.getElementById('agentListOverlay').addEventListener('click', () => hideAgentList());
document.getElementById('agentEditorOverlay').addEventListener('click', () => hideAgentEditor());



// Version stamp — check console to verify latest code
// Phone — single-file AI chat app

// ====================================================================
//  Status bar clock
// ====================================================================
function updateClock() {
  const now = new Date();
  document.getElementById('statusTime').textContent =
    String(now.getHours()).padStart(2,'0') + ':' + String(now.getMinutes()).padStart(2,'0');
}
// Status bar clock — now driven by heartbeat
updateClock();



// ====================================================================
//  Init
// ====================================================================
// 1. Load agents list (or create default)
try {
  var savedAgents = JSON.parse(PStore.ls.getRaw(AGENTS_LIST_KEY) || 'null');
  if (Array.isArray(savedAgents) && savedAgents.length > 0) {
    agents = savedAgents;
  } else {
    // First run: create default agent
    agents = [{
      id: 'bres',
      name: 'AI助手',
      avatar: '🤖',
      personaTemplate: DEFAULT_BRES_PERSONA,
      createdAt: Date.now()
    }];
  }
} catch(e) { agents = []; }

// 1.5 Auto-update persona template if still on old version
for (var ai = 0; ai < agents.length; ai++) {
  if (agents[ai].id === 'bres' && agents[ai].personaTemplate && agents[ai].personaTemplate.indexOf('你的人设背景：') !== -1) {
    agents[ai].personaTemplate = DEFAULT_BRES_PERSONA;
    try { PStore.ls.setRaw(AGENTS_LIST_KEY, JSON.stringify(agents)); } catch(e) { /* ignore */ }
    break;
  }
}

// 2. Load active agent id (or default)
activeAgentId = PStore.ls.getRaw(ACTIVE_AGENT_KEY) || 'bres';
// Validate it exists in agents list
if (!agents.find(function(a) { return a.id === activeAgentId; })) {
  activeAgentId = agents.length > 0 ? agents[0].id : 'bres';
}

// 3. Migration: if old bles_chat_data exists but no per-agent data yet, copy it
try {
  var oldData = PStore.ls.getRaw('bles_chat_data');
  if (oldData && !PStore.ls.getRaw(agentKey(STORAGE_KEY))) {
    // Copy old chat data to default agent
    PStore.ls.setRaw(agentKey(STORAGE_KEY), oldData);
    // Migrate other old keys too
    var oldKeys = [
      'bles_memory', 'bles_moments', 'bles_moments_config', 'bles_balance',
      'bles_checkin', 'bles_proactive_config', 'bles_msg_reactions',
      'bles_memory_config', 'bles_quick_replies', 'bles_achievements',
      'bles_scheduled_msgs', 'bles_mood_log', 'bles_bres_profile'
    ];
    for (var k = 0; k < oldKeys.length; k++) {
      var oldVal = PStore.ls.getRaw(oldKeys[k]);
      if (oldVal !== null) {
        PStore.ls.setRaw('agent_bres_' + oldKeys[k], oldVal);
      }
    }
    // Save the agents list
    PStore.ls.setRaw(AGENTS_LIST_KEY, JSON.stringify(agents));
    PStore.ls.setRaw(ACTIVE_AGENT_KEY, activeAgentId);
  }
} catch(e) { /* ignore migration errors */ }

// 4. Load data for active agent (async — IDB)
(async function() {
  // ready 门闩：首轮加载完成前 saveData/sendMsg 被拦，防空状态覆盖真数据
  var _loadOk = false;
  try { _loadOk = await loadData({ restoreRoom: true }); } catch (e) { _loadOk = false; }
  _dataReady = true;
  window.__pentBooted = true; // 救急看门狗:主界面已启动,不弹救急入口
  if (!_loadOk) showToast(PI18n.t("1ec8d1a5448906"));
  if (typeof phealChatPage === 'function') phealChatPage();
  updateChatHeader();
  initEmojiPanel();
  updateMoodUI();
  updateCharacterStatus();
  renderMessages();
  renderQuickReplies();
  startHeartbeat();
  applyChatBg();
  renderMoodCalendar();
  renderAchievementSummary();
  checkAchievements();

  // Focus input
  setTimeout(function() { document.getElementById('msgInput').focus(); }, 300);

  // Lock screen init — desktop lock (_pls) is primary; Phone lock kept for standalone use
  if (lockConfig.enabled) {
    // Phone lock screen (shown when Phone app opens)
    initLockTap();
  }

  // Activity monitoring: reset lock timer on user interaction
  ['click', 'touchstart', 'keydown', 'scroll'].forEach(function(evt) {
    document.addEventListener(evt, function() {
      if (lockConfig.enabled && !lockActive) { resetLockTimer(); }
    }, { passive: true });
  });

  // Visibility change: lock handled in desktop code below

  // Show API key reminder
  if (!apiKey) {
    setTimeout(function() {
      showToast(PI18n.t("be4d7039e3a339"));
    }, 800);
  }
})();


// 聊天页自愈看门狗：切后台回来/页面恢复时，若聊天 App 正显示但
// 页面状态损坏（零个/多个 active、残留透明度），立即修复，不等用户重进。
(function () {
  function _healIfPhoneShown() {
    try {
      var app = document.getElementById('app');
      if (!app || !app.classList.contains('pent-show')) return;
      if (typeof phealChatPage === 'function') phealChatPage();
      // 回前台时若本就跟随最新但滚动被浏览器归零，复钉底部；翻历史中不打扰
      var page = document.getElementById('pageChat');
      var box = document.getElementById('messages');
      if (page && page.classList.contains('active') && box && box.clientHeight &&
          typeof pmsgWindowState === 'function' && pmsgWindowState().follow &&
          typeof _winPinBottom === 'function') _winPinBottom(box);
    } catch (e) {}
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) _healIfPhoneShown(); });
  window.addEventListener('pageshow', _healIfPhoneShown);
  window.addEventListener('focus', _healIfPhoneShown);
})();
