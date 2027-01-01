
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
  if (isSending) { showToast(PI18n.t("5014098934e637")); return; }
  if (typeof isDataReady === 'function' && !isDataReady()) { showToast(PI18n.t("353edab7d4b5ef")); return; }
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
    if (doCancel) { showToast(PI18n.t("a37778f17c5f3e")); return; }
    if (durMs < 800) { showToast(PI18n.t("8de44f06fafe72")); return; }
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
  if (typeof isDataReady === 'function' && !isDataReady()) { showToast(PI18n.t("353edab7d4b5ef")); return; }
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
  pchatSetTyping(true);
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
      pchatSetTyping(false);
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
    <span class="voice-dur">${dur}″</span>${msg.voicePlayed ? '' : "<span class=\"voice-unread\" aria-label=\"未播放\" data-pi-aria-label=\"b68bde17c39c8b\"></span>"}`;
  if (msg.voicePlayed) bubble.classList.add('played');
  bubble.style.cursor = 'pointer';
  bubble.title = PI18n.t("33d7a5cc296827");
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
  if (!timeVal) { showToast(PI18n.t("93c72fc98a5d02")); return; }
  if (!text) { showToast(PI18n.t("f2b1424ab40cc9")); return; }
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
  showToast(PI18n.t("68d7b3f79e0ec3"));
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
      showToast(PI18n.t("5bbdaa46cde97d") + sm.text.slice(0, 20) + (sm.text.length > 20 ? '…' : ''));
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
    container.innerHTML = "<div style=\"color:#999;font-size:13px;text-align:center;padding:8px;\"><!--pi:5deb16185eaee1-->暂无定时消息<!--/pi--></div>";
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
  if (!messages.length) { showToast(PI18n.t("8b86f315927c56")); return; }
  const preview = document.getElementById('exportPreview');
  const content = document.getElementById('exportContent');

  var html = `<div class="ep-header">
    <div class="ep-title">💚 ${escHtml(getAgentName())} <!--pi:8b6ee2b1ffbfa2-->· 聊天记录<!--/pi--></div>
    <div class="ep-sub">${new Date().toLocaleDateString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })}</div>
  </div>`;

  var lastDate = '';
  for (const msg of messages) {
    const d = new Date(msg.time);
    const dateStr = d.toLocaleDateString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN');
    if (dateStr !== lastDate) {
      lastDate = dateStr;
      html += `<div style="text-align:center;color:#999;font-size:12px;margin:12px 0 6px;">———— ${dateStr} ————</div>`;
    }
    const name = msg.role === "user" ? (userProfile.name || "我") : getAgentName();
    const timeStr = d.toLocaleTimeString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN', { hour: '2-digit', minute: '2-digit' });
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

  html += `<div style="text-align:center;padding:20px;color:#999;font-size:12px;">💚 ${escHtml(getAgentName())} <!--pi:543bd5286cd981-->· 跨越次元的陪伴<!--/pi--></div>`;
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
  cb.textContent = PI18n.t("484533ab89b8ed");
  cb.style.cssText = 'padding:10px 24px;border-radius:20px;border:none;background:#333;color:#fff;font-size:14px;cursor:pointer;';
  cb.onclick = function() { preview.classList.remove('show'); bar.style.display = 'none'; };
  bar.appendChild(cb);

  if (_isApp) {
    // APK: save as HTML (same flow as other exports)
    var sb = document.createElement('button');
    sb.textContent = PI18n.t("2488f3197c96e2");
    sb.style.cssText = 'padding:10px 24px;border-radius:20px;border:none;background:#07c160;color:#fff;font-size:14px;cursor:pointer;';
    sb.onclick = function() {
      var fullHtml = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>聊天记录</title></head><body>' + document.getElementById('exportContent').innerHTML + '</body></html>';
      saveFileToDevice('聊天记录_' + new Date().toISOString().slice(0,10) + '.html', fullHtml, 'text/html;charset=utf-8');
    };
    bar.appendChild(sb);
  } else {
    // Browser: print
    var pb = document.createElement('button');
    pb.textContent = PI18n.t("4875bf9513cda2");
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
