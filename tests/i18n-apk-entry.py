from playwright.sync_api import sync_playwright
import sys,json
from pathlib import Path
root=Path(__file__).resolve().parent.parent
target=Path(sys.argv[1]).resolve()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 p=b.new_page(locale='en-US',viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
 p.route('**/*',lambda r:r.abort() if r.request.url.startswith(('http:','https:')) else r.continue_())
 errs=[];p.on('pageerror',lambda e:errs.append(str(e)))
 p.goto(target.as_uri());p.wait_for_timeout(3500)
 results={}
 results['boot']=p.evaluate('PI18n.lang()==="en" && !!window.__pentBooted')
 p.evaluate("()=>{plsUnlock();prenderDT();popenApp('paSettings')}");p.locator('[data-ui-language]').wait_for(timeout=12000)
 results['english_settings']=p.evaluate("document.querySelector('[data-ui-language]').value==='en'")
 p.locator('[data-ui-language]').select_option('zh-CN');results['switch_zh']=p.evaluate("PI18n.lang()==='zh-CN'")
 p.locator('[data-ui-language]').select_option('en');results['switch_en']=p.evaluate("PI18n.lang()==='en'")
 p.evaluate("()=>pentOpenRescue()");p.wait_for_timeout(750)
 results['rescue_standalone']=p.locator('#pentRescueBtnExport').count()==1 and p.evaluate("PI18n.lang()==='en'")
 b.close()
print(results,'errors',errs,flush=True)
(root/'docs/i18n/apk-entry-test.json').write_text(json.dumps({'results':results,'errors':errs},indent=2))
