import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Download, FileDown, FileSpreadsheet, FileText, Printer, Upload, X } from 'lucide-react';
import { YearSelector } from '../components/YearSelector';
import type { Translations } from '../i18n';
import {
  amountToGermanWords,
  formatCurrency,
  formatDateDisplay,
  todayIso,
} from '../lib/format';
import {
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
}

type ReportSubTab = 'beitrag' | 'member' | 'accountant' | 'receipts';

const CERT_SIG_STORAGE_KEY = 'ditib_cert_signature_v1';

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
}: ReportsPageProps) {
  const [subTab, setSubTab] = useState<ReportSubTab>('beitrag');
  const [selectedMemberId, setSelectedMemberId] = useState<string>(preselectedMemberId || '');
  const [monthFilter, setMonthFilter] = useState<number | 'all'>('all');
  const [busy, setBusy] = useState(false);

  // Bescheinigung über Mitgliedsbeitrag options
  const [salutation, setSalutation] = useState<'Herr / Frau' | 'Herr' | 'Frau'>('Herr / Frau');
  const [issueDate, setIssueDate] = useState<string>(todayIso());
  const [chairmanName, setChairmanName] = useState<string>(
    privateConfig.vorsitzenderName || 'Nihat Gökler',
  );
  const [chairmanTitle, setChairmanTitle] = useState<string>('(1. Vorsitzender)');
  const [amountOverride, setAmountOverride] = useState<string>('');
  const [includeStamp, setIncludeStamp] = useState<boolean>(true);
  const [includeMemberId, setIncludeMemberId] = useState<boolean>(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(() => {
    try {
      return localStorage.getItem(CERT_SIG_STORAGE_KEY) || null;
    } catch {
      return null;
    }
  });
  const sigInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (privateConfig.vorsitzenderName) {
      setChairmanName(privateConfig.vorsitzenderName);
    }
  }, [privateConfig.vorsitzenderName]);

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
      .filter((tx) => tx.year === year)
      .filter((tx) => (monthFilter === 'all' ? true : tx.month === monthFilter));
  }, [transactions, year, monthFilter]);

  const periodReceipts = useMemo(
    () => receipts.filter((r) => r.year === year),
    [receipts, year],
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
      .filter((x) => x.category === 'tea_house' || x.category === 'kermes_sales')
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

  const effectiveCertAmount = useMemo(() => {
    if (amountOverride.trim() !== '') {
      const parsed = Number(amountOverride.replace(',', '.'));
      if (Number.isFinite(parsed) && parsed >= 0) return parsed;
    }
    return memberTaxData?.effectiveContribTotal ?? 0;
  }, [amountOverride, memberTaxData]);

  const handleSignatureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      setSignatureDataUrl(url);
      try {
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
          chairmanName: chairmanName.trim() || 'Nihat Gökler',
          chairmanTitle: chairmanTitle.trim() || '(1. Vorsitzender)',
          includeStamp,
          includeMemberId,
          signatureDataUrl,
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

      {/* TAB 0: Bescheinigung über Mitgliedsbeitrag für das Finanzamt (Template matching user example) */}
      {subTab === 'beitrag' && (
        <div className="space-y-6">
          <div className="no-print bg-white border border-[#E2E5E9] rounded-2xl p-5 space-y-4">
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
                  {lang === 'de' ? 'Anrede' : lang === 'ar' ? 'اللقب' : 'Hitap'}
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

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'Betrag (€)' : lang === 'ar' ? 'المبلغ (€)' : 'Tutar (€)'}
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={amountOverride !== '' ? amountOverride : selectedMember ? String(memberTaxData?.effectiveContribTotal ?? 0) : ''}
                  onChange={(e) => setAmountOverride(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2.5 text-sm border border-[#E2E5E9] rounded-xl bg-[#F8F9FA] text-[#14181F] font-mono font-semibold tabular-nums"
                />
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

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pt-3 border-t border-[#E2E5E9]">
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'Vorsitzender' : lang === 'ar' ? 'رئيس الجمعية' : 'Başkan Adı'}
                </label>
                <input
                  type="text"
                  value={chairmanName}
                  onChange={(e) => setChairmanName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'Funktion' : lang === 'ar' ? 'الصفة' : 'Ünvan'}
                </label>
                <input
                  type="text"
                  value={chairmanTitle}
                  onChange={(e) => setChairmanTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                />
              </div>

              <div className="md:col-span-6 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#14181F]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeStamp}
                      onChange={(e) => setIncludeStamp(e.target.checked)}
                      className="w-4 h-4 accent-[#0B2D59]"
                    />
                    <span>{lang === 'de' ? 'Stempel' : lang === 'ar' ? 'الختم' : 'Mühür'}</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeMemberId}
                      onChange={(e) => setIncludeMemberId(e.target.checked)}
                      className="w-4 h-4 accent-[#0B2D59]"
                    />
                    <span>{lang === 'de' ? 'Mitglieds-ID' : lang === 'ar' ? 'رقم العضو' : 'Üye ID'}</span>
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
                    {lang === 'de' ? 'Unterschrift' : lang === 'ar' ? 'توقيع' : 'İmza Yükle'}
                  </button>
                  {signatureDataUrl && (
                    <button
                      type="button"
                      onClick={handleClearSignature}
                      className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-[#E3010B] hover:underline cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      {lang === 'de' ? 'Entfernen' : lang === 'ar' ? 'إزالة' : 'Kaldır'}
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
                    {lang === 'de' ? 'Drucken' : lang === 'ar' ? 'طباعة' : 'Yazdır'}
                  </button>
                  <button
                    type="button"
                    onClick={handleGenerateBeitragPdf}
                    disabled={!selectedMember || busy}
                    className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-[#0B2D59] hover:bg-[#092347] rounded-xl disabled:opacity-50 cursor-pointer"
                  >
                    <FileDown className="w-4 h-4" />
                    {lang === 'de' ? 'PDF herunterladen' : lang === 'ar' ? 'تنزيل PDF' : 'PDF İndir'}
                  </button>
                </div>
              </div>
            </div>

            {selectedMember && memberTaxData && (
              <div className="text-xs text-[#525B68] bg-[#F8F9FA] border border-[#E2E5E9] rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                <span>
                  {lang === 'de'
                    ? `Automatisch berechnet aus ${memberTaxData.paidMonths.length}/12 bezahlten Monaten (${formatCurrency(memberTaxData.matrixTotal, lang)}) & Kassenbuch (${formatCurrency(memberTaxData.ledgerContribTotal, lang)}).`
                    : lang === 'ar'
                    ? `تم الحساب تلقائياً من ${memberTaxData.paidMonths.length}/12 شهر مدفوع (${formatCurrency(memberTaxData.matrixTotal, lang)}) وسجل الصندوق (${formatCurrency(memberTaxData.ledgerContribTotal, lang)}).`
                    : `Otomatik hesaplandı: ${memberTaxData.paidMonths.length}/12 ödenmiş ay (${formatCurrency(memberTaxData.matrixTotal, lang)}) · Kasa kayıtları (${formatCurrency(memberTaxData.ledgerContribTotal, lang)}).`}
                </span>
                {selectedMember.memberNo && (
                  <span className="font-mono font-semibold text-[#0B2D59]">
                    ID: #{selectedMember.memberNo}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Live WYSIWYG Preview formatted in DIN A4 Hochformat (210 x 297 mm) */}
          <article
            dir="ltr"
            className="w-full min-w-0 bg-white border border-[#CFD5DE] shadow-sm rounded-md p-4 sm:p-10 md:p-14 max-w-[740px] min-h-0 sm:min-h-[960px] flex flex-col justify-between mx-auto text-[#14181F] print:border-0 print:shadow-none print:p-6 print:min-h-0"
            style={{ fontFamily: 'Georgia, "Times New Roman", Times, serif' }}
          >
            <div>
              {/* Header: Blue mosque silhouette + Navy serif title + address */}
              <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5 pb-4 border-b-[3px] border-[#0B2D59]">
                <img
                  src="/assets/ditib-mosque-header.png"
                  alt="DITIB Burscheid"
                  className="h-20 w-auto object-contain shrink-0"
                />
                <div className="text-center flex-1">
                  <h2 className="text-lg sm:text-xl font-bold text-[#0B2D59] leading-tight tracking-tight">
                    {publicConfig.legalName || 'DITIB-Burscheid Türkisch Islamischer Kultur Verein e. V.'}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#14181F] mt-1.5">
                    {publicConfig.street || 'Massiefen 1'}, {publicConfig.postalCity || '51399 Burscheid'} · Telefon:{' '}
                    {publicConfig.phone || '02174 63646'}
                  </p>
                </div>
              </div>

              {/* Title */}
              <div className="text-center mt-14 mb-14">
                <h3 className="text-2xl sm:text-3xl font-bold text-[#0F1216] tracking-tight">
                  Bescheinigung über Mitgliedsbeitrag
                </h3>
                <p className="text-lg sm:text-xl font-bold text-[#0F1216] mt-1.5">
                  für das Finanzamt
                </p>
              </div>

              {/* Body text with clean underlines */}
              <div className="space-y-6 text-base sm:text-lg leading-relaxed text-[#14181F]">
                <p>Hiermit wird bestätigt, dass der/die</p>

                <div className="flex flex-wrap items-baseline gap-2.5">
                  <strong className="font-bold whitespace-nowrap">{salutation}</strong>
                  <div className="flex-1 min-w-[140px] sm:min-w-[200px] border-b-[1.5px] border-[#14181F] px-2 sm:px-3 pb-0.5 font-bold text-base sm:text-xl break-words">
                    {selectedMember ? selectedMember.fullName : '\u00A0'}
                  </div>
                </div>
                {includeMemberId && selectedMember?.memberNo && (
                  <p className="text-xs text-[#525B68] font-mono -mt-4">
                    Mitglieds-ID: {selectedMember.memberNo}
                  </p>
                )}

                <p className="leading-[2.2] pt-2">
                  Mitglied unseres Vereins ist und im Jahr{' '}
                  <span className="inline-block min-w-[76px] text-center border-b-[1.5px] border-[#14181F] font-bold px-2 leading-tight">
                    {year}
                  </span>{' '}
                  einen Mitgliedsbeitrag in Höhe von{' '}
                  <span className="inline-block min-w-[118px] text-center border-b-[1.5px] border-[#14181F] font-bold px-3 leading-tight tabular-nums">
                    {selectedMember
                      ? new Intl.NumberFormat('de-DE', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        }).format(effectiveCertAmount)
                      : '\u00A0'}
                  </span>{' '}
                  € geleistet hat.
                </p>

                <p className="pt-4">
                  Der Mitgliedsbeitrag ist nach § 10b Abs. 1 EStG als Sonderausgabe steuerlich absetzbar.
                </p>
              </div>
            </div>

            {/* Footer: Date | Signature | Blue Circular Stamp */}
            <div className="mt-16 pt-8 space-y-6">
              <div className="text-base text-[#14181F]">
                {((publicConfig.postalCity || 'Burscheid').replace(/^\d+\s*/, '').trim() || 'Burscheid')}, den{' '}
                {formatDateDisplay(issueDate, 'de')}
              </div>

              <div className="flex flex-col sm:flex-row items-center sm:items-end justify-start gap-8">
                <div className="relative text-center w-64">
                  <div className="h-16 flex items-end justify-center pb-1 relative z-10">
                    {signatureDataUrl ? (
                      <img
                        src={signatureDataUrl}
                        alt=""
                        className="max-h-16 w-auto object-contain"
                      />
                    ) : null}
                  </div>
                  <div className="border-t-[1.5px] border-[#14181F] pt-1.5 relative z-10">
                    <div className="text-base font-bold text-[#14181F]">
                      {chairmanName || 'Nihat Gökler'}
                    </div>
                    <div className="text-sm text-[#14181F]">
                      {chairmanTitle || '(1. Vorsitzender)'}
                    </div>
                  </div>
                  {includeStamp && (
                    <img
                      src="/assets/ditib-burscheid-stamp.png"
                      alt="DITIB Burscheid Stamp"
                      className="pointer-events-none select-none h-32 w-32 sm:h-36 sm:w-36 object-contain absolute -top-6 left-1/2 -translate-x-1/2 z-20 opacity-85"
                      style={{
                        filter: 'sepia(1) saturate(8) hue-rotate(-52deg) brightness(0.86) contrast(1.15)',
                      }}
                    />
                  )}
                </div>
              </div>

              <p className="text-[11px] text-center text-[#6B7280] pt-6 border-t border-[#E5E7EB]">
                {publicConfig.legalName} · {publicConfig.street}, {publicConfig.postalCity} · Tel.: {publicConfig.phone}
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
                      <img
                        src={r.imageDataUrl}
                        alt={r.receiptNo || r.description || 'Quittung'}
                        className="w-full h-full object-contain"
                      />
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
