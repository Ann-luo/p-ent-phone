// 按需加载层 (PLazy)：打开哪个 App/游戏才加载哪个模块，首屏不解析它们。
// 本地文件相对路径注入 <script>，离线可用（file:///android_asset 同样可加载）。
// 单 HTML 版模块内嵌在 __pentInlineModules 注册表，优先从注册表注入，不请求外部文件。
// MAP: appId -> [[src, 入口函数名], ...]，入口函数已存在视为已加载（防重复注入）。
var PLazy = (function () {
  var MAP = {
    camera: [['js/apps/media.js', 'pcam']],
    paPhotos: [['js/apps/media.js', 'prPhotos'], ['js/vue/pages-vue.js', 'PVueMemoMount']],
    paFiles: [['js/apps/media.js', 'prFiles'], ['js/vue/pages-vue.js', 'PVueMemoMount']],
    paMusic: [['js/apps/music.js', 'prMusic'], ['js/vue/pages-vue.js', 'PVueMemoMount']],
    paMemo: [['js/apps/memo.js', 'prMemo'], ['js/vue/pages-vue.js', 'PVueMemoMount']],
    paCalendar: [['js/apps/calendar.js', 'prCal'], ['js/vue/pages-vue.js', 'PVueMemoMount']],
    paClock: [['js/apps/clock.js', 'prClock'], ['js/vue/pages-vue.js', 'PVueMemoMount']],
    paCalc: [['js/apps/calc.js', 'prCalc'], ['js/vue/pages-vue.js', 'PVueMemoMount']],
    paWeather: [['js/apps/weather.js', 'prWeather'], ['js/vue/pages-vue.js', 'PVueMemoMount']],
    paMaps: [['js/apps/maps.js', 'prMaps'], ['js/vue/pages-vue.js', 'PVueMemoMount']],
    paStore: [['js/apps/store.js', 'prStore'], ['js/vue/pages-vue.js', 'PVueMemoMount']],
    paGuide: [['js/apps/guide.js', 'prGuide'], ['js/vue/pages-vue.js', 'PVueMemoMount']],
    paDialer: [['js/apps/dialer.js', 'prDialer'], ['js/vue/pages-vue.js', 'PVueMemoMount']],
    paSettings: [['js/apps/settings.js', 'prSettings'], ['js/apps/model-manager.js', 'prModelManager'], ['js/vue/pages-vue.js', 'PVueMemoMount']],
    paMemory: [['js/vue/pages-vue.js', 'PVueMemoMount']],
    paWorldbook: [['js/vue/pages-vue.js', 'PVueMemoMount']],
    paNotify: [['js/vue/pages-vue.js', 'PVueMemoMount']],
    paGames: [['js/vue/pages-vue.js', 'PVueMemoMount']],
    paMessages: [['js/vue/pages-vue.js', 'PVueMemoMount']],
    paReverse: [['js/apps/check.js', 'pchkCollect'], ['js/apps/reverse/01-core.js', ''], ['js/apps/reverse/02-pages.js', 'prReverse'], ['js/vue/pages-vue.js', 'PVueMemoMount']],
    paForum: [['js/apps/forum/01-feed.js', ''], ['js/apps/forum/02-detail.js', 'prForum'], ['js/vue/pages-vue.js', 'PVueMemoMount']],
    paCheck: [['js/apps/check.js', 'prCheck'], ['js/vue/pages-vue.js', 'PVueMemoMount']],
    paCottage: [['js/apps/cottage.js', 'prCottage'], ['js/vue/pages-vue.js', 'PVueMemoMount']],
    paPet: [['js/vue/pages-vue.js', 'PVueMemoMount']],
    paSurprise: [['js/vue/pages-vue.js', 'PVueMemoMount']],
    paGroup: [['js/vue/pages-vue.js', 'PVueMemoMount']],
    paCardShop: [['js/vue/pages-vue.js', 'PVueMemoMount']],
    pgame_2048: [['js/games/2048.js', 'pgame2048']],
    pgame_gomoku: [['js/games/gomoku.js', 'pgamegomoku']],
    pgame_guess: [['js/games/guess.js', 'pgameguess']],
    pgame_rps: [['js/games/rps.js', 'pgamerps']],
    pgame_bj: [['js/games/blackjack.js', 'pgamebj']],
    pgame_snake: [['js/games/snake.js', 'pgamesnake']],
    pgame_minesweeper: [['js/games/minesweeper.js', 'pgameminesweeper']],
    pgame_drawguess: [['js/games/drawguess.js', 'pgameDrawGuess']],
    pgame_flight: [['js/games/flight.js', 'pgameFlight']]
  };
  var loaded = {}, loading = {};
  var intentGen = 0;   // 打开意图代次：快速连点多个 App 时，只有最后一次意图能打开
  function beginIntent() { return ++intentGen; }
  function isCurrentIntent(tok) { return tok === intentGen; }
  function cancelIntents() { intentGen++; }
  function entryReady(it) {
    return !!loaded[it[0]] || (it[1] && typeof window[it[1]] === 'function');
  }
  function itemNeeded(id, it) { return true; }
  function needsLoad(id) {
    var list = MAP[id];
    if (!list) return false;
    for (var i = 0; i < list.length; i++) if (itemNeeded(id, list[i]) && !entryReady(list[i])) return true;
    return false;
  }
  function loadOne(src, check) {
    if (loaded[src] || (check && typeof window[check] === 'function')) {
      loaded[src] = 1;
      return Promise.resolve();
    }
    if (loading[src]) return loading[src];
    // 单 HTML 版:懒加载模块内嵌在 __pentInlineModules 注册表里,不再请求相对路径文件
    try {
      var inline = window.__pentInlineModules && window.__pentInlineModules[src];
      if (typeof inline === 'string') {
        var el = document.createElement('script');
        el.textContent = inline;
        document.head.appendChild(el);
        if (check && typeof window[check] !== 'function') return Promise.reject(new Error('内嵌模块入口缺失: ' + src));
        loaded[src] = 1;
        return Promise.resolve();
      }
    } catch (e) { return Promise.reject(e); }
    loading[src] = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      var settled = false;
      var timer = setTimeout(function () {
        if (settled) return; settled = true;
        delete loading[src];
        if (s.parentNode) s.parentNode.removeChild(s);
        reject(new Error('模块加载超时: ' + src));
      }, 20000);
      s.src = src;
      s.async = false;
      s.onload = function () {
        if (settled) return; settled = true; clearTimeout(timer);
        // 脚本到了但入口函数不在 = 文件坏了/版本对不上，不能假装已加载
        if (check && typeof window[check] !== 'function') {
          delete loading[src];
          reject(new Error('模块加载后入口缺失: ' + src));
          return;
        }
        loaded[src] = 1; delete loading[src]; resolve();
      };
      s.onerror = function () {
        if (settled) return; settled = true; clearTimeout(timer);
        delete loading[src];
        if (s.parentNode) s.parentNode.removeChild(s);   // 摘掉坏标签，下次能重试
        reject(new Error('模块加载失败: ' + src));
      };
      document.head.appendChild(s);
    });
    return loading[src];
  }
  function loadApp(id) {
    var list = MAP[id];
    if (!list) return Promise.resolve(false);
    var p = Promise.resolve();
    list.forEach(function (it) {
      if (!itemNeeded(id, it)) return;
      p = p.then(function () {
        var q = loadOne(it[0], it[1]);
        return q;
      });
    });
    return p.then(function () { return true; });
  }
  return { map: MAP, needsLoad: needsLoad, loadApp: loadApp, load: loadOne,
    beginIntent: beginIntent, isCurrentIntent: isCurrentIntent, cancelIntents: cancelIntents };
})();

// ===== 第10.9切流：二十九页只走 Vue，不再保留旧页分发/开关 =====
var _pentRescueOpenedAt=0;
function pentVueMount(page){
  try{
    if(window.PVuePages&&window.PVuePages.mount(page))return true;
  }catch(e){}
  try{PStore.ls.setRaw('pent_rescue_last_error','Vue 页面挂载失败：'+page)}catch(e){}
  if(Date.now()-_pentRescueOpenedAt>3000){_pentRescueOpenedAt=Date.now();if(typeof pnotify==='function')pnotify({title:PI18n.t("a5f4e9966865f9"),text:PI18n.t("8635235d2fd343"),icon:'🛟'});if(typeof pentOpenRescue==='function')pentOpenRescue();}
  return false;
}
function pentVueMountPromise(page){
  return pentVueMount(page) ? (window.__pvueHostPromise||Promise.resolve()) : Promise.reject(new Error('Vue 页面挂载失败：'+page));
}
