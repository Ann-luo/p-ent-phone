// 日历 + 日期备注（整理版）：点日期选中，下方清爽面板添加/编辑/删除备注；
// 本月备注列表按日排序，可点选/编辑/删除。数据仍是 pent_cn {'Y-M-D': 文本}，
// 旧数据原样兼容。备注文本全部转义，不再用 prompt/confirm 乱序流程。
var _calY = null, _calM = null, _calSel = null, _calEditing = false;

function pcalNotes() {
  try {
    var a = PStore.ls.getJSON('pent_cn', {});
    return (a && typeof a === 'object' && !Array.isArray(a)) ? a : {};
  } catch (e) { return {}; }
}
// 合法日期键校验：格式 Y-M-D 且是真实存在的日期（2026-2-30 不算）
function pcalValidKey(key) {
  var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(key || ''));
  if (!m) return null;
  var y = +m[1], mo = +m[2], d = +m[3];
  if (y < 1970 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  var dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return y + '-' + mo + '-' + d;
}
function pcalSaveNotes(a) { try { PStore.ls.setJSON('pent_cn', a); } catch (e) {} }
function pcalKey(y, m, d) { return y + '-' + (m + 1) + '-' + d; }
function pcalEsc(t) {
  return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function pcalSelParts() {
  var p = String(_calSel || '').split('-');
  return { y: +p[0], m: (+p[1]) - 1, d: +p[2] };
}

function prCal(y,m){if(isFinite(y)&&isFinite(m)){var nd=new Date(Math.min(2100,Math.max(1970,Math.floor(y))),Math.floor(m),1);_calY=nd.getFullYear();_calM=nd.getMonth();}pentVueMount('calendar');}
