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
 // 埋点：记录列表节点身份 + host 内 mutation 次数，点开关后应只有陪听条子树变化、列表节点不变
 const probe=async(label)=>{
   const r=await page.evaluate(async()=>{
     const bar=document.getElementById('pmListenBar');
     const item=document.querySelector('#pvueMusicHost .list-item');
     window.__itemNode=item;
     let muts=0, outside=0;
     const host=document.getElementById('pvueMusicHost');
     const ob=new MutationObserver(ms=>{for(const m of ms){muts++;if(!document.getElementById('pmListenBarWrap').contains(m.target)&&m.target!==document.getElementById('pmListenBarWrap'))outside++;}});
     ob.observe(host,{childList:true,subtree:true,attributes:true,characterData:true});
     const h0=bar?bar.getBoundingClientRect().height:0;
     const btn=bar&&bar.querySelector('button'); if(btn)btn.click();
     await new Promise(r=>setTimeout(r,600)); ob.disconnect();
     const bar2=document.getElementById('pmListenBar');
     return {on:plistenCfg().on,btn:bar2&&bar2.querySelector('button')?.textContent,
       hBefore:Math.round(h0),hAfter:Math.round(bar2?bar2.getBoundingClientRect().height:0),
       itemSame:document.querySelector('#pvueMusicHost .list-item')===window.__itemNode,
       mutations:muts,outsideBarMutations:outside};
   });
   console.log(label,JSON.stringify(r)); return r;
 };
 await page.screenshot({path:out+'p-ent-phone-v4.6.2-樱桃-一起听关实际渲染.png'});
 const on=await probe('toggleOn'); await clean();
 await page.screenshot({path:out+'p-ent-phone-v4.6.2-樱桃-一起听开实际渲染.png'});
 const off=await probe('toggleOff'); await clean();
 // 重复刷新内容没变不换 DOM
 console.log('noChangeNoSwap',await page.evaluate(()=>{const n=document.getElementById('pmListenBar');_plistenRefreshBars();_plistenRefreshBars();return document.getElementById('pmListenBar')===n;}));
 console.log('pageErrors',errs);
 await browser.close();
 if(!on.on||off.on||!on.itemSame||!off.itemSame||on.outsideBarMutations||off.outsideBarMutations||on.hBefore!==on.hAfter)process.exit(2);
})().catch(e=>{console.error(e);process.exit(1)});
