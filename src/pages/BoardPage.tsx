import { useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Link2,
  Loader2,
  MessageCircle,
  Moon,
  Pencil,
  Pin,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Translations } from '../i18n';
import { formatDateDisplay, todayIso } from '../lib/format';
import { getDaysRemaining, type ReligiousDayItem } from '../lib/islamic';
import type {
  Announcement,
  AnnouncementCategory,
  AnnouncementPriority,
  HutbeConfig,
  Language,
  NotifyChannels,
} from '../types';

const HUTBE_STORAGE_KEY = 'ditib_hutbe_v1';

const DEFAULT_HUTBE_URL_TR = 'https://www.ditib.de/default1.php?id=11&sid=12&lang=tr';
const DEFAULT_HUTBE_URL_DE = 'https://www.ditib.de/default1.php?id=11&sid=12&lang=de';

const DEFAULT_HUTBE: HutbeConfig = {
  urlTr: DEFAULT_HUTBE_URL_TR,
  urlDe: DEFAULT_HUTBE_URL_DE,
  titleTr: '',
  titleDe: '',
  bodyTr: '',
  bodyDe: '',
  date: todayIso(),
};

function loadHutbeConfig(): HutbeConfig {
  try {
    const raw = localStorage.getItem(HUTBE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<HutbeConfig>;
      return { ...DEFAULT_HUTBE, ...parsed };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_HUTBE };
}

function saveHutbeConfig(cfg: HutbeConfig): void {
  try {
    localStorage.setItem(HUTBE_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

interface BoardPageProps {
  t: Translations;
  lang: Language;
  announcements: Announcement[];
  religiousDays: ReligiousDayItem[];
  isAdmin: boolean;
  onSaveAnnouncement: (
    data: Omit<Announcement, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    editId?: string,
    notifyChannels?: NotifyChannels,
  ) => Promise<void>;
  onDeleteAnnouncement: (id: string) => Promise<void>;
  onTogglePin: (item: Announcement) => Promise<void>;
}

const CATEGORIES: AnnouncementCategory[] = ['news', 'event', 'prayer', 'kermes', 'youth', 'urgent'];

const PRIORITY_STYLES: Record<
  AnnouncementPriority,
  { card: string; badge: string; label: Record<Language, string> }
> = {
  white: {
    card: 'bg-white border-[#E2E5E9]',
    badge: 'bg-[#F8F9FA] text-[#525B68] border-[#E2E5E9]',
    label: { tr: 'Beyaz (Normal)', de: 'Weiß (Normal)', ar: 'أبيض (عادي)' },
  },
  yellow: {
    card: 'bg-[#FEFCE8] border-[#EAB308]/60',
    badge: 'bg-[#FEF9C3] text-[#854D0E] border-[#EAB308]/50',
    label: { tr: 'Sarı (Önemli)', de: 'Gelb (Wichtig)', ar: 'أصفر (مهم)' },
  },
  red: {
    card: 'bg-[#FEF2F2] border-[#E3010B]/60',
    badge: 'bg-[#FEE2E2] text-[#991B1B] border-[#E3010B]/50',
    label: { tr: 'Kırmızı (Acil)', de: 'Rot (Dringend)', ar: 'أحمر (عاجل)' },
  },
};

export function BoardPage({
  t,
  lang,
  announcements,
  religiousDays,
  isAdmin,
  onSaveAnnouncement,
  onDeleteAnnouncement,
  onTogglePin,
}: BoardPageProps) {
  const [filterCat, setFilterCat] = useState<AnnouncementCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);

  // Announcement form state (bilingual + priority + notify channels)
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [titleDe, setTitleDe] = useState('');
  const [bodyDe, setBodyDe] = useState('');
  const [priority, setPriority] = useState<AnnouncementPriority>('white');
  const [category, setCategory] = useState<AnnouncementCategory>('news');
  const [date, setDate] = useState(todayIso());
  const [authorName, setAuthorName] = useState('Yönetim Kurulu');
  const [pinned, setPinned] = useState(false);

  const [sendPush, setSendPush] = useState(true);
  const [sendWhatsapp, setSendWhatsapp] = useState(false);
  const [sendEmail, setSendEmail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [waShareBanner, setWaShareBanner] = useState<{ text: string; url: string } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Announcement | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Weekly Friday Hutbe state (bilingual TR / DE + online fetch + weekly archive navigation)
  const [hutbe, setHutbe] = useState<HutbeConfig>(() => loadHutbeConfig());
  const [hutbeEditing, setHutbeEditing] = useState(false);
  const [fetchingTr, setFetchingTr] = useState(false);
  const [fetchingDe, setFetchingDe] = useState(false);
  const [navigatingWeek, setNavigatingWeek] = useState(false);
  const [hutbeMsg, setHutbeMsg] = useState<string | null>(null);
  const [hutbeWeekCache, setHutbeWeekCache] = useState<
    Record<
      string,
      {
        titleTr?: string;
        bodyTr?: string;
        resolvedUrlTr?: string;
        hutbeNumberTr?: number;
        titleDe?: string;
        bodyDe?: string;
        resolvedUrlDe?: string;
        hutbeNumberDe?: number;
        date?: string;
      }
    >
  >({});

  const [pushPerm, setPushPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported',
  );

  const handleEnablePush = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    setPushPerm(perm);
  };

  const allChecked = sendPush && sendWhatsapp && sendEmail;
  const toggleAllChannels = (checked: boolean) => {
    setSendPush(checked);
    setSendWhatsapp(checked);
    setSendEmail(checked);
  };

  const updateHutbeField = (patch: Partial<HutbeConfig>) => {
    setHutbe((prev) => {
      const next = { ...prev, ...patch };
      saveHutbeConfig(next);
      return next;
    });
  };

  const fetchHutbeOnline = async (
    side: 'tr' | 'de',
    silent = false,
    specificHutbeId?: number,
  ) => {
    const fallbackUrl = side === 'tr' ? DEFAULT_HUTBE_URL_TR : DEFAULT_HUTBE_URL_DE;
    const targetUrl = (side === 'tr' ? hutbe.urlTr : hutbe.urlDe).trim() || fallbackUrl;
    if (side === 'tr') setFetchingTr(true);
    else setFetchingDe(true);
    if (!silent) setHutbeMsg(null);
    try {
      const idParam =
        specificHutbeId && specificHutbeId > 0 ? `&hutbeId=${specificHutbeId}` : '';
      const resp = await fetch(
        `/api/hutbe?lang=${side}&url=${encodeURIComponent(targetUrl)}${idParam}`,
      );
      const data = (await resp.json()) as {
        ok?: boolean;
        title?: string;
        text?: string;
        resolvedUrl?: string;
        hutbeNumber?: number;
        latestId?: number;
        availableIds?: number[];
        date?: string;
        isPdf?: boolean;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        if (!silent) {
          setHutbeMsg(data.error || 'Hutbe linki okunamadı. Metni elle yapıştırabilirsiniz.');
        }
        return null;
      }
      const nextPatch: Partial<HutbeConfig> =
        side === 'tr'
          ? {
              urlTr: targetUrl,
              resolvedUrlTr: data.resolvedUrl || targetUrl,
              hutbeNumberTr: data.hutbeNumber,
              ...(data.latestId ? { latestIdTr: data.latestId } : {}),
              ...(data.availableIds?.length ? { availableIdsTr: data.availableIds } : {}),
              titleTr: data.title || hutbe.titleTr || 'Cuma Hutbesi',
              bodyTr: data.text || hutbe.bodyTr,
              date: data.date || hutbe.date || todayIso(),
            }
          : {
              urlDe: targetUrl,
              resolvedUrlDe: data.resolvedUrl || targetUrl,
              hutbeNumberDe: data.hutbeNumber,
              ...(data.latestId ? { latestIdDe: data.latestId } : {}),
              ...(data.availableIds?.length ? { availableIdsDe: data.availableIds } : {}),
              titleDe: data.title || hutbe.titleDe || 'Freitagspredigt',
              bodyDe: data.text || hutbe.bodyDe,
              date: data.date || hutbe.date || todayIso(),
            };
      updateHutbeField(nextPatch);
      if (data.hutbeNumber) {
        setHutbeWeekCache((prev) => ({
          ...prev,
          [String(data.hutbeNumber)]: {
            ...(prev[String(data.hutbeNumber)] || {}),
            ...(side === 'tr'
              ? {
                  titleTr: data.title,
                  bodyTr: data.text,
                  resolvedUrlTr: data.resolvedUrl,
                  hutbeNumberTr: data.hutbeNumber,
                }
              : {
                  titleDe: data.title,
                  bodyDe: data.text,
                  resolvedUrlDe: data.resolvedUrl,
                  hutbeNumberDe: data.hutbeNumber,
                }),
            ...(data.date ? { date: data.date } : {}),
          },
        }));
      }
      if (!silent) {
        const numTxt = data.hutbeNumber ? ` (#${data.hutbeNumber})` : '';
        setHutbeMsg(
          data.isPdf
            ? side === 'tr'
              ? 'PDF bağlantısı kaydedildi — PDF metnini gerekirse aşağıya yapıştırın.'
              : 'PDF-Link gespeichert — Text bei Bedarf unten einfügen.'
            : side === 'tr'
            ? `Türkçe hutbe${numTxt} başarıyla çekildi.`
            : `Deutsche Predigt${numTxt} erfolgreich abgerufen.`,
        );
      }
      return data;
    } catch {
      if (!silent) setHutbeMsg('Bağlantı hatası: linkten çekilemedi.');
      return null;
    } finally {
      if (side === 'tr') setFetchingTr(false);
      else setFetchingDe(false);
    }
  };

  const fetchLatestHutbeBoth = async () => {
    setHutbeMsg(null);
    setNavigatingWeek(true);
    try {
      const [resTr, resDe] = await Promise.all([
        fetchHutbeOnline('tr', true),
        fetchHutbeOnline('de', true),
      ]);
      if (resTr && resDe) {
        setHutbeMsg(
          lang === 'de'
            ? 'Aktuelle Freitagspredigt erfolgreich auf Türkisch und Deutsch abgerufen.'
            : 'Bu haftanın en güncel hutbesi Türkçe ve Almanca olarak çekildi.',
        );
      } else if (resTr || resDe) {
        setHutbeMsg(
          resTr
            ? 'Türkçe hutbe çekildi, Almanca link kontrol edilmeli.'
            : 'Almanca hutbe çekildi, Türkçe link kontrol edilmeli.',
        );
      } else {
        setHutbeMsg('DITIB sitesinden hutbe çekilemedi. Linkleri kontrol edip tekrar deneyin.');
      }
    } finally {
      setNavigatingWeek(false);
    }
  };

  const currentHutbeId = hutbe.hutbeNumberTr || hutbe.hutbeNumberDe;
  const knownLatestId =
    hutbe.latestIdTr ||
    hutbe.latestIdDe ||
    (hutbe.availableIdsTr?.length ? hutbe.availableIdsTr[0] : undefined) ||
    (hutbe.availableIdsDe?.length ? hutbe.availableIdsDe[0] : undefined) ||
    currentHutbeId;

  const isCurrentWeek =
    !currentHutbeId || !knownLatestId || currentHutbeId >= knownLatestId;

  const stepHutbeWeek = async (direction: 'prev' | 'next' | 'current') => {
    setHutbeMsg(null);
    if (direction === 'current') {
      await fetchLatestHutbeBoth();
      return;
    }
    const baseId = currentHutbeId;
    if (!baseId) {
      await fetchLatestHutbeBoth();
      return;
    }
    const combinedIds = Array.from(
      new Set([...(hutbe.availableIdsTr || []), ...(hutbe.availableIdsDe || [])]),
    ).sort((a, b) => b - a);

    let targetId: number | undefined;
    if (combinedIds.length > 0) {
      const idx = combinedIds.indexOf(baseId);
      if (idx !== -1) {
        if (direction === 'prev') {
          targetId = combinedIds[idx + 1] ?? baseId - 1;
        } else {
          targetId = idx > 0 ? combinedIds[idx - 1] : undefined;
        }
      } else {
        targetId = direction === 'prev' ? baseId - 1 : baseId + 1;
      }
    } else {
      targetId = direction === 'prev' ? baseId - 1 : baseId + 1;
    }

    if (!targetId || targetId < 1) return;
    if (direction === 'next' && knownLatestId && targetId > knownLatestId) {
      return;
    }

    const cached = hutbeWeekCache[String(targetId)];
    if (cached && (cached.bodyTr || cached.bodyDe)) {
      updateHutbeField({
        ...(cached.titleTr ? { titleTr: cached.titleTr } : {}),
        ...(cached.bodyTr ? { bodyTr: cached.bodyTr } : {}),
        ...(cached.resolvedUrlTr ? { resolvedUrlTr: cached.resolvedUrlTr } : {}),
        ...(cached.hutbeNumberTr ? { hutbeNumberTr: cached.hutbeNumberTr } : {}),
        ...(cached.titleDe ? { titleDe: cached.titleDe } : {}),
        ...(cached.bodyDe ? { bodyDe: cached.bodyDe } : {}),
        ...(cached.resolvedUrlDe ? { resolvedUrlDe: cached.resolvedUrlDe } : {}),
        ...(cached.hutbeNumberDe ? { hutbeNumberDe: cached.hutbeNumberDe } : {}),
        ...(cached.date ? { date: cached.date } : {}),
      });
      return;
    }

    setNavigatingWeek(true);
    try {
      const [resTr, resDe] = await Promise.all([
        fetchHutbeOnline('tr', true, targetId),
        fetchHutbeOnline('de', true, targetId),
      ]);
      if (!resTr && !resDe) {
        setHutbeMsg(
          lang === 'de'
            ? `Predigt #${targetId} konnte nicht geladen werden.`
            : `Hutbe #${targetId} yüklenemedi.`,
        );
      }
    } finally {
      setNavigatingWeek(false);
    }
  };

  const publishHutbeToBoard = async () => {
    if (!hutbe.titleTr.trim() && !hutbe.titleDe.trim()) return;
    await onSaveAnnouncement(
      {
        title: hutbe.titleTr.trim() || 'Cuma Hutbesi',
        body: hutbe.bodyTr.trim() || hutbe.urlTr.trim() || 'Haftalık Cuma Hutbesi',
        titleDe: hutbe.titleDe.trim() || 'Freitagspredigt',
        bodyDe: hutbe.bodyDe.trim() || hutbe.urlDe.trim() || 'Wöchentliche Freitagspredigt',
        priority: 'white',
        category: 'prayer',
        date: hutbe.date || todayIso(),
        pinned: true,
        authorName: 'DITIB-Burscheid',
      },
      undefined,
      { push: true, whatsapp: false, email: false },
    );
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...announcements]
      .filter((a) => (filterCat === 'all' ? true : a.category === filterCat))
      .filter(
        (a) =>
          !q ||
          a.title.toLowerCase().includes(q) ||
          a.body.toLowerCase().includes(q) ||
          (a.titleDe || '').toLowerCase().includes(q) ||
          (a.bodyDe || '').toLowerCase().includes(q) ||
          (a.authorName || '').toLowerCase().includes(q),
      )
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.date.localeCompare(a.date);
      });
  }, [announcements, filterCat, query]);

  const openNew = () => {
    setEditing(null);
    setTitle('');
    setBody('');
    setTitleDe('');
    setBodyDe('');
    setPriority('white');
    setCategory('news');
    setDate(todayIso());
    setAuthorName('Yönetim Kurulu');
    setPinned(false);
    setSendPush(true);
    setSendWhatsapp(false);
    setSendEmail(false);
    setModalOpen(true);
  };

  const openEdit = (item: Announcement) => {
    setEditing(item);
    setTitle(item.title);
    setBody(item.body);
    setTitleDe(item.titleDe || '');
    setBodyDe(item.bodyDe || '');
    setPriority(item.priority || (item.category === 'urgent' ? 'red' : 'white'));
    setCategory(item.category);
    setDate(item.date);
    setAuthorName(item.authorName || '');
    setPinned(item.pinned);
    setSendPush(false);
    setSendWhatsapp(false);
    setSendEmail(false);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setSubmitting(true);
    try {
      const channels: NotifyChannels = {
        push: sendPush,
        whatsapp: sendWhatsapp,
        email: sendEmail,
      };
      await onSaveAnnouncement(
        {
          title: title.trim(),
          body: body.trim(),
          titleDe: titleDe.trim(),
          bodyDe: bodyDe.trim(),
          priority,
          category,
          date,
          pinned,
          authorName: authorName.trim(),
        },
        editing?.id,
        channels,
      );

      if (sendWhatsapp) {
        const waTextParts = [
          `*DITIB-Burscheid*`,
          `TR: *${title.trim()}*\n${body.trim()}`,
          titleDe.trim() || bodyDe.trim()
            ? `DE: *${titleDe.trim() || title.trim()}*\n${bodyDe.trim() || body.trim()}`
            : '',
          `📅 ${formatDateDisplay(date, lang)}`,
        ].filter(Boolean);
        const waText = waTextParts.join('\n\n');
        setWaShareBanner({
          text: title.trim(),
          url: `https://wa.me/?text=${encodeURIComponent(waText)}`,
        });
      }

      setModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#E2E5E9]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#14181F]">
            {t.boardTitle}
          </h1>
          <p className="text-sm text-[#525B68] mt-1">{t.boardSubtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {pushPerm !== 'unsupported' && (
            <button
              type="button"
              onClick={handleEnablePush}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border cursor-pointer ${
                pushPerm === 'granted'
                  ? 'bg-[#F0FDF4] border-[#15803D]/35 text-[#15803D]'
                  : 'bg-white border-[#E2E5E9] text-[#14181F] hover:bg-[#F1F3F6]'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              {pushPerm === 'granted'
                ? lang === 'de' ? 'Push aktiv' : lang === 'ar' ? 'الإشعارات مفعلة' : 'Bildirimler Açık'
                : lang === 'de' ? 'Push aktivieren' : lang === 'ar' ? 'تفعيل الإشعارات' : 'Bildirimleri Aç'}
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t.addAnnouncementBtn}
            </button>
          )}
        </div>
      </div>

      {/* Inline WhatsApp Dispatch Banner (safe alternative to window.open) */}
      {waShareBanner && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#F0FDF4] border border-[#15803D]/40 text-sm">
          <div className="flex items-center gap-2 text-[#15803D] font-semibold">
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>
              {lang === 'de'
                ? `WhatsApp-Nachricht bereit für "${waShareBanner.text}"`
                : `WhatsApp duyurusu hazır: "${waShareBanner.text}"`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={waShareBanner.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp
            </a>
            <button
              type="button"
              onClick={() => setWaShareBanner(null)}
              className="p-1 text-[#525B68] hover:text-[#14181F] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Weekly Friday Hutbe Section (Bilingual TR + DE + Online Link Fetch) */}
      <section
        data-color-id="hutbe-section"
        data-color-label="Cuma Hutbesi Bölümü"
        className="bg-white border border-[#0B2D59]/25 rounded-2xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0B2D59]/10 text-[#0B2D59] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#14181F]">
                {lang === 'de'
                  ? 'Wöchentliche Freitagspredigt (Cuma Hutbesi · TR / DE)'
                  : lang === 'ar'
                  ? 'خطبة الجمعة الأسبوعية (تركي / ألماني)'
                  : 'Haftalık Cuma Hutbesi (Türkçe & Deutsch)'}
              </h2>
              <p className="text-xs text-[#525B68]">
                {hutbe.date ? `${formatDateDisplay(hutbe.date, lang)} · ` : ''}
                {lang === 'de'
                  ? 'Per Link online abrufen und zweisprachig veröffentlichen'
                  : 'Hutbe linkini yapıştırıp online çekin ve iki dilde yayınlayın'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Weekly navigation: Önceki Hafta < Bu Hafta > Sonraki Hafta */}
            <div className="inline-flex items-center rounded-xl border border-[#E2E5E9] bg-[#F8F9FA] p-0.5 text-xs font-semibold">
              <button
                type="button"
                disabled={navigatingWeek || fetchingTr || fetchingDe || (currentHutbeId !== undefined && currentHutbeId <= 1)}
                onClick={() => void stepHutbeWeek('prev')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[#14181F] hover:bg-white disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
                title={lang === 'de' ? 'Vorherige Woche' : lang === 'ar' ? 'الأسبوع السابق' : 'Önceki Hafta'}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {lang === 'de' ? 'Vorherige' : lang === 'ar' ? 'السابق' : 'Önceki Hafta'}
                </span>
              </button>
              <button
                type="button"
                disabled={navigatingWeek || fetchingTr || fetchingDe}
                onClick={() => void stepHutbeWeek('current')}
                className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                  isCurrentWeek
                    ? 'bg-white text-[#0B2D59] shadow-xs'
                    : 'text-[#525B68] hover:bg-white hover:text-[#14181F]'
                }`}
              >
                {navigatingWeek ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin inline" />
                ) : lang === 'de' ? (
                  'Diese Woche'
                ) : lang === 'ar' ? (
                  'هذا الأسبوع'
                ) : (
                  'Bu Hafta'
                )}
              </button>
              <button
                type="button"
                disabled={navigatingWeek || fetchingTr || fetchingDe || isCurrentWeek}
                onClick={() => void stepHutbeWeek('next')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[#14181F] hover:bg-white disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
                title={lang === 'de' ? 'Nächste Woche' : lang === 'ar' ? 'الأسبوع القادم' : 'Sonraki Hafta'}
              >
                <span className="hidden sm:inline">
                  {lang === 'de' ? 'Nächste' : lang === 'ar' ? 'القادم' : 'Sonraki Hafta'}
                </span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {isAdmin && (
              <>
                <button
                  type="button"
                  disabled={fetchingTr || fetchingDe}
                  onClick={fetchLatestHutbeBoth}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-[#E3010B] hover:bg-[#B80009] text-white cursor-pointer disabled:opacity-60"
                >
                  {fetchingTr || fetchingDe ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookOpen className="w-3.5 h-3.5" />}
                  {lang === 'de' ? 'Aktuelle Predigt abrufen (TR+DE)' : 'Son Hutbeyi Çek (TR+DE)'}
                </button>
                <button
                  type="button"
                  onClick={() => setHutbeEditing((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-[#E2E5E9] bg-[#F8F9FA] text-[#14181F] hover:bg-[#F1F3F6] cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  {hutbeEditing ? (lang === 'de' ? 'Schließen' : 'Kapat') : (lang === 'de' ? 'Link / Text bearbeiten' : 'Link / Metin Düzenle')}
                </button>
                {(hutbe.titleTr || hutbe.titleDe) && (
                  <button
                    type="button"
                    onClick={publishHutbeToBoard}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-[#0B2D59] hover:bg-[#092347] text-white cursor-pointer"
                  >
                    <Pin className="w-3.5 h-3.5" />
                    {lang === 'de' ? 'Auf Pinnwand' : 'Panoya Sabitle'}
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {hutbeMsg && (
          <div className="text-xs px-3 py-2 rounded-xl bg-[#EFF6FF] border border-[#0B2D59]/20 text-[#0B2D59]">
            {hutbeMsg}
          </div>
        )}

        {isAdmin && hutbeEditing && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-[#E2E5E9]">
            <div className="space-y-2.5 p-3.5 rounded-xl bg-[#F8F9FA] border border-[#E2E5E9]">
              <p className="text-xs font-bold text-[#E3010B]">Türkçe Hutbe</p>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={hutbe.urlTr}
                  onChange={(e) => updateHutbeField({ urlTr: e.target.value })}
                  placeholder="https://... (Türkçe Hutbe linki)"
                  className="flex-1 min-w-0 px-3 py-1.5 text-xs bg-white border border-[#E2E5E9] rounded-lg"
                />
                <button
                  type="button"
                  disabled={fetchingTr}
                  onClick={() => fetchHutbeOnline('tr')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-lg shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {fetchingTr ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  Online Çek
                </button>
              </div>
              <input
                type="text"
                value={hutbe.titleTr}
                onChange={(e) => updateHutbeField({ titleTr: e.target.value })}
                placeholder="Türkçe başlık"
                className="w-full px-3 py-1.5 text-xs font-semibold bg-white border border-[#E2E5E9] rounded-lg"
              />
              <textarea
                rows={4}
                value={hutbe.bodyTr}
                onChange={(e) => updateHutbeField({ bodyTr: e.target.value })}
                placeholder="Türkçe hutbe metni..."
                className="w-full px-3 py-1.5 text-xs bg-white border border-[#E2E5E9] rounded-lg"
              />
            </div>

            <div className="space-y-2.5 p-3.5 rounded-xl bg-[#F8F9FA] border border-[#E2E5E9]">
              <p className="text-xs font-bold text-[#0B2D59]">Deutsche Freitagspredigt</p>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={hutbe.urlDe}
                  onChange={(e) => updateHutbeField({ urlDe: e.target.value })}
                  placeholder="https://... (Deutscher Predigt-Link)"
                  className="flex-1 min-w-0 px-3 py-1.5 text-xs bg-white border border-[#E2E5E9] rounded-lg"
                />
                <button
                  type="button"
                  disabled={fetchingDe}
                  onClick={() => fetchHutbeOnline('de')}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B2D59] hover:bg-[#092347] rounded-lg shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {fetchingDe ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  Online Laden
                </button>
              </div>
              <input
                type="text"
                value={hutbe.titleDe}
                onChange={(e) => updateHutbeField({ titleDe: e.target.value })}
                placeholder="Deutscher Titel"
                className="w-full px-3 py-1.5 text-xs font-semibold bg-white border border-[#E2E5E9] rounded-lg"
              />
              <textarea
                rows={4}
                value={hutbe.bodyDe}
                onChange={(e) => updateHutbeField({ bodyDe: e.target.value })}
                placeholder="Text der Freitagspredigt..."
                className="w-full px-3 py-1.5 text-xs bg-white border border-[#E2E5E9] rounded-lg"
              />
            </div>
          </div>
        )}

        {(hutbe.titleTr || hutbe.bodyTr || hutbe.titleDe || hutbe.bodyDe || hutbe.urlTr || hutbe.urlDe) ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div
              data-color-id="hutbe-tr-card"
              data-color-label="Türkçe Hutbe Kutusu"
              className="p-4 rounded-xl bg-[#FDF2F2]/60 border border-[#E3010B]/20 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-[#E3010B]">
                  Türkçe{hutbe.hutbeNumberTr ? ` · #${hutbe.hutbeNumberTr}` : ''}
                </span>
                {(hutbe.resolvedUrlTr || hutbe.urlTr) && (
                  <a
                    href={hutbe.resolvedUrlTr || hutbe.urlTr}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E3010B] hover:underline"
                  >
                    <ExternalLink className="w-3 h-3" /> Kaynak
                  </a>
                )}
              </div>
              <h3 className="text-sm font-bold text-[#14181F]">{hutbe.titleTr || 'Cuma Hutbesi'}</h3>
              <p className="text-xs text-[#374151] leading-relaxed whitespace-pre-line line-clamp-6">
                {hutbe.bodyTr || hutbe.urlTr}
              </p>
            </div>
            <div
              data-color-id="hutbe-de-card"
              data-color-label="Almanca Hutbe Kutusu"
              className="p-4 rounded-xl bg-[#EFF6FF]/60 border border-[#0B2D59]/20 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-[#0B2D59]">
                  Deutsch{hutbe.hutbeNumberDe ? ` · #${hutbe.hutbeNumberDe}` : ''}
                </span>
                {(hutbe.resolvedUrlDe || hutbe.urlDe) && (
                  <a
                    href={hutbe.resolvedUrlDe || hutbe.urlDe}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B2D59] hover:underline"
                  >
                    <ExternalLink className="w-3 h-3" /> Quelle
                  </a>
                )}
              </div>
              <h3 className="text-sm font-bold text-[#14181F]">{hutbe.titleDe || 'Freitagspredigt'}</h3>
              <p className="text-xs text-[#374151] leading-relaxed whitespace-pre-line line-clamp-6">
                {hutbe.bodyDe || hutbe.urlDe}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#525B68]">
            {lang === 'de'
              ? 'Noch keine Freitagspredigt hinterlegt. Über "Link / Text bearbeiten" können Sie TR & DE Links eintragen.'
              : 'Henüz hutbe eklenmedi. "Link / Metin Düzenle" ile Türkçe ve Almanca hutbe linklerini ekleyebilirsiniz.'}
          </p>
        )}
      </section>

      {/* Automatic Religious Days & Nights */}
      {religiousDays.length > 0 && (
        <section
          data-color-id="religious-days-section"
          data-color-label="Dini Günler Bölümü"
          className="bg-white border border-[#15803D]/30 rounded-2xl p-5 space-y-3"
        >
          <div className="flex items-center gap-2 text-[#15803D]">
            <Moon className="w-4 h-4" />
            <h2 className="text-sm font-semibold">
              {lang === 'de'
                ? 'Religiöse Tage & Nächte (automatisch berechnet)'
                : lang === 'ar'
                ? 'الأيام والليالي الدينية (تلقائي)'
                : 'Dini Gün ve Geceler (Otomatik Gösterim)'}
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {religiousDays.slice(0, 8).map((rd) => {
              const days = getDaysRemaining(rd.date);
              return (
                <div
                  key={rd.id}
                  data-color-id={`religious-day-${rd.id}`}
                  data-color-label={`Dini Gün: ${rd.title[lang]}`}
                  className={`rounded-xl border p-3.5 space-y-1 ${
                    days <= 14
                      ? 'bg-[#FDF2F2] border-[#E3010B]/35'
                      : 'bg-[#F8F9FA] border-[#E2E5E9]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-[#525B68]" dir="ltr">
                      {formatDateDisplay(rd.date, lang)}
                    </span>
                    <span className={days <= 14 ? 'text-[#E3010B] font-semibold' : 'text-[#15803D] font-semibold'}>
                      {days === 0
                        ? lang === 'de' ? 'Heute' : lang === 'ar' ? 'اليوم' : 'Bugün'
                        : lang === 'de' ? `in ${days} Tg.` : lang === 'ar' ? `${days} يوم` : `${days} gün`}
                    </span>
                  </div>
                  <h3 className="text-xs font-bold text-[#14181F]">{rd.title[lang]}</h3>
                  <p className="text-[11px] text-[#525B68] leading-snug">{rd.description[lang]}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Filter bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F3F6] border border-[#E2E5E9] rounded-xl">
          <button
            type="button"
            onClick={() => setFilterCat('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              filterCat === 'all' ? 'bg-white text-[#14181F] shadow-xs' : 'text-[#525B68] hover:text-[#14181F]'
            }`}
          >
            {t.allLabel}
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCat(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                filterCat === cat ? 'bg-white text-[#14181F] shadow-xs' : 'text-[#525B68] hover:text-[#14181F]'
              }`}
            >
              {t.annCategories[cat]}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-[#525B68] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchMembersPlaceholder}
            className="w-full ps-9 pe-3 py-2 text-sm bg-white border border-[#E2E5E9] rounded-xl text-[#14181F] placeholder:text-[#868E9C]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E5E9] rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-[#525B68]">{t.emptyBoard}</p>
          {isAdmin && (
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#14181F] hover:bg-[#E3010B] rounded-xl cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.addAnnouncementBtn}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const pKey: AnnouncementPriority = item.priority || (item.category === 'urgent' ? 'red' : 'white');
            const pStyle = PRIORITY_STYLES[pKey];
            const hasDe = Boolean(item.titleDe?.trim() || item.bodyDe?.trim());
            const waText = `*DITIB-Burscheid*\n${item.title}\n${item.body}${
              hasDe ? `\n\n${item.titleDe || ''}\n${item.bodyDe || ''}` : ''
            }`;
            return (
              <article
                key={item.id}
                className={`border rounded-2xl p-5 flex flex-col justify-between gap-4 ${pStyle.card}`}
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#525B68]">
                      {item.pinned && (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#E3010B]">
                          <Pin className="w-3 h-3" />
                          {t.pinnedLabel}
                        </span>
                      )}
                      <span className={`px-2 py-0.5 rounded-lg border text-[11px] font-semibold ${pStyle.badge}`}>
                        {pStyle.label[lang]}
                      </span>
                      <span>{t.annCategories[item.category]}</span>
                      <span className="tabular-nums">· {formatDateDisplay(item.date, lang)}</span>
                    </div>
                  </div>

                  {/* Bilingual display: TR and DE */}
                  <div className={`grid grid-cols-1 ${hasDe ? 'gap-3' : ''}`}>
                    <div className="space-y-1">
                      {hasDe && <span className="text-[10px] font-bold uppercase tracking-wider text-[#E3010B]">TR</span>}
                      <h2 className="text-base sm:text-lg font-semibold text-[#14181F]">{item.title}</h2>
                      <p className="text-sm text-[#374151] leading-relaxed whitespace-pre-line">{item.body}</p>
                    </div>
                    {hasDe && (
                      <div className="space-y-1 pt-2.5 border-t border-black/10">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#0B2D59]">DE</span>
                        {item.titleDe && <h3 className="text-sm sm:text-base font-semibold text-[#14181F]">{item.titleDe}</h3>}
                        {item.bodyDe && <p className="text-sm text-[#374151] leading-relaxed whitespace-pre-line">{item.bodyDe}</p>}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-black/10 text-xs text-[#525B68]">
                  <span>{item.authorName || 'Ditib Burscheid'}</span>
                  <div className="flex items-center gap-1">
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(waText)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="WhatsApp"
                      className="p-1.5 rounded-lg text-[#15803D] hover:bg-white/70"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => onTogglePin(item)}
                          title={item.pinned ? t.unpinAction : t.pinAction}
                          className={`p-1.5 rounded-lg hover:bg-white/70 transition-colors cursor-pointer ${
                            item.pinned ? 'text-[#E3010B]' : 'text-[#525B68]'
                          }`}
                        >
                          <Pin className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          title={t.editBtn}
                          className="p-1.5 rounded-lg text-[#525B68] hover:text-[#14181F] hover:bg-white/70 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(item)}
                          title={t.deleteBtn}
                          aria-label={t.deleteBtn}
                          className="p-1.5 rounded-lg text-[#E3010B] hover:bg-white/70 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E5E9] rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E5E9]">
              <h2 className="text-base font-semibold text-[#14181F]">
                {editing ? t.editAnnouncementTitle : t.newAnnouncementTitle}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-[#525B68] hover:text-[#14181F] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {/* Priority Color Selection */}
              <div>
                <span className="block text-xs font-medium text-[#525B68] mb-1.5">
                  {lang === 'de' ? 'Wichtigkeit / Farbe' : 'Önem Derecesi / Kart Rengi'}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(['white', 'yellow', 'red'] as AnnouncementPriority[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriority(p)}
                      className={`py-2 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                        PRIORITY_STYLES[p].card
                      } ${priority === p ? 'ring-2 ring-[#14181F]' : 'opacity-70 hover:opacity-100'}`}
                    >
                      {PRIORITY_STYLES[p].label[lang]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Bilingual TR / DE Inputs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2.5 p-3.5 rounded-xl bg-[#FDF2F2]/40 border border-[#E3010B]/20">
                  <span className="text-[11px] font-bold uppercase text-[#E3010B]">Türkçe *</span>
                  <input
                    type="text"
                    required
                    maxLength={180}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Türkçe Başlık"
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                  />
                  <textarea
                    required
                    rows={4}
                    maxLength={2000}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Türkçe duyuru metni..."
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                  />
                </div>
                <div className="space-y-2.5 p-3.5 rounded-xl bg-[#EFF6FF]/40 border border-[#0B2D59]/20">
                  <span className="text-[11px] font-bold uppercase text-[#0B2D59]">Deutsch</span>
                  <input
                    type="text"
                    maxLength={180}
                    value={titleDe}
                    onChange={(e) => setTitleDe(e.target.value)}
                    placeholder="Deutscher Titel"
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                  />
                  <textarea
                    rows={4}
                    maxLength={2000}
                    value={bodyDe}
                    onChange={(e) => setBodyDe(e.target.value)}
                    placeholder="Deutscher Bekanntmachungstext..."
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">{t.categoryLabel}</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {t.annCategories[c]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">{t.dateLabel}</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F] tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex-1">
                  <label className="block text-xs font-medium text-[#525B68] mb-1">{t.authorLabel}</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                  />
                </div>
                <label className="flex items-center gap-2 text-sm text-[#14181F] pt-5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={pinned}
                    onChange={(e) => setPinned(e.target.checked)}
                    className="w-4 h-4 accent-[#E3010B]"
                  />
                  <span>{t.pinnedLabel}</span>
                </label>
              </div>

              {/* Notification Channel Checkboxes */}
              <div className="p-3.5 rounded-xl bg-[#F8F9FA] border border-[#E2E5E9] space-y-2">
                <p className="text-xs font-bold text-[#14181F] flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-[#E3010B]" />
                  {lang === 'de'
                    ? 'Benachrichtigung senden über:'
                    : 'Kaydedince otomatik bildirim gönder:'}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-medium">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={sendPush}
                      onChange={(e) => setSendPush(e.target.checked)}
                      className="w-4 h-4 accent-[#E3010B]"
                    />
                    <span>Push Nachricht</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={sendWhatsapp}
                      onChange={(e) => setSendWhatsapp(e.target.checked)}
                      className="w-4 h-4 accent-[#15803D]"
                    />
                    <span>WhatsApp</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={sendEmail}
                      onChange={(e) => setSendEmail(e.target.checked)}
                      className="w-4 h-4 accent-[#0B2D59]"
                    />
                    <span>E-Mail</span>
                  </label>
                  <label className="flex items-center gap-2 font-bold cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={allChecked}
                      onChange={(e) => toggleAllChannels(e.target.checked)}
                      className="w-4 h-4 accent-[#E3010B]"
                    />
                    <span>{lang === 'de' ? 'Alle' : 'Hepsi'}</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E5E9]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#14181F] border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] cursor-pointer"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? t.savingBtn : t.saveBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => {
            if (!deleting) setPendingDelete(null);
          }}
        >
          <div
            className="bg-white border border-[#E2E5E9] rounded-2xl w-full max-w-md shadow-xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-[#FEF2F2] text-[#E3010B] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <h3 className="text-base font-semibold text-[#14181F]">
                  {lang === 'de'
                    ? 'Ankündigung löschen?'
                    : lang === 'ar'
                    ? 'حذف الإعلان؟'
                    : 'Duyuru silinsin mi?'}
                </h3>
                <p className="text-sm text-[#525B68] break-words">
                  {pendingDelete.title}
                </p>
                <p className="text-xs text-[#525B68]">
                  {t.confirmDelete}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                className="px-4 py-2 text-sm font-medium text-[#14181F] border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] disabled:opacity-50 cursor-pointer"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  if (deleting) return;
                  setDeleting(true);
                  try {
                    await onDeleteAnnouncement(pendingDelete.id);
                    setPendingDelete(null);
                  } finally {
                    setDeleting(false);
                  }
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl disabled:opacity-60 cursor-pointer"
              >
                {deleting ? '...' : t.deleteBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
