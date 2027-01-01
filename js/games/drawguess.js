// 你画我猜（本地词库，不烧 API）：它画你猜（代码画简笔画+提示）/ 你画它猜（画布涂鸦，它按笔画猜）
var PDRAW_WORDS = [
  { w: '太阳', hint: '天上挂着的，热乎乎', draw: 'sun' }, { w: '月亮', hint: '夜里才出来，弯弯的', draw: 'moon' },
  { w: '房子', hint: '能住人的，有屋顶', draw: 'house' }, { w: '猫', hint: '哈基米本米', draw: 'cat' },
  { w: '鱼', hint: '在水里游，吐泡泡', draw: 'fish' }, { w: '花', hint: '春天开，香香的', draw: 'flower' },
  { w: '汽车', hint: '四个轮子跑得快', draw: 'car' }, { w: '雨伞', hint: '下雨天撑着它', draw: 'umbrella' },
  { w: '苹果', hint: '红红的，一天一个', draw: 'apple' }, { w: '星星', hint: '夜里一闪一闪', draw: 'star' },
  { w: '船', hint: '在水面上漂', draw: 'boat' }, { w: '蛋糕', hint: '生日必备，甜甜的', draw: 'cake' }
];
function pdrawSketch(ctx, kind, S) {
  ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  var c = S / 2;
  function circle(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); fill ? ctx.fill() : ctx.stroke(); }
  function line(x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  if (kind === 'sun') { circle(c, c, S * .2); for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4; line(c + Math.cos(a) * S * .27, c + Math.sin(a) * S * .27, c + Math.cos(a) * S * .4, c + Math.sin(a) * S * .4); } }
  else if (kind === 'moon') { ctx.beginPath(); ctx.arc(c, c, S * .32, Math.PI * .35, Math.PI * 1.65); ctx.arc(c + S * .18, c, S * .26, Math.PI * 1.5, Math.PI * .5, true); ctx.closePath(); ctx.stroke(); }
  else if (kind === 'house') { ctx.strokeRect(c - S * .25, c - S * .05, S * .5, S * .35); line(c - S * .32, c - S * .05, c, c - S * .35); line(c + S * .32, c - S * .05, c, c - S * .35); ctx.strokeRect(c - S * .07, c + S * .08, S * .14, S * .22); }
  else if (kind === 'cat') { circle(c, c + S * .05, S * .26); line(c - S * .2, c - S * .14, c - S * .26, c - S * .36); line(c - S * .26, c - S * .36, c - S * .05, c - S * .2); line(c + S * .2, c - S * .14, c + S * .26, c - S * .36); line(c + S * .26, c - S * .36, c + S * .05, c - S * .2); circle(c - S * .1, c, 4, true); circle(c + S * .1, c, 4, true); line(c - S * .3, c + S * .08, c - S * .12, c + S * .1); line(c + S * .3, c + S * .08, c + S * .12, c + S * .1); }
  else if (kind === 'fish') { ctx.beginPath(); ctx.ellipse(c - S * .05, c, S * .3, S * .17, 0, 0, 7); ctx.stroke(); line(c + S * .22, c, c + S * .4, c - S * .18); line(c + S * .4, c - S * .18, c + S * .4, c + S * .18); line(c + S * .4, c + S * .18, c + S * .22, c); circle(c - S * .18, c - S * .04, 4, true); }
  else if (kind === 'flower') { for (var j = 0; j < 6; j++) { var b = j * Math.PI / 3; circle(c + Math.cos(b) * S * .16, c - S * .18 + Math.sin(b) * S * .16, S * .11); } circle(c, c - S * .18, S * .08, true); line(c, c - S * .05, c, c + S * .38); line(c, c + S * .18, c - S * .16, c + S * .08); }
  else if (kind === 'car') { ctx.strokeRect(c - S * .36, c - S * .02, S * .72, S * .18); line(c - S * .22, c - S * .02, c - S * .12, c - S * .22); line(c - S * .12, c - S * .22, c + S * .16, c - S * .22); line(c + S * .16, c - S * .22, c + S * .28, c - S * .02); circle(c - S * .2, c + S * .18, S * .08); circle(c + S * .2, c + S * .18, S * .08); }
  else if (kind === 'umbrella') { ctx.beginPath(); ctx.arc(c, c - S * .02, S * .36, Math.PI, 0); ctx.closePath(); ctx.stroke(); line(c, c - S * .38, c, c - S * .02); line(c, c - S * .02, c, c + S * .3); ctx.beginPath(); ctx.arc(c + S * .07, c + S * .3, S * .07, Math.PI, 0, true); ctx.stroke(); }
  else if (kind === 'apple') { circle(c - S * .12, c + S * .08, S * .2); circle(c + S * .12, c + S * .08, S * .2); line(c, c - S * .08, c + S * .05, c - S * .3); ctx.beginPath(); ctx.ellipse(c + S * .16, c - S * .26, S * .12, S * .06, -.6, 0, 7); ctx.stroke(); }
  else if (kind === 'star') { ctx.beginPath(); for (var k = 0; k < 10; k++) { var r = k % 2 ? S * .16 : S * .38, t = -Math.PI / 2 + k * Math.PI / 5; var x = c + Math.cos(t) * r, y = c + Math.sin(t) * r; k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.closePath(); ctx.stroke(); }
  else if (kind === 'boat') { line(c - S * .36, c + S * .18, c + S * .36, c + S * .18); line(c - S * .36, c + S * .18, c - S * .24, c + S * .36); line(c + S * .36, c + S * .18, c + S * .24, c + S * .36); line(c - S * .24, c + S * .36, c + S * .24, c + S * .36); line(c, c + S * .18, c, c - S * .36); line(c, c - S * .36, c, c + S * .05); line(c, c - S * .36, c + S * .24, c + S * .05); line(c + S * .24, c + S * .05, c, c + S * .05); }
  else if (kind === 'cake') { ctx.strokeRect(c - S * .3, c + S * .02, S * .6, S * .28); ctx.strokeRect(c - S * .2, c - S * .2, S * .4, S * .22); [-.12, 0, .12].forEach(function (o) { line(c + S * o, c - S * .2, c + S * o, c - S * .32); circle(c + S * o, c - S * .36, 4, true); }); }
}
function pgameDrawGuess() {
  var ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,.93);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;overflow-y:auto';
  document.body.appendChild(ov);
  var closed = false, score = 0, round = 0;
  var _dgUp = null;
  function close() { closed = true; if (_dgUp) document.removeEventListener('mouseup', _dgUp); ov.remove(); }
  function btn(id, label, bg) { return '<button id="' + id + '" style="padding:10px 20px;margin:4px;border-radius:16px;border:none;background:' + (bg || '#007aff') + ';color:#fff;font-size:15px;cursor:pointer">' + PI18n.s(label) + '</button>'; }
  function menu() {
    ov.innerHTML = "<div style=\"color:#fff;font-size:26px;margin-bottom:6px\"><!--pi:733561dfa6b29c-->🎨 你画我猜<!--/pi--></div>" +
      "<div style=\"color:#aaa;font-size:14px;margin-bottom:18px\"><!--pi:2f509ab5cc05bb-->本地词库，不烧 API · 得分<!--/pi--> " + score + '</div>' +
      btn('dgModeA', '🖼️ 它画，你猜', '#34c759') + btn('dgModeB', '✏️ 你画，它猜', '#e86a9a') +
      '<div>' + btn('dgClose', '关闭', '#555') + '</div>';
    ov.querySelector('#dgModeA').onclick = modeA;
    ov.querySelector('#dgModeB').onclick = modeB;
    ov.querySelector('#dgClose').onclick = close;
  }
  function modeA() {
    round++;
    var item = PDRAW_WORDS[Math.floor(Math.random() * PDRAW_WORDS.length)];
    var opts = [item];
    while (opts.length < 4) { var o = PDRAW_WORDS[Math.floor(Math.random() * PDRAW_WORDS.length)]; if (opts.indexOf(o) < 0) opts.push(o); }
    opts.sort(function () { return Math.random() - .5; });
    var tries = 0, done = false;
    ov.innerHTML = "<div style=\"color:#fff;font-size:22px\"><!--pi:37c342c0c8b210-->🖼️ 它画的这是啥？<!--/pi--></div>" +
      "<div style=\"color:#aaa;font-size:13px;margin:4px 0\"><!--pi:af50a0fe2a50a3-->第<!--/pi--> " + round + PI18n.t("96a69d19966ad7") + score + " <!--pi:291ca10618a67c-->· 猜错给提示<!--/pi--></div>" +
      '<canvas id="dgCanvas" width="280" height="280" style="background:#222;border-radius:18px;margin:10px 0"></canvas>' +
      '<div id="dgHint" style="color:#ff0;font-size:14px;min-height:20px"></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;width:300px;margin-top:8px">' +
      opts.map(function (o) { return '<button class="dg-opt" data-w="' + o.w + '" style="padding:12px;border-radius:14px;border:none;background:rgba(255,255,255,.12);color:#fff;font-size:17px;cursor:pointer">' + PI18n.s(o.w) + '</button>'; }).join('') + '</div>' +
      '<div style="margin-top:10px">' + btn('dgMenu', '换模式', '#555') + btn('dgClose', '关闭', '#555') + '</div>';
    pdrawSketch(ov.querySelector('#dgCanvas').getContext('2d'), item.draw, 280);
    ov.querySelectorAll('.dg-opt').forEach(function (b) {
      b.onclick = function () {
        if (done || closed) return;
        if (b.getAttribute('data-w') === item.w) {
          done = true; var gain = Math.max(2, 10 - tries * 3); score += gain;
          ov.querySelector('#dgHint').textContent = PI18n.t("7942ec29a83317") + PI18n.s(item.w) + '” +' + gain + PI18n.t("b75a03ace74c22");
          b.style.background = '#34c759';
          if (typeof punlockAchievement === 'function') punlockAchievement('draw_guess');
          setTimeout(function () { if (!closed) modeA(); }, 1300);
        } else {
          tries++; b.style.opacity = '.35'; b.disabled = true;
          ov.querySelector('#dgHint').textContent = tries >= 2 ? PI18n.t("a6707ba72e0b07") + PI18n.s(item.hint) + '（' + PI18n.s(item.w).length + PI18n.t("68bf799735f7e2") : PI18n.t("1b67a4b08e152e");
          if (tries >= 3) { done = true; ov.querySelector('#dgHint').textContent = PI18n.t("405d710dc26f35") + PI18n.s(item.w) + PI18n.t("0cf4024890fae0"); setTimeout(function () { if (!closed) modeA(); }, 1500); }
        }
      };
    });
    ov.querySelector('#dgMenu').onclick = menu;
    ov.querySelector('#dgClose').onclick = close;
  }
  function modeB() {
    round++;
    var choices = [];
    while (choices.length < 3) { var o = PDRAW_WORDS[Math.floor(Math.random() * PDRAW_WORDS.length)]; if (choices.indexOf(o) < 0) choices.push(o); }
    ov.innerHTML = "<div style=\"color:#fff;font-size:22px\"><!--pi:1c8930744ec03e-->✏️ 选个词，画给它猜<!--/pi--></div>" +
      "<div style=\"color:#aaa;font-size:13px;margin:4px 0\"><!--pi:af50a0fe2a50a3-->第<!--/pi--> " + round + PI18n.t("96a69d19966ad7") + score + '</div>' +
      '<div style="margin:10px 0">' + choices.map(function (o, i) { return btn('dgPick' + i, o.w, '#e86a9a'); }).join('') + '</div>' +
      '<div>' + btn('dgMenu', '换模式', '#555') + btn('dgClose', '关闭', '#555') + '</div>';
    choices.forEach(function (o, i) { ov.querySelector('#dgPick' + i).onclick = function () { drawRound(o); }; });
    ov.querySelector('#dgMenu').onclick = menu;
    ov.querySelector('#dgClose').onclick = close;
  }
  function drawRound(item) {
    var strokes = 0, guesses = 0, done = false, drawing = false, last = null;
    ov.innerHTML = "<div style=\"color:#fff;font-size:22px\"><!--pi:01100c715f20c3-->✏️ 画「<!--/pi-->" + PI18n.s(item.w) + "<!--pi:1e0e2125ffccab-->」给它猜<!--/pi--></div>" +
      "<div id=\"dgSay\" style=\"color:#ff0;font-size:14px;margin:6px 0;min-height:20px\"><!--pi:8fca062f4157e4-->它盯着画布：画吧画吧 👀<!--/pi--></div>" +
      '<canvas id="dgCanvas" width="300" height="300" style="background:#fff;border-radius:18px;touch-action:none"></canvas>' +
      '<div style="margin-top:10px">' + btn('dgGuess', '🤔 让它猜', '#34c759') + btn('dgClear', '🧽 清空', '#888') +
      btn('dgMenu', '换模式', '#555') + btn('dgClose', '关闭', '#555') + '</div>';
    var cv = ov.querySelector('#dgCanvas'), ctx = cv.getContext('2d');
    ctx.strokeStyle = '#333'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    function pos(e) { var r = cv.getBoundingClientRect(); var t = e.touches ? e.touches[0] : e; return { x: (t.clientX - r.left) * 300 / r.width, y: (t.clientY - r.top) * 300 / r.height }; }
    function start(e) { e.preventDefault(); drawing = true; last = pos(e); strokes++; }
    function move(e) { if (!drawing) return; e.preventDefault(); var p = pos(e); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; }
    function end() { drawing = false; }
    cv.addEventListener('mousedown', start); cv.addEventListener('mousemove', move);
    cv.addEventListener('touchstart', start, { passive: false }); cv.addEventListener('touchmove', move, { passive: false });
    if (_dgUp) document.removeEventListener('mouseup', _dgUp); _dgUp = end;
    document.addEventListener('mouseup', end); cv.addEventListener('touchend', end);
    ov.querySelector('#dgClear').onclick = function () { ctx.clearRect(0, 0, 300, 300); strokes = 0; };
    ov.querySelector('#dgGuess').onclick = function () {
      if (done || closed) return;
      if (!strokes) { ov.querySelector('#dgSay').textContent = PI18n.t("36c88368f21d34"); return; }
      guesses++;
      // 画得越多、猜得越多，它越容易猜中（本地模拟识别）
      var chance = Math.min(.92, .18 + strokes * .09 + guesses * .16);
      if (Math.random() < chance) {
        done = true; var gain = Math.max(3, 12 - guesses * 2); score += gain;
        ov.querySelector('#dgSay').textContent = PI18n.t("a290d16e7846f7") + PI18n.s(item.w) + (PI18n.lang()==="en"?"”! +":"」！+") + gain + PI18n.t("b75a03ace74c22");
        if (typeof punlockAchievement === 'function') punlockAchievement('draw_guess');
        if (typeof penhGameNote === 'function') penhGameNote('我们玩了你画我猜，她画「' + item.w + '」我猜中了');
        setTimeout(function () { if (!closed) modeB(); }, 1600);
      } else {
        var wrong = PDRAW_WORDS[Math.floor(Math.random() * PDRAW_WORDS.length)].w;
        if (wrong === item.w) wrong = '土豆';
        ov.querySelector('#dgSay').textContent = PI18n.t("a581debbd70687") + PI18n.s(wrong) + PI18n.t("f20b3e3d2af29d");
        if (guesses >= 5) { done = true; ov.querySelector('#dgSay').textContent = PI18n.t("3919d217264f5d") + PI18n.s(item.w) + PI18n.t("a1a373e64b7fec"); setTimeout(function () { if (!closed) modeB(); }, 1600); }
      }
    };
    ov.querySelector('#dgMenu').onclick = menu;
    ov.querySelector('#dgClose').onclick = close;
  }
  menu();
}
