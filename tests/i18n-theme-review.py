from playwright.sync_api import sync_playwright
from pathlib import Path
import json
ROOT=Path(__file__).resolve().parent.parent; OUT=ROOT/'docs/i18n/visual-theme';OUT.mkdir(exist_ok=True)
cases=[]; errors=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 for w,h in [(320,640),(390,844),(430,932)]:
  c=b.new_context(locale='en-US',viewport={'width':w,'height':h},is_mobile=True,has_touch=True)
  p=c.new_page();p.route('**/*',lambda r:r.abort() if r.request.url.startswith(('http:','https:')) else r.continue_());p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto((ROOT/'dist/p-ent-phone.html').as_uri());p.wait_for_timeout(2000);p.evaluate('()=>{plsUnlock();prenderDT()}')
  for l in ['en','zh-CN']:
   p.evaluate('(l)=>PI18n.setLanguage(l)',l)
   for theme in ['matcha','moonlight','mist','pixel','cherry']:
    p.evaluate("(t)=>{pcloseApp();psetTheme(t);prenderDT()}",theme);p.wait_for_timeout(70)
    # Theme notifications are app-generated; hide only transient toast for the screenshot, not UI controls.
    p.screenshot(path=str(OUT/f'{w}-{l}-{theme}-desktop.jpg'),type='jpeg',quality=55)
    p.evaluate("()=>popenApp('paSettings')");p.wait_for_timeout(80)
    row=p.locator('#paSettings .list-item').filter(has_text='Check for updates' if l=='en' else '检查更新').last
    measure={}
    if row.count():
     d=row.evaluate('e=>({height:e.clientHeight,scrollWidth:e.scrollWidth,width:e.clientWidth,text:e.innerText})')
     measure=d;row.scroll_into_view_if_needed();p.wait_for_timeout(30)
     p.screenshot(path=str(OUT/f'{w}-{l}-{theme}-updates.jpg'),type='jpeg',quality=55)
    p.evaluate("()=>{pcloseApp();popenApp('phone');switchPage('chat')}")
    p.wait_for_timeout(60)
    nav=p.evaluate("()=>[...document.querySelectorAll('.tab-item')].filter(e=>e.getClientRects().length).map(e=>({text:e.innerText,width:e.clientWidth,scroll:e.scrollWidth}))")
    p.screenshot(path=str(OUT/f'{w}-{l}-{theme}-chat.jpg'),type='jpeg',quality=55)
    cases.append(dict(width=w,lang=l,theme=theme,updateRow=measure,nav=nav,ok=bool(measure and measure['height']<200 and measure['scrollWidth']<=measure['width']+2 and all(n['scroll']<=n['width']+2 for n in nav))))
  c.close();print(w,'done',flush=True)
 b.close()
(ROOT/'docs/i18n/theme-review.json').write_text(json.dumps({'cases':cases,'errors':errors},ensure_ascii=False,indent=2))
print('TOTAL',sum(x['ok'] for x in cases),len(cases),errors,flush=True)
