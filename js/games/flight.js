// 飞行棋简版（本地，不烧 API）：你 vs AI 各一架飞机，30 格赛道，掷 6 连掷，撞机送回起点，精确到终点
var PFLIGHT_LEN = 30;
function pflightMove(pos, dice) {
  var next = pos + dice;
  if (next > PFLIGHT_LEN) next = PFLIGHT_LEN - (next - PFLIGHT_LEN); // 超过终点反弹
  return next;
}
function pgameFlight() {
  var ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,.93);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;overflow-y:auto';
  document.body.appendChild(ov);
  var me = 0, ai = 0, turn = 'me', busy = false, over = false, closed = false, noted = false;
  function close() { closed = true; ov.remove(); }
  function cellHTML(i) {
    var marks = (me === i ? '🛩️' : '') + (ai === i ? '✈️' : '');
    var bg = i === 0 ? '#34c759' : i === PFLIGHT_LEN ? '#e8a33d' : (i % 5 === 0 ? 'rgba(232,163,61,.35)' : 'rgba(255,255,255,.1)');
    return '<div style="aspect-ratio:1;border-radius:8px;background:' + bg + ';display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-size:10px;min-height:34px">' +
      '<span style="font-size:15px;line-height:1">' + (marks || (i === 0 ? '🏁' : i === PFLIGHT_LEN ? '🏆' : '')) + '</span>' + i + '</div>';
  }
  function render(msg, dice) {
    var cells = '';
    for (var i = 0; i <= PFLIGHT_LEN; i++) cells += cellHTML(i);
    ov.innerHTML = "<div style=\"color:#fff;font-size:24px\"><!--pi:5ba2eb7c464b86-->🛩️ 飞行棋（简版）<!--/pi--></div>" +
      "<div style=\"color:#aaa;font-size:13px;margin:4px 0\"><!--pi:22297d193fc21a-->🛩️你 vs ✈️AI · 先到 30 格 🏆 · 掷 6 连掷 · 撞机送回起点 · 超过终点反弹<!--/pi--></div>" +
      '<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;width:330px;max-width:92vw;margin:10px 0">' + cells + '</div>' +
      '<div style="color:#fff;font-size:16px;min-height:24px;text-align:center">' + (dice ? '🎲 ' + dice + ' · ' : '') + PI18n.s(msg) + '</div>' +
      '<div style="margin-top:12px">' +
      (!over && turn === 'me' ? "<button id=\"flRoll\" style=\"padding:12px 30px;margin:4px;border-radius:16px;border:none;background:#34c759;color:#fff;font-size:17px;cursor:pointer\"><!--pi:dfb2e54acc8854-->🎲 掷骰子<!--/pi--></button>" : '') +
      (over ? "<button id=\"flAgain\" style=\"padding:10px 24px;margin:4px;border-radius:16px;border:none;background:#34c759;color:#fff;font-size:15px;cursor:pointer\"><!--pi:05a7ce041c507d-->🔄 再来一局<!--/pi--></button>" : '') +
      "<button id=\"flClose\" style=\"padding:10px 24px;margin:4px;border-radius:16px;border:none;background:#007aff;color:#fff;font-size:15px;cursor:pointer\"><!--pi:3fd47edce45b36-->关闭<!--/pi--></button></div>";
    var r = ov.querySelector('#flRoll'); if (r) r.onclick = function () { roll('me'); };
    var a = ov.querySelector('#flAgain'); if (a) a.onclick = function () { close(); pgameFlight(); };
    ov.querySelector('#flClose').onclick = close;
  }
  function finish(winner) {
    over = true;
    if (!noted && typeof penhGameNote === 'function') { noted = true; penhGameNote('我们玩了飞行棋，' + (winner === 'me' ? '她赢了' : '我赢了')); }
    if (winner === 'me' && typeof punlockAchievement === 'function') punlockAchievement('flight_win');
    render(winner === 'me' ? '🎉 你先到终点，赢啦！' : '😏 AI 先到终点，它得意坏了');
  }
  function roll(who) {
    if (busy || over || closed || turn !== who) return;
    busy = true;
    var dice = 1 + Math.floor(Math.random() * 6);
    var from = who === 'me' ? me : ai;
    var to = pflightMove(from, dice);
    var msg = (who === 'me' ? PI18n.s('你') : 'AI') + PI18n.s(' 从 ') + from + PI18n.s(' 飞到 ') + to;
    if (who === 'me') me = to; else ai = to;
    if (to === PFLIGHT_LEN) { busy = false; render(msg, dice); setTimeout(function () { if (!closed) finish(who); }, 500); return; }
    if (me === ai && to > 0) {
      if (who === 'me') { ai = 0; msg += PI18n.s('，撞上 AI，把它送回起点 💥'); }
      else { me = 0; msg += PI18n.s('，撞上你，把你送回起点 💥'); }
    }
    var again = dice === 6;
    if (again) msg += PI18n.s('，掷出 6 再来一次！');
    turn = again ? who : (who === 'me' ? 'ai' : 'me');
    render(msg + (turn === 'ai' ? PI18n.s(' · AI 思考中…') : ''), dice);
    busy = false;
    if (turn === 'ai' && !closed) setTimeout(function () { if (!closed && !over) roll('ai'); }, 900);
  }
  render('你先掷，冲向终点 🏆');
}
