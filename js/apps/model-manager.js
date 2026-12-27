// Model manager: custom channels in 3 formats, fetch model list from endpoint.
function prModelManager(){
  var el=document.getElementById('paSettingsB'); if(!el)return;
  var prov=pgetActive()||{name:'',format:'openai',apiKey:'',baseUrl:'',model:'',customModels:[]};
  var fmt=pinferFormat(prov);
  var inp='width:100%;padding:11px 12px;border-radius:12px;border:1px solid var(--line);background:var(--cream-card);color:var(--ink);font-size:14px;box-sizing:border-box;min-height:44px';
  var lab='font-size:13px;color:var(--ink-soft);margin:0 0 5px';
  var h='';
  h+='<div style="display:flex;align-items:center;padding:0 0 12px;gap:8px"><span onclick="prSettings()" style="cursor:pointer;font-size:22px;min-width:36px">‹</span><span style="font-size:18px;font-weight:600;flex:1">🤖 AI 模型管理</span></div>';
  h+='<div style="font-size:12px;color:var(--ink-soft);margin-bottom:14px">填 Base URL + Key，点「拉取模型」自动获取列表。支持 OpenAI / Claude / Gemini 三种格式，中转站选对应格式即可。</div>';
  h+='<div style="margin-bottom:12px"><div style="'+lab+'">渠道</div><div style="display:flex;gap:8px"><select id="pmSelect2" onchange="pmSwitch2()" style="'+inp+';flex:1">';
  providerConfigs.forEach(function(p){
    h+='<option value="'+pmEsc(p.id)+'"'+(p.id===activeProviderId?' selected':'')+'>'+pmEsc(p.name)+' · '+PFORMATS[pinferFormat(p)].name+(p.apiKey?' ✅':'')+'</option>';
  });
  h+='</select><button class="pent-btn" onclick="pmAddChannel2()">➕ 新增</button></div></div>';
  h+='<div style="margin-bottom:12px"><div style="'+lab+'">渠道名称</div><input id="pmName2" value="'+pmEsc(prov.name)+'" style="'+inp+'"></div>';
  h+='<div style="margin-bottom:12px"><div style="'+lab+'">接口格式</div><select id="pmFormat2" onchange="pmFormatHint2()" style="'+inp+'">';
  Object.keys(PFORMATS).forEach(function(f){
    h+='<option value="'+f+'"'+(f===fmt?' selected':'')+'>'+PFORMATS[f].name+'</option>';
  });
  h+='</select><div id="pmHint2" style="font-size:11px;color:var(--ink-faint);margin-top:4px">示例：'+pmEsc(PFORMATS[fmt].hint)+'</div></div>';
  h+='<div style="margin-bottom:12px"><div style="'+lab+'">🌐 Base URL</div><input id="pmBase2" value="'+pmEsc(prov.baseUrl)+'" placeholder="'+pmEsc(PFORMATS[fmt].hint)+'" autocapitalize="off" autocorrect="off" style="'+inp+'"></div>';
  h+='<div style="margin-bottom:12px"><div style="'+lab+'">🔑 API Key</div><input id="pmKey2" type="password" value="'+pmEsc(prov.apiKey)+'" placeholder="输入 Key..." autocapitalize="off" autocorrect="off" style="'+inp+'"></div>';
  h+='<button class="pent-btn" id="pmFetchBtn2" onclick="pmFetchModels2()" style="width:100%;margin-bottom:4px">🔄 拉取模型列表</button>';
  h+='<div id="pmFetchStatus2" style="font-size:12px;color:var(--ink-soft);text-align:center;margin-bottom:10px"></div>';
  var models=(prov.customModels||[]).slice();
  if(prov.model&&models.indexOf(prov.model)<0)models.unshift(prov.model);
  h+='<div style="margin-bottom:12px"><div style="'+lab+'">📦 模型'+(models.length?'（'+models.length+' 个）':'（先拉取，或手动填）')+'</div>';
  if(models.length){
    h+='<select id="pmModel2" onchange="pmSetModel2(this.value)" style="'+inp+'">';
    models.forEach(function(m){h+='<option value="'+pmEsc(m)+'"'+(m===activeModelId?' selected':'')+'>'+pmEsc(m)+'</option>'});
    h+='</select>';
  }else{
    h+='<input id="pmModel2" value="'+pmEsc(prov.model||'')+'" placeholder="手动填写模型名..." autocapitalize="off" style="'+inp+'">';
  }
  h+='</div>';
  h+='<div style="display:flex;gap:8px;margin-bottom:12px"><input id="pmAdd2" placeholder="手动添加模型名..." autocapitalize="off" style="'+inp+';flex:1"><button class="pent-btn" onclick="pmAddCustom2()">添加</button></div>';
  h+='<button class="pent-btn" id="pmTestBtn2" onclick="pmTestKey2()" style="width:100%;margin-bottom:10px">🔌 测试连接</button>';
  h+='<button class="pent-btn" onclick="pmSave2()" style="width:100%;padding:13px;font-size:16px;font-weight:600;margin-bottom:10px">💾 保存设置</button>';
  if(providerConfigs.length>1)h+='<button class="pent-btn" onclick="pmDelChannel2()" style="width:100%;background:transparent;color:#c0392b;box-shadow:none;border:1px solid rgba(192,57,43,.4)">🗑️ 删除这个渠道</button>';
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
  if(hint)hint.textContent='示例：'+f.hint;
  if(base)base.placeholder=f.hint;}
function pmSetModel2(id){activeModelId=id;var p=pgetActive();if(p)p.model=id}
function pmAddChannel2(){pmCollect2();paddChannel('新渠道','openai');prModelManager();pnotify({title:'➕ 已新增渠道',text:'填 Base URL 和 Key 后拉取模型',icon:'🤖'})}
function pmDelChannel2(){var p=pgetActive();if(!p)return;if(!confirm('删除渠道「'+p.name+'」？'))return;
  if(pdelChannel(p.id)){prModelManager();pnotify({title:'🗑️ 已删除渠道',icon:'✅'})}}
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
  if(btn){btn.disabled=true;btn.textContent='⏳ 拉取中...'}
  var r=await pfetchModels(_pid);
  if(_pid!==activeProviderId)return;
  if(r.ok){prModelManager();var st2=document.getElementById('pmFetchStatus2');
    if(st2)st2.textContent='✅ 拉取成功，共 '+r.models.length+' 个模型';
    pnotify({title:'✅ 模型列表已更新',text:r.models.length+' 个模型',icon:'🤖'});}
  else{if(btn){btn.disabled=false;btn.textContent='🔄 拉取模型列表'}
    if(st)st.textContent='❌ '+(r.error||'拉取失败')+'（可手动填写模型名）';}
  }finally{_pmBusy=false}
}
async function pmTestKey2(){
  if(_pmBusy)return;_pmBusy=true;
  try{
  pmCollect2();await psave();
  var _pid2=activeProviderId;
  var btn=document.getElementById('pmTestBtn2');
  if(btn){btn.disabled=true;btn.textContent='⏳ 测试中...'}
  var r=await ptestKey(_pid2);
  if(_pid2!==activeProviderId)return;
  if(btn){btn.disabled=false;btn.textContent='🔌 测试连接'}
  if(r.ok)prModelManager();
  pnotify({title:r.ok?'✅ 连接成功':'❌ 连接失败',text:r.ok?('共 '+r.count+' 个模型'):(r.error||'HTTP '+r.status),icon:r.ok?'✅':'⚠️'});
  }finally{_pmBusy=false}
}
function pmSave2(){pmCollect2();psave();pnotify({title:'💾 已保存',icon:'✅'});prSettings()}
