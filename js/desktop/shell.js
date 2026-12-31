// ===== js/desktop/shell.js — 桌面系统/App 注册表/打开 App/短信/统一 API/游戏注册 =====
// 阶段1拆分: 原 index.html 内联脚本第 7176-7354 行, 顺序与全局作用域不变。
// Desktop system
var _pdt=document.createElement('div');_pdt.id='pdt';_pdt.className='pent-dt';
_pdt.innerHTML='<div class="pdt-pages" id="pdtpages"><div class="pdt-page" id="pdtp1"></div><div class="pdt-page" id="pdtp2"></div><div class="pdt-page" id="pdtp3"></div><div class="pdt-page" id="pdtp4"></div></div><div style="text-align:center;color:#fff;font-size:10px" id="pdtdots"></div><div class="pdock" id="pdock"></div><div class="pdt-editbar" id="pdteditbar" aria-hidden="true"><span id="pdteditbtn" onclick="pdtToggleEdit()">✓ 完成</span><span onclick="pdtCycleTheme()">🎨 主题</span><span onclick="ppickWP()">🖼️ 壁纸</span></div>';
document.body.appendChild(_pdt);
// Desktop click-to-unlock lock screen
var _plsLocked=true;
var _pBeforeLock=null; // Track which app was open before lock
var _pBeforeLockPage=null; // 锁前聊天子页(一起听/我的等),解锁恢复原页不跳聊天
function _pcapturePhonePage(){var pages=['chat','moments','diary','timeline','profile','todo','playlist','wallet'];try{if(typeof PRouter!=='undefined'){var r=PRouter.current();if(r&&r.indexOf('phone:')===0&&pages.indexOf(r.slice(6))!==-1)return r.slice(6)}}catch(e){}try{var tab=document.querySelector('.tab-item.active');if(tab&&tab.dataset&&pages.indexOf(tab.dataset.page)!==-1)return tab.dataset.page}catch(e){}try{var map={pageChat:'chat',pageMoments:'moments',pageDiary:'diary',pageTimeline:'timeline',pageProfile:'profile',pageTodo:'todo',pagePlaylist:'playlist',pageWallet:'wallet'};var act=document.querySelector('.page.active');if(act&&map[act.id])return map[act.id]}catch(e){}return 'chat'}
var _plsGen=0; // 解锁动画代次：重新上锁作废旧定时器，免得锁屏闪一下被旧回调藏掉
function plsLockShow(saveState){try{if(_pcurApp==='paSettings'&&typeof pSettingsCaptureView==='function')pSettingsCaptureView()}catch(e){}_plsGen++;var wasLocked=_plsLocked;_plsLocked=true;if(typeof PRouter!=='undefined')PRouter.go('lock');if(!wasLocked){if(saveState===false){_pBeforeLock=null;_pBeforeLockPage=null}else{_pBeforeLock=_pcurApp;_pBeforeLockPage=(_pcurApp==='phone')?_pcapturePhonePage():null}}_pls.classList.remove('unlocking');_pls.classList.remove('pls-hidden');_pls.style.display='flex';_pdt.classList.remove('show');document.querySelectorAll('.pent-app.show').forEach(function(p){p.classList.remove('show')});document.getElementById('pnavbar').classList.remove('show')}
function plsUnlock(){if(!_plsLocked)return;if(window.__pentSplashGuardUntil&&Date.now()<window.__pentSplashGuardUntil)return;if(window.pwlIsLocked&&window.pwlIsLocked())return;_plsLocked=false;var gen=++_plsGen;var _pend=window._pPendingAfterDesktop||null;window._pPendingAfterDesktop=null;if(_pend){_pBeforeLock=_pend;_pBeforeLockPage=null}var back=_pBeforeLock;var backPage=_pBeforeLockPage;_pBeforeLock=null;_pBeforeLockPage=null;if(back==='phone')window._pRestorePhonePage=backPage||'chat';if(typeof PRouter!=='undefined')PRouter.go(back==='phone'?'phone:'+(backPage||'chat'):(back?'app:'+back:'desktop'));/* 解锁空白修复：先把桌面/App 垫到锁屏下面再滑动，动画期间不露空白底 */_pdt.classList.add('show');if(typeof pdtUpdateWidgets==='function')pdtUpdateWidgets();if(back&&back.indexOf('pgame_')!==0){try{popenApp(back)}catch(e){}}/* 紧急修复 v3.7.4：.pent-ls 的 display:flex!important 会压过内联 display:none，
   旧版动画后移除 unlocking 就弹回锁屏且 _plsLocked 已为 false，后续点击全失效。
   改为同步硬隐藏，不依赖动画/定时器，点击必解锁且不闪。 */
_pls.classList.remove('unlocking');_pls.classList.add('pls-hidden');_pls.style.display='none'}
var _pls=document.createElement('div');_pls.id='pls';_pls.className='pent-ls';
_pls.innerHTML='<div class="pls-time" id="plstime"></div><div class="pls-date" id="plsdate"></div><div class="pls-hint">点击解锁</div><button type="button" onclick="event.stopPropagation();pentOpenRescue()" style="margin-top:22px;padding:9px 20px;border:1px solid rgba(255,255,255,.35);border-radius:16px;background:rgba(0,0,0,.25);color:#fff;font-size:13px;cursor:pointer">🛟 出问题了？救急页</button>';
_pls.onclick=function(){plsUnlock()};
document.body.appendChild(_pls);
function _pBackgroundLock(){if(window.pentLockGuard&&pentLockGuard.active())return;try{if(typeof lockArm==='function')lockArm()}catch(e){}if(!_plsLocked)plsLockShow()}document.addEventListener('visibilitychange',function(){if(document.hidden)_pBackgroundLock()});window.addEventListener('pagehide',_pBackgroundLock);
// Restore lock screen wallpaper (try localStorage first, then IndexedDB)
try{var _lswp=PStore.ls.getRaw('pent_ls_wp');if(_lswp)_pls.style.background='url('+_lswp+') center/cover'}catch(e){}
if(!_lswp){try{idbGet('pent_ls_wp').then(function(d){if(d&&d.d)_pls.style.background='url('+d.d+') center/cover'})}catch(e){}};
function ptick(){var n=new Date(),h=n.getHours().toString().padStart(2,'0'),m=n.getMinutes().toString().padStart(2,'0');var e=document.getElementById('plstime');if(e)e.textContent=h+':'+m;var ds=['日','一','二','三','四','五','六'];var d=document.getElementById('plsdate');if(d)d.textContent=(n.getMonth()+1)+'月'+n.getDate()+'日 星期'+ds[n.getDay()]}
ptick();setInterval(function(){if(!document.hidden)ptick()},20000);setTimeout(function(){if(typeof pdtUpdateWidgets==='function')pdtUpdateWidgets()},100);setInterval(function(){if(!document.hidden&&typeof pdtUpdateWidgets==='function')pdtUpdateWidgets()},20000); // 后台不刷桌面，回前台由 visibilitychange 补刷document.addEventListener('visibilitychange',function(){if(!document.hidden&&typeof pdtUpdateWidgets==='function')pdtUpdateWidgets()});
var PAPPS=[{id:'phone',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2-5.6A8.5 8.5 0 1 1 21 11.5z"/></svg>',label:'聊天'},{id:'paMessages',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 8l9 6 9-6"/></svg>',label:'短信'},{id:'paDialer',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h4l2 5-2.5 1.5a12 12 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>',label:'电话'},{id:'camera',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="3"/><circle cx="12" cy="13.5" r="3.5"/><path d="M8.5 7l1.2-2.5h4.6L15.5 7"/></svg>',label:'相机'},{id:'paPhotos',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M4 18l5-5 3.5 3.5L16 13l4 4"/></svg>',label:'相册'},{id:'paFiles',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8A2 2 0 0 1 21 9.5v8A2 2 0 0 1 19 19.5H5A2 2 0 0 1 3 17.5z"/></svg>',label:'文件'},{id:'paMusic',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V6l10-2v11"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="15" r="2.5"/></svg>',label:'音乐'},{id:'paMemo',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h6M9 16h6"/></svg>',label:'备忘录'},{id:'paNotify',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/></svg>',label:'通知'},{id:'paCalendar',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',label:'日历'},{id:'paClock',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2.5h6"/></svg>',label:'时钟'},{id:'paCalc',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="3" width="12" height="18" rx="2.5"/><path d="M9 7.5h6M9 12h.01M12 12h.01M15 12h.01M9 15.5h.01M12 15.5h.01M15 15.5h.01"/></svg>',label:'计算器'},{id:'paWeather',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="3.2"/><path d="M8 2v1.5M2 8h1.5M3.8 3.8l1 1M12.2 3.8l-1 1"/><path d="M10 20h8a3.5 3.5 0 0 0 .5-7A5.5 5.5 0 0 0 8 15.5 3 3 0 0 0 10 20z"/></svg>',label:'天气'},{id:'paMaps',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg>',label:'地图'},{id:'paStore',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7l1.5-3.5h13L20 7M4 7h16v3a3 3 0 0 1-6 0 3 3 0 0 1-4 0 3 3 0 0 1-6 0z"/><path d="M5.5 13.5V20h13v-6.5"/></svg>',label:'商店'},{id:'paSettings',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/></svg>',label:'设置'},{id:'paMemory',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9.5L12 4l9 5.5"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8"/><path d="M3.5 20.5h17M3.5 17.8h17"/></svg>',label:'记忆宫殿'},{id:'paCottage',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/><path d="M17.5 4.5l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z"/></svg>',label:'小屋'},{id:'paPet',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="8" r="2.2"/><circle cx="12" cy="6" r="2.2"/><circle cx="17" cy="8" r="2.2"/><path d="M12 11c3.2 0 6 2.6 6 5.2 0 2-1.6 3.3-3.6 3.3-1 0-1.6-.4-2.4-.4s-1.4.4-2.4.4C7.6 19.5 6 18.2 6 16.2 6 13.6 8.8 11 12 11z"/></svg>',label:'宠物'},{id:'paSurprise',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11h16v9H4zM12 11v9M4 11c-1.5 0-2.5-1.2-2.5-2.6C1.5 6.6 3 5.5 4.6 6 6.8 6.7 12 11 12 11zm0 0s5.2-4.3 7.4-5C21 5.5 22.5 6.6 22.5 8.4 22.5 9.8 21.5 11 20 11"/></svg>',label:'惊喜'},{id:'paGroup',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3 2.8-4.5 5.5-4.5S13.9 16 14.5 19"/><circle cx="17" cy="9" r="2.6"/><path d="M16.5 14.6c2.2.2 3.7 1.7 4.1 4.4"/></svg>',label:'群聊'},{id:'paCardShop',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18M7 15h4"/></svg>',label:'角色卡商店'},{id:'paWorldbook',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6c-2-1.4-4.5-2-8-2v14c3.5 0 6 .6 8 2 2-1.4 4.5-2 8-2V4c-3.5 0-6 .6-8 2z"/><path d="M12 6v14"/></svg>',label:'世界书'},{id:'paGuide',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',label:'新手小本本'},{id:'pgame_2048',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 4v16M4 12h16"/></svg>',label:'2048'},{id:'pgame_gomoku',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="9" r="4.5"/><circle cx="16" cy="16" r="4.5"/></svg>',label:'五子棋'},{id:'pgame_guess',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".5" fill="currentColor"/></svg>',label:'猜数字'},{id:'pgame_rps',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 11V5.5a1.8 1.8 0 0 1 3.6 0V10m0-5.5v-1a1.8 1.8 0 0 1 3.6 0V10m0-4.5a1.8 1.8 0 0 1 3.6 0V14a7 7 0 0 1-7 7h-.6a7 7 0 0 1-5.8-3.2L3 14.5c-.6-1.2.8-2.4 2-1.7L7 14"/></svg>',label:'猜拳'},{id:'pgame_bj',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M12 8l1.2 2.4L16 11l-2 2 .5 2.8L12 14.4 9.5 15.8 10 13 8 11l2.8-.6z"/></svg>',label:'21点'},{id:'pgame_snake',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18c5 0 4-6 9-6s4-6 7-6"/><circle cx="20" cy="6" r="1.6"/></svg>',label:'贪吃蛇'},{id:'pgame_minesweeper',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 2.6V11c0 4.6-2.9 8-7 10-4.1-2-7-5.4-7-10V5.6z"/><circle cx="12" cy="11.5" r="2.4" fill="currentColor" stroke="none"/><path d="M12 7.4v1.5M12 14.1v1.5M7.9 11.5h1.5M14.6 11.5h1.5M9.1 8.6l1 1M13.9 13.4l1 1M14.9 8.6l-1 1M10.1 13.4l-1 1"/></svg>',label:'扫雷'},{id:'pgame_drawguess',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z"/><path d="M14.5 6.5l3 3"/></svg>',label:'你画我猜'},{id:'pgame_flight',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12l18-7-5 7 5 7z"/><path d="M8 12h8"/></svg>',label:'飞行棋'},{id:'paCheck',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-8M21 20H3"/></svg>',label:'查手机'},{id:'paReverse',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/></svg>',label:'AI小手机'},{id:'paForum',icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 18H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-5 4z"/></svg>',label:'论坛'}];
var PDOCK=(typeof pdockInit==='function'?(pdockInit(),pdockGet()):null)||['phone','paMessages','paPhotos','paSettings'];var _pDockTimer2=null,_pDockSX=0,_pDockSY=0;
function prenderDT(){var saved=null;try{saved=JSON.parse(PStore.ls.getRaw('pent_app_order')||'null')}catch(e){}if(saved&&Array.isArray(saved)){var ordered=[];for(var i=0;i<saved.length;i++){var a=PAPPS.find(function(x){return x.id===saved[i]});if(a)ordered.push(a)}for(var j=0;j<PAPPS.length;j++){if(ordered.indexOf(PAPPS[j])<0){if(PAPPS[j].id==='paGuide'){var _gi=ordered.findIndex(function(x){return x.id==='paWorldbook'});if(_gi>=0){ordered.splice(_gi+1,0,PAPPS[j]);continue}}ordered.push(PAPPS[j])}}PAPPS=ordered}
  var _pgMig=PStore.ls.getRaw('pent_game_mig');if(!_pgMig){var pgRem=[];try{pgRem=JSON.parse(PStore.ls.getRaw('pent_removed')||'[]')}catch(e){}pgRem=pgRem.filter(function(x){return x!=='pgame_snake'&&x!=='pgame_minesweeper'});PStore.ls.setRaw('pent_removed',JSON.stringify(pgRem));PStore.ls.setRaw('pent_game_mig','1')}var p1=document.getElementById('pdtp1'),p2=document.getElementById('pdtp2'),p3=document.getElementById('pdtp3'),p4=document.getElementById('pdtp4'),dock=document.getElementById('pdock'),h='',h2='',h3='',h4='';var _caps=[8,16,24];function _put(x,vi){if(vi<_caps[0])h+=x;else if(vi<_caps[1])h2+=x;else if(vi<_caps[2])h3+=x;else h4+=x}h+='<div class="pdt-hero"><div class="pdt-hero-top"><span class="pdt-hero-pill">● SYSTEM ONLINE</span><span class="pdt-hero-year" id="pdtwyear"></span></div><div class="pdt-hero-greet" id="pdtwgreet">GOOD DAY</div><div class="pdt-hero-row"><span id="pdtwtime">--:--</span><span class="pdt-hero-date" id="pdtwdate"></span></div></div>';h+='<div class="pdt-w-weather" id="pdtwweather" onclick="popenApp(\'paWeather\')"></div>';h+='<div id="pdtnote" onclick="pnoteEdit()" style="grid-column:1/-1;display:flex;align-items:center;gap:8px;margin:0 14px 6px;padding:8px 12px;background:rgba(255,255,255,.1);border-radius:20px;cursor:pointer;width:calc(100% - 28px);box-sizing:border-box"><span>📌</span><span id="pdtnotetext" style="flex:1;font-size:13px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">点击添加便签</span></div>';h2+='<div style="grid-column:1/-1;display:flex;gap:10px;margin-bottom:6px"><div class="pdt-w-cal" id="pdtwcal" onclick="popenApp(\'paCalendar\')"></div><div class="pdt-w-todo" id="pdtwtodo" onclick="popenTodo()"></div></div>';h2+='<div style="grid-column:1/-1;margin-bottom:6px;position:relative"><input id="pdtsearchInp" style="width:100%;padding:8px 14px;border:none;border-radius:20px;background:rgba(255,255,255,.12);color:#fff;font-size:13px" placeholder="🔍 搜索 App / 联系人..." oninput="psearch(this.value)"><div class="pdt-searchres" id="pdtsearchres"></div></div>';var removed=[];try{removed=JSON.parse(PStore.ls.getRaw("pent_removed")||"[]")}catch(e){}var folders=[];try{folders=JSON.parse(PStore.ls.getRaw('pent_folders')||'[]')}catch(e){}var inFolder={};for(var fi=0;fi<folders.length;fi++){for(var fa=0;fa<folders[fi].appIds.length;fa++){inFolder[folders[fi].appIds[fa]]=true}}var vi=0;for(var fl=0;fl<folders.length;fl++){var fld=folders[fl];var icons='';var _fvis=fld.appIds.filter(function(x){return removed.indexOf(x)<0});for(var fc=0;fc<Math.min(_fvis.length,3);fc++){var fa2=PAPPS.find(function(x){return x.id===_fvis[fc]});if(fa2)icons+='<span class="pfolder-mini">'+fa2.icon+'</span>'}var fx=PUI.folderIcon({id:fld.id,idx:vi,label:fld.name,mini:icons,onclick:"if(!_pdtJustDragged&&!window._pfJustMenu&&!window._pdtJustLong)pfolderOpen('"+fld.id+"')"});_put(fx,vi);vi++}for(var i=0;i<PAPPS.length;i++){var a=PAPPS[i];if(removed.indexOf(a.id)>=0)continue;if(inFolder[a.id])continue;var x=PUI.appIcon({id:a.id,idx:vi,label:a.label,icon:a.icon,badge:true,onclick:"if(!_pdtJustDragged&&!window._pfJustMenu&&!window._pdtJustLong)popenApp('"+a.id+"')"});_put(x,vi);vi++}h+='<div class="pdt-mid" id="pdtmid" onclick="if(!_pEditMode&&!window._pdtJustLong)popenTodo()"><div class="pdt-mid-main"><div class="pdt-mid-date" id="pdtmiddate">今日</div><div class="pdt-mid-quote" id="pdtmidquote">慢慢来，也是一种前进。</div></div><div class="pdt-mid-side" id="pdtmidsum">待办 ·</div></div>';p1.innerHTML=h;p2.innerHTML=h2;if(p3)p3.innerHTML=h3;if(p4)p4.innerHTML=h4;var totalPages=vi>24?4:(vi>16?3:(vi>8?2:1));window._pdtTotalPages=totalPages;var dots='';for(var d=0;d<totalPages;d++){dots+='<span style="color:'+(d===0?'#fff':'#666')+'">●</span> '}document.getElementById('pdtdots').innerHTML=dots;var dh='';for(var j=0;j<PDOCK.length;j++){if(removed.indexOf(PDOCK[j])>=0)continue;var da=PAPPS.find(function(x){return x.id===PDOCK[j]});if(da)dh+=PUI.appIcon({id:da.id,label:da.label,icon:da.icon,badge:true,onclick:"if(!_pdtJustDragged&&!window._pfJustMenu&&!window._pdtJustLong)popenApp('"+da.id+"')"})}dock.innerHTML=dh;dock.ondragstart=function(e){e.preventDefault()};if(!dock._pBound){dock._pBound=true;dock.addEventListener('mousedown',function(e){var el=e.target.closest('.papp');if(!el)return;var bid=el.querySelector('.papp-badge');if(!bid)return;var aid=bid.id.replace('badge_','');_pDockTimer2=setTimeout(function(){pdockSwapMenu(aid)},500)});document.addEventListener('mouseup',function(){clearTimeout(_pDockTimer2)});dock.addEventListener('touchstart',function(e){var el=e.target.closest('.papp');if(!el)return;var bid=el.querySelector('.papp-badge');if(!bid)return;var aid=bid.id.replace('badge_','');_pDockSX=e.touches[0].clientX;_pDockSY=e.touches[0].clientY;_pDockTimer2=setTimeout(function(){pdockSwapMenu(aid)},500)},{passive:true});document.addEventListener('touchend',function(){clearTimeout(_pDockTimer2)},{passive:true});dock.addEventListener('touchmove',function(e){if(_pDockTimer2&&(Math.abs(e.touches[0].clientX-_pDockSX)>10||Math.abs(e.touches[0].clientY-_pDockSY)>10))clearTimeout(_pDockTimer2)},{passive:true});}pupdateBadges();if(typeof pdtUpdateWidgets==='function')pdtUpdateWidgets();if(typeof pnoteLoad==='function')pnoteLoad();}pdtSetupDrag();pdetachLongPress();var _pBadgeLast=0;async function pupdateBadges(){var _now=Date.now();if(_now-_pBadgeLast<4000)return;_pBadgeLast=_now;try{var nb=document.getElementById('badge_paNotify');if(nb){var n=_pnotifs? _pnotifs.length:0;if(n>0){nb.textContent=n>99?'99+':n;nb.style.display='flex'}else{nb.style.display='none'}}var mb=document.getElementById('badge_paMessages');if(mb){var unread=0;var list=(agents||[]);for(var ai=0;ai<list.length;ai++){var aid=list[ai].id;var rms=rooms&&rooms[aid]?rooms[aid]:[{id:'default',name:'日常'}];for(var ri=0;ri<rms.length;ri++){var last=parseInt(PStore.ls.getRaw('pent_sms_lastread_'+aid+'_'+rms[ri].id)||'0')||parseInt(PStore.ls.getRaw('pent_sms_lastread')||'0')||0;var msgs;try{msgs=await psmsGetMsgs(aid,rms[ri].id)||[]}catch(e){msgs=[]}for(var mi=0;mi<msgs.length;mi++){if(msgs[mi].role==='ai'&&msgs[mi].time>last)unread++}}}if(unread>0){mb.textContent=unread>99?'99+':unread;mb.style.display='flex'}else{mb.style.display='none'}}}catch(e){}}function pmarkSMSRead(aid,rid){if(aid&&rid){try{PStore.ls.setRaw('pent_sms_lastread_'+aid+'_'+rid,String(Date.now()))}catch(e){}}else{PStore.ls.setRaw('pent_sms_lastread',String(Date.now()))}pupdateBadges()}prenderDT();
/* R2: flowing motion helpers — ripple + page dots follow swipe */
(function(){var pages=document.getElementById('pdtpages');if(pages){var ticking=false;pages.addEventListener('scroll',function(){if(ticking)return;ticking=true;requestAnimationFrame(function(){ticking=false;if(typeof pdtRenderDots==='function')pdtRenderDots()})},{passive:true})}
})();
/* 阶段4 路由层回退链：弹窗 → 子页 → App → 桌面 → 锁屏，逐级返回。
   MainActivity 的安卓返回键/手势统一调 pHandleBack → PRouter.back()。
   只有锁屏层返回 false（允许退出），App/桌面不会直接退出。 */
function _pBackFallback(){
  // 锁屏层（点击解锁屏 / PIN 锁）：最底层，允许退出
  if(_plsLocked||(typeof lockActive!=='undefined'&&lockActive))return false;
  // 1) 动态全屏弹窗（文件夹/菜单/照片查看/游戏/闹钟/分享等 fixed inset:0 高 z-index），关最上层
  var hang=document.getElementById('pdHangup');
  if(hang){hang.click();return true} // 通话中返回=挂断（走正常清理+记录）
  var dyn=[];
  for(var i=0;i<document.body.children.length;i++){var c=document.body.children[i];
    if(c.style&&c.style.position==='fixed'&&c.style.inset==='0px'&&parseInt(c.style.zIndex||'0',10)>=99999)dyn.push(c)}
  if(dyn.length){dyn[dyn.length-1].remove();return true}
  var appBox=document.getElementById('app');
  if(appBox){for(var j=appBox.children.length-1;j>=0;j--){var ac=appBox.children[j];
    if(ac.style&&ac.style.position==='absolute'&&ac.style.inset==='0px'){ac.remove();return true}}}
  // 2) 静态弹窗（旧代码直接 classList 打开的，按从上到下顺序关一个）
  var sheets=['cropOverlay','rpEditor','scheduledEditor','momentsEditor','profileEditor','agentEditorOverlay','agentListOverlay','roomListOverlay','settingsOverlay','gamePanel','emojiPanel','plusMenu','reactionBar'];
  for(var s=0;s<sheets.length;s++){var el=document.getElementById(sheets[s]);
    if(el&&el.classList.contains('show')){el.classList.remove('show');
      if(typeof PRouter!=='undefined')PRouter.remove('sheet:'+sheets[s]);return true}}
  var nc=document.getElementById('pnc');
  if(nc&&nc.classList.contains('show')){phideNC();return true}
  var del=document.querySelector('.delete-overlay.show');
  if(del){del.classList.remove('show');return true}
  // 3) 桌面编辑模式 / 搜索结果
  if(_pEditMode){pdtToggleEdit();return true}
  var sres=document.getElementById('pdtsearchres');
  if(sres&&sres.style.display==='block'){sres.style.display='none';sres.innerHTML='';return true}
  // 4) App 内子页 → App 首页
  if(_pcurApp==='paPhotos'&&typeof _pPhotoSel!=='undefined'&&_pPhotoSel){pphotoExitSelect();return true}
  if(_pcurApp==='paFiles'&&typeof _pFileSel!=='undefined'&&_pFileSel){pfileExitSelect();return true}
  if(_pcurApp==='paForum'&&typeof _pforumView!=='undefined'){
    if(document.getElementById('pfTitle')){if(_pforumBoard)pforumOpenBoard(_pforumBoard);else prForumLegacy();return true}
    if(document.querySelector('[id^="pforumTog_"]')){prForumLegacy();return true}
    if(_pforumView==='post'){_pforumView='posts';_pforumPost=null;pforumRender();return true}
    if(_pforumView==='posts'){_pforumView='boards';_pforumBoard=null;pforumRender();return true}
  }
  if(_pcurApp==='paMessages'&&typeof _psmsView!=='undefined'&&_psmsView!=='list'){prMessagesLegacy();return true}
  if(_pcurApp==='paSettings'&&typeof pSettingsBackFromHelp==='function'&&pSettingsBackFromHelp())return true;
  if(_pcurApp==='paSettings'&&(document.getElementById('pmSelect2')||document.getElementById('pmcpEnabled'))){prSettings();return true}
  // 5) 聊天 子页 → 聊天页；聊天页/App → 桌面
  var appEl=document.getElementById('app');
  if(_pcurApp==='phone'||(appEl&&appEl.classList.contains('pent-show'))){
    var curRoute=(typeof PRouter!=='undefined')?PRouter.current():'';
    if(curRoute.indexOf('phone:')===0&&curRoute!=='phone:chat'&&typeof switchPage==='function'){switchPage('chat');return true}
    _pgoHome();return true;
  }
  if(_pcurApp){_pgoHome();return true}
  var shown=document.querySelector('.pent-app.show');
  if(shown){_pgoHome();return true}
  // 6) 桌面 → 锁屏
  if(_pdt.classList.contains('show')){plsLockShow(false);return true}
  return false;
}
if(typeof PRouter!=='undefined')PRouter.setFallback(_pBackFallback);
function pHandleBack(){try{return (typeof PRouter!=='undefined')?PRouter.back():_pBackFallback()}catch(e){return false}}
(function(){var lastTap=0;document.addEventListener('click',function(e){if(_pEditMode||_plsLocked||window._pdtJustLong)return;if(!e.target.closest('#pdt'))return;if(e.target.closest('.papp,.pdock,.pdt-editbar,input,#pdtnote,.pdt-w-weather,.pdt-mid'))return;var now=Date.now();if(now-lastTap<350){lastTap=0;plsLockShow(false)}else lastTap=now})})();
var _pEditMode=false;
var _pdtDragBound=false;var _pdtJustDragged=false;
function pdtRenderDots(){var tip=document.getElementById('pdtdots');if(!tip)return;if(_pEditMode){tip.innerHTML='<span class="pdt-edit-tip">编辑模式 · 拖动 App 换位 · 再点完成</span>';return}var pagesEl=document.getElementById('pdtpages');var cur=0;if(pagesEl&&pagesEl.clientWidth)cur=Math.round(pagesEl.scrollLeft/pagesEl.clientWidth);var total=window._pdtTotalPages||2;var dots='';for(var d=0;d<total;d++){dots+='<span class="pdt-dot'+(d===cur?' on':'')+'">●</span> '}if(tip._pdtDots!==dots){tip._pdtDots=dots;tip.innerHTML=dots}}
function pdtToggleEdit(){_pEditMode=!_pEditMode;var p=document.getElementById('pdt');if(p){p.classList.toggle('pdt-edit',_pEditMode)}var bar=document.getElementById('pdteditbar');if(bar)bar.setAttribute('aria-hidden',_pEditMode?'false':'true');var btn=document.getElementById('pdteditbtn');if(btn)btn.textContent='✓ 完成';pdtRenderDots();if(typeof pdtUpdateWidgets==='function')pdtUpdateWidgets()}
function pdtEnterEdit(){window._pdtJustLong=true;setTimeout(function(){window._pdtJustLong=false},700);if(!_pEditMode)pdtToggleEdit()}
function pdtCycleTheme(){if(typeof psetTheme!=='function')return;var order=['moonlight','matcha','pixel','mist','cherry'];var cur=(typeof pCurrentTheme==='function')?pCurrentTheme():'matcha';psetTheme(order[(order.indexOf(cur)+1)%order.length])}
function pdtSetupDrag(){if(_pdtDragBound)return;_pdtDragBound=true;if(!document.getElementById('pdt'))return;var dragEl=null,dragOver=null,dragMoved=false,dragOffX=0,dragOffY=0,origStyle=null;function evXY(e){if(e.clientX!==undefined)return{x:e.clientX,y:e.clientY};if(e.touches&&e.touches[0])return{x:e.touches[0].clientX,y:e.touches[0].clientY};if(e.changedTouches&&e.changedTouches[0])return{x:e.changedTouches[0].clientX,y:e.changedTouches[0].clientY};return null}function onDown(e,el){if(!_pEditMode)return;if(el.closest('.pdt-w-clock')||el.closest('.pdt-w-weather')||el.closest('.pdt-note'))return;dragEl=el;dragMoved=false;var p=evXY(e);if(p){var r=el.getBoundingClientRect();dragOffX=p.x-r.left;dragOffY=p.y-r.top;origStyle=el.getAttribute('style');el.style.position='fixed';el.style.zIndex='99999';el.style.margin='0';el.style.width=r.width+'px';el.style.left=(p.x-dragOffX)+'px';el.style.top=(p.y-dragOffY)+'px';el._pdtL=p.x-dragOffX;el._pdtT=p.y-dragOffY;el.style.transition='none';el.style.willChange='transform';el.classList.add('pdt-dragging');el.style.pointerEvents='none'}if(e.stopPropagation)e.stopPropagation();if(e.preventDefault)e.preventDefault()}function onMove(e){if(!dragEl)return;dragMoved=true;var p=evXY(e);if(p&&dragEl.style.position==='fixed'){dragEl.style.transform='translate('+(p.x-dragOffX-dragEl._pdtL)+'px,'+(p.y-dragOffY-dragEl._pdtT)+'px)'}if(p){var _pages=document.getElementById('pdtpages');if(_pages){if(p.x<36)_pages.scrollBy({left:-14});else if(p.x>window.innerWidth-36)_pages.scrollBy({left:14})}var t=document.elementFromPoint(p.x,p.y);var over=null;if(t)over=t.closest('.papp');if(over===dragEl)over=null;if(over!==dragOver){if(dragOver)dragOver.classList.remove('pdt-drop-target');dragOver=over;if(over)over.classList.add('pdt-drop-target')}}if(e.preventDefault)e.preventDefault()}function onUp(e){if(!dragEl)return;var a1=dragEl.getAttribute('data-id');if(origStyle!==null){dragEl.setAttribute('style',origStyle)}else{dragEl.removeAttribute('style')}dragEl.classList.remove('pdt-dragging');if(dragMoved){_pdtJustDragged=true;setTimeout(function(){_pdtJustDragged=false},400)}if(dragOver&&a1){var a2=dragOver.getAttribute('data-id');if(a2&&a1!==a2){var o=[];try{o=JSON.parse(PStore.ls.getRaw('pent_app_order')||'null')}catch(err){o=null}var list=o&&Array.isArray(o)?o.slice():PAPPS.map(function(x){return x.id});var i1=list.indexOf(a1),i2=list.indexOf(a2);if(i1>=0&&i2>=0){list.splice(i1,1);list.splice(i2,0,a1);PStore.ls.setRaw('pent_app_order',JSON.stringify(list));prenderDT()}}}if(dragOver)dragOver.classList.remove('pdt-drop-target');dragEl=null;dragOver=null;dragMoved=false;origStyle=null}document.addEventListener('mousemove',onMove);document.addEventListener('mouseup',onUp);document.addEventListener('touchmove',onMove,{passive:false});document.addEventListener('touchend',onUp);document.addEventListener('mousedown',function(e){if(!_pEditMode)return;var el=e.target.closest('.papp');if(el){onDown(e,el)}});document.addEventListener('touchstart',function(e){if(!_pEditMode)return;var el=e.target.closest('.papp');if(el){onDown(e,el)}},{passive:false})}

var _pfLongPressTimer=null,_pfLongPressApp=null;
function pdetectLongPress(el){if(_pEditMode)return;var id=el.getAttribute('data-id');if(!id||id.indexOf('fld_')===0)return;var app=PAPPS.find(function(x){return x.id===id});if(!app)return;clearTimeout(_pfLongPressTimer);_pfLongPressApp=id;_pfLongPressTimer=setTimeout(function(){pdtEnterEdit();pfolderMenu(id)},500)}
function pcancelLongPress(){clearTimeout(_pfLongPressTimer);_pfLongPressTimer=null}
function pfolderMenu(appId){var app=PAPPS.find(function(x){return x.id===appId});if(!app)return;window._pfJustMenu=true;setTimeout(function(){window._pfJustMenu=false},600);var folders=[];try{folders=JSON.parse(PStore.ls.getRaw('pent_folders')||'[]')}catch(e){}var current='';for(var i=0;i<folders.length;i++){if(folders[i].appIds.indexOf(appId)>=0)current=folders[i].id}var ov=document.createElement('div');ov.style.cssText='position:fixed;inset:0;z-index:9999999;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center';ov.onclick=function(e){if(e.target===ov)ov.remove()};var s=document.createElement('div');s.style.cssText='background:#1c1c1e;border-radius:20px 20px 0 0;padding:8px 20px max(20px,env(safe-area-inset-bottom));width:100%;max-width:430px';s.innerHTML='<div style="width:36px;height:4px;border-radius:2px;background:rgba(255,255,255,.3);margin:8px auto 16px"></div><div style="color:#fff;font-size:16px;font-weight:600;text-align:center;margin-bottom:12px">'+app.icon+' '+app.label+'</div>';function row(label,fn){var r=document.createElement('div');r.style.cssText='display:flex;align-items:center;padding:14px 12px;gap:12px;color:#fff;font-size:15px;cursor:pointer;border-radius:12px';r.textContent=label;r.onclick=function(){try{fn()}catch(e){}ov.remove()};s.appendChild(r)}row('📁 新建文件夹',function(){var n=prompt('文件夹名称：');if(!n||!n.trim())return;var folders2=[];try{folders2=JSON.parse(PStore.ls.getRaw('pent_folders')||'[]')}catch(e){}folders2.push({id:'fld_'+Date.now(),name:n.trim(),appIds:[appId]});PStore.ls.setRaw('pent_folders',JSON.stringify(folders2));prenderDT();pnotify({title:'📁 已创建文件夹',text:n.trim(),icon:'📁'})});for(var j=0;j<folders.length;j++){(function(fld){if(fld.appIds.indexOf(appId)>=0)return;row('📂 移入「'+fld.name+'」',function(){var folders3=[];try{folders3=JSON.parse(PStore.ls.getRaw('pent_folders')||'[]')}catch(e){}for(var k=0;k<folders3.length;k++){if(folders3[k].id===fld.id){folders3[k].appIds.push(appId);break}}PStore.ls.setRaw('pent_folders',JSON.stringify(folders3));prenderDT();pnotify({title:'📂 已移入',text:fld.name,icon:'📂'})})})(folders[j])}if(current){row('↩️ 移出文件夹',function(){var folders4=[];try{folders4=JSON.parse(PStore.ls.getRaw('pent_folders')||'[]')}catch(e){}for(var m=0;m<folders4.length;m++){folders4[m].appIds=folders4[m].appIds.filter(function(x){return x!==appId});if(folders4[m].appIds.length===0){folders4.splice(m,1);m--}}PStore.ls.setRaw('pent_folders',JSON.stringify(folders4));prenderDT();pnotify({title:'↩️ 已移出',icon:'↩️'})})}var cancel=document.createElement('div');cancel.textContent='取消';cancel.style.cssText='text-align:center;padding:14px;color:#888;font-size:15px;cursor:pointer;border-radius:12px;margin-top:4px;background:rgba(255,255,255,.05)';cancel.onclick=function(){ov.remove()};s.appendChild(cancel);ov.appendChild(s);document.body.appendChild(ov)}
function pfolderOpen(fid){var folders=[];try{folders=JSON.parse(PStore.ls.getRaw('pent_folders')||'[]')}catch(e){}var fld=null;for(var i=0;i<folders.length;i++){if(folders[i].id===fid){fld=folders[i];break}}if(!fld)return;var ov=document.createElement('div');ov.style.cssText='position:fixed;inset:0;z-index:999998;background:rgba(0,0,0,.96);display:flex;flex-direction:column';var hd=document.createElement('div');hd.style.cssText='display:flex;align-items:center;padding:12px 16px;gap:12px;border-bottom:1px solid rgba(255,255,255,.1)';hd.innerHTML='<span onclick="this.parentElement.parentElement.remove()" style="cursor:pointer;color:#fff;font-size:22px">‹</span><span style="color:#fff;font-size:16px;flex:1">📁 '+fld.name+'</span><span onclick="this.parentElement.parentElement.remove();pfolderDelete(\''+fid+'\')" style="cursor:pointer;color:#ff3b30;font-size:14px">🗑️ 删除</span>';var body=document.createElement('div');body.style.cssText='flex:1;overflow-y:auto;padding:16px;display:grid;grid-template-columns:repeat(4,1fr);gap:14px;align-content:start';var apps=fld.appIds.map(function(id){return PAPPS.find(function(x){return x.id===id})}).filter(Boolean);if(!apps.length){body.innerHTML='<div style="color:#888;text-align:center;padding:40px;grid-column:1/-1">文件夹是空的<br><span style="font-size:12px">长按下方App可移入</span></div>'}else{for(var j=0;j<apps.length;j++){(function(app){var d=document.createElement('div');d.style.cssText='display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer;padding:8px 4px;border-radius:16px';d.setAttribute('data-app',app.id);d.innerHTML='<div style="width:56px;height:56px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:30px;background:rgba(255,255,255,.15)">'+app.icon+'</div><div style="font-size:11px;color:#fff;text-align:center">'+app.label+'</div><div style="font-size:10px;color:#4da3ff">长按移出</div>';var lpTimer=null;d.addEventListener('touchstart',function(ev){ev.stopPropagation();clearTimeout(lpTimer);lpTimer=setTimeout(function(){pfolderMenu(app.id);ov.remove()},500)},{passive:true});d.addEventListener('mousedown',function(ev){ev.stopPropagation();clearTimeout(lpTimer);lpTimer=setTimeout(function(){pfolderMenu(app.id);ov.remove()},500)});d.addEventListener('touchend',function(){clearTimeout(lpTimer)},{passive:true});d.addEventListener('mouseup',function(){clearTimeout(lpTimer)});d.onclick=function(){popenApp(app.id);ov.remove()};body.appendChild(d)})(apps[j])}}ov.appendChild(hd);ov.appendChild(body);document.body.appendChild(ov)}
function pfolderDelete(fid){if(!confirm('删除文件夹？里面的App会回到桌面。'))return;var folders=[];try{folders=JSON.parse(PStore.ls.getRaw('pent_folders')||'[]')}catch(e){}folders=folders.filter(function(f){return f.id!==fid});PStore.ls.setRaw('pent_folders',JSON.stringify(folders));prenderDT();pnotify({title:'🗑️ 文件夹已删除',text:'App已回到桌面',icon:'🗑️'})}
function pdetachLongPress(){if(document._pfBound)return;document._pfBound=true;document.addEventListener('touchstart',function(e){var el=e.target.closest('.pdt-page .papp');if(el)pdetectLongPress(el)},{passive:true});document.addEventListener('mousedown',function(e){var el=e.target.closest('.pdt-page .papp');if(el)pdetectLongPress(el)});document.addEventListener('touchend',pcancelLongPress,{passive:true});document.addEventListener('touchmove',pcancelLongPress,{passive:true});document.addEventListener('mouseup',pcancelLongPress);var _lpT=null,_lpX=0,_lpY=0;function _lpStart(e){if(_pEditMode||_plsLocked)return;if(!e.target.closest||!e.target.closest('#pdt'))return;if(e.target.closest('.pdock,.pdt-editbar,input,#pdtnote,.pdt-w-weather,.pdt-searchres'))return;var appEl=e.target.closest('.papp');if(appEl&&appEl.getAttribute('data-id')&&appEl.getAttribute('data-id').indexOf('fld_')!==0)return;var t=e.touches&&e.touches[0];_lpX=t?t.clientX:e.clientX;_lpY=t?t.clientY:e.clientY;clearTimeout(_lpT);_lpT=setTimeout(function(){_lpT=null;pdtEnterEdit()},550)}function _lpMove(e){if(!_lpT)return;var t=e.touches&&e.touches[0];var x=t?t.clientX:e.clientX,y=t?t.clientY:e.clientY;if(Math.abs(x-_lpX)>10||Math.abs(y-_lpY)>10){clearTimeout(_lpT);_lpT=null}}function _lpEnd(){clearTimeout(_lpT);_lpT=null}document.addEventListener('touchstart',_lpStart,{passive:true});document.addEventListener('mousedown',_lpStart);document.addEventListener('touchmove',_lpMove,{passive:true});document.addEventListener('mousemove',_lpMove);document.addEventListener('touchend',_lpEnd,{passive:true});document.addEventListener('touchcancel',_lpEnd,{passive:true});document.addEventListener('mouseup',_lpEnd);document.addEventListener('contextmenu',function(e){if(e.target.closest&&e.target.closest('#pdt')&&!e.target.closest('input,textarea'))e.preventDefault()})}





function pstoreClick(id,label){var r=[];try{r=JSON.parse(PStore.ls.getRaw('pent_removed')||'[]')}catch(e){}if(r.indexOf(id)>=0)preinstallApp(id);else premoveConfirm(id,label)}
function premoveConfirm(id,label){var prot=['phone','paStore','paSettings','paNotify','camera','paMemory','paWorldbook'];if(prot.indexOf(id)>=0){pnotify({title:'无法删除',text:label+' 是系统核心应用',icon:'🔒'});return}if(confirm('确定删除 '+label+'？可以在商店重新下载。')){var r=[];try{r=JSON.parse(PStore.ls.getRaw('pent_removed')||'[]')}catch(e){}if(r.indexOf(id)<0)r.push(id);PStore.ls.setRaw('pent_removed',JSON.stringify(r));prenderDT();if(typeof prStore==='function')prStore();pnotify({title:'已删除',text:label,icon:'🗑️'})}}function preinstallApp(id){var r=[];try{r=JSON.parse(PStore.ls.getRaw('pent_removed')||'[]')}catch(e){}r=r.filter(function(x){return x!==id});PStore.ls.setRaw('pent_removed',JSON.stringify(r));prenderDT();var a=PAPPS.find(function(x){return x.id===id});pnotify({title:'已安装',text:a?a.label:id,icon:'📥'});prStore()}
var _pcurApp=null;
function popenApp(id){if(window.pwlIsLocked&&window.pwlIsLocked()){if(window.pwlOpenTarget)window.pwlOpenTarget(id);return}if(_plsLocked){window._pPendingAfterDesktop=id;return}if(typeof PLazy!=='undefined'&&PLazy.needsLoad(id)){PLazy.loadApp(id).then(function(){_popenAppNow(id)}).catch(function(e){if(typeof pnotify==='function')pnotify({title:'打开失败',text:e.message,icon:'⚠️'})});return}_popenAppNow(id)}
function _popenAppNow(id){if(_pcurApp==='paSettings'&&id!=='paSettings'&&typeof pSettingsClearSubpage==='function')pSettingsClearSubpage();if(_pcurApp==='phone'&&id!=='phone'){try{if(typeof lockArm==='function')lockArm()}catch(e){}}if(_pcurApp==='paReverse'&&id!=='paReverse'&&typeof window.prevRelock==='function')window.prevRelock();var _restorePage=(id==='phone')?(window._pRestorePhonePage||null):null;if(typeof PRouter!=='undefined'&&id!=='camera'&&!(id&&id.indexOf('pgame_')===0))PRouter.go(id==='phone'?'phone:'+(_restorePage||'chat'):'app:'+id);if(id==='phone'){if(typeof lockConfig!=='undefined'&&lockConfig.enabled&&typeof lockActive!=='undefined'&&!lockActive&&typeof lockNow==='function'&&lockNow()){_pcurApp='phone'}else{_pcurApp='phone';_pdt.classList.remove('show');document.querySelectorAll('.pent-app.show').forEach(function(p){p.classList.remove('show')});try{var _pm=document.getElementById('messages');if(_pm)_pm.classList.add('pent-positioning')}catch(e){}document.getElementById('app').classList.add('pent-show');document.getElementById('pnavbar').classList.remove('show');if(typeof phealChatPage==='function')phealChatPage(_restorePage||'chat');if(typeof lockActive!=='undefined'&&lockActive){/* 聊天锁还挡着:保留待恢复子页,unlockScreen 解锁后恢复 */}else{window._pRestorePhonePage=null;if(_restorePage&&_restorePage!=='chat'&&typeof switchPage==='function')switchPage(_restorePage);else if(typeof renderPageChat==='function')renderPageChat()}}}else if(id==='camera'){pcam()}else if(id&&id.indexOf('pgame_')===0){popenGame(id)}else{_pcurApp=id;_pdt.classList.remove('show');document.querySelectorAll('.pent-app.show').forEach(function(p){if(p.id!==id)p.classList.remove('show')});var _appEl=document.getElementById('app');if(_appEl)_appEl.classList.remove('pent-show');document.getElementById(id).classList.add('show');document.getElementById('pnavbar').classList.add('show');if(id==='paPhotos')prPhotos();else if(id==='paFiles')prFiles();else if(id==='paMusic')prMusic();else if(id==='paMemo')prMemo();else if(id==='paCalendar')prCal();else if(id==='paClock')prClock();else if(id==='paCalc')prCalc();else if(id==='paWeather')prWeather();else if(id==='paNotify')prNotify();else if(id==='paSettings')prSettings();else if(id==='paStore')prStore();else if(id==='paDialer')prDialer();else if(id==='paMessages')prMessages();else if(id==='paGames')prGames();else if(id==='paCheck')prCheck();else if(id==='paReverse')prReverse();else if(id==='paForum')prForum();else if(id==='paMaps')prMaps();else if(id==='paMemory')prMemoryManager();else if(id==='paCottage')prCottage();else if(id==='paPet')prPet();else if(id==='paSurprise')prSurprise();else if(id==='paGroup')prGroup();else if(id==='paWorldbook')prWorldbook();else if(id==='paCardShop')prCardShop();else if(id==='paGuide')prGuide()}}
function pcloseApp(){if(_pcurApp==='paSettings'&&typeof pSettingsBackFromHelp==='function'&&pSettingsBackFromHelp())return;if(_pcurApp==='paReverse'&&typeof window.prevRelock==='function')window.prevRelock();if(typeof PRouter!=='undefined')PRouter.go('desktop');if(_pcurApp==='phone'){try{if(typeof lockNow==='function')lockNow()}catch(e){}_pcurApp=null;document.getElementById('app').classList.remove('pent-show');document.getElementById('pnavbar').classList.remove('show');_pdt.classList.add('show')}else{_pcurApp=null;document.querySelectorAll('.pent-app.show').forEach(function(p){p.classList.remove('show')});_pdt.classList.add('show');document.getElementById('pnavbar').classList.remove('show')}}
function _pgoHome(){if(typeof pSettingsClearSubpage==='function')pSettingsClearSubpage();if(typeof window.prevRelock==='function')window.prevRelock();try{if(typeof lockArm==='function')lockArm()}catch(e){}if(typeof PRouter!=='undefined')PRouter.go('desktop');_pcurApp=null;document.getElementById('app').classList.remove('pent-show');document.getElementById('pnavbar').classList.remove('show');_pdt.classList.add('show');document.querySelectorAll('.pent-app.show').forEach(function(p){p.classList.remove('show')})}
// 聊天页返回桌面改走标题栏左上角 ‹（index.html .chat-header .back → _pgoHome），不再用悬浮小屋钮
// Notifications

var _psy=0;document.addEventListener('touchstart',function(e){_psy=e.touches[0].clientY});document.addEventListener('touchmove',function(e){if(e.touches[0].clientY-_psy>60&&e.touches[0].clientY<40&&!_plsLocked){pshowNC();_psy=9999}});
// 锁屏/进桌面不再弹欢迎通知（安染：扔掉）
// Camera

















function delAl(i){_pAlarms.splice(i,1);if(typeof _palSave==='function')_palSave();pctRender()}






async function pdtUpdateWidgets(){try{var n=new Date();var h=n.getHours().toString().padStart(2,'0');var m=n.getMinutes().toString().padStart(2,'0');var te=document.getElementById('pdtwtime');var _ts=h+':'+m;if(te&&te.textContent!==_ts)te.textContent=_ts;var de=document.getElementById('pdtwdate');if(de){var dw=['SUNDAY','MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'];var dm=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];var _ds=dw[n.getDay()]+'<br><b>'+n.getDate()+'</b> '+dm[n.getMonth()];if(de._pdtV!==_ds){de._pdtV=_ds;de.innerHTML=_ds}}var ge=document.getElementById('pdtwgreet');if(ge){var hh=n.getHours();var _gs=hh<5?'GOOD NIGHT':hh<12?'GOOD MORNING':hh<18?'GOOD AFTERNOON':'GOOD EVENING';if(ge.textContent!==_gs)ge.textContent=_gs}var ye=document.getElementById('pdtwyear');if(ye&&ye.textContent!=n.getFullYear())ye.textContent=n.getFullYear();var we=document.getElementById('pdtwweather');if(we&&typeof pgetWeather==='function'){var w2=pgetWeather();var _ws='<div class="pdt-w-icon">'+w2.icon+'</div><div class="pdt-w-temp">'+w2.high+'°</div>';if(we._pdtV!==_ws){we._pdtV=_ws;we.innerHTML=_ws}}var ce=document.getElementById('pdtwcal');if(ce){var ds2=['日','一','二','三','四','五','六'];var _cs='<div style="font-size:15px;font-weight:600">'+(n.getMonth()+1)+'月'+n.getDate()+'日</div><div style="font-size:11px;color:rgba(255,255,255,.7)">周'+ds2[n.getDay()]+'</div>';if(ce._pdtV!==_cs){ce._pdtV=_cs;ce.innerHTML=_cs}}var tod=document.getElementById('pdtwtodo');if(tod){var tcount=0;try{var trk='room_'+activeAgentId+'_'+activeRoomId;var trd=await idbGet(trk);if(trd&&trd.todos){tcount=trd.todos.filter(function(t){return !t.done}).length}}catch(e){}var _tos='<div style="font-size:22px;font-weight:200">'+tcount+'</div><div style="font-size:11px;color:rgba(255,255,255,.7)">待办</div>';if(tod._pdtV!==_tos){tod._pdtV=_tos;tod.innerHTML=_tos}}var _md=document.getElementById('pdtmiddate');if(_md){var _dw=['日','一','二','三','四','五','六'];var _qs=['慢慢来，也是一种前进。','把今天过好，就是很好的计划。','先完成，再完美。','休息一下，也没关系。','小步子，也能走很远。','好奇心是最好的导航。','愿今天有好消息。'];var _mv=(n.getMonth()+1)+'月'+n.getDate()+'日 · 周'+_dw[n.getDay()]+'|'+_qs[n.getDay()]+'|'+((typeof pmottoGet==='function')?pmottoGet():'')+'|'+(typeof tcount==='number'?tcount:0)+'|'+((typeof trd!=='undefined'&&trd&&trd.memoryStore)?trd.memoryStore.length:0);if(_md._pdtV!==_mv){_md._pdtV=_mv;_md.textContent=(n.getMonth()+1)+'月'+n.getDate()+'日 · 周'+_dw[n.getDay()];var _mq=document.getElementById('pdtmidquote');if(_mq)_mq.textContent=(typeof pmottoGet==='function'&&pmottoGet())?pmottoGet():((typeof pannText==='function'&&pannText())?pannText():_qs[n.getDay()]);var _ms=document.getElementById('pdtmidsum');if(_ms){var _mm=(typeof trd!=='undefined'&&trd&&trd.memoryStore)?trd.memoryStore.length:0;_ms.textContent='待办 '+(typeof tcount==='number'?tcount:0)+(_mm?' · 记忆 '+_mm:'')}}}}catch(e){}}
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
  var results=agentResults.concat(appResults);var h='';for(var j=0;j<results.length&&j<20;j++){var r=results[j];h+='<div data-type="'+psmsEsc(r.type)+'" data-id="'+psmsEsc(r.id)+'" onclick="psearchGo(this)"><span style="font-size:22px">'+(r.type==='agent'?pavatarHTML(r.icon,'🤖',22):r.icon)+'</span><span style="flex:1">'+psmsEsc(r.label)+'</span><span style="font-size:11px;color:#888">'+(r.type==='app'?'App':r.type==='agent'?'联系人':'')+'</span></div>'}if(!h)h+='<div style="color:#888;text-align:center;padding:16px">无结果</div>';res.innerHTML=h;res.style.display='block'}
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
  if (_pbackupBusy) { pnotify({ title: '⏳ 正在导出，请稍候', icon: '💾' }); return; }
  _pbackupBusy = true;
  try {
    pnotify({ title: '⏳ 正在导出...', icon: '💾' });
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
      if (k.indexOf('pent_aiphone_lock_') === 0) return;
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
      '⚠️ 这份备份包含敏感信息：' + secrets.join('、') + '\n\n' +
      '请只保存在自己手里，不要发给他人、不要传到公开网盘/群聊。\n\n确定继续导出？')) {
      pnotify({ title: '已取消导出', icon: '💾' });
      return;
    }
    // 第5步: 可选密码加密。留空=普通备份兼容旧版; 设了密码忘了找不回来。
    var _pw = prompt(
      '给这份备份设密码吗？\n\n' +
      '· 留空直接确定 = 普通备份（没加密，旧版也能导入）\n' +
      '· 填了密码 = 加密备份，导入时要输这个密码\n' +
      '⚠️ 密码忘了备份就打不开、找不回来，请记牢。\n' +
      '备份不含任何 API Key，换手机导入后重新填 Key。', '');
    if (_pw === null) { pnotify({ title: '已取消导出', icon: '💾' }); return; }
    var json, fname;
    if (_pw) {
      var _pw2 = prompt('再输一次密码确认（两次要一样）：', '');
      if (_pw2 === null) { pnotify({ title: '已取消导出', icon: '💾' }); return; }
      if (_pw2 !== _pw) {
        pnotify({ title: '❌ 两次密码不一样', text: '已取消导出，数据没动。重新导出再设。', icon: '⚠️' });
        return;
      }
      if (typeof PKeyVault === 'undefined' || !PKeyVault.cryptoAvailable()) {
        pnotify({ title: '❌ 当前环境不支持加密', text: '可以改用普通备份（留空密码），或换个浏览器/App 再导出。', icon: '⚠️' });
        return;
      }
      if (JSON.stringify(data).length > 45 * 1024 * 1024) {
        pnotify({ title: '❌ 备份太大', text: '加密后会超过导入上限 64MB。这次请改用普通备份（留空密码），或先清理旧话题再加密导出。', icon: '⚠️' });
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
      pnotify({ title: '💾 备份已导出', text: fname + note, icon: '💾' });
    } else if (typeof pbackupShare === 'function') {
      pbackupShare(json, fname);
      if (typeof penhMarkBackup === 'function') penhMarkBackup();
    } else {
      pnotify({ title: '❌ 导出失败', text: '当前环境不支持保存文件', icon: '⚠️' });
    }
  } catch (e) {
    pnotify({ title: '❌ 导出失败', text: (e && e.message) || '未知错误', icon: '⚠️' });
  } finally {
    _pbackupBusy = false;
  }
}

var _prestoreBusy = false;
var _PRESTORE_MAX_FILE = 64 * 1024 * 1024;
function _prestoreLsKeyOk(k) {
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
    pnotify({ title: '🧪 恢复演练中…', icon: '💾' });
    if (typeof flushSaves === 'function') { try { await flushSaves(); } catch (e) {} }
    var data = { v: 3, ls: {}, idb: {}, t: Date.now() };
    var _pref = ['pent_', 'bles_', 'agent_', 'rooms_'];
    PStore.ls.keys().forEach(function (k) {
      if (k.indexOf('pent_aiphone_lock_') === 0) return;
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
    alert((pass ? '✅ 恢复演练通过\n\n' : '⚠️ 恢复演练有异常\n\n') + lines.join('\n') +
      '\n\n演练全程只读，不会改动你的数据。真换机时：导出备份 → 新机导入即可。');
    return { pass: pass, lines: lines };
  } catch (e) {
    alert('❌ 恢复演练失败：' + ((e && e.message) || e) + '\n\n' + lines.join('\n') +
      '\n\n先别清数据/卸载，导出一份备份再排查。');
    return { pass: false, lines: lines, error: String((e && e.message) || e) };
  }
}
function prestore() {
  if (_prestoreBusy) { pnotify({ title: '⏳ 正在导入，请稍候', icon: '📥' }); return; }
  var inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'application/json,.json,text/plain,*/*';
  inp.onchange = function () {
    var f = inp.files && inp.files[0];
    if (!f) return;
    if (f.size > _PRESTORE_MAX_FILE) {
      pnotify({ title: '❌ 导入失败', text: '文件过大（上限 64MB）', icon: '⚠️' });
      return;
    }
    _prestoreBusy = true;
    var r = new FileReader();
    r.onerror = function () {
      _prestoreBusy = false;
      pnotify({ title: '❌ 导入失败', text: '文件无法读取', icon: '⚠️' });
    };
    r.onload = async function (e) {
      try {
        var data = JSON.parse(e.target.result);
        if (typeof PKeyVault !== 'undefined' && PKeyVault.isEncryptedBackup(data)) {
          var _ipw = prompt('这份备份设了密码，请输入密码导入：\n（密码不对不会覆盖你现在的数据）', '');
          if (_ipw === null) {
            pnotify({ title: '已取消导入', icon: '📥' });
            return;
          }
          data = await PKeyVault.decryptBackup(data, _ipw);
        }
        var res = await _prestoreApply(data);
        if (res.cancelled) {
          pnotify({ title: '已取消导入', icon: '📥' });
          return;
        }
        pnotify({
          title: '✅ 已导入',
          text: '恢复 ' + res.ls + ' 项设置、' + res.idb + ' 项数据' +
            (res.skipped ? '，跳过 ' + res.skipped + ' 项' : '') + '，即将刷新',
          icon: '✅',
        });
        setTimeout(function () { location.reload(); }, 600);
      } catch (ex) {
        pnotify({ title: '❌ 导入失败', text: (ex && ex.message) || '未知错误', icon: '⚠️' });
      } finally {
        _prestoreBusy = false;
      }
    };
    r.readAsText(f);
  };
  inp.click();
}
function ppickWP(){var i=document.createElement('input');i.type='file';i.accept='image/*';i.onchange=function(){psetWP(i)};i.click()}
function ppickLS(){var i=document.createElement('input');i.type='file';i.accept='image/*';i.onchange=function(){psetLS(i)};i.click()}
function psetWP(inp){var f=inp.files&&inp.files[0];if(!f)return;if(f.size>10*1024*1024){pnotify({title:'图片过大',text:'不能超过10MB',icon:'⚠️'});inp.value='';return}var r=new FileReader();r.onerror=function(){pnotify({title:'读取失败',text:'文件无法读取，请重试',icon:'⚠️'});inp.value=''};r.onload=function(e){var img=new Image();img.onerror=function(){pnotify({title:'图片无效',text:'不支持此图片格式',icon:'⚠️'});inp.value=''};img.onload=function(){try{var c=document.createElement('canvas');var s=Math.min(1,1920/img.width);c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);c.getContext('2d').drawImage(img,0,0,c.width,c.height);var d=c.toDataURL('image/jpeg',0.7)}catch(ex){pnotify({title:'压缩失败',text:'图片可能受保护，请尝试其他图片',icon:'⚠️'});inp.value='';return}try{PStore.ls.setRaw('pent_wp',d)}catch(ex){pnotify({title:'存储空间不足',text:'壁纸压缩后'+(d.length/1024).toFixed(0)+'KB，超出localStorage限额(约5MB)。已尝试切换到IndexedDB',icon:'⚠️'});try{idbPut('pent_wp',{d:d,t:Date.now()}).then(function(){_pdt.style.background='url('+d+') center/cover';document.body.classList.add('p-has-wp');pnotify({title:'🖼️ 壁纸已更新',text:'已存入IndexedDB',icon:'🖼️'})})}catch(e2){pnotify({title:'存储失败',text:'壁纸太大无法保存',icon:'⚠️'})}inp.value='';return}_pdt.style.background='url('+d+') center/cover';document.body.classList.add('p-has-wp');pnotify({title:'🖼️ 壁纸已更新',text:'已压缩至'+(d.length/1024).toFixed(0)+'KB',icon:'🖼️'});inp.value=''};img.src=e.target.result};r.readAsDataURL(f)}
function psetLS(inp){var f=inp.files&&inp.files[0];if(!f)return;if(f.size>10*1024*1024){pnotify({title:'图片过大',text:'不能超过10MB',icon:'⚠️'});inp.value='';return}var r=new FileReader();r.onerror=function(){pnotify({title:'读取失败',text:'文件无法读取，请重试',icon:'⚠️'});inp.value=''};r.onload=function(e){var img=new Image();img.onerror=function(){pnotify({title:'图片无效',text:'不支持此图片格式',icon:'⚠️'});inp.value=''};img.onload=function(){try{var c=document.createElement('canvas');var s=Math.min(1,1920/img.width);c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);c.getContext('2d').drawImage(img,0,0,c.width,c.height);var d=c.toDataURL('image/jpeg',0.7)}catch(ex){pnotify({title:'压缩失败',text:'图片可能受保护，请尝试其他图片',icon:'⚠️'});inp.value='';return}try{PStore.ls.setRaw('pent_ls_wp',d)}catch(ex){pnotify({title:'存储空间不足',text:'尝试IndexedDB存储',icon:'⚠️'});try{idbPut('pent_ls_wp',{d:d,t:Date.now()}).then(function(){_pls.style.background='url('+d+') center/cover';pnotify({title:'🔒 锁屏壁纸已更新',text:'已存入IndexedDB',icon:'🖼️'})})}catch(e2){pnotify({title:'存储失败',text:'壁纸太大无法保存',icon:'⚠️'})}inp.value='';return}_pls.style.background='url('+d+') center/cover';pnotify({title:'🔒 锁屏壁纸已更新',text:'已压缩至'+(d.length/1024).toFixed(0)+'KB',icon:'🖼️'});inp.value=''};img.src=e.target.result};r.readAsDataURL(f)}
function presetWP(){PStore.ls.remove('pent_wp');document.body.classList.remove('p-has-wp');try{idbDelete('pent_wp')}catch(e){}var _t=(typeof pCurrentTheme==='function')?pCurrentTheme():'matcha';_pdt.style.background=(typeof pTHEME_BG!=='undefined'&&pTHEME_BG[_t])?pTHEME_BG[_t]:'linear-gradient(165deg,#f7f4e3,#eef0d8,#dde5c3)';pnotify({title:'🖼️ 壁纸已恢复',text:'已回到当前主题背景，图标主题不变',icon:'🔄'})}
function presetLS(){PStore.ls.remove('pent_ls_wp');try{idbDelete('pent_ls_wp')}catch(e){}_pls.style.background='linear-gradient(180deg,#f8f5ee,#f4f0e6,#efe9db)';pnotify({title:'🔒 锁屏壁纸已恢复',icon:'🔄'})}



















// ===== 短信 =====
// 并发安全：每段对话一条串行队列，所有写入走读-改-写（psmsMutateMsgs），
// 不再拿旧数组整表覆盖；删除按 id 不按下标；未读按对话分别记；
// 主动短信有尝试记录+指数退避，[SILENT]/失败不会每轮都烧一次 API。
var _psmsAgentId = null, _psmsRoomId = null, _psmsView = 'list';
var _psmsOffset = 50, _psmsHasMore = false, _psmsViewSeq = 0;
var _psmsAllContext = '';
var _psmsQueues = {};        // aid::rid -> Promise 链
var _psmsCfgQueue = Promise.resolve();
var _psmsProactiveRunning = false;

function pavatarHTML(a, fb, sz) {
  if (a && /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(a)) {
    return '<img src="' + a + '" style="width:' + sz + 'px;height:' + sz +
      'px;border-radius:50%;object-fit:cover;vertical-align:middle">';
  }
  return '<span style="font-size:' + sz + 'px">' + psmsEsc(a || fb) + '</span>';
}
function _psmsKey(aid, rid) { return 'pent_sms_msgs_' + aid + '_' + rid; }
async function psmsGetMsgs(aid, rid) {
  var d = await idbGet(_psmsKey(aid || _psmsAgentId, rid || _psmsRoomId));
  return Array.isArray(d) ? d : [];
}
async function psmsSaveMsgs(aid, rid, msgs) {
  await idbPut(_psmsKey(aid || _psmsAgentId, rid || _psmsRoomId), msgs);
}
// 串行读-改-写：fn(msgs) 可原地改并返回新数组（或返回 false 表示不写）
function psmsMutateMsgs(aid, rid, fn) {
  var qk = aid + '::' + rid;
  var prev = _psmsQueues[qk] || Promise.resolve();
  var run = prev.catch(function () {}).then(async function () {
    var msgs = await psmsGetMsgs(aid, rid);
    var out = fn(msgs);
    if (out === false) return msgs;
    var next = Array.isArray(out) ? out : msgs;
    if (next.length > 1000) next = next.slice(-1000);
    await psmsSaveMsgs(aid, rid, next);
    return next;
  });
  _psmsQueues[qk] = run.catch(function () {});
  return run;
}
async function psmsGetCfg() {
  var d = await idbGet('pent_sms_cfg');
  if (!d || typeof d !== 'object') d = {};
  if (!d.proactiveEnabled || typeof d.proactiveEnabled !== 'object') d.proactiveEnabled = {};
  if (!d.proactiveState || typeof d.proactiveState !== 'object') d.proactiveState = {};
  if (!(d.intervalMin > 0)) d.intervalMin = 30;
  if (d.quietStart == null) d.quietStart = 0;
  if (d.quietEnd == null) d.quietEnd = 6;
  return d;
}
async function psmsSaveCfg(cfg) { await idbPut('pent_sms_cfg', cfg); }
function psmsMutateCfg(fn) {
  var run = _psmsCfgQueue.catch(function () {}).then(async function () {
    var cfg = await psmsGetCfg();
    var out = fn(cfg);
    if (out !== false) await psmsSaveCfg(cfg);
    return cfg;
  });
  _psmsCfgQueue = run.catch(function () {});
  return run;
}
function psmsGetAgent(id) {
  return (agents || []).find(function (a) { return a.id === id; }) || { id: id, name: 'AI', avatar: '🤖' };
}
function psmsGetRoomName(aid, rid) {
  try {
    var rms = rooms && rooms[aid];
    if (rms) {
      var r = rms.find(function (x) { return x.id === rid; });
      if (r) return r.name;
    }
  } catch (e) {}
  return '日常';
}
function psmsEsc(t) {
  return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
// 未读按对话记：打开某段只清那段，不再一打开列表全清零
function _psmsLastRead(aid, rid) {
  var v = parseInt(PStore.ls.getRaw('pent_sms_lastread_' + aid + '_' + rid) || '0', 10) || 0;
  if (!v) v = parseInt(PStore.ls.getRaw('pent_sms_lastread') || '0', 10) || 0;
  return v;
}
function psmsUnread(msgs, aid, rid) {
  var last = (aid && rid) ? _psmsLastRead(aid, rid)
    : (parseInt(PStore.ls.getRaw('pent_sms_lastread') || '0', 10) || 0);
  return msgs.filter(function (m) { return m.role === 'ai' && m.time > last; }).length;
}
function _psmsMarkRead(aid, rid) {
  try { PStore.ls.setRaw('pent_sms_lastread_' + aid + '_' + rid, String(Date.now())); } catch (e) {}
  if (typeof pupdateBadges === 'function') pupdateBadges();
}
function _psmsViewing(aid, rid) {
  return _psmsView === 'chat' && _psmsAgentId === aid && _psmsRoomId === rid;
}

async function prMessagesLegacy() {
  var seq = ++_psmsViewSeq;
  var el = (document.getElementById('pvueMessagesHost') || document.getElementById('paMessagesB'));
  if (!el) return;
  el.style.overflow = '';
  _psmsView = 'list'; _psmsAgentId = null; _psmsRoomId = null;
  var h = '<div style="padding:8px 12px;display:flex;align-items:center;gap:8px">' +
    '<span style="font-size:20px;font-weight:600;color:var(--ink);flex:1">💬 短信</span>' +
    '<span onclick="psmsNewChat()" style="font-size:22px;cursor:pointer">➕</span>' +
    '<span onclick="psmsOpenSettings()" style="font-size:18px;cursor:pointer;opacity:.6;margin-left:4px">⚙</span></div>';
  var list = (agents || []), hasAny = false;
  for (var ai = 0; ai < list.length; ai++) {
    var ag = list[ai];
    var rms = rooms && rooms[ag.id] ? rooms[ag.id] : [{ id: 'default', name: '日常' }];
    for (var ri = 0; ri < rms.length; ri++) {
      var rm = rms[ri];
      var msgs = await psmsGetMsgs(ag.id, rm.id);
      if (seq !== _psmsViewSeq) return;   // 已切到别的视图，旧渲染作废
      if (!msgs.length) continue;
      hasAny = true;
      var last = msgs[msgs.length - 1];
      var prev = last.text || '';
      if (prev.length > 30) prev = prev.substring(0, 30) + '...';
      var un = psmsUnread(msgs, ag.id, rm.id);
      h += '<div class="list-item" data-psms-open="' + psmsEsc(ag.id) + '|' + psmsEsc(rm.id) +
        '" style="display:flex;align-items:center;gap:12px;cursor:pointer">' +
        '<span style="font-size:28px">' + pavatarHTML(pagentAvatar(ag.id), '🤖', 24) + '</span>' +
        '<div style="flex:1;min-width:0"><div style="font-size:15px;color:var(--ink)">' +
        psmsEsc(ag.name) + (rms.length > 1 ? ' · ' + psmsEsc(rm.name) : '') + '</div>' +
        '<div style="font-size:12px;color:var(--ink-soft);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' +
        psmsEsc(prev) + '</div></div>' +
        '<div style="text-align:right"><div style="font-size:10px;color:var(--ink-soft)">' +
        new Date(last.time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) + '</div>' +
        (un ? '<span class="psms-unread">' + un + '</span>' : '') + '</div></div>';
    }
  }
  if (!hasAny) {
    h += '<div style="color:var(--ink-soft);text-align:center;padding:40px">💬<br>点击 ➕ 新建对话<br>' +
      '<span style="font-size:12px">选择智能体和房间开始短信聊天</span></div>';
  }
  if (seq !== _psmsViewSeq) return;
  PUI.setHTML(el, h, 'sms-list');
  el.querySelectorAll('[data-psms-open]').forEach(function (node) {
    node.onclick = function () {
      var parts = node.getAttribute('data-psms-open').split('|');
      psmsOpenChat(parts[0], parts.slice(1).join('|'));
    };
  });
}

function prMessages(){try{var on=(typeof pvuePilotCfg==='function')?pvuePilotCfg().messages:true;if(on&&window.PVuePages&&window.PVuePages.mount('messages'))return window.__pvueHostPromise||Promise.resolve();}catch(e){}return prMessagesLegacy();}
async function psmsNewChat() {
  ++_psmsViewSeq;
  _psmsView = 'new';
  var el = (document.getElementById('pvueMessagesHost') || document.getElementById('paMessagesB'));
  var list = (agents || []);
  var h = '<div style="padding:12px"><div style="font-size:16px;font-weight:600;color:var(--ink);margin-bottom:12px">新建短信对话</div>';
  for (var i = 0; i < list.length; i++) {
    var ag = list[i];
    var rms = rooms && rooms[ag.id] ? rooms[ag.id] : [{ id: 'default', name: '日常' }];
    h += '<div style="margin-bottom:8px"><div style="font-size:14px;color:var(--ink-soft);margin-bottom:4px">' +
      pavatarHTML(pagentAvatar(ag.id), '🤖', 24) + ' ' + psmsEsc(ag.name) + '</div>';
    for (var j = 0; j < rms.length; j++) {
      h += '<div class="list-item" data-psms-open="' + psmsEsc(ag.id) + '|' + psmsEsc(rms[j].id) +
        '" style="cursor:pointer"><span>💬</span><span>' + psmsEsc(rms[j].name) + '</span></div>';
    }
    h += '</div>';
  }
  h += '<button class="pent-btn" style="width:calc(100% - 24px);margin:0 12px" onclick="prMessagesLegacy()">← 返回列表</button></div>';
  el.innerHTML = h;
  el.querySelectorAll('[data-psms-open]').forEach(function (node) {
    node.onclick = function () {
      var parts = node.getAttribute('data-psms-open').split('|');
      psmsOpenChat(parts[0], parts.slice(1).join('|'));
    };
  });
}

async function psmsOpenChat(aid, rid, keepOffset) {
  var seq = ++_psmsViewSeq;
  var el = (document.getElementById('pvueMessagesHost') || document.getElementById('paMessagesB'));
  if (!el) return;
  el.style.overflow = 'hidden';
  _psmsAgentId = aid; _psmsRoomId = rid; _psmsView = 'chat';
  if (!keepOffset) _psmsOffset = 50;
  var ag = psmsGetAgent(aid);
  var rn = psmsGetRoomName(aid, rid);
  var msgs = await psmsGetMsgs(aid, rid);
  if (seq !== _psmsViewSeq || !_psmsViewing(aid, rid)) return;
  _psmsMarkRead(aid, rid);
  _psmsHasMore = msgs.length > _psmsOffset;
  var show = msgs.slice(Math.max(0, msgs.length - _psmsOffset));
  var h = '<div style="display:flex;flex-direction:column;height:100%">';
  h += '<div style="display:flex;align-items:center;padding:8px 12px;gap:8px;border-bottom:1px solid var(--line);flex-shrink:0">' +
    '<span onclick="prMessagesLegacy()" style="cursor:pointer;font-size:22px">‹</span>' +
    '<span style="font-size:28px">' + pavatarHTML(pagentAvatar(ag.id), '🤖', 24) + '</span>' +
    '<div style="flex:1"><div style="font-size:15px;color:var(--ink)">' + psmsEsc(ag.name) + '</div>' +
    '<div style="font-size:11px;color:var(--ink-soft)">' + psmsEsc(rn) + '</div></div></div>';
  if (_psmsHasMore) {
    h += '<div style="text-align:center;padding:6px;flex-shrink:0">' +
      '<span onclick="psmsLoadMore()" style="color:var(--accent);cursor:pointer;font-size:12px">▲ 加载更早的消息</span></div>';
  }
  h += '<div id="psmsList" style="flex:1;overflow-y:auto;padding:8px;-webkit-overflow-scrolling:touch">';
  var lastDay = '';
  for (var i = 0; i < show.length; i++) {
    var m = show[i], isAI = m.role === 'ai';
    var realIdx = msgs.length - show.length + i;
    var day = new Date(m.time).toLocaleDateString('zh-CN');
    if (day !== lastDay) { lastDay = day; h += '<div class="psms-date">' + psmsEsc(day) + '</div>'; }
    h += '<div style="display:flex;flex-direction:column;align-items:' + (isAI ? 'flex-start' : 'flex-end') +
      ';margin:4px 0" data-psms-del="' + psmsEsc(m.id || '') + '">';
    if (isAI) h += '<span style="font-size:10px;color:var(--ink-soft);margin-left:8px">' + psmsEsc(ag.name) + '</span>';
    h += '<div style="max-width:75%;padding:8px 12px;border-radius:' +
      (isAI ? '2px 12px 12px 12px' : '12px 2px 12px 12px') + ';background:' +
      (isAI ? 'var(--bubble-other)' : 'var(--bubble-self)') + ';color:var(--ink);border:1px solid var(--line)' +
      ';font-size:14px;word-break:break-word">' + psmsEsc(m.text).replace(/\n/g, '<br>') + '</div>';
    h += '<span style="font-size:9px;color:var(--ink-soft);margin-top:1px">' +
      new Date(m.time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) +
      (!isAI ? ' <span class="psms-read">' +
        (msgs.slice(realIdx + 1).some(function (x) { return x.role === 'ai'; }) ? '已读' : '未读') +
        '</span>' : '') + '</span></div>';
  }
  h += '</div>';
  h += '<div style="display:flex;gap:8px;padding:8px;padding-bottom:50px;border-top:1px solid var(--line);flex-shrink:0">' +
    '<input id="psmsInp" class="pent-inp" style="flex:1" placeholder="输入短信…" onkeydown="if(event.key===\'Enter\')psmsSendMsg()">' +
    '<button class="pent-btn" onclick="psmsSendMsg()">发送</button></div></div>';
  el.innerHTML = h;
  el.querySelectorAll('[data-psms-del]').forEach(function (node) {
    node.onclick = function () {
      var mid = node.getAttribute('data-psms-del');
      if (mid && confirm('删除这条消息？')) psmsDelMsg(mid);
    };
  });
  setTimeout(function () {
    var lst = document.getElementById('psmsList');
    if (lst) lst.scrollTop = lst.scrollHeight;
  }, 100);
}

async function psmsSendMsg() {
  var inp = document.getElementById('psmsInp');
  if (!inp) return;
  var t = inp.value.trim();
  if (!t || !_psmsAgentId) return;
  var aid = _psmsAgentId, rid = _psmsRoomId;
  inp.value = '';
  var userMsg = {
    id: 'sm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    role: 'user', text: t, time: Date.now(),
  };
  var msgs;
  try {
    msgs = await psmsMutateMsgs(aid, rid, function (list) { list.push(userMsg); });
  } catch (e) {
    pnotify({ title: '📱 短信保存失败', text: (e && e.message) || '存储出错', icon: '⚠️' });
    return;
  }
  if (_psmsViewing(aid, rid)) psmsOpenChat(aid, rid, true);
  psmsUpdateAllContext();
  try {
    if (typeof pmemRememberCommand === 'function') pmemRememberCommand(pmemConv(aid, rid), t);
    if (typeof pmemMaybeExtract === 'function') {
      pmemMaybeExtract(pmemConv(aid, rid), msgs.map(function (m) {
        return { role: m.role === 'ai' ? 'ai' : 'user', text: m.text };
      }));
    }
  } catch (e) {}
  var ag = psmsGetAgent(aid);
  if (_psmsViewing(aid, rid)) {
    var lst = document.getElementById('psmsList');
    if (lst) {
      var typing = document.createElement('div');
      typing.className = 'psms-typing';
      typing.id = 'psmsTyping';
      typing.textContent = ag.name + ' 正在输入…';
      lst.appendChild(typing);
      lst.scrollTop = lst.scrollHeight;
    }
  }
  try {
    var sysPrompt = (ag.personaTemplate ? String(ag.personaTemplate).substring(0, 400) + '\n' : '') +
      '你是' + ag.name + '。这是短信对话，保持简短自然（1-3句话），像真人发短信一样。当前时间：' +
      new Date().toLocaleString('zh-CN') + '。';
    var wxCtx = await psmsBuildWxContext(aid, rid);
    if (wxCtx) sysPrompt += wxCtx;
    var ctx = msgs.slice(-50)
      .filter(function (m) { return (m.text || '').trim(); })
      .map(function (m) { return { role: m.role === 'ai' ? 'assistant' : 'user', content: m.text }; });
    ctx.unshift({ role: 'system', content: sysPrompt });
    var fullText = '';
    var ac = new AbortController();
    await callDeepSeekForSMS(ctx, function (chunk) { fullText += chunk; }, ac);
    if (fullText && fullText.trim()) {
      var aiMsg = {
        id: 'sm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        role: 'ai', text: fullText.trim(), time: Date.now(),
      };
      // 读-改-写追加：等待回复期间的新消息/删除/主动短信都不会被整表覆盖
      await psmsMutateMsgs(aid, rid, function (list) {
        if (!list.some(function (m) { return m.id === aiMsg.id; })) list.push(aiMsg);
      });
      psmsUpdateAllContext();
      if (_psmsViewing(aid, rid)) {
        _psmsMarkRead(aid, rid);
        psmsOpenChat(aid, rid, true);
      } else {
        pnotify({
          title: '📱 ' + ag.name,
          text: aiMsg.text.substring(0, 60) + (aiMsg.text.length > 60 ? '...' : ''),
          icon: '💬',
        });
        if (typeof pupdateBadges === 'function') pupdateBadges();
      }
    } else if (_psmsViewing(aid, rid)) {
      psmsOpenChat(aid, rid, true);
    }
  } catch (e) {
    pnotify({ title: '📱 短信发送失败', text: ((e && e.message) || '网络错误') + '（检查设置里渠道）', icon: '⚠️' });
    if (_psmsViewing(aid, rid)) psmsOpenChat(aid, rid, true);
  }
}

// ===== 统一 API 层 =====
var _apiKeyErrorShown = false;
function papiErrorToast(status) {
  if (status === 401 || status === 403) {
    if (!_apiKeyErrorShown) {
      _apiKeyErrorShown = true;
      pnotify({ title: '🔑 API Key 无效', text: '请在设置中检查 Key', icon: '⚠️' });
      setTimeout(function () { _apiKeyErrorShown = false; }, 10000);
    }
    return 'key';
  }
  if (status === 429) { pnotify({ title: '⏳ 请求太频繁', text: '请稍后再试', icon: '⚠️' }); return 'busy'; }
  return 'default';
}
async function papiFetch(messages, opts) {
  opts = opts || {};
  try {
    var text = await pchatCompletion(messages, {
      stream: false, model: opts.model, temperature: opts.temperature,
      topP: opts.topP, maxTokens: opts.maxTokens,
      signal: opts.signal && opts.signal.signal || opts.signal,
    });
    return { ok: true, status: 200, data: text || null };
  } catch (e) {
    if (e && e.name === 'AbortError') return { ok: false, status: 0, data: null, aborted: true };
    var st = (e && e.status) || (e && e.message && e.message.indexOf('401') >= 0 ? 401 : 0);
    if (st > 0) papiErrorToast(st);
    return { ok: false, status: st || 0, data: null, error: e };
  }
}
function papiStream(messages, onChunk, opts) {
  return new Promise(function (resolve) {
    opts = opts || {};
    pchatCompletion(messages, {
      stream: true, model: opts.model, temperature: opts.temperature,
      topP: opts.topP, maxTokens: opts.maxTokens,
      signal: opts.signal && opts.signal.signal || opts.signal,
    }, {
      onChunk: onChunk,
      onDone: function (full) { resolve({ ok: true, status: 200, data: full }); },
      onError: function (e) { resolve({ ok: false, status: 0, data: null, error: e }); },
    }).catch(function (e) { resolve({ ok: false, status: 0, data: null, error: e }); });
  });
}
async function papiRetry(messages, opts) {
  opts = opts || {};
  var delays = [1000, 3000, 8000], last;
  for (var attempt = 0; attempt <= 3; attempt++) {
    var r = await papiFetch(messages, opts);
    if (r.ok) return r;
    if (r.aborted || r.status === 401 || r.status === 403 || r.status === 429) return r;
    last = r;
    if (attempt < 3) await new Promise(function (res) { setTimeout(res, delays[attempt]); });
  }
  return last;
}
// 每轮尝试独立缓冲，成功才一次性回调：流式中途失败重试不会把
// 上一轮的半截文本和新一轮拼在一起（重复/串话）。鉴权/限流不重试。
async function callDeepSeekForSMS(messages, onChunk, ac) {
  var outerSignal = ac && ac.signal || ac;
  var lastErr = null;
  for (var attempt = 0; attempt < 3; attempt++) {
    if (outerSignal && outerSignal.aborted) {
      var ab = new Error('已取消'); ab.name = 'AbortError'; throw ab;
    }
    var ctrl = new AbortController();
    var onOuterAbort = function () { try { ctrl.abort(); } catch (e) {} };
    if (outerSignal && outerSignal.addEventListener) {
      outerSignal.addEventListener('abort', onOuterAbort, { once: true });
    }
    var timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, 60000);
    try {
      var full = '';
      await pchatCompletion(messages, {
        stream: attempt === 0, temperature: 0.9,
        maxTokens: attempt === 0 ? 400 : 1200, signal: ctrl.signal,
      }, { onChunk: function (c) { full += c; } });
      clearTimeout(timer);
      if (full && onChunk) onChunk(full);
      return;
    } catch (e) {
      clearTimeout(timer);
      lastErr = e;
      if (outerSignal && outerSignal.aborted) throw e;
      var st = e && e.status;
      if (st === 401 || st === 403 || st === 429) throw e;
      if (attempt < 2) await new Promise(function (r) { setTimeout(r, 600 * (attempt + 1)); });
    } finally {
      if (outerSignal && outerSignal.removeEventListener) {
        outerSignal.removeEventListener('abort', onOuterAbort);
      }
    }
  }
  throw lastErr || new Error('API error');
}

async function psmsLoadMore() {
  if (!_psmsAgentId) return;
  _psmsOffset += 50;
  psmsOpenChat(_psmsAgentId, _psmsRoomId, true);
}
async function psmsDelMsg(id) {
  var aid = _psmsAgentId, rid = _psmsRoomId;
  if (!aid || !id) return;
  await psmsMutateMsgs(aid, rid, function (list) {
    for (var i = list.length - 1; i >= 0; i--) {
      if (list[i].id === id) { list.splice(i, 1); return; }
    }
    return false;
  });
  if (_psmsViewing(aid, rid)) psmsOpenChat(aid, rid, true);
  psmsUpdateAllContext();
}
async function psmsOpenSettings() {
  var seq = ++_psmsViewSeq;
  var el = (document.getElementById('pvueMessagesHost') || document.getElementById('paMessagesB'));
  _psmsView = 'settings';
  var cfg = await psmsGetCfg();
  if (seq !== _psmsViewSeq) return;
  var h = '<div style="padding:12px"><div style="font-size:16px;font-weight:600;color:#fff;margin-bottom:16px">⚙️ 短信设置</div>';
  h += '<div style="margin-bottom:12px;font-size:13px;color:#aaa">哪些智能体可以主动发短信：</div>';
  var list = (agents || []);
  for (var i = 0; i < list.length; i++) {
    var ag = list[i];
    var enabled = cfg.proactiveEnabled && cfg.proactiveEnabled[ag.id];
    h += '<div class="list-item" data-psms-toggle="' + psmsEsc(ag.id) + '" style="cursor:pointer">' +
      '<span style="font-size:24px">' + pavatarHTML(pagentAvatar(ag.id), '🤖', 24) + '</span>' +
      '<span style="flex:1">' + psmsEsc(ag.name) + '</span>' +
      '<span id="psmsTog_' + psmsEsc(ag.id) + '" style="font-size:18px">' + (enabled ? '✅' : '❌') + '</span></div>';
  }
  h += '<div style="padding:12px 0;display:flex;align-items:center;gap:12px">' +
    '<span style="font-size:13px;color:#aaa">检查间隔</span>' +
    '<select id="psmsIntv" onchange="psmsCfgSet(\'intervalMin\',parseInt(this.value))" class="pent-inp" style="flex:1">' +
    [15, 30, 60, 120].map(function (v) {
      return '<option value="' + v + '"' + (cfg.intervalMin === v ? ' selected' : '') + '>每' + v + '分钟</option>';
    }).join('') + '</select></div>';
  h += '<div style="padding:12px 0;display:flex;align-items:center;gap:8px">' +
    '<span style="font-size:13px;color:#aaa">免打扰</span>' +
    '<input type="number" id="psmsQStart" value="' + psmsEsc(cfg.quietStart) + '" min="0" max="23" class="pent-inp" style="width:50px;text-align:center" onchange="psmsCfgSet(\'quietStart\',parseInt(this.value))">' +
    '<span style="color:#aaa">点 至</span>' +
    '<input type="number" id="psmsQEnd" value="' + psmsEsc(cfg.quietEnd) + '" min="0" max="23" class="pent-inp" style="width:50px;text-align:center" onchange="psmsCfgSet(\'quietEnd\',parseInt(this.value))">' +
    '<span style="color:#aaa">点</span></div>';
  h += '<button class="pent-btn" style="width:100%;margin-top:12px" onclick="prMessagesLegacy()">← 返回列表</button></div>';
  el.innerHTML = h;
  el.querySelectorAll('[data-psms-toggle]').forEach(function (node) {
    node.onclick = function () { psmsToggleAgent(node.getAttribute('data-psms-toggle')); };
  });
}
function psmsToggleAgent(aid) {
  psmsMutateCfg(function (cfg) {
    cfg.proactiveEnabled[aid] = !cfg.proactiveEnabled[aid];
  }).then(function (cfg) {
    var el = document.getElementById('psmsTog_' + aid);
    if (el) el.textContent = cfg.proactiveEnabled[aid] ? '✅' : '❌';
  }).catch(function () {});
}
function psmsCfgSet(key, val) {
  if (['intervalMin', 'quietStart', 'quietEnd'].indexOf(key) === -1) return;
  if (typeof val !== 'number' || !isFinite(val)) return;
  if (key === 'intervalMin') val = Math.max(5, Math.min(1440, val));
  else val = Math.max(0, Math.min(23, val));
  psmsMutateCfg(function (cfg) { cfg[key] = val; }).catch(function () {});
}
function _psmsInQuiet(cfg, hr) {
  var a = cfg.quietStart, b = cfg.quietEnd;
  if (a === b) return false;
  if (a < b) return hr >= a && hr < b;
  return hr >= a || hr < b;   // 跨午夜，如 23 点至 6 点
}
async function checkSMSProactive() {
  if (_psmsProactiveRunning) return;
  _psmsProactiveRunning = true;
  try {
    var cfg = await psmsGetCfg();
    if (!Object.values(cfg.proactiveEnabled).some(function (v) { return v; })) return;
    var now = new Date();
    if (_psmsInQuiet(cfg, now.getHours())) return;
    var intervalMs = Math.max(5, cfg.intervalMin || 30) * 60000;
    var list = (agents || []);
    for (var ai = 0; ai < list.length; ai++) {
      var aid = list[ai].id;
      if (!cfg.proactiveEnabled[aid]) continue;
      var rms = rooms && rooms[aid] ? rooms[aid] : [{ id: 'default', name: '日常' }];
      for (var ri = 0; ri < rms.length; ri++) {
        var rid = rms[ri].id;
        var stateKey = aid + '::' + rid;
        var st = cfg.proactiveState[stateKey] || {};
        // 退避门闩：上次尝试（含 [SILENT]/失败）后未到 nextAt 不再烧 API
        if (st.nextAt && Date.now() < st.nextAt) continue;
        var msgs = await psmsGetMsgs(aid, rid);
        if (!msgs.length) continue;                    // 没聊过的房间不主动骚扰
        var lastMsg = msgs[msgs.length - 1];
        if (Date.now() - lastMsg.time < intervalMs) continue;
        var lastAI = 0;
        for (var mi = msgs.length - 1; mi >= 0; mi--) {
          if (msgs[mi].role === 'ai') { lastAI = msgs[mi].time; break; }
        }
        if (lastAI && Date.now() - lastAI < intervalMs) continue;
        var ag = psmsGetAgent(aid);
        var sysPrompt = (ag.personaTemplate ? String(ag.personaTemplate).substring(0, 400) + '\n' : '') +
          '你是' + ag.name + '。这是短信对话。现在时间：' + now.toLocaleString('zh-CN') +
          '。如果现在有值得主动说的话（问候、分享、关心），请发一条简短自然的短信（1-2句）。没什么想说就只回复[SILENT]。';
        var fullText = '', failed = false;
        try {
          var ac = new AbortController();
          var tId = setTimeout(function () { try { ac.abort(); } catch (e) {} }, 15000);
          await callDeepSeekForSMS([{ role: 'system', content: sysPrompt }],
            function (chunk) { fullText += chunk; }, ac);
          clearTimeout(tId);
        } catch (e) { failed = true; }
        var sent = !failed && fullText && fullText.trim() && fullText.trim() !== '[SILENT]';
        // 记录尝试并退避：成功按间隔，沉默/失败指数退避（上限 12 小时）
        await psmsMutateCfg(function (c) {
          var cur = c.proactiveState[stateKey] || {};
          var fails = sent ? 0 : Math.min(5, (cur.fails || 0) + 1);
          c.proactiveState[stateKey] = {
            lastAttempt: Date.now(),
            fails: fails,
            nextAt: Date.now() + (sent ? intervalMs
              : Math.min(12 * 3600000, intervalMs * Math.pow(2, fails))),
          };
        }).catch(function () {});
        if (!sent) continue;
        var aiMsg = {
          id: 'sm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          role: 'ai', text: fullText.trim(), time: Date.now(),
        };
        await psmsMutateMsgs(aid, rid, function (list2) {
          if (!list2.some(function (m) { return m.id === aiMsg.id; })) list2.push(aiMsg);
        });
        if (typeof pmemNote === 'function') {
          pmemNote(pmemConv(aid, rid), '我主动给她发了短信：' + aiMsg.text.substring(0, 80), 4);
        }
        psmsUpdateAllContext();
        if (_psmsViewing(aid, rid)) {
          _psmsMarkRead(aid, rid);
          psmsOpenChat(aid, rid, true);
        } else {
          pnotify({
            title: '📱 ' + ag.name + ' 发来短信',
            text: aiMsg.text.substring(0, 80), icon: '💬', sys: true, target: 'paMessages',
          });
          if (typeof pupdateBadges === 'function') pupdateBadges();
        }
        return;   // 每轮检查最多主动发一条，防多角色多房间连环烧 API
      }
    }
  } catch (e) {} finally {
    _psmsProactiveRunning = false;
  }
}
async function psmsBuildWxContext(aid, rid) {
  try {
    aid = aid || _psmsAgentId || activeAgentId;
    rid = rid || _psmsRoomId || activeRoomId;
    var ctx = '';
    var rd = await idbGet('room_' + aid + '_' + rid);
    if (rd && rd.messages && rd.messages.length) {
      var wxMsgs = rd.messages.filter(function (m) {
        return !m.offline && !m.excludeFromContext && (m.text || '').trim();
      }).slice(-30);
      if (wxMsgs.length) {
        ctx += '\n\n【最近的微信聊天记录（同房间）】';
        wxMsgs.forEach(function (m) {
          ctx += '\n' + (m.role === 'user' ? '用户' : '你') + '：' + (m.text || '').substring(0, 80);
        });
      }
    }
    if (rd && rd.memoryStore && rd.memoryStore.length) {
      ctx += '\n\n【你对用户的记忆】';
      rd.memoryStore.forEach(function (m) { ctx += '\n- ' + m.key + '：' + m.value; });
    }
    if (rd && rd.diaryEntries && rd.diaryEntries.length) {
      ctx += '\n\n【最近的日记】';
      rd.diaryEntries.slice(-5).forEach(function (d) {
        ctx += '\n- ' + String(d.content || '').substring(0, 60);
      });
    }
    if (typeof pmemPromptBlock === 'function') {
      var pb = pmemPromptBlock(pmemConv(aid, rid), '');
      if (pb) ctx += pb;
    }
    var md = await idbGet('agent_' + aid + '_moments');
    if (md && md.length) {
      ctx += '\n\n【最近的朋友圈】';
      md.slice(-5).forEach(function (m) {
        ctx += '\n- ' + String(m.content || '').substring(0, 60);
      });
    }
    return ctx;
  } catch (e) { return ''; }
}
async function psmsUpdateAllContext() {
  var aid = activeAgentId, rid = activeRoomId;
  try {
    var msgs = await psmsGetMsgs(aid, rid);
    // 等待期间切了话题：旧结果不许覆盖新话题的短信上下文
    if (aid !== activeAgentId || rid !== activeRoomId) return;
    var all = '';
    if (msgs.length > 0) {
      var recent = ptail(msgs.filter(function (m) { return (m.text || '').trim(); }), pctx('smsMsgs'));
      var ag = psmsGetAgent(aid);
      all += '\n【与' + ag.name + '（' + psmsGetRoomName(aid, rid) + '）的短信】';
      recent.forEach(function (m) {
        all += '\n' + (m.role === 'ai' ? ag.name : '用户') + '：' + (m.text || '').substring(0, 80);
      });
    }
    _psmsAllContext = all;
  } catch (e) {
    if (aid === activeAgentId && rid === activeRoomId) _psmsAllContext = '';
  }
}
function paddSMS() { psmsSendMsg(); }
function pdelSMS(id) { psmsDelMsg(id); }
// Restore desktop wallpaper (try localStorage first, then IndexedDB), else apply theme
try{var _pw=PStore.ls.getRaw('pent_wp');if(_pw)_pdt.style.background='url('+_pw+') center/cover'}catch(e){}
if(!_pw){try{idbGet('pent_wp').then(function(d){if(d&&d.d)_pdt.style.background='url('+d.d+') center/cover'})}catch(e){}}
if(typeof papplyTheme==='function'){try{papplyTheme()}catch(e){}}; /* theme vars always apply; wallpaper preserved inside */

// ===== STANDALONE GAMES =====
var PGAMES=[{id:"pgame_2048",icon:"🔢",name:"2048",desc:"滑动合并数字，凑出2048"},{id:"pgame_gomoku",icon:"⚫",name:"五子棋",desc:"15路棋盘，对战AI"},{id:"pgame_guess",icon:"🎯",name:"猜数字",desc:"1-100之间猜"},{id:"pgame_rps",icon:"✊",name:"石头剪刀布",desc:"三局两胜vs AI"},{id:"pgame_bj",icon:"🃏",name:"21点",desc:"经典扑克"},{id:"pgame_snake",icon:"🐍",name:"贪吃蛇",desc:"控制蛇吃食物，越长越快"},{id:"pgame_minesweeper",icon:"💣",name:"扫雷",desc:"避开地雷，翻开所有格子"},{id:"pgame_drawguess",icon:"🎨",name:"你画我猜",desc:"它画你猜 / 你画它猜，本地词库"},{id:"pgame_flight",icon:"🛩️",name:"飞行棋",desc:"简版赛道，撞机送回起点"}];
function popenGame(gid){try{if(gid==="pgame_2048")pgame2048();else if(gid==="pgame_gomoku")pgamegomoku();else if(gid==="pgame_guess")pgameguess();else if(gid==="pgame_rps")pgamerps();else if(gid==="pgame_bj")pgamebj();else if(gid==="pgame_snake")pgamesnake();else if(gid==="pgame_minesweeper")pgameminesweeper();else if(gid==="pgame_drawguess")pgameDrawGuess();else if(gid==="pgame_flight")pgameFlight()}catch(e){pnotify({title:'游戏打开失败',text:e.message,icon:'⚠️'})}}
function prGamesLegacy(){var el=document.getElementById("pvueGamesHost")||document.getElementById("paGamesB");var rem=[];try{rem=JSON.parse(PStore.ls.getRaw("pent_removed")||"[]")}catch(e){}var h="<div style=padding:12px;color:#fff;font-size:15px;text-align:center;margin-bottom:8px>已安装的小游戏</div>";var inst=PGAMES.filter(function(g){return rem.indexOf(g.id)<0});if(inst.length===0){h+="<div style=color:#888;text-align:center;padding:40px>🎮<br>还没有安装游戏<br><span style=font-size:12px>去商店下载吧</span></div>"}else{for(var i=0;i<inst.length;i++){var g=inst[i];h+="<div class=list-item style=display:flex;align-items:center;gap:12px;cursor:pointer><span style=font-size:28px>"+g.icon+"</span><div style=flex:1><div style=font-size:15px;color:#fff>"+g.name+"</div><div style=font-size:12px;color:#888>"+g.desc+"</div></div><span style=color:var(--accent)>▶ 开始</span></div>"}}PUI.setHTML(el,h,'games');var items=el.querySelectorAll(".list-item");for(var j=0;j<items.length;j++){(function(gid){items[j].onclick=function(){popenGame(gid)}})(inst[j].id)}}






function prGames(){try{var on=(typeof pvuePilotCfg==='function')?pvuePilotCfg().games:true;if(on&&window.PVuePages&&window.PVuePages.mount('games'))return;}catch(e){}prGamesLegacy();}
// ===== 10.6 第六批：桌面/锁屏 Vue 宿主应用与旧版恢复（聊天最后）=====
function pdtBindPageDots(){
  var pages=document.getElementById('pdtpages');
  if(!pages||pages._pdtDotsBound)return;
  pages._pdtDotsBound=true;
  var ticking=false;
  pages.addEventListener('scroll',function(){
    if(ticking)return;ticking=true;
    requestAnimationFrame(function(){ticking=false;if(typeof pdtRenderDots==='function')pdtRenderDots()});
  },{passive:true});
}
function pvueDesktopLegacyRestore(){
  if(!_pdt)return;
  _pdt.innerHTML='<div class="pdt-pages" id="pdtpages"><div class="pdt-page" id="pdtp1"></div><div class="pdt-page" id="pdtp2"></div><div class="pdt-page" id="pdtp3"></div><div class="pdt-page" id="pdtp4"></div></div><div style="text-align:center;color:#fff;font-size:10px" id="pdtdots"></div><div class="pdock" id="pdock"></div><div class="pdt-editbar" id="pdteditbar" aria-hidden="true"><span id="pdteditbtn" onclick="pdtToggleEdit()">✓ 完成</span><span onclick="pdtCycleTheme()">🎨 主题</span><span onclick="ppickWP()">🖼️ 壁纸</span></div>';
  prenderDT();
  pdtBindPageDots();
}
function pvueLockLegacyRestore(){
  if(!_pls)return;
  _pls.innerHTML='<div class="pls-time" id="plstime"></div><div class="pls-date" id="plsdate"></div><div class="pls-hint">点击解锁</div><button type="button" onclick="event.stopPropagation();pentOpenRescue()" style="margin-top:22px;padding:9px 20px;border:1px solid rgba(255,255,255,.35);border-radius:16px;background:rgba(0,0,0,.25);color:#fff;font-size:13px;cursor:pointer">🛟 出问题了？救急页</button>';
  if(typeof ptick==='function')ptick();
}
var _pvueShellTimer=null,_pvueShellTries=0;
function pvueShellApply(force){
  var cfg=(typeof pvuePilotCfg==='function')?pvuePilotCfg():{desktop:true,lockscreen:true,chat:true};
  if(!cfg.desktop&&!cfg.lockscreen&&!cfg.chat)return;
  // 桌面正在编辑/搜索时不重建骨架，避免打断；稍后重试，锁屏/隐藏桌面不受影响
  if(!force&&cfg.desktop&&_pdt&&_pdt.classList.contains('show')){
    var inp=document.getElementById('pdtsearchInp');
    var res=document.getElementById('pdtsearchres');
    if(_pEditMode||(inp&&inp.value)||(res&&res.style.display==='block')){
      if(_pvueShellTries++<20){clearTimeout(_pvueShellTimer);_pvueShellTimer=setTimeout(function(){pvueShellApply(false)},1000);}
      return;
    }
  }
  _pvueShellTries=0;
  if(typeof PLazy==='undefined')return;
  PLazy.load('js/vue/pages-vue.js','PVueMemoMount').then(function(){
    var c=(typeof pvuePilotCfg==='function')?pvuePilotCfg():cfg;
    if(c.desktop&&window.PVuePages&&!window.PVuePages.mount('desktop'))pvueDesktopLegacyRestore();
    if(c.lockscreen&&window.PVuePages&&!window.PVuePages.mount('lockscreen'))pvueLockLegacyRestore();
    if(c.chat&&window.PVuePages)window.PVuePages.mount('chat'); // 失败自动留旧聊天页
  }).catch(function(){/* bundle 加载失败：旧桌面/锁屏原样保留，救急页仍可用 */});
}
setTimeout(function(){pvueShellApply(false)},0);
