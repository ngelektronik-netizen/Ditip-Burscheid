import type { CommitteeGroup, HomeSubTab, KasseSubTab, MembersSubTab, NavTab } from '../types';

export const LAYOUT_ORDER_STORAGE_KEY = 'ditib_layout_order_v1';

export const DEFAULT_TAB_ORDER: NavTab[] = [
  'home',
  'vorstand',
  'members',
  'kasse',
  'revisions',
  'access',
];

export const DEFAULT_HOME_SUB_ORDER: HomeSubTab[] = [
  'board',
  'prayers',
  'religious',
  'association',
  'gallery',
];

export const DEFAULT_MEMBERS_SUB_ORDER: MembersSubTab[] = [
  'list',
  'profile',
];

export const DEFAULT_KASSE_SUB_ORDER: KasseSubTab[] = [
  'all',
  'tea_house',
  'contribution_bank',
  'contribution_cash',
  'donation',
  'expenses',
  'finanzamt',
  'reports',
  'stats',
];

export const DEFAULT_COMMITTEE_ORDER: CommitteeGroup[] = [
  'board',
  'audit',
  'advisory',
];

export interface LayoutOrderConfig {
  tabOrder: NavTab[];
  homeSubOrder: HomeSubTab[];
  membersSubOrder: MembersSubTab[];
  kasseSubOrder: KasseSubTab[];
  committeeOrder: CommitteeGroup[];
}

export function mergeOrderWithDefaults<T extends string>(saved: unknown, defaults: T[]): T[] {
  if (!Array.isArray(saved)) return [...defaults];
  const valid = saved.filter((item): item is T => defaults.includes(item as T));
  const unique = Array.from(new Set(valid));
  const missing = defaults.filter((d) => !unique.includes(d));
  return [...unique, ...missing];
}

export function loadLayoutOrder(): LayoutOrderConfig {
  try {
    const raw = localStorage.getItem(LAYOUT_ORDER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LayoutOrderConfig>;
      return {
        tabOrder: mergeOrderWithDefaults(parsed.tabOrder, DEFAULT_TAB_ORDER),
        homeSubOrder: mergeOrderWithDefaults(parsed.homeSubOrder, DEFAULT_HOME_SUB_ORDER),
        membersSubOrder: mergeOrderWithDefaults(parsed.membersSubOrder, DEFAULT_MEMBERS_SUB_ORDER),
        kasseSubOrder: mergeOrderWithDefaults(parsed.kasseSubOrder, DEFAULT_KASSE_SUB_ORDER),
        committeeOrder: mergeOrderWithDefaults(parsed.committeeOrder, DEFAULT_COMMITTEE_ORDER),
      };
    }
  } catch {
    // ignore corrupt storage
  }
  return {
    tabOrder: [...DEFAULT_TAB_ORDER],
    homeSubOrder: [...DEFAULT_HOME_SUB_ORDER],
    membersSubOrder: [...DEFAULT_MEMBERS_SUB_ORDER],
    kasseSubOrder: [...DEFAULT_KASSE_SUB_ORDER],
    committeeOrder: [...DEFAULT_COMMITTEE_ORDER],
  };
}

export function saveLayoutOrder(cfg: LayoutOrderConfig): void {
  try {
    localStorage.setItem(LAYOUT_ORDER_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore quota errors
  }
}

export function moveArrayItem<T>(list: T[], index: number, delta: -1 | 1): T[] {
  const nextIndex = index + delta;
  if (nextIndex < 0 || nextIndex >= list.length) return list;
  const copy = [...list];
  const [item] = copy.splice(index, 1);
  copy.splice(nextIndex, 0, item);
  return copy;
}
