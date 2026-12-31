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
  localStorage.setItem('pent_custom_widgets',JSON.stringify([
   {id:'w1',name:'喝水计数',icon:'💧',type:'count',count:5,aiLockable:true},
   {id:'w2',name:'今日清单',icon:'✅',type:'check',items:[{text:'交材料',done:true},{text:'散步',done:false}]},
   {id:'w3',name:'阅读进度',icon:'📖',type:'progress',count:42,target:100,unit:'页'}]));
  localStorage.setItem('pent_custom_apps',JSON.stringify([
   {id:'a1',name:'灵感本',icon:'💡',type:'note',content:'把想到的点子先记下来。',aiLockable:true},
   {id:'a2',name:'购物清单',icon:'🛒',type:'list',items:[{text:'牛奶',done:false},{text:'鸡蛋',done:true}]}]));
 });
 await page.goto('file:///home/hatch/workspace/p-ent-phone/index.html');await page.waitForTimeout(2600);
 await page.evaluate(()=>{try{plsUnlock()}catch(e){} try{prenderDT()}catch(e){}});await page.waitForTimeout(800);
 const out='/home/hatch/workspace/your_files/';
 const clean=async()=>{await page.evaluate(()=>document.querySelectorAll('.pent-nb,.toast,.badge-toast').forEach(e=>e.remove()));await page.waitForTimeout(120)};
 const geo=[];
 // 五主题聊天：长名字/长签名压测输入区与顶栏
 for(const t of ['cherry','moonlight','matcha','pixel','mist']){
  await page.evaluate((t)=>{psetTheme(t);try{popenApp('phone')}catch(e){} switchPage('chat');
    document.getElementById('chatHeaderName').textContent='名字特别特别长的测试角色';
    document.getElementById('statusText').textContent='这是一句特别特别长的个性签名用来压测顶栏会不会遮挡按钮和输入框';
    document.getElementById('msgInput').value='输入框在这里';
  },t);
  await page.waitForTimeout(550);
  geo.push(await page.evaluate((t)=>{const r=s=>{const e=document.querySelector(s),b=e.getBoundingClientRect();return{x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),bottom:Math.round(b.bottom),right:Math.round(b.right)}};
    return{theme:t,input:r('#inputArea'),textarea:r('#msgInput'),header:r('.chat-header'),back:r('.chat-header .back'),menu:r('.chat-header .menu-btn')}},t));
  await clean();await page.screenshot({path:out+'p-ent-phone-v4.5.1-'+t+'-聊天输入区顶栏实际渲染.png'});
 }
 console.log('chat-geometry',JSON.stringify(geo));
 // 工坊四页 + 商店 + 自定义App + 桌面第二页
 await page.evaluate(()=>{psetTheme('cherry');try{_pgoHome()}catch(e){} prenderDT();const p=document.getElementById('pdtpages');if(p)p.scrollLeft=p.clientWidth});await page.waitForTimeout(650);
 await clean();await page.screenshot({path:out+'p-ent-phone-v4.5.1-樱桃-桌面第二页自定义小组件实际渲染.png'});
 for(const [tab,name] of [['home','自定义工坊首页'],['templates','模板库'],['locks','AI锁设置'],['transfer','导入导出']]){
  await page.evaluate((tab)=>{popenApp('paCustom');pcustomGo(tab)},tab);await page.waitForTimeout(650);
  await clean();await page.screenshot({path:out+'p-ent-phone-v4.5.1-樱桃-'+name+'实际渲染.png'});
 }
 await page.evaluate(()=>popenApp('pcustom_a2'));await page.waitForTimeout(650);
 await clean();await page.screenshot({path:out+'p-ent-phone-v4.5.1-樱桃-自定义App实际渲染.png'});
 await page.evaluate(()=>popenApp('paStore'));await page.waitForTimeout(900);
 const storeHasCustom=await page.evaluate(()=>document.getElementById('paStoreB').innerText.includes('灵感本')||document.getElementById('paStoreB').innerText.includes('自定义工坊'));
 console.log('storeHasCustom',storeHasCustom);
 await clean();await page.screenshot({path:out+'p-ent-phone-v4.5.1-樱桃-应用商店无自定义项实际渲染.png'});
 // 记忆星图点星打开原文
 await page.evaluate(()=>{try{pmemAdd(pmemCurrentConv(),{text:'星图点击测试原文：这条记忆点星星后应该完整打开。',importance:9,tier:'must',category:'explicit',source:'manual',confidence:.95,tags:['星图测试']})}catch(e){console.log(e)}
   popenApp('paMemory')});
 await page.waitForTimeout(900);
 await page.evaluate(()=>pmemUISet('view','star'));await page.waitForTimeout(650);
 await page.evaluate(()=>{const s=document.querySelector('.pmem-star');if(s)s.dispatchEvent(new MouseEvent('click',{bubbles:true}))});
 await page.waitForTimeout(650);
 const starText=await page.evaluate(()=>{const d=document.getElementById('pmemStarDetail');return d?d.innerText:''});
 console.log('starDetail',starText.slice(0,120));
 await clean();await page.screenshot({path:out+'p-ent-phone-v4.5.1-樱桃-记忆星图点星原文实际渲染.png'});
 // 子页返回键逐页
 for(const [pg,name] of [['wallet','钱包'],['timeline','回忆'],['diary','日记'],['todo','待办'],['moments','朋友圈'],['playlist','共享歌单'],['profile','我']]){
  await page.evaluate((pg)=>{try{popenApp('phone')}catch(e){} switchPage(pg)},pg);await page.waitForTimeout(650);
  const b=await page.evaluate(()=>{const e=document.querySelector('.page.active .back-btn');if(!e)return null;const r=e.getBoundingClientRect();return{w:Math.round(r.width),h:Math.round(r.height),x:Math.round(r.x),y:Math.round(r.y)}});
  console.log('back',name,JSON.stringify(b));
  await clean();await page.screenshot({path:out+'p-ent-phone-v4.5.1-樱桃-'+name+'返回键实际渲染.png'});
 }
 await page.evaluate(()=>{pmcpState.servers=[{id:'m1',name:'搜索服务器',url:'https://example.com/mcp',apiKey:'',headers:'',enabled:true,group:'搜索',note:'假数据',tools:[{name:'search',description:'搜网页',enabled:true,permission:'readonly'}]}];pmcpState.bindings={};pmcpSave();popenApp('paMcp')});
 await page.waitForTimeout(800);await clean();await page.screenshot({path:out+'p-ent-phone-v4.5.1-樱桃-MCP独立App绑定实际渲染.png'});
 console.log('mcpBound',await page.evaluate(()=>{pmcpBind('topic','m1',false);const off=pmcpEnabledTools().length;pmcpClearTopicBind();return{off,on:pmcpEnabledTools().length}}));
 await page.evaluate(async()=>{try{await idbPut('pent_sms_msgs_'+activeAgentId+'_default',[{id:'s1',role:'ai',text:'短信头像测试',time:Date.now()}])}catch(e){console.log(e)} popenApp('paMessages')});
 await page.waitForTimeout(1000);
 console.log('smsAvatar',await page.evaluate(()=>{const e=document.querySelector('.psms-avatar');if(!e)return null;const r=e.getBoundingClientRect();return{w:Math.round(r.width),h:Math.round(r.height),html:e.innerHTML.slice(0,120)}}));
 await clean();await page.screenshot({path:out+'p-ent-phone-v4.5.1-樱桃-短信列表头像实际渲染.png'});
 console.log('errors',JSON.stringify(errs));await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
