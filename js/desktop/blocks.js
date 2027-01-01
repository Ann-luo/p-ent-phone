// 方案C第1批：桌面积木自由组合（拖动/增删/调尺寸，持久化 pent_block_layout）
var PBLOCK_DEFS={clock:{label:'时钟',size:'xl'},weather:{label:'天气',size:'m'},note:{label:'便签',size:'l'},today:{label:'今日',size:'xl'},calendar:{label:'日历',size:'m'},todo:{label:'待办',size:'m'},search:{label:'搜索',size:'xl'},custom:{label:'自定义',size:'xl'}};
var PBLOCK_SIZES=['s','m','l','xl'];
function pblockCfg(){var c={};try{c=JSON.parse(PStore.ls.getRaw('pent_block_layout')||'{}')||{}}catch(e){c={}}Object.keys(PBLOCK_DEFS).forEach(function(id,i){if(!c[id])c[id]={size:PBLOCK_DEFS[id].size,hidden:false,order:i};if(PBLOCK_SIZES.indexOf(c[id].size)<0)c[id].size=PBLOCK_DEFS[id].size});return c}
function pblockSave(c){try{PStore.ls.setRaw('pent_block_layout',JSON.stringify(c))}catch(e){}}
function pblockWrap(id,html){var c=pblockCfg()[id]||{size:'xl'};return '<section class="pdt-block pdt-block--'+c.size+'" data-block="'+id+'" aria-label="'+PI18n.s(PBLOCK_DEFS[id].label)+' '+PI18n.s('积木')+'">'+html+'<div class="pdt-block-tools" hidden><button type="button" class="pdt-block-drag" aria-label="拖动'+PI18n.s(PBLOCK_DEFS[id].label)+' '+PI18n.s('积木')+'">⠿</button><button type="button" onclick="event.stopPropagation();pblockResize(\''+id+"',-1)\" aria-label=\"缩小\" data-pi-aria-label=\"290f68030501cd\">−</button><span>"+PBLOCK_DEFS[id].label+' · '+c.size.toUpperCase()+'</span><button type="button" onclick="event.stopPropagation();pblockResize(\''+id+"',1)\" aria-label=\"放大\" data-pi-aria-label=\"80f8fbcfa01176\">＋</button><button type=\"button\" onclick=\"event.stopPropagation();pblockToggle('"+id+"')\" aria-label=\"隐藏积木\" data-pi-aria-label=\"411cff3811dcd8\">×</button></div></section>"}
function pblockApply(){var c=pblockCfg();document.querySelectorAll('.pdt-page').forEach(function(page){var blocks=Array.prototype.slice.call(page.querySelectorAll(':scope > .pdt-block'));blocks.sort(function(a,b){return (c[a.dataset.block].order||0)-(c[b.dataset.block].order||0)});blocks.forEach(function(b){var cfg=c[b.dataset.block];b.className='pdt-block pdt-block--'+cfg.size;b.style.display=cfg.hidden?'none':'';var t=b.querySelector('.pdt-block-tools');if(t){t.hidden=!window._pEditMode;var s=t.querySelector('span');if(s)s.textContent=PI18n.s(PBLOCK_DEFS[b.dataset.block].label)+' · '+cfg.size.toUpperCase()}page.insertBefore(b,page.firstChild)});/* insertBefore reverse fix: re-append sorted before first app */var firstApp=page.querySelector(':scope > .papp');blocks.forEach(function(b){if(firstApp)page.insertBefore(b,firstApp);else page.appendChild(b)})});pblockBindDrag();if(typeof pHomeApply==='function')pHomeApply()}
function pblockResize(id,d){var c=pblockCfg(),i=PBLOCK_SIZES.indexOf(c[id].size);c[id].size=PBLOCK_SIZES[Math.max(0,Math.min(3,i+d))];pblockSave(c);pblockApply();if(typeof pdtUpdateWidgets==='function')pdtUpdateWidgets()}
function pblockToggle(id){var c=pblockCfg();c[id].hidden=!c[id].hidden;pblockSave(c);pblockApply();pblockTray(true)}
function pblockMove(id,dir){var c=pblockCfg(),ids=Object.keys(PBLOCK_DEFS).sort(function(a,b){return c[a].order-c[b].order}),i=ids.indexOf(id),j=i+dir;if(j<0||j>=ids.length)return;var t=ids[i];ids[i]=ids[j];ids[j]=t;ids.forEach(function(x,n){c[x].order=n});pblockSave(c);pblockApply()}
function pblockTray(keep){if(!document.getElementById||!document.createElement)return;var old=document.getElementById('pblockTray');if(old&&!keep){old.remove();return}if(old)old.remove();var c=pblockCfg(),hidden=Object.keys(PBLOCK_DEFS).filter(function(id){return c[id].hidden});var d=document.createElement('div');d.id='pblockTray';d.className='pblock-tray';d.innerHTML="<div class=\"pblock-tray-title\"><!--pi:3be7c08c1b437f-->积木盒<!--/pi--></div><div class=\"pblock-tray-hint\"><!--pi:4498fb6b2d670c-->拖动 ⠿ 换位 · −/＋ 调尺寸 · × 收起<!--/pi--></div>"+(hidden.length?hidden.map(function(id){return '<button type="button" onclick="pblockToggle(\''+id+'\')">＋ '+PI18n.s(PBLOCK_DEFS[id].label)+'</button>'}).join(''):"<span><!--pi:8130c4acf9a043-->全部积木都在桌面上<!--/pi--></span>")+"<button type=\"button\" onclick=\"pblockReset()\"><!--pi:77ef57e1d1d3c4-->恢复默认布局<!--/pi--></button><button type=\"button\" onclick=\"document.getElementById('pblockTray').remove()\"><!--pi:3fd47edce45b36-->关闭<!--/pi--></button>";document.body.appendChild(d)}
function pblockReset(){try{PStore.ls.remove('pent_block_layout')}catch(e){}pblockApply();pblockTray(true)}
function pblockBindDrag(){document.querySelectorAll('.pdt-block-drag').forEach(function(handle){if(handle._pbBound)return;handle._pbBound=true;handle.addEventListener('pointerdown',function(e){e.preventDefault();e.stopPropagation();var block=handle.closest('.pdt-block');if(!block)return;block.classList.add('pdt-block-dragging');function move(ev){var el=document.elementFromPoint(ev.clientX,ev.clientY),over=el&&el.closest?el.closest('.pdt-block'):null;if(over&&over!==block&&over.parentNode===block.parentNode){var c=pblockCfg(),ids=Object.keys(PBLOCK_DEFS).sort(function(a,b){return c[a].order-c[b].order}),from=ids.indexOf(block.dataset.block),to=ids.indexOf(over.dataset.block);ids.splice(from,1);ids.splice(to,0,block.dataset.block);ids.forEach(function(x,n){c[x].order=n});pblockSave(c);pblockApply()}}function up(){block.classList.remove('pdt-block-dragging');document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',up)}document.addEventListener('pointermove',move);document.addEventListener('pointerup',up)})})}

/* v4.6.5 首屏积木编辑：只调同一行比例，不更换首页整套布局。
   分组值附在已有 pent_block_layout 下，备份/旧配置保持兼容。 */
var PHOME_GROUPS={
  clock:{label:'时钟',group:'top',side:1},weather:{label:'天气',group:'top',side:-1},
  music:{label:'音乐',group:'mid',side:1},note:{label:'便签',group:'mid',side:-1},
  memory:{label:'记忆',group:'memory',side:1},today:{label:'今日',group:'today',side:1}
};
function pHomeSizes(){var c=pblockCfg(),s=c.homeSizes||{};return {top:[-1,0,1].indexOf(s.top)>=0?s.top:0,mid:[-1,0,1].indexOf(s.mid)>=0?s.mid:0,memory:[-1,0,1].indexOf(s.memory)>=0?s.memory:0,today:[-1,0,1].indexOf(s.today)>=0?s.today:0}}
function pHomeApply(){
  if(!document.querySelector)return;var h=document.querySelector('.pcherry-home');if(!h)return;
  var s=pHomeSizes(),t=[1.36,1.54,1.68],m=[1.55,1.73,1.88],r=[0.94,1.04,1.14],d=[82,94,107];
  h.style.setProperty('--af-top-cols','minmax(0,'+t[s.top+1]+'fr) minmax(0,1fr)');
  h.style.setProperty('--af-mid-cols','minmax(0,'+m[s.mid+1]+'fr) minmax(0,.9fr)');
  h.style.setProperty('--af-memory-cols','minmax(0,'+r[s.memory+1]+'fr) minmax(0,1.20fr)');
  h.style.setProperty('--af-today-fr',d[s.today+1]+'fr');
}
function pHomeCloseAdjust(){
  var d=document.getElementById('pHomeAdjust');if(d)d.remove();
  if(typeof PRouter!=='undefined')PRouter.remove('sheet:pHomeAdjust');
}
function pHomeSetSize(key,size){
  var g=PHOME_GROUPS[key];if(!g||[-1,0,1].indexOf(size)<0)return;
  var c=pblockCfg();c.homeSizes=pHomeSizes();c.homeSizes[g.group]=size*g.side;pblockSave(c);pHomeApply();
  var d=document.getElementById('pHomeAdjust');if(d)d.querySelectorAll('[data-home-size]').forEach(function(b){b.setAttribute('aria-pressed',String(+b.dataset.homeSize===size))})
}
function pHomeOpenAdjust(node){
  if(!node||!node.classList||typeof _pEditMode==='undefined'||!_pEditMode)return;
  var key=Object.keys(PHOME_GROUPS).find(function(k){return node.classList.contains('pcherry-'+k)});if(!key)return;
  pHomeCloseAdjust();var g=PHOME_GROUPS[key],size=pHomeSizes()[g.group]*g.side;
  var d=document.createElement('div');d.id='pHomeAdjust';d.className='af-home-adjust';d.setAttribute('role','dialog');d.setAttribute('aria-label',PI18n.t("f65c42a2540bef")+g.label+PI18n.t("783d638053ea18"));
  d.innerHTML="<div class=\"af-home-adjust-head\"><b><!--pi:17ce48288babdb-->调整 ·<!--/pi--> "+g.label+"</b><button type=\"button\" data-home-close><!--pi:c0b3fbff51ccc4-->完成<!--/pi--></button></div><p>"+(key==='today'?PI18n.t("969d610878b159"):PI18n.t("bcf8772346bc07"))+'</p><div class="af-home-size-row">'+[-1,0,1].map(function(x){return '<button type="button" data-home-size="'+x+'" aria-pressed="'+(size===x)+'">'+(x===-1?PI18n.t("5d63d587b0b05a"):x===0?PI18n.t("6bea77acefb364"):PI18n.t("051a34d53a739b"))+'</button>'}).join('')+'</div>';
  d.addEventListener('click',function(e){var b=e.target.closest('[data-home-size]');if(b){pHomeSetSize(key,+b.dataset.homeSize);return}if(e.target.closest('[data-home-close]'))pHomeCloseAdjust()});
  document.body.appendChild(d);if(typeof PRouter!=='undefined')PRouter.push('sheet:pHomeAdjust',pHomeCloseAdjust);
}
