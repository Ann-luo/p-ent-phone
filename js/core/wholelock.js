// ===== js/core/wholelock.js — 整 App 锁 =====
// 进 App 输密码、切后台回来再输；开关默认关。密码类型可选：
// 数字 PIN / 图案 / 文字密码。找回：安全问题+答案，答对可重置密码。
// 密码与答案只存哈希，不存明文。系统通知点进来先过锁，解锁后再进目标 App。
(function () {
  var KEY = 'pent_wholelock';
  var MODES = { pin: '数字 PIN（4-6 位）', pattern: '图案（3x3 至少 4 点）', text: '文字密码（至少 4 位）' };

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function toast(m) { if (typeof showToast === 'function') showToast(m); }
  function hash(s) { // 本地小锁防君子：双哈希+盐，不存明文
    var h1 = 5381, h2 = 52711;
    s = 'pent-wholelock:' + s;
    for (var i = 0; i < s.length; i++) {
      h1 = ((h1 << 5) + h1 + s.charCodeAt(i)) >>> 0;
      h2 = ((h2 << 5) + h2 ^ s.charCodeAt(i)) >>> 0;
    }
    return h1.toString(36) + '.' + h2.toString(36);
  }
  function normAns(s) { return String(s || '').trim().toLowerCase().replace(/\s+/g, ' '); }

  function cfg() {
    var d = { enabled: false, mode: 'pin', cred: '', q: '', aCred: '' };
    try {
      var v = PStore.ls.getJSON(KEY, null);
      if (v && typeof v === 'object') { for (var k in d) if (v[k] !== undefined) d[k] = v[k]; }
    } catch (e) {}
    if (!MODES[d.mode]) d.mode = 'pin';
    return d;
  }
  function save(patch) {
    var c = cfg(); for (var k in patch) c[k] = patch[k];
    // 保存必须回读校验：旧版写失败也静默吞掉，界面还报已保存，
    // 用户勾选启用时才发现没存上（勾不了/数据全没了）。
    try {
      PStore.ls.setJSON(KEY, c);
      var back = PStore.ls.getJSON(KEY, null);
      if (!back || back.cred !== c.cred || back.enabled !== c.enabled || back.mode !== c.mode) return null;
    } catch (e) { return null; }
    return c;
  }
  function ready(c) { return !!(c.cred && c.q && c.aCred); }
  function active() { var c = cfg(); return !!(c.enabled && ready(c)); }

  var _locked = false;
  var _pendingTarget = null;
  window.pwlIsLocked = function () { return _locked; };

  // ── 锁屏覆盖层 ──
  var _ov = null, _seq = [], _pinBuf = '', _view = 'unlock'; // unlock | forgot | reset
  var _resetSeq = [];

  function dotsHTML(fn, id) {
    var h = '<div id="' + id + '" style="display:inline-grid;grid-template-columns:repeat(3,56px);gap:14px">';
    for (var i = 0; i < 9; i++) {
      h += '<button type="button" data-dot="' + i + '" onclick="' + fn + '(' + i + ',this)" ' +
        'style="width:56px;height:56px;border-radius:50%;border:2px solid var(--accent,#7ab648);background:rgba(255,255,255,.08);cursor:pointer;font-size:16px;color:var(--ink,#333)">●</button>';
    }
    return h + '</div>';
  }
  function keypadHTML() {
    var h = '<div id="pwlPinDots" style="font-size:22px;letter-spacing:8px;min-height:30px"></div>' +
      '<div style="display:inline-grid;grid-template-columns:repeat(3,68px);gap:12px;margin-top:10px">';
    ['1','2','3','4','5','6','7','8','9','','0','⌫'].forEach(function (d) {
      if (!d) { h += '<div></div>'; return; }
      h += '<button type="button" onclick="pwlPinTap(\'' + d + '\')" style="width:68px;height:68px;border-radius:50%;' +
        'border:1.5px solid var(--accent,#7ab648);background:rgba(255,255,255,.08);font-size:24px;cursor:pointer;color:var(--ink,#333)">' + d + '</button>';
    });
    return h + '</div>';
  }
  function credInputHTML(mode, idPrefix) {
    if (mode === 'pattern') return dotsHTML(idPrefix === 'pwlReset' ? 'pwlResetTap' : 'pwlUnlockTap', idPrefix + 'Dots');
    if (mode === 'pin') return keypadHTML();
    return '<input id="' + idPrefix + "Text\" type=\"password\" placeholder=\"输入文字密码\" data-pi-placeholder=\"e3c3239a64112e\" autocomplete=\"off\" " +
      'style="width:100%;max-width:280px;padding:13px;border-radius:12px;border:1px solid var(--line,#ccc);' +
      'background:var(--cream-card,#fff);color:var(--ink,#333);font-size:16px;text-align:center;box-sizing:border-box">' +
      "<br><button class=\"pent-btn\" style=\"width:100%;max-width:280px;margin-top:12px\" onclick=\"pwlTextGo()\"><!--pi:70fba17fffb72f-->解锁<!--/pi--></button>";
  }

  function render() {
    if (!_ov) return;
    var c = cfg();
    var h = '<div style="text-align:center;padding:24px 20px;width:100%;max-width:360px;box-sizing:border-box">' +
      '<div style="font-size:44px">🔐</div>' +
      "<div style=\"font-weight:700;font-size:19px;margin:8px 0 2px;color:var(--ink,#333)\"><!--pi:d8af1b76c61a65-->p-ent-phone 已锁定<!--/pi--></div>";
    if (_view === 'unlock') {
      h += "<div style=\"font-size:13px;opacity:.75;margin-bottom:18px;color:var(--ink,#333)\"><!--pi:2087c777c06fef-->输入<!--/pi-->" +
        (c.mode === 'pattern' ? PI18n.t("9fbb8e9f1ade18") : c.mode === 'text' ? PI18n.t("ac6e1bbb6f4234") : 'PIN') + "<!--pi:f88182fcd575be-->进入<!--/pi--></div>" +
        credInputHTML(c.mode, 'pwlUnlock') +
        '<div id="pwlErr" style="color:#d33;font-size:13px;min-height:20px;margin-top:12px"></div>' +
        '<button type="button" onclick="pwlForgot()" style="border:none;background:none;color:var(--accent,#7ab648);' +
        'cursor:pointer;font-size:13.5px;padding:8px">忘记密码？用安全问题找回</button>';
    } else if (_view === 'forgot') {
      h += "<div style=\"font-size:13px;opacity:.75;margin-bottom:14px;color:var(--ink,#333)\"><!--pi:ca36c31ddca46c-->回答安全问题，答对就能重置密码<!--/pi--></div>" +
        '<div style="font-weight:600;margin-bottom:10px;color:var(--ink,#333)">' + esc(c.q) + '</div>' +
        "<input id=\"pwlAns\" type=\"text\" placeholder=\"你的答案\" data-pi-placeholder=\"5f6e7cbfd5083b\" autocomplete=\"off\" " +
        'style="width:100%;max-width:280px;padding:13px;border-radius:12px;border:1px solid var(--line,#ccc);' +
        'background:var(--cream-card,#fff);color:var(--ink,#333);font-size:16px;text-align:center;box-sizing:border-box">' +
        '<div id="pwlErr" style="color:#d33;font-size:13px;min-height:20px;margin-top:10px"></div>' +
        "<button class=\"pent-btn\" style=\"width:100%;max-width:280px\" onclick=\"pwlAnsGo()\"><!--pi:578c3d9f8fa413-->验证答案<!--/pi--></button>" +
        "<br><button type=\"button\" onclick=\"pwlBack()\" style=\"border:none;background:none;color:var(--accent,#7ab648);cursor:pointer;font-size:13.5px;padding:8px\"><!--pi:0ee46c3567d7d5-->← 返回输入密码<!--/pi--></button>";
    } else { // reset
      h += "<div style=\"font-size:13px;opacity:.75;margin-bottom:14px;color:var(--ink,#333)\"><!--pi:aa92c4656c9d22-->答案正确 ✅ 设置新密码（<!--/pi-->" + PI18n.s(MODES[c.mode]) + '）</div>';
      if (c.mode === 'pattern') {
        h += dotsHTML('pwlResetTap', 'pwlResetDots') +
          "<div id=\"pwlResetHint\" style=\"font-size:12.5px;opacity:.75;margin-top:8px;color:var(--ink,#333)\"><!--pi:8d08d0bcf8b938-->依次点至少 4 个圆点<!--/pi--></div>";
      } else {
        h += '<input id="pwlResetText" type="' + (c.mode === 'pin' ? 'password' : 'password') + '"' +
          (c.mode === 'pin' ? ' inputmode="numeric"' : '') +
          ' placeholder="' + (c.mode === 'pin' ? '新 PIN（4-6 位数字）' : '新文字密码（至少 4 位）') + '" autocomplete="off" ' +
          'style="width:100%;max-width:280px;padding:13px;border-radius:12px;border:1px solid var(--line,#ccc);' +
          'background:var(--cream-card,#fff);color:var(--ink,#333);font-size:16px;text-align:center;box-sizing:border-box">';
      }
      h += '<div id="pwlErr" style="color:#d33;font-size:13px;min-height:20px;margin-top:10px"></div>' +
        "<button class=\"pent-btn\" style=\"width:100%;max-width:280px\" onclick=\"pwlResetGo()\"><!--pi:b8b062e8d47ff7-->保存新密码并进入<!--/pi--></button>";
    }
    h += '</div>';
    _ov.innerHTML = h;
    if (_view === 'unlock' && c.mode === 'pin') pinDots();
    var focusEl = _ov.querySelector('#pwlUnlockText,#pwlAns,#pwlResetText');
    if (focusEl) {
      focusEl.focus();
      focusEl.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        if (_view === 'forgot') window.pwlAnsGo();
        else if (_view === 'reset') window.pwlResetGo();
        else window.pwlTextGo();
      });
    }
  }
  function pinDots() {
    var el = document.getElementById('pwlPinDots');
    if (el) el.textContent = _pinBuf.replace(/./g, '●');
  }
  function err(m) { var e = document.getElementById('pwlErr'); if (e) e.textContent = m; }
  function markDot(el, n) {
    if (el) { el.style.background = 'var(--accent,#7ab648)'; el.style.color = '#fff'; el.textContent = n; }
  }
  function clearDots() {
    if (!_ov) return;
    _ov.querySelectorAll('[data-dot]').forEach(function (d) {
      d.style.background = 'rgba(255,255,255,.08)'; d.style.color = 'var(--ink,#333)'; d.textContent = '●';
    });
  }

  // 尝试冷却：连续错 5 次锁 30 秒，之后翻倍（上限 5 分钟），重启 App 不清零
  function failState() {
    try { return PStore.ls.getJSON('pent_wholelock_fail', {}) || {}; } catch (e) { return {}; }
  }
  function cooldownLeft() {
    return Math.max(0, Math.ceil(((failState().until || 0) - Date.now()) / 1000));
  }
  function failHit() {
    var st = failState(); st.n = (st.n || 0) + 1; var wait = 0;
    if (st.n >= 5) { wait = Math.min(300, 30 * Math.pow(2, st.n - 5)); st.until = Date.now() + wait * 1000; }
    try { PStore.ls.setJSON('pent_wholelock_fail', st); } catch (e) {}
    return wait;
  }
  function failReset() { try { PStore.ls.remove('pent_wholelock_fail'); } catch (e) {} }
  function tryUnlock(val) {
    var c = cfg();
    var cd = cooldownLeft();
    if (cd > 0) { err('试错太多次，' + cd + ' 秒后再试'); _seq = []; _pinBuf = ''; clearDots(); pinDots(); return false; }
    if (hash(val) === c.cred) { failReset(); unlock(); return true; }
    var wait = failHit();
    err(wait > 0 ? '试错太多次，锁定 ' + wait + ' 秒' : (c.mode === 'pattern' ? '图案' : '密码') + '不对，再试一次');
    _seq = []; _pinBuf = ''; clearDots(); pinDots();
    var t = document.getElementById('pwlUnlockText'); if (t) t.value = '';
    return false;
  }
  function unlock() {
    _locked = false; _seq = []; _pinBuf = ''; _view = 'unlock';
    if (_ov) { _ov.remove(); _ov = null; }
    var t = _pendingTarget; _pendingTarget = null;
    if (t) setTimeout(function () { openTarget(t); }, 60);
  }
  function openTarget(t) {
    // 锁顺序：整 App 锁 → 桌面锁（点击解锁）→ 聊天锁/AI 小手机锁。
    // 不许在这里替用户点掉桌面锁（旧版 plsUnlock 直达 = 绕过一层，
    // 还和桌面锁恢复上个 App 的定时器打架）。桌面锁还锁着就排队，
    // 等用户点开桌面锁后由 plsUnlock 打开目标；聊天锁仍由 popenApp 触发。
    if (typeof _plsLocked !== 'undefined' && _plsLocked) {
      window._pPendingAfterDesktop = t;
      return;
    }
    setTimeout(function () { try { popenApp(t); } catch (e) {} }, 60);
  }

  window.pwlLockNow = function () {
    if (!active() || _locked) return false;
    _locked = true; _view = 'unlock'; _seq = []; _pinBuf = '';
    _ov = document.createElement('div');
    _ov.id = 'pwlOverlay';
    _ov.style.cssText = 'position:fixed;inset:0;z-index:99999999;background:var(--cream,#f7f4e3);' +
      'display:flex;align-items:center;justify-content:center;overflow-y:auto';
    document.body.appendChild(_ov);
    render();
    return true;
  };
  // 系统通知点进来：先过整 App 锁，解锁后再进目标 App
  window.pwlOpenTarget = function (t) {
    t = String(t || '').replace(/[^A-Za-z0-9_]/g, '');
    if (!t) return;
    if (active() && (_locked || window.pwlLockNow())) { _pendingTarget = t; return; }
    openTarget(t);
  };

  window.pwlPinTap = function (d) {
    if (d === '⌫') { _pinBuf = _pinBuf.slice(0, -1); pinDots(); return; }
    if (_pinBuf.length >= 6) return;
    _pinBuf += d; pinDots();
    // 4-6 位：满 6 位自动验；4/5 位等一下下没继续输也验（防卡住）
    var buf = _pinBuf;
    setTimeout(function () {
      if (_locked && _view === 'unlock' && _pinBuf === buf && buf.length >= 4) tryUnlock(buf);
    }, _pinBuf.length >= 6 ? 120 : 700);
  };
  window.pwlUnlockTap = function (i, el) {
    if (_seq.indexOf(i) >= 0) return;
    _seq.push(i); markDot(el, _seq.length);
    if (_seq.length >= 4) {
      var seq = _seq.join('-');
      setTimeout(function () {
        if (_locked && _view === 'unlock' && _seq.join('-') === seq) tryUnlock(seq);
      }, 650);
    }
  };
  window.pwlTextGo = function () {
    var t = document.getElementById('pwlUnlockText');
    tryUnlock(t ? t.value : '');
  };
  window.pwlForgot = function () { _view = 'forgot'; _seq = []; _pinBuf = ''; render(); };
  window.pwlBack = function () { _view = 'unlock'; render(); };
  window.pwlAnsGo = function () {
    var c = cfg();
    var t = document.getElementById('pwlAns');
    var cd = cooldownLeft();
    if (cd > 0) { err('试错太多次，' + cd + ' 秒后再试'); return; }
    if (t && hash(normAns(t.value)) === c.aCred) {
      failReset();
      _view = 'reset'; _resetSeq = []; render();
    } else {
      var wait = failHit();
      err(wait > 0 ? '试错太多次，锁定 ' + wait + ' 秒' : '答案不对，再想想？');
      if (t) t.value = '';
    }
  };
  window.pwlResetTap = function (i, el) {
    if (_resetSeq.indexOf(i) >= 0) return;
    _resetSeq.push(i); markDot(el, _resetSeq.length);
    var hint = document.getElementById('pwlResetHint');
    if (hint) hint.textContent = PI18n.t("52c963128eab12") + _resetSeq.length + PI18n.t("5a6ac1e7470677");
  };
  function validateCred(mode, val) {
    if (mode === 'pin') return /^\d{4,6}$/.test(val) ? '' : 'PIN 要 4-6 位数字';
    if (mode === 'pattern') return val.split('-').length >= 4 ? '' : '图案至少连 4 个点';
    return val.length >= 4 ? '' : '文字密码至少 4 位';
  }
  window.pwlResetGo = function () {
    var c = cfg(), val;
    if (c.mode === 'pattern') val = _resetSeq.join('-');
    else { var t = document.getElementById('pwlResetText'); val = t ? t.value.trim() : ''; }
    var bad = validateCred(c.mode, val);
    if (bad) { err(bad); return; }
    save({ cred: hash(val) });
    toast(PI18n.t("4880a1db7a6bb2"));
    unlock();
  };

  // 进 App 上锁 + 切后台回来再上锁
  function arm() { if (window.pentLockGuard && pentLockGuard.active()) return; if (active()) window.pwlLockNow(); }
  document.addEventListener('visibilitychange', function () { if (document.hidden) arm(); });
  window.addEventListener('pageshow', arm);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arm);
  else arm();

  // ── 设置界面 ──
  var _setSeq = [];
  window.pwlSettingsHTML = function () {
    var c = cfg();
    var h = (typeof PUI !== 'undefined' && PUI.sectionTitle) ? PUI.sectionTitle(PI18n.t("21f3289404b154"))
      : "<div style=\"font-weight:700;margin:12px 0 8px\"><!--pi:21f3289404b154-->🔐 整 App 锁<!--/pi--></div>";
    h += "<div style=\"font-size:12.5px;opacity:.8;margin-bottom:8px\"><!--pi:b0bc4439eb9d0d-->进 App 要输密码，切到后台再回来也要输。<!--/pi-->" +
      "<!--pi:c9ca9644edfc61-->密码类型可选数字 PIN / 图案 / 文字密码；忘了可用安全问题找回重置。密码和答案只存哈希。<!--/pi--></div>";
    h += '<label style="display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid var(--line,#ddd);border-radius:12px;margin-bottom:8px;cursor:pointer">' +
      '<input type="checkbox" id="pwlEnableBox" ' + (c.enabled ? 'checked' : '') + ' onchange="pwlEnable(this.checked,this)" style="width:20px;height:20px;margin-top:2px">' +
      "<span><b><!--pi:243b2d1eecefb9-->启用整 App 锁<!--/pi--></b><br><span id=\"pwlStatusText\" style=\"font-size:12.5px;opacity:.78\">" +
      (ready(c) ? PI18n.t("87dfbb8154ae2a") + PI18n.s(MODES[c.mode]) + PI18n.t("0693455b41449e") : PI18n.t("5d0d973d70d9be")) + '</span></span></label>';
    h += '<select onchange="pwlMode(this.value)" style="width:100%;padding:10px 12px;border-radius:11px;border:1px solid var(--line,#ccc);background:var(--cream-card,#fff);color:var(--ink,#333);font-size:13.5px;margin-bottom:7px">' +
      Object.keys(MODES).map(function (m) {
        return '<option value="' + m + '"' + (c.mode === m ? ' selected' : '') + '>' + PI18n.s(MODES[m]) + '</option>';
      }).join('') + '</select>';
    if (c.mode === 'pattern') {
      h += '<div style="text-align:center;margin:6px 0">' + dotsHTML('pwlSetTap', 'pwlSetDots') +
        "<div id=\"pwlSetHint\" style=\"font-size:12px;opacity:.75\"><!--pi:8d08d0bcf8b938-->依次点至少 4 个圆点<!--/pi--></div></div>";
    } else {
      h += '<input id="pwlSetCred" type="password" ' + (c.mode === 'pin' ? 'inputmode="numeric" ' : '') +
        'placeholder="' + esc(PI18n.s(c.mode === 'pin' ? '设置/修改 PIN（4-6 位数字）' : '设置/修改文字密码（至少 4 位）')) + '" autocomplete="off" ' +
        'style="width:100%;padding:11px 12px;border-radius:11px;border:1px solid var(--line,#ccc);background:var(--cream-card,#fff);color:var(--ink,#333);font-size:14px;margin-bottom:7px;box-sizing:border-box">';
    }
    h += '<input id="pwlSetQ" type="text" value="' + esc(c.q) + "\" placeholder=\"安全问题，如：我最喜欢的歌是？\" data-pi-placeholder=\"8af29366506de4\" " +
      'style="width:100%;padding:11px 12px;border-radius:11px;border:1px solid var(--line,#ccc);background:var(--cream-card,#fff);color:var(--ink,#333);font-size:14px;margin-bottom:7px;box-sizing:border-box">' +
      "<input id=\"pwlSetA\" type=\"text\" placeholder=\"安全问题答案（找回时要答对）\" data-pi-placeholder=\"18a46854d7c5b6\" autocomplete=\"off\" " +
      'style="width:100%;padding:11px 12px;border-radius:11px;border:1px solid var(--line,#ccc);background:var(--cream-card,#fff);color:var(--ink,#333);font-size:14px;margin-bottom:7px;box-sizing:border-box">' +
      "<button class=\"pent-btn\" style=\"width:100%;margin-bottom:8px\" onclick=\"pwlSave()\"><!--pi:6c1aa29e8c4812-->🔐 保存并开启整 App 锁<!--/pi--></button>" +
      "<div style=\"font-size:12px;opacity:.75;margin-bottom:8px\"><!--pi:fbe950304b5a4e-->保存后密码和答案输入框会清空（只存哈希，不回显），安全问题会保留显示；上面勾选自动打上就是已开启。<!--/pi--></div>";
    return h;
  };
  window.pwlSetTap = function (i, el) {
    if (_setSeq.indexOf(i) >= 0) return;
    _setSeq.push(i); markDot(el, _setSeq.length);
    var hint = document.getElementById('pwlSetHint');
    if (hint) hint.textContent = PI18n.t("52c963128eab12") + _setSeq.length + PI18n.t("5a6ac1e7470677");
  };
  function refreshSettings() { if (typeof prSettings === 'function') prSettings(); }
  function setStatusText() {
    var c = cfg();
    var el = document.getElementById('pwlStatusText');
    if (el) el.textContent = ready(c)
      ? (PI18n.t("87dfbb8154ae2a") + PI18n.s(MODES[c.mode]) + PI18n.t("0693455b41449e") + (c.enabled ? PI18n.t("ee0347826cf3b3") : PI18n.t("814270b85990e4")))
      : PI18n.t("5d0d973d70d9be");
    var box = document.getElementById('pwlEnableBox');
    if (box) box.checked = !!c.enabled;
  }
  window.pwlEnable = function (on, el) {
    var c = cfg();
    if (on && !ready(c)) {
      // 不重渲染整页：旧版 refreshSettings 会把刚填的密码/问题/答案全清掉，
      // 看起来像数据全没了、勾选也勾不上。只把勾选弹回去 + 提示。
      if (el) el.checked = false;
      toast(PI18n.t("fed8e1796f2852"));
      var credEl = document.getElementById('pwlSetCred');
      if (credEl) credEl.focus();
      return;
    }
    if (!save({ enabled: !!on })) {
      if (el) el.checked = !on;
      toast(PI18n.t("6d4439112d0618"));
      return;
    }
    toast(on ? PI18n.t("2d209aafa8242c") : PI18n.t("56ca2f0252f789"));
    setStatusText();
  };
  window.pwlMode = function (mode) {
    if (!MODES[mode]) return;
    // 换类型要重设密码，先关锁防锁死；已填的安全问题/答案保留，不许被重渲染清掉
    var qEl = document.getElementById('pwlSetQ'), aEl = document.getElementById('pwlSetA');
    var keepQ = qEl ? qEl.value : '', keepA = aEl ? aEl.value : '';
    _setSeq = [];
    if (!save({ mode: mode, cred: '', enabled: false })) {
      toast(PI18n.t("529a5178674a0f"));
      return;
    }
    toast(PI18n.t("a5449e2c8e534d"));
    refreshSettings();
    var q2 = document.getElementById('pwlSetQ'), a2 = document.getElementById('pwlSetA');
    if (q2 && keepQ) q2.value = keepQ;
    if (a2 && keepA) a2.value = keepA;
  };
  window.pwlSave = function () {
    var c = cfg(), val;
    if (c.mode === 'pattern') val = _setSeq.join('-');
    else { var e = document.getElementById('pwlSetCred'); val = e ? e.value.trim() : ''; }
    var qEl = document.getElementById('pwlSetQ'), aEl = document.getElementById('pwlSetA');
    var q = qEl ? qEl.value.trim() : '', a = aEl ? aEl.value : '';
    var patch = { enabled: true }; // 保存即开启，省得保存完再去勾选还勾不上
    if (val) {
      var bad = validateCred(c.mode, val);
      if (bad) { toast('🔐 ' + bad + PI18n.t("9df02cbdf267de")); return; }
      patch.cred = hash(val);
    } else if (!c.cred) { toast(PI18n.t("3c842f5b613f91")); return; }
    if (!q) { toast(PI18n.t("309760e50a50d3")); return; }
    patch.q = q;
    if (normAns(a)) patch.aCred = hash(normAns(a));
    else if (!c.aCred) { toast(PI18n.t("5d023c0dfba3c1")); return; }
    if (!save(patch)) {
      toast(PI18n.t("57b8296c770e19"));
      return;
    }
    _setSeq = [];
    // 只清密码/答案框（哈希存储不回显），不重渲染整页、不清其他设置输入
    var credEl = document.getElementById('pwlSetCred');
    if (credEl) credEl.value = '';
    if (aEl) aEl.value = '';
    var dots = document.getElementById('pwlSetDots');
    if (dots) dots.querySelectorAll('[data-dot]').forEach(function (d) {
      d.style.background = 'rgba(255,255,255,.08)'; d.style.color = 'var(--ink,#333)'; d.textContent = '●';
    });
    setStatusText();
    toast(PI18n.t("a359b9ef609ee4"));
  };

  window._pwl = { cfg: cfg, save: save, hash: hash, active: active, ready: ready };
})();
