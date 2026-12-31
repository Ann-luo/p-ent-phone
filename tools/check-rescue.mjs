// 救援功能防丢检查:每版 HTML 与 APK 构建前都跑,缺一项直接失败,不许发出去。
// 用法: node tools/check-rescue.mjs [单HTML文件路径]
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
let fail = 0;
const ok = (c, n) => { if (!c) { fail++; console.error('  ✗ FAIL: ' + n); } else console.log('  ✓ ' + n); };

// 源码层:独立救急页 + 统一入口 + 各入口齐全
ok(existsSync(join(ROOT, 'assets/rescue.html')), '独立救急页 assets/rescue.html 存在(APK内含)');
const rescue = read('assets/rescue.html');
for (const k of ['pentRescueBtnExport','pentRescueBtnLegacy','pentRescueBtnRestart','pentRescueBtnDiag','__pentRescueRefresh','pent_vue_pilot_cfg'])
  ok(rescue.includes(k), '救急核心功能含 ' + k);
ok(!/<script src=|<link /.test(rescue), '救急页零外部依赖');
ok(rescue.includes('cardshop:false,chat:false'), '救急切旧版二十九开关含聊天');
const index = read('index.html');
ok(index.includes('window.pentOpenRescue') && index.includes("location.href='assets/rescue.html'"), '统一入口 pentOpenRescue + 独立页回退');
ok(index.includes('#rescue') && index.includes('__pentBooted'), '#rescue独立入口 + 看门狗');
for (const [f, n] of [['js/desktop/shell.js','桌面/聊天锁屏'],['js/apps/settings.js','设置'],['vue-pilot/src/PagesApp.ts','Vue锁屏']])
  ok(read(f).includes('pentOpenRescue'), n + '救急入口保留');
const settingsSrc = read('js/apps/settings.js');
ok(settingsSrc.includes('id="pRescueBanner"') && settingsSrc.indexOf('pRescueBanner') < settingsSrc.indexOf('帮助与使用说明'), '设置最上方备份救急大横幅保留');
ok(settingsSrc.includes('id="pHelpRescueBanner"') && settingsSrc.indexOf('pHelpRescueBanner') < settingsSrc.indexOf('第一次用，照着做'), '帮助开头备份救急醒目入口保留');
ok(read('js/core/loader.js').includes('__pentInlineModules'), '单HTML懒加载内嵌注册表支持');
ok(read('tools/build-single-html.mjs').includes('pentRescueOverlay'), '单HTML构建内嵌救急overlay');

// 产物层(传了单HTML路径才查)
const single = process.argv[2];
if (single) {
  const html = readFileSync(single, 'utf8');
  ok(html.includes('id="pentRescueOverlay"'), '单HTML产物含内嵌救急overlay');
  ok(html.includes('pentRescueBtnExport') && html.includes('__pentRescueRefresh'), '单HTML产物含救急核心功能');
  ok(!/<script src=/.test(html), '单HTML产物无外部脚本');
  ok(html.indexOf('pentRescueOverlay') < html.indexOf('id="pentSplash"'), '单HTML救急在主界面之前执行');
}
if (fail) { console.error('RESCUE CHECK FAILED: ' + fail + ' 项缺失,禁止发布'); process.exit(1); }
console.log('RESCUE CHECK OK');
