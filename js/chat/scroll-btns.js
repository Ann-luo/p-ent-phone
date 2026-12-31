// ===== js/chat/scroll-btns.js — 聊天滚动按钮 =====
// 阶段1拆分: 原 index.html 内联脚本第 65-79 行, 顺序与全局作用域不变。


        var _scrollBtnsTimer = null;
        var _showScrollBtns = function() {
          var s = document.getElementById('scrollBtns');
          s.style.display = 'flex'; clearTimeout(_scrollBtnsTimer);
          _scrollBtnsTimer = setTimeout(function() { s.style.display = 'none'; }, 2500);
        };
        document.getElementById('messages').addEventListener('scroll', _showScrollBtns);
        document.getElementById('messages').addEventListener('mouseenter', _showScrollBtns);
        document.getElementById('scrollBtns').addEventListener('mouseenter', function() { clearTimeout(_scrollBtnsTimer); });
        document.getElementById('scrollBtns').addEventListener('mouseleave', function() { this.style.display = 'none'; });
      




// ── 键盘弹起界面上移（像微信）：全部输入处统一 ──
// visualViewport 实时高度驱动 --app-h/--kb-h：聊天 .phone、短信/群聊/论坛/
// 设置等 .pent-app、桌面、弹窗都随可见区变矮，底部输入栏贴键盘上方而不是被盖住；
// 任意 input/textarea/select/contenteditable 聚焦后滚到可见区（聊天滚消息底）。
(function () {
  var prevH = 0;
  function msgEl() { return document.getElementById('messages'); }
  function nearBottom(m) { return m && (m.scrollHeight - m.scrollTop - m.clientHeight < 240); }
  function isEditable(el) {
    return !!el && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' ||
      (el.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset|file|color|range|hidden)$/i.test(el.type || 'text')) ||
      el.isContentEditable);
  }
  function reveal(el) {
    if (!isEditable(el) || document.activeElement !== el) return;
    if (el.id === 'msgInput') {
      var m = msgEl(); if (m) m.scrollTop = m.scrollHeight;
      return;
    }
    try { el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); }
    catch (e) { try { el.scrollIntoView(false); } catch (x) {} }
  }
  function applyH() {
    var vv = window.visualViewport;
    var h = vv ? vv.height : window.innerHeight;
    if (!h) return;
    var m = msgEl();
    var wasNear = nearBottom(m);
    var shrank = prevH && (prevH - h > 80);
    prevH = h;
    var kb = Math.max(0, Math.round(window.innerHeight - h - (vv ? vv.offsetTop || 0 : 0)));
    document.documentElement.style.setProperty('--app-h', Math.round(h) + 'px');
    document.documentElement.style.setProperty('--kb-h', kb + 'px');
    document.body.classList.toggle('pkb-open', kb > 80);
    if (shrank && m && wasNear) {
      requestAnimationFrame(function () { m.scrollTop = m.scrollHeight; });
      setTimeout(function () { m.scrollTop = m.scrollHeight; }, 90);
    }
    if (shrank && isEditable(document.activeElement)) {
      var el = document.activeElement;
      [90, 320].forEach(function (ms) { setTimeout(function () { reveal(el); }, ms); });
    }
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', applyH);
    window.visualViewport.addEventListener('scroll', applyH);
  }
  window.addEventListener('resize', applyH);
  window.addEventListener('orientationchange', function () { setTimeout(applyH, 120); });
  applyH();
  // 全部输入处：聚焦后等键盘动画，再把输入框带回可见区
  document.addEventListener('focusin', function (e) {
    if (!isEditable(e.target)) return;
    var el = e.target;
    [120, 350, 600].forEach(function (ms) {
      setTimeout(function () { applyH(); reveal(el); }, ms);
    });
  });
  window.__pentKeyboard = { applyH: applyH, reveal: reveal, isEditable: isEditable };
})();
