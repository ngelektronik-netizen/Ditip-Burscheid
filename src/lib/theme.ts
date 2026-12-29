import type { CSSProperties } from 'react';
import type { NavTab } from '../types';

export type ThemeAreaKey = 'pageBg' | 'header' | 'card' | 'table' | 'tab' | 'button';

export interface AreaStyleConfig {
  bgColor: string;
  bgOpacity: number; // 0 to 100
  textColor: string;
  borderColor: string;
  borderWidth: number; // 0 to 8 px
}

export type PageThemeConfig = Partial<Record<ThemeAreaKey, Partial<AreaStyleConfig>>>;
export type AppThemeMap = Partial<Record<NavTab, PageThemeConfig>>;

/**
 * Per-element overrides keyed by a deterministic target key:
 * - Named element: `id:<data-color-id>`
 * - Structural DOM selector relative to `[data-sheet-page]`: `sel:<css-path>`
 */
export type ElementStyleMap = Record<string, Partial<AreaStyleConfig>>;
export type AppElementThemeMap = Partial<Record<NavTab, ElementStyleMap>>;

export interface PickedElementTarget {
  key: string;
  label: string;
  fallbackArea: ThemeAreaKey;
}

export const DEFAULT_AREA_STYLES: Record<ThemeAreaKey, AreaStyleConfig> = {
  pageBg: {
    bgColor: '#F8F9FA',
    bgOpacity: 100,
    textColor: '#14181F',
    borderColor: '#E2E5E9',
    borderWidth: 0,
  },
  header: {
    bgColor: '#FFFFFF',
    bgOpacity: 100,
    textColor: '#14181F',
    borderColor: '#E2E5E9',
    borderWidth: 1,
  },
  card: {
    bgColor: '#FFFFFF',
    bgOpacity: 100,
    textColor: '#14181F',
    borderColor: '#E2E5E9',
    borderWidth: 1,
  },
  table: {
    bgColor: '#FFFFFF',
    bgOpacity: 100,
    textColor: '#14181F',
    borderColor: '#E2E5E9',
    borderWidth: 1,
  },
  tab: {
    bgColor: '#FFFFFF',
    bgOpacity: 100,
    textColor: '#14181F',
    borderColor: '#D0D5DC',
    borderWidth: 1,
  },
  button: {
    bgColor: '#E3010B',
    bgOpacity: 100,
    textColor: '#FFFFFF',
    borderColor: '#E3010B',
    borderWidth: 1,
  },
};

export const THEME_SWATCHES = [
  '#FFFFFF',
  '#F8F9FA',
  '#F1F3F6',
  '#FEF2F2',
  '#FFFBEB',
  '#ECFDF5',
  '#EFF6FF',
  '#F5F3FF',
  '#E3010B',
  '#15803D',
  '#1D4ED8',
  '#B45309',
  '#0F766E',
  '#14181F',
  '#475569',
  '#E2E5E9',
];

export function hexToRgba(hex: string, opacityPercent: number): string {
  const clean = (hex || '#FFFFFF').replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const parsedR = parseInt(full.slice(0, 2), 16);
  const parsedG = parseInt(full.slice(2, 4), 16);
  const parsedB = parseInt(full.slice(4, 6), 16);
  const r = Number.isNaN(parsedR) ? 255 : parsedR;
  const g = Number.isNaN(parsedG) ? 255 : parsedG;
  const b = Number.isNaN(parsedB) ? 255 : parsedB;
  const a = Math.max(0, Math.min(100, Number.isFinite(opacityPercent) ? opacityPercent : 100)) / 100;
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function resolveAreaConfig(
  themeMap: AppThemeMap,
  page: NavTab,
  area: ThemeAreaKey,
): AreaStyleConfig {
  const override = themeMap[page]?.[area];
  return {
    ...DEFAULT_AREA_STYLES[area],
    ...(override || {}),
  };
}

export function resolveElementConfig(
  elementThemeMap: AppElementThemeMap,
  page: NavTab,
  elementKey: string,
  fallbackArea: ThemeAreaKey,
): AreaStyleConfig {
  const override = elementThemeMap[page]?.[elementKey];
  return {
    ...DEFAULT_AREA_STYLES[fallbackArea],
    ...(override || {}),
  };
}

export function buildAreaCssDecls(override: Partial<AreaStyleConfig> | undefined): string {
  if (!override) return '';
  const decls: string[] = [];
  if (override.bgColor !== undefined || override.bgOpacity !== undefined) {
    decls.push(`background-color: ${hexToRgba(override.bgColor || '#FFFFFF', override.bgOpacity ?? 100)} !important;`);
  }
  if (override.textColor !== undefined) {
    decls.push(`color: ${override.textColor} !important;`);
  }
  if (override.borderColor !== undefined || override.borderWidth !== undefined) {
    const w = Math.max(0, Math.min(8, override.borderWidth ?? 1));
    decls.push(`border-color: ${override.borderColor || '#E2E5E9'} !important;`);
    decls.push(`border-width: ${w}px !important;`);
    decls.push(`border-style: ${w > 0 ? 'solid' : 'none'} !important;`);
  }
  return decls.join(' ');
}

export function elementKeyToCssSelector(page: NavTab, elementKey: string): string {
  const prefix = `[data-sheet-page="${page}"]`;
  if (elementKey.startsWith('id:')) {
    const id = elementKey.slice(3).replace(/[^a-zA-Z0-9_\-:.]/g, '');
    return `#root ${prefix} [data-color-id="${id}"]`;
  }
  if (elementKey.startsWith('sel:')) {
    return `${prefix} ${elementKey.slice(4)}`;
  }
  return '';
}

function describeElement(el: HTMLElement, fallbackArea: ThemeAreaKey): string {
  const custom = el.getAttribute('data-color-label');
  if (custom) return custom;
  const tag = el.tagName.toLowerCase();
  const txt = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 28);
  const typeLabel =
    tag === 'button'
      ? 'Buton'
      : tag === 'table' || tag === 'thead' || tag === 'tbody'
      ? 'Tablo'
      : tag === 'h1' || tag === 'h2' || tag === 'h3'
      ? 'Başlık'
      : tag === 'section' || tag === 'article'
      ? 'Bölüm'
      : tag === 'select' || tag === 'input'
      ? 'Alan'
      : fallbackArea === 'pageBg'
      ? 'Arka Plan'
      : 'Kutu / Alan';
  return txt ? `${typeLabel}: ${txt}` : typeLabel;
}

function buildRelativeSelector(el: HTMLElement, root: HTMLElement): string {
  const parts: string[] = [];
  let cur: HTMLElement | null = el;
  while (cur && cur !== root && parts.length < 8) {
    const tag = cur.tagName.toLowerCase();
    const colorId = cur.getAttribute('data-color-id');
    if (colorId) {
      parts.unshift(`[data-color-id="${colorId}"]`);
      break;
    }
    const parent: HTMLElement | null = cur.parentElement;
    if (!parent) break;
    const siblings = Array.from(parent.children).filter(
      (ch) => ch.tagName.toLowerCase() === tag,
    );
    const idx = siblings.indexOf(cur) + 1;
    parts.unshift(siblings.length > 1 ? `${tag}:nth-of-type(${idx})` : tag);
    cur = parent;
  }
  return parts.join(' > ');
}

function isStyledInnerCard(el: HTMLElement, root: HTMLElement): boolean {
  if (el === root) return false;
  const tag = el.tagName.toLowerCase();
  if (tag !== 'div' && tag !== 'aside' && tag !== 'li') return false;
  const cls = typeof el.className === 'string' ? el.className : '';
  if (!cls) return false;
  const hasBoxShape =
    /\brounded-(lg|xl|2xl|3xl)\b/.test(cls) &&
    (/\bborder\b/.test(cls) || /\bbg-/.test(cls));
  return hasBoxShape;
}

export function resolvePickedElementTarget(
  rawTarget: HTMLElement,
  root: HTMLElement,
): PickedElementTarget | null {
  if (rawTarget === root) return null;

  // Prefer buttons, inputs, named color boxes (inner content cards!), styled inner card divs, headings, tables, sections
  const namedEl = rawTarget.closest('[data-color-id]') as HTMLElement | null;
  const btnEl = rawTarget.closest('button') as HTMLElement | null;
  const inputEl = rawTarget.closest('select, input, textarea') as HTMLElement | null;
  const tableEl = rawTarget.closest('table') as HTMLElement | null;
  const headingEl = rawTarget.closest('h1, h2, h3') as HTMLElement | null;
  const sectionEl = rawTarget.closest('section, article') as HTMLElement | null;

  // Find closest styled inner card div inside root (stop at section/article/root)
  let innerCardEl: HTMLElement | null = null;
  let cur: HTMLElement | null = rawTarget;
  while (cur && cur !== root && cur !== sectionEl) {
    if (isStyledInnerCard(cur, root)) {
      innerCardEl = cur;
      break;
    }
    cur = cur.parentElement;
  }

  let chosen: HTMLElement | null = null;
  let fallbackArea: ThemeAreaKey = 'card';

  if (btnEl && root.contains(btnEl)) {
    chosen = btnEl;
    fallbackArea = 'button';
  } else if (inputEl && root.contains(inputEl)) {
    chosen = inputEl;
    fallbackArea = 'card';
  } else if (
    namedEl &&
    root.contains(namedEl) &&
    namedEl.tagName.toLowerCase() !== 'section' &&
    namedEl.tagName.toLowerCase() !== 'article'
  ) {
    // Inner named content box (e.g., Turkish/German Hutbe card, religious day card, prayer card)
    chosen = namedEl;
    fallbackArea = namedEl.tagName.toLowerCase() === 'button' ? 'button' : 'card';
  } else if (innerCardEl && root.contains(innerCardEl)) {
    chosen = innerCardEl;
    fallbackArea = 'card';
  } else if (headingEl && root.contains(headingEl)) {
    chosen = headingEl;
    fallbackArea = 'header';
  } else if (namedEl && root.contains(namedEl)) {
    chosen = namedEl;
    fallbackArea = namedEl.tagName.toLowerCase() === 'button' ? 'button' : 'card';
  } else if (tableEl && root.contains(tableEl)) {
    chosen = tableEl;
    fallbackArea = 'table';
  } else if (sectionEl && root.contains(sectionEl)) {
    chosen = sectionEl;
    fallbackArea = 'card';
  }

  // Fallback to the clicked element itself
  if (!chosen && root.contains(rawTarget)) {
    chosen = rawTarget;
    fallbackArea = 'pageBg';
  }

  if (!chosen) return null;

  const colorId = chosen.getAttribute('data-color-id');
  if (colorId) {
    return {
      key: `id:${colorId}`,
      label: describeElement(chosen, fallbackArea),
      fallbackArea,
    };
  }

  const relSel = buildRelativeSelector(chosen, root);
  if (!relSel) return null;

  return {
    key: `sel:${relSel}`,
    label: describeElement(chosen, fallbackArea),
    fallbackArea,
  };
}

export function getAreaInlineStyle(
  themeMap: AppThemeMap,
  page: NavTab,
  area: ThemeAreaKey,
  options?: { includeBorder?: boolean; includeText?: boolean },
): CSSProperties {
  const override = themeMap[page]?.[area];
  if (!override) return {};
  const cfg = { ...DEFAULT_AREA_STYLES[area], ...override };
  const style: CSSProperties = {};
  if (override.bgColor !== undefined || override.bgOpacity !== undefined) {
    style.backgroundColor = hexToRgba(cfg.bgColor, cfg.bgOpacity);
  }
  if ((options?.includeText ?? true) && override.textColor !== undefined) {
    style.color = cfg.textColor;
  }
  if ((options?.includeBorder ?? true) && (override.borderColor !== undefined || override.borderWidth !== undefined)) {
    style.borderColor = cfg.borderColor;
    style.borderWidth = `${Math.max(0, Math.min(8, cfg.borderWidth))}px`;
    style.borderStyle = cfg.borderWidth > 0 ? 'solid' : 'none';
  }
  return style;
}

const LOCAL_KEY = 'ditib_burscheid_theme_v1';
const LOCAL_ELEMENTS_KEY = 'ditib_burscheid_element_theme_v1';

export function loadLocalTheme(): AppThemeMap {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLocalTheme(map: AppThemeMap): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalElementTheme(): AppElementThemeMap {
  try {
    const raw = localStorage.getItem(LOCAL_ELEMENTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLocalElementTheme(map: AppElementThemeMap): void {
  try {
    localStorage.setItem(LOCAL_ELEMENTS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}
