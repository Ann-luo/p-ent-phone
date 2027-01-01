
function pfolderOpen(fid){var folders=[];try{folders=JSON.parse(PStore.ls.getRaw('pent_folders')||'[]')}catch(e){}var fld=null;for(var i=0;i<folders.length;i++){if(folders[i].id===fid){fld=folders[i];break}}if(!fld)return;var ov=document.createElement('div');ov.style.cssText='position:fixed;inset:0;z-index:999998;background:rgba(0,0,0,.96);display:flex;flex-direction:column';var hd=document.createElement('div');hd.style.cssText='display:flex;align-items:center;padding:12px 16px;gap:12px;border-bottom:1px solid rgba(255,255,255,.1)';hd.innerHTML='<span onclick="this.parentElement.parentElement.remove()" style="cursor:pointer;color:#fff;font-size:22px">‹</span><span style="color:#fff;font-size:16px;flex:1">📁 '+fld.name+'</span><span onclick="this.parentElement.parentElement.remove();pfolderDelete(\''+fid+'\')" style="cursor:pointer;color:#ff3b30;font-size:14px">🗑️ 删除</span>';var body=document.createElement('div');body.style.cssText='flex:1;overflow-y:auto;padding:16px;display:grid;grid-template-columns:repeat(4,1fr);gap:14px;align-content:start';var apps=fld.appIds.map(function(id){return PAPPS.find(function(x){return x.id===id})}).filter(Boolean);if(!apps.length){body.innerHTML="<div style=\"color:#888;text-align:center;padding:40px;grid-column:1/-1\"><!--pi:f92a9df7c40175-->文件夹是空的<!--/pi--><br><span style=\"font-size:12px\"><!--pi:2145d546a3af4c-->长按下方App可移入<!--/pi--></span></div>"}else{for(var j=0;j<apps.length;j++){(function(app){var d=document.createElement('div');d.style.cssText='display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer;padding:8px 4px;border-radius:16px';d.setAttribute('data-app',app.id);d.innerHTML='<div style="width:56px;height:56px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:30px;background:rgba(255,255,255,.15)">'+app.icon+'</div><div style="font-size:11px;color:#fff;text-align:center">'+app.label+"</div><div style=\"font-size:10px;color:#4da3ff\"><!--pi:aba6d1147a6204-->长按移出<!--/pi--></div>";var lpTimer=null;d.addEventListener('touchstart',function(ev){ev.stopPropagation();clearTimeout(lpTimer);lpTimer=setTimeout(function(){pfolderMenu(app.id);ov.remove()},500)},{passive:true});d.addEventListener('mousedown',function(ev){ev.stopPropagation();clearTimeout(lpTimer);lpTimer=setTimeout(function(){pfolderMenu(app.id);ov.remove()},500)});d.addEventListener('touchend',function(){clearTimeout(lpTimer)},{passive:true});d.addEventListener('mouseup',function(){clearTimeout(lpTimer)});d.onclick=function(){popenApp(app.id);ov.remove()};body.appendChild(d)})(apps[j])}}ov.appendChild(hd);ov.appendChild(body);document.body.appendChild(ov)}
function pfolderDelete(fid){if(!confirm(PI18n.t("fc41eeb153dd21")))return;var folders=[];try{folders=JSON.parse(PStore.ls.getRaw('pent_folders')||'[]')}catch(e){}folders=folders.filter(function(f){return f.id!==fid});PStore.ls.setRaw('pent_folders',JSON.stringify(folders));prenderDT();pnotify({title:PI18n.t("6c52447718a705"),text:PI18n.t("31543b968fc8a5"),icon:'🗑️'})}
function pdetachLongPress(){
  if(document._pfBound)return;document._pfBound=true;
  var press=null,suppressUntil=0,holdApp=null;
  function cancel(){if(press){clearTimeout(press.timer);press=null}}
  function down(e){
    if(_plsLocked||!e.isPrimary||e.button!==0||!e.target.closest)return;
    var root=e.target.closest('#pdt.show');if(!root||e.target.closest('.pdock,.pdt-editbar,.pdt-block-tools,.pdt-searchres,input,textarea,select,a'))return;
    var app=e.target.closest('.pdt-page .papp'),card=e.target.closest('.pcherry-card'),block=e.target.closest('.pdt-block');
    if(_pEditMode&&!app)return;
    if(e.target.closest('button')&&!app&&!card&&!block)return;
    cancel();
    var p={id:e.pointerId,x:e.clientX,y:e.clientY,app:app,card:card,block:block,editing:_pEditMode};press=p;
    p.timer=setTimeout(function(){
      if(press!==p||_plsLocked||!root.classList.contains('show'))return;
      p.fired=true;suppressUntil=Date.now()+1500;
      if(!p.editing){
        pdtEnterEdit();
        if(p.app&&typeof window.pdtArmDrag==='function')window.pdtArmDrag(p.app,p.id,p.x,p.y);
        if(p.card&&typeof pHomeOpenAdjust==='function')pHomeOpenAdjust(p.card);
      }else if(p.app){
        var id=p.app.getAttribute('data-id');
        if(id&&id.indexOf('fld_')!==0&&PAPPS.some(function(a){return a.id===id}))pfolderMenu(id);
      }
    },p.editing?650:480);
  }
  function move(e){if(press&&press.id===e.pointerId&&(Math.abs(e.clientX-press.x)>12||Math.abs(e.clientY-press.y)>12))cancel()}
  function up(e){if(press&&press.id===e.pointerId){if(press.fired)suppressUntil=Date.now()+450;cancel()}}
  document.addEventListener('pointerdown',down,{passive:true});
  document.addEventListener('pointermove',move,{passive:true});
  document.addEventListener('pointerup',up,{passive:true});
  document.addEventListener('pointercancel',up,{passive:true});
  document.addEventListener('visibilitychange',function(){if(document.hidden)cancel()});
  document.addEventListener('contextmenu',function(e){if(e.target.closest&&e.target.closest('#pdt')&&!e.target.closest('input,textarea,select'))e.preventDefault()});
  document.addEventListener('click',function(e){
    if(!e.target.closest||!e.target.closest('#pdt'))return;
    if(Date.now()<suppressUntil||_pdtJustDragged){e.preventDefault();e.stopImmediatePropagation();return}
    if(!_pEditMode)return;
    var app=e.target.closest('.pdt-page .papp');
    if(app&&!app.classList.contains('pcherry-slot')){var id=app.dataset.id;if(id&&id.indexOf('fld_')!==0){e.preventDefault();e.stopImmediatePropagation();pfolderMenu(id)}return}
    var card=e.target.closest('.pcherry-card');
    if(card&&!e.target.closest('input,textarea,select,button')&&typeof pHomeOpenAdjust==='function'){e.preventDefault();e.stopImmediatePropagation();pHomeOpenAdjust(card)}
  },true);
}





/* 首次运行时 registry 模块先加载，本函数在第二分片才可见，必须在此处绑定。 */
pdetachLongPress();

function pstoreClick(id,label){var r=[];try{r=JSON.parse(PStore.ls.getRaw('pent_removed')||'[]')}catch(e){}if(r.indexOf(id)>=0)preinstallApp(id);else premoveConfirm(id,label)}
function premoveConfirm(id,label){var prot=['phone','paStore','paSettings','paNotify','camera','paMemory','paWorldbook','paMcp'];if(prot.indexOf(id)>=0){pnotify({title:PI18n.t("8200c383b46617"),text:label+PI18n.t("9f949653cb7bfa"),icon:'🔒'});return}if(confirm(PI18n.t("6fa91af954cdf2")+label+PI18n.t("91bdf05c90162c"))){var r=[];try{r=JSON.parse(PStore.ls.getRaw('pent_removed')||'[]')}catch(e){}if(r.indexOf(id)<0)r.push(id);PStore.ls.setRaw('pent_removed',JSON.stringify(r));prenderDT();if(typeof prStore==='function')prStore();pnotify({title:PI18n.t("077a6d37719a0e"),text:label,icon:'🗑️'})}}function preinstallApp(id){var r=[];try{r=JSON.parse(PStore.ls.getRaw('pent_removed')||'[]')}catch(e){}r=r.filter(function(x){return x!==id});PStore.ls.setRaw('pent_removed',JSON.stringify(r));prenderDT();var a=PAPPS.find(function(x){return x.id===id});pnotify({title:PI18n.t("a8b6c39dcabfc1"),text:a?a.label:id,icon:'📥'});if(typeof prStore==='function')prStore()}
var _pcurApp=null;
function popenApp(id){if(window.pwlIsLocked&&window.pwlIsLocked()){if(window.pwlOpenTarget)window.pwlOpenTarget(id);return}if(_plsLocked){window._pPendingAfterDesktop=id;return}if(typeof PLazy!=='undefined'&&PLazy.needsLoad(id)){PLazy.loadApp(id).then(function(){_popenAppNow(id)}).catch(function(e){if(typeof pnotify==='function')pnotify({title:PI18n.t("24343a2096988d"),text:e.message,icon:'⚠️'})});return}_popenAppNow(id)}
function _popenAppNow(id){if(_pcurApp==='paSettings'&&id!=='paSettings'&&typeof pSettingsClearSubpage==='function')pSettingsClearSubpage();if(_pcurApp==='phone'&&id!=='phone'){try{if(typeof lockArm==='function')lockArm()}catch(e){}}if(_pcurApp==='paReverse'&&id!=='paReverse'&&typeof window.prevRelock==='function')window.prevRelock();var _restorePage=(id==='phone')?(window._pRestorePhonePage||null):null;if(typeof PRouter!=='undefined'&&id!=='camera'&&!(id&&id.indexOf('pgame_')===0))PRouter.go(id==='phone'?'phone:'+(_restorePage||'chat'):'app:'+id);if(id==='phone'){if(typeof lockConfig!=='undefined'&&lockConfig.enabled&&typeof lockActive!=='undefined'&&!lockActive&&typeof lockNow==='function'&&lockNow()){_pcurApp='phone'}else{_pcurApp='phone';_pdt.classList.remove('show');document.querySelectorAll('.pent-app.show').forEach(function(p){p.classList.remove('show')});try{var _pm=document.getElementById('messages');if(_pm)_pm.classList.add('pent-positioning')}catch(e){}document.getElementById('app').classList.add('pent-show');document.getElementById('pnavbar').classList.remove('show');if(typeof phealChatPage==='function')phealChatPage(_restorePage||'chat');if(typeof lockActive!=='undefined'&&lockActive){/* 聊天锁还挡着:保留待恢复子页,unlockScreen 解锁后恢复 */}else{window._pRestorePhonePage=null;if(_restorePage&&_restorePage!=='chat'&&typeof switchPage==='function')switchPage(_restorePage);else if(typeof renderPageChat==='function')renderPageChat()}}}else if(id==='camera'){pcam()}else if(id&&id.indexOf('pgame_')===0){popenGame(id)}else{_pcurApp=id;_pdt.classList.remove('show');document.querySelectorAll('.pent-app.show').forEach(function(p){if(p.id!==id)p.classList.remove('show')});var _appEl=document.getElementById('app');if(_appEl)_appEl.classList.remove('pent-show');document.getElementById(id&&id.indexOf('pcustom_')===0?'paCustom':id).classList.add('show');document.getElementById('pnavbar').classList.add('show');if(id==='paPhotos')prPhotos();else if(id==='paFiles')prFiles();else if(id==='paMusic')prMusic();else if(id==='paMemo')prMemo();else if(id==='paCalendar')prCal();else if(id==='paClock')prClock();else if(id==='paCalc')prCalc();else if(id==='paWeather')prWeather();else if(id==='paNotify')prNotify();else if(id==='paSettings')prSettings();else if(id==='paStore')prStore();else if(id==='paDialer')prDialer();else if(id==='paMessages')prMessages();else if(id==='paGames')prGames();else if(id==='paCheck')prCheck();else if(id==='paReverse')prReverse();else if(id==='paForum')prForum();else if(id==='paMaps')prMaps();else if(id==='paMemory')prMemoryManager();else if(id==='paCottage')prCottage();else if(id==='paPet')prPet();else if(id==='paSurprise')prSurprise();else if(id==='paGroup')prGroup();else if(id==='paWorldbook')prWorldbook();else if(id==='paCardShop')prCardShop();else if(id==='paGuide')prGuide();else if(id==='paMcp')pmcpOpenManager();else if(id==='paCustom')prCustom();else if(id&&id.indexOf('pcustom_')===0)prCustomApp(id.slice(8))}}
function pcloseApp(){if(_pcurApp==='paSettings'&&typeof pSettingsBackFromHelp==='function'&&pSettingsBackFromHelp())return;if(_pcurApp==='paReverse'&&typeof window.prevRelock==='function')window.prevRelock();if(typeof PRouter!=='undefined')PRouter.go('desktop');if(_pcurApp==='phone'){try{if(typeof lockNow==='function')lockNow()}catch(e){}_pcurApp=null;document.getElementById('app').classList.remove('pent-show');document.getElementById('pnavbar').classList.remove('show');_pdt.classList.add('show')}else{_pcurApp=null;document.querySelectorAll('.pent-app.show').forEach(function(p){p.classList.remove('show')});_pdt.classList.add('show');document.getElementById('pnavbar').classList.remove('show')}}
function _pgoHome(){if(typeof pSettingsClearSubpage==='function')pSettingsClearSubpage();if(typeof window.prevRelock==='function')window.prevRelock();try{if(typeof lockArm==='function')lockArm()}catch(e){}if(typeof PRouter!=='undefined')PRouter.go('desktop');_pcurApp=null;document.getElementById('app').classList.remove('pent-show');document.getElementById('pnavbar').classList.remove('show');_pdt.classList.add('show');document.querySelectorAll('.pent-app.show').forEach(function(p){p.classList.remove('show')})}
// 聊天页返回桌面改走标题栏左上角 ‹（index.html .chat-header .back → _pgoHome），不再用悬浮小屋钮
// Notifications

var _psy=0;document.addEventListener('touchstart',function(e){_psy=e.touches[0].clientY});document.addEventListener('touchmove',function(e){if(e.touches[0].clientY-_psy>60&&e.touches[0].clientY<40&&!_plsLocked){pshowNC();_psy=9999}});
// 锁屏/进桌面不再弹欢迎通知（安染：扔掉）
// Camera























async function pdtUpdateWidgets(){try{if(typeof pcherryRefreshDesktop==='function')pcherryRefreshDesktop();var n=new Date();var h=n.getHours().toString().padStart(2,'0');var m=n.getMinutes().toString().padStart(2,'0');var te=document.getElementById('pdtwtime');var _ts=h+':'+m;if(te&&te.textContent!==_ts)te.textContent=_ts;var de=document.getElementById('pdtwdate');if(de){var dw=['SUNDAY','MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'];var dm=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];var _ds=dw[n.getDay()]+'<br><b>'+n.getDate()+'</b> '+dm[n.getMonth()];if(de._pdtV!==_ds){de._pdtV=_ds;de.innerHTML=_ds}}var ge=document.getElementById('pdtwgreet');if(ge){var hh=n.getHours();var _gs=hh<5?'GOOD NIGHT':hh<12?'GOOD MORNING':hh<18?'GOOD AFTERNOON':'GOOD EVENING';if(ge.textContent!==_gs)ge.textContent=_gs}var ye=document.getElementById('pdtwyear');if(ye&&ye.textContent!=n.getFullYear())ye.textContent=n.getFullYear();var we=document.getElementById('pdtwweather');if(we&&typeof pgetWeather==='function'){var _snap=(typeof pwxSnapshot==='function')?pwxSnapshot():null;var w2=pgetWeather();var _wIcon=w2.icon,_wTemp=w2.high+'°',_wTitle='虚拟天气';if(_snap&&_snap.real){if(_snap.ctx&&!_snap.expired){_wIcon='🌤️';_wTemp=_snap.ctx.temp+'°';_wTitle=PI18n.s('真实天气 · ')+(_snap.ctx.area||_snap.city||PI18n.s('当地'))+' · '+pwxDisplayDesc(_snap.ctx)}else{_wIcon='🌤️';_wTemp='—°';_wTitle=PI18n.s('真实天气获取中');if(typeof pwxRefreshSilent==='function')pwxRefreshSilent()}}var _ws='<div class="pdt-w-icon">'+_wIcon+'</div><div class="pdt-w-temp">'+_wTemp+'</div>';if(we._pdtV!==_ws){we._pdtV=_ws;we.innerHTML=_ws}we.title=_wTitle}var ce=document.getElementById('pdtwcal');if(ce){var ds2=['日','一','二','三','四','五','六'];var _cs='<div class="pdt-w-caldate">'+(n.getMonth()+1)+PI18n.t("1625179badc027")+n.getDate()+"<!--pi:85217f7aff7784-->日<!--/pi--></div><div class=\"pdt-w-calweek\"><!--pi:5c553ec3f6db54-->周<!--/pi-->"+(PI18n.lang()==='en'?PI18n.date(n,{weekday:'short'}):ds2[n.getDay()])+'</div>';if(ce._pdtV!==_cs){ce._pdtV=_cs;ce.innerHTML=_cs}}var tod=document.getElementById('pdtwtodo');if(tod){var tcount=0;try{var trk='room_'+activeAgentId+'_'+activeRoomId;var trd=await idbGet(trk);if(trd&&trd.todos){tcount=trd.todos.filter(function(t){return !t.done}).length}}catch(e){}var _tos='<div class="pdt-w-todocount">'+tcount+"</div><div class=\"pdt-w-todolabel\"><!--pi:52fdbbaeda4c94-->待办<!--/pi--></div>";if(tod._pdtV!==_tos){tod._pdtV=_tos;tod.innerHTML=_tos}}var _md=document.getElementById('pdtmiddate');if(_md){var _dw=['日','一','二','三','四','五','六'];var _qs=['慢慢来，也是一种前进。','把今天过好，就是很好的计划。','先完成，再完美。','休息一下，也没关系。','小步子，也能走很远。','好奇心是最好的导航。','愿今天有好消息。'];var _mv=(n.getMonth()+1)+'月'+n.getDate()+'日 · 周'+_dw[n.getDay()]+'|'+_qs[n.getDay()]+'|'+((typeof pmottoGet==='function')?pmottoGet():'')+'|'+(typeof tcount==='number'?tcount:0)+'|'+((typeof trd!=='undefined'&&trd&&trd.memoryStore)?trd.memoryStore.length:0);if(_md._pdtV!==_mv){_md._pdtV=_mv;_md.textContent=(n.getMonth()+1)+PI18n.t("1625179badc027")+n.getDate()+PI18n.t("7b14191b8eeeb6")+_dw[n.getDay()];var _mq=document.getElementById('pdtmidquote');if(_mq)_mq.textContent=(typeof pmottoGet==='function'&&pmottoGet())?pmottoGet():((typeof pannText==='function'&&pannText())?pannText():_qs[n.getDay()]);var _ms=document.getElementById('pdtmidsum');if(_ms){var _mm=(typeof trd!=='undefined'&&trd&&trd.memoryStore)?trd.memoryStore.length:0;_ms.textContent=PI18n.t("930579fb3d5ebe")+(typeof tcount==='number'?tcount:0)+(_mm?PI18n.t("f8ab5da2ca5d26")+_mm:'')}}}}catch(e){}}
function popenTodo(){if(typeof PRouter!=='undefined')PRouter.go('phone:todo');if(typeof lockConfig!=='undefined'&&lockConfig.enabled&&typeof lockActive!=='undefined'&&!lockActive&&typeof lockNow==='function'&&lockNow()){return}_pdt.classList.remove('show');document.getElementById('app').classList.add('pent-show');document.getElementById('pnavbar').classList.remove('show');if(typeof phealChatPage==='function')phealChatPage('todo');if(typeof switchPage==='function')setTimeout(function(){switchPage('todo')},100)}
function _psearchAgents(){
  // 桌面搜索每次合并内存 agents 与持久化 pent_agents_list：新增/导入角色后
  // 即使内存列表被旧快照覆盖或还没刷新，也能搜到；同 id 以内存版为准。
  var byId={}, out=[];
  function add(list){
    (Array.isArray(list)?list:[]).forEach(function(ag){
      if(!ag||ag.id==null||!String(ag.name||'').trim())return;
      var id=String(ag.id);
      if(byId[id])return;
      byId[id]=1;out.push(ag);
    });
  }
  try{add(typeof agents!=='undefined'?agents:[])}catch(e){}
  try{add(PStore.ls.getJSON('pent_agents_list',[]))}catch(e){}
  return out;
}
function _psearchNorm(t){return String(t==null?'':t).trim().toLowerCase().replace(/\s+/g,'')}
function psearch(q){var res=document.getElementById('pdtsearchres');if(!res)return;var raw=(q||'').trim();q=_psearchNorm(raw);if(!q){res.innerHTML='';res.style.display='none';return}var appResults=[],agentResults=[];for(var i=0;i<PAPPS.length;i++){var a=PAPPS[i];if(_psearchNorm(a.label).indexOf(q)>=0||_psearchNorm(a.id).indexOf(q)>=0||(a.id==='phone'&&'聊天phone'.indexOf(q)>=0)||(a.id==='paDialer'&&'电话dialer'.indexOf(q)>=0))appResults.push({type:'app',icon:a.icon,label:a.label,id:a.id})}var _ags=_psearchAgents();for(var f=0;f<_ags.length;f++){var ag=_ags[f];var nm=String(ag.name||'').trim();if(_psearchNorm(nm).indexOf(q)>=0)agentResults.push({type:'agent',icon:ag.avatar||'🤖',label:nm+' · 聊天',id:String(ag.id)})}
  // 联系人优先且单独留名额，避免 App 结果把新增角色挤出前 20 条
  var results=agentResults.concat(appResults);var h='';for(var j=0;j<results.length&&j<20;j++){var r=results[j];h+='<div data-type="'+psmsEsc(r.type)+'" data-id="'+psmsEsc(r.id)+'" onclick="psearchGo(this)"><span style="font-size:22px">'+(r.type==='agent'?pavatarHTML(r.icon,'🤖',22):r.icon)+'</span><span style="flex:1">'+psmsEsc(r.label)+'</span><span style="font-size:11px;color:#888">'+(r.type==='app'?'App':r.type==='agent'?PI18n.t("3303b56982a00f"):'')+'</span></div>'}if(!h)h+="<div style=\"color:#888;text-align:center;padding:16px\"><!--pi:f1c9cc430f6e67-->无结果<!--/pi--></div>";res.innerHTML=h;res.style.display='block'}
function psearchGo(el){var t=el.getAttribute('data-type');var id=el.getAttribute('data-id');var res=document.getElementById('pdtsearchres');res.innerHTML='';res.style.display='none';var inp=document.getElementById('pdtsearchInp');if(inp)inp.value='';if(t==='app'){popenApp(id)}else if(t==='agent'){popenApp('phone');setTimeout(function(){if(typeof switchAgent==='function')switchAgent(id)},150)}}
document.addEventListener('click',function(e){var res=document.getElementById('pdtsearchres');var inp=document.getElementById('pdtsearchInp');if(res&&inp&&e.target!==res&&!res.contains(e.target)&&e.target!==inp){res.style.display='none'}})


setTimeout(function(){if(typeof pnoteLoad==='function')pnoteLoad()},300);

;



// ===== 数据备份导出/导入 =====
// 导出前 flush 待落盘保存；备份含密钥时明确警告。
// 导入：大小/条数上限 + 键白名单 + schema 清洗 + IDB 单事务原子写 +
// LS 失败回滚（连同 IDB 一起恢复旧值），校验不过整份拒绝、不写一半。
var _pbackupBusy = false;
function _pbackupSecrets(data) {
  var found = [];
  try {
    var gs = data && data.idb && data.idb.global_settings;
    if (gs && typeof gs === 'object') {
      var hasKey = !!gs.apiKey ||
        (Array.isArray(gs.providerConfigs) && gs.providerConfigs.some(function (c) { return c && c.apiKey; })) ||
        (Array.isArray(gs.channels) && gs.channels.some(function (c) { return c && c.apiKey; })) ||
        (Array.isArray(gs.providers) && gs.providers.some(function (c) { return c && c.apiKey; }));
      if (hasKey) found.push('AI 渠道 API Key');
    }
    var lc = data && data.idb && data.idb.lock_config;
    if (lc && lc.pin) found.push('锁屏 PIN');
    // AI 小手机偷图/时光胶囊信件也是私人内容，导出前一并提醒
    var hasPrivate = Object.keys(data && data.idb || {}).some(function (k) {
      var v = data.idb[k];
      return k.indexOf('pent_revphone_') === 0 && v && Array.isArray(v.stolenPhotos) && v.stolenPhotos.length;
    }) || Object.keys(data && data.ls || {}).some(function (k) {
      return k.indexOf('pent_life_') === 0 && /capsules/.test(String(data.ls[k])) &&
        String(data.ls[k]).indexOf('userLetter') !== -1;
    });
    if (hasPrivate) found.push('AI 小手机偷图/时光胶囊信件等私人内容');
    var vecRaw = data && data.ls && data.ls.pent_memvec_cfg;
    if (typeof vecRaw === 'string' && /"key"\s*:\s*"[^"]+"/.test(vecRaw)) found.push('向量检索 embedding Key');
    var mcpRaw = data && data.ls && data.ls.pent_mcp_v1;
    if (typeof mcpRaw === 'string' && /"apiKey"\s*:\s*"[^"]+"/.test(mcpRaw)) found.push('MCP 服务器密钥');
    else if (typeof mcpRaw === 'string' && /authorization/i.test(mcpRaw)) found.push('MCP 请求头（含可能的密钥）');
  } catch (e) {}
  return found;
}
async function pbackup() {
  if (_pbackupBusy) { pnotify({ title: PI18n.t("dae1cbb04d8493"), icon: '💾' }); return; }
  _pbackupBusy = true;
  try {
    pnotify({ title: PI18n.t("54b9cbce24b79d"), icon: '💾' });
    // 先把待落盘的保存等完，备份才包含最新消息/设置
    var flushWarn = '';
    if (typeof flushSaves === 'function') {
      try { await flushSaves(); }
      catch (e) { flushWarn = '（最新保存未完成，备份可能不是最新）'; }
    }
    var data = { v: 3, ls: {}, idb: {}, t: Date.now() };
    var _pref = ['pent_', 'bles_', 'agent_', 'rooms_'];
    PStore.ls.keys().forEach(function (k) {
      // AI 小手机密码不进备份（它自己设的，换机后重新设），避免明文/混淆串外流
      if (k.indexOf('pent_aiphone_lock_') === 0 || k==='pent_mcp_history_v1') return;
      if (k.indexOf('pent_memvec_') === 0 && k !== 'pent_memvec_cfg') return; // 向量缓存可重建，不进备份撑体积
      if (_pref.some(function (x) { return k.indexOf(x) === 0; }) && k !== 'pent_wp' && k !== 'pent_ls_wp') {
        var v = PStore.ls.getRaw(k);
        if (v !== null) data.ls[k] = v;
      }
    });
    var skipped = [];
    var all = await PStore.idb.all();
    for (var j = 0; j < all.length; j++) {
      if (all[j] && all[j].key) {
        var dk = all[j].key;
        if (dk === 'pent_photos' || dk === 'pent_files' || dk === 'pent_music') {
          data.idb[dk] = { _skip: true, count: Array.isArray(all[j].value) ? all[j].value.length : 0 };
          skipped.push(dk);
        } else if (dk.indexOf('pent_revphone_') === 0 && all[j].value && all[j].value.lock) {
          var _cp = Object.assign({}, all[j].value);
          _cp.lock = Object.assign({}, _cp.lock);
          delete _cp.lock.pin; delete _cp.lock.hint;
          data.idb[dk] = _cp;
        } else {
          data.idb[dk] = all[j].value;
        }
      }
    }
    // 第5+6步: 备份一律不带 Key(渠道/MCP/向量/生图/语音), 先剥再盖校验和
    var _stripped = [];
    if (typeof PKeyVault !== 'undefined' && PKeyVault.stripBackupSecrets) {
      var _sr = PKeyVault.stripBackupSecrets(data);
      data = _sr.data; _stripped = _sr.stripped;
    }
    if (typeof phard !== 'undefined') phard.stampBackup(data);
    var secrets = _pbackupSecrets(data);
    if (secrets.length && !confirm(
      PI18n.t("9125388ad2eac6") + secrets.join('、') + '\n\n' +
      PI18n.t("f4a27512ed5018"))) {
      pnotify({ title: PI18n.t("7b376795bbcabb"), icon: '💾' });
      return;
    }
    // 第5步: 可选密码加密。留空=普通备份兼容旧版; 设了密码忘了找不回来。
    var _pw = prompt(
      PI18n.t("ed198405f038d9") +
      PI18n.t("582419e78c627b") +
      PI18n.t("b8848676c38c75") +
      PI18n.t("f1a3f955f36102") +
      PI18n.t("8a924df673ff39"), '');
    if (_pw === null) { pnotify({ title: PI18n.t("7b376795bbcabb"), icon: '💾' }); return; }
    var json, fname;
    if (_pw) {
      var _pw2 = prompt(PI18n.t("7bdf5791bc1695"), '');
      if (_pw2 === null) { pnotify({ title: PI18n.t("7b376795bbcabb"), icon: '💾' }); return; }
      if (_pw2 !== _pw) {
        pnotify({ title: PI18n.t("98e42a0d138d6d"), text: PI18n.t("f0d9f2bc327804"), icon: '⚠️' });
        return;
      }
      if (typeof PKeyVault === 'undefined' || !PKeyVault.cryptoAvailable()) {
        pnotify({ title: PI18n.t("4a26e6182949a1"), text: PI18n.t("81a34a7b7608cc"), icon: '⚠️' });
        return;
      }
      if (JSON.stringify(data).length > 45 * 1024 * 1024) {
        pnotify({ title: PI18n.t("f3f3664dc7be5a"), text: PI18n.t("1131d96af68fcd"), icon: '⚠️' });
        return;
      }
      var _enc = await PKeyVault.encryptBackup(data, _pw);
      json = JSON.stringify(_enc);
      fname = 'pent_backup_enc_' + new Date().toISOString().slice(0, 10) + '.json';
    } else {
      json = JSON.stringify(data);
      fname = 'pent_backup_' + new Date().toISOString().slice(0, 10) + '.json';
    }
    var note = (skipped.length ? '（相册/文件/音乐体积大未打包，恢复时不会动它们）' : '') +
      (_pw ? '（已加密，导入要输密码）' : '') +
      (_stripped.length ? '（不含 Key，换机重新填）' : '') + flushWarn;
    var saved = false;
    if (typeof saveFileToDevice === 'function') {
      try { saved = saveFileToDevice(fname, json, 'application/json;charset=utf-8'); } catch (e) { saved = false; }
    }
    if (saved) {
      if (typeof penhMarkBackup === 'function') penhMarkBackup();
      pnotify({ title: PI18n.t("64955e4f951943"), text: fname + note, icon: '💾' });
    } else if (typeof pbackupShare === 'function') {
      pbackupShare(json, fname);
      if (typeof penhMarkBackup === 'function') penhMarkBackup();
    } else {
      pnotify({ title: PI18n.t("a06b45bfd3d49d"), text: PI18n.t("f3fe33ac1bb70b"), icon: '⚠️' });
    }
  } catch (e) {
    pnotify({ title: PI18n.t("a06b45bfd3d49d"), text: (e && e.message) || PI18n.t("13a46616e16fe5"), icon: '⚠️' });
  } finally {
    _pbackupBusy = false;
  }
}

var _prestoreBusy = false;
var _PRESTORE_MAX_FILE = 64 * 1024 * 1024;
function _prestoreLsKeyOk(k) {
  if (k === 'pent_vue_pilot_cfg' || k === 'pent_safe_mode' || k==='pent_mcp_history_v1') return false;
  if (typeof k === 'string' && k.indexOf('pent_aiphone_lock_') === 0) return false;
  if (typeof k === 'string' && k.indexOf('pent_memvec_') === 0 && k !== 'pent_memvec_cfg') return false;
  return typeof k === 'string' && k.length <= 200 &&
    /^(pent_|bles_|agent_|rooms_)/.test(k) &&
    k !== '__proto__' && k !== 'constructor' && k !== 'prototype';
}
function _prestoreIdbKeyOk(k) {
  if (typeof k !== 'string' || k.length > 200) return false;
  if (k === 'pent_photos' || k === 'pent_files' || k === 'pent_music') return false;
  return /^(room_|rooms_|agent_|pent_|bles_|active_room_)/.test(k) ||
    ['active_agent', 'agents_list', 'global_settings', 'user_profile', 'dark_mode',
     'chat_bg', 'lock_config', 'lock_wallpaper', '_migrated'].indexOf(k) !== -1;
}
// 深清洗：去 __proto__/constructor/prototype 键，限深度/条数/字符串长
function _prestoreSanitize(v, depth) {
  if (depth > 24) throw new Error('数据嵌套过深');
  if (v === null || typeof v === 'boolean') return v;
  if (typeof v === 'number') {
    if (!isFinite(v)) throw new Error('数据含无效数字');
    return v;
  }
  if (typeof v === 'string') {
    if (v.length > 12 * 1024 * 1024) throw new Error('单条数据过大');
    return v;
  }
  if (Array.isArray(v)) {
    if (v.length > 200000) throw new Error('数组条目过多');
    return v.map(function (x) { return _prestoreSanitize(x, depth + 1); });
  }
  if (typeof v === 'object') {
    var keys = Object.keys(v);
    if (keys.length > 5000) throw new Error('对象字段过多');
    var out = {};
    keys.forEach(function (k) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
      out[k] = _prestoreSanitize(v[k], depth + 1);
    });
    return out;
  }
  throw new Error('数据含不支持的类型');
}
function _pbackupPrepare(data) {
  // 迁移+校验（不写数据）：导入与恢复演练共用，校验不过整份拒绝。
  var migNotes = [], fromVersion = data && data.v;
  if (typeof phard !== 'undefined') {
    var mig = phard.migrateBackup(data);
    data = mig.data; migNotes = mig.notes; fromVersion = mig.fromVersion;
  } else if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('无效备份文件');
  }
  var lsIn = (data.ls && typeof data.ls === 'object' && !Array.isArray(data.ls)) ? data.ls : null;
  var idbIn = (data.idb && typeof data.idb === 'object' && !Array.isArray(data.idb)) ? data.idb : null;
  if (!lsIn && !idbIn) throw new Error('无效备份文件');
  var lsEntries = [], idbEntries = [], skipped = 0, totalBytes = 0;
  if (lsIn) {
    var lsKeys = Object.keys(lsIn);
    if (lsKeys.length > 2000) throw new Error('设置条目过多');
    lsKeys.forEach(function (k) {
      var v = lsIn[k];
      if (!_prestoreLsKeyOk(k) || typeof v !== 'string' || v.length > 8 * 1024 * 1024) { skipped++; return; }
      totalBytes += v.length;
      lsEntries.push([k, v]);
    });
  }
  if (idbIn) {
    var idbKeys = Object.keys(idbIn);
    if (idbKeys.length > 5000) throw new Error('数据条目过多');
    idbKeys.forEach(function (k) {
      var v = idbIn[k];
      if (v && typeof v === 'object' && v._skip) { skipped++; return; }
      if (!_prestoreIdbKeyOk(k)) { skipped++; return; }
      var clean = _prestoreSanitize(v, 0);
      // AI 小手机内容可导入，但密码绝不随备份进来（防伪造备份塞 pin）
      if (k.indexOf('pent_revphone_') === 0 && clean && typeof clean === 'object') {
        if (clean.lock && typeof clean.lock === 'object') { delete clean.lock.pin; delete clean.lock.hint; }
        if (['moonlight','matcha','pixel','mist','cherry'].indexOf(clean.uiTheme) === -1) delete clean.uiTheme;
        if (clean.wallpaperCustom && (typeof clean.wallpaperCustom !== 'string' ||
            !/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(clean.wallpaperCustom) ||
            clean.wallpaperCustom.length > 2500000))
          delete clean.wallpaperCustom;
      }
      var size = 0;
      try { size = JSON.stringify(clean).length; } catch (e) { throw new Error('数据无法序列化：' + k); }
      if (size > 24 * 1024 * 1024) throw new Error('单项数据过大：' + k);
      totalBytes += size;
      idbEntries.push([k, clean]);
    });
  }
  if (totalBytes > 64 * 1024 * 1024) throw new Error('备份内容过大（上限 64MB）');
  if (!lsEntries.length && !idbEntries.length) throw new Error('备份里没有可导入的数据');
  return { data: data, lsEntries: lsEntries, idbEntries: idbEntries, skipped: skipped,
           totalBytes: totalBytes, migNotes: migNotes, fromVersion: fromVersion };
}
async function _prestoreApply(rawData) {
  var prep = _pbackupPrepare(rawData);
  var data = prep.data, lsEntries = prep.lsEntries, idbEntries = prep.idbEntries, skipped = prep.skipped;
  var secrets = _pbackupSecrets(data);
  var msg = '导入将覆盖当前数据（相册/文件/音乐不受影响）：\n' +
    '· 设置 ' + lsEntries.length + ' 项、数据 ' + idbEntries.length + ' 项' +
    (skipped ? '\n· 跳过 ' + skipped + ' 项（不在白名单/未打包）' : '') +
    (prep.migNotes.length ? '\n· 版本迁移：' + prep.migNotes.join('；') : '') +
    (secrets.length ? '\n· ⚠️ 含敏感信息：' + secrets.join('、') + '，请确认文件来源可信' : '') +
    '\n\n确定继续？';
  if (!confirm(msg)) return { cancelled: true };

  // 导入前先 flush 并停掉在途发送，免得旧状态在导入后又存回去覆盖
  if (typeof flushSaves === 'function') { try { await flushSaves(); } catch (e) {} }
  if (typeof _interruptSending === 'function') { try { _interruptSending(); } catch (e) {} }

  // 快照旧值，任一步失败整份回滚
  var oldIdb = [], newIdbKeys = [];
  for (var i = 0; i < idbEntries.length; i++) {
    var old = await idbGet(idbEntries[i][0]);
    if (old !== undefined) oldIdb.push([idbEntries[i][0], old]);
    else newIdbKeys.push(idbEntries[i][0]);
  }
  var oldLs = lsEntries.map(function (en) { return [en[0], PStore.ls.getRaw(en[0])]; });
  try {
    if (idbEntries.length) {
      if (PStore.idb.putMany) await PStore.idb.putMany(idbEntries);   // 单事务：全进或全不进
      else for (var j = 0; j < idbEntries.length; j++) await idbPut(idbEntries[j][0], idbEntries[j][1]);
    }
    lsEntries.forEach(function (en) { PStore.ls.setRaw(en[0], en[1]); });
  } catch (e) {
    try {
      if (oldIdb.length && PStore.idb.putMany) await PStore.idb.putMany(oldIdb);
      if (newIdbKeys.length && PStore.idb.deleteMany) await PStore.idb.deleteMany(newIdbKeys);
    } catch (e2) {}
    oldLs.forEach(function (en) {
      try {
        if (en[1] === null) PStore.ls.remove(en[0]);
        else PStore.ls.setRaw(en[0], en[1]);
      } catch (e3) {}
    });
    throw new Error('导入写入失败，已回滚到导入前：' + ((e && e.message) || e));
  }
  return { ls: lsEntries.length, idb: idbEntries.length, skipped: skipped };
}
// 恢复演练自检：导出→序列化往返→迁移校验→内存模拟恢复，全程不写真实数据。
async function pbackupDrill() {
  var lines = [];
  try {
    pnotify({ title: PI18n.t("d7c517f9a20676"), icon: '💾' });
    if (typeof flushSaves === 'function') { try { await flushSaves(); } catch (e) {} }
    var data = { v: 3, ls: {}, idb: {}, t: Date.now() };
    var _pref = ['pent_', 'bles_', 'agent_', 'rooms_'];
    PStore.ls.keys().forEach(function (k) {
      if (k.indexOf('pent_aiphone_lock_') === 0 || k==='pent_mcp_history_v1') return;
      if (_pref.some(function (x) { return k.indexOf(x) === 0; }) && k !== 'pent_wp' && k !== 'pent_ls_wp') {
        var v = PStore.ls.getRaw(k);
        if (v !== null) data.ls[k] = v;
      }
    });
    var all = await PStore.idb.all();
    all.forEach(function (row) {
      if (!row || !row.key) return;
      if (row.key === 'pent_photos' || row.key === 'pent_files' || row.key === 'pent_music') {
        data.idb[row.key] = { _skip: true, count: Array.isArray(row.value) ? row.value.length : 0 };
      } else if (row.key.indexOf('pent_revphone_') === 0 && row.value && row.value.lock) {
        var cp = Object.assign({}, row.value);
        cp.lock = Object.assign({}, cp.lock); delete cp.lock.pin; delete cp.lock.hint;
        data.idb[row.key] = cp;
      } else data.idb[row.key] = row.value;
    });
    var _drillStripped = [];
    if (typeof PKeyVault !== 'undefined' && PKeyVault.stripBackupSecrets) {
      var _dsr = PKeyVault.stripBackupSecrets(data);
      data = _dsr.data; _drillStripped = _dsr.stripped;
    }
    if (typeof phard !== 'undefined') phard.stampBackup(data);
    lines.push('① 导出收集：设置 ' + data.counts.ls + ' 项、数据 ' + data.counts.idb + ' 项' +
      (_drillStripped.length ? '（已剥离 Key：' + _drillStripped.join('、') + '）' : '（不含 Key）'));
    var json = JSON.stringify(data);
    lines.push('② 序列化：' + (json.length / 1024).toFixed(0) + ' KB，校验和 ' + data.checksum);
    var parsed = JSON.parse(json);
    var prep = _pbackupPrepare(parsed);
    lines.push('③ 迁移校验：备份 v' + prep.fromVersion + ' → v' + prep.data.v +
      (prep.migNotes.length ? '（' + prep.migNotes.join('；') + '）' : '（无需迁移）'));
    // 内存模拟恢复：写进假存储再读回比对条数，不碰真实数据
    var fakeLs = {}, fakeIdb = {};
    prep.lsEntries.forEach(function (en) { fakeLs[en[0]] = en[1]; });
    prep.idbEntries.forEach(function (en) { fakeIdb[en[0]] = en[1]; });
    var okLs = Object.keys(fakeLs).length === prep.lsEntries.length;
    var okIdb = Object.keys(fakeIdb).length === prep.idbEntries.length;
    lines.push('④ 模拟恢复：设置 ' + prep.lsEntries.length + ' 项' + (okLs ? ' ✓' : ' ✗') +
      '、数据 ' + prep.idbEntries.length + ' 项' + (okIdb ? ' ✓' : ' ✗') +
      (prep.skipped ? '，跳过 ' + prep.skipped + ' 项（相册/文件/音乐未打包，恢复不动它们）' : ''));
    lines.push('⑤ 失败回滚：导入写入失败会整份回滚到导入前（已有机制，演练未触发）');
    var pass = okLs && okIdb;
    if (typeof PKeyVault !== 'undefined' && PKeyVault.cryptoAvailable()) {
      try {
        var _probe = { v: 3, ls: { pent_theme: 'matcha' }, idb: {}, t: Date.now() };
        var _env = await PKeyVault.encryptBackup(_probe, '演练密码-drill');
        var _back = await PKeyVault.decryptBackup(_env, '演练密码-drill');
        var _wrongRejected = false;
        try { await PKeyVault.decryptBackup(_env, '错密码'); }
        catch (e3) { _wrongRejected = true; }
        var _encOk = _back.ls.pent_theme === 'matcha' && _wrongRejected;
        lines.push('⑥ 加密备份：设密码加密→解密还原 ' + (_back.ls.pent_theme === 'matcha' ? '✓' : '✗') +
          '，错密码拒绝 ' + (_wrongRejected ? '✓' : '✗'));
        pass = pass && _encOk;
      } catch (e4) {
        lines.push('⑥ 加密备份：演练失败（' + ((e4 && e4.message) || e4) + '）');
        pass = false;
      }
    } else {
      lines.push('⑥ 加密备份：当前环境不支持 WebCrypto，只能导普通备份');
    }
    alert((pass ? PI18n.t("53b74703bfdc26") : PI18n.t("874e2f0632a9cb")) + lines.join('\n') +
      PI18n.t("6542e9d650eff7"));
    return { pass: pass, lines: lines };
  } catch (e) {
    alert(PI18n.t("50a0125f601842") + ((e && e.message) || e) + '\n\n' + lines.join('\n') +
      PI18n.t("cf0965306a6de2"));
    return { pass: false, lines: lines, error: String((e && e.message) || e) };
  }
}
function prestore() {
  if (_prestoreBusy) { pnotify({ title: PI18n.t("e3a3940bed9a2b"), icon: '📥' }); return; }
  var inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'application/json,.json,text/plain,*/*';
  inp.onchange = function () {
    var f = inp.files && inp.files[0];
    if (!f) return;
    if (f.size > _PRESTORE_MAX_FILE) {
      pnotify({ title: PI18n.t("db2d032b82645f"), text: PI18n.t("cdea44f2dc5d52"), icon: '⚠️' });
      return;
    }
    _prestoreBusy = true;
    var r = new FileReader();
    r.onerror = function () {
      _prestoreBusy = false;
      pnotify({ title: PI18n.t("db2d032b82645f"), text: PI18n.t("03854dd7415aa4"), icon: '⚠️' });
    };
    r.onload = async function (e) {
      try {
        var data = JSON.parse(e.target.result);
        if (typeof PKeyVault !== 'undefined' && PKeyVault.isEncryptedBackup(data)) {
          var _ipw = prompt(PI18n.t("da864f4fe4e65f"), '');
          if (_ipw === null) {
            pnotify({ title: PI18n.t("08d7a98d788a68"), icon: '📥' });
            return;
          }
          data = await PKeyVault.decryptBackup(data, _ipw);
        }
        var res = await _prestoreApply(data);
        if (res.cancelled) {
          pnotify({ title: PI18n.t("08d7a98d788a68"), icon: '📥' });
          return;
        }
        pnotify({
          title: PI18n.t("95a960676fd661"),
          text: PI18n.t("0a6a2ca361d9a8") + res.ls + PI18n.t("4597436ab067d2") + res.idb + PI18n.t("47b97e69478478") +
            (res.skipped ? PI18n.t("af3c221a116ea4") + res.skipped + PI18n.t("f9d529eacdf392") : '') + PI18n.t("b3aff735ff49c2"),
          icon: '✅',
        });
        setTimeout(function () { location.reload(); }, 600);
      } catch (ex) {
        pnotify({ title: PI18n.t("db2d032b82645f"), text: (ex && ex.message) || PI18n.t("13a46616e16fe5"), icon: '⚠️' });
      } finally {
        _prestoreBusy = false;
      }
    };
    r.readAsText(f);
  };
  inp.click();
}