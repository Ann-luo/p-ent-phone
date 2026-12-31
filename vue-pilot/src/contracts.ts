// ===== 第10.1步 契约类型：只描述既有数据，不改键名/字段含义 =====

/** 备忘录既有结构：pent_memos 数组元素（Vue 页既有数据结构） */
export interface MemoItem {
  t: string;
  d: number;
  pin?: boolean;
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
    /** Vue 宿主页现行内容渲染入口（旧页分发已删除） */
    prSettingsContent?: () => void;
    prMemoryContent?: () => void;
    prWorldbookContent?: () => void;
    prPhotosContent?: () => Promise<void>;
    prFilesContent?: () => Promise<void>;
    prMusicContent?: () => Promise<void>;
    prNotifyContent?: () => void;
    prGamesContent?: () => void;
    prMessagesContent?: () => Promise<void> | void;
    prForumContent?: () => Promise<void> | void;
    prCheckContent?: () => Promise<void> | void;
    prReverseContent?: () => Promise<void> | void;
    prCottageContent?: () => Promise<void> | void;
    prPetContent?: () => Promise<void> | void;
    prSurpriseContent?: () => Promise<void> | void;
    prGroupContent?: () => Promise<void> | void;
    prCardShopContent?: () => Promise<void> | void;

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
    /** Vue 挂载入口（loader 入口检查用，必须是函数） */
    PVueMemoMount?: () => boolean;
    PVueMemo?: { mount: () => boolean; unmount: () => void; version: string };
    PVuePages?: {
      mount: (page: string) => boolean;
      unmount: () => void;
      unmountPage: (page: string) => void;
      version: string;
      pages: string[];
    };
  }
}

export const MEMO_KEY = 'pent_memos';
export const CALC_HIST_KEY = 'pent_calc_hist';
export const CALLS_KEY = 'pent_calls';
export const PLACES_KEY = 'pent_places';
export const ALARMS_KEY = 'pent_alarms';
export const CAL_NOTES_KEY = 'pent_cn';
