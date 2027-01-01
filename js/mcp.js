// ===== MCP 客户端（AI 用外部工具）=====
// 远程 MCP 服务器（Streamable HTTP / JSON-RPC 2.0）：设置里添加地址+密钥/请求头，
// 拉取工具列表后，主聊天里 AI 可调用工具（循环上限 5 轮），过程界面可见可开关。
// 工具配置是全局的；调用只发生在当前 房间→话题 的对话上下文里，结果不串话题。
// 本地 stdio 服务器在 WebView 里连不了，只支持远程 HTTP(S) 端点。

var PMCP_KEY = 'pent_mcp_v1';
var pmcpState = { showCalls: true, servers: [] }; // 无全局总开关: 每台服务器单独 enabled + scope
var _pmcpSessions = {}; // serverId -> Mcp-Session-Id（仅内存，不落盘）
var _pmcpSeq = 0;
var _pmcpInFlight = {}; // 同一工具+同一参数并发去重，防重复副作用
var PMCP_RPC_TIMEOUT_MS = 30000;
var PMCP_CALL_TIMEOUT_MS = 60000;
var PMCP_MAX_RESP_BYTES = 2 * 1024 * 1024;


function pmcpCleanScope(scope) {
  var out = { agents: {}, topics: {} };
  if (!scope || typeof scope !== 'object') return out;
  ['agents', 'topics'].forEach(function (kind) {
    var src = scope[kind];
    if (!src || typeof src !== 'object' || Array.isArray(src)) return;
    Object.keys(src).slice(0, 500).forEach(function (k) {
      if (typeof src[k] === 'boolean') out[kind][String(k).slice(0, 160)] = src[k];
    });
  });
  return out;
}
// 旧版 bindings: { 角色id或角色id__话题id: [可用服务器id...] }。
// 迁移为每台服务器自己的 scope, 只补没有单独设置的服务器, 不覆盖新设置。
function pmcpMigrateLegacyBindings(bindings) {
  Object.keys(bindings).slice(0, 500).forEach(function (key) {
    var list = bindings[key];
    if (!Array.isArray(list)) return;
    var isTopic = key.indexOf('__') > 0;
    pmcpState.servers.forEach(function (srv) {
      srv.scope = pmcpCleanScope(srv.scope);
      var bag = isTopic ? srv.scope.topics : srv.scope.agents;
      if (!(key in bag)) bag[key] = list.indexOf(srv.id) >= 0;
    });
  });
}
// 单台服务器在某角色/话题是否可用: 话题单独设置 > 角色单独设置 > 默认可用。
// 只看这台服务器自己的 scope, 改一台绝不影响其他台。
function pmcpServerAvailable(srv, aid, rid) {
  if (!srv || srv.enabled === false) return false;
  aid = aid || (typeof activeAgentId !== 'undefined' && activeAgentId) || 'bres';
  rid = rid || (typeof activeRoomId !== 'undefined' && activeRoomId) || 'default';
  var scope = pmcpCleanScope(srv.scope), tk = aid + '__' + rid;
  if (tk in scope.topics) return scope.topics[tk] === true;
  if (aid in scope.agents) return scope.agents[aid] === true;
  return true;
}

function pmcpLoad() {
  try {
    var s = PStore.ls.getJSON(PMCP_KEY, null);
    if (s && typeof s === 'object') {
      pmcpState.showCalls = s.showCalls !== false;
      var _legacyBindings = (s.bindings && typeof s.bindings === 'object' && !Array.isArray(s.bindings)) ? s.bindings : null;
      var _legacyGlobalOff = s.enabled === false; // 旧版总开关关 -> 迁移为逐台关闭, 不再有总开关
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
            enabled: _legacyGlobalOff ? false : x.enabled !== false,
            scope: pmcpCleanScope(x.scope),
            group: String(x.group || '').slice(0,40),
            note: String(x.note || '').slice(0,200),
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
                  permission: ['readonly','confirm','write'].includes(t.permission)?t.permission:'confirm',
                };
              }),
          };
        });
      if (_legacyBindings) pmcpMigrateLegacyBindings(_legacyBindings);
    }
  } catch (e) {}
  _pmcpHydrate();
  return pmcpState;
}
function _pmcpVault() {
  return (typeof PKeyVault !== 'undefined' && PKeyVault.available()) ? PKeyVault : null;
}
function pmcpSave(credentialServerId) {
  var v = _pmcpVault(), copy = JSON.parse(JSON.stringify(pmcpState));
  if (v) {
    var ready = v.tokenReady(), previous = PStore.ls.getJSON(PMCP_KEY, null);
    var old = previous && Array.isArray(previous.servers) ? previous.servers : [];
    // State toggles must not depend on the keystore token. Do not create new plaintext
    // copies of credentials, and never delete a vault entry merely because hydration is late.
    for (var i=0;i<copy.servers.length;i++) {
      var srv=copy.servers[i], before=old.find(function(x){return x&&x.id===srv.id;});
      for (var j=0;j<2;j++) {
        var f=['apiKey','headers'][j], name='mcp:'+srv.id+':'+f;
        if (credentialServerId===srv.id) {
          if (!ready) return false;
          if (srv[f]) { if (!v.set(name,srv[f])) return false; }
          else if (!v.remove(name)) return false;
          srv[f]='';
        } else {
          // Keep an already-existing legacy copy until its migration succeeds.
          // Normal settings changes must not write or remove any secret.
          srv[f]=before && before[f] ? before[f] : '';
        }
      }
    }
  }
  try { return PStore.ls.setJSON(PMCP_KEY, copy)!==false; } catch (e) { return false; }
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
  try { u = new URL(String(url || '')); } catch (e) { return PI18n.s('服务器地址格式不对'); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return PI18n.s('只支持 http/https 地址');
  if (u.username || u.password) return PI18n.s('地址里不要带账号密码，请填到密钥/请求头里');
  return '';
}
async function _pmcpReadCapped(resp) {
  var len = 0;
  try { len = parseInt(resp.headers.get('content-length') || '0', 10) || 0; } catch (e) {}
  if (len > PMCP_MAX_RESP_BYTES) throw new Error(PI18n.t("d3a9721138f4c9",{kb:Math.round(PMCP_MAX_RESP_BYTES/1024)}));
  if (resp.body && resp.body.getReader) {
    var reader = resp.body.getReader();
    var chunks = [], total = 0;
    while (true) {
      var part = await reader.read();
      if (part.done) break;
      total += part.value.length;
      if (total > PMCP_MAX_RESP_BYTES) {
        try { await reader.cancel(); } catch (e) {}
        throw new Error(PI18n.t("d3a9721138f4c9",{kb:Math.round(PMCP_MAX_RESP_BYTES/1024)}));
      }
      chunks.push(part.value);
    }
    var buf = new Uint8Array(total), off = 0;
    chunks.forEach(function (c) { buf.set(c, off); off += c.length; });
    return new TextDecoder('utf-8').decode(buf);
  }
  var text = await resp.text();
  if (text.length > PMCP_MAX_RESP_BYTES) throw new Error(PI18n.s('服务器响应过大，已拒绝'));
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
      throw new Error(PI18n.t("a3cab4c60f7818",{seconds:Math.round(timeoutMs/1000),method:method}));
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
  if (!data) throw new Error(PI18n.s('服务器返回了无法解析的响应'));
  if (data.error) throw new Error(data.error.message || PI18n.s('MCP 错误 ') + (data.error.code || ''));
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
  if (!srv) return { ok: false, error: PI18n.s('服务器不存在') };
  if (!srv.url) return { ok: false, error: PI18n.s('请先填服务器地址') };
  try {
    await pmcpInitialize(srv);
    var tools = [], cursor = null, guard = 0;
    do {
      var r = await pmcpRpc(srv, 'tools/list', cursor ? { cursor: cursor } : {});
      (r && r.tools || []).forEach(function (t) { tools.push(t); });
      cursor = r && r.nextCursor;
    } while (cursor && ++guard < 20);
    srv=pmcpServer(serverId);if(!srv)return {ok:false,error:PI18n.s('服务器不存在')};
    var oldEnabled = {}, oldPerm={};
    (srv.tools || []).forEach(function (t) { oldEnabled[t.name] = t.enabled === true; oldPerm[t.name]=t.permission; });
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
          enabled: isNew ? false : oldEnabled[t.name],
          permission: oldPerm[t.name] || ((t.annotations&&t.annotations.readOnlyHint===true)?'readonly':'confirm')
        };
      });
    srv.lastError = '';
    if(!pmcpSave())return {ok:false,error:PI18n.t("a0b5bd3f4f190a")};
    return { ok: true, count: srv.tools.length, newCount: newCount };
  } catch (e) {
    srv=pmcpServer(serverId);if(!srv)return {ok:false,error:PI18n.s('服务器不存在')};
    srv.lastError = e.message || PI18n.s('连接失败');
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
  var out = [];
  pmcpState.servers.forEach(function (srv, si) {
    if (!pmcpServerAvailable(srv)) return; // 逐台判断, 无总开关
    (srv.tools || []).forEach(function (t, ti) {
      if (t.enabled !== true) return;
      out.push({
        name: pmcpToolAlias(si, t.name, ti),
        description: (srv.name ? '[' + srv.name + '] ' : '') + (t.description || t.name),
        inputSchema: t.inputSchema || { type: 'object', properties: {} },
        _serverId: srv.id, _toolName: t.name, _serverName: srv.name || '', _permission: t.permission || 'confirm'
      });
    });
  });
  return out;
}
var PMCP_MODEL_RESULT_LIMIT=8000;
function pmcpFullResultText(result) {
  if (!result) return PI18n.t("5657dd5e0569d8");
  var parts=[];
  (Array.isArray(result.content)?result.content:[]).forEach(function(c){
    if(!c||typeof c!=='object')return;
    if(c.type==='text')parts.push(String(c.text||''));
    else if(c.type==='resource'){var r=c.resource||{};parts.push(String(r.uri||'')+(typeof r.text==='string'?'\n'+r.text:''));}
    else if(c.type==='resource_link')parts.push(String(c.uri||''));
    else if(c.type==='image'||c.type==='audio')parts.push('['+c.type+': '+String(c.mimeType||'')+']');
    else parts.push(JSON.stringify(c));
  });
  if(result.structuredContent!==undefined){
    var structured=JSON.stringify(result.structuredContent);
    if(structured&&!parts.some(function(x){try{return JSON.stringify(JSON.parse(x))===structured}catch(e){return x===structured}}))parts.push(structured);
  }
  return parts.join('\n')||PI18n.t("ceb7d5251d2df4");
}
function pmcpResultText(result) {
  var text=pmcpFullResultText(result);
  if(result&&result.isError)text=PI18n.t("bf049613e61822")+text;
  return text.length>PMCP_MODEL_RESULT_LIMIT?text.slice(0,PMCP_MODEL_RESULT_LIMIT)+'\n… '+PI18n.t("01a7bd1d6f9517"):text;
}
function pmcpResultPacket(result,t) {
  var full=pmcpFullResultText(result), model=pmcpResultText(result);
  return {text:model,fullText:full,modelLimited:full.length+(result&&result.isError?PI18n.t("bf049613e61822").length:0)>PMCP_MODEL_RESULT_LIMIT,serverName:t._serverName,toolName:t._toolName,isError:!!(result&&result.isError)};
}
function pmcpLog(entry){try{var list=PStore.ls.getJSON('pent_mcp_log',[])||[];list.unshift({time:Date.now(),server:String(entry.server||'').slice(0,80),tool:String(entry.tool||'').slice(0,120),ok:entry.ok===true,ms:Math.max(0,Math.round(entry.ms||0)),error:String(entry.error||'').slice(0,200)});PStore.ls.setJSON('pent_mcp_log',list.slice(0,50))}catch(e){}}
function pmcpLogs(){try{var list=PStore.ls.getJSON('pent_mcp_log',[]);return Array.isArray(list)?list.slice(0,50):[]}catch(e){return[]}}
function pmcpClearLogs(){try{PStore.ls.setJSON('pent_mcp_log',[])}catch(e){}prMcpManager(_pmcpEditId)}
async function pmcpCallTool(aliasName, args) {
  var tools = pmcpEnabledTools();
  var t = tools.find(function (x) { return x.name === aliasName; });
  if (!t) throw new Error(PI18n.s('工具不存在或未启用：') + aliasName);
  var srv = pmcpServer(t._serverId);
  if (!srv) throw new Error(PI18n.s('服务器不存在'));
  var argsKey = '';
  try { argsKey = JSON.stringify(args || {}); } catch (e) { argsKey = String(args); }
  if (argsKey.length > 20000) throw new Error(PI18n.s('工具参数过大，已拒绝'));
  // 并发重复调用（同服务器+同工具+同参数）共享同一次执行，防重复副作用
  var flightKey = srv.id + '|' + t._toolName + '|' + argsKey;
  if (_pmcpInFlight[flightKey]) return _pmcpInFlight[flightKey];
  if(t._permission==='confirm' && typeof confirm==='function' && !confirm(PI18n.t("d83191a9d7bf57")+t._toolName+'」（'+(t._serverName||PI18n.t("2388cbc6a486af"))+PI18n.t("0718ba9b501ed0"))){pmcpLog({server:t._serverName,tool:t._toolName,ok:false,error:PI18n.s('用户拒绝确认')});throw new Error(PI18n.s('用户拒绝了 MCP 工具调用'))}
  var _t0=Date.now();
  var run = (async function () {
    try {
      var result = await pmcpRpc(srv, 'tools/call', { name: t._toolName, arguments: args || {} });
      return pmcpResultPacket(result,t);
    } catch (e) {
      // 仅会话失效（HTTP 404，按 MCP 规范请求未被处理）才重新 initialize 重试一次；
      // 其他失败不自动重试——工具可能已执行，重复调用会造成重复副作用。
      if (e && e.status === 404) {
        delete _pmcpSessions[srv.id];
        await pmcpInitialize(srv);
        var r2 = await pmcpRpc(srv, 'tools/call', { name: t._toolName, arguments: args || {} });
        return pmcpResultPacket(r2,t);
      }
      throw e;
    }
  })();
  _pmcpInFlight[flightKey] = run;
  try { var _r=await run; pmcpLog({server:t._serverName,tool:t._toolName,ok:!_r.isError,ms:Date.now()-_t0}); return _r; }
  catch(e){pmcpLog({server:t._serverName,tool:t._toolName,ok:false,ms:Date.now()-_t0,error:e&&e.message});throw e}
  finally { if (_pmcpInFlight[flightKey] === run) delete _pmcpInFlight[flightKey]; }
}
// Local-only bounded history. No request arguments or credentials are recorded.
var PMCP_HISTORY_KEY='pent_mcp_history_v1', PMCP_HISTORY_MAX=50, PMCP_DETAIL_MAX=32000, PMCP_TOTAL_MAX=256000;
var _pmcpActiveHistory=new Set(), _pmcpOpenHistory=new Set(), _pmcpHistoryFallback=null;
function pmcpHistory(){
  var raw=_pmcpHistoryFallback||PStore.ls.getJSON(PMCP_HISTORY_KEY,[]);
  if(!Array.isArray(raw))return [];
  return raw.filter(function(x){return x&&typeof x.id==='string'&&typeof x.anchor==='string'&&typeof x.agent==='string'&&typeof x.room==='string'}).slice(-PMCP_HISTORY_MAX);
}
function pmcpHistorySave(list){
  list=list.slice(-PMCP_HISTORY_MAX);
  var ids=new Set(list.map(function(r){return r.id}));_pmcpOpenHistory.forEach(function(id){if(!ids.has(id))_pmcpOpenHistory.delete(id)});
  var remain=PMCP_TOTAL_MAX;
  for(var i=list.length-1;i>=0;i--){
    var r=list[i];r.detail=String(r.detail||'').slice(0,PMCP_DETAIL_MAX);
    if(r.detail.length>remain){r.detail='';r.evicted=true;}
    remain-=r.detail.length;
  }
  try{PStore.ls.setJSON(PMCP_HISTORY_KEY,list);_pmcpHistoryFallback=null;return true;}
  catch(e){_pmcpHistoryFallback=list;if(typeof pnotify==='function')pnotify({title:PI18n.t("2d221e9d029788"),icon:'⚠️'});return false;}
}
function pmcpHistoryKey(topic){return topic&&{agent:String(topic.agentId),room:String(topic.roomId)};}
function pmcpHistoryHTML(r){
  var state=r.state==='running'&&!_pmcpActiveHistory.has(r.id)?'interrupted':r.state;
  var key=state==='error'?'d98de4d1c41c22':state==='done'?'4c948d0bc27078':state==='interrupted'?'fbf196942c4e23':'88cdcd641ec236';
  var h='<div class="pmcp-history-title">'+(state==='error'||state==='interrupted'?'⚠️':state==='done'?'✅':'🔧')+' <span><!--pi:'+key+'-->'+pmcpEsc(PI18n.t(key))+'<!--/pi--></span> '+pmcpEsc(r.label)+'</div>';
  if(r.detail)h+='<details class="pmcp-detail"><summary><span class="pmcp-expand">'+pmcpEsc(PI18n.t("363336ebad6070"))+'</span><span class="pmcp-collapse">'+pmcpEsc(PI18n.t("adea9cd5faec48"))+'</span></summary><div class="pmcp-result">'+pmcpEsc(r.detail)+'</div></details>';
  if(r.cut)h+='<div class="pmcp-history-note">'+pmcpEsc(PI18n.t("f3fe5299729f1e",{count:PMCP_DETAIL_MAX}))+'</div>';
  if(r.evicted)h+='<div class="pmcp-history-note">'+pmcpEsc(PI18n.t("0bed86b8e60d80"))+'</div>';
  if(r.modelLimited)h+='<div class="pmcp-history-note">'+pmcpEsc(PI18n.t("94b7b6f85cc0f5",{count:PMCP_MODEL_RESULT_LIMIT}))+'</div>';
  return h;
}
function pmcpRenderHistory(row,msg,list){
  if(!row||!msg||msg.role!=='user')return;
  var old=row.querySelector('.pmcp-history');if(old)old.remove();row.classList.remove('pmcp-has-history');
  if(!pmcpState.showCalls)return;
  var topic=pmcpHistoryKey(currentTopic());if(!topic)return;
  var entries=(list||pmcpHistory()).filter(function(r){return r.anchor===msg.id&&r.agent===topic.agent&&r.room===topic.room});
  if(!entries.length)return;
  var wrap=document.createElement('div');wrap.className='pmcp-history';
  entries.forEach(function(r){var x=document.createElement('div');x.className='pmcp-tool-event';x.innerHTML=pmcpHistoryHTML(r);var d=x.querySelector("details");if(d){d.open=_pmcpOpenHistory.has(r.id);d.addEventListener("toggle",function(){if(!d.isConnected)return;if(d.open)_pmcpOpenHistory.add(r.id);else _pmcpOpenHistory.delete(r.id);});}wrap.appendChild(x)});
  row.classList.add('pmcp-has-history');row.appendChild(wrap);
}
function pmcpRefreshHistory(){
  var list=pmcpHistory(), update=function(){
    document.querySelectorAll('#messages .msg-row[data-msg-id]').forEach(function(row){
      var existing=row.querySelector('.pmcp-history');var id=row.dataset.msgId;
      if(existing||list.some(function(r){return r.anchor===id}))pmcpRenderHistory(row,{id:id,role:row.classList.contains('out')?'user':'ai'},list);
    });
  };
  if(typeof pchatMutate==='function')pchatMutate(update);else update();
}
function pmcpStartHistory(label,topic,anchor){
  if(!pmcpState.showCalls||!topic||!anchor)return null;
  var k=pmcpHistoryKey(topic),r={id:'mcp_'+Date.now()+'_'+Math.random().toString(36).slice(2),agent:k.agent,room:k.room,anchor:String(anchor),label:String(label).slice(0,200),state:'running',detail:'',time:Date.now()};
  _pmcpActiveHistory.add(r.id);var list=pmcpHistory();list.push(r);pmcpHistorySave(list);pmcpRefreshHistory();return r.id;
}
function pmcpFinishHistory(id,label,detail,state,modelLimited){
  if(!id)return;
  _pmcpActiveHistory.delete(id);
  var list=pmcpHistory(),r=list.find(function(x){return x.id===id;});if(!r)return;
  var raw=String(detail||'');r.label=String(label||r.label).slice(0,200);r.detail=raw.slice(0,PMCP_DETAIL_MAX);r.cut=raw.length>PMCP_DETAIL_MAX;r.state=state;r.modelLimited=!!modelLimited;pmcpHistorySave(list);pmcpRefreshHistory();
}
window.addEventListener("pent:languagechange",function(){pmcpRefreshHistory();});
function pmcpClearHistory(){if(!confirm(PI18n.t("2c41cb94ec2e56")))return;pmcpHistorySave([]);pmcpRefreshHistory();prMcpManager(_pmcpEditId);}
// ── 调用过程界面（聊天区小条，可开关；只显示在当前话题视图）──
function pmcpEventHTML(label,detail,state){
  var key=state==='error'?"d98de4d1c41c22":state==='done'?"4c948d0bc27078":"88cdcd641ec236";
  return '<div>'+(state==='error'?'⚠️':state==='done'?'✅':'🔧')+' <span><!--pi:'+key+'-->'+pmcpEsc(PI18n.t(key))+'<!--/pi--></span> '+pmcpEsc(label)+'</div>'+
    (detail?'<div style="opacity:.75;white-space:pre-wrap">'+pmcpEsc(detail)+'</div>':'');
}
function pmcpShowToolEvent(label, detail, state) {
  if (!pmcpState.showCalls) return null;
  var box = document.getElementById('messages');
  if (!box) return null;
  var el = document.createElement('div');
  el.className = 'pmcp-tool-event';
  el.style.cssText = 'align-self:center;max-width:88%;margin:6px auto;padding:7px 12px;border-radius:12px;' +
    'background:var(--cream-card,#fff);border:1px dashed var(--line,#ccc);color:var(--ink-soft,#666);' +
    'font-size:12px;line-height:1.5;word-break:break-all;text-align:left';
  el.innerHTML = pmcpEventHTML(label,detail,state);
  if(typeof pchatMutate==='function')pchatMutate(function(){pchatInsertTail(el)});else box.appendChild(el);
  if (typeof scrollChatToBottom === 'function') scrollChatToBottom();
  return el;
}
function pmcpUpdateToolEvent(el, label, detail, state) {
  if (!el) return;
  var update=function(){el.innerHTML = pmcpEventHTML(label,detail,state)};
  if(typeof pchatMutate==='function')pchatMutate(update);else update();
  if (typeof scrollChatToBottom === 'function') scrollChatToBottom();
}

// ── 设置页：MCP 工具管理 ──
var _pmcpEditId = null, _pmcpToolsId = null, _pmcpScopeId = null, _pmcpSel = {};
function pmcpSwitch(on, action, label, extra) {
  return '<label class="pmcp-switch"><input class="pmcp-switch-input" type="checkbox" '+(on?'checked ':'')+(extra||'')+
    ' aria-label="'+pmcpEsc(label)+'" onchange="'+pmcpEsc(action)+'"><span class="pmcp-switch-pill" aria-hidden="true"><span class="pmcp-switch-dot"></span>'+
    '<span class="pmcp-switch-yes">'+pmcpEsc('✓ '+PI18n.t("dfb802238b38fb"))+'</span><span class="pmcp-switch-no">'+pmcpEsc('○ '+PI18n.t("a8c3698b5b8c48"))+'</span></span></label>';
}
function pmcpSaveNotice() {
  if(typeof pnotify==='function')pnotify({title:PI18n.t("a0b5bd3f4f190a"),icon:'⚠️'});
}
function pmcpRefreshCount(id) {
  var srv=pmcpServer(id); if(!srv)return;
  var on=(srv.tools||[]).filter(function(t){return t.enabled===true;}).length;
  document.querySelectorAll('[data-pmcp-count]').forEach(function(el){
    if(el.dataset.pmcpCount===id)el.textContent='🧰 '+on+'/'+(srv.tools||[]).length+PI18n.t("a15581246137af");
  });
  document.querySelectorAll('[data-pmcp-disabled]').forEach(function(el){
    if(el.dataset.pmcpDisabled===id)el.hidden=srv.enabled!==false;
  });
}
 // 每台服务器各自选的角色/话题(仅界面状态)
function pmcpExportPack(){
  var servers=pmcpState.servers.filter(function(s){return !pmcpValidateUrl(s.url)}).map(function(s){var u=new URL(s.url);u.search='';u.hash='';return {name:s.name,url:u.href}});
  return {format:'p-ent-phone-mcp',version:1,servers:servers};
}
function pmcpExportServers(){
  var pack=pmcpExportPack();if(!pack.servers.length){pnotify({title:PI18n.t("240be4e0b9c7b8"),icon:'⚠️'});return;}
  var data=JSON.stringify(pack,null,2),file='p-ent-phone-mcp.json';
  if(typeof saveFileToDevice==='function')saveFileToDevice(file,data,'application/json;charset=utf-8');else pbackupDownload(data,file);
}
function pmcpPrepareImport(pack){
  if(!pack||pack.format!=='p-ent-phone-mcp'||pack.version!==1||!Array.isArray(pack.servers)||pack.servers.length>20)throw new Error(PI18n.t("f748b468882936"));
  var seen=new Set(pmcpState.servers.map(function(s){try{var u=new URL(s.url);u.search='';u.hash='';return u.href}catch(e){return s.url}})),add=[],skip=0;
  for(var i=0;i<pack.servers.length;i++){
    var x=pack.servers[i];if(!x||typeof x.name!=='string'||typeof x.url!=='string'||x.url.length>500||pmcpValidateUrl(x.url))throw new Error(PI18n.t("f748b468882936"));
    var u=new URL(x.url);if(u.search||u.hash)throw new Error(PI18n.t("f748b468882936"));
    var url=u.href;
    if(seen.has(url)||pmcpState.servers.length+add.length>=20){skip++;continue;}
    seen.add(url);add.push({id:'mcp_'+Date.now()+'_'+Math.random().toString(36).slice(2),name:x.name.slice(0,80)||'未命名服务器',url:url,enabled:false,apiKey:'',headers:'',scope:{agents:{},topics:{}},tools:[],group:'',note:''});
  }
  return {add:add,skip:skip};
}
async function pmcpImportServers(input){
  var file=input.files&&input.files[0];input.value='';if(!file)return;
  try{
    if(file.size>262144)throw new Error(PI18n.t("eae7d39c95aaa1"));
    var p=pmcpPrepareImport(JSON.parse(await file.text()));
    if(p.add.length&&!confirm(PI18n.t("fc7014d1f8e644",{count:p.add.length})))return;
    var old=pmcpState.servers;pmcpState.servers=old.concat(p.add);
    if(!pmcpSave()){pmcpState.servers=old;pmcpSaveNotice();return;}
    prMcpManager(_pmcpEditId);pnotify({title:PI18n.t("93ad89f5a5ed77",{count:p.add.length,skip:p.skip}),icon:'✅'});
  }catch(e){pnotify({title:PI18n.t("f748b468882936"),icon:'⚠️'});}
}
function pmcpDirtyForm(){
  var f=document.getElementById('pmcpCredentialForm');
  return !!(f&&Array.from(f.querySelectorAll('input,textarea')).some(function(e){return e.value!==e.defaultValue}));
}
function pmcpCanCloseEditor(){return !pmcpDirtyForm()||confirm(PI18n.t("c1d84baea08aa7"));}
function pmcpScrollCard(id){
  var b=document.getElementById('paMcpB')||document.getElementById('paSettingsB');
  if(!b)return;var card=Array.from(b.querySelectorAll('[data-pmcp-server]')).find(function(e){return e.dataset.pmcpServer===id;});
  if(!card)return;
  var r=card.getBoundingClientRect(),br=b.getBoundingClientRect();
  if(r.top<br.top||r.top>br.bottom-100)b.scrollTop+=r.top-br.top-8;
}
function pmcpTogglePanel(id,kind){
  if(!pmcpServer(id))return;
  if(kind==='edit'){
    if(!pmcpCanCloseEditor())return;
    prMcpManager(_pmcpEditId===id?null:id);
  }else{
    if(kind==='tools')_pmcpToolsId=_pmcpToolsId===id?null:id;
    if(kind==='scope')_pmcpScopeId=_pmcpScopeId===id?null:id;
    prMcpManager(_pmcpEditId);
  }
  pmcpScrollCard(id);
}
function pmcpOpenManager(){
  _pmcpEditId=null;_pmcpToolsId=null;_pmcpScopeId=null;prMcpManager(null);
}
function prMcpManager(editId) {
  var el = document.getElementById('paMcpB') || document.getElementById('paSettingsB'); if (!el) return;
  var oldForm=el.querySelector('#pmcpCredentialForm'),oldEdit=_pmcpEditId,draft={};
  if(oldForm&&(editId===undefined||editId===oldEdit))Array.from(oldForm.querySelectorAll('input,textarea')).forEach(function(e){
    if(e.value!==e.defaultValue&&!(oldForm.dataset.vaultPending==='1'&&(e.id==='pmcpKey'||e.id==='pmcpHeaders')))draft[e.id]=e.value;
  });
  var oldScroll=el.scrollTop;
  pmcpLoad();
  if (editId !== undefined) _pmcpEditId = editId;
  var inp = 'width:100%;padding:11px 12px;border-radius:12px;border:1px solid var(--line);background:var(--cream-card);color:var(--ink);font-size:14px;box-sizing:border-box;min-height:44px';
  var lab = 'font-size:13px;color:var(--ink-soft);margin:0 0 5px';
  var h = '';
  h += "<div style=\"font-size:12px;color:var(--ink-soft);margin-bottom:10px\"><!--pi:79802adf048849-->系统应用：不可卸载、AI 也锁不了；商店目录展示为系统应用。自定义小组件/App 默认不进商店，与 MCP 不是一回事。<!--/pi--></div>";
  h += "<div style=\"font-size:12px;color:var(--ink-soft);margin-bottom:14px\"><!--pi:5030f42d9d7f95-->添加远程 MCP 服务器后，聊天时 AI 可以调用它的工具（查资料、搜网页等，取决于服务器）。只支持远程 HTTP(S) 地址，本地 stdio 服务器连不了。<!--/pi--><b><!--pi:1836807edca5ff-->新拉取的工具默认关闭<!--/pi--></b><!--pi:24ee8a283f3dcb-->，请在编辑里逐个确认开启（工具可能有发消息、改数据等副作用）。<!--/pi--></div>";
  h += "<div style=\"border:1px solid var(--line);border-radius:14px;padding:12px;margin:12px 0;background:var(--cream-card)\"><b><!--pi:dd37da50c3adae-->🔗 每台服务器单独设置<!--/pi--></b><div style=\"font-size:12px;color:var(--ink-soft);line-height:1.7;margin-top:4px\"><!--pi:790d6dc391cd7d-->没有控制全部 MCP 的总开关。下面每台服务器都有自己的启用开关、自己的角色/话题可用开关；改一台只影响这一台，不会牵连其他服务器。没单独设过的角色/话题默认可用，话题单独设置优先于角色设置。<!--/pi--></div></div>";
  h += "<div class=\"list-item pmcp-row\"><span>👀</span><span style=\"flex:1\"><!--pi:6885733b6a0877-->聊天里显示调用过程<!--/pi--></span>" +
    pmcpSwitch(pmcpState.showCalls, 'pmcpToggleShowCalls(this)', PI18n.t("6885733b6a0877"), 'id="pmcpShow"') + '</div>';
  h+='<div class="pmcp-config-panel"><b><!--pi:1e20235e9bedf2-->服务器配置导入与导出<!--/pi--></b><div class="pmcp-history-note"><!--pi:13ac8485423286-->仅导出服务器名称与地址（去除 URL 查询参数和片段），不含密钥、请求头、调用记录或角色数据。新导入服务器默认停用，需手动拉取并开启工具。<!--/pi--></div><div class="pmcp-config-buttons"><button class="pent-btn" onclick="pmcpExportServers()"><!--pi:edc253434b125a-->导出服务器配置<!--/pi--></button><button class="pent-btn" onclick="document.getElementById(\'pmcpImportFile\').click()"><!--pi:83f83d8481adff-->导入服务器配置<!--/pi--></button><input id="pmcpImportFile" type="file" accept=".json,application/json" style="display:none" hidden onchange="pmcpImportServers(this)"></div></div>';
  h+='<div class="pmcp-config-panel"><div class="pmcp-history-note"><!--pi:b538577b483421-->聊天调用历史：最近 50 条，结果每条最多 32,000 字符，合计最多 256,000 字符。只保存在本机，不进备份或模型历史。<!--/pi--></div><button class="pent-btn" onclick="pmcpClearHistory()"><!--pi:cf11e6358930e6-->清空聊天调用历史<!--/pi--></button></div>';
  var _agents = (typeof agents !== 'undefined' && Array.isArray(agents) && agents.length) ? agents : [{ id: 'bres', name: 'AI助手' }];
  if (!pmcpState.servers.length) h += "<div style=\"font-size:12px;color:var(--ink-soft);margin:12px 0\"><!--pi:12901076b9d0d7-->还没有服务器，先在下面添加；添加后在它自己的卡片里单独设置角色/话题。<!--/pi--></div>";

  pmcpState.servers.forEach(function (srv) {
    var toolCount = (srv.tools || []).length;
    var onCount = (srv.tools || []).filter(function (t) { return t.enabled === true; }).length;
    h += '<div class="pmcp-server-card" data-pmcp-server="'+pmcpEsc(srv.id)+'" style="border:1px solid var(--line);border-radius:14px;padding:12px;margin:12px 0;background:var(--cream-card)">';
    h += '<div style="display:flex;align-items:center;gap:8px"><span style="flex:1;font-weight:600">' +
      pmcpEsc(!srv.name?PI18n.s('未命名服务器'):srv.name==='新服务器'&&!srv.url?PI18n.s('新服务器'):srv.name) + '</span>' +
      pmcpSwitch(srv.enabled!==false, "pmcpToggleServer("+JSON.stringify(srv.id)+",this.checked,this)", PI18n.t("37960287903a0c")) + '</div>';

    h += '<div style="font-size:12px;color:var(--ink-soft);word-break:break-all;margin:4px 0">' + pmcpEsc(srv.url || PI18n.s('(未填地址)')) + '</div>';
    h += '<div style="font-size:12px;color:var(--ink-soft)"><span data-pmcp-count="'+pmcpEsc(srv.id)+'">' +
      (toolCount ? ('🧰 ' + onCount + '/' + toolCount + PI18n.t("a15581246137af")) : PI18n.t("a6a693390d75fd")) + '</span><div data-pmcp-disabled="'+pmcpEsc(srv.id)+'"'+(srv.enabled===false?'':' hidden')+'>'+pmcpEsc(PI18n.t("c6be1951bb15da"))+'</div>' +
      (srv.lastError ? " · <span style=\"color:#c0392b\"><!--pi:af003ce384bbc7-->上次失败：<!--/pi-->" + pmcpEsc(srv.lastError) + '</span>' : '') + ((srv.group||srv.note)?'<div>'+pmcpEsc([srv.group,srv.note].filter(Boolean).join(' · '))+'</div>':'') + '</div>';
    var safeId=pmcpEsc(JSON.stringify(srv.id));
    h += '<div class="pmcp-server-actions">'+
      '<button class="pent-btn" onclick="pmcpFetchUI('+safeId+',this)">'+PI18n.t("cebbb29011a28c")+'</button>'+
      '<button class="pent-btn" data-pmcp-panel="edit" aria-expanded="'+(_pmcpEditId===srv.id)+'" onclick="pmcpTogglePanel('+safeId+',\'edit\')">'+(_pmcpEditId===srv.id?PI18n.t("76bb2f945f3af0"):PI18n.t("0ed9861c7c8e3e"))+'</button>'+
      '<button class="pent-btn pmcp-delete" onclick="pmcpDelServer('+safeId+')">'+PI18n.t("a6c5bde81d0ffe")+'</button></div>'+
      '<div class="pmcp-server-panels"><button class="pmcp-panel-toggle" data-pmcp-panel="scope" aria-expanded="'+(_pmcpScopeId===srv.id)+'" onclick="pmcpTogglePanel('+safeId+',\'scope\')">'+pmcpEsc(PI18n.t(_pmcpScopeId===srv.id?"1b99b6e338ba9d":"59dcb5be8b26bb"))+'</button>'+
      '<button class="pmcp-panel-toggle" data-pmcp-panel="tools" aria-expanded="'+(_pmcpToolsId===srv.id)+'" onclick="pmcpTogglePanel('+safeId+',\'tools\')">'+pmcpEsc(PI18n.t(_pmcpToolsId===srv.id?"7ed74b7f4b3d48":"8364a0c5b480a1"))+' ('+toolCount+')</button></div>';
    if(_pmcpScopeId===srv.id){
    // 本台服务器自己的角色/话题设置(选择器与开关都只属于这一台)
    var _sel = _pmcpSel[srv.id] || (_pmcpSel[srv.id] = {});
    if (!_sel.aid || !_agents.some(function (a) { return a.id === _sel.aid; }))
      _sel.aid = (typeof activeAgentId !== 'undefined' && activeAgentId) || _agents[0].id;
    var _rooms = (typeof rooms !== 'undefined' && rooms && Array.isArray(rooms[_sel.aid]) && rooms[_sel.aid].length)
      ? rooms[_sel.aid] : [{ id: 'default', name: '日常' }];
    if (!_sel.rid || !_rooms.some(function (r) { return r.id === _sel.rid; }))
      _sel.rid = (_sel.aid === ((typeof activeAgentId !== 'undefined' && activeAgentId) || '') && typeof activeRoomId !== 'undefined' && activeRoomId) || _rooms[0].id;
    srv.scope = pmcpCleanScope(srv.scope);
    var _tk = _sel.aid + '__' + _sel.rid;
    var _agentSet = _sel.aid in srv.scope.agents, _topicSet = _tk in srv.scope.topics;
    var _agentOn = _agentSet ? srv.scope.agents[_sel.aid] : true;
    var _topicOn = _topicSet ? srv.scope.topics[_tk] : _agentOn;
    h += '<div style="border-top:1px dashed var(--line);margin-top:12px;padding-top:12px">' +
      "<b style=\"font-size:13px\"><!--pi:04c6c114ac3f6f-->🔗 只设置这一台：哪个角色 / 话题可用<!--/pi--></b>" +
      "<div style=\"display:flex;gap:8px;margin:10px 0\"><select class=\"pent-inp\" style=\"flex:1;min-width:0;min-height:44px\" aria-label=\"选择角色\" data-pi-aria-label=\"48712c79752e94\" onchange=\"pmcpSelectScope('" + srv.id + '\',this.value,null)">' +
      _agents.map(function (a) { return '<option value="' + pmcpEsc(a.id) + '"' + (a.id === _sel.aid ? ' selected' : '') + '>' + pmcpEsc(a.name || a.id) + '</option>'; }).join('') + '</select>' +
      "<select class=\"pent-inp\" style=\"flex:1;min-width:0;min-height:44px\" aria-label=\"选择话题\" data-pi-aria-label=\"3ff8a9c2344917\" onchange=\"pmcpSelectScope('" + srv.id + '\',null,this.value)">' +
      _rooms.map(function (r) { return '<option value="' + pmcpEsc(r.id) + '"' + (r.id === _sel.rid ? ' selected' : '') + '>' + pmcpEsc(r.name || r.id) + '</option>'; }).join('') + '</select></div>' +
      "<div class=\"list-item pmcp-row\"><span style=\"flex:1\"><!--pi:da90177991f4a6-->这个角色的全部话题可用<!--/pi--><div style=\"font-size:12px;color:var(--ink-soft)\">" + (_agentSet ? PI18n.t("288891d42e7d98") : PI18n.t("6d3b8c4bc8003e")) + '</div></span>' +
      pmcpSwitch(_agentOn, 'pmcpBind('+JSON.stringify(srv.id)+','+JSON.stringify('agent')+',this.checked,this)', PI18n.t("e06b0c8fc369f4")) + '</div>' +
      "<div class=\"list-item pmcp-row\"><span style=\"flex:1\"><!--pi:b1a7f59f53ca53-->只看所选话题<!--/pi--><div style=\"font-size:12px;color:var(--ink-soft)\">" + (_topicSet ? PI18n.t("48ba382bea1eb8") : PI18n.t("f7125cfba7b476")) + '</div></span>' +
      pmcpSwitch(_topicOn, 'pmcpBind('+JSON.stringify(srv.id)+','+JSON.stringify('topic')+',this.checked,this)', PI18n.t("360a2af6832a1b")) + '</div>' +
      (_topicSet ? '<button class="pent-btn" style="width:100%;margin-top:8px" onclick="pmcpClearBind(\'' + srv.id + '\',\'topic\')">' + PI18n.t("26d2d6f0d6e9ca") + '</button>' : '') +
      (_agentSet ? '<button class="pent-btn" style="width:100%;margin-top:8px" onclick="pmcpClearBind(\'' + srv.id + '\',\'agent\')">' + PI18n.t("7cb089ae98084f") + '</button>' : '') +
      '</div>';
    }
    if (_pmcpEditId === srv.id) {
      h += '<div id="pmcpCredentialForm" data-vault-pending="'+(_pmcpVault()&&!_pmcpVault().tokenReady()?'1':'0')+'" style="margin-top:14px">';
      h += '<div style="margin-bottom:10px"><div style="' + lab + '">' + PI18n.t("d44e9b3d3b31d3") + '</div><input id="pmcpName" value="' + pmcpEsc(srv.name==='新服务器'&&!srv.url?'':srv.name) + '" placeholder="' + pmcpEsc(PI18n.s('新服务器')) + '" style="' + inp + '"></div>';
      h += '<div style="display:flex;gap:8px"><div style="flex:1;margin-bottom:10px"><div style="' + lab + '">' + PI18n.t("399ee69347726c") + '</div><input id="pmcpGroup" value="' + pmcpEsc(srv.group||'') + "\" placeholder=\"如：搜索\" data-pi-placeholder=\"9acb2bb36eab1f\" style=\"" + inp + '"></div><div style="flex:2;margin-bottom:10px"><div style="' + lab + '">' + PI18n.t("daede9881787ab") + '</div><input id="pmcpNote" value="' + pmcpEsc(srv.note||'') + "\" placeholder=\"用途备注\" data-pi-placeholder=\"42dd606d14cac6\" style=\"" + inp + '"></div></div>';
      h += '<div style="margin-bottom:10px"><div style="' + lab + '">' + PI18n.t("bfa720e81c2b64") + '</div><input id="pmcpUrl" value="' + pmcpEsc(srv.url) + '" placeholder="https://example.com/mcp" autocapitalize="off" autocorrect="off" style="' + inp + '"></div>';
      h += '<div style="margin-bottom:10px"><div style="' + lab + '">' + PI18n.t("ca9fd303f56858") + '</div><input id="pmcpKey" type="password" value="' + pmcpEsc(srv.apiKey) + "\" placeholder=\"没有可留空\" data-pi-placeholder=\"d35c66d4ccd459\" autocapitalize=\"off\" autocorrect=\"off\" style=\"" + inp + '"></div>';
      h += '<div style="margin-bottom:10px"><div style="' + lab + '">' + PI18n.t("e8476a1ed802f6") + '</div>' +
        '<textarea id="pmcpHeaders" rows="3" placeholder="X-Api-Key: xxx" autocapitalize="off" autocorrect="off" style="' + inp + ';min-height:70px">' + pmcpEsc(srv.headers) + '</textarea></div>';
      h += '<button class="pent-btn" style="width:100%;padding:12px;font-weight:600" onclick="pmcpSaveServer(\'' + srv.id + '\')">' + PI18n.t("41d658ee488e54") + '</button>';
      h += '<button class="pmcp-panel-toggle pmcp-bottom-close" onclick="pmcpTogglePanel('+safeId+',\'edit\')">'+pmcpEsc(PI18n.t("76bb2f945f3af0"))+'</button></div>';
    }
    if(_pmcpToolsId===srv.id){
      h+='<div class="pmcp-group-tools" data-pmcp-group-tools><div class="pmcp-tools-scroll">';
      if ((srv.tools || []).length) {
        srv.tools.forEach(function (t, ti) {
          h += '<div class="pmcp-tool-card" data-pmcp-tool="'+ti+'"><div class="pmcp-tool-title">🧰 '+pmcpEsc(t.name)+'</div>'+
            '<div class="pmcp-tool-controls"><label class="pmcp-permission"><span>'+pmcpEsc(PI18n.t("a2b60a34a75b7a"))+'</span>'+
            '<select onchange="pmcpSetToolPermission('+pmcpEsc(JSON.stringify(srv.id))+','+ti+',this.value,this)" aria-label="'+pmcpEsc(PI18n.t("a2b60a34a75b7a"))+'"><option value="readonly"'+(t.permission==='readonly'?' selected':'')+'><!--pi:3b5ec3533b0e44-->只读<!--/pi--></option><option value="confirm"'+((t.permission||'confirm')==='confirm'?' selected':'')+'><!--pi:466ca9a093e2dc-->需确认<!--/pi--></option><option value="write"'+(t.permission==='write'?' selected':'')+'><!--pi:a3bc3e79fc0d12-->可写<!--/pi--></option></select></label>'+
            pmcpSwitch(t.enabled===true,"pmcpToggleTool("+JSON.stringify(srv.id)+","+ti+",this.checked,this)",t.name)+
            '</div>'+(t.description?'<details class="pmcp-tool-description pmcp-detail"><summary><span class="pmcp-expand"><!--pi:a9aa23a853dcd2-->展开说明<!--/pi--></span><span class="pmcp-collapse"><!--pi:444b7b44d9471f-->收起说明<!--/pi--></span></summary><div>'+pmcpEsc(t.description)+'</div></details>':'')+'</div>';
        });
      }
      else h+='<div class="pmcp-history-note">'+pmcpEsc(PI18n.t("952b8f8b7d7709"))+'</div>';
      h+='</div><button class="pmcp-panel-toggle pmcp-bottom-close" onclick="pmcpTogglePanel('+safeId+',\'tools\')">'+pmcpEsc(PI18n.t("7ed74b7f4b3d48"))+'</button></div>';
    }
    h += '</div>';
  });
  h += "<button class=\"pent-btn\" style=\"width:100%;padding:13px;font-size:15px;font-weight:600;margin-top:6px\" onclick=\"pmcpAddServer()\"><!--pi:dda9112ec05c51-->➕ 添加 MCP 服务器<!--/pi--></button>";
  var _logs=pmcpLogs();h+="<div style=\"margin-top:16px;font-weight:600\"><!--pi:f867d4e6f2feda-->🧾 调用日志（最近<!--/pi--> "+_logs.length+" <!--pi:6866c8ee68601c-->条，不记参数与结果）<!--/pi--></div>"+(_logs.length?_logs.map(function(l){return '<div style="font-size:12px;color:var(--ink-soft);padding:6px 0;border-bottom:1px solid var(--line)">'+(l.ok?'✅':'⚠️')+' '+pmcpEsc(l.server)+' / '+pmcpEsc(l.tool)+' · '+new Date(l.time).toLocaleString(PI18n.lang())+' · '+l.ms+'ms'+(l.error?' · '+pmcpEsc(l.error):'')+'</div>'}).join('')+"<button class=\"pent-btn\" style=\"margin-top:8px\" onclick=\"pmcpClearLogs()\"><!--pi:cca50ac5654e56-->清空日志<!--/pi--></button>":"<div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:b407883fa10705-->暂无调用<!--/pi--></div>");
  el.style.overflow = 'auto'; el.style.paddingBottom = '96px'; PUI.setHTML(el, h, 'mcp');
  if(_pmcpEditId===oldEdit)Object.keys(draft).forEach(function(id){var field=el.querySelector('#'+id);if(field)field.value=draft[id]});
  el.scrollTop=oldScroll;
}
function pmcpSelectScope(serverId, aid, rid) {
  var sel = _pmcpSel[serverId] || (_pmcpSel[serverId] = {});
  if (aid) { sel.aid = aid; sel.rid = null; }
  if (rid) sel.rid = rid;
  prMcpManager(_pmcpEditId);
}
function _pmcpSelFor(serverId) {
  var sel = _pmcpSel[serverId] || {};
  return {
    aid: sel.aid || (typeof activeAgentId !== 'undefined' && activeAgentId) || 'bres',
    rid: sel.rid || (typeof activeRoomId !== 'undefined' && activeRoomId) || 'default'
  };
}
// 只改这一台服务器自己的 scope, 不碰其他服务器, 也没有总名单
function pmcpBind(serverId, scope, on, el) {
  var srv = pmcpServer(serverId); if (!srv) return;
  srv.scope = pmcpCleanScope(srv.scope);
  var sel = _pmcpSelFor(serverId),old=JSON.parse(JSON.stringify(srv.scope));
  if (scope === 'topic') srv.scope.topics[sel.aid + '__' + sel.rid] = !!on;
  else srv.scope.agents[sel.aid] = !!on;
  if(!pmcpSave()){srv.scope=old;pmcpSaveNotice();} prMcpManager(_pmcpEditId);
}
function pmcpClearBind(serverId, scope) {
  var srv = pmcpServer(serverId); if (!srv) return;
  srv.scope = pmcpCleanScope(srv.scope);
  var sel = _pmcpSelFor(serverId);
  if (scope === 'topic') delete srv.scope.topics[sel.aid + '__' + sel.rid];
  else delete srv.scope.agents[sel.aid];
  pmcpSave(); prMcpManager(_pmcpEditId);
}
function pmcpToggleShowCalls(b) {
  b=b||document.getElementById('pmcpShow');if(!b)return;var old=pmcpState.showCalls;pmcpState.showCalls=b.checked;if(!pmcpSave()){pmcpState.showCalls=old;b.checked=old;pmcpSaveNotice();}pmcpRefreshHistory();
}
function pmcpToggleServer(id,on,el){var s=pmcpServer(id);if(!s)return;var old=s.enabled;s.enabled=!!on;if(!pmcpSave()){s.enabled=old;if(el)el.checked=old!==false;pmcpSaveNotice();}pmcpRefreshCount(id);}
function pmcpSetToolPermission(id,idx,v,el){var s=pmcpServer(id);if(s&&s.tools&&s.tools[idx]&&['readonly','confirm','write'].includes(v)){var old=s.tools[idx].permission;s.tools[idx].permission=v;if(!pmcpSave()){s.tools[idx].permission=old;if(el)el.value=old||'confirm';pmcpSaveNotice();}}}
function pmcpToggleTool(id,idx,on,el){var s=pmcpServer(id);if(!s||!s.tools||!s.tools[idx])return;var t=s.tools[idx],old=t.enabled;t.enabled=!!on;if(!pmcpSave()){t.enabled=old;if(el)el.checked=old===true;pmcpSaveNotice();}pmcpRefreshCount(id);}
function pmcpAddServer() {
  if(!pmcpCanCloseEditor())return;
  if(pmcpState.servers.length>=20){pnotify({title:PI18n.t("d6d2717e47a0b5"),icon:'⚠️'});return;}
  var srv = { id: 'mcp_' + Date.now().toString(36), name: '新服务器', url: '', apiKey: '', headers: '', enabled: true, scope: { agents: {}, topics: {} }, tools: [] };
  pmcpState.servers.push(srv);
  pmcpSave();
  prMcpManager(srv.id);
}
function pmcpDelServer(id) {
  var s = pmcpServer(id); if (!s) return;
  if (!confirm(PI18n.t("5fb22d6aa0c254") + (s.name || '') + '」？')) return;
  var _v = _pmcpVault();
  if (_v) { _v.remove('mcp:' + id + ':apiKey'); _v.remove('mcp:' + id + ':headers'); }
  pmcpState.servers = pmcpState.servers.filter(function (x) { return x.id !== id; });
  delete _pmcpSel[id];
  delete _pmcpSessions[id];
  if (_pmcpEditId === id) _pmcpEditId = null;
  if (_pmcpToolsId === id) _pmcpToolsId = null;
  if (_pmcpScopeId === id) _pmcpScopeId = null;
  pmcpSave(); prMcpManager();
}
async function pmcpSaveServer(id) {
  var s = pmcpServer(id); if (!s) return;
  var vault=_pmcpVault(),form=document.getElementById('pmcpCredentialForm');if(vault&&(!vault.tokenReady()||(form&&form.dataset.vaultPending==='1'))){if(vault.tokenReady()){_pmcpHydrate();prMcpManager(id);}if(typeof pnotify==='function')pnotify({title:PI18n.t("a719939d161e07"),icon:'⚠️'});return;}
  var g = function (i) { var e = document.getElementById(i); return e ? e.value.trim() : ''; };
  s.name = g('pmcpName') || s.name;
  s.group=g('pmcpGroup').slice(0,40);s.note=g('pmcpNote').slice(0,200);
  s.url = g('pmcpUrl');
  s.apiKey = g('pmcpKey');
  s.headers = g('pmcpHeaders');
  if (s.url) {
    var urlErr = pmcpValidateUrl(s.url);
    if (urlErr) {
      if (typeof pnotify === 'function') pnotify({ title: PI18n.t("58a01ab95ec05c"), text: urlErr, icon: '⚠️' });
      if(!pmcpSave(id)){pmcpSaveNotice();return;}
      prMcpManager(id);
      return;
    }
  }
  delete _pmcpSessions[id];
  if(!pmcpSave(id)){pmcpSaveNotice();return;}
  _pmcpEditId=null;prMcpManager(null);pmcpScrollCard(id);
  await pmcpFetchUI(id, null, false);
}
async function pmcpFetchUI(id, btn, keepEdit) {
  if (btn) { btn.disabled = true; btn.textContent = PI18n.t("0f201b88ab6adf"); }
  var r = await pmcpFetchTools(id);
  if (typeof pnotify === 'function') {
    pnotify(r.ok
      ? { title: PI18n.s('✅ 工具已拉取'), text: PI18n.t("6928e9e818ca6f",{count:r.count})+(r.newCount?PI18n.t("b5938c71e06ca8",{count:r.newCount}):''), icon: '🔌' }
      : { title: PI18n.s('❌ 拉取失败'), text: r.error || '', icon: '⚠️' });
  }
  prMcpManager(_pmcpEditId);
}
pmcpLoad();
// token 注入晚于脚本: 就绪后重新读一遍(旧明文已迁密钥库, 这里补回内存)
try {
  if (typeof PKeyVault !== 'undefined' && PKeyVault.available()) {
    PKeyVault.ready().then(function (ok) { if (ok) pmcpLoad(); });
  }
} catch (e) {}
