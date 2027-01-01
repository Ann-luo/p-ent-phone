function pgamegomoku() {
  var ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,.92);display:flex;flex-direction:column;align-items:center;justify-content:center';
  var size = 15, board = [], player = 1, gameOver = false, result = '', closed = false, noted = false;
  var cellSize = Math.min(window.innerWidth - 20, 500) / size;
  for (var i = 0; i < size * size; i++) board[i] = 0;
  function close() { closed = true; ov.remove(); }
  ov.onclick = function (e) { if (e.target === ov) close(); };
  function checkWin(r, c2, p) {
    var dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
    for (var d = 0; d < 4; d++) {
      var cnt = 1, dr = dirs[d][0], dc = dirs[d][1];
      for (var i2 = 1; i2 < 5; i2++) {
        var nr = r + dr * i2, nc = c2 + dc * i2;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr * size + nc] === p) cnt++; else break;
      }
      for (var j2 = 1; j2 < 5; j2++) {
        var mr = r - dr * j2, mc = c2 - dc * j2;
        if (mr >= 0 && mr < size && mc >= 0 && mc < size && board[mr * size + mc] === p) cnt++; else break;
      }
      if (cnt >= 5) return true;
    }
    return false;
  }
  function boardFull() { return board.every(function (v) { return v !== 0; }); }
  function finish(text, note) {
    if (gameOver) return;
    gameOver = true; result = text;
    render();
    if (!noted && note && typeof penhGameNote === 'function') { noted = true; penhGameNote(note); }
  }
  function afterAiMove(r, c, cloud) {
    if (checkWin(r, c, 2)) {
      finish('AI赢了！', cloud ? '我们下了五子棋（云端对战），AI 赢了' : '我们下了五子棋，AI 赢了');
      return;
    }
    if (boardFull()) { finish('棋盘满了，平局！', '我们下了五子棋，平局'); return; }
    player = 1; render();
  }
  function aiMove() {
    if (closed || gameOver) return;
    var best = -1, bestScore = -Infinity;
    for (var i = 0; i < size * size; i++) {
      if (board[i] !== 0) continue;
      var r = Math.floor(i / size), c2 = i % size;
      var sc = evalPos(r, c2, 2) + evalPos(r, c2, 1) * 0.9;
      if (sc > bestScore) { bestScore = sc; best = i; }
    }
    if (best < 0) { finish('棋盘满了，平局！', '我们下了五子棋，平局'); return; }
    board[best] = 2;
    afterAiMove(Math.floor(best / size), best % size, false);
  }
  function evalPos(r,c2,p){var dirs=[[1,0],[0,1],[1,1],[1,-1]];var total=0;for(var d=0;d<4;d++){var cnt=0,open=0,dr=dirs[d][0],dc=dirs[d][1];for(var i2=1;i2<5;i2++){var nr=r+dr*i2,nc=c2+dc*i2;if(nr>=0&&nr<size&&nc>=0&&nc<size&&board[nr*size+nc]===p)cnt++;else{if(nr>=0&&nr<size&&nc>=0&&nc<size&&board[nr*size+nc]===0)open++;break}}for(var i2=1;i2<5;i2++){var nr=r-dr*i2,nc=c2-dc*i2;if(nr>=0&&nr<size&&nc>=0&&nc<size&&board[nr*size+nc]===p)cnt++;else{if(nr>=0&&nr<size&&nc>=0&&nc<size&&board[nr*size+nc]===0)open++;break}}if(cnt>=4)total+=100000;else if(cnt===3&&open===2)total+=10000;else if(cnt===3&&open===1)total+=1000;else if(cnt===2&&open===2)total+=100;else if(cnt===2&&open===1)total+=10;else if(cnt===1&&open===2)total+=5;else if(cnt===1&&open===1)total+=1}return total}
  async function cloudMove() {
    var rows = [];
    for (var r = 0; r < size; r++) {
      var row = '';
      for (var c = 0; c < size; c++) row += board[r * size + c] === 1 ? 'X' : board[r * size + c] === 2 ? 'O' : '.';
      rows.push(row);
    }
    var t = null;
    try {
      t = (typeof penhGameAsk === 'function')
        ? await penhGameAsk('你在下五子棋，你是 O，用户是 X，15x15 棋盘，行列都从 0 开始。只回复落子坐标，格式如 7,7，不要解释。',
            '棋盘（X=用户 O=你 .=空）：\n' + rows.join('\n') + '\n请落子，只回复 行,列', 30)
        : null;
    } catch (e) { t = null; }   // 云端失败回退本地 AI，不卡在「思考中」
    if (closed || gameOver) return;   // 等云端时关了棋盘：不落子、不记记忆
    var m = t && String(t).match(/(\d+)\s*[,，]\s*(\d+)/);
    if (m) {
      var rr = parseInt(m[1], 10), cc = parseInt(m[2], 10);
      if (rr >= 0 && rr < size && cc >= 0 && cc < size && board[rr * size + cc] === 0) {
        board[rr * size + cc] = 2;
        afterAiMove(rr, cc, true);
        return;
      }
    }
    aiMove();
  }
  function render() {
    if (closed) return;
    var cloud = typeof penhGameCloud === 'function' && penhGameCloud();
    var h = "<div style=\"color:#fff;font-size:20px;margin-bottom:4px;text-align:center\"><!--pi:9502524e282507-->五子棋<!--/pi-->" +
      (cloud ? PI18n.t("c030a850881510") : PI18n.t("f85ba249424eee")) + ' ' +
      (gameOver ? '' : (player === 1 ? PI18n.t("792c11bc85d513") : PI18n.t("e2061a20d648ba"))) + '</div>';
    if (result) h += '<div style="color:#0f0;font-size:24px;margin-bottom:4px;text-align:center">' + PI18n.s(result) + '</div>';
    h += '<canvas id="pgomokuC" width="' + (cellSize * size + 20) + '" height="' + (cellSize * size + 20) + '" style="border-radius:8px"></canvas>';
    h += '<div style="display:flex;gap:8px;margin-top:8px">' +
      (gameOver ? "<button id=\"pgomokuAgain\" style=\"padding:8px 24px;border-radius:16px;border:none;background:#34c759;color:#fff;font-size:14px;cursor:pointer\"><!--pi:05a7ce041c507d-->🔄 再来一局<!--/pi--></button>" : '') +
      "<button id=\"pgomokuClose\" style=\"padding:8px 32px;border-radius:16px;border:none;background:#007aff;color:#fff;font-size:14px;cursor:pointer\"><!--pi:3fd47edce45b36-->关闭<!--/pi--></button></div>";
    ov.innerHTML = h;
    ov.querySelector('#pgomokuClose').onclick = close;
    var again = ov.querySelector('#pgomokuAgain');
    if (again) again.onclick = function () { close(); pgamegomoku(); };
    var cv = ov.querySelector('#pgomokuC');
    if (!cv) return;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#d4a574'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.strokeStyle = '#333'; ctx.lineWidth = 1;
    for (var i = 0; i < size; i++) {
      ctx.beginPath(); ctx.moveTo(10 + i * cellSize, 10); ctx.lineTo(10 + i * cellSize, 10 + cellSize * (size - 1)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(10, 10 + i * cellSize); ctx.lineTo(10 + cellSize * (size - 1), 10 + i * cellSize); ctx.stroke();
    }
    for (var k = 0; k < size * size; k++) {
      if (board[k] === 0) continue;
      var r = Math.floor(k / size), c2 = k % size, x = 10 + c2 * cellSize, y = 10 + r * cellSize;
      ctx.beginPath(); ctx.arc(x, y, cellSize * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = board[k] === 1 ? '#000' : '#fff'; ctx.fill();
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2; ctx.stroke();
    }
    cv.onclick = function (e) {
      if (closed || gameOver || player !== 1) return;
      var rect = cv.getBoundingClientRect();
      var c3 = Math.round((e.clientX - rect.left - 10) / cellSize);
      var r3 = Math.round((e.clientY - rect.top - 10) / cellSize);
      if (r3 < 0 || r3 >= size || c3 < 0 || c3 >= size || board[r3 * size + c3] !== 0) return;
      board[r3 * size + c3] = 1;
      if (checkWin(r3, c3, 1)) { finish('你赢了！', '我们下了五子棋，她赢了'); return; }
      if (boardFull()) { finish('棋盘满了，平局！', '我们下了五子棋，平局'); return; }
      player = 2; render();
      setTimeout(function () {
        if (closed || gameOver) return;
        if (typeof penhGameCloud === 'function' && penhGameCloud()) cloudMove();
        else aiMove();
      }, 300);
    };
  }
  document.body.appendChild(ov);
  render();
}
