"""Mock server/tool audit: no real MCP or model network. All five themes and locales."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json, re
ROOT=Path(__file__).resolve().parent.parent
OUT=ROOT/'docs/i18n/mcp-switch-audit';OUT.mkdir(parents=True,exist_ok=True)
themes=['pixel','moonlight','matcha','mist','cherry'];cases=[];errors=[]
seed={'showCalls':True,'servers':[{'id':'mcp_qa','name':'QA Learn','url':'https://example.invalid/mcp','apiKey':'','headers':'','enabled':True,'scope':{'agents':{},'topics':{}},'tools':[{'name':n,'description':('Synthetic documentation tool. '*30),'inputSchema':{'type':'object'},'enabled':i==0,'permission':'readonly'} for i,n in enumerate(['docs_search','docs_fetch','code_samples'])]},{'id':'mcp_other','name':'Other test','url':'https://example.invalid/other','enabled':True,'scope':{'agents':{},'topics':{}},'tools':[]}]}
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 ctx=b.new_context(locale='en-US',viewport={'width':360,'height':780},is_mobile=True,has_touch=True)
 p=ctx.new_page();p.route('**/*',lambda r:r.abort() if r.request.url.startswith(('http:','https:')) else r.continue_());p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script("localStorage.setItem('pent_onboarded','1');localStorage.setItem('pent_ui_language_v1','zh-CN')")
 p.goto((ROOT/'dist/p-ent-phone.html').as_uri());p.wait_for_timeout(4200)
 p.evaluate('()=>{plsUnlock();prenderDT()}')
 p.evaluate('(s)=>{PStore.ls.setJSON("pent_mcp_v1",s);pmcpLoad();popenApp("paMcp")}',seed);p.locator('#paMcp.show').wait_for(timeout=10000)
 p.evaluate("()=>_pmcpToolsId='mcp_qa';prMcpManager('mcp_qa')")
 def result(n,good,detail=None):
  cases.append({'case':n,'ok':bool(good),'details':detail});print(n,good,detail or '',flush=True)
 def state():
  return p.evaluate("()=>({tools:pmcpServer('mcp_qa').tools.map(t=>t.enabled),stored:PStore.ls.getJSON('pent_mcp_v1',{}).servers[0].tools.map(t=>t.enabled),other:pmcpServer('mcp_other').enabled})")
 def count():
  return p.locator('[data-pmcp-count="mcp_qa"]').inner_text()
 for theme in themes:
  for lang in ['zh-CN','en']:
   p.evaluate("([t,l,s])=>{PI18n.setLanguage(l);psetTheme(t);PStore.ls.setJSON('pent_mcp_v1',s);pmcpLoad();_pmcpToolsId='mcp_qa';prMcpManager('mcp_qa')}",[theme,lang,seed]);p.wait_for_timeout(250)
   tools=p.locator('.pmcp-tool-card');pill=tools.nth(1).locator('.pmcp-switch-pill');pill.scroll_into_view_if_needed();pill.click()
   s=state();result(theme+' '+lang+' independent toggle',s['tools']==s['stored']==[True,True,False] and s['other'],s)
   result(theme+' '+lang+' live count','2/3' in count(),count())
   result(theme+' '+lang+' label',tools.nth(1).locator('.pmcp-switch-yes').is_visible() and not tools.nth(1).locator('.pmcp-switch-no').is_visible() and tools.nth(2).locator('.pmcp-switch-no').is_visible())
   d=tools.nth(0).locator('details');result(theme+' '+lang+' collapsed',not d.evaluate('e=>e.open'));d.locator('summary').click();result(theme+' '+lang+' expanded',d.evaluate('e=>e.open'));d.locator('summary').click()
   p.evaluate("()=>{pmcpLoad();_pmcpToolsId='mcp_qa';prMcpManager('mcp_qa')}");result(theme+' '+lang+' reopen',state()['tools']==[True,True,False])
   tools.nth(1).scroll_into_view_if_needed();p.wait_for_timeout(100);p.screenshot(path=str(OUT/f'{theme}-{lang}-tools.jpg'),type='jpeg',quality=78)
   # Generic (non-MCP) checkboxes: computed contrast on a real themed page, both check states.
   p.evaluate("""()=>{let x=document.createElement('div');x.id='qa-generic';x.style.cssText='position:absolute;left:25px;top:95px;background:var(--af-card);padding:14px;z-index:99999';x.innerHTML='<input type="checkbox" checked aria-label="checked"><input type="checkbox" aria-label="unchecked">';document.getElementById('paMcp').appendChild(x)}""")
   d=p.locator('#qa-generic').evaluate("""e=>{const [a,b]=e.querySelectorAll('input');return {on:getComputedStyle(a).backgroundColor,off:getComputedStyle(b).backgroundColor,check:getComputedStyle(a,'::after').color,mark:getComputedStyle(a,'::after').content}}""")
   def lum(s):
    n=[int(x)/255 for x in re.findall(r'\d+',s)[:3]]
    return sum(k*(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for k,x in zip([.2126,.7152,.0722],n))
   contrast=(max(lum(d['on']),lum(d['check']))+.05)/(min(lum(d['on']),lum(d['check']))+.05)
   result(theme+' '+lang+' checkbox contrast',contrast>=4.5 and d['on']!=d['off'] and '✓' in d['mark'],{**d,'contrast':round(contrast,2)})
   p.evaluate("()=>document.getElementById('qa-generic').remove()")
 # Simulated Android bridge token unready. Toggle and reopen while key unavailable;
 # old legacy credentials remain untouched, no vault writes/deletions.
 p.evaluate("""()=>{window._kvOrig=window.PKeyVault;window._vaultWrites=[];window.PKeyVault={available:()=>true,tokenReady:()=>false,get:()=>'',set:(...x)=>{_vaultWrites.push('set');return false},remove:()=>{_vaultWrites.push('remove');return false}};pmcpLoad();_pmcpToolsId='mcp_qa';prMcpManager('mcp_qa')}""")
 p.locator('.pmcp-tool-card').nth(2).locator('.pmcp-switch-pill').click()
 result('late Android token persists independent toggles',state()['tools']==state()['stored']==[True,True,True] and p.evaluate('_vaultWrites.length')==0,state())
 p.evaluate("()=>{pmcpLoad();_pmcpToolsId='mcp_qa';prMcpManager('mcp_qa')}")
 result('late Android token reopen',state()['tools']==[True,True,True])
 p.evaluate("""()=>{let c=PStore.ls.getJSON('pent_mcp_v1',{});c.servers[0].apiKey='OLD_TEST_ONLY';PStore.ls.setJSON('pent_mcp_v1',c);pmcpLoad();pmcpServer('mcp_qa').apiKey='NEW_TEST_ONLY';pmcpToggleTool('mcp_qa',0,false);document.dispatchEvent(new Event('visibilitychange'));pmcpLoad()}""")
 result('late token preserves previously stored legacy secret, no new secret copy',p.evaluate("()=>PStore.ls.getJSON('pent_mcp_v1',{}).servers[0].apiKey==='OLD_TEST_ONLY'&&_vaultWrites.length===0&&!pmcpServer('mcp_qa').tools[0].enabled"))
 p.evaluate("""()=>{pmcpServer('mcp_qa').apiKey='';let c=PStore.ls.getJSON('pent_mcp_v1',{});c.servers[0].apiKey='';PStore.ls.setJSON('pent_mcp_v1',c);pmcpLoad();pmcpToggleTool('mcp_qa',0,true)}""")

 # Full reload with saved preferences; no real model usage.
 p.evaluate("()=>window.PKeyVault=window._kvOrig");p.reload();p.wait_for_timeout(4200);p.evaluate("()=>{plsUnlock();pmcpLoad();popenApp('paMcp')}")
 p.locator('#paMcp.show').wait_for(timeout=8000);p.evaluate("()=>_pmcpToolsId='mcp_qa';prMcpManager('mcp_qa')")
 result('reload retains 3 enabled tools',state()['stored']==state()['tools']==[True,True,True])
 # Check language switching on an existing event (rather than generating another call).
 p.evaluate("()=>{pcloseApp();popenApp('phone');switchPage('chat');pmcpState.showCalls=true;PI18n.setLanguage('zh-CN');window._testEvt=pmcpShowToolEvent('docs_search','raw result','running')}")
 p.wait_for_timeout(250)
 result('Chinese running',p.evaluate("()=>_testEvt.textContent.includes('正在调用工具')"))
 p.evaluate("()=>{pmcpUpdateToolEvent(_testEvt,'QA · docs_search','raw result','done');PI18n.setLanguage('en')}")
 p.wait_for_timeout(150)
 result('English called, raw preserved',p.evaluate("()=>_testEvt.textContent.includes('Called')&&_testEvt.textContent.includes('raw result')&&!_testEvt.textContent.includes('已调用')"))
 p.evaluate("()=>{pmcpUpdateToolEvent(_testEvt,'docs_search','raw error','error');PI18n.setLanguage('zh-CN')}")
 p.wait_for_timeout(150)
 result('Chinese failed',p.evaluate("()=>_testEvt.textContent.includes('工具调用失败')"))
 ctx.close();b.close()
(OUT/'results.json').write_text(json.dumps({'cases':cases,'errors':errors},ensure_ascii=False,indent=2))
print('TOTAL',sum(c['ok'] for c in cases),len(cases),'errors',errors,flush=True)
assert all(c['ok'] for c in cases) and not errors
