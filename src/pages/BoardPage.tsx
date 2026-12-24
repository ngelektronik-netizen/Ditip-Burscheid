import { useMemo, useState } from 'react';
import { Bell, Moon, Pencil, Pin, Plus, Search, Trash2, X } from 'lucide-react';
import type { Translations } from '../i18n';
import { formatDateDisplay, todayIso } from '../lib/format';
import { getDaysRemaining, type ReligiousDayItem } from '../lib/islamic';
import type { Announcement, AnnouncementCategory, Language } from '../types';

interface BoardPageProps {
  t: Translations;
  lang: Language;
  announcements: Announcement[];
  religiousDays: ReligiousDayItem[];
  isAdmin: boolean;
  onSaveAnnouncement: (
    data: Omit<Announcement, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    editId?: string,
    notifyMembers?: boolean,
  ) => Promise<void>;
  onDeleteAnnouncement: (id: string) => Promise<void>;
  onTogglePin: (item: Announcement) => Promise<void>;
}

const CATEGORIES: AnnouncementCategory[] = ['news', 'event', 'prayer', 'kermes', 'youth', 'urgent'];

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

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('news');
  const [date, setDate] = useState(todayIso());
  const [authorName, setAuthorName] = useState('Yönetim Kurulu');
  const [pinned, setPinned] = useState(false);
  const [notifyMembers, setNotifyMembers] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [pushPerm, setPushPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported',
  );

  const handleEnablePush = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    setPushPerm(perm);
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
    setCategory('news');
    setDate(todayIso());
    setAuthorName('Yönetim Kurulu');
    setPinned(false);
    setNotifyMembers(true);
    setModalOpen(true);
  };

  const openEdit = (item: Announcement) => {
    setEditing(item);
    setTitle(item.title);
    setBody(item.body);
    setCategory(item.category);
    setDate(item.date);
    setAuthorName(item.authorName || '');
    setPinned(item.pinned);
    setNotifyMembers(false);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setSubmitting(true);
    try {
      await onSaveAnnouncement(
        {
          title: title.trim(),
          body: body.trim(),
          category,
          date,
          pinned,
          authorName: authorName.trim(),
        },
        editing?.id,
        notifyMembers,
      );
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
                ? lang === 'de' ? 'Benachrichtigungen aktiv' : lang === 'ar' ? 'الإشعارات مفعلة' : 'Bildirimler Açık'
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

      {/* Automatic Religious Days & Nights (Dini Gün ve Geceler) */}
      {religiousDays.length > 0 && (
        <section className="bg-white border border-[#15803D]/30 rounded-2xl p-5 space-y-3">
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
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F3F6] border border-[#E2E5E9]">
          <button
            type="button"
            onClick={() => setFilterCat('all')}
            className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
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
              className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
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
            className="w-full ps-9 pe-3 py-2 text-sm bg-white border border-[#E2E5E9] text-[#14181F] placeholder:text-[#868E9C]"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E5E9] p-10 text-center space-y-3">
          <p className="text-sm text-[#525B68]">{t.emptyBoard}</p>
          {isAdmin && (
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#14181F] hover:bg-[#E3010B] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.addAnnouncementBtn}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="bg-white border border-[#E2E5E9] p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#525B68]">
                    {item.pinned && (
                      <>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#E3010B]">
                          <Pin className="w-3 h-3" />
                          {t.pinnedLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span className={item.category === 'urgent' ? 'font-semibold text-[#E3010B]' : ''}>
                      {t.annCategories[item.category]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatDateDisplay(item.date, lang)}</span>
                  </div>
                </div>
                <h2 className="text-lg font-semibold text-[#14181F]">{item.title}</h2>
                <p className="text-sm text-[#525B68] leading-relaxed whitespace-pre-line">{item.body}</p>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[#E2E5E9] text-xs text-[#525B68]">
                <span>{item.authorName || 'Ditib Burscheid'}</span>
                {isAdmin && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onTogglePin(item)}
                      title={item.pinned ? t.unpinAction : t.pinAction}
                      className={`p-1.5 hover:bg-[#F1F3F6] transition-colors cursor-pointer ${
                        item.pinned ? 'text-[#E3010B]' : 'text-[#525B68]'
                      }`}
                    >
                      <Pin className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      title={t.editBtn}
                      className="p-1.5 text-[#525B68] hover:text-[#14181F] hover:bg-[#F1F3F6] cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(t.confirmDelete)) {
                          onDeleteAnnouncement(item.id);
                        }
                      }}
                      title={t.deleteBtn}
                      className="p-1.5 rounded-lg text-[#E3010B] hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E5E9] w-full max-w-lg max-h-[92vh] overflow-y-auto">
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
              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">{t.titleLabel}</label>
                <input
                  type="text"
                  required
                  maxLength={180}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] bg-white text-[#14181F]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">{t.categoryLabel}</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] bg-white text-[#14181F]"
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
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] bg-white text-[#14181F] tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">{t.bodyLabel}</label>
                <textarea
                  required
                  rows={5}
                  maxLength={2000}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] bg-white text-[#14181F]"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex-1">
                  <label className="block text-xs font-medium text-[#525B68] mb-1">{t.authorLabel}</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] bg-white text-[#14181F]"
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
              <label className="flex items-center gap-2 text-xs font-medium text-[#14181F] bg-[#FEF2F2]/70 border border-[#E3010B]/25 rounded-xl px-3.5 py-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={notifyMembers}
                  onChange={(e) => setNotifyMembers(e.target.checked)}
                  className="w-4 h-4 accent-[#E3010B]"
                />
                <Bell className="w-3.5 h-3.5 text-[#E3010B] shrink-0" />
                <span>
                  {lang === 'de'
                    ? 'Automatisch per E-Mail & Push-Nachricht an alle Mitglieder senden'
                    : lang === 'ar'
                    ? 'إرسال إشعار وبريد إلكتروني تلقائياً لجميع الأعضاء'
                    : 'Tüm üyelere otomatik E-Posta ve Bildirim (Push) olarak gönder'}
                </span>
              </label>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E5E9]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#14181F] border border-[#E2E5E9] hover:bg-[#F1F3F6] cursor-pointer"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? t.savingBtn : t.saveBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
