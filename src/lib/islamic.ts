import type { Language, PrayerTimes } from '../types';

// Burscheid, NRW coordinates & Kaaba coordinates
export const BURSCHEID_COORDS = { lat: 51.0886, lon: 7.1106 };
export const KAABA_COORDS = { lat: 21.4225, lon: 39.8262 };

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/**
 * Exact great-circle Qibla bearing in degrees clockwise from True North.
 * Burscheid -> Makkah is approx. 127.6° (Southeast).
 */
export function calculateQiblaBearing(
  lat = BURSCHEID_COORDS.lat,
  lon = BURSCHEID_COORDS.lon,
): number {
  const phi1 = toRad(lat);
  const phi2 = toRad(KAABA_COORDS.lat);
  const dLambda = toRad(KAABA_COORDS.lon - lon);
  const y = Math.sin(dLambda);
  const x = Math.cos(phi1) * Math.tan(phi2) - Math.sin(phi1) * Math.cos(dLambda);
  const deg = (toDeg(Math.atan2(y, x)) + 360) % 360;
  return Math.round(deg * 10) / 10;
}

export function calculateDistanceToKaabaKm(
  lat = BURSCHEID_COORDS.lat,
  lon = BURSCHEID_COORDS.lon,
): number {
  const R = 6371;
  const dLat = toRad(KAABA_COORDS.lat - lat);
  const dLon = toRad(KAABA_COORDS.lon - lon);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat)) * Math.cos(toRad(KAABA_COORDS.lat)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
 * Live Diyanet/DITIB (Method 13) daily prayer times for Burscheid via Aladhan public API,
 * cached per date in localStorage so it loads instantly and works offline.
 */
export async function fetchDitibBurscheidPrayerTimes(
  fallback: PrayerTimes,
): Promise<{ times: PrayerTimes; source: 'diyanet' | 'manual'; hijriDate?: string }> {
  const today = new Date();
  const dStr = `${String(today.getDate()).padStart(2, '0')}-${String(today.getMonth() + 1).padStart(
    2,
    '0',
  )}-${today.getFullYear()}`;
  const cacheKey = `ditib_prayer_${dStr}`;

  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached) as { times: PrayerTimes; hijriDate?: string };
      if (parsed?.times?.fajr) {
        return { times: parsed.times, source: 'diyanet', hijriDate: parsed.hijriDate };
      }
    }
  } catch {
    // ignore cache error
  }

  try {
    const url = `https://api.aladhan.com/v1/timingsByCity/${dStr}?city=Burscheid&country=Germany&method=13`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error('Prayer API error');
    const json = (await resp.json()) as {
      data?: {
        timings?: Record<string, string>;
        date?: { hijri?: { day?: string; month?: { en?: string }; year?: string } };
      };
    };
    const tm = json?.data?.timings;
    if (!tm?.Fajr) throw new Error('Missing timings');

    const clean = (v: string | undefined, fb: string) =>
      v ? v.split(' ')[0].trim().slice(0, 5) : fb;

    const times: PrayerTimes = {
      fajr: clean(tm.Fajr, fallback.fajr),
      sunrise: clean(tm.Sunrise, fallback.sunrise),
      dhuhr: clean(tm.Dhuhr, fallback.dhuhr),
      asr: clean(tm.Asr, fallback.asr),
      maghrib: clean(tm.Maghrib, fallback.maghrib),
      isha: clean(tm.Isha, fallback.isha),
      jumuah1: fallback.jumuah1 || '12:30',
      jumuah2: fallback.jumuah2 || '13:30',
    };

    const h = json?.data?.date?.hijri;
    const hijriDate = h?.day && h?.month?.en && h?.year ? `${h.day} ${h.month.en} ${h.year}` : undefined;

    try {
      localStorage.setItem(cacheKey, JSON.stringify({ times, hijriDate }));
    } catch {
      // ignore
    }

    return { times, source: 'diyanet', hijriDate };
  } catch {
    return { times: fallback, source: 'manual' };
  }
}

export interface ReligiousDayItem {
  id: string;
  date: string; // YYYY-MM-DD
  hijriLabel: string;
  title: Record<Language, string>;
  description: Record<Language, string>;
  type: 'kandil' | 'bayram' | 'month' | 'special';
}

// Official Hijri month/day mapping for Diyanet/DITIB religious days & nights
const HIJRI_RULES: Array<{
  key: string;
  month: number;
  day: number;
  type: ReligiousDayItem['type'];
  hijriLabel: string;
  title: Record<Language, string>;
  description: Record<Language, string>;
}> = [
  {
    key: 'hicri_yilbasi',
    month: 1,
    day: 1,
    type: 'month',
    hijriLabel: '1 Muharrem',
    title: { tr: 'Hicri Yılbaşı', de: 'Islamisches Neujahr', ar: 'رأس السنة الهجرية' },
    description: {
      tr: 'Muharrem ayının ve yeni Hicri yılın başlangıcı.',
      de: 'Beginn des Monats Muharram und des neuen islamischen Jahres.',
      ar: 'بداية شهر محرم والعام الهجري الجديد.',
    },
  },
  {
    key: 'asure',
    month: 1,
    day: 10,
    type: 'special',
    hijriLabel: '10 Muharrem',
    title: { tr: 'Aşure Günü', de: 'Aschura-Tag', ar: 'يوم عاشوراء' },
    description: {
      tr: 'Paylaşma, şükür ve dayanışma günü.',
      de: 'Tag der Dankbarkeit und des Teilens.',
      ar: 'يوم الصيام والشكر والتآخي.',
    },
  },
  {
    key: 'mevlid',
    month: 3,
    day: 12,
    type: 'kandil',
    hijriLabel: '12 Rebiülevvel',
    title: { tr: 'Mevlid Kandili', de: 'Mevlid-Nacht (Geburt des Propheten)', ar: 'المولد النبوي الشريف' },
    description: {
      tr: 'Peygamber Efendimizin (s.a.v.) veladet gecesi. Derneğimizde özel program düzenlenir.',
      de: 'Nacht der Geburt des Propheten Muhammad (s.a.w.). Besonderes Programm in unserer Moschee.',
      ar: 'ذكرى مولد النبي محمد ﷺ. برنامج خاص في المسجد.',
    },
  },
  {
    key: 'uc_aylar',
    month: 7,
    day: 1,
    type: 'month',
    hijriLabel: '1 Recep',
    title: { tr: 'Üç Aylar Başlangıcı', de: 'Beginn der drei gesegneten Monate', ar: 'بداية الأشهر الحرم (رجب)' },
    description: {
      tr: 'Recep, Şaban ve Ramazan aylarının manevi ikliminin başlangıcı.',
      de: 'Beginn der Monate Rajab, Schaban und Ramadan.',
      ar: 'بداية شهر رجب والأشهر المباركة.',
    },
  },
  {
    key: 'regaib',
    month: 7,
    day: 2,
    type: 'kandil',
    hijriLabel: 'Recep ilk Perşembe',
    title: { tr: 'Regaib Kandili', de: 'Regaib-Nacht', ar: 'ليلة الرغائب' },
    description: {
      tr: 'Rahmet ve mağfiret gecesi — dua ve sohbet programı.',
      de: 'Nacht der Barmherzigkeit — Gebets- und Vortragsprogramm.',
      ar: 'ليلة مباركة للدعاء والذكر.',
    },
  },
  {
    key: 'mirac',
    month: 7,
    day: 27,
    type: 'kandil',
    hijriLabel: '27 Recep',
    title: { tr: 'Miraç Kandili', de: 'Miradsch-Nacht', ar: 'ليلة الإسراء والمعراج' },
    description: {
      tr: 'İsra ve Miraç mucizesinin idrak edildiği mübarek gece.',
      de: 'Heilige Nacht der Nachtreise und Himmelfahrt.',
      ar: 'ذكرى الإسراء والمعراج المباركة.',
    },
  },
  {
    key: 'berat',
    month: 8,
    day: 15,
    type: 'kandil',
    hijriLabel: '15 Şaban',
    title: { tr: 'Berat Kandili', de: 'Berat-Nacht (Nacht der Vergebung)', ar: 'ليلة النصف من شعبان' },
    description: {
      tr: 'Af ve bağışlanma gecesi, Ramazan ayının müjdecisi.',
      de: 'Nacht der Vergebung und Vorbote des Ramadan.',
      ar: 'ليلة المباركة والمغفرة وقرب رمضان.',
    },
  },
  {
    key: 'ramazan_baslangic',
    month: 9,
    day: 1,
    type: 'month',
    hijriLabel: '1 Ramazan',
    title: { tr: 'Ramazan-ı Şerif Başlangıcı', de: 'Beginn des Ramadan', ar: 'بداية شهر رمضان المبارك' },
    description: {
      tr: 'On bir ayın sultanı Ramazan başladı. Teravih namazları derneğimizde kılınır.',
      de: 'Der gesegnete Monat Ramadan beginnt. Tarawih-Gebete in unserer Moschee.',
      ar: 'بداية شهر رمضان المبارك وصلاة التراويح في المسجد.',
    },
  },
  {
    key: 'kadir',
    month: 9,
    day: 27,
    type: 'kandil',
    hijriLabel: '27 Ramazan',
    title: { tr: 'Kadir Gecesi', de: 'Lailat al-Qadr (Nacht der Bestimmung)', ar: 'ليلة القدر' },
    description: {
      tr: 'Bin aydan daha hayırlı olan mübarek gece.',
      de: 'Die Nacht, die besser ist als tausend Monate.',
      ar: 'ليلة القدر خير من ألف شهر.',
    },
  },
  {
    key: 'ramazan_bayrami_1',
    month: 10,
    day: 1,
    type: 'bayram',
    hijriLabel: '1 Şevval',
    title: { tr: 'Ramazan Bayramı (1. Gün)', de: 'Zuckerfest / Eid al-Fitr (1. Tag)', ar: 'عيد الفطر (اليوم الأول)' },
    description: {
      tr: 'Bayram namazı ve cemaatle bayramlaşma programı.',
      de: 'Festgebet und gemeinsames Feiern in der Gemeinde.',
      ar: 'صلاة العيد والمعايدة في الجمعية.',
    },
  },
  {
    key: 'kurban_arefe',
    month: 12,
    day: 9,
    type: 'special',
    hijriLabel: '9 Zilhicce',
    title: { tr: 'Kurban Bayramı Arefesi', de: 'Arafat-Tag (Vorabend Eid al-Adha)', ar: 'يوم عرفة' },
    description: {
      tr: 'Arefe günü ve teşrik tekbirlerinin başlangıcı.',
      de: 'Tag von Arafat und Beginn der Taschriq-Takbire.',
      ar: 'يوم عرفة المبارك وبدء تكبيرات التشريق.',
    },
  },
  {
    key: 'kurban_bayrami_1',
    month: 12,
    day: 10,
    type: 'bayram',
    hijriLabel: '10 Zilhicce',
    title: { tr: 'Kurban Bayramı (1. Gün)', de: 'Opferfest / Eid al-Adha (1. Tag)', ar: 'عيد الأضحى (اليوم الأول)' },
    description: {
      tr: 'Bayram namazı, kurban vekâlet organizasyonu ve bayramlaşma.',
      de: 'Festgebet, Qurbani-Organisation und Gemeindefest.',
      ar: 'صلاة عيد الأضحى وتنظيم الأضاحي والمعايدة.',
    },
  },
];

function getHijriParts(date: Date): { month: number; day: number; year: number } | null {
  try {
    const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    });
    const parts = fmt.formatToParts(date);
    const day = Number(parts.find((p) => p.type === 'day')?.value || 0);
    const month = Number(parts.find((p) => p.type === 'month')?.value || 0);
    const year = Number(parts.find((p) => p.type === 'year')?.value || 0);
    if (!day || !month || !year) return null;
    return { month, day, year };
  } catch {
    return null;
  }
}

/**
 * Automatically computes upcoming Islamic religious days & nights (Dini Gün ve Geceler)
 * for the next 365 days using the browser's built-in Islamic Umm al-Qura calendar.
 */
export function getUpcomingReligiousDays(daysAhead = 370): ReligiousDayItem[] {
  const results: ReligiousDayItem[] = [];
  const start = new Date();
  start.setHours(12, 0, 0, 0);
  const seen = new Set<string>();

  for (let i = 0; i <= daysAhead; i += 1) {
    const d = new Date(start.getTime() + i * 86400000);
    const h = getHijriParts(d);
    if (!h) continue;
    const rule = HIJRI_RULES.find((r) => r.month === h.month && r.day === h.day);
    if (!rule) continue;
    const uniqueKey = `${rule.key}_${h.year}`;
    if (seen.has(uniqueKey)) continue;
    seen.add(uniqueKey);

    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate(),
    ).padStart(2, '0')}`;

    results.push({
      id: `rel_${uniqueKey}`,
      date: iso,
      hijriLabel: `${rule.hijriLabel} ${h.year}`,
      title: rule.title,
      description: rule.description,
      type: rule.type,
    });
  }

  return results.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Computes Islamic religious days & nights (Dini Gün ve Geceler) for a specific Gregorian year.
 */
export function getReligiousDaysForYear(year: number): ReligiousDayItem[] {
  const results: ReligiousDayItem[] = [];
  const start = new Date(year, 0, 1, 12, 0, 0);
  const end = new Date(year, 11, 31, 12, 0, 0);
  const seen = new Set<string>();

  for (let d = new Date(start); d <= end; d = new Date(d.getTime() + 86400000)) {
    const h = getHijriParts(d);
    if (!h) continue;
    const rule = HIJRI_RULES.find((r) => r.month === h.month && r.day === h.day);
    if (!rule) continue;
    const uniqueKey = `${rule.key}_${h.year}`;
    if (seen.has(uniqueKey)) continue;
    seen.add(uniqueKey);

    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate(),
    ).padStart(2, '0')}`;

    results.push({
      id: `rel_${uniqueKey}`,
      date: iso,
      hijriLabel: `${rule.hijriLabel} ${h.year}`,
      title: rule.title,
      description: rule.description,
      type: rule.type,
    });
  }

  return results.sort((a, b) => a.date.localeCompare(b.date));
}

export function getDaysRemaining(isoDate: string): number {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const [y, m, d] = isoDate.split('-').map(Number);
  const target = new Date(y, (m || 1) - 1, d || 1);
  return Math.round((target.getTime() - now.getTime()) / 86400000);
}
