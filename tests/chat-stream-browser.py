from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys
html=Path(sys.argv[1] if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'dist/p-ent-phone.html').resolve(); results=[]
def ck(ok, name, detail=None):
 results.append(dict(passed=bool(ok),name=name,detail=detail)); print(('PASS ' if ok else 'FAIL ')+name+' '+str(detail or ''),flush=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM_PATH') or '/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 page=b.new_page(viewport={'width':390,'height':690},device_scale_factor=1,is_mobile=True,has_touch=True)
 page.route('**/*',lambda s:s.abort() if s.request.url.startswith(('http:','https:')) else s.continue_())
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.add_init_script("localStorage.setItem('pent_onboarded','1');localStorage.setItem('pent_theme','pixel')")
 page.goto(html.as_uri());page.wait_for_timeout(4100);page.evaluate("()=>{plsUnlock();prenderDT();popenApp('phone')}")
 page.locator('#pageChat.active #msgInput').wait_for()
 page.evaluate("""()=>{window.maybeExtractMemories=()=>{};window.maybeAISendRedPacket=()=>{};window.maybeWriteDiary=()=>{};window.maybeExtractTopicTags=()=>{};window.callDeepSeek=(s,cb,o)=>new Promise(resolve=>{window.chunk=cb;window.endReply=resolve});window.pmultiCfg=()=>({on:true,max:5,pace:'fast'});moodValue=100}""")
 def pos():
  return page.locator('#messages').evaluate("""e=>({top:e.scrollTop,h:e.clientHeight,total:e.scrollHeight,gap:e.scrollHeight-e.scrollTop-e.clientHeight,labels:e.querySelectorAll('.date-label').length,rows:e.querySelectorAll('.msg-row').length,follow:pmsgWindowState().follow})""")
 def start():
  page.evaluate("""()=>{messages=Array.from({length:160},(_,i)=>({id:'s'+i,role:i%2?'ai':'user',text:'模拟对话第 '+i+' 条。用来测试输出时的滚动位置。',time:Date.now()+i}));renderMessages(true,{latest:true})}""");page.wait_for_timeout(600)
  page.evaluate("()=>sendMsg('这是离线流式测试，请回复。')");page.wait_for_timeout(300)
 def chunk(s):
  page.evaluate("(s)=>window.chunk(s)",s);page.wait_for_timeout(40)
 def end(s):
  page.evaluate("(s)=>window.endReply(s)",s);page.wait_for_timeout(250)
 for theme in ['matcha','moonlight','mist','pixel','cherry']:
  page.evaluate("(t)=>psetTheme(t)",theme)
  start();a=pos()
  chunk('你好'); ck(pos()['gap']<=3,theme+' first token tail',pos())
  ck(pos()['h']==a['h'],theme+' typing transition does not resize message pane',[a,pos()])
  ck(pos()['labels']==1,theme+' one date separator after append',pos())
  # Large SSE packet, not just one token.
  chunk('这是一次长输出。'*200);ck(pos()['gap']<=3,theme+' large chunk follows end',pos())
  # A genuine scroll gesture near bottom must not be overridden by the next chunk.
  page.locator('#messages').evaluate("e=>{e.dispatchEvent(new WheelEvent('wheel',{deltaY:-180,bubbles:true}));e.scrollTop=e.scrollHeight-e.clientHeight-180}");page.wait_for_timeout(180); before=pos()
  chunk('继续输出的文字。'*12);after=pos();ck(abs(after['top']-before['top'])<=2,theme+' reading 180px back stays put',[before,after])
  # Move to older visible rows that will remain after final text shrinks.
  page.locator('#messages').evaluate("e=>{e.dispatchEvent(new WheelEvent('wheel',{deltaY:-1200,bubbles:true}));e.scrollTop=Math.floor(e.scrollHeight*.35)}");page.wait_for_timeout(180);before=pos()
  end('第一条回复。|||第二条回复。|||第三条回复。');page.wait_for_timeout(2600)
  after=pos();ck(abs(after['top']-before['top'])<=2,theme+' split finish preserves history',[before,after])
  ck(after['h']==before['h'],theme+' send/stop switch keeps viewport height',[before,after])
  ck(page.evaluate("()=>messages.slice(-3).map(x=>x.text).join('|')==='第一条回复。|第二条回复。|第三条回复。'"),theme+' split data retained')
  ck(not errors,theme+' no JS errors',errors[:2])
  start()
  chunk('正常输出。');page.locator('#msgInput').focus()
  page.set_viewport_size({'width':390,'height':410});page.wait_for_timeout(100)
  page.evaluate("()=>{for(let i=0;i<80;i++)chunk('短字')}")
  page.wait_for_timeout(120);ck(pos()['gap']<=3,theme+' rapid token burst during keyboard resize follows tail',pos())
  page.set_viewport_size({'width':390,'height':690});page.wait_for_timeout(280)
  end('正常输出。|||连续第二条。|||连续第三条。');page.wait_for_timeout(2000)
  ck(pos()['gap']<=3,theme+' split finish + keyboard close follows tail',pos())
  page.locator('#msgInput').evaluate('e=>e.blur()');page.wait_for_timeout(250)
  page.evaluate("()=>{messages.push({id:'local-card-'+Date.now(),role:'ai',text:'本地新消息',time:Date.now()});renderMessages(false)}");page.wait_for_timeout(180)
  ck(pos()['gap']<=3 and page.locator('#messages .msg-row').last.inner_text().find('本地新消息')>=0,theme+' background full refresh stays latest',pos())
 b.close()
if len(sys.argv)>2:Path(sys.argv[2]).write_text(json.dumps(results,ensure_ascii=False,indent=2))
print('RESULT',sum(x['passed'] for x in results),'/',len(results))
sys.exit(0 if all(x['passed'] for x in results) else 1)
