// ===== js/core/store.js — 状态层: 统一数据存取封装 (阶段2) =====
// 全 App 唯一数据入口。底层仍是原来的 localStorage 键名与
// IndexedDB(pent_db_v1 / store 'data' / {key,value}), 旧数据原地兼容,
// 不改键名、不搬数据。各 App 不再直接碰 localStorage / indexedDB。
//   PStore.ls.getRaw/setRaw/remove   原始字符串 (与旧 getItem 等价)
//   PStore.ls.getJSON(key, fallback) 解析失败/缺失返回 fallback
//   PStore.ls.setJSON(key, value)
//   PStore.ls.keys(prefix)           列键 (备份/清理用)
//   PStore.idb.get/put/delete/all    Promise, 大数据 (聊天/照片/文件…)
(function () {
  'use strict';

  // ── localStorage ──────────────────────────────────────────────
  var ls = {
    getRaw: function (key) {
      try { return localStorage.getItem(key); } catch (e) { return null; }
    },
    // 注意: 配额超限时抛错 (与旧 setItem 一致, 壁纸靠它走 IDB 兜底)
    setRaw: function (key, value) {
      localStorage.setItem(key, value);
      _dualShadow(key, String(value));
      return true;
    },
    remove: function (key) {
      try { localStorage.removeItem(key); } catch (e) {}
      _dualShadow(key, null);
    },
    getJSON: function (key, fallback) {
      try {
        var v = localStorage.getItem(key);
        if (v === null || v === undefined) return fallback;
        return JSON.parse(v);
      } catch (e) { return fallback; }
    },
    setJSON: function (key, value) {
      var raw = JSON.stringify(value);
      localStorage.setItem(key, raw);
      _dualShadow(key, raw);
      return true;
    },
    keys: function (prefix) {
      var out = [];
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k && (!prefix || k.indexOf(prefix) === 0)) out.push(k);
        }
      } catch (e) {}
      return out;
    }
  };

  // ── IndexedDB ─────────────────────────────────────────────────
  var IDB_NAME = 'pent_db_v1';
  var IDB_STORE = 'data';
  var _db = null;
  var _dbReady = false;
  var _opening = null;

  function idbOpen() {
    if (_db && _dbReady) return Promise.resolve(_db);
    if (_opening) return _opening;
    _opening = new Promise(function (resolve, reject) {
      var req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = function (e) {
        _db = e.target.result;
        _dbReady = true;
        _opening = null;
        // 连接被关闭/版本变更时丢弃缓存，下次重新打开，避免拿着死连接写
        _db.onclose = function () { _db = null; _dbReady = false; };
        _db.onversionchange = function () {
          try { _db.close(); } catch (err) {}
          _db = null; _dbReady = false;
        };
        resolve(_db);
      };
      req.onerror = function (e) {
        _opening = null;
        console.error('IDB open error', e.target.error);
        reject(e.target.error || new Error('IndexedDB 打开失败'));
      };
      req.onblocked = function () {
        _opening = null;
        reject(new Error('IndexedDB 被其他页面占用，暂时打不开'));
      };
    });
    return _opening;
  }

  var idb = {
    NAME: IDB_NAME,
    STORE: IDB_STORE,
    open: idbOpen,
    // 键不存在 -> resolve(undefined)；读取出错 -> reject。两者绝不能混：
    // 把读失败当空数据，紧接着的 save 就会把真数据覆盖成空。
    get: function (key) {
      return idbOpen().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(IDB_STORE, 'readonly');
          var req = tx.objectStore(IDB_STORE).get(key);
          req.onsuccess = function () {
            resolve(req.result ? req.result.value : undefined);
          };
          req.onerror = function () { reject(req.error || new Error('IndexedDB 读取失败: ' + key)); };
          tx.onabort = function () { reject(tx.error || new Error('IndexedDB 读取中断: ' + key)); };
        });
      });
    },
    // 等事务 oncomplete 才 resolve（request success 不等于落盘，
    // 事务随后 abort 时数据并没写进去）；失败 reject 给调用方提示。
    put: function (key, value) {
      return idbOpen().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).put({ key: key, value: value });
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { reject(tx.error || new Error('IndexedDB 写入失败: ' + key)); };
          tx.onabort = function () { reject(tx.error || new Error('IndexedDB 写入中断: ' + key)); };
        });
      });
    },
    // 多键单事务写入（备份恢复/整表保存用）：要么全进，要么全不进。
    // entries: [[key, value], ...] 或 [{key, value}, ...]
    putMany: function (entries) {
      entries = entries || [];
      if (!entries.length) return Promise.resolve(0);
      return idbOpen().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(IDB_STORE, 'readwrite');
          var store = tx.objectStore(IDB_STORE);
          entries.forEach(function (en) {
            if (Array.isArray(en)) store.put({ key: en[0], value: en[1] });
            else store.put({ key: en.key, value: en.value });
          });
          tx.oncomplete = function () { resolve(entries.length); };
          tx.onerror = function () { reject(tx.error || new Error('IndexedDB 批量写入失败')); };
          tx.onabort = function () { reject(tx.error || new Error('IndexedDB 批量写入中断')); };
        });
      });
    },
    deleteMany: function (keys) {
      keys = keys || [];
      if (!keys.length) return Promise.resolve(0);
      return idbOpen().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(IDB_STORE, 'readwrite');
          var store = tx.objectStore(IDB_STORE);
          keys.forEach(function (k) { store.delete(k); });
          tx.oncomplete = function () { resolve(keys.length); };
          tx.onerror = function () { reject(tx.error || new Error('IndexedDB 批量删除失败')); };
          tx.onabort = function () { reject(tx.error || new Error('IndexedDB 批量删除中断')); };
        });
      });
    },
    delete: function (key) {
      return idbOpen().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).delete(key);
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { reject(tx.error || new Error('IndexedDB 删除失败: ' + key)); };
          tx.onabort = function () { reject(tx.error || new Error('IndexedDB 删除中断: ' + key)); };
        });
      });
    },
    // 全部条目 [{key,value}, …] (备份导出用)
    all: function () {
      return idbOpen().then(function (db) {
        return new Promise(function (resolve, reject) {
          var req = db.transaction(IDB_STORE, 'readonly')
                      .objectStore(IDB_STORE).getAll();
          req.onsuccess = function () { resolve(req.result || []); };
          req.onerror = function () { reject(req.error || new Error('IndexedDB 读取全部失败')); };
        });
      });
    }
  };

  // ── 重构第3+4步: IndexedDB 双写影子 + 核心数据分批迁移 ─────────
  // 第3步小样本(设置/日记类小数据)先行, 第4步扩到核心 ls 数据分批回填:
  //   A 设置/主题/应用状态  B 日常小数据  C 记忆宫殿/世界书/群聊/小屋等核心
  // 原则: localStorage 仍是主读路径(功能/键名不变), IDB 存影子副本
  // dual:<key>={raw,hash,ts} / 删除墓碑 {deleted:true,ts}; 启动对账:
  // ls 有影子缺/旧 -> 补影子(ls 赢); ls 缺影子有 -> 从影子恢复 ls;
  // 墓碑不复活。IDB 写失败绝不影响 ls 主写。开关默认开, 可关(关=停双写
  // 与对账, 影子保留; 再开时先按现状回填不恢复, 防删掉的被复活)。
  // 不迁: 含 Key 的配置(mcp/memvec/imgapi, 等第6步密钥库)、锁相关、
  // 壁纸/照片大图(已有 IDB 兜底)、向量库、备份标记。
  var DUAL_CFG_KEY = 'pent_dualwrite_cfg';
  var DUAL_STATUS_KEY = 'pent_dualwrite_status';
  var DUAL_BATCHES = [
    { name: 'A设置', exact: ['pent_theme', 'pent_motto', 'pent_diary_view', 'pent_app_order', 'pent_dock', 'pent_folders', 'pent_removed', 'pent_ai_app_meta', 'pent_seen_version', 'pent_wx_city', 'pent_multi_msg', 'pent_mirror_typing', 'pent_automem_cfg', 'pent_budget_cfg', 'pent_ctx_cfg', 'pent_enhance_cfg', 'pent_forum_cfg', 'pent_sms_cfg', 'pent_steal_cfg', 'pent_update_cfg', 'pent_moodwx_cfg', 'pent_chk_cfg', 'pent_music_mode'], prefix: [] },
    { name: 'B日常', exact: ['pent_memos', 'pent_note', 'pent_alarms', 'pent_anniversaries', 'pent_places', 'pent_wallet', 'pent_calls', 'pent_notifs', 'pent_calc_hist', 'pent_chk_log', 'pent_cn', 'pent_map_q', 'pent_music', 'pent_listen_together', 'pent_counterpart_chat', 'pent_sms_lastread', 'pent_budget_usage'], prefix: ['pent_sms_lastread_'] },
    { name: 'C核心', exact: ['pent_tavern_books', 'pent_tavern_bind', 'pent_groups'], prefix: ['pent_mem3_', 'pent_group_', 'pent_cottage_', 'pent_pet_', 'pent_life_', 'pent_play2_', 'pent_revphone_', 'pent_counterpart_', 'pent_aiphone_theme_'] }
  ];
  var DUAL_EXCLUDE_PREFIX = ['pent_mem3_extract_', 'pent_mem3_migrated_', 'pent_mem4_', 'pent_memvec', 'pent_mcp', 'pent_imgapi', 'pent_wholelock', 'pent_applock_', 'pent_aiphone_lock_', 'pent_desklock', 'pent_wp', 'pent_ls_wp', 'pent_photo', 'pent_files', 'pent_backup_', 'pent_dualwrite_'];
  function _dualBatchOf(key) {
    if (!key || typeof key !== 'string') return null;
    for (var i = 0; i < DUAL_EXCLUDE_PREFIX.length; i++) {
      if (key.indexOf(DUAL_EXCLUDE_PREFIX[i]) === 0) return null;
    }
    for (var b = 0; b < DUAL_BATCHES.length; b++) {
      if (DUAL_BATCHES[b].exact.indexOf(key) >= 0) return DUAL_BATCHES[b].name;
      for (var p = 0; p < DUAL_BATCHES[b].prefix.length; p++) {
        if (key.indexOf(DUAL_BATCHES[b].prefix[p]) === 0) return DUAL_BATCHES[b].name;
      }
    }
    return null;
  }
  function _dualEnabled() {
    try {
      var raw = localStorage.getItem(DUAL_CFG_KEY);
      if (!raw) return true;
      var cfg = JSON.parse(raw);
      return !cfg || cfg.on !== false;
    } catch (e) { return true; }
  }
  function _dualHash(s) {
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(16) + ':' + s.length;
  }
  var _dualPending = [];
  function _dualTrack(p) {
    _dualPending.push(p);
    p.then(function () {
      var i = _dualPending.indexOf(p); if (i >= 0) _dualPending.splice(i, 1);
    }, function () {
      var i = _dualPending.indexOf(p); if (i >= 0) _dualPending.splice(i, 1);
    });
    return p;
  }
  // ls 主写成功后异步影子写; raw=null 表示删除(墓碑)。失败静默, 对账自愈。
  function _dualShadow(key, raw) {
    try {
      if (!_dualBatchOf(key) || !_dualEnabled()) return;
      var entry = raw === null
        ? { deleted: true, ts: Date.now() }
        : { raw: raw, hash: _dualHash(raw), ts: Date.now() };
      _dualTrack(idb.put('dual:' + key, entry).catch(function () {}));
    } catch (e) {}
  }
  function _dualSaveStatus(st) {
    try { localStorage.setItem(DUAL_STATUS_KEY, JSON.stringify(st)); } catch (e) {}
  }
  // 对账+回填。opts.restore=false 时 ls 缺失只写墓碑不恢复(手动再开开关用)。
  function _dualReconcile(opts) {
    opts = opts || {};
    var restore = opts.restore !== false;
    if (!_dualEnabled()) return Promise.resolve({ on: false, skipped: true });
    var counts = { ok: 0, reshadowed: 0, restored: 0, absent: 0, errors: 0 };
    var batches = {};
    return idb.all().then(function (entries) {
      var shadows = {};
      (entries || []).forEach(function (en) {
        if (en && typeof en.key === 'string' && en.key.indexOf('dual:') === 0) {
          shadows[en.key.slice(5)] = en.value;
        }
      });
      var keys = {};
      ls.keys('pent_').forEach(function (k) { if (_dualBatchOf(k)) keys[k] = 1; });
      Object.keys(shadows).forEach(function (k) { if (_dualBatchOf(k)) keys[k] = 1; });
      var jobs = Object.keys(keys).map(function (key) {
        var batch = _dualBatchOf(key);
        if (!batches[batch]) batches[batch] = { ok: 0, reshadowed: 0, restored: 0, absent: 0, errors: 0 };
        var bc = batches[batch];
        var lsRaw = null;
        try { lsRaw = localStorage.getItem(key); } catch (e) {}
        var sh = shadows[key];
        if (lsRaw !== null) {
          if (sh && !sh.deleted && sh.raw === lsRaw) { counts.ok++; bc.ok++; return null; }
          return idb.put('dual:' + key, { raw: lsRaw, hash: _dualHash(lsRaw), ts: Date.now() })
            .then(function () { counts.reshadowed++; bc.reshadowed++; })
            .catch(function () { counts.errors++; bc.errors++; });
        }
        if (sh && !sh.deleted && typeof sh.raw === 'string') {
          if (!restore) {
            return idb.put('dual:' + key, { deleted: true, ts: Date.now() })
              .then(function () { counts.absent++; bc.absent++; })
              .catch(function () { counts.errors++; bc.errors++; });
          }
          try {
            // 恢复前复查: 对账期间用户刚写了新值就别拿旧影子盖掉
            if (localStorage.getItem(key) !== null) { counts.ok++; bc.ok++; return null; }
            localStorage.setItem(key, sh.raw);
            counts.restored++; bc.restored++;
          } catch (e) { counts.errors++; bc.errors++; }
          return null;
        }
        counts.absent++; bc.absent++;
        return null;
      });
      return Promise.all(jobs).then(function () {
        var st = { at: Date.now(), on: true, counts: counts, batches: batches };
        _dualSaveStatus(st);
        return st;
      });
    }).catch(function (e) {
      // IDB 整体不可用: ls 主数据原样不动, 只记状态
      var st = { at: Date.now(), on: true, error: String((e && e.message) || e), counts: counts, batches: batches };
      _dualSaveStatus(st);
      return st;
    });
  }
  var dual = {
    BATCHES: DUAL_BATCHES.map(function (b) { return b.name; }),
    batchOf: _dualBatchOf,
    enabled: _dualEnabled,
    setEnabled: function (on) {
      try { localStorage.setItem(DUAL_CFG_KEY, JSON.stringify({ on: !!on })); } catch (e) {}
      if (on) return _dualReconcile({ restore: false });
      var st = { at: Date.now(), on: false };
      _dualSaveStatus(st);
      return Promise.resolve(st);
    },
    reconcile: function () { return _dualReconcile({ restore: true }); },
    flush: function () { return Promise.all(_dualPending.slice()); },
    status: function () {
      try {
        var raw = localStorage.getItem(DUAL_STATUS_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) { return null; }
    }
  };
  // 启动延迟对账(不挡解锁/首屏); 强杀后重开靠这轮自愈/恢复
  try {
    if (typeof document !== 'undefined' && document.addEventListener) {
      var _dualBoot = function () { setTimeout(function () { _dualReconcile({ restore: true }); }, 1200); };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _dualBoot);
      else _dualBoot();
    }
  } catch (e) {}

  window.PStore = { ls: ls, idb: idb, dual: dual };
})();
