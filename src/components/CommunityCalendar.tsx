import { useMemo, useState } from 'react';
import {
  Bell,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  ListFilter,
  MessageCircle,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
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
import type { CommunityEvent, EventCategory, Language } from '../types';

interface CommunityCalendarProps {
  lang: Language;
  events: CommunityEvent[];
  initialYear?: number;
  defaultView?: 'monthly' | 'yearly';
  canEditEvents?: boolean;
  onSaveEvent?: (
    data: Omit<CommunityEvent, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    editId?: string,
  ) => Promise<void>;
  onDeleteEvent?: (id: string) => Promise<void>;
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

const EVENT_CATS: EventCategory[] = ['religious', 'kermes', 'youth', 'women', 'meeting', 'education'];

const EVENT_CAT_LABELS: Record<EventCategory, Record<Language, string>> = {
  religious: { tr: 'Dini', de: 'Religiös', ar: 'ديني' },
  kermes: { tr: 'Kermes', de: 'Kermes', ar: 'بازار' },
  youth: { tr: 'Gençlik', de: 'Jugend', ar: 'الشباب' },
  women: { tr: 'Kadın Kolları', de: 'Frauen', ar: 'النساء' },
  meeting: { tr: 'Toplantı', de: 'Sitzung', ar: 'اجتماع' },
  education: { tr: 'Eğitim', de: 'Bildung', ar: 'تعليم' },
};

const REMINDER_OPTIONS: Array<{ key: string; label: Record<Language, string> }> = [
  { key: '1h', label: { tr: '1 Saat önce', de: '1 Std. vorher', ar: 'قبل ساعة' } },
  { key: '1d', label: { tr: '1 Gün önce', de: '1 Tag vorher', ar: 'قبل يوم' } },
  { key: '3d', label: { tr: '3 Gün önce', de: '3 Tage vorher', ar: 'قبل 3 أيام' } },
];

function toIso(y: number, mZero: number, d: number): string {
  return `${y}-${String(mZero + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function mondayOffset(year: number, monthZero: number): number {
  const dow = new Date(year, monthZero, 1).getDay();
  return (dow + 6) % 7;
}

function daysInMonth(year: number, monthZero: number): number {
  return new Date(year, monthZero + 1, 0).getDate();
}

export function CommunityCalendar({
  lang,
  events,
  initialYear,
  defaultView = 'monthly',
  canEditEvents = false,
  onSaveEvent,
  onDeleteEvent,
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

  // Event add / edit / delete modal state
  const [evtModalOpen, setEvtModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CommunityEvent | null>(null);
  const [evtTitle, setEvtTitle] = useState('');
  const [evtCat, setEvtCat] = useState<EventCategory>('religious');
  const [evtDate, setEvtDate] = useState(today);
  const [evtTime, setEvtTime] = useState('19:00');
  const [evtLocation, setEvtLocation] = useState('Massiefen 1, 51399 Burscheid');
  const [evtDesc, setEvtDesc] = useState('');
  const [evtReminders, setEvtReminders] = useState<string[]>(['1d']);
  const [savingEvt, setSavingEvt] = useState(false);
  const [remindToast, setRemindToast] = useState<{ title: string; waUrl: string } | null>(null);

  const markers = useMemo<CalendarMarker[]>(() => {
    const deHolidays = getNrwPublicHolidays(year);
    const school = getNrwSchoolHolidays(year);
    const trDays = getTurkishNationalDays(year);
    const relDays: CalendarMarker[] = getReligiousDaysForYear(year).map((rd) => ({
      id: rd.id,
      date: rd.date,
      category: 'religious',
      title: rd.title,
      subtitle: { tr: rd.hijriLabel, de: rd.hijriLabel, ar: rd.hijriLabel },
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

  const eventByMarkerId = useMemo(() => {
    const map = new Map<string, CommunityEvent>();
    for (const ev of events) map.set(`ev_${ev.id}`, ev);
    return map;
  }, [events]);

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

  const openAddEventForDate = (iso: string) => {
    setEditingEvent(null);
    setEvtTitle('');
    setEvtCat('religious');
    setEvtDate(iso);
    setEvtTime('19:00');
    setEvtLocation('Massiefen 1, 51399 Burscheid');
    setEvtDesc('');
    setEvtReminders(['1d']);
    setEvtModalOpen(true);
  };

  const openEditEvent = (ev: CommunityEvent) => {
    setEditingEvent(ev);
    setEvtTitle(ev.title);
    setEvtCat(ev.category);
    setEvtDate(ev.date);
    setEvtTime(ev.time || '');
    setEvtLocation(ev.location || '');
    setEvtDesc(ev.description || '');
    setEvtReminders(Array.isArray(ev.reminders) && ev.reminders.length ? ev.reminders : ['1d']);
    setEvtModalOpen(true);
  };

  const toggleReminderKey = (key: string) => {
    setEvtReminders((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const buildWhatsappUrl = (title: string, date: string, time?: string, location?: string, desc?: string, rems?: string[]) => {
    const remLabels = (rems || [])
      .map((rk) => REMINDER_OPTIONS.find((o) => o.key === rk)?.label[lang] || rk)
      .join(', ');
    const text = [
      `*DITIB-Burscheid Hatırlatma / Erinnerung*`,
      `📌 *${title}*`,
      `📅 ${formatDateDisplay(date, lang)}${time ? ` · ${time}` : ''}`,
      location ? `📍 ${location}` : '',
      desc || '',
      remLabels ? `⏰ ${remLabels}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  const triggerReminder = (ev: CommunityEvent) => {
    const waUrl = buildWhatsappUrl(ev.title, ev.date, ev.time, ev.location, ev.description, ev.reminders);
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') {
        try {
          new Notification(`DITIB-Burscheid: ${ev.title}`, {
            body: `${formatDateDisplay(ev.date, lang)} ${ev.time || ''} ${ev.location || ''}`.trim(),
            icon: '/app-icon.png',
          });
        } catch {
          // ignore
        }
      } else if (Notification.permission === 'default') {
        void Notification.requestPermission();
      }
    }
    setRemindToast({ title: ev.title, waUrl });
  };

  const handleSaveEventForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveEvent || !evtTitle.trim()) return;
    setSavingEvt(true);
    try {
      await onSaveEvent(
        {
          title: evtTitle.trim(),
          category: evtCat,
          date: evtDate,
          time: evtTime.trim(),
          location: evtLocation.trim(),
          description: evtDesc.trim(),
          reminders: evtReminders,
        },
        editingEvent?.id,
      );
      setEvtModalOpen(false);
    } finally {
      setSavingEvt(false);
    }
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
                      isToday ? 'bg-[#E3010B] text-white' : meta ? '' : 'text-[#14181F]'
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
                ? 'NRW Feiertage, Schulferien, islamische & türkische Gedenktage — Tag anklicken für Termin'
                : 'Almanya (NRW) resmi & okul tatilleri, dini ve milli günler — etkinlik eklemek için güne tıklayın'}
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

      {remindToast && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#F0FDF4] border border-[#15803D]/35 text-xs">
          <span className="font-semibold text-[#15803D] flex items-center gap-1.5">
            <Bell className="w-4 h-4" />
            {lang === 'de'
              ? `Erinnerung aktiviert: "${remindToast.title}"`
              : `Hatırlatma gönderildi: "${remindToast.title}"`}
          </span>
          <div className="flex items-center gap-2">
            <a
              href={remindToast.waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#15803D] text-white font-bold"
            >
              <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
            </a>
            <button
              type="button"
              onClick={() => setRemindToast(null)}
              className="p-1 text-[#525B68] hover:text-[#14181F] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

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
                  const ev = eventByMarkerId.get(m.id);
                  return (
                    <div
                      key={m.id}
                      style={{ backgroundColor: meta.softBg, borderColor: meta.border }}
                      className="rounded-xl border px-3 py-2 flex items-start justify-between gap-2"
                    >
                      <div className="flex items-start gap-2 min-w-0">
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
                      {ev && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => triggerReminder(ev)}
                            title="Hatırlat"
                            className="p-1 rounded text-[#15803D] hover:bg-white/70 cursor-pointer"
                          >
                            <Bell className="w-3.5 h-3.5" />
                          </button>
                          {canEditEvents && onSaveEvent && (
                            <button
                              type="button"
                              onClick={() => openEditEvent(ev)}
                              title="Düzenle"
                              className="p-1 rounded text-[#525B68] hover:bg-white/70 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canEditEvents && onDeleteEvent && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm('Bu etkinliği silmek istiyor musunuz?')) {
                                  void onDeleteEvent(ev.id);
                                }
                              }}
                              title="Sil"
                              className="p-1 rounded text-[#E3010B] hover:bg-white/70 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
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

      {/* Selected Day Detail Card (Click day -> Add / Edit / Delete / Remind) */}
      {selectedIso && (
        <div className="p-4 rounded-xl bg-[#F8F9FA] border border-[#E2E5E9] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#14181F] font-mono" dir="ltr">
              {formatDateDisplay(selectedIso, lang)}
            </h3>
            <div className="flex items-center gap-2">
              {canEditEvents && onSaveEvent && (
                <button
                  type="button"
                  onClick={() => openAddEventForDate(selectedIso)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {lang === 'de' ? 'Termin hinzufügen' : 'Etkinlik Ekle'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedIso(null)}
                className="p-1 rounded-lg text-[#525B68] hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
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
            <div className="space-y-2">
              {selectedItems.map((it) => {
                const meta = CALENDAR_CATEGORY_META[it.category];
                const ev = eventByMarkerId.get(it.id);
                return (
                  <div
                    key={it.id}
                    style={{ backgroundColor: meta.softBg, borderColor: meta.border }}
                    className="px-3 py-2.5 rounded-lg border flex flex-wrap items-start justify-between gap-2"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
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
                        {ev?.reminders && ev.reminders.length > 0 && (
                          <p className="text-[10px] text-[#525B68] mt-0.5">
                            ⏰ {ev.reminders.map((rk) => REMINDER_OPTIONS.find((o) => o.key === rk)?.label[lang] || rk).join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>
                    {ev && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => triggerReminder(ev)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-white border border-[#15803D]/35 text-[#15803D] rounded-lg hover:bg-[#F0FDF4] cursor-pointer"
                        >
                          <Bell className="w-3 h-3" />
                          {lang === 'de' ? 'Erinnern' : 'Hatırlat'}
                        </button>
                        {canEditEvents && onSaveEvent && (
                          <button
                            type="button"
                            onClick={() => openEditEvent(ev)}
                            className="p-1.5 rounded-lg bg-white border border-[#E2E5E9] text-[#525B68] hover:text-[#14181F] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canEditEvents && onDeleteEvent && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm('Bu etkinliği silmek istiyor musunuz?')) {
                                void onDeleteEvent(ev.id);
                              }
                            }}
                            className="p-1.5 rounded-lg bg-white border border-[#E3010B]/30 text-[#E3010B] hover:bg-[#FEF2F2] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Event Add / Edit Modal with Reminder Time Checkboxes */}
      {evtModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E5E9] rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E5E9]">
              <h3 className="text-base font-bold text-[#14181F]">
                {editingEvent
                  ? lang === 'de' ? 'Termin bearbeiten' : 'Etkinliği Düzenle'
                  : lang === 'de' ? 'Neuer Termin' : 'Yeni Etkinlik Ekle'}
              </h3>
              <button
                type="button"
                onClick={() => setEvtModalOpen(false)}
                className="text-[#525B68] hover:text-[#14181F] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEventForm} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'Titel' : 'Başlık'} *
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={evtTitle}
                  onChange={(e) => setEvtTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">
                    {lang === 'de' ? 'Kategorie' : 'Kategori'}
                  </label>
                  <select
                    value={evtCat}
                    onChange={(e) => setEvtCat(e.target.value as EventCategory)}
                    className="w-full px-2 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white"
                  >
                    {EVENT_CATS.map((c) => (
                      <option key={c} value={c}>{EVENT_CAT_LABELS[c][lang]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">
                    {lang === 'de' ? 'Datum' : 'Tarih'}
                  </label>
                  <input
                    type="date"
                    required
                    value={evtDate}
                    onChange={(e) => setEvtDate(e.target.value)}
                    className="w-full px-2 py-2 text-sm border border-[#E2E5E9] rounded-xl tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">
                    {lang === 'de' ? 'Uhrzeit' : 'Saat'}
                  </label>
                  <input
                    type="text"
                    value={evtTime}
                    onChange={(e) => setEvtTime(e.target.value)}
                    placeholder="19:00"
                    className="w-full px-2 py-2 text-sm border border-[#E2E5E9] rounded-xl font-mono"
                    dir="ltr"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'Ort' : 'Yer'}
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={evtLocation}
                  onChange={(e) => setEvtLocation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'Beschreibung' : 'Açıklama'}
                </label>
                <textarea
                  rows={2}
                  maxLength={1200}
                  value={evtDesc}
                  onChange={(e) => setEvtDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl"
                />
              </div>

              {/* Reminder Checkboxes */}
              <div className="p-3.5 rounded-xl bg-[#F8F9FA] border border-[#E2E5E9] space-y-2">
                <p className="text-xs font-bold text-[#14181F] flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-[#E3010B]" />
                  {lang === 'de' ? 'Erinnerungszeiten wählen:' : 'Hatırlatma zamanları:'}
                </p>
                <div className="flex flex-wrap gap-3 text-xs font-medium">
                  {REMINDER_OPTIONS.map((opt) => (
                    <label key={opt.key} className="inline-flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={evtReminders.includes(opt.key)}
                        onChange={() => toggleReminderKey(opt.key)}
                        className="w-4 h-4 accent-[#E3010B]"
                      />
                      <span>{opt.label[lang]}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E2E5E9]">
                <a
                  href={buildWhatsappUrl(evtTitle || 'Etkinlik', evtDate, evtTime, evtLocation, evtDesc, evtReminders)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#15803D] bg-[#F0FDF4] border border-[#15803D]/35 rounded-xl"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp {lang === 'de' ? 'Erinnerung' : 'Hatırlat'}
                </a>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEvtModalOpen(false)}
                    className="px-4 py-2 text-sm font-medium border border-[#E2E5E9] rounded-xl cursor-pointer"
                  >
                    {lang === 'de' ? 'Abbrechen' : 'İptal'}
                  </button>
                  <button
                    type="submit"
                    disabled={savingEvt}
                    className="px-4 py-2 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl disabled:opacity-60 cursor-pointer"
                  >
                    {savingEvt ? '...' : lang === 'de' ? 'Speichern' : 'Kaydet'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
