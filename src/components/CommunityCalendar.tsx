import { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, LayoutGrid, ListFilter, X } from 'lucide-react';
import { formatDateDisplay, todayIso } from '../lib/format';
import {
  CALENDAR_CATEGORY_META,
  type CalendarCategory,
  type CalendarMarker,
  getNrwPublicHolidays,
  getNrwSchoolHolidays,
  getTurkishNationalDays,
} from '../lib/holidays';
import { getReligiousDaysForYear } from '../lib/islamic';
import type { CommunityEvent, Language } from '../types';

interface CommunityCalendarProps {
  lang: Language;
  events: CommunityEvent[];
  initialYear?: number;
  defaultView?: 'monthly' | 'yearly';
}

const MONTH_NAMES: Record<Language, string[]> = {
  tr: ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'],
  de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
};

const WEEKDAYS_SHORT: Record<Language, string[]> = {
  tr: ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'],
  de: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'],
  ar: ['إث', 'ثل', 'أر', 'خم', 'جم', 'سب', 'أح'],
};

const ALL_CATEGORIES: CalendarCategory[] = [
  'de_holiday',
  'nrw_school',
  'religious',
  'tr_national',
  'event',
];

function toIso(y: number, mZero: number, d: number): string {
  return `${y}-${String(mZero + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function mondayOffset(year: number, monthZero: number): number {
  const dow = new Date(year, monthZero, 1).getDay(); // 0=Sun..6=Sat
  return (dow + 6) % 7; // 0=Mon..6=Sun
}

function daysInMonth(year: number, monthZero: number): number {
  return new Date(year, monthZero + 1, 0).getDate();
}

export function CommunityCalendar({
  lang,
  events,
  initialYear,
  defaultView = 'monthly',
}: CommunityCalendarProps) {
  const now = new Date();
  const today = todayIso();
  const [view, setView] = useState<'monthly' | 'yearly'>(defaultView);
  const [year, setYear] = useState<number>(initialYear || now.getFullYear());
  const [month, setMonth] = useState<number>(now.getMonth());
  const [activeCats, setActiveCats] = useState<Set<CalendarCategory>>(
    () => new Set(ALL_CATEGORIES),
  );
  const [selectedIso, setSelectedIso] = useState<string | null>(null);

  const markers = useMemo<CalendarMarker[]>(() => {
    const deHolidays = getNrwPublicHolidays(year);
    const school = getNrwSchoolHolidays(year);
    const trDays = getTurkishNationalDays(year);
    const relDays: CalendarMarker[] = getReligiousDaysForYear(year).map((rd) => ({
      id: rd.id,
      date: rd.date,
      category: 'religious',
      title: rd.title,
      subtitle: {
        tr: rd.hijriLabel,
        de: rd.hijriLabel,
        ar: rd.hijriLabel,
      },
    }));
    const clubEvents: CalendarMarker[] = events
      .filter((ev) => ev.date?.startsWith(`${year}-`))
      .map((ev) => ({
        id: `ev_${ev.id}`,
        date: ev.date,
        category: 'event',
        title: { tr: ev.title, de: ev.title, ar: ev.title },
        subtitle: ev.time || ev.location
          ? {
              tr: [ev.time, ev.location].filter(Boolean).join(' · '),
              de: [ev.time, ev.location].filter(Boolean).join(' · '),
              ar: [ev.time, ev.location].filter(Boolean).join(' · '),
            }
          : undefined,
      }));

    return [...deHolidays, ...school, ...relDays, ...trDays, ...clubEvents];
  }, [year, events]);

  const byDate = useMemo(() => {
    const map = new Map<string, CalendarMarker[]>();
    const add = (iso: string, marker: CalendarMarker) => {
      const list = map.get(iso);
      if (list) list.push(marker);
      else map.set(iso, [marker]);
    };

    for (const m of markers) {
      if (!activeCats.has(m.category)) continue;
      if (m.endDate && m.endDate > m.date) {
        const [sy, sm, sd] = m.date.split('-').map(Number);
        const [ey, em, ed] = m.endDate.split('-').map(Number);
        const cur = new Date(sy, sm - 1, sd);
        const end = new Date(ey, em - 1, ed);
        while (cur <= end) {
          add(toIso(cur.getFullYear(), cur.getMonth(), cur.getDate()), m);
          cur.setDate(cur.getDate() + 1);
        }
      } else {
        add(m.date, m);
      }
    }
    return map;
  }, [markers, activeCats]);

  const toggleCat = (cat: CalendarCategory) => {
    setActiveCats((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) {
        if (next.size > 1) next.delete(cat);
      } else {
        next.add(cat);
      }
      return next;
    });
  };

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };

  const selectedItems = selectedIso ? byDate.get(selectedIso) || [] : [];

  const getPrimaryCategory = (items: CalendarMarker[]): CalendarCategory | null => {
    const priority: CalendarCategory[] = ['de_holiday', 'religious', 'tr_national', 'event', 'nrw_school'];
    for (const p of priority) {
      if (items.some((x) => x.category === p)) return p;
    }
    return null;
  };

  const monthMarkersSummary = useMemo(() => {
    const prefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
    const list: CalendarMarker[] = [];
    const seen = new Set<string>();
    for (const m of markers) {
      if (!activeCats.has(m.category)) continue;
      const inMonth =
        m.date.startsWith(prefix) ||
        (m.endDate && m.endDate >= `${prefix}01` && m.date <= `${prefix}31`);
      if (inMonth && !seen.has(m.id)) {
        seen.add(m.id);
        list.push(m);
      }
    }
    return list.sort((a, b) => a.date.localeCompare(b.date));
  }, [markers, activeCats, year, month]);

  const renderMonthGrid = (y: number, m: number, compact = false) => {
    const offset = mondayOffset(y, m);
    const total = daysInMonth(y, m);
    const cells: Array<number | null> = [
      ...Array.from({ length: offset }, () => null),
      ...Array.from({ length: total }, (_, i) => i + 1),
    ];
    while (cells.length % 7 !== 0) cells.push(null);

    return (
      <div className="space-y-1">
        <div className="grid grid-cols-7 gap-0.5 text-center">
          {WEEKDAYS_SHORT[lang].map((wd) => (
            <div
              key={wd}
              className={`${
                compact ? 'text-[9px] py-0.5' : 'text-[11px] py-1.5'
              } font-semibold text-[#525B68]`}
            >
              {compact ? wd.slice(0, 2) : wd}
            </div>
          ))}
        </div>
        <div className={`grid grid-cols-7 ${compact ? 'gap-0.5' : 'gap-1'}`}>
          {cells.map((day, idx) => {
            if (day === null) return <div key={`empty_${idx}`} />;
            const iso = toIso(y, m, day);
            const items = byDate.get(iso) || [];
            const isToday = iso === today;
            const isSelected = iso === selectedIso;
            const primaryCat = getPrimaryCategory(items);
            const meta = primaryCat ? CALENDAR_CATEGORY_META[primaryCat] : null;
            const hasSchool = items.some((x) => x.category === 'nrw_school');
            const uniqueCats = Array.from(new Set(items.map((x) => x.category)));

            if (compact) {
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelectedIso(iso)}
                  style={
                    meta
                      ? { backgroundColor: meta.softBg, borderColor: meta.border, color: meta.text }
                      : undefined
                  }
                  className={`relative h-7 rounded-md border text-[10px] font-semibold flex flex-col items-center justify-center transition-all cursor-pointer ${
                    isSelected
                      ? 'ring-2 ring-[#E3010B] ring-offset-0'
                      : meta
                      ? ''
                      : 'bg-white border-transparent text-[#14181F] hover:bg-[#F1F3F6]'
                  } ${isToday ? 'ring-1 ring-[#14181F]' : ''}`}
                  title={items.map((it) => it.title[lang]).join('\n')}
                >
                  <span className="leading-none">{day}</span>
                  {uniqueCats.length > 0 && (
                    <span className="flex items-center gap-[2px] mt-0.5">
                      {uniqueCats.slice(0, 3).map((c) => (
                        <span
                          key={c}
                          className="w-1 h-1 rounded-full"
                          style={{ backgroundColor: CALENDAR_CATEGORY_META[c].color }}
                        />
                      ))}
                    </span>
                  )}
                </button>
              );
            }

            return (
              <button
                key={iso}
                type="button"
                onClick={() => setSelectedIso(iso)}
                style={
                  hasSchool && primaryCat === 'nrw_school'
                    ? { backgroundColor: CALENDAR_CATEGORY_META.nrw_school.softBg, borderColor: CALENDAR_CATEGORY_META.nrw_school.border }
                    : meta
                    ? { backgroundColor: meta.softBg, borderColor: meta.border }
                    : undefined
                }
                className={`min-h-[64px] sm:min-h-[78px] p-1.5 rounded-xl border text-start flex flex-col justify-between transition-all cursor-pointer ${
                  isSelected
                    ? 'ring-2 ring-[#E3010B]'
                    : meta
                    ? ''
                    : 'bg-[#F8F9FA]/70 border-[#E2E5E9] hover:bg-[#F1F3F6]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 w-full">
                  <span
                    className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold tabular-nums ${
                      isToday
                        ? 'bg-[#E3010B] text-white'
                        : meta
                        ? ''
                        : 'text-[#14181F]'
                    }`}
                    style={!isToday && meta ? { color: meta.text } : undefined}
                  >
                    {day}
                  </span>
                  {uniqueCats.length > 0 && (
                    <span className="flex items-center gap-0.5">
                      {uniqueCats.slice(0, 3).map((c) => (
                        <span
                          key={c}
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: CALENDAR_CATEGORY_META[c].color }}
                        />
                      ))}
                    </span>
                  )}
                </div>
                <div className="space-y-0.5 w-full overflow-hidden">
                  {items.slice(0, 2).map((it) => (
                    <div
                      key={it.id}
                      className="text-[9px] sm:text-[10px] font-semibold leading-tight truncate px-1 py-0.5 rounded"
                      style={{
                        backgroundColor: CALENDAR_CATEGORY_META[it.category].color,
                        color: '#FFFFFF',
                      }}
                    >
                      {it.title[lang]}
                    </div>
                  ))}
                  {items.length > 2 && (
                    <span className="text-[9px] font-bold text-[#525B68]">+{items.length - 2}</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <section className="bg-white border border-[#E2E5E9] rounded-2xl p-4 sm:p-6 space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarIcon className="w-5 h-5 text-[#E3010B] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[#14181F] truncate">
              {lang === 'de'
                ? 'Gemeinde- & Feiertagskalender'
                : lang === 'ar'
                ? 'التقويم السنوي والشهري'
                : 'Etkinlik, Tatil ve Dini Günler Takvimi'}
            </h2>
            <p className="text-xs text-[#525B68]">
              {lang === 'de'
                ? 'NRW Feiertage, Schulferien, islamische & türkische Gedenktage'
                : lang === 'ar'
                ? 'عطلات ألمانيا والمدارس والمناسبات الدينية والوطنية'
                : 'Almanya (NRW) resmi & okul tatilleri, dini günler ve Türkiye milli günleri'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E2E5E9] bg-[#F8F9FA] p-1">
            <button
              type="button"
              onClick={() => setView('monthly')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                view === 'monthly' ? 'bg-[#E3010B] text-white' : 'text-[#525B68] hover:text-[#14181F]'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              {lang === 'de' ? 'Monatlich' : lang === 'ar' ? 'شهري' : 'Aylık'}
            </button>
            <button
              type="button"
              onClick={() => setView('yearly')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                view === 'yearly' ? 'bg-[#E3010B] text-white' : 'text-[#525B68] hover:text-[#14181F]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              {lang === 'de' ? 'Jährlich' : lang === 'ar' ? 'سنوي' : 'Yıllık'}
            </button>
          </div>

          <div className="inline-flex items-center gap-1 bg-[#F8F9FA] border border-[#E2E5E9] rounded-xl p-1">
            <button
              type="button"
              onClick={() => (view === 'monthly' ? shiftMonth(-1) : setYear((y) => y - 1))}
              className="p-1.5 rounded-lg hover:bg-white text-[#14181F] cursor-pointer"
              aria-label="Prev"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 text-xs sm:text-sm font-bold font-mono tabular-nums text-[#14181F] min-w-[100px] text-center">
              {view === 'monthly' ? `${MONTH_NAMES[lang][month]} ${year}` : year}
            </span>
            <button
              type="button"
              onClick={() => (view === 'monthly' ? shiftMonth(1) : setYear((y) => y + 1))}
              className="p-1.5 rounded-lg hover:bg-white text-[#14181F] cursor-pointer"
              aria-label="Next"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Category Legend / Filters */}
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E2E5E9]">
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#525B68] me-1">
          <ListFilter className="w-3.5 h-3.5" />
          {lang === 'de' ? 'Filter:' : lang === 'ar' ? 'تصفية:' : 'Filtre:'}
        </span>
        {ALL_CATEGORIES.map((cat) => {
          const meta = CALENDAR_CATEGORY_META[cat];
          const active = activeCats.has(cat);
          return (
            <button
              key={cat}
              type="button"
              onClick={() => toggleCat(cat)}
              style={
                active
                  ? { backgroundColor: meta.softBg, borderColor: meta.color, color: meta.text }
                  : undefined
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer ${
                active ? '' : 'bg-[#F8F9FA] border-[#E2E5E9] text-[#525B68] opacity-55'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: meta.color }}
              />
              <span>{meta.label[lang]}</span>
            </button>
          );
        })}
      </div>

      {/* Calendar Body */}
      {view === 'monthly' ? (
        <div className="space-y-4">
          {renderMonthGrid(year, month, false)}

          {monthMarkersSummary.length > 0 && (
            <div className="pt-3 border-t border-[#E2E5E9] space-y-2">
              <h3 className="text-xs font-bold text-[#525B68] uppercase tracking-wide">
                {MONTH_NAMES[lang][month]} {year} ·{' '}
                {lang === 'de' ? 'Termine & Tage' : lang === 'ar' ? 'المناسبات' : 'Öne Çıkan Günler'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {monthMarkersSummary.map((m) => {
                  const meta = CALENDAR_CATEGORY_META[m.category];
                  return (
                    <div
                      key={m.id}
                      style={{ backgroundColor: meta.softBg, borderColor: meta.border }}
                      className="rounded-xl border px-3 py-2 flex items-start gap-2.5"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full mt-1 shrink-0"
                        style={{ backgroundColor: meta.color }}
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-mono font-semibold" style={{ color: meta.text }} dir="ltr">
                          {formatDateDisplay(m.date, lang)}
                          {m.endDate && m.endDate !== m.date ? ` – ${formatDateDisplay(m.endDate, lang)}` : ''}
                        </p>
                        <p className="text-xs font-bold text-[#14181F] leading-snug">{m.title[lang]}</p>
                        {m.subtitle?.[lang] && (
                          <p className="text-[11px] text-[#525B68]">{m.subtitle[lang]}</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {Array.from({ length: 12 }, (_, mIdx) => (
            <div
              key={mIdx}
              className="border border-[#E2E5E9] rounded-xl p-3 bg-[#F8F9FA]/50 space-y-2"
            >
              <button
                type="button"
                onClick={() => {
                  setMonth(mIdx);
                  setView('monthly');
                }}
                className="w-full flex items-center justify-between text-xs font-bold text-[#14181F] hover:text-[#E3010B] cursor-pointer"
              >
                <span>{MONTH_NAMES[lang][mIdx]}</span>
                <span className="font-mono text-[#525B68]">{year}</span>
              </button>
              {renderMonthGrid(year, mIdx, true)}
            </div>
          ))}
        </div>
      )}

      {/* Selected Day Detail Card */}
      {selectedIso && (
        <div className="p-4 rounded-xl bg-[#F8F9FA] border border-[#E2E5E9] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#14181F] font-mono" dir="ltr">
              {formatDateDisplay(selectedIso, lang)}
            </h3>
            <button
              type="button"
              onClick={() => setSelectedIso(null)}
              className="p-1 rounded-lg text-[#525B68] hover:bg-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {selectedItems.length === 0 ? (
            <p className="text-xs text-[#525B68]">
              {lang === 'de'
                ? 'Keine besonderen Termine an diesem Tag.'
                : lang === 'ar'
                ? 'لا توجد مناسبات في هذا اليوم.'
                : 'Bu gün için kayıtlı tatil veya etkinlik bulunmuyor.'}
            </p>
          ) : (
            <div className="space-y-1.5">
              {selectedItems.map((it) => {
                const meta = CALENDAR_CATEGORY_META[it.category];
                return (
                  <div
                    key={it.id}
                    style={{ backgroundColor: meta.softBg, borderColor: meta.border }}
                    className="px-3 py-2 rounded-lg border flex items-start gap-2.5"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full mt-1 shrink-0"
                      style={{ backgroundColor: meta.color }}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#14181F]">{it.title[lang]}</p>
                      <p className="text-[11px]" style={{ color: meta.text }}>
                        {meta.label[lang]}
                        {it.subtitle?.[lang] ? ` · ${it.subtitle[lang]}` : ''}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
