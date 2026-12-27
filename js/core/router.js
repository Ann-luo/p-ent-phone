/* ═══ 阶段4 路由层 PRouter ═══
   页面切换统一管理 + 安卓返回键/手势逐级返回。
   层级（从上到下）：弹窗层栈 → 子页 → App → 桌面 → 锁屏。
   - 弹窗：PUI.showSheet 等打开时 push 一层，返回先关最上层弹窗；
     直接用 classList 打开的旧弹窗由 shell 的回退链按 DOM 状态兜底关闭。
   - 路由：go(name) 记录当前路由（lock/desktop/app:<id>/phone:<page>），
     popenApp/pcloseApp/switchPage/锁屏统一上报，不再各记各的。
   - 返回：back() 先弹层栈，再交给 shell 注册的回退链（子页→桌面→锁屏）；
     只有在锁屏层才返回 false，安卓才允许退出，不会从 App/桌面直接退出。
   不持有业务状态，只管层栈与当前路由名。 */
var PRouter = (function () {
  var stack = [];        // [{name, close}]
  var route = 'lock';    // 当前路由名
  var history = [];      // 最近路由（调试/将来按需加载用，上限 50）
  var fallback = null;   // shell 注册的回退链 function()->bool
  var gen = 0;           // 导航代次：每次 go 自增，异步回调凭它判断是否过期

  function go(name) {
    if (!name) return route;
    gen++;               // 同路由重入也算新意图，旧的懒加载回调作废
    if (name === route) return route;
    route = name;
    history.push(name);
    if (history.length > 50) history.shift();
    return route;
  }
  function current() { return route; }
  function generation() { return gen; }
  function routes() { return history.slice(); }

  /* 打开一层弹窗。同名重复 push 只保留最上一层（更新关闭回调）。 */
  function push(name, close) {
    remove(name);
    stack.push({ name: name, close: close });
    return stack.length;
  }
  function remove(name) {
    for (var i = stack.length - 1; i >= 0; i--) {
      if (stack[i].name === name) stack.splice(i, 1);
    }
  }
  function depth() { return stack.length; }
  function top() { return stack.length ? stack[stack.length - 1].name : null; }
  function clear() { stack.length = 0; }

  /* 关最上层弹窗。关闭回调抛错也算已处理，绝不让返回键卡死。 */
  function pop() {
    var layer = stack.pop();
    if (!layer) return false;
    try { if (layer.close) layer.close(); } catch (e) {}
    return true;
  }

  function setFallback(fn) { fallback = fn; }

  /* 安卓返回键/手势入口（MainActivity 调 pHandleBack → 这里）。
     返回 true=已逐级处理；false=已在锁屏层，允许退出。 */
  function back() {
    if (pop()) return true;
    if (fallback) {
      // 回退链抛错时绝不能返回 false（那等于允许安卓直接退出 App）；
      // 只有明确在锁屏层才放行。
      try { return !!fallback(); } catch (e) { return route !== 'lock'; }
    }
    return false;
  }

  return { go: go, current: current, generation: generation, routes: routes, push: push, remove: remove,
    pop: pop, depth: depth, top: top, clear: clear, setFallback: setFallback, back: back };
})();
