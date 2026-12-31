var _pmemoQ='';
function _pmemoEsc(t){return String(t==null?'':t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')}
function pmemoAll(){try{var a=PStore.ls.getJSON('pent_memos',[]);return Array.isArray(a)?a.filter(function(m){return m&&typeof m==='object'&&typeof m.t==='string'}):[]}catch(e){return[]}}
function pmemoSave(a){PStore.ls.setJSON('pent_memos',a)}
function prMemoLegacy(){
  var a=pmemoAll();
  var sorted=a.map(function(m,i){return{m:m,i:i}}).sort(function(x,y){return (y.m.pin?1:0)-(x.m.pin?1:0)||y.m.d-x.m.d});
  var el=document.getElementById('paMemoB');
  var h='<div style="display:flex;gap:8px;margin-bottom:10px"><input id="pmemoInp" class="pent-inp" style="flex:1" placeholder="写备忘录…" onkeydown="if(event.key===\'Enter\')paddMemo()"><button class="pent-btn" onclick="paddMemo()">保存</button></div>'
    +'<input id="pmemoSearch" class="pent-inp" style="width:100%;margin-bottom:12px;box-sizing:border-box" placeholder="🔍 搜索备忘录…" value="'+_pmemoEsc(_pmemoQ)+'" oninput="_pmemoQ=this.value;prMemo();var s=document.getElementById(\'pmemoSearch\');s.focus();s.setSelectionRange(s.value.length,s.value.length)">';
  var shown=sorted.filter(function(x){return !_pmemoQ||x.m.t.indexOf(_pmemoQ)>=0});
  if(!shown.length)h+='<div style="color:var(--ink-soft);text-align:center;padding:36px">📝<br>'+(_pmemoQ?'没有匹配的备忘录':'还没有备忘录，写一条吧')+'</div>';
  shown.forEach(function(x){
    h+='<div class="list-item" style="align-items:flex-start"><span onclick="ppinMemo('+x.i+')" style="cursor:pointer;padding:2px" title="置顶">'+(x.m.pin?'📌':'📍')+'</span>'
      +'<span style="flex:1;word-break:break-word" onclick="peditMemo('+x.i+')">'+_pmemoEsc(x.m.t)+'</span>'
      +'<span style="font-size:11px;color:var(--ink-soft)">'+(isFinite(x.m.d)?new Date(x.m.d).toLocaleDateString():'')+'</span>'
      +'<span onclick="pdelMemo('+x.i+')" style="cursor:pointer;color:#c0392b;padding:2px">✕</span></div>';
  });
  PUI.setHTML(el,h,'memo');
}
function paddMemo(){var inp=document.getElementById('pmemoInp');var t=inp?inp.value.trim():'';if(!t)return;var a=pmemoAll();a.unshift({t:t,d:Date.now()});pmemoSave(a);prMemo()}
function pdelMemo(i){var a=pmemoAll();a.splice(i,1);pmemoSave(a);prMemo()}
function ppinMemo(i){var a=pmemoAll();if(a[i])a[i].pin=!a[i].pin;pmemoSave(a);prMemo()}
function peditMemo(i){var a=pmemoAll();if(!a[i])return;var v=prompt('编辑备忘录：',a[i].t);if(v===null)return;
  if(v.trim()){a[i].t=v.trim();a[i].d=Date.now();pmemoSave(a)}prMemo()}

// ===== 第10.4步 分发器：开关开且 Vue bundle 就绪走试点页，否则旧页 =====
function prMemo(){
  try{
    var on=(typeof pvuePilotCfg==='function')?pvuePilotCfg().memo:true;
    if(on&&window.PVueMemo&&typeof window.PVueMemo.mount==='function'&&window.PVueMemo.mount())return;
  }catch(e){}
  prMemoLegacy();
}
