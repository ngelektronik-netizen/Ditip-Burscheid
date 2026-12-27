import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  GripVertical,
  MousePointerClick,
  Palette,
  RotateCcw,
  Save,
  Undo2,
  X,
} from 'lucide-react';
import {
  type AppElementThemeMap,
  type AppThemeMap,
  type AreaStyleConfig,
  type PickedElementTarget,
  resolveAreaConfig,
  resolveElementConfig,
  THEME_SWATCHES,
  type ThemeAreaKey,
} from '../lib/theme';
import type { Language, NavTab } from '../types';

interface PaletteDrawerProps {
  lang: Language;
  pageKey: NavTab;
  pageTitle: string;
  selectedArea: ThemeAreaKey;
  onSelectArea: (area: ThemeAreaKey) => void;
  selectedElement?: PickedElementTarget | null;
  onClearElement?: () => void;
  pickMode: boolean;
  onTogglePickMode: () => void;
  themeMap: AppThemeMap;
  elementThemeMap?: AppElementThemeMap;
  canPersistCloud: boolean;
  onChangeArea: (page: NavTab, area: ThemeAreaKey, patch: Partial<AreaStyleConfig>) => void;
  onChangeElement?: (page: NavTab, elementKey: string, patch: Partial<AreaStyleConfig>) => void;
  onResetElement?: (page: NavTab, elementKey: string) => void;
  onResetPage: (page: NavTab) => void;
  canUndo?: boolean;
  onUndo?: () => void;
  onSaveTheme: () => Promise<void>;
  onClose: () => void;
}

const POS_STORAGE_KEY = 'ditib_palette_pos_v1';
const PANEL_WIDTH = 324;
const VIEWPORT_MARGIN = 12;

interface PanelPos {
  x: number;
  y: number;
}

function clampPos(pos: PanelPos, collapsed: boolean): PanelPos {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const w = Math.min(vw - VIEWPORT_MARGIN * 2, PANEL_WIDTH);
  const estH = collapsed ? 56 : Math.min(vh * 0.65, 520);
  return {
    x: Math.max(VIEWPORT_MARGIN, Math.min(pos.x, Math.max(VIEWPORT_MARGIN, vw - w - VIEWPORT_MARGIN))),
    y: Math.max(VIEWPORT_MARGIN, Math.min(pos.y, Math.max(VIEWPORT_MARGIN, vh - estH - VIEWPORT_MARGIN))),
  };
}

function loadInitialPos(): PanelPos {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  // Default to bottom-left so top-right action buttons (Excel Yükle, + Üye, etc.) stay completely unobstructed
  const fallback: PanelPos = {
    x: VIEWPORT_MARGIN,
    y: Math.max(120, vh - Math.min(vh * 0.68, 520) - VIEWPORT_MARGIN),
  };
  try {
    const raw = localStorage.getItem(POS_STORAGE_KEY);
    if (!raw) return clampPos(fallback, false);
    const parsed = JSON.parse(raw) as Partial<PanelPos>;
    if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
      return clampPos({ x: parsed.x, y: parsed.y }, false);
    }
  } catch {
    // Ignore invalid storage
  }
  return clampPos(
    {
      x: Math.min(fallback.x, Math.max(VIEWPORT_MARGIN, vw - PANEL_WIDTH - VIEWPORT_MARGIN)),
      y: fallback.y,
    },
    false,
  );
}

const AREA_LABELS: Record<Language, Record<ThemeAreaKey, string>> = {
  tr: {
    pageBg: 'Sayfa Arka Planı',
    header: 'Başlık Bölümü',
    card: 'Kartlar / Alanlar',
    table: 'Tablolar / Listeler',
    tab: 'Sekmeler',
    button: 'Butonlar',
  },
  de: {
    pageBg: 'Seitenhintergrund',
    header: 'Kopfbereich',
    card: 'Karten / Bereiche',
    table: 'Tabellen / Listen',
    tab: 'Registerkarten',
    button: 'Buttons',
  },
  ar: {
    pageBg: 'خلفية الصفحة',
    header: 'قسم العنوان',
    card: 'البطاقات / الأقسام',
    table: 'الجداول / القوائم',
    tab: 'التبويبات',
    button: 'الأزرار',
  },
};

const TEXTS: Record<
  Language,
  {
    title: string;
    dragHint: string;
    dockToggle: string;
    collapse: string;
    expand: string;
    selectArea: string;
    pickHint: string;
    pickOn: string;
    pickOff: string;
    bgColor: string;
    opacity: string;
    textColor: string;
    borderColor: string;
    borderWidth: string;
    resetPage: string;
    save: string;
    saving: string;
    preview: string;
    localOnlyNote: string;
  }
> = {
  tr: {
    title: 'Renk & Çerçeve Paleti',
    dragHint: 'Sürükleyerek taşıyabilirsiniz',
    dockToggle: 'Diğer kenara al',
    collapse: 'Küçült',
    expand: 'Genişlet',
    selectArea: 'Alan seçin veya doğrudan tıklayın',
    pickHint: 'Seçim modu açık: sayfada herhangi bir sekmeye, karta, tabloya, başlığa veya butona tıklayın.',
    pickOn: 'Tıklayarak Seç: Açık',
    pickOff: 'Tıklayarak Seç',
    bgColor: 'Arka Plan Rengi',
    opacity: 'Şeffaflık',
    textColor: 'Yazı Rengi',
    borderColor: 'Çerçeve Rengi',
    borderWidth: 'Çerçeve Kalınlığı',
    resetPage: 'Sıfırla',
    save: 'Kaydet',
    saving: 'Kaydediliyor…',
    preview: 'Örnek Alan',
    localOnlyNote: 'Değişiklikler anında tarayıcıda kaydedilir. Buluta kaydetmek için yönetici girişi gerekir.',
  },
  de: {
    title: 'Farb- & Rahmen-Palette',
    dragHint: 'Ziehen zum Verschieben',
    dockToggle: 'Seite wechseln',
    collapse: 'Minimieren',
    expand: 'Öffnen',
    selectArea: 'Bereich wählen oder direkt anklicken',
    pickHint: 'Auswahlmodus aktiv: klicken Sie auf eine Registerkarte, Karte, Tabelle, Überschrift oder einen Button.',
    pickOn: 'Klick-Auswahl: Ein',
    pickOff: 'Klick-Auswahl',
    bgColor: 'Hintergrundfarbe',
    opacity: 'Transparenz',
    textColor: 'Textfarbe',
    borderColor: 'Rahmenfarbe',
    borderWidth: 'Rahmenstärke',
    resetPage: 'Zurücksetzen',
    save: 'Speichern',
    saving: 'Speichert…',
    preview: 'Vorschau-Feld',
    localOnlyNote: 'Änderungen gelten sofort lokal. Zum globalen Speichern als Admin anmelden.',
  },
  ar: {
    title: 'لوحة الألوان والإطارات',
    dragHint: 'اسحب لتحريك النافذة',
    dockToggle: 'نقل إلى الجهة الأخرى',
    collapse: 'تصغير',
    expand: 'توسيع',
    selectArea: 'اختر القسم أو انقر عليه مباشرة',
    pickHint: 'وضع الاختيار نشط: انقر على أي تبويب أو بطاقة أو جدول أو عنوان أو زر.',
    pickOn: 'اختيار بالنقر: مفعّل',
    pickOff: 'اختيار بالنقر',
    bgColor: 'لون الخلفية',
    opacity: 'الشفافية',
    textColor: 'لون النص',
    borderColor: 'لون الإطار',
    borderWidth: 'سماكة الإطار',
    resetPage: 'إعادة ضبط',
    save: 'حفظ',
    saving: 'جارٍ الحفظ…',
    preview: 'معاينة القسم',
    localOnlyNote: 'تُحفظ التغييرات محلياً فوراً. للحفظ السحابي يلزم دخول المدير.',
  },
};

const AREA_ORDER: ThemeAreaKey[] = ['tab', 'pageBg', 'header', 'card', 'table', 'button'];

export function PaletteDrawer({
  lang,
  pageKey,
  pageTitle,
  selectedArea,
  onSelectArea,
  selectedElement = null,
  onClearElement,
  pickMode,
  onTogglePickMode,
  themeMap,
  elementThemeMap = {},
  canPersistCloud,
  onChangeArea,
  onChangeElement,
  onResetElement,
  onResetPage,
  canUndo = false,
  onUndo,
  onSaveTheme,
  onClose,
}: PaletteDrawerProps) {
  const [saving, setSaving] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [pos, setPos] = useState<PanelPos>(() => loadInitialPos());
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onResize = () => {
      setPos((prev) => clampPos(prev, collapsed));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [collapsed]);

  const persistPos = (next: PanelPos) => {
    try {
      localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  };

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Do not start dragging when clicking action buttons inside header
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const next = clampPos(
      {
        x: dragRef.current.origX + dx,
        y: dragRef.current.origY + dy,
      },
      collapsed,
    );
    setPos(next);
  };

  const handleHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if not captured
    }
    persistPos(pos);
  };

  const handleDockToggle = () => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const panelW = panelRef.current?.offsetWidth || PANEL_WIDTH;
    const mid = vw / 2;
    const onLeft = pos.x + panelW / 2 < mid;
    const next = clampPos(
      {
        x: onLeft ? vw - panelW - VIEWPORT_MARGIN : VIEWPORT_MARGIN,
        y: pos.y,
      },
      collapsed,
    );
    setPos(next);
    persistPos(next);
  };

  const labels = AREA_LABELS[lang];
  const tx = TEXTS[lang];
  const isElementMode = Boolean(selectedElement && onChangeElement);
  const cfg = isElementMode && selectedElement
    ? resolveElementConfig(elementThemeMap, pageKey, selectedElement.key, selectedElement.fallbackArea)
    : resolveAreaConfig(themeMap, pageKey, selectedArea);
  const activeTargetLabel = isElementMode && selectedElement ? selectedElement.label : labels[selectedArea];
  const applyPatch = (patch: Partial<AreaStyleConfig>) => {
    if (isElementMode && selectedElement && onChangeElement) {
      onChangeElement(pageKey, selectedElement.key, patch);
    } else {
      onChangeArea(pageKey, selectedArea, patch);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveTheme();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      ref={panelRef}
      data-palette-drawer="true"
      style={{
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        width: `min(calc(100vw - ${VIEWPORT_MARGIN * 2}px), ${PANEL_WIDTH}px)`,
        maxHeight: collapsed ? undefined : 'calc(100vh - 104px)',
      }}
      className="no-print fixed z-50 bg-white/95 backdrop-blur-xs border border-[#CFD5DE] rounded-2xl shadow-2xl overflow-hidden flex flex-col"
    >
      {/* Draggable Header Bar */}
      <div
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerUp={handleHeaderPointerUp}
        onPointerCancel={handleHeaderPointerUp}
        title={tx.dragHint}
        className="flex items-center justify-between gap-1.5 px-3 py-2.5 border-b border-[#E2E5E9] bg-[#F8F9FA] cursor-grab active:cursor-grabbing select-none touch-none"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <GripVertical className="w-4 h-4 text-[#8C95A3] shrink-0" />
          <Palette className="w-4 h-4 text-[#E3010B] shrink-0" />
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-[#14181F] truncate">{tx.title}</h3>
            <p className="text-[11px] text-[#525B68] truncate">
              {pageTitle} · {activeTargetLabel}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={handleDockToggle}
            title={tx.dockToggle}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#525B68] hover:bg-[#E9ECEF] cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? tx.expand : tx.collapse}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#525B68] hover:bg-[#E9ECEF] cursor-pointer"
          >
            {collapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#525B68] hover:bg-[#E9ECEF] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {!collapsed && (
        <>
          <div className="p-3.5 space-y-3.5 flex-1 overflow-y-auto">
            {/* Interactive Click-to-Pick toggle */}
            <button
              type="button"
              onClick={onTogglePickMode}
              className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl border cursor-pointer transition-colors ${
                pickMode
                  ? 'bg-[#FDF2F2] text-[#E3010B] border-[#E3010B]'
                  : 'bg-[#F8F9FA] text-[#14181F] border-[#E2E5E9] hover:bg-[#F1F3F6]'
              }`}
            >
              <MousePointerClick className="w-3.5 h-3.5" />
              <span>{pickMode ? tx.pickOn : tx.pickOff}</span>
            </button>

            {pickMode && (
              <p className="text-[11px] text-[#B80009] bg-[#FDF2F2] border border-[#E3010B]/25 rounded-xl px-3 py-2 leading-snug">
                {tx.pickHint}
              </p>
            )}

            {isElementMode && selectedElement && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-[11px] text-[#0B2D59]">
                <div className="min-w-0">
                  <span className="font-bold block">
                    {lang === 'de' ? 'Ausgewähltes Element' : 'Seçili Öğe (Tekil)'}
                  </span>
                  <span className="truncate block opacity-90">{selectedElement.label}</span>
                </div>
                {onClearElement && (
                  <button
                    type="button"
                    onClick={onClearElement}
                    className="px-2 py-1 text-[10px] font-semibold bg-white border border-[#93C5FD] rounded-lg hover:bg-[#DBEAFE] cursor-pointer shrink-0"
                  >
                    {lang === 'de' ? 'Lösen' : 'Bırak'}
                  </button>
                )}
              </div>
            )}

            {/* Select Area */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#525B68]">{tx.selectArea}</label>
              <div className="grid grid-cols-2 gap-1.5">
                {AREA_ORDER.map((area) => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => {
                      onClearElement?.();
                      onSelectArea(area);
                    }}
                    className={`px-2 py-1.5 text-[11px] font-medium rounded-xl border text-start transition-colors cursor-pointer ${
                      !isElementMode && selectedArea === area
                        ? 'bg-[#14181F] text-white border-[#14181F]'
                        : 'bg-[#F8F9FA] text-[#14181F] border-[#E2E5E9] hover:bg-[#F1F3F6]'
                    }`}
                  >
                    {labels[area]}
                  </button>
                ))}
              </div>
            </div>

            {/* Live Preview */}
            <div
              className="rounded-xl p-2.5 text-center text-xs font-semibold transition-all"
              style={{
                backgroundColor: (() => {
                  const hex = cfg.bgColor.replace('#', '').padEnd(6, '0').slice(0, 6);
                  const r = parseInt(hex.slice(0, 2), 16) || 255;
                  const g = parseInt(hex.slice(2, 4), 16) || 255;
                  const b = parseInt(hex.slice(4, 6), 16) || 255;
                  return `rgba(${r},${g},${b},${cfg.bgOpacity / 100})`;
                })(),
                color: cfg.textColor,
                borderColor: cfg.borderColor,
                borderWidth: `${cfg.borderWidth}px`,
                borderStyle: cfg.borderWidth > 0 ? 'solid' : 'none',
              }}
            >
              {tx.preview} · {activeTargetLabel}
            </div>

            {/* Background Color */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#525B68]">{tx.bgColor}</label>
                <input
                  type="color"
                  value={cfg.bgColor}
                  onChange={(e) => applyPatch({ bgColor: e.target.value })}
                  className="w-8 h-6 rounded-md border border-[#E2E5E9] cursor-pointer"
                />
              </div>
              <div className="grid grid-cols-8 gap-1">
                {THEME_SWATCHES.map((sw) => (
                  <button
                    key={`bg-${sw}`}
                    type="button"
                    onClick={() => applyPatch({ bgColor: sw })}
                    style={{ backgroundColor: sw }}
                    className={`w-full aspect-square rounded-md border cursor-pointer ${
                      cfg.bgColor.toLowerCase() === sw.toLowerCase()
                        ? 'ring-2 ring-[#E3010B] ring-offset-1 border-[#14181F]'
                        : 'border-[#CBD5E1]'
                    }`}
                    aria-label={sw}
                  />
                ))}
              </div>
            </div>

            {/* Opacity slider */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#525B68]">{tx.opacity}</span>
                <span className="font-mono font-semibold text-[#14181F] tabular-nums">
                  {cfg.bgOpacity}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={cfg.bgOpacity}
                onChange={(e) => applyPatch({ bgOpacity: Number(e.target.value) })}
                className="w-full accent-[#E3010B] cursor-pointer"
              />
            </div>

            {/* Text Color */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#525B68]">{tx.textColor}</label>
                <input
                  type="color"
                  value={cfg.textColor}
                  onChange={(e) => applyPatch({ textColor: e.target.value })}
                  className="w-8 h-6 rounded-md border border-[#E2E5E9] cursor-pointer"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['#14181F', '#525B68', '#FFFFFF', '#E3010B', '#15803D', '#1D4ED8', '#B45309', '#0F766E'].map((sw) => (
                  <button
                    key={`txt-${sw}`}
                    type="button"
                    onClick={() => applyPatch({ textColor: sw })}
                    style={{ backgroundColor: sw }}
                    className={`w-6 h-6 rounded-md border cursor-pointer ${
                      cfg.textColor.toLowerCase() === sw.toLowerCase()
                        ? 'ring-2 ring-[#E3010B] ring-offset-1 border-[#14181F]'
                        : 'border-[#CBD5E1]'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Border Color & Width */}
            <div className="space-y-2 pt-2 border-t border-[#E2E5E9]">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#525B68]">{tx.borderColor}</label>
                <input
                  type="color"
                  value={cfg.borderColor}
                  onChange={(e) => applyPatch({ borderColor: e.target.value })}
                  className="w-8 h-6 rounded-md border border-[#E2E5E9] cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#525B68]">{tx.borderWidth}</span>
                  <span className="font-mono font-semibold text-[#14181F] tabular-nums">
                    {cfg.borderWidth}px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={8}
                  step={1}
                  value={cfg.borderWidth}
                  onChange={(e) => applyPatch({ borderWidth: Number(e.target.value) })}
                  className="w-full accent-[#E3010B] cursor-pointer"
                />
              </div>
            </div>

            {!canPersistCloud && (
              <p className="text-[11px] text-[#525B68] leading-relaxed bg-[#F8F9FA] rounded-xl p-2.5 border border-[#E2E5E9]">
                {tx.localOnlyNote}
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-1.5 px-3 py-2.5 border-t border-[#E2E5E9] bg-[#F8F9FA]">
            <div className="flex items-center gap-1.5">
              {onUndo && (
                <button
                  type="button"
                  disabled={!canUndo}
                  onClick={onUndo}
                  title={lang === 'de' ? 'Rückgängig' : lang === 'ar' ? 'تراجع' : 'Geri Al (Rückgängig)'}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0B2D59] bg-white border border-[#0B2D59]/30 rounded-xl hover:bg-[#EFF6FF] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>{lang === 'de' ? 'Rückgängig' : lang === 'ar' ? 'تراجع' : 'Geri Al'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (isElementMode && selectedElement && onResetElement) {
                    onResetElement(pageKey, selectedElement.key);
                  } else {
                    onResetPage(pageKey);
                  }
                }}
                title={tx.resetPage}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#525B68] bg-white border border-[#E2E5E9] rounded-xl hover:text-[#14181F] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{tx.resetPage}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl disabled:opacity-60 cursor-pointer shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? tx.saving : tx.save}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
