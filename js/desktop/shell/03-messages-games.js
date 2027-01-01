
function ppickWP(){var i=document.createElement('input');i.type='file';i.accept='image/*';i.onchange=function(){psetWP(i)};i.click()}
function ppickLS(){var i=document.createElement('input');i.type='file';i.accept='image/*';i.onchange=function(){psetLS(i)};i.click()}
function psetWP(inp){var f=inp.files&&inp.files[0];if(!f)return;if(f.size>10*1024*1024){pnotify({title:'图片过大',text:'不能超过10MB',icon:'⚠️'});inp.value='';return}var r=new FileReader();r.onerror=function(){pnotify({title:'读取失败',text:'文件无法读取，请重试',icon:'⚠️'});inp.value=''};r.onload=function(e){var img=new Image();img.onerror=function(){pnotify({title:'图片无效',text:'不支持此图片格式',icon:'⚠️'});inp.value=''};img.onload=function(){try{var c=document.createElement('canvas');var s=Math.min(1,1920/img.width);c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);c.getContext('2d').drawImage(img,0,0,c.width,c.height);var d=c.toDataURL('image/jpeg',0.7)}catch(ex){pnotify({title:'压缩失败',text:'图片可能受保护，请尝试其他图片',icon:'⚠️'});inp.value='';return}try{PStore.ls.setRaw('pent_wp',d)}catch(ex){pnotify({title:'存储空间不足',text:'壁纸压缩后'+(d.length/1024).toFixed(0)+'KB，超出localStorage限额(约5MB)。已尝试切换到IndexedDB',icon:'⚠️'});try{idbPut('pent_wp',{d:d,t:Date.now()}).then(function(){_pdt.style.background='url('+d+') center/cover';document.body.classList.add('p-has-wp');pnotify({title:'🖼️ 壁纸已更新',text:'已存入IndexedDB',icon:'🖼️'})})}catch(e2){pnotify({title:'存储失败',text:'壁纸太大无法保存',icon:'⚠️'})}inp.value='';return}_pdt.style.background='url('+d+') center/cover';document.body.classList.add('p-has-wp');pnotify({title:'🖼️ 壁纸已更新',text:'已压缩至'+(d.length/1024).toFixed(0)+'KB',icon:'🖼️'});inp.value=''};img.src=e.target.result};r.readAsDataURL(f)}
function psetLS(inp){var f=inp.files&&inp.files[0];if(!f)return;if(f.size>10*1024*1024){pnotify({title:'图片过大',text:'不能超过10MB',icon:'⚠️'});inp.value='';return}var r=new FileReader();r.onerror=function(){pnotify({title:'读取失败',text:'文件无法读取，请重试',icon:'⚠️'});inp.value=''};r.onload=function(e){var img=new Image();img.onerror=function(){pnotify({title:'图片无效',text:'不支持此图片格式',icon:'⚠️'});inp.value=''};img.onload=function(){try{var c=document.createElement('canvas');var s=Math.min(1,1920/img.width);c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);c.getContext('2d').drawImage(img,0,0,c.width,c.height);var d=c.toDataURL('image/jpeg',0.7)}catch(ex){pnotify({title:'压缩失败',text:'图片可能受保护，请尝试其他图片',icon:'⚠️'});inp.value='';return}try{PStore.ls.setRaw('pent_ls_wp',d)}catch(ex){pnotify({title:'存储空间不足',text:'尝试IndexedDB存储',icon:'⚠️'});try{idbPut('pent_ls_wp',{d:d,t:Date.now()}).then(function(){_pls.style.background='url('+d+') center/cover';pnotify({title:'🔒 锁屏壁纸已更新',text:'已存入IndexedDB',icon:'🖼️'})})}catch(e2){pnotify({title:'存储失败',text:'壁纸太大无法保存',icon:'⚠️'})}inp.value='';return}_pls.style.background='url('+d+') center/cover';pnotify({title:'🔒 锁屏壁纸已更新',text:'已压缩至'+(d.length/1024).toFixed(0)+'KB',icon:'🖼️'});inp.value=''};img.src=e.target.result};r.readAsDataURL(f)}
function presetWP(){PStore.ls.remove('pent_wp');document.body.classList.remove('p-has-wp');try{idbDelete('pent_wp')}catch(e){}var _t=(typeof pCurrentTheme==='function')?pCurrentTheme():'matcha';_pdt.style.background=(typeof pTHEME_BG!=='undefined'&&pTHEME_BG[_t])?pTHEME_BG[_t]:'linear-gradient(165deg,#f7f4e3,#eef0d8,#dde5c3)';pnotify({title:'🖼️ 壁纸已恢复',text:'已回到当前主题背景，图标主题不变',icon:'🔄'})}
function presetLS(){PStore.ls.remove('pent_ls_wp');try{idbDelete('pent_ls_wp')}catch(e){}_pls.style.background='linear-gradient(180deg,#f8f5ee,#f4f0e6,#efe9db)';pnotify({title:'🔒 锁屏壁纸已恢复',icon:'🔄'})}



















// ===== 短信 =====
// 并发安全：每段对话一条串行队列，所有写入走读-改-写（psmsMutateMsgs），
// 不再拿旧数组整表覆盖；删除按 id 不按下标；未读按对话分别记；
// 主动短信有尝试记录+指数退避，[SILENT]/失败不会每轮都烧一次 API。
var _psmsAgentId = null, _psmsRoomId = null, _psmsView = 'list';
var _psmsOffset = 50, _psmsHasMore = false, _psmsViewSeq = 0;
var _psmsAllContext = '';
var _psmsQueues = {};        // aid::rid -> Promise 链
var _psmsCfgQueue = Promise.resolve();
var _psmsProactiveRunning = false;

function pavatarHTML(a, fb, sz) {
  var safe = (typeof pSafeImgSrc === 'function') ? pSafeImgSrc(a) : '';
  if (safe) return '<img alt="" src="' + psmsEsc(safe) + '" style="width:' + sz + 'px;height:' + sz +
    'px;border-radius:50%;object-fit:cover;vertical-align:middle;flex-shrink:0">';
  var txt = String(a || fb || '🤖');
  if (/^(data:|https?:|blob:)/i.test(txt)) txt = fb || '🤖';
  return '<span style="font-size:' + sz + 'px;flex-shrink:0">' + psmsEsc(txt.slice(0,8)) + '</span>';
}
function _psmsKey(aid, rid) { return 'pent_sms_msgs_' + aid + '_' + rid; }
async function psmsGetMsgs(aid, rid) {
  var d = await idbGet(_psmsKey(aid || _psmsAgentId, rid || _psmsRoomId));
  return Array.isArray(d) ? d : [];
}
async function psmsSaveMsgs(aid, rid, msgs) {
  await idbPut(_psmsKey(aid || _psmsAgentId, rid || _psmsRoomId), msgs);
}
// 串行读-改-写：fn(msgs) 可原地改并返回新数组（或返回 false 表示不写）
function psmsMutateMsgs(aid, rid, fn) {
  var qk = aid + '::' + rid;
  var prev = _psmsQueues[qk] || Promise.resolve();
  var run = prev.catch(function () {}).then(async function () {
    var msgs = await psmsGetMsgs(aid, rid);
    var out = fn(msgs);
    if (out === false) return msgs;
    var next = Array.isArray(out) ? out : msgs;
    if (next.length > 1000) next = next.slice(-1000);
    await psmsSaveMsgs(aid, rid, next);
    return next;
  });
  _psmsQueues[qk] = run.catch(function () {});
  return run;
}
async function psmsGetCfg() {
  var d = await idbGet('pent_sms_cfg');
  if (!d || typeof d !== 'object') d = {};
  if (!d.proactiveEnabled || typeof d.proactiveEnabled !== 'object') d.proactiveEnabled = {};
  if (!d.proactiveState || typeof d.proactiveState !== 'object') d.proactiveState = {};
  if (!(d.intervalMin > 0)) d.intervalMin = 30;
  if (d.quietStart == null) d.quietStart = 0;
  if (d.quietEnd == null) d.quietEnd = 6;
  return d;
}
async function psmsSaveCfg(cfg) { await idbPut('pent_sms_cfg', cfg); }
function psmsMutateCfg(fn) {
  var run = _psmsCfgQueue.catch(function () {}).then(async function () {
    var cfg = await psmsGetCfg();
    var out = fn(cfg);
    if (out !== false) await psmsSaveCfg(cfg);
    return cfg;
  });
  _psmsCfgQueue = run.catch(function () {});
  return run;
}
function psmsGetAgent(id) {
  return (agents || []).find(function (a) { return a.id === id; }) || { id: id, name: 'AI', avatar: '🤖' };
}
function psmsGetRoomName(aid, rid) {
  try {
    var rms = rooms && rooms[aid];
    if (rms) {
      var r = rms.find(function (x) { return x.id === rid; });
      if (r) return r.name;
    }
  } catch (e) {}
  return '日常';
}
function psmsEsc(t) {
  return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
// 未读按对话记：打开某段只清那段，不再一打开列表全清零
function _psmsLastRead(aid, rid) {
  var v = parseInt(PStore.ls.getRaw('pent_sms_lastread_' + aid + '_' + rid) || '0', 10) || 0;
  if (!v) v = parseInt(PStore.ls.getRaw('pent_sms_lastread') || '0', 10) || 0;
  return v;
}
function psmsUnread(msgs, aid, rid) {
  var last = (aid && rid) ? _psmsLastRead(aid, rid)
    : (parseInt(PStore.ls.getRaw('pent_sms_lastread') || '0', 10) || 0);
  return msgs.filter(function (m) { return m.role === 'ai' && m.time > last; }).length;
}
function _psmsMarkRead(aid, rid) {
  try { PStore.ls.setRaw('pent_sms_lastread_' + aid + '_' + rid, String(Date.now())); } catch (e) {}
  if (typeof pupdateBadges === 'function') pupdateBadges();
}
function _psmsViewing(aid, rid) {
  return _psmsView === 'chat' && _psmsAgentId === aid && _psmsRoomId === rid;
}

async function prMessagesContent() {
  var seq = ++_psmsViewSeq;
  var el = (document.getElementById('pvueMessagesHost'));
  if (!el) return;
  el.style.overflow = '';
  _psmsView = 'list'; _psmsAgentId = null; _psmsRoomId = null;
  var h = '<div style="padding:8px 12px;display:flex;align-items:center;gap:8px">' +
    '<span style="font-size:20px;font-weight:600;color:var(--ink);flex:1">💬 短信</span>' +
    '<span onclick="psmsNewChat()" style="font-size:22px;cursor:pointer">➕</span>' +
    '<span onclick="psmsOpenSettings()" style="font-size:18px;cursor:pointer;opacity:.6;margin-left:4px">⚙</span></div>';
  var list = (agents || []), hasAny = false;
  for (var ai = 0; ai < list.length; ai++) {
    var ag = list[ai];
    var rms = rooms && rooms[ag.id] ? rooms[ag.id] : [{ id: 'default', name: '日常' }];
    for (var ri = 0; ri < rms.length; ri++) {
      var rm = rms[ri];
      var msgs = await psmsGetMsgs(ag.id, rm.id);
      if (seq !== _psmsViewSeq) return;   // 已切到别的视图，旧渲染作废
      if (!msgs.length) continue;
      hasAny = true;
      var last = msgs[msgs.length - 1];
      var prev = last.text || '';
      if (prev.length > 30) prev = prev.substring(0, 30) + '...';
      var un = psmsUnread(msgs, ag.id, rm.id);
      h += '<div class="list-item" data-psms-open="' + psmsEsc(ag.id) + '|' + psmsEsc(rm.id) +
        '" style="display:flex;align-items:center;gap:12px;cursor:pointer;padding:12px 14px;box-sizing:border-box">' +
        '<div style="flex:1;min-width:0"><div style="font-size:15px;color:var(--ink)">' +
        psmsEsc(ag.name) + '</div>' +
        '<div style="font-size:11px;color:var(--ink-soft);margin:2px 0">短信 · 谁：' + psmsEsc(ag.name) + ' · 话题：' + psmsEsc(rm.name || '日常') + '</div>' +
        '<div style="font-size:12px;color:var(--ink-soft);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' +
        psmsEsc(prev) + '</div></div>' +
        '<div style="text-align:right"><div style="font-size:10px;color:var(--ink-soft)">' +
        new Date(last.time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) + '</div>' +
        (un ? '<span class="psms-unread">' + un + '</span>' : '') + '</div></div>';
    }
  }
  if (!hasAny) {
    h += '<div style="color:var(--ink-soft);text-align:center;padding:40px">💬<br>点击 ➕ 新建对话<br>' +
      '<span style="font-size:12px">选择智能体和房间开始短信聊天</span></div>';
  }
  if (seq !== _psmsViewSeq) return;
  PUI.setHTML(el, h, 'sms-list');
  el.querySelectorAll('[data-psms-open]').forEach(function (node) {
    node.onclick = function () {
      var parts = node.getAttribute('data-psms-open').split('|');
      psmsOpenChat(parts[0], parts.slice(1).join('|'));
    };
  });
}

function prMessages(){return pentVueMountPromise('messages');}
async function psmsNewChat() {
  ++_psmsViewSeq;
  _psmsView = 'new';
  var el = (document.getElementById('pvueMessagesHost'));
  var list = (agents || []);
  var h = '<div style="padding:12px"><div style="font-size:16px;font-weight:600;color:var(--ink);margin-bottom:12px">新建短信对话</div>';
  for (var i = 0; i < list.length; i++) {
    var ag = list[i];
    var rms = rooms && rooms[ag.id] ? rooms[ag.id] : [{ id: 'default', name: '日常' }];
    h += '<div style="margin-bottom:8px"><div style="font-size:14px;color:var(--ink-soft);margin-bottom:4px">' +
      pavatarHTML(pagentAvatar(ag.id), '🤖', 24) + ' ' + psmsEsc(ag.name) + '</div>';
    for (var j = 0; j < rms.length; j++) {
      h += '<div class="list-item" data-psms-open="' + psmsEsc(ag.id) + '|' + psmsEsc(rms[j].id) +
        '" style="cursor:pointer"><span>💬</span><span>' + psmsEsc(rms[j].name) + '</span></div>';
    }
    h += '</div>';
  }
  h += '<button class="pent-btn" style="width:calc(100% - 24px);margin:0 12px" onclick="prMessagesContent()">← 返回列表</button></div>';
  el.innerHTML = h;
  el.querySelectorAll('[data-psms-open]').forEach(function (node) {
    node.onclick = function () {
      var parts = node.getAttribute('data-psms-open').split('|');
      psmsOpenChat(parts[0], parts.slice(1).join('|'));
    };
  });
}

async function psmsOpenChat(aid, rid, keepOffset, forceTail) {
  var sameThread=!!keepOffset && _psmsAgentId===aid && _psmsRoomId===rid && _psmsView==='chat';
  var seq = ++_psmsViewSeq;
  var el = (document.getElementById('pvueMessagesHost'));
  if (!el) return;
  el.style.overflow = 'hidden';
  _psmsAgentId = aid; _psmsRoomId = rid; _psmsView = 'chat';
  if (!keepOffset) _psmsOffset = 50;
  var ag = psmsGetAgent(aid);
  var rn = psmsGetRoomName(aid, rid);
  var msgs = await psmsGetMsgs(aid, rid);
  if (seq !== _psmsViewSeq || !_psmsViewing(aid, rid)) return;
  _psmsMarkRead(aid, rid);
  // Background reply may rerender while the keyboard remains open. Keep the
  // current thread's draft, focus and reading anchor, not another thread's.
  var oldList=sameThread?document.getElementById('psmsList'):null;
  var oldInp=sameThread?document.getElementById('psmsInp'):null;
  var savedAnchor=oldList&&window.__pentKeyboard?window.__pentKeyboard.capture(oldList):null;
  var draft=oldInp?oldInp.value:'',hadFocus=oldInp&&document.activeElement===oldInp;
  var selStart=oldInp?oldInp.selectionStart:null,selEnd=oldInp?oldInp.selectionEnd:null;
  _psmsHasMore = msgs.length > _psmsOffset;
  var show = msgs.slice(Math.max(0, msgs.length - _psmsOffset));
  var h = '<div style="display:flex;flex-direction:column;height:100%">';
  h += '<div style="display:flex;align-items:center;padding:8px 12px;gap:8px;border-bottom:1px solid var(--line);flex-shrink:0">' +
    '<span class="pa-back" onclick="prMessagesContent()" role="button" aria-label="返回短信列表">‹</span>' +
    '<span class="psms-avatar" aria-hidden="true">' + pavatarHTML(pagentAvatar(ag.id), '🤖', 44) + '</span>' +
    '<div style="flex:1"><div style="font-size:15px;color:var(--ink)">' + psmsEsc(ag.name) + '</div>' +
    '<div style="font-size:11px;color:var(--ink-soft)">' + psmsEsc(rn) + '</div></div></div>';
  if (_psmsHasMore) {
    h += '<div data-psms-earlier style="text-align:center;padding:6px;flex-shrink:0">' +
      '<span onclick="psmsLoadMore()" style="color:var(--accent);cursor:pointer;font-size:12px">▲ 加载更早的消息</span></div>';
  }
  h += '<div id="psmsList" style="flex:1;overflow-y:auto;padding:8px;-webkit-overflow-scrolling:touch">';
  var lastDay = '';
  for (var i = 0; i < show.length; i++) {
    var m = show[i], isAI = m.role === 'ai';
    var realIdx = msgs.length - show.length + i;
    var day = new Date(m.time).toLocaleDateString('zh-CN');
    if (day !== lastDay) { lastDay = day; h += '<div class="psms-date">' + psmsEsc(day) + '</div>'; }
    h += '<div style="display:flex;flex-direction:column;align-items:' + (isAI ? 'flex-start' : 'flex-end') +
      ';margin:4px 0" data-psms-del="' + psmsEsc(m.id || '') + '">';
    if (isAI) h += '<span style="font-size:10px;color:var(--ink-soft);margin-left:8px">' + psmsEsc(ag.name) + '</span>';
    h += '<div style="max-width:75%;padding:8px 12px;border-radius:' +
      (isAI ? '2px 12px 12px 12px' : '12px 2px 12px 12px') + ';background:' +
      (isAI ? 'var(--bubble-other)' : 'var(--bubble-self)') + ';color:var(--ink);border:1px solid var(--line)' +
      ';font-size:14px;word-break:break-word">' + psmsEsc(m.text).replace(/\n/g, '<br>') + '</div>';
    h += '<span style="font-size:9px;color:var(--ink-soft);margin-top:1px">' +
      new Date(m.time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) +
      (!isAI ? ' <span class="psms-read">' +
        (msgs.slice(realIdx + 1).some(function (x) { return x.role === 'ai'; }) ? '已读' : '未读') +
        '</span>' : '') + '</span></div>';
  }
  h += '</div>';
  h += '<div class="af-chat-composer" style="display:flex;gap:8px;padding:8px;padding-bottom:50px;border-top:1px solid var(--line);flex-shrink:0">' +
    '<input id="psmsInp" class="pent-inp" style="flex:1" placeholder="输入短信…" onkeydown="if(event.key===\'Enter\')psmsSendMsg()">' +
    '<button class="pent-btn" onclick="psmsSendMsg()">发送</button></div></div>';
  if(oldList&&oldInp&&oldList.isConnected){
    var temp=document.createElement('div');temp.innerHTML=h;
    var incoming=temp.querySelector('#psmsList'), oldEarlier=el.querySelector('[data-psms-earlier]'), newEarlier=temp.querySelector('[data-psms-earlier]');
    if(oldEarlier&&!newEarlier)oldEarlier.remove();
    else if(!oldEarlier&&newEarlier)oldList.parentNode.insertBefore(newEarlier,oldList);
    oldList.innerHTML=incoming.innerHTML;
  }else el.innerHTML = h;
  el.querySelectorAll('[data-psms-del]').forEach(function (node) {
    node.onclick = function () {
      var mid = node.getAttribute('data-psms-del');
      if (mid && confirm('删除这条消息？')) psmsDelMsg(mid);
    };
  });
  var lst = document.getElementById('psmsList'), newInp=document.getElementById('psmsInp');
  if(newInp&&sameThread&&newInp!==oldInp){newInp.value=draft;if(hadFocus){try{newInp.focus({preventScroll:true});newInp.setSelectionRange(selStart,selEnd)}catch(e){}}}
  if(lst){
    if(savedAnchor&&!forceTail&&window.__pentKeyboard)window.__pentKeyboard.restore(lst,savedAnchor);
    else{lst.scrollTop=lst.scrollHeight;if(window.__pentKeyboard)window.__pentKeyboard.note(lst,true)}
    requestAnimationFrame(function(){
      if(seq!==_psmsViewSeq||document.getElementById('psmsList')!==lst)return;
      if(!savedAnchor||forceTail){lst.scrollTop=lst.scrollHeight;if(window.__pentKeyboard)window.__pentKeyboard.note(lst,true)}
    });
  }
}

async function psmsSendMsg() {
  var inp = document.getElementById('psmsInp');
  if (!inp) return;
  var t = inp.value.trim();
  if (!t || !_psmsAgentId || inp._savingSMS) return;
  var aid = _psmsAgentId, rid = _psmsRoomId,draft=inp.value;
  inp._savingSMS=true;
  var userMsg = {
    id: 'sm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    role: 'user', text: t, time: Date.now(),
  };
  var msgs;
  try {
    msgs = await psmsMutateMsgs(aid, rid, function (list) { list.push(userMsg); });
  } catch (e) {
    inp._savingSMS=false;
    pnotify({ title: '📱 短信保存失败', text: '草稿已保留；'+((e && e.message) || '存储出错'), icon: '⚠️' });
    return;
  }
  inp._savingSMS=false;if(inp.value===draft)inp.value='';
  if (_psmsViewing(aid, rid)) await psmsOpenChat(aid, rid, true, true);
  psmsUpdateAllContext();
  try {
    if (typeof pmemRememberCommand === 'function') pmemRememberCommand(pmemConv(aid, rid), t);
    if (typeof pmemMaybeExtract === 'function') {
      pmemMaybeExtract(pmemConv(aid, rid), msgs.map(function (m) {
        return { role: m.role === 'ai' ? 'ai' : 'user', text: m.text };
      }));
    }
  } catch (e) {}
  var ag = psmsGetAgent(aid);
  if (_psmsViewing(aid, rid)) {
    var lst = document.getElementById('psmsList');
    if (lst) {
      var typing = document.createElement('div');
      typing.className = 'psms-typing';
      typing.id = 'psmsTyping';
      typing.textContent = ag.name + ' 正在输入…';
      var a=window.__pentKeyboard&&window.__pentKeyboard.capture(lst);
      lst.appendChild(typing);
      if(a)window.__pentKeyboard.restore(lst,a);else lst.scrollTop=lst.scrollHeight;
    }
  }
  try {
    var sysPrompt = (ag.personaTemplate ? String(ag.personaTemplate).substring(0, 400) + '\n' : '') +
      '你是' + ag.name + '。这是短信对话，保持简短自然（1-3句话），像真人发短信一样。当前时间：' +
      new Date().toLocaleString('zh-CN') + '。';
    var wxCtx = await psmsBuildWxContext(aid, rid);
    if (wxCtx) sysPrompt += wxCtx;
    var ctx = msgs.slice(-50)
      .filter(function (m) { return (m.text || '').trim(); })
      .map(function (m) { return { role: m.role === 'ai' ? 'assistant' : 'user', content: m.text }; });
    ctx.unshift({ role: 'system', content: sysPrompt });
    var fullText = '';
    var ac = new AbortController();
    await callDeepSeekForSMS(ctx, function (chunk) { fullText += chunk; }, ac);
    if (fullText && fullText.trim()) {
      var aiMsg = {
        id: 'sm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        role: 'ai', text: fullText.trim(), time: Date.now(),
      };
      // 读-改-写追加：等待回复期间的新消息/删除/主动短信都不会被整表覆盖
      await psmsMutateMsgs(aid, rid, function (list) {
        if (!list.some(function (m) { return m.id === aiMsg.id; })) list.push(aiMsg);
      });
      psmsUpdateAllContext();
      if (_psmsViewing(aid, rid)) {
        _psmsMarkRead(aid, rid);
        psmsOpenChat(aid, rid, true);
      } else {
        pnotify({
          title: '📱 ' + ag.name,
          text: aiMsg.text.substring(0, 60) + (aiMsg.text.length > 60 ? '...' : ''),
          icon: '💬',
        });
        if (typeof pupdateBadges === 'function') pupdateBadges();
      }
    } else if (_psmsViewing(aid, rid)) {
      psmsOpenChat(aid, rid, true);
    }
  } catch (e) {
    pnotify({ title: '📱 短信发送失败', text: ((e && e.message) || '网络错误') + '（检查设置里渠道）', icon: '⚠️' });
    if (_psmsViewing(aid, rid)) psmsOpenChat(aid, rid, true);
  }
}

// ===== 统一 API 层 =====
var _apiKeyErrorShown = false;
function papiErrorToast(status) {
  if (status === 401 || status === 403) {
    if (!_apiKeyErrorShown) {
      _apiKeyErrorShown = true;
      pnotify({ title: '🔑 API Key 无效', text: '请在设置中检查 Key', icon: '⚠️' });
      setTimeout(function () { _apiKeyErrorShown = false; }, 10000);
    }
    return 'key';
  }
  if (status === 429) { pnotify({ title: '⏳ 请求太频繁', text: '请稍后再试', icon: '⚠️' }); return 'busy'; }
  return 'default';
}
async function papiFetch(messages, opts) {
  opts = opts || {};
  try {
    var text = await pchatCompletion(messages, {
      stream: false, model: opts.model, temperature: opts.temperature,
      topP: opts.topP, maxTokens: opts.maxTokens,
      signal: opts.signal && opts.signal.signal || opts.signal,
    });
    return { ok: true, status: 200, data: text || null };
  } catch (e) {
    if (e && e.name === 'AbortError') return { ok: false, status: 0, data: null, aborted: true };
    var st = (e && e.status) || (e && e.message && e.message.indexOf('401') >= 0 ? 401 : 0);
    if (st > 0) papiErrorToast(st);
    return { ok: false, status: st || 0, data: null, error: e };
  }
}
function papiStream(messages, onChunk, opts) {
  return new Promise(function (resolve) {
    opts = opts || {};
    pchatCompletion(messages, {
      stream: true, model: opts.model, temperature: opts.temperature,
      topP: opts.topP, maxTokens: opts.maxTokens,
      signal: opts.signal && opts.signal.signal || opts.signal,
    }, {
      onChunk: onChunk,
      onDone: function (full) { resolve({ ok: true, status: 200, data: full }); },
      onError: function (e) { resolve({ ok: false, status: 0, data: null, error: e }); },
    }).catch(function (e) { resolve({ ok: false, status: 0, data: null, error: e }); });
  });
}
async function papiRetry(messages, opts) {
  opts = opts || {};
  var delays = [1000, 3000, 8000], last;
  for (var attempt = 0; attempt <= 3; attempt++) {
    var r = await papiFetch(messages, opts);
    if (r.ok) return r;
    if (r.aborted || r.status === 401 || r.status === 403 || r.status === 429) return r;
    last = r;
    if (attempt < 3) await new Promise(function (res) { setTimeout(res, delays[attempt]); });
  }
  return last;
}
// 每轮尝试独立缓冲，成功才一次性回调：流式中途失败重试不会把
// 上一轮的半截文本和新一轮拼在一起（重复/串话）。鉴权/限流不重试。
async function callDeepSeekForSMS(messages, onChunk, ac) {
  var outerSignal = ac && ac.signal || ac;
  var lastErr = null;
  for (var attempt = 0; attempt < 3; attempt++) {
    if (outerSignal && outerSignal.aborted) {
      var ab = new Error('已取消'); ab.name = 'AbortError'; throw ab;
    }
    var ctrl = new AbortController();
    var onOuterAbort = function () { try { ctrl.abort(); } catch (e) {} };
    if (outerSignal && outerSignal.addEventListener) {
      outerSignal.addEventListener('abort', onOuterAbort, { once: true });
    }
    var timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, 60000);
    try {
      var full = '';
      await pchatCompletion(messages, {
        stream: attempt === 0, temperature: 0.9,
        maxTokens: attempt === 0 ? 400 : 1200, signal: ctrl.signal,
      }, { onChunk: function (c) { full += c; } });
      clearTimeout(timer);
      if (full && onChunk) onChunk(full);
      return;
    } catch (e) {
      clearTimeout(timer);
      lastErr = e;
      if (outerSignal && outerSignal.aborted) throw e;
      var st = e && e.status;
      if (st === 401 || st === 403 || st === 429) throw e;
      if (attempt < 2) await new Promise(function (r) { setTimeout(r, 600 * (attempt + 1)); });
    } finally {
      if (outerSignal && outerSignal.removeEventListener) {
        outerSignal.removeEventListener('abort', onOuterAbort);
      }
    }
  }
  throw lastErr || new Error('API error');
}

async function psmsLoadMore() {
  if (!_psmsAgentId) return;
  _psmsOffset += 50;
  psmsOpenChat(_psmsAgentId, _psmsRoomId, true);
}
async function psmsDelMsg(id) {
  var aid = _psmsAgentId, rid = _psmsRoomId;
  if (!aid || !id) return;
  await psmsMutateMsgs(aid, rid, function (list) {
    for (var i = list.length - 1; i >= 0; i--) {
      if (list[i].id === id) { list.splice(i, 1); return; }
    }
    return false;
  });
  if (_psmsViewing(aid, rid)) psmsOpenChat(aid, rid, true);
  psmsUpdateAllContext();
}
async function psmsOpenSettings() {
  var seq = ++_psmsViewSeq;
  var el = (document.getElementById('pvueMessagesHost'));
  _psmsView = 'settings';
  var cfg = await psmsGetCfg();
  if (seq !== _psmsViewSeq) return;
  var h = '<div style="padding:12px"><div style="font-size:16px;font-weight:600;color:#fff;margin-bottom:16px">⚙️ 短信设置</div>';
  h += '<div style="margin-bottom:12px;font-size:13px;color:#aaa">哪些智能体可以主动发短信：</div>';
  var list = (agents || []);
  for (var i = 0; i < list.length; i++) {
    var ag = list[i];
    var enabled = cfg.proactiveEnabled && cfg.proactiveEnabled[ag.id];
    h += '<div class="list-item" data-psms-toggle="' + psmsEsc(ag.id) + '" style="cursor:pointer">' +
      '<span style="font-size:24px">' + pavatarHTML(pagentAvatar(ag.id), '🤖', 24) + '</span>' +
      '<span style="flex:1">' + psmsEsc(ag.name) + '</span>' +
      '<span id="psmsTog_' + psmsEsc(ag.id) + '" style="font-size:18px">' + (enabled ? '✅' : '❌') + '</span></div>';
  }
  h += '<div style="padding:12px 0;display:flex;align-items:center;gap:12px">' +
    '<span style="font-size:13px;color:#aaa">检查间隔</span>' +
    '<select id="psmsIntv" onchange="psmsCfgSet(\'intervalMin\',parseInt(this.value))" class="pent-inp" style="flex:1">' +
    [15, 30, 60, 120].map(function (v) {
      return '<option value="' + v + '"' + (cfg.intervalMin === v ? ' selected' : '') + '>每' + v + '分钟</option>';
    }).join('') + '</select></div>';
  h += '<div style="padding:12px 0;display:flex;align-items:center;gap:8px">' +
    '<span style="font-size:13px;color:#aaa">免打扰</span>' +
    '<input type="number" id="psmsQStart" value="' + psmsEsc(cfg.quietStart) + '" min="0" max="23" class="pent-inp" style="width:50px;text-align:center" onchange="psmsCfgSet(\'quietStart\',parseInt(this.value))">' +
    '<span style="color:#aaa">点 至</span>' +
    '<input type="number" id="psmsQEnd" value="' + psmsEsc(cfg.quietEnd) + '" min="0" max="23" class="pent-inp" style="width:50px;text-align:center" onchange="psmsCfgSet(\'quietEnd\',parseInt(this.value))">' +
    '<span style="color:#aaa">点</span></div>';
  h += '<button class="pent-btn" style="width:100%;margin-top:12px" onclick="prMessagesContent()">← 返回列表</button></div>';
  el.innerHTML = h;
  el.querySelectorAll('[data-psms-toggle]').forEach(function (node) {
    node.onclick = function () { psmsToggleAgent(node.getAttribute('data-psms-toggle')); };
  });
}
function psmsToggleAgent(aid) {
  psmsMutateCfg(function (cfg) {
    cfg.proactiveEnabled[aid] = !cfg.proactiveEnabled[aid];
  }).then(function (cfg) {
    var el = document.getElementById('psmsTog_' + aid);
    if (el) el.textContent = cfg.proactiveEnabled[aid] ? '✅' : '❌';
  }).catch(function () {});
}
function psmsCfgSet(key, val) {
  if (['intervalMin', 'quietStart', 'quietEnd'].indexOf(key) === -1) return;
  if (typeof val !== 'number' || !isFinite(val)) return;
  if (key === 'intervalMin') val = Math.max(5, Math.min(1440, val));
  else val = Math.max(0, Math.min(23, val));
  psmsMutateCfg(function (cfg) { cfg[key] = val; }).catch(function () {});
}
function _psmsInQuiet(cfg, hr) {
  var a = cfg.quietStart, b = cfg.quietEnd;
  if (a === b) return false;
  if (a < b) return hr >= a && hr < b;
  return hr >= a || hr < b;   // 跨午夜，如 23 点至 6 点
}
async function checkSMSProactive() {
  if (_psmsProactiveRunning) return;
  _psmsProactiveRunning = true;
  try {
    var cfg = await psmsGetCfg();
    if (!Object.values(cfg.proactiveEnabled).some(function (v) { return v; })) return;
    var now = new Date();
    if (_psmsInQuiet(cfg, now.getHours())) return;
    var intervalMs = Math.max(5, cfg.intervalMin || 30) * 60000;
    var list = (agents || []);
    for (var ai = 0; ai < list.length; ai++) {
      var aid = list[ai].id;
      if (!cfg.proactiveEnabled[aid]) continue;
      var rms = rooms && rooms[aid] ? rooms[aid] : [{ id: 'default', name: '日常' }];
      for (var ri = 0; ri < rms.length; ri++) {
        var rid = rms[ri].id;
        var stateKey = aid + '::' + rid;
        var st = cfg.proactiveState[stateKey] || {};
        // 退避门闩：上次尝试（含 [SILENT]/失败）后未到 nextAt 不再烧 API
        if (st.nextAt && Date.now() < st.nextAt) continue;
        var msgs = await psmsGetMsgs(aid, rid);
        if (!msgs.length) continue;                    // 没聊过的房间不主动骚扰
        var lastMsg = msgs[msgs.length - 1];
        if (Date.now() - lastMsg.time < intervalMs) continue;
        var lastAI = 0;
        for (var mi = msgs.length - 1; mi >= 0; mi--) {
          if (msgs[mi].role === 'ai') { lastAI = msgs[mi].time; break; }
        }
        if (lastAI && Date.now() - lastAI < intervalMs) continue;
        var ag = psmsGetAgent(aid);
        var sysPrompt = (ag.personaTemplate ? String(ag.personaTemplate).substring(0, 400) + '\n' : '') +
          '你是' + ag.name + '。这是短信对话。现在时间：' + now.toLocaleString('zh-CN') +
          '。如果现在有值得主动说的话（问候、分享、关心），请发一条简短自然的短信（1-2句）。没什么想说就只回复[SILENT]。';
        var fullText = '', failed = false;
        try {
          var ac = new AbortController();
          var tId = setTimeout(function () { try { ac.abort(); } catch (e) {} }, 15000);
          await callDeepSeekForSMS([{ role: 'system', content: sysPrompt }],
            function (chunk) { fullText += chunk; }, ac);
          clearTimeout(tId);
        } catch (e) { failed = true; }
        var sent = !failed && fullText && fullText.trim() && fullText.trim() !== '[SILENT]';
        // 记录尝试并退避：成功按间隔，沉默/失败指数退避（上限 12 小时）
        await psmsMutateCfg(function (c) {
          var cur = c.proactiveState[stateKey] || {};
          var fails = sent ? 0 : Math.min(5, (cur.fails || 0) + 1);
          c.proactiveState[stateKey] = {
            lastAttempt: Date.now(),
            fails: fails,
            nextAt: Date.now() + (sent ? intervalMs
              : Math.min(12 * 3600000, intervalMs * Math.pow(2, fails))),
          };
        }).catch(function () {});
        if (!sent) continue;
        var aiMsg = {
          id: 'sm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          role: 'ai', text: fullText.trim(), time: Date.now(),
        };
        await psmsMutateMsgs(aid, rid, function (list2) {
          if (!list2.some(function (m) { return m.id === aiMsg.id; })) list2.push(aiMsg);
        });
        if (typeof pmemNote === 'function') {
          pmemNote(pmemConv(aid, rid), '我主动给她发了短信：' + aiMsg.text.substring(0, 80), 4);
        }
        psmsUpdateAllContext();
        if (_psmsViewing(aid, rid)) {
          _psmsMarkRead(aid, rid);
          psmsOpenChat(aid, rid, true);
        } else {
          pnotify({
            title: '📱 ' + ag.name + ' 发来短信',
            text: aiMsg.text.substring(0, 80), icon: '💬', sys: true, target: 'paMessages',
          });
          if (typeof pupdateBadges === 'function') pupdateBadges();
        }
        return;   // 每轮检查最多主动发一条，防多角色多房间连环烧 API
      }
    }
  } catch (e) {} finally {
    _psmsProactiveRunning = false;
  }
}
async function psmsBuildWxContext(aid, rid) {
  try {
    aid = aid || _psmsAgentId || activeAgentId;
    rid = rid || _psmsRoomId || activeRoomId;
    var ctx = '';
    var rd = await idbGet('room_' + aid + '_' + rid);
    if (rd && rd.messages && rd.messages.length) {
      var wxMsgs = rd.messages.filter(function (m) {
        return !m.offline && !m.excludeFromContext && (m.text || '').trim();
      }).slice(-30);
      if (wxMsgs.length) {
        ctx += '\n\n【最近的微信聊天记录（同房间）】';
        wxMsgs.forEach(function (m) {
          ctx += '\n' + (m.role === 'user' ? '用户' : '你') + '：' + (m.text || '').substring(0, 80);
        });
      }
    }
    if (rd && rd.memoryStore && rd.memoryStore.length) {
      ctx += '\n\n【你对用户的记忆】';
      rd.memoryStore.forEach(function (m) { ctx += '\n- ' + m.key + '：' + m.value; });
    }
    if (rd && rd.diaryEntries && rd.diaryEntries.length) {
      ctx += '\n\n【最近的日记】';
      rd.diaryEntries.slice(-5).forEach(function (d) {
        ctx += '\n- ' + String(d.content || '').substring(0, 60);
      });
    }
    if (typeof pmemPromptBlock === 'function') {
      var pb = pmemPromptBlock(pmemConv(aid, rid), '');
      if (pb) ctx += pb;
    }
    var md = await idbGet('agent_' + aid + '_moments');
    if (md && md.length) {
      ctx += '\n\n【最近的朋友圈】';
      md.slice(-5).forEach(function (m) {
        ctx += '\n- ' + String(m.content || '').substring(0, 60);
      });
    }
    return ctx;
  } catch (e) { return ''; }
}
async function psmsUpdateAllContext() {
  var aid = activeAgentId, rid = activeRoomId;
  try {
    var msgs = await psmsGetMsgs(aid, rid);
    // 等待期间切了话题：旧结果不许覆盖新话题的短信上下文
    if (aid !== activeAgentId || rid !== activeRoomId) return;
    var all = '';
    if (msgs.length > 0) {
      var recent = ptail(msgs.filter(function (m) { return (m.text || '').trim(); }), pctx('smsMsgs'));
      var ag = psmsGetAgent(aid);
      all += '\n【与' + ag.name + '（' + psmsGetRoomName(aid, rid) + '）的短信】';
      recent.forEach(function (m) {
        all += '\n' + (m.role === 'ai' ? ag.name : '用户') + '：' + (m.text || '').substring(0, 80);
      });
    }
    _psmsAllContext = all;
  } catch (e) {
    if (aid === activeAgentId && rid === activeRoomId) _psmsAllContext = '';
  }
}
function paddSMS() { psmsSendMsg(); }
function pdelSMS(id) { psmsDelMsg(id); }
// Restore desktop wallpaper (try localStorage first, then IndexedDB), else apply theme
try{var _pw=PStore.ls.getRaw('pent_wp');if(_pw)_pdt.style.background='url('+_pw+') center/cover'}catch(e){}
if(!_pw){try{idbGet('pent_wp').then(function(d){if(d&&d.d)_pdt.style.background='url('+d.d+') center/cover'})}catch(e){}}
if(typeof papplyTheme==='function'){try{papplyTheme()}catch(e){}}; /* theme vars always apply; wallpaper preserved inside */

// ===== STANDALONE GAMES =====
var PGAMES=[{id:"pgame_2048",icon:"🔢",name:"2048",desc:"滑动合并数字，凑出2048"},{id:"pgame_gomoku",icon:"⚫",name:"五子棋",desc:"15路棋盘，对战AI"},{id:"pgame_guess",icon:"🎯",name:"猜数字",desc:"1-100之间猜"},{id:"pgame_rps",icon:"✊",name:"石头剪刀布",desc:"三局两胜vs AI"},{id:"pgame_bj",icon:"🃏",name:"21点",desc:"经典扑克"},{id:"pgame_snake",icon:"🐍",name:"贪吃蛇",desc:"控制蛇吃食物，越长越快"},{id:"pgame_minesweeper",icon:"💣",name:"扫雷",desc:"避开地雷，翻开所有格子"},{id:"pgame_drawguess",icon:"🎨",name:"你画我猜",desc:"它画你猜 / 你画它猜，本地词库"},{id:"pgame_flight",icon:"🛩️",name:"飞行棋",desc:"简版赛道，撞机送回起点"}];
function popenGame(gid){try{if(gid==="pgame_2048")pgame2048();else if(gid==="pgame_gomoku")pgamegomoku();else if(gid==="pgame_guess")pgameguess();else if(gid==="pgame_rps")pgamerps();else if(gid==="pgame_bj")pgamebj();else if(gid==="pgame_snake")pgamesnake();else if(gid==="pgame_minesweeper")pgameminesweeper();else if(gid==="pgame_drawguess")pgameDrawGuess();else if(gid==="pgame_flight")pgameFlight()}catch(e){pnotify({title:'游戏打开失败',text:e.message,icon:'⚠️'})}}
function prGamesContent(){var el=document.getElementById("pvueGamesHost");var rem=[];try{rem=JSON.parse(PStore.ls.getRaw("pent_removed")||"[]")}catch(e){}var h="<div style=padding:12px;color:#fff;font-size:15px;text-align:center;margin-bottom:8px>已安装的小游戏</div>";var inst=PGAMES.filter(function(g){return rem.indexOf(g.id)<0});if(inst.length===0){h+="<div style=color:#888;text-align:center;padding:40px>🎮<br>还没有安装游戏<br><span style=font-size:12px>去商店下载吧</span></div>"}else{for(var i=0;i<inst.length;i++){var g=inst[i];h+="<div class=list-item style=display:flex;align-items:center;gap:12px;cursor:pointer><span style=font-size:28px>"+g.icon+"</span><div style=flex:1><div style=font-size:15px;color:#fff>"+g.name+"</div><div style=font-size:12px;color:#888>"+g.desc+"</div></div><span style=color:var(--accent)>▶ 开始</span></div>"}}PUI.setHTML(el,h,'games');var items=el.querySelectorAll(".list-item");for(var j=0;j<items.length;j++){(function(gid){items[j].onclick=function(){popenGame(gid)}})(inst[j].id)}}






function prGames(){pentVueMount('games');}
// ===== 第10.9切流：桌面/锁屏/聊天只走 Vue =====
function pdtBindPageDots(){
  var pages=document.getElementById('pdtpages');
  if(!pages||pages._pdtDotsBound)return;
  pages._pdtDotsBound=true;
  var ticking=false;
  pages.addEventListener('scroll',function(){
    if(ticking)return;ticking=true;
    requestAnimationFrame(function(){ticking=false;if(typeof pdtRenderDots==='function')pdtRenderDots()});
  },{passive:true});
}
var _pvueShellTimer=null,_pvueShellTries=0;
function pvueShellApply(force){
  // 桌面正在编辑/搜索时不重建骨架，避免打断；稍后重试，锁屏/隐藏桌面不受影响
  if(!force&&_pdt&&_pdt.classList.contains('show')){
    var inp=document.getElementById('pdtsearchInp');
    var res=document.getElementById('pdtsearchres');
    if(_pEditMode||(inp&&inp.value)||(res&&res.style.display==='block')){
      if(_pvueShellTries++<20){clearTimeout(_pvueShellTimer);_pvueShellTimer=setTimeout(function(){pvueShellApply(false)},1000);}
      return;
    }
  }
  _pvueShellTries=0;
  if(typeof PLazy==='undefined')return;
  PLazy.load('js/vue/pages-vue.js','PVueMemoMount').then(function(){
    pentVueMount('desktop');
    pentVueMount('lockscreen');
    pentVueMount('chat');
  }).catch(function(e){
    try{PStore.ls.setRaw('pent_rescue_last_error','Vue bundle 加载失败：'+(e&&e.message?e.message:e))}catch(x){}
    if(typeof pentOpenRescue==='function')pentOpenRescue();
  });
}
setTimeout(function(){pvueShellApply(false)},0);
