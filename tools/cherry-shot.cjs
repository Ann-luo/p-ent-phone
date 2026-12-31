const { chromium } = require('/opt/hatch/skills/spaces/ts-runtime/dist/node_modules/playwright-core');
const fs = require('fs'); const crypto = require('crypto'); const path = require('path');
(async()=>{
 const policy='/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
 const hash=crypto.createHash('sha256').update(fs.readFileSync(policy)).digest('hex');
 const browser=await chromium.launch({executablePath:'/opt/hatch/bin/hatch-chromium-sandbox',chromiumSandbox:true,args:[`--hatch-sandbox-read=/home/hatch/workspace/p-ent-phone`,`--hatch-webgl-allowed-domains-file=${policy}`,`--hatch-webgl-allowed-domains-sha256=${hash}`,'--disable-gpu']});
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
 page.on('console',m=>console.log('console',m.type(),m.text().slice(0,200)));
 page.on('pageerror',e=>console.log('pageerror',String(e).slice(0,300)));
 await page.addInitScript(()=>{try{
   localStorage.setItem('pent_theme','cherry');localStorage.setItem('pent_onboarded','1');
   localStorage.setItem('pent_wx_real_enabled','1');localStorage.setItem('pent_wx_city','广州');
   localStorage.setItem('pent_wx_ctx',JSON.stringify({area:'广州',desc:'晴间多云',temp:'24',feels:'25',t:Date.now(),city:'广州'}));
   localStorage.setItem('pent_note','下午去拿快递，记得带伞。');
   localStorage.setItem('pent_alarms',JSON.stringify([{t:'08:30'}]));
   const n=new Date(),k=n.getFullYear()+'-'+(n.getMonth()+1)+'-'+n.getDate();
   localStorage.setItem('pent_cn',JSON.stringify({[k]:'和同桌对一遍计划'}));
   localStorage.setItem('pent_music_meta_cache',JSON.stringify({at:Date.now(),tracks:[
     {id:'demo1',name:'樱桃汽水 Demo.mp3',type:'audio/mpeg',time:Date.now(),size:123456,hasData:true,hasSrc:false},
     {id:'demo2',name:'夏日午后.mp3',type:'audio/mpeg',time:Date.now(),size:123456,hasData:true,hasSrc:false}]}));
 }catch(e){}});
 await page.goto('file:///home/hatch/workspace/p-ent-phone/index.html');
 await page.waitForTimeout(2500);
 await page.evaluate(()=>{try{plsUnlock()}catch(e){}});
 await page.evaluate(()=>{try{
   if(typeof pmemNote==='function'&&!pmemLoad(pmemCurrentConv()).length){
     pmemNote(pmemCurrentConv(),'她喜欢樱桃汽水，也喜欢把桌面排得整整齐齐。',8,{source:'manual',category:'preference'});
     pmemNote(pmemCurrentConv(),'复学后想继续把同桌笔记本做完。',7,{source:'manual',category:'plan'});
   }
   if(typeof addTodo==='function'&&!todos.some(t=>t.text==='给樱桃桌面截图验收')) addTodo('给樱桃桌面截图验收',{source:'user',silent:true});
   prenderDT();
 }catch(e){console.log(e)}});
 await page.waitForTimeout(1800);
 const out=process.argv[2]||'/home/hatch/workspace/your_files/p-ent-phone-cherry-desktop.png';
 await page.screenshot({path:out});
 // chat
 await page.evaluate(()=>{try{popenApp('phone')}catch(e){console.log(e)}});
 await page.waitForTimeout(1800);
 const out2=process.argv[3]||'/home/hatch/workspace/your_files/p-ent-phone-cherry-chat.png';
 await page.screenshot({path:out2});
 console.log(await page.evaluate(()=>({theme:document.body.dataset.ptheme,desktop:document.getElementById('pdt')?.className,chat:document.getElementById('pageChat')?.className,body:document.body.innerText.slice(0,300)})));
 await browser.close(); console.log(out,out2);
})().catch(e=>{console.error(e);process.exit(1)});
