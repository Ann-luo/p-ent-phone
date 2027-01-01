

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
  // v4.6 新字段合并（导入恢复不丢）：钉选取或；状态/触发/归档/分层/why/消化跟较新的一份；
  // 双链与矛盾标记取并集（去掉自指，封顶与归一化一致）。
  keeper.pinned = !!(keeper.pinned || other.pinned);
  var _newer = (other.updatedAt || 0) >= (keeper.updatedAt || 0) ? other : keeper;
  keeper.status = _newer.status || keeper.status || other.status || '';
  keeper.triggerAt = _newer.triggerAt || keeper.triggerAt || other.triggerAt || 0;
  keeper.archived = !!_newer.archived;
  keeper.kind = _newer.kind || keeper.kind || 'episode';
  keeper.why = _newer.why || keeper.why || other.why || '';
  keeper.digested = !!(keeper.digested && other.digested) || !!_newer.digested;
  function _unionIds(a, b, cap) {
    var out = [], seen = {};
    (a || []).concat(b || []).forEach(function (x) {
      x = _pmemStr(x, 64);
      if (x && x !== keeper.id && !seen[x] && out.length < cap) { seen[x] = 1; out.push(x); }
    });
    return out;
  }
  keeper.links = _unionIds(keeper.links, other.links, 8);
  keeper.conflictWith = _unionIds(keeper.conflictWith, other.conflictWith, 4);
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
  keeper.pinned = !!(keeper.pinned || other.pinned);
  if (other.status === 'done' && keeper.status !== 'done') keeper.status = 'done';
  else if (!keeper.status) keeper.status = other.status || '';
  keeper.triggerAt = keeper.triggerAt || other.triggerAt || 0;
  if (!keeper.why) keeper.why = other.why || '';
  keeper.kind = keeper.kind || other.kind;
  keeper.links = Array.from(new Set((keeper.links || []).concat(other.links || []))).filter(function (x) { return x !== keeper.id; }).slice(0, 8);
  keeper.conflictWith = Array.from(new Set((keeper.conflictWith || []).concat(other.conflictWith || []))).filter(function (x) { return x !== keeper.id; }).slice(0, 4);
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
  else if (optOn && best && bestSim > 0.85 && !(_pmemNums(best.text) && _pmemNums(incoming.text) && _pmemNums(best.text) !== _pmemNums(incoming.text))) target = best; // 数字冲突不合并，留给矛盾标记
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
  _pmemAutoLink(list, incoming);
  _pmemDetectConflict(list, incoming);
  return { item: incoming, added: true, merged: false };
}
// 双链：新记忆入库自动挂最相关的旧记忆（双向），像 Obsidian 反向链接。
function _pmemAutoLink(list, ev) {
  if (!pmemGraphCfg().links) return 0;
  var evSet = _pmemTokenSet(ev.text + ' ' + (ev.tags || []).join(' '));
  var scored = list.filter(function (e) { return e.id !== ev.id && !e.archived; }).map(function (e) {
    var sim = _pmemSimSets(_pmemTokenSet(e.text + ' ' + (e.tags || []).join(' ')), evSet);
    var sharedTags = (e.tags || []).filter(function (t) { return (ev.tags || []).indexOf(t) >= 0; }).length;
    return { e: e, s: sim + sharedTags * 0.08 };
  }).filter(function (x) { return x.s >= 0.10; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 3);
  scored.forEach(function (x) {
    if (ev.links.indexOf(x.e.id) < 0 && ev.links.length < 8) ev.links.push(x.e.id);
    x.e.links = x.e.links || [];
    if (x.e.links.indexOf(ev.id) < 0 && x.e.links.length < 8) x.e.links.push(ev.id);
  });
  return scored.length;
}
function pmemBacklinks(list, id) {
  return list.filter(function (e) { return e.id !== id && ((e.links || []).indexOf(id) >= 0); });
}
// 矛盾检测：同类别、共享主体词，但数字/日期不同或否定翻转 -> 只标记不改数据。
function _pmemNums(t) { return (String(t).match(/\d+(?:\.\d+)?/g) || []).join(','); }
function _pmemDetectConflict(list, ev) {
  var evSet = _pmemTokenSet(ev.text);
  var neg = /(不|没|别|讨厌|拒绝|不再)/.test(ev.text);
  list.forEach(function (e) {
    if (e.id === ev.id || e.archived || e.category !== ev.category) return;
    var sim = _pmemSimSets(_pmemTokenSet(e.text), evSet);
    if (sim < 0.12) return; // 高相似但数字冲突也要标记（合并已在入库时拦下）
    var numDiff = _pmemNums(e.text) && _pmemNums(ev.text) && _pmemNums(e.text) !== _pmemNums(ev.text);
    var negFlip = neg !== /(不|没|别|讨厌|拒绝|不再)/.test(e.text) && sim > 0.3;
    if (!numDiff && !negFlip) return;
    if (ev.conflictWith.indexOf(e.id) < 0) ev.conflictWith.push(e.id);
    e.conflictWith = e.conflictWith || [];
    if (e.conflictWith.indexOf(ev.id) < 0) e.conflictWith.push(ev.id);
  });
  return ev.conflictWith.length;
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
    return '<input id="' + id + '" type="' + (type || 'text') + '" value="' + esc(val) + '" placeholder="' + esc(PI18n.s(ph)) +
      '" autocapitalize="off" autocorrect="off" style="width:100%;padding:10px 12px;border-radius:11px;border:1px solid var(--line,#ccc);background:var(--cream-card,#fff);color:var(--ink,#333);font-size:13.5px;box-sizing:border-box;margin-bottom:7px">';
  };
  var h = (typeof PUI !== 'undefined' && PUI.sectionTitle) ? PUI.sectionTitle(PI18n.t("b4fef045d928ad"))
    : "<div style=\"font-weight:700;margin:12px 0 8px\"><!--pi:b4fef045d928ad-->🧭 记忆向量检索（可选）<!--/pi--></div>";
  h += '<label style="display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid var(--line,#ddd);border-radius:12px;margin-bottom:8px;cursor:pointer">' +
    '<input type="checkbox" ' + (c.on ? 'checked' : '') + ' onchange="pmemVecToggle(this.checked)" style="width:20px;height:20px;margin-top:2px">' +
    "<span><b><!--pi:532b1933f4c6db-->语义找记忆<!--/pi--></b><br><span style=\"font-size:12.5px;opacity:.78\"><!--pi:29a5e547c8b0ee-->默认关。关着/没填 API 时用本地打分（关键词+重要度+情感+衰减，免费）。<!--/pi-->" +
    PI18n.t("21c4bb271f9032") +
    "<!--pi:706cefb7b22404-->新记忆分批建向量；Token 硬预算同样管得住。记忆原文只发给你自己填的接口，向量只存本机。<!--/pi--></span></span></label>";
  h += inp('pmemVecBase', c.base, 'Embedding API Base URL（https），如 https://api.openai.com/v1');
  h += inp('pmemVecKey', c.key, 'Embedding API Key', 'password');
  h += inp('pmemVecModel', c.model, 'Embedding 模型，如 text-embedding-3-small');
  h += "<div style=\"display:flex;gap:8px;margin-bottom:6px\"><button class=\"pent-btn\" style=\"flex:1\" onclick=\"pmemVecSaveUI()\"><!--pi:0d9e32d17c1014-->💾 保存向量设置<!--/pi--></button>" +
    "<button class=\"pent-btn\" style=\"flex:1\" onclick=\"pmemVecTestUI()\"><!--pi:01f7d120c49898-->🧪 测试接口<!--/pi--></button>" +
    "<button class=\"pent-btn\" style=\"flex:1\" onclick=\"pmemVecClearUI()\"><!--pi:acfd6641649102-->🧹 清向量缓存<!--/pi--></button></div>";
  return h;
}
function pmemVecToggle(on) {
  pmemVecSaveCfg({ on: !!on });
  if (typeof showToast === 'function') showToast(on
    ? (pmemVecReady() ? PI18n.t("90784f7812b045") : PI18n.t("ded90bf18a9b21"))
    : PI18n.t("dc254482079029"));
}
function pmemVecSaveUI() {
  function v(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }
  pmemVecSaveCfg({ base: v('pmemVecBase'), key: v('pmemVecKey'), model: v('pmemVecModel') || 'text-embedding-3-small' });
  if (typeof showToast === 'function') showToast(pmemVecReady() || !pmemVecCfg().on
    ? PI18n.t("9c75d832f8fa7b") : PI18n.t("1989593b003bd0"));
}
async function pmemVecTestUI() {
  pmemVecSaveUI();
  if (!pmemVecCfg().on) pmemVecSaveCfg({ on: true });
  if (typeof showToast === 'function') showToast(PI18n.t("f0c8e85a313fd2"));
  var vecs = await _pmemVecEmbed(['你好，这是一条测试']);
  if (typeof showToast === 'function') showToast(vecs
    ? PI18n.t("86e5211f2cfd2e") + vecs[0].length + PI18n.t("4809f25646d499")
    : PI18n.t("c3669a20f88547"));
}
function pmemVecClearUI() {
  var n = 0;
  try {
    var keys = PStore.ls.keys('pent_memvec_').filter(function (k) { return k !== PMEM_VEC_KEY; });
    keys.forEach(function (k) { PStore.ls.remove(k); n++; });
  } catch (e) {}
  _pmemVecSimCache = {};
  if (typeof showToast === 'function') showToast(PI18n.t("cfa04fe918cc81") + n + PI18n.t("a012f3f4f08ccc"));
}

// ── 召回：加权打分，统计只在真正发送时计 ───────────────────────────
// 权重：相关性 .45 / 重要度 .18 / 鲜活度 .15 / 情感强度 .08 /
//       召回强化 .07（对数封顶）/ 置信度 .04 / 必须记 .03
// 心境共鸣：从当前话里粗判情绪坐标，与记忆的效价/唤醒度越近越容易浮现。
function pmemQueryMood(query) {
  var t = String(query || '');
  var pos = (t.match(/开心|高兴|喜欢|爱|想你|幸福|棒|好耶|哈哈|期待/g) || []).length;
  var neg = (t.match(/难过|伤心|哭|累|烦|生气|讨厌|害怕|焦虑|委屈|想哭/g) || []).length;
  if (!pos && !neg) return null;
  return { valence: Math.max(-1, Math.min(1, (pos - neg) / Math.max(1, pos + neg))),
           intensity: Math.min(1, 0.4 + 0.2 * (pos + neg)) };
}
function pmemScoreParts(ev, qTokens, now, mood) {
  now = now || Date.now();
  var relevance = 0;
  if (qTokens && qTokens.length) {
    var et = _pmemEvTokens(ev);
    relevance = qTokens.filter(function (x) { return et[x]; }).length / qTokens.length;
  }
  var parts = {
    relevance: relevance,
    importance: (ev.importance || 5) / 10,
    freshness: pmemDecayFactor(ev, now),
    emotion: ev.emotionIntensity || 0,
    recall: Math.min(1, Math.log(1 + (ev.recallCount || 0)) / Math.log(21)),
    confidence: ev.confidence == null ? 0.7 : ev.confidence,
    tier: ev.tier === 'must' ? 1 : 0,
    mood: 0
  };
  if (mood && pmemGraphCfg().mood) {
    var dv = (ev.emotionValence || 0) - mood.valence;
    var di = (ev.emotionIntensity || 0) - mood.intensity;
    parts.mood = Math.max(0, 1 - Math.sqrt(dv * dv + di * di) / 1.6);
  }
  parts.total = parts.relevance * 0.42 + parts.importance * 0.17 + parts.freshness * 0.14
    + parts.emotion * 0.07 + parts.recall * 0.07 + parts.confidence * 0.04 + parts.tier * 0.03
    + parts.mood * 0.06 + (ev.pinned ? 0.05 : 0) + (ev.status === 'open' ? 0.02 : 0);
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