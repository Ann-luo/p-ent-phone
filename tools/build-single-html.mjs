// 单文件 HTML 构建:把 index.html 的 CSS/JS/图标全部内联,懒加载模块进
// __pentInlineModules 注册表,独立救急页(assets/rescue.html)内嵌成 overlay。
// 救急入口不依赖 Vue/主程序:overlay 在 body 最前面,文件名后加 #rescue 直接进;
// 主界面白屏/初始化失败时看门狗与锁屏/设置入口都走 pentOpenRescue() 打开它。
// 用法: node tools/build-single-html.mjs [输出路径]   默认 dist/p-ent-phone.html
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || join(ROOT, 'dist', 'p-ent-phone.html');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const escScript = (code) => code.replace(/<\/script/gi, '<\\/script');
const escStyle = (code) => code.replace(/<\/style/gi, '<\\/style');
function must(cond, msg) { if (!cond) throw new Error('build-single-html: ' + msg); }

execFileSync(process.execPath, [join(ROOT, 'tools/check-rescue.mjs')], { stdio: 'inherit' }); // 救援防丢:缺了不许构建
let html = read('index.html');

// 1) 图标 data URI
for (const icon of ['assets/icon-192.png', 'assets/icon-512.png']) {
  const b64 = readFileSync(join(ROOT, icon)).toString('base64');
  must(html.includes(icon), 'index 未引用 ' + icon);
  html = html.split(icon).join('data:image/png;base64,' + b64);
}
// 2) CSS 内联
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (m, href) =>
  '<style>\n/* inlined: ' + href + ' */\n' + escStyle(read(href)) + '\n</style>');
// 3) 外链 JS 内联(保持原顺序)
let inlined = 0;
html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
  inlined++;
  return '<script>\n/* inlined: ' + src + ' */\n' + escScript(read(src)) + '\n</script>';
});
must(inlined >= 20, '内联脚本太少: ' + inlined);

// 3.5) 樱桃原创美术资源内联(桌面/记忆插画,单文件不断图)
for (const art of ['assets/cherry-soda-art.svg', 'assets/cherry-memory-art.svg', 'assets/moonlight-art.webp', 'assets/matcha-art.webp', 'assets/pixel-art.webp', 'assets/mist-art.webp']) {
  const b64 = readFileSync(join(ROOT, art)).toString('base64');
  must(html.includes(art), '主题美术资源未被引用 ' + art);
  const uri = 'data:image/' + (art.endsWith('.webp') ? 'webp' : 'svg+xml') + ';base64,' + b64;
  html = html.split('../' + art).join(uri).split(art).join(uri);
}

// 4) 懒加载模块注册表(PLazy 优先从这里注入,不请求相对路径)
const lazy = [
  'js/apps/calc.js','js/apps/calendar.js','js/apps/check.js','js/apps/clock.js','js/apps/cottage.js',
  'js/apps/dialer.js','js/apps/forum/01-feed.js','js/apps/forum/02-detail.js','js/apps/guide.js','js/apps/maps.js','js/apps/media.js',
  'js/apps/memo.js','js/apps/model-manager.js','js/apps/music.js','js/apps/reverse/01-core.js','js/apps/reverse/02-pages.js','js/apps/settings.js',
  'js/apps/store.js','js/apps/weather.js',
  'js/games/2048.js','js/games/blackjack.js','js/games/drawguess.js','js/games/flight.js','js/games/gomoku.js',
  'js/games/guess.js','js/games/minesweeper.js','js/games/rps.js','js/games/snake.js',
  'js/vue/pages-vue.js',
];
const registry = {};
for (const src of lazy) registry[src] = read(src);
const registryScript = '<script>\n/* 单HTML内嵌懒加载模块注册表(PLazy 读取) */\nwindow.__pentInlineModules='
  + escScript(JSON.stringify(registry)) + ';\n</script>';

// 5) 救急页内嵌:同一份 assets/rescue.html,作用域 CSS + overlay 外层,body 最前面执行
const rescue = read('assets/rescue.html');
const rStyle = (rescue.match(/<style>([\s\S]*?)<\/style>/) || [])[1];
const rBody = (rescue.match(/<body class="pent-rescue">([\s\S]*?)<\/body>/) || [])[1];
must(rStyle && rBody, 'rescue.html 结构对不上(需要 <style> 与 <body class="pent-rescue">)');
must(rBody.includes('pentRescueBtnExport') && rBody.includes('__pentRescueRefresh'), 'rescue.html 缺救急核心功能');
const rescueEmbed = '<!-- 单HTML内嵌救急页:源自 assets/rescue.html,不依赖 Vue/主程序,#rescue 独立入口 -->\n'
  + '<style>\n#pentRescueOverlay{position:fixed;inset:0;overflow-y:auto;z-index:2147483647;display:none}\n'
  + escStyle(rStyle) + '\n</style>\n'
  + '<div id="pentRescueOverlay" class="pent-rescue" role="dialog" aria-label="小手机救急页">\n'
  + rBody.trim() + '\n</div>\n';
must(html.includes('<body>'), 'index 缺 <body>');
html = html.replace('<body>', '<body>\n' + rescueEmbed + registryScript + '\n');

// 6) 自检:不许残留外部引用(单文件拿走就能用)
const bad = [];
if (/<script src=/.test(html)) bad.push('script src');
if (/<link [^>]*href="(?!data:)/.test(html)) bad.push('link href');
if (/<img class="ps-icon" src="(?!data:)/.test(html)) bad.push('splash img src'); // JS 字符串里的动态 img(头像等)不算静态外链
if (html.includes('assets/rescue.html') && !html.includes("location.href='assets/rescue.html'")) bad.push('rescue 外链');
for (const k of ['pentRescueOverlay', '__pentInlineModules', 'pentOpenRescue', 'pentRescueBtnExport', 'js/vue/pages-vue.js'])
  if (!html.includes(k)) bad.push('缺 ' + k);
must(bad.length === 0, '自检失败: ' + bad.join(', '));

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
execFileSync(process.execPath, [join(ROOT, 'tools/check-rescue.mjs'), out], { stdio: 'inherit' });
console.log('single-html OK -> ' + out + ' (' + (html.length / 1024).toFixed(0) + ' KB, 内联脚本 ' + inlined + ', 懒加载模块 ' + lazy.length + ', 救急页已内嵌)');
