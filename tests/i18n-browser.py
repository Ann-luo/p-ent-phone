from playwright.sync_api import sync_playwright
from pathlib import Path
import json,re,sys
ROOT=Path(__file__).resolve().parent.parent
result={'cases':[],'errors':[],'residual':{}}
target=ROOT/'dist/p-ent-phone.html'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 ctx=b.new_context(locale='en-US',viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True)
 page=ctx.new_page();page.route('**/*',lambda r:r.abort() if r.request.url.startswith(('http:','https:')) else r.continue_())
 page.on('pageerror',lambda e:result['errors'].append(str(e)))
 def check(label,cond,detail=None):
  result['cases'].append({'name':label,'ok':bool(cond),'detail':detail});print(label,bool(cond),detail or '',flush=True)
 def residual(id):
  return page.evaluate("""id=>{let e=document.getElementById(id);if(!e)return [];return (e.innerText||'').split('\\n').map(x=>x.trim()).filter(x=>/[\\u3400-\\u9fff]/.test(x)).filter(Boolean).slice(0,35)}""",id)
 page.goto(target.as_uri());page.wait_for_timeout(3500)
 check('fresh en browser selects English',page.evaluate('PI18n.lang()')=='en')
 page.evaluate('()=>{plsUnlock();prenderDT()}');page.wait_for_timeout(300)
 check('desktop English labels',page.evaluate("()=>Array.from(document.querySelectorAll('.papp-label')).some(e=>e.textContent==='Chat')"))
 result['residual']['desktop']=residual('pdt')
 page.evaluate("()=>popenApp('paSettings')");page.wait_for_timeout(450)
 check('settings language selector visible',page.locator('[data-ui-language]').count()==1, page.locator('[data-ui-language]').count())
 if page.locator('[data-ui-language]').count():
  page.locator('[data-ui-language]').select_option('zh-CN');page.wait_for_timeout(250)
  check('switch en to zh without reload',page.evaluate("PI18n.lang()")== 'zh-CN')
  page.locator('[data-reply-language]').select_option('en');page.locator('[data-ui-language]').select_option('en');page.wait_for_timeout(250)
  check('independent reply choice',page.evaluate("PI18n.lang()+' '+PI18n.replyLang()")=='en en')
  check('source request unchanged',page.evaluate("""()=>{let a=[{role:'system',content:'角色设定'},{role:'user',content:'你好'}];let b=PI18n.withReplyInstruction(a);return a[0].content==='角色设定'&&b[0].content.includes('English')&&a[1].content===b[1].content}"""))
  # A stored user string equal to a system label must never be translated.
  check('unmarked user data preserved',page.evaluate("""()=>{let d=document.createElement('div');d.textContent='设置';document.body.append(d);PI18n.apply();let same=d.textContent==='设置';d.remove();return same}"""))
 page.reload();page.wait_for_timeout(3500);check('locale persisted across reload',page.evaluate("PI18n.lang()+' '+PI18n.replyLang()")=='en en')
 page.evaluate('()=>{plsUnlock();prenderDT()}');page.wait_for_timeout(100)
 ids=page.evaluate("()=>Array.from(document.querySelectorAll('.pent-app[id]')).map(x=>x.id)")
 print('app ids',ids,flush=True)
 for id in ids:
  try:
   page.evaluate("(id)=>{pcloseApp();popenApp(id)}",id);page.locator('#'+id+'.show').wait_for(state='visible',timeout=3000);page.wait_for_timeout(100)
   result['residual'][id]=residual(id)
   data=page.locator('#'+id).evaluate("e=>({width:e.getBoundingClientRect().width,scrollWidth:e.scrollWidth,height:e.getBoundingClientRect().height})")
   check('390px '+id,data['width']<=391 and data['scrollWidth']<=391 and data['height']>200,data)
  except Exception as e:check('390px '+id,False,str(e)[:240])
 # Rescue direct open and locale selector availability
 page.goto(target.as_uri()+'#rescue');page.wait_for_timeout(300)
 check('embedded rescue visible',page.locator('#pentRescueOverlay').is_visible())
 result['residual']['rescue']=residual('pentRescueOverlay')
 check('rescue no credentials',page.locator('#pentRescueBtnExport').count()==1)
 ctx2=b.new_context(locale='en-US',viewport={'width':320,'height':640},is_mobile=True,has_touch=True)
 p=ctx2.new_page();p.route('**/*',lambda r:r.abort() if r.request.url.startswith(('http:','https:')) else r.continue_())
 p.add_init_script("localStorage.setItem('pent_theme','matcha');localStorage.setItem('pent_onboarded','1')")
 p.goto(target.as_uri());p.wait_for_timeout(3500);check('existing install defaults Chinese',p.evaluate('PI18n.lang()')=='zh-CN')
 b.close()
out=ROOT/'docs/i18n/browser-results.json';out.write_text(json.dumps(result,ensure_ascii=False,indent=2))
print('RESULT',sum(c['ok'] for c in result['cases']),len(result['cases']),'errors',result['errors'],flush=True)
