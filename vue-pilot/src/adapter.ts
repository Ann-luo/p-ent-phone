// ===== 第10.3步 状态/数据适配层：只经 PStore 读写，不碰 localStorage =====
import { reactive } from 'vue';
import {
  ALARMS_KEY,
  CALC_HIST_KEY,
  CAL_NOTES_KEY,
  CALLS_KEY,
  MEMO_KEY,
  PILOT_CFG_KEY,
  PLACES_KEY,
  type AlarmItem,
  type CalendarNotes,
  type CalcHistItem,
  type CallHistItem,
  type MemoItem,
  type VuePilotCfg,
} from './contracts';

function store() {
  const s = window.PStore;
  if (!s) throw new Error('PStore 未就绪');
  return s;
}

export function pilotCfg(): VuePilotCfg {
  try {
    const c = store().ls.getJSON<Partial<VuePilotCfg>>(PILOT_CFG_KEY, {});
    return {
      memo: !c || c.memo !== false,
      calc: !c || c.calc !== false,
      dialer: !c || c.dialer !== false,
      guide: !c || c.guide !== false,
      weather: !c || c.weather !== false,
      maps: !c || c.maps !== false,
      clock: !c || c.clock !== false,
      calendar: !c || c.calendar !== false,
      settings: !c || c.settings !== false,
      store: !c || c.store !== false,
      memory: !c || c.memory !== false,
      worldbook: !c || c.worldbook !== false,
      desktop: !c || c.desktop !== false,
      lockscreen: !c || c.lockscreen !== false,
      photos: !c || c.photos !== false,
      files: !c || c.files !== false,
      music: !c || c.music !== false,
      notify: !c || c.notify !== false,
      games: !c || c.games !== false,
      messages: !c || c.messages !== false,
      forum: !c || c.forum !== false,
      check: !c || c.check !== false,
      reverse: !c || c.reverse !== false,
      cottage: !c || c.cottage !== false,
      pet: !c || c.pet !== false,
      surprise: !c || c.surprise !== false,
      group: !c || c.group !== false,
      cardshop: !c || c.cardshop !== false,
      chat: !c || c.chat !== false,
    };
  } catch {
    return { memo: true, calc: true, dialer: true, guide: true, weather: true, maps: true, clock: true, calendar: true, settings: true, store: true, memory: true, worldbook: true, desktop: true, lockscreen: true, photos: true, files: true, music: true, notify: true, games: true, messages: true, forum: true, check: true, reverse: true, cottage: true, pet: true, surprise: true, group: true, cardshop: true, chat: true };
  }
}

export function pilotSet(patch: Partial<VuePilotCfg>): void {
  try {
    store().ls.setJSON(PILOT_CFG_KEY, { ...pilotCfg(), ...patch });
  } catch {
    /* 配置写失败不影响数据，旧页仍可进 */
  }
}

/** 备忘录状态仓库：与旧页同一键、同一结构，保存走 PStore（双写影子照常） */
export const memoState = reactive<{ items: MemoItem[]; query: string }>({
  items: [],
  query: '',
});

export function memoLoad(): void {
  try {
    const a = store().ls.getJSON<unknown>(MEMO_KEY, []);
    memoState.items = Array.isArray(a)
      ? a.filter(
          (m): m is MemoItem =>
            !!m && typeof m === 'object' && typeof (m as MemoItem).t === 'string',
        )
      : [];
  } catch {
    memoState.items = [];
  }
}

function memoSave(): void {
  // 落盘用普通对象数组，与旧页 pmemoSave 完全一致
  store().ls.setJSON(
    MEMO_KEY,
    memoState.items.map((m) => {
      const o: MemoItem = { t: m.t, d: m.d };
      if (m.pin) o.pin = true;
      return o;
    }),
  );
}

export function memoAdd(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  memoState.items.unshift({ t, d: Date.now() });
  memoSave();
  return true;
}

export function memoRemove(index: number): void {
  if (index < 0 || index >= memoState.items.length) return;
  memoState.items.splice(index, 1);
  memoSave();
}

export function memoTogglePin(index: number): void {
  const m = memoState.items[index];
  if (!m) return;
  m.pin = !m.pin;
  memoSave();
}

export function memoEdit(index: number): void {
  const m = memoState.items[index];
  if (!m) return;
  const v = window.prompt('编辑备忘录：', m.t);
  if (v === null) return;
  if (v.trim()) {
    m.t = v.trim();
    m.d = Date.now();
    memoSave();
  }
}


/** 计算器历史：与旧页同一键 pent_calc_hist、同一结构 */
export function calcHistLoad(): CalcHistItem[] {
  try {
    const a = store().ls.getJSON<unknown>(CALC_HIST_KEY, []);
    return Array.isArray(a)
      ? a.filter((x): x is CalcHistItem => !!x && typeof x === 'object')
      : [];
  } catch {
    return [];
  }
}
export function calcHistSave(items: CalcHistItem[]): void {
  store().ls.setJSON(CALC_HIST_KEY, items.slice(0, 30));
}
export function calcHistClear(): void {
  store().ls.remove(CALC_HIST_KEY);
}

/** 通话记录：与旧页同一键 pent_calls、同一结构 */
export function callsLoad(): CallHistItem[] {
  try {
    const a = store().ls.getJSON<unknown>(CALLS_KEY, []);
    return Array.isArray(a)
      ? a.filter(
          (c): c is CallHistItem =>
            !!c && typeof c === 'object' && (c as CallHistItem).num != null,
        )
      : [];
  } catch {
    return [];
  }
}
export function callsSave(items: CallHistItem[]): void {
  store().ls.setJSON(CALLS_KEY, items.slice(0, 50));
}
export function callsClear(): void {
  store().ls.remove(CALLS_KEY);
}

/** 天气/地图：与旧页同键 pent_wx_city/pent_wx_cache/pent_places/pent_map_q */
export function wxCity(): string { try { return store().ls.getRaw('pent_wx_city') || ''; } catch { return ''; } }
export function wxCache(): { html: string; t: number; city?: string } | null {
  try { const c = store().ls.getJSON<any>('pent_wx_cache', null);
    return c && c.v === 2 && typeof c.html === 'string' && isFinite(c.t) ? c : null; } catch { return null; }
}
export function placesLoad(): string[] {
  try { const a = store().ls.getJSON<unknown>(PLACES_KEY, []);
    return Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string') : []; } catch { return []; }
}
export function mapQuery(): string { try { return store().ls.getRaw('pent_map_q') || '广州'; } catch { return '广州'; } }


/** 时钟闹钟：与旧页同键 pent_alarms、同结构 [{t:'HH:MM'}] */
export function alarmsLoad(): AlarmItem[] {
  try {
    const a = store().ls.getJSON<unknown>(ALARMS_KEY, []);
    return Array.isArray(a)
      ? a.filter((x): x is AlarmItem => !!x && typeof x === 'object' && typeof (x as AlarmItem).t === 'string')
      : [];
  } catch { return []; }
}
export function alarmsSave(items: AlarmItem[]): void {
  store().ls.setJSON(ALARMS_KEY, items.slice(0, 10));
}

/** 日历备注：与旧页同键 pent_cn、同结构 {'Y-M-D': 文本} */
export function calNotesLoad(): CalendarNotes {
  try {
    const a = store().ls.getJSON<unknown>(CAL_NOTES_KEY, {});
    if (!a || typeof a !== 'object' || Array.isArray(a)) return {};
    const out: CalendarNotes = {};
    Object.keys(a as Record<string, unknown>).forEach((k) => {
      const v = (a as Record<string, unknown>)[k];
      if (typeof v === 'string') out[k] = v;
    });
    return out;
  } catch { return {}; }
}
export function calNotesSave(notes: CalendarNotes): void {
  store().ls.setJSON(CAL_NOTES_KEY, notes);
}
