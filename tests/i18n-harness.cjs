// Node test harness loads the same catalog used by the browser, using Chinese locale.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
const raw=fs.readFileSync(path.join(root,'js/i18n/catalog.js'),'utf8');
const catalog=JSON.parse(raw.slice(raw.indexOf('=')+1).trim().replace(/;$/,''));
function bind(ctx){
 if(ctx.PI18n)return;
 const zh=id=>catalog.entries[id]?.zh||id; const source=Object.fromEntries(Object.values(catalog.entries).map(e=>[e.zh,e]));
 ctx.PI18n={t:zh,s:x=>x,sourceIn:(x,l)=>l==='en'?(source[x]?.en||x):x,lang:()=> 'zh-CN',replyLang:()=> 'auto',appLabel:(_id,x)=>x,withReplyInstruction:x=>x,scan:()=>{},apply:()=>{},date:(d,o)=>new Intl.DateTimeFormat('zh-CN',o).format(d)};
}
const original=vm.createContext;
vm.createContext=function(sandbox,...args){bind(sandbox);return original.call(vm,sandbox,...args)};
module.exports={bind};
