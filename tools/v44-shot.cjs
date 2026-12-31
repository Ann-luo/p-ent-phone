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
  const now=Date.now(),cats=['identity','preference','event','promise','relationship','emotion','daily','meme','explicit'];
  const mem=Array.from({length:18},(_,i)=>({id:'m'+i,text:'假记忆'+(i+1)+'：一起看海边日落、记住喜欢的歌',category:cats[i%6],importance:3+(i%8),emotionValence:(i%3-1)*0.6,emotionIntensity:0.6,tags:[i%2?'海边':'音乐'],time:now-i*86400000,recallCount:i%5,lastRecall:now-i*3600000,sources:[{type:'chat'}]}));
  localStorage.setItem('pent_mem3_bres::default',JSON.stringify(mem));
 });
 await page.goto('file:///home/hatch/workspace/p-ent-phone/index.html');await page.waitForTimeout(2600);
 await page.evaluate(()=>{try{plsUnlock()}catch(e){} try{prenderDT()}catch(e){}});await page.waitForTimeout(900);
 const out='/home/hatch/workspace/your_files/';
 for(const t of ['cherry','moonlight','matcha','pixel','mist']){
  await page.evaluate((t)=>{psetTheme(t);prenderDT();const p=document.getElementById('pdtpages');if(p)p.scrollLeft=0},t);
  await page.waitForTimeout(650);await page.screenshot({path:out+'p-ent-phone-v4.4.0-'+t+'-桌面实际渲染.png'});
 }
 await page.evaluate(()=>{psetTheme('cherry');prenderDT()});await page.waitForTimeout(500);
 const shots=[['paMemory',"pmemUISet('view','star')",'记忆星图'],['paCardShop',null,'角色卡商店上新'],['paNotify',null,'通知中心']];
 for(const [app,extra,name] of shots){
  await page.evaluate((a)=>{try{popenApp(a)}catch(e){}},app);await page.waitForTimeout(800);
  if(extra)await page.evaluate((s)=>eval(s),extra);
  await page.waitForTimeout(600);await page.screenshot({path:out+'p-ent-phone-v4.4.0-樱桃-'+name+'实际渲染.png'});
  await page.evaluate(()=>{try{pcloseApp()}catch(e){} try{pshowDesktop()}catch(e){}});await page.waitForTimeout(350);
 }
 await page.evaluate(()=>{popenApp('paSettings');setTimeout(()=>prMcpManager(),400)});await page.waitForTimeout(1200);
 await page.screenshot({path:out+'p-ent-phone-v4.4.0-樱桃-MCP实际渲染.png'});
 console.log('errors',JSON.stringify(errs));await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
