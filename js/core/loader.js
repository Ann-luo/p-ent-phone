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
    paReverse: [['js/apps/check.js', 'pchkCollect'], ['js/apps/reverse.js', 'prReverse'], ['js/vue/pages-vue.js', 'PVueMemoMount']],
    paForum: [['js/apps/forum.js', 'prForum'], ['js/vue/pages-vue.js', 'PVueMemoMount']],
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
  var VUE_PAGE = { paMemo:'memo', paCalc:'calc', paDialer:'dialer', paGuide:'guide', paWeather:'weather',
    paMaps:'maps', paClock:'clock', paCalendar:'calendar', paSettings:'settings', paStore:'store',
    paMemory:'memory', paWorldbook:'worldbook', paPhotos:'photos', paFiles:'files', paMusic:'music',
    paNotify:'notify', paGames:'games', paMessages:'messages', paForum:'forum', paCheck:'check',
    paReverse:'reverse', paCottage:'cottage', paPet:'pet', paSurprise:'surprise', paGroup:'group',
    paCardShop:'cardshop' };
  function itemNeeded(id, it) {
    // 开关关（或救急切旧版）时不加载 Vue bundle，旧页不被 bundle 故障挡住
    if (it[0] === 'js/vue/pages-vue.js' && VUE_PAGE[id]) {
      try { if (typeof pvuePilotCfg === 'function' && !pvuePilotCfg()[VUE_PAGE[id]]) return false; } catch (e) {}
    }
    return true;
  }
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
        // Vue bundle 坏了不挡旧页：分发器见不到 PVuePages 会自动回 Legacy
        return it[0] === 'js/vue/pages-vue.js' ? q.catch(function () { return false; }) : q;
      });
    });
    return p.then(function () { return true; });
  }
  return { map: MAP, needsLoad: needsLoad, loadApp: loadApp, load: loadOne,
    beginIntent: beginIntent, isCurrentIntent: isCurrentIntent, cancelIntents: cancelIntents };
})();

// ===== 第10.3步 Vue试点开关桥（常驻，设置页未打开备忘录也能切）=====
// 配置键 pent_vue_pilot_cfg 与 vue-pilot/src/adapter.ts 同口径，默认开。
function pvuePilotCfg(){try{var c=PStore.ls.getJSON('pent_vue_pilot_cfg',{});return{memo:!c||c.memo!==false,calc:!c||c.calc!==false,dialer:!c||c.dialer!==false,guide:!c||c.guide!==false,weather:!c||c.weather!==false,maps:!c||c.maps!==false,clock:!c||c.clock!==false,calendar:!c||c.calendar!==false,settings:!c||c.settings!==false,store:!c||c.store!==false,memory:!c||c.memory!==false,worldbook:!c||c.worldbook!==false,desktop:!c||c.desktop!==false,lockscreen:!c||c.lockscreen!==false,photos:!c||c.photos!==false,files:!c||c.files!==false,music:!c||c.music!==false,notify:!c||c.notify!==false,games:!c||c.games!==false,messages:!c||c.messages!==false,forum:!c||c.forum!==false,check:!c||c.check!==false,reverse:!c||c.reverse!==false,cottage:!c||c.cottage!==false,pet:!c||c.pet!==false,surprise:!c||c.surprise!==false,group:!c||c.group!==false,cardshop:!c||c.cardshop!==false,chat:!c||c.chat!==false}}catch(e){return{memo:true,calc:true,dialer:true,guide:true,weather:true,maps:true,clock:true,calendar:true,settings:true,store:true,memory:true,worldbook:true,desktop:true,lockscreen:true,photos:true,files:true,music:true,notify:true,games:true,messages:true,forum:true,check:true,reverse:true,cottage:true,pet:true,surprise:true,group:true,cardshop:true,chat:true}}}
function pvuePilotSet(patch){try{var c=pvuePilotCfg();for(var k in patch)c[k]=patch[k];PStore.ls.setJSON('pent_vue_pilot_cfg',c)}catch(e){}}
function pvuePilotToggle(on){pvuePilotSet({memo:!!on});if(typeof showToast==='function')showToast(on?'🧪 已开：备忘录 Vue 页':'已关：备忘录回旧版（数据同一份）')}
function pvuePageToggle(page,on){var patch={};patch[page]=!!on;pvuePilotSet(patch);var names={calc:'计算器',dialer:'拨号',guide:'新手小本本',weather:'天气',maps:'地图',clock:'时钟',calendar:'日历',settings:'设置',store:'商店',memory:'记忆宫殿',worldbook:'世界书',photos:'相册',files:'文件',music:'音乐',notify:'通知',games:'小游戏',messages:'短信',forum:'论坛',check:'查手机',reverse:'AI小手机',cottage:'小屋',pet:'宠物',surprise:'惊喜',group:'群聊',cardshop:'角色卡商店',chat:'聊天'};if(typeof showToast==='function')showToast((on?'🧪 已开：':'已关：')+(names[page]||page)+(on?' Vue 页':'回旧版（数据同一份）'))}

function pvueShellToggle(page,on){
  var patch={};patch[page]=!!on;pvuePilotSet(patch);
  var name=page==='desktop'?'桌面':page==='chat'?'聊天':'锁屏';
  if(on){
    if(page==='chat'){if(typeof PLazy!=='undefined')PLazy.load('js/vue/pages-vue.js','PVueMemoMount').then(function(){if(window.PVuePages&&pvuePilotCfg().chat)window.PVuePages.mount('chat')}).catch(function(){});}
    else if(typeof window.pvueShellApply==='function')window.pvueShellApply(true);
    else if(typeof PLazy!=='undefined')PLazy.load('js/vue/pages-vue.js','PVueMemoMount').then(function(){if(window.PVuePages&&pvuePilotCfg()[page])window.PVuePages.mount(page)}).catch(function(){});
  }else{
    try{if(window.PVuePages&&window.PVuePages.unmountPage)window.PVuePages.unmountPage(page)}catch(e){}
    try{
      if(page==='desktop'&&typeof window.pvueDesktopLegacyRestore==='function')window.pvueDesktopLegacyRestore();
      if(page==='lockscreen'&&typeof window.pvueLockLegacyRestore==='function')window.pvueLockLegacyRestore();
    }catch(e){}
  }
  if(typeof showToast==='function')showToast((on?'🧪 已开：':'已关：')+name+(on?' Vue 页':'回旧版（数据同一份）'));
}
