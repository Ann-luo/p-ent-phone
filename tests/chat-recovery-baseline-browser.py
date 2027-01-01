from playwright.sync_api import sync_playwright
from pathlib import Path
import sys,os
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 p=b.new_page(viewport={'width':390,'height':760},is_mobile=True,has_touch=True)
 p.route('**/*',lambda s:s.abort() if s.request.url.startswith(('http:','https:')) else s.continue_())
 p.add_init_script("localStorage.setItem('pent_onboarded','1');localStorage.setItem('pent_theme','matcha')")
 p.goto(Path(sys.argv[1]).resolve().as_uri());p.wait_for_timeout(4100)
 p.evaluate("()=>{plsUnlock();prenderDT();popenApp('phone');messages=Array.from({length:20},(_,i)=>({id:'orig'+i,role:i%2?'ai':'user',text:'测试历史 '+i,time:Date.now()+i}));moodValue=100;renderMessages(true,{latest:true});window.callDeepSeek=(s,cb,o)=>{o.noKey=true;return Promise.resolve(null)}}")
 p.wait_for_timeout(500)
 for i in range(3):
  p.evaluate("(i)=>{sendMsg('错误重现 '+i)}",i);p.wait_for_timeout(420)
  print(p.evaluate("""()=>({data:messages.slice(-3).map(m=>m.text),visible:[...document.querySelectorAll('#messages .msg-row')].slice(-3).map(x=>x.textContent),win:pmsgWindowState()})"""),flush=True)
 b.close()
