// ===== js/features/moments.js — 朋友圈/心跳/主动消息/反应 =====
// 阶段1拆分: 原 index.html 内联脚本第 4052-4800 行, 顺序与全局作用域不变。
// ====================================================================
//  Performance: Prompt Cache
// ====================================================================
const origBuildSystemPrompt = buildSystemPrompt;
buildSystemPrompt = function() {
  // Hash based on actual memory content, not just count — value changes bust cache
  const version = JSON.stringify(memoryStore) + '|' + moments.length + '|' + diaryEntries.length + '|' + (personaExtra || '') + '|' + activeAgentId + '|' + JSON.stringify(_pendingGifts) + '|' + JSON.stringify(todos) + '|' + JSON.stringify(playlist) + '|' + balance + '|' + moodValue + '|' + affectionLevel + '|' + (typeof pmultiCfg === 'function' ? JSON.stringify(pmultiCfg()) : '');
  if (cachedSystemPrompt && promptCacheVersion === version) return cachedSystemPrompt;
  cachedSystemPrompt = origBuildSystemPrompt();
  promptCacheVersion = version;
  return cachedSystemPrompt;
};

function invalidatePromptCache() {
  promptCacheVersion = 0;
  cachedSystemPrompt = '';
}

// ╔══════════════════════════════════════════════════════════════╗
// ║  模块 C: 朋友圈 (Moments)                                  ║
// ╚══════════════════════════════════════════════════════════════╝
// ====================================================================
//  Moments
// ====================================================================
const MOMENTS_LIKE_ICON = { on: '❤️', off: '🤍' };

function renderMoments() {
  // Preserve open comment input state + draft text
  const openCommentInput = document.querySelector('.m-comment-input[style*="flex"]');
  const openMid = openCommentInput ? openCommentInput.id.replace('ci_', '') : null;
  const openDraftEl = openMid ? document.getElementById('cit_' + openMid) : null;
  const openDraft = openDraftEl ? openDraftEl.value : '';

  const container = document.getElementById('momentsList');
  var _mq = (window._momentsQuery || '').trim().toLowerCase();
  var _searchHtml = '<div style="padding:8px 12px 0;display:flex;gap:6px"><button class="pent-btn" style="flex:1" onclick="pgroupOpen()">👥 群聊</button></div><div style="padding:8px 12px"><input id="momentsSearch" placeholder="🔍 搜朋友圈…" value="' + pEscAll(window._momentsQuery || '') + '" oninput="window._momentsQuery=this.value;window._momentsShown=30;renderMoments()" style="width:100%;box-sizing:border-box;padding:9px 12px;border:1px solid var(--border-color,#e8e8e8);border-radius:18px;font-size:14px;background:var(--cream-card,#fff);color:var(--ink,#333)"></div>';
  var _hadFocus = document.activeElement && document.activeElement.id === 'momentsSearch';
  var _sel = _hadFocus ? document.activeElement.selectionStart : null;
  if (!moments.length && !_mq) {
    container.innerHTML = `
      <div class="moments-empty">
        <div class="big-icon">📝</div>
        <div>${pEscAll(getAgentName())}还没有发朋友圈</div>
        <div style="font-size:12px;margin-top:6px;">点右上角 📷 发布你的第一条朋友圈</div>
      </div>`;
    container.innerHTML = _searchHtml + container.innerHTML;
    return;
  }

  const user = userProfile.name || '我';
  var html = '';
  var _allM = moments.slice().reverse();
  if (_mq) _allM = _allM.filter(function (m) { return m && ((m.content || '').toLowerCase().indexOf(_mq) !== -1 || (m.authorName || '').toLowerCase().indexOf(_mq) !== -1 || (m.comments || []).some(function (c) { return (c.text || '').toLowerCase().indexOf(_mq) !== -1; })); });
  var _shownM = Math.min(_allM.length, window._momentsShown || 30); // 分页渲染，长期存不卡
  for (const m of _allM.slice(0, _shownM)) {
    if (!m || typeof m !== 'object') continue;
    const isBres = m.author === 'bres';
    const authorName = m.authorName || (isBres ? getAgentName() : user);
    const avatar = isBres ? getBresAvatar() : getUserAvatar();
    const safeAvatar = pSafeImgSrc(avatar);
    const avatarHtml = safeAvatar
      ? `<img src="${pEscAll(safeAvatar)}" alt="">` : pEscAll(String(avatar || '🙂').slice(0, 8));
    const safeImage = pSafeImgSrc(m.image);
    const timeStr = formatTime(m.time);
    const likes = Array.isArray(m.likes) ? m.likes : [];
    const liked = likes.includes(user);
    const likeCount = likes.length;
    const comments = Array.isArray(m.comments) ? m.comments : [];

    html += `<div class="moment-item" data-mid="${pEscAll(m.id)}">
      <div class="m-head">
        <div class="m-avatar">${avatarHtml}</div>
        <div class="m-body">
          <div class="m-name">${pEscAll(authorName)}</div>
          <div class="m-text">${pEscAll(m.content).replace(/\n/g,'<br>')}</div>
          ${safeImage ? `<div class="m-img"><img loading="lazy" decoding="async" src="${pEscAll(safeImage)}" alt="朋友圈图片" onclick="viewMomentImage(${pJsArg(m.id)})"></div>` : ''}
          <div class="m-foot">
            <span>${pEscAll(timeStr)}</span>
            <span class="m-like-btn${liked ? ' liked' : ''}" onclick="toggleLike(${pJsArg(m.id)})">
              ${liked ? '❤️' : '🤍'} ${likeCount || ''}
            </span>
            <span class="m-reply-btn" onclick="toggleComment(${pJsArg(m.id)})">💬 ${comments.length || ''}</span>
            <span class="m-reply-btn" onclick="pmomentBanter(${pJsArg(m.id)})" title="本地互怼，免费">🔥互怼</span>
            <span class="m-reply-btn" onclick="pmomentBanterAI(${pJsArg(m.id)})" title="模型互怼，烧一点API">✨模型怼</span>
            <span class="m-del-btn" onclick="deleteMoment(${pJsArg(m.id)})">🗑️</span>
          </div>`;

    if (likeCount > 0 || comments.length > 0) {
      html += `<div class="m-interact">`;
      if (likeCount > 0) {
        html += `<div class="m-likes">❤️ ${likes.map(l => pEscAll(l)).join('、')}</div>`;
      }
      if (comments.length > 0) {
        html += `<div class="m-comments">`;
        for (const c of comments) {
          const canDel = c.author === user;
          html += `<div class="m-comment">
            <span class="mc-name">${pEscAll(c.author)}：</span>
            <span class="mc-text">${pEscAll(c.text)}</span>
            ${canDel ? `<span class="mc-del" onclick="deleteComment(${pJsArg(m.id)},${pJsArg(c.id)})">✕</span>` : ''}
          </div>`;
        }
        html += `</div>`;
      }
      html += `</div>`;
    }

    // Comment input
    html += `<div class="m-comment-input" id="ci_${pEscAll(m.id)}" style="display:none;">
      <input id="cit_${pEscAll(m.id)}" placeholder="写评论…（回车发送）" maxlength="500" onkeydown="if(event.key==='Enter'){event.preventDefault();submitComment(${pJsArg(m.id)})}">
      <button onclick="submitComment(${pJsArg(m.id)})">发送</button>
    </div>`;

    html += `</div></div></div>`;
  }
  if (_mq && !_allM.length) html += '<div style="text-align:center;padding:28px;color:#999;font-size:14px">没搜到「' + pEscAll(window._momentsQuery) + '」相关的朋友圈 📭</div>';
  if (_allM.length > _shownM) html += '<button class="pent-btn" style="width:100%;margin:12px 0" onclick="window._momentsShown=(window._momentsShown||30)+30;renderMoments()">加载更早的朋友圈（还有 ' + (_allM.length - _shownM) + ' 条）</button>';
  container.innerHTML = _searchHtml + html;
  if (_hadFocus) { var _si = document.getElementById('momentsSearch'); if (_si) { _si.focus(); try { _si.setSelectionRange(_sel, _sel); } catch (e) {} } }

  // Restore open comment input + draft
  if (openMid && document.getElementById('ci_' + openMid)) {
    toggleComment(openMid);
    const draftEl = document.getElementById('cit_' + openMid);
    if (draftEl && openDraft) draftEl.value = openDraft;
  }
}

function formatTime(ts) {
  ts = Number(ts);
  if (!isFinite(ts) || ts <= 0) return '';
  const diff = Date.now() - ts;
  if (diff < 0) return '刚刚';
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return Math.floor(diff / 60000) + '分钟前';
  if (diff < 86400000) return Math.floor(diff / 3600000) + '小时前';
  if (diff < 604800000) return Math.floor(diff / 86400000) + '天前';
  return new Date(ts).toLocaleDateString('zh-CN');
}

function toggleLike(mid) {
  const user = userProfile.name || '我';
  const m = moments.find(x => x.id === mid);
  if (!m) return;
  if (!m.likes) m.likes = [];
  const idx = m.likes.indexOf(user);
  if (idx > -1) m.likes.splice(idx, 1);
  else m.likes.push(user);
  saveData();
  renderMoments();
}

function toggleComment(mid) {
  const el = document.getElementById('ci_' + mid);
  if (!el) return;
  const show = el.style.display !== 'flex';
  el.style.display = show ? 'flex' : 'none';
  if (show) document.getElementById('cit_' + mid).focus();
}

function submitComment(mid) {
  const input = document.getElementById('cit_' + mid);
  const text = input.value.trim();
  if (!text) return;
  const m = moments.find(x => x.id === mid);
  if (!m) return;
  if (!m.comments) m.comments = [];
  m.comments.push({ id: 'c_' + Date.now() + '_' + Math.random().toString(36).slice(2,6), author: userProfile.name || '我', text, time: Date.now() });
  input.value = '';
  saveData();
  renderMoments();
}

function deleteComment(mid, cid) {
  const m = moments.find(x => x.id === mid);
  if (!m) return;
  m.comments = (m.comments || []).filter(c => c.id !== cid);
  saveData();
  renderMoments();
}

function viewMomentImage(mid) {
  const m = moments.find(x => x.id === mid);
  if (!m || !m.image) return;
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:absolute;inset:0;background:rgba(0,0,0,.85);z-index:50;display:flex;align-items:center;justify-content:center;cursor:pointer;';
  const safe = pSafeImgSrc(m.image); if (!safe) return;
  const img = document.createElement('img');
  img.src = safe; img.alt = '朋友圈图片';
  img.style.cssText = 'max-width:90%;max-height:80%;border-radius:8px;';
  overlay.appendChild(img);
  overlay.addEventListener('click', () => overlay.remove());
  document.getElementById('app').appendChild(overlay);
}

function deleteMoment(mid) {
  var idx = moments.findIndex(m => m.id === mid);
  if (idx < 0) return;
  var removed = moments[idx];
  moments.splice(idx, 1);
  saveData();
  renderMoments();
  if (typeof pUndoToast === 'function') pUndoToast('已删除这条朋友圈', function () {
    moments.splice(Math.min(idx, moments.length), 0, removed);
    saveData(); renderMoments(); showToast('已恢复 ✅');
  }); else showToast('已删除');
}

function exportMoments() {
  if (!moments.length) { showToast('没有朋友圈可导出 📭'); return; }
  var agentName = getAgentName();
  var data = {
    exportTime: new Date().toISOString(),
    version: 1,
    agentName: agentName,
    agentId: activeAgentId,
    totalCount: moments.length,
    moments: moments.map(function(m) {
      var item = {
        id: m.id,
        author: m.author === 'bres' ? 'bres' : 'user',
        authorName: m.authorName || (m.author === 'bres' ? agentName : (userProfile.name || '我')),
        content: m.content,
        time: m.time,
        likes: m.likes,
        comments: m.comments,
      };
      if (m.image) item.image = m.image;
      return item;
    }),
  };
  var json = JSON.stringify(data, null, 2);
  var label = agentName + '-朋友圈备份-' + new Date().toISOString().slice(0, 10) + '.json';
  saveFileToDevice(label, json, 'application/json;charset=utf-8');
}
function importMoments(input) {
  var file = input.files && input.files[0]; if (!file) return;
  if (file.size > 48 * 1024 * 1024) { showToast('文件过大（上限 48MB）❌'); input.value = ''; return; }
  var reader = new FileReader();
  reader.onload = function(e) {
    try {
      var data = JSON.parse(e.target.result);
      if (!data.moments || !Array.isArray(data.moments)) throw new Error('格式错误');
      var existIds = new Set(moments.map(function(m) { return m.id; }));
      var newItems = [];
      data.moments.slice(0, 10000).forEach(function(m) {
        if (!m || typeof m !== 'object') return;
        var content = typeof m.content === 'string' ? m.content.slice(0, 5000) : '';
        var image = pSafeImgSrc(m.image) || null;
        if (!content && !image) return;
        var id = (typeof m.id === 'string' && m.id) ? m.id.slice(0, 80)
          : 'm_imp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
        if (existIds.has(id)) return;
        existIds.add(id);
        var ts = Number(m.time);
        newItems.push({
          id: id,
          author: m.author === 'bres' ? 'bres' : 'user',
          authorName: String(m.authorName || (m.author === 'bres' ? getAgentName() : (m.author && m.author !== 'user' ? m.author : (userProfile.name || '我')))).slice(0, 40),
          content: content, time: isFinite(ts) && ts > 0 ? ts : Date.now(), image: image,
          likes: Array.isArray(m.likes) ? m.likes.slice(0, 500).map(function(l){return String(l).slice(0,40)}) : [],
          comments: Array.isArray(m.comments) ? m.comments.slice(0, 500).filter(function(c){return c&&typeof c==='object'}).map(function(c){
            return { id: String(c.id || ('c_' + Math.random().toString(36).slice(2,8))).slice(0,80),
              author: String(c.author || '我').slice(0,40), text: String(c.text || '').slice(0,500),
              time: isFinite(Number(c.time)) ? Number(c.time) : Date.now() };
          }) : [],
        });
      });
      moments = moments.concat(newItems);
      if (moments.length > 10000) moments = moments.slice(-10000); // 软上限 10000 条
      saveData(); renderMoments(); updateMomentsBadge();
      showToast('已导入 ' + newItems.length + ' 条朋友圈（共 ' + data.moments.length + ' 条）📥');
    } catch(err) { showToast('导入失败：格式不正确 ❌'); }
  };
  reader.readAsText(file); input.value = '';
}

function showMomentsEditor() {
  document.getElementById('momentsTextInput').value = '';
  document.getElementById('momentsEditor').classList.add('show');
  setTimeout(() => document.getElementById('momentsTextInput').focus(), 200);
}

function hideMomentsEditor() {
  document.getElementById('momentsEditor').classList.remove('show');
  pendingMomentImage = null;
  removeMomentImage();
}

var _publishingMoment = false;
function publishUserMoment() {
  if (_publishingMoment) return;
  const text = document.getElementById('momentsTextInput').value.trim().slice(0, 5000);
  if (!text && !pendingMomentImage) { showToast('写点什么或添加图片再发布吧'); return; }
  _publishingMoment = true;
  setTimeout(function () { _publishingMoment = false; }, 800);
  moments.push({
    id: 'm_' + Date.now() + '_' + Math.random().toString(36).slice(2,6),
    author: 'user',
    content: text || '分享了一张图片 📷',
    time: Date.now(),
    likes: [],
    comments: [],
    image: pendingMomentImage || null,
  });
  if (moments.length > 10000) moments = moments.slice(-10000); // 软上限 10000 条
  pendingMomentImage = null;
  removeMomentImage();
  if (typeof pmemNote === 'function') pmemNote(pmemCurrentConv(), '她发了朋友圈：「' + (text || '分享了一张图片') .substring(0, 80) + '」', 5);
  saveData();
  hideMomentsEditor();
  renderMoments();
  updateMomentsBadge();
  showToast('已发布 ✅');
}

// AI auto-post moments
var _autoPostInFlight = false, _autoPostFailCount = 0;
// AI 主动朋友圈配图：按内容关键词/时段本地画一张氛围图（canvas→PNG），不烧 API。
function pmomentArtImage(content) {
  try {
    var text = String(content || '');
    var h = new Date().getHours();
    var scene = /雨|淋/.test(text) ? ['🌧️', '#5a7a9a', '#2f4a66']
      : /雪|冷|冬/.test(text) ? ['❄️', '#cfe4f2', '#7aa8c6']
      : /猫|哈基米/.test(text) ? ['🐱', '#f2d8b0', '#c98a5a']
      : /吃|饭|蛋糕|奶茶|咖啡/.test(text) ? ['🍰', '#f6d9c8', '#c97a6a']
      : /海|浪/.test(text) ? ['🌊', '#a8d4e6', '#3a7a9a']
      : /花|樱|春/.test(text) ? ['🌸', '#f6d3e0', '#c97a9a']
      : (h >= 19 || h < 6) ? ['🌙', '#2a3560', '#141c38']
      : ['☀️', '#f6e3b0', '#e0a86a'];
    var c = document.createElement('canvas'); c.width = 600; c.height = 400;
    var x = c.getContext('2d'); if (!x) return null;
    var g = x.createLinearGradient(0, 0, 0, 400);
    g.addColorStop(0, scene[1]); g.addColorStop(1, scene[2]);
    x.fillStyle = g; x.fillRect(0, 0, 600, 400);
    x.fillStyle = 'rgba(255,255,255,.75)';
    for (var i = 0; i < 40; i++) {
      var sx = (i * 137) % 600, sy = (i * 89) % 260;
      x.fillRect(sx, sy, 3, 3);
    }
    x.fillStyle = 'rgba(255,255,255,.28)';
    x.beginPath(); x.ellipse(140, 330, 220, 60, 0, 0, 7); x.fill();
    x.beginPath(); x.ellipse(470, 350, 240, 70, 0, 0, 7); x.fill();
    x.font = '150px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(scene[0], 300, 185);
    return c.toDataURL('image/png');
  } catch (e) { return null; }
}
function autoPostMoment() {
  if (!momentsConfig.autoEnabled || _autoPostInFlight) return;
  if (!apiKey || isSending) return; // no key or chat is sending, skip
  const now = Date.now();
  var interval = Math.max(5, momentsConfig.intervalMinutes || 30) * 60000;
  var backoff = Math.min(4, Math.pow(2, _autoPostFailCount));
  if (now - (momentsConfig.lastAutoAttempt || momentsConfig.lastAutoTime || 0) < interval * backoff) return;
  momentsConfig.lastAutoAttempt = now; // stamp BEFORE the call: silence/failure also backs off
  saveData();
  _autoPostInFlight = true;
  const capAid = activeAgentId;

  // Build a short context from recent chat
  const recentMessages = ptail(messages, pctx('momentsGen')).filter(function(m) { return m.type !== 'gift_sent' && m.type !== 'gift_received'; }).map(m =>
    (m.role === 'user' ? '她' : '你') + '：' + (m.text || (m.type === 'red_packet' ? '[红包]' : ''))
  ).join('\n');

  var agentName = getAgentName();
  const prompt = '你叫' + agentName + '。基于你和她的聊天内容，发一条朋友圈说说你今天的生活或感受。\n要求：15-40字，像真实的朋友圈，语气自然。只说内容，不要加引号或前缀。';

  const body = {
    model: modelName,
    messages: [
      { role: 'system', content: prompt },
      { role: 'user', content: recentMessages || '今天心情不错' },
    ],
    temperature: temperature,
    top_p: topP,
    max_tokens: 100,
  };

  pCompatFetch({
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
    body: JSON.stringify(body),
  })
  .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
  .then(data => {
    _autoPostInFlight = false;
    var reply = (data.choices?.[0]?.message?.content?.trim() || '')
      .replace(/^(朋友圈|说说)[:：]\s*/, '').replace(/^[「"']|[」"']$/g, '').trim().slice(0, 200);
    if (!reply) { _autoPostFailCount++; return; } // silent reply: attempt stamp already backs off
    if (moments.length && moments[moments.length - 1].content === reply) return; // 与上一条重复不发
    _autoPostFailCount = 0;
    if (capAid !== activeAgentId) return; // switched agent mid-flight: don't post into the wrong room
    var _art = pmomentArtImage(reply);
    moments.push({
      id: 'm_' + Date.now() + '_' + Math.random().toString(36).slice(2,6),
      author: 'bres',
      content: reply,
      image: _art,
      time: Date.now(),
      likes: [],
      comments: [],
    });
    if (_art && typeof punlockAchievement === 'function') punlockAchievement('moment_art');
    if (moments.length > 10000) moments = moments.slice(-10000); // 软上限 10000 条
    momentsConfig.lastAutoTime = Date.now();
    saveData();
    momentsUnread++;
    updateMomentsBadge();
    renderMoments();
  })
  .catch(() => { _autoPostInFlight = false; _autoPostFailCount++; });
}

function updateMomentsBadge() {
  const badge = document.getElementById('momentsBadge');
  if (momentsUnread > 0) {
    badge.classList.add('show');
    badge.textContent = '•';
  } else {
    badge.classList.remove('show');
  }
}

// Auto-interact: AI likes/comments on user posts & replies to user comments
// Now supports multi-turn replies up to MAX_REPLY_CHAIN exchanges per post
const MAX_REPLY_CHAIN = 6;
var lastInteractionTime = 0;
var _interactErrorCount = 0;
var _interactInFlight = false, _interactBackoffUntil = 0;

function autoInteractMoments() {
  if (!apiKey || !moments.length || isSending || _interactInFlight) return;
  if (Date.now() < _interactBackoffUntil) return;
  // Throttle: run at most once per 60 seconds (heartbeat ticks every 30s)
  if (Date.now() - lastInteractionTime < 60000) return;

  const now = Date.now();
  var didSomething = false;
  var agentName = getAgentName();

  // Phase 1: Auto-like ONE user post per tick agent hasn't liked yet (no API needed)
  for (const m of moments) {
    if (m.author !== 'user') continue;
    if (now - m.time < 10000) continue; // wait 10s after post
    if (now - m.time > 7 * 86400000) continue; // 只点赞最近 7 天，不翻旧账
    if (!m.likes) m.likes = [];
    if (m.likes.includes(agentName)) continue;
    m.likes.push(agentName);
    didSomething = true;
    break;
  }

  // Phase 2: Find one post that needs an AI interaction (comment or reply)
  var actionTarget = null;
  var actionType = ''; // 'comment_user_post' | 'reply_user_comment'

  // Priority 1: User posts where agent hasn't commented yet
  for (const m of moments) {
    if (m.author !== 'user') continue;
    if (now - m.time < 10000) continue;
    if (now - m.time > 48 * 3600000) continue; // 只评论最近 48 小时的，不逐条补评历史烧 API
    const bresCommented = (m.comments || []).some(c => c.author === agentName);
    if (!bresCommented) {
      actionTarget = m;
      actionType = 'comment_user_post';
      break;
    }
  }

  // Priority 2: Any post (user or bres) where user commented last,
  // agent hasn't replied yet, and reply chain not exhausted
  if (!actionTarget) {
    for (const m of moments) {
      const cmts = m.comments || [];
      if (!cmts.length) continue;
      const lastCmt = cmts[cmts.length - 1];
      if (lastCmt.author === agentName) continue; // already replied
      if (now - lastCmt.time < 10000) continue; // wait 10s after comment
      if (now - lastCmt.time > 7 * 86400000) continue; // 一周前的评论不回了
      // Check reply chain length — cap at MAX_REPLY_CHAIN bres replies per post
      const bresReplyCount = cmts.filter(c => c.author === agentName).length;
      if (bresReplyCount >= MAX_REPLY_CHAIN) continue;
      actionTarget = m;
      actionType = 'reply_user_comment';
      break;
    }
  }

  if (!actionTarget) {
    if (didSomething) { saveData(); renderMoments(); }
    return;
  }

  lastInteractionTime = now;
  _interactInFlight = true;
  const capAid2 = activeAgentId, capTargetId = actionTarget.id;

  // Build prompt — keep it simple, don't confuse the model
  var sysMsg = '';
  var usrMsg = '';
  if (actionType === 'comment_user_post') {
    sysMsg = '你是' + agentName + '。用温柔自然的语气回复朋友圈，8-25字。只回复内容本身，不要加引号或前缀。';
    usrMsg = '她发了朋友圈："' + actionTarget.content + '"\n\n请以' + agentName + '的身份评论：';
  } else {
    const lastCmt = (actionTarget.comments || []).slice(-1)[0];
    sysMsg = '你是' + agentName + '。用温柔自然的语气回复朋友圈评论，8-25字。只回复内容本身，不要加引号或前缀。';
    usrMsg = '你发了："' + actionTarget.content + '"\n她评论："' + lastCmt.text + '"\n\n请以' + agentName + '的身份回复她：';
  }

  pCompatFetch({
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
    body: JSON.stringify({
      model: modelName,
      messages: [
        { role: 'system', content: sysMsg },
        { role: 'user', content: usrMsg },
      ],
      temperature: temperature,
      top_p: topP,
      max_tokens: 200,
      stream: false,
    }),
  })
  .then(r => {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  })
  .then(data => {
    const rawContent = data.choices?.[0]?.message?.content;
    _interactInFlight = false;
    const reply = (rawContent || '').trim();
    if (!reply) { _interactBackoffUntil = Date.now() + 10 * 60000; return; } // silence: back off, don't retry every tick
    if (capAid2 !== activeAgentId) return;
    actionTarget = moments.find(function(m){return m.id===capTargetId});
    if (!actionTarget) return;
    if (!actionTarget.comments) actionTarget.comments = [];
    actionTarget.comments.push({
      id: 'c_' + Date.now() + '_' + Math.random().toString(36).slice(2,6),
      author: agentName,
      text: reply,
      time: Date.now(),
    });
    saveData();
    momentsUnread++;
    updateMomentsBadge();
    _interactErrorCount = 0;
    renderMoments();
  })
  .catch(err => {
    _interactInFlight = false;
    _interactBackoffUntil = Date.now() + Math.min(3600000, 300000 * Math.pow(2, Math.min(3, _interactErrorCount)));
    _interactErrorCount++;
    console.error('autoInteractMoments error:', err.message);
    // Only show toast on first error, then every 5 failures
    if (_interactErrorCount === 1 || _interactErrorCount % 5 === 0) {
      showToast('朋友圈互动失败：' + (err.message || '网络错误') + '（已失败' + _interactErrorCount + '次）');
    }
  });

  if (didSomething && !actionTarget) { saveData(); renderMoments(); }
  else if (didSomething) { saveData(); }
}

// AI auto-cleans own old moments (older than 3 days) — configurable
function autoCleanMoments() {
  if (!momentsConfig.autoCleanEnabled) return;
  const cutoff = Date.now() - 90 * 86400000; // 长期存储：自动清理放长到 90 天
  const before = moments.length;
  moments = moments.filter(m => !(m.author === 'bres' && m.time < cutoff));
  if (moments.length < before) saveData();
}

// AI auto-cleans old memories (older than configured days) — toggleable
function autoCleanMemories() {
  if (!memoryConfig.autoCleanEnabled) return;
  const cutoff = Date.now() - Math.max(memoryConfig.cleanDays || 7, 90) * 86400000; // 镜像清理放长到至少 90 天，宫殿不受影响
  const before = memoryStore.length;
  // Only clean auto-extracted memories (not the 3 core ones)
  const coreKeys = ['名字', '身份信息', '爱好', '喜欢吃的', '重要日期', '健康相关', '生活状态', '性格特点'];
  memoryStore = memoryStore.filter(m => coreKeys.includes(m.key) || m.time >= cutoff);
  if (memoryStore.length < before) saveData();
}

// Unified heartbeat: replaces 4+ scattered setIntervals with one 15-second tick
// Each subsystem uses a "last run" timestamp to decide if it should fire
var _heartbeatId = null;
var _heartbeatLast = {
  fast: 0,    // scheduled messages, status — every 60s
  moments: 0, // autoPost, autoInteract, proactive — every 60s
  redpack: 0, // AI red packet send/claim — every 60s
  cleanup: 0, // autoClean moments + memories — every 5 min
  clock: 0,   // status bar clock — every 30s
};

function startHeartbeat() {
  if (_heartbeatId) return; // already running
  _heartbeatId = setInterval(() => {
    const now = Date.now();
    // Fast tick (60s): scheduled messages + character status
    if (now - _heartbeatLast.fast >= 60000) {
      _heartbeatLast.fast = now;
      checkScheduledMessages();
      updateCharacterStatus();
    }
    // Moments tick (30s): auto post, auto interact, proactive
    if (now - _heartbeatLast.moments >= 30000) {
      _heartbeatLast.moments = now;
      autoPostMoment();
      autoInteractMoments();
      checkProactiveMessage();
      checkSMSProactive();checkProactiveCheck();checkForumProactive();if(typeof checkCottageBackground==='function')checkCottageBackground();
    }
    // Red packet tick (60s)
    if (now - _heartbeatLast.redpack >= 60000) {
      _heartbeatLast.redpack = now;
      maybeAISendRedPacket();
      maybeAIClaimRedPacket();
    }
    // Cleanup tick (5 min)
    if (now - _heartbeatLast.cleanup >= 300000) {
      _heartbeatLast.cleanup = now;
      autoCleanMoments();
      autoCleanMemories();
      saveRoomData(); // Persist moodLog via IDB
    }
    // Clock tick (30s)
    if (now - _heartbeatLast.clock >= 30000) {
      _heartbeatLast.clock = now;
      updateClock();
    }
  }, 15000);
}

function stopHeartbeat() {
  if (_heartbeatId) { clearInterval(_heartbeatId); _heartbeatId = null; }
}

// Proactive messaging: AI 主动找用户（按当前 房间→话题）。
// 开关默认关（state.js 默认 enabled:false），开启会消耗一点 API，设置页已明示。
function checkProactiveMessage() {
  if (!proactiveConfig.enabled || isSending) return;
  if (typeof pgetActive === 'function') {
    var _p = pgetActive();
    if (!_p || !_p.baseUrl || !_p.apiKey) return; // 没配渠道不烧、不报错
  } else if (!apiKey) return;
  var intervalMs = Math.max(30, proactiveConfig.intervalMin || 180) * 60000;
  if (Date.now() - (proactiveConfig.lastProactiveTime || 0) < intervalMs) return;
  const hour = new Date().getHours();
  var qs = (proactiveConfig.quietStart != null ? proactiveConfig.quietStart : 0);
  var qe = (proactiveConfig.quietEnd != null ? proactiveConfig.quietEnd : 6);
  if (qs !== qe && ((qs < qe && hour >= qs && hour < qe) || (qs > qe && (hour >= qs || hour < qe)))) return;
  var reason = '', msgTag = '';
  if (msgCountMorning === 0 && msgCountNight === 0) {
    msgCountMorning = messages.some(m => m.role === 'ai' && m.isProactive === 'morning') ? 1 : -1;
    msgCountNight = messages.some(m => m.role === 'ai' && m.isProactive === 'night') ? 1 : -1;
  }
  if (hour >= 6 && hour <= 9 && msgCountMorning !== 1) {
    reason = '现在是早上，主动跟她打个招呼，开启新的一天，1-2句自然口语';
    msgTag = 'morning';
  } else if (hour >= 21 && hour <= 23 && msgCountNight !== 1) {
    reason = '现在是晚上，主动关心她一下，叮嘱早点休息，1-2句自然口语';
    msgTag = 'night';
  } else {
    const lastMsgTime = messages.length ? messages[messages.length - 1].time : 0;
    if (Date.now() - lastMsgTime < 3 * 3600000) return; // 聊得正热不打扰
    reason = '她有一阵没说话了，主动找她聊一句，可以分享小事或关心近况，1-2句自然口语';
    msgTag = 'idle';
  }
  proactiveConfig.lastProactiveTime = Date.now(); // attempt stamp: failure/silence backs off a full interval
  saveData();
  var capAid3 = activeAgentId, capRid3 = activeRoomId;
  const context = messages.slice(-6)
    .filter(function (m) { return m.type !== 'gift_sent' && m.type !== 'gift_received' && m.text; })
    .map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text }));
  pchatCompletion(
    [{ role: 'system', content: buildSystemPrompt() + '\n【主动消息】' + reason + '。只输出消息本身，不要解释，不要加引号。' }].concat(context),
    { stream: false, temperature: temperature, maxTokens: 120 }
  ).then(function (reply) {
    reply = String(reply || '').trim();
    if (!reply) return;
    if (capAid3 !== activeAgentId || capRid3 !== activeRoomId) return; // don't drop into another topic
    var _pparts = (typeof psplitReplyParts === 'function')
      ? psplitReplyParts(reply, Object.assign({}, (typeof pmultiCfg === 'function' ? pmultiCfg() : {}), { max: 3 }))
      : [reply];
    var _pbase = 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    _pparts.forEach(function (part, pi) {
      setTimeout(function () {
        if (capAid3 !== activeAgentId || capRid3 !== activeRoomId) return;
        var _pm = { id: pi ? _pbase + '_p' + pi : _pbase, role: 'ai', text: part, time: Date.now(), isSticker: false, isProactive: msgTag };
        if (messages.some(function (m) { return m.id === _pm.id; })) return;
        messages.push(_pm);
        saveData();
        if (typeof appendMessageRow === 'function') { appendMessageRow(_pm); scrollChatToBottom(); }
        else renderMessages(false);
      }, pi * ((typeof ppartDelay === 'function') ? ppartDelay(part) : 800));
    });
    if (msgTag === 'morning') msgCountMorning = 1;
    if (msgTag === 'night') msgCountNight = 1;
    setMood(moodValue + 3);
    if (typeof pnotify === 'function') pnotify({ title: '💬 ' + getAgentName() + ' 主动找你', text: reply.slice(0, 60), icon: '💬', sys: true, target: 'phone' });
    if (typeof pmemNote === 'function') pmemNote(pmemCurrentConv(), '我主动给她发了消息：' + reply.slice(0, 60), 4);
  }).catch(function () { /* silent: 下个间隔再试 */ });
}

// ── Transaction recording ────────────────────────────────────────────
function addTransaction(type, amount, description, relatedMsgId) {
  transactions.unshift({
    id: 'txn_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    type: type,        // 'redpacket_in' | 'redpacket_out' | 'checkin' | 'gift_buy' | 'fine' | 'transfer_in' | 'transfer_out'
    amount: amount,    // + for income, - for expense
    balance: balance,   // balance AFTER the change
    description: description,
    relatedMsgId: relatedMsgId || null,
    time: Date.now(),
  });
  saveData();
}

// AI sends red packet occasionally when mood is high
function maybeAISendRedPacket() {
  if (!apiKey || moodValue < 60 || affectionLevel < 2) return;
  if (Math.random() > 0.03) return; // 3% chance per tick to send
  if (messages.some(m => m.type === 'red_packet' && m.role === 'ai' && Date.now() - m.time < 21600000)) return;

  var amount = Math.floor(Math.random() * 15) + 5;
  var agentName = getAgentName();
  var fallbacks = ['一点小心意 💕', '拿去买好吃的 🍰', '今天也要开心呀 ✨', '给你的小惊喜 🎁'];

  var capAid4 = activeAgentId, capRid4 = activeRoomId;
  // Generate persona-appropriate blessing via AI
  var prompt = '你给' + (userProfile.name || '她') + '发了一个小额红包（' + amount + '元）。请用一句15字以内的话作为红包祝福语，必须符合你的角色性格和说话风格。只返回祝福语本身，不要引号不要解释。';
  pCompatFetch({
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
    body: JSON.stringify({
      model: modelName,
      messages: [
        { role: 'system', content: buildSystemPrompt() },
        { role: 'user', content: prompt },
      ],
      temperature: 0.9, max_tokens: 30, stream: false,
    }),
  })
  .then(function(r) { return r.json(); })
  .then(function(data) {
    if (capAid4 !== activeAgentId || capRid4 !== activeRoomId) return;
    var blessing = ((data.choices?.[0]?.message?.content?.trim() || '').replace(/\s+/g, ' ').slice(0, 20)) || fallbacks[Math.floor(Math.random() * fallbacks.length)];
    messages.push({
      id: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2,6),
      role: 'ai', type: 'red_packet',
      redPacketData: { id: 'rp_' + Date.now(), amount: amount, blessing: blessing, opened: false, from: 'bres', to: 'user' },
      time: Date.now(),
    });
    saveData();
    renderMessages(false);
    if (typeof pnotify === 'function') pnotify({ title: '🧧 ' + agentName + ' 给你发了红包', text: blessing, icon: '🧧', sys: true, target: 'phone' });
  })
  .catch(function() {
    if (capAid4 !== activeAgentId || capRid4 !== activeRoomId) return;
    // API failed — use generic fallback
    var blessing = fallbacks[Math.floor(Math.random() * fallbacks.length)];
    messages.push({
      id: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2,6),
      role: 'ai', type: 'red_packet',
      redPacketData: { id: 'rp_' + Date.now(), amount: amount, blessing: blessing, opened: false, from: 'bres', to: 'user' },
      time: Date.now(),
    });
    saveData();
    renderMessages(false);
  });
}

// AI claims red packets sent by user after a short delay
function maybeAIClaimRedPacket() {
  // 领红包是本地动作，不需要 API；旧版要求 apiKey 且超 90 秒静默领取不道谢
  const now = Date.now();
  for (const msg of messages) {
    if (msg.type !== 'red_packet' || msg.role !== 'user') continue;
    if (!msg.redPacketData || msg.redPacketData.opened) continue;
    if (msg.redPacketData.from !== 'user' || msg.redPacketData.to !== 'bres') continue;
    if (now - msg.time < 20000) continue; // 发出 20 秒后再领，像真人看到
    if (Math.random() > 0.5) continue;    // 每分钟心跳约一半概率，通常 1-2 分钟内领
    msg.redPacketData.opened = true;
    msg.redPacketData.claimedAt = now;
    saveData();
    renderMessages(false);
    const thanks = ['谢谢你的红包 🧧💕', '收到啦，真是个惊喜 ✨', '你的心意我收到了 💚', '谢谢你 🥰'];
    showToast(getAgentName() + '已领取你的红包 · ' + thanks[Math.floor(Math.random() * thanks.length)]);
    if (typeof pmemNote === 'function') pmemNote(pmemCurrentConv(), '她给我发了红包（¥' + msg.redPacketData.amount + '），我领了', 4);
    break; // Only claim one per tick
  }
}

// Nudge (拍一拍): double-click bres avatar in chat header
// Uses a click timer to distinguish single-click (agent list) vs double-click (nudge)
var _nudgeClickTimer = null;
function handleAvatarClick() {
  if (_nudgeClickTimer) {
    // Second click within 350ms → double-click → nudge
    clearTimeout(_nudgeClickTimer);
    _nudgeClickTimer = null;
    doNudge();
    return;
  }
  // First click → wait before showing agent list
  _nudgeClickTimer = setTimeout(function() {
    _nudgeClickTimer = null;
    showAgentList();
  }, 350);
}
function doNudge() {
  const avatar = document.getElementById('bresAvatar');
  avatar.classList.remove('nudge-shake');
  void avatar.offsetWidth;
  avatar.classList.add('nudge-shake');
  // Generate cute response based on mood
  var agentName = getAgentName();
  const nudges = moodValue > 70
    ? [agentName + '回头对你温柔一笑 💕', agentName + '轻轻握住了你的手 ✨', agentName + '眼里满是宠溺 🥰']
    : moodValue > 40
    ? [agentName + '抬起头看向你 😊', agentName + '轻声说：我在呢', agentName + '对你微微点头 💚']
    : [agentName + '从沉思中回过神…', agentName + '的眼神有些疲惫，但还是温柔地看向你', agentName + '淡淡地笑了笑'];
  const msg = nudges[Math.floor(Math.random() * nudges.length)];
  showToast('你拍了拍' + agentName + ' · ' + msg);
}

// Message reaction system
var pendingReactionMsgId = null;

function showReactionBar(msgId, event) {
  pendingReactionMsgId = msgId;
  const bar = document.getElementById('reactionBar');
  const rect = event.target.getBoundingClientRect();
  const phoneRect = document.querySelector('.phone').getBoundingClientRect();
  const top = rect.top - phoneRect.top - 36;
  const left = Math.min(rect.left - phoneRect.left, phoneRect.width - 160);
  bar.style.top = top + 'px';
  bar.style.left = Math.max(4, left) + 'px';
  bar.classList.add('show');
  event.stopPropagation();
}

function hideReactionBar() {
  document.getElementById('reactionBar').classList.remove('show');
  pendingReactionMsgId = null;
}

function addReaction(emoji) {
  if (!pendingReactionMsgId) return;
  if (!msgReactions[pendingReactionMsgId]) msgReactions[pendingReactionMsgId] = [];
  const idx = msgReactions[pendingReactionMsgId].indexOf(emoji);
  if (idx > -1) msgReactions[pendingReactionMsgId].splice(idx, 1);
  else msgReactions[pendingReactionMsgId].push(emoji);
  hideReactionBar();
  saveData();
  renderMessages();
}



