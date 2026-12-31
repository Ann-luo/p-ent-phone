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
   {id:'w1',name:'喝水计数',icon:'💧',type:'count',count:5},
   {id:'w2',name:'今日清单',icon:'✅',type:'check',items:[{text:'交材料',done:true},{text:'散步',done:false}]},
   {id:'w3',name:'每日一句',icon:'🌸',type:'quote',content:'慢慢来，也是一种前进。',useApi:true,lastApi:'今天也要好好吃饭呀。'}]));
  localStorage.setItem('pent_custom_apps',JSON.stringify([
   {id:'a1',name:'灵感本',icon:'💡',type:'note',content:'把想到的点子先记下来。'},
   {id:'a2',name:'购物清单',icon:'🛒',type:'list',items:[{text:'牛奶',done:false},{text:'鸡蛋',done:true}]}]));
 });
 await page.goto('file:///home/hatch/workspace/p-ent-phone/index.html');await page.waitForTimeout(2600);
 await page.evaluate(()=>{try{plsUnlock()}catch(e){} try{prenderDT()}catch(e){}});await page.waitForTimeout(900);
 const out='/home/hatch/workspace/your_files/';
 for(const t of ['cherry','moonlight','matcha','pixel','mist']){
  await page.evaluate((t)=>{psetTheme(t);prenderDT();const p=document.getElementById('pdtpages');if(p)p.scrollLeft=0},t);
  await page.waitForTimeout(600);await page.screenshot({path:out+'p-ent-phone-v4.5.0-'+t+'-桌面实际渲染.png'});
 }
 await page.evaluate(()=>{psetTheme('cherry');prenderDT();const p=document.getElementById('pdtpages');p.scrollLeft=p.clientWidth});await page.waitForTimeout(700);
 await page.screenshot({path:out+'p-ent-phone-v4.5.0-樱桃-桌面第二页自定义小组件实际渲染.png'});
 await page.evaluate(()=>popenApp('paCustom'));await page.waitForTimeout(800);
 await page.screenshot({path:out+'p-ent-phone-v4.5.0-樱桃-自定义工坊实际渲染.png'});
 await page.evaluate(()=>popenApp('pcustom_a2'));await page.waitForTimeout(700);
 await page.screenshot({path:out+'p-ent-phone-v4.5.0-樱桃-自定义App实际渲染.png'});
 console.log('errors',JSON.stringify(errs));await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
