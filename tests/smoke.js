// 最小 CI 冒烟：核心链路（聊天上下文压缩—记忆提炼限长—查手机限长—备份迁移/导入校验）
// + 全 JS 语法 + index 引用 + 版本一致性。零依赖，Node 直接跑：node tests/smoke.js
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ FAIL: ' + name); }
}

// ── 1. 全 JS 语法 ─────────────────────────────────────────────
console.log('[syntax]');
function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}
const jsFiles = walk(path.join(ROOT, 'js'), []);
let syntaxBad = [];
for (const f of jsFiles) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
  catch (e) { syntaxBad.push(path.relative(ROOT, f)); }
}
ok(syntaxBad.length === 0, jsFiles.length + ' 个 JS 语法全过' + (syntaxBad.length ? '，坏：' + syntaxBad.join(',') : ''));

// ── 2. index.html 引用齐全 ────────────────────────────────────
console.log('[index]');
const index = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const refs = [...index.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
const missing = refs.filter(r => !fs.existsSync(path.join(ROOT, r)));
ok(missing.length === 0, refs.length + ' 个 script 引用齐全' + (missing.length ? '，缺：' + missing.join(',') : ''));
ok(index.includes('js/core/hardening.js'), 'hardening.js 已加载');
ok(index.indexOf('hardening.js') < index.indexOf('js/provider.js'), 'hardening 在 provider 之前加载（预算拦截生效）');

// ── 3. 版本一致性 ─────────────────────────────────────────────
console.log('[version]');
const manifest = fs.readFileSync(path.join(ROOT, 'android-shell/AndroidManifest.xml'), 'utf8');
const vName = (manifest.match(/versionName="([^"]+)"/) || [])[1];
const steal = fs.readFileSync(path.join(ROOT, 'js/core/steal-update.js'), 'utf8');
const hard = fs.readFileSync(path.join(ROOT, 'js/core/hardening.js'), 'utf8');
ok(steal.includes("VERSION = '" + vName + "'"), '更新器版本 = Manifest ' + vName);
ok(hard.includes("APP_VERSION = '" + vName + "'"), '备份戳版本 = Manifest ' + vName);

// ── 4. 加载 hardening（假 localStorage）──────────────────────
console.log('[hardening]');
const store = {};
const sandbox = {
  console,
  localStorage: {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
  }
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(hard, sandbox);
const phard = sandbox.phard;
ok(!!phard, 'phard 加载');

// ── 5. Token 硬预算 ───────────────────────────────────────────
console.log('[budget]');
phard.setBudgetCfg({ dailyCalls: 2, monthlyCalls: 0, dailyTokens: 0, monthlyTokens: 0 });
ok(!phard.budgetCheck(100), '预算内放行');
phard.budgetRecord(100); phard.budgetRecord(100);
ok(!!phard.budgetCheck(100), '日调用达上限拦截');
phard.setBudgetCfg({ dailyCalls: 0, dailyTokens: 250 });
ok(!!phard.budgetCheck(100), '日 Token 将超限拦截（已用200+100>250）');
ok(!phard.budgetCheck(40), '日 Token 预算内放行');
phard.setBudgetCfg({ dailyTokens: 0, monthlyCalls: 2 });
ok(!!phard.budgetCheck(10), '月调用达上限拦截');
phard.setBudgetCfg({ monthlyCalls: 0 });
ok(!phard.budgetCheck(999999), '全不限时放行');

// ── 6. 上下文压缩（聊天链路）──────────────────────────────────
console.log('[compress]');
const msgs = [{ role: 'system', content: '你是沈执' }];
for (let i = 0; i < 100; i++) msgs.push({ role: i % 2 ? 'assistant' : 'user', content: '第' + i + '条 ' + 'x'.repeat(200) });
const comp = phard.compressMessages(msgs, 6000);
const compLen = comp.reduce((a, m) => a + m.content.length, 0);
ok(compLen <= 7000, '压缩后长度受控（' + compLen + '）');
ok(comp[0].content.includes('沈执'), 'system 保留');
ok(comp.some(m => m.content.includes('上下文压缩')), '中间摘要备注存在');
ok(comp[comp.length - 1].content.includes('第99条'), '最近消息保留');
ok(msgs.length === 101, '原数组不被改动');
const single = phard.compressMessages([{ role: 'user', content: '头' + 'y'.repeat(30000) + '尾' }], 6000);
ok(single[0].content.length <= 6100 && single[0].content.includes('已压缩'), '单条超长头尾保留（查手机/提炼 prompt）');
ok(phard.compressText('z'.repeat(20000), 12000).length <= 12050, '记忆提炼限长 12000');
ok(phard.compressText('z'.repeat(20000), 6000).length <= 6050, '查手机限长 6000');

// ── 7. 备份迁移 + 校验和（备份导入链路）──────────────────────
console.log('[backup]');
const v1 = { ls: { pent_theme: '"matcha"', pent_aiphone_lock_a_b: 'secret' }, idb: { room_a_b: { messages: [{ role: 'user', text: 'hi' }] }, pent_revphone_a_b: { lock: { pin: '1234', hint: 'x' }, drafts: [] } } };
const mig1 = phard.migrateBackup(v1);
ok(mig1.fromVersion === 1 && mig1.data.v === 3, 'v1 → v3 迁移');
ok(!('pent_aiphone_lock_a_b' in mig1.data.ls), '迁移剥离 AI 小手机密码键');
ok(!mig1.data.idb.pent_revphone_a_b.lock.pin, '迁移剥离 lock.pin');
const stamped = phard.stampBackup(JSON.parse(JSON.stringify(mig1.data)));
ok(stamped.checksum && stamped.counts.ls >= 1, '盖戳：校验和+计数');
const migOk = phard.migrateBackup(JSON.parse(JSON.stringify(stamped)));
ok(migOk.data.v === 3, 'v3 备份校验通过可导入');
const tampered = JSON.parse(JSON.stringify(stamped));
tampered.ls.pent_theme = '"moonlight"';
let tamperRejected = false;
try { phard.migrateBackup(tampered); } catch (e) { tamperRejected = /校验和/.test(e.message); }
ok(tamperRejected, '篡改备份校验和拒绝导入');
let futureRejected = false;
try { phard.migrateBackup({ v: 99, ls: {}, idb: {} }); } catch (e) { futureRejected = true; }
ok(futureRejected, '未来版本备份拒绝（提示升级）');

// ── 8. 源码守卫：关键接线不回退 ───────────────────────────────
console.log('[guards]');
const provider = fs.readFileSync(path.join(ROOT, 'js/provider.js'), 'utf8');
ok(provider.includes('budgetCheck') && provider.includes('BUDGET_EXCEEDED'), 'provider 硬预算拦截接线');
ok(provider.includes('compressMessages'), 'provider 上下文压缩接线');
const shell = fs.readFileSync(path.join(ROOT, 'js/desktop/shell.js'), 'utf8');
ok(shell.includes('pbackupDrill') && shell.includes('_pbackupPrepare'), '恢复演练+导入校验共用 prepare');
ok(shell.includes('stampBackup'), '导出盖版本戳');
const memory = fs.readFileSync(path.join(ROOT, 'js/memory.js'), 'utf8');
ok(memory.includes('compressText(recent, 12000)'), '记忆提炼限长接线');
const check = fs.readFileSync(path.join(ROOT, 'js/apps/check.js'), 'utf8');
ok(check.includes('compressText(d, 6000)'), '查手机限长接线');
const settings = fs.readFileSync(path.join(ROOT, 'js/apps/settings.js'), 'utf8');
ok(settings.includes('Token 硬预算') && settings.includes('恢复演练自检'), '设置页预算+演练入口');
ok(settings.includes('备份恢复演练') && settings.includes('Token 硬预算 / 上下文压缩'), '帮助页同步');

console.log('\nSMOKE ' + pass + '/' + (pass + fail) + (fail ? ' FAILED' : ' OK'));
process.exit(fail ? 1 : 0);
