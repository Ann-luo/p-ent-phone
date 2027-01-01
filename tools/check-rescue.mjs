// 救援功能防丢检查:每版 HTML 与 APK 构建前都跑,缺一项直接失败,不许发出去。
// 用法: node tools/check-rescue.mjs [单HTML文件路径]
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SPLIT = { 'js/desktop/shell.js': ['js/desktop/shell/01-registry.js','js/desktop/shell/02-desktop-backup.js','js/desktop/shell/03-messages-games.js'] };
const read = (p) => SPLIT[p] ? SPLIT[p].map((x) => readFileSync(join(ROOT, x), 'utf8')).join('') : readFileSync(join(ROOT, p), 'utf8');
let fail = 0;
const ok = (c, n) => { if (!c) { fail++; console.error('  ✗ FAIL: ' + n); } else console.log('  ✓ ' + n); };

// 源码层:独立救急页 + 统一入口 + 各入口齐全
ok(existsSync(join(ROOT, 'assets/rescue.html')), '独立救急页 assets/rescue.html 存在(APK内含)');
const rescue = read('assets/rescue.html');
for (const k of ['pentRescueBtnExport','pentRescueBtnSafe','pentRescueBtnRestart','pentRescueBtnDiag','__pentRescueRefresh','pent_vue_pilot_cfg'])
  ok(rescue.includes(k), '救急核心功能含 ' + k);
ok(!/<script src=|<link /.test(rescue), '救急页零外部依赖');
ok(rescue.includes('pent_safe_mode') && !rescue.includes('pentRescueBtnLegacy'), '救急安全模式且无旧版按钮');
const index = read('index.html');
ok(index.includes('window.pentOpenRescue') && index.includes("location.href='assets/rescue.html'"), '统一入口 pentOpenRescue + 独立页回退');
ok(index.includes('#rescue') && index.includes('__pentBooted'), '#rescue独立入口 + 看门狗');
ok(index.includes('pent_safe_mode') && index.includes('pentExitSafeMode'), '主程序安全模式+退出入口');
for (const [f, n] of [['js/desktop/shell.js','桌面/聊天锁屏'],['js/apps/settings.js','设置'],['vue-pilot/src/PagesApp.ts','Vue锁屏']])
  ok(read(f).includes('pentOpenRescue'), n + '救急入口保留');
const settingsSrc = read('js/apps/settings.js').replace(/\\"/g, '"');
ok(settingsSrc.includes('id="pRescueBanner"') && settingsSrc.indexOf('pRescueBanner') < settingsSrc.indexOf('帮助与使用说明'), '设置最上方备份救急大横幅保留');
ok(settingsSrc.includes('id="pHelpRescueBanner"') && settingsSrc.indexOf('pHelpRescueBanner') < settingsSrc.indexOf('dbeeb251c44345'), '帮助开头备份救急醒目入口保留');
ok(read('js/core/loader.js').includes('__pentInlineModules'), '单HTML懒加载内嵌注册表支持');
ok(read('tools/build-single-html.mjs').includes('pentRescueOverlay'), '单HTML构建内嵌救急overlay');

// 产物层(传了单HTML路径才查)
const single = process.argv[2];
if (single) {
  const html = readFileSync(single, 'utf8');
  ok(html.includes('id="pentRescueOverlay"'), '单HTML产物含内嵌救急overlay');
  ok(html.includes('pentRescueBtnExport') && html.includes('pentRescueBtnSafe') && !html.includes('pentRescueBtnLegacy'), '单HTML产物含救急核心功能且无旧版按钮');
  ok(!/<script src=/.test(html), '单HTML产物无外部脚本');
  ok(html.indexOf('pentRescueOverlay') < html.indexOf('id="pentSplash"'), '单HTML救急在主界面之前执行');
}
if (fail) { console.error('RESCUE CHECK FAILED: ' + fail + ' 项缺失,禁止发布'); process.exit(1); }
console.log('RESCUE CHECK OK');
