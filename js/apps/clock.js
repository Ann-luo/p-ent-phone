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
      if (typeof pnotify === 'function') pnotify({ title: PI18n.t("e95a68b441ed92"), text: t + PI18n.t("4ad0cbb5dc7345"), icon: '⏰' });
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
function palarmPopup(t) {
  var ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:9999999;background:rgba(0,0,0,.9);display:flex;flex-direction:column;align-items:center;justify-content:center;animation:paFadeIn .3s ease';
  ov.innerHTML = '<div style="text-align:center"><div style="font-size:80px;margin-bottom:16px">⏰</div>' +
    "<div style=\"font-size:20px;color:#aaa;margin-bottom:4px\"><!--pi:617bcd49fd62f0-->闹钟<!--/pi--></div>" +
    '<div style="font-size:48px;font-weight:300;color:#fff;margin-bottom:32px">' + _pcEsc(t) + '</div>' +
    "<div style=\"font-size:16px;color:#888;margin-bottom:24px\"><!--pi:d00b0631b5aca3-->时间到！<!--/pi--></div>" +
    "<button style=\"padding:14px 48px;border-radius:28px;border:none;background:#007aff;color:#fff;font-size:18px;cursor:pointer\"><!--pi:c9400fedab2011-->🔕 关闭<!--/pi--></button></div>";
  ov.querySelector('button').onclick = function () { ov.remove(); };
  document.body.appendChild(ov);
  try {
    var a = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACAf39/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gH9/f4B/f3+Af39/gA==');
    var pr = a.play(); if (pr && pr.catch) pr.catch(function () {});
  } catch (e) {}
}

function prClock(){pentVueMount('clock');}
