import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Minus,
  Plus,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { tagNotesWithBranchAndFinanz } from '../lib/finance';
import { db, handleFirestoreError, makeSafeId, OperationType } from '../lib/firebase';
import { formatCurrency, formatDateDisplay, todayIso } from '../lib/format';
import { type AreaStyleConfig, hexToRgba } from '../lib/theme';
import { getSubTabTextColor, SubTabPaletteButton } from './SubTabPaletteButton';
import type {
  BranchSaleItem,
  BranchType,
  Language,
  PaymentMethod,
  TransactionType,
} from '../types';

interface BranchFinancePanelProps {
  branch: BranchType;
  lang: Language;
  user: User | null;
  canEdit: boolean;
  isMemberReadOnly: boolean;
  canEditColors?: boolean;
  cardColors?: Record<string, Partial<AreaStyleConfig>>;
  onChangeCardColor?: (elementKey: string, patch: Partial<AreaStyleConfig>) => void;
  onResetCardColor?: (elementKey: string) => void;
  canUndoCardColor?: boolean;
  onUndoCardColor?: () => void;
}

type TypeFilter = 'all' | 'income' | 'expense';

function getLocalKey(branch: BranchType): string {
  return branch === 'women' ? 'ditib_women_sales_v1' : 'ditib_youth_sales_v1';
}

function getBranchDisplayName(branch: BranchType, lang: Language): string {
  if (branch === 'women') {
    return lang === 'de'
      ? 'Frauenabteilung (Kadın Kolları)'
      : lang === 'ar'
      ? 'فرع النساء'
      : 'Kadın Kolları';
  }
  return lang === 'de'
    ? 'Jugendabteilung (Gençlik Kolları)'
    : lang === 'ar'
    ? 'فرع الشباب'
    : 'Gençlik Kolları';
}

function getBranchPersonName(branch: BranchType): string {
  return branch === 'women' ? 'Kadın Kolları' : 'Gençlik Kolları';
}

function parseYearMonth(dateStr: string): { year: number; month: number } {
  const parts = dateStr.split('-');
  const year = Number(parts[0]) || new Date().getFullYear();
  const month = Math.min(12, Math.max(1, Number(parts[1]) || new Date().getMonth() + 1));
  return { year, month };
}

export function BranchFinancePanel({
  branch,
  lang,
  user,
  canEdit,
  isMemberReadOnly,
  canEditColors = false,
  cardColors = {},
  onChangeCardColor,
  onResetCardColor,
  canUndoCardColor = false,
  onUndoCardColor,
}: BranchFinancePanelProps) {
  const storageKey = getLocalKey(branch);
  const [entries, setEntries] = useState<BranchSaleItem[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as BranchSaleItem[]) : [];
    } catch {
      return [];
    }
  });

  // Form state
  const [entryType, setEntryType] = useState<TransactionType>('expense');
  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unitPrice, setUnitPrice] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [entryDate, setEntryDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Filter state
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!user) return;
    if (!canEdit && isMemberReadOnly) return;

    const unsub = onSnapshot(
      query(
        collection(db, 'branchSales'),
        where('branch', '==', branch),
        limit(250),
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<BranchSaleItem, 'id'>) }))
          .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        setEntries(list);
        try {
          localStorage.setItem(storageKey, JSON.stringify(list));
        } catch {
          // ignore
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'branchSales');
      },
    );

    return () => unsub();
  }, [branch, canEdit, isMemberReadOnly, storageKey, user]);

  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => setFeedback(null), 4000);
    return () => window.clearTimeout(t);
  }, [feedback]);

  // Search-filtered entries drive KPI totals so users can type e.g. "Lahmacun" to see its profit/loss
  const searchFiltered = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr');
    if (!q) return entries;
    return entries.filter((item) => {
      const hay = `${item.itemName || ''} ${item.note || ''} ${item.date || ''}`.toLocaleLowerCase('tr');
      return hay.includes(q);
    });
  }, [entries, searchQuery]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    let incomeCount = 0;
    let expenseCount = 0;

    for (const item of searchFiltered) {
      const kind: TransactionType = item.type === 'expense' ? 'expense' : 'income';
      const val = Number(item.total) || 0;
      if (kind === 'expense') {
        expense += val;
        expenseCount += 1;
      } else {
        income += val;
        incomeCount += 1;
      }
    }

    const net = Math.round((income - expense) * 100) / 100;
    return {
      income: Math.round(income * 100) / 100,
      expense: Math.round(expense * 100) / 100,
      net,
      incomeCount,
      expenseCount,
    };
  }, [searchFiltered]);

  const visibleEntries = useMemo(() => {
    if (typeFilter === 'all') return searchFiltered;
    return searchFiltered.filter((item) => {
      const kind: TransactionType = item.type === 'expense' ? 'expense' : 'income';
      return kind === typeFilter;
    });
  }, [searchFiltered, typeFilter]);

  const previewTotal = useMemo(() => {
    const qty = Math.max(1, Math.round(Number(quantity) || 1));
    const price = Math.max(0, Number(String(unitPrice).replace(',', '.')) || 0);
    return Math.round(qty * price * 100) / 100;
  }, [quantity, unitPrice]);

  const buildFinanzPayload = (
    item: BranchSaleItem,
    uid: string,
  ) => {
    const kind: TransactionType = item.type === 'expense' ? 'expense' : 'income';
    const { year, month } = parseYearMonth(item.date);
    const branchLabel = getBranchPersonName(branch);
    const qtyPrefix = item.quantity > 1 ? ` (${item.quantity} × ${item.unitPrice.toFixed(2)} €)` : '';
    const desc = `${branchLabel} · ${item.itemName}${qtyPrefix}`.slice(0, 240);
    const rawNote = item.note ? item.note.trim() : '';

    return {
      type: kind,
      category: kind === 'income' ? 'kermes_sales' : 'other_expense',
      date: item.date,
      year,
      month,
      amount: item.total,
      paymentMethod: item.paymentMethod === 'bank' ? 'bank' : 'cash',
      description: desc,
      personName: branchLabel,
      memberId: '',
      notes: tagNotesWithBranchAndFinanz(rawNote, branch).slice(0, 800),
      accountCode: '8000',
      receiptNo: '',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !user) return;

    const cleanName = itemName.trim();
    const qty = Math.max(1, Math.round(Number(quantity) || 1));
    const price = Number(String(unitPrice).replace(',', '.'));
    if (!cleanName || !Number.isFinite(price) || price <= 0) {
      setFeedback({
        kind: 'err',
        text:
          lang === 'de'
            ? 'Bitte geben Sie eine Bezeichnung und einen gültigen Betrag (> 0) ein.'
            : lang === 'ar'
            ? 'يرجى إدخال الوصف والمبلغ الصحيح (> 0).'
            : 'Lütfen açıklama ve 0’dan büyük geçerli bir tutar girin.',
      });
      return;
    }

    const total = Math.round(qty * price * 100) / 100;
    if (total <= 0 || total > 1000000) {
      setFeedback({
        kind: 'err',
        text:
          lang === 'de'
            ? 'Der Gesamtbetrag muss zwischen 0,01 € und 1.000.000 € liegen.'
            : 'Toplam tutar 0,01 € ile 1.000.000 € arasında olmalıdır.',
      });
      return;
    }

    const saleId = makeSafeId(branch === 'women' ? 'wsale' : 'ysale');
    const txId = `btx_${saleId}`;
    const newItem: BranchSaleItem = {
      id: saleId,
      branch,
      type: entryType,
      itemName: cleanName.slice(0, 140),
      quantity: qty,
      unitPrice: Math.round(price * 100) / 100,
      total,
      date: entryDate || todayIso(),
      paymentMethod,
      note: note.trim().slice(0, 400),
      linkedTxId: txId,
      createdBy: user.uid,
    };

    setSaving(true);
    setFeedback(null);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'branchSales', saleId), {
        branch,
        type: entryType,
        itemName: newItem.itemName,
        quantity: newItem.quantity,
        unitPrice: newItem.unitPrice,
        total: newItem.total,
        date: newItem.date,
        paymentMethod,
        note: newItem.note || '',
        linkedTxId: txId,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'transactions', txId), buildFinanzPayload(newItem, user.uid));
      await batch.commit();

      const next = [newItem, ...entries];
      setEntries(next);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore
      }

      setItemName('');
      setQuantity('1');
      setUnitPrice('');
      setNote('');
      setFeedback({
        kind: 'ok',
        text:
          lang === 'de'
            ? `${entryType === 'income' ? 'Einnahme' : 'Ausgabe'} gespeichert und automatisch nach Finanz übertragen.`
            : lang === 'ar'
            ? 'تم الحفظ والترحيل تلقائياً إلى قسم المالية.'
            : `${entryType === 'income' ? 'Gelir' : 'Gider'} kaydedildi ve otomatik olarak Finanz sayfasına aktarıldı.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `branchSales/${saleId}`);
      setFeedback({
        kind: 'err',
        text:
          lang === 'de'
            ? 'Beim Speichern und Übertragen nach Finanz ist ein Fehler aufgetreten.'
            : 'Kayıt ve Finanz aktarımı sırasında bir hata oluştu.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSyncLegacy = async (item: BranchSaleItem) => {
    if (!canEdit || !user || item.linkedTxId) return;
    if ((Number(item.total) || 0) <= 0) {
      setFeedback({
        kind: 'err',
        text:
          lang === 'de'
            ? 'Einträge mit 0,00 € können nicht nach Finanz übertragen werden.'
            : '0,00 € tutarındaki kayıt Finanz sayfasına aktarılamaz.',
      });
      return;
    }

    const txId = `btx_${item.id}`;
    setSyncingId(item.id);
    setFeedback(null);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'transactions', txId), buildFinanzPayload(item, user.uid));
      batch.update(doc(db, 'branchSales', item.id), { linkedTxId: txId });
      await batch.commit();

      const next = entries.map((x) => (x.id === item.id ? { ...x, linkedTxId: txId } : x));
      setEntries(next);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      setFeedback({
        kind: 'ok',
        text:
          lang === 'de'
            ? 'Eintrag erfolgreich nach Finanz übertragen.'
            : 'Kayıt Finanz sayfasına aktarıldı.',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `transactions/${txId}`);
      setFeedback({
        kind: 'err',
        text:
          lang === 'de'
            ? 'Übertragung nach Finanz fehlgeschlagen.'
            : 'Finanz sayfasına aktarım başarısız oldu.',
      });
    } finally {
      setSyncingId(null);
    }
  };

  const handleDelete = async (item: BranchSaleItem) => {
    if (!canEdit || !user) return;
    setFeedback(null);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'branchSales', item.id));
      if (item.linkedTxId) {
        batch.delete(doc(db, 'transactions', item.linkedTxId));
      }
      await batch.commit();

      const next = entries.filter((x) => x.id !== item.id);
      setEntries(next);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      setFeedback({
        kind: 'ok',
        text:
          lang === 'de'
            ? item.linkedTxId
              ? 'Eintrag auch aus Finanz gelöscht.'
              : 'Eintrag gelöscht.'
            : item.linkedTxId
            ? 'Kayıt buradan ve Finanz sayfasından silindi.'
            : 'Kayıt silindi.',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `branchSales/${item.id}`);
      setFeedback({
        kind: 'err',
        text:
          lang === 'de'
            ? 'Löschen fehlgeschlagen.'
            : 'Silme işlemi başarısız oldu.',
      });
    }
  };

  const isProfit = totals.net > 0;
  const isLoss = totals.net < 0;
  const colorPrefix = branch === 'women' ? 'women-finance' : 'youth-finance';
  const branchTitle = getBranchDisplayName(branch, lang);

  const getInlineCardStyle = (suffix: string): React.CSSProperties | undefined => {
    const ov = cardColors[`id:${colorPrefix}-${suffix}`];
    if (!ov) return undefined;
    const style: React.CSSProperties = {};
    if (ov.bgColor !== undefined || ov.bgOpacity !== undefined) {
      style.backgroundColor = hexToRgba(ov.bgColor || '#FFFFFF', ov.bgOpacity ?? 100);
    }
    if (ov.textColor !== undefined) {
      style.color = ov.textColor;
    }
    if (ov.borderColor !== undefined || ov.borderWidth !== undefined) {
      const w = Math.max(0, Math.min(8, ov.borderWidth ?? 1));
      style.borderColor = ov.borderColor || '#E2E5E9';
      style.borderWidth = `${w}px`;
      style.borderStyle = w > 0 ? 'solid' : 'none';
    }
    return Object.keys(style).length > 0 ? style : undefined;
  };

  const applyQuickCardColor = (suffix: string, hex: string | null) => {
    const key = `id:${colorPrefix}-${suffix}`;
    if (!hex) {
      onResetCardColor?.(key);
      return;
    }
    const textCol = getSubTabTextColor(hex);
    onChangeCardColor?.(key, {
      bgColor: hex,
      bgOpacity: 100,
      ...(textCol === '#FFFFFF' ? { textColor: '#FFFFFF' } : { textColor: '#14181F' }),
    });
  };

  return (
    <div className="space-y-4">
      {/* KPI Totals Row: Income / Expense / Profit-Loss */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div
          data-theme-card="true"
          data-color-id={`${colorPrefix}-income-kpi`}
          data-color-label={`${branchTitle} · Toplam Gelir`}
          style={getInlineCardStyle('income-kpi')}
          className="bg-white border border-[#E2E5E9] rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#525B68]">
              {lang === 'de'
                ? 'Gesamteinnahmen (Gelir)'
                : lang === 'ar'
                ? 'إجمالي الإيرادات'
                : 'Toplam Gelir (Einnahmen)'}
            </p>
            <p className="font-mono text-2xl font-bold text-[#15803D] tabular-nums mt-1">
              +{formatCurrency(totals.income, lang)}
            </p>
            <p className="text-[11px] text-[#525B68] mt-0.5 tabular-nums">
              {totals.incomeCount} {lang === 'de' ? 'Einnahmen' : 'gelir kaydı'}
            </p>
          </div>
          <div className="flex flex-col items-end justify-between gap-2 shrink-0">
            {canEditColors && onChangeCardColor && (
              <SubTabPaletteButton
                compact
                lang={lang}
                label={`${branchTitle} · Gelir`}
                value={cardColors[`id:${colorPrefix}-income-kpi`]?.bgColor}
                onChange={(hex) => applyQuickCardColor('income-kpi', hex)}
                canUndo={canUndoCardColor}
                onUndo={onUndoCardColor}
              />
            )}
            <div className="w-10 h-10 rounded-xl bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div
          data-theme-card="true"
          data-color-id={`${colorPrefix}-expense-kpi`}
          data-color-label={`${branchTitle} · Toplam Gider`}
          style={getInlineCardStyle('expense-kpi')}
          className="bg-white border border-[#E2E5E9] rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#525B68]">
              {lang === 'de'
                ? 'Gesamtausgaben (Gider)'
                : lang === 'ar'
                ? 'إجمالي المصروفات'
                : 'Toplam Gider (Ausgaben)'}
            </p>
            <p className="font-mono text-2xl font-bold text-[#B91C1C] tabular-nums mt-1">
              -{formatCurrency(totals.expense, lang)}
            </p>
            <p className="text-[11px] text-[#525B68] mt-0.5 tabular-nums">
              {totals.expenseCount} {lang === 'de' ? 'Ausgaben' : 'gider kaydı'}
            </p>
          </div>
          <div className="flex flex-col items-end justify-between gap-2 shrink-0">
            {canEditColors && onChangeCardColor && (
              <SubTabPaletteButton
                compact
                lang={lang}
                label={`${branchTitle} · Gider`}
                value={cardColors[`id:${colorPrefix}-expense-kpi`]?.bgColor}
                onChange={(hex) => applyQuickCardColor('expense-kpi', hex)}
                canUndo={canUndoCardColor}
                onUndo={onUndoCardColor}
              />
            )}
            <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] flex items-center justify-center shrink-0">
              <ArrowDownRight className="w-5 h-5" />
            </div>
          </div>
        </div>

        <div
          data-theme-card="true"
          data-color-id={`${colorPrefix}-net-kpi`}
          data-color-label={`${branchTitle} · Kâr / Zarar`}
          style={getInlineCardStyle('net-kpi')}
          className={`rounded-2xl p-4 sm:p-5 border flex items-center justify-between gap-3 ${
            isProfit
              ? 'bg-[#F0FDF4] border-[#86EFAC]'
              : isLoss
              ? 'bg-[#FEF2F2] border-[#FCA5A5]'
              : 'bg-white border-[#E2E5E9]'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#525B68]">
              {isProfit
                ? lang === 'de'
                  ? 'Gewinn (Kâr)'
                  : lang === 'ar'
                  ? 'صافي الربح'
                  : 'Sonuç: Kâr (Gewinn)'
                : isLoss
                ? lang === 'de'
                  ? 'Verlust (Zarar)'
                  : lang === 'ar'
                  ? 'صافي الخسارة'
                  : 'Sonuç: Zarar (Verlust)'
                : lang === 'de'
                ? 'Ausgeglichen (Denge)'
                : lang === 'ar'
                ? 'متوازن'
                : 'Sonuç: Denge (Ausgeglichen)'}
            </p>
            <p
              className={`font-mono text-2xl font-bold tabular-nums mt-1 ${
                isProfit ? 'text-[#15803D]' : isLoss ? 'text-[#B91C1C]' : 'text-[#14181F]'
              }`}
            >
              {isProfit ? '+' : ''}
              {formatCurrency(totals.net, lang)}
            </p>
            <p className="text-[11px] text-[#525B68] mt-0.5">
              {searchQuery.trim()
                ? lang === 'de'
                  ? `Filter: "${searchQuery.trim()}"`
                  : `Filtre: "${searchQuery.trim()}"`
                : lang === 'de'
                ? 'Direkt in Finanz verbucht'
                : 'Doğrudan Finanz ile senkron'}
            </p>
          </div>
          <div className="flex flex-col items-end justify-between gap-2 shrink-0">
            {canEditColors && onChangeCardColor && (
              <SubTabPaletteButton
                compact
                lang={lang}
                label={`${branchTitle} · Kâr / Zarar`}
                value={cardColors[`id:${colorPrefix}-net-kpi`]?.bgColor}
                onChange={(hex) => applyQuickCardColor('net-kpi', hex)}
                canUndo={canUndoCardColor}
                onUndo={onUndoCardColor}
              />
            )}
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                isProfit
                  ? 'bg-white text-[#15803D] border-[#86EFAC]'
                  : isLoss
                  ? 'bg-white text-[#B91C1C] border-[#FCA5A5]'
                  : 'bg-[#F8F9FA] text-[#525B68] border-[#E2E5E9]'
              }`}
            >
              {isLoss ? <TrendingDown className="w-5 h-5" /> : <TrendingUp className="w-5 h-5" />}
            </div>
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-medium ${
            feedback.kind === 'ok'
              ? 'bg-[#F0FDF4] text-[#166534] border-[#86EFAC]'
              : 'bg-[#FEF2F2] text-[#991B1B] border-[#FCA5A5]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Kasse-style Einnahme / Ausgabe Form */}
      {canEdit && (
        <form
          onSubmit={handleAdd}
          data-theme-card="true"
          data-color-id={`${colorPrefix}-form`}
          data-color-label={`${branchTitle} · Gelir/Gider Formu`}
          style={getInlineCardStyle('form')}
          className="bg-white border border-[#E2E5E9] rounded-2xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex p-1 rounded-xl bg-[#F1F3F6] border border-[#E2E5E9] gap-1">
              <button
                type="button"
                onClick={() => setEntryType('expense')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg cursor-pointer transition-colors ${
                  entryType === 'expense'
                    ? 'bg-[#E3010B] text-white'
                    : 'text-[#525B68] hover:text-[#14181F]'
                }`}
              >
                <Minus className="w-4 h-4" />
                {lang === 'de' ? 'Ausgabe (Gider)' : lang === 'ar' ? 'مصروف' : 'Gider (Ausgabe)'}
              </button>
              <button
                type="button"
                onClick={() => setEntryType('income')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg cursor-pointer transition-colors ${
                  entryType === 'income'
                    ? 'bg-[#15803D] text-white'
                    : 'text-[#525B68] hover:text-[#14181F]'
                }`}
              >
                <Plus className="w-4 h-4" />
                {lang === 'de' ? 'Einnahme (Gelir)' : lang === 'ar' ? 'إيراد' : 'Gelir (Einnahme)'}
              </button>
            </div>

            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0B2D59]">
              <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
              {lang === 'de'
                ? 'Wird automatisch nach Finanz übertragen'
                : lang === 'ar'
                ? 'يتم الترحيل تلقائياً إلى المالية'
                : 'Otomatik Finanz sayfasına aktarılır'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-4">
              <label className="block text-xs font-medium text-[#525B68] mb-1">
                {entryType === 'expense'
                  ? lang === 'de'
                    ? 'Ausgabe / Material'
                    : 'Gider / Malzeme Açıklaması'
                  : lang === 'de'
                  ? 'Artikel / Einnahme'
                  : 'Ürün / Gelir Açıklaması'}{' '}
                *
              </label>
              <input
                type="text"
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder={
                  entryType === 'expense'
                    ? lang === 'de'
                      ? 'z.B. Lahmacun-Zutaten, Mehl, Hackfleisch...'
                      : 'Örn. Lahmacun malzemeleri, kıyma, un...'
                    : lang === 'de'
                    ? 'z.B. Lahmacun-Verkauf, Börek, Kaffee...'
                    : 'Örn. Lahmacun satışı, börek, kermes...'
                }
                className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl"
              />
            </div>

            <div className="sm:col-span-1">
              <label className="block text-xs font-medium text-[#525B68] mb-1">
                {lang === 'de' ? 'Menge' : 'Adet'}
              </label>
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full px-2.5 py-2 text-sm border border-[#E2E5E9] rounded-xl font-mono"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#525B68] mb-1">
                {Number(quantity) > 1
                  ? lang === 'de'
                    ? 'Einzelpreis (€)'
                    : 'Birim Fiyat (€)'
                  : lang === 'de'
                  ? 'Betrag (€)'
                  : 'Tutar (€)'}{' '}
                *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl font-mono"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#525B68] mb-1">
                {lang === 'de' ? 'Zahlungsart' : 'Ödeme'}
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-2.5 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white"
              >
                <option value="cash">{lang === 'de' ? 'Bar (Nakit)' : 'Nakit (Bar)'}</option>
                <option value="bank">{lang === 'de' ? 'Bank (Überw.)' : 'Banka'}</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-[#525B68] mb-1">
                {lang === 'de' ? 'Datum' : 'Tarih'}
              </label>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl"
              />
            </div>

            <div className="sm:col-span-8">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  lang === 'de'
                    ? 'Aktion / Notiz (optional, z.B. Lahmacun-Tag, Kermes)'
                    : 'Etkinlik / Not (isteğe bağlı, örn. Lahmacun Günü, Kermes)'
                }
                className="w-full px-3 py-2 text-xs sm:text-sm border border-[#E2E5E9] rounded-xl"
              />
            </div>

            <div className="sm:col-span-4 flex items-center justify-between gap-2">
              <span className="text-xs font-mono font-semibold text-[#525B68] tabular-nums whitespace-nowrap">
                {lang === 'de' ? 'Summe:' : 'Toplam:'}{' '}
                <strong className={entryType === 'income' ? 'text-[#15803D]' : 'text-[#B91C1C]'}>
                  {entryType === 'income' ? '+' : '-'}
                  {formatCurrency(previewTotal, lang)}
                </strong>
              </span>
              <button
                type="submit"
                disabled={saving}
                className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                  entryType === 'income'
                    ? 'bg-[#15803D] hover:bg-[#166534]'
                    : 'bg-[#E3010B] hover:bg-[#B80009]'
                }`}
              >
                {entryType === 'income' ? <Plus className="w-4 h-4" /> : <Minus className="w-4 h-4" />}
                {saving
                  ? '...'
                  : entryType === 'income'
                  ? lang === 'de'
                    ? 'Einnahme buchen'
                    : 'Gelir Ekle'
                  : lang === 'de'
                  ? 'Ausgabe buchen'
                  : 'Gider Ekle'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1.5">
          {([
            ['all', lang === 'de' ? 'Alle' : 'Tümü'],
            ['income', lang === 'de' ? 'Einnahmen' : 'Gelirler'],
            ['expense', lang === 'de' ? 'Ausgaben' : 'Giderler'],
          ] as Array<[TypeFilter, string]>).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTypeFilter(key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                typeFilter === key
                  ? 'bg-[#0B2D59] text-white border-[#0B2D59]'
                  : 'bg-white text-[#525B68] border-[#E2E5E9] hover:bg-[#F8F9FA]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#525B68] absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              lang === 'de'
                ? 'Suchen (z.B. Lahmacun für G/V)...'
                : 'Ara (örn. Lahmacun kâr/zararı)...'
            }
            className="w-full ps-9 pe-3 py-1.5 text-xs sm:text-sm border border-[#E2E5E9] rounded-xl bg-white"
          />
        </div>
      </div>

      {/* Ledger Table */}
      <div
        data-theme-card="true"
        data-color-id={`${colorPrefix}-table`}
        data-color-label={`${branchTitle} · Gelir/Gider Tablosu`}
        style={getInlineCardStyle('table')}
        className="bg-white border border-[#E2E5E9] rounded-2xl overflow-x-auto"
      >
        {visibleEntries.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#525B68]">
            {lang === 'de'
              ? 'Noch keine Einnahmen oder Ausgaben erfasst.'
              : 'Henüz gelir veya gider kaydı bulunmuyor.'}
          </p>
        ) : (
          <table className="w-full text-sm border-collapse min-w-[640px]">
            <thead>
              <tr className="bg-[#F8F9FA] border-b border-[#E2E5E9] text-xs font-semibold text-[#525B68]">
                <th className="py-2.5 px-4 text-start">{lang === 'de' ? 'Datum' : 'Tarih'}</th>
                <th className="py-2.5 px-3 text-start">{lang === 'de' ? 'Art' : 'Tür'}</th>
                <th className="py-2.5 px-3 text-start">
                  {lang === 'de' ? 'Bezeichnung / Notiz' : 'Açıklama / Not'}
                </th>
                <th className="py-2.5 px-3 text-center">{lang === 'de' ? 'Menge' : 'Adet'}</th>
                <th className="py-2.5 px-3 text-end">{lang === 'de' ? 'Einzel' : 'Birim'}</th>
                <th className="py-2.5 px-3 text-end">{lang === 'de' ? 'Gesamt' : 'Toplam'}</th>
                <th className="py-2.5 px-3 text-center">Finanz</th>
                {canEdit && <th className="py-2.5 px-3 w-12"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E5E9]">
              {visibleEntries.map((item) => {
                const isExpense = item.type === 'expense';
                const synced = Boolean(item.linkedTxId);
                return (
                  <tr key={item.id} className="hover:bg-[#F8F9FA]">
                    <td className="py-2.5 px-4 font-mono text-xs text-[#525B68] tabular-nums whitespace-nowrap">
                      {formatDateDisplay(item.date, lang)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded border ${
                          isExpense
                            ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                            : 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
                        }`}
                      >
                        {isExpense ? (lang === 'de' ? 'Ausgabe' : 'Gider') : lang === 'de' ? 'Einnahme' : 'Gelir'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-[#14181F]">{item.itemName}</p>
                      <p className="text-xs text-[#525B68]">
                        {item.paymentMethod === 'bank'
                          ? lang === 'de'
                            ? 'Bank'
                            : 'Banka'
                          : lang === 'de'
                          ? 'Bar'
                          : 'Nakit'}
                        {item.note ? ` · ${item.note}` : ''}
                      </p>
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono tabular-nums">{item.quantity}</td>
                    <td className="py-2.5 px-3 text-end font-mono text-xs tabular-nums whitespace-nowrap">
                      {formatCurrency(item.unitPrice, lang)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-end font-mono font-semibold tabular-nums whitespace-nowrap ${
                        isExpense ? 'text-[#B91C1C]' : 'text-[#15803D]'
                      }`}
                    >
                      {isExpense ? '-' : '+'}
                      {formatCurrency(item.total, lang)}
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      {synced ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {lang === 'de' ? 'Übertragen' : 'Aktarıldı'}
                        </span>
                      ) : canEdit ? (
                        <button
                          type="button"
                          disabled={syncingId === item.id}
                          onClick={() => handleSyncLegacy(item)}
                          className="px-2 py-1 text-[11px] font-semibold text-[#0B2D59] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] rounded cursor-pointer disabled:opacity-50"
                        >
                          {syncingId === item.id
                            ? '...'
                            : lang === 'de'
                            ? 'Übertragen'
                            : 'Aktar'}
                        </button>
                      ) : (
                        <span className="text-[11px] text-[#525B68]">—</span>
                      )}
                    </td>
                    {canEdit && (
                      <td className="py-2.5 px-3 text-end">
                        <button
                          type="button"
                          onClick={() => handleDelete(item)}
                          title={lang === 'de' ? 'Löschen' : 'Sil'}
                          className="p-1.5 text-[#E3010B] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
