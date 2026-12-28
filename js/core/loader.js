// 按需加载层 (PLazy)：打开哪个 App/游戏才加载哪个模块，首屏不解析它们。
// 本地文件相对路径注入 <script>，离线可用（file:///android_asset 同样可加载）。
// MAP: appId -> [[src, 入口函数名], ...]，入口函数已存在视为已加载（防重复注入）。
var PLazy = (function () {
  var MAP = {
    camera: [['js/apps/media.js', 'pcam']],
    paPhotos: [['js/apps/media.js', 'prPhotos']],
    paFiles: [['js/apps/media.js', 'prFiles']],
    paMusic: [['js/apps/music.js', 'prMusic']],
    paMemo: [['js/apps/memo.js', 'prMemo']],
    paCalendar: [['js/apps/calendar.js', 'prCal']],
    paClock: [['js/apps/clock.js', 'prClock']],
    paCalc: [['js/apps/calc.js', 'prCalc']],
    paWeather: [['js/apps/weather.js', 'prWeather']],
    paMaps: [['js/apps/maps.js', 'prMaps']],
    paStore: [['js/apps/store.js', 'prStore']],
    paGuide: [['js/apps/guide.js', 'prGuide']],
    paDialer: [['js/apps/dialer.js', 'prDialer']],
    paSettings: [['js/apps/settings.js', 'prSettings'], ['js/apps/model-manager.js', 'prModelManager']],
    paReverse: [['js/apps/check.js', 'pchkCollect'], ['js/apps/reverse.js', 'prReverse']],
    paForum: [['js/apps/forum.js', 'prForum']],
    paCheck: [['js/apps/check.js', 'prCheck']],
    paCottage: [['js/apps/cottage.js', 'prCottage']],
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
  function needsLoad(id) {
    var list = MAP[id];
    if (!list) return false;
    for (var i = 0; i < list.length; i++) if (!entryReady(list[i])) return true;
    return false;
  }
  function loadOne(src, check) {
    if (loaded[src] || (check && typeof window[check] === 'function')) {
      loaded[src] = 1;
      return Promise.resolve();
    }
    if (loading[src]) return loading[src];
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
      p = p.then(function () { return loadOne(it[0], it[1]); });
    });
    return p.then(function () { return true; });
  }
  return { map: MAP, needsLoad: needsLoad, loadApp: loadApp, load: loadOne,
    beginIntent: beginIntent, isCurrentIntent: isCurrentIntent, cancelIntents: cancelIntents };
})();
