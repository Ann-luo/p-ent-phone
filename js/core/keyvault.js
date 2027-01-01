// ===== js/core/keyvault.js — 重构第5+6步: 备份加密 + Key 系统密钥库 =====
// 第6步: 安卓版 Key 不再明文落 localStorage/IndexedDB, 改走系统
// Keystore(AES-GCM, 原生桥 PentNative.keystore*); 内存里仍持有明文供
// 同步发请求, 落盘的配置里 Key 字段清空。HTML/浏览器版没有系统
// 密钥库: available()=false, 调用方保留旧的本机明文存储, 帮助里明说
// 别在公用电脑填 Key。密钥库失效(卸载重装/系统重置后读不出来)时
// 说人话提示重新填, 聊天/记忆不受影响。
// 第5步: 备份可选密码加密(WebCrypto PBKDF2-SHA256 + AES-GCM);
// 不设密码 = 普通明文备份(兼容旧版导入); 错密码/篡改在解密阶段
// 就被 GCM 认证拦下, 绝不写一半。备份一律不带 Key(导出剥离、
// 导入旧备份也剥离), 换机后重新填 Key。
(function () {
  'use strict';
  var global = typeof window !== 'undefined' ? window : globalThis;

  // ── 系统密钥库桥 ──────────────────────────────────────────────
  var _cache = {};        // name -> 明文(仅内存)
  var _broken = false;    // 密钥库读失败(失效), 只提示一次
  var _brokenNotified = false;

  function _native() {
    try {
      return (typeof PentNative !== 'undefined' && PentNative &&
        typeof PentNative.keystoreGet === 'function') ? PentNative : null;
    } catch (e) { return null; }
  }
  function _token() {
    try { return global.__pentBridgeToken || ''; } catch (e) { return ''; }
  }
  function available() { return !!_native(); }
  function broken() { return _broken; }
  // token 已确认注入: 只有这时才允许删密钥库条目(防启动期没读到就误删)
  function tokenReady() { return !!_native() && !!_token(); }

  function _notifyBroken() {
    if (_brokenNotified) return;
    _brokenNotified = true;
    var msg = '系统密钥库里的 Key 读不出来了（可能卸载重装过或系统重置过）。' +
      '聊天和记忆都还在，去设置里重新填一次 Key 就能继续用。';
    try {
      if (typeof pnotify === 'function') pnotify({ title: PI18n.t("86ee1c0cd9886e"), text: msg, icon: '🔑' });
      else if (typeof showToast === 'function') showToast('🔑 ' + msg);
    } catch (e) {}
  }

  // 桥 token 由原生在页面加载完成后注入; 启动期等它就绪(最多 ~3 秒)。
  var _readyPromise = null;
  function ready() {
    if (!_native()) return Promise.resolve(false);
    if (_token()) return Promise.resolve(true);
    if (_readyPromise) return _readyPromise;
    _readyPromise = new Promise(function (resolve) {
      var n = 0;
      var iv = setInterval(function () {
        n++;
        if (_token()) { clearInterval(iv); resolve(true); }
        else if (n >= 60) { clearInterval(iv); _readyPromise = null; resolve(false); }
      }, 50);
    });
    return _readyPromise;
  }

  // 同步读(内存缓存优先)。无桥/无 token/不存在 -> ''。
  // 密钥库失效 -> '' + broken 标记 + 人话提示(只弹一次)。
  function get(name) {
    if (Object.prototype.hasOwnProperty.call(_cache, name)) return _cache[name];
    var nat = _native();
    if (!nat || !_token()) return '';
    var r;
    try { r = nat.keystoreGet(_token(), name); }
    catch (e) { r = 'ERR:' + ((e && e.message) || e); }
    if (typeof r === 'string' && r.indexOf('OK:') === 0) {
      _cache[name] = r.slice(3);
      return _cache[name];
    }
    if (r === 'EMPTY') { _cache[name] = ''; return ''; }
    _broken = true;
    _notifyBroken();
    return '';
  }

  // 同步写。成功才更新缓存; 失败返回 false, 调用方保留明文兜底,
  // 绝不先清明文再发现密钥库写不进去。
  function set(name, value) {
    value = String(value == null ? '' : value);
    var nat = _native();
    if (!nat || !_token()) return false;
    try {
      if (!nat.keystorePut(_token(), name, value)) return false;
    } catch (e) { return false; }
    _cache[name] = value;
    return true;
  }

  function remove(name) {
    if (!tokenReady()) return false;
    delete _cache[name];
    var nat = _native();
    if (!nat || !_token()) return false;
    try { return !!nat.keystoreDelete(_token(), name); } catch (e) { return false; }
  }

  // ── 备份剥离 Key ──────────────────────────────────────────────
  // 深拷贝后剥离: 渠道 apiKey / MCP apiKey+headers / 向量 key /
  // 生图 key / 语音 ttsKey+sttKey。返回 {data, stripped:[说明…]}。
  function _stripLsCfg(data, lsKey, fields, label, stripped) {
    var raw = data.ls && data.ls[lsKey];
    if (typeof raw !== 'string') return;
    var obj;
    try { obj = JSON.parse(raw); } catch (e) {
      // 配置损坏解析不了: 整键丢弃, 不把可能含 Key 的原文带进备份
      delete data.ls[lsKey];
      stripped.push(label + '（配置损坏已丢弃）');
      return;
    }
    if (!obj || typeof obj !== 'object') return;
    var hit = false;
    if (Array.isArray(obj.servers)) {
      obj.servers.forEach(function (s) {
        if (!s || typeof s !== 'object') return;
        fields.forEach(function (f) {
          if (s[f]) { s[f] = ''; hit = true; }
        });
      });
    }
    fields.forEach(function (f) {
      if (obj[f]) { obj[f] = ''; hit = true; }
    });
    if (hit) {
      data.ls[lsKey] = JSON.stringify(obj);
      stripped.push(label);
    }
  }
  function stripBackupSecrets(input) {
    var data = JSON.parse(JSON.stringify(input || {}));
    if (!data.ls || typeof data.ls !== 'object') data.ls = {};
    if (!data.idb || typeof data.idb !== 'object') data.idb = {};
    delete data.ls.pent_mcp_history_v1; // local-only tool results may contain private external data
    var stripped = [];
    var gs = data.idb.global_settings;
    if (gs && typeof gs === 'object') {
      var hit = false;
      if (gs.apiKey) { gs.apiKey = ''; hit = true; }
      ['providerConfigs', 'channels', 'providers'].forEach(function (k) {
        if (Array.isArray(gs[k])) gs[k].forEach(function (c) {
          if (c && typeof c === 'object' && c.apiKey) { c.apiKey = ''; hit = true; }
        });
      });
      if (hit) stripped.push('AI 渠道 API Key');
    }
    _stripLsCfg(data, 'pent_mcp_v1', ['apiKey', 'headers'], 'MCP 密钥/请求头', stripped);
    _stripLsCfg(data, 'pent_memvec_cfg', ['key'], '向量检索 Key', stripped);
    _stripLsCfg(data, 'pent_imgapi_cfg', ['key'], '生图 API Key', stripped);
    _stripLsCfg(data, 'pent_enhance_cfg', ['ttsKey', 'sttKey'], '语音 TTS/STT Key', stripped);
    // 兜底: idb 里任何层级的 apiKey/ttsKey/sttKey 字段一律清空
    var deepHit = false;
    (function walk(v, depth) {
      if (!v || typeof v !== 'object' || depth > 24) return;
      if (Array.isArray(v)) { v.forEach(function (x) { walk(x, depth + 1); }); return; }
      Object.keys(v).forEach(function (k) {
        if ((k === 'apiKey' || k === 'ttsKey' || k === 'sttKey') && v[k]) {
          v[k] = ''; deepHit = true;
        } else walk(v[k], depth + 1);
      });
    })(data.idb, 0);
    if (deepHit && stripped.indexOf('AI 渠道 API Key') === -1) stripped.push('其他 API Key');
    return { data: data, stripped: stripped };
  }

  // ── 备份密码加密(WebCrypto) ───────────────────────────────────
  var ENC_ITERATIONS = 210000;
  function _subtle() {
    try {
      return (global.crypto && global.crypto.subtle) ? global.crypto.subtle : null;
    } catch (e) { return null; }
  }
  function cryptoAvailable() { return !!_subtle(); }
  function _b64encode(bytes) {
    var bin = '';
    var CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    }
    return btoa(bin);
  }
  function _b64decode(s) {
    var bin = atob(String(s || ''));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function _deriveKey(password, salt, iterations) {
    var subtle = _subtle();
    return subtle.importKey('raw', new TextEncoder().encode(String(password)),
      'PBKDF2', false, ['deriveKey']).then(function (km) {
      return subtle.deriveKey(
        { name: 'PBKDF2', salt: salt, iterations: iterations, hash: 'SHA-256' },
        km, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  function isEncryptedBackup(obj) {
    return !!(obj && typeof obj === 'object' && obj.encrypted === true &&
      obj.enc && typeof obj.enc === 'object' && typeof obj.enc.data === 'string');
  }
  // 明文备份对象 -> 加密信封对象。密码忘了无法找回(调用方先警告)。
  function encryptBackup(data, password) {
    var subtle = _subtle();
    if (!subtle) return Promise.reject(new Error('当前环境不支持加密（WebCrypto 不可用），请改用普通备份'));
    if (!password) return Promise.reject(new Error('没设密码，不能加密'));
    var salt = global.crypto.getRandomValues(new Uint8Array(16));
    var iv = global.crypto.getRandomValues(new Uint8Array(12));
    var plain = new TextEncoder().encode(JSON.stringify(data));
    return _deriveKey(password, salt, ENC_ITERATIONS).then(function (key) {
      return subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, plain);
    }).then(function (cipher) {
      return {
        app: 'p-ent-phone',
        v: 4,
        encrypted: true,
        t: Date.now(),
        enc: {
          alg: 'AES-GCM-256',
          kdf: 'PBKDF2-SHA256',
          iterations: ENC_ITERATIONS,
          salt: _b64encode(salt),
          iv: _b64encode(iv),
          data: _b64encode(new Uint8Array(cipher))
        }
      };
    });
  }
  // 加密信封 -> 明文备份对象。错密码/篡改一律抛错, 不返回半成品。
  function decryptBackup(envelope, password) {
    var subtle = _subtle();
    if (!subtle) return Promise.reject(new Error('当前环境不支持解密（WebCrypto 不可用），换个浏览器或 App 再导入'));
    if (!isEncryptedBackup(envelope)) return Promise.reject(new Error('这不是加密备份文件'));
    if (!password) return Promise.reject(new Error('这份备份设了密码，请输入密码再导入'));
    var enc = envelope.enc;
    var iterations = Math.floor(Number(enc.iterations) || 0);
    if (enc.alg !== 'AES-GCM-256' || enc.kdf !== 'PBKDF2-SHA256' ||
        iterations < 10000 || iterations > 2000000) {
      return Promise.reject(new Error('加密备份参数不认识，已拒绝导入'));
    }
    var salt, iv, cipher;
    try {
      salt = _b64decode(enc.salt);
      iv = _b64decode(enc.iv);
      cipher = _b64decode(enc.data);
    } catch (e) {
      return Promise.reject(new Error('加密备份已损坏，已拒绝导入'));
    }
    if (salt.length < 8 || salt.length > 64 || iv.length < 8 || iv.length > 32 ||
        !cipher.length || cipher.length > 96 * 1024 * 1024) {
      return Promise.reject(new Error('加密备份已损坏，已拒绝导入'));
    }
    return _deriveKey(password, salt, iterations).then(function (key) {
      return subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, cipher);
    }).then(function (plain) {
      var obj;
      try { obj = JSON.parse(new TextDecoder().decode(plain)); }
      catch (e) { throw new Error('解密出的内容不是有效备份，已拒绝导入'); }
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
        throw new Error('解密出的内容不是有效备份，已拒绝导入');
      }
      return obj;
    }).catch(function (e) {
      if (e && /拒绝导入/.test(e.message || '')) throw e;
      // GCM 认证失败: 错密码或文件被改过, 两种都不能导入
      throw new Error('密码不对，或备份文件被改过/损坏了。已拒绝导入，当前数据没动。');
    });
  }

  // ── 旧明文 Key 一次性迁移进密钥库(ls 侧配置) ─────────────────
  // 只在安卓版(有桥+token)跑; 迁移成功才清 ls 明文, 失败原样保留。
  function _migrateLsCfg(lsKey, fields, vaultPrefix) {
    var raw = null;
    try {
      raw = (typeof PStore !== 'undefined' && PStore.ls)
        ? PStore.ls.getRaw(lsKey) : null;
    } catch (e) {}
    if (!raw) return;
    var obj;
    try { obj = JSON.parse(raw); } catch (e) {
      // 配置损坏解析不了: 整键丢弃, 不把可能含 Key 的原文带进备份
      delete data.ls[lsKey];
      stripped.push(label + '（配置损坏已丢弃）');
      return;
    }
    if (!obj || typeof obj !== 'object') return;
    var changed = false;
    if (Array.isArray(obj.servers)) {
      obj.servers.forEach(function (s) {
        if (!s || typeof s !== 'object' || !s.id) return;
        fields.forEach(function (f) {
          if (s[f] && set(vaultPrefix + s.id + ':' + f, s[f])) {
            s[f] = ''; changed = true;
          }
        });
      });
    }
    fields.forEach(function (f) {
      if (obj[f] && set(vaultPrefix + f, obj[f])) {
        obj[f] = ''; changed = true;
      }
    });
    if (changed) {
      try {
        if (typeof PStore !== 'undefined' && PStore.ls) PStore.ls.setJSON(lsKey, obj);
      } catch (e) {}
    }
  }
  function migrateLegacy() {
    if (!available() || !_token()) return false;
    _migrateLsCfg('pent_mcp_v1', ['apiKey', 'headers'], 'mcp:');
    _migrateLsCfg('pent_memvec_cfg', ['key'], 'memvec:');
    _migrateLsCfg('pent_imgapi_cfg', ['key'], 'imgapi:');
    _migrateLsCfg('pent_enhance_cfg', ['ttsKey', 'sttKey'], 'voice:');
    return true;
  }
  // token 注入晚于脚本执行: 等就绪后自动迁移一次
  try {
    if (available()) ready().then(function (ok) { if (ok) migrateLegacy(); });
  } catch (e) {}

  global.PKeyVault = {
    available: available,
    broken: broken,
    tokenReady: tokenReady,
    ready: ready,
    get: get,
    set: set,
    remove: remove,
    migrateLegacy: migrateLegacy,
    stripBackupSecrets: stripBackupSecrets,
    cryptoAvailable: cryptoAvailable,
    isEncryptedBackup: isEncryptedBackup,
    encryptBackup: encryptBackup,
    decryptBackup: decryptBackup,
    ENC_ITERATIONS: ENC_ITERATIONS
  };
})();
