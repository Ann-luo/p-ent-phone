// ===== 第10.6步 分批迁页面（第一批小 App，聊天最后）=====
// 计算器 / 拨号 / 新手小本本：UI、文案、数据键与旧页一致，旧页保留可回退。
// 计算求值、模拟通话、打开 App 等既有逻辑继续走全局函数，不重写。
import { computed, defineComponent, h, onBeforeUnmount, onMounted, onUnmounted, ref } from 'vue';
import {
  calcHistClear,
  calcHistLoad,
  calcHistSave,
  callsClear,
  callsLoad,
  callsSave,
  alarmsLoad,
  alarmsSave,
  calNotesLoad,
  calNotesSave,
} from './adapter';
import { PButton, PCard, PEmpty, PListItem, PSectionTitle } from './components';
import type { AlarmItem, AnniversaryItem, CalcHistItem, CallHistItem } from './contracts';

export const CalcApp = defineComponent({
  name: 'CalcApp',
  setup() {
    const expr = ref('');
    const err = ref(false);
    const hist = ref<CalcHistItem[]>(calcHistLoad());
    const keys = ['C', '⌫', '%', '/', '7', '8', '9', '*', '4', '5', '6', '-', '1', '2', '3', '+', '0', '00', '.', '='];
    const press = (k: string): void => {
      if (k === 'C') { expr.value = ''; err.value = false; }
      else if (k === '⌫') expr.value = expr.value.slice(0, -1);
      else if (k === '=') {
        if (!expr.value) return;
        try {
          if (typeof window.pcalcEval !== 'function') throw new Error('eval missing');
          const r = window.pcalcEval(expr.value);
          hist.value = [{ e: expr.value, r, t: Date.now() }, ...hist.value].slice(0, 30);
          calcHistSave(hist.value);
          expr.value = String(r);
        } catch {
          // 与旧页一致：显示「错误」、表达式清空；下一次按键立刻恢复输入
          expr.value = '';
          err.value = true;
        }
      } else if (expr.value.length < 40) {
        err.value = false;
        expr.value += k;
      }
    };
    return () =>
      h('div', [
        h('div', { class: 'pent-calc-d', id: 'pcd' }, err.value ? PI18n.t("0bc1fb72ae1be5") : expr.value || '0'),
        h(
          'div',
          { class: 'pent-calc-g' },
          keys.map((b) =>
            h(
              'button',
              {
                class: b === '=' ? 'ceq' : '+-*/%'.indexOf(b) >= 0 ? 'cop' : '',
                onClick: () => press(b),
              },
              b,
            ),
          ),
        ),
        hist.value.length
          ? h('div', { style: 'margin-top:16px;font-size:13px;color:var(--ink-soft)' }, PI18n.t("4f4c39444aa770"))
          : null,
        ...hist.value.slice(0, 10).map((x) => {
          const r = Number(x.r);
          return h(
            PListItem,
            {
              onClick: Number.isFinite(r)
                ? () => {
                    expr.value = String(r);
                  }
                : undefined,
            },
            {
              default: () => [
                h('span', { style: 'flex:1;color:var(--ink-soft)' }, String(x.e ?? '')),
                h('b', '= ' + String(x.r ?? '')),
              ],
            },
          );
        }),
        hist.value.length
          ? h(
              PButton,
              {
                style: 'width:100%;margin-top:8px',
                onClick: () => {
                  calcHistClear();
                  hist.value = [];
                },
              },
              { default: () => PI18n.t("17ac4a33178bcc") },
            )
          : null,
      ]);
  },
});

export const DialerApp = defineComponent({
  name: 'DialerApp',
  setup() {
    const num = ref('');
    const hist = ref<CallHistItem[]>(callsLoad());
    const press = (n: string): void => {
      if (num.value.length < 20) num.value += n;
    };
    const call = (): void => {
      if (!num.value) {
        window.pnotify?.({ title: PI18n.t("34d2ffea619139"), icon: '⚠️' });
        return;
      }
      // 模拟通话 overlay 与记录落盘继续走现行 pdcall（同一 pent_calls）
      window._pdnum = num.value;
      if (typeof window.pdcall !== 'function') {
        window.pnotify?.({ title: PI18n.t("fa42195f7cd471"), icon: '⚠️' });
        return;
      }
      window.pdcall();
      // 挂断后旧页会重渲染分发器；这里先同步清空显示
      num.value = '';
    };
    return () =>
      h('div', [
        h('div', { class: 'pent-dial-d', id: 'pdd' }, num.value || PI18n.t("053fbfbe98a669")),
        h(
          'div',
          { class: 'pent-dial-g' },
          ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((n) =>
            h('button', { onClick: () => press(n) }, n),
          ),
        ),
        h(
          'div',
          { style: 'display:flex;justify-content:center;align-items:center;gap:28px;margin-top:16px' },
          [
            h('span', { style: 'width:60px;text-align:center' }),
            h(
              'div',
              {
                style:
                  'width:60px;height:60px;border-radius:50%;background:#34c759;line-height:60px;font-size:28px;cursor:pointer;text-align:center',
                onClick: call,
              },
              '📞',
            ),
            h(
              'div',
              {
                style: 'width:60px;text-align:center;font-size:24px;cursor:pointer;color:var(--ink-soft)',
                onClick: () => {
                  num.value = num.value.slice(0, -1);
                },
              },
              '⌫',
            ),
          ],
        ),
        h('div', { style: 'display:flex;gap:8px;margin-top:18px' }, [
          h(
            PButton,
            { style: 'flex:1;padding:12px', onClick: () => window.pcallStart?.('voice') },
            { default: () => PI18n.t("a646c2bad049cc") },
          ),
          h(
            PButton,
            { style: 'flex:1;padding:12px', onClick: () => window.pcallStart?.('video') },
            { default: () => PI18n.t("76e64f052ab0e0") },
          ),
        ]),
        h(
          'div',
          { style: 'font-size:12px;color:var(--ink-soft);margin-top:6px;text-align:center' },
          PI18n.t("4ab95c7ca9cb54"),
        ),
        hist.value.length
          ? h('div', { style: 'margin-top:20px;font-size:14px;font-weight:600' }, PI18n.t("7f928d3b9d07f3"))
          : null,
        ...hist.value.slice(0, 20).map((c, i) => {
          const clean = String(c.num).replace(/[^0-9*#]/g, '').slice(0, 20);
          const when = Number.isFinite(c.t)
            ? new Date(c.t as number).toLocaleString(PI18n.lang(), {
                month: 'numeric',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })
            : '';
          return h(
            PListItem,
            {
              onClick: () => {
                num.value = clean;
              },
            },
            {
              default: () => [
                h('span', '📞'),
                h('span', { style: 'flex:1' }, String(c.num)),
                h(
                  'span',
                  { style: 'font-size:11px;color:var(--ink-soft)' },
                  when + (Number.isFinite(c.dur) && c.dur ? ' · ' + Math.floor(c.dur) + PI18n.t("9dcdc2b289b9d2") : ''),
                ),
                h(
                  'span',
                  {
                    style: 'color:#c0392b;padding:4px',
                    onClick: (e: MouseEvent) => {
                      e.stopPropagation();
                      hist.value = hist.value.filter((_, j) => j !== i);
                      callsSave(hist.value);
                    },
                  },
                  '✕',
                ),
              ],
            },
          );
        }),
        hist.value.length
          ? h(
              PButton,
              {
                style: 'width:100%;margin-top:10px',
                onClick: () => {
                  callsClear();
                  hist.value = [];
                },
              },
              { default: () => PI18n.t("e188e8a06c8ec7") },
            )
          : null,
      ]);
  },
});

const GUIDE: Array<{ sec?: string; title?: string; body?: string }> = [
  { title: '📌 备注：还有个「帮助」', body: '这个小本本是桌面 App，看熟了可以删掉（统一去「商店」卸载，长按图标不删 App），想看时去「商店」点「📥 下载」就能装回来，删它不影响任何数据。另外「设置 → ❓ 帮助与使用说明」里还有一份更完整的帮助（全部功能、数据上限、导入导出细节都在那），找不到功能先去那翻。' },
  { sec: '🚀 第一次用，照着做' },
  { title: '1️⃣ 解锁进桌面', body: '点锁屏进桌面，左右滑翻页；长按图标进编辑模式可拖动排序、建文件夹；删 App 统一去「商店」卸载（聊天/设置/通知/相机/记忆宫殿/世界书是系统应用删不掉，其余删了都能在商店装回来）。' },
  { title: '2️⃣ 先配模型（最重要）', body: '设置 → AI 模型管理，填你自己的接口：只支持 OpenAI 格式、Claude Messages、Gemini 原生三种，填地址 / Key / 模型名保存。没配也能逛桌面玩本地功能，但 AI 回复等要烧 API 的功能用不了。Key 只存本机，别把含 Key 的备份发给别人。' },
  { title: '3️⃣ 开始聊天', body: '桌面点「聊天」，打开默认最新消息，上滑翻历史。想让它记住重要的事，直接说「记住……」；聊满 100 条它会自动提炼一次长期记忆，记忆宫殿里能看能删。' },
  { sec: '🧭 几个容易搞混的' },
  { title: '角色与话题', body: '一个角色多个话题，每个话题是独立世界：聊天、记忆、朋友圈、日记、AI 小手机都按话题隔离，同位体不串话。' },
  { title: '世界书 / 角色卡', body: '快速开始去「角色卡商店」一键导入预设；有酒馆卡去「世界书」导入 JSON / PNG。世界书导入后记得勾「角色」或「本话题」才加载，重复导入会弹窗提示已有。' },
  { title: '五种锁别搞混', body: '整 App 锁 / 桌面锁屏：真切后台回来才锁；聊天锁：退出聊天就锁；AI 小手机锁：退出它就锁；AI 锁应用：它主动锁别的 App。打开文件选择 / 相机不算切后台，不会弹锁吞导入。' },
  { title: '数据与备份', body: '数据全本地，没有服务器，卸载或清数据就没了：设置 → 数据备份定期导出，换机导入恢复。备份可能含密钥和私人内容，当密码文件保管。' },
  { title: '烧钱提醒', body: '带「模型 / API」字样的按钮会烧你自己的额度，本地 / 免费的不烧；设置里能设 Token 硬预算和各处上下文上限，怕超支先设上限。' },
  { sec: '❓ 常见问题' },
  { title: '导入没反应？', body: '看有没有「已经有了」弹窗（重复导入不建副本），或文件是不是酒馆卡 / 世界书 JSON、PNG。' },
  { title: '世界书不生效？', body: '多半没勾选加载，或条目关键词没在最近 20 条聊天里出现；常驻条目才每次都带。' },
  { title: '页面空白 / 卡住？', body: '切后台再回来或划掉重开，多数会自愈；打开聊天停在最早消息的问题已修，默认最新。' },
  { title: '怎么更新？', body: '设置 → 检查更新，正式版可下载覆盖安装、数据不丢；测试版不走正式更新源。维护看心情，不保证更新；反馈问题前先导出备份，并说清点了什么。' },
];

export const GuideApp = defineComponent({
  name: 'GuideApp',
  setup() {
    return () =>
      h('div', [
        h('div', { style: 'text-align:center;padding:16px 12px 4px;color:var(--ink)' }, [
          h('div', { style: 'font-size:34px' }, '📒'),
          h('div', { style: 'font-size:18px;font-weight:700;margin-top:4px' }, PI18n.t("d8493bb75045be")),
          h(
            'div',
            { style: 'font-size:12px;color:var(--ink-soft);margin-top:4px' },
            PI18n.t("92bbdb9241a2c3"),
          ),
        ]),
        ...GUIDE.map((g) =>
          g.sec
            ? h(PSectionTitle, { text: PI18n.s(g.sec) })
            : h(PCard, null, {
                default: () => [
                  h('div', { style: 'font-weight:700;margin-bottom:4px' }, PI18n.s(g.title || '')),
                  h('div', { style: 'color:var(--ink-soft)' }, PI18n.s(g.body || '')),
                ],
              }),
        ),
        h('div', { style: 'display:flex;gap:8px;margin:12px' }, [
          h(
            PButton,
            { style: 'flex:1', onClick: () => window.popenApp?.('paSettings') },
            { default: () => PI18n.t("fc291914167f30") },
          ),
          h(
            PButton,
            { style: 'flex:1', onClick: () => window.popenApp?.('paCardShop') },
            { default: () => PI18n.t("3d128da74328ae") },
          ),
        ]),
        h('div', { style: 'height:48px' }),
      ]);
  },
});

// ===== 10.6 第二批：天气 / 地图（逻辑复用旧函数，数据同键）=====
import { mapQuery, placesLoad, wxCache, wxCity } from './adapter';
export const WeatherApp = defineComponent({
  name: 'WeatherApp',
  setup() {
    const city = ref(wxCity());
    const cache = wxCache();
    const useCache = !!(cache && (cache.city || '') === city.value);
    const w = !useCache && typeof window.pgetWeather === 'function' ? window.pgetWeather() : null;
    return () => h('div', [
      h('div', { style: 'display:flex;gap:8px;margin-bottom:6px' }, [
        h('input', { id: 'pwxCity', class: 'pent-inp', style: 'flex:1', placeholder: PI18n.t("bf01e671fd414b"), value: city.value,
          onInput: (e: Event) => { city.value = (e.target as HTMLInputElement).value; window.pwxCityInput?.(); },
          onChange: () => window.pwxCitySaveNow?.(), onBlur: () => window.pwxCitySaveNow?.() }),
        h(PButton, { onClick: () => window.pwxReal?.() }, { default: () => PI18n.t("68a7a77222b159") }),
      ]),
      h('div', { id: 'pwxCityTip', style: 'font-size:11px;color:#888;margin:0 2px 8px' },
        city.value ? PI18n.t("14345331e1df9b") + city.value + PI18n.t("ab040fc98f6ea1") : PI18n.t("f339df1066f3b5")),
      useCache && cache ? h('div', { innerHTML: cache.html }) : null,
      useCache && cache ? h('div', { style: 'text-align:center;font-size:11px;color:#888' },
        PI18n.t("5e438e46018f42") + new Date(cache.t).toLocaleString(PI18n.lang()) + (Date.now() - cache.t > 30 * 60 * 1000 ? PI18n.t("bfded57e0de0bf") : '')) : null,
      w ? h('div', { style: 'text-align:center;padding:20px' }, [
        h('div', { style: 'font-size:72px' }, String(w.icon || '')),
        h('div', { style: 'font-size:56px;font-weight:200' }, String(w.high) + '°'),
        h('div', { style: 'color:#aaa;font-size:16px' }, PI18n.s(String(w.type || '')) + PI18n.t("561af83fc9dd05") + String(w.low) + '°'),
      ]) : null,
      w ? h('div', { style: 'display:flex;justify-content:space-around;padding:16px', innerHTML: String(w.fh || '') }) : null,
      w ? h('div', { style: 'text-align:center;font-size:11px;color:#555;margin-top:4px' }, PI18n.t("13312c618ac33d")) : null,
      h(PButton, { style: 'width:calc(100% - 24px);margin:8px 12px 0', onClick: () => window.pwxReal?.() }, { default: () => PI18n.t("5414c37944e8e4") }),
    ]);
  },
});
export const MapsApp = defineComponent({
  name: 'MapsApp',
  setup() {
    const q = ref(mapQuery());
    const saved = ref<string[]>(placesLoad());
    return () => h('div', [
      h('div', { style: 'display:flex;gap:8px;margin-bottom:10px' }, [
        h('input', { id: 'pmapQ', class: 'pent-inp', style: 'flex:1', placeholder: PI18n.t("c89554a2193eed"), value: q.value,
          onInput: (e: Event) => { q.value = (e.target as HTMLInputElement).value; },
          onKeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') window.pmapSearch?.(); } }),
        h(PButton, { onClick: () => window.pmapSearch?.() }, { default: () => PI18n.t("44ce7ae909bbb2") }),
      ]),
      h('div', { style: 'border-radius:18px;overflow:hidden;border:1px solid var(--line);box-shadow:var(--shadow-card)' }, [
        h('iframe', { id: 'pmapFrame', title: PI18n.t("41ab2e0ecbec66"), style: 'width:100%;height:46dvh;border:0;display:block', loading: 'lazy',
          referrerpolicy: 'strict-origin-when-cross-origin', sandbox: 'allow-scripts allow-same-origin allow-popups',
          src: 'https://www.openstreetmap.org/export/embed.html?bbox=113.1%2C22.9%2C113.6%2C23.4&layer=mapnik' }),
      ]),
      h('div', { style: 'display:flex;gap:8px;margin:10px 0' }, [
        h(PButton, { style: 'flex:1', onClick: () => window.pmapOpenExternal?.() }, { default: () => PI18n.t("29ec61c656637e") }),
        h(PButton, { style: 'flex:1', onClick: () => window.pmapSavePlace?.() }, { default: () => PI18n.t("6995ce292d8ff8") }),
      ]),
      h('div', { style: 'font-size:14px;font-weight:600;margin:8px 0' }, PI18n.t("6947d0710ac04b")),
      saved.value.length ? null : h(PEmpty, { icon: '📍', text: PI18n.t("752e6df1e6712c") }),
      ...saved.value.map((p, i) => h(PListItem, { key: p + i, onClick: () => window.pmapGo?.(p) }, { default: () => [
        h('span', '📍'), h('span', { style: 'flex:1' }, p),
        h('span', { style: 'color:#c0392b;padding:4px', onClick: (e: MouseEvent) => { e.stopPropagation(); window.pmapDelPlace?.(i); } }, '✕'),
      ] })),
    ]);
  },
});

// ===== 10.6 第三批：时钟 / 日历（UI 与数据键同旧页，聊天仍最后）=====
function fmtStopwatch(ms: number): string {
  const t = Math.floor(ms / 100);
  let s = Math.floor(t / 10);
  const tenth = t % 10;
  let m = Math.floor(s / 60); s %= 60;
  const hr = Math.floor(m / 60); m %= 60;
  return (hr ? hr + ':' : '') + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + tenth;
}

export const ClockApp = defineComponent({
  name: 'ClockApp',
  setup() {
    const validTabs = ['clk', 'sw', 'tm', 'al'];
    const tab = ref(validTabs.includes(window._pct || '') ? (window._pct as string) : 'clk');
    const now = ref(new Date());
    const swState = window._pcSw || { run: false, start: 0, elapsed: 0, raf: null };
    window._pcSw = swState;
    const swRun = ref(!!swState.run);
    const swElapsed = ref(swState.elapsed || 0);
    const timerInput = ref('');
    const timerLeft = ref('');
    const alarmInput = ref('');
    const alarms = ref<AlarmItem[]>(
      Array.isArray(window._pAlarms) ? window._pAlarms.filter((a) => a && typeof a.t === 'string') : alarmsLoad(),
    );
    window._pAlarms = alarms.value;
    let clockIv: number | null = null;
    let timerIv: number | null = null;
    let swRaf: number | null = null;

    const stopSwRaf = (): void => {
      if (swRaf != null) cancelAnimationFrame(swRaf);
      swRaf = null;
      swState.raf = null;
    };
    const swTick = (): void => {
      if (!swState.run) return;
      swElapsed.value = swState.elapsed + (performance.now() - swState.start);
      swRaf = requestAnimationFrame(swTick);
      swState.raf = swRaf;
    };
    const setTab = (next: string): void => {
      if (tab.value === 'sw' && next !== 'sw') stopSwRaf();
      tab.value = next;
      window._pct = next;
      if (next === 'sw' && swState.run) swTick();
    };
    const startSw = (): void => {
      if (swState.run) return;
      swState.start = performance.now();
      swState.run = true;
      swRun.value = true;
      swTick();
    };
    const pauseSw = (): void => {
      if (!swState.run) return;
      swState.elapsed += performance.now() - swState.start;
      swState.run = false;
      swRun.value = false;
      swElapsed.value = swState.elapsed;
      stopSwRaf();
    };
    const resetSw = (): void => {
      swState.run = false;
      swState.elapsed = 0;
      swRun.value = false;
      swElapsed.value = 0;
      stopSwRaf();
    };
    const startTimer = (): void => {
      let sec = Math.floor(Number(timerInput.value));
      if (!Number.isFinite(sec) || sec <= 0) {
        window.pnotify?.({ title: PI18n.t("1ec66265945bc7"), icon: '⚠️' });
        return;
      }
      sec = Math.min(sec, 86400);
      if (timerIv != null) clearInterval(timerIv);
      const end = Date.now() + sec * 1000;
      const tick = (): void => {
        const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
        timerLeft.value = left + 's';
        if (left <= 0) {
          if (timerIv != null) clearInterval(timerIv);
          timerIv = null;
          window.pnotify?.({ title: PI18n.t("677daed96b013b"), text: PI18n.t("d00b0631b5aca3"), icon: '⏰' });
        }
      };
      tick();
      timerIv = window.setInterval(tick, 200);
    };
    const syncAlarms = (): void => {
      window._pAlarms = alarms.value;
      alarmsSave(alarms.value);
      if (typeof window._palSync === 'function') window._palSync();
    };
    const addAlarm = (): void => {
      let t = alarmInput.value;
      if (typeof window._palValid === 'function') t = window._palValid(t) || '';
      else if (!/^\d{2}:\d{2}$/.test(t)) t = '';
      if (!t) return;
      if (alarms.value.some((a) => a.t === t)) {
        window.pnotify?.({ title: PI18n.t("6d13199c02ec25"), text: t, icon: '⚠️' });
        return;
      }
      if (alarms.value.length >= 10) {
        window.pnotify?.({ title: PI18n.t("8fd37bb3b8eacd"), text: PI18n.t("d272cf878a98b5"), icon: '⚠️' });
        return;
      }
      alarms.value = [...alarms.value, { t }];
      syncAlarms();
      if (typeof window._palSync !== 'function') window._palArm?.(t);
      window.pnotify?.({ title: PI18n.t("6603ba62ff9166"), text: t, icon: '⏰' });
    };
    const deleteAlarm = (index: number): void => {
      const removed = alarms.value[index];
      if (!removed) return;
      alarms.value = alarms.value.filter((_, i) => i !== index);
      syncAlarms();
      if (!alarms.value.some((a) => a.t === removed.t)) window._palCancel?.(removed.t);
      if (typeof window._palSync === 'function') window._palSync();
    };

    onMounted(() => {
      now.value = new Date();
      clockIv = window.setInterval(() => { now.value = new Date(); }, 1000);
      if (tab.value === 'sw' && swState.run) swTick();
    });
    onUnmounted(() => {
      if (clockIv != null) clearInterval(clockIv);
      if (timerIv != null) clearInterval(timerIv);
      stopSwRaf();
    });

    return () => {
      const time = [now.value.getHours(), now.value.getMinutes(), now.value.getSeconds()]
        .map((n) => String(n).padStart(2, '0')).join(':');
      const tabs: Array<[string, string]> = [['clk', '时钟'], ['sw', '秒表'], ['tm', '倒计时'], ['al', '闹钟']];
      let body: unknown = null;
      if (tab.value === 'clk') {
        body = h('div', { style: 'font-size:40px;padding:20px' }, '🕐');
      } else if (tab.value === 'sw') {
        body = h('div', [
          h('div', { style: 'font-size:36px;padding:10px', id: 'pswd' }, fmtStopwatch(swElapsed.value)),
          swRun.value
            ? h(PButton, { id: 'pswpause', onClick: pauseSw }, { default: () => PI18n.t("8d12fc0d4eb260") })
            : h(PButton, { id: 'pswbtn', onClick: startSw }, { default: () => (swElapsed.value ? PI18n.t("7c9691192f1b73") : PI18n.t("d2bb025a2e51c4")) }),
          ' ',
          h(PButton, { id: 'pswreset', onClick: resetSw }, { default: () => PI18n.t("cb5d682bac3d1a") }),
        ]);
      } else if (tab.value === 'tm') {
        body = h('div', [
          h('input', {
            type: 'number', id: 'ptmi', class: 'pent-inp', placeholder: PI18n.t("7e561b2f097288"), min: '1', max: '86400',
            style: 'width:120px;text-align:center;margin-bottom:8px', value: timerInput.value,
            onInput: (e: Event) => { timerInput.value = (e.target as HTMLInputElement).value; },
          }),
          h('br'),
          h(PButton, { id: 'ptmbtn', onClick: startTimer }, { default: () => PI18n.t("d2bb025a2e51c4") }),
          h('div', { style: 'font-size:36px;margin-top:12px', id: 'ptmd' }, timerLeft.value),
        ]);
      } else {
        body = h('div', [
          h('div', { style: 'margin:8px 0' }, [
            h('input', {
              type: 'time', id: 'palt', class: 'pent-inp',
              style: 'width:160px;text-align:center;margin-bottom:8px', value: alarmInput.value,
              onInput: (e: Event) => { alarmInput.value = (e.target as HTMLInputElement).value; },
            }),
            h('br'),
            h(PButton, { id: 'palbtn', onClick: addAlarm }, { default: () => PI18n.t("81166adea7661b") }),
          ]),
          h('div', { style: 'font-size:13px;color:#888;margin-top:8px', id: 'pallist' },
            alarms.value.length
              ? alarms.value.map((a, i) => h('div', { style: 'padding:4px', key: a.t + i }, [
                  '⏰ ' + a.t + ' ',
                  h('span', { style: 'cursor:pointer;color:#ff3b30', onClick: () => deleteAlarm(i) }, '✕'),
                ]))
              : PI18n.t("121e2f0f962939")),
        ]);
      }
      return h('div', [
        h('div', { style: 'font-size:52px;font-weight:200;text-align:center;padding:20px 0 10px;color:#fff', id: 'pclk' }, time),
        h('div', { style: 'display:flex;gap:6px;justify-content:center;padding:0 16px 12px', id: 'pctabs' },
          tabs.map(([key, label]) => h('span', {
            class: 'pctab' + (tab.value === key ? ' active' : ''),
            onClick: () => setTab(key),
          }, PI18n.s(label)))),
        h('div', { id: 'pcc', style: 'text-align:center' }, [body as never]),
      ]);
    };
  },
});

function calKey(y: number, m: number, d: number): string { return y + '-' + (m + 1) + '-' + d; }
function calValidKey(key: string): string | null {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(key || ''));
  if (!match) return null;
  const y = +(match[1] || 0), mo = +(match[2] || 0), d = +(match[3] || 0);
  if (y < 1970 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return y + '-' + mo + '-' + d;
}

export const CalendarApp = defineComponent({
  name: 'CalendarApp',
  setup() {
    const today = new Date();
    const initialSel = calValidKey(window._calSel || '') || calKey(today.getFullYear(), today.getMonth(), today.getDate());
    const [selY = today.getFullYear(), selM = today.getMonth() + 1] = initialSel.split('-').map(Number);
    const year = ref(typeof window._calY === 'number' && Number.isFinite(window._calY) ? window._calY : selY);
    const month = ref(typeof window._calM === 'number' && Number.isFinite(window._calM) ? window._calM : selM - 1);
    const selected = ref(initialSel);
    const editing = ref(!!window._calEditing);
    const notes = ref(calNotesLoad());
    const draft = ref(editing.value ? (notes.value[initialSel] || '') : '');
    const anniversaries = ref<AnniversaryItem[]>(window.pannList ? window.pannList() : []);
    const annName = ref('');
    const annDate = ref('');

    const syncState = (): void => {
      window._calY = year.value;
      window._calM = month.value;
      window._calSel = selected.value;
      window._calEditing = editing.value;
    };
    syncState();
    const moveMonth = (delta: number): void => {
      const next = new Date(year.value, month.value + delta, 1);
      const clamped = new Date(Math.min(2100, Math.max(1970, next.getFullYear())), next.getMonth(), 1);
      year.value = clamped.getFullYear();
      month.value = clamped.getMonth();
      syncState();
    };
    const selectDay = (key: string, edit = false): void => {
      const valid = calValidKey(key);
      if (!valid) return;
      selected.value = valid;
      editing.value = edit;
      draft.value = notes.value[valid] || '';
      const [py = year.value, pm = month.value + 1] = valid.split('-').map(Number);
      year.value = py;
      month.value = pm - 1;
      syncState();
    };
    const goToday = (): void => {
      const n = new Date();
      selected.value = calKey(n.getFullYear(), n.getMonth(), n.getDate());
      year.value = n.getFullYear();
      month.value = n.getMonth();
      editing.value = false;
      syncState();
    };
    const startEdit = (): void => {
      draft.value = notes.value[selected.value] || '';
      editing.value = true;
      syncState();
    };
    const saveNote = (): void => {
      if (!calValidKey(selected.value)) { editing.value = false; syncState(); return; }
      const text = draft.value.trim();
      const next = { ...notes.value };
      if (text) next[selected.value] = text; else delete next[selected.value];
      notes.value = next;
      calNotesSave(next);
      editing.value = false;
      syncState();
      window.pnotify?.({ title: PI18n.t("4cb39bcfdfab99"), text: text || PI18n.t("077a6d37719a0e"), icon: '📅' });
    };
    const deleteNote = (key = selected.value): void => {
      const valid = calValidKey(key);
      if (!valid || !notes.value[valid]) return;
      if (!window.confirm(PI18n.t("b5e1bb61b32e8e") + valid + PI18n.t("2be8ad6365d664") + notes.value[valid] + '」？')) return;
      const next = { ...notes.value };
      delete next[valid];
      notes.value = next;
      calNotesSave(next);
      if (valid === selected.value) editing.value = false;
      syncState();
      window.pnotify?.({ title: PI18n.t("4cb39bcfdfab99"), text: PI18n.t("077a6d37719a0e"), icon: '📅' });
    };
    const addAnniversary = (): void => {
      const name = annName.value.trim().slice(0, 20);
      const date = annDate.value;
      if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        window.showToast?.(PI18n.t("bd6d93f69e3504"));
        return;
      }
      const list = window.pannList ? window.pannList() : [...anniversaries.value];
      list.push({ id: 'ann_' + Date.now().toString(36), name, date, yearly: true });
      window.pannSave?.(list);
      anniversaries.value = window.pannList ? window.pannList() : list;
      annName.value = '';
      annDate.value = '';
      window.punlockAchievement?.('anniversary_set');
      window.showToast?.(PI18n.t("4b378130e927ec") + (window.pannText ? window.pannText() : ''));
    };
    const deleteAnniversary = (id: string): void => {
      const list = (window.pannList ? window.pannList() : anniversaries.value).filter((x) => x.id !== id);
      window.pannSave?.(list);
      anniversaries.value = window.pannList ? window.pannList() : list;
    };
    const monthNotes = computed(() => Object.keys(notes.value)
      .filter((k) => {
        const parts = k.split('-');
        return calValidKey(k) === k && +(parts[0] || 0) === year.value && +(parts[1] || 0) === month.value + 1 && !!notes.value[k];
      })
      .sort((a, b) => (+(a.split('-')[2] || 0)) - (+(b.split('-')[2] || 0))));
    const sortedAnniversaries = computed(() => anniversaries.value
      .map((x) => ({ x, n: window.pannNext ? window.pannNext(x) : { days: 0, sinceDays: 0, target: new Date() } }))
      .sort((a, b) => a.n.days - b.n.days));

    return () => {
      const firstDay = new Date(year.value, month.value, 1).getDay();
      const daysInMonth = new Date(year.value, month.value + 1, 0).getDate();
      const [partY = year.value, partM = month.value + 1, partD = 1] = selected.value.split('-').map(Number);
      const selectedDate = new Date(partY, partM - 1, partD);
      const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][selectedDate.getDay()];
      const selNote = notes.value[selected.value] || '';
      const cells: unknown[] = [];
      for (let i = 0; i < firstDay; i++) cells.push(h('span'));
      for (let d = 1; d <= daysInMonth; d++) {
        const key = calKey(year.value, month.value, d);
        const isToday = today.getFullYear() === year.value && today.getMonth() === month.value && today.getDate() === d;
        const isSel = key === selected.value;
        const note = notes.value[key];
        cells.push(h('span', {
          key,
          onClick: () => selectDay(key),
          style: 'padding:7px 1px 5px;border-radius:10px;cursor:pointer;min-height:44px;box-sizing:border-box;' +
            (isSel ? 'background:var(--accent);color:var(--on-accent,#fff);font-weight:700;'
              : isToday ? 'box-shadow:inset 0 0 0 2px var(--accent);font-weight:700;' : ''),
        }, [
          String(d),
          h('span', {
            style: 'display:block;font-size:9px;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%;color:' +
              (isSel ? 'inherit' : 'var(--accent)'),
          }, note ? '📌 ' + note : '\u00a0'),
        ]));
      }
      let panelBody: unknown;
      if (editing.value) {
        panelBody = h('div', [
          h('textarea', {
            id: 'pcalNoteInp', rows: '3', placeholder: PI18n.t("b211a672fed91f"),
            style: 'width:100%;box-sizing:border-box;padding:11px 12px;border-radius:12px;border:1px solid var(--line);background:var(--cream,#fff);color:var(--ink);font-size:14px;resize:vertical',
            value: draft.value,
            onInput: (e: Event) => { draft.value = (e.target as HTMLTextAreaElement).value; },
          }),
          h('div', { style: 'display:flex;gap:8px;margin-top:10px' }, [
            h(PButton, { style: 'flex:1;padding:12px;font-weight:600', onClick: saveNote }, { default: () => PI18n.t("3281270ea4283e") }),
            h(PButton, {
              style: 'flex:1;padding:12px;background:transparent;box-shadow:none;border:1px solid var(--line);color:var(--ink-soft)',
              onClick: () => { editing.value = false; syncState(); },
            }, { default: () => PI18n.t("2cd0f3be8738a8") }),
          ]),
          h('div', { style: 'font-size:11px;color:var(--ink-soft);margin-top:8px' }, PI18n.t("576777673d70ac")),
        ]);
      } else if (selNote) {
        panelBody = h('div', [
          h('div', { style: 'font-size:15px;line-height:1.6;word-break:break-word;white-space:pre-wrap' }, '📌 ' + selNote),
          h('div', { style: 'display:flex;gap:8px;margin-top:12px' }, [
            h(PButton, { style: 'flex:1;padding:11px', onClick: startEdit }, { default: () => PI18n.t("0ed9861c7c8e3e") }),
            h(PButton, {
              style: 'flex:1;padding:11px;background:transparent;color:#c0392b;box-shadow:none;border:1px solid rgba(192,57,43,.4)',
              onClick: () => deleteNote(),
            }, { default: () => PI18n.t("a6c5bde81d0ffe") }),
          ]),
        ]);
      } else {
        panelBody = h('div', [
          h('div', { style: 'color:var(--ink-soft);font-size:13px;margin-bottom:10px' }, PI18n.t("dd80d1b06cdcbc")),
          h(PButton, { style: 'width:100%;padding:12px;font-weight:600', onClick: startEdit }, { default: () => PI18n.t("79c8ec5ca04ae1") }),
        ]);
      }
      return h('div', [
        h('div', { style: 'display:flex;align-items:center;justify-content:space-between;padding:2px 4px 12px' }, [
          h(PButton, { style: 'min-width:44px', onClick: () => moveMonth(-1) }, { default: () => '◀' }),
          h('span', { style: 'font-size:18px;font-weight:700' }, PI18n.date(new Date(year.value,month.value,1),{year:"numeric",month:"long"})),
          h(PButton, { style: 'min-width:44px', onClick: () => moveMonth(1) }, { default: () => '▶' }),
        ]),
        h('div', { style: 'display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center;font-size:12px;color:var(--ink-soft);padding-bottom:6px' },
          (PI18n.lang()==='en'?['Sun','Mon','Tue','Wed','Thu','Fri','Sat']:['日','一','二','三','四','五','六']).map((d) => h('span', d))),
        h('div', { style: 'display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center' }, cells as never[]),
        h('div', { style: 'margin-top:16px;border:1px solid var(--line);border-radius:14px;padding:14px;background:var(--cream-card)' }, [
          h('div', { style: 'display:flex;align-items:center;gap:8px;margin-bottom:8px' }, [
            h('span', { style: 'font-weight:700;flex:1' }, '📅 ' + PI18n.date(new Date(partY,partM-1,partD),{year:'numeric',month:'short',day:'numeric',weekday:'short'})),
            h(PButton, { onClick: goToday }, { default: () => PI18n.t("8a35684121e4df") }),
          ]),
          partY !== year.value || partM - 1 !== month.value
            ? h('div', { style: 'font-size:12px;color:var(--ink-soft);margin-bottom:8px' }, [
                PI18n.t("cfa842f16c5aa4") + PI18n.date(new Date(partY,partM-1,1),{year:"numeric",month:"long"}),
                h(PButton, {
                  style: 'padding:4px 10px;margin-left:6px',
                  onClick: () => { year.value = partY; month.value = partM - 1; syncState(); },
                }, { default: () => PI18n.t("6148f099d5e2dc") }),
              ])
            : null,
          panelBody as never,
        ]),
        h('div', { style: 'margin-top:18px;font-size:13px;font-weight:600;color:var(--ink-soft)' },
          PI18n.t("7ca88b649c0967") + (monthNotes.value.length ? '（' + monthNotes.value.length + '）' : '')),
        monthNotes.value.length ? null
          : h('div', { style: 'color:var(--ink-soft);font-size:13px;padding:10px 4px' }, PI18n.t("303cb1f2f6fe5b")),
        ...monthNotes.value.map((k) => h(PListItem, {
          key: k,
          style: 'align-items:flex-start' + (k === selected.value ? ';outline:2px solid var(--accent)' : ''),
        }, { default: () => [
          h('span', {
            onClick: () => selectDay(k),
            style: 'cursor:pointer;flex:none;min-width:40px;text-align:center;font-weight:700;color:var(--accent)',
          }, (month.value + 1) + '/' + (+(k.split('-')[2] || 0))),
          h('span', { onClick: () => selectDay(k), style: 'flex:1;cursor:pointer;word-break:break-word' }, notes.value[k]),
          h('span', { onClick: () => selectDay(k, true), style: 'cursor:pointer;padding:2px', title: PI18n.t("051836569928a9") }, '✏️'),
          h('span', { onClick: () => deleteNote(k), style: 'cursor:pointer;color:#c0392b;padding:2px', title: PI18n.t("2f9daa828907b9") }, '🗑️'),
        ] })),
        h('div', { style: 'margin-top:18px;border:1px solid var(--line);border-radius:14px;padding:14px;background:var(--cream-card)' }, [
          h('div', { style: 'font-weight:700;margin-bottom:8px' }, PI18n.t("55536cf26d989e")),
          anniversaries.value.length ? null
            : h('div', { style: 'color:var(--ink-soft);font-size:13px;margin-bottom:10px' },
                PI18n.t("c3b624f2910d4d")),
          ...sortedAnniversaries.value.map(({ x, n }) => h(PListItem, { key: x.id, style: 'align-items:center' }, { default: () => [
            h('span', { style: 'flex:1' }, [
              h('b', x.name),
              h('span', { style: 'color:var(--ink-soft);font-size:12px' },
                ' · ' + x.date + (n.sinceDays > 0 ? PI18n.t("8eac35df1d9f9f") + n.sinceDays + PI18n.t("4ce3054e7c4d02") : '')),
            ]),
            h('span', { style: 'font-weight:700;color:var(--accent)' },
              n.days === 0 ? PI18n.t("cabf613bcbb283") : n.days > 0 ? PI18n.t("1a1f6f3d0815af") + n.days + PI18n.t("4ce3054e7c4d02") : PI18n.t("f9751fcf42d949") + (-n.days) + PI18n.t("4ce3054e7c4d02")),
            h('span', {
              onClick: () => deleteAnniversary(x.id),
              style: 'cursor:pointer;color:#c0392b;padding:2px 6px', title: PI18n.t("2f9daa828907b9"),
            }, '🗑️'),
          ] })),
          h('div', { style: 'display:flex;gap:8px;margin-top:10px;flex-wrap:wrap' }, [
            h('input', {
              id: 'pannName', class: 'pent-inp', placeholder: PI18n.t("3519c566117ea9"), maxlength: '20',
              style: 'flex:1;min-width:110px', value: annName.value,
              onInput: (e: Event) => { annName.value = (e.target as HTMLInputElement).value; },
            }),
            h('input', {
              id: 'pannDate', type: 'date', class: 'pent-inp', style: 'flex:1;min-width:140px', value: annDate.value,
              onInput: (e: Event) => { annDate.value = (e.target as HTMLInputElement).value; },
            }),
            h(PButton, { onClick: addAnniversary }, { default: () => PI18n.t("8741683dc30630") }),
          ]),
          h('div', { style: 'font-size:11px;color:var(--ink-soft);margin-top:6px' },
            PI18n.t("5bdfa1fbb55479")),
        ]),
      ]);
    };
  },
});

// ===== 10.6 第四批：设置/商店；第五批：记忆宫殿/世界书（聊天最后）=====
// 商店真 Vue 重写（同键 pent_removed、同保护名单）；设置/记忆/世界书体量大，
// 先 Vue 宿主接管挂载生命周期，内容渲染复用既有逻辑写入宿主节点，后续逐块拆组件。
export const StoreApp = defineComponent({
  name: 'StoreApp',
  setup() {
    const removed = ref<string[]>([]);
    const load = (): void => {
      try {
        const a = JSON.parse(window.PStore?.ls.getRaw('pent_removed') || '[]') as unknown;
        removed.value = Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string') : [];
      } catch { removed.value = []; }
    };
    onMounted(load);
    const prot = ['phone', 'paStore', 'paSettings', 'paNotify', 'camera', 'paMemory', 'paWorldbook', 'paMcp'];
    const act = (id: string, label: string): void => {
      load();
      if (removed.value.includes(id)) window.preinstallApp?.(id);
      else window.premoveConfirm?.(id, label);
      load();
    };
    const row = (id: string, icon: string, label: string, desc?: string) => {
      const r = removed.value.includes(id);
      const isProt = prot.includes(id);
      return h('div', {
        style: 'display:flex;align-items:center;padding:12px;gap:12px;border-bottom:1px solid rgba(255,255,255,.06);cursor:pointer',
        onClick: () => act(id, label),
      }, [
        // 图标为内置 SVG 字符串（PAPPS/PGAMES 既有数据），与旧页 innerHTML 同口径
        h('span', { class: 'papp-ico', innerHTML: icon }),
        desc
          ? h('div', { style: 'flex:1' }, [h('div', { style: 'font-size:14px;color:var(--ink)' }, PI18n.appLabel(id,label)), h('div', { style: 'font-size:11px;color:#888' }, PI18n.s(desc))])
          : h('span', { style: 'flex:1' }, PI18n.appLabel(id,label)),
        h('span', { style: 'color:' + (r ? '#007aff' : isProt ? '#888' : '#ff3b30') + ';font-size:13px' },
          r ? PI18n.t("7b0abcfe1c79d6") : isProt ? PI18n.t("6c9a895446574f") : PI18n.t("778dfd318b96ca")),
      ]);
    };
    return () => h('div', [
      h('div', { style: 'color:#888;text-align:center;padding:20px' }, [
        '🏪', h('br'), PI18n.t("6d2b71311d6003"), h('br'),
        h('span', { style: 'font-size:12px' }, PI18n.t("99ab88c2de0bb2")),
      ]),
      ...(window.PAPPS || []).filter((a) => !a.id.startsWith('pgame_') && a.id !== 'paCustom' && !a.id.startsWith('pcustom_')).map((a) => row(a.id, a.icon, a.label)),
      (window.PGAMES && window.PGAMES.length)
        ? h('div', { style: 'margin-top:16px;padding-top:12px;border-top:1px solid rgba(255,255,255,.15)' }, [
            h('div', { style: 'font-size:15px;color:#fff;padding:0 12px;margin-bottom:8px' }, PI18n.t("bc01d2ea2915d7")),
            ...window.PGAMES.map((g) => row(g.id, g.icon, g.name, PI18n.s(g.desc))),
          ])
        : null,
      h('div', { style: 'height:60px' }),
    ]);
  },
});

function hostApp(name: string, hostId: string, renderContent: () => unknown, fullHeight = false) {
  return defineComponent({
    name,
    setup() {
      onMounted(() => {
        try { window.__pvueHostPromise = Promise.resolve(renderContent()); }
        catch (e) { window.__pvueHostPromise = Promise.reject(e); }
      });
      return () => h('div', { id: hostId, style: fullHeight ? 'height:100%;min-height:0' : undefined });
    },
  });
}
export const SettingsApp = hostApp('SettingsApp', 'pvueSettingsHost', () => window.prSettingsContent?.());
export const MemoryApp = hostApp('MemoryApp', 'pvueMemoryHost', () => window.prMemoryContent?.());
export const WorldbookApp = hostApp('WorldbookApp', 'pvueWorldbookHost', () => window.prWorldbookContent?.());


// ===== 10.6 第六批：桌面/锁屏宿主 + 相册/文件/音乐/通知/小游戏（聊天最后）=====
// 桌面图标/拖拽/搜索/小组件与锁屏解锁恢复继续走既有逻辑，Vue 接管骨架挂载生命周期；
// 相册/文件/音乐/通知/小游戏为 Vue 宿主 + 既有渲染写入宿主，后续逐块拆组件。
export const DesktopApp = defineComponent({
  name: 'DesktopApp',
  setup() {
    onMounted(() => {
      window.prenderDT?.();
      window.pdtBindPageDots?.();
    });
    return () => [
      h('div', { class: 'pdt-pages', id: 'pdtpages' }, [
        h('div', { class: 'pdt-page', id: 'pdtp1' }),
        h('div', { class: 'pdt-page', id: 'pdtp2' }),
        h('div', { class: 'pdt-page', id: 'pdtp3' }),
        h('div', { class: 'pdt-page', id: 'pdtp4' }),
      ]),
      h('div', { style: 'text-align:center;color:#fff;font-size:10px', id: 'pdtdots' }),
      h('div', { class: 'pdock', id: 'pdock' }),
      h('div', { class: 'pdt-editbar', id: 'pdteditbar', 'aria-hidden': 'true' }, [
        h('span', { id: 'pdteditbtn', onClick: () => window.pdtToggleEdit?.() }, PI18n.t("f3c8ae637954b4")),
        h('span', { onClick: () => window.pdtCycleTheme?.() }, PI18n.t("40aad21f8c8ee4")),
        h('span', { onClick: () => window.ppickWP?.() }, PI18n.t("3be9c02f167aa1")),
        h('span', { onClick: () => (window as any).pblockTray?.() }, PI18n.t("eb7f7f10dc6540")),
      ]),
    ];
  },
});

export const LockscreenApp = defineComponent({
  name: 'LockscreenApp',
  setup() {
    const now = ref(new Date());
    let iv: number | null = null;
    onMounted(() => { iv = window.setInterval(() => { now.value = new Date(); }, 1000); });
    onUnmounted(() => { if (iv != null) clearInterval(iv); });
    return () => {
      const n = now.value;
      const time = String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0');
      const date = PI18n.lang()==='en' ? PI18n.date(n,{month:'long',day:'numeric',weekday:'long'}) : (n.getMonth() + 1) + '月' + n.getDate() + '日 星期' + '日一二三四五六'[n.getDay()];
      return [
        h('div', { class: 'pls-orbit', 'aria-hidden': 'true' }),
        h('div', { class: 'pls-card' }, [
          h('div', { class: 'pls-caps' }, 'P-ENT-PHONE · HOME'),
          h('div', { class: 'pls-date', id: 'plsdate' }, date),
          h('div', { class: 'pls-time', id: 'plstime' }, time),
          h('div', { class: 'pls-rule' }),
          h('div', { class: 'pls-hint' }, PI18n.t("be1dc90aac8051")),
        ]),
        h('button', {
          type: 'button', class: 'pls-rescue',
          style: 'margin-top:22px;padding:9px 20px;border:1px solid rgba(255,255,255,.35);border-radius:16px;background:rgba(0,0,0,.25);color:#fff;font-size:13px;cursor:pointer',
          onClick: (e: MouseEvent) => { e.stopPropagation(); (window as any).pentOpenRescue ? (window as any).pentOpenRescue() : (location.href = 'assets/rescue.html'); },
        }, PI18n.t("9befd807c9d9cb")),
      ];
    };
  },
});

export const PhotosApp = hostApp('PhotosApp', 'pvuePhotosHost', () => window.prPhotosContent?.());
export const FilesApp = hostApp('FilesApp', 'pvueFilesHost', () => window.prFilesContent?.());
export const MusicApp = hostApp('MusicApp', 'pvueMusicHost', () => window.prMusicContent?.());
export const NotifyApp = hostApp('NotifyApp', 'pvueNotifyHost', () => window.prNotifyContent?.());
export const GamesApp = hostApp('GamesApp', 'pvueGamesHost', () => window.prGamesContent?.());

// ===== 10.6 第七批：短信/论坛/查手机/AI小手机/小屋/宠物/惊喜/群聊/角色卡商店（聊天最后）=====
// 复杂页先 Vue 宿主接管挂载生命周期，内容渲染复用既有逻辑写入宿主；
// 内部返回/重渲染走现行内容入口，不反复卸载 Vue，也不改数据键与话题隔离。
export const MessagesApp = hostApp('MessagesApp', 'pvueMessagesHost', () => window.prMessagesContent?.(), true);
export const ForumApp = hostApp('ForumApp', 'pvueForumHost', () => window.prForumContent?.(), true);
export const CheckApp = hostApp('CheckApp', 'pvueCheckHost', () => window.prCheckContent?.(), true);
export const ReverseApp = hostApp('ReverseApp', 'pvueReverseHost', () => window.prReverseContent?.(), true);
export const CottageApp = hostApp('CottageApp', 'pvueCottageHost', () => window.prCottageContent?.());
export const PetApp = hostApp('PetApp', 'pvuePetHost', () => window.prPetContent?.());
export const SurpriseApp = hostApp('SurpriseApp', 'pvueSurpriseHost', () => window.prSurpriseContent?.());
export const GroupApp = hostApp('GroupApp', 'pvueGroupHost', () => window.prGroupContent?.());
export const CardShopApp = hostApp('CardShopApp', 'pvueCardShopHost', () => window.prCardShopContent?.());

// ===== 10.6 第八批：聊天页（最后迁）=====
// 聊天骨架是 index.html 静态 DOM，上面绑了大量一次性监听（输入框/语音/滚动/镜像），
// 不能重建。Vue 宿主「收养」现有节点：appendChild 移动节点保留监听、草稿与状态；
// host display:contents 不改布局；卸载时原样放回 #pageChat。消息渲染/发送/话题隔离
// 全部继续走既有逻辑（renderPageChat/renderMessages/sendMsg），数据键不变。
export const ChatApp = defineComponent({
  name: 'ChatApp',
  setup() {
    let host: HTMLElement | null = null;
    const msgScroll = (): { el: HTMLElement | null; top: number } => {
      const el = document.getElementById('messages');
      return { el, top: el ? el.scrollTop : 0 };
    };
    onMounted(() => {
      const page = document.getElementById('pageChat');
      if (!page || !host) return;
      const { el, top } = msgScroll();
      Array.from(page.childNodes).forEach((n) => {
        if (n !== host && !(n instanceof Element && n.id === 'pvueChatMount')) host!.appendChild(n);
      });
      if (el && top) el.scrollTop = top;
      page.classList.add('pvue-chat-hosted');
    });
    onBeforeUnmount(() => {
      const page = document.getElementById('pageChat');
      if (!page || !host) return;
      const { el, top } = msgScroll();
      const anchor = host.parentElement;
      Array.from(host.childNodes).forEach((n) => page.insertBefore(n, anchor));
      if (el && top) el.scrollTop = top;
      page.classList.remove('pvue-chat-hosted');
    });
    return () => h('div', {
      id: 'pvueChatHost',
      style: 'display:contents',
      ref: (el: unknown) => { host = el as HTMLElement; },
    });
  },
});
