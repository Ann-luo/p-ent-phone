function pgameguess() {
  var ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,.92);display:flex;flex-direction:column;align-items:center;justify-content:center';
  var target = Math.floor(Math.random() * 100) + 1, tries = 0, min = 1, max = 100;
  var done = false, noted = false, closed = false, commentSeq = 0;
  function close() { closed = true; ov.remove(); }
  ov.onclick = function (e) { if (e.target === ov) close(); };
  ov.innerHTML = "<div style=\"color:#fff;font-size:24px;margin-bottom:4px\"><!--pi:10ca9b6772a045-->猜数字<!--/pi--></div>" +
    "<div style=\"color:#aaa;font-size:14px;margin-bottom:12px\"><!--pi:469a40a6d39857-->1~100之间 ·<!--/pi--> " +
    ((typeof penhGameCloud === 'function' && penhGameCloud()) ? PI18n.t("b661a0acaf7ecc") : PI18n.t("4959276d204d2a")) + '</div>' +
    '<div id="pgGH" style="color:#ff0;font-size:18px;margin-bottom:12px;text-align:center;padding:0 16px"></div>' +
    "<input id=\"pgGI\" inputmode=\"numeric\" style=\"padding:10px;width:160px;border-radius:12px;border:none;text-align:center;font-size:24px;margin-bottom:8px;background:rgba(255,255,255,.15);color:#fff\" placeholder=\"输入数字\" data-pi-placeholder=\"2449d5ec999a17\"><br>" +
    "<button id=\"pgGB\" style=\"padding:10px 40px;border-radius:20px;border:none;background:#007aff;color:#fff;font-size:16px;cursor:pointer;margin-bottom:8px\"><!--pi:aaa3c943f252ba-->猜！<!--/pi--></button>" +
    "<button id=\"pgGAgain\" style=\"display:none;padding:10px 40px;border-radius:20px;border:none;background:#34c759;color:#fff;font-size:16px;cursor:pointer;margin-bottom:8px\"><!--pi:05a7ce041c507d-->🔄 再来一局<!--/pi--></button>" +
    "<div id=\"pgGC\" style=\"color:#888;font-size:14px\"><!--pi:6f46a78c26da83-->已猜 0 次<!--/pi--></div>" +
    "<button id=\"pgGClose\" style=\"margin-top:8px;padding:8px 16px;border-radius:16px;border:none;background:rgba(255,255,255,.1);color:#888;font-size:13px;cursor:pointer\"><!--pi:3fd47edce45b36-->关闭<!--/pi--></button>";
  document.body.appendChild(ov);
  var inp = ov.querySelector('#pgGI'), btn = ov.querySelector('#pgGB');
  var hint = ov.querySelector('#pgGH'), cnt = ov.querySelector('#pgGC');
  ov.querySelector('#pgGClose').onclick = close;
  ov.querySelector('#pgGAgain').onclick = function () { close(); pgameguess(); };
  btn.onclick = function () {
    if (done || closed) return;   // 猜中后回车/连点不再重复计数、重复记记忆
    var raw = inp.value.trim();
    if (!/^\d+$/.test(raw)) { hint.textContent = PI18n.t("479d81dd2cb769"); return; }
    var v = parseInt(raw, 10);
    if (v < 1 || v > 100) { hint.textContent = PI18n.t("df68636551fe45"); return; }
    tries++;
    commentSeq++;
    if (v === target) {
      done = true;
      hint.textContent = PI18n.t("2291d768782e06") + target + PI18n.t("cac07977b3462e") + tries + PI18n.t("172fb7e67b9b09");
      hint.style.color = '#0f0';
      btn.style.display = 'none';
      ov.querySelector('#pgGAgain').style.display = '';
      if (!noted && typeof penhGameNote === 'function') {
        noted = true;
        penhGameNote('我们玩了猜数字，她用了' + tries + '次猜中了 ' + target);
      }
    } else if (v < target) {
      min = Math.max(min, v + 1);
      hint.textContent = PI18n.t("7efc14e93aec37") + min + '~' + max;
    } else {
      max = Math.min(max, v - 1);
      hint.textContent = PI18n.t("43dbbacc767512") + min + '~' + max;
    }
    cnt.textContent = PI18n.t("6b225207f47aa6") + tries + PI18n.t("f81526efce1907");
    inp.value = '';
    if (!done && typeof penhGameCloud === 'function' && penhGameCloud() && typeof penhGameAsk === 'function') {
      var seq = commentSeq;
      penhGameAsk('你在陪用户玩猜数字（1~100），用一句俏皮短话点评她的猜测，不要泄露答案数字。',
        '她猜了 ' + v + '，' + (v < target ? '太小了' : '太大了') + '，这是第 ' + tries + ' 次，范围 ' + min + '~' + max, 60)
        .then(function (t) {
          // 只认最新一次猜测的点评：旧点评不拼到新提示/胜利文案后面
          if (t && !closed && !done && seq === commentSeq) hint.textContent += ' · ' + t;
        })
        .catch(function () {});
    }
  };
  inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') btn.click(); });
}
