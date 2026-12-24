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
  const r = parseInt(full.slice(0, 2), 16) || 255;
  const g = parseInt(full.slice(2, 4), 16) || 255;
  const b = parseInt(full.slice(4, 6), 16) || 255;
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
