const { chromium } = require('/opt/hatch/skills/spaces/ts-runtime/dist/node_modules/playwright-core');
const fs=require('fs'),crypto=require('crypto');
(async()=>{
 const policy='/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
 const hash=crypto.createHash('sha256').update(fs.readFileSync(policy)).digest('hex');
 const browser=await chromium.launch({executablePath:'/opt/hatch/bin/hatch-chromium-sandbox',chromiumSandbox:true,args:[`--hatch-sandbox-read=/home/hatch/workspace/p-ent-phone`,`--hatch-webgl-allowed-domains-file=${policy}`,`--hatch-webgl-allowed-domains-sha256=${hash}`,'--disable-gpu']});
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});
 const errs=[];page.on('pageerror',e=>errs.push(String(e).slice(0,200)));
 await page.addInitScript(()=>{
  localStorage.setItem('pent_theme','cherry');localStorage.setItem('pent_onboarded','1');
  localStorage.setItem('pent_mcp_v1',JSON.stringify({enabled:false,showCalls:true,bindings:{bres:['m1']},servers:[
   {id:'m1',name:'搜索服务器',url:'https://example.com/search-mcp',apiKey:'',headers:'',enabled:true,group:'搜索',note:'假数据一',tools:[{name:'search',description:'搜网页',enabled:true,permission:'readonly',inputSchema:{type:'object',properties:{}}}]},
   {id:'m2',name:'笔记服务器',url:'https://example.com/notes-mcp',apiKey:'',headers:'',enabled:true,group:'笔记',note:'假数据二',tools:[{name:'read_note',description:'读笔记',enabled:true,permission:'readonly',inputSchema:{type:'object',properties:{}}}]}
  ]}));
 });
 await page.goto('file:///home/hatch/workspace/p-ent-phone/index.html');await page.waitForTimeout(2600);
 await page.evaluate(()=>{try{plsUnlock()}catch(e){} try{prenderDT()}catch(e){}});await page.waitForTimeout(700);
 const out='/home/hatch/workspace/your_files/';
 const clean=async()=>{await page.evaluate(()=>document.querySelectorAll('.pent-nb,.toast,.badge-toast').forEach(e=>e.remove()));await page.waitForTimeout(100)};
 // 旧总开关关+旧bindings迁移: 两台逐台关闭; 再逐台打开验证互不影响
 console.log('mcpMigration',await page.evaluate(()=>{
   const before=pmcpState.servers.map(s=>({id:s.id,enabled:s.enabled,scope:s.scope,avail:pmcpServerAvailable(s,'bres','default')}));
   pmcpState.servers.forEach(s=>s.enabled=true);
   const afterEnable=pmcpEnabledTools().map(t=>t._serverId);
   _pmcpSel.m1={aid:'bres',rid:'default'}; pmcpBind('m1','topic',false);
   const afterM1Off=pmcpEnabledTools().map(t=>t._serverId);
   const m2Scope=JSON.parse(JSON.stringify(pmcpServer('m2').scope));
   pmcpClearBind('m1','topic');
   return {before,afterEnable,afterM1Off,m2Scope,restored:pmcpEnabledTools().map(t=>t._serverId),hasGlobal:'enabled' in pmcpState,hasBindings:'bindings' in pmcpState};
 }));
 await page.evaluate(()=>popenApp('paMcp'));await page.waitForTimeout(800);await clean();
 await page.screenshot({path:out+'p-ent-phone-v4.5.2-樱桃-MCP逐台单独设置实际渲染.png'});
 await page.evaluate(()=>{const e=document.getElementById('paMcpB');e.scrollTop=e.scrollHeight});await page.waitForTimeout(400);await clean();await page.screenshot({path:out+'p-ent-phone-v4.5.2-樱桃-MCP第二台单独设置实际渲染.png'});await page.evaluate(()=>{document.getElementById('paMcpB').scrollTop=0});
 console.log('mcpUI',await page.evaluate(()=>({globalToggle:!!document.getElementById('pmcpEnabled'),cards:[...document.querySelectorAll('#paMcpB b')].map(e=>e.textContent).filter(t=>t.includes('只设置这一台')).length,text:document.getElementById('paMcpB').innerText.slice(0,300)})));
 // 表情: 先 focus 输入框模拟键盘已弹, 点表情后应 blur 且面板开; 再点关闭也不 focus
 await page.evaluate(()=>{try{popenApp('phone')}catch(e){} switchPage('chat');document.getElementById('msgInput').focus()});
 await page.waitForTimeout(350);
 await page.click('#emojiToggle');await page.waitForTimeout(350);
 console.log('emojiOpen',await page.evaluate(()=>({panel:document.getElementById('emojiPanel').classList.contains('show'),active:document.activeElement&&document.activeElement.id})));
 await clean();await page.screenshot({path:out+'p-ent-phone-v4.5.2-樱桃-表情面板不弹键盘实际渲染.png'});
 await page.click('#emojiToggle');await page.waitForTimeout(300);
 console.log('emojiClose',await page.evaluate(()=>({panel:document.getElementById('emojiPanel').classList.contains('show'),active:document.activeElement&&document.activeElement.id})));
 // 短信列表无头像框
 await page.evaluate(async()=>{try{await idbPut('pent_sms_msgs_'+activeAgentId+'_default',[{id:'s1',role:'ai',text:'短信列表预览测试',time:Date.now()}])}catch(e){console.log(e)} popenApp('paMessages')});
 await page.waitForTimeout(1000);
 console.log('smsList',await page.evaluate(()=>({avatarFrames:document.querySelectorAll('#paMessagesB .psms-avatar').length,text:document.getElementById('paMessagesB').innerText.slice(0,200)})));
 await clean();await page.screenshot({path:out+'p-ent-phone-v4.5.2-樱桃-短信列表无头像框实际渲染.png'});

 await page.evaluate(()=>{bresProfile.avatar='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#7a4a9e"/><circle cx="50" cy="42" r="24" fill="#ffe7f2"/></svg>');userProfile.avatar='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#2e8b6e"/><circle cx="50" cy="42" r="24" fill="#fff7d6"/></svg>');updateAvatars();pcallStart('voice')});
 await page.waitForTimeout(700);
 console.log('callAvatars',await page.evaluate(()=>({ai:!!document.querySelector('#pcallAiAvatar img'),me:!!document.querySelector('#pcallUserAvatar img'),text:document.getElementById('pcallOv').innerText.slice(0,160)})));
 await clean();await page.screenshot({path:out+'p-ent-phone-v4.5.2-樱桃-通话双方头像实际渲染.png'});
 await page.evaluate(()=>{pcallHangup();pcallStart('video')});await page.waitForTimeout(500);
 console.log('callVideoAvatars',await page.evaluate(()=>({ai:!!document.querySelector('#pcallAiAvatar img'),me:!!document.querySelector('#pcallUserAvatar img')})));
 await clean();await page.screenshot({path:out+'p-ent-phone-v4.5.2-樱桃-视频通话双方头像实际渲染.png'});
 await page.evaluate(()=>pcallHangup());await page.waitForTimeout(300);
 // 键盘模拟: 视口缩矮到520(键盘占324), 各输入处应上移贴可见区
 await page.setViewportSize({width:390,height:520});await page.waitForTimeout(500);
 const kbCheck=async(name,setup,sel)=>{
   await page.evaluate(setup);await page.waitForTimeout(700);
   const r=await page.evaluate((sel)=>{const e=document.querySelector(sel);if(!e)return null;e.focus();const b=e.getBoundingClientRect();return{bottom:Math.round(b.bottom),top:Math.round(b.top),vh:innerHeight,appH:getComputedStyle(document.documentElement).getPropertyValue('--app-h'),active:document.activeElement&&document.activeElement.id}},sel);
   await page.waitForTimeout(500);
   const r2=await page.evaluate((sel)=>{const e=document.querySelector(sel);if(!e)return null;const b=e.getBoundingClientRect();return{bottom:Math.round(b.bottom),top:Math.round(b.top),vh:innerHeight}},sel);
   console.log('keyboard',name,JSON.stringify(r),JSON.stringify(r2));
   await clean();await page.screenshot({path:out+'p-ent-phone-v4.5.2-键盘上移-'+name+'实际渲染.png'});
 };
 await kbCheck('聊天',()=>{try{popenApp('phone')}catch(e){} switchPage('chat')},'#msgInput');
 await kbCheck('短信',async()=>{popenApp('paMessages');await psmsOpenChat(activeAgentId,'default')},'#psmsInp');
 await kbCheck('设置表单',()=>{popenApp('paSettings')},'#paSettingsB input:not([type=checkbox])');
 await kbCheck('群聊',()=>{popenApp('paGroup');pgroupNew();pgroupCreate()},'#pgroupInp');
 await page.evaluate(()=>popenApp('paForum'));await page.waitForTimeout(1200);
 await kbCheck('论坛',()=>{if(typeof pforumNewPost==='function')pforumNewPost();else{const b=[...document.querySelectorAll('#paForumB button,#paForumB .pent-btn')].find(e=>e.textContent.includes('发帖'));if(b)b.click()}},'#pfContent');
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(400);
 await page.evaluate(()=>{document.querySelectorAll('.pkb-overlay').forEach(e=>e.remove());popenApp('paCottage')});await page.waitForTimeout(1000);await page.evaluate(()=>{try{pcotPanel('dress')}catch(e){}});await page.waitForTimeout(500);
 console.log('cottage',await page.evaluate(()=>{const e=document.getElementById('paCottageB');e.scrollTop=e.scrollHeight;const b=e.getBoundingClientRect();const last=e.querySelector('#pcotPanel');return{scrollH:e.scrollHeight,clientH:e.clientHeight,scrollTop:Math.round(e.scrollTop),padB:getComputedStyle(e).paddingBottom,bodyBottom:Math.round(b.bottom),vh:innerHeight}}));
 await page.waitForTimeout(400);await clean();await page.screenshot({path:out+'p-ent-phone-v4.5.2-樱桃-小屋滑到底部实际渲染.png'});
 // 签名长文完整+心理活动+Toast五主题(假数据缓存签名,不调用API)
 await page.evaluate(()=>{popenApp('phone');switchPage('chat');PStore.ls.setJSON('pent_chat_extras',{sigOn:true,innerOn:true});var c={};c[psigKey()]='樱桃汽水冒泡的夜里也想陪你把今天慢慢说完';PStore.ls.setJSON('pent_ai_signature',c);psigRefresh(false);messages.push({id:'inner1',role:'ai',text:'好，我陪你慢慢说。',inner:'其实有点怕你累了还硬撑，先哄她坐下。',time:Date.now()});renderMessages(true);showToast('Toast 对比度测试：这行字要看得清清楚楚')});
 await page.waitForTimeout(700);
 console.log('sigInner',await page.evaluate(()=>{const st=document.getElementById('statusText');return{sig:st.textContent,sigH:Math.round(st.getBoundingClientRect().height),inner:document.querySelector('.pinner-thought')&&document.querySelector('.pinner-thought').textContent,toastBg:getComputedStyle(document.querySelector('.toast')).backgroundColor,toastColor:getComputedStyle(document.querySelector('.toast')).color,thoughtRect:(()=>{const e=document.querySelector('.pinner-thought');const r=e.getBoundingClientRect();const row=e.parentElement.getBoundingClientRect();return{x:Math.round(r.x),w:Math.round(r.width),rowX:Math.round(row.x),rowW:Math.round(row.width),dir:getComputedStyle(e.parentElement).flexDirection,parent:e.parentElement.className}})()}}));
 await page.screenshot({path:out+'p-ent-phone-v4.5.2-樱桃-签名完整心理活动Toast实际渲染.png'});
 for(const th of ['moonlight','matcha','pixel','mist']){await page.evaluate((th)=>{document.body.dataset.ptheme=th;showToast('Toast '+th+' 对比度测试文字')},th);await page.waitForTimeout(350);console.log('toast',th,await page.evaluate(()=>{const t=document.querySelector('.toast');return{bg:getComputedStyle(t).backgroundColor,color:getComputedStyle(t).color}}));await page.screenshot({path:out+'p-ent-phone-v4.5.2-'+th+'-Toast实际渲染.png'})}
 console.log('errors',JSON.stringify(errs));await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
