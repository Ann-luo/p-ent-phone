// 构建：TS -> 单文件 IIFE bundle 到 js/vue/pages-vue.js（懒加载，首屏不解析）
// 目标 es2017 兼容老 WebView；production + minify；体积预算见契约文档。
import { build } from 'esbuild';
import { statSync } from 'node:fs';

await build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2017'],
  platform: 'browser',
  outfile: '../js/vue/pages-vue.js',
  define: {
    'process.env.NODE_ENV': '"production"',
    __VUE_OPTIONS_API__: 'true',
    __VUE_PROD_DEVTOOLS__: 'false',
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
  },
  banner: { js: '/* p-ent-phone Vue3+TS 渐进迁移 bundle（源: vue-pilot/src，勿手改） */' },
});
const kb = (statSync('../js/vue/pages-vue.js').size / 1024).toFixed(1);
console.log('pages-vue.js ' + kb + ' KB (预算 ≤180KB)');
if (statSync('../js/vue/pages-vue.js').size > 180 * 1024) {
  console.error('超体积预算，停下汇报');
  process.exit(1);
}
