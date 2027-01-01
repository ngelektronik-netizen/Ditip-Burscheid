import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  FileDown,
  FileText,
  Minus,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { KasseStatsPanel } from '../components/KasseStatsPanel';
import { ReceiptCameraModal } from '../components/ReceiptCameraModal';
import { getSubTabTextColor, SubTabPaletteButton } from '../components/SubTabPaletteButton';
import { YearSelector } from '../components/YearSelector';
import type { Translations } from '../i18n';
import {
  belongsToLedgerScope,
  buildUnifiedYearTransactions,
  formatLedgerNotesDisplay,
  isIncludedInFinanzamt,
  isSyntheticDuesTx,
  type LedgerScope,
  tagNotesWithLedger,
} from '../lib/finance';
import { formatCurrency, formatDateDisplay, todayIso } from '../lib/format';
import { DEFAULT_KASSE_SUB_ORDER, mergeOrderWithDefaults } from '../lib/order';
import {
  generateFinanzamtMonthlyPdf,
  generateKasseCustomPdf,
  generateReceiptPdf,
  isTeaHouseCategory,
  type KasseCustomPdfMode,
} from '../lib/pdf';
import {
  type CashTransaction,
  EXPENSE_CATEGORIES,
  getDefaultAccountCode,
  getKontenklasseCode,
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
  resolveKontenInfo,
  SKR_ACCOUNTS,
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
  onSaveCertificateReceipt?: (payload: {
    memberId: string;
    memberNo?: string;
    memberName: string;
    certKind: 'beitrag' | 'spende' | 'sachspende' | 'alle';
    year: number;
    issueDate: string;
    amount: number;
    pdfDataUrl: string;
    fileName: string;
  }) => Promise<boolean>;
  onDeleteReceipt?: (receipt: ReceiptRecord) => Promise<void>;
  canManageReceipts?: boolean;
  subTabOrder?: KasseSubTab[];
  yearPayments?: Record<string, MemberYearPayment>;
  initialSubTab?: KasseSubTab;
  subTabTrigger?: number;
  preselectedMemberId?: string | null;
  subTabColors?: Record<string, string>;
  onChangeSubTabColor?: (key: string, color: string | null) => void;
  canUndoSubTabColor?: boolean;
  onUndoSubTabColor?: () => void;
  canEditColors?: boolean;
  restrictedSummaryOnly?: boolean;
  currentUserKey?: string | null;
  ledgerScope?: LedgerScope;
}

function getTeaOptionsStorageKey(scope: LedgerScope): string {
  return scope === 'finanz' ? 'ditib_bar_options_v1' : 'ditib_tea_options_v1';
}

function getDefaultTeaOptions(scope: LedgerScope): string[] {
  return scope === 'finanz'
    ? ['Bar Einkomme', 'Getränke', 'Speisen']
    : ['Çay Ocağı', 'Lahmacun'];
}

function loadTeaOptions(scope: LedgerScope): string[] {
  const defaults = getDefaultTeaOptions(scope);
  try {
    const raw = localStorage.getItem(getTeaOptionsStorageKey(scope));
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        const cleaned = parsed
          .map((x) => String(x || '').trim())
          .filter(Boolean);
        if (cleaned.length > 0) return Array.from(new Set([...defaults, ...cleaned]));
      }
    }
  } catch {
    // ignore storage errors
  }
  return [...defaults];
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
    finanzamt: 'Finanzamt',
    stats: 'İstatistik',
  },
  de: {
    all: 'Übersicht',
    tea_house: 'Teestube',
    contribution_bank: 'Beitrag Überweisung',
    contribution_cash: 'Beitrag Bar',
    donation: 'Spende',
    expenses: 'Ausgaben',
    reports: 'Steuer / PDF',
    finanzamt: 'Finanzamt',
    stats: 'Statistik',
  },
  ar: {
    all: 'ملخص عام',
    tea_house: 'المقهى',
    contribution_bank: 'اشتراك بنكي',
    contribution_cash: 'اشتراك نقدي',
    donation: 'التبرعات',
    expenses: 'المصروفات',
    reports: 'الضرائب / PDF',
    finanzamt: 'مكتب الضرائب',
    stats: 'الإحصائيات',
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
  onSaveCertificateReceipt,
  onDeleteReceipt,
  canManageReceipts = false,
  subTabOrder,
  yearPayments = {},
  initialSubTab,
  subTabTrigger,
  preselectedMemberId = null,
  subTabColors = {},
  onChangeSubTabColor,
  canUndoSubTabColor = false,
  onUndoSubTabColor,
  canEditColors = false,
  restrictedSummaryOnly = false,
  currentUserKey = null,
  ledgerScope = 'kasse',
}: KassePageProps) {
  const isFinanz = ledgerScope === 'finanz';
  const [subTab, setSubTab] = useState<KasseSubTab>(() => {
    const start = initialSubTab || 'all';
    if (!isFinanz && (start === 'reports' || start === 'finanzamt')) return 'all';
    return start;
  });
  const [monthFilter, setMonthFilter] = useState<number | 'all'>('all');
  const [incomeMemberFilter, setIncomeMemberFilter] = useState<string>('all');
  const [incomeDateFilter, setIncomeDateFilter] = useState<string>('all');
  const [incomeAmountFilter, setIncomeAmountFilter] = useState<string>('all');
  const [incomeSortBy, setIncomeSortBy] = useState<
    'date_desc' | 'date_asc' | 'name_asc' | 'name_desc' | 'amount_desc' | 'amount_asc'
  >('date_desc');
  const [printOpen, setPrintOpen] = useState(false);
  const printMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isFinanz && (subTab === 'reports' || subTab === 'finanzamt')) {
      setSubTab('all');
    }
  }, [isFinanz, subTab]);

  useEffect(() => {
    setIncomeMemberFilter('all');
    setIncomeDateFilter('all');
    setIncomeAmountFilter('all');
  }, [subTab]);

  useEffect(() => {
    if (!printOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (printMenuRef.current && !printMenuRef.current.contains(e.target as Node)) {
        setPrintOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [printOpen]);

  useEffect(() => {
    if (subTabTrigger && initialSubTab) {
      if (!isFinanz && (initialSubTab === 'reports' || initialSubTab === 'finanzamt')) {
        setSubTab('all');
      } else {
        setSubTab(initialSubTab);
      }
    }
  }, [subTabTrigger, initialSubTab, isFinanz]);

  const [modalType, setModalType] = useState<TransactionType | null>(null);
  const [category, setCategory] = useState<TransactionCategory>('tea_house');
  const [date, setDate] = useState(todayIso());
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [accountCode, setAccountCode] = useState<string>('2000');
  const [description, setDescription] = useState('');
  const [personName, setPersonName] = useState('');
  const [memberId, setMemberId] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptNo, setReceiptNo] = useState('');
  const [draftReceipt, setDraftReceipt] = useState<{ dataUrl: string; fileName: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [teaOptions, setTeaOptions] = useState<string[]>(() => loadTeaOptions(ledgerScope));
  const [newTeaOption, setNewTeaOption] = useState('');
  const [finanzamtKlasseFilter, setFinanzamtKlasseFilter] = useState<string>('all');
  const [pendingDeleteTx, setPendingDeleteTx] = useState<CashTransaction | null>(null);
  const [deletingTx, setDeletingTx] = useState(false);

  const handleAddTeaOption = () => {
    const clean = newTeaOption.trim().slice(0, 60);
    if (!clean) return;
    if (!teaOptions.some((o) => o.toLocaleLowerCase('tr') === clean.toLocaleLowerCase('tr'))) {
      const next = [...teaOptions, clean];
      setTeaOptions(next);
      try {
        localStorage.setItem(getTeaOptionsStorageKey(ledgerScope), JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
    }
    setDescription(clean);
    setNewTeaOption('');
  };

  const handleConfirmDeleteTx = async () => {
    if (!pendingDeleteTx || deletingTx) return;
    setDeletingTx(true);
    try {
      await onDeleteTransaction(pendingDeleteTx);
      setPendingDeleteTx(null);
    } finally {
      setDeletingTx(false);
    }
  };

  const [cameraMode, setCameraMode] = useState<
    | { kind: 'tx'; tx: CashTransaction }
    | { kind: 'draft' }
    | { kind: 'quick'; defaultCat: TransactionCategory }
    | null
  >(null);

  const subLabels = useMemo(
    () =>
      isFinanz
        ? { ...SUB_TAB_LABELS[lang], tea_house: 'Bar Einkomme' }
        : SUB_TAB_LABELS[lang],
    [isFinanz, lang],
  );

  const receiptByTxId = useMemo(() => {
    const map: Record<string, ReceiptRecord> = {};
    receipts.forEach((r) => {
      map[r.transactionId] = r;
    });
    return map;
  }, [receipts]);

  const scopedTransactions = useMemo(
    () => transactions.filter((tx) => belongsToLedgerScope(tx, ledgerScope)),
    [transactions, ledgerScope],
  );

  const unifiedYearTxs = useMemo(
    () =>
      buildUnifiedYearTransactions(
        year,
        scopedTransactions,
        members,
        yearPayments,
      ),
    [year, scopedTransactions, members, yearPayments],
  );

  const periodTxs = useMemo(() => {
    return unifiedYearTxs
      .filter((tx) => (monthFilter === 'all' ? true : tx.month === monthFilter))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [unifiedYearTxs, monthFilter]);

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
    setAccountCode(getDefaultAccountCode(cat));
    setDescription(isTeaHouseCategory(cat) ? (teaOptions[0] || (isFinanz ? 'Bar Einkomme' : 'Çay Ocağı')) : '');
    setPersonName('');
    setMemberId('');
    setNotes('');
    setReceiptNo('');
    setDraftReceipt(initialReceipt || null);
    setNewTeaOption('');
  };

  const handleQuickCameraClick = (defaultExpenseCat: TransactionCategory) => {
    setCameraMode({ kind: 'quick', defaultCat: defaultExpenseCat });
  };

  const handleCategoryChange = (val: TransactionCategory) => {
    setCategory(val);
    setAccountCode(getDefaultAccountCode(val));
    if (val === 'contribution_bank') setPaymentMethod('bank');
    if (val === 'contribution_cash' || val === 'tea_house') setPaymentMethod('cash');
    if (isTeaHouseCategory(val)) {
      setMemberId('');
      setPersonName('');
      if (!description.trim() || !teaOptions.includes(description)) {
        setDescription(teaOptions[0] || (isFinanz ? 'Bar Einkomme' : 'Çay Ocağı'));
      }
    }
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
    const isTea = isTeaHouseCategory(category);
    const payload: Omit<CashTransaction, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'> = {
      type: modalType,
      category,
      date,
      year: txYear,
      month: txMonth,
      amount: Math.round(amt * 100) / 100,
      paymentMethod,
      description: description.trim() || (isTea ? teaOptions[0] || (isFinanz ? 'Bar Einkomme' : 'Çay Ocağı') : ''),
      personName: isTea ? '' : personName.trim(),
      memberId: isTea ? undefined : memberId || undefined,
      notes: tagNotesWithLedger(notes.trim(), ledgerScope),
      receiptNo: receiptNo.trim(),
      accountCode:
        isTea && !isFinanz
          ? undefined
          : resolveKontenInfo(category, accountCode || getDefaultAccountCode(category)).sachkonto,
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

  const singleIncomeBaseList = useMemo(() => {
    if (!isSingleIncomeTab) return [];
    return visibleIncomes;
  }, [isSingleIncomeTab, visibleIncomes]);

  const singleIncomeFilterOptions = useMemo(() => {
    const names = Array.from(
      new Set(
        singleIncomeBaseList
          .map((tx) => (tx.personName || '').trim())
          .filter(Boolean),
      ),
    ).sort((a, b) => a.localeCompare(b, 'tr', { sensitivity: 'base' }));
    const amounts = Array.from(
      new Set(singleIncomeBaseList.map((tx) => Number(tx.amount.toFixed(2)))),
    ).sort((a, b) => a - b);
    const dates = Array.from(new Set(singleIncomeBaseList.map((tx) => tx.date))).sort((a, b) =>
      b.localeCompare(a),
    );
    return { names, amounts, dates };
  }, [singleIncomeBaseList]);

  const filteredSingleIncomes = useMemo(() => {
    if (!isSingleIncomeTab) return visibleIncomes;
    const todayStr = todayIso();
    const todayMs = new Date(`${todayStr}T00:00:00`).getTime();
    return singleIncomeBaseList
      .filter((tx) => {
        if (incomeMemberFilter === 'all') return true;
        return (tx.personName || '').trim() === incomeMemberFilter;
      })
      .filter((tx) => {
        if (incomeDateFilter === 'all') return true;
        if (incomeDateFilter === 'today') return tx.date === todayStr;
        if (incomeDateFilter === 'last7') {
          const dMs = new Date(`${tx.date}T00:00:00`).getTime();
          return todayMs - dMs <= 7 * 86400000 && dMs <= todayMs;
        }
        if (incomeDateFilter === 'last30') {
          const dMs = new Date(`${tx.date}T00:00:00`).getTime();
          return todayMs - dMs <= 30 * 86400000 && dMs <= todayMs;
        }
        return tx.date === incomeDateFilter;
      })
      .filter((tx) => {
        if (incomeAmountFilter === 'all') return true;
        if (incomeAmountFilter === 'lt25') return tx.amount < 25;
        if (incomeAmountFilter === '25to100') return tx.amount >= 25 && tx.amount <= 100;
        if (incomeAmountFilter === 'gt100') return tx.amount > 100;
        return Number(tx.amount.toFixed(2)) === Number(incomeAmountFilter);
      })
      .sort((a, b) => {
        if (incomeSortBy === 'date_asc') return a.date.localeCompare(b.date);
        if (incomeSortBy === 'name_asc') {
          return (a.personName || '').localeCompare(b.personName || '', 'tr', { sensitivity: 'base' });
        }
        if (incomeSortBy === 'name_desc') {
          return (b.personName || '').localeCompare(a.personName || '', 'tr', { sensitivity: 'base' });
        }
        if (incomeSortBy === 'amount_desc') return b.amount - a.amount;
        if (incomeSortBy === 'amount_asc') return a.amount - b.amount;
        return b.date.localeCompare(a.date);
      });
  }, [
    isSingleIncomeTab,
    visibleIncomes,
    singleIncomeBaseList,
    incomeMemberFilter,
    incomeDateFilter,
    incomeAmountFilter,
    incomeSortBy,
  ]);

  const singleIncomeSum = isSingleIncomeTab
    ? filteredSingleIncomes.reduce((s, x) => s + x.amount, 0)
    : 0;
  const hasSingleIncomeFilters =
    incomeMemberFilter !== 'all' ||
    incomeDateFilter !== 'all' ||
    incomeAmountFilter !== 'all' ||
    incomeSortBy !== 'date_desc';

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
            {list.map((tx) => {
              const isAutoDues = isSyntheticDuesTx(tx);
              return (
                <tr key={tx.id} className="hover:bg-[#F8F9FA]">
                  <td
                    className="py-2.5 px-4 font-mono text-xs text-[#525B68] whitespace-nowrap tabular-nums"
                    dir="ltr"
                  >
                    {formatDateDisplay(tx.date, lang)}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#14181F]">
                      <span>
                        {isFinanz && isTeaHouseCategory(tx.category)
                          ? 'Bar Einkomme'
                          : t.txCategories[tx.category]}
                        {tx.personName ? ` · ${tx.personName}` : ''}
                      </span>
                      {isAutoDues && (
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-[#EFF6FF] text-[#0B2D59] border border-[#BFDBFE] rounded">
                          {lang === 'de' ? 'Mitgliederliste' : 'Aidat Takibi'}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#525B68]">
                      {tx.paymentMethod === 'cash' ? t.payCash : t.payBank}
                      {tx.description ? ` · ${tx.description}` : ''}
                      {formatLedgerNotesDisplay(tx.notes) ? ` · ${formatLedgerNotesDisplay(tx.notes)}` : ''}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-end font-mono font-semibold text-[#15803D] whitespace-nowrap tabular-nums">
                    +{formatCurrency(tx.amount, lang)}
                  </td>
                  <td className="py-2.5 px-3 text-end">
                    {isAutoDues ? (
                      <span
                        title={
                          lang === 'de'
                            ? 'Wird in der Mitgliederliste verwaltet'
                            : 'Üye Aidat Takibinden otomatik yansır'
                        }
                        className="text-[10px] font-medium text-[#525B68]"
                      >
                        —
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPendingDeleteTx(tx)}
                        title={t.deleteBtn}
                        aria-label={t.deleteBtn}
                        className="p-1.5 rounded-lg text-[#E3010B] hover:bg-[#FEF2F2] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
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
                      {isFinanz && isTeaHouseCategory(tx.category)
                        ? 'Bar Einkomme'
                        : t.txCategories[tx.category]}
                      {tx.receiptNo ? ` · #${tx.receiptNo}` : ''}
                    </div>
                    <div className="text-xs text-[#525B68]">
                      {tx.paymentMethod === 'cash' ? t.payCash : t.payBank}
                      {tx.description ? ` · ${tx.description}` : ''}
                      {formatLedgerNotesDisplay(tx.notes) ? ` · ${formatLedgerNotesDisplay(tx.notes)}` : ''}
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
                        onClick={() => setPendingDeleteTx(tx)}
                        title={t.deleteBtn}
                        aria-label={t.deleteBtn}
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

  const SUB_TABS: KasseSubTab[] = useMemo(() => {
    const ordered = mergeOrderWithDefaults(subTabOrder, DEFAULT_KASSE_SUB_ORDER);
    if (!isFinanz) {
      return ordered.filter((k) => k !== 'reports' && k !== 'finanzamt');
    }
    return ordered;
  }, [subTabOrder, isFinanz]);

  const finanzamtSummary = useMemo(() => {
    const included = unifiedYearTxs.filter((tx) => isIncludedInFinanzamt(tx));
    const autoDuesCount = included.filter((tx) => isSyntheticDuesTx(tx)).length;
    const months = MONTH_KEYS.map((mk, idx) => {
      const mNum = idx + 1;
      const mTxs = included.filter((tx) => tx.month === mNum);
      const income = mTxs.filter((tx) => tx.type === 'income').reduce((s, x) => s + x.amount, 0);
      const expense = mTxs.filter((tx) => tx.type === 'expense').reduce((s, x) => s + x.amount, 0);
      return { mk, mNum, count: mTxs.length, income, expense, net: income - expense };
    });
    const skrRows = SKR_ACCOUNTS.map((acc) => {
      const aTxs = included.filter(
        (tx) => getKontenklasseCode(tx.accountCode, tx.category) === acc.code,
      );
      const income = aTxs.filter((tx) => tx.type === 'income').reduce((s, x) => s + x.amount, 0);
      const expense = aTxs.filter((tx) => tx.type === 'expense').reduce((s, x) => s + x.amount, 0);
      return { ...acc, count: aTxs.length, income, expense, net: income - expense };
    });

    // Group member dues by member so each member appears ONCE with their annual total
    type GroupedEntry = {
      id: string;
      date: string;
      kontenklasse: string;
      kontenklasseRange: string;
      sachkonto: string;
      kostenartLabel: string;
      kostengruppeLabel: string;
      kostenkategorieLabel: string;
      type: TransactionType;
      personLabel: string;
      amount: number;
      monthCount?: number;
    };
    const memberDuesMap = new Map<
      string,
      {
        memberKey: string;
        personName: string;
        latestDate: string;
        amount: number;
        count: number;
        hasCash: boolean;
        hasBank: boolean;
      }
    >();
    const otherRows: GroupedEntry[] = [];

    for (const tx of included) {
      if (
        tx.type === 'income' &&
        (tx.category === 'contribution_cash' || tx.category === 'contribution_bank')
      ) {
        const key =
          tx.memberId ||
          (tx.personName || '').trim().toLocaleLowerCase('tr') ||
          tx.id;
        const cur = memberDuesMap.get(key);
        if (cur) {
          cur.amount += tx.amount;
          cur.count += 1;
          if (tx.date > cur.latestDate) cur.latestDate = tx.date;
          if (tx.paymentMethod === 'bank') cur.hasBank = true;
          else cur.hasCash = true;
        } else {
          memberDuesMap.set(key, {
            memberKey: key,
            personName: tx.personName || (lang === 'de' ? 'Mitglied' : 'Üye'),
            latestDate: tx.date,
            amount: tx.amount,
            count: 1,
            hasCash: tx.paymentMethod !== 'bank',
            hasBank: tx.paymentMethod === 'bank',
          });
        }
      } else {
        const info = resolveKontenInfo(tx.category, tx.accountCode);
        otherRows.push({
          id: tx.id,
          date: tx.date,
          kontenklasse: info.kontenklasse,
          kontenklasseRange: info.kontenklasseRange,
          sachkonto: info.sachkonto,
          kostenartLabel: lang === 'de' ? info.kostenartDe : info.kostenartTr,
          kostengruppeLabel: lang === 'de' ? info.kostengruppeDe : info.kostengruppeTr,
          kostenkategorieLabel: lang === 'de' ? info.kostenkategorieDe : info.kostenkategorieTr,
          type: tx.type,
          personLabel:
            [tx.personName, tx.description, formatLedgerNotesDisplay(tx.notes)]
              .filter(Boolean)
              .join(' · ') || '—',
          amount: tx.amount,
        });
      }
    }

    const groupedDuesRows: GroupedEntry[] = Array.from(memberDuesMap.values())
      .sort((a, b) => a.personName.localeCompare(b.personName, 'tr', { sensitivity: 'base' }))
      .map((g) => {
        const info = resolveKontenInfo(g.hasBank && !g.hasCash ? 'contribution_bank' : 'contribution_cash');
        return {
          id: `grp_dues_${g.memberKey}`,
          date: g.latestDate,
          kontenklasse: info.kontenklasse,
          kontenklasseRange: info.kontenklasseRange,
          sachkonto: g.hasBank && g.hasCash ? '2110/2120' : info.sachkonto,
          kostenartLabel:
            g.hasBank && g.hasCash
              ? lang === 'de'
                ? 'Mitgliedsbeitrag (Bar/Bank)'
                : 'Üye Aidatı (Elden/Banka)'
              : lang === 'de'
              ? info.kostenartDe
              : info.kostenartTr,
          kostengruppeLabel: lang === 'de' ? info.kostengruppeDe : info.kostengruppeTr,
          kostenkategorieLabel: lang === 'de' ? info.kostenkategorieDe : info.kostenkategorieTr,
          type: 'income',
          personLabel:
            lang === 'de'
              ? `${g.personName} · ${g.count} Monat(e) Gesamt`
              : `${g.personName} · ${g.count} ay toplam aidat`,
          amount: Math.round(g.amount * 100) / 100,
          monthCount: g.count,
        };
      });

    otherRows.sort((a, b) => b.date.localeCompare(a.date));
    const displayRows = [...groupedDuesRows, ...otherRows];

    const totalIn = months.reduce((s, m) => s + m.income, 0);
    const totalOut = months.reduce((s, m) => s + m.expense, 0);
    return {
      entries: included,
      displayRows,
      autoDuesCount,
      months,
      skrRows,
      count: included.length,
      totalIn,
      totalOut,
      net: totalIn - totalOut,
    };
  }, [unifiedYearTxs, lang]);

  const filteredFinanzamtRows = useMemo(() => {
    if (finanzamtKlasseFilter === 'all') return finanzamtSummary.displayRows;
    return finanzamtSummary.displayRows.filter(
      (r) => r.kontenklasse === finanzamtKlasseFilter,
    );
  }, [finanzamtSummary.displayRows, finanzamtKlasseFilter]);

  const handlePrintKasse = async (mode: KasseCustomPdfMode) => {
    setPrintOpen(false);
    await generateKasseCustomPdf(year, unifiedYearTxs, mode, publicConfig, privateConfig);
  };

  const getSubColor = (key: KasseSubTab) =>
    subTabColors[`${ledgerScope}:${key}`] ?? (isFinanz ? subTabColors[`kasse:${key}`] : undefined);
  const activeSubColor = getSubColor(subTab);
  const cardStyleFor = (key: KasseSubTab) => {
    const bg = getSubColor(key);
    if (!bg) return undefined;
    return { backgroundColor: bg, color: getSubTabTextColor(bg), borderColor: 'rgba(0,0,0,0.14)' };
  };

  if (restrictedSummaryOnly) {
    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#E2E5E9]">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#14181F]">
              {isFinanz ? 'Finanz' : t.kasseTitle}
            </h1>
            <p className="text-sm text-[#525B68] mt-1">
              {lang === 'de'
                ? 'Eingeschränkte Ansicht (Vorstand): Nur Gesamtübersicht.'
                : lang === 'ar'
                ? 'عرض محدود للإدارة: الملخص العام فقط.'
                : 'Yönetici Görünümü: Yalnızca genel özet toplamları görüntülenir.'}
            </p>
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

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3">
          <div style={cardStyleFor('tea_house')} className="min-w-0 bg-white border border-[#E2E5E9] rounded-2xl p-4">
            <p className="text-xs opacity-75 truncate">{subLabels.tea_house}</p>
            <p className="font-mono text-lg sm:text-xl font-semibold mt-1 tabular-nums truncate">
              {formatCurrency(summary.teaNet, lang)}
            </p>
            <p className="text-[11px] opacity-75 mt-0.5 tabular-nums truncate">
              +{formatCurrency(summary.teaIn, lang)} / -{formatCurrency(summary.canteenOut, lang)}
            </p>
          </div>
          <div style={cardStyleFor('contribution_bank')} className="min-w-0 bg-white border border-[#E2E5E9] rounded-2xl p-4">
            <p className="text-xs opacity-75 truncate">{subLabels.contribution_bank}</p>
            <p className="font-mono text-lg sm:text-xl font-semibold mt-1 tabular-nums truncate text-[#15803D]">
              +{formatCurrency(summary.beitragBank, lang)}
            </p>
          </div>
          <div style={cardStyleFor('contribution_cash')} className="min-w-0 bg-white border border-[#E2E5E9] rounded-2xl p-4">
            <p className="text-xs opacity-75 truncate">{subLabels.contribution_cash}</p>
            <p className="font-mono text-lg sm:text-xl font-semibold mt-1 tabular-nums truncate text-[#15803D]">
              +{formatCurrency(summary.beitragBar, lang)}
            </p>
          </div>
          <div style={cardStyleFor('donation')} className="min-w-0 bg-white border border-[#E2E5E9] rounded-2xl p-4">
            <p className="text-xs opacity-75 truncate">{subLabels.donation}</p>
            <p className="font-mono text-lg sm:text-xl font-semibold mt-1 tabular-nums truncate text-[#15803D]">
              +{formatCurrency(summary.spendeTotal, lang)}
            </p>
          </div>
          <div style={cardStyleFor('all')} className="min-w-0 bg-white border border-[#E2E5E9] rounded-2xl p-4 col-span-2 lg:col-span-1">
            <p className="text-xs opacity-75 truncate">{t.netBalanceLabel}</p>
            <p
              className={`font-mono text-lg sm:text-xl font-semibold mt-1 tabular-nums truncate ${
                summary.net >= 0 ? 'text-[#14181F]' : 'text-[#B91C1C]'
              }`}
            >
              {formatCurrency(summary.net, lang)}
            </p>
            <p className="text-[11px] opacity-75 mt-0.5 tabular-nums truncate">
              +{formatCurrency(summary.totalIn, lang)} / -{formatCurrency(summary.totalOut, lang)}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#E2E5E9]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#14181F]">
            {isFinanz ? 'Finanz' : t.kasseTitle}
          </h1>
          <p className="text-sm text-[#525B68] mt-1">
            {isFinanz
              ? lang === 'de'
                ? 'Alle hier eingetragenen Einnahmen und Ausgaben fließen in die Finanzamt-Steuererklärung ein (Kasse bleibt separat).'
                : 'Buraya girilen tüm gelir ve giderler Finanzamt / Steuererklärung raporuna dahil edilir (Kasa hariç tutulur).'
              : t.kasseSubtitle}
          </p>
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
            const bg = getSubColor(key);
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

        <div className="flex items-center gap-2 pb-1.5 shrink-0">
          <div ref={printMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setPrintOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#14181F] bg-white border border-[#E2E5E9] hover:border-[#14181F] hover:bg-[#F8F9FA] rounded-xl whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-[#0B2D59]" />
              <span>Drucken</span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>
            {printOpen && (
              <div className="absolute end-0 mt-1.5 w-52 bg-white border border-[#E2E5E9] rounded-xl shadow-lg py-1.5 z-40">
                {(
                  [
                    {
                      mode: 'tea_house',
                      tr: isFinanz ? 'Bar Einkomme (Giriş / Çıkış)' : 'Çay Ocağı (Giriş / Çıkış)',
                      de: isFinanz ? 'Bar Einkomme Liste' : 'Teestube-Liste',
                    },
                    { mode: 'donations', tr: 'Tüm Bağışlar Listesi', de: 'Spendenliste (Alle)' },
                    { mode: 'balance', tr: 'Genel Bilanço', de: 'Gesamtbilanz' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.mode}
                    type="button"
                    onClick={() => handlePrintKasse(item.mode)}
                    className="w-full px-3.5 py-2 text-start text-xs font-medium text-[#14181F] hover:bg-[#F1F3F6] flex items-center gap-2 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#E3010B] shrink-0" />
                    <span>{lang === 'de' ? item.de : item.tr}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {canEditColors && onChangeSubTabColor && (
            <SubTabPaletteButton
              lang={lang}
              label={subLabels[subTab]}
              value={activeSubColor}
              onChange={(hex) => onChangeSubTabColor(`${ledgerScope}:${subTab}`, hex)}
              canUndo={canUndoSubTabColor}
              onUndo={onUndoSubTabColor}
            />
          )}
        </div>
      </div>

      {/* Sub-Kasa KPI Strip (hidden on reports, finanzamt, and stats sub-tabs) */}
      {subTab !== 'reports' && subTab !== 'finanzamt' && subTab !== 'stats' && (
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3">
        <button
          type="button"
          data-color-id="kpi_tea"
          data-color-label={`${subLabels.tea_house} Kartı`}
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
          data-color-id="kpi_bank"
          data-color-label={`${subLabels.contribution_bank} Kartı`}
          onClick={() => setSubTab('contribution_bank')}
          style={cardStyleFor('contribution_bank')}
          className="min-w-0 text-start bg-white border border-[#E2E5E9] rounded-2xl p-3 sm:p-4 hover:border-[#15803D]/50 cursor-pointer"
        >
          <p className="text-xs opacity-75 truncate">{subLabels.contribution_bank}</p>
          <p className={`font-mono text-base sm:text-xl font-semibold mt-1 tabular-nums truncate ${getSubColor('contribution_bank') ? '' : 'text-[#15803D]'}`}>
            +{formatCurrency(summary.beitragBank, lang)}
          </p>
        </button>

        <button
          type="button"
          data-color-id="kpi_cash"
          data-color-label={`${subLabels.contribution_cash} Kartı`}
          onClick={() => setSubTab('contribution_cash')}
          style={cardStyleFor('contribution_cash')}
          className="min-w-0 text-start bg-white border border-[#E2E5E9] rounded-2xl p-3 sm:p-4 hover:border-[#15803D]/50 cursor-pointer"
        >
          <p className="text-xs opacity-75 truncate">{subLabels.contribution_cash}</p>
          <p className={`font-mono text-base sm:text-xl font-semibold mt-1 tabular-nums truncate ${getSubColor('contribution_cash') ? '' : 'text-[#15803D]'}`}>
            +{formatCurrency(summary.beitragBar, lang)}
          </p>
        </button>

        <button
          type="button"
          data-color-id="kpi_donation"
          data-color-label={`${subLabels.donation} Kartı`}
          onClick={() => setSubTab('donation')}
          style={cardStyleFor('donation')}
          className="min-w-0 text-start bg-white border border-[#E2E5E9] rounded-2xl p-3 sm:p-4 hover:border-[#15803D]/50 cursor-pointer"
        >
          <p className="text-xs opacity-75 truncate">{subLabels.donation}</p>
          <p className={`font-mono text-base sm:text-xl font-semibold mt-1 tabular-nums truncate ${getSubColor('donation') ? '' : 'text-[#15803D]'}`}>
            +{formatCurrency(summary.spendeTotal, lang)}
          </p>
        </button>

        <button
          type="button"
          data-color-id="kpi_net"
          data-color-label={t.netBalanceLabel}
          onClick={() => setSubTab('all')}
          style={cardStyleFor('all')}
          className="min-w-0 text-start bg-white border border-[#E2E5E9] rounded-2xl p-3 sm:p-4 hover:border-[#14181F]/40 cursor-pointer col-span-2 lg:col-span-1"
        >
          <p className="text-xs opacity-75 truncate">{t.netBalanceLabel}</p>
          <p
            className={`font-mono text-base sm:text-xl font-semibold mt-1 tabular-nums truncate ${
              getSubColor('all') ? '' : summary.net >= 0 ? 'text-[#14181F]' : 'text-[#B91C1C]'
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
          <section
            data-color-id="tea_income_card"
            data-color-label={`${subLabels.tea_house} · Giriş Bölümü`}
            className="min-w-0 w-full bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-4 border-b border-[#E2E5E9]">
              <div>
                <h2 className="text-base font-semibold text-[#14181F]">{subLabels.tea_house} · {t.incomeTitle}</h2>
                <p className="text-xs text-[#15803D] font-mono tabular-nums">
                  +{formatCurrency(summary.teaIn, lang)}
                </p>
              </div>
              <button
                type="button"
                data-color-id="tea_income_btn"
                data-color-label={`${subLabels.tea_house} · Giriş Butonu`}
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
          <section
            data-color-id="tea_expense_card"
            data-color-label={`${subLabels.tea_house} · Çıkış Bölümü`}
            className="min-w-0 w-full bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden"
          >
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
                  data-color-id="tea_camera_btn"
                  data-color-label={`${subLabels.tea_house} · Fiş Kamera Butonu`}
                  onClick={() => handleQuickCameraClick('canteen_expense')}
                  title={t.receiptCameraBtn}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#14181F] bg-[#F8F9FA] border border-[#E2E5E9] hover:border-[#E3010B] hover:text-[#E3010B] rounded-xl cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span className="hidden sm:inline">{t.receiptCameraShort}</span>
                </button>
                <button
                  type="button"
                  data-color-id="tea_expense_btn"
                  data-color-label={`${subLabels.tea_house} · Çıkış Butonu`}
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
        <section
          data-color-id={`single_income_${subTab}`}
          data-color-label={`${subLabels[subTab]} Bölümü`}
          className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-[#E2E5E9]">
            <div>
              <h2 className="text-base font-semibold text-[#14181F]">{subLabels[subTab]}</h2>
              <p className="text-xs font-mono text-[#15803D] font-semibold tabular-nums mt-0.5">
                {t.totalIncomeLabel}: +{formatCurrency(singleIncomeSum, lang)} ({filteredSingleIncomes.length})
              </p>
            </div>
            <button
              type="button"
              data-color-id={`single_income_btn_${subTab}`}
              data-color-label={`${subLabels[subTab]} · Giriş Butonu`}
              onClick={() => openAddModal('income', singleIncomeDefaultCat)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Giriş
            </button>
          </div>

          {/* Dropdown Filters: Üye İsmi · Tarih · Aidat/Tutar · Sıralama */}
          <div className="px-4 sm:px-6 py-3 bg-[#F8F9FA] border-b border-[#E2E5E9] flex flex-wrap items-center gap-2">
            <select
              value={incomeMemberFilter}
              onChange={(e) => setIncomeMemberFilter(e.target.value)}
              aria-label={lang === 'de' ? 'Nach Mitglied filtern' : 'Üye ismine göre filtrele'}
              className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E5E9] rounded-xl text-[#14181F]"
            >
              <option value="all">{lang === 'de' ? 'Alle Mitglieder' : 'Tüm Üyeler / Kişiler'}</option>
              {singleIncomeFilterOptions.names.map((nm) => (
                <option key={nm} value={nm}>
                  {nm}
                </option>
              ))}
            </select>

            <select
              value={incomeDateFilter}
              onChange={(e) => setIncomeDateFilter(e.target.value)}
              aria-label={lang === 'de' ? 'Nach Datum filtern' : 'Tarihe göre filtrele'}
              className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E5E9] rounded-xl text-[#14181F]"
            >
              <option value="all">{lang === 'de' ? 'Alle Daten' : 'Tüm Tarihler'}</option>
              <option value="today">{lang === 'de' ? 'Heute' : 'Bugün'}</option>
              <option value="last7">{lang === 'de' ? 'Letzte 7 Tage' : 'Son 7 Gün'}</option>
              <option value="last30">{lang === 'de' ? 'Letzte 30 Tage' : 'Son 30 Gün'}</option>
              {singleIncomeFilterOptions.dates.slice(0, 24).map((dt) => (
                <option key={dt} value={dt}>
                  {formatDateDisplay(dt, lang)}
                </option>
              ))}
            </select>

            <select
              value={incomeAmountFilter}
              onChange={(e) => setIncomeAmountFilter(e.target.value)}
              aria-label={lang === 'de' ? 'Nach Betrag filtern' : 'Tutara göre filtrele'}
              className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E5E9] rounded-xl text-[#14181F] font-mono"
            >
              <option value="all">{lang === 'de' ? 'Alle Beträge' : 'Tüm Tutarlar'}</option>
              <option value="lt25">&lt; 25 €</option>
              <option value="25to100">25 € – 100 €</option>
              <option value="gt100">&gt; 100 €</option>
              {singleIncomeFilterOptions.amounts.slice(0, 15).map((amt) => (
                <option key={amt} value={String(amt)}>
                  {formatCurrency(amt, lang)}
                </option>
              ))}
            </select>

            <select
              value={incomeSortBy}
              onChange={(e) => setIncomeSortBy(e.target.value as typeof incomeSortBy)}
              aria-label={lang === 'de' ? 'Sortierung' : 'Sıralama'}
              className="px-3 py-1.5 text-xs font-medium bg-white border border-[#E2E5E9] rounded-xl text-[#14181F]"
            >
              <option value="date_desc">{lang === 'de' ? 'Datum (neu → alt)' : 'Tarih (Yeni → Eski)'}</option>
              <option value="date_asc">{lang === 'de' ? 'Datum (alt → neu)' : 'Tarih (Eski → Yeni)'}</option>
              <option value="name_asc">{lang === 'de' ? 'Name (A–Z)' : 'Üye İsmi (A–Z)'}</option>
              <option value="name_desc">{lang === 'de' ? 'Name (Z–A)' : 'Üye İsmi (Z–A)'}</option>
              <option value="amount_desc">{lang === 'de' ? 'Betrag (hoch → niedrig)' : 'Tutar (Yüksek → Düşük)'}</option>
              <option value="amount_asc">{lang === 'de' ? 'Betrag (niedrig → hoch)' : 'Tutar (Düşük → Yüksek)'}</option>
            </select>

            {hasSingleIncomeFilters && (
              <button
                type="button"
                onClick={() => {
                  setIncomeMemberFilter('all');
                  setIncomeDateFilter('all');
                  setIncomeAmountFilter('all');
                  setIncomeSortBy('date_desc');
                }}
                className="px-2.5 py-1.5 text-xs font-semibold text-[#E3010B] bg-white border border-[#E3010B]/30 hover:bg-[#FEF2F2] rounded-xl cursor-pointer"
              >
                {lang === 'de' ? 'Zurücksetzen' : 'Temizle'}
              </button>
            )}
          </div>

          {renderIncomeTable(filteredSingleIncomes)}
        </section>
      )}

      {subTab === 'expenses' && (
        <section
          data-color-id="expenses_card"
          data-color-label="Genel Çıkışlar Bölümü"
          className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden"
        >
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
                data-color-id="expenses_add_btn"
                data-color-label="Genel Çıkışlar · Çıkış Butonu"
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
          <section
            data-color-id="all_income_card"
            data-color-label="Genel Özet · Girişler Bölümü"
            className="min-w-0 w-full bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-4 border-b border-[#E2E5E9]">
              <h2 className="text-base font-semibold text-[#14181F]">{t.incomeTitle}</h2>
              <button
                type="button"
                data-color-id="all_income_btn"
                data-color-label="Genel Özet · Giriş Butonu"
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
          <section
            data-color-id="all_expense_card"
            data-color-label="Genel Özet · Çıkışlar Bölümü"
            className="min-w-0 w-full bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-4 border-b border-[#E2E5E9]">
              <h2 className="text-base font-semibold text-[#14181F]">{t.expenseTitle}</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-color-id="all_camera_btn"
                  data-color-label="Genel Özet · Fiş Kamera Butonu"
                  onClick={() => handleQuickCameraClick('building_expense')}
                  title={t.receiptCameraBtn}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#14181F] bg-[#F8F9FA] border border-[#E2E5E9] hover:border-[#E3010B] hover:text-[#E3010B] rounded-xl whitespace-nowrap cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>{t.receiptCameraShort}</span>
                </button>
                <button
                  type="button"
                  data-color-id="all_expense_btn"
                  data-color-label="Genel Özet · Çıkış Butonu"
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

      {isFinanz && subTab === 'reports' && (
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
          currentUserKey={currentUserKey}
          onSaveCertificateReceipt={onSaveCertificateReceipt}
          onDeleteReceipt={onDeleteReceipt}
          canManageReceipts={canManageReceipts}
        />
      )}

      {isFinanz && subTab === 'finanzamt' && (
        <section
          data-color-id="finanzamt_card"
          data-color-label="Finanzamt Bölümü"
          className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-[#E2E5E9]">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#14181F]">
                Finanzamt / Steuererklärung · {year}
              </h2>
              <p className="text-xs text-[#525B68] mt-0.5">
                {lang === 'de'
                  ? 'Alle Einnahmen und Ausgaben aus Finanz sowie bezahlte Mitgliedsbeiträge (Kasse ausgeschlossen).'
                  : lang === 'ar'
                  ? 'جميع الإيرادات والمصروفات المسجلة في المالية والاشتراكات (باستثناء الصندوق).'
                  : 'Finanz sayfasındaki tüm gelir-giderler ve üye aidatları dahildir (Kasa hariç).'}
              </p>
            </div>
            <button
              type="button"
              data-color-id="finanzamt_pdf_btn"
              data-color-label="Finanzamt PDF Butonu"
              onClick={() => generateFinanzamtMonthlyPdf(year, unifiedYearTxs, publicConfig, privateConfig)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#0B2D59] hover:bg-[#E3010B] rounded-xl transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>
                {lang === 'de'
                  ? 'PDF / Drucken (Finanzamt)'
                  : lang === 'ar'
                  ? 'تحميل PDF / طباعة'
                  : 'Finanzamt PDF İndir / Drucken'}
              </span>
            </button>
          </div>

          <div className="px-5 sm:px-6 py-3 bg-[#F8F9FA] border-b border-[#E2E5E9] flex flex-wrap items-center justify-between gap-2 text-xs text-[#374151]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                <strong className="text-[#0B2D59]">Finanzamt:</strong>{' '}
                {privateConfig?.finanzamt || 'Finanzamt AG Leverkusen'}
              </span>
              <span>
                <strong className="text-[#0B2D59]">St.-Nr.:</strong>{' '}
                <span className="font-mono">{privateConfig?.steuernummer || '230 - 5724/2226'}</span>
              </span>
              <span>
                <strong className="text-[#0B2D59]">IBAN:</strong>{' '}
                <span className="font-mono">{publicConfig.iban || 'DE70 3705 0299 1381 1004 79'}</span>
              </span>
              <span>
                <strong className="text-[#0B2D59]">BIC:</strong>{' '}
                <span className="font-mono">{publicConfig.bic || 'COKSDE33xxx'}</span>
              </span>
            </div>
            {finanzamtSummary.autoDuesCount > 0 && (
              <span className="px-2 py-0.5 bg-[#EFF6FF] text-[#0B2D59] border border-[#BFDBFE] rounded font-semibold">
                {lang === 'de'
                  ? `${finanzamtSummary.autoDuesCount} Mitgliedsbeiträge automatisch enthalten`
                  : `${finanzamtSummary.autoDuesCount} üye aidatı otomatik dahil edildi`}
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-px bg-[#E2E5E9] border-b border-[#E2E5E9]">
            <div className="bg-[#F8F9FA] p-3 sm:p-4">
              <p className="text-[11px] sm:text-xs text-[#525B68]">{t.totalIncomeLabel}</p>
              <p className="font-mono text-sm sm:text-xl font-semibold text-[#15803D] mt-0.5 tabular-nums">
                +{formatCurrency(finanzamtSummary.totalIn, lang)}
              </p>
            </div>
            <div className="bg-[#F8F9FA] p-3 sm:p-4">
              <p className="text-[11px] sm:text-xs text-[#525B68]">{t.totalExpenseLabel}</p>
              <p className="font-mono text-sm sm:text-xl font-semibold text-[#B91C1C] mt-0.5 tabular-nums">
                -{formatCurrency(finanzamtSummary.totalOut, lang)}
              </p>
            </div>
            <div className="bg-[#F8F9FA] p-3 sm:p-4">
              <p className="text-[11px] sm:text-xs text-[#525B68]">{t.netBalanceLabel}</p>
              <p
                className={`font-mono text-sm sm:text-xl font-semibold mt-0.5 tabular-nums ${
                  finanzamtSummary.net >= 0 ? 'text-[#0B2D59]' : 'text-[#B91C1C]'
                }`}
              >
                {formatCurrency(finanzamtSummary.net, lang)}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[480px]">
              <thead>
                <tr className="bg-[#F8F9FA] border-b border-[#E2E5E9] text-xs font-semibold text-[#525B68]">
                  <th className="py-2.5 px-4 text-start">{lang === 'de' ? 'Monat' : 'Ay'}</th>
                  <th className="py-2.5 px-3 text-center">{lang === 'de' ? 'Buchungen' : 'İşlem'}</th>
                  <th className="py-2.5 px-3 text-end">{t.incomeTitle}</th>
                  <th className="py-2.5 px-3 text-end">{t.expenseTitle}</th>
                  <th className="py-2.5 px-4 text-end">{t.netBalanceLabel}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E5E9]">
                {finanzamtSummary.months.map((m) => (
                  <tr key={m.mk} className="hover:bg-[#F8F9FA]">
                    <td className="py-2.5 px-4 font-medium text-[#14181F]">{t.monthsLong[m.mk]}</td>
                    <td className="py-2.5 px-3 text-center font-mono text-xs text-[#525B68] tabular-nums">
                      {m.count}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono text-xs font-semibold text-[#15803D] tabular-nums">
                      +{formatCurrency(m.income, lang)}
                    </td>
                    <td className="py-2.5 px-3 text-end font-mono text-xs font-semibold text-[#B91C1C] tabular-nums">
                      -{formatCurrency(m.expense, lang)}
                    </td>
                    <td className="py-2.5 px-4 text-end font-mono text-xs font-bold text-[#14181F] tabular-nums">
                      {formatCurrency(m.net, lang)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#F1F3F6] border-t-2 border-[#CFD5DE] font-bold text-xs">
                  <td className="py-3 px-4">{lang === 'de' ? 'Gesamtjahr' : 'Yıllık Toplam'}</td>
                  <td className="py-3 px-3 text-center font-mono tabular-nums">{finanzamtSummary.count}</td>
                  <td className="py-3 px-3 text-end font-mono text-[#15803D] tabular-nums">
                    +{formatCurrency(finanzamtSummary.totalIn, lang)}
                  </td>
                  <td className="py-3 px-3 text-end font-mono text-[#B91C1C] tabular-nums">
                    -{formatCurrency(finanzamtSummary.totalOut, lang)}
                  </td>
                  <td className="py-3 px-4 text-end font-mono text-[#0B2D59] tabular-nums">
                    {formatCurrency(finanzamtSummary.net, lang)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="border-t border-[#E2E5E9]">
            <div className="px-5 sm:px-6 py-3 bg-[#F8F9FA] border-b border-[#E2E5E9] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-[#0B2D59]">
                  {lang === 'de'
                    ? 'Kontenrahmen / Kontenklasse-Übersicht (SKR 49)'
                    : 'Kontenrahmen / Kontenklasse Özeti (Hesap Planı · SKR 49)'}
                </h3>
                <p className="text-[11px] text-[#525B68] mt-0.5">
                  {lang === 'de'
                    ? 'Automatische Zuordnung nach Kontenklasse (2000–, 6000–, 8000– …). Zeile anklicken zum Filtern.'
                    : 'İşlemler otomatik olarak Kontenklasse (2000–, 6000–, 8000– …) sınıfına ayrılır. Filtrelemek için satıra tıklayın.'}
                </p>
              </div>
              {finanzamtKlasseFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setFinanzamtKlasseFilter('all')}
                  className="text-xs font-semibold text-[#E3010B] hover:underline cursor-pointer"
                >
                  {lang === 'de' ? 'Filter aufheben' : 'Tüm Sınıfları Göster'}
                </button>
              )}
            </div>

            <div className="px-5 sm:px-6 py-2.5 bg-[#EFF6FF]/60 border-b border-[#E2E5E9] flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#1E3A8A]">
              <span><strong>Kontenrahmen</strong> = Hesap planı</span>
              <span><strong>Kontenklasse</strong> = Hesap sınıfı</span>
              <span><strong>Sachkontennummer</strong> = Muhasebe hesap no.</span>
              <span><strong>Kostenart</strong> = Masraf türü</span>
              <span><strong>Kostengruppe</strong> = Masraf grubu</span>
              <span><strong>Kostenkategorie</strong> = Masraf kategorisi</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse min-w-[680px]">
                <thead>
                  <tr className="bg-white border-b border-[#E2E5E9] text-xs font-semibold text-[#525B68]">
                    <th className="py-2.5 px-4 text-start w-28">Kontenklasse</th>
                    <th className="py-2.5 px-3 text-start">
                      {lang === 'de' ? 'Kostenkategorie / Bereich' : 'Kostenkategorie (Masraf Kategorisi)'}
                    </th>
                    <th className="py-2.5 px-3 text-start">
                      {lang === 'de' ? 'Kostengruppe' : 'Kostengruppe (Masraf Grubu)'}
                    </th>
                    <th className="py-2.5 px-3 text-center">{lang === 'de' ? 'Anzahl' : 'Adet'}</th>
                    <th className="py-2.5 px-3 text-end">{t.incomeTitle}</th>
                    <th className="py-2.5 px-3 text-end">{t.expenseTitle}</th>
                    <th className="py-2.5 px-4 text-end">{t.netBalanceLabel}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E5E9]">
                  {finanzamtSummary.skrRows.map((row) => {
                    const isSelected = finanzamtKlasseFilter === row.code;
                    return (
                      <tr
                        key={row.code}
                        onClick={() =>
                          setFinanzamtKlasseFilter((prev) => (prev === row.code ? 'all' : row.code))
                        }
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-[#EFF6FF]' : 'hover:bg-[#F8F9FA]'
                        }`}
                      >
                        <td className="py-2 px-4 font-mono text-xs font-bold text-[#0B2D59] tabular-nums whitespace-nowrap">
                          {row.range}
                        </td>
                        <td className="py-2 px-3 text-xs text-[#14181F]">
                          <span className="font-semibold">{row.label}</span>
                          {lang !== 'de' && (
                            <span className="block text-[11px] text-[#525B68]">{row.labelTr}</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-xs text-[#525B68]">
                          {lang === 'de' ? row.kostengruppeDe : row.kostengruppeTr}
                        </td>
                        <td className="py-2 px-3 text-center font-mono text-xs text-[#525B68] tabular-nums">
                          {row.count}
                        </td>
                        <td className="py-2 px-3 text-end font-mono text-xs text-[#15803D] tabular-nums">
                          +{formatCurrency(row.income, lang)}
                        </td>
                        <td className="py-2 px-3 text-end font-mono text-xs text-[#B91C1C] tabular-nums">
                          -{formatCurrency(row.expense, lang)}
                        </td>
                        <td className="py-2 px-4 text-end font-mono text-xs font-semibold text-[#14181F] tabular-nums">
                          {formatCurrency(row.net, lang)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <div className="border-t border-[#E2E5E9]">
            <div className="px-5 sm:px-6 py-3 bg-[#F8F9FA] border-b border-[#E2E5E9] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-xs sm:text-sm font-bold text-[#0B2D59]">
                  {lang === 'de'
                    ? 'Einzelbuchungen & Mitgliedsbeiträge'
                    : 'Dahil Edilen İşlemler ve Aidatlar'}
                </h3>
                <span className="text-xs font-mono text-[#525B68] tabular-nums">
                  ({filteredFinanzamtRows.length})
                </span>
              </div>
              <select
                value={finanzamtKlasseFilter}
                onChange={(e) => setFinanzamtKlasseFilter(e.target.value)}
                aria-label="Kontenklasse Filter"
                className="px-2.5 py-1.5 text-xs bg-white border border-[#E2E5E9] rounded-lg text-[#14181F] font-medium"
              >
                <option value="all">
                  {lang === 'de' ? 'Alle Kontenklassen' : 'Tüm Kontenklasse (Hesap Planı)'}
                </option>
                {SKR_ACCOUNTS.map((acc) => (
                  <option key={acc.code} value={acc.code}>
                    {acc.range} {acc.label}
                  </option>
                ))}
              </select>
            </div>
            {filteredFinanzamtRows.length === 0 ? (
              <p className="p-6 text-center text-xs text-[#525B68]">
                {lang === 'de'
                  ? 'Keine Buchungen oder bezahlten Mitgliedsbeiträge für diese Auswahl vorhanden.'
                  : 'Bu seçim için kayıtlı işlem veya ödenmiş üye aidatı bulunamadı.'}
              </p>
            ) : (
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-xs border-collapse min-w-[820px]">
                  <thead className="sticky top-0 bg-white border-b border-[#E2E5E9] text-[#525B68]">
                    <tr>
                      <th className="py-2 px-4 text-start">{t.dateLabel}</th>
                      <th className="py-2 px-3 text-start">Kontenklasse</th>
                      <th className="py-2 px-3 text-start">
                        {lang === 'de' ? 'Sachkonto' : 'Sachkonto (Hesap No)'}
                      </th>
                      <th className="py-2 px-3 text-start">
                        {lang === 'de' ? 'Kostenart' : 'Kostenart (Masraf Türü)'}
                      </th>
                      <th className="py-2 px-3 text-start">
                        {lang === 'de' ? 'Kostengruppe' : 'Kostengruppe (Grup)'}
                      </th>
                      <th className="py-2 px-3 text-start">
                        {lang === 'de' ? 'Kostenkategorie' : 'Kostenkategorie (Kategori)'}
                      </th>
                      <th className="py-2 px-3 text-start">
                        {lang === 'de' ? 'Mitglied / Beschreibung' : 'Üye / Açıklama'}
                      </th>
                      <th className="py-2 px-4 text-end">{t.amountLabel}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E5E9]">
                    {filteredFinanzamtRows.slice(0, 250).map((row) => (
                      <tr key={row.id} className="hover:bg-[#F8F9FA]">
                        <td className="py-2 px-4 font-mono text-[#525B68] whitespace-nowrap tabular-nums">
                          {formatDateDisplay(row.date, lang)}
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-[#0B2D59] whitespace-nowrap">
                          {row.kontenklasseRange}
                        </td>
                        <td className="py-2 px-3 font-mono font-semibold text-[#374151] whitespace-nowrap">
                          {row.sachkonto}
                        </td>
                        <td className="py-2 px-3 text-[#14181F] font-medium">
                          {row.kostenartLabel}
                        </td>
                        <td className="py-2 px-3 text-[#525B68]">
                          {row.kostengruppeLabel}
                        </td>
                        <td className="py-2 px-3 text-[#525B68]">
                          {row.kostenkategorieLabel}
                        </td>
                        <td className="py-2 px-3 text-[#525B68]">
                          {row.personLabel}
                        </td>
                        <td
                          className={`py-2 px-4 text-end font-mono font-semibold tabular-nums whitespace-nowrap ${
                            row.type === 'income' ? 'text-[#15803D]' : 'text-[#B91C1C]'
                          }`}
                        >
                          {row.type === 'income' ? '+' : '-'}
                          {formatCurrency(row.amount, lang)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {subTab === 'stats' && (
        <KasseStatsPanel lang={lang} year={year} transactions={unifiedYearTxs} />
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
                        {isFinanz && isTeaHouseCategory(c) ? 'Bar Einkomme' : t.txCategories[c]}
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

              {isTeaHouseCategory(category) ? (
                <div className="rounded-xl border border-[#E2E5E9] bg-[#F8F9FA] p-3.5 space-y-3">
                  <label className="block text-xs font-semibold text-[#14181F]">
                    {isFinanz
                      ? 'Bar Einkomme Seçeneği / Option'
                      : lang === 'de'
                      ? 'Teestube-Artikel / Option wählen'
                      : 'Çay Ocağı Seçeneği'}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {teaOptions.map((opt) => {
                      const active = description === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setDescription(opt)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#E3010B] text-white border-[#E3010B]'
                              : 'bg-white text-[#14181F] border-[#E2E5E9] hover:border-[#E3010B]/50'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={60}
                      value={newTeaOption}
                      onChange={(e) => setNewTeaOption(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddTeaOption();
                        }
                      }}
                      placeholder={lang === 'de' ? 'Neue Option (z.B. Köfte, Ayran)...' : 'Yeni seçenek ekle (örn. Köfte, Ayran)...'}
                      className="flex-1 px-3 py-1.5 text-xs border border-[#E2E5E9] rounded-lg bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleAddTeaOption}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B2D59] hover:bg-[#E3010B] rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {lang === 'de' ? 'Option hinzufügen' : 'Seçenek Ekle'}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[#525B68] mb-1">
                      Kontenrahmen / Kontenklasse (SKR 49)
                    </label>
                    <select
                      value={getKontenklasseCode(accountCode, category)}
                      onChange={(e) => setAccountCode(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F] font-mono"
                    >
                      {SKR_ACCOUNTS.map((acc) => (
                        <option key={acc.code} value={acc.code}>
                          {acc.range} {acc.label} ({lang === 'de' ? acc.kostengruppeDe : acc.labelTr})
                        </option>
                      ))}
                    </select>
                    {(() => {
                      const preview = resolveKontenInfo(category, accountCode);
                      return (
                        <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-[#F8F9FA] border border-[#E2E5E9] text-[11px] text-[#525B68] flex flex-wrap gap-x-3 gap-y-0.5">
                          <span>
                            <strong className="text-[#0B2D59]">Sachkonto:</strong>{' '}
                            <span className="font-mono">{preview.sachkonto}</span>
                          </span>
                          <span>
                            <strong className="text-[#0B2D59]">Kostenart:</strong>{' '}
                            {lang === 'de' ? preview.kostenartDe : preview.kostenartTr}
                          </span>
                          <span>
                            <strong className="text-[#0B2D59]">Kostengruppe:</strong>{' '}
                            {lang === 'de' ? preview.kostengruppeDe : preview.kostengruppeTr}
                          </span>
                          <span>
                            <strong className="text-[#0B2D59]">Kostenkategorie:</strong>{' '}
                            {lang === 'de' ? preview.kostenkategorieDe : preview.kostenkategorieTr}
                          </span>
                        </div>
                      );
                    })()}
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
      {/* In-app Delete Confirmation Modal (replaces blocked browser window.confirm) */}
      {pendingDeleteTx && (
        <div
          className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-4"
          onClick={() => !deletingTx && setPendingDeleteTx(null)}
        >
          <div
            className="bg-white border border-[#E2E5E9] rounded-2xl w-full max-w-sm shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E2E5E9] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#14181F]">
                {lang === 'de' ? 'Buchung löschen?' : 'Kaydı Sil?'}
              </h3>
              <button
                type="button"
                disabled={deletingTx}
                onClick={() => setPendingDeleteTx(null)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-[#525B68] hover:bg-[#F1F3F6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 py-4 space-y-2 text-xs text-[#374151]">
              <p>{t.confirmDelete}</p>
              <div className="rounded-xl bg-[#F8F9FA] border border-[#E2E5E9] px-3 py-2.5 space-y-0.5">
                <p className="font-semibold text-[#14181F]">
                  {isFinanz && isTeaHouseCategory(pendingDeleteTx.category)
                    ? 'Bar Einkomme'
                    : t.txCategories[pendingDeleteTx.category]}
                  {pendingDeleteTx.description ? ` · ${pendingDeleteTx.description}` : ''}
                </p>
                <p className="text-[#525B68] font-mono tabular-nums">
                  {formatDateDisplay(pendingDeleteTx.date, lang)} ·{' '}
                  <span
                    className={
                      pendingDeleteTx.type === 'income'
                        ? 'text-[#15803D] font-semibold'
                        : 'text-[#B91C1C] font-semibold'
                    }
                  >
                    {pendingDeleteTx.type === 'income' ? '+' : '-'}
                    {formatCurrency(pendingDeleteTx.amount, lang)}
                  </span>
                </p>
              </div>
            </div>
            <div className="px-5 py-3 bg-[#F8F9FA] border-t border-[#E2E5E9] flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingTx}
                onClick={() => setPendingDeleteTx(null)}
                className="px-4 py-2 text-xs font-semibold text-[#374151] bg-white border border-[#E2E5E9] hover:bg-[#F1F3F6] rounded-xl cursor-pointer disabled:opacity-50"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                disabled={deletingTx}
                onClick={handleConfirmDeleteTx}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl cursor-pointer disabled:opacity-50"
              >
                {deletingTx ? t.savingBtn : t.deleteBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
