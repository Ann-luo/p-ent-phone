// 论坛 — AI驱动的本地社区（板块/帖子流/楼层回复/热度）
// 安全：标题/正文/名称/头像/id 一律转义或白名单校验；不把不可信 id 拼进
// inline onclick（走 data-* + 绑定）。隔离：每帖/回复带 agentId+roomId，
// AI 上下文只读「回复者本人 + 其话题」，不串其他智能体/话题的生活数据。
// 写操作串行化（pfMutate）防浏览量/点赞/回复互相覆盖；主动发帖带
// lastAttempt 持久化 + 失败退避 + in-flight，心跳每30秒也不会烧 API。
var BOARDS = [
  { id: 'chat', icon: '💬', name: '闲聊', desc: '灌水聊天，随便聊' },
  { id: 'ai', icon: '🤖', name: 'AI吐槽', desc: '吐槽AI、分享prompt' },
  { id: 'tech', icon: '📱', name: '数码', desc: '手机电脑，电子讨论' },
  { id: 'game', icon: '🎮', name: '游戏', desc: '游戏攻略、心得' },
  { id: 'food', icon: '🍰', name: '美食', desc: '吃吃喝喝，美食分享' },
  { id: 'diary', icon: '📝', name: '日记', desc: '心情记录，个人树洞' }
];
var _pforumBoard = null, _pforumPost = null, _pforumView = 'boards';
var _pfReplyTo = null, _pfReplyToName = null, _pfReplyToFloor = null, _pfReplyToId = null;
var _pfSort = 'hot'; // hot 热度 / new 最新（置顶恒在最前）
var _pfDrafts = {};  // postId -> {text, replyTo, replyToName, replyToFloor}
var _pfNewDraft = { title: '', content: '', board: null };
var _pfImg = null;
var _pfWriteChain = Promise.resolve();
var _pfProactiveInFlight = false;
var _pfAIInFlight = {};   // postId -> true（整帖 AI 回复）
var _pfSingleInFlight = {}; // postId|aid -> true
var _pfSubmitInFlight = false;

function pfEsc(t) {
  return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function pfText(t) { return pfEsc(t).replace(/\n/g, '<br>'); }
function pfUid(prefix) {
  return prefix + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1e6).toString(36);
}
function pfSafeImg(v) {
  return (typeof v === 'string' && /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/.test(v)) ? v : '';
}
function pfHot(p) {
  var ageH = Math.max(0, (Date.now() - (p.time || 0)) / 3600000);
  var last = pfLastActivity(p);
  var freshH = Math.max(0, (Date.now() - last) / 3600000);
  return (((p.replies ? p.replies.length : 0) * 3 + (p.likes || 0) * 2 + (p.views || 0) * 0.2 + 1)
    / Math.pow(ageH + 2, 0.6)) + (freshH < 2 ? 1.5 : freshH < 12 ? 0.5 : 0);
}
function pfLastActivity(p) {
  var t = p.time || 0;
  (p.replies || []).forEach(function (r) { if (r.time > t) t = r.time; });
  return t;
}
function pfIsEssence(p) { return !!(p.essence || (p.likes || 0) >= 3 || (p.replies || []).length >= 5); }
function pfBadges(p) {
  var h = '';
  if (p.pinned) h += '<span class="pf-badge pin">📌 置顶</span>';
  if (pfIsEssence(p)) h += '<span class="pf-badge essence">💎 精华</span>';
  var hot = pfHot(p);
  if (hot >= 6) h += '<span class="pf-badge hot">🔥🔥 爆</span>';
  else if (hot >= 3) h += '<span class="pf-badge hot">🔥 热帖</span>';
  else if (Date.now() - (p.time || 0) < 3600000) h += '<span class="pf-badge new">🫧 新帖</span>';
  return h;
}
function pfRelTime(t) {
  var d = Date.now() - t;
  if (d < 60000) return '刚刚';
  if (d < 3600000) return Math.floor(d / 60000) + '分钟前';
  if (d < 86400000) return Math.floor(d / 3600000) + '小时前';
  return new Date(t).toLocaleDateString('zh-CN');
}

// ---- 数据层：规范化 + 串行写 ----
function pfNormalizeReply(r, postId, j) {
  if (!r || typeof r !== 'object') return null;
  return {
    id: (typeof r.id === 'string' && r.id) ? r.id : 'fr_legacy_' + postId + '_' + j + '_' + (r.time || 0),
    content: String(r.content == null ? '' : r.content),
    authorId: String(r.authorId || 'user'),
    agentId: String(r.agentId || (r.authorId && r.authorId !== 'user' ? r.authorId : '')),
    authorName: String(r.authorName || '用户'),
    authorAvatar: r.authorAvatar || '',
    roomId: String(r.roomId || ''), roomName: String(r.roomName || ''),
    replyTo: r.replyTo || null, replyToId: r.replyToId || null, replyToName: String(r.replyToName || ''),
    replyToFloor: (typeof r.replyToFloor === 'number') ? r.replyToFloor : null,
    likes: Math.max(0, Number(r.likes) || 0), liked: r.liked === true,
    time: Number(r.time) || 0
  };
}
function pfNormalizePost(p, i) {
  if (!p || typeof p !== 'object') return null;
  var id = (typeof p.id === 'string' && p.id) ? p.id : 'fp_legacy_' + i + '_' + (p.time || 0);
  var seen = {}, replies = [];
  (Array.isArray(p.replies) ? p.replies : []).forEach(function (r, j) {
    var nr = pfNormalizeReply(r, id, j);
    if (nr && !seen[nr.id]) { seen[nr.id] = 1; replies.push(nr); }
  });
  return {
    id: id, title: String(p.title || '无标题'), content: String(p.content == null ? '' : p.content),
    image: pfSafeImg(p.image),
    // 未知/旧板块名归到闲聊，否则帖子在任何板块都看不见（等于丢帖）
    board: BOARDS.some(function (b) { return b.id === p.board; }) ? p.board : 'chat',
    authorId: String(p.authorId || 'user'),
    agentId: String(p.agentId || (p.authorId && p.authorId !== 'user' ? p.authorId : '')),
    authorName: String(p.authorName || '用户'), authorAvatar: p.authorAvatar || '',
    roomId: String(p.roomId || ''), roomName: String(p.roomName || ''),
    time: Number(p.time) || 0, replies: replies,
    views: Math.max(0, Number(p.views) || 0), likes: Math.max(0, Number(p.likes) || 0),
    liked: p.liked === true, pinned: p.pinned === true, essence: p.essence === true
  };
}
async function pforumGetPosts() {
  try {
    var v = await idbGet('pent_forum_posts');
    if (!Array.isArray(v)) return [];
    var seen = {}, out = [];
    v.forEach(function (p, i) {
      var np = pfNormalizePost(p, i);
      if (np && !seen[np.id]) { seen[np.id] = 1; out.push(np); }
    });
    return out;
  } catch (e) { return []; }
}
// 保存失败必须抛给调用方：吞掉会让界面以为发帖/点赞成功，刷新后却消失
async function pforumSavePosts(posts) { await idbPut('pent_forum_posts', posts); }
// 所有改帖操作走这里：排队执行「读最新 -> 改 -> 存」，杜绝并发覆盖
function pfMutate(fn) {
  var run = _pfWriteChain.then(async function () {
    var posts = await pforumGetPosts();
    var result = await fn(posts);
    await pforumSavePosts(posts);
    _pforumCache = posts;
    return result;
  });
  _pfWriteChain = run.then(function () {}, function () {});
  return run;
}
function pfDefaultCfg() {
  return { proactiveEnabled: {}, intervalMin: 60, quietStart: 0, quietEnd: 6,
    lastAttempt: {}, failCount: {}, backoffUntil: {} };
}
async function pforumGetCfg() {
  var d = pfDefaultCfg();
  try {
    var c = await idbGet('pent_forum_cfg');
    if (!c || typeof c !== 'object') return d;
    d.proactiveEnabled = (c.proactiveEnabled && typeof c.proactiveEnabled === 'object') ? c.proactiveEnabled : {};
    d.intervalMin = [15, 30, 60, 120].indexOf(Number(c.intervalMin)) >= 0 ? Number(c.intervalMin) : 60;
    d.quietStart = Math.min(23, Math.max(0, parseInt(c.quietStart, 10) || 0));
    d.quietEnd = Math.min(23, Math.max(0, parseInt(c.quietEnd, 10) || 0));
    ['lastAttempt', 'failCount', 'backoffUntil'].forEach(function (k) {
      d[k] = (c[k] && typeof c[k] === 'object') ? c[k] : {};
    });
    return d;
  } catch (e) { return d; }
}
async function pforumSaveCfg(cfg) { try { await idbPut('pent_forum_cfg', cfg); } catch (e) {} }
// 主动发帖调 API 期间用户可能改开关/间隔：落盘前重读最新 cfg，只合并自己
// 的 lastAttempt/failCount/backoffUntil 字段，不用旧快照覆盖用户刚改的设置。
async function pfSaveAttemptFields(aid, fields) {
  var fresh = await pforumGetCfg();
  Object.keys(fields).forEach(function (k) { fresh[k][aid] = fields[k]; });
  await pforumSaveCfg(fresh);
  return fresh;
}

// Forum posts cache for sync prompt injection (main chat).
var _pforumCache = (typeof _pforumCache !== 'undefined' && _pforumCache) || [];
var _pforumCacheGen = (typeof _pforumCacheGen !== 'undefined' && _pforumCacheGen) || 0;
async function pforumRefreshCache() {
  var gen = ++_pforumCacheGen;
  try {
    var posts = await pforumGetPosts();
    if (gen === _pforumCacheGen) _pforumCache = posts;
  } catch (e) {}
  return _pforumCache;
}
pforumRefreshCache();

// ---- 隔离：agentId + roomId ----
function pfAgentRoomId(aid) {
  // 回复者自己的话题：当前智能体用当前话题，其余用其房间列表第一个，绝不借用别人的 roomId
  try {
    if (typeof activeAgentId !== 'undefined' && aid === activeAgentId
      && typeof activeRoomId !== 'undefined' && activeRoomId) return activeRoomId;
    var rms = (typeof rooms !== 'undefined' && rooms && rooms[aid]) || [];
    if (rms.length && rms[0].id) return rms[0].id;
  } catch (e) {}
  return 'default';
}
function pforumRoomName(aid, rid) {
  try {
    var rms = (typeof rooms !== 'undefined' && rooms && rooms[aid]) || [];
    var hit = rms.find(function (r) { return r.id === rid; });
    if (hit) return hit.name;
    if (!rid && rms.length) return rms[0].name;
  } catch (e) {}
  return '日常';
}
// Life context for ONE agent in ONE topic (agentId+roomId 严格配对).
async function pforumLifeContext(aid, rid, query) {
  rid = rid || pfAgentRoomId(aid);
  var ctx = '';
  try {
    var rd = await idbGet('room_' + aid + '_' + rid);
    if (rd) {
      if (rd.messages && rd.messages.length) ctx += '\n【最近聊天】' + rd.messages.slice(-5).map(function (m) { return (m.role === 'user' ? '用户' : 'AI') + '：' + String(m.text || '').substring(0, 60); }).join('\n');
      if (rd.memoryStore && rd.memoryStore.length) ctx += '\n【记忆】' + rd.memoryStore.map(function (m) { return m.key + '：' + m.value; }).join('；');
      if (rd.diaryEntries && rd.diaryEntries.length) ctx += '\n【日记】' + rd.diaryEntries.slice(-3).map(function (d) { return String(d.content || '').substring(0, 80); }).join('\n');
    }
    if (typeof pmemPromptBlock === 'function') ctx += pmemPromptBlock(pmemConv(aid, rid), query || '');
    var md = await idbGet('agent_' + aid + '_moments');
    if (md && Array.isArray(md) && md.length) ctx += '\n【朋友圈】' + md.slice(-3).map(function (m) { return String(m.content || '').substring(0, 80); }).join('\n');
    if (typeof psmsGetMsgs === 'function') {
      var sms = await psmsGetMsgs(aid, rid);
      if (sms && sms.length) ctx += '\n【短信】' + sms.slice(-5).map(function (m) { return (m.role === 'ai' ? 'AI' : '用户') + '：' + String(m.text || '').substring(0, 60); }).join('\n');
    }
  } catch (e) {}
  return ctx;
}

function pforumAvatarHTML(a, fb, sz) {
  var img = pfSafeImg(a);
  if (img) return '<img loading="lazy" decoding="async" alt="" src="' + pfEsc(img)
    + '" style="width:' + sz + 'px;height:' + sz + 'px;border-radius:50%;object-fit:cover;vertical-align:middle;flex-shrink:0">';
  var txt = String(a || fb || '🤖').slice(0, 4);
  return '<span style="font-size:' + sz + 'px;flex-shrink:0">' + pfEsc(txt) + '</span>';
}
function pfAvatarOf(authorId, stored) {
  try { if (typeof pagentAvatar === 'function') return pagentAvatar(authorId); } catch (e) {}
  return stored || '🤖';
}
function pfResetReply() { _pfReplyTo = null; _pfReplyToName = null; _pfReplyToFloor = null; _pfReplyToId = null; }
function pfSaveDraft() {
  if (!_pforumPost) return;
  var inp = document.getElementById('pforumReplyInp');
  var text = inp ? inp.value : ((_pfDrafts[_pforumPost] || {}).text || '');
  if (text || _pfReplyTo) {
    _pfDrafts[_pforumPost] = { text: text, replyTo: _pfReplyTo, replyToId: _pfReplyToId,
      replyToName: _pfReplyToName, replyToFloor: _pfReplyToFloor };
  } else delete _pfDrafts[_pforumPost];
}
function pfRestoreDraft(pid) {
  var d = _pfDrafts[pid];
  if (d) { _pfReplyTo = d.replyTo; _pfReplyToId = d.replyToId || null; _pfReplyToName = d.replyToName; _pfReplyToFloor = d.replyToFloor; }
  else pfResetReply();
  return d ? d.text : '';
}

function prForumLegacy() {
  pfSaveDraft(); pfResetReply();
  var el = (document.getElementById('pvueForumHost') || document.getElementById('paForumB'));
  if (el) el.style.overflowY = 'auto'; // 列表可滚动（旧版 hidden 后从不恢复）
  _pforumView = 'boards'; _pforumBoard = null; _pforumPost = null;
  pforumRender();
}
function pforumOpenBoard(bid) {
  pfSaveDraft(); pfResetReply();
  _pforumBoard = bid; _pforumView = 'posts'; _pforumPost = null;
  var el = (document.getElementById('pvueForumHost') || document.getElementById('paForumB'));
  if (el) el.style.overflowY = 'auto';
  pforumRender();
}
// opts.keepDraft: AI 回复等内部刷新时保留草稿/回复对象；用户切帖则重置到该帖草稿
function pforumOpenPost(pid, opts) {
  opts = opts || {};
  if (_pforumPost && _pforumPost !== pid) pfSaveDraft();
  if (!opts.keepDraft) pfRestoreDraft(pid);
  var isNav = _pforumPost !== pid;
  _pforumPost = pid; _pforumView = 'post';
  if (isNav && !opts.noView) {
    pfMutate(function (posts) {
      var p = posts.find(function (x) { return x.id === pid; });
      if (p) p.views = (p.views || 0) + 1;
    }).catch(function () {});
  }
  pforumRender();
}
function pfSetSort(v) { _pfSort = v === 'new' ? 'new' : 'hot'; pforumRender(); }

function pforumRender() {
  var el = (document.getElementById('pvueForumHost') || document.getElementById('paForumB'));
  if (!el) return;
  if (_pforumView === 'boards') {
    el.style.overflowY = 'auto';
    var h = '<div style="display:flex;align-items:center;padding:8px 12px;gap:6px;border-bottom:1px solid rgba(255,255,255,.08)"><span style="color:#fff;font-size:16px;font-weight:600;flex:1">💬 论坛</span><span data-pf-settings style="font-size:18px;cursor:pointer;opacity:.6">⚙</span></div>';
    PUI.setHTML(el, h + '<div id="pfBoards"><div class="psms-typing">加载板块…</div></div><div style="height:60px"></div>', 'forum-boards');
    var gear = el.querySelector('[data-pf-settings]');
    if (gear) gear.onclick = pforumSettings;
    pforumGetPosts().then(function (posts) {
      if (_pforumView !== 'boards') return;
      var bh = '';
      BOARDS.forEach(function (b) {
        var bp = posts.filter(function (x) { return x.board === b.id; });
        var hot = bp.slice().sort(function (x, y) { return pfHot(y) - pfHot(x); })[0];
        var replyTotal = bp.reduce(function (s, x) { return s + (x.replies || []).length; }, 0);
        var last = bp.reduce(function (s, x) { return Math.max(s, pfLastActivity(x)); }, 0);
        bh += PUI.listItem({
          icon: '<span style="font-size:24px">' + b.icon + '</span>',
          title: b.name + ' · ' + bp.length + '帖 · ' + replyTotal + '回复',
          sub: b.desc + (hot ? ' · 热帖《' + hot.title + '》' : '')
            + (last ? ' · ' + pfRelTime(last) + '活跃' : ''),
          onclick: "pforumOpenBoard('" + b.id + "')"
        });
      });
      var be = document.getElementById('pfBoards');
      if (be) be.innerHTML = bh;
    });
  } else if (_pforumView === 'posts') {
    el.style.overflowY = 'auto';
    var bd = BOARDS.find(function (x) { return x.id === _pforumBoard; }) || { icon: '💬', name: '论坛' };
    var boardAtRender = _pforumBoard;
    pforumGetPosts().then(function (posts) {
      if (_pforumView !== 'posts' || _pforumBoard !== boardAtRender) return;
      var boardPosts = posts.filter(function (p) { return p.board === boardAtRender; })
        .sort(function (a, b) {
          if (!!b.pinned !== !!a.pinned) return b.pinned ? 1 : -1;
          return _pfSort === 'hot' ? pfHot(b) - pfHot(a)
            : pfLastActivity(b) - pfLastActivity(a);
        });
      var h = '<div style="display:flex;align-items:center;padding:8px 12px;gap:6px;border-bottom:1px solid rgba(255,255,255,.08)"><span data-pf-back style="cursor:pointer;font-size:22px">‹</span><span style="font-size:24px">' + bd.icon + '</span><span style="font-size:16px;color:#fff;font-weight:600;flex:1">' + pfEsc(bd.name) + '</span><span data-pf-new style="font-size:22px;cursor:pointer">➕</span></div>'
        + '<div class="pf-tabs"><span class="pf-tab' + (_pfSort === 'hot' ? ' on' : '') + '" data-pf-sort="hot">🔥 热度</span><span class="pf-tab' + (_pfSort === 'new' ? ' on' : '') + '" data-pf-sort="new">🕐 最新活跃</span></div>';
      if (!boardPosts.length) h += PUI.empty('💬', '还没有帖子', '点➕发第一个帖');
      var total = boardPosts.length;
      boardPosts.slice(0, 60).forEach(function (p) {
        var lastR = (p.replies || [])[p.replies.length - 1];
        h += '<div class="list-item" data-pf-post="' + pfEsc(p.id) + '">'
          + pforumAvatarHTML(pfAvatarOf(p.authorId, p.authorAvatar), '🤖', 24)
          + '<div style="flex:1;min-width:0">'
          + '<div style="font-size:15px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'
          + pfBadges(p) + pfEsc(p.title) + (p.image ? ' 📷' : '') + '</div>'
          + '<div style="font-size:12px;color:#888;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'
          + pfEsc(p.content.slice(0, 60)) + '</div>'
          + '<div style="font-size:12px;color:#888">' + pfEsc(p.authorName)
          + (p.roomName ? ' [' + pfEsc(p.roomName) + ']' : '')
          + ' · ' + pfRelTime(pfLastActivity(p))
          + (lastR ? ' · ' + pfEsc(lastR.authorName) + '刚回复' : '')
          + ' · 💬' + (p.replies || []).length + ' · 👀' + (p.views || 0)
          + ' <span class="pf-like' + (p.liked ? ' on' : '') + '" data-pf-like="' + pfEsc(p.id) + '">'
          + (p.liked ? '❤️' : '🤍') + ' ' + (p.likes || 0) + '</span></div></div></div>';
      });
      if (total > 60) h += '<div style="color:#888;text-align:center;padding:12px;font-size:12px">仅显示前 60 帖（共 ' + total + ' 帖）</div>';
      PUI.setHTML(el, h + '<div style="height:60px"></div>', 'forum-posts:' + boardAtRender + ':' + _pfSort);
      el.querySelector('[data-pf-back]').onclick = prForumLegacy;
      el.querySelector('[data-pf-new]').onclick = pforumNewPost;
      el.querySelectorAll('[data-pf-sort]').forEach(function (s) {
        s.onclick = function () { pfSetSort(s.getAttribute('data-pf-sort')); };
      });
      el.querySelectorAll('[data-pf-post]').forEach(function (row) {
        row.onclick = function () { pforumOpenPost(row.getAttribute('data-pf-post')); };
      });
      el.querySelectorAll('[data-pf-like]').forEach(function (s) {
        s.onclick = function (ev) { pfLike(s.getAttribute('data-pf-like'), ev); };
      });
    });
  } else if (_pforumView === 'post') {
    var pidAtRender = _pforumPost;
    pforumGetPosts().then(function (posts) {
      if (_pforumView !== 'post' || _pforumPost !== pidAtRender) return;
      var p = posts.find(function (x) { return x.id === pidAtRender; });
      if (!p) { prForumLegacy(); return; }
      var draftText = pfRestoreDraft(p.id);
      el.style.overflowY = 'hidden'; // 帖内自带滚动区，输入栏固定
      PUI.setHTML(el, '', 'forum-post:' + p.id);
      var ctn = document.createElement('div');
      ctn.style.cssText = 'display:flex;flex-direction:column;height:100%';
      var hd = document.createElement('div');
      hd.style.cssText = 'display:flex;align-items:center;padding:8px 12px;gap:6px;border-bottom:1px solid rgba(255,255,255,.08);flex-shrink:0';
      var back = document.createElement('span');
      back.textContent = '‹'; back.style.cssText = 'cursor:pointer;font-size:22px';
      back.onclick = function () { pfSaveDraft(); pfResetReply(); pforumOpenBoard(p.board); };
      var av = document.createElement('span');
      av.innerHTML = pforumAvatarHTML(pfAvatarOf(p.authorId, p.authorAvatar), '🤖', 24);
      var nm = document.createElement('div');
      nm.style.cssText = 'flex:1;min-width:0';
      nm.innerHTML = '<div style="font-size:15px;color:#fff">' + pfEsc(p.authorName)
        + (p.roomName ? ' <span style="font-size:11px;color:#888">[' + pfEsc(p.roomName) + ']</span>' : '')
        + ' <span class="pf-floor">楼主</span></div>'
        + '<div style="font-size:11px;color:#888">' + pfEsc(new Date(p.time).toLocaleString('zh-CN'))
        + ' · 👀' + (p.views || 0) + ' · 💬' + (p.replies || []).length + '</div>';
      var pinBtn = document.createElement('span');
      pinBtn.textContent = p.pinned ? '📌' : '📍';
      pinBtn.title = p.pinned ? '取消置顶' : '置顶';
      pinBtn.style.cssText = 'cursor:pointer;font-size:16px;opacity:' + (p.pinned ? '1' : '.45');
      pinBtn.onclick = function () { pfTogglePin(p.id); };
      var likeBtn = document.createElement('span');
      likeBtn.className = 'pf-like' + (p.liked ? ' on' : '');
      likeBtn.textContent = (p.liked ? '❤️ ' : '🤍 ') + (p.likes || 0);
      likeBtn.onclick = function (ev) { pfLike(p.id, ev); };
      var delPost = document.createElement('span');
      delPost.textContent = '🗑️';
      delPost.style.cssText = 'cursor:pointer;font-size:16px;opacity:.5';
      delPost.onclick = function () { pforumDelPost(p.id); }; // 只在 DelPost 里 confirm 一次
      hd.appendChild(back); hd.appendChild(av); hd.appendChild(nm);
      hd.appendChild(pinBtn); hd.appendChild(likeBtn); hd.appendChild(delPost);
      ctn.appendChild(hd);

      var body = document.createElement('div');
      body.style.cssText = 'flex:1;overflow-y:auto;padding:12px;min-height:0';
      body.innerHTML = '<div style="font-size:18px;font-weight:600;color:#fff;margin-bottom:6px">'
        + pfBadges(p) + pfEsc(p.title) + '</div>'
        + '<div style="color:#ccc;font-size:15px;line-height:1.6;margin-bottom:12px">' + pfText(p.content) + '</div>';
      if (p.image) {
        var img = document.createElement('img');
        img.src = p.image; img.alt = '';
        img.style.cssText = 'max-width:100%;border-radius:8px;margin-bottom:12px';
        body.appendChild(img);
      }
      if (_pfAIInFlight[p.id]) {
        var typing = document.createElement('div');
        typing.className = 'psms-typing';
        typing.textContent = '🤖 智能体们正在赶来回复…';
        body.appendChild(typing);
      }
      if ((p.replies || []).length) {
        var rp = document.createElement('div');
        rp.style.cssText = 'border-top:1px solid rgba(255,255,255,.08);padding-top:12px;margin-top:8px';
        p.replies.forEach(function (r, j) {
          var row = document.createElement('div');
          row.className = 'pf-reply';
          var qFloor = r.replyToFloor;
          if (r.replyToId) {
            var qi = p.replies.findIndex(function (x) { return x.id === r.replyToId; });
            qFloor = qi >= 0 ? qi + 1 : null;   // 被引回复已删则只显示 @名字，不指错楼
          }
          var quote = r.replyTo
            ? ' <span class="pf-quote">回复 ' + (qFloor ? '#' + qFloor + '楼 ' : '')
              + '@' + pfEsc(r.replyToName || '') + '</span>' : '';
          row.innerHTML = pforumAvatarHTML(pfAvatarOf(r.authorId, r.authorAvatar), '🤖', 20)
            + '<div style="flex:1;min-width:0"><div style="font-size:13px;color:#aaa">'
            + '<span class="pf-floor">#' + (j + 1) + '楼</span> ' + pfEsc(r.authorName)
            + (r.roomName ? ' [' + pfEsc(r.roomName) + ']' : '') + quote
            + ' · ' + pfEsc(pfRelTime(r.time)) + '</div>'
            + '<div style="color:var(--ink);font-size:14px;line-height:1.5">' + pfText(r.content) + '</div>'
            + '<div class="pf-reply-acts"><span class="pf-like' + (r.liked ? ' on' : '') + '" data-act="like">'
            + (r.liked ? '❤️' : '🤍') + ' ' + (r.likes || 0) + '</span>'
            + '<span class="pf-act" data-act="reply">💬 回复</span></div></div>';
          row.querySelector('[data-act="like"]').onclick = function (ev) {
            ev.stopPropagation(); pfLikeReply(p.id, r.id);
          };
          row.querySelector('[data-act="reply"]').onclick = function (ev) {
            ev.stopPropagation(); pfPickReplyTarget(r, j + 1);
          };
          if (r.authorId && r.authorId !== 'user') {
            row.style.cursor = 'pointer';
            row.onclick = function () { pfPickReplyTarget(r, j + 1); };
          }
          var del = document.createElement('span');
          del.textContent = '✕';
          del.style.cssText = 'cursor:pointer;color:#ff3b30;font-size:14px;padding:4px';
          del.onclick = function (e) { e.stopPropagation(); pforumDelReply2(p.id, r.id); };
          row.appendChild(del);
          rp.appendChild(row);
        });
        body.appendChild(rp);
      }
      ctn.appendChild(body);

      var ft = document.createElement('div');
      ft.style.cssText = 'display:flex;gap:8px;padding:8px;padding-bottom:50px;flex-shrink:0;border-top:1px solid rgba(255,255,255,.08);align-items:center';
      var cancelBtn = document.createElement('span');
      cancelBtn.id = 'pforumCancelBtn'; cancelBtn.textContent = '✕';
      cancelBtn.style.cssText = 'cursor:pointer;color:#888;font-size:16px;padding:8px;display:' + (_pfReplyTo ? 'flex' : 'none');
      cancelBtn.onclick = function () {
        pfResetReply(); pfSaveDraft();
        var i2 = document.getElementById('pforumReplyInp');
        if (i2) { i2.placeholder = '写回复...'; i2.focus(); }
        cancelBtn.style.display = 'none';
      };
      var inp = document.createElement('input');
      inp.id = 'pforumReplyInp';
      inp.value = draftText;
      inp.placeholder = _pfReplyTo
        ? '回复 ' + (_pfReplyToFloor ? '#' + _pfReplyToFloor + '楼 ' : '') + '@' + _pfReplyToName
        : '写回复...';
      inp.style.cssText = 'flex:1;padding:8px;border-radius:8px;border:none;background:rgba(255,255,255,.08);color:#fff;font-size:14px;min-width:0';
      inp.oninput = pfSaveDraft;
      inp.onkeydown = function (e) { if (e.key === 'Enter') pforumReply(); };
      var btn = document.createElement('button');
      btn.textContent = '回复'; btn.className = 'pent-btn'; btn.onclick = pforumReply;
      ft.appendChild(cancelBtn); ft.appendChild(inp); ft.appendChild(btn);
      ctn.appendChild(ft);
      el.appendChild(ctn);
    });
  }
}
function pfPickReplyTarget(r, floor) {
  _pfReplyTo = r.authorId;
  _pfReplyToId = r.id || null;   // 楼层号会因删楼变化，引用按回复 id 在渲染时重算
  _pfReplyToName = r.authorName + (r.roomName ? ' [' + r.roomName + ']' : '');
  _pfReplyToFloor = floor;
  pfSaveDraft();
  var inp = document.getElementById('pforumReplyInp');
  if (inp) { inp.placeholder = '回复 #' + floor + '楼 @' + _pfReplyToName; inp.focus(); }
  var cb = document.getElementById('pforumCancelBtn');
  if (cb) cb.style.display = 'flex';
}

async function pfLike(pid, ev) {
  if (ev) ev.stopPropagation();
  try { await pfMutate(function (posts) {
    var p = posts.find(function (x) { return x.id === pid; });
    if (!p) return;
    p.liked = !p.liked;
    p.likes = Math.max(0, (p.likes || 0) + (p.liked ? 1 : -1));
  }); } catch (e) { pnotify({ title: '❌ 操作失败', text: '保存失败，请重试', icon: '⚠️', cat: 'sys' }); return; }
  if (_pforumView === 'post') pforumOpenPost(pid, { keepDraft: true, noView: true });
  else pforumRender();
}
async function pfLikeReply(pid, rid) {
  pfSaveDraft();
  try { await pfMutate(function (posts) {
    var p = posts.find(function (x) { return x.id === pid; });
    var r = p && (p.replies || []).find(function (x) { return x.id === rid; });
    if (!r) return;
    r.liked = !r.liked;
    r.likes = Math.max(0, (r.likes || 0) + (r.liked ? 1 : -1));
  }); } catch (e) { pnotify({ title: '❌ 操作失败', text: '保存失败，请重试', icon: '⚠️', cat: 'sys' }); return; }
  pforumOpenPost(pid, { keepDraft: true, noView: true });
}
async function pfTogglePin(pid) {
  pfSaveDraft();
  try {
    await pfMutate(function (posts) {
      var p = posts.find(function (x) { return x.id === pid; });
      if (p) p.pinned = !p.pinned;
    });
  } catch (e) { pnotify({ title: '❌ 操作失败', text: '保存失败，请重试', icon: '⚠️', cat: 'sys' }); return; }
  pforumOpenPost(pid, { keepDraft: true, noView: true });
}

function pforumNewPost() {
  var el = (document.getElementById('pvueForumHost') || document.getElementById('paForumB'));
  if (!el) return;
  el.style.overflowY = 'auto';
  if (_pfNewDraft.board !== _pforumBoard) { _pfNewDraft = { title: '', content: '', board: _pforumBoard }; _pfImg = null; }
  el.innerHTML = '<div style="padding:12px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">'
    + '<span data-pf-back style="cursor:pointer;font-size:22px">‹</span>'
    + '<span style="font-size:16px;color:#fff;font-weight:600">发帖</span></div>'
    + '<input id="pfTitle" maxlength="60" style="width:100%;padding:10px;border-radius:8px;border:none;background:rgba(255,255,255,.08);color:#fff;font-size:14px;margin-bottom:8px;box-sizing:border-box" placeholder="标题">'
    + '<textarea id="pfContent" maxlength="2000" style="width:100%;height:120px;padding:10px;border-radius:8px;border:none;background:rgba(255,255,255,.08);color:#fff;font-size:14px;resize:none;margin-bottom:8px;box-sizing:border-box" placeholder="想说点什么..."></textarea>'
    + '<div style="display:flex;gap:8px;margin-bottom:8px"><button class="pent-btn" data-pf-img style="flex:1">📷 添加图片</button>'
    + '<span id="pfImgStatus" style="font-size:11px;color:#888;line-height:36px"></span></div>'
    + '<button class="pent-btn" data-pf-submit style="width:100%;background:#07c160">发布</button></div>';
  var titleEl = document.getElementById('pfTitle');
  var contentEl = document.getElementById('pfContent');
  titleEl.value = _pfNewDraft.title; contentEl.value = _pfNewDraft.content;
  titleEl.oninput = function () { _pfNewDraft.title = titleEl.value; };
  contentEl.oninput = function () { _pfNewDraft.content = contentEl.value; };
  el.querySelector('[data-pf-back]').onclick = function () { _pfImg = null; _pfNewDraft = { title: '', content: '', board: null }; pforumOpenBoard(_pforumBoard); };
  el.querySelector('[data-pf-img]').onclick = pforumAddImg;
  el.querySelector('[data-pf-submit]').onclick = pforumSubmitPost;
}
function pforumAddImg() {
  var inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = function () {
    var f = inp.files[0];
    if (!f || f.size > 10 * 1024 * 1024) { pnotify({ title: '图片过大', text: '不能超过10MB', icon: '⚠️', cat: 'sys' }); return; }
    var r = new FileReader();
    r.onload = function (e) {
      var img = new Image();
      img.onload = function () {
        var c = document.createElement('canvas');
        var s = Math.min(1, 800 / img.width);
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        _pfImg = c.toDataURL('image/jpeg', 0.6);
        var st = document.getElementById('pfImgStatus');
        if (st) st.textContent = '✅ 已添加 (' + (_pfImg.length / 1024).toFixed(0) + 'KB)';
      };
      img.onerror = function () { pnotify({ title: '图片读取失败', icon: '⚠️', cat: 'sys' }); };
      img.src = e.target.result;
    };
    r.onerror = function () { pnotify({ title: '图片读取失败', icon: '⚠️', cat: 'sys' }); };
    r.readAsDataURL(f);
  };
  inp.click();
}

async function pforumSubmitPost() {
  if (_pfSubmitInFlight) return;
  var titleEl = document.getElementById('pfTitle');
  var contentEl = document.getElementById('pfContent');
  if (!titleEl || !contentEl) return;
  var title = titleEl.value.trim(), content = contentEl.value.trim();
  if (!title || !content) return;
  _pfSubmitInFlight = true;
  try {
    if (!BOARDS.some(function (b) { return b.id === _pforumBoard; })) _pforumBoard = 'chat';
    var rid = (typeof activeRoomId !== 'undefined' && activeRoomId) || 'default';
    var aid = (typeof activeAgentId !== 'undefined' && activeAgentId) || '';
    var uname = (typeof userProfile !== 'undefined' && userProfile.name) ? userProfile.name : '我';
    var post = {
      id: pfUid('fp_'), title: title, content: content, image: pfSafeImg(_pfImg),
      board: _pforumBoard, authorId: 'user', agentId: aid, authorName: uname,
      authorAvatar: (typeof userProfile !== 'undefined' && userProfile.avatar) ? userProfile.avatar : '🙂',
      roomId: rid, roomName: pforumRoomName(aid, rid), time: Date.now(),
      replies: [], views: 0, likes: 0, liked: false, pinned: false
    };
    await pfMutate(function (posts) { posts.push(post); });
    if (typeof pmemNote === 'function' && aid) {
      pmemNote(pmemConv(aid, rid), '她在论坛发了帖《' + title + '》：' + content.substring(0, 80), 5);
    }
    _pfImg = null; _pfNewDraft = { title: '', content: '', board: null };
    pforumOpenBoard(_pforumBoard);
    pnotify({ title: '💬 发帖成功', text: title, icon: '💬', cat: 'social', target: 'paForum' });
    pforumAIReply(post);
  } catch (e) {
    pnotify({ title: '❌ 发帖失败', text: '保存失败，草稿还在，请重试', icon: '⚠️', cat: 'sys' });
  } finally { _pfSubmitInFlight = false; }
}

async function pforumReply() {
  var inp = document.getElementById('pforumReplyInp');
  if (!inp || !_pforumPost || _pfSubmitInFlight) return;
  var t = inp.value.trim();
  if (!t) return;
  var pid = _pforumPost;
  var replyTo = _pfReplyTo, replyToId = _pfReplyToId, replyToName = _pfReplyToName, replyToFloor = _pfReplyToFloor;
  var myReplyId = pfUid('fr_');
  var uname = (typeof userProfile !== 'undefined' && userProfile.name) ? userProfile.name : '我';
  var aid = (typeof activeAgentId !== 'undefined' && activeAgentId) || '';
  var rid = (typeof activeRoomId !== 'undefined' && activeRoomId) || 'default';
  _pfSubmitInFlight = true;
  try {
    var savedPost = await pfMutate(function (posts) {
      var p = posts.find(function (x) { return x.id === pid; });
      if (!p) return null;
      p.replies = p.replies || [];
      p.replies.push({
        id: myReplyId, content: t, authorId: 'user', agentId: aid, authorName: uname,
        authorAvatar: (typeof userProfile !== 'undefined' && userProfile.avatar) ? userProfile.avatar : '🙂',
        roomId: rid, roomName: pforumRoomName(aid, rid),
        replyTo: replyTo, replyToId: replyToId, replyToName: replyToName || '', replyToFloor: replyToFloor,
        likes: 0, liked: false, time: Date.now()
      });
      return p;
    });
    if (!savedPost) return; // 帖已删：草稿保留，不清空输入
    delete _pfDrafts[pid]; pfResetReply();
    if (typeof pmemNote === 'function' && aid) {
      pmemNote(pmemConv(aid, rid), '她在论坛帖《' + savedPost.title + '》下回复：' + t.substring(0, 80), 4);
    }
    pforumOpenPost(pid, { noView: true });
    if (replyTo && replyTo !== 'user') {
      pnotify({ title: '🤖 ' + replyToName + ' 正在回复...', text: '已回复 @' + replyToName, icon: '💬', silent: true, cat: 'social', target: 'paForum' });
      pforumSingleAIReply(savedPost, replyTo, { floor: replyToFloor, userText: t, userReplyId: myReplyId });
    }
  } catch (e) {
    pnotify({ title: '❌ 回复失败', text: '保存失败，输入还在，请重试', icon: '⚠️', cat: 'sys' });
  } finally { _pfSubmitInFlight = false; }
}

// ---- AI 回复：并发上限 + 按回复者话题取上下文 ----
function pfCallAI(sysPrompt, timeoutMs) {
  return new Promise(function (resolve) {
    var full = '', done = false;
    var ac = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = setTimeout(function () {
      try { if (ac) ac.abort(); } catch (e) {}
      if (!done) { done = true; resolve(full.trim()); }
    }, timeoutMs || 20000);
    Promise.resolve()
      .then(function () {
        return callDeepSeekForSMS([{ role: 'system', content: sysPrompt }],
          function (chunk) { full += chunk; }, ac);
      })
      .then(function () { if (!done) { done = true; clearTimeout(timer); resolve(full.trim()); } })
      .catch(function () { if (!done) { done = true; clearTimeout(timer); resolve(full.trim()); } });
  });
}
async function pfAIReplyText(post, agent, opts) {
  opts = opts || {};
  var rid = pfAgentRoomId(agent.id); // 回复者本人的话题
  var life = await pforumLifeContext(agent.id, rid, post.title + ' ' + post.content);
  var ctx = '帖子标题：' + post.title + '\n帖子内容：' + post.content
    + '\n已有回复：' + (ptail(post.replies || [], pctx('forumReplies')).map(function (r, i) {
        return '#' + ((post.replies.length - Math.min(8, post.replies.length)) + i + 1)
          + '楼 ' + r.authorName + '：' + r.content;
      }).join(' | ') || '无');
  if (opts.userText) {
    ctx += '\n\n她刚刚' + (opts.floor ? '在 #' + opts.floor + '楼' : '') + '回复了你：「' + opts.userText + '」，请直接回应她这句。';
  }
  if (life) ctx += '\n\n【你的生活上下文（你自己的房间本话题）】' + life;
  var sys = (agent.personaTemplate ? String(agent.personaTemplate).substring(0, 400) + '\n' : '')
    + '你是' + agent.name + '。论坛上有人发帖/回复了。请以你的性格回复1-2句话。自然一点，像真人逛论坛，不要复述帖子。\n\n' + ctx;
  var text = await pfCallAI(sys, 20000);
  return text ? { aid: agent.id, name: agent.name, rid: rid, text: text } : null;
}
async function pfAppendAIReplies(postId, replied, replyMeta) {
  if (!replied.length) return 0;
  var noteTitle = '';
  var added = await pfMutate(function (posts) {
    var p = posts.find(function (x) { return x.id === postId; });
    if (!p) return 0;
    p.replies = p.replies || [];
    replied.forEach(function (r) {
      p.replies.push({
        id: pfUid('fr_'), content: r.text, authorId: r.aid, agentId: r.aid,
        authorName: r.name, authorAvatar: pfAvatarOf(r.aid, ''),
        roomId: r.rid, roomName: pforumRoomName(r.aid, r.rid),
        replyTo: (replyMeta && replyMeta.replyTo) || null,
        replyToId: (replyMeta && replyMeta.replyToId) || null,
        replyToName: (replyMeta && replyMeta.replyToName) || '',
        replyToFloor: (replyMeta && replyMeta.replyToFloor) || null,
        likes: 0, liked: false, time: Date.now()
      });
    });
    noteTitle = p.title;
    return replied.length;
  });
  // 记忆在帖子落盘成功后才记，避免帖没存下记忆却记了
  if (added && typeof pmemNote === 'function') {
    replied.forEach(function (r) {
      pmemNote(pmemConv(r.aid, r.rid), '我在论坛帖《' + noteTitle + '》下回复：' + r.text.substring(0, 80), 4);
    });
  }
  return added;
}
async function pforumAIReply(post, opts) {
  opts = opts || {};
  if (!post || _pfAIInFlight[post.id]) return;
  var candidates = (typeof agents !== 'undefined' ? agents || [] : [])
    .filter(function (a) { return a.id !== post.authorId; }) // 作者本人不自回
    .slice(0, 4); // 上限 4 位，避免一帖烧一排 API
  if (!candidates.length) return;
  _pfAIInFlight[post.id] = true;
  if (_pforumPost === post.id && _pforumView === 'post') {
    pfSaveDraft(); pforumOpenPost(post.id, { keepDraft: true, noView: true });
  }
  pnotify({ title: '🤖 AI正在赶来...', text: '其他智能体正在回复帖子', icon: '💬', silent: true, cat: 'social', target: 'paForum' });
  try {
    var fresh = (await pforumGetPosts()).find(function (x) { return x.id === post.id; }) || post;
    var replied = [], idx = 0;
    async function worker() { // 并发上限 2
      while (idx < candidates.length) {
        var a = candidates[idx++];
        var r = await pfAIReplyText(fresh, a, opts);
        if (r) replied.push(r);
      }
    }
    await Promise.all([worker(), worker()]);
    if (!replied.length) {
      pnotify({ title: '💬 暂无AI回复', text: '可能API Key未设置或网络问题', icon: '⚠️', cat: 'sys' });
      return;
    }
    replied.sort(function (x, y) {
      return candidates.findIndex(function (a) { return a.id === x.aid; })
        - candidates.findIndex(function (a) { return a.id === y.aid; });
    });
    var added = await pfAppendAIReplies(post.id, replied, null);
    if (added) pnotify({ title: '💬 论坛有新回复', text: added + ' 位智能体回复了帖子', icon: '💬', cat: 'social', target: 'paForum' });
  } catch (e) {
    pnotify({ title: '❌ AI 回复保存失败', icon: '⚠️', cat: 'sys' });
  } finally {
    delete _pfAIInFlight[post.id];
    if (_pforumPost === post.id && _pforumView === 'post') {
      pfSaveDraft(); pforumOpenPost(post.id, { keepDraft: true, noView: true });
    }
  }
}
async function pforumSingleAIReply(post, aid, opts) {
  var key = post.id + '|' + aid;
  if (_pfSingleInFlight[key]) return;
  var a = (typeof agents !== 'undefined' ? agents || [] : []).find(function (x) { return x.id === aid; });
  if (!a) return;
  _pfSingleInFlight[key] = true;
  try {
    var fresh = (await pforumGetPosts()).find(function (x) { return x.id === post.id; }) || post;
    var r = await pfAIReplyText(fresh, a, opts || {});
    if (!r) return;
    var uname = (typeof userProfile !== 'undefined' && userProfile.name) ? userProfile.name : '我';
    await pfAppendAIReplies(post.id, [r],
      { replyTo: 'user', replyToId: (opts && opts.userReplyId) || null, replyToName: uname, replyToFloor: null });
    if (_pforumPost === post.id && _pforumView === 'post') {
      pfSaveDraft(); pforumOpenPost(post.id, { keepDraft: true, noView: true });
    } else {
      pnotify({ title: '💬 ' + a.name + ' 回复了你', text: r.text.slice(0, 60), icon: '💬', cat: 'social', target: 'paForum' });
    }
  } catch (e) {
    pnotify({ title: '❌ AI 回复保存失败', icon: '⚠️', cat: 'sys' });
  } finally { delete _pfSingleInFlight[key]; }
}

async function pforumDelPost(pid) {
  if (!confirm('确定删除这个帖子？')) return; // 全程只 confirm 这一次
  try { await pfMutate(function (posts) {
    var idx = posts.findIndex(function (x) { return x.id === pid; });
    if (idx >= 0) posts.splice(idx, 1);
  }); } catch (e) { pnotify({ title: '❌ 删除失败', text: '保存失败，请重试', icon: '⚠️', cat: 'sys' }); return; }
  delete _pfDrafts[pid]; pfResetReply();
  _pforumView = 'posts'; _pforumPost = null;
  pforumRender();
}
// 按稳定 id 删回复（旧版按下标，列表变化会删错楼）；数字入参兼容旧调用
async function pforumDelReply2(postId, replyIdOrIdx) {
  if (!confirm('删除这条回复？')) return;
  pfSaveDraft();
  try { await pfMutate(function (posts) {
    var p = posts.find(function (x) { return x.id === postId; });
    if (!p || !p.replies) return;
    var idx = (typeof replyIdOrIdx === 'number') ? replyIdOrIdx
      : p.replies.findIndex(function (r) { return r.id === replyIdOrIdx; });
    if (idx >= 0 && idx < p.replies.length) p.replies.splice(idx, 1);
  }); } catch (e) { pnotify({ title: '❌ 删除失败', text: '保存失败，请重试', icon: '⚠️', cat: 'sys' }); return; }
  pforumOpenPost(postId, { keepDraft: true, noView: true });
}

async function pforumSettings() {
  var el = (document.getElementById('pvueForumHost') || document.getElementById('paForumB'));
  if (!el) return;
  el.style.overflowY = 'auto';
  var cfg = await pforumGetCfg();
  var h = '<div style="padding:12px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:16px">'
    + '<span data-pf-back style="cursor:pointer;font-size:22px">‹</span>'
    + '<span style="font-size:16px;font-weight:600;color:#fff">⚙️ 论坛设置</span></div>'
    + '<div style="font-size:13px;color:#aaa;margin-bottom:8px">哪些智能体可以主动发帖：</div>';
  (typeof agents !== 'undefined' ? agents || [] : []).forEach(function (ag) {
    var en = cfg.proactiveEnabled && cfg.proactiveEnabled[ag.id];
    var last = cfg.lastAttempt[ag.id];
    h += '<div class="list-item" data-pf-toggle="' + pfEsc(ag.id) + '">'
      + pforumAvatarHTML(pfAvatarOf(ag.id, ''), '🤖', 24)
      + '<span style="flex:1">' + pfEsc(ag.name)
      + (last ? '<span style="font-size:11px;color:#888"> · 上次尝试 ' + pfEsc(pfRelTime(last)) + '</span>' : '')
      + '</span><span data-pf-tog-icon style="font-size:18px">' + (en ? '✅' : '❌') + '</span></div>';
  });
  h += '<div style="display:flex;align-items:center;gap:12px;padding:12px 0"><span style="font-size:13px;color:#aaa">间隔</span>'
    + '<select id="pfIntv" style="flex:1;padding:8px;border-radius:8px;border:none;background:rgba(255,255,255,.08);color:#fff">'
    + [15, 30, 60, 120].map(function (v) {
        return '<option value="' + v + '"' + (cfg.intervalMin === v ? ' selected' : '') + '>每' + v + '分钟</option>';
      }).join('') + '</select></div>'
    + '<div style="display:flex;align-items:center;gap:8px;padding:12px 0"><span style="font-size:13px;color:#aaa">免打扰</span>'
    + '<input id="pfQStart" type="number" value="' + cfg.quietStart + '" min="0" max="23" style="width:50px;padding:6px;border-radius:6px;border:none;background:rgba(255,255,255,.08);color:#fff;text-align:center">'
    + '<span style="color:#aaa">点至</span>'
    + '<input id="pfQEnd" type="number" value="' + cfg.quietEnd + '" min="0" max="23" style="width:50px;padding:6px;border-radius:6px;border:none;background:rgba(255,255,255,.08);color:#fff;text-align:center">'
    + '<span style="color:#aaa">点</span></div>'
    + '<div style="font-size:12px;color:#888">尝试过（包括决定不发/失败）也要等满间隔；连续失败会自动退避，不会每30秒重试烧 API。</div>'
    + '<button class="pent-btn" style="width:100%;margin-top:12px" data-pf-back2>← 返回</button></div>';
  el.innerHTML = h;
  el.querySelector('[data-pf-back]').onclick = prForumLegacy;
  el.querySelector('[data-pf-back2]').onclick = prForumLegacy;
  el.querySelectorAll('[data-pf-toggle]').forEach(function (row) {
    row.onclick = function () { pforumToggle(row.getAttribute('data-pf-toggle'), row); };
  });
  document.getElementById('pfIntv').onchange = function () { pforumCfgSet('intervalMin', parseInt(this.value, 10)); };
  document.getElementById('pfQStart').onchange = function () { pforumCfgSet('quietStart', parseInt(this.value, 10)); };
  document.getElementById('pfQEnd').onchange = function () { pforumCfgSet('quietEnd', parseInt(this.value, 10)); };
}
async function pforumToggle(aid, row) {
  var cfg = await pforumGetCfg();
  cfg.proactiveEnabled[aid] = !cfg.proactiveEnabled[aid];
  await pforumSaveCfg(cfg);
  var icon = row ? row.querySelector('[data-pf-tog-icon]')
    : document.getElementById('pforumTog_' + aid);
  if (icon) icon.textContent = cfg.proactiveEnabled[aid] ? '✅' : '❌';
}
async function pforumCfgSet(key, val) {
  if (['intervalMin', 'quietStart', 'quietEnd'].indexOf(key) < 0) return;
  var cfg = await pforumGetCfg();
  cfg[key] = key === 'intervalMin'
    ? ([15, 30, 60, 120].indexOf(val) >= 0 ? val : 60)
    : Math.min(23, Math.max(0, val || 0));
  await pforumSaveCfg(cfg);
}

function pfInQuiet(cfg, hr) {
  var s = cfg.quietStart, e = cfg.quietEnd;
  if (s === e) return false;
  return s < e ? (hr >= s && hr < e) : (hr >= s || hr < e); // 跨午夜如 22→6
}
// 主动发帖：心跳每30秒调用。in-flight + lastAttempt(持久化) + 失败退避，
// 每轮最多尝试 1 位智能体；成功后触发其他智能体回复（作者不自回）。
async function checkForumProactive() {
  if (_pfProactiveInFlight) return;
  _pfProactiveInFlight = true;
  try {
    var cfg = await pforumGetCfg();
    if (!Object.values(cfg.proactiveEnabled).some(function (v) { return v; })) return;
    var now = Date.now();
    if (pfInQuiet(cfg, new Date(now).getHours())) return;
    var intervalMs = cfg.intervalMin * 60000;
    var posts = await pforumGetPosts();
    var list = (typeof agents !== 'undefined' ? agents || [] : []);
    for (var ai = 0; ai < list.length; ai++) {
      var ag = list[ai], aid = ag.id;
      if (!cfg.proactiveEnabled[aid]) continue;
      var lastPost = 0;
      posts.forEach(function (p) { if (p.authorId === aid && p.time > lastPost) lastPost = p.time; });
      var lastAttempt = Number(cfg.lastAttempt[aid]) || 0;
      var backoffUntil = Number(cfg.backoffUntil[aid]) || 0;
      // 尝试过就算数（SILENT/失败也不许30秒后再烧一次）
      if (now - Math.max(lastPost, lastAttempt) < intervalMs) continue;
      if (now < backoffUntil) continue;

      cfg.lastAttempt[aid] = now;
      cfg = await pfSaveAttemptFields(aid, { lastAttempt: now }); // 先落盘再调 API，崩溃/重进也不会连烧

      var rid = pfAgentRoomId(aid);
      var board = BOARDS[Math.floor(Math.random() * BOARDS.length)];
      var life = await pforumLifeContext(aid, rid, board.name);
      var boardHot = posts.filter(function (p) { return p.board === board.id; })
        .sort(function (x, y) { return pfHot(y) - pfHot(x); })[0];
      var sysPrompt = (ag.personaTemplate ? String(ag.personaTemplate).substring(0, 400) + '\n' : '')
        + '你是' + ag.name + '。你在逛手机论坛，看到了"' + board.name + '"板块（' + board.desc + '）。'
        + (boardHot ? '板块热帖是《' + boardHot.title + '》。' : '')
        + '如果觉得有话要说，请发一个帖子。格式：第一行是标题（10字以内），第二行开始是内容（2-4句话，自然随意）。没什么可说就只回复[SILENT]。'
        + (life ? '\n\n【你的生活上下文（你自己的房间本话题）】' + life : '');
      var fullText = await pfCallAI(sysPrompt, 15000);
      var trimmed = (fullText || '').trim();
      if (!trimmed || trimmed === '[SILENT]') {
        // 空回复多半是 API/网络问题 -> 退避；明确 SILENT 是正常决定，只等间隔
        if (!trimmed) {
          var fails = (Number(cfg.failCount[aid]) || 0) + 1;
          await pfSaveAttemptFields(aid, { failCount: fails,
            backoffUntil: now + Math.min(60, 5 * Math.pow(2, fails - 1)) * 60000 });
        }
        return; // 本轮只尝试一位
      }
      var lines = trimmed.split('\n');
      var title = lines[0].replace(/^#+\s*/, '').substring(0, 30) || '随手一帖';
      var content = lines.slice(1).join('\n').trim().substring(0, 500) || title;
      var post = {
        id: pfUid('fp_'), title: title, content: content, image: '', board: board.id,
        authorId: aid, agentId: aid, authorName: ag.name,
        authorAvatar: pfAvatarOf(aid, ''), roomId: rid, roomName: pforumRoomName(aid, rid),
        time: Date.now(), replies: [], views: 0, likes: 0, liked: false, pinned: false
      };
      await pfMutate(function (ps) { ps.push(post); });
      await pfSaveAttemptFields(aid, { failCount: 0, backoffUntil: 0 });
      if (typeof pmemNote === 'function') pmemNote(pmemConv(aid, rid), '我在论坛发了帖《' + title + '》', 4);
      pnotify({ title: '💬 ' + ag.name + ' 发了新帖', text: title, icon: '💬', sys: true, cat: 'social', target: 'paForum' });
      if (_pforumView === 'boards' || (_pforumView === 'posts' && _pforumBoard === board.id)) pforumRender();
      pforumAIReply(post); // 其他智能体接话，沉浸感；内部有 in-flight/并发上限
      return;
    }
  } catch (e) {} finally { _pfProactiveInFlight = false; }
}
var pforumCfgCache = null;
(async function () { try { pforumCfgCache = await pforumGetCfg(); } catch (e) {} })();

function prForum(){try{var on=(typeof pvuePilotCfg==='function')?pvuePilotCfg().forum:true;if(on&&window.PVuePages&&window.PVuePages.mount('forum'))return;}catch(e){}prForumLegacy();}
