from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys,os
r=Path(__file__).resolve().parents[1];HTML=Path(os.environ.get('PENT_HTML',r/'dist/p-ent-phone.html')).resolve();out=Path(os.environ.get('PENT_COMPACT_RESULTS',r/'dist/compact-test-results')).resolve();out.mkdir(parents=True,exist_ok=True);out.mkdir(exist_ok=True);res=[]
def ck(cond,label):
 res.append([bool(cond),label]);print(('PASS ' if cond else 'FAIL ')+label,flush=True)
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 p=b.new_page(viewport={'width':390,'height':678},device_scale_factor=1,is_mobile=True,has_touch=True)
 p.route('**/*',lambda s:s.abort() if s.request.url.startswith(('http:','https:')) else s.continue_())
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script("localStorage.setItem('pent_onboarded','1');localStorage.setItem('pent_theme','matcha')")
 p.goto(HTML.as_uri());p.wait_for_timeout(4000);p.evaluate("()=>{plsUnlock();prenderDT()}");p.wait_for_timeout(350)
 for theme,width,height in [(t,390,678) for t in ['matcha','moonlight','pixel','mist','cherry']]+[('matcha',320,600),('pixel',320,600),('cherry',430,700),('mist',390,844),('pixel',390,540)]:
  p.set_viewport_size({'width':width,'height':height});p.evaluate("(t)=>{psetTheme(t);prenderDT();document.getElementById('pdtpages').scrollLeft=0;document.querySelectorAll('.pent-nb,.badge-toast').forEach(n=>n.remove())}",theme);p.wait_for_timeout(120)
  label=f'{theme}/{width}x{height}'
  fit=p.evaluate("""()=>{let c=document.querySelector('.pcherry-music').getBoundingClientRect(),a=Array.from(document.querySelectorAll('.pcherry-music-controls button,.pcherry-music-import,.pcherry-music-seek input'));return a.map(e=>{let r=e.getBoundingClientRect();return {name:e.getAttribute('aria-label')||e.textContent,left:r.left,right:r.right,top:r.top,bottom:r.bottom,cardBottom:c.bottom,ok:r.left>=c.left-.5&&r.right<=c.right+.5&&r.bottom<=c.bottom+.5&&r.top>=c.top-.5}})}""")
  ck(all(x['ok'] for x in fit),label+' all six music controls inside card '+str([x for x in fit if not x['ok']]))
  ck(p.locator('.pcherry-music-controls').evaluate('e=>e.scrollWidth<=e.clientWidth+1'),label+' controls row fits')
  if height==678:p.screenshot(path=str(out/f'{theme}-home.png'))
  # scroll to secondary page and measure both default M widgets side-by-side, all original secondary apps accessible by scroll
  p.evaluate("()=>{let e=document.getElementById('pdtpages');e.scrollLeft=e.clientWidth;document.getElementById('pdtp2').scrollTop=0}");p.wait_for_timeout(150)
  q=p.evaluate("""()=>{let page=document.getElementById('pdtp2'),a=page.querySelector('[data-block=calendar]').getBoundingClientRect(),c=page.querySelector('[data-block=todo]').getBoundingClientRect(),apps=Array.from(page.querySelectorAll(':scope>.papp')),r=page.getBoundingClientRect();return {sameRow:Math.abs(a.top-c.top)<2,count:apps.length,visible:apps.filter(x=>x.getBoundingClientRect().bottom<=r.bottom+1).length,scrollWidth:page.scrollWidth,clientWidth:page.clientWidth,scrollHeight:page.scrollHeight,clientHeight:page.clientHeight,allAppsReachable:apps.every(x=>x.offsetTop+x.offsetHeight<=page.scrollHeight+1)}}""")
  ck(q['sameRow'],label+' calendar/todo same row')
  ck(q['scrollWidth']<=q['clientWidth']+1,label+' no horizontal overflow')
  ck(q['count']>=9,label+' all '+str(q['count'])+' Apps retained; visible '+str(q['visible']))
  if height>=678:ck(q['visible']==q['count'],label+' all App icons visible')
  ck(q['allAppsReachable'],label+' all App icons scroll-reachable')
  if height==678:p.screenshot(path=str(out/f'{theme}-page2.png'))
 ck(not errors,'no JS errors '+str(errors))
 b.close()
(out/'results.json').write_text(json.dumps({'results':res,'fail':[x for x in res if not x[0]]},ensure_ascii=False,indent=2))
print('TOTAL',len(res),'PASS',sum(x[0] for x in res),flush=True)
sys.exit(1 if any(not x[0] for x in res) else 0)
