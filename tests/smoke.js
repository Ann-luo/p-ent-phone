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
ok(memory.includes("compressText(recent, pctx('extractChars'))"), '记忆提炼限长接线');
const check = fs.readFileSync(path.join(ROOT, 'js/apps/check.js'), 'utf8');
ok(check.includes("compressText(d, pctx('checkChars'))"), '查手机限长接线');
const settings = fs.readFileSync(path.join(ROOT, 'js/apps/settings.js'), 'utf8');
ok(settings.includes('Token 硬预算') && settings.includes('恢复演练自检'), '设置页预算+演练入口');
ok(settings.includes('备份恢复演练') && settings.includes('Token 硬预算 / 上下文压缩'), '帮助页同步');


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
vm.runInContext(playSrc, sb2);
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
ok(settings.includes('朋友圈互怼') && settings.includes('AI 宠物养成') && settings.includes('你画我猜'), '帮助页同步新玩法');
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
vm.runInContext(play2Src, sb4);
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
const dialer = fs.readFileSync(path.join(ROOT, 'js/apps/dialer.js'), 'utf8');
ok(dialer.includes('pcallStart') && dialer.includes('语音通话') && dialer.includes('视频通话'), '电话App通话入口');
ok(settings.includes('惊喜 App') && settings.includes('偷看日记') && settings.includes('生图 API'), '帮助页同步第二批玩法');
const state = fs.readFileSync(path.join(ROOT, 'js/core/state.js'), 'utf8');
ok(state.includes('song_first') && state.includes('diary_peek') && state.includes('call_first'), '第二批成就注册');
// 性能/清理守卫
ok(play2Src.includes('document.hidden') && play2Src.includes('callCleanup'), '性能：通话后台不刷+挂断清理定时器');
ok(play2Src.includes('slice(0, 20)') && play2Src.includes('stopMelody'), '性能：列表限渲染+旋律可停');


// ── 11. v3.5.2 改进：通话加号/互拨/头像改版/写歌限长 ──────────
console.log('[play-batch2-v352]');
ok(index.includes("pcallStart('voice')") && index.includes("pcallStart('video')") && index.includes('语音通话') && index.includes('视频通话'), '聊天加号菜单有语音/视频通话');
ok(play2Src.includes('pcallIncoming') && play2Src.includes('pcallAccept') && play2Src.includes('pcallReject'), 'AI主动来电弹窗可接可挂');
ok(play2Src.includes('scheduleRedial') && play2Src.includes('_redialCount >= 2'), '挂断后它可再拨（最多2次）');
ok(play2Src.includes('[CALL:voice]') && play2Src.includes('_pcallHooked'), '聊天标记触发AI主动来电');
ok(play2Src.includes('pcallSend') && play2Src.includes('纯打字') && play2Src.includes('ttsConfiguredOn'), '通话打字互动+没TTS纯打字');
ok(play2Src.includes('personaMemoryContext') && play2Src.includes('buildAvatarPrompt'), '头像/通话/写歌带人设记忆');
ok(!play2Src.includes('pavApply') && !play2Src.includes('设为它的头像'), '去掉设为它的头像');
ok(play2Src.includes('pavDownload') && play2Src.includes('pavToAlbum') && play2Src.includes('pavDelete') && play2Src.includes('pavImport'), '头像可下载/存相册/删除/导入');
ok(p2.SONG_INPUT_MAX === 200 && play2Src.includes('输入太长了'), '写歌输入上限200字拦截');
ok(p2.localSong('x'.repeat(500), '沈执', '安染', 's').theme.length === 200, '本地写歌素材截断200');
ok(Object.keys(p2.AV_TARGETS).length === 3 && p2.avatarPromptFallback('user', '猫耳', '月夜').includes('user'), '头像三目标+提示词兜底');
ok(settings.includes('聊天加号里语音/视频通话') && settings.includes('最多200字'), '帮助页同步v3.5.2');

// ── 12. v3.5.3 来电修复/记忆/宠物共养/寄语/ASR ───────────────
console.log('[v353]');
const sendSrc = fs.readFileSync(path.join(ROOT, 'js/chat/send.js'), 'utf8');
const play1Src = fs.readFileSync(path.join(ROOT, 'js/core/play-batch1.js'), 'utf8');
const widgetsSrc = fs.readFileSync(path.join(ROOT, 'js/core/widgets.js'), 'utf8');
const enhanceSrc = fs.readFileSync(path.join(ROOT, 'js/core/enhance.js'), 'utf8');
ok(play2Src.includes('pcallParseReply') && sendSrc.includes('pcallParseReply'), '发送链路直接解析CALL标记触发来电');
ok(sendSrc.includes('CALL:(voice|video)') && play2Src.includes('_callSeen'), '流式剥标记+兜底扫描去重');
ok(play2Src.includes('memAdd(aid, rid, summary') && play2Src.includes('通话后记一笔'), '通话总结进记忆（人设第一人称）');
ok(play1Src.includes('ppetAiCare') && play1Src.includes('让') && play1Src.includes('aiLines'), '宠物AI一起动手+让它照顾');
ok(play1Src.includes('领养了宠物') && !play1Src.includes('一起照顾宠物'), '只有领养进记忆，日常照顾不记');
ok(play1Src.includes("pent_pet_' + aid + '_' + rid"), '宠物按话题隔离');
ok(shell.includes("label:'宠物'") && shell.includes("label:'惊喜'"), '新应用在PAPPS（商店/锁/卸载派生）');
ok(widgetsSrc.includes('pmottoSet') && index.includes('lsMotto') && settings.includes('桌面/锁屏寄语'), '寄语可自定义（桌面+锁屏+设置）');
ok(enhanceSrc.includes('SpeechRecognition') && enhanceSrc.includes('audio/transcriptions') && settings.includes('语音转文字'), '语音转文字系统+API+帮助');
ok(settings.includes('宠物共养与寄语') && settings.includes('日常喂食遛弯等照顾不记'), '帮助页同步宠物不刷记忆');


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
ok(settings.includes('AI 主动记') && settings.includes('pautomemToggle') && settings.includes('通话摘要进上下文'), '设置开关+帮助页同步主动记/通话摘要');
ok(settings.includes('语音转文字') && settings.includes('语音输入') && settings.includes('Whisper'), '帮助页有语音转文字说明');
ok(play2Src.includes('callSummaryContext(c.aid, c.rid)') && play2Src.includes('[REMEMBER]'), '提示词注入主动记规则+通话摘要');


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
ok(settings.includes('各处上下文上限') && settings.includes('phardSetCtx') && settings.includes('默认上限：聊天消息50条'), '设置区+帮助页列明默认上限');
ok(play2Src.includes("pctx('callHist')") && play1Src.includes("pctx('groupHist')"), '通话/群聊上下文接可调上限');

// ── 15. v3.5.6 宠物照顾不记 + 记忆人设第一人称 ────────────────
console.log('[v356]');
const memSrc = fs.readFileSync(path.join(ROOT, 'js/memory.js'), 'utf8');
ok(memSrc.includes('第一人称像你自己在心里记的') && memSrc.includes('别写死性别') && !memSrc.includes('第三人称写她'), '提炼提示词：人设第一人称+称呼不写死');
ok(play2Src.includes('2-4句沉浸细节') && play2Src.includes('不要条目式报告'), '主动记/通话总结沉浸细节非条目');
ok(p2.callSummary(_hist, 'ai', 'voice', 'connected', 120).startsWith('今天'), '本地通话摘要沉浸式开头');
ok(settings.includes('不写死性别') && settings.includes('只有领养会记进记忆'), '帮助页同步v3.5.6');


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
vm.runInContext(memSrc, sb5);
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
ok(play2Src.includes('必须记清单') && play2Src.includes('情绪转折') && play2Src.includes('宁可多记一条也别漏'), '主动记提示词：必须记清单+主动性拉高');
ok(play2Src.includes('pautomemSettingsHTML') && play2Src.includes('自定义必须记') && play2Src.includes('本地兜底'), '自定义关键词/规则设置+本地兜底');
ok(settings.includes('pautomemSettingsHTML') && settings.includes('必须记清单') && settings.includes('向量语义找记忆'), '设置区+帮助页同步v3.5.7');
ok(memSrc.includes('pmemVecWarm') && memSrc.includes('pent_memvec_cfg') && memSrc.includes('按你的渠道计费'), '向量配置/预热/计费明示');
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
vm.runInContext(gcSrc, sb6);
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
ok(settings.includes('真群聊') && settings.includes('聊天带群聊动态'), '帮助页同步真群聊');
// 群聊进记忆门控：闲聊不记，必须记清单才记
ok(gc.groupMemoryCandidates('哈哈今天天气不错', [{ text: '笑死，你说得对' }]).length === 0, '群聊日常闲聊不进记忆');
ok(gc.groupMemoryCandidates('', [{ text: '来了来了，刚在忙' }, { text: '我先冒个泡' }]).length === 0, '群友本地台词不进记忆');
ok(gc.groupMemoryCandidates('我生日是3月5号', []).length === 1, '群聊生日进记忆');
ok(gc.groupMemoryCandidates('我讨厌香菜，我过敏', [])[0].category === 'preference', '群聊忌讳进记忆');
ok(gc.groupMemoryCandidates('记住我下周要考研', [])[0].explicit === true, '群聊说记住进记忆');
ok(gc.groupMemoryCandidates('', [{ text: '我喜欢吃辣' }]).length === 0, '成员闲聊喜好不刷记忆');
ok(gc.groupMemoryCandidates('', [{ text: '说好了，下次一起陪你去' }]).length === 1, '成员涉及用户的约定进记忆');
ok(!gcSrc.includes('聊了：') && gcSrc.includes('groupMemoryCandidates') && gcSrc.includes('日常闲聊不记'), '每轮全记已移除改门控');
ok(settings.includes('日常闲聊、寒暄、玩笑和后台群友自己聊都不记'), '帮助页同步群聊记忆门控');


// ── 18. v3.5.9 记忆细节2-4句/500字 + 宫殿分页日历时间线 ────────
console.log('[v359]');
ok(memSrc.includes('PMEM_TEXT_MAX = 500') && memSrc.includes('2-4句、约100-320字') && memSrc.includes('草莓') && memSrc.includes('芒果'), '提炼2-4句细节+每条500字上限');
ok(sb5.pmemNormalize({ text: 'x'.repeat(900), category: 'event' }).text.length === 500, '记忆归一化截断500字');
ok(play2Src.includes('记2-4句沉浸细节') && play2Src.includes('slice(0, 500)') && !play2Src.includes('每条一句话'), '主动记2-4句+限长500');
const _longPr = p2.parseRemember('[REMEMBER]' + '细节'.repeat(400) + '[/REMEMBER]');
ok(_longPr.items[0].length === 500, '主动记标记解析上限500字');
const _callDetail = p2.callSummary([{role:'assistant',content:'喂，今天怎么样'},{role:'user',content:'我先吃了草莓，觉得不好吃'},{role:'user',content:'后来又吃了芒果，这个甜'},{role:'assistant',content:'那以后少买草莓'}], 'ai', 'voice', 'connected', 180);
ok(_callDetail.includes('草莓') && _callDetail.includes('芒果') && _callDetail.includes('少买草莓') && (_callDetail.match(/。/g) || []).length >= 3 && _callDetail.length <= 500, '本地通话总结2-4句过程细节');
ok(play2Src.includes('沉浸地记2-4句') && play2Src.includes('约120-300字'), '模型通话总结2-4句');
const _gcLong = gc.groupMemoryCandidates('记住' + '我今天先吃了草莓觉得不好吃，后来又吃了芒果，'.repeat(20), []);
ok(_gcLong.length === 1 && _gcLong[0].text.length === 360, '群聊候选保留过程细节360字');
const _gcNote = gc.groupMemoryNote({ name: '修罗场' }, { text: '我先吃了草莓觉得不好吃，后来又吃了芒果', fromUser: true }, [{ author: '小满', text: '芒果确实甜' }, { author: '沈执', text: '来了来了，刚在忙' }]);
ok(_gcNote.includes('草莓') && _gcNote.includes('芒果确实甜') && !_gcNote.includes('刚在忙') && (_gcNote.match(/。/g) || []).length >= 3 && _gcNote.length <= 500, '群聊记忆2-4句+语境+过滤罐头台词');
ok(memSrc.includes('PMEM_PAGE_SIZE = 30') && memSrc.includes('加载更多') && memSrc.includes('shownList'), '记忆宫殿分页加载更多（只渲染已显示）');
ok(memSrc.includes('pmemCalendarCounts') && memSrc.includes('_pmemCalendarHTML') && memSrc.includes('_pmemFilterDate'), '记忆宫殿日历按日期筛选+每天条数');
ok(memSrc.includes("'timeline'") && memSrc.includes('🕰️ 时间线') && memSrc.includes('📅 日历'), '记忆宫殿新增时间线/日历视图');
ok(sb5.pmemDateKey(new Date(2026, 11, 27, 23, 59).getTime()) === '2026-12-27', '日期键本地时区正确');
ok(settings.includes('2-4句沉浸细节') && settings.includes('每条记忆上限500字') && settings.includes('加载更多'), '帮助页同步v3.5.9');


// 宫殿 UI 实跑：分页只渲染30条、加载更多、日历筛选、时间线分组
sb5.agents = [{ id: 'a', name: '沈执' }]; sb5.rooms = { a: [{ id: 'r', name: '日常' }] };
sb5.activeAgentId = 'a'; sb5.activeRoomId = 'r';
const _memEl = { innerHTML: '', style: {} };
sb5.document = { getElementById: id => id === 'paMemoryB' ? _memEl : null };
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
sb5.pmemUISet('view', 'calendar');
ok(_memEl.innerHTML.includes('2026年12月') && _memEl.innerHTML.includes('40条') && _memEl.innerHTML.includes('25条'), '日历视图显示每天条数');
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
ok(shell.includes("phealChatPage('chat');if(typeof renderPageChat==='function')renderPageChat()"), '桌面点进聊天App会重渲染并钉到最新');
ok(renderSrc.includes("renderMessages(true, { latest: true })") && !renderSrc.includes('setTimeout(function () {\n    try { renderMessages(true); }'), '打开聊天同步渲染最新窗口（不先露最早位置）');
ok(renderSrc.includes('opts.latest') && renderSrc.includes('_winEnd = total; _winStart = Math.max(0, total - RENDER_LIMIT)'), '滑动窗口尾部对齐最新一条');
ok(renderSrc.includes('!container.clientHeight') && renderSrc.includes("page.classList.contains('active')"), '隐藏时滚动归零不误加载更早消息');
const lockSrc = fs.readFileSync(path.join(ROOT, 'js/desktop/lock.js'), 'utf8');
ok(lockSrc.includes("phealChatPage('chat')") && lockSrc.includes('renderPageChat()'), '解锁进聊天默认最新');
const initSrc = fs.readFileSync(path.join(ROOT, 'js/core/init.js'), 'utf8');
ok(initSrc.includes('pmsgWindowState().follow') && initSrc.includes('_winPinBottom(box)'), '回前台跟随最新时复钉、翻历史不打扰');
ok(settings.includes('打开默认显示最新消息并滚到底') && settings.includes('往上滑加载更早消息'), '帮助页同步打开聊天默认最新');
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
sb7.updateMoodUI = () => {}; sb7.renderQuickReplies = () => {};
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
const wholeSrc = fs.readFileSync(path.join(ROOT, 'js/core/wholelock.js'), 'utf8');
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
ok(helpSrc.includes('聊天 App 专门锁（还在！'), '帮助页写明聊天锁还在+四层顺序');
ok(shellSrc.includes('pwlOpenTarget(id);return'), '整机锁着时打开App排队不绕过');
ok(shellSrc.includes('if(_plsLocked){window._pPendingAfterDesktop=id;return}'), '桌面锁着时打开App排队不绕过');
ok(deskLockSrc.includes('function forgotLockPassword() {\n  if (_lsUpperLocked()) return;'), '上层锁未过时不许重置聊天锁');
ok(helpSrc.includes('v3.5.11'), '设置页脚版本同步3.5.11');


console.log('\nSMOKE ' + pass + '/' + (pass + fail) + (fail ? ' FAILED' : ' OK'));
process.exit(fail ? 1 : 0);
