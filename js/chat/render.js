// ===== js/chat/render.js — Tab 导航 + 消息渲染 =====
// 阶段1拆分: 原 index.html 内联脚本第 1562-1955 行, 顺序与全局作用域不变。
// ====================================================================
//  Tab Navigation
// ====================================================================
var _pageSwitchGen = 0;
var _chatPageMap = { chat: 'pageChat', moments: 'pageMoments', diary: 'pageDiary', timeline: 'pageTimeline', profile: 'pageProfile', todo: 'pageTodo', playlist: 'pagePlaylist', wallet: 'pageWallet' };
var _chatTabMap = { chat: 0, moments: 1, diary: 2, timeline: 3, todo: 4, playlist: 5, wallet: 6, profile: 7 };

// 聊天 App 页面自愈：保证恰好一个 .page.active 且与底部 tab 一致，
// 清掉 slide/opacity/transform 残留。快速来回点 tab、切后台、锁屏恢复、
// 重进聊天 App 后都可调用；preferred 不传则保留当前页，当前页状态已
// 损坏（零个/多个 active）时按高亮 tab 恢复，再不行回聊天页。
function phealChatPage(preferred) {
  try {
    var pages = Array.prototype.slice.call(document.querySelectorAll('.page'));
    if (!pages.length) return false;
    var target = null;
    if (preferred && _chatPageMap[preferred]) target = document.getElementById(_chatPageMap[preferred]);
    var actives = pages.filter(function (el) { return el.classList.contains('active'); });
    if (!target && actives.length === 1) target = actives[0];
    if (!target) {
      var tab = document.querySelector('.tab-item.active');
      var tabName = tab && tab.dataset ? tab.dataset.page : null;
      if (tabName && _chatPageMap[tabName]) target = document.getElementById(_chatPageMap[tabName]);
    }
    if (!target) target = document.getElementById('pageChat') || pages[0];
    pages.forEach(function (el) {
      el.classList.remove('slide-in', 'slide-out');
      if (el !== target) el.classList.remove('active');
      if (el.style) { el.style.opacity = ''; el.style.transition = ''; el.style.transform = ''; }
    });
    target.classList.add('active');
    var targetName = null;
    for (var k in _chatPageMap) if (_chatPageMap[k] === target.id) targetName = k;
    document.querySelectorAll('.tab-item').forEach(function (t) {
      t.classList.toggle('active', !!targetName && t.dataset && t.dataset.page === targetName);
    });
    return true;
  } catch (e) { return false; }
}

function switchPage(name) {
  if (!_chatPageMap[name]) name = 'chat';
  if (typeof lockActive !== 'undefined' && lockActive) { phealChatPage(); return; }
  if (typeof PRouter !== 'undefined') { try { PRouter.go('phone:' + name); } catch (e) {} }
  var gen = ++_pageSwitchGen;
  var targetPage = document.getElementById(_chatPageMap[name]);
  if (!targetPage) { phealChatPage('chat'); return; }

  if (name !== 'timeline' && typeof stopTimelineReplay === 'function') {
    try { stopTimelineReplay(); } catch (e) {}
  }

  // 同步定版页面状态，不再依赖 animationend 摘旧页 active：
  // 旧写法快速来回切 tab 时，旧页的 animationend 回调会把刚切回的
  // 页面也摘掉，最终零个 .page.active，主体全空白且重进不恢复。
  document.querySelectorAll('.page').forEach(function (el) {
    el.classList.remove('slide-in', 'slide-out');
    if (el !== targetPage) el.classList.remove('active');
    if (el.style) { el.style.opacity = ''; el.style.transition = ''; el.style.transform = ''; }
  });
  targetPage.classList.add('active');
  if (name !== 'timeline') {
    targetPage.classList.add('slide-in');
    setTimeout(function () {
      if (gen === _pageSwitchGen) targetPage.classList.remove('slide-in');
    }, 350);
  }
  document.querySelectorAll('.tab-item').forEach(function (t) {
    t.classList.toggle('active', !!(t.dataset && t.dataset.page === name));
  });

  // 单页渲染失败不许拖垮整页：页面先定版，渲染各自兜底
  try {
    if (name === 'moments') {
      momentsUnread = 0;
      if (typeof updateMomentsBadge === 'function') updateMomentsBadge();
      if (typeof renderMoments === 'function') renderMoments();
    } else if (name === 'diary') { if (typeof renderDiaryPage === 'function') renderDiaryPage(); }
    else if (name === 'profile') { if (typeof renderProfilePage === 'function') renderProfilePage(); }
    else if (name === 'chat') { renderPageChat(); }
    else if (name === 'todo') { if (typeof renderTodoPage === 'function') renderTodoPage(); }
    else if (name === 'playlist') { if (typeof renderPlaylistPage === 'function') renderPlaylistPage(); }
    else if (name === 'wallet') { if (typeof renderWalletPage === 'function') renderWalletPage(); }
    else if (name === 'timeline') {
      if (typeof renderTimelineCalendar === 'function') renderTimelineCalendar();
      if (typeof showTimelineToday === 'function') showTimelineToday();
    }
  } catch (e) {
    try { console.error('switchPage render failed', name, e); } catch (e2) {}
    phealChatPage(name);
    if (typeof showToast === 'function') showToast(PI18n.t("95b7a39b16dcba"));
  }

  ['hidePlusMenu', 'hideMomentsEditor', 'hideProfileEditor', 'hideRedPacketEditor'].forEach(function (fn) {
    try { if (typeof window[fn] === 'function') window[fn](); } catch (e) {}
  });
}

var _chatRevealGen = 0;
// 聊天 Vue 宿主（第10.9切流后唯一入口，常驻幂等不闪现）。
function prChatVueEnsure() { pentVueMount('chat'); }
function renderPageChat() {
  prChatVueEnsure();
  var gen = ++_chatRevealGen;
  var box = document.getElementById('messages');
  // 先藏消息区再渲染/定位：首帧 scrollTop 还在顶部时会闪现最早对话框，
  // 钉到底并过两帧后才露出，用户第一眼只看到最新消息。
  try{document.body.classList.add('pent-noflash');if(box)box.classList.add('pent-positioning')}catch(e){}
  presetMsgWindow(); // 打开/回到聊天默认看最新内容（滚到底），不留在最早/历史位置
  try { if (typeof updateAvatars === 'function') updateAvatars(); } catch (e) {}
  try { if (typeof updateCharacterStatus === 'function') updateCharacterStatus(); } catch (e) {}
  // 同步渲染最新窗口：旧写法延时 50ms，期间会先露出上次停留的最早/历史位置
  try { renderMessages(true, { latest: true }); }
  catch (e) {
    var c = document.getElementById('messages');
    if (c) c.innerHTML = "<div style=\"text-align:center;padding:24px 16px;color:#999;font-size:13px;\"><!--pi:bba6771a941794-->聊天记录加载失败，点底部「微信」再试一次<!--/pi--><br><button onclick=\"renderPageChat()\" style=\"margin-top:10px;padding:8px 18px;border:none;border-radius:16px;background:var(--wechat-green,#07c160);color:#fff;cursor:pointer;\"><!--pi:7bdd5ce1e298a9-->重新加载<!--/pi--></button></div>";
    phealChatPage('chat');
  }
  try { if (typeof renderQuickReplies === 'function') renderQuickReplies(); } catch (e) {}
  var revealed = false;
  function pinAndReveal() {
    if (gen !== _chatRevealGen || revealed) return; // 兜底定时器不许在露出后把用户拽回底部
    revealed = true;
    try {
      var m = document.getElementById('messages');
      if (m) { void m.offsetHeight; m.scrollTop = m.scrollHeight; }
    } catch (e) {}
    try{document.body.classList.remove('pent-noflash');var m2=document.getElementById('messages');if(m2)m2.classList.remove('pent-positioning')}catch(e){}
  }
  try{
    // 强制布局后先钉一次底，再等两帧（字体/气泡高度定版）复钉才露出
    if(box){void box.offsetHeight;box.scrollTop=box.scrollHeight}
    requestAnimationFrame(function(){requestAnimationFrame(pinAndReveal)});
    setTimeout(pinAndReveal,400);
  }catch(e){pinAndReveal()}
}



// ====================================================================
//  Messages Render
// ====================================================================
// 聊天区统一转义：消息文本/名字/礼物名/收藏/引用都可能来自导入备份或 AI 输出
function chatEsc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
// 消息操作按钮：DOM 建节点 + 闭包绑 id，id 含引号也注入不了
function _msgOverlay(msg) {
  var del = document.createElement('div');
  del.className = 'delete-overlay';
  [['quote', '↩', ''], ['star', '⭐', 'background:#f0c040;color:#333;'], ['delete', '删除', '']].forEach(function (b) {
    var btn = document.createElement('button');
    btn.textContent = b[1];
    if (b[2]) btn.style.cssText = b[2];
    btn.dataset.act = b[0];
    btn.dataset.mid = msg.id;
    del.appendChild(btn);
  });
  return del;
}

// ── 长对话滑动窗口分页 ──────────────────────────────────────────────
// 旧版：>250 条只渲染最近 200，但点「查看更早」/搜索就一次渲染全部，
// 几千条 DOM + 每条 7 个监听器直接卡死，加载后滚动位置还跳回顶部。
// 新版：首屏最近 120 条；上滑/点按钮每次往前加载 100 条，下滑回底部
// 同理往后加载；DOM 里同时最多 400 条（滑动窗口，超出从另一头裁掉），
// 加载时用锚点行保持滚动位置不跳。数据本身全量存在 IndexedDB 不删，
// 这里只是渲染窗口上限。事件全部委托到容器，行上不再挂监听器。
const RENDER_LIMIT = 120;   // 首屏渲染条数
const MSG_PAGE = 100;       // 每次往前/往后加载条数
const MSG_MAX_DOM = 400;    // DOM 同时最多保留条数
var renderShowAll = false;  // 兼容旧引用：窗口已到最开头时为 true
var _winStart = null, _winEnd = null, _winTopic = '', _winFollow = true;
var _winLastLoad = 0;
var _winUserScrollGen = 0;
var _winSuppressScrollUntil = 0; // 程序化渲染/钉底期间不触发上滑加载，防打开聊天被拽到最早内容

function presetMsgWindow() { _winStart = null; _winEnd = null; _winFollow = true; renderShowAll = false; }
function _winTopicKey() {
  try { return String(activeAgentId) + '/' + String(activeRoomId); } catch (e) { return ''; }
}
function pmsgWindowState() {
  return { start: _winStart, end: _winEnd, total: (typeof messages !== 'undefined' && Array.isArray(messages)) ? messages.length : 0, follow: _winFollow };
}
function _winBtn(kind, total) {
  var b = document.createElement('div');
  b.className = 'msg-load-btn msg-load-' + kind;
  b.dataset.load = kind;
  b.style.cssText = 'text-align:center;padding:12px;cursor:pointer;color:var(--wechat-green);font-size:13px;flex:none;';
  b.textContent = kind === 'earlier'
    ? PI18n.t("f98d7b9fef083d") + total + PI18n.t("670df4da9116b9") + (_winStart + 1) + '–' + _winEnd + PI18n.t("624bee9cbd8427")
    : PI18n.t("1da09704bd09dc") + (total - _winEnd) + PI18n.t("e1cf7120560958");
  return b;
}
// A failure is local status, not a fabricated AI message. Retrying invokes
// the same stored user message (by ID), never creates a duplicate.
function pchatAppendReplyStatus(row,msg){
  if(!msg||msg.role!=='user'||msg._replyState!=='failed')return;
  var status=document.createElement('div');status.className='pchat-reply-status';
  var label=document.createElement('span');label.textContent=typeof pchatReplyErrorLabel==='function'?pchatReplyErrorLabel(msg._replyError):PI18n.t("3acd6932b6ef42");status.appendChild(label);
  var retry=document.createElement('button');retry.type='button';retry.className='pchat-retry-btn';retry.textContent=PI18n.t("7fcfe2480c4df6");retry.dataset.retryId=msg.id;
  status.appendChild(retry);row.appendChild(status);
}

function _winAttach(container) {
  if (container._winAttached) return;
  container._winAttached = true;
  function userScroll() { ++_winUserScrollGen; _winSuppressScrollUntil = 0; }
  container.addEventListener('wheel', userScroll, {passive:true});
  container.addEventListener('touchmove', userScroll, {passive:true});
  container.addEventListener('pointermove', function(e){if(e.pointerType==='mouse'&&e.buttons)userScroll()}, {passive:true});
  container.addEventListener('click', function (e) {
    var retry=e.target.closest&&e.target.closest('[data-retry-id]');if(retry){e.stopPropagation();if(typeof retryChatMessage==='function')retryChatMessage(retry.dataset.retryId);return}
    var load = e.target.closest ? e.target.closest('[data-load]') : null;
    if (load) { if (load.dataset.load === 'earlier') ploadEarlierMessages(true); else ploadLaterMessages(true); return; }
    var btn = e.target.closest ? e.target.closest('.delete-overlay button[data-act]') : null;
    if (btn) {
      var mid = btn.dataset.mid;
      if (btn.dataset.act === 'quote') startQuote(mid);
      else if (btn.dataset.act === 'star') { toggleStar(mid); e.stopPropagation(); }
      else if (btn.dataset.act === 'delete') deleteMsg(mid);
    }
  });
  container.addEventListener('dblclick', function (e) {
    if (e.target.closest && e.target.closest('.rp-bubble')) return;
    var row = e.target.closest ? e.target.closest('.msg-row') : null;
    if (row && row.dataset.msgId) showReactionBar(row.dataset.msgId, e);
  });
  var pressTimer = null;
  function cancelPress() { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } }
  function startPress(e) {
    if (e.target.closest && e.target.closest('.delete-overlay,button,.rp-bubble')) return;
    var row = e.target.closest ? e.target.closest('.msg-row') : null;
    if (!row || !row.dataset.msgId || row.dataset.noOverlay) return;
    cancelPress();
    var mid = row.dataset.msgId;
    pressTimer = setTimeout(function () { pressTimer = null; showDeleteOverlay(mid); }, 400);
  }
  container.addEventListener('mousedown', startPress);
  container.addEventListener('mouseup', cancelPress);
  container.addEventListener('mouseleave', cancelPress);
  container.addEventListener('touchstart', startPress, { passive: true });
  container.addEventListener('touchend', cancelPress);
  container.addEventListener('touchmove', function () {
    cancelPress();
    container.querySelectorAll('.delete-overlay.show').forEach(function (el) { el.classList.remove('show'); });
  }, { passive: true });
  container.addEventListener('scroll', function () {
    if (Date.now() < _winSuppressScrollUntil || (window.__pentKeyboard&&window.__pentKeyboard.isAdjusting(container))) return;
    // 聊天页隐藏时 scrollTop 会被浏览器归零，不能误判成「滑到顶部」去加载更早消息
    var page = document.getElementById('pageChat');
    if (!container.clientHeight || (page && !page.classList.contains('active'))) return;
    var total = Array.isArray(messages) ? messages.length : 0;
    var distBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
    _winFollow = distBottom <= 72 && _winEnd >= total;
    if (container.scrollTop < 70 && _winStart > 0) ploadEarlierMessages(false);
    else if (distBottom < 70 && _winEnd < total) ploadLaterMessages(false);
  }, { passive: true });
}
function ploadEarlierMessages(force) {
  var now = Date.now();
  if (!force && now - _winLastLoad < 300) return;
  if (_winStart == null || _winStart <= 0) return;
  _winLastLoad = now;
  _winStart = Math.max(0, _winStart - MSG_PAGE);
  if (_winEnd - _winStart > MSG_MAX_DOM) _winEnd = _winStart + MSG_MAX_DOM;
  _winFollow = false;
  renderMessages(false, { anchor: true });
}
function ploadLaterMessages(force) {
  var now = Date.now();
  if (!force && now - _winLastLoad < 300) return;
  var total = Array.isArray(messages) ? messages.length : 0;
  if (_winEnd == null || _winEnd >= total) return;
  _winLastLoad = now;
  _winEnd = Math.min(total, _winEnd + MSG_PAGE);
  if (_winEnd - _winStart > MSG_MAX_DOM) _winStart = _winEnd - MSG_MAX_DOM;
  _winFollow = _winEnd >= total;
  renderMessages(false, { anchor: true });
}
// 搜索定位：把窗口挪到目标消息附近再渲染，不再全量渲染
function pjumpToMessage(idx) {
  var total = Array.isArray(messages) ? messages.length : 0;
  if (!total) return null;
  idx = Math.max(0, Math.min(total - 1, idx));
  // 搜索定位只渲染目标附近 120 条，避免长聊天每次跳结果都重建 200 条气泡。
  _winStart = Math.max(0, idx - 45);
  _winEnd = Math.min(total, _winStart + 120);
  if (_winEnd - idx < 45) _winStart = Math.max(0, _winEnd - 120);
  _winFollow = _winEnd >= total;
  renderMessages(false, { focusId: messages[idx].id });
  return document.querySelector('.msg-row[data-msg-id="' + messages[idx].id + '"]');
}

function _winPinBottom(container) {
  // 打开聊天默认最新：立即 + 下一帧 + 两次延时复钉。App 刚显示/字体气泡
  // 高度变化时 scrollHeight 会变，只钉一次容易停在半路甚至顶部。
  var userGen = _winUserScrollGen, topic = _winTopicKey();
  function pin() {
    if (!_winFollow || userGen !== _winUserScrollGen || topic !== _winTopicKey()) return;
    var page = document.getElementById('pageChat');
    if (!container.clientHeight || (page && !page.classList.contains('active'))) return;
    _winSuppressScrollUntil = Date.now() + 220;
    container.scrollTop = container.scrollHeight;
    if(window.__pentKeyboard)window.__pentKeyboard.note(container,true);
  }
  _winSuppressScrollUntil = Date.now() + 520;
  container.scrollTop = container.scrollHeight;
  requestAnimationFrame(pin);
  setTimeout(pin, 90);
  setTimeout(pin, 280);
}
function renderMessages(scrollToBottom = true, opts) {
  opts = opts || {};
  const container = document.getElementById('messages');
  if (!container) return;
  // 损坏状态清洗：非数组/非对象条目直接剔除，单条坏数据不许整页空白
  if (!Array.isArray(messages)) messages = [];
  messages = messages.filter(function (m) { return m && typeof m === 'object'; });
  if (!msgReactions || typeof msgReactions !== 'object' || Array.isArray(msgReactions)) msgReactions = {};
  _winAttach(container);

  const total = messages.length;
  const prevTop = container.scrollTop;
  const readingAnchor = pchatCapture(true,false);
  const distBottom = container.scrollHeight - prevTop - container.clientHeight;
  var anchorId = null, anchorOffset = 0;
  if (opts.anchor) {
    var firstRow = container.querySelector('.msg-row');
    if (firstRow) { anchorId = firstRow.dataset.msgId; anchorOffset = firstRow.offsetTop - prevTop; }
  }
  // 窗口状态：切话题/首次 -> 最近 RENDER_LIMIT 条；跟随尾部时新消息自动跟进；
  // 正在看历史（follow=false）时新消息不打扰，只在底部出现「还有新消息」按钮
  var topic = _winTopicKey();
  var topicChanged = topic !== _winTopic;
  if (topicChanged) { _winTopic = topic; _winStart = null; _winEnd = null; _winFollow = true; }
  if (opts.latest) {
    // 打开聊天：窗口尾部强制对齐最新一条，不沿用上次翻历史的窗口
    _winEnd = total; _winStart = Math.max(0, total - RENDER_LIMIT); _winFollow = true;
  } else if (_winStart == null || _winEnd == null || total === 0) {
    _winEnd = total; _winStart = Math.max(0, total - RENDER_LIMIT); _winFollow = true;
  } else if (total > _winEnd && !opts.anchor && !opts.focusId && (readingAnchor ? readingAnchor.follow || (_winFollow && distBottom <= 72) : _winFollow)) {
    if(readingAnchor)readingAnchor.follow=true;
    var size = Math.max(RENDER_LIMIT, _winEnd - _winStart);
    _winEnd = total; _winStart = Math.max(0, total - size);
  }
  _winEnd = Math.max(0, Math.min(total, _winEnd));
  _winStart = Math.max(0, Math.min(_winStart, _winEnd));
  if (_winEnd - _winStart > MSG_MAX_DOM) _winStart = _winEnd - MSG_MAX_DOM;
  if (total > 0 && _winEnd === 0) { _winEnd = total; _winStart = Math.max(0, total - RENDER_LIMIT); }
  renderShowAll = _winStart === 0;
  const slice = messages.slice(_winStart, _winEnd);

  var frag = document.createDocumentFragment();
  if (_winStart > 0) frag.appendChild(_winBtn('earlier', total));

  var mcpHistory=typeof pmcpHistory==='function'?pmcpHistory():[];
  var lastDate = '';
  for (const msg of slice) {
   try {
    const d = new Date(msg.time);
    const dateStr = d.toLocaleDateString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN');
    if (dateStr !== lastDate) {
      lastDate = dateStr;
      const label = document.createElement('div');
      label.className = 'date-label';
      const isToday = new Date().toLocaleDateString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN') === dateStr;
      label.innerHTML = `<span>${isToday ? '今天' : dateStr}</span>`;
      frag.appendChild(label);
    }

    const row = document.createElement('div');
    row.className = `msg-row ${msg.role === 'user' ? 'out' : 'in'}`;
    row.style.animation = 'none'; // a rebuild is not a new arrival
    row.dataset.msgId = msg.id;

    // Check if voice message
    if (msg.type === 'voice') {
      const bubble = document.createElement('div');
      bubble.className = 'bubble';
      row.appendChild(bubble);
      try { renderVoiceBubble(msg, bubble); } catch (e) { bubble.textContent = msg.text || PI18n.t("aeec68e7e134f3"); }
    } else if (msg.type === 'red_packet') {
      const bubble = document.createElement('div');
      bubble.className = 'bubble rp-bubble';
      row.appendChild(bubble);
      try { renderRedPacketBubble(msg, row); } catch (e) { bubble.textContent = PI18n.t("3074542f324c9e"); row.appendChild(bubble); }
    } else if (msg.type === 'gift_sent') {
      row.className = 'msg-row';
      row.style.justifyContent = 'center';
      const card = document.createElement('div');
      card.className = 'msg-gift-sent';
      card.innerHTML = '<span class="gs-icon">' + chatEsc(msg.giftIcon || '🎁') + '</span>' + chatEsc(userProfile.name || '我') + PI18n.t("943ede16cd8a35") + chatEsc(getAgentName()) + '：<b>' + chatEsc(msg.giftIcon || '🎁') + ' ' + chatEsc(msg.giftName || '礼物') + '</b>' + (msg.giftBonus ? "<div class=\"gs-bonus\"><!--pi:3a939b3a02625e-->🌟 心意暴击！<!--/pi--></div>" : '');
      row.appendChild(card);
    } else if (msg.type === 'gift_received') {
      row.className = 'msg-row';
      row.style.justifyContent = 'center';
      const rcard = document.createElement('div');
      rcard.className = 'msg-gift-received';
      rcard.innerHTML = '<span class="gr-icon">' + chatEsc(msg.giftIcon || '🎁') + '</span>' + chatEsc(getAgentName()) + " <!--pi:d320330c31cda7-->送给你：<!--/pi--><b>" + chatEsc(msg.giftIcon || '🎁') + ' ' + chatEsc(msg.giftName || '礼物') + '</b><div class="gr-action"></div>';
      var _claimBtn = document.createElement('button');
      _claimBtn.className = 'gr-btn';
      _claimBtn.textContent = PI18n.t("08aed7ea7a82a0");
      (function (mid, gid) {
        _claimBtn.onclick = function () { claimReceivedGift(mid, gid); };
      })(msg.id, msg.giftId || '');
      rcard.querySelector('.gr-action').appendChild(_claimBtn);
      row.appendChild(rcard);
    } else {
      const bubble = document.createElement('div');
      bubble.className = 'bubble';
      if (msg.isSticker) {
        bubble.classList.add('emoji-only');
        bubble.textContent = msg.stickerEmoji || msg.text;
        if (msg.stickerLabel) {
          bubble.setAttribute('data-label', msg.stickerLabel);
          bubble.style.position = 'relative';
        }
      } else {
        bubble.textContent = msg.text;
      }
      row.appendChild(bubble);
    }
    if (msg.role !== 'user' && msg.inner && typeof pchatExtrasCfg === 'function' && pchatExtrasCfg().innerOn) {
      var _th = document.createElement('div'); _th.className = 'pinner-thought'; _th.textContent = '💭 ' + msg.inner; row.appendChild(_th);
    }

    // Delete overlay (not for red packets / gift cards)
    if (msg.type !== 'red_packet' && msg.type !== 'gift_sent' && msg.type !== 'gift_received') {
      row.appendChild(_msgOverlay(msg));
    } else {
      row.dataset.noOverlay = '1';
    }

    pchatAppendReplyStatus(row,msg);
    // Time tag
    const timeTag = document.createElement('div');
    timeTag.className = 'time-tag';
    timeTag.textContent = d.toLocaleTimeString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN', { hour: '2-digit', minute: '2-digit' });
    row.appendChild(timeTag);

    // Message reactions
    if (Array.isArray(msgReactions[msg.id]) && msgReactions[msg.id].length > 0) {
      const reactionsEl = document.createElement('div');
      reactionsEl.className = 'msg-reactions';
      reactionsEl.textContent = msgReactions[msg.id].join('');
      row.appendChild(reactionsEl);
    }

    if(typeof pmcpRenderHistory==='function')pmcpRenderHistory(row,msg,mcpHistory);
    frag.appendChild(row);
   } catch (e) { /* 单条消息损坏跳过，其余照常渲染 */ }
  }
  if (_winEnd < total) frag.appendChild(_winBtn('later', total));

  container.classList.toggle('bulk', slice.length > 30);
  var typing = document.getElementById('typing');
  container.innerHTML = '';
  container.appendChild(frag);
  if (typing) container.appendChild(typing);

  if (opts.focusId) {
    var focusRow = container.querySelector('.msg-row[data-msg-id="' + opts.focusId + '"]');
    if (focusRow) {
      _winSuppressScrollUntil = Date.now() + 350;
      container.scrollTop = Math.max(0, focusRow.offsetTop - Math.max(70, (container.clientHeight - focusRow.offsetHeight) / 2));
    }
  } else if (opts.anchor && anchorId) {
    var anchorRow = container.querySelector('.msg-row[data-msg-id="' + anchorId + '"]');
    if (anchorRow) container.scrollTop = anchorRow.offsetTop - anchorOffset;
    else container.scrollTop = prevTop;
  } else if (scrollToBottom && (opts.latest || topicChanged || distBottom <= 72)) {
    _winFollow = true;
    _winPinBottom(container);
  } else {
    if (readingAnchor && !topicChanged) pchatRestore(readingAnchor);
    else container.scrollTop = prevTop;
  }
  try { updateMoodUI(); } catch (e) {}
}

// Chat content changes share one pre-mutation reading anchor. The keyboard
// module also uses it, so content updates do not compete with resize timers.
function pchatCapture(allowAppend, forceTail) {
  var box = document.getElementById('messages');
  if (!box || !window.__pentKeyboard) return null;
  var a = window.__pentKeyboard.capture(box);
  if (!a) return null;
  if (forceTail || (allowAppend && _winEnd >= (Array.isArray(messages)?messages.length:0) - 1 && a.scrollHeight - a.top - a.height <= 72)) a.follow = true;
  return a;
}
function pchatRestore(a) {
  var box = document.getElementById('messages');
  if (a && box && window.__pentKeyboard) window.__pentKeyboard.restore(box,a);
}
function pchatMutate(fn, allowAppend, forceTail) {
  var a = pchatCapture(allowAppend,forceTail);
  try { return fn(); } finally { pchatRestore(a); }
}
function pchatSetTyping(show) {
  var el=document.getElementById('typing');
  if (!el || el.classList.contains('show')===!!show) return;
  pchatMutate(function(){el.classList.toggle('show',!!show)});
}
function pchatInsertTail(node) {
  var box=document.getElementById('messages'), typing=document.getElementById('typing');
  if (!box) return;
  box.insertBefore(node,typing&&typing.parentNode===box?typing:null);
}

// Append a single message row to the DOM without full rebuild.
// Used by multi-bubble to avoid innerHTML = '' flash.
function appendMessageRow(msg) {
  if (!msg || typeof msg !== 'object') return;
  var container = document.getElementById('messages');
  if (!container) return;
  _winAttach(container);
  // 滑动窗口感知：已在窗口内不重复加；正在看历史时 AI 新消息不插队
  // （下滑加载时会带出来），自己发的消息则把窗口拉回尾部。
  var total = Array.isArray(messages) ? messages.length : 0;
  var idx = Array.isArray(messages) ? messages.indexOf(msg) : -1;
  if (container.querySelector('.msg-row[data-msg-id="' + msg.id + '"]')) return;
  if (_winEnd != null && idx >= 0 && idx < _winEnd) {
    if(msg.role==='user'){renderMessages(true,{latest:true});return}
    if(idx>=_winStart)renderMessages(false);
    return;
  }
  if (_winEnd != null && total > 0 && _winEnd < total - 1) {
    if (msg.role === 'user') { presetMsgWindow(); renderMessages(true); }
    else {
      var laterBtn = container.querySelector('.msg-load-later');
      if (laterBtn) laterBtn.textContent = PI18n.t("1da09704bd09dc") + (total - _winEnd) + PI18n.t("e1cf7120560958");
      else renderMessages(false, { anchor: true });
    }
    return;
  }
  var anchor = pchatCapture(true,msg.role==='user');
  var d = new Date(msg.time);
  var timeStr = d.toLocaleTimeString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN', { hour: '2-digit', minute: '2-digit' });

  // Check if we need a date separator
  var dateStr = d.toLocaleDateString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN');
  var dateLabels = container.querySelectorAll('.date-label span');
  var lastDateLabel = dateLabels[dateLabels.length - 1];
  var needDate = true;
  if (lastDateLabel) {
    var isToday = new Date().toLocaleDateString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN') === dateStr;
    needDate = lastDateLabel.textContent !== (isToday ? '今天' : dateStr);
  }
  if (needDate) {
    var label = document.createElement('div');
    label.className = 'date-label';
    var isToday = new Date().toLocaleDateString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN') === dateStr;
    label.innerHTML = '<span>' + (isToday ? PI18n.t("d5f5a7a010731f") : dateStr) + '</span>';
    pchatInsertTail(label);
  }

  var row = document.createElement('div');
  row.className = 'msg-row ' + (msg.role === 'user' ? 'out' : 'in');
  row.dataset.msgId = msg.id;

  if (msg.type === 'voice' || msg.type === 'red_packet' || msg.type === 'gift_sent' || msg.type === 'gift_received') {
    // 特殊气泡走与整页渲染相同的渲染器，避免 append 后变成纯文本/丢领取按钮
    renderMessages(true);
    pchatRestore(anchor);
    return;
  }
  var bubble = document.createElement('div');
  bubble.className = 'bubble';
  if (msg.isSticker) {
    bubble.classList.add('emoji-only');
    bubble.textContent = msg.stickerEmoji || msg.text;
  } else {
    bubble.textContent = msg.text;
  }
  row.appendChild(bubble);
  if (msg.role !== 'user' && msg.inner && typeof pchatExtrasCfg === 'function' && pchatExtrasCfg().innerOn) {
    var _th2 = document.createElement('div'); _th2.className = 'pinner-thought'; _th2.textContent = '💭 ' + msg.inner; row.appendChild(_th2);
  }

  // Delete overlay
  row.appendChild(_msgOverlay(msg));

  pchatAppendReplyStatus(row,msg);
  // Time tag
  var timeTag = document.createElement('div');
  timeTag.className = 'time-tag';
  timeTag.textContent = timeStr;
  row.appendChild(timeTag);

  // Reactions
  var reactions = (msgReactions && Array.isArray(msgReactions[msg.id])) ? msgReactions[msg.id] : null;
  if (reactions && reactions.length > 0) {
    var reactRow = document.createElement('div');
    reactRow.className = 'reaction-row';
    reactRow.textContent = reactions.join(' ');
    row.appendChild(reactRow);
  }

  if(typeof pmcpRenderHistory==='function')pmcpRenderHistory(row,msg);
  pchatInsertTail(row);
  if (_winEnd != null) {
    _winEnd = Math.max(_winEnd, total);
    _winFollow = anchor ? anchor.follow : _winFollow;
    // DOM 上限：超了从头部裁掉最旧的行（窗口同步前移），防长聊越聊越卡
    var rows = container.querySelectorAll('.msg-row');
    var excess = rows.length - MSG_MAX_DOM;
    for (var i = 0; i < excess; i++) { rows[i].remove(); if (_winStart != null) _winStart++; }
    if (excess > 0) {
      var kids = container.children;
      for (var k = kids.length - 1; k >= 0; k--) {
        if (kids[k].classList && kids[k].classList.contains('date-label') &&
            kids[k + 1] && kids[k + 1].classList && kids[k + 1].classList.contains('date-label')) kids[k].remove();
      }
      var earlierBtn = container.querySelector('.msg-load-earlier');
      if (!earlierBtn && _winStart > 0) container.insertBefore(_winBtn('earlier', total), container.firstChild);
      else if (earlierBtn) earlierBtn.textContent = PI18n.t("f98d7b9fef083d") + total + PI18n.t("670df4da9116b9") + (_winStart + 1) + '–' + _winEnd + PI18n.t("624bee9cbd8427");
    }
  }
  pchatRestore(anchor);
}

function showDeleteOverlay(id) {
  document.querySelectorAll('.delete-overlay.show').forEach(el => el.classList.remove('show'));
  const row = document.querySelector(`.msg-row[data-msg-id="${id}"]`);
  if (row) { var _ov = row.querySelector('.delete-overlay'); if (_ov) _ov.classList.add('show'); }
  setTimeout(() => {
    const r = document.querySelector(`.msg-row[data-msg-id="${id}"]`);
    if (r) { var _ov2 = r.querySelector('.delete-overlay'); if (_ov2) _ov2.classList.remove('show'); }
  }, 3000);
}

function deleteMsg(id) {
  var idx = messages.findIndex(m => m.id === id);
  if (idx < 0) return;
  var removed = messages[idx];
  var removedReactions = msgReactions[id];
  messages.splice(idx, 1);
  delete msgReactions[id];
  saveData();
  renderMessages(false);
  if (typeof pUndoToast === 'function') pUndoToast(PI18n.t("1837a87ebc638e"), function () {
    messages.splice(Math.min(idx, messages.length), 0, removed);
    if (removedReactions) msgReactions[id] = removedReactions;
    saveData(); renderMessages(false); showToast(PI18n.t("e43d9ea9b4e967"));
  }); else showToast(PI18n.t("077a6d37719a0e"));
}
function toggleStar(msgId) {
  var idx = starredMessages.findIndex(function(s) { return s.msgId === msgId; });
  if (idx >= 0) { starredMessages.splice(idx, 1); showToast(PI18n.t("7fa7b63b0ee17d")); }
  else {
    var _sm = messages.find(function (m) { return m.id === msgId; });
    starredMessages.push({ msgId: msgId, text: _sm ? (_sm.text || (_sm.type === 'red_packet' ? '[红包]' : (_sm.type === 'voice' ? '[语音]' : ''))) : '', role: _sm ? _sm.role : 'ai', time: _sm ? _sm.time : Date.now() });
    showToast(PI18n.t("7ea04d4a53e2dc"));
  }
  saveData();
}
function showStarredMessages() {
  if (!starredMessages.length) { showToast(PI18n.t("d2c450f41f3eca")); return; }
  var overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;z-index:99999;inset:0;background:rgba(0,0,0,.85);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px;';
  overlay.onclick = function(e) { if (e.target === overlay) overlay.remove(); };
  var box = document.createElement('div');
  box.style.cssText = 'background:#fff;border-radius:16px;padding:16px;max-width:95vw;max-height:80vh;overflow-y:auto;width:360px;';
  var title = document.createElement('b');
  title.style.fontSize = '16px';
  title.textContent = PI18n.t("94c988deb62bbe") + starredMessages.length + PI18n.t("34265e57698b1a");
  box.appendChild(title);
  var listEl = document.createElement('div');
  listEl.style.cssText = 'margin-top:10px;display:flex;flex-direction:column;gap:8px;';
  starredMessages.slice(-100).forEach(function (s) {
    var msg = messages.find(function(m) { return m.id === s.msgId; }) ||
      (s.text ? { id: s.msgId, text: s.text, role: s.role || 'ai' } : null); // 快照兜底：原消息删了收藏还在
    if (!msg) return;
    var item = document.createElement('div');
    item.style.cssText = 'display:flex;align-items:flex-start;gap:8px;padding:8px;background:#f9f9f9;border-radius:10px;';
    var body = document.createElement('div');
    body.style.cssText = 'flex:1;font-size:13px;word-break:break-word;';
    var nameEl = document.createElement('span');
    nameEl.style.cssText = 'color:#576b95;font-weight:600;';
    nameEl.textContent = msg.role === 'user' ? (userProfile.name || PI18n.t("b70bb4acc0484c")) : getAgentName();
    body.appendChild(nameEl);
    body.appendChild(document.createElement('br'));
    body.appendChild(document.createTextNode((msg.text || '').substring(0, 80)));
    var unstar = document.createElement('button');
    unstar.style.cssText = 'border:none;background:none;cursor:pointer;font-size:16px;flex-shrink:0;';
    unstar.textContent = '⭐';
    unstar.onclick = function () {
      toggleStar(msg.id);
      overlay.remove();
      showStarredMessages();
    };
    item.appendChild(body);
    item.appendChild(unstar);
    listEl.appendChild(item);
  });
  box.appendChild(listEl);
  var closeBtn = document.createElement('button');
  closeBtn.style.cssText = 'margin-top:12px;width:100%;padding:10px;border-radius:10px;border:none;background:#07c160;color:#fff;font-size:14px;cursor:pointer;';
  closeBtn.textContent = PI18n.t("3fd47edce45b36");
  closeBtn.onclick = function () { overlay.remove(); };
  box.appendChild(closeBtn);
  overlay.appendChild(box);
  document.body.appendChild(overlay);
}
function startQuote(msgId) {
  var msg = messages.find(function(m) { return m.id === msgId; });
  if (!msg) return;
  var _qText = (msg.text || (msg.type === 'voice' ? '[语音]' : (msg.type === 'red_packet' ? '[红包]' : (msg.isSticker ? (msg.stickerEmoji || '[贴纸]') : '')))).substring(0, 60);
  _pendingQuote = {msgId: msgId, text: _qText, author: msg.role==='user'?(userProfile.name||'我'):getAgentName()};
  showToast(PI18n.t("bf155b9275853e"));
  renderQuoteBar();
}
function cancelQuote() { _pendingQuote = null; renderQuoteBar(); }
function renderQuoteBar() {
  var bar = document.getElementById('quoteBar');
  if (!bar) return;
  if (_pendingQuote) {
    bar.innerHTML = '';
    var qSpan = document.createElement('span');
    qSpan.style.color = '#999';
    qSpan.textContent = '↩ ' + _pendingQuote.author + '：' + _pendingQuote.text;
    var qX = document.createElement('span');
    qX.style.cssText = 'cursor:pointer;margin-left:8px;opacity:.5;';
    qX.textContent = '✕';
    qX.onclick = cancelQuote;
    bar.appendChild(qSpan);
    bar.appendChild(qX);
    bar.style.display = 'flex';
  } else {
    bar.style.display = 'none';
  }
}

function clearAll() {
  var agentName = getAgentName();
  var roomName = getRoomName();
  if (!confirm(PI18n.t("376a9eb820d74e") + agentName + ' · ' + roomName + PI18n.t("7acdcb5dfdd08e"))) return;
  if(typeof pflushPendingParts==='function')pflushPendingParts();
  if(typeof _interruptSending==='function')_interruptSending();
  messages = [];
  moodValue = 55;
  affectionLevel = 1;
  isSending = false;
  msgReactions = {};
  memoryStore = [];
  todos = [];
  playlist = [];
  transactions = [];
  giftInventory = [];
  giftHistory = [];
  starredMessages = [];
  topicTags = [];
  _pendingGifts = [];
  _aiGiftLog = null;
  _claimedGifts = {};
  msgCountMorning = 0;
  msgCountNight = 0;
  diaryCounter = 0;
  promptCacheVersion = 0;
  cachedSystemPrompt = '';
  saveData();
  renderMessages();
  toggleSettings();
  showToast('「' + agentName + PI18n.t("58e5331eec3825"));
}

// Click message to hide delete overlay
document.addEventListener('click', (e) => {
  if (!e.target.closest('.delete-overlay') && !e.target.closest('.rp-bubble')) {
    document.querySelectorAll('.delete-overlay.show').forEach(el => el.classList.remove('show'));
  }
});



