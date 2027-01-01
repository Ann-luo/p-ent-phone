// ===== js/features/avatar.js — 朋友圈图片 + 头像 =====
// 阶段1拆分: 原 index.html 内联脚本第 4801-5148 行, 顺序与全局作用域不变。
// ====================================================================
//  Moments Image Support
// ====================================================================
var pendingMomentImage = null;

function attachMomentImage(input) {
  var file = input.files && input.files[0];
  if (!file) return;
  if (file.size > 10 * 1024 * 1024) { showToast(PI18n.t("85789f717583f4")); input.value = ''; return; }
  showToast(PI18n.t("b8c940d64e2d75"));
  var reader = new FileReader();
  reader.onload = function(e) {
    var img = new Image();
    img.onload = function() {
      if (!img.width || !img.height) { showToast(PI18n.t("4cb589acffe00d")); return; }
      var canvas = document.createElement('canvas');
      var maxW = 400;
      var scale = Math.min(1, maxW / img.width);
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      // Try JPEG first, fallback to PNG for old WebViews
      var compressed;
      try { compressed = canvas.toDataURL('image/jpeg', 0.5); } catch(e) { compressed = ''; }
      if (!compressed || compressed === 'data:,') { compressed = canvas.toDataURL('image/png'); }
      pendingMomentImage = compressed;
      // Update or create preview
      var preview = document.getElementById('momentImgPreview');
      if (!preview) {
        preview = document.createElement('div');
        preview.id = 'momentImgPreview';
        preview.className = 'me-img-preview';
        var ta = document.querySelector('#momentsEditor .me-box textarea');
        if (ta) ta.after(preview); else return;
      }
      preview.innerHTML = '';
      var pimg = document.createElement('img'); pimg.alt = ''; pimg.src = compressed;
      var pdel = document.createElement('button'); pdel.className = 'me-img-del'; pdel.textContent = '✕';
      pdel.onclick = removeMomentImage;
      preview.appendChild(pimg); preview.appendChild(pdel);
      preview.style.display = 'inline-block';
    };
    img.onerror = function() { showToast(PI18n.t("4cb589acffe00d")); };
    img.src = e.target.result;
  };
  reader.onerror = function() { showToast(PI18n.t("75cf3d3529f9b7")); };
  reader.readAsDataURL(file);
  input.value = '';
}

function removeMomentImage() {
  pendingMomentImage = null;
  const preview = document.getElementById('momentImgPreview');
  if (preview) preview.style.display = 'none';
}

// ╔══════════════════════════════════════════════════════════════╗
// ║  模块 D: 功能组件 (头像/红包/背景/快捷回复/搜索/语音/定时) ║
// ╚══════════════════════════════════════════════════════════════╝
// ====================================================================
//  Avatar System
// ====================================================================
function getBresAvatar() {
  if (bresProfile && bresProfile.avatar) return bresProfile.avatar;
  var a = (typeof getCurrentAgent === 'function') ? getCurrentAgent() : null;
  return (a && a.avatar) || '🤖';
}

function getUserAvatar() {
  return userProfile.avatar || '🙂';
}

// 统一头像：用户取 userProfile，AI 优先取当前智能体的图片头像(bresProfile)，否则用 emoji
function pagentAvatar(id) {
  if (id === 'user') return userProfile.avatar || '🙂';
  var a = (agents || []).find(function(x) { return x.id === id; });
  if (a) {
    if (bresProfile && bresProfile.avatar && (id === activeAgentId || id === 'bres' || a.name === 'AI助手' || !a.avatar)) return bresProfile.avatar;
    return a.avatar || '🤖';
  }
  return '🤖';
}

function updateChatHeader() {
  var agent = getCurrentAgent();
  var nameEl = document.getElementById('chatHeaderName');
  var rn = getRoomName();
  if (nameEl) nameEl.textContent = (agent.name || PI18n.t("7d6fc5d09826a8")) + (rn !== '日常' ? ' · ' + rn : '');
  document.title = (agent.name || PI18n.t("7d6fc5d09826a8")) + (rn !== '日常' ? ' · ' + rn : '');
  var roomBtn = document.getElementById('roomBtn');
  if (roomBtn && !roomBtn.dataset.cherryOrig) roomBtn.title = PI18n.t("7b3a95594af256") + rn + PI18n.t("3372bcf2b20424");
}

function _avatarImgHTML(src, alt) {
  var safe = (typeof pSafeImgSrc === 'function') ? pSafeImgSrc(src) : '';
  return safe ? '<img src="' + pEscAll(safe) + '" alt="' + pEscAll(alt || '') + '">' : '';
}
function updateAvatars() {
  var bresEl = document.getElementById('bresAvatar');
  var agent = getCurrentAgent();
  var agentAvatar = agent.avatar || '🤖';
  var agentName = agent.name || 'AI助手';
  if (bresEl) {
    var imgHtml = _avatarImgHTML(bresProfile.avatar, agentName) || _avatarImgHTML(agentAvatar, agentName);
    // Non-image avatar is plain text (emoji), never raw HTML.
    bresEl.innerHTML = (imgHtml || pEscAll(String(agentAvatar).slice(0, 8))) + '<span class="dot"></span>';
    bresEl.title = PI18n.t("9d2e21c563caa7") + agentName;
    bresEl.style.cursor = 'pointer';
  }
  try {
    var smsApp = document.getElementById('paMessages');
    if (smsApp && smsApp.classList.contains('show') && typeof prMessagesContent === 'function'
        && (typeof _psmsView === 'undefined' || _psmsView === 'list')) prMessagesContent();
  } catch (e) {}
  var pcAv = document.getElementById('pcAvatar');
  if (pcAv) {
    var uHtml = _avatarImgHTML(userProfile.avatar, userProfile.name);
    if (uHtml) pcAv.innerHTML = uHtml; else pcAv.textContent = String(userProfile.avatar || '🙂').slice(0,8);
  }
}

// ═══════════════════════════════════════════════════════════════════
//  Image Cropper (shared by avatar, chat bg, lock wallpaper)
// ═══════════════════════════════════════════════════════════════════
var _cropCallback = null;
var _cropBound = false, _cropLoaded = false, _cropMinScale = 0.3;
var _cropConfig = { size: 200, round: true };
var _cropState = { x: 0, y: 0, scale: 1, imgW: 0, imgH: 0, dragging: false, lastX: 0, lastY: 0 };

function showImageCropper(dataUrl, config, callback) {
  _cropCallback = callback;
  _cropConfig = config || { size: 200, round: true };
  _cropState = { x: 0, y: 0, scale: 1, imgW: 0, imgH: 0, dragging: false, lastX: 0, lastY: 0 };

  var overlay = document.getElementById('cropOverlay');
  // Ensure overlay starts clean
  overlay.classList.remove('show');
  var container = document.getElementById('cropContainer');
  var img = document.getElementById('cropImage');

  // Set container shape
  var size = Math.min(window.innerWidth - 40, _cropConfig.size);
  container.style.width = size + 'px';
  container.style.height = size + 'px';
  container.className = 'crop-container' + (_cropConfig.round ? '' : ' rect');

  _cropLoaded = false;
  img.onload = function() {
    if (!img.naturalWidth || !img.naturalHeight) { overlay.classList.remove('show'); showToast(PI18n.t("81b79dc49d41ef")); return; }
    _cropLoaded = true;
    _cropState.imgW = img.naturalWidth;
    _cropState.imgH = img.naturalHeight;
    _cropMinScale = size / Math.min(_cropState.imgW, _cropState.imgH);
    _cropState.scale = _cropMinScale;
    _cropState.x = (size - _cropState.imgW * _cropState.scale) / 2;
    _cropState.y = (size - _cropState.imgH * _cropState.scale) / 2;
    applyCropTransform();
  };
  img.onerror = function() {
    _cropLoaded = false;
    overlay.classList.remove('show');
    showToast(PI18n.t("81b79dc49d41ef"));
  };
  img.src = dataUrl;
  overlay.classList.add('show');
  if (!_cropBound) {
    _cropBound = true;
    container.addEventListener('touchstart', cropTouchStart, { passive: false });
    container.addEventListener('touchmove', cropTouchMove, { passive: false });
    container.addEventListener('touchend', cropTouchEnd);
    container.addEventListener('mousedown', cropMouseDown);
    window.addEventListener('mousemove', cropMouseMove);
    window.addEventListener('mouseup', cropMouseUp);
    container.addEventListener('wheel', cropWheel, { passive: false });
  }
}

function applyCropTransform() {
  var img = document.getElementById('cropImage');
  img.style.transform = 'translate(' + _cropState.x + 'px,' + _cropState.y + 'px) scale(' + _cropState.scale + ')';
}

function clampCropPosition() {
  var container = document.getElementById('cropContainer');
  var size = parseInt(container.style.width);
  var imgW = _cropState.imgW * _cropState.scale;
  var imgH = _cropState.imgH * _cropState.scale;
  _cropState.x = Math.min(0, Math.max(size - imgW, _cropState.x));
  _cropState.y = Math.min(0, Math.max(size - imgH, _cropState.y));
}

// Touch handlers
function cropTouchStart(e) {
  if (e.touches.length === 1) {
    _cropState.dragging = true;
    _cropState.lastX = e.touches[0].clientX;
    _cropState.lastY = e.touches[0].clientY;
  } else if (e.touches.length === 2) {
    _cropState.dragging = false;
    _cropState.pinchStart = Math.hypot(
      e.touches[0].clientX - e.touches[1].clientX,
      e.touches[0].clientY - e.touches[1].clientY
    );
    _cropState.scaleStart = _cropState.scale;
  }
  e.preventDefault();
}

function cropTouchMove(e) {
  if (_cropState.dragging && e.touches.length === 1) {
    var dx = e.touches[0].clientX - _cropState.lastX;
    var dy = e.touches[0].clientY - _cropState.lastY;
    _cropState.x += dx; _cropState.y += dy;
    _cropState.lastX = e.touches[0].clientX;
    _cropState.lastY = e.touches[0].clientY;
    clampCropPosition();
    applyCropTransform();
  } else if (e.touches.length === 2) {
    var dist = Math.hypot(
      e.touches[0].clientX - e.touches[1].clientX,
      e.touches[0].clientY - e.touches[1].clientY
    );
    _cropState.scale = Math.max(_cropMinScale, Math.min(Math.max(3,_cropMinScale*4), _cropState.scaleStart * dist / _cropState.pinchStart));
    clampCropPosition();
    applyCropTransform();
  }
  e.preventDefault();
}

function cropTouchEnd(e) { _cropState.dragging = false; }

// Mouse handlers
function cropMouseDown(e) {
  _cropState.dragging = true;
  _cropState.lastX = e.clientX;
  _cropState.lastY = e.clientY;
  e.preventDefault();
}
function cropMouseMove(e) {
  if (!_cropState.dragging) return;
  _cropState.x += e.clientX - _cropState.lastX;
  _cropState.y += e.clientY - _cropState.lastY;
  _cropState.lastX = e.clientX; _cropState.lastY = e.clientY;
  clampCropPosition();
  applyCropTransform();
}
function cropMouseUp(e) { _cropState.dragging = false; }

function cropWheel(e) {
  var delta = e.deltaY > 0 ? -0.1 : 0.1;
  _cropState.scale = Math.max(_cropMinScale, Math.min(Math.max(3,_cropMinScale*4), _cropState.scale + delta));
  clampCropPosition();
  applyCropTransform();
  e.preventDefault();
}

function confirmCrop() {
  if (!_cropLoaded) { showToast(PI18n.t("f3c74c8d598da9")); return; }
  var container = document.getElementById('cropContainer');
  var size = parseInt(container.style.width);
  var img = document.getElementById('cropImage');

  var canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  var ctx = canvas.getContext('2d');

  // Draw cropped region
  var sx = (-_cropState.x / _cropState.scale);
  var sy = (-_cropState.y / _cropState.scale);
  var sw = size / _cropState.scale;
  ctx.drawImage(img, sx, sy, sw, sw, 0, 0, size, size);

  var result = canvas.toDataURL('image/jpeg', 0.85);
  var cb = _cropCallback; // cleanupCrop clears it — capture first (was: callback never fired)
  cleanupCrop();
  if (cb) cb(result);
}

function cancelCrop() {
  cleanupCrop();
}

function cleanupCrop() {
  var overlay = document.getElementById('cropOverlay');
  var img = document.getElementById('cropImage');
  if (overlay) overlay.classList.remove('show');
  if (img) { img.onload = null; img.onerror = null; img.removeAttribute('src'); }
  _cropCallback = null;
  _cropLoaded = false;
  _cropState.dragging = false;
  // Listeners stay bound once (_cropBound); they only act while overlay is in use.
}

// ── Shared: compress an image data URL to avatar size ──────────────
function compressAndSaveAvatar(target, dataUrl) {
  var img = new Image();
  img.onload = function() {
    var canvas = document.createElement('canvas');
    var maxSize = 200;
    var scale = Math.min(maxSize / img.width, maxSize / img.height, 1);
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    var ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    var compressed = canvas.toDataURL('image/jpeg', 0.6);
    if (target === 'user') {
      userProfile.avatar = compressed;
      var preview = document.getElementById('peaPreview');
      if (preview) { preview.innerHTML = ''; var pi = document.createElement('img'); pi.alt = ''; pi.src = compressed; preview.appendChild(pi); }
    } else {
      bresProfile.avatar = compressed;
    }
    saveData();
    updateAvatars();
    renderMoments();
    showToast(PI18n.t("ab59f7e21a1fa1"));
  };
  img.onerror = function() { showToast(PI18n.t("81b79dc49d41ef")); };
  img.src = dataUrl;
}

function uploadAvatar(target, input) {
  var file = input.files && input.files[0];
  if (!file) return;
  if (file.size > 10 * 1024 * 1024) { showToast(PI18n.t("85789f717583f4")); input.value = ''; return; }
  if (file.type && file.type.indexOf('image/') !== 0) { showToast(PI18n.t("35fc560913c0d4")); input.value = ''; return; }
  var reader = new FileReader();
  reader.onload = function(e) { compressAndSaveAvatar(target, e.target.result); };
  reader.onerror = function() { showToast(PI18n.t("fbbc786e8f5959")); };
  reader.readAsDataURL(file);
  input.value = '';
}

// ── Export: App shares via system sheet, Browser uses <a download> ───


// ── App import: read file from path ─────────────────────────────────
function clearAvatar(target) {
  if (!confirm(PI18n.t("17de6efe7207a5"))) return;
  if (target === 'user') {
    userProfile.avatar = '';
    var preview = document.getElementById('peaPreview');
    if (preview) preview.innerHTML = '🙂';
  } else {
    bresProfile.avatar = '';
  }
  saveData();
  updateAvatars();
  renderMoments();
  showToast(PI18n.t("e46b0f87f1864d"));
}

function triggerFileInput(id) {
  var el = document.getElementById(id);
  if (el) el.click();
}



