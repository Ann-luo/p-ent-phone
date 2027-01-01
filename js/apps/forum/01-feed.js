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
  if (p.pinned) h += "<span class=\"pf-badge pin\"><!--pi:080ee688822ef1-->📌 置顶<!--/pi--></span>";
  if (pfIsEssence(p)) h += "<span class=\"pf-badge essence\"><!--pi:90089c442eed24-->💎 精华<!--/pi--></span>";
  var hot = pfHot(p);
  if (hot >= 6) h += "<span class=\"pf-badge hot\"><!--pi:2bcb10e60ad4bb-->🔥🔥 爆<!--/pi--></span>";
  else if (hot >= 3) h += "<span class=\"pf-badge hot\"><!--pi:149bf197c91eef-->🔥 热帖<!--/pi--></span>";
  else if (Date.now() - (p.time || 0) < 3600000) h += "<span class=\"pf-badge new\"><!--pi:579a140d6e12d7-->🫧 新帖<!--/pi--></span>";
  return h;
}
function pfRelTime(t) {
  var d = Date.now() - t;
  if (d < 60000) return '刚刚';
  if (d < 3600000) return Math.floor(d / 60000) + '分钟前';
  if (d < 86400000) return Math.floor(d / 3600000) + '小时前';
  return new Date(t).toLocaleDateString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN');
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

function prForumContent() {
  pfSaveDraft(); pfResetReply();
  var el = (document.getElementById('pvueForumHost'));
  if (el) el.style.overflowY = 'auto'; // 列表可滚动（旧版 hidden 后从不恢复）
  _pforumView = 'boards'; _pforumBoard = null; _pforumPost = null;
  pforumRender();
}
function pforumOpenBoard(bid) {
  pfSaveDraft(); pfResetReply();
  _pforumBoard = bid; _pforumView = 'posts'; _pforumPost = null;
  var el = (document.getElementById('pvueForumHost'));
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
  var el = (document.getElementById('pvueForumHost'));
  if (!el) return;
  if (_pforumView === 'boards') {
    el.style.overflowY = 'auto';
    var h = "<div style=\"display:flex;align-items:center;padding:8px 12px;gap:6px;border-bottom:1px solid rgba(255,255,255,.08)\"><span style=\"color:#fff;font-size:16px;font-weight:600;flex:1\"><!--pi:4e5bec5e9ea290-->💬 论坛<!--/pi--></span><span data-pf-settings style=\"font-size:18px;cursor:pointer;opacity:.6\">⚙</span></div>";
    PUI.setHTML(el, h + "<div id=\"pfBoards\"><div class=\"psms-typing\"><!--pi:4f884ef208b4cd-->加载板块…<!--/pi--></div></div><div style=\"height:60px\"></div>", 'forum-boards');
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
          title: PI18n.s(b.name) + ' · ' + bp.length + PI18n.t("16d88a251e89d5") + replyTotal + PI18n.t("cf945e21ddefbb"),
          sub: PI18n.s(b.desc) + (hot ? PI18n.t("025a706b45eab5") + hot.title + '》' : '')
            + (last ? ' · ' + pfRelTime(last) + PI18n.t("e85e590b63fe54") : ''),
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
      var h = '<div style="display:flex;align-items:center;padding:8px 12px;gap:6px;border-bottom:1px solid rgba(255,255,255,.08)"><span data-pf-back style="cursor:pointer;font-size:22px">‹</span><span style="font-size:24px">' + bd.icon + '</span><span style="font-size:16px;color:#fff;font-weight:600;flex:1">' + pfEsc(PI18n.s(bd.name)) + '</span><span data-pf-new style="font-size:22px;cursor:pointer">➕</span></div>'
        + '<div class="pf-tabs"><span class="pf-tab' + (_pfSort === 'hot' ? ' on' : '') + '" data-pf-sort="hot">' + PI18n.t("af02b6b0903d80") + '</span><span class="pf-tab' + (_pfSort === 'new' ? ' on' : '') + '" data-pf-sort="new">' + PI18n.t("62d7f1d51675d3") + '</span></div>';
      if (!boardPosts.length) h += PUI.empty('💬', PI18n.t("3d96803f674a86"), PI18n.t("d6d5b471dc1e76"));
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
          + (lastR ? ' · ' + pfEsc(lastR.authorName) + PI18n.t("013bbcdc954181") : '')
          + ' · 💬' + (p.replies || []).length + ' · 👀' + (p.views || 0)
          + ' <span class="pf-like' + (p.liked ? ' on' : '') + '" data-pf-like="' + pfEsc(p.id) + '">'
          + (p.liked ? '❤️' : '🤍') + ' ' + (p.likes || 0) + '</span></div></div></div>';
      });
      if (total > 60) h += "<div style=\"color:#888;text-align:center;padding:12px;font-size:12px\"><!--pi:9d3599734418b4-->仅显示前 60 帖（共<!--/pi--> " + total + " <!--pi:bd2759442b15d6-->帖）<!--/pi--></div>";
      PUI.setHTML(el, h + '<div style="height:60px"></div>', 'forum-posts:' + boardAtRender + ':' + _pfSort);
      el.querySelector('[data-pf-back]').onclick = prForumContent;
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
      if (!p) { prForumContent(); return; }
      var draftText = pfRestoreDraft(p.id);
      var oldBody=document.getElementById('pforumPostBody'),oldInp=document.getElementById('pforumReplyInp');
      var samePost=oldBody&&oldBody.dataset.postId===p.id;
      var oldAnchor=samePost&&window.__pentKeyboard?window.__pentKeyboard.capture(oldBody):null;
      var replyFocused=samePost&&oldInp&&document.activeElement===oldInp;
      el.style.overflowY = 'hidden'; // 帖内自带滚动区，输入栏固定
      if(!samePost)PUI.setHTML(el, '', 'forum-post:' + p.id);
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
        + " <span class=\"pf-floor\"><!--pi:840f8447093acf-->" + PI18n.t("840f8447093acf") + "<!--/pi--></span></div>"
        + '<div style="font-size:11px;color:#888">' + pfEsc(new Date(p.time).toLocaleString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN'))
        + ' · 👀' + (p.views || 0) + ' · 💬' + (p.replies || []).length + '</div>';
      var pinBtn = document.createElement('span');
      pinBtn.textContent = p.pinned ? '📌' : '📍';
      pinBtn.title = p.pinned ? PI18n.t("c92179b74af616") : PI18n.t("173f88d28ebfb1");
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
      body.id = 'pforumPostBody';body.dataset.postId=p.id;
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
      if ((p.replies || []).length) {
        var rp = document.createElement('div');rp.dataset.forumReplies='1';
        rp.style.cssText = 'border-top:1px solid rgba(255,255,255,.08);padding-top:12px;margin-top:8px';
        p.replies.forEach(function (r, j) {
          var row = document.createElement('div');
          row.className = 'pf-reply';row.dataset.chatAnchor='reply:'+r.id;
          var qFloor = r.replyToFloor;
          if (r.replyToId) {
            var qi = p.replies.findIndex(function (x) { return x.id === r.replyToId; });
            qFloor = qi >= 0 ? qi + 1 : null;   // 被引回复已删则只显示 @名字，不指错楼
          }
          var quote = r.replyTo
            ? " <span class=\"pf-quote\"><!--pi:cf945e21ddefbb-->" + PI18n.t("cf945e21ddefbb") + "<!--/pi--> " + (qFloor ? '#' + qFloor + PI18n.t("70f7d1c844063f") : '')
              + '@' + pfEsc(r.replyToName || '') + '</span>' : '';
          row.innerHTML = pforumAvatarHTML(pfAvatarOf(r.authorId, r.authorAvatar), '🤖', 20)
            + '<div style="flex:1;min-width:0"><div style="font-size:13px;color:#aaa">'
            + '<span class="pf-floor">#' + (j + 1) + "<!--pi:580f81d6c55c67-->" + PI18n.t("580f81d6c55c67") + "<!--/pi--></span> " + pfEsc(r.authorName)
            + (r.roomName ? ' [' + pfEsc(r.roomName) + ']' : '') + quote
            + ' · ' + pfEsc(pfRelTime(r.time)) + '</div>'
            + '<div style="color:var(--ink);font-size:14px;line-height:1.5">' + pfText(r.content) + '</div>'
            + '<div class="pf-reply-acts"><span class="pf-like' + (r.liked ? ' on' : '') + '" data-act="like">'
            + (r.liked ? '❤️' : '🤍') + ' ' + (r.likes || 0) + '</span>'
            + "<span class=\"pf-act\" data-act=\"reply\"><!--pi:24d2f823a0b276-->💬 回复<!--/pi--></span></div></div>";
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
      if(_pfAIInFlight[p.id]){
        var typing=document.createElement('div');typing.className='psms-typing';typing.textContent=PI18n.t("c65e9980b30dc7");body.appendChild(typing);
      }
      ctn.appendChild(body);

      var ft = document.createElement('div');
      ft.className='af-chat-composer';
      ft.style.cssText = 'display:flex;gap:8px;padding:8px;padding-bottom:50px;flex-shrink:0;border-top:1px solid rgba(255,255,255,.08);align-items:center';
      var cancelBtn = document.createElement('span');
      cancelBtn.id = 'pforumCancelBtn'; cancelBtn.textContent = '✕';
      cancelBtn.style.cssText = 'cursor:pointer;color:#888;font-size:16px;padding:8px;display:' + (_pfReplyTo ? 'flex' : 'none');
      cancelBtn.onclick = function () {
        pfResetReply(); pfSaveDraft();
        var i2 = document.getElementById('pforumReplyInp');
        if (i2) { i2.placeholder = PI18n.t("93e60f244879e1"); i2.focus(); }
        cancelBtn.style.display = 'none';
      };
      var inp = document.createElement('input');
      inp.id = 'pforumReplyInp';
      inp.value = draftText;
      inp.placeholder = _pfReplyTo
        ? PI18n.t("3376176cc70d27") + (_pfReplyToFloor ? '#' + _pfReplyToFloor + PI18n.t("70f7d1c844063f") : '') + '@' + _pfReplyToName
        : PI18n.t("93e60f244879e1");
      inp.style.cssText = 'flex:1;padding:8px;border-radius:8px;border:none;background:rgba(255,255,255,.08);color:#fff;font-size:14px;min-width:0';
      inp.oninput = pfSaveDraft;
      inp.onkeydown = function (e) { if (e.key === 'Enter') pforumReply(); };
      var btn = document.createElement('button');
      btn.textContent = PI18n.t("cf945e21ddefbb"); btn.className = 'pent-btn'; btn.onclick = pforumReply;
      ft.appendChild(cancelBtn); ft.appendChild(inp); ft.appendChild(btn);
      ctn.appendChild(ft);
      if(samePost&&oldBody.isConnected&&oldInp){
        var oldCtn=oldBody.parentNode;
        oldCtn.replaceChild(hd,oldCtn.firstElementChild);
        oldBody.textContent='';while(body.firstChild)oldBody.appendChild(body.firstChild);
        oldInp.placeholder=inp.placeholder;
        if(oldInp.value!==draftText)oldInp.value=draftText;
        var oldCancel=document.getElementById('pforumCancelBtn');if(oldCancel)oldCancel.style.display=cancelBtn.style.display;
        body=oldBody;
      }else{
        el.appendChild(ctn);
        if(replyFocused){try{inp.focus({preventScroll:true})}catch(e){}}
      }
      if(oldAnchor&&window.__pentKeyboard)window.__pentKeyboard.restore(body,oldAnchor);
    });
  }
}