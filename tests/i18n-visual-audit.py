"""Bilingual entry-point screenshot and residual audit. No real model or internet.
Only synthetic/empty profile. Captures system UI separately from known user content."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys,re,time
ROOT=Path(__file__).resolve().parent.parent
OUT=ROOT/'docs/i18n/visual-audit-final';OUT.mkdir(parents=True,exist_ok=True)
result={'version':'4.7.1 candidate','pages':[],'errors':[]}
capture='''id=>{
 let root=document.getElementById(id)||document.body;
 const out=[],seen=new Set(),han=/[\\u3400-\\u9fff]/;
 function add(s,el,kind){s=(s||'').trim();if(!s||!han.test(s)||el.closest('script,style'))return;let key=kind+'|'+s;if(seen.has(key))return;seen.add(key);
 let classes=typeof el.className==='string'?el.className:'';
 out.push({text:s.slice(0,800),kind,tag:el.tagName,id:el.id||'',classes,context:el.parentElement?.tagName+'#'+(el.parentElement?.id||'')+'.'+(typeof el.parentElement?.className==='string'?el.parentElement.className:''),userContent:!!el.closest('.msg-row,.message-content,.diary-content,.timeline-msg,.memrow,.moment-text,.papp-folder,[data-custom-app],.pcustom-user-content')});}
 const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
 let n;while(n=w.nextNode()){let e=n.parentElement;if(e&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden')add(n.textContent,e,'text');}
 for(const e of root.querySelectorAll('input,textarea,select,option,[title],[aria-label]')){
  if(e.tagName!=='OPTION'&&!e.getClientRects().length)continue;
  if(e.tagName==='OPTION'&&e.parentElement?.getClientRects().length)add(e.textContent,e,'option');
  for(const k of ['placeholder','title','aria-label'])if(e.hasAttribute(k))add(e.getAttribute(k),e,k)
 }
 return out;
}'''
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 ctx=b.new_context(locale='en-US',viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True)
 p=ctx.new_page();p.route('**/*',lambda r:r.abort() if r.request.url.startswith(('http:','https:')) else r.continue_())
 p.on('pageerror',lambda e:result['errors'].append(str(e)))
 p.add_init_script("try{if(window===top){localStorage.setItem('pent_ui_language_v1','en');localStorage.setItem('pent_onboarded','1')}}catch(e){}")
 p.goto((ROOT/'dist/p-ent-phone.html').as_uri());p.wait_for_timeout(3600)
 def shot(name,id,locale,scroll=False):
  p.wait_for_timeout(330)
  modal=p.locator('#pplotOv')
  if modal.count() and modal.is_visible():
   p.screenshot(path=str(OUT/f'{locale}-{name}-plot.jpg'),type='jpeg',quality=75)
   modal.locator('button').first.click();p.wait_for_timeout(80)
  fn=OUT/f'{locale}-{name}.jpg'
  p.screenshot(path=str(fn),type='jpeg',quality=70)
  residues=p.evaluate(capture,id) if locale=='en' else []
  e=p.locator('#'+id)
  result['pages'].append({'page':name,'lang':locale,'id':id,'image':fn.name,'residual':residues,'visible':e.count()>0 and e.first.is_visible()})
  print(locale,name,'residual',len(residues),flush=True)
  if scroll:
   elem=p.locator('#paSettingsB')
   if elem.count():
    # Actual scroll through all settings; screenshot each viewport. Limits prevent infinite loop.
    max_scroll=elem.evaluate('e=>e.scrollHeight-e.clientHeight')
    step=max(350,p.viewport_size['height']-160)
    for i,y in enumerate(range(step,int(max_scroll)+step,step),1):
     if i>30:break
     elem.evaluate('(e,y)=>e.scrollTop=y',y);p.wait_for_timeout(40)
     p.screenshot(path=str(OUT/f'{locale}-{name}-scroll-{i:02}.jpg'),type='jpeg',quality=65)
    elem.evaluate('e=>e.scrollTop=0')
 # Preserve synthetic user data matching a UI term, to ensure no generic DOM translation.
 for loc in ('en','zh-CN'):
  p.evaluate('(l)=>{PI18n.setLanguage(l);psetTheme("pixel");plsLockShow(false)}',loc);p.wait_for_timeout(3300)
  shot('lock','pls',loc)
  p.evaluate('()=>{plsUnlock();prenderDT()}');shot('desktop','pdt',loc)
  ids=p.evaluate("()=>Array.from(document.querySelectorAll('.pent-app[id]')).map(e=>e.id)")
  for id in ids:
   try:
    p.evaluate("(id)=>{pcloseApp();popenApp(id)}",id);p.locator('#'+id+'.show').wait_for(state='visible',timeout=4500)
    shot(id,id,loc,scroll=id=='paSettings')
    if id=='paSurprise':
     for tab in ('avatar','fest','call','peek'):
      p.evaluate('(t)=>psurpriseTab(t)',tab);shot('surprise-'+tab,id,loc)
    if id=='paSettings':
     p.evaluate("()=>prHelp()");p.wait_for_timeout(100);shot('help','paSettings',loc);p.evaluate("()=>document.querySelectorAll('#paSettingsB details').forEach(e=>e.open=true)");shot('help-expanded','paSettings',loc)
     p.evaluate("()=>pSettingsBackFromHelp()");p.wait_for_timeout(80)
     p.evaluate("()=>prModelManager()");p.wait_for_timeout(200);shot('model-manager','paSettings',loc)
     p.evaluate("()=>{_pSettingsView='main';prSettingsContent()}");p.wait_for_timeout(80)
   except Exception as e:result['pages'].append({'page':id,'lang':loc,'error':str(e)[:220]});print(loc,id,'ERROR',str(e)[:100],flush=True)
  try:
   p.evaluate("()=>{pcloseApp();popenApp('phone')}")
   for tab in ('chat','moments','diary','timeline','todo','playlist','wallet','profile'):
    p.evaluate("(t)=>switchPage(t)",tab);p.wait_for_timeout(100)
    shot('phone-'+tab,'app',loc)
    if tab=='diary':
     p.evaluate("()=>pdiarySetView('calendar')");shot('phone-diary-calendar','app',loc);p.evaluate("()=>pdiarySetView('list')")
  except Exception as e:print('phone error',e,flush=True);result['errors'].append(str(e))
  p.evaluate("()=>{pcloseApp();pentOpenRescue()}");p.wait_for_timeout(100);shot('rescue','pentRescueOverlay',loc)
  p.evaluate("()=>{let b=document.getElementById('pentRescueBtnClose');if(b)b.click()}")
 b.close()
(ROOT/'docs/i18n/visual-audit.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
print('PAGES',len(result['pages']),'ERRORS',result['errors'],flush=True)
