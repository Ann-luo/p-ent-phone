// ===== js/desktop/lock.js — 锁屏逻辑与设置 =====
// 阶段1拆分: 原 index.html 内联脚本第 6249-6565 行, 顺序与全局作用域不变。
// ====================================================================
//  Lock Screen Logic
// ====================================================================

function hashPassword(pwd) {
  // Simple hash using built-in; avoid plaintext storage
  var hash = 0;
  var salt = 'bles_lock_2024';
  var str = salt + pwd;
  for (var i = 0; i < str.length; i++) {
    var c = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + c;
    hash |= 0;
  }
  return 'h_' + Math.abs(hash).toString(36);
}

// PIN/答案只存哈希：旧明文存档读到即迁移并清掉明文
function _lsMigrate() {
  if (lockConfig.pin) {
    lockConfig.pinHash = hashPassword(lockConfig.pin);
    lockConfig.pinLen = lockConfig.pin.length;
    lockConfig.pin = '';
  }
  if (lockConfig.answer) {
    lockConfig.answerHash = hashPassword(String(lockConfig.answer).trim().toLowerCase());
    lockConfig.answer = '';
  }
}
function _lsPinLen() { _lsMigrate(); return lockConfig.pinLen || 0; }
function _lsConfigured() {
  _lsMigrate();
  return lockConfig.mode === 'qa'
    ? !!(lockConfig.question && lockConfig.answerHash)
    : !!(lockConfig.pinHash && _lsPinLen() >= 4);
}
// 尝试冷却：连续错 5 次锁 30 秒，之后翻倍（上限 5 分钟）
function _lsFailState() {
  try { return PStore.ls.getJSON('pent_desklock_fail', {}) || {}; } catch (e) { return {}; }
}
function _lsCooldownLeft() {
  return Math.max(0, Math.ceil(((_lsFailState().until || 0) - Date.now()) / 1000));
}
function _lsFailHit() {
  var st = _lsFailState(); st.n = (st.n || 0) + 1; var wait = 0;
  if (st.n >= 5) { wait = Math.min(300, 30 * Math.pow(2, st.n - 5)); st.until = Date.now() + wait * 1000; }
  try { PStore.ls.setJSON('pent_desklock_fail', st); } catch (e) {}
  return wait;
}
function _lsFailReset() { try { PStore.ls.remove('pent_desklock_fail'); } catch (e) {} }
function _lsEl(id) { return document.getElementById(id); }
function _lsSave() { if (typeof saveData === 'function') saveData(); }
function renderLockScreen() {
  var bg = _lsEl('lsBg');
  if (!bg || !_lsEl('lsKeypad')) return;
  if (lockConfig.wallpaper) {
    bg.style.background = 'url(' + lockConfig.wallpaper + ') center/cover no-repeat';
  } else {
    bg.style.background = '';
  }

  // Update time
  updateLockTime();
  if (!window._lsTimeInterval) {
    window._lsTimeInterval = setInterval(updateLockTime, 30000);
  }

  // Build keypad
  var keypad = document.getElementById('lsKeypad');
  var digits = ['1','2','3','4','5','6','7','8','9','','0','⌫'];
  keypad.innerHTML = digits.map(function(d) {
    if (d === '') return '<div class="ls-key placeholder"></div>';
    if (d === '⌫') return '<div class="ls-key del" onclick="deletePinDigit()">⌫</div>';
    return '<div class="ls-key" onclick="addPinDigit(\'' + d + '\')">' + d + '</div>';
  }).join('');

  // Build PIN dots based on current pin length
  refreshPinDots();
}

function updateLockTime() {
  var tEl = _lsEl('lsTime'), dEl = _lsEl('lsDate');
  if (!tEl || !dEl) return;
  var now = new Date();
  var h = String(now.getHours()).padStart(2, '0');
  var m = String(now.getMinutes()).padStart(2, '0');
  tEl.textContent = h + ':' + m;
  var weekdays = ['周日','周一','周二','周三','周四','周五','周六'];
  dEl.textContent = (now.getMonth()+1) + PI18n.t("1625179badc027") + now.getDate() + PI18n.t("453e841e7da3d1") + weekdays[now.getDay()];
}

var _pinBuffer = '';
function refreshPinDots() {
  var pinLen = lockConfig.mode === 'pin' ? _lsPinLen() : 6;
  var dots = document.getElementById('lsPinDots');
  if (!dots) return;
  var html = '';
  for (var i = 0; i < pinLen; i++) {
    html += '<div class="ls-pin-dot' + (i < _pinBuffer.length ? ' filled' : '') + '"></div>';
  }
  dots.innerHTML = html;
}

function addPinDigit(d) {
  var pinLen = _lsPinLen();
  if (pinLen < 4 || _pinBuffer.length >= pinLen) return;   // 没设好 PIN 时不进校验
  _pinBuffer += d;
  refreshPinDots();
  if (_pinBuffer.length >= pinLen) {
    setTimeout(function() { verifyPin(); }, 150);
  }
}

function deletePinDigit() {
  _pinBuffer = _pinBuffer.slice(0, -1);
  refreshPinDots();
}

function showLockInput() {
  document.getElementById('lsTapHint').style.display = 'none';
  document.getElementById('lsResetHint').style.display = 'none';
  document.getElementById('lsError').textContent = '';
  _pinBuffer = '';

  if (lockConfig.mode === 'qa') {
    document.getElementById('lsPinSection').style.display = 'none';
    document.getElementById('lsQASection').style.display = 'flex';
    document.getElementById('lsQuestion').textContent = lockConfig.question || PI18n.t("728a7b601c56bd");
    setTimeout(function() {
      var inp = document.getElementById('lsAnswerInput');
      if (inp) { inp.value = ''; inp.focus(); }
    }, 300);
  } else {
    document.getElementById('lsPinSection').style.display = 'flex';
    document.getElementById('lsQASection').style.display = 'none';
    refreshPinDots();
  }
}

function _lsUpperLocked() { return !!((window.pwlIsLocked && window.pwlIsLocked()) || (typeof _plsLocked !== 'undefined' && _plsLocked)); }
function verifyPin() {
  if (_lsUpperLocked()) return; // 上层锁（整机/桌面）没过，不许先解聊天锁
  _lsMigrate();
  var cd = _lsCooldownLeft();
  if (cd > 0) {
    _pinBuffer = ''; refreshPinDots();
    document.getElementById('lsError').textContent = PI18n.t("26e3b7807c8bdf") + cd + PI18n.t("fefdd07ad49cc5");
    return;
  }
  if (lockConfig.pinHash && hashPassword(_pinBuffer) === lockConfig.pinHash) {
    _lsFailReset();
    unlockScreen();
  } else {
    var wait = _lsFailHit();
    _pinBuffer = '';
    refreshPinDots();
    lockFailedAttempts++;
    document.getElementById('lsError').textContent = wait > 0 ? PI18n.t("6d57bd29921081") + wait + PI18n.t("00fe8dda1fd70f") : PI18n.t("1329bf287d7467");
    document.getElementById('lsPinLabel').textContent = PI18n.t("4585c8223a69a7");
    // Flash dots red
    var dots = document.querySelectorAll('#lsPinDots .ls-pin-dot');
    dots.forEach(function(d) { d.classList.add('error'); });
    setTimeout(function() {
      dots.forEach(function(d) { d.classList.remove('error'); });
      document.getElementById('lsPinLabel').textContent = PI18n.t("7673702e6ff621");
    }, 600);
    if (lockFailedAttempts >= 5) {
      document.getElementById('lsResetHint').style.display = 'block';
    }
  }
}

function verifyLockAnswer() {
  if (_lsUpperLocked()) return;
  _lsMigrate();
  var cd = _lsCooldownLeft();
  if (cd > 0) {
    document.getElementById('lsError').textContent = PI18n.t("26e3b7807c8bdf") + cd + PI18n.t("fefdd07ad49cc5");
    return;
  }
  var input = (document.getElementById('lsAnswerInput').value || '').trim().toLowerCase();
  if (lockConfig.answerHash && hashPassword(input) === lockConfig.answerHash) {
    _lsFailReset();
    unlockScreen();
  } else {
    document.getElementById('lsAnswerInput').value = '';
    lockFailedAttempts++;
    var wait = _lsFailHit();
    document.getElementById('lsError').textContent = wait > 0 ? PI18n.t("6d57bd29921081") + wait + PI18n.t("00fe8dda1fd70f") : PI18n.t("b4fdf4536042d9");
    if (lockFailedAttempts >= 5) {
      document.getElementById('lsResetHint').style.display = 'block';
    }
  }
}

function unlockScreen() {
  _pinBuffer = '';
  lockFailedAttempts = 0;
  lockActive = false;
  // If 聊天 was pending (user clicked 聊天 but lock was active), open it now
  // shell.js 的全局可能尚未就绪，缺失时不能让解锁本身崩掉
  if (typeof _pcurApp !== 'undefined' && _pcurApp === 'phone'
      && typeof _pdt !== 'undefined') {
    _pdt.classList.remove('show');
    var appEl = _lsEl('app'); if (appEl) appEl.classList.add('pent-show');
    // 恢复锁前子页(一起听/我的等),不跳聊天;无记录才回聊天
    var _page = window._pRestorePhonePage || null;
    if (!_page) { try { var _r = (typeof PRouter !== 'undefined') ? PRouter.current() : ''; if (_r && _r.indexOf('phone:') === 0) _page = _r.slice(6); } catch (e) {} }
    if (!_page) { try { var _tab = document.querySelector('.tab-item.active'); if (_tab && _tab.dataset) _page = _tab.dataset.page; } catch (e) {} }
    if (!_page || ['chat','moments','diary','timeline','profile','todo','playlist','wallet'].indexOf(_page) === -1) _page = 'chat';
    window._pRestorePhonePage = null;
    if (typeof phealChatPage === 'function') phealChatPage(_page);
    if (_page !== 'chat' && typeof switchPage === 'function') switchPage(_page);
    else if (typeof renderPageChat === 'function') renderPageChat();
  }
  var ls = _lsEl('lockScreen');
  if (!ls) { startLockTimer(); return; }
  ls.classList.add('unlocking');
  setTimeout(function() {
    ls.classList.remove('active', 'unlocking');
    ls.style.display = 'none';
    ['lsTapHint', 'lsPinSection', 'lsQASection', 'lsResetHint'].forEach(function (id) {
      var el = _lsEl(id); if (el) el.style.display = id === 'lsTapHint' ? '' : 'none';
    });
    var err = _lsEl('lsError'); if (err) err.textContent = '';
    var ans = _lsEl('lsAnswerInput'); if (ans) ans.value = '';
  }, 420);
  startLockTimer();
}

function lockNow() {
  if (!lockConfig.enabled) return false;
  if (lockActive) return false;
  // Validate: must have a password set
  if (lockConfig.mode === 'pin' && !_lsConfigured()) {
    showToast(PI18n.t("4447e6365f1110"));
    return false;
  }
  if (lockConfig.mode === 'qa' && !_lsConfigured()) {
    showToast(PI18n.t("3d2e02f416e6e6"));
    return false;
  }
  var ls = _lsEl('lockScreen');
  if (!ls) return false;
  lockActive = true;
  _pinBuffer = '';
  lockFailedAttempts = 0;
  // Close any open overlays so they don't show through the lock
  ['settingsOverlay', 'agentListOverlay', 'agentEditorOverlay'].forEach(function (id) {
    var el = _lsEl(id); if (el) el.classList.remove('show');
  });
  ls.classList.remove('unlocking');
  ls.style.display = 'flex';
  ls.classList.add('active');
  ['lsTapHint', 'lsPinSection', 'lsQASection', 'lsResetHint'].forEach(function (id) {
    var el = _lsEl(id); if (el) el.style.display = id === 'lsTapHint' ? '' : 'none';
  });
  var err2 = _lsEl('lsError'); if (err2) err2.textContent = '';
  var ans2 = _lsEl('lsAnswerInput'); if (ans2) ans2.value = '';
  renderLockScreen();
  if (lockTimer) clearTimeout(lockTimer);
  lockTimer = null;
  return true;
}

function lockArm() { // 预上锁：退出聊天/切App/切后台时只记状态，下次进聊天才弹，不盖住别的App
  if (!lockConfig.enabled || lockActive || !_lsConfigured()) return false;
  lockActive = true; _pinBuffer=''; lockFailedAttempts=0;
  var ls=_lsEl('lockScreen'); if(ls){ls.classList.remove('unlocking');ls.style.display='flex';ls.classList.add('active');}
  if(lockTimer)clearTimeout(lockTimer); lockTimer=null; return true;
}
function startLockTimer() {
  if (lockTimer) clearTimeout(lockTimer);
  lockTimer = null;
  if (!lockConfig.enabled || lockActive) return;
  var mins = lockConfig.autoLockMinutes || 5;
  if (mins <= 0) return; // Never auto-lock
  var _fire=function() { if (window.pentLockGuard && pentLockGuard.active()) { lockTimer=setTimeout(_fire,5000); return; }
    // 只在聊天 App 打开着时自动锁；人在桌面/别的 App 时只预上锁标记，
    // 下次点进聊天再过锁，不把聊天锁屏弹到别的 App 上面打架。
    if (typeof _pcurApp !== 'undefined' && _pcurApp === 'phone') lockNow();
    else if (lockConfig.enabled && _lsConfigured()) { lockActive = true; var ls = _lsEl('lockScreen'); if (ls) { ls.style.display = 'flex'; ls.classList.add('active'); } }
  };
  lockTimer = setTimeout(_fire, mins * 60000);
}

function resetLockTimer() {
  if (lockActive) return;
  startLockTimer();
}

// Click-to-unlock: tap anywhere on the lock screen content area
function initLockTap() {
  var content = _lsEl('lsContent');
  if (!content || content._lsTapBound) return;   // 防重复初始化叠加监听
  content._lsTapBound = true;
  content.addEventListener('click', function(e) {
    // Only trigger if PIN/QA section is not already visible
    var pinVisible = document.getElementById('lsPinSection').style.display === 'flex';
    var qaVisible = document.getElementById('lsQASection').style.display === 'flex';
    if (!pinVisible && !qaVisible) {
      showLockInput();
    }
  });
}

// ====================================================================
//  Lock Screen Settings
// ====================================================================

function toggleLockEnable() {
  lockConfig.enabled = !lockConfig.enabled;
  var toggle = document.getElementById('lockEnableToggle');
  if (toggle) toggle.classList.toggle('on', lockConfig.enabled);
  var section = document.getElementById('lockSettingsSection');
  if (section) section.style.display = lockConfig.enabled ? 'block' : 'none';

  if (lockConfig.enabled) {
    // Reflect current config in UI
    document.getElementById('lockModeSelect').value = lockConfig.mode || 'pin';
    document.getElementById('lockPinInput').value = '';
    document.getElementById('lockQuestionInput').value = lockConfig.question || '';
    document.getElementById('lockAnswerInput').value = '';
    document.getElementById('lockAutoMinutes').value = String(lockConfig.autoLockMinutes || 5);
    switchLockMode();
    if (lockConfig.wallpaper) {
      var clr = document.getElementById('clearLockBg');
      if (clr) clr.style.display = 'inline';
    }
    // 开启也要落盘，否则刷新后锁屏开关自己关回去；但还没设好密码时先不落盘，
    // 等设置页校验通过保存，避免持久化一个没密码的「已开启」状态。
    var configured = _lsConfigured();
    if (configured) _lsSave();
  } else {
    // Disable: unlock if locked
    if (lockActive) { unlockScreen(); }
    if (lockTimer) { clearTimeout(lockTimer); lockTimer = null; }
    _lsSave();
  }
}

function switchLockMode() {
  var sel = document.getElementById('lockModeSelect');
  if (!sel) return;
  var mode = sel.value === 'qa' ? 'qa' : 'pin';
  lockConfig.mode = mode;
  var pinSec = document.getElementById('lockPinSection');
  var qaSec = document.getElementById('lockQASection');
  if (pinSec) pinSec.style.display = mode === 'pin' ? 'block' : 'none';
  // PIN 模式下问题-答案作为找回验证（忘记 PIN 时答对才能重置）
  if (qaSec) qaSec.style.display = 'block';
  _lsSave();
}

function setLockWallpaper(input) {
  var file = input.files && input.files[0];
  if (!file) return;
  if (file.size > 10 * 1024 * 1024) { showToast(PI18n.t("85789f717583f4")); return; }
  var reader = new FileReader();
  reader.onload = function(e) {
    var img = new Image();
    img.onload = function() {
      var canvas = document.createElement('canvas');
      var maxW = 400;
      var scale = Math.min(1, maxW / img.width);
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      lockConfig.wallpaper = canvas.toDataURL('image/jpeg', 0.6);
      var clr2 = document.getElementById('clearLockBg'); if (clr2) clr2.style.display = 'inline';
      _lsSave();
      if (lockActive) renderLockScreen();
      showToast(PI18n.t("7d2b9f81f178e5"));
    };
    img.onerror = function() { showToast(PI18n.t("4cb589acffe00d")); };
    img.src = e.target.result;
  };
  reader.onerror = function() { showToast(PI18n.t("7923aaa25e2b24")); };
  reader.readAsDataURL(file);
  input.value = '';
}

function clearLockWallpaper() {
  lockConfig.wallpaper = '';
  var clr = document.getElementById('clearLockBg'); if (clr) clr.style.display = 'none';
  _lsSave();
  if (lockActive) renderLockScreen();
  showToast(PI18n.t("ca105e8cacd4f2"));
}

function forgotLockPassword() {
  if (_lsUpperLocked()) return;
  _lsMigrate();
  var cd = _lsCooldownLeft();
  if (cd > 0) { showToast(PI18n.t("bea006aebe6a7f") + cd + PI18n.t("fefdd07ad49cc5")); return; }
  if (!lockConfig.answerHash) {
    alert(PI18n.t("49294a516ac562"));
    return;
  }
  var ans = prompt(PI18n.t("a78fb0e57a0cc9") + (lockConfig.question || ''));
  if (ans === null) return;
  if (hashPassword(String(ans).trim().toLowerCase()) !== lockConfig.answerHash) {
    var wait = _lsFailHit();
    showToast(wait > 0 ? PI18n.t("340899dd68edf5") + wait + PI18n.t("00fe8dda1fd70f") : PI18n.t("85c385eed06e31"));
    return;
  }
  _lsFailReset();
  if (!confirm(PI18n.t("602260ce162ae6"))) return;
  lockConfig.enabled = false;
  lockConfig.pin = ''; lockConfig.pinHash = ''; lockConfig.pinLen = 0;
  lockConfig.question = '';
  lockConfig.answer = ''; lockConfig.answerHash = '';
  lockActive = false;
  _pinBuffer = '';
  lockFailedAttempts = 0;
  if (lockTimer) { clearTimeout(lockTimer); lockTimer = null; }
  var ls = _lsEl('lockScreen');
  if (ls) { ls.classList.remove('active', 'unlocking'); ls.style.display = 'none'; }
  _lsSave();
  showToast(PI18n.t("0dff94eb584332"));
}

// ╔══════════════════════════════════════════════════════════════╗
// ║  模块 F: 设置 / Toast / 输入 / 初始化 (App Entry)          ║
// ╚══════════════════════════════════════════════════════════════╝
