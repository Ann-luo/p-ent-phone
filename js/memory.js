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
var PMEM_CAP = 5000; // 软上限：每话题最多 5000 条，按价值截断（必须记优先）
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
function pmemOptToggle(on) { try { PStore.ls.setJSON('pent_memopt_cfg', { on: !!on }); } catch (e) {} if (typeof showToast === 'function') showToast(on ? '🧠 记忆优化已开：自动合并/纠正留痕/多样性召回' : '🧠 记忆优化已关：原始记忆独立保留，不自动合并'); }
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
    mergedIds: Array.isArray(ev.mergedIds) ? ev.mergedIds.slice(0, 20).map(function (x) { return _pmemStr(x, 64); }) : []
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
function pmemLoad(conv) {
  conv = conv || pmemCurrentConv();
  pmemMigrate(conv);
  var r = _pmemReadRaw(conv);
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
    if ((k === 'revisions' || k === 'mergedIds' || k === 'tags' || k === 'evidence') && Array.isArray(v) && !v.length) return;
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
  return (ev.tier === 'must' ? 100 : 0)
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

// ── 合并（去重/纠正/巩固共用）─────────────────────────────────────
// 把 other 并入 keeper：来源/证据/标签取并集，次数相加，时间跨度取全程，
// 重要度取高，置信度按「多源印证」提升。preferText='incoming' 时用新文本
// （纠正事实），旧文本进 revisions 留痕。
function _pmemMergeIntoEvent(keeper, other, opts) {
  opts = opts || {};
  var now = opts.now || Date.now();
  if (opts.preferText === 'incoming' && other.text && other.text !== keeper.text) {
    keeper.revisions = (keeper.revisions || []).concat(
      [{ text: keeper.text, at: now, source: other.source }]).slice(-5);
    keeper.text = other.text;
  } else if (opts.preferText === 'longer' && other.text.length > keeper.text.length
      && pmemSimilarity(keeper.text, other.text) > 0.9) {
    keeper.text = other.text;
  }
  keeper.importance = Math.max(keeper.importance || 5, other.importance || 5);
  keeper.confidence = opts.countMode === 'max'
    ? Math.max(keeper.confidence == null ? 0.7 : keeper.confidence,
               other.confidence == null ? 0.7 : other.confidence)
    : Math.round(Math.min(0.99,
      1 - (1 - (keeper.confidence == null ? 0.7 : keeper.confidence))
        * (1 - (other.confidence == null ? 0.7 : other.confidence))) * 100) / 100;
  if (other.tier === 'must' && keeper.tier !== 'must') {
    keeper.tier = 'must'; keeper.category = other.category;
  }
  if ((other.emotionIntensity || 0) > (keeper.emotionIntensity || 0) || !keeper.emotion) {
    keeper.emotion = other.emotion || keeper.emotion;
    keeper.emotionValence = other.emotionValence || 0;
    keeper.emotionIntensity = other.emotionIntensity || 0;
  }
  keeper.tags = _pmemTags((keeper.tags || []).concat(other.tags || []));
  keeper.firstSeen = Math.min(keeper.firstSeen || keeper.time, other.firstSeen || other.time);
  keeper.lastSeen = Math.max(keeper.lastSeen || keeper.time, other.lastSeen || other.time, opts.touch ? now : 0);
  keeper.time = Math.min(keeper.time || now, other.time || now);
  keeper.updatedAt = Math.max(keeper.updatedAt || 0, other.updatedAt || 0, opts.touch ? now : 0);
  var maxMode = opts.countMode === 'max';   // 同一条的更新版：次数取大，不叠加
  keeper.recallCount = maxMode
    ? Math.max(keeper.recallCount || 0, other.recallCount || 0)
    : (keeper.recallCount || 0) + (opts.addRecall ? (other.recallCount || 0) : 0);
  keeper.lastRecall = Math.max(keeper.lastRecall || 0, other.lastRecall || 0);
  keeper.occurrenceCount = maxMode
    ? Math.max(keeper.occurrenceCount || 1, other.occurrenceCount || 1)
    : (keeper.occurrenceCount || 1) + (other.occurrenceCount || 1);
  keeper.mergedCount = maxMode
    ? Math.max(keeper.mergedCount || 0, other.mergedCount || 0)
    : (keeper.mergedCount || 0) + 1 + (other.mergedCount || 0);
  keeper.consolidateCount = maxMode
    ? Math.max(keeper.consolidateCount || 0, other.consolidateCount || 0)
    : (keeper.consolidateCount || 0) + (opts.consolidate ? 1 : 0) + (other.consolidateCount || 0);
  if (other.id && other.id !== keeper.id) {
    keeper.mergedIds = (keeper.mergedIds || []).concat([other.id], other.mergedIds || []).slice(0, 20);
  }
  keeper.sources = _pmemSources((keeper.sources || []).concat(other.sources || []),
    keeper.source, keeper.time, maxMode ? 'max' : '');
  var evSeen = {}, evidence = [];
  (keeper.evidence || []).concat(other.evidence || []).forEach(function (e) {
    if (e && e.text && !evSeen[e.text] && evidence.length < 5) { evSeen[e.text] = 1; evidence.push(e); }
  });
  keeper.evidence = evidence;
  keeper.revisions = (keeper.revisions || []).concat(other.revisions || []).slice(-5);
  return keeper;
}
// 在 list 里加入一条（纯内存，不落盘）：近重复合并、纠正更新文本。
// 返回 {item, added, merged}。
function _pmemAddToList(list, evRaw, now) {
  now = now || Date.now();
  var incoming = pmemNormalize(Object.assign({}, evRaw, {
    time: evRaw.time || now, firstSeen: evRaw.firstSeen || evRaw.time || now,
    lastSeen: evRaw.lastSeen || evRaw.time || now, updatedAt: now
  }), now);
  if (!incoming) return null;
  if (!incoming.evidence.length && evRaw.evidenceText) {
    incoming.evidence = [{ text: _pmemStr(evRaw.evidenceText, 240), source: incoming.source, at: now }];
  }
  var best = null, bestSim = 0, correctTarget = null, correctSim = 0;
  var inSet = _pmemTokenSet(incoming.text + ' ' + incoming.tags.join(' '));
  list.forEach(function (e) {
    var sim = _pmemSimSets(_pmemTokenSet(e.text + ' ' + (e.tags || []).join(' ')), inSet);
    if (sim > bestSim) { bestSim = sim; best = e; }
    // 纠正：同类别、共享主体词但内容变了（如搬家/换工作），相似度不会太高。
    if ((e.category === incoming.category || (e.tier === 'must' && incoming.tier === 'must'))
        && sim > correctSim) { correctSim = sim; correctTarget = e; }
  });
  var isCorrection = !!(evRaw.corrects || evRaw.replaces);
  var target = null;
  var sameId = evRaw.id ? list.find(function (e) { return e.id === incoming.id; }) : null;
  var optOn = pmemOptCfg().on;
  if (sameId) target = sameId;
  else if (optOn && best && bestSim > 0.85) target = best;
  else if (optOn && isCorrection && correctTarget && correctSim > 0.05) target = correctTarget; // 搬家/换工作类纠正共享词少，阈值放低但须同类别
  if (target) {
    var _snapshot = JSON.parse(JSON.stringify(target));
    var authoritative = isCorrection || incoming.source === 'explicit' || incoming.source === 'manual'
      || (incoming.confidence || 0) >= (target.confidence || 0);
    _pmemMergeIntoEvent(target, incoming, {
      now: now, touch: true,
      preferText: authoritative ? 'incoming' : 'longer'
    });
    return { item: target, added: false, merged: true, archived: [_snapshot, incoming] };
  }
  list.push(incoming);
  return { item: incoming, added: true, merged: false };
}
function pmemAdd(conv, ev) {
  if (!ev || !ev.text || !String(ev.text).trim()) return null;
  conv = conv || pmemCurrentConv();
  var list = pmemLoad(conv);
  var r = _pmemAddToList(list, ev, Date.now());
  if (!r) return null;
  if (r.archived) _pmemArchive(conv, r.archived, 'merge');
  list = _pmemTrimByValue(list, PMEM_CAP);
  if (!pmemSave(conv, list)) return null;   // 落盘失败不假装记下了
  return r.item;
}

// ── 巩固：相似事件合并成一条，保留来源/次数/时间跨度 ──────────────
function _pmemConsolidateList(list, now) {
  now = now || Date.now();
  var items = list.slice().sort(function (a, b) { return _pmemValue(b, now) - _pmemValue(a, now); });
  var sets = items.map(function (e) { return _pmemTokenSet(e.text + ' ' + (e.tags || []).join(' ')); });
  var absorbed = {}, out = [], merged = 0, archived = [];
  items.forEach(function (keeper, i) {
    if (absorbed[i]) return;
    items.forEach(function (other, j) {
      if (j <= i || absorbed[j]) return;
      var sim = _pmemSimSets(sets[i], sets[j]);
      var sharedTag = (keeper.tags || []).some(function (t) { return (other.tags || []).indexOf(t) >= 0; });
      var catOk = keeper.category === other.category || sim > 0.9
        || keeper.category === 'daily' || other.category === 'daily';
      var hit = catOk && (sim >= 0.78 || (sim >= 0.65 && sharedTag && keeper.category === other.category));
      if (hit) {
        archived.push(JSON.parse(JSON.stringify(other)));
        _pmemMergeIntoEvent(keeper, other, { now: now, consolidate: true, addRecall: true, preferText: 'longer' });
        absorbed[j] = 1; merged++;
      }
    });
    out.push(keeper);
  });
  out.sort(function (a, b) { return (a.time || 0) - (b.time || 0); });
  return { list: out, merged: merged, archived: archived };
}
// 手动/自动巩固入口。返回 {before, after, merged, ok}。
function pmemConsolidate(conv) {
  conv = conv || pmemCurrentConv();
  if (!pmemOptCfg().on) return { before: pmemLoad(conv).length, after: pmemLoad(conv).length, merged: 0, ok: false, off: true };
  var list = pmemLoad(conv);
  var r = _pmemConsolidateList(list, Date.now());
  if (!r.merged) return { before: list.length, after: list.length, merged: 0, ok: true };
  if (r.archived) _pmemArchive(conv, r.archived, 'consolidate');
  var ok = pmemSave(conv, r.list);
  return { before: list.length, after: ok ? r.list.length : list.length,
    merged: ok ? r.merged : 0, ok: ok };
}
function pmemConsolidateUI() {
  var r = pmemConsolidate(_pmemConvSel || pmemCurrentConv());
  prMemoryManager();
  if (typeof pnotify === 'function') {
    pnotify(r.off
      ? { title: '🧠 记忆优化已关', text: '先在设置里打开记忆优化，再整理合并；原始记忆都还在', icon: 'ℹ️' }
      : r.ok
      ? { title: '🧩 整理完成', text: r.merged ? ('合并了 ' + r.merged + ' 条相似记忆（原文已归档），还剩 ' + r.after + ' 条') : '没有需要合并的相似记忆', icon: '✅' }
      : { title: '❌ 整理失败', text: '保存失败，记忆未改动', icon: '⚠️' });
  }
}

// ── 可选向量检索（默认关，用户自填 embedding API）──────────────────
// 思路参考事件化记忆的混合召回，独立实现：本地打分（关键词/重要度/
// 情感/衰减）始终是底座；开了向量且填了 API 时，再把语义相似度混进来
// 排序，没填/失败/超时一律降级本地，不阻塞聊天。向量只存本机
// （int8 量化+base64，按话题隔离），记忆原文只发给用户自己填的接口。
var PMEM_VEC_KEY = 'pent_memvec_cfg';
var PMEM_VEC_CANDIDATES = 120;   // 每话题最多给多少条建向量（按本地分挑）
var PMEM_VEC_BATCH = 48;         // 一次最多补多少条，防一次烧太多
var _pmemVecSimCache = {};       // conv -> {qh, sims:{id:sim}, at}
var _pmemVecInflight = {};
function _pmemVecVault() {
  return (typeof PKeyVault !== 'undefined' && PKeyVault.available()) ? PKeyVault : null;
}
function pmemVecCfg() {
  var c = null;
  try { c = PStore.ls.getJSON(PMEM_VEC_KEY, null); } catch (e) {}
  c = (c && typeof c === 'object') ? c : {};
  var key = _pmemStr(c.key, 300).trim();
  var v = _pmemVecVault();
  if (!key && v) key = v.get('memvec:key') || '';
  return { on: !!c.on, base: _pmemStr(c.base, 300).trim(), key: key,
    model: _pmemStr(c.model, 120).trim() || 'text-embedding-3-small' };
}
function pmemVecSaveCfg(patch) {
  var c = pmemVecCfg(); for (var k in patch) c[k] = patch[k];
  var toSave = { on: c.on, base: c.base, key: c.key, model: c.model };
  var v = _pmemVecVault();
  if (v && !v.tokenReady()) {
    var _oldRaw = null;
    try { _oldRaw = PStore.ls.getJSON(PMEM_VEC_KEY, null); } catch (e) {}
    toSave.key = (_oldRaw && _oldRaw.key) || '';
  } else if (v) {
    if (!c.key) v.remove('memvec:key');
    else if (v.set('memvec:key', c.key)) toSave.key = '';
  }
  try { PStore.ls.setJSON(PMEM_VEC_KEY, toSave); } catch (e) {}
  _pmemVecSimCache = {};
  return c;
}
function pmemVecReady() { var c = pmemVecCfg(); return !!(c.on && c.base && c.key && /^https:\/\//i.test(c.base)); }
function pmemVecCosine(a, b) {
  if (!a || !b || a.length !== b.length || !a.length) return 0;
  var dot = 0, na = 0, nb = 0;
  for (var i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  if (!na || !nb) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}
// int8 量化存本机：一千多维向量压到约 2KB/条，相似度误差可忽略。
function pmemVecQuantize(v) {
  var max = 0, i;
  for (i = 0; i < v.length; i++) max = Math.max(max, Math.abs(v[i]));
  if (!max) max = 1;
  var bin = '';
  for (i = 0; i < v.length; i++) {
    var q = Math.max(-127, Math.min(127, Math.round(v[i] / max * 127)));
    bin += String.fromCharCode(q & 0xff);
  }
  var b64 = (typeof btoa === 'function') ? btoa(bin)
    : (typeof Buffer !== 'undefined' ? Buffer.from(bin, 'binary').toString('base64') : '');
  return { s: Math.round(max * 1e6) / 1e6, b: b64 };
}
function pmemVecDequantize(q) {
  if (!q || !q.b || !q.s) return null;
  var bin;
  try {
    bin = (typeof atob === 'function') ? atob(q.b)
      : (typeof Buffer !== 'undefined' ? Buffer.from(q.b, 'base64').toString('binary') : '');
  } catch (e) { return null; }
  if (!bin) return null;
  var out = new Array(bin.length);
  for (var i = 0; i < bin.length; i++) {
    var code = bin.charCodeAt(i); if (code > 127) code -= 256;
    out[i] = code / 127 * q.s;
  }
  return out;
}
function _pmemVecStoreKey(conv) { return 'pent_memvec_' + conv; }
function _pmemVecLoadStore(conv) {
  try {
    var s = PStore.ls.getJSON(_pmemVecStoreKey(conv), null);
    if (s && typeof s === 'object' && s.items && typeof s.items === 'object') return s;
  } catch (e) {}
  return { model: '', dim: 0, items: {} };
}
function _pmemVecSaveStore(conv, store) {
  try { PStore.ls.setJSON(_pmemVecStoreKey(conv), store); return true; }
  catch (e) { return false; }
}
async function _pmemVecEmbed(texts) {
  var c = pmemVecCfg();
  if (!pmemVecReady() || !texts.length) return null;
  var est = Math.ceil(texts.join('').length / 2) + 10;
  try { if (typeof phard !== 'undefined' && phard.budgetCheck && phard.budgetCheck(est)) return null; } catch (e) {}
  var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  var timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, 8000) : null;
  try {
    var resp = await fetch(c.base.replace(/\/+$/, '') + '/embeddings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.key },
      body: JSON.stringify({ model: c.model, input: texts }),
      signal: ctrl ? ctrl.signal : undefined
    });
    if (!resp.ok) return null;
    var data = await resp.json();
    var rows = (data && Array.isArray(data.data)) ? data.data.slice() : [];
    rows.sort(function (a, b) { return (a.index || 0) - (b.index || 0); });
    var vecs = rows.map(function (r) {
      return (r && Array.isArray(r.embedding) && r.embedding.length >= 8 &&
        r.embedding.every(function (x) { return isFinite(x); })) ? r.embedding : null;
    });
    if (vecs.length !== texts.length || vecs.some(function (v) { return !v; })) return null;
    try { if (typeof phard !== 'undefined' && phard.budgetRecord) phard.budgetRecord(est); } catch (e) {}
    return vecs;
  } catch (e) { return null; }
  finally { if (timer) clearTimeout(timer); }
}
// 预热：给候选记忆补向量 + 算当前问题与各条的语义相似度，存进内存缓存
// 供同步的 pmemRecall 混合排序。失败静默降级，绝不抛错阻塞聊天。
async function pmemVecWarm(conv, query) {
  conv = conv || pmemCurrentConv();
  query = String(query || '').trim().slice(0, 500);
  if (!pmemVecReady() || !query) return false;
  var qh = _pmemHash(query);
  var hit = _pmemVecSimCache[conv];
  if (hit && hit.qh === qh && Date.now() - hit.at < 600000) return true;
  if (_pmemVecInflight[conv]) return _pmemVecInflight[conv];
  var job = (async function () {
    try {
      var list = pmemLoad(conv);
      if (!list.length) return false;
      var now = Date.now(), q = pmemTokens(query);
      var cand = list.map(function (ev) { return { ev: ev, s: pmemScore(ev, q, now) }; })
        .sort(function (a, b) { return b.s - a.s; }).slice(0, PMEM_VEC_CANDIDATES);
      var cfg = pmemVecCfg();
      var store = _pmemVecLoadStore(conv);
      if (store.model !== cfg.model) store = { model: cfg.model, dim: 0, items: {} };
      var missing = cand.filter(function (x) {
        var it = store.items[x.ev.id];
        return !it || it.h !== _pmemHash(x.ev.text);
      }).slice(0, PMEM_VEC_BATCH);
      if (missing.length) {
        var vecs = await _pmemVecEmbed(missing.map(function (x) {
          return (x.ev.text + ' ' + (x.ev.tags || []).join(' ')).slice(0, 500);
        }));
        if (vecs) {
          missing.forEach(function (x, i) {
            store.items[x.ev.id] = { h: _pmemHash(x.ev.text), q: pmemVecQuantize(vecs[i]) };
            store.dim = vecs[i].length;
          });
          // 只留候选范围内的，防向量库无限涨
          var keep = {}; cand.forEach(function (x) { keep[x.ev.id] = 1; });
          Object.keys(store.items).forEach(function (id) { if (!keep[id]) delete store.items[id]; });
          _pmemVecSaveStore(conv, store);
        }
      }
      var qv = await _pmemVecEmbed([query]);
      if (!qv) return false;
      var sims = {};
      cand.forEach(function (x) {
        var it = store.items[x.ev.id];
        if (!it || it.h !== _pmemHash(x.ev.text)) return;
        var v = pmemVecDequantize(it.q);
        if (v && v.length === qv[0].length) sims[x.ev.id] = pmemVecCosine(qv[0], v);
      });
      if (!Object.keys(sims).length) return false;
      _pmemVecSimCache[conv] = { qh: qh, sims: sims, at: Date.now() };
      return true;
    } catch (e) { return false; }
    finally { delete _pmemVecInflight[conv]; }
  })();
  _pmemVecInflight[conv] = job;
  return job;
}
function _pmemVecSimsFor(conv, query) {
  if (!pmemVecReady()) return null;
  var hit = _pmemVecSimCache[conv];
  if (hit && hit.qh === _pmemHash(String(query || '').trim().slice(0, 500)) &&
      Date.now() - hit.at < 600000) return hit.sims;
  // 没缓存就后台预热（下次生效），本次先本地打分
  try { pmemVecWarm(conv, query); } catch (e) {}
  return null;
}
// 混合分：本地 .6 + 语义 .4（相似度先归一到 0..1，低于 .2 当不相关）
function pmemVecHybrid(localScore, sim) {
  if (sim == null || !isFinite(sim)) return localScore;
  var norm = Math.max(0, Math.min(1, (sim - 0.2) / 0.6));
  return localScore * 0.6 + norm * 0.4;
}
function pmemVecSettingsHTML() {
  var c = pmemVecCfg();
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
  var inp = function (id, val, ph, type) {
    return '<input id="' + id + '" type="' + (type || 'text') + '" value="' + esc(val) + '" placeholder="' + esc(ph) +
      '" autocapitalize="off" autocorrect="off" style="width:100%;padding:10px 12px;border-radius:11px;border:1px solid var(--line,#ccc);background:var(--cream-card,#fff);color:var(--ink,#333);font-size:13.5px;box-sizing:border-box;margin-bottom:7px">';
  };
  var h = (typeof PUI !== 'undefined' && PUI.sectionTitle) ? PUI.sectionTitle('🧭 记忆向量检索（可选）')
    : '<div style="font-weight:700;margin:12px 0 8px">🧭 记忆向量检索（可选）</div>';
  h += '<label style="display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid var(--line,#ddd);border-radius:12px;margin-bottom:8px;cursor:pointer">' +
    '<input type="checkbox" ' + (c.on ? 'checked' : '') + ' onchange="pmemVecToggle(this.checked)" style="width:20px;height:20px;margin-top:2px">' +
    '<span><b>语义找记忆</b><br><span style="font-size:12.5px;opacity:.78">默认关。关着/没填 API 时用本地打分（关键词+重要度+情感+衰减，免费）。' +
    '开了并填好下面的 embedding 接口后，找记忆会多一层语义理解（说法不同也能想起来），⚠️ 按你的渠道计费：每条消息约 1 次小调用，' +
    '新记忆分批建向量；Token 硬预算同样管得住。记忆原文只发给你自己填的接口，向量只存本机。</span></span></label>';
  h += inp('pmemVecBase', c.base, 'Embedding API Base URL（https），如 https://api.openai.com/v1');
  h += inp('pmemVecKey', c.key, 'Embedding API Key', 'password');
  h += inp('pmemVecModel', c.model, 'Embedding 模型，如 text-embedding-3-small');
  h += '<div style="display:flex;gap:8px;margin-bottom:6px"><button class="pent-btn" style="flex:1" onclick="pmemVecSaveUI()">💾 保存向量设置</button>' +
    '<button class="pent-btn" style="flex:1" onclick="pmemVecTestUI()">🧪 测试接口</button>' +
    '<button class="pent-btn" style="flex:1" onclick="pmemVecClearUI()">🧹 清向量缓存</button></div>';
  return h;
}
function pmemVecToggle(on) {
  pmemVecSaveCfg({ on: !!on });
  if (typeof showToast === 'function') showToast(on
    ? (pmemVecReady() ? '🧭 向量检索已开，找记忆多一层语义（按渠道计费）' : '🧭 已开，但还没填好 https 接口/Key，先用本地打分')
    : '🧭 向量检索已关，回到本地打分（免费）');
}
function pmemVecSaveUI() {
  function v(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }
  pmemVecSaveCfg({ base: v('pmemVecBase'), key: v('pmemVecKey'), model: v('pmemVecModel') || 'text-embedding-3-small' });
  if (typeof showToast === 'function') showToast(pmemVecReady() || !pmemVecCfg().on
    ? '💾 向量设置已保存' : '⚠️ 接口地址要 https 开头且填 Key，不然还是本地打分');
}
async function pmemVecTestUI() {
  pmemVecSaveUI();
  if (!pmemVecCfg().on) pmemVecSaveCfg({ on: true });
  if (typeof showToast === 'function') showToast('🧪 正在测 embedding 接口…');
  var vecs = await _pmemVecEmbed(['你好，这是一条测试']);
  if (typeof showToast === 'function') showToast(vecs
    ? '✅ 接口通了，向量 ' + vecs[0].length + ' 维，语义找记忆可用'
    : '❌ 没通：查地址/Key/模型名/余额，先继续本地打分不影响聊天');
}
function pmemVecClearUI() {
  var n = 0;
  try {
    var keys = PStore.ls.keys('pent_memvec_').filter(function (k) { return k !== PMEM_VEC_KEY; });
    keys.forEach(function (k) { PStore.ls.remove(k); n++; });
  } catch (e) {}
  _pmemVecSimCache = {};
  if (typeof showToast === 'function') showToast('🧹 已清 ' + n + ' 个话题的向量缓存，记忆本身没动');
}

// ── 召回：加权打分，统计只在真正发送时计 ───────────────────────────
// 权重：相关性 .45 / 重要度 .18 / 鲜活度 .15 / 情感强度 .08 /
//       召回强化 .07（对数封顶）/ 置信度 .04 / 必须记 .03
function pmemScoreParts(ev, qTokens, now) {
  now = now || Date.now();
  var relevance = 0;
  if (qTokens && qTokens.length) {
    var et = _pmemTokenSet(ev.text + ' ' + (ev.tags || []).join(' ') + ' ' + (ev.emotion || ''));
    relevance = qTokens.filter(function (x) { return et[x]; }).length / qTokens.length;
  }
  var parts = {
    relevance: relevance,
    importance: (ev.importance || 5) / 10,
    freshness: pmemDecayFactor(ev, now),
    emotion: ev.emotionIntensity || 0,
    recall: Math.min(1, Math.log(1 + (ev.recallCount || 0)) / Math.log(21)),
    confidence: ev.confidence == null ? 0.7 : ev.confidence,
    tier: ev.tier === 'must' ? 1 : 0
  };
  parts.total = parts.relevance * 0.45 + parts.importance * 0.18 + parts.freshness * 0.15
    + parts.emotion * 0.08 + parts.recall * 0.07 + parts.confidence * 0.04 + parts.tier * 0.03;
  return parts;
}
function pmemScore(ev, qTokens, now) { return pmemScoreParts(ev, qTokens, now).total; }
var _pmemPendingRecall = {};   // conv -> {ids, at} 构建提示词时暂存，真正发送时才计
var _pmemLastCounted = {};     // conv -> {sig, at} 防同一轮重复计数
function pmemMarkRecalled(conv, ids, now) {
  conv = conv || pmemCurrentConv();
  now = now || Date.now();
  if (!ids || !ids.length) return 0;
  var sig = ids.slice().sort().join(',');
  var last = _pmemLastCounted[conv];
  if (last && last.sig === sig && now - last.at < 60000) return 0;
  var list = pmemLoad(conv), idSet = {}, n = 0;
  ids.forEach(function (id) { idSet[id] = 1; });
  list.forEach(function (e) {
    if (idSet[e.id]) { e.recallCount = (e.recallCount || 0) + 1; e.lastRecall = now; n++; }
  });
  if (n && pmemSave(conv, list)) { _pmemLastCounted[conv] = { sig: sig, at: now }; return n; }
  return 0;
}
// 真正发送消息的路径（记住命令/提炼入口都在发送时被调用）触发计数。
function pmemFlushRecall(conv, now) {
  conv = conv || pmemCurrentConv();
  now = now || Date.now();
  var p = _pmemPendingRecall[conv];
  if (!p) return 0;
  delete _pmemPendingRecall[conv];
  if (now - p.at > PMEM_PENDING_RECALL_MS) return 0;
  return pmemMarkRecalled(conv, p.ids, now);
}
// opts: {record:true} 立即计召回（真正发送时）；默认不计，只暂存待确认，
// 避免每次构建提示词（预览/重试/拼上下文）都自我强化。
function pmemRecall(conv, query, limit, opts) {
  opts = opts || {};
  conv = conv || pmemCurrentConv();
  if (typeof conv !== 'string' || conv.indexOf('::') < 0) return []; // 串话题防护：只认 房间::话题
  var list = pmemLoad(conv);
  if (!list.length) return [];
  var now = opts.now || Date.now(), q = pmemTokens(query);
  var vecSims = opts.vecSims || _pmemVecSimsFor(conv, query);
  var scored = list.map(function (ev) {
    var p = pmemScoreParts(ev, q, now);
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
  var evs = picked.map(function (x) { return x.ev; });
  if (evs.length) {
    var ids = evs.map(function (e) { return e.id; });
    if (opts.record || opts.countRecall) pmemMarkRecalled(conv, ids, now);
    else _pmemPendingRecall[conv] = { ids: ids, at: now };
  }
  return evs;
}
function pmemPromptBlock(conv, query, opts) {
  var evs = pmemRecall(conv, query, 6, opts);
  if (!evs.length) return '';
  var lines = evs.map(function (e) {
    var d = new Date(e.time);
    return '- [' + (d.getMonth() + 1) + '/' + d.getDate() + '] ' + e.text + (e.emotion ? '（' + e.emotion + '）' : '');
  });
  return '\n\n【你记得的事】下面是这个对话里你记下来的事。聊天时自然地想起来用，别逐条念，也别编造没记下的事：\n' + lines.join('\n');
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
    '"evidence":"对话里的原话片段（40字内）","tags":["标签"]}\n' +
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
    '<span style="flex:1;text-align:center;font-weight:700">📅 ' + y + '年' + mo + '月</span>' +
    '<button class="pent-btn" style="padding:4px 10px" onclick="pmemUISet(\'calMonth\',\'1\')">›</button>' +
    (_pmemFilterDate ? '<button class="pent-btn" style="padding:4px 10px" onclick="pmemUISet(\'date\',\'\')">看全部日期</button>' : '') + '</div>' +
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
      d + (n ? '<br><span style="font-size:10px;opacity:.85">' + n + '条</span>' : '<br><span style="font-size:10px;opacity:0">·</span>') + '</button>';
  }
  return h + '</div><div style="font-size:11px;color:var(--ink-soft);margin-top:7px">点日期只看那天记下的记忆；数字是当天条数。</div></div>';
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
  else if (field === 'view') { _pmemView = ['list','timeline','calendar'].indexOf(value) >= 0 ? value : 'list'; _pmemShown = PMEM_PAGE_SIZE; }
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
function _pmemFiltered(list, now) {
  var q = _pmemQ.trim().toLowerCase();
  var out = list.filter(function (e) {
    if (_pmemFilterDate && pmemDateKey(e.time) !== _pmemFilterDate) return false;
    if (_pmemFilterCat && e.category !== _pmemFilterCat && e.tier !== _pmemFilterCat) return false;
    if (_pmemFilterSrc && e.source !== _pmemFilterSrc
        && !(e.sources || []).some(function (s) { return s.source === _pmemFilterSrc; })) return false;
    if (q) {
      var hay = (e.text + ' ' + (e.tags || []).join(' ') + ' ' + (e.emotion || '') + ' '
        + (PMEM_CATS[e.category] || '') + ' ' + pmemSourceLabel(e.source)).toLowerCase();
      if (hay.indexOf(q) < 0) return false;
    }
    return true;
  });
  var by = {
    time: function (a, b) { return (b.lastSeen || b.time) - (a.lastSeen || a.time); },
    importance: function (a, b) { return (b.importance - a.importance) || (b.time - a.time); },
    strength: function (a, b) { return pmemStrength(b, now) - pmemStrength(a, now); },
    recall: function (a, b) { return (b.recallCount - a.recallCount) || ((b.lastRecall || 0) - (a.lastRecall || 0)); },
    lastRecall: function (a, b) { return (b.lastRecall || 0) - (a.lastRecall || 0); },
    emotion: function (a, b) { return (b.emotionIntensity || 0) - (a.emotionIntensity || 0); }
  };
  return out.sort(by[_pmemSort] || by.time);
}
function prMemoryLegacy() {
  var el = document.getElementById('pvueMemoryHost') || document.getElementById('paMemoryB') || document.getElementById('paSettingsB'); if (!el) return;
  var convs = pmemConversations();
  if (!_pmemConvSel || !convs.some(function (c) { return c.conv === _pmemConvSel; })) {
    _pmemConvSel = pmemCurrentConv();
    if (!convs.some(function (c) { return c.conv === _pmemConvSel; })) _pmemConvSel = convs[0].conv;
  }
  var now = Date.now();
  var all = pmemLoad(_pmemConvSel);
  // 筛选值已不存在（删光该来源/切话题）时重置，避免下拉显示「全部」却实际在过滤
  if (_pmemFilterCat && _pmemFilterCat !== 'must' && _pmemFilterCat !== 'optional'
      && !PMEM_CATS[_pmemFilterCat]) _pmemFilterCat = '';
  if (_pmemFilterSrc && !all.some(function (e) {
    return (e.sources || []).some(function (x) { return x.source === _pmemFilterSrc; });
  })) _pmemFilterSrc = '';
  var list = _pmemFiltered(all, now);
  var h = '<div style="display:flex;align-items:center;padding:0 0 10px;gap:8px"><span onclick="pcloseApp()" style="cursor:pointer;font-size:22px;min-width:36px">‹</span>' +
    '<span style="font-size:18px;font-weight:600;flex:1">🏛️ 记忆宫殿</span><span style="font-size:12px;color:var(--ink-soft)">' +
    (list.length === all.length ? all.length + ' 条' : list.length + ' / ' + all.length + ' 条') + '</span></div>';
  h += '<details style="font-size:12px;color:var(--ink-soft);margin-bottom:12px;line-height:1.7">' +
    '<summary style="cursor:pointer">ℹ️ 记忆是怎么工作的？</summary>' +
    '层级：房间在上、话题在下，每个话题的记忆互相隔离，不串门。主聊天和短信各聊满 100 条分别提炼一次，互不影响；' +
    '身份/偏好禁忌/重要事件/承诺/关系变化必须记，琐事情绪梗按角色性格看情况记；说「记住……」立即记下。<br>' +
    '每条记忆会随时间慢慢变淡：身份、偏好这类几乎不忘（长期保留），情绪和琐事淡得快；' +
    '「当前强度」就是它现在还记得多牢。聊天时按相关性、重要度、鲜活度、情感强度挑几条想起来，' +
    '真正发出去的消息用到了才算一次「想起」。每条记忆会记成2-4句沉浸细节（过程和感受都留一点），单条最多500字。相似的记忆可以「整理巩固」合并成一条，来源和次数都会保留。全部存在本机。列表一次显示30条，可加载更多；还能切时间线/日历视图，按日期筛选。' +
    '</details>';
  if (pmemHasQuarantine(_pmemConvSel)) {
    h += '<div style="font-size:12px;color:#c0392b;margin-bottom:12px">⚠️ 这个话题有一份损坏的旧记忆数据，已隔离保存、不会被覆盖；下面显示的是完好的部分。</div>';
  }
  // 房间 (upper) -> 话题 (under the room)
  var _roomOrder = [], _byRoom = {};
  convs.forEach(function (c) {
    if (!_byRoom[c.roomId]) { _byRoom[c.roomId] = { name: c.roomName, topics: [] }; _roomOrder.push(c.roomId); }
    _byRoom[c.roomId].topics.push(c);
  });
  _roomOrder.forEach(function (rid) {
    var g = _byRoom[rid];
    h += '<div style="font-size:13px;font-weight:600;margin:10px 0 6px">🏠 ' + pmEsc(g.name) + '</div>';
    h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">';
    g.topics.forEach(function (c) {
      var cnt = pmemLoad(c.conv).length;
      h += '<button class="pent-btn" style="padding:6px 12px;font-size:12px;' + (_pmemConvSel === c.conv ? '' : 'opacity:.55') +
        '" onclick="pmemSelectConv(\'' + encodeURIComponent(c.conv) + '\')">💬 ' + pmEsc(c.topicName) + ' ' + cnt + '</button>';
    });
    h += '</div>';
  });
  h += '<div style="display:flex;gap:8px;margin:12px 0"><button class="pent-btn" style="flex:1" onclick="pmemExportTopic()">📤 导出本话题</button>' +
    '<button class="pent-btn" style="flex:1" onclick="pmemImportTopic()">📥 导入到本话题</button>' +
    '<button class="pent-btn" style="flex:1" onclick="pmemExportAll()">📦 导出全部</button></div>';
  h += '<div style="display:flex;gap:8px;margin-bottom:12px"><input id="pmemAddInp" class="pent-inp" maxlength="500" style="flex:1" placeholder="手动记一条到这个话题…（每条最多500字）"><button class="pent-btn" onclick="pmemManualAdd()">记下</button>' +
    '<button class="pent-btn" onclick="pmemConsolidateUI()" title="把相似的记忆合并成一条">🧩 整理巩固</button></div>';
  // 搜索 / 筛选 / 排序
  var srcs = {};
  all.forEach(function (e) { (e.sources || []).forEach(function (s) { srcs[s.source] = 1; }); });
  function sel(id, field, cur, options) {
    var s = '<select id="' + id + '" class="pent-inp" style="flex:1;min-width:0" onchange="pmemUISet(\'' + field + '\',this.value)">';
    options.forEach(function (o) {
      s += '<option value="' + pmEsc(o[0]) + '"' + (cur === o[0] ? ' selected' : '') + '>' + pmEsc(o[1]) + '</option>';
    });
    return s + '</select>';
  }
  h += '<input id="pmemSearch" class="pent-inp" style="width:100%;margin-bottom:8px;box-sizing:border-box" placeholder="🔍 搜索记忆（内容/标签/情感）…" value="'
    + pmEsc(_pmemQ) + '" oninput="pmemUISet(\'q\',this.value,event)" oncompositionend="pmemUISet(\'q\',this.value)">';
  h += '<div style="display:flex;gap:8px;margin-bottom:12px">'
    + sel('pmemCatSel', 'cat', _pmemFilterCat,
        [['', '全部类别'], ['must', '⭐必须记'], ['optional', '🍃看情况']]
          .concat(Object.keys(PMEM_CATS).map(function (k) { return [k, PMEM_CATS[k]]; })))
    + sel('pmemSrcSel', 'src', _pmemFilterSrc,
        [['', '全部来源']].concat(Object.keys(srcs).map(function (k) { return [k, pmemSourceLabel(k)]; })))
    + sel('pmemSortSel', 'sort', _pmemSort,
        [['time', '最近记录'], ['importance', '重要度'], ['strength', '当前强度'],
         ['recall', '想起次数'], ['lastRecall', '最近想起'], ['emotion', '情感强度']])
    + '</div>';
  h += '<div style="display:flex;gap:6px;margin-bottom:12px">' +
    [['list','📋 列表'],['timeline','🕰️ 时间线'],['calendar','📅 日历']].map(function (v) {
      return '<button class="pent-btn" style="flex:1;padding:7px 4px;' + (_pmemView === v[0] ? '' : 'opacity:.55') +
        '" onclick="pmemUISet(\'view\',\'' + v[0] + '\')">' + v[1] + '</button>';
    }).join('') + '</div>';
  if (_pmemView === 'calendar') h += _pmemCalendarHTML(all);
  else if (_pmemFilterDate) h += '<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;font-size:12px">' +
    '<span style="flex:1">📅 只看 ' + pmEsc(_pmemFilterDate) + ' 记下的记忆</span>' +
    '<button class="pent-btn" style="padding:4px 10px" onclick="pmemUISet(\'date\',\'\')">清除日期</button></div>';
  if (!all.length) h += PUI.empty('🏛️', '这个话题还空着', '聊满 100 条会自动提炼，或说「记住……」');
  else if (!list.length) h += PUI.empty('🔍', '没有匹配的记忆', '换个关键词或清掉筛选试试');
  var shownList = list.slice(0, _pmemShown);
  if (_pmemView === 'timeline') shownList = shownList.slice().sort(function (a, b) { return (b.time || 0) - (a.time || 0); });
  var _lastDay = '';
  shownList.forEach(function (e) {
    if (_pmemView === 'timeline') {
      var _day = pmemDateKey(e.time);
      if (_day !== _lastDay) { _lastDay = _day; h += '<div style="font-size:13px;font-weight:700;margin:14px 0 7px">🕰️ ' + pmEsc(_day || '日期未知') + '</div>'; }
    }
    var strength = Math.round(pmemStrength(e, now) * 100);
    var valenceTxt = e.emotionValence > 0.05 ? '偏积极 +' + e.emotionValence.toFixed(2)
      : (e.emotionValence < -0.05 ? '偏消极 ' + e.emotionValence.toFixed(2) : '中性');
    var srcTxt = (e.sources || []).map(function (s) {
      return pmemSourceLabel(s.source) + (s.count > 1 ? '×' + s.count : '');
    }).join('、') || pmemSourceLabel(e.source);
    var spanTxt = (e.lastSeen && e.firstSeen && e.lastSeen - e.firstSeen > 86400000)
      ? ' · 时间跨度 ' + _pmemFmtDate(e.firstSeen) + ' ~ ' + _pmemFmtDate(e.lastSeen) : '';
    var evidenceTxt = (e.evidence && e.evidence.length)
      ? '<div style="font-size:11px;color:var(--ink-soft);margin-top:2px">证据：「' + pmEsc(e.evidence[0].text) + '」</div>' : '';
    h += PUI.listRaw('<div style="flex:1;min-width:0">' +
      '<div style="font-size:14px">' + pmEsc(e.text) + '</div>' +
      '<div style="font-size:11px;color:var(--ink-soft);margin-top:3px;line-height:1.7">' +
      (e.tier === 'must' ? '⭐必须记' : '🍃看情况') + '·' + pmEsc(PMEM_CATS[e.category] || e.category) +
      ' · 重要度 ' + e.importance + '/10 · 置信度 ' + Math.round((e.confidence == null ? 0.7 : e.confidence) * 100) + '%<br>' +
      '来源：' + pmEsc(srcTxt) + ' · 记录于 ' + _pmemFmtDateTime(e.time) + spanTxt + '<br>' +
      '情感：' + pmEsc(e.emotion || '无') + '（' + valenceTxt + '，强度 ' + Math.round((e.emotionIntensity || 0) * 100) + '%）' +
      ((e.tags && e.tags.length) ? ' · 标签 ' + e.tags.map(function (t) { return '#' + pmEsc(t); }).join(' ') : '') + '<br>' +
      '想起过 ' + (e.recallCount || 0) + ' 次 · 最近想起 ' + _pmemFmtDateTime(e.lastRecall) +
      ' · 出现 ' + (e.occurrenceCount || 1) + ' 次' +
      ((e.consolidateCount || e.mergedCount) ? ' · 巩固合并过 ' + Math.max(e.consolidateCount || 0, 0) + ' 次（并入 ' + (e.mergedCount || 0) + ' 条）' : '') +
      ((e.revisions && e.revisions.length) ? ' · 纠正过 ' + e.revisions.length + ' 次' : '') +
      '</div>' + evidenceTxt +
      '<div style="display:flex;align-items:center;gap:6px;margin-top:4px">' +
      '<div style="flex:1;height:5px;border-radius:3px;background:rgba(128,128,128,.25);overflow:hidden">' +
      '<div style="width:' + strength + '%;height:100%;background:var(--accent,#7a9e7e)"></div></div>' +
      '<span style="font-size:11px;color:var(--ink-soft)">当前强度 ' + strength + '% · ' + pmemDecayState(e, now) + '</span></div>' +
      '</div>' +
      '<span onclick="pmemDelete(\'' + pmEsc(e.id) + '\')" style="cursor:pointer;color:#c0392b;padding:4px">✕</span>',
      { style: 'align-items:flex-start' });
  });
  if (list.length > shownList.length) h += '<button class="pent-btn" onclick="pmemUISet(\'more\',\'1\')" style="width:100%;margin-top:12px">⬇️ 加载更多（已显示 ' + shownList.length + ' / ' + list.length + ' 条）</button>';
  else if (list.length > PMEM_PAGE_SIZE) h += '<div style="text-align:center;font-size:12px;color:var(--ink-soft);margin-top:12px">已显示全部 ' + list.length + ' 条</div>';
  if (all.length) h += '<button class="pent-btn" onclick="pmemClearAll()" style="width:100%;margin-top:14px;background:transparent;color:#c0392b;box-shadow:none;border:1px solid rgba(192,57,43,.4)">🗑️ 清空这个话题的记忆</button>';
  el.style.overflow = 'auto'; PUI.setHTML(el, h, 'memory');
}
function pmemManualAdd() {
  var inp = document.getElementById('pmemAddInp');
  if (!inp || !inp.value.trim()) return;
  var ok = pmemAdd(_pmemConvSel || pmemCurrentConv(),
    { text: inp.value.trim().slice(0, PMEM_TEXT_MAX), importance: 7, tier: 'must', category: 'explicit', source: 'manual', confidence: 0.95 });
  prMemoryManager();
  if (typeof pnotify === 'function') {
    pnotify(ok ? { title: '🏛️ 已记下', icon: '✅' }
               : { title: '❌ 没记下', text: '保存失败（空间不足或数据损坏已隔离）', icon: '⚠️' });
  }
}
function pmemDelete(id) {
  var conv = _pmemConvSel || pmemCurrentConv();
  var victim = pmemLoad(conv).find(function (e) { return e.id === id; });
  pmemSave(conv, pmemLoad(conv).filter(function (e) { return e.id !== id; }));
  // 两边打通：删宫殿里的核心档案条目，聊天内记忆同步删（仅当前话题）
  if (victim && String(id).indexOf('flat_') === 0 && conv === pmemCurrentConv()
      && typeof memoryStore !== 'undefined' && Array.isArray(memoryStore)) {
    var k = (victim.tags && victim.tags[0]) || '';
    var before = memoryStore.length;
    memoryStore = memoryStore.filter(function (m) { return m.key !== k; });
    if (memoryStore.length < before && typeof saveData === 'function') saveData();
  }
  prMemoryManager();
}
function pmemClearAll() {
  var conv = _pmemConvSel || pmemCurrentConv();
  if (!confirm('清空这个话题的全部长期记忆？')) return;
  pmemSave(conv, []);
  prMemoryManager();
}

// ── Export / import, per 房间 -> 话题 ──────────────────────────────
// 导出格式与旧版兼容（type/version/memories 不变，新字段是超集）。
function pmemTopicMeta(conv) {
  var c = pmemConversations().find(function (x) { return x.conv === conv; });
  if (c) return c;
  var pp = String(conv).split('::');
  return { conv: conv, roomId: pp[0], roomName: pp[0], topicId: pp[1] || 'default', topicName: pp[1] || 'default' };
}
function pmemExportTopic(conv) {
  conv = conv || _pmemConvSel || pmemCurrentConv();
  var meta = pmemTopicMeta(conv);
  var data = { type: 'pent-memory', version: 1, schema: 2, exportedAt: new Date().toISOString(),
    room: { id: meta.roomId, name: meta.roomName },
    topic: { id: meta.topicId, name: meta.topicName },
    conv: conv, memories: pmemLoad(conv) };
  var label = meta.roomName + '-' + meta.topicName + '-记忆-' + new Date().toISOString().slice(0, 10) + '.json';
  if (typeof saveFileToDevice === 'function') saveFileToDevice(label, JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
  return data;
}
function pmemExportAll() {
  var topics = pmemConversations().map(function (c) {
    return { room: { id: c.roomId, name: c.roomName }, topic: { id: c.topicId, name: c.topicName },
             conv: c.conv, memories: pmemLoad(c.conv) };
  });
  var data = { type: 'pent-memory-all', version: 1, schema: 2, exportedAt: new Date().toISOString(), topics: topics };
  if (typeof saveFileToDevice === 'function')
    saveFileToDevice('记忆宫殿-全部房间话题-' + new Date().toISOString().slice(0, 10) + '.json',
                     JSON.stringify(data, null, 2), 'application/json;charset=utf-8');
  return data;
}
// 导入合并：逐条校验归一化（类型/范围/长度），按 id/原文/近重复去重合并，
// 超上限按价值截断（必须记/重要度/置信度/鲜活优先），不按新旧一刀切。
// 返回新增条数；statsOut 可选，带回 {added, merged, skipped, ok}。
function pmemMergeInto(conv, memories, statsOut) {
  var stats = { added: 0, merged: 0, skipped: 0, ok: true };
  if (!Array.isArray(memories)) { stats.ok = false; if (statsOut) Object.assign(statsOut, stats); return 0; }
  var cur = pmemLoad(conv), ids = {}, now = Date.now();
  cur.forEach(function (e) { ids[e.id] = 1; });
  memories.slice(0, 10000).forEach(function (raw) {
    var ev = pmemNormalize(raw, now);
    if (!ev) { stats.skipped++; return; }
    if (!raw.source) ev.source = 'import';
    if (ids[ev.id]) {
      // 同 id 视为同一条：内容没更新就跳过（同一文件重复导入不灌次数/置信度），
      // 更新版才合并，且次数取大不叠加。
      var same = cur.find(function (e) { return e.id === ev.id; });
      if (same) {
        if (same.text === ev.text && (ev.updatedAt || 0) <= (same.updatedAt || 0)
            && (ev.occurrenceCount || 1) <= (same.occurrenceCount || 1)) { stats.skipped++; return; }
        _pmemMergeIntoEvent(same, ev, { now: now, countMode: 'max',
          preferText: (ev.updatedAt || 0) > (same.updatedAt || 0) ? 'incoming' : 'longer' });
        stats.merged++; return;
      }
    }
    var exact = cur.find(function (e) { return e.text === ev.text; });
    if (exact) {
      if ((ev.occurrenceCount || 1) <= (exact.occurrenceCount || 1)
          && (ev.updatedAt || 0) <= (exact.updatedAt || 0)) { stats.skipped++; return; }
      _pmemMergeIntoEvent(exact, ev, { now: now, countMode: 'max' });
      stats.merged++; return;
    }
    var before = cur.length;
    var r = _pmemAddToList(cur, Object.assign({}, ev, { evidence: ev.evidence }), now);
    if (!r) { stats.skipped++; return; }
    ids[r.item.id] = 1;
    if (cur.length > before) stats.added++; else stats.merged++;
  });
  if (memories.length > 10000) stats.skipped += memories.length - 10000;
  cur = _pmemTrimByValue(cur, PMEM_CAP, now);
  if ((stats.added || stats.merged) && !pmemSave(conv, cur)) stats.ok = false;
  if (statsOut) Object.assign(statsOut, stats);
  return stats.ok ? stats.added : 0;
}
function _pmemSafeIdPart(v) {
  return _pmemStr(v, 80).replace(/::/g, '_').trim() || 'default';
}
// 导入的房间 id 若以 extract_/migrated_ 开头，会撞上旧游标/迁移标记键
// （pent_mem3_extract_<conv> 等），加前缀避开，记忆不丢也不串键。
function _pmemSafeRoomPart(v) {
  var s = _pmemSafeIdPart(v);
  return /^(extract_|migrated_)/.test(s) ? 'r_' + s : s;
}
function pmemImportData(data, targetConv) {
  targetConv = targetConv || _pmemConvSel || pmemCurrentConv();
  if (!data || typeof data !== 'object') return -1;
  if (Array.isArray(data)) return pmemMergeInto(targetConv, data);   // 裸数组旧导出
  if (data.type === 'pent-memory-all' && Array.isArray(data.topics)) {
    var total = 0;
    data.topics.slice(0, 200).forEach(function (t) {
      if (!t || !Array.isArray(t.memories)) return;
      var conv = (t.room && t.topic)
        ? pmemConv(_pmemSafeRoomPart(t.room.id), _pmemSafeIdPart(t.topic.id))
        : (typeof t.conv === 'string' && t.conv.indexOf('::') > 0
            ? pmemConv(_pmemSafeRoomPart(t.conv.split('::')[0]),
                       _pmemSafeIdPart(t.conv.split('::').slice(1).join('_')))
            : null);
      if (conv) total += pmemMergeInto(conv, t.memories);
    });
    return total;
  }
  var mems = data.memories || data.memoryStore;
  if (!Array.isArray(mems)) return -1;
  // Legacy memoryStore entries are {key,value}; pmemNormalize handles them.
  return pmemMergeInto(targetConv, mems);
}
function pmemImportTopic() {
  var inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'application/json,.json';
  inp.onchange = function () {
    var f = inp.files && inp.files[0]; if (!f) return;
    if (f.size > 5 * 1024 * 1024) {
      if (typeof pnotify === 'function') pnotify({ title: '❌ 文件太大', text: '记忆文件不应超过 5MB', icon: '⚠️' });
      return;
    }
    var r = new FileReader();
    r.onload = function (e) {
      try {
        var data = JSON.parse(e.target.result);
        var target = _pmemConvSel || pmemCurrentConv();
        var meta = pmemTopicMeta(target);
        var isAll = data && data.type === 'pent-memory-all';
        if (!confirm(isAll ? '导入全部房间/话题的记忆（按原层级合并，不覆盖）？'
                           : '导入到「' + meta.roomName + ' → ' + meta.topicName + '」（合并去重，不覆盖）？')) return;
        var n = pmemImportData(data, target);
        if (n < 0) { if (typeof pnotify === 'function') pnotify({ title: '❌ 不是记忆文件', icon: '⚠️' }); return; }
        prMemoryManager();
        if (typeof pnotify === 'function') pnotify({ title: '📥 记忆已导入', text: '新增 ' + n + ' 条', icon: '✅' });
      } catch (ex) {
        if (typeof pnotify === 'function') pnotify({ title: '❌ 导入失败', text: ex.message, icon: '⚠️' });
      }
    };
    r.readAsText(f);
  };
  inp.click();
}
// Note an interaction event into a topic's long-term memory
// (forum / moments / sms / games), so it is not forgotten.
// opts 可选：{source, category, tier, confidence, tags, emotion...}
function pmemNote(conv, text, importance, opts) {
  try {
    opts = opts || {};
    return pmemAdd(conv || pmemCurrentConv(), Object.assign({}, opts, {
      text: text, importance: importance || opts.importance || 5,
      tier: opts.tier || 'optional', category: opts.category || 'daily',
      source: opts.source || 'interaction'
    }));
  } catch (e) { return null; }
}

// ── 两边打通：聊天内记忆(memoryStore 核心档案) ⇄ 记忆宫殿(唯一长期库) ──
// 宫殿是 source of truth；核心档案是它的镜像视图（名字/爱好等快查事实）。
// 同步用确定性 id flat_<key哈希>，重复同步只更新不新增；删除双向同步；
// 自动清理只清镜像，宫殿长期保留，不会因镜像清理丢记忆，也不会复活。
function pmemFlatId(key) { return 'flat_' + _pmemHash('flat|' + String(key || '')); }
var _PMEM_FLAT_CORE = ['名字','身份信息','爱好','喜欢吃的','重要日期','健康相关','生活状态','性格特点'];
function pmemSyncFlat(conv, flatList) {
  try {
    if (!Array.isArray(flatList) || !flatList.length) return 0;
    conv = conv || pmemCurrentConv();
    var list = pmemLoad(conv), now = Date.now(), n = 0;
    flatList.slice(-500).forEach(function (m) {
      if (!m || !m.key || m.value == null || !String(m.value).trim()) return;
      var core = _PMEM_FLAT_CORE.indexOf(m.key) >= 0;
      var r = _pmemAddToList(list, {
        id: pmemFlatId(m.key), text: m.key + '：' + String(m.value).slice(0, 280),
        tier: 'must', category: core ? 'identity' : 'preference',
        importance: core ? 9 : 7, source: 'flat', confidence: 0.9,
        tags: [String(m.key).slice(0, 24)], time: m.time || now
      }, now);
      if (r) n++;
    });
    if (n) pmemSave(conv, _pmemTrimByValue(list, PMEM_CAP, now));
    return n;
  } catch (e) { return 0; }
}
function pmemRemoveFlat(conv, key) {
  try {
    conv = conv || pmemCurrentConv();
    var id = pmemFlatId(key);
    pmemSave(conv, pmemLoad(conv).filter(function (e) { return e.id !== id; }));
  } catch (e) {}
}

function prMemoryManager(){try{var on=(typeof pvuePilotCfg==='function')?pvuePilotCfg().memory:true;if(on&&window.PVuePages&&window.PVuePages.mount('memory'))return;}catch(e){}prMemoryLegacy();}
