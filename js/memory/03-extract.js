
// opts: {record:true} 立即计召回（真正发送时）；默认不计，只暂存待确认，
// 避免每次构建提示词（预览/重试/拼上下文）都自我强化。
function pmemRecall(conv, query, limit, opts) {
  opts = opts || {};
  conv = conv || pmemCurrentConv();
  if (typeof conv !== 'string' || conv.indexOf('::') < 0) return []; // 串话题防护：只认 房间::话题
  var list = pmemLoad(conv);
  if (!list.length) return [];
  var now = opts.now || Date.now(), q = pmemTokens(query);
  var mood = opts.mood !== undefined ? opts.mood : pmemQueryMood(query);
  var vecSims = opts.vecSims || _pmemVecSimsFor(conv, query);
  var scored = list.filter(function (ev) { return opts.includeArchived || !ev.archived; }).map(function (ev) {
    var p = pmemScoreParts(ev, q, now, mood);
    var sim = vecSims ? vecSims[ev.id] : null;
    return { ev: ev, s: pmemVecHybrid(p.total, sim), relevance: p.relevance, vecSim: sim };
  }).sort(function (a, b) { return b.s - a.s; });
  var picked = [], coreUsed = 0;
  var _excl = opts.excludeIds || null;
  scored.forEach(function (x) {
    if (_excl && _excl.indexOf(x.ev.id) >= 0) return; // 已由核心档案注入，不重复
    if (picked.length >= (limit || 6)) return;
    if (q.length && x.relevance <= 0 && !(x.vecSim != null && x.vecSim >= 0.35)) {
      // 与当前话题无关的一般不注入；只有核心事实（必须记+高重要度）可少量带上。
      if (!(x.ev.tier === 'must' && (x.ev.importance || 0) >= 9 && coreUsed < 2)) return;
      coreUsed++;
    }
    if (x.s <= 0.08) return;
    // 同一轮不重复注入近乎相同的记忆；优化开时再做多样性重排：
    // 与已选越像扣分越多，同类别最多3条，防一个话题挤满上下文。
    var dup = picked.some(function (p) { return pmemSimilarity(p.ev.text, x.ev.text) > 0.8; });
    if (dup) return;
    if (pmemOptCfg().on && picked.length) {
      var maxSim = Math.max.apply(null, picked.map(function (p) { return pmemSimilarity(p.ev.text, x.ev.text); }));
      var sameCat = picked.filter(function (p) { return p.ev.category === x.ev.category; }).length;
      if (sameCat >= 3 && x.relevance < 0.5) return;
      x._mmr = x.s - maxSim * 0.12;
      if (x._mmr <= 0.05 && x.relevance < 0.5) return;
    }
    picked.push(x);
  });
  // 双链一跳扩散：被想起的记忆会带出它连着的记忆（联想），最多补 2 条。
  if (pmemGraphCfg().links && picked.length && picked.length < (limit || 6)) {
    var byId = {}; list.forEach(function (e) { byId[e.id] = e; });
    var have = {}; picked.forEach(function (x) { have[x.ev.id] = 1; });
    var extra = [];
    picked.forEach(function (x) {
      (x.ev.links || []).forEach(function (id) {
        var e = byId[id];
        if (e && !have[id] && !e.archived && extra.length < 2) { have[id] = 1; extra.push({ ev: e, s: 0, viaLink: true }); }
      });
    });
    picked = picked.concat(extra);
  }
  var evs = picked.map(function (x) { return x.ev; });
  if (evs.length) {
    var ids = evs.map(function (e) { return e.id; });
    if (opts.record || opts.countRecall) pmemMarkRecalled(conv, ids, now);
    else _pmemPendingRecall[conv] = { ids: ids, at: now };
  }
  return evs;
}
function pmemPromptBlock(conv, query, opts) {
  opts = opts || {};
  conv = conv || pmemCurrentConv();
  if (typeof conv !== 'string' || conv.indexOf('::') < 0) return '';
  var now = opts.now || Date.now();
  var all = pmemLoad(conv).filter(function (e) { return !e.archived; });
  var excl = (opts.excludeIds || []).slice();
  var sections = [];
  // 钉选核心：始终在场（核心准则），最多 4 条，不占召回名额
  var pinned = all.filter(function (e) { return e.pinned && excl.indexOf(e.id) < 0; })
    .sort(function (a, b) { return (b.importance - a.importance); }).slice(0, 4);
  pinned.forEach(function (e) { excl.push(e.id); });
  if (pinned.length) sections.push('【核心准则·一直记着】\n' + pinned.map(function (e) { return '- ' + e.text; }).join('\n'));
  // 今日浮现：触发日期到了/过了还没处理的事，拖最久的排前面
  var due = all.filter(function (e) { return e.triggerAt && e.triggerAt <= now && e.status !== 'done' && excl.indexOf(e.id) < 0; })
    .sort(function (a, b) { return a.triggerAt - b.triggerAt; }).slice(0, 3);
  due.forEach(function (e) { excl.push(e.id); });
  if (due.length) sections.push('【今日浮现·到日子了】\n' + due.map(function (e) {
    var late = Math.floor((now - e.triggerAt) / 86400000);
    return '- ' + e.text + (late > 0 ? '（已过 ' + late + ' 天）' : '（就是今天）');
  }).join('\n'));
  var evs = pmemRecall(conv, query, 6, Object.assign({}, opts, { excludeIds: excl }));
  if (evs.length) {
    var lines = evs.map(function (e) {
      var d = new Date(e.time);
      return '- [' + (d.getMonth() + 1) + '/' + d.getDate() + '] ' + e.text + (e.emotion ? '（' + e.emotion + '）' : '')
        + (e.status === 'open' ? '（还没解决/没兑现）' : '')
        + ((e.conflictWith && e.conflictWith.length) ? '（与另一条记忆有出入，以较新的为准）' : '');
    });
    sections.push('【你记得的事】下面是这个对话里你记下来的事。聊天时自然地想起来用，别逐条念，也别编造没记下的事：\n' + lines.join('\n'));
  }
  // 随机浮现：偶尔忽然想起一件旧事（按天确定性，约三天一次），可关
  if (pmemGraphCfg().serendipity && !opts.noSerendipity) {
    var dayKey = Math.floor(now / 86400000);
    var seed = 0; (conv + dayKey).split('').forEach(function (c) { seed = (seed * 31 + c.charCodeAt(0)) % 997; });
    if (seed % 3 === 0) {
      var used = {}; excl.concat(evs.map(function (e) { return e.id; })).forEach(function (id) { used[id] = 1; });
      var old = all.filter(function (e) { return !used[e.id] && e.tier !== 'must' && now - e.time > 86400000 * 7; });
      if (old.length) {
        var pick = old[seed % old.length];
        sections.push('【忽然想起】' + pick.text + '（不用硬提，聊到相关时自然带一句就好）');
      }
    }
  }
  return sections.length ? '\n\n' + sections.join('\n\n') : '';
}
// 召回可解释：为什么想起这几条（宫殿里试召回用，本地计算不烧 API）
function pmemRecallExplain(conv, query, limit) {
  conv = conv || pmemCurrentConv();
  var now = Date.now(), q = pmemTokens(query), mood = pmemQueryMood(query);
  return pmemLoad(conv).filter(function (e) { return !e.archived; }).map(function (ev) {
    var p = pmemScoreParts(ev, q, now, mood);
    return { ev: ev, parts: p };
  }).sort(function (a, b) { return b.parts.total - a.parts.total; }).slice(0, limit || 6);
}
// 做梦消化（本地版）：整理未消化/未解决/矛盾/变淡的记忆，生成一份梦境小结，
// 标记已消化。不调用 API、不删任何记忆。
function pmemDreamDigest(conv, now) {
  conv = conv || pmemCurrentConv(); now = now || Date.now();
  var list = pmemLoad(conv);
  var fresh = list.filter(function (e) { return !e.archived && !e.digested && now - (e.updatedAt || e.time) < 86400000 * 2; });
  var open = list.filter(function (e) { return !e.archived && e.status === 'open'; });
  var conflicts = list.filter(function (e) { return !e.archived && e.conflictWith && e.conflictWith.length; });
  var fading = list.filter(function (e) { return !e.archived && !e.pinned && e.tier !== 'must' && pmemDecayFactor(e, now) < 0.2; });
  var lines = [];
  lines.push('🌙 做梦整理（' + new Date(now).toLocaleDateString() + '）');
  lines.push('最近两天新记/更新 ' + fresh.length + ' 条；还没解决的事 ' + open.length + ' 件；有出入待核对 ' + conflicts.length + ' 条；正在变淡 ' + fading.length + ' 条（变淡不是删除，归档了也能恢复）。');
  open.slice(0, 5).forEach(function (e) { lines.push('· 还悬着：' + e.text); });
  conflicts.slice(0, 3).forEach(function (e) { lines.push('· 有出入：' + e.text); });
  var text = lines.join('\n');
  list.forEach(function (e) { if (now - (e.updatedAt || e.time) < 86400000 * 2) e.digested = true; });
  pmemSave(conv, list);
  try { PStore.ls.setJSON('pent_mem4_dream_' + conv, { at: now, text: text }); } catch (e) {}
  return text;
}
function pmemLastDream(conv) { try { return PStore.ls.getJSON('pent_mem4_dream_' + (conv || pmemCurrentConv()), null); } catch (e) { return null; } }
// 每日小账/年轮：一天一行（记了几条、必须记几条、平均情绪），只有数字不影响聊天
function pmemDailyLedger(conv, days) {
  var list = pmemLoad(conv || pmemCurrentConv());
  var out = [], today = new Date(); today.setHours(0, 0, 0, 0);
  for (var i = (days || 7) - 1; i >= 0; i--) {
    var start = today.getTime() - i * 86400000, end = start + 86400000;
    var day = list.filter(function (e) { return e.time >= start && e.time < end; });
    var avg = day.length ? day.reduce(function (s, e) { return s + (e.emotionValence || 0); }, 0) / day.length : 0;
    out.push({ date: pmemDateKey(start), count: day.length,
      must: day.filter(function (e) { return e.tier === 'must'; }).length,
      valence: Math.round(avg * 100) / 100 });
  }
  return out;
}

// ── 显式「记住」：只认句首命令，防误触发 ───────────────────────────
// 触发：记住我喜欢猫 / 请记住：… / 帮我记一下，… / 别忘了我不吃香菜 / 以后记得…
// 不触发：你还记得…吗 / 我记住了 / 他说记住… / 不要记住 / 记住吗？
var _PMEM_REMEMBER_RE = /^\s*(?:请|麻烦你|帮我)?\s*(?:你)?\s*(记住|记一下|记下|别忘了|以后记得|你要记得|记得要)[:：，,、]?\s*(.+)$/;
function pmemParseRemember(userText) {
  var t = String(userText || '').trim();
  if (!t || t.length > 500) return null;
  if (/^(不要|不用|别|不许|禁止)(再)?(记|记住)/.test(t)) return null;
  var m = t.match(_PMEM_REMEMBER_RE);
  if (!m) return null;
  var what = m[2].replace(/[。！!]+$/, '').trim();
  if (!what || what.length < 2) return null;
  if (/[?？]$/.test(what) || /(吗|么|呢)$/.test(what)) return null;      // 是在提问
  if (/^(了|吗|么|什么|为什么|怎么|谁|哪)/.test(what)) return null;    // 记住了/记住什么…
  if (/(还记得|记不记得|记得吗|有没有记)/.test(t)) return null;
  return what;
}
function pmemRememberCommand(conv, userText) {
  conv = conv || pmemCurrentConv();
  pmemFlushRecall(conv);   // 能走到这里说明消息真的发出去了
  var what = pmemParseRemember(userText);
  if (!what) return 0;
  var corrects = /(现在|改成|换成|搬到|搬家|换了|不再|已经不|新的是|改名)/.test(what);
  return pmemAdd(conv, {
    text: what, importance: 8, tier: 'must', category: 'explicit',
    source: 'explicit', confidence: 0.95, corrects: corrects,
    evidenceText: String(userText).trim().slice(0, 240)
  }) ? 1 : 0;
}

// 用户自定义必须记关键词/规则（设置→AI 主动记），提炼时一并遵守
function _pmemCustomMustPrompt() {
  try {
    var c = PStore.ls.getJSON('pent_automem_cfg', null) || {};
    var out = '';
    var kws = String(c.keywords || '').split(/[,，、;；\s]+/).filter(function (x) { return x.trim().length >= 2; }).slice(0, 30);
    if (kws.length) out += '对方自定义必须记：出现「' + kws.join('、') + '」相关内容必须记（tier=must）。';
    if (String(c.rules || '').trim()) out += '对方自定义记事规则：' + String(c.rules).trim().slice(0, 500);
    return out;
  } catch (e) { return ''; }
}
// ── 提炼：游标按来源区分（主聊天/短信互不吞块）───────────────────
// 角色性格（房间=角色）：提炼「看情况」那档时按性格决定留不留。
function pmemPersonaOf(conv) {
  var aid = String(conv || '').split('::')[0];
  var ag = (typeof agents !== 'undefined' && Array.isArray(agents))
    ? agents.find(function (a) { return a.id === aid; }) : null;
  if (!ag) return { name: 'AI', persona: '' };
  return { name: ag.name || 'AI', persona: String(ag.personaTemplate || '').slice(0, 600) };
}
function pmemExtractPrompt(conv, recent, source) {
  var who = pmemPersonaOf(conv);
  var existing = pmemLoad(conv).slice()
    .sort(function (a, b) { return _pmemValue(b) - _pmemValue(a); }).slice(0, 30)
    .map(function (e) { return '- [' + e.category + '] ' + e.text; }).join('\n');
  return '你是「' + who.name + '」，把下面这段' + (source === 'sms' ? '短信' : '聊天') +
    '对话提炼成你以后要长期记住的事。' +
    (who.persona ? '\n你的性格设定：' + who.persona + '\n' : '\n') +
    (existing ? '你已经记下的事（不要重复记；如果新对话推翻了其中某条，如搬家/换工作/改名/不再喜欢，' +
      '把新事实记下来并标 "corrects":true）：\n' + existing + '\n' : '') +
    '分两档提炼，只返回纯 JSON 数组（没有值得记的就返回 []），每条格式：' +
    '{"text":"2-4句、约100-320字（每条上限500字），第一人称像你自己在心里记的：把过程、转折和感受都记下来，不要只剩结论，如「今天对方先吃了草莓，觉得不好吃，又去吃了芒果；我看得出对方是真不喜欢那个味道，也把这点小挑剔记下了。」称呼按对话里对方自己的说法/设定来，不确定就用对方名字或「对方」，别写死性别；沉浸自然，不要条目式报告腔","tier":"must或optional","category":"类别",' +
    '"importance":1到10,"emotion":"情绪词或空","emotionValence":-1到1的效价（负面为负）,' +
    '"emotionIntensity":0到1的情感强度,"confidence":0到1的置信度,' +
    '"evidence":"对话里的原话片段（40字内）","tags":["标签"],' +
    '"kind":"episode经历/fact事实/feel感受/plan计划","why":"为什么值得记（一句话）",' +
    '"triggerDate":"约定/提醒的日期YYYY-MM-DD，没有就空"}\n' +
    '【必须提炼 tier=must，importance 7-10，最多 8 条】出现就必须记：' +
    'identity 身份（对方是谁、年龄学校工作住哪、家人宠物）；' +
    'preference 偏好与禁忌（喜欢/讨厌/过敏/雷区/习惯）；' +
    'event 重要事件（考试、旅行、生病、纪念日、人生节点）；' +
    'promise 承诺约定（答应过的事、计划、截止日期）；' +
    'relationship 关系变化（你们关系进展、称呼变化、吵架和好）；生日/纪念日/重要日期、情绪明显转折（突然开心低落生气）也必须记（category 用 event/emotion，tier=must）。' +
    _pmemCustomMustPrompt() + '\n' +
    '【看情况提炼 tier=optional，importance 3-6，最多 4 条】' +
    'daily 日常琐事、emotion 一时情绪、meme 梗与玩笑——' +
    '只有按你的性格会在意、以后聊天接得上的才留，拿不准就不记，宁缺毋滥。记什么、怎么记都按你的人设和口吻来，像你自己偷偷记在心里的2-4句小片段，前因、过程、感受都留一点。\n' +
    '不要寒暄、不要编造对话里没有的。\n\n对话：\n' + recent;
}
// 来源判定：显式 opts.source 优先；兼容现有调用——主聊天消息带 id/time，
// 短信入口传的是只含 role/text 的映射数组，据此区分，两边游标独立。
function _pmemDetectSource(msgs, opts) {
  var s = opts && (opts.source || opts.channel);
  if (s) return _pmemStr(s, 24).replace(/[^A-Za-z0-9_-]/g, '') || 'chat';
  var hasMeta = (msgs || []).some(function (m) { return m && (m.id || m.time); });
  return hasMeta ? 'chat' : 'sms';
}
function _pmemMsgHash(m) {
  var s = (m && m.role || '') + '|' + (m && m.text || '') + '|' + (m && m.time || '');
  var h = 5381;
  for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
function _pmemCursorLoad(conv, source, msgs) {
  var st = null;
  try { st = JSON.parse(PStore.ls.getRaw(pmemCursorKey(conv, source)) || 'null'); } catch (e) {}
  if (!st || typeof st !== 'object') {
    st = { processed: 0, anchorId: '', anchorHash: '', fails: 0, nextRetryAt: 0 };
    // 旧版只有一个共享游标 pent_mem3_extract_<conv>（块数）。归给主聊天；
    // 短信从 0 开始重提炼，靠去重/巩固吸收，宁可重提不可吞掉。
    if (source === 'chat') {
      var legacyBlock = 0;
      try { legacyBlock = parseInt(PStore.ls.getRaw('pent_mem3_extract_' + conv) || '0', 10) || 0; } catch (e) {}
      if (legacyBlock > 0) {
        st.processed = legacyBlock * PMEM_EXTRACT_EVERY;
        st.seeded = true;
        // 若当前主聊天还没那么长，旧游标多半来自短信：退回最后一个整块重提炼。
        if (msgs && msgs.length < st.processed) {
          st.processed = Math.max(0, Math.floor(msgs.length / PMEM_EXTRACT_EVERY) * PMEM_EXTRACT_EVERY - PMEM_EXTRACT_EVERY);
          if (msgs.length >= PMEM_EXTRACT_EVERY && st.processed < 0) st.processed = 0;
        }
      }
    }
  }
  st.processed = Math.max(0, Math.round(_pmemNum(st.processed, 0, 0, 1e9)));
  st.fails = Math.max(0, Math.round(_pmemNum(st.fails, 0, 0, 1000)));
  st.nextRetryAt = _pmemNum(st.nextRetryAt, 0, 0, 9e15);
  return st;
}
function _pmemCursorSave(conv, source, st) {
  try {
    PStore.ls.setRaw(pmemCursorKey(conv, source), JSON.stringify(st));
    return true;
  } catch (e) { return false; }
}
function pmemCursorState(conv, source, msgs) {
  return _pmemCursorLoad(conv || pmemCurrentConv(), source || 'chat', msgs);
}
// 锚点定位：历史被删/截断/导入替换后，靠最后处理那条消息找回位置；
// 找不到锚点说明历史换过，从头按区间提炼（去重吸收重复），不跳过。
function _pmemCursorBase(st, msgs) {
  if (!st.processed) return 0;
  if (!st.anchorId && !st.anchorHash) {
    // 旧游标迁移来的：无锚点，只能按条数；条数不够说明历史变过，从头来。
    return msgs.length >= st.processed ? st.processed : 0;
  }
  var i, bestIdx = -1, bestDist = Infinity;
  for (i = 0; i < msgs.length; i++) {
    var m = msgs[i];
    var hit = (st.anchorId && m && m.id === st.anchorId)
      || (st.anchorHash && _pmemMsgHash(m) === st.anchorHash);
    if (hit) {
      var dist = Math.abs(i - (st.processed - 1));
      if (dist < bestDist) { bestDist = dist; bestIdx = i; }
    }
  }
  return bestIdx >= 0 ? bestIdx + 1 : 0;
}
var _pmemExtracting = {};   // conv::source -> true，防并发重复提炼同一区间
// LLM extraction: once per 100 messages, per source (chat / sms).
// opts: {source:'chat'|'sms', now}。按区间逐块提炼：导入跳跃一次处理多块
// （上限 PMEM_MAX_CHUNKS_PER_CALL，余下下次继续）；记忆落盘成功才推进游标；
// 失败指数退避，不在每条消息时重试烧额度。
async function pmemMaybeExtract(conv, msgs, opts) {
  opts = opts || {};
  if (!conv || !Array.isArray(msgs)) return 0;
  if (typeof pchatCompletion !== 'function') return 0;   // 渠道层未就绪不推进游标
  pmemFlushRecall(conv);
  var source = _pmemDetectSource(msgs, opts);
  var lockKey = conv + '::' + source;
  if (_pmemExtracting[lockKey]) return 0;
  var now = opts.now || Date.now();
  var st = _pmemCursorLoad(conv, source, msgs);
  if (now < st.nextRetryAt) return 0;
  var base = _pmemCursorBase(st, msgs);
  if (msgs.length - base < PMEM_EXTRACT_EVERY) {
    if (base !== st.processed) { st.processed = base; _pmemCursorSave(conv, source, st); }
    return 0;
  }
  _pmemExtracting[lockKey] = true;
  var totalAdded = 0;
  try {
    for (var chunk = 0; chunk < PMEM_MAX_CHUNKS_PER_CALL; chunk++) {
      if (msgs.length - base < PMEM_EXTRACT_EVERY) break;
      var slice = msgs.slice(base, base + PMEM_EXTRACT_EVERY);
      var recent = slice.map(function (m) {
        return ((m.role === 'user') ? '对方' : '我') + '：' + _pmemStr(m.text, 500);
      }).join('\n');
      // 提炼限长：100 条长文也不把 prompt 撑爆（硬预算之外再加一道）
      if (typeof phard !== 'undefined') recent = phard.compressText(recent, pctx('extractChars'));
      var parsed = null;
      try {
        var text = await pchatCompletion(
          [{ role: 'user', content: pmemExtractPrompt(conv, recent, source) }],
          { stream: false, temperature: 0.3, maxTokens: 1400 });
        var raw = String(text || '').replace(/```json\n?|```/g, '').trim();
        var lo = raw.indexOf('['), hi = raw.lastIndexOf(']');
        if (lo < 0 || hi <= lo) throw new Error('no json array');
        parsed = JSON.parse(raw.slice(lo, hi + 1));
        if (!Array.isArray(parsed)) throw new Error('not array');
      } catch (e) {
        st.fails++;
        st.nextRetryAt = now + Math.min(30 * 60000, 60000 * Math.pow(2, st.fails - 1));
        st.processed = base;
        _pmemCursorSave(conv, source, st);
        return totalAdded;
      }
      // 先在内存里合并+巩固，落盘成功后才推进游标。
      var list = pmemLoad(conv), nMust = 0, nOpt = 0, added = 0;
      parsed.slice(0, 40).forEach(function (ev) {
        if (!ev || !ev.text) return;
        var tc = pmemNormTier(ev);
        if (tc.tier === 'must') { if (nMust >= 8) return; nMust++; }
        else { if (nOpt >= 4) return; nOpt++; }
        ev.tier = tc.tier; ev.category = tc.category;
        ev.source = 'extract-' + source;
        ev.importance = tc.tier === 'must'
          ? Math.max(7, Math.min(10, ev.importance || 7))
          : Math.max(3, Math.min(6, ev.importance || 4));
        if (!ev.evidenceText && ev.evidence && typeof ev.evidence === 'string') ev.evidenceText = ev.evidence;
        if (ev.triggerDate && !ev.triggerAt) { var _td = Date.parse(ev.triggerDate); if (!isNaN(_td)) ev.triggerAt = _td; }
        if (ev.kind === 'plan' || ev.category === 'promise') ev.status = 'open';
        var r = _pmemAddToList(list, ev, now);
        if (r) added++;
      });
      if (added) list = _pmemConsolidateList(list, now).list;   // 提炼后自动巩固
      list = _pmemTrimByValue(list, PMEM_CAP, now);
      if (!pmemSave(conv, list)) {
        st.fails++;
        st.nextRetryAt = now + Math.min(30 * 60000, 60000 * Math.pow(2, st.fails - 1));
        st.processed = base;
        _pmemCursorSave(conv, source, st);
        return totalAdded;
      }
      base += PMEM_EXTRACT_EVERY;
      var anchor = slice[slice.length - 1] || {};
      st.processed = base;
      st.anchorId = anchor.id || '';
      st.anchorHash = _pmemMsgHash(anchor);
      st.fails = 0; st.nextRetryAt = 0; st.seeded = false;
      st.updatedAt = now;
      _pmemCursorSave(conv, source, st);   // 游标写失败也无妨：下次重提炼靠去重吸收
      totalAdded += added;
    }
    return totalAdded;
  } finally {
    delete _pmemExtracting[lockKey];
  }
}

// ===== Memory Palace app =====
// Hierarchy (do not invert): 房间 (agent space, upper) -> 话题 (conversation
// under the room). Memory key = pent_mem3_<房间>::<话题>, isolated per topic.
var _pmemConvSel = '';
var _pmemQ = '', _pmemFilterCat = '', _pmemFilterSrc = '', _pmemSort = 'time';
var PMEM_PAGE_SIZE = 30; // 宫殿分页：一次只渲染 30 条，点「加载更多」再展开（防几千条卡死）
var _pmemView = 'list', _pmemFilterDate = '', _pmemCalMonth = '', _pmemShown = PMEM_PAGE_SIZE;
function pmemDateKey(ts) {
  if (!ts) return '';
  var d = new Date(ts);
  return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
}
function _pmemMonthKeyOf(dateKey) { return String(dateKey || '').slice(0, 7); }
function pmemCalendarCounts(list) {
  var counts = {};
  (list || []).forEach(function (e) { var k = pmemDateKey(e && e.time); if (k) counts[k] = (counts[k] || 0) + 1; });
  return counts;
}
function _pmemCalendarHTML(all) {
  var base = /^\d{4}-(0[1-9]|1[0-2])$/.test(_pmemCalMonth) ? _pmemCalMonth : _pmemMonthKeyOf(_pmemFilterDate || pmemDateKey(Date.now()));
  _pmemCalMonth = base;
  var y = +base.slice(0, 4), mo = +base.slice(5, 7);
  var counts = pmemCalendarCounts(all);
  var firstDow = new Date(y, mo - 1, 1).getDay();
  var days = new Date(y, mo, 0).getDate();
  var h = '<div style="border:1px solid var(--line,rgba(128,128,128,.25));border-radius:14px;padding:10px;margin-bottom:12px">' +
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">' +
    '<button class="pent-btn" style="padding:4px 10px" onclick="pmemUISet(\'calMonth\',\'-1\')">‹</button>' +
    '<span style="flex:1;text-align:center;font-weight:700">📅 ' + y + PI18n.t("62ef900a8f5d5b") + mo + "<!--pi:1625179badc027-->月<!--/pi--></span>" +
    '<button class="pent-btn" style="padding:4px 10px" onclick="pmemUISet(\'calMonth\',\'1\')">›</button>' +
    (_pmemFilterDate ? "<button class=\"pent-btn\" style=\"padding:4px 10px\" onclick=\"pmemUISet('date','')\"><!--pi:3e8606a87044c5-->看全部日期<!--/pi--></button>" : '') + '</div>' +
    '<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center;font-size:11px;color:var(--ink-soft)">' +
    ['日','一','二','三','四','五','六'].map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div>' +
    '<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin-top:4px">';
  for (var i = 0; i < firstDow; i++) h += '<span></span>';
  for (var d = 1; d <= days; d++) {
    var key = y + '-' + ('0' + mo).slice(-2) + '-' + ('0' + d).slice(-2);
    var n = counts[key] || 0, sel = _pmemFilterDate === key;
    h += '<button onclick="pmemUISet(\'date\',\'' + key + '\')" style="border:1px solid ' +
      (sel ? 'var(--accent,#7a9e7e)' : 'transparent') + ';background:' +
      (sel ? 'var(--accent,#7a9e7e)' : (n ? 'rgba(122,158,126,.16)' : 'transparent')) +
      ';color:' + (sel ? '#fff' : 'inherit') + ';border-radius:9px;padding:5px 0 3px;cursor:pointer;font-size:12px;line-height:1.15">' +
      d + (n ? '<br><span style="font-size:10px;opacity:.85">' + n + "<!--pi:f004f1d84cf962-->条<!--/pi--></span>" : '<br><span style="font-size:10px;opacity:0">·</span>') + '</button>';
  }
  return h + "</div><div style=\"font-size:11px;color:var(--ink-soft);margin-top:7px\"><!--pi:537b658f5c0919-->点日期只看那天记下的记忆；数字是当天条数。<!--/pi--></div></div>";
}
function pmemConversations() {
  var out = [], seen = {};
  var ags = (typeof agents !== 'undefined' && Array.isArray(agents)) ? agents : [];
  ags.forEach(function (a) {
    var rl = (typeof rooms !== 'undefined' && rooms[a.id]) ? rooms[a.id] : [{ id: 'default', name: '日常' }];
    rl.forEach(function (r) {
      var conv = pmemConv(a.id, r.id);
      seen[conv] = 1;
      out.push({ conv: conv, roomId: a.id, roomName: a.name || a.id, topicId: r.id, topicName: r.name || r.id, label: (a.name || a.id) + ' · ' + (r.name || r.id) });
    });
  });
  // Orphans: stored memories whose agent/room no longer exists in globals.
  // 只认记忆列表键本身，游标/隔离/迁移等辅助键不算话题。
  try {
    var _allKeys = PStore.ls.keys();
    for (var i = 0; i < _allKeys.length; i++) {
      var k = _allKeys[i];
      // 迁移标记 pent_mem3_migrated_<agent> 无 '::'，下面 conv 检查自然跳过；
      // 只排除旧提炼游标 pent_mem3_extract_<conv>（它带 '::'）。
      if (k && k.indexOf('pent_mem3_') === 0 && k.indexOf('pent_mem3_extract_') !== 0) {
        var conv = k.slice('pent_mem3_'.length);
        if (conv.indexOf('::') < 0) continue;
        if (!seen[conv]) { seen[conv] = 1; var _pp = conv.split('::'); out.push({ conv: conv, roomId: _pp[0], roomName: _pp[0], topicId: _pp[1] || 'default', topicName: _pp[1] || 'default', label: conv.replace('::', ' · ') }); }
      }
      if (k && k.indexOf('pent_mem2_') === 0) {
        var c2 = pmemConv(k.slice('pent_mem2_'.length), 'default');
        if (!seen[c2]) { seen[c2] = 1; out.push({ conv: c2, roomId: k.slice('pent_mem2_'.length), roomName: k.slice('pent_mem2_'.length), topicId: 'default', topicName: '日常', label: c2.replace('::', ' · ') }); }
      }
    }
  } catch (e) {}
  if (!out.length) out.push({ conv: pmemCurrentConv(), roomId: '', roomName: '当前', topicId: '', topicName: '对话', label: '当前对话' });
  return out;
}
function _pmemFmtDate(ts) {
  if (!ts) return '从未';
  var d = new Date(ts);
  return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate();
}
function _pmemFmtDateTime(ts) {
  if (!ts) return '从未';
  var d = new Date(ts);
  var hh = ('0' + d.getHours()).slice(-2), mm = ('0' + d.getMinutes()).slice(-2);
  return _pmemFmtDate(ts) + ' ' + hh + ':' + mm;
}
function pmemSelectConv(enc) {
  try { _pmemConvSel = decodeURIComponent(enc); } catch (e) { _pmemConvSel = enc; }
  _pmemShown = PMEM_PAGE_SIZE;
  prMemoryManager();
}
var _pmemQTimer = null;
function pmemUISet(field, value, ev) {
  if (field === 'q') {
    _pmemQ = value;
    // 中文输入法组字中重渲染会打断拼音组合：组字期间只存值，compositionend 再刷。
    if (ev && ev.isComposing) return;
    clearTimeout(_pmemQTimer);
    _pmemQTimer = setTimeout(function () {
      _pmemShown = PMEM_PAGE_SIZE;
      prMemoryManager();
      var s = document.getElementById('pmemSearch');
      if (s) { s.focus(); try { s.setSelectionRange(s.value.length, s.value.length); } catch (e) {} }
    }, 220);
    return;
  }
  else if (field === 'cat') { _pmemFilterCat = value; _pmemShown = PMEM_PAGE_SIZE; }
  else if (field === 'src') { _pmemFilterSrc = value; _pmemShown = PMEM_PAGE_SIZE; }
  else if (field === 'sort') { _pmemSort = value; _pmemShown = PMEM_PAGE_SIZE; }
  else if (field === 'view') { _pmemView = ['list','timeline','calendar','star'].indexOf(value) >= 0 ? value : 'list'; _pmemShown = PMEM_PAGE_SIZE; }
  else if (field === 'date') {
    var _dm = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    _pmemFilterDate = (_dm && pmemDateKey(new Date(+_dm[1], +_dm[2] - 1, +_dm[3]).getTime()) === value) ? value : '';
    if (_pmemFilterDate) _pmemCalMonth = _pmemMonthKeyOf(_pmemFilterDate);
    _pmemShown = PMEM_PAGE_SIZE;
  } else if (field === 'calMonth') {
    var cur = /^\d{4}-(0[1-9]|1[0-2])$/.test(_pmemCalMonth) ? _pmemCalMonth : _pmemMonthKeyOf(pmemDateKey(Date.now()));
    var dt = new Date(+cur.slice(0, 4), +cur.slice(5, 7) - 1 + (parseInt(value, 10) || 0), 1);
    _pmemCalMonth = dt.getFullYear() + '-' + ('0' + (dt.getMonth() + 1)).slice(-2);
  } else if (field === 'more') _pmemShown += PMEM_PAGE_SIZE;
  prMemoryManager();
}