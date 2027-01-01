"""Merge reviewed overrides into translator-produced draft. No network required to build."""
import json,pathlib,re,sys
ROOT=pathlib.Path(__file__).resolve().parent.parent
source=json.loads((ROOT/'docs/i18n/catalog-source.json').read_text())
draft_path=pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'docs/i18n/en-draft.json'
draft=json.loads(draft_path.read_text())
overrides={}
for line in (ROOT/'docs/i18n/overrides.tsv').read_text().splitlines():
 if '\t' in line:
  zh,en=line.split('\t',1);overrides[zh]=en.strip()
direct_path=ROOT/'docs/i18n/manual-en.json'
direct=json.loads(direct_path.read_text()) if direct_path.exists() else {}
out={};fallback=[];reviewed=0
for key,e in source['entries'].items():
 zh=e['zh'];en=direct.get(key,overrides.get(zh))
 if en is not None:reviewed+=1
 else:
  en=draft.get(key,'').strip()
  if not en or '⁇' in en or re.search(r'[\u3400-\u9fff]',en) or len(en)>max(3500,len(zh)*15) or re.search(r'(?:\\.\\s*){10,}',en):en='';fallback.append(key)
 # For fragments preserve required whitespace at boundaries.
 if en:
  if zh[:1].isspace() and not en[:1].isspace():en=' '+en
  if zh[-1:].isspace() and not en[-1:].isspace():en+=' '
 out[key]={'zh':zh,'en':en}
data={'entries':out,'appLabels':source['appLabels']}
(ROOT/'js/i18n/catalog.js').write_text('window.PENT_I18N_CATALOG='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n')
report={'entries':len(out),'english_nonempty':len(out)-len(fallback),'reviewed_overrides':reviewed,'fallback':fallback}
(ROOT/'docs/i18n/coverage.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
print(report['entries'],'entries,',report['english_nonempty'],'nonempty,',reviewed,'hand-curated,',len(fallback),'fallbacks')
