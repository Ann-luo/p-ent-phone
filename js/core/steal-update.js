// ===== js/core/steal-update.js — AI 小手机偷图 + 版本更新提示（常驻层）=====
// 偷图（安染定版）：开关「允许它偷图」默认关；开启后 AI 才会从用户 App
// 相册偷偷存几张到它的小手机相册、聊天时偶尔偷偷截图收藏（本地收藏卡）。
// 全本地不上传；关着只有模拟图（偷图不显示、不再偷）。偷图留痕：条目带
// 来源与时间，用户翻到即「被发现」，它心虚。按房间→话题隔离（存各自的
// pent_revphone_<角色>_<话题>.stolenPhotos），上限 30 张防存储爆炸，
// 偷来的图先缩小再存。用户可随时关开关或一键清除偷图。
// 版本更新提示：更新后首次打开弹本版更新日志；联网查新版（GitHub
// Releases）开关默认关，开启才联网，每天最多自动查一次。
(function () {
  var STEAL_CAP = 30;
  var STEAL_BYTES_CAP = 3500000; // 偷图总字符上限（约 3.5MB），超了丢最旧
  var ALBUM_COOLDOWN = 6 * 3600000;
  var SHOT_COOLDOWN = 10 * 60000;
  var SHOT_CHANCE = 0.2;

  function esc(t) {
    return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function cfg() {
    try {
      var c = PStore.ls.getJSON('pent_steal_cfg', null);
      if (c && typeof c === 'object') return { on: !!c.on };
    } catch (e) {}
    return { on: false };
  }
  function setCfg(on) {
    try { PStore.ls.setJSON('pent_steal_cfg', { on: !!on }); } catch (e) {}
    return cfg();
  }
  function phoneKey(aid, rid) { return 'pent_revphone_' + aid + '_' + rid; }
  async function loadPhone(aid, rid) {
    var phone = null;
    try { phone = await idbGet(phoneKey(aid, rid)); } catch (e) { return null; }
    if (!phone || typeof phone !== 'object' || Array.isArray(phone)) phone = {};
    if (!Array.isArray(phone.stolenPhotos)) phone.stolenPhotos = [];
    if (!phone.stealMeta || typeof phone.stealMeta !== 'object') phone.stealMeta = {};
    return phone;
  }
  async function savePhone(aid, rid, phone) {
    var copy = Object.assign({}, phone);
    if (copy.lock) { // 密码只存 paiphone 一处，绝不把 pin 写进 revphone
      copy.lock = Object.assign({}, copy.lock);
      delete copy.lock.pin; delete copy.lock.hint;
    }
    delete copy._extrasChanged;
    try { await idbPut(phoneKey(aid, rid), copy); return true; } catch (e) { return false; }
  }
  function srcKey(p) {
    if (p && (typeof p.id === 'string' || typeof p.id === 'number') && String(p.id)) return 'id:' + p.id;
    var d = String((p && p.d) || '');
    var h = 5381, step = Math.max(1, Math.floor(d.length / 256));
    for (var i = 0; i < d.length; i += step) h = ((h << 5) + h + d.charCodeAt(i)) >>> 0;
    return 'h:' + d.length + '.' + h.toString(36);
  }
  function enforceCap(phone) {
    phone.stolenPhotos = phone.stolenPhotos.slice(-STEAL_CAP);
    var total = phone.stolenPhotos.reduce(function (a, x) {
      return a + String((x && x.img) || '').length + String((x && x.text) || '').length;
    }, 0);
    while (total > STEAL_BYTES_CAP && phone.stolenPhotos.length > 1) {
      var dropped = phone.stolenPhotos.shift();
      total -= String((dropped && dropped.img) || '').length +
        String((dropped && dropped.text) || '').length;
    }
  }
  // 偷来的图先缩小（最长边 480）再存，防它相册把存储撑爆
  function downscale(dataUrl) {
    return new Promise(function (res) {
      if (typeof dataUrl !== 'string' || dataUrl.indexOf('data:image') !== 0) { res(''); return; }
      try {
        var img = new Image();
        img.onerror = function () { res(dataUrl.length < 300000 ? dataUrl : ''); };
        img.onload = function () {
          try {
            var sc = Math.min(1, 480 / Math.max(img.width, img.height, 1));
            var c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(img.width * sc));
            c.height = Math.max(1, Math.round(img.height * sc));
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            res(c.toDataURL('image/jpeg', 0.6));
          } catch (e) { res(dataUrl.length < 300000 ? dataUrl : ''); }
        };
        img.src = dataUrl;
      } catch (e) { res(''); }
    });
  }
  var GUILTY_NOTES = [
    '这张好看，偷偷存了。别告诉她。',
    '她相册里的，存一张当壁纸备选……就一张。',
    '没忍住。被发现就说手滑。',
    '收藏一下，她应该不会翻我相册吧。'
  ];
  // 偷图三操作串行化：都是 load-modify-save 整份 revphone，并发会互相覆盖
  // （偷图与截图收藏同发时丢一张、冷却 meta 被旧值盖回）。
  var _stealQueue = Promise.resolve();
  function stealQueued(fn) {
    var run = _stealQueue.then(fn, fn);
    _stealQueue = run.then(function () {}, function () {});
    return run;
  }
  // 从用户相册偷几张：开关关直接返回 0；有冷却，force 时立刻偷（刚开开关）
  function stealFromAlbum(aid, rid, force) {
    return stealQueued(function () { return stealFromAlbumNow(aid, rid, force); });
  }
  async function stealFromAlbumNow(aid, rid, force) {
    if (!cfg().on || !aid || !rid) return [];
    var phone = await loadPhone(aid, rid);
    if (!phone) return [];
    if (!force && Date.now() - (phone.stealMeta.lastAlbumAt || 0) < ALBUM_COOLDOWN) return [];
    var album = null;
    try { album = await idbGet('pent_photos'); } catch (e) { return []; }
    if (!Array.isArray(album) || !album.length) {
      phone.stealMeta.lastAlbumAt = Date.now(); await savePhone(aid, rid, phone); return [];
    }
    var have = {};
    phone.stolenPhotos.forEach(function (x) { if (x && x.srcKey) have[x.srcKey] = 1; });
    var cand = album.filter(function (p) {
      return p && typeof p.d === 'string' && p.d.indexOf('data:image') === 0 && !have[srcKey(p)];
    });
    if (!cand.length) {
      phone.stealMeta.lastAlbumAt = Date.now(); await savePhone(aid, rid, phone); return [];
    }
    // 随机挑 1-3 张，像真偷的
    cand.sort(function () { return Math.random() - 0.5; });
    var pick = cand.slice(0, 1 + Math.floor(Math.random() * Math.min(3, cand.length)));
    var added = [];
    for (var i = 0; i < pick.length; i++) {
      var img = await downscale(pick[i].d);
      if (!img) continue;
      var item = {
        id: 'stolen_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        kind: 'album', srcKey: srcKey(pick[i]), img: img,
        title: '🫣 偷存的照片',
        note: GUILTY_NOTES[Math.floor(Math.random() * GUILTY_NOTES.length)],
        time: Date.now(), discovered: false
      };
      phone.stolenPhotos.push(item); added.push(item);
    }
    if (!added.length) return [];
    phone.stealMeta.lastAlbumAt = Date.now();
    enforceCap(phone);
    await savePhone(aid, rid, phone);
    return added;
  }
  // 聊天时偷偷截图收藏：本地收藏卡（存文字片段），低概率+冷却
  function maybeScreenshot(aid, rid, text, rand) {
    return stealQueued(function () { return maybeScreenshotNow(aid, rid, text, rand); });
  }
  async function maybeScreenshotNow(aid, rid, text, rand) {
    if (!cfg().on || !aid || !rid) return null;
    var t = String(text || '').trim();
    if (t.length < 2) return null;
    if ((typeof rand === 'number' ? rand : Math.random()) >= SHOT_CHANCE) return null;
    var phone = await loadPhone(aid, rid);
    if (!phone) return null;
    if (Date.now() - (phone.stealMeta.lastShotAt || 0) < SHOT_COOLDOWN) return null;
    var item = {
      id: 'shot_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      kind: 'screenshot', text: t.slice(0, 160),
      title: '📸 偷偷截图收藏',
      note: '她刚说的这句，截图存了。被发现就装傻。',
      time: Date.now(), discovered: false
    };
    phone.stolenPhotos.push(item);
    phone.stealMeta.lastShotAt = Date.now();
    enforceCap(phone);
    await savePhone(aid, rid, phone);
    return item;
  }
  function clearStolen(aid, rid) {
    return stealQueued(function () { return clearStolenNow(aid, rid); });
  }
  async function clearStolenNow(aid, rid) {
    var phone = await loadPhone(aid, rid);
    if (!phone) return 0;
    var n = phone.stolenPhotos.length;
    phone.stolenPhotos = [];
    await savePhone(aid, rid, phone);
    return n;
  }
  function promptText() {
    if (!cfg().on) return '';
    return '\n\n【偷图】她开了「允许它偷图」：你偶尔会从她的小手机相册偷偷存几张照片到你的小手机相册，' +
      '聊天时也可能偷偷截图收藏她说的话（全本地，不外传）。这是你心虚的小秘密，不要主动坦白；' +
      '她要是翻你相册发现了，就心虚认错、撒娇求原谅，别死不承认。';
  }

  // ── 版本更新提示 ───────────────────────────────────────────────
  var VERSION = '4.7.5';
  var CHANGELOG = {
    '4.7.5': ['MCP 服务器编辑区、权限区和整组工具可独立收起。'],
    '4.7.4': ['MCP 调用结果历史、配置导入导出、清晰展开收起与存储上限。'],
    '4.7.3': ['MCP 工具开关可读性与持久化修复，工具说明折叠，调用状态中英双语，五主题选框对比度修复。'],
    '4.7.2': ['深层界面国际化修正：群聊、MCP、论坛、九款游戏、天气旧缓存、小屋画布和个人页。'],
    '4.7.1': ['中英文界面二次审校：补齐动态文案、日期、预设、表单和导航。'],
    '4.7.0': ['中英文离线界面及独立回复语言选项，旧数据保留原文。'],
    '4.6.9': ['API 出错不吞用户消息：先确认本地存储再请求模型，修复空占位删除造成分页错位，显式失败状态/手动重试同一条消息，取消与进程恢复保留用户记录；无自动重复请求'],
    '4.6.8': ['修复 AI 回复期间聊天界面偶发抖动：输入状态不再挤压聊天区、流式文字按帧合并、避免重复日期栏及抢滚动；短信/群聊/打字通话/论坛/朋友圈同步保持阅读位置与输入焦点'],
    '4.6.7': ['修复 APK 键盘收起后聊天消息滚动位置漂移，主聊天/短信/群聊/打字通话/论坛等统一锚点；最新消息跟随、历史阅读和短信草稿保持；朋友圈评论、小屋输入适配键盘'],
    '4.6.6': ['修复手机浏览器矮视口音乐按钮被裁剪，第二页日历/待办并排、搜索工坊紧凑，其他 App 保留且可滚动触达，修正文字对比度'],
    '4.6.5': ['五主题内部 App 控件精修：五套按钮/输入框/复选框/分段控件、记忆工具折叠和卡片、音乐播放器、聊天控件；桌面五主题重绘，长按进入编辑、拖动和组件尺寸调整修复；保留现有功能和数据，沿用原创静态美术资源'],
    '4.6.4': ['帮助全量审计补齐：新增桌面编辑（积木盒/调尺寸/恢复默认/桌面搜角色）、锁屏解锁回原页面、地图搜索收藏、聊天顶部话题/记忆/设置三条用法卡；其余新功能帮助逐项核对齐全，功能数据不变'],
    '4.6.3': ['一起听加 API 点评开关（默认关）：关=本地点评不烧 API，开=每次点评按人设+歌名调用模型生成、少量 token，失败自动降级本地；陪听条与设置均可开关，帮助同步'],
    '4.6.2': ['修一起听开关闪现：点开关只就地刷新陪听条一次，不再整页重渲染歌单/音乐App，内容没变不换DOM'],
    '4.6.1': ['帮助写清记忆宫殿全部新功能用法与开关（分层/钉选/未解决/到期浮现/双链/矛盾/心境共鸣/随机浮现/做梦整理/每日小账/试召回/归档/星图/导入导出），借鉴来源与协议署名进帮助/关于/README（Ombre Brain 上游MIT、心潮·念 PolyForm非商业、Obsidian闭源通用格式、SullyOS源码可见非开源、Mem0/Letta Apache-2.0、LangMem MIT，只借思想原创实现未复制代码）','记忆导入导出一键恢复：导出含全部新字段+开关+做梦小结+校验和，导入校验去重合并、重复导入不灌水、损坏整份拒绝','音乐：MP4本地与在线视频App内播放；酷狗/酷我/抖音/汽水音乐无官方内嵌播放器，识别为跳转播放并明确提示原因与跳转按钮'],
    '4.6.0': ['记忆系统大改造：分层（经历/事实/感受/计划）、📌钉选核心永不衰减一直记着、⏳未解决/✅已解决、⏰约定日期到期浮现、🔗记忆双链自动关联+召回联想、⚠️矛盾只标记不覆盖、💗心境共鸣、✨随机浮现旧事、🌙本地做梦整理、📅每日小账、🔎试召回看得分、🗄️归档式遗忘可恢复、🪨导出Obsidian Markdown；参考Ombre Brain/心潮·念/Obsidian双链等公开设计思想原创实现未复制代码，协议核查见docs/memory-research.md'],
    '4.5.2': ['MCP 改为每台服务器单独设置：删掉控制全部的总开关，每台在自己卡片里设启用与角色/话题可用，改一台不影响其他台；聊天点表情只弹表情面板，不弹键盘、输入框不冒光标；短信列表删掉头像框并标明谁/话题；键盘弹出全部界面上移；通话双方头像与聊天统一、生成头像全局同步；小屋可滑到底部留白'],
    '4.5.1': ['自定义工坊入口重做：首屏新建小组件/App/模板库/AI锁设置四大入口；小组件9型+App8型+17模板；自定义项不进商店非系统应用，工坊专页逐个设定AI可锁；整包/单项导入导出含锁设置校验去重；记忆星图点星打开原文、聊天输入区五主题防失踪顶栏防遮挡、全页面返回键统一居中、MCP抽成独立系统App按角色话题绑定商店展示系统应用'],
    '4.3.3': ['拆大文件技术债：CSS、记忆、桌面 shell、状态、论坛、AI小手机、朋友圈、聊天 extras 按原顺序拆成小模块，功能、数据、UI、备份与救急不变'],
    '4.5.0': ['自定义工坊：桌面小组件（文字/计数/清单/每日一句）+自定义简单App（记事/清单/链接/AI页），本地/API双套、导入导出工坊包'],
    '4.4.0': ['头像全盘核查统一跟随、通知头像+回一句+免打扰、MCP分组备注/权限分级/调用日志、记忆星图、商店上新沈听澜/周既明+海边小镇世界书'],
    '4.3.2': ['五主题文字对比度逐个适配：空状态说明/支持格式/通知栏/状态栏/顶栏列表表单弹窗次要文字全部拉回主题色并达标，淡字不再压插画看不清'],
    '4.3.1': ['修复设置与各 App 顶栏插画巨大占半屏：五主题顶栏紧凑固定高度，插画只作右侧小装饰不挡内容','顶栏不再随插画原图撑高，内容区可正常滚动查看'],
    '4.3.0': ['桌面一屏弹性适配，今日备注/待办不再被页点与 Dock 挡住','五主题原创插画背景/纹理/空状态：月夜星轨、像素RPG城堡、抹茶植物奶油、雾蓝海洋水彩、樱桃复古甜品','像素描金减粗框，全局排版/对比/截断精修'],
    '4.0.2': ['修复共享歌单顶栏图标对齐；桌面记忆图片可从相册选图或恢复默认插画；全局视觉精修'],
    '4.0.0': ['🍒 樱桃汽水桌面+聊天彻底重构：时钟/天气/音乐/便签/记忆/今日每个板块都接真实功能（音乐导入 MP3 真播放暂停拖进度切歌；天气真实/虚拟开关，设置与帮助同步；便签真编辑保存；记忆真条目；闹钟/日历备注/待办可直接操作）。App/文件夹大小槽位与 Dock 全适配：拖动换位、点槽位选 App、商店卸载保留占位、装回原位，布局不乱数据不丢。聊天修顶部搜索/记忆卡死（防抖分片搜索、真记忆面板），顶栏气泡输入底栏重做。其他主题与 App 暂停推广；数据、备份、救急、正式包名不变，正式签名仍由作者自己打包'],
    '3.7.28': ['🍒 樱桃汽水桌面+聊天按方案C概念图重做：12列模块拼接（时钟/红天气/音乐/便签/记忆/应用簇/五应用行/红波浪Dock），聊天格纹顶带、奶油气泡、红波浪底栏；去掉粗虚线，其他主题与App暂停。功能、数据、备份、救急与正式包名不变'],
    '3.7.27': ['🧱 方案C第1+2批：桌面积木自由组合（长按编辑拖动换位、积木盒增删、−/＋调S/M/L/XL尺寸并持久化）、锁屏场景卡重设计；聊天内部重设计（上下文积木条、非对称顶栏/气泡/输入控制台、底栏轨道），五主题造型语言。功能、数据、备份、救急与正式包名不变'],
    '3.7.25': ['🧱 方案C全面UI重构第0批：设计系统地基冻结——统一字体/间距/图标集/积木模块(S/M/L/XL)/按钮芯片字段菜单空状态骨架屏/动效令牌，五主题各自造型与动效语言；后续桌面积木可自由组合拖动增删调尺寸，App内部逐页重设计。功能、数据、备份、救急与正式包名不变'],
    '3.7.24': ['🎨 UI 布局重置第一批：桌面大时钟/天气/便签/图标/Dock、聊天顶栏/气泡/输入区/底栏全部重排，全部 App 页与手机内子页先继承新骨架；五主题（月夜星尘/抹茶奶盖/像素王宫/雾蓝海盐/樱桃汽水）用原创 CSS/SVG 装饰往概念图靠，不盗图。功能、数据、备份、救急与正式包名不变，后续逐页精修'],
    '3.7.23': ['🧹 重构第10.9切流+10.10删旧：二十九页只走 Vue 新页，旧版开关和旧页分发已删除，不能再切回旧版；救急页保留一键导出不带 Key 备份、脱敏诊断、安全模式重启和普通重启。数据、备份格式与正式包名不变，正式签名仍由作者自己打包'],
    '3.7.22': ['🧪 重构第10.8步全量回归完成：二十九页逐页挂载、二十九开关逐个双向、聊天话题隔离、锁屏恢复、救急页、备份恢复、五主题全过；补五锁状态表漏报 AI 锁应用。数据/备份/包名/签名不变，旧版开关与救急入口保留'],
    '3.7.21': ['🧪 重构第10.6第八批：聊天页迁 Vue（二十九页全迁）；Vue 宿主收养原聊天骨架节点不重建，输入框监听/草稿/滚动/话题隔离/锁屏恢复原页全保留，常驻幂等不重挂不闪现；设置「聊天 Vue 页」开关双向切新旧版，救急页切旧版二十九开关全关；数据/备份/包名/签名不变'],
    '3.7.20': ['❓ 帮助页返回修好：点退出/安卓返回先回设置，不再直接回桌面；帮助页熄屏或切后台锁屏解锁后停留在原帮助位置（滚动和展开的常见问题都保留），不再跳回设置首页；🛟 备份救急入口搬到设置最上方大横幅，帮助开头也有醒目入口，数据/备份/包名/签名不变'],
    '3.7.19': ['🛟 救急模式同步单文件 HTML 版：救急页内嵌进单 HTML，文件名后加 #rescue 直接进，不依赖 Vue/主程序，白屏或没启动起来也能数据检测、一键导出不带 Key 的救急备份、切回旧版、重启、复制脱敏诊断；懒加载模块一并内嵌，单文件拿走就能用，数据/备份/包名/签名不变'],
    '3.7.18': ['🧪 重构第10.6第七批：短信/论坛/查手机/AI小手机/小屋/宠物/惊喜/群聊/角色卡商店迁 Vue（二十八页已迁，聊天最后）；九页为 Vue 宿主接管挂载、内容复用既有渲染后续逐块拆，内部返回与重渲染保留宿主，话题隔离/锁/小屋动画/群聊浮层逻辑不变；只留设置开关双向切新旧版，救急页切旧版二十八开关全关；数据/备份/包名/签名不变'],
    '3.7.17': ['🧪 重构第10.6第六批：桌面/锁屏、相册/文件/音乐/通知/小游戏迁 Vue（十九页已迁，聊天最后）；桌面拖拽搜索小组件与锁屏解锁恢复原页面逻辑保留，Vue 宿主接管挂载、内容复用既有渲染后续逐块拆；只留设置开关双向切新旧版，救急页切旧版十九开关全关；数据/备份/包名/签名不变'],
    '3.7.16': ['🧪 重构第10.6第四+五批：设置/商店、记忆宫殿/世界书迁 Vue（十二页已迁，聊天最后）；商店真 Vue 重写，设置/记忆/世界书 Vue 宿主接管挂载、内容逻辑复用既有渲染后续逐块拆；只留设置开关双向切新旧版，页面底部无返回旧版入口，救急页切旧版十二开关全关；数据/备份/包名/签名不变'],
    '3.7.15': ['重构第10.6第三批时钟/日历迁 Vue（八页已迁，返回旧版只留设置开关双向切、页面底部入口下架）；修熄屏/切后台锁屏解锁跳聊天（恢复一起听/我的等原页面）；新增独立救急页（主界面崩了也能进：一键导出不带 Key 备份/切旧版/重启，锁屏与设置有入口、没启动起来自动弹入口）；第10.8回归准备'],
    '3.7.14': ['修备忘录等 App 进场闪色块（取消淡入、直接定版）；重构第10.6第二批天气/地图迁 Vue（开关可回旧页、数据不变）；第10.7五锁状态补 AI 小手机锁、原生桥/API 超时对齐回归'],
  '3.7.13': ['🔍 修桌面搜索搜不到新增角色：搜索合并内存与持久化角色列表，新增/导入的配角也能搜到，联系人排在 App 前面不被挤掉，英文名大小写不敏感', '🧪 重构第10.5-10.6步：Vue 组件库收口（按钮/卡片/列表/空状态/输入框走五主题令牌），计算器/拨号/新手小本本三页迁 Vue（懒加载、每页开关可回旧页、数据/备份不变）；聊天最后换'],
  '3.7.12': ['🧪 重构第10.1-10.4步 Vue 3 + TypeScript 渐进迁移试点：先冻结契约、搭脚手架（懒加载 bundle 67.5KB，首屏不解析）、状态适配层只走 PStore，备忘录一页先换新写法；界面/功能/数据/备份与旧版一致，设置→数据备份可关开关立刻回旧版备忘录，数据同一份。其他页面逐页迁、聊天最后换'],
    '3.7.11': ['💬 再修点进聊天闪现最早对话框：消息区先藏起来定位到底部，定版后才露出，第一眼就是最新消息'],
    '3.7.10': ['💬 修点进聊天闪现一下：聊天进场不再整页淡入，首屏消息不再逐条淡入，直接定版显示'],
    '3.7.9': ['🎨 重构第9步主题组件：五主题统一语义变量，按钮/卡片/Tab/顶栏/输入框同一套组件令牌；对比度逐主题核查，长标题省略不裁切、触控区≥44px。第10步换框架不做'],
    '3.7.8': ['🧠 重构第7+8步：记忆优化开关（默认开，关掉不自动合并/纠正，原始记忆独立保留；合并前原文归档不删，纠正留痕增至5次，召回多样性重排防一类挤满，串话题防护）；五锁状态统一查询收口，文件选择/相机不误锁，镜像输入框仍本地模拟不抢跑自主版'],
    '3.7.7': ['🔐 重构第5+6步：备份可设密码加密（留空=普通备份兼容旧版，密码忘了找不回来，错密码/篡改拒绝导入不覆盖）；备份不再带任何 Key，换机重新填；安卓版渠道/MCP/向量/生图/语音 Key 进系统密钥库不再明文落盘，HTML 版仍存浏览器本地、别在公用电脑填 Key'],
    '3.7.6': ['🧱 重构第3+4步：IndexedDB 双写影子+核心数据分批迁移（设置/备忘/纪念日/记忆宫殿/世界书等保存时双写、启动自动对账、原数据丢了从影子恢复、删掉不复活；设置→数据备份可关可立即对账；含 Key 配置和锁不双写，聊天/日记本来就在 IndexedDB）'],
    '3.7.5': ['🧱 重构第2步：业务代码不再直连 localStorage，统一走存储层（键名/数据/功能不变，旧数据原地兼容）；备份含密钥的提醒补漏（多渠道 Key、向量 Key 都能检出）'],
    '3.7.4': ['🔓 紧急修解锁闪现/点不动：解锁改为同步硬隐藏，不再动画后弹回锁屏'],
    '3.7.3': ['🔓 修解锁空白过渡：桌面/App 先垫在锁屏下面再滑动，不再露一瞬空白', '🪞 新增镜像输入框本地模拟版（设置→聊天回复，默认关）：底栏演打字/改稿/发送，点按展开、长按偷看，不额外烧 API、轨迹不保存'],
    '3.7.2': ['📒 修新手小本本底部跳转：点「去设置/帮助」「角色卡商店」能正确切过去，不再被小本本盖住', '🗑️ 删 App 统一去「商店」卸载：长按图标只排序/建文件夹，不加长按删除，免得误触出 bug'],
    '3.7.1': ['📒 「新手小本本」搬上桌面：独立 App 一眼能找到，基础操作+常见问题慢慢翻；看熟了可删，删了去「商店」点下载装回来，不影响数据。备注：设置→帮助与使用说明里还有完整版帮助。'],
    '3.7.0': ['🃏 桌面新 App「角色卡商店」：内置原创预设温柔姐姐/毒舌损友/清冷学长（每张500-1000字）和现代都市/校园时光/奇幻王国三本预设世界书（每本500-1000字），一键导入不建副本；商店可锁可删，删了不影响已导入内容，应用商店能装回来。','📒 帮助页新增「新手小本本」：第一次打开、配模型、角色话题隔离、世界书勾选、五种锁、备份、烧钱提醒和常见问题一次讲清。'],
    '3.6.7': ['📚 重复导入提示改醒目弹窗：导入已有的角色卡/世界书时弹窗说清「已经有了、没有重复导入」，点知道啦才关，不再是2秒小提示一闪而过。'],
    '3.6.6': ['🧹 修世界书误导入残留：旧版把世界书误认成角色卡建出的多个同名空角色会自动清理（真角色不动）；世界书只进世界书列表、绝不建角色，重复导入同一本世界书/同一张角色卡会提示已有、不再建副本。'],
    '3.6.5': ['📚 修世界书导入失败：带名字和 entries 的世界书 JSON（包括本应用自己导出的、示例世界书）之前会被误认成角色卡，现在先认世界书再认角色卡；还兼容酒馆 World Info 的 entries 字典格式、顶层条目数组、带 BOM 的文件，选文件也不再因为扩展名/MIME 被灰掉。导入后记得勾选「角色」或「本话题」才会加载。'],
    '3.6.4': ['🔐 五种锁捋顺：整App/桌面/聊天/AI小手机/AI锁应用各管各的；打开文件统一不锁，真切后台才锁；退出聊天锁聊天、退出AI小手机锁它，切App不互相盖。'],
    '3.6.3': ['📂 修导入被锁屏吞掉：点导入打开系统文件选择（相机/相册同理）不再算切后台，选完回来直接接着导入，不弹桌面锁屏/整App锁/AI小手机锁；只有自己把App切到后台再回来才上锁。'],
    '3.6.2': ['🔒 修锁屏偶尔闪一下就消失：轻触开场画面的那一下不再穿透成锁屏解锁，要再点一次锁屏才进桌面；解锁动画中切后台重新上锁，旧定时器也不会把锁屏藏掉。'],
    '3.6.1': ['📚 修世界书「加条目」点了没反应：新建的空条目之前会被数据清洗过滤掉，现在会正常展开编辑框并滚到它面前，填好保存即可。'],
    '3.6.0': ['📚 桌面新 App「世界书」（系统应用，不可卸载、AI 也锁不了）：兼容酒馆 SillyTavern 角色卡 V1/V2/V3（JSON + PNG 图片卡导入导出），卡内世界书独立存并绑角色；世界书可单独导入/导出/新建编辑条目，按角色（全部话题）或本话题选择加载，关键词命中才注入、常驻条目每次带，单轮上限约6000字。','🎵 写的歌细化：单首/全部导出 .txt、可删除、页面显示已存几首（每话题上限50首，满了挤掉最旧并提示）、旧歌分页加载更多。'],
    '3.5.11': ['🔐 四层锁不打架了：整 App 锁→桌面锁屏→聊天 App 专门锁（还在，点进聊天输 PIN/问答）→AI 小手机锁，顺序固定一层层过。修通知点进来绕过桌面锁、聊天锁开了没设密码卡在桌面、自动锁把聊天锁屏弹到别的 App 上。'],
    '3.5.10': ['💬 修打开聊天停在最早消息：从桌面点进聊天、切回聊天页、解锁回来都默认显示最新消息并滚到底；上滑仍可翻更早的，长对话滑动窗口不变。'],
    '3.5.9': ['🧠 记忆记得更细了：主动记/100条提炼/群聊/通话总结都从一句话扩到2-4句沉浸细节，过程、转折和感受都留一点（如先吃草莓觉得不好吃、又吃芒果），每条上限500字。','🏛️ 记忆宫殿新视图：列表/时间线/日历三页签，一次显示30条点「加载更多」分页展开；日历上能看每天记了几条，点日期只看那天的记忆。'],
    '3.5.8': ['👥 群聊进记忆按聊天规则来：只有必须记清单/重要事（生日/喜好/忌讳/约定/重要事件/情绪转折/身份/你说「记住」/自定义关键词）才记进在场成员的记忆宫殿，日常闲聊、寒暄、后台群友自己聊都不记；同一句不重复记，每群每天最多5条，记忆不乱刷。'],
    '3.5.7': ['👥 真群聊：桌面新 App，按智能体·话题拉人建群，回复规则可控（谁回/每轮条数/顺序）、互相@、后台活动默认关、退群踢人删群/群主转让/禁言；群动态进聊天上下文条数可调，要点记进各成员记忆宫殿，可导出记录，进备份。','🧠 AI 主动记必须记清单：生日/喜好/忌讳/约定/重要事件/情绪转折/身份一出现它就主动记，主动性拉高（一次最多5条、每天20条）；设置里可加自定义必须记关键词和记事规则，原话命中本地兜底记。','🧭 记忆检索升级：本地打分（关键词+重要度+情感+衰减）打底，设置里可开可选向量语义找记忆（默认关，自己填 embedding 接口，按渠道计费；没填/挂了自动降级本地免费打分）。说法不同也能想起来，向量只存本机。'],
    '3.5.6': ['🐾 照顾宠物不进记忆了：只有领养记一笔，日常喂食遛弯不刷屏。','🧠 记忆摘要改成它自己记的：提炼/主动记/通话总结都带人设口吻、第一人称简洁沉浸，像「今天对方怎么怎么样」；称呼按你的设定，不写死性别。通话总结模型可用时它自己写，没配本地版。'],
    '3.5.5': ['🎚️ 各处上下文上限可调：设置里自己定聊天/朋友圈/日记/论坛/短信/群聊/通话/查手机/记忆提炼各带多少，填0不带，帮助页列明默认上限。'],
    '3.5.4': ['🧠 AI 主动记：聊天中它觉得重要的事会自己记进记忆宫殿（默认开，设置可关），不等100条提炼，记了有小提示；防刷限频去重。',
      '📞 通话摘要进上下文：通话结束自动生成要点摘要，后续聊天它记得打过这通电话（只带摘要不带全文）。'],
    '3.5.3': ['📞 修它打电话打不过来：聊天里说打语音/视频通话，来电窗真的会弹，标记不再露出气泡。',
      '🧠 通话记录、领养/照顾宠物都会记进记忆；宠物页可点「让它照顾」，它会自己动手喂食遛弯。',
      '✍️ 设置里可自定义桌面/锁屏寄语，随便写一句。',
      '🎙️ 语音转文字在设置→语音：系统识别免费，或自填识别 API。'], 
    '3.5.2': ['📞 通话进聊天加号：语音/视频通话里打字跟它聊，它带人设记忆回你；开了 TTS 才朗读，没开纯打字。它能主动打给你，挂太快还会再拨。','🎨 画头像改版：写提示词选给它画/它给自己画/给用户画，它带人设记忆去画；可下载、存相册、删除、自己导入。','🎵 写歌可输入一句话/一段话/一段词，上限200字。'],
    '3.5.1': ['🎁 桌面新 App「惊喜」：它给你写歌（本地免费/模型版烧一点 API，带本地旋律）、画头像（代码头像免费，填自己生图 API 可真生图）。','🎉 节日限定剧情+生日惊喜：节日/生日当天打开惊喜有专属台词和礼物，生日在惊喜里填。','📞 语音/视频通话模拟：假界面不真拨号，TTS 默认关可开；📔 偷看它的日记碎碎念，被抓包三选一收场。'],
    '3.5.0': ['🔥 朋友圈评论区互怼：每条朋友圈点「🔥互怼」群友立刻接梗吵架（本地免费），「✨模型怼」调模型写（烧一点 API）。','🍉 群聊修罗场：朋友圈顶部入口，你和它+群友一个群，本地开吵免费、模型开吵烧一点 API，记录按话题隔离进备份。','🎨 你画我猜 + 🛩️ 飞行棋简版：桌面新游戏，本地词库/本地算法不烧 API。','🐾 AI 宠物养成：桌面「宠物」领养猫狗兔等，喂食遛弯玩耍洗澡睡觉，饿着累着会生病要看医生，按话题隔离进备份。'],
    '3.4.9': ['🧪 备份恢复演练+版本迁移：备份带版本号/校验和，旧版自动迁移，设置里可只读演练恢复。','💰 Token 硬预算：设置每日/每月调用与 Token 上限，超限停烧 API；长上下文自动压缩，查手机/记忆提炼限长。','✅ 仓库最小 CI 冒烟测试：核心链路自动回归。'],
    '3.4.8': ['🔎 修「检查更新」按了没反应：手动检查全程弹窗反馈（检查中/已是最新版/有新版/失败原因），不再只发会被设置页盖住的 toast。'],
    '3.4.7': ['🧹 三轮自检优化：修重装失败报错、离线回复漏剥主题标记、密码误判（正文偶然四位数字不再算它告诉你）、时光胶囊不静默丢未打开的/日期校验、小金库防重复买、双人棋盘按话题隔离、壁纸导入校验收紧、备份导出提醒含偷图/胶囊信件、查更新加超时。帮助页同步（权限四项）。'],
    '3.4.6': ['🎨 AI 小手机五主题微缩放：月夜星尘/抹茶奶盖/像素王宫/雾蓝海盐/樱桃汽水，它自己选主题（桌面按钮或聊天里换），你进去跟着它的主题看，不影响你的主桌面。',
      '🖼️ 你可以手动给它的小手机换壁纸（锁屏+桌面），它自己不从相册挑；主题/壁纸/内容按话题隔离并进全量备份，密码仍不导出。'],
    '3.4.5': ['⬆️ 应用内更新：设置点「检查更新」→ 查 GitHub Release → 下载安装包（有进度）→ 校验包名/版本 → 跳系统安装覆盖，数据不丢。首次需在系统设置允许本应用「安装未知应用」。联网查版开关仍默认关，手动点才查；测试版不走正式更新源。'],
    '3.4.4': ['🐛 修更新日志弹窗：等解锁进桌面后才弹、点外面不误关、卡片不透明，不再闪一下就没。',
      '🔕 锁屏进桌面不再弹欢迎通知。',
      '🔐 AI 锁/卸载/偷图代码自检修复：同回复两个动作不再互相撞冷却、重装也要权限、保存失败不假报成功、偷图开关不再偷两批。'],
    '3.4.3': ['🌙 AI 梦境：夜里做梦串记忆，早上讲给你听（AI 小手机→梦境，本地免费，可调模型重写烧一点 API）。',
      '🌈 情绪天气：桌面随它心情变色（设置里可关）。🎲 小屋双人游戏：猜拳+五子棋，输了贴纸条。',
      '💌 时光胶囊：各写一封信约定日期打开，进备份。🐷 它的小金库：攒钱买购物清单送你，有账本。',
      '🎭 反查剧情续集：它反查你的手机，二选一。六件套全部写进帮助页。'],
    '3.4.2': ['🫣 AI 小手机偷图：设置里开「允许它偷图」（默认关），它会从你的相册偷存照片、聊天时偷偷截图收藏，全本地不上传；翻它相册能抓包，它会心虚。',
      '🔔 版本更新提示：更新后首次打开弹更新日志；联网查新版开关默认关，开启才查 GitHub。',
      '🛒 它的小手机购物清单淘宝化（商品卡/价格/购物车/想送你的），新增 🤫 偷偷吐槽小角落。',
      '📦 AI 小手机内容加入全量备份，密码不进备份、换机它重新设。'],
    '3.4.1': ['📱 AI 小手机密码纠正：创建即设密、只能在聊天里问它、它能看心情改密码。'],
    '3.4.0': ['📱 AI 的小手机（套娃）+ 同位体群聊开关 + 纪念日/配图朋友圈/查手机剧情/天气联动小屋/成就徽章。']
  };
  function updateCfg() {
    try {
      var c = PStore.ls.getJSON('pent_update_cfg', null);
      if (c && typeof c === 'object') return { online: !!c.online, lastCheck: c.lastCheck || 0 };
    } catch (e) {}
    return { online: false, lastCheck: 0 };
  }
  function setUpdateCfg(patch) {
    var c = Object.assign(updateCfg(), patch || {});
    try { PStore.ls.setJSON('pent_update_cfg', c); } catch (e) {}
    return c;
  }
  function cmpVer(a, b) {
    var pa = String(a).replace(/^v/i, '').split('.').map(function (x) { return parseInt(x, 10) || 0; });
    var pb = String(b).replace(/^v/i, '').split('.').map(function (x) { return parseInt(x, 10) || 0; });
    for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
      if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1;
    }
    return 0;
  }
  function showModal(title, bodyHTML, onDismiss, extraButtons) {
    var old = document.getElementById('pentUpdateModal');
    if (old) old.remove();
    var wrap = document.createElement('div');
    wrap.id = 'pentUpdateModal';
    // z 高于底部导航(100000)；背景/卡片强制不透明，防主题变量异常时透出下层文字重叠
    wrap.style.cssText = 'position:fixed;inset:0;z-index:100001;background:rgba(0,0,0,.55) !important;' +
      'display:flex;align-items:center;justify-content:center;padding:24px;opacity:1 !important';
    wrap.innerHTML = '<div style="background-color:var(--cream-card,#fff) !important;color:var(--ink,#222);' +
      'border:1px solid var(--line,rgba(0,0,0,.12));border-radius:20px;padding:20px;max-width:420px;width:100%;' +
      'max-height:80dvh;overflow:auto;line-height:1.65;font-size:14px;box-shadow:0 12px 40px rgba(0,0,0,.3);opacity:1 !important">' +
      '<div style="font-size:17px;font-weight:700;margin-bottom:8px">' + esc(title) + '</div>' +
      bodyHTML +
      (extraButtons || []).map(function (b) {
        return '<button class="pent-btn" id="' + b.id + '" style="width:100%;margin-top:14px">' + esc(b.label) + '</button>';
      }).join('') +
      "<button class=\"pent-btn\" id=\"pentUpdateOk\" style=\"width:100%;margin-top:10px\"><!--pi:6f38a78a4ee693-->知道啦<!--/pi--></button></div>";
    // 只认按钮关闭：开机弹窗若能点外面关，用户解锁/点设置的点击会把它误关成闪弹
    wrap.querySelector('#pentUpdateOk').onclick = function () {
      wrap.remove();
      if (typeof onDismiss === 'function') { try { onDismiss(); } catch (e) {} }
    };
    (extraButtons || []).forEach(function (b) {
      var el = wrap.querySelector('#' + b.id);
      if (el) el.onclick = function () { if (typeof b.fn === 'function') b.fn(wrap); };
    });
    document.body.appendChild(wrap);
    return wrap;
  }
  function showChangelog(onDismiss) {
    var items = (CHANGELOG[VERSION] || []).map(function (s) {
      return '<div style="margin:6px 0">· ' + esc(s) + '</div>';
    }).join('');
    showModal(PI18n.t("d2b96117be434c") + VERSION + PI18n.t("492e275cb74a71"),
      items + '<div style="margin-top:8px;color:var(--ink-soft,#888);font-size:12.5px">' +
      "<!--pi:e32a8b67babe2e-->看心情维护，不保证更新；数据全本地，覆盖安装不丢。<!--/pi--></div>", onDismiss);
  }
  // 更新后首次打开弹日志；全新安装只记版本不弹
  var _hadDataAtLoad = false;
  try { _hadDataAtLoad = !!PStore.ls.getRaw('pent_agents_list') || !!PStore.ls.getRaw('bles_chat_data'); } catch (e) {}
  function checkChangelogOnBoot() {
    var seen = null;
    try { seen = PStore.ls.getRaw('pent_seen_version'); } catch (e) {}
    if (seen === VERSION) return false;
    if (!seen && !_hadDataAtLoad) { // 全新安装只记版本不弹
      try { PStore.ls.setRaw('pent_seen_version', VERSION); } catch (e) {}
      return false;
    }
    // seen 在点「知道啦」后才写：弹窗被任何意外吞掉，下次开机还会再弹，不会闪没
    showChangelog(function () {
      try { PStore.ls.setRaw('pent_seen_version', VERSION); } catch (e) {}
    });
    return true;
  }
  // 开机弹窗等解锁进桌面再弹：锁屏/整 App 锁后面弹会被解锁点击误关、还会透叠
  function bootWhenUnlocked(tries) {
    var locked = false;
    try { locked = (typeof _plsLocked !== 'undefined' && _plsLocked) ||
      (typeof window.pwlIsLocked === 'function' && window.pwlIsLocked()) || document.hidden; } catch (e) {}
    if (locked && tries < 120) { setTimeout(function () { bootWhenUnlocked(tries + 1); }, 500); return; }
    if (locked) return; // 一直没解锁就不弹、也不记 seen，下次开机再说
    try { checkChangelogOnBoot(); } catch (e) {}
    setTimeout(function () { try { checkOnline(false); } catch (e) {} }, 4000);
  }

  function nativeBridge() {
    return (typeof window !== 'undefined' && window.PentNative && window.__pentBridgeToken)
      ? { n: window.PentNative, token: window.__pentBridgeToken } : null;
  }
  function appPackage() {
    var b = nativeBridge();
    try { return b && b.n.appPackage ? String(b.n.appPackage(b.token) || '') : ''; } catch (e) { return ''; }
  }
  function isTestBuild() { return /\.test$/.test(appPackage()); }
  // Release 资产里挑正式 APK：.apk、名字不带 test、优先 p-ent
  function pickApkAsset(assets) {
    var apks = (assets || []).filter(function (a) {
      return a && /\.apk$/i.test(a.name || '') && !/test/i.test(a.name || '')
        && /^https:\/\/github\.com\/Ann-luo\/p-ent-phone\/releases\/download\//.test(a.browser_download_url || '');
    });
    apks.sort(function (a, b) {
      return (/p-ent/i.test(b.name) ? 1 : 0) - (/p-ent/i.test(a.name) ? 1 : 0);
    });
    return apks[0] || null;
  }
  var _dlWrap = null;
  function onNativeUpdate(state, pct, msg) {
    if (!_dlWrap || !_dlWrap.isConnected) {
      if (typeof showToast === 'function') showToast(msg);
      return;
    }
    var bar = _dlWrap.querySelector('#pentUpdateBar');
    var txt = _dlWrap.querySelector('#pentUpdateMsg');
    if (bar) bar.style.width = Math.max(0, Math.min(100, pct || 0)) + '%';
    if (txt) txt.textContent = msg || '';
    var cancelBtn = _dlWrap.querySelector('#pentUpdateCancel');
    if (state !== 'downloading' && cancelBtn) cancelBtn.style.display = 'none';
    if (state === 'need-permission' && txt)
      txt.textContent = msg + PI18n.t("f6aab72144871d");
  }
  function startDownload(asset, tag) {
    var b = nativeBridge();
    if (!b || !b.n.downloadUpdate) {
      showModal(PI18n.t("2b5f60b0a17660"),
        "<div><!--pi:52e59871bc254d-->当前环境没有原生安装桥（网页版/旧壳）。去 GitHub 搜 p-ent-phone，在 Releases 自取安装包覆盖安装，数据不丢。<!--/pi--></div>");
      return;
    }
    if (isTestBuild()) {
      showModal(PI18n.t("3b627de998e38d"),
        "<div><!--pi:6198abc1738e4b-->这是测试版（包名带 .test），和正式版共存、数据隔离。正式 Release 的安装包包名不同，装了会变成另一个 App，所以这里不下载。<!--/pi--></div>" +
        "<div style=\"margin-top:6px;color:var(--ink-soft,#888);font-size:12.5px\"><!--pi:9c296c6630a0c9-->测试版继续手动覆盖安装；正式版点「检查更新」即可应用内更新。<!--/pi--></div>");
      return;
    }
    // 先引导安装未知应用权限，免得下完才发现装不了
    var canInstall = true;
    try { canInstall = !b.n.canInstallPackages || b.n.canInstallPackages(b.token); } catch (e) {}
    if (!canInstall) {
      showModal(PI18n.t("b882424f776d8f"),
        "<div><!--pi:7aed3fb179ddab-->应用内更新需要系统允许本应用安装安装包。点下面按钮去系统设置打开「允许安装未知应用」，回来再点一次「下载并安装」。<!--/pi--></div>",
        null,
        [{ id: 'pentUpdatePerm', label: '去系统设置允许', fn: function () {
          try { b.n.openInstallSettings(b.token); } catch (e) {}
        } }]);
      return;
    }
    _dlWrap = showModal(PI18n.t("c957793c931303") + tag,
      '<div style="height:10px;border-radius:6px;background:rgba(127,127,127,.25);overflow:hidden;margin:8px 0">' +
      '<div id="pentUpdateBar" style="height:100%;width:0%;background:var(--accent,#7a9e5f);transition:width .2s"></div></div>' +
      "<div id=\"pentUpdateMsg\"><!--pi:f580b01098cbc0-->正在下载更新包…<!--/pi--></div>" +
      "<div style=\"margin-top:6px;color:var(--ink-soft,#888);font-size:12.5px\"><!--pi:ab108092c0d7ab-->下载后会校验包名与版本，再跳系统安装；同签名覆盖，数据不丢。<!--/pi--></div>",
      null,
      [{ id: 'pentUpdateCancel', label: '取消下载', fn: function () {
        try { b.n.cancelUpdate(b.token); } catch (e) {}
      } }]);
    var started = false;
    try { started = b.n.downloadUpdate(b.token, asset.browser_download_url, tag); } catch (e) {}
    if (!started) onNativeUpdate('error', 0, '更新没能启动（地址不合法或正在下载）。可去 GitHub Releases 手动自取。');
  }
  var _checking = false;
  async function checkOnline(manual) {
    var c = updateCfg();
    if (!c.online && !manual) return null;
    if (!manual && Date.now() - (c.lastCheck || 0) < 24 * 3600000) return null;
    if (_checking) {
      if (manual) showModal(PI18n.t("5f0be49203469f"), "<div><!--pi:ee15a42e0366b2-->已经在查 GitHub Release 了，稍等一下…<!--/pi--></div>");
      return null;
    }
    _checking = true;
    // 手动检查必须有可见反馈：toast 在 .phone 内 z-index 60，会被设置页
    // .pent-app(z-index 77777) 整页盖住，看起来像按了没反应。故手动走弹窗。
    if (manual) showModal(PI18n.t("5f0be49203469f"),
      "<div><!--pi:543a04e06965e0-->正在查 GitHub Release 最新版…（当前 v<!--/pi-->" + VERSION + '）</div>');
    try {
      var _ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      var _timer = _ctrl ? setTimeout(function () { _ctrl.abort(); }, 10000) : null;
      var r;
      try {
        r = await fetch('https://api.github.com/repos/Ann-luo/p-ent-phone/releases/latest',
          { headers: { 'Accept': 'application/vnd.github+json' },
            signal: _ctrl ? _ctrl.signal : undefined });
      } finally { if (_timer) clearTimeout(_timer); }
      if (!r.ok) throw new Error('GitHub 返回 HTTP ' + r.status +
        (r.status === 404 ? '（还没发 Release）' : r.status === 403 ? '（GitHub 限流，稍后再试）' : ''));
      setUpdateCfg({ lastCheck: Date.now() }); // 查通了才记，失败不吞掉明天自动查
      var j = await r.json();
      var tag = String(j.tag_name || '').replace(/^v/i, '');
      if (!tag) throw new Error('GitHub Release 没带版本号');
      if (cmpVer(tag, VERSION) > 0) {
        var asset = pickApkAsset(j.assets);
        var sizeTxt = asset && asset.size
          ? '（' + esc(asset.name) + '，约 ' + (asset.size / 1048576).toFixed(1) + ' MB）' : '';
        var body = "<div><!--pi:d499c507298434-->当前 v<!--/pi-->" + VERSION + PI18n.t("7ba08b5fc35fae") + esc(tag) + '。' + sizeTxt + '</div>';
        if (isTestBuild()) {
          body += "<div style=\"margin-top:6px;color:var(--ink-soft,#888);font-size:12.5px\"><!--pi:589ffe8268595e-->🧪 这是测试版（包名带 .test），不走正式更新源：正式包装了会变成另一个 App。测试版继续手动覆盖安装。<!--/pi--></div>";
          showModal(PI18n.t("ab4b2eb8ba56cf") + tag, body);
        } else if (asset) {
          body += "<div style=\"margin-top:6px;color:var(--ink-soft,#888);font-size:12.5px\"><!--pi:86adc46cdbdc4c-->点「下载并安装」：下载有进度，校验包名/版本后跳系统安装，同签名覆盖数据不丢。首次需允许本应用「安装未知应用」。<!--/pi--></div>";
          showModal(PI18n.t("ab4b2eb8ba56cf") + tag, body, null,
            [{ id: 'pentUpdateGo', label: '⬆️ 下载并安装 v' + tag, fn: function () { startDownload(asset, tag); } }]);
        } else {
          body += "<div style=\"margin-top:6px;color:var(--ink-soft,#888);font-size:12.5px\"><!--pi:65392505715f5a-->这个 Release 没挂正式 APK 安装包，去 GitHub 搜 p-ent-phone 在 Releases 里自取，覆盖安装数据不丢。<!--/pi--></div>";
          showModal(PI18n.t("ab4b2eb8ba56cf") + tag, body);
        }
        return { update: true, tag: tag, asset: asset };
      }
      if (manual) showModal(PI18n.t("765935076273e1"),
        "<div><!--pi:d499c507298434-->当前 v<!--/pi-->" + VERSION + PI18n.t("0dc2938196f899") + esc(tag) + "<!--pi:25c320df081edd-->，不用更新。<!--/pi--></div>");
      return { update: false, tag: tag };
    } catch (e) {
      var reason = (e && e.name === 'AbortError') ? '查 GitHub 超时（10 秒），网络太慢或被墙'
        : (e && e.message) ? e.message : '网络不通';
      if (manual) showModal(PI18n.t("78e75301d44ff4"),
        '<div>' + esc(reason) + '。</div>' +
        "<div style=\"margin-top:6px;color:var(--ink-soft,#888);font-size:12.5px\"><!--pi:046e2ea44d1d35-->确认网络/代理能通 GitHub 后再点一次；也可以去 GitHub 搜 p-ent-phone 在 Releases 手动自取。<!--/pi--></div>");
      return { update: false, error: reason };
    } finally { _checking = false; }
  }
  // 开机：先弹更新日志（本地），联网查版仅开关开启时、延迟查不抢首屏
  setTimeout(function () { bootWhenUnlocked(0); }, 1200);

  window.psteal = {
    cfg: cfg, setCfg: setCfg, stealFromAlbum: stealFromAlbum,
    maybeScreenshot: maybeScreenshot, clearStolen: clearStolen,
    promptText: promptText, CAP: STEAL_CAP, _enforceCap: enforceCap, _srcKey: srcKey
  };
  window.pupdate = {
    VERSION: VERSION, CHANGELOG: CHANGELOG, cfg: updateCfg, setCfg: setUpdateCfg,
    cmpVer: cmpVer, showChangelog: showChangelog, checkOnline: checkOnline,
    pickApkAsset: pickApkAsset, isTestBuild: isTestBuild, appPackage: appPackage,
    startDownload: startDownload, onNativeUpdate: onNativeUpdate,
    checkChangelogOnBoot: checkChangelogOnBoot
  };
  // 设置页开关入口（全局函数供 onclick）
  window.pstealToggle = function (on, opts) {
    setCfg(on);
    if (typeof showToast === 'function')
      showToast(on ? PI18n.t("a973a268f90d35") : PI18n.t("a37f91c0b41635"));
    if (on && !(opts && opts.skipSteal) && typeof activeAgentId !== 'undefined' && typeof activeRoomId !== 'undefined') {
      stealFromAlbum(activeAgentId, activeRoomId, true).catch(function () {});
    }
  };
  window.pupdateToggle = function (on) {
    setUpdateCfg({ online: !!on });
    if (typeof showToast === 'function')
      showToast(on ? PI18n.t("55f67216fe6957") : PI18n.t("2477c42bc53770"));
    if (on) checkOnline(true);
  };
})();
