// ===== 设置子页状态（帮助页返回/锁屏恢复）=====
var _pSettingsView='main'; // main | help
var _pSettingsMainScroll=0;
var _pSettingsHelpScroll=0;
var _pSettingsHelpOpen=[];
function _pSettingsBody(){return document.getElementById('paSettingsB')}
function _pSettingsSetTitle(t){try{var el=document.querySelector('#paSettings .pa-title');if(el)el.textContent=t}catch(e){}}
function pSettingsHelpActive(){return _pSettingsView==='help'}
function pSettingsCaptureView(){
  var el=_pSettingsBody(); if(!el)return;
  if(_pSettingsView==='help'){
    _pSettingsHelpScroll=el.scrollTop||0;
    _pSettingsHelpOpen=[];
    try{el.querySelectorAll('details').forEach(function(d,i){if(d.open)_pSettingsHelpOpen.push(i)})}catch(e){}
  }else{
    _pSettingsMainScroll=el.scrollTop||0;
  }
}
function pSettingsClearSubpage(){_pSettingsView='main';_pSettingsHelpScroll=0;_pSettingsHelpOpen=[];_pSettingsSetTitle(PI18n.t("df3d58c7d84b85"))}
function pSettingsBackFromHelp(){
  if(_pSettingsView!=='help')return false;
  pSettingsCaptureView();
  _pSettingsView='main';
  _pSettingsSetTitle(PI18n.t("df3d58c7d84b85"));
  prSettings();
  var el=_pSettingsBody();
  if(el){try{el.scrollTop=_pSettingsMainScroll||0}catch(e){}
    if(typeof requestAnimationFrame==='function')requestAnimationFrame(function(){try{if(_pSettingsView==='main')el.scrollTop=_pSettingsMainScroll||0}catch(e){}});}
  return true;
}
function pSettingsRestoreView(){
  if(_pSettingsView!=='help')return false;
  prHelp(true);
  return true;
}
function prSettingsContent(){_pSettingsView='main';_pSettingsSetTitle(PI18n.t("df3d58c7d84b85"));var _keep={};try{document.querySelectorAll('#paSettingsB input[id],#paSettingsB select[id],#paSettingsB textarea[id]').forEach(function(el){if(el.type!=='checkbox'&&el.type!=='radio')_keep[el.id]=el.value})}catch(e){}var theme=(typeof pCurrentTheme==='function')?pCurrentTheme():'matcha';var h='';h+="<button type=\"button\" id=\"pRescueBanner\" onclick=\"pentOpenRescue()\" style=\"display:flex;align-items:center;gap:12px;width:calc(100% - 24px);margin:2px 12px 12px;padding:16px;border:2px solid var(--accent);border-radius:18px;background:var(--accent-grad);color:var(--on-accent);text-align:left;cursor:pointer;box-shadow:0 8px 20px rgba(0,0,0,.18);font:inherit\"><span style=\"font-size:30px;line-height:1\">🛟</span><span style=\"flex:1;min-width:0\"><span style=\"display:block;font-size:18px;font-weight:800;line-height:1.25\"><!--pi:824ce0d695c591-->备份救急（出问题先点这里）<!--/pi--></span><span style=\"display:block;margin-top:4px;font-size:13px;line-height:1.5;opacity:.94\"><!--pi:54ba02a962d69c-->主界面打不开、白屏、卡死时，一键导出不带 Key 的备份，还能安全模式重启、普通重启、看脱敏诊断。单文件 HTML 版在文件名后加 #rescue 也能直达。<!--/pi--></span></span><span style=\"font-size:24px;font-weight:800\">›</span></button>";h+=pLanguageSettingsHTML();h+="<div class=\"list-item\" onclick=\"prHelp()\"><span>❓</span><span style=\"flex:1\"><!--pi:0b4326fa4828be-->帮助与使用说明<!--/pi--></span><span style=\"color:var(--ink-soft);font-size:12px\"><!--pi:982c9a35e0b8e0-->功能 · 导入导出 · 常见问题<!--/pi--></span></div>";h+="<div class=\"list-item\" onclick=\"popenApp('paGuide')\"><span>📒</span><span style=\"flex:1\"><!--pi:d8493bb75045be-->新手小本本<!--/pi--></span><span style=\"color:var(--ink-soft);font-size:12px\"><!--pi:392aa22100d4dd-->桌面 App · 可删 · 商店可下载回来<!--/pi--></span></div>";h+=PUI.button(PI18n.t("309780d26eee51"),'ppickWP()',{style:'width:100%;margin-bottom:8px'});h+="<button class=\"pent-btn\" style=\"width:100%;margin-bottom:8px\" onclick=\"ppickLS()\"><!--pi:10934d305ea804-->🔒 更换锁屏壁纸<!--/pi--></button>";h+="<div class=\"list-item\"><span>✍️</span><span style=\"flex:1\"><!--pi:3326e2240b51e0-->桌面/锁屏寄语<!--/pi--><div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:37b1f61c380e25-->随便写一句，显示在桌面小组件和锁屏上；清空恢复每日一句<!--/pi--></div></span></div>";h+="<div style=\"display:flex;gap:8px;margin-bottom:8px\"><input id=\"pmottoInp\" maxlength=\"80\" placeholder=\"慢慢来，也是一种前进。\" data-pi-placeholder=\"e9ffd630abb242\" value=\""+((typeof pmottoGet==='function')?pmottoGet().replace(/"/g,'&quot;'):'')+"\" style=\"flex:1;padding:10px 12px;border-radius:12px;border:1px solid var(--line,#ccc);background:var(--cream-card,#fff);color:var(--ink,#333)\"><button class=\"pent-btn\" onclick=\"pmottoSet(document.getElementById('pmottoInp').value);showToast('✍️ 寄语已更新')\"><!--pi:a3030bf8f16dc6-->保存<!--/pi--></button></div>";h+="<div class=\"list-item\" onclick=\"presetWP()\"><span>🔄</span><span><!--pi:dc0d18eb82fd3c-->恢复桌面默认<!--/pi--></span></div>";h+="<div class=\"list-item\" onclick=\"presetLS()\"><span>🔄</span><span><!--pi:f038667e78089c-->恢复锁屏默认<!--/pi--></span></div>";h+=PUI.sectionTitle(PI18n.t("483a09094e73c2"));h+="<div style=\"font-size:12px;color:#888;padding:0 4px 8px\"><!--pi:e1c68db51b8d8a-->五主题已按概念方向重置桌面、聊天与全页布局骨架；主题管图标、界面配色与装饰，壁纸单独换，互不影响。自定义壁纸/聊天背景仍在，装饰层不会挡点击<!--/pi--></div>";var themes=[['moonlight','🌙 月夜星尘','#122544','#e8c87a'],['matcha','🍵 抹茶奶盖','#a8bf7e','#f7f4e3'],['pixel','👑 像素王宫','#2a1a52','#e8c87a'],['mist','🌊 雾蓝海盐','#a9c6da','#eef4f8'],['cherry','🍒 樱桃汽水','#d63a3a','#fff6ec']];for(var i=0;i<themes.length;i++){h+='<div class="list-item ptheme-row" data-theme="'+themes[i][0]+'" onclick="psetTheme(\''+themes[i][0]+'\')"><span class="ptheme-swatch" style="background:linear-gradient(135deg,'+themes[i][2]+' 55%,'+themes[i][3]+' 55%)"></span><span style="flex:1">'+PI18n.s(themes[i][1])+'</span>'+(theme===themes[i][0]?"<span style=\"color:var(--accent);font-weight:700\"><!--pi:65d98e21d98357-->✓ 使用中<!--/pi--></span>":'<span></span>')+'</div>'}h+=PUI.sectionTitle(PI18n.t("439cccbce46e9a"));var _wxOn=(typeof pwxRealEnabled==='function')?pwxRealEnabled():true;var _wxCity=(typeof pwxCityGet==='function')?pwxCityGet():'';
h+="<div class=\"list-item\"><span style=\"flex:1\"><!--pi:df370e6b344f94-->真实天气开关<!--/pi--><div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:28a93ea92a1246-->开：桌面天气小组件显示当地真实天气（联网获取，填城市最准，留空按 IP 定位可能偏）；关：显示虚拟天气，并明确标注不是当地天气。开关只管桌面小组件，不改变聊天里 AI 的真实天气感知，也不禁止天气 App 手动获取。桌面天气模块上也有同一个开关。<!--/pi--></div></span><input type=\"checkbox\" id=\"pwxRealOn\" "+(_wxOn?'checked':'')+' onchange="pwxSettingToggle(this.checked)" style="width:20px;height:20px"></div>';
h+="<div style=\"display:flex;gap:8px;margin-bottom:8px\"><input id=\"pwxCityInp\" maxlength=\"60\" placeholder=\"所在城市，如 广州（留空按 IP 定位）\" data-pi-placeholder=\"b8682c3dcf550e\" value=\""+_wxCity.replace(/"/g,'&quot;')+"\" style=\"flex:1;padding:10px 12px;border-radius:12px;border:1px solid var(--line,#ccc);background:var(--cream-card,#fff);color:var(--ink,#333)\"><button class=\"pent-btn\" onclick=\"pwxSettingCity()\"><!--pi:d080ecb8ab7c28-->保存并刷新<!--/pi--></button></div>";
h+=PUI.sectionTitle(PI18n.t("b105d62068a428"));h+="<div class=\"list-item\" onclick=\"prModelManager()\"><span>🤖</span><span><!--pi:d8df7ccd11047a-->AI 模型管理<!--/pi--></span><span style=\"color:#888;font-size:12px\">"+(typeof pgetActive==='function'&&pgetActive()?pmEsc(pgetActive().name)+' · '+pmEsc(activeModelId):'DeepSeek')+'</span></div>';h+="<div class=\"list-item\" onclick=\"popenApp('paMcp')\"><span>🔌</span><span style=\"flex:1\"><!--pi:7d7f9135913436-->MCP 工具<!--/pi--></span><span style=\"color:#888;font-size:12px\">"+(typeof pmcpEnabledTools==='function'?pmcpEnabledTools().length+PI18n.t("cdde35e200301a"):'')+'</span></div>';h+=PUI.sectionTitle(PI18n.t("a25f011678d7ed"));h+=PUI.button(PI18n.t("63ab9d422146ce"),'pbackup()',{style:'width:100%;margin-bottom:8px'});h+="<button class=\"pent-btn\" style=\"width:100%;margin-bottom:8px\" onclick=\"prestore()\"><!--pi:7e03a09c0ea597-->📥 导入备份<!--/pi--></button>";h+="<button class=\"pent-btn\" style=\"width:100%;margin-bottom:8px\" onclick=\"pbackupDrill()\"><!--pi:9432924d36729d-->🧪 恢复演练自检（只读，不改数据）<!--/pi--></button>";h+="<button class=\"pent-btn\" style=\"width:100%;margin-bottom:8px\" onclick=\"pentOpenRescue()\"><!--pi:1cfb79600c8e3e-->🛟 备份救急（独立入口：导出备份/安全模式/重启）<!--/pi--></button>";if(window.__pentSafeMode)h+="<button class=\"pent-btn\" style=\"width:100%;margin-bottom:8px\" onclick=\"pentExitSafeMode()\"><!--pi:a24fcc6d42fa5b-->🧯 当前是安全模式：点这里退出并重启<!--/pi--></button>";h+="<div style=\"font-size:12px;color:var(--ink-soft);padding:0 4px 8px;line-height:1.6\"><!--pi:875a00ec533494-->🛟 备份救急入口就在设置最上方的大横幅，这里也能进。它是独立一页，不依赖主界面：主界面打不开、卡死、白屏时也能进，一键导出不带 Key 的备份、安全模式重启、普通重启。锁屏上也有入口；主界面没启动起来时会自动弹出救急入口。单文件 HTML 版在文件名后加 #rescue 打开，也能直接进救急页，不用同目录带别的文件。<!--/pi--></div>";h+='<div style="font-size:12px;color:var(--ink-soft);padding:0 4px 8px;line-height:1.6"><!--pi:4c9f12ce4d38c3-->🔐 导出时可设密码加密备份（留空=普通备份，旧版也能导；密码忘了打不开、找不回来）。备份不含任何 API Key，换手机导入后重新填 Key。安卓版 Key 存在系统密钥库里、不明文落盘；HTML/浏览器版没有密钥库，Key 存浏览器本地，别在公用电脑填。<!--/pi--></div>';var _dw=(typeof PStore!=='undefined'&&PStore.dual)?PStore.dual:{enabled:function(){return true},status:function(){return null}};var _dws=_dw.status();var _dwTxt=_dws?(_dws.on===false?'已关':(_dws.error?'上次对账失败：'+String(_dws.error).replace(/</g,'&lt;'):PI18n.t("95ce1d0e2280e7",{time:new Date(_dws.at).toLocaleString(PI18n.lang()),same:(_dws.counts||{}).ok||0,shadow:(_dws.counts||{}).reshadowed||0,restored:(_dws.counts||{}).restored||0}))):'还没对账过，打开 App 后自动对';h+="<div class=\"list-item\"><span style=\"flex:1\"><!--pi:2e302d345c886c-->🧱 存储双写（重构第3+4步）<!--/pi--><div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:7be10ff4b002c3-->默认开。设置/备忘/纪念日/记忆宫殿/世界书等数据在原地保存的同时，往 IndexedDB 存一份影子并自动对账；原数据丢了能从影子恢复。聊天/日记本来就在 IndexedDB。含 Key 的配置和锁不双写。关掉只停双写，数据照常存。<!--/pi-->"+_dwTxt+'</div></span><input type="checkbox" id="pdualOn" '+(_dw.enabled()?'checked':'')+' onchange="pdualToggle(this.checked)" style="width:20px;height:20px"></div>';h+="<button class=\"pent-btn\" style=\"width:100%;margin-bottom:8px\" onclick=\"pdualReconcile()\"><!--pi:4722cf77559023-->🧱 立即对账双写影子<!--/pi--></button>";h+="<div class=\"list-item\" onclick=\"popenApp('paMemory')\"><span>🧠</span><span style=\"flex:1\"><!--pi:4e7fb344d10027-->记忆宫殿<!--/pi--></span><span style=\"color:var(--ink-soft);font-size:12px\"><!--pi:39a1a44ce632b0-->按对话 · 100条提炼<!--/pi--></span></div>";h+="<div class=\"list-item\" onclick=\"popenApp('paWorldbook')\"><span>📚</span><span style=\"flex:1\"><!--pi:7f52a4992da454-->世界书 / 酒馆角色卡<!--/pi--><div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:2bcda387e1b514-->导入角色卡（JSON/PNG）、世界书按角色/话题加载；系统应用不可卸载、AI锁不了<!--/pi--></div></span><span style=\"color:var(--ink-soft);font-size:12px\"><!--pi:9f2560805a4aac-->SillyTavern 兼容<!--/pi--></span></div>";h+="<div class=\"list-item\" onclick=\"popenApp('paCardShop')\"><span>🃏</span><span style=\"flex:1\"><!--pi:3bb31d6ac3a5b8-->角色卡商店<!--/pi--><div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:ffa485088db65e-->内置原创预设角色与世界书，一键导入；商店可锁可删，删了不影响已导入内容<!--/pi--></div></span><span style=\"color:var(--ink-soft);font-size:12px\"><!--pi:d46213a3e00682-->预设上架<!--/pi--></span></div>";if(typeof penhSettingsHTML==='function')h+=penhSettingsHTML();h+="<div class=\"list-item\" onclick=\"prHelp()\"><span>❓</span><span style=\"flex:1\"><!--pi:f8852039182ddd-->不知道该导哪个？看帮助<!--/pi--></span><span style=\"color:var(--ink-soft);font-size:12px\"><!--pi:5fa59ea0f0ab27-->导入导出说明<!--/pi--></span></div>";var _mc=(typeof pmultiCfg==='function')?pmultiCfg():{on:true,max:5,pace:'natural'};h+=PUI.sectionTitle(PI18n.t("f2b15c84acef31"));h+="<div class=\"list-item\"><span style=\"flex:1\"><!--pi:54f4e822349bcb-->AI 连发多条（像真人）<!--/pi--><div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:a2051ccf4e8308-->一次回复拆成几条短消息连着发，含「……」「？」单独一条；一次生成分条上屏，不额外烧 API<!--/pi--></div></span><input type=\"checkbox\" id=\"pmultiOn\" "+(_mc.on?'checked':'')+' onchange="pmultiSet({on:this.checked});showToast(this.checked?\'已开：AI 会连发多条 💬\':\'已关：AI 只发一条\')" style="width:20px;height:20px"></div>';h+="<div class=\"list-item\"><span style=\"flex:1\"><!--pi:fc0c02de3201f4-->最多连发条数<!--/pi--></span><select id=\"pmultiMax\" onchange=\"pmultiSet({max:parseInt(this.value,10)})\" style=\"padding:6px;border-radius:8px\">"+[2,3,4,5,6].map(function(n){return '<option value="'+n+'"'+(_mc.max===n?' selected':'')+'>'+n+" <!--pi:f004f1d84cf962-->条<!--/pi--></option>"}).join('')+'</select></div>';h+="<div class=\"list-item\"><span style=\"flex:1\"><!--pi:37808991688fa1-->连发节奏<!--/pi--></span><select id=\"pmultiPace\" onchange=\"pmultiSet({pace:this.value})\" style=\"padding:6px;border-radius:8px\">"+[['fast','快 · 噼里啪啦'],['natural','自然'],['slow','慢 · 像慢慢打字']].map(function(o){return '<option value="'+o[0]+'"'+(_mc.pace===o[0]?' selected':'')+'>'+PI18n.s(o[1])+'</option>'}).join('')+'</select></div>';var _mir=(typeof pmirrorCfg==='function')?pmirrorCfg():{on:false};h+="<div class=\"list-item\"><span style=\"flex:1\"><!--pi:cb50a7078c6f50-->🪞 镜像输入框（本地模拟）<!--/pi--><div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:7a84b99f28c79f-->默认关。开启后聊天底栏会演它打字/改稿/发送的公开草稿：点按展开收起、长按临时偷看。只是本地演出，不额外调用 API、不联网、草稿轨迹不保存，也不展示内部推理或工具调用<!--/pi--></div></span><input type=\"checkbox\" id=\"pmirrorOn\" "+(_mir.on?'checked':'')+' onchange="pmirrorSet(this.checked);showToast(this.checked?\'已开：镜像输入框 🪞\':\'已关：镜像输入框\')" style="width:20px;height:20px"></div>';var _ce=(typeof pchatExtrasCfg==='function')?pchatExtrasCfg():{sigOn:false,innerOn:false};h+="<div class=\"list-item\"><span style=\"flex:1\"><!--pi:86bd8bd1d7ca54-->✍️ AI 自定义签名<!--/pi--><div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:fafa5c931e5211-->默认关，不套模板。开启后按角色人设+当前话题调用一次模型 API 生成签名并缓存，切角色/话题才重新生成，会产生少量 token 费用；关掉不显示签名、也不调用。签名完整换行显示，不截断<!--/pi--></div></span><input type=\"checkbox\" id=\"psigOn\" "+(_ce.sigOn?'checked':'')+' onchange="pchatExtrasSet({sigOn:this.checked});showToast(this.checked?\'已开：AI 按人设话题生成签名（少量 token）\':\'已关：不显示签名\')" style="width:20px;height:20px"></div>';h+="<div class=\"list-item\"><span style=\"flex:1\"><!--pi:7e068c47b621e4-->💭 AI 心理活动<!--/pi--><div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:cdfdc580840ec6-->默认关。开启后气泡下显示它没说出口的一句心理活动；不额外调用 API，同一次回复多输出一句，只多少量输出 token。关掉不显示<!--/pi--></div></span><input type=\"checkbox\" id=\"pinnerOn\" "+(_ce.innerOn?'checked':'')+' onchange="pchatExtrasSet({innerOn:this.checked});showToast(this.checked?\'已开：显示心理活动 💭\':\'已关：不显示心理活动\')" style="width:20px;height:20px"></div>';var _lt=(typeof plistenCfg==='function')?plistenCfg():{on:false,apiOn:false};h+="<div class=\"list-item\"><span style=\"flex:1\"><!--pi:59960fa20c8c62-->🎧 一起听 API 点评<!--/pi--><div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:09357c530aecf9-->默认关。一起听本身在歌单页/音乐 App 顶部开关。API 点评关=本地模板点评不烧 API；开=开歌/切歌/里程碑/暂停继续/结束时按角色人设+歌名调用一次当前模型生成点评，每次少量 token 费用；没配模型或调用失败自动降级本地点评，不卡播放。陪听条上也能直接开关<!--/pi--></div></span><input type=\"checkbox\" id=\"plistenApiOn\" "+(_lt.apiOn?'checked':'')+' onchange="plistenApiSet(this.checked)" style="width:20px;height:20px"></div>';var _mo=(typeof pmemOptCfg==='function')?pmemOptCfg():{on:true};h+="<div class=\"list-item\"><span style=\"flex:1\"><!--pi:3d93e250958f1e-->🧠 记忆优化（合并/纠正/召回）<!--/pi--><div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:2f1c1ead7f2052-->默认开：近重复自动合并、纠正旧事实留痕、召回多样性重排防一类挤满；合并前原文归档不删。关掉后原始记忆独立保留、不自动合并整理，召回只按相关性取<!--/pi--></div></span><input type=\"checkbox\" id=\"pmemoptOn\" "+(_mo.on?'checked':'')+' onchange="pmemOptToggle(this.checked)" style="width:20px;height:20px"></div>';var _am=(typeof pautomemCfg==='function')?pautomemCfg():{on:true};h+="<div class=\"list-item\"><span style=\"flex:1\"><!--pi:34408ce5b47878-->🧠 AI 主动记<!--/pi--><div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:caa5c4b54d4dc2-->默认开，主动性拉高。必须记清单一出现它就自己记：🎂生日纪念日 ❤️喜好 🚫忌讳 🤝约定 ⭐重要事件 💗情绪转折 🪪身份，不用等聊满100条提炼；下面还能加自定义关键词/规则。记了会小提示，宫殿里能看能删。防刷：一次最多5条、每话题每天最多20条、重复不记<!--/pi--></div></span><input type=\"checkbox\" id=\"pautomemOn\" "+(_am.on?'checked':'')+' onchange="pautomemToggle(this.checked)" style="width:20px;height:20px"></div>';if(typeof pautomemSettingsHTML==='function')h+=pautomemSettingsHTML();var _st=(typeof psteal!=='undefined')?psteal.cfg():{on:false};var _up=(typeof pupdate!=='undefined')?pupdate.cfg():{online:false};var _bc=(typeof phard!=='undefined')?phard.budgetCfg():{dailyCalls:0,monthlyCalls:0,dailyTokens:0,monthlyTokens:0,ctxChars:24000};var _bu=(typeof phard!=='undefined')?phard.usage():{dayCalls:0,dayTokens:0,monthCalls:0,monthTokens:0};h+=PUI.sectionTitle(PI18n.t("421ead6667ff4b"));h+='<div style="font-size:12px;color:#888;padding:0 4px 8px">'+PI18n.t('01a9477fe4e352',{dayCalls:PI18n.number(_bu.dayCalls),dayTokens:PI18n.number(_bu.dayTokens),monthCalls:PI18n.number(_bu.monthCalls),monthTokens:PI18n.number(_bu.monthTokens)})+'</div>';[['dailyCalls','每日调用上限（次）'],['monthlyCalls','每月调用上限（次）'],['dailyTokens','每日 Token 上限'],['monthlyTokens','每月 Token 上限'],['ctxChars','上下文压缩阈值（字）']].forEach(function(r){h+='<div class="list-item"><span style="flex:1">'+PI18n.s(r[1])+'</span><input type="number" min="0" value="'+_bc[r[0]]+'" onchange="phardSetBudget(\''+r[0]+'\',this.value)" style="width:110px;padding:8px;border-radius:10px;border:1px solid var(--line,#ccc);background:var(--cream-card,#fff);color:var(--ink,#333);text-align:center"></div>'});var _cx=(typeof phard!=='undefined')?phard.ctxCfg():{};var _cd=(typeof phard!=='undefined')?phard.CTX_DEFAULTS:{};h+=PUI.sectionTitle(PI18n.t("ad81dd6bc604d0"));h+='<div style="font-size:12px;color:#888;padding:0 4px 8px">'+PI18n.s('每处带多少上下文你说了算：调大它记得多但更烧 token，调小省钱。条数填 0 = 不带该处上下文。括号里是默认值，改完即时生效。')+'</div>';[['chatMsgs','💬 聊天带最近消息（条）'],['coreMem','🧠 核心档案注入（条）'],['moments','🌸 聊天带朋友圈（条）'],['diary','📔 聊天带日记（篇）'],['forumPosts','🗣️ 聊天带论坛帖（条）'],['forumReplies','🗣️ 论坛回帖带已有回复（条）'],['smsMsgs','✉️ 短信上下文（条）'],['groupHist','👥 群聊带历史（条）'],['groupMemMsgs','👥 聊天带群聊动态（条）'],['callHist','📞 通话带历史（条）'],['callSummaries','📞 聊天带通话摘要（通）'],['momentsGen','🌸 生成朋友圈参考聊天（条）'],['diaryGen','📔 写日记参考聊天（条）'],['checkChars','🔍 查手机拼装上限（字）'],['extractChars','🧠 记忆提炼拼装上限（字）']].forEach(function(r){h+='<div class="list-item"><span style="flex:1">'+PI18n.s(r[1])+"<div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:844b8cc8dff7c1-->默认<!--/pi--> "+_cd[r[0]]+'</div></span><input type="number" min="0" value="'+_cx[r[0]]+'" onchange="phardSetCtx(\''+r[0]+'\',this.value)" style="width:110px;padding:8px;border-radius:10px;border:1px solid var(--line,#ccc);background:var(--cream-card,#fff);color:var(--ink,#333);text-align:center"></div>'});h+=PUI.sectionTitle(PI18n.t("780c612ee44768"));h+="<div class=\"list-item\"><span style=\"flex:1\"><!--pi:3576dbf1bfcdad-->🫣 允许它偷图<!--/pi--><div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:de4e85834d59fa-->默认关。开启后它会从你的相册偷偷存几张到它的小手机相册，聊天时也可能偷偷截图收藏。全本地不上传，按话题隔离最多 30 张，翻它相册能抓包<!--/pi--></div></span><input type=\"checkbox\" id=\"pstealOn\" "+(_st.on?'checked':'')+' onchange="pstealToggle(this.checked)" style="width:20px;height:20px"></div>';h+="<div class=\"list-item\"><span style=\"flex:1\"><!--pi:fc9854c894398c-->🔔 联网查新版<!--/pi--><div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:bbc7c74001d5ab-->默认关，手动点「检查更新」才查。开启后每天最多自动查一次 GitHub Release；有新版可直接下载安装（校验包名/版本，跳系统安装覆盖，数据不丢；首次需允许安装未知应用）。测试版不走正式更新源<!--/pi--></div></span><input type=\"checkbox\" id=\"pupdateOn\" "+(_up.online?'checked':'')+' onchange="pupdateToggle(this.checked)" style="width:20px;height:20px"></div>';h+="<div class=\"list-item\" onclick=\"if(typeof pupdate!=='undefined')pupdate.checkOnline(true)\"><span>🔎</span><span style=\"flex:1\"><!--pi:7f68ebad19ba6b-->检查更新<!--/pi--></span><span style=\"color:var(--ink-soft);font-size:12px\"><!--pi:77432a43ce6dac-->查 GitHub Release，可下载安装<!--/pi--></span></div>";h+="<div class=\"list-item\" onclick=\"if(typeof pupdate!=='undefined')pupdate.showChangelog()\"><span>🎉</span><span style=\"flex:1\"><!--pi:39e7a51f54efd8-->本版更新日志<!--/pi--></span><span style=\"color:var(--ink-soft);font-size:12px\">v4.7.5</span></div>";var _mw=(typeof plife!=='undefined')?plife.moodCfg():{on:true};h+=PUI.sectionTitle(PI18n.t("5e8be5f4df302e"));h+="<div class=\"list-item\"><span style=\"flex:1\"><!--pi:5d7a717e78c50e-->🌈 情绪天气<!--/pi--><div style=\"font-size:12px;color:var(--ink-soft)\"><!--pi:fbcebe928e7f98-->桌面色调随它心情变：低落小雨、开心晴天彩虹。纯视觉，不烧 API，可关<!--/pi--></div></span><input type=\"checkbox\" id=\"pmoodWxOn\" "+(_mw.on?'checked':'')+' onchange="plifeMoodWxToggle(this.checked)" style="width:20px;height:20px"></div>';h+="<div class=\"list-item\" onclick=\"popenApp('paReverse')\"><span>🌙</span><span style=\"flex:1\"><!--pi:dcc904a263e282-->梦境 / 时光胶囊 / 小金库<!--/pi--></span><span style=\"color:var(--ink-soft);font-size:12px\"><!--pi:b0df19fc528b52-->在 AI 小手机里<!--/pi--></span></div>";h+="<div style=\"margin-top:16px;font-size:13px;color:#888\">📱 Phone Desktop v4.7.5<div style=\"font-size:12px;line-height:1.6;margin-top:6px\"><!--pi:42d4d1044306b0-->关于/开源备注：本项目 CC BY-NC 4.0。记忆系统借鉴 Ombre Brain（上游 MIT，融合版商用另授权）、心潮·念（PolyForm Noncommercial 非商业）、Obsidian（闭源，通用格式）、SullyOS·糯米机（源码可见非开源）、Mem0/Letta（Apache-2.0）、LangMem（MIT）的公开设计思想，全部原创实现、未复制第三方代码，署名与核查见帮助「记忆功能借鉴来源与协议」和源码 docs/memory-research.md。心理活动为原创实现，[INNER] 为本项目自定义标记协议；镜像输入框灵感来源 mirror-typing（CC BY-NC 4.0）见帮助。<!--/pi--></div></div>";var _sb=document.getElementById('pvueSettingsHost');PUI.setHTML(_sb,h,'settings');try{Object.keys(_keep).forEach(function(id){var el=document.getElementById(id);if(el&&el.value!==_keep[id])el.value=_keep[id]})}catch(e){}}

// ===== 帮助与使用说明（设置页子页，文案通俗版） =====
function prHelp(restore){
  var el=document.getElementById('paSettingsB'); if(!el) return;
  if(!restore&&_pSettingsView!=='help'){_pSettingsMainScroll=el.scrollTop||0;_pSettingsHelpScroll=0;_pSettingsHelpOpen=[]}
  _pSettingsView='help';
  _pSettingsSetTitle(PI18n.t("0b4326fa4828be"));
  function sec(t){return PUI.sectionTitle(t)}
  function card(t,b){return '<div style="background:var(--cream-card);border:1px solid var(--border-color);border-radius:16px;padding:12px 14px;margin:6px 12px;line-height:1.65;font-size:14px;color:var(--ink)"><div style="font-weight:700;margin-bottom:4px">'+t+'</div><div style="color:var(--ink-soft)">'+b+'</div></div>'}
  function faq(q,a){return '<details style="background:var(--cream-card);border:1px solid var(--border-color);border-radius:16px;padding:10px 14px;margin:6px 12px;line-height:1.65;font-size:14px;color:var(--ink)"><summary style="font-weight:700;cursor:pointer">'+q+'</summary><div style="color:var(--ink-soft);margin-top:6px">'+a+'</div></details>'}
  var h='';
  h+="<div style=\"display:flex;align-items:center;padding:0 0 12px;gap:8px\"><span onclick=\"pSettingsBackFromHelp()\" style=\"cursor:pointer;font-size:22px;min-width:36px\" aria-label=\"返回设置\" data-pi-aria-label=\"d00bfe7c685cf1\">‹</span><span style=\"font-size:18px;font-weight:600;flex:1\"><!--pi:737c54afb55478-->❓ 帮助与使用说明<!--/pi--></span></div>";
  h+=card(PI18n.t("a9e51f28b7ac3b"),PI18n.t("b8fbfaa1ede1a3"));
  h+="<button type=\"button\" id=\"pHelpRescueBanner\" onclick=\"pentOpenRescue()\" style=\"display:flex;align-items:center;gap:12px;width:calc(100% - 24px);margin:10px 12px 4px;padding:16px;border:2px solid var(--accent);border-radius:18px;background:var(--accent-grad);color:var(--on-accent);text-align:left;cursor:pointer;box-shadow:0 8px 20px rgba(0,0,0,.18);font:inherit\"><span style=\"font-size:30px;line-height:1\">🛟</span><span style=\"flex:1;min-width:0\"><span style=\"display:block;font-size:18px;font-weight:800;line-height:1.25\"><!--pi:824ce0d695c591-->备份救急（出问题先点这里）<!--/pi--></span><span style=\"display:block;margin-top:4px;font-size:13px;line-height:1.5;opacity:.94\"><!--pi:458258648e350a-->入口在设置最上方的大横幅，点这里也能直接进。主界面白屏/卡死时先导出不带 Key 的备份；单文件 HTML 版在文件名后加 #rescue 也能直达。<!--/pi--></span></span><span style=\"font-size:24px;font-weight:800\">›</span></button>";

  h+=sec(PI18n.t("dbeeb251c44345"));
  h+=card(PI18n.t("4ea31b5fd680f1"),PI18n.t("548fb4a345b115"));
  h+=card(PI18n.t("973776bf47bf42"),PI18n.t("7d2152194985fc"));
  h+=card(PI18n.t("8c0eea35c9725a"),PI18n.t("5465e95564afb0"));

  h+=sec(PI18n.t("a06408708e3a17"));
  h+=card(PI18n.t("4ce6c2f05f13f2"),PI18n.t("39b10a6dae2d64"));
  h+=card(PI18n.t("6dff97790f5d1b"),PI18n.t("6bb8520148ddc5"));
  h+=sec(PI18n.t("a6afebcb2c0e6f"));
  h+=card(PI18n.t("142c31e77ba36d"),PI18n.t("0ffc3f5d1ebec7"));
  h+=card(PI18n.t("f5218b4f71ec0a"),PI18n.t("44872d5554b141"));
  h+=card(PI18n.t("168043a5f8826e"),PI18n.t("0e57d543c4cb76"));
  h+=card(PI18n.t("351f2f0e1e885d"),PI18n.t("f82349c59d35dd"));
  h+=card(PI18n.t("f23ea9c831e3ab"),PI18n.t("726babefd39500"));
  h+=card(PI18n.t("78701cea4293aa"),PI18n.t("0c777655bf3f04"));
  h+=card(PI18n.t("e18d6aa7a4d263"),PI18n.t("2f7211856a1e47"));
  h+=card(PI18n.t("2311435dd6f245"),PI18n.t("7b84d7cf75527d"));
  h+=card(PI18n.t("10f20ada92ea78"),PI18n.t("61f589485ea7a3"));
  h+=card(PI18n.t("2e1e5750e1f5a1"),PI18n.t("1dc73044ec43d7"));
  h+=card(PI18n.t("2c6b55ccc318eb"),PI18n.t("01d4ddd70fbeae"));
  h+=card(PI18n.t("f9153013bdde05"),PI18n.t("8079a88b09c2fb"));
  h+=card(PI18n.t("496110c8ac04a7"),PI18n.t("e8946b17eea3c7"));
  h+=card(PI18n.t("61e4fe1cc500fb"),PI18n.t("a9ea297f01078b"));
h+=card(PI18n.t("469b50165a40d1"),PI18n.t("5abcfb260ccfe4"));
  h+=card(PI18n.t("9d7594afafd034"),PI18n.t("33f9a6750190d9"));
  h+=card(PI18n.t("3061c546a61ecd"),PI18n.t("927b7b0cec4fcf"));
  h+=card(PI18n.t("4606c7c94e82d2"),PI18n.t("3fc1c01f627071"));
  h+=card(PI18n.t("102bf400a6c7f1"),PI18n.t("547018ea0dadae"));
  h+=card(PI18n.t("42dbfb653ca4e9"),PI18n.t("c2b612e33c657d"));
  h+=card(PI18n.t("039e6b34e348b7"),PI18n.t("d0b30d56022ed2"));
  h+=card(PI18n.t("5d7a717e78c50e"),PI18n.t("145f34726438d5"));
  h+=card(PI18n.t("31233a49c6e6f0"),PI18n.t("8bee937b5b59ca"));
  h+=card(PI18n.t("f0c5205a05e1e7"),PI18n.t("3e8adeeee54efe"));
  h+=card(PI18n.t("8e76686b608516"),PI18n.t("19a08bdbd1ca91"));
  h+=card(PI18n.t("979b5c1f805bf5"),PI18n.t("b466d02049c13d"));
  h+=card(PI18n.t("16f542a8746d0a"),PI18n.t("d442398e7f021b"));
  h+=card(PI18n.t("446908fe258ed3"),PI18n.t("20db4d171c851c"));
  h+=card(PI18n.t("581a54e7c58412"),PI18n.t("c2f6dd8f6f406c"));
  h+=card(PI18n.t("08377b729d65a2"),PI18n.t("05c6ab895f3b42"));
  h+=card(PI18n.t("3a44c8af60b0eb"),PI18n.t("26e19dbadcb462"));
  h+=card(PI18n.t("192bf56947eabe"),PI18n.t("32699acd652af2"));
  h+=card(PI18n.t("d0a3b60d3dacdd"),PI18n.t("cb686ac21683bf"));
  h+=card(PI18n.t("fdf61fcc4287f7"),PI18n.t("88e156f4b49d49"));
  h+=card(PI18n.t("74f93ba55c551d"),PI18n.t("afcdaa4c2a8af8"));
  h+=card(PI18n.t("96cc80d08d5f03"),PI18n.t("c192fb2a049981"));
  h+=card(PI18n.t("4c639f928ced63"),PI18n.t("934eab93b8bf8c"));

  h+=card(PI18n.t("0edf549452d0c5"),PI18n.t("c71f724156f0ad"));
  h+=card(PI18n.t("2a72da979a3732"),PI18n.t("a2b312faa2ac03"));
  h+=card(PI18n.t("989736aa6fa42a"),PI18n.t("6d93623649a321"));
  h+=card(PI18n.t("f0565d49d9b95b"),PI18n.t("7dfd6bc02d7639"));
  h+=card(PI18n.t("f24c034448b19e"),PI18n.t("b9e2a77aef386f"));
  h+=card(PI18n.t("181887def1c0e2"),PI18n.t("a68c399692cf8e"));
  h+=card(PI18n.t("a0ac022fdf15e9"),PI18n.t("72894907d52e9f"));
  h+=card(PI18n.t("7fc58e77af4a5d"),PI18n.t("6826ff4dae0fcf"));
  h+=card(PI18n.t("6d2d2aa2603935"),PI18n.t("795bd31b5b54f6"));
  h+=sec(PI18n.t("5f9a33479b3c69"));
  h+=card(PI18n.t("f8f0350eb17c3a"),PI18n.t("37d73c53be2295"));
  h+=card(PI18n.t("36d5ae3263aff1"),PI18n.t("2125aa95f62756"));
  h+=card(PI18n.t("d0480816b6d6a5"),PI18n.t("a531d1fe328eb0"));

  h+=sec(PI18n.t("728ff097b600bc"));
  h+=card(PI18n.t("1baccd4ef8ed44"),PI18n.t("c98721039af75b"));
  h+=card(PI18n.t("a4bbd0b72b6e7a"),PI18n.t("1f98f46b925e3f"));
  h+=card(PI18n.t("173f9589940845"),PI18n.t("3bbc461ee3ccdc"));
  h+=card(PI18n.t("4f05d441801010"),PI18n.t("5612f971a231da"));
  h+=card(PI18n.t("db36254e42e393"),PI18n.t("c328b1a738732e"));
  h+=card(PI18n.t("1c36620b844a58"),PI18n.t("7929a6be95d2d6"));
  h+=card(PI18n.t("c3163009f6ac92"),PI18n.t("6dad69a3bcd3a1"));

  h+=sec(PI18n.t("fa82db4dbf8f1b"));
  h+=faq(PI18n.t("ae742d93cbed81"),PI18n.t("84fe65bc54fb53"));
  h+=faq(PI18n.t("28480e1c02a6f0"),PI18n.t("5be1aebc1ca191"));
  h+=faq(PI18n.t("686b38bdea83f8"),PI18n.t("c77cc497da390c"));
  h+=faq(PI18n.t("53d4c3abea6716"),PI18n.t("dd2d9893a10971"));
  h+=card(PI18n.t("6b006c5f9bdd9e"),PI18n.t("7045c51b082576"));
  h+=faq(PI18n.t("e5b82b9c3122c5"),PI18n.t("f36e7837c67f44"));
  h+=faq(PI18n.t("df050f92a59560"),PI18n.t("2195851d294d70"));
  h+=faq(PI18n.t("d13bf3ad08fce6"),PI18n.t("60d88f0dac0064"));
  h+=faq(PI18n.t("f93ea85f29e2f0"),PI18n.t("d76081a6152e84"));
  h+=faq(PI18n.t("a88c24ba79eb5d"),PI18n.t("d315a4b88c8781"));

  h+=card(PI18n.t("20657bb479cea5"),PI18n.t("6358980cd960ae"));
  h+=card(PI18n.t("a05a0cf7c2c4e8"),PI18n.t("7bb1f6e54f2c53"));
  h+=card(PI18n.t("90c58bcdb3fc68"),PI18n.t("22d0b7238762d4"));
h+=card(PI18n.t("2a731147f058b0"),PI18n.t("47ef43ceb63f7a"));
h+=card(PI18n.t("2b7fc7ac067c04"),PI18n.t("0015dc3243961e"));
h+=card(PI18n.t("6687502a9986ea"),PI18n.t("681f10da8e88d5"));
h+=card(PI18n.t("50e37feda517e5"),PI18n.t("fb75f791fbe89a"));
  h+=card(PI18n.t("f6aaa533ee74b1"),PI18n.t("395b1d15529562"));
  h+=card(PI18n.t("9f611f8a4316ca"),PI18n.t("a943b5e1579929"));
  h+=card(PI18n.t("2486a22e97fe94"),PI18n.t("4ec5922d5959d7"));
  h+=card(PI18n.t("d1aedb4e36edb6"),PI18n.t("1a1677b3512902"));
h+=card(PI18n.t("843a488fafed73"),PI18n.t("014d95a9ad6471"));
h+=card(PI18n.t("1699babe6d08c9"),PI18n.t("4575110891594e"));
  h+=card(PI18n.t("9e3d6e4e5a804b"),PI18n.t("389930113cf422"));
  h+=card(PI18n.t("b09e73f1eca471"),PI18n.t("d6030f2f7a3713"));
  h+=card(PI18n.t("7c4a1ad75eb8cb"),PI18n.t("cfaf1d5e3415af"));
  h+=card(PI18n.t("c1bd011f115341"),PI18n.t("5dfd24df06761d"));
  h+=card(PI18n.t("0304432935612d"),PI18n.t("a6d64dca20e0aa"));
  h+=card(PI18n.t("a85e421d60cc4f"),PI18n.t("8d1740378be64a"));
  h+=card(PI18n.t("5599607455ba0c"),PI18n.t("f9d9d95561eeb6"));
  h+=card(PI18n.t("d4bcfeebeca52e"),PI18n.t("d542afbd1972ed"));
  h+=card(PI18n.t("ce3362bd9d6083"),PI18n.t("acb69d37b97024"));
h+=card(PI18n.t("2e302d345c886c"),PI18n.t("aa5481fdeb21cb"));
  h+=card(PI18n.t("9ef2d89dc65711"),PI18n.t("0a6e3fb5ac9511"));
  h+=sec(PI18n.t("90ff3ddc812808"));
  h+=card(PI18n.t("bb521e7e83ef16"),PI18n.t("f007c6d9fdb4fb"));
  h+=card(PI18n.t("87c77cd6fa165b"),PI18n.t("19dbc2b19ff6bb"));
  h+=card(PI18n.t("49652535a30a89"),PI18n.t("a7986e9bc574d7"));
  h+=card(PI18n.t("e3273a0bdee6c2"),PI18n.t("23ac38c409e5b4"));

  h+="<div style=\"margin:16px 12px;font-size:13px;color:var(--ink-soft)\"><!--pi:a152c914b288db-->📱 p-ent-phone 小手机 · 欢迎回家<!--/pi--></div>";
  PUI.setHTML(el,h,'help');
  try{
    el.querySelectorAll('details').forEach(function(d,i){
      if(restore&&_pSettingsHelpOpen.indexOf(i)>=0)d.open=true;
      d.addEventListener('toggle',function(){pSettingsCaptureView()});
    });
  }catch(e){}
  el.onscroll=function(){if(_pSettingsView==='help')_pSettingsHelpScroll=el.scrollTop||0};
  var _top=restore?(_pSettingsHelpScroll||0):0;
  try{el.scrollTop=_top}catch(e){}
  if(typeof requestAnimationFrame==='function')requestAnimationFrame(function(){try{if(_pSettingsView==='help')el.scrollTop=_top}catch(e){}});
}

function pdualToggle(on){try{if(typeof PStore!=='undefined'&&PStore.dual){PStore.dual.setEnabled(on).then(function(){showToast(on?PI18n.t("44fd0cd6d4fad9"):PI18n.t("02e9b13931f5d2"));prSettings()})}}catch(e){showToast(PI18n.t("2f69843a1d8d79"))}}
function pdualReconcile(){try{if(typeof PStore!=='undefined'&&PStore.dual){showToast(PI18n.t("1e166f2a58a411"));PStore.dual.reconcile().then(function(st){showToast(st&&st.error?PI18n.t("b777617e5c8618"):(PI18n.t("b1969cd19766b2")+((st.counts||{}).ok||0)+PI18n.t("b5a3f5d9bb41ad")+((st.counts||{}).reshadowed||0)+PI18n.t("901bb74a71ab4d")+((st.counts||{}).restored||0)));prSettings()})}}catch(e){showToast(PI18n.t("b777617e5c8618"))}}

function pwxSettingToggle(on){if(typeof pwxSetRealEnabled==='function')pwxSetRealEnabled(on);if(on&&typeof pwxRefreshSilent==='function')pwxRefreshSilent({force:true});}
function pwxSettingCity(){var el=document.getElementById('pwxCityInp');if(!el)return;if(typeof pwxCitySet==='function')pwxCitySet(el.value);showToast(el.value.trim()?(PI18n.t("0d829a1856bbb1")+el.value.trim()):PI18n.t("ba2e63b04212db"));if(typeof pwxRefreshSilent==='function'){var p=pwxRefreshSilent({force:true});if(p&&p.then)p.then(function(ok){showToast(ok?PI18n.t("26bc1091a5f856"):PI18n.t("8c8af87177e38a"));if(typeof prenderDT==='function')prenderDT();});}}

function prSettings(){if(pSettingsRestoreView())return;pentVueMount('settings');}

// Language preferences are stored independently of conversation data.
function pLanguageSettingsHTML(){
  var en=PI18n.lang()==='en',r=PI18n.replyLang(),h='';
  h+='<section class="pui-card pent-language-card" data-pent-language><div class="pui-section">'+(en?'🌐 Language':PI18n.t("d0a4a7572f0e25"))+'</div>';
  h+='<label class="pds-field"><span class="pds-field-label">'+(en?'Interface language':PI18n.t("3d13868593ae4e"))+'</span><select data-ui-language onchange="pChangeLanguage(this.value)"><option value="zh-CN"'+(!en?' selected':'')+"><!--pi:9937e365aaf3a0-->简体中文<!--/pi--></option><option value=\"en\""+(en?' selected':'')+'>English</option></select></label>';
  h+='<label class="pds-field"><span class="pds-field-label">'+(en?'AI reply language':PI18n.t("bcc89ab90822ae"))+'</span><select data-reply-language onchange="PI18n.setReplyLanguage(this.value)"><option value="auto"'+(r==='auto'?' selected':'')+'>'+(en?'Follow character and conversation':PI18n.t("e1ce59aa18a6eb"))+'</option><option value="zh-CN"'+(r==='zh-CN'?' selected':'')+"><!--pi:9937e365aaf3a0-->简体中文<!--/pi--></option><option value=\"en\""+(r==='en'?' selected':'')+'>English</option></select></label>';
  h+='<p style="font-size:12px;color:var(--ink-soft);line-height:1.5">'+(en?'Only interface text changes. Your conversations, memories, character cards and custom data remain untouched.':PI18n.t("249e1a98bb5391"))+'</p></section>';
  return h;
}
function pChangeLanguage(v){
  if(!PI18n.setLanguage(v))return;
  if(typeof prSettingsContent==='function')prSettingsContent();
  try{if(typeof prenderDT==='function')prenderDT();}catch(e){}
  try{if(typeof ptick==='function')ptick();}catch(e){}
  try{if(typeof window.__pentRescueRefresh==='function')window.__pentRescueRefresh();}catch(e){}
  try{if(typeof renderQuickReplies==='function')renderQuickReplies()}catch(e){}
  PI18n.apply();
}
window.pChangeLanguage=pChangeLanguage;
