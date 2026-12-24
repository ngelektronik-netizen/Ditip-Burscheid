import { useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Images,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { compressImageFileToDataUrl, formatDateDisplay } from '../lib/format';
import type { GalleryPhoto, Language } from '../types';

export const GALLERY_STORAGE_KEY = 'ditib_gallery_v1';

const DEFAULT_GALLERY_PHOTOS: GalleryPhoto[] = [
  {
    id: 'gal_mosque_main',
    title: 'DITIB-Burscheid Cami',
    category: 'mosque',
    date: '2026-12-23',
    caption: 'Massiefen 1, 51399 Burscheid',
    dataUrl: '/assets/aistudio/image_3c83b221.png',
  },
];

export function loadGalleryPhotos(): GalleryPhoto[] {
  try {
    const raw = localStorage.getItem(GALLERY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GalleryPhoto[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore corrupt storage
  }
  return DEFAULT_GALLERY_PHOTOS;
}

type CategoryFilter = 'all' | GalleryPhoto['category'];

const CATEGORY_LABELS: Record<CategoryFilter, Record<Language, string>> = {
  all: { tr: 'Tümü', de: 'Alle', ar: 'الكل' },
  mosque: { tr: 'Cami', de: 'Moschee', ar: 'المسجد' },
  event: { tr: 'Etkinlik', de: 'Veranstaltung', ar: 'فعالية' },
  kermes: { tr: 'Kermes', de: 'Kermes', ar: 'بازار' },
  youth: { tr: 'Gençlik', de: 'Jugend', ar: 'الشباب' },
  community: { tr: 'Cemaat', de: 'Gemeinde', ar: 'الجماعة' },
};

interface GalleryPageProps {
  lang: Language;
  photos: GalleryPhoto[];
  canEdit: boolean;
  onChange: (next: GalleryPhoto[]) => void;
}

export function GalleryPage({ lang, photos, canEdit, onChange }: GalleryPageProps) {
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  // Add photo modal state
  const [draftTitle, setDraftTitle] = useState('');
  const [draftCategory, setDraftCategory] = useState<GalleryPhoto['category']>('community');
  const [draftDate, setDraftDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [draftCaption, setDraftCaption] = useState('');
  const [draftImages, setDraftImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const visiblePhotos = useMemo(() => {
    const base = filter === 'all' ? photos : photos.filter((p) => p.category === filter);
    return [...base].sort((a, b) => b.date.localeCompare(a.date));
  }, [filter, photos]);

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setBusy(true);
    try {
      const results: string[] = [];
      for (const file of files.slice(0, 12)) {
        const dataUrl = await compressImageFileToDataUrl(file, 1100, 900, 0.8);
        results.push(dataUrl);
      }
      setDraftImages((prev) => [...prev, ...results]);
    } catch {
      // ignore unreadable file
    } finally {
      setBusy(false);
    }
  };

  const openAddModal = () => {
    setDraftTitle('');
    setDraftCategory('community');
    setDraftDate(new Date().toISOString().slice(0, 10));
    setDraftCaption('');
    setDraftImages([]);
    setModalOpen(true);
  };

  const handleSavePhotos = (e: React.FormEvent) => {
    e.preventDefault();
    if (draftImages.length === 0) return;
    const added: GalleryPhoto[] = draftImages.map((dataUrl, i) => ({
      id: `gal_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      title:
        draftTitle.trim() ||
        (lang === 'de'
          ? `Foto ${photos.length + i + 1}`
          : lang === 'ar'
          ? `صورة ${photos.length + i + 1}`
          : `Fotoğraf ${photos.length + i + 1}`),
      category: draftCategory,
      date: draftDate || new Date().toISOString().slice(0, 10),
      caption: draftCaption.trim() || undefined,
      dataUrl,
    }));
    onChange([...added, ...photos]);
    setModalOpen(false);
  };

  const handleDeletePhoto = (id: string) => {
    const msg =
      lang === 'de'
        ? 'Dieses Foto wirklich löschen?'
        : lang === 'ar'
        ? 'هل تريد حذف هذه الصورة؟'
        : 'Bu fotoğraf silinsin mi?';
    if (!window.confirm(msg)) return;
    onChange(photos.filter((p) => p.id !== id));
    setLightboxIdx(null);
  };

  const pageTitle =
    lang === 'de'
      ? 'Bildergalerie'
      : lang === 'ar'
      ? 'معرض الصور'
      : 'Resim Galerisi';
  const pageSubtitle =
    lang === 'de'
      ? 'Eindrücke aus unserer Moschee, Veranstaltungen, Kermes und Jugendarbeit.'
      : lang === 'ar'
      ? 'صور من المسجد والفعاليات والبازار وأنشطة الشباب.'
      : 'Camimizden, etkinliklerden, kermeslerden ve cemaat buluşmalarından kareler.';

  const activeLightbox =
    lightboxIdx !== null && visiblePhotos[lightboxIdx] ? visiblePhotos[lightboxIdx] : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="bg-white border border-[#E2E5E9] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight flex items-center gap-2.5">
            <Images className="w-6 h-6 text-[#E3010B]" />
            <span>{pageTitle}</span>
          </h1>
          <p className="text-sm text-[#525B68]">{pageSubtitle}</p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl cursor-pointer self-start sm:self-auto whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {lang === 'de' ? 'Fotos hinzufügen' : lang === 'ar' ? 'إضافة صور' : 'Resim Ekle'}
          </button>
        )}
      </section>

      {/* Category filter strip */}
      <div className="flex flex-wrap gap-2">
        {(Object.keys(CATEGORY_LABELS) as CategoryFilter[]).map((key) => {
          const active = filter === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#E3010B] border-[#E3010B] text-white'
                  : 'bg-white border-[#E2E5E9] text-[#525B68] hover:text-[#14181F] hover:bg-[#F1F3F6]'
              }`}
            >
              {CATEGORY_LABELS[key][lang]}
            </button>
          );
        })}
      </div>

      {/* Gallery Grid */}
      {visiblePhotos.length === 0 ? (
        <section className="bg-white border border-[#E2E5E9] rounded-2xl p-12 text-center space-y-3">
          <Images className="w-10 h-10 mx-auto text-[#E3010B]/40" />
          <p className="text-sm text-[#525B68]">
            {lang === 'de'
              ? 'In dieser Kategorie sind noch keine Bilder vorhanden.'
              : lang === 'ar'
              ? 'لا توجد صور في هذا التصنيف بعد.'
              : 'Bu kategoride henüz resim eklenmemiş.'}
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visiblePhotos.map((photo, idx) => (
            <article
              key={photo.id}
              className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden flex flex-col group"
            >
              <button
                type="button"
                onClick={() => setLightboxIdx(idx)}
                className="relative aspect-[4/3] w-full bg-[#ECEFF3] overflow-hidden cursor-pointer block text-start"
              >
                <img
                  src={photo.dataUrl}
                  alt={photo.title}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              </button>
              <div className="p-4 flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <h2 className="text-sm font-semibold text-[#14181F] truncate">{photo.title}</h2>
                  <p className="text-[11px] text-[#525B68]">
                    {CATEGORY_LABELS[photo.category][lang]} ·{' '}
                    <span className="font-mono tabular-nums" dir="ltr">
                      {formatDateDisplay(photo.date, lang)}
                    </span>
                  </p>
                  {photo.caption && (
                    <p className="text-xs text-[#525B68] line-clamp-2 pt-1">{photo.caption}</p>
                  )}
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => handleDeletePhoto(photo.id)}
                    title={lang === 'de' ? 'Löschen' : lang === 'ar' ? 'حذف' : 'Sil'}
                    className="p-1.5 rounded-lg text-[#E3010B] hover:bg-[#FEF2F2] shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Lightbox Viewer */}
      {activeLightbox && lightboxIdx !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightboxIdx(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxIdx(null)}
            aria-label="Close"
            className="absolute top-4 end-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {visiblePhotos.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIdx((lightboxIdx - 1 + visiblePhotos.length) % visiblePhotos.length);
                }}
                aria-label="Previous"
                className="absolute start-3 sm:start-6 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIdx((lightboxIdx + 1) % visiblePhotos.length);
                }}
                aria-label="Next"
                className="absolute end-3 sm:end-6 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          <div
            className="max-w-4xl w-full flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={activeLightbox.dataUrl}
              alt={activeLightbox.title}
              className="max-h-[75vh] w-auto max-w-full rounded-xl object-contain"
            />
            <div className="text-center text-white space-y-0.5">
              <p className="text-base font-semibold">{activeLightbox.title}</p>
              <p className="text-xs text-white/75">
                {CATEGORY_LABELS[activeLightbox.category][lang]} ·{' '}
                {formatDateDisplay(activeLightbox.date, lang)}
              </p>
              {activeLightbox.caption && (
                <p className="text-xs text-white/85 pt-1">{activeLightbox.caption}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Photos Modal (with sticky bottom-right Save button) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E5E9] rounded-2xl w-full max-w-xl max-h-[92vh] flex flex-col shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E5E9] shrink-0">
              <h2 className="text-base font-bold text-[#14181F]">
                {lang === 'de' ? 'Fotos hochladen' : lang === 'ar' ? 'رفع الصور' : 'Resim Yükle'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#525B68] hover:bg-[#F1F3F6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              id="gallery-upload-form"
              onSubmit={handleSavePhotos}
              className="p-6 space-y-4 overflow-y-auto flex-1"
            >
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFilesSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={busy}
                  className="w-full py-6 px-4 rounded-xl border-2 border-dashed border-[#E3010B]/40 bg-[#FEF2F2]/50 hover:bg-[#FEF2F2] text-[#E3010B] flex flex-col items-center justify-center gap-1.5 text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  <ImagePlus className="w-6 h-6" />
                  <span>
                    {busy
                      ? '...'
                      : lang === 'de'
                      ? 'Bilder auswählen (mehrfach möglich)'
                      : lang === 'ar'
                      ? 'اختر صورة أو أكثر'
                      : 'Resim seç (birden fazla seçebilirsiniz)'}
                  </span>
                </button>
              </div>

              {draftImages.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {draftImages.map((src, i) => (
                    <div key={i} className="relative aspect-square rounded-lg overflow-hidden border border-[#E2E5E9]">
                      <img src={src} alt="" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setDraftImages((prev) => prev.filter((_, idx) => idx !== i))}
                        className="absolute top-1 end-1 w-6 h-6 rounded-full bg-white/95 text-[#E3010B] flex items-center justify-center shadow cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">
                    {lang === 'de' ? 'Titel' : lang === 'ar' ? 'العنوان' : 'Başlık'}
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder={
                      lang === 'de' ? 'z. B. Sommer-Kermes' : lang === 'ar' ? 'مثال: بازار الصيف' : 'Örn: Kış Kermesi'
                    }
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E5E9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">
                    {lang === 'de' ? 'Kategorie' : lang === 'ar' ? 'التصنيف' : 'Kategori'}
                  </label>
                  <select
                    value={draftCategory}
                    onChange={(e) => setDraftCategory(e.target.value as GalleryPhoto['category'])}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E5E9] bg-white"
                  >
                    {(['mosque', 'event', 'kermes', 'youth', 'community'] as GalleryPhoto['category'][]).map((k) => (
                      <option key={k} value={k}>
                        {CATEGORY_LABELS[k][lang]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'Datum' : lang === 'ar' ? 'التاريخ' : 'Tarih'}
                </label>
                <input
                  type="date"
                  value={draftDate}
                  onChange={(e) => setDraftDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E5E9]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'Beschreibung (optional)' : lang === 'ar' ? 'وصف (اختياري)' : 'Açıklama (isteğe bağlı)'}
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={draftCaption}
                  onChange={(e) => setDraftCaption(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E5E9]"
                />
              </div>
            </form>

            <div className="px-6 py-3.5 border-t border-[#E2E5E9] bg-[#F8F9FA] flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-[#14181F] bg-white border border-[#E2E5E9] hover:bg-[#F1F3F6] rounded-xl cursor-pointer"
              >
                {lang === 'de' ? 'Abbrechen' : lang === 'ar' ? 'إلغاء' : 'Vazgeç'}
              </button>
              <button
                type="submit"
                form="gallery-upload-form"
                disabled={draftImages.length === 0 || busy}
                className="px-5 py-2 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl cursor-pointer disabled:opacity-50"
              >
                {lang === 'de' ? 'Speichern' : lang === 'ar' ? 'حفظ' : 'Kaydet'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
