// 时钟 / 秒表 / 倒计时 / 闹钟。
// 闹钟的常驻恢复与定时器在 js/core/widgets.js（_palArm/_palCancel/_palSync），
// 本文件按需加载时不得覆盖它们（旧版覆盖后丢了校验、每日重复与删除校验）。
if (typeof _pAlarms === 'undefined' || !Array.isArray(_pAlarms)) {
  var _pAlarms = [];
  try { _pAlarms = PStore.ls.getJSON('pent_alarms', []) || []; } catch (e) { _pAlarms = []; }
  if (!Array.isArray(_pAlarms)) _pAlarms = [];
}
if (typeof _palSave !== 'function') {
  var _palSave = function () { try { PStore.ls.setJSON('pent_alarms', _pAlarms); } catch (e) {} };
}
if (typeof _palArm !== 'function') {
  var _palTimers = {};
  var _palArm = function (t) {
    if (_palTimers[t]) clearTimeout(_palTimers[t]);
    var p = String(t).split(':'); var n = new Date();
    var d = new Date(n.getFullYear(), n.getMonth(), n.getDate(), +p[0] || 0, +p[1] || 0, 0);
    if (d <= n) d.setDate(d.getDate() + 1);
    _palTimers[t] = setTimeout(function () {
      if (typeof pnotify === 'function') pnotify({ title: '⏰ 闹钟', text: t + ' 时间到', icon: '⏰' });
    }, d - n);
  };
  _pAlarms.forEach(function (a) { if (a && a.t) _palArm(a.t); });
}
var _pct = 'clk';
var _pcClockIv = null;      // 时钟秒针 interval（单例，重开不叠加）
var _pcSw = { run: false, start: 0, elapsed: 0, raf: null };
var _pcTmIv = null;         // 倒计时 interval（单例）
function _pcEsc(t) {
  return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function _pcFmtSw(ms) {
  var t = Math.floor(ms / 100);               // 十分之一秒
  var s = Math.floor(t / 10), tenth = t % 10;
  var m = Math.floor(s / 60); s = s % 60;
  var h = Math.floor(m / 60); m = m % 60;
  var mm = String(m).padStart(2, '0'), ss = String(s).padStart(2, '0');
  return (h ? h + ':' : '') + mm + ':' + ss + '.' + tenth;
}
function _pcStopSwRaf() {
  if (_pcSw.raf != null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(_pcSw.raf);
  _pcSw.raf = null;
}
function prClockLegacy() {
  var el = document.getElementById('paClockB'); if (!el) return;
  el.innerHTML = '<div style="font-size:52px;font-weight:200;text-align:center;padding:20px 0 10px;color:#fff" id="pclk"></div>' +
    '<div style="display:flex;gap:6px;justify-content:center;padding:0 16px 12px" id="pctabs">' +
    '<span class="pctab active">时钟</span><span class="pctab">秒表</span><span class="pctab">倒计时</span><span class="pctab">闹钟</span></div>' +
    '<div id="pcc" style="text-align:center"></div>';
  var tabs = document.getElementById('pctabs').children;
  var names = ['clk', 'sw', 'tm', 'al'];
  for (var i = 0; i < tabs.length; i++) {
    (function (idx) { tabs[idx].onclick = function () { _pct = names[idx]; pctRender(); }; })(i);
  }
  if (_pcClockIv) clearInterval(_pcClockIv);
  function tick() {
    var d = document.getElementById('pclk');
    if (!d || !document.body.contains(d)) {   // 页面已关：自清理，不泄漏
      clearInterval(_pcClockIv); _pcClockIv = null; return;
    }
    var n = new Date();
    d.textContent = String(n.getHours()).padStart(2, '0') + ':' +
      String(n.getMinutes()).padStart(2, '0') + ':' + String(n.getSeconds()).padStart(2, '0');
  }
  tick();
  _pcClockIv = setInterval(tick, 1000);
  pctRender();
}
function pctRender() {
  _pcStopSwRaf();   // 切页签先停旧秒表 rAF，防旧闭包写新节点
  var tabs = document.getElementById('pctabs');
  if (tabs) {
    for (var i = 0; i < tabs.children.length; i++) {
      tabs.children[i].classList.toggle('active',
        (i === 0 && _pct === 'clk') || (i === 1 && _pct === 'sw') ||
        (i === 2 && _pct === 'tm') || (i === 3 && _pct === 'al'));
    }
  }
  var c = document.getElementById('pcc'); if (!c) return;
  if (_pct === 'clk') {
    c.innerHTML = '<div style="font-size:40px;padding:20px">🕐</div>';
  } else if (_pct === 'sw') {
    c.innerHTML = '<div style="font-size:36px;padding:10px" id="pswd">' + _pcFmtSw(_pcSw.elapsed) + '</div>' +
      '<button class="pent-btn" id="pswbtn">' + (_pcSw.elapsed ? '继续' : '开始') + '</button> ' +
      '<button class="pent-btn" id="pswpause" style="display:none">暂停</button> ' +
      '<button class="pent-btn" id="pswreset">重置</button>';
    var btn = document.getElementById('pswbtn');
    var pauseBtn = document.getElementById('pswpause');
    function tic() {
      if (!_pcSw.run) return;
      var el = document.getElementById('pswd');
      if (!el) { _pcSw.raf = null; return; }
      el.textContent = _pcFmtSw(_pcSw.elapsed + (performance.now() - _pcSw.start));
      _pcSw.raf = requestAnimationFrame(tic);
    }
    btn.onclick = function () {
      if (_pcSw.run) return;
      _pcSw.start = performance.now(); _pcSw.run = true;
      btn.style.display = 'none'; pauseBtn.style.display = '';
      _pcSw.raf = requestAnimationFrame(tic);
    };
    pauseBtn.onclick = function () {
      if (!_pcSw.run) return;
      _pcSw.elapsed += performance.now() - _pcSw.start;
      _pcSw.run = false; _pcStopSwRaf();
      var el = document.getElementById('pswd');
      if (el) el.textContent = _pcFmtSw(_pcSw.elapsed);
      pauseBtn.style.display = 'none'; btn.style.display = ''; btn.textContent = '继续';
    };
    document.getElementById('pswreset').onclick = function () {
      _pcSw.run = false; _pcSw.elapsed = 0; _pcStopSwRaf();
      var el = document.getElementById('pswd');
      if (el) el.textContent = _pcFmtSw(0);
      btn.style.display = ''; btn.textContent = '开始'; pauseBtn.style.display = 'none';
    };
    if (_pcSw.run) {   // 切回来时秒表还在跑：恢复显示与暂停按钮
      btn.style.display = 'none'; pauseBtn.style.display = '';
      _pcSw.raf = requestAnimationFrame(tic);
    }
  } else if (_pct === 'tm') {
    c.innerHTML = '<input type="number" id="ptmi" class="pent-inp" placeholder="秒数" min="1" max="86400" style="width:120px;text-align:center;margin-bottom:8px"><br>' +
      '<button class="pent-btn" id="ptmbtn">开始</button><div style="font-size:36px;margin-top:12px" id="ptmd"></div>';
    document.getElementById('ptmbtn').onclick = function () {
      var s = Math.floor(Number(document.getElementById('ptmi').value));
      if (!isFinite(s) || s <= 0) {
        if (typeof pnotify === 'function') pnotify({ title: '⏰ 先填秒数', icon: '⚠️' });
        return;
      }
      s = Math.min(s, 86400);
      if (_pcTmIv) clearInterval(_pcTmIv);   // 重开倒计时不叠 interval
      var end = Date.now() + s * 1000;
      _pcTmIv = setInterval(function () {
        var r = Math.max(0, Math.ceil((end - Date.now()) / 1000));
        var el = document.getElementById('ptmd');
        if (el) el.textContent = r + 's';
        if (r <= 0) {
          clearInterval(_pcTmIv); _pcTmIv = null;
          if (typeof pnotify === 'function') pnotify({ title: '⏰ 倒计时', text: '时间到！', icon: '⏰' });
        }
      }, 200);
    };
  } else if (_pct === 'al') {
    c.innerHTML = '<div style="margin:8px 0"><input type="time" id="palt" class="pent-inp" style="width:160px;text-align:center;margin-bottom:8px"><br>' +
      '<button class="pent-btn" id="palbtn">设置闹钟</button></div>' +
      '<div style="font-size:13px;color:#888;margin-top:8px" id="pallist">' +
      (_pAlarms.length ? _pAlarms.map(function (a, i) {
        return '<div style="padding:4px">⏰ ' + _pcEsc(a && a.t) +
          ' <span onclick="delAl(' + i + ')" style="cursor:pointer;color:#ff3b30">✕</span></div>';
      }).join('') : '暂无闹钟') + '</div>';
    document.getElementById('palbtn').onclick = function () {
      var t = document.getElementById('palt').value;
      if (typeof _palValid === 'function') t = _palValid(t);
      if (!t) return;
      if (_pAlarms.some(function (a) { return a && a.t === t; })) {
        if (typeof pnotify === 'function') pnotify({ title: '⏰ 已有这个闹钟', text: t, icon: '⚠️' });
        return;
      }
      if (_pAlarms.length >= 10) {
        if (typeof pnotify === 'function') pnotify({ title: '已达上限', text: '最多设置10个闹钟', icon: '⚠️' });
        return;
      }
      _pAlarms.push({ t: t });
      _palSave();
      if (typeof _palSync === 'function') _palSync(); else _palArm(t);
      pctRender();
      if (typeof pnotify === 'function') pnotify({ title: '⏰ 闹钟已设置', text: t, icon: '⏰' });
    };
  }
}
// 删除闹钟：同步取消定时器（旧版只删列表，定时器照响）。
// 本文件按需加载、晚于 desktop/shell.js，其 delAl 会被这里覆盖。
function delAl(i) {
  if (i < 0 || i >= _pAlarms.length) return;
  var removed = _pAlarms.splice(i, 1)[0];
  _palSave();
  var t = removed && removed.t;
  var still = _pAlarms.some(function (a) { return a && a.t === t; });
  if (!still && typeof _palCancel === 'function') _palCancel(t);
  if (typeof _palSync === 'function') _palSync();
  pctRender();
}
function palarmPopup(t) {
  var ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:9999999;background:rgba(0,0,0,.9);display:flex;flex-direction:column;align-items:center;justify-content:center;animation:paFadeIn .3s ease';
  ov.innerHTML = '<div style="text-align:center"><div style="font-size:80px;margin-bottom:16px">⏰</div>' +
    '<div style="font-size:20px;color:#aaa;margin-bottom:4px">闹钟</div>' +
    '<div style="font-size:48px;font-weight:300;color:#fff;margin-bottom:32px">' + _pcEsc(t) + '</div>' +
    '<div style="font-size:16px;color:#888;margin-bottom:24px">时间到！</div>' +
    '<button style="padding:14px 48px;border-radius:28px;border:none;background:#007aff;color:#fff;font-size:18px;cursor:pointer">🔕 关闭</button></div>';
  ov.querySelector('button').onclick = function () { ov.remove(); };
  document.body.appendChild(ov);
  try {
    var a = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACAf39/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gA==');
    var pr = a.play(); if (pr && pr.catch) pr.catch(function () {});
  } catch (e) {}
}

// 第10.6第三批分发器：设置开关双向切，Vue挂载失败回旧页；页面内不再放返回旧版入口。
function prClock(){try{var on=(typeof pvuePilotCfg==='function')?pvuePilotCfg().clock:true;if(on&&window.PVuePages&&window.PVuePages.mount('clock'))return;}catch(e){}prClockLegacy();}
