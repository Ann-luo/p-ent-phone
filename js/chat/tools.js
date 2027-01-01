// ===== js/chat/tools.js — 表情/总结/Todo =====
// 阶段1拆分: 原 index.html 内联脚本第 2711-3090 行, 顺序与全局作用域不变。
// ====================================================================
//  Emoji & UI toggles
// ====================================================================
function toggleEmoji(ev) {
  if (ev && ev.preventDefault) ev.preventDefault();
  document.getElementById('plusMenu').classList.remove('show');
  document.getElementById('emojiPanel').classList.toggle('show');
  // 只弹/收表情面板: 不 focus 输入框, 并 blur 收键盘去光标; 想打字用户自己点输入框
  var inp = document.getElementById('msgInput');
  if (inp && document.activeElement === inp) inp.blur();
  if (ev && ev.currentTarget && ev.currentTarget.blur) ev.currentTarget.blur();
}



// ====================================================================
//  AI Summary
// ====================================================================
async function summarizeChat() {
  hidePlusMenu();
  if (!apiKey) { showToast(PI18n.t("1f3d826c1cc642")); return; }
  if (messages.length < 5) { showToast(PI18n.t("fd744c7605c6b5")); return; }
  var agentName = getAgentName();
  var _sumTopic = (typeof currentTopic === 'function') ? currentTopic() : null;
  showToast(agentName + PI18n.t("8f25eb0984f224"));
  const recent = messages.slice(-40).filter(function(m) {
    return m.type !== 'gift_sent' && m.type !== 'gift_received' && !m.offline &&
      !m.excludeFromContext && ((m.text || '').trim() || m.type === 'voice' || m.type === 'red_packet');
  }).map(m =>
    (m.role === 'user' ? (userProfile.name || '她') : agentName) + '：' + (m.text || (m.type === 'voice' ? '[语音]' : (m.type === 'red_packet' ? '[红包]' : '')))
  ).join('\n');
  try {
    const resp = await pCompatFetch({
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
      body: JSON.stringify({
        model: modelName,
        messages: [
          { role: 'system', content: '你是' + agentName + '。请用温柔的语气，用2-3句话总结你和她的近期聊天内容，提到关键话题和她的状态。用第一人称"我"。' },
          { role: 'user', content: '最近的聊天记录：\n' + recent },
        ],
        temperature: 0.7, max_tokens: 150, stream: false,
      }),
    });
    const data = await resp.json();
    const reply = data.choices?.[0]?.message?.content?.trim();
    if (reply) {
      const summaryMsg = {
        id: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        role: 'ai',
        text: '📋 **聊天摘要**\n' + reply,
        time: Date.now(),
        isSticker: false,
      };
      var _here = !_sumTopic || (_sumTopic.agentId === activeAgentId && _sumTopic.roomId === activeRoomId);
      if (_here) {
        messages.push(summaryMsg);
        saveData();
        renderMessages();
      } else if (typeof mutateRoomData === 'function') {
        // 已切走：摘要落回原话题，不串进新话题
        await mutateRoomData(_sumTopic.agentId, _sumTopic.roomId, function (data) {
          var list = data ? (Array.isArray(data.messages) ? data.messages : (data.messages = [])) : messages;
          if (!list.some(function (m) { return m.id === summaryMsg.id; })) list.push(summaryMsg);
        });
      }
    }
  } catch(e) { showToast(PI18n.t("0d9c0a29d10914")); }
}



// ====================================================================
//  Todo System
// ====================================================================
function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function ptodoSort(arr) {
  // 未完成在前（星标优先、到期早优先），已完成沉底（最近完成在前）
  return (arr || []).slice().sort(function (a, b) {
    if (!!a.done !== !!b.done) return a.done ? 1 : -1;
    if (a.done) return (b.completedAt || 0) - (a.completedAt || 0);
    if (!!a.priority !== !!b.priority) return a.priority ? -1 : 1;
    var da = a.due || '9999-12-31', db = b.due || '9999-12-31';
    if (da !== db) return da < db ? -1 : 1;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
}
window.ptodoSort = ptodoSort;
function ptodoSetFilter(f) { window._todoFilter = ['all','open','done'].indexOf(f)>=0 ? f : 'all'; renderTodoPage(); }
window.ptodoSetFilter = ptodoSetFilter;
function ptodoEmptyHTML(filter, count) {
  var copy = filter === 'done' ? ['还没有已完成的待办','完成一条待办后，它会显示在这里。','shield']
    : filter === 'open' ? (count ? ['未完成的都做完啦','可以休息一下，也可以添加新的待办。','star'] : ['没有未完成的待办','添加一条待办，就能在这里管理进度。','clock'])
    : ['还没有待办事项','添加待办后，可按完成状态筛选。','note'];
  var icon=typeof PUI!=='undefined'&&PUI.icon?PUI.icon(copy[2],{cls:'af-todo-empty-icon'}):'✧';
  return '<div class="todo-empty af-todo-empty"><div class="big-icon" aria-hidden="true">'+icon+'</div><div class="empty-title">' +PI18n.s(copy[0])+'</div><div class="empty-hint">' +PI18n.s(copy[1])+'</div></div>';
}
function renderTodoPage() {
  var list = document.getElementById('todoList');
  if (!list) return;
  var _tf = window._todoFilter || 'all';
  var _chips = "<div class=\"af-todo-filters\" role=\"group\" aria-label=\"待办筛选\" data-pi-aria-label=\"d7a7a50db3a88d\">"
    + [['all','全部'],['open','未完成'],['done','已完成']].map(function (o) {
        var on = _tf === o[0];
        var count=o[0]==='all'?todos.length:todos.filter(function(t){return o[0]==='done'?!!t.done:!t.done}).length;
        return '<button type="button" aria-pressed="' + on + '" onclick="ptodoSetFilter(\'' + o[0] + '\')">' + PI18n.s(o[1]) + '<small>' + count + '</small></button>';
      }).join('') + '</div>';
  if (!todos.length) {
    list.innerHTML = _chips + ptodoEmptyHTML(_tf,0);
  } else {
    var _today = new Date(); var _todayStr = _today.getFullYear() + '-' + String(_today.getMonth()+1).padStart(2,'0') + '-' + String(_today.getDate()).padStart(2,'0');
    var _view = ptodoSort(todos).filter(function (t) { return _tf === 'all' || (_tf === 'done' ? t.done : !t.done); });
    var html = _chips;
    if (!_view.length) html += ptodoEmptyHTML(_tf,todos.length);
    for (var i = 0; i < _view.length; i++) {
      var t = _view[i];
      var _due = '';
      if (t.due && !t.done) {
        var _over = t.due < _todayStr, _isToday = t.due === _todayStr;
        _due = '<span style="font-size:11px;padding:1px 7px;border-radius:10px;white-space:nowrap;'
          + (_over ? 'background:#ffe3e3;color:#d33' : _isToday ? 'background:#fff0d6;color:#c77d00' : 'background:#eef4ff;color:#576b95')
          + '">' + (_over ? PI18n.t("1c0d19a02a5c58") : _isToday ? PI18n.t("497603f8f5cf96") : '📅 ') + escapeHtml(t.due.slice(5)) + '</span>';
      }
      html += '<div class="todo-item' + (t.done ? ' done' : '') + '" data-todo-id="' + escapeHtml(String(t.id == null ? '' : t.id)) + '">'
        + '<div class="todo-check' + (t.done ? ' checked' : '') + '" data-todo-act="toggle"></div>'
        + "<span class=\"todo-text\" data-todo-act=\"edit\" title=\"点文字编辑\" style=\"flex:1;cursor:pointer\" data-pi-title=\"52e2b66ff99a7a\">" + escapeHtml(t.text) + '</span>'
        + _due
        + "<span data-todo-act=\"priority\" title=\"星标优先\" data-pi-title=\"2b3ddc53e9452e\" style=\"cursor:pointer;padding:2px;opacity:" + (t.priority ? '1' : '.3') + '">⭐</span>'
        + '<span class="todo-source" title="' + (t.source === 'ai' ? 'AI 添加' : '手动添加') + '">' + (t.source === 'ai' ? '🤖' : '👤') + '</span>'
        + '<button class="todo-delete" data-todo-act="delete">✕</button>'
        + '</div>';
    }
    list.innerHTML = html;
    // id 可能来自导入备份：不用内联 onclick 拼 id，统一事件委托
    list.querySelectorAll('[data-todo-act]').forEach(function (el) {
      el.addEventListener('click', function (ev) {
        var row = el.closest('[data-todo-id]');
        if (!row) return;
        var tid = row.getAttribute('data-todo-id');
        var act = el.getAttribute('data-todo-act');
        if (act === 'delete') { ev.stopPropagation(); deleteTodo(tid); }
        else if (act === 'priority') { ev.stopPropagation(); ptodoTogglePriority(tid); }
        else if (act === 'edit') { ev.stopPropagation(); ptodoEdit(tid); }
        else toggleTodo(tid);
      });
    });
  }
  updateTodoStats();
}

function updateTodoStats() {
  var total = todos.length;
  var done = todos.filter(function(t) { return t.done; }).length;
  var pct = total > 0 ? Math.round((done / total) * 100) : 0;
  var fill = document.getElementById('todoProgressFill');
  var text = document.getElementById('todoStatsText');
  if (fill) fill.style.width = pct + '%';
  if (text) {
    var _now = new Date(); var _ts = _now.getFullYear() + '-' + String(_now.getMonth()+1).padStart(2,'0') + '-' + String(_now.getDate()).padStart(2,'0');
    var _over = todos.filter(function (t) { return !t.done && t.due && t.due < _ts; }).length;
    text.textContent = done + '/' + total + (done === total && total > 0 ? ' 🎉' : '') + (_over ? PI18n.t("ea8ccfed99d566") + _over : '');
  }
}

function addTodo(text, opts) {
  opts = opts || {};
  var input = document.getElementById('todoAddInput');
  var todoText = (text || (input ? input.value.trim() : '')).trim().slice(0, 200);
  if (!todoText) return null;
  if (todos.length >= 1000) { showToast(PI18n.t("3d4c9701367643")); return null; }
  var _dueEl = document.getElementById('todoDueInput');
  var _due = (!text && _dueEl && /^\d{4}-\d{2}-\d{2}$/.test(_dueEl.value)) ? _dueEl.value : '';
  if (input) input.value = '';
  if (_dueEl) _dueEl.value = '';
  // Check duplicate
  for (var i = 0; i < todos.length; i++) {
    if (todos[i].text.toLowerCase() === todoText.toLowerCase() && !todos[i].done) {
      if (!opts.silent) showToast(PI18n.t("a82fdca745c1d3"));
      return todos[i];
    }
  }
  todos.unshift({
    id: 'todo_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    text: todoText,
    done: false,
    createdAt: Date.now(),
    source: opts.source || (text ? 'ai' : 'user'),
    completedAt: null,
    due: _due || '',
    priority: false,
  });
  saveData();
  renderTodoPage();
  if (text && !opts.silent) {
    showToast(PI18n.t("9f2959ededc67d") + todoText + ' ✅');
  }
  return todos[0];
}

function toggleTodo(todoId) {
  var newDoneState = false;
  for (var i = 0; i < todos.length; i++) {
    if (todos[i].id === todoId) {
      todos[i].done = !todos[i].done;
      todos[i].completedAt = todos[i].done ? Date.now() : null;
      newDoneState = todos[i].done;
      break;
    }
  }
  saveData();
  // Efficient update: just toggle CSS classes on the DOM element
  var item = document.querySelector('[data-todo-id="' + todoId + '"]');
  if (item) {
    var check = item.querySelector('.todo-check');
    if (newDoneState) {
      item.classList.add('done');
      if (check) check.classList.add('checked');
    } else {
      item.classList.remove('done');
      if (check) check.classList.remove('checked');
    }
  }
  updateTodoStats();
  // Check if all done
  var allDone = todos.length > 0 && todos.every(function(t) { return t.done; });
  if (allDone) {
    setTimeout(function() { showToast(PI18n.t("2db8742e48e8a7")); }, 300);
    if (typeof pmemNote === 'function') pmemNote(pmemCurrentConv(), '她把待办清单全部完成了', 4);
  }
}

function ptodoTogglePriority(todoId) {
  var t = todos.find(function (x) { return x.id === todoId; });
  if (!t) return;
  t.priority = !t.priority;
  saveData(); renderTodoPage();
}
function ptodoEdit(todoId) {
  var t = todos.find(function (x) { return x.id === todoId; });
  if (!t) return;
  var nt = prompt(PI18n.t("81671ed5e0c69a"), t.text + (t.due ? ' ' + t.due : ''));
  if (nt == null) return;
  nt = nt.trim();
  if (!nt) { showToast(PI18n.t("6e453aa6e57a07")); return; }
  var m = nt.match(/\s(\d{4}-\d{2}-\d{2})$/);
  if (m) { t.due = m[1]; nt = nt.slice(0, m.index).trim(); }
  if (!nt) { showToast(PI18n.t("6e453aa6e57a07")); return; }
  t.text = nt.slice(0, 200);
  saveData(); renderTodoPage(); showToast(PI18n.t("cf52a8b88efdc6"));
}
window.ptodoTogglePriority = ptodoTogglePriority; window.ptodoEdit = ptodoEdit;
function deleteTodo(todoId) {
  var idx = todos.findIndex(function (t) { return t.id === todoId; });
  if (idx < 0) return;
  var removed = todos[idx];
  todos.splice(idx, 1);
  saveData();
  renderTodoPage();
  if (typeof pUndoToast === 'function') pUndoToast(PI18n.t("7ea98484a6a0ed"), function () {
    todos.splice(Math.min(idx, todos.length), 0, removed);
    saveData(); renderTodoPage(); showToast(PI18n.t("e43d9ea9b4e967"));
  });
}

function clearDoneTodos() {
  var removed = todos.filter(function(t) { return t.done; });
  if (!removed.length) { showToast(PI18n.t("75689a06d1fc5f")); return; }
  todos = todos.filter(function(t) { return !t.done; });
  saveData();
  renderTodoPage();
  if (typeof pUndoToast === 'function') pUndoToast(PI18n.t("6a31904e490091") + removed.length + PI18n.t("2a052cf3ddae34"), function () {
    todos = todos.concat(removed);
    saveData(); renderTodoPage(); showToast(PI18n.t("e43d9ea9b4e967"));
  }); else showToast(PI18n.t("4b56efdccecfe8"));
}

function exportTodos() {
  if (!todos.length) { showToast(PI18n.t("51b4a88f0ff393")); return; }
  var data = { exportTime: new Date().toISOString(), version: 1, roomId: activeRoomId, agentId: activeAgentId, todos: todos };
  var json = JSON.stringify(data, null, 2);
  saveFileToDevice('待办清单_' + new Date().toISOString().slice(0,10) + '.json', json, 'application/json;charset=utf-8');
}
function importTodos(input) {
  var file = input.files && input.files[0]; if (!file) return;
  if (file.size > 2 * 1024 * 1024) { showToast(PI18n.t("bc818255c7455f")); input.value = ''; return; }
  var reader = new FileReader();
  reader.onerror = function() { showToast(PI18n.t("d43ac1c2d5ea6e")); };
  reader.onload = function(e) {
    try {
      var data = JSON.parse(e.target.result);
      if (!data || typeof data !== 'object' || !Array.isArray(data.todos)) throw new Error('格式错误');
      if (data.todos.length > 2000) throw new Error('条目过多');
      // schema 白名单：只收 id/text/done/时间等已知字段，文本截长
      var clean = [];
      for (var i = 0; i < data.todos.length; i++) {
        var t = data.todos[i];
        if (!t || typeof t !== 'object' || typeof t.text !== 'string' || !t.text.trim()) continue;
        clean.push({
          id: (typeof t.id === 'string' && t.id.length <= 80) ? t.id
            : 'todo_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
          text: t.text.slice(0, 500),
          done: !!t.done,
          createdAt: (typeof t.createdAt === 'number' && isFinite(t.createdAt)) ? t.createdAt : Date.now(),
          source: t.source === 'ai' ? 'ai' : 'user',
          completedAt: (typeof t.completedAt === 'number' && isFinite(t.completedAt)) ? t.completedAt : null,
          due: (typeof t.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.due)) ? t.due : '',
          priority: !!t.priority,
        });
      }
      var existIds = new Set(todos.map(function(t) { return t.id; }));
      var newItems = clean.filter(function(t) { return !existIds.has(t.id); });
      todos = todos.concat(newItems).slice(0, 1000);
      saveData(); renderTodoPage();
      showToast(PI18n.t("2a9010137d7ba1") + newItems.length + PI18n.t("221847635c9c2a") + clean.length + PI18n.t("cb9590a7cb0d93"));
    } catch(err) { showToast(PI18n.t("4f9bfc339858b6")); }
  };
  reader.readAsText(file); input.value = '';
}

// ── Parse AI markers in reply text ──────────────────────────────────
// ── Parse wallet markers: [FINE]amount|reason[/FINE], [TRANSFER]amount|reason[/TRANSFER], [GIFT]id[/GIFT]
function parseWalletMarkers(text) {
  if (!text) return { cleanText: text, fine: null, transfer: null, gift: null };
  var fine = null, transfer = null, gift = null;

  var fineRegex = /\[FINE\]([\s\S]*?)\[\/FINE\]/i;
  var fineMatch = fineRegex.exec(text);
  if (fineMatch) {
    var parts = fineMatch[1].split('|');
    var famount = parseInt(parts[0]);
    var freason = (parts[1] || '').trim();
    if (!isNaN(famount) && famount > 0 && famount <= 10) {
      fine = { amount: famount, reason: (freason || '罚款').slice(0, 20) };
    }
    text = text.replace(/\[FINE\][\s\S]*?\[\/FINE\]/gi, ''); // 重复标记全剥，只执行第一个
  }

  var transRegex = /\[TRANSFER\]([\s\S]*?)\[\/TRANSFER\]/i;
  var transMatch = transRegex.exec(text);
  if (transMatch) {
    var tparts = transMatch[1].split('|');
    var tamount = parseInt(tparts[0]);
    var treason = (tparts[1] || '').trim();
    if (!isNaN(tamount) && tamount > 0 && tamount <= 15) {
      transfer = { amount: tamount, reason: (treason || '转账').slice(0, 20) };
    }
    text = text.replace(/\[TRANSFER\][\s\S]*?\[\/TRANSFER\]/gi, '');
  }

  var giftRegex = /\[GIFT\]([\s\S]*?)\[\/GIFT\]/i;
  var giftMatch = giftRegex.exec(text);
  if (giftMatch) {
    gift = giftMatch[1].trim();
    if (!/^[a-z0-9_-]{1,30}$/i.test(gift)) gift = null;
    text = text.replace(/\[GIFT\][\s\S]*?\[\/GIFT\]/gi, '');
  }

  text = text.replace(/\n{3,}/g, '\n\n').trim();
  return { cleanText: text, fine: fine, transfer: transfer, gift: gift };
}

// topic 给定时（在途回复）：副作用落回原话题——余额是角色级、账单是房间级，
// 用户已切到别的角色/房间时绝不能动当前全局 balance/transactions。
async function executeWalletMarkers(fine, transfer, topic) {
  var today = new Date().toLocaleDateString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN');
  var here = !topic || (topic.agentId === activeAgentId && topic.roomId === activeRoomId);
  if (here) {
    var todayFines = transactions.filter(function(t) { return t.type === 'fine' && new Date(t.time).toLocaleDateString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN') === today; }).length;
    var todayTransfers = transactions.filter(function(t) { return t.type === 'transfer_in' && new Date(t.time).toLocaleDateString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN') === today; }).length;
    if (fine && todayFines > 0) fine = null;
    if (transfer && todayTransfers > 0) transfer = null;
    if (!fine && !transfer) return;
    var msgs = [];
    var agentName = getAgentName();
    if (fine) {
      balance = Math.max(0, balance - fine.amount);
      addTransaction('fine', -fine.amount, agentName + '罚款：' + fine.reason, null);
      msgs.push(agentName + '罚款 ¥' + fine.amount + ' 💸');
    }
    if (transfer) {
      balance += transfer.amount;
      addTransaction('transfer_in', transfer.amount, agentName + '转账：' + transfer.reason, null);
      msgs.push(agentName + '转账 ¥' + transfer.amount + ' 💰');
    }
    saveData();
    if (msgs.length) showToast(msgs.join('，'));
    return;
  }
  // 已切走：读原房间账单做日限校验，再改原角色余额 + 原房间账单
  try {
    var ag = (agents || []).find(function (a) { return a.id === topic.agentId; });
    var name = (ag && ag.name) || 'AI';
    var applied = [];
    await mutateRoomData(topic.agentId, topic.roomId, function (data) {
      var txns = data ? (Array.isArray(data.transactions) ? data.transactions : (data.transactions = [])) : transactions;
      var f = fine, tr = transfer;
      if (f && txns.some(function (t) { return t.type === 'fine' && new Date(t.time).toLocaleDateString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN') === today; })) f = null;
      if (tr && txns.some(function (t) { return t.type === 'transfer_in' && new Date(t.time).toLocaleDateString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN') === today; })) tr = null;
      if (f) applied.push({ type: 'fine', amount: -f.amount, desc: name + '罚款：' + f.reason });
      if (tr) applied.push({ type: 'transfer_in', amount: tr.amount, desc: name + '转账：' + tr.reason });
      // 余额稍后单独落盘，账单先占位（balance 字段随后修正不了也只是展示值）
      applied.forEach(function (a) {
        txns.unshift({
          id: 'txn_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          type: a.type, amount: a.amount, balance: null,
          description: a.desc, relatedMsgId: null, time: Date.now(),
        });
      });
    });
    if (!applied.length) return;
    var delta = applied.reduce(function (sum, a) { return sum + a.amount; }, 0);
    var balKey = agentKey('balance', topic.agentId);
    var cur = await idbGet(balKey);
    var next = Math.max(0, (typeof cur === 'number' ? cur : 1000) + delta);
    await idbPut(balKey, next);
  } catch (e) { /* 落回失败不打扰当前话题 */ }
}

async function executeGiftMarker(giftId, topic) {
  var gift = GIFT_CATALOG.find(function(g) { return g.id === giftId; });
  if (!gift) return;
  var today = new Date().toLocaleDateString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN');
  var here = !topic || (topic.agentId === activeAgentId && topic.roomId === activeRoomId);
  var cardMsg = {
    id: 'gift_recv_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    role: 'system',
    type: 'gift_received',
    text: gift.icon + ' ' + gift.name,
    time: Date.now(),
    giftIcon: gift.icon,
    giftName: gift.name,
    giftId: giftId,
  };
  if (here) {
    if (!_aiGiftLog) _aiGiftLog = { date: today, count: 0 };
    if (_aiGiftLog.date !== today) _aiGiftLog = { date: today, count: 0 };
    if (_aiGiftLog.count >= 2) return;
    _aiGiftLog.count++;
    try { idbPut(roomKey() + '_aiGift', _aiGiftLog); } catch(e) {}
    var existing = giftInventory.find(function(gi) { return gi.giftId === giftId; });
    if (existing) existing.qty++; else giftInventory.push({ giftId: gift.id, name: gift.name, icon: gift.icon, qty: 1 });
    messages.push(cardMsg);
    saveData();
    appendMessageRow(cardMsg);
    scrollChatToBottom();
    return;
  }
  // 已切走：日计数/背包/卡片全部落回原话题
  try {
    var logKey = roomKey(topic.agentId, topic.roomId) + '_aiGift';
    var log = await idbGet(logKey);
    if (!log || log.date !== today) log = { date: today, count: 0 };
    if (log.count >= 2) return;
    log.count++;
    await idbPut(logKey, log);
    await mutateRoomData(topic.agentId, topic.roomId, function (data) {
      var inv = data ? (Array.isArray(data.giftInventory) ? data.giftInventory : (data.giftInventory = [])) : giftInventory;
      var ex = inv.find(function (gi) { return gi.giftId === giftId; });
      if (ex) ex.qty++; else inv.push({ giftId: gift.id, name: gift.name, icon: gift.icon, qty: 1 });
      var list = data ? (Array.isArray(data.messages) ? data.messages : (data.messages = [])) : messages;
      if (!list.some(function (m) { return m.id === cardMsg.id; })) list.push(cardMsg);
    });
  } catch (e) {}
}

// Supports: [TODO]text[/TODO] — add todo
//           [TODO_DONE]text[/TODO_DONE] — mark todo as done
function parseTodoMarkers(text) {
  if (!text) return { cleanText: text, added: [], done: [] };
  var added = [];
  var done = [];

  // Parse [TODO_DONE] first (longer tag)
  var doneRegex = /\[TODO_DONE\]([\s\S]*?)\[\/TODO_DONE\]/gi;
  var doneMatch;
  while ((doneMatch = doneRegex.exec(text)) !== null) {
    var item = doneMatch[1].trim();
    if (item) done.push(item);
  }
  text = text.replace(/\[TODO_DONE\][\s\S]*?\[\/TODO_DONE\]/gi, '');

  // Parse [TODO]
  var addRegex = /\[TODO\]([\s\S]*?)\[\/TODO\]/gi;
  var addMatch;
  while ((addMatch = addRegex.exec(text)) !== null) {
    var item = addMatch[1].trim();
    if (item) added.push(item);
  }
  text = text.replace(/\[TODO\][\s\S]*?\[\/TODO\]/gi, '');

  // Clean up extra whitespace from removed markers
  text = text.replace(/\n{3,}/g, '\n\n').trim();

  return { cleanText: text, added: added, done: done };
}

// ── Execute todo marker actions ─────────────────────────────────────
function executeTodoMarkers(added, done) {
  added = (added || []).map(function (x) { return String(x).slice(0, 100); }).slice(0, 5); // 单次最多加 5 条防刷
  done = (done || []).slice(0, 10);
  var changed = false;
  // Add new todos
  for (var i = 0; i < added.length; i++) {
    // Check duplicate
    var isDup = false;
    for (var j = 0; j < todos.length; j++) {
      if (todos[j].text === added[i] && !todos[j].done) { isDup = true; break; }
    }
    if (!isDup) {
      todos.unshift({
        id: 'todo_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        text: added[i],
        done: false,
        createdAt: Date.now(),
        source: 'ai',
        completedAt: null,
      });
      changed = true;
    }
  }
  // Mark todos as done
  for (var j = 0; j < done.length; j++) {
    for (var k = 0; k < todos.length; k++) {
      if (todos[k].text === done[j] || todos[k].text.indexOf(done[j]) !== -1) {
        if (!todos[k].done) { todos[k].done = true; todos[k].completedAt = Date.now(); changed = true; }
        break;
      }
    }
  }
  if (changed) {
    saveData();
    // Re-render todo page if active
    if (document.getElementById('pageTodo') && document.getElementById('pageTodo').classList.contains('active')) {
      renderTodoPage();
    }
    // Toast notification
    var msgs = [];
    if (added.length > 0) msgs.push('已添加 ' + added.length + ' 条待办');
    if (done.length > 0) msgs.push('已完成 ' + done.length + ' 条待办');
    if (msgs.length > 0) showToast(msgs.join('，') + ' ✅');
  }
}

