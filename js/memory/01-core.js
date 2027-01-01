// ===== Long-term memory, per-conversation (parallel worlds) =====
// 架构思路（参考 SullyOS 的事件化记忆，但独立实现）：
//   房间 (agent) -> 话题 (room) 隔离；每条记忆是一个「事件」，带重要度、
//   情感（词 + 效价 valence + 强度 intensity）、标签、置信度、来源与证据；
//   按类别半衰期衰减；召回按 相关性/重要度/鲜活度/召回强化/情感强度 加权；
//   相似事件可巩固合并（保留来源、次数、时间跨度）。
// 存储兼容：键名仍是 pent_mem3_<房间>::<话题>，旧字段全部保留（新字段是
// 超集），旧导出文件可导入，新导出文件旧版也能读（多余字段被忽略）。
// 辅助状态（提取游标/损坏隔离）用 pent_mem4_ 前缀，避免被当成记忆列表扫描。
var PMEM_EXTRACT_EVERY = 100;
var PMEM_CAP = 8000; // 软上限：每话题最多 8000 条（v4.6 评估上调），按价值截断（必须记/钉选优先）；字节预算仍是安全阀，防 localStorage 配额爆
var PMEM_TEXT_MAX = 500; // 每条记忆正文硬上限 500 字（2-4 句沉浸细节足够，防单条撑爆）
// 宫殿存 localStorage（约 5MB 硬顶，多话题共享），条数之外再加字节预算：
// 单话题序列化超 200 万字符时按价值瘦身截断，防配额爆掉整表写不进去。
// 落盘时省略默认值字段（读回 normalize 补齐），典型一条约省三成体积。
var PMEM_BYTE_BUDGET = 2000000;
var PMEM_MAX_CHUNKS_PER_CALL = 3;   // 导入跳跃时一次最多提炼 3 个区间，余下下次继续
var PMEM_PENDING_RECALL_MS = 30 * 60000;
// 提炼分级格式（每 100 条提炼一次的产出标准）：
// 必须提炼 tier=must —— 身份 identity / 偏好与禁忌 preference /
//   重要事件 event / 承诺约定 promise / 关系变化 relationship /
//   用户交代 explicit。出现就必须记，importance 7-10，最多 8 条。
// 看情况提炼 tier=optional —— 日常琐事 daily / 情绪 emotion /
//   梗与玩笑 meme。只有这个角色性格会在意、以后聊得上的才留，
//   importance 3-6，最多 4 条；拿不准就不记，宁缺毋滥。
var PMEM_CATS = {
  identity: '身份', preference: '偏好禁忌', event: '重要事件',
  promise: '承诺约定', relationship: '关系变化', explicit: '用户交代',
  daily: '日常琐事', emotion: '情绪', meme: '梗'
};
var PMEM_MUST_CATS = ['identity', 'preference', 'event', 'promise', 'relationship', 'explicit'];
// 按类别的衰减半衰期（天）：身份几乎不忘，情绪/琐事淡得快。
var PMEM_HALF_LIFE_DAYS = {
  identity: 3650, explicit: 1080, preference: 720, relationship: 540,
  promise: 365, event: 365, meme: 90, daily: 45, emotion: 21
};
// v4.6 记忆大改造（参考 Ombre Brain/心潮·念/Obsidian 双链/SullyOS 分层等
// 公开设计思想，原创实现、未复制第三方代码；协议核查见 docs/memory-research.md）：
// kind 分层 episode经历/fact事实/feel感受/plan计划；pinned 钉选核心永不衰减；
// status open未解决/done已解决；triggerAt 到期浮现；archived 归档式遗忘
// （淡去不删除、可恢复）；links 双向关联（反向链接自动）；conflictWith 矛盾标记；
// why 为什么记；digested 已被做梦消化。
var PMEM_KINDS = { episode: '经历', fact: '事实', feel: '感受', plan: '计划' };
function pmemKindOf(ev) {
  if (ev && PMEM_KINDS[ev.kind]) return ev.kind;
  var c = ev && ev.category;
  if (c === 'promise') return 'plan';
  if (c === 'emotion') return 'feel';
  if (c === 'identity' || c === 'preference' || c === 'explicit') return 'fact';
  return 'episode';
}
function pmemGraphCfg() { try { var c = PStore.ls.getJSON('pent_memgraph_cfg', null) || {}; return { links: c.links !== false, serendipity: c.serendipity !== false, mood: c.mood !== false }; } catch (e) { return { links: true, serendipity: true, mood: true }; } }
function pmemGraphToggle(field, on) { try { var c = PStore.ls.getJSON('pent_memgraph_cfg', null) || {}; c[field] = !!on; PStore.ls.setJSON('pent_memgraph_cfg', c); } catch (e) {} if (typeof showToast === 'function') showToast(on ? PI18n.t("233ecf651666ea") : PI18n.t("8bc81e8edcccba")); }
var PMEM_SOURCE_LABELS = {
  flat: '核心档案',
  'extract-chat': '主聊天提炼', 'extract-sms': '短信提炼', extract: '对话提炼',
  explicit: '你说「记住」', manual: '手动记下', interaction: '互动记录',
  import: '导入', 'import-legacy': '旧版导入', legacy: '旧版迁移',
  chat: '聊天', sms: '短信', forum: '论坛', moments: '朋友圈', game: '游戏'
};
function pmemSourceLabel(s) { return PMEM_SOURCE_LABELS[s] || String(s || '未知来源'); }
function pmemNormTier(ev) {
  var cat = (ev && PMEM_CATS[ev.category]) ? ev.category : '';
  var tier = (ev && (ev.tier === 'must' || ev.tier === 'optional')) ? ev.tier : '';
  if (!tier) tier = PMEM_MUST_CATS.indexOf(cat) >= 0 ? 'must'
    : (cat ? 'optional' : ((ev && ev.importance || 5) >= 7 ? 'must' : 'optional'));
  if (!cat) cat = tier === 'must' ? 'event' : 'daily';
  // 类别与分级冲突时以类别为准（必须类不许降级成看情况）
  if (PMEM_MUST_CATS.indexOf(cat) >= 0) tier = 'must';
  return { tier: tier, category: cat };
}
function pmemConv(agentId, roomId) {
  return (agentId || 'default') + '::' + (roomId || 'default');
}
function pmemCurrentConv() {
  var a = (typeof activeAgentId !== 'undefined' && activeAgentId) || 'default';
  var r = (typeof activeRoomId !== 'undefined' && activeRoomId) || 'default';
  return pmemConv(a, r);
}
function pmemKey(conv) { return 'pent_mem3_' + conv; }
function pmemQuarantineKey(conv) { return 'pent_mem4_quarantine_' + conv; }
function pmemCursorKey(conv, source) { return 'pent_mem4_cursor_' + conv + '::' + source; }
// 第7步：记忆优化开关（默认开）。关掉后不自动合并近重复/纠正、不做多样性重排，
// 原始记忆一条条独立留着；同 id 更新（导入同一条）仍合并，防重复灌水。
function pmemOptCfg() { try { var c = PStore.ls.getJSON('pent_memopt_cfg', null) || {}; return { on: c.on !== false }; } catch (e) { return { on: true }; } }
function pmemOptToggle(on) { try { PStore.ls.setJSON('pent_memopt_cfg', { on: !!on }); } catch (e) {} if (typeof showToast === 'function') showToast(on ? PI18n.t("3c0234176c2b0f") : PI18n.t("32a6fbaea68f86")); }
// 原始不删：合并/纠正前把被吸收的原文快照归档（每话题最近200份），可查可恢复依据。
function pmemArchiveKey(conv) { return 'pent_mem4_archive_' + conv; }
function _pmemArchive(conv, items, reason) {
  if (!items || !items.length) return 0;
  try {
    var cur = PStore.ls.getJSON(pmemArchiveKey(conv), []) || [];
    if (!Array.isArray(cur)) cur = [];
    var seen = {}; cur.forEach(function (x) { seen[x.id + '|' + _pmemHash(x.text)] = 1; });
    var added = 0;
    items.forEach(function (ev) {
      if (!ev || !ev.text) return;
      var k = ev.id + '|' + _pmemHash(ev.text);
      if (seen[k]) return; seen[k] = 1;
      cur.push({ id: ev.id, text: ev.text, category: ev.category, tier: ev.tier, time: ev.time, reason: reason || 'merge', at: Date.now() });
      added++;
    });
    PStore.ls.setJSON(pmemArchiveKey(conv), cur.slice(-200));
    return added;
  } catch (e) { return 0; }
}
function pmemArchiveList(conv) { try { var a = PStore.ls.getJSON(pmemArchiveKey(conv || pmemCurrentConv()), []) || []; return Array.isArray(a) ? a : []; } catch (e) { return []; } }

// ── 基础校验/归一化 ────────────────────────────────────────────────
function _pmemNum(v, def, lo, hi) {
  var n = (typeof v === 'number') ? v : parseFloat(v);
  if (!isFinite(n)) n = def;
  return Math.max(lo, Math.min(hi, n));
}
function _pmemTime(v, def, now) {
  var n = (typeof v === 'number') ? v : Date.parse(v);
  if (!isFinite(n) || n < 946684800000) return def;          // 2000 年以前视为无效
  return Math.min(n, (now || Date.now()) + 86400000);        // 未来最多容忍 1 天
}
function _pmemStr(v, max) { return (v == null ? '' : String(v)).slice(0, max); }
function _pmemHash(s) {
  var h1 = 5381, h2 = 52711;
  s = String(s || '');
  for (var i = 0; i < s.length; i++) {
    h1 = ((h1 << 5) + h1 + s.charCodeAt(i)) >>> 0;
    h2 = ((h2 << 5) + h2 + s.charCodeAt(s.length - 1 - i)) >>> 0;
  }
  return h1.toString(36) + h2.toString(36);
}
// id 必须确定性：旧数据无 id / id 带非法字符时，每次 load 生成随机 id 会让
// 删除、召回计数、导入去重全部对不上同一条。非法字符清洗保留，无 id 用
// 文本+时间哈希（同一条旧记忆每次 load 都是同一个 id）。
function _pmemId(v, seed) {
  var s = _pmemStr(v, 64).trim();
  if (/^[A-Za-z0-9_-]+$/.test(s)) return s;
  var cleaned = s.replace(/[^A-Za-z0-9_-]/g, '_').replace(/^_+|_+$/g, '');
  if (cleaned) return cleaned.slice(0, 64);
  return 'ev_h' + _pmemHash(seed || s);
}
function _pmemTags(v) {
  if (!Array.isArray(v)) return [];
  var out = [], seen = {};
  v.forEach(function (t) {
    var s = _pmemStr(t, 24).trim();
    if (s && !seen[s] && out.length < 8) { seen[s] = 1; out.push(s); }
  });
  return out;
}
// 情感词 -> 效价/强度 的粗略推断（模型没给数值时兜底，旧数据也能显示）。
var _PMEM_EMO_POS = ['开心', '高兴', '幸福', '快乐', '喜欢', '爱', '兴奋', '感动', '安心', '期待', '自豪', '温暖', '甜', 'happy', 'joy', 'love'];
var _PMEM_EMO_NEG = ['难过', '伤心', '焦虑', '生气', '害怕', '讨厌', '委屈', '失望', '痛苦', '孤独', '紧张', '烦', '哭', '恨', 'sad', 'angry', 'afraid'];
function pmemInferEmotion(word) {
  var w = String(word || '');
  if (!w) return { valence: 0, intensity: 0 };
  var v = 0;
  _PMEM_EMO_POS.forEach(function (x) { if (w.indexOf(x) >= 0) v += 0.7; });
  _PMEM_EMO_NEG.forEach(function (x) { if (w.indexOf(x) >= 0) v -= 0.7; });
  var inten = 0.45;
  if (/(很|非常|特别|极|超级|超|太)/.test(w)) inten = 0.85;
  else if (/(有点|稍微|略|淡淡)/.test(w)) inten = 0.25;
  if (v === 0) inten = 0.3;
  return { valence: Math.max(-1, Math.min(1, v)), intensity: inten };
}
function _pmemDefaultConfidence(source) {
  if (source === 'explicit' || source === 'manual') return 0.95;
  if (source === 'interaction' || source === 'forum' || source === 'moments') return 0.85;
  if (source === 'legacy' || source === 'import-legacy') return 0.6;
  if (source === 'import') return 0.65;
  return 0.7; // extract 等模型提炼
}
function _pmemSources(v, primary, at, countMode) {
  var out = [], by = {};
  function push(src, count, firstAt, lastAt) {
    src = _pmemStr(src, 40) || 'chat';
    if (by[src]) {
      // countMode='max'：同一条记忆的更新版导入，次数取大不叠加（防重复导入灌水）
      by[src].count = countMode === 'max' ? Math.max(by[src].count, count) : by[src].count + count;
      by[src].firstAt = Math.min(by[src].firstAt, firstAt);
      by[src].lastAt = Math.max(by[src].lastAt, lastAt);
    } else {
      by[src] = { source: src, count: count, firstAt: firstAt, lastAt: lastAt };
      out.push(by[src]);
    }
  }
  if (Array.isArray(v)) v.slice(0, 12).forEach(function (s) {
    if (!s) return;
    if (typeof s === 'string') push(s, 1, at, at);
    else push(s.source, Math.max(1, Math.min(100000, Math.round(_pmemNum(s.count, 1, 1, 100000)))),
      _pmemTime(s.firstAt, at), _pmemTime(s.lastAt, at));
  });
  if (!out.length) push(primary || 'chat', 1, at, at);
  return out.slice(0, 12);
}
function _pmemEvidence(v) {
  if (!Array.isArray(v)) return [];
  var out = [];
  v.slice(0, 5).forEach(function (e) {
    if (!e) return;
    var text = _pmemStr(typeof e === 'string' ? e : e.text, 240).trim();
    if (!text) return;
    out.push({ text: text, source: _pmemStr(e.source, 40) || '',
      at: _pmemTime(e.at, 0) || 0 });
  });
  return out;
}
// 把任意来源的一条记忆（旧版/导入/模型输出）归一化成完整事件；无文本返回 null。
function pmemNormalize(ev, now) {
  if (!ev || typeof ev !== 'object') return null;
  now = now || Date.now();
  var text = _pmemStr(ev.text, PMEM_TEXT_MAX).trim();
  if (!text && ev.key != null && ev.value != null) text = _pmemStr(ev.key + '：' + ev.value, PMEM_TEXT_MAX).trim();
  if (!text) return null;
  var tc = pmemNormTier(ev);
  var source = _pmemStr(ev.source, 40) || 'chat';
  var time = _pmemTime(ev.time, now, now);
  var firstSeen = _pmemTime(ev.firstSeen != null ? ev.firstSeen : ev.spanStart, time, now);
  var lastSeen = _pmemTime(ev.lastSeen != null ? ev.lastSeen : ev.spanEnd, time, now);
  if (lastSeen < firstSeen) lastSeen = firstSeen;
  var emotion = _pmemStr(ev.emotion, 24).trim();
  var inferred = pmemInferEmotion(emotion);
  var valence = (ev.emotionValence != null) ? _pmemNum(ev.emotionValence, inferred.valence, -1, 1)
    : (ev.valence != null ? _pmemNum(ev.valence, inferred.valence, -1, 1) : inferred.valence);
  var intensity = (ev.emotionIntensity != null) ? _pmemNum(ev.emotionIntensity, inferred.intensity, 0, 1)
    : (ev.intensity != null ? _pmemNum(ev.intensity, inferred.intensity, 0, 1) : inferred.intensity);
  var evidence = _pmemEvidence(ev.evidence);
  if (!evidence.length && ev.evidenceText) {
    var et = _pmemStr(ev.evidenceText, 240).trim();
    if (et) evidence = [{ text: et, source: source, at: time }];
  }
  var revisions = [];
  if (Array.isArray(ev.revisions)) ev.revisions.slice(-5).forEach(function (r) {
    if (r && r.text) revisions.push({ text: _pmemStr(r.text, PMEM_TEXT_MAX),
      at: _pmemTime(r.at, time, now), source: _pmemStr(r.source, 40) });
  });
  return {
    id: _pmemId(ev.id, text + '|' + time + '|' + tc.category), text: text, tier: tc.tier, category: tc.category,
    importance: Math.round(_pmemNum(ev.importance, 5, 1, 10) * 10) / 10,
    emotion: emotion, emotionValence: Math.round(valence * 100) / 100,
    emotionIntensity: Math.round(intensity * 100) / 100,
    tags: _pmemTags(ev.tags),
    confidence: Math.round(_pmemNum(ev.confidence, _pmemDefaultConfidence(source), 0, 1) * 100) / 100,
    time: time, firstSeen: firstSeen, lastSeen: lastSeen,
    updatedAt: _pmemTime(ev.updatedAt, lastSeen, now),
    lastRecall: _pmemTime(ev.lastRecall, 0, now) || 0,
    recallCount: Math.max(0, Math.min(100000, Math.round(_pmemNum(ev.recallCount, 0, 0, 100000)))),
    occurrenceCount: Math.max(1, Math.min(100000, Math.round(_pmemNum(ev.occurrenceCount, 1, 1, 100000)))),
    mergedCount: Math.max(0, Math.min(100000, Math.round(_pmemNum(ev.mergedCount, 0, 0, 100000)))),
    consolidateCount: Math.max(0, Math.min(100000, Math.round(_pmemNum(ev.consolidateCount, 0, 0, 100000)))),
    source: source, sources: _pmemSources(ev.sources, source, time),
    evidence: evidence, revisions: revisions,
    mergedIds: Array.isArray(ev.mergedIds) ? ev.mergedIds.slice(0, 20).map(function (x) { return _pmemStr(x, 64); }) : [],
    kind: pmemKindOf(ev),
    pinned: !!ev.pinned,
    status: (ev.status === 'open' || ev.status === 'done') ? ev.status
      : (tc.category === 'promise' ? 'open' : ''),
    triggerAt: _pmemTime(ev.triggerAt != null ? ev.triggerAt : ev.triggerDate, 0, now + 86400000 * 3650) || 0,
    archived: !!ev.archived,
    digested: !!ev.digested,
    why: _pmemStr(ev.why || ev.whyRemembered, 120).trim(),
    links: Array.isArray(ev.links) ? ev.links.slice(0, 8).map(function (x) { return _pmemStr(x, 64); }).filter(Boolean) : [],
    conflictWith: Array.isArray(ev.conflictWith) ? ev.conflictWith.slice(0, 4).map(function (x) { return _pmemStr(x, 64); }).filter(Boolean) : []
  };
}

// ── 存储：损坏数据隔离，绝不直接覆盖 ───────────────────────────────
// 读原始串并判断是否损坏（解析失败或不是数组）。
function _pmemReadRaw(conv) {
  var raw = null;
  try { raw = PStore.ls.getRaw(pmemKey(conv)); } catch (e) {}
  if (raw == null || raw === '') return { raw: raw, list: [], corrupt: false };
  try {
    var a = JSON.parse(raw);
    if (Array.isArray(a)) return { raw: raw, list: a, corrupt: false };
  } catch (e) {}
  return { raw: raw, list: [], corrupt: true };
}
// 把损坏原文隔离保存；已隔离过同一份则视为成功。失败（配额等）返回 false。
// 多次损坏保留最近 3 份（旧格式 {raw} 兼容读入），不让第二次损坏覆盖第一份。
function _pmemQuarantine(conv, raw) {
  try {
    var qk = pmemQuarantineKey(conv);
    var items = [];
    var existing = PStore.ls.getRaw(qk);
    if (existing) {
      try {
        var parsed = JSON.parse(existing);
        if (parsed && Array.isArray(parsed.items)) items = parsed.items;
        else if (parsed && typeof parsed.raw === 'string') items = [{ at: parsed.at || 0, raw: parsed.raw }];
      } catch (e) {}
    }
    if (items.some(function (x) { return x && x.raw === raw; })) return true;
    items.push({ at: Date.now(), raw: raw });
    PStore.ls.setRaw(qk, JSON.stringify({ conv: conv, items: items.slice(-3) }));
    return true;
  } catch (e) { return false; }
}
function pmemHasQuarantine(conv) {
  try { return !!PStore.ls.getRaw(pmemQuarantineKey(conv)); } catch (e) { return false; }
}
function pmemMigrate(conv) {
  var parts = String(conv).split('::');
  if (parts[1] !== 'default') return;
  var flag = 'pent_mem3_migrated_' + parts[0];
  try {
    if (PStore.ls.getRaw(flag)) return;
    var legacyRaw = PStore.ls.getRaw('pent_mem2_' + parts[0]);
    if (legacyRaw == null || legacyRaw === '') { PStore.ls.setRaw(flag, '1'); return; }
    var legacy = null;
    try { legacy = JSON.parse(legacyRaw); } catch (e) {}
    if (!Array.isArray(legacy)) {
      // 旧数据损坏：隔离保存后才标记迁移完成，原文不丢。
      if (_pmemQuarantine(conv, legacyRaw)) PStore.ls.setRaw(flag, '1');
      return;
    }
    if (legacy.length) {
      var cur = _pmemReadRaw(conv);
      if (cur.corrupt) return;               // 当前数据损坏时不覆盖，等隔离流程处理
      var list = cur.list.map(function (e) { return pmemNormalize(e); }).filter(Boolean);
      var seen = {};
      list.forEach(function (e) { seen[e.id] = 1; });
      legacy.forEach(function (e) {
        if (!e || !(e.text || (e.key != null && e.value != null)) || (e.id && seen[e.id])) return;
        var n = pmemNormalize(Object.assign({}, e, { source: e.source || 'legacy' }));
        if (n && !seen[n.id]) { seen[n.id] = 1; list.push(n); }
      });
      if (!pmemSave(conv, _pmemTrimByValue(list, PMEM_CAP))) return; // 落盘失败下次再迁
    }
    PStore.ls.setRaw(flag, '1');
  } catch (e) {}
}
var _pmemLoadCache = {};
function pmemLoad(conv) {
  conv = conv || pmemCurrentConv();
  pmemMigrate(conv);
  var r = _pmemReadRaw(conv);
  if (!r.corrupt && r.raw) {
    var _ck = r.raw.length + ':' + _pmemHash(r.raw.slice(0, 4096) + r.raw.slice(-4096));
    var _hit = _pmemLoadCache[conv];
    if (_hit && _hit.key === _ck) return _hit.list;
    var _list = _pmemLoadInner(conv, r);
    _pmemLoadCache[conv] = { key: _ck, list: _list };
    return _list;
  }
  return _pmemLoadInner(conv, r);
}
function _pmemLoadInner(conv, r) {
  if (r.corrupt) { _pmemQuarantine(conv, r.raw); return []; }  // 只隔离，不动原文
  // 同 id 只留一份（取更新的那份）：重复 id 会让删除/召回计数一次命中多条。
  var byId = {}, order = [];
  r.list.forEach(function (e) {
    var n = pmemNormalize(e);
    if (!n) return;
    var prev = byId[n.id];
    if (!prev) { byId[n.id] = n; order.push(n.id); }
    else if ((n.updatedAt || 0) >= (prev.updatedAt || 0)) byId[n.id] = n;
  });
  return order.map(function (id) { return byId[id]; });
}
// 返回是否落盘成功。覆盖损坏数据前必须先隔离成功，否则拒绝写入。
function _pmemSlim(ev) {
  if (!ev || typeof ev !== 'object') return ev;
  var o = {};
  Object.keys(ev).forEach(function (k) {
    var v = ev[k];
    if ((k === 'revisions' || k === 'mergedIds' || k === 'tags' || k === 'evidence' || k === 'links' || k === 'conflictWith') && Array.isArray(v) && !v.length) return;
    if ((k === 'pinned' || k === 'archived' || k === 'digested') && !v) return;
    if ((k === 'status' || k === 'why') && !v) return;
    if (k === 'triggerAt' && !v) return;
    if (k === 'kind' && v === pmemKindOf(ev)) return;
    if (k === 'tier' && ((PMEM_MUST_CATS.indexOf(ev.category) >= 0) === (v === 'must'))) return;
    if (k === 'confidence' && v === _pmemDefaultConfidence(ev.source)) return;
    if ((k === 'lastRecall' || k === 'recallCount' || k === 'mergedCount' || k === 'consolidateCount') && !v) return;
    if (k === 'occurrenceCount' && v === 1) return;
    if ((k === 'firstSeen' || k === 'lastSeen') && v === ev.time) return;
    if (k === 'updatedAt' && v === ev.lastSeen) return;
    if (k === 'emotion' && !v) return;
    if (k === 'sources' && Array.isArray(v) && v.length === 1 && v[0] && v[0].source === ev.source && v[0].at === ev.time) return;
    o[k] = v;
  });
  return o;
}
function pmemSave(conv, list) {
  var _pmemSaveResult = _pmemSaveInner(conv, list);
  if (_pmemSaveResult) {
    try { document.dispatchEvent(new CustomEvent('pent-memory-changed', { detail: { conv: conv || pmemCurrentConv() } })); } catch (e) {}
  }
  return _pmemSaveResult;
}
function _pmemSaveInner(conv, list) {
  conv = conv || pmemCurrentConv();
  var cur = _pmemReadRaw(conv);
  if (cur.corrupt && !_pmemQuarantine(conv, cur.raw)) return false;
  try {
    var keep = list, payload = JSON.stringify(keep.map(_pmemSlim));
    while (payload.length > PMEM_BYTE_BUDGET && keep.length > 1) {
      keep = _pmemTrimByValue(keep, Math.max(1, Math.floor(keep.length * 0.92)));
      payload = JSON.stringify(keep.map(_pmemSlim));
    }
    PStore.ls.setRaw(pmemKey(conv), payload);
    return PStore.ls.getRaw(pmemKey(conv)) === payload;  // 回读校验
  } catch (e) { return false; }
}

// ── 文本相似度 ─────────────────────────────────────────────────────
function pmemTokens(text) {
  var t = String(text || '').toLowerCase(), out = {};
  (t.match(/[a-z0-9_]+/g) || []).forEach(function (w) { if (w.length > 1) out[w] = 1; });
  var cjk = t.replace(/[^一-鿿]/g, '');
  for (var i = 0; i + 1 < cjk.length; i++) out[cjk.slice(i, i + 2)] = 1;
  if (cjk.length === 1) out[cjk] = 1;
  return Object.keys(out);
}
var _pmemTokCache = {}, _pmemTokCacheN = 0;
function _pmemEvTokens(ev) {
  var key = ev.id, sig = _pmemHash(ev.text + '|' + (ev.tags || []).join(',') + '|' + (ev.emotion || ''));
  var hit = _pmemTokCache[key];
  if (hit && hit.sig === sig) return hit.set;
  var set = _pmemTokenSet(ev.text + ' ' + (ev.tags || []).join(' ') + ' ' + (ev.emotion || ''));
  if (_pmemTokCacheN > 20000) { _pmemTokCache = {}; _pmemTokCacheN = 0; }
  if (!_pmemTokCache[key]) _pmemTokCacheN++;
  _pmemTokCache[key] = { sig: sig, set: set };
  return set;
}
function _pmemTokenSet(text) {
  var s = {}; pmemTokens(text).forEach(function (x) { s[x] = 1; }); return s;
}
function _pmemSimSets(sa, sb) {
  var ka = Object.keys(sa), kb = Object.keys(sb);
  if (!ka.length || !kb.length) return 0;
  var hit = 0;
  ka.forEach(function (x) { if (sb[x]) hit++; });
  return hit / Math.max(ka.length, kb.length);
}
function pmemSimilarity(a, b) { return _pmemSimSets(_pmemTokenSet(a), _pmemTokenSet(b)); }

// ── 衰减与价值 ─────────────────────────────────────────────────────
function pmemHalfLifeDays(ev) {
  return PMEM_HALF_LIFE_DAYS[ev && ev.category] || 180;
}
// 鲜活度：距上次「出现/更新」越久越淡。刻意不用 lastRecall，
// 否则每次被想起就刷新、越想越忘不掉（自我强化）。
function pmemDecayFactor(ev, now) {
  if (ev && ev.pinned) return 1;   // 钉选核心永不衰减
  now = now || Date.now();
  var anchor = Math.max(ev.lastSeen || 0, ev.updatedAt || 0, ev.time || 0);
  var ageDays = Math.max(0, (now - anchor) / 86400000);
  return Math.pow(0.5, ageDays / pmemHalfLifeDays(ev));
}
// 当前强度 0..1：鲜活度 × 重要度 × 置信度，召回只给封顶的小加成。
function pmemStrength(ev, now) {
  var decay = pmemDecayFactor(ev, now);
  var base = decay * (0.3 + 0.7 * (ev.importance || 5) / 10) * (0.75 + 0.25 * (ev.confidence == null ? 0.7 : ev.confidence));
  var recallBoost = Math.min(0.12, Math.log(1 + (ev.recallCount || 0)) * 0.03) * decay;
  return Math.max(0, Math.min(1, base + recallBoost));
}
function pmemDecayState(ev, now) {
  if (pmemHalfLifeDays(ev) >= 720) return '长期保留';
  var d = pmemDecayFactor(ev, now);
  if (d >= 0.75) return '鲜活';
  if (d >= 0.4) return '还清楚';
  if (d >= 0.15) return '慢慢变淡';
  return '已很淡';
}
// 截断/保留价值：必须记 > 重要度/置信度/鲜活/常被想起/情感强。
function _pmemValue(ev, now) {
  return (ev.pinned ? 10000 : 0) + (ev.archived ? -500 : 0)
    + (ev.status === 'open' ? 20 : 0)
    + (ev.tier === 'must' ? 100 : 0)
    + (ev.importance || 5) * 4
    + (ev.confidence == null ? 0.7 : ev.confidence) * 10
    + pmemDecayFactor(ev, now) * 8
    + Math.min(8, Math.log(1 + (ev.recallCount || 0)) * 2)
    + (ev.emotionIntensity || 0) * 3
    + Math.min(4, Math.log(1 + (ev.occurrenceCount || 1)));
}
function _pmemTrimByValue(list, cap, now) {
  if (list.length <= cap) return list;
  now = now || Date.now();
  return list.slice()
    .sort(function (a, b) { return _pmemValue(b, now) - _pmemValue(a, now); })
    .slice(0, cap)
    .sort(function (a, b) { return (a.time || 0) - (b.time || 0); });
}