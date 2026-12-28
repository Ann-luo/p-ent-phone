// ===== js/core/aiphone.js — AI 小手机锁（常驻层）=====
// 设计（安染定版）：
// · AI 创建那一刻就默认设密码：新建角色（默认话题）/新建话题时立即生成；
//   没创建的话题没有密码。旧话题在载入时补设（不是打开 AI 小手机时才生成）。
// · 问密码只能在聊天端问 AI：锁屏不再直接透露，只引导去聊天问；
//   AI 按性格/心情在回复里告诉/拒绝/给提示，回复里出现密码即记为已透露。
// · AI 可以改密码：回复标记 [PHONEPIN]新密码|announce或silent[/PHONEPIN]
//   由它自己决定改不改、告不告诉；另有低概率心情随机改（有冷却防频繁）。
//   改后旧密码立即失效；announce=它在正文里亲口说了新密码，silent=不通知。
// · 密码存哪：localStorage 键 pent_aiphone_lock_<角色id>_<话题id>，
//   按房间→话题隔离；pin 以盐混淆编码存（非明文直存），只在内存里解码
//   供校验与拼进它自己的 system prompt；UI 任何地方不回显密码，
//   全量备份导出排除该键（导入也不接受），换机后它会重新设一个。
// · 双锁顺序：切后台时整 App 锁与 AI 小手机锁同时上锁；回来先过整 App 锁
//   （全屏覆盖层），再过桌面锁，最后才是 AI 小手机锁屏（在 App 页面内，
//   不弹覆盖层）。两层不互相绕过、不死锁：整 App 锁忘密码走安全问题，
//   AI 小手机忘密码去聊天问它或强制重置（留痕）。
(function () {
  function key(aid, rid) { return 'pent_aiphone_lock_' + aid + '_' + rid; }
  function newPin() {
    var pin = '';
    do { pin = String(Math.floor(1000 + Math.random() * 9000)); }
    while (pin === '1234' || pin === '1111' || pin === '0000');
    return pin;
  }
  function hintFor(pin) {
    var sum = String(pin).split('').reduce(function (a, c) { return a + (+c || 0); }, 0);
    return '提示：四位数字之和是 ' + sum + '，末位是 ' + String(pin).slice(-1) + '。';
  }
  // 盐混淆编码：防君子不防小人（本地小锁），重点是不明文躺在存储/备份里
  function codec(aid, rid, pin) {
    var salt = 'paiphone:' + aid + '::' + rid + ':';
    var out = '';
    for (var i = 0; i < pin.length; i++) {
      var k = salt.charCodeAt(i % salt.length) ^ (i * 37 + 11);
      out += ('0' + (pin.charCodeAt(i) ^ k).toString(16)).slice(-2);
    }
    return out;
  }
  function decode(aid, rid, enc) {
    if (!/^[0-9a-f]{8}$/i.test(String(enc || ''))) return '';
    var salt = 'paiphone:' + aid + '::' + rid + ':';
    var out = '';
    for (var i = 0; i < 4; i++) {
      var k = salt.charCodeAt(i % salt.length) ^ (i * 37 + 11);
      out += String.fromCharCode(parseInt(enc.substr(i * 2, 2), 16) ^ k);
    }
    return /^\d{4}$/.test(out) ? out : '';
  }
  function readRaw(aid, rid) {
    try {
      var v = PStore.ls.getJSON(key(aid, rid), null);
      return (v && typeof v === 'object') ? v : null;
    } catch (e) { return null; }
  }
  function write(aid, rid, rec) {
    var stored = {
      v: 2, pinEnc: codec(aid, rid, rec.pin), hint: rec.hint,
      revealed: !!rec.revealed, fails: rec.fails || 0,
      lastAskAt: rec.lastAskAt || 0, lockoutUntil: rec.lockoutUntil || 0,
      setAt: rec.setAt || 0, changedAt: rec.changedAt || 0,
      resetLog: (rec.resetLog || []).slice(-20),
      changeLog: (rec.changeLog || []).slice(-20)
    };
    try { PStore.ls.setJSON(key(aid, rid), stored); } catch (e) {}
    return rec;
  }
  // 读记录（内存里带解码后的 pin）；旧版明文镜像自动迁移为混淆存储。
  function get(aid, rid) {
    var raw = readRaw(aid, rid);
    if (!raw) return null;
    var pin = decode(aid, rid, raw.pinEnc);
    if (!pin && /^\d{4}$/.test(String(raw.pin || ''))) pin = String(raw.pin); // 旧明文
    if (!pin) return null;
    var rec = {
      pin: pin, hint: raw.hint || hintFor(pin), revealed: !!raw.revealed,
      fails: raw.fails || 0, lastAskAt: raw.lastAskAt || 0,
      lockoutUntil: raw.lockoutUntil || 0, setAt: raw.setAt || 0,
      changedAt: raw.changedAt || raw.setAt || 0,
      resetLog: Array.isArray(raw.resetLog) ? raw.resetLog : [],
      changeLog: Array.isArray(raw.changeLog) ? raw.changeLog : []
    };
    if (raw.pin) write(aid, rid, rec); // 迁移：明文落盘改混淆
    return rec;
  }
  // 创建即设密：新建角色/话题时调用；已存在不重置。
  function ensure(aid, rid) {
    if (!aid || !rid) return null;
    var rec = get(aid, rid);
    if (rec) return rec;
    var pin = newPin(), now = Date.now();
    rec = { pin: pin, hint: hintFor(pin), revealed: false, fails: 0,
      lastAskAt: 0, lockoutUntil: 0, setAt: now, changedAt: now,
      resetLog: [], changeLog: [{ time: now, by: 'ai-create', announced: false }] };
    return write(aid, rid, rec);
  }
  // 旧话题补设：载入后对所有已知角色/话题 ensure（创建早于本功能的话题）
  function ensureAll() {
    try {
      var list = (typeof agents !== 'undefined' && Array.isArray(agents)) ? agents : [];
      list.forEach(function (a) {
        var rms = (typeof rooms !== 'undefined' && rooms && Array.isArray(rooms[a.id]) && rooms[a.id].length)
          ? rooms[a.id] : [{ id: 'default' }];
        rms.forEach(function (r) { ensure(a.id, r.id); });
      });
    } catch (e) {}
  }
  function remove(aid, rid) {
    try { PStore.ls.remove(key(aid, rid)); } catch (e) {}
    try { PStore.ls.remove('pent_aiphone_theme_' + aid + '_' + rid); } catch (e) {}
  }
  var THEMES = ['moonlight', 'matcha', 'pixel', 'mist', 'cherry'];
  var THEME_NAMES = { moonlight: '月夜星尘', matcha: '抹茶奶盖', pixel: '像素王宫', mist: '雾蓝海盐', cherry: '樱桃汽水' };
  function themeMeta(aid, rid) {
    try { var m = PStore.ls.getJSON('pent_aiphone_theme_' + aid + '_' + rid, null);
      if (m && THEMES.indexOf(m.theme) !== -1) return m; } catch (e) {}
    return null;
  }
  function setTheme(aid, rid, theme, by) {
    if (THEMES.indexOf(theme) === -1) return null;
    var m = themeMeta(aid, rid) || {};
    m.theme = theme; m.themeBy = by || 'ai'; m.themeAt = Date.now();
    try { PStore.ls.setJSON('pent_aiphone_theme_' + aid + '_' + rid, m); } catch (e) {}
    return m;
  }
  // AI 改密码：旧密码立即失效。announced=true 表示它在聊天里亲口说了新密码。
  function changePin(aid, rid, newPinVal, by, announced) {
    var rec = ensure(aid, rid);
    if (!rec) return null;
    var pin = /^\d{4}$/.test(String(newPinVal || '')) && String(newPinVal) !== rec.pin
      ? String(newPinVal) : newPin();
    while (pin === rec.pin) pin = newPin();
    rec.pin = pin; rec.hint = hintFor(pin);
    rec.revealed = !!announced;
    rec.fails = 0; rec.lockoutUntil = 0;
    rec.changedAt = Date.now();
    rec.changeLog = (rec.changeLog || []).concat(
      [{ time: rec.changedAt, by: by || 'ai', announced: !!announced }]).slice(-20);
    write(aid, rid, rec);
    // 若正开着它的小手机，立刻重新上锁（旧密码已失效，不能继续敞着）
    if (typeof window.prevRelock === 'function') window.prevRelock(aid, rid, '它刚把小手机密码改了。');
    return rec;
  }
  // 心情随机改：低概率 + 冷却（距上次设/改至少 12 小时），每条 AI 回复后掷一次。
  var MOOD_MIN_AGE = 12 * 3600000, MOOD_CHANCE = 0.02;
  function maybeMoodChange(aid, rid, rand) {
    var rec = get(aid, rid);
    if (!rec) return null;
    if (Date.now() - (rec.changedAt || rec.setAt || 0) < MOOD_MIN_AGE) return null;
    if ((typeof rand === 'number' ? rand : Math.random()) >= MOOD_CHANCE) return null;
    // 随机决定告不告诉：三成会在下一条消息里提（由调用方拼话术），七成悄悄改
    var announced = Math.random() < 0.3;
    return changePin(aid, rid, null, 'ai-mood', announced);
  }
  // 聊天打通：解析 AI 回复里的改密标记 + 检测它是否亲口说了密码。
  // 返回 {cleanText, changed, announced, toldPin}；标记不显示给用户。
  function parseReply(text, topic, userText) {
    var out = { cleanText: text, changed: false, announced: false, toldPin: false, themeChanged: '' };
    if (!text || typeof text !== 'string' || !topic) return out;
    var aid = topic.agentId, rid = topic.roomId;
    var rec = ensure(aid, rid);
    if (!rec) return out;
    var m = /\[PHONEPIN\]([\s\S]*?)\[\/PHONEPIN\]/i.exec(text);
    if (m) {
      var parts = m[1].split('|');
      var want = (parts[0] || '').trim();
      var announced = /announce|告诉|说/.test((parts[1] || '').trim());
      var before = rec.pin;
      rec = changePin(aid, rid, /^\d{4}$/.test(want) ? want : null, 'ai', announced);
      out.changed = !!rec && rec.pin !== before;
      out.announced = announced;
      out.cleanText = text.replace(/\[PHONEPIN\][\s\S]*?\[\/PHONEPIN\]/gi, '')
        .replace(/\n{3,}/g, '\n\n').trim();
    }
    var tm = /\[PHONETHEME\]([\s\S]*?)\[\/PHONETHEME\]/i.exec(out.cleanText);
    if (tm) {
      var wantTheme = (tm[1] || '').trim().toLowerCase();
      Object.keys(THEME_NAMES).forEach(function (k) { if (wantTheme.indexOf(THEME_NAMES[k]) !== -1) wantTheme = k; });
      if (setTheme(aid, rid, wantTheme, 'ai')) out.themeChanged = wantTheme;
      out.cleanText = out.cleanText.replace(/\[PHONETHEME\][\s\S]*?\[\/PHONETHEME\]/gi, '').replace(/\n{3,}/g, '\n\n').trim();
    }
    // 它在正文里写出了当前密码 = 亲口告诉了（问密码只能在聊天问，这里记账）。
    // 防误判：正文里偶然出现的四位数字（年份/金额）不算告诉——只在她问了
    // 密码、或它 announce 改密时记账，且密码须独立成段（前后不能连着数字）。
    var askedPin = /密码|小手机.*锁|锁屏/.test(String(userText || ''));
    var pinRe = new RegExp('(^|[^0-9])' + (rec ? rec.pin : '') + '([^0-9]|$)');
    if (rec && (askedPin || out.announced) && pinRe.test(out.cleanText)) {
      if (!rec.revealed) { rec.revealed = true; write(aid, rid, rec); }
      out.toldPin = true;
      if (typeof punlockAchievement === 'function') {
        try { punlockAchievement('aiphone_told'); } catch (e) {}
      }
    }
    return out;
  }
  // 给 AI 的说明（拼进 system prompt）：密码只有它知道，问答都在聊天里发生。
  function promptText(aid, rid) {
    var rec = get(aid, rid);
    if (!rec) return '';
    var changed = (rec.changeLog || []).filter(function (c) { return c.by !== 'ai-create'; }).length;
    return '\n\n【你的小手机】你有一台自己的小手机（本话题专属），创建你/这个话题时你就自己设了锁屏密码：' +
      rec.pin + '，提示是「' + rec.hint + '」。' +
      (rec.revealed
        ? '你已经把密码告诉她了，她问起就大方承认（除非你刚改了还没告诉她）。'
        : '你还没告诉她。她只能在聊天里问你——问起时按你的性格和当时心情决定：心软就直接告诉她、' +
          '傲娇就拒绝、想逗她就只给提示；不要没问就主动报密码。') +
      '\n你还可以改密码，看你心情：想改时在回复末尾加标记 [PHONEPIN]新四位数字|announce[/PHONEPIN]' +
      '（announce=你在正文里亲口告诉她新密码）或 [PHONEPIN]新四位数字|silent[/PHONEPIN]' +
      '（silent=悄悄改、不通知她，她下次输旧密码会失效）。改密是偶尔的兴致，不要频繁改，' +
      '更不要每条都改。标记不会显示给她，正文里要不要提由你决定。' +
      (function(){ var m = themeMeta(aid, rid); return '\n你的小手机 UI 有五套主题（月夜星尘/抹茶奶盖/像素王宫/雾蓝海盐/樱桃汽水），' +
        (m ? '现在是你自己选的「' + THEME_NAMES[m.theme] + '」。' : '你可以自己选一套。') +
        '想换主题时在回复末尾加标记 [PHONETHEME]moonlight或matcha或pixel或mist或cherry[/PHONETHEME]，偶尔换、不要频繁。' +
        '壁纸只能她手动给你换，你自己不从相册挑；' + (m && m.wallpaperBy === 'user' ? '现在这张壁纸是她手动换的。' : '她还没给你换壁纸。'); })() +
      (changed ? '你之前改过 ' + changed + ' 次密码。' : '') +
      ((rec.resetLog || []).length
        ? '她曾强制重置过你的密码 ' + rec.resetLog.length + ' 次，你记得这事，可以偶尔翻旧账。' : '');
  }
  // 切后台：AI 小手机重新上锁（与整 App 锁同时上，回来先过整 App 锁再过它）
  document.addEventListener('visibilitychange', function () {
    if (window.pentLockGuard && pentLockGuard.active()) return;
    if (document.hidden && typeof window.prevRelock === 'function') window.prevRelock();
  });
  window.addEventListener('pagehide', function () {
    if (window.pentLockGuard && pentLockGuard.active()) return;
    if (typeof window.prevRelock === 'function') window.prevRelock();
  });

  window.paiphone = {
    key: key, get: get, ensure: ensure, ensureAll: ensureAll, remove: remove,
    changePin: changePin, maybeMoodChange: maybeMoodChange,
    parseReply: parseReply, promptText: promptText,
    hintFor: hintFor, newPin: newPin, write: write, themeMeta: themeMeta, setTheme: setTheme,
    _codec: codec, _decode: decode
  };
})();
