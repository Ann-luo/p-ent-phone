const fs=require('fs'),crypto=require('crypto'),p=require(process.env.PENT_BABEL_PARSER||'@babel/parser');
const path='js/core/tavern.js',s=fs.readFileSync(path,'utf8'),c=JSON.parse(fs.readFileSync('docs/i18n/catalog-source.json','utf8')),a=p.parse(s);
function scan(n){if(!n||typeof n!=='object')return;if(Array.isArray(n)){n.forEach(scan);return}
 if(n.type==='StringLiteral'&&/[\u3400-\u9fff]/.test(n.value)){
  const v=n.value,id=crypto.createHash('sha256').update(v).digest('hex').slice(0,14);
  if(!c.entries[id])c.entries[id]={zh:v,kind:'builtin-preset-only',files:[path]};
 }
 for(const [k,v]of Object.entries(n))if(!['loc','start','end','extra','comments','leadingComments','trailingComments','innerComments'].includes(k)&&v&&typeof v==='object')scan(v);
}
function walk(n){if(!n||typeof n!=='object')return;if(Array.isArray(n)){n.forEach(walk);return}
 if(n.type==='VariableDeclarator'&&['PRESET_CARDS','PRESET_BOOKS'].includes(n.id?.name))scan(n.init);
 for(const [k,v]of Object.entries(n))if(!['loc','start','end','extra','comments','leadingComments','trailingComments','innerComments'].includes(k)&&v&&typeof v==='object')walk(v);
}
walk(a);fs.writeFileSync('docs/i18n/catalog-source.json',JSON.stringify(c,null,2));console.log(Object.keys(c.entries).length)
