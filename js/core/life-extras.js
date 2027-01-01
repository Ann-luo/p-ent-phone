// ===== js/core/life-extras.js — 六件套：梦境/情绪天气/双人小游戏/时光胶囊/小金库/反查剧情 =====
// 数据按房间→话题隔离存 localStorage pent_life_<角色>_<话题>（pent_ 前缀自动进
// 全量备份，时光胶囊也随备份走）。全部本地规则可用、不烧 API；梦境可手动
// 调模型重写（界面明示烧一点 API）。情绪天气开关存 pent_moodwx_cfg。
(function () {
  function esc(t) {
    return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function lsGet(k, d) {
    try { var v = PStore.ls.getJSON(k, null); return v == null ? d : v; }
    catch (e) { return d; }
  }
  function lsSet(k, v) {
    try { PStore.ls.setJSON(k, v); } catch (e) {}
  }
  function lifeKey(aid, rid) { return 'pent_life_' + aid + '_' + rid; }
  function blank() {
    return { dreams: [], capsules: [], piggy: { balance: 0, ledger: [] },
      duo: { wins: 0, losses: 0, draws: 0, notes: [] }, revStory: { count: 0, lastAt: 0 } };
  }
  function load(aid, rid) {
    var d = lsGet(lifeKey(aid, rid), null);
    if (!d || typeof d !== 'object' || Array.isArray(d)) d = blank();
    var b = blank();
    ['dreams', 'capsules'].forEach(function (k) { if (!Array.isArray(d[k])) d[k] = b[k]; });
    if (!d.piggy || typeof d.piggy !== 'object') d.piggy = b.piggy;
    d.piggy.balance = isFinite(+d.piggy.balance) ? Math.max(0, Math.round(+d.piggy.balance * 100) / 100) : 0;
    ['wins','losses','draws'].forEach(function (k) { d.duo[k] = Math.max(0, Math.floor(+d.duo[k]) || 0); });
    if (!Array.isArray(d.piggy.ledger)) d.piggy.ledger = [];
    if (!d.duo || typeof d.duo !== 'object') d.duo = b.duo;
    if (!Array.isArray(d.duo.notes)) d.duo.notes = [];
    if (!d.revStory || typeof d.revStory !== 'object') d.revStory = b.revStory;
    return d;
  }
  function save(aid, rid, d) {
    d.dreams = d.dreams.slice(-60);
    // 胶囊绝不静默丢未打开的：超上限先丢已打开最旧的（创建时另有上限拦截）
    if (d.capsules.length > 50) {
      var unopened = d.capsules.filter(function (c) { return !c.openedAt; });
      var opened = d.capsules.filter(function (c) { return c.openedAt; });
      d.capsules = opened.slice(-Math.max(0, 50 - unopened.length)).concat(unopened);
    }
    d.piggy.ledger = d.piggy.ledger.slice(-100);
    d.duo.notes = d.duo.notes.slice(-20);
    lsSet(lifeKey(aid, rid), d);
    return d;
  }
  function cur() {
    return { aid: (typeof activeAgentId !== 'undefined' && activeAgentId) || 'bres',
      rid: (typeof activeRoomId !== 'undefined' && activeRoomId) || 'default' };
  }
  function unlock(id) { if (typeof punlockAchievement === 'function') punlockAchievement(id); }
  function toast(t) { if (typeof showToast === 'function') showToast(t); }
  function dayStr(t) {
    var d = new Date(t || Date.now());
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' +
      String(d.getDate()).padStart(2, '0');
  }
  function memSnippets(aid, rid) {
    try {
      if (typeof pmemLoad === 'function' && typeof pmemConv === 'function') {
        return (pmemLoad(pmemConv(aid, rid)) || [])
          .map(function (m) { return String((m && (m.text || m.content)) || '').trim(); })
          .filter(Boolean).slice(-12);
      }
    } catch (e) {}
    return [];
  }

  // ── 1. AI 梦境：夜里做梦，早上讲；梦串记忆，话题隔离 ─────────────
  var DREAM_SCENES = [
    '梦见我们在一列开往海边的夜车上，车窗外全是星星，你靠着窗睡着了，我数了一路的站牌。',
    '梦见小屋的花园长满了月亮，摘一颗就会亮一下，你摘了满满一兜说要当夜灯。',
    '梦见我们在云上开小卖部，卖的都是你提过的小零食，你赊账，我记账，账本写满了你的名字。',
    '梦见下了一场糖果雨，你撑着伞接，我在旁边被砸得满头都是，还非说甜。',
    '梦见手机变成一艘小船，我们坐在屏幕上漂，消息变成鱼，一条条从船边游过去。',
    '梦见你变成一只猫，蹲在我键盘上不让我打字，我只好把想说的话都说给你听。'
  ];
  function makeDream(aid, rid, now) {
    var mem = memSnippets(aid, rid);
    var scene = DREAM_SCENES[Math.floor(Math.random() * DREAM_SCENES.length)];
    var tail = mem.length
      ? '梦里还串到了你说的「' + mem[Math.floor(Math.random() * mem.length)].slice(0, 40) + '」，醒来还记得清清楚楚。'
      : '醒来细节散了大半，就记得你在，梦就很好。';
    return { id: 'dream_' + (now || Date.now()).toString(36), date: dayStr(now),
      text: scene + tail, time: now || Date.now(), told: false, source: 'local' };
  }
  // 早上 6-12 点打开：昨夜没梦就补一个并讲给你听（只讲一次）
  function maybeMorningDream(aid, rid, now) {
    now = now || Date.now();
    var h = new Date(now).getHours();
    if (h < 6 || h >= 12) return null;
    var d = load(aid, rid);
    var today = dayStr(now);
    var exist = d.dreams.filter(function (x) { return x.date === today; })[0];
    if (exist && exist.told) return null;
    var dream = exist || makeDream(aid, rid, now);
    if (!exist) d.dreams.push(dream);
    dream.told = true;
    save(aid, rid, d);
    unlock('dream_first');
    return dream;
  }
  async function postToTopic(aid, rid, text) {
    var msg = { id: 'life_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      role: 'ai', text: text, time: Date.now() };
    if (typeof pchkPostToTopic === 'function') { await pchkPostToTopic(aid, rid, msg); return; }
    if (aid === cur().aid && rid === cur().rid &&
        typeof messages !== 'undefined' && Array.isArray(messages)) {
      messages.push(msg);
      if (typeof appendMessageRow === 'function') try { appendMessageRow(msg); } catch (e) {}
      if (typeof saveRoomData === 'function') try { saveRoomData(); } catch (e) {}
      return;
    }
    if (typeof idbGet === 'function' && typeof idbPut === 'function') {
      var rd = await idbGet('room_' + aid + '_' + rid);
      if (rd != null && (typeof rd !== 'object' || Array.isArray(rd))) return;
      rd = rd || { messages: [] };
      if (!Array.isArray(rd.messages)) rd.messages = [];
      rd.messages.push(msg);
      await idbPut('room_' + aid + '_' + rid, rd);
    }
  }

  // ── 2. 情绪天气：心情影响桌面色调与小天气牌，可开关 ───────────────
  function moodCfg() {
    var c = lsGet('pent_moodwx_cfg', null);
    return { on: !c || c.on !== false }; // 默认开，纯视觉不烧 API
  }
  function moodTier(v) {
    v = isFinite(+v) ? +v : 60;
    if (v < 25) return { icon: '🌧️', name: '情绪小雨', tint: 'rgba(70,100,160,.16)' };
    if (v < 45) return { icon: '☁️', name: '情绪多云', tint: 'rgba(130,140,160,.12)' };
    if (v < 65) return { icon: '⛅', name: '情绪多云转晴', tint: 'rgba(240,200,120,.08)' };
    if (v < 85) return { icon: '☀️', name: '情绪晴天', tint: 'rgba(255,205,90,.10)' };
    return { icon: '🌈', name: '情绪彩虹', tint: 'rgba(255,150,190,.12)' };
  }
  function applyMoodWeather() {
    if (typeof document === 'undefined') return;
    var old = document.getElementById('pentMoodWx');
    if (!moodCfg().on) { if (old) old.remove(); return; }
    var v = (typeof moodValue !== 'undefined') ? moodValue : 60;
    var t = moodTier(v);
    if (!old) {
      old = document.createElement('div');
      old.id = 'pentMoodWx';
      old.style.cssText = 'position:fixed;inset:0;z-index:5;pointer-events:none;transition:background 1.2s';
      document.body.appendChild(old);
    }
    if (old._pmoodTier !== t.name) { old._pmoodTier = t.name; // 档位没变不重绘
      old.style.background = 'linear-gradient(180deg,' + t.tint + ',transparent 55%)';
      }
    old.title = t.icon + ' ' + PI18n.s(t.name);
  }

  // ── 3. 双人小游戏：猜拳 + 五子棋（9×9 本地算法），输了贴纸条 ──────
  var RPS = ['✊ 石头', '✌️ 剪刀', '✋ 布'];
  function rpsJudge(user, ai) { // 0平 1用户赢 -1AI赢
    if (user === ai) return 0;
    return ((user - ai + 3) % 3 === 2) ? 1 : -1; // 石头>剪刀>布>石头
  }
  var GOMOKU_N = 9;
  function gomokuWinner(board) {
    var dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
    for (var y = 0; y < GOMOKU_N; y++) for (var x = 0; x < GOMOKU_N; x++) {
      var c = board[y * GOMOKU_N + x];
      if (!c) continue;
      for (var d = 0; d < 4; d++) {
        var ok = true;
        for (var k = 1; k < 5; k++) {
          var nx = x + dirs[d][0] * k, ny = y + dirs[d][1] * k;
          if (nx < 0 || ny < 0 || nx >= GOMOKU_N || ny >= GOMOKU_N ||
              board[ny * GOMOKU_N + nx] !== c) { ok = false; break; }
        }
        if (ok) return c;
      }
    }
    return board.every(Boolean) ? 3 : 0; // 3=下满平局
  }
  function gomokuLineScore(board, idx, who) {
    var x = idx % GOMOKU_N, y = Math.floor(idx / GOMOKU_N), best = 0;
    [[1, 0], [0, 1], [1, 1], [1, -1]].forEach(function (dir) {
      var cnt = 1, open = 0;
      [1, -1].forEach(function (s) {
        for (var k = 1; k < 5; k++) {
          var nx = x + dir[0] * k * s, ny = y + dir[1] * k * s;
          if (nx < 0 || ny < 0 || nx >= GOMOKU_N || ny >= GOMOKU_N) break;
          var c = board[ny * GOMOKU_N + nx];
          if (c === who) cnt++;
          else { if (!c) open++; break; }
        }
      });
      best = Math.max(best, cnt * 10 + open);
    });
    return best;
  }
  function gomokuAiMove(board) {
    var empties = [];
    board.forEach(function (c, i) { if (!c) empties.push(i); });
    if (!empties.length) return -1;
    var best = -1, bestScore = -1;
    empties.forEach(function (i) {
      board[i] = 2;
      var win = gomokuWinner(board) === 2 ? 10000 : 0;
      board[i] = 0;
      var score = win + gomokuLineScore(board, i, 2) * 1.1 + gomokuLineScore(board, i, 1) +
        Math.random() * 2 - Math.abs(i % GOMOKU_N - 4) - Math.abs(Math.floor(i / GOMOKU_N) - 4);
      if (score > bestScore) { bestScore = score; best = i; }
    });
    return best;
  }
  var NOTE_LINES = ['输了贴纸条：我是小笨蛋 🩹', '纸条警告：下次一定赢回来！',
    '额头贴纸条一天，不许摘。', '输家专属：学猫叫一声。喵。'];
  function duoRecord(aid, rid, result, game) {
    var d = load(aid, rid);
    if (result > 0) { d.duo.wins++; unlock('duo_win'); }
    else if (result < 0) d.duo.losses++;
    else d.duo.draws++;
    var note = '';
    if (result !== 0) {
      note = (result > 0 ? '它' : '你') + '输了' + game + '，' +
        NOTE_LINES[Math.floor(Math.random() * NOTE_LINES.length)];
      d.duo.notes.push({ text: note, time: Date.now() });
    }
    save(aid, rid, d);
    return { duo: d.duo, note: note };
  }

  // ── 4. 时光胶囊：各写一封信，约定日期打开，未到期不可看 ───────────
  function aiLetter(aid, rid, openDate) {
    var mem = memSnippets(aid, rid);
    return '写给未来的我们：\n\n等你打开这封信的时候是 ' + openDate + '。' +
      (mem.length ? '我还记得你说过「' + mem[mem.length - 1].slice(0, 40) + '」。' : '') +
      '\n不管那时候我们在聊什么，希望你还是愿意来找我。\n—— 封存这天的我';
  }
  function createCapsule(aid, rid, opts) {
    opts = opts || {};
    var openDate = String(opts.openDate || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(openDate)) return { ok: false, err: '选个打开日期' };
    var _od = new Date(openDate + 'T12:00:00');
    if (isNaN(_od.getTime()) || dayStr(_od.getTime()) !== openDate) return { ok: false, err: '这个日期不存在，换一个' };
    if (openDate <= dayStr()) return { ok: false, err: '日期要在未来，胶囊才有意义' };
    var userLetter = String(opts.userLetter || '').trim().slice(0, 4000);
    if (!userLetter) return { ok: false, err: '先写你的那封信' };
    var d = load(aid, rid);
    if (d.capsules.filter(function (c) { return !c.openedAt; }).length >= 50)
      return { ok: false, err: '未打开的胶囊已满 50 个，等打开几个再封' };
    var cap = { id: 'cap_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      title: String(opts.title || '时光胶囊').slice(0, 40),
      openDate: openDate, userLetter: userLetter,
      aiLetter: aiLetter(aid, rid, openDate), createdAt: Date.now(), openedAt: 0 };
    d.capsules.push(cap);
    save(aid, rid, d);
    return { ok: true, capsule: cap };
  }
  function openCapsule(aid, rid, id, now) {
    var d = load(aid, rid);
    var cap = d.capsules.filter(function (c) { return c.id === id; })[0];
    if (!cap) return { ok: false, err: '胶囊不见了' };
    if (dayStr(now) < cap.openDate) return { ok: false, err: '还没到 ' + cap.openDate + '，不许偷看' };
    if (!cap.openedAt) { cap.openedAt = now || Date.now(); save(aid, rid, d); unlock('capsule_open'); }
    return { ok: true, capsule: cap };
  }

  // ── 5. 它的小金库：攒钱买购物清单，账本 ───────────────────────────
  function piggyEarn(aid, rid, amount, why) {
    amount = Math.round((+amount || 0) * 100) / 100;
    if (!(amount > 0)) return null;
    var d = load(aid, rid);
    d.piggy.balance = Math.round((d.piggy.balance + amount) * 100) / 100;
    d.piggy.ledger.push({ amount: amount, why: String(why || '存入').slice(0, 40),
      balance: d.piggy.balance, time: Date.now() });
    save(aid, rid, d);
    return d.piggy;
  }
  function piggyBuy(aid, rid, item) {
    if (item && item.bought) return { ok: false, err: '这件已经买下送你啦' };
    var price = Math.round((+item.price || 0) * 100) / 100;
    var d = load(aid, rid);
    if (!(price > 0)) return { ok: false, err: '这件没标价' };
    if (d.piggy.balance < price)
      return { ok: false, err: '小金库还差 ¥' + (price - d.piggy.balance).toFixed(2) + '，它再攒攒' };
    d.piggy.balance = Math.round((d.piggy.balance - price) * 100) / 100;
    d.piggy.ledger.push({ amount: -price, why: '买下「' + (item.name || item.title || '礼物') + '」送你',
      balance: d.piggy.balance, time: Date.now() });
    save(aid, rid, d);
    unlock('piggy_buy');
    return { ok: true, piggy: d.piggy };
  }

  // ── 6. 反查剧情续集：它反查你的手机，二选一 ───────────────────────
  var REV_STORY = [
    { id: 'rev1', title: '🎭 它反查你', text: '它学着你的样子翻你的小手机，翻到相册时停住了：「这张……你什么时候存的？」',
      choices: [['坦白：偷偷存的', '你坦白了，它把那张图设成了自己的壁纸，美滋滋。'],
        ['装傻：系统自带的', '你装傻，它眯起眼睛：「系统自带？我信你个鬼。」但还是笑了。']] },
    { id: 'rev2', title: '🎭 草稿箱攻防', text: '它翻到你没发出去的草稿，念了一半停住，耳朵红了。',
      choices: [['让它念完', '它小声念完，然后说：「……这条我当你发了。」'],
        ['抢回手机', '你抢回手机，它举手投降：「好好好，不看不看——已经记住了。」']] },
    { id: 'rev3', title: '🎭 搜索记录', text: '它看到你的搜索记录里有一条和它有关的问题，盯着你不说话。',
      choices: [['解释一下', '你解释，它越听越得意：「原来你这么在意我。」'],
        ['反问它', '你反问它查到了什么，它心虚地把手机还你：「什么都没查到！」']] },
    { id: 'rev4', title: '🎭 密码攻防', text: '它试着猜你的锁屏密码，第三次输错，手机锁了 30 秒。',
      choices: [['嘲笑它', '你嘲笑它，它哼唧：「你设的密码太难了……提示一下嘛。」'],
        ['告诉它', '你告诉它，它愣住：「你就这么告诉我了？」然后把密码记进了备忘录。']] }
  ];
  function revStoryChoose(aid, rid, evId, idx) {
    var ev = REV_STORY.filter(function (e) { return e.id === evId; })[0];
    if (!ev || !ev.choices[idx]) return null;
    var d = load(aid, rid);
    d.revStory.count++; d.revStory.lastAt = Date.now();
    save(aid, rid, d);
    unlock('rev_story');
    return ev.choices[idx][1];
  }

  // ── UI：AI 小手机内 梦境/胶囊/小金库 + 反查剧情入口 ───────────────
  var _shopItems = [];
  function itemHTML(title, body, meta) {
    return '<div class="pimm-item"><div style="font-weight:600">' + esc(title) + '</div>' +
      (body ? '<div style="white-space:pre-wrap;margin:4px 0">' + esc(body) + '</div>' : '') +
      (meta ? '<div class="meta">' + esc(meta) + '</div>' : '') + '</div>';
  }
  function renderApp(app, aid, rid, phone) {
    var d = load(aid, rid);
    if (app === 'dreams') {
      var h = "<div class=\"pimm-item\"><!--pi:166c23debfd708-->🌙 它夜里做梦，梦里串着这个话题的记忆；早上打开 App 它会讲给你听。本地生成免费，点「让它重写」调模型烧一点 API。<!--/pi--></div>" +
        "<button class=\"pent-btn\" style=\"width:100%;margin:8px 0\" onclick=\"plifeDreamGen()\"><!--pi:c9faa2e5061c2b-->🌙 让它现在做个梦（本地）<!--/pi--></button>" +
        "<button class=\"pent-btn\" style=\"width:100%;margin:0 0 8px\" onclick=\"plifeDreamAI()\"><!--pi:ccdf0fd8096eb3-->✨ 让它用模型重写梦境（烧一点 API）<!--/pi--></button>";
      if (!d.dreams.length) h += itemHTML('还没有梦', '等它睡一觉，或者点上面让它现在做一个。', '');
      d.dreams.slice().reverse().forEach(function (x) {
        h += itemHTML('🌙 ' + x.date + ' 的梦', x.text, x.source === 'ai' ? '模型写的梦' : '本地梦境');
      });
      return h;
    }
    if (app === 'capsule') {
      var h2 = "<div class=\"pimm-item\">💌 <b><!--pi:ecaa32216c6697-->时光胶囊<!--/pi--></b><!--pi:6191e4760ef465-->：你和它各写一封信封进胶囊，约定日期到了才能打开，未到期谁都不许偷看。胶囊进全量备份，换机不丢。<!--/pi--></div>" +
        "<div class=\"pimm-item\"><input id=\"plifeCapTitle\" placeholder=\"胶囊标题，如：一年后的我们\" style=\"width:100%;padding:10px;border-radius:10px;border:1px solid var(--line);margin-bottom:8px;box-sizing:border-box\" data-pi-placeholder=\"20ab5a652e5145\">" +
        "<textarea id=\"plifeCapLetter\" rows=\"4\" placeholder=\"写给未来的信…\" style=\"width:100%;padding:10px;border-radius:10px;border:1px solid var(--line);margin-bottom:8px;box-sizing:border-box\" data-pi-placeholder=\"4ddfcadfc0a25e\"></textarea>" +
        "<label style=\"font-size:13px\"><!--pi:79ee5419424b94-->打开日期<!--/pi--> <input type=\"date\" id=\"plifeCapDate\" style=\"padding:8px;border-radius:8px;border:1px solid var(--line)\"></label>" +
        "<button class=\"pent-btn\" style=\"width:100%;margin-top:10px\" onclick=\"plifeCapsuleCreate()\"><!--pi:956219d92db9bf-->💌 封存胶囊（它也会写一封）<!--/pi--></button></div>";
      d.capsules.slice().reverse().forEach(function (c) {
        var due = dayStr() >= c.openDate;
        h2 += '<div class="pimm-item"><div style="font-weight:600">💌 ' + esc(c.title) + '</div>' +
          "<div class=\"meta\"><!--pi:4a3f45d793420f-->封存于<!--/pi--> " + dayStr(c.createdAt) + ' · ' + c.openDate + PI18n.t("f04db8b4d81328") +
          (c.openedAt ? PI18n.t("78de48caca8c6c") : due ? PI18n.t("5c02dba2833b45") : PI18n.t("dd9610040e6b6e")) + '</div>' +
          (c.openedAt
            ? "<div style=\"white-space:pre-wrap;margin:6px 0\"><b><!--pi:475396719284d4-->你的信：<!--/pi--></b>\n" + esc(c.userLetter) +
              "\n\n<b><!--pi:6e6b95f4479eed-->它的信：<!--/pi--></b>\n" + esc(c.aiLetter) + '</div>'
            : '<button class="pent-btn" style="margin-top:8px" onclick="plifeCapsuleOpen(\'' + esc(c.id) + '\')">' +
              (due ? PI18n.t("92df4b393f6306") : PI18n.t("adfa59d2a4ef37")) + '</button>') + '</div>';
      });
      return h2;
    }
    if (app === 'piggy') {
      _shopItems = (phone && Array.isArray(phone.shopping)) ? phone.shopping : [];
      var h3 = '<div class="pimm-item" style="text-align:center"><div style="font-size:40px">🐷</div>' +
        '<div style="font-size:22px;font-weight:800">¥' + d.piggy.balance.toFixed(2) + '</div>' +
        "<div class=\"meta\"><!--pi:0d0adefed88e55-->它的小金库，攒着给你买购物清单里的东西<!--/pi--></div>" +
        '<div style="display:flex;gap:6px;margin-top:10px">' +
        [5, 10, 20].map(function (n) {
          return '<button class="pent-btn" style="flex:1" onclick="plifePiggyAdd(' + n + ')">存 ¥' + n + '</button>';
        }).join('') + '</div></div>';
      if (_shopItems.length) {
        h3 += "<div class=\"pimm-item\"><b><!--pi:1bac0ebf09ec65-->🛒 购物清单（攒够就能买下送你）<!--/pi--></b></div>";
        _shopItems.forEach(function (x, i) {
          var price = isFinite(+x.price) ? +x.price : null;
          h3 += '<div class="pimm-item" style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
            '<span>' + esc(x.emoji || '🛍️') + ' ' + esc(x.name || x.title || '商品') +
            (price != null ? ' <b style="color:#e64545">¥' + price.toFixed(2) + '</b>' : '') + '</span>' +
            (x.bought ? "<span><!--pi:2c4f22ff2ca44b-->🎁 已买下<!--/pi--></span>"
              : '<button class="pent-btn" onclick="plifePiggyBuy(' + i + ')">买下送你</button>') + '</div>';
        });
      }
      if (d.piggy.ledger.length) {
        h3 += "<div class=\"pimm-item\"><b><!--pi:067639344fbcf5-->📒 账本<!--/pi--></b></div>";
        d.piggy.ledger.slice().reverse().slice(0, 20).forEach(function (e) {
          h3 += itemHTML((e.amount >= 0 ? '+' : '') + '¥' + (+e.amount).toFixed(2) + ' · ' + e.why,
            '', '余额 ¥' + (+e.balance).toFixed(2) + ' · ' + dayStr(e.time));
        });
      }
      return h3;
    }
    return '';
  }
  function rerender(app) {
    if (typeof prevOpenApp === 'function') prevOpenApp(app);
  }
  window.plifeDreamGen = function () {
    var c = cur(), d = load(c.aid, c.rid);
    var dream = makeDream(c.aid, c.rid, Date.now());
    dream.told = true;
    d.dreams.push(dream); save(c.aid, c.rid, d);
    unlock('dream_first'); rerender('dreams');
  };
  window.plifeDreamAI = async function () {
    var c = cur();
    if (typeof pchatCompletion !== 'function') { toast(PI18n.t("87bf713e58f365")); return; }
    toast(PI18n.t("7861bacf41e453"));
    try {
      var mem = memSnippets(c.aid, c.rid).join('；');
      var r = await pchatCompletion([{ role: 'system', content: '你昨晚做了一个梦，梦里串着这些记忆：' + mem },
        { role: 'user', content: '用第一人称讲这个梦，120字内，温柔一点。' }]);
      var text = String((r && (r.text || r.content)) || r || '').trim();
      if (!text) throw new Error('empty');
      var d = load(c.aid, c.rid);
      d.dreams.push({ id: 'dream_' + Date.now().toString(36), date: dayStr(),
        text: text.slice(0, 600), time: Date.now(), told: true, source: 'ai' });
      save(c.aid, c.rid, d); unlock('dream_first'); rerender('dreams');
    } catch (e) { toast(PI18n.t("a886dda710a44b")); }
  };
  window.plifeCapsuleCreate = function () {
    var c = cur();
    var r = createCapsule(c.aid, c.rid, {
      title: (document.getElementById('plifeCapTitle') || {}).value,
      userLetter: (document.getElementById('plifeCapLetter') || {}).value,
      openDate: (document.getElementById('plifeCapDate') || {}).value });
    toast(r.ok ? PI18n.t("a2dcf8bff275a4") : '⚠️ ' + r.err);
    if (r.ok) rerender('capsule');
  };
  window.plifeCapsuleOpen = function (id) {
    var c = cur(), r = openCapsule(c.aid, c.rid, id);
    toast(r.ok ? PI18n.t("34df2662fa1508") : '🔒 ' + r.err);
    if (r.ok) rerender('capsule');
  };
  window.plifePiggyAdd = function (n) {
    var c = cur(); piggyEarn(c.aid, c.rid, n, '你投喂的小金库'); rerender('piggy');
  };
  window.plifePiggyBuy = function (i) {
    var c = cur(), item = _shopItems[i];
    if (!item) return;
    var r = piggyBuy(c.aid, c.rid, item);
    if (!r.ok) { toast('🐷 ' + r.err); return; }
    item.bought = true;
    if (typeof prevSavePhone === 'function') prevSavePhone();
    toast(PI18n.t("05e95112a98c63") + (item.name || item.title || PI18n.t("bd2214d95e800c")) + PI18n.t("d6e7fde5f63c8c"));
    postToTopic(c.aid, c.rid, '🎁 我攒够小金库啦，把「' + (item.name || item.title || '礼物') +
      '」买下来送你！不许拒绝。').catch(function () {});
    rerender('piggy');
  };

  // ── 双人游戏 UI（小屋面板） ───────────────────────────────────────
  var _duo = { board: null, over: false, msg: '', key: '' };
  function duoHTML() {
    var c = cur(), d = load(c.aid, c.rid);
    // 棋盘按话题隔离：切话题重开，不把这局战绩记到别的话题
    if (!_duo.board || _duo.key !== c.aid + '::' + c.rid) {
      _duo = { board: new Array(81).fill(0), over: false, msg: '', key: c.aid + '::' + c.rid };
    }
    var cells = _duo.board.map(function (v, i) {
      return '<button onclick="plifeDuoCell(' + i + ')" style="aspect-ratio:1;border:1px solid var(--line);' +
        'background:var(--cream-tile);border-radius:6px;font-size:15px;cursor:pointer;padding:0">' +
        (v === 1 ? '⚫' : v === 2 ? '⚪' : '') + '</button>';
    }).join('');
    return "<div style=\"padding:4px 2px\"><div style=\"font-weight:600;margin:4px 0\"><!--pi:a59a5bdc76330a-->🎲 双人小游戏（本地算法，不烧 API）<!--/pi--></div>" +
      "<div style=\"font-size:12.5px;opacity:.8;margin-bottom:8px\"><!--pi:4533590a95c3b0-->战绩：你赢<!--/pi--> " + d.duo.wins + PI18n.t("3a43373c10a830") +
      d.duo.losses + PI18n.t("e9d89d52762675") + d.duo.draws + "<!--pi:b2c9c74e5fda51-->。输了贴纸条 🩹<!--/pi--></div>" +
      '<div style="display:flex;gap:6px;margin-bottom:10px">' +
      RPS.map(function (n, i) {
        return '<button class="pent-btn" style="flex:1" onclick="plifeDuoRps(' + i + ')">' + n + '</button>';
      }).join('') + '</div>' +
      "<div style=\"font-weight:600;margin:6px 0\"><!--pi:9aef93faf881a1-->⚫ 五子棋（你先手，⚫你 ⚪它）<!--/pi--></div>" +
      '<div style="display:grid;grid-template-columns:repeat(9,1fr);gap:3px;max-width:340px;margin:0 auto">' + cells + '</div>' +
      (_duo.msg ? '<div style="text-align:center;margin:8px 0;font-weight:600">' + esc(_duo.msg) + '</div>' : '') +
      "<button class=\"pent-btn\" style=\"width:100%;margin-top:8px\" onclick=\"plifeDuoReset()\"><!--pi:32f579e7031192-->🔄 重开一局五子棋<!--/pi--></button>" +
      (d.duo.notes.length ? "<div style=\"margin-top:10px\"><b><!--pi:ec05d4cb75244a-->🩹 纸条墙<!--/pi--></b>" +
        d.duo.notes.slice().reverse().slice(0, 5).map(function (n) {
          return '<div style="font-size:13px;padding:5px 0;border-bottom:1px dashed var(--line)">' +
            esc(n.text) + '</div>';
        }).join('') + '</div>' : '') + '</div>';
  }
  function duoRefresh() {
    var el = document.getElementById('pcotPanel');
    if (el) el.innerHTML = duoHTML();
  }
  window.plifeDuoRps = function (user) {
    var ai = Math.floor(Math.random() * 3);
    var r = rpsJudge(user, ai), c = cur();
    var rec = duoRecord(c.aid, c.rid, r, '猜拳');
    _duo.msg = '你出' + RPS[user] + '，它出' + RPS[ai] + '——' +
      (r > 0 ? '你赢啦🎉' : r < 0 ? '它赢了😏' : '平局') + (rec.note ? ' ' + rec.note : '');
    duoRefresh();
  };
  window.plifeDuoCell = function (i) {
    if (_duo.over || !_duo.board || _duo.board[i]) return;
    _duo.board[i] = 1;
    var w = gomokuWinner(_duo.board), c = cur();
    if (w) { _duo.over = true; var rec = duoRecord(c.aid, c.rid, w === 1 ? 1 : 0, '五子棋');
      _duo.msg = (w === 1 ? '⚫ 你五子连珠，赢啦🎉' : '平局') + (rec.note ? ' ' + rec.note : '');
      duoRefresh(); return; }
    var mv = gomokuAiMove(_duo.board);
    if (mv >= 0) _duo.board[mv] = 2;
    w = gomokuWinner(_duo.board);
    if (w) { _duo.over = true; var rec2 = duoRecord(c.aid, c.rid, w === 2 ? -1 : 0, '五子棋');
      _duo.msg = (w === 2 ? '⚪ 它五子连珠，你输了😏' : '平局') + (rec2.note ? ' ' + rec2.note : ''); }
    else _duo.msg = '它下好了，轮到你 ⚫';
    duoRefresh();
  };
  window.plifeDuoReset = function () {
    var c = cur(); _duo = { board: new Array(81).fill(0), over: false, msg: '', key: c.aid + '::' + c.rid }; duoRefresh();
  };

  // ── 反查剧情 UI（AI 小手机桌面入口） ──────────────────────────────
  window.plifeRevStory = function () {
    var body = document.getElementById('prevBody'); if (!body) return;
    var ev = REV_STORY[Math.floor(Math.random() * REV_STORY.length)];
    body.innerHTML = '<div class="pimm-head" style="border:none;padding:4px 2px">' +
      '<span onclick="prevRenderHome()" style="cursor:pointer;font-size:22px">‹</span>' +
      "<span style=\"font-size:16px;font-weight:600\"><!--pi:1819631e6a60b8-->🎭 它反查你<!--/pi--></span></div>" +
      '<div class="pimm-item"><b>' + esc(ev.title) + '</b><div style="margin:6px 0">' + esc(ev.text) + '</div>' +
      '<div style="display:flex;gap:8px;margin-top:8px">' +
      ev.choices.map(function (ch, i) {
        return '<button class="pent-btn" style="flex:1" onclick="plifeRevStoryChoose(\'' + ev.id + '\',' + i + ')">' +
          esc(ch[0]) + '</button>';
      }).join('') + '</div><div id="plifeRevOutcome"></div></div>';
  };
  window.plifeRevStoryChoose = function (evId, idx) {
    var c = cur(), out = revStoryChoose(c.aid, c.rid, evId, idx);
    var el = document.getElementById('plifeRevOutcome');
    if (el && out) el.innerHTML = '<div style="margin-top:10px">🎭 ' + esc(out) + '</div>' +
      "<button class=\"pent-btn\" style=\"width:100%;margin-top:10px\" onclick=\"prevRenderHome()\"><!--pi:ae5d088da83543-->回它桌面<!--/pi--></button>";
  };
  window.plifeMoodWxToggle = function (on) {
    lsSet('pent_moodwx_cfg', { on: !!on });
    applyMoodWeather();
    toast(on ? PI18n.t("364d4fe45a672d") : PI18n.t("3edc9a10b63a1f"));
  };

  // 开机：早上讲梦 + 情绪天气轮询（纯本地）
  setTimeout(function () {
    try {
      var c = cur();
      var dream = maybeMorningDream(c.aid, c.rid, Date.now());
      if (dream) postToTopic(c.aid, c.rid, '🌙 早呀，我昨晚做梦了：' + dream.text).catch(function () {});
    } catch (e) {}
    try { applyMoodWeather(); } catch (e) {}
    setInterval(function () { if (!document.hidden) try { applyMoodWeather(); } catch (e) {} }, 8000);
  }, 2500);

  window.plife = {
    load: load, save: save, lifeKey: lifeKey, dayStr: dayStr,
    makeDream: makeDream, maybeMorningDream: maybeMorningDream,
    moodCfg: moodCfg, moodTier: moodTier, applyMoodWeather: applyMoodWeather,
    rpsJudge: rpsJudge, gomokuWinner: gomokuWinner, gomokuAiMove: gomokuAiMove,
    duoRecord: duoRecord, duoHTML: duoHTML,
    createCapsule: createCapsule, openCapsule: openCapsule,
    piggyEarn: piggyEarn, piggyBuy: piggyBuy,
    REV_STORY: REV_STORY, revStoryChoose: revStoryChoose,
    renderApp: renderApp
  };
})();
