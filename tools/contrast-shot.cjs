const { chromium } = require('/opt/hatch/skills/spaces/ts-runtime/dist/node_modules/playwright-core');
const fs=require('fs'),crypto=require('crypto');
(async()=>{
 const policy='/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
 const hash=crypto.createHash('sha256').update(fs.readFileSync(policy)).digest('hex');
 const browser=await chromium.launch({executablePath:'/opt/hatch/bin/hatch-chromium-sandbox',chromiumSandbox:true,args:[`--hatch-sandbox-read=/home/hatch/workspace/p-ent-phone`,`--hatch-webgl-allowed-domains-file=${policy}`,`--hatch-webgl-allowed-domains-sha256=${hash}`,'--disable-gpu']});
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errs=[];page.on('pageerror',e=>errs.push(String(e).slice(0,160)));
 await page.addInitScript(()=>{localStorage.setItem('pent_theme','mist');localStorage.setItem('pent_onboarded','1');});
 await page.goto('file:///home/hatch/workspace/p-ent-phone/index.html');await page.waitForTimeout(2600);
 await page.evaluate(()=>{try{plsUnlock()}catch(e){}});
 const out='/home/hatch/workspace/your_files/';
 const themes=['mist','matcha','cherry','moonlight','pixel'];
 for(const t of themes){
   await page.evaluate((t)=>{psetTheme(t);try{pshowDesktop()}catch(e){} try{prenderDT()}catch(e){}},t);
   await page.waitForTimeout(500);
   // open chat then playlist tab
   await page.evaluate(()=>{try{plsUnlock()}catch(e){} try{popenApp('phone')}catch(e){} try{switchPage('playlist')}catch(e){try{PRouter.go('phone:playlist')}catch(e2){}} document.querySelectorAll('.tab-item').forEach(el=>{if(el.textContent.includes('歌单'))el.click()})});
   await page.waitForTimeout(700);
   await page.screenshot({path:out+'p-ent-phone-v4.3.2-'+t+'-歌单空状态实际渲染.png'});
   const m=await page.evaluate(()=>{
     const cs=s=>{const e=document.querySelector(s);return e?getComputedStyle(e).color:null};
     const sup=[...document.querySelectorAll('*')].find(e=>e.children.length===0&&e.textContent.includes('youtube.com/watch'));
     return {status:cs('.status-bar'),empty:cs('.playlist-empty'),support:sup?getComputedStyle(sup).color:null,tab:cs('.tab-item:not(.active)'),inkSoft:getComputedStyle(document.body).getPropertyValue('--ink-soft').trim()};
   });
   console.log(t,JSON.stringify(m));
   await page.evaluate(()=>{try{popenApp('paSettings')}catch(e){}});await page.waitForTimeout(700);
   await page.screenshot({path:out+'p-ent-phone-v4.3.2-'+t+'-设置实际渲染.png'});
   await page.evaluate(()=>{try{pcloseApp()}catch(e){} document.querySelectorAll('.pent-dt').forEach(e=>e.style.display='')});await page.waitForTimeout(300);
 }
 console.log('errors',JSON.stringify(errs));await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
