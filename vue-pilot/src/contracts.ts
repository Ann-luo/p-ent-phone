// ===== 第10.1步 契约类型：只描述既有数据，不改键名/字段含义 =====

/** 备忘录既有结构：pent_memos 数组元素（旧页与 Vue 页共用同一份数据） */
export interface MemoItem {
  t: string;
  d: number;
  pin?: boolean;
}

/** Vue 试点开关：pent_vue_pilot_cfg，新增普通键，旧版备份导入不受影响 */
export interface VuePilotCfg {
  memo: boolean;
  calc: boolean;
  dialer: boolean;
  guide: boolean;
  weather: boolean;
  maps: boolean;
  clock: boolean;
  calendar: boolean;
  settings: boolean;
  store: boolean;
  memory: boolean;
  worldbook: boolean;
  desktop: boolean;
  lockscreen: boolean;
  photos: boolean;
  files: boolean;
  music: boolean;
  notify: boolean;
  games: boolean;
  messages: boolean;
  forum: boolean;
  check: boolean;
  reverse: boolean;
  cottage: boolean;
  pet: boolean;
  surprise: boolean;
  group: boolean;
  cardshop: boolean;
  chat: boolean;
}

export interface AlarmItem { t: string }
export type CalendarNotes = Record<string, string>;
export interface AnniversaryItem { id: string; name: string; date: string; yearly?: boolean }
export interface CalcHistItem { e: string; r: number; t?: number }
export interface CallHistItem { num: string; t?: number; dur?: number }

/** PStore 既有接口（js/core/store.js），Vue 层唯一数据入口 */
export interface PStoreLike {
  ls: {
    getRaw(key: string): string | null;
    setRaw(key: string, value: string): boolean;
    remove(key: string): void;
    getJSON<T>(key: string, fallback: T): T;
    setJSON(key: string, value: unknown): boolean;
    keys(prefix?: string): string[];
  };
  idb: {
    get(key: string): Promise<unknown>;
    put(key: string, value: unknown): Promise<void>;
    delete(key: string): Promise<void>;
  };
}

declare global {
  interface Window {
    PStore?: PStoreLike;
    /** 旧页入口（js/apps/memo.js 保留），开关关/加载失败时回退 */
    prMemoLegacy?: () => void;
    prCalcLegacy?: () => void;
    prDialerLegacy?: () => void;
    prGuideLegacy?: () => void;
    prWeatherLegacy?: () => void;
    prMapsLegacy?: () => void;
    prClockLegacy?: () => void;
    prCalLegacy?: (y?: number, m?: number) => void;
    prSettingsLegacy?: () => void;
    prStoreLegacy?: () => void;
    prMemoryLegacy?: () => void;
    prWorldbookLegacy?: () => void;
    prPhotosLegacy?: () => Promise<void>;
    prFilesLegacy?: () => Promise<void>;
    prMusicLegacy?: () => Promise<void>;
    prNotifyLegacy?: () => void;
    prGamesLegacy?: () => void;
    prMessagesLegacy?: () => Promise<void> | void;
    prForumLegacy?: () => Promise<void> | void;
    prCheckLegacy?: () => Promise<void> | void;
    prReverseLegacy?: () => Promise<void> | void;
    prCottageLegacy?: () => Promise<void> | void;
    prPetLegacy?: () => Promise<void> | void;
    prSurpriseLegacy?: () => Promise<void> | void;
    prGroupLegacy?: () => Promise<void> | void;
    prCardShopLegacy?: () => Promise<void> | void;

    prenderDT?: () => void;
    pdtBindPageDots?: () => void;
    pdtToggleEdit?: () => void;
    pdtCycleTheme?: () => void;
    ppickWP?: () => void;
    __pvueHostPromise?: Promise<unknown>;
    PAPPS?: Array<{id:string;icon:string;label:string}>;
    PGAMES?: Array<{id:string;icon:string;name:string;desc:string}>;
    preinstallApp?: (id:string)=>void;
    premoveConfirm?: (id:string,label:string)=>void;
    _pAlarms?: AlarmItem[];
    _palValid?: (t: string) => string | null;
    _palSave?: () => void;
    _palArm?: (t: string) => void;
    _palCancel?: (t: string) => void;
    _palSync?: () => void;
    _pct?: string;
    _pcSw?: { run: boolean; start: number; elapsed: number; raf: number | null };
    _calY?: number | null;
    _calM?: number | null;
    _calSel?: string | null;
    _calEditing?: boolean;
    pannList?: () => AnniversaryItem[];
    pannSave?: (list: AnniversaryItem[]) => void;
    pannNext?: (item: AnniversaryItem) => { days: number; sinceDays: number; target: Date };
    pannText?: () => string;
    punlockAchievement?: (id: string) => void;
    showToast?: (text: string) => void;
    pwxReal?: () => void;
    pwxClearCache?: () => void;
    pwxCityInput?: () => void;
    pwxCitySaveNow?: () => void;
    pgetWeather?: () => {icon:string;high:number;low:number;type:string;fh:string};
    pmapSearch?: () => void;
    pmapGo?: (q:string) => void;
    pmapSavePlace?: () => void;
    pmapDelPlace?: (i:number) => void;
    pmapOpenExternal?: () => void;
    pcalcEval?: (expr: string) => number;
    pcallStart?: (kind: string) => void;
    pdcall?: () => void;
    popenApp?: (id: string) => void;
    pnotify?: (o: { title: string; text?: string; icon?: string }) => void;
    _pdnum?: string;
    /** Vue 试点挂载入口（loader 入口检查用，必须是函数） */
    PVueMemoMount?: () => boolean;
    PVueMemo?: { mount: () => boolean; unmount: () => void; version: string };
    PVuePages?: {
      mount: (page: string) => boolean;
      unmount: () => void;
      unmountPage: (page: string) => void;
      version: string;
      pages: string[];
    };
    pvuePilotCfg?: () => VuePilotCfg;
    pvuePilotSet?: (patch: Partial<VuePilotCfg>) => void;
  }
}

export const MEMO_KEY = 'pent_memos';
export const CALC_HIST_KEY = 'pent_calc_hist';
export const CALLS_KEY = 'pent_calls';
export const PLACES_KEY = 'pent_places';
export const PILOT_CFG_KEY = 'pent_vue_pilot_cfg';
export const ALARMS_KEY = 'pent_alarms';
export const CAL_NOTES_KEY = 'pent_cn';
