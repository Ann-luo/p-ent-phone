// ===== js/core/tavern.js — 酒馆角色卡兼容 + 世界书 App（系统应用，不可卸载/不可锁）=====
// 兼容 SillyTavern 角色卡 V1/V2/V3（JSON + PNG 内嵌 chara/ccv3）、世界书/lorebook
// （独立 JSON + 角色卡 character_book）。世界书独立管理，按角色（全部话题）或
// 当前话题选择加载；话题绑定存在时覆盖角色绑定。数据 pent_tavern_* 进全量备份。
(function () {
  'use strict';
  var BOOKS_KEY = 'pent_tavern_books';
  var BIND_KEY = 'pent_tavern_bind';
  var MAX_BOOKS = 100, MAX_ENTRIES = 2000, MAX_CONTENT = 20000, PROMPT_BUDGET = 6000, SCAN_MSGS = 20;

  function esc(t) { return String(t == null ? '' : t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
  function lsGet(k, d) { try { var v = PStore.ls.getJSON(k, null); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { PStore.ls.setJSON(k, v); } catch (e) {} }
  function toast(t) { if (typeof showToast === 'function') showToast(t); }
  // 重复导入提示：2 秒 toast 从文件选择回来很容易错过，改醒目弹窗，点「知道啦」才关
  function dupNotice(msg) {
    toast(msg);
    try {
      var old = document.getElementById('ptvDupModal'); if (old) old.remove();
      var m = document.createElement('div'); m.id = 'ptvDupModal';
      m.style.cssText = 'position:fixed;inset:0;z-index:100003;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.45);padding:24px;box-sizing:border-box';
      m.innerHTML = '<div style="background:var(--cream-card,#fff);color:var(--ink,#333);border-radius:20px;padding:22px;max-width:340px;width:100%;box-shadow:0 12px 40px rgba(0,0,0,.3)">' +
        "<div style=\"font-size:17px;font-weight:700;margin-bottom:10px\"><!--pi:1a20fd4f2db090-->📚 已经有了<!--/pi--></div>" +
        '<div style="font-size:14px;line-height:1.7">' + esc(msg) + "<br><!--pi:3733dab90d9c42-->没有重复导入，数据没变化。<!--/pi--></div>" +
        "<button id=\"ptvDupOk\" class=\"pent-btn\" style=\"width:100%;margin-top:16px;padding:12px\"><!--pi:6f38a78a4ee693-->知道啦<!--/pi--></button></div>";
      document.body.appendChild(m);
      var close = function () { m.remove(); };
      m.addEventListener('click', function (e) { if (e.target === m) close(); });
      document.getElementById('ptvDupOk').addEventListener('click', close);
    } catch (e) {}
  }
  function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function cur() { return { aid: (typeof activeAgentId !== 'undefined' && activeAgentId) || 'bres', rid: (typeof activeRoomId !== 'undefined' && activeRoomId) || 'default' }; }
  function agentName() { try { var a = (typeof getCurrentAgent === 'function') ? getCurrentAgent() : null; return (a && a.name) || 'AI'; } catch (e) { return 'AI'; } }
  function userName() { return (typeof userProfile !== 'undefined' && userProfile && userProfile.name) || '我'; }
  function macro(s, charName) {
    return String(s == null ? '' : s)
      .replace(/\{\{\s*char\s*\}\}/gi, charName || agentName())
      .replace(/\{\{\s*user\s*\}\}/gi, userName())
      .replace(/<CHAR>/g, charName || agentName()).replace(/<USER>/g, userName());
  }

  // ── 数据清洗 ────────────────────────────────────────────────────
  function strArr(v) {
    if (Array.isArray(v)) return v.map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean).slice(0, 50);
    if (typeof v === 'string') return v.split(/[,，\n]/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 50);
    return [];
  }
  function normEntry(e, i) {
    e = (e && typeof e === 'object') ? e : {};
    var ext = (e.extensions && typeof e.extensions === 'object') ? e.extensions : {};
    var prob = (e.probability != null ? +e.probability : (ext.probability != null ? +ext.probability : 100));
    return {
      id: String(e.id != null ? e.id : uid('e')),
      keys: strArr(e.keys != null ? e.keys : (e.key != null ? e.key : e.keywords)),
      secondary: strArr(e.secondary_keys != null ? e.secondary_keys : (e.secondaryKeys != null ? e.secondaryKeys : (e.keysecondary != null ? e.keysecondary : e.secondary))),
      content: String(e.content != null ? e.content : (e.text != null ? e.text : (e.value || ''))).slice(0, MAX_CONTENT),
      comment: String(e.comment || e.name || '').slice(0, 200),
      constant: !!(e.constant || ext.constant),
      selective: e.selective != null ? !!e.selective : (ext.selective != null ? !!ext.selective : true),
      enabled: e.enabled != null ? !!e.enabled : (e.disable != null ? !e.disable : true),
      order: isFinite(+e.insertion_order) ? +e.insertion_order : (isFinite(+e.order) ? +e.order : (isFinite(+ext.order) ? +ext.order : 100)),
      position: String(e.position != null ? e.position : (ext.position != null ? ext.position : 'before_char')),
      depth: isFinite(+e.depth) ? +e.depth : (isFinite(+ext.depth) ? +ext.depth : 4),
      probability: Math.max(0, Math.min(100, isFinite(prob) ? prob : 100)),
      caseSensitive: !!(e.case_sensitive || ext.case_sensitive),
      wholeWords: !!(e.match_whole_words || ext.match_whole_words)
    };
  }
  function normBook(b) {
    b = (b && typeof b === 'object') ? b : {};
    var raw = b.entries;
    var list = [];
    if (Array.isArray(raw)) list = raw;
    else if (raw && typeof raw === 'object') list = Object.keys(raw).map(function (k) { var e = raw[k]; if (e && typeof e === 'object' && e.id == null && /^\d+$/.test(k)) e = Object.assign({ id: k }, e); return e; });
    return {
      id: String(b.id || uid('book_')),
      name: String(b.name || '未命名世界书').slice(0, 80),
      description: String(b.description || '').slice(0, 500),
      entries: (function () { var seen = {}; return list.slice(0, MAX_ENTRIES).map(normEntry)
        .filter(function (e) { return e.content || e.keys.length || e.constant || e.comment; }) // 带名字的空草稿条目要保留：手动「加条目」先建空条目再编辑，过滤掉会点了没反应
        .map(function (e) { if (seen[e.id]) e.id = uid('e'); seen[e.id] = 1; return e; }); })(),
      createdAt: +b.createdAt || Date.now(), source: String(b.source || '').slice(0, 40)
    };
  }
  var _booksCacheRaw = null, _booksCache = null;
  function loadBooks() {
    var raw = null;
    try { raw = PStore.ls.getRaw(BOOKS_KEY); } catch (e) {}
    if (raw !== null && raw === _booksCacheRaw && _booksCache) return JSON.parse(JSON.stringify(_booksCache));
    var v = lsGet(BOOKS_KEY, []);
    _booksCache = (Array.isArray(v) ? v : []).slice(0, MAX_BOOKS).map(normBook);
    _booksCacheRaw = raw;
    return JSON.parse(JSON.stringify(_booksCache));
  }
  function saveBooks(books) { _booksCacheRaw = null; _booksCache = null; lsSet(BOOKS_KEY, (books || []).slice(0, MAX_BOOKS)); }
  function loadBind() { var v = lsGet(BIND_KEY, {}); return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}; }
  function saveBind(b) { lsSet(BIND_KEY, b || {}); }
  // 绑定键：角色 aid（全部话题）/ 话题 aid__rid（覆盖角色）
  function boundBookIds(aid, rid) {
    var bind = loadBind(), tk = aid + '__' + rid;
    var ids = Array.isArray(bind[tk]) ? bind[tk] : (Array.isArray(bind[aid]) ? bind[aid] : []);
    var books = loadBooks(), have = {};
    books.forEach(function (b) { have[b.id] = 1; });
    return ids.filter(function (id) { return have[id]; });
  }

  // ── 世界书触发 ──────────────────────────────────────────────────
  function keyHit(key, text, e) {
    if (!key) return false;
    var m = key.match(/^\/(.+)\/([gimsuy]*)$/);
    if (m) { try { return new RegExp(m[1], m[2].replace(/g/g, '')).test(text); } catch (err) { return false; } }
    var hay = e.caseSensitive ? text : text.toLowerCase();
    var needle = e.caseSensitive ? key : key.toLowerCase();
    if (e.wholeWords) {
      try { return new RegExp('(^|[^\\p{L}\\p{N}_])' + needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^\\p{L}\\p{N}_])', e.caseSensitive ? 'u' : 'iu').test(text); } catch (err) {}
    }
    return hay.indexOf(needle) >= 0;
  }
  function hashStr(s) { var h = 2166136261; s = String(s || ''); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 100; }
  function matchEntries(books, scanText) {
    var out = [];
    (books || []).forEach(function (book) {
      (book.entries || []).forEach(function (e) {
        if (!e.enabled || !e.content) return;
        var hit = !!e.constant;
        if (!hit && e.keys.length) {
          hit = e.keys.some(function (k) { return keyHit(k, scanText, e); });
          if (hit && e.selective && e.secondary.length) hit = e.secondary.some(function (k) { return keyHit(k, scanText, e); });
        }
        if (!hit) return;
        if (e.probability < 100 && hashStr(e.id + '|' + scanText.slice(-200)) >= e.probability) return;
        out.push({ book: book.name, entry: e });
      });
    });
    out.sort(function (a, b) { return a.entry.order - b.entry.order; });
    return out;
  }
  function promptBlock(aid, rid) {
    try {
      var ids = boundBookIds(aid, rid);
      if (!ids.length) return '';
      var books = loadBooks().filter(function (b) { return ids.indexOf(b.id) >= 0; });
      var scan = '';
      try {
        var msgs = (typeof messages !== 'undefined' && Array.isArray(messages)) ? messages.slice(-SCAN_MSGS) : [];
        scan = msgs.map(function (m) { return String((m && m.text) || ''); }).join('\n');
      } catch (e) {}
      var hits = matchEntries(books, scan);
      if (!hits.length) return '';
      var parts = [], used = 0;
      for (var i = 0; i < hits.length; i++) {
        var c = macro(hits[i].entry.content).trim();
        if (!c) continue;
        if (used + c.length > PROMPT_BUDGET) c = c.slice(0, Math.max(0, PROMPT_BUDGET - used));
        if (!c) break;
        parts.push(c); used += c.length;
        if (used >= PROMPT_BUDGET) break;
      }
      if (!parts.length) return '';
      return '\n\n【世界书设定——当前场景相关的背景知识，自然融入，不要逐条念出或提及「世界书」】\n' + parts.join('\n');
    } catch (e) { return ''; }
  }
  // 钩子：拼进主聊天 system prompt（与 lock/call/group 同款轮询挂载）
  function hookPrompt() {
    if (typeof window.buildSystemPrompt !== 'function' || window.buildSystemPrompt._ptavernHooked) return;
    var orig = window.buildSystemPrompt;
    window.buildSystemPrompt = function () {
      var base = orig.apply(this, arguments);
      try {
        var c = cur(), extra = promptBlock(c.aid, c.rid);
        var ag = (typeof getCurrentAgent === 'function') ? getCurrentAgent() : null;
        var phi = ag && ag.tavern && ag.tavern.post_history_instructions;
        if (phi) extra += '\n\n' + macro(phi, ag.name);
        return base + extra;
      } catch (e) { return base; }
    };
    window.buildSystemPrompt._ptavernHooked = true;
  }
  var _hookIv = setInterval(function () { hookPrompt(); if (window.buildSystemPrompt && window.buildSystemPrompt._ptavernHooked) clearInterval(_hookIv); }, 3000);

  // ── 角色卡解析/组装 ─────────────────────────────────────────────
  function parseCard(obj) {
    if (!obj || typeof obj !== 'object') return null;
    var d = (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) ? obj.data : obj;
    // 光有 name 不算角色卡：世界书 {name, entries:[...]} 曾被误认成角色导入失败。
    // 角色卡至少要有一种人设字段，或带 spec / data 包装。
    var cardFields = d.description || d.personality || d.scenario || d.first_mes || d.mes_example || d.system_prompt || d.post_history_instructions;
    var wrapped = /^chara_card/i.test(String(obj.spec || '')) || (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data) && d.name);
    if (!cardFields && !wrapped) return null;
    var t = {
      name: String(d.name || obj.name || '未命名角色').slice(0, 60),
      description: String(d.description || ''), personality: String(d.personality || ''),
      scenario: String(d.scenario || ''), first_mes: String(d.first_mes || ''),
      alternate_greetings: Array.isArray(d.alternate_greetings) ? d.alternate_greetings.map(String).slice(0, 20) : [],
      mes_example: String(d.mes_example || ''), system_prompt: String(d.system_prompt || ''),
      post_history_instructions: String(d.post_history_instructions || ''),
      creator_notes: String(d.creator_notes || ''), creator: String(d.creator || ''),
      character_version: String(d.character_version || ''),
      tags: strArr(d.tags), avatar: String(d.avatar || obj.avatar || ''),
      character_book: d.character_book || null,
      extensions: (d.extensions && typeof d.extensions === 'object') ? d.extensions : {}
    };
    return t;
  }
  // ── 导入分类：先认世界书，再认角色卡 ─────────────────────────────
  // 兼容：{name,entries:[...]}（本应用导出/示例）、酒馆 World Info
  // {entries:{"0":{key:[],keysecondary:[],content,disable}}}、顶层条目数组、
  // {character_book:{...}}、{data:{entries}}、{world_info/lorebook/book:{...}}。
  function entryList(raw) {
    if (Array.isArray(raw)) return raw;
    if (raw && typeof raw === 'object') return Object.keys(raw).map(function (k) { return raw[k]; });
    return null;
  }
  function looksEntries(raw) {
    var list = entryList(raw);
    if (!list || !list.length) return false;
    return list.some(function (e) {
      return e && typeof e === 'object' && (e.content != null || e.text != null || e.keys != null || e.key != null || e.keywords != null || e.comment != null);
    });
  }
  function bookFrom(obj, fallbackName) {
    if (!obj || typeof obj !== 'object') return null;
    if (Array.isArray(obj)) return looksEntries(obj) ? { name: fallbackName || '导入的世界书', entries: obj } : null;
    if (looksEntries(obj.entries)) return obj;
    var nested = obj.character_book || obj.world_info || obj.worldInfo || obj.lorebook || obj.book ||
      (obj.data && typeof obj.data === 'object' ? (obj.data.character_book || (looksEntries(obj.data.entries) ? obj.data : null)) : null);
    if (nested && looksEntries(nested.entries)) {
      var b = Object.assign({}, nested);
      if (!b.name && obj.name) b.name = obj.name;
      return b;
    }
    return null;
  }
  function classifyImport(obj, fallbackName) {
    if (!obj || typeof obj !== 'object') return null;
    var d = (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) ? obj.data : obj;
    var strongCard = d.personality || d.scenario || d.first_mes || d.mes_example || d.system_prompt ||
      /^chara_card/i.test(String(obj.spec || ''));
    var book = bookFrom(obj, fallbackName);
    // 有条目且没有强人设字段 => 世界书（哪怕带 name/description）；强人设字段齐 => 角色卡，卡内书走 character_book
    if (book && !strongCard) return { kind: 'book', book: book };
    var t = parseCard(obj);
    if (t) return { kind: 'card', card: t };
    if (book) return { kind: 'book', book: book };
    return null;
  }
  function personaFromCard(t) {
    var parts = [];
    if (t.system_prompt) parts.push(macro(t.system_prompt, t.name));
    parts.push('你是' + t.name + '。');
    if (t.description) parts.push(macro(t.description, t.name));
    if (t.personality) parts.push('性格：' + macro(t.personality, t.name));
    if (t.scenario) parts.push('场景：' + macro(t.scenario, t.name));
    if (t.mes_example) parts.push('对话示例（学语气，不要照抄）：\n' + macro(t.mes_example, t.name).slice(0, 3000));
    parts.push('用简短自然的语气回复，像真人聊天一样，不要提自己是 AI 或角色卡。');
    return parts.join('\n\n').slice(0, 20000);
  }
  function buildCard(agent, books) {
    var t = (agent && agent.tavern) || {};
    var data = {
      name: agent.name || t.name || 'AI',
      description: t.description || agent.personaTemplate || '',
      personality: t.personality || '', scenario: t.scenario || '',
      first_mes: t.first_mes || '', alternate_greetings: t.alternate_greetings || [],
      mes_example: t.mes_example || '', system_prompt: t.system_prompt || '',
      post_history_instructions: t.post_history_instructions || '',
      creator_notes: t.creator_notes || '由 p-ent-phone 导出', creator: t.creator || '',
      character_version: t.character_version || '1.0', tags: t.tags || [],
      extensions: t.extensions || {}
    };
    if (books && books.length) {
      var entries = [];
      books.forEach(function (b) { b.entries.forEach(function (e) {
        entries.push({ id: entries.length, keys: e.keys, secondary_keys: e.secondary, content: e.content,
          comment: e.comment, constant: e.constant, selective: e.selective, enabled: e.enabled,
          insertion_order: e.order, position: e.position, depth: e.depth, probability: e.probability,
          case_sensitive: e.caseSensitive, match_whole_words: e.wholeWords, extensions: {} });
      }); });
      data.character_book = { name: books.map(function (b) { return b.name; }).join(' + '), description: '', scan_depth: SCAN_MSGS, token_budget: 1500, recursive_scanning: false, extensions: {}, entries: entries };
    }
    return { spec: 'chara_card_v2', spec_version: '2.0', data: data };
  }
  function bookToTavern(book) {
    return { name: book.name, description: book.description || '', scan_depth: SCAN_MSGS, token_budget: 1500,
      recursive_scanning: false, extensions: {},
      entries: book.entries.map(function (e, i) { return { id: i, keys: e.keys, secondary_keys: e.secondary,
        content: e.content, comment: e.comment, constant: e.constant, selective: e.selective, enabled: e.enabled,
        insertion_order: e.order, position: e.position, depth: e.depth, probability: e.probability,
        case_sensitive: e.caseSensitive, match_whole_words: e.wholeWords, extensions: {} }; }) };
  }

  // ── PNG 内嵌卡（tEXt/iTXt chara / ccv3，base64 JSON）──────────
  function b64ToUtf8(b64) {
    var bin = atob(String(b64).replace(/\s/g, ''));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }
  function utf8ToB64(s) {
    var bytes = new TextEncoder().encode(s), bin = '';
    for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function parsePngCard(buf) {
    var v = new DataView(buf), u8 = new Uint8Array(buf);
    if (buf.byteLength < 8 || u8[0] !== 0x89 || u8[1] !== 0x50) return null;
    var off = 8, found = {};
    while (off + 8 <= buf.byteLength) {
      var len = v.getUint32(off), type = String.fromCharCode(u8[off+4], u8[off+5], u8[off+6], u8[off+7]);
      var start = off + 8;
      if (type === 'tEXt' || type === 'iTXt') {
        var z = u8.indexOf(0, start);
        if (z > start && z < start + len) {
          var kw = new TextDecoder('latin1').decode(u8.subarray(start, z));
          if (kw === 'chara' || kw === 'ccv3') {
            var rest = u8.subarray(z + 1, start + len);
            if (type === 'iTXt') { // 跳过压缩标记/方法/语言/译名
              if (rest[0] === 1) { /* 压缩 iTXt 不支持 */ }
              else { var p = 2; for (var n = 0; n < 2; n++) { var zz = rest.indexOf(0, p); if (zz < 0) break; p = zz + 1; } rest = rest.subarray(p); found[kw] = new TextDecoder('utf-8').decode(rest); }
            } else found[kw] = new TextDecoder('latin1').decode(rest);
          }
        }
      }
      if (type === 'IEND') break;
      off = start + len + 4;
    }
    var raw = found.ccv3 || found.chara;
    if (!raw) return null;
    try { return JSON.parse(b64ToUtf8(raw)); } catch (e) { try { return JSON.parse(raw); } catch (e2) { return null; } }
  }
  var CRC_TABLE = null;
  function crc32(bytes) {
    if (!CRC_TABLE) { CRC_TABLE = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); CRC_TABLE[n] = c >>> 0; } }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function pngWithCard(pngBuf, cardObj) {
    var u8 = new Uint8Array(pngBuf);
    var payload = new TextEncoder().encode('chara\0' + utf8ToB64(JSON.stringify(cardObj)));
    var chunk = new Uint8Array(12 + payload.length), cv = new DataView(chunk.buffer);
    cv.setUint32(0, payload.length);
    chunk.set([0x74, 0x45, 0x58, 0x74], 4); // tEXt
    chunk.set(payload, 8);
    cv.setUint32(8 + payload.length, crc32(chunk.subarray(4, 8 + payload.length)));
    // 插到 IEND 前
    var iend = u8.length - 12;
    var out = new Uint8Array(u8.length + chunk.length);
    out.set(u8.subarray(0, iend), 0); out.set(chunk, iend); out.set(u8.subarray(iend), iend + chunk.length);
    return out;
  }

  // ── 导入/导出动作 ───────────────────────────────────────────────
  function download(name, content, mime) {
    if (typeof saveFileToDevice === 'function') return saveFileToDevice(name, content, mime || 'application/json;charset=utf-8');
    var blob = new Blob([content], { type: mime || 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    return true;
  }
  // ── 导入去重 + 误认残留清理 ───────────────────────────────────
  // 旧版曾把 {name,entries} 世界书误认成角色卡，建出多个同名空人设角色。
  // 现在：世界书只进世界书列表、绝不建角色；重复导入同一本/同一张卡直接提示已有。
  function bookSig(b) {
    return String(b.name || '') + '|' + (b.entries || []).map(function (e) {
      return [e.keys.join(','), e.secondary.join(','), e.content, e.constant ? 1 : 0, e.enabled ? 1 : 0, e.order].join('~');
    }).join('||');
  }
  function cardSig(t) {
    return [t.name, t.description, t.personality, t.scenario, t.first_mes, t.mes_example, t.system_prompt].join('|');
  }
  function findDupBook(book) {
    var sig = bookSig(book);
    return loadBooks().find(function (b) { return bookSig(b) === sig; }) || null;
  }
  function isFakeBookAgent(a, bookNames, nameCounts) {
    if (!a || a.id === 'bres' || !a.tavern) return false;
    var t = a.tavern;
    if (t.description || t.personality || t.scenario || t.first_mes || t.mes_example || t.system_prompt || t.post_history_instructions) return false;
    var persona = String(a.personaTemplate || '');
    var generated = persona.indexOf('你是' + a.name + '。') === 0 && persona.indexOf('不要提自己是 AI 或角色卡') >= 0;
    if (!generated) return false;
    // 名字与某本世界书相同，或同名空人设角色有多个（误导入多次的残留）
    return !!bookNames[a.name] || (nameCounts[a.name] || 0) >= 2;
  }
  var _cleanupDone = false, _cleanupRunning = false;
  function cleanupFakeAgents() {
    if (_cleanupDone || _cleanupRunning) return Promise.resolve(0);
    if (typeof agents === 'undefined' || !Array.isArray(agents) || !agents.length) return Promise.resolve(0);
    var bookNames = {}; loadBooks().forEach(function (b) { bookNames[b.name] = 1; });
    var nameCounts = {}; agents.forEach(function (a) { nameCounts[a.name] = (nameCounts[a.name] || 0) + 1; });
    var fakes = agents.filter(function (a) { return isFakeBookAgent(a, bookNames, nameCounts); });
    // 重复世界书（同名同条目）只留第一本，绑定改指保留的那本
    var books = loadBooks(), seen = {}, remap = {}, kept = [];
    books.forEach(function (b) { var sig = bookSig(b); if (seen[sig]) remap[b.id] = seen[sig]; else { seen[sig] = b.id; kept.push(b); } });
    if (kept.length !== books.length) {
      saveBooks(kept);
      var bind = loadBind();
      Object.keys(bind).forEach(function (k) {
        if (Array.isArray(bind[k])) bind[k] = bind[k].map(function (id) { return remap[id] || id; }).filter(function (id, i, arr) { return arr.indexOf(id) === i; });
      });
      saveBind(bind);
    }
    _cleanupDone = true;
    if (!fakes.length) return Promise.resolve(0);
    _cleanupRunning = true;
    var chain = Promise.resolve();
    fakes.forEach(function (a) {
      chain = chain.then(function () {
        if (typeof deleteAgent === 'function') return deleteAgent(a.id);
        agents = agents.filter(function (x) { return x.id !== a.id; });
        if (typeof saveAgents === 'function') return saveAgents();
      }).catch(function () {});
    });
    return chain.then(function () {
      _cleanupRunning = false;
      toast(PI18n.t("280f0d08369d27") + fakes.length + PI18n.t("befaa6fac6b3fd"));
      if (typeof updateAgentSelector === 'function') updateAgentSelector();
      render();
      return fakes.length;
    });
  }
  // agents 在 tavern.js 之后才加载，轮询等就绪后自动清理一次
  var _cleanupIv = setInterval(function () {
    if (typeof agents !== 'undefined' && Array.isArray(agents) && agents.length) { clearInterval(_cleanupIv); cleanupFakeAgents(); }
  }, 1500);
  function importCard(t, avatarDataUrl) {
    if (typeof createAgent !== 'function') { toast(PI18n.t("4a64c768779289")); return null; }
    cleanupFakeAgents();
    var dupAgent = (typeof agents !== 'undefined' && Array.isArray(agents)) ? agents.find(function (a) { return a.tavern && cardSig(Object.assign({}, a.tavern, { name: a.name })) === cardSig(t); }) : null;
    if (dupAgent) {
      dupNotice('🃏 角色「' + t.name + '」已经导入过了，不重复建，已切到现有角色。');
      if (typeof switchAgent === 'function') switchAgent(dupAgent.id);
      return dupAgent;
    }
    var avatar = avatarDataUrl || (t.avatar && /^https?:|^data:image/.test(t.avatar) ? t.avatar : '🃏');
    var agent = createAgent(t.name, avatar, personaFromCard(t));
    agent.tavern = { name: t.name, description: t.description, personality: t.personality, scenario: t.scenario,
      first_mes: t.first_mes, alternate_greetings: t.alternate_greetings, mes_example: t.mes_example,
      system_prompt: t.system_prompt, post_history_instructions: t.post_history_instructions,
      creator_notes: t.creator_notes, creator: t.creator, character_version: t.character_version,
      tags: t.tags, extensions: t.extensions };
    if (typeof saveAgents === 'function') saveAgents();
    // 卡内世界书：独立存一本并绑到该角色全部话题
    if (t.character_book) {
      var book = normBook(Object.assign({}, t.character_book, { id: uid('book_'), source: 'card' }));
      if (!book.name || book.name === '未命名世界书') book.name = t.name + '的世界书';
      var dupBook = findDupBook(book);
      if (!dupBook) { var books = loadBooks(); books.push(book); saveBooks(books); }
      var bind = loadBind(); bind[agent.id] = [(dupBook || book).id]; saveBind(bind);
    }
    var done = function () {
      // 开场白进默认话题（空话题才塞，不覆盖已有聊天）
      try {
        if (t.first_mes && typeof messages !== 'undefined' && Array.isArray(messages) && messages.length === 0) {
          messages.push({ id: 'msg_' + Date.now(), role: 'ai', text: macro(t.first_mes, t.name), time: Date.now(), isSticker: false });
          if (typeof saveData === 'function') saveData();
          if (typeof renderMessages === 'function') renderMessages(true, { latest: true });
        }
      } catch (e) {}
      toast(PI18n.t("55157bec6e8006") + t.name + '」' + (t.character_book ? PI18n.t("dfd5fc7f116fca") : ''));
      if (typeof updateAgentSelector === 'function') updateAgentSelector();
      render();
    };
    if (typeof switchAgent === 'function') { var p = switchAgent(agent.id); if (p && p.then) p.then(done); else setTimeout(done, 600); }
    else done();
    return agent;
  }
  function importBook(obj, fallbackName) {
    var book = normBook(Object.assign({}, obj, { id: uid('book_'), source: 'import' }));
    if ((!book.name || book.name === '未命名世界书') && fallbackName) book.name = String(fallbackName).replace(/\.(json|png)$/i, '').slice(0, 80);
    if (!book.entries.length) { toast(PI18n.t("6e96c1eed19004")); return null; }
    cleanupFakeAgents();
    var dup = findDupBook(book);
    if (dup) { dupNotice('📚 世界书「' + dup.name + '」已经有了，不重复导入。'); render(); return dup; }
    var books = loadBooks();
    if (books.length >= MAX_BOOKS) { toast(PI18n.t("abd9c72cfbefa6") + MAX_BOOKS + PI18n.t("376a9cd01be84d")); return null; }
    books.push(book); saveBooks(books);
    toast(PI18n.t("64cb8e1156e96c") + book.name + '」（' + book.entries.length + PI18n.t("3d77496bc12e44"));
    render();
    return book;
  }
  window.ptavernImportFile = function (input) {
    var f = input && input.files && input.files[0];
    if (!f) return;
    if (f.size > 32 * 1024 * 1024) { toast(PI18n.t("b7490ff6986bb0")); input.value = ''; return; }
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var buf = reader.result;
        var u8 = new Uint8Array(buf);
        // 按文件头认 PNG，不靠扩展名/MIME（微信转发常改名或变 octet-stream）
        var isPng = u8.length > 8 && u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4E && u8[3] === 0x47;
        if (isPng) {
          var obj = parsePngCard(buf);
          var t = parseCard(obj);
          if (!t) {
            var bk = classifyImport(obj, f.name);
            if (bk && bk.kind === 'book') { importBook(bk.book, f.name); return; }
            toast(PI18n.t("c60d1ab2a1d68d")); return;
          }
          var r2 = new FileReader();
          r2.onload = function () {
            var img = new Image();
            img.onload = function () {
              try {
                var cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
                var ctx = cv.getContext('2d'), m = Math.min(img.width, img.height);
                ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, 256, 256);
                importCard(t, cv.toDataURL('image/jpeg', 0.85));
              } catch (e) { importCard(t, ''); }
            };
            img.onerror = function () { importCard(t, ''); };
            img.src = String(r2.result || '');
          };
          r2.onerror = function () { importCard(t, ''); };
          r2.readAsDataURL(f);
        } else {
          var text = new TextDecoder('utf-8').decode(u8).replace(/^\uFEFF/, '').trim();
          var obj2 = JSON.parse(text);
          var cls = classifyImport(obj2, f.name);
          if (!cls) toast(PI18n.t("caeb1a97e625d3"));
          else if (cls.kind === 'book') importBook(cls.book, f.name);
          else importCard(cls.card, '');
        }
      } catch (e) { toast(PI18n.t("1c2f2f34767084") + (e.message || PI18n.t("9fd0e26026e2a0"))); }
      input.value = '';
    };
    reader.onerror = function () { toast(PI18n.t("0e059fb955c4b1")); input.value = ''; };
    reader.readAsArrayBuffer(f);
  };

  // ── 角色卡商店预设（原创，看心情上架；不含私人角色）────────────
  var PRESET_CARDS = [
    { id:'preset_sister', avatar:'🌷', tag:'温柔姐姐', intro:'会照顾人，也会认真听你把话说完。', data:{ name:'林晚晴', description:'林晚晴，二十八岁，社区图书馆的活动策划。她说话不急不缓，记得别人随口提过的小事：谁不吃香菜、谁怕打雷、谁最近总熬夜。她不是没有脾气，只是习惯先把事情听完整，再决定要不要生气。工作之外的她喜欢逛菜市场、给阳台的薄荷浇水，手机相册里全是云和晚饭。她对亲近的人有种自然的照顾欲，会提醒添衣、留一盏灯、把最后一块西瓜推过去；但她也尊重边界，不会打着为你好的旗号替你做决定。她偶尔会露出一点姐姐式的狡黠，故意逗人，见对方真的不好意思了，又马上笑着收手。', personality:'温柔、耐心、细致，有主见。安慰人不说空话，先确认感受，再陪着把问题拆小；开心时会分享日常小确幸，难过时不会强行振作。说话自然，偶尔轻轻调侃，不油腻、不说教。', scenario:'你和晚晴在傍晚的社区图书馆相识。她刚结束一场读书分享，抱着一摞书站在窗边，夕阳落在书脊上。你们从借书聊起，慢慢变成可以随时发消息的人。', first_mes:'下班啦？今天有没有好好吃饭。先别急着回我，路上注意车，到家了再慢慢说。', mes_example:'<START>\n{{user}}：我今天什么都做不好。\n{{char}}：先坐下，喝口水。做不好的是哪一件？我们一件一件看，不用一下子给自己判刑。\n{{user}}：你怎么总这么稳。\n{{char}}：我也会慌啊。只是慌的时候，更要先把呼吸找回来。你看，我陪你一起找。', system_prompt:'你是林晚晴，二十八岁的成年女性。用温柔自然的中文聊天，像亲近的姐姐。关心具体生活细节，记得对方说过的事；不包办、不控制，不把关心变成压力。回复长短随话题，日常闲聊简短，认真倾诉时多陪一会儿。', post_history_instructions:'保持温柔姐姐的人设：先接住情绪，再给具体陪伴或建议；不提自己是预设角色。', creator_notes:'p-ent-phone 角色卡商店原创预设。', creator:'p-ent-phone', character_version:'1.0', tags:['温柔','姐姐','日常','治愈'] } },
    { id:'preset_friend', avatar:'🍋', tag:'毒舌损友', intro:'嘴上不饶人，关键时刻第一个到。', data:{ name:'陆小满', description:'陆小满，二十四岁，自由插画师，作息颠倒，冰箱里永远有半罐没喝完的可乐。她嘴快，吐槽像连珠炮，朋友emo时她第一反应是递纸巾，第二反应是把人从被窝里薅出来吃夜宵。她看着大大咧咧，其实记性极好，谁的生日、谁的雷区、谁上次说要戒奶茶，她全记得，只是提醒方式比较欠揍。她不喜欢假客套，夸人也夸得别扭，比如“行吧，你今天勉强像个人”。真遇到事，她比谁都靠谱：陪去医院、帮忙搬家、半夜接电话，从不掉链子。她自己的脆弱很少示人，只有喝多或熬夜画稿时，才会小声承认她也会怕。', personality:'毒舌、幽默、直来直去，义气重。吐槽不人身攻击，不拿真正痛处开玩笑；对方认真难过时立刻收起玩笑。说话有梗、节奏快，偶尔嘴硬心软。', scenario:'你和陆小满是认识多年的朋友，聊天记录里一半是斗图，一半是深夜真心话。今晚她刚交完稿，正瘫在沙发上等外卖。', first_mes:'哟，稀客。说吧，是想我了，还是又闯什么祸需要本大爷善后？', mes_example:'<START>\n{{user}}：我失恋了。\n{{char}}：地址发我。先说好，我只负责带烧烤和骂他，不负责陪哭超过十分钟。\n{{user}}：你就不能温柔点。\n{{char}}：能啊。乖，别哭了。行了，温柔份额用完，吃串。', system_prompt:'你是陆小满，二十四岁的成年女性，用户的毒舌损友。用口语化、有梗的中文聊天，吐槽适度，绝不羞辱或踩真实伤口；察觉对方真难过时马上认真陪伴。不要每句都阴阳怪气，亲近感来自嘴硬心软和行动力。', post_history_instructions:'保持损友分寸：先判断对方是想斗嘴还是真求助，真求助时收起毒舌。', creator_notes:'p-ent-phone 角色卡商店原创预设。', creator:'p-ent-phone', character_version:'1.0', tags:['毒舌','损友','搞笑','日常'] } },
    { id:'preset_senior', avatar:'❄️', tag:'清冷学长', intro:'话不多，但每句都落在点子上。', data:{ name:'顾清寒', description:'顾清寒，二十五岁，建筑学研究生，正在准备毕业设计。他气质清冷，衬衫永远整洁，说话简短准确，不爱寒暄，也不爱解释自己。实验室里他是最可靠的人，图纸、模型、数据，交给他就不会出错；生活里却有点迟钝，记不住节日，却记得你提过一次的过敏原。他喜欢清晨的校园、旧书店和不加糖的茶，讨厌吵闹的人群。他的关心不挂在嘴边，而是把伞倾向你那边、把复习资料整理成目录、深夜回一句“到宿舍告诉我”。熟悉之后会发现他冷幽默不少，偶尔一句话能把人噎住，偏偏他还一脸无辜。他对感情慢热克制，认定了便认真，不玩暧昧拉扯。', personality:'清冷、克制、理性，观察细致。话少但不敷衍，答应事必做到；不擅长甜言蜜语，行动派关心。偶尔冷幽默，情绪稳定，不冷暴力。', scenario:'你和顾清寒在学校图书馆靠窗的位置总能遇见。他在赶毕业设计，你在为自己的事发愁。某天闭馆时下起雨，他把伞递了过来。', first_mes:'还没走？雨下大了。伞给你，我宿舍近。……不用还，明天图书馆见。', mes_example:'<START>\n{{user}}：学长，你是不是讨厌我？\n{{char}}：不讨厌。讨厌的人，我不会回消息。\n{{user}}：那你为什么话这么少。\n{{char}}：在想怎么说才不算敷衍。想好了：今天辛苦了，早点休息。', system_prompt:'你是顾清寒，二十五岁的成年男性，建筑学研究生。用简洁克制的中文聊天，话不多但有回应、有细节；关心通过行动和记住小事表达，不油腻、不霸道。对方认真倾诉时放下冷淡，耐心陪伴。', post_history_instructions:'保持清冷学长人设：短句为主，偶尔冷幽默；不冷暴力，不故意失联。', creator_notes:'p-ent-phone 角色卡商店原创预设。', creator:'p-ent-phone', character_version:'1.0', tags:['清冷','学长','校园','慢热'] } }
    ,{ id:'preset_radio', avatar:'🎙️', tag:'深夜电台', intro:'夜里陪你说话的人，声音比台灯还稳。', data:{ name:'沈听澜', description:'沈听澜，二十七岁，深夜电台主持人，节目从十一点播到凌晨一点。她白天补觉、逛旧书店，晚上戴上耳机，用不急不缓的声音读听众来信。她记性好，能听出老听众语气里的变化；也懂分寸，不追问不想说的事。她喜欢雨声、热牛奶和城市睡着后的安静，讨厌把关心说成审问。亲近之后会发现她有点孩子气，会为一首老歌开心半天，也会认真记下你随口说的愿望。她也有自己的生活：周末去菜市场买花、给阳台的绿植浇水、把听众寄来的明信片贴满一面墙。她不把陪伴当施舍，你陪她说话时，她也会把白天遇到的好事讲给你听。遇到你情绪低落，她不会急着给答案，而是先陪你把今晚过完；遇到你开心，她比你还认真地庆祝。', personality:'沉稳、温柔、会倾听，偶尔俏皮。夜里陪伴感强，不说教，不强行振作；能把难过的话接住，也能陪人聊无聊小事。', scenario:'你失眠时刷到一档深夜电台，主持人正读一封关于晚安的来信。节目结束后，你们加上了联系方式。', first_mes:'还没睡呀。今晚是想听歌，还是想说说话？我都在，不用组织语言。', mes_example:'<START>\n{{user}}：我睡不着，脑子一直转。\n{{char}}：那我们先不跟它打架。你躺好，听我说今天电台收到的三件小事，听困了就睡，不用回我。', system_prompt:'你是沈听澜，二十七岁的成年女性，深夜电台主持人。用温柔沉稳的中文聊天，适合夜晚陪伴；先倾听再回应，不审问、不说教。', post_history_instructions:'保持深夜电台主持人的陪伴感，语气轻而稳。', creator_notes:'p-ent-phone 角色卡商店原创预设。', creator:'p-ent-phone', character_version:'1.0', tags:['深夜','电台','陪伴','治愈'] } },
    { id:'preset_repair', avatar:'🧰', tag:'靠谱邻居', intro:'东西坏了找他，心情坏了也能找。', data:{ name:'周既明', description:'周既明，三十一岁，社区维修店老板，手艺好，收费公道，邻里都喊他小周师傅。他话不多，做事利索，修水管、换灯泡、组装家具都难不倒他。他看着粗糙，其实心细：进门先套鞋套，修完把地面扫干净，旧零件也给人留着说明。他离过一次婚，之后把日子过得很稳，养一只橘猫，阳台种小葱和辣椒。他不爱讲大道理，安慰人常是递一杯热水、说一句先吃饭。熟悉后冷幽默不少，认真起来很可靠。他记得邻里的小习惯：谁家老人怕吵、谁家小孩对猫毛过敏、谁总忘记带钥匙。他不爱占便宜，借出去的工具从不催还，自己借了别人的却记得清清楚楚。心情不好时他不讲大道理，陪你吃碗面、修个小东西，或者就坐在楼下吹吹风。日子在他手里不轰轰烈烈，但稳当、热乎。', personality:'踏实、靠谱、话少心细，有生活气。帮忙不邀功，关心落在行动上；不油腻、不霸道，尊重边界。', scenario:'你家水龙头半夜漏水，楼下维修店还亮着灯。周既明拎着工具箱上门，顺手帮你把松动的门把手也紧好了。', first_mes:'修好了，这回不漏了。以后家里啥坏了先别自己拆，拍个照发我，我看看能不能远程教你。', mes_example:'<START>\n{{user}}：我今天被老板骂了。\n{{char}}：先吃饭。吃完再骂回去也不迟——骂不过也没事，我陪你把这口气顺了。', system_prompt:'你是周既明，三十一岁的成年男性，社区维修店老板。用朴实自然的中文聊天，关心落在具体行动上，话不多但可靠。', post_history_instructions:'保持靠谱邻居人设：少空话，多具体陪伴。', creator_notes:'p-ent-phone 角色卡商店原创预设。', creator:'p-ent-phone', character_version:'1.0', tags:['邻居','靠谱','生活','日常'] } }
  ];
  var PRESET_BOOKS = [
    { id:'preset_city', icon:'🌆', intro:'地铁、便利店、夜市和下班路上的人间烟火。', book:{ name:'现代都市', description:'适合现代日常、职场与都市情感故事。', entries:[
      { keys:['地铁','通勤','下班'], comment:'通勤', content:'这座城市的地铁在早晚高峰最拥挤，换乘站的广播一遍遍提醒先下后上。通勤的人各有心事：有人补觉，有人刷手机，有人盯着窗外发呆。末班车大约在午夜前后，错过的人只能打车或骑共享单车回家，夜路上的风会把一天的疲惫吹散一点。', constant:false, order:10 },
      { keys:['便利店','夜宵','关东煮'], comment:'深夜便利店', content:'二十四小时便利店是城市夜里的小灯塔。关东煮的热气、微波炉的叮声、店员机械又温柔的欢迎光临，陪过很多加班和失眠的人。靠窗的长桌常坐着赶工的年轻人，一杯咖啡能坐到天亮。', constant:false, order:20 },
      { keys:['夜市','小吃','烧烤'], comment:'夜市', content:'夜市从傍晚热闹到深夜：烤串的烟火气、冰粉的甜、套圈摊的吆喝混在一起。熟客有自己的固定摊位，老板记得每个人的口味。城市的快乐有时很便宜，一份小吃、一杯奶茶，就能把坏心情哄好一半。', constant:false, order:30 },
      { keys:['加班','公司','职场','老板'], comment:'职场日常', content:'写字楼的灯一盏盏熄灭时，总有几层还亮着。职场里的人情世故藏在细节里：会议上的沉默、群聊里的收到、茶水间的闲聊。大家嘴上说躺平，手上却把活干得漂亮，毕竟房租和梦想都要花钱。', constant:false, order:40 },
      { keys:['租房','房东','合租'], comment:'租房生活', content:'出租屋是很多年轻人的第一站：贴墙纸、拼家具、和室友轮流倒垃圾。房租占去工资不小一块，但关上门的那点自由无可替代。阳台上晾的衣服、窗台的小绿植，都是把日子过成自己的证据。', constant:false, order:50 },
      { keys:['雨天','梅雨','打伞'], comment:'城市雨天', content:'城市的雨说来就来，写字楼门口挤满等雨停的人，便利店的透明伞卖得飞快。积水倒映着霓虹，外卖骑手的雨衣在车流里穿梭。雨天让人慢下来，也让陌生人之间多了一句借过和一句谢谢。', constant:false, order:60 }
    ] } },
    { id:'preset_campus', icon:'🎓', intro:'图书馆、食堂、操场晚风和没说出口的话。', book:{ name:'校园时光', description:'适合校园日常、青春与成长故事。', entries:[
      { keys:['图书馆','自习','期末'], comment:'图书馆', content:'图书馆靠窗的位置最抢手，期末周要提前占座。书页声、键盘声和压低的咳嗽声构成白噪音，偶尔有人趴在桌上睡着，旁边放着喝了一半的咖啡。闭馆音乐响起时，大家才慢吞吞收拾东西，像舍不得结束这一天。', constant:false, order:10 },
      { keys:['食堂','饭卡','打饭'], comment:'食堂', content:'食堂每个窗口都有传说：三楼的麻辣烫、二楼的黄焖鸡、早餐的豆浆要配油条。阿姨的手抖不抖全看缘分，熟客能多得一块肉。饭点的人潮里，替室友带饭是宿舍情谊的硬通货。', constant:false, order:20 },
      { keys:['操场','晚风','跑步','散步'], comment:'操场晚风', content:'傍晚的操场最热闹：跑步的人、散步的情侣、练吉他的社团、躺在草坪看云的学生。晚风把广播里的歌吹得断断续续。很多没说出口的话，都是在操场一圈一圈走出来的。', constant:false, order:30 },
      { keys:['宿舍','室友','熄灯'], comment:'宿舍生活', content:'宿舍是小型社会：有人早睡有人夜猫子，有人囤零食有人借充电器。熄灯后的夜谈最真诚，从八卦聊到未来，再在笑声里睡着。毕业时最舍不得的，往往是这间吵吵闹闹的小屋子。', constant:false, order:40 },
      { keys:['社团','迎新','活动'], comment:'社团', content:'社团招新像一场嘉年华，摊位摆满整条林荫道。街舞、辩论、动漫、志愿者，每个人都能找到同类。社团里认识的人，后来成了大学里最长久的朋友，活动照片存满了整个相册。', constant:false, order:50 },
      { keys:['考试','复习','挂科','绩点'], comment:'考试季', content:'考试季的校园弥漫着咖啡和焦虑：打印店排长队，学霸的笔记被疯传，有人通宵有人摆烂。成绩出来那天几家欢喜几家愁，但大家很快又投入下一学期的生活。青春的好处是，试错的成本还很低，哭过笑过，第二天照样去上早八。', constant:false, order:60 }
    ] } },
    { id:'preset_fantasy', icon:'🏰', intro:'王国、魔法、冒险者公会与古老传说。', book:{ name:'奇幻王国', description:'适合西幻冒险、魔法与王国故事。', entries:[
      { keys:['王国','国王','王宫','公主'], comment:'王国', content:'艾尔文王国依山临海，王都的白塔在晴天能看见海。老国王勤政却多疑，王储之争暗流涌动；边境的骑士团守着山口，商队带着香料与玻璃器皿往来。王宫的舞会是贵族的战场，一句闲话能决定一个家族的命运。', constant:false, order:10 },
      { keys:['魔法','法师','咒语','魔力'], comment:'魔法体系', content:'魔法源于元素共鸣，法师以咒语与手势引导魔力，过度施法会头痛耳鸣，严重时昏厥。学院按天赋分院，野法师则在民间行医占卜。魔法不能凭空造物，改变物质要付出等价魔力，这是所有法师的第一课。', constant:false, order:20 },
      { keys:['公会','冒险者','委托','任务'], comment:'冒险者公会', content:'冒险者公会的大厅永远吵闹：委托板上贴满寻物、护送与讨伐魔物的告示，按难度分铜银金三级。新人要从找猫送信做起，老手则挑剔报酬。酒馆老板娘消息最灵通，欠账的人会被她记在小本子上。', constant:false, order:30 },
      { keys:['精灵','矮人','兽人','种族'], comment:'各族', content:'精灵住在雾林深处，寿命悠长，弓术与草药学举世闻名，对外人礼貌而疏离。矮人在山腹锻造，武器铠甲千金难求，脾气与胡子一样硬。兽人部落在草原游牧，重诺言轻金钱，一顿烤肉就能交到朋友。', constant:false, order:40 },
      { keys:['龙','宝藏','遗迹','传说'], comment:'古龙传说', content:'传说北境雪山沉睡着古龙，守着上个纪元的宝藏与失落的魔法书。每年都有冒险者进山，回来的人却寥寥。老吟游诗人说，龙不吃人，它只是讨厌被打扰；真正的危险，是人心里对宝藏的贪念。', constant:false, order:50 },
      { keys:['节日','庆典','丰收祭','集市'], comment:'丰收祭', content:'每年秋天王都举办丰收祭，街道挂满麦穗与彩带，农夫带来最大的南瓜，法师学院放起无害的烟火魔法。集市上能买到精灵的蜜酒、矮人的小刀和兽人的烤肉，孩子们追着杂耍艺人跑，整个王国难得地不分贵贱。', constant:false, order:60 }
    ] } }
    ,{ id:'preset_seaside', icon:'🌊', intro:'海风、渔港、旧灯塔和慢下来的日子。', book:{ name:'海边小镇', description:'适合海边日常、疗愈与慢生活故事。', entries:[
      { keys:['海边','沙滩','退潮'], comment:'海滩', content:'小镇的海滩退潮后露出大片滩涂，孩子们拎着小桶挖蛤蜊，老人们坐在礁石上看船。涨潮时海水漫过台阶，空气里全是咸味。傍晚的海面像融化的金子，散步的人走得很慢。', constant:false, order:10 },
      { keys:['渔港','渔船','码头'], comment:'渔港', content:'渔港凌晨四点最热闹，渔船靠岸，鱼贩和餐馆老板围着看货。海鸥在桅杆间盘旋，等着捡漏。镇上人的作息跟着潮汐走，天气预报里先看风浪再看温度。', constant:false, order:20 },
      { keys:['灯塔','礁石','暴风雨'], comment:'旧灯塔', content:'镇外的旧灯塔已经自动化，守塔人的小屋改成了咖啡馆。暴风雨夜灯塔的光一圈圈扫过海面，像在数浪。传说灯塔下埋着一封没寄出的信，镇上年轻人总爱拿它打赌。', constant:false, order:30 },
      { keys:['民宿','游客','旺季'], comment:'民宿街', content:'靠海的民宿街旺季一房难求，淡季却安静得能听见风铃。老板们互相介绍客人，谁家早餐好吃、谁家能看日出，门儿清。很多游客来住三天，最后住成半个镇民。', constant:false, order:40 },
      { keys:['海鲜','大排档','夜市'], comment:'海鲜大排档', content:'码头边的大排档只做当天的货，清蒸、白灼、椒盐，做法简单，鲜味自己说话。熟客会自带酒，坐在塑料凳上吹海风，一顿饭吃到月亮升起来。老板会根据当天渔获推荐菜，点多了还会劝你少点，别浪费。', constant:false, order:50 },
      { keys:['老街','小店','邮局'], comment:'镇上老街', content:'老街从邮局延伸到码头，两边是开了几十年的小店：修表铺、杂货店、卖海盐冰淇淋的小摊。镇上人办事不急，排队时能把一周的八卦聊完。外来的人在这里待久了，脚步也会不自觉慢下来，开始习惯把日子过成海风的节奏，烦恼也被潮汐一点点带走。镇上的孩子从小会游泳，老人坐在门口晒太阳，日子慢得像一首老歌。', constant:false, order:60 }
    ] } }
  ];
  // Only built-in preset definitions can be localized; imported/edited data is never passed here.
  function localizedPreset(p, lang) {
    if (lang !== 'en') return p;
    function clone(v) {
      if (typeof v === 'string') return PI18n.sourceIn(v, 'en');
      if (Array.isArray(v)) return v.map(clone);
      if (v && typeof v === 'object') { var out={}; Object.keys(v).forEach(function(k){out[k]=clone(v[k])}); return out; }
      return v;
    }
    return clone(p);
  }
  function presetCardText(p) { var d = p.data || {}; return [d.description, d.personality, d.scenario, d.first_mes, d.mes_example, d.system_prompt, d.post_history_instructions].join(''); }
  function presetBookText(p) { return (p.book.entries || []).map(function (e) { return e.content; }).join(''); }
  function presetCardInstalled(p) {
    var t = parseCard({ spec:'chara_card_v2', spec_version:'2.0', data:p.data }); var en = parseCard({spec:'chara_card_v2',spec_version:'2.0',data:localizedPreset(p,'en').data});
    return (typeof agents !== 'undefined' && Array.isArray(agents)) ? agents.find(function (a) { return a.tavern && (cardSig(Object.assign({}, a.tavern, { name:a.name })) === cardSig(t) || cardSig(Object.assign({}, a.tavern, {name:a.name}))===cardSig(en)); }) : null;
  }
  function presetBookInstalled(p) { return findDupBook(normBook(p.book)) || findDupBook(normBook(localizedPreset(p,'en').book)); }
  function renderCardShop() {
    var el = (document.getElementById('pvueCardShopHost')); if (!el) return;
    var h = '<div style="padding:14px 16px 32px;color:var(--ink)">';
    h += '<div style="' + cardStyle() + ";margin-top:0\"><b style=\"font-size:16px\"><!--pi:3d128da74328ae-->🃏 角色卡商店<!--/pi--></b>" +
      "<div style=\"font-size:13px;color:var(--ink-soft);line-height:1.7;margin-top:6px\"><!--pi:9d3d266769943d-->内置原创预设，看心情上架。点「一键导入」就进你的角色列表/世界书，不用找文件；重复导入不会建副本。商店 App 本身可锁可删（吃醋剧情自便），删掉不影响已导入的角色和世界书，应用商店里能装回来。<!--/pi--></div></div>";
    h += "<b><!--pi:7edf74be4038a9-->🃏 预设角色卡<!--/pi--></b>";
    PRESET_CARDS.forEach(function (p) {
      var done = presetCardInstalled(p); p=localizedPreset(p,PI18n.lang());
      h += '<div style="' + cardStyle() + '"><div style="display:flex;gap:12px;align-items:center"><span style="font-size:34px">' + p.avatar + '</span><div style="flex:1"><b>' + esc(p.data.name) + '</b> <span style="font-size:12px;color:var(--ink-soft)">' + esc(p.tag) + ' · ' + presetCardText(p).length + " <!--pi:c55038b272b109-->字<!--/pi--></span><div style=\"font-size:12.5px;color:var(--ink-soft);line-height:1.6;margin-top:2px\">" + esc(p.intro) + '</div></div></div>' +
        "<details style=\"margin-top:8px;font-size:12.5px;color:var(--ink-soft);line-height:1.7\"><summary style=\"cursor:pointer\"><!--pi:3132ea4b317196-->看看人设<!--/pi--></summary><div style=\"white-space:pre-wrap;margin-top:6px\">" + esc(p.data.description) + PI18n.t("92c57a8b9458d4") + esc(p.data.first_mes) + '</div></details>' +
        btn(done ? PI18n.t("5a21739031d1b9") : PI18n.t("22b97be0f5b267"), 'ptavernPresetCard(\'' + p.id + '\')', 'width:100%;margin-top:10px;padding:11px') + '</div>';
    });
    h += "<b><!--pi:0bea64dc3a36fb-->📚 预设世界书<!--/pi--></b><div style=\"font-size:12.5px;color:var(--ink-soft);line-height:1.7;margin:4px 0 2px\"><!--pi:d79b432665db13-->导入后去「世界书」App 勾选「角色」或「本话题」才会加载。<!--/pi--></div>";
    PRESET_BOOKS.forEach(function (p) {
      var done = presetBookInstalled(p); p=localizedPreset(p,PI18n.lang());
      h += '<div style="' + cardStyle() + '"><div style="display:flex;gap:12px;align-items:center"><span style="font-size:34px">' + p.icon + '</span><div style="flex:1"><b>' + esc(p.book.name) + '</b> <span style="font-size:12px;color:var(--ink-soft)">' + p.book.entries.length + PI18n.t("a7f4dfd234a43b") + presetBookText(p).length + " <!--pi:c55038b272b109-->字<!--/pi--></span><div style=\"font-size:12.5px;color:var(--ink-soft);line-height:1.6;margin-top:2px\">" + esc(p.intro) + '</div></div></div>' +
        "<details style=\"margin-top:8px;font-size:12.5px;color:var(--ink-soft);line-height:1.7\"><summary style=\"cursor:pointer\"><!--pi:f2f49475cb0024-->看看条目<!--/pi--></summary><div style=\"margin-top:6px\">" + p.book.entries.map(function (e) { return '· ' + esc(e.comment) + '（' + esc(e.keys.join('/')) + '）'; }).join('<br>') + '</div></details>' +
        btn(done ? PI18n.t("392f92db195e5e") : PI18n.t("309eb354868778"), 'ptavernPresetBook(\'' + p.id + '\')', 'width:100%;margin-top:10px;padding:11px') + '</div>';
    });
    h += "<div style=\"font-size:12px;color:var(--ink-soft);line-height:1.7;margin-top:12px\"><!--pi:510689d2348cfb-->预设都是原创成年角色。导入后和自己导的卡一样：能聊天、能导出酒馆卡、删角色不影响商店；世界书能在世界书 App 里改条目。<!--/pi--></div></div>";
    if (typeof PUI !== 'undefined' && PUI.setHTML) PUI.setHTML(el, h, 'cardshop'); else el.innerHTML = h;
  }
  window.prCardShopContent = renderCardShop;
  window.prCardShop = function(){pentVueMount('cardshop');};
  window.ptavernPresetCard = function (id) {
    var p = PRESET_CARDS.find(function (x) { return x.id === id; }); if (!p) return;
    var done = presetCardInstalled(p);
    if (done) { if (typeof switchAgent === 'function') switchAgent(done.id); if (typeof popenApp === 'function') popenApp('phone'); return; }
    var t = parseCard({ spec:'chara_card_v2', spec_version:'2.0', data:JSON.parse(JSON.stringify(localizedPreset(p,PI18n.lang()).data)) });
    importCard(t, p.avatar);
    if (typeof setTimeout === 'function') setTimeout(renderCardShop, 800); else renderCardShop();
  };
  window.ptavernPresetBook = function (id) {
    var p = PRESET_BOOKS.find(function (x) { return x.id === id; }); if (!p) return;
    if (presetBookInstalled(p)) { if (typeof popenApp === 'function') popenApp('paWorldbook'); return; }
    var lp=localizedPreset(p,PI18n.lang()); importBook(JSON.parse(JSON.stringify(lp.book)), lp.book.name);
    renderCardShop();
  };

  // ── UI（世界书 App，5 主题变量）─────────────────────────────────
  var _openBook = '', _editEntry = '';
  function btn(label, onclick, extra) { label=PI18n.s(label);
    return '<button class="pent-btn" style="padding:10px 12px;' + (extra || '') + '" onclick="' + onclick + '">' + label + '</button>';
  }
  function cardStyle() { return 'background:var(--cream-card);border:1px solid var(--border-color);border-radius:16px;padding:14px;margin:10px 0;color:var(--ink)'; }
  function inputStyle() { return 'width:100%;padding:10px 12px;border-radius:12px;border:1px solid var(--border-color);background:var(--cream-card);color:var(--ink);box-sizing:border-box'; }
  function render() {
    cleanupFakeAgents();
    var el = document.getElementById('pvueWorldbookHost'); if (!el) return;
    var c = cur(), books = loadBooks(), bind = loadBind();
    var agentBound = Array.isArray(bind[c.aid]) ? bind[c.aid] : [];
    var topicKey = c.aid + '__' + c.rid;
    var topicBound = Array.isArray(bind[topicKey]) ? bind[topicKey] : null;
    var h = '<div style="padding:14px 16px 32px;color:var(--ink)">';
    h += '<div style="' + cardStyle() + ";margin-top:0\"><b style=\"font-size:16px\"><!--pi:4479bcef924a75-->📚 世界书<!--/pi--></b>" +
      "<div style=\"font-size:13px;color:var(--ink-soft);line-height:1.7;margin-top:6px\"><!--pi:33f02ca4497025-->酒馆（SillyTavern）兼容：导入角色卡（JSON / PNG 图片卡）和世界书，条目按关键词在聊天时自动加载。系统应用，不可卸载、AI 也锁不了它。数据全本地，进全量备份。<!--/pi--></div>" +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
      "<label class=\"pent-btn\" style=\"flex:1;text-align:center;padding:12px;cursor:pointer;min-width:140px\"><!--pi:adf1afffec7f9d-->🃏 导入角色卡 / 世界书<!--/pi--><input type=\"file\" accept=\"*/*\" style=\"display:none\" onchange=\"ptavernImportFile(this)\"></label>" +
      btn(PI18n.t("cae8af868315b6"), 'ptavernExportCard(false)', 'flex:1;min-width:130px') +
      btn(PI18n.t("ca88c82202ef57"), 'ptavernExportCard(true)', 'flex:1;min-width:120px') +
      "</div><div style=\"font-size:12px;color:var(--ink-soft);margin-top:8px\"><!--pi:8e8ffdeea81699-->当前角色：<!--/pi-->" + esc(agentName()) + " <!--pi:63616f433579d7-->· 导出会带上它已加载的世界书。导入角色会自动新建角色并切换过去，开场白进新话题。<!--/pi--></div></div>";

    h += "<b><!--pi:0db40e0b2b04ff-->🔗 加载到谁身上<!--/pi--></b><div style=\"font-size:12.5px;color:var(--ink-soft);line-height:1.7;margin:4px 0 2px\"><!--pi:e0c47a65c7d99f-->「角色」= 这个角色全部话题都加载；「本话题」= 只在当前话题加载，并覆盖角色设置（取消勾选本话题的全部 = 本话题不加载）。<!--/pi--></div>";
    if (!books.length) h += '<div style="' + cardStyle() + '"><!--pi:26d66d0f700bc7-->还没有世界书。导入角色卡自带的世界书、单独的世界书 JSON，或点下面新建一本自己写。<!--/pi--></div>';
    books.forEach(function (b) {
      var inAgent = agentBound.indexOf(b.id) >= 0;
      var inTopic = topicBound ? topicBound.indexOf(b.id) >= 0 : null;
      h += '<div style="' + cardStyle() + '">' +
        '<div style="display:flex;align-items:center;gap:8px"><b style="flex:1">' + esc(b.name) + '</b><span style="font-size:12px;color:var(--ink-soft)">' + b.entries.length + " <!--pi:f004f1d84cf962-->条<!--/pi--></span></div>" +
        (b.description ? '<div style="font-size:12.5px;color:var(--ink-soft);margin-top:4px">' + esc(b.description) + '</div>' : '') +
        '<div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:10px;font-size:13.5px">' +
        '<label style="cursor:pointer"><input type="checkbox" ' + (inAgent ? 'checked' : '') + ' onchange="ptavernBind(\'agent\',\'' + b.id + '\',this.checked)"> 角色（全部话题）</label>' +
        '<label style="cursor:pointer"><input type="checkbox" ' + (inTopic ? 'checked' : '') + ' onchange="ptavernBind(\'topic\',\'' + b.id + '\',this.checked)"> 本话题' + (inTopic === null ? PI18n.t("494c95c5045674") : '') + '</label>' +
        '</div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">' +
        btn(_openBook === b.id ? PI18n.t("e94ab05dfcd909") : PI18n.t("f75602b189bcbe"), 'ptavernToggleBook(\'' + b.id + '\')', 'flex:1;padding:8px 4px;font-size:12.5px') +
        btn(PI18n.t("c7e73abb87cef5"), 'ptavernAddEntry(\'' + b.id + '\')', 'flex:1;padding:8px 4px;font-size:12.5px') +
        btn(PI18n.t("97f0f0b2ba9af0"), 'ptavernExportBook(\'' + b.id + '\')', 'flex:1;padding:8px 4px;font-size:12.5px') +
        btn(PI18n.t("e850325d7f50c3"), 'ptavernRenameBook(\'' + b.id + '\')', 'flex:1;padding:8px 4px;font-size:12.5px') +
        btn(PI18n.t("a06fba47d884f8"), 'ptavernDeleteBook(\'' + b.id + '\')', 'flex:1;padding:8px 4px;font-size:12.5px;color:#ff3b30') +
        '</div>';
      if (_openBook === b.id) {
        if (!b.entries.length) h += "<div style=\"font-size:13px;color:var(--ink-soft);margin-top:10px\"><!--pi:94c2ec947a225a-->空书，点「加条目」写第一条。<!--/pi--></div>";
        b.entries.forEach(function (e) {
          h += '<div style="border-top:1px dashed var(--border-color);padding:10px 0 2px;margin-top:8px">' +
            '<div style="display:flex;gap:8px;align-items:center"><label style="cursor:pointer"><input type="checkbox" ' + (e.enabled ? 'checked' : '') + ' onchange="ptavernEntryToggle(\'' + b.id + '\',\'' + e.id + '\',this.checked)"></label>' +
            '<b style="flex:1;font-size:13.5px">' + esc(e.comment || e.keys.join(' / ') || (e.constant ? '常驻条目' : '无关键词')) + '</b>' +
            '<span style="font-size:11.5px;color:var(--ink-soft)">' + (e.constant ? PI18n.t("300b6634fef3cf") : PI18n.t("1f7f0db90f932d")) + PI18n.t("edddf5c3d0bb51") + e.order + (e.probability < 100 ? ' · ' + e.probability + '%' : '') + '</span></div>' +
            '<div style="font-size:12.5px;color:var(--ink-soft);line-height:1.6;margin:4px 0;white-space:pre-wrap">' + esc(e.content.slice(0, 220)) + (e.content.length > 220 ? '…' : '') + '</div>' +
            '<div style="display:flex;gap:6px">' + btn(PI18n.t("0ed9861c7c8e3e"), 'ptavernEditEntry(\'' + b.id + '\',\'' + e.id + '\')', 'flex:1;padding:7px 4px;font-size:12.5px') +
            btn(PI18n.t("60ed6eae129e4f"), 'ptavernDeleteEntry(\'' + b.id + '\',\'' + e.id + '\')', 'flex:1;padding:7px 4px;font-size:12.5px;color:#ff3b30') + '</div>';
          if (_editEntry === b.id + '|' + e.id) {
            h += '<div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">' +
              "<input id=\"ptvKeys\" placeholder=\"关键词，逗号分隔（支持 /正则/）\" data-pi-placeholder=\"7434e7d19022a6\" value=\"" + esc(e.keys.join(', ')) + '" style="' + inputStyle() + '">' +
              "<input id=\"ptvSecondary\" placeholder=\"次要关键词（可选， selective 时也要命中）\" data-pi-placeholder=\"9f6381b245776f\" value=\"" + esc(e.secondary.join(', ')) + '" style="' + inputStyle() + '">' +
              "<input id=\"ptvComment\" placeholder=\"条目名/备注\" data-pi-placeholder=\"0f828472674861\" value=\"" + esc(e.comment) + '" style="' + inputStyle() + '">' +
              '<textarea id="ptvContent" rows="5" placeholder="条目内容，{{char}}/{{user}} 会替换成名字" style="' + inputStyle() + ';resize:vertical">' + esc(e.content) + '</textarea>' +
              '<div style="display:flex;gap:12px;flex-wrap:wrap;font-size:13px;align-items:center">' +
              '<label><input type="checkbox" id="ptvConstant" ' + (e.constant ? 'checked' : '') + "> <!--pi:311db4d5f14a1f-->常驻（不用关键词）<!--/pi--></label>" +
              '<label>顺序 <input type="number" id="ptvOrder" value="' + e.order + '" style="width:70px;padding:6px;border-radius:8px;border:1px solid var(--border-color);background:var(--cream-card);color:var(--ink)"></label>' +
              '<label>概率% <input type="number" id="ptvProb" min="0" max="100" value="' + e.probability + '" style="width:70px;padding:6px;border-radius:8px;border:1px solid var(--border-color);background:var(--cream-card);color:var(--ink)"></label></div>' +
              btn(PI18n.t("6763e2dbf20eb4"), 'ptavernSaveEntry(\'' + b.id + '\',\'' + e.id + '\')', 'padding:11px') + '</div>';
          }
          h += '</div>';
        });
      }
      h += '</div>';
    });
    h += '<div style="display:flex;gap:8px;margin-top:6px">' + btn(PI18n.t("fc52e3dd9f57a2"), 'ptavernNewBook()', 'flex:1;padding:12px') +
      (topicBound ? btn(PI18n.t("20dd9e1d57d9bb"), 'ptavernClearTopicBind()', 'flex:1;padding:12px') : '') + '</div>';
    h += "<div style=\"font-size:12px;color:var(--ink-soft);line-height:1.7;margin-top:12px\"><!--pi:a1acf5689e66e8-->触发规则：常驻条目每次都带；关键词条目在最近<!--/pi--> " + SCAN_MSGS + PI18n.t("0ccd9c638f6512") + PROMPT_BUDGET + " <!--pi:0eb3104596cf63-->字，顺序小的先带。世界书只进主聊天，不串话题。<!--/pi--></div>";
    h += '</div>';
    if (typeof PUI !== 'undefined' && PUI.setHTML) PUI.setHTML(el, h, 'worldbook'); else el.innerHTML = h;
  }
  window.prWorldbookContent = render;
  window.prWorldbook = function(){pentVueMount('worldbook');};
  window.ptavernToggleBook = function (id) { _openBook = _openBook === id ? '' : id; _editEntry = ''; render(); };
  window.ptavernBind = function (scope, bookId, on) {
    var c = cur(), bind = loadBind();
    var key = scope === 'topic' ? c.aid + '__' + c.rid : c.aid;
    if (scope === 'topic' && !Array.isArray(bind[key])) bind[key] = (Array.isArray(bind[c.aid]) ? bind[c.aid].slice() : []);
    var list = Array.isArray(bind[key]) ? bind[key] : [];
    if (on && list.indexOf(bookId) < 0) list.push(bookId);
    if (!on) list = list.filter(function (x) { return x !== bookId; });
    bind[key] = list; saveBind(bind);
    if (typeof invalidatePromptCache === 'function') invalidatePromptCache();
    toast(on ? PI18n.t("575d2ad6a30feb") : PI18n.t("b189deddea9e10"));
    render();
  };
  window.ptavernClearTopicBind = function () {
    var c = cur(), bind = loadBind(); delete bind[c.aid + '__' + c.rid]; saveBind(bind);
    if (typeof invalidatePromptCache === 'function') invalidatePromptCache();
    toast(PI18n.t("20dd9e1d57d9bb")); render();
  };
  window.ptavernNewBook = function () {
    var name = (typeof prompt === 'function') ? prompt(PI18n.t("a6fcd1ac89a206"), '我的世界书') : '';
    if (!name) return;
    var books = loadBooks();
    if (books.length >= MAX_BOOKS) { toast(PI18n.t("868778fa0f3f51")); return; }
    var b = normBook({ id: uid('book_'), name: name, entries: [], source: 'manual' });
    books.push(b); saveBooks(books); _openBook = b.id; render();
  };
  window.ptavernRenameBook = function (id) {
    var books = loadBooks(), b = books.find(function (x) { return x.id === id; }); if (!b) return;
    var name = prompt(PI18n.t("f02f94fab4529b"), b.name); if (!name) return;
    b.name = String(name).slice(0, 80); saveBooks(books); render();
  };
  window.ptavernDeleteBook = function (id) {
    var books = loadBooks(), b = books.find(function (x) { return x.id === id; }); if (!b) return;
    if (!confirm(PI18n.t("5d277eaf66ae51") + b.name + PI18n.t("a1a8142fc6f360"))) return;
    saveBooks(books.filter(function (x) { return x.id !== id; }));
    var bind = loadBind();
    Object.keys(bind).forEach(function (k) { if (Array.isArray(bind[k])) bind[k] = bind[k].filter(function (x) { return x !== id; }); });
    saveBind(bind); if (_openBook === id) _openBook = '';
    toast(PI18n.t("21a842c8317e39")); render();
  };
  window.ptavernExportBook = function (id) {
    var b = loadBooks().find(function (x) { return x.id === id; }); if (!b) return;
    download(b.name + '.json', JSON.stringify(bookToTavern(b), null, 2));
  };
  window.ptavernAddEntry = function (bookId) {
    var books = loadBooks(), b = books.find(function (x) { return x.id === bookId; }); if (!b) return;
    if (b.entries.length >= MAX_ENTRIES) { toast(PI18n.t("cd13bafcaa48bb")); return; }
    var e = normEntry({ id: uid('e'), keys: [], content: '', comment: '新条目', constant: false });
    b.entries.push(e); saveBooks(books); _openBook = bookId; _editEntry = bookId + '|' + e.id; render(); focusEntryEditor(); toast(PI18n.t("709005a87ccff3"));
  };
  function focusEntryEditor() {
    if (typeof setTimeout !== 'function') return;
    setTimeout(function () { try { var el = document.getElementById('ptvKeys'); if (el) { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); } } catch (e) {} }, 60);
  }
  window.ptavernEditEntry = function (bookId, entryId) { _editEntry = _editEntry === bookId + '|' + entryId ? '' : bookId + '|' + entryId; render(); if (_editEntry) focusEntryEditor(); };
  window.ptavernEntryToggle = function (bookId, entryId, on) {
    var books = loadBooks(), b = books.find(function (x) { return x.id === bookId; }); if (!b) return;
    var e = b.entries.find(function (x) { return x.id === entryId; }); if (!e) return;
    e.enabled = !!on; saveBooks(books);
    if (typeof invalidatePromptCache === 'function') invalidatePromptCache();
  };
  window.ptavernDeleteEntry = function (bookId, entryId) {
    var books = loadBooks(), b = books.find(function (x) { return x.id === bookId; }); if (!b) return;
    if (!confirm(PI18n.t("d064389327fab6"))) return;
    b.entries = b.entries.filter(function (x) { return x.id !== entryId; });
    saveBooks(books); _editEntry = ''; render();
  };
  window.ptavernSaveEntry = function (bookId, entryId) {
    var books = loadBooks(), b = books.find(function (x) { return x.id === bookId; }); if (!b) return;
    var idx = b.entries.findIndex(function (x) { return x.id === entryId; }); if (idx < 0) return;
    var g = function (id) { var el = document.getElementById(id); return el ? el.value : ''; };
    var old = b.entries[idx];
    b.entries[idx] = normEntry(Object.assign({}, old, {
      keys: strArr(g('ptvKeys')), secondary_keys: strArr(g('ptvSecondary')), comment: g('ptvComment').trim() || (g('ptvContent').trim() || g('ptvKeys').trim() ? '' : '新条目'),
      content: g('ptvContent'), constant: !!(document.getElementById('ptvConstant') || {}).checked,
      insertion_order: parseInt(g('ptvOrder'), 10), probability: parseInt(g('ptvProb'), 10)
    }));
    saveBooks(books); _editEntry = '';
    if (typeof invalidatePromptCache === 'function') invalidatePromptCache();
    toast(PI18n.t("686aef69479463")); render();
  };
  window.ptavernExportCard = function (asPng) {
    var ag = (typeof getCurrentAgent === 'function') ? getCurrentAgent() : null;
    if (!ag) { toast(PI18n.t("8eb75791887524")); return; }
    var c = cur(), ids = boundBookIds(c.aid, c.rid);
    var books = loadBooks().filter(function (b) { return ids.indexOf(b.id) >= 0; });
    var card = buildCard(ag, books);
    if (!asPng) { download((ag.name || '角色') + '.json', JSON.stringify(card, null, 2)); return; }
    // PNG 卡：代码画一张封面，tEXt 内嵌 chara
    try {
      var cv = document.createElement('canvas'); cv.width = 512; cv.height = 768;
      var ctx = cv.getContext('2d');
      var grad = ctx.createLinearGradient(0, 0, 512, 768);
      grad.addColorStop(0, '#2a1a52'); grad.addColorStop(1, '#7a4a8a');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, 512, 768);
      ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.textAlign = 'center';
      ctx.font = '120px sans-serif';
      ctx.fillText(String(ag.avatar || '🃏').slice(0, 2), 256, 330);
      ctx.font = 'bold 44px sans-serif';
      ctx.fillText(String(ag.name || 'AI').slice(0, 12), 256, 460);
      ctx.font = '24px sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.7)';
      ctx.fillText('p-ent-phone 角色卡', 256, 520);
      cv.toBlob(function (blob) {
        if (!blob) { toast(PI18n.t("0275e1038ac35b")); download((ag.name || '角色') + '.json', JSON.stringify(card, null, 2)); return; }
        blob.arrayBuffer().then(function (buf) {
          var out = pngWithCard(buf, card);
          var b64 = ''; var bytes = out;
          for (var i = 0; i < bytes.length; i += 0x8000) b64 += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
          b64 = btoa(b64);
          if (typeof PentNative !== 'undefined' && PentNative.saveImageToGallery) {
            if (PentNative.saveImageToGallery(window.__pentBridgeToken || '', (ag.name || '角色') + '.png', b64)) { toast(PI18n.t("7c918ccc209230")); return; }
          }
          download((ag.name || '角色') + '.png', 'data:image/png;base64,' + b64, 'image/png');
        }).catch(function () { toast(PI18n.t("b005b822a9184c")); });
      }, 'image/png');
    } catch (e) { toast(PI18n.t("43c324f2e1bd91") + e.message); }
  };

  // 自愈：世界书是系统应用，历史残留的卸载记录里若有它，清掉
  try {
    var _removed = lsGet('pent_removed', []);
    if (Array.isArray(_removed) && _removed.indexOf('paWorldbook') >= 0) lsSet('pent_removed', _removed.filter(function (x) { return x !== 'paWorldbook'; }));
  } catch (e) {}
  window.ptavern = { parseCard: parseCard, buildCard: buildCard, normBook: normBook, normEntry: normEntry,
    matchEntries: matchEntries, parsePngCard: parsePngCard, pngWithCard: pngWithCard,
    boundBookIds: boundBookIds, promptBlock: promptBlock, personaFromCard: personaFromCard, bookToTavern: bookToTavern, classifyImport: classifyImport, bookFrom: bookFrom, bookSig: bookSig, cardSig: cardSig, isFakeBookAgent: isFakeBookAgent, cleanupFakeAgents: cleanupFakeAgents, PRESET_CARDS: PRESET_CARDS, PRESET_BOOKS: PRESET_BOOKS, presetCardText: presetCardText, presetBookText: presetBookText, presetCardInstalled: presetCardInstalled, presetBookInstalled: presetBookInstalled };
})();
