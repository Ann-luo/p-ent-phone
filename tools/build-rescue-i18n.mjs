// Embed the independent rescue page's small locale subset, with no external scripts.
import {readFileSync,writeFileSync} from 'node:fs';
let f='assets/rescue.html',s=readFileSync(f,'utf8');
s=s.replace(/<!-- BEGIN RESCUE I18N -->[\s\S]*?<!-- END RESCUE I18N -->\n?/,'')
   .replace(/<script src="\.\.\/js\/i18n\/(?:catalog|runtime)\.js"><\/script>\n?/g,'');
const raw=readFileSync('js/i18n/catalog.js','utf8');
const all=JSON.parse(raw.slice(raw.indexOf('=')+1).trim().replace(/;$/,''));
let subset={entries:{},appLabels:{}};
for(const [id,e] of Object.entries(all.entries))if(s.includes(id))subset.entries[id]=e;
const script=x=>'<script>\n'+x.replace(/<\/script/gi,'<\\/script')+'\n</script>';
s=s.replace('</head>','<!-- BEGIN RESCUE I18N -->\n'+script('window.PENT_I18N_CATALOG='+JSON.stringify(subset)+';')+'\n'+script(readFileSync('js/i18n/runtime.js','utf8'))+'\n<!-- END RESCUE I18N -->\n</head>');
writeFileSync(f,s);
