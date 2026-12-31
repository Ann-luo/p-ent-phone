// 天气：随机天气（本地）+ wttr.in 真实天气。真实天气缓存带城市与时间戳，
// 30 分钟过期自动刷新；换城市不串旧缓存；接口返回字段全部转义后才拼 HTML，
// 旧版无版本标记的缓存 HTML 不再直接注入（防存量脏数据）。
var _pwxBusy = false, _pwxGen = 0, _pwxSaveTimer = null;
// 填城市即保存（输入防抖 400ms，失焦/回车立即存）：不用点「真实天气」
// 也长久保存，重启/覆盖安装不丢，AI 聊天按这个城市报天气。
function pwxCitySaveNow() {
  if (_pwxSaveTimer) { clearTimeout(_pwxSaveTimer); _pwxSaveTimer = null; }
  var inp = document.getElementById('pwxCity');
  if (!inp) return;
  var ok = (typeof pwxCitySet === 'function') ? pwxCitySet(inp.value) : false;
  var tip = document.getElementById('pwxCityTip');
  if (tip) tip.textContent = ok
    ? (inp.value.trim() ? '✅ 已保存「' + inp.value.trim() + '」，重启/更新不丢，AI 按这个城市报天气'
                        : '✅ 已保存：留空按 IP 自动定位（可能不准），填城市最稳')
    : '⚠️ 保存失败：存储空间可能满了';
}
function pwxCityInput() {
  if (_pwxSaveTimer) clearTimeout(_pwxSaveTimer);
  _pwxSaveTimer = setTimeout(pwxCitySaveNow, 400);
}
var _PWX_TTL = 30 * 60 * 1000;
function _pwxEsc(t) {
  return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function _pwxNum(v) { var n = Number(v); return isFinite(n) ? String(n) : '—'; }
function _pwxCache() {
  try {
    var c = JSON.parse(PStore.ls.getRaw('pent_wx_cache') || 'null');
    if (!c || c.v !== 2 || typeof c.html !== 'string' || !isFinite(c.t)) return null;
    return c;
  } catch (e) { return null; }
}
function pwxClearCache() {
  _pwxGen++;
  try { PStore.ls.remove('pent_wx_cache'); } catch (e) {}
  prWeather();
}
async function pwxReal() {
  if (_pwxBusy) return;
  _pwxBusy = true;
  var gen = ++_pwxGen;
  var btns = document.querySelectorAll('#paWeatherB .pent-btn');
  btns.forEach(function (b) { b.disabled = true; });
  try {
    var inp = document.getElementById('pwxCity');
    var city = inp ? inp.value.trim().slice(0, 60) : pwxCityGet();
    if (typeof pwxCitySet === 'function') pwxCitySet(city);
    else { try { PStore.ls.setRaw('pent_wx_city', city); } catch (e) {} }
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 8000) : null;
    var resp;
    try {
      resp = await fetch('https://wttr.in/' + encodeURIComponent(city) + '?format=j1&lang=zh',
        ctrl ? { signal: ctrl.signal } : undefined);
    } finally { if (timer) clearTimeout(timer); }
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    var data = await resp.json();
    var cur = data && data.current_condition && data.current_condition[0];
    var loc = data && data.nearest_area && data.nearest_area[0];
    if (!cur || !loc) throw new Error('bad data');
    var desc = (cur.lang_zh && cur.lang_zh[0] && cur.lang_zh[0].value) ||
      (cur.weatherDesc && cur.weatherDesc[0] && cur.weatherDesc[0].value) || '';
    var area = (loc.areaName && loc.areaName[0] && loc.areaName[0].value) || city || '';
    var forecast = '';
    var days = Array.isArray(data.weather) ? data.weather.slice(0, 3) : [];
    var fc = ['今天', '明天', '后天'];
    for (var i = 0; i < days.length; i++) {
      var d = days[i] || {};
      var hourly = Array.isArray(d.hourly) ? d.hourly : [];
      var code = (hourly[6] || hourly[0] || {}).weatherCode;
      forecast += '<div style="text-align:center;font-size:13px">' + fc[i] + '<br>' + pwxIcon(code) +
        '<br>' + _pwxNum(d.mintempC) + '°/' + _pwxNum(d.maxtempC) + '°</div>';
    }
    var h = '<div style="text-align:center;padding:20px"><div style="font-size:12px;color:#888">' +
      _pwxEsc(area) + ' · 实时天气</div><div style="font-size:72px">' + pwxIcon(cur.weatherCode) +
      '</div><div style="font-size:56px;font-weight:200">' + _pwxNum(cur.temp_C) +
      '°</div><div style="color:#aaa;font-size:16px">' + _pwxEsc(desc) + ' · 体感 ' + _pwxNum(cur.FeelsLikeC) +
      '°</div></div><div style="display:flex;justify-content:space-around;padding:16px">' + forecast +
      '</div><button class="pent-btn" style="width:calc(100% - 24px);margin:0 12px 8px" onclick="pwxClearCache()">🔄 返回随机天气</button>';
    try {
      PStore.ls.setRaw('pent_wx_cache', JSON.stringify({ v: 2, html: h, t: Date.now(), city: city }));
      PStore.ls.setRaw('pent_wx_ctx', JSON.stringify({ area: area, desc: desc, temp: cur.temp_C, feels: cur.FeelsLikeC, t: Date.now(), city: city }));
    } catch (e) {}
    // 期间用户改了城市/清了缓存：结果只进缓存，不覆盖当前界面
    if (gen === _pwxGen) prWeather();
  } catch (e) {
    if (gen === _pwxGen && typeof pnotify === 'function')
      pnotify({ title: '❌ 获取失败', text: '请检查网络后重试', icon: '⚠️' });
    if (gen === _pwxGen) prWeather();
  } finally {
    _pwxBusy = false;
  }
}
function pwxIcon(code) {
  var m = { 113: '☀️', 116: '⛅', 119: '☁️', 122: '☁️', 143: '🌫️', 176: '🌧️', 179: '🌧️', 182: '🌧️', 185: '🌧️', 200: '⛈️', 227: '🌨️', 230: '🌨️', 248: '🌫️', 260: '🌫️', 263: '🌧️', 266: '🌧️', 281: '🌧️', 284: '🌧️', 293: '🌧️', 296: '🌧️', 299: '🌧️', 302: '🌧️', 305: '🌧️', 308: '🌧️', 311: '🌧️', 314: '🌧️', 317: '🌧️', 320: '🌧️', 323: '🌨️', 326: '🌨️', 329: '🌨️', 332: '🌨️', 335: '🌨️', 338: '🌨️', 350: '🌨️', 353: '🌧️', 356: '🌧️', 359: '🌧️', 362: '🌨️', 365: '🌨️', 368: '🌨️', 371: '🌨️', 374: '🌧️', 377: '🌧️', 386: '⛈️', 389: '⛈️', 392: '🌨️', 395: '🌨️' };
  return m[code] || '🌤️';
}

function prWeather(){pentVueMount('weather');}
