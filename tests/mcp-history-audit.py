from pathlib import Path
from playwright.sync_api import sync_playwright
import json
ROOT=Path(__file__).resolve().parent.parent
OUT=ROOT/'docs/i18n/mcp-history-audit';OUT.mkdir(exist_ok=True)
cases=[];errors=[]
def check(n,v):
 cases.append({'case':n,'ok':bool(v)});print(n,bool(v),flush=True)
seed={'showCalls':True,'servers':[{'id':'qa','name':'QA','url':'https://example.invalid/mcp?token=TEST','apiKey':'TEST_SECRET','headers':'Authorization: TEST_HEADER','enabled':True,'scope':{'agents':{},'topics':{}},'tools':[{'name':'docs','description':'Long description '*30,'inputSchema':{'type':'object'},'enabled':True,'permission':'readonly'}]}]}
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/tmp/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 c=b.new_context(viewport={'width':360,'height':780},is_mobile=True,has_touch=True,accept_downloads=True)
 p=c.new_page();p.route('**/*',lambda r:r.abort() if r.request.url.startswith(('http:','https:')) else r.continue_());p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script("localStorage.setItem('pent_onboarded','1')")
 p.goto((ROOT/'dist/p-ent-phone.html').as_uri());p.wait_for_timeout(4200)
 p.evaluate('(s)=>{plsUnlock();PStore.ls.setJSON("pent_mcp_v1",s);pmcpLoad();popenApp("phone");switchPage("chat");messages=[{id:"qa_msg",role:"user",text:"QA user message",time:Date.now()}];renderMessages(true,{latest:true});window._topic=currentTopic();window._qaId=pmcpStartHistory("docs",_topic,"qa_msg");pmcpFinishHistory(_qaId,"QA · docs","FIRST "+ "A".repeat(9500)+" LAST_SENTINEL","done",true);saveData()}',seed)
 p.wait_for_timeout(500)
 check('history appears under correct user message',p.locator('[data-msg-id="qa_msg"] .pmcp-tool-event').count()==1)
 for t in ['pixel','moonlight','matcha','mist','cherry']:
  for l in ['zh-CN','en']:
   p.evaluate('([t,l])=>{psetTheme(t);PI18n.setLanguage(l);renderMessages(true,{latest:true})}',[t,l]);p.wait_for_timeout(150)
   d=p.locator('[data-msg-id="qa_msg"] .pmcp-detail')
   if d.evaluate('e=>e.open'):d.locator('summary').click()
   check(t+' '+l+' localized collapsed',('展开调用结果' if l=='zh-CN' else 'Show tool result') in d.locator('summary').inner_text())
   d.locator('summary').click()
   check(t+' '+l+' complete long content',d.locator('.pmcp-result').inner_text().endswith('LAST_SENTINEL') and ('收起调用结果' if l=='zh-CN' else 'Hide tool result') in d.locator('summary').inner_text())
   d.scroll_into_view_if_needed();p.screenshot(path=str(OUT/f'{t}-{l}-history.jpg'),type='jpeg',quality=70)
   d.locator('summary').click()
 check('history separate from chat messages / context',p.evaluate('()=>messages.length===1&&!JSON.stringify(messages).includes("LAST_SENTINEL")'))
 p.evaluate('()=>{renderMessages(false);document.dispatchEvent(new Event("visibilitychange"))}')
 check('rerender retains call',p.locator('[data-msg-id="qa_msg"] .pmcp-tool-event').count()==1)
 p.evaluate('()=>{window._oldTopic=currentTopic();activeRoomId="qa_other";renderMessages(true,{latest:true})}')
 check('other topic cannot see history',p.locator('.pmcp-history').count()==0)
 p.evaluate('()=>{activeRoomId=_oldTopic.roomId;renderMessages(true,{latest:true})}')
 check('return topic restores call',p.locator('.pmcp-history').count()==1)
 p.reload();p.wait_for_timeout(4200);p.evaluate('()=>{plsUnlock();popenApp("phone");switchPage("chat");renderMessages(true,{latest:true})}')
 check('history persisted after full reload',p.evaluate('()=>pmcpHistory().some(r=>r.detail.endsWith("LAST_SENTINEL"))'))
 check('history displayed after full reload',p.locator('[data-msg-id="qa_msg"] .pmcp-history').count()==1)
 # Raw response is separated from model cap; preserves resource text, structured result and tool errors.
 pkt=p.evaluate('()=>pmcpResultPacket({content:[{type:"text",text:"a".repeat(10000)+"END"},{type:"resource",resource:{uri:"example:doc",text:"RESOURCE"}}],structuredContent:{x:"STRUCTURED"}},{_toolName:"docs",_serverName:"QA"})')
 check('full tool result retained with resource and structured data','END' in pkt['fullText'] and 'RESOURCE' in pkt['fullText'] and 'STRUCTURED' in pkt['fullText'])
 check('model limit explicit',pkt['modelLimited'] and len(pkt['text'])<8200 and 'END' not in pkt['text'])
 # Test actual main send/API tool loop with mocks and no paid model / MCP calls.
 p.evaluate("""()=>{window._origCall=pchatCompletionFull;window._origRpc=pmcpRpc;window._origTools=pmcpEnabledTools;window._mockRequests=[];apiKey='MOCK_ONLY';pmcpEnabledTools=()=>[{name:'qa_docs',_serverId:'qa',_toolName:'docs',_serverName:'QA',_permission:'readonly',inputSchema:{type:'object'}}];pchatCompletionFull=async(ms)=>{_mockRequests.push(JSON.parse(JSON.stringify(ms)));return _mockRequests.length===1?{text:'',toolCalls:[{id:'mock_call',name:'qa_docs',args:{query:'SECRET_ARGUMENT'}}]}:{text:'Mock answer',toolCalls:[]}};pmcpRpc=async()=>({content:[{type:'text',text:'MODEL_MOCK_RESULT '+ 'x'.repeat(9000)+'TAIL_SENTINEL'}]});window._mockAnchor='mock_user';messages.push({id:_mockAnchor,role:'user',text:'mock ask',time:Date.now()});renderMessages(true,{latest:true});}""")
 p.evaluate("async()=>{window._mockReply=await callDeepSeek('mock ask',()=>{}, {topic:currentTopic(),excludeIds:[_mockAnchor],mcpHistoryAnchor:_mockAnchor})}")
 check('real call loop returns answer',p.evaluate('()=>_mockReply==="Mock answer" && _mockRequests.length===2'))
 check('actual outgoing mock model result capped and no history duplicates',p.evaluate('()=>{let tool=_mockRequests[1].find(m=>m.role==="tool");return tool.content.includes("MODEL_MOCK_RESULT")&&!tool.content.includes("TAIL_SENTINEL")&&tool.content.length<8200}'))
 check('actual loop retains tail but not request args',p.evaluate('()=>{let r=pmcpHistory().find(x=>x.anchor===_mockAnchor);return r.detail.endsWith("TAIL_SENTINEL")&&!JSON.stringify(r).includes("SECRET_ARGUMENT")&&r.state==="done"}'))
 p.evaluate('()=>{pchatCompletionFull=_origCall;pmcpRpc=_origRpc;pmcpEnabledTools=_origTools}')
 check('context compression keeps protocol chain intact',p.evaluate("""()=>{let old=[{role:'system',content:'system'}];for(let i=0;i<50;i++)old.push({role:i%2?'assistant':'user',content:'old '.repeat(1000)});let chain=[{role:'user',content:'current question'},{role:'assistant',content:'',toolCalls:[{id:'a',name:'qa_docs',args:{}},{id:'b',name:'qa_docs',args:{}}]},{role:'tool',toolCallId:'a',name:'qa_docs',content:'A'.repeat(8000)},{role:'tool',toolCallId:'b',name:'qa_docs',content:'B'.repeat(8000)},{role:'assistant',content:'',toolCalls:[{id:'c',name:'qa_docs',args:{}}]},{role:'tool',toolCallId:'c',name:'qa_docs',content:'C'.repeat(8000)}];let result=phard.compressMessages(old.concat(chain),24000);return result.length<old.length+chain.length&&JSON.stringify(result.slice(-chain.length))===JSON.stringify(chain)}"""))
 # Import/export via UI
 p.evaluate("()=>{pcloseApp();popenApp('paMcp');prMcpManager('qa');PI18n.setLanguage('en')}")
 p.locator('#paMcp.show').wait_for(timeout=8000)
 exp=p.evaluate('()=>pmcpExportPack()')
 check('export strips keys headers query and fragment',exp=={'format':'p-ent-phone-mcp','version':1,'servers':[{'name':'QA','url':'https://example.invalid/mcp'}]})
 p.locator('[data-pmcp-server=qa] [data-pmcp-panel=tools]').click()
 desc=p.locator('.pmcp-tool-description').first
 check('expand button shown', 'Expand description' in desc.locator('summary').inner_text())
 desc.locator('summary').click();check('collapse button shown','Collapse description' in desc.locator('summary').inner_text());desc.locator('summary').click()
 with p.expect_download() as dl:p.get_by_role('button',name='Export servers',exact=True).click()
 actual=json.loads(Path(dl.value.path()).read_text());check('export file actually downloaded',actual==exp)
 p.on('dialog',lambda d:d.accept())
 cfg={'format':'p-ent-phone-mcp','version':1,'servers':[{'name':'new','url':'https://example.invalid/other','apiKey':'INJECTED','enabled':True}]}
 p.locator('#pmcpImportFile').set_input_files({'name':'servers.json','mimeType':'application/json','buffer':json.dumps(cfg).encode()});p.wait_for_timeout(500)
 check('import adds disabled server without credential or tool activation',p.evaluate('()=>pmcpState.servers.length===2&&pmcpState.servers[1].enabled===false&&pmcpState.servers[1].apiKey===""&&pmcpState.servers[1].tools.length===0'))
 p.locator('#pmcpImportFile').set_input_files({'name':'servers.json','mimeType':'application/json','buffer':json.dumps(cfg).encode()});p.wait_for_timeout(350)
 check('duplicate import does not overwrite',p.evaluate('()=>pmcpState.servers.length===2'))
 bad={'format':'p-ent-phone-mcp','version':1,'servers':[{'name':'bad','url':'file:///tmp/secret'}]}
 p.locator('#pmcpImportFile').set_input_files({'name':'bad.json','mimeType':'application/json','buffer':json.dumps(bad).encode()});p.wait_for_timeout(350)
 check('invalid URL rejection no partial changes',p.evaluate('()=>pmcpState.servers.length===2'))
 p.evaluate('()=>{let list=[];for(let i=0;i<60;i++)list.push({id:"i"+i,anchor:"qa_msg",agent:"a",room:"r",detail:"x".repeat(33000),state:"done"});pmcpHistorySave(list)}')
 check('history max 50 and bounded aggregate',p.evaluate('()=>{let a=pmcpHistory();return a.length===50&&a[0].id==="i10"&&a.every(r=>r.detail.length<=32000)&&a.reduce((n,r)=>n+r.detail.length,0)<=256000&&a.some(r=>r.evicted)}'))
 check('history not imported via whole backup',p.evaluate('()=>!_prestoreLsKeyOk("pent_mcp_history_v1")'))
 check('key vault backup strip drops local history',p.evaluate('()=>!PKeyVault.stripBackupSecrets({ls:{pent_mcp_history_v1:"private"},idb:{}}).data.ls.pent_mcp_history_v1'))
 p.get_by_role('button',name='Clear chat call history',exact=True).click();check('clear history persists without affecting configs',p.evaluate('()=>pmcpHistory().length===0&&pmcpState.servers.length===2'))
 p.screenshot(path=str(OUT/'config.jpg'),type='jpeg',quality=80)
 c.close();b.close()
(OUT/'results.json').write_text(json.dumps({'cases':cases,'errors':errors},ensure_ascii=False,indent=2))
print('TOTAL',sum(x['ok'] for x in cases),len(cases),'ERRORS',errors,flush=True)
assert all(x['ok'] for x in cases) and not errors
