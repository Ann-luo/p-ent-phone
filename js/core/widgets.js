// 常驻小模块：桌面小组件与闹钟恢复必须首屏就绪，不能随 App 按需加载。
// pgetWeather: 桌面天气小组件 + 天气 App 共用（原在 js/apps/weather.js）。
function pgetWeather(){var seed=parseInt(new Date().toISOString().split('T')[0].replace(/-/g,''))%100;var conditions=[{e:'☀️',t:'晴',h:28,l:18},{e:'⛅',t:'多云',h:25,l:16},{e:'🌧️',t:'小雨',h:22,l:14},{e:'⛈️',t:'雷阵雨',h:24,l:15},{e:'🌤️',t:'晴间多云',h:26,l:17},{e:'☁️',t:'阴',h:23,l:15},{e:'🌦️',t:'阵雨',h:21,l:13},{e:'🌫️',t:'雾',h:20,l:12}];var today=conditions[seed%conditions.length];var tH=today.h+Math.floor(seed%5)-2;var tL=today.l+Math.floor(seed%5)-2;var fh='';var fc=['明天','后天','大后天'];for(var i=0;i<3;i++){var ci=conditions[(seed+i+1)%conditions.length];var fhH=ci.h+Math.floor((seed+i)%5)-2;var fhL=ci.l+Math.floor((seed+i)%5)-2;fh+='<div style="text-align:center;font-size:13px">'+PI18n.s(fc[i])+'<br>'+ci.e+'<br>'+fhH+'°/'+fhL+'°</div>'}return{icon:today.e,type:today.t,high:tH,low:tL,fh:fh}}
// 闹钟：重启后恢复定时（原在 js/apps/clock.js 顶层）。时钟 App 按需加载后会
// 重新读取 _pAlarms 并重设同名定时器（_palArm 先 clearTimeout，不会重复响）。
var _pAlarms = [];
try { _pAlarms = PStore.ls.getJSON('pent_alarms', []); } catch (e) { _pAlarms = []; }
// 清洗存量：只留合法 HH:MM、按时间去重（旧数据可能有坏值/重复，重复会叠响）
function _palValid(t) {
  var m = /^(\d{1,2}):(\d{2})$/.exec(String(t || ''));
  if (!m) return null;
  var h = +m[1], mi = +m[2];
  if (h > 23 || mi > 59) return null;
  return (h < 10 ? '0' : '') + h + ':' + m[2];
}
(function () {
  var seen = {}, clean = [];
  (Array.isArray(_pAlarms) ? _pAlarms : []).forEach(function (a) {
    var t = _palValid(a && a.t);
    if (t && !seen[t]) { seen[t] = 1; clean.push(Object.assign({}, a, { t: t })); }
  });
  _pAlarms = clean;
})();
function _palSave() { try { PStore.ls.setJSON('pent_alarms', _pAlarms); } catch (e) {} }
var _palTimers = {};
function _palArm(t) {
  t = _palValid(t);
  if (!t) return false;
  if (_palTimers[t]) clearTimeout(_palTimers[t]);
  var p = t.split(':'); var n = new Date();
  var d = new Date(n.getFullYear(), n.getMonth(), n.getDate(), +p[0], +p[1], 0);
  // 过期策略：今天已过的时间排到明天（每日闹钟），不在启动时补响一串旧闹钟
  if (d <= n) d.setDate(d.getDate() + 1);
  _palTimers[t] = setTimeout(function () {
    delete _palTimers[t];
    // 响之前再确认这条闹钟还在（删除后残留的定时器不许响）
    var still = _pAlarms.some(function (a) { return _palValid(a && a.t) === t; });
    if (!still) return;
    if (typeof pnotify === 'function') pnotify({ title: PI18n.t("e95a68b441ed92"), text: t + PI18n.t("4ad0cbb5dc7345"), icon: '⏰', sys: true, target: 'paClock' });
    _palArm(t);   // 每日重复：响完排明天，不用等重启才恢复
  }, d - n);
  return true;
}
function _palCancel(t) {
  t = _palValid(t) || t;
  if (_palTimers[t]) { clearTimeout(_palTimers[t]); delete _palTimers[t]; }
}
// 与 _pAlarms 对齐：删掉的取消、还在的确保有定时器（时钟 App 改完列表调它）
function _palSync() {
  var want = {};
  _pAlarms.forEach(function (a) { var t = _palValid(a && a.t); if (t) want[t] = 1; });
  Object.keys(_palTimers).forEach(function (t) { if (!want[t]) _palCancel(t); });
  Object.keys(want).forEach(function (t) { if (!_palTimers[t]) _palArm(t); });
}
_pAlarms.forEach(function (a) { _palArm(a.t); });

// 论坛帖子缓存：主聊天提示词注入要用，首屏常驻（论坛 App 本体按需加载）。
var _pforumCache = [];
var _pforumCacheGen = 0;
async function pforumGetPosts() {
  try { var v = await idbGet('pent_forum_posts'); return Array.isArray(v) ? v : []; }
  catch (e) { return []; }
}
async function pforumRefreshCache() {
  var gen = ++_pforumCacheGen;
  try {
    var posts = await pforumGetPosts();
    if (gen === _pforumCacheGen) _pforumCache = posts;   // 旧刷新不覆盖新结果
  } catch (e) {}
  return _pforumCache;
}
pforumRefreshCache();

// 主动检查桩：心跳每 30 秒调用。未开启主动功能时零加载；开启了才按需
// 加载论坛/查手机模块，真实函数随后覆盖本桩，行为与常驻时一致。
async function checkForumProactive() {
  try {
    var cfg = await idbGet('pent_forum_cfg');
    if (!cfg || !cfg.proactiveEnabled || !Object.values(cfg.proactiveEnabled).some(function (v) { return v; })) return;
    var stub = checkForumProactive;
    await PLazy.loadApp('paForum');
    if (typeof window !== 'undefined' && window.checkForumProactive !== stub) {
      return window.checkForumProactive();
    }
  } catch (e) {}
}
async function checkProactiveCheck() {
  try {
    var cfg = await idbGet('pent_chk_cfg');
    if (!cfg || !cfg.enabled) return;
    var stub = checkProactiveCheck;
    await PLazy.loadApp('paCheck');
    if (typeof window !== 'undefined' && window.checkProactiveCheck !== stub) {
      return window.checkProactiveCheck();
    }
  } catch (e) {}
}

// 小屋后台活动桩：心跳调用。本地规则推进日志不烧 API；bgAI 开时才加载小屋模块调模型。
function checkCottageBackground() {
  try {
    if (typeof window.pcotBackgroundTick === 'function') { window.pcotBackgroundTick(); return; }
    var keys = PStore.ls.keys('pent_cottage_');
    if (!keys.length) return;
    var needModel = false, now = Date.now();
    keys.forEach(function (k) {
      var st = PStore.ls.getJSON(k, null); if (!st) return;
      if (st.bgAI && now - (st.lastBgAI || 0) >= 30 * 60000) needModel = true;
    });
    if (needModel && typeof PLazy !== 'undefined') {
      PLazy.loadApp('paCottage').then(function () {
        if (typeof window.pcotBackgroundTick === 'function') window.pcotBackgroundTick();
      }).catch(function () {});
      return;
    }
    // 本地规则：轻量推进，不加载小屋模块
    keys.forEach(function (k) {
      var st = PStore.ls.getJSON(k, null); if (!st || st.bgAI) return;
      if (now - (st.lastBg || 0) < 10 * 60000) return;
      var acts = ['它在客厅沙发上瘫着','它去小花园看了看菜','它在厨房翻冰箱','它在卧室躺着小憩','它在浴室泡澡','它换了件衣服','它在书架前翻书'];
      st.log = Array.isArray(st.log) ? st.log : [];
      st.log.unshift({ t: now, text: '（后台）' + acts[Math.floor(Math.random() * acts.length)] });
      st.log = st.log.slice(0, 80); st.lastBg = now;
      try { PStore.ls.setJSON(k, st); } catch (e) {}
    });
  } catch (e) {}
}


// ── 真实时间 + 本地真实天气上下文：所有模型发言统一注入（provider 层）──
// 天气只用真实数据：天气 App 联网缓存 / 这里静默刷新 wttr.in；无缓存不编造。
var _pwxCtxBusy = null, _pwxCtxLastTry = 0;
// 天气城市长久保存：填一次存 localStorage（pent_wx_city），重启/同签名覆盖
// 安装不丢，全量备份也带它（pent_ 前缀）。天气 App 与模型注入共用这一份。
function pwxCityGet() {
  try { return String(PStore.ls.getRaw('pent_wx_city') || '').trim().slice(0, 60); }
  catch (e) { return ''; }
}
function pwxRealEnabled() {
  try { return PStore.ls.getRaw('pent_wx_real_enabled') !== '0'; } catch (e) { return true; }
}
function pwxSetRealEnabled(on) {
  on = !!on;
  try { PStore.ls.setRaw('pent_wx_real_enabled', on ? '1' : '0'); } catch (e) { return false; }
  try { document.dispatchEvent(new CustomEvent('pent-weather-mode', { detail: { real: on } })); } catch (e) {}
  if (typeof pdtUpdateWidgets === 'function') pdtUpdateWidgets();
  if (typeof showToast === 'function') showToast(on ? PI18n.t("9370a453100d44") : PI18n.t("957dff9e4269b5"));
  return true;
}
function pwxSnapshot() {
  var real = pwxRealEnabled();
  var ctx = _pwxCtxRead();
  return {
    real: real,
    city: pwxCityGet(),
    ctx: ctx,
    stale: !!(ctx && Date.now() - ctx.t > 30 * 60000),
    expired: !!(ctx && Date.now() - ctx.t > 6 * 3600000),
    virtual: pgetWeather()
  };
}
function pwxCitySet(city) {
  city = String(city == null ? '' : city).trim().slice(0, 60);
  var old = pwxCityGet();
  try { PStore.ls.setRaw('pent_wx_city', city); } catch (e) { return false; }
  if (city !== old) {
    // 换了城市：旧城市的天气缓存作废，免得模型还按旧城市报天气
    try { PStore.ls.remove('pent_wx_ctx'); PStore.ls.remove('pent_wx_cache'); } catch (e) {}
    _pwxCtxLastTry = 0;
  }
  return true;
}
function pnowCtxText(now) {
  now = now || new Date();
  var wk = ['日','一','二','三','四','五','六'][now.getDay()];
  var h = now.getHours();
  var period = h < 5 ? '凌晨' : h < 8 ? '早上' : h < 11 ? '上午' : h < 13 ? '中午' :
    h < 17 ? '下午' : h < 19 ? '傍晚' : h < 23 ? '晚上' : '深夜';
  function p2(n){ return (n < 10 ? '0' : '') + n; }
  return now.getFullYear() + '年' + (now.getMonth()+1) + '月' + now.getDate() + '日 星期' + wk +
    ' ' + p2(h) + ':' + p2(now.getMinutes()) + '（' + period + '）';
}
function _pwxCtxRead() {
  try {
    var c = JSON.parse(PStore.ls.getRaw('pent_wx_ctx') || 'null');
    if (c && isFinite(c.t) && (c.desc || c.temp !== undefined) &&
        String(c.city || '') === pwxCityGet()) return c;
  } catch (e) {}
  // 旧版天气缓存只有 HTML：从中提取真实字段（提取不到就当没有，不编）
  try {
    var old = JSON.parse(PStore.ls.getRaw('pent_wx_cache') || 'null');
    if (old && old.v === 2 && typeof old.html === 'string' && isFinite(old.t)) {
      var txt = old.html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
      var m = /(.{1,30}?) · 实时天气\s*\S+\s*(-?\d+)°\s*(.+?) · 体感\s*(-?\d+)°/.exec(txt);
      if (m && String(old.city || '') === pwxCityGet())
        return { area: m[1].trim(), temp: m[2], desc: m[3].trim(), feels: m[4], t: old.t, city: old.city || '' };
    }
  } catch (e) {}
  return null;
}
function pwxCtxText() {
  var c = _pwxCtxRead();
  if (!c) return '';
  var age = Date.now() - c.t;
  if (age > 6 * 3600000) return '';   // 太旧不冒充当前天气
  var d = new Date(c.t);
  function p2(n){ return (n < 10 ? '0' : '') + n; }
  var parts = [];
  if (c.area) parts.push(c.area);
  if (c.desc) parts.push(c.desc);
  if (c.temp !== undefined && c.temp !== '') parts.push(c.temp + '°C');
  if (c.feels !== undefined && c.feels !== '' && String(c.feels) !== String(c.temp)) parts.push('体感 ' + c.feels + '°C');
  if (!parts.length) return '';
  return '本地真实天气（' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ' 更新）：' + parts.join('，') + '。';
}
// 静默刷新真实天气（节流：进行中不重复、失败 10 分钟内不重试、30 分钟内新鲜不刷）
// 返回 Promise 表示真的发起了请求；返回 null 表示跳过（调用方不用等）。
function pwxRefreshSilent(opts) {
  var force = !!(opts && opts.force);
  var c = _pwxCtxRead();
  if (!force && c && Date.now() - c.t < 30 * 60000) return null;
  if (_pwxCtxBusy) return _pwxCtxBusy;
  if (!force && Date.now() - _pwxCtxLastTry < 10 * 60000) return null;
  _pwxCtxLastTry = Date.now();
  var city = pwxCityGet();   // 用长久保存的城市；留空才按 IP 自动定位
  var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 6000) : null;
  _pwxCtxBusy = fetch('https://wttr.in/' + encodeURIComponent(city) + '?format=j1&lang=zh',
      ctrl ? { signal: ctrl.signal } : undefined)
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (data) {
      var cur = data && data.current_condition && data.current_condition[0];
      var loc = data && data.nearest_area && data.nearest_area[0];
      if (!cur) throw new Error('bad data');
      var ctx = {
        area: (loc && loc.areaName && loc.areaName[0] && loc.areaName[0].value) || city || '',
        desc: (cur.lang_zh && cur.lang_zh[0] && cur.lang_zh[0].value) ||
              (cur.weatherDesc && cur.weatherDesc[0] && cur.weatherDesc[0].value) || '',
        descEn: (cur.weatherDesc && cur.weatherDesc[0] && cur.weatherDesc[0].value) || "", temp: cur.temp_C, feels: cur.FeelsLikeC, t: Date.now(), city: city
      };
      try { PStore.ls.setRaw('pent_wx_ctx', JSON.stringify(ctx)); } catch (e) {}
      try { document.dispatchEvent(new CustomEvent('pent-weather-updated', { detail: ctx })); } catch (e) {}
      if (typeof pdtUpdateWidgets === 'function') pdtUpdateWidgets();
      return true;
    })
    .catch(function () { return false; })
    .then(function (v) { if (timer) clearTimeout(timer); _pwxCtxBusy = null; return v; });
  return _pwxCtxBusy;
}
// 发言前等天气就绪：新鲜直接走；需刷新最多等 2.5 秒，超时先发言、天气下条再带上。
function pcontextReady() {
  var p = null;
  try { p = pwxRefreshSilent(); } catch (e) { p = null; }
  if (!p) return Promise.resolve();
  return Promise.race([p, new Promise(function (res) { setTimeout(res, 2500); })]);
}
function pcontextText() {
  var wx = '';
  try { wx = pwxCtxText(); } catch (e) {}
  return '【此刻·真实时间】现在是 ' + pnowCtxText() + '，这是用户手机的真实时间。' +
    (wx || '当前没有可靠的本地天气数据，不要编造天气。') +
    '被问到几点/日期/天气时按这里回答，不要说自己看不到时间；自然地把时间感带进语气（如深夜别太吵、饭点可提一句），不要每句都报时。';
}
// 把上下文拼进 system（复制数组、不改调用方原消息；已注入过不重复叠）
function pinjectContext(messages) {
  var msgs = (messages || []).slice();
  var ctx = pcontextText();
  for (var i = 0; i < msgs.length; i++) {
    if (msgs[i] && msgs[i].role === 'system') {
      var c = msgs[i].content;
      if (typeof c === 'string' && c.indexOf('【此刻·真实时间】') >= 0) return msgs;
      msgs[i] = Object.assign({}, msgs[i], {
        content: (typeof c === 'string' && c) ? (c + '\n\n' + ctx) : ctx
      });
      return msgs;
    }
  }
  msgs.unshift({ role: 'system', content: ctx });
  return msgs;
}

// ── 纪念日倒计时：pent_anniversaries [{id,name,date:'YYYY-MM-DD',yearly}] ──
function pannList() {
  try {
    var a = PStore.ls.getJSON('pent_anniversaries', []);
    return Array.isArray(a) ? a.filter(function (x) { return x && x.name && /^\d{4}-\d{2}-\d{2}$/.test(x.date || ''); }) : [];
  } catch (e) { return []; }
}
function pannSave(list) {
  try { PStore.ls.setJSON('pent_anniversaries', (list || []).slice(0, 50)); } catch (e) {}
}
// 下一次发生与倒计时天数（yearly 每年循环；一次性过了返回负数）
function pannNext(item, now) {
  now = now || new Date();
  var p = String(item.date).split('-'), y = +p[0], m = +p[1] - 1, d = +p[2];
  var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  var target = new Date(y, m, d);
  if (item.yearly !== false) {
    target = new Date(today.getFullYear(), m, d);
    if (target < today) target = new Date(today.getFullYear() + 1, m, d);
  }
  var days = Math.round((target - today) / 86400000);
  var since = Math.round((today - new Date(y, m, d)) / 86400000);
  return { target: target, days: days, sinceDays: since };
}
function pannNearest(now) {
  var list = pannList().map(function (x) {
    var n = pannNext(x, now); return { item: x, days: n.days, target: n.target, sinceDays: n.sinceDays };
  }).filter(function (x) { return x.days >= 0; })
    .sort(function (a, b) { return a.days - b.days; });
  return list[0] || null;
}
function pannText(now) {
  var n = pannNearest(now);
  if (!n) return '';
  if (n.days === 0) return '🎂 今天是「' + n.item.name + '」！';
  return '🎂「' + n.item.name + '」还有 ' + n.days + ' 天';
}

// ── 自定义寄语（桌面小组件+锁屏，设置里随便写，空=每日一句）──
function pmottoGet(){try{return PStore.ls.getRaw('pent_motto')||''}catch(e){return ''}}
function pmottoSet(v){v=String(v||'').trim().slice(0,80);try{PStore.ls.setRaw('pent_motto',v)}catch(e){}pmottoApply();if(typeof pdtUpdateWidgets==='function')pdtUpdateWidgets();return v}
function pmottoApply(){var el=document.getElementById('lsMotto');if(el)el.textContent=pmottoGet()}
if(typeof document!=='undefined')document.addEventListener('DOMContentLoaded',pmottoApply);
setTimeout(function(){try{pmottoApply()}catch(e){}},800);

function pwxDisplayDesc(ctx){
  if(!ctx)return PI18n.s('未知天气');
  var d=String(ctx.desc||'').trim();
  if(PI18n.lang()==='en'&&ctx.descEn)return String(ctx.descEn);
  var reverse={'sunny':'晴','clear':'晴朗','partly cloudy':'局部多云','cloudy':'多云','overcast':'阴','mist':'薄雾','fog':'雾','haze':'霾','smoky haze':'烟霾','light rain':'小雨','showers':'阵雨','thunderstorms':'雷阵雨','heavy rain':'大雨','moderate rain':'中雨','light snow':'小雪','snow':'雪','freezing rain':'冻雨'};
  var z=reverse[d.toLowerCase()]||d;
  return PI18n.s(z)||PI18n.s('未知天气');
}
