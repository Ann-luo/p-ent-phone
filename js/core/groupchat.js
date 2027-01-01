// ===== js/core/groupchat.js — 真群聊 =====
// 按「智能体::话题」为单位拉人进群（同位体可同群）；回复规则用户可控
// （谁回复/每轮条数/顺序）；成员可互相 @；后台活动默认关、明示 API；
// 退群/踢人/删群/新建群/群主（用户或 AI）/禁言，模拟真实群聊。
// 数据 pent_groups（进全量备份）；群消息每群留 300 条；群聊进记忆按
// 聊天记忆规则门控：只有必须记清单/重要事才记进在场成员自己话题的
// 记忆宫殿，日常闲聊不记；群聊动态按可调条数进聊天上下文。
(function () {
  'use strict';
  var KEY = 'pent_groups';
  function esc(t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function lsGet(k, d) { try { var v = PStore.ls.getJSON(k, null); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { PStore.ls.setJSON(k, v); } catch (e) {} }
  function toast(t) { if (typeof showToast === 'function') showToast(t); }
  function userName() { return (typeof userProfile !== 'undefined' && userProfile && userProfile.name) || '我'; }
  function cur() { return { aid: (typeof activeAgentId !== 'undefined' && activeAgentId) || 'bres', rid: (typeof activeRoomId !== 'undefined' && activeRoomId) || 'default' }; }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // 可拉的成员：全部智能体 × 全部话题（话题为单位）
  function allMembers() {
    var out = [];
    try {
      var _seen = {}, _list = [];
      [(typeof agents !== 'undefined' ? agents : []), lsGet('pent_agents_list', [])].forEach(function (src) {
        (Array.isArray(src) ? src : []).forEach(function (a) {
          if (a && a.id && !_seen[a.id]) { _seen[a.id] = 1; _list.push(a); }
        });
      });
      _list.forEach(function (a) {
        if (!a || !a.id) return;
        var rl = (typeof rooms !== 'undefined' && rooms[a.id] && rooms[a.id].length) ? rooms[a.id] : [{ id: 'default', name: '日常' }];
        rl.forEach(function (r) {
          out.push({ key: a.id + '::' + r.id, aid: a.id, rid: r.id,
            name: String(a.name || a.id).slice(0, 20), roomName: String(r.name || r.id).slice(0, 20),
            persona: String(a.personaTemplate || '').slice(0, 300) });
        });
      });
    } catch (e) {}
    if (!out.length) out.push({ key: 'bres::default', aid: 'bres', rid: 'default', name: 'AI助手', roomName: '日常', persona: '' });
    return out;
  }
  function normGroup(g) {
    if (!g || typeof g !== 'object') return null;
    var members = (Array.isArray(g.members) ? g.members : []).filter(function (m) { return m && m.key; })
      .map(function (m) { return { key: String(m.key).slice(0, 80), aid: String(m.aid || '').slice(0, 40),
        rid: String(m.rid || '').slice(0, 40), name: String(m.name || '群友').slice(0, 20),
        roomName: String(m.roomName || '').slice(0, 20) }; }).slice(0, 12);
    var rules = (g.rules && typeof g.rules === 'object') ? g.rules : {};
    var bg = (g.bg && typeof g.bg === 'object') ? g.bg : {};
    return {
      id: String(g.id || ('g' + Date.now().toString(36))).slice(0, 40),
      name: String(g.name || '群聊').slice(0, 30),
      owner: String(g.owner || 'me').slice(0, 80), // 'me' 或成员 key
      members: members,
      left: !!g.left,
      muted: (g.muted && typeof g.muted === 'object' && !Array.isArray(g.muted)) ? g.muted : {},
      rules: {
        mode: ['all', 'mention', 'round', 'random'].indexOf(rules.mode) >= 0 ? rules.mode : 'all',
        perRound: Math.max(1, Math.min(8, parseInt(rules.perRound, 10) || 4)),
        order: rules.order === 'random' ? 'random' : 'seq',
        useModel: !!rules.useModel
      },
      bg: { on: !!bg.on, intervalMin: Math.max(5, Math.min(1440, parseInt(bg.intervalMin, 10) || 60)), lastAt: +bg.lastAt || 0 },
      msgs: (Array.isArray(g.msgs) ? g.msgs : []).filter(function (x) { return x && x.text; })
        .map(function (x) { return { author: String(x.author || '群友').slice(0, 20), key: String(x.key || '').slice(0, 80),
          text: String(x.text).slice(0, 500), time: +x.time || 0, mine: !!x.mine, sys: !!x.sys }; }).slice(-300),
      memLog: (Array.isArray(g.memLog) ? g.memLog : []).filter(function (x) { return x && x.h; })
        .map(function (x) { return { h: String(x.h).slice(0, 40), time: +x.time || 0 }; }).slice(-50),
      createdAt: +g.createdAt || Date.now()
    };
  }
  function loadGroups() {
    var d = lsGet(KEY, []);
    if (!Array.isArray(d)) d = [];
    return d.map(normGroup).filter(Boolean).slice(0, 30);
  }
  function saveGroups(gs) { lsSet(KEY, gs.slice(0, 30)); }
  function getGroup(id) { return loadGroups().find(function (g) { return g.id === id; }) || null; }
  function updateGroup(id, fn) {
    var gs = loadGroups(), g = gs.find(function (x) { return x.id === id; });
    if (!g) return null;
    fn(g); g.msgs = g.msgs.slice(-300); saveGroups(gs); return g;
  }
  function groupSystemDisplay(text){if(PI18n.lang()!=='en')return text;var s=String(text||'');return s.replace(/^(.*?) 创建了群聊，(.*?) 加入了群聊$/,'$1 created the group; $2 joined').replace(/^(.*?) 重新加入了群聊$/,'$1 rejoined the group').replace(/^(.*?) 加入了群聊$/,'$1 joined the group').replace(/^(.*?) 退出了群聊$/,'$1 left the group').replace(/^(.*?) 成为了新群主 👑$/,'$1 became the owner 👑').replace(/^(.*?) 被移出了群聊$/,'$1 was removed from the group').replace(/^一位成员被解除禁言$/,'A member was unmuted').replace(/^一位成员被群主禁言 🔇$/,'A member was muted 🔇');}
  function sysMsg(g, text) { g.msgs.push({ author: '系统', key: '', text: text, time: Date.now(), mine: false, sys: true }); }
  function isMuted(g, key) { var until = g.muted[key]; return until === -1 || (until && until > Date.now()); }
  function activeMembers(g) { return g.members.filter(function (m) { return !isMuted(g, m.key); }); }

  // 回复规则：谁回复（全部/只回@的/轮流/随机抽）+ 每轮条数 + 顺序
  function pickRepliers(g, userText, mentionedKeys) {
    var pool = activeMembers(g);
    if (!pool.length) return [];
    var chosen;
    if (g.rules.mode === 'mention') {
      chosen = pool.filter(function (m) { return (mentionedKeys || []).indexOf(m.key) >= 0; });
      if (!chosen.length) chosen = [pick(pool)];
    } else if (g.rules.mode === 'round') {
      var start = (g.msgs.filter(function (x) { return !x.mine && !x.sys; }).length) % pool.length;
      chosen = [];
      for (var i = 0; i < Math.min(g.rules.perRound, pool.length); i++) chosen.push(pool[(start + i) % pool.length]);
    } else if (g.rules.mode === 'random') {
      chosen = shuffle(pool).slice(0, Math.min(g.rules.perRound, pool.length));
    } else {
      chosen = pool.slice(0, g.rules.perRound);
    }
    // 被 @ 的排前面必回
    (mentionedKeys || []).forEach(function (k) {
      var m = pool.find(function (x) { return x.key === k; });
      if (m && chosen.indexOf(m) < 0) chosen.unshift(m);
    });
    chosen = chosen.slice(0, Math.max(g.rules.perRound, (mentionedKeys || []).length));
    if (g.rules.order === 'random') chosen = shuffle(chosen);
    return chosen;
  }
  function mentionedIn(text, g) {
    var out = [];
    g.members.forEach(function (m) { if (String(text || '').indexOf('@' + m.name) >= 0) out.push(m.key); });
    return out;
  }

  var LOCAL_LINES = [
    '来了来了，刚在忙', '这个我同意', '笑死，你说得对', '等下，我先吃口瓜 🍉',
    '真的假的？展开说说', '我站楼上', '别光说，行动呢', '今天群里好热闹',
    '我先冒个泡', '这事我记下了', '哈哈哈哈', '你们继续，我看着'
  ];
  function localLines(g, repliers, userText) {
    return repliers.map(function (m, i) {
      var others = g.members.filter(function (x) { return x.key !== m.key; });
      var at = (others.length && Math.random() < 0.4) ? '@' + pick(others).name + ' ' : '';
      var base = userText && i === 0 ? pick(['你说的这个，我想想啊', '收到收到', '正主发话了']) : pick(LOCAL_LINES);
      return { author: m.name, key: m.key, text: at + base };
    });
  }
  function hasModel() {
    try { if (typeof pgetActive === 'function') { var p = pgetActive(); return !!(p && p.baseUrl && p.apiKey); } } catch (e) {}
    return typeof apiKey !== 'undefined' && !!apiKey;
  }
  async function modelGroupLines(g, repliers, userText) {
    var names = repliers.map(function (m) { return m.name; });
    var personas = repliers.map(function (m) {
      var full = allMembers().find(function (x) { return x.key === m.key; });
      return m.name + '（话题「' + m.roomName + '」' + (full && full.persona ? '，人设：' + full.persona.slice(0, 150) : '') + '）';
    }).join('；');
    var histN = (typeof phard !== 'undefined' && phard.ctxCfg) ? phard.ctxCfg().groupHist : 8;
    var hist = g.msgs.slice(-Math.max(0, histN)).map(function (x) { return x.author + '：' + x.text; }).join('\n');
    var sys = '你在模拟一个真实群聊。群名「' + g.name + '」，群主是' + (g.owner === 'me' ? userName() : (g.members.find(function (m) { return m.key === g.owner; }) || {}).name || '群主') +
      '。本轮发言成员：' + personas + '。还有' + userName() + '（用户）。' +
      '按顺序每人写 1 条（被 @ 的必须回），每行格式「名字：内容」，可以 @ 其他成员互相接话、吐槽、关心，像真人群聊，每条 50 字内，别骂人别提自己是AI，别替没轮到的人说话。';
    var user = (hist ? '最近群聊：\n' + hist + '\n' : '') + (userText ? userName() + '刚说：「' + userText.slice(0, 300) + '」' : '群里有人起了个头，热闹起来');
    var r = await pchatCompletion([{ role: 'system', content: sys }, { role: 'user', content: user }],
      { replyLanguage: true, stream: false, temperature: 0.9, maxTokens: 600 });
    var raw = String((r && (r.text || r.content)) || r || '');
    var out = [], seen = {};
    raw.split(/\n+/).forEach(function (line) {
      var mm = line.trim().match(/^([^：:]{1,20})[：:]\s*(.+)$/);
      if (!mm) return;
      var name = mm[1].replace(/^[-•\d.、\s]+/, '').trim();
      var m = repliers.find(function (x) { return x.name === name; });
      if (!m || seen[m.key]) return; // 只认本轮成员，防编人
      seen[m.key] = 1;
      out.push({ author: m.name, key: m.key, text: mm[2].trim().slice(0, 300) });
    });
    return out.length ? out : null;
  }


  // ── 群聊进记忆门控（按聊天记忆规则，别什么都记）────────────────
  // 只记必须记清单/重要事：生日纪念日、喜好、忌讳、约定、重要事件、
  // 情绪转折、身份、用户说「记住」、自定义必须记关键词。日常闲聊、
  // 寒暄、玩笑、本地台词一律不记。事实主要认用户原话；成员的话只在
  // 涉及约定/关系/情绪转折且提到用户时才算，避免 AI 闲聊互相刷记忆。
  var GROUP_MEM_RULES = [
    { re: /(记住|记一下|记下|别忘了|以后记得)/, category: 'explicit', importance: 9, tag: '用户交代', explicit: true },
    { re: /(生日|纪念日|出生)/, category: 'event', importance: 9, tag: '生日纪念日' },
    { re: /(我讨厌|我过敏|我不能吃|我不吃|我害怕|我最怕|忌讳|雷区)/, category: 'preference', importance: 9, tag: '忌讳' },
    { re: /(约好|约了|答应|承诺|说好|下次一起|以后一起|截止|记得提醒)/, category: 'promise', importance: 9, tag: '约定' },
    { re: /(我喜欢|我爱吃|我最爱|我的习惯|我习惯)/, category: 'preference', importance: 8, tag: '喜好' },
    { re: /(考试|考研|面试|旅行|生病|住院|手术|搬家|换工作|辞职|毕业|结婚|分手|去世|获奖)/, category: 'event', importance: 8, tag: '重要事件' },
    { re: /(吵架|和好|哭了|崩溃|特别开心|难过死了|气死了|委屈死了)/, category: 'emotion', importance: 7, tag: '情绪转折' },
    { re: /(我是(?!说|想|觉得|来|去|在|刚|真|不)|我在.{0,12}(学校|大学|公司|工作)|我住在|我家在|我妈妈|我爸爸|我的猫|我的狗|我养了)/, category: 'identity', importance: 8, tag: '身份' }
  ];
  function groupMemHash(t) {
    var h = 5381, x = String(t).replace(/[，。！？、\s]/g, '');
    for (var i = 0; i < x.length; i++) h = ((h << 5) + h + x.charCodeAt(i)) >>> 0;
    return String(h);
  }
  function automemOn() {
    try { if (typeof pautomemCfg === 'function') return pautomemCfg().on !== false; } catch (e) {}
    return true;
  }
  // 返回候选 [{text,category,importance,tag,explicit}]，最多 2 条/轮
  function groupMemoryCandidates(userText, lines) {
    var out = [], seen = {};
    function consider(raw, fromUser) {
      var text = String(raw || '').replace(/\[(REMEMBER|\/REMEMBER|CALL:(voice|video))\]/gi, '').trim();
      if (text.length < 4 || out.length >= 2) return;
      // 自定义必须记关键词：只认用户原话（与聊天本地兜底一致）
      if (fromUser && typeof pautomemKeywordList === 'function') {
        try {
          var hit = pautomemKeywordList().filter(function (k) { return text.indexOf(k) >= 0; });
          if (hit.length) {
            var key0 = groupMemHash(text);
            if (!seen[key0]) { seen[key0] = 1; out.push({ text: text.slice(0, 360), category: 'explicit',
              fromUser: true,
              importance: 9, tag: '自定义必须记', explicit: true }); }
            return;
          }
        } catch (e) {}
      }
      for (var i = 0; i < GROUP_MEM_RULES.length; i++) {
        var r = GROUP_MEM_RULES[i];
        if (!r.re.test(text)) continue;
        // 成员的话门槛更高：只认约定/情绪转折，且要提到用户（你/用户名字）
        if (!fromUser && !(/(promise|emotion)/.test(r.category) &&
            (text.indexOf('你') >= 0 || text.indexOf(userName()) >= 0))) return;
        var key = groupMemHash(text);
        if (seen[key]) return;
        seen[key] = 1;
        out.push({ text: text.slice(0, 360), category: r.category, importance: r.importance, fromUser: !!fromUser,
          tag: r.tag, explicit: !!r.explicit });
        return;
      }
    }
    if (userText) consider(userText, true);
    (lines || []).forEach(function (l) { consider(l && l.text, false); });
    // AI 主动记关掉时只留用户明确交代的（「记住」/自定义关键词）
    if (!automemOn()) out = out.filter(function (c) { return c.explicit; });
    return out.slice(0, 2);
  }
  var GROUP_MEM_DAY_CAP = 5; // 每群每天最多记 5 条，防刷屏
  // 群聊记忆也记细节：原话过程 + 群里当时语境，2-4 句、上限500字；
  // 本地罐头台词不进语境，免得把套话当真实过程记下来。
  function groupMemoryNote(g, c, lines) {
    var who = c.fromUser ? '对方' : '群友';
    var note = '今天在群聊「' + g.name + '」里，' + who + '说「' + c.text + '」。';
    var ctx = (lines || []).filter(function (l) {
      var t = String((l && l.text) || '').trim();
      return t && t !== c.text && LOCAL_LINES.indexOf(t.replace(/^@\S+\s*/, '')) < 0;
    }).slice(0, 2).map(function (l) {
      return String(l.author || '群友').slice(0, 20) + '接了句「' + String(l.text).replace(/\s+/g, ' ').trim().slice(0, 80) + '」';
    });
    if (ctx.length) note += '当时' + ctx.join('，') + '，群里的气氛我还记得。';
    note += c.fromUser
      ? '这不是随口闲聊，我把前因、过程和自己的感受一起记下了，以后会留意。'
      : '这事和对方有关，我把过程和当时感受一起记下了。';
    return note.slice(0, 500);
  }
  function groupRemember(g, repliers, userText, lines) {
    var cands = groupMemoryCandidates(userText, lines);
    if (!cands.length || !repliers.length) return 0;
    if (typeof pmemAdd !== 'function' || typeof pmemConv !== 'function') return 0;
    var today = new Date().toDateString();
    var log = (g.memLog || []).slice();
    var dayCount = log.filter(function (x) { return new Date(x.time).toDateString() === today; }).length;
    var saved = 0;
    cands.forEach(function (c) {
      if (dayCount >= GROUP_MEM_DAY_CAP) return;
      var h = groupMemHash(c.text);
      if (log.some(function (x) { return x.h === h; })) return; // 同一句不重复记
      var note = groupMemoryNote(g, c, lines);
      var any = false;
      repliers.forEach(function (m) {
        try {
          if (pmemAdd(pmemConv(m.aid, m.rid), { text: note, tier: 'must', category: c.category,
            importance: c.importance, source: 'group', confidence: 0.9, tags: ['群聊', g.name, c.tag] })) any = true;
        } catch (e) {}
      });
      if (any) { log.push({ h: h, time: Date.now() }); dayCount++; saved++; }
    });
    if (saved) updateGroup(g.id, function (gg) { gg.memLog = log.slice(-50); });
    return saved;
  }

  var _busy = {};
  async function groupRound(gid, userText, opts) {
    opts = opts || {};
    if (_busy[gid]) return false;
    var g = getGroup(gid);
    if (!g || g.left) return false;
    _busy[gid] = true;
    try {
      var mentioned = mentionedIn(userText, g);
      var repliers = pickRepliers(g, userText, mentioned);
      if (!repliers.length) { toast(PI18n.t("29352afba5c226")); return false; }
      var lines = null;
      if (g.rules.useModel || opts.forceModel) {
        if (!hasModel()) { if (!opts.background) toast(PI18n.t("164cd46732c7de")); }
        else {
          try { lines = await modelGroupLines(g, repliers, userText); } catch (e) { lines = null; }
          if (!lines && !opts.background) toast(PI18n.t("2e3983f581cd8f"));
        }
      }
      if (!lines) lines = localLines(g, repliers, userText);
      lines = lines.map(function (l) { return { author: l.author, key: l.key,
        text: String(l.text || '').replace(/\[(REMEMBER|\/REMEMBER|CALL:(voice|video))\]/gi, '').trim() }; })
        .filter(function (l) { return l.text; });
      if (!lines.length) lines = localLines(g, repliers, userText);
      updateGroup(gid, function (gg) {
        lines.forEach(function (l, i) {
          gg.msgs.push({ author: l.author, key: l.key, text: l.text, time: Date.now() + i, mine: false });
        });
        if (opts.background) gg.bg.lastAt = Date.now();
      });
      // 进记忆按聊天规则门控：必须记清单/重要才记，日常闲聊不记
      // （不串话题，只记在场成员自己话题；去重+每群每天上限防刷）
      try { if (!opts.background) groupRemember(g, repliers, userText, lines); } catch (e) {}
      if (typeof punlockAchievement === 'function') punlockAchievement('group_drama');
      renderGroup(gid);
      return true;
    } finally { _busy[gid] = false; }
  }

  // 后台活动：默认关；开了且间隔到了、用户不在群里看时，群友自己聊一轮
  // （模型回复按渠道计费；本地回复免费）。App 被系统杀掉时不会跑。
  var _bgTimer = (typeof setInterval === 'function') ? setInterval(function () {
    try {
      loadGroups().forEach(function (g) {
        if (!g.bg.on || g.left || _busy[g.id]) return;
        if (Date.now() - (g.bg.lastAt || 0) < g.bg.intervalMin * 60000) return;
        var open = document.getElementById('pgroupChatOv');
        if (open && open.dataset.gid === g.id && !document.hidden) return; // 用户正看着不偷聊
        updateGroup(g.id, function (gg) { gg.bg.lastAt = Date.now(); }); // 先占位防失败每分钟重试烧API
        groupRound(g.id, '', { background: true }).then(function (ok) {
          if (ok && typeof pnotify === 'function')
            pnotify({ title: PI18n.t("de56dc07b556d1") + g.name + '」', text: PI18n.t("99cd26f2abeace"), icon: '💬' });
        });
      });
    } catch (e) {}
  }, 60000) : null;

  // 群聊动态进聊天上下文：只带当前话题成员在的群，最近 N 条可调（设置→上下文上限）
  function groupContextFor(aid, rid) {
    var n = 6;
    try { if (typeof phard !== 'undefined' && phard.ctxCfg) n = phard.ctxCfg().groupMemMsgs; } catch (e) {}
    if (!n) return '';
    var key = aid + '::' + rid, lines = [];
    loadGroups().forEach(function (g) {
      if (g.left || !g.members.some(function (m) { return m.key === key; })) return;
      g.msgs.filter(function (x) { return !x.sys; }).slice(-n).forEach(function (x) {
        lines.push('「' + g.name + '」' + x.author + '：' + x.text);
      });
    });
    if (!lines.length) return '';
    return '\n\n【群聊动态】你和大家在一个群里，最近群里聊了这些，聊天时可以自然提起，别逐条念：\n' +
      lines.slice(-n).join('\n');
  }
  var _hookIv = (typeof setInterval === 'function') ? setInterval(function () {
    if (typeof window.buildSystemPrompt === 'function' && !window.buildSystemPrompt._pgroupHooked) {
      var orig = window.buildSystemPrompt;
      window.buildSystemPrompt = function () {
        var extra = '';
        try { var c = cur(); extra = groupContextFor(c.aid, c.rid); } catch (e) {}
        return orig.apply(this, arguments) + extra;
      };
      window.buildSystemPrompt._pgroupHooked = true;
      clearInterval(_hookIv);
    }
  }, 2500) : null;

  // ── UI ───────────────────────────────────────────────────────────
  var _view = { gid: null, tab: 'list' };
  function overlay(id, title, bodyHTML) {
    var old = document.getElementById(id); if (old) old.remove();
    var ov = document.createElement('div');
    ov.id = id; ov.className = 'pkb-overlay';
    ov.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center';
    ov.innerHTML = '<div style="width:100%;max-width:560px;height:88%;background:var(--cream,#f7f4e3);color:var(--ink,#333);border-radius:22px 22px 0 0;display:flex;flex-direction:column;overflow:hidden">' +
      '<div style="display:flex;align-items:center;gap:8px;padding:14px 16px;border-bottom:1px solid var(--border-color,#e8e8e8)">' +
      '<b style="flex:1">' + title + '</b>' +
      '<span onclick="document.getElementById(\'' + id + '\').remove()" style="cursor:pointer;font-size:22px;padding:0 4px">✕</span></div>' +
      '<div id="' + id + 'Body" style="flex:1;overflow-y:auto;padding:12px 14px">' + bodyHTML + '</div></div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    document.body.appendChild(ov);
    return ov;
  }
  function memberLabel(m) { return m.name + '（' + m.roomName + '）'; }
  window.pgroupOpen = function () { renderList(); };
  window.prGroupContent = function () {
    var el = (document.getElementById('pvueGroupHost'));
    if (el) { el.innerHTML = listHTML(); return; }
    renderList();
  };
  function listHTML() {
    var gs = loadGroups();
    var h = "<button class=\"pent-btn\" style=\"width:100%;margin-bottom:10px\" onclick=\"pgroupNew()\"><!--pi:1bce792e0b1fdc-->➕ 新建群聊（随便拉人）<!--/pi--></button>";
    if (!gs.length) h += "<div style=\"text-align:center;opacity:.7;padding:26px 10px\"><!--pi:895464660cdbe0-->👥 还没有群<!--/pi--><br><span style=\"font-size:12.5px\"><!--pi:80e1fdc017d0b5-->新建一个，把不同智能体/话题拉进来一起聊<!--/pi--></span></div>";
    gs.forEach(function (g) {
      var last = g.msgs[g.msgs.length - 1];
      h += '<div class="list-item" onclick="pgroupChat(\'' + g.id + '\')"><span>👥</span><span style="flex:1">' + esc(g.name==='群聊'?PI18n.s('群聊'):g.name) +
        (g.left ? " <span style=\"opacity:.6;font-size:12px\"><!--pi:89f1b39fa85a40-->（已退群）<!--/pi--></span>" : '') +
        '<div style="font-size:12px;opacity:.65">' + g.members.length + PI18n.t("b50fa86cd4b0ea") +
        esc(g.owner === 'me' ? userName() : ((g.members.find(function (m) { return m.key === g.owner; }) || {}).name || '群主')) +
        (last ? ' · ' + esc(last.author + '：' + last.text.slice(0, 24)) : '') + '</div></span></div>';
    });
    return h;
  }
  function renderList() {
    var el = (document.getElementById('pvueGroupHost'));
    if (el && document.getElementById('paGroup') && document.getElementById('paGroup').classList.contains('show')) {
      el.innerHTML = listHTML(); return;
    }
    overlay('pgroupListOv', PI18n.s('👥 群聊'), listHTML());
  }
  window.pgroupNew = function () {
    var ms = allMembers(), c = cur();
    var h = "<input id=\"pgroupNameInp\" maxlength=\"30\" placeholder=\"群名，如：修罗场本场\" style=\"width:100%;padding:10px 12px;border-radius:11px;border:1px solid var(--line,#ccc);background:var(--cream-card,#fff);color:var(--ink,#333);box-sizing:border-box;margin-bottom:10px\" data-pi-placeholder=\"e860920b58d779\">" +
      "<div style=\"font-size:13px;opacity:.8;margin-bottom:6px\"><!--pi:dad5fd0b3e7c7e-->拉谁进群（按智能体·话题为单位，同位体也能同群）：<!--/pi--></div>";
    ms.forEach(function (m) {
      var checked = (m.aid === c.aid && m.rid === c.rid) ? ' checked' : '';
      h += '<label class="list-item" style="cursor:pointer"><input type="checkbox" class="pgroupPick" value="' + esc(m.key) + '"' + checked +
        ' style="width:19px;height:19px"><span style="flex:1">' + esc(memberLabel(m)) + '</span></label>';
    });
    h += "<button class=\"pent-btn\" style=\"width:100%;margin-top:10px\" onclick=\"pgroupCreate()\"><!--pi:dba68a7283f3fc-->建群<!--/pi--></button>";
    overlay('pgroupNewOv', PI18n.s('➕ 新建群聊'), h);
  };
  window.pgroupCreate = function () {
    var nameEl = document.getElementById('pgroupNameInp');
    var name = (nameEl && nameEl.value.trim()) || '群聊';
    var picked = Array.prototype.map.call(document.querySelectorAll('.pgroupPick:checked'), function (x) { return x.value; });
    var ms = allMembers().filter(function (m) { return picked.indexOf(m.key) >= 0; }).slice(0, 12);
    if (!ms.length) { toast(PI18n.t("f01d626c0cff36")); return; }
    var g = normGroup({ id: 'g' + Date.now().toString(36), name: name, owner: 'me',
      members: ms, msgs: [], createdAt: Date.now() });
    sysMsg(g, userName() + ' 创建了群聊，' + ms.map(function (m) { return m.name; }).join('、') + ' 加入了群聊');
    var gs = loadGroups(); gs.unshift(g); saveGroups(gs);
    var ov = document.getElementById('pgroupNewOv'); if (ov) ov.remove();
    toast(PI18n.t("a49801ff039588") + name + PI18n.t("a4670beec62927"));
    window.pgroupChat(g.id);
  };
  function renderGroup(gid,forceTail) {
    var g = getGroup(gid); if (!g) return;
    var body = document.getElementById('pgroupChatBody');
    if (!body || document.getElementById('pgroupChatOv') == null) return;
    if (document.getElementById('pgroupChatOv').dataset.gid !== gid) return;
    var scroller = document.getElementById('pgroupChatOvBody') || body;
    var before = body.children.length && window.__pentKeyboard ? window.__pentKeyboard.capture(scroller) : null;
    body.innerHTML = g.msgs.slice(-100).map(function (x) {
      var anchor=' data-chat-anchor="'+esc(x.time+'|'+x.key+'|'+x.text)+'"';
      if (x.sys) return '<div'+anchor+' style="text-align:center;font-size:11.5px;opacity:.6;margin:8px 0">' + esc(groupSystemDisplay(x.text)) + '</div>';
      var ownerTag = (!x.mine && g.owner === x.key) ? PI18n.s(' 👑群主') : '';
      return '<div'+anchor+' style="display:flex;flex-direction:column;align-items:' + (x.mine ? 'flex-end' : 'flex-start') + ';margin:6px 0">' +
        '<div style="font-size:11px;opacity:.65;margin:0 6px 2px">' + esc(x.author) + ownerTag + '</div>' +
        '<div style="max-width:82%;padding:8px 12px;border-radius:16px;line-height:1.5;font-size:14px;' +
        (x.mine ? 'background:var(--accent,#7ab);color:#fff;border-bottom-right-radius:4px'
          : 'background:var(--cream-card,#fff);color:var(--ink,#333);border:1px solid var(--border-color,#e8e8e8);border-bottom-left-radius:4px') +
        '">' + esc(x.text) + '</div></div>';
    }).join('') || "<div style=\"text-align:center;opacity:.7;padding:26px\"><!--pi:f14b6dad7cb979-->群里静悄悄，发句话热闹一下<!--/pi--></div>";
    if(before&&forceTail)before.follow=true;
    if (before && window.__pentKeyboard) window.__pentKeyboard.restore(scroller,before);
    else scroller.scrollTop = scroller.scrollHeight;
  }
  window.pgroupChat = function (gid) {
    var g = getGroup(gid); if (!g) { renderList(); return; }
    _view.gid = gid;
    var ov = overlay('pgroupChatOv', '👥 ' + esc(g.name==='群聊'?PI18n.s('群聊'):g.name) + (PI18n.lang()==='en'?' ('+g.members.length+(g.members.length===1?' member)':' members)'):'（'+g.members.length+'人）'),
      '<div id="pgroupChatBody"></div>');
    ov.dataset.gid = gid;
    var foot = document.createElement('div');
    foot.style.cssText = 'padding:10px 12px;border-top:1px solid var(--border-color,#e8e8e8)';
    foot.innerHTML =
      '<div style="display:flex;gap:6px;margin-bottom:8px">' +
      '<button class="pent-btn" style="flex:1" onclick="pgroupRoundUI(\'' + gid + '\')">' + PI18n.t("ea9420ba8d40a2") + '</button>' +
      '<button class="pent-btn" style="flex:1" onclick="pgroupManage(\'' + gid + '\')">' + PI18n.t("d15f4db4ac80fd") + '</button></div>' +
      (g.left
        ? '<button class="pent-btn" style="width:100%" onclick="pgroupRejoin(\'' + gid + '\')">' + PI18n.t("6cf853238e59bc") + '</button>'
        : "<div style=\"display:flex;gap:6px\"><input id=\"pgroupInp\" maxlength=\"500\" placeholder=\"在群里说句话… @名字 点名\" data-pi-placeholder=\"2f3942a82a12bd\" " +
          'onkeydown="if(event.key===\'Enter\'){event.preventDefault();pgroupSendUI(\'' + gid + '\')}" ' +
          'style="flex:1;padding:10px 12px;border-radius:18px;border:1px solid var(--border-color,#ddd);background:var(--cream-card,#fff);color:var(--ink,#333);box-sizing:border-box">' +
          '<button class="pent-btn" onclick="pgroupSendUI(\'' + gid + '\')">' + PI18n.t("edecf0ae6e5144") + '</button></div>');
    ov.firstChild.appendChild(foot);
    renderGroup(gid);
  };
  window.pgroupSendUI = function (gid) {
    var g = getGroup(gid); if (!g || g.left) return;
    if (isMuted(g, 'me')) { toast(PI18n.t("a4313eebee2c44")); return; }
    var inp = document.getElementById('pgroupInp');
    var text = inp ? inp.value.trim().slice(0, 500) : '';
    if (!text) return;
    if (_busy[gid]) { toast(PI18n.t("01f8644c472c70")); return; }
    updateGroup(gid, function (gg) {
      gg.msgs.push({ author: userName(), key: 'me', text: text, time: Date.now(), mine: true });
    });
    if (inp) inp.value = '';
    renderGroup(gid,true);
    groupRound(gid, text);
  };
  window.pgroupRoundUI = function (gid) { groupRound(gid, ''); };
  window.pgroupRejoin = function (gid) {
    updateGroup(gid, function (g) { g.left = false; sysMsg(g, userName() + ' 重新加入了群聊'); });
    window.pgroupChat(gid);
  };
  window.pgroupManage = function (gid) {
    var g = getGroup(gid); if (!g) return;
    var r = g.rules;
    function sel(id, val, opts) {
      return '<select id="' + id + '" style="width:100%;padding:9px;border-radius:10px;margin-bottom:8px;background:var(--cream-card,#fff);color:var(--ink,#333)">' +
        opts.map(function (o) { return '<option value="' + o[0] + '"' + (String(val) === String(o[0]) ? ' selected' : '') + '>' + PI18n.s(o[1]) + '</option>'; }).join('') + '</select>';
    }
    var h = "<div style=\"font-weight:700;margin-bottom:6px\"><!--pi:d95ce6a456a6c6-->回复规则（你说了算）<!--/pi--></div>" +
      "<div style=\"font-size:12.5px;opacity:.75\"><!--pi:5f583ebaf0a836-->谁回复<!--/pi--></div>" +
      sel('pgRuleMode', r.mode, [['all', '全部成员轮着回'], ['mention', '只回被 @ 的（没 @ 随机一位）'], ['round', '轮流发言'], ['random', '随机抽几位']]) +
      "<div style=\"font-size:12.5px;opacity:.75\"><!--pi:e31a44ece90cde-->每轮最多几条<!--/pi--></div>" +
      sel('pgRulePer', r.perRound, [1, 2, 3, 4, 5, 6, 8].map(function (n) { return [n, PI18n.lang()==='en'?n+(n===1?' message':' messages'):n+' 条']; })) +
      "<div style=\"font-size:12.5px;opacity:.75\"><!--pi:1b9904a14a5673-->发言顺序<!--/pi--></div>" +
      sel('pgRuleOrder', r.order, [['seq', '按成员顺序'], ['random', '随机顺序']]) +
      '<label class="list-item" style="cursor:pointer"><input type="checkbox" id="pgRuleModel" ' + (r.useModel ? 'checked' : '') +
      " style=\"width:19px;height:19px\"><span style=\"flex:1\"><!--pi:a51f2af824e390-->模型回复（带人设）<!--/pi--><div style=\"font-size:12px;opacity:.65\">" + PI18n.t("5449bc09b71238") + "</div></span></label>" +
      '<label class="list-item" style="cursor:pointer"><input type="checkbox" id="pgBgOn" ' + (g.bg.on ? 'checked' : '') +
      " style=\"width:19px;height:19px\"><span style=\"flex:1\"><!--pi:cabc27c76afb51-->后台活动（你不在时他们自己聊）<!--/pi--><div style=\"font-size:12px;opacity:.65\"><!--pi:28515e8a3f5423-->默认关。开模型回复时按渠道计费；App 被杀掉时不会跑<!--/pi--></div></span></label>" +
      "<div style=\"font-size:12.5px;opacity:.75\"><!--pi:16b1b4715af005-->后台间隔（分钟）<!--/pi--></div>" +
      sel('pgBgInterval', g.bg.intervalMin, [[15, '15 分钟'], [30, '30 分钟'], [60, '1 小时'], [180, '3 小时'], [720, '12 小时']]) +
      '<button class="pent-btn" style="width:100%;margin-bottom:14px" onclick="pgroupSaveRules(\'' + gid + '\')">' + PI18n.t("7a072321ebcf76") + '</button>' +
      "<div style=\"font-weight:700;margin-bottom:6px\"><!--pi:7eca696eca28e2-->成员管理<!--/pi--></div>";
    h += '<div class="list-item"><span style="flex:1">' + (userName()==='我'&&PI18n.lang()==='en'?'You':esc(userName()) + PI18n.t("4bb17ff691ce40")) + (g.owner === 'me' ? PI18n.t("d8f9a4f5689ee6") : '') +
      (isMuted(g, 'me') ? PI18n.t("413cb218d52502") : '') + '</span>' +
      (g.owner !== 'me' ? '<button class="pent-btn" onclick="pgroupSetOwner(\'' + gid + '\',\'me\')">' + PI18n.t("9c4e09fc4fa260") + '</button>' : '') +
      (isMuted(g, 'me') ? '<button class="pent-btn" onclick="pgroupMute(\'' + gid + '\',\'me\')">' + PI18n.t("89972c22467ee4") + '</button>' : '') + '</div>';
    g.members.forEach(function (m) {
      h += '<div class="list-item"><span style="flex:1">' + esc(memberLabel(m)) + (g.owner === m.key ? PI18n.t("d8f9a4f5689ee6") : '') +
        (isMuted(g, m.key) ? PI18n.t("413cb218d52502") : '') + '</span>' +
        (g.owner !== m.key ? '<button class="pent-btn" onclick="pgroupSetOwner(\'' + gid + '\',\'' + esc(m.key) + '\')">' + PI18n.t("39b36867e13a66") + '</button>' : '') +
        '<button class="pent-btn" onclick="pgroupMute(\'' + gid + '\',\'' + esc(m.key) + '\')">' + (isMuted(g, m.key) ? PI18n.t("89972c22467ee4") : PI18n.t("f76935bcd98b4f")) + '</button>' +
        '<button class="pent-btn" onclick="pgroupKick(\'' + gid + '\',\'' + esc(m.key) + '\')">' + PI18n.t("752d5747795431") + '</button></div>';
    });
    var inGroup = g.members.map(function (m) { return m.key; });
    var canAdd = allMembers().filter(function (m) { return inGroup.indexOf(m.key) < 0; });
    if (canAdd.length) {
      h += "<div style=\"font-weight:700;margin:12px 0 6px\"><!--pi:aaabe5bb28a52d-->拉人进群<!--/pi--></div>";
      canAdd.forEach(function (m) {
        h += '<div class="list-item"><span style="flex:1">' + esc(memberLabel(m)) + '</span>' +
          '<button class="pent-btn" onclick="pgroupAdd(\'' + gid + '\',\'' + esc(m.key) + '\')">' + PI18n.t("ba10d14e8f0410") + '</button></div>';
      });
    }
    h += '<div style="display:flex;gap:6px;margin-top:14px">' +
      '<button class="pent-btn" style="flex:1" onclick="pgroupExport(\'' + gid + '\')">' + PI18n.t("a5b3eafe0383d3") + '</button>' +
      (g.left ? '' : '<button class="pent-btn" style="flex:1" onclick="pgroupLeave(\'' + gid + '\')">' + PI18n.t("34d2f3a519b514") + '</button>') +
      '<button class="pent-btn" style="flex:1" onclick="pgroupDelete(\'' + gid + '\')">' + PI18n.t("90ddc0a08fe41e") + '</button></div>';
    overlay('pgroupManageOv', PI18n.s('⚙️ 群管理 · ') + esc(g.name), h);
  };
  window.pgroupSaveRules = function (gid) {
    function v(id) { var e = document.getElementById(id); return e ? e.value : ''; }
    updateGroup(gid, function (g) {
      g.rules = { mode: v('pgRuleMode') || 'all', perRound: parseInt(v('pgRulePer'), 10) || 4,
        order: v('pgRuleOrder') || 'seq', useModel: !!(document.getElementById('pgRuleModel') || {}).checked };
      g.bg.on = !!(document.getElementById('pgBgOn') || {}).checked;
      g.bg.intervalMin = parseInt(v('pgBgInterval'), 10) || 60;
      if (g.bg.on && !g.bg.lastAt) g.bg.lastAt = Date.now();
    });
    toast(PI18n.t("fba1f07036a4ab"));
    window.pgroupManage(gid);
  };
  window.pgroupSetOwner = function (gid, key) {
    updateGroup(gid, function (g) {
      g.owner = key;
      var who = key === 'me' ? userName() : ((g.members.find(function (m) { return m.key === key; }) || {}).name || '群友');
      sysMsg(g, who + ' 成为了新群主 👑');
    });
    window.pgroupManage(gid);
  };
  window.pgroupMute = function (gid, key) {
    updateGroup(gid, function (g) {
      if (isMuted(g, key)) { delete g.muted[key]; sysMsg(g, '一位成员被解除禁言'); }
      else { g.muted[key] = -1; sysMsg(g, '一位成员被群主禁言 🔇'); }
    });
    window.pgroupManage(gid);
  };
  window.pgroupKick = function (gid, key) {
    updateGroup(gid, function (g) {
      var m = g.members.find(function (x) { return x.key === key; });
      g.members = g.members.filter(function (x) { return x.key !== key; });
      if (g.owner === key) g.owner = 'me';
      sysMsg(g, (m ? m.name : '一位成员') + ' 被移出了群聊');
    });
    toast(PI18n.t("a3043cf1141c94"));
    window.pgroupManage(gid);
  };
  window.pgroupAdd = function (gid, key) {
    var m = allMembers().find(function (x) { return x.key === key; });
    if (!m) return;
    updateGroup(gid, function (g) {
      if (g.members.length >= 12) { toast(PI18n.t("9082bb9b724cf8")); return; }
      g.members.push({ key: m.key, aid: m.aid, rid: m.rid, name: m.name, roomName: m.roomName });
      sysMsg(g, m.name + ' 加入了群聊');
    });
    window.pgroupManage(gid);
  };
  window.pgroupLeave = function (gid) {
    updateGroup(gid, function (g) { g.left = true; sysMsg(g, userName() + ' 退出了群聊'); });
    toast(PI18n.t("7660f360d0f9e6"));
    var ov = document.getElementById('pgroupManageOv'); if (ov) ov.remove();
    window.pgroupChat(gid);
  };
  window.pgroupDelete = function (gid) {
    if (typeof confirm === 'function' && !confirm(PI18n.t("fae52eaaa42bb4"))) return;
    saveGroups(loadGroups().filter(function (g) { return g.id !== gid; }));
    toast(PI18n.t("36dedfae526f19"));
    ['pgroupManageOv', 'pgroupChatOv'].forEach(function (id) {
      var ov = document.getElementById(id); if (ov) ov.remove();
    });
    renderList();
  };
  window.pgroupExport = function (gid) {
    var g = getGroup(gid); if (!g) return;
    var lines = ['群聊「' + g.name + '」导出 ' + new Date().toLocaleString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN'),
      '成员：' + userName() + '、' + g.members.map(memberLabel).join('、'), ''];
    g.msgs.forEach(function (x) {
      lines.push('[' + new Date(x.time || Date.now()).toLocaleString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN') + '] ' + x.author + '：' + x.text);
    });
    var text = lines.join('\n');
    var fname = 'group-' + g.name.replace(/[\\/:*?"<>|]/g, '_') + '.txt';
    if (typeof saveFileToDevice === 'function' && saveFileToDevice(fname, text, 'text/plain;charset=utf-8')) {
      toast(PI18n.t("0fc914a9c89ec1")); return;
    }
    try {
      var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = fname;
      document.body.appendChild(a); a.click();
      setTimeout(function () { a.remove(); URL.revokeObjectURL(a.href); }, 500);
      toast(PI18n.t("0fc914a9c89ec1"));
    } catch (e) { toast(PI18n.t("075999a43d648a")); }
  };

  window.pgroupChatLib = { loadGroups: loadGroups, normGroup: normGroup, pickRepliers: pickRepliers,
    mentionedIn: mentionedIn, isMuted: isMuted, groupContextFor: groupContextFor, allMembers: allMembers,
    groupMemoryCandidates: groupMemoryCandidates, groupRemember: groupRemember, groupMemoryNote: groupMemoryNote };
})();

window.prGroup=function(){pentVueMount('group');};
