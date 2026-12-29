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
import { Lock, MessageSquare, Plus, Search, ShoppingBag, Trash2, Users } from 'lucide-react';
import { isSyntheticEmail } from '../lib/authRoles';
import { db, makeSafeId } from '../lib/firebase';
import { formatCurrency, formatDateDisplay, getInitials, todayIso } from '../lib/format';
import type { BranchChatMessage, BranchSaleItem, Language, Member } from '../types';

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
}

const LOCAL_SALES_KEY = 'ditib_women_sales_v1';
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
}: WomenBranchPageProps) {
  const [subTab, setSubTab] = useState<WomenSubTab>('verkauf');
  const [sales, setSales] = useState<BranchSaleItem[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_SALES_KEY);
      return raw ? (JSON.parse(raw) as BranchSaleItem[]) : [];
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

  // Sale form state
  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('');
  const [saleDate, setSaleDate] = useState(todayIso());
  const [saleNote, setSaleNote] = useState('');
  const [chatText, setChatText] = useState('');
  const [memberSearch, setMemberSearch] = useState('');

  // Lightweight live sync (only active when this tab is mounted)
  useEffect(() => {
    if (!user) return;
    const unsubs: Array<() => void> = [];

    if (canEditSales || !isMemberReadOnly) {
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'branchSales'),
            where('branch', '==', 'women'),
            limit(100),
          ),
          (snap) => {
            const list = snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<BranchSaleItem, 'id'>) }))
              .sort((a, b) => b.date.localeCompare(a.date));
            setSales(list);
            try {
              localStorage.setItem(LOCAL_SALES_KEY, JSON.stringify(list));
            } catch {
              // ignore
            }
          },
          () => {},
        ),
      );
    }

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

  const totalSales = useMemo(
    () => sales.reduce((sum, s) => sum + (Number(s.total) || 0), 0),
    [sales],
  );

  const handleAddSale = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Math.max(1, Math.round(Number(quantity) || 1));
    const price = Math.max(0, Number(String(unitPrice).replace(',', '.')) || 0);
    if (!itemName.trim()) return;
    const total = Math.round(qty * price * 100) / 100;
    const id = makeSafeId('wsale');
    const item: BranchSaleItem = {
      id,
      branch: 'women',
      itemName: itemName.trim().slice(0, 140),
      quantity: qty,
      unitPrice: price,
      total,
      date: saleDate,
      note: saleNote.trim().slice(0, 400),
      createdBy: user?.uid || 'local',
    };
    const next = [item, ...sales];
    setSales(next);
    try {
      localStorage.setItem(LOCAL_SALES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    setItemName('');
    setQuantity('1');
    setUnitPrice('');
    setSaleNote('');

    if (user && canEditSales) {
      try {
        await setDoc(doc(db, 'branchSales', id), {
          branch: 'women',
          itemName: item.itemName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          total: item.total,
          date: item.date,
          note: item.note || '',
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
      } catch {
        // Already saved locally
      }
    }
  };

  const handleDeleteSale = async (id: string) => {
    const next = sales.filter((s) => s.id !== id);
    setSales(next);
    try {
      localStorage.setItem(LOCAL_SALES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    if (user && canEditSales) {
      try {
        await deleteDoc(doc(db, 'branchSales', id));
      } catch {
        // ignore
      }
    }
  };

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
    { key: 'verkauf', label: lang === 'de' ? 'Verkauf' : 'Verkauf / Satış', icon: ShoppingBag },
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
            ? 'Verkauf, interner Gruppenchat und Mitgliederliste der Frauenabteilung.'
            : 'Satış takibi (Verkauf), grup sohbeti (Chat) ve kadın üyeler listesi.'}
        </p>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E2E5E9] pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSubTab(tab.key)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl border cursor-pointer transition-colors ${
                active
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

      {/* Verkauf */}
      {subTab === 'verkauf' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E5E9] rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs text-[#525B68]">
                {lang === 'de' ? 'Gesamtumsatz (Verkauf)' : 'Toplam Satış'}
              </p>
              <p className="font-mono text-2xl font-bold text-[#15803D] tabular-nums">
                {formatCurrency(totalSales, lang)}
              </p>
            </div>
            <span className="text-xs font-mono text-[#525B68] tabular-nums">
              {sales.length} {lang === 'de' ? 'Einträge' : 'kayıt'}
            </span>
          </div>

          {canEditSales && (
            <form
              onSubmit={handleAddSale}
              className="bg-white border border-[#E2E5E9] rounded-2xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'Artikel / Produkt' : 'Ürün / Satış Adı'} *
                </label>
                <input
                  type="text"
                  required
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="z.B. Börek, Gözleme, Baklava..."
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'Menge' : 'Adet'}
                </label>
                <input
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'Preis (€)' : 'Birim Fiyat (€)'} *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'Datum' : 'Tarih'}
                </label>
                <input
                  type="date"
                  value={saleDate}
                  onChange={(e) => setSaleDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {lang === 'de' ? 'Speichern' : 'Ekle'}
                </button>
              </div>
              <div className="sm:col-span-12">
                <input
                  type="text"
                  value={saleNote}
                  onChange={(e) => setSaleNote(e.target.value)}
                  placeholder={lang === 'de' ? 'Notiz (optional)' : 'Not (isteğe bağlı)'}
                  className="w-full px-3 py-2 text-xs border border-[#E2E5E9] rounded-xl"
                />
              </div>
            </form>
          )}

          <div className="bg-white border border-[#E2E5E9] rounded-2xl overflow-x-auto">
            {sales.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#525B68]">
                {lang === 'de' ? 'Noch keine Verkäufe erfasst.' : 'Henüz satış kaydı bulunmuyor.'}
              </p>
            ) : (
              <table className="w-full text-sm border-collapse min-w-[500px]">
                <thead>
                  <tr className="bg-[#F8F9FA] border-b border-[#E2E5E9] text-xs font-semibold text-[#525B68]">
                    <th className="py-2.5 px-4 text-start">{lang === 'de' ? 'Datum' : 'Tarih'}</th>
                    <th className="py-2.5 px-3 text-start">{lang === 'de' ? 'Artikel' : 'Ürün'}</th>
                    <th className="py-2.5 px-3 text-center">{lang === 'de' ? 'Menge' : 'Adet'}</th>
                    <th className="py-2.5 px-3 text-end">{lang === 'de' ? 'Einzelpreis' : 'Birim'}</th>
                    <th className="py-2.5 px-4 text-end">{lang === 'de' ? 'Gesamt' : 'Toplam'}</th>
                    {canEditSales && <th className="py-2.5 px-3 w-12"></th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E5E9]">
                  {sales.map((s) => (
                    <tr key={s.id} className="hover:bg-[#F8F9FA]">
                      <td className="py-2.5 px-4 font-mono text-xs text-[#525B68] tabular-nums">
                        {formatDateDisplay(s.date, lang)}
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-semibold text-[#14181F]">{s.itemName}</p>
                        {s.note && <p className="text-xs text-[#525B68]">{s.note}</p>}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono tabular-nums">{s.quantity}</td>
                      <td className="py-2.5 px-3 text-end font-mono text-xs tabular-nums">
                        {formatCurrency(s.unitPrice, lang)}
                      </td>
                      <td className="py-2.5 px-4 text-end font-mono font-semibold text-[#15803D] tabular-nums">
                        {formatCurrency(s.total, lang)}
                      </td>
                      {canEditSales && (
                        <td className="py-2.5 px-3 text-end">
                          <button
                            type="button"
                            onClick={() => handleDeleteSale(s.id)}
                            className="p-1.5 text-[#E3010B] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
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
