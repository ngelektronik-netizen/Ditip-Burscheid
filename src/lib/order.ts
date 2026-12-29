import type { CommitteeGroup, HomeSubTab, KasseSubTab, MembersSubTab, NavTab } from '../types';

export const LAYOUT_ORDER_STORAGE_KEY = 'ditib_layout_order_v1';

export const DEFAULT_TAB_ORDER: NavTab[] = [
  'home',
  'vorstand',
  'women',
  'youth',
  'kasse',
  'finanz',
  'members',
  'revisions',
  'access',
];

export const DEFAULT_HOME_SUB_ORDER: HomeSubTab[] = [
  'board',
  'prayers',
  'religious',
  'quran',
  'association',
  'gallery',
  'memorial',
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
  'women_board',
  'youth_board',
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

export function mergeTabOrderWithDefaults(saved: unknown): NavTab[] {
  const merged = mergeOrderWithDefaults(saved, DEFAULT_TAB_ORDER);
  if (!Array.isArray(saved)) return merged;

  const savedValid = saved.filter((item): item is NavTab =>
    DEFAULT_TAB_ORDER.includes(item as NavTab),
  );
  let next = [...merged];

  const missingBranches = (['women', 'youth'] as NavTab[]).filter(
    (b) => !savedValid.includes(b),
  );
  if (missingBranches.length > 0) {
    // Place newly added branch tabs right after 'vorstand' (before 'kasse')
    next = next.filter((t) => !missingBranches.includes(t));
    const vorstandIdx = next.indexOf('vorstand');
    const kasseIdx = next.indexOf('kasse');
    let insertAt = next.length;
    if (vorstandIdx !== -1) {
      insertAt = vorstandIdx + 1;
    } else if (kasseIdx !== -1) {
      insertAt = kasseIdx;
    }
    next.splice(insertAt, 0, ...missingBranches);
  }

  if (!savedValid.includes('finanz')) {
    // Place newly added 'finanz' tab right after 'kasse' (between Kasse and Roller & Onay)
    next = next.filter((t) => t !== 'finanz');
    const kasseIdx = next.indexOf('kasse');
    const accessIdx = next.indexOf('access');
    let insertAt = next.length;
    if (kasseIdx !== -1) {
      insertAt = kasseIdx + 1;
    } else if (accessIdx !== -1) {
      insertAt = accessIdx;
    }
    next.splice(insertAt, 0, 'finanz');
  }

  return next;
}

export function mergeHomeSubOrderWithDefaults(saved: unknown): HomeSubTab[] {
  const merged = mergeOrderWithDefaults(saved, DEFAULT_HOME_SUB_ORDER);
  if (!Array.isArray(saved)) return merged;
  const savedValid = saved.filter((item): item is HomeSubTab =>
    DEFAULT_HOME_SUB_ORDER.includes(item as HomeSubTab),
  );
  let next = [...merged];
  if (!savedValid.includes('quran')) {
    next = next.filter((s) => s !== 'quran');
    const relIdx = next.indexOf('religious');
    if (relIdx !== -1) {
      next.splice(relIdx + 1, 0, 'quran');
    } else {
      next.push('quran');
    }
  }
  return next;
}

export function loadLayoutOrder(): LayoutOrderConfig {
  try {
    const raw = localStorage.getItem(LAYOUT_ORDER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LayoutOrderConfig>;
      return {
        tabOrder: mergeTabOrderWithDefaults(parsed.tabOrder),
        homeSubOrder: mergeHomeSubOrderWithDefaults(parsed.homeSubOrder),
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
