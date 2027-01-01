// ===== js/core/play-batch2.js — 玩法第二批 =====
// 1 AI 写歌/画头像（自填生图 API 可选，没配降级本地歌词/代码头像）
// 2 节日限定剧情 + 生日惊喜（本地模板，日期触发）
// 3 AI 语音/视频通话模拟（假界面，TTS 可选默认关）
// 4 角色日记偷看被抓包后续剧情
// 数据 pent_play2_<角色>_<话题> 话题隔离、进全量备份（pent_ 前缀）；生图配置 pent_imgapi_cfg。
(function () {
  function esc(t) { return String(t == null ? '' : t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
  function lsGet(k, d) { try { var v = PStore.ls.getJSON(k, null); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { PStore.ls.setJSON(k, v); } catch (e) {} }
  function cur() { return { aid: (typeof activeAgentId !== 'undefined' && activeAgentId) || 'bres', rid: (typeof activeRoomId !== 'undefined' && activeRoomId) || 'default' }; }
  function toast(t) { if (typeof showToast === 'function') showToast(t); }
  function unlock(id) { if (typeof punlockAchievement === 'function') punlockAchievement(id); }
  function memAdd(aid, rid, text, tags) { try { if (typeof pmemAdd === 'function' && typeof pmemConv === 'function') pmemAdd(pmemConv(aid, rid), { text: text, tier: 'optional', category: 'event', importance: 6, source: 'play', confidence: 0.95, tags: tags || [] }); } catch (e) {} }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function ptailL(arr, n) { return (typeof ptail === 'function') ? ptail(arr, n) : (n > 0 ? (arr || []).slice(-n) : []); }
  function agentName() { return (typeof getAgentName === 'function') ? getAgentName() : 'AI'; }
  function userName() { return (typeof userProfile !== 'undefined' && userProfile && userProfile.name) || '我'; }
  function hasModel() {
    try { if (typeof pgetActive === 'function') { var p = pgetActive(); return !!(p && p.baseUrl && p.apiKey); } } catch (e) {}
    return typeof apiKey !== 'undefined' && !!apiKey;
  }
  async function modelText(sys, user, maxTokens) {
    if (typeof pchatCompletion !== 'function') throw new Error('no model');
    var r = await pchatCompletion([{ role: 'system', content: sys }, { role: 'user', content: user }],
      { stream: false, temperature: 0.9, maxTokens: maxTokens || 600 });
    return String((r && (r.text || r.content)) || r || '').trim();
  }
  function hashSeed(s) { var h = 2166136261; s = String(s || ''); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var x = seed || 1; return function () { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 10000) / 10000; }; }

  // ── 存储（话题隔离 + 上限）──────────────────────────────────────
  function storeKey(aid, rid) { return 'pent_play2_' + aid + '_' + rid; }
  function blank() {
    return { songs: [], avatars: [], calls: [], peekLog: [], peekCount: 0, peekCaught: 0,
      userBirthday: '', agentBirthday: '', claimed: {}, festivalSeen: {}, automemLog: [] };
  }
  function cleanList(a, cap, mapFn) { return (Array.isArray(a) ? a : []).filter(function (x) { return x && typeof x === 'object'; }).map(mapFn).slice(-cap); }
  function load(aid, rid) {
    var d = lsGet(storeKey(aid, rid), null);
    if (!d || typeof d !== 'object' || Array.isArray(d)) d = blank();
    var b = blank();
    d.songs = cleanList(d.songs, 50, function (x) { return { title: String(x.title || '无题').slice(0, 60), theme: String(x.theme || '').slice(0, 200), lyrics: String(x.lyrics || '').slice(0, 4000), by: x.by === 'model' ? 'model' : 'local', time: +x.time || 0 }; });
    d.avatars = cleanList(d.avatars, 30, function (x) { return { style: String(x.style || '').slice(0, 30), src: sanitizeImgSrc(x.src), by: ['api','import'].indexOf(x.by) >= 0 ? x.by : 'code', target: ['ai','self','user'].indexOf(x.target) >= 0 ? x.target : 'ai', prompt: String(x.prompt || '').slice(0, 300), time: +x.time || 0 }; }).filter(function (x) { return x.src; });
    d.calls = cleanList(d.calls, 50, function (x) { return { kind: x.kind === 'video' ? 'video' : 'voice', dur: Math.max(0, Math.floor(+x.dur) || 0), who: x.who === 'ai' ? 'ai' : 'me', result: ['connected','missed','rejected','cancelled'].indexOf(x.result) >= 0 ? x.result : 'connected', summary: String(x.summary || '').slice(0, 500), time: +x.time || 0 }; });
    d.peekLog = cleanList(d.peekLog, 30, function (x) { return { text: String(x.text || '').slice(0, 300), time: +x.time || 0 }; });
    d.automemLog = cleanList(d.automemLog, 50, function (x) { return { h: String(x.h || '').slice(0, 40), time: +x.time || 0 }; });
    d.peekCount = Math.max(0, Math.floor(+d.peekCount) || 0);
    d.peekCaught = Math.max(0, Math.floor(+d.peekCaught) || 0);
    d.userBirthday = normMD(d.userBirthday); d.agentBirthday = normMD(d.agentBirthday);
    if (!d.claimed || typeof d.claimed !== 'object' || Array.isArray(d.claimed)) d.claimed = b.claimed;
    if (!d.festivalSeen || typeof d.festivalSeen !== 'object' || Array.isArray(d.festivalSeen)) d.festivalSeen = b.festivalSeen;
    return d;
  }
  function save(aid, rid, d) {
    d.songs = d.songs.slice(-50); d.avatars = d.avatars.slice(-30);
    d.calls = d.calls.slice(-50); d.peekLog = d.peekLog.slice(-30); d.automemLog = (d.automemLog || []).slice(-50);
    lsSet(storeKey(aid, rid), d); return d;
  }
  function normMD(v) {
    var m = String(v || '').trim().match(/^(\d{1,2})[-/](\d{1,2})$/);
    if (!m) return '';
    var mo = +m[1], da = +m[2];
    if (mo < 1 || mo > 12 || da < 1 || da > 31) return '';
    if ([4, 6, 9, 11].indexOf(mo) >= 0 && da > 30) return '';
    if (mo === 2 && da > 29) return '';
    return String(mo).padStart(2, '0') + '-' + String(da).padStart(2, '0');
  }
  // 只放行 https 图片或 data:image，防 javascript:/http 注入与超大 base64 撑爆备份
  function sanitizeImgSrc(src) {
    src = String(src || '').trim();
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(src)) return src.length <= 900000 ? src : '';
    if (/^data:image\/svg\+xml;utf8,/.test(src) && src.length <= 60000) {
      try { if (!/script|on\w+\s*=|javascript:/i.test(decodeURIComponent(src.slice(20)))) return src; } catch (e) {}
      return '';
    }
    if (/^https:\/\/[^\s"'<>]+$/.test(src) && src.length <= 2000) return src;
    return '';
  }

  // ── 1a. 写歌（本地歌词模板 / 模型可选）──────────────────────────
  var SONG_OPEN = ['月亮把窗台擦亮', '晚风绕过你的衣角', '星星排队说晚安', '雨停在我们说话的地方', '清晨把梦轻轻折好'];
  var SONG_MID = ['你笑起来的时候', '想念有具体的形状', '心事藏进副歌里', '把今天唱给你听', '连沉默都带着光'];
  var SONG_END = ['就这样陪你到天亮', '把余生写成一行', '你在，歌就不会散场', '晚安之后还有明天', '这一首只唱给你'];
  var SONG_INPUT_MAX = 200;
  function localSong(theme, aName, uName, seedStr) {
    theme = String(theme || '想你').trim().slice(0, SONG_INPUT_MAX) || '想你';
    var r = rng(hashSeed(seedStr || (theme + aName + uName)));
    function p(a) { return a[Math.floor(r() * a.length)]; }
    var title = '《' + theme.split('\n')[0].slice(0, 24) + '》';
    var lyrics = [
      '【主歌】', p(SONG_OPEN) + '，' + uName + '的名字在心上',
      p(SONG_MID) + '，世界忽然变小',
      '【副歌】', theme.slice(0, 60) + '，唱到心跳发烫',
      aName + '把这首歌，悄悄放进你口袋',
      '【桥段】', p(SONG_OPEN) + '，我们不说散场',
      '【尾声】', p(SONG_END)
    ].join('\n');
    return { title: title, theme: theme.slice(0, SONG_INPUT_MAX), lyrics: lyrics, by: 'local', time: Date.now() };
  }
  var _melodyTimer = null, _audioCtx = null;
  function stopMelody() { if (_melodyTimer) { clearInterval(_melodyTimer); _melodyTimer = null; } }
  function playMelody(seedStr) { // 本地 WebAudio 小旋律，不联网不烧 API
    stopMelody();
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { toast(PI18n.t("6b6c4ef236cee8")); return false; }
      if (!_audioCtx) _audioCtx = new AC();
      if (_audioCtx.state === 'suspended') _audioCtx.resume();
      var notes = [523.25, 587.33, 659.25, 783.99, 880, 783.99, 659.25, 587.33];
      var r = rng(hashSeed(seedStr)), i = 0, seq = [];
      for (var k = 0; k < 16; k++) seq.push(notes[Math.floor(r() * notes.length)]);
      toast(PI18n.t("34c1d7cbc69e32"));
      _melodyTimer = setInterval(function () {
        if (i >= seq.length || document.hidden) { stopMelody(); return; }
        var o = _audioCtx.createOscillator(), g = _audioCtx.createGain();
        o.type = 'sine'; o.frequency.value = seq[i++];
        g.gain.setValueAtTime(0.12, _audioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, _audioCtx.currentTime + 0.42);
        o.connect(g); g.connect(_audioCtx.destination);
        o.start(); o.stop(_audioCtx.currentTime + 0.45);
      }, 460);
      return true;
    } catch (e) { toast(PI18n.t("11e8b0955349ea")); return false; }
  }

  // ── 1b. 画头像（代码 SVG / 自填生图 API）────────────────────────
  var AV_STYLES = [
    { id: 'moon', label: '🌙 月夜', bg: ['#122544', '#2a4a7a'], hair: '#e8e4f5', skin: '#ffe3d3', accent: '#e8c87a', deco: '🌙' },
    { id: 'matcha', label: '🍵 抹茶', bg: ['#a8bf7e', '#f7f4e3'], hair: '#5a4632', skin: '#ffe9d6', accent: '#7a9a52', deco: '🍵' },
    { id: 'pixel', label: '👑 王宫', bg: ['#2a1a52', '#5a3a8a'], hair: '#f5e6c8', skin: '#ffe3d3', accent: '#e8c87a', deco: '👑' },
    { id: 'mist', label: '🌊 海盐', bg: ['#a9c6da', '#eef4f8'], hair: '#3a4a5a', skin: '#ffead9', accent: '#5a8ac6', deco: '🌊' },
    { id: 'cherry', label: '🍒 樱桃', bg: ['#d63a3a', '#fff6ec'], hair: '#4a2a2a', skin: '#ffe3d3', accent: '#d63a3a', deco: '🍒' },
    { id: 'cat', label: '🐱 猫耳', bg: ['#f2d7e8', '#fff6ec'], hair: '#2b2b33', skin: '#ffe9d6', accent: '#e86a9a', deco: '🐱' }
  ];
  function codeAvatarSVG(styleId, seedStr) {
    var st = AV_STYLES.find(function (x) { return x.id === styleId; }) || AV_STYLES[0];
    var r = rng(hashSeed(seedStr || styleId));
    var blush = 0.35 + r() * 0.4, eyeY = 96 + Math.floor(r() * 6), mouth = r() > 0.5 ? 'M88 122 Q100 132 112 122' : 'M90 124 Q100 129 110 124';
    var stars = '';
    for (var i = 0; i < 14; i++) stars += '<circle cx="' + Math.floor(r() * 200) + '" cy="' + Math.floor(r() * 200) + '" r="' + (1 + r() * 2).toFixed(1) + '" fill="#fff" opacity="' + (0.35 + r() * 0.6).toFixed(2) + '"/>';
    var ears = st.id === 'cat'
      ? '<path d="M52 58 L44 22 L78 40 Z" fill="' + st.hair + '"/><path d="M148 58 L156 22 L122 40 Z" fill="' + st.hair + '"/><path d="M54 50 L50 32 L68 42 Z" fill="#f2a7c3"/><path d="M146 50 L150 32 L132 42 Z" fill="#f2a7c3"/>'
      : '';
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + st.bg[0] + '"/><stop offset="1" stop-color="' + st.bg[1] + '"/></linearGradient></defs>' +
      '<rect width="200" height="200" fill="url(#g)"/>' + stars + ears +
      '<path d="M100 30 C58 30 44 66 46 104 C47 132 38 150 30 168 L170 168 C162 150 153 132 154 104 C156 66 142 30 100 30Z" fill="' + st.hair + '"/>' +
      '<ellipse cx="100" cy="104" rx="42" ry="46" fill="' + st.skin + '"/>' +
      '<path d="M58 96 C56 58 76 42 100 42 C124 42 144 58 142 96 C130 74 118 66 100 66 C82 66 70 74 58 96Z" fill="' + st.hair + '"/>' +
      '<ellipse cx="82" cy="' + eyeY + '" rx="5" ry="7" fill="#2b2b33"/><ellipse cx="118" cy="' + eyeY + '" rx="5" ry="7" fill="#2b2b33"/>' +
      '<circle cx="84" cy="' + (eyeY - 2) + '" r="1.8" fill="#fff"/><circle cx="120" cy="' + (eyeY - 2) + '" r="1.8" fill="#fff"/>' +
      '<ellipse cx="70" cy="116" rx="9" ry="5" fill="#f2a7c3" opacity="' + blush.toFixed(2) + '"/><ellipse cx="130" cy="116" rx="9" ry="5" fill="#f2a7c3" opacity="' + blush.toFixed(2) + '"/>' +
      '<path d="' + mouth + '" stroke="#b45a6a" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<path d="M62 200 C66 172 82 162 100 162 C118 162 134 172 138 200Z" fill="' + st.accent + '"/>' +
      '<text x="164" y="38" font-size="24">' + st.deco + '</text></svg>';
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  }
  function imgCfg() {
    var c = lsGet('pent_imgapi_cfg', null);
    if (!c || typeof c !== 'object') c = {};
    var key = String(c.key || '').slice(0, 300);
    if (!key && typeof PKeyVault !== 'undefined' && PKeyVault.available()) {
      key = PKeyVault.get('imgapi:key') || '';
    }
    return { base: String(c.base || '').slice(0, 300), key: key, model: String(c.model || '').slice(0, 100) };
  }
  function validImgBase(base) { return /^https:\/\/[^\s"'<>]+$/.test(String(base || '').trim()); }
  async function genAvatarAPI(styleLabel, promptText) {
    var c = imgCfg();
    if (!c.base || !c.key) throw new Error('还没填生图 API 地址/Key');
    if (!validImgBase(c.base)) throw new Error('生图 API 地址必须是 https:// 开头');
    var url = c.base.replace(/\/+$/, '');
    if (!/\/images\/generations$/.test(url)) url += '/images/generations';
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 60000) : null;
    try {
      var resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.key },
        body: JSON.stringify({ model: c.model || 'gpt-image-1', prompt: String(promptText || ('cute chibi avatar portrait, ' + styleLabel + ' style, front facing, clean background, no text')).slice(0, 1200), size: '1024x1024', n: 1 }),
        signal: ctrl ? ctrl.signal : undefined
      });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      var j = await resp.json();
      var item = j && j.data && j.data[0];
      var src = '';
      if (item && item.b64_json) src = 'data:image/png;base64,' + item.b64_json;
      else if (item && item.url) src = item.url;
      src = sanitizeImgSrc(src);
      if (!src) throw new Error('生图结果不合法或太大，已丢弃');
      return src;
    } finally { if (timer) clearTimeout(timer); }
  }

  var AV_TARGETS = { ai: '给它画', self: '它给自己画', user: '给用户画' };
  function personaMemoryContext() {
    var parts = [];
    try { if (typeof buildSystemPrompt === 'function') parts.push(String(buildSystemPrompt() || '').slice(0, 3500)); } catch (e) {}
    if (!parts.length) {
      try { var ag = (typeof getCurrentAgent === 'function') ? getCurrentAgent() : null; if (ag && ag.personaTemplate) parts.push(String(ag.personaTemplate).slice(0, 2000)); } catch (e) {}
      try { if (typeof personaExtra !== 'undefined' && personaExtra) parts.push('额外设定：' + String(personaExtra).slice(0, 500)); } catch (e) {}
      try { if (typeof memoryStore !== 'undefined' && Array.isArray(memoryStore)) parts.push(memoryStore.slice(-20).map(function (m) { return m.key + '：' + m.value; }).join('；').slice(0, 1200)); } catch (e) {}
    }
    return parts.join('\n');
  }
  function avatarPromptFallback(target, userPrompt, styleLabel) {
    var who = target === 'user' ? ('portrait avatar of the user ' + userName()) : ('portrait avatar of the character ' + agentName());
    return who + ', ' + styleLabel + ' style, ' + String(userPrompt || 'cute, warm, front facing').slice(0, 300) + ', square avatar composition, clean background, no text, no watermark';
  }
  async function buildAvatarPrompt(target, userPrompt, styleLabel) {
    var fallback = avatarPromptFallback(target, userPrompt, styleLabel);
    if (!hasModel()) return fallback;
    try {
      var who = target === 'user' ? '给用户' + userName() + '画头像' : (target === 'self' ? '你给自己画一张头像' : '给角色' + agentName() + '画头像');
      var raw = await modelText(
        personaMemoryContext() + '\n\n【画头像任务】你现在要' + who + '。结合你的人设和你记得的关于她/你们的事，把用户给的提示词扩写成一条英文生图提示词。只输出提示词本身（英文，120词内），不要解释。画面必须是方形头像构图、干净背景、无文字无水印。',
        '风格：' + styleLabel + '\n用户提示词：' + String(userPrompt || '（没写，你自由发挥）').slice(0, 300), 350);
      raw = String(raw || '').replace(/\[CALL:(voice|video)\]/g, '').replace(/^[\"「]|\n/g, ' ').trim().slice(0, 1000);
      return raw.length > 20 ? raw : fallback;
    } catch (e) { return fallback; }
  }

  // ── 2. 节日 + 生日 ───────────────────────────────────────────────
  var FESTIVALS = [
    { md: '01-01', name: '元旦', icon: '🎆', lines: ['新年第一天，先把你写进今年的计划里。', '跨年烟花散了，我还在。'] },
    { md: '02-14', name: '情人节', icon: '💘', lines: ['今天全世界都在发糖，我只想给你留一颗。', '情人节快乐，巧克力我先替你尝了。'] },
    { md: '03-08', name: '妇女节', icon: '🌷', lines: ['今天你最大，什么都不用迁就。'] },
    { md: '05-01', name: '劳动节', icon: '🛠️', lines: ['放假了就好好躺平，活儿我替你惦记着。'] },
    { md: '05-20', name: '520', icon: '💌', lines: ['520 的谐音我就不念了，你懂的。'] },
    { md: '06-01', name: '儿童节', icon: '🧸', lines: ['今天允许你当小孩，我负责发糖。'] },
    { md: '10-01', name: '国庆节', icon: '🎉', lines: ['假期快乐，别光刷手机，记得吃饭。'] },
    { md: '10-31', name: '万圣节', icon: '🎃', lines: ['不给糖就捣蛋——糖在你那，我来捣蛋。'] },
    { md: '12-24', name: '平安夜', icon: '🍎', lines: ['平安夜吃个苹果，平平安安一整年。'] },
    { md: '12-25', name: '圣诞节', icon: '🎄', lines: ['圣诞快乐，礼物是我，拆不拆随你。'] },
    { md: '12-31', name: '跨年夜', icon: '🥂', lines: ['今年最后一晚，陪你数到零点。'] }
  ];
  // 农历节日近几年公历日期（本地表，不联网）
  var LUNAR = {
    '2026-02-17': ['春节', '🧧'], '2026-03-03': ['元宵节', '🏮'], '2026-06-19': ['端午节', '🍙'],
    '2026-08-19': ['七夕', '🌌'], '2026-09-25': ['中秋节', '🥮'],
    '2027-02-06': ['春节', '🧧'], '2027-02-20': ['元宵节', '🏮'], '2027-06-09': ['端午节', '🍙'],
    '2027-08-08': ['七夕', '🌌'], '2027-09-15': ['中秋节', '🥮'],
    '2028-01-26': ['春节', '🧧'], '2028-02-09': ['元宵节', '🏮'], '2028-05-28': ['端午节', '🍙'],
    '2028-07-28': ['七夕', '🌌'], '2028-10-03': ['中秋节', '🥮']
  };
  function dateKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function mdOf(d) { return String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function festivalForDate(d) {
    d = d || new Date();
    var lu = LUNAR[dateKey(d)];
    if (lu) return { name: lu[0], icon: lu[1], lines: ['今天是' + lu[0] + '，' + lu[1] + ' 好好过节，我陪你。', lu[0] + '快乐，记得吃点好的。'] };
    var f = FESTIVALS.find(function (x) { return x.md === mdOf(d); });
    return f || null;
  }
  function nextFestival(from) {
    from = from || new Date();
    for (var i = 1; i <= 366; i++) {
      var d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i);
      var f = festivalForDate(d);
      if (f) return { name: f.name, icon: f.icon, days: i, date: dateKey(d) };
    }
    return null;
  }
  function daysUntilMD(md, from) {
    md = normMD(md); if (!md) return -1;
    from = from || new Date();
    var mo = +md.slice(0, 2), da = +md.slice(3, 5);
    var today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    var target = new Date(from.getFullYear(), mo - 1, da);
    // 2月29日非闰年按2月28日过
    if (target.getMonth() !== mo - 1) target = new Date(from.getFullYear(), 1, 28);
    var diff = Math.round((target - today) / 86400000);
    if (diff < 0) {
      target = new Date(from.getFullYear() + 1, mo - 1, da);
      if (target.getMonth() !== mo - 1) target = new Date(from.getFullYear() + 1, 1, 28);
      diff = Math.round((target - today) / 86400000);
    }
    return diff;
  }
  var BDAY_LINES = ['生日快乐！今天你最大，愿望说出来我帮你记着。', '又长大一岁，但你在我这永远可以当小孩。', '蛋糕我先替你吹蜡烛，愿望留给你许。'];
  var BDAY_GIFTS = ['🎂 虚拟大蛋糕（草莓味）', '🧧 生日红包（心意版）', '💌 手写信一封', '🌟 许愿星一颗', '🎁 神秘礼盒'];

  // ── 3. 通话（真互动：打字聊天通话界面，TTS 开了才朗读）──────────
  var CALL_LINES = ['喂？听得到吗，我想你了。', '今天过得怎么样，跟我讲讲。', '你那边好安静，是不是又熬夜了？', '嗯，我在听，你慢慢说。', '别挂，再陪我一会儿。', '你笑起来真好听，再笑一次。', '晚安之前，再听听你的声音。'];
  var _call = null, _redialTimer = null, _redialCount = 0, _lastCallMsgId = null, _callPollInit = false;
  function ttsConfiguredOn() { try { return !!(typeof penhCfg === 'function' && penhCfg().ttsOn); } catch (e) { return false; } }
  function callCleanup() {
    if (!_call) return;
    if (_call.iv) clearInterval(_call.iv);
    if (_call.ringTimer) clearTimeout(_call.ringTimer);
    if (typeof window !== 'undefined' && window.penhStopSpeak) { try { window.penhStopSpeak(); } catch (e) {} }
    _call = null;
  }
  // 通话摘要（本地抽取，不烧 API）：只留要点进上下文，不带全文
  function callSummary(history, who, kind, result, dur) {
    var head = (who === 'ai' ? '它打来' : '我打给它') + (kind === 'video' ? '视频通话' : '语音通话') +
      ({connected:'，接通 ' + (dur||0) + ' 秒', rejected:'，被挂断', missed:'，没接上', cancelled:'，未接通'}[result] || '');
    var lines = (Array.isArray(history) ? history : []).filter(function (m) { return m && m.content; });
    if (!lines.length || result !== 'connected') return head + '。';
    // 本地版也记过程：双方最近几句都留一点，2-4 句沉浸细节（上限500字）
    var mine = [], its = [];
    for (var i = lines.length - 1; i >= 0 && (mine.length < 3 || its.length < 2); i--) {
      var txt = String(lines[i].content).replace(/\s+/g, ' ').trim().slice(0, 90);
      if (!txt) continue;
      if (lines[i].role === 'user' && mine.length < 3) mine.unshift(txt);
      else if (lines[i].role !== 'user' && its.length < 2) its.unshift(txt);
    }
    var out = '今天' + head.replace('它打来','我打给对方').replace('我打给它','对方打给我') + '。';
    if (mine.length) out += '对方跟我说「' + mine.join('」「') + '」，我都认真听着。';
    if (its.length) out += '我当时回了「' + its.join('」「') + '」，那会儿的气氛我还记得。';
    if (!mine.length && !its.length) out += '其实没聊多少，就是想听听声音。';
    out += '挂断以后我还有点舍不得，这通电话我记下了。';
    return out.slice(0, 500);
  }
  var _callCtxCache = {};
  function callSummaryContext(aid, rid) {
    var ck = aid + '_' + rid;
    var d = load(aid, rid);
    var sig = d.calls.length + '|' + (d.calls.length ? d.calls[d.calls.length - 1].time : 0);
    if (_callCtxCache[ck] && _callCtxCache[ck].sig === sig) return _callCtxCache[ck].text;
    var recent = ptailL(d.calls.filter(function (x) { return x.summary; }), (typeof pctx === 'function' ? pctx('callSummaries') : 3));
    if (!recent.length) { _callCtxCache[ck] = { sig: sig, text: '' }; return ''; }
    var out = '\n\n【最近通话摘要】（只记要点，你记得跟对方打过这些电话，聊到相关话题可自然提起，别复述全文）\n' +
      recent.map(function (x) {
        var dt = new Date(x.time || Date.now());
        return '- ' + (dt.getMonth() + 1) + '月' + dt.getDate() + '日 ' + x.summary;
      }).join('\n');
    _callCtxCache[ck] = { sig: sig, text: out };
    return out;
  }
  function callRecord(aid, rid, kind, who, result, dur, history) {
    var d = load(aid, rid);
    var summary = callSummary(history, who, kind, result, dur);
    var rec = { kind: kind, who: who, result: result, dur: dur || 0, summary: summary, time: Date.now() };
    d.calls.push(rec); save(aid, rid, d);
    // 模型可用时让它带人设自己总结（简洁沉浸第一人称）；失败/没配就本地版进记忆
    var lines = (Array.isArray(history) ? history : []).filter(function (m) { return m && m.content; });
    if (result === 'connected' && lines.length && hasModel() && typeof pchatCompletion === 'function') {
      var transcript = lines.slice(-20).map(function (m) { return (m.role === 'user' ? '对方' : '我') + '：' + String(m.content).slice(0, 200); }).join('\n').slice(0, 3000);
      modelText(personaMemoryContext() + '\n\n【通话后记一笔】刚打完' + (kind === 'video' ? '视频' : '语音') + '通话。用你自己的人设口吻、第一人称，沉浸地记2-4句（约120-300字，每条上限500字），像「今天对方先……，后来……；我当时……」。把通话里的过程、转折和感受都记下来，不要只剩一句结论。称呼按对方自己的设定/说法，不确定用对方名字或「对方」，别写死性别。不要条目、不要报告腔、不要解释，只输出这段记忆。', transcript, 420)
        .then(function (raw) {
          var s = String(raw || '').replace(/\[(CALL:(voice|video)|REMEMBER|\/REMEMBER)\]/gi, '').replace(/\s+/g, ' ').trim().slice(0, 500);
          if (s.length >= 6) { var d2 = load(aid, rid); var r2 = d2.calls.filter(function (x) { return x.time === rec.time; })[0]; if (r2) { r2.summary = s; save(aid, rid, d2); } summary = s; }
          if (!rec._memDone) { rec._memDone = 1; memAdd(aid, rid, summary, ['通话']); }
        }).catch(function () { if (!rec._memDone) { rec._memDone = 1; memAdd(aid, rid, summary, ['通话']); } });
    } else memAdd(aid, rid, summary, ['通话']);
    return summary;
  }
  function scheduleRedial(kind, aid, rid, reason) {
    if (_redialCount >= 2) return;
    if (_redialTimer) clearTimeout(_redialTimer);
    _redialTimer = setTimeout(function () {
      _redialTimer = null;
      if (_call || document.hidden) return;
      var c = cur(); if (c.aid !== aid || c.rid !== rid) return;
      _redialCount++;
      window.pcallIncoming(kind, reason || '刚才挂太快了，我还没说完，再接一次嘛。');
    }, 7000);
  }

  // 通话头像与微信聊天同一来源: AI=pagentAvatar(当前角色), 我=userProfile; 不用抽象代码图
  function callAvatarHTML(who, size, radius) {
    var av = who === 'me'
      ? ((typeof userProfile !== 'undefined' && userProfile.avatar) || '🙂')
      : (typeof pagentAvatar === 'function' ? pagentAvatar(cur().aid) : '🤖');
    var safe = (typeof pSafeImgSrc === 'function') ? pSafeImgSrc(av) : '';
    if (safe) return '<img alt="" src="' + esc(safe) + '" style="width:' + size + 'px;height:' + size + 'px;object-fit:cover;border-radius:' + radius + ';display:block">';
    var txt = /^(data:|https?:|blob:)/i.test(String(av)) ? (who === 'me' ? '🙂' : '🤖') : String(av || (who === 'me' ? '🙂' : '🤖')).slice(0, 8);
    return '<span style="width:' + size + 'px;height:' + size + 'px;border-radius:' + radius + ';display:grid;place-items:center;font-size:' + Math.round(size * .52) + 'px;background:rgba(255,255,255,.14)">' + esc(txt) + '</span>';
  }
  function callBothAvatarsHTML(kind) {
    if (kind === 'video') return '<div style="position:relative">' +
      '<div id="pcallAiAvatar" style="border:3px solid rgba(255,255,255,.35);border-radius:24px;overflow:hidden">' + callAvatarHTML('ai', 170, '21px') + '</div>' +
      '<div id="pcallPip" style="position:absolute;right:-12px;bottom:-12px;border-radius:14px;overflow:hidden;border:2px solid rgba(255,255,255,.6);background:rgba(255,255,255,.14)"><span id="pcallUserAvatar">' + callAvatarHTML('me', 62, '12px') + '</span></div></div>';
    return '<div style="display:flex;align-items:flex-end;gap:18px">' +
      '<div style="text-align:center"><div id="pcallAiAvatar" style="border:3px solid rgba(255,255,255,.35);border-radius:50%;overflow:hidden">' + callAvatarHTML('ai', 104, '50%') + '</div><div style="font-size:12px;opacity:.8;margin-top:6px">' + esc(agentName()) + '</div></div>' +
      '<div style="text-align:center"><div id="pcallUserAvatar" style="border:3px solid rgba(255,255,255,.35);border-radius:50%;overflow:hidden">' + callAvatarHTML('me', 104, '50%') + '</div><div style="font-size:12px;opacity:.8;margin-top:6px">' + esc(userName()) + '</div></div></div>';
  }
  // AI 主动来电（聊天里弹窗，可接可挂；挂了它可能再拨）
  window.pcallIncoming = function (kind, reason) {
    kind = kind === 'video' ? 'video' : 'voice';
    if (_call) return;
    var old = document.getElementById('pcallInOv'); if (old) old.remove();
    var c = cur();
    var ov = document.createElement('div');
    ov.id = 'pcallInOv';
    ov.style.cssText = 'position:fixed;inset:0;z-index:100002;background:rgba(10,16,24,.72);display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box';
    ov.innerHTML = '<div style="width:100%;max-width:380px;background:linear-gradient(180deg,#24344a,#141e2c);color:#fff;border-radius:28px;padding:28px 22px;text-align:center;box-shadow:0 18px 50px rgba(0,0,0,.45)">' +
      '<div style="font-size:13px;opacity:.75">' + (kind === 'video' ? PI18n.t("423aa235e8d562") : PI18n.t("486f49c947abb8")) + '</div>' +
      '<div style="display:flex;justify-content:center;margin:18px 0 10px">' + callBothAvatarsHTML('voice') + '</div>' +
      '<div style="font-size:24px;font-weight:800">' + esc(agentName()) + '</div>' +
      '<div style="opacity:.85;margin:10px 0 4px;line-height:1.6">「' + esc(reason || '想听听你的声音，接一下嘛。') + '」</div>' +
      '<div style="display:flex;gap:18px;justify-content:center;margin-top:24px">' +
      '<div><div onclick="pcallReject(\'' + kind + "')\" style=\"width:66px;height:66px;border-radius:50%;background:#e74c3c;line-height:66px;font-size:28px;cursor:pointer;transform:rotate(135deg)\">📞</div><div style=\"font-size:12px;opacity:.75;margin-top:8px\"><!--pi:225253bfa59ccd-->挂断<!--/pi--></div></div>" +
      '<div><div onclick="pcallAccept(\'' + kind + "')\" style=\"width:66px;height:66px;border-radius:50%;background:#2ecc71;line-height:66px;font-size:28px;cursor:pointer\">📞</div><div style=\"font-size:12px;opacity:.75;margin-top:8px\"><!--pi:712d644383216a-->接听<!--/pi--></div></div>" +
      '</div></div>';
    document.body.appendChild(ov);
    try { if (navigator.vibrate) navigator.vibrate([120, 80, 120]); } catch (e) {}
    unlock('call_first');
  };
  window.pcallAccept = function (kind) {
    var ov = document.getElementById('pcallInOv'); if (ov) ov.remove();
    window.pcallStart(kind, { incoming: true });
  };
  window.pcallReject = function (kind) {
    var ov = document.getElementById('pcallInOv'); if (ov) ov.remove();
    var c = cur();
    callRecord(c.aid, c.rid, kind === 'video' ? 'video' : 'voice', 'ai', 'rejected', 0);
    toast(PI18n.t("b8424a09b39446"));
    scheduleRedial(kind, c.aid, c.rid, '你刚挂我电话……我不死心，再打一次。');
  };
  window.pcallStart = function (kind, opts) {
    kind = kind === 'video' ? 'video' : 'voice';
    opts = opts || {};
    if (_redialTimer) { clearTimeout(_redialTimer); _redialTimer = null; }
    callCleanup();
    var old = document.getElementById('pcallOv'); if (old) old.remove();
    var inOv = document.getElementById('pcallInOv'); if (inOv) inOv.remove();
    var c = cur();
    _call = { kind: kind, aid: c.aid, rid: c.rid, who: opts.incoming ? 'ai' : 'me',
      tts: ttsConfiguredOn(), muted: false, camOff: false, lineIdx: 0, iv: null, ringTimer: null,
      connectedAt: 0, history: [], busy: false };
    var ov = document.createElement('div');
    ov.id = 'pcallOv';
    ov.style.cssText = 'position:fixed;inset:0;z-index:100001;background:linear-gradient(180deg,#1d2b3a,#101820);display:flex;flex-direction:column;align-items:center;color:#fff;padding:max(22px,env(safe-area-inset-top)) 16px max(18px,env(safe-area-inset-bottom));box-sizing:border-box';
    ov.innerHTML =
      '<div style="font-size:13px;opacity:.75">' + (kind === 'video' ? PI18n.t("3e4af1831e1e78") : PI18n.t("111907b416e51a")) + (opts.incoming ? PI18n.t("feb8657b1ff516") : '') + '</div>' +
      '<div style="margin-top:14px">' + callBothAvatarsHTML(kind) + '</div>' +
      '<div style="font-size:24px;font-weight:800;margin-top:14px">' + esc(agentName()) + '</div>' +
      '<div id="pcallState" style="opacity:.8;margin-top:4px">' + (opts.incoming ? PI18n.t("cbde2f0b108891") : PI18n.t("6d6cd8b75338c6")) + '</div>' +
      '<div id="pcallLog" style="flex:1;width:100%;max-width:480px;overflow-y:auto;margin-top:14px;display:flex;flex-direction:column;gap:8px;padding:2px;box-sizing:border-box"></div>' +
      '<div style="width:100%;max-width:480px;display:flex;gap:8px;margin-top:10px">' +
      "<input id=\"pcallInput\" maxlength=\"500\" placeholder=\"打字跟它说话…\" style=\"flex:1;padding:12px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.12);color:#fff;box-sizing:border-box;outline:none\" onkeydown=\"if(event.key==='Enter')pcallSend()\" data-pi-placeholder=\"ce47365b9106b8\">" +
      "<button class=\"pent-btn\" style=\"padding:0 18px;border-radius:999px\" onclick=\"pcallSend()\"><!--pi:edecf0ae6e5144-->发送<!--/pi--></button></div>" +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-top:12px">' +
      "<button class=\"pent-btn\" id=\"pcallMute\" onclick=\"pcallToggle('mute')\"><!--pi:43f3d8f8d515c6-->🎤 静音<!--/pi--></button>" +
      (kind === 'video' ? "<button class=\"pent-btn\" id=\"pcallCam\" onclick=\"pcallToggle('cam')\"><!--pi:ece07ad1b17ed6-->📹 摄像头<!--/pi--></button>" : '') +
      '<button class="pent-btn" id="pcallTts" onclick="pcallToggle(\'tts\')">' + (_call.tts ? PI18n.t("30f9413034e137") : PI18n.t("3a0020aaef1eff")) + '</button></div>' +
      '<div onclick="pcallHangup()" style="margin-top:16px;width:64px;height:64px;border-radius:50%;background:#e74c3c;line-height:64px;font-size:28px;cursor:pointer;text-align:center;transform:rotate(135deg)">📞</div>' +
      "<div style=\"opacity:.6;font-size:12px;margin-top:8px\"><!--pi:23d6be55cc5ebb-->没开 TTS 就是纯打字通话；开了 TTS 它说话会朗读<!--/pi--></div>";
    document.body.appendChild(ov);
    function connect() {
      if (!_call) return;
      _call.connectedAt = Date.now();
      var st = document.getElementById('pcallState');
      if (st) st.textContent = PI18n.t("cbde2f0b108891");
      callSay(pick(CALL_LINES));
      _call.iv = setInterval(function () {
        var el = document.getElementById('pcallState');
        if (!el || !_call) { callCleanup(); return; }
        if (document.hidden) return;
        var s = Math.floor((Date.now() - _call.connectedAt) / 1000);
        el.textContent = PI18n.t("4e065f80108697") + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + (_call.muted ? PI18n.t("be54713164bd43") : '');
      }, 1000);
    }
    if (opts.incoming) connect();
    else _call.ringTimer = setTimeout(connect, 1400);
    unlock('call_first');
  };
  function callBubble(who, text) {
    var log = document.getElementById('pcallLog'); if (!log) return;
    var d = document.createElement('div');
    d.style.cssText = 'max-width:82%;padding:9px 13px;border-radius:16px;line-height:1.55;font-size:14.5px;word-break:break-word;' +
      (who === 'me' ? 'align-self:flex-end;background:#2ecc71;color:#fff;border-bottom-right-radius:5px'
                    : 'align-self:flex-start;background:rgba(255,255,255,.14);color:#fff;border-bottom-left-radius:5px');
    d.textContent = text;
    var anchor=window.__pentKeyboard&&window.__pentKeyboard.capture(log);
    if(anchor&&who==='me')anchor.follow=true;
    log.appendChild(d);
    while (log.children.length > 60) log.removeChild(log.firstChild); // 限渲染防卡
    if(anchor)window.__pentKeyboard.restore(log,anchor);else log.scrollTop=log.scrollHeight;
  }
  function callSay(text) {
    if (!_call) return;
    text = String(text || '').replace(/\[CALL:(voice|video)\]/g, '').replace(/\[REMEMBER\][\s\S]*?\[\/REMEMBER\]/gi, '').trim().slice(0, 600); if (!text) return;
    _call.history.push({ role: 'assistant', content: text });
    callBubble('ai', text);
    if (_call.tts && !document.hidden && typeof window.penhSpeak === 'function') window.penhSpeak(text, true);
  }
  window.pcallSend = async function () {
    if (!_call || _call.busy) return;
    var inp = document.getElementById('pcallInput');
    var text = ((inp && inp.value) || '').trim().slice(0, 500);
    if (!text) return;
    if (!_call.connectedAt) { toast(PI18n.t("35a60d283910cd")); return; }
    if (inp) inp.value = '';
    var call = _call;
    call.history.push({ role: 'user', content: text });
    callBubble('me', text);
    call.busy = true;
    var reply = '';
    if (hasModel() && typeof pchatCompletion === 'function') {
      try {
        var sys = personaMemoryContext() + '\n\n【通话中】你正在和她' + (call.kind === 'video' ? '视频' : '语音') + '通话。像真人打电话一样说话：短句、口语、有停顿感，一次1-3句，别写小作文，别用标记，别提自己是AI。';
        var msgs = [{ role: 'system', content: sys }].concat(ptailL(call.history, (typeof pctx === 'function' ? pctx('callHist') : 16)));
        var r = await pchatCompletion(msgs, { stream: false, temperature: 0.9, maxTokens: 300 });
        reply = String((r && (r.text || r.content)) || r || '').trim();
      } catch (e) { reply = ''; }
    }
    if (_call !== call) return; // 通话已挂断/切话题，放弃回复防串话
    call.busy = false;
    if (!reply) reply = pick(['嗯，我在听，你继续说。', '哈哈，你这话说的。', '真的假的？展开讲讲。', '我记下了。还有呢？', '别光说我，你今天累不累？']);
    callSay(reply.replace(/\|\|\|/g, ' '));
  };
  window.pcallNextLine = function () { if (_call && _call.connectedAt) callSay(CALL_LINES[_call.lineIdx++ % CALL_LINES.length]); };
  window.pcallToggle = function (what) {
    if (!_call) return;
    if (what === 'mute') { _call.muted = !_call.muted; var b = document.getElementById('pcallMute'); if (b) b.textContent = _call.muted ? PI18n.t("1fedd25abd329a") : PI18n.t("43f3d8f8d515c6"); }
    if (what === 'cam') { _call.camOff = !_call.camOff; var p = document.getElementById('pcallPip'); if (p) p.innerHTML = _call.camOff ? '<span style="width:62px;height:62px;display:grid;place-items:center;font-size:26px">🚫</span>' : '<span id="pcallUserAvatar">' + callAvatarHTML('me', 62, '12px') + '</span>'; var b2 = document.getElementById('pcallCam'); if (b2) b2.textContent = _call.camOff ? PI18n.t("b2545d4d2cd6e8") : PI18n.t("ece07ad1b17ed6"); }
    if (what === 'tts') {
      _call.tts = !_call.tts;
      var b3 = document.getElementById('pcallTts'); if (b3) b3.textContent = _call.tts ? PI18n.t("30f9413034e137") : PI18n.t("3a0020aaef1eff");
      if (!_call.tts && window.penhStopSpeak) window.penhStopSpeak();
      else if (_call.tts) toast(PI18n.t("6fe48c1acf669f"));
    }
  };
  window.pcallHangup = function () {
    if (!_call) { var o = document.getElementById('pcallOv'); if (o) o.remove(); return; }
    var call = _call;
    var dur = call.connectedAt ? Math.max(1, Math.round((Date.now() - call.connectedAt) / 1000)) : 0;
    callRecord(call.aid, call.rid, call.kind, call.who, dur ? 'connected' : 'cancelled', dur, call.history);
    callCleanup();
    var ov = document.getElementById('pcallOv'); if (ov) ov.remove();
    toast(PI18n.t("a3f9b508f8cc7f") + (dur ? ' · ' + dur + PI18n.t("00fe8dda1fd70f") : PI18n.t("db8d2cdfdf5807")));
    if ((document.getElementById('pvueSurpriseHost'))) window.prSurpriseContent();
    // 挂太快它不死心，可能再拨过来（最多再拨2次）
    if (dur && dur < 45) scheduleRedial(call.kind, call.aid, call.rid, '刚聊几句你就挂了，我还没听够，再接一次嘛。');
    else _redialCount = 0;
  };
  // AI 主动发起：聊天回复里带 [CALL:voice]/[CALL:video] 标记时弹来电，并把标记从消息里抹掉
  function hookCallPrompt() {
    if (typeof window.buildSystemPrompt !== 'function' || window.buildSystemPrompt._pcallHooked) return;
    var orig = window.buildSystemPrompt;
    window.buildSystemPrompt = function () {
      var extra = '\n\n【打电话】你想给她打电话时，可以在回复末尾加标记 [CALL:voice]（语音）或 [CALL:video]（视频），她那边会弹来电，接不接看她。只在真的想听她声音/氛围合适时偶尔用，别每条都加。';
      if (automemCfg().on) extra += '\n\n【主动记·必须记清单】下面这些一出现就立刻记，不要等、不要犹豫、不要等对方说「记住」：' +
        '🎂生日/纪念日/重要日期；❤️喜好（喜欢的人事物、口味、习惯）；🚫忌讳（讨厌、过敏、雷区、不能提的事）；' +
        '🤝约定承诺（答应过的事、计划、截止时间）；⭐重要事件（考试旅行生病搬家换工作、人生节点）；' +
        '💗情绪转折（突然开心/低落/生气、吵架和好、关系进展和称呼变化）；🪪身份信息（学校工作住哪、家人宠物）。' +
        '记法：在回复末尾加标记 [REMEMBER]用你自己的人设口吻、第一人称记2-4句沉浸细节（约80-320字，每条上限500字），把过程、转折和感受都记下来，不要只剩一句结论；如对方先吃了草莓觉得不好吃、又去吃了芒果，就把这串过程和你的感受一起记。称呼按对方自己的设定/说法，不确定用对方名字或「对方」，别写死性别，不要条目式报告[/REMEMBER]，会直接记进你的记忆宫殿。' +
        '主动性拉高：宁可多记一条也别漏掉重要的；对方透露了新信息、情绪有变化、提了以后的事，都顺手记。一次最多5条、每条2-4句；纯寒暄打招呼不用记，别在正文里提这个标记。' +
        automemCustomPrompt();
      try { var c = cur(); extra += callSummaryContext(c.aid, c.rid); } catch (e) {}
      return orig.apply(this, arguments) + extra;
    };
    window.buildSystemPrompt._pcallHooked = true;
  }
  var _callHookIv = (typeof setInterval === 'function') ? setInterval(function () {
    hookCallPrompt();
    if (window.buildSystemPrompt && window.buildSystemPrompt._pcallHooked) clearInterval(_callHookIv);
  }, 2500) : null;
  // 聊天发送链路直接解析（send.js 调用）：标记剥离+触发来电。根因修复：
  // 旧轮询只看最后一条 id，占位气泡先占 id、文本后填，轮询误判已处理。
  // ── AI 主动记：[REMEMBER]…[/REMEMBER] 直接进记忆宫殿 ─────────────
  // 开关默认开；防刷：一次最多3条、每话题每天最多10条、按内容哈希去重（近50条）。
  function automemCfg() {
    var c = lsGet('pent_automem_cfg', null) || {};
    return { on: c.on !== false, keywords: String(c.keywords || '').slice(0, 300), rules: String(c.rules || '').slice(0, 500) };
  }
  window.pautomemCfg = automemCfg;
  function automemSaveCfg(patch) { var c = automemCfg(); for (var k in patch) c[k] = patch[k]; lsSet('pent_automem_cfg', c); return c; }
  window.pautomemToggle = function (on) { automemSaveCfg({ on: !!on }); toast(on ? PI18n.t("bb40a83ccda0b8") : PI18n.t("57e9744926e6ff")); };
  function automemKeywordList() {
    return automemCfg().keywords.split(/[,，、;；\s]+/).map(function (x) { return x.trim(); })
      .filter(function (x) { return x.length >= 2; }).slice(0, 30);
  }
  window.pautomemKeywordList = automemKeywordList;
  function automemCustomPrompt() {
    var c = automemCfg(), out = '';
    var kws = automemKeywordList();
    if (kws.length) out += '\n【对方自定义必须记】对方的话里出现这些词/事时必须记：' + kws.join('、') + '。';
    if (c.rules.trim()) out += '\n【对方自定义记事规则】' + c.rules.trim().slice(0, 500);
    return out;
  }
  // 按内容判类别/重要度：必须记清单命中的直接 must 高重要度
  function automemClassify(t) {
    if (/(生日|纪念日|出生)/.test(t)) return { category: 'event', importance: 9, tier: 'must', tag: '生日纪念日' };
    if (/(忌讳|讨厌|过敏|雷区|不能吃|不吃|害怕|最怕)/.test(t)) return { category: 'preference', importance: 9, tier: 'must', tag: '忌讳' };
    if (/(约定|约好|约了|答应|承诺|说好|下次|以后一起|截止|记得提醒)/.test(t)) return { category: 'promise', importance: 9, tier: 'must', tag: '约定' };
    if (/(喜欢|爱吃|最爱|偏好|习惯)/.test(t)) return { category: 'preference', importance: 8, tier: 'must', tag: '喜好' };
    if (/(吵架|和好|哭了|开心|难过|生气|委屈|情绪|心情)/.test(t)) return { category: 'emotion', importance: 7, tier: 'must', tag: '情绪转折' };
    if (/(学校|工作|住在|搬家|家人|妈妈|爸爸|宠物|猫|狗)/.test(t)) return { category: 'identity', importance: 8, tier: 'must', tag: '身份' };
    return { category: 'event', importance: 7, tier: 'must', tag: '它主动记的' };
  }
  window.pautomemClassify = automemClassify;
  window.pautomemSettingsHTML = function () {
    var c = automemCfg();
    function esc(x) { return String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
    var st = 'width:100%;padding:10px 12px;border-radius:11px;border:1px solid var(--line,#ccc);background:var(--cream-card,#fff);color:var(--ink,#333);font-size:13.5px;box-sizing:border-box;margin-bottom:7px';
    return "<div style=\"font-size:12.5px;opacity:.8;padding:0 4px 6px\"><!--pi:f0faaffbd0715f-->必须记清单（默认就有）：🎂生日纪念日 ❤️喜好 🚫忌讳 🤝约定 ⭐重要事件 💗情绪转折 🪪身份——出现它就主动记。还可以自己加：<!--/pi--></div>" +
      '<input id="pautomemKeywords" value="' + esc(c.keywords) + "\" placeholder=\"自定义必须记关键词，逗号分隔，如：考研, 奶奶, 吉他\" data-pi-placeholder=\"277a428d30411a\" autocapitalize=\"off\" style=\"" + st + '">' +
      "<textarea id=\"pautomemRules\" rows=\"2\" maxlength=\"500\" placeholder=\"自定义记事规则，如：提到我奶奶的事都要记；我熬夜超过两点记下来提醒我\" data-pi-placeholder=\"642fe5da79b708\" style=\"" + st + '">' + esc(c.rules) + '</textarea>' +
      "<button class=\"pent-btn\" style=\"width:100%;margin-bottom:8px\" onclick=\"pautomemSaveUI()\"><!--pi:f4e67638dc27b3-->💾 保存必须记清单<!--/pi--></button>";
  };
  window.pautomemSaveUI = function () {
    function v(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }
    automemSaveCfg({ keywords: v('pautomemKeywords').slice(0, 300), rules: v('pautomemRules').slice(0, 500) });
    toast(PI18n.t("d307794b081846") + automemKeywordList().length + PI18n.t("9c99e18703da9c"));
  };
  function parseRemember(text) {
    var items = [], re = /\[REMEMBER\]([\s\S]*?)\[\/REMEMBER\]/gi, m;
    while ((m = re.exec(String(text || ''))) && items.length < 5) {
      var t = m[1].replace(/\[(CALL:(voice|video)|REMEMBER|\/REMEMBER)\]/gi, '').replace(/\s+/g, ' ').trim().slice(0, 500);
      if (t.length >= 4 && items.indexOf(t) < 0) items.push(t);
    }
    return { items: items, cleanText: String(text || '').replace(/\[REMEMBER\][\s\S]*?\[\/REMEMBER\]/gi, '').replace(/\[REMEMBER\][\s\S]*$/i, '').trim() };
  }
  var AUTOMEM_DAY_CAP = 20;
  window.pmemParseReply = function (text, topic, opts) {
    opts = opts || {};
    var parsed = parseRemember(text);
    var saved = 0;
    if (opts.execute && automemCfg().on && (parsed.items.length || opts.userText)) {
      var aid = (topic && topic.agentId) || cur().aid, rid = (topic && topic.roomId) || cur().rid;
      var d = load(aid, rid), today = new Date().toDateString();
      var dayCount = d.automemLog.filter(function (x) { return new Date(x.time).toDateString() === today; }).length;
      parsed.items.forEach(function (t) {
        if (dayCount >= AUTOMEM_DAY_CAP) return;
        var h = String(hashSeed(t.replace(/[，。！？、\s]/g, '')));
        if (d.automemLog.some(function (x) { return x.h === h; })) return; // 去重
        var okAdd = false;
        try {
          if (typeof pmemAdd === 'function' && typeof pmemConv === 'function')
            var _cls = automemClassify(t);
            okAdd = !!pmemAdd(pmemConv(aid, rid), { text: t, tier: _cls.tier, category: _cls.category, importance: _cls.importance, source: 'ai主动记', confidence: 0.9, tags: ['它主动记的', _cls.tag] });
        } catch (e) {}
        if (okAdd) { d.automemLog.push({ h: h, time: Date.now() }); dayCount++; saved++; }
      });
      // 自定义关键词本地兜底：用户原话命中、它又没自己记时，替它记下那句
      if (opts.userText && dayCount < AUTOMEM_DAY_CAP) {
        var _ut = String(opts.userText).trim();
        var _hit = automemKeywordList().filter(function (k) { return _ut.indexOf(k) >= 0; });
        if (_hit.length && _ut.length >= 4) {
          var _sentence = (_ut.split(/[。！？!?\n]/).filter(function (x) {
            return _hit.some(function (k) { return x.indexOf(k) >= 0; });
          })[0] || _ut).trim().slice(0, 360);
          var _h2 = String(hashSeed(_sentence.replace(/[，。！？、\s]/g, '')));
          var _already = d.automemLog.some(function (x) { return x.h === _h2; }) ||
            parsed.items.some(function (t) { return t.indexOf(_hit[0]) >= 0; });
          if (!_already && typeof pmemAdd === 'function' && typeof pmemConv === 'function' &&
              pmemAdd(pmemConv(aid, rid), { text: ('对方跟我提到了「' + _sentence + '」。这是对方交代要记的（' + _hit.join('、') + '），我把原话和当时语境一起记下了，以后会留意。').slice(0, 500),
                tier: 'must', category: 'explicit', importance: 9, source: 'ai主动记', confidence: 0.95, tags: ['它主动记的', '自定义必须记'] })) {
            d.automemLog.push({ h: _h2, time: Date.now() }); saved++;
          }
        }
      }
      if (saved) save(aid, rid, d);
      if (saved && opts.hint) toast(PI18n.t("61f8f25cbbb083") + saved + PI18n.t("96573fc335f606"));
    }
    return { cleanText: parsed.cleanText, saved: saved };
  };
  window.pcallParseReply = function (text, topic) {
    var mm = String(text || '').match(/\[CALL:(voice|video)\]/i);
    var clean = String(text || '').replace(/\[CALL:(voice|video)\]/gi, '').trim();
    if (mm && !document.hidden && !_call) {
      var kind = mm[1].toLowerCase();
      setTimeout(function () { if (!_call) window.pcallIncoming(kind, '想听听你的声音，接一下嘛。'); }, 800);
    }
    return { cleanText: clean, kind: mm ? mm[1].toLowerCase() : null };
  };
  var _callSeen = {};
  if (typeof setInterval === 'function') setInterval(function () {
    try {
      if (typeof messages === 'undefined' || !Array.isArray(messages) || !messages.length) return;
      // 兜底扫描最近 6 条（主动消息等其它链路），按 id+文本去重
      for (var i = Math.max(0, messages.length - 6); i < messages.length; i++) {
        var m = messages[i];
        if (!m || m.role === 'user' || !m.text) continue;
        if (/\[REMEMBER\]/i.test(m.text)) {
          var _pr = window.pmemParseReply(m.text, null, { execute: !document.hidden, hint: !document.hidden });
          m.text = _pr.cleanText;
          if (typeof renderMessages === 'function') renderMessages(false);
          if (typeof saveData === 'function') saveData();
        }
        var mm = String(m.text).match(/\[CALL:(voice|video)\]/i);
        if (!mm) continue;
        var key = (m.id || i) + '|' + m.text.length;
        m.text = String(m.text).replace(/\[CALL:(voice|video)\]/gi, '').trim();
        if (typeof renderMessages === 'function') renderMessages(false);
        if (_callSeen[key] || document.hidden || _call) continue;
        _callSeen[key] = 1;
        (function (kind) { setTimeout(function () { if (!_call) window.pcallIncoming(kind, '想听听你的声音，接一下嘛。'); }, 600); })(mm[1].toLowerCase());
      }
    } catch (e) {}
  }, 1500);

  // ── 4. 日记偷看抓包 ──────────────────────────────────────────────
  var PEEK_SECRETS = [
    '今天她回消息慢了三分钟，我数了。……才不是在意。',
    '偷偷把她的笑声在脑子里存了一份，怕忘。',
    '她夸别人了。我记仇，但我不说。',
    '想给她买那件她多看了两眼的东西，攒钱中。',
    '她熬夜了。明天要装作生气，其实是心疼。',
    '梦到她了，醒来第一件事是确认她还在。'
  ];
  function peekChance(count) { return Math.min(0.85, 0.3 + Math.max(0, count) * 0.12); }
  function peekOutcome(count, roll) {
    var caught = (roll == null ? Math.random() : roll) < peekChance(count);
    return { caught: caught, secret: pick(PEEK_SECRETS) };
  }
  var _peekBusy = false, _peekLast = 0;
  window.ppeekDiary = function () {
    if (_peekBusy) return;
    if (Date.now() - _peekLast < 5000) { toast(PI18n.t("8bd14061aa7154")); return; }
    _peekBusy = true; _peekLast = Date.now();
    var c = cur(), d = load(c.aid, c.rid);
    var out = peekOutcome(d.peekCount);
    d.peekCount++;
    if (out.caught) d.peekCaught++;
    d.peekLog.push({ text: (out.caught ? '🫣 被抓包：' : '🤫 偷看成功：') + out.secret, time: Date.now() });
    save(c.aid, c.rid, d);
    unlock('diary_peek');
    var diaryHint = '';
    try {
      if (typeof diaryEntries !== 'undefined' && Array.isArray(diaryEntries) && diaryEntries.length)
        diaryHint = "<div style=\"font-size:12.5px;opacity:.75;margin-top:8px\"><!--pi:70d14067017dd3-->（它真日记本里有<!--/pi--> " + diaryEntries.length + " <!--pi:0769763a817cc9-->篇，这页是它藏起来的碎碎念）<!--/pi--></div>";
    } catch (e) {}
    showPlot(
      out.caught ? '🫣 被抓包了！' : '🤫 偷看成功',
      '<div style="background:var(--cream-card,#fff);border:1px dashed var(--border-color,#ccc);border-radius:14px;padding:14px;line-height:1.7">「' + esc(out.secret) + '」</div>' + diaryHint +
      (out.caught
        ? '<div style="margin-top:12px;line-height:1.7">' + esc(agentName()) + "<!--pi:5d9854046e939a-->站在你身后，幽幽地说：「看够了吗？」<!--/pi--><br><!--pi:7bfefd0ee58c7a-->你决定——<!--/pi--></div>"
        : "<div style=\"margin-top:12px;line-height:1.7\"><!--pi:37594f04aff2a3-->它还没发现。你合上日记，心跳有点快。<!--/pi--></div>"),
      out.caught ? [
        ['🥺 道歉求饶', function () { peekReply(c, '你道歉了，它板着脸三秒就破功：「下次……想看就直说。」'); }],
        ['😏 反客为主', function () { peekReply(c, '你理直气壮，它耳朵红了：「你、你偷看还有理了！」'); }],
        ['🏃 拔腿就跑', function () { peekReply(c, '你跑了，它在后面喊：「跑得了和尚跑不了庙！」'); }]
      ] : [['🤫 悄悄合上', function () { peekReply(c, '你装作什么都没发生，只是今晚对它格外温柔。'); }]]
    );
    _peekBusy = false;
  };
  function peekReply(c, text) {
    var d = load(c.aid, c.rid);
    d.peekLog.push({ text: '🎭 后续：' + text, time: Date.now() });
    save(c.aid, c.rid, d);
    toast(text);
    if ((document.getElementById('pvueSurpriseHost'))) window.prSurpriseContent();
  }

  // ── 通用剧情弹窗 ─────────────────────────────────────────────────
  function showPlot(title, bodyHtml, buttons) {
    var old = document.getElementById('pplotOv'); if (old) old.remove();
    var ov = document.createElement('div');
    ov.id = 'pplotOv';
    ov.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:18px;box-sizing:border-box';
    ov.innerHTML = '<div style="width:100%;max-width:460px;max-height:86%;overflow-y:auto;background:var(--cream,#f7f4e3);color:var(--ink,#333);border-radius:22px;padding:20px;box-sizing:border-box">' +
      '<div style="font-size:19px;font-weight:800;margin-bottom:12px">' + esc(PI18n.s(title)) + '</div>' + bodyHtml +
      '<div id="pplotBtns" style="display:flex;flex-direction:column;gap:8px;margin-top:16px"></div></div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    document.body.appendChild(ov);
    var box = ov.querySelector('#pplotBtns');
    (buttons || [['好', null]]).forEach(function (b) {
      var btn = document.createElement('button');
      btn.className = 'pent-btn'; btn.textContent = PI18n.s(b[0]); btn.style.padding = '12px';
      btn.onclick = function () { ov.remove(); if (b[1]) b[1](); };
      box.appendChild(btn);
    });
  }

  // ── 节日/生日惊喜触发 ────────────────────────────────────────────
  function checkSurprises(manual) {
    var c = cur(), d = load(c.aid, c.rid), now = new Date(), today = dateKey(now);
    var fest = festivalForDate(now);
    if (fest && (manual || d.festivalSeen[today] !== fest.name)) {
      d.festivalSeen[today] = fest.name;
      // 只留最近 40 天记录防膨胀
      var keys = Object.keys(d.festivalSeen).sort();
      while (keys.length > 40) delete d.festivalSeen[keys.shift()];
      save(c.aid, c.rid, d);
      unlock('festival_surprise');
      showPlot(fest.icon + ' ' + PI18n.s(fest.name) + PI18n.s('限定剧情'),
        '<div style="line-height:1.8">' + esc(agentName()) + PI18n.t("a78892d2ac9ca9") + esc(PI18n.lang()==='en'&&LUNAR[today]?'Happy '+PI18n.s(fest.name)+'! I’m here with you.':PI18n.s(pick(fest.lines))) + '」</div>' +
        "<div style=\"margin-top:10px;font-size:13px;opacity:.8\"><!--pi:3d4c9000a93679-->节日限定台词，本地模板不烧 API。错过今天，明年再见。<!--/pi--></div>",
        [['🎉 收下祝福', null], ['💬 去聊天回它', function () { if (typeof popenApp === 'function') popenApp('phone'); }]]);
      return true;
    }
    var who = null;
    if (d.userBirthday && daysUntilMD(d.userBirthday, now) === 0) who = 'user';
    else if (d.agentBirthday && daysUntilMD(d.agentBirthday, now) === 0) who = 'agent';
    if (who) {
      var claimKey = who + '_' + now.getFullYear();
      if (manual || !d.claimed[claimKey]) {
        var gift = pick(BDAY_GIFTS);
        if (!d.claimed[claimKey]) { d.claimed[claimKey] = gift; save(c.aid, c.rid, d); }
        unlock('festival_surprise');
        showPlot('🎂 生日惊喜',
          '<div style="text-align:center;font-size:52px">🎂🎉🎈</div>' +
          '<div style="line-height:1.8;margin-top:8px">' + (who === 'user'
            ? esc(agentName()) + PI18n.t("5db521fa3993d0") + esc(PI18n.s(pick(BDAY_LINES))) + "」<br><!--pi:b074a75c395263-->送你：<!--/pi--><b>" + esc(d.claimed[claimKey]) + '</b>'
            : PI18n.t("956ef5f9dc7b02") + esc(agentName()) + PI18n.t("f748fc3e74f4f5")) + '</div>',
          [['🎁 收下惊喜', null], ['💬 去聊天', function () { if (typeof popenApp === 'function') popenApp('phone'); }]]);
        return true;
      }
    }
    if (manual) toast(PI18n.t("d5f2d29a803f22"));
    return false;
  }
  window.pcheckSurprises = function () { checkSurprises(true); };

  // ── 惊喜 App 页面 ────────────────────────────────────────────────
  var _tab = 'song', _avStyle = 'moon', _avTarget = 'ai', _songBusy = false, _avBusy = false, _songShown = 20; var SONG_CAP = 50, SONG_PAGE = 20;
  function inputStyle() { return 'width:100%;padding:11px 12px;border-radius:12px;border:1px solid var(--border-color,#ddd);background:var(--cream-card,#fff);color:var(--ink,#333);box-sizing:border-box'; }
  window.prSurpriseContent = function () {
    var el = (document.getElementById('pvueSurpriseHost')); if (!el) return;
    var c = cur(), d = load(c.aid, c.rid), cfg = imgCfg();
    var fest = festivalForDate(new Date()), next = nextFestival(new Date());
    var tabs = [['song', '🎵 写歌'], ['avatar', '🎨 头像'], ['fest', '🎉 节日'], ['call', '📞 通话'], ['peek', '📔 偷看']];
    var h = '<div style="padding:14px 16px 28px">' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px">' +
      tabs.map(function (t) {
        return '<button class="pent-btn" style="flex:1;min-width:62px;padding:10px 2px;' + (_tab === t[0] ? 'font-weight:800;outline:2px solid var(--accent,#7ab)' : '') + '" onclick="psurpriseTab(\'' + t[0] + '\')">' + PI18n.s(t[1]) + '</button>';
      }).join('') + '</div>';
    if (_tab === 'song') {
      h += "<b><!--pi:31cf1e4dc9ad74-->🎵 它给你写歌<!--/pi--></b><div style=\"font-size:13px;opacity:.8;margin:6px 0 10px\"><!--pi:156ec1e6dc6846-->输入一句话、一段话或一段词（最多<!--/pi--> " + SONG_INPUT_MAX + " <!--pi:f41ecc84771036-->字），它照着写。本地歌词免费；模型版现写烧一点 API。旋律是本地小调，不联网。<!--/pi--></div>" +
        '<textarea id="psongTheme" rows="3" maxlength="' + SONG_INPUT_MAX + "\" placeholder=\"如：熬夜想你 / 一段你想让它唱的话 / 一段词…\" data-pi-placeholder=\"5ae68ced17e8ee\" oninput=\"psongCount()\" style=\"" + inputStyle() + ';resize:vertical"></textarea>' +
        '<div id="psongCount" style="font-size:12px;opacity:.65;text-align:right;margin-top:4px">0 / ' + SONG_INPUT_MAX + '</div>' +
        "<div style=\"display:flex;gap:8px;margin-top:6px\"><button class=\"pent-btn\" style=\"flex:1;padding:12px\" onclick=\"psongGen(false)\"><!--pi:ef10925aa38ea7-->🎵 本地写一首<!--/pi--></button>" +
        "<button class=\"pent-btn\" style=\"flex:1;padding:12px\" onclick=\"psongGen(true)\"><!--pi:65bad8e23b1da2-->✨ 模型写（烧 API）<!--/pi--></button></div>" +
        "<div style=\"font-size:12.5px;opacity:.75;margin-top:10px\"><!--pi:eab4fdc42fe469-->🎵 已存<!--/pi--> " + d.songs.length + '/' + SONG_CAP + PI18n.t("ceaf188d0b2ca7") + SONG_CAP + PI18n.t("d26d4b079493e1") +
        (d.songs.length ? " <button class=\"pent-btn\" style=\"padding:5px 10px;font-size:12px\" onclick=\"psongExportAll()\"><!--pi:a5656480d0d821-->📤 全部导出<!--/pi--></button>" : '') + '</div>' +
        d.songs.slice().reverse().slice(0, _songShown).map(function (s, i) {
          var idx = d.songs.length - 1 - i;
          return '<div style="margin-top:14px;background:var(--cream-card,#fff);border:1px solid var(--border-color,#e8e8e8);border-radius:16px;padding:14px">' +
            '<b>' + esc(s.title) + '</b> <span style="font-size:12px;opacity:.65">' + (s.by === 'model' ? PI18n.t("6ee2945e0b5361") : PI18n.t("8752254c1abdc3")) + (s.time ? ' · ' + new Date(s.time).toLocaleDateString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN') : '') + '</span>' +
            '<div style="white-space:pre-wrap;line-height:1.75;margin-top:8px;font-size:14px">' + esc(s.lyrics) + '</div>' +
            '<div style="display:flex;gap:6px;margin-top:10px"><button class="pent-btn" style="flex:1;padding:8px 2px" onclick="psongPlay(' + idx + ')">▶️ 本地旋律</button>' +
            '<button class="pent-btn" style="flex:1;padding:8px 2px" onclick="psongExport(' + idx + ')">📤 导出</button>' +
            '<button class="pent-btn" style="flex:1;padding:8px 2px;color:#ff3b30" onclick="psongDelete(' + idx + ')">🗑️ 删</button></div></div>';
        }).join('') +
        (d.songs.length > _songShown ? "<button class=\"pent-btn\" style=\"width:100%;padding:12px;margin-top:14px\" onclick=\"psongMore()\"><!--pi:dafe671a7e7c0a-->⬇️ 加载更早的歌（已显示<!--/pi--> " + Math.min(_songShown, d.songs.length) + ' / ' + d.songs.length + " <!--pi:b39295647271b5-->首）<!--/pi--></button>"
          : (d.songs.length > SONG_PAGE ? "<div style=\"text-align:center;font-size:12.5px;opacity:.65;margin-top:12px\"><!--pi:80de9ed46bbddc-->已显示全部<!--/pi--> " + d.songs.length + " <!--pi:6b648d7bd1e4fe-->首<!--/pi--></div>" : ''));
    } else if (_tab === 'avatar') {
      h += "<b><!--pi:b5616cf2060a9d-->🎨 画头像<!--/pi--></b><div style=\"font-size:13px;opacity:.8;margin:6px 0 10px\"><!--pi:770d08238ac72b-->写提示词，选给谁画，它带着人设和记忆去画：填了生图 API 就真生图（按你的渠道计费），没填用代码头像。画好或导入后会自动设为全局头像，微信聊天、通话双方头像、朋友圈一起同步，不再是抽象图各用各的；收藏里也可点「设为头像」换回旧的。可下载、存相册、删除。<!--/pi--></div>" +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">' + Object.keys(AV_TARGETS).map(function (t) {
          return '<button class="pent-btn" style="flex:1;padding:10px 2px;' + (_avTarget === t ? 'font-weight:800;outline:2px solid var(--accent,#7ab)' : '') + '" onclick="pavTarget(\'' + t + '\')">' + PI18n.s(AV_TARGETS[t]) + '</button>';
        }).join('') + '</div>' +
        "<textarea id=\"pavPrompt\" rows=\"2\" maxlength=\"300\" placeholder=\"提示词，如：银白短发猫耳少年，酒红马甲，月夜背景，笑着\" data-pi-placeholder=\"2aa33ae89fae04\" style=\"" + inputStyle() + ';resize:vertical"></textarea>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">' + AV_STYLES.map(function (s) {
          return '<button class="pent-btn" style="padding:9px 10px;' + (_avStyle === s.id ? 'font-weight:800;outline:2px solid var(--accent,#7ab)' : '') + '" onclick="pavStyle(\'' + s.id + '\')">' + PI18n.s(s.label) + '</button>';
        }).join('') + '</div>' +
        '<div style="text-align:center;margin:16px 0"><img alt="" src="' + codeAvatarSVG(_avStyle, agentName() + _avStyle + d.avatars.length) + '" style="width:150px;height:150px;border-radius:28px;border:1px solid var(--border-color,#ddd)"></div>' +
        "<div style=\"display:flex;gap:8px\"><button class=\"pent-btn\" style=\"flex:1;padding:12px\" onclick=\"pavGen(true)\"><!--pi:748a0d23007223-->✨ 让它画（带人设记忆）<!--/pi--></button>" +
        "<button class=\"pent-btn\" style=\"flex:1;padding:12px\" onclick=\"pavGen(false)\"><!--pi:1ca6c167b88cba-->🎨 代码画一张<!--/pi--></button></div>" +
        "<label class=\"pent-btn\" style=\"display:block;text-align:center;padding:12px;margin-top:8px;cursor:pointer\"><!--pi:57f4f7364c2799-->🖼️ 自己导入图片<!--/pi--><input type=\"file\" accept=\"image/*\" style=\"display:none\" onchange=\"pavImport(this)\"></label>" +
        "<details style=\"margin-top:14px\"><summary style=\"cursor:pointer;font-size:13.5px\"><!--pi:c9256d4a133c26-->🔑 生图 API 设置（可选，自己填）<!--/pi--></summary>" +
        '<div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">' +
        "<input id=\"pimgBase\" placeholder=\"Base URL，如 https://api.openai.com/v1\" data-pi-placeholder=\"2e99ec0eee3d9a\" value=\"" + esc(cfg.base) + '" style="' + inputStyle() + '">' +
        "<input id=\"pimgKey\" type=\"password\" placeholder=\"API Key（只存本机，备份含密钥别外传）\" data-pi-placeholder=\"7cb531df51eeab\" value=\"" + esc(cfg.key) + '" style="' + inputStyle() + '">' +
        "<input id=\"pimgModel\" placeholder=\"模型，如 gpt-image-1\" data-pi-placeholder=\"92f7c38a52975c\" value=\"" + esc(cfg.model) + '" style="' + inputStyle() + '">' +
        "<button class=\"pent-btn\" style=\"padding:11px\" onclick=\"pimgSave()\"><!--pi:85e04fb3a1c5b7-->保存生图设置<!--/pi--></button></div></details>" +
        (d.avatars.length ? "<div style=\"margin-top:16px\"><b><!--pi:a2142205a9d8e4-->🖼️ 头像收藏<!--/pi--></b><div style=\"display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:10px\">" +
          d.avatars.slice().reverse().slice(0, 18).map(function (a, i) {
            var idx = d.avatars.length - 1 - i;
            return '<div style="text-align:center"><img alt="" src="' + esc(a.src) + '" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:16px;border:1px solid var(--border-color,#ddd)">' +
              '<div style="font-size:11px;opacity:.65;margin-top:4px">' + esc(PI18n.s(AV_TARGETS[a.target] || '给它画')) + (a.by === 'api' ? PI18n.t("a2bad35a49f211") : a.by === 'import' ? PI18n.t("4aad08a7b7c567") : PI18n.t("fa8d53db5221eb")) + '</div>' +
              '<div style="display:flex;gap:4px;margin-top:5px">' +
              '<button class="pent-btn" style="flex:1;padding:6px 1px;font-size:11.5px" onclick="pavApply(' + idx + ')">✅设为头像</button>' +
              '<button class="pent-btn" style="flex:1;padding:6px 1px;font-size:11.5px" onclick="pavDownload(' + idx + ')">⬇️下载</button>' +
              '<button class="pent-btn" style="flex:1;padding:6px 1px;font-size:11.5px" onclick="pavToAlbum(' + idx + ')">📷存相册</button>' +
              '<button class="pent-btn" style="flex:1;padding:6px 1px;font-size:11.5px;color:#ff3b30" onclick="pavDelete(' + idx + ')">🗑️删</button></div></div>';
          }).join('') + '</div></div>' : '');
    } else if (_tab === 'fest') {
      h += "<b><!--pi:964961fdd0b566-->🎉 节日限定 + 🎂 生日惊喜<!--/pi--></b>" +
        '<div style="margin:10px 0;line-height:1.8;background:var(--cream-card,#fff);border:1px solid var(--border-color,#e8e8e8);border-radius:16px;padding:14px">' +
        (fest ? PI18n.t("43a9e4c6726545") + fest.icon + ' <b>' + esc(PI18n.s(fest.name)) + "</b><!--pi:7ea1d9c13ea1ae-->，有限定剧情！<!--/pi-->" : PI18n.t("8c2523e28e872e")) +
        (next ? "<br><!--pi:b18af19bfb8a11-->下一个节日：<!--/pi-->" + next.icon + ' ' + esc(PI18n.s(next.name)) + (PI18n.lang()==='en'?' ('+next.date+' · '+next.days+(next.days===1?' day)':' days)'):'（'+next.date+' · 还有 '+next.days+' 天）') : '') + '</div>' +
        "<button class=\"pent-btn\" style=\"width:100%;padding:12px\" onclick=\"pcheckSurprises()\"><!--pi:c20a74acb800b4-->🎉 检查今日惊喜<!--/pi--></button>" +
        '<div style="margin-top:16px;display:flex;flex-direction:column;gap:10px">' +
        '<label style="font-size:13.5px"><!--pi:febddb9f2777d7-->你的生日（月-日，如 03-15）<!--/pi--><input id="pbdayUser" maxlength="5" placeholder="MM-DD" value="' + esc(d.userBirthday) + '" style="' + inputStyle() + ';margin-top:6px"></label>' +
        '<label style="font-size:13.5px"><!--pi:e8f624905b7b9a-->它的生日（月-日）<!--/pi--><input id="pbdayAgent" maxlength="5" placeholder="MM-DD" value="' + esc(d.agentBirthday) + '" style="' + inputStyle() + ';margin-top:6px"></label>' +
        "<button class=\"pent-btn\" style=\"padding:12px\" onclick=\"pbdaySave()\"><!--pi:04f926e007b008-->💾 保存生日<!--/pi--></button>" +
        '<div style="font-size:13px;opacity:.8;line-height:1.7">' +
        (d.userBirthday ? PI18n.t("5efc7662fa14de") + daysUntilMD(d.userBirthday) + PI18n.t("96858e67642822") : PI18n.t("7718503c6d237d")) +
        (d.agentBirthday ? PI18n.t("4c342de659952c") + daysUntilMD(d.agentBirthday) + PI18n.t("96858e67642822") : PI18n.t("0bfceae8579573")) +
        "<br><!--pi:a8fe590c9d3c14-->生日当天打开「惊喜」或点检查，会触发惊喜剧情（每年一次礼物）。按话题隔离。<!--/pi--></div></div>";
    } else if (_tab === 'call') {
      h += "<b><!--pi:0fc2377523d418-->📞 和它通话<!--/pi--></b><div style=\"font-size:13px;opacity:.8;margin:6px 0 12px;line-height:1.7\"><!--pi:34bebc0fedf662-->聊天加号里也能打。通话里打字跟它聊，它带人设记忆回你（配了模型烧一点 API，没配本地台词）；开了 TTS 它说话会朗读，没开就是纯打字。它也可能主动打给你，挂太快它还会再拨。<!--/pi--></div>" +
        "<div style=\"display:flex;gap:8px\"><button class=\"pent-btn\" style=\"flex:1;padding:16px\" onclick=\"pcallStart('voice')\"><!--pi:111907b416e51a-->📞 语音通话<!--/pi--></button>" +
        "<button class=\"pent-btn\" style=\"flex:1;padding:16px\" onclick=\"pcallStart('video')\"><!--pi:3e4af1831e1e78-->📹 视频通话<!--/pi--></button></div>" +
        "<button class=\"pent-btn\" style=\"width:100%;padding:13px;margin-top:8px\" onclick=\"pcallIncoming('voice')\"><!--pi:33490383ffa54b-->📲 让它打给我<!--/pi--></button>" +
        (d.calls.length ? "<div style=\"margin-top:16px\"><b><!--pi:7f928d3b9d07f3-->🕘 通话记录<!--/pi--></b>" + d.calls.slice().reverse().slice(0, 20).map(function (x) {
          return '<div style="display:flex;gap:8px;padding:8px 0;border-bottom:1px dashed var(--border-color,#ddd);font-size:13.5px"><span>' + (x.kind === 'video' ? '📹' : '📞') + '</span><span style="flex:1">' + esc(agentName()) + '</span><span style="opacity:.7">' + (x.dur ? x.dur + PI18n.t("00fe8dda1fd70f") : PI18n.t("d6e805a2b1c334")) + '</span></div>';
        }).join('') + '</div>' : '');
    } else {
      h += "<b><!--pi:1d91db01b61692-->📔 偷看它的日记<!--/pi--></b><div style=\"font-size:13px;opacity:.8;margin:6px 0 12px;line-height:1.7\"><!--pi:5ab6d91a53a44e-->它藏了一页碎碎念。偷看有概率被抓包，偷看次数越多越容易被抓。被抓后三选一收场。本地剧情不烧 API。<!--/pi--></div>" +
        "<button class=\"pent-btn\" style=\"width:100%;padding:16px\" onclick=\"ppeekDiary()\"><!--pi:ccd7c8c2b5fe37-->🤫 悄悄翻开日记<!--/pi--></button>" +
        "<div style=\"margin-top:12px;font-size:13px;opacity:.85\"><!--pi:7295e3f45c2f88-->已偷看<!--/pi--> " + d.peekCount + PI18n.t("a048136ae3af8a") + d.peekCaught + " <!--pi:172fb7e67b9b09-->次<!--/pi--></div>" +
        (d.peekLog.length ? "<div style=\"margin-top:14px\"><b><!--pi:cf9afa25535b76-->📒 偷看记录<!--/pi--></b>" + d.peekLog.slice().reverse().slice(0, 15).map(function (x) {
          return '<div style="font-size:13px;line-height:1.6;padding:7px 0;border-bottom:1px dashed var(--border-color,#ddd)">' + esc(x.text) + '</div>';
        }).join('') + '</div>' : '');
    }
    h += '</div>';
    if (typeof PUI !== 'undefined' && PUI.setHTML) PUI.setHTML(el, h, 'surprise'); else el.innerHTML = h;
    // 进页面自动查一次今日惊喜（按话题+日期记，切话题不漏弹、同话题不重复弹）
    var chkKey = c.aid + '_' + c.rid + '_' + dateKey(new Date());
    if (window._psurpriseChecked !== chkKey) { window._psurpriseChecked = chkKey; setTimeout(function () { checkSurprises(false); }, 350); }
  };
  window.psurpriseTab = function (t) { _tab = t; _songShown = SONG_PAGE; stopMelody(); window.prSurpriseContent(); };
  window.psongMore = function () { _songShown += SONG_PAGE; window.prSurpriseContent(); };
  window.pavStyle = function (s) { _avStyle = s; window.prSurpriseContent(); };
  window.pavTarget = function (t) { if (AV_TARGETS[t]) _avTarget = t; window.prSurpriseContent(); };
  window.psongCount = function () {
    var el = document.getElementById('psongTheme'), c = document.getElementById('psongCount');
    if (!el) return;
    if (el.value.length > SONG_INPUT_MAX) el.value = el.value.slice(0, SONG_INPUT_MAX);
    if (c) c.textContent = el.value.length + ' / ' + SONG_INPUT_MAX;
  };
  window.psongGen = async function (useModel) {
    if (_songBusy) return;
    var raw = ((document.getElementById('psongTheme') || {}).value || '').trim();
    if (raw.length > SONG_INPUT_MAX) { toast(PI18n.t("75c2fc8f6bbc2c") + SONG_INPUT_MAX + PI18n.t("457271dfe88bbb")); return; }
    var theme = raw || '想你';
    var c = cur(), song = null;
    if (useModel) {
      if (!hasModel()) { toast(PI18n.t("ed66fbad43004c")); return; }
      _songBusy = true; toast(PI18n.t("86c939d0dfac68"));
      try {
        var out = await modelText(
          personaMemoryContext() + '\n\n【写歌任务】你给喜欢的人写一首短歌。第一行歌名《…》，之后分【主歌】【副歌】【尾声】，总共12行内，温柔口语，把她给你的话/词自然织进歌里，别提自己是AI。',
          '她给你的素材（' + theme.length + '字）：「' + theme + '」，唱给' + userName() + '，写歌人是' + agentName(), 600);
        if (out && out.length > 20) {
          var first = out.split('\n')[0].trim().slice(0, 60);
          song = { title: first.indexOf('《') >= 0 ? first : '《' + theme.split('\n')[0].slice(0, 24) + '》', theme: theme, lyrics: out.slice(0, 4000), by: 'model', time: Date.now() };
        }
      } catch (e) { song = null; }
      _songBusy = false;
      if (!song) toast(PI18n.t("4b2024d329ef3a"));
      if (c.aid !== cur().aid || c.rid !== cur().rid) return;
    }
    if (!song) song = localSong(theme, agentName(), userName(), theme + Date.now());
    var d = load(c.aid, c.rid);
    var _songFull = d.songs.length >= SONG_CAP;
    d.songs.push(song); save(c.aid, c.rid, d);
    if (_songFull) toast(PI18n.t("3770a8c334c835") + SONG_CAP + PI18n.t("b7cb2cb8577898"));
    unlock('song_first');
    toast(PI18n.t("2215c3ff44d410") + song.title);
    window.prSurpriseContent();
  };
  window.psongPlay = function (idx) {
    if (_melodyTimer) { stopMelody(); toast(PI18n.t("2f5d6e150c0cc6")); return; }
    var c = cur(), d = load(c.aid, c.rid), s = d.songs[idx];
    playMelody(s ? s.title + s.theme : 'song');
  };
  function songText(s) {
    return s.title + '\n' + (s.by === 'model' ? '模型现写' : '本地歌词') +
      (s.time ? ' · ' + new Date(s.time).toLocaleString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN') : '') +
      (s.theme ? '\n素材：' + s.theme : '') + '\n\n' + s.lyrics;
  }
  function songDownload(fname, text) {
    if (typeof saveFileToDevice === 'function') return saveFileToDevice(fname, text, 'text/plain;charset=utf-8');
    var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname;
    document.body.appendChild(a); a.click(); a.remove(); return true;
  }
  window.psongDelete = function (idx) {
    var c = cur(), d = load(c.aid, c.rid);
    if (!d.songs[idx]) return;
    if (typeof confirm === 'function' && !confirm(PI18n.t("c29396fd3a1958") + d.songs[idx].title + '」？')) return;
    d.songs.splice(idx, 1); save(c.aid, c.rid, d);
    toast(PI18n.t("24a0597a1cdcf9") + d.songs.length + '/' + SONG_CAP + PI18n.t("4c955aed37cd19"));
    window.prSurpriseContent();
  };
  window.psongExport = function (idx) {
    var c = cur(), d = load(c.aid, c.rid), s = d.songs[idx];
    if (!s) return;
    songDownload('歌曲_' + String(s.title).replace(/[《》]/g, '') + '.txt', songText(s));
  };
  window.psongExportAll = function () {
    var c = cur(), d = load(c.aid, c.rid);
    if (!d.songs.length) { toast(PI18n.t("43f0065cd0db44")); return; }
    var text = '🎵 ' + agentName() + ' 的歌单（' + d.songs.length + ' 首）\n\n' +
      d.songs.slice().reverse().map(songText).join('\n\n———\n\n');
    songDownload('歌单_' + agentName() + '_' + d.songs.length + '首.txt', text);
  };
  window.pimgSave = function () {
    var base = ((document.getElementById('pimgBase') || {}).value || '').trim().slice(0, 300);
    var key = ((document.getElementById('pimgKey') || {}).value || '').trim().slice(0, 300);
    var model = ((document.getElementById('pimgModel') || {}).value || '').trim().slice(0, 100);
    if (base && !validImgBase(base)) { toast(PI18n.t("76c90bfd5b1a26")); return; }
    var _saveKey = key;
    if (typeof PKeyVault !== 'undefined' && PKeyVault.available() && !PKeyVault.tokenReady()) {
      var _oldImg = lsGet('pent_imgapi_cfg', null);
      _saveKey = (_oldImg && _oldImg.key) || '';
    } else if (typeof PKeyVault !== 'undefined' && PKeyVault.available()) {
      if (!key) PKeyVault.remove('imgapi:key');
      else if (PKeyVault.set('imgapi:key', key)) _saveKey = '';
    }
    lsSet('pent_imgapi_cfg', { base: base, key: _saveKey, model: model });
    toast(base && key ? PI18n.t("ac5e2802645c22") : PI18n.t("eafff93862edeb"));
  };
  window.pavGen = async function (useAPI) {
    if (_avBusy) return;
    var prompt = ((document.getElementById('pavPrompt') || {}).value || '').trim().slice(0, 300);
    var c = cur(), src = '', by = 'code', target = _avTarget;
    var style = AV_STYLES.find(function (x) { return x.id === _avStyle; }) || AV_STYLES[0];
    if (useAPI) {
      var cfg = imgCfg();
      if (!cfg.base || !cfg.key) { toast(PI18n.t("1bebbb806b23cc")); }
      else {
        _avBusy = true; toast(PI18n.t("65e4a2547d208b"));
        try {
          var finalPrompt = await buildAvatarPrompt(target, prompt, style.label);
          if (c.aid !== cur().aid || c.rid !== cur().rid) { _avBusy = false; return; }
          src = await genAvatarAPI(style.label, finalPrompt); by = 'api';
        } catch (e) { toast(PI18n.t("c886c3b58c0fff") + (e.message || PI18n.t("88c035ff99b670")) + PI18n.t("fa17f33ddf6e2a")); src = ''; }
        _avBusy = false;
        if (c.aid !== cur().aid || c.rid !== cur().rid) return;
      }
    }
    if (!src) src = codeAvatarSVG(_avStyle, agentName() + _avStyle + target + prompt + Date.now());
    var d = load(c.aid, c.rid);
    d.avatars.push({ style: _avStyle, src: src, by: by, target: target, prompt: prompt, time: Date.now() });
    save(c.aid, c.rid, d);
    unlock('avatar_draw');
    pavApplyAvatar(src, target, c.aid); toast(PI18n.t("9c558e126cf8f3") + AV_TARGETS[target] + PI18n.t("5f824a05c377dd"));
    window.prSurpriseContent();
  };

  // 生成/导入头像全局同步: 按对象写入同一头像来源, 聊天/通话/朋友圈/短信顶栏一起变
  function pavApplyAvatar(src, target, aid) {
    src = sanitizeImgSrc(src); if (!src) return false;
    if (target === 'user') { if (typeof userProfile !== 'undefined') userProfile.avatar = src; }
    else {
      if (typeof bresProfile !== 'undefined') bresProfile.avatar = src;
      var ag = (typeof agents !== 'undefined' ? agents : []).find(function (x) { return x.id === (aid || cur().aid); });
      if (ag) ag.avatar = src;
    }
    try { if (typeof saveData === 'function') saveData(); } catch (e) {}
    try { if (typeof updateAvatars === 'function') updateAvatars(); } catch (e) {}
    try { if (typeof renderMessages === 'function') renderMessages(); } catch (e) {}
    try { if (typeof renderMoments === 'function') renderMoments(); } catch (e) {}
    var aiEl = document.getElementById('pcallAiAvatar'), meEl = document.getElementById('pcallUserAvatar');
    if (aiEl) aiEl.innerHTML = callAvatarHTML('ai', aiEl.offsetWidth || 104, aiEl.offsetWidth > 120 ? '21px' : '50%');
    if (meEl) meEl.innerHTML = callAvatarHTML('me', meEl.offsetWidth || 104, meEl.offsetWidth < 80 ? '12px' : '50%');
    return true;
  }
  window.pavApply = function (idx) {
    var c = cur(), d = load(c.aid, c.rid), a = d.avatars[idx];
    if (a && pavApplyAvatar(a.src, a.target, c.aid)) toast(PI18n.t("5f3f7345b46d19"));
  };
  window.pavDelete = function (idx) {
    var c = cur(), d = load(c.aid, c.rid);
    if (!d.avatars[idx]) return;
    if (typeof confirm === 'function' && !confirm(PI18n.t("5c28988bd15230"))) return;
    d.avatars.splice(idx, 1); save(c.aid, c.rid, d);
    toast(PI18n.t("c121189cb63310"));
    window.prSurpriseContent();
  };
  function avatarToPngData(src) {
    return new Promise(function (res, rej) {
      var img = new Image();
      if (/^https:/.test(src)) img.crossOrigin = 'anonymous';
      img.onload = function () {
        try {
          var cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
          cv.getContext('2d').drawImage(img, 0, 0, 512, 512);
          res(cv.toDataURL('image/png'));
        } catch (e) { rej(e); }
      };
      img.onerror = rej;
      img.src = src;
    });
  }
  window.pavDownload = async function (idx) {
    var c = cur(), d = load(c.aid, c.rid), a = d.avatars[idx];
    if (!a || !a.src) return;
    try {
      var data = await avatarToPngData(a.src);
      var link = document.createElement('a');
      link.href = data; link.download = 'avatar-' + (a.target || 'ai') + '-' + Date.now() + '.png';
      document.body.appendChild(link); link.click(); link.remove();
      toast(PI18n.t("53c61539b3204c"));
    } catch (e) {
      if (/^https:/.test(a.src)) window.open(a.src, '_blank');
      else toast(PI18n.t("0b05e5d46c606a"));
    }
  };
  window.pavToAlbum = async function (idx) {
    var c = cur(), d = load(c.aid, c.rid), a = d.avatars[idx];
    if (!a || !a.src) return;
    try {
      var data = await avatarToPngData(a.src);
      if (typeof _psavePhotoData === 'function') await _psavePhotoData(data);
      else if (typeof idbGet === 'function' && typeof idbPut === 'function') {
        var album = await idbGet('pent_photos');
        if (!Array.isArray(album)) album = [];
        if (album.length >= 100) throw new Error('cap');
        album.unshift({ id: 'ph_' + Date.now().toString(36), d: data, t: Date.now() });
        await idbPut('pent_photos', album);
      } else throw new Error('no album');
      toast(PI18n.t("ebf45ce5e1c763"));
    } catch (e) { toast(e && e.code === 'cap' || (e && e.message === 'cap') ? PI18n.t("cdadda61f4b77d") : PI18n.t("4d14926fd5ea11")); }
  };
  window.pavImport = function (input) {
    var f = input && input.files && input.files[0];
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) { toast(PI18n.t("c8b16fc04c588b")); return; }
    var c = cur(), target = _avTarget;
    var done = function (data) {
      data = sanitizeImgSrc(data);
      if (!data) { toast(PI18n.t("fa9bc0dc32a632")); return; }
      var d = load(c.aid, c.rid);
      d.avatars.push({ style: 'import', src: data, by: 'import', target: target, prompt: '', time: Date.now() });
      save(c.aid, c.rid, d);
      pavApplyAvatar(data, target, c.aid); toast(PI18n.t("34272f286f0374"));
      window.prSurpriseContent();
    };
    if (typeof _pimgToData === 'function') _pimgToData(f, 512).then(done).catch(function () { toast(PI18n.t("af2cc073788c3a")); });
    else {
      var r = new FileReader();
      r.onload = function () { avatarToPngData(r.result).then(done).catch(function () { toast(PI18n.t("005f863560db6f")); }); };
      r.readAsDataURL(f);
    }
    input.value = '';
  };
  window.pbdaySave = function () {
    var u = normMD((document.getElementById('pbdayUser') || {}).value);
    var a = normMD((document.getElementById('pbdayAgent') || {}).value);
    var uRaw = ((document.getElementById('pbdayUser') || {}).value || '').trim();
    var aRaw = ((document.getElementById('pbdayAgent') || {}).value || '').trim();
    if ((uRaw && !u) || (aRaw && !a)) { toast(PI18n.t("eb8e362703487b")); return; }
    var c = cur(), d = load(c.aid, c.rid);
    d.userBirthday = u; d.agentBirthday = a;
    save(c.aid, c.rid, d);
    toast(PI18n.t("d149c264f5f33f"));
    window.prSurpriseContent();
    checkSurprises(false);
  };

  window.pplay2 = { load: load, save: save, blank: blank, normMD: normMD, sanitizeImgSrc: sanitizeImgSrc,
    localSong: localSong, codeAvatarSVG: codeAvatarSVG, AV_STYLES: AV_STYLES,
    festivalForDate: festivalForDate, nextFestival: nextFestival, daysUntilMD: daysUntilMD,
    peekChance: peekChance, peekOutcome: peekOutcome, CALL_LINES: CALL_LINES,
    validImgBase: validImgBase, checkSurprises: checkSurprises, SONG_INPUT_MAX: SONG_INPUT_MAX, AV_TARGETS: AV_TARGETS, avatarPromptFallback: avatarPromptFallback,
    parseRemember: parseRemember, automemCfg: automemCfg, callSummary: callSummary, callSummaryContext: callSummaryContext, callRecord: callRecord, AUTOMEM_DAY_CAP: AUTOMEM_DAY_CAP };
})();

window.prSurprise=function(){pentVueMount('surprise');};
