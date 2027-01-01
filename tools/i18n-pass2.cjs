// Second pass: recognize incomplete HTML fragments and static presentation helpers.
// Localize only literals in markup/sinks; do not transform user values or storage keys.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),parser=require(process.env.PENT_BABEL_PARSER||'@babel/parser');
const c=JSON.parse(fs.readFileSync('docs/i18n/catalog-source.json','utf8'));
const zh=/[\u3400-\u9fff]/;let file;
function put(v,kind){const id=crypto.createHash('sha256').update(v).digest('hex').slice(0,14);if(!c.entries[id])c.entries[id]={zh:v,kind,files:[]};if(!c.entries[id].files.includes(file))c.entries[id].files.push(file);return id;}
function text(v){return zh.test(v)&&v.length<=2500&&!/[<>{}]/.test(v);}
function mark(v){if(!text(v.trim()))return v;const m=v.match(/^(\s*)([\s\S]*?)(\s*)$/);return m[1]+'<!--pi:'+put(m[2],'markup-fragment')+'-->'+m[2]+'<!--/pi-->'+m[3]}
function attrs(s){
 // Completed attribute values may occur in a fragment whose initial tag appears in a previous literal.
 return s.replace(/(\s)(placeholder|title|aria-label|alt)\s*=\s*(["'])(.*?)\3(?!\s+data-pi-\2=)/gs,(m,sp,n,q,v)=>{
  if(!text(v)||v.includes('&quot;')||v.includes('&#39;')||s.includes('data-pi-'+n+'='))return m;
  return m+' data-pi-'+n+'="'+put(v,'attribute-fragment')+'"';
 });
}
function html(s){
 if(!zh.test(s))return s;
 if(!/<\/?[a-zA-Z]|^>|placeholder=|aria-label=|title=/.test(s))return s;
 if(/<option[^>]*>/.test(s)&&!/<option[^>]*value=/.test(s)){
  s=s.replace(/<option(\s[^<>]*?)?>([^<>]*[\u3400-\u9fff][^<>]*)<\/option>/g,(m,a='',b)=>/\bvalue\s*=/.test(a)?m:'<option'+a+' value="'+b.replace(/&/g,'&amp;').replace(/"/g,'&quot;')+'">'+b+'</option>');
 }
 s=attrs(s);
 const re=/<(?:!--[\s\S]*?--|\/?[a-zA-Z][\w:-]*(?:[^<>"']|"[^"]*"|'[^']*')*)>/g;
 let out='',last=0,blocked=null,marked=false,found=false;
 for(const m of s.matchAll(re)){
  const t=m[0],a=s.slice(last,m.index);
  let pre=a;
  // Leading fragment before first tag is UI text only if it does not contain a partial
  // attribute or declaration. Special-case literal following a dynamic attribute close.
  if(!blocked&&!marked){
   if(!found&&a.startsWith('>'))pre='>'+mark(a.slice(1));
   else if(!/[<>"'{}=]/.test(a))pre=mark(a);
  }
  out+=pre+t;last=m.index+t.length;found=true;
  if(/^<!--pi:/.test(t))marked=true;
  else if(t==='<!--/pi-->')marked=false;
  let start=t.match(/^<(script|style|textarea|title)\b/i),end=t.match(/^<\/(script|style|textarea|title)\b/i);
  if(start)blocked=start[1].toLowerCase();
  if(end&&blocked===end[1].toLowerCase())blocked=null;
 }
 let tail=s.slice(last);
 if(!blocked&&!marked&&found&&!/[<>"'{}=]/.test(tail))tail=mark(tail);
 // Handle fragments such as '>Chinese' with no closing tag in this literal.
 if(!found&&s.startsWith('>')&&!/[<>"'{}=]/.test(s.slice(1)))return '>'+mark(s.slice(1));
 return out+tail;
}
function parse(s,ts){return parser.parse(s,{sourceType:'unambiguous',allowReturnOutsideFunction:true,plugins:ts?['typescript']:[]})}
function processFile(f,ts=false){
 file=f;let s=fs.readFileSync(f,'utf8');let ast=parse(s,ts);let e=new Map();
 function add(n,v){if(!e.has(n.start))e.set(n.start,[n.start,n.end,v])}
 const nm=n=>n?.type==='Identifier'?n.name:n?.type==='MemberExpression'?n.property.name:'';
 function ui(n){
  if(!n)return;
  if(n.type==='StringLiteral'&&text(n.value))add(n,'PI18n.t('+JSON.stringify(put(n.value,'direct-fragment'))+')');
  else if(n.type==='ConditionalExpression'){ui(n.consequent);ui(n.alternate);}
  else if(n.type==='BinaryExpression'&&n.operator==='+'){ui(n.left);ui(n.right);}
  else if(n.type==='LogicalExpression'&&n.operator==='||'){ui(n.right);}
  else if(n.type==='ArrayExpression')n.elements.forEach(ui);
 }
 function flatten(n,ls){if(n?.type==='BinaryExpression'&&n.operator==='+'){flatten(n.left,ls);flatten(n.right,ls)}else ls.push(n)}
 function walk(n,p){
  if(!n||typeof n!=='object')return;
  if(Array.isArray(n)){n.forEach(v=>walk(v,p));return;}
  if(n.type==='StringLiteral'&&zh.test(n.value)){
   let h=html(n.value);
   if(h!==n.value)add(n,JSON.stringify(h));
  }
  // All operands in a string concatenation that constructs markup. Translate a static
  // conditional or plain fragment only when the preceding HTML context is visible text,
  // never an attribute value or an argument to a user-data operation.
  if(n.type==='BinaryExpression'&&n.operator==='+'&&!(p?.type==='BinaryExpression'&&p.operator==='+')){
   let ls=[];flatten(n,ls);
   if(ls.some(a=>a?.type==='StringLiteral'&&/<[a-zA-Z]/.test(a.value))){
    let buf='';
    for(const a of ls){
     if(a?.type==='StringLiteral'){
      let v=a.value;
      if(text(v)&&buf.lastIndexOf('>')>buf.lastIndexOf('<')&&!/<!--pi:[a-f0-9]+-->[^]*$/.test(buf.slice(buf.lastIndexOf('<!--/pi-->')+10))&&!/[="'<>]/.test(v))ui(a);
      buf=(buf+v).slice(-5000);
     }else{
      // Branches are trusted static copies ONLY while outside HTML tags.
      if(buf.lastIndexOf('>')>buf.lastIndexOf('<')&&a?.type==='ConditionalExpression')ui(a);
     }
    }
   }
  }
  if(n.type==='CallExpression'||n.type==='OptionalCallExpression'){
   const k=nm(n.callee),a=n.arguments||[];
   if(['toast','showToast','pUndoToast','alert','confirm','prompt','showModal','showDialog','setTitle','_pSettingsSetTitle','showError','say'].includes(k))ui(a[0]);
   if(['setText'].includes(k)&&f.startsWith('js/desktop/'))ui(a[1]);
   if(k==='sw'&&f==='js/core/enhance.js'){ui(a[2]);ui(a[3]);}
   if(k==='inp'&&f==='js/core/enhance.js')ui(a[2]);
   if(k==='btn'&&f==='js/core/tavern.js')ui(a[0]);
   if(k==='pnotify'&&a[0]?.type==='ObjectExpression')for(const prop of a[0].properties){
    if(['title','text'].includes(prop.key?.name||prop.key?.value))ui(prop.value);
   }
  }
  for(const [k,v] of Object.entries(n))if(!['loc','start','end','extra','comments','leadingComments','trailingComments','innerComments','tokens'].includes(k)&&v&&typeof v==='object')walk(v,n);
 }
 walk(ast,null);
 let edits=[...e.values()].sort((a,b)=>b[0]-a[0]);
 for(const [a,b,v]of edits)s=s.slice(0,a)+v+s.slice(b);
 try{parse(s,ts)}catch(err){console.error('skip invalid',f,err.message);return}
 if(edits.length)fs.writeFileSync(f,s);
}
function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):[path.join(dir,e.name)]);}
for(const f of files('js').filter(p=>p.endsWith('.js')&&!p.startsWith('js/vue/')&&!p.startsWith('js/i18n/')))processFile(f);
for(const f of files('vue-pilot/src').filter(p=>p.endsWith('.ts')&&!p.endsWith('.d.ts')))processFile(f,true);
fs.writeFileSync('docs/i18n/catalog-source.json',JSON.stringify(c,null,2));
console.log('catalog size',Object.keys(c.entries).length);
