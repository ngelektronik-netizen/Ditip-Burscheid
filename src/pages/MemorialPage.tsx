import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Flower2,
  GripVertical,
  ImagePlus,
  ListFilter,
  Pencil,
  Plus,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { compressImageFileToDataUrl, splitFullName } from '../lib/format';
import type { Language, MemorialEntry, MemorialSettings } from '../types';

export const DEFAULT_MEMORIAL_SETTINGS: MemorialSettings = {
  title: 'Allah Rahmet Eylesin',
  subtitle: 'Aramızdan ayrılan kıymetli büyüklerimizi ve kardeşlerimizi rahmet, minnet ve dua ile anıyoruz.',
};

type MemorialSortMode =
  | 'custom'
  | 'firstName_asc'
  | 'firstName_desc'
  | 'lastName_asc'
  | 'deathDate_desc'
  | 'deathDate_asc'
  | 'birthDate_asc'
  | 'birthDate_desc';

interface MemorialPageProps {
  lang: Language;
  entries: MemorialEntry[];
  settings: MemorialSettings;
  canEdit: boolean;
  onSaveSettings: (next: MemorialSettings) => Promise<void> | void;
  onSaveEntry: (entry: MemorialEntry) => Promise<void> | void;
  onDeleteEntry: (id: string) => Promise<void> | void;
  onReorderEntries?: (next: MemorialEntry[]) => Promise<void> | void;
}

function getEntryNames(entry: MemorialEntry): { firstName: string; lastName: string; fullName: string } {
  if (entry.firstName || entry.lastName) {
    const fn = (entry.firstName || '').trim();
    const ln = (entry.lastName || '').trim();
    return {
      firstName: fn,
      lastName: ln,
      fullName: `${fn} ${ln}`.trim() || entry.fullName || '',
    };
  }
  const split = splitFullName(entry.fullName || '');
  return {
    firstName: split.firstName,
    lastName: split.lastName,
    fullName: (entry.fullName || '').trim(),
  };
}

function parseSortableDate(raw?: string): number | null {
  const s = (raw || '').trim();
  if (!s) return null;
  // YYYY-MM-DD
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (iso) {
    return Number(iso[1]) * 10000 + Number(iso[2]) * 100 + Number(iso[3]);
  }
  // DD.MM.YYYY or DD/MM/YYYY
  const dmy = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
  if (dmy) {
    return Number(dmy[3]) * 10000 + Number(dmy[2]) * 100 + Number(dmy[1]);
  }
  // Single year or range containing a 4-digit year (take last year for ranges like 1948 - 2024)
  const years = s.match(/\b(1[5-9]\d{2}|20\d{2})\b/g);
  if (years && years.length > 0) {
    return Number(years[years.length - 1]) * 10000;
  }
  return null;
}

function formatDateLabel(raw?: string): string {
  const s = (raw || '').trim();
  if (!s) return '';
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (iso) return `${iso[3]}.${iso[2]}.${iso[1]}`;
  return s;
}

function isoToDisplay(isoVal: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoVal);
  if (!m) return isoVal;
  return `${m[3]}.${m[2]}.${m[1]}`;
}

export function MemorialPage({
  lang,
  entries,
  settings,
  canEdit,
  onSaveSettings,
  onSaveEntry,
  onDeleteEntry,
  onReorderEntries,
}: MemorialPageProps) {
  const [editingHeader, setEditingHeader] = useState(false);
  const [draftTitle, setDraftTitle] = useState(settings.title || DEFAULT_MEMORIAL_SETTINGS.title);
  const [draftSubtitle, setDraftSubtitle] = useState(
    settings.subtitle ?? DEFAULT_MEMORIAL_SETTINGS.subtitle ?? '',
  );
  const [savingHeader, setSavingHeader] = useState(false);

  const [sortMode, setSortMode] = useState<MemorialSortMode>('custom');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<MemorialEntry | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [deathDate, setDeathDate] = useState('');
  const [note, setNote] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const birthPickerRef = useRef<HTMLInputElement>(null);
  const deathPickerRef = useRef<HTMLInputElement>(null);

  const baseOrderedEntries = useMemo(
    () => [...entries].sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0)),
    [entries],
  );

  const displayEntries = useMemo(() => {
    const list = [...baseOrderedEntries];
    if (sortMode === 'custom') return list;

    const collator = new Intl.Collator(lang === 'de' ? 'de' : 'tr', { sensitivity: 'base' });
    list.sort((a, b) => {
      const na = getEntryNames(a);
      const nb = getEntryNames(b);
      if (sortMode === 'firstName_asc') {
        return collator.compare(na.firstName || na.fullName, nb.firstName || nb.fullName);
      }
      if (sortMode === 'firstName_desc') {
        return collator.compare(nb.firstName || nb.fullName, na.firstName || na.fullName);
      }
      if (sortMode === 'lastName_asc') {
        const cmp = collator.compare(na.lastName || na.fullName, nb.lastName || nb.fullName);
        return cmp !== 0 ? cmp : collator.compare(na.firstName, nb.firstName);
      }
      if (sortMode === 'deathDate_desc' || sortMode === 'deathDate_asc') {
        const da = parseSortableDate(a.deathDate || a.deathYear);
        const db = parseSortableDate(b.deathDate || b.deathYear);
        if (da === null && db === null) return 0;
        if (da === null) return 1;
        if (db === null) return -1;
        return sortMode === 'deathDate_desc' ? db - da : da - db;
      }
      if (sortMode === 'birthDate_asc' || sortMode === 'birthDate_desc') {
        const ba = parseSortableDate(a.birthDate);
        const bb = parseSortableDate(b.birthDate);
        if (ba === null && bb === null) return 0;
        if (ba === null) return 1;
        if (bb === null) return -1;
        return sortMode === 'birthDate_asc' ? ba - bb : bb - ba;
      }
      return 0;
    });
    return list;
  }, [baseOrderedEntries, lang, sortMode]);

  const canReorderNow = canEdit && sortMode === 'custom' && entries.length > 1 && Boolean(onReorderEntries);

  const commitReorder = (nextList: MemorialEntry[]) => {
    if (!onReorderEntries) return;
    const reindexed = nextList.map((item, idx) => ({ ...item, sortIndex: idx }));
    void onReorderEntries(reindexed);
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= baseOrderedEntries.length) return;
    const next = [...baseOrderedEntries];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    commitReorder(next);
  };

  const handleDropOn = (targetId: string) => {
    if (!draggedId || draggedId === targetId || !canReorderNow) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const fromIdx = baseOrderedEntries.findIndex((e) => e.id === draggedId);
    const toIdx = baseOrderedEntries.findIndex((e) => e.id === targetId);
    if (fromIdx === -1 || toIdx === -1) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const next = [...baseOrderedEntries];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setDraggedId(null);
    setDragOverId(null);
    commitReorder(next);
  };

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
    setFirstName('');
    setLastName('');
    setBirthDate('');
    setDeathDate('');
    setNote('');
    setPhotoDataUrl('');
    setPhotoError(null);
    setModalOpen(true);
  };

  const openEditModal = (entry: MemorialEntry) => {
    const names = getEntryNames(entry);
    setEditingEntry(entry);
    setFirstName(names.firstName);
    setLastName(names.lastName);
    setBirthDate(entry.birthDate || '');
    setDeathDate(entry.deathDate || entry.deathYear || '');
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
    const cleanFirst = firstName.trim().slice(0, 80);
    const cleanLast = lastName.trim().slice(0, 80);
    const cleanFull = `${cleanFirst} ${cleanLast}`.trim().slice(0, 140);
    if (!cleanFull) return;

    const cleanBirth = birthDate.trim().slice(0, 40);
    const cleanDeath = deathDate.trim().slice(0, 40);
    const yearMatch = cleanDeath.match(/\b(1[5-9]\d{2}|20\d{2})\b/);
    const derivedDeathYear = (yearMatch ? yearMatch[1] : cleanDeath).slice(0, 40);

    setSavingEntry(true);
    try {
      const next: MemorialEntry = {
        id: editingEntry?.id || `mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        firstName: cleanFirst,
        lastName: cleanLast,
        fullName: cleanFull,
        birthDate: cleanBirth,
        deathDate: cleanDeath,
        deathYear: derivedDeathYear,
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

      {/* Filter / Sort Toolbar */}
      {entries.length > 0 && (
        <div
          data-color-id="memorial-toolbar"
          data-color-label="Ahde Vefa Filtre Alanı"
          className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E2E5E9] rounded-2xl px-4 py-3"
        >
          <div className="flex items-center gap-2 text-xs text-[#525B68]">
            <ListFilter className="w-4 h-4 text-[#E3010B] shrink-0" />
            <span className="font-semibold text-[#14181F]">
              {entries.length}{' '}
              {lang === 'de' ? 'Einträge' : lang === 'ar' ? 'سجل' : 'kayıt'}
            </span>
            {canReorderNow && (
              <span className="hidden sm:inline text-[#6B7280]">
                ·{' '}
                {lang === 'de'
                  ? 'Zum Sortieren ziehen oder Pfeile nutzen'
                  : lang === 'ar'
                  ? 'يمكنك السحب أو استخدام الأسهم للترتيب'
                  : 'Sırayı değiştirmek için sürükleyin veya okları kullanın'}
              </span>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-[#525B68]">
            <span className="whitespace-nowrap">
              {lang === 'de' ? 'Sortierung / Filter:' : lang === 'ar' ? 'الترتيب:' : 'Sırala / Filtrele:'}
            </span>
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as MemorialSortMode)}
              className="px-3 py-1.5 text-xs font-semibold text-[#14181F] bg-[#F8F9FA] border border-[#E2E5E9] rounded-xl cursor-pointer focus:outline-none focus:border-[#E3010B]"
            >
              <option value="custom">
                {lang === 'de' ? 'Eigene Reihenfolge' : lang === 'ar' ? 'ترتيب مخصص' : 'Özel Sıra'}
              </option>
              <option value="firstName_asc">
                {lang === 'de' ? 'Vorname (A → Z)' : lang === 'ar' ? 'الاسم (أ ← ي)' : 'İsme Göre (A → Z)'}
              </option>
              <option value="firstName_desc">
                {lang === 'de' ? 'Vorname (Z → A)' : lang === 'ar' ? 'الاسم (ي ← أ)' : 'İsme Göre (Z → A)'}
              </option>
              <option value="lastName_asc">
                {lang === 'de' ? 'Nachname (A → Z)' : lang === 'ar' ? 'الكنية (أ ← ي)' : 'Soyadına Göre (A → Z)'}
              </option>
              <option value="deathDate_desc">
                {lang === 'de' ? 'Sterbedatum (Neu → Alt)' : lang === 'ar' ? 'تاريخ الوفاة (الأحدث)' : 'Vefat Tarihi (Yeni → Eski)'}
              </option>
              <option value="deathDate_asc">
                {lang === 'de' ? 'Sterbedatum (Alt → Neu)' : lang === 'ar' ? 'تاريخ الوفاة (الأقدم)' : 'Vefat Tarihi (Eski → Yeni)'}
              </option>
              <option value="birthDate_asc">
                {lang === 'de' ? 'Geburtsdatum (Alt → Neu)' : lang === 'ar' ? 'تاريخ الميلاد (الأقدم)' : 'Doğum Tarihi (Eski → Yeni)'}
              </option>
              <option value="birthDate_desc">
                {lang === 'de' ? 'Geburtsdatum (Neu → Alt)' : lang === 'ar' ? 'تاريخ الميلاد (الأحدث)' : 'Doğum Tarihi (Yeni → Eski)'}
              </option>
            </select>
          </label>
        </div>
      )}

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
          {displayEntries.map((entry, idx) => {
            const names = getEntryNames(entry);
            const birthFmt = formatDateLabel(entry.birthDate);
            const deathFmt = formatDateLabel(entry.deathDate || entry.deathYear);
            const isDragging = draggedId === entry.id;
            const isDragOver = dragOverId === entry.id && draggedId !== entry.id;

            return (
              <div
                key={entry.id}
                draggable={canReorderNow}
                onDragStart={() => {
                  if (canReorderNow) setDraggedId(entry.id);
                }}
                onDragOver={(e) => {
                  if (!canReorderNow) return;
                  e.preventDefault();
                  setDragOverId(entry.id);
                }}
                onDragLeave={() => {
                  if (dragOverId === entry.id) setDragOverId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropOn(entry.id);
                }}
                onDragEnd={() => {
                  setDraggedId(null);
                  setDragOverId(null);
                }}
                data-color-id={`memorial-card-${entry.id}`}
                data-color-label={`Ahde Vefa: ${names.fullName}`}
                className={`bg-white border rounded-2xl p-5 flex flex-col items-center text-center gap-3.5 relative group transition-all ${
                  isDragging ? 'opacity-45 scale-[0.98]' : ''
                } ${
                  isDragOver
                    ? 'border-[#E3010B] ring-2 ring-[#E3010B]/30'
                    : 'border-[#E2E5E9]'
                }`}
              >
                {canReorderNow && (
                  <div
                    className="absolute top-3 start-3 p-1 rounded-lg text-[#9AA2AE] hover:text-[#14181F] hover:bg-[#F1F3F6] cursor-grab active:cursor-grabbing"
                    title={lang === 'de' ? 'Ziehen zum Sortieren' : 'Sıralamak için sürükle'}
                  >
                    <GripVertical className="w-4 h-4" />
                  </div>
                )}

                {/* Slightly larger portrait frame than Profilim's w-28 h-28 */}
                <div
                  data-color-id={`memorial-photo-${entry.id}`}
                  data-color-label={`Fotoğraf: ${names.fullName}`}
                  className="w-40 h-48 rounded-2xl overflow-hidden border border-[#E2E5E9] bg-[#F8F9FA] flex items-center justify-center shrink-0"
                >
                  {entry.photoDataUrl ? (
                    <img
                      src={entry.photoDataUrl}
                      alt={names.fullName}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <UserRound className="w-12 h-12 text-[#9AA2AE]" />
                  )}
                </div>

                <div className="space-y-1 min-w-0 w-full">
                  <h2 className="text-base font-bold text-[#14181F] break-words">
                    {names.fullName}
                  </h2>

                  {(birthFmt || deathFmt) && (
                    <div className="space-y-0.5 text-xs font-mono text-[#525B68] tabular-nums" dir="ltr">
                      {birthFmt && deathFmt ? (
                        <p className="font-semibold">
                          {birthFmt} – {deathFmt}
                        </p>
                      ) : birthFmt ? (
                        <p>
                          <span className="font-sans font-normal text-[#868E9C]">
                            {lang === 'de' ? 'Geb.: ' : lang === 'ar' ? 'الميلاد: ' : 'Doğum: '}
                          </span>
                          <span className="font-semibold">{birthFmt}</span>
                        </p>
                      ) : (
                        <p>
                          <span className="font-sans font-normal text-[#868E9C]">
                            {lang === 'de' ? 'Gest.: ' : lang === 'ar' ? 'الوفاة: ' : 'Vefat: '}
                          </span>
                          <span className="font-semibold">{deathFmt}</span>
                        </p>
                      )}
                    </div>
                  )}

                  {entry.note && (
                    <p className="text-xs text-[#6B7280] leading-relaxed pt-0.5 break-words">
                      {entry.note}
                    </p>
                  )}
                </div>

                {canEdit && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2 mt-auto w-full border-t border-[#E2E5E9]/70">
                    {canReorderNow && (
                      <div className="inline-flex items-center gap-0.5 me-auto">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMove(idx, -1)}
                          title={lang === 'de' ? 'Nach vorne' : 'Öne al'}
                          className="p-1.5 rounded-lg border border-[#E2E5E9] text-[#525B68] hover:bg-[#F1F3F6] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === baseOrderedEntries.length - 1}
                          onClick={() => handleMove(idx, 1)}
                          title={lang === 'de' ? 'Nach hinten' : 'Arkaya al'}
                          className="p-1.5 rounded-lg border border-[#E2E5E9] text-[#525B68] hover:bg-[#F1F3F6] disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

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
            );
          })}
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
                      alt={`${firstName} ${lastName}`.trim() || 'Foto'}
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

              {/* Separate First Name & Last Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#525B68]">
                    {lang === 'de' ? 'Vorname *' : lang === 'ar' ? 'الاسم الأول *' : 'Adı *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder={lang === 'de' ? 'z. B. Ahmet' : 'Örn: Ahmet'}
                    className="w-full px-3.5 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#525B68]">
                    {lang === 'de' ? 'Nachname *' : lang === 'ar' ? 'الكنية *' : 'Soyadı *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder={lang === 'de' ? 'z. B. Yılmaz' : 'Örn: Yılmaz'}
                    className="w-full px-3.5 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                  />
                </div>
              </div>

              {/* Separate Birth Date & Death Date (accepts text OR native date picker) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#525B68]">
                    {lang === 'de' ? 'Geburtsdatum' : lang === 'ar' ? 'تاريخ الميلاد' : 'Doğum Tarihi'}
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      maxLength={40}
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      placeholder={lang === 'de' ? 'TT.MM.JJJJ / JJJJ' : 'GG.AA.YYYY / YYYY'}
                      className="w-full ps-3 pe-9 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F] font-mono tabular-nums"
                      dir="ltr"
                    />
                    <input
                      ref={birthPickerRef}
                      type="date"
                      className="sr-only"
                      onChange={(e) => {
                        if (e.target.value) setBirthDate(isoToDisplay(e.target.value));
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const el = birthPickerRef.current;
                        if (!el) return;
                        if (typeof el.showPicker === 'function') {
                          try {
                            el.showPicker();
                          } catch {
                            el.click();
                          }
                        } else {
                          el.click();
                        }
                      }}
                      title={lang === 'de' ? 'Datum wählen' : 'Takvimden seç'}
                      className="absolute end-2 p-1 text-[#525B68] hover:text-[#E3010B] cursor-pointer"
                    >
                      <Calendar className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#525B68]">
                    {lang === 'de' ? 'Sterbedatum' : lang === 'ar' ? 'تاريخ الوفاة' : 'Vefat Tarihi'}
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      maxLength={40}
                      value={deathDate}
                      onChange={(e) => setDeathDate(e.target.value)}
                      placeholder={lang === 'de' ? 'TT.MM.JJJJ / JJJJ' : 'GG.AA.YYYY / YYYY'}
                      className="w-full ps-3 pe-9 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F] font-mono tabular-nums"
                      dir="ltr"
                    />
                    <input
                      ref={deathPickerRef}
                      type="date"
                      className="sr-only"
                      onChange={(e) => {
                        if (e.target.value) setDeathDate(isoToDisplay(e.target.value));
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const el = deathPickerRef.current;
                        if (!el) return;
                        if (typeof el.showPicker === 'function') {
                          try {
                            el.showPicker();
                          } catch {
                            el.click();
                          }
                        } else {
                          el.click();
                        }
                      }}
                      title={lang === 'de' ? 'Datum wählen' : 'Takvimden seç'}
                      className="absolute end-2 p-1 text-[#525B68] hover:text-[#E3010B] cursor-pointer"
                    >
                      <Calendar className="w-4 h-4" />
                    </button>
                  </div>
                </div>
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
