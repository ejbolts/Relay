export const APP_TABS = [
  'dashboard',
  'log',
  'body',
  'training',
  'social',
  'history',
  'progress',
  'cardio',
  'videos',
  'settings',
  'split',
  'profile',
  'shared-profile',
  'admin',
] as const;

export type AppTab = (typeof APP_TABS)[number];

/** Destinations shown in the persistent bottom tab bar. */
export type MainTab = 'dashboard' | 'training' | 'social' | 'body';

/** History and exercise progress share one cached screen and its open-workout state. */
export type HistorySection = 'history' | 'progress';

/** A screen, with the page open inside it: an exercise, a settings page, or editing Home. */
export interface AppPlace {
  tab: AppTab;
  view?: string;
}

export interface AppHistoryState extends AppPlace {
  gymLogger: true;
  index: number;
  /** The index of the Home entry beneath this one. */
  home?: number;
  /** The screen this one was opened from; missing when the tab bar led here. */
  from?: AppTab;
  /** The app has stepped back from this entry, to the one at this index. */
  leftFor?: number;
}

export function isAppTab(value: unknown): value is AppTab {
  return typeof value === 'string' && APP_TABS.includes(value as AppTab);
}

export function isAppHistoryState(value: unknown): value is AppHistoryState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<AppHistoryState>;
  return (
    candidate.gymLogger === true &&
    Number.isInteger(candidate.index) &&
    (candidate.index ?? -1) >= 0 &&
    isAppTab(candidate.tab)
  );
}

export function appTabFromHash(hash: string): AppTab {
  const requested = hash.replace(/^#/, '');
  if (requested === 'shared') return 'social';
  return isAppTab(requested) ? requested : 'dashboard';
}

export function createAppHistoryState(tab: AppTab, index: number): AppHistoryState {
  return { gymLogger: true, index, tab };
}

/** Home itself, rather than editing it. */
export function isHomePlace({ tab, view }: AppPlace): boolean {
  return tab === 'dashboard' && view === undefined;
}

/** Training's section for a screen. Cardio is no longer a section: its old links open Sessions. */
export function historySectionForTab(tab: AppTab): HistorySection | null {
  if (tab === 'training' || tab === 'cardio') return 'history';
  if (tab === 'history' || tab === 'progress') return tab;
  return null;
}

/** The tab-bar item that should appear selected for a screen, if any. */
export function mainTabFor(tab: AppTab): MainTab | null {
  if (tab === 'dashboard' || tab === 'social' || tab === 'body') return tab;
  if (tab === 'shared-profile') return 'social';
  if (historySectionForTab(tab) !== null) return 'training';
  return null;
}

/** Screens the tab bar switches between, Training's sections included. */
export function isMainTabScreen(tab: AppTab): boolean {
  return (
    tab === 'dashboard' || tab === 'social' || tab === 'body' || historySectionForTab(tab) !== null
  );
}

/** Where a screen's scroll is remembered: Training and its Sessions section are one screen. */
export function tabScrollKey(tab: AppTab): AppTab {
  return historySectionForTab(tab) ?? tab;
}
