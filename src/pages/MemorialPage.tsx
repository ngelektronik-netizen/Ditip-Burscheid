import { useRef, useState } from 'react';
import {
  Check,
  Flower2,
  ImagePlus,
  Pencil,
  Plus,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { compressImageFileToDataUrl } from '../lib/format';
import type { Language, MemorialEntry, MemorialSettings } from '../types';

export const DEFAULT_MEMORIAL_SETTINGS: MemorialSettings = {
  title: 'Allah Rahmet Eylesin',
  subtitle: 'Aramızdan ayrılan kıymetli büyüklerimizi ve kardeşlerimizi rahmet, minnet ve dua ile anıyoruz.',
};

interface MemorialPageProps {
  lang: Language;
  entries: MemorialEntry[];
  settings: MemorialSettings;
  canEdit: boolean;
  onSaveSettings: (next: MemorialSettings) => Promise<void> | void;
  onSaveEntry: (entry: MemorialEntry) => Promise<void> | void;
  onDeleteEntry: (id: string) => Promise<void> | void;
}

export function MemorialPage({
  lang,
  entries,
  settings,
  canEdit,
  onSaveSettings,
  onSaveEntry,
  onDeleteEntry,
}: MemorialPageProps) {
  const [editingHeader, setEditingHeader] = useState(false);
  const [draftTitle, setDraftTitle] = useState(settings.title || DEFAULT_MEMORIAL_SETTINGS.title);
  const [draftSubtitle, setDraftSubtitle] = useState(
    settings.subtitle ?? DEFAULT_MEMORIAL_SETTINGS.subtitle ?? '',
  );
  const [savingHeader, setSavingHeader] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<MemorialEntry | null>(null);
  const [fullName, setFullName] = useState('');
  const [deathYear, setDeathYear] = useState('');
  const [note, setNote] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const openHeaderEdit = () => {
    setDraftTitle(settings.title || DEFAULT_MEMORIAL_SETTINGS.title);
    setDraftSubtitle(settings.subtitle ?? '');
    setEditingHeader(true);
  };

  const handleSaveHeader = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = draftTitle.trim().slice(0, 160);
    if (!cleanTitle) return;
    setSavingHeader(true);
    try {
      await onSaveSettings({
        title: cleanTitle,
        subtitle: draftSubtitle.trim().slice(0, 400),
      });
      setEditingHeader(false);
    } finally {
      setSavingHeader(false);
    }
  };

  const openAddModal = () => {
    setEditingEntry(null);
    setFullName('');
    setDeathYear('');
    setNote('');
    setPhotoDataUrl('');
    setPhotoError(null);
    setModalOpen(true);
  };

  const openEditModal = (entry: MemorialEntry) => {
    setEditingEntry(entry);
    setFullName(entry.fullName);
    setDeathYear(entry.deathYear);
    setNote(entry.note || '');
    setPhotoDataUrl(entry.photoDataUrl || '');
    setPhotoError(null);
    setModalOpen(true);
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    try {
      const compressed = await compressImageFileToDataUrl(file, 480, 600, 0.82);
      setPhotoDataUrl(compressed);
    } catch {
      setPhotoError(
        lang === 'de'
          ? 'Bild konnte nicht geladen werden.'
          : lang === 'ar'
          ? 'تعذر تحميل الصورة.'
          : 'Resim yüklenemedi. Lütfen başka bir görsel seçin.',
      );
    }
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim().slice(0, 140);
    if (!cleanName) return;
    setSavingEntry(true);
    try {
      const next: MemorialEntry = {
        id: editingEntry?.id || `mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        fullName: cleanName,
        deathYear: deathYear.trim().slice(0, 40),
        note: note.trim().slice(0, 300),
        photoDataUrl: photoDataUrl || '',
        sortIndex: editingEntry?.sortIndex ?? entries.length,
      };
      await onSaveEntry(next);
      setModalOpen(false);
    } finally {
      setSavingEntry(false);
    }
  };

  const headingText = settings.title?.trim() || DEFAULT_MEMORIAL_SETTINGS.title;
  const subtitleText =
    settings.subtitle !== undefined
      ? settings.subtitle
      : DEFAULT_MEMORIAL_SETTINGS.subtitle || '';

  return (
    <div
      data-color-id="memorial-section"
      data-color-label="Ahde Vefa Bölümü"
      className="space-y-6"
    >
      {/* Editable Title Header Card */}
      <section
        data-color-id="memorial-header"
        data-color-label="Ahde Vefa Başlık Alanı"
        className="bg-white border border-[#E2E5E9] rounded-2xl p-6 sm:p-8 text-center space-y-3"
      >
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#14181F]/5 text-[#525B68] mx-auto">
          <Flower2 className="w-6 h-6" />
        </div>

        {editingHeader && canEdit ? (
          <form onSubmit={handleSaveHeader} className="max-w-xl mx-auto space-y-3 text-start pt-1">
            <div>
              <label className="block text-xs font-medium text-[#525B68] mb-1">
                {lang === 'de' ? 'Seitentitel' : lang === 'ar' ? 'عنوان الصفحة' : 'Sayfa Başlığı'}
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                className="w-full px-3.5 py-2 text-base font-bold text-center border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#525B68] mb-1">
                {lang === 'de' ? 'Untertitel (optional)' : lang === 'ar' ? 'نص فرعي (اختياري)' : 'Alt Yazı (isteğe bağlı)'}
              </label>
              <textarea
                rows={2}
                maxLength={400}
                value={draftSubtitle}
                onChange={(e) => setDraftSubtitle(e.target.value)}
                className="w-full px-3.5 py-2 text-sm text-center border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
              />
            </div>
            <div className="flex justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingHeader(false)}
                className="px-4 py-1.5 text-xs font-medium rounded-xl border border-[#E2E5E9] text-[#525B68] hover:bg-[#F1F3F6] cursor-pointer"
              >
                {lang === 'de' ? 'Abbrechen' : lang === 'ar' ? 'إلغاء' : 'İptal'}
              </button>
              <button
                type="submit"
                disabled={savingHeader}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-xl bg-[#14181F] hover:bg-[#E3010B] text-white cursor-pointer disabled:opacity-60"
              >
                <Check className="w-3.5 h-3.5" />
                {lang === 'de' ? 'Speichern' : lang === 'ar' ? 'حفظ' : 'Kaydet'}
              </button>
            </div>
          </form>
        ) : (
          <>
            <h1
              data-color-id="memorial-title"
              data-color-label="Ahde Vefa Başlığı"
              className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-[#14181F]"
            >
              {headingText}
            </h1>
            {subtitleText && (
              <p className="text-sm text-[#525B68] max-w-2xl mx-auto leading-relaxed">
                {subtitleText}
              </p>
            )}
          </>
        )}

        {canEdit && !editingHeader && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={openHeaderEdit}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#E2E5E9] bg-[#F8F9FA] text-[#14181F] hover:bg-[#F1F3F6] cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              {lang === 'de' ? 'Titel ändern' : lang === 'ar' ? 'تعديل العنوان' : 'Başlığı Düzenle'}
            </button>
            <button
              type="button"
              data-color-id="memorial-add-btn"
              data-color-label="Ahde Vefa Kişi Ekle Butonu"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#14181F] hover:bg-[#E3010B] text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {lang === 'de' ? 'Person hinzufügen' : lang === 'ar' ? 'إضافة شخص' : 'Kişi Ekle'}
            </button>
          </div>
        )}
      </section>

      {/* Cards Grid */}
      {entries.length === 0 ? (
        <section
          data-color-id="memorial-empty-card"
          data-color-label="Ahde Vefa Boş Kutu"
          className="bg-white border border-[#E2E5E9] rounded-2xl p-10 sm:p-14 text-center space-y-3"
        >
          <UserRound className="w-10 h-10 mx-auto text-[#868E9C]/60" />
          <p className="text-sm text-[#525B68]">
            {lang === 'de'
              ? 'Noch keine Einträge in Ahde Vefa vorhanden.'
              : lang === 'ar'
              ? 'لا توجد سجلات بعد.'
              : 'Ahde Vefa sayfasında henüz kayıt yok.'}
          </p>
          {canEdit && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#14181F] hover:bg-[#E3010B] text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {lang === 'de' ? 'Ersten Eintrag hinzufügen' : lang === 'ar' ? 'إضافة أول سجل' : 'İlk Kişiyi Ekle'}
            </button>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {entries.map((entry) => (
            <div
              key={entry.id}
              data-color-id={`memorial-card-${entry.id}`}
              data-color-label={`Ahde Vefa: ${entry.fullName}`}
              className="bg-white border border-[#E2E5E9] rounded-2xl p-5 flex flex-col items-center text-center gap-3.5 relative group"
            >
              {/* Slightly larger portrait frame than Profilim's w-28 h-28 */}
              <div
                data-color-id={`memorial-photo-${entry.id}`}
                data-color-label={`Fotoğraf: ${entry.fullName}`}
                className="w-40 h-48 rounded-2xl overflow-hidden border border-[#E2E5E9] bg-[#F8F9FA] flex items-center justify-center shrink-0"
              >
                {entry.photoDataUrl ? (
                  <img
                    src={entry.photoDataUrl}
                    alt={entry.fullName}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <UserRound className="w-12 h-12 text-[#9AA2AE]" />
                )}
              </div>

              <div className="space-y-1 min-w-0 w-full">
                <h2 className="text-base font-bold text-[#14181F] break-words">
                  {entry.fullName}
                </h2>
                {entry.deathYear && (
                  <p className="text-sm font-mono font-semibold text-[#525B68] tabular-nums" dir="ltr">
                    {entry.deathYear}
                  </p>
                )}
                {entry.note && (
                  <p className="text-xs text-[#6B7280] leading-relaxed pt-0.5 break-words">
                    {entry.note}
                  </p>
                )}
              </div>

              {canEdit && (
                <div className="flex items-center justify-center gap-1.5 pt-2 mt-auto w-full border-t border-[#E2E5E9]/70">
                  <button
                    type="button"
                    onClick={() => openEditModal(entry)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#E2E5E9] text-[#14181F] hover:bg-[#F1F3F6] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    {lang === 'de' ? 'Bearbeiten' : lang === 'ar' ? 'تعديل' : 'Düzenle'}
                  </button>
                  {confirmDeleteId === entry.id ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          void onDeleteEntry(entry.id);
                        }}
                        className="px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[#E3010B] text-white cursor-pointer"
                      >
                        {lang === 'de' ? 'Ja' : lang === 'ar' ? 'نعم' : 'Sil'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 text-xs font-medium rounded-lg border border-[#E2E5E9] text-[#525B68] cursor-pointer"
                      >
                        {lang === 'de' ? 'Nein' : lang === 'ar' ? 'لا' : 'Vazgeç'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(entry.id)}
                      className="p-1.5 rounded-lg text-[#E3010B] hover:bg-[#FEF2F2] cursor-pointer"
                      title={lang === 'de' ? 'Löschen' : lang === 'ar' ? 'حذف' : 'Sil'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Memorial Entry Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E5E9] rounded-2xl w-full max-w-md max-h-[92vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E5E9]">
              <h2 className="text-base font-bold text-[#14181F]">
                {editingEntry
                  ? lang === 'de'
                    ? 'Eintrag bearbeiten'
                    : lang === 'ar'
                    ? 'تعديل السجل'
                    : 'Kayıt Düzenle'
                  : lang === 'de'
                  ? 'Person hinzufügen'
                  : lang === 'ar'
                  ? 'إضافة شخص'
                  : 'Ahde Vefa · Kişi Ekle'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-[#525B68] hover:text-[#14181F] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="p-6 space-y-4">
              {/* Photo Upload */}
              <div className="flex flex-col items-center gap-2.5">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="hidden"
                />
                <div className="w-40 h-48 rounded-2xl overflow-hidden border-2 border-dashed border-[#D0D5DC] bg-[#F8F9FA] flex items-center justify-center">
                  {photoDataUrl ? (
                    <img
                      src={photoDataUrl}
                      alt={fullName || 'Foto'}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <div className="text-center p-3 text-[#868E9C] space-y-1">
                      <ImagePlus className="w-7 h-7 mx-auto" />
                      <p className="text-[11px]">
                        {lang === 'de' ? 'Portrait hochladen' : lang === 'ar' ? 'رفع صورة' : 'Resim Yükle'}
                      </p>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-[#E2E5E9] bg-[#F8F9FA] text-[#14181F] hover:bg-[#F1F3F6] cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    {photoDataUrl
                      ? lang === 'de'
                        ? 'Foto ändern'
                        : lang === 'ar'
                        ? 'تغيير الصورة'
                        : 'Resmi Değiştir'
                      : lang === 'de'
                      ? 'Foto wählen'
                      : lang === 'ar'
                      ? 'اختيار صورة'
                      : 'Resim Seç'}
                  </button>
                  {photoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoDataUrl('')}
                      className="px-2.5 py-1.5 text-xs font-medium rounded-xl border border-[#E2E5E9] text-[#E3010B] hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      {lang === 'de' ? 'Entfernen' : lang === 'ar' ? 'إزالة' : 'Kaldır'}
                    </button>
                  )}
                </div>
                {photoError && <p className="text-xs text-[#E3010B]">{photoError}</p>}
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#525B68]">
                  {lang === 'de' ? 'Vor- und Nachname *' : lang === 'ar' ? 'الاسم الكامل *' : 'Adı Soyadı *'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={lang === 'de' ? 'z. B. Ahmet Yılmaz' : 'Örn: Ahmet Yılmaz'}
                  className="w-full px-3.5 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#525B68]">
                  {lang === 'de' ? 'Sterbejahr' : lang === 'ar' ? 'سنة الوفاة' : 'Ölüm Yılı'}
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={deathYear}
                  onChange={(e) => setDeathYear(e.target.value)}
                  placeholder={lang === 'de' ? 'z. B. 2024 oder 1948 - 2024' : 'Örn: 2024 veya 1948 - 2024'}
                  className="w-full px-3.5 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F] font-mono tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#525B68]">
                  {lang === 'de' ? 'Kurze Notiz / Gebet (optional)' : lang === 'ar' ? 'دعاء / ملاحظة (اختياري)' : 'Dua / Kısa Not (isteğe bağlı)'}
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={lang === 'de' ? 'Möge Allah ihm/ihr barmherzig sein' : 'Ruhu şad, mekânı cennet olsun'}
                  className="w-full px-3.5 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E5E9]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded-xl border border-[#E2E5E9] text-[#14181F] hover:bg-[#F1F3F6] cursor-pointer"
                >
                  {lang === 'de' ? 'Abbrechen' : lang === 'ar' ? 'إلغاء' : 'İptal'}
                </button>
                <button
                  type="submit"
                  disabled={savingEntry}
                  className="px-5 py-2 text-sm font-semibold rounded-xl bg-[#14181F] hover:bg-[#E3010B] text-white cursor-pointer disabled:opacity-60"
                >
                  {savingEntry
                    ? lang === 'de'
                      ? 'Speichert...'
                      : 'Kaydediliyor...'
                    : lang === 'de'
                    ? 'Speichern'
                    : lang === 'ar'
                    ? 'حفظ'
                    : 'Kaydet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
