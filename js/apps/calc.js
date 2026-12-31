var _pce = '';
function _pcalcEsc(t) {
  return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function _pcalcHist() {
  try {
    var h = JSON.parse(PStore.ls.getRaw('pent_calc_hist') || '[]');
    return Array.isArray(h) ? h.filter(function (x) { return x && typeof x === 'object'; }) : [];
  } catch (e) { return []; }
}
function prCalcLegacy() {
  var hist = _pcalcHist();
  var el = document.getElementById('paCalcB'); if (!el) return;
  el.innerHTML = '<div class="pent-calc-d" id="pcd">0</div><div class="pent-calc-g">'
    + ['C', '⌫', '%', '/', '7', '8', '9', '*', '4', '5', '6', '-', '1', '2', '3', '+', '0', '00', '.', '='].map(function (b) {
      var cls = b === '=' ? 'ceq' : ('+-*/%'.indexOf(b) >= 0 ? 'cop' : '');
      return '<button class="' + cls + '" onclick="pcp(\'' + b + '\')">' + b + '</button>';
    }).join('') + '</div>'
    + (hist.length ? '<div style="margin-top:16px;font-size:13px;color:var(--ink-soft)">🕘 历史</div>'
      + hist.slice(0, 10).map(function (x) {
        var r = Number(x.r);
        var ok = isFinite(r);
        return '<div class="list-item"' + (ok ? ' onclick="_pce=\'' + r + '\';document.getElementById(\'pcd\').textContent=_pce"' : '') +
          '><span style="flex:1;color:var(--ink-soft)">' + _pcalcEsc(x.e) + '</span><b>= ' + _pcalcEsc(x.r) + '</b></div>';
      }).join('')
      + '<button class="pent-btn" style="width:100%;margin-top:8px" onclick="PStore.ls.remove(\'pent_calc_hist\');prCalc()">清空历史</button>' : '');
  _pce = '';
}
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
    } catch (e) { d.textContent = '错误'; _pce = ''; }
  }
  else { if (_pce.length >= 40) return; _pce += k; d.textContent = _pce; }
}

// ===== 第10.6步 分发器：开关开且 Vue bundle 就绪走新页，否则旧页 =====
function prCalc(){
  try{
    var on=(typeof pvuePilotCfg==='function')?pvuePilotCfg().calc:true;
    if(on&&window.PVuePages&&window.PVuePages.mount('calc'))return;
  }catch(e){}
  prCalcLegacy();
}
