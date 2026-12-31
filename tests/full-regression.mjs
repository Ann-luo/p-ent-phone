// 第10.8步全量回归专项（假数据，不用真 Key）
// 覆盖：29 页逐页挂载、29 开关逐个双向、五主题运行时、五锁状态、
// 聊天话题数据隔离、备份 v1/v2/v3/加密/救急恢复、救急切旧版。
import { JSDOM } from '../vue-pilot/node_modules/jsdom/lib/api.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(ROOT + p, 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL: ') + n); };
const tick = (ms = 25) => new Promise((r) => setTimeout(r, ms));
const PAGES = ['memo','calc','dialer','guide','weather','maps','clock','calendar','settings','store','memory','worldbook','desktop','lockscreen','photos','files','music','notify','games','messages','forum','check','reverse','cottage','pet','surprise','group','cardshop','chat'];
const CONTAINERS = {
  memo:'paMemoB', calc:'paCalcB', dialer:'paDialerB', guide:'paGuideB', weather:'paWeatherB',
  maps:'paMapsB', clock:'paCalB', calendar:'paCalB', settings:'paSettingsB', store:'paStoreB',
  memory:'paMemoryB', worldbook:'paWorldbookB', desktop:'pdt', lockscreen:'pls', photos:'paPhotosB',
  files:'paFilesB', music:'paMusicB', notify:'paNotifyB', games:'paGamesB', messages:'paMessagesB',
  forum:'paForumB', check:'paCheckB', reverse:'paReverseB', cottage:'paCottageB', pet:'paPetB',
  surprise:'paSurpriseB', group:'paGroupB', cardshop:'paCardShopB', chat:'pageChat',
};
// clock/calendar 容器不同，单独修正上面的映射笔误防呆
CONTAINERS.clock = 'paClockB';
const HOSTS = {
  settings:'pvueSettingsHost', memory:'pvueMemoryHost', worldbook:'pvueWorldbookHost',
  photos:'pvuePhotosHost', files:'pvueFilesHost', music:'pvueMusicHost', notify:'pvueNotifyHost',
  games:'pvueGamesHost', messages:'pvueMessagesHost', forum:'pvueForumHost', check:'pvueCheckHost',
  reverse:'pvueReverseHost', cottage:'pvueCottageHost', pet:'pvuePetHost', surprise:'pvueSurpriseHost',
  group:'pvueGroupHost', cardshop:'pvueCardShopHost', chat:'pvueChatHost',
};

// ---------- A. 29 页逐页挂载 + 29 开关逐个双向 ----------
{
  const ids = [...new Set(Object.values(CONTAINERS))];
  const body = ids.map((id) => id === 'pageChat'
    ? '<div class="page active" id="pageChat"><div id="messages"><div>话题A旧消息</div></div><textarea id="msgInput">草稿不丢</textarea></div>'
    : `<div id="${id}"></div>`).join('');
  const dom = new JSDOM(`<!DOCTYPE html><body>${body}</body>`, { url: 'https://localhost/', runScripts: 'dangerously' });
  const { window } = dom;
  const now = new Date();
  const dayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  const mem = {
    pent_memos: JSON.stringify([{ t: '全量备忘', d: 1 }]),
    pent_calc_hist: JSON.stringify([{ e: '2+3', r: 5, t: 1 }]),
    pent_calls: JSON.stringify([{ num: '10086', t: 1, dur: 3 }]),
    pent_wx_city: '广州',
    pent_wx_cache: JSON.stringify({ v: 2, city: '广州', t: Date.now(), html: '<div>广州晴</div>' }),
    pent_places: JSON.stringify(['海傍站']),
    pent_map_q: '广州塔',
    pent_alarms: JSON.stringify([{ t: '07:30', on: true }]),
    pent_cn: JSON.stringify({ [dayKey]: '全量日历备注' }),
    pent_removed: JSON.stringify(['paMemo']),
    pent_vue_pilot_cfg: JSON.stringify({}),
  };
  const seedBefore = JSON.stringify(mem);
  window.PStore = { ls: {
    getRaw: (k) => (k in mem ? mem[k] : null),
    setRaw: (k, v) => { mem[k] = String(v); return true; },
    remove: (k) => { delete mem[k]; },
    getJSON: (k, f) => { try { return k in mem ? JSON.parse(mem[k]) : f; } catch { return f; } },
    setJSON: (k, v) => { mem[k] = JSON.stringify(v); return true; },
    keys: () => Object.keys(mem),
  }, idb: { get: async () => undefined, put: async () => {}, delete: async () => {} } };
  window.PAPPS = [
    { id: 'paMemo', icon: '<svg></svg>', label: '备忘录' },
    { id: 'paSettings', icon: '<svg></svg>', label: '设置' },
    { id: 'paMemory', icon: '<svg></svg>', label: '记忆宫殿' },
    { id: 'paWorldbook', icon: '<svg></svg>', label: '世界书' },
  ];
  window.PGAMES = [{ id: 'pgame_test', icon: '<svg></svg>', name: '测试游戏', desc: '假数据' }];
  window.pcalcEval = (e) => Function('return (' + e + ')')();
  window.pnotify = () => {}; window.popenApp = () => {}; window.prompt = () => null;
  window.preinstallApp = () => {}; window.premoveConfirm = () => {};
  window.pannList = () => []; window.pannSave = () => {}; window.pannNext = () => null; window.pannText = () => '';
  window.prenderDT = () => { const e = window.document.getElementById('pdtp1'); if (e) e.textContent = '桌面图标'; };
  window.pdtBindPageDots = () => {};
  const legacyText = {
    Settings:'设置旧内容', Memory:'记忆旧内容', Worldbook:'世界书旧内容', Photos:'相册旧内容',
    Files:'文件旧内容', Music:'音乐旧内容', Notify:'通知旧内容', Games:'小游戏旧内容',
    Messages:'短信旧内容', Forum:'论坛旧内容', Check:'查手机旧内容', Reverse:'AI小手机旧内容',
    Cottage:'小屋旧内容', Pet:'宠物旧内容', Surprise:'惊喜旧内容', Group:'群聊旧内容', CardShop:'角色卡商店旧内容',
  };
  for (const [name, text] of Object.entries(legacyText)) {
    window['pr' + name + 'Legacy'] = () => {
      const host = window.document.getElementById('pvue' + name + 'Host');
      if (host) host.textContent = text;
    };
  }
  window.eval(read('js/vue/pages-vue.js'));

  ok(JSON.stringify(window.PVuePages.pages) === JSON.stringify(PAGES), '29 页注册表齐全且顺序稳定');
  const cfg0 = window.pvuePilotCfg();
  ok(Object.keys(cfg0).length === 29 && PAGES.every((p) => cfg0[p] === true), '29 开关默认全开');

  const markers = {
    memo:'全量备忘', calc:'2+3', dialer:'10086', guide:'新手小本本', weather:'广州晴', maps:'海傍站',
    clock:'07:30', calendar:'全量日历备注', settings:'设置旧内容', store:'应用商店', memory:'记忆旧内容',
    worldbook:'世界书旧内容', desktop:'桌面图标', lockscreen:'点击解锁', photos:'相册旧内容', files:'文件旧内容',
    music:'音乐旧内容', notify:'通知旧内容', games:'小游戏旧内容', messages:'短信旧内容', forum:'论坛旧内容',
    check:'查手机旧内容', reverse:'AI小手机旧内容', cottage:'小屋旧内容', pet:'宠物旧内容',
    surprise:'惊喜旧内容', group:'群聊旧内容', cardshop:'角色卡商店旧内容', chat:'话题A旧消息',
  };
  for (const page of PAGES) {
    const mounted = window.PVuePages.mount(page);
    await tick();
    if (page === 'clock') {
      const tab = [...window.document.querySelectorAll('#pctabs span')].find((s) => s.textContent.includes('闹钟'));
      if (tab) tab.click();
      await tick();
    }
    const el = window.document.getElementById(CONTAINERS[page]);
    const hostOk = !HOSTS[page] || !!window.document.getElementById(HOSTS[page]);
    ok(mounted === true && hostOk && !!el && el.textContent.includes(markers[page]), `逐页挂载 ${page}`);
    ok(![...el.querySelectorAll('button')].some((b) => b.textContent.includes('切回旧版')), `页面无返回旧版入口 ${page}`);
  }
  ok(window.document.getElementById('pdt').textContent.includes('桌面图标')
    && window.document.getElementById('pls').textContent.includes('点击解锁')
    && window.document.getElementById('msgInput').value === '草稿不丢',
    '29 页轮挂后桌面/锁屏/聊天常驻不卸载、草稿不丢');

  // 每个开关单独关再开，其他开关和业务数据不受影响
  for (const page of PAGES) {
    window.pvuePilotSet({ [page]: false });
    const off = window.pvuePilotCfg();
    const onlyOff = off[page] === false && PAGES.filter((p) => p !== page).every((p) => off[p] === true);
    window.pvuePilotSet({ [page]: true });
    ok(onlyOff && window.pvuePilotCfg()[page] === true, `开关逐个双向 ${page}`);
  }
  const allOff = Object.fromEntries(PAGES.map((p) => [p, false]));
  const allOn = Object.fromEntries(PAGES.map((p) => [p, true]));
  window.pvuePilotSet(allOff);
  ok(PAGES.every((p) => window.pvuePilotCfg()[p] === false), '29 开关可全关（救急切旧版口径）');
  window.pvuePilotSet(allOn);
  ok(PAGES.every((p) => window.pvuePilotCfg()[p] === true), '29 开关可全开（切回新版）');
  const after = { ...mem }; delete after.pent_vue_pilot_cfg;
  const before = JSON.parse(seedBefore); delete before.pent_vue_pilot_cfg;
  ok(JSON.stringify(after) === JSON.stringify(before), '逐页挂载+开关轮换不改业务数据');

  window.PVuePages.unmountPage('chat'); await tick();
  ok(!window.document.getElementById('pvueChatHost')
    && window.document.getElementById('pageChat').contains(window.document.getElementById('msgInput'))
    && window.document.getElementById('msgInput').value === '草稿不丢', '聊天切旧版节点放回且草稿不丢');
  window.PVuePages.unmountPage('desktop'); window.PVuePages.unmountPage('lockscreen'); await tick();
  ok(!window.document.getElementById('pdt').textContent.includes('桌面图标')
    && !window.document.getElementById('pls').textContent.includes('点击解锁'), '桌面/锁屏可单独卸载回旧版');
}

// ---------- B. 五主题运行时切换 ----------
{
  const mem = {};
  const sb = { console, setTimeout, clearTimeout };
  sb.window = sb; sb.globalThis = sb;
  sb.PStore = { ls: {
    getRaw: (k) => (k in mem ? mem[k] : null),
    setRaw: (k, v) => { mem[k] = String(v); return true; },
  } };
  sb.document = { body: { dataset: {}, classList: { toggle() {} } } };
  sb._pdt = { style: {} };
  let settingsRefresh = 0, notices = 0;
  sb.prSettings = () => { settingsRefresh++; };
  sb.pnotify = () => { notices++; };
  vm.createContext(sb);
  vm.runInContext(read('js/theme.js'), sb);
  const themes = ['moonlight','matcha','pixel','mist','cherry'];
  const backgrounds = new Set();
  for (const theme of themes) {
    sb.psetTheme(theme);
    backgrounds.add(sb._pdt.style.background);
    ok(sb.document.body.dataset.ptheme === theme && mem.pent_theme === theme && sb.pCurrentTheme() === theme,
      `五主题运行时切换 ${theme}`);
  }
  ok(backgrounds.size === 5, '五主题桌面背景互不相同');
  ok(sb.pNormalizeTheme('dark') === 'moonlight' && sb.pNormalizeTheme('light') === 'mist'
    && sb.pNormalizeTheme('unknown') === 'matcha', '旧主题值/未知值归一化不白屏');
  mem.pent_wp = 'custom-wallpaper';
  sb._pdt.style.background = 'custom-wallpaper-bg';
  sb.psetTheme('pixel');
  ok(sb._pdt.style.background === 'custom-wallpaper-bg' && sb.document.body.dataset.ptheme === 'pixel',
    '自定义壁纸不被切主题覆盖');
  ok(settingsRefresh >= 6 && notices >= 6, '切主题刷新设置选中态并提示');
  const css = read('css/style.css');
  ok(themes.every((t) => css.includes(`body[data-ptheme="${t}"]`)) && css.includes('--p-accent-grad'),
    '五主题 CSS 语义令牌齐全');
}

// ---------- C. 五锁状态表 + 话题隔离数据 ----------
{
  const mem = {};
  const sb = { console, setTimeout, clearTimeout, TextEncoder, TextDecoder, atob, btoa, crypto: globalThis.crypto };
  sb.window = sb; sb.globalThis = sb;
  sb.PStore = { ls: {
    getRaw: (k) => (k in mem ? mem[k] : null),
    setRaw: (k, v) => { mem[k] = String(v); return true; },
    getJSON: (k, f) => { try { return k in mem ? JSON.parse(mem[k]) : f; } catch { return f; } },
    setJSON: (k, v) => { mem[k] = JSON.stringify(v); return true; },
  } };
  sb.document = { addEventListener() {}, hidden: false };
  sb.pwlIsLocked = () => true;
  sb.prevIsLocked = () => true;
  sb.penhAnyAppLocked = () => true;
  sb._plsLocked = true;
  sb.lockActive = true;
  vm.createContext(sb);
  vm.runInContext(read('js/core/keyvault.js'), sb);
  vm.runInContext(read('js/core/hardening.js'), sb);
  const state = sb.pentLockState();
  ok(state.whole === true && state.desktop === true && state.chat === true
    && state.reverse === true && state.app === true && state.guard === false,
    '五锁状态表含整App/桌面/聊天/AI小手机/AI锁应用');
  sb.pentLockGuard.begin('file');
  ok(sb.pentLockState().guard === true, '文件选择守卫开启时五锁后台部分跳过');
  sb.pentLockGuard.returned();
  ok(sb.pentLockState().guard === true, '文件选择返回后短暂守卫防误锁');

  const enhance = read('js/core/enhance.js');
  ok(enhance.includes('window.penhAnyAppLocked') && enhance.includes('pent_applock_'),
    'AI锁应用按话题状态可统一查询');
  ok(enhance.includes("paWorldbook: '世界书（系统应用）'") && enhance.includes("paMemory: '记忆宫殿'"),
    '世界书不可锁、记忆宫殿不可卸载边界保留');

  // ---------- D. 备份 v1/v2/v3/加密/话题隔离 ----------
  const topicBackup = {
    ls: {
      pent_theme: 'pixel',
      'pent_mem3_agentA::room1': JSON.stringify([{ text: '话题1记忆' }]),
      'pent_mem3_agentA::room2': JSON.stringify([{ text: '话题2记忆' }]),
      pent_aiphone_lock_agentA_room1: 'pin-secret',
      pent_memvec_cfg: JSON.stringify({ key: 'SECRET_VEC' }),
    },
    idb: {
      room_agentA_room1: { messages: [{ role: 'user', content: '话题1消息' }] },
      room_agentA_room2: { messages: [{ role: 'user', content: '话题2消息' }] },
      global_settings: { providerConfigs: [{ name: '假渠道', apiKey: 'SECRET_API' }], theme: 'pixel' },
      pent_revphone_agentA_room1: { lock: { pin: '1234', hint: '提示' }, drafts: ['草稿'] },
    },
  };
  for (const v of [1, 2, 3]) {
    const input = JSON.parse(JSON.stringify(topicBackup));
    if (v !== 1) input.v = v;
    if (v === 3) sb.phard.stampBackup(input);
    const mig = sb.phard.migrateBackup(input);
    const text = JSON.stringify(mig.data);
    ok(mig.fromVersion === v && mig.data.v === 3 && mig.data.ls.pent_theme === 'pixel',
      `备份 v${v} 可迁移到 v3`);
    ok(mig.data.idb.room_agentA_room1.messages[0].content === '话题1消息'
      && mig.data.idb.room_agentA_room2.messages[0].content === '话题2消息'
      && mig.data.ls['pent_mem3_agentA::room1'].includes('话题1记忆')
      && mig.data.ls['pent_mem3_agentA::room2'].includes('话题2记忆'),
      `备份 v${v} 聊天/记忆按话题隔离不串`);
    ok(!text.includes('SECRET_API') && !text.includes('SECRET_VEC') && !text.includes('pin-secret')
      && !text.includes('"pin":"1234"'), `备份 v${v} 导入剥 Key 与 AI小手机密码`);
  }
  const stamped = sb.phard.stampBackup(JSON.parse(JSON.stringify(topicBackup)));
  const tampered = JSON.parse(JSON.stringify(stamped));
  tampered.idb.room_agentA_room1.messages[0].content = '被改过';
  let rejected = false;
  try { sb.phard.migrateBackup(tampered); } catch { rejected = true; }
  ok(rejected, 'v3 备份篡改校验和拒绝');

  const plain = sb.phard.stampBackup({ ls: { pent_theme: 'mist' }, idb: { room_a_r: { messages: [{ content: '加密话题' }] } } });
  const envelope = await sb.PKeyVault.encryptBackup(plain, 'fake-password-10.8');
  ok(sb.PKeyVault.isEncryptedBackup(envelope) && !JSON.stringify(envelope).includes('加密话题'),
    '加密备份信封不露明文');
  const decrypted = await sb.PKeyVault.decryptBackup(envelope, 'fake-password-10.8');
  ok(decrypted.ls.pent_theme === 'mist' && decrypted.idb.room_a_r.messages[0].content === '加密话题',
    '加密备份正确密码完整解密');
  let wrongRejected = false;
  try { await sb.PKeyVault.decryptBackup(envelope, 'wrong-password'); } catch { wrongRejected = true; }
  ok(wrongRejected, '加密备份错密码拒绝且不覆盖');
}

// ---------- E. 救急页全量口径 ----------
{
  const rescue = read('assets/rescue.html');
  ok(!/<script src=|<link /.test(rescue), '救急页零外部依赖');
  for (const id of ['pentRescueBtnExport','pentRescueBtnLegacy','pentRescueBtnRestart','pentRescueBtnDiag']) {
    ok(rescue.includes(id), '救急核心按钮 ' + id);
  }
  const cfgMatch = rescue.match(/pent_vue_pilot_cfg[^;]*?(\{[^}]+\})/);
  ok(!!cfgMatch && PAGES.every((p) => cfgMatch[1].includes(p + ':false')),
    '救急切旧版明确关满 29 开关');
}

console.log(`\nFULL-REGRESSION-10.8 ${pass}/${pass + fail}${fail ? ' FAILED' : ' OK'}`);
process.exit(fail ? 1 : 0);
