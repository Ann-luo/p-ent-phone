// Vue 入口：挂载到既有容器，失败返回 false 由旧页兜底。
// 桌面/锁屏是常驻 shell，独立实例；App 页共用单实例槽，互不卸载 shell。
import { createApp, type App, type Component } from 'vue';
import { MemoApp } from './MemoApp';
import {
  CalcApp, CalendarApp, CardShopApp, CheckApp, ClockApp, CottageApp, DesktopApp, DialerApp,
  FilesApp, ForumApp, GamesApp, GroupApp, GuideApp, LockscreenApp, MapsApp, MemoryApp,
  MessagesApp, MusicApp, NotifyApp, PetApp, PhotosApp, ReverseApp, SettingsApp, StoreApp,
  ChatApp, SurpriseApp, WeatherApp, WorldbookApp,
} from './PagesApp';
import { memoLoad, pilotCfg, pilotSet } from './adapter';

const PAGES: Record<string, { el: string; comp: Component }> = {
  memo: { el: 'paMemoB', comp: MemoApp },
  calc: { el: 'paCalcB', comp: CalcApp },
  dialer: { el: 'paDialerB', comp: DialerApp },
  guide: { el: 'paGuideB', comp: GuideApp },
  weather: { el: 'paWeatherB', comp: WeatherApp },
  maps: { el: 'paMapsB', comp: MapsApp },
  clock: { el: 'paClockB', comp: ClockApp },
  calendar: { el: 'paCalB', comp: CalendarApp },
  settings: { el: 'paSettingsB', comp: SettingsApp },
  store: { el: 'paStoreB', comp: StoreApp },
  memory: { el: 'paMemoryB', comp: MemoryApp },
  worldbook: { el: 'paWorldbookB', comp: WorldbookApp },
  desktop: { el: 'pdt', comp: DesktopApp },
  lockscreen: { el: 'pls', comp: LockscreenApp },
  photos: { el: 'paPhotosB', comp: PhotosApp },
  files: { el: 'paFilesB', comp: FilesApp },
  music: { el: 'paMusicB', comp: MusicApp },
  notify: { el: 'paNotifyB', comp: NotifyApp },
  games: { el: 'paGamesB', comp: GamesApp },
  messages: { el: 'paMessagesB', comp: MessagesApp },
  forum: { el: 'paForumB', comp: ForumApp },
  check: { el: 'paCheckB', comp: CheckApp },
  reverse: { el: 'paReverseB', comp: ReverseApp },
  cottage: { el: 'paCottageB', comp: CottageApp },
  pet: { el: 'paPetB', comp: PetApp },
  surprise: { el: 'paSurpriseB', comp: SurpriseApp },
  group: { el: 'paGroupB', comp: GroupApp },
  cardshop: { el: 'paCardShopB', comp: CardShopApp },
  chat: { el: 'pageChat', comp: ChatApp },
};

// chat 同为常驻：开其他 App 不卸载，草稿/滚动/锁屏恢复原页都不受影响
const SHELL_PAGES = new Set(['desktop', 'lockscreen', 'chat']);
const shellApps = new Map<string, App<Element>>();
let appPage: App<Element> | null = null;
let appPageName = '';

function unmountPage(page: string): void {
  try {
    if (SHELL_PAGES.has(page)) {
      shellApps.get(page)?.unmount(); // chat 的 onBeforeUnmount 会把节点原样放回
      shellApps.delete(page);
      if (page === 'chat') document.getElementById('pvueChatMount')?.remove();
    } else if (appPage && appPageName === page) {
      appPage.unmount();
      appPage = null;
      appPageName = '';
    }
  } catch {
    /* 卸载失败不挡旧页 */
  }
}

function mountPage(page: string): boolean {
  const def = PAGES[page];
  if (!def) return false;
  const el = document.getElementById(def.el);
  if (!el) return false;
  // 聊天常驻且幂等：已挂载直接返回，不重挂、不闪现、不丢草稿
  if (page === 'chat' && shellApps.has('chat')) return true;
  try {
    if (SHELL_PAGES.has(page)) {
      shellApps.get(page)?.unmount();
      shellApps.delete(page);
    } else if (appPage) {
      appPage.unmount();
      appPage = null;
      appPageName = '';
    }
    if (page === 'chat') {
      // 不清 #pageChat：Vue 挂到独立容器，组件再收养现有骨架节点
      document.getElementById('pvueChatMount')?.remove();
      const mountEl = document.createElement('div');
      mountEl.id = 'pvueChatMount';
      mountEl.style.display = 'contents';
      el.appendChild(mountEl);
      const instance = createApp(def.comp);
      instance.mount(mountEl);
      shellApps.set(page, instance);
      return true;
    }
    el.innerHTML = '';
    if (page === 'memo') memoLoad();
    const instance = createApp(def.comp);
    instance.mount(el);
    if (SHELL_PAGES.has(page)) shellApps.set(page, instance);
    else { appPage = instance; appPageName = page; }
    if (page === 'guide') {
      try { el.scrollTop = 0; } catch { /* ignore */ }
    }
    return true;
  } catch {
    if (SHELL_PAGES.has(page)) shellApps.delete(page);
    else { appPage = null; appPageName = ''; }
    if (page === 'chat') {
      // 挂载失败兜底：把收养到一半的节点放回，旧聊天页原样可用
      try {
        const host = document.getElementById('pvueChatHost');
        const pageEl = document.getElementById('pageChat');
        if (host && pageEl) Array.from(host.childNodes).forEach((n) => pageEl.insertBefore(n, host.parentElement));
        document.getElementById('pvueChatMount')?.remove();
        pageEl?.classList.remove('pvue-chat-hosted');
      } catch { /* ignore */ }
    }
    return false;
  }
}

function mount(): boolean {
  return mountPage('memo');
}

function unmount(): void {
  [...shellApps.keys()].forEach(unmountPage);
  if (appPageName) unmountPage(appPageName);
}

window.PVueMemo = { mount, unmount, version: 'vue3-pages-10.6b8' };
window.PVueMemoMount = mount;
window.PVuePages = {
  mount: mountPage,
  unmount,
  unmountPage,
  version: 'vue3-pages-10.6b8',
  pages: Object.keys(PAGES),
};
window.pvuePilotCfg = pilotCfg;
window.pvuePilotSet = pilotSet;
