// 计算器安全求值（Vue 页共用）；旧页面实现已于第10.10步删除。
function pcalcEval(expr) {
  // Safe arithmetic parser: numbers, + - * / % parentheses, unary minus. No eval.
  // % 的两种含义：后面跟数字/左括号时是取余（10%3=1），否则是百分号（50%=0.5，
  // 200+10%=200.1 按普通计算器口径）。旧版一律先吃掉 %，10%3 直接报错。
  var s = String(expr).replace(/\s+/g, ''); var i = 0;
  function peek() { return s[i]; }
  function pctIsModulo() { var n = s[i + 1]; return n !== undefined && /[\d.(]/.test(n); }
  function parseExpr() { var v = parseTerm(); while (peek() === '+' || peek() === '-') { var op = s[i++]; var r = parseTerm(); v = op === '+' ? v + r : v - r; } return v; }
  function parseTerm() {
    var v = parseFactor();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      var op = s[i++]; var r = parseFactor();
      if (op === '*') v *= r;
      else if (op === '/') { if (r === 0) throw new Error('div0'); v /= r; }
      else { if (r === 0) throw new Error('mod0'); v = v % r; }
    }
    return v;
  }
  function parseFactor() {
    var v;
    if (peek() === '-') { i++; return -parseFactor(); }
    if (peek() === '+') { i++; return parseFactor(); }
    if (peek() === '(') {
      i++; v = parseExpr();
      if (peek() !== ')') throw new Error('paren');
      i++;
    } else {
      var m = s.slice(i).match(/^\d*\.?\d+/); if (!m) throw new Error('num');
      i += m[0].length; v = parseFloat(m[0]);
    }
    // 后缀百分号（可连写 50%%），但 % 后面是运算对象时留给 parseTerm 取余
    while (peek() === '%' && !pctIsModulo()) { i++; v = v / 100; }
    return v;
  }
  var v = parseExpr();
  if (i < s.length) throw new Error('trailing');
  if (!isFinite(v)) throw new Error('inf');
  return Math.round(v * 1e10) / 1e10;
}
function pcp(k) {
  var d = document.getElementById('pcd'); if (!d) return;
  if (k === 'C') { _pce = ''; d.textContent = '0'; }
  else if (k === '⌫') { _pce = _pce.slice(0, -1); d.textContent = _pce || '0'; }
  else if (k === '=') {
    if (!_pce) return;
    try {
      var r = pcalcEval(_pce);
      var hist = _pcalcHist();
      hist.unshift({ e: _pce, r: r, t: Date.now() });
      try { PStore.ls.setRaw('pent_calc_hist', JSON.stringify(hist.slice(0, 30))); } catch (e) {}
      _pce = String(r); d.textContent = _pce;
    } catch (e) { d.textContent = PI18n.t("0bc1fb72ae1be5"); _pce = ''; }
  }
  else { if (_pce.length >= 40) return; _pce += k; d.textContent = _pce; }
}

function prCalc(){pentVueMount('calc');}
