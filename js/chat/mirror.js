// ===== js/chat/mirror.js — 镜像输入框（本地模拟版）=====
// 灵感与交互参考 2046945334-oss/mirror-typing（CC BY-NC 4.0）：
// https://github.com/2046945334-oss/mirror-typing
// 本文件为 p-ent-phone 内的独立实现并已修改适配：只把模型正常回复的
// 公开文本在本地演成草稿，不额外调用 API、不联网、不持久化轨迹，
// 不展示内部推理/工具调用/私密标记。开关默认关。
(function () {
  var KEY = 'pent_mirror_typing';
  var _active = false, _expanded = false, _viewed = false, _last = '', _hideTimer = null, _pressTimer = null, _longPressed = false;

  function cfg() {
    try {
      var raw = PStore.ls.getRaw(KEY);
      var o = raw ? JSON.parse(raw) : null;
      return { on: !!(o && o.on === true) };
    } catch (e) { return { on: false }; }
  }
  function set(on) {
    var c = { on: !!on };
    try {
      PStore.ls.setJSON(KEY, c);
    } catch (e) {}
    if (!c.on) cancel();
    return c;
  }
  function el(id) { return document.getElementById(id); }
  function render(status) {
    var bar = el('pmirrorBar'), text = el('pmirrorText'), st = el('pmirrorStatus'), hint = el('pmirrorHint');
    if (!bar || !text || !st) return;
    var mutate=function(){bar.hidden = !_active;
    bar.classList.toggle('expanded', _expanded);
    text.textContent = _last || PI18n.t("240e83c9d70dff");
    st.textContent = status || PI18n.t("a398efc4b17ec6");
    if (hint) hint.textContent = (_viewed ? PI18n.t("64d3ba9446262c") : '') + (_expanded ? PI18n.t("c89b190371c47b") : PI18n.t("888e78b8a71bb3"));};
    if(typeof pchatMutate==='function')pchatMutate(mutate);else mutate();
  }
  function start() {
    if (!cfg().on) return false;
    clearTimeout(_hideTimer);
    _active = true; _expanded = false; _viewed = false; _last = '';
    render('打字中');
    return true;
  }
  function draft(text) {
    if (!_active || !cfg().on) return;
    var next = String(text || '').replace(/\s+$/g, '').slice(0, 2000);
    var editing = !!(_last && next && next.indexOf(_last) !== 0);
    _last = next;
    render(editing ? '改稿中' : '打字中');
  }
  function finish(text) {
    if (!_active) return;
    if (text) _last = String(text).slice(0, 2000);
    render('已发送');
    clearTimeout(_hideTimer);
    _hideTimer = setTimeout(cancel, 900);
  }
  function cancel() {
    clearTimeout(_hideTimer); clearTimeout(_pressTimer);
    _active = false; _expanded = false; _viewed = false; _last = '';
    var bar = el('pmirrorBar');
    var mutate=function(){if (bar) { bar.hidden = true; bar.classList.remove('expanded'); }
    var text = el('pmirrorText'); if (text) text.textContent = '';};
    if(typeof pchatMutate==='function')pchatMutate(mutate);else mutate();
  }
  function bind() {
    var bar = el('pmirrorBar');
    if (!bar || bar._pmirrorBound) return;
    bar._pmirrorBound = true;
    bar.addEventListener('pointerdown', function () {
      _longPressed = false;
      clearTimeout(_pressTimer);
      _pressTimer = setTimeout(function () {
        _longPressed = true; _expanded = true; _viewed = true; render();
      }, 450);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
      bar.addEventListener(ev, function () {
        clearTimeout(_pressTimer);
        if (_longPressed) { _expanded = false; render(); }
      });
    });
    bar.addEventListener('click', function () {
      if (_longPressed) { _longPressed = false; return; }
      _expanded = !_expanded;
      if (_expanded) _viewed = true;
      render();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();

  window.pmirrorCfg = cfg;
  window.pmirrorSet = set;
  window.pmirrorStart = start;
  window.pmirrorDraft = draft;
  window.pmirrorFinish = finish;
  window.pmirrorCancel = cancel;
  window.pmirrorState = function () { return { active: _active, expanded: _expanded, viewed: _viewed, text: _last }; };
})();
