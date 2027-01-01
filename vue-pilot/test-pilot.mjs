import i18nHarness from "../tests/i18n-harness.cjs";
// Vue 试点页假 DOM 实测（jsdom + 假数据，不用真 Key）：挂载/新增/搜索/置顶/删除/XSS/切旧版
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';

const dom = new JSDOM('<!DOCTYPE html><body><div id="pdt"></div><div id="pls"></div><div id="paMemoB"></div><div id="paCalcB"></div><div id="paDialerB"></div><div id="paGuideB"></div><div id="paClockB"></div><div id="paCalB"></div><div id="paPhotosB"></div><div id="paFilesB"></div><div id="paMusicB"></div><div id="paNotifyB"></div><div id="paGamesB"></div><div id="paMessagesB"></div><div id="paForumB"></div><div id="paCheckB"></div><div id="paReverseB"></div><div id="paCottageB"></div><div id="paPetB"></div><div id="paSurpriseB"></div><div id="paGroupB"></div><div id="paCardShopB"></div></body>', {
  url: 'https://localhost/',
  runScripts: 'dangerously',
});
const { window } = dom; i18nHarness.bind(window);
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ FAIL: ' + n); } };

// 假 PStore（同真机接口，数据同键 pent_memos）
const mem = { pent_memos: JSON.stringify([{ t: '买牛奶', d: 1000 }, { t: '<img src=x onerror=alert(1)>', d: 2000 }]) };
window.PStore = {
  ls: {
    getRaw: (k) => (k in mem ? mem[k] : null),
    setRaw: (k, v) => { mem[k] = String(v); return true; },
    remove: (k) => { delete mem[k]; },
    getJSON: (k, fb) => { try { return k in mem ? JSON.parse(mem[k]) : fb; } catch { return fb; } },
    setJSON: (k, v) => { mem[k] = JSON.stringify(v); return true; },
    keys: () => Object.keys(mem),
  },
  idb: { get: async () => undefined, put: async () => {}, delete: async () => {} },
};
mem.pent_calc_hist = JSON.stringify([{ e: '1+2', r: 3, t: 1000 }]);
mem.pent_calls = JSON.stringify([{ num: '10086', t: 1000, dur: 65 }]);
window.pcalcEval = (e) => Function('return (' + e + ')')();
window.pnotify = () => {};
window.popenApp = () => {};
let legacy = 0;
window.prMemoContent = () => { legacy++; };
window.prompt = () => '改过的备忘';
window.prenderDT = () => { const e = window.document.getElementById('pdtp1'); if (e) e.textContent = '桌面图标'; };
window.pdtBindPageDots = () => {};
window.prPhotosContent = async () => { window.document.getElementById('pvuePhotosHost').textContent = '相册内容'; };
window.prFilesContent = async () => { window.document.getElementById('pvueFilesHost').textContent = '文件内容'; };
window.prMusicContent = async () => { window.document.getElementById('pvueMusicHost').textContent = '音乐内容'; };
window.prNotifyContent = () => { window.document.getElementById('pvueNotifyHost').textContent = '通知内容'; };
window.prGamesContent = () => { window.document.getElementById('pvueGamesHost').textContent = '小游戏内容'; };

window.prMessagesContent = () => { window.document.getElementById('pvueMessagesHost').textContent = '短信内容'; };
window.prForumContent = () => { window.document.getElementById('pvueForumHost').textContent = '论坛内容'; };
window.prCheckContent = () => { window.document.getElementById('pvueCheckHost').textContent = '查手机内容'; };
window.prReverseContent = () => { window.document.getElementById('pvueReverseHost').textContent = 'AI小手机内容'; };
window.prCottageContent = () => { window.document.getElementById('pvueCottageHost').textContent = '小屋内容'; };
window.prPetContent = () => { window.document.getElementById('pvuePetHost').textContent = '宠物内容'; };
window.prSurpriseContent = () => { window.document.getElementById('pvueSurpriseHost').textContent = '惊喜内容'; };
window.prGroupContent = () => { window.document.getElementById('pvueGroupHost').textContent = '群聊内容'; };
window.prCardShopContent = () => { window.document.getElementById('pvueCardShopHost').textContent = '角色卡商店内容'; };
window.eval(readFileSync(new URL('../js/vue/pages-vue.js', import.meta.url), 'utf8'));
ok(typeof window.PVueMemoMount === 'function', 'bundle 入口 PVueMemoMount');
ok(window.PVueMemo.mount() === true, '挂载成功');
await new Promise((r) => setTimeout(r, 30));
const body = window.document.getElementById('paMemoB');
ok(body.textContent.includes('买牛奶'), '旧数据渲染');
ok(!body.querySelector('img'), 'XSS 文本不执行（无 img 节点）');
ok(body.textContent.includes('<img'), 'XSS 原文按文本显示');

// 新增
const inp = window.document.getElementById('pmemoInp');
inp.value = '新备忘一条';
inp.dispatchEvent(new window.Event('input', { bubbles: true }));
[...body.querySelectorAll('button')].find((b) => b.textContent === '保存').click();
await new Promise((r) => setTimeout(r, 30));
ok(JSON.parse(mem.pent_memos)[0].t === '新备忘一条', '新增落盘同键同结构');
ok(body.textContent.includes('新备忘一条'), '新增上屏');

// 搜索
const search = window.document.getElementById('pmemoSearch');
search.value = '牛奶';
search.dispatchEvent(new window.Event('input', { bubbles: true }));
await new Promise((r) => setTimeout(r, 30));
ok(body.textContent.includes('买牛奶') && !body.textContent.includes('新备忘一条'), '搜索过滤');
search.value = '';
search.dispatchEvent(new window.Event('input', { bubbles: true }));
await new Promise((r) => setTimeout(r, 30));

// 置顶（点第一条的 📍）
const pin = [...body.querySelectorAll('.list-item span')].find((s) => s.textContent === '📍');
pin.click();
await new Promise((r) => setTimeout(r, 30));
ok(JSON.parse(mem.pent_memos).some((m) => m.pin === true), '置顶落盘');

// 编辑（点文本，prompt 假返回）
[...body.querySelectorAll('.list-item span')].find((s) => s.textContent === '买牛奶').click();
await new Promise((r) => setTimeout(r, 30));
ok(JSON.parse(mem.pent_memos).some((m) => m.t === '改过的备忘'), '编辑落盘');

// 删除
const before = JSON.parse(mem.pent_memos).length;
[...body.querySelectorAll('.list-item span')].find((s) => s.textContent === '✕').click();
await new Promise((r) => setTimeout(r, 30));
ok(JSON.parse(mem.pent_memos).length === before - 1, '删除落盘');

// 页面底部返回旧版入口已下架(只留设置开关双向切)
ok(![...body.querySelectorAll('button')].some((b) => b.textContent.includes('切回旧版')), '备忘录无页面返回旧版入口');


// ── 10.6 计算器 ──
ok(window.PVuePages && window.PVuePages.pages.includes('calc'), 'PVuePages含calc');
ok(window.PVuePages.mount('calc') === true, '计算器挂载');
await new Promise((r) => setTimeout(r, 30));
const calcEl = window.document.getElementById('paCalcB');
ok(calcEl.textContent.includes('1+2') && calcEl.textContent.includes('= 3'), '计算器旧历史渲染');
for (const k of ['7', '*', '6', '=']) {
  [...calcEl.querySelectorAll('button')].find((b) => b.textContent === k).click();
  await new Promise((r) => setTimeout(r, 10));
}
ok(JSON.parse(mem.pent_calc_hist)[0].r === 42, '计算器7*6落盘同键');
ok(calcEl.textContent.includes('42'), '计算器结果上屏');
// ── 10.6 拨号 ──
ok(window.PVuePages.mount('dialer') === true, '拨号挂载');
await new Promise((r) => setTimeout(r, 30));
const dialEl = window.document.getElementById('paDialerB');
ok(dialEl.textContent.includes('10086'), '拨号旧通话记录渲染');
[...dialEl.querySelectorAll('button')].find((b) => b.textContent === '5').click();
await new Promise((r) => setTimeout(r, 10));
ok(dialEl.textContent.includes('5'), '拨号按键上屏');
// ── 10.6 小本本 ──
ok(window.PVuePages.mount('guide') === true, '小本本挂载');
await new Promise((r) => setTimeout(r, 30));
const guideEl = window.document.getElementById('paGuideB');
ok(guideEl.textContent.includes('新手小本本') && guideEl.textContent.includes('先配模型'), '小本本内容渲染');
ok(![...guideEl.querySelectorAll('button')].some((b) => b.textContent.includes('切回旧版')), '小本本无页面返回旧版入口');
// ── 10.6第三批 时钟 ──
mem.pent_alarms = JSON.stringify([{ t: '07:30', on: true }]);
ok(window.PVuePages.pages.includes('clock') && window.PVuePages.pages.includes('calendar'), 'PVuePages含clock/calendar');
ok(window.PVuePages.mount('clock') === true, '时钟挂载');
await new Promise((r) => setTimeout(r, 30));
const clockEl = window.document.getElementById('paClockB');
ok(!!window.document.getElementById('pclk'), '时钟时间渲染');
[...clockEl.querySelectorAll('#pctabs span')].find((s) => s.textContent.includes('闹钟')).click();
await new Promise((r) => setTimeout(r, 30));
ok(clockEl.textContent.includes('07:30'), '闹钟旧数据渲染');
const alt = window.document.getElementById('palt'); alt.value = '08:00';
alt.dispatchEvent(new window.Event('input', { bubbles: true }));
window.document.getElementById('palbtn').click();
await new Promise((r) => setTimeout(r, 30));
ok(JSON.parse(mem.pent_alarms).some((a) => a.t === '08:00'), '新增闹钟落盘同键');
ok(![...clockEl.querySelectorAll('button')].some((b) => b.textContent.includes('切回旧版')), '时钟无页面返回旧版入口');
// ── 10.6第三批 日历 ──
const _now = new Date();
const _key = _now.getFullYear() + '-' + (_now.getMonth() + 1) + '-' + _now.getDate();
mem.pent_cn = JSON.stringify({ [_key]: '<b>开会</b>' });
window.pannList = () => []; window.pannSave = () => {}; window.pannNext = () => null; window.pannText = () => '';
window._calSel = _key; window._calEditing = true;
ok(window.PVuePages.mount('calendar') === true, '日历挂载');
await new Promise((r) => setTimeout(r, 30));
const calEl = window.document.getElementById('paCalB');
ok(calEl.textContent.includes('开会') && !calEl.querySelector('b'), '日历备注渲染且XSS不执行');
const ta = calEl.querySelector('textarea');
ok(ta && ta.value === '<b>开会</b>', '旧版编辑态切入草稿不丢');
ok(![...calEl.querySelectorAll('button')].some((b) => b.textContent.includes('切回旧版')), '日历无页面返回旧版入口');
// ── 10.6第六批 桌面/锁屏/小App宿主 ──
ok(window.PVuePages.pages.includes('desktop') && window.PVuePages.pages.includes('lockscreen'), 'PVuePages含desktop/lockscreen');
ok(window.PVuePages.mount('desktop') === true, '桌面宿主挂载');
await new Promise((r) => setTimeout(r, 30));
ok(window.document.getElementById('pdt').textContent.includes('桌面图标'), '桌面旧渲染写入Vue骨架');
ok(window.PVuePages.mount('lockscreen') === true, '锁屏宿主挂载');
await new Promise((r) => setTimeout(r, 30));
ok(window.document.getElementById('pls').textContent.includes('轻触解锁') && window.document.getElementById('pls').textContent.includes('救急页'), '锁屏时间/解锁/救急入口渲染');
for (const [page, text] of [['photos','相册内容'],['files','文件内容'],['music','音乐内容'],['notify','通知内容'],['games','小游戏内容']]) {
  ok(window.PVuePages.mount(page) === true, page + '宿主挂载');
  await new Promise((r) => setTimeout(r, 30));
  ok(window.document.body.textContent.includes(text), page + '内容渲染');
}
ok(window.document.getElementById('pdt').textContent.includes('桌面图标') && window.document.getElementById('pls').textContent.includes('轻触解锁'), 'App页切换不卸载桌面锁屏shell');
// ── 10.6第七批 剩余非聊天页宿主（聊天最后）──
for (const [page, text] of [['messages','短信内容'],['forum','论坛内容'],['check','查手机内容'],['reverse','AI小手机内容'],['cottage','小屋内容'],['pet','宠物内容'],['surprise','惊喜内容'],['group','群聊内容'],['cardshop','角色卡商店内容']]) {
  ok(window.PVuePages.pages.includes(page), 'PVuePages含' + page);
  ok(window.PVuePages.mount(page) === true, page + '宿主挂载');
  await new Promise((r) => setTimeout(r, 30));
  ok(window.document.body.textContent.includes(text), page + '内容渲染');
}
for (const host of ['pvueMessagesHost','pvueForumHost','pvueCheckHost','pvueReverseHost']) {
  window.PVuePages.mount(host.replace('pvue','').replace('Host','').toLowerCase());
  await new Promise((r) => setTimeout(r, 20));
  ok(window.document.getElementById(host).style.height === '100%', host + '全高宿主');
}
// 内部 Content 重渲染不卸载 Vue 宿主
window.PVuePages.mount('messages');
await new Promise((r) => setTimeout(r, 20));
window.prMessagesContent();
ok(!!window.document.getElementById('pvueMessagesHost'), '内部重渲染保留Vue宿主');
ok(window.PVuePages.pages.includes('chat') && window.PVuePages.pages.length===29, '聊天已迁二十九页全迁');
window.PVuePages.unmountPage('desktop');
await new Promise((r) => setTimeout(r, 10));
ok(!window.document.getElementById('pdt').textContent.includes('桌面图标'), '桌面可单独卸载回旧版');
console.log(`VUE PILOT ${pass}/${pass + fail} ${fail ? 'FAILED' : 'OK'}`);
process.exit(fail ? 1 : 0);
