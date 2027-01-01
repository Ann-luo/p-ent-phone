function pgame2048() {
  var ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:Arial';
  var s = 4, grid = [], score = 0, won = false, over = false, closed = false;
  function close() {
    closed = true;
    document.removeEventListener('keydown', km);
    if (window._pg2048move === move) window._pg2048move = null;
    ov.remove();
  }
  ov.onclick = function (e) { if (e.target === ov) close(); };
  function init() {
    grid = []; score = 0; won = false; over = false;
    for (var i = 0; i < s * s; i++) grid[i] = 0;
    addTile(); addTile(); render();
  }
  function addTile() {
    var e = [];
    for (var i = 0; i < s * s; i++) if (grid[i] === 0) e.push(i);
    if (e.length) grid[e[Math.floor(Math.random() * e.length)]] = Math.random() < 0.9 ? 2 : 4;
  }
  function canMove() {
    for (var r = 0; r < s; r++) for (var c = 0; c < s; c++) {
      var v = grid[r * s + c];
      if (!v) return true;
      if (c + 1 < s && grid[r * s + c + 1] === v) return true;
      if (r + 1 < s && grid[(r + 1) * s + c] === v) return true;
    }
    return false;
  }
  function render() {
    var status = over ? "<div style=\"color:#f44;font-size:18px;margin-bottom:4px\"><!--pi:888448193353d5-->没路啦，游戏结束<!--/pi--></div>"
      : won ? "<div style=\"color:#0f0;font-size:18px;margin-bottom:4px\"><!--pi:81ea3c3b4040f5-->🎉 拼出 2048 了！可以继续冲<!--/pi--></div>" : '';
    var h = '<div style="color:#fff;font-size:24px;margin-bottom:4px">2048</div>' +
      "<div style=\"color:#aaa;font-size:14px;margin-bottom:4px\"><!--pi:7c3b4c97cc7526-->得分:<!--/pi--> " + score + '</div>' + status +
      '<div style="display:grid;grid-template-columns:repeat(4,70px);gap:8px;background:rgba(255,255,255,.05);padding:12px;border-radius:12px">';
    for (var i = 0; i < s * s; i++) {
      var v = grid[i];
      var bg = v ? 'hsl(' + Math.log2(v) * 25 + ',60%,' + (50 - Math.log2(v) * 3) + '%)' : 'rgba(255,255,255,.08)';
      h += '<div style="width:70px;height:70px;border-radius:8px;background:' + bg +
        ';display:flex;align-items:center;justify-content:center;font-size:' +
        (v > 1000 ? '20px' : v > 100 ? '24px' : '28px') + ';font-weight:700;color:' +
        (v > 4 ? '#fff' : '#ccc') + '">' + (v || '') + '</div>';
    }
    h += '</div><div style="display:grid;grid-template-columns:repeat(3,60px);gap:4px;margin-top:10px;justify-items:center">' +
      '<span></span><button data-dir="0" style="width:60px;height:48px;border-radius:8px;border:none;background:rgba(255,255,255,.15);color:#fff;font-size:22px;cursor:pointer">▲</button><span></span>' +
      '<button data-dir="2" style="width:60px;height:48px;border-radius:8px;border:none;background:rgba(255,255,255,.15);color:#fff;font-size:22px;cursor:pointer">◀</button>' +
      "<span style=\"color:#888;font-size:11px\"><!--pi:d383d56df1a120-->滑动/按键<!--/pi--></span>" +
      '<button data-dir="3" style="width:60px;height:48px;border-radius:8px;border:none;background:rgba(255,255,255,.15);color:#fff;font-size:22px;cursor:pointer">▶</button>' +
      '<span></span><button data-dir="1" style="width:60px;height:48px;border-radius:8px;border:none;background:rgba(255,255,255,.15);color:#fff;font-size:22px;cursor:pointer">▼</button><span></span></div>' +
      '<div style="display:flex;gap:8px;margin-top:8px">' +
      "<button id=\"pg2048Restart\" style=\"padding:8px 24px;border-radius:16px;border:none;background:#34c759;color:#fff;font-size:14px;cursor:pointer\"><!--pi:361dadfcd8068c-->🔄 重开<!--/pi--></button>" +
      "<button id=\"pg2048Close\" style=\"padding:8px 32px;border-radius:16px;border:none;background:#007aff;color:#fff;font-size:14px;cursor:pointer\"><!--pi:3fd47edce45b36-->关闭<!--/pi--></button></div>";
    ov.innerHTML = h;
    window._pg2048move = move;
    ov.querySelectorAll('[data-dir]').forEach(function (b) {
      b.onclick = function () { move(Number(b.getAttribute('data-dir'))); };
    });
    ov.querySelector('#pg2048Restart').onclick = init;
    ov.querySelector('#pg2048Close').onclick = close;
  }
  // dir: 0上 1下 2左 3右。取线时按移动方向排：线头是目标边。
  // 旧版行列取反，四个方向整体转了 90 度。
  function move(dir) {
    if (closed || over) return;
    var moved = false;
    for (var i = 0; i < s; i++) {
      var idxs = [];
      for (var j = 0; j < s; j++) {
        if (dir === 0) idxs.push(j * s + i);
        else if (dir === 1) idxs.push((s - 1 - j) * s + i);
        else if (dir === 2) idxs.push(i * s + j);
        else idxs.push(i * s + (s - 1 - j));
      }
      var vals = idxs.map(function (k) { return grid[k]; }).filter(function (v) { return v !== 0; });
      var out = [];
      for (var k2 = 0; k2 < vals.length; k2++) {
        if (k2 + 1 < vals.length && vals[k2] === vals[k2 + 1]) {
          var merged = vals[k2] * 2;
          out.push(merged); score += merged;
          if (merged >= 2048) won = true;
          k2++;
        } else out.push(vals[k2]);
      }
      while (out.length < s) out.push(0);
      idxs.forEach(function (k3, pos) {
        if (grid[k3] !== out[pos]) moved = true;
        grid[k3] = out[pos];
      });
    }
    if (!moved) return;
    addTile();
    if (!canMove()) over = true;
    render();
  }
  var keys = { ArrowUp: 0, ArrowDown: 1, ArrowLeft: 2, ArrowRight: 3, w: 0, s: 1, a: 2, d: 3 };
  function km(e) {
    if (closed || !document.body.contains(ov)) { document.removeEventListener('keydown', km); return; }
    var d = keys[e.key];
    if (d !== undefined) { e.preventDefault(); move(d); }
  }
  document.addEventListener('keydown', km);
  var tx = 0, ty = 0;
  ov.addEventListener('touchstart', function (e) { tx = e.touches[0].clientX; ty = e.touches[0].clientY; });
  ov.addEventListener('touchend', function (e) {
    var dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
    if (Math.abs(dx) < 30 && Math.abs(dy) < 30) return;
    move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 3 : 2) : (dy > 0 ? 1 : 0));
  });
  document.body.appendChild(ov);
  init();
}
