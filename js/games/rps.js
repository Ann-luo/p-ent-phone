function pgamerps() {
  var ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,.92);display:flex;flex-direction:column;align-items:center;justify-content:center';
  var pw = 0, aw = 0, rn = 0, busy = false, finished = false, noted = false, closed = false;
  function close() { closed = true; ov.remove(); }
  ov.onclick = function (e) { if (e.target === ov) close(); };
  function btnsHTML() {
    return '<div style="margin-top:12px">' +
      [0, 1, 2].map(function (v) {
        return '<button class="rps-btn" data-v="' + v + '" style="font-size:36px;padding:12px 20px;margin:4px;border-radius:16px;border:none;background:rgba(255,255,255,.1);cursor:pointer">' +
          ['✊', '✌', '✋'][v] + '</button>';
      }).join('') + '</div>';
  }
  function bind() {
    ov.querySelectorAll('.rps-btn').forEach(function (b) {
      b.onclick = function () { play(Number(b.getAttribute('data-v'))); };
    });
    var c = ov.querySelector('#rpsClose');
    if (c) c.onclick = close;
    var a = ov.querySelector('#rpsAgain');
    if (a) a.onclick = function () { close(); pgamerps(); };
  }
  async function play(pc) {
    if (busy || finished || closed) return;   // 防连点：一局没结算完不接受下一拳
    busy = true;
    ov.querySelectorAll('.rps-btn').forEach(function (b) { b.disabled = true; b.style.opacity = '.5'; });
    var ac = Math.floor(Math.random() * 3);
    var cloud = typeof penhGameCloud === 'function' && penhGameCloud() && typeof penhGameAsk === 'function';
    if (cloud) {
      try {
        var t = await penhGameAsk('你在玩石头剪刀布。只回复一个数字：0=石头 1=剪刀 2=布，不要解释。', '出拳吧，只回复 0、1 或 2', 10);
        var mm = t && String(t).match(/[012]/);
        if (mm) ac = parseInt(mm[0], 10);
      } catch (e) { /* 云端失败用本地随机，不卡死 */ }
    }
    busy = false;
    if (closed) return;
    var em = ['✊', '✌', '✋'], r;
    if (pc === ac) r = '平局！';
    else if ((pc === 0 && ac === 1) || (pc === 1 && ac === 2) || (pc === 2 && ac === 0)) { pw++; r = '你赢了！'; }
    else { aw++; r = 'AI赢了！'; }
    rn++;
    var h = '<div style="color:#fff;font-size:24px;margin-bottom:4px">石头剪刀布</div>' +
      '<div style="color:#aaa;font-size:14px;margin-bottom:8px">三局两胜 · 第' + rn + '/3局</div>' +
      '<div style="font-size:48px;margin:8px 0;color:#fff">你:' + em[pc] + ' vs AI:' + em[ac] + '</div>' +
      '<div style="color:' + (r === '你赢了！' ? '#0f0' : r === 'AI赢了！' ? '#f44' : '#ff0') + ';font-size:20px;margin:4px 0">' + r + '</div>' +
      '<div style="color:#888;font-size:14px">比分: 你 ' + pw + ' - ' + aw + ' AI</div>';
    if (rn < 3) {
      h += btnsHTML();
    } else {
      finished = true;
      var wn = pw > aw ? '你赢了！' : aw > pw ? 'AI赢了！' : '平局！';
      if (!noted && typeof penhGameNote === 'function') {
        noted = true;
        penhGameNote('我们玩了石头剪刀布' + (cloud ? '（云端对战）' : '') + '，比分 她' + pw + '-' + aw + ' AI，' + wn);
      }
      h += '<div style="color:' + (pw > aw ? '#0f0' : '#f44') + ';font-size:24px;margin:8px 0">' + wn + '</div>' +
        '<button id="rpsAgain" style="padding:8px 24px;margin:4px;border-radius:16px;border:none;background:#34c759;color:#fff;font-size:14px;cursor:pointer">🔄 再来一局</button>';
    }
    h += '<button id="rpsClose" style="margin-top:8px;padding:8px 32px;border-radius:16px;border:none;background:#007aff;color:#fff;font-size:14px;cursor:pointer">关闭</button>';
    ov.innerHTML = h;
    bind();
  }
  document.body.appendChild(ov);
  ov.innerHTML = '<div style="color:#fff;font-size:24px;margin-bottom:4px">石头剪刀布</div>' +
    '<div style="color:#aaa;font-size:14px;margin-bottom:16px">三局两胜 · ' +
    ((typeof penhGameCloud === 'function' && penhGameCloud()) ? '☁️云端 AI' : '🏠本地') + '</div>' +
    btnsHTML() +
    '<button id="rpsClose" style="margin-top:12px;padding:8px 32px;border-radius:16px;border:none;background:#007aff;color:#fff;font-size:14px;cursor:pointer">关闭</button>';
  bind();
}
