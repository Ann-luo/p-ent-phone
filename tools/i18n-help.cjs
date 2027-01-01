const fs=require('fs'),crypto=require('crypto'),p=require(process.env.PENT_BABEL_PARSER||'@babel/parser');
const path='js/apps/settings.js',s=fs.readFileSync(path,'utf8'),c=JSON.parse(fs.readFileSync('docs/i18n/catalog-source.json','utf8')),a=p.parse(s);
const ed=[];
function walk(n){if(!n||typeof n!=='object')return;if(Array.isArray(n)){n.forEach(walk);return}
 if(n.type==='CallExpression'&&['sec','card','faq'].includes(n.callee?.name)){for(const arg of n.arguments){
  if(arg.type==='StringLiteral'&&/[\u3400-\u9fff]/.test(arg.value)){
   const v=arg.value,id=crypto.createHash('sha256').update(v).digest('hex').slice(0,14);
   if(!c.entries[id])c.entries[id]={zh:v,kind:'help-card',files:[path]};
   ed.push([arg.start,arg.end,'PI18n.t('+JSON.stringify(id)+')']);
  }
 }}
 for(const [k,v]of Object.entries(n))if(!['loc','start','end','extra','comments','leadingComments','trailingComments','innerComments'].includes(k)&&v&&typeof v==='object')walk(v);
}
walk(a);let t=s;for(const [x,y,z]of ed.sort((a,b)=>b[0]-a[0]))t=t.slice(0,x)+z+t.slice(y);p.parse(t);fs.writeFileSync(path,t);
fs.writeFileSync('docs/i18n/catalog-source.json',JSON.stringify(c,null,2));console.log('Help text sites',ed.length,'total',Object.keys(c.entries).length);
