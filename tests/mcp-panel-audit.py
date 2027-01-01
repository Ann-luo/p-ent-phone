from pathlib import Path
from playwright.sync_api import sync_playwright
import json
ROOT=Path(__file__).resolve().parent.parent;OUT=ROOT/'docs/i18n/mcp-panel-audit';OUT.mkdir(exist_ok=True)
cases=[];errors=[]
def check(n,v):
 cases.append({'case':n,'ok':bool(v)});print(n,bool(v),flush=True)
def seed(n=3):
 return {'showCalls':True,'servers':[{'id':'qa','name':'Microsoft QA','url':'https://example.invalid/mcp','apiKey':'','headers':'','enabled':True,'scope':{'agents':{},'topics':{}},'tools':[{'name':f'microsoft_docs_search_{i}','description':'Synthetic tool description '*40,'inputSchema':{'type':'object'},'enabled':i<2,'permission':'readonly'} for i in range(n)]},{'id':'other','name':'Other server','url':'https://example.invalid/other','enabled':True,'scope':{'agents':{},'topics':{}},'tools':[]}]}
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 c=b.new_context(viewport={'width':360,'height':780},is_mobile=True,has_touch=True)
 p=c.new_page();p.route('**/*',lambda r:r.abort() if r.request.url.startswith(('http:','https:')) else r.continue_());p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script("localStorage.setItem('pent_onboarded','1')")
 p.goto((ROOT/'dist/p-ent-phone.html').as_uri());p.wait_for_timeout(4200);p.evaluate('()=>plsUnlock()')
 p.evaluate('(s)=>{PStore.ls.setJSON("pent_mcp_v1",s);pmcpLoad();popenApp("paMcp")}',seed())
 p.locator('#paMcp.show').wait_for(timeout=8000)
 card=p.locator('[data-pmcp-server="qa"]');other=p.locator('[data-pmcp-server="other"]')
 def panel(name):return card.locator(f'[data-pmcp-panel="{name}"]')
 for theme in ['pixel','moonlight','matcha','mist','cherry']:
  for lang in ['zh-CN','en']:
   p.evaluate('([t,l,s])=>{psetTheme(t);PI18n.setLanguage(l);PStore.ls.setJSON("pent_mcp_v1",s);pmcpOpenManager()}',[theme,lang,seed()]);p.wait_for_timeout(140)
   check(theme+' '+lang+' default compact',card.locator('.pmcp-tool-card').count()==0 and card.locator('#pmcpCredentialForm').count()==0 and panel('scope').get_attribute('aria-expanded')=='false')
   panel('edit').click();check(theme+' '+lang+' edit independent',card.locator('#pmcpCredentialForm').count()==1 and card.locator('.pmcp-tool-card').count()==0)
   # bottom close must really remove editor and restore collapsed button.
   card.locator('#pmcpCredentialForm .pmcp-bottom-close').click();check(theme+' '+lang+' close editor from bottom',card.locator('#pmcpCredentialForm').count()==0 and panel('edit').get_attribute('aria-expanded')=='false')
   panel('tools').click();check(theme+' '+lang+' tools independent',card.locator('.pmcp-tool-card').count()==3 and card.locator('#pmcpCredentialForm').count()==0 and other.locator('.pmcp-tool-card').count()==0)
   d=card.locator('.pmcp-tool-description').first;d.locator('summary').click();check(theme+' '+lang+' description still folds',d.evaluate('e=>e.open'));d.locator('summary').click()
   card.locator('.pmcp-tool-card').nth(2).locator('.pmcp-switch-pill').click();check(theme+' '+lang+' toggle still persisted',p.evaluate('()=>PStore.ls.getJSON("pent_mcp_v1",{}).servers[0].tools[2].enabled===true'))
   card.locator('.pmcp-group-tools .pmcp-bottom-close').click();check(theme+' '+lang+' entire tool list closed',card.locator('.pmcp-tool-card').count()==0 and panel('tools').get_attribute('aria-expanded')=='false')
   panel('scope').click();check(theme+' '+lang+' scope independent',panel('scope').get_attribute('aria-expanded')=='true' and card.locator('select.pent-inp').count()==2 and card.locator('.pmcp-tool-card').count()==0)
   panel('scope').click()
   card.scroll_into_view_if_needed();p.screenshot(path=str(OUT/f'{theme}-{lang}-compact.jpg'),quality=75,type='jpeg')
 # 60 tools, bounded scroll and visible close button.
 p.evaluate('(s)=>{PStore.ls.setJSON("pent_mcp_v1",s);pmcpOpenManager()}',seed(60));panel('tools').click()
 sc=card.locator('.pmcp-tools-scroll')
 check('60 tool list scroll bounded',sc.evaluate('e=>e.scrollHeight>e.clientHeight&&e.clientHeight<=window.innerHeight*.49'))
 footer=card.locator('.pmcp-group-tools .pmcp-bottom-close');footer.scroll_into_view_if_needed()
 p.screenshot(path=str(OUT/'long-list.jpg'),type='jpeg',quality=75);footer.click()
 check('60 tool group closes with one tap',card.locator('.pmcp-tool-card').count()==0)
 # Dirty input survives opening/closing tools, cancel close also keeps draft.
 panel('edit').click();card.locator('#pmcpName').fill('Unsaved test')
 panel('tools').click();check('unsaved editor survives opening separate tools',card.locator('#pmcpName').input_value()=='Unsaved test')
 p.once('dialog',lambda d:d.dismiss());panel('edit').click();check('cancel discard retains draft',card.locator('#pmcpName').input_value()=='Unsaved test')
 p.once('dialog',lambda d:d.accept());panel('edit').click();check('confirm discard closes only editor',card.locator('#pmcpCredentialForm').count()==0 and card.locator('.pmcp-tool-card').count()==60)
 panel('tools').click();p.evaluate('()=>{pcloseApp();popenApp("paMcp")}')
 check('reopen defaults compact and preserved tool state',card.locator('.pmcp-tool-card').count()==0 and card.locator('#pmcpCredentialForm').count()==0)
 # System event centered within actual chat area, user message right; both language and 5 themes.
 p.evaluate('()=>{pcloseApp();popenApp("phone");switchPage("chat");messages=[{id:"qa_center",role:"user",text:"User message",time:Date.now()},{id:"qa_ai",role:"ai",text:"AI response",time:Date.now()}];renderMessages(true,{latest:true});let id=pmcpStartHistory("docs",currentTopic(),"qa_center");pmcpFinishHistory(id,"Microsoft · docs","result "+ "x".repeat(9000),"done",true)}')
 for width in [320,430]:
  p.set_viewport_size({'width':width,'height':780})
  for theme in ['pixel','moonlight','matcha','mist','cherry']:
   for lang in ['zh-CN','en']:
    p.evaluate('([t,l])=>{psetTheme(t);PI18n.setLanguage(l);renderMessages(true,{latest:true})}',[theme,lang]);p.wait_for_timeout(80)
    rect=p.evaluate('()=>{let b=document.getElementById("messages").getBoundingClientRect(),h=document.querySelector(".pmcp-history").getBoundingClientRect(),u=document.querySelector("[data-msg-id=qa_center] .bubble").getBoundingClientRect(),a=document.querySelector("[data-msg-id=qa_ai] .bubble").getBoundingClientRect();return {delta:Math.abs((h.left+h.right-b.left-b.right)/2),userRight:b.right-u.right,aiLeft:a.left-b.left,mid:(b.left+b.right)/2,userMid:(u.left+u.right)/2,aiMid:(a.left+a.right)/2}}')
    check(f'{width} {theme} {lang} centered and chat direction',rect['delta']<13 and rect['userMid']>rect['mid'] and rect['aiMid']<rect['mid'])
    if width==430:p.screenshot(path=str(OUT/f'{theme}-{lang}-center.jpg'),type='jpeg',quality=75)
 c.close();b.close()
(OUT/'results.json').write_text(json.dumps({'cases':cases,'errors':errors},ensure_ascii=False,indent=2));print('TOTAL',sum(x['ok'] for x in cases),len(cases),'ERRORS',errors,flush=True)
assert all(x['ok'] for x in cases) and not errors
