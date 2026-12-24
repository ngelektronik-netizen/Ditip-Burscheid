import { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import type { Language } from '../types';

interface YearSelectorProps {
  lang: Language;
  year: number;
  years: number[];
  onChangeYear: (y: number) => void;
  onAddYear: (y: number) => void;
  ariaLabel?: string;
}

export function YearSelector({
  lang,
  year,
  years,
  onChangeYear,
  onAddYear,
  ariaLabel,
}: YearSelectorProps) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');

  const nextDefault = years.length > 0 ? Math.max(...years) + 1 : new Date().getFullYear() + 1;

  const openAdd = () => {
    setDraft(String(Math.min(2100, Math.max(2000, nextDefault))));
    setAdding(true);
  };

  const commitAdd = () => {
    const num = Math.floor(Number(draft));
    if (Number.isFinite(num) && num >= 2000 && num <= 2100) {
      onAddYear(num);
      onChangeYear(num);
      setAdding(false);
    }
  };

  const addTitle =
    lang === 'de' ? 'Jahr hinzufügen' : lang === 'ar' ? 'إضافة سنة' : 'Yeni yıl ekle';

  return (
    <div className="inline-flex items-center gap-1.5 shrink-0">
      <select
        value={year}
        onChange={(e) => onChangeYear(Number(e.target.value))}
        aria-label={ariaLabel}
        className="px-3 py-2 text-sm font-mono font-medium bg-white border border-[#E2E5E9] rounded-xl text-[#14181F] tabular-nums"
      >
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>

      {!adding ? (
        <button
          type="button"
          onClick={openAdd}
          title={addTitle}
          aria-label={addTitle}
          className="w-9 h-9 rounded-full inline-flex items-center justify-center bg-white border border-[#E2E5E9] text-[#14181F] hover:border-[#E3010B] hover:text-[#E3010B] cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>
      ) : (
        <div className="inline-flex items-center gap-1 bg-white border border-[#E3010B]/50 rounded-xl px-1.5 py-1">
          <input
            type="number"
            min={2000}
            max={2100}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitAdd();
              } else if (e.key === 'Escape') {
                setAdding(false);
              }
            }}
            className="w-16 px-1.5 py-0.5 text-sm font-mono text-[#14181F] outline-none tabular-nums"
            autoFocus
          />
          <button
            type="button"
            onClick={commitAdd}
            className="w-7 h-7 rounded-full inline-flex items-center justify-center bg-[#15803D] text-white hover:bg-[#166534] cursor-pointer"
            aria-label="OK"
          >
            <Check className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setAdding(false)}
            className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[#525B68] hover:bg-[#F1F3F6] cursor-pointer"
            aria-label="Cancel"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
