function pgamebj() {
  var ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,.92);display:flex;flex-direction:column;align-items:center;justify-content:center';
  ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
  var deck = [], pH = [], dH = [], gov = false;
  function fd() {
    deck = [];
    var ss = ['♠', '♥', '♦', '♣'];
    for (var s2 = 0; s2 < 4; s2++) for (var v = 1; v <= 13; v++) {
      deck.push({ v: Math.min(v, 10), n: v === 1 ? 'A' : v === 11 ? 'J' : v === 12 ? 'Q' : v === 13 ? 'K' : '' + v, s: ss[s2] });
    }
    for (var i = deck.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = deck[i]; deck[i] = deck[j]; deck[j] = t;
    }
  }
  // A 先按 11 算，爆了再逐张降为 1（旧版 A 永远是 1，A+K 只有 11 点）
  function calc(h) {
    var s = 0, a = 0;
    for (var i = 0; i < h.length; i++) {
      if (h[i].n === 'A') { s += 11; a++; } else s += h[i].v;
    }
    while (s > 21 && a > 0) { s -= 10; a--; }
    return s;
  }
  function isBJ(h) { return h.length === 2 && calc(h) === 21; }
  function result() {
    var ps = calc(pH), ds = calc(dH), pBJ = isBJ(pH), dBJ = isBJ(dH);
    if (pBJ && dBJ) return ['双方黑杰克，平局', '#ff0'];
    if (pBJ) return ['🃏 黑杰克！你赢了！', '#0f0'];
    if (dBJ) return ['庄家黑杰克，庄家赢了', '#f44'];
    if (ps > 21) return ['爆了！', '#f44'];
    if (ds > 21) return ['庄家爆了，你赢！', '#0f0'];
    if (ps > ds) return ['你赢了！', '#0f0'];
    if (ps < ds) return ['庄家赢了', '#f44'];
    return ['平局', '#ff0'];
  }
  function render() {
    var h = '<div style="color:#fff;font-size:24px;margin-bottom:4px">21点</div>';
    // 暗牌是 dH[0]，明牌 dH[1]：旧版标签把暗牌点数漏了出来
    h += '<div style="color:#aaa;font-size:14px;margin-bottom:4px">庄家: ' +
      (gov ? calc(dH) + '点' : dH[1].s + dH[1].n + ' + ?') + '</div>';
    h += '<div style="display:flex;gap:4px;margin:4px 0;font-size:28px;color:#fff">' +
      dH.map(function (c2, i) { return (i === 0 && !gov) ? '🂠' : c2.s + c2.n; }).join(' ') + '</div>';
    h += '<div style="color:#aaa;font-size:14px;margin-top:12px">你的手牌: ' + calc(pH) + '点</div>';
    h += '<div style="display:flex;gap:4px;margin:4px 0;font-size:28px;color:#fff">' +
      pH.map(function (c2) { return c2.s + c2.n; }).join(' ') + '</div>';
    if (gov) {
      var r = result();
      h += '<div style="color:' + r[1] + ';font-size:20px;margin:8px 0">' + r[0] + '</div>';
      h += '<button id="pgBJagain" style="padding:10px 28px;margin:4px;border-radius:16px;border:none;background:#34c759;color:#fff;font-size:16px;cursor:pointer">🔄 再来一局</button>';
    } else {
      h += '<div style="margin-top:8px"><button id="pgBJh" style="padding:10px 24px;margin:4px;border-radius:16px;border:none;background:#34c759;color:#fff;font-size:16px;cursor:pointer">要牌</button>' +
        '<button id="pgBJs" style="padding:10px 24px;margin:4px;border-radius:16px;border:none;background:#ff3b30;color:#fff;font-size:16px;cursor:pointer">停牌</button></div>';
    }
    h += '<button id="pgBJclose" style="margin-top:8px;padding:8px 32px;border-radius:16px;border:none;background:#007aff;color:#fff;font-size:14px;cursor:pointer">关闭</button>';
    ov.innerHTML = h;
    ov.querySelector('#pgBJclose').onclick = function () { ov.remove(); };
    if (gov) {
      ov.querySelector('#pgBJagain').onclick = start;
    } else {
      ov.querySelector('#pgBJh').onclick = function () {
        if (gov || !deck.length) return;
        pH.push(deck.pop());
        if (calc(pH) > 21) gov = true;          // 爆牌直接结束，庄家不再补牌
        else if (calc(pH) === 21) dealerPlay(); // 21 点自动停牌
        render();
      };
      ov.querySelector('#pgBJs').onclick = function () {
        if (gov) return;
        dealerPlay();
        render();
      };
    }
  }
  function dealerPlay() {
    gov = true;
    if (isBJ(pH) || isBJ(dH)) return;   // 任一方黑杰克直接结算
    while (calc(dH) < 17 && deck.length) dH.push(deck.pop());
  }
  function start() {
    fd();
    pH = [deck.pop(), deck.pop()];
    dH = [deck.pop(), deck.pop()];
    gov = false;
    if (isBJ(pH) || isBJ(dH)) gov = true;
    render();
  }
  document.body.appendChild(ov);
  start();
}
