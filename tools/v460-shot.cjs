const { chromium } = require('/opt/hatch/skills/spaces/ts-runtime/dist/node_modules/playwright-core');
const fs=require('fs'),crypto=require('crypto');
(async()=>{
 const policy='/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
 const hash=crypto.createHash('sha256').update(fs.readFileSync(policy)).digest('hex');
 const browser=await chromium.launch({executablePath:'/opt/hatch/bin/hatch-chromium-sandbox',chromiumSandbox:true,args:[`--hatch-sandbox-read=/home/hatch/workspace/p-ent-phone`,`--hatch-webgl-allowed-domains-file=${policy}`,`--hatch-webgl-allowed-domains-sha256=${hash}`,'--disable-gpu']});
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});
 const errs=[];page.on('pageerror',e=>errs.push(String(e).slice(0,200)));
 await page.addInitScript(()=>{localStorage.setItem('pent_theme','cherry');localStorage.setItem('pent_onboarded','1');});
 await page.goto('file:///home/hatch/workspace/p-ent-phone/index.html');await page.waitForTimeout(2600);
 await page.evaluate(()=>{try{plsUnlock()}catch(e){} try{prenderDT()}catch(e){}});await page.waitForTimeout(700);
 const out='/home/hatch/workspace/your_files/';
 const clean=async()=>{await page.evaluate(()=>document.querySelectorAll('.pent-nb,.badge-toast').forEach(e=>e.remove()));await page.waitForTimeout(100)};
 // 种子假记忆
 console.log('seed',await page.evaluate(()=>{
   const conv=pmemCurrentConv();
   pmemAdd(conv,{text:'对方最讨厌香菜，闻到就皱眉，点菜要避开',importance:9,tier:'must',category:'preference',pinned:true,why:'禁忌必须避开'});
   pmemAdd(conv,{text:'约好周末一起去海边看日落，带上相机和外套',importance:8,tier:'must',category:'promise',triggerAt:Date.now()-86400000});
   pmemAdd(conv,{text:'海边日落那天风很大，对方把外套披给我，心里很暖',importance:6,tier:'optional',category:'event',tags:['海边'],emotion:'温暖',emotionValence:0.8,emotionIntensity:0.7});
   pmemAdd(conv,{text:'对方的生日是3月5号，要提前准备礼物',importance:9,tier:'must',category:'identity'});
   pmemAdd(conv,{text:'对方的生日是4月9号，要提前准备蛋糕',importance:9,tier:'must',category:'identity'});
   const list=pmemLoad(conv);
   return {conv,n:list.length,links:list.map(e=>(e.links||[]).length),conflicts:list.filter(e=>(e.conflictWith||[]).length).length,
     prompt:pmemPromptBlock(conv,'今晚吃什么',{noSerendipity:true}).slice(0,300)};
 }));
 await page.evaluate(()=>popenApp('paMemory'));await page.waitForTimeout(900);await clean();
 await page.screenshot({path:out+'p-ent-phone-v4.6.0-樱桃-记忆宫殿大改造实际渲染.png'});
 console.log('palace',await page.evaluate(()=>{const el=document.getElementById('pvueMemoryHost')||document.getElementById('paSettingsB');return el?el.innerText.slice(0,500):'NO HOST'}));
 // 试召回
 await page.evaluate(()=>{const i=document.getElementById('pmemRecallQ');if(i){i.value='海边日落';pmemRecallTestUI();}});
 await page.waitForTimeout(300);
 console.log('recallTest',await page.evaluate(()=>document.getElementById('pmemRecallOut')?.innerText.slice(0,300)));
 await page.evaluate(()=>{const el=document.getElementById('pvueMemoryHost');if(el)el.scrollTop=600});await page.waitForTimeout(300);await clean();
 await page.screenshot({path:out+'p-ent-phone-v4.6.0-樱桃-记忆条目钉选双链实际渲染.png'});
 // 一起听开关：歌单页点按
 await page.evaluate(()=>{try{pcloseApp()}catch(e){} try{popenApp('phone')}catch(e){} try{switchPage('playlist')}catch(e){}});
 await page.waitForTimeout(800);
 const before=await page.evaluate(()=>({on:plistenCfg().on,btn:document.querySelector('#plListenBar button')?.textContent}));
 console.log('btnDebug',await page.evaluate(()=>{const b=document.querySelector('#plListenBar button');if(!b)return 'no btn';const r=b.getBoundingClientRect();const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {rect:{x:r.x,y:r.y,w:r.width,h:r.height},text:b.textContent,top:top?top.tagName+'.'+top.className+'#'+top.id:'none',barDisplay:getComputedStyle(document.getElementById('plListenBar')).display,pageCls:document.getElementById('pagePlaylist')?.className}}));
 const btn=await page.$('#plListenBar button');
 if(btn) await btn.click();
 await page.waitForTimeout(600);
 const after=await page.evaluate(()=>({on:plistenCfg().on,btn:document.querySelector('#plListenBar button')?.textContent,bar:document.getElementById('plListenBar')?.innerText.slice(0,200)}));
 console.log('plistenToggle',before,after);
 await clean();await page.screenshot({path:out+'p-ent-phone-v4.6.0-樱桃-一起听开关实际渲染.png'});
 // 再点关
 const btn2=await page.$('#plListenBar button'); if(btn2) await btn2.click(); await page.waitForTimeout(500);
 console.log('plistenOff',await page.evaluate(()=>({on:plistenCfg().on,btn:document.querySelector('#plListenBar button')?.textContent})));
 console.log('pageErrors',errs);
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
