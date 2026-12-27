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
      




// ── 键盘弹起内容上移（像微信）：visualViewport 实时高度驱动 --app-h，
// .phone 随之变矮，输入框贴键盘上方、消息区收缩而不是被遮住；
// 原本贴在底部附近时自动滚到底，正在翻历史则不打扰。
(function () {
  var prevH = 0;
  function msgEl() { return document.getElementById('messages'); }
  function nearBottom(m) { return m && (m.scrollHeight - m.scrollTop - m.clientHeight < 240); }
  function applyH() {
    var vv = window.visualViewport;
    var h = vv ? vv.height : window.innerHeight;
    if (!h) return;
    var m = msgEl();
    var wasNear = nearBottom(m);
    var shrank = prevH && (prevH - h > 100);
    prevH = h;
    document.documentElement.style.setProperty('--app-h', Math.round(h) + 'px');
    if (shrank && m && wasNear) {
      requestAnimationFrame(function () { m.scrollTop = m.scrollHeight; });
      setTimeout(function () { m.scrollTop = m.scrollHeight; }, 90);
    }
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', applyH);
    window.visualViewport.addEventListener('scroll', applyH);
  }
  window.addEventListener('resize', applyH);
  window.addEventListener('orientationchange', function () { setTimeout(applyH, 120); });
  applyH();
  // 点输入框聚焦后，等键盘动画走完再把最新消息带回可见区
  document.addEventListener('focusin', function (e) {
    if (!e.target || e.target.id !== 'msgInput') return;
    var m = msgEl(); if (!m) return;
    [120, 350].forEach(function (ms) {
      setTimeout(function () { applyH(); m.scrollTop = m.scrollHeight; }, ms);
    });
  });
})();
