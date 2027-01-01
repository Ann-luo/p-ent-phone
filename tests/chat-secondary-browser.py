from pathlib import Path
from playwright.sync_api import sync_playwright
import os,sys,json
html=Path(sys.argv[1] if len(sys.argv)>1 else Path(__file__).resolve().parents[1]/'dist/p-ent-phone.html').resolve();res=[]
def ck(ok,n,d=None):
 res.append({'name':n,'passed':bool(ok),'detail':d});print(('PASS ' if ok else 'FAIL ')+n+' '+str(d or ''),flush=True)
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or '/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 p=b.new_page(viewport={'width':390,'height':760},is_mobile=True,has_touch=True,device_scale_factor=1)
 p.route('**/*',lambda s:s.abort() if s.request.url.startswith(('http:','https:')) else s.continue_())
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script("localStorage.setItem('pent_onboarded','1');localStorage.setItem('pent_theme','matcha')")
 p.goto(html.as_uri());p.wait_for_timeout(4100);p.evaluate("()=>{plsUnlock();prenderDT();popenApp('phone')}")
 p.locator('#msgInput').wait_for()
 def pos(sel):return p.locator(sel).evaluate("e=>({top:e.scrollTop,gap:e.scrollHeight-e.scrollTop-e.clientHeight,h:e.clientHeight})")
 def hist(sel):
  p.locator(sel).evaluate("e=>{e.dispatchEvent(new WheelEvent('wheel',{deltaY:-180,bubbles:true}));e.scrollTop=Math.floor((e.scrollHeight-e.clientHeight)*.45)}");p.wait_for_timeout(150)
 def tail(sel):p.locator(sel).evaluate("e=>e.scrollTop=e.scrollHeight");p.wait_for_timeout(150)
 def anchor(sel,row):
  return p.locator(sel).evaluate("""(e,sel)=>{let r=e.getBoundingClientRect();let row=[...e.querySelectorAll(sel)].find(n=>n.getBoundingClientRect().bottom>r.top+2);return row?{id:row.dataset.psmsDel||row.dataset.chatAnchor||row.dataset.mid||row.textContent, y:row.getBoundingClientRect().top-r.top}:null}""",row)
 def preserved(sel,row,before,name):
  a=anchor(sel,row);ck(a and before and a['id']==before['id'] and abs(a['y']-before['y'])<=3,name,[before,a])
 def remember(inp):
  p.locator(inp).fill('正在输入的草稿');p.locator(inp).focus();p.evaluate("(s)=>window.oldInput=document.querySelector(s)",inp)
 def retained(inp,name):
  ck(p.evaluate("(s)=>document.querySelector(s)===window.oldInput&&document.activeElement===window.oldInput&&window.oldInput.value==='正在输入的草稿'",inp),name)
 try:
  p.evaluate("""async()=>{pcloseApp();popenApp('paMessages');await psmsSaveMsgs(activeAgentId,activeRoomId,Array.from({length:60},(_,i)=>({id:'sms'+i,role:i%2?'ai':'user',text:'短信模拟消息 '+i+'。',time:Date.now()+i})));await psmsOpenChat(activeAgentId,activeRoomId);window.callDeepSeekForSMS=(ctx,cb)=>new Promise(r=>window.smsFinish=()=>{cb('本地 AI 短信回复');r()})}""")
  p.locator('#psmsInp').fill('测试发送');p.evaluate("()=>{void psmsSendMsg()}");p.wait_for_function("typeof smsFinish==='function'");p.wait_for_timeout(300)
  remember('#psmsInp');hist('#psmsList');a=anchor('#psmsList','[data-psms-del]');p.evaluate("()=>smsFinish()");p.wait_for_timeout(700)
  retained('#psmsInp','SMS actual AI response keeps focused draft and same field');preserved('#psmsList','[data-psms-del]',a,'SMS actual reply preserves row when 50-row window trims')
  ck(p.locator('#psmsList').inner_text().find('本地 AI 短信回复')>=0,'SMS reply visible in data')
  tail('#psmsList');p.evaluate("""async()=>{await psmsMutateMsgs(activeAgentId,activeRoomId,l=>l.push({id:'newsm',role:'ai',text:'新增短信',time:Date.now()}));await psmsOpenChat(activeAgentId,activeRoomId,true)}""");p.wait_for_timeout(250);ck(pos('#psmsList')['gap']<=3,'SMS latest follows arrival',pos('#psmsList'))
  p.evaluate("""()=>{pcloseApp();PStore.ls.setJSON('pent_groups',[{id:'localgroup',name:'测试群',members:[{key:activeAgentId+'::'+activeRoomId,aid:activeAgentId,rid:activeRoomId,name:'AI测试',roomName:'日常'}],msgs:Array.from({length:120},(_,i)=>({author:'测试',key:'me',mine:i%2===0,text:'群聊模拟消息 '+i,time:Date.now()+i})),rules:{useModel:false},bg:{on:false}}]);pgroupChat('localgroup')}""")
  p.locator('#pgroupInp').wait_for();remember('#pgroupInp');hist('#pgroupChatOvBody');a=anchor('#pgroupChatOvBody','[data-chat-anchor]');p.evaluate("()=>pgroupRoundUI('localgroup')");p.wait_for_timeout(1800)
  retained('#pgroupInp','group incoming keeps same composer');preserved('#pgroupChatOvBody','[data-chat-anchor]',a,'group reply with capped window keeps same history row')
  tail('#pgroupChatOvBody');p.evaluate("()=>pgroupRoundUI('localgroup')");p.wait_for_timeout(1800);ck(pos('#pgroupChatOvBody')['gap']<=3,'group latest follows replies',pos('#pgroupChatOvBody'))
  p.evaluate("()=>document.getElementById('pgroupChatOv').remove()")
  p.evaluate("""()=>{pcallStart('voice');let l=document.getElementById('pcallLog');for(let i=0;i<60;i++){let n=document.createElement('div');n.style.cssText='min-height:38px';n.textContent='通话测试记录 '+i;l.append(n)}l.scrollTop=l.scrollHeight}""");p.wait_for_timeout(1600)
  remember('#pcallInput');hist('#pcallLog');a=anchor('#pcallLog','div');p.evaluate("()=>pcallNextLine()");p.wait_for_timeout(200);preserved('#pcallLog','div',a,'call incoming line keeps row when cap trims');retained('#pcallInput','call input retained')
  tail('#pcallLog');p.evaluate("()=>pcallNextLine()");p.wait_for_timeout(250);ck(pos('#pcallLog')['gap']<=3,'call latest follows',pos('#pcallLog'))
  p.evaluate("()=>{try{pcallHangup()}catch(e){}document.getElementById('pcallOv')?.remove()}")
  p.evaluate("""async()=>{popenApp('paForum');await idbPut('pent_forum_posts',[{id:'post',board:'general',title:'回归测试楼',content:'帖子正文',authorId:'user',authorName:'本地测试',time:Date.now(),replies:Array.from({length:50},(_,i)=>({id:'r'+i,authorId:'user',authorName:'测试',content:'论坛本地回复 '+i,time:Date.now()+i}))}]);pforumOpenPost('post');window.pfCallAI=()=>new Promise(r=>window.forumFinish=()=>r('本地论坛 AI 回帖'))}""")
  p.locator('#pforumReplyInp').wait_for();remember('#pforumReplyInp');hist('#pforumPostBody');a=anchor('#pforumPostBody','.pf-reply')
  p.evaluate("async()=>{let post=(await pforumGetPosts()).find(x=>x.id==='post');pforumAIReply(post)}");p.wait_for_function("typeof forumFinish==='function'");p.wait_for_timeout(250);p.evaluate("()=>forumFinish()");p.wait_for_timeout(800)
  retained('#pforumReplyInp','forum actual AI reply preserves editor identity, draft and focus');preserved('#pforumPostBody','.pf-reply',a,'forum status/AI reply preserves exact history row')
  ck('本地论坛 AI 回帖' in p.locator('#pforumPostBody').inner_text(),'forum actual reply displayed')
  p.evaluate("""()=>{pcloseApp();popenApp('phone');moments=Array.from({length:16},(_,i)=>({id:'mo'+i,authorName:'测试',content:'朋友圈本地消息 '+i,time:Date.now()+i,likes:[],comments:[]}));switchPage('moments');renderMoments();toggleComment('mo7')}""")
  remember('#cit_mo7');p.locator('#cit_mo7').scroll_into_view_if_needed();p.wait_for_timeout(250);a=anchor('#momentsList','.moment-item')
  p.evaluate("""()=>{moments.push({id:'newmo',author:'bres',content:'AI 新动态',time:Date.now(),likes:[],comments:[]});moments.find(x=>x.id==='mo7').comments.push({id:'ai-comment',author:'AI',text:'本地 AI 评论'});renderMoments()}""");p.wait_for_timeout(300)
  retained('#cit_mo7','moments new AI post/comment preserves real focused input');preserved('#momentsList','.moment-item',a,'moments background new content preserves reading row')
  ck('本地 AI 评论' in p.locator('[data-mid="mo7"]').inner_text(),'moments comment updated')
  p.evaluate("()=>{pcloseApp();popenApp('paCottage')}")
  p.locator('#pcotInp').wait_for();p.locator('#pcotInp').fill('本地小屋消息');p.evaluate("()=>pcotSend()");p.wait_for_timeout(100);remember('#pcotInp');p.wait_for_timeout(900);retained('#pcotInp','cottage local response keeps draft and focus')
  ck(not errors,'secondary screens no page errors',errors[:5])
 except Exception as e:ck(False,'exception',str(e)[:500])
 b.close()
if len(sys.argv)>2:Path(sys.argv[2]).write_text(json.dumps(res,ensure_ascii=False,indent=2))
print('TOTAL',sum(x['passed'] for x in res),'/',len(res),flush=True)
sys.exit(1 if any(not x['passed'] for x in res) else 0)
