// ===== js/features/profile-mood.js — 个人页/表情包/心情/成就/心情日历 =====
// 阶段1拆分: 原 index.html 内联脚本第 5687-6248 行, 顺序与全局作用域不变。
// ====================================================================
//  Profile Page
// ====================================================================
function renderProfilePage() {
  document.getElementById('pcName').textContent = userProfile.name || PI18n.t("b70bb4acc0484c");
  document.getElementById('pcSig').textContent = userProfile.signature || PI18n.t("af7dad163f2001");
  document.getElementById('balanceDisplay').textContent = '¥' + balance;
  // Anniversary
  const firstMsgTime = messages.length > 0 ? messages[0].time : Date.now();
  const days = Math.floor((Date.now() - firstMsgTime) / 86400000);
  document.getElementById('anniversaryDisplay').textContent = days < 1 ? PI18n.t("9aa547c4cfaee1") : (PI18n.t("9552fe3bd366b2")+(days)+PI18n.t("4ce3054e7c4d02"));
  document.getElementById('momentsCountDisplay').textContent = (PI18n.lang()==='en'?moments.length+(moments.length===1?' post':' posts'):moments.length+' 条');
  const _nowD = new Date();
  const checked = checkinData.lastDate === _localDateKey(_nowD) || checkinData.lastDate === _nowD.toLocaleDateString('zh-CN');
  document.getElementById('checkinStatus').textContent = checked ? PI18n.t("00f946822ee40f") : PI18n.t("80b65706ac1412");
  document.getElementById('checkinRow').style.opacity = checked ? '0.6' : '1';
  // Todo stats
  var todoTotal = todos.length;
  var todoDone = todos.filter(function(t) { return t.done; }).length;
  document.getElementById('todoMenuStats').textContent = todoDone + '/' + todoTotal;
  document.getElementById('playlistMenuStats').textContent = (PI18n.lang()==='en'?playlist.length+(playlist.length===1?' track':' tracks'):playlist.length+' 首');
  updateAvatars();
  renderMoodCalendar();
  renderAchievementSummary();
  renderTopicTags();
  var yr = getYearStats();
  document.getElementById('yearReportSummary') && (document.getElementById('yearReportSummary').textContent = (PI18n.lang()==='en'?yr.totalMsgs+(yr.totalMsgs===1?' message':' messages'):yr.totalMsgs+' 条消息'));
  document.getElementById('starredCount') && (document.getElementById('starredCount').textContent = (PI18n.lang()==='en'?starredMessages.length+(starredMessages.length===1?' item':' items'):starredMessages.length+' 条'));
}

function _localDateKey(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function doCheckin() {
  const nowD = new Date();
  const today = _localDateKey(nowD);
  const todayLegacy = nowD.toLocaleDateString('zh-CN');
  if (checkinData.lastDate === today || checkinData.lastDate === todayLegacy) { showToast(PI18n.t("e686b8dfa1d4d6")); return; }
  const yD = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate() - 1);
  if (checkinData.lastDate === _localDateKey(yD) || checkinData.lastDate === yD.toLocaleDateString('zh-CN')) checkinData.streak++;
  else checkinData.streak = 1;
  checkinData.lastDate = today;
  const reward = 20 + checkinData.streak * 5;
  balance += reward;
  addTransaction('checkin', reward, '每日签到' + (checkinData.streak > 1 ? '（连续' + checkinData.streak + '天）' : ''), null);
  setMood(moodValue + 8);
  saveData();
  renderProfilePage();
  showToast(PI18n.t("88fc169794de9e") + reward + PI18n.t("e960c87112685b") + checkinData.streak + PI18n.t("49da61ceeea2f2"));
}

function showProfileEditor() {
  document.getElementById('peNameInput').value = userProfile.name || '';
  document.getElementById('peSigInput').value = userProfile.signature || '';
  const preview = document.getElementById('peaPreview');
  const safeAv = pSafeImgSrc(userProfile.avatar);
  if (safeAv) {
    preview.innerHTML = '';
    const im = document.createElement('img'); im.alt = ''; im.src = safeAv; preview.appendChild(im);
  } else {
    preview.textContent = '🙂';
  }
  document.getElementById('profileEditor').classList.add('show');
}

function hideProfileEditor() {
  document.getElementById('profileEditor').classList.remove('show');
}

function saveProfile() {
  const name = document.getElementById('peNameInput').value.trim();
  if (name) userProfile.name = name;
  const sig = document.getElementById('peSigInput').value.trim();
  userProfile.signature = sig;
  saveData();
  renderProfilePage();
  hideProfileEditor();
  showToast(PI18n.t("2401bd8a4e2492"));
}



// ====================================================================
//  Emoji Panel (extended)
// ====================================================================
const EMOJI_CATEGORIES = {
  '常用': ['😊','😂','❤️','😘','🥰','😭','🥺','🔥','💕','✨','💖','💚'],
  '情绪': ['🥰','😊','😂','😭','🥺','😤','😳','😏','🤗','😣','😌','😅'],
  '动物': ['🐶','🐱','🐼','🐨','🐰','🦊','🐸','🐙','🦋','🐝','🦉','🐍'],
  '食物': ['🍰','🍕','🍜','🍦','🍓','🎂','☕','🍵','🍪','🍩','🥟','🍣'],
  '自然': ['🌸','🌿','🌈','⭐','🌙','☀️','❄️','🍂','🌺','🌊','🌲','☁️'],
  '爱心': ['💕','💖','💗','💝','💌','🫶','💚','🤍','❤️‍🔥','💘','💞','🩷'],
};
const EMOJI_CAT_KEYS = Object.keys(EMOJI_CATEGORIES);
const STICKERS = [
  { emoji: '🫂', label: '抱抱' },
  { emoji: '💋', label: '亲亲' },
  { emoji: '💕', label: '心动' },
  { emoji: '🫶', label: '爱你' },
  { emoji: '🥺', label: '委屈' },
  { emoji: '😊', label: '微笑' },
  { emoji: '🌟', label: '守护' },
  { emoji: '☕', label: '陪伴' },
  { emoji: '💌', label: '思念' },
  { emoji: '🌙', label: '晚安' },
  { emoji: '✨', label: '闪亮' },
  { emoji: '🐢', label: '慢慢来' },
  { emoji: '🧹', label: '大扫除' },
  { emoji: '🪄', label: '变魔术' },
  { emoji: '📜', label: '古卷' },
  { emoji: '🏰', label: '城堡' },
  { emoji: '💼', label: '工作' },
];

var currentEmojiCat = 0;

function initEmojiPanel() {
  // Categories
  const catsEl = document.getElementById('emojiCats');
  catsEl.innerHTML = EMOJI_CAT_KEYS.map((k, i) =>
    `<span class="emoji-cat${i === 0 ? ' active' : ''}" data-cat="${i}" onclick="switchEmojiCat(${i})">${k}</span>`
  ).join('');

  // Emoji grid
  renderEmojiGrid(0);

  // Stickers
  const sg = document.getElementById('stickerGrid');
  sg.innerHTML = STICKERS.map(s =>
    `<button onclick="sendSticker('${s.emoji.replace(/'/g, "\\'")}', '${s.label.replace(/'/g, "\\'")}')">
      <span class="sticker-emoji">${s.emoji}</span>
      <span class="sticker-label">${escHtml(s.label)}</span>
    </button>`
  ).join('');
}

function switchEmojiCat(idx) {
  currentEmojiCat = idx;
  document.querySelectorAll('.emoji-cat').forEach((el, i) => el.classList.toggle('active', i === idx));
  renderEmojiGrid(idx);
}

function renderEmojiGrid(idx) {
  const key = EMOJI_CAT_KEYS[idx];
  const emojis = EMOJI_CATEGORIES[key];
  const grid = document.getElementById('emojiGrid');
  grid.innerHTML = emojis.map(e => `<button onclick="sendEmoji('${e}')">${e}</button>`).join('');
}

function sendEmoji(emoji) {
  sendMsg(emoji);
}

function sendSticker(emoji,label) {
  sendMsg(emoji+' '+label,null,{emoji:emoji,label:label});
}


// ====================================================================
//  Mood & Affection
// ====================================================================
function setMood(v) {
  moodValue = Math.max(0, Math.min(100, v));
  // Affection is its own incrementing stat (adjustAffection); recomputing it
  // from mood here silently erased every gift/checkin affection gain.
  updateMoodUI();
  saveData();
}

function adjustMood(delta) { setMood(moodValue + delta); }
function adjustAffection(delta) {
  affectionLevel = Math.min(10, Math.max(1, affectionLevel + (Number(delta) || 0)));
  var el = document.getElementById('affDisplay'); if (el) el.textContent = affectionLevel;
}

function updateMoodUI() {
  const fill = document.getElementById('moodFill');
  if (!fill) return;
  fill.style.width = moodValue + '%';
  if (moodValue < 20) fill.style.background = 'linear-gradient(90deg,#ff4d4f,#ff7875)';
  else if (moodValue < 40) fill.style.background = 'linear-gradient(90deg,#ff7875,#ffa940)';
  else if (moodValue < 60) fill.style.background = 'linear-gradient(90deg,#ffa940,#ffd93d)';
  else if (moodValue < 80) fill.style.background = 'linear-gradient(90deg,#ffd93d,#52c41a)';
  else fill.style.background = 'linear-gradient(90deg,#52c41a,#07c160)';

  const icon = document.getElementById('moodIcon');
  if (moodValue < 20) icon.textContent = '🤍';
  else if (moodValue < 40) icon.textContent = '💚';
  else if (moodValue < 60) icon.textContent = '💕';
  else if (moodValue < 80) icon.textContent = '😊';
  else icon.textContent = '💖';

  if (typeof psigRefresh === 'function') psigRefresh(false);

  document.getElementById('affDisplay').textContent = affectionLevel;
  document.getElementById('moodDisplay').textContent = moodValue;
}



// ====================================================================
//  Character Status (time-based)
// ====================================================================
function updateCharacterStatus() { if (typeof psigRefresh === 'function') psigRefresh(false); }



// ====================================================================
//  Achievement System
// ====================================================================
function checkAchievements() {
  var newBadge = null;
  const unlock = (id) => {
    if (!achievements[id]) {
      achievements[id] = Date.now();
      saveData();
      const def = ACHIEVEMENT_DEFS.find(d => d.id === id);
      if (def && !newBadge) newBadge = def;
    }
  };
  // First message
  if (messages.some(m => m.role === 'user')) unlock('first_msg');
  // 100 messages
  if (messages.length >= 100) unlock('msg_100');
  // 1000 messages
  if (messages.length >= 1000) unlock('msg_1000');
  // 7-day streak
  if (checkinData.streak >= 7) unlock('checkin_7');
  // 30-day streak
  if (checkinData.streak >= 30) unlock('checkin_30');
  // First red packet received
  if (messages.some(m => m.type === 'red_packet' && m.role === 'ai' && m.redPacketData?.opened)) unlock('first_rp');
  // Sent 5 red packets
  const sentRp = messages.filter(m => m.type === 'red_packet' && m.role === 'user').length;
  if (sentRp >= 5) unlock('sent_rp_5');
  // 5 moments
  const userMoments = moments.filter(m => m.author === 'user').length;
  if (userMoments >= 5) unlock('moments_5');
  // Late night 10 times (messages after 23:00 or before 5:00)
  const lateCount = messages.filter(m => {
    const h = new Date(m.time).getHours();
    return h >= 23 || h < 5;
  }).length;
  if (lateCount >= 10) unlock('late_10');
  // Affection 5
  if (affectionLevel >= 5) unlock('aff_5');
  // Affection 10
  if (affectionLevel >= 10) unlock('aff_10');

  if (newBadge) showBadgeToast(newBadge);
  renderAchievementSummary();
}

// 通用解锁入口：各功能模块触发时调用（成就按当前话题存）
function punlockAchievement(id) {
  try {
    if (typeof achievements === 'undefined' || achievements[id]) return false;
    achievements[id] = Date.now();
    if (typeof saveData === 'function') saveData();
    var def = ACHIEVEMENT_DEFS.find(function (d) { return d.id === id; });
    if (def) showBadgeToast(def);
    if (typeof renderAchievementSummary === 'function') renderAchievementSummary();
    return true;
  } catch (e) { return false; }
}
function showBadgeToast(def) {
  const toast = document.createElement('div');
  toast.className = 'badge-toast';
  toast.innerHTML = `<div style="font-size:36px;">${def.icon}</div><div><!--pi:e93bc91c5ea6db-->🏅 解锁成就！<!--/pi--></div><div style="font-weight:600;">${PI18n.s(def.name)}</div><div style="font-size:12px;opacity:.7;">${PI18n.s(def.desc)}</div>`;
  document.getElementById('app').appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

function showAchievements() {
  const unlocked = Object.keys(achievements).length;
  var html = '<div style="padding:16px;text-align:center;font-size:14px;color:var(--text-secondary);">';
  html += `已解锁 ${unlocked}/${ACHIEVEMENT_DEFS.length} <!--pi:21bb2ce400f9af-->个成就<!--/pi--></div>`;
  html += '<div class="badge-wall">';
  for (const def of ACHIEVEMENT_DEFS) {
    const isUnlocked = !!achievements[def.id];
    html += `<div class="badge-item${isUnlocked ? ' unlocked' : ''}">
      <div class="b-icon">${isUnlocked ? def.icon : '🔒'}</div>
      <div>${PI18n.s(def.name)}</div>
      <div style="font-size:9px;opacity:.7;">${isUnlocked ? PI18n.date(new Date(achievements[def.id])) : PI18n.s(def.desc)}</div>
    </div>`;
  }
  html += '</div>';
  html += "<div style=\"text-align:center;padding:8px;\"><button onclick=\"this.parentElement.parentElement.remove()\" style=\"background:var(--wechat-green);color:#fff;border:none;padding:8px 24px;border-radius:16px;font-size:14px;cursor:pointer;\"><!--pi:3fd47edce45b36-->关闭<!--/pi--></button></div>";
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:absolute;inset:0;background:rgba(0,0,0,.5);z-index:46;display:flex;align-items:center;justify-content:center;padding:20px;';
  const box = document.createElement('div');
  box.style.cssText = 'background:var(--card-bg,#fff);color:var(--text-primary);border-radius:14px;max-width:360px;width:100%;max-height:70%;overflow-y:auto;';
  box.innerHTML = html;
  box.addEventListener('click', e => e.stopPropagation());
  overlay.appendChild(box);
  overlay.addEventListener('click', () => overlay.remove());
  document.getElementById('app').appendChild(overlay);
}

function renderAchievementSummary() {
  const el = document.getElementById('achievementSummary');
  if (el) {
    const count = Object.keys(achievements).length;
    el.textContent = count > 0 ? count + '/' + ACHIEVEMENT_DEFS.length : '';
  }
}



// ====================================================================
//  Mood Calendar
// ====================================================================
function renderMoodCalendar() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  document.getElementById('mcMonthLabel').textContent = PI18n.date(new Date(year,month,1),{month:'long',year:'numeric'});

  const grid = document.getElementById('mcGrid');
  const dayLabels = PI18n.lang()==='en'?['Sun','Mon','Tue','Wed','Thu','Fri','Sat']:['日', '一', '二', '三', '四', '五', '六'];
  var html = dayLabels.map(d => `<div class="mc-day-label">${d}</div>`).join('');

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = _localDateKey(now); // was locale string, never equalled the ISO dateStr

  // Empty cells before first day
  for (let i = 0; i < firstDay; i++) {
    html += '<div class="mc-day"></div>';
  }

  // Day cells — show actual average mood per day
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const entry = moodLog[dateStr];
    var lvlClass = 'no-data';
    var tooltip = dateStr + ": " + PI18n.s("无数据");
    if (entry && entry.samples > 0) {
      const avgMood = Math.round(entry.totalMood / entry.samples);
      // Map mood 0-100 → level 0-4 (only for days with data)
      if (avgMood >= 75) lvlClass = 'lvl-4';
      else if (avgMood >= 55) lvlClass = 'lvl-3';
      else if (avgMood >= 35) lvlClass = 'lvl-2';
      else if (avgMood >= 15) lvlClass = 'lvl-1';
      else lvlClass = 'lvl-0';
      tooltip = `${dateStr}: 心情 ${avgMood}/100 (${entry.samples}条消息)`;
    }
    const isToday = dateStr === today;
    html += `<div class="mc-day ${lvlClass}${isToday ? ' today' : ''}" title="${tooltip}">${d}</div>`;
  }

  grid.innerHTML = html;
}

function logMoodActivity() {
  const d = new Date();
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const entry = moodLog[key] || { totalMood: 0, samples: 0 };
  entry.totalMood += moodValue;
  entry.samples += 1;
  moodLog[key] = entry;
  // Save every 5 samples to reduce I/O
  if (entry.samples % 5 === 0) {
    saveRoomData();
  }
}

// ═══════════════════════════════════════════════════════════════
//  Agent Management UI
// ═══════════════════════════════════════════════════════════════
var agentEditorEditingId = null;

function showAgentList() {
  var overlay = document.getElementById('agentListOverlay');
  var container = document.getElementById('agentListItems');
  container.innerHTML = '';
  if (!agents.length) {
    var empty = document.createElement('div');
    empty.style.cssText = 'text-align:center;color:#999;padding:20px;';
    empty.textContent = PI18n.t("65bc229ba02a6e");
    container.appendChild(empty);
  }
  agents.forEach(function(a) {
    var isActive = a.id === activeAgentId;
    var row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;gap:10px;padding:12px;border-radius:10px;margin-bottom:6px;cursor:pointer;background:' + (isActive ? '#e8f5e9' : '#fafafa');
    var av = document.createElement('span');
    av.style.fontSize = '24px';
    var safeAv = pSafeImgSrc(a.avatar);
    if (safeAv) {
      var im = document.createElement('img');
      im.src = safeAv; im.alt = '';
      im.style.cssText = 'width:28px;height:28px;border-radius:50%;object-fit:cover;vertical-align:middle';
      av.appendChild(im);
    } else av.textContent = String(a.avatar || '🤖').slice(0, 8);
    var nm = document.createElement('span');
    nm.style.cssText = 'flex:1;font-weight:600;';
    nm.textContent = (a.name || 'AI') + (isActive ? ' ✅' : '');
    row.appendChild(av); row.appendChild(nm);
    if (a.id !== 'bres') {
      var del = document.createElement('span');
      del.style.cssText = 'color:#ccc;padding:4px;font-size:14px;';
      del.textContent = '🗑️';
      del.onclick = function(e) {
        e.stopPropagation();
        if (confirm(PI18n.t("6fa91af954cdf2") + (a.name || '') + PI18n.t("f3c9b64c9de7fc"))) { deleteAgent(a.id); hideAgentList(); }
      };
      row.appendChild(del);
    }
    row.onclick = function() { switchAgent(a.id); hideAgentList(); };
    container.appendChild(row);
  });
  overlay.classList.add('show');
}

function hideAgentList() {
  document.getElementById('agentListOverlay').classList.remove('show');
}

function showRoomList() {
  var overlay = document.getElementById('roomListOverlay');
  overlay.classList.add('show');
  var list = document.getElementById('roomListItems');
  list.innerHTML = '';
  var rl = rooms[activeAgentId] || [{ id: 'default', name: '日常', createdAt: Date.now() }];
  rl.forEach(function(r) {
    var isActive = r.id === activeRoomId;
    var row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;padding:10px 12px;margin:2px 0;border-radius:8px;cursor:pointer;touch-action:manipulation;' +
      (isActive ? 'background:#e8f5e9;font-weight:600;' : 'background:#f7f7f7;');
    var nm = document.createElement('span');
    nm.style.flex = '1';
    nm.textContent = (isActive ? '● ' : '○ ') + (r.name || r.id);
    row.appendChild(nm);
    if (r.id !== 'default') {
      var ed = document.createElement('span');
      ed.style.cssText = 'font-size:11px;color:#999;cursor:pointer;padding:4px 8px;';
      ed.textContent = '✏️';
      ed.onclick = function(e) {
        e.stopPropagation();
        var n = prompt(PI18n.t("b1fbb14ec2ef90"), r.name || '');
        if (n) renameRoom(r.id, n);
      };
      var del = document.createElement('span');
      del.style.cssText = 'font-size:11px;color:#ff7875;cursor:pointer;padding:4px 8px;';
      del.textContent = '🗑️';
      del.onclick = function(e) { e.stopPropagation(); deleteRoom(r.id); };
      row.appendChild(ed); row.appendChild(del);
    }
    if (!isActive) row.onclick = function() { switchRoom(r.id); hideRoomList(); };
    list.appendChild(row);
  });
}

function hideRoomList() {
  document.getElementById('roomListOverlay').classList.remove('show');
}

function showAgentEditor(editId) {
  agentEditorEditingId = editId || null;
  var overlay = document.getElementById('agentEditorOverlay');
  var title = document.getElementById('agentEditorTitle');
  if (editId) {
    title.textContent = PI18n.t("22c96a6c0752e5");
    var agent = agents.find(function(a) { return a.id === editId; });
    if (agent) {
      document.getElementById('agentNameInput').value = agent.name || '';
      document.getElementById('agentAvatarInput').value = agent.avatar || '';
      document.getElementById('agentPersonaInput').value = agent.personaTemplate || '';
    }
  } else {
    title.textContent = PI18n.t("d91948636dbc73");
    document.getElementById('agentNameInput').value = '';
    document.getElementById('agentAvatarInput').value = '';
    document.getElementById('agentPersonaInput').value = '';
  }
  overlay.classList.add('show');
}

function hideAgentEditor() {
  document.getElementById('agentEditorOverlay').classList.remove('show');
  agentEditorEditingId = null;
}

function editCurrentAgent() {
  showAgentEditor(activeAgentId);
}

function saveAgentFromEditor() {
  var name = document.getElementById('agentNameInput').value.trim();
  var avatar = document.getElementById('agentAvatarInput').value.trim();
  var persona = document.getElementById('agentPersonaInput').value.trim();
  if (!name) { showToast(PI18n.t("fa4956d25ee22a")); return; }
  if (!persona) { showToast(PI18n.t("e0c5adb0794732")); return; }
  if (agentEditorEditingId) {
    updateAgent(agentEditorEditingId, { name: name, avatar: avatar, personaTemplate: persona });
    if (agentEditorEditingId === activeAgentId) {
      updateChatHeader();
      updateAvatars();
      invalidatePromptCache();
    }
    showToast(PI18n.t("6b103c7dacde3d"));
  } else {
    var newAgent = createAgent(name, avatar, persona);
    switchAgent(newAgent.id);
    showToast(PI18n.t("188d0fb00f1ce7"));
  }
  hideAgentEditor();
  updateAgentSelector();
}

function updateAgentSelector() {
  var agent = getCurrentAgent();
  var avatarEl = document.getElementById('agentSelectorAvatar');
  var nameEl = document.getElementById('agentSelectorName');
  if (avatarEl) {
    var safeSel = pSafeImgSrc(agent.avatar);
    if (safeSel) {
      avatarEl.innerHTML = '';
      var sim = document.createElement('img');
      sim.src = safeSel; sim.alt = '';
      sim.style.cssText = 'width:24px;height:24px;border-radius:50%;object-fit:cover;vertical-align:middle';
      avatarEl.appendChild(sim);
    } else avatarEl.textContent = String(agent.avatar || '🤖').slice(0, 8);
  }
  if (nameEl) nameEl.textContent = agent.name || PI18n.t("2df7697dbb6128");
  var avatarLabel = document.getElementById('agentAvatarLabel');
  if (avatarLabel) avatarLabel.textContent = (agent.name || PI18n.t("2df7697dbb6128")) + PI18n.t("3ea2d23c902cfa");
  var proactiveLabel = document.getElementById('agentProactiveLabel');
  if (proactiveLabel) proactiveLabel.textContent = (agent.name || PI18n.t("2df7697dbb6128")) + PI18n.t("da5da204ae715a");
}

// ╔══════════════════════════════════════════════════════════════╗
// ║  模块 E2: 锁屏 (Lock Screen)                                ║
// ╚══════════════════════════════════════════════════════════════╝
