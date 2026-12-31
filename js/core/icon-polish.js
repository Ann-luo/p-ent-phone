/* v4.0.2 功能 Emoji -> 主题 SVG 图标；聊天消息/表情面板保留 Emoji。 */
(function(){
  var MAP={'📷':'camera','📸':'camera','🖼️':'image','🖼':'image','🎵':'music','🎶':'music','🎧':'music','🔗':'send','📥':'folder','📤':'send','📁':'folder','📂':'folder','🔒':'shield','🔓':'shield','🛟':'shield','❓':'search','📒':'book','📚':'book','📖':'book','✏️':'note','📝':'note','🔄':'sparkle','🧠':'sparkle','🏛️':'book','🏛':'book','💬':'chat','✉️':'chat','📞':'phone','🔔':'bell','⚙️':'gear','⚙':'gear','🌐':'map','📍':'map','🔍':'search','📋':'note','⏰':'clock','📅':'calendar','🗓️':'calendar','⭐':'star','❤️':'heart','❤':'heart','🌙':'moon','☀️':'sun','🎮':'game','💰':'wallet','🃏':'book','🤖':'sparkle','🔌':'gear','💾':'folder','🧪':'sparkle','🧯':'shield','🧱':'folder','🎨':'image','🎁':'sparkle','🐾':'heart','🏠':'heart','👥':'chat','📊':'note','📈':'note','🔎':'search','🎉':'sparkle','🌈':'sun','🫣':'search','🔔':'bell','✅':'shield','➕':'plus','📦':'folder','🗑️':'folder','🗑':'folder'};
  var SEL='button,.list-item,.pui-section,.pa-title,.empty-title,.big-icon,.pui-empty,.settings-sheet .field-row';
  function polish(root){
    if(!root||!root.querySelectorAll||typeof PUI==='undefined')return;
    root.querySelectorAll(SEL).forEach(function(el){
      if(el.dataset.pIconPolished||el.closest('#messages,.bubble,.emoji-panel,.sticker-grid'))return;
      var walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);var node;
      while((node=walker.nextNode())){
        var m=node.nodeValue.match(/^(\s*)(\p{Extended_Pictographic}\uFE0F?)\s*/u);
        if(!m)continue;
        var name=MAP[m[2]];if(!name)continue;
        var span=document.createElement('span');span.innerHTML=PUI.icon(name,{cls:'p-inline-icon'});
        node.nodeValue=node.nodeValue.slice(m[0].length);
        node.parentNode.insertBefore(span.firstChild,node);
        el.dataset.pIconPolished='1';break;
      }
    });
  }
  var timer=null;
  function schedule(){clearTimeout(timer);timer=setTimeout(function(){polish(document.body)},80)}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',schedule);else schedule();
  new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true});
  window.pPolishIcons=polish;
})();
