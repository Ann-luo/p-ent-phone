// Model manager: custom channels in 3 formats, fetch model list from endpoint.
function prModelManager(){
  var el=document.getElementById('paSettingsB'); if(!el)return;
  var prov=pgetActive()||{name:'',format:'openai',apiKey:'',baseUrl:'',model:'',customModels:[]};
  var fmt=pinferFormat(prov);
  var inp='width:100%;padding:11px 12px;border-radius:12px;border:1px solid var(--line);background:var(--cream-card);color:var(--ink);font-size:14px;box-sizing:border-box;min-height:44px';
  var lab='font-size:13px;color:var(--ink-soft);margin:0 0 5px';
  var h='';
  h+="<div style=\"display:flex;align-items:center;padding:0 0 12px;gap:8px\"><span onclick=\"prSettings()\" style=\"cursor:pointer;font-size:22px;min-width:36px\">‹</span><span style=\"font-size:18px;font-weight:600;flex:1\"><!--pi:473d8cfc61d0fd-->🤖 AI 模型管理<!--/pi--></span></div>";
  h+="<div style=\"font-size:12px;color:var(--ink-soft);margin-bottom:14px\"><!--pi:e871aba40fb241-->填 Base URL + Key，点「拉取模型」自动获取列表。支持 OpenAI / Claude / Gemini 三种格式，中转站选对应格式即可。<!--/pi--></div>";
  h+='<div style="margin-bottom:12px"><div style="'+lab+'"><!--pi:c35ffb529d5d4b-->渠道<!--/pi--></div><div style="display:flex;gap:8px"><select id="pmSelect2" onchange="pmSwitch2()" style="'+inp+';flex:1">';
  providerConfigs.forEach(function(p){
    h+='<option value="'+pmEsc(p.id)+'"'+(p.id===activeProviderId?' selected':'')+'>'+pmEsc(p.name)+' · '+PI18n.s(PFORMATS[pinferFormat(p)].name)+(p.apiKey?' ✅':'')+'</option>';
  });
  h+="</select><button class=\"pent-btn\" onclick=\"pmAddChannel2()\"><!--pi:f60e9d2da24d34-->➕ 新增<!--/pi--></button></div></div>";
  h+='<div style="margin-bottom:12px"><div style="'+lab+'"><!--pi:bc407d20b65a70-->渠道名称<!--/pi--></div><input id="pmName2" value="'+pmEsc(prov.name)+'" style="'+inp+'"></div>';
  h+='<div style="margin-bottom:12px"><div style="'+lab+'"><!--pi:77ff2042727b49-->接口格式<!--/pi--></div><select id="pmFormat2" onchange="pmFormatHint2()" style="'+inp+'">';
  Object.keys(PFORMATS).forEach(function(f){
    h+='<option value="'+f+'"'+(f===fmt?' selected':'')+'>'+PI18n.s(PFORMATS[f].name)+'</option>';
  });
  h+="</select><div id=\"pmHint2\" style=\"font-size:11px;color:var(--ink-faint);margin-top:4px\"><!--pi:245443c3f11fe4-->示例：<!--/pi-->"+pmEsc(PI18n.s(PFORMATS[fmt].hint))+'</div></div>';
  h+='<div style="margin-bottom:12px"><div style="'+lab+'">🌐 Base URL</div><input id="pmBase2" value="'+pmEsc(prov.baseUrl)+'" placeholder="'+pmEsc(PI18n.s(PFORMATS[fmt].hint))+'" autocapitalize="off" autocorrect="off" style="'+inp+'"></div>';
  h+='<div style="margin-bottom:12px"><div style="'+lab+'">🔑 API Key</div><input id="pmKey2" type="password" value="'+pmEsc(prov.apiKey)+"\" placeholder=\"输入 Key...\" data-pi-placeholder=\"3fe742ca52612b\" autocapitalize=\"off\" autocorrect=\"off\" style=\""+inp+'"></div>';
  h+="<button class=\"pent-btn\" id=\"pmFetchBtn2\" onclick=\"pmFetchModels2()\" style=\"width:100%;margin-bottom:4px\"><!--pi:a51a23cf37c43e-->🔄 拉取模型列表<!--/pi--></button>";
  h+='<div id="pmFetchStatus2" style="font-size:12px;color:var(--ink-soft);text-align:center;margin-bottom:10px"></div>';
  var models=(prov.customModels||[]).slice();
  if(prov.model&&models.indexOf(prov.model)<0)models.unshift(prov.model);
  h+='<div style="margin-bottom:12px"><div style="'+lab+'"><!--pi:d439569ebf9fb6-->📦 模型<!--/pi-->'+(models.length?'（'+models.length+PI18n.t("0e5129abb2bfe0"):PI18n.t("f80a943f2d983e"))+'</div>';
  if(models.length){
    h+='<select id="pmModel2" onchange="pmSetModel2(this.value)" style="'+inp+'">';
    models.forEach(function(m){h+='<option value="'+pmEsc(m)+'"'+(m===activeModelId?' selected':'')+'>'+pmEsc(m)+'</option>'});
    h+='</select>';
  }else{
    h+='<input id="pmModel2" value="'+pmEsc(prov.model||'')+"\" placeholder=\"手动填写模型名...\" data-pi-placeholder=\"3c8a5be6d24a16\" autocapitalize=\"off\" style=\""+inp+'">';
  }
  h+='</div>';
  h+="<div style=\"display:flex;gap:8px;margin-bottom:12px\"><input id=\"pmAdd2\" placeholder=\"手动添加模型名...\" data-pi-placeholder=\"b9ae1bf4c2ca92\" autocapitalize=\"off\" style=\""+inp+";flex:1\"><button class=\"pent-btn\" onclick=\"pmAddCustom2()\"><!--pi:7a8a11ead50742-->添加<!--/pi--></button></div>";
  h+="<button class=\"pent-btn\" id=\"pmTestBtn2\" onclick=\"pmTestKey2()\" style=\"width:100%;margin-bottom:10px\"><!--pi:36ea9265e06b69-->🔌 测试连接<!--/pi--></button>";
  h+="<button class=\"pent-btn\" onclick=\"pmSave2()\" style=\"width:100%;padding:13px;font-size:16px;font-weight:600;margin-bottom:10px\"><!--pi:ac33d8ba196df7-->💾 保存设置<!--/pi--></button>";
  if(providerConfigs.length>1)h+="<button class=\"pent-btn\" onclick=\"pmDelChannel2()\" style=\"width:100%;background:transparent;color:#c0392b;box-shadow:none;border:1px solid rgba(192,57,43,.4)\"><!--pi:726493901bbd31-->🗑️ 删除这个渠道<!--/pi--></button>";
  el.style.overflow='auto'; PUI.setHTML(el,h,'model');
}
function pmCollect2(){
  var p=pgetActive(); if(!p)return null;
  var g=function(id){var e=document.getElementById(id);return e?e.value.trim():''};
  p.name=g('pmName2')||p.name;
  p.format=g('pmFormat2')||pinferFormat(p);
  p.baseUrl=pnormBase(g('pmBase2'));
  p.apiKey=g('pmKey2');
  var m=g('pmModel2'); if(m){p.model=m;activeModelId=m}
  return p;
}
function pmSwitch2(){pmCollect2();var s=document.getElementById('pmSelect2');if(s)pswitchProvider(s.value);prModelManager()}
function pmFormatHint2(){var s=document.getElementById('pmFormat2'),hint=document.getElementById('pmHint2'),base=document.getElementById('pmBase2');
  var f=s&&PFORMATS[s.value];if(!f)return;
  if(hint)hint.textContent=PI18n.t("245443c3f11fe4")+PI18n.s(f.hint);
  if(base)base.placeholder=PI18n.s(f.hint);}
function pmSetModel2(id){activeModelId=id;var p=pgetActive();if(p)p.model=id}
function pmAddChannel2(){pmCollect2();paddChannel('新渠道','openai');prModelManager();pnotify({title:PI18n.t("506cb2f433c0d7"),text:PI18n.t("54398f2b09ef14"),icon:'🤖'})}
function pmDelChannel2(){var p=pgetActive();if(!p)return;if(!confirm(PI18n.t("81e5d7c43749b3")+p.name+'」？'))return;
  if(pdelChannel(p.id)){prModelManager();pnotify({title:PI18n.t("f9b1122618dcf4"),icon:'✅'})}}
function pmAddCustom2(){var inp=document.getElementById('pmAdd2');if(!inp||!inp.value.trim())return;
  pmCollect2();var p=pgetActive();if(!p)return;if(!p.customModels)p.customModels=[];
  var m=inp.value.trim();if(p.customModels.indexOf(m)<0)p.customModels.push(m);
  p.model=m;activeModelId=m;psave();prModelManager()}
var _pmBusy=false;
async function pmFetchModels2(){
  if(_pmBusy)return;_pmBusy=true;
  try{
  pmCollect2();await psave();
  var _pid=activeProviderId;
  var btn=document.getElementById('pmFetchBtn2'),st=document.getElementById('pmFetchStatus2');
  if(btn){btn.disabled=true;btn.textContent=PI18n.t("0f201b88ab6adf")}
  var r=await pfetchModels(_pid);
  if(_pid!==activeProviderId)return;
  if(r.ok){prModelManager();var st2=document.getElementById('pmFetchStatus2');
    if(st2)st2.textContent=PI18n.t("365bcf175031e3")+r.models.length+PI18n.t("5ad00154b56942");
    pnotify({title:PI18n.t("a1a18b0f9a6de6"),text:r.models.length+PI18n.t("5ad00154b56942"),icon:'🤖'});}
  else{if(btn){btn.disabled=false;btn.textContent=PI18n.t("a51a23cf37c43e")}
    if(st)st.textContent='❌ '+(r.error||PI18n.t("61e2203a80425c"))+PI18n.t("5245414cf776f0");}
  }finally{_pmBusy=false}
}
async function pmTestKey2(){
  if(_pmBusy)return;_pmBusy=true;
  try{
  pmCollect2();await psave();
  var _pid2=activeProviderId;
  var btn=document.getElementById('pmTestBtn2');
  if(btn){btn.disabled=true;btn.textContent=PI18n.t("c5f6b46439b786")}
  var r=await ptestKey(_pid2);
  if(_pid2!==activeProviderId)return;
  if(btn){btn.disabled=false;btn.textContent=PI18n.t("36ea9265e06b69")}
  if(r.ok)prModelManager();
  pnotify({title:r.ok?PI18n.t("7e79eae3567ec4"):PI18n.t("85e29eb30203e0"),text:r.ok?(PI18n.t("2428420e407fe2")+r.count+PI18n.t("5ad00154b56942")):(r.error||'HTTP '+r.status),icon:r.ok?'✅':'⚠️'});
  }finally{_pmBusy=false}
}
function pmSave2(){pmCollect2();psave();pnotify({title:PI18n.t("e677fb94ecafb8"),icon:'✅'});prSettings()}
