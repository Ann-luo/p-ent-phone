/* Offline i18n runtime. Only source-marked presentation text is translated.
   No scan/rewrite of chat messages, user input, custom apps, prompts or data. */
(function(g){
  'use strict';
  if(g.PI18n)return;
  var resources=g.PENT_I18N_CATALOG||{entries:{},appLabels:{}};
  var entries=resources.entries||{},labels=resources.appLabels||{},bySource=Object.create(null);Object.keys(entries).forEach(function(id){bySource[entries[id].zh]=id;});
  var UI='pent_ui_language_v1',REPLY='pent_reply_language_v1',missing=new Set();
  var language='zh-CN',reply='auto',observer=null;
  function get(k){try{return g.localStorage.getItem(k)}catch(e){return null}}
  function put(k,v){try{g.localStorage.setItem(k,v);return true}catch(e){return false}}
  function supported(x){return x==='zh-CN'||x==='en';}
  function oldInstall(){
    try{
      for(var i=0;i<g.localStorage.length;i++){
        var k=g.localStorage.key(i);
        if(k!==UI&&k!==REPLY&&/^(pent_|bles_|agent_|rooms_|bres_)/.test(k))return true;
      }
    }catch(e){}
    return false;
  }
  var stored=get(UI);
  if(supported(stored))language=stored;
  else{
    language=oldInstall()?'zh-CN':(/^zh(?:-|$)/i.test((g.navigator&&g.navigator.language)||'zh-CN')?'zh-CN':'en');
    put(UI,language);
  }
  var r=get(REPLY);if(r==='en'||r==='zh-CN')reply=r;
  function t(id,vars){
    var entry=entries[id],text;
    if(!entry){missing.add(id);return id;}
    text=language==='en'?(entry.en||entry.zh):entry.zh;
    if(language==='en'&&!entry.en)missing.add(id);
    if(vars)text=text.replace(/\{([A-Za-z0-9_]+)\}/g,function(_,k){return Object.prototype.hasOwnProperty.call(vars,k)?String(vars[k]):_;});
    return text;
  }
  function sourceText(s){return typeof s==='string'&&bySource[s]?t(bySource[s]):s;}
  function sourceIn(s,l){var id=typeof s==='string'&&bySource[s],e=id&&entries[id];return e?(l==='en'?(e.en||e.zh):e.zh):s;}
  function number(n,opts){try{return new Intl.NumberFormat(language,opts).format(n)}catch(e){return String(n)}}
  function date(d,opts){try{return new Intl.DateTimeFormat(language,opts).format(d instanceof Date?d:new Date(d))}catch(e){return ''}}
  function plural(n,one,other,vars){var k='other';try{k=new Intl.PluralRules(language).select(n)}catch(e){}return t(k==='one'?one:other,Object.assign({count:n},vars||{}));}
  function appLabel(id,original){return labels[id]?t(labels[id]):original}
  function translateAttr(el){
    if(!el||el.nodeType!==1)return;
    ['placeholder','title','aria-label','alt'].forEach(function(n){
      var id=el.getAttribute('data-pi-'+n);
      if(id&&entries[id]){
        var value=t(id);if(el.getAttribute(n)!==value)el.setAttribute(n,value);
      }
    });
  }
  function localizeComment(c){
    if(!c||c.nodeType!==8||c.data.indexOf('pi:')!==0)return;
    var id=c.data.slice(3),entry=entries[id],n=c.nextSibling;
    if(!entry||!n||n.nodeType!==3||!n.nextSibling||n.nextSibling.nodeType!==8||n.nextSibling.data!=='/pi')return;
    // A source marker can never claim a user-created node without the exact original/current catalog text.
    if(n.data!==entry.zh&&n.data!==entry.en)return;
    var val=t(id);if(n.data!==val)n.data=val;
  }
  function scan(root){
    if(!root||!g.document)return;
    if(root.nodeType===8){localizeComment(root);return}
    if(root.nodeType===1)translateAttr(root);
    if([1,9,11].indexOf(root.nodeType)<0)return;
    try{
      var nodes=root.querySelectorAll('[data-pi-placeholder],[data-pi-title],[data-pi-aria-label],[data-pi-alt]');
      for(var i=0;i<nodes.length;i++)translateAttr(nodes[i]);
      var walker=g.document.createTreeWalker(root,128,null);
      var node;while((node=walker.nextNode()))localizeComment(node);
    }catch(e){}
  }
  function syncNative(){try{if(g.PentNative&&g.__pentBridgeToken&&g.PentNative.setUiLanguage)g.PentNative.setUiLanguage(g.__pentBridgeToken,language)}catch(e){}}
  function apply(){
    if(!g.document)return;
    g.document.documentElement.lang=language==='en'?'en':'zh-CN';
    g.document.title=language==='en'?'p-ent-phone | Virtual Phone':'聊天 🌙';
    scan(g.document);syncNative();
  }
  function setLanguage(v){
    if(!supported(v))return false;
    language=v;var saved=put(UI,v);apply();
    try{g.dispatchEvent(new CustomEvent('pent:languagechange',{detail:{language:v}}));}catch(e){}
    return saved;
  }
  function setReplyLanguage(v){
    if(v!=='auto'&&!supported(v))return false;
    reply=v;var saved=put(REPLY,v);
    if(typeof g.invalidatePromptCache==='function')g.invalidatePromptCache();
    return saved;
  }
  // Add instruction only to an outgoing model request, not persisted messages.
  // Preserve protocols, JSON, control tokens, names and original user data.
  function withReplyInstruction(msgs){
    if(reply==='auto'||!Array.isArray(msgs))return msgs;
    var line=reply==='en'?
      'For natural-language conversation and generated prose, reply in English unless the user explicitly requests a different language. Preserve required JSON schemas, tags, identifiers, character names, quoted text, and command syntax exactly.':
      '自然语言对话与生成内容请使用简体中文，除非用户明确要求另一种语言。保留规定的 JSON 结构、标记、标识符、角色名、引用原文和指令语法。';
    var out=msgs.slice(),ix=out.findIndex(function(m){return m&&m.role==='system'&&typeof m.content==='string';});
    if(ix>=0){out[ix]=Object.assign({},out[ix],{content:out[ix].content+'\n\n'+line});}
    else out.unshift({role:'system',content:line});
    return out;
  }
  function start(){
    if(!g.document)return;
    apply();
    if(!observer&&g.MutationObserver){
      observer=new MutationObserver(function(records){
        for(var i=0;i<records.length;i++){
          if(records[i].type==="attributes"){translateAttr(records[i].target);continue;}
          var a=records[i].addedNodes;
          for(var j=0;j<a.length;j++)scan(a[j]);
        }
      });
      observer.observe(g.document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["placeholder","title","aria-label","alt"]});
    }
  }
  g.PI18n={t:t,s:sourceText,sourceIn:sourceIn,number:number,date:date,plural:plural,appLabel:appLabel,scan:scan,apply:apply,
    lang:function(){return language},replyLang:function(){return reply},setLanguage:setLanguage,
    setReplyLanguage:setReplyLanguage,withReplyInstruction:withReplyInstruction,
    missing:function(){return Array.from(missing)},has:function(id){return !!entries[id]}};
  if(g.document){
    start();g.document.addEventListener('DOMContentLoaded',start);g.addEventListener('load',function(){setTimeout(syncNative,250);setTimeout(syncNative,1200);});
  }
})(typeof window!=='undefined'?window:globalThis);
