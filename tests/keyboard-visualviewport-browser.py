from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys,os
r=Path(__file__).resolve().parents[1];HTML=Path(os.environ.get('PENT_HTML',r/'dist/p-ent-phone.html')).resolve();out=Path(os.environ.get('PENT_KEYBOARD_RESULTS',r/'dist/keyboard-results')).resolve();out.mkdir(parents=True,exist_ok=True);res=[]
def ck(ok,s):res.append([bool(ok),s]);print(('PASS ' if ok else 'FAIL ')+s,flush=True)
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 p=b.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True)
 p.route('**/*',lambda s:s.abort() if s.request.url.startswith(('http:','https:')) else s.continue_())
 p.add_init_script("""localStorage.setItem('pent_onboarded','1');localStorage.setItem('pent_theme','matcha');const sim=new EventTarget();sim.height=844;sim.offsetTop=0;Object.defineProperty(window,'visualViewport',{value:sim,configurable:true});window.mockViewport=(h)=>{sim.height=h;sim.dispatchEvent(new Event('resize'))};""")
 p.goto(HTML.as_uri());p.wait_for_timeout(4100);p.evaluate("()=>{plsUnlock();prenderDT();popenApp('phone')}")
 p.locator('#pageChat.active #msgInput').wait_for()
 p.evaluate("""()=>{messages=Array.from({length:160},(_,i)=>({id:'vv'+i,role:i%2?'ai':'user',text:'视觉视口模拟消息 '+i+' 本地测试',time:Date.now()+i}));renderMessages(true,{latest:true})}""");p.wait_for_timeout(350)
 def top():return p.locator('#messages').evaluate('e=>e.scrollTop')
 def gap():return p.locator('#messages').evaluate('e=>e.scrollHeight-e.clientHeight-e.scrollTop')
 def seq(v):
  for h in v:p.evaluate('(h)=>mockViewport(h)',h);p.wait_for_timeout(25)
  p.wait_for_timeout(300)
 for t in ['matcha','moonlight','pixel','mist','cherry']:
  p.evaluate("(t)=>{psetTheme(t);renderMessages(true,{latest:true})}",t);p.wait_for_timeout(350)
  p.locator('#msgInput').focus();seq([810,750,690,610,540,460,410])
  ck(gap()<4,t+' visualViewport shrink tail')
  ck(p.evaluate("()=>document.body.classList.contains('pkb-open')"),t+' keyboard detected')
  seq([460,550,650,750,844]);ck(gap()<4,t+' visualViewport expand tail')
  p.locator('#msgInput').evaluate('e=>e.blur()');p.wait_for_timeout(250)
  p.locator('#messages').evaluate('e=>e.scrollTop=Math.round((e.scrollHeight-e.clientHeight)*.4)');p.wait_for_timeout(170);before=top()
  p.locator('#msgInput').focus();seq([720,590,410]);ck(abs(top()-before)<4,t+' visualViewport history on shrink')
  p.locator('#msgInput').evaluate('e=>e.blur()');seq([520,660,844]);ck(abs(top()-before)<4,t+' visualViewport history blur then close')
 b.close()
(out/'visualviewport-results.json').write_text(json.dumps({'results':res,'fail':[x for x in res if not x[0]]},ensure_ascii=False,indent=2))
print('TOTAL',len(res),'PASS',sum(x[0] for x in res),flush=True)
sys.exit(1 if any(not x[0] for x in res) else 0)
