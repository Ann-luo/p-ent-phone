// 最小 CI 冒烟：核心链路（聊天上下文压缩—记忆提炼限长—查手机限长—备份迁移/导入校验）
// + 全 JS 语法 + index 引用 + 版本一致性。零依赖，Node 直接跑：node tests/smoke.js
'use strict';
require('./i18n-harness.cjs');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const _localeSource=JSON.parse(require('fs').readFileSync(path.join(ROOT,'docs/i18n/catalog-source.json'),'utf8')).entries;
const _renderZh=s=>s.replace(/PI18n\.t\(["']([a-f0-9]+)["']\)/g,(_,id)=>_localeSource[id]?.zh||'').replace(/<!--\/?pi(?::[a-f0-9]+)?-->/g,'').replace(/\\(["'])/g,'$1');
const SPLIT_MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/module-split-manifest.json'), 'utf8'));
const _readFileSync = fs.readFileSync;
fs.readFileSync = function (file, ...args) {
  const rel = path.relative(ROOT, String(file)).split(path.sep).join('/');
  if (SPLIT_MANIFEST[rel]) return SPLIT_MANIFEST[rel].parts.map((part) => _readFileSync(path.join(ROOT, part), 'utf8')).join('');
  return _readFileSync(file, ...args);
};
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ FAIL: ' + name); }
}
// 重构第2步起业务代码统一走 PStore：vm 沙盒同真机顺序先载 store.js
const STORE_SRC = fs.readFileSync(path.join(ROOT, 'js/core/store.js'), 'utf8');
function loadStore(sb) { vm.runInContext(STORE_SRC, sb); }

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
    removeItem: k => { delete store[k]; },
    key: i => Object.keys(store)[i] ?? null,
    get length() { return Object.keys(store).length; }
  }
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/core/store.js'), 'utf8'), sandbox);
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
ok(memory.includes("compressText(recent, pctx('extractChars'))"), '记忆提炼限长接线');
const check = fs.readFileSync(path.join(ROOT, 'js/apps/check.js'), 'utf8');
ok(check.includes("compressText(d, pctx('checkChars'))"), '查手机限长接线');
const settings = fs.readFileSync(path.join(ROOT, 'js/apps/settings.js'), 'utf8');
ok(_renderZh(settings).includes('Token 硬预算') && _renderZh(settings).includes('恢复演练自检'), '设置页预算+演练入口');
ok(_renderZh(settings).includes('备份恢复演练') && _renderZh(settings).includes('Token 硬预算 / 上下文压缩'), '帮助页同步');


// ── 9. 玩法第一批：互怼/群聊/宠物/新游戏 ─────────────────────
console.log('[play-batch1]');
const playSrc = fs.readFileSync(path.join(ROOT, 'js/core/play-batch1.js'), 'utf8');
const sb2store = {};
const sb2 = { console, localStorage: {
  getItem: k => (k in sb2store ? sb2store[k] : null),
  setItem: (k, v) => { sb2store[k] = String(v); },
  removeItem: k => { delete sb2store[k]; } } };
sb2.window = sb2; sb2.activeAgentId = 'a1'; sb2.activeRoomId = 'r1';
sb2.agents = [{ id: 'a1', name: '沈执' }, { id: 'a2', name: '阿梨' }];
sb2.getAgentName = () => '沈执'; sb2.userProfile = { name: '安染' };
vm.createContext(sb2);
loadStore(sb2); vm.runInContext(playSrc, sb2);
const pplay = sb2.pplay;
ok(!!pplay, 'pplay 加载');
ok(pplay.members().length === 4 && pplay.members()[0].name === '沈执', '群成员=当前角色+其他角色+NPC补齐');
const bl = pplay.banterLines('今天天气不错');
ok(bl.length === 3 && bl[0].text.includes('今天天气不错'), '本地互怼三条且接梗原文');
const parsed = pplay.parseLines('沈执：你又熬夜\n路人甲：混进来\n阿梨：吃瓜\n坏行', ['沈执', '阿梨'], 6);
ok(parsed.length === 2, '模型台词只认群成员（防编人/注入）');
// 群聊话题隔离 + 上限
pplay.groupSave('a1', 'r1', [{ author: '沈执', text: 'hi', time: 1 }]);
ok(pplay.groupLoad('a1', 'r1').length === 1 && pplay.groupLoad('a1', 'r2').length === 0, '群聊按话题隔离');
pplay.groupSave('a1', 'r1', Array.from({ length: 300 }, (_, i) => ({ author: 'x', text: 'm' + i, time: i })));
ok(pplay.groupLoad('a1', 'r1').length === 200, '群聊上限 200 条');
// 宠物：领养后动作/衰减/生病/治疗/隔离
let pet = pplay.petLoad('a1', 'r1'); pet.bornAt = 1000; pet.lastAt = 1000; pet.name = '哈基米';
pplay.petSave('a1', 'r1', pet);
const fed = pplay.petAction('a1', 'r1', 'feed', 1000);
ok(fed.ok && fed.pet.hunger === 100, '喂食涨饱腹（封顶100）');
const decayed = pplay.petTick(Object.assign({}, fed.pet), 1000 + 10 * 3600000);
ok(decayed.hunger === 60 && decayed.energy === 50, '10小时衰减：饱腹-40 精力-50');
let sickPet = pplay.petLoad('a1', 'r1'); sickPet.sick = true; sickPet.health = 30; sickPet.lastAt = Date.now(); sickPet.lastHealAt = 0;
pplay.petSave('a1', 'r1', sickPet);
ok(!pplay.petAction('a1', 'r1', 'walk', Date.now()).ok, '生病不能遛弯');
const healed = pplay.petAction('a1', 'r1', 'heal', Date.now());
ok(healed.ok && !healed.pet.sick && healed.pet.health === 65, '看医生治好+健康');
ok(pplay.petLoad('a1', 'r2').bornAt === 0, '宠物按话题隔离（新话题未领养）');
ok(!pplay.petAction('a1', 'r2', 'feed', 3000).ok, '未领养不能喂食');
// 飞行棋移动/反弹
const flightSrc = fs.readFileSync(path.join(ROOT, 'js/games/flight.js'), 'utf8');
const sb3 = { console }; sb3.window = sb3; vm.createContext(sb3);
vm.runInContext(flightSrc, sb3);
ok(sb3.pflightMove(0, 6) === 6 && sb3.pflightMove(28, 2) === 30, '飞行棋正常移动/精确到终点');
ok(sb3.pflightMove(28, 5) === 27, '飞行棋超过终点反弹');
// 接线守卫
ok(index.includes('js/core/play-batch1.js') && index.includes('id="paPet"'), 'index 加载玩法模块+宠物App');
const loader = fs.readFileSync(path.join(ROOT, 'js/core/loader.js'), 'utf8');
ok(loader.includes('pgame_drawguess') && loader.includes('pgame_flight'), '新游戏按需加载注册');
ok(shell.includes("label:'宠物'") && shell.includes('pgameDrawGuess') && shell.includes('pgameFlight'), '桌面注册宠物+两新游戏');
const moments = fs.readFileSync(path.join(ROOT, 'js/features/moments.js'), 'utf8');
ok(moments.includes('pmomentBanter') && moments.includes('pgroupOpen'), '朋友圈互怼/群聊入口');
ok(_renderZh(settings).includes('朋友圈互怼') && _renderZh(settings).includes('AI 宠物养成') && _renderZh(settings).includes('你画我猜'), '帮助页同步新玩法');
// 性能守卫
const enhance = fs.readFileSync(path.join(ROOT, 'js/core/enhance.js'), 'utf8');
ok(enhance.includes('_hookNotifyIv') && enhance.includes('clearInterval(_hookNotifyIv)'), '性能：通知钩子轮询自停');
ok(shell.includes('if(!document.hidden)ptick()'), '性能：桌面后台不刷');
const life = fs.readFileSync(path.join(ROOT, 'js/core/life-extras.js'), 'utf8');
ok(life.includes('_pmoodTier'), '性能：情绪天气档位不变不重绘');


// ── 10. 玩法第二批：写歌/头像/节日生日/通话/偷看 ─────────────
console.log('[play-batch2]');
const play2Src = fs.readFileSync(path.join(ROOT, 'js/core/play-batch2.js'), 'utf8');
const sb4store = {};
const sb4 = { console, localStorage: {
  getItem: k => (k in sb4store ? sb4store[k] : null),
  setItem: (k, v) => { sb4store[k] = String(v); },
  removeItem: k => { delete sb4store[k]; } } };
sb4.window = sb4; sb4.activeAgentId = 'a1'; sb4.activeRoomId = 'r1';
sb4.getAgentName = () => '沈执'; sb4.userProfile = { name: '安染' };
vm.createContext(sb4);
loadStore(sb4); vm.runInContext(play2Src, sb4);
const p2 = sb4.pplay2;
ok(!!p2, 'pplay2 加载');
const song = p2.localSong('熬夜', '沈执', '安染', 'seed1');
ok(song.title.includes('熬夜') && song.lyrics.includes('副歌') && song.by === 'local', '本地写歌：歌名/副歌/本地标记');
ok(p2.localSong('熬夜', '沈执', '安染', 'seed1').lyrics === song.lyrics, '本地写歌同种子可复现');
const av = p2.codeAvatarSVG('cat', 'x1');
ok(av.startsWith('data:image/svg+xml;utf8,') && decodeURIComponent(av).includes('<svg'), '代码头像 SVG 生成');
ok(p2.sanitizeImgSrc(av) === av, '代码头像可存（清洗放行）');
ok(p2.sanitizeImgSrc('javascript:alert(1)') === '' && p2.sanitizeImgSrc('http://x/y.png') === '', '图片源清洗：拒 javascript/http');
ok(p2.sanitizeImgSrc('https://x.example/a.png') !== '', '图片源清洗：放行 https');
ok(p2.sanitizeImgSrc('data:image/svg+xml;utf8,' + encodeURIComponent('<svg><script>alert(1)</script></svg>')) === '', '图片源清洗：拒带脚本 SVG');
ok(p2.validImgBase('https://api.openai.com/v1') && !p2.validImgBase('http://api.openai.com/v1'), '生图 API 只许 https');
ok(p2.festivalForDate(new Date(2026, 11, 25)).name === '圣诞节', '节日触发：12-25 圣诞');
ok(p2.festivalForDate(new Date(2026, 1, 17)).name === '春节', '农历节日：2026 春节');
ok(p2.festivalForDate(new Date(2026, 6, 15)) === null, '普通日无节日');
const nf = p2.nextFestival(new Date(2026, 11, 26));
ok(nf && nf.days >= 1 && nf.days <= 366, '下一个节日可算');
ok(p2.normMD('3-5') === '03-05' && p2.normMD('13-40') === '' && p2.normMD('02-30') === '', '生日格式校验');
ok(p2.daysUntilMD('12-25', new Date(2026, 11, 25)) === 0, '生日当天=0天');
ok(p2.daysUntilMD('01-01', new Date(2026, 11, 31)) === 1, '跨年生日倒计时');
ok(p2.daysUntilMD('02-29', new Date(2027, 1, 28)) === 0, '2月29生日非闰年按2月28');
ok(p2.peekChance(0) === 0.3 && p2.peekChance(100) === 0.85, '偷看抓包率随次数涨且封顶');
ok(p2.peekOutcome(0, 0.1).caught === true && p2.peekOutcome(0, 0.9).caught === false, '偷看结果可判定');
// 存储隔离+上限+脏数据清洗
let d2 = p2.load('a1', 'r1');
d2.songs = Array.from({ length: 80 }, (_, i) => ({ title: 's' + i, lyrics: 'x', time: i }));
d2.userBirthday = '03-15';
p2.save('a1', 'r1', d2);
ok(p2.load('a1', 'r1').songs.length === 50, '歌曲上限 50');
ok(p2.load('a1', 'r2').songs.length === 0 && p2.load('a1', 'r2').userBirthday === '', '第二批数据按话题隔离');
sb4store['pent_play2_a1_r9'] = JSON.stringify({ songs: 'bad', avatars: [{ src: 'javascript:x' }], peekCount: -5 });
const dirty = p2.load('a1', 'r9');
ok(dirty.songs.length === 0 && dirty.avatars.length === 0 && dirty.peekCount === 0, '脏数据清洗不崩');
// 接线守卫
ok(index.includes('js/core/play-batch2.js') && index.includes('id="paSurprise"'), 'index 加载第二批+惊喜App');
ok(shell.includes("label:'惊喜'") && shell.includes('prSurprise'), '桌面注册惊喜App');
const dialer = fs.readFileSync(path.join(ROOT, 'vue-pilot/src/PagesApp.ts'), 'utf8');
ok(dialer.includes("pcallStart?.('voice')") && dialer.includes("pcallStart?.('video')") && _renderZh(dialer).includes('语音通话') && _renderZh(dialer).includes('视频通话'), '电话App通话入口在Vue页');
ok(_renderZh(settings).includes('惊喜 App') && _renderZh(settings).includes('偷看日记') && _renderZh(settings).includes('生图 API'), '帮助页同步第二批玩法');
const state = fs.readFileSync(path.join(ROOT, 'js/core/state.js'), 'utf8');
ok(state.includes('song_first') && state.includes('diary_peek') && state.includes('call_first'), '第二批成就注册');
// 性能/清理守卫
ok(_renderZh(play2Src).includes('document.hidden') && _renderZh(play2Src).includes('callCleanup'), '性能：通话后台不刷+挂断清理定时器');
ok(_renderZh(play2Src).includes('slice(0, 20)') && _renderZh(play2Src).includes('stopMelody'), '性能：列表限渲染+旋律可停');


// ── 11. v3.5.2 改进：通话加号/互拨/头像改版/写歌限长 ──────────
console.log('[play-batch2-v352]');
ok(index.includes("pcallStart('voice')") && index.includes("pcallStart('video')") && index.includes('语音通话') && index.includes('视频通话'), '聊天加号菜单有语音/视频通话');
ok(_renderZh(play2Src).includes('pcallIncoming') && _renderZh(play2Src).includes('pcallAccept') && _renderZh(play2Src).includes('pcallReject'), 'AI主动来电弹窗可接可挂');
ok(_renderZh(play2Src).includes('scheduleRedial') && _renderZh(play2Src).includes('_redialCount >= 2'), '挂断后它可再拨（最多2次）');
ok(_renderZh(play2Src).includes('[CALL:voice]') && _renderZh(play2Src).includes('_pcallHooked'), '聊天标记触发AI主动来电');
ok(_renderZh(play2Src).includes('pcallSend') && _renderZh(play2Src).includes('纯打字') && _renderZh(play2Src).includes('ttsConfiguredOn'), '通话打字互动+没TTS纯打字');
ok(_renderZh(play2Src).includes('personaMemoryContext') && _renderZh(play2Src).includes('buildAvatarPrompt'), '头像/通话/写歌带人设记忆');
ok(_renderZh(play2Src).includes('pavApply') && _renderZh(play2Src).includes('设为头像'), '生成头像可设为全局头像');
ok(_renderZh(play2Src).includes('pavDownload') && _renderZh(play2Src).includes('pavToAlbum') && _renderZh(play2Src).includes('pavDelete') && _renderZh(play2Src).includes('pavImport'), '头像可下载/存相册/删除/导入');
ok(p2.SONG_INPUT_MAX === 200 && _renderZh(play2Src).includes('输入太长了'), '写歌输入上限200字拦截');
ok(p2.localSong('x'.repeat(500), '沈执', '安染', 's').theme.length === 200, '本地写歌素材截断200');
ok(Object.keys(p2.AV_TARGETS).length === 3 && p2.avatarPromptFallback('user', '猫耳', '月夜').includes('user'), '头像三目标+提示词兜底');
ok(_renderZh(settings).includes('聊天加号里语音/视频通话') && _renderZh(settings).includes('最多200字'), '帮助页同步v3.5.2');

// ── 12. v3.5.3 来电修复/记忆/宠物共养/寄语/ASR ───────────────
console.log('[v353]');
const sendSrc = fs.readFileSync(path.join(ROOT, 'js/chat/send.js'), 'utf8');
const play1Src = fs.readFileSync(path.join(ROOT, 'js/core/play-batch1.js'), 'utf8');
const widgetsSrc = fs.readFileSync(path.join(ROOT, 'js/core/widgets.js'), 'utf8');
const enhanceSrc = fs.readFileSync(path.join(ROOT, 'js/core/enhance.js'), 'utf8');
ok(_renderZh(play2Src).includes('pcallParseReply') && sendSrc.includes('pcallParseReply'), '发送链路直接解析CALL标记触发来电');
ok(sendSrc.includes('CALL:(voice|video)') && _renderZh(play2Src).includes('_callSeen'), '流式剥标记+兜底扫描去重');
ok(_renderZh(play2Src).includes('memAdd(aid, rid, summary') && _renderZh(play2Src).includes('通话后记一笔'), '通话总结进记忆（人设第一人称）');
ok(play1Src.includes('ppetAiCare') && play1Src.includes('让') && play1Src.includes('aiLines'), '宠物AI一起动手+让它照顾');
ok(play1Src.includes('领养了宠物') && !play1Src.includes('一起照顾宠物'), '只有领养进记忆，日常照顾不记');
ok(play1Src.includes("pent_pet_' + aid + '_' + rid"), '宠物按话题隔离');
ok(shell.includes("label:'宠物'") && shell.includes("label:'惊喜'"), '新应用在PAPPS（商店/锁/卸载派生）');
ok(widgetsSrc.includes('pmottoSet') && index.includes('lsMotto') && _renderZh(settings).includes('桌面/锁屏寄语'), '寄语可自定义（桌面+锁屏+设置）');
ok(enhanceSrc.includes('SpeechRecognition') && enhanceSrc.includes('audio/transcriptions') && _renderZh(settings).includes('语音转文字'), '语音转文字系统+API+帮助');
ok(_renderZh(settings).includes('宠物共养与寄语') && _renderZh(settings).includes('日常喂食遛弯等照顾不记'), '帮助页同步宠物不刷记忆');


// ── 13. v3.5.4 AI主动记 + 通话(语音/视频)摘要进上下文 ─────────────
console.log('[v354]');
const _pr = p2.parseRemember('好呀[REMEMBER]她不吃香菜[/REMEMBER]记下了[REMEMBER]她不吃香菜[/REMEMBER][REMEMBER]周五陪她去看展[/REMEMBER][REMEMBER]她怕黑[/REMEMBER][REMEMBER]第四条超限[/REMEMBER]');
ok(_pr.items.length === 3 && _pr.cleanText === '好呀记下了', '主动记标记解析：一次最多5条+去重+剥标记');
ok(p2.automemCfg().on === true, 'AI主动记开关默认开');
const _memSaved = [];
sb4.pmemConv = (a, r) => a + '::' + r;
sb4.pmemAdd = (conv, ev) => { _memSaved.push(conv + '|' + ev.text); return ev; };
sb4.showToast = () => {};
const _r1 = sb4.pmemParseReply('嗯[REMEMBER]她喜欢抹茶味[/REMEMBER]', { agentId: 'a1', roomId: 'r1' }, { execute: true, hint: true });
const _r2 = sb4.pmemParseReply('嗯[REMEMBER]她喜欢抹茶味[/REMEMBER]', { agentId: 'a1', roomId: 'r1' }, { execute: true, hint: true });
ok(_r1.saved === 1 && _r2.saved === 0 && _memSaved.length === 1, '主动记入宫殿+重复不记');
ok(sb4.pmemParseReply('x[REMEMBER]离线不该记[/REMEMBER]', { agentId: 'a1', roomId: 'r1' }, { execute: false }).saved === 0, '离线/中止只剥标记不记');
for (let i = 0; i < 25; i++) sb4.pmemParseReply('x[REMEMBER]第' + i + '件重要的事[/REMEMBER]', { agentId: 'a1', roomId: 'r1' }, { execute: true });
ok(_memSaved.length === 1 + p2.AUTOMEM_DAY_CAP - 1, '主动记每话题每天限频' + p2.AUTOMEM_DAY_CAP + '条');
const _hist = [{ role: 'assistant', content: '喂，想你了' }, { role: 'user', content: '我明天要去广州看展' }, { role: 'assistant', content: '记得带伞' }];
ok(p2.callSummary(_hist, 'ai', 'voice', 'connected', 120).includes('语音通话') && p2.callSummary(_hist, 'ai', 'voice', 'connected', 120).includes('看展'), '语音通话摘要含谁打+要点');
ok(p2.callSummary(_hist, 'me', 'video', 'connected', 60).includes('视频通话'), '视频通话摘要同样生成');
p2.callRecord('a1', 'r1', 'video', 'ai', 'connected', 90, _hist);
const _ctx = p2.callSummaryContext('a1', 'r1');
ok(_ctx.includes('最近通话摘要') && _ctx.includes('视频通话') && _ctx.length < 900, '通话摘要进上下文（只带摘要限长）');
ok(p2.callSummaryContext('a1', 'rX') === '', '通话摘要按话题隔离');
ok(sendSrc.includes('pmemParseReply') && sendSrc.includes('REMEMBER'), '发送链路解析主动记标记+流式剥标记');
ok(_renderZh(settings).includes('AI 主动记') && _renderZh(settings).includes('pautomemToggle') && _renderZh(settings).includes('通话摘要进上下文'), '设置开关+帮助页同步主动记/通话摘要');
ok(_renderZh(settings).includes('语音转文字') && _renderZh(settings).includes('语音输入') && _renderZh(settings).includes('Whisper'), '帮助页有语音转文字说明');
ok(_renderZh(play2Src).includes('callSummaryContext(c.aid, c.rid)') && _renderZh(play2Src).includes('[REMEMBER]'), '提示词注入主动记规则+通话摘要');


// ── 14. v3.5.5 各处上下文上限可调 ────────────────────────────────
console.log('[v355-ctx]');
ok(phard.CTX_DEFAULTS.chatMsgs === 50 && phard.CTX_DEFAULTS.moments === 8 && phard.CTX_DEFAULTS.checkChars === 6000 && phard.CTX_DEFAULTS.extractChars === 12000, '上下文默认上限=原硬编码');
ok(phard.ctxCfg().smsMsgs === 30 && phard.ctxCfg().groupHist === 8 && phard.ctxCfg().callSummaries === 3, '短信/群聊/通话摘要默认上限');
phard.setCtxCfg({ chatMsgs: 5, moments: 0, checkChars: 10, smsMsgs: 99999 });
ok(phard.ctxCfg().chatMsgs === 5 && phard.ctxCfg().moments === 0, '上下文上限可调+0=不带');
ok(phard.ctxCfg().checkChars === 500 && phard.ctxCfg().smsMsgs === 200, '上下文上限范围钳制防填坏');
ok(phard.ptail([1,2,3], 0).length === 0 && phard.ptail([1,2,3], 2).join() === '2,3', 'ptail 0条返回空（避slice(-0)坑）');
phard.setCtxCfg({ chatMsgs: 50, moments: 8, checkChars: 6000, smsMsgs: 30 });
const promptSrc = fs.readFileSync(path.join(ROOT, 'js/chat/prompt-api.js'), 'utf8');
ok(promptSrc.includes("pctx('chatMsgs')") && promptSrc.includes("pctx('moments')") && promptSrc.includes("pctx('forumPosts')") && promptSrc.includes("pctx('coreMem')"), '聊天/朋友圈/论坛/核心档案上下文接可调上限');
ok(_renderZh(settings).includes('各处上下文上限') && _renderZh(settings).includes('phardSetCtx') && _renderZh(settings).includes('默认上限：聊天消息50条'), '设置区+帮助页列明默认上限');
ok(_renderZh(play2Src).includes("pctx('callHist')") && play1Src.includes("pctx('groupHist')"), '通话/群聊上下文接可调上限');

// ── 15. v3.5.6 宠物照顾不记 + 记忆人设第一人称 ────────────────
console.log('[v356]');
const memSrc = fs.readFileSync(path.join(ROOT, 'js/memory.js'), 'utf8');
ok(_renderZh(memSrc).includes('第一人称像你自己在心里记的') && _renderZh(memSrc).includes('别写死性别') && !_renderZh(memSrc).includes('第三人称写她'), '提炼提示词：人设第一人称+称呼不写死');
ok(_renderZh(play2Src).includes('2-4句沉浸细节') && _renderZh(play2Src).includes('不要条目式报告'), '主动记/通话总结沉浸细节非条目');
ok(p2.callSummary(_hist, 'ai', 'voice', 'connected', 120).startsWith('今天'), '本地通话摘要沉浸式开头');
ok(_renderZh(settings).includes('不写死性别') && _renderZh(settings).includes('只有领养会记进记忆'), '帮助页同步v3.5.6');


// ── 16. v3.5.7 向量检索 + 主动记必须记清单 ────────────────────
console.log('[v357]');
const memStore = {};
const sb5 = { console, localStorage: {
  getItem: k => (k in memStore ? memStore[k] : null),
  setItem: (k, v) => { memStore[k] = String(v); },
  removeItem: k => { delete memStore[k]; },
  key: i => Object.keys(memStore)[i] || null,
  get length() { return Object.keys(memStore).length; } } };
sb5.window = sb5; sb5.btoa = btoa; sb5.atob = atob;
sb5.PStore = { ls: { getRaw: k => (k in memStore ? memStore[k] : null),
  setRaw: (k, v) => { memStore[k] = String(v); },
  getJSON: (k, d) => { try { return k in memStore ? JSON.parse(memStore[k]) : d; } catch (e) { return d; } },
  setJSON: (k, v) => { memStore[k] = JSON.stringify(v); } } };
vm.createContext(sb5);
loadStore(sb5); vm.runInContext(memSrc, sb5);
ok(sb5.pmemVecCfg().on === false && !sb5.pmemVecReady(), '向量检索默认关/没填不就绪（降级本地）');
ok(Math.abs(sb5.pmemVecCosine([1,0],[1,0]) - 1) < 1e-9 && sb5.pmemVecCosine([1,0],[0,1]) === 0, '余弦相似度正确');
const _qv = sb5.pmemVecDequantize(sb5.pmemVecQuantize([0.5,-0.25,0.125,0,0.9,-0.9,0.01,0.02]));
ok(_qv && _qv.length === 8 && Math.abs(_qv[0] - 0.5) < 0.01 && Math.abs(_qv[5] + 0.9) < 0.01, '向量量化往返误差小');
ok(sb5.pmemVecHybrid(0.5, null) === 0.5 && sb5.pmemVecHybrid(0.5, 0.8) > 0.5 && sb5.pmemVecHybrid(0.5, 0.1) < 0.5, '混合排序：语义高加分/低降分/无向量本地分');
sb5.pmemAdd('a::r', { text: '对方养了一只叫团子的猫', importance: 8, tier: 'must', category: 'identity' });
sb5.pmemAdd('a::r', { text: '今天天气不错适合散步', importance: 3, tier: 'optional', category: 'daily' });
const _cat = sb5.pmemLoad('a::r').find(e => e.text.includes('团子'));
const _vecHit = sb5.pmemRecall('a::r', '毛茸茸的小家伙', 6, { vecSims: { [_cat.id]: 0.9 } });
ok(_vecHit.some(e => e.id === _cat.id), '语义命中绕过关键词门槛召回（说法不同也想起来）');
ok(sb5.pautomemClassify ? true : !!sb4.pautomemClassify, '主动记分类器存在');
ok(sb4.pautomemClassify('对方生日是三月五号').importance === 9, '必须记：生日高重要度');
ok(sb4.pautomemClassify('对方对花生过敏').category === 'preference', '必须记：忌讳归偏好禁忌');
ok(sb4.pautomemClassify('我们约好周末去看海').category === 'promise', '必须记：约定归承诺');
ok(_renderZh(play2Src).includes('必须记清单') && _renderZh(play2Src).includes('情绪转折') && _renderZh(play2Src).includes('宁可多记一条也别漏'), '主动记提示词：必须记清单+主动性拉高');
ok(_renderZh(play2Src).includes('pautomemSettingsHTML') && _renderZh(play2Src).includes('自定义必须记') && _renderZh(play2Src).includes('本地兜底'), '自定义关键词/规则设置+本地兜底');
ok(_renderZh(settings).includes('pautomemSettingsHTML') && _renderZh(settings).includes('必须记清单') && _renderZh(settings).includes('向量语义找记忆'), '设置区+帮助页同步v3.5.7');
ok(_renderZh(memSrc).includes('pmemVecWarm') && _renderZh(memSrc).includes('pent_memvec_cfg') && _renderZh(memSrc).includes('按你的渠道计费'), '向量配置/预热/计费明示');
const promptApiSrc = fs.readFileSync(path.join(ROOT, 'js/chat/prompt-api.js'), 'utf8');
ok(promptApiSrc.includes('await pmemVecWarm'), '主聊天拼提示词前预热向量');
ok(sendSrc.includes('userText: msgText'), '发送链路传用户原话供关键词兜底');


// ── 17. 真群聊 ────────────────────────────────────────────────
console.log('[groupchat]');
const gcSrc = fs.readFileSync(path.join(ROOT, 'js/core/groupchat.js'), 'utf8');
const gcStore = {};
const sb6 = { console, setInterval: () => 0, clearInterval: () => {},
  localStorage: { getItem: k => (k in gcStore ? gcStore[k] : null),
    setItem: (k, v) => { gcStore[k] = String(v); }, removeItem: k => { delete gcStore[k]; } },
  document: { hidden: false, getElementById: () => null } };
sb6.window = sb6;
sb6.agents = [{ id: 'a1', name: '沈执', personaTemplate: '病娇' }, { id: 'a2', name: '小满', personaTemplate: '损友' }];
sb6.rooms = { a1: [{ id: 'r1', name: '日常' }, { id: 'r2', name: '平行' }], a2: [{ id: 'r1', name: '日常' }] };
sb6.activeAgentId = 'a1'; sb6.activeRoomId = 'r1'; sb6.userProfile = { name: '安染' };
vm.createContext(sb6);
loadStore(sb6); vm.runInContext(gcSrc, sb6);
const gc = sb6.pgroupChatLib;
ok(gc.allMembers().length === 3, '群成员按智能体×话题为单位');
const _g = gc.normGroup({ id: 'g1', name: '修罗场', owner: 'me',
  members: gc.allMembers(), rules: { mode: 'mention', perRound: 2, order: 'seq' },
  msgs: [{ author: '沈执', key: 'a1::r1', text: '群里的话', time: 1 }] });
ok(gc.mentionedIn('@小满 你说', _g).join() === 'a2::r1', '@点名识别');
ok(gc.pickRepliers(_g, '@小满 你说', ['a2::r1'])[0].key === 'a2::r1', '只回@规则：被@必回');
_g.muted = { 'a2::r1': -1 };
ok(gc.isMuted(_g, 'a2::r1') && gc.pickRepliers(_g, '', []).every(m => m.key !== 'a2::r1'), '禁言成员不发言');
_g.rules = { mode: 'random', perRound: 2, order: 'random' }; _g.muted = {};
ok(gc.pickRepliers(_g, '', []).length === 2, '随机抽+每轮条数规则');
gcStore['pent_groups'] = JSON.stringify([_g]);
ok(gc.groupContextFor('a1', 'r1').includes('群聊动态'), '群动态进当前话题聊天上下文');
ok(gc.groupContextFor('a9', 'r9') === '', '不在群里的话题看不到群动态');
ok(gcSrc.includes('pgroupLeave') && gcSrc.includes('pgroupKick') && gcSrc.includes('pgroupDelete') &&
   gcSrc.includes('pgroupSetOwner') && gcSrc.includes('pgroupMute') && gcSrc.includes('pgroupExport'), '退群/踢人/删群/群主/禁言/导出齐全');
ok(gcSrc.includes('后台活动') && gcSrc.includes('pent_groups') && gcSrc.includes('groupMemMsgs'), '后台默认关+进备份键+动态条数可调');
ok(index.includes('js/core/groupchat.js') && index.includes('id="paGroup"'), 'index 加载群聊+桌面App容器');
const shellSrc2 = fs.readFileSync(path.join(ROOT, 'js/desktop/shell.js'), 'utf8');
ok(shellSrc2.includes("id:'paGroup'") && shellSrc2.includes("label:'群聊'") && shellSrc2.includes('prGroup()'), '群聊注册PAPPS进商店/锁/卸载体系');
ok(_renderZh(settings).includes('真群聊') && _renderZh(settings).includes('聊天带群聊动态'), '帮助页同步真群聊');
// 群聊进记忆门控：闲聊不记，必须记清单才记
ok(gc.groupMemoryCandidates('哈哈今天天气不错', [{ text: '笑死，你说得对' }]).length === 0, '群聊日常闲聊不进记忆');
ok(gc.groupMemoryCandidates('', [{ text: '来了来了，刚在忙' }, { text: '我先冒个泡' }]).length === 0, '群友本地台词不进记忆');
ok(gc.groupMemoryCandidates('我生日是3月5号', []).length === 1, '群聊生日进记忆');
ok(gc.groupMemoryCandidates('我讨厌香菜，我过敏', [])[0].category === 'preference', '群聊忌讳进记忆');
ok(gc.groupMemoryCandidates('记住我下周要考研', [])[0].explicit === true, '群聊说记住进记忆');
ok(gc.groupMemoryCandidates('', [{ text: '我喜欢吃辣' }]).length === 0, '成员闲聊喜好不刷记忆');
ok(gc.groupMemoryCandidates('', [{ text: '说好了，下次一起陪你去' }]).length === 1, '成员涉及用户的约定进记忆');
ok(!gcSrc.includes('聊了：') && gcSrc.includes('groupMemoryCandidates') && gcSrc.includes('日常闲聊不记'), '每轮全记已移除改门控');
ok(_renderZh(settings).includes('日常闲聊、寒暄、玩笑和后台群友自己聊都不记'), '帮助页同步群聊记忆门控');


// ── 18. v3.5.9 记忆细节2-4句/500字 + 宫殿分页日历时间线 ────────
console.log('[v359]');
ok(_renderZh(memSrc).includes('PMEM_TEXT_MAX = 500') && _renderZh(memSrc).includes('2-4句、约100-320字') && _renderZh(memSrc).includes('草莓') && _renderZh(memSrc).includes('芒果'), '提炼2-4句细节+每条500字上限');
ok(sb5.pmemNormalize({ text: 'x'.repeat(900), category: 'event' }).text.length === 500, '记忆归一化截断500字');
ok(_renderZh(play2Src).includes('记2-4句沉浸细节') && _renderZh(play2Src).includes('slice(0, 500)') && !_renderZh(play2Src).includes('每条一句话'), '主动记2-4句+限长500');
const _longPr = p2.parseRemember('[REMEMBER]' + '细节'.repeat(400) + '[/REMEMBER]');
ok(_longPr.items[0].length === 500, '主动记标记解析上限500字');
const _callDetail = p2.callSummary([{role:'assistant',content:'喂，今天怎么样'},{role:'user',content:'我先吃了草莓，觉得不好吃'},{role:'user',content:'后来又吃了芒果，这个甜'},{role:'assistant',content:'那以后少买草莓'}], 'ai', 'voice', 'connected', 180);
ok(_callDetail.includes('草莓') && _callDetail.includes('芒果') && _callDetail.includes('少买草莓') && (_callDetail.match(/。/g) || []).length >= 3 && _callDetail.length <= 500, '本地通话总结2-4句过程细节');
ok(_renderZh(play2Src).includes('沉浸地记2-4句') && _renderZh(play2Src).includes('约120-300字'), '模型通话总结2-4句');
const _gcLong = gc.groupMemoryCandidates('记住' + '我今天先吃了草莓觉得不好吃，后来又吃了芒果，'.repeat(20), []);
ok(_gcLong.length === 1 && _gcLong[0].text.length === 360, '群聊候选保留过程细节360字');
const _gcNote = gc.groupMemoryNote({ name: '修罗场' }, { text: '我先吃了草莓觉得不好吃，后来又吃了芒果', fromUser: true }, [{ author: '小满', text: '芒果确实甜' }, { author: '沈执', text: '来了来了，刚在忙' }]);
ok(_gcNote.includes('草莓') && _gcNote.includes('芒果确实甜') && !_gcNote.includes('刚在忙') && (_gcNote.match(/。/g) || []).length >= 3 && _gcNote.length <= 500, '群聊记忆2-4句+语境+过滤罐头台词');
ok(_renderZh(memSrc).includes('PMEM_PAGE_SIZE = 30') && _renderZh(memSrc).includes('加载更多') && _renderZh(memSrc).includes('shownList'), '记忆宫殿分页加载更多（只渲染已显示）');
ok(_renderZh(memSrc).includes('pmemCalendarCounts') && _renderZh(memSrc).includes('_pmemCalendarHTML') && _renderZh(memSrc).includes('_pmemFilterDate'), '记忆宫殿日历按日期筛选+每天条数');
ok(_renderZh(memSrc).includes("'timeline'") && _renderZh(memSrc).includes('🕰️ 时间线') && _renderZh(memSrc).includes('📅 日历'), '记忆宫殿新增时间线/日历视图');
ok(sb5.pmemDateKey(new Date(2026, 11, 27, 23, 59).getTime()) === '2026-12-27', '日期键本地时区正确');
ok(_renderZh(settings).includes('2-4句沉浸细节') && _renderZh(settings).includes('每条记忆上限500字') && _renderZh(settings).includes('加载更多'), '帮助页同步v3.5.9');


// 宫殿 UI 实跑：分页只渲染30条、加载更多、日历筛选、时间线分组
sb5.agents = [{ id: 'a', name: '沈执' }]; sb5.rooms = { a: [{ id: 'r', name: '日常' }] };
sb5.activeAgentId = 'a'; sb5.activeRoomId = 'r';
const _memEl = { innerHTML: '', style: {} };
sb5.document = { getElementById: id => (id === 'paMemoryB' || id === 'pvueMemoryHost') ? _memEl : null };
sb5.pentVueMount = () => { sb5.prMemoryContent(); return true; };
sb5.pmEsc = x => String(x == null ? '' : x).replace(/&/g,'&amp;').replace(/</g,'&lt;');
sb5.PUI = { empty: (i,t,d) => '<div>' + t + d + '</div>', listRaw: h => '<div class="memrow">' + h + '</div>',
  setHTML: (el,h) => { el.innerHTML = h; } };
const _seed = [];
for (let i = 0; i < 65; i++) _seed.push(sb5.pmemNormalize({ id: 'seed' + i, text: '记忆条目' + i + '：先吃了草莓觉得不好吃，后来又吃了芒果，我把过程记下了。',
  category: 'daily', tier: 'optional', importance: 4, source: 'manual',
  time: new Date(2026, 11, i < 40 ? 27 : 26, 12, i % 60).getTime() }));
sb5.pmemSave('a::r', _seed);
sb5._pmemConvSel = 'a::r'; sb5._pmemView = 'list'; sb5._pmemFilterDate = ''; sb5._pmemShown = 30;
sb5.prMemoryManager();
ok((_memEl.innerHTML.match(/class="memrow"/g) || []).length === 30 && _memEl.innerHTML.includes('加载更多'), '宫殿分页：首屏只渲染30条+加载更多按钮');
sb5.pmemUISet('more', '1');
ok((_memEl.innerHTML.match(/class="memrow"/g) || []).length === 60, '加载更多后渲染60条');
// 固定到造数据所在的月份，避免跨月/跨年后用当前月份断言 2026 年 12 月而误报。
sb5._pmemCalMonth = '2026-12';
sb5.pmemUISet('view', 'calendar');
ok(_renderZh(_memEl.innerHTML).includes('2026年12月') && _renderZh(_memEl.innerHTML).includes('40条') && _renderZh(_memEl.innerHTML).includes('25条'), '日历视图显示每天条数');
sb5.pmemUISet('date', '2026-12-26');
ok((_memEl.innerHTML.match(/class="memrow"/g) || []).length === 25 && _memEl.innerHTML.includes('看全部日期'), '点日期只看当天25条');
sb5.pmemUISet('date', ''); sb5.pmemUISet('view', 'timeline');
ok(_memEl.innerHTML.includes('🕰️ 2026-12-27') && (_memEl.innerHTML.match(/class="memrow"/g) || []).length === 30, '时间线视图按日期分组+分页');
sb5.pmemUISet('calMonth', '1');
ok(sb5._pmemCalMonth === '2027-01', '日历跨月切换正确');
sb5.pmemUISet('date', '2026-99-99');
ok(sb5._pmemFilterDate === '', '非法日期筛选被拒绝不崩日历');


// ── 19. v3.5.10 打开聊天默认最新（不留在最早）──────────────────
console.log('[v3510-chat-latest]');
const renderSrc = fs.readFileSync(path.join(ROOT, 'js/chat/render.js'), 'utf8');
ok(shell.includes("phealChatPage(_restorePage||'chat')")&&shell.includes("switchPage(_restorePage)"), '桌面进聊天恢复子页/无记录回聊天重渲染');
ok(renderSrc.includes("renderMessages(true, { latest: true })") && !renderSrc.includes('setTimeout(function () {\n    try { renderMessages(true); }'), '打开聊天同步渲染最新窗口（不先露最早位置）');
ok(renderSrc.includes('opts.latest') && renderSrc.includes('_winEnd = total; _winStart = Math.max(0, total - RENDER_LIMIT)'), '滑动窗口尾部对齐最新一条');
ok(renderSrc.includes('!container.clientHeight') && renderSrc.includes("page.classList.contains('active')"), '隐藏时滚动归零不误加载更早消息');
const lockSrc = fs.readFileSync(path.join(ROOT, 'js/desktop/lock.js'), 'utf8');
ok(lockSrc.includes('phealChatPage(_page)') && lockSrc.includes('renderPageChat()'), '解锁恢复原页面/聊天页钉最新');
const initSrc = fs.readFileSync(path.join(ROOT, 'js/core/init.js'), 'utf8');
ok(initSrc.includes('pmsgWindowState().follow') && initSrc.includes('_winPinBottom(box)'), '回前台跟随最新时复钉、翻历史不打扰');
ok(_renderZh(settings).includes('打开默认显示最新消息并滚到底') && _renderZh(settings).includes('往上滑加载更早消息'), '帮助页同步打开聊天默认最新');
// 实跑渲染：先把窗口停在最早一段，再模拟打开聊天，应跳到最新 120 条并钉底
class _FakeEl {
  constructor(tag) { this.tagName = tag; this.children = []; this.dataset = {}; this.style = {};
    this._cls = new Set(); this._html = ''; this.textContent = ''; this.scrollTop = 0;
    this.scrollHeight = 10000; this.clientHeight = 600; this.offsetTop = 0; }
  get className() { return [...this._cls].join(' '); }
  set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get classList() { const s = this._cls; return { add: (...c) => c.forEach(x => s.add(x)),
    remove: (...c) => c.forEach(x => s.delete(x)), contains: c => s.has(c),
    toggle: (c, on) => { if (on) s.add(c); else s.delete(c); } }; }
  appendChild(c) { if (c && c._frag) { c.children.forEach(x => this.children.push(x)); c.children = []; }
    else if (c) this.children.push(c); return c; }
  set innerHTML(v) { this._html = v; if (!v) this.children = []; }
  get innerHTML() { return this._html; }
  querySelector() { return null; } querySelectorAll() { return []; }
  addEventListener() {} setAttribute() {} remove() {}
}
const _msgBox = new _FakeEl('div'); const _pageChat = new _FakeEl('div'); _pageChat.classList.add('active');
const sb7 = { console, setTimeout: () => 0, requestAnimationFrame: fn => fn(),
  document: { getElementById: id => id === 'messages' ? _msgBox : (id === 'pageChat' ? _pageChat : null),
    querySelectorAll: () => [], createElement: t => new _FakeEl(t),
    createDocumentFragment: () => { const f = new _FakeEl('frag'); f._frag = true; return f; },
    addEventListener: () => {} } };
sb7.window = sb7; sb7.activeAgentId = 'a1'; sb7.activeRoomId = 'r1';
sb7.messages = Array.from({ length: 500 }, (_, i) => ({ id: 'm' + i, role: i % 2 ? 'user' : 'ai',
  text: '消息' + i, time: 1700000000000 + i * 60000 }));
sb7.msgReactions = {}; sb7.userProfile = { name: '安染' }; sb7.getAgentName = () => '沈执';
sb7.updateMoodUI = () => {}; sb7.renderQuickReplies = () => {}; sb7.pentVueMount = () => true;
vm.createContext(sb7);
vm.runInContext(renderSrc, sb7);
// 模拟上次翻历史停在最早窗口
sb7._winTopic = 'a1/r1'; sb7._winStart = 0; sb7._winEnd = 120; sb7._winFollow = false;
_msgBox.scrollTop = 0;
sb7.renderPageChat();
const _st = sb7.pmsgWindowState();
ok(_st.start === 380 && _st.end === 500 && _st.follow === true, '打开聊天窗口对齐最新120条（380-500）');
ok(_msgBox.scrollTop === _msgBox.scrollHeight, '打开聊天滚到底部看最新');
const _rows = _msgBox.children.filter(c => c._cls.has('msg-row'));
ok(_rows.length === 120 && _rows[_rows.length - 1].dataset.msgId === 'm499', '渲染尾条是最新消息m499');
// 上滑加载更早仍可用（窗口往前挪、DOM不超400）
sb7.ploadEarlierMessages(true);
const _st2 = sb7.pmsgWindowState();
ok(_st2.start === 280 && _st2.end === 500, '上滑仍可加载更早（窗口280-500）');

// ── 20. v3.5.11 四层锁顺序（整机→桌面→聊天锁→AI小手机锁）──
const wholeSrc = fs.readFileSync(path.join(ROOT, "js/core/wholelock.js"), "utf8");
const shellSrc = fs.readFileSync(path.join(ROOT, 'js/desktop/shell.js'), 'utf8');
const deskLockSrc = fs.readFileSync(path.join(ROOT, 'js/desktop/lock.js'), 'utf8');
ok(!wholeSrc.includes("plsUnlock === 'function') plsUnlock()"), '通知跳转不绕过桌面锁（不再直调plsUnlock）');
ok(wholeSrc.includes('_pPendingAfterDesktop'), '桌面锁未开时通知目标排队等桌面解锁');
ok(shellSrc.includes('window.pwlIsLocked&&window.pwlIsLocked())return'), '整机锁未过时桌面锁不许先解');
ok(shellSrc.includes('_pPendingAfterDesktop'), '桌面解锁后打开排队的通知目标');
ok(shellSrc.includes("lockNow()){_pcurApp='phone'}"), '聊天锁没设密码时不卡桌面（lockNow失败照常进聊天）');
ok(deskLockSrc.includes('_lsUpperLocked()'), '上层锁未过时聊天锁不许先验密码');
ok(deskLockSrc.includes("_pcurApp === 'phone') lockNow()"), '自动锁只在聊天打开时弹，不盖别的App');
const helpSrc = fs.readFileSync(path.join(ROOT, 'js/apps/settings.js'), 'utf8');
ok(_renderZh(helpSrc).includes('③聊天锁') && _renderZh(helpSrc).includes('⑤AI 锁应用'), '帮助页写明五种锁顺序');
ok(shellSrc.includes('pwlOpenTarget(id);return'), '整机锁着时打开App排队不绕过');
ok(shellSrc.includes('if(_plsLocked){window._pPendingAfterDesktop=id;return}'), '桌面锁着时打开App排队不绕过');
ok(deskLockSrc.includes('function forgotLockPassword() {\n  if (_lsUpperLocked()) return;'), '上层锁未过时不许重置聊天锁');
ok(_renderZh(helpSrc).includes('v'+vName), '设置页脚版本同步Manifest');
const cssSrc9 = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
ok(cssSrc9.includes('#app.pent-show{animation:none!important') && cssSrc9.includes('body.pent-noflash .msg-row'), '聊天进场无淡入闪现');
const renderSrc10 = fs.readFileSync(path.join(ROOT, 'js/chat/render.js'), 'utf8');
ok(renderSrc10.includes("classList.add('pent-noflash')") && renderSrc10.includes("classList.remove('pent-noflash')"), '首屏渲染期间抑制消息淡入');
ok(cssSrc9.includes('#messages.pent-positioning{visibility:hidden!important}'), '聊天定位前消息区隐藏不闪最早对话框');
ok(renderSrc10.includes("classList.add('pent-positioning')") && renderSrc10.includes('pinAndReveal') && renderSrc10.includes('box.scrollTop=box.scrollHeight'), '渲染前藏消息区、钉到底两帧后露出');
ok(shellSrc.includes("classList.add('pent-positioning')"), '桌面点进聊天显示前先藏消息区');
ok(cssSrc9.includes('重构第9步：主题组件收口') && cssSrc9.includes('--p-accent-grad') && cssSrc9.includes('--p-btn-h:44px'), '第9步语义令牌+按钮高度');
ok(['moonlight','matcha','pixel','mist','cherry'].every(t => cssSrc9.includes('body[data-ptheme="'+t+'"]')), '五主题齐全');
ok(cssSrc9.includes('.tab-bar,.pnavbar') && cssSrc9.includes('.chat-header,.moments-header') && cssSrc9.includes('text-overflow:ellipsis'), 'Tab/顶栏统一+长标题省略不裁切');
(function(){ // 对比度：正文/次要对卡片底 ≥4.5，按钮字对强调色 ≥4.5（最终色值，与CSS对比度轮一致）
  const T={moonlight:['#16294d','#f2e7cd','#c3cfe4','#e8c87a','#2a2110'],matcha:['#fdfcf2','#3f4630','#5c6647','#4d6836','#fdfcf2'],pixel:['#33205f','#f3e3bd','#d3c2f2','#e8c87a','#3a2a10'],mist:['#fbfdfe','#2c4a66','#3f5f7a','#3f6d92','#fbfdfe'],cherry:['#fffaf2','#63302e','#864a44','#c22e2e','#fff6ec']};
  const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.substr(i,2),16)/255).map(v=>v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4));return .2126*c[0]+.7152*c[1]+.0722*c[2]};
  const cr=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
  ok(Object.values(T).every(t=>cr(t[1],t[0])>=4.5&&cr(t[2],t[0])>=4.5&&cr(t[4],t[3])>=4.5),'五主题对比度正文/次要/按钮≥4.5:1');
})();



// ── 21. v3.6.0 酒馆角色卡 + 世界书 App + 歌细化 ──
console.log('[tavern]');
const tavSrc = fs.readFileSync(path.join(ROOT, 'js/core/tavern.js'), 'utf8');
const storeSrc2 = fs.readFileSync(path.join(ROOT, 'js/apps/store.js'), 'utf8');
const enhSrc2 = fs.readFileSync(path.join(ROOT, 'js/core/enhance.js'), 'utf8');
const pb2Src = fs.readFileSync(path.join(ROOT, 'js/core/play-batch2.js'), 'utf8');
ok(index.includes('js/core/tavern.js') && index.includes('id="paWorldbook"'), '世界书App脚本+容器已注册');
ok(shellSrc.includes("id:'paWorldbook'") && shellSrc.includes("label:'世界书'"), '桌面有世界书图标');
const _pagesSrc=fs.readFileSync(path.join(ROOT,'vue-pilot/src/PagesApp.ts'),'utf8');
ok(shellSrc.includes("'paMemory','paWorldbook'") && _pagesSrc.includes("'paMemory', 'paWorldbook'"), '世界书不可删除/商店不可卸载');
ok(enhSrc2.includes("paWorldbook: '世界书（系统应用）'") && (enhSrc2.match(/paWorldbook/g) || []).length >= 2, 'AI不可锁也不可卸载世界书');
ok(_renderZh(helpSrc).includes('世界书 / 🃏 酒馆角色卡') && _renderZh(helpSrc).includes('每话题最多存 50 首'), '帮助页同步世界书+歌上限');
ok(pb2Src.includes('psongDelete') && pb2Src.includes('psongExportAll') && pb2Src.includes('psongMore') && _renderZh(pb2Src).includes('已存 '), '歌删除/导出/分页/上限提示齐全');
// 纯逻辑：vm 加载 tavern（假 localStorage/window）
const _ls = {};
const sbT = { console, setInterval: () => 0, clearInterval: () => {}, TextEncoder, TextDecoder, atob, btoa,
  localStorage: { getItem: k => (k in _ls ? _ls[k] : null), setItem: (k, v) => { _ls[k] = String(v); }, removeItem: k => delete _ls[k] },
  messages: [{ role: 'user', text: '我们去月亮湖吧' }], userProfile: { name: '安染' },
  activeAgentId: 'a1', activeRoomId: 'r1' };
sbT.window = sbT; sbT.globalThis = sbT;
vm.createContext(sbT);
loadStore(sbT); vm.runInContext(tavSrc, sbT);
const T = sbT.ptavern;
const cardV2 = { spec: 'chara_card_v2', spec_version: '2.0', data: { name: '沈执', description: '{{char}}是病娇', personality: '占有欲强', scenario: '雨夜', first_mes: '你来了，{{user}}', mes_example: '<START>\n{{char}}: 嗯', system_prompt: '', post_history_instructions: '保持人设', tags: ['病娇'],
  character_book: { name: '沈执书', entries: [
    { id: 0, keys: ['月亮湖'], secondary_keys: [], content: '月亮湖在城北', constant: false, selective: true, enabled: true, insertion_order: 10 },
    { id: 1, keys: [], content: '常驻设定', constant: true, enabled: true, insertion_order: 1 },
    { id: 2, keys: ['不存在词'], content: '不该触发', constant: false, enabled: true, insertion_order: 5 },
    { id: 3, keys: ['月亮湖'], content: '停用的', constant: false, enabled: false, insertion_order: 2 } ] } } };
const parsedCard = T.parseCard(cardV2);
ok(parsedCard && parsedCard.name === '沈执' && parsedCard.character_book.entries.length === 4, 'V2角色卡解析+内嵌世界书');
ok(T.parseCard({ name: '旧卡', description: 'V1', first_mes: 'hi' }).name === '旧卡', 'V1角色卡解析');
ok(T.personaFromCard(parsedCard).includes('沈执是病娇') && T.personaFromCard(parsedCard).includes('雨夜'), '人设组装含宏替换/场景');
const book = T.normBook(parsedCard.character_book);
const hits = T.matchEntries([book], '我们去月亮湖吧');
ok(hits.length === 2 && hits[0].entry.content === '常驻设定' && hits[1].entry.content === '月亮湖在城北', '世界书常驻+关键词触发/停用不触发/按序');
ok(T.matchEntries([book], '随便聊聊').length === 1, '关键词未命中只带常驻');
const exported = T.buildCard({ name: '沈执', personaTemplate: 'x', tavern: parsedCard }, [book]);
ok(exported.spec === 'chara_card_v2' && exported.data.character_book.entries.length === 4, '导出V2卡带世界书');
ok(T.parseCard(exported).name === '沈执', '导出卡可再导入（往返）');
// PNG 内嵌往返：最小 PNG（1x1）拼 IEND
const png1 = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c6360000000020001e221bc330000000049454e44ae426082', 'hex');
const pngCard = T.pngWithCard(png1.buffer.slice(png1.byteOffset, png1.byteOffset + png1.byteLength), cardV2);
const back = T.parsePngCard(pngCard.buffer.slice(pngCard.byteOffset, pngCard.byteOffset + pngCard.byteLength));
ok(back && back.data.name === '沈执', 'PNG角色卡内嵌/解析往返');
// 绑定：角色 vs 话题覆盖
_ls['pent_tavern_books'] = JSON.stringify([Object.assign({}, book, { id: 'book_x' })]);
_ls['pent_tavern_bind'] = JSON.stringify({ a1: ['book_x'] });
ok(T.boundBookIds('a1', 'r1').length === 1 && T.boundBookIds('a1', 'r2').length === 1, '角色绑定全部话题生效');
_ls['pent_tavern_bind'] = JSON.stringify({ a1: ['book_x'], 'a1__r1': [] });
ok(T.boundBookIds('a1', 'r1').length === 0 && T.boundBookIds('a1', 'r2').length === 1, '话题绑定覆盖角色（本话题不加载）');
ok(T.promptBlock('a1', 'r2').includes('月亮湖在城北'), 'prompt注入命中条目');
// 回归：空书点「加条目」不能没反应（空草稿条目曾被 normBook 过滤掉）
ok(T.normBook({ name: '空书', entries: [{ id: 'e_draft', keys: [], content: '', comment: '新条目', constant: false }] }).entries.length === 1, '空草稿条目（只有名字）不被清洗过滤');
const _wbEl = { innerHTML: '' };
sbT.document = { getElementById: id => (id === 'paWorldbookB' || id === 'pvueWorldbookHost') ? _wbEl : null };
sbT.pentVueMount = page => { if(page==='worldbook') sbT.prWorldbookContent(); if(page==='cardshop') sbT.prCardShopContent(); return true; };
sbT.showToast = () => {};
_ls['pent_tavern_books'] = JSON.stringify([{ id: 'book_empty', name: '空书', entries: [] }]);
sbT.ptavernAddEntry('book_empty');
ok(JSON.parse(_ls['pent_tavern_books'])[0].entries.length === 1, '加条目后条目真的存进去了');
ok(_wbEl.innerHTML.includes('id="ptvKeys"') && _wbEl.innerHTML.includes('保存条目') && _renderZh(_wbEl.innerHTML).includes('1 条'), '加条目后编辑框展开可见（不是没反应）');

// ── 22. v3.6.3 锁屏闪动消失回归 ──
ok(index.includes('__pentSplashGuardUntil') && index.includes("addEventListener('touchend'"), '开场轻触不穿透锁屏（幽灵点击保护窗）');
ok(index.includes('#pentSplash.ps-out{opacity:0;transform:scale(1.04);pointer-events:auto}'), '开场淡出期间继续挡点击');
ok(shellSrc.includes('Date.now()<window.__pentSplashGuardUntil'), '锁屏忽略开场保护窗内的点击');
ok(!shellSrc.includes('gen!==_plsGen'), '解锁不再依赖旧定时器（v3.7.4 同步硬隐藏）');
ok(shellSrc.includes('function plsUnlock(){if(!_plsLocked)return;'), '重复解锁调用直接忽略');

// ── 23. v3.6.3 文件选择不算切后台（导入不被锁屏吞）──
console.log('[lockguard]');
const wholeLockGuardSrc = fs.readFileSync(path.join(ROOT, "js/core/wholelock.js"), "utf8");
const aiSrc = fs.readFileSync(path.join(ROOT, 'js/core/aiphone.js'), 'utf8');
const mainJava = fs.readFileSync(path.join(ROOT, 'android-shell/src/com/annluo/pentphone/MainActivity.java'), 'utf8');
ok(hard.includes('pentLockGuard') && hard.includes("closest('input[type=\"file\"]')"), '守卫定义+点文件输入先开守卫');
ok(shellSrc.includes('pentLockGuard.active()'), '桌面锁切后台时查守卫');
ok(wholeLockGuardSrc.includes('pentLockGuard.active()) return'), '整App锁切后台时查守卫');
ok((aiSrc.match(/pentLockGuard\.active\(\)\) return/g) || []).length >= 2, 'AI小手机锁 visibility/pagehide 都查守卫');
ok(mainJava.includes("pentLockGuard.begin('file')") && mainJava.includes("pentLockGuard.begin('camera')") && mainJava.includes('pentLockGuard.returned()'), '原生文件选择/相机开守卫、回来续护');
// 纯逻辑：vm 加载 hardening 验证守卫状态机
const sbG = { console, setTimeout, clearTimeout, localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } };
sbG.window = sbG; vm.createContext(sbG); vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/core/store.js'), 'utf8'), sbG); vm.runInContext(hard, sbG);
ok(sbG.pentLockGuard.active() === false, '守卫默认关（自己切后台照常上锁）');
sbG.pentLockGuard.begin('file');
ok(sbG.pentLockGuard.active() === true, '点导入开守卫');
sbG.pentLockGuard.returned();
ok(sbG.pentLockGuard.active() === true && sbG.pentLockGuard._state().wentHidden === false, '选完回来续护3秒让导入处理完');

// v3.6.4 五锁逻辑
const chatLockSrc=fs.readFileSync(path.join(ROOT,'js/desktop/lock.js'),'utf8');
ok(shellSrc.includes('_pBackgroundLock')&&shellSrc.includes('pentLockGuard.active())return'),'真切后台统一锁、文件守卫统一不锁');
ok(shellSrc.includes("_pcurApp==='phone'&&id!=='phone'")&&shellSrc.includes('lockArm'),'退出/切出聊天预上锁');
ok(shellSrc.includes("_pcurApp==='paReverse'&&id!=='paReverse'")&&shellSrc.includes('prevRelock'),'退出/切出AI小手机上锁');
ok(chatLockSrc.includes('function lockArm')&&chatLockSrc.includes('pentLockGuard.active()'),'聊天锁预上锁不盖别的App、自动锁避开文件选择');
ok(_renderZh(helpSrc).includes('五种锁别搞混')&&_renderZh(helpSrc).includes('打开文件选择/相机/相册统一不算切后台'),'帮助页五锁说明同步');

// ── 24. v3.6.5 世界书导入分类回归（示例文件曾被误认角色卡）──
console.log('[worldbook-import]');
const exampleBook = { name: '哈基米国示例世界书', entries: [
  { keys: ['哈基米'], content: '哈基米国是安染陛下的王国，侍从Kit负责陪聊和干活。', enabled: true, constant: false, order: 1 },
  { keys: ['小手机'], content: 'p-ent-phone是陛下的开源小手机，不保证维护。', enabled: true, constant: false, order: 2 } ] };
ok(T.parseCard(exampleBook) === null, '只有 name+entries 不是角色卡');
ok(T.classifyImport(exampleBook).kind === 'book' && T.normBook(T.classifyImport(exampleBook).book).entries.length === 2, '示例世界书导入认成世界书（2条）');
ok(T.classifyImport(T.bookToTavern(T.normBook(exampleBook))).kind === 'book', '自己导出的世界书能再导入（往返）');
const stWorldInfo = { entries: { 0: { key: ['月'], keysecondary: ['湖'], content: '月亮湖', comment: '湖', disable: false, order: 5 },
  1: { key: [], content: '停用条目', constant: true, disable: true } } };
const stBook = T.normBook(T.classifyImport(stWorldInfo).book);
ok(T.classifyImport(stWorldInfo).kind === 'book' && stBook.entries.length === 2 && stBook.entries[0].secondary[0] === '湖' && stBook.entries[1].enabled === false, '酒馆 World Info entries 字典/keysecondary/disable 兼容');
ok(T.classifyImport([{ keys: ['a'], content: 'b' }]).kind === 'book', '顶层条目数组认成世界书');
ok(T.classifyImport({ name: '书', description: '说明', entries: [{ keys: ['a'], content: 'b' }] }).kind === 'book', '带 description 的世界书不误认角色');
ok(T.classifyImport(cardV2).kind === 'card' && T.classifyImport({ name: '旧卡', description: 'V1', first_mes: 'hi' }).kind === 'card', 'V2/V1 角色卡仍认角色（不误伤）');
ok(T.classifyImport({ name: '只有名字' }) === null, '只有名字的文件明确拒绝');
ok(_renderZh(tavSrc).includes("accept=\"*/*\"") && tavSrc.includes('0x89') && tavSrc.includes('\\uFEFF'), '选文件不灰掉/PNG按文件头认/JSON去BOM');
// ── 25. v3.6.6 导入去重 + 误认残留清理 ──
console.log('[tavern-dedupe]');
const nb1 = T.normBook(exampleBook), nb2 = T.normBook(JSON.parse(JSON.stringify(exampleBook)));
ok(T.bookSig(nb1) === T.bookSig(nb2), '同一本世界书签名一致（去重依据）');
ok(T.bookSig(nb1) !== T.bookSig(T.normBook({ name: '哈基米国示例世界书', entries: [{ keys: ['x'], content: 'y' }] })), '同名不同条目不误判重复');
const fakePersona = '你是哈基米国示例世界书。\n\n用简短自然的语气回复，像真人聊天一样，不要提自己是 AI 或角色卡。';
const fakeAgent = { id: 'agent_fake', name: '哈基米国示例世界书', avatar: '🃏', personaTemplate: fakePersona, tavern: { name: '哈基米国示例世界书', description: '', personality: '', scenario: '', first_mes: '', mes_example: '', system_prompt: '' } };
ok(T.isFakeBookAgent(fakeAgent, { '哈基米国示例世界书': 1 }, { '哈基米国示例世界书': 4 }) === true, '误导入的空人设同名角色被识别为残留');
const realAgent = { id: 'agent_real', name: 'Kit侍从', avatar: '🃏', personaTemplate: '你是Kit侍从。\n\n哈基米国侍从', tavern: { name: 'Kit侍从', description: '哈基米国侍从', first_mes: '陛下，侍从在。' } };
ok(T.isFakeBookAgent(realAgent, { '王宫世界书': 1 }, { 'Kit侍从': 1 }) === false, '真角色卡角色不被清理');
const manualAgent = { id: 'agent_m', name: '哈基米国示例世界书', personaTemplate: '我自己写的人设' };
ok(T.isFakeBookAgent(manualAgent, { '哈基米国示例世界书': 1 }, { '哈基米国示例世界书': 2 }) === false, '手动建的同名角色（无tavern空人设）不被清理');
ok(tavSrc.includes('findDupBook') && tavSrc.includes('不重复导入') && tavSrc.includes('不重复建') && tavSrc.includes('cleanupFakeAgents'), '导入去重+残留清理已接线');

ok(tavSrc.includes('dupNotice')&&tavSrc.includes('ptvDupModal')&&tavSrc.includes('知道啦'),'重复导入醒目弹窗');

// ── 26. v3.7.0 角色卡商店 + 新手小本本 ──
console.log('[card-shop]');
ok(index.includes('id="paCardShop"') && index.includes('id="paCardShopB"'), '角色卡商店容器已注册');
ok(shellSrc.includes("id:'paCardShop'") && shellSrc.includes("label:'角色卡商店'") && shellSrc.includes("id==='paCardShop')prCardShop()"), '桌面图标+打开分发角色卡商店');
ok(!shellSrc.includes("'paMemory','paWorldbook','paCardShop'") && !storeSrc2.includes('paCardShop') && !enhSrc2.includes('paCardShop'), '角色卡商店不在系统保护名单（可删/可锁/可卸载，应用商店按PAPPS列出）');
ok(T.PRESET_CARDS.length === 5 && T.PRESET_BOOKS.length === 4, '预设5角色+4世界书');
ok(T.PRESET_CARDS.every(p => { const n = T.presetCardText(p).length; return n >= 500 && n <= 1000; }), '每张预设角色卡500-1000字：' + T.PRESET_CARDS.map(p => p.data.name + T.presetCardText(p).length).join('/'));
ok(T.PRESET_BOOKS.every(p => { const n = T.presetBookText(p).length; return n >= 500 && n <= 1000; }), '每本预设世界书500-1000字：' + T.PRESET_BOOKS.map(p => p.book.name + T.presetBookText(p).length).join('/'));
ok(T.PRESET_CARDS.map(p => p.tag).join('/') === '温柔姐姐/毒舌损友/清冷学长/深夜电台/靠谱邻居' && T.PRESET_BOOKS.map(p => p.book.name).join('/') === '现代都市/校园时光/奇幻王国/海边小镇', '预设阵容对版');
ok(!/Kit|沈执/.test(JSON.stringify(T.PRESET_CARDS) + JSON.stringify(T.PRESET_BOOKS)), '预设不塞私人角色');
ok(_renderZh(helpSrc).includes('角色卡商店（一键导入）') && _renderZh(helpSrc).includes('新手小本本（基础+常见问题）') && _renderZh(helpSrc).includes('世界书不生效') && _renderZh(helpSrc).includes('Token 硬预算'), '帮助同步商店+新手小本本详细指南');
// 商店渲染 + 一键导入（假 DOM/agents）
const _shopEl = { innerHTML: '' };
sbT.document = { getElementById: id => (id === 'paCardShopB' || id === 'pvueCardShopHost') ? _shopEl : ((id === 'paWorldbookB' || id === 'pvueWorldbookHost') ? _wbEl : null) };
sbT.agents = []; sbT.messages = [];
let _opened = [];
sbT.popenApp = id => _opened.push(id);
sbT.switchAgent = () => null; sbT.setTimeout = fn => { fn(); return 0; };
sbT.saveAgents = () => {}; sbT.saveData = () => {}; sbT.renderMessages = () => {}; sbT.updateAgentSelector = () => {};
sbT.createAgent = (name, avatar, persona) => { const a = { id: 'agent_' + sbT.agents.length, name, avatar, personaTemplate: persona }; sbT.agents.push(a); return a; };
sbT.prCardShop();
ok(_shopEl.innerHTML.includes('林晚晴') && _shopEl.innerHTML.includes('陆小满') && _shopEl.innerHTML.includes('顾清寒') && _shopEl.innerHTML.includes('现代都市') && _shopEl.innerHTML.includes('一键导入'), '商店渲染5角色+4世界书+一键导入');
sbT.ptavernPresetCard('preset_sister');
ok(sbT.agents.length === 1 && sbT.agents[0].name === '林晚晴' && sbT.agents[0].avatar === '🌷' && sbT.messages.length === 1, '一键导入角色建角色+头像+开场白');
sbT.ptavernPresetCard('preset_sister');
ok(sbT.agents.length === 1 && _opened.includes('phone'), '已导入角色再点不建副本、去聊天');
sbT.ptavernPresetBook('preset_city');
ok(JSON.parse(_ls['pent_tavern_books']).some(b => b.name === '现代都市'), '一键导入世界书落库');
const _bookCount = JSON.parse(_ls['pent_tavern_books']).length;
sbT.ptavernPresetBook('preset_city');
ok(JSON.parse(_ls['pent_tavern_books']).length === _bookCount && _opened.includes('paWorldbook'), '已导入世界书再点不建副本、去世界书勾选');
sbT.prCardShop();
ok(_shopEl.innerHTML.includes('已导入 · 去聊天') && _shopEl.innerHTML.includes('已导入 · 去世界书勾选'), '商店已导入状态显示');

// ── 27. v3.7.2 新手小本本桌面 App（可删/商店下载回来） ──
console.log('[guide-app]');
const guideSrc = fs.readFileSync(path.join(ROOT, 'vue-pilot/src/PagesApp.ts'), 'utf8');
const loaderSrc = fs.readFileSync(path.join(ROOT, 'js/core/loader.js'), 'utf8');
ok(index.includes('id="paGuide"') && index.includes('id="paGuideB"'), '新手小本本容器已注册');
ok(shellSrc.includes("id:'paGuide'") && shellSrc.includes("label:'新手小本本'") && shellSrc.includes("id==='paGuide')prGuide()"), '桌面图标+打开分发新手小本本');
ok(loaderSrc.includes("paGuide: [['js/apps/guide.js', 'prGuide'], ['js/vue/pages-vue.js'"), '新手小本本懒加载接线');
ok(!storeSrc2.includes('paGuide') && !enhSrc2.includes('paGuide') && !shellSrc.includes("'paWorldbook','paGuide'"), '新手小本本不在系统保护名单（可删/可锁/可卸载，商店按PAPPS下载回来）');
ok(guideSrc.includes('备注：还有个「帮助」') && guideSrc.includes('设置 → ❓ 帮助与使用说明') && guideSrc.includes('商店') && guideSrc.includes('下载'), '小本本备注完整帮助+可删可下载说明');
ok(_renderZh(helpSrc).includes('桌面有独立 App「新手小本本」') && _renderZh(helpSrc).includes('备注：设置里这个「帮助」是完整版'), '帮助同步小本本桌面位置+备注');
ok(_renderZh(helpSrc).includes("popenApp('paGuide')"), '设置里有新手小本本入口（找不到时也能进）');
ok(shellSrc.includes("PAPPS[j].id==='paGuide'") && shellSrc.includes('ordered.splice(_gi+1,0,PAPPS[j])'), '老用户桌面顺序里小本本插到世界书后（不沉到最后一页末尾）');

// ── 28. v3.7.2 小本本跳转 + 删App统一商店 ──
console.log('[guide-jump-store-delete]');
ok(shellSrc.includes("document.querySelectorAll('.pent-app.show').forEach(function(p){if(p.id!==id)p.classList.remove('show')})"), '跨App跳转先隐藏旧App（小本本底部跳转不再被盖住）');
ok(guideSrc.includes("popenApp?.('paSettings')") && guideSrc.includes("popenApp?.('paCardShop')"), '小本本底部两个跳转入口齐全');
ok(!guideSrc.includes('长按图标删除') && guideSrc.includes('统一去「商店」卸载'), '小本本文案统一商店删、无长按删除说法');
ok(!_renderZh(helpSrc).includes('图标长按可编辑/删除') && _renderZh(helpSrc).includes('删 App 统一去「商店」卸载'), '帮助文案统一商店删、无长按删除说法');
const _fm = shellSrc.slice(shellSrc.indexOf('function pfolderMenu'), shellSrc.indexOf('function pfolderOpen'));
ok(!_fm.includes('premoveConfirm') && !_fm.includes('删除 App'), '长按菜单不加删除App（只文件夹）');
ok(guideSrc.includes('premoveConfirm?.(id, label)'), '应用商店仍是卸载入口');


// ── 29. v3.7.3 解锁空白 + 镜像输入框本地模拟 ──
console.log('[unlock-mirror]');
const _unlockFn = shellSrc.slice(shellSrc.indexOf('function plsUnlock'), shellSrc.indexOf('var _pls=document.createElement'));
ok(_unlockFn.indexOf("popenApp(back)") < _unlockFn.indexOf("_pls.classList.add('pls-hidden')") && _unlockFn.indexOf("_pdt.classList.add('show')") < _unlockFn.indexOf("_pls.classList.add('pls-hidden')"), '解锁先垫桌面/App再硬隐藏锁屏（不露空白不闪回）');
ok(!_unlockFn.includes('setTimeout') && !_unlockFn.includes("classList.add('unlocking')"), '解锁同步完成，不靠动画定时器');
const _cssSrc = fs.readFileSync(path.join(ROOT, 'css/style.css'), 'utf8');
ok(_cssSrc.includes('#pls.pls-hidden{display:none!important'), 'pls-hidden 压过 display:flex!important');
ok(shellSrc.includes("_pls.classList.remove('pls-hidden')"), '重新上锁移除 pls-hidden');
const mirrorSrc = fs.readFileSync(path.join(ROOT, 'js/chat/mirror.js'), 'utf8');
const mirrorSendSrc = fs.readFileSync(path.join(ROOT, 'js/chat/send.js'), 'utf8');
ok(index.includes('id="pmirrorBar"') && index.includes('js/chat/mirror.js'), '镜像草稿条+模块已注册');
ok(mirrorSendSrc.includes('pmirrorStart()') && sendSrc.includes('pmirrorDraft(displayText)') && sendSrc.includes('pmirrorFinish(parts[0])') && sendSrc.includes('pmirrorCancel()'), '发送链路接镜像开始/草稿/发送/取消');
ok(_renderZh(helpSrc).includes('镜像输入框（本地模拟）') && _renderZh(helpSrc).includes('2046945334-oss/mirror-typing') && _renderZh(helpSrc).includes('CC BY-NC 4.0'), '设置开关+帮助署名同步');
ok(!/fetch\s*\(|XMLHttpRequest|WebSocket/.test(mirrorSrc), '镜像模块不联网');
const _mEls = {};
function _mEl(id){ if(!_mEls[id]) _mEls[id]={id,hidden:true,textContent:'',classList:{_s:new Set(),add(c){this._s.add(c)},remove(c){this._s.delete(c)},toggle(c,on){on?this._s.add(c):this._s.delete(c)},contains(c){return this._s.has(c)}},_h:{},addEventListener(ev,fn){this._h[ev]=fn}}; return _mEls[id]; }
const _mStore={};
const sbM={console,setTimeout,clearTimeout,localStorage:{getItem:k=>_mStore[k]??null,setItem:(k,v)=>{_mStore[k]=String(v)},removeItem:k=>{delete _mStore[k]}},document:{readyState:'complete',getElementById:_mEl,addEventListener(){}}};
sbM.window=sbM; vm.createContext(sbM); loadStore(sbM); vm.runInContext(mirrorSrc,sbM);
ok(sbM.pmirrorCfg().on===false && sbM.pmirrorStart()===false && _mEl('pmirrorBar').hidden, '镜像默认关且不启动');
sbM.pmirrorSet(true); ok(sbM.pmirrorStart()===true && !_mEl('pmirrorBar').hidden, '开启后草稿条显示');
sbM.pmirrorDraft('<img src=x onerror=alert(1)> 你好');
ok(_mEl('pmirrorText').textContent.includes('<img') && _mEl('pmirrorStatus').textContent==='打字中', '草稿用 textContent 显示（不执行HTML）');
sbM.pmirrorDraft('改好的你好');
ok(_mEl('pmirrorStatus').textContent==='改稿中', '草稿改写显示改稿中');
_mEl('pmirrorBar')._h.click();
ok(sbM.pmirrorState().expanded && sbM.pmirrorState().viewed, '点按展开并记已查看（仅内存）');
sbM.pmirrorFinish('改好的你好');
ok(_mEl('pmirrorStatus').textContent==='已发送', '完成显示已发送');
sbM.pmirrorCancel();
ok(_mEl('pmirrorBar').hidden && _mEl('pmirrorText').textContent==='' && !JSON.stringify(_mStore).includes('改好的你好'), '取消清草稿且轨迹不持久化');
sbM.pmirrorSet(false); ok(sbM.pmirrorCfg().on===false, '镜像开关可关并落盘配置');

// ── 重构第2步：业务代码不直连 localStorage/indexedDB，统一走 PStore ──
console.log('[step2-store]');
const directLs = jsFiles.filter(f => !f.endsWith(path.join('core', 'store.js')) && !f.endsWith(path.join('i18n','runtime.js')))
  .filter(f => /localStorage\./.test(fs.readFileSync(f, 'utf8')));
ok(directLs.length === 0, '业务代码零直连 localStorage' + (directLs.length ? '，残留：' + directLs.map(f => path.relative(ROOT, f)).join(',') : ''));
const directIdb = jsFiles.filter(f => !f.endsWith(path.join('core', 'store.js')))
  .filter(f => /indexedDB\./.test(fs.readFileSync(f, 'utf8')));
ok(directIdb.length === 0, '业务代码零直连 indexedDB');
ok(refs.filter(x=>!x.startsWith('js/i18n/'))[0] === 'js/core/store.js', 'store.js 首个外链加载（PStore 先于一切业务代码）');
// PStore 假数据往返：键名不变、JSON/原始/列键/删除与旧直连等价
sandbox.PStore.ls.setJSON('pent_step2_probe', { a: 1 });
sandbox.PStore.ls.setRaw('pent_step2_raw', 'shuffle');
ok(store['pent_step2_probe'] === '{"a":1}' && sandbox.PStore.ls.getJSON('pent_step2_probe', null).a === 1, 'PStore JSON 往返键名不变');
ok(sandbox.PStore.ls.getRaw('pent_step2_raw') === 'shuffle' && sandbox.PStore.ls.keys('pent_step2_').length === 2, 'PStore 原始值+列键');
sandbox.PStore.ls.remove('pent_step2_probe'); sandbox.PStore.ls.remove('pent_step2_raw');
ok(!('pent_step2_probe' in store) && sandbox.PStore.ls.getJSON('pent_step2_probe', 'fb') === 'fb', 'PStore 删除+缺失回退');
// 备份密钥检测补漏（源码断言，同既有风格）
const shellBackupSrc = fs.readFileSync(path.join(ROOT, 'js/desktop/shell.js'), 'utf8');
ok(shellBackupSrc.includes('gs.providerConfigs') && shellBackupSrc.includes('pent_memvec_cfg'), '备份密钥检测含 providerConfigs 与向量 Key');


// ── 重构第3+4步：IndexedDB 双写影子 + 核心分批迁移 ──
console.log('[step34-dual]');
function fakeIDB() {
  const data = new Map(); let failPut = false;
  function req(result) { const r = { result }; queueMicrotask(() => r.onsuccess && r.onsuccess({ target: r })); return r; }
  const db = { objectStoreNames: { contains: () => true }, close() {},
    transaction() { const tx = { error: null,
      objectStore() { return {
        get: k => req(data.has(k) ? { key: k, value: data.get(k) } : undefined),
        getAll: () => req([...data.entries()].map(([key, value]) => ({ key, value }))),
        put: en => { if (failPut) { tx.error = new Error('fake idb put fail'); queueMicrotask(() => tx.onabort && tx.onabort()); }
                     else { data.set(en.key, en.value); queueMicrotask(() => tx.oncomplete && tx.oncomplete()); } return {}; },
        delete: k => { data.delete(k); queueMicrotask(() => tx.oncomplete && tx.oncomplete()); return {}; }
      }; } };
      return tx; } };
  return { data, setFailPut: v => { failPut = v; },
    indexedDB: { open() { const r = { result: db }; queueMicrotask(() => r.onsuccess && r.onsuccess({ target: r })); return r; } } };
}
(async () => {
  const fidb = fakeIDB(); const dls = { pent_anniversaries: '[{"id":1}]', 'pent_mem3_a::r': '{"items":[1]}' };
  const sbD = { console, setTimeout, clearTimeout, indexedDB: fidb.indexedDB,
    localStorage: { getItem: k => (k in dls ? dls[k] : null), setItem: (k, v) => { dls[k] = String(v); },
      removeItem: k => delete dls[k], key: i => Object.keys(dls)[i] ?? null,
      get length() { return Object.keys(dls).length; } } };
  sbD.window = sbD; vm.createContext(sbD); loadStore(sbD);
  const D = sbD.PStore.dual;
  ok(D.batchOf('pent_theme') === 'A设置' && D.batchOf('pent_memos') === 'B日常' && D.batchOf('pent_mem3_a::r') === 'C核心' && D.batchOf('pent_tavern_books') === 'C核心', '分批分类 A设置/B日常/C核心');
  ok(D.batchOf('pent_mcp_v1') === null && D.batchOf('pent_memvec_cfg') === null && D.batchOf('pent_wholelock') === null && D.batchOf('pent_wp') === null && D.batchOf('pent_mem3_extract_a') === null, '含Key/锁/壁纸/提炼标记不双写');
  ok(D.enabled() === true, '双写默认开');
  // 回填已有核心数据（第4步迁移：旧数据保留+影子补齐+对账计数）
  let st = await D.reconcile();
  ok(st.counts.reshadowed === 2 && fidb.data.get('dual:pent_anniversaries').raw === dls.pent_anniversaries && fidb.data.has('dual:pent_mem3_a::r') && dls.pent_anniversaries, '已有数据分批回填影子且旧数据保留');
  ok(st.batches['B日常'].reshadowed === 1 && st.batches['C核心'].reshadowed === 1, '对账按批计数');
  st = await D.reconcile();
  ok(st.counts.ok === 2 && st.counts.reshadowed === 0, '二次对账全一致');
  // 写入双写 + 非样本不写
  sbD.PStore.ls.setJSON('pent_memos', [{ t: '买牛奶', d: 1 }]);
  sbD.PStore.ls.setRaw('pent_mcp_v1', '{"key":"x"}');
  await D.flush();
  ok(fidb.data.get('dual:pent_memos').raw === dls.pent_memos && !fidb.data.has('dual:pent_mcp_v1'), '样本写入双写影子、含Key不写');
  // 删除墓碑不复活
  sbD.PStore.ls.setRaw('pent_note', '便签'); await D.flush();
  sbD.PStore.ls.remove('pent_note'); await D.flush();
  ok(fidb.data.get('dual:pent_note').deleted === true, '删除写墓碑');
  st = await D.reconcile();
  ok(!('pent_note' in dls), '墓碑对账不复活已删便签');
  // 模拟强杀/清缓存丢 ls：从影子恢复
  delete dls.pent_memos; delete dls['pent_mem3_a::r'];
  st = await D.reconcile();
  ok(st.counts.restored === 2 && JSON.parse(dls.pent_memos)[0].t === '买牛奶' && dls['pent_mem3_a::r'], 'ls丢失从影子恢复备忘+记忆宫殿');
  // 影子被篡改/过期：ls 赢补影子
  fidb.data.set('dual:pent_memos', { raw: '旧的', hash: 'x', ts: 0 });
  st = await D.reconcile();
  ok(fidb.data.get('dual:pent_memos').raw === dls.pent_memos, '影子过期以ls为准补影子');
  // IDB 写失败：ls 主写不受影响
  fidb.setFailPut(true);
  sbD.PStore.ls.setJSON('pent_alarms', [{ h: 7 }]); await D.flush();
  ok(dls.pent_alarms === '[{"h":7}]', 'IDB失败ls主写照常成功');
  fidb.setFailPut(false);
  st = await D.reconcile();
  ok(fidb.data.get('dual:pent_alarms').raw === dls.pent_alarms, 'IDB恢复后对账自愈补影子');
  // 开关关：停双写+对账跳过；关期间删除，再开不复活
  await D.setEnabled(false);
  sbD.PStore.ls.setRaw('pent_motto', '关着写的'); await D.flush();
  ok(!fidb.data.has('dual:pent_motto'), '关开关停双写');
  st = await D.reconcile();
  ok(st.skipped === true, '关开关对账跳过');
  delete dls.pent_anniversaries;
  await D.setEnabled(true);
  ok(!('pent_anniversaries' in dls) && fidb.data.get('dual:pent_anniversaries').deleted === true, '再开按现状回填、关期间删的不复活');
  ok(fidb.data.get('dual:pent_motto').raw === '关着写的', '再开回填关期间写的数据');
  ok(_renderZh(helpSrc).includes('存储双写（重构第3+4步）') && _renderZh(helpSrc).includes('pdualToggle'), '设置开关+帮助同步双写');

  // ── 重构第5+6步：备份加密 + Key 系统密钥库 ──
  console.log('[step56-keyvault]');
  {
    const kvSrc = fs.readFileSync(path.join(ROOT, 'js/core/keyvault.js'), 'utf8');
    const shellSrc2 = fs.readFileSync(path.join(ROOT, 'js/desktop/shell.js'), 'utf8');
    const javaSrc = fs.readFileSync(path.join(ROOT, 'android-shell/src/com/annluo/pentphone/MainActivity.java'), 'utf8');
    const provSrc = fs.readFileSync(path.join(ROOT, 'js/provider.js'), 'utf8');
    ok(javaSrc.includes('AndroidKeyStore') && javaSrc.includes('keystorePut') && javaSrc.includes('AES/GCM/NoPadding'), '安卓 Keystore AES-GCM 桥');
    ok(index.includes('js/core/keyvault.js') && index.indexOf('keyvault.js') < index.indexOf('js/provider.js'), 'keyvault 在 provider 之前加载');
    ok(shellSrc2.includes('encryptBackup') && shellSrc2.includes('decryptBackup') && shellSrc2.includes('密码忘了'), '导出设密码/导入解密接线');
    ok(provSrc.includes("_vault.set('provider:'") && provSrc.includes('copy.apiKey'), '渠道 Key 进密钥库落盘清空');
    ok(_renderZh(helpSrc).includes('备份加密与 Key 密钥库（重构第5+6步）') && _renderZh(helpSrc).includes('公用电脑'), '帮助同步加密/密钥库/HTML版说明');

    // 假原生桥 + 假 ls（含旧明文 Key）+ Node WebCrypto
    const vaultStore = {};
    const kls = {
      pent_mcp_v1: JSON.stringify({ enabled: true, servers: [{ id: 's1', name: 'x', apiKey: 'mcp-secret-1', headers: 'Authorization: Bearer h1' }] }),
      pent_memvec_cfg: JSON.stringify({ on: true, base: 'https://x', key: 'vec-secret-1', model: 'm' }),
      pent_imgapi_cfg: JSON.stringify({ base: 'https://x', key: 'img-secret-1', model: 'm' }),
      pent_enhance_cfg: JSON.stringify({ ttsKey: 'tts-secret-1', sttKey: 'stt-secret-1' })
    };
    let brokenNotify = '';
    const sbK = { console, setTimeout, clearTimeout, setInterval, clearInterval,
      crypto: require('crypto').webcrypto, TextEncoder, TextDecoder, btoa, atob,
      __pentBridgeToken: 'tok',
      PentNative: {
        keystorePut: (t, n, v) => { if (t !== 'tok') return false; vaultStore[n] = v; return true; },
        keystoreGet: (t, n) => {
          if (t !== 'tok') return 'ERR:bad';
          if (n === 'provider:broken') return 'ERR:InvalidKeyException';
          return (n in vaultStore) ? 'OK:' + vaultStore[n] : 'EMPTY';
        },
        keystoreDelete: (t, n) => { delete vaultStore[n]; return true; }
      },
      pnotify: o => { brokenNotify = (o.title || '') + (o.text || ''); },
      localStorage: { getItem: k => (k in kls ? kls[k] : null), setItem: (k, v) => { kls[k] = String(v); },
        removeItem: k => delete kls[k], key: i => Object.keys(kls)[i] ?? null,
        get length() { return Object.keys(kls).length; } } };
    sbK.window = sbK; vm.createContext(sbK);
    loadStore(sbK);
    vm.runInContext(kvSrc, sbK);
    vm.runInContext(hard, sbK);
    const KV = sbK.PKeyVault;
    ok(KV.available() === true && KV.cryptoAvailable() === true, '密钥库桥+WebCrypto 可用');
    await KV.ready();
    // 旧明文迁移：进密钥库 + ls 清空
    KV.migrateLegacy();
    ok(vaultStore['mcp:s1:apiKey'] === 'mcp-secret-1' && vaultStore['memvec:key'] === 'vec-secret-1' &&
       vaultStore['imgapi:key'] === 'img-secret-1' && vaultStore['voice:ttsKey'] === 'tts-secret-1', '旧明文 Key 迁进密钥库');
    ok(!kls.pent_mcp_v1.includes('mcp-secret-1') && !kls.pent_memvec_cfg.includes('vec-secret-1') &&
       !kls.pent_imgapi_cfg.includes('img-secret-1') && !kls.pent_enhance_cfg.includes('tts-secret-1'), '迁移后 ls 明文清空');
    ok(KV.get('memvec:key') === 'vec-secret-1' && KV.get('不存在') === '', '密钥库读回/不存在为空');
    ok(KV.set('provider:ch1', 'sk-fake-1') && KV.get('provider:ch1') === 'sk-fake-1', '密钥库写读往返');
    KV.remove('provider:ch1');
    ok(KV.get('provider:ch1') === '', '密钥库删除');
    // 失效说人话
    ok(KV.get('provider:broken') === '' && KV.broken() === true && /重新填/.test(brokenNotify) && /聊天和记忆都还在/.test(brokenNotify), '密钥库失效人话提示重新填');
    // 备份剥 Key（全字段）
    const dirty = { v: 3, ls: {
        pent_mcp_v1: JSON.stringify({ servers: [{ id: 's1', apiKey: 'A', headers: 'Authorization: B' }] }),
        pent_memvec_cfg: JSON.stringify({ key: 'C' }), pent_imgapi_cfg: JSON.stringify({ key: 'D' }),
        pent_enhance_cfg: JSON.stringify({ ttsKey: 'E', sttKey: 'F' }), pent_theme: 'matcha' },
      idb: { global_settings: { apiKey: 'G', providerConfigs: [{ id: 'c1', apiKey: 'H' }] } } };
    const stripped = KV.stripBackupSecrets(dirty);
    const strippedJson = JSON.stringify(stripped.data);
    ok(!/"[A-H]"/.test(strippedJson) && stripped.data.ls.pent_theme === 'matcha' && stripped.stripped.length === 5, '备份剥离全部 Key 且保留普通数据');
    ok(dirty.idb.global_settings.apiKey === 'G', '剥离不改原数据（深拷贝）');
    // 旧备份（含 Key+校验和）导入迁移：先验和再剥
    const oldBackup = sbK.phard.stampBackup(JSON.parse(JSON.stringify(dirty)));
    const migOld = sbK.phard.migrateBackup(JSON.parse(JSON.stringify(oldBackup)));
    ok(!JSON.stringify(migOld.data).includes('"H"') && migOld.notes.some(n => /剥离备份里的密钥/.test(n)), '旧备份导入剥 Key 并提示重填');
    // 加密往返 + 错密码 + 篡改
    const plain = { v: 3, ls: { pent_theme: 'matcha' }, idb: { global_settings: { providerConfigs: [{ id: 'c1', apiKey: '' }] } }, t: 1 };
    const env = await KV.encryptBackup(plain, '正确密码-pw');
    ok(KV.isEncryptedBackup(env) && !JSON.stringify(env).includes('matcha'), '加密信封不露明文');
    const back = await KV.decryptBackup(env, '正确密码-pw');
    ok(back.ls.pent_theme === 'matcha', '加密备份解密还原');
    let wrongRejected = false;
    try { await KV.decryptBackup(env, '错密码'); } catch (e) { wrongRejected = /密码不对/.test(e.message); }
    ok(wrongRejected, '错密码拒绝解密（不覆盖）');
    const tamperedEnv = JSON.parse(JSON.stringify(env));
    tamperedEnv.enc.data = (tamperedEnv.enc.data[0] === 'A' ? 'B' : 'A') + tamperedEnv.enc.data.slice(1);
    let tamperRejected2 = false;
    try { await KV.decryptBackup(tamperedEnv, '正确密码-pw'); } catch (e) { tamperRejected2 = /被改过|密码不对/.test(e.message); }
    ok(tamperRejected2, '篡改密文拒绝解密');
    let noPwRejected = false;
    try { await KV.decryptBackup(env, ''); } catch (e) { noPwRejected = /请输入密码/.test(e.message); }
    ok(noPwRejected, '加密备份无密码拒绝');
    // 普通备份兼容：未加密对象不被误判
    ok(KV.isEncryptedBackup(plain) === false, '普通备份不误判加密（兼容旧版）');
    const corruptStrip = KV.stripBackupSecrets({ ls: { pent_mcp_v1: '{坏掉含secret-xyz' }, idb: { room_x: { nested: [{ apiKey: 'deep-secret' }] } } });
    ok(!JSON.stringify(corruptStrip.data).includes('secret-xyz') && !JSON.stringify(corruptStrip.data).includes('deep-secret'), '损坏配置丢弃+深层apiKey兜底剥离');
    ok(KV.tokenReady() === true, 'token 就绪标记');
  }

  // ── 重构第7+8步：记忆优化开关/归档/串话题 + 五锁状态表 ──
  console.log('[step78]');
  ok(sb5.pmemOptCfg().on === true, '记忆优化默认开');
  sb5.pmemAdd('b::r1', { text: '对方住在广州天河区', importance: 8, tier: 'must', category: 'identity' });
  sb5.pmemAdd('b::r1', { text: '对方现在搬到深圳南山区住了', importance: 8, tier: 'must', category: 'identity', corrects: true });
  const _bList = sb5.pmemLoad('b::r1');
  ok(_bList.length === 1 && _bList[0].text.includes('深圳') && _bList[0].revisions.length >= 1, '纠正合并+旧说法留痕');
  ok(sb5.pmemArchiveList('b::r1').some(x => x.text.includes('广州')), '合并前原文归档不删');
  sb5.pmemOptToggle(false);
  ok(sb5.pmemOptCfg().on === false, '记忆优化可关');
  sb5.pmemAdd('b::r1', { text: '对方住在广州天河区附近', importance: 8, tier: 'must', category: 'identity' });
  ok(sb5.pmemLoad('b::r1').length === 2, '关优化后近重复独立保留不自动合并');
  ok(sb5.pmemConsolidate('b::r1').off === true && sb5.pmemLoad('b::r1').length === 2, '关优化后整理巩固拒绝且原始不删');
  sb5.pmemOptToggle(true);
  ok(sb5.pmemRecall('没有分隔符', '广州', 6).length === 0, '串话题防护：非法conv不召回');
  ok(sb5.pmemRecall('b::r2', '深圳', 6).length === 0, '串话题防护：别的话题记忆不串');
  const _lockState = sandbox.pentLockState ? sandbox.pentLockState() : null;
  ok(_lockState && 'whole' in _lockState && 'desktop' in _lockState && 'chat' in _lockState && 'reverse' in _lockState && 'app' in _lockState && 'guard' in _lockState, '五锁状态统一查询含AI锁应用');
  const _mirSrc = fs.readFileSync(path.join(ROOT, 'js/chat/mirror.js'), 'utf8');
  ok(!/fetch\(|XMLHttpRequest/.test(_mirSrc), '镜像仍本地模拟不联网不抢跑自主版');

  // ── 重构第10.1-10.4步：Vue3+TS试点（契约/脚手架/适配/备忘录试点页）──
  console.log('[step10]');
  const _vueBundle = path.join(ROOT, 'js/vue/pages-vue.js');
  ok(fs.existsSync(_vueBundle) && fs.statSync(_vueBundle).size <= 180 * 1024, 'Vue bundle存在且≤180KB预算');
  const _loaderSrc = fs.readFileSync(path.join(ROOT, 'js/core/loader.js'), 'utf8');
  ok(_renderZh(_loaderSrc).includes("paMemo: [['js/apps/memo.js', 'prMemo'], ['js/vue/pages-vue.js', 'PVueMemoMount']]"), '备忘录懒加载Vue bundle（首屏不解析）');
  ok(!index.includes('pages-vue.js'), 'index首屏不引Vue bundle');
  const _memoSrc = fs.readFileSync(path.join(ROOT, 'js/apps/memo.js'), 'utf8');
  ok(!_memoSrc.includes('Legacy') && _memoSrc.includes("pentVueMount('memo')"), '备忘旧页已删只挂Vue');
  const _adapterSrc = fs.readFileSync(path.join(ROOT, 'vue-pilot/src/adapter.ts'), 'utf8');
  ok(!/localStorage\.|indexedDB\./.test(_adapterSrc) && _adapterSrc.includes('PStore'), '适配层只走PStore不直连存储');
  ok(fs.existsSync(path.join(ROOT, 'docs/vue-migration-contracts.md')) && fs.existsSync(path.join(ROOT, 'vue-pilot/src/contracts.ts')), '10.1契约文档+类型');
  const _setSrc10 = fs.readFileSync(path.join(ROOT, 'js/apps/settings.js'), 'utf8');
  ok(!_setSrc10.includes('pvuePilotToggle') && !_setSrc10.includes('pvuePageToggle') && _setSrc10.includes('安全模式'), '设置无旧开关+安全模式帮助');
  // 开关/分发逻辑（假数据）
  const _sb10 = { console, localStorage: (() => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, key: i => Object.keys(m)[i] ?? null, get length() { return Object.keys(m).length; } }; })() };
  _sb10.window = _sb10; _sb10.document = { addEventListener() {}, readyState: 'complete', getElementById: () => null, head: { appendChild() {} }, createElement: () => ({}) };
  vm.createContext(_sb10); loadStore(_sb10);
  vm.runInContext(_loaderSrc, _sb10);
  ok(typeof _sb10.pvuePilotCfg === 'undefined' && typeof _sb10.pvuePilotSet === 'undefined', '旧开关接口已删');
  let _vueHit = 0, _rescueHit = 0;
  _sb10.pentOpenRescue = () => { _rescueHit++; };
  _sb10.pnotify = () => {};
  vm.runInContext(_memoSrc, _sb10);
  _sb10.PVuePages = { mount() { _vueHit++; return true; } };
  _sb10.prMemo();
  ok(_vueHit === 1, '备忘强制挂Vue新版');
  _sb10.PVuePages = { mount() { return false; } };
  _sb10.prMemo();
  ok(_rescueHit === 1, 'Vue挂载失败进救急不回旧页');

  // ── 角色搜索修复 + 第10.5/10.6步 ──
  console.log('[search+step106]');
  {
    const shellSrc3 = fs.readFileSync(path.join(ROOT, 'js/desktop/shell.js'), 'utf8');
    ok(shellSrc3.includes('_psearchAgents') && shellSrc3.includes("getJSON('pent_agents_list'"), '桌面搜索合并持久化角色列表');
    ok(shellSrc3.includes('agentResults.concat(appResults)'), '联系人优先不被App挤掉');
    const compSrc = fs.readFileSync(path.join(ROOT, 'vue-pilot/src/components.ts'), 'utf8');
    ok(['PButton','PCard','PListItem','PEmpty','PSectionTitle','PInput'].every(n => compSrc.includes('export const ' + n)), '10.5 Vue组件库齐全');
    ok(_renderZh(_loaderSrc).includes("paCalc: [['js/apps/calc.js', 'prCalc'], ['js/vue/pages-vue.js'") &&
       _renderZh(_loaderSrc).includes("paDialer: [['js/apps/dialer.js', 'prDialer'], ['js/vue/pages-vue.js'") &&
       _renderZh(_loaderSrc).includes("paGuide: [['js/apps/guide.js', 'prGuide'], ['js/vue/pages-vue.js'"), '10.6三页懒加载Vue bundle');
    for (const file of ['js/apps/calc.js','js/apps/dialer.js','js/apps/guide.js']) {
      const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
      ok(!src.includes('Legacy') && src.includes('pentVueMount'), file + ' 旧页已删只挂Vue');
    }
    // 搜索实测：内存只有AI助手，持久化有新增配角 -> 必须搜到
    const sbS = { console, PAPPS: [{ id: 'phone', label: '聊天', icon: '💬' }],
      agents: [{ id: 'bres', name: 'AI助手', avatar: '🤖' }],
      psmsEsc: t => String(t), pavatarHTML: () => '🤖',
      localStorage: (() => { const m = { pent_agents_list: JSON.stringify([
        { id: 'bres', name: 'AI助手', avatar: '🤖' },
        { id: 'agent_x1', name: '小配角 Lily', avatar: '🌸' }]) };
        return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); },
          removeItem: k => { delete m[k]; }, key: i => Object.keys(m)[i] ?? null,
          get length() { return Object.keys(m).length; } }; })() };
    const resEl = { innerHTML: '', style: {} };
    sbS.window = sbS;
    sbS.document = { addEventListener() {}, readyState: 'complete',
      getElementById: id => (id === 'pdtsearchres' ? resEl : null),
      head: { appendChild() {} }, createElement: () => ({}) };
    vm.createContext(sbS); loadStore(sbS);
    // 只抽 psearch 相关函数段执行（shell 全文件依赖桌面 DOM）
    const seg = shellSrc3.slice(shellSrc3.indexOf('function _psearchAgents'), shellSrc3.indexOf('function psearchGo'));
    vm.runInContext(seg, sbS);
    sbS.psearch('小配角');
    ok(resEl.innerHTML.includes('小配角 Lily · 聊天'), '新增配角可搜索（内存缺失靠持久化补齐）');
    sbS.psearch('lily');
    ok(resEl.innerHTML.includes('小配角'), '英文名大小写不敏感搜索');
    sbS.psearch('AI助手');
    ok(resEl.innerHTML.includes('AI助手 · 聊天'), 'AI助手仍可搜索');
    sbS.psearch('不存在的人');
    ok(resEl.innerHTML.includes('无结果'), '无匹配显示无结果');
  }
    // v3.7.14 闪色块+10.6第二批+10.7
    const _css=fs.readFileSync(path.join(ROOT,'css/style.css'),'utf8');
    ok(_css.includes('.pent-app.show,#app.pent-show{animation:none}'),'App进场无淡入闪色块');
    ok(_renderZh(_loaderSrc).includes("paWeather: [['js/apps/weather.js', 'prWeather'], ['js/vue/pages-vue.js'")&&_renderZh(_loaderSrc).includes("paMaps: [['js/apps/maps.js', 'prMaps'], ['js/vue/pages-vue.js'"),'天气地图懒加载Vue');
    for(const f of ['js/apps/weather.js','js/apps/maps.js']){const s=fs.readFileSync(path.join(ROOT,f),'utf8');ok(!s.includes('Legacy')&&s.includes('pentVueMount'),f+'旧页已删只挂Vue');}
    const _hard=fs.readFileSync(path.join(ROOT,'js/core/hardening.js'),'utf8');
    ok(_hard.includes('reverse:')&&_hard.includes('prevIsLocked'),'10.7五锁状态含AI小手机锁');
    const _rev=fs.readFileSync(path.join(ROOT,'js/apps/reverse.js'),'utf8');
    ok(_rev.includes('window.prevIsLocked'),'AI小手机锁状态可查');
    const _prov=fs.readFileSync(path.join(ROOT,'js/provider.js'),'utf8');
    ok(_prov.includes('timeoutMs')&&_prov.includes('TimeoutError'),'10.7 API超时对齐');

    // v3.7.15 10.6第三批+锁屏恢复+救急页+10.8准备
    ok(_renderZh(_loaderSrc).includes("paClock: [['js/apps/clock.js', 'prClock'], ['js/vue/pages-vue.js'")&&_renderZh(_loaderSrc).includes("paCalendar: [['js/apps/calendar.js', 'prCal'], ['js/vue/pages-vue.js'"),'时钟日历懒加载Vue');
    for(const f of ['js/apps/clock.js','js/apps/calendar.js']){const s2=fs.readFileSync(path.join(ROOT,f),'utf8');ok(!s2.includes('Legacy')&&s2.includes('pentVueMount'),f+'旧页已删只挂Vue');}
    const _vueSrc=['MemoApp.ts','PagesApp.ts','components.ts'].map(f=>fs.readFileSync(path.join(ROOT,'vue-pilot/src',f),'utf8')).join('');
    ok(!_vueSrc.includes('legacyBackButton')&&!_vueSrc.includes('切回旧版'),'Vue页面底部返回旧版入口下架');
    const _setSrc=fs.readFileSync(path.join(ROOT,'js/apps/settings.js'),'utf8');
    ok(!_renderZh(_setSrc).includes('开关双向切')&&_renderZh(_setSrc).includes('pentOpenRescue()')&&_renderZh(_setSrc).includes('安全模式'),'设置无旧开关+救急安全模式');
    const _shellSrc=fs.readFileSync(path.join(ROOT,'js/desktop/shell.js'),'utf8');
    ok(_shellSrc.includes('_pBeforeLockPage')&&_shellSrc.includes('_pcapturePhonePage')&&_shellSrc.includes('_pRestorePhonePage'),'桌面锁捕获并恢复聊天子页');
    ok(_shellSrc.includes("pentOpenRescue()"),'桌面锁屏救急入口');
    const _lockSrc=fs.readFileSync(path.join(ROOT,'js/desktop/lock.js'),'utf8');
    ok(_lockSrc.includes('_pRestorePhonePage')&&_lockSrc.includes("switchPage(_page)"),'聊天锁解锁恢复原页面不跳聊天');
    const _idxSrc=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
    ok(_idxSrc.includes('__pentBooted')&&_idxSrc.includes('pentOpenRescue')&&_idxSrc.includes('#rescue'),'独立救急看门狗+聊天锁屏入口+#rescue独立入口');
    ok(fs.existsSync(path.join(ROOT,'docs/vue-regression-10.8.md')),'10.8回归准备文档');
    // 救急页独立运行:假DOM/localStorage,导出剥Key+切旧版
    {
      const rescue=fs.readFileSync(path.join(ROOT,'assets/rescue.html'),'utf8');
      ok(!/<script src=|<link /.test(rescue),'救急页零外部依赖独立');
      const script=[...rescue.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
      const els={}; const mk=()=>({textContent:'',style:{},disabled:false,onclick:null});
      const store={pent_memos:'[{"t":"hi"}]',pent_memvec_cfg:JSON.stringify({key:'SECRET_VEC'}),pent_provider_cfg:JSON.stringify({apiKey:'SECRET_API'}),pent_aiphone_lock_x:'pin123'};
      let saved=null;
      const sbR={console,setTimeout,clearTimeout,Promise,Date,JSON,Math,Object,Array,String,Number,RegExp,Blob:undefined,URL:{},
        navigator:{userAgent:'test'},location:{},
        document:{getElementById:id=>els[id]||(els[id]=mk()),createElement:()=>mk(),body:{appendChild(){}}},
        localStorage:{get length(){return Object.keys(store).length},key:i=>Object.keys(store)[i]??null,getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>{delete store[k]}}};
      sbR.window=sbR; sbR.PentNative={saveTextFile:(t,name,mime,txt)=>{saved={name,txt};return true}};
      vm.createContext(sbR); vm.runInContext(script,sbR);
      els.pentRescueBtnExport.onclick.call(els.pentRescueBtnExport);
      await new Promise(r=>setTimeout(r,50));
      ok(saved&&!saved.txt.includes('SECRET_VEC')&&!saved.txt.includes('SECRET_API')&&!saved.txt.includes('pin123'),'救急导出不带Key/密码');
      ok(saved&&JSON.parse(saved.txt).checksum&&JSON.parse(saved.txt).v===3,'救急备份v3+校验和兼容导入');
      store.pent_vue_pilot_cfg=JSON.stringify({memo:false});
      els.pentRescueBtnSafe.onclick.call(els.pentRescueBtnSafe);
      ok(store.pent_safe_mode==='1'&&!('pent_vue_pilot_cfg' in store),'救急安全模式开启且旧配置清除');
    }
    // v3.7.16 10.6第四+五批 设置/商店/记忆/世界书
    ok(_renderZh(_loaderSrc).includes("paStore: [['js/apps/store.js', 'prStore'], ['js/vue/pages-vue.js'")&&_renderZh(_loaderSrc).includes("paSettings: [['js/apps/settings.js', 'prSettings']"),'设置商店懒加载Vue');
    ok(_renderZh(_loaderSrc).includes("paMemory: [['js/vue/pages-vue.js'")&&_renderZh(_loaderSrc).includes("paWorldbook: [['js/vue/pages-vue.js'"),'记忆世界书懒加载Vue');
    for(const [f,l] of [['js/apps/settings.js','prSettingsContent'],['js/apps/store.js','pentVueMount'],['js/memory.js','prMemoryContent'],['js/core/tavern.js','prWorldbookContent']]){const s3=fs.readFileSync(path.join(ROOT,f),'utf8');ok(s3.includes(l)&&!s3.includes('Legacy'),f+'宿主内容+无旧页');}
    ok(!_renderZh(_setSrc).includes('记忆宫殿 Vue 页'),'设置无逐页开关');
    // v3.7.17 10.6第六批 桌面/锁屏/相册/文件/音乐/通知/小游戏
    ok(_renderZh(_loaderSrc).includes("paPhotos: [['js/apps/media.js', 'prPhotos'], ['js/vue/pages-vue.js'")&&_renderZh(_loaderSrc).includes("paFiles: [['js/apps/media.js', 'prFiles'], ['js/vue/pages-vue.js'")&&_renderZh(_loaderSrc).includes("paMusic: [['js/apps/music.js', 'prMusic'], ['js/vue/pages-vue.js'"),'相册文件音乐懒加载Vue');
    ok(_renderZh(_loaderSrc).includes("paNotify: [['js/vue/pages-vue.js'")&&_renderZh(_loaderSrc).includes("paGames: [['js/vue/pages-vue.js'"),'通知小游戏懒加载Vue');
    for(const [f,l] of [['js/apps/media.js','prPhotosContent'],['js/apps/media.js','prFilesContent'],['js/apps/music.js','prMusicContent'],['js/notifications.js','prNotifyContent'],['js/desktop/shell.js','prGamesContent']]){const s4=fs.readFileSync(path.join(ROOT,f),'utf8');ok(s4.includes(l)&&!s4.includes('Legacy'),f+' '+l+'宿主内容');}
    ok(typeof _sb10.pvuePilotCfg==='undefined','二十九开关已删');
    ok(!_renderZh(_setSrc).includes('pvueShellToggle'),'设置无桌面锁屏旧开关');
    ok(_shellSrc.includes('pvueShellApply')&&!_shellSrc.includes('LegacyRestore')&&_shellSrc.includes('pdtBindPageDots'),'桌面锁屏强制Vue+分页点重绑');
    ok(_shellSrc.includes('_pBeforeLockPage')&&_shellSrc.includes('pentOpenRescue()'),'锁屏恢复原页面+救急入口保留');
    // v3.7.18 10.6第七批 剩余非聊天页（聊天最后）
    for(const app of ['paMessages','paForum','paCheck','paReverse','paCottage','paPet','paSurprise','paGroup','paCardShop']) ok(_renderZh(_loaderSrc).includes(app+': [')&&_renderZh(_loaderSrc).includes('js/vue/pages-vue.js'),app+'懒加载Vue');
    for(const [f,l,host] of [['js/desktop/shell.js','prMessagesContent','pvueMessagesHost'],['js/apps/forum.js','prForumContent','pvueForumHost'],['js/apps/check.js','prCheckContent','pvueCheckHost'],['js/apps/reverse.js','prReverseContent','pvueReverseHost'],['js/apps/cottage.js','prCottageContent','pvueCottageHost'],['js/core/play-batch1.js','prPetContent','pvuePetHost'],['js/core/play-batch2.js','prSurpriseContent','pvueSurpriseHost'],['js/core/groupchat.js','prGroupContent','pvueGroupHost'],['js/core/tavern.js','prCardShopContent','pvueCardShopHost']]){const s5=fs.readFileSync(path.join(ROOT,f),'utf8');ok(s5.includes(l)&&s5.includes(host)&&!s5.includes('Legacy'),f+' '+l+'宿主内容');}
    ok(!_renderZh(_setSrc).includes('短信 Vue 页'),'设置无二十九开关');
    ok(_renderZh(_shellSrc).includes('onclick="prMessagesContent()"'),'短信内部返回走宿主内容不卸载Vue');
    const _forumSrc=fs.readFileSync(path.join(ROOT,'js/apps/forum.js'),'utf8');
    ok(_forumSrc.includes('onclick = prForumContent'),'论坛内部返回走宿主内容');
    const _checkSrc=fs.readFileSync(path.join(ROOT,'js/apps/check.js'),'utf8');
    ok((_checkSrc.match(/async function prCheckContent/g)||[]).length===2&&_checkSrc.includes('onclick=prCheckContent()'),'查手机双定义覆盖保留+统计返回宿主');
    const _surpriseSrc=fs.readFileSync(path.join(ROOT,'js/core/play-batch2.js'),'utf8');
    ok(!_surpriseSrc.includes('window.prSurprise();'),'惊喜后台刷新走宿主不误挂载隐藏页');
    ok(!_renderZh(_setSrc).includes('聊天 Vue 页')&&!_renderZh(_loaderSrc).includes('pvuePilotCfg'),'聊天已迁且无旧开关');
    ok(_renderZh(_loaderSrc).includes('pentVueMount')&&_renderZh(_loaderSrc).includes('旧版已下线'),'bundle故障进救急不回旧页');
    // v3.7.19 救急模式同步单HTML版
    ok(_renderZh(_loaderSrc).includes('__pentInlineModules'),'单HTML懒加载内嵌注册表');
    ok(fs.existsSync(path.join(ROOT,'tools/build-single-html.mjs'))&&fs.existsSync(path.join(ROOT,'tests/single-html.mjs')),'单HTML构建+故障模拟测试齐全');
    const _buildSrc=fs.readFileSync(path.join(ROOT,'tools/build-single-html.mjs'),'utf8');
    ok(_buildSrc.includes('pentRescueOverlay')&&_buildSrc.includes('assets/rescue.html'),'单HTML构建内嵌同一份救急页');
    ok(_renderZh(_setSrc).includes('#rescue'),'设置/帮助写明单文件#rescue入口');
    ok(fs.existsSync(path.join(ROOT,'tools/check-rescue.mjs'))&&_buildSrc.includes('check-rescue.mjs'),'救援防丢检查接入单HTML构建');
    ok(_idxSrc.includes("location.href='assets/rescue.html'"),'APK/多文件版独立救急页回退保留');
    // v3.7.21 10.6第八批 聊天页迁Vue（二十九页全迁）
    const _renderSrc=fs.readFileSync(path.join(ROOT,'js/chat/render.js'),'utf8');
    ok(_renderSrc.includes('function prChatVueEnsure()')&&_renderSrc.includes("pentVueMount('chat')"),'聊天分发器挂Vue宿主失败进救急');
    ok(_shellSrc.includes("pentVueMount('chat')"),'启动预载挂聊天宿主不闪现');
    const _rescueSrc2=fs.readFileSync(path.join(ROOT,'assets/rescue.html'),'utf8');
    ok(_rescueSrc2.includes('pentRescueBtnSafe')&&!_rescueSrc2.includes('pentRescueBtnLegacy'),'救急安全模式无旧版按钮');
    ok(_idxSrc.includes('id="pageChat"')&&_idxSrc.includes('id="messages"')&&_idxSrc.includes('id="msgInput"'),'聊天骨架保留宿主收养不重建');
    // v3.7.20 帮助页返回/锁屏恢复原位置 + 备份救急显眼入口
    ok(_renderZh(_setSrc).includes('id="pRescueBanner"')&&_renderZh(_setSrc).indexOf('pRescueBanner')<_renderZh(_setSrc).indexOf('帮助与使用说明'),'设置最上方备份救急大横幅');
    ok(_renderZh(_setSrc).includes('id="pHelpRescueBanner"')&&_renderZh(_setSrc).indexOf('pHelpRescueBanner')<_renderZh(_setSrc).indexOf('第一次用，照着做'),'帮助开头备份救急醒目入口');
    ok(_shellSrc.includes("function pcloseApp(){if(_pcurApp==='paSettings'&&typeof pSettingsBackFromHelp==='function'&&pSettingsBackFromHelp())return;"),'帮助页顶栏/底栏退出先回设置不回桌面');
    ok(_shellSrc.includes("if(_pcurApp==='paSettings'&&typeof pSettingsBackFromHelp==='function'&&pSettingsBackFromHelp())return true;"),'安卓返回帮助页先回设置');
    ok(_shellSrc.includes("if(_pcurApp==='paSettings'&&typeof pSettingsCaptureView==='function')pSettingsCaptureView()"),'锁屏前捕获帮助滚动位置');
    ok(_renderZh(_setSrc).includes('function pSettingsRestoreView()')&&_renderZh(_setSrc).includes('if(pSettingsRestoreView())return;'),'解锁重开设置恢复帮助不跳设置首页');
    {
      const details=[{open:false,addEventListener(){}},{open:false,addEventListener(){}}];
      const body={innerHTML:'',scrollTop:321,onscroll:null,querySelectorAll(sel){return sel==='details'?details:[]}};
      const title={textContent:'设置'};
      const sbH={console,setTimeout,clearTimeout,requestAnimationFrame:fn=>fn(),
        document:{getElementById:id=>id==='paSettingsB'?body:null,querySelector:sel=>sel==='#paSettings .pa-title'?title:null,querySelectorAll:()=>[]},
        PUI:{sectionTitle:t=>'<h2>'+t+'</h2>',setHTML:(el,html)=>{el.innerHTML=html;return el},button:(t)=>'<button>'+t+'</button>'},
        PVuePages:{mount(page){if(page!=='settings')return false;body.innerHTML='<button id="pRescueBanner">备份救急</button>设置首页';return true}},
        pentVueMount(page){if(page!=='settings')return false;body.innerHTML='<button id="pRescueBanner">备份救急</button>设置首页';return true}};
      sbH.window=sbH; vm.createContext(sbH);
      vm.runInContext(_setSrc,sbH);
      sbH.prHelp();
      ok(sbH.pSettingsHelpActive()&&body.innerHTML.includes('pHelpRescueBanner')&&body.scrollTop===0&&title.textContent==='帮助与使用说明','假DOM打开帮助在顶部且救急入口醒目');
      body.scrollTop=1234; details[1].open=true; sbH.pSettingsCaptureView();
      body.innerHTML='锁屏后待恢复'; body.scrollTop=0; details[1].open=false;
      sbH.prSettings(); // 模拟桌面锁解锁 popenApp('paSettings') -> prSettings()
      ok(sbH.pSettingsHelpActive()&&body.innerHTML.includes('帮助与使用说明')&&body.scrollTop===1234&&details[1].open===true,'假DOM锁屏解锁停留在帮助原位置');
      ok(sbH.pSettingsBackFromHelp()===true&&!sbH.pSettingsHelpActive()&&body.innerHTML.includes('设置首页')&&body.scrollTop===321&&title.textContent==='设置','假DOM帮助退出回设置并恢复设置滚动');
    }
    // v3.7.24 UI 布局重置第一批（桌面+聊天精修，全页骨架）
    const _cssSrc=fs.readFileSync(path.join(ROOT,'css/style.css'),'utf8');
    const _uiCss=_cssSrc.slice(_cssSrc.indexOf('v3.7.24 UI 布局重置'));
    ok(_uiCss.length>20000&&_uiCss.includes('.page::before')&&_uiCss.includes('.pent-app::before'),'UI全页骨架装饰层齐全');
    for(const t of ['moonlight','matcha','pixel','mist','cherry']) ok(_uiCss.includes('data-ptheme="'+t+'"'),'UI五主题装饰 '+t);
    ok(_uiCss.includes('#pdtwtime')&&_uiCss.includes('.pdock')&&_uiCss.includes('.papp-img'),'UI桌面大时钟/Dock/图标重排');
    ok(_uiCss.includes('.chat-header')&&_uiCss.includes('.msg-row .bubble')&&_uiCss.includes('.chat-input-area')&&_uiCss.includes('.tab-bar'),'UI聊天顶栏/气泡/输入/底栏重排');
    ok(_uiCss.includes('pointer-events:none'),'UI装饰层不挡点击');
    ok(!/\.room-btn[^}]*display:none/.test(_uiCss)&&!/\.search-btn[^}]*display:none/.test(_uiCss),'UI窄屏不隐藏房间/搜索入口');
    ok(_uiCss.includes('prefers-reduced-motion')&&_uiCss.includes('html.pent-safe-mode'),'UI减少动态/安全模式降级');
    ok(_renderZh(_setSrc).includes('v4.7.5'),'UI帮助与设置版本同步');
    ok(_cssSrc.includes('v4.3.2 五主题文字对比度适配')&&_cssSrc.includes('--ink-soft:#47657f')&&_cssSrc.includes('.pn-text,.pn-time{color:var(--ink-soft)!important}'),'五主题对比度适配层');
    const _mapSrc=fs.readFileSync(path.join(ROOT,'js/apps/maps.js'),'utf8');
    const _manSrc=fs.readFileSync(path.join(ROOT,'android-shell/AndroidManifest.xml'),'utf8');
    const _mainSrc=fs.readFileSync(path.join(ROOT,'android-shell/src/com/annluo/pentphone/MainActivity.java'),'utf8');
    const _idxCspSrc=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
    ok(_mapSrc.includes('https://www.openstreetmap.org/export/embed.html')&&_mapSrc.includes('https://nominatim.openstreetmap.org/search'),'地图图源OSM embed iframe+Nominatim搜索全HTTPS');
    ok(_manSrc.includes('android.permission.INTERNET'),'地图网络权限INTERNET保留');
    ok(_mainSrc.includes('setJavaScriptEnabled(true)')&&_mainSrc.includes('MIXED_CONTENT_COMPATIBILITY_MODE'),'WebView JS开+混合内容兼容(地图iframe可加载)');
    ok(!/http-equiv=["']Content-Security-Policy/i.test(_idxCspSrc),'无CSP meta拦截地图iframe/fetch');
    ok(_cssSrc.includes('v4.3.1 App顶栏紧凑修复')&&_cssSrc.includes('.pent-app .pa-head>.ptheme-art{position:absolute'),'App顶栏插画绝对定位不撑高');
    ok(_cssSrc.includes('v4.1 四页桌面')&&_idxSrc.includes('js/core/theme-art.js'),'四页桌面与主题美术层');
    ok(_cssSrc.includes('v4.0.1 共享歌单顶栏图标对齐')&&_idxSrc.includes('playlist-title-icon'),'共享歌单顶栏图标居中对齐');
    ok(fs.readFileSync(path.join(ROOT,'js/desktop/cherry.js'),'utf8').includes('pent_cherry_memory_image')&&_renderZh(_setSrc).includes('恢复当前主题默认插画'),'桌面记忆图片相册选择与恢复默认');
    ok(Object.keys(SPLIT_MANIFEST).length===8&&Object.values(SPLIT_MANIFEST).every(m=>m.parts.every(part=>fs.existsSync(path.join(ROOT,part)))),'v4.5.0大文件拆分清单8组模块齐全');
    ok(_cssSrc.includes('v4.0.2 全局视觉精修')&&_idxSrc.includes('js/core/icon-polish.js'),'全局精修与功能图标统一');
    ok(_cssSrc.includes('v4.3.0 一屏适配')&&_cssSrc.includes('grid-template-rows:minmax(0,180fr)'),'桌面一屏弹性网格今日条不被挡');
    for(const t of ['moonlight','matcha','pixel','mist']) ok(fs.existsSync(path.join(ROOT,'assets/'+t+'-art.webp'))&&_cssSrc.includes(t+'-art.webp'),'原创插画素材 '+t);
    ok(_cssSrc.includes('v4.0.0 樱桃汽水')&&_idxSrc.includes('js/desktop/cherry.js'),'樱桃概念图桌面聊天重做');
    // v3.7.25 方案C第0批设计系统地基
    const _dsCss=_cssSrc.slice(_cssSrc.indexOf('v3.7.25 方案C'));
    ok(_dsCss.length>4000&&_dsCss.includes('--ds-font-display')&&_dsCss.includes('--ds-motion'),'设计系统字体/动效令牌');
    for(const t of ['moonlight','matcha','pixel','mist','cherry']) ok(_dsCss.includes('data-ptheme="'+t+'"'),'设计系统五主题语言 '+t);
    ok(_dsCss.includes('.pds-block--xl')&&_dsCss.includes('.pds-icon')&&_dsCss.includes('.pds-chip')&&_dsCss.includes('.pds-field')&&_dsCss.includes('.pds-menu-item')&&_dsCss.includes('.pds-empty')&&_dsCss.includes('.pds-skeleton'),'设计系统积木/图标/组件规范齐全');
    ok(_dsCss.includes('prefers-reduced-motion')&&_dsCss.includes('pent-safe-mode'),'设计系统动效降级');
    const _compSrc=fs.readFileSync(path.join(ROOT,'js/core/components.js'),'utf8');
    ok(_compSrc.includes('function icon(')&&_compSrc.includes('function block(')&&_compSrc.includes('function chip(')&&_compSrc.includes('function field(')&&_compSrc.includes('function menuItem(')&&_compSrc.includes('function skeleton('),'PUI设计系统组件齐全');
    const _vueComp=fs.readFileSync(path.join(ROOT,'vue-pilot/src/components.ts'),'utf8');
    ok(_vueComp.includes('PBlock')&&_vueComp.includes('PChip')&&_vueComp.includes('PField')&&_vueComp.includes('PSkeleton'),'Vue设计系统组件齐全');
    ok(fs.existsSync(path.join(ROOT,'docs/design-system-c.md')),'设计系统文档存在');
    // v3.7.26/27 方案C第1+2批 积木桌面锁屏+聊天重设计
    const _blocksSrc=fs.readFileSync(path.join(ROOT,'js/desktop/blocks.js'),'utf8');
    ok(_blocksSrc.includes('pent_block_layout')&&_blocksSrc.includes('pblockResize')&&_blocksSrc.includes('pblockToggle')&&_blocksSrc.includes('pblockTray')&&_blocksSrc.includes('pointerdown'),'积木拖动增删调尺寸持久化');
    ok(_idxSrc.includes('js/desktop/blocks.js')&&_shellSrc.includes("pblockWrap('clock'")&&_shellSrc.includes("pblockWrap('today'")&&_shellSrc.includes('pblockApply()'),'桌面积木接入渲染');
    ok(_shellSrc.includes('pls-card')&&_shellSrc.includes('pls-orbit'),'锁屏场景卡重设计');
    ok(_idxSrc.includes('chat-stage-strip')&&_cssSrc.includes('v3.7.27 方案C第2批'),'聊天上下文积木条+内部重设计');
    {
      const store={};const sbB={console,PStore:{ls:{getRaw:k=>store[k]||null,setRaw:(k,v)=>{store[k]=v},remove:k=>{delete store[k]}}},document:{querySelectorAll:()=>[]},window:{}};
      sbB.window=sbB;vm.createContext(sbB);vm.runInContext(_blocksSrc,sbB);
      sbB.pblockResize('weather',1);sbB.pblockToggle('note');
      const cfg=JSON.parse(store.pent_block_layout);
      ok(cfg.weather.size==='l'&&cfg.note.hidden===true,'假数据积木调尺寸/隐藏落盘');
      sbB.pblockMove('today',-1);const cfg2=JSON.parse(store.pent_block_layout);
      ok(cfg2.today.order<cfg2.note.order,'假数据积木换位落盘');
    }

    // v4.0.0 樱桃桌面+聊天彻底重构：真功能 + 全适配槽位
    {
      const _cherrySrc=fs.readFileSync(path.join(ROOT,'js/desktop/cherry.js'),'utf8');
      const _musicSrc=fs.readFileSync(path.join(ROOT,'js/apps/music.js'),'utf8');
      const _widgetsSrc=fs.readFileSync(path.join(ROOT,'js/core/widgets.js'),'utf8');
      const _dockSrc=fs.readFileSync(path.join(ROOT,'js/dock.js'),'utf8');
      ok(_cherrySrc.includes('pent_cherry_home_slots')&&_cherrySrc.includes('pcherryHandleDrop')&&_cherrySrc.includes('pcherryOpenSlotPicker'),'樱桃槽位模型/拖拽/选择器');
      ok(_cherrySrc.includes('data-cherry-music-seek')&&_musicSrc.includes('function pmusicState')&&_musicSrc.includes('function pseek'),'音乐桌面真播放进度接口');
      ok(_widgetsSrc.includes('function pwxRealEnabled')&&_widgetsSrc.includes('pent_wx_real_enabled')&&_renderZh(_setSrc).includes('pwxSettingToggle')&&_renderZh(_setSrc).includes('真实天气开关'),'天气真实/虚拟开关设置同步');
      ok(_cherrySrc.includes('data-cherry-note')&&_cherrySrc.includes("PStore.ls.setRaw('pent_note'"),'便签模块真编辑保存');
      ok(_cherrySrc.includes('pmemLoad')&&_cherrySrc.includes('pmemNote')&&_cherrySrc.includes('pcherryOpenMemoryPanel'),'记忆真条目与聊天记忆面板');
      ok(_cherrySrc.includes('data-cherry-alarm-form')&&_cherrySrc.includes('_palArm')&&_cherrySrc.includes('pent_cn')&&_cherrySrc.includes('addTodo'),'闹钟/日历备注/待办真功能');
      ok(_dockSrc.includes('已卸载 · 选它先装回')&&_dockSrc.includes('pent_folders'),'Dock含已卸载与文件夹全适配');
      ok(fs.existsSync(path.join(ROOT,'assets/cherry-soda-art.svg'))&&fs.existsSync(path.join(ROOT,'assets/cherry-memory-art.svg')),'樱桃原创美术资源存在');
      ok(!/data-ptheme="cherry"[^\n]*\b(?:[2-9]|[1-9]\d+)px\s+dashed/.test(_cssSrc),'樱桃无粗虚线残留（v4.6.5 允许概念图批准的 1px 细票根虚线）');
      ok(!_cherrySrc.includes('Cherry Soda</b>')&&!_cherrySrc.includes('夏日午后</b>'),'樱桃无写死假音乐/假记忆');
      ok(_shellSrc.includes('v4.2 五主题统一方案C积木桌面')&&!_shellSrc.includes("dataset.ptheme==='cherry'"),'五主题统一积木桌面无旧布局门控');
      ok(['moonlight','matcha','pixel','mist'].every(t=>_cherrySrc.includes('assets/'+t+'-art.webp')&&fs.existsSync(path.join(ROOT,'assets/'+t+'-art.webp'))),'四主题独立原创素材接入积木桌面');
      ok(_cssSrc.includes('v4.2 五主题统一方案C积木基础')&&_cssSrc.includes('.pent-app[data-app-kind="letters"]'),'五主题App/弹窗/空状态统一组件层');
    }
    // v4.5.1 自定义工坊入口/锁/导入导出 + 星图点击
    {
      const _customSrc=fs.readFileSync(path.join(ROOT,'js/features/custom.js'),'utf8');
      const _enhSrc3=fs.readFileSync(path.join(ROOT,'js/core/enhance.js'),'utf8');
      const _pagesSrc=fs.readFileSync(path.join(ROOT,'vue-pilot/src/PagesApp.ts'),'utf8');
      const _palaceSrc=fs.readFileSync(path.join(ROOT,'js/memory/04-palace-ui.js'),'utf8');
      ok(_customSrc.includes('新建小组件')&&_customSrc.includes('新建 App')&&_customSrc.includes('模板库')&&_customSrc.includes('AI 锁设置'),'工坊首屏四大入口显眼');
      ok(Object.keys(JSON.parse(JSON.stringify({}))).length===0&&_customSrc.includes('PCUSTOM_TEMPLATES')&&(_customSrc.match(/tid:'[wa]-/g)||[]).length>=17,'工坊模板库17个');
      ok(_customSrc.includes("progress:'进度条'")&&_customSrc.includes("countdown:'倒计时'")&&_customSrc.includes("diary:'每日日记'")&&_customSrc.includes("goal:'目标进度'"),'小组件/App种类丰富');
      ok(_pagesSrc.includes("a.id !== 'paCustom'")&&_pagesSrc.includes("!a.id.startsWith('pcustom_')"),'自定义项不进应用商店');
      ok(_enhSrc3.includes('dynamicNonLockable')&&_enhSrc3.includes('pcustomFindLockable')&&_customSrc.includes('pcustomSetAiLockable'),'自定义逐个AI可锁且默认关');
      ok(_customSrc.includes('lockSettings')&&_customSrc.includes('pcustomExportOne')&&_customSrc.includes('pcustomImportPack')&&_customSrc.includes('_pcSignature'),'整包单项导入导出含锁设置校验去重');
      ok(_palaceSrc.includes('pmemStarOpen')&&_palaceSrc.includes('pmemStarDetail')&&_palaceSrc.includes('Math.max(16'),'星图点星打开原文大热区');
      ok(_renderZh(_setSrc).includes('自定义工坊（入口/模板/锁/导入导出）')&&_renderZh(_setSrc).includes('点按星星（已加大点击热区）'),'帮助写清工坊入口格式锁与星图点击');
      // 假数据导入去重/锁设置运行时
      const store={};const sbC={console,PStore:{ls:{getJSON:(k,f)=>store[k]===undefined?f:JSON.parse(store[k]),setJSON:(k,v)=>{store[k]=JSON.stringify(v)},keys:(pre)=>Object.keys(store).filter(k=>k.startsWith(pre))}},document:{getElementById:()=>null},window:{},pSafeHttpUrl:u=>/^https?:\/\//.test(u||'')?u:''};
      sbC.window=sbC;vm.createContext(sbC);vm.runInContext(_customSrc,sbC);
      const pack=sbC._pcPack([{id:'w1',name:'喝水',icon:'💧',type:'count',count:2,aiLockable:true}], [{id:'a1',name:'灵感',icon:'💡',type:'note',content:'x',aiLockable:true}]);
      const r1=sbC.pcustomImportPack(pack), r2=sbC.pcustomImportPack(pack);
      ok(r1.added===2&&r2.added===0&&r2.skipped===2,'工坊包导入去重运行时');
      ok(sbC.pcustomApps()[0].aiLockable===true&&sbC.pcustomWidgets()[0].aiLockable===true,'工坊包锁设置导入运行时');
      let bad=false;try{const bp=JSON.parse(JSON.stringify(pack));bp.apps[0].name='篡改';sbC.pcustomImportPack(bp)}catch(e){bad=true}
      ok(bad,'工坊包校验和拦截篡改');
      const _css10=fs.readFileSync(path.join(ROOT,'css/10-style.css'),'utf8');
      ok(_css10.includes('#pageChat.active{display:flex!important')&&_css10.includes('#pageChat #messages{flex:1 1 auto;min-height:0')&&_css10.includes('.chat-header .info .status'),'聊天输入区固定底部顶栏签名防遮挡');
      const _smsSrc=fs.readFileSync(path.join(ROOT,'js/desktop/shell/03-messages-games.js'),'utf8');ok((_smsSrc.match(/psms-avatar/g)||[]).length===1&&_renderZh(_smsSrc).includes('短信 · 谁：')&&_renderZh(_smsSrc).includes('· 话题：'),'短信列表无头像标明谁和话题');
      const _mcpSrc=fs.readFileSync(path.join(ROOT,'js/mcp.js'),'utf8');
      const _regSrc=fs.readFileSync(path.join(ROOT,'js/desktop/shell/01-registry.js'),'utf8');
      const _enhSrc4=fs.readFileSync(path.join(ROOT,'js/core/enhance.js'),'utf8');
      ok(_regSrc.includes("id:'paMcp'")&&_enhSrc4.includes("paMcp: 'MCP 工具（系统应用）'"),'MCP独立App系统应用不可删不可锁');
      ok(!_mcpSrc.includes('pmcpState.enabled')&&!_mcpSrc.includes('pmcpToggleGlobal')&&_mcpSrc.includes('pmcpServerAvailable')&&_mcpSrc.includes('只设置这一台'),'MCP无总开关逐台单独设置');
      ok(_renderZh(_setSrc).includes('没有控制全部 MCP 的总开关')&&_renderZh(_setSrc).includes('改一台只影响这一台'),'帮助写清MCP逐台设置');
      const _toolsSrc=fs.readFileSync(path.join(ROOT,'js/chat/tools.js'),'utf8');
      const _kbSrc=fs.readFileSync(path.join(ROOT,'js/chat/scroll-btns.js'),'utf8');
      ok(_kbSrc.includes('visualViewport')&&_kbSrc.includes('isEditable')&&_kbSrc.includes('scrollIntoView')&&_css10.includes('.pent-app,.pent-dt{height:var(--app-h'),'键盘上移覆盖全部输入处');
      const _playSrc=fs.readFileSync(path.join(ROOT,'js/core/play-batch2.js'),'utf8');
      ok(_playSrc.includes('callBothAvatarsHTML')&&_playSrc.includes('pagentAvatar(cur().aid)')&&_playSrc.includes('pavApplyAvatar')&&!_playSrc.includes("codeAvatarSVG('moon', agentName()"),'通话双方头像与聊天统一生成头像全局同步');
      ok(_css10.includes('#paCottageB{overflow-y:auto')&&_css10.includes('padding-bottom:calc(112px'),'小屋可滑底部留白不被导航挡');
      ok(_toolsSrc.includes('inp.blur()')&&!_toolsSrc.includes("getElementById('msgInput').focus()"),'表情面板不focus输入框并blur去键盘光标');
      ok(_renderZh(_setSrc).includes('MCP 工具（独立系统 App）')&&_renderZh(_setSrc).includes('自定义小组件/App 默认不进商店'),'帮助写清MCP系统应用与自定义不入商店');
      const _promptSrc=fs.readFileSync(path.join(ROOT,'js/chat/prompt-api.js'),'utf8');const _sendSrc=fs.readFileSync(path.join(ROOT,'js/chat/send.js'),'utf8');const _moodSrc=fs.readFileSync(path.join(ROOT,'js/features/profile-mood.js'),'utf8');
      ok(_promptSrc.includes('sigOn:false,innerOn:false')&&_promptSrc.includes('psigRefresh')&&!_moodSrc.includes('想到你就忍不住微笑')&&_css10.includes('white-space:normal!important'),'AI自定义签名默认关不套模板完整显示');
      ok(_promptSrc.includes('[INNER]')&&_sendSrc.includes('pinnerParse')&&_renderZh(_setSrc).includes('心理活动')&&_renderZh(_setSrc).includes('未复制第三方代码'),'心理活动默认关帮助来源协议备注');
      ok(['cherry','matcha','mist','moonlight','pixel'].every(t=>_css10.includes('body[data-ptheme="'+t+'"] .toast')),'Toast五主题分别配色对比度');
      ok(_css10.includes('.back-btn,.pent-app .pa-back,.chat-header .back')&&_css10.includes('place-items:center!important;width:42px'),'全页面返回键统一造型居中');
    }
      // v4.6 记忆大改造运行时（假数据）
      sb5.pmemAdd('g::t', { text: '对方最讨厌香菜，闻到就皱眉', importance: 9, tier: 'must', category: 'preference', pinned: true, why: '禁忌必须避开' });
      sb5.pmemAdd('g::t', { text: '约好周末一起去海边看日落，带上相机', importance: 8, tier: 'must', category: 'promise', triggerAt: Date.now() - 86400000 });
      sb5.pmemAdd('g::t', { text: '海边日落那天风很大，对方把外套披给我', importance: 6, tier: 'optional', category: 'event', tags: ['海边'] });
      const _g = sb5.pmemLoad('g::t');
      const _pin = _g.find(e => e.pinned), _plan = _g.find(e => e.category === 'promise');
      ok(_pin && _pin.kind === 'fact' && sb5.pmemDecayFactor(_pin, Date.now() + 86400000 * 3650) === 1, '钉选核心永不衰减+分层归类');
      ok(_plan && _plan.kind === 'plan' && _plan.status === 'open', '承诺默认未解决计划层');
      const _pb = sb5.pmemPromptBlock('g::t', '今晚吃什么', { noSerendipity: true });
      ok(_pb.includes('核心准则') && _pb.includes('香菜') && _pb.includes('今日浮现'), '提示词含钉选核心+触发浮现');
      ok(_g.some(e => (e.links || []).length > 0) && sb5.pmemBacklinks(_g, _g.find(e => (e.links || []).length).links[0]).length > 0, '双链自动关联+反向链接');
      sb5.pmemAdd('g::t', { text: '对方的生日是3月5号，要提前准备礼物', importance: 9, tier: 'must', category: 'identity' });
      sb5.pmemAdd('g::t', { text: '对方的生日是4月9号，要提前准备蛋糕', importance: 9, tier: 'must', category: 'identity' });
      ok(sb5.pmemLoad('g::t').some(e => (e.conflictWith || []).length > 0), '矛盾检测只标记不覆盖');
      const _arch = sb5.pmemLoad('g::t').find(e => e.text.includes('外套'));
      _arch.archived = true; sb5.pmemSave('g::t', sb5.pmemLoad('g::t').map(e => e.id === _arch.id ? _arch : e));
      ok(!sb5.pmemRecall('g::t', '海边外套', 6).some(e => e.id === _arch.id) && sb5.pmemLoad('g::t').some(e => e.id === _arch.id && e.archived), '归档不召回但不删除可恢复');
      const _dream = sb5.pmemDreamDigest('g::t');
      ok(_dream.includes('做梦整理') && sb5.pmemLastDream('g::t').text === _dream, '本地做梦整理小结');
      ok(sb5.pmemDailyLedger('g::t', 7).length === 7, '每日小账7天');
      ok(sb5.pmemRecallExplain('g::t', '香菜', 3)[0].parts.total > 0, '试召回可解释得分');
      const _md = sb5.pmemExportObsidian('g::t');
      ok(_md.includes('---') && _md.includes('kind:') && _md.includes('[['), '导出Obsidian Markdown双链');
      ok(sb5.pmemQueryMood('我好难过想哭').valence < 0 && sb5.pmemQueryMood('今天天气') === null, '心境共鸣情绪坐标');
      ok(!sb5.pmemPromptBlock('other::topic', '香菜', { noSerendipity: true }).includes('香菜'), '话题隔离不串记忆');
      // v4.6.1 记忆导入导出一键恢复：新字段/校验和/去重/开关
      const _exp = sb5.pmemExportTopic('g::t');
      ok(_exp.schema === 3 && _exp.checksum && _exp.settings && _exp.settings.graph, '记忆导出含校验和+开关设置');
      const _st = {}; const _n1 = sb5.pmemImportData(JSON.parse(JSON.stringify(_exp)), 'restore::t', _st);
      const _restored = sb5.pmemLoad('restore::t');
      ok(_n1 > 0 && _restored.some(e => e.pinned && e.why) && _restored.some(e => e.status === 'open' && e.triggerAt)
        && _restored.some(e => e.archived), '一键恢复新字段钉选/状态/触发/归档/why不丢');
      const _st2 = {}; sb5.pmemImportData(JSON.parse(JSON.stringify(_exp)), 'restore::t', _st2);
      ok(_st2.added === 0 && sb5.pmemLoad('restore::t').length === _restored.length, '重复导入去重不灌水');
      const _bad = JSON.parse(JSON.stringify(_exp)); _bad.memories[0].text = '被改过的内容';
      ok(sb5.pmemImportData(_bad, 'restore::t', {}) === -2, '校验和不匹配整份拒绝');
      const _all = sb5.pmemExportAll();
      ok(_all.checksum && Array.isArray(_all.topics), '导出全部带校验和');
      // v4.6.1 帮助署名协议 + 酷狗/汽水跳转 + MP4（源码断言）
      const _fs461 = require('fs');
      const _set461 = _fs461.readFileSync('js/apps/settings.js', 'utf8');
      const _mus461 = _fs461.readFileSync('js/apps/music.js', 'utf8');
      const _pl461 = _fs461.readFileSync('js/features/playlist.js', 'utf8');
      const _rd461 = _fs461.readFileSync('README.md', 'utf8');
      ok(['记忆宫殿新功能怎么用','钉选核心（一直记着）','试召回（看它会想起什么）','记忆导入导出（一键恢复）'].every(x => _renderZh(_set461).includes(x)), '帮助写清记忆新功能用法开关');
      ok(['Ombre Brain','PolyForm Noncommercial','SullyOS','Apache-2.0','LangMem','未复制'].every(x => _renderZh(_set461).includes(x) && _rd461.includes(x)), '帮助/关于/README署名协议齐全');
      ok(_mus461.includes("type = 'qishui'") && _mus461.includes('无官方内嵌播放器') && _mus461.includes('跳转播放'), '酷狗汽水抖音识别跳转提示');
      ok(_mus461.includes('m4v') && _mus461.includes('pmVideo') && _pl461.includes('汽水音乐') && _pl461.includes('srcdoc'), 'MP4本地在线视频+歌单直链内嵌');
      // v4.6.2 一起听开关防闪现：不整页重渲染、内容没变不换DOM、silent不连刷
      const _pl462 = _fs461.readFileSync('js/features/playlist.js', 'utf8');
      const _setFn = _pl462.slice(_pl462.indexOf('function plistenSet'), _pl462.indexOf('function plistenApiSet'));
      ok(!_setFn.includes('renderPlaylistPage') && !_setFn.includes('prMusic'), '一起听开关不整页重渲染歌单/音乐');
      ok((_setFn.match(/_plistenRefreshBars\(\)/g) || []).length === 1, '一起听开关只刷新陪听条一次');
      ok(_pl462.includes('wrap.__plistenHtml === html'), '陪听条内容没变不换DOM');
      ok(_pl462.includes('if (!silent) _plistenRefreshBars();'), 'plistenStop silent不连刷两遍');
      // v4.6.3 一起听 API 点评开关：默认关、本地/API双套、失败降级、过期守卫、帮助费用说明
      ok(_pl462.includes('apiOn: c.apiOn === true'), 'API点评默认关');
      ok(_pl462.includes('function plistenApiSet') && _pl462.includes('plistenApiSet('), '陪听条API点评开关');
      ok(_pl462.includes('_plistenSetComment') && _pl462.includes('gen !== _plistenApiGen'), 'API点评过期回复不覆盖');
      ok(_pl462.includes('失败保留本地点评') && _pl462.includes('maxTokens: 120'), 'API点评失败降级本地');
      ok(_renderZh(_set461).includes('plistenApiOn') && _renderZh(_set461).includes('每次少量 token') && _renderZh(_set461).includes('自动降级本地点评'), '设置开关+帮助费用说明同步');
      // v4.6.4 帮助全量审计补齐
      ok(['桌面编辑：积木盒','锁屏解锁回原页面','地图：搜索 / 收藏地点','聊天顶部：话题 / 记忆 / 设置三条'].every(x => _renderZh(_set461).includes(x)), '帮助补齐桌面编辑/锁屏恢复/地图/聊天顶部');
      ok(['积木盒','S/M/L/XL','恢复默认布局','OpenStreetMap','收藏当前地点'].every(x => _renderZh(_set461).includes(x)), '帮助新卡关键词齐全');
  console.log('\nSMOKE '  + pass + '/' + (pass + fail) + (fail ? ' FAILED' : ' OK'));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('  ✗ FAIL: step34 异常 ' + (e && e.stack || e)); process.exit(1); });
