// ===== 工程兜底：Token 硬预算 + 上下文压缩 + 备份版本迁移 =====
// 纯逻辑尽量无 DOM 依赖，tests/smoke.js 可在 Node 里直接加载验证。
(function (global) {
  'use strict';
  var APP_VERSION = '4.7.5';
  var BACKUP_SCHEMA = 3;

  // ── 内部触发守卫：文件选择/相机等系统界面不算切后台 ──────────────
  // 点导入会打开系统文件选择，WebView 随之 hidden；若照常上锁，回来
  // 锁屏盖住导入、change 还可能被吞。守卫开启期间三处上锁（桌面锁/
  // 整App锁/AI小手机锁）全部跳过；只有用户自己切后台才上锁。
  var _guardUntil = 0, _guardWentHidden = false, _guardTimer = null;
  function guardBegin(reason) {
    _guardUntil = Date.now() + 120000; // 等系统界面打开的窗口
    _guardWentHidden = false;
    if (_guardTimer) { clearTimeout(_guardTimer); _guardTimer = null; }
    return true;
  }
  function guardReturned() {
    // 已从系统界面回来：再护 3 秒，让 change/导入处理完、pageshow 不误锁
    _guardUntil = Date.now() + 3000;
    _guardWentHidden = false;
    if (_guardTimer) clearTimeout(_guardTimer);
    _guardTimer = setTimeout(function () { _guardUntil = 0; _guardTimer = null; }, 3100);
  }
  function guardActive() { return Date.now() < _guardUntil || _guardWentHidden; }
  global.pentLockGuard = { begin: guardBegin, returned: guardReturned, active: guardActive,
    _state: function () { return { until: _guardUntil, wentHidden: _guardWentHidden }; } };
  // 第8步五锁状态表（只读收口）：整App/桌面/聊天/AI小手机/AI锁应用 + 系统界面守卫。
  // 各锁仍各自上锁（整App最外、桌面次之、聊天/AI小手机在内），这里只统一查询，
  // 防叠弹判断各写一份。文件选择/相机期间 guard=true，三处后台上锁全部跳过。
  global.pentLockState = function () {
    function safe(fn) { try { return !!fn(); } catch (e) { return false; } }
    return {
      whole: safe(function () { return global.pwlIsLocked && global.pwlIsLocked(); }),
      desktop: safe(function () { return typeof _plsLocked !== 'undefined' && _plsLocked; }),
      chat: safe(function () { return typeof lockActive !== 'undefined' && lockActive; }),
      reverse: safe(function () { return global.prevIsLocked && global.prevIsLocked(); }),
      app: safe(function () { return global.penhAnyAppLocked && global.penhAnyAppLocked(); }),
      guard: guardActive()
    };
  };
  if (typeof document !== 'undefined' && document.addEventListener) {
    // 点任何文件输入（含包着它的 label）先开守卫，赶在系统界面打开前
    document.addEventListener('click', function (e) {
      try {
        var t = e.target;
        var inp = t && t.closest ? t.closest('input[type="file"]') : null;
        if (!inp && t && t.closest) {
          var lab = t.closest('label');
          if (lab && lab.querySelector && lab.querySelector('input[type="file"]')) inp = lab;
        }
        if (inp) guardBegin('file');
      } catch (err) {}
    }, true);
    document.addEventListener('change', function (e) {
      try { if (e.target && e.target.type === 'file') guardReturned(); } catch (err) {}
    }, true);
    document.addEventListener('cancel', function (e) {
      try { if (e.target && e.target.type === 'file') guardReturned(); } catch (err) {}
    }, true);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        // 守卫期间 hidden = 系统界面盖上来了；记下，回来时哪怕超时也护住
        if (Date.now() < _guardUntil) _guardWentHidden = true;
      } else if (_guardWentHidden) {
        guardReturned();
      }
    });
  }

  function lsGet(key) {
    try { return PStore.ls.getJSON(key, null); } catch (e) { return null; }
  }
  function lsSet(key, val) {
    try { PStore.ls.setJSON(key, val); return true; } catch (e) { return false; }
  }

  // ── Token 硬预算 ──────────────────────────────────────────────
  // cfg: {dailyCalls, monthlyCalls, dailyTokens, monthlyTokens, ctxChars}
  // 0 = 不限（默认不限，用户在设置里设了就是硬上限，超限直接拦调用）。
  function budgetCfg() {
    var c = lsGet('pent_budget_cfg') || {};
    function n(v, d) { v = parseInt(v, 10); return isFinite(v) && v >= 0 ? v : d; }
    return {
      dailyCalls: n(c.dailyCalls, 0),
      monthlyCalls: n(c.monthlyCalls, 0),
      dailyTokens: n(c.dailyTokens, 0),
      monthlyTokens: n(c.monthlyTokens, 0),
      ctxChars: Math.max(4000, n(c.ctxChars, 24000) || 24000)
    };
  }
  function setBudgetCfg(patch) {
    var c = Object.assign(budgetCfg(), patch || {});
    lsSet('pent_budget_cfg', c);
    return c;
  }
  function dayKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function usage(now) {
    var u = lsGet('pent_budget_usage') || {};
    var dk = dayKey(now), mk = dk.slice(0, 7);
    if (u.day !== dk) { u.day = dk; u.dayCalls = 0; u.dayTokens = 0; }
    if (u.month !== mk) { u.month = mk; u.monthCalls = 0; u.monthTokens = 0; }
    u.dayCalls = u.dayCalls || 0; u.dayTokens = u.dayTokens || 0;
    u.monthCalls = u.monthCalls || 0; u.monthTokens = u.monthTokens || 0;
    return u;
  }
  // 粗估 token：中文约 1 字 1 token、英文约 4 字 1 token，取 chars/2 偏保守
  function estTokens(text) {
    var s = typeof text === 'string' ? text : JSON.stringify(text || '');
    return Math.ceil(s.length / 2);
  }
  function msgsTokens(messages) {
    var t = 0;
    (messages || []).forEach(function (m) {
      t += estTokens(typeof m.content === 'string' ? m.content : JSON.stringify(m.content || ''));
    });
    return t;
  }
  // 返回 null=放行；{reason}=超限拦截。estIn 为本次预估输入 token。
  function budgetCheck(estIn, now) {
    var c = budgetCfg(), u = usage(now);
    if (c.dailyCalls && u.dayCalls >= c.dailyCalls)
      return { reason: '今日调用已达硬上限 ' + c.dailyCalls + ' 次（设置 → Token 预算可改）' };
    if (c.monthlyCalls && u.monthCalls >= c.monthlyCalls)
      return { reason: '本月调用已达硬上限 ' + c.monthlyCalls + ' 次（设置 → Token 预算可改）' };
    if (c.dailyTokens && u.dayTokens + (estIn || 0) > c.dailyTokens)
      return { reason: '今日 Token 预算将超限（已用约 ' + u.dayTokens + ' / ' + c.dailyTokens + '）' };
    if (c.monthlyTokens && u.monthTokens + (estIn || 0) > c.monthlyTokens)
      return { reason: '本月 Token 预算将超限（已用约 ' + u.monthTokens + ' / ' + c.monthlyTokens + '）' };
    return null;
  }
  function budgetRecord(tokens, now) {
    var u = usage(now);
    u.dayCalls++; u.monthCalls++;
    u.dayTokens += Math.max(0, tokens | 0);
    u.monthTokens += Math.max(0, tokens | 0);
    lsSet('pent_budget_usage', u);
    return u;
  }
  function budgetAddOutput(text, now) {
    var u = usage(now);
    var t = estTokens(text || '');
    u.dayTokens += t; u.monthTokens += t;
    lsSet('pent_budget_usage', u);
    return u;
  }


  // ── 各互动处上下文上限（用户可调，自己决定 token 花多少）──────────
  // 默认值 = 原硬编码上限；条数类填 0 = 不带该上下文；字数类有下限防填坏。
  var CTX_DEFAULTS = {
    chatMsgs: 50,      // 聊天带最近消息条数
    coreMem: 40,       // 核心档案注入条数
    moments: 8,        // 聊天提示带朋友圈条数
    diary: 3,          // 聊天提示带日记篇数
    forumPosts: 5,     // 聊天提示带论坛帖数
    forumReplies: 8,   // 论坛回帖带已有回复条数
    smsMsgs: 30,       // 短信上下文条数
    groupHist: 8,      // 群聊带历史条数
    groupMemMsgs: 6,   // 聊天带群聊动态条数
    callHist: 16,      // 通话带历史条数
    callSummaries: 3,  // 聊天带最近通话摘要通数
    momentsGen: 6,     // 生成朋友圈参考聊天条数
    diaryGen: 40,      // 写日记参考聊天条数
    checkChars: 6000,  // 查手机拼装字数上限
    extractChars: 12000 // 记忆提炼拼装字数上限
  };
  var CTX_RANGES = {
    chatMsgs: [0, 500], coreMem: [0, 200], moments: [0, 50], diary: [0, 20],
    forumPosts: [0, 30], forumReplies: [0, 50], smsMsgs: [0, 200],
    groupHist: [0, 100], groupMemMsgs: [0, 50], callHist: [0, 100], callSummaries: [0, 10],
    momentsGen: [0, 50], diaryGen: [0, 200],
    checkChars: [500, 60000], extractChars: [1000, 60000]
  };
  function ctxCfg() {
    var c = lsGet('pent_ctx_cfg') || {}, out = {};
    Object.keys(CTX_DEFAULTS).forEach(function (k) {
      var v = parseInt(c[k], 10);
      if (!isFinite(v)) v = CTX_DEFAULTS[k];
      var r = CTX_RANGES[k];
      out[k] = Math.max(r[0], Math.min(r[1], v));
    });
    return out;
  }
  function setCtxCfg(patch) {
    var c = Object.assign(ctxCfg(), patch || {});
    lsSet('pent_ctx_cfg', c);
    return ctxCfg();
  }
  // 取尾部 n 条；n<=0 返回空（slice(-0) 会返回全部，是坑）
  function ptail(arr, n) {
    arr = Array.isArray(arr) ? arr : [];
    n = parseInt(n, 10);
    if (!isFinite(n) || n <= 0) return [];
    return arr.slice(-n);
  }

  // ── 上下文压缩 ────────────────────────────────────────────────
  // 超过 cap 字符：保留 system + 最近消息，中间抽取式摘要成一条 system 备注；
  // 单条超长消息保留头尾。永不改原数组。
  function compressText(s, cap) {
    s = String(s || '');
    if (s.length <= cap) return s;
    var head = Math.floor(cap * 0.6), tail = cap - head - 40;
    return s.slice(0, head) + '\n…[中间省略 ' + (s.length - head - tail) + ' 字，已压缩]…\n' + s.slice(s.length - tail);
  }
  function msgText(m) { return typeof m.content === 'string' ? m.content : JSON.stringify(m.content || ''); }
  function compressMessages(messages, cap) {
    cap = cap || budgetCfg().ctxChars;
    var msgs = (messages || []).slice();
    var total = msgs.reduce(function (a, m) { return a + msgText(m).length; }, 0);
    if (total <= cap) return msgs;
    // MCP: keep assistant tool_calls and every matching tool result together.
    // Compress only dialogue before this tool turn; splitting a protocol pair
    // makes OpenAI/Claude/Gemini reject the request or lose the result.
    var firstTool=msgs.findIndex(function(m){return m&&(m.role==='tool'||(m.role==='assistant'&&Array.isArray(m.toolCalls)&&m.toolCalls.length));});
    if(firstTool>=0){
      var start=firstTool;while(start>0&&msgs[start].role!=='user')start--;
      var chain=msgs.slice(start);
      var chainLen=chain.reduce(function(n,m){return n+msgText(m).length},0);
      var prefix=msgs.slice(0,start);
      return compressMessages(prefix,Math.max(2000,cap-chainLen)).concat(chain);
    }
    var systems = msgs.filter(function (m) { return m.role === 'system'; });
    var rest = msgs.filter(function (m) { return m.role !== 'system'; });
    var sysLen = systems.reduce(function (a, m) { return a + msgText(m).length; }, 0);
    // 单条超长（查手机/记忆提炼的拼装 prompt）：头尾保留
    if (rest.length <= 2) {
      return systems.concat(rest.map(function (m) {
        var t = msgText(m);
        if (t.length <= cap - sysLen) return m;
        return Object.assign({}, m, { content: compressText(t, Math.max(2000, cap - sysLen)) });
      }));
    }
    var keepBudget = Math.max(3000, Math.floor((cap - sysLen) * 0.65));
    var keep = [], kept = 0;
    for (var i = rest.length - 1; i >= 0; i--) {
      var len = msgText(rest[i]).length;
      if (kept + len > keepBudget && keep.length >= 4) break;
      keep.unshift(rest[i]); kept += len;
    }
    var dropped = rest.slice(0, rest.length - keep.length);
    if (!dropped.length) return msgs;
    var digestBudget = Math.max(800, cap - sysLen - kept - 120);
    var lines = [], used = 0;
    for (var j = 0; j < dropped.length && used < digestBudget; j++) {
      var t2 = msgText(dropped[j]).replace(/\s+/g, ' ').trim();
      if (!t2) continue;
      var line = (dropped[j].role === 'user' ? '她：' : '我：') + t2.slice(0, 80);
      lines.push(line); used += line.length + 1;
    }
    var note = {
      role: 'system',
      content: '【上下文压缩】更早的 ' + dropped.length + ' 条对话已摘要如下（细节以记忆宫殿为准，不要编造没写的事）：\n' + lines.join('\n')
    };
    return systems.concat([note], keep);
  }

  // ── 备份版本迁移 + 校验和 ─────────────────────────────────────
  function checksum(str) {
    var h1 = 0x811c9dc5, h2 = 0x01000193;
    for (var i = 0; i < str.length; i++) {
      h1 = Math.imul(h1 ^ str.charCodeAt(i), 0x01000193) >>> 0;
      h2 = (Math.imul(h2, 31) + str.charCodeAt(i)) >>> 0;
    }
    return h1.toString(16) + '-' + h2.toString(16) + '-' + str.length;
  }
  function backupChecksum(data) {
    return checksum(JSON.stringify({ ls: data.ls || {}, idb: data.idb || {} }));
  }
  // 旧版备份 → 当前 schema。返回 {data, notes}；不支持的版本抛错。
  function migrateBackup(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('无效备份文件');
    var data = JSON.parse(JSON.stringify(input));
    var notes = [];
    var v = data.v === undefined ? 1 : data.v;
    if (v !== 1 && v !== 2 && v !== 3) throw new Error('不支持的备份版本：' + v + '（请升级 App 后再导入）');
    if (!data.ls || typeof data.ls !== 'object' || Array.isArray(data.ls)) data.ls = {};
    if (!data.idb || typeof data.idb !== 'object' || Array.isArray(data.idb)) data.idb = {};
    if (v === 1) notes.push('v1 旧备份已迁移到 v' + BACKUP_SCHEMA);
    if (v === 2) notes.push('v2 备份已迁移到 v' + BACKUP_SCHEMA);
    // 先验校验和(对原始内容), 再剥离: 剥完再验会把旧备份误判损坏
    if (data.checksum && data.checksum !== backupChecksum(data))
      throw new Error('备份校验和不匹配，文件可能损坏或被改过，已拒绝导入');
    // 迁移清洗：AI 小手机密码任何版本都不许随备份进来
    Object.keys(data.ls).forEach(function (k) {
      if (k.indexOf('pent_aiphone_lock_') === 0) { delete data.ls[k]; notes.push('已剥离 AI 小手机密码键'); }
      if (k.indexOf('pent_memvec_') === 0 && k !== 'pent_memvec_cfg') { delete data.ls[k]; notes.push('已剥离向量缓存（可重建）'); }
    });
    Object.keys(data.idb).forEach(function (k) {
      var val = data.idb[k];
      if (k.indexOf('pent_revphone_') === 0 && val && typeof val === 'object' && val.lock) {
        if (val.lock.pin || val.lock.hint) notes.push('已剥离 AI 小手机 lock.pin/hint');
        delete val.lock.pin; delete val.lock.hint;
      }
    });
    // 第5+6步: 备份不带 Key。旧备份里的渠道/MCP/向量/生图/语音 Key
    // 一律剥离不导入, 换机后重新填(安卓版填完进系统密钥库)。
    if (typeof PKeyVault !== 'undefined' && PKeyVault.stripBackupSecrets) {
      var _strip = PKeyVault.stripBackupSecrets(data);
      data = _strip.data;
      if (_strip.stripped.length) {
        notes.push('已剥离备份里的密钥（' + _strip.stripped.join('、') + '），导入后请重新填 Key');
      }
    }
    data.v = BACKUP_SCHEMA;
    data.schema = BACKUP_SCHEMA;
    data.app = data.app || 'p-ent-phone';
    return { data: data, notes: notes, fromVersion: v };
  }
  function stampBackup(data) {
    data.v = BACKUP_SCHEMA;
    data.schema = BACKUP_SCHEMA;
    data.app = 'p-ent-phone';
    data.appVersion = APP_VERSION;
    data.t = data.t || Date.now();
    data.counts = {
      ls: Object.keys(data.ls || {}).length,
      idb: Object.keys(data.idb || {}).length
    };
    data.checksum = backupChecksum(data);
    return data;
  }

  global.phard = {
    APP_VERSION: APP_VERSION,
    BACKUP_SCHEMA: BACKUP_SCHEMA,
    budgetCfg: budgetCfg, setBudgetCfg: setBudgetCfg,
    usage: usage, estTokens: estTokens, msgsTokens: msgsTokens,
    budgetCheck: budgetCheck, budgetRecord: budgetRecord, budgetAddOutput: budgetAddOutput,
    compressText: compressText, compressMessages: compressMessages,
    ctxCfg: ctxCfg, setCtxCfg: setCtxCfg, CTX_DEFAULTS: CTX_DEFAULTS, ptail: ptail,
    checksum: checksum, backupChecksum: backupChecksum,
    migrateBackup: migrateBackup, stampBackup: stampBackup
  };
  // 设置页内联 handler 用
  global.pctx = function (key) { return ctxCfg()[key]; };
  global.ptail = ptail;
  global.phardSetCtx = function (key, val) {
    var patch = {}; patch[key] = parseInt(val, 10);
    var c = setCtxCfg(patch);
    if (typeof invalidatePromptCache === 'function') invalidatePromptCache();
    if (typeof psmsUpdateAllContext === 'function') psmsUpdateAllContext();
    if (typeof showToast === 'function') showToast(PI18n.t("74f77949633cbf") + key + ' = ' + c[key] + PI18n.t("764a44db32a2b7") + CTX_DEFAULTS[key] + '）');
    return c[key];
  };
  global.phardSetBudget = function (key, val) {
    var patch = {}; patch[key] = parseInt(val, 10) || 0;
    setBudgetCfg(patch);
    if (typeof showToast === 'function') showToast(PI18n.t("85be2213c75f84"));
  };
})(typeof window !== 'undefined' ? window : globalThis);
