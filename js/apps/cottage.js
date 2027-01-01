// ===== js/apps/cottage.js — 「小屋」像素小屋 App =====
// 双像素小人（user 用户操控 / AI 自己活动）、6 个房间+小花园、捏人换装、
// 小屋内聊天框与主聊天同一份记录（房间→话题隔离）、头顶气泡、
// AI 操控双开关（后台/进小屋，默认关，本地规则不烧 API）、后台活动日志。
// 像素素材全部代码画（canvas 矩形），不生成图片、不烧额度。
(function () {
  'use strict';

  var W = 360, H = 264, FLOOR_Y = 96;
  var ROOMS = [
    { id: 'living',  name: '客厅', wall: '#f7ecd4', floor: '#b9854f', furn: [
      { id: 'sofa', label: '沙发', x: 28,  y: 150, w: 92, h: 40, act: '在沙发上瘫着', bubble: '好软～' },
      { id: 'tv',   label: '电视', x: 150, y: 118, w: 76, h: 46, act: '看电视', bubble: '这集我看过！' },
      { id: 'shelf',label: '书架', x: 262, y: 112, w: 62, h: 78, act: '在书架前翻书', bubble: '这本不错' } ] },
    { id: 'bed',     name: '卧室', wall: '#f4ecdc', floor: '#a87a52', furn: [
      { id: 'bed',  label: '床',   x: 24,  y: 148, w: 118, h: 48, act: '躺床上小憩', bubble: 'Zzz…' },
      { id: 'desk', label: '书桌', x: 196, y: 140, w: 84, h: 44, act: '在书桌前写东西', bubble: '灵感来了' },
      { id: 'ward', label: '衣柜', x: 298, y: 108, w: 48, h: 84, act: '在衣柜前挑衣服', bubble: '穿哪件呢', dress: true } ] },
    { id: 'kitchen', name: '厨房', wall: '#f8eed6', floor: '#bd8a52', furn: [
      { id: 'stove', label: '灶台', x: 30,  y: 132, w: 84, h: 56, act: '在灶台前做饭', bubble: '好香～' },
      { id: 'table', label: '餐桌', x: 150, y: 156, w: 96, h: 40, act: '在餐桌吃饭', bubble: '开饭啦' },
      { id: 'fridge',label: '冰箱', x: 286, y: 110, w: 52, h: 82, act: '翻冰箱找吃的', bubble: '有布丁！' } ] },
    { id: 'bath',    name: '浴室', wall: '#f2eee0', floor: '#9c7a54', furn: [
      { id: 'tub',  label: '浴缸', x: 26,  y: 152, w: 128, h: 44, act: '泡澡', bubble: '好舒服～' },
      { id: 'sink', label: '洗手台', x: 196, y: 136, w: 76, h: 50, act: '在洗手台洗漱', bubble: '刷刷牙' },
      { id: 'mirror',label: '镜子', x: 300, y: 108, w: 42, h: 66, act: '照镜子', bubble: '嗯，好看', dress: true } ] },
    { id: 'wc',      name: '厕所', wall: '#f4efdd', floor: '#a37c50', furn: [
      { id: 'toilet', label: '马桶', x: 60,  y: 142, w: 56, h: 54, act: '上厕所', bubble: '…' },
      { id: 'wsink',  label: '洗手池', x: 190, y: 136, w: 76, h: 50, act: '洗手', bubble: '洗干净啦' },
      { id: 'plant',  label: '绿植', x: 300, y: 140, w: 40, h: 56, act: '给绿植浇水', bubble: '长高高' } ] },
    { id: 'garden',  name: '小花园', wall: '#bfe3f5', floor: '#8fca7a', garden: true, furn: [
      { id: 'bench', label: '长椅', x: 262, y: 196, w: 78, h: 30, act: '在长椅上晒太阳', bubble: '暖洋洋' } ] }
  ];
  var CROPS = [
    { id: 'tomato', name: '番茄', color: '#e05252', mins: 3 },
    { id: 'carrot', name: '胡萝卜', color: '#f08c3a', mins: 2 },
    { id: 'flower', name: '向日葵', color: '#f5c542', mins: 4 },
    { id: 'berry', name: '草莓', color: '#e56b9a', mins: 5 }
  ];
  var GENDERS = ['女生', '男生', '随便'];
  var HAIRS = ['短发', '长发', '双马尾', '丸子头', '猫耳', '高马尾', '碎短发', '卷发'];
  var FACES = ['普通', '笑眼', '腮红', '眼镜', '星星眼', '困困眼'];
  var CLOTHS = ['卫衣', '衬衫', '裙子', '睡衣', '背带裤', '西装', '运动装', '毛衣'];
  var ACCS = ['无饰品', '蝴蝶结', '帽子', '耳机', '花环'];
  var SKINS = ['#ffe3c9', '#ffd2a8', '#e8b088', '#c98a5e', '#fff0e0'];
  var LOG_MAX = 50;
  var STYLES = [
    { name: '原木小屋', wall: null, floor: null, accent: '#7ab648', decor: 'none' },
    { name: '奶油粉', wall: '#f9eee3', floor: '#c08a63', accent: '#e56b9a', decor: 'hearts' },
    { name: '森系绿', wall: '#f3efdc', floor: '#a87f4e', accent: '#4a8a3a', decor: 'leaves' },
    { name: '星夜蓝', wall: '#efe9dc', floor: '#8f6f4f', accent: '#5b8def', decor: 'stars' },
    { name: '樱桃红', wall: '#f9eee0', floor: '#b57a52', accent: '#d94f4f', decor: 'cherries' },
    { name: '抹茶奶盖', wall: '#f4f0da', floor: '#ab8450', accent: '#7a9a3a', decor: 'leaves' }
  ];
  var COLORS = ['#5b8def', '#e56b9a', '#7ab648', '#f0a13a', '#9a6bd8', '#e05252', '#4aa8a2', '#f2f2f2', '#3a3a4a', '#c9a86a'];
  var HAIR_COLORS = ['#3a2e28', '#e8e8f0', '#f5c542', '#e56b9a', '#5b8def', '#7ab648', '#c96a3a', '#9a6bd8'];
  var AI_LINES = ['今天小屋真舒服', '你在干嘛呀', '花园的菜长高了', '想吃布丁', '陪我坐会儿嘛', '这件衣服好看吗', '嘿嘿', '要一起浇水吗'];
  var AI_REPLIES = ['嗯嗯，我在听～', '好呀好呀', '嘿嘿，被你发现了', '那我们一起吧', '真的吗？', '我也这么觉得', '陪你陪你', '说得对！'];

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function key() {
    var a = (typeof activeAgentId !== 'undefined' && activeAgentId) || 'default';
    var r = (typeof activeRoomId !== 'undefined' && activeRoomId) || 'default';
    return 'pent_cottage_' + a + '_' + r;
  }
  var _loadedKey = '';   // S 是从哪个键加载的；save 只写回它，防切话题后串写
  function defLook(ai) {
    return ai ? { gender: 2, hair: 4, hairColor: 1, face: 2, cloth: 0, clothColor: 0, acc: 0, skinIdx: 0 }
              : { gender: 0, hair: 1, hairColor: 0, face: 2, cloth: 2, clothColor: 1, acc: 1, skinIdx: 0 };
  }
  function clampIdx(v, len, def) {
    v = Math.floor(Number(v));
    return (isFinite(v) && v >= 0 && v < len) ? v : def;
  }
  function normLook(look, ai) {
    var d = defLook(ai), o = (look && typeof look === 'object') ? look : {};
    for (var k in d) if (o[k] === undefined) o[k] = d[k];
    if (o.skinIdx === undefined) o.skinIdx = Math.max(0, SKINS.indexOf(o.skin));
    // 损坏/旧版越界下标钳回合法范围，否则绘制取到 undefined 颜色、换装下拉对不上
    o.gender = clampIdx(o.gender, GENDERS.length, d.gender);
    o.hair = clampIdx(o.hair, HAIRS.length, d.hair);
    o.face = clampIdx(o.face, FACES.length, d.face);
    o.cloth = clampIdx(o.cloth, CLOTHS.length, d.cloth);
    o.acc = clampIdx(o.acc, ACCS.length, d.acc);
    o.skinIdx = clampIdx(o.skinIdx, SKINS.length, 0);
    o.hairColor = clampIdx(o.hairColor, HAIR_COLORS.length, d.hairColor);
    o.clothColor = clampIdx(o.clothColor, COLORS.length, d.clothColor);
    return o;
  }
  function skinOf(look) { return SKINS[look.skinIdx] || look.skin || SKINS[0]; }
  function defState() {
    return { userLook: defLook(false), aiLook: defLook(true), room: 'living', aiRoom: 'living',
      garden: [null, null, null, null, null, null], harvest: {}, affinity: 0,
      fgAI: false, bgAI: false, aiCfg: { freq: 'normal', scope: 'house', visit: true, furn: true, dress: true }, log: [], lastBg: Date.now(), lastBgAI: 0, seed: 0, style: 0, joyHidden: false,
      stats: { user: { energy: 80, mood: 75, full: 70 }, ai: { energy: 80, mood: 75, full: 70 } },
      tvCh: 0, statAt: Date.now() };
  }
  var S = null, cv = null, ctx = null, raf = 0, lastT = 0;
  var user = { x: 120, y: 216, tx: 120, ty: 216, dir: 1, walk: 0, bubble: '', bubbleUntil: 0, act: '' };
  var ai = { x: 230, y: 216, tx: 230, ty: 216, dir: -1, walk: 0, bubble: '', bubbleUntil: 0, act: '' };
  var joy = { x: 0, y: 0 };
  var aiNextAt = 0, panel = '', lastMsgId = '', sending = false;

  function load() {
    var d = defState();
    _loadedKey = key();
    try {
      var v = PStore.ls.getJSON(_loadedKey, null);
      if (v && typeof v === 'object') { for (var k in d) if (v[k] !== undefined) d[k] = v[k]; }
    } catch (e) {}
    if (!Array.isArray(d.garden) || d.garden.length !== 6) d.garden = [null, null, null, null, null, null];
    // 菜地条目逐个校验：crop 越界/at 非数字会在收获时崩
    d.garden = d.garden.map(function (g) {
      if (!g || typeof g !== 'object') return null;
      var crop = Math.floor(Number(g.crop)), at = Number(g.at);
      if (!isFinite(crop) || crop < 0 || crop >= CROPS.length || !isFinite(at) || at <= 0) return null;
      return { crop: crop, at: at, watered: g.watered === true };
    });
    if (!Array.isArray(d.log)) d.log = [];
    d.log = d.log.filter(function (e) { return e && isFinite(Number(e.t)) && typeof e.text === 'string'; })
      .slice(0, LOG_MAX);
    d.seed = clampIdx(d.seed, CROPS.length, 0);
    d.affinity = Math.max(0, Math.floor(Number(d.affinity)) || 0);
    d.tvCh = clampIdx(d.tvCh, TV_CHANNELS.length, 0);
    d.joyHidden = d.joyHidden === true; d.fgAI = d.fgAI === true; d.bgAI = d.bgAI === true;
    ['lastBg', 'lastBgAI', 'statAt'].forEach(function (k) {
      if (!isFinite(Number(d[k])) || Number(d[k]) < 0) d[k] = k === 'lastBgAI' ? 0 : Date.now();
    });
    var harv = {};
    if (d.harvest && typeof d.harvest === 'object') {
      CROPS.forEach(function (c) {
        var n = Math.floor(Number(d.harvest[c.id]));
        if (isFinite(n) && n > 0) harv[c.id] = n;
      });
    }
    d.harvest = harv;
    d.userLook = normLook(d.userLook, false); d.aiLook = normLook(d.aiLook, true);
    if (!(d.style >= 0 && d.style < STYLES.length)) d.style = 0;
    var dc = defState().aiCfg, oc = (d.aiCfg && typeof d.aiCfg === 'object') ? d.aiCfg : {};
    d.aiCfg = { freq: ['quiet', 'normal', 'lively'].indexOf(oc.freq) >= 0 ? oc.freq : dc.freq,
      scope: oc.scope === 'room' ? 'room' : 'house',
      visit: oc.visit !== false, furn: oc.furn !== false, dress: oc.dress !== false };
    if (!ROOMS.some(function (r) { return r.id === d.room; })) d.room = 'living';
    if (!ROOMS.some(function (r) { return r.id === d.aiRoom; })) d.aiRoom = 'living';
    if (!d.stats || !d.stats.user || !d.stats.ai) d.stats = defState().stats;
    ['user', 'ai'].forEach(function (w) {
      if (!d.stats[w] || typeof d.stats[w] !== 'object') d.stats[w] = { energy: 80, mood: 75, full: 70 };
      ['energy', 'mood', 'full'].forEach(function (k) {
        var n = Number(d.stats[w][k]);
        d.stats[w][k] = isFinite(n) ? Math.max(0, Math.min(100, n)) : 75;   // NaN 也要兜住
      });
    });
    S = d;
    return S;
  }
  function save() {
    if (S && Array.isArray(S.log)) S.log = S.log.slice(0, LOG_MAX);
    // 只写回加载时的键：小屋开着时切了话题，save 不能把这间小屋盖到别的话题上
    try { PStore.ls.setJSON(_loadedKey || key(), S); } catch (e) {}
  }
  function roomOf(id) { for (var i = 0; i < ROOMS.length; i++) if (ROOMS[i].id === id) return ROOMS[i]; return ROOMS[0]; }
  // AI 行为频率/边界（本地规则优先；模型开关关时不烧 API，频率只影响本地活动节奏，
  // 模型开时同时拉长/缩短后台模型调用间隔）。cfg 可传后台读到的原始 state。
  var AI_FREQ = {
    quiet:  { label: '安静', fgMin: 9000, fgVar: 6000, bgLocalMin: 30, bgModelMin: 60, bubble: 0.10, roam: 0.55 },
    normal: { label: '适中', fgMin: 4200, fgVar: 3800, bgLocalMin: 10, bgModelMin: 30, bubble: 0.22, roam: 1 },
    lively: { label: '活泼', fgMin: 2200, fgVar: 2000, bgLocalMin: 5,  bgModelMin: 15, bubble: 0.38, roam: 1.6 }
  };
  function aiCfgOf(st) {
    var c = (st && st.aiCfg && typeof st.aiCfg === 'object') ? st.aiCfg : {};
    return { freq: AI_FREQ[c.freq] ? c.freq : 'normal', scope: c.scope === 'room' ? 'room' : 'house',
      visit: c.visit !== false, furn: c.furn !== false, dress: c.dress !== false };
  }
  function aiFreqOf(st) { return AI_FREQ[aiCfgOf(st).freq]; }
  function aiName() { try { return getAgentName() || 'AI'; } catch (e) { return 'AI'; } }
  function logAdd(text) {
    S.log.unshift({ t: Date.now(), text: text });
    if (S.log.length > LOG_MAX) S.log = S.log.slice(0, LOG_MAX);
    save();
    var el = document.getElementById('pcotLog');
    if (el && panel === 'log') el.innerHTML = logHTML();
  }
  function bubble(who, text, ms) {
    who.bubble = String(text || '').slice(0, 60);
    who.bubbleUntil = Date.now() + (ms || 3600);
  }


  // ── 小人状态：体力/心情/饱腹（0-100），家具真交互改状态，时间流逝会衰减 ──
  var TV_CHANNELS = ['新闻台', '动画台', '美食台', '动物世界', '电影台'];
  var FURN_EFFECT = {
    sofa: { energy: 8, mood: 6 }, tv: { mood: 10 }, shelf: { mood: 8 },
    bed: { energy: 35, mood: 4 }, desk: { mood: 6 }, ward: { mood: 5 },
    stove: { full: 30, mood: 6 }, table: { full: 25, mood: 5 }, fridge: { full: 12 },
    tub: { energy: 12, mood: 14 }, sink: { mood: 4 }, mirror: { mood: 6 },
    toilet: { mood: 5 }, wsink: { mood: 3 }, plant: { mood: 7 }, bench: { energy: 6, mood: 10 }
  };
  function clampStat(v) { return Math.max(0, Math.min(100, Math.round(v))); }
  function statOf(who) { return who === user ? S.stats.user : S.stats.ai; }
  function applyEffect(who, eff) {
    var st = statOf(who);
    for (var k in eff) st[k] = clampStat(st[k] + eff[k]);
    refreshHead();
  }
  function decayStats() {
    if (!S) return;
    var now = Date.now(), hrs = (now - (S.statAt || now)) / 3600000;
    if (hrs < 0.05) return;
    S.statAt = now;
    ['user', 'ai'].forEach(function (w) {
      S.stats[w].energy = clampStat(S.stats[w].energy - hrs * 4);
      S.stats[w].full = clampStat(S.stats[w].full - hrs * 6);
      S.stats[w].mood = clampStat(S.stats[w].mood - hrs * 2);
    });
    save();
  }
  function statLine(who) {
    var st = statOf(who);
    if (st.energy < 25) return '好困…想睡觉';
    if (st.full < 25) return '肚子饿了…';
    if (st.mood < 30) return '有点闷闷的';
    if (st.mood > 85) return '今天心情超好！';
    return '';
  }
  // 天气联动：读真实天气缓存（pent_wx_ctx），无缓存不编、只按昼夜画。
  function wxKind() {
    try {
      var c = JSON.parse(PStore.ls.getRaw('pent_wx_ctx') || 'null');
      if (!c || !c.desc || Date.now() - (c.t || 0) > 6 * 3600000) return null;
      var d = String(c.desc), label=typeof pwxDisplayDesc==="function"?pwxDisplayDesc(c):(PI18n.lang()==="en"&&c.descEn?c.descEn:PI18n.s(d));
      if (/雨|雷|阵雨|暴雨/.test(d)) return { kind: 'rain', label: '🌧️ ' + label };
      if (/雪/.test(d)) return { kind: 'snow', label: '❄️ ' + label };
      if (/阴|多云|雾|霾/.test(d)) return { kind: 'cloud', label: '☁️ ' + label };
      if (/晴/.test(d)) return { kind: 'sun', label: '☀️ ' + label };
      return { kind: 'cloud', label: '🌤️ ' + label };
    } catch (e) { return null; }
  }
  function drawWxOutside(x0, y0, w, h, garden) {
    var wx = wxKind(); if (!wx) return;
    var t = Date.now() / 300;
    if (wx.kind === 'rain') {
      ctx.strokeStyle = 'rgba(120,170,220,.85)'; ctx.lineWidth = 2;
      for (var i = 0; i < 14; i++) {
        var rx = x0 + ((i * 37 + t * 30) % w), ry = y0 + ((i * 53 + t * 90) % h);
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 3, ry + 10); ctx.stroke();
      }
    } else if (wx.kind === 'snow') {
      ctx.fillStyle = 'rgba(255,255,255,.95)';
      for (var j = 0; j < 16; j++) {
        var sx2 = x0 + ((j * 41 + Math.sin(t + j) * 6 + w) % w), sy2 = y0 + ((j * 47 + t * 22) % h);
        ctx.fillRect(sx2, sy2, 3, 3);
      }
    } else if (wx.kind === 'cloud') {
      px(x0 + 4, y0 + 6, 34, 12, 'rgba(255,255,255,.92)');
      px(x0 + w - 40, y0 + 16, 32, 11, 'rgba(240,244,248,.9)');
    } else if (wx.kind === 'sun' && !garden) {
      px(x0 + w - 24, y0 + 4, 16, 16, '#f5c542'); px(x0 + w - 20, y0 + 8, 8, 8, '#ffd968');
    }
  }
  function dayPhase() {
    var h = new Date().getHours();
    if (h >= 6 && h < 9) return { name: '清晨', tint: 'rgba(255,190,120,.14)', sky: '#f7d9b0' };
    if (h >= 9 && h < 17) return { name: '白天', tint: '', sky: '#bfe3f5' };
    if (h >= 17 && h < 20) return { name: '黄昏', tint: 'rgba(240,140,80,.20)', sky: '#f2b183' };
    return { name: '夜晚', tint: 'rgba(24,32,72,.34)', sky: '#26325e' };
  }

  // ── 后台活动（本地规则，不烧 API；bgAI 开时才调模型） ──
  function localBgActivity(n) {
    var cfg = aiCfgOf(S), acts = [];
    ROOMS.forEach(function (r) {
      if (cfg.scope === 'room' && r.id !== S.aiRoom) return;
      if (cfg.furn) r.furn.forEach(function (f) { acts.push(aiName() + '在' + r.name + f.act); });
      else acts.push(aiName() + '在' + r.name + '溜达');
    });
    if (cfg.scope === 'house') acts.push(aiName() + '去小花园看了看菜');
    if (cfg.dress) acts.push(aiName() + '换了件衣服');
    acts.push(aiName() + '在小屋里哼歌');
    for (var i = 0; i < n; i++) logAdd(acts[Math.floor(Math.random() * acts.length)]);
    if (cfg.dress && Math.random() < 0.4) { S.aiLook.clothColor = Math.floor(Math.random() * COLORS.length); }
    S.stats.ai.mood = clampStat(S.stats.ai.mood + 4);
    if (cfg.scope === 'house') {
      var dest = ROOMS[Math.floor(Math.random() * ROOMS.length)].id;
      if (cfg.visit || dest !== S.room) S.aiRoom = dest; // 不串门：不主动挪到你所在房间
    }
  }
  function catchUp() {
    decayStats();
    var now = Date.now(), elapsed = now - (S.lastBg || now);
    var fr = aiFreqOf(S);
    if (elapsed > fr.bgLocalMin * 60000 && !S.bgAI) {
      localBgActivity(Math.min(3, Math.floor(elapsed / (30 * 60000)) + 1));
    }
    S.lastBg = now; save();
  }
  // 心跳桩调用（widgets.js）：本地规则推进日志；bgAI 开且到间隔才调模型。
  window.pcotBackgroundTick = function () {
    try {
      PStore.ls.keys('pent_cottage_').forEach(function (k) {
        var st = PStore.ls.getJSON(k, null);
        if (!st) return;
        var now = Date.now(), cfg = aiCfgOf(st), fr = AI_FREQ[cfg.freq];
        if (now - (st.lastBg || 0) < fr.bgLocalMin * 60000) return;
        if (st.bgAI) {
          if (now - (st.lastBgAI || 0) >= fr.bgModelMin * 60000 && typeof PLazy !== 'undefined') {
            st.lastBgAI = now; st.lastBg = now;
            try { PStore.ls.setJSON(k, st); } catch (e) {}
            PLazy.loadApp('paCottage').then(function () {
              if (typeof window.pcotBgModelAct === 'function') window.pcotBgModelAct(k);
            }).catch(function () {});
          }
          return;
        }
        st.log = Array.isArray(st.log) ? st.log : [];
        var pool = ROOMS.filter(function (x) { return cfg.scope === 'house' && (cfg.visit || x.id !== st.room); });
        var r = pool.length ? pool[Math.floor(Math.random() * pool.length)] : roomOf(st.aiRoom);
        var f = r.furn[Math.floor(Math.random() * r.furn.length)];
        st.log.unshift({ t: now, text: '（后台）它在' + r.name + (cfg.furn ? f.act : '溜达') });
        st.log = st.log.slice(0, LOG_MAX);
        st.aiRoom = r.id; st.lastBg = now;
        try { PStore.ls.setJSON(k, st); } catch (e) {}
      });
    } catch (e) {}
  };
  window.pcotBgModelAct = async function (k) {
    try {
      var st = PStore.ls.getJSON(k, null); if (!st || !st.bgAI) return;
      var cfg = aiCfgOf(st);
      var text = await pchatCompletion([
        { role: 'system', content: '你在像素小屋里生活，有卧室客厅浴室厕所厨房和小花园。用一句话描述你现在在小屋里做什么，像生活日志，不要解释。' +
          (cfg.scope === 'room' ? '你只能待在当前房间，不要去别的房间。' : '') +
          (!cfg.visit ? '不要主动去找用户串门。' : '') + (!cfg.furn ? '不要使用家具，只散步发呆。' : '') +
          (!cfg.dress ? '不要换衣服。' : '') },
        { role: 'user', content: '现在是' + new Date().toLocaleString('zh-CN') + '，你在小屋里做什么？' }
      ], { stream: false, temperature: 0.9, maxTokens: 80 });
      st = PStore.ls.getJSON(k, st);
      st.log = Array.isArray(st.log) ? st.log : [];
      st.log.unshift({ t: Date.now(), text: '（后台·AI）' + String(text || '').trim().slice(0, 80) });
      st.log = st.log.slice(0, LOG_MAX);
      PStore.ls.setJSON(k, st);
      if (typeof pnotify === 'function') pnotify({ title: PI18n.t("30a708a63032af"), text: String(text || '').trim().slice(0, 60), icon: '🏠', sys: true, target: 'paCottage' });
      if (S && k === (_loadedKey || key())) { S.log = st.log; var el = document.getElementById('pcotLog'); if (el && panel === 'log') el.innerHTML = logHTML(); }
    } catch (e) {}
  };

  // ── 像素绘制 ──
  function px(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  function drawFurn(f) {
    var x = f.x, y = f.y, w = f.w, h = f.h;
    ctx.save();
    switch (f.id) {
      case 'sofa': px(x, y + 10, w, h - 10, '#7ab648'); px(x, y, 14, h, '#679c3d'); px(x + w - 14, y, 14, h, '#679c3d'); px(x + 18, y + 14, 24, 16, '#f5c542'); px(x + 50, y + 14, 24, 16, '#e56b9a'); break;
      case 'tv': px(x, y, w, h, '#2e3440'); px(x + 5, y + 5, w - 10, h - 14, '#7ec8e3'); px(x + 12, y + 12, 18, 10, '#fff'); px(x + w / 2 - 14, y + h - 6, 28, 4, '#2e3440'); break;
      case 'shelf': px(x, y, w, h, '#8a5a33'); for (var i = 0; i < 3; i++) { px(x + 4, y + 8 + i * 24, w - 8, 3, '#6e4525'); for (var j = 0; j < 5; j++) px(x + 7 + j * 11, y + 12 + i * 24 - 8, 7, 16, COLORS[(i * 5 + j) % COLORS.length]); } break;
      case 'bed': px(x, y, 16, h, '#8a5a33'); px(x + 12, y + 12, w - 12, h - 12, '#e56b9a'); px(x + 16, y + 16, 30, 16, '#fff'); px(x + 12, y + 30, w - 12, 8, '#d14d82'); break;
      case 'desk': px(x, y + 16, w, 8, '#a06a3a'); px(x + 4, y + 24, 8, h - 24, '#8a5a33'); px(x + w - 12, y + 24, 8, h - 24, '#8a5a33'); px(x + 26, y - 8, 34, 24, '#2e3440'); px(x + 29, y - 5, 28, 18, '#bfe3f5'); break;
      case 'ward': px(x, y, w, h, '#a06a3a'); px(x + w / 2 - 1, y + 4, 2, h - 8, '#7c4f28'); px(x + w / 2 - 7, y + h / 2, 4, 8, '#f5c542'); px(x + w / 2 + 3, y + h / 2, 4, 8, '#f5c542'); break;
      case 'stove': px(x, y, w, h, '#d8d8e0'); px(x + 8, y + 6, 26, 10, '#3a3a4a'); px(x + 46, y + 6, 26, 10, '#3a3a4a'); px(x + 14, y - 12, 22, 16, '#8a8a9a'); px(x + 10, y + 26, w - 20, 22, '#3a3a4a'); px(x + 14, y + 30, w - 28, 14, '#f08c3a'); break;
      case 'table': px(x, y, w, 10, '#a06a3a'); px(x + 8, y + 10, 8, h - 10, '#8a5a33'); px(x + w - 16, y + 10, 8, h - 10, '#8a5a33'); px(x + 20, y - 10, 18, 10, '#fff'); px(x + 58, y - 10, 18, 10, '#fff'); px(x + 42, y - 14, 12, 14, '#e05252'); break;
      case 'fridge': px(x, y, w, h, '#e8f2f5'); px(x + 3, y + 26, w - 6, 3, '#b8ccd4'); px(x + w - 10, y + 8, 4, 14, '#8aa8b4'); px(x + 8, y + 8, 10, 12, '#f5c542'); break;
      case 'tub': px(x, y + 12, w, h - 12, '#fff'); px(x + 6, y + 6, w - 12, 16, '#a8dcf0'); px(x + 16, y + 2, 12, 10, '#fff'); px(x + 52, y, 14, 10, '#fff'); px(x + w - 18, y - 14, 6, 20, '#b8ccd4'); break;
      case 'sink': case 'wsink': px(x, y + 18, w, 16, '#fff'); px(x + w / 2 - 8, y + 34, 16, h - 34, '#d8e4e8'); px(x + w / 2 - 3, y, 6, 18, '#b8ccd4'); px(x + 10, y + 8, 12, 12, '#e56b9a'); break;
      case 'mirror': px(x, y, w, h, '#c9a86a'); px(x + 5, y + 5, w - 10, h - 10, '#cfeaf5'); px(x + 10, y + 12, 8, 26, '#fff'); break;
      case 'toilet': px(x + 8, y, 40, 26, '#fff'); px(x + 4, y + 24, 48, 14, '#eef4f6'); px(x + 16, y + 38, 24, h - 38, '#d8e4e8'); break;
      case 'plant': px(x + 8, y + 34, 24, 22, '#c96a3a'); px(x + 16, y + 8, 8, 28, '#4a8a3a'); px(x + 4, y + 14, 14, 10, '#7ab648'); px(x + 24, y + 10, 14, 10, '#7ab648'); break;
      case 'bench': px(x, y, w, 8, '#a06a3a'); px(x, y + 14, w, 8, '#a06a3a'); px(x + 6, y + 22, 8, h - 22, '#8a5a33'); px(x + w - 14, y + 22, 8, h - 22, '#8a5a33'); break;
      default: px(x, y, w, h, '#c9a86a');
    }
    ctx.fillStyle = 'rgba(58,46,40,.75)';
    ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(PI18n.s(f.label), x + w / 2, y + h + 12);
    ctx.restore();
  }
  function plotRect(i) { return { x: 24 + (i % 3) * 72, y: 128 + Math.floor(i / 3) * 58, w: 60, h: 44 }; }
  function cropStage(p) {
    if (!p) return -1;
    var c = CROPS[p.crop] || CROPS[0];
    var mins = (Date.now() - p.at) / 60000;
    var need = c.mins * (p.watered ? 1 : 1.8);
    if (mins >= need) return 3;
    if (mins >= need * 0.55) return 2;
    if (mins >= need * 0.2) return 1;
    return 0;
  }
  function drawGarden() {
    for (var i = 0; i < 6; i++) {
      var r = plotRect(i), p = S.garden[i];
      px(r.x, r.y, r.w, r.h, '#7a5230');
      px(r.x + 3, r.y + 3, r.w - 6, 5, '#8f6339'); px(r.x + 3, r.y + 18, r.w - 6, 5, '#8f6339'); px(r.x + 3, r.y + 33, r.w - 6, 5, '#8f6339');
      if (!p) {
        ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(PI18n.s('点我播种'), r.x + r.w / 2, r.y + 26);
        continue;
      }
      var c = CROPS[p.crop] || CROPS[0], st = cropStage(p);
      for (var j = 0; j < 3; j++) {
        var cx = r.x + 14 + j * 16, base = r.y + 36;
        if (st === 0) { px(cx - 2, base - 4, 4, 4, '#d8c9a8'); }
        else {
          px(cx - 2, base - 10 - st * 6, 4, 10 + st * 6, '#4a8a3a');
          px(cx - 8, base - 14 - st * 6, 7, 5, '#7ab648'); px(cx + 2, base - 18 - st * 6, 7, 5, '#7ab648');
          if (st >= 2) px(cx - 5, base - 24 - st * 4, 10, 10, c.color);
          if (st === 3) px(cx - 2, base - 21 - st * 4, 4, 4, '#fff');
        }
      }
      ctx.fillStyle = 'rgba(58,46,40,.8)'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(PI18n.s(c.name) + PI18n.s(st === 3 ? '·可收获' : p.watered ? '·生长中' : '·点我浇水'), r.x + r.w / 2, r.y + r.h + 12);
    }
  }
  function drawPerson(p, look, name) {
    var x = p.x, y = p.y, bob = (Math.abs(p.tx - p.x) > 2 || Math.abs(p.ty - p.y) > 2 || joyActive(p)) ? Math.abs(Math.sin(p.walk)) * 3 : 0;
    var hc = HAIR_COLORS[look.hairColor] || HAIR_COLORS[0];
    var cc = COLORS[look.clothColor] || COLORS[0];
    // 影子
    ctx.fillStyle = 'rgba(0,0,0,.18)';
    ctx.beginPath(); ctx.ellipse(x, y + 2, 14, 4, 0, 0, Math.PI * 2); ctx.fill();
    var top = y - 44 - bob;
    var male = look.gender === 1, bw = male ? 13 : 11; // 性别只影响体型轮廓，发型衣服不锁死
    // 腿/鞋
    var step = Math.sin(p.walk) * 4;
    px(x - 8 + (bob ? step : 0), y - 12, 6, 10, '#4a4a5a'); px(x + 2 - (bob ? step : 0), y - 12, 6, 10, '#4a4a5a');
    // 身体（衣服）
    if (look.cloth === 2) { px(x - bw, top + 22, bw * 2, 14, cc); px(x - bw - 3, top + 32, bw * 2 + 6, 8, cc); }
    else if (look.cloth === 3) { px(x - bw, top + 22, bw * 2, 18, cc); px(x - bw, top + 28, bw * 2, 3, '#fff'); }
    else if (look.cloth === 1) { px(x - bw, top + 22, bw * 2, 16, cc); px(x - 2, top + 22, 4, 16, '#fff'); }
    else if (look.cloth === 4) { px(x - bw, top + 22, bw * 2, 16, '#fff'); px(x - bw + 2, top + 22, 5, 16, cc); px(x + bw - 7, top + 22, 5, 16, cc); px(x - bw, top + 31, bw * 2, 7, cc); }
    else if (look.cloth === 5) { px(x - bw, top + 22, bw * 2, 16, cc); px(x - 4, top + 22, 8, 12, '#fff'); px(x - 1, top + 24, 3, 10, '#d94f4f'); }
    else if (look.cloth === 6) { px(x - bw, top + 22, bw * 2, 16, cc); px(x - bw, top + 27, bw * 2, 3, '#fff'); px(x - bw, top + 34, bw * 2, 3, 'rgba(0,0,0,.18)'); }
    else if (look.cloth === 7) { px(x - bw, top + 22, bw * 2, 17, cc); for (var ri = 0; ri < 3; ri++) px(x - bw + 2, top + 26 + ri * 4, bw * 2 - 4, 2, 'rgba(255,255,255,.45)'); }
    else { px(x - bw, top + 22, bw * 2, 16, cc); px(x - 6, top + 32, 12, 6, 'rgba(0,0,0,.15)'); }
    // 手臂
    px(x - bw - 4, top + 23, 5, 13, cc); px(x + bw - 1, top + 23, 5, 13, cc);
    px(x - bw - 4, top + 35, 5, 5, skinOf(look)); px(x + bw - 1, top + 35, 5, 5, skinOf(look));
    // 头
    px(x - 10, top, 20, 20, skinOf(look));
    // 脸
    if (look.face === 1) { px(x - 7, top + 9, 4, 2, '#3a2e28'); px(x + 3, top + 9, 4, 2, '#3a2e28'); }
    else if (look.face === 4) { px(x - 7, top + 7, 4, 4, '#f5c542'); px(x + 3, top + 7, 4, 4, '#f5c542'); }
    else if (look.face === 5) { px(x - 7, top + 10, 4, 2, '#3a2e28'); px(x + 3, top + 10, 4, 2, '#3a2e28'); px(x - 2, top + 15, 4, 3, '#8a5a6a'); }
    else { px(x - 6, top + 8, 3, 4, '#3a2e28'); px(x + 3, top + 8, 3, 4, '#3a2e28'); if (look.gender === 0) { px(x - 8, top + 7, 2, 2, '#3a2e28'); px(x + 6, top + 7, 2, 2, '#3a2e28'); } }
    px(x - 2, top + 15, 5, 2, '#c96a7a');
    if (look.face === 2) { px(x - 9, top + 13, 5, 3, 'rgba(229,107,154,.65)'); px(x + 5, top + 13, 5, 3, 'rgba(229,107,154,.65)'); }
    if (look.face === 3) { ctx.strokeStyle = '#3a2e28'; ctx.lineWidth = 1.5; ctx.strokeRect(x - 9, top + 6, 8, 7); ctx.strokeRect(x + 1, top + 6, 8, 7); }
    // 发型
    if (look.hair === 0) { px(x - 11, top - 3, 22, 8, hc); }
    else if (look.hair === 1) { px(x - 12, top - 3, 24, 9, hc); px(x - 13, top + 4, 5, 26, hc); px(x + 8, top + 4, 5, 26, hc); }
    else if (look.hair === 2) { px(x - 11, top - 3, 22, 8, hc); px(x - 17, top + 2, 6, 20, hc); px(x + 11, top + 2, 6, 20, hc); px(x - 14, top, 5, 5, '#e56b9a'); px(x + 9, top, 5, 5, '#e56b9a'); }
    else if (look.hair === 3) { px(x - 11, top - 3, 22, 8, hc); px(x - 5, top - 12, 11, 10, hc); }
    else if (look.hair === 5) { px(x - 11, top - 3, 22, 8, hc); px(x + 6, top - 14, 6, 24, hc); px(x + 4, top - 6, 6, 5, '#e56b9a'); }
    else if (look.hair === 6) { px(x - 10, top - 4, 20, 6, hc); px(x - 7, top - 7, 5, 4, hc); px(x + 2, top - 7, 5, 4, hc); }
    else if (look.hair === 7) { px(x - 13, top - 5, 26, 10, hc); px(x - 14, top + 3, 6, 12, hc); px(x + 8, top + 3, 6, 12, hc); px(x - 8, top - 8, 7, 6, hc); px(x + 3, top - 8, 7, 6, hc); }
    else { px(x - 11, top - 3, 22, 8, hc); px(x - 12, top - 13, 7, 11, hc); px(x + 5, top - 13, 7, 11, hc); px(x - 10, top - 10, 3, 6, '#e56b9a'); px(x + 7, top - 10, 3, 6, '#e56b9a'); }
    // 饰品
    if (look.acc === 1) { px(x + 5, top - 8, 6, 5, '#e56b9a'); px(x + 12, top - 8, 6, 5, '#e56b9a'); px(x + 10, top - 7, 4, 4, '#d14d82'); }
    else if (look.acc === 2) { px(x - 13, top - 6, 26, 4, '#c9a86a'); px(x - 9, top - 13, 18, 8, '#e0c184'); }
    else if (look.acc === 3) { px(x - 13, top - 4, 4, 12, '#3a3a4a'); px(x + 9, top - 4, 4, 12, '#3a3a4a'); px(x - 11, top - 8, 22, 4, '#3a3a4a'); }
    else if (look.acc === 4) { for (var fi = 0; fi < 5; fi++) px(x - 10 + fi * 5, top - 7 + (fi % 2) * 2, 4, 4, COLORS[fi % COLORS.length]); }
    // 名字
    ctx.fillStyle = 'rgba(58,46,40,.85)'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(name, x, y + 14);
    // 气泡
    if (p.bubble && Date.now() < p.bubbleUntil) {
      ctx.font = '11px sans-serif';
      var tw = Math.min(150, ctx.measureText(p.bubble).width + 16);
      var bx = Math.max(4, Math.min(W - tw - 4, x - tw / 2)), by = Math.max(4, top - 34);
      ctx.fillStyle = 'rgba(255,255,255,.96)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, tw, 22, 8); else ctx.rect(bx, by, tw, 22);
      ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - 4, by + 22); ctx.lineTo(x + 4, by + 22); ctx.lineTo(x, by + 28); ctx.fill();
      ctx.fillStyle = '#3a2e28'; ctx.textAlign = 'center';
      var txt = p.bubble;
      while (ctx.measureText(txt).width > tw - 12 && txt.length > 2) txt = txt.slice(0, -2);
      ctx.fillText(txt, bx + tw / 2, by + 15);
    }
  }
  function joyActive(p) { return p === user && (joy.x || joy.y); }
  function draw() {
    if (!ctx || !S) return;
    var r = roomOf(S.room), sty = STYLES[S.style || 0] || STYLES[0];
    px(0, 0, W, FLOOR_Y, (!r.garden && sty.wall) ? sty.wall : r.wall);
    px(0, FLOOR_Y, W, H - FLOOR_Y, (!r.garden && sty.floor) ? sty.floor : r.floor);
    if (!r.garden) {
      // 浅米壁纸：竖条纹 + 小圆点，和地板明确分开
      ctx.fillStyle = 'rgba(190,160,110,.10)';
      for (var wx = 6; wx < W; wx += 24) ctx.fillRect(wx, 0, 7, FLOOR_Y);
      ctx.fillStyle = 'rgba(190,160,110,.16)';
      for (var wy = 10; wy < FLOOR_Y - 6; wy += 18)
        for (var wx2 = 18 + ((wy / 18 | 0) % 2) * 12; wx2 < W; wx2 += 24) ctx.fillRect(wx2, wy, 3, 3);
      // 木地板：横向木板 + 错缝 + 木纹短线
      for (var fy = FLOOR_Y, row = 0; fy < H; fy += 21, row++) {
        ctx.fillStyle = row % 2 ? 'rgba(255,230,190,.07)' : 'rgba(90,55,25,.07)';
        ctx.fillRect(0, fy, W, 21);
        ctx.fillStyle = 'rgba(80,48,22,.35)'; ctx.fillRect(0, fy, W, 2);
        ctx.fillStyle = 'rgba(80,48,22,.28)';
        for (var jx = (row % 2) * 60 + 30; jx < W; jx += 120) ctx.fillRect(jx, fy, 2, 21);
        ctx.fillStyle = 'rgba(90,55,25,.20)';
        for (var gx = 14 + row * 37 % 70; gx < W - 30; gx += 83) {
          ctx.fillRect(gx, fy + 7 + (gx + row * 13) % 8, 26, 2);
          ctx.fillRect(gx + 9, fy + 12 + (gx + row * 7) % 6, 15, 2);
        }
      }
      // 踢脚线 + 墙根阴影，压住墙/地交界
      px(0, FLOOR_Y - 7, W, 7, '#e9dcc2'); px(0, FLOOR_Y - 7, W, 2, 'rgba(160,125,80,.45)');
      ctx.fillStyle = 'rgba(80,48,22,.22)'; ctx.fillRect(0, FLOOR_Y, W, 4);
    }
    if (!r.garden && sty.decor !== 'none') {
      for (var di = 0; di < 7; di++) {
        var dx = 18 + di * 50, dy = 8 + (di % 2) * 7;
        if (sty.decor === 'stars') { px(dx, dy, 4, 4, '#f5c542'); px(dx + 1, dy - 2, 2, 8, '#f5c542'); }
        else if (sty.decor === 'hearts') { px(dx, dy, 4, 4, sty.accent); px(dx + 5, dy, 4, 4, sty.accent); px(dx + 2, dy + 3, 5, 4, sty.accent); }
        else if (sty.decor === 'cherries') { px(dx, dy + 4, 7, 7, '#d94f4f'); px(dx + 8, dy + 7, 7, 7, '#e05252'); px(dx + 6, dy, 2, 6, '#4a8a3a'); }
        else { px(dx, dy, 9, 5, sty.accent); px(dx + 3, dy + 4, 3, 5, sty.accent); }
      }
    }
    if (r.garden) { // 草地纹
      ctx.fillStyle = 'rgba(0,0,0,.06)';
      for (var i = 0; i < W; i += 24) ctx.fillRect(i, FLOOR_Y, 2, H - FLOOR_Y);
      ctx.fillRect(0, FLOOR_Y, W, 4);
    }
    if (r.garden) {
      if (dayPhase().name === '夜晚') { px(292, 16, 26, 26, '#f2ead0'); px(302, 12, 24, 24, r.wall); }
      else { px(286, 18, 34, 34, '#f5c542'); px(292, 24, 22, 22, '#ffd968'); }
      px(30, 26, 52, 16, '#fff'); px(120, 16, 62, 18, '#fff');
      drawWxOutside(0, 0, W, FLOOR_Y, true);
      drawGarden();
    } else {
      // 窗户+挂画
      px(146, 16, 68, 56, '#fff'); px(152, 22, 56, 44, dayPhase().sky);
      drawWxOutside(152, 22, 56, 44, false);
      px(176, 22, 4, 44, '#fff'); px(152, 42, 56, 4, '#fff');
      px(24, 22, 44, 34, '#c9a86a'); px(29, 27, 34, 24, '#f3e3c2'); px(40, 32, 12, 12, '#e56b9a');
    }
    r.furn.forEach(drawFurn);
    var _ph = dayPhase();
    if (_ph.tint) { ctx.fillStyle = _ph.tint; ctx.fillRect(0, 0, W, H); }
    if (_ph.name === '夜晚' && !r.garden) { // 夜里台灯暖光
      var grd = ctx.createRadialGradient(320, 60, 4, 320, 60, 90);
      grd.addColorStop(0, 'rgba(255,205,120,.5)'); grd.addColorStop(1, 'rgba(255,205,120,0)');
      ctx.fillStyle = grd; ctx.fillRect(220, 0, 140, 160);
      px(314, 44, 12, 16, '#f5c542'); px(318, 60, 4, 22, '#8a5a33');
    }
    var people = [];
    if (S.aiRoom === S.room) people.push({ p: ai, look: S.aiLook, name: aiName() });
    people.push({ p: user, look: S.userLook, name: PI18n.s('你') });
    people.sort(function (a, b) { return a.p.y - b.p.y; });
    people.forEach(function (o) { drawPerson(o.p, o.look, o.name); });
    if (S.aiRoom !== S.room) {
      ctx.fillStyle = 'rgba(58,46,40,.75)'; ctx.font = '11px sans-serif'; ctx.textAlign = 'right';
      ctx.fillText(aiName() + PI18n.s('在') + PI18n.s(roomOf(S.aiRoom).name), W - 8, 16);
    }
  }
  function moveToward(p, dt) {
    var dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
    if (d < 2) return true;
    var sp = 95 * dt;
    p.x += dx / d * Math.min(sp, d); p.y += dy / d * Math.min(sp, d);
    p.dir = dx >= 0 ? 1 : -1; p.walk += dt * 11;
    return d < 6;
  }
  var pendingAct = null;
  function loop(t) {
    if (!document.getElementById('paCottage') || !document.getElementById('paCottage').classList.contains('show')) { raf = 0; return; }
    var dt = Math.min(0.05, (t - lastT) / 1000 || 0.016); lastT = t;
    if (joy.x || joy.y) {
      user.x = Math.max(18, Math.min(W - 18, user.x + joy.x * 110 * dt));
      user.y = Math.max(FLOOR_Y + 46, Math.min(H - 16, user.y + joy.y * 90 * dt));
      user.tx = user.x; user.ty = user.y; user.walk += dt * 11; pendingAct = null;
    } else if (moveToward(user, dt) && pendingAct) {
      var a = pendingAct; pendingAct = null; doFurnAct(user, a.f, '你');
    }
    if (S.aiRoom === S.room) moveToward(ai, dt);
    if (Date.now() > aiNextAt) { var _fr = aiFreqOf(S); aiNextAt = Date.now() + _fr.fgMin + Math.random() * _fr.fgVar; aiWander(); refreshHead(); }
    syncBubbleFromChat();
    draw();
    raf = requestAnimationFrame(loop);
  }
  function aiWander() {
    if (!S) return;
    decayStats();
    var cfg = aiCfgOf(S), fr = AI_FREQ[cfg.freq];
    var ast = S.stats.ai, need = null;
    if (ast.energy < 25) need = { room: 'bed', furn: 'bed', line: '好困…去睡会儿' };
    else if (ast.full < 25) need = { room: 'kitchen', furn: 'stove', line: '饿了，去做饭' };
    else if (ast.mood < 30) need = { room: 'living', furn: 'tv', line: '看会儿电视散散心' };
    if (need && Math.random() < 0.75) {
      // 边界：限当前房间 / 不串门时不为需求挪窝；不用家具时只念叨不真用
      var canGo = cfg.scope === 'house' && (cfg.visit || need.room !== S.room || S.aiRoom === S.room);
      if (need.room !== S.aiRoom && !canGo) {
        if (S.aiRoom === S.room) bubble(ai, need.line);
        return;
      }
      S.aiRoom = need.room; save();
      if (S.room === need.room) {
        var nf = roomOf(need.room).furn.find(function (f) { return f.id === need.furn; });
        if (nf) { ai.tx = nf.x + nf.w / 2; ai.ty = Math.min(H - 18, nf.y + nf.h + 22);
          if (cfg.furn) setTimeout(function () { if (S && S.aiRoom === need.room && S.room === need.room && aiCfgOf(S).furn) doFurnAct(ai, nf, aiName()); }, 1500); }
        bubble(ai, need.line);
      } else {
        logAdd(aiName() + '去' + roomOf(need.room).name + '（' + need.line + '）');
      }
      return;
    }
    var roll = Math.random();
    if (cfg.visit && cfg.scope === 'house' && roll < 0.18 * fr.roam && S.aiRoom !== S.room) {
      S.aiRoom = S.room; ai.x = 40; ai.y = 220; ai.tx = 180; ai.ty = 220;
      bubble(ai, '我来啦～'); logAdd(aiName() + '来到' + roomOf(S.room).name + '找你'); save(); return;
    }
    if (cfg.scope === 'house' && roll < 0.3 * fr.roam) {
      var pool = ROOMS.filter(function (x) { return x.id !== S.aiRoom && (cfg.visit || x.id !== S.room); });
      if (pool.length) { var nr = pool[Math.floor(Math.random() * pool.length)];
        S.aiRoom = nr.id; logAdd(aiName() + '去了' + nr.name); save(); return; }
    }
    if (S.aiRoom === S.room) {
      var r = roomOf(S.room);
      if (r.garden && Math.random() < 0.5) {
        ai.tx = 60 + Math.random() * 200; ai.ty = 228;
        bubble(ai, '菜菜长高高'); logAdd(aiName() + '在小花园看菜'); return;
      }
      if (!cfg.furn) { // 不用家具：只在屋里溜达
        ai.tx = 40 + Math.random() * (W - 80); ai.ty = 205 + Math.random() * 35;
      } else {
        var f = r.furn[Math.floor(Math.random() * r.furn.length)], rid = S.room;
        ai.tx = f.x + f.w / 2; ai.ty = Math.min(H - 18, f.y + f.h + 22);
        setTimeout(function () {
          var c2 = aiCfgOf(S);   // 延时期间用户可能刚关掉家具/换装边界，按最新设置
          if (S && S.aiRoom === rid && S.room === rid && c2.furn) { doFurnAct(ai, f, aiName()); if (f.dress && c2.dress && Math.random() < 0.5) aiDressUp(false); }
        }, 1600);
      }
    } else if (Math.random() < 0.35 * fr.roam) {
      logAdd(aiName() + PI18n.s('在') + PI18n.s(roomOf(S.aiRoom).name) + '活动');
    }
    if (Math.random() < fr.bubble && S.aiRoom === S.room) bubble(ai, statLine(ai) || AI_LINES[Math.floor(Math.random() * AI_LINES.length)]);
  }
  function aiDressUp(announce) {
    S.aiLook.cloth = Math.floor(Math.random() * CLOTHS.length);
    S.aiLook.clothColor = Math.floor(Math.random() * COLORS.length);
    S.aiLook.acc = Math.floor(Math.random() * ACCS.length);
    if (Math.random() < 0.5) S.aiLook.hair = Math.floor(Math.random() * HAIRS.length);
    save();
    bubble(ai, '换好啦，好看吗？');
    logAdd(aiName() + '自己换了装：' + CLOTHS[S.aiLook.cloth]);
    if (announce) refreshPanel();
  }
  function doFurnAct(who, f, whoName) {
    var eff = FURN_EFFECT[f.id] || {};
    applyEffect(who, eff);
    var extra = '';
    if (f.id === 'tv') {
      S.tvCh = ((S.tvCh || 0) + 1) % TV_CHANNELS.length;
      extra = '（换到' + TV_CHANNELS[S.tvCh] + '）';
      bubble(who, '📺 ' + TV_CHANNELS[S.tvCh]);
    } else if (f.id === 'bed') {
      bubble(who, statOf(who).energy > 85 ? '睡饱啦，精神满满！' : 'Zzz…');
    } else if (f.id === 'stove') {
      bubble(who, '做好啦，开吃！🍳');
    } else if (f.id === 'tub') {
      bubble(who, '泡个澡，舒服～🛁');
    } else {
      bubble(who, f.bubble);
    }
    var gains = Object.keys(eff).map(function (k) {
      return { energy: '体力', mood: '心情', full: '饱腹' }[k] + '+' + eff[k];
    }).join(' ');
    logAdd(whoName + f.act + extra + (gains ? '（' + gains + '）' : ''));
    save();
    if (f.dress && who === user) { panel = 'dress'; refreshPanel(); }
  }

  // ── 聊天同步主聊天（同一份 messages 记录） ──
  function pushChat(role, text) {
    var m = { id: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      role: role, text: text, time: Date.now(), isSticker: false };
    if (typeof messages !== 'undefined' && Array.isArray(messages)) {
      messages.push(m); lastMsgId = m.id;
      if (typeof saveData === 'function') saveData();
      if (typeof appendMessageRow === 'function') { try { appendMessageRow(m); } catch (e) {} }
    }
    return m;
  }
  function syncBubbleFromChat() {
    if (typeof messages === 'undefined' || !messages.length) return;
    var m = messages[messages.length - 1];
    if (!m || m.id === lastMsgId || !m.text) return;
    lastMsgId = m.id;
    bubble(m.role === 'user' ? user : ai, m.text);
    if (m.role !== 'user' && S.aiRoom !== S.room && aiCfgOf(S).visit && aiCfgOf(S).scope === 'house') { S.aiRoom = S.room; ai.x = 320; ai.y = 220; }
  }
  async function cottageSend() {
    var inp = document.getElementById('pcotInp');
    if (!inp) return;
    var text = (inp.value || '').trim();
    if (!text || sending) return;
    inp.value = ''; sending = true;
    pushChat('user', text); bubble(user, text);
    logAdd('你在小屋里说：' + text.slice(0, 40));
    var reply = '';
    if (S.fgAI) {
      bubble(ai, '…');
      try {
        var ag = (typeof agents !== 'undefined' && agents.find(function (a) { return a.id === activeAgentId; })) || {};
        var hist = (typeof messages !== 'undefined' ? messages.slice(-12) : [])
          .map(function (m) { return { role: m.role === 'user' ? 'user' : 'assistant', content: m.text || '' }; })
          .filter(function (m) { return m.content; });
        reply = await pchatCompletion([
          { role: 'system', content: (ag.personaTemplate ? String(ag.personaTemplate).slice(0, 500) + '\n' : '') +
            '你现在和用户一起在像素小屋里（她在' + roomOf(S.room).name + '，你在' + roomOf(S.aiRoom).name +
            (S.aiRoom === S.room ? '，你的像素小人就在她旁边' : '，不在同一个房间') +
            '）。像面对面聊天一样简短自然地回复（1-3句）。如果想做小屋里的动作，在回复末尾加 [动作:去花园] 或 [动作:换装] 或 [动作:靠近]，没有就别加。' }
        ].concat(hist), { stream: false, temperature: 0.85, maxTokens: 300 });
        reply = String(reply || '').trim();
        var actM = reply.match(/\[动作[:：]([^\]]+)\]/);
        if (actM) {
          reply = reply.replace(actM[0], '').trim();
          var cfg = aiCfgOf(S);
          if (actM[1].indexOf('花园') >= 0 && cfg.scope === 'house' && (cfg.visit || S.room !== 'garden')) { S.aiRoom = 'garden'; logAdd(aiName() + '去了小花园'); }
          else if (actM[1].indexOf('换装') >= 0 && cfg.dress) aiDressUp(false);
          else if (actM[1].indexOf('靠近') >= 0 && cfg.visit && cfg.scope === 'house') { S.aiRoom = S.room; ai.tx = user.x + 34; ai.ty = user.y; }
          save();
        }
      } catch (e) {
        reply = '（AI 操控没连上渠道，先陪你本地聊聊）' + AI_REPLIES[Math.floor(Math.random() * AI_REPLIES.length)];
      }
    } else {
      await new Promise(function (r) { setTimeout(r, 650); });
      reply = AI_REPLIES[Math.floor(Math.random() * AI_REPLIES.length)];
      if (S.aiRoom === S.room) { ai.tx = user.x + (user.x < W / 2 ? 36 : -36); ai.ty = user.y; }
    }
    if (reply) { pushChat('ai', reply); bubble(ai, reply, 5200); }
    sending = false;
  }
  function interact(kind) {
    if (S.aiRoom !== S.room) { S.aiRoom = S.room; ai.x = 320; ai.y = 220; }
    ai.tx = user.x + (user.x < W / 2 ? 34 : -34); ai.ty = user.y;
    S.affinity = (S.affinity || 0) + 1;
    applyEffect(user, { mood: 4 }); applyEffect(ai, { mood: 5 }); save();
    var rps = ['✊', '✌️', '✋'], myRps = rps[Math.floor(Math.random() * 3)], aiRps = rps[Math.floor(Math.random() * 3)];
    var lines = { gift: ['哇，送我的吗？谢谢！', '你给' + aiName() + '送了小礼物'],
      hug: ['抱抱～', '你抱了抱' + aiName()], praise: ['嘿嘿，被夸了', '你夸了夸' + aiName()],
      hand: ['牵好啦，不松手', '你牵起了' + aiName() + '的手'],
      photo: ['茄子～📸', '你和' + aiName() + '在小屋合了影'],
      rps: [aiRps + (myRps === aiRps ? ' 平局！' : ' 再来一局！'), '你和' + aiName() + '猜拳：你' + myRps + ' 它' + aiRps],
      snack: ['啊呜，好吃！', '你喂' + aiName() + '吃了小零食'],
      dance: ['转圈圈～💃', '你和' + aiName() + '在小屋跳了支舞'] };
    var l = lines[kind] || lines.hug;
    bubble(user, kind === 'gift' ? '🎁 给你' : kind === 'hug' ? '抱抱' : kind === 'hand' ? '牵手手' :
      kind === 'photo' ? '📸 茄子' : kind === 'rps' ? myRps : kind === 'snack' ? '🍪 啊——' :
      kind === 'dance' ? '一起跳舞' : '你真好看');
    if (kind === 'dance') { user.walk += 6; ai.walk += 6; }
    setTimeout(function () { bubble(ai, l[0], 4200); }, 700);
    logAdd(l[1] + '（亲密度 ' + S.affinity + '）');
    refreshHead();
  }

  // ── 界面 ──
  function logHTML() {
    if (!S.log.length) return "<div style=\"opacity:.65;font-size:13px;padding:8px\"><!--pi:9c4f6bd5e6892f-->还没有日志，它在小屋里活动后会出现在这里。<!--/pi--></div>";
    return "<div style=\"font-size:12px;opacity:.7;padding:4px 8px\"><!--pi:b3603a5134a026-->只显示并保留最近<!--/pi--> " + LOG_MAX + " <!--pi:28232040100fb3-->条，旧的自动清掉防超额。<!--/pi--></div>" + S.log.slice(0, LOG_MAX).map(function (e) {
      var d = new Date(e.t);
      var ts = (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      return '<div style="font-size:13px;padding:6px 8px;border-bottom:1px solid var(--border-color,#ddd)"><span style="opacity:.6">' + ts + '</span> ' + esc(e.text) + '</div>';
    }).join('');
  }
  function lookRow(who, look) {
    function sel(field, opts, val) {
      return '<select onchange="pcotLook(\'' + who + '\',\'' + field + '\',this.value)" style="flex:1;min-width:0;padding:7px;border-radius:9px;border:1px solid var(--border-color,#ccc);background:var(--cream-tile,#fff);color:var(--ink,#333)">' +
        opts.map(function (o, i) { return '<option value="' + i + '"' + (i === val ? ' selected' : '') + '>' + PI18n.s(o) + '</option>'; }).join('') + '</select>';
    }
    function swatches(field, colors, val) {
      return '<div style="display:flex;gap:5px;flex-wrap:wrap;margin:5px 0">' + colors.map(function (c, i) {
        return '<span onclick="pcotLook(\'' + who + '\',\'' + field + '\',' + i + ')" style="width:24px;height:24px;border-radius:7px;background:' + c + ';cursor:pointer;border:2px solid ' + (i === val ? 'var(--ink,#333)' : 'rgba(0,0,0,.15)') + '"></span>';
      }).join('') + '</div>';
    }
    return '<div style="font-weight:600;margin:8px 0 5px">' + (who === 'user' ? PI18n.t("b5b36b07fa1579") : '🤖 ' + esc(aiName()) + PI18n.t("301f7d2d27693c")) + '</div>' +
      '<div style="display:flex;gap:6px;margin-bottom:6px">' + sel('gender', GENDERS.map(function (g) { return '性别·' + g; }), look.gender || 0) + sel('acc', ACCS, look.acc || 0) + '</div>' +
      '<div style="display:flex;gap:6px">' + sel('hair', HAIRS, look.hair) + sel('face', FACES, look.face) + sel('cloth', CLOTHS, look.cloth) + '</div>' +
      "<div style=\"font-size:12px;opacity:.75;margin-top:6px\"><!--pi:5299dad8df3159-->性别可男可女可随便，发型衣服不锁死，怎么搭都行。<!--/pi--></div>" +
      "<div style=\"font-size:12px;opacity:.75;margin-top:6px\"><!--pi:c067474b7be5f9-->肤色<!--/pi--></div>" + swatches('skinIdx', SKINS, look.skinIdx || 0) +
      "<div style=\"font-size:12px;opacity:.75\"><!--pi:557c2ff0af4086-->发色<!--/pi--></div>" + swatches('hairColor', HAIR_COLORS, look.hairColor) +
      "<div style=\"font-size:12px;opacity:.75\"><!--pi:838ec0ba01bcf5-->衣服颜色<!--/pi--></div>" + swatches('clothColor', COLORS, look.clothColor);
  }
  function panelHTML() {
    if (panel === 'dress') {
      return "<div style=\"padding:4px 2px\"><div style=\"font-weight:600;margin:4px 0 6px\"><!--pi:d4bc9b6edafeab-->🎨 小屋风格<!--/pi--></div>" +
        '<div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:6px">' + STYLES.map(function (st, i) {
          return '<button onclick="pcotStyle(' + i + ')" style="padding:7px 10px;border-radius:999px;border:1px solid var(--border-color,#ccc);cursor:pointer;font-size:12.5px;' +
            ((S.style || 0) === i ? 'background:' + st.accent + ';color:#fff;font-weight:700' : 'background:var(--cream-tile,#fff);color:var(--ink,#333)') + '">' + PI18n.s(st.name) + '</button>';
        }).join('') + '</div>' + lookRow('user', S.userLook) + lookRow('ai', S.aiLook) +
        "<button class=\"pent-btn\" style=\"width:100%;margin-top:8px\" onclick=\"pcotAiDress()\"><!--pi:a707c9d93a79bc-->🤖 让<!--/pi-->" + esc(aiName()) + "<!--pi:151f43ae67f6b3-->自己换装<!--/pi--></button></div>";
    }
    if (panel === 'duo') return window.plife ? window.plife.duoHTML() : '';
    if (panel === 'log') return '<div id="pcotLog">' + logHTML() + '</div>';
    if (panel === 'set') {
      function sw(id, on, title, desc) {
        return '<label style="display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid var(--border-color,#ddd);border-radius:12px;margin-bottom:9px;cursor:pointer">' +
          '<input type="checkbox" ' + (on ? 'checked' : '') + ' onchange="pcotSwitch(\'' + id + '\',this.checked)" style="width:20px;height:20px;margin-top:2px">' +
          '<span><b>' + PI18n.s(title) + '</b><br><span style="font-size:12.5px;opacity:.78">' + PI18n.s(desc) + '</span></span></label>';
      }
      var cfg = aiCfgOf(S);
      function seg(field, opts, val) {
        return '<div style="display:flex;gap:5px;margin:5px 0 10px">' + opts.map(function (o) {
          return '<button onclick="pcotAiCfg(\'' + field + '\',\'' + o[0] + '\')" style="flex:1;padding:8px 2px;border-radius:10px;border:1px solid var(--border-color,#ccc);cursor:pointer;font-size:13px;' +
            (val === o[0] ? 'background:var(--accent,#7ab648);color:#fff;font-weight:700' : 'background:var(--cream-tile,#fff);color:var(--ink,#333)') + '">' + PI18n.s(o[1]) + '</button>';
        }).join('') + '</div>';
      }
      function bsw(id, on, title, desc) {
        return '<label style="display:flex;gap:10px;align-items:flex-start;padding:9px 10px;border:1px solid var(--border-color,#ddd);border-radius:12px;margin-bottom:8px;cursor:pointer">' +
          '<input type="checkbox" ' + (on ? 'checked' : '') + ' onchange="pcotAiCfg(\'' + id + '\',this.checked)" style="width:19px;height:19px;margin-top:2px">' +
          '<span><b>' + PI18n.s(title) + '</b><br><span style="font-size:12.5px;opacity:.78">' + PI18n.s(desc) + '</span></span></label>';
      }
      return '<div style="padding:4px 2px">' +
        sw('fgAI', S.fgAI, '进小屋时 AI 操控', '开启后在小屋里聊天会调用模型实时回复和动作，会消耗一点 API。关闭时本地规则陪聊，不烧 API。') +
        sw('bgAI', S.bgAI, '后台 AI 操控', '你不在小屋时也调用模型让它活动并写日志。⚠️ 会消耗 API，有点烧钱，默认关闭。关闭时后台按本地规则活动，不烧 API。') +
        "<div style=\"font-weight:600;margin:12px 0 2px\"><!--pi:f422c9ce91c271-->🎚️ 行为频率<!--/pi--></div>" +
        "<div style=\"font-size:12.5px;opacity:.78\"><!--pi:96c3b3da901ad5-->本地规则活动/说话/串门的节奏；后台 AI 操控开时，安静约 60 分钟调一次模型、适中 30 分钟、活泼 15 分钟（更烧钱）。<!--/pi--></div>" +
        seg('freq', [['quiet', '😌 安静'], ['normal', '🙂 适中'], ['lively', '🐾 活泼']], cfg.freq) +
        "<div style=\"font-weight:600;margin:4px 0 2px\"><!--pi:8a9be6fad87536-->🧭 活动范围<!--/pi--></div>" +
        seg('scope', [['house', '🏠 全屋活动'], ['room', '🚪 只待当前房间']], cfg.scope) +
        bsw('visit', cfg.visit, '允许串门找你', '关掉后它不会主动挪到你所在的房间（你点动作/家具找它不受影响）。') +
        bsw('furn', cfg.furn, '允许使用家具', '关掉后它只溜达说话，不自己用沙发/床/灶台等家具。') +
        bsw('dress', cfg.dress, '允许自己换装', '关掉后它不会自己换衣服（你手动给它换不受影响）。') +
        "<div style=\"font-size:12.5px;opacity:.78;line-height:1.6\"><!--pi:1e7bc88bb3791a-->小屋按 🏠房间 → 💬话题 隔离：每个话题一间小屋，同位体各住各的。聊天记录与主聊天是同一份。<!--/pi--></div></div>";
    }
    return '';
  }
  function refreshPanel() {
    var el = document.getElementById('pcotPanel');
    if (el) el.innerHTML = panelHTML();
    document.querySelectorAll('.pcot-tab').forEach(function (b) {
      b.style.opacity = b.getAttribute('data-p') === panel ? '1' : '.62';
    });
  }
  function refreshHead() {
    var el = document.getElementById('pcotHead');
    if (!el) return;
    var harv = Object.keys(S.harvest || {}).map(function (k) {
      var c = CROPS.find(function (x) { return x.id === k; });
      return c ? PI18n.s(c.name) + '×' + S.harvest[k] : '';
    }).filter(Boolean).join(' ');
    function bar(label, v, color) {
      return '<span style="display:inline-flex;align-items:center;gap:3px;font-size:11px">' + label +
        '<span style="display:inline-block;width:34px;height:7px;border-radius:4px;background:rgba(0,0,0,.14);overflow:hidden;vertical-align:middle">' +
        '<span style="display:block;height:100%;width:' + v + '%;background:' + color + '"></span></span>' + v + '</span>';
    }
    function statRow(name, st) {
      return '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:3px"><span style="font-size:11.5px;font-weight:600">' + name + '</span>' +
        bar(PI18n.s('⚡体力'), st.energy, '#f0a13a') + bar(PI18n.s('😊心情'), st.mood, '#e56b9a') + bar(PI18n.s('🍚饱腹'), st.full, '#7ab648') + '</div>';
    }
    el.innerHTML = '🏠 ' + PI18n.s(roomOf(S.room).name) + ' · ' + PI18n.s(dayPhase().name) + (wxKind() ? ' · ' + wxKind().label + PI18n.s('（窗外）') : '') + ' · ❤️'+PI18n.s('亲密度')+' ' + (S.affinity || 0) + (harv ? ' · 🧺' + harv : '') +
      statRow(PI18n.s('你'), S.stats.user) + statRow(esc(aiName()), S.stats.ai);
  }
  function seedRowHTML() {
    return CROPS.map(function (c, i) {
      return '<button onclick="pcotSeed(' + i + ')" style="flex:1;padding:7px 2px;border-radius:9px;border:1px solid var(--border-color,#ccc);cursor:pointer;font-size:12.5px;' +
        (S.seed === i ? 'background:var(--accent,#7ab648);color:#fff;font-weight:700' : 'background:var(--cream-tile,#fff);color:var(--ink,#333)') + '">🌱' + PI18n.s(c.name) + '</button>';
    }).join('');
  }
  function roomTabsHTML() {
    return ROOMS.map(function (r) {
      return '<button onclick="pcotRoom(\'' + r.id + '\')" style="flex:1;padding:8px 2px;border-radius:10px;border:1px solid var(--border-color,#ccc);cursor:pointer;font-size:13px;' +
        (S.room === r.id ? 'background:var(--accent,#7ab648);color:#fff;font-weight:700' : 'background:var(--cream-tile,#fff);color:var(--ink,#333)') + '">' + PI18n.s(r.name) + '</button>';
    }).join('');
  }

  window.prCottageContent = function () {
    load(); catchUp();
    user.x = user.tx = 120; user.y = user.ty = 220;
    ai.x = ai.tx = 235; ai.y = ai.ty = 220;
    if (typeof messages !== 'undefined' && messages.length) lastMsgId = messages[messages.length - 1].id;
    var el = (document.getElementById('pvueCottageHost'));
    el.innerHTML =
      '<div id="pcotHead" style="font-weight:700;margin-bottom:8px"></div>' +
      '<div style="display:flex;gap:5px;margin-bottom:8px" id="pcotRooms">' + roomTabsHTML() + '</div>' +
      '<div style="position:relative;border-radius:16px;overflow:hidden;border:2px solid var(--border-color,#ccc)">' +
        '<canvas id="pcotCv" width="' + W + '" height="' + H + '" style="width:100%;display:block;image-rendering:pixelated;touch-action:none"></canvas>' +
        '<div id="pcotJoy" style="position:absolute;left:7px;bottom:7px;width:44px;height:44px;border-radius:9px;background:rgba(255,252,240,.13);border:2px solid rgba(255,255,255,.38);box-shadow:inset 0 0 0 2px rgba(90,60,30,.14),2px 2px 0 rgba(90,60,30,.16);image-rendering:pixelated;touch-action:none;opacity:.85;display:' + (S.joyHidden ? 'none' : 'block') + '">' +
          '<div style="position:absolute;left:50%;top:3px;width:4px;height:4px;margin-left:-2px;background:rgba(255,255,255,.5)"></div><div style="position:absolute;left:50%;bottom:3px;width:4px;height:4px;margin-left:-2px;background:rgba(255,255,255,.5)"></div><div style="position:absolute;top:50%;left:3px;width:4px;height:4px;margin-top:-2px;background:rgba(255,255,255,.5)"></div><div style="position:absolute;top:50%;right:3px;width:4px;height:4px;margin-top:-2px;background:rgba(255,255,255,.5)"></div>' +
          '<div id="pcotKnob" style="position:absolute;left:13px;top:13px;width:18px;height:18px;border-radius:5px;background:rgba(255,255,255,.42);border:2px solid rgba(255,255,255,.5);box-sizing:border-box;box-shadow:2px 2px 0 rgba(90,60,30,.18)"></div></div>' +
        "<button id=\"pcotJoyBtn\" onclick=\"pcotJoyToggle()\" title=\"收起/展开摇杆\" data-pi-title=\"799fd51008894f\" style=\"position:absolute;left:7px;bottom:" + (S.joyHidden ? '7' : '55') + 'px;width:26px;height:26px;border-radius:7px;border:1.5px solid rgba(255,255,255,.5);background:rgba(255,252,240,.28);cursor:pointer;font-size:12px;line-height:1;padding:0">' + (S.joyHidden ? '🎮' : '⌄') + '</button>' +
      '</div>' +
      "<div style=\"font-size:12px;opacity:.75;margin:7px 2px\"><!--pi:455022138043dd-->小摇杆（可收起）或点地板移动 · 点家具互动<!--/pi-->" + (roomOf(S.room).garden ? PI18n.t("04a70be1895f20") : '') + " <!--pi:9dcf6d7e0ec918-->· 对话同步主聊天<!--/pi--></div>" +
      '<div id="pcotSeedRow" style="display:' + (S.room === 'garden' ? 'flex' : 'none') + ';gap:5px;margin-bottom:8px">' + seedRowHTML() + '</div>' +
      "<button id=\"pcotActBtn\" class=\"pent-btn\" style=\"width:100%;margin-bottom:8px\" onclick=\"pcotActDrawer()\"><!--pi:e58664e119117c-->✨ 动作 ▸<!--/pi--></button>" +
      '<div id="pcotActDrawer" style="display:none;grid-template-columns:repeat(4,1fr);gap:6px;margin:-2px 0 8px">' +
        [['gift', '🎁 送礼'], ['hug', '🤗 抱抱'], ['praise', '💬 夸夸'], ['hand', '✋ 牵手'],
         ['photo', '📸 合照'], ['rps', '🎲 猜拳'], ['snack', '🍪 喂食'], ['dance', '💃 跳舞']].map(function (a) {
          return '<button class="pent-btn" style="padding:9px 2px;font-size:13px" onclick="pcotActPick(\'' + a[0] + '\')">' + PI18n.s(a[1]) + '</button>';
        }).join('') + '</div>' +
      '<div style="display:flex;gap:6px;margin-bottom:10px">' +
        "<input id=\"pcotInp\" placeholder=\"在小屋里说话…（同步主聊天）\" style=\"flex:1;min-width:0;padding:11px 13px;border-radius:12px;border:1px solid var(--border-color,#ccc);background:var(--cream-tile,#fff);color:var(--ink,#333);font-size:14px\" onkeydown=\"if(event.key==='Enter')pcotSend()\" data-pi-placeholder=\"c0786ac9a7277c\">" +
        "<button class=\"pent-btn\" onclick=\"pcotSend()\"><!--pi:edecf0ae6e5144-->发送<!--/pi--></button></div>" +
      '<div style="display:flex;gap:6px;margin-bottom:8px">' +
        [['dress', '👕 捏人换装'], ['duo', '🎲 双人游戏'], ['log', '📜 活动日志'], ['set', '⚙️ AI 操控开关']].map(function (t) {
          return '<button class="pent-btn pcot-tab" data-p="' + t[0] + '" style="flex:1;opacity:.62" onclick="pcotPanel(\'' + t[0] + '\')">' + PI18n.s(t[1]) + '</button>';
        }).join('') + '</div>' +
      '<div id="pcotPanel"></div>';
    cv = document.getElementById('pcotCv'); ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    refreshHead(); refreshPanel();
    bindCanvas(); bindJoy();
    aiNextAt = Date.now() + 2500;
    if (raf) cancelAnimationFrame(raf); raf = 0; lastT = performance.now(); raf = requestAnimationFrame(loop);
    draw();
  };
  function bindCanvas() {
    cv.addEventListener('pointerdown', function (e) {
      var rect = cv.getBoundingClientRect();
      var x = (e.clientX - rect.left) / rect.width * W;
      var y = (e.clientY - rect.top) / rect.height * H;
      var r = roomOf(S.room);
      if (r.garden) {
        for (var i = 0; i < 6; i++) {
          var pr = plotRect(i);
          if (x >= pr.x && x <= pr.x + pr.w && y >= pr.y - 14 && y <= pr.y + pr.h + 12) { plotTap(i); return; }
        }
      }
      for (var j = 0; j < r.furn.length; j++) {
        var f = r.furn[j];
        if (x >= f.x - 4 && x <= f.x + f.w + 4 && y >= f.y - 8 && y <= f.y + f.h + 14) {
          user.tx = f.x + f.w / 2; user.ty = Math.min(H - 18, f.y + f.h + 24);
          pendingAct = { f: f };
          return;
        }
      }
      user.tx = Math.max(18, Math.min(W - 18, x));
      user.ty = Math.max(FLOOR_Y + 46, Math.min(H - 16, y));
      pendingAct = null;
    });
  }
  function bindJoy() {
    var joyEl = document.getElementById('pcotJoy'), knob = document.getElementById('pcotKnob');
    var active = false;
    function setKnob(dx, dy) { knob.style.left = (13 + dx * 11) + 'px'; knob.style.top = (13 + dy * 11) + 'px'; }
    joyEl.addEventListener('pointerdown', function (e) { active = true; joyEl.setPointerCapture(e.pointerId); move(e); });
    joyEl.addEventListener('pointermove', function (e) { if (active) move(e); });
    function end() { active = false; joy.x = 0; joy.y = 0; setKnob(0, 0); }
    joyEl.addEventListener('pointerup', end); joyEl.addEventListener('pointercancel', end); joyEl.addEventListener('lostpointercapture', end);
    if (!bindJoy._global) { bindJoy._global = true;
      var resetJoy = function () { joy.x = 0; joy.y = 0; var k = document.getElementById('pcotKnob'); if (k) { k.style.left = '13px'; k.style.top = '13px'; } };
      window.addEventListener('pointerup', resetJoy); window.addEventListener('blur', resetJoy); }
    function move(e) {
      var rect = joyEl.getBoundingClientRect();
      var dx = (e.clientX - rect.left - 22) / 18, dy = (e.clientY - rect.top - 22) / 18;
      var d = Math.hypot(dx, dy);
      if (d > 1) { dx /= d; dy /= d; }
      joy.x = Math.abs(dx) < 0.18 ? 0 : dx; joy.y = Math.abs(dy) < 0.18 ? 0 : dy;
      setKnob(dx, dy);
    }
  }
  function plotTap(i) {
    var pr = plotRect(i);
    user.tx = pr.x + pr.w / 2; user.ty = Math.min(H - 16, pr.y + pr.h + 26);
    var p = S.garden[i];
    if (!p) {
      S.garden[i] = { crop: S.seed || 0, at: Date.now(), watered: false };
      bubble(user, '种下' + CROPS[S.seed || 0].name);
      logAdd('你在小花园种了' + CROPS[S.seed || 0].name);
    } else if (cropStage(p) === 3) {
      var c = CROPS[p.crop];
      S.harvest[c.id] = (S.harvest[c.id] || 0) + 1;
      S.garden[i] = null;
      bubble(user, '收获' + c.name + '！');
      logAdd('你收获了' + c.name + '（共 ' + S.harvest[c.id] + '）');
      if (S.aiRoom === 'garden') setTimeout(function () { bubble(ai, '丰收啦！'); }, 600);
      refreshHead();
    } else if (!p.watered) {
      p.watered = true;
      bubble(user, '浇浇水💧');
      logAdd('你给' + CROPS[p.crop].name + '浇了水');
    } else {
      bubble(user, CROPS[p.crop].name + '还在长…');
    }
    save(); draw();
  }

  // 切后台/锁屏回来自愈：循环可能已被停掉、摇杆触摸状态可能卡死，回来就重置并重启
  function pcotResume() {
    joy.x = 0; joy.y = 0; pendingAct = null;
    var el = document.getElementById('paCottage');
    if (el && el.classList.contains('show') && cv && document.getElementById('pcotCv')) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0; lastT = performance.now(); raf = requestAnimationFrame(loop);
      draw();
    }
  }
  if(document.addEventListener)document.addEventListener('visibilitychange', function () { if (!document.hidden) pcotResume(); else { joy.x = 0; joy.y = 0; } });
  if(window.addEventListener){window.addEventListener('pageshow', pcotResume);window.addEventListener('focus', pcotResume);}
  window.pcotResume = pcotResume;
  window.pcotRoom = function (id) {
    if (!ROOMS.some(function (r) { return r.id === id; })) return;
    S.room = id; save();
    user.x = user.tx = 60; user.y = user.ty = 220; pendingAct = null;
    document.getElementById('pcotRooms').innerHTML = roomTabsHTML();
    var sr = document.getElementById('pcotSeedRow');
    if (sr) sr.style.display = id === 'garden' ? 'flex' : 'none';
    refreshHead(); draw();
  };
  window.pcotSeed = function (i) { S.seed = clampIdx(i, CROPS.length, 0); save();
    var sr = document.getElementById('pcotSeedRow'); if (sr) sr.innerHTML = seedRowHTML(); };
  window.pcotSend = cottageSend;
  window.pcotInteract = interact;
  window.pcotActDrawer = function () {
    var d = document.getElementById('pcotActDrawer'), b = document.getElementById('pcotActBtn');
    if (!d) return;
    var open = d.style.display === 'none';
    d.style.display = open ? 'grid' : 'none';
    if (b) b.textContent = open ? PI18n.t("b674a68a090da4") : PI18n.t("e58664e119117c");
  };
  window.pcotActPick = function (kind) {
    var d = document.getElementById('pcotActDrawer'), b = document.getElementById('pcotActBtn');
    if (d) d.style.display = 'none';
    if (b) b.textContent = PI18n.t("e58664e119117c");
    interact(kind);
  };
  window.pcotAiDress = function () { aiDressUp(true); };
  window.pcotPanel = function (p) { panel = panel === p ? '' : p; refreshPanel(); };
  window.pcotLook = function (who, field, val) {
    var look = who === 'user' ? S.userLook : S.aiLook;
    var lens = { gender: GENDERS.length, hair: HAIRS.length, face: FACES.length,
      cloth: CLOTHS.length, acc: ACCS.length, skinIdx: SKINS.length,
      hairColor: HAIR_COLORS.length, clothColor: COLORS.length };
    if (!(field in lens)) return;
    look[field] = clampIdx(val, lens[field], 0);
    save(); refreshPanel(); draw();
  };
  window.pcotStyle = function (i) {
    if (!(i >= 0 && i < STYLES.length)) return;
    S.style = i; save(); logAdd('小屋风格换成「' + STYLES[i].name + '」'); refreshPanel(); draw();
  };
  window.pcotJoyToggle = function () {
    S.joyHidden = !S.joyHidden; save();
    var j = document.getElementById('pcotJoy'), b = document.getElementById('pcotJoyBtn');
    if (j) j.style.display = S.joyHidden ? 'none' : 'block';
    if (b) { b.textContent = S.joyHidden ? '🎮' : '⌄'; b.style.bottom = S.joyHidden ? '7px' : '55px'; }
    joy.x = 0; joy.y = 0;
  };
  window.pcotAiCfg = function (field, val) {
    S.aiCfg = aiCfgOf(S);
    if (field === 'freq' && AI_FREQ[val]) S.aiCfg.freq = val;
    else if (field === 'scope') S.aiCfg.scope = val === 'room' ? 'room' : 'house';
    else if (field === 'visit' || field === 'furn' || field === 'dress') S.aiCfg[field] = !!val;
    else return;
    save(); refreshPanel(); draw();
  };
  window.pcotSwitch = function (id, on) {
    if (id !== 'fgAI' && id !== 'bgAI') return;
    S[id] = !!on; S.lastBg = Date.now(); save();
    logAdd((id === 'bgAI' ? '后台 AI 操控' : '进小屋 AI 操控') + (on ? '已开启（会消耗 API）' : '已关闭（本地规则）'));
    if (typeof pnotify === 'function') {
      pnotify({ title: on ? PI18n.t("1559a74ebad5d3") : PI18n.t("00c26ce902dd72"),
        text: on ? PI18n.t("d3fe007fc1b192") + (id === 'bgAI' ? PI18n.t("ace19ba4c8031d") : '') : PI18n.t("1f4d0a61c3e35c"), icon: '🏠' });
    }
  };
  // 测试/调试入口
  window._pcot = { state: function () { return S; }, rooms: ROOMS, crops: CROPS, cropStage: cropStage, key: key, logMax: LOG_MAX, styles: STYLES, genders: GENDERS, hairs: HAIRS, cloths: CLOTHS, logAdd: logAdd, load: load, furnEffect: FURN_EFFECT, dayPhase: dayPhase, decayStats: decayStats, doFurnAct: doFurnAct, tvChannels: TV_CHANNELS, aiCfgOf: aiCfgOf, aiFreq: AI_FREQ };
})();

window.prCottage=function(){pentVueMount('cottage');};
