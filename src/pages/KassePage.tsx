import { useMemo, useState } from 'react';
import {
  Camera,
  FileDown,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { ReceiptCameraModal } from '../components/ReceiptCameraModal';
import { YearSelector } from '../components/YearSelector';
import type { Translations } from '../i18n';
import { formatCurrency, formatDateDisplay, todayIso } from '../lib/format';
import { generateReceiptPdf } from '../lib/pdf';
import {
  type CashTransaction,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type Language,
  type Member,
  MONTH_KEYS,
  type PaymentMethod,
  type PrivateConfig,
  type PublicConfig,
  type ReceiptRecord,
  type TransactionCategory,
  type TransactionType,
} from '../types';

type KasseSubTab =
  | 'all'
  | 'tea_house'
  | 'contribution_bank'
  | 'contribution_cash'
  | 'donation'
  | 'expenses';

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
  ) => Promise<void>;
  onDeleteTransaction: (tx: CashTransaction) => Promise<void>;
  onSaveReceipt: (
    tx: CashTransaction,
    imageDataUrl: string,
    fileName: string,
  ) => Promise<void>;
}

const SUB_TAB_LABELS: Record<Language, Record<KasseSubTab, string>> = {
  tr: {
    all: 'Genel Özet',
    tea_house: 'Çay Ocağı',
    contribution_bank: 'Banka Aidatı',
    contribution_cash: 'Elden Aidat',
    donation: 'Bağış',
    expenses: 'Genel Çıkışlar',
  },
  de: {
    all: 'Übersicht',
    tea_house: 'Teehaus',
    contribution_bank: 'Beitrag Überweisung',
    contribution_cash: 'Beitrag Bar',
    donation: 'Spende',
    expenses: 'Ausgaben',
  },
  ar: {
    all: 'ملخص عام',
    tea_house: 'المقهى',
    contribution_bank: 'اشتراك بنكي',
    contribution_cash: 'اشتراك نقدي',
    donation: 'التبرعات',
    expenses: 'المصروفات',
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
}: KassePageProps) {
  const [subTab, setSubTab] = useState<KasseSubTab>('all');
  const [monthFilter, setMonthFilter] = useState<number | 'all'>('all');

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
  const [openCameraAfterSave, setOpenCameraAfterSave] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [cameraTx, setCameraTx] = useState<CashTransaction | null>(null);
  const [pickReceiptModalOpen, setPickReceiptModalOpen] = useState(false);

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
    autoCam = false,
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
    setOpenCameraAfterSave(autoCam);
  };

  const handleQuickCameraClick = (defaultExpenseCat: TransactionCategory) => {
    const candidates =
      defaultExpenseCat === 'canteen_expense'
        ? allExpenses.filter((x) => x.category === 'canteen_expense')
        : allExpenses;

    if (candidates.length === 0) {
      openAddModal('expense', defaultExpenseCat, true);
    } else {
      setPickReceiptModalOpen(true);
    }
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
    const shouldOpenCam = modalType === 'expense' && openCameraAfterSave;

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

    setSubmitting(true);
    try {
      await onAddTransaction(payload);
      setModalType(null);
      if (shouldOpenCam) {
        // After list refreshes, allow attaching receipt cleanly
        setPickReceiptModalOpen(true);
      }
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
                    className="p-1.5 rounded-lg text-[#525B68] hover:text-[#C81018] hover:bg-[#FDF2F2] cursor-pointer"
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
                        onClick={() => setCameraTx(tx)}
                        title={t.receiptCameraBtn}
                        className={`p-1.5 rounded-lg border cursor-pointer ${
                          hasReceipt
                            ? 'text-[#15803D] border-[#15803D]/40 bg-[#F0FDF4]'
                            : 'text-[#14181F] border-[#E2E5E9] bg-[#F8F9FA] hover:border-[#C81018] hover:text-[#C81018]'
                        }`}
                      >
                        <Camera className="w-4 h-4" />
                      </button>
                      {hasReceipt && (
                        <button
                          type="button"
                          onClick={() => handleDownloadExistingPdf(tx)}
                          title={t.receiptViewPdfBtn}
                          className="p-1.5 rounded-lg text-[#14181F] hover:text-[#C81018] hover:bg-[#FDF2F2] cursor-pointer"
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
                        className="p-1.5 rounded-lg text-[#525B68] hover:text-[#C81018] hover:bg-[#FDF2F2] cursor-pointer"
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

  const SUB_TABS: KasseSubTab[] = [
    'all',
    'tea_house',
    'contribution_bank',
    'contribution_cash',
    'donation',
    'expenses',
  ];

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

      {/* Excel-style Sub-Kasa Register Tabs */}
      <div className="flex items-end gap-1.5 overflow-x-auto no-scrollbar border-b border-[#CFD5DE] pt-1">
        {SUB_TABS.map((key) => {
          const active = subTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSubTab(key)}
              className={`rounded-t-xl border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'px-4 py-2.5 text-sm font-bold bg-white text-[#C81018] border-[#CFD5DE] border-b-white -mb-[1px]'
                  : 'px-3 py-2 text-xs font-medium bg-[#E9EDF3] text-[#374151] border-[#CFD5DE] hover:bg-white/80'
              }`}
            >
              {subLabels[key]}
            </button>
          );
        })}
      </div>

      {/* Sub-Kasa KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => setSubTab('tea_house')}
          className="text-start bg-white border border-[#E2E5E9] rounded-2xl p-4 hover:border-[#C81018]/50 cursor-pointer"
        >
          <p className="text-xs text-[#525B68]">{subLabels.tea_house}</p>
          <p className="font-mono text-xl font-semibold text-[#14181F] mt-1 tabular-nums">
            {formatCurrency(summary.teaNet, lang)}
          </p>
          <p className="text-[11px] text-[#525B68] mt-0.5 tabular-nums">
            +{formatCurrency(summary.teaIn, lang)} / -{formatCurrency(summary.canteenOut, lang)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('contribution_bank')}
          className="text-start bg-white border border-[#E2E5E9] rounded-2xl p-4 hover:border-[#15803D]/50 cursor-pointer"
        >
          <p className="text-xs text-[#525B68]">{subLabels.contribution_bank}</p>
          <p className="font-mono text-xl font-semibold text-[#15803D] mt-1 tabular-nums">
            +{formatCurrency(summary.beitragBank, lang)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('contribution_cash')}
          className="text-start bg-white border border-[#E2E5E9] rounded-2xl p-4 hover:border-[#15803D]/50 cursor-pointer"
        >
          <p className="text-xs text-[#525B68]">{subLabels.contribution_cash}</p>
          <p className="font-mono text-xl font-semibold text-[#15803D] mt-1 tabular-nums">
            +{formatCurrency(summary.beitragBar, lang)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('donation')}
          className="text-start bg-white border border-[#E2E5E9] rounded-2xl p-4 hover:border-[#15803D]/50 cursor-pointer"
        >
          <p className="text-xs text-[#525B68]">{subLabels.donation}</p>
          <p className="font-mono text-xl font-semibold text-[#15803D] mt-1 tabular-nums">
            +{formatCurrency(summary.spendeTotal, lang)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('all')}
          className="text-start bg-white border border-[#E2E5E9] rounded-2xl p-4 hover:border-[#14181F]/40 cursor-pointer col-span-2 lg:col-span-1"
        >
          <p className="text-xs text-[#525B68]">{t.netBalanceLabel}</p>
          <p
            className={`font-mono text-xl font-semibold mt-1 tabular-nums ${
              summary.net >= 0 ? 'text-[#14181F]' : 'text-[#B91C1C]'
            }`}
          >
            {formatCurrency(summary.net, lang)}
          </p>
          <p className="text-[11px] text-[#525B68] mt-0.5 tabular-nums">
            +{formatCurrency(summary.totalIn, lang)} / -{formatCurrency(summary.totalOut, lang)}
          </p>
        </button>
      </div>

      {/* Sub-Tab Views */}
      {subTab === 'tea_house' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          {/* Tea House Income */}
          <section className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E2E5E9]">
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
          <section className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-[#E2E5E9]">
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
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#14181F] bg-[#F8F9FA] border border-[#E2E5E9] hover:border-[#C81018] hover:text-[#C81018] rounded-xl cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span className="hidden sm:inline">{t.receiptCameraShort}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openAddModal('expense', 'canteen_expense')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#C81018] hover:bg-[#A10D13] rounded-xl cursor-pointer"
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
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#14181F] bg-[#F8F9FA] border border-[#E2E5E9] hover:border-[#C81018] hover:text-[#C81018] rounded-xl cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>{t.receiptCameraBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => openAddModal('expense', 'building_expense')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#C81018] hover:bg-[#A10D13] rounded-xl cursor-pointer"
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
          <section className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E2E5E9]">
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
          <section className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-[#E2E5E9]">
              <h2 className="text-base font-semibold text-[#14181F]">{t.expenseTitle}</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickCameraClick('building_expense')}
                  title={t.receiptCameraBtn}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#14181F] bg-[#F8F9FA] border border-[#E2E5E9] hover:border-[#C81018] hover:text-[#C81018] rounded-xl whitespace-nowrap cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>{t.receiptCameraShort}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openAddModal('expense')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#C81018] hover:bg-[#A10D13] rounded-xl whitespace-nowrap cursor-pointer"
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

      {/* Pick Expense for Camera Modal */}
      {pickReceiptModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E5E9] rounded-2xl w-full max-w-md max-h-[85vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E5E9]">
              <h3 className="text-sm font-bold text-[#14181F] flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#C81018]" />
                {t.receiptCameraBtn}
              </h3>
              <button
                type="button"
                onClick={() => setPickReceiptModalOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#525B68] hover:bg-[#F1F3F6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setPickReceiptModalOpen(false);
                  openAddModal(
                    'expense',
                    subTab === 'tea_house' ? 'canteen_expense' : 'building_expense',
                    true,
                  );
                }}
                className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-[#C81018] hover:bg-[#A10D13] rounded-xl cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                {lang === 'de' ? 'Neue Ausgabe + Kamera' : 'Yeni Çıkış Ekle & Kamera Aç'}
              </button>
              <div className="pt-2 divide-y divide-[#E2E5E9]">
                {allExpenses.slice(0, 15).map((tx) => (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => {
                      setPickReceiptModalOpen(false);
                      setCameraTx(tx);
                    }}
                    className="w-full py-2.5 px-2 flex items-center justify-between gap-2 text-start hover:bg-[#F8F9FA] rounded-lg cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#14181F] truncate">
                        {t.txCategories[tx.category]} {tx.description ? `· ${tx.description}` : ''}
                      </p>
                      <p className="text-[11px] text-[#525B68] font-mono tabular-nums">
                        {formatDateDisplay(tx.date, lang)} · -{formatCurrency(tx.amount, lang)}
                      </p>
                    </div>
                    <Camera
                      className={`w-4 h-4 shrink-0 ${
                        receiptByTxId[tx.id] ? 'text-[#15803D]' : 'text-[#C81018]'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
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
                  <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#FDF2F2] border border-[#C81018]/25 text-xs font-medium text-[#14181F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={openCameraAfterSave}
                      onChange={(e) => setOpenCameraAfterSave(e.target.checked)}
                      className="w-4 h-4 accent-[#C81018]"
                    />
                    <Camera className="w-4 h-4 text-[#C81018] shrink-0" />
                    <span>
                      {lang === 'de'
                        ? 'Nach dem Speichern direkt Kamera für Beleg-PDF öffnen'
                        : lang === 'ar'
                        ? 'فتح الكاميرا مباشرة بعد الحفظ لتصوير الإيصال بصيغة PDF'
                        : 'Kaydettikten sonra kamera ile makbuz PDF çek'}
                    </span>
                  </label>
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
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#C81018] rounded-xl disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? t.savingBtn : t.saveBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Camera Receipt Scan -> PDF Modal */}
      {cameraTx && (
        <ReceiptCameraModal
          t={t}
          lang={lang}
          transaction={cameraTx}
          existingImageUrl={receiptByTxId[cameraTx.id]?.imageDataUrl}
          onClose={() => setCameraTx(null)}
          onSaveReceipt={(dataUrl, fileName) => onSaveReceipt(cameraTx, dataUrl, fileName)}
        />
      )}
    </div>
  );
}
