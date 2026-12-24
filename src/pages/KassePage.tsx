import { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  FileDown,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { ReceiptCameraModal } from '../components/ReceiptCameraModal';
import { getSubTabTextColor, SubTabPaletteButton } from '../components/SubTabPaletteButton';
import { YearSelector } from '../components/YearSelector';
import type { Translations } from '../i18n';
import { formatCurrency, formatDateDisplay, todayIso } from '../lib/format';
import { generateReceiptPdf } from '../lib/pdf';
import {
  type CashTransaction,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type KasseSubTab,
  type Language,
  type Member,
  type MemberYearPayment,
  MONTH_KEYS,
  type PaymentMethod,
  type PrivateConfig,
  type PublicConfig,
  type ReceiptRecord,
  type TransactionCategory,
  type TransactionType,
} from '../types';
import { ReportsPage } from './ReportsPage';

interface KassePageProps {
  t: Translations;
  lang: Language;
  year: number;
  years: number[];
  onChangeYear: (y: number) => void;
  onAddYear: (y: number) => void;
  members: Member[];
  transactions: CashTransaction[];
  receipts: ReceiptRecord[];
  publicConfig: PublicConfig;
  privateConfig: PrivateConfig;
  onAddTransaction: (
    data: Omit<CashTransaction, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  ) => Promise<CashTransaction | null>;
  onDeleteTransaction: (tx: CashTransaction) => Promise<void>;
  onSaveReceipt: (
    tx: CashTransaction,
    imageDataUrl: string,
    fileName: string,
  ) => Promise<void>;
  subTabOrder?: KasseSubTab[];
  yearPayments?: Record<string, MemberYearPayment>;
  initialSubTab?: KasseSubTab;
  subTabTrigger?: number;
  preselectedMemberId?: string | null;
  subTabColors?: Record<string, string>;
  onChangeSubTabColor?: (key: string, color: string | null) => void;
  canEditColors?: boolean;
}

const SUB_TAB_LABELS: Record<Language, Record<KasseSubTab, string>> = {
  tr: {
    all: 'Genel Özet',
    tea_house: 'Çay Ocağı',
    contribution_bank: 'Banka Aidatı',
    contribution_cash: 'Elden Aidat',
    donation: 'Bağış',
    expenses: 'Genel Çıkışlar',
    reports: 'Vergi / PDF',
  },
  de: {
    all: 'Übersicht',
    tea_house: 'Teehaus',
    contribution_bank: 'Beitrag Überweisung',
    contribution_cash: 'Beitrag Bar',
    donation: 'Spende',
    expenses: 'Ausgaben',
    reports: 'Steuer / PDF',
  },
  ar: {
    all: 'ملخص عام',
    tea_house: 'المقهى',
    contribution_bank: 'اشتراك بنكي',
    contribution_cash: 'اشتراك نقدي',
    donation: 'التبرعات',
    expenses: 'المصروفات',
    reports: 'الضرائب / PDF',
  },
};

export function KassePage({
  t,
  lang,
  year,
  years,
  onChangeYear,
  onAddYear,
  members,
  transactions,
  receipts,
  publicConfig,
  privateConfig,
  onAddTransaction,
  onDeleteTransaction,
  onSaveReceipt,
  subTabOrder,
  yearPayments = {},
  initialSubTab,
  subTabTrigger,
  preselectedMemberId = null,
  subTabColors = {},
  onChangeSubTabColor,
  canEditColors = false,
}: KassePageProps) {
  const [subTab, setSubTab] = useState<KasseSubTab>(initialSubTab || 'all');
  const [monthFilter, setMonthFilter] = useState<number | 'all'>('all');

  useEffect(() => {
    if (subTabTrigger && initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [subTabTrigger, initialSubTab]);

  const [modalType, setModalType] = useState<TransactionType | null>(null);
  const [category, setCategory] = useState<TransactionCategory>('tea_house');
  const [date, setDate] = useState(todayIso());
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [description, setDescription] = useState('');
  const [personName, setPersonName] = useState('');
  const [memberId, setMemberId] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptNo, setReceiptNo] = useState('');
  const [draftReceipt, setDraftReceipt] = useState<{ dataUrl: string; fileName: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [cameraMode, setCameraMode] = useState<
    | { kind: 'tx'; tx: CashTransaction }
    | { kind: 'draft' }
    | { kind: 'quick'; defaultCat: TransactionCategory }
    | null
  >(null);

  const subLabels = SUB_TAB_LABELS[lang];

  const receiptByTxId = useMemo(() => {
    const map: Record<string, ReceiptRecord> = {};
    receipts.forEach((r) => {
      map[r.transactionId] = r;
    });
    return map;
  }, [receipts]);

  const periodTxs = useMemo(() => {
    return transactions
      .filter((tx) => tx.year === year)
      .filter((tx) => (monthFilter === 'all' ? true : tx.month === monthFilter))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, year, monthFilter]);

  const summary = useMemo(() => {
    const allIn = periodTxs.filter((tx) => tx.type === 'income');
    const allOut = periodTxs.filter((tx) => tx.type === 'expense');
    const totalIn = allIn.reduce((s, x) => s + x.amount, 0);
    const totalOut = allOut.reduce((s, x) => s + x.amount, 0);
    const teaIn = allIn.filter((x) => x.category === 'tea_house').reduce((s, x) => s + x.amount, 0);
    const canteenOut = allOut
      .filter((x) => x.category === 'canteen_expense')
      .reduce((s, x) => s + x.amount, 0);
    const beitragBank = allIn
      .filter((x) => x.category === 'contribution_bank')
      .reduce((s, x) => s + x.amount, 0);
    const beitragBar = allIn
      .filter((x) => x.category === 'contribution_cash')
      .reduce((s, x) => s + x.amount, 0);
    const spendeTotal = allIn
      .filter((x) => x.category === 'donation')
      .reduce((s, x) => s + x.amount, 0);
    return {
      totalIn,
      totalOut,
      net: totalIn - totalOut,
      teaIn,
      canteenOut,
      teaNet: teaIn - canteenOut,
      beitragBank,
      beitragBar,
      spendeTotal,
    };
  }, [periodTxs]);

  const allExpenses = useMemo(
    () => periodTxs.filter((tx) => tx.type === 'expense'),
    [periodTxs],
  );

  const visibleIncomes = useMemo(() => {
    const ins = periodTxs.filter((tx) => tx.type === 'income');
    if (subTab === 'tea_house') return ins.filter((x) => x.category === 'tea_house');
    if (subTab === 'contribution_bank') return ins.filter((x) => x.category === 'contribution_bank');
    if (subTab === 'contribution_cash') return ins.filter((x) => x.category === 'contribution_cash');
    if (subTab === 'donation') return ins.filter((x) => x.category === 'donation');
    if (subTab === 'expenses') return [];
    return ins;
  }, [periodTxs, subTab]);

  const visibleExpenses = useMemo(() => {
    if (subTab === 'tea_house') return allExpenses.filter((x) => x.category === 'canteen_expense');
    if (subTab === 'contribution_bank' || subTab === 'contribution_cash' || subTab === 'donation') {
      return [];
    }
    return allExpenses;
  }, [allExpenses, subTab]);

  const sortedMembers = useMemo(
    () => [...members].sort((a, b) => a.fullName.localeCompare(b.fullName, 'tr')),
    [members],
  );

  const openAddModal = (
    type: TransactionType,
    defaultCat?: TransactionCategory,
    initialReceipt?: { dataUrl: string; fileName: string } | null,
  ) => {
    setModalType(type);
    const cat = defaultCat || (type === 'income' ? 'tea_house' : 'canteen_expense');
    setCategory(cat);
    setDate(todayIso());
    setAmount('');
    setPaymentMethod(cat === 'contribution_bank' ? 'bank' : 'cash');
    setDescription('');
    setPersonName('');
    setMemberId('');
    setNotes('');
    setReceiptNo('');
    setDraftReceipt(initialReceipt || null);
  };

  const handleQuickCameraClick = (defaultExpenseCat: TransactionCategory) => {
    setCameraMode({ kind: 'quick', defaultCat: defaultExpenseCat });
  };

  const handleCategoryChange = (val: TransactionCategory) => {
    setCategory(val);
    if (val === 'contribution_bank') setPaymentMethod('bank');
    if (val === 'contribution_cash' || val === 'tea_house') setPaymentMethod('cash');
  };

  const handleMemberSelect = (id: string) => {
    setMemberId(id);
    const m = members.find((x) => x.id === id);
    if (m) {
      setPersonName(m.fullName);
      if ((category === 'contribution_cash' || category === 'contribution_bank') && !amount) {
        setAmount(String(m.monthlyFee || ''));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalType) return;
    const amt = Number(amount.replace(',', '.'));
    if (!Number.isFinite(amt) || amt <= 0) return;

    const [yStr, mStr] = date.split('-');
    const txYear = Number(yStr) || year;
    const txMonth = Number(mStr) || 1;
    const payload: Omit<CashTransaction, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'> = {
      type: modalType,
      category,
      date,
      year: txYear,
      month: txMonth,
      amount: Math.round(amt * 100) / 100,
      paymentMethod,
      description: description.trim(),
      personName: personName.trim(),
      memberId: memberId || undefined,
      notes: notes.trim(),
      receiptNo: receiptNo.trim(),
    };

    const attachedReceipt = modalType === 'expense' ? draftReceipt : null;

    setSubmitting(true);
    try {
      const created = await onAddTransaction(payload);
      if (created && attachedReceipt) {
        await onSaveReceipt(created, attachedReceipt.dataUrl, attachedReceipt.fileName);
      }
      setDraftReceipt(null);
      setModalType(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadExistingPdf = async (tx: CashTransaction) => {
    const rec = receiptByTxId[tx.id];
    if (!rec) return;
    await generateReceiptPdf(
      {
        receiptNo: rec.receiptNo || tx.receiptNo,
        date: rec.date || tx.date,
        category: rec.category || tx.category,
        amount: rec.amount || tx.amount,
        description: rec.description || tx.description,
        imageDataUrl: rec.imageDataUrl,
      },
      publicConfig,
      privateConfig,
      rec.fileName || `Quittung_${tx.date}_${tx.id}.pdf`,
    );
  };

  const isSingleIncomeTab =
    subTab === 'contribution_bank' || subTab === 'contribution_cash' || subTab === 'donation';

  const singleIncomeDefaultCat: TransactionCategory =
    subTab === 'contribution_bank'
      ? 'contribution_bank'
      : subTab === 'contribution_cash'
      ? 'contribution_cash'
      : 'donation';

  const singleIncomeSum =
    subTab === 'contribution_bank'
      ? summary.beitragBank
      : subTab === 'contribution_cash'
      ? summary.beitragBar
      : summary.spendeTotal;

  const renderIncomeTable = (list: CashTransaction[]) => {
    if (list.length === 0) {
      return <div className="p-8 text-center text-sm text-[#525B68]">{t.emptyIncome}</div>;
    }
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse min-w-[460px]">
          <thead>
            <tr className="border-b border-[#E2E5E9] text-xs text-[#525B68] bg-[#FFFFFF]">
              <th className="py-2.5 px-4 text-start font-medium">{t.dateLabel}</th>
              <th className="py-2.5 px-3 text-start font-medium">
                {t.categoryLabel} / {t.notesLabel}
              </th>
              <th className="py-2.5 px-3 text-end font-medium">{t.amountLabel}</th>
              <th className="py-2.5 px-3 text-end font-medium w-12"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E5E9]">
            {list.map((tx) => (
              <tr key={tx.id} className="hover:bg-[#F8F9FA]">
                <td
                  className="py-2.5 px-4 font-mono text-xs text-[#525B68] whitespace-nowrap tabular-nums"
                  dir="ltr"
                >
                  {formatDateDisplay(tx.date, lang)}
                </td>
                <td className="py-2.5 px-3">
                  <div className="text-xs font-semibold text-[#14181F]">
                    {t.txCategories[tx.category]}
                    {tx.personName ? ` · ${tx.personName}` : ''}
                  </div>
                  <div className="text-xs text-[#525B68]">
                    {tx.paymentMethod === 'cash' ? t.payCash : t.payBank}
                    {tx.description ? ` · ${tx.description}` : ''}
                    {tx.notes ? ` · ${tx.notes}` : ''}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-end font-mono font-semibold text-[#15803D] whitespace-nowrap tabular-nums">
                  +{formatCurrency(tx.amount, lang)}
                </td>
                <td className="py-2.5 px-3 text-end">
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(t.confirmDelete)) onDeleteTransaction(tx);
                    }}
                    title={t.deleteBtn}
                    className="p-1.5 rounded-lg text-[#E3010B] hover:bg-[#FEF2F2] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const renderExpenseTable = (list: CashTransaction[]) => {
    if (list.length === 0) {
      return <div className="p-8 text-center text-sm text-[#525B68]">{t.emptyExpense}</div>;
    }
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse min-w-[500px]">
          <thead>
            <tr className="border-b border-[#E2E5E9] text-xs text-[#525B68] bg-[#FFFFFF]">
              <th className="py-2.5 px-4 text-start font-medium">{t.dateLabel}</th>
              <th className="py-2.5 px-3 text-start font-medium">
                {t.categoryLabel} / {t.notesLabel}
              </th>
              <th className="py-2.5 px-3 text-end font-medium">{t.amountLabel}</th>
              <th className="py-2.5 px-3 text-end font-medium w-28">{t.receiptColLabel}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E5E9]">
            {list.map((tx) => {
              const hasReceipt = Boolean(receiptByTxId[tx.id]);
              return (
                <tr key={tx.id} className="hover:bg-[#F8F9FA]">
                  <td
                    className="py-2.5 px-4 font-mono text-xs text-[#525B68] whitespace-nowrap tabular-nums"
                    dir="ltr"
                  >
                    {formatDateDisplay(tx.date, lang)}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="text-xs font-semibold text-[#14181F]">
                      {t.txCategories[tx.category]}
                      {tx.receiptNo ? ` · #${tx.receiptNo}` : ''}
                    </div>
                    <div className="text-xs text-[#525B68]">
                      {tx.paymentMethod === 'cash' ? t.payCash : t.payBank}
                      {tx.description ? ` · ${tx.description}` : ''}
                      {hasReceipt ? ` · ${t.receiptAttachedLabel}` : ''}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono font-semibold text-[#B91C1C] whitespace-nowrap tabular-nums">
                    -{formatCurrency(tx.amount, lang)}
                  </td>
                  <td className="py-2.5 px-3 text-end">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setCameraMode({ kind: 'tx', tx })}
                        title={t.receiptCameraBtn}
                        className={`p-1.5 rounded-lg border cursor-pointer ${
                          hasReceipt
                            ? 'text-[#15803D] border-[#15803D]/40 bg-[#F0FDF4]'
                            : 'text-[#14181F] border-[#E2E5E9] bg-[#F8F9FA] hover:border-[#E3010B] hover:text-[#E3010B]'
                        }`}
                      >
                        <Camera className="w-4 h-4" />
                      </button>
                      {hasReceipt && (
                        <button
                          type="button"
                          onClick={() => handleDownloadExistingPdf(tx)}
                          title={t.receiptViewPdfBtn}
                          className="p-1.5 rounded-lg text-[#14181F] hover:text-[#E3010B] hover:bg-[#FDF2F2] cursor-pointer"
                        >
                          <FileDown className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(t.confirmDelete)) onDeleteTransaction(tx);
                        }}
                        title={t.deleteBtn}
                        className="p-1.5 rounded-lg text-[#E3010B] hover:bg-[#FEF2F2] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const SUB_TABS: KasseSubTab[] = subTabOrder?.length
    ? subTabOrder.includes('reports')
      ? subTabOrder
      : [...subTabOrder, 'reports']
    : ['all', 'tea_house', 'contribution_bank', 'contribution_cash', 'donation', 'expenses', 'reports'];

  const activeSubColor = subTabColors[`kasse:${subTab}`];
  const cardStyleFor = (key: KasseSubTab) => {
    const bg = subTabColors[`kasse:${key}`];
    if (!bg) return undefined;
    return { backgroundColor: bg, color: getSubTabTextColor(bg), borderColor: 'rgba(0,0,0,0.14)' };
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#E2E5E9]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#14181F]">
            {t.kasseTitle}
          </h1>
          <p className="text-sm text-[#525B68] mt-1">{t.kasseSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <YearSelector
            lang={lang}
            year={year}
            years={years}
            onChangeYear={onChangeYear}
            onAddYear={onAddYear}
            ariaLabel={t.fiscalYearLabel}
          />
          <select
            value={monthFilter === 'all' ? 'all' : String(monthFilter)}
            onChange={(e) =>
              setMonthFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
            }
            aria-label={t.allMonthsLabel}
            className="px-3 py-2 text-sm bg-white border border-[#E2E5E9] rounded-xl text-[#14181F]"
          >
            <option value="all">{t.allMonthsLabel}</option>
            {MONTH_KEYS.map((mk, idx) => (
              <option key={mk} value={idx + 1}>
                {t.monthsLong[mk]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Excel-style Sub-Kasa Register Tabs with Color Palette */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CFD5DE] pt-1">
        <div className="flex items-end gap-1.5 overflow-x-auto no-scrollbar max-w-full">
          {SUB_TABS.map((key) => {
            const active = subTab === key;
            const bg = subTabColors[`kasse:${key}`];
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
                        borderColor: active ? '#E3010B' : 'rgba(0,0,0,0.15)',
                        borderBottomColor: active ? bg : undefined,
                      }
                    : undefined
                }
                className={`rounded-t-xl border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? `px-4 py-2.5 text-sm font-bold -mb-[1px] ${
                        bg ? 'ring-2 ring-[#E3010B]/30' : 'bg-white text-[#E3010B] border-[#CFD5DE] border-b-white'
                      }`
                    : `px-3 py-2 text-xs font-medium ${
                        bg ? 'opacity-85 hover:opacity-100' : 'bg-[#E9EDF3] text-[#374151] border-[#CFD5DE] hover:bg-white/80'
                      }`
                }`}
              >
                {subLabels[key]}
              </button>
            );
          })}
        </div>

        {canEditColors && onChangeSubTabColor && (
          <div className="pb-1.5 shrink-0">
            <SubTabPaletteButton
              lang={lang}
              label={subLabels[subTab]}
              value={activeSubColor}
              onChange={(hex) => onChangeSubTabColor(`kasse:${subTab}`, hex)}
            />
          </div>
        )}
      </div>

      {/* Sub-Kasa KPI Strip (hidden on reports sub-tab for full focus) */}
      {subTab !== 'reports' && (
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() => setSubTab('tea_house')}
          style={cardStyleFor('tea_house')}
          className="min-w-0 text-start bg-white border border-[#E2E5E9] rounded-2xl p-3 sm:p-4 hover:border-[#E3010B]/50 cursor-pointer"
        >
          <p className="text-xs opacity-75 truncate">{subLabels.tea_house}</p>
          <p className="font-mono text-base sm:text-xl font-semibold mt-1 tabular-nums truncate">
            {formatCurrency(summary.teaNet, lang)}
          </p>
          <p className="text-[11px] opacity-75 mt-0.5 tabular-nums truncate">
            +{formatCurrency(summary.teaIn, lang)} / -{formatCurrency(summary.canteenOut, lang)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('contribution_bank')}
          style={cardStyleFor('contribution_bank')}
          className="min-w-0 text-start bg-white border border-[#E2E5E9] rounded-2xl p-3 sm:p-4 hover:border-[#15803D]/50 cursor-pointer"
        >
          <p className="text-xs opacity-75 truncate">{subLabels.contribution_bank}</p>
          <p className={`font-mono text-base sm:text-xl font-semibold mt-1 tabular-nums truncate ${subTabColors['kasse:contribution_bank'] ? '' : 'text-[#15803D]'}`}>
            +{formatCurrency(summary.beitragBank, lang)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('contribution_cash')}
          style={cardStyleFor('contribution_cash')}
          className="min-w-0 text-start bg-white border border-[#E2E5E9] rounded-2xl p-3 sm:p-4 hover:border-[#15803D]/50 cursor-pointer"
        >
          <p className="text-xs opacity-75 truncate">{subLabels.contribution_cash}</p>
          <p className={`font-mono text-base sm:text-xl font-semibold mt-1 tabular-nums truncate ${subTabColors['kasse:contribution_cash'] ? '' : 'text-[#15803D]'}`}>
            +{formatCurrency(summary.beitragBar, lang)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('donation')}
          style={cardStyleFor('donation')}
          className="min-w-0 text-start bg-white border border-[#E2E5E9] rounded-2xl p-3 sm:p-4 hover:border-[#15803D]/50 cursor-pointer"
        >
          <p className="text-xs opacity-75 truncate">{subLabels.donation}</p>
          <p className={`font-mono text-base sm:text-xl font-semibold mt-1 tabular-nums truncate ${subTabColors['kasse:donation'] ? '' : 'text-[#15803D]'}`}>
            +{formatCurrency(summary.spendeTotal, lang)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('all')}
          style={cardStyleFor('all')}
          className="min-w-0 text-start bg-white border border-[#E2E5E9] rounded-2xl p-3 sm:p-4 hover:border-[#14181F]/40 cursor-pointer col-span-2 lg:col-span-1"
        >
          <p className="text-xs opacity-75 truncate">{t.netBalanceLabel}</p>
          <p
            className={`font-mono text-base sm:text-xl font-semibold mt-1 tabular-nums truncate ${
              subTabColors['kasse:all'] ? '' : summary.net >= 0 ? 'text-[#14181F]' : 'text-[#B91C1C]'
            }`}
          >
            {formatCurrency(summary.net, lang)}
          </p>
          <p className="text-[11px] opacity-75 mt-0.5 tabular-nums truncate">
            +{formatCurrency(summary.totalIn, lang)} / -{formatCurrency(summary.totalOut, lang)}
          </p>
        </button>
      </div>
      )}

      {/* Sub-Tab Views */}
      {subTab === 'tea_house' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          {/* Tea House Income */}
          <section className="min-w-0 w-full bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-4 border-b border-[#E2E5E9]">
              <div>
                <h2 className="text-base font-semibold text-[#14181F]">{subLabels.tea_house} · {t.incomeTitle}</h2>
                <p className="text-xs text-[#15803D] font-mono tabular-nums">
                  +{formatCurrency(summary.teaIn, lang)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openAddModal('income', 'tea_house')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.addIncomeBtn}
              </button>
            </div>
            {renderIncomeTable(visibleIncomes)}
          </section>

          {/* Tea House Expense + Camera */}
          <section className="min-w-0 w-full bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-4 border-b border-[#E2E5E9]">
              <div>
                <h2 className="text-base font-semibold text-[#14181F]">{subLabels.tea_house} · {t.expenseTitle}</h2>
                <p className="text-xs text-[#B91C1C] font-mono tabular-nums">
                  -{formatCurrency(summary.canteenOut, lang)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickCameraClick('canteen_expense')}
                  title={t.receiptCameraBtn}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#14181F] bg-[#F8F9FA] border border-[#E2E5E9] hover:border-[#E3010B] hover:text-[#E3010B] rounded-xl cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span className="hidden sm:inline">{t.receiptCameraShort}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openAddModal('expense', 'canteen_expense')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                  {t.addExpenseBtn}
                </button>
              </div>
            </div>
            {renderExpenseTable(visibleExpenses)}
          </section>
        </div>
      )}

      {isSingleIncomeTab && (
        <section className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-[#E2E5E9]">
            <div>
              <h2 className="text-base font-semibold text-[#14181F]">{subLabels[subTab]}</h2>
              <p className="text-xs font-mono text-[#15803D] font-semibold tabular-nums mt-0.5">
                {t.totalIncomeLabel}: +{formatCurrency(singleIncomeSum, lang)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => openAddModal('income', singleIncomeDefaultCat)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Giriş
            </button>
          </div>
          {renderIncomeTable(visibleIncomes)}
        </section>
      )}

      {subTab === 'expenses' && (
        <section className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-[#E2E5E9]">
            <div>
              <h2 className="text-base font-semibold text-[#14181F]">{subLabels.expenses}</h2>
              <p className="text-xs font-mono text-[#B91C1C] font-semibold tabular-nums mt-0.5">
                {t.totalExpenseLabel}: -{formatCurrency(summary.totalOut, lang)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleQuickCameraClick('building_expense')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#14181F] bg-[#F8F9FA] border border-[#E2E5E9] hover:border-[#E3010B] hover:text-[#E3010B] rounded-xl cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>{t.receiptCameraBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => openAddModal('expense', 'building_expense')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
                {t.addExpenseBtn}
              </button>
            </div>
          </div>
          {renderExpenseTable(visibleExpenses)}
        </section>
      )}

      {subTab === 'all' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          {/* Income */}
          <section className="min-w-0 w-full bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-4 border-b border-[#E2E5E9]">
              <h2 className="text-base font-semibold text-[#14181F]">{t.incomeTitle}</h2>
              <button
                type="button"
                onClick={() => openAddModal('income')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.addIncomeBtn}
              </button>
            </div>
            {renderIncomeTable(visibleIncomes)}
          </section>

          {/* Expense */}
          <section className="min-w-0 w-full bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-4 border-b border-[#E2E5E9]">
              <h2 className="text-base font-semibold text-[#14181F]">{t.expenseTitle}</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickCameraClick('building_expense')}
                  title={t.receiptCameraBtn}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#14181F] bg-[#F8F9FA] border border-[#E2E5E9] hover:border-[#E3010B] hover:text-[#E3010B] rounded-xl whitespace-nowrap cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>{t.receiptCameraShort}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openAddModal('expense')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl whitespace-nowrap cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                  {t.addExpenseBtn}
                </button>
              </div>
            </div>
            {renderExpenseTable(visibleExpenses)}
          </section>
        </div>
      )}

      {subTab === 'reports' && (
        <ReportsPage
          t={t}
          lang={lang}
          year={year}
          years={years}
          onChangeYear={onChangeYear}
          onAddYear={onAddYear}
          members={members}
          yearPayments={yearPayments}
          transactions={transactions}
          receipts={receipts}
          publicConfig={publicConfig}
          privateConfig={privateConfig}
          preselectedMemberId={preselectedMemberId}
        />
      )}

      {/* Add Income / Expense Modal */}
      {modalType && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E5E9] rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E5E9]">
              <h2 className="text-base font-semibold text-[#14181F]">
                {modalType === 'income' ? t.addIncomeBtn : t.addExpenseBtn}
              </h2>
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#525B68] hover:bg-[#F1F3F6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">
                    {t.categoryLabel}
                  </label>
                  <select
                    value={category}
                    onChange={(e) => handleCategoryChange(e.target.value as TransactionCategory)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                  >
                    {(modalType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => (
                      <option key={c} value={c}>
                        {t.txCategories[c]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">
                    {t.dateLabel}
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F] tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">
                    {t.amountLabel} *
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    max="1000000"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F] font-mono tabular-nums"
                  />
                </div>
                <div>
                  <span className="block text-xs font-medium text-[#525B68] mb-1">
                    {t.paymentMethodLabel}
                  </span>
                  <div className="grid grid-cols-2 border border-[#E2E5E9] rounded-xl bg-[#F1F3F6] p-0.5">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cash')}
                      className={`py-2 text-xs font-semibold rounded-lg cursor-pointer ${
                        paymentMethod === 'cash' ? 'bg-white text-[#14181F] shadow-xs' : 'text-[#525B68]'
                      }`}
                    >
                      {t.cashTotalLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('bank')}
                      className={`py-2 text-xs font-semibold rounded-lg cursor-pointer ${
                        paymentMethod === 'bank' ? 'bg-white text-[#14181F] shadow-xs' : 'text-[#525B68]'
                      }`}
                    >
                      {t.bankTotalLabel}
                    </button>
                  </div>
                </div>
              </div>

              {modalType === 'income' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[#525B68] mb-1">
                      {t.memberOptionalLabel}
                    </label>
                    <select
                      value={memberId}
                      onChange={(e) => handleMemberSelect(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                    >
                      <option value="">—</option>
                      {sortedMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#525B68] mb-1">
                      {t.personNameLabel}
                    </label>
                    <input
                      type="text"
                      maxLength={140}
                      value={personName}
                      onChange={(e) => setPersonName(e.target.value)}
                      placeholder={t.donorPlaceholder}
                      className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                    />
                  </div>
                </>
              )}

              {modalType === 'expense' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[#525B68] mb-1">
                      {t.receiptNoLabel}
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      value={receiptNo}
                      onChange={(e) => setReceiptNo(e.target.value)}
                      placeholder="B-2026-001"
                      className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F] font-mono"
                    />
                  </div>
                  <div className="rounded-xl border border-[#E2E5E9] bg-[#F8F9FA] p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#14181F] flex items-center gap-1.5">
                        <Camera className="w-4 h-4 text-[#E3010B]" />
                        {lang === 'de'
                          ? 'Beleg / Quittung (vor oder nach dem Speichern)'
                          : lang === 'ar'
                          ? 'صورة الإيصال (قبل أو بعد الحفظ)'
                          : 'Makbuz Fotoğrafı (kayıttan önce veya sonra)'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCameraMode({ kind: 'draft' })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        {draftReceipt
                          ? lang === 'de'
                            ? 'Neu aufnehmen'
                            : lang === 'ar'
                            ? 'إعادة التصوير'
                            : 'Yeniden Çek'
                          : lang === 'de'
                          ? 'Kamera öffnen'
                          : lang === 'ar'
                          ? 'فتح الكاميرا'
                          : 'Kamera Aç / Yükle'}
                      </button>
                    </div>

                    {draftReceipt ? (
                      <div className="flex items-center gap-3 bg-white border border-[#15803D]/40 rounded-xl p-2">
                        <img
                          src={draftReceipt.dataUrl}
                          alt="Makbuz"
                          className="w-16 h-16 object-cover rounded-lg border border-[#E2E5E9] shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-[#15803D]">
                            {lang === 'de'
                              ? 'Belegfoto bereit — wird beim Speichern angehängt'
                              : lang === 'ar'
                              ? 'تم تجهيز الصورة — سيتم إرفاقها عند الحفظ'
                              : 'Makbuz hazır — Kaydet dediğinizde eklenecek'}
                          </p>
                          <p className="text-[11px] text-[#525B68] truncate">{draftReceipt.fileName}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDraftReceipt(null)}
                          title={t.deleteBtn}
                          className="p-1.5 rounded-lg text-[#E3010B] hover:bg-[#FEF2F2] cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#525B68]">
                        {lang === 'de'
                          ? 'Sie können den Beleg sofort fotografieren oder erst speichern und später über das Kamera-Symbol hinzufügen.'
                          : lang === 'ar'
                          ? 'يمكنك التصوير الآن قبل الحفظ أو لاحقاً من أيقونة الكاميرا بجانب المصروف.'
                          : 'İsterseniz şimdi kaydetmeden önce fotoğraf çekin, isterseniz kaydettikten sonra satırdaki kamera simgesinden ekleyin.'}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {t.descriptionLabel}
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {t.notesLabel}
                </label>
                <textarea
                  rows={2}
                  maxLength={800}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E5E9]">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  className="px-4 py-2 text-sm font-medium text-[#14181F] border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] cursor-pointer"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#E3010B] rounded-xl disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? t.savingBtn : t.saveBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Camera Receipt Scan -> PDF Modal (supports draft before save & saved rows after save) */}
      {cameraMode && (
        <ReceiptCameraModal
          t={t}
          lang={lang}
          transaction={cameraMode.kind === 'tx' ? cameraMode.tx : null}
          draftMode={cameraMode.kind !== 'tx'}
          existingImageUrl={
            cameraMode.kind === 'tx'
              ? receiptByTxId[cameraMode.tx.id]?.imageDataUrl
              : cameraMode.kind === 'draft'
              ? draftReceipt?.dataUrl
              : undefined
          }
          onClose={() => setCameraMode(null)}
          onSaveReceipt={async (dataUrl, fileName) => {
            if (cameraMode.kind === 'tx') {
              await onSaveReceipt(cameraMode.tx, dataUrl, fileName);
            } else if (cameraMode.kind === 'draft') {
              setDraftReceipt({ dataUrl, fileName });
            } else if (cameraMode.kind === 'quick') {
              openAddModal('expense', cameraMode.defaultCat, { dataUrl, fileName });
            }
          }}
        />
      )}
    </div>
  );
}
