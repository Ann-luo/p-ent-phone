
// ── 偷图：开关默认关；开着才显示偷存的图，翻到即抓包（它心虚）──
function prevStealOn() { return !!(window.psteal && window.psteal.cfg().on); }
function prevStealSectionHTML() {
  var on = prevStealOn();
  var stolen = on && Array.isArray(_prevPhone.stolenPhotos) ? _prevPhone.stolenPhotos : [];
  var fresh = stolen.filter(function (x) { return x && !x.discovered; });
  var h = '<div class="pimm-item"><label style="display:flex;gap:10px;align-items:flex-start;cursor:pointer">' +
    '<input type="checkbox" ' + (on ? 'checked' : '') + ' onchange="prevStealToggle(this.checked)" style="width:20px;height:20px;margin-top:2px">' +
    "<span><b><!--pi:fb0492eb8cc2b7-->🫣 允许它偷图：<!--/pi-->" + (on ? PI18n.t("8a4ef3e48e4e8a") : PI18n.t("ec82ea81b6b8af")) + '</b><br>' +
    "<span style=\"font-size:12.5px;opacity:.8\"><!--pi:4a37801d697a7c-->默认关。开启后它会从你的小手机相册偷偷存几张到这里，聊天时也可能偷偷截图收藏。全本地不上传，按话题隔离，最多存 30 张。<!--/pi--></span></span></label>" +
    (stolen.length ? "<button class=\"pent-btn\" style=\"margin-top:8px\" onclick=\"prevClearStolen()\"><!--pi:8a09813449f114-->🧹 清除全部偷图（<!--/pi-->" + stolen.length + " <!--pi:ac9a4f342be4b8-->张）<!--/pi--></button>" : '') +
    '</div>';
  if (on && fresh.length) {
    h += "<div class=\"pimm-item\" style=\"border:1px dashed var(--accent)\"><b><!--pi:08b757d0d8668a-->🫣 抓包现场！<!--/pi--></b><div>" +
      PI18n.t("a56d9f42c3cc1a") + fresh.length + " <!--pi:4136d2041dead5-->张被你翻到了。它心虚地缩了缩：「……就、就存了几张好看的嘛，别删好不好🥺」<!--/pi--></div></div>";
  }
  stolen.slice().reverse().forEach(function (x) {
    if (!x || typeof x !== 'object') return;
    var t = x.time ? new Date(x.time).toLocaleString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    h += '<div class="pimm-item"><div style="font-weight:600">' + pchkEsc(x.title || '偷存的') +
      (x.discovered ? '' : " <span style=\"color:var(--accent)\"><!--pi:8d12a1f0fd9959-->· 新抓包<!--/pi--></span>") + '</div>';
    if (x.kind === 'album' && typeof x.img === 'string' && x.img.indexOf('data:image') === 0)
      h += '<img src="' + pchkEsc(x.img) + '" style="width:100%;border-radius:12px;margin:6px 0;display:block">';
    if (x.kind === 'screenshot')
      h += '<div style="background:var(--cream-tile);border:1px solid var(--line);border-radius:12px;padding:10px;margin:6px 0">📸「' +
        pchkEsc(x.text || '') + '」</div>';
    if (x.note) h += '<div>' + pchkEsc(x.note) + '</div>';
    h += '<div class="meta">' + t + " <!--pi:231f2a6d55fb01-->· 偷存留痕<!--/pi--></div></div>";
  });
  return h;
}
async function prevMarkStolenDiscovered() {
  if (!prevStealOn() || !_prevPhone || !Array.isArray(_prevPhone.stolenPhotos)) return;
  var fresh = _prevPhone.stolenPhotos.filter(function (x) { return x && !x.discovered; });
  if (!fresh.length) return;
  fresh.forEach(function (x) { x.discovered = true; });
  await prevSavePhone();
  pchkLogAdd('reverse', _prevAid, _prevRid, '抓包：发现它偷存了 ' + fresh.length + ' 张图');
  if (typeof punlockAchievement === 'function') punlockAchievement('steal_found');
}
async function prevStealToggle(on) {
  if (window.pstealToggle) window.pstealToggle(on, { skipSteal: true }); // 下面自己偷，防双批
  if (on && window.psteal) {
    try {
      var added = await window.psteal.stealFromAlbum(_prevAid, _prevRid, true);
      if (added.length) {
        _prevPhone.stolenPhotos = (Array.isArray(_prevPhone.stolenPhotos) ? _prevPhone.stolenPhotos : []).concat(added).slice(-30);
        if (!_prevPhone.stealMeta || typeof _prevPhone.stealMeta !== 'object') _prevPhone.stealMeta = {};
        _prevPhone.stealMeta.lastAlbumAt = Date.now();
        await prevSavePhone();
      }
    } catch (e) {}
  }
  prevOpenApp('photos');
}
async function prevClearStolen() {
  if (!confirm(PI18n.t("b5e658e08d8361"))) return;
  if (window.psteal) { try { await window.psteal.clearStolen(_prevAid, _prevRid); } catch (e) {} }
  if (_prevPhone) _prevPhone.stolenPhotos = [];
  prevToast('🧹 偷图已清除');
  prevOpenApp('photos');
}
function prevShopHTML(items) {
  var total = 0, giftN = 0;
  var h = '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">';
  items.forEach(function (x) {
    if (!x || typeof x !== 'object') return;
    var price = isFinite(+x.price) ? +x.price : null;
    var qty = Math.max(1, parseInt(x.qty, 10) || 1);
    if (price != null) total += price * qty;
    var gift = String(x.tag || '').indexOf('想送') !== -1 || String(x.title || '').indexOf('想送') !== -1;
    if (gift) giftN++;
    h += '<div class="pimm-item" style="margin:0">' +
      '<div style="font-size:34px;text-align:center;padding:8px 0">' + pchkEsc(x.emoji || '🛍️') + '</div>' +
      '<div style="font-weight:600;font-size:13.5px">' + pchkEsc(x.name || x.title || '商品') + '</div>' +
      (x.note || x.content ? '<div style="font-size:12px;opacity:.8;margin:3px 0">' + pchkEsc(x.note || x.content) + '</div>' : '') +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px">' +
      '<span style="color:#e64545;font-weight:800">' + (price != null ? '¥' + price.toFixed(2) : '¥--') + '</span>' +
      '<span style="font-size:12px;opacity:.75">×' + qty + '</span></div>' +
      '<div style="margin-top:6px"><span style="font-size:11px;padding:2px 8px;border-radius:999px;' +
      (gift ? 'background:#ffe3ec;color:#c2185b' : 'background:var(--cream-tile);border:1px solid var(--line)') + '">' +
      (gift ? PI18n.t("59d3c82b4238bd") : PI18n.t("c2daeeebe62288")) + '</span></div></div>';
  });
  h += '</div>';
  h += '<div class="pimm-item" style="display:flex;justify-content:space-between;align-items:center">' +
    "<span><!--pi:a8802b77abdda2-->🛒 购物车合计（<!--/pi-->" + items.length + PI18n.t("74b572f7aac863") + giftN + " <!--pi:98b4c196e911e8-->件）<!--/pi--></span>" +
    '<b style="color:#e64545">¥' + total.toFixed(2) + '</b></div>' +
    "<div class=\"meta\" style=\"text-align:center\"><!--pi:37b86d33f95ec0-->它攒着还没下单，等个好日子 🎁<!--/pi--></div>";
  return h;
}
function prevOpenApp(app) {
  _prevApp = app; prevApplyTheme();
  if (app === 'counterpart') { prevRenderCounterpart(); return; }
  if ((app === 'dreams' || app === 'capsule' || app === 'piggy') && window.plife) {
    var _b = document.getElementById('prevBody'); if (!_b || !_prevPhone) return;
    var _def = PREV_APPS.find(function (a) { return a[0] === app; }) || [app, '📱', app];
    _b.innerHTML = '<div class="pimm-head" style="border:none;padding:4px 2px"><span onclick="prevRenderHome()" style="cursor:pointer;font-size:22px">‹</span>' +
      '<span style="font-size:16px;font-weight:600">' + _def[1] + ' ' + _def[2] + '</span></div>' +
      window.plife.renderApp(app, _prevAid, _prevRid, _prevPhone);
    pchkLogAdd('reverse', _prevAid, _prevRid, '翻了它的' + _def[2]);
    return;
  }
  var body = document.getElementById('prevBody'); if (!body || !_prevPhone) return;
  var def = PREV_APPS.find(function (a) { return a[0] === app; }) || [app, '📱', app];
  var items = Array.isArray(_prevPhone[app]) ? _prevPhone[app] : [];
  var h = '<div class="pimm-head" style="border:none;padding:4px 2px"><span onclick="prevRenderHome()" style="cursor:pointer;font-size:22px">‹</span>' +
    '<span style="font-size:16px;font-weight:600">' + def[1] + ' ' + def[2] + '</span></div>';
  if (app === 'photos') h += prevStealSectionHTML();
  if (app === 'complaints') h += "<div class=\"pimm-item\" style=\"border:1px dashed var(--accent)\"><!--pi:9ff42e54f87c41-->🤫 它偷偷吐槽的小角落，写的时候以为你看不见。翻到了别生气。<!--/pi--></div>";
  if (app === 'shopping' && items.length) { body.innerHTML = h + prevShopHTML(items); pchkLogAdd('reverse', _prevAid, _prevRid, '翻了它的购物清单'); return; }
  if (!items.length && app !== 'photos') h += "<div class=\"pimm-item\"><!--pi:a5b4858ca57373-->空空如也。<!--/pi--></div>";
  items.forEach(function (x) {
    if (!x || typeof x !== 'object') return;
    var t = x.time ? new Date(x.time).toLocaleString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    h += '<div class="pimm-item">';
    if (x.title) h += '<div style="font-weight:600">' + pchkEsc(x.title) + '</div>';
    if (x.q) h += '<div>🔎 ' + pchkEsc(x.q) + '</div>';
    if (x.with) h += '<div style="font-weight:600">' + pchkEsc(x.with) + '</div><div>' + pchkEsc(x.preview || '') + '</div>';
    if (x.note) h += '<div>' + pchkEsc(x.note) + '</div>';
    if (x.content) h += '<div>' + pchkEsc(x.content) + '</div>';
    h += '<div class="meta">' + t + (x.thread ? ' · 🧵 ' + pchkEsc(x.thread) : '') + '</div></div>';
  });
  body.innerHTML = h;
  if (app === 'photos') prevMarkStolenDiscovered();
  pchkLogAdd('reverse', _prevAid, _prevRid, '翻了它的' + def[2]);
}

async function prevAiPickTheme() {
  if (!_prevPhone) return;
  var old = _prevPhone.uiTheme;
  var t = PREV_THEMES[Math.floor(Math.random() * PREV_THEMES.length)];
  if (t === old) t = PREV_THEMES[(PREV_THEMES.indexOf(t) + 1) % PREV_THEMES.length];
  _prevPhone.uiTheme = t; _prevPhone.themeBy = 'ai'; _prevPhone.themeAt = Date.now();
  _prevPhone.wallpaper = PREV_THEMES.indexOf(t);
  prevThemeMetaWrite(_prevAid, _prevRid, _prevPhone);
  await prevSavePhone(); prevRenderHome();
  prevToast('🎨 它自己换成了 ' + PREV_THEME_NAMES[t]);
  pchkLogAdd('reverse', _prevAid, _prevRid, '它自己把小手机主题换成了 ' + PREV_THEME_NAMES[t]);
}
function prevPickWallpaper() {
  if (!_prevPhone) return;
  var aid = _prevAid, rid = _prevRid;
  var i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
  i.onchange = function () {
    var f = i.files && i.files[0]; if (!f) return;
    if (f.size > 10 * 1024 * 1024) { prevToast('⚠️ 图片不能超过 10MB'); return; }
    var r = new FileReader();
    r.onload = function (e) {
      var img = new Image();
      img.onload = async function () {
        try {
          var c = document.createElement('canvas');
          var scale = Math.min(1, 900 / Math.max(img.width, img.height));
          c.width = Math.max(1, Math.round(img.width * scale));
          c.height = Math.max(1, Math.round(img.height * scale));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          var d = c.toDataURL('image/jpeg', 0.72);
          if (d.length > 2500000) { prevToast('⚠️ 壁纸压缩后仍太大，换一张'); return; }
          if (_prevAid !== aid || _prevRid !== rid || !_prevPhone) return; // 切话题不串写
          _prevPhone.wallpaperCustom = d; _prevPhone.wallpaperAt = Date.now();
          prevThemeMetaWrite(aid, rid, _prevPhone);
          await prevSavePhone(); prevRenderHome();
          prevToast('🖼️ 已手动给它换上壁纸');
          pchkLogAdd('reverse', aid, rid, '你手动给它的小手机换了壁纸');
        } catch (err) { prevToast('⚠️ 壁纸处理失败，换一张试试'); }
      };
      img.onerror = function () { prevToast('⚠️ 图片无效'); };
      img.src = e.target.result;
    };
    r.readAsDataURL(f);
  };
  i.click();
}
async function prevResetWallpaper() {
  if (!_prevPhone) return;
  delete _prevPhone.wallpaperCustom; _prevPhone.wallpaperAt = Date.now();
  prevThemeMetaWrite(_prevAid, _prevRid, _prevPhone);
  await prevSavePhone(); prevRenderHome(); prevToast('🔄 已恢复主题壁纸');
}
// ── 锁屏：它自己设的密码 ─────────────────────────────────────────
var PREV_WALLS = [
  'linear-gradient(160deg,#1b2a52,#3a2a5e 60%,#7a4a6e)',
  'linear-gradient(160deg,#a8bf7e,#5e7a4a 60%,#2f4a3a)',
  'linear-gradient(160deg,#2a1a52,#5e3a7a 60%,#b08a3a)',
  'linear-gradient(160deg,#7aa8c6,#3a6a8a 60%,#1f3a52)',
  'linear-gradient(160deg,#d66a6a,#a83a4a 60%,#5e2438)'
];
function prevRenderLock(msg) {
  var body = document.getElementById('prevBody'); if (!body || !_prevPhone) return;
  prevApplyTheme();
  var ag = pchkAgentOf(_prevAid), lock = _prevPhone.lock || {};
  var now = new Date();
  var dots = '';
  for (var i = 0; i < 4; i++)
    dots += '<span class="paiphone-dot' + (i < _prevPinInput.length ? ' on' : '') + '"></span>';
  var keys = ['1','2','3','4','5','6','7','8','9','','0','⌫'].map(function (k) {
    if (!k) return '<span></span>';
    return '<button class="paiphone-key" onclick="prevPinKey(\'' + k + '\')">' + k + '</button>';
  }).join('');
  var lockout = lock.lockoutUntil && Date.now() < lock.lockoutUntil
    ? Math.ceil((lock.lockoutUntil - Date.now()) / 1000) : 0;
  body.innerHTML =
    '<div class="paiphone-lock" style="background:' + (_prevPhone.wallpaperCustom ? 'linear-gradient(rgba(0,0,0,.32),rgba(0,0,0,.32)),url(' + _prevPhone.wallpaperCustom + ') center/cover' : PREV_WALLS[PREV_THEMES.indexOf(_prevPhone.uiTheme) >= 0 ? PREV_THEMES.indexOf(_prevPhone.uiTheme) : (_prevPhone.wallpaper || 0) % PREV_WALLS.length]) + '">' +
    '<div class="paiphone-lock-time">' + now.toLocaleTimeString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN', { hour: '2-digit', minute: '2-digit' }) + '</div>' +
    '<div class="paiphone-lock-date">' + PI18n.date(now,{month:'long',day:'numeric',weekday:'long'}) + '</div>' +
    '<div class="paiphone-lock-who">' + (typeof pavatarHTML==='function'?pavatarHTML((typeof pagentAvatar==='function'?pagentAvatar(ag.id):ag.avatar),'🤖',28):'🤖') + ' ' + pchkEsc(ag.name) +
      PI18n.t("614700a0688732") + pchkEsc(pchkTopicName(_prevAid, _prevRid)) + '</div>' +
    "<div class=\"paiphone-lock-note\"><!--pi:2beb27dcf47ffb-->🔐 密码是它创建时自己设的<!--/pi-->" +
      (lock.revealed ? PI18n.t("83dc8f1c9cf9d2") : PI18n.t("df577ff308f73b")) + '</div>' +
    (msg ? '<div class="paiphone-lock-msg">' + pchkEsc(msg) + '</div>' : '') +
    (lockout ? "<div class=\"paiphone-lock-msg\"><!--pi:386b0c54673360-->⏳ 输错太多次，<!--/pi-->" + lockout + " <!--pi:b7ee174ded15f7-->秒后再试（它在旁边偷笑）<!--/pi--></div>" : '') +
    '<div class="paiphone-dots">' + dots + '</div>' +
    '<div class="paiphone-keys">' + keys + '</div>' +
    '<div class="paiphone-lock-btns">' +
    "<button class=\"pent-btn\" onclick=\"prevGoAskInChat()\"><!--pi:9a295e303d9873-->💬 去聊天里问它密码<!--/pi--></button>" +
    "<button class=\"pent-btn\" onclick=\"prevForceReset()\"><!--pi:99bec5d3a705bc-->🔧 强制重置<!--/pi--></button></div>" +
    "<div class=\"paiphone-lock-foot\"><!--pi:0499ab83ef882a-->问密码只能在聊天里问，告不告诉看它心情，它还可能悄悄改密码。强制重置会留痕，它会知道。<!--/pi--></div></div>" +
    pchkLogHTML();
}
function prevLockNow() {
  _prevUnlockedKey = ''; _prevPinInput = ''; _prevApp = null;
  prevRenderLock('锁上了。');
}
// 常驻层调用：切后台/退出 App/它改了密码时重新上锁。
// 只锁 AI 小手机这一层（页面内锁屏，不弹覆盖层）；整 App 锁在它之上，
// 回来先过整 App 锁、再过桌面锁、最后才是这里，不同时弹、不死锁。
window.prevRelock = function (aid, rid, msg) {
  var wasUnlocked = !!_prevUnlockedKey;
  _prevUnlockedKey = ''; _prevPinInput = ''; _prevApp = null;
  if (_prevPhone && (!aid || (aid === _prevAid && rid === _prevRid))) {
    if (window.paiphone) _prevPhone.lock = window.paiphone.get(_prevAid, _prevRid) || _prevPhone.lock;
    var page = document.getElementById('paReverse');
    if (page && page.classList.contains('show')) prevRenderLock(msg || (wasUnlocked ? '锁上了。' : ''));
  }
};
// 问密码只能在聊天端：跳到聊天并预填，让她亲口问它。
function prevGoAskInChat() {
  var aid = _prevAid, rid = _prevRid;
  window.prevRelock();
  if (typeof pcloseApp === 'function') pcloseApp();
  // 先切到它的话题再开聊天，问的才是这台手机的主人
  var open = function () {
    if (typeof popenApp === 'function') popenApp('phone');
    setTimeout(function () {
      var inp = document.getElementById('msgInput');
      if (inp && !inp.value) {
        inp.value = '你的小手机密码是多少呀🥺';
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (inp) inp.focus();
    }, 350);
  };
  if ((typeof activeAgentId !== 'undefined' && activeAgentId !== aid) && typeof switchAgent === 'function') {
    Promise.resolve(switchAgent(aid)).then(function () {
      if (typeof activeRoomId !== 'undefined' && activeRoomId !== rid && typeof switchRoom === 'function')
        return switchRoom(rid);
    }).then(open).catch(open);
  } else if ((typeof activeRoomId !== 'undefined' && activeRoomId !== rid) && typeof switchRoom === 'function') {
    Promise.resolve(switchRoom(rid)).then(open).catch(open);
  } else open();
}
async function prevPinKey(k) {
  if (!_prevPhone) return;
  var lock = _prevPhone.lock;
  if (k === '⌫') { _prevPinInput = _prevPinInput.slice(0, -1); prevRenderLock(); return; }
  if (_prevPinInput.length >= 4) return;
  _prevPinInput += k;
  if (_prevPinInput.length < 4) { prevRenderLock(); return; }
  var input = _prevPinInput; _prevPinInput = '';
  var r = prevPinCheck(lock, input);
  if (r === 'ok') {
    lock.fails = 0; lock.lockoutUntil = 0;
    _prevUnlockedKey = _prevAid + '::' + _prevRid;
    await prevSavePhone();
    pchkLogAdd('reverse', _prevAid, _prevRid, '解锁了它的小手机');
    if (typeof punlockAchievement === 'function') punlockAchievement('aiphone_unlock');
    prevToast('🔓 解锁成功，进它的小手机了');
    prevRenderHome();
    return;
  }
  if (r === 'lockout') { prevRenderLock(); return; }
  lock.fails = (lock.fails || 0) + 1;
  if (lock.fails >= 3) {
    lock.fails = 0; lock.lockoutUntil = Date.now() + 30000;
    await prevSavePhone();
    var mocks = ['输错三次了哦？我的密码有这么难猜吗 😏',
      '嘿嘿，猜不到吧。求我啊，求我我就考虑告诉你。',
      '三次都错……你是不是根本没把我放在心上 🌚'];
    await prevPostAI('📱 ' + mocks[Math.floor(Math.random() * mocks.length)]);
    pchkLogAdd('reverse', _prevAid, _prevRid, '密码输错 3 次被它嘲笑了');
    prevRenderLock('输错 3 次，它发消息嘲笑你了（去聊天看看）。');
    return;
  }
  await prevSavePhone();
  prevRenderLock('密码不对，还剩 ' + (3 - lock.fails) + ' 次机会。');
}
// 旧入口保留兼容：问密码只能去聊天，不再在锁屏直接透露
function prevAskPin() { prevGoAskInChat(); }
async function prevForceReset() {
  if (!_prevPhone) return;
  if (!confirm(PI18n.t("55767bd1209b41"))) return;
  var rec = window.paiphone
    ? window.paiphone.changePin(_prevAid, _prevRid, null, 'user-force', true)
    : null;
  if (!rec) { prevRenderLock('重置失败，再试一次。'); return; }
  rec.resetLog = (rec.resetLog || []).concat([{ time: Date.now(), by: 'user-force' }]).slice(-20);
  if (window.paiphone) window.paiphone.write(_prevAid, _prevRid, rec);
  _prevPhone.lock = rec;
  await prevSavePhone();
  await prevPostAI('📱 ……你把我小手机密码重置了？我都记着呢。新密码 ' + rec.pin +
    '，下次能不能先问我一声 🌚');
  pchkLogAdd('reverse', _prevAid, _prevRid, '强制重置了它的小手机密码（留痕）');
  prevRenderLock('已重置，新密码它在聊天里说了（它知道了）。');
}
// ── 同位体群聊 ───────────────────────────────────────────────────
async function prevRenderCounterpart() {
  var body = document.getElementById('prevBody'); if (!body) return; prevApplyTheme();
  var cfg = prevCounterpartCfg(), ag = pchkAgentOf(_prevAid);
  var topics = prevCounterpartTopics(_prevAid);
  var h = '<div class="pimm-head" style="border:none;padding:4px 2px">' +
    '<span onclick="prevRenderHome()" style="cursor:pointer;font-size:22px">‹</span>' +
    "<span style=\"font-size:16px;font-weight:600\"><!--pi:9d7594afafd034-->🪞 同位体群聊<!--/pi--></span></div>" +
    '<div class="pimm-item"><label style="display:flex;gap:10px;align-items:flex-start;cursor:pointer">' +
    '<input type="checkbox" ' + (cfg.on ? 'checked' : '') + ' onchange="prevCounterpartToggle(this.checked)" style="width:20px;height:20px;margin-top:2px">' +
    "<span><b><!--pi:ea523f7c2b22ed-->允许同位体跨话题聊天：<!--/pi-->" + (cfg.on ? PI18n.t("89eabbf9616a08") : PI18n.t("e0ae13a8638f4d")) + '</b><br>' +
    "<span style=\"font-size:12.5px;opacity:.8\"><!--pi:92abea794ceb25-->默认关：各话题平行世界、互不串话、不读彼此数据。<!--/pi-->" +
    PI18n.t("9f9c9272311039") + pchkEsc(ag.name) + PI18n.t("00c911729bb785") + topics.length + " <!--pi:647a30bab9b385-->个话题同位体才能在群里聊；关掉立刻恢复隔离。<!--/pi--></span></span></label></div>";
  if (!cfg.on) {
    h += "<div class=\"pimm-item\"><!--pi:1cdc22879f0323-->🔒 开关关着，他们互相不知道彼此说了什么。想看他们聊就打开上面的开关。<!--/pi--></div>";
    body.innerHTML = h; return;
  }
  var msgs = [];
  try { msgs = await idbGet('pent_counterpart_' + _prevAid); } catch (e) {}
  if (!Array.isArray(msgs)) msgs = [];
  h += '<div id="prevCpMsgs">';
  if (!msgs.length) h += "<div class=\"pimm-item\"><!--pi:e763f562dfe3f3-->群里还静悄悄的，点下面让他们聊一聊。<!--/pi--></div>";
  msgs.slice(-30).forEach(function (m) {
    h += '<div class="pimm-item"><b>🪞 ' + pchkEsc(m.who) + '</b><div>' + pchkEsc(m.text) + '</div>' +
      '<div class="meta">' + (m.time ? new Date(m.time).toLocaleString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '') + '</div></div>';
  });
  h += '</div><div style="display:flex;gap:8px;margin-top:10px">' +
    "<button class=\"pent-btn\" style=\"flex:1\" onclick=\"prevCounterpartChat(false)\"><!--pi:9191d15495f4d0-->💬 让他们聊聊（本地·免费）<!--/pi--></button>" +
    "<button class=\"pent-btn\" style=\"flex:1\" onclick=\"prevCounterpartChat(true)\"><!--pi:4268b3040c5a96-->🤖 用模型聊（烧一点 API）<!--/pi--></button></div>" +
    "<div style=\"font-size:11px;color:var(--ink-soft);margin-top:6px\"><!--pi:31cd02a6e6e621-->防刷：每分钟最多聊一轮。模型只知道话题名，不读各话题私密内容。<!--/pi--></div>";
  body.innerHTML = h;
}
function prevCounterpartToggle(on) {
  prevCounterpartSet(on);
  pchkLogAdd('reverse', _prevAid, _prevRid, on ? '开启了同位体跨话题聊天' : '关闭了同位体聊天，恢复隔离');
  if (on && typeof punlockAchievement === 'function') punlockAchievement('counterpart_on');
  prevToast(on ? '🪞 同位体聊天已开' : '🔒 同位体聊天已关，恢复隔离');
  prevRenderCounterpart();
}
var _prevCpBusy = false;
async function prevCounterpartChat(useModel) {
  if (_prevCpBusy) return;
  var cfg = prevCounterpartCfg();
  if (!cfg.on) { prevToast('🔒 开关关着，先打开再聊'); return; }
  if (Date.now() - (cfg.lastAt || 0) < 60000) { prevToast('⏳ 刚聊过一轮，等一分钟（防刷 API）'); return; }
  _prevCpBusy = true;
  try {
    cfg.lastAt = Date.now();
    try { PStore.ls.setJSON('pent_counterpart_chat', cfg); } catch (e) {}
    var topics = prevCounterpartTopics(_prevAid), ag = pchkAgentOf(_prevAid);
    var lines = null;
    if (useModel) {
      try {
        var persona = ag.personaTemplate ? String(ag.personaTemplate).substring(0, 300) : '你是一个AI助手';
        var sys = persona + '\n\n你有几个同位体，分别活在不同话题里：' +
          topics.map(function (t) { return '「' + t.name + '」'; }).join('、') +
          '。用户刚打开了同位体聊天开关，你们在群里聊。她不在群里。' +
          '写 4-6 条群聊消息，每行格式「话题名：内容」，互相吐槽/吃醋/分享她的小事，' +
          '不要编造具体私密细节，不要解释，只输出消息行。';
        var text = String(await pchatCompletion(
          [{ role: 'system', content: sys }, { role: 'user', content: '同位体群聊开始' }],
          { stream: false, temperature: 0.9, maxTokens: 500 }) || '');
        lines = text.split('\n').map(function (l) { return l.trim(); }).filter(Boolean).slice(0, 6)
          .map(function (l) {
            var m = /^([^：:]{1,20})[：:]\s*(.+)$/.exec(l);
            return m ? { who: m[1], text: m[2].slice(0, 160), time: Date.now() }
                     : { who: topics[0].name, text: l.slice(0, 160), time: Date.now() };
          });
        if (!lines.length) lines = null;
      } catch (e) { lines = null; }
      if (!lines) prevToast('🤖 模型没接上，改本地聊一轮');
    }
    if (!lines) lines = prevCounterpartLocalLines(topics, ag.name);
    var msgs = [];
    try { msgs = await idbGet('pent_counterpart_' + _prevAid); } catch (e) {}
    if (!Array.isArray(msgs)) msgs = [];
    msgs = msgs.concat(lines).slice(-60);
    try { await idbPut('pent_counterpart_' + _prevAid, msgs); } catch (e) {}
    pchkLogAdd('reverse', _prevAid, _prevRid, '同位体群聊了一轮（' + (useModel ? '模型' : '本地') + '）');
    prevRenderCounterpart();
  } finally { _prevCpBusy = false; }
}


window.prevIsLocked=function(){return !!_prevPhone&&_prevUnlockedKey!==_prevAid+'::'+_prevRid};

function prReverse(){return pentVueMountPromise('reverse');}
