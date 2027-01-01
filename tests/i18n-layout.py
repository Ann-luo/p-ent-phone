from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys
root=Path(__file__).resolve().parent.parent
width=int(sys.argv[1]); height={320:640,390:844,430:932}[width]
themes=['matcha','moonlight','mist','pixel','cherry']; res=[];errors=[];residual={}
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 ctx=b.new_context(locale='en-US',viewport={'width':width,'height':height},is_mobile=True,has_touch=True)
 page=ctx.new_page();page.route('**/*',lambda r:r.abort() if r.request.url.startswith(('http:','https:')) else r.continue_()); page.on('pageerror',lambda e:errors.append(str(e)))
 page.add_init_script("try{if(window===top){localStorage.setItem('pent_ui_language_v1','en');localStorage.setItem('pent_onboarded','1')}}catch(e){}")
 page.goto((root/'dist/p-ent-phone.html').as_uri());page.wait_for_timeout(3300)
 page.evaluate('()=>{plsUnlock();prenderDT()}')
 ids=page.evaluate("()=>Array.from(document.querySelectorAll('.pent-app[id]')).map(x=>x.id)")
 for theme in themes:
  page.evaluate("(theme)=>{pcloseApp();psetTheme(theme);prenderDT()}",theme);page.wait_for_timeout(100)
  for id in ['pdt','phone']+ids:
   try:
    if id=='pdt':page.evaluate("()=>{pcloseApp();prenderDT()}")
    else:page.evaluate("(id)=>{pcloseApp();popenApp(id)}",id)
    key='app' if id=='phone' else id
    page.wait_for_timeout(90)
    d=page.evaluate("""id=>{let e=document.getElementById(id);if(!e)return null;let r=e.getBoundingClientRect();let overflow=[...e.querySelectorAll('button,select,input,.pa-title,.papp-label')].filter(x=>x.getBoundingClientRect().width>0&&x.scrollWidth>x.clientWidth+4).map(x=>(x.textContent||x.placeholder||'').slice(0,50)).slice(0,10);return {width:r.width,scroll:e.scrollWidth,height:r.height,overflow}}""",key)
    ok=bool(d and d['width']<=width+1 and d['scroll']<=width+1 and d['height']>180)
    res.append([theme,id,ok,d])
    if theme=='matcha' and width==390:
     residual[id]=page.evaluate("""id=>{let e=document.getElementById(id);return (e?.innerText||'').split('\\n').map(x=>x.trim()).filter(x=>/[\\u3400-\\u9fff]/.test(x)).slice(0,100)}""",key)
   except Exception as e:res.append([theme,id,False,str(e)[:200]])
  print(width,theme,sum(x[2] for x in res if x[0]==theme),'/',len([x for x in res if x[0]==theme]),flush=True)
 b.close()
(root/f'docs/i18n/layout-{width}.json').write_text(json.dumps({'cases':res,'errors':errors,'residual':residual},ensure_ascii=False,indent=2))
print('total',width,sum(x[2] for x in res),len(res),'errors',errors,flush=True)
