// Additional static Vue presentation sites and UI-only definitions identified in browser review.
const fs=require('fs'),crypto=require('crypto'),parser=require(process.env.PENT_BABEL_PARSER||'@babel/parser');
const c=JSON.parse(fs.readFileSync('docs/i18n/catalog-source.json','utf8')),zh=/[\u3400-\u9fff]/;let file;
function put(v,kind='direct'){const id=crypto.createHash('sha256').update(v).digest('hex').slice(0,14);if(!c.entries[id])c.entries[id]={zh:v,kind,files:[]};if(!c.entries[id].files.includes(file))c.entries[id].files.push(file);return id;}
function processFile(f,ts){
 file=f;let s=fs.readFileSync(f,'utf8');let ast=parser.parse(s,{sourceType:'unambiguous',plugins:ts?['typescript']:[]});let edits=new Map();
 const name=n=>n?.type==='Identifier'?n.name:n?.type==='MemberExpression'?n.property.name:'';
 const prop=n=>n?.key?.name||n?.key?.value;
 function ui(n){
  if(!n)return;
  if(n.type==='StringLiteral'&&zh.test(n.value)&&!/[<>{}]/.test(n.value)&&n.value.length<=2000)edits.set(n.start,[n.start,n.end,'PI18n.t('+JSON.stringify(put(n.value))+')']);
  else if(n.type==='ArrayExpression')n.elements.forEach(ui);
  else if(n.type==='ArrowFunctionExpression'&&n.body.type!=='BlockStatement')ui(n.body);
  else if(n.type==='ConditionalExpression'){ui(n.consequent);ui(n.alternate);}
  else if(n.type==='BinaryExpression'&&n.operator==='+'){ui(n.left);ui(n.right);}
  else if(n.type==='ObjectExpression')n.properties.forEach(p=>{if(prop(p)==='default')ui(p.value)});
 }
 function walk(n){
  if(!n||typeof n!=='object')return;if(Array.isArray(n)){n.forEach(walk);return;}
  if(n.type==='CallExpression'){
   const fn=name(n.callee),a=n.arguments;
   if((fn==='h'&&ts)){
    ui(a[2]);if(a[1]?.type==='ArrayExpression'||a[1]?.type==='StringLiteral')ui(a[1]);
    if(a[1]?.type==='ObjectExpression')a[1].properties.forEach(p=>{if(['title','hint','label','text','placeholder','alt','aria-label'].includes(prop(p)))ui(p.value)});
   }
   if(['pnotify','_pSettingsSetTitle'].includes(fn)){
    if(a[0]?.type==='ObjectExpression')a[0].properties.forEach(p=>{if(['title','text'].includes(prop(p)))ui(p.value)});
    else if(fn==='_pSettingsSetTitle')ui(a[0]);
   }
  }
  // Guide is documentation only; never persistent.
  if(n.type==='VariableDeclarator'&&n.id?.name==='GUIDE'&&n.init?.type==='ArrayExpression')
    n.init.elements.forEach(e=>e?.properties?.forEach(p=>{if(['sec','title','body'].includes(prop(p))&&p.value?.type==='StringLiteral')put(p.value.value,'guide');}));
  // Fixed game names and descriptions are translated at render time, not in registry.
  if(n.type==='VariableDeclarator'&&n.id?.name==='PGAMES'&&n.init?.type==='ArrayExpression')
    n.init.elements.forEach(e=>e?.properties?.forEach(p=>{if(['name','desc'].includes(prop(p))&&p.value?.type==='StringLiteral')put(p.value.value,'game-label');}));
  for(const [k,v] of Object.entries(n)){if(['loc','start','end','extra','comments','leadingComments','trailingComments','innerComments'].includes(k))continue;if(v&&typeof v==='object')walk(v)}
 }
 walk(ast);for(const [a,b,t]of [...edits.values()].sort((a,b)=>b[0]-a[0]))s=s.slice(0,a)+t+s.slice(b);
 parser.parse(s,{sourceType:'unambiguous',plugins:ts?['typescript']:[]});
 fs.writeFileSync(f,s);
}
processFile('vue-pilot/src/PagesApp.ts',true);
processFile('vue-pilot/src/MemoApp.ts',true);
processFile('js/desktop/shell/03-messages-games.js',false);
processFile('js/apps/settings.js',false);
// Explicit residual labels from static UI review; catalog is also used by display-only helpers.
file='js/i18n/runtime.js';
for(const line of fs.readFileSync('docs/i18n/overrides.tsv','utf8').split(/\r?\n/)){if(line.includes('\t'))put(line.split('\t')[0],'static-label')}
fs.writeFileSync('docs/i18n/catalog-source.json',JSON.stringify(c,null,2));
console.log('Catalog after second pass',Object.keys(c.entries).length);
