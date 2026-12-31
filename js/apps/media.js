// 相册 / 文件：长按多选、导出、预览。
// 修复要点：选择按稳定 id（不再按下标，列表变化不误删）；长按触发后
// 抑制紧随的 click（按住再久也不误触）；复选框区域可点；到上限拒绝
// 新增并提示（不再静默删最旧）；查看空/坏数据不崩；IDB 读失败时
// 绝不拿空数组整表覆盖。
var _P_PHOTO_CAP = 100, _P_FILE_CAP = 50;
function _pEsc(t) {
  return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function _pArg(t) {
  return encodeURIComponent(String(t)).replace(/'/g, '%27').replace(/"/g, '%22');
}
function _pNewId(prefix) {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}
// 读列表：成功返回数组（无数据=[]）；读失败/数据非数组返回 null，
// 调用方必须据此中止写入，不能当空表覆盖。
async function _pIdbList(key) {
  try {
    var v = await idbGet(key);
    if (v == null) return [];
    return Array.isArray(v) ? v : null;
  } catch (e) { return null; }
}
function _pHash(s) {
  s = String(s || '');
  var h = 5381, step = Math.max(1, Math.floor(s.length / 512));
  for (var i = 0; i < s.length; i += step) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return s.length + '.' + h.toString(36);
}
// 稳定 id：新数据带 id；旧数据用 时间+名称+内容指纹 派生（不写回，避免读时覆盖竞态）
function _pItemId(item, kind, seen) {
  var base;
  if (item && (typeof item.id === 'string' || typeof item.id === 'number') && String(item.id)) {
    base = 'id:' + item.id;
  } else if (kind === 'photo') {
    base = 'photo:' + ((item && item.t) || '') + ':' + _pHash(item && item.d);
  } else {
    base = 'file:' + ((item && item.time) || '') + ':' + ((item && item.name) || '') +
      ':' + ((item && item.size) || '') + ':' + _pHash(item && item.data);
  }
  if (seen) {
    var n = (seen[base] = (seen[base] || 0) + 1);
    if (n > 1) base += '#' + n;
  }
  return base;
}
function _pIdsOf(a, kind) {
  var seen = {};
  return a.map(function (item) { return _pItemId(item, kind, seen); });
}
function _pFindById(a, kind, id) {
  var ids = _pIdsOf(a, kind);
  var idx = ids.indexOf(String(id));
  if (idx < 0 && typeof id === 'number' && a[id]) idx = id;   // 旧下标调用兼容
  return idx;
}
function _pSafeSrc(d, kinds) {
  if (typeof d !== 'string') return '';
  var m = /^data:([a-z]+\/[a-z0-9.+-]+)[;,]/i.exec(d);
  if (m) return kinds.indexOf(m[1].toLowerCase().split('/')[0]) >= 0 ||
    kinds.indexOf(m[1].toLowerCase()) >= 0 ? d : '';
  if (/^blob:/i.test(d)) return d;
  return '';
}

// ---- Long-press multi-select (album & files, like a real gallery) ----
var _pPhotoSel = null, _pFileSel = null;
var _pPressTimer = null, _pPressXY = null, _pPressSuppress = 0, _pPressFired = false;
function _pPressStart(e, fn) {
  _pPressCancel();
  _pPressFired = false;
  _pPressXY = [e.clientX || 0, e.clientY || 0];
  _pPressTimer = setTimeout(function () {
    _pPressTimer = null; _pPressFired = true;
    try { if (navigator.vibrate) navigator.vibrate(12); } catch (_) {}
    fn();
  }, 480);
}
function _pPressMove(e) {
  if (_pPressTimer && _pPressXY &&
      Math.hypot((e.clientX || 0) - _pPressXY[0], (e.clientY || 0) - _pPressXY[1]) > 12) _pPressCancel();
}
function _pPressCancel() { if (_pPressTimer) { clearTimeout(_pPressTimer); _pPressTimer = null; } }
// 松手时才开始抑制窗口：按住多久都只吞掉松手后的那次 click
function _pPressEnd() {
  _pPressCancel();
  if (_pPressFired) { _pPressSuppress = Date.now() + 500; _pPressFired = false; }
}
function _pPressSuppressed() { return Date.now() < _pPressSuppress; }
function _pSelCount(sel) { return sel ? Object.keys(sel).length : 0; }
function _pSelBar(count, total, kind) {
  var all = total > 0 && count === total;
  return '<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px">' +
    '<button class="pent-btn" onclick="p' + kind + 'ExitSelect()">取消</button>' +
    '<span style="flex:1;text-align:center;font-size:14px">已选 ' + count + ' / ' + total + '</span>' +
    '<button class="pent-btn" onclick="p' + kind + 'SelectAll()">' + (all ? '取消全选' : '全选') + '</button></div>' +
    '<div style="display:flex;gap:8px;margin-bottom:12px">' +
    '<button class="pent-btn" style="flex:1' + (count ? '' : ';opacity:.45') + '" onclick="p' + kind + 'ExportSelected()">📤 导出所选</button>' +
    '<button class="pent-btn" style="flex:1;color:#ff3b30' + (count ? '' : ';opacity:.45') + '" onclick="p' + kind + 'DeleteSelected()">🗑️ 删除所选</button></div>';
}
function _pCheck(on) {
  return '<span style="position:absolute;top:6px;right:6px;width:28px;height:28px;border-radius:50%;border:2px solid #fff;background:' +
    (on ? '#34c759' : 'rgba(0,0,0,.35)') +
    ';color:#fff;font-size:15px;line-height:26px;text-align:center;box-shadow:0 1px 4px rgba(0,0,0,.4);pointer-events:none">' +
    (on ? '✓' : '') + '</span>';
}
function _pReadFail(kind) {
  pnotify({ title: '读取失败', text: kind + '数据没读出来，已取消操作（不会覆盖原数据）', icon: '⚠️' });
}

// Photos selection（按 id）
function pphotoEnterSelect(id) { _pPhotoSel = {}; if (id != null) _pPhotoSel[String(id)] = 1; prPhotos(); }
function pphotoExitSelect() { _pPhotoSel = null; prPhotos(); }
function pphotoTap(id) {
  if (_pPressSuppressed()) return;
  id = String(id);
  if (_pPhotoSel) {
    if (_pPhotoSel[id]) delete _pPhotoSel[id]; else _pPhotoSel[id] = 1;
    prPhotos();
  } else pviewPhoto(id);
}
async function pphotoSelectAll() {
  var a = await _pIdbList('pent_photos');
  if (!a) { _pReadFail('相册'); return; }
  var ids = _pIdsOf(a, 'photo');
  if (_pSelCount(_pPhotoSel) === ids.length && ids.length) _pPhotoSel = {};
  else { _pPhotoSel = {}; ids.forEach(function (id) { _pPhotoSel[id] = 1; }); }
  prPhotos();
}
async function pphotoDeleteSelected() {
  var sel = _pPhotoSel || {};
  if (!_pSelCount(sel)) { pnotify({ title: '还没选照片', icon: '⚠️' }); return; }
  if (!confirm('删除所选 ' + _pSelCount(sel) + ' 张照片？')) return;
  var a = await _pIdbList('pent_photos');
  if (!a) { _pReadFail('相册'); return; }
  var ids = _pIdsOf(a, 'photo');
  var kept = a.filter(function (_, i) { return !sel[ids[i]]; });
  var removed = a.length - kept.length;
  try { await idbPut('pent_photos', kept); } catch (e) { pnotify({ title: '删除失败', icon: '⚠️' }); return; }
  _pPhotoSel = null; prPhotos();
  pnotify({ title: '🗑️ 已删除 ' + removed + ' 张', icon: '✅' });
}
async function pphotoExportSelected() {
  var sel = _pPhotoSel || {};
  if (!_pSelCount(sel)) { pnotify({ title: '还没选照片', icon: '⚠️' }); return; }
  var a = await _pIdbList('pent_photos');
  if (!a) { _pReadFail('相册'); return; }
  var ids = _pIdsOf(a, 'photo');
  var ok = 0, total = 0;
  a.forEach(function (p, i) { if (sel[ids[i]]) { total++; if (pdownloadPhotoData(p, i)) ok++; } });
  _pPhotoSel = null; prPhotos();
  pnotify({ title: '📤 导出完成', text: '成功 ' + ok + '/' + total + ' 张到系统相册', icon: '✅' });
}
// Files selection（按 id）
function pfileEnterSelect(id) { _pFileSel = {}; if (id != null) _pFileSel[String(id)] = 1; prFiles(); }
function pfileExitSelect() { _pFileSel = null; prFiles(); }
function pfileTap(id) {
  if (_pPressSuppressed()) return;
  id = String(id);
  if (_pFileSel) {
    if (_pFileSel[id]) delete _pFileSel[id]; else _pFileSel[id] = 1;
    prFiles();
  } else pviewFile(id);
}
async function pfileSelectAll() {
  var a = await _pIdbList('pent_files');
  if (!a) { _pReadFail('文件'); return; }
  var ids = _pIdsOf(a, 'file');
  if (_pSelCount(_pFileSel) === ids.length && ids.length) _pFileSel = {};
  else { _pFileSel = {}; ids.forEach(function (id) { _pFileSel[id] = 1; }); }
  prFiles();
}
async function pfileDeleteSelected() {
  var sel = _pFileSel || {};
  if (!_pSelCount(sel)) { pnotify({ title: '还没选文件', icon: '⚠️' }); return; }
  if (!confirm('删除所选 ' + _pSelCount(sel) + ' 个文件？')) return;
  var a = await _pIdbList('pent_files');
  if (!a) { _pReadFail('文件'); return; }
  var ids = _pIdsOf(a, 'file');
  var kept = a.filter(function (_, i) { return !sel[ids[i]]; });
  var removed = a.length - kept.length;
  try { await idbPut('pent_files', kept); } catch (e) { pnotify({ title: '删除失败', icon: '⚠️' }); return; }
  _pFileSel = null; prFiles();
  pnotify({ title: '🗑️ 已删除 ' + removed + ' 个文件', icon: '✅' });
}
async function pfileExportSelected() {
  var sel = _pFileSel || {};
  if (!_pSelCount(sel)) { pnotify({ title: '还没选文件', icon: '⚠️' }); return; }
  var a = await _pIdbList('pent_files');
  if (!a) { _pReadFail('文件'); return; }
  var ids = _pIdsOf(a, 'file');
  var ok = 0, total = 0;
  for (var i = 0; i < a.length; i++) {
    if (sel[ids[i]]) { total++; if (await pexportFile(a[i], true)) ok++; }
  }
  _pFileSel = null; prFiles();
  pnotify({ title: '📤 导出完成', text: '成功 ' + ok + '/' + total + ' 个文件', icon: '✅' });
}

function pcam() {
  var inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*'; inp.capture = 'environment';
  inp.onchange = function () {
    var f = inp.files && inp.files[0]; if (!f) return;
    _pimgToData(f, 400).then(function (d) { return _psavePhotoData(d); })
      .then(function () { prPhotos(); pnotify({ title: '📷 照片已保存', icon: '📷' }); })
      .catch(function (e) {
        pnotify({ title: e && e.code === 'cap' ? '📷 相册已满' : '📷 存储失败',
          text: e && e.code === 'cap' ? '最多 ' + _P_PHOTO_CAP + ' 张，先删几张再拍' : '',
          icon: '⚠️' });
      });
  };
  inp.click();
}
async function prPhotosLegacy() {
  var el = document.getElementById('pvuePhotosHost') || document.getElementById('paPhotosB'); if (!el) return;
  var a = await _pIdbList('pent_photos');
  if (!a) {
    PUI.setHTML(el, '<div style="color:#888;text-align:center;padding:40px">⚠️ 相册读取失败<br>' +
      '<button class="pent-btn" style="margin-top:12px" onclick="prPhotos()">重试</button></div>', 'photos');
    return;
  }
  var sel = _pPhotoSel;
  var ids = _pIdsOf(a, 'photo');
  // 清掉已不存在的选中 id，计数不虚报
  if (sel) Object.keys(sel).forEach(function (id) { if (ids.indexOf(id) < 0) delete sel[id]; });
  var head = sel ? _pSelBar(_pSelCount(sel), a.length, 'photo')
    : '<div style="display:flex;gap:8px;margin-bottom:12px"><button class="pent-btn" style="flex:1" onclick="pcam()">📷 拍照</button>' +
      '<button class="pent-btn" style="flex:1" onclick="paddPhoto()">🖼️ 导入</button>' +
      (a.length ? '<button class="pent-btn" style="flex:1" onclick="pphotoEnterSelect()">☑️ 选择</button>' : '') + '</div>' +
      (a.length ? '<div style="display:flex;gap:8px;margin-bottom:12px"><button class="pent-btn" style="flex:1" onclick="pdownloadAllPhotos()">⬇️ 批量下载</button>' +
        '<button class="pent-btn" style="flex:1" onclick="pexportAlbum()">📤 导出相册(网页)</button></div>' +
        '<div style="font-size:11px;color:#888;text-align:center;margin-bottom:8px">长按照片可多选，单击查看 · ' +
        a.length + '/' + _P_PHOTO_CAP + ' 张</div>' : '');
  var grid = a.length
    ? '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px">' + a.map(function (p, i) {
        var id = ids[i], on = sel && sel[id];
        var src = _pSafeSrc(p && p.d, ['image']);
        return '<div style="position:relative;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;cursor:pointer" ' +
          'oncontextmenu="return false" ' +
          'onpointerdown="_pPressStart(event,function(){pphotoEnterSelect(decodeURIComponent(\'' + _pArg(id) + '\'))})" ' +
          'onpointermove="_pPressMove(event)" onpointerup="_pPressEnd()" onpointercancel="_pPressEnd()" onpointerleave="_pPressEnd()" ' +
          'onclick="pphotoTap(decodeURIComponent(\'' + _pArg(id) + '\'))">' +
          (src
            ? '<img draggable="false" loading="lazy" decoding="async" src="' + _pEsc(src) + '" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:4px;display:block;pointer-events:none;' +
              (on ? 'outline:3px solid #34c759;outline-offset:-3px;opacity:.85;transform:scale(.97)' : '') + '">'
            : '<div style="width:100%;aspect-ratio:1;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.06);border-radius:4px;pointer-events:none">🖼️</div>') +
          (sel ? _pCheck(on) : '') + '</div>';
      }).join('') + '</div>'
    : '<div style="color:#888;text-align:center;padding:40px">📷<br>点「拍照」现拍，或「导入」从系统相册选图</div>';
  PUI.setHTML(el, head + grid, 'photos');
}
async function pexportAlbum() {
  var a = await _pIdbList('pent_photos');
  if (!a) { _pReadFail('相册'); return; }
  if (!a.length) { pnotify({ title: '相册为空', icon: '⚠️' }); return; }
  pnotify({ title: '⏳ 正在生成...', icon: '📤' });
  var date = new Date().toISOString().slice(0, 10);
  var h = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>相册 ' + date + '</title></head><body>' +
    '<div class="t">📷 相册 · ' + a.length + '张</div>';
  a.forEach(function (p) {
    var src = _pSafeSrc(p && p.d, ['image']);
    if (!src) return;
    h += '<div class="p"><img src="' + _pEsc(src) + '">' +
      '<span style="display:block;text-align:center;color:#888;font-size:12px;padding:4px 0">📌 长按图片保存到相册</span></div>';
  });
  h += '</body></html>';
  if (typeof saveFileToDevice === 'function') saveFileToDevice('相册_' + date + '.html', h, 'text/html;charset=utf-8');
  else pnotify({ title: '❌ 导出不可用', icon: '⚠️' });
}
async function _psavePhotoData(d) {
  var a = await _pIdbList('pent_photos');
  if (!a) { var e1 = new Error('read'); e1.code = 'read'; throw e1; }
  if (a.length >= _P_PHOTO_CAP) { var e2 = new Error('cap'); e2.code = 'cap'; throw e2; }
  a.unshift({ id: _pNewId('ph'), d: d, t: Date.now() });
  await idbPut('pent_photos', a);
}
function _pimgToData(file, maxW) {
  return new Promise(function (res, rej) {
    var r = new FileReader();
    r.onerror = rej;
    r.onload = function (e) {
      var img = new Image();
      img.onerror = rej;
      img.onload = function () {
        if (!img.width || !img.height) { rej(new Error('bad image')); return; }
        var c = document.createElement('canvas');
        var sc = Math.min(1, maxW / img.width);
        c.width = Math.max(1, Math.round(img.width * sc));
        c.height = Math.max(1, Math.round(img.height * sc));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        try { res(c.toDataURL('image/jpeg', 0.5)); } catch (e2) { res(c.toDataURL('image/png')); }
      };
      img.src = e.target.result;
    };
    r.readAsDataURL(file);
  });
}
function paddPhoto() {
  var inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true;
  inp.onchange = async function () {
    var files = Array.prototype.slice.call(inp.files || []);
    if (!files.length) return;
    var ok = 0, skip = 0, capSkip = 0;
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (f.size > 10 * 1024 * 1024) { skip++; continue; }
      try {
        var d = await _pimgToData(f, 400);
        await _psavePhotoData(d);
        ok++;
      } catch (e) { if (e && e.code === 'cap') capSkip++; else skip++; }
    }
    prPhotos();
    pnotify({ title: '🖼️ 导入完成',
      text: '成功 ' + ok + ' 张' + (capSkip ? '，相册已满跳过 ' + capSkip + ' 张（上限 ' + _P_PHOTO_CAP + '，先删几张）' : '') +
        (skip ? '，跳过 ' + skip + ' 张(过大/无效)' : ''),
      icon: '🖼️' });
  };
  inp.click();
}
// Download = user-initiated export to system gallery (never automatic).
function pdownloadPhotoData(p, i) {
  var d = _pSafeSrc(p && p.d, ['image']);
  if (!d) return false;
  var name = 'pent_photo_' + (p.t && isFinite(p.t)
    ? new Date(p.t).toISOString().slice(0, 19).replace(/[:T]/g, '-')
    : (Date.now() + '_' + i)) + '.jpg';
  var b64 = d.indexOf(',') >= 0 ? d.split(',')[1] : d;
  if (typeof PentNative !== 'undefined' && PentNative.saveImageToGallery) {
    try { return !!PentNative.saveImageToGallery(window.__pentBridgeToken || '', name, b64); } catch (e) { return false; }
  }
  if (typeof saveFileToDevice === 'function') { saveFileToDevice(name, d, 'image/jpeg'); return true; }
  return false;
}
async function pdownloadPhoto(id) {
  var a = await _pIdbList('pent_photos');
  if (!a) { _pReadFail('相册'); return; }
  var i = _pFindById(a, 'photo', id);
  if (i < 0) { pnotify({ title: '⬇️ 照片已不存在', icon: '⚠️' }); return; }
  if (pdownloadPhotoData(a[i], i)) pnotify({ title: '⬇️ 已下载到系统相册', icon: '✅' });
  else pnotify({ title: '⬇️ 下载失败', icon: '⚠️' });
}
async function pdownloadAllPhotos() {
  var a = await _pIdbList('pent_photos');
  if (!a) { _pReadFail('相册'); return; }
  if (!a.length) { pnotify({ title: '相册为空', icon: '⚠️' }); return; }
  if (!confirm('把相册里 ' + a.length + ' 张照片全部下载到系统相册？')) return;
  var ok = 0;
  for (var i = 0; i < a.length; i++) if (pdownloadPhotoData(a[i], i)) ok++;
  pnotify({ title: '⬇️ 批量下载完成', text: '成功 ' + ok + '/' + a.length + ' 张', icon: '✅' });
}
async function pviewPhoto(id) {
  var a = await _pIdbList('pent_photos');
  if (!a) { _pReadFail('相册'); return; }
  var i = _pFindById(a, 'photo', id);
  var src = i >= 0 ? _pSafeSrc(a[i] && a[i].d, ['image']) : '';
  if (!src) { pnotify({ title: '🖼️ 这张照片已不存在或数据损坏', icon: '⚠️' }); prPhotos(); return; }
  var pid = _pIdsOf(a, 'photo')[i];
  var ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,.95);display:flex;align-items:center;justify-content:center';
  ov.onclick = function () { ov.remove(); };
  ov.innerHTML = '<img loading="lazy" decoding="async" src="' + _pEsc(src) + '" style="max-width:95%;max-height:88%;object-fit:contain">' +
    '<button class="pent-btn" style="position:absolute;bottom:max(24px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%)" ' +
    'onclick="event.stopPropagation();pdownloadPhoto(decodeURIComponent(\'' + _pArg(pid) + '\'))">⬇️ 下载到系统相册</button>';
  document.body.appendChild(ov);
}
async function pdelPhoto(id) {
  var a = await _pIdbList('pent_photos');
  if (!a) { _pReadFail('相册'); return; }
  var i = _pFindById(a, 'photo', id);
  if (i < 0) return;
  a.splice(i, 1);
  try { await idbPut('pent_photos', a); } catch (e) { pnotify({ title: '删除失败', icon: '⚠️' }); return; }
  prPhotos();
}
async function prFilesLegacy() {
  var el = document.getElementById('pvueFilesHost') || document.getElementById('paFilesB'); if (!el) return;
  var a = await _pIdbList('pent_files');
  if (!a) {
    PUI.setHTML(el, '<div style="color:#888;text-align:center;padding:40px">⚠️ 文件读取失败<br>' +
      '<button class="pent-btn" style="margin-top:12px" onclick="prFiles()">重试</button></div>', 'files');
    return;
  }
  var sel = _pFileSel;
  var ids = _pIdsOf(a, 'file');
  if (sel) Object.keys(sel).forEach(function (id) { if (ids.indexOf(id) < 0) delete sel[id]; });
  var tip = '<div style="background:rgba(255,255,255,.05);border-radius:12px;padding:10px 14px;margin-top:12px;font-size:11px;color:#888;line-height:1.6;text-align:center">' +
    '<b style="color:#aaa">📋 支持预览</b><br>🖼️图片(jpg/png/gif/webp/svg) 🎵音频(mp3/wav/ogg/flac)<br>' +
    '🎬视频(mp4/webm/mov/mkv) 📕PDF<br>📝文本(txt/md/log) 💻代码(html/css/js/json/xml)<br>📦压缩包(zip/rar/7z)<br>' +
    '<span style="color:#666">单个 ≤50MB 存入IndexedDB · ' + a.length + '/' + _P_FILE_CAP + ' 个</span></div>';
  var head = sel ? _pSelBar(_pSelCount(sel), a.length, 'file')
    : '<div style="display:flex;gap:8px;margin-bottom:12px"><button class="pent-btn" style="flex:1" onclick="paddFile()">➕ 添加文件</button>' +
      (a.length ? '<button class="pent-btn" onclick="pfileEnterSelect()">☑️ 选择</button>' : '') + '</div>' +
      (a.length ? '<div style="font-size:11px;color:#888;text-align:center;margin-bottom:8px">长按文件可多选，单击打开</div>' : '');
  var body = a.length ? a.map(function (f, i) {
    var icon = '📄'; var n = (f && f.name) || '';
    if (/\.(jpg|jpeg|png|gif|webp|bmp|svg)$/i.test(n)) icon = '🖼️';
    else if (/\.(mp3|wav|ogg|flac|aac|m4a)$/i.test(n)) icon = '🎵';
    else if (/\.(mp4|webm|mov|mkv|avi)$/i.test(n)) icon = '🎬';
    else if (/\.pdf$/i.test(n)) icon = '📕';
    else if (/\.(zip|rar|7z|tar|gz)$/i.test(n)) icon = '📦';
    else if (/\.(txt|md|log)$/i.test(n)) icon = '📝';
    else if (/\.(html|css|js|json|xml)$/i.test(n)) icon = '💻';
    var id = ids[i], on = sel && sel[id];
    return '<div class="list-item" style="-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;cursor:pointer;' +
      (on ? 'background:rgba(52,199,89,.16);outline:2px solid #34c759;outline-offset:-2px' : '') + '" ' +
      'oncontextmenu="return false" ' +
      'onpointerdown="_pPressStart(event,function(){pfileEnterSelect(decodeURIComponent(\'' + _pArg(id) + '\'))})" ' +
      'onpointermove="_pPressMove(event)" onpointerup="_pPressEnd()" onpointercancel="_pPressEnd()" onpointerleave="_pPressEnd()" ' +
      'onclick="pfileTap(decodeURIComponent(\'' + _pArg(id) + '\'))">' +
      (sel ? '<span style="width:28px;height:28px;flex:none;border-radius:50%;border:2px solid #888;background:' +
        (on ? '#34c759' : 'transparent') + ';color:#fff;font-size:15px;line-height:26px;text-align:center">' + (on ? '✓' : '') + '</span>' : '') +
      '<span>' + icon + '</span><span style="flex:1;word-break:break-all">' + _pEsc(n) + '</span>' +
      '<span style="font-size:11px;color:#888">' + (f && isFinite(f.size) && f.size ? Math.round(f.size / 1024) + 'KB' : '') + '</span></div>';
  }).join('') + tip
    : '<div style="color:#888;text-align:center;padding:40px">📁<br>点击上方按钮添加文件<br><span style="font-size:12px">所有文件类型均支持</span></div>' + tip;
  PUI.setHTML(el, head + body, 'files');
}
function paddFile() {
  var inp = document.createElement('input');
  inp.type = 'file';
  inp.onchange = async function () {
    var f = inp.files && inp.files[0]; if (!f) return;
    if (f.size > 50 * 1024 * 1024) { pnotify({ title: '文件过大', text: '不能超过 50MB', icon: '⚠️' }); return; }
    var before = await _pIdbList('pent_files');
    if (!before) { _pReadFail('文件'); return; }
    if (before.length >= _P_FILE_CAP) {
      pnotify({ title: '📁 文件已满', text: '最多 ' + _P_FILE_CAP + ' 个，先删几个再添加', icon: '⚠️' });
      return;
    }
    var r = new FileReader();
    r.onerror = function () { pnotify({ title: '读取文件失败', icon: '⚠️' }); };
    r.onload = async function (e) {
      var a = await _pIdbList('pent_files');
      if (!a) { _pReadFail('文件'); return; }
      if (a.length >= _P_FILE_CAP) {
        pnotify({ title: '📁 文件已满', text: '最多 ' + _P_FILE_CAP + ' 个，先删几个再添加', icon: '⚠️' });
        return;
      }
      a.unshift({ id: _pNewId('fi'), name: f.name, size: f.size, data: e.target.result, time: Date.now() });
      try {
        await idbPut('pent_files', a);
        prFiles();
        pnotify({ title: '📁 文件已添加', text: f.name, icon: '📁' });
      } catch (ex) { pnotify({ title: '存储失败', text: '文件太大，请尝试更小的文件', icon: '⚠️' }); }
    };
    r.readAsDataURL(f);
  };
  inp.click();
}
async function pdelFile(id) {
  var a = await _pIdbList('pent_files');
  if (!a) { _pReadFail('文件'); return; }
  var i = _pFindById(a, 'file', id);
  if (i < 0) return;
  a.splice(i, 1);
  try { await idbPut('pent_files', a); } catch (e) { pnotify({ title: '删除失败', icon: '⚠️' }); return; }
  prFiles();
}
async function pviewFile(id) {
  var a = await _pIdbList('pent_files');
  if (!a) { _pReadFail('文件'); return; }
  var i = _pFindById(a, 'file', id);
  var f = i >= 0 ? a[i] : null;
  if (!f) { pnotify({ title: '📁 这个文件已不存在', icon: '⚠️' }); prFiles(); return; }
  var n = f.name || '';
  var d = typeof f.data === 'string' ? f.data : '';
  var ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:999999;background:rgba(0,0,0,.95);display:flex;flex-direction:column';
  ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
  var hd = document.createElement('div');
  hd.style.cssText = 'display:flex;align-items:center;padding:12px;gap:12px';
  var cls = document.createElement('span');
  cls.textContent = '✕'; cls.style.cssText = 'cursor:pointer;color:#fff;font-size:24px';
  cls.onclick = function () { ov.remove(); };
  var nm = document.createElement('span');
  nm.textContent = n;
  nm.style.cssText = 'color:#fff;font-size:16px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
  hd.appendChild(cls); hd.appendChild(nm);
  var dl = document.createElement('span');
  dl.textContent = '📤';
  dl.style.cssText = 'color:#007aff;font-size:18px;cursor:pointer;padding:6px 12px;border:1px solid #007aff;border-radius:16px;margin-left:auto';
  dl.onclick = function (e) { e.stopPropagation(); pexportFile(f); };
  hd.appendChild(dl);
  ov.appendChild(hd);
  var body = document.createElement('div');
  body.style.cssText = 'flex:1;display:flex;align-items:center;justify-content:center;min-height:0';
  var src;
  if (/\.(jpg|jpeg|png|gif|webp|bmp|svg)$/i.test(n) && (src = _pSafeSrc(d, ['image']))) {
    body.innerHTML = '<img src="' + _pEsc(src) + '" style="max-width:95%;max-height:95%;object-fit:contain">';
  } else if (/\.pdf$/i.test(n) && (src = _pSafeSrc(d, ['application/pdf']))) {
    // sandbox：伪装成 pdf 的 html 数据也跑不了脚本、摸不到本页
    body.innerHTML = '<iframe sandbox="" src="' + _pEsc(src) + '" style="width:100%;height:100%;border:none"></iframe>';
  } else if (/\.(mp3|wav|ogg|flac|aac|m4a)$/i.test(n) && (src = _pSafeSrc(d, ['audio']))) {
    body.innerHTML = '<audio src="' + _pEsc(src) + '" controls style="width:90%" autoplay></audio>';
  } else if (/\.(mp4|webm|mov|mkv|avi)$/i.test(n) && (src = _pSafeSrc(d, ['video']))) {
    body.innerHTML = '<video src="' + _pEsc(src) + '" controls style="width:95%;max-height:90%" autoplay></video>';
  } else if (/\.(txt|md|log|json|xml|html|css|js)$/i.test(n) && d) {
    var txt = '';
    try {
      var b64 = d.indexOf(',') >= 0 ? d.split(',')[1] : d;
      txt = decodeURIComponent(escape(atob(b64)));
    } catch (ex) { txt = '[无法预览此文件]'; }
    body.innerHTML = '<pre style="width:100%;height:100%;overflow-y:auto;color:#ccc;padding:16px;margin:0;font-size:13px;white-space:pre-wrap;word-break:break-all">' +
      _pEsc(txt) + '</pre>';
  } else {
    body.style.flexDirection = 'column'; body.style.color = '#aaa';
    body.innerHTML = '<div style="font-size:64px;margin-bottom:16px">📄</div><div>' +
      (d ? '此文件格式不支持预览' : '文件数据为空或已损坏') + '</div>';
  }
  ov.appendChild(body);
  document.body.appendChild(ov);
}
async function pexportFile(f, silent) {
  if (!f) return false;
  try {
    if (!silent) pnotify({ title: '⏳ 导出中...', icon: '📤' });
    var name = String(f.name || 'file').split(/[\\/]/).pop() || 'file';
    var data = typeof f.data === 'string' ? f.data : '';
    if (!data) { if (!silent) pnotify({ title: '❌ 文件为空', icon: '⚠️' }); return false; }
    var isText = /\.(txt|md|log|json|xml|html|css|js|csv)$/i.test(name);
    var content = data, mime = 'text/plain;charset=utf-8';
    if (isText) {
      var b64 = data.indexOf(',') >= 0 ? data.split(',')[1] : data;
      try { content = decodeURIComponent(escape(atob(b64))); }
      catch (ee) { try { content = atob(b64); } catch (ee2) { content = data; } }
    } else {
      var mm = data.match(/^data:([^;,]+)/);
      mime = mm ? mm[1] : 'application/octet-stream';
    }
    if (typeof saveFileToDevice === 'function') {
      saveFileToDevice(name, content, mime);
      if (!silent) pnotify({ title: '📁 已导出', text: name, icon: '📁' });
      return true;
    }
    if (!silent) pnotify({ title: '❌ 导出不可用', icon: '⚠️' });
    return false;
  } catch (e) {
    if (!silent) pnotify({ title: '❌ 导出失败', text: e.message, icon: '⚠️' });
    return false;
  }
}

function prPhotos(){try{var on=(typeof pvuePilotCfg==='function')?pvuePilotCfg().photos:true;if(on&&window.PVuePages&&window.PVuePages.mount('photos'))return window.__pvueHostPromise||Promise.resolve();}catch(e){}return prPhotosLegacy();}
function prFiles(){try{var on=(typeof pvuePilotCfg==='function')?pvuePilotCfg().files:true;if(on&&window.PVuePages&&window.PVuePages.mount('files'))return window.__pvueHostPromise||Promise.resolve();}catch(e){}return prFilesLegacy();}
