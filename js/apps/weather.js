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
    ? (inp.value.trim() ? PI18n.t("14345331e1df9b") + inp.value.trim() + PI18n.t("ab040fc98f6ea1")
                        : PI18n.t("be2f5da46ea896"))
    : PI18n.t("ccf8559835cf2f");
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

function pwxCacheView(c){
  if(!c||c.v!==2||!isFinite(c.t))return null;
  var v=c.details,ctx=null;
  try{ctx=JSON.parse(PStore.ls.getRaw('pent_wx_ctx')||'null')}catch(e){}
  // Old caches were rendered HTML. Extract only expected pure text/numbers; never inject it back.
  if(!v&&typeof c.html==='string'){
    try{
      var doc=new DOMParser().parseFromString(c.html,'text/html'),a=doc.body.children,head=a[0]&&a[0].children,rows=a[1]&&a[1].children;
      if(head&&head.length>=4){
        var spot=head[0].textContent.replace(/\s*[·•]\s*(实时天气|Live weather|Real-time weather)\s*$/i,'').trim();
        var ds=head[3].textContent.split(/\s*[·/]\s*(体感|Feels like|Body)\s*/i);
        v={area:spot,icon:head[1].textContent.trim(),temp:parseFloat(head[2].textContent),desc:ds[0].trim(),feels:parseFloat(ds[2]||''),days:[]};
        for(var i=0;rows&&i<Math.min(rows.length,3);i++){
          var rt=rows[i].textContent,mt=rt.match(/(-?\d+)°\s*\/\s*(-?\d+)°/);
          if(mt)v.days.push({icon:(rt.match(/[☀☁⛅🌧🌦🌫🌨⛈❄]/u)||['🌤️'])[0],min:mt[1],max:mt[2]});
        }
      }
    }catch(e){}
  }
  if(!v)return null;
  if(ctx&&String(ctx.city||'')===String(c.city||'')&&Math.abs(ctx.t-c.t)<60000)v=Object.assign({},v,{area:ctx.area,desc:ctx.desc,descEn:ctx.descEn,temp:ctx.temp,feels:ctx.feels});
  var h='<div style="text-align:center;padding:20px"><div style="font-size:12px;color:#888">'+_pwxEsc(v.area)+ ' '+PI18n.t("f198fd8d67cbf6")+'</div><div style="font-size:72px">'+_pwxEsc(v.icon||'🌤️')+'</div><div style="font-size:56px;font-weight:200">'+_pwxNum(v.temp)+'°</div><div style="color:#aaa;font-size:16px">'+_pwxEsc(pwxDisplayDesc(v))+PI18n.t("4c659806904cfd")+_pwxNum(v.feels)+'°</div></div><div style="display:flex;justify-content:space-around;padding:16px">';
  var names=['今天','明天','后天'];
  (Array.isArray(v.days)?v.days.slice(0,3):[]).forEach(function(d,i){h+='<div style="text-align:center;font-size:13px">'+PI18n.s(names[i])+'<br>'+_pwxEsc(d.icon||'🌤️')+'<br>'+_pwxNum(d.min)+'°/'+_pwxNum(d.max)+'°</div>'});
  h+='</div><button class="pent-btn" style="width:calc(100% - 24px);margin:0 12px 8px" onclick="pwxClearCache()">'+PI18n.t("123a0823f65ff9")+'</button>';
  return Object.assign({},c,{html:h});
}
function _pwxCache(){try{return pwxCacheView(JSON.parse(PStore.ls.getRaw('pent_wx_cache')||'null'))}catch(e){return null}}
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
    var forecast = '', dayDetails=[];
    var days = Array.isArray(data.weather) ? data.weather.slice(0, 3) : [];
    var fc = ['今天', '明天', '后天'];
    for (var i = 0; i < days.length; i++) {
      var d = days[i] || {};
      var hourly = Array.isArray(d.hourly) ? d.hourly : [];
      var code = (hourly[6] || hourly[0] || {}).weatherCode;
      dayDetails.push({icon:pwxIcon(code),min:d.mintempC,max:d.maxtempC});
      forecast += '<div style="text-align:center;font-size:13px">' + fc[i] + '<br>' + pwxIcon(code) +
        '<br>' + _pwxNum(d.mintempC) + '°/' + _pwxNum(d.maxtempC) + '°</div>';
    }
    var h = '<div style="text-align:center;padding:20px"><div style="font-size:12px;color:#888">' +
      _pwxEsc(area) + " <!--pi:f198fd8d67cbf6-->· 实时天气<!--/pi--></div><div style=\"font-size:72px\">" + pwxIcon(cur.weatherCode) +
      '</div><div style="font-size:56px;font-weight:200">' + _pwxNum(cur.temp_C) +
      '°</div><div style="color:#aaa;font-size:16px">' + _pwxEsc(desc) + PI18n.t("4c659806904cfd") + _pwxNum(cur.FeelsLikeC) +
      '°</div></div><div style="display:flex;justify-content:space-around;padding:16px">' + forecast +
      "</div><button class=\"pent-btn\" style=\"width:calc(100% - 24px);margin:0 12px 8px\" onclick=\"pwxClearCache()\"><!--pi:123a0823f65ff9-->🔄 返回随机天气<!--/pi--></button>";
    try {
      PStore.ls.setRaw('pent_wx_cache', JSON.stringify({ v: 2, html: h, details:{area:area,desc:desc,descEn:(cur.weatherDesc&&cur.weatherDesc[0]&&cur.weatherDesc[0].value)||'',icon:pwxIcon(cur.weatherCode),temp:cur.temp_C,feels:cur.FeelsLikeC,days:dayDetails}, t: Date.now(), city: city }));
      PStore.ls.setRaw('pent_wx_ctx', JSON.stringify({ area: area, desc: desc, descEn:(cur.weatherDesc&&cur.weatherDesc[0]&&cur.weatherDesc[0].value)||'', temp: cur.temp_C, feels: cur.FeelsLikeC, t: Date.now(), city: city }));
    } catch (e) {}
    // 期间用户改了城市/清了缓存：结果只进缓存，不覆盖当前界面
    if (gen === _pwxGen) prWeather();
  } catch (e) {
    if (gen === _pwxGen && typeof pnotify === 'function')
      pnotify({ title: PI18n.t("2b866f368839f5"), text: PI18n.t("d1934523939e4b"), icon: '⚠️' });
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
