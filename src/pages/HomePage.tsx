import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Building2,
  Calendar,
  Check,
  Clock,
  Compass,
  Copy,
  Flower2,
  ImagePlus,
  Images,
  Mail,
  MapPin,
  Megaphone,
  Moon,
  Pencil,
  Phone,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CommunityCalendar } from '../components/CommunityCalendar';
import { QiblaCompass } from '../components/QiblaCompass';
import { getSubTabTextColor, SubTabPaletteButton } from '../components/SubTabPaletteButton';
import mosqueLogo3d from '../assets/images/mosque_logo_3d_transparent.png';
import type { Translations } from '../i18n';
import { compressImageFileToDataUrl, formatDateDisplay } from '../lib/format';
import { getDaysRemaining, type ReligiousDayItem } from '../lib/islamic';
import { mergeHomeSubOrderWithDefaults } from '../lib/order';
import type { AppThemeMap } from '../lib/theme';
import { getAreaInlineStyle } from '../lib/theme';
import type {
  Announcement,
  CommunityEvent,
  GalleryPhoto,
  GitHubSyncStatus,
  HomeSubTab,
  Language,
  MemorialEntry,
  MemorialSettings,
  NavTab,
  NotifyChannels,
  PrayerTimes,
  PrivateConfig,
  PublicConfig,
  SyncLog,
} from '../types';
import { AssociationPage } from './AssociationPage';
import { BoardPage } from './BoardPage';
import { GalleryPage } from './GalleryPage';
import { DEFAULT_MEMORIAL_SETTINGS, MemorialPage } from './MemorialPage';
import { QuranElifbaPage } from './QuranElifbaPage';

export type { HomeSubTab };

export interface HomeHeroMedia {
  dataUrl: string;
  height: number;
  scale: number;
  fit: 'cover' | 'contain';
  posY: number;
  opacity?: number;
  rightLogoDataUrl?: string;
  heroExtraText?: string;
  heroKicker?: string;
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
  memorialEntries?: MemorialEntry[];
  memorialSettings?: MemorialSettings;
  syncLogs: SyncLog[];
  githubStatus: GitHubSyncStatus;
  themeMap: AppThemeMap;
  canEdit?: boolean;
  canEditBoard?: boolean;
  canEditAssociation?: boolean;
  canEditGallery?: boolean;
  canEditMemorial?: boolean;
  heroMedia?: HomeHeroMedia | null;
  onChangeHeroMedia?: (next: HomeHeroMedia | null) => void;
  onNavigate?: (tab: NavTab) => void;
  homeSubOrder?: HomeSubTab[];
  // Handlers for integrated sub-pages
  onSaveAnnouncement: (
    data: Omit<Announcement, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    editId?: string,
    notifyChannels?: NotifyChannels,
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
  onSaveMemorialSettings?: (next: MemorialSettings) => Promise<void> | void;
  onSaveMemorialEntry?: (entry: MemorialEntry) => Promise<void> | void;
  onDeleteMemorialEntry?: (id: string) => Promise<void> | void;
  onReorderMemorialEntries?: (next: MemorialEntry[]) => Promise<void> | void;
  // External sub-tab routing & coloring
  initialSubTab?: HomeSubTab;
  subTabTrigger?: number;
  subTabColors?: Record<string, string>;
  onChangeSubTabColor?: (key: string, color: string | null) => void;
  canUndoSubTabColor?: boolean;
  onUndoSubTabColor?: () => void;
  canEditColors?: boolean;
}

const PRAYER_ORDER = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

function parseMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return -1;
  return Number(m[1]) * 60 + Number(m[2]);
}

const SUB_TAB_ORDER: HomeSubTab[] = ['board', 'prayers', 'religious', 'quran', 'association', 'gallery', 'memorial'];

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
  quran: {
    icon: BookOpen,
    label: { tr: 'Kuran & Elifba', de: 'Koran & Elifba', ar: 'القرآن والألفباء' },
  },
  association: {
    icon: Building2,
    label: { tr: 'Dernek Faaliyetleri', de: 'Vereinsaktivitäten', ar: 'أنشطة الجمعية' },
  },
  gallery: {
    icon: Images,
    label: { tr: 'Resim Galerisi', de: 'Bildergalerie', ar: 'معرض الصور' },
  },
  memorial: {
    icon: Flower2,
    label: { tr: 'Ahde Vefa', de: 'Ahde Vefa', ar: 'أهد وفا' },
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
  memorialEntries = [],
  memorialSettings = DEFAULT_MEMORIAL_SETTINGS,
  syncLogs,
  githubStatus,
  themeMap,
  canEdit = false,
  canEditBoard = false,
  canEditAssociation = false,
  canEditGallery = false,
  canEditMemorial,
  heroMedia,
  onChangeHeroMedia,
  homeSubOrder,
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
  onSaveMemorialSettings = () => {},
  onSaveMemorialEntry = () => {},
  onDeleteMemorialEntry = () => {},
  onReorderMemorialEntries,
  initialSubTab,
  subTabTrigger,
  subTabColors = {},
  onChangeSubTabColor,
  canUndoSubTabColor = false,
  onUndoSubTabColor,
  canEditColors = false,
}: HomePageProps) {
  const [subTab, setSubTab] = useState<HomeSubTab>(initialSubTab || 'board');
  const [copiedIban, setCopiedIban] = useState(false);
  const [showMediaControls, setShowMediaControls] = useState(false);
  const [showHeroEditor, setShowHeroEditor] = useState(false);
  const [savingHeroText, setSavingHeroText] = useState(false);
  const [draftKicker, setDraftKicker] = useState('');
  const [draftClubName, setDraftClubName] = useState('');
  const [draftLegalName, setDraftLegalName] = useState('');
  const [draftStreet, setDraftStreet] = useState('');
  const [draftPostalCity, setDraftPostalCity] = useState('');
  const [draftPhone, setDraftPhone] = useState('');
  const [draftEmail, setDraftEmail] = useState('');
  const [draftExtraText, setDraftExtraText] = useState('');
  const heroInputRef = useRef<HTMLInputElement>(null);
  const rightLogoInputRef = useRef<HTMLInputElement>(null);
  const subSectionRef = useRef<HTMLDivElement>(null);

  const orderedSubTabs = useMemo(
    () => mergeHomeSubOrderWithDefaults(homeSubOrder),
    [homeSubOrder],
  );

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

  const makeHeroBase = (): HomeHeroMedia => ({
    dataUrl: heroMedia?.dataUrl ?? '',
    height: heroMedia?.height ?? 260,
    scale: heroMedia?.scale ?? 100,
    fit: heroMedia?.fit ?? 'cover',
    posY: heroMedia?.posY ?? 50,
    opacity: heroMedia?.opacity ?? 22,
    ...(heroMedia?.rightLogoDataUrl ? { rightLogoDataUrl: heroMedia.rightLogoDataUrl } : {}),
    ...(heroMedia?.heroExtraText ? { heroExtraText: heroMedia.heroExtraText } : {}),
    ...(heroMedia?.heroKicker ? { heroKicker: heroMedia.heroKicker } : {}),
  });

  const handleHeroFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onChangeHeroMedia) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 1400, 1000, 0.84);
      onChangeHeroMedia({
        ...makeHeroBase(),
        dataUrl,
        opacity: heroMedia?.opacity ?? 22,
      });
      setShowMediaControls(true);
    } catch {
      // ignore invalid image
    }
  };

  const handleRightLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onChangeHeroMedia) return;
    try {
      const logoUrl = await compressImageFileToDataUrl(file, 640, 640, 0.86);
      onChangeHeroMedia({
        ...makeHeroBase(),
        rightLogoDataUrl: logoUrl,
      });
    } catch {
      // ignore invalid image
    }
  };

  const handleResetRightLogo = () => {
    if (!heroMedia || !onChangeHeroMedia) return;
    const next: HomeHeroMedia = { ...makeHeroBase() };
    delete next.rightLogoDataUrl;
    if (!next.dataUrl && !next.heroExtraText && !next.heroKicker) {
      onChangeHeroMedia(null);
    } else {
      onChangeHeroMedia(next);
    }
  };

  const handleRemoveBackground = () => {
    if (!heroMedia || !onChangeHeroMedia) return;
    setShowMediaControls(false);
    const next: HomeHeroMedia = { ...makeHeroBase(), dataUrl: '' };
    if (!next.rightLogoDataUrl && !next.heroExtraText && !next.heroKicker) {
      onChangeHeroMedia(null);
    } else {
      onChangeHeroMedia(next);
    }
  };

  const openHeroEditor = () => {
    if (showHeroEditor) {
      setShowHeroEditor(false);
      return;
    }
    setDraftKicker(heroMedia?.heroKicker ?? t.homeWelcomeKicker);
    setDraftClubName(config.clubName);
    setDraftLegalName(config.legalName);
    setDraftStreet(config.street);
    setDraftPostalCity(config.postalCity);
    setDraftPhone(config.phone);
    setDraftEmail(config.publicEmail || '');
    setDraftExtraText(heroMedia?.heroExtraText || '');
    setShowHeroEditor(true);
  };

  const handleSaveHeroText = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingHeroText(true);
    try {
      await onSavePublicConfig({
        ...config,
        clubName: draftClubName.trim() || config.clubName,
        legalName: draftLegalName.trim() || config.legalName,
        street: draftStreet.trim() || config.street,
        postalCity: draftPostalCity.trim() || config.postalCity,
        phone: draftPhone.trim() || config.phone,
        publicEmail: draftEmail.trim(),
      });
      if (onChangeHeroMedia) {
        const cleanKicker = draftKicker.trim().slice(0, 120);
        const cleanExtra = draftExtraText.trim().slice(0, 400);
        const next: HomeHeroMedia = {
          ...makeHeroBase(),
          heroKicker: cleanKicker,
          heroExtraText: cleanExtra,
        };
        if (!next.dataUrl && !next.rightLogoDataUrl && !cleanKicker && !cleanExtra) {
          onChangeHeroMedia(null);
        } else {
          onChangeHeroMedia(next);
        }
      }
      setShowHeroEditor(false);
    } finally {
      setSavingHeroText(false);
    }
  };

  const updateHeroMedia = (patch: Partial<HomeHeroMedia>) => {
    if (!onChangeHeroMedia) return;
    onChangeHeroMedia({ ...makeHeroBase(), ...patch });
  };

  const headerStyle = getAreaInlineStyle(themeMap, 'home', 'header');
  const cardStyle = getAreaInlineStyle(themeMap, 'home', 'card');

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
      {/* Full-Width Centered Institutional Hero Banner Strip */}
      <section
        data-color-id="home-hero"
        data-color-label="Ana Başlık Banner"
        style={headerStyle}
        className="relative bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden"
      >
        {heroMedia?.dataUrl && (
          <img
            src={heroMedia.dataUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full pointer-events-none select-none transition-opacity duration-150"
            style={{
              objectFit: heroMedia.fit || 'cover',
              objectPosition: `50% ${heroMedia.posY ?? 50}%`,
              transform: `scale(${(heroMedia.scale ?? 100) / 100})`,
              opacity: Math.max(0, Math.min(100, heroMedia.opacity ?? 22)) / 100,
            }}
          />
        )}

        <input
          ref={heroInputRef}
          type="file"
          accept="image/*"
          onChange={handleHeroFile}
          className="hidden"
        />
        <input
          ref={rightLogoInputRef}
          type="file"
          accept="image/*"
          onChange={handleRightLogoFile}
          className="hidden"
        />

        <div className="relative z-10 min-w-0 px-4 sm:px-8 lg:px-10 py-6 sm:py-8 flex flex-col gap-5">
          {/* Top symmetrical row: Left DITIB logo | Centered Info | Right Uploadable Mosque Logo */}
          <div className="grid grid-cols-1 md:grid-cols-[140px_1fr_140px] lg:grid-cols-[160px_1fr_160px] items-center gap-4 sm:gap-6 min-w-0">
            {/* Mobile logos flanking row & desktop left logo */}
            <div className="flex items-center justify-between md:justify-start gap-4">
              <img
                src="/assets/ditib-logo.png"
                alt="DITIB Logo"
                className="h-12 sm:h-16 md:h-[72px] w-auto object-contain shrink-0"
                referrerPolicy="no-referrer"
              />
              {/* Mobile-only right logo */}
              <div className="md:hidden relative group shrink-0">
                <img
                  src={heroMedia?.rightLogoDataUrl || mosqueLogo3d}
                  alt=""
                  className="h-12 sm:h-16 w-auto max-w-[120px] object-contain select-none"
                  referrerPolicy="no-referrer"
                />
                {canEdit && onChangeHeroMedia && (
                  <button
                    type="button"
                    onClick={() => rightLogoInputRef.current?.click()}
                    title={lang === 'de' ? 'Logo hochladen / ändern' : lang === 'ar' ? 'رفع الشعار' : 'Sağ logoyu yükle / değiştir'}
                    className="absolute -bottom-1 -end-1 p-1.5 rounded-full bg-white border border-[#E2E5E9] shadow-sm text-[#E3010B] hover:bg-[#FEF2F2] cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Centered Text Block */}
            <div className="text-center flex flex-col items-center gap-1.5 min-w-0">
              <p className="text-xs sm:text-sm font-medium opacity-75">
                {heroMedia?.heroKicker?.trim() || t.homeWelcomeKicker}
              </p>
              <h1 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight leading-tight break-words">
                {config.clubName}
              </h1>
              <p className="text-sm sm:text-lg font-semibold mt-1">{config.legalName}</p>
              <p className="text-xs sm:text-sm opacity-85 flex flex-wrap items-center justify-center gap-1.5">
                <MapPin className="w-4 h-4 shrink-0 text-[#E3010B]" />
                <span>
                  {config.street}, {config.postalCity}
                </span>
              </p>
              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs sm:text-sm font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-4 h-4 shrink-0 text-[#E3010B]" />
                  <a
                    href={`tel:${config.phone.replace(/\s+/g, '')}`}
                    className="hover:text-[#E3010B] transition-colors font-mono tabular-nums"
                    dir="ltr"
                  >
                    {t.phoneLabel}: {config.phone}
                  </a>
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums" dir="ltr">
                  Fax: 02174 8966747
                </span>
                {config.publicEmail?.trim() && (
                  <span className="inline-flex items-center gap-1.5" dir="ltr">
                    <Mail className="w-4 h-4 shrink-0 text-[#E3010B]" />
                    <a
                      href={`mailto:${config.publicEmail.trim()}`}
                      className="hover:text-[#E3010B] transition-colors break-all"
                    >
                      {config.publicEmail.trim()}
                    </a>
                  </span>
                )}
              </div>
              {heroMedia?.heroExtraText?.trim() && (
                <p className="text-xs sm:text-sm opacity-85 whitespace-pre-line max-w-2xl pt-1 leading-relaxed">
                  {heroMedia.heroExtraText.trim()}
                </p>
              )}
            </div>

            {/* Desktop right logo (default 3D navy mosque, replaceable via upload) */}
            <div className="hidden md:flex items-center justify-end relative group shrink-0">
              <img
                src={heroMedia?.rightLogoDataUrl || mosqueLogo3d}
                alt=""
                className="h-16 lg:h-[86px] w-auto max-w-[165px] object-contain select-none"
                referrerPolicy="no-referrer"
              />
              {canEdit && onChangeHeroMedia && (
                <button
                  type="button"
                  onClick={() => rightLogoInputRef.current?.click()}
                  title={lang === 'de' ? 'Logo hochladen / ändern' : lang === 'ar' ? 'رفع الشعار' : 'Sağ logoyu yükle / değiştir'}
                  className="absolute -bottom-2 -end-1 p-1.5 rounded-full bg-white/95 border border-[#E2E5E9] shadow-sm text-[#E3010B] hover:bg-[#FEF2F2] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Admin/Manager Edit Toolbar */}
          {canEdit && onChangeHeroMedia && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2 border-t border-[#E2E5E9]/70">
              <button
                type="button"
                onClick={openHeroEditor}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                  showHeroEditor
                    ? 'bg-[#14181F] border-[#14181F] text-white'
                    : 'bg-white/90 border-[#E2E5E9] text-[#14181F] hover:bg-[#F1F3F6]'
                }`}
              >
                <Pencil className="w-3.5 h-3.5 text-[#E3010B]" />
                <span>
                  {lang === 'de'
                    ? 'Text & E-Mail bearbeiten'
                    : lang === 'ar'
                    ? 'تعديل النص والبريد'
                    : 'Yazı & E-Mail Düzenle'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => rightLogoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E2E5E9] bg-white/90 text-xs font-semibold text-[#14181F] hover:bg-[#F1F3F6] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#E3010B]" />
                <span>
                  {lang === 'de'
                    ? 'Rechtes Logo hochladen'
                    : lang === 'ar'
                    ? 'رفع الشعار الأيمن'
                    : 'Sağ Logo Yükle'}
                </span>
              </button>

              {heroMedia?.rightLogoDataUrl && (
                <button
                  type="button"
                  onClick={handleResetRightLogo}
                  title={lang === 'de' ? 'Standard-Logo wiederherstellen' : lang === 'ar' ? 'استعادة الشعار الافتراضي' : 'Varsayılan logoya dön'}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#E2E5E9] bg-white/90 text-xs font-medium text-[#525B68] hover:text-[#14181F] hover:bg-[#F1F3F6] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {lang === 'de' ? 'Standard' : lang === 'ar' ? 'افتراضي' : 'Varsayılan'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => heroInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E2E5E9] bg-white/90 text-xs font-semibold text-[#14181F] hover:bg-[#F1F3F6] cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#E3010B]" />
                <span>
                  {heroMedia?.dataUrl
                    ? lang === 'de'
                      ? 'Hintergrund ändern'
                      : lang === 'ar'
                      ? 'تغيير الخلفية'
                      : 'Arka Plan Değiştir'
                    : lang === 'de'
                    ? 'Hintergrundbild'
                    : lang === 'ar'
                    ? 'صورة خلفية'
                    : 'Arka Plan Resmi'}
                </span>
              </button>

              {heroMedia?.dataUrl && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowMediaControls((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                      showMediaControls
                        ? 'bg-[#14181F] border-[#14181F] text-white'
                        : 'bg-white/90 border-[#E2E5E9] text-[#14181F] hover:bg-[#F1F3F6]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>{lang === 'de' ? 'Transparenz' : lang === 'ar' ? 'الشفافية' : 'Şeffaflık'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveBackground}
                    title={lang === 'de' ? 'Hintergrund entfernen' : lang === 'ar' ? 'حذف الخلفية' : 'Arka planı kaldır'}
                    className="p-1.5 rounded-xl border border-[#E2E5E9] bg-white/90 text-[#E3010B] hover:bg-[#FEF2F2] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          )}

          {/* Inline Editor for Centered Text, Email & Extra Note */}
          {canEdit && showHeroEditor && (
            <form
              onSubmit={handleSaveHeroText}
              className="p-4 rounded-xl border border-[#E2E5E9] bg-white/95 backdrop-blur space-y-3 text-xs shadow-sm"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2E5E9]">
                <span className="font-bold text-sm text-[#14181F]">
                  {lang === 'de'
                    ? 'Banner-Texte & Kontakt bearbeiten'
                    : lang === 'ar'
                    ? 'تعديل نصوص الشعار والبريد'
                    : 'Banner Yazıları, E-Mail & Ek Bilgi'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowHeroEditor(false)}
                  className="p-1 rounded-lg text-[#525B68] hover:bg-[#F1F3F6] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-[#525B68]">
                    {lang === 'de' ? 'Begrüßung (oben)' : lang === 'ar' ? 'عبارة الترحيب' : 'Üst Karşılama Yazısı'}
                  </span>
                  <input
                    type="text"
                    maxLength={120}
                    value={draftKicker}
                    onChange={(e) => setDraftKicker(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#E2E5E9] bg-white text-[#14181F]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-[#525B68]">
                    {lang === 'de' ? 'Titel / Kurzname' : lang === 'ar' ? 'الاسم المختصر' : 'Başlık / Kısa Ad'}
                  </span>
                  <input
                    type="text"
                    maxLength={120}
                    required
                    value={draftClubName}
                    onChange={(e) => setDraftClubName(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#E2E5E9] bg-white text-[#14181F]"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2 lg:col-span-1">
                  <span className="font-medium text-[#525B68]">
                    {lang === 'de' ? 'Vereinsname (offiziell)' : lang === 'ar' ? 'الاسم الرسمي' : 'Dernek Tam Adı'}
                  </span>
                  <input
                    type="text"
                    maxLength={180}
                    required
                    value={draftLegalName}
                    onChange={(e) => setDraftLegalName(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#E2E5E9] bg-white text-[#14181F]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-[#525B68]">
                    {lang === 'de' ? 'Straße' : lang === 'ar' ? 'الشارع' : 'Cadde / Adres'}
                  </span>
                  <input
                    type="text"
                    maxLength={160}
                    required
                    value={draftStreet}
                    onChange={(e) => setDraftStreet(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#E2E5E9] bg-white text-[#14181F]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-[#525B68]">
                    {lang === 'de' ? 'PLZ / Ort' : lang === 'ar' ? 'الرمز البريدي والمدينة' : 'Posta Kodu / Şehir'}
                  </span>
                  <input
                    type="text"
                    maxLength={120}
                    required
                    value={draftPostalCity}
                    onChange={(e) => setDraftPostalCity(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#E2E5E9] bg-white text-[#14181F]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-[#525B68]">{t.phoneLabel}</span>
                  <input
                    type="text"
                    maxLength={60}
                    required
                    value={draftPhone}
                    onChange={(e) => setDraftPhone(e.target.value)}
                    dir="ltr"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#E2E5E9] bg-white text-[#14181F] font-mono"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2 lg:col-span-1">
                  <span className="font-medium text-[#525B68]">{t.emailLabel}</span>
                  <input
                    type="email"
                    maxLength={160}
                    value={draftEmail}
                    onChange={(e) => setDraftEmail(e.target.value)}
                    placeholder="info@ditib-burscheid.de"
                    dir="ltr"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#E2E5E9] bg-white text-[#14181F]"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-medium text-[#525B68]">
                    {lang === 'de'
                      ? 'Zusätzlicher Text (optional, z. B. Öffnungszeiten / Hinweis)'
                      : lang === 'ar'
                      ? 'نص إضافي اختياري'
                      : 'Ek Yazı (isteğe bağlı — örn. açılış saatleri, duyuru, web sitesi)'}
                  </span>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={draftExtraText}
                    onChange={(e) => setDraftExtraText(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#E2E5E9] bg-white text-[#14181F]"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E5E9]">
                <button
                  type="button"
                  onClick={() => setShowHeroEditor(false)}
                  className="px-3.5 py-1.5 rounded-xl border border-[#E2E5E9] text-xs font-medium text-[#14181F] hover:bg-[#F1F3F6] cursor-pointer"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={savingHeroText}
                  className="px-4 py-1.5 rounded-xl bg-[#E3010B] hover:bg-[#B80009] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {savingHeroText ? t.savingBtn : t.saveBtn}
                </button>
              </div>
            </form>
          )}

          {canEdit && onChangeHeroMedia && heroMedia?.dataUrl && showMediaControls && (
            <div className="p-3.5 rounded-xl border border-[#E2E5E9] bg-white/95 backdrop-blur grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <label className="space-y-1">
                <span className="flex justify-between font-medium text-[#525B68]">
                  <span>{lang === 'de' ? 'Transparenz / Deckkraft' : lang === 'ar' ? 'الشفافية' : 'Şeffaflık'}</span>
                  <span className="font-mono text-[#14181F]">{heroMedia.opacity ?? 22}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={2}
                  value={heroMedia.opacity ?? 22}
                  onChange={(e) => updateHeroMedia({ opacity: Number(e.target.value) })}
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
                  min={60}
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
        </div>
      </section>

      {/* Excel-style Registerkarte Sub-Tabs BELOW the Hero (NOT in the top bar!) */}
      <div ref={subSectionRef} className="scroll-mt-24 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CFD5DE] pt-1">
          <div className="flex items-end gap-1.5 overflow-x-auto no-scrollbar max-w-full">
            {orderedSubTabs.map((key) => {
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
                canUndo={canUndoSubTabColor}
                onUndo={onUndoSubTabColor}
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
                data-color-id="home-prayer-card"
                data-color-label="Namaz Vakitleri Bölümü"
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
                        data-color-id={`home-prayer-${key}`}
                        data-color-label={`Vakit: ${t[key]}`}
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
                data-color-id="home-qibla-card"
                data-color-label="Kıble Pusulası Bölümü"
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
                      data-color-id={`home-religious-day-${rd.id}`}
                      data-color-label={`Dini Gün: ${rd.title[lang]}`}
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

            <CommunityCalendar
              lang={lang}
              events={events}
              defaultView="yearly"
              canEditEvents={canEditAssociation}
              onSaveEvent={onSaveEvent}
              onDeleteEvent={onDeleteEvent}
            />
          </div>
        )}

        {/* Sub-Tab 4: Kuran & Elifba */}
        {subTab === 'quran' && <QuranElifbaPage lang={lang} />}

        {/* Sub-Tab 5: Dernek Faaliyetleri + Etkinlik Takvimi */}
        {subTab === 'association' && (
          <div className="space-y-6">
            <CommunityCalendar
              lang={lang}
              events={events}
              defaultView="monthly"
              canEditEvents={canEditAssociation}
              onSaveEvent={onSaveEvent}
              onDeleteEvent={onDeleteEvent}
            />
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

        {/* Sub-Tab 6: Ahde Vefa */}
        {subTab === 'memorial' && (
          <MemorialPage
            lang={lang}
            entries={memorialEntries}
            settings={memorialSettings}
            canEdit={canEditMemorial ?? canEdit}
            onSaveSettings={onSaveMemorialSettings}
            onSaveEntry={onSaveMemorialEntry}
            onDeleteEntry={onDeleteMemorialEntry}
            onReorderEntries={onReorderMemorialEntries}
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
              <div>
                <dt className="text-xs opacity-70">Fax</dt>
                <dd className="font-mono font-medium mt-0.5 tabular-nums" dir="ltr">
                  02174 8966747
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
