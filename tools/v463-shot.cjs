const { chromium } = require('/opt/hatch/skills/spaces/ts-runtime/dist/node_modules/playwright-core');
const fs=require('fs'),crypto=require('crypto');
(async()=>{
 const policy='/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
 const hash=crypto.createHash('sha256').update(fs.readFileSync(policy)).digest('hex');
 const browser=await chromium.launch({executablePath:'/opt/hatch/bin/hatch-chromium-sandbox',chromiumSandbox:true,args:[`--hatch-sandbox-read=/home/hatch/workspace/p-ent-phone`,`--hatch-webgl-allowed-domains-file=${policy}`,`--hatch-webgl-allowed-domains-sha256=${hash}`,'--disable-gpu']});
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});
 const errs=[];page.on('pageerror',e=>errs.push(String(e).slice(0,200)));
 await page.addInitScript(()=>{localStorage.setItem('pent_theme','cherry');localStorage.setItem('pent_onboarded','1');localStorage.removeItem('pent_listen_together');});
 await page.goto('file:///home/hatch/workspace/p-ent-phone/index.html');await page.waitForTimeout(2600);
 await page.evaluate(()=>{try{plsUnlock()}catch(e){} try{prenderDT()}catch(e){}});await page.waitForTimeout(700);
 const out='/home/hatch/workspace/your_files/';
 const clean=async()=>{await page.evaluate(()=>document.querySelectorAll('.pent-nb,.badge-toast,.toast').forEach(e=>e.remove()));await page.waitForTimeout(100)};
 await page.evaluate(async()=>{await idbPut('pent_music',[{id:'mu_t',name:'测试歌.mp3',size:0,data:'',src:'https://example.com/test.mp3',type:'direct',time:Date.now()}]);});
 await page.evaluate(()=>popenApp('paMusic'));await page.waitForTimeout(1000);await clean();
 // 假模型：不烧真 Key，记录调用次数
 await page.evaluate(()=>{window.__apiCalls=0;window.pchatCompletion=async()=>{window.__apiCalls++;return '假API点评：这首前奏一响我就坐直了';};});
 const r1=await page.evaluate(async()=>{
   const def=plistenCfg();
   plistenSet(true); plistenStart('测试歌','music','start');
   await new Promise(r=>setTimeout(r,400));
   const localComment=document.getElementById('pmListenBar').textContent.includes('假API点评');
   const callsLocal=window.__apiCalls;
   plistenApiSet(true); plistenStart('测试歌','music','switch');
   await new Promise(r=>setTimeout(r,600));
   const bar=document.getElementById('pmListenBar');
   return {def,localUsedApi:localComment,callsLocal,callsApi:window.__apiCalls,
     apiCommentShown:bar.textContent.includes('假API点评'),barHasApiRow:bar.textContent.includes('API 点评'),
     cfg:plistenCfg()};
 });
 console.log('listenApi',JSON.stringify(r1));
 await clean();
 await page.screenshot({path:out+'p-ent-phone-v4.6.3-樱桃-一起听API点评实际渲染.png'});
 // 失败降级：模型抛错应保留本地点评
 const r2=await page.evaluate(async()=>{
   window.pchatCompletion=async()=>{throw new Error('fake fail')};
   plistenStart('另一首','music','switch');
   await new Promise(r=>setTimeout(r,600));
   const t=document.getElementById('pmListenBar').textContent;
   return {keptLocal:t.length>0 && !t.includes('假API点评'), snippet:t.slice(0,120)};
 });
 console.log('fallback',JSON.stringify(r2));
 // 关 API 回本地：不再调用
 const r3=await page.evaluate(async()=>{
   window.__apiCalls=0;window.pchatCompletion=async()=>{window.__apiCalls++;return '不该出现';};
   plistenApiSet(false); plistenStart('第三首','music','switch');
   await new Promise(r=>setTimeout(r,400));
   return {calls:window.__apiCalls,cfg:plistenCfg()};
 });
 console.log('apiOff',JSON.stringify(r3));
 await clean();
 await page.screenshot({path:out+'p-ent-phone-v4.6.3-樱桃-一起听本地点评实际渲染.png'});
 console.log('pageErrors',JSON.stringify(errs));
 await browser.close();
})();
