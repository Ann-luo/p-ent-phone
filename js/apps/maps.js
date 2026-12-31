// Maps: embedded OSM view + place search + saved places (local).
var _pmapGen = 0;
function _pmapSaved() {
  try {
    var a = JSON.parse(PStore.ls.getRaw('pent_places') || '[]');
    return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }) : [];
  } catch (e) { return []; }
}
// onclick 参数编码：encodeURIComponent 不转义单引号，必须补上，否则收藏名可破出字符串
function _pmapArg(t) {
  return encodeURIComponent(String(t)).replace(/'/g, '%27').replace(/"/g, '%22');
}
function prMapsLegacy() {
  var el = document.getElementById('paMapsB'); if (!el) return;
  var saved = _pmapSaved();
  var q = PStore.ls.getRaw('pent_map_q') || '广州';
  var h = '<div style="display:flex;gap:8px;margin-bottom:10px">' +
    '<input id="pmapQ" class="pent-inp" style="flex:1" placeholder="搜索地点…" value="' + pmEsc(q) + '" onkeydown="if(event.key===\'Enter\')pmapSearch()">' +
    '<button class="pent-btn" onclick="pmapSearch()">搜索</button></div>';
  h += '<div style="border-radius:18px;overflow:hidden;border:1px solid var(--line);box-shadow:var(--shadow-card)">' +
    '<iframe id="pmapFrame" title="地图" style="width:100%;height:46dvh;border:0;display:block" loading="lazy" ' +
    'referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-popups" ' +
    'src="https://www.openstreetmap.org/export/embed.html?bbox=113.1%2C22.9%2C113.6%2C23.4&layer=mapnik"></iframe></div>';
  h += '<div style="display:flex;gap:8px;margin:10px 0"><button class="pent-btn" style="flex:1" onclick="pmapOpenExternal()">🌐 在地图网站打开</button>' +
    '<button class="pent-btn" style="flex:1" onclick="pmapSavePlace()">⭐ 收藏当前地点</button></div>';
  h += '<div style="font-size:14px;font-weight:600;margin:8px 0">⭐ 收藏的地点</div>';
  if (!saved.length) h += '<div style="color:var(--ink-soft);text-align:center;padding:18px">还没有收藏，搜个地点收藏起来吧</div>';
  saved.forEach(function (p, i) {
    h += '<div class="list-item" onclick="pmapGo(decodeURIComponent(\'' + _pmapArg(p) + '\'))"><span>📍</span><span style="flex:1">' + pmEsc(p) + '</span>' +
      '<span onclick="event.stopPropagation();pmapDelPlace(' + i + ')" style="color:#c0392b;padding:4px">✕</span></div>';
  });
  PUI.setHTML(el, h, 'maps');
}
function pmapSearch() {
  var inp = document.getElementById('pmapQ');
  var q = inp ? inp.value.trim() : '';
  if (!q) return;
  PStore.ls.setRaw('pent_map_q', q);
  pmapGo(q);
}
function pmapGo(q) {
  q = String(q || '').trim(); if (!q) return;
  var gen = ++_pmapGen;   // 竞态：只认最后一次搜索，旧结果不覆盖新地点
  PStore.ls.setRaw('pent_map_q', q);
  var inp = document.getElementById('pmapQ');
  if (inp) inp.value = q;
  // Geocode via Nominatim, then center the embed on the result.
  fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(q), (typeof AbortSignal!=='undefined'&&AbortSignal.timeout)?{signal:AbortSignal.timeout(8000)}:undefined)
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (rows) {
      if (gen !== _pmapGen) return;
      if (!Array.isArray(rows) || !rows.length) { pnotify({ title: '🗺️ 没找到这个地点', text: q, icon: '⚠️' }); return; }
      var lat = parseFloat(rows[0].lat), lon = parseFloat(rows[0].lon), d = 0.06;
      if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        pnotify({ title: '🗺️ 地点数据异常', text: q, icon: '⚠️' }); return;
      }
      var f = document.getElementById('pmapFrame');   // resolve 时重新取，防旧节点
      if (f) f.src = 'https://www.openstreetmap.org/export/embed.html?bbox=' +
        (lon - d) + '%2C' + (lat - d) + '%2C' + (lon + d) + '%2C' + (lat + d) +
        '&layer=mapnik&marker=' + lat + '%2C' + lon;
    })
    .catch(function () {
      if (gen === _pmapGen) pnotify({ title: '🗺️ 地图加载失败', text: '检查网络后重试', icon: '⚠️' });
    });
}
function pmapOpenExternal() {
  var q = PStore.ls.getRaw('pent_map_q') || '广州';
  window.open('https://www.openstreetmap.org/search?query=' + encodeURIComponent(q), '_blank', 'noopener,noreferrer');
}
function pmapSavePlace() {
  var q = (document.getElementById('pmapQ') || {}).value || PStore.ls.getRaw('pent_map_q') || '';
  q = q.trim(); if (!q) return;
  var saved = _pmapSaved();
  if (saved.indexOf(q) < 0) saved.unshift(q);
  PStore.ls.setRaw('pent_places', JSON.stringify(saved.slice(0, 30)));
  prMaps();
  pnotify({ title: '⭐ 已收藏', text: q, icon: '📍' });
}
function pmapDelPlace(i) {
  var saved = _pmapSaved();
  saved.splice(i, 1);
  PStore.ls.setRaw('pent_places', JSON.stringify(saved));
  prMaps();
}

function prMaps(){try{var on=(typeof pvuePilotCfg==='function')?pvuePilotCfg().maps:true;if(on&&window.PVuePages&&window.PVuePages.mount('maps'))return;}catch(e){}prMapsLegacy();}
