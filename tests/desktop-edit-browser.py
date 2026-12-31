from playwright.sync_api import sync_playwright
from pathlib import Path
import json,time,sys,os
root=Path(__file__).resolve().parents[1]
html=Path(os.environ.get('PENT_HTML',root/'dist/p-ent-phone.html')).resolve()
out=Path(os.environ.get('PENT_DESKTOP_RESULTS',root/'dist/desktop-test-results')).resolve();out.mkdir(parents=True,exist_ok=True)
checks=[]
def ck(ok,s):
 checks.append([bool(ok),s]);print(('PASS ' if ok else 'FAIL ')+s,flush=True)
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 page=b.new_page(viewport={'width':390,'height':844},device_scale_factor=1,is_mobile=True,has_touch=True)
 page.route('**/*',lambda r:r.abort() if r.request.url.startswith(('http:','https:')) else r.continue_())
 error=[];page.on('pageerror',lambda e:error.append(str(e)))
 page.add_init_script("localStorage.setItem('pent_onboarded','1');localStorage.setItem('pent_theme','matcha')")
 page.goto(html.as_uri());page.wait_for_timeout(4100);page.evaluate("()=>{plsUnlock();prenderDT()}");page.wait_for_timeout(400)
 cdp=page.context.new_cdp_session(page)
 def touch(t,x=0,y=0):cdp.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[] if t in ['touchEnd','touchCancel'] else [{'x':x,'y':y}]})
 def center(sel):
  r=page.locator(sel).first.bounding_box();return r['x']+r['width']/2,r['y']+r['height']/2
 def press(sel,ms=570):
  x,y=center(sel);touch('touchStart',x,y);page.wait_for_timeout(ms);touch('touchEnd');page.wait_for_timeout(100)
 def resetedit():
  if page.evaluate('()=>_pEditMode'):page.evaluate('()=>pdtToggleEdit()')
  page.wait_for_timeout(500)
 try:
  for theme,width,height in [('matcha',390,844),('moonlight',390,844),('pixel',390,844),('mist',390,844),('cherry',390,844),('matcha',320,690),('pixel',320,690),('cherry',430,844)]:
   page.set_viewport_size({'width':width,'height':height})
   page.evaluate("(t)=>{psetTheme(t);prenderDT();document.getElementById('pdtpages').scrollLeft=0;document.querySelectorAll('.pent-nb,.badge-toast').forEach(n=>n.remove())}",theme);page.wait_for_timeout(300)
   label=f'{theme}/{width}'
   # actual visible alarm and weather refresh are not clipped by card
   ck(page.locator('[data-cherry-alarm-input]').evaluate("e=>{let r=e.getBoundingClientRect(),a=e.closest('.pcherry-card').getBoundingClientRect();return r.bottom<=a.bottom+1&&r.left>=a.left-1&&r.right<=a.right+1}"),label+' alarm fits')
   ck(page.locator('[data-cherry-weather-refresh]').evaluate("e=>{let r=e.getBoundingClientRect(),a=e.closest('.pcherry-card').getBoundingClientRect();return r.bottom<=a.bottom+1&&r.right<=a.right+1}"),label+' weather refresh fits')
   page.screenshot(path=str(out/f'{theme}-{width}-desktop.png'))
   # touch long press on app, no menu flash, then tap finish
   press('.pcherry-slot[data-id]');ck(page.evaluate('()=>_pEditMode'),label+' real long-press app enters edit')
   page.wait_for_timeout(550);resetedit()
   # long-press widget title area
   press('.pcherry-clock-head');ck(page.evaluate('()=>_pEditMode') and page.locator('#pHomeAdjust').count()==1,label+' real widget long-press opens resizing')
   if page.locator('#pHomeAdjust').count():
    old=page.locator('.pcherry-clock').bounding_box()['width']
    page.locator('#pHomeAdjust [data-home-size="1"]').tap();page.wait_for_timeout(100)
    new=page.locator('.pcherry-clock').bounding_box()['width'];ck(new>old+1,label+' component actually widens')
    ck(page.evaluate('()=>pHomeSizes().top===1'),label+' component config saved')
    if theme=='matcha' and width==390:page.screenshot(path=str(out/'matcha-edit.png'))
    page.locator('#pHomeAdjust [data-home-size="0"]').tap();page.locator('#pHomeAdjust [data-home-close]').tap()
   resetedit()
  # actual drag on first home page; one gesture long-press then move to second slot
  page.set_viewport_size({'width':390,'height':844});page.evaluate("()=>{psetTheme('matcha');prenderDT();document.getElementById('pdtpages').scrollLeft=0}");page.wait_for_timeout(350)
  selA='.pcherry-slot[data-cherry-slot="0"]';selB='.pcherry-slot[data-cherry-slot="1"]'
  id1=page.locator(selA).get_attribute('data-id');id2=page.locator(selB).get_attribute('data-id')
  ax,ay=center(selA);bx,by=center(selB);touch('touchStart',ax,ay);page.wait_for_timeout(570)
  for i in range(1,9):touch('touchMove',ax+(bx-ax)*i/8,ay+(by-ay)*i/8);page.wait_for_timeout(22)
  touch('touchEnd');page.wait_for_timeout(300)
  ck(page.locator(selA).get_attribute('data-id')==id2 and page.locator(selB).get_attribute('data-id')==id1,'touch long press + drag swaps actual home slots')
  resetedit()
  ck(not page.evaluate('()=>_pEditMode'),'finish exits edit')
  # Actual swipe away from home. Choose a point inside page, not a form.
  touch('touchStart',345,720)
  for i in range(1,9):touch('touchMove',345-30*i,720);page.wait_for_timeout(20)
  touch('touchEnd');page.wait_for_timeout(500)
  ck(page.evaluate("()=>document.getElementById('pdtpages').scrollLeft>100"),'real horizontal swipe changes desktop page')
  # config persists after reload
  page.evaluate("()=>pHomeSetSize('clock',1)")
  page.reload();page.wait_for_timeout(4100);page.evaluate("()=>{plsUnlock();prenderDT()}");page.wait_for_timeout(300)
  ck(page.evaluate('()=>pHomeSizes().top===1'),'home component size persists after reload')
  ck(page.locator(selA).get_attribute('data-id')==id2,'slot order persists after reload')
  ck(not error,'no JS errors '+str(error))
 except Exception as e:ck(False,'exception '+str(e)[:250])
 b.close()
(out/'desktop-edit-results.json').write_text(json.dumps({'results':checks,'fail':[x for x in checks if not x[0]]},ensure_ascii=False,indent=2))
print('TOTAL',len(checks),'PASS',sum(x[0] for x in checks),flush=True)
sys.exit(1 if any(not x[0] for x in checks) else 0)
