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
  canEditColors?: boolean;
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
  canEditColors = false,
  onSelectTab,
  onTogglePalettePick,
  onPickTabForPalette,
  onOpenOrderModal,
}: ExcelTabBarProps) {
  const effectivePickMode = canEditColors && palettePickMode;
  return (
    <div className="no-print w-full max-w-full overflow-x-clip bg-[#ECEFF3] border-b border-[#CFD5DE] pt-2">
      <div className="w-full min-w-0 max-w-[1440px] mx-auto px-2.5 sm:px-3 lg:px-6 flex items-end justify-between gap-1.5 sm:gap-2">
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
                    if (effectivePickMode) {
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
                      ? 'px-3.5 sm:px-5 py-2.5 sm:py-3 text-xs sm:text-sm font-bold shadow-xs'
                      : 'px-2.5 sm:px-3.5 py-2 text-xs font-medium opacity-85 hover:opacity-100'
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
                  } ${effectivePickMode ? 'ring-1 ring-dashed ring-[#E3010B]/60' : ''}`}
                >
                  {tab.locked && <Lock className="w-3 h-3 opacity-70 shrink-0" />}
                  <span>{tab.label}</span>
                </button>
              </div>
            );
          })}
        </div>

        {/* Order + Single Palette Button at the END of the Registerkarte row */}
        {(onOpenOrderModal || canEditColors) && (
          <div className="shrink-0 pb-1.5 ps-1.5 sm:ps-2 border-s border-[#CFD5DE]/70 flex items-center gap-1 sm:gap-1.5">
            {onOpenOrderModal && (
              <button
                type="button"
                onClick={onOpenOrderModal}
                title="Sayfa sırasını düzenle"
                aria-label="Order pages"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full inline-flex items-center justify-center border bg-white text-[#14181F] border-[#CFD5DE] hover:border-[#E3010B] hover:text-[#E3010B] transition-colors cursor-pointer"
              >
                <ListOrdered className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            )}
            {canEditColors && (
              <button
                type="button"
                onClick={onTogglePalettePick}
                title="Palette — tıklayıp istediğiniz sekmeye veya alana dokunun"
                aria-label="Palette"
                aria-pressed={effectivePickMode}
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full inline-flex items-center justify-center border transition-colors cursor-pointer ${
                  effectivePickMode
                    ? 'bg-[#E3010B] text-white border-[#E3010B] shadow-sm'
                    : 'bg-white text-[#14181F] border-[#CFD5DE] hover:border-[#E3010B] hover:text-[#E3010B]'
                }`}
              >
                <Palette className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
