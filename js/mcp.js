// ===== MCP 客户端（AI 用外部工具）=====
// 远程 MCP 服务器（Streamable HTTP / JSON-RPC 2.0）：设置里添加地址+密钥/请求头，
// 拉取工具列表后，主聊天里 AI 可调用工具（循环上限 5 轮），过程界面可见可开关。
// 工具配置是全局的；调用只发生在当前 房间→话题 的对话上下文里，结果不串话题。
// 本地 stdio 服务器在 WebView 里连不了，只支持远程 HTTP(S) 端点。

var PMCP_KEY = 'pent_mcp_v1';
var pmcpState = { enabled: true, showCalls: true, servers: [] };
var _pmcpSessions = {}; // serverId -> Mcp-Session-Id（仅内存，不落盘）
var _pmcpSeq = 0;
var _pmcpInFlight = {}; // 同一工具+同一参数并发去重，防重复副作用
var PMCP_RPC_TIMEOUT_MS = 30000;
var PMCP_CALL_TIMEOUT_MS = 60000;
var PMCP_MAX_RESP_BYTES = 2 * 1024 * 1024;

function pmcpLoad() {
  try {
    var s = PStore.ls.getJSON(PMCP_KEY, null);
    if (s && typeof s === 'object') {
      pmcpState.enabled = s.enabled !== false;
      pmcpState.showCalls = s.showCalls !== false;
      pmcpState.servers = (Array.isArray(s.servers) ? s.servers : [])
        .filter(function (x) { return x && typeof x === 'object' && typeof x.id === 'string'; })
        .slice(0, 20)
        .map(function (x) {
          return {
            id: x.id,
            name: String(x.name || '未命名服务器').slice(0, 80),
            url: String(x.url || '').slice(0, 500),
            apiKey: String(x.apiKey || ''),
            headers: String(x.headers || '').slice(0, 4000),
            enabled: x.enabled !== false,
            protocolVersion: x.protocolVersion ? String(x.protocolVersion).slice(0, 40) : undefined,
            lastError: x.lastError ? String(x.lastError).slice(0, 300) : '',
            tools: (Array.isArray(x.tools) ? x.tools : [])
              .filter(function (t) { return t && typeof t.name === 'string' && t.name; })
              .slice(0, 200)
              .map(function (t) {
                return {
                  name: t.name.slice(0, 120),
                  description: String(t.description || '').slice(0, 1000),
                  inputSchema: (t.inputSchema && typeof t.inputSchema === 'object')
                    ? t.inputSchema : { type: 'object', properties: {} },
                  enabled: t.enabled === true,
                };
              }),
          };
        });
    }
  } catch (e) {}
  _pmcpHydrate();
  return pmcpState;
}
function _pmcpVault() {
  return (typeof PKeyVault !== 'undefined' && PKeyVault.available()) ? PKeyVault : null;
}
function pmcpSave() {
  var v = _pmcpVault();
  if (!v || !v.tokenReady()) {
    // 无密钥库或 token 还没注入: 不动密钥库, 也不拿空值覆盖 ls 旧明文
    if (v && !v.tokenReady()) return;
    try { PStore.ls.setJSON(PMCP_KEY, pmcpState); } catch (e) {}
    return;
  }
  // 第6步: 密钥/请求头进系统密钥库, 落盘副本清空(写失败保留明文兜底)
  var copy = JSON.parse(JSON.stringify(pmcpState));
  copy.servers.forEach(function (srv) {
    ['apiKey', 'headers'].forEach(function (f) {
      if (!srv[f]) v.remove('mcp:' + srv.id + ':' + f);
      else if (v.set('mcp:' + srv.id + ':' + f, srv[f])) srv[f] = '';
    });
  });
  try { PStore.ls.setJSON(PMCP_KEY, copy); } catch (e) {}
}
function _pmcpHydrate() {
  var v = _pmcpVault(); if (!v) return;
  pmcpState.servers.forEach(function (srv) {
    ['apiKey', 'headers'].forEach(function (f) {
      if (!srv[f]) { var k = v.get('mcp:' + srv.id + ':' + f); if (k) srv[f] = k; }
    });
  });
}
function pmcpEsc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function pmcpServer(id) {
  return pmcpState.servers.find(function (x) { return x.id === id; }) || null;
}
// 请求头文本 -> 对象。支持 JSON 对象，或每行「Name: value」。
function pmcpParseHeaders(text) {
  var out = {};
  text = String(text || '').trim();
  if (!text) return out;
  if (text[0] === '{') {
    try {
      var o = JSON.parse(text);
      Object.keys(o).forEach(function (k) { out[k] = String(o[k]); });
      return out;
    } catch (e) { /* 落到逐行解析 */ }
  }
  text.split(/\r?\n/).forEach(function (line) {
    var i = line.indexOf(':');
    if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  });
  return out;
}
function pmcpHeadersFor(srv) {
  var h = { 'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream' };
  var custom = pmcpParseHeaders(srv.headers);
  Object.keys(custom).forEach(function (k) {
    if (/^(host|content-length|connection|transfer-encoding)$/i.test(k)) return;
    h[k] = custom[k];
  });
  var hasAuth = Object.keys(h).some(function (k) { return k.toLowerCase() === 'authorization'; });
  if (srv.apiKey && !hasAuth) h['Authorization'] = 'Bearer ' + srv.apiKey;
  if (_pmcpSessions[srv.id]) h['Mcp-Session-Id'] = _pmcpSessions[srv.id];
  if (srv.protocolVersion) h['MCP-Protocol-Version'] = srv.protocolVersion;
  return h;
}
// 解析 MCP 响应：纯 JSON 或 SSE（data: 行）。返回与请求 id 对应的 JSON-RPC 对象。
function pmcpParseRpc(text, id) {
  text = String(text || '').trim();
  if (!text) return null;
  if (text[0] === '{') { try { return JSON.parse(text); } catch (e) { return null; } }
  var found = null, last = null;
  text.split(/\r?\n/).forEach(function (line) {
    line = line.trim();
    if (line.indexOf('data:') !== 0) return;
    var s = line.slice(5).trim();
    if (!s || s === '[DONE]') return;
    try {
      var o = JSON.parse(s);
      last = o;
      if (id !== undefined && o.id === id) found = o;
    } catch (e) {}
  });
  return found || last;
}
function pmcpValidateUrl(url) {
  var u;
  try { u = new URL(String(url || '')); } catch (e) { return '服务器地址格式不对'; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return '只支持 http/https 地址';
  if (u.username || u.password) return '地址里不要带账号密码，请填到密钥/请求头里';
  return '';
}
async function _pmcpReadCapped(resp) {
  var len = 0;
  try { len = parseInt(resp.headers.get('content-length') || '0', 10) || 0; } catch (e) {}
  if (len > PMCP_MAX_RESP_BYTES) throw new Error('服务器响应过大（>' + Math.round(PMCP_MAX_RESP_BYTES / 1024) + 'KB），已拒绝');
  if (resp.body && resp.body.getReader) {
    var reader = resp.body.getReader();
    var chunks = [], total = 0;
    while (true) {
      var part = await reader.read();
      if (part.done) break;
      total += part.value.length;
      if (total > PMCP_MAX_RESP_BYTES) {
        try { await reader.cancel(); } catch (e) {}
        throw new Error('服务器响应过大（>' + Math.round(PMCP_MAX_RESP_BYTES / 1024) + 'KB），已拒绝');
      }
      chunks.push(part.value);
    }
    var buf = new Uint8Array(total), off = 0;
    chunks.forEach(function (c) { buf.set(c, off); off += c.length; });
    return new TextDecoder('utf-8').decode(buf);
  }
  var text = await resp.text();
  if (text.length > PMCP_MAX_RESP_BYTES) throw new Error('服务器响应过大，已拒绝');
  return text;
}
async function pmcpRpc(srv, method, params, isNotification) {
  var urlErr = pmcpValidateUrl(srv.url);
  if (urlErr) throw new Error(urlErr);
  var id = isNotification ? undefined : (++_pmcpSeq);
  var body = { jsonrpc: '2.0', method: method };
  if (!isNotification) body.id = id;
  if (params !== undefined) body.params = params;
  var timeoutMs = method === 'tools/call' ? PMCP_CALL_TIMEOUT_MS : PMCP_RPC_TIMEOUT_MS;
  var ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  var timer = ac ? setTimeout(function () { try { ac.abort(); } catch (e) {} }, timeoutMs) : null;
  var resp, text;
  try {
    resp = await fetch(srv.url, {
      method: 'POST', headers: pmcpHeadersFor(srv), body: JSON.stringify(body),
      signal: ac ? ac.signal : undefined,
    });
    var sid = null;
    try { sid = resp.headers.get('mcp-session-id') || resp.headers.get('Mcp-Session-Id'); } catch (e) {}
    if (sid) _pmcpSessions[srv.id] = sid;
    text = await _pmcpReadCapped(resp);
  } catch (e) {
    if (e && e.name === 'AbortError') {
      throw new Error('MCP 请求超时（' + Math.round(timeoutMs / 1000) + ' 秒）：' + method);
    }
    throw e;
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (!resp.ok) {
    var rpcErr = pmcpParseRpc(text, id);
    var msg = (rpcErr && rpcErr.error && rpcErr.error.message) || ('HTTP ' + resp.status);
    var err = new Error(msg);
    err.status = resp.status;
    throw err;
  }
  if (isNotification) return null;
  var data = pmcpParseRpc(text, id);
  if (!data) throw new Error('服务器返回了无法解析的响应');
  if (data.error) throw new Error(data.error.message || 'MCP 错误 ' + (data.error.code || ''));
  return data.result;
}
async function pmcpInitialize(srv) {
  var result = await pmcpRpc(srv, 'initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'p-ent-phone', version: '2.4' }
  });
  if (result && result.protocolVersion) srv.protocolVersion = result.protocolVersion;
  try { await pmcpRpc(srv, 'notifications/initialized', {}, true); } catch (e) {}
  return result;
}
// 拉取工具列表：initialize + tools/list（分页 cursor 跟到底）
async function pmcpFetchTools(serverId) {
  var srv = pmcpServer(serverId);
  if (!srv) return { ok: false, error: '服务器不存在' };
  if (!srv.url) return { ok: false, error: '请先填服务器地址' };
  try {
    await pmcpInitialize(srv);
    var tools = [], cursor = null, guard = 0;
    do {
      var r = await pmcpRpc(srv, 'tools/list', cursor ? { cursor: cursor } : {});
      (r && r.tools || []).forEach(function (t) { tools.push(t); });
      cursor = r && r.nextCursor;
    } while (cursor && ++guard < 20);
    var oldEnabled = {};
    (srv.tools || []).forEach(function (t) { oldEnabled[t.name] = t.enabled === true; });
    var newCount = 0;
    srv.tools = tools
      .filter(function (t) { return t && typeof t.name === 'string' && t.name; })
      .slice(0, 200)
      .map(function (t) {
        var isNew = !Object.prototype.hasOwnProperty.call(oldEnabled, t.name);
        if (isNew) newCount++;
        var schema = (t.inputSchema && typeof t.inputSchema === 'object')
          ? t.inputSchema : { type: 'object', properties: {} };
        try {
          if (JSON.stringify(schema).length > 20000) schema = { type: 'object', properties: {} };
        } catch (e) { schema = { type: 'object', properties: {} }; }
        return {
          name: t.name.slice(0, 120),
          description: String(t.description || '').slice(0, 1000),
          inputSchema: schema,
          // 新工具默认关闭：工具可能有副作用（发消息/删数据等），
          // 必须由用户在设置里逐个确认开启；已开启过的保持原状态。
          enabled: isNew ? false : oldEnabled[t.name]
        };
      });
    srv.lastError = '';
    pmcpSave();
    return { ok: true, count: srv.tools.length, newCount: newCount };
  } catch (e) {
    srv.lastError = e.message || '连接失败';
    pmcpSave();
    return { ok: false, error: srv.lastError };
  }
}
// 工具名加服务器前缀防重名：mcp__<服务器序号>__<工具名>（模型侧只认 [a-zA-Z0-9_-]）
function pmcpToolAlias(srvIdx, toolName, toolIdx) {
  // 带工具序号：a.b 与 a_b 清洗后同名也不会撞别名调错工具
  return 'mcp__' + srvIdx + '_' + (toolIdx || 0) + '__' +
    String(toolName).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
}
function pmcpEnabledTools() {
  if (!pmcpState.enabled) return [];
  var out = [];
  pmcpState.servers.forEach(function (srv, si) {
    if (srv.enabled === false) return;
    (srv.tools || []).forEach(function (t, ti) {
      if (t.enabled !== true) return;
      out.push({
        name: pmcpToolAlias(si, t.name, ti),
        description: (srv.name ? '[' + srv.name + '] ' : '') + (t.description || t.name),
        inputSchema: t.inputSchema || { type: 'object', properties: {} },
        _serverId: srv.id, _toolName: t.name, _serverName: srv.name || ''
      });
    });
  });
  return out;
}
function pmcpResultText(result) {
  if (!result) return '(无返回)';
  var parts = [];
  (result.content || []).forEach(function (c) {
    if (c.type === 'text') parts.push(c.text || '');
    else if (c.type === 'image') parts.push('[图片]');
    else if (c.type === 'audio') parts.push('[音频]');
    else if (c.type === 'resource') parts.push('[资源 ' + ((c.resource && c.resource.uri) || '') + ']');
    else if (c.type === 'resource_link') parts.push('[链接 ' + (c.uri || '') + ']');
    else parts.push(JSON.stringify(c));
  });
  if (!parts.length && result.structuredContent !== undefined) {
    parts.push(JSON.stringify(result.structuredContent));
  }
  var text = parts.join('\n') || '(空结果)';
  if (result.isError) text = '工具报错：' + text;
  if (text.length > 8000) text = text.slice(0, 8000) + '\n…(结果过长已截断)';
  return text;
}
async function pmcpCallTool(aliasName, args) {
  var tools = pmcpEnabledTools();
  var t = tools.find(function (x) { return x.name === aliasName; });
  if (!t) throw new Error('工具不存在或未启用：' + aliasName);
  var srv = pmcpServer(t._serverId);
  if (!srv) throw new Error('服务器不存在');
  var argsKey = '';
  try { argsKey = JSON.stringify(args || {}); } catch (e) { argsKey = String(args); }
  if (argsKey.length > 20000) throw new Error('工具参数过大，已拒绝');
  // 并发重复调用（同服务器+同工具+同参数）共享同一次执行，防重复副作用
  var flightKey = srv.id + '|' + t._toolName + '|' + argsKey;
  if (_pmcpInFlight[flightKey]) return _pmcpInFlight[flightKey];
  var run = (async function () {
    try {
      var result = await pmcpRpc(srv, 'tools/call', { name: t._toolName, arguments: args || {} });
      return { text: pmcpResultText(result), serverName: t._serverName, toolName: t._toolName };
    } catch (e) {
      // 仅会话失效（HTTP 404，按 MCP 规范请求未被处理）才重新 initialize 重试一次；
      // 其他失败不自动重试——工具可能已执行，重复调用会造成重复副作用。
      if (e && e.status === 404) {
        delete _pmcpSessions[srv.id];
        await pmcpInitialize(srv);
        var r2 = await pmcpRpc(srv, 'tools/call', { name: t._toolName, arguments: args || {} });
        return { text: pmcpResultText(r2), serverName: t._serverName, toolName: t._toolName };
      }
      throw e;
    }
  })();
  _pmcpInFlight[flightKey] = run;
  try { return await run; }
  finally { if (_pmcpInFlight[flightKey] === run) delete _pmcpInFlight[flightKey]; }
}
// ── 调用过程界面（聊天区小条，可开关；只显示在当前话题视图）──
function pmcpShowToolEvent(label, detail, state) {
  if (!pmcpState.showCalls) return null;
  var box = document.getElementById('messages');
  if (!box) return null;
  var el = document.createElement('div');
  el.className = 'pmcp-tool-event';
  el.style.cssText = 'align-self:center;max-width:88%;margin:6px auto;padding:7px 12px;border-radius:12px;' +
    'background:var(--cream-card,#fff);border:1px dashed var(--line,#ccc);color:var(--ink-soft,#666);' +
    'font-size:12px;line-height:1.5;word-break:break-all;text-align:left';
  el.innerHTML = '<div>' + (state === 'error' ? '⚠️' : state === 'done' ? '✅' : '🔧') + ' ' +
    pmcpEsc(label) + '</div>' +
    (detail ? '<div style="opacity:.75;white-space:pre-wrap">' + pmcpEsc(detail) + '</div>' : '');
  box.appendChild(el);
  if (typeof scrollChatToBottom === 'function') scrollChatToBottom();
  return el;
}
function pmcpUpdateToolEvent(el, label, detail, state) {
  if (!el) return;
  el.innerHTML = '<div>' + (state === 'error' ? '⚠️' : state === 'done' ? '✅' : '🔧') + ' ' +
    pmcpEsc(label) + '</div>' +
    (detail ? '<div style="opacity:.75;white-space:pre-wrap">' + pmcpEsc(detail) + '</div>' : '');
  if (typeof scrollChatToBottom === 'function') scrollChatToBottom();
}

// ── 设置页：MCP 工具管理 ──
var _pmcpEditId = null;
function prMcpManager(editId) {
  var el = document.getElementById('paSettingsB'); if (!el) return;
  pmcpLoad();
  if (editId !== undefined) _pmcpEditId = editId;
  var inp = 'width:100%;padding:11px 12px;border-radius:12px;border:1px solid var(--line);background:var(--cream-card);color:var(--ink);font-size:14px;box-sizing:border-box;min-height:44px';
  var lab = 'font-size:13px;color:var(--ink-soft);margin:0 0 5px';
  var h = '';
  h += '<div style="display:flex;align-items:center;padding:0 0 12px;gap:8px"><span onclick="prSettings()" style="cursor:pointer;font-size:22px;min-width:36px">‹</span><span style="font-size:18px;font-weight:600;flex:1">🔌 MCP 工具</span></div>';
  h += '<div style="font-size:12px;color:var(--ink-soft);margin-bottom:14px">添加远程 MCP 服务器后，聊天时 AI 可以调用它的工具（查资料、搜网页等，取决于服务器）。只支持远程 HTTP(S) 地址，本地 stdio 服务器连不了。<b>新拉取的工具默认关闭</b>，请在编辑里逐个确认开启（工具可能有发消息、改数据等副作用）。</div>';
  h += '<label class="list-item" style="cursor:pointer"><span>🧰</span><span style="flex:1">启用 MCP 工具</span>' +
    '<input type="checkbox" id="pmcpEnabled" ' + (pmcpState.enabled ? 'checked' : '') + ' onchange="pmcpToggleGlobal()" style="width:22px;height:22px"></label>';
  h += '<label class="list-item" style="cursor:pointer"><span>👀</span><span style="flex:1">聊天里显示调用过程</span>' +
    '<input type="checkbox" id="pmcpShow" ' + (pmcpState.showCalls ? 'checked' : '') + ' onchange="pmcpToggleGlobal()" style="width:22px;height:22px"></label>';

  pmcpState.servers.forEach(function (srv) {
    var toolCount = (srv.tools || []).length;
    var onCount = (srv.tools || []).filter(function (t) { return t.enabled === true; }).length;
    h += '<div style="border:1px solid var(--line);border-radius:14px;padding:12px;margin:12px 0;background:var(--cream-card)">';
    h += '<div style="display:flex;align-items:center;gap:8px"><span style="flex:1;font-weight:600">' +
      pmcpEsc(srv.name || '未命名服务器') + '</span>' +
      '<label style="font-size:12px;color:var(--ink-soft)">启用 <input type="checkbox" ' +
      (srv.enabled === false ? '' : 'checked') + ' onchange="pmcpToggleServer(\'' + srv.id + '\',this.checked)" style="width:20px;height:20px;vertical-align:middle"></label></div>';
    h += '<div style="font-size:12px;color:var(--ink-soft);word-break:break-all;margin:4px 0">' + pmcpEsc(srv.url || '(未填地址)') + '</div>';
    h += '<div style="font-size:12px;color:var(--ink-soft)">' +
      (toolCount ? ('🧰 ' + onCount + '/' + toolCount + ' 个工具已启用') : '尚未拉取工具') +
      (srv.lastError ? ' · <span style="color:#c0392b">上次失败：' + pmcpEsc(srv.lastError) + '</span>' : '') + '</div>';
    h += '<div style="display:flex;gap:8px;margin-top:10px">' +
      '<button class="pent-btn" style="flex:1" onclick="pmcpFetchUI(\'' + srv.id + '\',this)">🔄 拉取工具</button>' +
      '<button class="pent-btn" style="flex:1" onclick="prMcpManager(\'' + srv.id + '\')">✏️ 编辑</button>' +
      '<button class="pent-btn" style="flex:1;background:transparent;color:#c0392b;box-shadow:none;border:1px solid rgba(192,57,43,.4)" onclick="pmcpDelServer(\'' + srv.id + '\')">🗑️ 删除</button></div>';
    if (_pmcpEditId === srv.id) {
      h += '<div style="margin-top:14px">';
      h += '<div style="margin-bottom:10px"><div style="' + lab + '">名称</div><input id="pmcpName" value="' + pmcpEsc(srv.name) + '" style="' + inp + '"></div>';
      h += '<div style="margin-bottom:10px"><div style="' + lab + '">🌐 服务器地址（Streamable HTTP）</div><input id="pmcpUrl" value="' + pmcpEsc(srv.url) + '" placeholder="https://example.com/mcp" autocapitalize="off" autocorrect="off" style="' + inp + '"></div>';
      h += '<div style="margin-bottom:10px"><div style="' + lab + '">🔑 密钥（可选，按 Bearer 发送）</div><input id="pmcpKey" type="password" value="' + pmcpEsc(srv.apiKey) + '" placeholder="没有可留空" autocapitalize="off" autocorrect="off" style="' + inp + '"></div>';
      h += '<div style="margin-bottom:10px"><div style="' + lab + '">📋 自定义请求头（可选，每行一个 Name: value，或 JSON）</div>' +
        '<textarea id="pmcpHeaders" rows="3" placeholder="X-Api-Key: xxx" autocapitalize="off" autocorrect="off" style="' + inp + ';min-height:70px">' + pmcpEsc(srv.headers) + '</textarea></div>';
      h += '<button class="pent-btn" style="width:100%;padding:12px;font-weight:600" onclick="pmcpSaveServer(\'' + srv.id + '\')">💾 保存并拉取工具</button>';
      if ((srv.tools || []).length) {
        h += '<div style="margin-top:14px;font-size:13px;font-weight:600">工具开关</div>';
        srv.tools.forEach(function (t, ti) {
          h += '<label class="list-item" style="cursor:pointer;align-items:flex-start"><span>🧰</span>' +
            '<span style="flex:1"><span style="font-weight:600">' + pmcpEsc(t.name) + '</span>' +
            (t.description ? '<div style="font-size:12px;color:var(--ink-soft)">' + pmcpEsc(t.description) + '</div>' : '') + '</span>' +
            '<input type="checkbox" ' + (t.enabled === true ? 'checked' : '') +
            ' onchange="pmcpToggleTool(\'' + srv.id + '\',' + ti + ',this.checked)" style="width:20px;height:20px"></label>';
        });
      }
      h += '</div>';
    }
    h += '</div>';
  });
  h += '<button class="pent-btn" style="width:100%;padding:13px;font-size:15px;font-weight:600;margin-top:6px" onclick="pmcpAddServer()">➕ 添加 MCP 服务器</button>';
  el.style.overflow = 'auto'; PUI.setHTML(el, h, 'mcp');
}
function pmcpToggleGlobal() {
  var a = document.getElementById('pmcpEnabled'), b = document.getElementById('pmcpShow');
  if (a) pmcpState.enabled = a.checked;
  if (b) pmcpState.showCalls = b.checked;
  pmcpSave();
}
function pmcpToggleServer(id, on) {
  var s = pmcpServer(id); if (s) { s.enabled = !!on; pmcpSave(); }
}
function pmcpToggleTool(id, idx, on) {
  var s = pmcpServer(id);
  if (s && s.tools && s.tools[idx]) { s.tools[idx].enabled = !!on; pmcpSave(); }
}
function pmcpAddServer() {
  var srv = { id: 'mcp_' + Date.now().toString(36), name: '新服务器', url: '', apiKey: '', headers: '', enabled: true, tools: [] };
  pmcpState.servers.push(srv);
  pmcpSave();
  prMcpManager(srv.id);
}
function pmcpDelServer(id) {
  var s = pmcpServer(id); if (!s) return;
  if (!confirm('删除 MCP 服务器「' + (s.name || '') + '」？')) return;
  var _v = _pmcpVault();
  if (_v) { _v.remove('mcp:' + id + ':apiKey'); _v.remove('mcp:' + id + ':headers'); }
  pmcpState.servers = pmcpState.servers.filter(function (x) { return x.id !== id; });
  delete _pmcpSessions[id];
  if (_pmcpEditId === id) _pmcpEditId = null;
  pmcpSave(); prMcpManager();
}
async function pmcpSaveServer(id) {
  var s = pmcpServer(id); if (!s) return;
  var g = function (i) { var e = document.getElementById(i); return e ? e.value.trim() : ''; };
  s.name = g('pmcpName') || s.name;
  s.url = g('pmcpUrl');
  s.apiKey = g('pmcpKey');
  s.headers = g('pmcpHeaders');
  if (s.url) {
    var urlErr = pmcpValidateUrl(s.url);
    if (urlErr) {
      if (typeof pnotify === 'function') pnotify({ title: '❌ 地址不对', text: urlErr, icon: '⚠️' });
      pmcpSave();
      prMcpManager(id);
      return;
    }
  }
  delete _pmcpSessions[id];
  pmcpSave();
  await pmcpFetchUI(id, null, true);
}
async function pmcpFetchUI(id, btn, keepEdit) {
  if (btn) { btn.disabled = true; btn.textContent = '⏳ 拉取中...'; }
  var r = await pmcpFetchTools(id);
  if (typeof pnotify === 'function') {
    pnotify(r.ok
      ? { title: '✅ 工具已拉取', text: '共 ' + r.count + ' 个工具' + (r.newCount ? '，其中 ' + r.newCount + ' 个新工具默认关闭，请手动开启' : ''), icon: '🔌' }
      : { title: '❌ 拉取失败', text: r.error || '', icon: '⚠️' });
  }
  prMcpManager(keepEdit ? id : _pmcpEditId);
}
pmcpLoad();
// token 注入晚于脚本: 就绪后重新读一遍(旧明文已迁密钥库, 这里补回内存)
try {
  if (typeof PKeyVault !== 'undefined' && PKeyVault.available()) {
    PKeyVault.ready().then(function (ok) { if (ok) pmcpLoad(); });
  }
} catch (e) {}
