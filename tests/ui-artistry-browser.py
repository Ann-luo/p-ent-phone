from playwright.sync_api import sync_playwright
from pathlib import Path
import json,base64,io,wave,time,sys,os
ROOT=Path(__file__).resolve().parents[1]
HTML=Path(os.environ.get('PENT_HTML',ROOT/'dist/p-ent-phone.html')).resolve()
OUT=Path(os.environ.get('PENT_UI_RESULTS',ROOT/'dist/ui-test-results')).resolve();OUT.mkdir(parents=True,exist_ok=True)
buf=io.BytesIO()
with wave.open(buf,'wb') as w:
 w.setnchannels(1);w.setsampwidth(2);w.setframerate(8000);w.writeframes(b'\0\0'*8000*12)
wav='data:audio/wav;base64,'+base64.b64encode(buf.getvalue()).decode()
results=[];fail=[]
def check(cond,desc):
 results.append([bool(cond),desc]);print(('PASS ' if cond else 'FAIL ')+desc,flush=True)
 if not cond: fail.append(desc)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--autoplay-policy=no-user-gesture-required'])
 for theme,width in [('matcha',390),('moonlight',390),('pixel',390),('mist',390),('cherry',390),('matcha',320),('pixel',320),('cherry',430)]:
  ctx=b.new_context(viewport={'width':width,'height':844 if width>=390 else 690},device_scale_factor=1,is_mobile=True,has_touch=True)
  page=ctx.new_page();errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.route('**/*',lambda r:r.abort() if r.request.url.startswith(('https:','http:')) else r.continue_())
  page.add_init_script("localStorage.setItem('pent_theme',"+json.dumps(theme)+");localStorage.setItem('pent_onboarded','1')")
  page.goto(HTML.as_uri());page.wait_for_timeout(3900)
  page.evaluate("()=>{try{plsUnlock()}catch(e){};try{prenderDT()}catch(e){}}")
  page.wait_for_timeout(400)
  label=f'{theme}/{width}'
  check(page.evaluate("()=>!_plsLocked"),label+' unlocked')
  page.evaluate("""()=>{let c=pmemCurrentConv();pmemAdd(c,{text:'约好周末一起去海边看日落，带上相机和外套。',importance:8,tier:'must',category:'promise',pinned:true,kind:'plan'});pmemAdd(c,{text:'海边散步的时候风很轻，心情慢慢放松了。',importance:6,tier:'optional',category:'event',kind:'experience'});pmemAdd(c,{text:'喜欢在窗边喝抹茶，听晚风。',importance:5,tier:'optional',category:'preference'});}""")
  def open_app(target,selector):
   page.evaluate("(target)=>{try{pcloseApp()}catch(e){};popenApp(target)}",target)
   page.locator(selector).wait_for(state='visible',timeout=12000);page.wait_for_timeout(200)
   page.evaluate("()=>document.querySelectorAll('.pent-nb,.badge-toast').forEach(e=>e.remove())")
  def snap(name):
   page.screenshot(path=str(OUT/f'{theme}-{width}-{name}.png'))
  try:
   open_app('paMemory','#paMemory.show .af-hero')
   check(page.locator('#paMemory .af-memory-card').count()==3,label+' memories visible')
   check(page.locator('#paMemory .af-filters select').count()==3,label+' filters intact')
   check(page.locator('#paMemory .af-segment button').count()==4,label+' 4 view tabs')
   snap('memory')
   # Test cancellation and Android back routing on real themed dialog without touching real data.
   page.locator('#paMemory .af-danger').scroll_into_view_if_needed(); page.locator('#paMemory .af-danger').tap();page.locator('#afConfirmDialog[open]').wait_for();
   check(page.locator('#afConfirmDialog .af-confirm-ok').is_visible(),label+' themed confirm visible');snap('dialog');
   page.locator('#afConfirmDialog .af-confirm-cancel').tap();check(page.locator('#afConfirmDialog').count()==0,label+' cancel removes dialog');
   check(page.locator('#paMemory .af-memory-card').count()==3,label+' cancel retains data');
   page.locator('#paMemory .af-danger').tap();page.locator('#afConfirmDialog[open]').wait_for();page.evaluate('()=>PRouter.back()');check(page.locator('#afConfirmDialog').count()==0,label+' app back cancels dialog');
   page.locator('#paMemoryB').evaluate('e=>e.scrollTop=0');
   page.locator('#paMemory .af-tools>summary').tap();page.wait_for_timeout(100)
   check(page.locator('#pmemRecallQ').is_visible(),label+' tools expandable')
   check(page.locator('#paMemory input[type=checkbox]').first.evaluate("e=>getComputedStyle(e).appearance")=='none',label+' custom checkbox')
   snap('controls')
   page.locator('#paMemory .af-tools>summary').tap()
   page.locator('#paMemory .af-segment button').nth(1).tap();page.wait_for_timeout(200)
   check(page.locator('#paMemory .af-segment button').nth(1).get_attribute('aria-pressed')=='true',label+' timeline toggles')
   page.locator('#paMemory .af-segment button').nth(3).tap();page.wait_for_timeout(200)
   check(page.locator('#paMemory .af-segment button').nth(3).get_attribute('aria-pressed')=='true',label+' star toggles')
   page.locator('#paMemory .af-segment button').first.tap();page.wait_for_timeout(200)
   page.locator('#pmemAddInp').fill('新增本地测试记忆')
   page.locator('#paMemory button[onclick="pmemManualAdd()"]').tap();page.wait_for_timeout(200)
   check(page.evaluate("()=>pmemLoad(pmemCurrentConv()).some(x=>x.text.includes('新增本地测试记忆'))"),label+' add memory works')
   # check apparent layout bounds of important fixed sections
   check(page.locator('#paMemory .af-filters').evaluate("e=>e.scrollWidth<=e.clientWidth+1"),label+' no filter overflow')
   open_app('paMusic','#paMusic.show .af-hero')
   page.evaluate("async (w)=>{await idbPut('pent_music',[{id:'ui-demo-1',name:'海风来信（本地测试音频）',data:w,type:'local',time:Date.now()},{id:'ui-demo-2',name:'午后阳光',data:w,type:'local',time:Date.now()}]);await prMusic()}",wav)
   page.locator('#paMusic .af-track').first.wait_for()
   check(page.locator('#paMusic .af-track').count()==2,label+' music library renders')
   page.locator('#paMusic .af-track').first.tap();page.wait_for_timeout(250)
   check(page.locator('#pmPlayer').is_visible(),label+' actual playback player visible')
   check(page.locator('#pmNow').inner_text().find('海风来信')>=0,label+' current track title')
   check(page.locator('#pmPlayBtn').get_attribute('aria-label') in ['播放','暂停'],label+' custom player icon metadata')
   snap('music')
   page.locator('#pmPlayBtn').tap();page.wait_for_timeout(200)
   check(page.evaluate("()=>pmusicState().currentId!==null"),label+' player state retained')
   check(page.locator('#paMusic .af-transport').evaluate("e=>e.scrollWidth<=e.clientWidth+1"),label+' transport fits')
   open_app('phone','#pageChat.active #msgInput')
   page.locator('#msgInput').fill('今天去海边散步啦');page.wait_for_timeout(150)
   check(page.locator('#sendBtn').is_visible(),label+' chat send visible')
   check(page.locator('#inputArea').evaluate("e=>e.scrollWidth<=e.clientWidth+1"),label+' composer fits')
   snap('chat')
   page.locator('#msgInput').fill('')
   # settings still exposes rescue entry
   open_app('paSettings','#paSettings.show')
   page.wait_for_timeout(300)
   check('备份救急' in page.locator('#paSettings').inner_text(),label+' rescue present')
   snap('settings')
   check(not errors,label+' no JS errors '+str(errors[:3]))
  except Exception as e:
   check(False,label+' exception '+str(e)[:300])
  finally:
   ctx.close()
 b.close()
(OUT/'results.json').write_text(json.dumps({'results':results,'fail':fail},ensure_ascii=False,indent=2))
print('TOTAL',len(results),'PASS',len(results)-len(fail),'FAIL',len(fail),flush=True)
sys.exit(1 if fail else 0)
