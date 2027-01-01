// ===== js/chat/scroll-btns.js — 聊天滚动按钮 =====
// 阶段1拆分: 原 index.html 内联脚本第 65-79 行, 顺序与全局作用域不变。


        var _scrollBtnsTimer = null;
        var _showScrollBtns = function() {
          var s = document.getElementById('scrollBtns');
          s.style.display = 'flex'; clearTimeout(_scrollBtnsTimer);
          _scrollBtnsTimer = setTimeout(function() { s.style.display = 'none'; }, 2500);
        };
        document.getElementById('messages').addEventListener('scroll', _showScrollBtns);
        document.getElementById('messages').addEventListener('mouseenter', _showScrollBtns);
        document.getElementById('scrollBtns').addEventListener('mouseenter', function() { clearTimeout(_scrollBtnsTimer); });
        document.getElementById('scrollBtns').addEventListener('mouseleave', function() { this.style.display = 'none'; });
      




// ── v4.6.7: keyboard/viewport scroll anchors ──
// Input focus is not an instruction to jump to the latest message. Capture the
// reading state before resizing; resize in either direction reuses that anchor.
(function () {
  var states = new WeakMap(), tracked = new Set(), prevH = 0, baseH = 0, kbOpen = false;
  var SELECTOR = '#messages,#psmsList,#pgroupChatOvBody,#pcallLog,#pforumPostBody,#momentsList,#paCottageB';
  var READ_ONLY = /^(momentsList|paCottageB)$/;
  var observer = typeof ResizeObserver === 'function' ? new ResizeObserver(function(entries) {
    entries.forEach(function(entry) {
      var el=entry.target,s=states.get(el);
      if(!s||!visible(el))return;
      if(s.key!==key(el)){reset(el,s);return}
      if(s.height!==el.clientHeight){begin(el,s);restore(el,s);settle(el,s)}
    });
  }) : null;
  function isEditable(el) {
    return !!el && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' ||
      (el.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset|file|color|range|hidden)$/i.test(el.type || 'text')) ||
      el.isContentEditable);
  }
  function visible(el) {
    if(!el||!el.isConnected||!el.clientHeight||!el.getClientRects().length)return false;
    if(el.id==='messages'){var pg=document.getElementById('pageChat');if(pg&&!pg.classList.contains('active'))return false}
    return true;
  }
  function key(el) {
    try {
      if(el.id==='messages')return typeof _winTopicKey==='function'?_winTopicKey():'main';
      if(el.id==='psmsList')return String(_psmsAgentId)+'/'+String(_psmsRoomId);
      if(el.id==='pgroupChatOvBody')return (document.getElementById('pgroupChatOv')||{dataset:{}}).dataset.gid||'group';
      if(el.id==='pforumPostBody')return String(_pforumPost);
      if(el.id==='momentsList'||el.id==='paCottageB')return typeof _winTopicKey==='function'?_winTopicKey():'feed';
    }catch(e){}
    return el.id;
  }
  function atRealEnd(el){
    if(READ_ONLY.test(el.id))return false;
    if(el.id==='messages'&&typeof pmsgWindowState==='function'){var w=pmsgWindowState();if(w.end!=null&&w.end<w.total)return false}
    return true;
  }
  // Use the first visible row (binary search for chat lists) when the layout
  // changes. A pixel offset fallback also handles a transient replaced node.
  function children(el){
    if(el.id==='pgroupChatOvBody'){var inner=document.getElementById('pgroupChatBody');if(inner&&el.contains(inner))return inner.children}
    if(el.id==='pforumPostBody'){
      var all=[];Array.prototype.forEach.call(el.children,function(n){
        if(n.hasAttribute('data-forum-replies'))Array.prototype.push.apply(all,n.children);else all.push(n);
      });return all;
    }
    return el.children;
  }
  function rowId(node){return node&&(node.getAttribute('data-msg-id')||node.getAttribute('data-psms-del')||node.getAttribute('data-chat-anchor')||node.getAttribute('data-mid')||node.id)||null}
  function snapshot(el,withRow){
    var top=el.scrollTop, h=el.clientHeight, sh=el.scrollHeight;
    var a={top:top,height:h,scrollHeight:sh,follow:atRealEnd(el)&&sh-top-h<=72,node:null,id:null,offset:0};
    if(withRow&&!a.follow&&h>0){
      var rows=children(el),r=el.getBoundingClientRect(),lo=0,hi=rows.length-1,idx=-1;
      if(hi>=0&&rows[hi].id==='typing'&&!rows[hi].classList.contains('show'))hi--;
      while(lo<=hi){var mid=(lo+hi)>>1,b=rows[mid].getBoundingClientRect();if(b.bottom>r.top+1){idx=mid;hi=mid-1}else lo=mid+1}
      if(idx>=0){var node=rows[idx];a.node=node;a.id=rowId(node);a.offset=node.getBoundingClientRect().top-r.top}
    }
    return a;
  }
  function findRow(el,a){
    if(a.node&&a.node.isConnected&&el.contains(a.node))return a.node;
    if(!a.id)return null;var rows=children(el);
    for(var i=0;i<rows.length;i++)if(rowId(rows[i])===a.id)return rows[i];
    return null;
  }
  function write(el,a){
    if(!visible(el)||!a)return;
    function setTop(top){
      top=Math.max(0,Math.min(top,el.scrollHeight-el.clientHeight));
      if(Math.abs(el.scrollTop-top)<1)return;
      if(el.id==='messages'&&typeof _winSuppressScrollUntil!=='undefined')_winSuppressScrollUntil=Date.now()+180;
      el.scrollTop=top;
    }
    if(a.follow&&atRealEnd(el)){
      if(el.id==='messages'&&typeof _winFollow!=='undefined')_winFollow=true;
      setTop(el.scrollHeight);
    }else{
      var n=findRow(el,a),top=a.top;
      if(n)top=el.scrollTop+n.getBoundingClientRect().top-el.getBoundingClientRect().top-a.offset;
      setTop(top);
      if(el.id==='messages'&&typeof _winFollow!=='undefined')_winFollow=false;
    }
  }
  function reset(el,s){
    clearTimeout(s.timer);s.pending=null;s.height=el.clientHeight;s.key=key(el);s.snap=snapshot(el,true);s.userUntil=0;
  }
  function ensure(el){
    if(!visible(el))return null;
    var s=states.get(el);
    if(!s){
      s={key:key(el),height:el.clientHeight,snap:snapshot(el,true),pending:null,timer:null,userUntil:0,raf:0};
      states.set(el,s);tracked.add(el);if(observer)observer.observe(el);
      el.addEventListener('scroll',function(){
        if(!visible(el))return;
        if(s.key!==key(el)){reset(el,s);return}
        if(s.raf)return;
        s.raf=requestAnimationFrame(function(){
          s.raf=0;if(!visible(el))return;
          // Browser can clamp scrollTop before resize event/ResizeObserver fires.
          // Do not replace the old snapshot with this transitional geometry.
          if(s.height!==el.clientHeight){if(Date.now()<s.userUntil){s.height=el.clientHeight;s.snap=snapshot(el,true);s.pending=null}else{begin(el,s);restore(el,s);settle(el,s)}return}
          if(s.pending&&Date.now()>=s.userUntil)return;
          s.snap=snapshot(el,true);
        });
      },{passive:true});
    }else if(s.key!==key(el))reset(el,s);
    return s;
  }
  function begin(el,s){
    if(!s.pending){
      // Use a pre-resize snapshot even if native adjustResize already updated
      // the DOM before window/visualViewport fired.
      s.pending=s.height===el.clientHeight?snapshot(el,true):s.snap;
    }
    clearTimeout(s.timer);
  }
  function restore(el,s){
    if(!s||!s.pending||s.key!==key(el)||!visible(el))return;
    if(Date.now()<s.userUntil){s.pending=null;s.height=el.clientHeight;s.snap=snapshot(el,true);return}
    write(el,s.pending);s.height=el.clientHeight;
  }
  function settle(el,s){
    clearTimeout(s.timer);s.timer=setTimeout(function(){
      if(!visible(el)||s.key!==key(el)){s.pending=null;return}
      restore(el,s);s.pending=null;s.height=el.clientHeight;s.snap=snapshot(el,true);
    },220);
  }
  function targets(){
    tracked.forEach(function(el){if(!el.isConnected){var s=states.get(el);if(s)clearTimeout(s.timer);if(observer)observer.unobserve(el);tracked.delete(el)}});
    return Array.prototype.slice.call(document.querySelectorAll(SELECTOR)).filter(visible);
  }
  function inputArea(el){
    if(!el)return null;
    switch(el.id){
      case 'msgInput':return document.getElementById('messages');
      case 'psmsInp':return document.getElementById('psmsList');
      case 'pgroupInp':return document.getElementById('pgroupChatOvBody');
      case 'pcallInput':return document.getElementById('pcallLog');
      case 'pforumReplyInp':return document.getElementById('pforumPostBody');
      case 'pcotInp':return document.getElementById('paCottageB');
      default:return el.closest&&el.closest('#momentsList');
    }
  }
  function reveal(el){
    if(!isEditable(el)||document.activeElement!==el)return;
    var vv=window.visualViewport,h=vv?vv.height:window.innerHeight,offset=vv?vv.offsetTop||0:0,r=el.getBoundingClientRect();
    // Fixed chat composer is already visible in the resized flex pane; no
    // unconditional scrollIntoView or scroll-to-bottom on focus.
    if(r.top>=offset-1&&r.bottom<=h+offset+1)return;
    var a=inputArea(el),s=a&&ensure(a);
    try{el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'auto'})}catch(e){try{el.scrollIntoView(false)}catch(x){}}
    if(a&&s&&READ_ONLY.test(a.id)){s.pending=null;s.height=a.clientHeight;s.snap=snapshot(a,true)}
  }
  var frame=0,transition=0;
  function applyH(){
    var vv=window.visualViewport,h=vv?vv.height:window.innerHeight;if(!h)return;
    h=Math.round(h);var edit=isEditable(document.activeElement),changed=h!==prevH;
    if(!baseH||(!edit&&!kbOpen)||h>baseH)baseH=h;
    // Android WebView adjustResize may report innerHeight === visualViewport.
    var kb=Math.max(0,Math.round(window.innerHeight-h-(vv?vv.offsetTop||0:0)),(edit||kbOpen)?baseH-h:0);
    var opening=kb>80;if(!opening&&!edit)baseH=h;
    var list=targets().map(function(el){return [el,ensure(el)]});
    if(changed||opening!==kbOpen){
      list.forEach(function(x){begin(x[0],x[1])});
      kbOpen=opening;prevH=h;
      document.documentElement.style.setProperty('--app-h',h+'px');
      document.documentElement.style.setProperty('--kb-h',kb+'px');
      document.body.classList.toggle('pkb-open',opening);
      var gen=++transition;if(frame)cancelAnimationFrame(frame);
      frame=requestAnimationFrame(function(){frame=0;if(gen!==transition)return;list.forEach(function(x){restore(x[0],x[1]);settle(x[0],x[1])})});
    }else{prevH=h}
  }
  function human(e){
    var el=e.target.closest&&e.target.closest(SELECTOR),s=el&&ensure(el);if(!s)return;
    if(e.type==='pointermove'&&!e.buttons&&e.pointerType!=='touch')return;
    // User deliberately scrolls while the keyboard is moving: stop old pinning.
    s.userUntil=Date.now()+500;s.pending=null;clearTimeout(s.timer);s.height=el.clientHeight;s.snap=snapshot(el,true);
  }
  var vv=window.visualViewport;if(vv){vv.addEventListener('resize',applyH);vv.addEventListener('scroll',applyH)}
  window.addEventListener('resize',applyH);
  window.addEventListener('orientationchange',function(){baseH=0;setTimeout(applyH,120)});
  document.addEventListener('touchmove',human,{passive:true});
  document.addEventListener('wheel',human,{passive:true});
  document.addEventListener('pointermove',function(e){if(e.pointerType==='mouse'&&e.buttons)human(e)},{passive:true});
  document.addEventListener('pointerdown',function(e){if(!isEditable(e.target))return;var a=inputArea(e.target),s=a&&ensure(a);if(s&&!s.pending)s.snap=snapshot(a,true)},{passive:true});
  var focusGen=0;
  document.addEventListener('focusin',function(e){
    if(!isEditable(e.target))return;var el=e.target,a=inputArea(el),s=a&&ensure(a);
    if(s&&!s.pending){if(s.height!==a.clientHeight)begin(a,s);else s.snap=snapshot(a,true)}
    var g=++focusGen;applyH();
    [90,260,520].forEach(function(ms){setTimeout(function(){if(g!==focusGen||document.activeElement!==el)return;applyH();reveal(el)},ms)});
  });
  document.addEventListener('focusout',function(){++focusGen;setTimeout(applyH,0)});
  applyH();
  window.__pentKeyboard={applyH:applyH,reveal:reveal,isEditable:isEditable,
    capture:function(el){if(!visible(el))return null;var s=states.get(el);return s&&s.pending&&Date.now()>=s.userUntil&&s.key===key(el)?Object.assign({},s.pending):snapshot(el,true)},
    isAdjusting:function(el){var s=states.get(el);return !!(s&&Date.now()>=s.userUntil&&(s.pending||s.height!==el.clientHeight))},
    restore:function(el,a){if(!a||!visible(el))return;var s=ensure(el);write(el,a);s.height=el.clientHeight;s.snap=snapshot(el,true);if(s.pending){s.pending=a;settle(el,s)}},
    note:function(el,explicitTail){if(!visible(el))return;var s=ensure(el);if(explicitTail){s.pending=null;clearTimeout(s.timer);s.height=el.clientHeight;s.snap=snapshot(el,true);s.snap.follow=atRealEnd(el)}else if(!s.pending){s.height=el.clientHeight;s.snap=snapshot(el,true)}}};
})();
