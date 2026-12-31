from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys,os
r=Path(__file__).resolve().parents[1];HTML=Path(os.environ.get('PENT_HTML',r/'dist/p-ent-phone.html')).resolve();out=Path(os.environ.get('PENT_COMPACT_RESULTS',r/'dist/compact-test-results')).resolve();out.mkdir(parents=True,exist_ok=True);res=[]
def ck(ok,s):res.append([bool(ok),s]);print(('PASS ' if ok else 'FAIL ')+s,flush=True)
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 for t in ['matcha','moonlight','pixel','mist','cherry']:
  p=b.new_page(viewport={'width':390,'height':678},device_scale_factor=1,is_mobile=True,has_touch=True)
  p.route('**/*',lambda s:s.abort() if s.request.url.startswith(('http:','https:')) else s.continue_())
  errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.add_init_script("localStorage.setItem('pent_onboarded','1');localStorage.setItem('pent_theme',"+json.dumps(t)+")")
  p.goto(HTML.as_uri());p.wait_for_timeout(4000);p.evaluate("()=>{plsUnlock();prenderDT();popenApp('phone');switchPage('todo')}");p.locator('#pageTodo.active .af-todo-filters').wait_for();p.wait_for_timeout(300)
  labels=[]
  for idx in range(3):
   p.locator('.af-todo-filters button').nth(idx).tap();p.wait_for_timeout(70)
   labels.append(p.locator('.af-todo-empty .empty-title').inner_text())
   ck(p.locator('.af-todo-filters button').nth(idx).get_attribute('aria-pressed')=='true',t+' filter '+str(idx)+' selected')
   ck(p.locator('.af-todo-empty .big-icon').inner_text().find('✅')<0,t+' no green emoji')
  ck(len(set(labels))==3,t+' 3 different empty messages')
  if t=='pixel':p.screenshot(path=str(out/'pixel-todo-empty.png'))
  for text in ['写一条测试待办','第二条测试待办']:
   p.locator('#todoAddInput').fill(text);p.locator('.todo-add-wrap>button').tap();p.wait_for_timeout(130)
  p.locator('.af-todo-filters button').first.tap()
  ck(p.locator('#todoList .todo-item').count()==2,t+' actual adds')
  p.locator('#todoList .todo-check').first.tap();p.wait_for_timeout(150)
  p.locator('.af-todo-filters button').nth(1).tap();ck(p.locator('#todoList .todo-item').count()==1 and p.locator('#todoList .todo-item.done').count()==0,t+' actual open filter')
  p.locator('.af-todo-filters button').nth(2).tap();ck(p.locator('#todoList .todo-item.done').count()==1,t+' actual completed filter')
  ck(not errors,t+' no JS errors '+str(errors))
  p.close()
 b.close()
(out/'todo-results.json').write_text(json.dumps({'results':res,'fail':[x for x in res if not x[0]]},ensure_ascii=False,indent=2))
print('TOTAL',len(res),'PASS',sum(x[0] for x in res),flush=True)
sys.exit(1 if any(not x[0] for x in res) else 0)
