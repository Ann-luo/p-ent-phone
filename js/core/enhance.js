// ===== js/core/enhance.js — 语音 / 备份提醒 / 数据体检 / 游戏本地·云端 =====
// 常驻轻量模块（设置页与聊天输入区要用）。全部开关默认关、用户自填 API；
// 模型/设备不支持就降级提示，不白屏、不偷偷烧 API。
(function () {
  'use strict';
  var KEY = 'pent_enhance_cfg';
  var DEF = {
    ttsOn: false, ttsMode: 'system', ttsBase: '', ttsKey: '', ttsModel: 'tts-1', ttsVoice: 'alloy',
    sttOn: false, sttMode: 'system', sttBase: '', sttKey: '', sttModel: 'whisper-1',
    backupRemindOn: true, backupDays: 7, lastBackupAt: 0, lastRemindAt: 0,
    gameCloud: false, sysNotifyOn: true
  };
  function _vault() {
    return (typeof PKeyVault !== 'undefined' && PKeyVault.available()) ? PKeyVault : null;
  }
  function cfg() {
    var c = {};
    try { c = PStore.ls.getJSON(KEY, {}) || {}; } catch (e) {}
    var o = {}; for (var k in DEF) o[k] = c[k] !== undefined ? c[k] : DEF[k];
    var v = _vault();
    if (v) {
      if (!o.ttsKey) o.ttsKey = v.get('voice:ttsKey') || '';
      if (!o.sttKey) o.sttKey = v.get('voice:sttKey') || '';
    }
    return o;
  }
  function saveCfg(patch) {
    var c = cfg(); for (var k in patch) c[k] = patch[k];
    var toSave = {}; for (var k2 in c) toSave[k2] = c[k2];
    var v = _vault();
    if (v && !v.tokenReady()) {
      // token 还没注入: 密钥字段保持 ls 原样, 防空值覆盖旧明文
      var _old = {};
      try { _old = PStore.ls.getJSON(KEY, {}) || {}; } catch (e) {}
      toSave.ttsKey = _old.ttsKey || ''; toSave.sttKey = _old.sttKey || '';
    } else if (v) {
      // 第6步: 语音 Key 进系统密钥库, 落盘清空(写失败保留明文兜底)
      ['ttsKey', 'sttKey'].forEach(function (f) {
        if (!c[f]) v.remove('voice:' + f);
        else if (v.set('voice:' + f, c[f])) toSave[f] = '';
      });
    }
    try { PStore.ls.setJSON(KEY, toSave); } catch (e) {}
    return c;
  }
  function toast(t) { if (typeof showToast === 'function') showToast(t); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  window.penhCfg = cfg;
  window.penhSave = saveCfg;

  // ── TTS 朗读 ──────────────────────────────────────────────
  var _audio = null;
  function cleanForSpeech(t) {
    return String(t || '').replace(/\[动作[:：][^\]]*\]/g, '').replace(/[*#`>]/g, '')
      .replace(/\s+/g, ' ').trim().slice(0, 600);
  }
  window.penhSpeak = async function (text, force) {
    var c = cfg(); if (!c.ttsOn && !force) return false;
    var t = cleanForSpeech(text); if (!t) return false;
    if (c.ttsMode === 'api') {
      if (!c.ttsBase || !c.ttsKey) { toast(PI18n.t("73ed75d96d0137")); return false; }
      try {
        var resp = await fetch(String(c.ttsBase).replace(/\/+$/, '') + '/audio/speech', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.ttsKey },
          body: JSON.stringify({ model: c.ttsModel || 'tts-1', input: t, voice: c.ttsVoice || 'alloy' })
        });
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        var blob = await resp.blob();
        if (_audio) { try { _audio.pause(); } catch (e) {} }
        _audio = new Audio(URL.createObjectURL(blob));
        await _audio.play();
        return true;
      } catch (e) {
        toast(PI18n.t("52a140fecf7ca8") + (e.message || PI18n.t("88c035ff99b670")) + PI18n.t("f7157de71fa94a"));
        return false;
      }
    }
    if (!('speechSynthesis' in window)) { toast(PI18n.t("7bf7cff0004647")); return false; }
    try {
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(t);
      u.lang = 'zh-CN'; u.rate = 1.02;
      speechSynthesis.speak(u);
      return true;
    } catch (e) { toast(PI18n.t("4679222e354449")); return false; }
  };
  window.penhStopSpeak = function () {
    try { if ('speechSynthesis' in window) speechSynthesis.cancel(); } catch (e) {}
    if (_audio) { try { _audio.pause(); } catch (e) {} }
  };
  // 新 AI 回复自动朗读：只读新到的，不读历史（开机先记下最后一条）
  var _lastSpokenId = null, _speakInit = false;
  setInterval(function () {
    try {
      if (typeof messages === 'undefined' || !Array.isArray(messages) || !messages.length) return;
      var m = messages[messages.length - 1];
      if (!_speakInit) { _speakInit = true; _lastSpokenId = m.id; return; }
      if (!m || m.id === _lastSpokenId) return;
      _lastSpokenId = m.id;
      if (m.role !== 'user' && m.text && !document.hidden && cfg().ttsOn) window.penhSpeak(m.text); // 后台不朗读、不白解析配置
    } catch (e) {}
  }, 1500);

  // ── 语音输入 ──────────────────────────────────────────────
  var _rec = null, _recChunks = [], _recStream = null, _recog = null;
  function setMicLabel(txt) { var b = document.getElementById('penhMicBtn'); if (b) b.textContent = txt; }
  function fillInput(t) {
    var inp = document.getElementById('msgInput');
    if (inp && t) { inp.value = (inp.value ? inp.value + ' ' : '') + t; if (typeof window.pmsgAutoResize === 'function') window.pmsgAutoResize(); inp.focus(); }
  }
  window.penhMic = async function () {
    var c = cfg();
    if (!c.sttOn) { toast(PI18n.t("422d63c5569edf")); return; }
    // 录音中再点 = 停止并识别（API 模式）
    if (_rec && _rec.state === 'recording') { _rec.stop(); return; }
    if (_recog) { try { _recog.stop(); } catch (e) {} _recog = null; setMicLabel('🎙️'); return; }
    if (c.sttMode === 'api') {
      if (!c.sttBase || !c.sttKey) { toast(PI18n.t("74f19cb8eb395b")); return; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
        toast(PI18n.t("35a8ef172ec4d8")); return;
      }
      try {
        _recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (e) { toast(PI18n.t("bce72c445d2591")); return; }
      _recChunks = [];
      _rec = new MediaRecorder(_recStream);
      _rec.ondataavailable = function (e) { if (e.data && e.data.size) _recChunks.push(e.data); };
      _rec.onstop = async function () {
        setMicLabel('🎙️');
        try { _recStream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (e) {}
        var blob = new Blob(_recChunks, { type: _rec.mimeType || 'audio/webm' });
        _rec = null;
        if (!blob.size) { toast(PI18n.t("80af6eec64a098")); return; }
        toast(PI18n.t("4b2b56d63cf22b"));
        try {
          var fd = new FormData();
          fd.append('file', blob, 'voice.webm');
          fd.append('model', c.sttModel || 'whisper-1');
          var resp = await fetch(String(c.sttBase).replace(/\/+$/, '') + '/audio/transcriptions', {
            method: 'POST', headers: { 'Authorization': 'Bearer ' + c.sttKey }, body: fd
          });
          if (!resp.ok) throw new Error('HTTP ' + resp.status);
          var data = await resp.json();
          if (data && data.text) { fillInput(String(data.text).trim()); toast(PI18n.t("9631bf8b4f0c53")); }
          else toast(PI18n.t("36938ca617cd35"));
        } catch (e) { toast(PI18n.t("90f9d4059d2bf2") + (e.message || PI18n.t("88c035ff99b670")) + '）'); }
      };
      _rec.start();
      setMicLabel('⏹️');
      toast(PI18n.t("641dcbec0cc089"));
      return;
    }
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast(PI18n.t("3344bd457e0843")); return; }
    try {
      _recog = new SR();
      _recog.lang = 'zh-CN'; _recog.interimResults = false;
      _recog.onresult = function (e) {
        var t = e.results && e.results[0] && e.results[0][0] && e.results[0][0].transcript;
        if (t) fillInput(String(t).trim());
      };
      _recog.onerror = function () { toast(PI18n.t("f064ef2df702a2")); _recog = null; setMicLabel('🎙️'); };
      _recog.onend = function () { _recog = null; setMicLabel('🎙️'); };
      _recog.start(); setMicLabel('⏹️'); toast(PI18n.t("69f1acf833e0ce"));
    } catch (e) { toast(PI18n.t("ac5bb7fc963f54")); _recog = null; }
  };

  // ── 备份自动提醒 ──────────────────────────────────────────
  window.penhMarkBackup = function () { saveCfg({ lastBackupAt: Date.now() }); };
  function checkBackupRemind() {
    try {
      var c = cfg();
      if (!c.backupRemindOn) return;
      var now = Date.now(), days = Math.max(1, c.backupDays || 7);
      var base = c.lastBackupAt || 0;
      if (base && now - base < days * 86400000) return;
      if (now - (c.lastRemindAt || 0) < 86400000) return; // 一天最多提醒一次
      saveCfg({ lastRemindAt: now });
      if (typeof pnotify === 'function') {
        pnotify({ title: PI18n.t("139f7d43dff8ac"),
          text: base ? (PI18n.t("e0e47e0428d249") + Math.floor((now - base) / 86400000) + PI18n.t("475a9042a7e35e"))
                     : PI18n.t("7bf0e06c4be689"),
          icon: '💾', sys: true, target: 'paSettings' });
      }
    } catch (e) {}
  }
  setTimeout(checkBackupRemind, 8000);
  setInterval(checkBackupRemind, 3600000);
  window.penhCheckBackupRemind = checkBackupRemind;

  // ── 数据体检 ──────────────────────────────────────────────
  function fmtBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(2) + ' MB';
  }
  window.penhHealthCheck = async function () {
    var rows = [], issues = [];
    // localStorage
    var lsKeys = [], lsBytes = 0, badJson = 0;
    try {
      lsKeys = PStore.ls.keys();
      lsKeys.forEach(function (k) {
        var v = PStore.ls.getRaw(k) || '';
        lsBytes += (k.length + v.length) * 2;
        if (/^(pent_|bles_|rooms_)/.test(k) && v && (v[0] === '{' || v[0] === '[')) {
          try { JSON.parse(v); } catch (e) { badJson++; issues.push('本地键 ' + k + ' 的 JSON 已损坏'); }
        }
      });
    } catch (e) { issues.push('localStorage 读取失败'); }
    rows.push(['本地设置 (localStorage)', lsKeys.length + ' 个键 · 约 ' + fmtBytes(lsBytes) + (lsBytes > 4 * 1048576 ? '（接近上限，建议导出备份后清理）' : '')]);
    if (lsBytes > 4 * 1048576) issues.push('localStorage 接近浏览器上限，可能保存失败');
    // IndexedDB
    var idbRows = [], idbBytes = 0, msgTotal = 0, memTotal = 0;
    try {
      var all = await PStore.idb.all();
      var byKind = {};
      (all || []).forEach(function (it) {
        if (!it || !it.key) return;
        var s = '';
        try { s = JSON.stringify(it.value) || ''; } catch (e) { issues.push('数据 ' + it.key + ' 无法序列化'); }
        idbBytes += s.length * 2;
        var kind = it.key.indexOf('room_') === 0 ? '聊天房间' :
          it.key.indexOf('agent_') === 0 ? '角色数据' :
          it.key === 'pent_photos' ? '相册' : it.key === 'pent_files' ? '文件' :
          it.key === 'pent_music' ? '音乐' : it.key === 'global_settings' ? '模型渠道设置' : '其他';
        byKind[kind] = byKind[kind] || { n: 0, bytes: 0 };
        byKind[kind].n++; byKind[kind].bytes += s.length * 2;
        if (it.value && Array.isArray(it.value.messages)) {
          msgTotal += it.value.messages.length;
          // 长对话提示：渲染已分页不会卡，但整表存一条记录，太长建议备份/开新话题
          if (it.value.messages.length > 5000 || s.length * 2 > 8 * 1048576) {
            issues.push('有个话题已经 ' + it.value.messages.length + ' 条消息（约 ' + fmtBytes(s.length * 2) + '），建议导出备份，并考虑开新话题接着聊（旧记录不会被删）');
          }
          var seen = {}, dup = 0;
          it.value.messages.forEach(function (m) { if (m && m.id) { if (seen[m.id]) dup++; seen[m.id] = 1; } });
          if (dup) issues.push(it.key + ' 有 ' + dup + ' 条重复消息 id');
        }
      });
      Object.keys(byKind).forEach(function (k) {
        idbRows.push([k, byKind[k].n + ' 项 · 约 ' + fmtBytes(byKind[k].bytes)]);
      });
    } catch (e) { issues.push('IndexedDB 读取失败：' + (e.message || e)); }
    rows.push(['大数据库 (IndexedDB)', '约 ' + fmtBytes(idbBytes)]);
    idbRows.forEach(function (r) { rows.push(['　· ' + r[0], r[1]]); });
    rows.push(['聊天消息总数', msgTotal + ' 条（长对话已分页渲染，首屏 120 条、上滑每次加载 100 条）']);
    try {
      if (navigator.storage && navigator.storage.estimate) {
        var est = await navigator.storage.estimate();
        if (est && est.quota) rows.push(['浏览器存储配额', '已用约 ' + fmtBytes(est.usage || 0) + ' / 上限约 ' + fmtBytes(est.quota)]);
      }
    } catch (e) {}
    // 记忆宫殿（localStorage pent_mem3_<房间>::<话题>，值是记忆数组）
    // 注意同前缀还有非数组的标记/游标键，不是记忆数据，不能误报：
    // pent_mem3_migrated_<agent>（旧版迁移标记）、pent_mem3_extract_<conv>（提炼游标）
    var _memMaxTopic = 0;
    try {
      PStore.ls.keys('pent_mem3_').forEach(function (k) {
        var rest = k.slice('pent_mem3_'.length);
        if (rest.indexOf('migrated_') === 0 || rest.indexOf('extract_') === 0) return;
        if (rest.indexOf('::') < 0) return; // 无房间::话题分隔的不是记忆列表键
        var list = PStore.ls.getJSON(k, []);
        if (Array.isArray(list)) { memTotal += list.length; if (list.length > _memMaxTopic) _memMaxTopic = list.length; }
        else issues.push('记忆 ' + k + ' 格式异常');
      });
    } catch (e) {}
    rows.push(['长期记忆条数', memTotal + ' 条（记忆宫殿每话题软上限 8000 条，按价值保留）']);
    if (typeof _memMaxTopic !== 'undefined' && _memMaxTopic > 6400) issues.push('有个话题记忆已 ' + _memMaxTopic + ' 条，接近 8000 条软上限，建议导出备份（超了会按价值保留重要的）');
    try {
      var _mc = (typeof moments !== 'undefined' && Array.isArray(moments)) ? moments.length : 0;
      var _dc = (typeof diaryEntries !== 'undefined' && Array.isArray(diaryEntries)) ? diaryEntries.length : 0;
      rows.push(['朋友圈 / 日记（当前话题）', _mc + ' 条 / ' + _dc + ' 篇（分页渲染，长期保存）']);
      if (_dc > 16000) issues.push('日记已 ' + _dc + ' 篇，接近 20000 篇软上限，建议导出备份');
      if (_mc > 16000) issues.push('朋友圈已 ' + _mc + ' 条，接近 20000 条软上限，建议导出备份');
    } catch (e) {}
    // 渠道配置完整性（不显示 Key 内容）
    try {
      if (typeof pgetActive === 'function') {
        var p = pgetActive();
        if (!p || !p.baseUrl || !p.apiKey) issues.push('当前模型渠道还没填完整（Base URL / Key），AI 功能不可用');
        else rows.push(['模型渠道', '已配置（' + (p.name || '未命名') + '）']);
      }
    } catch (e) {}
    var c = cfg();
    rows.push(['上次备份', c.lastBackupAt ? new Date(c.lastBackupAt).toLocaleString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN') : '从未导出过']);
    if (!c.lastBackupAt) issues.push('从未导出备份，建议现在导出一份');
    return { rows: rows, issues: issues, ok: issues.length === 0 };
  };
  window.penhHealthUI = async function () {
    var el = document.getElementById('penhHealthOut');
    if (el) el.innerHTML = "<div style=\"font-size:13px;opacity:.75;padding:6px 2px\"><!--pi:0e7c9643c48195-->🩺 体检中…<!--/pi--></div>";
    var r = await window.penhHealthCheck();
    var h = '<div style="font-size:13.5px;line-height:1.9;padding:4px 2px">' +
      '<b>' + (r.ok ? PI18n.t("fbb2f9dee45292") : PI18n.t("61a825d1a7006e") + r.issues.length + PI18n.t("9da972d159ba18")) + '</b><br>' +
      r.rows.map(function (x) { return esc(x[0]) + '：' + esc(x[1]); }).join('<br>');
    if (r.issues.length) {
      h += "<br><b style=\"color:#d94f4f\"><!--pi:d3918267e03c83-->问题：<!--/pi--></b><br>" +
        r.issues.map(function (x) { return '· ' + esc(x); }).join('<br>');
    }
    h += '</div>';
    if (el) el.innerHTML = h;
    return r;
  };

  // ── 游戏本地 / 云端 ───────────────────────────────────────
  window.penhGameCloud = function () { return !!cfg().gameCloud; };
  // 云端对战统一入口：没开云端/没配渠道/失败都返回 null，游戏降级本地算法（没网也能玩）
  window.penhGameAsk = async function (system, user, maxTokens) {
    if (!cfg().gameCloud) return null;
    if (typeof pchatCompletion !== 'function' || typeof pgetActive !== 'function') return null;
    var p = pgetActive();
    if (!p || !p.baseUrl || !p.apiKey) return null;
    try {
      var t = await pchatCompletion([
        { role: 'system', content: system },
        { role: 'user', content: user }
      ], { stream: false, temperature: 0.7, maxTokens: maxTokens || 120 });
      t = String(t || '').trim();
      return t || null;
    } catch (e) { return null; }
  };
  window.penhGameNote = function (text) {
    try {
      if (typeof pmemNote === 'function' && typeof pmemCurrentConv === 'function') {
        pmemNote(pmemCurrentConv(), text, 4);
      }
    } catch (e) {}
  };

  // ── 设置页区块（apps/settings.js 的 prSettings 调用） ──────
  function inp(id, val, ph, type) {
    return '<input id="' + id + '" type="' + (type || 'text') + '" value="' + esc(val) + '" placeholder="' + esc(PI18n.s(ph)) +
      '" autocapitalize="off" autocorrect="off" style="width:100%;padding:10px 12px;border-radius:11px;border:1px solid var(--line,#ccc);background:var(--cream-card,#fff);color:var(--ink,#333);font-size:13.5px;box-sizing:border-box;margin-bottom:7px">';
  }
  function sw(id, on, title, desc) { title=PI18n.s(title);desc=PI18n.s(desc);
    return '<label style="display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid var(--line,#ddd);border-radius:12px;margin-bottom:8px;cursor:pointer">' +
      '<input type="checkbox" ' + (on ? 'checked' : '') + ' onchange="penhSet(\'' + id + '\',this.checked)" style="width:20px;height:20px;margin-top:2px">' +
      '<span><b>' + title + '</b><br><span style="font-size:12.5px;opacity:.78">' + desc + '</span></span></label>';
  }
  function modeSel(id, val) {
    return '<select onchange="penhSet(\'' + id + '\',this.value)" style="width:100%;padding:10px 12px;border-radius:11px;border:1px solid var(--line,#ccc);background:var(--cream-card,#fff);color:var(--ink,#333);font-size:13.5px;margin-bottom:7px">' +
      '<option value="system"' + (val === 'system' ? ' selected' : '') + "><!--pi:cff2278e1fa42b-->系统自带（免费，设备不支持会提示）<!--/pi--></option>" +
      '<option value="api"' + (val === 'api' ? ' selected' : '') + "><!--pi:df91c06b8f9f82-->自填 API（OpenAI 兼容格式）<!--/pi--></option></select>";
  }
  window.penhSettingsHTML = function () {
    var c = cfg();
    var h = '';
    h += (typeof PUI !== 'undefined' && PUI.sectionTitle) ? PUI.sectionTitle(PI18n.t("03dac427595b98")) : "<div style=\"font-weight:700;margin:12px 0 8px\"><!--pi:03dac427595b98-->🔊 语音<!--/pi--></div>";
    h += sw('ttsOn', c.ttsOn, PI18n.t("2005ada41000d3"), PI18n.t("731ee4d606e124"));
    h += modeSel('ttsMode', c.ttsMode);
    h += inp('penhTtsBase', c.ttsBase, PI18n.t("a33ae34974c693"));
    h += inp('penhTtsKey', c.ttsKey, 'TTS API Key', 'password');
    h += inp('penhTtsModel', c.ttsModel, PI18n.t("490714d0accd9a"));
    h += inp('penhTtsVoice', c.ttsVoice, PI18n.t("e45ed1d71282e7"));
    h += "<button class=\"pent-btn\" style=\"width:100%;margin-bottom:10px\" onclick=\"penhSaveVoice();penhSpeakTest()\"><!--pi:ee4869d0dcb376-->🔊 保存并试听<!--/pi--></button>";
    h += sw('sttOn', c.sttOn, PI18n.t("2fdc91e671fde5"), PI18n.t("0914743c2a471a"));
    h += modeSel('sttMode', c.sttMode);
    h += inp('penhSttBase', c.sttBase, PI18n.t("054d742b897c99"));
    h += inp('penhSttKey', c.sttKey, PI18n.t("d9c50199c0e934"), 'password');
    h += inp('penhSttModel', c.sttModel, PI18n.t("8e4f570fe1ab23"));
    h += "<button class=\"pent-btn\" style=\"width:100%;margin-bottom:6px\" onclick=\"penhSaveVoice()\"><!--pi:f10838c8944f13-->💾 保存语音设置<!--/pi--></button>";
    h += (typeof PUI !== 'undefined' && PUI.sectionTitle) ? PUI.sectionTitle(PI18n.t("b34137ccb4c0e9")) : "<div style=\"font-weight:700;margin:12px 0 8px\"><!--pi:b34137ccb4c0e9-->🎮 游戏对战<!--/pi--></div>";
    h += sw('gameCloud', c.gameCloud, PI18n.t("6b36db107f7b39"),
      PI18n.t("5a8d1313759c0e"));
    if (typeof pmemVecSettingsHTML === 'function') h += pmemVecSettingsHTML();
    h += window.penhNotifySettingsHTML();
    h += window.penhAppLockSettingsHTML();
    if (typeof window.pwlSettingsHTML === 'function') h += window.pwlSettingsHTML();
    h += (typeof PUI !== 'undefined' && PUI.sectionTitle) ? PUI.sectionTitle(PI18n.t("4b847e6e7f5efb")) : "<div style=\"font-weight:700;margin:12px 0 8px\"><!--pi:4b847e6e7f5efb-->🩺 数据体检与备份提醒<!--/pi--></div>";
    h += sw('backupRemindOn', c.backupRemindOn, PI18n.t("d78fb3310507ff"), PI18n.t("6e6312962dc68f") +
      (c.lastBackupAt ? new Date(c.lastBackupAt).toLocaleDateString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN') : PI18n.t("5594f4797ae55d")));
    h += "<div style=\"display:flex;gap:8px;align-items:center;margin-bottom:8px\"><span style=\"font-size:13px;opacity:.8\"><!--pi:d8b82d5765fa2f-->每<!--/pi--></span>" +
      '<input id="penhBackupDays" type="number" min="1" max="90" value="' + (c.backupDays || 7) + '" style="width:70px;padding:9px;border-radius:10px;border:1px solid var(--line,#ccc);background:var(--cream-card,#fff);color:var(--ink,#333);text-align:center">' +
      "<span style=\"font-size:13px;opacity:.8\"><!--pi:6f7f4626787395-->天提醒<!--/pi--></span>" +
      "<button class=\"pent-btn\" style=\"flex:1\" onclick=\"penhSaveBackupDays()\"><!--pi:a3030bf8f16dc6-->保存<!--/pi--></button></div>";
    h += "<button class=\"pent-btn\" style=\"width:100%\" onclick=\"penhHealthUI()\"><!--pi:ccf4f2e148ddca-->🩺 开始数据体检<!--/pi--></button>";
    h += '<div id="penhHealthOut"></div>';
    return h;
  };
  window.penhSet = function (id, val) {
    var patch = {}; patch[id] = val; saveCfg(patch);
    if (id === 'ttsOn' && !val) window.penhStopSpeak();
    if (id === 'gameCloud') toast(val ? PI18n.t("061374110fb0e0") : PI18n.t("44d74d2d48872a"));
  };
  window.penhSaveVoice = function () {
    function v(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }
    saveCfg({
      ttsBase: v('penhTtsBase'), ttsKey: v('penhTtsKey'),
      ttsModel: v('penhTtsModel') || 'tts-1', ttsVoice: v('penhTtsVoice') || 'alloy',
      sttBase: v('penhSttBase'), sttKey: v('penhSttKey'), sttModel: v('penhSttModel') || 'whisper-1'
    });
    toast(PI18n.t("2157b3c5a206d1"));
  };
  window.penhSpeakTest = function () {
    var c = cfg();
    if (!c.ttsOn) { saveCfg({ ttsOn: true }); toast(PI18n.t("61142be9a2989d")); }
    window.penhSpeak('你好呀，我是你的小手机，朗读测试成功。');
  };
  window.penhSaveBackupDays = function () {
    var e = document.getElementById('penhBackupDays');
    var d = Math.max(1, Math.min(90, parseInt(e && e.value, 10) || 7));
    saveCfg({ backupDays: d });
    toast(PI18n.t("5031081b3701f0") + d + PI18n.t("3972e7790e209d"));
  };

  // ── 系统通知（安卓13+ 运行时权限，锁屏可见，点通知进对应位置） ──
  window.penhSysNotify = function (title, text, target) {
    try {
      if (!cfg().sysNotifyOn) return false;
      if (typeof PentNative === 'undefined' || !PentNative.notify) return false;
      return !!PentNative.notify(window.__pentBridgeToken || '', String(title || 'p-ent-phone'), String(text || ''), String(target || ''));
    } catch (e) { return false; }
  };
  window.penhNotifyPerm = function () {
    try {
      if (typeof PentNative !== 'undefined' && PentNative.requestNotificationPermission) {
        PentNative.requestNotificationPermission(window.__pentBridgeToken || '');
        toast(PI18n.t("bc111cdac79cc5"));
        setTimeout(function () { if (typeof prSettings === 'function') prSettings(); }, 1200);
        return;
      }
    } catch (e) {}
    toast(PI18n.t("115e6061b8015c"));
  };
  window.penhNotifySettingsHTML = function () {
    var c = cfg();
    var granted = null;
    try {
      if (typeof PentNative !== 'undefined' && PentNative.hasNotificationPermission) {
        granted = !!PentNative.hasNotificationPermission(window.__pentBridgeToken || '');
      }
    } catch (e) {}
    var h = (typeof PUI !== 'undefined' && PUI.sectionTitle) ? PUI.sectionTitle(PI18n.t("b223d7375abb31"))
      : "<div style=\"font-weight:700;margin:12px 0 8px\"><!--pi:b223d7375abb31-->🔔 系统通知<!--/pi--></div>";
    h += sw('sysNotifyOn', c.sysNotifyOn, PI18n.t("94b7513eaddb2f"),
      PI18n.t("72c55f93545986") +
      (granted === null ? PI18n.t("ec0665f761227a") : granted ? PI18n.t("6e52ad16386e6a") : PI18n.t("fd41ad6cbd70a2")));
    h += "<button class=\"pent-btn\" style=\"width:100%;margin-bottom:6px\" onclick=\"penhNotifyPerm()\"><!--pi:83c83afba1cb33-->🔔 申请通知权限<!--/pi--></button>" +
      "<button class=\"pent-btn\" style=\"width:100%;margin-bottom:6px\" onclick=\"penhSysNotify('🔔 测试通知','点我会进小屋','paCottage')||showToast('系统通知没发出去：先开开关并授权')\"><!--pi:516c80edffb36d-->📨 发一条测试通知<!--/pi--></button>";
    return h;
  };
  // pnotify 钩子：后台时（或标了 sys 的）同步弹系统通知
  function hookPnotify() {
    if (typeof window.pnotify !== 'function' || window.pnotify._penhHooked) return;
    var orig = window.pnotify;
    window.pnotify = function (o) {
      var r = orig(o);
      try {
        if (o && o.silent !== true && (document.hidden || o.sys)) {
          window.penhSysNotify(((o.icon && String(o.icon).indexOf('<') < 0) ? o.icon + ' ' : '') + (o.title || ''), o.text || '', o.target || '');
        }
      } catch (e) {}
      return r;
    };
    window.pnotify._penhHooked = true;
  }
  window.addEventListener('load', hookPnotify);
  var _hookNotifyIv = setInterval(function () { hookPnotify();
    if (window.pnotify && window.pnotify._penhHooked) clearInterval(_hookNotifyIv); }, 3000); // 挂上就停轮询

  // ── AI 应用锁：AI 来锁，不是人锁 ─────────────────────────────
  // 每话题独立：用户决定是否给 AI 锁应用权限 + 勾选哪些应用 AI 可以锁；
  // 系统/关键入口默认不可锁（聊天/设置/通知/相机），运行时也拦截。
  // AI 在回复里用 [LOCK]应用名|理由[/LOCK] / [UNLOCK]应用名[/UNLOCK] 触发。
  // 界限防冲突/重复/死机：状态机幂等（已锁再锁=无操作）、同回复同应用
  // 首个动作胜出、单回复最多 2 个动作、全局冷却 20 秒、单应用切换冷却
  // 60 秒、同时最多锁 5 个、单次最长 2 小时自动释放、用户随时强制解锁
  // 或关权限（一关全清），永远锁不死主人。
  var NON_LOCKABLE = { phone: '聊天（对话框）', paSettings: '设置', paNotify: '通知中心', camera: '相机', paWorldbook: '世界书（系统应用）', paMcp: 'MCP 工具（系统应用）' };
  window.PENH_NON_LOCKABLE = NON_LOCKABLE;
  function customLockInfo(appId) {
    try { return typeof pcustomFindLockable === 'function' ? pcustomFindLockable(appId) : null; } catch (e) { return null; }
  }
  function isCustomAppId(appId) { return appId === 'paCustom' || String(appId || '').indexOf('pcustom_') === 0 || String(appId || '').indexOf('pcustomw_') === 0; }
  function dynamicNonLockable(appId) {
    if (NON_LOCKABLE[appId] || appId === 'paCustom') return true;
    var info = customLockInfo(appId);
    return !!(info && !info.aiLockable);
  }
  // 不可卸载：系统应用 + 商店（重装入口）+ 记忆宫殿；小屋可卸载。
  var NON_UNINSTALLABLE = { phone: '聊天（对话框）', paSettings: '设置', paNotify: '通知中心', camera: '相机', paStore: '商店（重装入口）', paMemory: '记忆宫殿', paWorldbook: '世界书（系统应用）', paMcp: 'MCP 工具（系统应用）' };
  window.PENH_NON_UNINSTALLABLE = NON_UNINSTALLABLE;
  var LOCK_LIMITS = { perReply: 2, globalCooldownMs: 20000, appCooldownMs: 60000, maxLocked: 5, maxDurationMs: 2 * 3600 * 1000 };
  function lockKey(agentId, roomId) {
    var a = agentId || (typeof activeAgentId !== 'undefined' && activeAgentId) || 'default';
    var r = roomId || (typeof activeRoomId !== 'undefined' && activeRoomId) || 'default';
    return 'pent_applock_' + a + '_' + r;
  }
  function lockCfg(agentId, roomId) {
    var d = { aiEnabled: false, allow: {}, locked: {}, uninstallEnabled: false, allowUninstall: {}, lastActionAt: 0, lastToggle: {} };
    try {
      var v = PStore.ls.getJSON(lockKey(agentId, roomId), null);
      if (v && typeof v === 'object') {
        if (v.aiEnabled !== undefined || v.allow !== undefined) {
          for (var k in d) if (v[k] !== undefined) d[k] = v[k];
        } else if (v.enabled !== undefined || v.apps !== undefined) {
          // 旧版人锁迁移：旧开关→AI 权限，旧上锁清单→允许 AI 锁清单；
          // 密码/图案作废，迁移后默认无应用被锁（AI 重新锁才算）。
          d.aiEnabled = !!v.enabled;
          d.allow = (v.apps && typeof v.apps === 'object') ? v.apps : {};
        }
      }
    } catch (e) {}
    ['allow','allowUninstall','locked','lastToggle'].forEach(function (k) {
      if (!d[k] || typeof d[k] !== 'object' || Array.isArray(d[k])) d[k] = {};
    });
    for (var id in NON_LOCKABLE) { delete d.allow[id]; delete d.locked[id]; }
    Object.keys(d.allow).concat(Object.keys(d.locked)).forEach(function (cid) {
      if (dynamicNonLockable(cid)) { delete d.allow[cid]; delete d.locked[cid]; }
    });
    Object.keys(d.allowUninstall).forEach(function (cid) { if (isCustomAppId(cid)) delete d.allowUninstall[cid]; });
    for (var uid in NON_UNINSTALLABLE) { delete d.allowUninstall[uid]; }
    // 过期自动释放（状态机自愈，防 AI 忘了开锁把应用永久锁住）
    var now = Date.now(), changed = false;
    for (var lid in d.locked) {
      var ent = d.locked[lid];
      if (!ent || typeof ent !== 'object' || !ent.until || ent.until <= now) { delete d.locked[lid]; changed = true; }
    }
    if (changed) { try { PStore.ls.setJSON(lockKey(agentId, roomId), d); } catch (e) {} }
    return d;
  }
  function saveLockCfg(patch, agentId, roomId) {
    var c = lockCfg(agentId, roomId); for (var k in patch) c[k] = patch[k];
    // 回读校验：写失败不许静默吞掉，否则勾选看似勾上、重进设置又没了
    try {
      PStore.ls.setJSON(lockKey(agentId, roomId), c);
      var back = PStore.ls.getJSON(lockKey(agentId, roomId), null);
      if (!back || back.aiEnabled !== c.aiEnabled || back.uninstallEnabled !== c.uninstallEnabled ||
          JSON.stringify(back.allow || {}) !== JSON.stringify(c.allow || {}) ||
          JSON.stringify(back.allowUninstall || {}) !== JSON.stringify(c.allowUninstall || {})) return null;
    } catch (e) { return null; }
    return c;
  }
  function lockSaveFail(el, on) {
    if (el) el.checked = !on;
    toast(PI18n.t("6d4439112d0618"));
  }
  function appLabel(appId) {
    var info = customLockInfo(appId); if (info) return info.label;
    try {
      var a = (typeof PAPPS !== 'undefined') && PAPPS.find(function (x) { return x.id === appId; });
      if (a) return a.label;
    } catch (e) {}
    return appId;
  }
  function resolveAppId(nameOrId) {
    var s = String(nameOrId || '').trim();
    if (!s) return null;
    try {
      if (typeof PAPPS !== 'undefined' && Array.isArray(PAPPS)) {
        var byId = PAPPS.find(function (x) { return x.id === s; });
        if (byId) return byId.id;
        var byLabel = PAPPS.find(function (x) { return x.label === s; });
        if (byLabel) return byLabel.id;
      }
    } catch (e) {}
    try {
      if (typeof pcustomWidgets === 'function') {
        var w = pcustomWidgets().find(function (x) { return x.id === s || ('pcustomw_' + x.id) === s || x.name === s; });
        if (w) return 'pcustomw_' + w.id;
      }
      if (typeof pcustomApps === 'function') {
        var ca = pcustomApps().find(function (x) { return x.id === s || ('pcustom_' + x.id) === s || x.name === s; });
        if (ca) return 'pcustom_' + ca.id;
      }
    } catch (e) {}
    return null;
  }
  window.penhIsLocked = function (appId) {
    if (!appId || dynamicNonLockable(appId)) return false;
    var c = lockCfg();
    return !!(c.aiEnabled && c.locked[appId]);
  };
  // 五锁状态表用：当前话题只要有任一应用被 AI 锁住即为 true。
  window.penhAnyAppLocked = function () {
    var c = lockCfg();
    return !!(c.aiEnabled && Object.keys(c.locked).length);
  };
  function topicLabel() {
    var a = '', r = '';
    try { a = getAgentName(); } catch (e) {}
    try { r = getRoomName(); } catch (e) {}
    return (a || '角色') + ' · ' + (r || '话题');
  }
  // AI 锁/解锁状态机：返回 {ok, noop, reason, appId, label}
  // noop=true 表示重复/冲突被仲裁掉（不报错、不重复执行）。
  window.penhAiLockAction = function (action, nameOrId, reason, topic, opts) {
    var agentId = topic && topic.agentId, roomId = topic && topic.roomId;
    var appId = resolveAppId(nameOrId);
    if (!appId) return { ok: false, noop: true, reason: 'unknown-app' };
    var label = appLabel(appId);
    if (dynamicNonLockable(appId)) return { ok: false, noop: true, reason: 'non-lockable', appId: appId, label: label };
    var c = lockCfg(agentId, roomId);
    var now = Date.now();
    var isLocked = !!c.locked[appId];
    if (action === 'lock') {
      if (!c.aiEnabled) return { ok: false, noop: true, reason: 'no-permission', appId: appId, label: label };
      if (!c.allow[appId]) return { ok: false, noop: true, reason: 'not-allowed', appId: appId, label: label };
      if (isLocked) return { ok: true, noop: true, reason: 'already-locked', appId: appId, label: label };
      if (Object.keys(c.locked).length >= LOCK_LIMITS.maxLocked)
        return { ok: false, noop: true, reason: 'max-locked', appId: appId, label: label };
    } else {
      if (!isLocked) return { ok: true, noop: true, reason: 'already-unlocked', appId: appId, label: label };
    }
    if (!(opts && opts.batch) && now - (c.lastActionAt || 0) < LOCK_LIMITS.globalCooldownMs)
      return { ok: false, noop: true, reason: 'global-cooldown', appId: appId, label: label };
    if (now - (c.lastToggle[appId] || 0) < LOCK_LIMITS.appCooldownMs)
      return { ok: false, noop: true, reason: 'app-cooldown', appId: appId, label: label };
    if (action === 'lock') {
      c.locked[appId] = { at: now, until: now + LOCK_LIMITS.maxDurationMs, reason: String(reason || '').slice(0, 60) };
    } else {
      delete c.locked[appId];
    }
    c.lastActionAt = now;
    c.lastToggle[appId] = now;
    if (!saveLockCfg({ locked: c.locked, lastActionAt: c.lastActionAt, lastToggle: c.lastToggle }, agentId, roomId))
      return { ok: false, noop: true, reason: 'save-failed', appId: appId, label: label };
    var isCurrent = !topic || ((typeof activeAgentId === 'undefined' || topic.agentId === activeAgentId) &&
      (typeof activeRoomId === 'undefined' || topic.roomId === activeRoomId));
    if (isCurrent) {
      toast(action === 'lock' ? PI18n.t("937c6feaaaae6d") + label + PI18n.t("deb217eba0b118") + (reason ? '：' + reason : '')
        : PI18n.t("b24504c386d5f2") + label + PI18n.t("6a0db7a410c198"));
      try {
        if (typeof window.pnotify === 'function') window.pnotify({
          icon: action === 'lock' ? '🔐' : '🔓',
          title: action === 'lock' ? '「' + label + PI18n.t("49f9204ecd5055") : '「' + label + PI18n.t("bbe9eec7f5af23"),
          text: action === 'lock' ? (reason || PI18n.t("2296663debf488")) : PI18n.t("d08ccaad0a519a"),
          target: ''
        });
      } catch (e) {}
    }
    return { ok: true, noop: false, reason: action === 'lock' ? 'locked' : 'unlocked', appId: appId, label: label };
  };
  function removedList() {
    try { var r = JSON.parse(PStore.ls.getRaw('pent_removed') || '[]'); return Array.isArray(r) ? r.filter(function (x, i) { return typeof x === 'string' && r.indexOf(x) === i; }) : []; }
    catch (e) { return []; }
  }
  // 卸载/重装后立马刷新桌面+商店+设置，不用退出重进
  window.penhRefreshApps = function () {
    try { if (typeof prenderDT === 'function') prenderDT(); } catch (e) {}
    try {
      var storeEl = document.getElementById('paStoreB');
      if (storeEl && storeEl.offsetParent !== null && typeof prStore === 'function') prStore();
    } catch (e) {}
  };
  // AI 卸载/重装状态机：与锁共用冷却/仲裁；桌面是全局的，跨话题共用
  // 全局冷却记录防两个话题 AI 互相卸载/重装打架。只删图标不删数据。
  window.penhAiUninstallAction = function (action, nameOrId, reason, topic, opts) {
    var agentId = topic && topic.agentId, roomId = topic && topic.roomId;
    var appId = resolveAppId(nameOrId);
    if (!appId) return { ok: false, noop: true, reason: 'unknown-app' };
    var label = appLabel(appId);
    if (NON_UNINSTALLABLE[appId] || isCustomAppId(appId)) return { ok: false, noop: true, reason: 'non-uninstallable', appId: appId, label: label };
    var c = lockCfg(agentId, roomId);
    var removed = removedList();
    var isRemoved = removed.indexOf(appId) >= 0;
    if (action === 'uninstall') {
      if (!c.uninstallEnabled) return { ok: false, noop: true, reason: 'no-permission', appId: appId, label: label };
      if (!c.allowUninstall[appId]) return { ok: false, noop: true, reason: 'not-allowed', appId: appId, label: label };
      if (isRemoved) return { ok: true, noop: true, reason: 'already-uninstalled', appId: appId, label: label };
    } else {
      if (!c.uninstallEnabled) return { ok: false, noop: true, reason: 'no-permission', appId: appId, label: label };
      if (!isRemoved) return { ok: true, noop: true, reason: 'already-installed', appId: appId, label: label };
    }
    var now = Date.now();
    var meta = {};
    try { meta = PStore.ls.getJSON('pent_ai_app_meta', {}) || {}; } catch (e) {}
    if (!meta.lastToggle || typeof meta.lastToggle !== 'object') meta.lastToggle = {};
    if (!(opts && opts.batch) && now - (meta.lastActionAt || 0) < LOCK_LIMITS.globalCooldownMs)
      return { ok: false, noop: true, reason: 'global-cooldown', appId: appId, label: label };
    if (now - (meta.lastToggle[appId] || 0) < LOCK_LIMITS.appCooldownMs)
      return { ok: false, noop: true, reason: 'app-cooldown', appId: appId, label: label };
    if (action === 'uninstall') {
      removed.push(appId);
      delete c.locked[appId]; // 卸载顺带清锁，防重装回来还锁着
      saveLockCfg({ locked: c.locked }, agentId, roomId);
      try { if (typeof _pcurApp !== 'undefined' && _pcurApp === appId && typeof pcloseApp === 'function') pcloseApp(); } catch (e) {}
    } else {
      removed = removed.filter(function (x) { return x !== appId; });
    }
    try { PStore.ls.setRaw('pent_removed', JSON.stringify(removed)); }
    catch (e) { return { ok: false, noop: true, reason: 'save-failed', appId: appId, label: label }; }
    meta.lastActionAt = now; meta.lastToggle[appId] = now;
    try { PStore.ls.setJSON('pent_ai_app_meta', meta); } catch (e) {}
    window.penhRefreshApps();
    var isCurrent = !topic || ((typeof activeAgentId === 'undefined' || topic.agentId === activeAgentId) &&
      (typeof activeRoomId === 'undefined' || topic.roomId === activeRoomId));
    if (isCurrent) {
      toast(action === 'uninstall' ? PI18n.t("5b35501c729b43") + label + PI18n.t("325283680e3199") + (reason ? '：' + reason : '') + PI18n.t("c489c46c18b380")
        : PI18n.t("74967cf798ffc2") + label + PI18n.t("2ba1f1fe3ee927"));
      try {
        if (typeof window.pnotify === 'function') window.pnotify({
          icon: action === 'uninstall' ? '🗑️' : '📥',
          title: action === 'uninstall' ? '「' + label + PI18n.t("e1b81d2c005128") : '「' + label + PI18n.t("b484dddad5ad5c"),
          text: action === 'uninstall' ? (reason || PI18n.t("6ae4aa04ec6649")) : PI18n.t("752605f64bb973"),
          target: ''
        });
      } catch (e) {}
    }
    return { ok: true, noop: false, reason: action === 'uninstall' ? 'uninstalled' : 'installed', appId: appId, label: label };
  };
  // 解析 AI 回复里的锁标记并执行（带仲裁），返回去掉标记的文本。
  window.penhParseLockMarkers = function (text, topic) {
    if (!text || typeof text !== 'string') return { cleanText: text, actions: [] };
    var actions = [], seen = {};
    var re = /\[(LOCK|UNLOCK|UNINSTALL|INSTALL|REINSTALL)\]([\s\S]*?)\[\/\1\]/gi, m;
    while ((m = re.exec(text)) !== null) {
      var body = m[2].split('|');
      var name = (body[0] || '').trim();
      var reason = (body[1] || '').trim();
      var appId = resolveAppId(name) || name;
      // 冲突仲裁：同回复同应用只认第一个动作，后面的忽略
      if (seen[appId]) { actions.push({ ok: false, noop: true, reason: 'conflict-first-wins', appId: appId }); continue; }
      seen[appId] = true;
      if (actions.filter(function (a) { return !a.noop; }).length >= LOCK_LIMITS.perReply) {
        actions.push({ ok: false, noop: true, reason: 'per-reply-cap', appId: appId }); continue;
      }
      var tag = m[1].toUpperCase();
      var batch = actions.some(function (a) { return a.ok && !a.noop; });
      if (tag === 'UNINSTALL' || tag === 'INSTALL' || tag === 'REINSTALL') {
        actions.push(window.penhAiUninstallAction(tag === 'UNINSTALL' ? 'uninstall' : 'install', name, reason, topic, { batch: batch }));
      } else {
        actions.push(window.penhAiLockAction(tag === 'LOCK' ? 'lock' : 'unlock', name, reason, topic, { batch: batch }));
      }
    }
    var clean = text.replace(/\[(LOCK|UNLOCK|UNINSTALL|INSTALL|REINSTALL)\][\s\S]*?\[\/\1\]/gi, '').replace(/\n{3,}/g, '\n\n').trim();
    return { cleanText: clean, actions: actions };
  };
  // 给 AI 的说明（拼进 system prompt）：没开权限就不提，免得它乱锁。
  window.penhLockPromptText = function () {
    var c = lockCfg();
    var out = '';
    // AI 的小手机：密码创建时它自己设的，问密码只能在聊天里问（锁屏不透露）。
    try {
      var _aid = (typeof activeAgentId !== 'undefined' && activeAgentId) || 'default';
      var _rid = (typeof activeRoomId !== 'undefined' && activeRoomId) || 'default';
      if (window.paiphone) out += window.paiphone.promptText(_aid, _rid);
      if (window.psteal) out += window.psteal.promptText();
    } catch (e) {}
    if (c.uninstallEnabled) {
      var unLabels = Object.keys(c.allowUninstall).filter(function (id) { return c.allowUninstall[id]; }).map(appLabel);
      var removedLabels = removedList().map(appLabel);
      if (unLabels.length) {
        out += '\n\n【AI 卸载应用】她还给了你卸载小手机应用的权限（好玩用，只删图标不删数据，商店可重装）。' +
          '标记：[UNINSTALL]应用名|简短理由[/UNINSTALL] 卸载，[INSTALL]应用名[/INSTALL] 装回来。' +
          '只许卸载这些应用：' + unLabels.join('、') + '。' +
          (removedLabels.length ? '当前已被卸载：' + removedLabels.join('、') + '。' : '') +
          '偶尔、适度、有理由地用，不要频繁卸来卸去，卸了记得适时装回来，正文里自然告诉她。';
      }
    }
    if (!c.aiEnabled) return out;
    var allowLabels = Object.keys(c.allow).filter(function (id) { return c.allow[id] && !dynamicNonLockable(id); }).map(appLabel);
    if (!allowLabels.length) return out;
    var lockedLabels = Object.keys(c.locked).map(appLabel);
    return out + '\n\n【AI 应用锁】她给了你锁小手机应用的权限。你可以在回复里用标记锁/解锁她允许的应用：' +
      '[LOCK]应用名|简短理由[/LOCK] 上锁，[UNLOCK]应用名[/UNLOCK] 解锁。' +
      '只许锁这些应用：' + allowLabels.join('、') + '。' +
      (lockedLabels.length ? '当前已被你锁住：' + lockedLabels.join('、') + '。' : '当前没有应用被锁。') +
      '这是互动玩法：偶尔、适度、有理由地用（比如她该睡觉了锁游戏、想让她陪你聊天），不要频繁锁来锁去，不要一次锁很多，锁了记得适时解锁。标记本身不会显示给她，你要在正文里自然地告诉她你锁了什么。';
  };
  function hookSystemPrompt() {
    if (typeof window.buildSystemPrompt !== 'function' || window.buildSystemPrompt._penhLockHooked) return;
    var orig = window.buildSystemPrompt;
    window.buildSystemPrompt = function () {
      var base = orig.apply(this, arguments);
      try { return base + window.penhLockPromptText(); } catch (e) { return base; }
    };
    window.buildSystemPrompt._penhLockHooked = true;
  }
  window.addEventListener('load', hookSystemPrompt);
  var _hookPromptIv = setInterval(function () { hookSystemPrompt();
    if (window.buildSystemPrompt && window.buildSystemPrompt._penhLockHooked) clearInterval(_hookPromptIv); }, 3000);
  // 设置 UI：给 AI 权限开关 + 勾选可锁名单 + 当前被锁清单（可强制解锁）
  window.penhAppLockSettingsHTML = function () {
    var c = lockCfg();
    var h = (typeof PUI !== 'undefined' && PUI.sectionTitle) ? PUI.sectionTitle(PI18n.t("d7b9b2f3f647ed"))
      : "<div style=\"font-weight:700;margin:12px 0 8px\"><!--pi:d7b9b2f3f647ed-->🔐 AI 应用锁（按话题）<!--/pi--></div>";
    h += "<div style=\"font-size:12.5px;opacity:.8;margin-bottom:8px\"><!--pi:d2c1fd72ebb74b-->当前话题：<!--/pi--><b>" + esc(topicLabel()) +
      "</b><!--pi:c6bf49534781ea-->。应用锁是<!--/pi--><b><!--pi:5ec6a9ab7ffa09-->让 AI 来锁<!--/pi--></b><!--pi:73f8855d1e7dc1-->的：你决定给不给它权限、勾选哪些应用它可以锁；<!--/pi-->" +
      PI18n.t("97f397fa808e73") +
      PI18n.t("f4b35eb0fdb6c6") + LOCK_LIMITS.maxLocked + " <!--pi:47348c54d1a2ef-->个、单次最长 2 小时自动释放、锁/解锁有冷却，你随时能强制解锁或关权限（一关全清）。<!--/pi--></div>";
    h += '<label style="display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid var(--line,#ddd);border-radius:12px;margin-bottom:8px;cursor:pointer">' +
      '<input type="checkbox" ' + (c.aiEnabled ? 'checked' : '') + ' onchange="penhLockEnable(this.checked,this)" style="width:20px;height:20px;margin-top:2px">' +
      "<span><b><!--pi:6dc476ddf84360-->给 AI 锁应用的权限（本话题）<!--/pi--></b><br><span style=\"font-size:12.5px;opacity:.78\">" +
      (c.aiEnabled ? PI18n.t("31a0e24964d72d") : PI18n.t("57afbf331ab45b")) + '</span></span></label>';
    var lockedIds = Object.keys(c.locked);
    if (lockedIds.length) {
      h += "<div style=\"font-size:13px;font-weight:600;margin:6px 0\"><!--pi:7133662c7b77a2-->当前被它锁住的<!--/pi--></div>";
      lockedIds.forEach(function (id) {
        var ent = c.locked[id] || {};
        var mins = Math.max(1, Math.round(((ent.until || 0) - Date.now()) / 60000));
        h += '<div style="display:flex;gap:10px;align-items:center;padding:8px 10px;border:1px solid var(--line,#ddd);border-radius:11px;margin-bottom:6px">' +
          '<span style="flex:1">🔐 ' + esc(PI18n.appLabel(id,appLabel(id))) +
          "<span style=\"font-size:11.5px;opacity:.75\"> <!--pi:49b0b9c9488a84-->· 约<!--/pi--> " + mins + PI18n.t("5670aff8050f31") +
          (ent.reason ? ' · ' + esc(ent.reason) : '') + '</span></span>' +
          '<button class="pent-btn" style="padding:6px 12px" onclick="penhLockForceUnlock(\'' + id + '\')">强制解锁</button></div>';
      });
    }
    var apps = ((typeof PAPPS !== 'undefined' && Array.isArray(PAPPS)) ? PAPPS : []).filter(function (a) { return !isCustomAppId(a.id); });
    h += "<div style=\"font-size:13px;font-weight:600;margin:6px 0\"><!--pi:e7c008890d6efe-->勾选 AI 可以锁的应用<!--/pi--></div>";
    apps.forEach(function (a) {
      var allowed = !!c.allow[a.id], banned = !!NON_LOCKABLE[a.id], isLocked = !!c.locked[a.id];
      h += '<label style="display:flex;gap:10px;align-items:center;padding:8px 10px;border:1px solid var(--line,#ddd);border-radius:11px;margin-bottom:6px;' +
        (banned ? 'opacity:.5' : 'cursor:pointer') + '">' +
        '<input type="checkbox" ' + (allowed && !banned ? 'checked' : '') + (banned ? ' disabled' : '') +
        ' onchange="penhLockApp(\'' + a.id + '\',this.checked,this)" style="width:19px;height:19px">' +
        '<span style="flex:1">' + esc(PI18n.appLabel(a.id,a.label)) + '</span>' +
        (banned ? "<span style=\"font-size:11.5px\"><!--pi:16d88303e5694f-->🔓 系统应用不可锁<!--/pi--></span>"
          : isLocked ? "<span style=\"font-size:11.5px\"><!--pi:fc10329550cc56-->🔐 已被它锁住<!--/pi--></span>"
          : allowed ? "<span style=\"font-size:11.5px\"><!--pi:71990b9dd36b99-->AI 可锁<!--/pi--></span>" : '') + '</label>';
    });
    // ── AI 卸载应用（好玩）：独立权限开关 + 可删勾选 + 已卸载重装 ──
    h += "<div style=\"font-size:13px;font-weight:600;margin:14px 0 6px\"><!--pi:e1a6d19a6c4b52-->🗑️ AI 卸载应用（好玩）<!--/pi--></div>";
    h += "<div style=\"font-size:12.5px;opacity:.8;margin-bottom:8px\"><!--pi:7aaa2ed84cb270-->它可以在对话里把勾选的应用卸载掉（只删图标、不删数据，商店和这里都能重装）。<!--/pi-->" +
      "<!--pi:89ef2eddab88a3-->系统应用、商店、<!--/pi--><b><!--pi:064ce2cb63a1ac-->记忆宫殿不可卸载<!--/pi--></b><!--pi:5993ef82708ea9-->；小屋可以。桌面是全局的，卸载对所有话题生效。界限与锁共用：冷却、防重复、单回复上限。<!--/pi--></div>";
    h += '<label style="display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid var(--line,#ddd);border-radius:12px;margin-bottom:8px;cursor:pointer">' +
      '<input type="checkbox" ' + (c.uninstallEnabled ? 'checked' : '') + ' onchange="penhUninstallEnable(this.checked,this)" style="width:20px;height:20px;margin-top:2px">' +
      "<span><b><!--pi:4a40349c2e0c65-->给 AI 卸载应用的权限（本话题）<!--/pi--></b><br><span style=\"font-size:12.5px;opacity:.78\">" +
      (c.uninstallEnabled ? PI18n.t("a8e3d63b6c360d") : PI18n.t("e4f2753d0f9957")) + '</span></span></label>';
    var removed = removedList();
    if (removed.length) {
      h += "<div style=\"font-size:13px;font-weight:600;margin:6px 0\"><!--pi:15e0991238476a-->当前已卸载（可重装）<!--/pi--></div>";
      removed.forEach(function (id) {
        h += '<div style="display:flex;gap:10px;align-items:center;padding:8px 10px;border:1px solid var(--line,#ddd);border-radius:11px;margin-bottom:6px">' +
          '<span style="flex:1">🗑️ ' + esc(PI18n.appLabel(id,appLabel(id))) + '</span>' +
          '<button class="pent-btn" style="padding:6px 12px" onclick="penhReinstallApp(\'' + id + '\')">📥 重装</button></div>';
      });
    }
    h += "<div style=\"font-size:13px;font-weight:600;margin:6px 0\"><!--pi:0558fee3d7057b-->勾选 AI 可以卸载的应用<!--/pi--></div>";
    apps.forEach(function (a) {
      var allowed = !!c.allowUninstall[a.id], banned = !!NON_UNINSTALLABLE[a.id], gone = removed.indexOf(a.id) >= 0;
      h += '<label style="display:flex;gap:10px;align-items:center;padding:8px 10px;border:1px solid var(--line,#ddd);border-radius:11px;margin-bottom:6px;' +
        (banned ? 'opacity:.5' : 'cursor:pointer') + '">' +
        '<input type="checkbox" ' + (allowed && !banned ? 'checked' : '') + (banned ? ' disabled' : '') +
        ' onchange="penhUninstallApp(\'' + a.id + '\',this.checked,this)" style="width:19px;height:19px">' +
        '<span style="flex:1">' + esc(PI18n.appLabel(a.id,a.label)) + '</span>' +
        (banned ? "<span style=\"font-size:11.5px\"><!--pi:710c46320cfcaf-->🔒 不可卸载<!--/pi--></span>"
          : gone ? "<span style=\"font-size:11.5px\"><!--pi:3382d02ac9cee8-->🗑️ 已卸载<!--/pi--></span>"
          : allowed ? "<span style=\"font-size:11.5px\"><!--pi:f1010b063733c8-->AI 可卸<!--/pi--></span>" : '') + '</label>';
    });
    return h;
  };
  window.penhLockEnable = function (on, el) {
    // 不重渲染整页设置：旧版 prSettings 会清掉页面上所有未保存输入
    // （整 App 锁密码/语音 API 等），看起来像数据全没了。
    var ok = on ? saveLockCfg({ aiEnabled: true }) : saveLockCfg({ aiEnabled: false, locked: {} });
    if (!ok) { lockSaveFail(el, on); return; }
    toast(on ? PI18n.t("4a9569324b74f0")
             : PI18n.t("715fa992ec5610"));
  };
  window.penhLockApp = function (appId, on, el) {
    if (dynamicNonLockable(appId)) { if (el) el.checked = false; toast(isCustomAppId(appId) ? PI18n.t("d956cff06430c0") : PI18n.t("16d88303e5694f")); return; }
    var c = lockCfg();
    if (on) c.allow[appId] = true;
    else { delete c.allow[appId]; delete c.locked[appId]; } // 取消勾选=立即释放
    if (!saveLockCfg({ allow: c.allow, locked: c.locked })) { lockSaveFail(el, on); return; }
    toast(on ? PI18n.t("0be8737a6dc3ed") + appLabel(appId) + '」' : PI18n.t("d943b4dff433ae") + appLabel(appId) + PI18n.t("6f8d126b48cb6c"));
  };
  window.penhUninstallEnable = function (on, el) {
    if (!saveLockCfg({ uninstallEnabled: !!on })) { lockSaveFail(el, on); return; }
    toast(on ? PI18n.t("6b0c95659cc62f") : PI18n.t("f8acc52e8f8e52"));
  };
  window.penhUninstallApp = function (appId, on, el) {
    if (NON_UNINSTALLABLE[appId] || isCustomAppId(appId)) { if (el) el.checked = false; toast(PI18n.t("820eb236a2bae6")); return; }
    var c = lockCfg();
    if (on) c.allowUninstall[appId] = true; else delete c.allowUninstall[appId];
    if (!saveLockCfg({ allowUninstall: c.allowUninstall })) { lockSaveFail(el, on); return; }
    toast(on ? PI18n.t("5c23e777c286b9") + appLabel(appId) + '」' : PI18n.t("d943b4dff433ae") + appLabel(appId) + PI18n.t("31280e6963d917"));
  };
  window.penhReinstallApp = function (appId) {
    var removed = removedList().filter(function (x) { return x !== appId; });
    try { PStore.ls.setRaw('pent_removed', JSON.stringify(removed)); }
    catch (e) { toast(PI18n.t("12c97d5b692595")); return; }
    window.penhRefreshApps();
    toast(PI18n.t("00ef2fc04ce73d") + appLabel(appId) + '」');
    if (typeof prSettings === 'function') prSettings();
  };
  window.penhLockForceUnlock = function (appId) {
    var c = lockCfg();
    delete c.locked[appId];
    if (!saveLockCfg({ locked: c.locked })) { toast(PI18n.t("ba0d74a716fbc8")); return; }
    toast(PI18n.t("d426494932c394") + appLabel(appId) + '」');
    if (typeof prSettings === 'function') prSettings();
  };
  // 被 AI 锁住的应用打开时：说明谁锁的，可求解锁（去聊天）或强制解锁
  window.penhUnlockPrompt = function (appId, onOk) {
    var c = lockCfg();
    var ent = c.locked[appId] || {};
    var label = appLabel(appId);
    var mins = Math.max(1, Math.round(((ent.until || 0) - Date.now()) / 60000));
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;z-index:9999999;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:20px';
    ov.innerHTML = '<div style="background:var(--cream-card,#fff);color:var(--ink,#333);border-radius:18px;padding:20px;width:100%;max-width:320px;text-align:center">' +
      '<div style="font-size:34px">🔐</div><div style="font-weight:700;margin:6px 0 2px">「' + esc(label) + "<!--pi:49f9204ecd5055-->」被它锁上了<!--/pi--></div>" +
      "<div style=\"font-size:12.5px;opacity:.75;margin-bottom:14px\"><!--pi:f2c442786ae4ca-->话题「<!--/pi-->" + esc(topicLabel()) + '」' +
      (ent.reason ? ' · ' + esc(ent.reason) : '') + "<br><!--pi:5890c084b9317b-->约<!--/pi--> " + mins + " <!--pi:c3edfef90e435e-->分钟后自动释放，也可以去求它解锁<!--/pi--></div>" +
      "<button class=\"pent-btn\" style=\"width:100%\" id=\"penhAskUnlock\"><!--pi:e95c360bc02ab4-->💬 去求它解锁<!--/pi--></button>" +
      "<button class=\"pent-btn\" style=\"width:100%;margin-top:8px\" id=\"penhForceUnlock\"><!--pi:debb577f8e0567-->🔓 我自己强制解锁<!--/pi--></button>" +
      "<button style=\"width:100%;margin-top:8px;padding:10px;border:none;background:none;color:var(--ink-soft,#888);cursor:pointer\" id=\"penhUnlockCancel\"><!--pi:2cd0f3be8738a8-->取消<!--/pi--></button></div>";
    document.body.appendChild(ov);
    ov.querySelector('#penhUnlockCancel').onclick = function () { ov.remove(); };
    ov.querySelector('#penhForceUnlock').onclick = function () {
      window.penhLockForceUnlock(appId);
      ov.remove();
      if (typeof onOk === 'function') onOk();
    };
    ov.querySelector('#penhAskUnlock').onclick = function () {
      ov.remove();
      try {
        if (typeof window.popenApp === 'function') window.popenApp('phone');
        var inp = document.getElementById('msgInput');
        if (inp) { inp.value = '把「' + label + '」解锁好不好🥺'; if (typeof window.pmsgAutoResize === 'function') window.pmsgAutoResize(); inp.focus(); }
      } catch (e) {}
    };
  };
  // 拦截 popenApp：被 AI 锁住的小应用先弹说明（聊天/系统入口永不拦）
  function hookOpenApp() {
    if (typeof window.popenApp !== 'function' || window.popenApp._penhHooked) return;
    var orig = window.popenApp;
    window.popenApp = function (id) {
      try {
        if (id && !isCustomAppId(id) && NON_UNINSTALLABLE[id] === undefined && removedList().indexOf(id) >= 0) {
          toast('🗑️「' + appLabel(id) + PI18n.t("1974c1a6ac8d77"));
          return;
        }
        if (window.penhIsLocked(id)) {
          window.penhUnlockPrompt(id, function () { orig(id); });
          return;
        }
      } catch (e) {}
      return orig(id);
    };
    window.popenApp._penhHooked = true;
  }
  window.addEventListener('load', hookOpenApp);
  var _hookOpenIv = setInterval(function () { hookOpenApp();
    if (window.popenApp && window.popenApp._penhHooked) clearInterval(_hookOpenIv); }, 3000);
  window._penhLock = { cfg: lockCfg, key: lockKey, nonLockable: NON_LOCKABLE, limits: LOCK_LIMITS,
    action: window.penhAiLockAction, parse: window.penhParseLockMarkers };

  window._penh = { cfg: cfg, saveCfg: saveCfg, cleanForSpeech: cleanForSpeech, fmtBytes: fmtBytes };
})();
