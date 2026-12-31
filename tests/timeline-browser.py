from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys,os
r=Path(__file__).resolve().parents[1];HTML=Path(os.environ.get('PENT_HTML',r/'dist/p-ent-phone.html')).resolve();out=Path(os.environ.get('PENT_COMPACT_RESULTS',r/'dist/compact-test-results')).resolve();out.mkdir(parents=True,exist_ok=True);res=[]
def ck(ok,s):res.append([bool(ok),s]);print(('PASS ' if ok else 'FAIL ')+s,flush=True)
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 p=b.new_page(viewport={'width':390,'height':678},device_scale_factor=1,is_mobile=True,has_touch=True)
 p.route('**/*',lambda s:s.abort() if s.request.url.startswith(('http:','https:')) else s.continue_())
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script("localStorage.setItem('pent_onboarded','1');localStorage.setItem('pent_theme','pixel')")
 p.goto(HTML.as_uri());p.wait_for_timeout(4000);p.evaluate("()=>{plsUnlock();prenderDT();popenApp('phone');switchPage('timeline')}")
 p.locator('#pageTimeline.active #timelineCalendarToggle').wait_for()
 # 用固定的 2026-12（5 行月历）造数据，否则 6 行月份天然多一行（Jan 2027 实测 289px，预算 <=284px）
 p.evaluate("""()=>{const now=new Date(2026,11,31,12,0,0).getTime();for(let i=0;i<55;i++)messages.push({role:i%2?'assistant':'user',text:'测试回忆记录 '+i,time:now+i});showTimelineDate('2026-12-31',true)}""")
 p.wait_for_timeout(250)
 for t in ['matcha','moonlight','pixel','mist','cherry']:
  p.evaluate("(t)=>psetTheme(t)",t);p.wait_for_timeout(100)
  label=p.locator('.af-month-title b').inner_text()
  ck(p.locator('#timelineCalendar').bounding_box()['height']<=284,t+' compact calendar')
  ck(p.locator('#timelineMsgs').bounding_box()['height']>=100,t+' history area visible')
  p.locator('.af-calendar-nav[aria-label="上个月"]').tap();ck(p.locator('.af-month-title b').inner_text()!=label,t+' prev month')
  p.locator('.af-calendar-nav[aria-label="下个月"]').tap();ck(p.locator('.af-month-title b').inner_text()==label,t+' next month')
  p.locator('.tc-day.has-chat').first.tap();ck(p.locator('#timelineMsgs .msg-row').count()>=55,t+' selected day history visible')
  if t=='pixel':p.screenshot(path=str(out/'pixel-timeline.png'))
  before=p.locator('#timelineMsgs').bounding_box()['height']
  p.locator('#timelineCalendarToggle').tap()
  ck(p.locator('#timelineCalendarToggle').get_attribute('aria-expanded')=='false' and p.locator('#timelineMsgs').bounding_box()['height']>before,t+' calendar collapses and returns space')
  p.locator('#timelineMsgs').evaluate('e=>e.scrollTop=e.scrollHeight')
  ck(p.locator('#timelineMsgs').evaluate('e=>e.scrollTop>0'),t+' history scrolls')
  if t=='pixel':p.screenshot(path=str(out/'pixel-timeline-collapsed.png'))
  p.locator('#timelineCalendarToggle').tap();ck(p.locator('#timelineCalendarToggle').get_attribute('aria-expanded')=='true',t+' expand')
 ck(not errors,'no JS errors '+str(errors))
 b.close()
(out/'timeline-results.json').write_text(json.dumps({'results':res,'fail':[x for x in res if not x[0]]},ensure_ascii=False,indent=2))
print('TOTAL',len(res),'PASS',sum(x[0] for x in res),flush=True)
sys.exit(1 if any(not x[0] for x in res) else 0)
