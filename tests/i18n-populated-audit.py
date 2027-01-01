"""Populated UI audit. All HTTP is blocked except a declared mock weather response."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json,re
ROOT=Path(__file__).resolve().parent.parent
OUT=ROOT/'docs/i18n/populated-audit';OUT.mkdir(exist_ok=True)
cases=[];errors=[];network=[]
audit=r'''root=>{const out=[],seen=new Set(),han=/[\u3400-\u9fff]/;let add=(s,e,k)=>{s=(s||'').trim();if(!s||!han.test(s)||seen.has(k+'|'+s))return;seen.add(k+'|'+s);out.push({text:s.slice(0,250),kind:k,tag:e.tagName,id:e.id||''})};let w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),n;while(n=w.nextNode()){let e=n.parentElement;if(e&&e.getClientRects().length&&!e.closest('script,style')&&getComputedStyle(e).visibility!=='hidden')add(n.textContent,e,'text')}for(let e of root.querySelectorAll('input,select,textarea,option,[aria-label],[title]')){if(e.tagName==='OPTION'){if(e.parentElement?.getClientRects().length)add(e.textContent,e,'option')}else if(e.getClientRects().length){for(let k of ['title','placeholder','aria-label'])if(e.hasAttribute(k))add(e.getAttribute(k),e,k)}}return out}'''
mock={'current_condition':[{'lang_zh':[{'value':'烟霾'}],'weatherDesc':[{'value':'Smoky haze'}],'weatherCode':'116','temp_C':'21','FeelsLikeC':'23'}],'nearest_area':[{'areaName':[{'value':'Synthetic City'}]}],'weather':[{'mintempC':'18','maxtempC':'23','hourly':[{'weatherCode':'176'}]},{'mintempC':'14','maxtempC':'17','hourly':[{'weatherCode':'116'}]},{'mintempC':'12','maxtempC':'14','hourly':[{'weatherCode':'116'}]}]}
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 for lang in ['en','zh-CN']:
  ctx=b.new_context(locale='en-US',viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True)
  p=ctx.new_page()
  def route(r):
   url=r.request.url
   if url.startswith('https://wttr.in/'):network.append('mock-weather');r.fulfill(status=200,content_type='application/json',body=json.dumps(mock))
   elif url.startswith(('http:','https:')):network.append('blocked');r.abort()
   else:r.continue_()
  p.route('**/*',route);p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:d.dismiss())
  p.add_init_script("localStorage.setItem('pent_ui_language_v1','"+lang+"');localStorage.setItem('pent_onboarded','1')")
  p.goto((ROOT/'dist/p-ent-phone.html').as_uri());p.wait_for_timeout(4000)
  p.evaluate("()=>{plsUnlock();psetTheme('pixel');prenderDT()}");p.wait_for_timeout(3300)
  def shot(name,root,expected=None):
   p.wait_for_timeout(300)
   e=p.locator(root).last;e.wait_for(state='visible',timeout=5000)
   tx=e.inner_text();rr=e.evaluate(audit) if lang=='en' else []
   cases.append({'lang':lang,'page':name,'residual':rr,'expected':expected or [],'verified':all(x in tx for x in (expected or []))})
   p.screenshot(path=str(OUT/f'{lang}-{name}.jpg'),type='jpeg',quality=72)
   print(lang,name,'residual',[(r['kind'],r['text']) for r in rr][:14],flush=True)
  def action(name,fn):
   try:fn()
   except Exception as ex:errors.append(name+': '+str(ex)[:300]);print('ERROR',lang,name,str(ex)[:180],flush=True)
  def openapp(id):
   p.evaluate("(id)=>{pcloseApp();popenApp(id)}",id);p.locator('#'+id+'.show').wait_for(timeout=10000);p.wait_for_timeout(400)
  def mcp():
   openapp('paMcp')
   p.evaluate("()=>pmcpAddServer()");p.wait_for_timeout(250)
   p.locator('#pmcpName').scroll_into_view_if_needed();shot('mcp-edit','#paMcp',['New server','Server URL'] if lang=='en' else ['新服务器','服务器地址'])
   p.evaluate("()=>{prMcpManager(null);document.querySelector('#paMcpB').scrollTop=0}");shot('mcp-card','#paMcp',['Fetch tools','Manage'][:1] if lang=='en' else ['拉取工具'])
  action('mcp',mcp)
  def groups():
   openapp('paGroup')
   p.evaluate("""()=>{const g={id:'qa_group',name:'Demo group',owner:'me',members:[{key:'bres::default',aid:'bres',rid:'default',name:'Demo AI',roomName:'Demo topic'}],rules:{mode:'all',perRound:4,order:'seq',useModel:false},bg:{on:false,intervalMin:60},msgs:[{author:'System',key:'',text:'Demo User 创建了群聊，Demo AI 加入了群聊',sys:true,time:Date.now()},{author:'Demo AI',key:'bres::default',text:'Hello, synthetic data!',time:Date.now()}]};PStore.ls.setJSON('pent_groups',[g]);pgroupChat(g.id)}""")
   shot('group-chat','#pgroupChatOv',['Send','Manage group'] if lang=='en' else ['发送','群管理'])
   p.evaluate("()=>pgroupManage('qa_group')");shot('group-management','#pgroupManageOv',['Save rules','Mute','Remove'] if lang=='en' else ['保存规则','禁言','踢出'])
   p.locator('#pgroupManageOv button').last.scroll_into_view_if_needed();shot('group-member-actions','#pgroupManageOv');p.locator('#pgRuleMode').select_option('random');p.locator('#pgRuleOrder').select_option('random');p.evaluate("()=>pgroupSaveRules('qa_group')");shot('group-save','#pgroupManageOv')
   p.evaluate("()=>{document.getElementById('pgroupManageOv')?.remove();document.getElementById('pgroupChatOv')?.remove()}")
  action('groups',groups)
  def forum():
   openapp('paForum');p.evaluate("()=>pforumOpenBoard('chat')");p.wait_for_timeout(350);shot('forum-board','#paForum',['Popular','Recent activity'] if lang=='en' else ['热度','最新活跃'])
   p.evaluate("()=>pforumNewPost()");p.wait_for_timeout(300);shot('forum-compose','body')
   p.evaluate("""()=>{document.querySelectorAll('[id*="pf"],[id*="forum"]').forEach(e=>{if(e.style.position==='fixed')e.remove()})}""")
  action('forum',forum)
  def weather():
   html='<div style="text-align:center;padding:20px"><div>Synthetic City · 实时天气</div><div>⛅</div><div>21°</div><div>烟霾 · 体感 23°</div></div><div><div>今天<br>🌧️<br>18°/23°</div><div>明天<br>⛅<br>14°/17°</div><div>后天<br>⛅<br>12°/14°</div></div><button>返回随机天气</button>'
   p.evaluate("""h=>{PStore.ls.setRaw('pent_wx_city','Synthetic City');PStore.ls.setJSON('pent_wx_cache',{v:2,html:h,t:Date.now(),city:'Synthetic City'});PStore.ls.setJSON('pent_wx_ctx',{area:'Synthetic City',city:'Synthetic City',desc:'烟霾',temp:21,feels:23,t:Date.now()})}""",html)
   openapp('paWeather');shot('weather-legacy-cache','#paWeather',['Feels like','Today','Back to simulated weather'] if lang=='en' else ['体感','今天','返回随机天气'])
   p.evaluate("()=>pwxReal()");p.wait_for_timeout(350);shot('weather-live-mock','#paWeather',['Smoky haze','Feels like'] if lang=='en' else ['烟霾','体感'])
  action('weather',weather)
  def cottage():
   openapp('paCottage')
   shot('cottage','#paCottage',['Living room','Actions'] if lang=='en' else ['客厅','动作'])
   p.evaluate("()=>pcotRoom('garden')");shot('cottage-garden','#paCottage')
   p.evaluate("()=>pcotPanel('dress')");shot('cottage-dress','#paCottage')
   p.locator('#pcotPanel select').first.scroll_into_view_if_needed();shot('cottage-dress-options','#paCottage');p.evaluate("()=>pcotPanel('set')");p.locator('#pcotPanel').scroll_into_view_if_needed();shot('cottage-settings','#paCottage')
  action('cottage',cottage)
  def profile():
   p.evaluate("()=>{pcloseApp();popenApp('phone');switchPage('profile');topicTags=[{tag:'玩耍',count:2},{tag:'天气',count:4},{tag:'时间',count:5}];renderProfilePage()}")
   p.wait_for_timeout(300);p.locator('#topicTagsCloud').scroll_into_view_if_needed();shot('profile','#pageProfile',['Play','Weather','Time'] if lang=='en' else ['玩耍','天气','时间'])
  action('profile',profile)
  for game in ['2048','gomoku','guess','rps','bj','snake','minesweeper','drawguess','flight']:
   def gamefn(g=game):
    p.evaluate("()=>{pcloseApp();window._auditBefore=new Set([...document.body.children])}")
    p.evaluate("g=>popenApp('pgame_'+g)",g);p.wait_for_timeout(300)
    root=p.evaluate("""()=>{let e=[...document.body.children].filter(x=>!_auditBefore.has(x)&&x.getClientRects().length).at(-1);if(!e)return null;e.id=e.id||'qaGameOverlay';return '#'+e.id}""")
    if not root:raise Exception('game overlay not found')
    shot('game-'+g,root)
    if g=='drawguess':
     p.locator('#dgModeA').click();shot('drawguess-ai-draw',root);p.locator('.dg-opt').first.click();shot('drawguess-answer',root);p.locator('#dgMenu').click();p.locator('#dgModeB').click();p.locator('#dgPick0').click();shot('drawguess-user-draw',root);p.locator('#dgGuess').click();shot('drawguess-blank',root);p.locator('#dgClose').click()
    elif g=='minesweeper':
     p.locator('#msMode').click();shot('minesweeper-flag',root);p.locator('[data-idx="0"]').click();p.locator('#msMode').click();p.locator('[data-idx="40"]').click();shot('minesweeper-play',root)
    elif g=='guess':
     num=p.locator(root+' input').first;num.fill('50');p.locator(root+' button').first.click();shot('guess-play',root)
    elif g=='flight':
     p.locator('#flRoll').click();shot('flight-play',root)
    if p.locator(root).count():p.evaluate("r=>{let e=document.querySelector(r);let btn=[...e.querySelectorAll('button')].find(b=>/^(Close|关闭)$/.test(b.innerText.trim()));if(btn)btn.click();else e.remove()}",root)
   action('game-'+game,gamefn)
  ctx.close()
 b.close()
(OUT/'results.json').write_text(json.dumps({'cases':cases,'errors':errors,'network':network},ensure_ascii=False,indent=2))
print('TOTAL',len(cases),'verified',sum(c['verified'] for c in cases),'errors',errors,flush=True)
