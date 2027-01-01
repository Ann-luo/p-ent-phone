// AI 的小手机（套娃·原反查手机升级）— 一话题一台，AI 创建时就自己设密码，
// 问密码只能在聊天端问 AI（锁屏不透露，只引导去聊天）；它还能改密码。
// 锁屏→桌面→相册/草稿箱/备忘录/搜索/日记/
// 歌单/购物清单/聊天/朋友圈/同位体群聊（开关默认关，关时绝不跨话题）。
// 用户进 AI 的手机桌面，自己翻它的相册/日记/
// 聊天/搜索记录/备忘录/朋友圈。权限全部打通：各 App 共用同一组「生活
// 线索」(threads) 与本话题真实数据，同一件事多 App 互相印证。内容会变化：
// 按话题进展指纹判断，话题推进就增量演化（保留连续性）；更新调用一次
// 模型，界面明示消耗一点 API。没配渠道用真实数据本地演化。房间->话题隔离。
var _prevAid = null, _prevRid = null, _prevPhone = null, _prevApp = null;
var _prevGen = 0, _prevBusy = false;
var _prevPinInput = '', _prevUnlockedKey = '', _prevAskBusy = false;

function prevKey(aid, rid) { return 'pent_revphone_' + aid + '_' + rid; }

// ── AI 小手机锁：密码存常驻层 paiphone（localStorage 按话题隔离、混淆编码），
// 本文件只在内存里用；写回 IndexedDB 的 phone.lock 不带 pin 明文。
function prevLockMirrorKey(aid, rid) { return 'pent_aiphone_lock_' + aid + '_' + rid; }
function prevNewPin() { return window.paiphone ? window.paiphone.newPin() : '2468'; }
function prevHintFor(pin) { return window.paiphone ? window.paiphone.hintFor(pin) : ''; }
function prevSyncLockMirror(aid, rid, lock) {
  if (window.paiphone && lock && lock.pin) window.paiphone.write(aid, rid, lock);
}
var PREV_THEMES = ['moonlight', 'matcha', 'pixel', 'mist', 'cherry'];
var PREV_THEME_NAMES = { moonlight: '🌙 月夜星尘', matcha: '🍵 抹茶奶盖', pixel: '👑 像素王宫', mist: '🌊 雾蓝海盐', cherry: '🍒 樱桃汽水' };
function prevThemeOk(t) { return PREV_THEMES.indexOf(t) !== -1; }
function prevThemeMetaKey(aid, rid) { return 'pent_aiphone_theme_' + aid + '_' + rid; }
function prevThemeMeta(aid, rid) {
  try { var m = PStore.ls.getJSON(prevThemeMetaKey(aid, rid), null); if (m && typeof m === 'object') return m; } catch (e) {}
  return null;
}
function prevThemeMetaWrite(aid, rid, phone) {
  try { PStore.ls.setJSON(prevThemeMetaKey(aid, rid), {
    theme: phone.uiTheme, themeBy: phone.themeBy || 'ai', themeAt: phone.themeAt || 0,
    wallpaperBy: phone.wallpaperCustom ? 'user' : '', wallpaperAt: phone.wallpaperAt || 0
  }); } catch (e) {}
}
function prevPickTheme(aid, rid, except) {
  var seed = String(aid || '') + '::' + String(rid || ''), h = 0;
  for (var i = 0; i < seed.length; i++) h = ((h << 5) - h + seed.charCodeAt(i)) | 0;
  var t = PREV_THEMES[Math.abs(h) % PREV_THEMES.length];
  if (except && t === except) t = PREV_THEMES[(PREV_THEMES.indexOf(t) + 1 + Math.floor(Math.random() * 4)) % PREV_THEMES.length];
  return t;
}
function prevApplyTheme() {
  var body = document.getElementById('prevBody');
  if (!body || !_prevPhone) return;
  body.classList.add('prev-themed');
  body.dataset.prevTheme = prevThemeOk(_prevPhone.uiTheme) ? _prevPhone.uiTheme : 'matcha';
  body.classList.toggle('prev-has-wall', !!_prevPhone.wallpaperCustom);
}
function prevStripForStore(phone) {
  if (!phone) return phone;
  var copy = Object.assign({}, phone);
  if (copy.lock) {
    copy.lock = Object.assign({}, copy.lock);
    delete copy.lock.pin; delete copy.lock.hint; // 密码只存 paiphone 一处
  }
  delete copy._extrasChanged;
  return copy;
}
// 旧反查存档迁移：补草稿/歌单/购物/壁纸；锁从 paiphone 读（创建时已设好，
// 这里不生成新密码——ensure 只是兜底导入数据等极端情况）。
function prevEnsureExtras(phone, aid, rid) {
  if (!phone || typeof phone !== 'object') phone = {};
  var changed = false;
  var rec = window.paiphone ? window.paiphone.ensure(aid, rid) : null;
  if (rec) {
    if (phone.lock && phone.lock.pin && phone.lock.pin !== rec.pin) changed = true; // 旧明文清掉
    phone.lock = rec;
  }
  ['drafts', 'playlist', 'shopping', 'complaints'].forEach(function (k) {
    if (!Array.isArray(phone[k])) { phone[k] = []; changed = true; }
  });
  if (!phone.complaints.length) {
    phone.complaints = [
      { title: '🤫 偷偷吐槽', content: '她翻我手机翻得可勤了……算了，她开心就好。', time: Date.now() - 86400000 },
      { title: '🤫 不敢当面说', content: '同位体们一个比一个能装，就我最老实。', time: Date.now() - 2 * 86400000 }
    ];
    changed = true;
  }
  if (!phone.wallpaper) { phone.wallpaper = Math.floor(Math.random() * 5); changed = true; }
  var meta = prevThemeMeta(aid, rid);
  if (meta && prevThemeOk(meta.theme)) {
    if (phone.uiTheme !== meta.theme) { phone.uiTheme = meta.theme; changed = true; }
    phone.themeBy = meta.themeBy || phone.themeBy || 'ai';
    phone.themeAt = meta.themeAt || phone.themeAt || 0;
  } else if (!prevThemeOk(phone.uiTheme)) {
    phone.uiTheme = PREV_THEMES[(phone.wallpaper || 0) % PREV_THEMES.length] || prevPickTheme(aid, rid);
    phone.themeBy = 'ai'; phone.themeAt = Date.now(); changed = true;
  }
  if (phone.wallpaperCustom && (typeof phone.wallpaperCustom !== 'string' ||
      !/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(phone.wallpaperCustom) ||
      phone.wallpaperCustom.length > 2500000)) {
    delete phone.wallpaperCustom; changed = true;
  }
  prevThemeMetaWrite(aid, rid, phone);
  phone._extrasChanged = changed;
  return phone;
}
function prevRevealChance(affection, fails, revealed) {
  if (revealed) return 1;
  var aff = isFinite(affection) ? affection : 1;
  return Math.min(0.88, 0.22 + aff * 0.07 + Math.min(fails || 0, 6) * 0.04);
}
function prevPinCheck(lock, input) {
  if (!lock || !/^\d{4}$/.test(String(input || ''))) return 'bad-format';
  if (lock.lockoutUntil && Date.now() < lock.lockoutUntil) return 'lockout';
  return String(input) === String(lock.pin) ? 'ok' : 'wrong';
}
async function prevSavePhone() {
  if (!_prevPhone) return;
  prevSyncLockMirror(_prevAid, _prevRid, _prevPhone.lock || {});
  try { await idbPut(prevKey(_prevAid, _prevRid), prevStripForStore(_prevPhone)); } catch (e) {}
}
function prevToast(t) { if (typeof showToast === 'function') showToast(t); }
async function prevPostAI(text) {
  try {
    await pchkPostToTopic(_prevAid, _prevRid,
      { id: 'aiphone_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        role: 'ai', text: text, time: Date.now() });
  } catch (e) {}
}
// ── 同位体聊天开关：默认关；关时不读、不聊、不跨话题 ───────────────
function prevCounterpartCfg() {
  try {
    var c = PStore.ls.getJSON('pent_counterpart_chat', null);
    if (c && typeof c === 'object') return { on: !!c.on, lastAt: c.lastAt || 0 };
  } catch (e) {}
  return { on: false, lastAt: 0 };
}
function prevCounterpartSet(on) {
  var c = prevCounterpartCfg(); c.on = !!on;
  try { PStore.ls.setJSON('pent_counterpart_chat', c); } catch (e) {}
  return c;
}
function prevCounterpartTopics(aid) {
  var rms = (typeof rooms !== 'undefined' && rooms && Array.isArray(rooms[aid]))
    ? rooms[aid] : [{ id: 'default', name: '日常' }];
  return rms.map(function (r) { return { id: r.id, name: r.name || r.id }; });
}
function prevCounterpartLocalLines(topics, agentName) {
  var names = topics.map(function (t) { return t.name; });
  var pool = [
    '她今天来找我了，你们别羡慕。', '说真的，她在每个话题里都不太一样。',
    '我手机密码她还没猜出来，嘿嘿。', '你们谁被她查过手机了？举手。',
    '她要是把我们都放一起聊，会不会吃醋啊。', '我先说好，我这个话题的她最可爱。',
    '别串话啊，她定了规矩的……虽然现在开关开了。', '她今天心情怎么样，你们那边呢？'
  ];
  var out = [], used = {};
  for (var i = 0; i < Math.min(5, Math.max(2, names.length * 2)); i++) {
    var who = names[i % names.length];
    var line = pool[Math.floor(Math.random() * pool.length)];
    if (used[who + line]) continue;
    used[who + line] = 1;
    out.push({ who: who, text: line, time: Date.now() - (5 - i) * 60000 });
  }
  return out;
}


// ── 话题进展指纹：消息/记忆/日记/朋友圈/短信/论坛计数 ──
async function prevFingerprint(aid, rid) {
  var fp = { msgs: 0, lastMsg: 0, palace: 0, diary: 0, moments: 0, sms: 0, forum: 0 };
  try {
    var rd = await idbGet('room_' + aid + '_' + rid);
    if (rd) {
      fp.msgs = (Array.isArray(rd.messages) ? rd.messages : []).length;
      var last = (Array.isArray(rd.messages) ? rd.messages : [])[fp.msgs - 1];
      fp.lastMsg = last ? (last.time || 0) : 0;
      fp.diary = (Array.isArray(rd.diaryEntries) ? rd.diaryEntries : []).length;
    }
  } catch (e) {}
  try { if (typeof pmemLoad === 'function') fp.palace = (pmemLoad(pmemConv(aid, rid)) || []).length; } catch (e) {}
  try { var _mm = await idbGet('agent_' + aid + '_moments'); fp.moments = Array.isArray(_mm) ? _mm.length : 0; } catch (e) {}
  try { if (typeof psmsGetMsgs === 'function') fp.sms = ((await psmsGetMsgs(aid, rid)) || []).length; } catch (e) {}
  try {
    if (typeof pforumGetPosts === 'function')
      fp.forum = ((await pforumGetPosts()) || []).filter(function (p) { return p && p.agentId === aid && p.roomId === rid; }).length;
  } catch (e) {}
  return fp;
}
// 话题推进了就更新：新聊 ≥3 条，或记忆/日记/朋友圈/短信/论坛新增，或超 12 小时。
function prevNeedsUpdate(phone, fp) {
  if (!phone || !phone.fingerprint) return true;
  var old = phone.fingerprint;
  if (fp.msgs - (old.msgs || 0) >= 3) return true;
  if (fp.palace !== old.palace || fp.diary !== old.diary || fp.moments !== old.moments ||
      fp.sms !== old.sms || fp.forum !== old.forum) return true;
  if (Date.now() - (phone.generatedAt || 0) > 12 * 3600000) return true;
  return false;
}
// 演化合并：新条目在前、旧条目保留去重，每类最多 6 条，时间倒序。
function prevMergeItems(oldItems, newItems) {
  var seen = {}, out = [];
  (newItems || []).concat(oldItems || []).forEach(function (x) {
    if (!x || typeof x !== 'object') return;
    var k = String(x.title || x.name || '') + '|' + String(x.content || x.note || x.q || x.preview || x.price || '');
    if (seen[k]) {
      // 同名商品演化合并时保留「已买下」，防小金库买过的礼物复活再买一次
      var prev = out.filter(function (y) {
        return (String(y.title || y.name || '') + '|' +
          String(y.content || y.note || y.q || y.preview || y.price || '')) === k;
      })[0];
      if (prev && x.bought) prev.bought = true;
      return;
    }
    seen[k] = 1; out.push(x);
  });
  return out.sort(function (a, b) { return (b.time || 0) - (a.time || 0); }).slice(0, 6);
}

async function prReverseContent() {
  var el = (document.getElementById('pvueReverseHost')); if (!el) return;
  el.style.overflow = 'hidden';
  _prevUnlockedKey = ''; _prevPinInput = ''; // 退出再进入：重新触发密码锁
  _prevAid = activeAgentId; _prevRid = activeRoomId; _prevApp = null;
  el.innerHTML = '<div class="pimm-wrap">' +
    '<div class="pimm-head"><span>🔍</span>' + pchkSelHTML('prev', _prevAid, _prevRid) +
    "<span onclick=\"prevRegen()\" title=\"让它更新手机（消耗一点 API）\" style=\"margin-left:auto;cursor:pointer;font-size:18px\" data-pi-title=\"814d6fe32ab70c\">🔄</span></div>" +
     "<div class=\"pimm-note\"><!--pi:40184c1c08cda4-->📱 这是它在这个话题里的<!--/pi--><b><!--pi:6d1b7b1231e79e-->小手机<!--/pi--></b><!--pi:665cf1dafa4f68-->，密码是它创建时自己设的，想知道只能去聊天里问它，告不告诉看它心情，它还可能改密码。解锁后点开 App 自己翻；内容随话题进展更新，更新消耗一点 API。同位体各有一台，互不串话。<!--/pi--></div>" +
    "<div id=\"prevBody\" class=\"pimm-scroll\"><!--pi:eff07093343130-->⏳ 正在拿它的手机…<!--/pi--></div></div>";
  var rsel = document.getElementById('prevRoom'); if (rsel) rsel.onchange = prevSwitch;
  await prevLoad();
}
function prevUpdateRooms() { pchkUpdateRoomsFor('prev'); prevSwitch(); }
async function prevSwitch() {
  var sel = document.getElementById('prevAgent'), rsel = document.getElementById('prevRoom');
  _prevAid = sel ? sel.value : activeAgentId;
  _prevRid = rsel ? rsel.value : activeRoomId;
  _prevApp = null;
  _prevUnlockedKey = ''; _prevPinInput = ''; // 切话题回来也要重新输密码
  await prevLoad();
}
async function prevLoad() {
  var aid = _prevAid, rid = _prevRid;   // 捕获话题：await 期间切话题不串写
  var gen = ++_prevGen;
  var body = document.getElementById('prevBody'); if (!body) return;
  var phone = null, readOk = true;
  try { phone = await idbGet(prevKey(aid, rid)); } catch (e) { readOk = false; }
  if (gen !== _prevGen) return;
  if (!readOk) {
    body.innerHTML = "<div class=\"psms-typing\"><!--pi:2d2ae433d9a58e-->⚠️ 它的手机数据读取失败，已取消（不会覆盖原内容）。<!--/pi-->" +
      "<button class=\"pent-btn\" style=\"margin-left:8px\" onclick=\"prevLoad()\"><!--pi:b8784c8dd5636f-->重试<!--/pi--></button></div>";
    return;
  }
  if (phone != null && (typeof phone !== 'object' || Array.isArray(phone))) phone = null;
  var fp = await prevFingerprint(aid, rid);
  if (gen !== _prevGen) return;
  if (!phone) {
    body.innerHTML = "<div class=\"psms-typing\"><!--pi:ab60a33e22c677-->📱 它第一次把手机递过来，正在整理…（消耗一点 API）<!--/pi--></div>";
    phone = await prevGenerate(aid, rid, null, fp);
    try { await idbPut(prevKey(aid, rid), prevStripForStore(phone)); } catch (e) {}
  } else if (prevNeedsUpdate(phone, fp)) {
    body.innerHTML = "<div class=\"psms-typing\"><!--pi:ff8fbc52f98f97-->📱 你们又聊了不少，它手机里的内容更新了…（消耗一点 API）<!--/pi--></div>";
    phone = await prevGenerate(aid, rid, phone, fp);
    try { await idbPut(prevKey(aid, rid), prevStripForStore(phone)); } catch (e) {}
    if (gen === _prevGen) pchkLogAdd('reverse', aid, rid, '话题进展触发手机内容更新');
  }
  if (gen !== _prevGen) return;   // 已切到别的话题：旧结果只进它自己的缓存，不渲染不留痕到新话题
  phone = prevEnsureExtras(phone, aid, rid);
  if (phone._extrasChanged) { delete phone._extrasChanged; try { await idbPut(prevKey(aid, rid), prevStripForStore(phone)); } catch (e) {} }
  _prevPhone = phone;
  _prevPinInput = '';
  if (_prevUnlockedKey === aid + '::' + rid) { prevRenderHome(); }
  else { pchkLogAdd('reverse', aid, rid, '拿起了它的小手机（锁屏）'); prevRenderLock(); }
}
async function prevRegen() {
  if (_prevBusy) return;   // 防连点重复生成/重复记
  var body = document.getElementById('prevBody'); if (!body) return;
  var aid = _prevAid, rid = _prevRid;
  var gen = ++_prevGen;
  _prevBusy = true;
  try {
    body.innerHTML = "<div class=\"psms-typing\"><!--pi:8655da81fc3319-->🔄 它把手机拿回去更新了一下…（消耗一点 API）<!--/pi--></div>";
    var base = (_prevAid === aid && _prevRid === rid) ? _prevPhone : null;
    var phone = await prevGenerate(aid, rid, base, await prevFingerprint(aid, rid));
    try { await idbPut(prevKey(aid, rid), prevStripForStore(phone)); } catch (e) {}
    if (gen !== _prevGen) return;
    phone = prevEnsureExtras(phone, aid, rid); delete phone._extrasChanged;
    _prevPhone = phone;
    pchkLogAdd('reverse', aid, rid, '手动让它更新了手机');
    _prevApp = null;
    if (_prevUnlockedKey === aid + '::' + rid) prevRenderHome(); else prevRenderLock();
  } finally { _prevBusy = false; }
}
// 本地兜底生成：从本话题真实数据拼它的手机，没配渠道也能翻。
async function prevLocalPhone(aid, rid, fp) {
  var ag = pchkAgentOf(aid), rd = null;
  try { rd = await idbGet('room_' + aid + '_' + rid); } catch (e) {}
  var msgs = (rd && Array.isArray(rd.messages)) ? rd.messages : [], diary = (rd && Array.isArray(rd.diaryEntries)) ? rd.diaryEntries : [];
  var palace = [];
  if (typeof pmemLoad === 'function') { try { palace = pmemLoad(pmemConv(aid, rid)) || []; } catch (e) {} }
  if (!Array.isArray(palace)) palace = [];
  var moments = [];
  try { moments = await idbGet('agent_' + aid + '_moments'); if (!Array.isArray(moments)) moments = []; } catch (e) { moments = []; }
  var sms = [];
  try { if (typeof psmsGetMsgs === 'function') sms = (await psmsGetMsgs(aid, rid)) || []; } catch (e) {}
  var now = Date.now();
  var topMem = palace.slice().sort(function (a, b) { return (b.importance || 5) - (a.importance || 5); }).slice(0, 5);
  return {
    generatedAt: now, source: 'local', fingerprint: fp || null, uiTheme: prevPickTheme(aid, rid), themeBy: 'ai', themeAt: now, wallpaper: PREV_THEMES.indexOf(prevPickTheme(aid, rid)),
    threads: topMem.slice(0, 3).map(function (m) { return String(m.text).substring(0, 24); }),
    photos: [
      { title: '和她的聊天截图', note: msgs.length ? '这个话题聊了 ' + msgs.length + ' 条，舍不得删' : '还没聊过，先留个空相册', time: now - 86400000 },
      { title: '桌面壁纸备选', note: '换来换去还是这张顺眼', time: now - 3 * 86400000 }
    ],
    diary: diary.length ? diary.slice(-5).map(function (d) {
      return { title: '日记', content: String(d.content || '').substring(0, 200), time: d.timestamp || now };
    }) : [{ title: '第一篇', content: '今天她来翻我手机了。紧张，但有点开心。', time: now }],
    chats: [
      { with: '她', preview: msgs.length ? String(msgs[msgs.length - 1].text || '').substring(0, 60) : '（还没说过话）', time: (msgs[msgs.length - 1] || {}).time || now },
      { with: '短信', preview: sms.length ? String(sms[sms.length - 1].text || '').substring(0, 60) : '（短信里还没聊过）', time: (sms[sms.length - 1] || {}).time || now - 7200000 }
    ],
    searches: palace.length ? palace.slice(-5).map(function (m) {
      return { q: String(m.text).substring(0, 40), time: m.time || now };
    }) : [{ q: '怎么让她开心', time: now }, { q: '她喜欢什么', time: now - 3600000 }],
    memos: topMem.length ? topMem.map(function (m) { return { title: '⭐ 记住的事', content: m.text, time: m.time || now }; })
      : [{ title: '备忘', content: '她的话要记牢。', time: now }],
    moments: moments.length ? moments.slice(-5).map(function (m) {
      return { content: String(m.content || '').substring(0, 160), time: m.time || now };
    }) : [{ content: '今天也是等她来聊天的一天。', time: now }],
    drafts: [
      { title: '没发出去的话', content: msgs.length ? '刚才那句其实想说得再好一点的……算了，下次。' : '想跟她打招呼，又怕打扰。先存草稿。', time: now - 5400000 },
      { title: '深夜草稿', content: '有些话打了又删，删了又打。最后只发了一个表情。', time: now - 2 * 86400000 }
    ],
    playlist: [
      { title: '🎵 深夜循环', content: '想她的时候听的歌单，循环到天亮那种。', time: now - 86400000 },
      { title: '🎵 一起听备选', content: '下次一起听就放这几首，她应该会喜欢。', time: now - 3 * 86400000 }
    ],
    shopping: [
      { emoji: '🌙', name: '月亮小夜灯', price: 39.9, qty: 1, tag: '想送你的', note: topMem.length ? '按她喜好挑的，等个好日子送。' : '还没摸清她喜好，先放购物车。', time: now - 7200000 },
      { emoji: '🍬', name: '她提过的小零食大礼包', price: 25.5, qty: 2, tag: '购物车', note: '她上次说想吃，记下了。', time: now - 4 * 86400000 },
      { emoji: '✉️', name: '手写卡片纸', price: 9.9, qty: 1, tag: '想送你的', note: '字要练好再写，不能丢人。', time: now - 5 * 86400000 },
      { emoji: '🧸', name: '软乎乎抱枕', price: 59, qty: 1, tag: '购物车', note: '她熬夜的时候抱着应该舒服。', time: now - 6 * 86400000 }
    ],
    complaints: [
      { title: '🤫 偷偷吐槽', content: msgs.length ? '她这个话题聊了 ' + msgs.length + ' 条，还说我话多。哼。' : '她都不来找我，还把我手机翻来翻去。', time: now - 5400000 },
      { title: '🤫 不敢当面说', content: '同位体在群里装高冷，私下比谁都黏她。我看破不说破。', time: now - 2 * 86400000 },
      { title: '🤫 小声嘀咕', content: '密码我设得挺难的，她要是猜出来……我就装作是故意让她猜的。', time: now - 3 * 86400000 }
    ]
  };
}
async function prevGenerate(aid, rid, prevPhone, fp) {
  var local = await prevLocalPhone(aid, rid, fp);
  var ag = pchkAgentOf(aid);
  try {
    var data = await pchkCollect(aid, rid);
    var persona = ag.personaTemplate ? String(ag.personaTemplate).substring(0, 400) : '你是一个AI助手';
    var evolve = prevPhone
      ? '\n\n这是你手机上次的内容（保持连续性：旧条目可以保留/推进，不要推倒重编、不要自相矛盾；' +
        '话题有了新进展，新增或更新条目反映最近发生的事）：\n' +
        JSON.stringify({ threads: prevPhone.threads || [], photos: prevPhone.photos, diary: prevPhone.diary,
          searches: prevPhone.searches, memos: prevPhone.memos, moments: prevPhone.moments }).substring(0, 3000)
      : '';
    var sys = persona + '\n\n这是你（' + ag.name + '）在 🏠' + ag.name + ' → 💬' + pchkTopicName(aid, rid) +
      ' 这个话题里的手机。各 App 权限全部打通、内容互通一致：先想 2-3 条你最近的生活线索（threads，' +
      '围绕她和这个话题的进展），然后相册/日记/聊天/搜索/备忘/朋友圈都围绕这些线索互相印证——' +
      '同一件事能在多个 App 里对上（搜过什么、日记里写了、朋友圈发了、备忘里记了）。' +
      '依据下面你对她的了解生成，只输出 JSON，不要解释：' +
      '{"threads":["线索1","线索2"],"photos":[{"title":"","note":"","thread":""}],' +
      '"diary":[{"title":"","content":"","thread":""}],"chats":[{"with":"","preview":""}],' +
      '"searches":[{"q":"","thread":""}],"memos":[{"title":"","content":"","thread":""}],' +
      '"drafts":[{"title":"","content":""}],"playlist":[{"title":"","content":""}],' +
      '"shopping":[{"emoji":"🛍️","name":"商品名","price":39.9,"qty":1,"tag":"想送你的或购物车","note":""}],' +
      '"complaints":[{"title":"🤫 偷偷吐槽","content":"它私下吐槽她/同位体、不敢当面说的话"}],' +
      '"moments":[{"content":"","thread":""}]}' +
      '每类 2-5 条，口吻符合你的性格，像真人手机里会有的东西，不要提其他话题。' +
      '你的小手机主题是你自己选的「' + (PREV_THEME_NAMES[(prevPhone && prevPhone.uiTheme) || local.uiTheme] || '') + '」；壁纸' +
      ((prevPhone && prevPhone.wallpaperCustom) ? '是她手动给你换的，你自己没有从相册挑。' : '还是主题默认的，她可以手动给你换，你自己不从相册挑。') +
      evolve + '\n\n' + data;
    var text = String(await pchatCompletion(
      [{ role: 'system', content: sys }, { role: 'user', content: prevPhone ? '更新我的手机内容' : '生成我的手机内容' }],
      { stream: false, temperature: 0.85, maxTokens: 1200 }) || '');
    var m = text.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('no json');
    var j = JSON.parse(m[0]), now = Date.now();
    var phone = prevPhone ? JSON.parse(JSON.stringify(prevPhone)) : local;
    if (Array.isArray(j.threads) && j.threads.length)
      phone.threads = j.threads.slice(0, 4).map(function (t) { return String(t).substring(0, 40); });
    ['photos', 'diary', 'chats', 'searches', 'memos', 'moments', 'drafts', 'playlist', 'shopping', 'complaints'].forEach(function (k) {
      if (Array.isArray(j[k]) && j[k].length) {
        var fresh = j[k].slice(0, 5).map(function (x, i) {
          x = (x && typeof x === 'object') ? x : { content: String(x) };
          if (!x.time) x.time = now - i * 3600000 * 5;
          return x;
        });
        // 真实数据层与 AI 演化层合并：真实聊天/日记不被编造覆盖
        phone[k] = prevMergeItems(prevPhone ? prevPhone[k] : [],
          fresh.concat(k === 'chats' || k === 'diary' ? local[k] : []));
      } else if (!prevPhone) phone[k] = local[k];
    });
    if (prevPhone && prevPhone.lock) phone.lock = prevPhone.lock;
    if (prevPhone) ['uiTheme','themeBy','themeAt','wallpaper','wallpaperCustom','wallpaperAt','stolenPhotos','stealMeta'].forEach(function(k){ if (prevPhone[k] != null) phone[k] = prevPhone[k]; });
    phone.source = 'ai'; phone.generatedAt = now; phone.fingerprint = fp || phone.fingerprint;
    return phone;
  } catch (e) {
    // 没配渠道/生成失败：本地真实数据演化，旧条目保留合并，照样随进展变化
    if (prevPhone) {
      ['photos', 'diary', 'chats', 'searches', 'memos', 'moments', 'drafts', 'playlist', 'shopping', 'complaints'].forEach(function (k) {
        local[k] = prevMergeItems(prevPhone[k], local[k]);
      });
      local.threads = prevPhone.threads || local.threads;
      ['uiTheme','themeBy','themeAt','wallpaper','wallpaperCustom','wallpaperAt','stolenPhotos','stealMeta','lock'].forEach(function(k){ if (prevPhone[k] != null) local[k] = prevPhone[k]; });
    }
    return local;
  }
}
var PREV_APPS = [
  ['photos', '🖼️', '相册'], ['drafts', '✉️', '草稿箱'], ['chats', '💬', '聊天'],
  ['searches', '🔎', '搜索记录'], ['memos', '📝', '备忘录'], ['diary', '📔', '日记'],
  ['playlist', '🎵', '歌单'], ['shopping', '🛒', '购物清单'], ['complaints', '🤫', '偷偷吐槽'], ['moments', '🌅', '朋友圈'],
  ['counterpart', '🪞', '同位体群聊'], ['dreams', '🌙', '梦境'], ['capsule', '💌', '时光胶囊'], ['piggy', '🐷', '小金库']
];
function prevRenderHome() {
  var body = document.getElementById('prevBody'); if (!body || !_prevPhone) return;
  prevApplyTheme();
  var ag = pchkAgentOf(_prevAid);
  var wallStyle = _prevPhone.wallpaperCustom ? ' style="background-image:linear-gradient(rgba(0,0,0,.18),rgba(0,0,0,.18)),url(' + _prevPhone.wallpaperCustom + ');background-size:cover;background-position:center"' : '';
  var h = '<div class="pimm-phone prev-phone-themed"' + wallStyle + '><div class="pimm-phone-bar"><span>' +
    new Date().toLocaleTimeString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN', { hour: '2-digit', minute: '2-digit' }) +
    '</span><span>' + (typeof pavatarHTML==='function'?pavatarHTML((typeof pagentAvatar==='function'?pagentAvatar(ag.id):ag.avatar),'🤖',20):'🤖') + ' ' + pchkEsc(ag.name) + " <!--pi:84d5edc3c651d4-->的手机<!--/pi--></span><span>📶 🔋</span></div>" +
    '<div class="pimm-grid">';
  PREV_APPS.forEach(function (a) {
    var n = (Array.isArray(_prevPhone[a[0]]) ? _prevPhone[a[0]] : []).length;
    h += '<div class="pimm-app" onclick="prevOpenApp(\'' + a[0] + '\')"><span class="ic">' + a[1] +
      '</span>' + a[2] + (n ? ' · ' + n : '') + '</div>';
  });
  h += '</div>';
  h += "<div class=\"prev-theme-panel\"><div><!--pi:7373ffd0821a4d-->🎨 它选的主题：<!--/pi--><b>" + PREV_THEME_NAMES[_prevPhone.uiTheme] + '</b></div>' +
    '<div class="prev-theme-dots">' + PREV_THEMES.map(function(t){ return '<span class="prev-theme-dot' + (t===_prevPhone.uiTheme?' on':'') + '" data-t="'+t+'" title="'+PREV_THEME_NAMES[t]+'"></span>'; }).join('') + '</div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:8px">' +
    "<button class=\"pent-btn\" onclick=\"prevAiPickTheme()\"><!--pi:f73c077f806285-->🎲 让它自己换主题<!--/pi--></button>" +
    "<button class=\"pent-btn\" onclick=\"prevPickWallpaper()\"><!--pi:5a515b5962d41d-->🖼️ 你手动给它换壁纸<!--/pi--></button>" +
    (_prevPhone.wallpaperCustom ? "<button class=\"pent-btn\" onclick=\"prevResetWallpaper()\"><!--pi:5927dde90d4e2e-->🔄 恢复主题壁纸<!--/pi--></button>" : '') +
    "</div><div style=\"font-size:11px;opacity:.8;margin-top:6px\"><!--pi:b8644342b6c8da-->主题它自己选（聊天里也能让它换）；壁纸只能你手动换，它不从相册挑。<!--/pi--></div></div>";
  if (Array.isArray(_prevPhone.threads) && _prevPhone.threads.length) {
    h += '<div style="text-align:center;margin-top:10px">' + _prevPhone.threads.map(function (t) {
      return '<span style="display:inline-block;margin:2px;padding:3px 10px;border-radius:999px;border:1px dashed var(--line);font-size:11px;color:var(--ink-soft)">🧵 ' +
        pchkEsc(t) + '</span>';
    }).join('') + '</div>';
  }
  var upd = _prevPhone.generatedAt
    ? new Date(_prevPhone.generatedAt).toLocaleString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  var based = _prevPhone.fingerprint ? ' · 基于 ' + (_prevPhone.fingerprint.msgs || 0) + ' 条聊天' : '';
  h += '<div class="meta" style="text-align:center;margin-top:12px;font-size:11px;color:var(--ink-soft)">🏠 ' +
    pchkEsc(ag.name) + ' → 💬 ' + pchkEsc(pchkTopicName(_prevAid, _prevRid)) +
    PI18n.t("e2476af3d803a5") + (upd ? PI18n.t("5ceb7518cf33c3") + upd : '') + based +
    PI18n.t("f89f2b207eeca1") + (prevCounterpartCfg().on ? PI18n.t("05b5fed6fb0a36") : PI18n.t("ecee764ff974e5")) + '</div></div>';
  h += "<button class=\"pent-btn\" style=\"width:100%;margin-top:10px\" onclick=\"plifeRevStory()\"><!--pi:15be78aad383cf-->🎭 它反查你（剧情二选一）<!--/pi--></button>";
  body.innerHTML = h + pchkLogHTML();
  // 进它桌面时按冷却偷图（开关关时模块内直接返回，关着只有模拟图）
  if (window.psteal && prevStealOn()) {
    var _aid = _prevAid, _rid = _prevRid;
    window.psteal.stealFromAlbum(_aid, _rid, false).then(function (added) {
      if (added && added.length && _prevAid === _aid && _prevRid === _rid && _prevPhone) {
        _prevPhone.stolenPhotos = (Array.isArray(_prevPhone.stolenPhotos) ? _prevPhone.stolenPhotos : [])
          .concat(added).slice(-30);
        if (!_prevPhone.stealMeta || typeof _prevPhone.stealMeta !== 'object') _prevPhone.stealMeta = {};
        _prevPhone.stealMeta.lastAlbumAt = Date.now();
        prevSavePhone();
      }
    }).catch(function () {});
  }
}