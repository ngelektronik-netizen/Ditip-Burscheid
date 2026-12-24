import { useEffect, useRef, useState } from 'react';
import { Palette, RotateCcw } from 'lucide-react';
import type { Language } from '../types';

export const SUBTAB_PALETTE_SWATCHES = [
  '#FFFFFF',
  '#F8F9FA',
  '#FEF2F2',
  '#FFFBEB',
  '#F0FDF4',
  '#EFF6FF',
  '#F5F3FF',
  '#FDF2F8',
  '#E3010B',
  '#15803D',
  '#1D4ED8',
  '#B45309',
  '#7C3AED',
  '#0F766E',
  '#14181F',
  '#475569',
];

const DARK_COLORS = new Set(['#E3010B', '#15803D', '#1D4ED8', '#B45309', '#7C3AED', '#0F766E', '#14181F', '#475569']);

export function getSubTabTextColor(bgColor?: string): string | undefined {
  if (!bgColor) return undefined;
  const upper = bgColor.trim().toUpperCase();
  if (DARK_COLORS.has(upper)) return '#FFFFFF';
  // Simple luminance check for custom hex picker values
  const clean = upper.replace('#', '');
  if (/^[0-9A-F]{6}$/.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum < 0.55 ? '#FFFFFF' : '#14181F';
  }
  return '#14181F';
}

interface SubTabPaletteButtonProps {
  lang: Language;
  label: string;
  value?: string;
  onChange: (color: string | null) => void;
  compact?: boolean;
}

export function SubTabPaletteButton({
  lang,
  label,
  value,
  onChange,
  compact = false,
}: SubTabPaletteButtonProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  return (
    <div ref={wrapRef} className="relative inline-flex shrink-0">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        title={
          lang === 'de'
            ? `Farbe für "${label}" wählen`
            : lang === 'ar'
            ? `اختر لون "${label}"`
            : `"${label}" kart rengini değiştir`
        }
        className={`inline-flex items-center gap-1 rounded-lg border transition-colors cursor-pointer ${
          compact
            ? 'p-1.5 border-[#E2E5E9] bg-white hover:bg-[#F1F3F6] text-[#525B68]'
            : 'px-2.5 py-1.5 text-xs font-semibold border-[#E2E5E9] bg-white hover:bg-[#F1F3F6] text-[#525B68]'
        }`}
      >
        <span
          className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
          style={{ backgroundColor: value || '#FFFFFF' }}
        />
        {!compact && (
          <>
            <Palette className="w-3.5 h-3.5" />
            <span>{lang === 'de' ? 'Farbe' : lang === 'ar' ? 'لون' : 'Renk'}</span>
          </>
        )}
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute end-0 top-full mt-1.5 z-40 w-56 bg-white border border-[#E2E5E9] rounded-xl shadow-xl p-3 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#14181F] truncate">{label}</span>
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#525B68] hover:text-[#E3010B] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              {lang === 'de' ? 'Reset' : lang === 'ar' ? 'إعادة' : 'Sıfırla'}
            </button>
          </div>
          <div className="grid grid-cols-8 gap-1.5">
            {SUBTAB_PALETTE_SWATCHES.map((hex) => {
              const selected = (value || '').toUpperCase() === hex.toUpperCase();
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() => {
                    onChange(hex);
                    setOpen(false);
                  }}
                  aria-label={hex}
                  className={`w-5 h-5 rounded-md border transition-transform hover:scale-110 cursor-pointer ${
                    selected ? 'ring-2 ring-[#E3010B] ring-offset-1 border-black/30' : 'border-black/15'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
          </div>
          <label className="flex items-center justify-between gap-2 pt-1 border-t border-[#E2E5E9] text-[11px] text-[#525B68]">
            <span>{lang === 'de' ? 'Eigene Farbe' : lang === 'ar' ? 'لون مخصص' : 'Özel Renk'}</span>
            <input
              type="color"
              value={value || '#E3010B'}
              onChange={(e) => onChange(e.target.value)}
              className="w-7 h-6 rounded border border-[#E2E5E9] cursor-pointer p-0 bg-transparent"
            />
          </label>
        </div>
      )}
    </div>
  );
}
