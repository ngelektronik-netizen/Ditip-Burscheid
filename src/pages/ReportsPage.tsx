import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Download, FileDown, FileSpreadsheet, FileText, Printer, Upload, X } from 'lucide-react';
import { YearSelector } from '../components/YearSelector';
import type { Translations } from '../i18n';
import { isIncludedInFinanzamt } from '../lib/finance';
import {
  amountToGermanWords,
  formatCurrency,
  formatDateDisplay,
  todayIso,
} from '../lib/format';
import {
  type CertificateKind,
  exportTransactionsCsv,
  generateBeitragCertificatePdf,
  generateMemberTaxPdf,
  generateReceiptBundlePdf,
  generateReceiptPdf,
  generateSteuerberaterReportPdf,
} from '../lib/pdf';
import {
  type CashTransaction,
  INCOME_CATEGORIES,
  type Language,
  type Member,
  type MemberYearPayment,
  MONTH_KEYS,
  type PrivateConfig,
  type PublicConfig,
  type ReceiptRecord,
} from '../types';

interface ReportsPageProps {
  t: Translations;
  lang: Language;
  year: number;
  years: number[];
  onChangeYear: (y: number) => void;
  onAddYear: (y: number) => void;
  members: Member[];
  yearPayments: Record<string, MemberYearPayment>;
  transactions: CashTransaction[];
  receipts: ReceiptRecord[];
  publicConfig: PublicConfig;
  privateConfig: PrivateConfig;
  preselectedMemberId?: string | null;
  currentUserKey?: string | null;
}

type ReportSubTab = 'beitrag' | 'member' | 'accountant' | 'receipts';

const CERT_SIG_STORAGE_KEY = 'ditib_cert_signature_v1';

export function getSignatureStorageKey(userKey?: string | null): string {
  return userKey ? `ditib_user_signature_${userKey}` : CERT_SIG_STORAGE_KEY;
}

export function ReportsPage({
  t,
  lang,
  year,
  years,
  onChangeYear,
  onAddYear,
  members,
  yearPayments,
  transactions,
  receipts,
  publicConfig,
  privateConfig,
  preselectedMemberId,
  currentUserKey = null,
}: ReportsPageProps) {
  const [subTab, setSubTab] = useState<ReportSubTab>('beitrag');
  const [selectedMemberId, setSelectedMemberId] = useState<string>(preselectedMemberId || '');
  const [monthFilter, setMonthFilter] = useState<number | 'all'>('all');
  const [busy, setBusy] = useState(false);

  // Zuwendungsbestätigung options matching Muster.pdf
  const [certKind, setCertKind] = useState<CertificateKind>('beitrag');
  const [sachspendeDesc, setSachspendeDesc] = useState<string>('');
  const [sachspendeValue, setSachspendeValue] = useState<string>('');
  const [salutation, setSalutation] = useState<'Herr / Frau' | 'Herr' | 'Frau'>('Herr / Frau');
  const [issueDate, setIssueDate] = useState<string>(todayIso());
  const [chairmanName, setChairmanName] = useState<string>(
    privateConfig.vorsitzenderName || 'Yasar Akbas',
  );
  const [chairmanTitle, setChairmanTitle] = useState<string>('Vorstandsvorsitzender');
  const [treasurerName, setTreasurerName] = useState<string>(
    privateConfig.kassiererName || 'Murat Türksoy',
  );
  const [amountOverride, setAmountOverride] = useState<string>('');
  const [includeStamp, setIncludeStamp] = useState<boolean>(true);
  const [includeSignature, setIncludeSignature] = useState<boolean>(true);
  const [includeMemberId, setIncludeMemberId] = useState<boolean>(false);
  const userSigKey = getSignatureStorageKey(currentUserKey);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(() => {
    try {
      return localStorage.getItem(userSigKey) || localStorage.getItem(CERT_SIG_STORAGE_KEY) || null;
    } catch {
      return null;
    }
  });
  const sigInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(userSigKey) || localStorage.getItem(CERT_SIG_STORAGE_KEY);
      if (saved) setSignatureDataUrl(saved);
    } catch {
      // ignore
    }
  }, [userSigKey]);

  useEffect(() => {
    if (privateConfig.vorsitzenderName) {
      setChairmanName(privateConfig.vorsitzenderName);
    }
    if (privateConfig.kassiererName) {
      setTreasurerName(privateConfig.kassiererName);
    }
  }, [privateConfig.kassiererName, privateConfig.vorsitzenderName]);

  useEffect(() => {
    if (preselectedMemberId) {
      setSelectedMemberId(preselectedMemberId);
      setSubTab('beitrag');
    }
  }, [preselectedMemberId]);

  useEffect(() => {
    // Reset override when member or year changes so paid contribution auto-fills freshly
    setAmountOverride('');
  }, [selectedMemberId, year]);

  const sortedMembers = useMemo(
    () => [...members].sort((a, b) => a.fullName.localeCompare(b.fullName, 'tr')),
    [members],
  );

  const selectedMember = useMemo(
    () => members.find((m) => m.id === selectedMemberId) || null,
    [members, selectedMemberId],
  );

  const memberTaxData = useMemo(() => {
    if (!selectedMember) return null;
    const payment = yearPayments[selectedMember.id];
    const paidMonths = MONTH_KEYS.filter((k) => Boolean(payment?.months?.[k]));
    const matrixTotal = paidMonths.length * (selectedMember.monthlyFee || 0);
    const nameKey = selectedMember.fullName.trim().toLowerCase();

    const contribTxs = transactions.filter(
      (tx) =>
        tx.year === year &&
        tx.type === 'income' &&
        (tx.category === 'contribution_cash' || tx.category === 'contribution_bank') &&
        (tx.memberId === selectedMember.id ||
          (tx.personName || '').trim().toLowerCase() === nameKey),
    );
    const donationTxs = transactions.filter(
      (tx) =>
        tx.year === year &&
        tx.type === 'income' &&
        tx.category === 'donation' &&
        (tx.memberId === selectedMember.id ||
          (tx.personName || '').trim().toLowerCase() === nameKey),
    );

    const ledgerContribTotal = contribTxs.reduce((s, x) => s + x.amount, 0);
    const effectiveContribTotal = Math.max(matrixTotal, ledgerContribTotal);
    const donationTotal = donationTxs.reduce((s, x) => s + x.amount, 0);
    const grandTotal = effectiveContribTotal + donationTotal;

    return {
      payment,
      paidMonths,
      matrixTotal,
      ledgerContribTotal,
      effectiveContribTotal,
      contribTxs,
      donationTxs,
      donationTotal,
      grandTotal,
    };
  }, [selectedMember, yearPayments, transactions, year]);

  const periodTxs = useMemo(() => {
    return transactions
      .filter((tx) => tx.year === year && isIncludedInFinanzamt(tx))
      .filter((tx) => (monthFilter === 'all' ? true : tx.month === monthFilter));
  }, [transactions, year, monthFilter]);

  const excludedTxIds = useMemo(() => {
    const ids = new Set<string>();
    transactions.forEach((tx) => {
      if (tx.year === year && !isIncludedInFinanzamt(tx)) {
        ids.add(tx.id);
      }
    });
    return ids;
  }, [transactions, year]);

  const periodReceipts = useMemo(
    () =>
      receipts.filter(
        (r) =>
          r.year === year &&
          (!r.transactionId || !excludedTxIds.has(r.transactionId)) &&
          r.category !== 'canteen_expense',
      ),
    [receipts, year, excludedTxIds],
  );

  const eurSummary = useMemo(() => {
    const inc = periodTxs.filter((x) => x.type === 'income');
    const exp = periodTxs.filter((x) => x.type === 'expense');

    const ideell = inc
      .filter((x) =>
        x.category === 'contribution_cash' ||
        x.category === 'contribution_bank' ||
        x.category === 'donation',
      )
      .reduce((s, x) => s + x.amount, 0);

    const zweck = inc
      .filter((x) => x.category === 'kermes_sales')
      .reduce((s, x) => s + x.amount, 0);

    const totalIn = inc.reduce((s, x) => s + x.amount, 0);
    const totalOut = exp.reduce((s, x) => s + x.amount, 0);

    const byCat = new Map<string, { type: 'income' | 'expense'; count: number; amount: number }>();
    periodTxs.forEach((tx) => {
      const cur = byCat.get(tx.category) || { type: tx.type, count: 0, amount: 0 };
      cur.count += 1;
      cur.amount += tx.amount;
      byCat.set(tx.category, cur);
    });

    return { ideell, zweck, totalIn, totalOut, net: totalIn - totalOut, byCat };
  }, [periodTxs]);

  const parsedSachValue = useMemo(() => {
    const n = Number(sachspendeValue.replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [sachspendeValue]);

  const effectiveCertAmount = useMemo(() => {
    if (amountOverride.trim() !== '') {
      const parsed = Number(amountOverride.replace(',', '.'));
      if (Number.isFinite(parsed) && parsed >= 0) return parsed;
    }
    if (!memberTaxData) return parsedSachValue;
    if (certKind === 'beitrag') return memberTaxData.effectiveContribTotal;
    if (certKind === 'spende') return memberTaxData.donationTotal;
    if (certKind === 'sachspende') return parsedSachValue;
    return memberTaxData.grandTotal + parsedSachValue;
  }, [amountOverride, certKind, memberTaxData, parsedSachValue]);

  const certItemizedLines = useMemo(() => {
    if (!memberTaxData) return [];
    const lines: Array<{ date: string; label: string; amount: number }> = [];
    if (certKind === 'beitrag' || certKind === 'alle') {
      if (memberTaxData.contribTxs.length > 0) {
        for (const tx of memberTaxData.contribTxs) {
          lines.push({
            date: tx.date,
            label: tx.description || `Mitgliedsbeitrag ${year}`,
            amount: tx.amount,
          });
        }
      } else if (memberTaxData.matrixTotal > 0) {
        lines.push({
          date: `${year}-12-31`,
          label: `Mitgliedsbeitrag (${memberTaxData.paidMonths.length}/12 Monate)`,
          amount: memberTaxData.matrixTotal,
        });
      }
    }
    if (certKind === 'spende' || certKind === 'alle') {
      for (const tx of memberTaxData.donationTxs) {
        lines.push({
          date: tx.date,
          label: tx.description || 'Spende / Bağış',
          amount: tx.amount,
        });
      }
    }
    if ((certKind === 'sachspende' || certKind === 'alle') && parsedSachValue > 0) {
      lines.push({
        date: issueDate,
        label: sachspendeDesc.trim() || 'Sachspende',
        amount: parsedSachValue,
      });
    }
    return lines;
  }, [certKind, issueDate, memberTaxData, parsedSachValue, sachspendeDesc, year]);

  const handleSignatureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      setSignatureDataUrl(url);
      try {
        localStorage.setItem(userSigKey, url);
        localStorage.setItem(CERT_SIG_STORAGE_KEY, url);
      } catch {
        // Ignore storage quota errors
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleClearSignature = () => {
    setSignatureDataUrl(null);
    try {
      localStorage.removeItem(userSigKey);
      localStorage.removeItem(CERT_SIG_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const handleGenerateBeitragPdf = async () => {
    if (!selectedMember) return;
    setBusy(true);
    try {
      await generateBeitragCertificatePdf(
        {
          member: selectedMember,
          year,
          amount: effectiveCertAmount,
          salutation,
          issueDate,
          chairmanName: chairmanName.trim() || 'Yasar Akbas',
          chairmanTitle: chairmanTitle.trim() || 'Vorstandsvorsitzender',
          treasurerName: treasurerName.trim() || 'Murat Türksoy',
          includeStamp,
          includeSignature,
          includeMemberId,
          signatureDataUrl,
          certKind,
          sachspendeDescription: sachspendeDesc,
          itemizedLines: certItemizedLines,
          privateConfig,
        },
        publicConfig,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateMemberPdf = async () => {
    if (!selectedMember || !memberTaxData) return;
    setBusy(true);
    try {
      await generateMemberTaxPdf(
        selectedMember,
        year,
        memberTaxData.payment,
        memberTaxData.contribTxs,
        memberTaxData.donationTxs,
        publicConfig,
        privateConfig,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateSteuerPdf = async () => {
    setBusy(true);
    try {
      await generateSteuerberaterReportPdf(
        year,
        monthFilter,
        periodTxs,
        periodReceipts,
        publicConfig,
        privateConfig,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateBundle = async () => {
    if (periodReceipts.length === 0) return;
    setBusy(true);
    try {
      await generateReceiptBundlePdf(periodReceipts, year, publicConfig, privateConfig);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#E2E5E9]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#14181F]">
            {t.reportsTitle}
          </h1>
          <p className="text-sm text-[#525B68] mt-1">{t.reportsSubtitle}</p>
        </div>

        <YearSelector
          lang={lang}
          year={year}
          years={years}
          onChangeYear={onChangeYear}
          onAddYear={onAddYear}
          ariaLabel={t.fiscalYearLabel}
        />
      </div>

      {/* Sub-navigation tabs */}
      <div className="no-print flex flex-wrap gap-1 p-1 bg-[#F1F3F6] border border-[#E2E5E9] rounded-xl w-fit">
        {(
          [
            {
              key: 'beitrag',
              label:
                lang === 'de'
                  ? 'Mitgliedsbeitrag-Bescheinigung'
                  : lang === 'ar'
                  ? 'شهادة الاشتراك'
                  : 'Aidat Belgesi',
            },
            { key: 'member', label: t.memberCertTab },
            { key: 'accountant', label: t.accountantTab },
            { key: 'receipts', label: `${t.receiptBundleTab} (${periodReceipts.length})` },
          ] as Array<{ key: ReportSubTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setSubTab(tab.key)}
            className={`px-4 py-2 text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer transition-colors ${
              subTab === tab.key ? 'bg-white text-[#14181F] shadow-xs' : 'text-[#525B68] hover:text-[#14181F]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {!privateConfig.steuernummer && (
        <div className="no-print flex items-center gap-2.5 px-4 py-3 bg-[#FFFBEB] border border-[#F59E0B]/40 rounded-xl text-xs text-[#92400E]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{t.taxDataMissingWarn}</span>
        </div>
      )}

      {/* TAB 0: Zuwendungsbestätigung matching Muster.pdf verbatim */}
      {subTab === 'beitrag' && (
        <div className="space-y-6">
          <div className="no-print bg-white border border-[#E2E5E9] rounded-2xl p-5 space-y-4">
            {/* 4-option Zuwendung type selector: Beitrag | Spende | Sachspende | Alle */}
            <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-[#E2E5E9]">
              <span className="text-xs font-semibold text-[#525B68] me-1">
                {lang === 'de' ? 'Art der Zuwendung:' : 'Belge Türü:'}
              </span>
              {(
                [
                  { key: 'beitrag', label: 'Beitrag' },
                  { key: 'spende', label: 'Spende' },
                  { key: 'sachspende', label: 'Sachspende' },
                  { key: 'alle', label: 'Alle' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setCertKind(opt.key);
                    setAmountOverride('');
                  }}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl border cursor-pointer transition-colors ${
                    certKind === opt.key
                      ? 'bg-[#0B2D59] text-white border-[#0B2D59]'
                      : 'bg-[#F8F9FA] text-[#14181F] border-[#E2E5E9] hover:border-[#0B2D59]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5">
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {t.selectMemberLabel}
                </label>
                <select
                  value={selectedMemberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                >
                  <option value="">{t.selectMemberPlaceholder}</option>
                  {sortedMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.memberNo ? `#${m.memberNo} · ` : ''}{m.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'Betrag (€)' : lang === 'ar' ? 'المبلغ (€)' : 'Tutar (€)'}
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={amountOverride !== '' ? amountOverride : selectedMember ? String(effectiveCertAmount) : ''}
                  onChange={(e) => setAmountOverride(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2.5 text-sm border border-[#E2E5E9] rounded-xl bg-[#F8F9FA] text-[#14181F] font-mono font-semibold tabular-nums"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'Anrede' : 'Hitap'}
                </label>
                <select
                  value={salutation}
                  onChange={(e) => setSalutation(e.target.value as 'Herr / Frau' | 'Herr' | 'Frau')}
                  className="w-full px-3 py-2.5 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                >
                  <option value="Herr / Frau">Herr / Frau</option>
                  <option value="Herr">Herr</option>
                  <option value="Frau">Frau</option>
                </select>
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {t.dateLabel}
                </label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F] tabular-nums"
                />
              </div>
            </div>

            {(certKind === 'sachspende' || certKind === 'alle') && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2">
                <div className="md:col-span-8">
                  <label className="block text-xs font-medium text-[#525B68] mb-1">
                    {lang === 'de' ? 'Bezeichnung der Sachspende' : 'Ayni Bağış Açıklaması (Sachspende)'}
                  </label>
                  <input
                    type="text"
                    value={sachspendeDesc}
                    onChange={(e) => setSachspendeDesc(e.target.value)}
                    placeholder="z.B. Bücher, Teppich, Lebensmittel..."
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white"
                  />
                </div>
                <div className="md:col-span-4">
                  <label className="block text-xs font-medium text-[#525B68] mb-1">
                    {lang === 'de' ? 'Wert Sachspende (€)' : 'Sachspende Değeri (€)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={sachspendeValue}
                    onChange={(e) => setSachspendeValue(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white font-mono"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pt-3 border-t border-[#E2E5E9]">
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'Vorstandsvorsitzender' : 'Başkan Adı'}
                </label>
                <input
                  type="text"
                  value={chairmanName}
                  onChange={(e) => setChairmanName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'i.V. Name' : 'i.V. İmzalayan'}
                </label>
                <input
                  type="text"
                  value={treasurerName}
                  onChange={(e) => setTreasurerName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                />
              </div>

              <div className="md:col-span-7 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#14181F]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeStamp}
                      onChange={(e) => setIncludeStamp(e.target.checked)}
                      className="w-4 h-4 accent-[#E3010B]"
                    />
                    <span>{lang === 'de' ? 'Stempel' : 'Mühür'}</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeSignature}
                      onChange={(e) => setIncludeSignature(e.target.checked)}
                      className="w-4 h-4 accent-[#0B2D59]"
                    />
                    <span>{lang === 'de' ? 'Unterschrift' : 'İmza'}</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeMemberId}
                      onChange={(e) => setIncludeMemberId(e.target.checked)}
                      className="w-4 h-4 accent-[#0B2D59]"
                    />
                    <span>{lang === 'de' ? 'Mitglieds-ID' : 'Üye ID'}</span>
                  </label>
                  <input
                    ref={sigInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleSignatureUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => sigInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#0B2D59] bg-[#F8F9FA] border border-[#CBD5E1] rounded-xl hover:bg-[#EFF6FF] cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {lang === 'de' ? 'Signatur' : 'İmza Yükle'}
                  </button>
                  {signatureDataUrl && (
                    <button
                      type="button"
                      onClick={handleClearSignature}
                      className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-[#E3010B] hover:underline cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    disabled={!selectedMember}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#14181F] bg-white border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] disabled:opacity-50 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    Drucken
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerateBeitragPdf}
                    disabled={!selectedMember || busy}
                    className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-[#0B2D59] hover:bg-[#092347] rounded-xl disabled:opacity-50 cursor-pointer"
                  >
                    <FileDown className="w-4 h-4" />
                    PDF İndir
                  </button>
                </div>
              </div>
            </div>

            {selectedMember && memberTaxData && (
              <div className="text-xs text-[#525B68] bg-[#F8F9FA] border border-[#E2E5E9] rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Beitrag: <strong className="font-mono text-[#14181F]">{formatCurrency(memberTaxData.effectiveContribTotal, lang)}</strong> ({memberTaxData.paidMonths.length}/12) · Spende:{' '}
                  <strong className="font-mono text-[#15803D]">{formatCurrency(memberTaxData.donationTotal, lang)}</strong> ({memberTaxData.donationTxs.length})
                </span>
                {selectedMember.memberNo && (
                  <span className="font-mono font-semibold text-[#0B2D59]">ID: #{selectedMember.memberNo}</span>
                )}
              </div>
            )}
          </div>

          {/* Official DITIB-Burscheid Certificate Preview (original visual layout + Muster.pdf text) */}
          <article
            dir="ltr"
            className="w-full min-w-0 bg-white border border-[#E2E5E9] shadow-sm rounded-2xl p-6 sm:p-10 max-w-4xl mx-auto text-[#14181F] print:border-0 print:shadow-none print:p-4 space-y-6 text-xs sm:text-sm leading-relaxed"
          >
            {/* Original Crimson-Accented Official Letterhead */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b-2 border-[#E3010B]">
              <div className="flex items-center gap-4 min-w-0">
                <img
                  src="/assets/ditib-logo.png"
                  alt="DITIB"
                  className="h-12 sm:h-14 w-auto object-contain shrink-0"
                  referrerPolicy="no-referrer"
                />
                <div className="min-w-0">
                  <h2 className="font-display text-lg sm:text-xl font-semibold text-[#14181F]">
                    {publicConfig.clubName || 'DITIB-Burscheid'}
                  </h2>
                  <p className="text-xs text-[#525B68]">
                    DITIB Türkisch-Islamische Gemeinde zu Burscheid e.V.
                  </p>
                  <p className="text-xs text-[#525B68]">
                    {publicConfig.street || 'Massiefen 1'}, {publicConfig.postalCity || '51399 Burscheid'} · Tel.: {publicConfig.phone || '02174 63646'} · Fax: 02174 8966747
                  </p>
                </div>
              </div>
              <div className="text-xs text-[#525B68] sm:text-end font-mono tabular-nums shrink-0">
                <div>{privateConfig.finanzamt || 'Finanzamts AG Leverkusen'}</div>
                <div>St.-Nr.: {privateConfig.steuernummer || '230 – 5724/2226'}</div>
                <div>{privateConfig.vereinsregister || 'Reg Nr. 1231'}</div>
              </div>
            </div>

            {/* Title & Legal Subtitle (Muster text) */}
            <div className="space-y-1.5">
              <h3 className="text-lg sm:text-xl font-bold text-[#14181F]">Bestätigung</h3>
              <p className="text-xs sm:text-[13px] text-[#374151]">
                Über Zuwendungen im Sinne des § 10 b des Einkommensteuergesetzes an eine der in § 5 Abs. 1 Nr.9 des
                Körperschaftssteuer Gesetzes bezeichneten Körperschaften, Personaleinigungen oder Vermögensmassen
              </p>
            </div>

            {/* Summary Card (original styled box with Muster text) */}
            <div className="bg-[#F8F9FA] border border-[#E2E5E9] rounded-xl p-4 sm:p-5 space-y-3 text-xs sm:text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pb-3 border-b border-[#E2E5E9]">
                <div>
                  <span className="block text-[11px] text-[#525B68]">Art der Zuwendung</span>
                  <span className="font-semibold text-[#14181F]">
                    {certKind === 'sachspende' ? 'Sachzuwendung' : 'Geldzuwendung'}
                    {' · '}
                    {certKind === 'beitrag'
                      ? 'Beitrag'
                      : certKind === 'spende'
                      ? 'Spende'
                      : certKind === 'sachspende'
                      ? 'Sachspende'
                      : 'Beitrag / Spende / Sachspende'}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-[#525B68]">Tag der Zuwendung</span>
                  <span className="font-semibold text-[#14181F]">
                    {certKind === 'beitrag'
                      ? 'Mitgliedsbeitrag'
                      : certKind === 'spende'
                      ? 'Spende'
                      : certKind === 'sachspende'
                      ? 'Sachspende'
                      : 'Zuwendungen'}
                  </span>
                </div>
                <div className="sm:text-end">
                  <span className="block text-[11px] text-[#525B68]">Zeitraum</span>
                  <span className="font-mono font-semibold text-[#14181F] tabular-nums">
                    von 01.01.{year} bis 31.12.{year}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="block text-[11px] text-[#525B68]">Name und Vorname</span>
                  <span className="font-semibold text-[#14181F]">
                    {selectedMember
                      ? `${selectedMember.fullName}${includeMemberId && selectedMember.memberNo ? ` (ID: ${selectedMember.memberNo})` : ''}`
                      : '—'}
                  </span>
                  <span className="block text-[11px] text-[#525B68] mt-2">Anschrift</span>
                  <span className="text-[#14181F]">
                    {selectedMember?.address || 'Massiefen 1, 51399 Burscheid'}
                  </span>
                </div>
                <div className="sm:text-end bg-[#FDF2F2] border border-[#E3010B]/20 rounded-xl p-3 flex flex-col justify-center">
                  <span className="text-[11px] text-[#525B68]">
                    Betrag der Zuwendungen in Ziffern / in Buchstaben
                  </span>
                  <strong className="font-mono text-xl font-bold text-[#E3010B] tabular-nums mt-0.5">
                    {formatCurrency(effectiveCertAmount, 'de')}
                  </strong>
                  <span className="text-xs font-medium text-[#374151] mt-0.5">
                    {amountToGermanWords(effectiveCertAmount)}
                  </span>
                </div>
              </div>
            </div>

            {(certKind === 'sachspende' || (certKind === 'alle' && sachspendeDesc.trim())) && (
              <p className="text-xs bg-[#F8F9FA] border border-[#E2E5E9] rounded-xl px-4 py-2.5">
                <strong>Bezeichnung der Sachzuwendung:</strong> {sachspendeDesc.trim() || '—'}
              </p>
            )}

            {certItemizedLines.length > 0 && certKind !== 'beitrag' && (
              <table className="w-full text-xs border border-[#E2E5E9] rounded-xl overflow-hidden border-collapse">
                <thead className="bg-[#F8F9FA] text-[#525B68]">
                  <tr>
                    <th className="py-2 px-3 text-start border-b border-[#E2E5E9]">Datum</th>
                    <th className="py-2 px-3 text-start border-b border-[#E2E5E9]">Bezeichnung</th>
                    <th className="py-2 px-3 text-end border-b border-[#E2E5E9]">Betrag</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E5E9]">
                  {certItemizedLines.map((row, i) => (
                    <tr key={`${row.date}-${i}`}>
                      <td className="py-1.5 px-3 font-mono tabular-nums">{formatDateDisplay(row.date, 'de')}</td>
                      <td className="py-1.5 px-3 text-[#14181F]">{row.label}</td>
                      <td className="py-1.5 px-3 text-end font-mono font-semibold text-[#15803D] tabular-nums">
                        {formatCurrency(row.amount, 'de')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {/* Verzicht & Freistellung (Muster text) */}
            <div className="space-y-3 text-xs sm:text-[13px] text-[#374151]">
              <p>
                Es handelt sich <strong className="text-[#14181F]">nicht um den Verzicht</strong> auf Erstattung von Aufwendungen.
              </p>
              <p>
                Wir sind wegen Förderung Religiöser Zwecke durch letzten uns zugegangenen Freistellungsbescheid von{' '}
                {privateConfig.freistellungDatum || '30.04.2026'}{' '}
                {privateConfig.finanzamt || 'Finanzamts AG Leverkusen'}{' '}
                {privateConfig.vereinsregister || 'Reg Nr. 1231'} – St Nr.{' '}
                {privateConfig.steuernummer || '230 – 5724/2226'} Vorsteuer{' '}
                {privateConfig.freistellungZeitraum || '2022-2024'} nach § 5 Abs 1 Nr. 9 des Körperschaftssteuers
                Gesetz von der Körperschaftssteuer befreit.
              </p>
              <p>Es wird bestätigt, dass die Zuwendung nur zur Förderung Religiöser Zwecke verwendet wird.</p>
            </div>

            {/* Signature block: Ort/Datum label left, Burscheid'den + date centered above centered stamp & Muhasip */}
            <div className="pt-4 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 items-center text-xs">
                <p className="text-[#525B68]">Ort, Datum und Unterschrift des Zuwendungsempfängers</p>
                <p className="font-mono text-[#14181F] text-center">
                  Burscheid´den &nbsp;&nbsp; {formatDateDisplay(issueDate, 'de')}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 items-end pt-2">
                <div className="text-center">
                  <div className="border-t border-[#14181F] pt-2">
                    <p className="font-semibold text-sm text-[#14181F]">{chairmanName || 'Yasar Akbas'}</p>
                    <p className="text-xs text-[#525B68]">{chairmanTitle || 'Vorstandsvorsitzender'}</p>
                  </div>
                </div>
                <div className="relative text-center">
                  <div className="relative h-24 flex items-end justify-center">
                    {includeStamp && (
                      <img
                        src="/assets/ditib-burscheid-stamp.png"
                        alt="Stempel"
                        className="pointer-events-none select-none h-24 w-24 object-contain absolute bottom-0 left-1/2 -translate-x-1/2 z-10 opacity-85"
                        style={{
                          filter: 'sepia(1) saturate(8) hue-rotate(-52deg) brightness(0.86) contrast(1.15)',
                        }}
                      />
                    )}
                    {includeSignature && signatureDataUrl && (
                      <img
                        src={signatureDataUrl}
                        alt="Unterschrift"
                        className="max-h-16 max-w-[75%] w-auto object-contain -mb-1 relative z-20"
                      />
                    )}
                  </div>
                  <div className="border-t border-[#14181F] pt-2 relative z-10">
                    <p className="font-semibold text-sm text-[#14181F]">
                      i.V. {treasurerName || 'Murat Türksoy'}
                    </p>
                    <p className="text-xs text-[#525B68]">
                      {lang === 'de' ? 'Kassenwart / Bevollmächtigter' : 'Muhasip / Yetkili'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Hinweis footer (Muster text in original subtle style) */}
            <div className="pt-4 border-t border-[#E2E5E9] text-[10px] leading-snug text-[#525B68]">
              <p className="font-semibold text-[#374151] mb-0.5">Hinweis:</p>
              <p>
                Wer vorsätzlich oder grob fahrlässig eine unrichtige Zuwendungsbestätigung erstellt oder wer veranlasst,
                dass Zuwendungen nicht zu den in der Zuwendungsbestätigung angegebenen steuerbegünstigten Zwecken
                verwendet werden, haftet für die Steuer, die dem Fiskus durch einen etwaigen Abzug der Zuwendungen bei
                Zuwendungen (§ 10 b Abs. 4 EStG, § 9 Abs. 3 KStG, § 9 Nr. 5 GEWStG). Diese Bestätigung wird nicht als
                Nachweis für die steuerliche Berücksichtigung der Zuwendung anerkannt, wenn das Datum des
                Freistellungsbescheides länger als 5 Jahre zurückliegt (BMF vom 15.12.1994-BStB1 I s.884)
              </p>
            </div>
          </article>
        </div>
      )}

      {/* TAB 1: Member Finanzamt PDF Certificate (§ 10b combined donations + contributions) */}
      {subTab === 'member' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E2E5E9] p-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="flex-1 max-w-md">
              <label className="block text-xs font-medium text-[#525B68] mb-1.5">
                {t.selectMemberLabel}
              </label>
              <select
                value={selectedMemberId}
                onChange={(e) => setSelectedMemberId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-[#E2E5E9] bg-white text-[#14181F]"
              >
                <option value="">{t.selectMemberPlaceholder}</option>
                {sortedMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} {m.memberNo ? `(#${m.memberNo})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleGenerateMemberPdf}
                disabled={!selectedMember || busy}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] disabled:opacity-50 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                {t.generateMemberPdfBtn}
              </button>
            </div>
          </div>

          {selectedMember && memberTaxData && (
            <article className="bg-white border border-[#E2E5E9] p-6 sm:p-10 space-y-6 max-w-4xl">
              {/* Official Preview Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b-2 border-[#E3010B]">
                <div className="flex items-center gap-4">
                  <img
                    src="/assets/ditib-logo.png"
                    alt="DITIB"
                    className="h-12 w-auto object-contain"
                    referrerPolicy="no-referrer"
                  />
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#14181F]">
                      {publicConfig.clubName}
                    </h2>
                    <p className="text-xs text-[#525B68]">{publicConfig.legalName}</p>
                    <p className="text-xs text-[#525B68]">
                      {publicConfig.street}, {publicConfig.postalCity} · Tel: {publicConfig.phone}
                    </p>
                  </div>
                </div>
                <div className="text-xs text-[#525B68] sm:text-end font-mono tabular-nums">
                  <div>{privateConfig.finanzamt || 'Finanzamt'}</div>
                  <div>St.-Nr.: {privateConfig.steuernummer || '—'}</div>
                  <div>{privateConfig.vereinsregister || '—'}</div>
                </div>
              </div>

              <div>
                <h3 className="text-lg font-semibold text-[#14181F]">
                  Bestätigung über Geldzuwendungen / Mitgliedsbeiträge (§ 10b EStG)
                </h3>
                <p className="text-xs text-[#525B68] mt-1">{t.finanzamtPreviewNote}</p>
              </div>

              <div className="bg-[#F8F9FA] border border-[#E2E5E9] p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="block text-xs text-[#525B68]">Zuwendender (Mitglied)</span>
                  <span className="font-semibold text-[#14181F]">{selectedMember.fullName}</span>
                  <p className="text-xs text-[#525B68] mt-0.5">{selectedMember.address || '—'}</p>
                </div>
                <div className="sm:text-end">
                  <span className="block text-xs text-[#525B68]">Zeitraum</span>
                  <span className="font-mono font-semibold text-[#14181F] tabular-nums">
                    01.01.{year} – 31.12.{year}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-[#E2E5E9] border border-[#E2E5E9]">
                <div className="bg-white p-4">
                  <p className="text-xs text-[#525B68]">{t.memberContribTotal}</p>
                  <p className="font-mono text-xl font-semibold text-[#14181F] mt-1 tabular-nums">
                    {formatCurrency(memberTaxData.effectiveContribTotal, lang)}
                  </p>
                  <p className="text-[11px] text-[#525B68] mt-1 tabular-nums">
                    {memberTaxData.paidMonths.length}/12 ({selectedMember.paymentMethod === 'cash' ? t.payCash : t.payBank})
                  </p>
                </div>
                <div className="bg-white p-4">
                  <p className="text-xs text-[#525B68]">{t.memberDonationTotal}</p>
                  <p className="font-mono text-xl font-semibold text-[#14181F] mt-1 tabular-nums">
                    {formatCurrency(memberTaxData.donationTotal, lang)}
                  </p>
                  <p className="text-[11px] text-[#525B68] mt-1">
                    {memberTaxData.donationTxs.length}{' '}
                    {lang === 'de' ? 'Spende(n)' : lang === 'ar' ? 'تبرع' : 'Bağış'}
                  </p>
                </div>
                <div className="bg-[#FDF2F2] p-4">
                  <p className="text-xs text-[#525B68]">{t.memberGrandTotal}</p>
                  <p className="font-mono text-xl font-semibold text-[#E3010B] mt-1 tabular-nums">
                    {formatCurrency(memberTaxData.grandTotal, lang)}
                  </p>
                  <p className="text-[11px] text-[#525B68] mt-1">
                    {amountToGermanWords(memberTaxData.grandTotal)}
                  </p>
                </div>
              </div>

              <p className="text-xs text-[#525B68] leading-relaxed">{t.contribBreakdownNote}</p>

              {memberTaxData.donationTxs.length > 0 && (
                <table className="w-full text-xs border border-[#E2E5E9] border-collapse">
                  <thead className="bg-[#F8F9FA] text-[#525B68]">
                    <tr>
                      <th className="py-2 px-3 text-start border-b border-[#E2E5E9]">{t.dateLabel}</th>
                      <th className="py-2 px-3 text-start border-b border-[#E2E5E9]">{t.descriptionLabel}</th>
                      <th className="py-2 px-3 text-end border-b border-[#E2E5E9]">{t.amountLabel}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E5E9]">
                    {memberTaxData.donationTxs.map((d) => (
                      <tr key={d.id}>
                        <td className="py-2 px-3 font-mono tabular-nums" dir="ltr">
                          {formatDateDisplay(d.date, lang)}
                        </td>
                        <td className="py-2 px-3 text-[#14181F]">
                          {d.description || t.txCategories.donation}
                          {d.notes ? ` (${d.notes})` : ''}
                        </td>
                        <td className="py-2 px-3 text-end font-mono font-semibold text-[#15803D] tabular-nums">
                          {formatCurrency(d.amount, lang)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </article>
          )}
        </div>
      )}

      {/* TAB 2: Steuerberater EÜR Report */}
      {subTab === 'accountant' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E2E5E9] p-5 flex flex-wrap items-center justify-between gap-3">
            <select
              value={monthFilter === 'all' ? 'all' : String(monthFilter)}
              onChange={(e) => setMonthFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
              className="px-3 py-2 text-sm bg-white border border-[#E2E5E9] text-[#14181F]"
            >
              <option value="all">{t.allMonthsLabel}</option>
              {MONTH_KEYS.map((mk, i) => (
                <option key={mk} value={i + 1}>
                  {t.monthsLong[mk]}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => exportTransactionsCsv(periodTxs, year)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#14181F] bg-white border border-[#E2E5E9] hover:bg-[#F1F3F6] cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                {t.exportCsvBtn}
              </button>
              <button
                type="button"
                onClick={handleGenerateSteuerPdf}
                disabled={busy}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] disabled:opacity-60 cursor-pointer"
              >
                <FileDown className="w-4 h-4" />
                {t.generateSteuerPdfBtn}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-[#E2E5E9] border border-[#E2E5E9]">
            <div className="bg-white p-4">
              <p className="text-xs text-[#525B68]">{t.ideellerBereichLabel}</p>
              <p className="font-mono text-xl font-semibold text-[#15803D] mt-1 tabular-nums">
                {formatCurrency(eurSummary.ideell, lang)}
              </p>
            </div>
            <div className="bg-white p-4">
              <p className="text-xs text-[#525B68]">{t.zweckbetriebLabel}</p>
              <p className="font-mono text-xl font-semibold text-[#15803D] mt-1 tabular-nums">
                {formatCurrency(eurSummary.zweck, lang)}
              </p>
            </div>
            <div className="bg-white p-4">
              <p className="text-xs text-[#525B68]">{t.ausgabenBereichLabel}</p>
              <p className="font-mono text-xl font-semibold text-[#B91C1C] mt-1 tabular-nums">
                -{formatCurrency(eurSummary.totalOut, lang)}
              </p>
            </div>
            <div className="bg-white p-4">
              <p className="text-xs text-[#525B68]">{t.netBalanceLabel}</p>
              <p
                className={`font-mono text-xl font-semibold mt-1 tabular-nums ${
                  eurSummary.net >= 0 ? 'text-[#14181F]' : 'text-[#B91C1C]'
                }`}
              >
                {formatCurrency(eurSummary.net, lang)}
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#E2E5E9] overflow-x-auto">
            <table className="w-full text-sm border-collapse min-w-[560px]">
              <thead>
                <tr className="bg-[#F8F9FA] border-b border-[#E2E5E9] text-xs font-semibold text-[#525B68]">
                  <th className="py-3 px-4 text-start">{t.categoryLabel}</th>
                  <th className="py-3 px-3 text-center">#</th>
                  <th className="py-3 px-4 text-end">{t.amountLabel}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E5E9]">
                {[...eurSummary.byCat.entries()]
                  .sort((a, b) => {
                    const aInc = INCOME_CATEGORIES.includes(a[0] as typeof INCOME_CATEGORIES[number]);
                    const bInc = INCOME_CATEGORIES.includes(b[0] as typeof INCOME_CATEGORIES[number]);
                    if (aInc !== bInc) return aInc ? -1 : 1;
                    return a[0].localeCompare(b[0]);
                  })
                  .map(([cat, info]) => (
                    <tr key={cat} className="hover:bg-[#F8F9FA]">
                      <td className="py-3 px-4 font-medium text-[#14181F]">
                        {t.txCategories[cat as keyof typeof t.txCategories] || cat}
                      </td>
                      <td className="py-3 px-3 text-center font-mono text-xs text-[#525B68] tabular-nums">
                        {info.count}
                      </td>
                      <td
                        className={`py-3 px-4 text-end font-mono font-semibold tabular-nums ${
                          info.type === 'income' ? 'text-[#15803D]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {info.type === 'income' ? '+' : '-'}
                        {formatCurrency(info.amount, lang)}
                      </td>
                    </tr>
                  ))}
                {eurSummary.byCat.size === 0 && (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-sm text-[#525B68]">
                      {t.noRecordsLabel}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Scanned Receipts Bundle (Quittungen / Belege) */}
      {subTab === 'receipts' && (
        <div className="space-y-5">
          <div className="bg-white border border-[#E2E5E9] p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-[#14181F]">
              <span className="font-semibold">{t.receiptCountLabel}:</span>{' '}
              <span className="font-mono tabular-nums">{periodReceipts.length}</span>
            </div>
            <button
              type="button"
              onClick={handleGenerateBundle}
              disabled={periodReceipts.length === 0 || busy}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#E3010B] disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {t.generateBundlePdfBtn}
            </button>
          </div>

          {periodReceipts.length === 0 ? (
            <div className="bg-white border border-[#E2E5E9] p-10 text-center text-sm text-[#525B68]">
              {t.noReceiptsYet}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {periodReceipts
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((r) => (
                  <article key={r.id} className="bg-white border border-[#E2E5E9] flex flex-col">
                    <div className="aspect-[4/3] bg-[#F1F3F6] border-b border-[#E2E5E9] overflow-hidden flex items-center justify-center">
                      {r.imageDataUrl.startsWith('data:application/pdf') ? (
                        <div className="flex flex-col items-center justify-center gap-2 p-4 text-center">
                          <FileText className="w-12 h-12 text-[#E3010B]" />
                          <span className="text-xs font-bold text-[#14181F]">PDF</span>
                          <span className="text-[11px] font-mono text-[#525B68] break-all line-clamp-2">
                            {r.fileName || `Quittung_${r.date}.pdf`}
                          </span>
                        </div>
                      ) : (
                        <img
                          src={r.imageDataUrl}
                          alt={r.receiptNo || r.description || 'Quittung'}
                          className="w-full h-full object-contain"
                        />
                      )}
                    </div>
                    <div className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-mono text-[#525B68] tabular-nums">
                          {formatDateDisplay(r.date, lang)}
                          {r.receiptNo ? ` · #${r.receiptNo}` : ''}
                        </p>
                        <p className="text-sm font-semibold text-[#14181F] truncate">
                          {r.description || (r.category ? t.txCategories[r.category as keyof typeof t.txCategories] : 'Quittung')}
                        </p>
                        <p className="font-mono text-xs font-semibold text-[#B91C1C] tabular-nums">
                          {formatCurrency(r.amount, lang)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          generateReceiptPdf(
                            {
                              receiptNo: r.receiptNo,
                              date: r.date,
                              category: r.category || 'other_expense',
                              amount: r.amount,
                              description: r.description,
                              imageDataUrl: r.imageDataUrl,
                            },
                            publicConfig,
                            privateConfig,
                            r.fileName || `Quittung_${r.date}.pdf`,
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#14181F] border border-[#E2E5E9] hover:bg-[#F1F3F6] shrink-0 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        PDF
                      </button>
                    </div>
                  </article>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
