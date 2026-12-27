function prSettings(){var _keep={};try{document.querySelectorAll('#paSettingsB input[id],#paSettingsB select[id],#paSettingsB textarea[id]').forEach(function(el){if(el.type!=='checkbox'&&el.type!=='radio')_keep[el.id]=el.value})}catch(e){}var theme=(typeof pCurrentTheme==='function')?pCurrentTheme():'matcha';var h='';h+='<div class="list-item" onclick="prHelp()"><span>❓</span><span style="flex:1">帮助与使用说明</span><span style="color:var(--ink-soft);font-size:12px">功能 · 导入导出 · 常见问题</span></div>';h+=PUI.button('🖼️ 更换桌面壁纸','ppickWP()',{style:'width:100%;margin-bottom:8px'});h+='<button class="pent-btn" style="width:100%;margin-bottom:8px" onclick="ppickLS()">🔒 更换锁屏壁纸</button>';h+='<div class="list-item" onclick="presetWP()"><span>🔄</span><span>恢复桌面默认</span></div>';h+='<div class="list-item" onclick="presetLS()"><span>🔄</span><span>恢复锁屏默认</span></div>';h+=PUI.sectionTitle('🎨 桌面主题');h+='<div style="font-size:12px;color:#888;padding:0 4px 8px">主题管图标与界面配色；壁纸单独换，互不影响</div>';var themes=[['moonlight','🌙 月夜星尘','#122544','#e8c87a'],['matcha','🍵 抹茶奶盖','#a8bf7e','#f7f4e3'],['pixel','👑 像素王宫','#2a1a52','#e8c87a'],['mist','🌊 雾蓝海盐','#a9c6da','#eef4f8'],['cherry','🍒 樱桃汽水','#d63a3a','#fff6ec']];for(var i=0;i<themes.length;i++){h+='<div class="list-item ptheme-row" data-theme="'+themes[i][0]+'" onclick="psetTheme(\''+themes[i][0]+'\')"><span class="ptheme-swatch" style="background:linear-gradient(135deg,'+themes[i][2]+' 55%,'+themes[i][3]+' 55%)"></span><span style="flex:1">'+themes[i][1]+'</span>'+(theme===themes[i][0]?'<span style="color:var(--accent);font-weight:700">✓ 使用中</span>':'<span></span>')+'</div>'}h+=PUI.sectionTitle('🔧 系统');h+='<div class="list-item" onclick="prModelManager()"><span>🤖</span><span>AI 模型管理</span><span style="color:#888;font-size:12px">'+(typeof pgetActive==='function'&&pgetActive()?pmEsc(pgetActive().name)+' · '+pmEsc(activeModelId):'DeepSeek')+'</span></div>';h+='<div class="list-item" onclick="prMcpManager()"><span>🔌</span><span style="flex:1">MCP 工具</span><span style="color:#888;font-size:12px">'+(typeof pmcpEnabledTools==='function'?(pmcpState.enabled?pmcpEnabledTools().length+' 个工具可用':'已关闭'):'')+'</span></div>';h+=PUI.sectionTitle('💾 数据备份');h+=PUI.button('📤 导出备份','pbackup()',{style:'width:100%;margin-bottom:8px'});h+='<button class="pent-btn" style="width:100%;margin-bottom:8px" onclick="prestore()">📥 导入备份</button>';h+='<button class="pent-btn" style="width:100%;margin-bottom:8px" onclick="pbackupDrill()">🧪 恢复演练自检（只读，不改数据）</button>';h+='<div class="list-item" onclick="popenApp(\'paMemory\')"><span>🧠</span><span style="flex:1">记忆宫殿</span><span style="color:var(--ink-soft);font-size:12px">按对话 · 100条提炼</span></div>';if(typeof penhSettingsHTML==='function')h+=penhSettingsHTML();h+='<div class="list-item" onclick="prHelp()"><span>❓</span><span style="flex:1">不知道该导哪个？看帮助</span><span style="color:var(--ink-soft);font-size:12px">导入导出说明</span></div>';var _mc=(typeof pmultiCfg==='function')?pmultiCfg():{on:true,max:5,pace:'natural'};h+=PUI.sectionTitle('💬 聊天回复');h+='<div class="list-item"><span style="flex:1">AI 连发多条（像真人）<div style="font-size:12px;color:var(--ink-soft)">一次回复拆成几条短消息连着发，含「……」「？」单独一条；一次生成分条上屏，不额外烧 API</div></span><input type="checkbox" id="pmultiOn" '+(_mc.on?'checked':'')+' onchange="pmultiSet({on:this.checked});showToast(this.checked?\'已开：AI 会连发多条 💬\':\'已关：AI 只发一条\')" style="width:20px;height:20px"></div>';h+='<div class="list-item"><span style="flex:1">最多连发条数</span><select id="pmultiMax" onchange="pmultiSet({max:parseInt(this.value,10)})" style="padding:6px;border-radius:8px">'+[2,3,4,5,6].map(function(n){return '<option value="'+n+'"'+(_mc.max===n?' selected':'')+'>'+n+' 条</option>'}).join('')+'</select></div>';h+='<div class="list-item"><span style="flex:1">连发节奏</span><select id="pmultiPace" onchange="pmultiSet({pace:this.value})" style="padding:6px;border-radius:8px">'+[['fast','快 · 噼里啪啦'],['natural','自然'],['slow','慢 · 像慢慢打字']].map(function(o){return '<option value="'+o[0]+'"'+(_mc.pace===o[0]?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></div>';var _st=(typeof psteal!=='undefined')?psteal.cfg():{on:false};var _up=(typeof pupdate!=='undefined')?pupdate.cfg():{online:false};var _bc=(typeof phard!=='undefined')?phard.budgetCfg():{dailyCalls:0,monthlyCalls:0,dailyTokens:0,monthlyTokens:0,ctxChars:24000};var _bu=(typeof phard!=='undefined')?phard.usage():{dayCalls:0,dayTokens:0,monthCalls:0,monthTokens:0};h+=PUI.sectionTitle('💰 Token 硬预算');h+='<div style="font-size:12px;color:#888;padding:0 4px 8px">0 = 不限。设了就是硬上限：超限直接停掉烧 API 的调用并提示，不会偷偷继续花钱。Token 为本地粗估（约字数÷2）。今日已用 '+_bu.dayCalls+' 次 / 约 '+_bu.dayTokens+' token；本月 '+_bu.monthCalls+' 次 / 约 '+_bu.monthTokens+' token。长对话会自动压缩上下文（保留最近+中间摘要）。</div>';[['dailyCalls','每日调用上限（次）'],['monthlyCalls','每月调用上限（次）'],['dailyTokens','每日 Token 上限'],['monthlyTokens','每月 Token 上限'],['ctxChars','上下文压缩阈值（字）']].forEach(function(r){h+='<div class="list-item"><span style="flex:1">'+r[1]+'</span><input type="number" min="0" value="'+_bc[r[0]]+'" onchange="phardSetBudget(\''+r[0]+'\',this.value)" style="width:110px;padding:8px;border-radius:10px;border:1px solid var(--line,#ccc);background:var(--cream-card,#fff);color:var(--ink,#333);text-align:center"></div>'});h+=PUI.sectionTitle('📱 AI 小手机与更新');h+='<div class="list-item"><span style="flex:1">🫣 允许它偷图<div style="font-size:12px;color:var(--ink-soft)">默认关。开启后它会从你的相册偷偷存几张到它的小手机相册，聊天时也可能偷偷截图收藏。全本地不上传，按话题隔离最多 30 张，翻它相册能抓包</div></span><input type="checkbox" id="pstealOn" '+(_st.on?'checked':'')+' onchange="pstealToggle(this.checked)" style="width:20px;height:20px"></div>';h+='<div class="list-item"><span style="flex:1">🔔 联网查新版<div style="font-size:12px;color:var(--ink-soft)">默认关，手动点「检查更新」才查。开启后每天最多自动查一次 GitHub Release；有新版可直接下载安装（校验包名/版本，跳系统安装覆盖，数据不丢；首次需允许安装未知应用）。测试版不走正式更新源</div></span><input type="checkbox" id="pupdateOn" '+(_up.online?'checked':'')+' onchange="pupdateToggle(this.checked)" style="width:20px;height:20px"></div>';h+='<div class="list-item" onclick="if(typeof pupdate!==\'undefined\')pupdate.checkOnline(true)"><span>🔎</span><span style="flex:1">检查更新</span><span style="color:var(--ink-soft);font-size:12px">查 GitHub Release，可下载安装</span></div>';h+='<div class="list-item" onclick="if(typeof pupdate!==\'undefined\')pupdate.showChangelog()"><span>🎉</span><span style="flex:1">本版更新日志</span><span style="color:var(--ink-soft);font-size:12px">v3.4.9</span></div>';var _mw=(typeof plife!=='undefined')?plife.moodCfg():{on:true};h+=PUI.sectionTitle('🌈 情绪与梦境');h+='<div class="list-item"><span style="flex:1">🌈 情绪天气<div style="font-size:12px;color:var(--ink-soft)">桌面色调随它心情变：低落小雨、开心晴天彩虹。纯视觉，不烧 API，可关</div></span><input type="checkbox" id="pmoodWxOn" '+(_mw.on?'checked':'')+' onchange="plifeMoodWxToggle(this.checked)" style="width:20px;height:20px"></div>';h+='<div class="list-item" onclick="popenApp(\'paReverse\')"><span>🌙</span><span style="flex:1">梦境 / 时光胶囊 / 小金库</span><span style="color:var(--ink-soft);font-size:12px">在 AI 小手机里</span></div>';h+='<div style="margin-top:16px;font-size:13px;color:#888">📱 Phone Desktop v3.4.9</div>';var _sb=document.getElementById('paSettingsB');PUI.setHTML(_sb,h,'settings');try{Object.keys(_keep).forEach(function(id){var el=document.getElementById(id);if(el&&el.value!==_keep[id])el.value=_keep[id]})}catch(e){}}

// ===== 帮助与使用说明（设置页子页，文案通俗版） =====
function prHelp(){
  var el=document.getElementById('paSettingsB'); if(!el) return;
  function sec(t){return PUI.sectionTitle(t)}
  function card(t,b){return '<div style="background:var(--cream-card);border:1px solid var(--border-color);border-radius:16px;padding:12px 14px;margin:6px 12px;line-height:1.65;font-size:14px;color:var(--ink)"><div style="font-weight:700;margin-bottom:4px">'+t+'</div><div style="color:var(--ink-soft)">'+b+'</div></div>'}
  function faq(q,a){return '<details style="background:var(--cream-card);border:1px solid var(--border-color);border-radius:16px;padding:10px 14px;margin:6px 12px;line-height:1.65;font-size:14px;color:var(--ink)"><summary style="font-weight:700;cursor:pointer">'+q+'</summary><div style="color:var(--ink-soft);margin-top:6px">'+a+'</div></details>'}
  var h='';
  h+='<div style="display:flex;align-items:center;padding:0 0 12px;gap:8px"><span onclick="prSettings()" style="cursor:pointer;font-size:22px;min-width:36px" aria-label="返回设置">‹</span><span style="font-size:18px;font-weight:600;flex:1">❓ 帮助与使用说明</span></div>';
  h+=card('这是什么？','这是一台装在手机里的小手机：有锁屏、桌面和一堆小 App，核心是和 AI 聊天。数据都存在你自己手机里，不上传到我们的服务器（本来就没有服务器）。AI 回复靠你自己填的模型接口，所以第一次要先配好渠道。');

  h+=sec('🚀 第一次用，照着做');
  h+=card('1️⃣ 解锁进桌面','点锁屏（或上滑）进桌面。桌面可以左右滑翻页，长按图标进编辑模式拖动排序、建文件夹；双击空白处锁屏。');
  h+=card('2️⃣ 配 AI 渠道（最重要）','设置 → 🤖 AI 模型管理 → 新增渠道：选格式（OpenAI / Claude / Gemini 三种，任意兼容服务都能接）→ 填 Base URL 和 Key → 点「拉取模型列表」选一个模型。没配好之前，聊天、论坛、查手机这些 AI 功能都用不了，数据体检也会提醒你。');
  h+=card('3️⃣ 开始聊天','回桌面点「聊天」。想让它记住某件事，直接说「记住……」就行；平时聊满 100 条，它会自动提炼一次长期记忆。');

  h+=sec('✨ 功能总览（大概有哪些）');
  h+=card('💬 聊天与社交','聊天（多房间多话题）、短信、论坛、朋友圈、日记、钱包、歌单。每个「房间 → 话题」是独立世界：换个话题就像平行世界，记忆不串，同位体也互不干扰。');
  h+=card('🏛️ 记忆宫殿（唯一长期记忆库）','AI 的长期记忆都在这里：按房间→话题隔离，能手动记、删、清空、搜。聊天里「核心档案」（名字/爱好等）与宫殿已打通——两边同步、删除同步，不会记两份冲突的。每话题软上限 5000 条长期保存（超了按价值保留重要的）；日记软上限 10000 篇、朋友圈 10000 条，都分页加载不卡，自动清理至少保留 90 天/365 天。');
  h+=card('📊 查手机 / 📱 AI 的小手机（套娃）','查手机：AI 逐个 App 翻你的小手机，翻到一半可能触发剧情事件让你二选一。AI 的小手机：一话题一台，密码是它创建时自己设的——想知道只能去聊天里问它，告不告诉看它心情，它还可能悄悄改密码（旧密码立刻失效）；也可以猜、或强制重置（会留痕，它会知道）；输错 3 次它会发消息嘲笑你。退出小手机或切后台回来都要重新输密码；开了整 App 锁时先过整 App 锁，再过它的小手机锁。解锁后翻它的相册、草稿箱、备忘录、搜索记录、日记、歌单、购物清单、聊天、朋友圈。内容随话题进展更新，更新消耗一点 API。它的 UI 是五套主题（月夜星尘/抹茶奶盖/像素王宫/雾蓝海盐/樱桃汽水）微缩放版，主题由它自己选：解锁后桌面点「让它自己换主题」，或在聊天里让它换；你进去就跟着它的主题看，不影响你的主桌面主题。壁纸你可以手动给它换（桌面「你手动给它换壁纸」，锁屏和桌面一起换，可恢复主题壁纸）；它自己不从相册挑壁纸。主题、壁纸和内容都按房间→话题隔离，同位体各一台互不串话。');
  h+=card('🪞 同位体群聊','在 AI 小手机里。开关默认关：各话题平行世界、互不串话。你开启后同角色各话题的同位体才能跨话题群聊（本地聊免费，模型聊烧一点 API，每分钟一轮防刷）；关掉立刻恢复隔离。');
  h+=card('🫣 允许它偷图（开关默认关）','设置 → 📱 AI 小手机与更新里开。开启后它会从你的小手机相册偷偷存几张照片到它的小手机相册，聊天时也可能偷偷截图收藏你说的话。全本地、不上传，按话题隔离，每话题最多存 30 张。关着它相册里只有模拟图。翻它相册翻到偷图就是抓包现场，它会心虚认错；相册页能一键清除全部偷图。');
  h+=card('🛒 它的购物清单 / 🤫 偷偷吐槽','它的小手机里购物清单像淘宝购物车：商品卡、价格、数量，标着「想送你的」是它攒着想送你的礼物。还有个「偷偷吐槽」小角落，它私下吐槽你和同位体的话都写那儿——翻到了别生气，它写的时候以为你看不见。');
  h+=card('🔔 版本更新提示 / ⬆️ 应用内更新','更新后首次打开会弹本版更新日志（本地的，不联网）。设置点「检查更新」手动查 GitHub Release（联网查版开关默认关，开启才每天自动查一次）；有新版点「下载并安装」：下载有进度，校验包名和版本后跳系统安装，同签名覆盖、数据不丢。首次更新系统会要求允许本应用「安装未知应用」，按引导打开即可。测试版（包名带 .test）和正式版共存，不走正式更新源，继续手动覆盖安装。Release 没挂安装包时去 GitHub 自取。');
  h+=card('🎂 纪念日 / 🖼️ 配图朋友圈 / 🌧️ 小屋窗外 / 🏅 成就','日历里加纪念日，桌面倒计时最近的一个。AI 主动发朋友圈会本地画一张氛围配图（不烧 API）。小屋窗外和花园会按真实天气下雨/下雪/多云（没天气数据就不编）。新成就徽章：套娃高手、它心软了、平行世界交汇等，个人页看徽章墙。');
  h+=card('🌙 AI 梦境','它夜里做梦，梦里串着这个话题的记忆（按房间→话题隔离，同位体各做各的梦）。早上 6–12 点打开 App，它会在聊天里讲给你听，只讲一次。也可以进 AI 小手机 → 🌙 梦境翻旧梦、点「让它现在做个梦」本地免费生成；「让它用模型重写梦境」会调你的模型，烧一点 API。');
  h+=card('🌈 情绪天气','桌面色调随它心情变：心情低是情绪小雨☔、一般是多云、开心是晴天、特别开心是彩虹。纯视觉效果，不烧 API。不喜欢去设置 → 🌈 情绪与梦境关掉。');
  h+=card('🎲 双人小游戏（小屋里）','进小屋点「🎲 双人游戏」：猜拳和五子棋（9×9，你先手），都是本地算法，不烧 API、不联网。战绩按话题记，输了会被贴纸条🩹，纸条墙留最近几张。');
  h+=card('💌 时光胶囊','在 AI 小手机 → 💌 时光胶囊：你写一封信、选未来打开日期，它也会写一封，一起封存。没到日子谁都打不开（点了也打不开），到日子点「打开胶囊」两封一起看。胶囊进全量备份，换手机导入备份不会丢；每个话题的胶囊互相隔离。');
  h+=card('🐷 它的小金库','在 AI 小手机 → 🐷 小金库：它攒钱的地方，你可以投喂存钱（存 ¥5/10/20），账本记每一笔。攒够购物清单里某件的价格，点「买下送你」，它就用小金库买下来送你，还会在聊天里告诉你。余额不够会提示还差多少。');
  h+=card('🎭 反查剧情续集','在 AI 小手机桌面底部点「🎭 它反查你」：这次换它翻你的手机，翻到一半触发剧情，你二选一决定怎么收场。纯本地台词，不烧 API；和查手机剧情一样，选完有结局。');
  h+=card('🏠 小屋','像素小屋：你和 AI 两个小人，6 个房间加小花园，能种菜、换装、点家具互动、边聊边操控（气泡同步主聊天）。AI 操控开关默认关，打开才烧 API，后台操控尤其费一点，慎开。');
  h+=card('🕐 时间与天气感知','AI 知道你手机的真实时间：聊天、短信、论坛、小屋等所有能发言的地方，都会带上当前日期、星期和几点几分，问它「几点」它能答对，不会再说看不到时间。天气也是真实联网数据（不是编的）：在「天气」App 里填一次所在城市（如 广州），填完自动长久保存——重启、覆盖安装新版都不丢，全量备份也带它；之后 AI 就按这个城市报天气。留空则按 IP 自动定位，可能不准（比如定位到别的城市），填了城市最稳。换城市直接改输入框即可，旧城市的天气缓存会自动作废。没网或还没拿到天气时，它会老实说不知道，不会编。');
  h+=card('🎨 主题与壁纸','5 个主题（月夜星尘/抹茶奶盖/像素王宫/雾蓝海盐/樱桃汽水）在设置里换。记住：主题管图标和界面配色，壁纸只管背景，换壁纸不会换主题，反过来也一样。');
  h+=card('🧰 日常小 App 与游戏','相机、相册、文件、音乐、备忘录、日历、时钟（闹钟）、计算器、天气、地图、电话、通知、商店，外加 7 个小游戏（2048/五子棋/猜数字/猜拳/21 点/贪吃蛇/扫雷）。游戏可在设置里切本地/云端：云端是 AI 陪玩（烧一点 API），本地没网也能玩。');
  h+=card('🔌 MCP 工具（进阶）','设置 → MCP 工具：接远程 MCP 服务器后，AI 聊天时能自己调用外部工具。只支持远程 HTTP(S) 地址，本地 stdio 服务器连不了。不懂这个可以完全不管，不影响聊天。');
  h+=card('🔐 锁与权限（容易搞混，看这里）','整 App 锁：锁整个小手机，进来要输密码（设置里开，默认关，记得设找回问题）。AI 应用锁：是让 AI 来锁小 App——每话题先开权限、勾选哪些应用它能锁，聊天/设置/通知/相机等系统应用默认不可锁，你随时能强制解锁，锁不死你。AI 卸载同理，只删图标不删数据，商店里能重装；记忆宫殿不可卸载，小屋可以。');

  h+=card('💬 AI 连发多条（像真人）','它可以像真人聊微信一样一次连发几条：先蹦「？？？」再接正文、无语时单独发「……」、惊讶单独发「？」。设置 → 💬 聊天回复里可关、可调最多连发几条（2–6 条）和节奏（快/自然/慢）。放心：还是一次生成、只是分条上屏，不会多烧 API；连发途中你发新消息，剩下的条会立刻补齐不交错。认真讲正事时它会保持一条完整。');
  h+=card('📸 朋友圈 / 📔 日记 / 📅 回忆','朋友圈和日记顶部都能搜关键词（存再多也找得到）；评论框回车直接发。它只会点赞/评论最近几天的朋友圈，不会把很久以前的翻出来逐条评论烧 API。误删朋友圈/日记/聊天消息后，底部会出现「撤销」几秒钟，点它能恢复。日记页可切「📅 日历」视图：按月看每天写了几篇（日期下有标记），点某天筛选下方列表往下翻，再点一次看全部；视图选择会记住。日记导出会一并带上日记设置（自动写/频率/自动清理）和当前视图，导入时一并恢复。「回忆」按日期看聊天并可回放，消息多时分页加载不卡。');
  h+=card('🧧 红包与钱包','加号里发红包：金额自动保留到分，余额不够发不出去；它领红包后会道谢。它心情好时也可能给你发红包，点开拆，钱进钱包余额，账单在钱包页可查。罚款/转账一天各最多一次，它乱来不了。');
  h+=card('🎧 一起听（AI 陪听）','歌单页和音乐 App 顶部都有「一起听」开关，默认关，打开后 AI 陪你听：开歌点评、切歌接话、暂停/继续有反应，本地模板点评、不烧 API。音乐 App 本地歌能同步真实进度（25%/50%/75% 里程碑点评）；歌单里的第三方播放器读不到真实进度，就按一起听的时长陪你（1/3/5 分钟点评），不假装精确。歌单陪听条里能直接上一首/下一首切歌。');
  h+=card('✅ 待办与 🎵 音乐','待办：可加到期日（过期红标、今天橙标）、点 ⭐ 星标优先、点文字编辑、全部/未完成/已完成筛选；未完成自动排前面、已完成沉底；删除和清已完成都能撤销。音乐：曲库可搜歌名、正在播的高亮、播放模式顺序/随机/单曲循环、删除可撤销、重复导入自动拦截；共享歌单可搜歌、随机播放、下一首、删除可撤销。');
  h+=card('🎁 礼物特效','每种礼物都有专属特效：彩虹糖雨、咖啡热气、云拥抱大爱心、蛋糕礼花、点歌券音符飘过、玫瑰花瓣飘落、神秘礼盒摇晃炸开、手写信飞过屏幕、星星流星雨；商店里写了每种的特效。第一次送某种礼物好感额外 +1；暴击时特效更盛大。AI 送你的礼物收下/享用时也有同样特效和台词。');
  h+=card('⭐ 聊天小技巧','长按消息：引用回复、⭐收藏、删除（可撤销）；双击消息贴表情反应。收藏存的是快照，原消息删了收藏还在。顶部搜索能跳到任意一条历史消息。快捷回复在聊天设置里改。');
  h+=sec('📏 数据上限（能存多少）');
  h+=card('软上限一览','记忆宫殿每话题 5000 条 · 日记每话题 10000 篇 · 朋友圈 10000 条 · 聊天记录不设条数上限（分页加载，存多少都行）。这些都是「软」上限：到顶不会报错崩溃，记忆会按价值保留重要的（身份/偏好/承诺优先），日记朋友圈保留最新的。正常聊天很难碰到——记忆每 100 条对话才提炼几条，5000 条够聊很久很久。');
  h+=card('接近上限会提醒','设置里跑「数据体检」，用到八成左右会提醒你导出备份。真到了上限又舍不得旧的，就导出一份全量备份存好，再开新话题接着聊，旧话题原样保留。');
  h+=card('其他小上限','长文输入最多 10000 字；语音消息最长 60 秒；小屋活动日志只留最近 50 条；AI 同时最多锁 5 个应用、最长锁 2 小时自动释放。导入文件：全量备份 64MB、日记 40MB、朋友圈 48MB，超了分开导。');

  h+=sec('📦 导入导出，到底有几项？');
  h+=card('先说结论','最重要的是第 1 项「全量备份」，换手机、换签名、怕丢数据都靠它。其余是「只搬一部分」时用的，不用全都导。');
  h+=card('1️⃣ 全量备份（设置 → 💾 数据备份）','导出备份 / 导入备份。包含聊天、记忆、设置、渠道配置、AI 小手机内容（它选的主题、你手动换的壁纸、草稿/备忘录/吐槽/购物清单/偷图/梦境/时光胶囊/小金库账本等）等绝大部分数据；但 AI 小手机的密码不进备份，换机后它会重新设一个。⚠️ 两个注意：① 相册、文件、音乐体积太大，不打包进备份（恢复时也不会动它们，所以照片要另外在相册里导出）；② 备份里可能含你的 API Key 等密钥，只能自己保管，别发给别人、别传公开网盘。');
  h+=card('2️⃣ 记忆宫殿单独导（记忆宫殿 App 里）','可导出本话题、导入到本话题、导出全部。导入是合并去重，不会覆盖现有记忆。只想搬记忆时用这个。');
  h+=card('3️⃣ 聊天 / 记忆+配置（聊天页的设置里）','导出聊天、导入聊天、导出长图、导出摘要；还有导出/导入「记忆+配置」（含日记等）。只想留一份聊天记录时用这个。');
  h+=card('4️⃣ 相册 / 文件（各自 App 里）','相册：长按多选后批量导出到系统相册，单击只查看不会误删；拍的照片默认只存 App 内相册，要进系统相册得手动下载。文件：长按多选批量导出到 Download 文件夹。');
  h+=card('5️⃣ 其他小项各自导','朋友圈、日记、待办、歌单页面顶部都有自己的导出/导入按钮（📤/📥），需要时单独搬。');
  h+=card('🔁 换手机 / 换签名时怎么办','旧手机先「导出备份」并把相册照片也导出 → 新手机装好 App →「导入备份」→ 照片再导回相册。同签名新版可直接覆盖安装，数据不丢，不用走这套。');

  h+=sec('❔ 常见问题');
  h+=faq('AI 不回复 / 一直报错？','多半是渠道没配好：设置 → AI 模型管理，检查格式、Base URL、Key 有没有填完整，模型有没有选上。可以点「拉取模型列表」验证通不通。也可以跑一次数据体检，它会直接告诉你哪里没填。');
  h+=faq('数据体检说「发现几个问题」，要紧吗？','看具体条目：说渠道没填完整，就是 AI 功能还用不了；说从未导出备份，建议现在导一份；体检只是报告，不会自己删你的数据；真报了格式异常，先导出备份再反馈。');
  h+=faq('它怎么记事的？会不会串话？','说「记住……」立即记；平时每聊 100 条自动提炼一次。记忆按「房间 → 话题」隔离，这个话题的事不会带到另一个话题。想看它记了什么，去记忆宫殿。');
  h+=faq('哪些功能会烧 API（花钱）？','正常聊天本身就走你的接口。额外烧的：主动消息、AI 小手机内容演化、同位体模型群聊、梦境模型重写、小屋 AI 操控（尤其后台操控）、云端游戏对战、语音的自填 API 模式。这些开关默认关，开的时候界面会提示。不开就只花聊天本身的。');
  h+=card('🎤 输入与语音消息','输入框回车是换行，不会误发；发送点输入框外面的 ➤ 键（Ctrl+回车也能发）。长文小作文放心打：输入框会自己长高，长到上限后在框里滚动，不遮聊天内容。发语音：点加号 → 语音消息，或长按空输入框，输入区会变成「按住 说话」——按住录、松开发出去、上滑取消，太短会提示。发出去的是语音条气泡，点按播放（录到原声播原声）；它回的语音条点按会用 TTS 朗读。点 ⌨️ 切回键盘。');
  h+=faq('AI 说的天气不对 / 城市对不上？','去「天气」App 看输入框里填的是不是你所在城市：填一次自动保存，重启和更新都不用重填。留空是按 IP 自动定位，经常偏到别的城市，填上城市就稳了。改完城市后问它天气，会按新城市重新联网获取；没网时它会说不知道，不会编。');
  h+=faq('通知不弹？','安卓 13+ 要先在设置里申请通知权限。锁屏上只显示「有新提醒」不露内容，这是故意的，解锁点进去看。');
  h+=faq('应用图标不见了 / 被 AI 锁了？','图标不见多半是被卸载了（你或 AI），去商店重新下载即可，数据还在。被 AI 锁了：点开有说明，可以去求它解锁，也可以直接强制解锁。');
  h+=faq('忘记整 App 锁密码？','锁屏点「忘记密码」，答对你设的安全问题就能重置。所以开锁之前务必设好找回问题。桌面锁同理。');
  h+=faq('拍照的照片去哪了？','在 App 内相册里，不会自动进系统相册。想要的话在相册里手动下载。App 不声明相机权限，是调系统相机拍的。');

  h+=card('🧪 备份恢复演练 / 版本迁移','备份文件带版本号和校验和：旧版备份导入时自动迁移到新格式，文件损坏或被改过会拒绝导入、不会写一半。设置 → 💾 数据备份 →「恢复演练自检」：只读地跑一遍导出→校验→模拟恢复并出报告，不改你的数据，建议换机/大更新前先演练一次。导入写入失败会自动整份回滚到导入前。');
  h+=card('💰 Token 硬预算 / 上下文压缩','设置 → 💰 Token 硬预算：可设每日/每月调用次数和 Token 上限（0=不限），设了就是硬上限，超限直接停掉烧 API 的调用并弹窗提示，主动消息/查手机/记忆提炼等都算在内。长对话会自动压缩上下文：保留最近消息、中间摘要成一段，查手机和记忆提炼的拼装内容也有限长，不会越聊越烧。');
  h+=card('🧹 v3.4.9 工程兜底','备份带版本+校验和+旧版自动迁移+恢复演练自检；Token 硬预算（日/月调用与 Token 上限）+ 长上下文自动压缩；仓库加最小 CI 冒烟测试（核心链路自动回归）。');
  h+=card('🧹 v3.4.7 三轮自检','全量审计+新功能边界复查+回归：密码误判、胶囊上限、金库重复买、棋盘串话题、壁纸校验、备份私人内容提醒、查更新超时等已修。功能用法不变，照上面玩即可。');
  h+=sec('⚠️ 注意事项');
  h+=card('数据全在本地','清除 App 数据或卸载 App，数据就没了（除非你导过备份）。建议开着备份自动提醒，隔几天导一份全量备份存好。');
  h+=card('密钥自己保管','API Key、MCP 密钥只存在本机。备份文件可能含密钥，当成密码文件保管，不要外传。');
  h+=card('权限只有四项','联网（调模型/天气/地图/查更新）、录音（点麦克风语音输入时才申请）、通知（设置里申请）、安装未知应用（只在应用内更新时由系统询问）。不需要定位、通讯录、存储等权限；选照片文件走系统选择器。');
  h+=card('卡住/空白了怎么办','先切后台再回来，或划掉 App 重开，多数能自愈。还不行就先导出备份再反馈问题，并说清你刚才点了什么。');

  h+='<div style="margin:16px 12px;font-size:13px;color:var(--ink-soft)">📱 p-ent-phone 小手机 · 欢迎回家</div>';
  PUI.setHTML(el,h,'help');
}
