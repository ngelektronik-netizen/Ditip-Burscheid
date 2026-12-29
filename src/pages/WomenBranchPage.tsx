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
import { Lock, MessageSquare, Search, ShoppingBag, Trash2, Users } from 'lucide-react';
import { BranchFinancePanel } from '../components/BranchFinancePanel';
import { getSubTabTextColor, SubTabPaletteButton } from '../components/SubTabPaletteButton';
import { isSyntheticEmail } from '../lib/authRoles';
import { db, makeSafeId } from '../lib/firebase';
import { getInitials } from '../lib/format';
import type { AreaStyleConfig } from '../lib/theme';
import type { BranchChatMessage, Language, Member } from '../types';

type WomenSubTab = 'verkauf' | 'chat' | 'members';

interface WomenBranchPageProps {
  lang: Language;
  user: User | null;
  members: Member[];
  memberPhotos: Record<string, string>;
  canEditSales: boolean;
  isMemberReadOnly: boolean;
  canModerateChat: boolean;
  canPostChat?: boolean;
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

const LOCAL_CHAT_KEY = 'ditib_women_chat_v1';

export function WomenBranchPage({
  lang,
  user,
  members,
  memberPhotos,
  canEditSales,
  isMemberReadOnly,
  canModerateChat,
  canPostChat = false,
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
}: WomenBranchPageProps) {
  const [subTab, setSubTab] = useState<WomenSubTab>('verkauf');
  const [chats, setChats] = useState<BranchChatMessage[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_CHAT_KEY);
      return raw ? (JSON.parse(raw) as BranchChatMessage[]) : [];
    } catch {
      return [];
    }
  });

  const [chatText, setChatText] = useState('');
  const [memberSearch, setMemberSearch] = useState('');

  // Lightweight live sync (only active when this tab is mounted)
  useEffect(() => {
    if (!user) return;
    const unsubs: Array<() => void> = [];

    const isTrustedUser = Boolean(user.emailVerified || isSyntheticEmail(user.email || ''));
    if (isTrustedUser) {
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'branchChats'),
            where('branch', '==', 'women'),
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
          () => {
            // Fallback query without composite index if index not created yet
          },
        ),
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [canEditSales, isMemberReadOnly, user]);

  const womenMembers = useMemo(() => {
    const q = memberSearch.trim().toLocaleLowerCase('tr');
    return members
      .filter((m) => (m.memberNo || '').trim().toUpperCase().startsWith('K'))
      .filter((m) => !q || m.fullName.toLocaleLowerCase('tr').includes(q))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'tr'));
  }, [memberSearch, members]);

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatText.trim();
    if (!clean || !user || !canPostChat) return;
    const id = makeSafeId('wmsg');
    const iso = new Date().toISOString();
    const msg: BranchChatMessage = {
      id,
      branch: 'women',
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
    if (user.emailVerified || isSyntheticEmail(user.email || '')) {
      try {
        await setDoc(doc(db, 'branchChats', id), {
          branch: 'women',
          authorUid: msg.authorUid,
          authorName: msg.authorName,
          text: msg.text,
          createdAtIso: msg.createdAtIso,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Already shown locally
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

  const tabs: Array<{ key: WomenSubTab; label: string; icon: typeof ShoppingBag }> = [
    {
      key: 'verkauf',
      label:
        lang === 'de'
          ? 'Einnahmen & Ausgaben'
          : lang === 'ar'
          ? 'الإيرادات والمصروفات'
          : 'Gelir / Gider (Verkauf)',
      icon: ShoppingBag,
    },
    { key: 'chat', label: 'Chat', icon: MessageSquare },
    {
      key: 'members',
      label: lang === 'de' ? 'Frauen Mitglieder Liste' : 'Frauen Mitglieder Liste',
      icon: Users,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="pb-4 border-b border-[#E2E5E9]">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#14181F]">
          {lang === 'de' ? 'Frauenabteilung (Kadın Kolları)' : lang === 'ar' ? 'فرع النساء' : 'Kadın Kolları'}
        </h1>
        <p className="text-sm text-[#525B68] mt-1">
          {lang === 'de'
            ? 'Einnahmen & Ausgaben (mit Gewinn/Verlust und automatischer Finanz-Übertragung), Gruppenchat und Mitgliederliste.'
            : 'Gelir / Gider takibi (kâr/zarar hesabı ve otomatik Finanz aktarımı), grup sohbeti ve kadın üyeler listesi.'}
        </p>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E5E9] pb-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.key;
            const customBg = subTabColors[`women:${tab.key}`];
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
                    ? 'bg-[#E3010B] text-white border-[#E3010B]'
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
            value={subTabColors[`women:${subTab}`]}
            onChange={(hex) => onChangeSubTabColor(`women:${subTab}`, hex)}
            canUndo={canUndoSubTabColor}
            onUndo={onUndoSubTabColor}
          />
        )}
      </div>

      {/* Gelir / Gider (Einnahmen & Ausgaben) */}
      {subTab === 'verkauf' && (
        <BranchFinancePanel
          branch="women"
          lang={lang}
          user={user}
          canEdit={canEditSales}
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
                  ? 'Bitte melden Sie sich an, um am Gruppenchat teilzunehmen.'
                  : 'Grup sohbetine katılmak için lütfen giriş yapın.'}
              </p>
              <button
                type="button"
                onClick={onOpenLogin}
                className="px-5 py-2 text-sm font-semibold text-white bg-[#E3010B] rounded-xl cursor-pointer"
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
                                isMine ? 'text-white/80' : 'text-[#E3010B]'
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
              {canPostChat ? (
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
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl disabled:opacity-50 cursor-pointer"
                  >
                    {lang === 'de' ? 'Senden' : 'Gönder'}
                  </button>
                </form>
              ) : (
                <div className="px-4 py-3 border-t border-[#E2E5E9] bg-[#F8F9FA] flex items-center gap-2.5 text-xs text-[#525B68]">
                  <Lock className="w-4 h-4 text-[#E3010B] shrink-0" />
                  <span>
                    {lang === 'de'
                      ? 'In diesem Chat dürfen nur weibliche Mitglieder sowie Entwickler, Admin, Vorsitzender, Stellv. Vorsitzender, Kasse und Finanz schreiben.'
                      : lang === 'ar'
                      ? 'الكتابة في هذه المحادثة متاحة فقط للعضوات والجهات الإدارية المخولة.'
                      : 'Bu sohbete yalnızca kadın üyeler ile Entwickler, Admin, Başkan, Başkan Yardımcısı, Kasse ve Finanz yazabilir.'}
                  </span>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Frauen Mitglieder Liste */}
      {subTab === 'members' && (
        <section className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#E2E5E9] flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-[#14181F]">
              {lang === 'de' ? 'Frauen Mitglieder Liste (K)' : 'Kadın Üyeler Listesi (K)'} · {womenMembers.length}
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
                className="px-5 py-2 text-sm font-semibold text-white bg-[#E3010B] rounded-xl cursor-pointer"
              >
                Login
              </button>
            </div>
          ) : womenMembers.length === 0 ? (
            <p className="p-8 text-center text-sm text-[#525B68]">
              {lang === 'de' ? 'Keine weiblichen Mitglieder (ID K) gefunden.' : 'K ile başlayan kadın üye bulunamadı.'}
            </p>
          ) : (
            <div className="divide-y divide-[#E2E5E9]">
              {womenMembers.map((m) => (
                <div key={m.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {!isMemberReadOnly && memberPhotos[m.id] ? (
                      <img
                        src={memberPhotos[m.id]}
                        alt={m.fullName}
                        className="w-9 h-9 rounded-lg object-cover border border-[#E2E5E9] shrink-0"
                      />
                    ) : !isMemberReadOnly ? (
                      <div className="w-9 h-9 rounded-lg bg-[#FEF2F2] text-[#E3010B] border border-[#E3010B]/20 flex items-center justify-center text-xs font-bold shrink-0">
                        {getInitials(m.fullName)}
                      </div>
                    ) : null}
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-[#14181F] truncate">{m.fullName}</p>
                      {!isMemberReadOnly && (
                        <p className="text-xs text-[#525B68] font-mono truncate">
                          {m.memberNo || '—'}{m.phone ? ` · ${m.phone}` : ''}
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
