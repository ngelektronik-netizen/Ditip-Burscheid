import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { CalendarDays, MapPin, MessageSquare, Plus, Search, ShoppingBag, Trash2, Users } from 'lucide-react';
import { BranchFinancePanel } from '../components/BranchFinancePanel';
import { getSubTabTextColor, SubTabPaletteButton } from '../components/SubTabPaletteButton';
import { db, makeSafeId } from '../lib/firebase';
import { calculateAge, formatDateDisplay, getInitials, todayIso } from '../lib/format';
import type { AreaStyleConfig } from '../lib/theme';
import type { BranchActivity, BranchChatMessage, Language, Member } from '../types';

type YouthSubTab = 'activities' | 'finance' | 'chat' | 'members';

interface YouthBranchPageProps {
  lang: Language;
  user: User | null;
  members: Member[];
  memberPhotos: Record<string, string>;
  canEditActivities: boolean;
  isMemberReadOnly: boolean;
  canModerateChat: boolean;
  onOpenLogin: () => void;
  subTabColors?: Record<string, string>;
  onChangeSubTabColor?: (key: string, hex: string | null) => void;
  canUndoSubTabColor?: boolean;
  onUndoSubTabColor?: () => void;
  canEditColors?: boolean;
  cardColors?: Record<string, Partial<AreaStyleConfig>>;
  onChangeCardColor?: (elementKey: string, patch: Partial<AreaStyleConfig>) => void;
  onResetCardColor?: (elementKey: string) => void;
  canUndoCardColor?: boolean;
  onUndoCardColor?: () => void;
}

const LOCAL_ACT_KEY = 'ditib_youth_activities_v1';
const LOCAL_CHAT_KEY = 'ditib_youth_chat_v1';

export function YouthBranchPage({
  lang,
  user,
  members,
  memberPhotos,
  canEditActivities,
  isMemberReadOnly,
  canModerateChat,
  onOpenLogin,
  subTabColors = {},
  onChangeSubTabColor,
  canUndoSubTabColor = false,
  onUndoSubTabColor,
  canEditColors = false,
  cardColors = {},
  onChangeCardColor,
  onResetCardColor,
  canUndoCardColor = false,
  onUndoCardColor,
}: YouthBranchPageProps) {
  const [subTab, setSubTab] = useState<YouthSubTab>('activities');
  const [activities, setActivities] = useState<BranchActivity[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_ACT_KEY);
      return raw ? (JSON.parse(raw) as BranchActivity[]) : [];
    } catch {
      return [];
    }
  });
  const [chats, setChats] = useState<BranchChatMessage[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_CHAT_KEY);
      return raw ? (JSON.parse(raw) as BranchChatMessage[]) : [];
    } catch {
      return [];
    }
  });

  const [title, setTitle] = useState('');
  const [actDate, setActDate] = useState(todayIso());
  const [actTime, setActTime] = useState('');
  const [actLocation, setActLocation] = useState('');
  const [actDesc, setActDesc] = useState('');
  const [chatText, setChatText] = useState('');
  const [memberSearch, setMemberSearch] = useState('');

  useEffect(() => {
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'branchActivities'),
          where('branch', '==', 'youth'),
          limit(100),
        ),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<BranchActivity, 'id'>) }))
            .sort((a, b) => b.date.localeCompare(a.date));
          setActivities(list);
          try {
            localStorage.setItem(LOCAL_ACT_KEY, JSON.stringify(list));
          } catch {
            // ignore
          }
        },
        () => {},
      ),
    );

    if (user?.emailVerified) {
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'branchChats'),
            where('branch', '==', 'youth'),
            limit(100),
          ),
          (snap) => {
            const list = snap.docs
              .map((d) => ({
                id: d.id,
                ...(d.data() as Omit<BranchChatMessage, 'id'>),
              }))
              .sort((a, b) => (a.createdAtIso || '').localeCompare(b.createdAtIso || ''));
            setChats(list);
            try {
              localStorage.setItem(LOCAL_CHAT_KEY, JSON.stringify(list));
            } catch {
              // ignore
            }
          },
          () => {},
        ),
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user?.emailVerified]);

  const youthMembers = useMemo(() => {
    const q = memberSearch.trim().toLocaleLowerCase('tr');
    return members
      .filter((m) => {
        const isChildPrefix = (m.memberNo || '').trim().toUpperCase().startsWith('C');
        const age = calculateAge(m.birthDate);
        return isChildPrefix || (age !== null && age < 26);
      })
      .filter((m) => !q || m.fullName.toLocaleLowerCase('tr').includes(q))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'tr'));
  }, [memberSearch, members]);

  const handleAddActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const id = makeSafeId('yact');
    const item: BranchActivity = {
      id,
      branch: 'youth',
      title: title.trim().slice(0, 160),
      date: actDate,
      time: actTime.trim().slice(0, 20),
      location: actLocation.trim().slice(0, 160),
      description: actDesc.trim().slice(0, 1000),
      createdBy: user?.uid || 'local',
    };
    const next = [item, ...activities];
    setActivities(next);
    try {
      localStorage.setItem(LOCAL_ACT_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    setTitle('');
    setActTime('');
    setActLocation('');
    setActDesc('');

    if (user && canEditActivities) {
      try {
        await setDoc(doc(db, 'branchActivities', id), {
          branch: 'youth',
          title: item.title,
          date: item.date,
          time: item.time || '',
          location: item.location || '',
          description: item.description || '',
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Already saved locally
      }
    }
  };

  const handleDeleteActivity = async (id: string) => {
    const next = activities.filter((a) => a.id !== id);
    setActivities(next);
    try {
      localStorage.setItem(LOCAL_ACT_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    if (user && canEditActivities) {
      try {
        await deleteDoc(doc(db, 'branchActivities', id));
      } catch {
        // ignore
      }
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatText.trim();
    if (!clean || !user) return;
    const id = makeSafeId('ymsg');
    const iso = new Date().toISOString();
    const msg: BranchChatMessage = {
      id,
      branch: 'youth',
      authorUid: user.uid,
      authorName: (user.displayName || user.email?.split('@')[0] || 'Üye').slice(0, 120),
      text: clean.slice(0, 1000),
      createdAtIso: iso,
    };
    const next = [...chats, msg];
    setChats(next);
    setChatText('');
    try {
      localStorage.setItem(LOCAL_CHAT_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    if (user.emailVerified) {
      try {
        await setDoc(doc(db, 'branchChats', id), {
          branch: 'youth',
          authorUid: msg.authorUid,
          authorName: msg.authorName,
          text: msg.text,
          createdAtIso: msg.createdAtIso,
          createdAt: serverTimestamp(),
        });
      } catch {
        // ignore
      }
    }
  };

  const handleDeleteChat = async (msg: BranchChatMessage) => {
    const next = chats.filter((c) => c.id !== msg.id);
    setChats(next);
    try {
      localStorage.setItem(LOCAL_CHAT_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    if (user && (canModerateChat || msg.authorUid === user.uid)) {
      try {
        await deleteDoc(doc(db, 'branchChats', msg.id));
      } catch {
        // ignore
      }
    }
  };

  const tabs: Array<{ key: YouthSubTab; label: string; icon: typeof CalendarDays }> = [
    { key: 'activities', label: lang === 'de' ? 'Aktivitäten' : 'Aktiviteler', icon: CalendarDays },
    {
      key: 'finance',
      label:
        lang === 'de'
          ? 'Einnahmen & Ausgaben'
          : lang === 'ar'
          ? 'الإيرادات والمصروفات'
          : 'Gelir / Gider (Verkauf)',
      icon: ShoppingBag,
    },
    { key: 'chat', label: 'Chat', icon: MessageSquare },
    { key: 'members', label: lang === 'de' ? 'Mitglieder' : 'Üyeler', icon: Users },
  ];

  return (
    <div className="space-y-5">
      <div className="pb-4 border-b border-[#E2E5E9]">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#14181F]">
          {lang === 'de' ? 'Jugendabteilung (Gençlik Kolları)' : lang === 'ar' ? 'فرع الشباب' : 'Gençlik Kolları'}
        </h1>
        <p className="text-sm text-[#525B68] mt-1">
          {lang === 'de'
            ? 'Aktivitäten, Einnahmen & Ausgaben (automatisch nach Finanz übertragen), Gruppenchat und Jugendmitglieder.'
            : 'Gençlik aktiviteleri, gelir / gider takibi (kâr/zarar ve otomatik Finanz aktarımı), grup sohbeti ve genç üyeler listesi.'}
        </p>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E5E9] pb-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.key;
            const customBg = subTabColors[`youth:${tab.key}`];
            const customText = customBg ? getSubTabTextColor(customBg) : undefined;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setSubTab(tab.key)}
                style={
                  customBg
                    ? { backgroundColor: customBg, borderColor: customBg, color: customText }
                    : undefined
                }
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl border cursor-pointer transition-colors ${
                  customBg
                    ? active
                      ? 'ring-2 ring-offset-1 ring-[#14181F]/35 shadow-sm'
                      : 'opacity-90 hover:opacity-100'
                    : active
                    ? 'bg-[#0B2D59] text-white border-[#0B2D59]'
                    : 'bg-white text-[#14181F] border-[#E2E5E9] hover:bg-[#F1F3F6]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
        {canEditColors && onChangeSubTabColor && (
          <SubTabPaletteButton
            lang={lang}
            label={tabs.find((t) => t.key === subTab)?.label || subTab}
            value={subTabColors[`youth:${subTab}`]}
            onChange={(hex) => onChangeSubTabColor(`youth:${subTab}`, hex)}
            canUndo={canUndoSubTabColor}
            onUndo={onUndoSubTabColor}
          />
        )}
      </div>

      {/* Aktiviteler */}
      {subTab === 'activities' && (
        <div className="space-y-4">
          {canEditActivities && (
            <form
              onSubmit={handleAddActivity}
              className="bg-white border border-[#E2E5E9] rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              <div className="sm:col-span-5">
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'Titel' : 'Aktivite Adı'} *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="z.B. Fußballturnier, Jugendabend..."
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'Datum' : 'Tarih'}
                </label>
                <input
                  type="date"
                  value={actDate}
                  onChange={(e) => setActDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'Uhrzeit' : 'Saat'}
                </label>
                <input
                  type="time"
                  value={actTime}
                  onChange={(e) => setActTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl"
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0B2D59] hover:bg-[#E3010B] rounded-xl cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {lang === 'de' ? 'Hinzufügen' : 'Aktivite Ekle'}
                </button>
              </div>
              <div className="sm:col-span-5">
                <input
                  type="text"
                  value={actLocation}
                  onChange={(e) => setActLocation(e.target.value)}
                  placeholder={lang === 'de' ? 'Ort (optional)' : 'Konum (isteğe bağlı)'}
                  className="w-full px-3 py-2 text-xs border border-[#E2E5E9] rounded-xl"
                />
              </div>
              <div className="sm:col-span-7">
                <input
                  type="text"
                  value={actDesc}
                  onChange={(e) => setActDesc(e.target.value)}
                  placeholder={lang === 'de' ? 'Beschreibung (optional)' : 'Açıklama (isteğe bağlı)'}
                  className="w-full px-3 py-2 text-xs border border-[#E2E5E9] rounded-xl"
                />
              </div>
            </form>
          )}

          {activities.length === 0 ? (
            <div className="bg-white border border-[#E2E5E9] rounded-2xl p-8 text-center text-sm text-[#525B68]">
              {lang === 'de' ? 'Noch keine Aktivitäten geplant.' : 'Henüz aktivite eklenmedi.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activities.map((a) => (
                <article
                  key={a.id}
                  className="bg-white border border-[#E2E5E9] rounded-2xl p-4 sm:p-5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-base text-[#14181F]">{a.title}</h3>
                      <p className="text-xs font-mono text-[#0B2D59] mt-0.5 tabular-nums">
                        {formatDateDisplay(a.date, lang)}
                        {a.time ? ` · ${a.time}` : ''}
                      </p>
                    </div>
                    {canEditActivities && (
                      <button
                        type="button"
                        onClick={() => handleDeleteActivity(a.id)}
                        className="p-1.5 text-[#E3010B] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  {a.location && (
                    <p className="text-xs text-[#525B68] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#E3010B]" />
                      {a.location}
                    </p>
                  )}
                  {a.description && (
                    <p className="text-sm text-[#14181F] whitespace-pre-line">{a.description}</p>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Gelir / Gider (Einnahmen & Ausgaben) */}
      {subTab === 'finance' && (
        <BranchFinancePanel
          branch="youth"
          lang={lang}
          user={user}
          canEdit={canEditActivities}
          isMemberReadOnly={isMemberReadOnly}
          canEditColors={canEditColors}
          cardColors={cardColors}
          onChangeCardColor={onChangeCardColor}
          onResetCardColor={onResetCardColor}
          canUndoCardColor={canUndoCardColor}
          onUndoCardColor={onUndoCardColor}
        />
      )}

      {/* Chat */}
      {subTab === 'chat' && (
        <section className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden flex flex-col">
          {!user ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-[#525B68]">
                {lang === 'de'
                  ? 'Bitte melden Sie sich an, um am Jugend-Chat teilzunehmen.'
                  : 'Grup sohbetine katılmak için lütfen giriş yapın.'}
              </p>
              <button
                type="button"
                onClick={onOpenLogin}
                className="px-5 py-2 text-sm font-semibold text-white bg-[#0B2D59] rounded-xl cursor-pointer"
              >
                Login
              </button>
            </div>
          ) : (
            <>
              <div className="p-4 sm:p-5 space-y-3 max-h-[420px] overflow-y-auto bg-[#F8F9FA]">
                {chats.length === 0 ? (
                  <p className="text-sm text-[#525B68] text-center py-8">
                    {lang === 'de' ? 'Noch keine Nachrichten.' : 'Henüz mesaj yok.'}
                  </p>
                ) : (
                  chats.map((m) => {
                    const isMine = m.authorUid === user.uid;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[85%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 text-sm border ${
                            isMine
                              ? 'bg-[#0B2D59] text-white border-[#0B2D59]'
                              : 'bg-white text-[#14181F] border-[#E2E5E9]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 mb-1">
                            <span
                              className={`text-[11px] font-semibold ${
                                isMine ? 'text-white/80' : 'text-[#0B2D59]'
                              }`}
                            >
                              {m.authorName}
                            </span>
                            {(canModerateChat || isMine) && (
                              <button
                                type="button"
                                onClick={() => handleDeleteChat(m)}
                                className={`opacity-70 hover:opacity-100 cursor-pointer ${
                                  isMine ? 'text-white' : 'text-[#E3010B]'
                                }`}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                          <p className="whitespace-pre-wrap break-words">{m.text}</p>
                        </div>
                        <span className="text-[10px] text-[#525B68] mt-1 px-1 font-mono">
                          {new Date(m.createdAtIso).toLocaleString(lang === 'de' ? 'de-DE' : 'tr-TR', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
              <form onSubmit={handleSendChat} className="p-3 sm:p-4 border-t border-[#E2E5E9] flex gap-2 bg-white">
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  maxLength={1000}
                  placeholder={lang === 'de' ? 'Nachricht schreiben...' : 'Mesaj yazın...'}
                  className="flex-1 px-3.5 py-2.5 text-sm border border-[#E2E5E9] rounded-xl"
                />
                <button
                  type="submit"
                  disabled={!chatText.trim()}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0B2D59] hover:bg-[#E3010B] rounded-xl disabled:opacity-50 cursor-pointer"
                >
                  {lang === 'de' ? 'Senden' : 'Gönder'}
                </button>
              </form>
            </>
          )}
        </section>
      )}

      {/* Gençlik / Çocuk Üyeler */}
      {subTab === 'members' && (
        <section className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#E2E5E9] flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-[#14181F]">
              {lang === 'de' ? 'Jugend- & Kindermitglieder' : 'Gençlik / Çocuk Üyeler'} · {youthMembers.length}
            </h2>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#525B68] absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder={lang === 'de' ? 'Suchen...' : 'Ara...'}
                className="w-full ps-9 pe-3 py-1.5 text-sm border border-[#E2E5E9] rounded-xl"
              />
            </div>
          </div>

          {!user ? (
            <div className="p-8 text-center">
              <button
                type="button"
                onClick={onOpenLogin}
                className="px-5 py-2 text-sm font-semibold text-white bg-[#0B2D59] rounded-xl cursor-pointer"
              >
                Login
              </button>
            </div>
          ) : youthMembers.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#525B68]">
              {lang === 'de'
                ? 'Keine Jugendmitglieder (ID C oder unter 26 Jahren) gefunden.'
                : 'C ile başlayan veya 26 yaş altı genç/çocuk üye bulunamadı.'}
            </p>
          ) : (
            <div className="divide-y divide-[#E2E5E9]">
              {youthMembers.map((m) => (
                <div key={m.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {!isMemberReadOnly && memberPhotos[m.id] ? (
                      <img
                        src={memberPhotos[m.id]}
                        alt={m.fullName}
                        className="w-9 h-9 rounded-lg object-cover border border-[#E2E5E9] shrink-0"
                      />
                    ) : !isMemberReadOnly ? (
                      <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#0B2D59] border border-[#0B2D59]/20 flex items-center justify-center text-xs font-bold shrink-0">
                        {getInitials(m.fullName)}
                      </div>
                    ) : null}
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-[#14181F] truncate">{m.fullName}</p>
                      {!isMemberReadOnly && (
                        <p className="text-xs text-[#525B68] font-mono truncate">
                          {m.memberNo || '—'}
                          {calculateAge(m.birthDate) !== null ? ` · ${calculateAge(m.birthDate)} yaş` : ''}
                          {m.phone ? ` · ${m.phone}` : ''}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
