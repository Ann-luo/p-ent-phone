// One-time migration utility. Run from clean v4.6.9. Only localize static presentation literals.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const parser=require(process.env.PENT_BABEL_PARSER||'@babel/parser');
const entries={}, zh=/[\u3400-\u9fff]/;let filename='';
function idFor(value,kind){
  let id=crypto.createHash('sha256').update(value).digest('hex').slice(0,14);
  if(!entries[id])entries[id]={zh:value,kind,files:[]};
  if(!entries[id].files.includes(filename))entries[id].files.push(filename);
  return id;
}
function isText(s){return zh.test(s)&&!/[<>{}]/.test(s)&&s.length<=1500;}
function marker(s){
  if(!isText(s.trim()))return s;
  const m=s.match(/^(\s*)([\s\S]*?)(\s*)$/), value=m[2];
  return m[1]+'<!--pi:'+idFor(value,'markup')+'-->'+value+'<!--/pi-->'+m[3];
}
function tag(t){
  if(/^<\/|^<!|^<\?/.test(t))return t;
  let attrs=[];
  t=t.replace(/(\s)(placeholder|title|aria-label|alt)\s*=\s*(["'])(.*?)\3/gs,(m,sp,n,q,v)=>{
    if(!isText(v)||v.includes('&quot;')||v.includes('&#39;'))return m;
    attrs.push(' data-pi-'+n+'="'+idFor(v,'attribute')+'"');return m;
  });
  if(attrs.length)t=t.replace(/\s*\/?>$/,m=>attrs.join('')+m);
  return t;
}
const tagRE=/<(?:!--[\s\S]*?--|\/?[a-zA-Z][\w:-]*(?:[^<>"']|"[^"]*"|'[^']*')*)>/g;
function markup(s, full){
  if(!zh.test(s)||!/<\/?[a-zA-Z]/.test(s))return s;
  s=s.replace(/<option(\s[^<>]*?)?>([^<>]*[\u3400-\u9fff][^<>]*)<\/option>/g,(m,a='',b)=>{
    if(/\bvalue\s*=/.test(a)||!isText(b))return m;
    return '<option'+a+' value="'+b.replace(/&/g,'&amp;').replace(/"/g,'&quot;')+'">'+b+'</option>';
  });
  let out='',last=0,blocked=null,first=true;
  for(const m of s.matchAll(tagRE)){
    const t=m[0],pre=s.slice(last,m.index);
    if(!blocked && (!first||full||/^<\//.test(t)) && !/^[^<>]*[="'][^<>]*$/.test(pre))out+=marker(pre);
    else out+=pre;
    const start=t.match(/^<(script|style|textarea|title)\b/i),end=t.match(/^<\/(script|style|textarea|title)\b/i);
    if(start)blocked=start[1].toLowerCase();
    if(end && blocked===end[1].toLowerCase())blocked=null;
    out+=blocked&&/^<(script|style)/i.test(t)?t:tag(t);
    last=m.index+t.length;first=false;
  }
  let tail=s.slice(last);
  if(!blocked && !first && !/[="'<>]/.test(tail))tail=marker(tail);
  return out+tail;
}
function parse(src,typescript=false){return parser.parse(src,{sourceType:'unambiguous',allowReturnOutsideFunction:true,plugins:typescript?['typescript']:[]});}
function js(src,typescript=false){
 let ast;try{ast=parse(src,typescript)}catch(e){console.error('parse skip',filename,e.message);return src;}
 const edits=[], visited=new Set();
 function edit(n,text){if(!visited.has(n.start)){visited.add(n.start);edits.push([n.start,n.end,text]);}}
 const callName=n=>n?.type==='Identifier'?n.name:n?.type==='MemberExpression'&&!n.computed?n.property.name:'';
 function ui(n){
  if(!n)return;
  if(n.type==='StringLiteral' && isText(n.value)){edit(n,'PI18n.t('+JSON.stringify(idFor(n.value,'direct'))+')');}
  else if(n.type==='BinaryExpression'&&n.operator==='+'){ui(n.left);ui(n.right);}
  else if(n.type==='ConditionalExpression'){ui(n.consequent);ui(n.alternate);}
  else if(n.type==='LogicalExpression'&&n.operator==='||'){ui(n.right);}
  else if(n.type==='TemplateLiteral'&&n.quasis.every(x=>!/[<>]/.test(x.value.raw))&&n.quasis.some(x=>zh.test(x.value.cooked||''))){
   let parts=[];n.quasis.forEach((q,i)=>{
    let v=q.value.cooked||'';parts.push(zh.test(v)?'PI18n.t('+JSON.stringify(idFor(v,'direct'))+')':JSON.stringify(v));
    if(i<n.expressions.length)parts.push('('+src.slice(n.expressions[i].start,n.expressions[i].end)+')');
   });edit(n,'('+parts.join('+')+')');
  }
 }
 function walk(n,p){
  if(!n||typeof n!=='object')return;
  if(Array.isArray(n)){n.forEach(x=>walk(x,p));return}
  if(n.type==='StringLiteral'&&zh.test(n.value)&&/<\/?[a-zA-Z]/.test(n.value)){
   let s=markup(n.value,false);
   if(s!==n.value)edit(n,JSON.stringify(s));
  }
  if(n.type==='TemplateLiteral'&&n.quasis.some(q=>zh.test(q.value.cooked||''))){
   let parts=n.quasis.map(q=>markup(q.value.cooked||'',false));
   if(parts.some((v,i)=>v!==n.quasis[i].value.cooked)){
    n.quasis.forEach((q,i)=>{if(parts[i]!==q.value.cooked){
      const v=parts[i].replace(/\\/g,'\\\\').replace(new RegExp(String.fromCharCode(96),'g'),'\\'+String.fromCharCode(96)).replace(/\$\{/g,'\\$'+'{');
      edit(q,v);
    }});
   }
  }
  if(n.type==='AssignmentExpression'&&['textContent','innerText','placeholder','title'].includes(callName(n.left)))ui(n.right);
  if(n.type==='CallExpression'){
   let cal=callName(n.callee), args=n.arguments;
   if(['showToast','pUndoToast','alert','confirm','prompt','confirmAction','sectionTitle','createTextNode'].includes(cal))ui(args[0]);
   if(n.callee?.object?.name==='PUI'){
    if(['button','badge','chip','menuItem','field'].includes(cal))ui(args[0]);
    if(cal==='empty'){ui(args[1]);ui(args[2]);}
    if(cal==='listItem'&&args[0]?.type==='ObjectExpression'){
     args[0].properties.forEach(p=>{if(['title','sub','label'].includes(p.key?.name||p.key?.value))ui(p.value)});
    }
   }
   if(cal==='setAttribute'&&['title','placeholder','aria-label','alt'].includes(args[0]?.value))ui(args[1]);
   if(cal==='h'&&typescript){ui(args[2]);if(args[1]?.type==='StringLiteral')ui(args[1]);}
  }
  for(const [k,v] of Object.entries(n)){if(['loc','start','end','extra','comments','tokens','leadingComments','trailingComments','innerComments'].includes(k))continue;if(v&&typeof v==='object')walk(v,n)}
 }
 walk(ast,null);
 edits.sort((a,b)=>a[0]-b[0]||b[1]-a[1]);
 let end=-1,filtered=[];for(const e of edits){if(e[0]>=end){filtered.push(e);end=e[1]}}
 for(const [a,b,t] of filtered.reverse())src=src.slice(0,a)+t+src.slice(b);
 try{parse(src,typescript)}catch(e){throw new Error(filename+' rewritten invalid: '+e.message);}
 return src;
}
function html(src){
 let result='',pos=0;
 for(const m of src.matchAll(/<(script|style)\b[^>]*>([\s\S]*?)<\/\1>/gi)){
  result+=markup(src.slice(pos,m.index),true);
  let head=m[0].slice(0,m[0].indexOf('>')+1);
  result+=head+(m[1].toLowerCase()==='script'&&!/\bsrc=/.test(head)?js(m[2]):m[2])+'</'+m[1]+'>';
  pos=m.index+m[0].length;
 }
 return result+markup(src.slice(pos),true);
}
function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):[path.join(dir,e.name)]);}
let candidates=[...files('js').filter(p=>p.endsWith('.js')&&!p.startsWith('js/vue/')&&!p.startsWith('js/i18n/')),
...files('vue-pilot/src').filter(p=>p.endsWith('.ts')),'index.html','assets/rescue.html'];
for(const f of candidates){
 filename=f;let src=fs.readFileSync(f,'utf8');let out=f.endsWith('.html')?html(src):js(src,f.endsWith('.ts'));
 if(out!==src)fs.writeFileSync(f,out);
}
const appFile='js/desktop/shell/01-registry.js',appSrc=fs.readFileSync(appFile,'utf8');
const appInit=appSrc.slice(appSrc.indexOf('var PAPPS='),appSrc.indexOf('var PDOCK='));
const appLabels={};filename=appFile;
for(const m of appInit.matchAll(/id:'([^']+)'[\s\S]*?label:'([^']+)'/g))appLabels[m[1]]=idFor(m[2],'app-label');
fs.writeFileSync('docs/i18n/catalog-source.json',JSON.stringify({entries,appLabels},null,2));
console.log('Extracted',Object.keys(entries).length,'static UI entries from',candidates.length,'files; built-in apps',Object.keys(appLabels).length);
