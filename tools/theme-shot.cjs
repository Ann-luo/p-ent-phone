const { chromium } = require('/opt/hatch/skills/spaces/ts-runtime/dist/node_modules/playwright-core');
const fs=require('fs'),crypto=require('crypto');
(async()=>{
 const policy='/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
 const hash=crypto.createHash('sha256').update(fs.readFileSync(policy)).digest('hex');
 const browser=await chromium.launch({executablePath:'/opt/hatch/bin/hatch-chromium-sandbox',chromiumSandbox:true,args:[`--hatch-sandbox-read=/home/hatch/workspace/p-ent-phone`,`--hatch-webgl-allowed-domains-file=${policy}`,`--hatch-webgl-allowed-domains-sha256=${hash}`,'--disable-gpu']});
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});
 const errs=[];page.on('pageerror',e=>errs.push(String(e).slice(0,200)));
 await page.addInitScript(()=>{localStorage.setItem('pent_theme','cherry');localStorage.setItem('pent_onboarded','1');localStorage.setItem('pent_note','下午去拿快递');});
 await page.goto('file:///home/hatch/workspace/p-ent-phone/index.html');await page.waitForTimeout(2600);
 await page.evaluate(()=>{try{plsUnlock()}catch(e){} try{prenderDT()}catch(e){}});await page.waitForTimeout(900);
 const out='/home/hatch/workspace/your_files/';
 const themes=['cherry','moonlight','matcha','pixel','mist'];
 for(const t of themes){await page.evaluate((t)=>{psetTheme(t);prenderDT();document.getElementById('pdtpages').scrollLeft=0},t);await page.waitForTimeout(650);await page.screenshot({path:out+'p-ent-phone-v4.1.0-'+t+'-桌面实际渲染.png'});}
 // cherry page2-4
 await page.evaluate(()=>{psetTheme('cherry');prenderDT()});await page.waitForTimeout(500);
 for(let i=1;i<4;i++){await page.evaluate((i)=>{const p=document.getElementById('pdtpages');p.scrollLeft=p.clientWidth*i},i);await page.waitForTimeout(450);await page.screenshot({path:out+'p-ent-phone-v4.1.0-樱桃桌面第'+(i+1)+'页实际渲染.png'});}
 const counts=await page.evaluate(()=>({pages:[1,2,3,4].map(i=>document.getElementById('pdtp'+i).querySelectorAll('.pdt-app,.pcherry-slot,[data-app-id]').length),total:window._pdtTotalPages,dots:document.getElementById('pdtdots').innerText}));
 console.log('counts',JSON.stringify(counts));
 const apps=['paMessages','paPhotos','paMusic','paStore','paMemory','paSettings','paGames','paWeather'];
 for(const a of apps){await page.evaluate((a)=>{try{popenApp(a)}catch(e){console.log(e)}},a);await page.waitForTimeout(900);await page.screenshot({path:out+'p-ent-phone-v4.1.0-樱桃-'+a+'实际渲染.png'});await page.evaluate(()=>{try{pcloseApp()}catch(e){} try{pshowDesktop()}catch(e){}});await page.waitForTimeout(350);}
 console.log('errors',JSON.stringify(errs));await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
