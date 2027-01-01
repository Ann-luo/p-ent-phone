// 单文件 HTML 救急故障模拟(假数据,不用真 Key):
// 构建单 HTML -> #rescue 独立入口直达救急(主程序在假环境报错也不挡)
// -> 数据检测/救急备份剥Key/安全模式/脱敏诊断/关闭重开 -> 内嵌懒加载模块可用
process.on('unhandledRejection', () => {}); // 主程序假环境报错=故障模拟本身,不许拖垮救急
import { JSDOM, VirtualConsole } from '../vue-pilot/node_modules/jsdom/lib/api.js';
import { readFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
let pass = 0, fail = 0;
const ok = (c, n) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL: ') + n); };
const tick = (ms) => new Promise((r) => setTimeout(r, ms));

const out = join(mkdtempSync(join(tmpdir(), 'pent-single-')), 'p-ent-phone.html');
execFileSync(process.execPath, [join(ROOT, 'tools/build-single-html.mjs'), out], { stdio: 'pipe' });
const html = readFileSync(out, 'utf8');
ok(!/<script src=/.test(html) && !/<link [^>]*href="(?!data:)/.test(html), '单HTML无外部脚本/样式引用');
ok(html.includes('id="pentRescueOverlay"') && html.includes('pentRescueBtnExport'), '救急页已内嵌overlay');
ok(html.includes('__pentInlineModules') && html.includes('js/vue/pages-vue.js'), '懒加载模块注册表内嵌');
ok(html.indexOf('pentRescueOverlay') < html.indexOf('id="pentSplash"'), '救急overlay在主界面之前执行');

const vc = new VirtualConsole(); vc.on('jsdomError', () => {});
const dom = new JSDOM(html, { url: 'https://localhost/p-ent-phone.html#rescue', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc, beforeParse(w){w.localStorage.setItem('pent_ui_language_v1','zh-CN');} });
const w = dom.window;
await tick(300);
const overlay = w.document.getElementById('pentRescueOverlay');
ok(!!overlay && overlay.style.display === 'block', '#rescue独立入口直达救急页');
ok(w.__pentRescueEmbedded === true && typeof w.pentOpenRescue === 'function', '内嵌模式+统一入口函数');
ok(Object.keys(w.__pentInlineModules || {}).length === 29, '内嵌懒加载模块29个');

w.localStorage.setItem('pent_memos', JSON.stringify([{ t: '单文件救急', d: 1 }]));
w.localStorage.setItem('pent_memvec_cfg', JSON.stringify({ key: 'SECRET_VEC' }));
w.__pentRescueRefresh();
ok(w.document.getElementById('pentRescueStatus').textContent.includes('数据还在'), '数据检测读到本地数据');

let saved = null;
w.PentNative = { saveTextFile: (t, n, m, txt) => { saved = { n, txt }; return true; } };
w.document.getElementById('pentRescueBtnExport').click();
await tick(200);
ok(!!saved && saved.txt.includes('单文件救急') && !saved.txt.includes('SECRET_VEC'), '救急备份导出且不带Key');
ok(!!saved && JSON.parse(saved.txt).v === 3 && !!JSON.parse(saved.txt).checksum, '救急备份v3+校验和兼容导入');

w.localStorage.setItem('pent_vue_pilot_cfg', JSON.stringify({memo:false}));
w.document.getElementById('pentRescueBtnSafe').click();
ok(w.localStorage.getItem('pent_safe_mode') === '1' && w.localStorage.getItem('pent_vue_pilot_cfg') === null, '安全模式开启且旧配置清除');

let diag = '';
Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async (t) => { diag = t; } }, configurable: true });
w.document.getElementById('pentRescueBtnDiag').click();
await tick(50);
ok(diag.includes('救急诊断') && diag.includes('单HTML内嵌') && !diag.includes('SECRET'), '脱敏诊断含入口模式不含Key');

w.document.getElementById('pentRescueBtnClose').click();
ok(overlay.style.display === 'none' && !w.location.hash.includes('rescue'), '关闭救急页并清#rescue');
w.pentOpenRescue();
ok(overlay.style.display === 'block', 'pentOpenRescue重开救急页');

await w.PLazy.loadApp('paMemo');
ok(typeof w.prMemo === 'function' && typeof w.PVuePages === 'object', '内嵌懒加载备忘录+Vue可用(不请求外部文件)');

console.log(`\nSINGLE-HTML ${pass}/${pass + fail}${fail ? ' FAILED' : ' OK'}`);
process.exit(fail ? 1 : 0);
