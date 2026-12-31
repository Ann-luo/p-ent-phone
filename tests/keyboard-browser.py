from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys,os
r=Path(__file__).resolve().parents[1];HTML=Path(os.environ.get('PENT_HTML',r/'dist/p-ent-phone.html')).resolve();out=Path(os.environ.get('PENT_KEYBOARD_RESULTS',r/'dist/keyboard-results')).resolve();out.mkdir(parents=True,exist_ok=True);out.mkdir(exist_ok=True);res=[]
def ck(ok,s):
 res.append([bool(ok),s]);print(('PASS ' if ok else 'FAIL ')+s,flush=True)
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 p=b.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.route('**/*',lambda s:s.abort() if s.request.url.startswith(('http:','https:')) else s.continue_())
 p.add_init_script("localStorage.setItem('pent_onboarded','1');localStorage.setItem('pent_theme','pixel')")
 p.goto(HTML.as_uri());p.wait_for_timeout(4100);p.evaluate("()=>{plsUnlock();prenderDT();popenApp('phone')}")
 p.locator('#pageChat.active #msgInput').wait_for()
 p.evaluate("""()=>{messages=Array.from({length:160},(_,i)=>({id:'kb'+i,role:i%2?'assistant':'user',text:'键盘回归测试消息 '+i+' 这是一条本地假数据，验证不会跳到历史位置。',time:Date.now()+i}));renderMessages(true,{latest:true})}""")
 p.wait_for_timeout(450)
 def pos(sel):
  return p.locator(sel).evaluate("e=>({top:e.scrollTop,height:e.clientHeight,total:e.scrollHeight,gap:e.scrollHeight-e.scrollTop-e.clientHeight})")
 def resize(h,ms=320):
  p.set_viewport_size({'width':390,'height':h});p.wait_for_timeout(ms)
 def change_seq(heights):
  for h in heights:resize(h,40)
  p.wait_for_timeout(520)
 def bottom(sel):
  p.locator(sel).evaluate("e=>e.scrollTop=e.scrollHeight");p.wait_for_timeout(150)
 def hist(sel):
  p.locator(sel).evaluate("e=>e.scrollTop=Math.max(120,Math.round((e.scrollHeight-e.clientHeight)*.42))");p.wait_for_timeout(200)
 def exercise(name,inputsel,scrollsel,allow_history=True):
  resize(844,260);p.locator(inputsel).wait_for();bottom(scrollsel);p.locator(inputsel).focus();p.wait_for_timeout(200)
  change_seq([810,770,720,650,590,520,460,410])
  a=pos(scrollsel);ck(a['gap']<5,name+' bottom while keyboard opening '+str(a))
  ck(p.locator(inputsel).evaluate('e=>{let r=e.getBoundingClientRect();return r.bottom<=window.innerHeight+2&&r.top>=-1}'),name+' input visible with keyboard')
  p.screenshot(path=str(out/(name+'-open.png')))
  change_seq([450,500,580,660,730,800,844])
  a=pos(scrollsel);ck(a['gap']<5,name+' bottom on close with focus retained '+str(a))
  if allow_history:
   p.locator(inputsel).evaluate('e=>e.blur()');p.wait_for_timeout(300);hist(scrollsel);before=pos(scrollsel);p.locator(inputsel).focus();p.wait_for_timeout(160)
   change_seq([780,710,620,520,410]);after=pos(scrollsel)
   ck(abs(after['top']-before['top'])<8,name+' history anchor while opening '+str([before,after]))
   change_seq([490,580,670,760,844]);aft=pos(scrollsel)
   ck(abs(aft['top']-before['top'])<8,name+' history anchor after close '+str([before,aft]))
  p.locator(inputsel).evaluate('e=>e.blur()');p.wait_for_timeout(250)
 try:
  exercise('main','#msgInput','#messages')
  # When the keyboard is open and user scrolls history, closing must not re-pin.
  bottom('#messages');p.locator('#msgInput').focus();resize(410,400);hist('#messages');manual=pos('#messages')
  resize(844,500);ck(abs(pos('#messages')['top']-manual['top'])<8,'main manual history while keyboard open retained');p.locator('#msgInput').evaluate('e=>e.blur()')
  # genuine earlier window: not real conversation tail; leave keyboard close position alone
  p.evaluate('()=>ploadEarlierMessages(true)');hist('#messages');before=pos('#messages')
  p.locator('#msgInput').focus();resize(410,450);resize(844,450);ck(abs(pos('#messages')['top']-before['top'])<8,'main earlier window stays earlier');p.locator('#msgInput').evaluate('e=>e.blur()')
  p.evaluate("async()=>{pcloseApp();popenApp('paMessages');await psmsSaveMsgs(activeAgentId,activeRoomId,Array.from({length:60},(_,i)=>({id:'sms'+i,role:i%2?'ai':'user',text:'短信本地回归消息 '+i+' 这里不会发 API',time:Date.now()+i})));await psmsOpenChat(activeAgentId,activeRoomId)}")
  p.locator('#psmsList').wait_for();p.wait_for_timeout(250)
  exercise('sms','#psmsInp','#psmsList')
  hist('#psmsList');p.locator('#psmsInp').fill('本地未发送草稿');resize(410,450);a=pos('#psmsList')
  p.evaluate("async()=>await psmsOpenChat(activeAgentId,activeRoomId,true)");p.wait_for_timeout(300)
  ck(p.locator('#psmsInp').input_value()=='本地未发送草稿','SMS refresh keeps draft')
  ck(abs(pos('#psmsList')['top']-a['top'])<10,'SMS refresh retains history anchor')
  ck(p.locator('#psmsInp').evaluate("e=>document.activeElement===e"),'SMS refresh keeps keyboard focus')
  resize(844,450);p.locator('#psmsInp').evaluate('e=>e.blur()')

  p.evaluate("""()=>{pcloseApp();PStore.ls.setJSON('pent_groups',[{id:'testkb',name:'本地测试群',members:[{key:activeAgentId+'::'+activeRoomId,aid:activeAgentId,rid:activeRoomId,name:'AI测试',roomName:'日常'}],msgs:Array.from({length:65},(_,i)=>({author:'测试',key:'me',mine:i%2===0,text:'群聊测试消息 '+i+' 本地假数据',time:Date.now()+i})),rules:{useModel:false},bg:{on:false}}]);pgroupChat('testkb')}""")
  p.locator('#pgroupChatOvBody').wait_for();p.wait_for_timeout(250)
  exercise('group','#pgroupInp','#pgroupChatOvBody');p.evaluate("()=>document.getElementById('pgroupChatOv').remove()")
  # real call screen with local script rows only; no call to model
  p.evaluate("""()=>{pcallStart('voice');let log=document.getElementById('pcallLog');for(let i=0;i<40;i++){let n=document.createElement('div');n.style.cssText='min-height:38px';n.textContent='通话本地测试记录 '+i;log.append(n)}log.scrollTop=log.scrollHeight}""");p.wait_for_timeout(250)
  exercise('call','#pcallInput','#pcallLog')
  p.evaluate("()=>{try{pcallHangup()}catch(e){}document.getElementById('pcallOv')?.remove()}")
  p.evaluate("""async()=>{popenApp('paForum');await idbPut('pent_forum_posts',[{id:'kbpost',board:'general',title:'回归测试楼',content:'帖子正文',authorId:'user',authorName:'本地测试',time:Date.now(),replies:Array.from({length:50},(_,i)=>({id:'r'+i,authorId:'user',authorName:'测试',content:'论坛本地回复 '+i,time:Date.now()+i}))}]);pforumOpenPost('kbpost')}""")
  p.locator('#pforumPostBody').wait_for();p.wait_for_timeout(180)
  exercise('forum','#pforumReplyInp','#pforumPostBody')
  # cottage and moments are embedded inputs in content feeds. Test reveal and
  # preserve reading position; they are not bottom-follow message streams.
  p.evaluate("()=>{pcloseApp();popenApp('paCottage')}")
  p.locator('#pcotInp').wait_for();p.wait_for_timeout(150);p.locator('#pcotInp').scroll_into_view_if_needed();p.locator('#pcotInp').focus();resize(410,500)
  ck(p.locator('#pcotInp').evaluate('e=>{let r=e.getBoundingClientRect();return r.bottom<=innerHeight+2&&r.top>=-1}'),'cottage input shown above keyboard');resize(844,450)
  ck(p.locator('#pcotInp').is_visible(),'cottage input stays mounted');p.locator('#pcotInp').evaluate('e=>e.blur()')
  p.evaluate("()=>{pcloseApp();popenApp('phone');moments=Array.from({length:12},(_,i)=>({id:'kbmo'+i,authorName:'本地测试',content:'本地朋友圈 '+i+' · 输入和滚动测试',time:Date.now()+i,likes:[],comments:[]}));switchPage('moments');renderMoments();toggleComment('kbmo6')}")
  p.locator('#cit_kbmo6').wait_for();p.locator('#cit_kbmo6').fill('本地评论草稿');resize(410,500)
  ck(p.locator('#cit_kbmo6').evaluate('e=>{let r=e.getBoundingClientRect();return r.bottom<=innerHeight+2&&r.top>=-1}'),'moments comment input above keyboard');resize(844,450)
  ck(p.locator('#cit_kbmo6').input_value()=='本地评论草稿','moments comment draft retained after close')
  ck(not errors,'no page JS errors '+str(errors[:4]))
 except Exception as e:ck(False,'exception '+str(e)[:400])
 b.close()
(out/'results.json').write_text(json.dumps({'results':res,'fail':[x for x in res if not x[0]]},ensure_ascii=False,indent=2))
print('TOTAL',len(res),'PASS',sum(x[0] for x in res),flush=True)
sys.exit(1 if any(not x[0] for x in res) else 0)
