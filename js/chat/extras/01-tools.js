// ===== js/chat/extras.js — 加号菜单/红包/背景/搜索/语音/定时/导出图 =====
// 阶段1拆分: 原 index.html 内联脚本第 5149-5686 行, 顺序与全局作用域不变。
// ====================================================================
//  Plus Menu & Red Packet
// ====================================================================
function togglePlusMenu() {
  document.getElementById('emojiPanel').classList.remove('show');
  document.getElementById('plusMenu').classList.toggle('show');
}

function hidePlusMenu() {
  document.getElementById('plusMenu').classList.remove('show');
}

function showRedPacketEditor() {
  hidePlusMenu();
  document.getElementById('rpAmount').value = '';
  document.getElementById('rpBlessing').value = '恭喜发财，大吉大利';
  document.getElementById('rpEditor').classList.add('show');
  setTimeout(() => document.getElementById('rpAmount').focus(), 200);
}

function hideRedPacketEditor() {
  document.getElementById('rpEditor').classList.remove('show');
}

var _sendingRedPacket = false;
function sendRedPacket() {
  if (_sendingRedPacket) return;
  const amountStr = document.getElementById('rpAmount').value.trim();
  const amount = Math.round(parseFloat(amountStr) * 100) / 100; // 保留到分，防浮点余额漂移
  if (!isFinite(amount) || amount < 0.01 || amount > 99999) {
    showToast(PI18n.t("1d4e32cdc13a7b"));
    return;
  }
  if (amount > balance) {
    showToast(PI18n.t("b2d415bd44457f"));
    return;
  }
  _sendingRedPacket = true;
  setTimeout(function () { _sendingRedPacket = false; }, 800);
  const blessing = (document.getElementById('rpBlessing').value.trim() || '恭喜发财，大吉大利').slice(0, 30);

  // Deduct balance
  balance = Math.round((balance - amount) * 100) / 100;
  addTransaction('redpacket_out', -amount, '发红包：' + blessing, null);
  const rpId = 'rp_' + Date.now() + '_' + Math.random().toString(36).slice(2,6);
  const msgId = 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2,6);

  // Create red packet message
  const msg = {
    id: msgId,
    role: 'user',
    type: 'red_packet',
    redPacketData: {
      id: rpId,
      amount: amount,
      blessing: blessing,
      opened: false,
      from: 'user',
      to: 'bres',
    },
    time: Date.now(),
  };
  messages.push(msg);
  saveData();
  renderMessages(true);
  hideRedPacketEditor();
  showToast(PI18n.t("82cf6d1e6df33b"));
}

function renderRedPacketBubble(msg, row) {
  const rp = msg.redPacketData;
  if (!rp) return;
  const bubble = row.querySelector('.bubble');
  bubble.classList.add('rp-bubble');
  const fromBres = msg.role === 'ai';
  const status = rp.opened ? '已领取' : (fromBres ? '查看红包' : '等待领取');
  const openedStyle = rp.opened ? 'style="opacity:.6;"' : '';

  var agentName = getAgentName();
  bubble.innerHTML = `
    <div class="rp-icon">🧧</div>
    <div class="rp-info" ${openedStyle}>
      <div class="rp-blessing">${escHtml(rp.blessing)}</div>
      <div class="rp-label">${fromBres ? chatEsc(agentName) + '给你的红包' : '你给' + chatEsc(agentName) + '的红包'}</div>
      <div class="rp-status">${rp.opened ? '✅ 已领取 · ¥' + chatEsc(rp.amount) : (fromBres ? '👆 点击拆开' : '等待对方领取')}</div>
    </div>`;

  // Click to open (only bres → user, not opened yet)
  if (fromBres && !rp.opened) {
    bubble.style.cursor = 'pointer';
    bubble.onclick = function(e) {
      e.stopPropagation();
      pendingRedPacketMsgId = msg.id;
      pendingRedPacketId = rp.id;
      document.getElementById('rpoAmount').textContent = '¥' + rp.amount;
      document.getElementById('rpoBless').textContent = rp.blessing;
      document.getElementById('rpoResult').classList.remove('show');
      document.getElementById('rpoEnv').style.display = 'flex';
      document.getElementById('rpOpenAnim').classList.add('show');
    };
  }
}

var isOpeningRedPacket = false;

function doOpenRedPacket() {
  if (isOpeningRedPacket) return; // Anti-double-click
  isOpeningRedPacket = true;
  var _rpTopic = (typeof currentTopic === 'function') ? currentTopic() : null;
  var _rpMsgId = pendingRedPacketMsgId;
  // Shake animation
  const env = document.getElementById('rpoEnv');
  env.style.animation = 'rpShake .5s ease-out';
  setTimeout(() => {
    env.style.display = 'none';
    document.getElementById('rpoResult').classList.add('show');
    // Mark as opened — 动画期间切了话题就落回原话题，不动新话题余额/账单
    var _here = !_rpTopic || (_rpTopic.agentId === activeAgentId && _rpTopic.roomId === activeRoomId);
    if (_here) {
      const msg = messages.find(m => m.id === _rpMsgId);
      var _rpAmt = msg && msg.redPacketData ? Math.round(Number(msg.redPacketData.amount) * 100) / 100 : NaN;
      if (msg && msg.redPacketData && !msg.redPacketData.opened && isFinite(_rpAmt) && _rpAmt > 0 && _rpAmt <= 99999) {
        msg.redPacketData.opened = true;
        msg.redPacketData.amount = _rpAmt;
        balance = Math.round((balance + _rpAmt) * 100) / 100;
        addTransaction('redpacket_in', msg.redPacketData.amount, '拆红包：' + msg.redPacketData.blessing, _rpMsgId);
        saveData();
        renderMessages();
      }
    } else if (typeof mutateRoomData === 'function') {
      var _amt = 0, _bless = '';
      mutateRoomData(_rpTopic.agentId, _rpTopic.roomId, function (data) {
        var list = data ? (Array.isArray(data.messages) ? data.messages : []) : messages;
        var m = list.find(function (x) { return x.id === _rpMsgId; });
        if (!m || !m.redPacketData || m.redPacketData.opened) return;
        m.redPacketData.opened = true;
        _amt = m.redPacketData.amount;
        _bless = m.redPacketData.blessing;
        var txns = data ? (Array.isArray(data.transactions) ? data.transactions : (data.transactions = [])) : transactions;
        txns.unshift({
          id: 'txn_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          type: 'redpacket_in', amount: _amt, balance: null,
          description: '拆红包：' + _bless, relatedMsgId: _rpMsgId, time: Date.now(),
        });
      }).then(async function () {
        if (!_amt) return;
        var balKey = agentKey('balance', _rpTopic.agentId);
        var cur = await idbGet(balKey);
        await idbPut(balKey, (typeof cur === 'number' ? cur : 1000) + _amt);
      }).catch(function () {});
    }
    isOpeningRedPacket = false;
  }, 600);
}

function closeRedPacketAnim() {
  document.getElementById('rpOpenAnim').classList.remove('show');
  document.getElementById('rpoEnv').style.animation = '';
  pendingRedPacketMsgId = null;
  pendingRedPacketId = null;
}



// ====================================================================
//  Chat Background
// ====================================================================
function setChatBackground(input) {
  var file = input.files && input.files[0];
  if (!file) return;
  if (file.size > 10 * 1024 * 1024) { showToast(PI18n.t("85789f717583f4")); return; }
  var reader = new FileReader();
  reader.onload = function(e) {
    var img = new Image();
    img.onload = function() {
      var canvas = document.createElement('canvas');
      var maxW = 800;
      var scale = Math.min(1, maxW / img.width);
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      chatBg = canvas.toDataURL('image/jpeg', 0.5);
      applyChatBg();
      saveData();
      showToast(PI18n.t("8c848c6dc58a12"));
    };
    img.onerror = function() { showToast(PI18n.t("4cb589acffe00d")); };
    img.src = e.target.result;
  };
  reader.onerror = function() { showToast(PI18n.t("7923aaa25e2b24")); };
  reader.readAsDataURL(file);
  input.value = '';
  toggleSettings();
}

function applyChatBg() {
  const el = document.getElementById('messages');
  const clearBtn = document.getElementById('clearChatBg');
  if (chatBg) {
    el.classList.add('has-bg');
    el.style.backgroundImage = 'url(' + chatBg + ')';
    if (clearBtn) clearBtn.style.display = 'inline';
  } else {
    el.classList.remove('has-bg');
    el.style.backgroundImage = '';
    if (clearBtn) clearBtn.style.display = 'none';
  }
}

function clearChatBackground() {
  chatBg = '';
  applyChatBg();
  saveData();
  showToast(PI18n.t("01a194897447ac"));
}



// ====================================================================
//  Quick Replies
// ====================================================================
function renderQuickReplies() {
  const container = document.getElementById('quickReplies');
  if (!container) return;
  container.innerHTML = '';
  // 快捷回复可由用户/导入数据任意填写：DOM 建按钮，文本不进 HTML/onclick 字符串
  var _qr = quickReplies || [];
  if(PI18n.lang()==='en' && JSON.stringify(_qr)===JSON.stringify(['嗯嗯','哈哈','想你了','在干嘛','晚安'])) _qr=['Mm-hmm','Haha','Miss you','What are you up to?','Good night'];
  _qr.forEach(function (r) {
    var btn = document.createElement('button');
    btn.className = 'qr-btn';
    btn.textContent = String(r == null ? '' : r);
    btn.onclick = function () { sendQuickReply(String(r == null ? '' : r)); };
    container.appendChild(btn);
  });
}

function sendQuickReply(text) {
  if (isSending) return;
  sendMsg(text);
}

function loadQuickRepliesFromSettings() {
  const input = document.getElementById('quickRepliesInput');
  if (input) {
    input.value = quickReplies.join(', ');
  }
}



// ====================================================================
//  Message Search
// ====================================================================
var _searchTimer = null;
var _searchGen = 0;
var _searchLastQuery = '';
var _searchBefore = null;

function _searchSetNav(html) {
  var nav = document.getElementById('searchNav');
  if (nav) nav.innerHTML = html || '';
}
function toggleSearch(force) {
  const bar = document.getElementById('searchBarWrap');
  const input = document.getElementById('searchInput');
  if (!bar || !input) return;
  var show = typeof force === 'boolean' ? force : !bar.classList.contains('show');
  if (show === bar.classList.contains('show')) {
    if (show) setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); } }, 30);
    return;
  }
  bar.classList.toggle('show', show);
  if (show) {
    _searchBefore = {
      start: (typeof _winStart !== 'undefined' ? _winStart : null),
      end: (typeof _winEnd !== 'undefined' ? _winEnd : null),
      follow: (typeof _winFollow !== 'undefined' ? _winFollow : true),
      scrollTop: (document.getElementById('messages') || {}).scrollTop || 0
    };
    input.value = '';
    searchResults = [];
    searchIndex = -1;
    _searchLastQuery = '';
    _searchSetNav('');
    clearHighlights();
    setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); } }, 30);
  } else {
    _searchGen++;
    if (_searchTimer) { clearTimeout(_searchTimer); _searchTimer = null; }
    clearHighlights();
    searchResults = [];
    searchIndex = -1;
    _searchLastQuery = '';
    _searchSetNav('');
    // 关闭搜索直接回最新，不用 smooth scrollIntoView 扫过长列表触发连环加载。
    if (typeof renderMessages === 'function') renderMessages(true, { latest: true });
    else {
      var container = document.getElementById('messages');
      if (container) container.scrollTop = container.scrollHeight;
    }
    _searchBefore = null;
    try { input.blur(); } catch (e) {}
  }
}

function doSearch(immediate) {
  var input = document.getElementById('searchInput');
  if (!input) return;
  if (_searchTimer) { clearTimeout(_searchTimer); _searchTimer = null; }
  if (!immediate) {
    // 输入法组合/连续打字只在停顿后搜一次；旧版每敲一个字全量扫描+重渲染200条，长聊天会卡死。
    _searchSetNav(input.value.trim() ? '搜索中…' : '');
    _searchTimer = setTimeout(function () { _searchTimer = null; doSearch(true); }, 180);
    return;
  }
  var q = input.value.trim().toLowerCase();
  var gen = ++_searchGen;
  if (!q) {
    searchResults = []; searchIndex = -1; _searchLastQuery = '';
    clearHighlights(); _searchSetNav('');
    return;
  }
  if (q === _searchLastQuery && searchResults.length) { _searchShow(); return; }
  _searchLastQuery = q;
  var list = Array.isArray(messages) ? messages : [];
  var found = [];
  var i = 0;
  _searchSetNav('搜索中…');
  function scanChunk() {
    if (gen !== _searchGen) return;
    var until = Math.min(list.length, i + 2500);
    for (; i < until; i++) {
      var m = list[i];
      if (m && typeof m.text === 'string' && m.text.toLowerCase().indexOf(q) !== -1) found.push(i);
    }
    if (i < list.length) {
      // 分片让出主线程，几万条消息也不会把顶部搜索/记忆入口冻住。
      setTimeout(scanChunk, 0);
      return;
    }
    if (gen !== _searchGen) return;
    searchResults = found;
    searchIndex = found.length ? 0 : -1;
    clearHighlights();
    if (!found.length) { _searchSetNav('无结果'); return; }
    _searchShow();
  }
  scanChunk();
}
function _searchShow() {
  clearHighlights();
  if (!searchResults.length || searchIndex < 0) return;
  var idx = searchResults[searchIndex];
  var el = (typeof pjumpToMessage === 'function') ? pjumpToMessage(idx)
    : document.querySelector('[data-msg-id="' + messages[idx].id + '"]');
  if (el) el.classList.add('search-highlight');
  _searchSetNav("<button type=\"button\" class=\"search-step\" onclick=\"searchJump(-1)\" aria-label=\"上一条结果\" data-pi-aria-label=\"cb641f867b33c1\">‹</button> " +
    (searchIndex + 1) + '/' + searchResults.length +
    " <button type=\"button\" class=\"search-step\" onclick=\"searchJump(1)\" aria-label=\"下一条结果\" data-pi-aria-label=\"6d7b459e854ccb\">›</button>");
}
function searchJump(dir) {
  if (!searchResults.length) return;
  searchIndex += dir;
  if (searchIndex >= searchResults.length) searchIndex = 0;
  if (searchIndex < 0) searchIndex = searchResults.length - 1;
  _searchShow();
}
function clearHighlights() {
  var box = document.getElementById('messages');
  (box || document).querySelectorAll('.search-highlight').forEach(function (el) {
    el.classList.remove('search-highlight');
  });
}



// ====================================================================
//  Voice Message — 微信式按住说话 + TTS 语音条气泡（可播放）
//  入口：加号菜单「语音消息」/ 长按空输入框 → 输入区变成「按住 说话」条；
//  按住录音、松开发送、上滑取消；发出去是语音条气泡，点按播放
//  （真录音播原声；AI 回复语音条点按走 TTS 朗读）。
// ====================================================================
var _voiceMode = false;
function enterVoiceMode() {
  hidePlusMenu();
  var ep = document.getElementById('emojiPanel'); if (ep) ep.classList.remove('show');
  _voiceMode = true;
  var inp = document.getElementById('msgInput'); if (inp) { inp.hidden = true; inp.blur(); }
  var hold = document.getElementById('voiceHoldBtn'); if (hold) hold.hidden = false;
  var kb = document.getElementById('voiceKbBtn'); if (kb) kb.hidden = false;
  var mic = document.getElementById('penhMicBtn'); if (mic) mic.hidden = true;
  var send = document.getElementById('sendBtn'); if (send) send.hidden = true;
}
function exitVoiceMode() {
  _voiceMode = false;
  _voiceHoldReset(true);
  var inp = document.getElementById('msgInput'); if (inp) inp.hidden = false;
  var hold = document.getElementById('voiceHoldBtn'); if (hold) hold.hidden = true;
  var kb = document.getElementById('voiceKbBtn'); if (kb) kb.hidden = true;
  var mic = document.getElementById('penhMicBtn'); if (mic) mic.hidden = false;
  var send = document.getElementById('sendBtn'); if (send) send.hidden = false;
  if (typeof pmsgAutoResize === 'function') pmsgAutoResize();
  if (inp) setTimeout(function () { inp.focus(); }, 50);
}
window.enterVoiceMode = enterVoiceMode;
window.exitVoiceMode = exitVoiceMode;

// ── 按住说话状态机 ──────────────────────────────────────────
var _vh = null; // {startAt,startY,cancel,rec,chunks,stream,timer,maxTimer,pointerId,pendingStop}
function _voiceHoldUI() {
  var hold = document.getElementById('voiceHoldBtn');
  var ov = document.getElementById('voiceRecOverlay');
  var hint = document.getElementById('voiceRecHint');
  var time = document.getElementById('voiceRecTime');
  if (!_vh) {
    if (hold) { hold.classList.remove('recording', 'canceling'); hold.textContent = PI18n.t("509612caf5fe09"); }
    if (ov) { ov.hidden = true; ov.classList.remove('canceling'); }
    return;
  }
  var sec = Math.max(0, Math.floor((Date.now() - _vh.startAt) / 1000));
  if (hold) {
    hold.classList.add('recording');
    hold.classList.toggle('canceling', !!_vh.cancel);
    hold.textContent = _vh.cancel ? PI18n.t("e1d025b6e66a64") : PI18n.t("7325c95db24f38");
  }
  if (ov) { ov.hidden = false; ov.classList.toggle('canceling', !!_vh.cancel); }
  if (time) time.textContent = sec + '″';
  if (hint) hint.textContent = _vh.cancel ? PI18n.t("e1d025b6e66a64") : PI18n.t("efad59f80a8f6d");
}
function _voiceHoldCleanupStream() {
  if (!_vh) return;
  try { if (_vh.stream) _vh.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
  _vh.stream = null; _vh.rec = null;
}