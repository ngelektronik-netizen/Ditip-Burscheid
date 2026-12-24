import type { Language } from '../types';

export type CalendarCategory = 'de_holiday' | 'nrw_school' | 'religious' | 'tr_national' | 'event';

export interface CalendarMarker {
  id: string;
  date: string; // YYYY-MM-DD
  endDate?: string; // inclusive YYYY-MM-DD for ranges (school holidays)
  category: CalendarCategory;
  title: Record<Language, string>;
  subtitle?: Record<Language, string>;
}

export const CALENDAR_CATEGORY_META: Record<
  CalendarCategory,
  {
    color: string;
    softBg: string;
    border: string;
    text: string;
    label: Record<Language, string>;
  }
> = {
  de_holiday: {
    color: '#1D4ED8',
    softBg: '#EFF6FF',
    border: '#93C5FD',
    text: '#1E40AF',
    label: {
      tr: 'Almanya Resmi Tatil (NRW)',
      de: 'Feiertage (NRW)',
      ar: 'عطلات ألمانيا الرسمية',
    },
  },
  nrw_school: {
    color: '#D97706',
    softBg: '#FFFBEB',
    border: '#FCD34D',
    text: '#92400E',
    label: {
      tr: 'Okul Tatili (NRW)',
      de: 'Schulferien (NRW)',
      ar: 'عطلات المدارس (NRW)',
    },
  },
  religious: {
    color: '#15803D',
    softBg: '#F0FDF4',
    border: '#86EFAC',
    text: '#166534',
    label: {
      tr: 'Dini Gün & Geceler',
      de: 'Religiöse Tage & Nächte',
      ar: 'الأيام والليالي الدينية',
    },
  },
  tr_national: {
    color: '#E3010B',
    softBg: '#FEF2F2',
    border: '#FCA5A5',
    text: '#B80009',
    label: {
      tr: 'Türkiye Milli Günler',
      de: 'Türkische Nationaltage',
      ar: 'الأيام الوطنية التركية',
    },
  },
  event: {
    color: '#7C3AED',
    softBg: '#F5F3FF',
    border: '#C4B5FD',
    text: '#5B21B6',
    label: {
      tr: 'Dernek Etkinlikleri',
      de: 'Vereinsveranstaltungen',
      ar: 'فعاليات الجمعية',
    },
  },
};

function isoFromDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

/** Anonymous Gregorian / Meeus algorithm for Easter Sunday */
function getEasterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3 = March, 4 = April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

/** Official public holidays (Feiertage) in Nordrhein-Westfalen (NRW) */
export function getNrwPublicHolidays(year: number): CalendarMarker[] {
  const easter = getEasterSunday(year);
  const pad = (m: number, d: number) =>
    `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

  return [
    {
      id: `de_neujahr_${year}`,
      date: pad(1, 1),
      category: 'de_holiday',
      title: { tr: 'Yılbaşı', de: 'Neujahrstag', ar: 'رأس السنة الميلادية' },
    },
    {
      id: `de_karfreitag_${year}`,
      date: isoFromDate(addDays(easter, -2)),
      category: 'de_holiday',
      title: { tr: 'Kutsal Cuma', de: 'Karfreitag', ar: 'الجمعة العظيمة' },
    },
    {
      id: `de_ostermontag_${year}`,
      date: isoFromDate(addDays(easter, 1)),
      category: 'de_holiday',
      title: { tr: 'Paskalya Pazartesisi', de: 'Ostermontag', ar: 'إثنين الفصح' },
    },
    {
      id: `de_mai_${year}`,
      date: pad(5, 1),
      category: 'de_holiday',
      title: { tr: 'Emek ve Dayanışma Günü', de: 'Tag der Arbeit', ar: 'عيد العمال' },
    },
    {
      id: `de_himmelfahrt_${year}`,
      date: isoFromDate(addDays(easter, 39)),
      category: 'de_holiday',
      title: { tr: 'İsa’nın Göğe Yükselişi', de: 'Christi Himmelfahrt', ar: 'عيد الصعود' },
    },
    {
      id: `de_pfingstmontag_${year}`,
      date: isoFromDate(addDays(easter, 50)),
      category: 'de_holiday',
      title: { tr: 'Pentekost Pazartesisi', de: 'Pfingstmontag', ar: 'إثنين العنصرة' },
    },
    {
      id: `de_fronleichnam_${year}`,
      date: isoFromDate(addDays(easter, 60)),
      category: 'de_holiday',
      title: { tr: 'Katolik Yortusu (NRW)', de: 'Fronleichnam (NRW)', ar: 'عيد الجسد (NRW)' },
    },
    {
      id: `de_einheit_${year}`,
      date: pad(10, 3),
      category: 'de_holiday',
      title: { tr: 'Alman Birliği Günü', de: 'Tag der Deutschen Einheit', ar: 'يوم الوحدة الألمانية' },
    },
    {
      id: `de_allerheiligen_${year}`,
      date: pad(11, 1),
      category: 'de_holiday',
      title: { tr: 'Azizler Günü (NRW)', de: 'Allerheiligen (NRW)', ar: 'عيد جميع القديسين (NRW)' },
    },
    {
      id: `de_weih1_${year}`,
      date: pad(12, 25),
      category: 'de_holiday',
      title: { tr: 'Noel (1. Gün)', de: '1. Weihnachtstag', ar: 'عيد الميلاد (1)' },
    },
    {
      id: `de_weih2_${year}`,
      date: pad(12, 26),
      category: 'de_holiday',
      title: { tr: 'Noel (2. Gün)', de: '2. Weihnachtstag', ar: 'عيد الميلاد (2)' },
    },
  ];
}

/** Official NRW Schulferien ranges (2025–2028) */
const NRW_SCHOOL_HOLIDAYS: Array<{
  year: number;
  key: string;
  start: string;
  end: string;
  title: Record<Language, string>;
}> = [
  // 2025
  { year: 2025, key: 'w24', start: '2025-01-01', end: '2025-01-06', title: { tr: 'Kış / Noel Okul Tatili', de: 'Weihnachtsferien (NRW)', ar: 'عطلة الشتاء' } },
  { year: 2025, key: 'os', start: '2025-04-14', end: '2025-04-26', title: { tr: 'Paskalya Okul Tatili', de: 'Osterferien (NRW)', ar: 'عطلة الربيع' } },
  { year: 2025, key: 'pf', start: '2025-06-10', end: '2025-06-10', title: { tr: 'Pfingsten Okul Tatili', de: 'Pfingstferien (NRW)', ar: 'عطلة العنصرة' } },
  { year: 2025, key: 'so', start: '2025-07-14', end: '2025-08-26', title: { tr: 'Yaz Okul Tatili', de: 'Sommerferien (NRW)', ar: 'عطلة الصيف' } },
  { year: 2025, key: 'he', start: '2025-10-13', end: '2025-10-25', title: { tr: 'Sonbahar Okul Tatili', de: 'Herbstferien (NRW)', ar: 'عطلة الخريف' } },
  { year: 2025, key: 'we', start: '2025-12-22', end: '2025-12-31', title: { tr: 'Noel Okul Tatili', de: 'Weihnachtsferien (NRW)', ar: 'عطلة عيد الميلاد' } },

  // 2026
  { year: 2026, key: 'w25', start: '2026-01-01', end: '2026-01-06', title: { tr: 'Kış / Noel Okul Tatili', de: 'Weihnachtsferien (NRW)', ar: 'عطلة الشتاء' } },
  { year: 2026, key: 'os', start: '2026-03-30', end: '2026-04-11', title: { tr: 'Paskalya Okul Tatili', de: 'Osterferien (NRW)', ar: 'عطلة الربيع' } },
  { year: 2026, key: 'pf', start: '2026-05-26', end: '2026-05-26', title: { tr: 'Pfingsten Okul Tatili', de: 'Pfingstferien (NRW)', ar: 'عطلة العنصرة' } },
  { year: 2026, key: 'so', start: '2026-07-20', end: '2026-09-01', title: { tr: 'Yaz Okul Tatili', de: 'Sommerferien (NRW)', ar: 'عطلة الصيف' } },
  { year: 2026, key: 'he', start: '2026-10-17', end: '2026-10-31', title: { tr: 'Sonbahar Okul Tatili', de: 'Herbstferien (NRW)', ar: 'عطلة الخريف' } },
  { year: 2026, key: 'we', start: '2026-12-23', end: '2026-12-31', title: { tr: 'Noel Okul Tatili', de: 'Weihnachtsferien (NRW)', ar: 'عطلة عيد الميلاد' } },

  // 2027
  { year: 2027, key: 'w26', start: '2027-01-01', end: '2027-01-06', title: { tr: 'Kış / Noel Okul Tatili', de: 'Weihnachtsferien (NRW)', ar: 'عطلة الشتاء' } },
  { year: 2027, key: 'os', start: '2027-03-22', end: '2027-04-03', title: { tr: 'Paskalya Okul Tatili', de: 'Osterferien (NRW)', ar: 'عطلة الربيع' } },
  { year: 2027, key: 'pf', start: '2027-05-18', end: '2027-05-18', title: { tr: 'Pfingsten Okul Tatili', de: 'Pfingstferien (NRW)', ar: 'عطلة العنصرة' } },
  { year: 2027, key: 'so', start: '2027-07-19', end: '2027-08-31', title: { tr: 'Yaz Okul Tatili', de: 'Sommerferien (NRW)', ar: 'عطلة الصيف' } },
  { year: 2027, key: 'he', start: '2027-10-11', end: '2027-10-23', title: { tr: 'Sonbahar Okul Tatili', de: 'Herbstferien (NRW)', ar: 'عطلة الخريف' } },
  { year: 2027, key: 'we', start: '2027-12-24', end: '2027-12-31', title: { tr: 'Noel Okul Tatili', de: 'Weihnachtsferien (NRW)', ar: 'عطلة عيد الميلاد' } },

  // 2028
  { year: 2028, key: 'w27', start: '2028-01-01', end: '2028-01-08', title: { tr: 'Kış / Noel Okul Tatili', de: 'Weihnachtsferien (NRW)', ar: 'عطلة الشتاء' } },
  { year: 2028, key: 'os', start: '2028-04-10', end: '2028-04-22', title: { tr: 'Paskalya Okul Tatili', de: 'Osterferien (NRW)', ar: 'عطلة الربيع' } },
  { year: 2028, key: 'pf', start: '2028-06-06', end: '2028-06-06', title: { tr: 'Pfingsten Okul Tatili', de: 'Pfingstferien (NRW)', ar: 'عطلة العنصرة' } },
  { year: 2028, key: 'so', start: '2028-07-10', end: '2028-08-22', title: { tr: 'Yaz Okul Tatili', de: 'Sommerferien (NRW)', ar: 'عطلة الصيف' } },
  { year: 2028, key: 'he', start: '2028-10-02', end: '2028-10-14', title: { tr: 'Sonbahar Okul Tatili', de: 'Herbstferien (NRW)', ar: 'عطلة الخريف' } },
  { year: 2028, key: 'we', start: '2028-12-21', end: '2028-12-31', title: { tr: 'Noel Okul Tatili', de: 'Weihnachtsferien (NRW)', ar: 'عطلة عيد الميلاد' } },
];

export function getNrwSchoolHolidays(year: number): CalendarMarker[] {
  return NRW_SCHOOL_HOLIDAYS.filter((r) => r.year === year).map((r) => ({
    id: `nrw_sch_${r.year}_${r.key}`,
    date: r.start,
    endDate: r.end,
    category: 'nrw_school',
    title: r.title,
    subtitle: {
      tr: `${r.start.split('-').reverse().join('.')} – ${r.end.split('-').reverse().join('.')}`,
      de: `${r.start.split('-').reverse().join('.')} – ${r.end.split('-').reverse().join('.')}`,
      ar: `${r.start} – ${r.end}`,
    },
  }));
}

/** Turkish National Commemorative Days (Türkiye Milli Günler) */
export function getTurkishNationalDays(year: number): CalendarMarker[] {
  const pad = (m: number, d: number) =>
    `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

  return [
    {
      id: `tr_23nisan_${year}`,
      date: pad(4, 23),
      category: 'tr_national',
      title: {
        tr: '23 Nisan Ulusal Egemenlik ve Çocuk Bayramı',
        de: '23. April – Tag der nationalen Souveränität & des Kindes',
        ar: '23 أبريل – عيد السيادة الوطنية والطفل',
      },
    },
    {
      id: `tr_19mayis_${year}`,
      date: pad(5, 19),
      category: 'tr_national',
      title: {
        tr: '19 Mayıs Atatürk’ü Anma, Gençlik ve Spor Bayramı',
        de: '19. Mai – Tag der Jugend und des Sports',
        ar: '19 مايو – عيد الشباب والرياضة',
      },
    },
    {
      id: `tr_15temmuz_${year}`,
      date: pad(7, 15),
      category: 'tr_national',
      title: {
        tr: '15 Temmuz Demokrasi ve Milli Birlik Günü',
        de: '15. Juli – Tag der Demokratie und nationalen Einheit',
        ar: '15 يوليو – يوم الديمقراطية والوحدة الوطنية',
      },
    },
    {
      id: `tr_30agustos_${year}`,
      date: pad(8, 30),
      category: 'tr_national',
      title: {
        tr: '30 Ağustos Zafer Bayramı',
        de: '30. August – Tag des Sieges',
        ar: '30 أغسطس – عيد النصر',
      },
    },
    {
      id: `tr_29ekim_${year}`,
      date: pad(10, 29),
      category: 'tr_national',
      title: {
        tr: '29 Ekim Cumhuriyet Bayramı',
        de: '29. Oktober – Tag der Republik',
        ar: '29 أكتوبر – عيد الجمهورية',
      },
    },
    {
      id: `tr_10kasim_${year}`,
      date: pad(11, 10),
      category: 'tr_national',
      title: {
        tr: '10 Kasım Atatürk’ü Anma Günü',
        de: '10. November – Atatürk-Gedenktag',
        ar: '10 نوفمبر – ذكرى أتاتورك',
      },
    },
  ];
}
