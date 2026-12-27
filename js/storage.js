// Storage Layer — 兼容垫片 (阶段2): 实现已统一到 js/core/store.js 的 PStore。
// 旧全局名 idbGet/idbPut/idbDelete 保留, 内部全部走 PStore.idb。
function idbGet(key) { return PStore.idb.get(key); }
function idbPut(key, value) { return PStore.idb.put(key, value); }
function idbDelete(key) { return PStore.idb.delete(key); }
