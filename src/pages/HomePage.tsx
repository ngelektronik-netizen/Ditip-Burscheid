import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Calendar,
  Check,
  Clock,
  Compass,
  Copy,
  ImagePlus,
  Images,
  Mail,
  MapPin,
  Megaphone,
  Moon,
  Phone,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { CommunityCalendar } from '../components/CommunityCalendar';
import { QiblaCompass } from '../components/QiblaCompass';
import { getSubTabTextColor, SubTabPaletteButton } from '../components/SubTabPaletteButton';
import type { Translations } from '../i18n';
import { compressImageFileToDataUrl, formatDateDisplay } from '../lib/format';
import { getDaysRemaining, type ReligiousDayItem } from '../lib/islamic';
import type { AppThemeMap } from '../lib/theme';
import { getAreaInlineStyle } from '../lib/theme';
import type {
  Announcement,
  CommunityEvent,
  GalleryPhoto,
  GitHubSyncStatus,
  Language,
  NavTab,
  PrayerTimes,
  PrivateConfig,
  PublicConfig,
  SyncLog,
} from '../types';
import { AssociationPage } from './AssociationPage';
import { BoardPage } from './BoardPage';
import { GalleryPage } from './GalleryPage';

export type HomeSubTab = 'board' | 'prayers' | 'religious' | 'association' | 'gallery';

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
  privateConfig: PrivateConfig;
  livePrayerTimes: PrayerTimes;
  prayerSource: 'diyanet' | 'manual';
  hijriDate?: string;
  religiousDays: ReligiousDayItem[];
  announcements: Announcement[];
  events: CommunityEvent[];
  galleryPhotos: GalleryPhoto[];
  syncLogs: SyncLog[];
  githubStatus: GitHubSyncStatus;
  themeMap: AppThemeMap;
  canEdit?: boolean;
  canEditBoard?: boolean;
  canEditAssociation?: boolean;
  canEditGallery?: boolean;
  heroMedia?: HomeHeroMedia | null;
  onChangeHeroMedia?: (next: HomeHeroMedia | null) => void;
  onNavigate: (tab: NavTab) => void;
  // Handlers for integrated sub-pages
  onSaveAnnouncement: (
    data: Omit<Announcement, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    editId?: string,
    notifyMembers?: boolean,
  ) => Promise<void>;
  onDeleteAnnouncement: (id: string) => Promise<void>;
  onTogglePin: (item: Announcement) => Promise<void>;
  onSavePublicConfig: (cfg: PublicConfig) => Promise<void>;
  onSavePrivateConfig: (cfg: PrivateConfig) => Promise<void>;
  onSaveEvent: (
    data: Omit<CommunityEvent, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    editId?: string,
  ) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
  onDownloadJsonBackup: () => void;
  onSeedPublicSamples: () => Promise<void>;
  onSaveGalleryPhotos: (next: GalleryPhoto[]) => void;
  // External sub-tab routing & coloring
  initialSubTab?: HomeSubTab;
  subTabTrigger?: number;
  subTabColors?: Record<string, string>;
  onChangeSubTabColor?: (key: string, color: string | null) => void;
  canEditColors?: boolean;
}

const PRAYER_ORDER = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

function parseMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return -1;
  return Number(m[1]) * 60 + Number(m[2]);
}

const SUB_TAB_ORDER: HomeSubTab[] = ['board', 'prayers', 'religious', 'association', 'gallery'];

const SUB_TAB_META: Record<
  HomeSubTab,
  { icon: typeof Megaphone; label: Record<Language, string> }
> = {
  board: {
    icon: Megaphone,
    label: { tr: 'Dijital Pano', de: 'Pinnwand', ar: 'لوحة الإعلانات' },
  },
  prayers: {
    icon: Clock,
    label: { tr: 'Namaz Vakitleri', de: 'Gebetszeiten', ar: 'أوقات الصلاة' },
  },
  religious: {
    icon: Moon,
    label: { tr: 'Dini Ay ve Günler', de: 'Religiöse Tage', ar: 'الأيام الدينية' },
  },
  association: {
    icon: Building2,
    label: { tr: 'Dernek Faaliyetleri', de: 'Vereinsaktivitäten', ar: 'أنشطة الجمعية' },
  },
  gallery: {
    icon: Images,
    label: { tr: 'Resim Galerisi', de: 'Bildergalerie', ar: 'معرض الصور' },
  },
};

export function HomePage({
  t,
  lang,
  config,
  privateConfig,
  livePrayerTimes,
  prayerSource,
  hijriDate,
  religiousDays,
  announcements,
  events,
  galleryPhotos,
  syncLogs,
  githubStatus,
  themeMap,
  canEdit = false,
  canEditBoard = false,
  canEditAssociation = false,
  canEditGallery = false,
  heroMedia,
  onChangeHeroMedia,
  onNavigate,
  onSaveAnnouncement,
  onDeleteAnnouncement,
  onTogglePin,
  onSavePublicConfig,
  onSavePrivateConfig,
  onSaveEvent,
  onDeleteEvent,
  onDownloadJsonBackup,
  onSeedPublicSamples,
  onSaveGalleryPhotos,
  initialSubTab,
  subTabTrigger,
  subTabColors = {},
  onChangeSubTabColor,
  canEditColors = false,
}: HomePageProps) {
  const [subTab, setSubTab] = useState<HomeSubTab>(initialSubTab || 'board');
  const [copiedIban, setCopiedIban] = useState(false);
  const [showMediaControls, setShowMediaControls] = useState(false);
  const heroInputRef = useRef<HTMLInputElement>(null);
  const subSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (subTabTrigger && initialSubTab) {
      setSubTab(initialSubTab);
      subSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [subTabTrigger, initialSubTab]);

  const jumpToSubTab = (target: HomeSubTab) => {
    setSubTab(target);
    setTimeout(() => {
      subSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const handleHeroFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onChangeHeroMedia) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 1400, 1000, 0.84);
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

  const handleCopyIban = async () => {
    try {
      await navigator.clipboard.writeText(config.iban);
      setCopiedIban(true);
      setTimeout(() => setCopiedIban(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted iframes
    }
  };

  const activeColor = subTabColors[`home:${subTab}`];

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
          } min-w-0 p-4 sm:p-8 lg:p-10 flex flex-col justify-between gap-5 sm:gap-6`}
        >
          <div className="space-y-4 sm:space-y-5 min-w-0">
            <div className="flex items-center justify-between gap-3 sm:gap-4 min-w-0">
              <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                <img
                  src="/assets/ditib-logo.png"
                  alt="DITIB Logo"
                  className="h-12 sm:h-16 w-auto object-contain shrink-0"
                  referrerPolicy="no-referrer"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium opacity-75">{t.homeWelcomeKicker}</p>
                  <h1 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight leading-tight break-words">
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
              onClick={() => jumpToSubTab('board')}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl transition-colors cursor-pointer"
            >
              {SUB_TAB_META.board.label[lang]}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => jumpToSubTab('prayers')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#14181F] bg-white border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] transition-colors cursor-pointer"
            >
              <Compass className="w-4 h-4 text-[#15803D]" />
              {SUB_TAB_META.prayers.label[lang]}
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
          <div className="lg:col-span-6 min-w-0 flex flex-col border-t lg:border-t-0 lg:border-s border-[#E2E5E9] bg-[#F8F9FA]">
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
                        <span>{lang === 'de' ? 'Größe' : lang === 'ar' ? 'الحجم' : 'Boyut'}</span>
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

      {/* Excel-style Registerkarte Sub-Tabs BELOW the Hero (NOT in the top bar!) */}
      <div ref={subSectionRef} className="scroll-mt-24 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CFD5DE] pt-1">
          <div className="flex items-end gap-1.5 overflow-x-auto no-scrollbar max-w-full">
            {SUB_TAB_ORDER.map((key) => {
              const meta = SUB_TAB_META[key];
              const Icon = meta.icon;
              const active = subTab === key;
              const bg = subTabColors[`home:${key}`];
              const txt = getSubTabTextColor(bg);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSubTab(key)}
                  style={
                    bg
                      ? {
                          backgroundColor: bg,
                          color: txt,
                          borderColor: active ? '#E3010B' : 'rgba(0,0,0,0.16)',
                          borderBottomColor: active ? bg : undefined,
                        }
                      : undefined
                  }
                  className={`inline-flex items-center gap-1.5 rounded-t-xl border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? `px-4 py-2.5 text-sm font-bold -mb-[1px] ${
                          bg ? 'ring-2 ring-[#E3010B]/30' : 'bg-white text-[#E3010B] border-[#CFD5DE] border-b-white'
                        }`
                      : `px-3 py-2 text-xs font-medium ${
                          bg ? 'opacity-85 hover:opacity-100' : 'bg-[#E9EDF3] text-[#374151] border-[#CFD5DE] hover:bg-white/80'
                        }`
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{meta.label[lang]}</span>
                </button>
              );
            })}
          </div>

          {canEditColors && onChangeSubTabColor && (
            <div className="pb-1.5 shrink-0">
              <SubTabPaletteButton
                lang={lang}
                label={SUB_TAB_META[subTab].label[lang]}
                value={activeColor}
                onChange={(hex) => onChangeSubTabColor(`home:${subTab}`, hex)}
              />
            </div>
          )}
        </div>

        {/* Sub-Tab 1: Dijital Pano */}
        {subTab === 'board' && (
          <BoardPage
            t={t}
            lang={lang}
            announcements={announcements}
            religiousDays={religiousDays}
            isAdmin={canEditBoard}
            onSaveAnnouncement={onSaveAnnouncement}
            onDeleteAnnouncement={onDeleteAnnouncement}
            onTogglePin={onTogglePin}
          />
        )}

        {/* Sub-Tab 2: Namaz Vakitleri + Kıble Pusulası + İletişim */}
        {subTab === 'prayers' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
              <section
                style={cardStyle}
                className="lg:col-span-8 min-w-0 bg-white border border-[#E2E5E9] rounded-2xl p-4 sm:p-6 flex flex-col justify-between gap-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <Clock className="w-4 h-4 text-[#E3010B] shrink-0" />
                    <h2 className="text-base font-semibold">DITIB {t.prayerTimesTitle}</h2>
                    <span className="text-xs opacity-70 break-words">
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
                          className={`font-mono text-xl sm:text-2xl font-semibold tabular-nums ${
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

              <section
                style={cardStyle}
                className="lg:col-span-4 min-w-0 bg-white border border-[#E2E5E9] rounded-2xl p-4 sm:p-5 flex flex-col items-center justify-between gap-2"
              >
                <div className="w-full flex items-center justify-between">
                  <h2 className="text-base font-semibold flex items-center gap-2">
                    <Compass className="w-4 h-4 text-[#15803D]" />
                    <span>{lang === 'de' ? 'Qibla-Kompass' : lang === 'ar' ? 'بوصلة القبلة' : 'Kıble Pusulası'}</span>
                  </h2>
                </div>
                <QiblaCompass lang={lang} compact />
              </section>
            </div>

            {/* Full Interactive Qibla Compass View */}
            <section className="bg-white border border-[#E2E5E9] rounded-2xl p-5 sm:p-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2 max-w-md">
                  <h3 className="text-base font-bold text-[#14181F]">
                    {lang === 'de' ? 'Qibla-Richtung (Burscheid)' : lang === 'ar' ? 'اتجاه القبلة' : 'Kıble Yönü (Burscheid)'}
                  </h3>
                  <p className="text-sm text-[#525B68] leading-relaxed">
                    {lang === 'de'
                      ? 'Die Qibla von Burscheid nach Mekka liegt bei ca. 127,6° (Südosten). Aktivieren Sie den Kompass für die Live-Ausrichtung auf dem Handy.'
                      : lang === 'ar'
                      ? 'اتجاه القبلة من بورشيد إلى مكة حوالي 127.6 درجة جنوب شرق.'
                      : 'Burscheid için Kâbe yönü yaklaşık 127,6° (Güneydoğu) açısındadır. Telefonunuzdan canlı pusula sensörünü açarak kıbleyi bulabilirsiniz.'}
                  </p>
                </div>
                <div className="flex justify-center">
                  <QiblaCompass lang={lang} />
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Sub-Tab 3: Dini Ay ve Günler + Takvim */}
        {subTab === 'religious' && (
          <div className="space-y-6">
            <section className="bg-white border border-[#E2E5E9] rounded-2xl p-4 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Moon className="w-5 h-5 text-[#15803D]" />
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-[#14181F]">
                    {lang === 'de'
                      ? 'Dini Ay ve Günler / Islamische Gedenktage'
                      : lang === 'ar'
                      ? 'الأشهر والأيام الدينية المباركة'
                      : 'Dini Ay ve Günler (Otomatik)'}
                  </h2>
                  <p className="text-xs text-[#525B68]">
                    {lang === 'de'
                      ? 'Kandil-Nächte, Ramadan, Feste und heilige Monate automatisch berechnet.'
                      : lang === 'ar'
                      ? 'ليالي القنديل وشهر رمضان والأعياد الدينية.'
                      : 'Üç aylar, kandil geceleri, Ramazan ve bayramlar Hicri takvimden otomatik hesaplanır.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {religiousDays.map((rd) => {
                  const days = getDaysRemaining(rd.date);
                  return (
                    <div
                      key={rd.id}
                      className="rounded-xl border border-[#15803D]/25 bg-[#F0FDF4]/60 p-4 flex flex-col justify-between gap-2"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#15803D]">
                          <span dir="ltr">{formatDateDisplay(rd.date, lang)}</span>
                          <span className="font-bold">
                            {days === 0
                              ? lang === 'de' ? 'Heute' : lang === 'ar' ? 'اليوم' : 'Bugün'
                              : days > 0
                              ? lang === 'de' ? `in ${days} Tg.` : lang === 'ar' ? `بعد ${days} ي` : `${days} gün kaldı`
                              : lang === 'de' ? 'Vergangen' : lang === 'ar' ? 'مضى' : 'Geçti'}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-[#14181F]">{rd.title[lang]}</h3>
                        <p className="text-xs text-[#15803D] font-medium">{rd.hijriLabel}</p>
                      </div>
                      <p className="text-xs text-[#525B68] leading-relaxed">{rd.description[lang]}</p>
                    </div>
                  );
                })}
              </div>
            </section>

            <CommunityCalendar lang={lang} events={events} defaultView="yearly" />
          </div>
        )}

        {/* Sub-Tab 4: Dernek Faaliyetleri + Etkinlik Takvimi */}
        {subTab === 'association' && (
          <div className="space-y-6">
            <CommunityCalendar lang={lang} events={events} defaultView="monthly" />
            <AssociationPage
              t={t}
              lang={lang}
              isAdmin={canEditAssociation}
              publicConfig={config}
              privateConfig={privateConfig}
              events={events}
              syncLogs={syncLogs}
              githubStatus={githubStatus}
              onSavePublicConfig={onSavePublicConfig}
              onSavePrivateConfig={onSavePrivateConfig}
              onSaveEvent={onSaveEvent}
              onDeleteEvent={onDeleteEvent}
              onDownloadJsonBackup={onDownloadJsonBackup}
              onSeedPublicSamples={onSeedPublicSamples}
            />
          </div>
        )}

        {/* Sub-Tab 5: Resim Galerisi */}
        {subTab === 'gallery' && (
          <GalleryPage
            lang={lang}
            photos={galleryPhotos}
            canEdit={canEditGallery}
            onChange={onSaveGalleryPhotos}
          />
        )}
      </div>

      {/* Contact & Donation Details Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pt-2">
        <section
          style={cardStyle}
          className="lg:col-span-8 min-w-0 bg-white border border-[#E2E5E9] rounded-2xl p-4 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E5E9]">
            <h2 className="text-base font-semibold">{t.contactTitle}</h2>
            <button
              type="button"
              onClick={() => jumpToSubTab('association')}
              className="text-xs font-semibold text-[#E3010B] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              {SUB_TAB_META.association.label[lang]}
            </button>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs opacity-70">{t.addressLabel}</dt>
              <dd className="font-medium mt-0.5">
                {config.legalName}
                <br />
                {config.street}, {config.postalCity}
              </dd>
            </div>
            <div className="space-y-2">
              <div>
                <dt className="text-xs opacity-70">{t.phoneLabel}</dt>
                <dd className="font-mono font-medium mt-0.5 tabular-nums" dir="ltr">
                  <a href={`tel:${config.phone.replace(/\s+/g, '')}`} className="hover:text-[#E3010B]">
                    {config.phone}
                  </a>
                </dd>
              </div>
              {config.publicEmail && (
                <div>
                  <dt className="text-xs opacity-70">{t.emailLabel}</dt>
                  <dd className="font-medium mt-0.5 flex items-center gap-1.5 min-w-0" dir="ltr">
                    <Mail className="w-3.5 h-3.5 opacity-60 shrink-0" />
                    <a href={`mailto:${config.publicEmail}`} className="hover:text-[#E3010B] truncate min-w-0">
                      {config.publicEmail}
                    </a>
                  </dd>
                </div>
              )}
            </div>
            {config.iban && (
              <div className="sm:col-span-2 pt-2 border-t border-[#E2E5E9]">
                <dt className="text-xs opacity-70">
                  {t.bankLabel}: {config.bankName}
                </dt>
                <dd className="mt-1 flex items-center justify-between gap-2 min-w-0 bg-[#F8F9FA] text-[#14181F] border border-[#E2E5E9] rounded-xl px-2.5 py-2">
                  <span className="font-mono text-xs truncate min-w-0 flex-1 tabular-nums" dir="ltr">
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
          className="lg:col-span-4 bg-white border border-[#E2E5E9] rounded-2xl p-6 space-y-2"
        >
          <h3 className="text-sm font-semibold">{t.funeralFundTitle}</h3>
          <p className="text-xs opacity-80 leading-relaxed">{config.funeralFundNote}</p>
        </section>
      </div>
    </div>
  );
}
