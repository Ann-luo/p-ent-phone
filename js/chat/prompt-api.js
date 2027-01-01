// ===== js/chat/prompt-api.js — 系统提示词 + API 调用 =====
// 阶段1拆分: 原 index.html 内联脚本第 1956-2408 行, 顺序与全局作用域不变。
// ====================================================================
//  DeepSeek API
// ====================================================================
// ── AI 多条消息（像真人连发）配置：设置里可控开关/最多条数/节奏 ──
// 一次 API 调用生成、前端分条上屏，不额外烧 API；条数上限防刷屏。
function pmultiCfg() {
  var d = { on: true, max: 5, pace: 'natural' };
  try {
    var raw = PStore.ls.getRaw('pent_multi_msg');
    if (raw) { var o = JSON.parse(raw); if (o && typeof o === 'object') d = Object.assign(d, o); }
  } catch (e) {}
  d.on = d.on !== false;
  d.max = Math.max(2, Math.min(6, parseInt(d.max, 10) || 5));
  if (['fast','natural','slow'].indexOf(d.pace) < 0) d.pace = 'natural';
  return d;
}
function pmultiSet(patch) {
  var c = Object.assign(pmultiCfg(), patch || {});
  c.max = Math.max(2, Math.min(6, parseInt(c.max, 10) || 5));
  try {
    PStore.ls.setJSON('pent_multi_msg', c);
  } catch (e) {}
  if (typeof invalidatePromptCache === 'function') invalidatePromptCache();
  return c;
}
window.pmultiCfg = pmultiCfg; window.pmultiSet = pmultiSet;
// ── AI 自定义签名 + 心理活动：均默认关 ──
// 签名开启后按角色人设+当前话题调用一次模型 API 生成并缓存（切角色/话题或点签名才重新生成），会产生少量 token 费用。
// 心理活动开启后不额外调用 API：同一次回复多输出一句 [INNER]，只多少量输出 token。
function pchatExtrasCfg(){var d={sigOn:false,innerOn:false};try{var raw=PStore.ls.getRaw('pent_chat_extras');if(raw){var o=JSON.parse(raw);if(o&&typeof o==='object')d=Object.assign(d,o)}}catch(e){}d.sigOn=d.sigOn===true;d.innerOn=d.innerOn===true;return d}
function pchatExtrasSet(patch){var c=Object.assign(pchatExtrasCfg(),patch||{});try{PStore.ls.setJSON('pent_chat_extras',c)}catch(e){}if(typeof invalidatePromptCache==='function')invalidatePromptCache();if(typeof psigRefresh==='function')psigRefresh(true);if(typeof renderMessages==='function')try{renderMessages(false)}catch(e){}return c}
var _psigBusy=false;
function psigCache(){try{return JSON.parse(PStore.ls.getRaw('pent_ai_signature')||'{}')||{}}catch(e){return {}}}
function psigKey(){try{var c=typeof cur==='function'?cur():{};return (c.aid||'bres')+'::'+(c.rid||'default')}catch(e){return 'bres::default'}}
function psigRefresh(force){
  var st=document.getElementById('statusText');if(!st)return;
  if(!pchatExtrasCfg().sigOn){st.textContent='';st.style.display='none';return}
  st.style.display='';
  var key=psigKey(),cache=psigCache();
  if(cache[key]&&!force){st.textContent=cache[key];return}
  if(_psigBusy)return;
  if(typeof pchatCompletion!=='function'){st.textContent='';st.style.display='none';return}
  _psigBusy=true;st.textContent=PI18n.t("7165d86c0106e0");
  var agent=(typeof getCurrentAgent==='function')?getCurrentAgent():{};
  var topicName='';try{topicName=(typeof cur==='function'&&cur().room&&cur().room.name)||''}catch(e){}
  var recent='';try{recent=(messages||[]).slice(-6).map(function(m){return (m.role==='user'?'她':'你')+'：'+String(m.text||'').slice(0,80)}).join('\n')}catch(e){}
  var sys='你是「'+(agent.name||'AI助手')+'」。人设：'+String(agent.personaTemplate||agent.persona||'').slice(0,1200)+'\n当前话题：'+(topicName||'日常')+'。请按你的人设和这个话题，写一句只属于你此刻的聊天签名，8到28个汉字，像真人微信签名，不要套模板、不要解释、不要引号、不要表情堆砌，只输出签名本身。';
  pchatCompletion([{role:'system',content:sys},{role:'user',content:recent?('最近聊天：\n'+recent):'写一句此刻的签名。'}],{stream:false,maxTokens:80,temperature:0.9}).then(function(t){
    var sig=String(t||'').trim().replace(/^["“]|["”]$/g,'').split('\n')[0].slice(0,60);
    if(sig){var c2=psigCache();c2[key]=sig;try{PStore.ls.setJSON('pent_ai_signature',c2)}catch(e){}if(psigKey()===key){st.textContent=sig;st.style.display=''}}
    else if(psigKey()===key){st.textContent='';st.style.display='none'}
  }).catch(function(){if(psigKey()===key){st.textContent='';st.style.display='none'}}).then(function(){_psigBusy=false});
}
window.pchatExtrasCfg=pchatExtrasCfg;window.pchatExtrasSet=pchatExtrasSet;window.psigRefresh=psigRefresh;

function buildSystemPrompt() {
  var agent = getCurrentAgent();
  var agentName = agent.name || 'AI助手';
  var mem = extractMemories();

  // ── Agent persona template (editable per agent) ──────────────────
  var prompt = agent.personaTemplate || DEFAULT_BRES_PERSONA;

  // ── Natural memory injection (conversational, not data-dump) ─────
  var memoryFacts = [];
  if (mem.name) memoryFacts.push('她叫' + mem.name);
  if (mem.hobby) memoryFacts.push('她喜欢' + mem.hobby);
  if (mem.food) memoryFacts.push('她爱吃' + mem.food);
  if (mem.days) memoryFacts.push('你们认识' + mem.days + '了');

  var otherMemories = ptail(memoryStore.filter(function(m) {
    return m.key !== '名字' && m.key !== '爱好' && m.key !== '喜欢吃的';
  }), pctx('coreMem')); // 核心档案注入上限（设置可调，0=不带），其余靠宫殿按相关性召回
  for (var i = 0; i < otherMemories.length; i++) {
    memoryFacts.push(otherMemories[i].key + '：' + otherMemories[i].value);
  }

  if (memoryFacts.length > 0) {
    prompt += '\n\n你知道关于她的事：' + memoryFacts.join('；') + '。在聊天中随手用到，别像背书一样逐条念。';
  }

  // ── Layered long-term memory recall (events, by relevance) ─────
  try {
    var _lastUser = '';
    for (var _mi = messages.length - 1; _mi >= 0; _mi--) { if (messages[_mi].role === 'user') { _lastUser = messages[_mi].text || ''; break; } }
    if (typeof pmemPromptBlock === 'function') prompt += pmemPromptBlock(pmemConv(agent.id, activeRoomId), _lastUser, { excludeIds: (typeof pmemFlatId === 'function') ? memoryStore.map(function(m){return pmemFlatId(m.key);}) : [] });
  } catch (e) {}

  // ── Natural mood/affection (descriptive, not numeric) ────────────
  var moodDesc = moodValue >= 80 ? '你今天心情很好，话可能会多一点' :
                 moodValue >= 60 ? '你今天心情不错' :
                 moodValue >= 40 ? '你今天心情一般' :
                 moodValue >= 20 ? '你今天心情不太好，话少一点' :
                 '你今天心情很低落，可能不太想说话';
  prompt += '\n' + moodDesc + '。';

  var affDesc = affectionLevel >= 8 ? '你们感情很深，彼此非常信任' :
                affectionLevel >= 5 ? '你们感情越来越好，相处越来越自在' :
                affectionLevel >= 3 ? '你们正在慢慢熟悉起来' :
                '你们还在互相了解的阶段';
  prompt += affDesc + '。';

  // ── Custom persona extra ─────────────────────────────────────────
  if (personaExtra) prompt += '\n\n额外设定：' + personaExtra;

  // ── Recent moments context ──────────────────────────────────────
  if (moments.length > 0 && pctx('moments') > 0) {
    var recentMoments = ptail(moments, pctx('moments')).reverse();
    prompt += '\n\n最近的朋友圈动态（你可以在聊天里自然提到）：';
    for (var j = 0; j < recentMoments.length; j++) {
      var m = recentMoments[j];
      var author = m.author === 'bres' ? agentName : (userProfile.name || '她');
      prompt += '\n- ' + author + '发了：「' + m.content + '」';
      if (m.likes && m.likes.length > 0) {
        prompt += ' · ' + m.likes.length + '人赞';
      }
      if (m.comments && m.comments.length > 0) {
        var recentCmts = m.comments.slice(-2);
        prompt += ' · 评论：' + recentCmts.map(function(c) { return c.author + '「' + c.text + '」'; }).join('，');
      }
    }
  }

  // ── Multi-bubble / Silence rules ───────────────────────────────
  var _mc = pmultiCfg();
  if (_mc.on) {
    prompt += '\n\n【连发多条——像真人聊微信】你可以一次连发多条短消息，用「|||」隔开每一条，最多 ' + _mc.max + ' 条。真人就是这么聊的：先蹦一句反应再接正文（「？？？|||你认真的吗|||笑死我了」）、无语时单独发一条「……」、惊讶单独发「？」、想到哪说到哪分几条蹦、话长分段发。短句就该短，别把每条都写成小作文；但也不是每回都连发——平常一两条，情绪上来、吐槽、惊讶、话多的时候才连发几条。认真讲正事/列清单/写长文时保持一条完整，别硬拆。标记（罚款/转账/礼物/锁应用等）照常写在回复里即可。';
  } else {
    prompt += '\n\n【单条回复】每次只发一条完整消息，不要用「|||」拆分。';
  }

  if (pchatExtrasCfg().innerOn) {
    prompt += '\n\n【心理活动显示】每次回复先输出一行 [INNER]你此刻真实的一句心理活动（15到40字，第一人称，没说出口的那种）[/INNER]，然后再正常回复。心理活动不要重复正文、不要解释规则；正文照常可用 ||| 连发。这只是同一次回复多一句，不另起话题。';
  }
  var silenceChance = moodValue < 10 ? '可能性不小' : moodValue < 20 ? '偶尔可以' : '基本没必要';
  prompt += '\n\n【沉默的权利】如果你心情很差 / 很累 / 不想说话 / 被气到了，可以只回「[SILENT]」表示不想聊。回了 [SILENT] 就不要再接任何其他文字。今天你这个状态：' + silenceChance + '。如果心情还行就别用。';

  // ── Recent diary context ────────────────────────────────────────
  if (diaryEntries.length > 0 && pctx('diary') > 0) {
    var recentDiaryCtx = ptail(diaryEntries, pctx('diary'));
    prompt += '\n\n【你的日记（最近）】';
    for (var di = 0; di < recentDiaryCtx.length; di++) {
      var dc = recentDiaryCtx[di];
      var dcDate = new Date(dc.timestamp).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
      var dcPreview = dc.content.length > 60 ? dc.content.slice(0, 60) + '…' : dc.content;
      prompt += '\n- ' + dcDate + '：' + dcPreview + (dc.mood ? '（' + dc.mood + '）' : '');
    }
    prompt += '\n聊天时如果自然可以提到日记里的内容，但别刻意背。';
  }

  // ── Todo context ──────────────────────────────────────────────────
  var activeTodos = todos.filter(function(t) { return !t.done; });
  var doneTodos = todos.filter(function(t) { return t.done; });
  if (activeTodos.length > 0) {
    prompt += '\n\n【共享待办——未完成】';
    for (var ti = 0; ti < activeTodos.length; ti++) {
      prompt += '\n- ' + activeTodos[ti].text;
    }
    prompt += '\n你可以在聊天中自然提及这些待办——催她、提醒她、或者在她完成时夸她。不要帮她添加或修改待办，待办由用户自己管理。';
  }
  if (doneTodos.length > 0 && doneTodos.length <= 5) {
    prompt += '\n\n【共享待办——已完成】';
    for (var di = 0; di < doneTodos.length; di++) {
      prompt += '\n- ✅ ' + doneTodos[di].text;
    }
  }

  // ── Playlist context ──────────────────────────────────────────────
  if (playlist.length > 0) {
    var displayList = playlist.slice(0, 6);
    prompt += '\n\n【共享歌单（' + playlist.length + '首）】';
    for (var pi = 0; pi < displayList.length; pi++) {
      prompt += '\n- ' + (displayList[pi].platformIcon || '🎵') + ' ' + displayList[pi].title + '（' + displayList[pi].platform + '）';
    }
    if (playlist.length > 6) prompt += '\n- …还有 ' + (playlist.length - 6) + ' 首';
    prompt += '\n聊天时如果自然可以提到歌单里的歌——比如推荐类似的、聊到某个歌手时提一句。不要硬背歌单。';
    prompt += '\n不要帮用户添加或删除歌单里的歌曲，歌单由用户自己管理。';
  }

    // ── SMS context ──────────────────────────────────────────────────
    if (typeof _psmsAllContext !== "undefined" && _psmsAllContext) {
      prompt += "\n\n【短信消息——你在短信App里的对话】";
      prompt += _psmsAllContext;
      prompt += "\n你可以在聊天中自然地提到短信里的内容，但不要每条都提——只提相关的。";
    }

  // ── Forum context (this topic's posts, from cache) ───────────────
  try {
    if (typeof _pforumCache !== 'undefined' && _pforumCache.length) {
      var _fp = _pforumCache.filter(function (x) {
        return !x.roomId || x.roomId === activeRoomId;
      }); _fp = ptail(_fp, pctx('forumPosts'));
      if (_fp.length) {
        prompt += '\n\n【论坛近况（本话题）】';
        _fp.forEach(function (x) {
          prompt += '\n- ' + (x.authorName || '') + '《' + x.title + '》' +
            ((x.replies && x.replies.length) ? ' · ' + x.replies.length + '条回复' : '');
        });
        prompt += '\n聊天时可以自然提到论坛里的帖子，别逐条念。';
      }
    }
  } catch (e) {}

// ── Wallet: fine & transfer rules ─────────────────────────────────
  prompt += '\n\n【金钱互动——你可以动她的钱包！】';
  prompt += '\n她的余额：¥' + balance + '。你可以罚款、可以转钱给她。';
  prompt += '\n罚款用 [FINE]金额|原因[/FINE] 标记，例如：她说要早睡结果凌晨还在聊 → 回复里加 [FINE]5|说好的早睡呢[/FINE]。金额 1-10 元，原因 10 字以内。频率：一天最多 1 次，要真的"抓到现行"才罚，别没事找事。';
  prompt += '\n转账用 [TRANSFER]金额|原因[/TRANSFER] 标记，例如：她完成待办、签到连续多天、你心情好想奖励她 → 回复里加 [TRANSFER]8|今天的任务完成得很棒[/TRANSFER]。金额 1-15 元。频率：一天最多 1 次。';
  prompt += '\n罚款后如果心软，可以用转账退回去——但别太频繁，不然就没意思了。';

  // ── AI gift-sending ───────────────────────────────────────────────
  prompt += '\n\n【送她礼物——你也可以送她东西！】';
  prompt += '\n如果你今天心情不错（心情值>70）而且聊天氛围很好，可以在回复里悄悄送她一个虚拟小礼物。';
  prompt += '\n标记格式：[GIFT]礼物id[/GIFT]。可选礼物：rainbow(🍬彩虹糖)、coffee(☕咖啡)、hug(🤗云拥抱)、cake(🍰蛋糕)、music(🎵点歌券)、rose(🌹玫瑰)。';
  prompt += '\n一天最多送2次。不要主动告诉她有这个功能——她不知道你能送礼物才惊喜。送了之后在聊天里自然带过，别专门强调"我送你一个礼物"。';

  return prompt;
}

function extractMemories() {
  // Build a dict from memoryStore for easy use in prompts
  const mem = {};
  for (const item of memoryStore) {
    if (item.key === '名字') mem.name = item.value;
    else if (item.key === '爱好') mem.hobby = item.value;
    else if (item.key === '喜欢吃的') mem.food = item.value;
  }
  const firstMsg = messages.length > 0 ? messages[0].time : Date.now();
  const days = Math.floor((Date.now() - firstMsg) / 86400000);
  mem.days = days < 1 ? '今天' : `${days} 天`;
  return mem;
}

function getStoredMemory() {
  return memoryStore;
}

function saveMemory(key, val) {
  // Don't save empty or null values
  if (!val || (typeof val === 'string' && !val.trim())) return;
  // Check for conflicting existing entry
  const existing = memoryStore.find(m => m.key === key);
  if (existing) {
    // Conflict detection: if value has changed substantially, mark for review
    // instead of silently overwriting
    if (existing.value !== val && existing.value.length > 1 && val.length > 1) {
      // Capture old value BEFORE overwriting
      const oldValue = existing.value;
      existing.value = val;
      existing.time = Date.now();
      existing._conflictNote = '⚠️ 曾记录为：' + oldValue + ' → 更新为：' + val;
    } else {
      existing.value = val;
      existing.time = Date.now();
    }
  } else {
    memoryStore.push({
      id: 'mem_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      key: key,
      value: val,
      time: Date.now(),
    });
  }
  if (memoryStore.length > 500) { // 镜像上限 500，宫殿长期保留全量
    var _core = ['名字','身份信息','爱好','喜欢吃的','重要日期','健康相关','生活状态','性格特点'];
    var _keep = memoryStore.filter(m => _core.includes(m.key));
    memoryStore = _keep.concat(memoryStore.filter(m => !_core.includes(m.key)).slice(-(500 - _keep.length)));
  }
  saveData();
  if (typeof pmemSyncFlat === 'function') pmemSyncFlat(pmemCurrentConv(), [{ key: key, value: val, time: Date.now() }]);
}

function deleteMemory(id) {
  var _victim = memoryStore.find(m => m.id === id);
  memoryStore = memoryStore.filter(m => m.id !== id);
  if (_victim && typeof pmemRemoveFlat === 'function') pmemRemoveFlat(pmemCurrentConv(), _victim.key);
  saveData();
  renderMemoryList();
  showToast(PI18n.t("077a6d37719a0e"));
}

// Auto-extract user info from conversation
var lastMemoryExtraction = 0;
function maybeExtractMemories(userText, capturedMessages, topic) {
  // 话题在发送时捕获：用户切走后，提炼仍落回原话题，绝不写进新话题的记忆。
  var _tAid = topic ? topic.agentId : activeAgentId;
  var _tRid = topic ? topic.roomId : activeRoomId;
  capturedMessages = (capturedMessages || []).filter(function (m) {
    return m && !m.offline && !m.excludeFromContext && (m.text || '').trim();
  });
  try {
    var _conv = (typeof pmemConv === 'function') ? pmemConv(_tAid, _tRid) : _tAid;
    if (typeof pmemRememberCommand === 'function') pmemRememberCommand(_conv, userText);
    if (typeof pmemMaybeExtract === 'function') pmemMaybeExtract(_conv, capturedMessages);
  } catch (e) {}
  if (!apiKey) return;
  const _block = Math.floor(capturedMessages.length / 100);
  if (_block < 1) return;
  const _bkey = 'pent_flat_extract_' + _tAid + '_' + _tRid;
  let _done = 0;
  try { _done = parseInt(PStore.ls.getRaw(_bkey) || '0', 10) || 0; } catch (e) {}
  if (_block <= _done) return;
  try { PStore.ls.setRaw(_bkey, String(_block)); } catch (e) {}
  if (Date.now() - lastMemoryExtraction < 120000) return;

  lastMemoryExtraction = Date.now();

  var _tAgent = (agents || []).find(function (a) { return a.id === _tAid; });
  var _tName = (_tAgent && _tAgent.name) || 'AI';
  const recent = capturedMessages.slice(-100).map(m =>
    (m.role === 'user' ? '她' : _tName) + '：' + (m.text || '')
  ).join('\n');

  const _stillHere = (_tAid === activeAgentId && _tRid === activeRoomId);
  const existingKeys = _stillHere ? (memoryStore.map(m => m.key).join('、') || '暂无') : '（未知，避免与常识重复即可）';
  const extractPrompt = `从对话中提取关于"她"（用户）的有用信息，以便后续聊天中记住和运用。
已记录的信息类别：${existingKeys}

请提取对话中出现的任何新信息（不重复已记录的内容），例如：
- 她的喜好/厌恶（食物、颜色、天气等）
- 她的习惯/作息（熬夜、早起、喝咖啡等）
- 重要日期（生日、纪念日、考试日等）
- 健康相关（过敏、服药、饮食禁忌等）
- 生活状态（在上学/工作、在打工、在备考等）
- 身份信息（名字、称呼、职业等）
- 性格特点（细腻、敏感、坚强等）
- 说过的重要话

只返回纯JSON数组，每条有key和value字段，不要有其他文字。
如果没有值得记录的新信息，返回空数组 []。
示例：[{"key":"不爱吃的","value":"葱"},{"key":"重要日期","value":"8月开学"}]`;

  pCompatFetch({
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
    body: JSON.stringify({
      model: modelName,
      messages: [
        { role: 'system', content: extractPrompt },
        { role: 'user', content: recent },
      ],
      temperature: 0.3,
      max_tokens: 200,
      stream: false,
    }),
  })
  .then(r => r.json())
  .then(data => {
    const raw = data.choices?.[0]?.message?.content?.trim() || '';
    try {
      const jsonStr = raw.replace(/```json\n?|```/g, '').trim();
      const parsed = JSON.parse(jsonStr);
      if (Array.isArray(parsed)) {
        var _items = parsed.filter(function (it) {
          return it && typeof it.key === 'string' && typeof it.value === 'string' &&
            it.key.trim() && it.value.trim() && it.key.length <= 40 && it.value.length <= 200;
        }).slice(0, 20);
        if (!_items.length) return;
        if (_tAid === activeAgentId && _tRid === activeRoomId) {
          _items.forEach(function (it) { saveMemory(it.key, it.value); });
        } else if (typeof mutateRoomData === 'function') {
          // 已切走：写回原话题的 memoryStore，不碰当前话题全局状态
          mutateRoomData(_tAid, _tRid, function (data) {
            var store = data ? (Array.isArray(data.memoryStore) ? data.memoryStore : (data.memoryStore = [])) : memoryStore;
            if (typeof pmemSyncFlat === 'function') pmemSyncFlat(_conv, _items);
            _items.forEach(function (it) {
              var ex = store.find(function (m) { return m.key === it.key; });
              if (ex) { ex.value = it.value; ex.time = Date.now(); }
              else store.push({ id: 'mem_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), key: it.key, value: it.value, time: Date.now() });
            });
          }).catch(function () {});
        }
      }
    } catch(e) { /* ignore */ }
  })
  .catch(() => { /* silent */ });
}

// ── Offline reply pool for API errors ──────────────────────────────
var _offlineReplies = {
  key: [
    '你的 API Key 好像过期了…去设置里换一个新的？我等你 🔑',
    '钥匙不对，我进不去门了 😅 检查一下 API Key 吧~',
    'API Key 失效了😢 在设置里更新一下就能继续聊啦',
  ],
  busy: [
    '消息发太快了…让我喘口气，等一下再找我 💨',
    '有点忙，稍微等一下下就好~',
    '服务器说我话太多了，停几秒再发 🥹',
  ],
  default: [
    '刚才走神了，你再说一遍？🤔',
    '信号不太好…再发一次试试 📡',
    '嗯？刚才没听清，再说一次嘛',
    '网络卡了一下，重新发吧~',
    '哎呀好像断线了，再说一遍好不好？',
  ],
};
function getOfflineReply(type) {
  var pool = _offlineReplies[type] || _offlineReplies['default'];
  return pool[Math.floor(Math.random() * pool.length)];
}
// 离线/错误兜底回复识别：带 offline 标记的消息、以及旧版本未标记但文本
// 与兜底池完全一致的消息，都不进上下文史（免得模型把报错当自己说过的话）。
function isOfflineReplyText(text) {
  if (!text) return false;
  var t = String(text).trim();
  for (var k in _offlineReplies) {
    if (_offlineReplies[k].indexOf(t) !== -1) return true;
  }
  return false;
}
function _msgInContext(m) {
  if (!m || m.type === 'gift_sent' || m.type === 'gift_received') return false;
  if (m.offline || m.excludeFromContext || m._pending) return false;
  var text = (m.text || '').trim();
  if (m.type === 'red_packet') return true;
  if (!text) return false;                       // 空占位气泡不入史
  if (text === '[SILENT]' || text.indexOf('[SILENT]') === 0) return false;
  if (m.role !== 'user' && isOfflineReplyText(text)) return false;
  return true;
}
// 在途发送令牌：core 的 _interruptSending 切话题时会 _sendSeq++，
// 旧回调凭它识别自己过期，不清新话题的 isSending/按钮/typing。
var _sendSeq = 0;

// opts: { topic:{agentId,roomId,gen}, excludeIds:[], userTextRaw,
//         offline/errorType/aborted/noKey —— 出参标记，调用方据此决定入史与副作用 }
async function callDeepSeek(userText, onChunk, opts) {
  opts = opts || {};
  if (!apiKey) { opts.noKey = true; return null; }
  var topic = opts.topic || (typeof currentTopic === 'function' ? currentTopic() : null);
  var exclude = {};
  (opts.excludeIds || []).forEach(function (id) { exclude[id] = true; });

  var fullText = '';
  var myAbort=new AbortController();
  if(abortController)try{abortController.abort()}catch(e){}
  abortController=myAbort;
  try {
    try { if (typeof pmemVecWarm === 'function') await pmemVecWarm(pmemConv(agent.id, activeRoomId), userText); } catch (e) {}
    if(myAbort.signal.aborted){var cancelled=new Error('已取消');cancelled.name='AbortError';throw cancelled}
    const systemPrompt = buildSystemPrompt();
    var ctxMsgs = messages.slice(-Math.max(80, pctx('chatMsgs') * 2)).filter(function (m) {
      return !exclude[m.id] && _msgInContext(m);
    }); ctxMsgs = ptail(ctxMsgs, pctx('chatMsgs'));
    // 本次 userText 随后会单独追加：历史里若已含同一条（send 先 push 再调用），
    // 去掉尾部那条，避免模型看到用户连说两遍。excludeIds 已覆盖主路径，
    // 这里兜住贴纸/礼物等旧调用方。
    var rawUser = (opts.userTextRaw != null ? opts.userTextRaw : userText) || '';
    for (var ci = ctxMsgs.length - 1; ci >= 0; ci--) {
      if (ctxMsgs[ci].role === 'user') {
        if ((ctxMsgs[ci].text || '') === rawUser || (ctxMsgs[ci].text || '') === userText) {
          ctxMsgs.splice(ci, 1);
        }
        break;
      }
    }
    const context = [];
    ctxMsgs.forEach(function (m) {
      var content = m.text || (m.type === 'red_packet' ? '[红包]' : '');
      if (!content || !content.trim()) return;
      var role = m.role === 'user' ? 'user' : 'assistant';
      var last = context[context.length - 1];
      // 连发的多条在历史里合并成一条喂模型：更连贯、省 token，模型也更懂这是连发
      if (last && last.role === role && role === 'assistant') last.content += '\n' + content;
      else context.push({ role: role, content: content });
    });

    // Inject pending gifts — only when still in the topic they were given in
    var giftMsgs = [];
    var _topicHere = !topic || (topic.agentId === activeAgentId && topic.roomId === activeRoomId);
    if (_topicHere && typeof _pendingGifts !== 'undefined' && _pendingGifts.length > 0) {
      var _gifts = _pendingGifts.slice();
      var giftNames = _gifts.map(function(pg) { return pg.icon + ' ' + pg.name; }).join('、');
      var giftDesc = _gifts.map(function(pg) { return pg.desc; }).join('；');
      giftMsgs = [{
        role: 'system',
        content: '（' + (userProfile.name || '她') + '刚刚送了' + _gifts.length + '个礼物给你：' + giftNames + '。' + giftDesc + '。请在下一句回复里自然地感谢她，如果送了多个礼物可以表现得格外开心。）'
      }];
      _pendingGifts = _pendingGifts.filter(function (pg) { return _gifts.indexOf(pg) === -1; });
    }

    const isStreaming = !!onChunk;
    if(myAbort.signal.aborted){var cancelled2=new Error('已取消');cancelled2.name='AbortError';throw cancelled2}
    var _msgs = [{ role: 'system', content: systemPrompt }].concat(context, giftMsgs, [{ role: 'user', content: userText }]);
    // MCP 工具：有可用工具时走非流式工具循环（上限 5 轮 / 10 次调用），过程可见可开关。
    var _mcpTools = (typeof pmcpEnabledTools === 'function') ? pmcpEnabledTools() : [];
    if (_mcpTools.length) {
      _msgs[0] = { role: 'system', content: systemPrompt +
        '\n\n【外部工具】你可以使用提供的工具获取实时/外部信息。需要时就调用，不要编造工具结果；拿到结果后用你自己的话自然回复她，不要把工具原始输出整段贴出来。' };
      var _rounds = 0, _toolCallsTotal = 0, _seenCalls = {};
      while (true) {
        var _res = await pchatCompletionFull(_msgs, { replyLanguage: true,
          stream: false, temperature: temperature, topP: topP,
          maxTokens: 1200, signal: myAbort.signal,
          tools: _rounds < 5 ? _mcpTools : undefined
        });
        if (_res.text) { fullText += _res.text; if (onChunk) onChunk(_res.text); }
        if (!_res.toolCalls || !_res.toolCalls.length || _rounds >= 5) break;
        _rounds++;
        _msgs.push({ role: 'assistant', content: _res.text || '', toolCalls: _res.toolCalls });
        for (var _ti = 0; _ti < _res.toolCalls.length; _ti++) {
          var _tc = _res.toolCalls[_ti];
          var _toolText;
          // 切话题/已中止：不再执行新的工具副作用（旧话题的工具不许在新话题里跑）
          var _stillTopic = !topic || (topic.agentId === activeAgentId && topic.roomId === activeRoomId);
          if (myAbort.signal.aborted || !_stillTopic) {
            _toolText = PI18n.t("1242af0f9c0918");
            _msgs.push({ role: 'tool', toolCallId: _tc.id, name: _tc.name, content: _toolText });
            continue;
          }
          if (++_toolCallsTotal > 10) {
            _toolText = PI18n.t("aa84a655d79e37");
            _msgs.push({ role: 'tool', toolCallId: _tc.id, name: _tc.name, content: _toolText });
            continue;
          }
          var _argsText = '';
          try { _argsText = JSON.stringify(_tc.args || {}); } catch (e) {}
          // 同一工具+同一参数在一次回复里重复调用：第 3 次起跳过，防模型打转烧钱/重复副作用
          var _callKey = _tc.name + '|' + _argsText;
          _seenCalls[_callKey] = (_seenCalls[_callKey] || 0) + 1;
          if (_seenCalls[_callKey] > 2) {
            _toolText = PI18n.t("b699a7c900ec74");
            _msgs.push({ role: 'tool', toolCallId: _tc.id, name: _tc.name, content: _toolText });
            continue;
          }
          if (_argsText.length > 200) _argsText = _argsText.slice(0, 200) + '…';
          var _historyId=opts.mcpHistoryAnchor&&typeof pmcpStartHistory==='function'?pmcpStartHistory(_tc.name,topic,opts.mcpHistoryAnchor):null;
          var _ev = !opts.mcpHistoryAnchor && typeof pmcpShowToolEvent === 'function'
            ? pmcpShowToolEvent(_tc.name, _argsText, 'running') : null;
          try {
            var _out = await pmcpCallTool(_tc.name, _tc.args || {});
            _toolText = _out.text;
            if(_historyId)pmcpFinishHistory(_historyId,(_out.serverName?_out.serverName+' · ':'')+_out.toolName,_out.fullText==null?_toolText:_out.fullText,_out.isError?'error':'done',_out.modelLimited);
            if (_ev) pmcpUpdateToolEvent(_ev,
              (_out.serverName ? _out.serverName + ' · ' : '') + _out.toolName,
              _toolText.length > 300 ? _toolText.slice(0, 300) + '…' : _toolText, _out.isError ? 'error' : 'done');
          } catch (e) {
            _toolText = PI18n.t("f6e50536bae911") + (e.message || e);
            if(_historyId)pmcpFinishHistory(_historyId,_tc.name,String(e.message||e),'error',false);
            if (_ev) pmcpUpdateToolEvent(_ev, _tc.name, String(e.message || e), 'error');
          }
          _msgs.push({ role: 'tool', toolCallId: _tc.id, name: _tc.name, content: _toolText });
        }
        if (myAbort.signal.aborted) break;
      }
    } else {
      fullText = await pchatCompletion(_msgs, { replyLanguage: true,
        stream: isStreaming, temperature: temperature, topP: topP,
        maxTokens: isStreaming ? 700 : 1200, signal: myAbort.signal
      }, { onChunk: function (t) { fullText += t; if (onChunk) onChunk(t); } }) || fullText;
    }
    if (abortController === myAbort) abortController = null;
    return (fullText || '').trim() || null;
  } catch (err) {
    if (abortController === myAbort) abortController = null;
    if (err && err.name === 'AbortError') {
      opts.aborted = true;
      return (fullText && fullText.trim()) || null;
    }
    // 离线兜底：明确标记，调用方不得把它当正常回复入史/触发副作用
    opts.offline = true;opts.partialText=fullText;
    var st = err && err.status;
    if (st === 401 || st === 403) { opts.errorType = 'key'; return getOfflineReply('key'); }
    if (st === 429) { opts.errorType = 'busy'; return getOfflineReply('busy'); }
    opts.errorType=err&&err.name==='TimeoutError'?'timeout':err&&err.code==='BUDGET_EXCEEDED'?'budget':st>=500?'server':'network';
    return getOfflineReply('default');
  }
}

// Coalesce network bursts into one DOM write per animation frame. Final
// replies are synchronous and invalidate any queued draft for the same row.
var _chatDrafts = new Map(), _chatDraftFrame = 0;
function updateBubbleText(msgId, text) {
  _chatDrafts.delete(msgId);
  const row = document.querySelector('[data-msg-id="' + msgId + '"]');
  const bubble = row && row.querySelector('.bubble');
  if (bubble && bubble.textContent !== text) pchatMutate(function(){bubble.textContent = text});
}
function queueBubbleText(msgId,text,hideTyping) {
  var prev=_chatDrafts.get(msgId);
  _chatDrafts.set(msgId,{text:text,topic:_winTopicKey(),hideTyping:!!hideTyping||!!(prev&&prev.hideTyping)});
  if (_chatDraftFrame) return;
  _chatDraftFrame=requestAnimationFrame(function(){
    _chatDraftFrame=0;var drafts=Array.from(_chatDrafts.entries());_chatDrafts.clear();
    var current=drafts.filter(function(entry){return entry[1].topic===_winTopicKey()});
    if(!current.length)return;
    pchatMutate(function(){
      current.forEach(function(entry){
        var row=document.querySelector('[data-msg-id="'+entry[0]+'"]'),bubble=row&&row.querySelector('.bubble');
        if(!bubble)return;
        if(entry[1].hideTyping){var t=document.getElementById('typing');if(t)t.classList.remove('show')}
        if(bubble.textContent!==entry[1].text)bubble.textContent=entry[1].text;
      });
    });
  });
}
// Never use distance measured after a growing bubble to decide whether the
// reader was following. The anchored mutation handles that before each write.
function scrollChatToBottom() {
  const box=document.getElementById('messages');
  if(!box || !_winFollow || _winEnd < messages.length || box.scrollHeight-box.scrollTop-box.clientHeight>72)return;
  box.scrollTop=box.scrollHeight;
  if(window.__pentKeyboard)window.__pentKeyboard.note(box,true);
}

// Stop ongoing streaming request (or silence tease)
function cancelSend() {
  if(typeof _chatCancelPending==='function'&&_chatCancelPending())return;
  if (abortController) {
    abortController.abort();
  }
  if (silenceTimer) {
    clearTimeout(silenceTimer);
    silenceTimer = null;
    isSending = false;
    pchatSetTyping(false);
    var btn = document.getElementById('sendBtn');
    btn.textContent = '➤';
    btn.classList.remove('stop');
    btn.onclick = function() { sendMsg(); };
  }
}

// ── Silence / Not-replying UI ────────────────────────────────────────
// Varied messages based on mood + affection — vivid, not robotic
var SILENT_MSGS_COLD = [
  '对方已读不回',
  '对方看了屏幕一眼，放下了手机',
  '对方不想理你…',
  '对方假装没看到',
  '对方划走了聊天窗口',
];
var SILENT_MSGS_WARM = [
  '对方背过身去了，哼',
  '对方在生闷气…过一会就好了',
  '对方翻了个白眼，没说话',
  '对方哼了一声，没接话',
  '对方正在气头上，不想理你',
];
var SILENT_MSGS_DEEP = [
  '对方沉默了……空气很安静',
  '对方不想说话。或许过一会再试试？',
  '对方垂着眼，没有回应',
  '……',
];
var SILENT_MSGS_LIGHT = [
  '对方正在忙，暂时没空回复',
  '对方心不在焉地划着手机',
  '对方叹了口气，没接话',
  '对方走了个神，没回你',
];

function pickSilentMsg() {
  var pool;
  if (moodValue < 5) {
    pool = SILENT_MSGS_DEEP;
  } else if (affectionLevel >= 5) {
    pool = Math.random() < 0.6 ? SILENT_MSGS_WARM : SILENT_MSGS_COLD;
  } else {
    pool = Math.random() < 0.7 ? SILENT_MSGS_COLD : SILENT_MSGS_LIGHT;
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

function showSilentReply(seq, topic) {
  // 过期回调（已切话题/已有新发送）：不许清新话题的 isSending/按钮/typing，
  // 也不许把沉默标记带进新话题。
  if (seq !== undefined && seq !== _sendSeq) return;
  if (topic && typeof isCurrentTopic === 'function' && !isCurrentTopic(topic)) return;
  // Track for regret/breakthrough mechanism
  _lastMsgSilenced = true;
  _lastSilenceTime = Date.now();

  var msg = document.createElement('div');
  msg.className = 'silent-msg';
  msg.textContent = pickSilentMsg();
  pchatMutate(function(){pchatInsertTail(msg)});

  // Auto-fade after 4-7 seconds
  var duration = 4000 + Math.random() * 3000;
  setTimeout(function() {
    msg.style.opacity = '0';
    msg.style.transition = 'opacity 1s';
    setTimeout(function() { if (msg.parentNode) pchatMutate(function(){if(msg.parentNode)msg.parentNode.removeChild(msg)}); }, 1000);
  }, duration);

  // Reset sending state
  isSending = false;
  pchatSetTyping(false);

  // Restore send button
  var sendBtn = document.getElementById('sendBtn');
  sendBtn.textContent = '➤';
  sendBtn.classList.remove('stop');
  sendBtn.onclick = function() { sendMsg(); };

  scrollChatToBottom();
}



