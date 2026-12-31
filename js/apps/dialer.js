var _pdnum='';
function _pdEsc(t){return String(t==null?'':t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')}
function _pdHist(){try{var a=JSON.parse(PStore.ls.getRaw('pent_calls')||'[]');return Array.isArray(a)?a.filter(function(c){return c&&typeof c==='object'&&c.num!=null}):[]}catch(e){return[]}}
function prDialerLegacy(){
  var hist=_pdHist();
  var h='<div class="pent-dial-d" id="pdd">'+_pdEsc(_pdnum||'输入号码')+'</div><div class="pent-dial-g">'
    +['1','2','3','4','5','6','7','8','9','*','0','#'].map(function(n){return '<button onclick="pdp(\''+n+'\')">'+n+'</button>'}).join('')
    +'</div><div style="display:flex;justify-content:center;align-items:center;gap:28px;margin-top:16px">'
    +'<span style="width:60px;text-align:center"></span>'
    +'<div onclick="pdcall()" style="width:60px;height:60px;border-radius:50%;background:#34c759;line-height:60px;font-size:28px;cursor:pointer;text-align:center">📞</div>'
    +'<div onclick="pdback()" style="width:60px;text-align:center;font-size:24px;cursor:pointer;color:var(--ink-soft)">⌫</div></div>';
  h+='<div style="display:flex;gap:8px;margin-top:18px"><button class="pent-btn" style="flex:1;padding:12px" onclick="pcallStart(\'voice\')">📞 和它语音通话</button><button class="pent-btn" style="flex:1;padding:12px" onclick="pcallStart(\'video\')">📹 和它视频通话</button></div><div style="font-size:12px;color:var(--ink-soft);margin-top:6px;text-align:center">模拟通话，不真拨号</div>';
  if(hist.length){
    h+='<div style="margin-top:20px;font-size:14px;font-weight:600">🕘 通话记录</div>';
    hist.slice(0,20).forEach(function(c,i){
      var num=String(c.num).replace(/[^0-9*#]/g,'').slice(0,20);
      var when=isFinite(c.t)?new Date(c.t).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
      h+='<div class="list-item" onclick="_pdnum=\''+num+'\';prDialer()"><span>📞</span><span style="flex:1">'+_pdEsc(c.num)+'</span>'
        +'<span style="font-size:11px;color:var(--ink-soft)">'+when+(isFinite(c.dur)&&c.dur?' · '+Math.floor(c.dur)+'秒':'')+'</span>'
        +'<span onclick="event.stopPropagation();pdelCall('+i+')" style="color:#c0392b;padding:4px">✕</span></div>';
    });
    h+='<button class="pent-btn" style="width:100%;margin-top:10px" onclick="pclearCalls()">清空通话记录</button>';
  }
  var _pdEl=document.getElementById('paDialerB');if(_pdEl)_pdEl.innerHTML=h;
}
function pdp(n){if(_pdnum.length>=20)return;_pdnum+=n;var el=document.getElementById('pdd');if(el)el.textContent=_pdnum}
function pdback(){_pdnum=_pdnum.slice(0,-1);var el=document.getElementById('pdd');if(el)el.textContent=_pdnum||'输入号码'}
function pdelCall(i){var a=_pdHist();if(i<0||i>=a.length)return;a.splice(i,1);PStore.ls.setRaw('pent_calls',JSON.stringify(a));prDialer()}
function pclearCalls(){PStore.ls.remove('pent_calls');prDialer()}
function pdcall(){
  if(!_pdnum){pnotify({title:'📞 先输入号码',icon:'⚠️'});return}
  var num=_pdnum,start=Date.now();
  var ov=document.createElement('div');
  ov.style.cssText='position:fixed;inset:0;z-index:9999999;background:linear-gradient(180deg,#2c3e50,#1a252f);display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff';
  ov.innerHTML='<div style="font-size:72px;margin-bottom:14px">📞</div><div style="font-size:30px;letter-spacing:2px">'+_pdEsc(num)+'</div>'
    +'<div id="pdCallTime" style="color:#bcd;margin:10px 0 36px">正在呼叫…</div>'
    +'<div id="pdHangup" style="width:68px;height:68px;border-radius:50%;background:#e74c3c;line-height:68px;font-size:30px;cursor:pointer;text-align:center;transform:rotate(135deg)">📞</div>'
    +'<div style="color:#bcd;font-size:12px;margin-top:12px">模拟通话 · 点红色按钮挂断</div>';
  document.body.appendChild(ov);
  var iv=setInterval(function(){var el=document.getElementById('pdCallTime');if(!el){clearInterval(iv);return}
    var s=Math.floor((Date.now()-start)/1000);el.textContent='通话中 '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0')},500);
  ov.querySelector('#pdHangup').onclick=function(){
    clearInterval(iv);ov.remove();
    var dur=Math.max(1,Math.round((Date.now()-start)/1000));
    var a=_pdHist();
    a.unshift({num:num,t:start,dur:dur});try{PStore.ls.setRaw('pent_calls',JSON.stringify(a.slice(0,50)))}catch(e){}
    _pdnum='';prDialer();pnotify({title:'📞 通话结束',text:num+' · '+dur+'秒',icon:'📞'});
  };
}

// ===== 第10.6步 分发器 =====
function prDialer(){
  try{
    var on=(typeof pvuePilotCfg==='function')?pvuePilotCfg().dialer:true;
    if(on&&window.PVuePages&&window.PVuePages.mount('dialer'))return;
  }catch(e){}
  prDialerLegacy();
}
