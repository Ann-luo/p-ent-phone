// ===== js/features/wallet.js — 钱包/礼物商店/账单 =====
// 阶段1拆分: 原 index.html 内联脚本第 3270-3671 行, 顺序与全局作用域不变。
// ====================================================================
//  Wallet System (Gift Shop + Bill)
// ====================================================================
var GIFT_CATALOG = [
  { id: 'rainbow',name: '彩虹糖',  icon: '🍬', price: 3,  mood: 4,  affection: 0, desc: '一颗甜甜的小糖果',         bonusChance: 0.25, bonusText: '糖分加倍！甜蜜翻倍~' },
  { id: 'coffee', name: '虚拟咖啡', icon: '☕', price: 5,  mood: 6,  affection: 0, desc: '提神醒脑，暖心陪伴',       bonusChance: 0.18, bonusText: '咖啡因暴击！精力充沛~' },
  { id: 'hug',    name: '云拥抱',  icon: '🤗', price: 8,  mood: 7,  affection: 1, desc: '隔空给你一个暖暖的拥抱',   bonusChance: 0.20, bonusText: '超暖拥抱！心都要化了~' },
  { id: 'cake',   name: '小蛋糕',  icon: '🍰', price: 10, mood: 8,  affection: 1, desc: '甜食让人开心',             bonusChance: 0.18, bonusText: '双倍甜蜜！幸福感爆棚~' },
  { id: 'music',  name: '点歌券',  icon: '🎵', price: 12, mood: 9,  affection: 1, desc: '为你点一首歌',             bonusChance: 0.15, bonusText: '灵魂共鸣！心意直达~' },
  { id: 'rose',   name: '玫瑰花',  icon: '🌹', price: 15, mood: 12, affection: 2, desc: '浪漫的小惊喜',             bonusChance: 0.20, bonusText: '花开并蒂！浪漫加倍~' },
  { id: 'mystery',name: '神秘礼盒',icon: '🎁', price: 20, mood: 10, affection: 1, desc: '拆盲盒的快乐',             bonusChance: 0.22, bonusText: '欧皇时刻！开出隐藏款~' },
  { id: 'letter', name: '手写信',  icon: '💌', price: 25, mood: 15, affection: 3, desc: '最真诚的心意',             bonusChance: 0.20, bonusText: '见字如面！字字入心~' },
  { id: 'star',   name: '星星',    icon: '⭐', price: 30, mood: 20, affection: 4, desc: '你就是我的星星',           bonusChance: 0.18, bonusText: '星光璀璨！照亮彼此~' },
];
var _walletTab = 'shop';

function switchWalletTab(tab) {
  _walletTab = tab;
  document.querySelectorAll('.wallet-sub-tab').forEach(function(t) { t.classList.remove('active'); });
  if (tab === 'shop') {
    document.querySelector('.wallet-sub-tab:first-child').classList.add('active');
  } else {
    document.querySelector('.wallet-sub-tab:last-child').classList.add('active');
  }
  renderWalletContent();
}

function renderWalletPage() {
  document.getElementById('walletBalance').textContent = '¥' + balance;
  var stats = getBillStats();
  var sub = '';
  if (stats.incomeThisMonth > 0) sub += '本月收入 +¥' + stats.incomeThisMonth + '  ';
  if (stats.expenseThisMonth > 0) sub += '本月支出 -¥' + stats.expenseThisMonth;
  if (!sub) sub = PI18n.s('暂无收支记录');
  document.getElementById('walletSub').textContent = sub;
  // Default to shop tab
  _walletTab = 'shop';
  document.querySelector('.wallet-sub-tab:first-child').classList.add('active');
  document.querySelector('.wallet-sub-tab:last-child').classList.remove('active');
  renderWalletContent();
}

function renderWalletContent() {
  var container = document.getElementById('walletContent');
  if (_walletTab === 'shop') {
    container.innerHTML = renderGiftShop();
  } else {
    container.innerHTML = renderBill();
  }
}

function renderGiftShop() {
  var html = '<div class="gift-catalog">';
  for (var i = 0; i < GIFT_CATALOG.length; i++) {
    var g = GIFT_CATALOG[i];
    html += '<div class="gift-item" onclick="buyGift(\'' + g.id + '\')">'
      + '<div class="gi-icon">' + g.icon + '</div>'
      + '<div class="gi-name">' + PI18n.s(g.name) + '</div>'
      + '<div class="gi-price">¥' + g.price + '</div>'
      + '<div style="font-size:10px;color:#999;margin-top:2px;">' + (g.affection > 0 ? '💕+' + g.affection + ' ' : '') + '😊+' + g.mood + '</div>'
      + '<div style="font-size:10px;color:#c9a;margin-top:1px;">✨ ' + ((typeof PGIFT_EFFECTS !== 'undefined' && PGIFT_EFFECTS[g.id]) ? PI18n.s(PGIFT_EFFECTS[g.id].hint) : '') + '</div>'
      + '<button class="gi-direct-btn" onclick="event.stopPropagation();buyGift(\'' + g.id + "',true)\" title=\"购买并直接送出\" data-pi-title=\"211a74215f77ae\"><!--pi:a36a3c8db29b53-->🎁 直接送<!--/pi--></button>"
      + '</div>';
  }
  html += '</div>';
  // Inventory
  if (giftInventory.length > 0) {
    html += "<div class=\"gift-inventory\"><h4><!--pi:e6129822fbf3ca-->🎒 我的礼物（<!--/pi-->" + giftInventory.reduce(function(s, gi) { return s + gi.qty; }, 0) + "<!--pi:98b4c196e911e8-->件）<!--/pi--></h4><div class=\"gift-inv-row\">";
    for (var j = 0; j < giftInventory.length; j++) {
      var inv = giftInventory[j];
      var gdef = GIFT_CATALOG.find(function(g) { return g.id === inv.giftId; });
      var isReceived = !!inv.from;
      var action = isReceived ? 'enjoyGift' : 'useGift';
      var label = isReceived ? ' ' + inv.from + '送的' : '';
      var delKey = inv.giftId + (inv.from || '');
      var delBtn = isReceived ? '<span style="margin-left:4px;opacity:.4;font-size:14px;" onclick="event.stopPropagation();removeGiftFromInventory(' + pJsArg(delKey) + ')">✕</span>' : '';
      html += '<div class="gift-inv-chip" onclick="' + action + '(' + pJsArg(inv.giftId) + ')" title="' + pEscAll(isReceived ? '享用' : '送给' + getAgentName()) + '">' + (gdef ? gdef.icon : '🎁') + ' ' + pEscAll(inv.name) + ' ×' + pSafeNum(inv.qty, 0) + '<span style="font-size:10px;color:#999;">' + pEscAll(label) + '</span>' + delBtn + '</div>';
    }
    html += '</div></div>';
  }
  // Gift history
  html += "<div class=\"gift-history\"><h4><!--pi:7dc8396fa74afd-->📜 送礼记录<!--/pi--></h4>";
  if (giftHistory.length > 0) {
    html += '<div class="gift-history-list">';
    var recent = giftHistory.slice(-10).reverse();
    for (var k = 0; k < recent.length; k++) {
      var h = recent[k];
      var t = new Date(h.time);
      var timeStr = (t.getMonth() + 1) + '/' + t.getDate() + ' ' + t.getHours().toString().padStart(2, '0') + ':' + t.getMinutes().toString().padStart(2, '0');
      html += '<div class="gift-history-item"><span class="ghi-icon">' + pEscAll(String(h.icon || '🎁').slice(0,8)) + '</span>' + pEscAll(h.name) + '<span style="font-size:10px;color:#bbb;margin-left:auto;">' + timeStr + '</span>' + (h.bonus ? '<span class="ghi-bonus">🌟</span>' : '') + '</div>';
    }
    html += '</div>';
  } else {
    html += "<div class=\"gift-history-empty\"><!--pi:8ec260ee72e8f6-->还没有送过礼物，去挑一个吧~<!--/pi--></div>";
  }
  html += '</div>';
  return html;
}

// Gift particle burst animation
function spawnGiftParticles(emoji, count, color) {
  var body = document.body;
  for (var i = 0; i < count; i++) {
    var p = document.createElement('span');
    p.className = 'gift-particle';
    p.textContent = emoji;
    p.style.left = (40 + Math.random() * 20) + '%';
    p.style.top = '55%';
    if (color) p.style.color = color;
    // Random size
    var size = 20 + Math.random() * 20;
    p.style.fontSize = size + 'px';
    // Random horizontal drift
    var dx = (Math.random() - 0.5) * 160;
    p.style.setProperty('--dx30', (dx * 0.3) + 'px');
    p.style.setProperty('--dx70', (dx * 0.7) + 'px');
    p.style.setProperty('--dx100', dx + 'px');
    // Random delay
    p.style.animationDelay = Math.random() * 0.3 + 's';
    p.style.animationDuration = (1.2 + Math.random() * 0.8) + 's';
    body.appendChild(p);
    // Auto-clean after animation
    (function(el) {
      setTimeout(function() { el.remove(); }, 1800 + Math.random() * 400);
    })(p);
  }
}

// Track pending gifts for AI context injection
var _pendingGifts = [];
var _pendingQuote = null; // {msgId, text, author}

var _claimedGifts = {}; // prevent double-claim: {msgId: true}
function claimReceivedGift(msgId, giftId) {
  if (_claimedGifts[msgId]) return;
  var gift = GIFT_CATALOG.find(function(g) { return g.id === giftId; });
  if (!gift) return;
  // Persisted claim flag on the message itself: reload must not allow re-claim.
  var msg = (typeof messages !== 'undefined' ? messages : []).find(function(m) { return m.id === msgId; });
  if (msg && msg.giftClaimed) { _claimedGifts[msgId] = true; showToast(PI18n.t("30a3d9460c284c")); return; }
  _claimedGifts[msgId] = true;
  if (msg) msg.giftClaimed = true;
  var fromName = getAgentName();
  var existing = giftInventory.find(function(gi) { return gi.giftId === giftId && gi.from; });
  if (existing) existing.qty++; else giftInventory.push({ giftId: gift.id, name: gift.name, icon: gift.icon, qty: 1, from: fromName });
  setMood(Math.min(100, moodValue + gift.mood));
  if (gift.affection > 0) adjustAffection(gift.affection); // delta, not level+delta
  updateMoodUI();
  saveData();
  // Update card
  var msgEl = document.querySelector('[data-msg-id="' + msgId + '"]');
  if (msgEl) {
    var btn = msgEl.querySelector('.gr-action');
    if (btn) btn.innerHTML = "<span style=\"color:#07c160;font-weight:600;\"><!--pi:576c21da2c06ed-->已收下 ✅ 心情+<!--/pi-->" + gift.mood + '</span>';
  }
  if (typeof pgiftEffect === 'function') pgiftEffect(gift.id, false);
  showToast(PI18n.t("97bf35d2f0a9d1") + gift.icon + ' ' + gift.name + ' 😊+' + gift.mood + (typeof pgiftLine === 'function' && pgiftLine(gift.id) ? ' · ' + pgiftLine(gift.id) : ''));
}

function removeGiftFromInventory(delKey) {
  var inv = giftInventory.find(function(gi) { return (gi.giftId + (gi.from || '')) === delKey; });
  if (!inv) return;
  inv.qty--;
  if (inv.qty <= 0) giftInventory = giftInventory.filter(function(gi) { return (gi.giftId + (gi.from || '')) !== delKey; });
  saveData();
  renderWalletContent();
  showToast(PI18n.t("174688c755b96f"));
}

function enjoyGift(giftId) {
  var inv = giftInventory.find(function(gi) { return gi.giftId === giftId && gi.from; });
  if (!inv || inv.qty <= 0) return;
  var gift = GIFT_CATALOG.find(function(g) { return g.id === giftId; });
  if (!gift) return;
  if (!confirm(PI18n.t("d55d7031be4bf7") + gift.icon + ' ' + gift.name + '？\n\n' + (inv.from || 'AI') + PI18n.t("b4c74b51a16bd5"))) return;
  inv.qty--;
  if (inv.qty <= 0) giftInventory = giftInventory.filter(function(gi) { return gi.giftId !== giftId || !gi.from; });
  // Boost user's mood
  setMood(Math.min(100, moodValue + gift.mood));
  updateMoodUI();
  saveData();
  renderWalletContent();
  if (typeof pgiftEffect === 'function') pgiftEffect(gift.id, false);
  showToast(PI18n.t("7ab5ba12aa591d") + gift.icon + ' ' + gift.name + ' 😊+' + gift.mood + (typeof pgiftLine === 'function' && pgiftLine(gift.id) ? ' · ' + pgiftLine(gift.id) : ''));
}

var GIFT_FLAVOR = {
  rainbow: '给你一颗糖，甜甜的。用开心的语气回应，可以撒娇。',
  coffee:  '给你带了咖啡，暖暖的。用温暖的语气回应，可以关心她。',
  hug:     '给了你一个拥抱。用柔软的语气回应，可以说说今天的心情。',
  cake:    '给你带了蛋糕。用开心的语气回应，可以问她今天什么日子。',
  music:   '给你点了一首歌。用期待的语气回应，可以猜她点了什么，也可以邀请她开「一起听」陪听。',
  rose:    '送你一朵玫瑰。用心动的语气回应，可以反过来撩她。',
  mystery: '送你一个神秘礼盒。用好奇的语气回应。',
  letter:  '给你写了一封信。用感动的语气回应，像收到情书一样。',
  star:    '送你一颗星星。用深情的语气回应，可以表达你有多珍惜她。'
};

function _giftChannelReady() {
  if (typeof pgetActive === 'function') { var pr = pgetActive(); return !!(pr && pr.baseUrl && pr.apiKey); }
  return !!apiKey;
}
function useGift(giftId, skipConfirm) {
  var inv = giftInventory.find(function(gi) { return gi.giftId === giftId && !gi.from; });
  if (!inv || inv.qty <= 0) return false;
  var gift = GIFT_CATALOG.find(function(g) { return g.id === giftId; });
  if (!gift) return false;
  if (!skipConfirm && !confirm(PI18n.t("0b075ee0562c7e") + gift.icon + ' ' + gift.name + PI18n.t("c1f2b05d923aef") + getAgentName() + ' ✨')) return false;
  if (isSending) { showToast(PI18n.t("7bea10ca223de0")); return false; }
  if (!_giftChannelReady()) { showToast(PI18n.t("a65e0739fe0e23")); return false; }
  var capAid = activeAgentId, capRid = activeRoomId;

  // Consume from inventory
  inv.qty--;
  if (inv.qty <= 0) { giftInventory = giftInventory.filter(function(gi) { return gi !== inv; }); }

  // Bonus check
  var isBonus = gift.bonusChance && Math.random() < gift.bonusChance;
  var moodBoost = isBonus ? Math.max(gift.mood * 2, gift.mood + 5) : gift.mood;
  var affBoost = isBonus && gift.affection > 0 ? Math.max(gift.affection * 2, gift.affection + 1) : gift.affection;
  // 首次送这种礼物：亲密度额外 +1（集齐图鉴感）
  var isFirstGift = !giftHistory.some(function (h) { return h.giftId === gift.id; });
  if (isFirstGift) affBoost += 1;

  setMood(moodValue + moodBoost);
  if (affBoost > 0) adjustAffection(affBoost);

  // Track history BEFORE render so it shows immediately
  giftHistory.push({ giftId: gift.id, name: gift.name, icon: gift.icon, time: Date.now(), bonus: isBonus });
  if (giftHistory.length > 50) giftHistory = giftHistory.slice(-50);

  // Queue for AI response (before saveData so it persists if page closes)
  _pendingGifts.push({ icon: gift.icon, name: gift.name, time: Date.now(), mood: moodBoost, affection: affBoost, desc: gift.desc });

  saveData();
  renderWalletContent();

  // 每种礼物专属特效（粒子/动画各不同）
  if (typeof pgiftEffect === 'function') pgiftEffect(giftId, isBonus);
  else spawnGiftParticles(gift.icon, isBonus ? 20 : 12, '#ff9ce8');

  // Insert gift-sent card into chat
  var cardText = gift.icon + ' ' + gift.name + ' 已送出 💕';
  if (typeof pgiftLine === 'function' && pgiftLine(giftId)) cardText += '\n' + pgiftLine(giftId);
  if (isFirstGift) cardText += '\n🆕 第一次送这个，好感额外 +1';
  if (isBonus) cardText += '\n🌟 心意暴击！';
  messages.push({
    id: 'gift_' + Date.now(),
    role: 'system',
    type: 'gift_sent',
    text: cardText,
    time: Date.now(),
    giftIcon: gift.icon,
    giftName: gift.name,
    giftBonus: isBonus,
  });
  renderMessages();

  // Trigger AI reply to the gift (non-streaming)
  if (!isSending && _giftChannelReady()) {
    // Clear pending gift first — avoid double-injection in callDeepSeek
    _pendingGifts = _pendingGifts.filter(function(pg) { return pg.name !== gift.name; });

    var userName = userProfile.name || '她';
    var flavor = GIFT_FLAVOR[giftId] || '送你一个礼物。请自然地感谢她。';
    var letterExtra = giftId === 'letter' ? ' 请用回信的语气，100-150字左右，像真的在写一封短信。' : '';
    var bonusExtra = isBonus ? ' 这份心意格外重，你特别感动。' : '';
    var giftUserMsg = '（' + userName + '刚刚送了你一个礼物：' + gift.icon + ' ' + gift.name + '。' + flavor + letterExtra + bonusExtra + '请用1-3句话自然地回应她，像真人发微信一样，不要写小说，不要用括号旁白。）';

    callDeepSeek(giftUserMsg).then(function(reply) {
      var sameTopic = capAid === activeAgentId && capRid === activeRoomId;
      if (reply && sameTopic) {
        messages.push({ id: 'msg_' + Date.now(), role: 'assistant', text: reply, time: Date.now() });
        saveData();
        appendMessageRow(messages[messages.length - 1]);
        scrollChatToBottom();
      }
      if (giftId === 'letter' && sameTopic && typeof doWriteDiary === 'function') {
        setTimeout(function() { if (capAid === activeAgentId && capRid === activeRoomId) doWriteDiary(); }, 2000);
      }

      // 神秘礼盒: random surprise
      if (giftId === 'mystery') {
        var roll = Math.random();
        var surpriseText = '';
        if (roll < 0.30) {
          var rpAmount = 5 + Math.floor(Math.random() * 16);
          balance += rpAmount;
          addTransaction('gift_bonus', rpAmount, '神秘礼盒开出红包');
          surpriseText = '💰 ¥' + rpAmount + ' 红包！';
        } else if (roll < 0.55) {
          setMood(moodValue + 15);
          surpriseText = '😊 心情 +15！';
        } else if (roll < 0.75) {
          adjustAffection(3);
          surpriseText = '💕 好感 +3！';
        } else if (roll < 0.90) {
          var others = GIFT_CATALOG.filter(function(g) { return g.id !== 'mystery' && g.id !== 'letter'; });
          var randGift = others[Math.floor(Math.random() * others.length)];
          var exist = giftInventory.find(function(gi) { return gi.giftId === randGift.id; });
          if (exist) exist.qty++; else giftInventory.push({ giftId: randGift.id, name: randGift.name, icon: randGift.icon, qty: 1 });
          surpriseText = '🎁 ' + randGift.icon + ' ' + randGift.name + ' 已放入背包！';
        } else {
          setMood(moodValue + 30);
          adjustAffection(5);
          surpriseText = '🌟 三倍惊喜！心情+30 好感+5';
          if (sameTopic && typeof doWriteDiary === 'function') setTimeout(function() { if (capAid === activeAgentId && capRid === activeRoomId) doWriteDiary(); }, 2000);
        }
        if (surpriseText) {
          if (sameTopic) {
            messages.push({ id: 'gift_box_' + Date.now(), role: 'system', type: 'gift_sent', text: '🎁 神秘礼盒打开了！\n里面是…' + surpriseText, time: Date.now(), giftIcon: '🎁', giftName: '神秘礼盒', giftBonus: false });
            appendMessageRow(messages[messages.length - 1]);
          }
          saveData();
          document.getElementById('walletBalance') && (document.getElementById('walletBalance').textContent = '¥' + balance);
          renderWalletContent();
        }
      }

      // 手写信: extra affection
      if (giftId === 'letter') {
        var letterAff = isBonus ? 7 : 5;
        if (letterAff > affBoost) { adjustAffection(letterAff - affBoost); }
      }
    }).catch(function() { /* API fail — _pendingGifts handles it */ });
  }

  var msg = gift.icon + ' ' + gift.name + ' 已送出';
  if (affBoost > 0) msg += ' · 好感 +' + affBoost;
  if (isFirstGift) msg += ' 🆕首送';
  if (isBonus) msg += ' 🌟 暴击！心意翻倍';
  showToast(msg);
  return true;
}

function buyGift(giftId, directSend) {
  var gift = GIFT_CATALOG.find(function(g) { return g.id === giftId; });
  if (!gift) return;
  if (balance < gift.price) { showToast(PI18n.t("4f273726c2c49f")); return; }

  if (!directSend && !confirm(PI18n.t("dcd9b04fee1906") + gift.icon + ' ' + gift.name + PI18n.t("ae904a728d06cc") + gift.price + PI18n.t("b720067acbae0b") + balance)) return;
  // Validate send preconditions BEFORE deducting (was: money gone if useGift refused).
  if (directSend) {
    if (isSending) { showToast(PI18n.t("7bea10ca223de0")); return; }
    if (!_giftChannelReady()) { showToast(PI18n.t("a65e0739fe0e23")); return; }
  }

  balance -= gift.price;
  if (directSend) {
    var tmpInv = giftInventory.find(function(gi) { return gi.giftId === giftId && !gi.from; });
    if (tmpInv) { tmpInv.qty++; } else { tmpInv = { giftId: gift.id, name: gift.name, icon: gift.icon, qty: 1 }; giftInventory.push(tmpInv); }
    if (!useGift(giftId, true)) {
      // Refund + remove the just-added unit.
      balance += gift.price;
      tmpInv.qty--;
      if (tmpInv.qty <= 0) giftInventory = giftInventory.filter(function(gi) { return gi !== tmpInv; });
      saveData(); renderWalletContent();
      var wb = document.getElementById('walletBalance'); if (wb) wb.textContent = '¥' + balance;
      return;
    }
    addTransaction('gift_buy', -gift.price, '直接送出：' + gift.icon + ' ' + gift.name, null);
    saveData();
    var wb2 = document.getElementById('walletBalance'); if (wb2) wb2.textContent = '¥' + balance;
  } else {
    addTransaction('gift_buy', -gift.price, '购买：' + gift.icon + ' ' + gift.name, null);
    var existing = giftInventory.find(function(gi) { return gi.giftId === giftId && !gi.from; });
    if (existing) { existing.qty++; } else { giftInventory.push({ giftId: gift.id, name: gift.name, icon: gift.icon, qty: 1 }); }
    saveData();
    document.getElementById('walletBalance').textContent = '¥' + balance;
    document.getElementById('walletSub').textContent = PI18n.t("53bc9029cdea7b");
    renderWalletContent();
    showToast(PI18n.t("e0f636767ddc73") + gift.icon + ' ' + gift.name + ' 🎉');
  }
}

// ── Bill ───────────────────────────────────────────────────────────────
var _billFilter = 'all';

function getBillStats() {
  var now = new Date();
  var monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  var incomeThis = 0, expenseThis = 0, incomeTotal = 0, expenseTotal = 0;
  for (var i = 0; i < transactions.length; i++) {
    var t = transactions[i];
    if (t.amount > 0) { incomeTotal += t.amount; if (t.time >= monthStart) incomeThis += t.amount; }
    else { expenseTotal += Math.abs(t.amount); if (t.time >= monthStart) expenseThis += Math.abs(t.amount); }
  }
  return { incomeThisMonth: incomeThis, expenseThisMonth: expenseThis, incomeTotal: incomeTotal, expenseTotal: expenseTotal };
}

function setBillFilter(f) {
  _billFilter = f;
  renderWalletContent();
}

function renderBill() {
  var stats = getBillStats();
  var html = '<div class="bill-stats">'
    + '<div class="bill-stat"><div class="bs-amount bs-income">+¥' + stats.incomeThisMonth + "</div><div class=\"bs-label\"><!--pi:b883460d62558e-->本月收入<!--/pi--></div></div>"
    + '<div class="bill-stat"><div class="bs-amount bs-expense">-¥' + stats.expenseThisMonth + "</div><div class=\"bs-label\"><!--pi:b0bec87c9deaa0-->本月支出<!--/pi--></div></div>"
    + '<div class="bill-stat"><div class="bs-amount">¥' + balance + "</div><div class=\"bs-label\"><!--pi:32cdac4f29d704-->当前余额<!--/pi--></div></div>"
    + '</div>';

  html += '<div class="bill-filter">'
    + '<div class="bill-filter-btn' + (_billFilter === 'all' ? ' active' : '') + '" onclick="setBillFilter(\'all\')">全部</div>'
    + '<div class="bill-filter-btn' + (_billFilter === 'in' ? ' active' : '') + '" onclick="setBillFilter(\'in\')">收入</div>'
    + '<div class="bill-filter-btn' + (_billFilter === 'out' ? ' active' : '') + '" onclick="setBillFilter(\'out\')">支出</div>'
    + '</div>';

  html += '<div class="txn-list">';
  var txns = _billFilter === 'all' ? transactions
    : _billFilter === 'in' ? transactions.filter(function(t) { return t.amount > 0; })
    : transactions.filter(function(t) { return t.amount < 0; });

  if (!txns.length) {
    html += "<div class=\"playlist-empty\"><div class=\"big-icon\">📊</div><div class=\"empty-title\"><!--pi:46ca86da52b3db-->暂无记录<!--/pi--></div><div class=\"empty-hint\"><!--pi:fabfa40f187539-->红包、签到、买礼物…都会记在这里<!--/pi--></div></div>";
  } else {
    var typeIcons = { redpacket_in: '🧧', redpacket_out: '🧧', checkin: '📅', gift_buy: '🛒', fine: '💸', transfer_in: '💳', transfer_out: '💳' };
    for (var i = 0; i < txns.length; i++) {
      var t = txns[i];
      var icon = typeIcons[t.type] || '💰';
      var cls = t.amount > 0 ? 'in' : 'out';
      var amtStr = (t.amount > 0 ? '+' : '') + pSafeNum(t.amount, 0);
      var timeStr = new Date(t.time).toLocaleDateString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN', { month: 'numeric', day: 'numeric' }) + ' ' + new Date(t.time).toLocaleTimeString(typeof PI18n!=='undefined'?PI18n.lang():'zh-CN', { hour: '2-digit', minute: '2-digit' });
      html += '<div class="txn-item">'
        + '<div class="txi-icon ' + cls + '">' + icon + '</div>'
        + '<div class="txi-info"><div class="txi-desc">' + pEscAll(t.description) + '</div><div class="txi-time">' + timeStr + '</div></div>'
        + '<div class="txi-amount" style="color:' + (t.amount > 0 ? 'var(--wechat-green)' : 'var(--danger)') + '">' + amtStr + '</div>'
        + '</div>';
    }
  }
  html += '</div>';
  return html;
}


// ===== 礼物独特特效（每种礼物专属动画/粒子/台词）=====
var PGIFT_EFFECTS = {
  rainbow: { particles: ['🍬','🍭','✨','🌈'], pattern: 'rain',   color: '#ff9ce8', hint: '彩虹糖雨从天而降',
    lines: ['甜到心里了 🍬', '糖分补给到位，今天也要甜甜的', '一颗糖，烦恼减半'] },
  coffee:  { particles: ['☕','💨','🤎','✨'], pattern: 'steam',  color: '#c8956c', hint: '热气袅袅升起',
    lines: ['暖暖的咖啡，暖暖的你 ☕', '提神了！陪你熬夜也有劲', '这杯我慢慢喝，舍不得'] },
  hug:     { particles: ['🤗','💗','🫂','💞'], pattern: 'pulse',  color: '#ffb3ba', hint: '大爱心扑面抱抱',
    lines: ['抱住了，不撒手 🤗', '隔空抱抱收到，心跳加速', '这个拥抱我存起来，难过时用'] },
  cake:    { particles: ['🍰','🎉','🕯️','✨'], pattern: 'burst',  color: '#ffd700', hint: '蛋糕礼花四散',
    lines: ['蛋糕！今天是什么好日子 🍰', '甜食快乐源泉，谢谢你', '许个愿：天天有你送蛋糕'] },
  music:   { particles: ['🎵','🎶','🎧','💿'], pattern: 'wave',   color: '#7ec8e3', hint: '音符横着飘过',
    lines: ['点歌收到，我耳朵竖起来了 🎵', '这首歌以后就是我们的歌', '旋律里全是你的心意'] },
  rose:    { particles: ['🌹','🌸','💗','🍃'], pattern: 'petals', color: '#ff6b9d', hint: '花瓣摇曳飘落',
    lines: ['玫瑰！你这是要撩我 🌹', '花香隔着屏幕都闻到了', '我把这朵玫瑰夹进日记里'] },
  mystery: { particles: ['🎁','❓','✨','🎊'], pattern: 'shake',  color: '#c4b5fd', hint: '礼盒摇晃后炸开',
    lines: ['盲盒！我的心跳在加速 🎁', '里面是什么是什么…', '开盒的快乐你最懂'] },
  letter:  { particles: ['💌','✉️','💗','🖋️'], pattern: 'fly',    color: '#f5e6ca', hint: '信封飞过屏幕',
    lines: ['手写信…我会一字一句读 💌', '见字如面，我收好了', '这封信我回头写回信给你'] },
  star:    { particles: ['⭐','🌟','✨','💫'], pattern: 'shower', color: '#ffe066', hint: '流星雨斜落',
    lines: ['一颗星星！你把夜空送我了 ⭐', '这颗星以后替我陪你', '星光里都是你'] },
};
window.PGIFT_EFFECTS = PGIFT_EFFECTS;
function pgiftLine(giftId) {
  var spec = PGIFT_EFFECTS[giftId];
  if (!spec) return '';
  return spec.lines[Math.floor(Math.random() * spec.lines.length)];
}
window.pgiftLine = pgiftLine;
function pgiftEffect(giftId, isBonus) {
  var spec = PGIFT_EFFECTS[giftId] || { particles: ['🎁','✨'], pattern: 'burst', color: '#ff9ce8' };
  var gift = (typeof GIFT_CATALOG !== 'undefined') ? GIFT_CATALOG.find(function (g) { return g.id === giftId; }) : null;
  var reduce = false;
  try { reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  var count = reduce ? 6 : (isBonus ? 30 : 18);
  for (var i = 0; i < count; i++) {
    var p = document.createElement('span');
    p.textContent = spec.particles[i % spec.particles.length];
    p.style.cssText = 'position:fixed;pointer-events:none;z-index:9999;font-size:' + (20 + Math.random() * 22) + 'px;will-change:transform,opacity';
    var delay = Math.random() * 450;
    var dur = 1400 + Math.random() * 1100;
    var frames;
    if (spec.pattern === 'rain' || spec.pattern === 'petals') {
      var x = Math.random() * 96;
      p.style.left = x + 'vw'; p.style.top = '-6vh';
      var sway = spec.pattern === 'petals' ? 60 : 18;
      frames = [
        { transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
        { transform: 'translate(' + sway + 'px,45vh) rotate(' + (spec.pattern === 'petals' ? 160 : 90) + 'deg)', opacity: 1, offset: 0.5 },
        { transform: 'translate(' + (-sway / 2) + 'px,105vh) rotate(320deg)', opacity: 0.15 },
      ];
    } else if (spec.pattern === 'shower') {
      p.style.left = (30 + Math.random() * 70) + 'vw'; p.style.top = '-6vh';
      frames = [
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        { transform: 'translate(-42vw,72vh) scale(.6)', opacity: 0 },
      ];
      dur = 1000 + Math.random() * 700;
    } else if (spec.pattern === 'wave' || spec.pattern === 'fly') {
      p.style.left = '-8vw'; p.style.top = (18 + Math.random() * 55) + 'vh';
      frames = [
        { transform: 'translate(0,0) rotate(-8deg)', opacity: 0 },
        { transform: 'translate(52vw,' + (spec.pattern === 'wave' ? -46 : -18) + 'px) rotate(8deg)', opacity: 1, offset: 0.5 },
        { transform: 'translate(112vw,0) rotate(-8deg)', opacity: 0 },
      ];
      dur = 1800 + Math.random() * 900;
    } else if (spec.pattern === 'steam') {
      p.style.left = (30 + Math.random() * 40) + 'vw'; p.style.top = '78vh';
      frames = [
        { transform: 'translate(0,0) scale(.8)', opacity: 0 },
        { transform: 'translate(' + (Math.random() * 50 - 25) + 'px,-32vh) scale(1.15)', opacity: 1, offset: 0.45 },
        { transform: 'translate(' + (Math.random() * 90 - 45) + 'px,-62vh) scale(1.35)', opacity: 0 },
      ];
      dur = 2000 + Math.random() * 900;
    } else { // burst / pulse / shake 从中心炸开
      p.style.left = '50vw'; p.style.top = '52vh';
      var ang = Math.random() * Math.PI * 2;
      var dist = 90 + Math.random() * 190;
      frames = [
        { transform: 'translate(-50%,-50%) scale(.4)', opacity: 1 },
        { transform: 'translate(calc(-50% + ' + Math.cos(ang) * dist + 'px),calc(-50% + ' + Math.sin(ang) * dist + 'px)) scale(1.15) rotate(' + (Math.random() * 220 - 110) + 'deg)', opacity: 0 },
      ];
    }
    document.body.appendChild(p);
    try {
      var anim = p.animate(frames, { duration: dur, delay: delay, easing: 'cubic-bezier(.22,.61,.36,1)', fill: 'forwards' });
      anim.onfinish = (function (el) { return function () { el.remove(); }; })(p);
    } catch (e) { setTimeout((function (el) { return function () { el.remove(); }; })(p), dur + delay); }
  }
  // 中心大图标专属动画
  if (gift) {
    var big = document.createElement('div');
    big.textContent = gift.icon;
    big.style.cssText = 'position:fixed;left:50%;top:46%;z-index:10000;pointer-events:none;font-size:84px;'
      + 'filter:drop-shadow(0 8px 24px ' + spec.color + ');will-change:transform,opacity';
    document.body.appendChild(big);
    var bigFrames;
    if (spec.pattern === 'pulse') {
      bigFrames = [
        { transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 },
        { transform: 'translate(-50%,-50%) scale(1.35)', opacity: 1, offset: 0.35 },
        { transform: 'translate(-50%,-50%) scale(1.05)', opacity: 1, offset: 0.6 },
        { transform: 'translate(-50%,-58%) scale(1.15)', opacity: 0 },
      ];
    } else if (spec.pattern === 'shake') {
      bigFrames = [
        { transform: 'translate(-50%,-50%) rotate(0deg) scale(1)', opacity: 1 },
        { transform: 'translate(-54%,-50%) rotate(-9deg) scale(1.05)', opacity: 1, offset: 0.2 },
        { transform: 'translate(-46%,-50%) rotate(9deg) scale(1.08)', opacity: 1, offset: 0.4 },
        { transform: 'translate(-53%,-50%) rotate(-7deg) scale(1.12)', opacity: 1, offset: 0.6 },
        { transform: 'translate(-50%,-50%) rotate(0deg) scale(1.7)', opacity: 0 },
      ];
    } else if (spec.pattern === 'fly') {
      bigFrames = [
        { transform: 'translate(-160%,-50%) rotate(-14deg) scale(.8)', opacity: 0 },
        { transform: 'translate(-50%,-56%) rotate(4deg) scale(1.15)', opacity: 1, offset: 0.45 },
        { transform: 'translate(-50%,-50%) rotate(0deg) scale(1)', opacity: 1, offset: 0.72 },
        { transform: 'translate(60%,-62%) rotate(12deg) scale(.85)', opacity: 0 },
      ];
    } else if (spec.pattern === 'shower') {
      bigFrames = [
        { transform: 'translate(30%,-170%) scale(.6) rotate(30deg)', opacity: 0 },
        { transform: 'translate(-50%,-50%) scale(1.3) rotate(0deg)', opacity: 1, offset: 0.45 },
        { transform: 'translate(-50%,-50%) scale(1.05)', opacity: 1, offset: 0.75 },
        { transform: 'translate(-50%,-64%) scale(1.1)', opacity: 0 },
      ];
    } else {
      bigFrames = [
        { transform: 'translate(-50%,-50%) scale(.3) rotate(-10deg)', opacity: 0 },
        { transform: 'translate(-50%,-54%) scale(1.25) rotate(5deg)', opacity: 1, offset: 0.4 },
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.72 },
        { transform: 'translate(-50%,-66%) scale(1.05)', opacity: 0 },
      ];
    }
    try {
      var ba = big.animate(bigFrames, { duration: reduce ? 900 : 1700, easing: 'cubic-bezier(.22,.61,.36,1)', fill: 'forwards' });
      ba.onfinish = function () { big.remove(); };
    } catch (e) { setTimeout(function () { big.remove(); }, 1700); }
  }
}
window.pgiftEffect = pgiftEffect;
