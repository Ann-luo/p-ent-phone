// ===== js/settings/settings.js — 设置页 + 记忆/配置导入导出 =====
// 阶段1拆分: 原 index.html 内联脚本第 6566-7002 行, 顺序与全局作用域不变。
// ====================================================================
//  Settings
// ====================================================================
function toggleSettings() {
  const overlay = document.getElementById('settingsOverlay');
  overlay.classList.toggle('show');
  if (overlay.classList.contains('show')) {
    updateAgentSelector();
    
    document.getElementById('personaInput').value = personaExtra;
    
    renderMemoryList();
    // Avatar preview
    var agent = getCurrentAgent();
    const prev = document.getElementById('bresAvatarPreview');
    if (bresProfile.avatar) {
      prev.innerHTML = (typeof pavatarHTML==='function'?pavatarHTML(bresProfile.avatar,agent.avatar||'🤖',64):'🤖');
    } else {
      prev.innerHTML = (typeof pavatarHTML==='function'?pavatarHTML(agent.avatar,'🤖',64):'🤖');
    }
    // Sync moments toggle
    const toggle = document.getElementById('autoMomentsToggle');
    toggle.classList.toggle('on', momentsConfig.autoEnabled);
    document.getElementById('intervalInput').value = momentsConfig.intervalMinutes;
    document.getElementById('intervalRow').style.display = momentsConfig.autoEnabled ? 'flex' : 'none';
    // Sync dark mode & proactive toggles
    document.getElementById('darkModeToggle').classList.toggle('on', darkMode);
    document.getElementById('proactiveToggle').classList.toggle('on', proactiveConfig.enabled);
    document.getElementById('autoCleanToggle').classList.toggle('on', momentsConfig.autoCleanEnabled !== false);
    document.getElementById('memAutoCleanToggle').classList.toggle('on', memoryConfig.autoCleanEnabled !== false);
    document.getElementById('diaryAutoToggle').classList.toggle('on', diaryConfig.enabled);
    document.getElementById('diaryFreqRow').style.display = diaryConfig.enabled ? 'flex' : 'none';
    document.getElementById('diaryFreqSelect').value = diaryConfig.frequency || 'medium';
    document.getElementById('diaryAutoCleanToggle').classList.toggle('on', diaryConfig.autoClean);
    document.getElementById('diaryCleanDays').value = diaryConfig.autoCleanDays;
    document.getElementById('topicTagsToggle').classList.toggle('on', topicTagsEnabled);
    // Quick replies
    document.getElementById('quickRepliesInput').value = quickReplies.join(', ');
    // Chat bg clear button
    const clearBtn = document.getElementById('clearChatBg');
    if (clearBtn && chatBg) clearBtn.style.display = 'inline';
    // Temperature & Top P sliders
    document.getElementById('tempSlider').value = temperature;
    document.getElementById('tempValDisplay').textContent = temperature;
    document.getElementById('topPSlider').value = topP;
    document.getElementById('topPValDisplay').textContent = topP;
    // Lock screen
    document.getElementById('lockEnableToggle').classList.toggle('on', lockConfig.enabled);
    document.getElementById('lockSettingsSection').style.display = lockConfig.enabled ? 'block' : 'none';
    if (lockConfig.enabled) {
      document.getElementById('lockModeSelect').value = lockConfig.mode || 'pin';
      document.getElementById('lockAutoMinutes').value = String(lockConfig.autoLockMinutes || 5);
      document.getElementById('lockQuestionInput').value = lockConfig.question || '';
      document.getElementById('lockPinInput').value = '';
      document.getElementById('lockAnswerInput').value = '';
      switchLockMode();
      if (lockConfig.wallpaper) {
        document.getElementById('clearLockBg').style.display = 'inline';
      }
    }
  }
}

function exportChat() {
  if (!messages.length) { showToast(PI18n.t("8b86f315927c56")); return; }
  var agentName = getAgentName();
  var roomName = getRoomName();
  var data = {
    exportTime: new Date().toISOString(),
    version: 2,
    agentName: agentName,
    agentId: activeAgentId,
    roomId: activeRoomId,
    roomName: roomName,
    userProfile,
    messages,
    msgReactions,
  };
  var json = JSON.stringify(data, null, 2);
  var label = agentName + (roomName !== '日常' ? '-' + roomName : '') + '-聊天备份-' + new Date().toISOString().slice(0, 10) + '.json';
  saveFileToDevice(label, json, 'application/json;charset=utf-8');
}

function importChat(input) {
  var file = input.files && input.files[0];
  if (!file) return;
  var reader = new FileReader();
  reader.onload = function(e) {
    try {
      var data = JSON.parse(e.target.result);
      if (!data.messages || !Array.isArray(data.messages)) throw new Error('格式错误');
      var count = data.messages.length;
      var existingIds = new Set(messages.map(function(m) { return m.id; }));
      var newMsgs = data.messages.filter(function(m) { return !existingIds.has(m.id); });
      messages = messages.concat(newMsgs).sort(function(a, b) { return a.time - b.time; });
      if (data.msgReactions) {
        for (var id in data.msgReactions) {
          if (!msgReactions[id]) msgReactions[id] = data.msgReactions[id];
        }
      }
      msgCountMorning = 0; msgCountNight = 0;
      invalidatePromptCache();
      saveData(); renderMessages();
      var roomInfo = data.roomName ? ' → 「' + data.roomName + '」' : '';
      showToast(PI18n.t("2a9010137d7ba1") + newMsgs.length + PI18n.t("99a2c2cf148cc2") + count + PI18n.t("f4e551a98c8505") + (count - newMsgs.length) + PI18n.t("fa4292252e4cc8") + roomInfo + ' 📥');
    } catch (err) {
      showToast(PI18n.t("5e60fed0211988"));
    }
  };
  reader.readAsText(file);
  input.value = '';
}

// ====================================================================
//  Per-agent Memory + Config Export/Import
// ====================================================================
function exportSummary() {
  if (!messages.length) { showToast(PI18n.t("94c14c9af6d98c")); return; }
  if (!apiKey) { showToast(PI18n.t("1f3d826c1cc642")); return; }
  showToast(PI18n.t("25823294a6b9e6"));
  var recent = messages.slice(-30).map(function(m) { return (m.role==='user'?(userProfile.name||'我'):getAgentName())+'：'+(m.text||''); }).join('\n');
  callDeepSeek('请用3-5句话总结以下对话的要点，用中文：\n\n' + recent).then(function(reply) {
    if (reply) {
      var text = '📝 对话摘要\n' + new Date().toLocaleDateString('zh-CN') + '\n' + '─'.repeat(20) + '\n' + reply + '\n' + '─'.repeat(20);
      saveFileToDevice('对话摘要_' + new Date().toISOString().slice(0,10) + '.txt', text, 'text/plain;charset=utf-8');
    } else { showToast(PI18n.t("82970688146ab9")); }
  }).catch(function() { showToast(PI18n.t("470f92db3d64db")); });
}

function getYearStats() {
  var totalMsgs = messages.length;
  var firstDate = messages[0] ? new Date(messages[0].time).toLocaleDateString('zh-CN') : 'N/A';
  var userMsgs = messages.filter(function(m){return m.role==='user';}).length;
  var aiMsgs = totalMsgs - userMsgs;
  var sentGifts = giftHistory.length;
  var bonuses = giftHistory.filter(function(g){return g.bonus;}).length;
  var redIn = transactions.filter(function(t){return t.type==='redpacket_in';}).length;
  var redOut = transactions.filter(function(t){return t.type==='redpacket_out';}).length;
  var lastMsg = messages.length ? new Date(messages[messages.length-1].time) : null;
  var lastTime = lastMsg ? lastMsg.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}) : 'N/A';
  return {totalMsgs:totalMsgs,firstDate:firstDate,userMsgs:userMsgs,aiMsgs:aiMsgs,sentGifts:sentGifts,bonuses:bonuses,redIn:redIn,redOut:redOut,lastTime:lastTime};
}
var topicTags = []; // [{tag, count}]
function showYearReport() {
  var s = getYearStats();
  var overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;z-index:99999;inset:0;background:rgba(0,0,0,.85);display:flex;align-items:center;justify-content:center;';
  overlay.onclick = function(e) { if (e.target === overlay) overlay.remove(); };
  var box = document.createElement('div');
  box.style.cssText = 'background:#fff;border-radius:16px;padding:24px;max-width:360px;width:90%;text-align:center;';
  box.innerHTML = '<b style="font-size:18px;">📊 ' + getRoomName() + " <!--pi:0fc2f7fbce4bfc-->· 年度报告<!--/pi--></b><div style=\"margin:16px 0;line-height:2;font-size:14px;text-align:left;\"><!--pi:206cd63d16f31d-->💬 总消息：<!--/pi--><b>" + s.totalMsgs + "</b> <!--pi:dbbf18d6d9b7f2-->条（我<!--/pi--> " + s.userMsgs + ' · AI ' + s.aiMsgs + "）<br><!--pi:1721a33e720f2f-->📅 从<!--/pi--> <b>" + s.firstDate + "</b> <!--pi:d2bb025a2e51c4-->开始<!--/pi--><br><!--pi:e63e44548bbe7b-->🕐 最晚聊到：<!--/pi--><b>" + s.lastTime + "</b><br><!--pi:5fee2b8d0df32d-->🎁 送出礼物：<!--/pi--><b>" + s.sentGifts + "</b> <!--pi:8b43be22ebb955-->次（暴击<!--/pi--> " + s.bonuses + "）<br><!--pi:7e8a2c43014de7-->🧧 收红包<!--/pi--> <b>" + s.redIn + "</b> <!--pi:8ae241ffe10021-->· 发红包<!--/pi--> <b>" + s.redOut + "</b></div><div style=\"font-size:12px;color:#999;margin-bottom:12px;\"><!--pi:8b0e3339eb52a9-->以上为「<!--/pi-->" + getRoomName() + "<!--pi:4df8c76c61d9f8-->」房间数据<!--/pi--></div><button onclick=\"this.closest('div[style]').parentElement.remove()\" style=\"width:100%;padding:10px;border-radius:10px;border:none;background:#07c160;color:#fff;font-size:14px;cursor:pointer;\"><!--pi:3fd47edce45b36-->关闭<!--/pi--></button>";
  overlay.appendChild(box);
  document.body.appendChild(overlay);
}
function renderTopicTags() {
  var container = document.getElementById('topicTagsCloud');
  if (!container) return;
  if (!topicTags.length) { container.innerHTML = ''; return; }
  var maxCount = Math.max.apply(null, topicTags.map(function(t){return t.count;}));
  container.replaceChildren();
  topicTags.forEach(function(t){
    var tag=String(t.tag||''), size=12+Math.round((t.count/maxCount)*10);
    var el=document.createElement('span');el.style.cssText='font-size:'+size+'px;background:var(--input-bg);padding:4px 10px;border-radius:14px;cursor:pointer;margin:2px';
    el.title=PI18n.t("c1354a02d91a9f");el.addEventListener('click',function(){topicTagClick(tag)});
    el.textContent='#'+(['玩耍','天气','时间','打闹','梦境','美食','闲聊','拌嘴'].includes(tag)?PI18n.s(tag):tag);
    var n=document.createElement('sup');n.textContent=String(t.count);el.appendChild(n);container.appendChild(el);
  });
}
function topicTagClick(tag) {
  document.getElementById('searchInput').value = tag;
  doSearch();
  switchPage('chat');
}
function maybeExtractTopicTags() {
  if (!topicTagsEnabled || !apiKey || messages.length < 20) return;
  if (_lastTagExtract && (Date.now() - _lastTagExtract) < 600000) return; // 10min throttle
  _lastTagExtract = Date.now();
  var recent = messages.slice(-30).map(function(m){return m.text||'';}).join(' ');
  callDeepSeek('分析以下对话，提取2-5个话题标签。要求：必须用简体中文（2-4个字），只提取有意义的话题如学习、美食、工作、旅行。不要英文、不要单字、不要数字。只返回JSON数组如["学习","美食"]：\n\n'+recent).then(function(reply){
    if (!reply) return;
    try{var tags=JSON.parse(reply);if(Array.isArray(tags)){tags.forEach(function(t){var e=topicTags.find(function(x){return x.tag===t;});if(e)e.count++;else topicTags.push({tag:t,count:1});});saveData();renderTopicTags();}}catch(e){}
  }).catch(function(){});
}
var _lastTagExtract = 0;
var topicTagsEnabled = true;
function toggleTopicTags() {
  topicTagsEnabled = !topicTagsEnabled;
  document.getElementById('topicTagsToggle').classList.toggle('on', topicTagsEnabled);
  saveData();
}

function exportMemoriesAndConfig() {
  if (!memoryStore.length && !diaryEntries.length) {
    showToast(PI18n.t("2096c3608f05f3")); return;
  }
  var agentName = getAgentName();
  var roomName = getRoomName();
  var data = {
    exportTime: new Date().toISOString(),
    version: 2,
    agentName: agentName,
    agentId: activeAgentId,
    roomId: activeRoomId,
    roomName: roomName,
    memoryStore: memoryStore,
    memoryConfig: memoryConfig,
    diaryConfig: diaryConfig,
    diaryEntries: diaryEntries,
    momentsConfig: momentsConfig,
    proactiveConfig: proactiveConfig,
    quickReplies: quickReplies,
    checkinData: checkinData,
    moodLog: moodLog,
    achievements: achievements,
    msgReactions: msgReactions,
  };
  var json = JSON.stringify(data, null, 2);
  var label = agentName + (roomName !== '日常' ? '-' + roomName : '') + '-记忆配置备份-' + new Date().toISOString().slice(0, 10) + '.json';
  saveFileToDevice(label, json, 'application/json;charset=utf-8');
}

function importMemoriesAndConfig(input) {
  var file = input.files && input.files[0];
  if (!file) return;
  var reader = new FileReader();
  reader.onload = function(e) {
    try {
      var data = JSON.parse(e.target.result);
      if (!data.version) throw new Error('格式错误');
      var imported = { mems: 0, diary: 0, other: 0 };

      // Merge memoryStore (dedup by id or key)
      if (Array.isArray(data.memoryStore)) {
        var existingIds = new Set(memoryStore.map(function(m) { return m.id; }));
        var existingKeys = new Set(memoryStore.map(function(m) { return m.key; }));
        data.memoryStore.forEach(function(m) {
          if (!existingIds.has(m.id) && !existingKeys.has(m.key)) {
            memoryStore.push(m);
            imported.mems++;
          }
        });
      }

      // Merge diary entries (dedup by id)
      if (Array.isArray(data.diaryEntries)) {
        var diaryIds = new Set(diaryEntries.map(function(d) { return d.id; }));
        data.diaryEntries.forEach(function(d) {
          if (!diaryIds.has(d.id)) {
            diaryEntries.push(d);
            imported.diary++;
          }
        });
      }

      // Merge configs
      if (data.memoryConfig && Object.keys(data.memoryConfig).length) {
        memoryConfig = Object.assign({}, memoryConfig, data.memoryConfig);
        imported.other++;
      }
      if (data.diaryConfig && Object.keys(data.diaryConfig).length) {
        diaryConfig = Object.assign({}, diaryConfig, data.diaryConfig);
        imported.other++;
      }
      if (data.momentsConfig && Object.keys(data.momentsConfig).length) {
        momentsConfig = Object.assign({}, momentsConfig, data.momentsConfig);
        imported.other++;
      }
      if (data.proactiveConfig && Object.keys(data.proactiveConfig).length) {
        proactiveConfig = Object.assign({}, proactiveConfig, data.proactiveConfig);
        imported.other++;
      }
      if (Array.isArray(data.quickReplies) && data.quickReplies.length) {
        var qrSet = new Set(quickReplies);
        data.quickReplies.forEach(function(q) { qrSet.add(q); });
        quickReplies = Array.from(qrSet);
        imported.other++;
      }
      if (data.moodLog && Object.keys(data.moodLog).length) {
        Object.assign(moodLog, data.moodLog);
        imported.other++;
      }
      if (data.achievements && Object.keys(data.achievements).length) {
        Object.assign(achievements, data.achievements);
        imported.other++;
      }
      if (data.msgReactions && Object.keys(data.msgReactions).length) {
        for (var id in data.msgReactions) {
          if (!msgReactions[id]) msgReactions[id] = data.msgReactions[id];
        }
        imported.other++;
      }
      if (data.checkinData && data.checkinData.streak) {
        checkinData = data.checkinData;
        imported.other++;
      }

      invalidatePromptCache();
      saveData();
      renderQuickReplies();
      renderMemoryList();
      renderMoodCalendar();
      renderAchievementSummary();
      showToast(PI18n.t("0e9b556da1b4e6") + imported.mems + PI18n.t("b38f25ba67b79c") + imported.diary + PI18n.t("3f4507e7339306") + imported.other + PI18n.t("a3ef274ffdfd68"));
    } catch (err) {
      showToast(PI18n.t("5e60fed0211988"));
    }
  };
  reader.readAsText(file);
  input.value = '';
}

function toggleDarkMode() {
  darkMode = !darkMode;
  document.getElementById('darkModeToggle').classList.toggle('on', darkMode);
  document.querySelector('.phone').classList.toggle('dark', darkMode);
  saveData();
}

function toggleProactive() {
  proactiveConfig.enabled = !proactiveConfig.enabled;
  document.getElementById('proactiveToggle').classList.toggle('on', proactiveConfig.enabled);
  if (proactiveConfig.enabled) {
    if (typeof showToast === 'function') showToast(PI18n.t("1d50cb97665892"));
    proactiveConfig.lastProactiveTime = 0;
    msgCountMorning = 0;
    msgCountNight = 0;
  }
  saveData();
}

function toggleAutoClean() {
  momentsConfig.autoCleanEnabled = !momentsConfig.autoCleanEnabled;
  document.getElementById('autoCleanToggle').classList.toggle('on', momentsConfig.autoCleanEnabled);
  saveData();
}

function toggleMemAutoClean() {
  memoryConfig.autoCleanEnabled = !memoryConfig.autoCleanEnabled;
  document.getElementById('memAutoCleanToggle').classList.toggle('on', memoryConfig.autoCleanEnabled);
  saveData();
}

function saveSettings() {
  
  personaExtra = document.getElementById('personaInput').value.trim();
  

  // Temperature & Top P
  temperature = parseFloat(document.getElementById('tempSlider').value) || 0.92;
  topP = parseFloat(document.getElementById('topPSlider').value) || 1.0;

  const interval = parseInt(document.getElementById('intervalInput').value) || 30;
  momentsConfig.intervalMinutes = Math.max(5, Math.min(480, interval));

  // Diary config
  const cleanDays = parseInt(document.getElementById('diaryCleanDays').value) || 30;
  diaryConfig.autoCleanDays = Math.max(7, Math.min(90, cleanDays));
  diaryConfig.frequency = document.getElementById('diaryFreqSelect').value;

  // Lock config
  if (lockConfig.enabled) {
    lockConfig.mode = document.getElementById('lockModeSelect').value;
    if (lockConfig.mode === 'pin') {
      var pinVal = document.getElementById('lockPinInput').value.trim();
      if (pinVal && pinVal.length >= 4 && pinVal.length <= 6 && /^\d+$/.test(pinVal)) {
        lockConfig.pinHash = hashPassword(pinVal); lockConfig.pinLen = pinVal.length; lockConfig.pin = '';
      }
      if (typeof _lsMigrate === 'function') _lsMigrate();
      if (!lockConfig.pinHash || (lockConfig.pinLen || 0) < 4) {
        showToast(PI18n.t("995aeac8dc258a"));
        return;
      }
      // 找回问题（可选但强烈建议：忘记 PIN 时答对才能重置）
      var qv = document.getElementById('lockQuestionInput').value.trim();
      var av = document.getElementById('lockAnswerInput').value.trim();
      if (qv) lockConfig.question = qv;
      if (av) { lockConfig.answerHash = hashPassword(av.toLowerCase()); lockConfig.answer = ''; }
    } else {
      lockConfig.question = document.getElementById('lockQuestionInput').value.trim();
      var ansVal = document.getElementById('lockAnswerInput').value.trim();
      if (ansVal) { lockConfig.answerHash = hashPassword(ansVal.toLowerCase()); lockConfig.answer = ''; }
      if (typeof _lsMigrate === 'function') _lsMigrate();
      if (!lockConfig.question || !lockConfig.answerHash) {
        showToast(PI18n.t("488c4b2f92e6e7"));
        return;
      }
    }
    lockConfig.autoLockMinutes = parseInt(document.getElementById('lockAutoMinutes').value) || 5;
  }

  // Quick replies
  const qrInput = document.getElementById('quickRepliesInput').value.trim();
  if (qrInput) {
    quickReplies = Array.from(new Set(qrInput.split(/[,，]/).map(s => s.trim().slice(0, 30)).filter(Boolean))).slice(0, 12);
  }
  renderQuickReplies();
  invalidatePromptCache();

  saveData();
  toggleSettings();
  // Start lock timer if lock was just enabled/configured
  if (lockConfig.enabled && !lockActive) {
    startLockTimer();
  }
  showToast(PI18n.t("2401bd8a4e2492"));
}

function toggleAutoMoments() {
  momentsConfig.autoEnabled = !momentsConfig.autoEnabled;
  const toggle = document.getElementById('autoMomentsToggle');
  toggle.classList.toggle('on', momentsConfig.autoEnabled);
  document.getElementById('intervalRow').style.display = momentsConfig.autoEnabled ? 'flex' : 'none';
  if (momentsConfig.autoEnabled) momentsConfig.lastAutoTime = 0; // reset to trigger next check
  // Also persist the current interval value
  const interval = parseInt(document.getElementById('intervalInput').value) || 30;
  momentsConfig.intervalMinutes = Math.max(5, Math.min(480, interval));
  saveData();
}

function renderMemoryList() {
  const container = document.getElementById('memoryList');
  if (!memoryStore.length) {
    container.innerHTML = "<div style=\"color:#999;font-size:13px;padding:8px 0;\"><!--pi:da6e057ac48b4a-->还没有记忆…跟她聊聊天吧 💕<!--/pi--></div>";
    return;
  }
  container.innerHTML = memoryStore.slice(-100).map(m => // 只渲染最近 100 条防卡，全量在宫殿
    `<div class="mem-item">
      <div class="k">${escHtml(m.key)}</div>
      <div class="v">${escHtml(m.value)}</div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-top:2px;">
        <span style="font-size:10px;color:#bbb;">${formatTime(m.time)}</span>
        <span style="font-size:14px;color:#ccc;cursor:pointer;padding:2px 6px;"
              onclick="event.stopPropagation();deleteMemory('${m.id}')" title="删除此记忆">✕</span>
      </div>
    </div>`
  ).join('');
  document.getElementById('memCountDisplay').textContent = memoryStore.length;
}

function escHtml(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}



