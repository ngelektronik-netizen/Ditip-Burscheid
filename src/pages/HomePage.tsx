import { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Compass,
  Copy,
  ImagePlus,
  Mail,
  MapPin,
  Moon,
  Phone,
  Pin,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { QiblaCompass } from '../components/QiblaCompass';
import type { Translations } from '../i18n';
import { compressImageFileToDataUrl, formatDateDisplay } from '../lib/format';
import { getDaysRemaining, type ReligiousDayItem } from '../lib/islamic';
import type { AppThemeMap } from '../lib/theme';
import { getAreaInlineStyle } from '../lib/theme';
import type {
  Announcement,
  CommunityEvent,
  Language,
  NavTab,
  PrayerTimes,
  PublicConfig,
} from '../types';

export interface HomeHeroMedia {
  dataUrl: string;
  height: number;
  scale: number;
  fit: 'cover' | 'contain';
  posY: number;
}

interface HomePageProps {
  t: Translations;
  lang: Language;
  config: PublicConfig;
  livePrayerTimes: PrayerTimes;
  prayerSource: 'diyanet' | 'manual';
  hijriDate?: string;
  religiousDays: ReligiousDayItem[];
  announcements: Announcement[];
  events: CommunityEvent[];
  themeMap: AppThemeMap;
  canEdit?: boolean;
  heroMedia?: HomeHeroMedia | null;
  onChangeHeroMedia?: (next: HomeHeroMedia | null) => void;
  onNavigate: (tab: NavTab) => void;
}

const PRAYER_ORDER = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

function parseMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return -1;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function HomePage({
  t,
  lang,
  config,
  livePrayerTimes,
  prayerSource,
  hijriDate,
  religiousDays,
  announcements,
  events,
  themeMap,
  canEdit = false,
  heroMedia,
  onChangeHeroMedia,
  onNavigate,
}: HomePageProps) {
  const [copiedIban, setCopiedIban] = useState(false);
  const [showMediaControls, setShowMediaControls] = useState(false);
  const heroInputRef = useRef<HTMLInputElement>(null);

  const handleHeroFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onChangeHeroMedia) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 1400, 0.84);
      onChangeHeroMedia({
        dataUrl,
        height: heroMedia?.height ?? 340,
        scale: heroMedia?.scale ?? 100,
        fit: heroMedia?.fit ?? 'cover',
        posY: heroMedia?.posY ?? 50,
      });
      setShowMediaControls(true);
    } catch {
      // ignore invalid image
    }
  };

  const updateHeroMedia = (patch: Partial<HomeHeroMedia>) => {
    if (!heroMedia || !onChangeHeroMedia) return;
    onChangeHeroMedia({ ...heroMedia, ...patch });
  };

  const showRightHeroSlot = Boolean(heroMedia) || (canEdit && Boolean(onChangeHeroMedia));

  const headerStyle = getAreaInlineStyle(themeMap, 'home', 'header');
  const cardStyle = getAreaInlineStyle(themeMap, 'home', 'card');
  const btnStyle = getAreaInlineStyle(themeMap, 'home', 'button');

  const nextPrayerKey = useMemo(() => {
    const now = new Date();
    const curMin = now.getHours() * 60 + now.getMinutes();
    for (const key of PRAYER_ORDER) {
      const pm = parseMinutes(livePrayerTimes[key]);
      if (pm > curMin) return key;
    }
    return 'fajr';
  }, [livePrayerTimes]);

  const sortedAnnouncements = useMemo(() => {
    return [...announcements]
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.date.localeCompare(a.date);
      })
      .slice(0, 4);
  }, [announcements]);

  const nextReligious = useMemo(() => religiousDays.slice(0, 3), [religiousDays]);

  const upcomingEvents = useMemo(() => {
    return [...events].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  }, [events]);

  const handleCopyIban = async () => {
    try {
      await navigator.clipboard.writeText(config.iban);
      setCopiedIban(true);
      setTimeout(() => setCopiedIban(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted iframes
    }
  };

  return (
    <div className="space-y-6">
      {/* Institutional Hero Split */}
      <section
        style={headerStyle}
        className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch"
      >
        <div
          className={`${
            showRightHeroSlot ? 'lg:col-span-6' : 'lg:col-span-12'
          } p-6 sm:p-10 flex flex-col justify-between gap-6`}
        >
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <img
                  src="/assets/ditib-logo.png"
                  alt="DITIB Logo"
                  className="h-14 sm:h-16 w-auto object-contain shrink-0"
                  referrerPolicy="no-referrer"
                />
                <div className="min-w-0">
                  <p className="text-xs font-medium opacity-75">{t.homeWelcomeKicker}</p>
                  <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight leading-tight">
                    {config.clubName}
                  </h1>
                </div>
              </div>
              <img
                src="/assets/ditib-mosque-red.png"
                alt=""
                aria-hidden="true"
                className="hidden sm:block h-14 md:h-16 w-auto object-contain shrink-0 select-none"
              />
            </div>

            <div className="space-y-1.5 pt-4 border-t border-[#E2E5E9]">
              <p className="text-base sm:text-lg font-semibold">{config.legalName}</p>
              <p className="text-sm opacity-80 flex items-center gap-2">
                <MapPin className="w-4 h-4 shrink-0 text-[#E3010B]" />
                <span>
                  {config.street}, {config.postalCity}
                </span>
              </p>
              <p className="text-sm font-medium flex items-center gap-2">
                <Phone className="w-4 h-4 shrink-0 text-[#E3010B]" />
                <a
                  href={`tel:${config.phone.replace(/\s+/g, '')}`}
                  className="hover:text-[#E3010B] transition-colors font-mono tabular-nums"
                  dir="ltr"
                >
                  {t.phoneLabel}: {config.phone}
                </a>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="button"
              style={btnStyle}
              onClick={() => onNavigate('board')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl transition-colors cursor-pointer"
            >
              {t.navBoard}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('qibla')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#14181F] bg-white border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] transition-colors cursor-pointer"
            >
              <Compass className="w-4 h-4 text-[#15803D]" />
              {lang === 'de' ? 'Qibla' : lang === 'ar' ? 'القبلة' : 'Kıble'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('members')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#14181F] bg-white border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] transition-colors cursor-pointer"
            >
              {t.navMembers}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('kasse')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#14181F] bg-white border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] transition-colors cursor-pointer"
            >
              {t.navKasse}
            </button>
          </div>
        </div>

        {showRightHeroSlot && (
          <div className="lg:col-span-6 flex flex-col border-t lg:border-t-0 lg:border-s border-[#E2E5E9] bg-[#F8F9FA]">
            <input
              ref={heroInputRef}
              type="file"
              accept="image/*"
              onChange={handleHeroFile}
              className="hidden"
            />
            {heroMedia ? (
              <>
                <div
                  className="relative w-full overflow-hidden bg-[#ECEFF3] flex items-center justify-center"
                  style={{ height: `${heroMedia.height}px` }}
                >
                  <img
                    src={heroMedia.dataUrl}
                    alt={config.clubName}
                    className="w-full h-full transition-transform duration-150"
                    style={{
                      objectFit: heroMedia.fit,
                      objectPosition: `50% ${heroMedia.posY}%`,
                      transform: `scale(${heroMedia.scale / 100})`,
                    }}
                  />
                  {canEdit && onChangeHeroMedia && (
                    <div className="absolute bottom-3 end-3 flex items-center gap-1.5 bg-white/95 backdrop-blur border border-[#E2E5E9] rounded-xl p-1 shadow-sm">
                      <button
                        type="button"
                        onClick={() => setShowMediaControls((v) => !v)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          showMediaControls
                            ? 'bg-[#14181F] text-white'
                            : 'text-[#14181F] hover:bg-[#F1F3F6]'
                        }`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>
                          {lang === 'de' ? 'Größe' : lang === 'ar' ? 'الحجم' : 'Boyut'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => heroInputRef.current?.click()}
                        title={lang === 'de' ? 'Bild ändern' : lang === 'ar' ? 'تغيير الصورة' : 'Resmi değiştir'}
                        className="p-1.5 rounded-lg text-[#14181F] hover:bg-[#F1F3F6] cursor-pointer"
                      >
                        <ImagePlus className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowMediaControls(false);
                          onChangeHeroMedia(null);
                        }}
                        title={lang === 'de' ? 'Bild entfernen' : lang === 'ar' ? 'حذف الصورة' : 'Resmi kaldır'}
                        className="p-1.5 rounded-lg text-[#E3010B] hover:bg-[#FEF2F2] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {canEdit && onChangeHeroMedia && showMediaControls && (
                  <div className="p-4 border-t border-[#E2E5E9] bg-white grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="flex justify-between font-medium text-[#525B68]">
                        <span>{lang === 'de' ? 'Höhe' : lang === 'ar' ? 'الارتفاع' : 'Yükseklik'}</span>
                        <span className="font-mono text-[#14181F]">{heroMedia.height}px</span>
                      </span>
                      <input
                        type="range"
                        min={180}
                        max={560}
                        step={10}
                        value={heroMedia.height}
                        onChange={(e) => updateHeroMedia({ height: Number(e.target.value) })}
                        className="w-full accent-[#E3010B]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="flex justify-between font-medium text-[#525B68]">
                        <span>{lang === 'de' ? 'Zoom / Größe' : lang === 'ar' ? 'التكبير' : 'Boyut / Zoom'}</span>
                        <span className="font-mono text-[#14181F]">{heroMedia.scale}%</span>
                      </span>
                      <input
                        type="range"
                        min={50}
                        max={200}
                        step={5}
                        value={heroMedia.scale}
                        onChange={(e) => updateHeroMedia({ scale: Number(e.target.value) })}
                        className="w-full accent-[#E3010B]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="flex justify-between font-medium text-[#525B68]">
                        <span>{lang === 'de' ? 'Position' : lang === 'ar' ? 'الموضع' : 'Dikey Konum'}</span>
                        <span className="font-mono text-[#14181F]">{heroMedia.posY}%</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={2}
                        value={heroMedia.posY}
                        onChange={(e) => updateHeroMedia({ posY: Number(e.target.value) })}
                        className="w-full accent-[#E3010B]"
                      />
                    </label>
                    <div className="space-y-1">
                      <span className="block font-medium text-[#525B68]">
                        {lang === 'de' ? 'Anpassung' : lang === 'ar' ? 'الملاءمة' : 'Sığdırma'}
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateHeroMedia({ fit: 'cover' })}
                          className={`py-1.5 rounded-lg border font-semibold cursor-pointer ${
                            heroMedia.fit === 'cover'
                              ? 'bg-[#E3010B] border-[#E3010B] text-white'
                              : 'bg-white border-[#E2E5E9] text-[#525B68]'
                          }`}
                        >
                          {lang === 'de' ? 'Füllen' : lang === 'ar' ? 'ملء' : 'Kapla'}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateHeroMedia({ fit: 'contain' })}
                          className={`py-1.5 rounded-lg border font-semibold cursor-pointer ${
                            heroMedia.fit === 'contain'
                              ? 'bg-[#E3010B] border-[#E3010B] text-white'
                              : 'bg-white border-[#E2E5E9] text-[#525B68]'
                          }`}
                        >
                          {lang === 'de' ? 'Einpassen' : lang === 'ar' ? 'احتواء' : 'Sığdır'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="flex-1 min-h-[260px] lg:min-h-[340px] p-6 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => heroInputRef.current?.click()}
                  className="w-full h-full min-h-[220px] rounded-2xl border-2 border-dashed border-[#E3010B]/40 bg-[#FEF2F2]/40 hover:bg-[#FEF2F2] text-[#E3010B] flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <ImagePlus className="w-8 h-8" />
                  <span className="text-sm font-semibold">
                    {lang === 'de'
                      ? 'Bild hier hinzufügen & Größe anpassen'
                      : lang === 'ar'
                      ? 'أضف صورة هنا وعدّل حجمها'
                      : 'Buraya Resim Ekle ve Boyutunu Ayarla'}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* DITIB Prayer Times + Compact Qibla Compass Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section
          style={cardStyle}
          className="lg:col-span-8 bg-white border border-[#E2E5E9] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Clock className="w-4 h-4 text-[#E3010B]" />
              <h2 className="text-base font-semibold">DITIB {t.prayerTimesTitle}</h2>
              <span className="text-xs opacity-70">
                · {config.prayerCity} · {prayerSource === 'diyanet' ? 'Diyanet / DITIB' : 'Manuel'}
                {hijriDate ? ` · ${hijriDate}` : ''}
              </span>
            </div>
            <p className="text-xs opacity-80 tabular-nums font-medium" dir="ltr">
              {t.jumuah}: {livePrayerTimes.jumuah1} / {livePrayerTimes.jumuah2}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {PRAYER_ORDER.map((key) => {
              const isNext = nextPrayerKey === key;
              return (
                <div
                  key={key}
                  className={`p-3.5 rounded-xl border flex flex-col gap-1 ${
                    isNext
                      ? 'bg-[#FDF2F2] border-[#E3010B]/40 text-[#14181F]'
                      : 'bg-[#F8F9FA] border-[#E2E5E9] text-[#14181F]'
                  }`}
                >
                  <span className="text-xs font-medium text-[#525B68]">
                    {t[key]}
                    {isNext ? ` · ${t.nextPrayerLabel}` : ''}
                  </span>
                  <span
                    className={`font-mono text-2xl font-semibold tabular-nums ${
                      isNext ? 'text-[#E3010B]' : 'text-[#14181F]'
                    }`}
                    dir="ltr"
                  >
                    {livePrayerTimes[key]}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Compact Qibla Compass Card */}
        <section
          style={cardStyle}
          className="lg:col-span-4 bg-white border border-[#E2E5E9] rounded-2xl p-5 flex flex-col items-center justify-between gap-2"
        >
          <div className="w-full flex items-center justify-between">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#15803D]" />
              <span>{lang === 'de' ? 'Qibla-Kompass' : lang === 'ar' ? 'بوصلة القبلة' : 'Kıble Pusulası'}</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('qibla')}
              className="text-xs font-semibold text-[#E3010B] hover:underline cursor-pointer"
            >
              {t.viewAll}
            </button>
          </div>
          <QiblaCompass lang={lang} compact />
        </section>
      </div>

      {/* Digital Noticeboard Preview (with Automatic Religious Days!) + Kontaktdaten */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          style={cardStyle}
          className="lg:col-span-8 bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden"
        >
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E5E9]">
            <h2 className="text-base font-semibold">{t.latestBoardTitle}</h2>
            <button
              type="button"
              onClick={() => onNavigate('board')}
              className="text-xs font-semibold text-[#E3010B] hover:underline whitespace-nowrap cursor-pointer"
            >
              {t.viewAll}
            </button>
          </div>

          {/* Automatic Religious Days & Nights Strip inside Digital Noticeboard */}
          {nextReligious.length > 0 && (
            <div className="px-6 py-4 bg-[#F0FDF4]/60 border-b border-[#E2E5E9] space-y-2.5">
              <p className="text-xs font-semibold text-[#15803D] flex items-center gap-1.5">
                <Moon className="w-3.5 h-3.5" />
                {lang === 'de'
                  ? 'Nächste religiöse Tage & Nächte (automatisch)'
                  : lang === 'ar'
                  ? 'الأيام والليالي الدينية القادمة (تلقائي)'
                  : 'Yaklaşan Dini Gün ve Geceler (Otomatik)'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {nextReligious.map((rd) => {
                  const days = getDaysRemaining(rd.date);
                  return (
                    <div
                      key={rd.id}
                      className="bg-white border border-[#15803D]/25 rounded-xl px-3.5 py-2.5 text-[#14181F]"
                    >
                      <div className="text-[11px] font-mono text-[#15803D] tabular-nums" dir="ltr">
                        {formatDateDisplay(rd.date, lang)} ·{' '}
                        {days === 0
                          ? lang === 'de' ? 'Heute' : lang === 'ar' ? 'اليوم' : 'Bugün'
                          : lang === 'de' ? `${days} Tg.` : lang === 'ar' ? `${days} ي` : `${days} gün`}
                      </div>
                      <p className="text-xs font-semibold mt-0.5">{rd.title[lang]}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {sortedAnnouncements.length === 0 ? (
            <p className="p-6 text-sm opacity-75">{t.emptyBoard}</p>
          ) : (
            <div className="divide-y divide-[#E2E5E9]">
              {sortedAnnouncements.map((item) => (
                <article key={item.id} className="p-6 space-y-2 hover:bg-[#F8F9FA]/60 transition-colors">
                  <div className="flex flex-wrap items-center gap-2 text-xs opacity-70">
                    {item.pinned && (
                      <>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#E3010B]">
                          <Pin className="w-3 h-3" />
                          {t.pinnedLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span>{t.annCategories[item.category]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatDateDisplay(item.date, lang)}</span>
                    {item.authorName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{item.authorName}</span>
                      </>
                    )}
                  </div>
                  <h3 className="text-base font-semibold">{item.title}</h3>
                  <p className="text-sm opacity-80 leading-relaxed whitespace-pre-line max-w-3xl">
                    {item.body}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Kontaktdaten sidebar */}
        <aside className="lg:col-span-4 space-y-6">
          <section
            style={cardStyle}
            className="bg-white border border-[#E2E5E9] rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-base font-semibold pb-3 border-b border-[#E2E5E9]">
              {t.contactTitle}
            </h2>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs opacity-70">{t.addressLabel}</dt>
                <dd className="font-medium mt-0.5">
                  {config.legalName}
                  <br />
                  {config.street}
                  <br />
                  {config.postalCity}
                </dd>
              </div>
              <div className="pt-2 border-t border-[#E2E5E9]">
                <dt className="text-xs opacity-70">{t.phoneLabel}</dt>
                <dd className="font-mono font-medium mt-0.5 tabular-nums" dir="ltr">
                  <a href={`tel:${config.phone.replace(/\s+/g, '')}`} className="hover:text-[#E3010B]">
                    {config.phone}
                  </a>
                </dd>
              </div>
              {config.publicEmail && (
                <div className="pt-2 border-t border-[#E2E5E9]">
                  <dt className="text-xs opacity-70">{t.emailLabel}</dt>
                  <dd className="font-medium mt-0.5 flex items-center gap-1.5" dir="ltr">
                    <Mail className="w-3.5 h-3.5 opacity-60 shrink-0" />
                    <a href={`mailto:${config.publicEmail}`} className="hover:text-[#E3010B] truncate">
                      {config.publicEmail}
                    </a>
                  </dd>
                </div>
              )}
              {config.openingHours && (
                <div className="pt-2 border-t border-[#E2E5E9]">
                  <dt className="text-xs opacity-70">{t.openingHoursLabel}</dt>
                  <dd className="mt-0.5">{config.openingHours}</dd>
                </div>
              )}
              {config.iban && (
                <div className="pt-2 border-t border-[#E2E5E9]">
                  <dt className="text-xs opacity-70">
                    {t.bankLabel}: {config.bankName}
                  </dt>
                  <dd className="mt-1 flex items-center justify-between gap-2 bg-[#F8F9FA] text-[#14181F] border border-[#E2E5E9] rounded-xl px-2.5 py-2">
                    <span className="font-mono text-xs truncate tabular-nums" dir="ltr">
                      {config.iban}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyIban}
                      className="text-[#525B68] hover:text-[#14181F] shrink-0 cursor-pointer"
                      aria-label="Copy IBAN"
                    >
                      {copiedIban ? (
                        <Check className="w-3.5 h-3.5 text-[#15803D]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </dd>
                  {config.bic && (
                    <p className="text-xs font-mono opacity-70 mt-1" dir="ltr">
                      {t.bicLabel}: {config.bic}
                    </p>
                  )}
                </div>
              )}
            </dl>
          </section>

          <section
            style={cardStyle}
            className="bg-white border border-[#E2E5E9] rounded-2xl p-6 space-y-2"
          >
            <h3 className="text-sm font-semibold">{t.funeralFundTitle}</h3>
            <p className="text-xs opacity-80 leading-relaxed">{config.funeralFundNote}</p>
          </section>
        </aside>
      </div>

      {/* Events Section (Full width — tea room photo removed as requested) */}
      <section
        style={cardStyle}
        className="bg-white border border-[#E2E5E9] rounded-2xl flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E5E9]">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#E3010B]" />
            <h2 className="text-base font-semibold">{t.upcomingEventsTitle}</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('association')}
            className="text-xs font-semibold text-[#E3010B] hover:underline whitespace-nowrap cursor-pointer"
          >
            {t.viewAll}
          </button>
        </div>
        {upcomingEvents.length === 0 ? (
          <p className="p-6 text-sm opacity-75">{t.noRecordsLabel}</p>
        ) : (
          <div className="divide-y divide-[#E2E5E9]">
            {upcomingEvents.map((ev) => (
              <div key={ev.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-xs opacity-70">
                    {t.evtCategories[ev.category]}
                    {ev.location ? ` · ${ev.location}` : ''}
                  </p>
                  <h3 className="text-sm font-semibold">{ev.title}</h3>
                  {ev.description && <p className="text-xs opacity-80">{ev.description}</p>}
                </div>
                <div className="text-xs font-mono font-medium tabular-nums shrink-0" dir="ltr">
                  {formatDateDisplay(ev.date, lang)}
                  {ev.time ? ` · ${ev.time}` : ''}
                </div>
              </div>
            ))}
          </div>
        )} 
      </section>
    </div>
  );
}
