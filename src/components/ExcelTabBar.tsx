import { ListOrdered, Lock, Palette } from 'lucide-react';
import type { AppThemeMap } from '../lib/theme';
import { getAreaInlineStyle } from '../lib/theme';
import type { NavTab } from '../types';

export interface ExcelTabItem {
  key: NavTab;
  label: string;
  locked?: boolean;
}

interface ExcelTabBarProps {
  tabs: ExcelTabItem[];
  activeTab: NavTab;
  themeMap: AppThemeMap;
  palettePickMode: boolean;
  onSelectTab: (tab: NavTab) => void;
  onTogglePalettePick: () => void;
  onPickTabForPalette: (tab: NavTab) => void;
  onOpenOrderModal?: () => void;
}

export function ExcelTabBar({
  tabs,
  activeTab,
  themeMap,
  palettePickMode,
  onSelectTab,
  onTogglePalettePick,
  onPickTabForPalette,
  onOpenOrderModal,
}: ExcelTabBarProps) {
  return (
    <div className="no-print bg-[#ECEFF3] border-b border-[#CFD5DE] pt-2.5">
      <div className="max-w-[1440px] mx-auto px-3 lg:px-6 flex items-end justify-between gap-2">
        {/* Scrollable Register Tabs (NO per-tab palette icons!) */}
        <div className="flex items-end gap-1.5 overflow-x-auto no-scrollbar min-w-0 flex-1">
          {tabs.map((tab) => {
            const isActive = tab.key === activeTab;
            const customStyle = getAreaInlineStyle(themeMap, tab.key, 'tab');
            const hasCustomBg = Boolean(themeMap[tab.key]?.tab?.bgColor !== undefined);
            const hasCustomBorder = Boolean(
              themeMap[tab.key]?.tab?.borderColor !== undefined ||
                themeMap[tab.key]?.tab?.borderWidth !== undefined,
            );

            return (
              <div
                key={tab.key}
                className={`relative flex items-center shrink-0 transition-all duration-150 ${
                  isActive ? 'z-20 -mb-[1px]' : 'z-10'
                }`}
              >
                <button
                  type="button"
                  data-excel-tab={tab.key}
                  onClick={() => {
                    if (palettePickMode) {
                      onPickTabForPalette(tab.key);
                    } else {
                      onSelectTab(tab.key);
                    }
                  }}
                  style={{
                    ...customStyle,
                    borderBottomColor: isActive
                      ? customStyle.backgroundColor || '#FFFFFF'
                      : customStyle.borderColor,
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-t-xl border transition-all whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'px-5 py-3 text-sm font-bold shadow-xs'
                      : 'px-3.5 py-2 text-xs font-medium opacity-85 hover:opacity-100'
                  } ${
                    !hasCustomBg
                      ? isActive
                        ? 'bg-white text-[#E3010B]'
                        : 'bg-[#DFE4EC] text-[#374151] hover:bg-[#E9EDF3]'
                      : ''
                  } ${
                    !hasCustomBorder
                      ? isActive
                        ? 'border-[#CFD5DE] border-b-white'
                        : 'border-[#C5CCD6] border-b-[#CFD5DE]'
                      : ''
                  } ${palettePickMode ? 'ring-1 ring-dashed ring-[#E3010B]/60' : ''}`}
                >
                  {tab.locked && <Lock className="w-3 h-3 opacity-70 shrink-0" />}
                  <span>{tab.label}</span>
                </button>
              </div>
            );
          })}
        </div>

        {/* Order + Single Palette Button at the END of the Registerkarte row */}
        <div className="shrink-0 pb-1.5 ps-2 border-s border-[#CFD5DE]/70 flex items-center gap-1.5">
          {onOpenOrderModal && (
            <button
              type="button"
              onClick={onOpenOrderModal}
              title="Sayfa sırasını düzenle"
              aria-label="Order pages"
              className="w-9 h-9 rounded-full inline-flex items-center justify-center border bg-white text-[#14181F] border-[#CFD5DE] hover:border-[#E3010B] hover:text-[#E3010B] transition-colors cursor-pointer"
            >
              <ListOrdered className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onTogglePalettePick}
            title="Palette — tıklayıp istediğiniz sekmeye veya alana dokunun"
            aria-label="Palette"
            aria-pressed={palettePickMode}
            className={`w-9 h-9 rounded-full inline-flex items-center justify-center border transition-colors cursor-pointer ${
              palettePickMode
                ? 'bg-[#E3010B] text-white border-[#E3010B] shadow-sm'
                : 'bg-white text-[#14181F] border-[#CFD5DE] hover:border-[#E3010B] hover:text-[#E3010B]'
            }`}
          >
            <Palette className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
