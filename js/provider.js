// ===== Model channels: 3 formats only (OpenAI / Claude / Gemini) =====
// No vendor presets. User adds channels: name + format + Base URL + Key,
// then fetches the model list from the endpoint.
// Legacy 12-provider configs are migrated (name/base/key/model preserved).

var PFORMATS = {
  openai: { name: 'OpenAI 格式', hint: 'https://api.openai.com/v1 或任意兼容中转' },
  claude: { name: 'Claude 格式', hint: 'https://api.anthropic.com/v1' },
  gemini: { name: 'Gemini 格式', hint: 'https://generativelanguage.googleapis.com/v1beta' }
};
var PROVIDERS = {}; // presets removed; back-compat stub

var providerConfigs = [];
var activeProviderId = '';
var activeModelId = '';
var _pLoadFailed = false;   // global_settings 读取失败：禁止 psave 拿空配置覆盖真数据
var _pGsExtra = {};         // global_settings 里不认识的字段，保存时原样带回不吞掉
var _pSaveErrAt = 0;

function pnormBase(u) {
  u = String(u || '').trim().replace(/\/+$/, '');
  u = u.replace(/\/(chat\/completions|messages)$/, '');
  u = u.replace(/\/models\/[^/]+:(generateContent|streamGenerateContent).*$/, '');
  return u;
}
function pinferFormat(cfg) {
  if (cfg && PFORMATS[cfg.format]) return cfg.format;
  var id = (cfg && cfg.id) || '', base = (cfg && cfg.baseUrl) || '';
  if (id === 'claude' || /anthropic/.test(base)) return 'claude';
  if (id === 'gemini' || /generativelanguage/.test(base)) return 'gemini';
  return 'openai';
}
function pgetActive() {
  return providerConfigs.find(function (x) { return x.id === activeProviderId; }) || providerConfigs[0] || null;
}
function pgetById(id) { return providerConfigs.find(function (x) { return x.id === id; }); }
function psyncGlobals() {
  var p = pgetActive();
  if (p) {
    if (typeof apiKey !== 'undefined') apiKey = p.apiKey || '';
    // 模型绑定渠道：当前模型永远是当前渠道自己的，切渠道不许把上一家的模型带过来
    activeModelId = p.model || '';
    if (typeof modelName !== 'undefined') modelName = activeModelId;
  }
}
// 第6步 Key 系统密钥库: 安卓版渠道 Key 存 Keystore, 落盘配置里清空;
// HTML 版无密钥库, 保留本机明文(帮助明说别在公用电脑填)。
function _pvault() {
  return (typeof PKeyVault !== 'undefined' && PKeyVault.available()) ? PKeyVault : null;
}
async function _pvaultReady() {
  var v = _pvault();
  if (v) { try { await v.ready(); } catch (e) {} }
  return v;
}
// 读配置后: 明文 Key 迁进密钥库; 空 Key 从密钥库补回内存。
// 返回 true 表示落盘配置里还有明文需要重写 scrub。
function _pvaultHydrate() {
  var v = _pvault();
  if (!v) return false;
  var scrub = false;
  providerConfigs.forEach(function (c) {
    if (c.apiKey) {
      if (v.set('provider:' + c.id, c.apiKey)) scrub = true;
      // 密钥库写失败: 明文留在配置里兜底, 不丢 Key
    } else {
      var k = v.get('provider:' + c.id);
      if (k) c.apiKey = k;
    }
  });
  return scrub;
}

function pmigrateConfigs(list, activeId) {
  var kept = [];
  (list || []).forEach(function (c) {
    if (!c) return;
    var hasKey = !!(c.apiKey && String(c.apiKey).trim());
    if (!hasKey && c.id !== activeId && c.format === undefined && list.length > 3) return;
    var cid = c.id || ('ch_' + Math.random().toString(36).slice(2, 8));
    while (kept.some(function (x) { return x.id === cid; })) {
      cid = cid + '_' + Math.random().toString(36).slice(2, 5);
    }
    kept.push({
      id: cid,
      name: c.name || '我的渠道',
      format: pinferFormat(c),
      apiKey: c.apiKey || '',
      baseUrl: pnormBase(c.baseUrl || ''),
      model: c.model || '',
      customModels: Array.isArray(c.customModels) ? c.customModels : []
    });
  });
  if (!kept.length) kept = [{ id: 'ch_default', name: '我的渠道', format: 'openai', apiKey: '', baseUrl: '', model: '', customModels: [] }];
  return kept;
}
async function pinit() {
  await _pvaultReady();
  var gs;
  try {
    gs = await idbGet('global_settings');
  } catch (e) {
    // 读取失败 ≠ 没有配置。保留内存里已有的渠道（切换房间会反复 pinit），
    // 并立门闩禁止 psave 用空配置覆盖磁盘上的真渠道/Key。
    _pLoadFailed = true;
    if (!providerConfigs.length) {
      providerConfigs = [{ id: 'ch_default', name: '我的渠道', format: 'openai', apiKey: '', baseUrl: '', model: '', customModels: [] }];
      activeProviderId = 'ch_default';
    }
    if (typeof pnotify === 'function') {
      pnotify({ title: PI18n.t("95802bd695f2c9"), text: PI18n.t("7bf1378337fbdf"), icon: '⚠️' });
    }
    psyncGlobals();
    return false;
  }
  _pLoadFailed = false;
  if (gs && typeof gs === 'object') _pGsExtra = gs;
  // 恢复温度 / topP（以前只存不读，重启就回默认值）
  if (gs && typeof gs.temperature === 'number' && isFinite(gs.temperature) && typeof temperature !== 'undefined') {
    temperature = Math.min(2, Math.max(0, gs.temperature));
  }
  if (gs && typeof gs.topP === 'number' && isFinite(gs.topP) && typeof topP !== 'undefined') {
    topP = Math.min(1, Math.max(0, gs.topP));
  }
  if (gs && Array.isArray(gs.providerConfigs) && gs.providerConfigs.length) {
    providerConfigs = pmigrateConfigs(gs.providerConfigs, gs.activeProviderId);
    activeProviderId = pgetById(gs.activeProviderId) ? gs.activeProviderId : providerConfigs[0].id;
    var act = pgetActive();
    activeModelId = (act && act.model) || '';
    if (_pvaultHydrate() || (gs.apiKey && _pvault())) await psave();
  } else if (gs && (gs.apiKey || gs.modelName)) {
    // 老版本单 Key 迁移
    providerConfigs = [{ id: 'ch_default', name: '我的渠道', format: 'openai', apiKey: gs.apiKey || '', baseUrl: gs.apiKey ? 'https://api.deepseek.com/v1' : '', model: gs.modelName || '', customModels: [] }];
    activeProviderId = 'ch_default';
    activeModelId = gs.modelName || '';
    await psave();
  } else if (!gs) {
    // 真·首次运行才建默认渠道并落盘；gs 存在但结构异常时只在内存建，
    // 不覆盖磁盘（里面可能有别的版本写的字段）。
    providerConfigs = [{ id: 'ch_default', name: '我的渠道', format: 'openai', apiKey: '', baseUrl: '', model: '', customModels: [] }];
    activeProviderId = 'ch_default';
    activeModelId = '';
    await psave();
  } else {
    providerConfigs = [{ id: 'ch_default', name: '我的渠道', format: 'openai', apiKey: '', baseUrl: '', model: '', customModels: [] }];
    activeProviderId = 'ch_default';
    activeModelId = '';
  }
  psyncGlobals();
  return true;
}
async function psave() {
  if (_pLoadFailed) {
    // 读失败期间拒绝覆盖：宁可这次改动没存，也不能把真渠道抹掉
    if (Date.now() - _pSaveErrAt > 10000 && typeof pnotify === 'function') {
      _pSaveErrAt = Date.now();
      pnotify({ title: PI18n.t("fb5c363b876634"), text: PI18n.t("d285ad21f7e3ac"), icon: '⚠️' });
    }
    return false;
  }
  await _pvaultReady();
  var _vault = _pvault();
  var _cfgsToSave = providerConfigs;
  var _topKey = (pgetActive() && pgetActive().apiKey) || '';
  if (_vault) {
    // Key 先进密钥库, 成功才在落盘副本里清空; 写失败的渠道保留明文兜底
    _cfgsToSave = providerConfigs.map(function (c) {
      var copy = Object.assign({}, c);
      if (!c.apiKey) { _vault.remove('provider:' + c.id); }
      else if (_vault.set('provider:' + c.id, c.apiKey)) copy.apiKey = '';
      return copy;
    });
    var _actCopy = _cfgsToSave.find(function (c) { return c.id === activeProviderId; });
    if (_actCopy && !_actCopy.apiKey) _topKey = '';
  }
  var toSave = Object.assign({}, _pGsExtra, {
    apiKey: _topKey,
    modelName: activeModelId,
    temperature: (typeof temperature !== 'undefined' ? temperature : 0.92),
    topP: (typeof topP !== 'undefined' ? topP : 1.0),
    providerConfigs: _cfgsToSave,
    activeProviderId: activeProviderId,
    activeModelId: activeModelId
  });
  try {
    await idbPut('global_settings', toSave);
    _pGsExtra = toSave;
  } catch (e) {
    if (Date.now() - _pSaveErrAt > 10000 && typeof pnotify === 'function') {
      _pSaveErrAt = Date.now();
      pnotify({ title: PI18n.t("e4d6c9b49c2852"), text: (e && e.message) || PI18n.t("6a17efacc8a144"), icon: '⚠️' });
    }
    psyncGlobals();
    return false;
  }
  psyncGlobals();
  return true;
}
function pswitchProvider(id) {
  if (pgetById(id)) {
    activeProviderId = id;
    var p = pgetActive();
    if (p) activeModelId = p.model || '';
    psyncGlobals(); psave();
  }
}
function psetModel(modelId) {
  activeModelId = modelId;
  var p = pgetActive();
  if (p) p.model = modelId;
  if (typeof modelName !== 'undefined') modelName = modelId;
  psave();
}
function paddChannel(name, format) {
  var ch = { id: 'ch_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name || '新渠道', format: PFORMATS[format] ? format : 'openai', apiKey: '', baseUrl: '', model: '', customModels: [] };
  providerConfigs.push(ch);
  activeProviderId = ch.id; activeModelId = '';
  psyncGlobals(); psave();
  return ch;
}
function pdelChannel(id) {
  if (providerConfigs.length <= 1) return false;
  var _v = _pvault(); if (_v) _v.remove('provider:' + id);
  providerConfigs = providerConfigs.filter(function (c) { return c.id !== id; });
  if (activeProviderId === id) { activeProviderId = providerConfigs[0].id; activeModelId = providerConfigs[0].model || ''; }
  psyncGlobals(); psave();
  return true;
}

// ── 工具调用（MCP 等）：内部统一格式 ──
// 工具定义 {name,description,inputSchema}；
// 消息 {role:'assistant',content,toolCalls:[{id,name,args}]}
//      {role:'tool',toolCallId,name,content}
function ptoolSchema(schema, format) {
  var s = (schema && typeof schema === 'object') ? JSON.parse(JSON.stringify(schema)) : {};
  if (!s.type) s.type = 'object';
  if (s.type === 'object' && !s.properties) s.properties = {};
  (function clean(o) {
    if (!o || typeof o !== 'object') return;
    delete o.$schema; delete o.additionalProperties; delete o.examples; delete o.example;
    if (format === 'gemini') { delete o.format; delete o.default; delete o.title; }
    Object.keys(o).forEach(function (k) {
      if (o[k] && typeof o[k] === 'object') clean(o[k]);
    });
  })(s);
  return s;
}
function ptoolsForFormat(format, tools) {
  if (!tools || !tools.length) return null;
  if (format === 'claude') return tools.map(function (t) {
    return { name: t.name, description: t.description || t.name, input_schema: ptoolSchema(t.inputSchema, format) };
  });
  if (format === 'gemini') return [{ functionDeclarations: tools.map(function (t) {
    return { name: t.name, description: t.description || t.name, parameters: ptoolSchema(t.inputSchema, format) };
  }) }];
  return tools.map(function (t) {
    return { type: 'function', function: { name: t.name, description: t.description || t.name, parameters: ptoolSchema(t.inputSchema, format) } };
  });
}
function pextractToolCalls(format, data) {
  var out = [];
  if (!data) return out;
  if (format === 'claude') {
    (data.content || []).forEach(function (b) {
      if (b.type === 'tool_use') out.push({ id: b.id || ('call_' + out.length), name: b.name, args: b.input || {} });
    });
  } else if (format === 'gemini') {
    var c = data.candidates && data.candidates[0];
    ((c && c.content && c.content.parts) || []).forEach(function (p) {
      if (p.functionCall) out.push({
        id: p.functionCall.id || ('call_' + out.length + '_' + p.functionCall.name),
        name: p.functionCall.name, args: p.functionCall.args || {}
      });
    });
  } else {
    var m = data.choices && data.choices[0] && data.choices[0].message;
    ((m && m.tool_calls) || []).forEach(function (tc) {
      var args = {};
      try { args = JSON.parse((tc.function && tc.function.arguments) || '{}'); } catch (e) { args = {}; }
      out.push({ id: tc.id || ('call_' + out.length), name: tc.function && tc.function.name, args: args });
    });
  }
  return out.filter(function (t) { return t.name; });
}
function pbuildRequest(provider, messages, opts) {
  opts = opts || {};
  var format = pinferFormat(provider);
  var base = pnormBase(provider.baseUrl);
  var model = opts.model || provider.model || activeModelId;
  var isStream = opts.stream !== false;
  var temp = opts.temperature !== undefined ? opts.temperature : (typeof temperature !== 'undefined' ? temperature : 0.92);
  var topPv = opts.topP !== undefined ? opts.topP : (typeof topP !== 'undefined' ? topP : 1.0);
  var maxTokens = opts.maxTokens || (isStream ? 400 : 1200);
  var sys = '', chat = [];
  (messages || []).forEach(function (m) {
    if (m.role === 'system') sys += (sys ? '\n' : '') + (m.content || '');
    else chat.push(m);
  });
  if (format === 'claude') {
    var cmsgs = [];
    chat.forEach(function (m) {
      if (m.role === 'tool') {
        var block = { type: 'tool_result', tool_use_id: m.toolCallId, content: String(m.content || '') };
        var last = cmsgs[cmsgs.length - 1];
        if (last && last.role === 'user' && Array.isArray(last.content) && last.content[0] && last.content[0].type === 'tool_result') last.content.push(block);
        else cmsgs.push({ role: 'user', content: [block] });
      } else if (m.role === 'assistant' && m.toolCalls && m.toolCalls.length) {
        var blocks = [];
        if (m.content) blocks.push({ type: 'text', text: m.content });
        m.toolCalls.forEach(function (tc) { blocks.push({ type: 'tool_use', id: tc.id, name: tc.name, input: tc.args || {} }); });
        cmsgs.push({ role: 'assistant', content: blocks });
      } else {
        cmsgs.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content || '' });
      }
    });
    var body = { model: model, max_tokens: maxTokens, temperature: temp, stream: isStream, messages: cmsgs };
    var ctools = ptoolsForFormat('claude', opts.tools);
    if (ctools) body.tools = ctools;
    if (sys) body.system = sys;
    return { format: format, url: base + '/messages',
      headers: { 'Content-Type': 'application/json', 'x-api-key': provider.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: body };
  }
  if (format === 'gemini') {
    var contents = [];
    chat.forEach(function (m) {
      var role = m.role === 'assistant' ? 'model' : 'user';
      var parts = [];
      if (m.role === 'tool') {
        parts.push({ functionResponse: { name: m.name, response: { result: String(m.content || '') } } });
      } else {
        if (m.content) parts.push({ text: m.content });
        if (m.toolCalls) m.toolCalls.forEach(function (tc) {
          parts.push({ functionCall: { name: tc.name, args: tc.args || {} } });
        });
        if (!parts.length) parts.push({ text: '' });
      }
      var prev = contents[contents.length - 1];
      if (prev && prev.role === role && m.role !== 'tool' &&
          prev.parts.length === 1 && prev.parts[0].text !== undefined &&
          parts.length === 1 && parts[0].text !== undefined) {
        prev.parts[0].text += '\n' + parts[0].text;
      } else if (prev && prev.role === role && m.role === 'tool') {
        prev.parts = prev.parts.concat(parts);
      } else contents.push({ role: role, parts: parts });
    });
    if (!contents.length) contents.push({ role: 'user', parts: [{ text: '你好' }] });
    var gbody = { contents: contents, generationConfig: { temperature: temp, topP: topPv, maxOutputTokens: maxTokens } };
    var gtools = ptoolsForFormat('gemini', opts.tools);
    if (gtools) gbody.tools = gtools;
    if (sys) gbody.systemInstruction = { parts: [{ text: sys }] };
    var action = isStream ? ':streamGenerateContent?alt=sse' : ':generateContent';
    return { format: format, url: base + '/models/' + encodeURIComponent(model) + action,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': provider.apiKey }, body: gbody };
  }
  var omsgs = (messages || []).map(function (m) {
    if (m.role === 'tool') return { role: 'tool', tool_call_id: m.toolCallId, content: String(m.content || '') };
    if (m.role === 'assistant' && m.toolCalls && m.toolCalls.length) return {
      role: 'assistant', content: m.content || null,
      tool_calls: m.toolCalls.map(function (tc) {
        return { id: tc.id, type: 'function', function: { name: tc.name, arguments: JSON.stringify(tc.args || {}) } };
      })
    };
    return { role: m.role, content: m.content || '' };
  });
  var obody = { model: model, messages: omsgs, temperature: temp, top_p: topPv, max_tokens: maxTokens, stream: isStream };
  var otools = ptoolsForFormat('openai', opts.tools);
  if (otools) { obody.tools = otools; obody.tool_choice = 'auto'; }
  return { format: 'openai', url: base + '/chat/completions',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + provider.apiKey },
    body: obody };
}
function pextractText(format, data) {
  if (!data) return '';
  if (format === 'claude') return (data.content || []).map(function (b) { return b.text || ''; }).join('');
  if (format === 'gemini') {
    var c = data.candidates && data.candidates[0];
    return ((c && c.content && c.content.parts) || []).map(function (p) { return p.text || ''; }).join('');
  }
  return (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
}
function pextractChunk(format, json) {
  if (!json) return null;
  if (format === 'claude') return (json.type === 'content_block_delta' && json.delta && json.delta.text) || null;
  if (format === 'gemini') return pextractText('gemini', json) || null;
  return (json.choices && json.choices[0] && json.choices[0].delta && json.choices[0].delta.content) || null;
}
// 带超时的 fetch：外部 signal（用户停止）与超时分开标记，
// 超时抛 TimeoutError，不会被上层误认成用户主动取消。
function _pfetch(url, init, timeoutMs, externalSignal) {
  var ctl = new AbortController();
  var timedOut = false;
  var timer = null;
  function arm() {
    if (timer) clearTimeout(timer);
    if (timeoutMs > 0) {
      timer = setTimeout(function () { timedOut = true; ctl.abort(); }, timeoutMs);
    }
  }
  function onExtAbort() { ctl.abort(); }
  if (externalSignal) {
    if (externalSignal.aborted) ctl.abort();
    else externalSignal.addEventListener('abort', onExtAbort, { once: true });
  }
  arm();
  var p = fetch(url, Object.assign({}, init, { signal: ctl.signal })).catch(function (e) {
    if (timedOut) {
      var te = new Error('请求超时（' + Math.round(timeoutMs / 1000) + ' 秒无响应）');
      te.name = 'TimeoutError';
      throw te;
    }
    throw e;
  });
  return {
    promise: p,
    touch: arm,   // 流式收到数据就续期（空闲超时，不是总时长）
    done: function () {
      if (timer) clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onExtAbort);
    },
    isTimedOut: function () { return timedOut; },
    timeoutError: function () {
      var te = new Error('请求超时（' + Math.round(timeoutMs / 1000) + ' 秒无响应）');
      te.name = 'TimeoutError';
      return te;
    }
  };
}
// 所有能发言的地方都走这里：统一注入真实时间+本地真实天气（opts.noContext 可关）
function pchatCompletionFull(messages, opts, callbacks) {
  opts = opts || {};
  // 上下文压缩 + Token 硬预算：所有能发言的地方统一走这里，一处拦截全覆盖。
  var msgs0 = messages;
  if (typeof phard !== 'undefined' && !opts.noCompress) {
    try { msgs0 = phard.compressMessages(messages); } catch (e) { msgs0 = messages; }
  }
  if (typeof phard !== 'undefined' && !opts.bypassBudget) {
    var estIn = 0;
    try { estIn = phard.msgsTokens(msgs0); } catch (e2) {}
    var blocked = null;
    try { blocked = phard.budgetCheck(estIn); } catch (e3) {}
    if (blocked) {
      var berr = new Error('💰 ' + blocked.reason + '，已停止本次 API 调用');
      berr.code = 'BUDGET_EXCEEDED';
      if (typeof showToast === 'function') showToast(berr.message);
      if (callbacks && callbacks.onError) callbacks.onError(berr);
      return Promise.reject(berr);
    }
    try { phard.budgetRecord(estIn); } catch (e4) {}
  }
  var ready = (typeof pcontextReady === 'function' && !opts.noContext)
    ? pcontextReady() : Promise.resolve();
  return ready.then(function () {
    var msgs = (typeof pinjectContext === 'function' && !opts.noContext)
      ? pinjectContext(msgs0) : msgs0;
    return _pchatCompletionFullInner(opts.replyLanguage&&typeof PI18n!=='undefined'?PI18n.withReplyInstruction(msgs):msgs, opts, callbacks);
  }).then(function (r) {
    if (typeof phard !== 'undefined' && r && r.text) {
      try { phard.budgetAddOutput(r.text); } catch (e5) {}
    }
    return r;
  });
}
function _pchatCompletionFullInner(messages, opts, callbacks) {
  opts = opts || {}; callbacks = callbacks || {};
  var provider = opts.provider || pgetActive();
  if (!provider || !provider.apiKey || !provider.baseUrl) {
    var err = new Error('未设置 API Key / Base URL');
    if (callbacks.onError) callbacks.onError(err);
    return Promise.reject(err);
  }
  // 模型绑定渠道：没显式指定渠道时，opts.model 若不属于当前渠道
  // （切渠道后残留的旧模型名），改用当前渠道自己的模型，不串渠道发。
  if (!opts.provider && opts.model && provider.model && opts.model !== provider.model &&
      Array.isArray(provider.customModels) && provider.customModels.length &&
      provider.customModels.indexOf(opts.model) < 0) {
    opts = Object.assign({}, opts, { model: provider.model });
  }
  if (!opts.model && !provider.model) {
    var merr = new Error('未选择模型');
    if (callbacks.onError) callbacks.onError(merr);
    return Promise.reject(merr);
  }
  var req = pbuildRequest(provider, messages, opts);
  var isStream = opts.stream !== false;
  var timeoutMs = opts.timeoutMs || (isStream ? 90000 : 120000);
  return new Promise(function (resolve, reject) {
    var fullText = '';
    var settled = false;
    function fail(e) {
      if (settled) return; settled = true;
      try{if (callbacks.onError) callbacks.onError(e)}catch(x){}
      reject(e);
    }
    function succeed(v) {
      if (settled) return; settled = true;
      try{if (callbacks.onDone) callbacks.onDone(fullText)}catch(x){reject(x);return}
      resolve(v);
    }
    var fx = _pfetch(req.url,
      { method: 'POST', headers: req.headers, body: JSON.stringify(req.body) },
      timeoutMs, opts.signal);
    fx.promise.then(function (resp) {
      if (!resp.ok) {
        return resp.text().catch(function () { return ''; }).then(function (bodyText) {
          fx.done();
          if (typeof papiErrorToast === 'function') papiErrorToast(resp.status);
          var detail = '';
          try {
            var ej = JSON.parse(bodyText);
            detail = (ej.error && (ej.error.message || ej.error.type)) || ej.message || '';
          } catch (e2) { detail = String(bodyText || '').slice(0, 160); }
          var e = new Error('API error ' + resp.status + (detail ? '：' + String(detail).slice(0, 200) : ''));
          e.status = resp.status;
          fail(e);
        });
      }
      if (!isStream || !resp.body || /application\/json/i.test(resp.headers.get('content-type')||'')) {
        return resp.text().then(function (bodyText) {
          fx.done();
          var data;
          try { data = JSON.parse(bodyText); }
          catch (e2) { fail(new Error('接口返回了无法解析的内容')); return; }
          if (data && data.error) {
            var e3 = new Error((data.error.message || 'API 返回错误'));
            var erCode=Number(data.error.status||data.error.code);
            e3.status=erCode>=400&&erCode<=599?erCode:(resp.status>=400?resp.status:500);
            fail(e3); return;
          }
          fullText = pextractText(req.format, data);
          var toolCalls = pextractToolCalls(req.format, data);
          if (callbacks.onChunk && fullText) callbacks.onChunk(fullText);
          succeed({ text: fullText, toolCalls: toolCalls, raw: data });
        }).catch(function (e) { fx.done(); fail(fx.isTimedOut() ? fx.timeoutError() : e); });
      }
      var reader = resp.body.getReader();
      var decoder = new TextDecoder();
      var buffer = '';
      var dataLines = [];
      function dispatchEvent() {
        if (!dataLines.length) return;
        var s = dataLines.join('\n').trim();
        dataLines = [];
        if (!s || s === '[DONE]') return;
        var parsed = null;
        try { parsed = [JSON.parse(s)]; } catch (e) {
          // 个别中转只用单换行分隔 data 行：逐行兜底解析
          parsed = s.split('\n').map(function (ln) {
            try { return JSON.parse(ln); } catch (e2) { return null; }
          }).filter(Boolean);
        }
        parsed.forEach(function (json) {
          if(!json)return;
          if(json.error||json.type==='error'){
            var info=json.error||json;
            var err=new Error('API streaming error');
            var raw=String(info.status||info.code||info.type||'');
            var status=Number(raw);
            if(status>=400&&status<=599)err.status=status;
            else if(/rate.limit|overload|too.many/i.test(raw))err.status=429;
            else if(/auth|key|permission/i.test(raw))err.status=401;
            else err.status=500;
            throw err;
          }
          var chunk = pextractChunk(req.format, json);
          if (chunk) { fullText += chunk; if (callbacks.onChunk) callbacks.onChunk(chunk); }
        });
      }
      function feed(text, flush) {
        buffer += text;
        var lines = buffer.split('\n');
        buffer = flush ? '' : (lines.pop() || '');
        if (flush && lines.length && lines[lines.length - 1] === '') lines.pop();
        lines.forEach(function (line) {
          line = line.replace(/\r$/, '');
          if (line === '') { dispatchEvent(); return; }
          if (line.indexOf('data:') === 0) dataLines.push(line.slice(5).replace(/^ /, ''));
        });
        if (flush) {
          // 残行 flush：最后一行没有换行符也要处理，不能丢掉结尾几个字
          if (buffer) {
            var last = buffer.replace(/\r$/, '');
            if (last.indexOf('data:') === 0) dataLines.push(last.slice(5).replace(/^ /, ''));
            buffer = '';
          }
          dispatchEvent();
        }
      }
      (function pump() {
        reader.read().then(function (d) {
          if (d.done) {
            feed(decoder.decode(), true);
            fx.done();
            succeed({ text: fullText, toolCalls: [] });
            return;
          }
          fx.touch();
          feed(decoder.decode(d.value, { stream: true }), false);
          pump();
        }).catch(function (e) {
          fx.done();try{reader.cancel().catch(function(){})}catch(x){}
          // 中途断流：已收到的部分保留给上层（fullText 在回调里已流出），
          // 错误照常抛出，由上层决定保留半截还是报错。
          fail(fx.isTimedOut() ? fx.timeoutError() : e);
        });
      })();
    }).catch(function (e) { fx.done(); fail(e); });
  });
}
function pchatCompletion(messages, opts, callbacks) {
  return pchatCompletionFull(messages, opts, callbacks).then(function (r) { return r.text; });
}
function pCompatFetch(init) {
  var body = {};
  try { body = JSON.parse((init && init.body) || '{}'); } catch (e) {}
  return pchatCompletion(body.messages || [], {
    stream: false, model: body.model, temperature: body.temperature,
    topP: body.top_p, maxTokens: body.max_tokens, signal: init && init.signal
  }).then(function (text) {
    return { ok: true, status: 200, json: function () { return Promise.resolve({ choices: [{ message: { content: text || '' } }] }); } };
  }).catch(function (e) {
    return { ok: false, status: e.status || 0, json: function () { return Promise.resolve({}); } };
  });
}
function pmodelsRequest(cfg) {
  var format = pinferFormat(cfg);
  var base = pnormBase(cfg.baseUrl);
  if (format === 'claude') return { format: format, url: base + '/models',
    headers: { 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } };
  if (format === 'gemini') return { format: format, url: base + '/models', headers: { 'x-goog-api-key': cfg.apiKey } };
  return { format: format, url: base + '/models', headers: { 'Authorization': 'Bearer ' + cfg.apiKey } };
}
function pparseModels(format, data) {
  if (format === 'gemini') {
    return (data.models || []).filter(function (m) {
      return !m.supportedGenerationMethods || m.supportedGenerationMethods.indexOf('generateContent') >= 0;
    }).map(function (m) {
      var id = String(m.name || '').replace(/^models\//, '');
      return { id: id, label: m.displayName || id };
    }).filter(function (m) { return m.id; });
  }
  return (data.data || []).map(function (m) { return { id: m.id, label: m.display_name || m.id }; })
    .filter(function (m) { return m.id; });
}
async function pfetchModels(providerId) {
  var cfg = pgetById(providerId) || pgetActive();
  if (!cfg) return { ok: false, error: '渠道不存在' };
  if (!cfg.baseUrl) return { ok: false, error: '请先填 Base URL' };
  if (!cfg.apiKey) return { ok: false, error: '请先设置 API Key' };
  try {
    var req = pmodelsRequest(cfg);
    var fx = _pfetch(req.url, { headers: req.headers }, 30000, null);
    var resp = await fx.promise;
    fx.done();
    if (!resp.ok) return { ok: false, error: '获取失败 HTTP ' + resp.status, status: resp.status };
    var models = pparseModels(req.format, await resp.json());
    if (!models.length) return { ok: false, error: '接口返回了空模型列表' };
    cfg.customModels = models.map(function (m) { return m.id; });
    // 只在没选过模型时默认第一个；用户手填/已选的模型哪怕不在列表里也不擅自换掉
    if (!cfg.model) cfg.model = cfg.customModels[0];
    if (cfg.id === activeProviderId) activeModelId = cfg.model;
    await psave();
    return { ok: true, models: models };
  } catch (e) { return { ok: false, error: e.message || '网络错误' }; }
}
async function ptestKey(providerId) {
  var r = await pfetchModels(providerId);
  return { ok: r.ok, status: r.status || (r.ok ? 200 : 0), error: r.error, count: r.models ? r.models.length : 0 };
}
