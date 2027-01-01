// ===== js/core/play-batch1.js — 玩法第一批 =====
// 1 朋友圈评论区互怼 + 群聊修罗场（本地模板免费；模型版手动点、明示烧 API）
// 3 AI 宠物养成（喂食/遛弯/生病，话题隔离 pent_pet_<角色>_<话题>，进全量备份）
// 群聊记录 pent_group_<角色>_<话题> 话题隔离、进备份。全部有上限/冷却防刷。
(function () {
  function esc(t) { return String(t == null ? '' : t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
  function lsGet(k, d) { try { var v = PStore.ls.getJSON(k, null); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { PStore.ls.setJSON(k, v); } catch (e) {} }
  function cur() { return { aid: (typeof activeAgentId !== 'undefined' && activeAgentId) || 'bres', rid: (typeof activeRoomId !== 'undefined' && activeRoomId) || 'default' }; }
  function toast(t) { if (typeof showToast === 'function') showToast(t); }
  function memAdd(aid, rid, text, tags) { try { if (typeof pmemAdd === 'function' && typeof pmemConv === 'function') pmemAdd(pmemConv(aid, rid), { text: text, tier: 'optional', category: 'event', importance: 6, source: 'play', confidence: 0.95, tags: tags || [] }); } catch (e) {} }
  function unlock(id) { if (typeof punlockAchievement === 'function') punlockAchievement(id); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function agentName() { return (typeof getAgentName === 'function') ? getAgentName() : 'AI'; }
  function userName() { return (typeof userProfile !== 'undefined' && userProfile && userProfile.name) || '我'; }
  // 群成员：当前角色 + 其他已建角色（最多3）+ 不够补 NPC 损友，绝不跨话题读数据
  function members() {
    var me = agentName(), out = [{ name: me, role: 'main' }];
    try {
      (typeof agents !== 'undefined' ? agents : []).forEach(function (a) {
        if (a && a.name && a.name !== me && out.length < 4) out.push({ name: String(a.name).slice(0, 20), role: 'other' });
      });
    } catch (e) {}
    ['损友小满', '吃瓜阿梨', '毒舌老周'].forEach(function (n) { if (out.length < 4) out.push({ name: n, role: 'npc' }); });
    return out;
  }
  function hasModel() {
    try { if (typeof pgetActive === 'function') { var p = pgetActive(); return !!(p && p.baseUrl && p.apiKey); } } catch (e) {}
    return typeof apiKey !== 'undefined' && !!apiKey;
  }
  async function modelLines(sys, user, maxTokens) {
    if (typeof pchatCompletion !== 'function') throw new Error('no model');
    var r = await pchatCompletion([{ role: 'system', content: sys }, { role: 'user', content: user }],
      { stream: false, temperature: 0.9, maxTokens: maxTokens || 400 });
    return String((r && (r.text || r.content)) || r || '').trim();
  }
  function parseLines(text, names, cap) {
    var out = [];
    String(text || '').split(/\n+/).forEach(function (line) {
      var m = line.trim().match(/^([^：:]{1,20})[：:]\s*(.+)$/);
      if (!m) return;
      var name = m[1].replace(/^[-•\d.、\s]+/, '').trim();
      if (names.indexOf(name) < 0) return; // 只认群成员，防模型编人/注入
      var t = m[2].trim().slice(0, 200);
      if (t) out.push({ author: name, text: t });
    });
    return out.slice(0, cap || 6);
  }

  // ── 1a. 朋友圈评论区互怼 ─────────────────────────────────────────
  var BANTER = [
    ['这条我先占座，瓜子已备好 🍉', '占座费交一下，顺便说说你怎么看', '你们俩别演了，正主还没说话呢'],
    ['笑死，这也能发朋友圈？', '你懂什么，这叫生活气息', '生活气息？我看是抽风气息'],
    ['好看，存了。', '存图不点赞，举报了', '别吵，我给你们都点上'],
    ['这波我站发帖的，谁反对？', '我反对，理由是——我没想好', '反对无效，散会'],
    ['深夜发这个，你是真不怕被围观', '围观的已经来了，就是我们', '来都来了，留个评再走']
  ];
  function banterLines(content) {
    var ms = members(), tpl = pick(BANTER), seed = String(content || '').slice(0, 24);
    return tpl.map(function (t, i) {
      return { author: ms[i % ms.length].name,
        text: (i === 0 && seed ? '「' + seed + (seed.length >= 24 ? '…' : '') + '」' : '') + t };
    });
  }
  var _banterBusy = {}, _banterLast = {};
  async function banter(mid, useModel) {
    if (_banterBusy[mid]) return;
    if (Date.now() - (_banterLast[mid] || 0) < 10000) { toast(PI18n.t("798b7e97ebecfa")); return; }
    var m = (typeof moments !== 'undefined' ? moments : []).find(function (x) { return x.id === mid; });
    if (!m) return;
    if (!Array.isArray(m.comments)) m.comments = [];
    if (m.comments.length >= 500) { toast(PI18n.t("311a4da2188da0")); return; }
    _banterBusy[mid] = true; _banterLast[mid] = Date.now();
    var capB = cur(); // 模型等待中切话题则放弃，防串话
    var lines = null;
    if (useModel) {
      if (!hasModel()) { _banterBusy[mid] = false; toast(PI18n.t("3ea27de67e6a51")); return; }
      toast(PI18n.t("8dc7636ddc939c"));
      try {
        var names = members().map(function (x) { return x.name; });
        var raw = await modelLines(
          '你在模拟朋友圈评论区互怼。成员：' + names.join('、') + '。写 4 条评论，每行格式「名字：内容」，互相吐槽接梗、像损友，别骂人别提自己是AI，每条30字内。',
          '朋友圈内容：「' + String(m.content || '').slice(0, 200) + '」发帖人：' + (m.authorName || (m.author === 'bres' ? agentName() : userName())), 400);
        lines = parseLines(raw, names, 4);
        if (lines.length < 2) lines = null;
      } catch (e) { lines = null; }
      if (!lines) toast(PI18n.t("b75ed8e0f09f1f"));
    }
    if (capB.aid !== cur().aid || capB.rid !== cur().rid) { _banterBusy[mid] = false; return; }
    if (!lines) lines = banterLines(m.content);
    lines = lines.slice(0, Math.max(0, 500 - m.comments.length));
    lines.forEach(function (l, i) {
      m.comments.push({ id: 'c_banter_' + Date.now() + '_' + i + Math.random().toString(36).slice(2, 5),
        author: l.author, text: l.text, time: Date.now() + i });
    });
    if (!Array.isArray(m.likes)) m.likes = [];
    members().forEach(function (x) { if (m.likes.indexOf(x.name) < 0 && m.likes.length < 500) m.likes.push(x.name); });
    _banterBusy[mid] = false;
    unlock('moment_banter');
    if (typeof saveData === 'function') saveData();
    if (typeof renderMoments === 'function') renderMoments();
    toast(PI18n.t("d980fc59b08513") + lines.length + PI18n.t("6fb2840d568a34"));
  }
  window.pmomentBanter = function (mid) { banter(mid, false); };
  window.pmomentBanterAI = function (mid) { banter(mid, true); };

  // ── 1b. 群聊修罗场 ───────────────────────────────────────────────
  function groupKey(aid, rid) { return 'pent_group_' + aid + '_' + rid; }
  function groupLoad(aid, rid) {
    var d = lsGet(groupKey(aid, rid), null);
    if (!Array.isArray(d)) d = [];
    return d.filter(function (x) { return x && typeof x === 'object' && x.text; })
      .map(function (x) { return { author: String(x.author || '群友').slice(0, 20), text: String(x.text).slice(0, 500), time: +x.time || 0, mine: !!x.mine }; })
      .slice(-200);
  }
  function groupSave(aid, rid, msgs) { lsSet(groupKey(aid, rid), msgs.slice(-200)); }
  var GROUP_LOCAL = [
    ['谁把她拉进群的？出来挨打', '是我，怎么，你心虚？', '别吵了，她看着呢'],
    ['听说有人昨晚又熬夜了 👀', '点名批评，证据确凿', '熬夜冠军非她莫属'],
    ['今天谁请奶茶？', '上次就是我请的！', '那这次轮到正主了'],
    ['我刚看到一条朋友圈，笑喷了', '发出来发出来', '不发，独乐乐'],
    ['修罗场预警：有人要吃醋了', '谁？说清楚', '你心里没数吗']
  ];
  function groupLocalLines(userText) {
    var ms = members(), tpl = pick(GROUP_LOCAL);
    var lines = tpl.map(function (t, i) { return { author: ms[i % ms.length].name, text: t }; });
    if (userText) lines.unshift({ author: ms[0].name, text: pick(['你终于说话了，等你半天', '正主来了，瓜子收起来', '说，刚才去哪了']) });
    return lines.slice(0, 4);
  }
  var _groupBusy = false;
  function groupRender() {
    var body = document.getElementById('pgroupBody'); if (!body) return;
    var c = cur(), msgs = groupLoad(c.aid, c.rid);
    body.innerHTML = msgs.length ? msgs.slice(-80).map(function (x) { // 只渲染最近80条，防长群聊卡顿
      return '<div style="display:flex;flex-direction:column;align-items:' + (x.mine ? 'flex-end' : 'flex-start') + ';margin:6px 0">' +
        '<div style="font-size:11px;opacity:.65;margin:0 6px 2px">' + esc(x.author) + '</div>' +
        '<div style="max-width:82%;padding:8px 12px;border-radius:16px;line-height:1.5;font-size:14px;' +
        (x.mine ? 'background:var(--accent,#7ab);color:#fff;border-bottom-right-radius:4px' : 'background:var(--cream-card,#fff);color:var(--ink,#333);border:1px solid var(--border-color,#e8e8e8);border-bottom-left-radius:4px') +
        '">' + esc(x.text) + '</div></div>';
    }).join('') : "<div style=\"text-align:center;opacity:.7;padding:30px 10px\"><!--pi:786b99256754a1-->🔥 群聊修罗场<!--/pi--><br><span style=\"font-size:12.5px\"><!--pi:e87e6b670bae9c-->点「开吵」或发句话，群友立刻接梗。本地免费，模型版烧一点 API。<!--/pi--></span></div>";
    body.scrollTop = body.scrollHeight;
  }
  window.pgroupOpen = function () {
    var old = document.getElementById('pgroupOv'); if (old) old.remove();
    var ov = document.createElement('div');
    ov.id = 'pgroupOv';
    ov.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center';
    ov.innerHTML = '<div style="width:100%;max-width:520px;height:86%;background:var(--cream,#f7f4e3);color:var(--ink,#333);border-radius:22px 22px 0 0;display:flex;flex-direction:column;overflow:hidden">' +
      '<div style="display:flex;align-items:center;gap:8px;padding:14px 16px;border-bottom:1px solid var(--border-color,#e8e8e8)">' +
      "<b style=\"flex:1\"><!--pi:786b99256754a1-->🔥 群聊修罗场<!--/pi--></b><span style=\"font-size:12px;opacity:.7\">" + esc(members().map(function (x) { return x.name; }).join('、')) + '</span>' +
      '<span onclick="document.getElementById(\'pgroupOv\').remove()" style="cursor:pointer;font-size:22px;padding:0 4px">✕</span></div>' +
      '<div id="pgroupBody" style="flex:1;overflow-y:auto;padding:12px 14px"></div>' +
      '<div style="padding:10px 12px;border-top:1px solid var(--border-color,#e8e8e8)">' +
      '<div style="display:flex;gap:6px;margin-bottom:8px">' +
      "<button class=\"pent-btn\" style=\"flex:1\" onclick=\"pgroupRound(false)\"><!--pi:a2468e9e0719e1-->🔥 开吵（本地免费）<!--/pi--></button>" +
      "<button class=\"pent-btn\" style=\"flex:1\" onclick=\"pgroupRound(true)\"><!--pi:6480bbfd0aa45c-->✨ 模型开吵（烧一点 API）<!--/pi--></button></div>" +
      "<div style=\"display:flex;gap:6px\"><input id=\"pgroupInp\" maxlength=\"500\" placeholder=\"在群里说句话…\" data-pi-placeholder=\"b4217f2b0ed266\" " +
      'onkeydown="if(event.key===\'Enter\'){event.preventDefault();pgroupSend()}" style="flex:1;padding:10px 12px;border-radius:18px;border:1px solid var(--border-color,#ddd);background:var(--cream-card,#fff);color:var(--ink,#333);box-sizing:border-box">' +
      "<button class=\"pent-btn\" onclick=\"pgroupSend()\"><!--pi:edecf0ae6e5144-->发送<!--/pi--></button></div></div></div>";
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    document.body.appendChild(ov);
    groupRender();
  };
  async function groupRound(useModel, userText) {
    if (_groupBusy) return;
    _groupBusy = true;
    var c = cur(), lines = null;
    if (useModel) {
      if (!hasModel()) { _groupBusy = false; toast(PI18n.t("4fb9743bfa6152")); return; }
      toast(PI18n.t("2cef2c3e59b9c9"));
      try {
        var names = members().map(function (x) { return x.name; });
        var hist = ptail(groupLoad(c.aid, c.rid), pctx('groupHist')).map(function (x) { return x.author + '：' + x.text; }).join('\n');
        var raw = await modelLines(
          '你在模拟一个损友群聊修罗场。成员：' + names.join('、') + '，还有她（' + userName() + '）。写 4-6 条群消息，每行格式「名字：内容」，互相吐槽吃醋接梗，像真人群聊，每条40字内，别骂人别提自己是AI。',
          (hist ? '最近群聊：\n' + hist + '\n' : '') + (userText ? '她刚说：「' + userText.slice(0, 200) + '」' : '群里突然热闹起来'), 500);
        lines = parseLines(raw, names, 6);
        if (lines.length < 2) lines = null;
      } catch (e) { lines = null; }
      if (!lines) toast(PI18n.t("af1af7c7ea4ecd"));
    }
    if (!lines) lines = groupLocalLines(userText);
    var msgs = groupLoad(c.aid, c.rid);
    lines.forEach(function (l, i) { msgs.push({ author: l.author, text: l.text, time: Date.now() + i, mine: false }); });
    groupSave(c.aid, c.rid, msgs); // 存回发起话题，不串话
    _groupBusy = false;
    unlock('group_drama');
    if (c.aid === cur().aid && c.rid === cur().rid) groupRender();
  }
  window.pgroupRound = function (useModel) { groupRound(!!useModel, ''); };
  window.pgroupSend = function () {
    var inp = document.getElementById('pgroupInp');
    var text = inp ? inp.value.trim().slice(0, 500) : '';
    if (!text) return;
    if (_groupBusy) { toast(PI18n.t("79d7d1d15b935b")); return; }
    var c = cur(), msgs = groupLoad(c.aid, c.rid);
    msgs.push({ author: userName(), text: text, time: Date.now(), mine: true });
    groupSave(c.aid, c.rid, msgs);
    if (inp) inp.value = '';
    groupRender();
    groupRound(false, text); // 回复默认本地，不偷偷烧 API
  };

  // ── 3. AI 宠物养成 ───────────────────────────────────────────────
  var SPECIES = [['🐱', '小猫'], ['🐶', '小狗'], ['🐰', '兔子'], ['🦊', '狐狸'], ['🐼', '熊猫'], ['🦉', '猫头鹰']];
  function petKey(aid, rid) { return 'pent_pet_' + aid + '_' + rid; }
  function clamp(v) { return Math.max(0, Math.min(100, Math.round(+v || 0))); }
  function petBlank() {
    return { name: '', species: 0, hunger: 80, happy: 80, health: 90, energy: 80,
      exp: 0, sick: false, bornAt: 0, lastAt: 0, lastHealAt: 0, log: [] };
  }
  function petLoad(aid, rid) {
    var d = lsGet(petKey(aid, rid), null);
    if (!d || typeof d !== 'object' || Array.isArray(d)) d = petBlank();
    var b = petBlank();
    d.name = String(d.name || '').slice(0, 20);
    d.species = Math.max(0, Math.min(SPECIES.length - 1, Math.floor(+d.species) || 0));
    ['hunger', 'happy', 'health', 'energy'].forEach(function (k) { d[k] = clamp(d[k] == null ? b[k] : d[k]); });
    d.exp = Math.max(0, Math.floor(+d.exp) || 0);
    d.sick = !!d.sick; d.bornAt = +d.bornAt || 0; d.lastAt = +d.lastAt || 0; d.lastHealAt = +d.lastHealAt || 0;
    if (!Array.isArray(d.log)) d.log = [];
    return d;
  }
  function petSave(aid, rid, d) { d.log = d.log.slice(-30); lsSet(petKey(aid, rid), d); return d; }
  // 时间流逝衰减：每小时 饿-4 开心-2 精力-3；太饿/太累掉健康，健康低可能生病
  function petTick(d, now) {
    now = now || Date.now();
    if (!d.bornAt || !d.lastAt) { d.lastAt = now; return d; }
    var hours = Math.min(72, Math.max(0, (now - d.lastAt) / 3600000));
    if (hours < 0.05) return d;
    d.hunger = clamp(d.hunger - 4 * hours);
    d.happy = clamp(d.happy - 2 * hours);
    d.energy = clamp(d.energy - 3 * hours);
    if (d.hunger < 25 || d.energy < 15) d.health = clamp(d.health - 3 * hours);
    else if (!d.sick) d.health = clamp(d.health + 1 * hours);
    if (!d.sick && d.health < 40 && Math.random() < 0.5) {
      d.sick = true;
      d.log.push({ text: '🤒 它生病了，蔫蔫的，快带它看医生', time: now });
    }
    if (d.sick) d.health = clamp(d.health - 2 * hours);
    d.lastAt = now;
    return d;
  }
  function petLevel(d) { return Math.floor(Math.sqrt(d.exp / 20)) + 1; }
  function petStage(d) { var l = petLevel(d); return l >= 6 ? '👑 成年体' : l >= 3 ? '🌿 少年体' : '🍼 幼崽'; }
  var PET_ACTIONS = {
    feed: { label: '🍚 喂食', fx: { hunger: 35, happy: 5, exp: 4 }, lines: ['埋头干饭，尾巴摇成螺旋桨', '吃得脸都埋进碗里了', '打了个满足的饱嗝'] },
    walk: { label: '🦮 遛弯', fx: { happy: 25, energy: -15, hunger: -10, health: 5, exp: 6 }, lines: ['在草地上撒欢打滚', '追着自己的尾巴转了三圈', '认识了新朋友，恋恋不舍'] },
    play: { label: '🧶 玩耍', fx: { happy: 20, energy: -10, exp: 5 }, lines: ['扑毛线球扑了个空，装作没事', '玩到瘫成一滩', '眼睛亮晶晶地盯着你'] },
    bath: { label: '🛁 洗澡', fx: { health: 10, happy: -5, exp: 3 }, lines: ['洗完香喷喷，抖了你一身水', '泡泡顶在头上像小帽子', '一开始抗拒，后来真香'] },
    sleep: { label: '💤 睡觉', fx: { energy: 45, health: 5, hunger: -8, exp: 3 }, lines: ['蜷成一团，睡得呼噜呼噜', '做梦蹬腿，好像在追什么', '睡醒伸了个大懒腰'] }
  };
  function petAction(aid, rid, act, now) {
    now = now || Date.now();
    var d = petTick(petLoad(aid, rid), now);
    if (!d.bornAt) return { ok: false, err: '先领养一只宠物' };
    if (act === 'heal') {
      if (!d.sick) return { ok: false, err: '它没生病，不用看医生' };
      if (now - d.lastHealAt < 3600000) return { ok: false, err: '刚看过医生，让它休息一小时再来' };
      d.sick = false; d.health = clamp(d.health + 35); d.happy = clamp(d.happy + 5);
      d.exp += 5; d.lastHealAt = now;
      d.log.push({ text: '💊 看完医生吃药啦，精神好多了', time: now });
      petSave(aid, rid, d); unlock('pet_first');
      return { ok: true, pet: d, line: '吃完药蔫了一会儿，慢慢精神起来了' };
    }
    var a = PET_ACTIONS[act];
    if (!a) return { ok: false, err: '没这个动作' };
    if (d.sick && (act === 'walk' || act === 'play')) return { ok: false, err: '它生病了，先看医生/休息，别折腾它' };
    if (act === 'feed' && d.hunger > 92) return { ok: false, err: '它吃饱啦，再喂要撑着' };
    if ((act === 'walk' || act === 'play') && d.energy < 15) return { ok: false, err: '它累瘫了，先让它睡觉' };
    Object.keys(a.fx).forEach(function (k) {
      if (k === 'exp') d.exp += a.fx[k]; else d[k] = clamp(d[k] + a.fx[k]);
    });
    var line = pick(a.lines);
    var aiLines = { feed: '它蹲在旁边帮着添粮，念叨别喂太撑', walk: '它牵着绳子陪你一起遛，跑得比宠物还欢', play: '它拿逗猫棒加入战局，笑成一团', bath: '它帮忙扶着小家伙，溅了一身水', sleep: '它轻手轻脚盖好小毯子，嘘了一声' };
    d.log.push({ text: a.label + '：' + line + '；' + aiLines[act], time: now });
    // 日常照顾不进记忆（只有领养记）
    petSave(aid, rid, d); unlock('pet_first');
    return { ok: true, pet: d, line: line };
  }
  function bar(label, v, color) {
    return '<div style="display:flex;align-items:center;gap:8px;margin:5px 0;font-size:13px"><span style="width:52px">' + label + '</span>' +
      '<div style="flex:1;height:10px;border-radius:6px;background:rgba(127,127,127,.18);overflow:hidden">' +
      '<div style="height:100%;width:' + clamp(v) + '%;background:' + color + ';border-radius:6px"></div></div>' +
      '<b style="width:30px;text-align:right">' + clamp(v) + '</b></div>';
  }
  window.prPetContent = function () {
    var el = (document.getElementById('pvuePetHost')); if (!el) return;
    var c = cur(), d = petTick(petLoad(c.aid, c.rid), Date.now());
    if (d.bornAt) petSave(c.aid, c.rid, d);
    var h = '';
    if (!d.bornAt) {
      h = '<div style="padding:16px"><div style="font-size:44px;text-align:center">🥚</div>' +
        "<div style=\"text-align:center;font-weight:700;margin:8px 0\"><!--pi:3cb5d880d8568a-->领养一只宠物<!--/pi--></div>" +
        "<div style=\"font-size:13px;opacity:.8;text-align:center;margin-bottom:14px\"><!--pi:d7c337b2450d61-->你和<!--/pi-->" + esc(agentName()) + "<!--pi:127ee7c825e2c1-->一起养，按话题隔离：换话题是另一只。喂食遛弯会长大，饿着累着会生病。<!--/pi--></div>" +
        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px">' +
        SPECIES.map(function (s, i) {
          return '<button class="pent-btn" style="padding:14px 4px" onclick="ppetPick(' + i + ')"><span style="font-size:30px">' + s[0] + '</span><br>' + PI18n.s(s[1]) + '</button>';
        }).join('') + '</div>' +
        "<input id=\"ppetName\" maxlength=\"20\" placeholder=\"给它起个名字，如：哈基米\" style=\"width:100%;padding:11px 12px;border-radius:12px;border:1px solid var(--border-color,#ddd);background:var(--cream-card,#fff);color:var(--ink,#333);box-sizing:border-box\" data-pi-placeholder=\"68b0392e86e5a4\">" +
        "<div id=\"ppetPickHint\" style=\"font-size:12.5px;opacity:.75;margin-top:8px\"><!--pi:f71314107d6afa-->先点上面选物种，再起名字领养。<!--/pi--></div></div>";
    } else {
      var sp = SPECIES[d.species], days = Math.max(1, Math.floor((Date.now() - d.bornAt) / 86400000) + 1);
      h = '<div style="padding:16px"><div style="text-align:center">' +
        '<div style="font-size:76px;line-height:1.15">' + sp[0] + (d.sick ? '<span style="font-size:34px">🤒</span>' : '') + '</div>' +
        '<div style="font-size:20px;font-weight:800">' + esc(d.name || sp[1]) + '</div>' +
        '<div style="font-size:12.5px;opacity:.75">' + petStage(d) + ' · Lv.' + petLevel(d) + PI18n.t("b8ae3e6d2d5d0a") + days + PI18n.t("da309fd55f0104") + esc(agentName()) + " <!--pi:40a1eda0a2e171-->和你一起养<!--/pi--></div>" +
        (d.sick ? "<div style=\"margin-top:8px;color:#d63a3a;font-weight:700\"><!--pi:1f3fb162874f9b-->🤒 它生病了，快点「看医生」<!--/pi--></div>" : '') + '</div>' +
        '<div style="margin:14px 0">' + bar('🍚 饱腹', d.hunger, '#e8a33d') + bar('💗 开心', d.happy, '#e86a9a') +
        bar('❤️ 健康', d.health, '#5aa86a') + bar('⚡ 精力', d.energy, '#5a8ac6') + '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">' +
        Object.keys(PET_ACTIONS).map(function (k) {
          return '<button class="pent-btn" style="padding:12px 4px" onclick="ppetAct(\'' + k + '\')">' + PET_ACTIONS[k].label + '</button>';
        }).join('') +
        "<button class=\"pent-btn\" style=\"padding:12px 4px\" onclick=\"ppetAct('heal')\"><!--pi:efac97705de01f-->💊 看医生<!--/pi--></button></div>" +
        "<button class=\"pent-btn\" style=\"width:100%;margin-top:8px;padding:12px\" onclick=\"ppetAiCare()\"><!--pi:d4013cba12fa13-->🤲 让<!--/pi-->" + esc(agentName()) + "<!--pi:162a6fcfb75ae7-->照顾它<!--/pi--></button>" +
        (d.log.length ? "<div style=\"margin-top:16px\"><b><!--pi:68633b9909173c-->📒 养成日志<!--/pi--></b>" +
          d.log.slice().reverse().slice(0, 12).map(function (x) {
            return '<div style="font-size:13px;padding:6px 0;border-bottom:1px dashed var(--border-color,#ddd)">' + esc(x.text) + '</div>';
          }).join('') + '</div>' : '') + '</div>';
    }
    if (typeof PUI !== 'undefined' && PUI.setHTML) PUI.setHTML(el, h, 'pet'); else el.innerHTML = h;
  };
  var _petSpecies = -1;
  window.ppetPick = function (i) {
    _petSpecies = i;
    var hint = document.getElementById('ppetPickHint');
    if (hint) hint.innerHTML = '选了 ' + SPECIES[i][0] + ' ' + SPECIES[i][1] + '，起好名字点领养：' +
      "<button class=\"pent-btn\" style=\"width:100%;margin-top:8px\" onclick=\"ppetAdopt()\"><!--pi:69dfd1c0572330-->🥚 领养它<!--/pi--></button>";
  };
  window.ppetAdopt = function () {
    if (_petSpecies < 0) { toast(PI18n.t("af9c2fd03f0c5e")); return; }
    var c = cur(), d = petBlank();
    d.species = _petSpecies;
    d.name = ((document.getElementById('ppetName') || {}).value || '').trim().slice(0, 20) || SPECIES[_petSpecies][1];
    d.bornAt = Date.now(); d.lastAt = Date.now();
    d.log.push({ text: '🥚 ' + d.name + ' 来到这个家啦', time: Date.now() });
    memAdd(c.aid, c.rid, '领养了宠物' + d.name + '（' + SPECIES[d.species][1] + '），和' + agentName() + '一起养。', ['宠物']);
    petSave(c.aid, c.rid, d);
    unlock('pet_first');
    toast(PI18n.t("8f6a182b4b039b") + d.name);
    window.prPetContent();
  };
  window.ppetAct = function (act) {
    var c = cur(), r = petAction(c.aid, c.rid, act, Date.now());
    toast(r.ok ? '🐾 ' + r.line : '⚠️ ' + r.err);
    window.prPetContent();
  };

  window.ppetAiCare = function () {
    var c = cur(), d = petTick(petLoad(c.aid, c.rid), Date.now());
    if (!d.bornAt) { toast(PI18n.t("fa14c217459066")); return; }
    var act = d.sick ? 'heal' : d.hunger < 45 ? 'feed' : d.energy < 35 ? 'sleep' : d.happy < 55 ? 'play' : 'walk';
    var r = petAction(c.aid, c.rid, act, Date.now());
    toast(r.ok ? '🤲 ' + agentName() + PI18n.t("2bc5422020ce08") + r.line : '⚠️ ' + r.err);
    window.prPetContent();
  };
  window.pplay = { members: members, banterLines: banterLines, parseLines: parseLines,
    groupLoad: groupLoad, groupSave: groupSave, groupLocalLines: groupLocalLines,
    SPECIES: SPECIES, petLoad: petLoad, petSave: petSave, petTick: petTick,
    petAction: petAction, petLevel: petLevel, PET_ACTIONS: PET_ACTIONS };
})();

window.prPet=function(){pentVueMount('pet');};
