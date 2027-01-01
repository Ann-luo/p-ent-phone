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
  const container = document.getElementById('momentsList');
  var feedAnchor=window.__pentKeyboard&&window.__pentKeyboard.capture(container);
  var _mq = (window._momentsQuery || '').trim().toLowerCase();
  var _searchHtml = "<div style=\"padding:8px 12px 0;display:flex;gap:6px\"><button class=\"pent-btn\" style=\"flex:1\" onclick=\"pgroupOpen()\"><!--pi:e0fb6af52a6694-->👥 群聊<!--/pi--></button></div><div style=\"padding:8px 12px\"><input id=\"momentsSearch\" placeholder=\"🔍 搜朋友圈…\" data-pi-placeholder=\"1b8537358a62a6\" value=\"" + pEscAll(window._momentsQuery || '') + '" oninput="window._momentsQuery=this.value;window._momentsShown=30;renderMoments()" style="width:100%;box-sizing:border-box;padding:9px 12px;border:1px solid var(--border-color,#e8e8e8);border-radius:18px;font-size:14px;background:var(--cream-card,#fff);color:var(--ink,#333)"></div>';
  if (!moments.length && !_mq) {
    container.innerHTML = `
      <div class="moments-empty">
        <div class="big-icon">📝</div>
        <div>${pEscAll(getAgentName())}<!--pi:dc470d1df45cfb-->还没有发朋友圈<!--/pi--></div>
        <div style="font-size:12px;margin-top:6px;"><!--pi:6738e75aafc023-->点右上角 📷 发布你的第一条朋友圈<!--/pi--></div>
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
  if (_mq && !_allM.length) html += "<div style=\"text-align:center;padding:28px;color:#999;font-size:14px\"><!--pi:ed99622762eb2e-->没搜到「<!--/pi-->" + pEscAll(window._momentsQuery) + "<!--pi:502de0b0e094d5-->」相关的朋友圈 📭<!--/pi--></div>";
  if (_allM.length > _shownM) html += "<button class=\"pent-btn\" style=\"width:100%;margin:12px 0\" onclick=\"window._momentsShown=(window._momentsShown||30)+30;renderMoments()\"><!--pi:588a86b97bfb8a-->加载更早的朋友圈（还有<!--/pi--> " + (_allM.length - _shownM) + " <!--pi:34265e57698b1a-->条）<!--/pi--></button>";
  var staging=document.createElement('div');staging.innerHTML=_searchHtml+html;
  var prevSearch=document.getElementById('momentsSearch');
  // Keep focused search/comment inputs physically mounted. Move only other
  // cards around the retained one; never detach the active editor.
  var oldCards=new Map();Array.from(container.children).forEach(function(n){if(n.hasAttribute('data-mid'))oldCards.set(n.dataset.mid,n)});
  var desired=Array.from(staging.children);
  var keep=new Set();
  desired=desired.map(function(n,i){
    if(i===1&&prevSearch&&prevSearch.parentNode.parentNode===container){
      if(prevSearch.value!==(window._momentsQuery||''))prevSearch.value=window._momentsQuery||'';
      return prevSearch.parentNode;
    }
    var old=n.dataset.mid&&oldCards.get(n.dataset.mid);
    if(!old)return n;
    if(old.querySelector('.m-comment-input[style*="flex"]')){
      // Keep the existing comment field in its existing parent; refresh only
      // siblings (likes/comments and post metadata).
      var ob=old.querySelector('.m-body'),nb=n.querySelector('.m-body'),form=old.querySelector('.m-comment-input');
      if(ob&&nb&&form){Array.from(ob.children).forEach(function(x){if(x!==form)x.remove()});
        Array.from(nb.children).forEach(function(x){if(!x.classList.contains('m-comment-input'))ob.insertBefore(x,form)});
        form.style.display='flex';return old}
    }
    if(old.innerHTML===n.innerHTML)return old;
    return n;
  });
  desired.forEach(function(n){keep.add(n)});
  Array.from(container.children).forEach(function(n){if(!keep.has(n))n.remove()});
  // Insert missing nodes before a retained sibling, never move retained
  // editor-bearing nodes merely because a new post appeared above them.
  for(var i=desired.length-1;i>=0;i--){var n=desired[i],next=desired[i+1]||null;if(n.parentNode!==container||n.nextSibling!==next){
    if(n.parentNode===container&&(n.querySelector('.m-comment-input[style*="flex"]')||n.contains(prevSearch)))continue;
    container.insertBefore(n,next);
  }}
  if(feedAnchor&&window.__pentKeyboard)window.__pentKeyboard.restore(container,feedAnchor);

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
  return new Date(ts).toLocaleDateString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN');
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
  if (typeof pUndoToast === 'function') pUndoToast(PI18n.t("7015e027e77373"), function () {
    moments.splice(Math.min(idx, moments.length), 0, removed);
    saveData(); renderMoments(); showToast(PI18n.t("e43d9ea9b4e967"));
  }); else showToast(PI18n.t("077a6d37719a0e"));
}

function exportMoments() {
  if (!moments.length) { showToast(PI18n.t("6b66f111beb83f")); return; }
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
  if (file.size > 48 * 1024 * 1024) { showToast(PI18n.t("6b53037abc164f")); input.value = ''; return; }
  var reader = new FileReader();
  reader.onload = function(e) {
    try {
      var data = JSON.parse(e.target.result);
      if (!data.moments || !Array.isArray(data.moments)) throw new Error('格式错误');
      var existIds = new Set(moments.map(function(m) { return m.id; }));
      var newItems = [];
      data.moments.slice(0, 20000).forEach(function(m) {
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
      if (moments.length > 20000) moments = moments.slice(-20000); // 软上限 20000 条
      saveData(); renderMoments(); updateMomentsBadge();
      showToast(PI18n.t("2a9010137d7ba1") + newItems.length + PI18n.t("221b29f0a6b68f") + data.moments.length + PI18n.t("d4e3bc401b6d91"));
    } catch(err) { showToast(PI18n.t("4f9bfc339858b6")); }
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
  if (!text && !pendingMomentImage) { showToast(PI18n.t("f7376d20bff487")); return; }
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
  if (moments.length > 20000) moments = moments.slice(-20000); // 软上限 20000 条
  pendingMomentImage = null;
  removeMomentImage();
  if (typeof pmemNote === 'function') pmemNote(pmemCurrentConv(), '她发了朋友圈：「' + (text || '分享了一张图片') .substring(0, 80) + '」', 5);
  saveData();
  hideMomentsEditor();
  renderMoments();
  updateMomentsBadge();
  showToast(PI18n.t("3f088f703fc1e6"));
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
    if (moments.length > 20000) moments = moments.slice(-20000); // 软上限 20000 条
    momentsConfig.lastAutoTime = Date.now();
    saveData();
    momentsUnread++;
    updateMomentsBadge();
    renderMoments();
  })
  .catch(() => { _autoPostInFlight = false; _autoPostFailCount++; });
}