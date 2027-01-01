// Dock customization — replaces hardcoded PDOCK with localStorage-backed config
var _pdock = null;

function pdockInit() {
  if (_pdock) return;
  try {
    var saved = JSON.parse(PStore.ls.getRaw('pent_dock') || 'null');
    if (saved && Array.isArray(saved) && saved.length >= 1 && saved.length <= 8) {
      _pdock = saved;
    }
  } catch(e) {}
  if (!_pdock) _pdock = ['phone','paMessages','paPhotos','paSettings'];
  // Sync legacy PDOCK global
  PDOCK = _pdock;
}

function pdockGet() {
  if (!_pdock) pdockInit();
  return _pdock;
}

function pdockSet(apps) {
  _pdock = apps;
  PDOCK = apps;
  try { PStore.ls.setRaw('pent_dock', JSON.stringify(apps)); } catch(e) {}
}

function pdockReplace(oldId, newId) {
  var d = pdockGet().slice();
  var idx = d.indexOf(oldId);
  if (idx >= 0) { d[idx] = newId; pdockSet(d); return true; }
  return false;
}

function pdockReset() {
  pdockSet(['phone','paMessages','paPhotos','paSettings']);
}

function pdockSwapMenu(dockId) {
  window._pfJustMenu = true;
  setTimeout(function() { window._pfJustMenu = false; }, 600);
  var ov = document.createElement('div');
  ov.className = 'pcherry-picker';
  ov.style.cssText = 'position:fixed;inset:0;z-index:9999999;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center';
  ov.onclick = function(e) { if (e.target === ov) ov.remove(); };
  var s = document.createElement('div');
  s.className = 'pcherry-picker-sheet';
  s.style.cssText = 'background:#fffaf2;color:#63302e;border-radius:24px 24px 0 0;padding:8px 16px max(20px,env(safe-area-inset-bottom));width:100%;max-width:430px;max-height:74vh;overflow-y:auto;box-sizing:border-box';
  s.innerHTML = '<div style="width:36px;height:4px;border-radius:2px;background:rgba(99,48,46,.25);margin:8px auto 14px"></div>' +
    "<div style=\"font-size:17px;font-weight:800;text-align:center\"><!--pi:765817db1daff5-->替换 Dock 图标<!--/pi--></div>" +
    "<div style=\"color:#a06a64;font-size:12px;text-align:center;margin:6px 0 12px\"><!--pi:0dda7498845239-->任意 App / 文件夹都能进 Dock；已卸载的选它会先装回，数据不丢<!--/pi--></div>" +
    "<input data-dock-search placeholder=\"搜索 App / 文件夹…\" style=\"width:100%;box-sizing:border-box;padding:11px 14px;border:1px solid rgba(214,90,80,.25);border-radius:14px;background:#fff3e6;color:#63302e;font:inherit;margin-bottom:8px\" data-pi-placeholder=\"0c9203c8a77f68\">";
  var prot = ['phone','paStore','paSettings'];
  var removed = [];
  try { removed = JSON.parse(PStore.ls.getRaw('pent_removed') || '[]'); } catch(e) {}
  var currentDock = pdockGet();
  var items = [];
  try {
    (JSON.parse(PStore.ls.getRaw('pent_folders') || '[]') || []).forEach(function(f) {
      if (currentDock.indexOf(f.id) < 0 || f.id === dockId)
        items.push({ id: f.id, label: f.name, sub: '文件夹', icon: '📁' });
    });
  } catch(e) {}
  PAPPS.forEach(function(a) {
    if (currentDock.indexOf(a.id) >= 0 && a.id !== dockId) return;
    items.push({ id: a.id, label: a.label, icon: a.icon,
      sub: removed.indexOf(a.id) >= 0 ? '已卸载 · 选它先装回' : (prot.indexOf(a.id) >= 0 ? '系统' : 'App') });
  });
  items.forEach(function(it) {
    var row = document.createElement('button');
    row.type = 'button';
    row.setAttribute('data-dock-id', it.id);
    row.style.cssText = 'display:flex;align-items:center;width:100%;box-sizing:border-box;padding:11px 12px;gap:12px;color:#63302e;font:inherit;font-size:15px;cursor:pointer;border:0;border-radius:14px;background:transparent;text-align:left';
    row.innerHTML = '<span class="papp-ico" style="flex:none;width:34px;height:34px;display:grid;place-items:center">' + it.icon + '</span>' +
      '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span>' +
      '<span style="font-size:11px;color:#a06a64;flex:none">' + it.sub + '</span>';
    row.children[1].textContent = it.label;
    row.title = it.label;
    row.onclick = function() {
      if (removed.indexOf(it.id) >= 0 && typeof preinstallApp === 'function') preinstallApp(it.id);
      pdockReplace(dockId, it.id);
      prenderDT();
      pnotify({ title: PI18n.t("484c26c06bc961"), text: it.label, icon: '📱' });
      ov.remove();
    };
    s.appendChild(row);
  });
  s.addEventListener('input', function(e) {
    if (!e.target.matches('[data-dock-search]')) return;
    var kw = e.target.value.trim().toLowerCase();
    s.querySelectorAll('[data-dock-id]').forEach(function(b) {
      b.style.display = !kw || b.textContent.toLowerCase().indexOf(kw) >= 0 ? '' : 'none';
    });
  });
  var cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.textContent = PI18n.t("2cd0f3be8738a8");
  cancel.style.cssText = 'width:100%;text-align:center;padding:14px;color:#a06a64;font:inherit;cursor:pointer;border:0;border-radius:14px;margin-top:6px;background:rgba(214,90,80,.08)';
  cancel.onclick = function() { ov.remove(); };
  s.appendChild(cancel);
  ov.appendChild(s);
  document.body.appendChild(ov);
}

var _pDockTimer = null;
function pdockLongPress(e, dockId) {
  e.stopPropagation();
  clearTimeout(_pDockTimer);
  _pDockTimer = setTimeout(function() { pdockSwapMenu(dockId); }, 500);
}
function pdockLongCancel() {
  clearTimeout(_pDockTimer);
}
document.addEventListener('touchend', pdockLongCancel, { passive: true });
document.addEventListener('touchmove', pdockLongCancel, { passive: true });
document.addEventListener('mouseup', pdockLongCancel);
