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
    showToast('请输入有效金额（0.01-99999）');
    return;
  }
  if (amount > balance) {
    showToast('余额不足 💔');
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
  showToast('红包已发出 🧧');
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
  if (file.size > 10 * 1024 * 1024) { showToast('图片不能超过 10MB'); return; }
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
      showToast('聊天背景已更新 🖼️');
    };
    img.onerror = function() { showToast('图片加载失败 ❌'); };
    img.src = e.target.result;
  };
  reader.onerror = function() { showToast('读取失败 ❌'); };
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
  showToast('已恢复默认背景');
}



// ====================================================================
//  Quick Replies
// ====================================================================
function renderQuickReplies() {
  const container = document.getElementById('quickReplies');
  if (!container) return;
  container.innerHTML = '';
  // 快捷回复可由用户/导入数据任意填写：DOM 建按钮，文本不进 HTML/onclick 字符串
  (quickReplies || []).forEach(function (r) {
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
function toggleSearch() {
  const bar = document.getElementById('searchBarWrap');
  const input = document.getElementById('searchInput');
  bar.classList.toggle('show');
  if (bar.classList.contains('show')) {
    input.value = '';
    searchResults = [];
    searchIndex = -1;
    document.getElementById('searchNav').textContent = '';
    clearHighlights();
    setTimeout(() => input.focus(), 100);
  } else {
    clearHighlights();
    const container = document.getElementById('messages');
    if (container.lastChild) container.lastChild.scrollIntoView({ behavior: 'smooth' });
  }
}

function doSearch() {
  var q = document.getElementById('searchInput').value.trim().toLowerCase();
  clearHighlights();
  searchResults = [];   // 存消息下标，不存 DOM 元素（窗口滑动后元素会换）
  searchIndex = -1;
  if (!q) { document.getElementById('searchNav').textContent = ''; return; }
  for (var i = 0; i < messages.length; i++) {
    if ((messages[i].text || '').toLowerCase().indexOf(q) !== -1) searchResults.push(i);
  }
  if (!searchResults.length) { document.getElementById('searchNav').textContent = '无结果'; return; }
  searchIndex = 0;
  _searchShow();
}
function _searchShow() {
  clearHighlights();
  var idx = searchResults[searchIndex];
  var el = (typeof pjumpToMessage === 'function') ? pjumpToMessage(idx)
    : document.querySelector('[data-msg-id="' + messages[idx].id + '"]');
  if (el) el.classList.add('search-highlight');
  document.getElementById('searchNav').innerHTML = '<span onclick="searchJump(-1)" style="cursor:pointer;">◀</span> ' + (searchIndex + 1) + '/' + searchResults.length + ' <span onclick="searchJump(1)" style="cursor:pointer;">▶</span>';
}
function searchJump(dir) {
  if (!searchResults.length) return;
  searchIndex += dir;
  if (searchIndex >= searchResults.length) searchIndex = 0;
  if (searchIndex < 0) searchIndex = searchResults.length - 1;
  _searchShow();
}
function clearHighlights() {
  document.querySelectorAll('.search-highlight').forEach(el => el.classList.remove('search-highlight'));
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
    if (hold) { hold.classList.remove('recording', 'canceling'); hold.textContent = '🎤 按住 说话'; }
    if (ov) { ov.hidden = true; ov.classList.remove('canceling'); }
    return;
  }
  var sec = Math.max(0, Math.floor((Date.now() - _vh.startAt) / 1000));
  if (hold) {
    hold.classList.add('recording');
    hold.classList.toggle('canceling', !!_vh.cancel);
    hold.textContent = _vh.cancel ? '松开手指，取消发送' : '松开 发送';
  }
  if (ov) { ov.hidden = false; ov.classList.toggle('canceling', !!_vh.cancel); }
  if (time) time.textContent = sec + '″';
  if (hint) hint.textContent = _vh.cancel ? '松开手指，取消发送' : '松开 发送 · 上滑取消';
}
function _voiceHoldCleanupStream() {
  if (!_vh) return;
  try { if (_vh.stream) _vh.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
  _vh.stream = null; _vh.rec = null;
}
function _voiceHoldReset(discard) {
  if (!_vh) { _voiceHoldUI(); return; }
  var vh = _vh;
  if (vh.timer) clearInterval(vh.timer);
  if (vh.maxTimer) clearTimeout(vh.maxTimer);
  try { if (vh.rec && vh.rec.state === 'recording') { vh.rec.onstop = null; vh.rec.stop(); } } catch (e) {}
  _voiceHoldCleanupStream();
  _vh = null;
  _voiceHoldUI();
}
function _voiceHoldStart(e) {
  if (_vh) return;
  if (isSending) { showToast('等它回完再发语音 ⏳'); return; }
  if (typeof isDataReady === 'function' && !isDataReady()) { showToast('数据还在加载，等一下再发 ⏳'); return; }
  e.preventDefault();
  var hold = document.getElementById('voiceHoldBtn');
  try { if (hold && e.pointerId != null) hold.setPointerCapture(e.pointerId); } catch (err) {}
  _vh = { startAt: Date.now(), startY: e.clientY || 0, cancel: false,
          rec: null, chunks: [], stream: null, timer: null, maxTimer: null,
          pointerId: e.pointerId, released: false };
  try { if (navigator.vibrate) navigator.vibrate(15); } catch (err) {}
  _voiceHoldUI();
  _vh.timer = setInterval(_voiceHoldUI, 250);
  _vh.maxTimer = setTimeout(function () { _voiceHoldFinish(false); }, 60000); // 最长 60 秒自动发
  // 真录音（拿到麦克风就存原声；拿不到则只发时长语音条，不卡死）
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia &&
      typeof MediaRecorder !== 'undefined') {
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      if (!_vh || _vh.released) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
      _vh.stream = stream;
      try {
        _vh.rec = new MediaRecorder(stream);
        _vh.rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) _vh.chunks.push(ev.data); };
        _vh.rec.start();
      } catch (err) { _vh.rec = null; }
    }).catch(function () { /* 无权限：降级时长语音条 */ });
  }
}
function _voiceHoldMove(e) {
  if (!_vh) return;
  e.preventDefault();
  _vh.cancel = (( _vh.startY - (e.clientY || 0)) > 60);
  _voiceHoldUI();
}
function _voiceHoldFinish(cancelled) {
  if (!_vh) return;
  var vh = _vh;
  vh.released = true;
  var durMs = Date.now() - vh.startAt;
  var dur = Math.max(1, Math.round(durMs / 1000));
  var doCancel = cancelled || vh.cancel;
  if (vh.timer) clearInterval(vh.timer);
  if (vh.maxTimer) clearTimeout(vh.maxTimer);
  function done(audioDataUrl) {
    _voiceHoldCleanupStream();
    _vh = null;
    _voiceHoldUI();
    if (doCancel) { showToast('已取消'); return; }
    if (durMs < 800) { showToast('说话时间太短'); return; }
    sendVoiceMessage(dur, audioDataUrl || null);
  }
  if (vh.rec && vh.rec.state === 'recording') {
    vh.rec.onstop = function () {
      var blob = null;
      try { blob = new Blob(vh.chunks, { type: vh.rec.mimeType || 'audio/webm' }); } catch (e) {}
      // 原声上限约 1.2MB，超了只发时长条，避免备份/存储爆炸
      if (!blob || !blob.size || blob.size > 1200000 || doCancel || durMs < 800) { done(null); return; }
      var fr = new FileReader();
      fr.onload = function () { done(String(fr.result || '')); };
      fr.onerror = function () { done(null); };
      fr.readAsDataURL(blob);
    };
    try { vh.rec.stop(); return; } catch (e) {}
  }
  done(null);
}
(function bindVoiceHold() {
  var hold = document.getElementById('voiceHoldBtn');
  if (!hold || hold._vhBound) return;
  hold._vhBound = true;
  hold.addEventListener('pointerdown', _voiceHoldStart);
  hold.addEventListener('pointermove', _voiceHoldMove);
  hold.addEventListener('pointerup', function (e) { e.preventDefault(); _voiceHoldFinish(false); });
  hold.addEventListener('pointercancel', function () { _voiceHoldFinish(true); });
  hold.addEventListener('contextmenu', function (e) { e.preventDefault(); });
})();

function sendVoiceMessage(durationSec, audioDataUrl) {
  hidePlusMenu();
  if (isSending) return;
  if (typeof isDataReady === 'function' && !isDataReady()) { showToast('数据还在加载，等一下再发 ⏳'); return; }
  var _vTopic = (typeof currentTopic === 'function') ? currentTopic() : null;
  var _vSeq = ++_sendSeq;
  const duration = Math.min(60, Math.max(1, Math.round(durationSec || 3)));
  const voiceMsg = {
    id: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    role: 'user',
    type: 'voice',
    voiceDuration: duration,
    voicePlayed: true,
    time: Date.now(),
  };
  if (audioDataUrl) voiceMsg.voiceAudio = audioDataUrl;
  messages.push(voiceMsg);
  saveData();
  renderMessages();
  if (typeof scrollChatToBottom === 'function') scrollChatToBottom();
  // AI 回一条 TTS 语音条（点按播放朗读），不再回纯文字
  isSending = true;
  document.getElementById('typing').classList.add('show');
  setTimeout(() => {
    const replies = ['收到语音啦~', '嗯嗯听到了 💕', '你说的我都记住了', '好哦宝贝'];
    const replyText = replies[Math.floor(Math.random() * replies.length)];
    const aiMsg = {
      id: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      role: 'ai',
      type: 'voice',
      text: replyText,
      voiceDuration: Math.min(30, Math.max(2, Math.ceil(replyText.length / 4))),
      voicePlayed: false,
      time: Date.now(),
      isSticker: false,
    };
    var _here = _vSeq === _sendSeq &&
      (!_vTopic || (typeof isCurrentTopic === 'function' && isCurrentTopic(_vTopic)));
    if (_here) {
      document.getElementById('typing').classList.remove('show');
      isSending = false;
      messages.push(aiMsg);
      saveData();
      renderMessages();
      if (typeof scrollChatToBottom === 'function') scrollChatToBottom();
    } else if (_vTopic && typeof mutateRoomData === 'function') {
      mutateRoomData(_vTopic.agentId, _vTopic.roomId, function (data) {
        var list = data ? (Array.isArray(data.messages) ? data.messages : (data.messages = [])) : messages;
        if (!list.some(function (m) { return m.id === aiMsg.id; })) list.push(aiMsg);
      }).catch(function () {});
    }
  }, Math.min(duration * 200 + 500, 2500));
}

function renderVoiceBubble(msg, bubble) {
  bubble.classList.add('voice-bubble');
  bubble.dataset.voiceId = msg.id;
  const dur = Math.max(1, Math.round(msg.voiceDuration || 5));
  // 语音条宽度随时长变（微信式），波形按消息 id 确定性生成，刷新不跳
  bubble.style.width = Math.min(230, 108 + dur * 4) + 'px';
  bubble.style.maxWidth = '72vw';
  var seed = 0;
  for (var i = 0; i < String(msg.id).length; i++) seed = (seed * 31 + String(msg.id).charCodeAt(i)) >>> 0;
  const bars = [];
  for (let j = 0; j < 12; j++) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    const h = 5 + (seed % 15);
    bars.push(`<div class="v-bar" style="height:${h}px;"></div>`);
  }
  bubble.innerHTML = `
    <span class="voice-icon">${nowPlayingVoiceId === msg.id ? '⏸️' : '▶️'}</span>
    <span class="voice-wave">${bars.join('')}</span>
    <span class="voice-dur">${dur}″</span>${msg.voicePlayed ? '' : '<span class="voice-unread" aria-label="未播放"></span>'}`;
  if (msg.voicePlayed) bubble.classList.add('played');
  bubble.style.cursor = 'pointer';
  bubble.title = '点按播放';
  bubble.onclick = function(e) {
    e.stopPropagation();
    playVoice(msg.id, bubble);
  };
}

var _voiceAudioEl = null;
function playVoice(id, bubble) {
  if (nowPlayingVoiceId === id) { stopVoice(); return; } // 再点一次停止
  stopVoice();
  const msg = messages.find(m => m.id === id);
  if (!msg) return;
  nowPlayingVoiceId = id;
  bubble.classList.add('playing');
  var icon = bubble.querySelector('.voice-icon'); if (icon) icon.textContent = '⏸️';
  var durMs = Math.min((msg.voiceDuration || 5) * 1000, 60000);
  function finish() {
    if (nowPlayingVoiceId !== id) return;
    stopVoice();
    msg.voicePlayed = true;
    saveData();
    var b = document.querySelector(`.voice-bubble[data-voice-id="${id}"]`);
    if (b) {
      b.classList.add('played');
      var u = b.querySelector('.voice-unread'); if (u) u.remove();
    }
  }
  if (msg.voiceAudio) {
    // 真录音：播原声
    try {
      _voiceAudioEl = new Audio(msg.voiceAudio);
      _voiceAudioEl.onended = finish;
      _voiceAudioEl.onerror = function () { voicePlayTimer = setTimeout(finish, Math.min(durMs, 3000)); };
      var pr = _voiceAudioEl.play();
      if (pr && pr.catch) pr.catch(function () { voicePlayTimer = setTimeout(finish, Math.min(durMs, 3000)); });
      voicePlayTimer = setTimeout(finish, durMs + 1500); // 兜底收尾
      return;
    } catch (e) {}
  }
  if (msg.text && typeof window.penhSpeak === 'function') {
    // TTS 语音条：点按强制朗读（不受自动朗读开关限制，API/系统按设置）
    window.penhSpeak(msg.text, true);
  }
  voicePlayTimer = setTimeout(finish, Math.min(Math.max(durMs, 1200), 15000));
}

function stopVoice() {
  if (voicePlayTimer) { clearTimeout(voicePlayTimer); voicePlayTimer = null; }
  if (_voiceAudioEl) { try { _voiceAudioEl.pause(); } catch (e) {} _voiceAudioEl = null; }
  if (typeof window.penhStopSpeak === 'function') window.penhStopSpeak();
  if (nowPlayingVoiceId) {
    const b = document.querySelector(`.voice-bubble[data-voice-id="${nowPlayingVoiceId}"]`);
    if (b) {
      b.classList.remove('playing');
      var icon = b.querySelector('.voice-icon'); if (icon) icon.textContent = '▶️';
    }
    nowPlayingVoiceId = null;
  }
}



// ====================================================================
//  Scheduled Messages
// ====================================================================
function showScheduledMsgEditor() {
  hidePlusMenu();
  document.getElementById('scheduledTime').value = '';
  document.getElementById('scheduledText').value = '';
  document.getElementById('scheduledEditor').classList.add('show');
  renderScheduledList();
  setTimeout(() => document.getElementById('scheduledTime').focus(), 200);
}

function hideScheduledMsgEditor() {
  document.getElementById('scheduledEditor').classList.remove('show');
}

function addScheduledMsg() {
  const timeVal = document.getElementById('scheduledTime').value.trim();
  const text = document.getElementById('scheduledText').value.trim();
  if (!timeVal) { showToast('请选择时间 ⏰'); return; }
  if (!text) { showToast('请输入消息内容 ✏️'); return; }
  scheduledMessages.push({
    id: 'sm_' + Date.now(),
    time: timeVal, // "HH:MM"
    text: text,
    active: true,
  });
  saveData();
  document.getElementById('scheduledTime').value = '';
  document.getElementById('scheduledText').value = '';
  renderScheduledList();
  showToast('定时消息已添加 ⏰');
}

function removeScheduledMsg(id) {
  scheduledMessages = scheduledMessages.filter(s => s.id !== id);
  saveData();
  renderScheduledList();
}

function checkScheduledMessages() {
  if (!scheduledMessages.length || !apiKey || isSending) return;
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const currentTime = hh + ':' + mm;

  for (const sm of scheduledMessages) {
    if (!sm.active) continue;
    if (sm.time === currentTime) {
      // Fire this scheduled message
      sm.active = false;
      saveData();
      const aiMsg = {
        id: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        role: 'ai',
        text: sm.text,
        time: Date.now(),
        isSticker: false,
        isScheduled: true,
      };
      messages.push(aiMsg);
      saveData();
      renderMessages(false);
      showToast('⏰ 定时消息：' + sm.text.slice(0, 20) + (sm.text.length > 20 ? '…' : ''));
      break; // Only one per minute
    }
  }
  // Clean up fired messages older than 1 day
  const cutoff = Date.now() - 86400000;
  scheduledMessages = scheduledMessages.filter(s => s.active || (s.id > 'sm_' + cutoff));
}

function renderScheduledList() {
  const container = document.getElementById('scheduledList');
  if (!container) return;
  const active = scheduledMessages.filter(s => s.active);
  if (!active.length) {
    container.innerHTML = '<div style="color:#999;font-size:13px;text-align:center;padding:8px;">暂无定时消息</div>';
    return;
  }
  container.innerHTML = '';
  active.forEach(function (s) {
    var item = document.createElement('div');
    item.className = 'scheduled-msg-item';
    var timeEl = document.createElement('span');
    timeEl.className = 'sm-time';
    timeEl.textContent = String(s.time == null ? '' : s.time);
    var textEl = document.createElement('span');
    textEl.className = 'sm-text';
    textEl.title = String(s.text == null ? '' : s.text);
    textEl.textContent = String(s.text == null ? '' : s.text);
    var delEl = document.createElement('span');
    delEl.className = 'sm-del';
    delEl.textContent = '✕';
    delEl.onclick = function () { removeScheduledMsg(s.id); };
    item.appendChild(timeEl);
    item.appendChild(textEl);
    item.appendChild(delEl);
    container.appendChild(item);
  });
}



// ====================================================================
//  Chat Export as Image
// ====================================================================
function exportAsImage() {
  if (!messages.length) { showToast('没有聊天记录可导出'); return; }
  const preview = document.getElementById('exportPreview');
  const content = document.getElementById('exportContent');

  var html = `<div class="ep-header">
    <div class="ep-title">💚 ${escHtml(getAgentName())} · 聊天记录</div>
    <div class="ep-sub">${new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })}</div>
  </div>`;

  var lastDate = '';
  for (const msg of messages) {
    const d = new Date(msg.time);
    const dateStr = d.toLocaleDateString('zh-CN');
    if (dateStr !== lastDate) {
      lastDate = dateStr;
      html += `<div style="text-align:center;color:#999;font-size:12px;margin:12px 0 6px;">———— ${dateStr} ————</div>`;
    }
    const name = msg.role === "user" ? (userProfile.name || "我") : getAgentName();
    const timeStr = d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    var msgText = '';
    if (msg.type === 'red_packet') {
      msgText = '🧧 [红包] ' + (msg.redPacketData?.blessing || '恭喜发财');
    } else if (msg.type === 'voice') {
      msgText = '🎤 [语音 ' + (msg.voiceDuration || 0) + '″]';
    } else if (msg.type === 'gift_sent' || msg.type === 'gift_received') {
      msgText = msg.text || (msg.giftIcon + ' ' + (msg.giftName || '礼物'));
    } else {
      msgText = msg.text || '';
    }
    html += `<div class="ep-msg"><span class="ep-name">${escHtml(name)}</span> <span style="font-size:10px;color:#bbb;">${timeStr}</span><br>${escHtml(msgText)}</div>`;
  }

  html += `<div style="text-align:center;padding:20px;color:#999;font-size:12px;">💚 ${escHtml(getAgentName())} · 跨越次元的陪伴</div>`;
  content.innerHTML = html;
  preview.classList.add('show');

  // Build action bar if not exists
  var bar = document.getElementById('epBar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'epBar';
    bar.style.cssText = 'position:fixed;bottom:30px;left:50%;transform:translateX(-50%);z-index:999;display:flex;gap:10px;';
    document.body.appendChild(bar);
  }
  bar.innerHTML = '';
  bar.style.display = 'flex';

  // Close button
  var cb = document.createElement('button');
  cb.textContent = '✕ 关闭';
  cb.style.cssText = 'padding:10px 24px;border-radius:20px;border:none;background:#333;color:#fff;font-size:14px;cursor:pointer;';
  cb.onclick = function() { preview.classList.remove('show'); bar.style.display = 'none'; };
  bar.appendChild(cb);

  if (_isApp) {
    // APK: save as HTML (same flow as other exports)
    var sb = document.createElement('button');
    sb.textContent = '💾 保存 HTML';
    sb.style.cssText = 'padding:10px 24px;border-radius:20px;border:none;background:#07c160;color:#fff;font-size:14px;cursor:pointer;';
    sb.onclick = function() {
      var fullHtml = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>聊天记录</title></head><body>' + document.getElementById('exportContent').innerHTML + '</body></html>';
      saveFileToDevice('聊天记录_' + new Date().toISOString().slice(0,10) + '.html', fullHtml, 'text/html;charset=utf-8');
    };
    bar.appendChild(sb);
  } else {
    // Browser: print
    var pb = document.createElement('button');
    pb.textContent = '🖨️ 打印 / PDF';
    pb.style.cssText = 'padding:10px 24px;border-radius:20px;border:none;background:#576b95;color:#fff;font-size:14px;cursor:pointer;';
    pb.onclick = function() { window.print(); };
    bar.appendChild(pb);
  }

  // Click preview background to close
  preview.onclick = function(e) { if (e.target === preview) { preview.classList.remove('show'); bar.style.display = 'none'; } };

  toggleSettings();
}

// ╔══════════════════════════════════════════════════════════════╗
// ║  模块 E: 个人页 (Profile / 表情 / 心情 / 状态 / 成就 / 日历) ║
// ╚══════════════════════════════════════════════════════════════╝
