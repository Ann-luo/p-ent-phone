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
      localStorage.setItem(key, value); return true;
    },
    remove: function (key) {
      try { localStorage.removeItem(key); } catch (e) {}
    },
    getJSON: function (key, fallback) {
      try {
        var v = localStorage.getItem(key);
        if (v === null || v === undefined) return fallback;
        return JSON.parse(v);
      } catch (e) { return fallback; }
    },
    setJSON: function (key, value) {
      localStorage.setItem(key, JSON.stringify(value)); return true;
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

  window.PStore = { ls: ls, idb: idb };
})();
