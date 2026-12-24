import { Calendar, Clock } from 'lucide-react';
import { QiblaCompass } from '../components/QiblaCompass';
import type { Translations } from '../i18n';
import { formatDateDisplay } from '../lib/format';
import { getDaysRemaining, type ReligiousDayItem } from '../lib/islamic';
import type { Language, PrayerTimes } from '../types';

interface QiblaPageProps {
  t: Translations;
  lang: Language;
  prayerTimes: PrayerTimes;
  prayerSource: 'diyanet' | 'manual';
  hijriDate?: string;
  religiousDays: ReligiousDayItem[];
}

export function QiblaPage({
  t,
  lang,
  prayerTimes,
  prayerSource,
  hijriDate,
  religiousDays,
}: QiblaPageProps) {
  const order = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 min-w-0 bg-white border border-[#E2E5E9] rounded-2xl p-4 sm:p-8 flex justify-center">
          <QiblaCompass lang={lang} />
        </section>

        <section className="lg:col-span-6 min-w-0 space-y-5 sm:space-y-6">
          {/* Prayer Times */}
          <div className="bg-white border border-[#E2E5E9] rounded-2xl p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E5E9]">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#E3010B]" />
                <h2 className="text-base font-semibold text-[#14181F]">
                  DITIB {t.prayerTimesTitle} · Burscheid
                </h2>
              </div>
              <span className="text-xs text-[#525B68]">
                {prayerSource === 'diyanet' ? 'Diyanet / DITIB' : 'Manuel'}
                {hijriDate ? ` · ${hijriDate}` : ''}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {order.map((k) => (
                <div key={k} className="bg-[#F8F9FA] border border-[#E2E5E9] rounded-xl p-3">
                  <p className="text-xs text-[#525B68]">{t[k]}</p>
                  <p className="font-mono text-lg font-semibold text-[#14181F] tabular-nums mt-0.5" dir="ltr">
                    {prayerTimes[k]}
                  </p>
                </div>
              ))}
            </div>
            <p className="text-xs text-[#525B68] tabular-nums" dir="ltr">
              {t.jumuah}: {prayerTimes.jumuah1} / {prayerTimes.jumuah2}
            </p>
          </div>

          {/* Upcoming Religious Days & Nights */}
          <div className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden">
            <div className="flex items-center gap-2 px-4 sm:px-6 py-4 border-b border-[#E2E5E9]">
              <Calendar className="w-4 h-4 text-[#E3010B] shrink-0" />
              <h2 className="text-base font-semibold text-[#14181F]">
                {lang === 'de'
                  ? 'Religiöse Feiertage & Nächte'
                  : lang === 'ar'
                  ? 'الأيام والليالي الدينية'
                  : 'Dini Gün ve Geceler'}
              </h2>
            </div>
            <div className="divide-y divide-[#E2E5E9] max-h-[380px] overflow-y-auto">
              {religiousDays.map((item) => {
                const days = getDaysRemaining(item.date);
                return (
                  <div key={item.id} className="px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#14181F]">{item.title[lang]}</p>
                      <p className="text-xs text-[#525B68]">{item.hijriLabel}</p>
                    </div>
                    <div className="text-end shrink-0">
                      <p className="font-mono text-xs font-semibold text-[#14181F] tabular-nums" dir="ltr">
                        {formatDateDisplay(item.date, lang)}
                      </p>
                      <p className={`text-[11px] font-medium ${days <= 7 ? 'text-[#E3010B]' : 'text-[#525B68]'}`}>
                        {days === 0
                          ? lang === 'de' ? 'Heute' : lang === 'ar' ? 'اليوم' : 'Bugün'
                          : lang === 'de'
                          ? `in ${days} Tg.`
                          : lang === 'ar'
                          ? `بعد ${days} يوم`
                          : `${days} gün`}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
