var _pdnum='';
function _pdEsc(t){return String(t==null?'':t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')}
function _pdHist(){try{var a=JSON.parse(PStore.ls.getRaw('pent_calls')||'[]');return Array.isArray(a)?a.filter(function(c){return c&&typeof c==='object'&&c.num!=null}):[]}catch(e){return[]}}
function pdcall(){
  if(!_pdnum){pnotify({title:PI18n.t("34d2ffea619139"),icon:'⚠️'});return}
  var num=_pdnum,start=Date.now();
  var ov=document.createElement('div');
  ov.style.cssText='position:fixed;inset:0;z-index:9999999;background:linear-gradient(180deg,#2c3e50,#1a252f);display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff';
  ov.innerHTML='<div style="font-size:72px;margin-bottom:14px">📞</div><div style="font-size:30px;letter-spacing:2px">'+_pdEsc(num)+'</div>'
    +"<div id=\"pdCallTime\" style=\"color:#bcd;margin:10px 0 36px\"><!--pi:6d6cd8b75338c6-->正在呼叫…<!--/pi--></div>"
    +'<div id="pdHangup" style="width:68px;height:68px;border-radius:50%;background:#e74c3c;line-height:68px;font-size:30px;cursor:pointer;text-align:center;transform:rotate(135deg)">📞</div>'
    +"<div style=\"color:#bcd;font-size:12px;margin-top:12px\"><!--pi:7bd0a69c4ead7d-->模拟通话 · 点红色按钮挂断<!--/pi--></div>";
  document.body.appendChild(ov);
  var iv=setInterval(function(){var el=document.getElementById('pdCallTime');if(!el){clearInterval(iv);return}
    var s=Math.floor((Date.now()-start)/1000);el.textContent=PI18n.t("f21e6cd497782e")+Math.floor(s/60)+':'+String(s%60).padStart(2,'0')},500);
  ov.querySelector('#pdHangup').onclick=function(){
    clearInterval(iv);ov.remove();
    var dur=Math.max(1,Math.round((Date.now()-start)/1000));
    var a=_pdHist();
    a.unshift({num:num,t:start,dur:dur});try{PStore.ls.setRaw('pent_calls',JSON.stringify(a.slice(0,50)))}catch(e){}
    _pdnum='';prDialer();pnotify({title:PI18n.t("a3f9b508f8cc7f"),text:num+' · '+dur+PI18n.t("9dcdc2b289b9d2"),icon:'📞'});
  };
}

function prDialer(){pentVueMount('dialer');}
