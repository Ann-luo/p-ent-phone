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
      if (!Array.isArray(rows) || !rows.length) { pnotify({ title: PI18n.t("b526c6a3399a4c"), text: q, icon: '⚠️' }); return; }
      var lat = parseFloat(rows[0].lat), lon = parseFloat(rows[0].lon), d = 0.06;
      if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        pnotify({ title: PI18n.t("d447543c83bd0a"), text: q, icon: '⚠️' }); return;
      }
      var f = document.getElementById('pmapFrame');   // resolve 时重新取，防旧节点
      if (f) f.src = 'https://www.openstreetmap.org/export/embed.html?bbox=' +
        (lon - d) + '%2C' + (lat - d) + '%2C' + (lon + d) + '%2C' + (lat + d) +
        '&layer=mapnik&marker=' + lat + '%2C' + lon;
    })
    .catch(function () {
      if (gen === _pmapGen) pnotify({ title: PI18n.t("47172f2cb046c2"), text: PI18n.t("1713bf139c3a88"), icon: '⚠️' });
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
  pnotify({ title: PI18n.t("3964daded872bb"), text: q, icon: '📍' });
}
function pmapDelPlace(i) {
  var saved = _pmapSaved();
  saved.splice(i, 1);
  PStore.ls.setRaw('pent_places', JSON.stringify(saved));
  prMaps();
}

function prMaps(){pentVueMount('maps');}
