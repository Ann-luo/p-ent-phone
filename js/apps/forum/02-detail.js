
function pfPickReplyTarget(r, floor) {
  _pfReplyTo = r.authorId;
  _pfReplyToId = r.id || null;   // 楼层号会因删楼变化，引用按回复 id 在渲染时重算
  _pfReplyToName = r.authorName + (r.roomName ? ' [' + r.roomName + ']' : '');
  _pfReplyToFloor = floor;
  pfSaveDraft();
  var inp = document.getElementById('pforumReplyInp');
  if (inp) { inp.placeholder = PI18n.t("3f21ac59848f43") + floor + PI18n.t("11943d0f13d9b1") + _pfReplyToName; inp.focus(); }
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
  }); } catch (e) { pnotify({ title: PI18n.t("ee82200c64a55d"), text: PI18n.t("f42a1238b44a48"), icon: '⚠️', cat: 'sys' }); return; }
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
  }); } catch (e) { pnotify({ title: PI18n.t("ee82200c64a55d"), text: PI18n.t("f42a1238b44a48"), icon: '⚠️', cat: 'sys' }); return; }
  pforumOpenPost(pid, { keepDraft: true, noView: true });
}
async function pfTogglePin(pid) {
  pfSaveDraft();
  try {
    await pfMutate(function (posts) {
      var p = posts.find(function (x) { return x.id === pid; });
      if (p) p.pinned = !p.pinned;
    });
  } catch (e) { pnotify({ title: PI18n.t("ee82200c64a55d"), text: PI18n.t("f42a1238b44a48"), icon: '⚠️', cat: 'sys' }); return; }
  pforumOpenPost(pid, { keepDraft: true, noView: true });
}

function pforumNewPost() {
  var el = (document.getElementById('pvueForumHost'));
  if (!el) return;
  el.style.overflowY = 'auto';
  if (_pfNewDraft.board !== _pforumBoard) { _pfNewDraft = { title: '', content: '', board: _pforumBoard }; _pfImg = null; }
  el.innerHTML = '<div style="padding:12px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">'
    + '<span data-pf-back style="cursor:pointer;font-size:22px">‹</span>'
    + "<span style=\"font-size:16px;color:#fff;font-weight:600\"><!--pi:6549258dde9de9-->" + PI18n.t("6549258dde9de9") + "<!--/pi--></span></div>"
    + "<input id=\"pfTitle\" maxlength=\"60\" style=\"width:100%;padding:10px;border-radius:8px;border:none;background:rgba(255,255,255,.08);color:#fff;font-size:14px;margin-bottom:8px;box-sizing:border-box\" placeholder=\"标题\" data-pi-placeholder=\"c3405f8c7d9d39\">"
    + "<textarea id=\"pfContent\" maxlength=\"2000\" style=\"width:100%;height:120px;padding:10px;border-radius:8px;border:none;background:rgba(255,255,255,.08);color:#fff;font-size:14px;resize:none;margin-bottom:8px;box-sizing:border-box\" placeholder=\"想说点什么...\" data-pi-placeholder=\"78385c6b75133d\"></textarea>"
    + "<div style=\"display:flex;gap:8px;margin-bottom:8px\"><button class=\"pent-btn\" data-pf-img style=\"flex:1\"><!--pi:760fd7d5cb3c81-->" + PI18n.t("760fd7d5cb3c81") + "<!--/pi--></button>"
    + '<span id="pfImgStatus" style="font-size:11px;color:#888;line-height:36px"></span></div>'
    + "<button class=\"pent-btn\" data-pf-submit style=\"width:100%;background:#07c160\"><!--pi:b61f333b91b21f-->" + PI18n.t("b61f333b91b21f") + "<!--/pi--></button></div>";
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
    if (!f || f.size > 10 * 1024 * 1024) { pnotify({ title: PI18n.t("b8ee19dde0204b"), text: PI18n.t("4b1b5facdc1a65"), icon: '⚠️', cat: 'sys' }); return; }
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
        if (st) st.textContent = PI18n.t("30cde8ef7bacd7") + (_pfImg.length / 1024).toFixed(0) + 'KB)';
      };
      img.onerror = function () { pnotify({ title: PI18n.t("ddc0de2f423d05"), icon: '⚠️', cat: 'sys' }); };
      img.src = e.target.result;
    };
    r.onerror = function () { pnotify({ title: PI18n.t("ddc0de2f423d05"), icon: '⚠️', cat: 'sys' }); };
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
    pnotify({ title: PI18n.t("336426b044cf8f"), text: title, icon: '💬', cat: 'social', target: 'paForum' });
    pforumAIReply(post);
  } catch (e) {
    pnotify({ title: PI18n.t("b5e90e71631d42"), text: PI18n.t("e168fb1f184523"), icon: '⚠️', cat: 'sys' });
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
      pnotify({ title: '🤖 ' + replyToName + PI18n.t("88dede75b3129a"), text: PI18n.t("bd1168e48a3077") + replyToName, icon: '💬', silent: true, cat: 'social', target: 'paForum' });
      pforumSingleAIReply(savedPost, replyTo, { floor: replyToFloor, userText: t, userReplyId: myReplyId });
    }
  } catch (e) {
    pnotify({ title: PI18n.t("8ee1bdefaaec52"), text: PI18n.t("0065442e2ef6b9"), icon: '⚠️', cat: 'sys' });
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
  pnotify({ title: PI18n.t("ea65697bcce2bb"), text: PI18n.t("a5c683b2752cfc"), icon: '💬', silent: true, cat: 'social', target: 'paForum' });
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
      pnotify({ title: PI18n.t("c680bb6367968e"), text: PI18n.t("984cd3d4b822e2"), icon: '⚠️', cat: 'sys' });
      return;
    }
    replied.sort(function (x, y) {
      return candidates.findIndex(function (a) { return a.id === x.aid; })
        - candidates.findIndex(function (a) { return a.id === y.aid; });
    });
    var added = await pfAppendAIReplies(post.id, replied, null);
    if (added) pnotify({ title: PI18n.t("a44b26f48407de"), text: added + PI18n.t("861c9415726205"), icon: '💬', cat: 'social', target: 'paForum' });
  } catch (e) {
    pnotify({ title: PI18n.t("c338ba70bd8405"), icon: '⚠️', cat: 'sys' });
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
      pnotify({ title: '💬 ' + a.name + PI18n.t("bba9d637ebe5e8"), text: r.text.slice(0, 60), icon: '💬', cat: 'social', target: 'paForum' });
    }
  } catch (e) {
    pnotify({ title: PI18n.t("c338ba70bd8405"), icon: '⚠️', cat: 'sys' });
  } finally { delete _pfSingleInFlight[key]; }
}

async function pforumDelPost(pid) {
  if (!confirm(PI18n.t("ca30983d47629c"))) return; // 全程只 confirm 这一次
  try { await pfMutate(function (posts) {
    var idx = posts.findIndex(function (x) { return x.id === pid; });
    if (idx >= 0) posts.splice(idx, 1);
  }); } catch (e) { pnotify({ title: PI18n.t("8a7bf43e157006"), text: PI18n.t("f42a1238b44a48"), icon: '⚠️', cat: 'sys' }); return; }
  delete _pfDrafts[pid]; pfResetReply();
  _pforumView = 'posts'; _pforumPost = null;
  pforumRender();
}
// 按稳定 id 删回复（旧版按下标，列表变化会删错楼）；数字入参兼容旧调用
async function pforumDelReply2(postId, replyIdOrIdx) {
  if (!confirm(PI18n.t("9728c3c8bd7c6b"))) return;
  pfSaveDraft();
  try { await pfMutate(function (posts) {
    var p = posts.find(function (x) { return x.id === postId; });
    if (!p || !p.replies) return;
    var idx = (typeof replyIdOrIdx === 'number') ? replyIdOrIdx
      : p.replies.findIndex(function (r) { return r.id === replyIdOrIdx; });
    if (idx >= 0 && idx < p.replies.length) p.replies.splice(idx, 1);
  }); } catch (e) { pnotify({ title: PI18n.t("8a7bf43e157006"), text: PI18n.t("f42a1238b44a48"), icon: '⚠️', cat: 'sys' }); return; }
  pforumOpenPost(postId, { keepDraft: true, noView: true });
}

async function pforumSettings() {
  var el = (document.getElementById('pvueForumHost'));
  if (!el) return;
  el.style.overflowY = 'auto';
  var cfg = await pforumGetCfg();
  var h = '<div style="padding:12px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:16px">'
    + '<span data-pf-back style="cursor:pointer;font-size:22px">‹</span>'
    + "<span style=\"font-size:16px;font-weight:600;color:#fff\"><!--pi:131fa079639a4b-->" + PI18n.t("131fa079639a4b") + "<!--/pi--></span></div>"
    + "<div style=\"font-size:13px;color:#aaa;margin-bottom:8px\"><!--pi:e435be67db41e2-->" + PI18n.t("e435be67db41e2") + "<!--/pi--></div>";
  (typeof agents !== 'undefined' ? agents || [] : []).forEach(function (ag) {
    var en = cfg.proactiveEnabled && cfg.proactiveEnabled[ag.id];
    var last = cfg.lastAttempt[ag.id];
    h += '<div class="list-item" data-pf-toggle="' + pfEsc(ag.id) + '">'
      + pforumAvatarHTML(pfAvatarOf(ag.id, ''), '🤖', 24)
      + '<span style="flex:1">' + pfEsc(ag.name)
      + (last ? "<span style=\"font-size:11px;color:#888\"> <!--pi:88758ba2450caa-->· 上次尝试<!--/pi--> " + pfEsc(pfRelTime(last)) + '</span>' : '')
      + '</span><span data-pf-tog-icon style="font-size:18px">' + (en ? '✅' : '❌') + '</span></div>';
  });
  h += "<div style=\"display:flex;align-items:center;gap:12px;padding:12px 0\"><span style=\"font-size:13px;color:#aaa\"><!--pi:4f5df723d99de3-->" + PI18n.t("4f5df723d99de3") + "<!--/pi--></span>"
    + '<select id="pfIntv" style="flex:1;padding:8px;border-radius:8px;border:none;background:rgba(255,255,255,.08);color:#fff">'
    + [15, 30, 60, 120].map(function (v) {
        return '<option value="' + v + '"' + (cfg.intervalMin === v ? ' selected' : '') + "><!--pi:d8b82d5765fa2f-->每<!--/pi-->" + v + "<!--pi:bd957bc497aa1a-->" + PI18n.t("bd957bc497aa1a") + "<!--/pi--></option>";
      }).join('') + '</select></div>'
    + "<div style=\"display:flex;align-items:center;gap:8px;padding:12px 0\"><span style=\"font-size:13px;color:#aaa\"><!--pi:9cabb21770877b-->" + PI18n.t("9cabb21770877b") + "<!--/pi--></span>"
    + '<input id="pfQStart" type="number" value="' + cfg.quietStart + '" min="0" max="23" style="width:50px;padding:6px;border-radius:6px;border:none;background:rgba(255,255,255,.08);color:#fff;text-align:center">'
    + "<span style=\"color:#aaa\"><!--pi:41d73371d59c8c-->点至<!--/pi--></span>"
    + '<input id="pfQEnd" type="number" value="' + cfg.quietEnd + '" min="0" max="23" style="width:50px;padding:6px;border-radius:6px;border:none;background:rgba(255,255,255,.08);color:#fff;text-align:center">'
    + "<span style=\"color:#aaa\"><!--pi:08dddeac1319d6-->点<!--/pi--></span></div>"
    + "<div style=\"font-size:12px;color:#888\"><!--pi:b9573c82f4b891-->尝试过（包括决定不发/失败）也要等满间隔；连续失败会自动退避，不会每30秒重试烧 API。<!--/pi--></div>"
    + "<button class=\"pent-btn\" style=\"width:100%;margin-top:12px\" data-pf-back2><!--pi:3a14a3c2be4d89-->" + PI18n.t("3a14a3c2be4d89") + "<!--/pi--></button></div>";
  el.innerHTML = h;
  el.querySelector('[data-pf-back]').onclick = prForumContent;
  el.querySelector('[data-pf-back2]').onclick = prForumContent;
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
      pnotify({ title: '💬 ' + ag.name + PI18n.t("48d7c5b4674801"), text: title, icon: '💬', sys: true, cat: 'social', target: 'paForum' });
      if (_pforumView === 'boards' || (_pforumView === 'posts' && _pforumBoard === board.id)) pforumRender();
      pforumAIReply(post); // 其他智能体接话，沉浸感；内部有 in-flight/并发上限
      return;
    }
  } catch (e) {} finally { _pfProactiveInFlight = false; }
}
var pforumCfgCache = null;
(async function () { try { pforumCfgCache = await pforumGetCfg(); } catch (e) {} })();

function prForum(){pentVueMount('forum');}
