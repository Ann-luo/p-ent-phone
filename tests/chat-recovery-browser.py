from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys,os
html=Path(sys.argv[1] if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'dist/p-ent-phone.html').resolve();results=[]
def ck(ok,name,detail=None):
 results.append({'passed':bool(ok),'name':name,'detail':detail});print(('PASS ' if ok else 'FAIL ')+name+' '+str(detail or ''),flush=True)
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or '/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 p=b.new_page(viewport={'width':390,'height':760},is_mobile=True,has_touch=True)
 p.route('**/*',lambda s:s.abort() if s.request.url.startswith(('http:','https:')) else s.continue_())
 mock={'status':200,'body':'','ct':'text/event-stream','calls':0}
 def route(r):
  mock['calls']+=1
  r.fulfill(status=mock['status'],content_type=mock['ct'],body=mock['body'],headers={'Access-Control-Allow-Origin':'*'})
 p.route('https://offline-model.invalid/**',route)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script("localStorage.setItem('pent_onboarded','1');localStorage.setItem('pent_theme','matcha')")
 p.goto(html.as_uri());p.wait_for_timeout(4200)
 p.evaluate("""()=>{plsUnlock();prenderDT();popenApp('phone');messages=Array.from({length:20},(_,i)=>({id:'orig'+i,role:i%2?'ai':'user',text:'测试历史 '+i,time:Date.now()+i}));moodValue=100;renderMessages(true,{latest:true});window.maybeExtractMemories=()=>{};window.maybeAISendRedPacket=()=>{};window.maybeWriteDiary=()=>{};window.maybeExtractTopicTags=()=>{};window.pmemVecWarm=()=>Promise.resolve(false);window.pcontextReady=()=>Promise.resolve();window.originalChat=callDeepSeek;window.originalCompletion=pchatCompletion;window.originalPutMany=PStore.idb.putMany;window.pmultiCfg=()=>({on:true,max:5,pace:'fast'})}""")
 p.wait_for_timeout(500)
 def done():p.wait_for_function("!isSending&&!document.getElementById('sendBtn').disabled");p.wait_for_timeout(170)
 def send(text):
  p.locator('#msgInput').fill(text);p.evaluate("()=>sendMsg()");done()
 def lastuser():
  return p.evaluate("""()=>{let u=messages.filter(x=>x.role==='user').at(-1);let r=document.querySelector('[data-msg-id="'+u.id+'"]');return {id:u.id,text:u.text,state:u._replyState||'',error:u._replyError||'',visible:!!r,status:r?.querySelector('.pchat-reply-status')?.innerText||'',window:pmsgWindowState(),count:messages.filter(x=>x.id===u.id).length}}""")
 def saved(uid):
  return p.evaluate("""async id=>{let d=await idbGet(roomKey());return !!d&&d.messages.some(x=>x.id===id&&x.role==='user')}""",uid)
 def healthy(n):
  v=lastuser();ck(v['visible'] and v['window']['end']<=v['window']['total'] and v['count']==1,n+' visible and window aligned',v)
  ck(saved(v['id']),n+' original message durable')
  ck(p.evaluate("()=>!messages.some(x=>x._pending)&&!document.getElementById('typing').classList.contains('show')"),n+' no blank pending bubble or stuck sending')
 def setkey(on=True):
  p.evaluate("""on=>{let c=pgetActive();Object.assign(c,{apiKey:on?'offline-fake-key':'',baseUrl:'https://offline-model.invalid/v1',model:'offline-mock',format:'openai'});psyncGlobals();moodValue=100;window.callDeepSeek=originalChat;window.pchatCompletion=originalCompletion}""",on)
 try:
  setkey(False)
  for i in range(4):
   send('连续无Key '+str(i));healthy('no key '+str(i));ck(lastuser()['error']=='noKey' and '重试回复' in lastuser()['status'],'no-key explicit retry')
  ck(p.evaluate("()=>messages.filter(x=>x.text.startsWith('连续无Key')).length") == 4,'all four messages retained')
  # Verify API starts only after IDB transaction. Keep draft intact while storage is blocked.
  p.evaluate("""()=>{window.requestCount=0;PStore.idb.putMany=function(entries){return new Promise((res,rej)=>window.releaseCommit=()=>originalPutMany(entries).then(res,rej))};window.callDeepSeek=async(s,cb,o)=>{requestCount++;let d=await idbGet(roomKey());window.wasStored=!!d.messages.find(x=>x.text===s);cb('本地正常回复');return '本地正常回复'}}""")
  p.locator('#msgInput').fill('先写盘后调用');p.evaluate("()=>sendMsg()");p.wait_for_function("typeof releaseCommit==='function'")
  ck(p.evaluate("()=>requestCount===0&&document.getElementById('msgInput').value==='先写盘后调用'"),'commit gate blocks request, preserves original draft')
  p.evaluate("()=>{PStore.idb.putMany=originalPutMany;releaseCommit()}");done()
  ck(p.evaluate("()=>requestCount===1&&wasStored"),'request observes committed original message');healthy('commit success')
  # save failure must not call API, lose draft or generate duplicate on retry
  p.evaluate("()=>{PStore.idb.putMany=()=>Promise.reject(new Error('simulated storage failure'));requestCount=0}")
  send('保存失败时保留');v=lastuser();ck(v['error']=='save' and v['visible'] and p.locator('#msgInput').input_value()=='保存失败时保留' and p.evaluate('()=>requestCount')==0,'storage failure leaves visible message and draft; zero model calls',v)
  uid=v['id'];p.evaluate("()=>{PStore.idb.putMany=originalPutMany}")
  p.locator('[data-retry-id="'+uid+'"]').click();done();v=lastuser();ck(v['id']==uid and v['state']=='' and v['count']==1 and p.evaluate('()=>requestCount')==1,'manual retry uses same user message ID',v);healthy('retry')
  # Real production provider + fake HTTP responses. No external network.
  setkey(True)
  for status,code in [(401,'key'),(403,'key'),(429,'busy'),(500,'server')]:
   mock.update(status=status,ct='application/json',body=json.dumps({'error':{'message':'mock failure'}}))
   send('模拟 HTTP '+str(status));v=lastuser();ck(v['error']==code,'HTTP '+str(status)+' classified',v);healthy('HTTP '+str(status))
  mock.update(status=200,ct='text/event-stream',body='data: {"error":{"code":429,"message":"busy"}}\n\n')
  send('SSE 错误');ck(lastuser()['error']=='busy','SSE in-band error classified',lastuser());healthy('SSE error')
  mock.update(status=200,ct='text/event-stream',body='data: {"choices":[{"delta":{"content":"已收到一小段"}}]}\n\ndata: {"error":{"code":500,"message":"network"}}\n\n')
  send('部分回复');v=lastuser();ck(v['error']=='server' and p.evaluate("()=>messages.some(x=>x.text==='已收到一小段'&&x.offline&&x.excludeFromContext&&!x._pending)"),'partial output preserved and excluded from context',v);healthy('partial output')
  mock.update(status=200,ct='text/event-stream',body='data: [DONE]\n\n')
  send('空输出');ck(lastuser()['error']=='empty','empty response is explicitly retryable',lastuser());healthy('empty')
  uid=lastuser()['id'];mock.update(status=200,ct='application/json',body=json.dumps({'choices':[{'message':{'content':'正常JSON回复'}}]},ensure_ascii=False))
  p.locator('[data-retry-id="'+uid+'"]').click();done();ck(lastuser()['id']==uid and lastuser()['state']=='' and p.evaluate("()=>messages.some(x=>x.text==='正常JSON回复')"),'200 JSON response works on same retry',lastuser());healthy('JSON recovery')
  p.evaluate("()=>{window.pchatCompletion=()=>Promise.reject(Object.assign(new Error('timeout'),{name:'TimeoutError'}))}")
  send('超时测试');ck(lastuser()['error']=='timeout','timeout classified',lastuser());healthy('timeout')
  # Cancel while streaming, late success cannot overwrite newest retry.
  p.evaluate("""()=>{window.callDeepSeek=(s,cb,o)=>new Promise(r=>{window.finishOld=r;cb('部分回复')})}""")
  p.locator('#msgInput').fill('取消发送');p.evaluate('()=>sendMsg()');p.wait_for_function("typeof finishOld==='function'");p.evaluate("()=>cancelSend()");done()
  ck(lastuser()['error']=='cancelled','cancel immediately restores UI and keeps user')
  uid=lastuser()['id'];p.evaluate("()=>{window.callDeepSeek=(s,cb,o)=>{cb('新回复');return Promise.resolve('新回复')}}")
  p.locator('[data-retry-id="'+uid+'"]').click();done();p.evaluate("()=>finishOld('迟到旧回复')");p.wait_for_timeout(250)
  ck(lastuser()['state']=='' and p.evaluate("()=>!messages.some(x=>x.text==='迟到旧回复')&&messages.some(x=>x.text==='新回复')"),'late cancelled reply cannot overwrite explicit retry')
  # Simulated intentional silence also removes placeholder and reconciles window.
  p.evaluate("()=>{window.callDeepSeek=()=>Promise.resolve('[SILENT]')}")
  send('模拟已读不回');healthy('intentional silent')
  # Stickers use the same durable path and error state.
  p.evaluate("()=>{window.callDeepSeek=(s,cb,o)=>{o.noKey=true;return Promise.resolve(null)};sendSticker('🌸','花')}")
  done();ck(lastuser()['error']=='noKey' and p.evaluate("()=>messages.filter(x=>x.role==='user').at(-1).isSticker"),'sticker uses same no-loss path')
  # Simulate process death between user commit and model completion.
  p.evaluate("""async()=>{messages.push({id:'restart-user',role:'user',text:'重启前已保存',time:Date.now(),_replyState:'pending'});messages.push({id:'restart-ai',role:'ai',text:'',time:Date.now(),_pending:true,replyToUserId:'restart-user'});await pchatPersistNow()}""")
  p.reload();p.wait_for_timeout(4300);p.evaluate("()=>{plsUnlock();prenderDT();popenApp('phone')}");p.wait_for_timeout(650)
  ck(p.evaluate("()=>messages.some(x=>x.id==='restart-user'&&x._replyError==='interrupted')&&!messages.some(x=>x.id==='restart-ai')&&!!document.querySelector('[data-retry-id=\"restart-user\"]')"),'restart recovers committed message with retry, no empty placeholder')
  ck(not errors,'no JS errors',errors[:5])
 except Exception as e:ck(False,'exception',str(e)[:700])
 b.close()
if len(sys.argv)>2:Path(sys.argv[2]).write_text(json.dumps(results,ensure_ascii=False,indent=2))
print('TOTAL',sum(x['passed'] for x in results),'/',len(results),flush=True)
sys.exit(1 if any(not x['passed'] for x in results) else 0)
