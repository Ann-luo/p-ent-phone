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
 // 帮助：记忆新功能段
 await page.evaluate(()=>{popenApp('paSettings');});await page.waitForTimeout(800);
 await page.evaluate(()=>{prHelp();});await page.waitForTimeout(600);
 console.log('helpHas',await page.evaluate(()=>{const t=document.getElementById('paSettingsB').innerText;return ['记忆宫殿新功能怎么用','借鉴来源与协议','PolyForm','酷狗'].map(x=>[x,t.includes(x)])}));
 await page.evaluate(()=>{const el=document.getElementById('paSettingsB');const i=el.innerText.indexOf('记忆宫殿新功能');el.scrollTop=el.scrollHeight*0.18;});await page.waitForTimeout(300);await clean();
 await page.screenshot({path:out+'p-ent-phone-v4.6.1-樱桃-帮助记忆新功能实际渲染.png'});
 // 音乐：种子酷狗+汽水+MP4直链（假数据，不联网播）
 console.log('seedMusic',await page.evaluate(async()=>{
   await idbPut('pent_music',[
     {id:'mu_kg',name:'🎤 酷狗 测试歌',size:0,data:'',src:'https://www.kugou.com/song/#hash=ABCDEF0123456789ABCDEF0123456789',type:'kugou',time:Date.now()},
     {id:'mu_qs',name:'🥤 汽水音乐链接',size:0,data:'',src:'https://qishui.douyin.com/share/song/123',type:'qishui',time:Date.now()-1},
     {id:'mu_mp4',name:'测试视频.mp4',size:0,data:'',src:'https://example.com/test.mp4',type:'direct',time:Date.now()-2}]);
   return (await _pmList()).length;
 }));
 await page.evaluate(()=>{try{pcloseApp()}catch(e){} popenApp('paMusic');});await page.waitForTimeout(1000);await clean();
 await page.screenshot({path:out+'p-ent-phone-v4.6.1-樱桃-音乐跳转标注实际渲染.png'});
 await page.evaluate(()=>pplayTrack('id:mu_kg'));await page.waitForTimeout(700);await clean();
 console.log('kugouPanel',await page.evaluate(()=>document.getElementById('pmVid')?.innerText.slice(0,300)));
 await page.screenshot({path:out+'p-ent-phone-v4.6.1-樱桃-酷狗跳转提示实际渲染.png'});
 console.log('pageErrors',errs);
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
