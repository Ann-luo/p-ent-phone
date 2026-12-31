/* v4.1 主题美术与 App 独特布局标记:只加装饰层/分类,不改功能节点与数据。 */
(function(){
 var ART={moonlight:'assets/moonlight-art.webp',matcha:'assets/matcha-art.webp',pixel:'assets/pixel-art.webp',mist:'assets/mist-art.webp',cherry:'assets/cherry-soda-art.svg'};
 var KIND={paMessages:'letters',paDialer:'dial',paPhotos:'gallery',paFiles:'cabinet',paMusic:'player',paMemo:'paper',paNotify:'inbox',paCalendar:'calendar',paClock:'clock',paCalc:'calc',paWeather:'weather',paMaps:'map',paStore:'shop',paSettings:'console',paMemory:'palace',paCottage:'room',paPet:'pet',paSurprise:'gift',paGroup:'group',paCardShop:'cards',paWorldbook:'book',paGuide:'guide',paGames:'arcade',paCheck:'inspect',paReverse:'reverse',paForum:'forum'};
 function tag(){
  document.querySelectorAll('.pent-app').forEach(function(el){var k=KIND[el.id];if(k&&el.dataset.appKind!==k)el.dataset.appKind=k;
   var head=el.querySelector('.pa-head');if(head&&!head.querySelector('.ptheme-art')){var img=document.createElement('img');img.className='ptheme-art';img.alt='';img.setAttribute('aria-hidden','true');head.appendChild(img)}
  });
  var t=document.body.dataset.ptheme||'matcha';
  document.querySelectorAll('.ptheme-art').forEach(function(img){var src=ART[t]||ART.matcha;if(img.getAttribute('src')!==src)img.setAttribute('src',src)});
 }
 var timer=null;function schedule(){clearTimeout(timer);timer=setTimeout(tag,60)}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',schedule);else schedule();
 new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['data-ptheme']});
 window.pThemeArtRefresh=tag;
})();
