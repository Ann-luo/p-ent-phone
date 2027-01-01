import i18nHarness from "./i18n-harness.cjs";
// 知白故障模拟三场景（假数据，不用真 Key）：
// 1 Vue 主界面彻底加载失败，独立救急页仍打开并能导出
// 2 救急备份导出后完整恢复（校验和迁移 + 写入全新存储，逐项对账）
// 3 旧配置不生效且反复挂载不丢不覆盖（商店/备忘数据不变）
import { JSDOM } from '../vue-pilot/node_modules/jsdom/lib/api.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
let pass = 0, fail = 0;
const ok = (c, n) => { c ? pass++ : fail++; console.log((c ? '  ✓ ' : '  ✗ FAIL: ') + n); };
const tick = () => new Promise((r) => setTimeout(r, 30));

// ---------- 场景1：Vue bundle 损坏/加载失败，救急页独立打开 ----------
{
  const dom = new JSDOM('<!DOCTYPE html><body><div id="pdt"></div><div id="pls"></div><div id="paMemoB"></div></body>',
    { url: 'https://localhost/', runScripts: 'dangerously' });
  const { window } = dom; i18nHarness.bind(window);
  let threw = false;
  try { window.eval('throw new Error("bundle corrupted")'); } catch { threw = true; }
  ok(threw && !window.PVuePages, '场景1 Vue主界面加载失败（无PVuePages）');

  const rescue = readFileSync(ROOT + 'assets/rescue.html', 'utf8');
  ok(!/<script src=|<link /.test(rescue), '场景1 救急页零外部依赖');
  const dom2 = new JSDOM(rescue, { url: 'https://localhost/assets/rescue.html', runScripts: 'dangerously' });
  const w2 = dom2.window;
  w2.localStorage.setItem('pent_memos', JSON.stringify([{ t: '救急数据', d: 1 }]));
  let saved = null;
  w2.PentNative = { saveTextFile: (t, name, mime, txt) => { saved = { name, txt }; return true; } };
  // 救急脚本在 jsdom 解析时已运行（localStorage 当时为空），重跑一次刷新状态
  w2.PI18n.setLanguage('zh-CN');
  w2.eval([...rescue.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1]);
  ok(w2.document.getElementById('pentRescueStatus').textContent.includes('数据还在'), '场景1 救急页打开且读到数据');
  w2.document.getElementById('pentRescueBtnExport').click();
  await new Promise((r) => setTimeout(r, 100));
  ok(!!saved && saved.txt.includes('救急数据'), '场景1 主界面崩了救急仍能导出');
}

// ---------- 场景2：救急备份导出 → 全新存储完整恢复 ----------
let exported = null;
{
  const seedLs = {
    pent_memos: JSON.stringify([{ t: '备忘A', d: 1 }, { t: '备忘B', d: 2, pin: true }]),
    pent_removed: JSON.stringify(['paMemo']),
    pent_vue_pilot_cfg: JSON.stringify({ memo: true, store: false }),
    pent_memvec_cfg: JSON.stringify({ key: 'SECRET_VEC', model: 'm' }),
    agent_list: JSON.stringify([{ id: 'a1', name: '配角' }]),
  };
  const seedIdb = {
    room_a1_r1: { messages: [{ role: 'user', content: '你好' }, { role: 'assistant', content: '在的' }] },
    global_settings: { providerConfigs: [{ name: '渠道', apiKey: 'SECRET_API' }], theme: 'matcha' },
  };
  const rescue = readFileSync(ROOT + 'assets/rescue.html', 'utf8');
  const dom = new JSDOM(rescue, { url: 'https://localhost/assets/rescue.html', runScripts: 'dangerously' });
  const w = dom.window;
  for (const [k, v] of Object.entries(seedLs)) w.localStorage.setItem(k, v);
  // 假 IndexedDB：rescue readIdb 走 open→transaction→getAll
  w.indexedDB = { open: () => {
    const req = {};
    setTimeout(() => {
      req.result = {
        objectStoreNames: { contains: () => true },
        transaction: () => ({ objectStore: () => ({ getAll: () => {
          const g = {};
          setTimeout(() => { g.result = Object.entries(seedIdb).map(([key, value]) => ({ key, value })); g.onsuccess(); }, 0);
          return g;
        } }) }),
        close: () => {},
      };
      req.onsuccess();
    }, 0);
    return req;
  } };
  let saved = null;
  w.PentNative = { saveTextFile: (t, name, mime, txt) => { saved = txt; return true; } };
  w.eval([...rescue.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1]);
  w.document.getElementById('pentRescueBtnExport').click();
  await new Promise((r) => setTimeout(r, 150));
  ok(!!saved, '场景2 救急备份导出成功');
  ok(saved && !saved.includes('SECRET_VEC') && !saved.includes('SECRET_API'), '场景2 导出不带Key');
  exported = JSON.parse(saved);

  // 恢复：真 migrateBackup（校验和/剥密钥）→ 写入全新 ls/idb → 逐项对账
  const sb = { console, setTimeout, clearTimeout };
  sb.window = sb; sb.globalThis = sb;
  vm.createContext(sb);
  vm.runInContext(readFileSync(ROOT + 'js/core/hardening.js', 'utf8'), sb);
  const mig = sb.phard.migrateBackup(JSON.parse(saved));
  const newLs = {}, newIdb = {};
  for (const [k, v] of Object.entries(mig.data.ls)) newLs[k] = v;
  for (const [k, v] of Object.entries(mig.data.idb)) newIdb[k] = v;
  ok(newLs.pent_memos === seedLs.pent_memos && newLs.pent_removed === seedLs.pent_removed
     && newLs.agent_list === seedLs.agent_list, '场景2 ls逐项完整恢复');
  ok(JSON.stringify(newIdb.room_a1_r1) === JSON.stringify(seedIdb.room_a1_r1), '场景2 聊天大库完整恢复');
  ok(newIdb.global_settings.theme === 'matcha' && !JSON.stringify(newIdb).includes('SECRET_API'),
     '场景2 设置恢复且Key不回来');
  // 篡改拒绝
  const tampered = JSON.parse(saved); tampered.ls.pent_memos = '[]';
  let rejected = false;
  try { sb.phard.migrateBackup(tampered); } catch { rejected = true; }
  ok(rejected, '场景2 篡改备份校验和拒绝恢复');
}

// ---------- 场景3：旧配置不生效+反复挂载不丢不覆盖 ----------
{
  const dom = new JSDOM('<!DOCTYPE html><body><div id="pdt"></div><div id="pls"></div><div id="paMemoB"></div><div id="paStoreB"></div><div id="paSettingsB"></div><div id="paMemoryB"></div><div id="paWorldbookB"></div><div id="paPhotosB"></div><div id="paFilesB"></div><div id="paMusicB"></div><div id="paNotifyB"></div><div id="paGamesB"></div><div id="paMessagesB"></div><div id="paForumB"></div><div id="paCheckB"></div><div id="paReverseB"></div><div id="paCottageB"></div><div id="paPetB"></div><div id="paSurpriseB"></div><div id="paGroupB"></div><div id="paCardShopB"></div><div id="paCalcB"></div><div id="paDialerB"></div><div id="paGuideB"></div><div id="paWeatherB"></div><div id="paMapsB"></div><div id="paClockB"></div><div id="paCalB"></div><div class="page active" id="pageChat"><div id="messages"><div>旧消息</div></div><textarea id="msgInput">草稿</textarea></div></body>',
    { url: 'https://localhost/', runScripts: 'dangerously' });
  const { window } = dom; i18nHarness.bind(window);
  const mem = {
    pent_memos: JSON.stringify([{ t: '反复切换备忘', d: 1 }]),
    pent_removed: JSON.stringify(['paMemo']),
    pent_vue_pilot_cfg: JSON.stringify({ memo:false, chat:false, desktop:false }),
  };
  window.PStore = { ls: {
    getRaw: (k) => (k in mem ? mem[k] : null),
    setRaw: (k, v) => { mem[k] = String(v); return true; },
    remove: (k) => { delete mem[k]; },
    getJSON: (k, f) => { try { return k in mem ? JSON.parse(mem[k]) : f; } catch { return f; } },
    setJSON: (k, v) => { mem[k] = JSON.stringify(v); return true; },
    keys: () => Object.keys(mem),
  }, idb: { get: async () => undefined, put: async () => {}, delete: async () => {} } };
  window.PAPPS = [{ id: 'paMemo', icon: '<svg></svg>', label: '备忘录' }, { id: 'paSettings', icon: '<svg></svg>', label: '设置' }];
  window.PGAMES = [];
  window.preinstallApp = () => {}; window.premoveConfirm = () => {};
  window.prSettingsContent = () => { window.document.getElementById('pvueSettingsHost').textContent = '设置内容'; };
  window.prMemoryContent = () => { window.document.getElementById('pvueMemoryHost').textContent = '记忆内容'; };
  window.prWorldbookContent = () => { window.document.getElementById('pvueWorldbookHost').textContent = '世界书内容'; };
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
  window.eval(readFileSync(ROOT + 'js/vue/pages-vue.js', 'utf8'));
  const before = JSON.stringify({ m: mem.pent_memos, r: mem.pent_removed });
  for (let round = 0; round < 5; round++) { for (const page of window.PVuePages.pages) { window.PVuePages.mount(page); await tick(); } }
  window.PVuePages.mount('memo'); await tick();
  ok(window.document.getElementById('paMemoB').textContent.includes('反复切换备忘'), '场景3 五轮挂载后备忘还在');
  ok(JSON.stringify({ m: mem.pent_memos, r: mem.pent_removed }) === before, '场景3 数据不丢不覆盖（逐字一致）');
  ok(typeof window.pvuePilotCfg === 'undefined' && typeof window.pvuePilotSet === 'undefined', '场景3 旧开关接口不存在');
  ok(window.document.getElementById('pdt').textContent.includes('桌面图标') && window.document.getElementById('pls').textContent.includes('轻触解锁'), '场景3 App页切换不卸载桌面锁屏shell');
}

// ---------- 场景4：聊天 Vue 宿主收养/放回（草稿/监听/节点不丢） ----------
{
  const dom = new JSDOM('<!DOCTYPE html><body><div class="page active" id="pageChat">' +
    '<div class="chat-header"><span id="chatHeaderName">AI助手</span></div>' +
    '<div id="messages"><div class="msg">旧消息</div></div>' +
    '<div class="chat-input-area"><textarea id="msgInput"></textarea><button id="sendBtn">发送</button></div>' +
    '</div><div id="paMemoB"></div></body>', { url: 'https://localhost/', runScripts: 'dangerously' });
  const { window } = dom; i18nHarness.bind(window);
  const mem = { pent_vue_pilot_cfg: JSON.stringify({}) };
  window.PStore = { ls: {
    getRaw: (k) => (k in mem ? mem[k] : null), setRaw: (k, v) => { mem[k] = String(v); return true; },
    remove: (k) => { delete mem[k]; },
    getJSON: (k, f) => { try { return k in mem ? JSON.parse(mem[k]) : f; } catch { return f; } },
    setJSON: (k, v) => { mem[k] = JSON.stringify(v); return true; }, keys: () => Object.keys(mem),
  }, idb: { get: async () => undefined, put: async () => {}, delete: async () => {} } };
  const inp = window.document.getElementById('msgInput');
  inp.value = '没发出去的草稿';
  let heard = 0; inp.addEventListener('input', () => { heard++; });
  const msgNode = window.document.getElementById('messages');
  window.eval(readFileSync(ROOT + 'js/vue/pages-vue.js', 'utf8'));
  ok(window.PVuePages.pages.includes('chat') && typeof window.pvuePilotCfg === 'undefined', '场景4 聊天页已注册且无旧开关');
  ok(window.PVuePages.mount('chat') === true, '场景4 聊天宿主挂载');
  await tick();
  const host = window.document.getElementById('pvueChatHost');
  ok(!!host && host.contains(inp) && host.contains(msgNode), '场景4 宿主收养原骨架节点');
  ok(inp.value === '没发出去的草稿' && window.document.getElementById('messages') === msgNode, '场景4 草稿与消息节点同一份不重建');
  inp.dispatchEvent(new window.Event('input'));
  ok(heard === 1, '场景4 输入框原监听保留');
  ok(window.PVuePages.mount('chat') === true && window.document.querySelectorAll('#pvueChatHost').length === 1, '场景4 重复挂载幂等不重挂不闪现');
  window.PVuePages.mount('memo'); await tick();
  ok(!!window.document.getElementById('pvueChatHost'), '场景4 开其他App不卸载常驻聊天');
  window.PVuePages.unmountPage('chat'); await tick();
  const page = window.document.getElementById('pageChat');
  ok(!window.document.getElementById('pvueChatHost') && page.contains(inp) && inp.value === '没发出去的草稿', '场景4 宿主卸载节点原样放回草稿不丢');
  inp.dispatchEvent(new window.Event('input'));
  ok(heard === 2, '场景4 放回后监听仍在');
  ok(window.PVuePages.mount('chat') === true && !!window.document.getElementById('pvueChatHost'), '场景4 重新挂载新版收养');
}

console.log(`\nFAULT-SIM ${pass}/${pass + fail}${fail ? ' FAILED' : ' OK'}`);
process.exit(fail ? 1 : 0);
