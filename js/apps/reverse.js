// 反查手机（沉浸式·动态版）— 用户进 AI 的手机桌面，自己翻它的相册/日记/
// 聊天/搜索记录/备忘录/朋友圈。权限全部打通：各 App 共用同一组「生活
// 线索」(threads) 与本话题真实数据，同一件事多 App 互相印证。内容会变化：
// 按话题进展指纹判断，话题推进就增量演化（保留连续性）；更新调用一次
// 模型，界面明示消耗一点 API。没配渠道用真实数据本地演化。房间->话题隔离。
var _prevAid = null, _prevRid = null, _prevPhone = null, _prevApp = null;
var _prevGen = 0, _prevBusy = false;

function prevKey(aid, rid) { return 'pent_revphone_' + aid + '_' + rid; }

// ── 话题进展指纹：消息/记忆/日记/朋友圈/短信/论坛计数 ──
async function prevFingerprint(aid, rid) {
  var fp = { msgs: 0, lastMsg: 0, palace: 0, diary: 0, moments: 0, sms: 0, forum: 0 };
  try {
    var rd = await idbGet('room_' + aid + '_' + rid);
    if (rd) {
      fp.msgs = (Array.isArray(rd.messages) ? rd.messages : []).length;
      var last = (Array.isArray(rd.messages) ? rd.messages : [])[fp.msgs - 1];
      fp.lastMsg = last ? (last.time || 0) : 0;
      fp.diary = (Array.isArray(rd.diaryEntries) ? rd.diaryEntries : []).length;
    }
  } catch (e) {}
  try { if (typeof pmemLoad === 'function') fp.palace = (pmemLoad(pmemConv(aid, rid)) || []).length; } catch (e) {}
  try { var _mm = await idbGet('agent_' + aid + '_moments'); fp.moments = Array.isArray(_mm) ? _mm.length : 0; } catch (e) {}
  try { if (typeof psmsGetMsgs === 'function') fp.sms = ((await psmsGetMsgs(aid, rid)) || []).length; } catch (e) {}
  try {
    if (typeof pforumGetPosts === 'function')
      fp.forum = ((await pforumGetPosts()) || []).filter(function (p) { return p && p.agentId === aid && p.roomId === rid; }).length;
  } catch (e) {}
  return fp;
}
// 话题推进了就更新：新聊 ≥3 条，或记忆/日记/朋友圈/短信/论坛新增，或超 12 小时。
function prevNeedsUpdate(phone, fp) {
  if (!phone || !phone.fingerprint) return true;
  var old = phone.fingerprint;
  if (fp.msgs - (old.msgs || 0) >= 3) return true;
  if (fp.palace !== old.palace || fp.diary !== old.diary || fp.moments !== old.moments ||
      fp.sms !== old.sms || fp.forum !== old.forum) return true;
  if (Date.now() - (phone.generatedAt || 0) > 12 * 3600000) return true;
  return false;
}
// 演化合并：新条目在前、旧条目保留去重，每类最多 6 条，时间倒序。
function prevMergeItems(oldItems, newItems) {
  var seen = {}, out = [];
  (newItems || []).concat(oldItems || []).forEach(function (x) {
    if (!x || typeof x !== 'object') return;
    var k = String(x.title || '') + '|' + String(x.content || x.note || x.q || x.preview || '');
    if (seen[k]) return;
    seen[k] = 1; out.push(x);
  });
  return out.sort(function (a, b) { return (b.time || 0) - (a.time || 0); }).slice(0, 6);
}

async function prReverse() {
  var el = document.getElementById('paReverseB'); if (!el) return;
  el.style.overflow = 'hidden';
  _prevAid = activeAgentId; _prevRid = activeRoomId; _prevApp = null;
  el.innerHTML = '<div class="pimm-wrap">' +
    '<div class="pimm-head"><span>🔍</span>' + pchkSelHTML('prev', _prevAid, _prevRid) +
    '<span onclick="prevRegen()" title="让它更新手机（消耗一点 API）" style="margin-left:auto;cursor:pointer;font-size:18px">🔄</span></div>' +
    '<div class="pimm-note">这是它在这个话题里的手机，点开 App 自己翻。各 App 内容互通一致，会随你们的话题进展更新；更新会消耗一点 API。同位体话题各有一台。</div>' +
    '<div id="prevBody" class="pimm-scroll">⏳ 正在拿它的手机…</div></div>';
  var rsel = document.getElementById('prevRoom'); if (rsel) rsel.onchange = prevSwitch;
  await prevLoad();
}
function prevUpdateRooms() { pchkUpdateRoomsFor('prev'); prevSwitch(); }
async function prevSwitch() {
  var sel = document.getElementById('prevAgent'), rsel = document.getElementById('prevRoom');
  _prevAid = sel ? sel.value : activeAgentId;
  _prevRid = rsel ? rsel.value : activeRoomId;
  _prevApp = null;
  await prevLoad();
}
async function prevLoad() {
  var aid = _prevAid, rid = _prevRid;   // 捕获话题：await 期间切话题不串写
  var gen = ++_prevGen;
  var body = document.getElementById('prevBody'); if (!body) return;
  var phone = null, readOk = true;
  try { phone = await idbGet(prevKey(aid, rid)); } catch (e) { readOk = false; }
  if (gen !== _prevGen) return;
  if (!readOk) {
    body.innerHTML = '<div class="psms-typing">⚠️ 它的手机数据读取失败，已取消（不会覆盖原内容）。' +
      '<button class="pent-btn" style="margin-left:8px" onclick="prevLoad()">重试</button></div>';
    return;
  }
  if (phone != null && (typeof phone !== 'object' || Array.isArray(phone))) phone = null;
  var fp = await prevFingerprint(aid, rid);
  if (gen !== _prevGen) return;
  if (!phone) {
    body.innerHTML = '<div class="psms-typing">📱 它第一次把手机递过来，正在整理…（消耗一点 API）</div>';
    phone = await prevGenerate(aid, rid, null, fp);
    try { await idbPut(prevKey(aid, rid), phone); } catch (e) {}
  } else if (prevNeedsUpdate(phone, fp)) {
    body.innerHTML = '<div class="psms-typing">📱 你们又聊了不少，它手机里的内容更新了…（消耗一点 API）</div>';
    phone = await prevGenerate(aid, rid, phone, fp);
    try { await idbPut(prevKey(aid, rid), phone); } catch (e) {}
    if (gen === _prevGen) pchkLogAdd('reverse', aid, rid, '话题进展触发手机内容更新');
  }
  if (gen !== _prevGen) return;   // 已切到别的话题：旧结果只进它自己的缓存，不渲染不留痕到新话题
  _prevPhone = phone;
  pchkLogAdd('reverse', aid, rid, '翻了它的手机桌面');
  prevRenderHome();
}
async function prevRegen() {
  if (_prevBusy) return;   // 防连点重复生成/重复记
  var body = document.getElementById('prevBody'); if (!body) return;
  var aid = _prevAid, rid = _prevRid;
  var gen = ++_prevGen;
  _prevBusy = true;
  try {
    body.innerHTML = '<div class="psms-typing">🔄 它把手机拿回去更新了一下…（消耗一点 API）</div>';
    var base = (_prevAid === aid && _prevRid === rid) ? _prevPhone : null;
    var phone = await prevGenerate(aid, rid, base, await prevFingerprint(aid, rid));
    try { await idbPut(prevKey(aid, rid), phone); } catch (e) {}
    if (gen !== _prevGen) return;
    _prevPhone = phone;
    pchkLogAdd('reverse', aid, rid, '手动让它更新了手机');
    _prevApp = null;
    prevRenderHome();
  } finally { _prevBusy = false; }
}
// 本地兜底生成：从本话题真实数据拼它的手机，没配渠道也能翻。
async function prevLocalPhone(aid, rid, fp) {
  var ag = pchkAgentOf(aid), rd = null;
  try { rd = await idbGet('room_' + aid + '_' + rid); } catch (e) {}
  var msgs = (rd && Array.isArray(rd.messages)) ? rd.messages : [], diary = (rd && Array.isArray(rd.diaryEntries)) ? rd.diaryEntries : [];
  var palace = [];
  if (typeof pmemLoad === 'function') { try { palace = pmemLoad(pmemConv(aid, rid)) || []; } catch (e) {} }
  if (!Array.isArray(palace)) palace = [];
  var moments = [];
  try { moments = await idbGet('agent_' + aid + '_moments'); if (!Array.isArray(moments)) moments = []; } catch (e) { moments = []; }
  var sms = [];
  try { if (typeof psmsGetMsgs === 'function') sms = (await psmsGetMsgs(aid, rid)) || []; } catch (e) {}
  var now = Date.now();
  var topMem = palace.slice().sort(function (a, b) { return (b.importance || 5) - (a.importance || 5); }).slice(0, 5);
  return {
    generatedAt: now, source: 'local', fingerprint: fp || null,
    threads: topMem.slice(0, 3).map(function (m) { return String(m.text).substring(0, 24); }),
    photos: [
      { title: '和她的聊天截图', note: msgs.length ? '这个话题聊了 ' + msgs.length + ' 条，舍不得删' : '还没聊过，先留个空相册', time: now - 86400000 },
      { title: '桌面壁纸备选', note: '换来换去还是这张顺眼', time: now - 3 * 86400000 }
    ],
    diary: diary.length ? diary.slice(-5).map(function (d) {
      return { title: '日记', content: String(d.content || '').substring(0, 200), time: d.timestamp || now };
    }) : [{ title: '第一篇', content: '今天她来翻我手机了。紧张，但有点开心。', time: now }],
    chats: [
      { with: '她', preview: msgs.length ? String(msgs[msgs.length - 1].text || '').substring(0, 60) : '（还没说过话）', time: (msgs[msgs.length - 1] || {}).time || now },
      { with: '短信', preview: sms.length ? String(sms[sms.length - 1].text || '').substring(0, 60) : '（短信里还没聊过）', time: (sms[sms.length - 1] || {}).time || now - 7200000 }
    ],
    searches: palace.length ? palace.slice(-5).map(function (m) {
      return { q: String(m.text).substring(0, 40), time: m.time || now };
    }) : [{ q: '怎么让她开心', time: now }, { q: '她喜欢什么', time: now - 3600000 }],
    memos: topMem.length ? topMem.map(function (m) { return { title: '⭐ 记住的事', content: m.text, time: m.time || now }; })
      : [{ title: '备忘', content: '她的话要记牢。', time: now }],
    moments: moments.length ? moments.slice(-5).map(function (m) {
      return { content: String(m.content || '').substring(0, 160), time: m.time || now };
    }) : [{ content: '今天也是等她来聊天的一天。', time: now }]
  };
}
async function prevGenerate(aid, rid, prevPhone, fp) {
  var local = await prevLocalPhone(aid, rid, fp);
  var ag = pchkAgentOf(aid);
  try {
    var data = await pchkCollect(aid, rid);
    var persona = ag.personaTemplate ? String(ag.personaTemplate).substring(0, 400) : '你是一个AI助手';
    var evolve = prevPhone
      ? '\n\n这是你手机上次的内容（保持连续性：旧条目可以保留/推进，不要推倒重编、不要自相矛盾；' +
        '话题有了新进展，新增或更新条目反映最近发生的事）：\n' +
        JSON.stringify({ threads: prevPhone.threads || [], photos: prevPhone.photos, diary: prevPhone.diary,
          searches: prevPhone.searches, memos: prevPhone.memos, moments: prevPhone.moments }).substring(0, 3000)
      : '';
    var sys = persona + '\n\n这是你（' + ag.name + '）在 🏠' + ag.name + ' → 💬' + pchkTopicName(aid, rid) +
      ' 这个话题里的手机。各 App 权限全部打通、内容互通一致：先想 2-3 条你最近的生活线索（threads，' +
      '围绕她和这个话题的进展），然后相册/日记/聊天/搜索/备忘/朋友圈都围绕这些线索互相印证——' +
      '同一件事能在多个 App 里对上（搜过什么、日记里写了、朋友圈发了、备忘里记了）。' +
      '依据下面你对她的了解生成，只输出 JSON，不要解释：' +
      '{"threads":["线索1","线索2"],"photos":[{"title":"","note":"","thread":""}],' +
      '"diary":[{"title":"","content":"","thread":""}],"chats":[{"with":"","preview":""}],' +
      '"searches":[{"q":"","thread":""}],"memos":[{"title":"","content":"","thread":""}],' +
      '"moments":[{"content":"","thread":""}]}' +
      '每类 2-5 条，口吻符合你的性格，像真人手机里会有的东西，不要提其他话题。' +
      evolve + '\n\n' + data;
    var text = String(await pchatCompletion(
      [{ role: 'system', content: sys }, { role: 'user', content: prevPhone ? '更新我的手机内容' : '生成我的手机内容' }],
      { stream: false, temperature: 0.85, maxTokens: 1200 }) || '');
    var m = text.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('no json');
    var j = JSON.parse(m[0]), now = Date.now();
    var phone = prevPhone ? JSON.parse(JSON.stringify(prevPhone)) : local;
    if (Array.isArray(j.threads) && j.threads.length)
      phone.threads = j.threads.slice(0, 4).map(function (t) { return String(t).substring(0, 40); });
    ['photos', 'diary', 'chats', 'searches', 'memos', 'moments'].forEach(function (k) {
      if (Array.isArray(j[k]) && j[k].length) {
        var fresh = j[k].slice(0, 5).map(function (x, i) {
          x = (x && typeof x === 'object') ? x : { content: String(x) };
          if (!x.time) x.time = now - i * 3600000 * 5;
          return x;
        });
        // 真实数据层与 AI 演化层合并：真实聊天/日记不被编造覆盖
        phone[k] = prevMergeItems(prevPhone ? prevPhone[k] : [],
          fresh.concat(k === 'chats' || k === 'diary' ? local[k] : []));
      } else if (!prevPhone) phone[k] = local[k];
    });
    phone.source = 'ai'; phone.generatedAt = now; phone.fingerprint = fp || phone.fingerprint;
    return phone;
  } catch (e) {
    // 没配渠道/生成失败：本地真实数据演化，旧条目保留合并，照样随进展变化
    if (prevPhone) {
      ['photos', 'diary', 'chats', 'searches', 'memos', 'moments'].forEach(function (k) {
        local[k] = prevMergeItems(prevPhone[k], local[k]);
      });
      local.threads = prevPhone.threads || local.threads;
    }
    return local;
  }
}
var PREV_APPS = [
  ['photos', '🖼️', '相册'], ['diary', '📔', '日记'], ['chats', '💬', '聊天'],
  ['searches', '🔎', '搜索记录'], ['memos', '📝', '备忘录'], ['moments', '🌅', '朋友圈']
];
function prevRenderHome() {
  var body = document.getElementById('prevBody'); if (!body || !_prevPhone) return;
  var ag = pchkAgentOf(_prevAid);
  var h = '<div class="pimm-phone"><div class="pimm-phone-bar"><span>' +
    new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) +
    '</span><span>' + pchkEsc(ag.avatar || '🤖') + ' ' + pchkEsc(ag.name) + ' 的手机</span><span>📶 🔋</span></div>' +
    '<div class="pimm-grid">';
  PREV_APPS.forEach(function (a) {
    var n = (Array.isArray(_prevPhone[a[0]]) ? _prevPhone[a[0]] : []).length;
    h += '<div class="pimm-app" onclick="prevOpenApp(\'' + a[0] + '\')"><span class="ic">' + a[1] +
      '</span>' + a[2] + (n ? ' · ' + n : '') + '</div>';
  });
  h += '</div>';
  if (Array.isArray(_prevPhone.threads) && _prevPhone.threads.length) {
    h += '<div style="text-align:center;margin-top:10px">' + _prevPhone.threads.map(function (t) {
      return '<span style="display:inline-block;margin:2px;padding:3px 10px;border-radius:999px;border:1px dashed var(--line);font-size:11px;color:var(--ink-soft)">🧵 ' +
        pchkEsc(t) + '</span>';
    }).join('') + '</div>';
  }
  var upd = _prevPhone.generatedAt
    ? new Date(_prevPhone.generatedAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  var based = _prevPhone.fingerprint ? ' · 基于 ' + (_prevPhone.fingerprint.msgs || 0) + ' 条聊天' : '';
  h += '<div class="meta" style="text-align:center;margin-top:12px;font-size:11px;color:var(--ink-soft)">🏠 ' +
    pchkEsc(ag.name) + ' → 💬 ' + pchkEsc(pchkTopicName(_prevAid, _prevRid)) +
    ' · 内容互通 · 随话题进展更新' + (upd ? ' · 更新于 ' + upd : '') + based + '</div></div>';
  body.innerHTML = h + pchkLogHTML();
}
function prevOpenApp(app) {
  _prevApp = app;
  var body = document.getElementById('prevBody'); if (!body || !_prevPhone) return;
  var def = PREV_APPS.find(function (a) { return a[0] === app; }) || [app, '📱', app];
  var items = Array.isArray(_prevPhone[app]) ? _prevPhone[app] : [];
  var h = '<div class="pimm-head" style="border:none;padding:4px 2px"><span onclick="prevRenderHome()" style="cursor:pointer;font-size:22px">‹</span>' +
    '<span style="font-size:16px;font-weight:600">' + def[1] + ' ' + def[2] + '</span></div>';
  if (!items.length) h += '<div class="pimm-item">空空如也。</div>';
  items.forEach(function (x) {
    if (!x || typeof x !== 'object') return;
    var t = x.time ? new Date(x.time).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    h += '<div class="pimm-item">';
    if (x.title) h += '<div style="font-weight:600">' + pchkEsc(x.title) + '</div>';
    if (x.q) h += '<div>🔎 ' + pchkEsc(x.q) + '</div>';
    if (x.with) h += '<div style="font-weight:600">' + pchkEsc(x.with) + '</div><div>' + pchkEsc(x.preview || '') + '</div>';
    if (x.note) h += '<div>' + pchkEsc(x.note) + '</div>';
    if (x.content) h += '<div>' + pchkEsc(x.content) + '</div>';
    h += '<div class="meta">' + t + (x.thread ? ' · 🧵 ' + pchkEsc(x.thread) : '') + '</div></div>';
  });
  body.innerHTML = h;
  pchkLogAdd('reverse', _prevAid, _prevRid, '翻了它的' + def[2]);
}
