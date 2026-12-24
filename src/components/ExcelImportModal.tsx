import { useMemo, useRef, useState } from 'react';
import { Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import * as XLSX from 'xlsx';
import { todayIso } from '../lib/format';
import type { Language, Member, PaymentMethod } from '../types';

export type ImportedMemberDraft = Omit<
  Member,
  'id' | 'sortKey' | 'createdBy' | 'createdAt' | 'updatedAt'
> & { gender?: 'E' | 'K' };

interface ExcelImportModalProps {
  lang: Language;
  existingNames: Set<string>;
  onImport: (rows: ImportedMemberDraft[]) => Promise<void>;
  onClose: () => void;
}

const TXT: Record<
  Language,
  {
    title: string;
    subtitle: string;
    chooseFile: string;
    templateBtn: string;
    defaultFee: string;
    defaultMethod: string;
    defaultJoinYear: string;
    cash: string;
    bank: string;
    skipDuplicates: string;
    detectedRows: string;
    willImport: string;
    skippedDup: string;
    importBtn: string;
    importing: string;
    cancel: string;
    nameCol: string;
    phoneCol: string;
    joinCol: string;
    feeCol: string;
    payCol: string;
    noFileYet: string;
    parseError: string;
  }
> = {
  tr: {
    title: 'Excel ile Toplu Üye Yükle',
    subtitle: 'Yüzlerce üyeyi .xlsx, .xls veya .csv dosyasından tek seferde içe aktarın.',
    chooseFile: 'Excel Dosyası Seç',
    templateBtn: 'Örnek Şablon İndir',
    defaultFee: 'Varsayılan Aylık Aidat (€)',
    defaultMethod: 'Varsayılan Ödeme Şekli',
    defaultJoinYear: 'Varsayılan Üyelik Yılı',
    cash: 'Elden',
    bank: 'Banka',
    skipDuplicates: 'Aynı isimli kayıtlı üyeleri atla',
    detectedRows: 'Okunan satır',
    willImport: 'Eklenecek üye',
    skippedDup: 'Atlanan (mevcut)',
    importBtn: 'Üyeleri İçe Aktar',
    importing: 'Yükleniyor…',
    cancel: 'İptal',
    nameCol: 'Adı Soyadı',
    phoneCol: 'Telefon',
    joinCol: 'Üyelik Tarihi',
    feeCol: 'Aidat',
    payCol: 'Ödeme',
    noFileYet: 'Bir Excel dosyası seçin. Başlık satırı olmasa bile isim sütunu otomatik algılanır.',
    parseError: 'Dosya okunamadı. Lütfen geçerli bir Excel veya CSV dosyası seçin.',
  },
  de: {
    title: 'Mitglieder per Excel importieren',
    subtitle: 'Importieren Sie hunderte Mitglieder auf einmal aus einer .xlsx-, .xls- oder .csv-Datei.',
    chooseFile: 'Excel-Datei wählen',
    templateBtn: 'Vorlage herunterladen',
    defaultFee: 'Standard-Monatsbeitrag (€)',
    defaultMethod: 'Standard-Zahlungsart',
    defaultJoinYear: 'Standard-Eintrittsjahr',
    cash: 'Bar',
    bank: 'Bank',
    skipDuplicates: 'Bereits vorhandene Namen überspringen',
    detectedRows: 'Gefundene Zeilen',
    willImport: 'Zu importieren',
    skippedDup: 'Übersprungen',
    importBtn: 'Mitglieder importieren',
    importing: 'Importiert…',
    cancel: 'Abbrechen',
    nameCol: 'Name',
    phoneCol: 'Telefon',
    joinCol: 'Eintritt',
    feeCol: 'Beitrag',
    payCol: 'Zahlungsart',
    noFileYet: 'Wählen Sie eine Excel-Datei. Auch einfache Namenslisten ohne Kopfzeile werden erkannt.',
    parseError: 'Datei konnte nicht gelesen werden. Bitte gültige Excel- oder CSV-Datei wählen.',
  },
  ar: {
    title: 'استيراد الأعضاء من ملف Excel',
    subtitle: 'أضف مئات الأعضاء دفعة واحدة من ملف .xlsx أو .xls أو .csv.',
    chooseFile: 'اختيار ملف Excel',
    templateBtn: 'تنزيل نموذج جاهز',
    defaultFee: 'الاشتراك الشهري الافتراضي (€)',
    defaultMethod: 'طريقة الدفع الافتراضية',
    defaultJoinYear: 'سنة الانضمام الافتراضية',
    cash: 'نقداً',
    bank: 'بنك',
    skipDuplicates: 'تجاهل الأسماء الموجودة مسبقاً',
    detectedRows: 'الصفوف المقروءة',
    willImport: 'سيتم إضافتهم',
    skippedDup: 'مكرر (تم تجاهله)',
    importBtn: 'استيراد الأعضاء',
    importing: 'جارٍ الاستيراد…',
    cancel: 'إلغاء',
    nameCol: 'الاسم الكامل',
    phoneCol: 'الهاتف',
    joinCol: 'تاريخ الانضمام',
    feeCol: 'الاشتراك',
    payCol: 'الدفع',
    noFileYet: 'اختر ملف Excel. يتم التعرف على عمود الأسماء تلقائياً.',
    parseError: 'تعذرت قراءة الملف. يرجى اختيار ملف Excel أو CSV صالح.',
  },
};

function normHeader(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ç/g, 'c')
    .replace(/ä/g, 'a')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]/g, '');
}

function parseExcelDate(val: unknown, fallbackJoinYear: string): string {
  if (val === undefined || val === null || val === '') {
    return fallbackJoinYear ? `${fallbackJoinYear}-01-01` : todayIso();
  }
  if (typeof val === 'number' && val > 10000 && val < 90000) {
    // Excel serial date
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${String(parsed.y).padStart(4, '0')}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const s = String(val).trim();
  if (/^\d{4}$/.test(s)) return `${s}-01-01`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmY = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
  if (dmY) {
    return `${dmY[3]}-${dmY[2].padStart(2, '0')}-${dmY[1].padStart(2, '0')}`;
  }
  return fallbackJoinYear ? `${fallbackJoinYear}-01-01` : todayIso();
}

function parsePaymentMethod(val: unknown, fallback: PaymentMethod): PaymentMethod {
  const s = String(val || '').trim().toLowerCase();
  if (!s) return fallback;
  if (s.includes('bank') || s.includes('sepa') || s.includes('uberw') || s.includes('überw') || s.includes('havale') || s.includes('بنك')) {
    return 'bank';
  }
  if (s.includes('bar') || s.includes('elden') || s.includes('cash') || s.includes('nakit') || s.includes('نقد')) {
    return 'cash';
  }
  return fallback;
}

export function ExcelImportModal({
  lang,
  existingNames,
  onImport,
  onClose,
}: ExcelImportModalProps) {
  const tx = TXT[lang];
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [fileName, setFileName] = useState<string>('');
  const [rawRows, setRawRows] = useState<unknown[][]>([]);
  const [defaultFee, setDefaultFee] = useState('15');
  const [defaultMethod, setDefaultMethod] = useState<PaymentMethod>('cash');
  const [defaultJoinYear, setDefaultJoinYear] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) throw new Error('Empty workbook');
      const ws = wb.Sheets[firstSheet];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
      const nonEmpty = matrix.filter((row) =>
        Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== ''),
      );
      setRawRows(nonEmpty);
    } catch {
      setError(tx.parseError);
      setRawRows([]);
    }
  };

  const handleDownloadTemplate = () => {
    const headers =
      lang === 'de'
        ? [['Vor- und Nachname', 'Geschlecht', 'Telefon', 'Adresse', 'Geburtsdatum', 'Eintrittsjahr', 'Beitrag', 'Zahlungsart', 'Mitglieds-Nr.', 'E-Mail', 'Notiz']]
        : lang === 'ar'
        ? [['الاسم الكامل', 'الجنس', 'الهاتف', 'العنوان', 'تاريخ الميلاد', 'سنة الانضمام', 'الاشتراك', 'طريقة الدفع', 'رقم العضوية', 'البريد', 'ملاحظات']]
        : [['Adı Soyadı', 'Cinsiyet', 'Telefon', 'Adres', 'Doğum Tarihi', 'Üyelik Yılı', 'Aidat', 'Ödeme Şekli', 'Üye No', 'E-Posta', 'Not']];

    const sample =
      lang === 'de'
        ? [
            ['Ahmet Yılmaz', 'E', '0176 1234567', 'Massiefen 1, 51399 Burscheid', '1980-05-12', '2014', '15', 'Bank', '', '', ''],
            ['Ayşe Demir', 'K', '0176 7654321', 'Massiefen 2, 51399 Burscheid', '1985-03-20', '2016', '15', 'Bar', '', '', ''],
          ]
        : [
            ['Ahmet Yılmaz', 'E', '0176 1234567', 'Massiefen 1, 51399 Burscheid', '1980-05-12', '2014', '15', 'Banka', '', '', ''],
            ['Ayşe Demir', 'K', '0176 7654321', 'Massiefen 2, 51399 Burscheid', '1985-03-20', '2016', '15', 'Elden', '', '', ''],
          ];

    const ws = XLSX.utils.aoa_to_sheet([...headers, ...sample]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Mitglieder');
    XLSX.writeFile(wb, 'ditib-uye-sablon.xlsx');
  };

  const parsed = useMemo(() => {
    if (rawRows.length === 0) return { drafts: [] as ImportedMemberDraft[], skipped: 0, total: 0 };

    const firstRow = rawRows[0].map((c) => normHeader(String(c ?? '')));
    const headerKeywords = [
      'name', 'ad', 'adisoyadi', 'adsoyad', 'vorname', 'nachname', 'surname', 'firstname',
      'lastname', 'fullname', 'uye', 'telefon', 'tel', 'phone', 'adres', 'adresse', 'aidat',
      'beitrag', 'odeme', 'zahlungsart', 'tarih', 'jahr', 'yil', 'email',
    ];
    const hasHeader = firstRow.some((h) => headerKeywords.some((k) => h.includes(k)));
    const dataRows = hasHeader ? rawRows.slice(1) : rawRows;

    const findCol = (preds: string[]) =>
      hasHeader ? firstRow.findIndex((h) => preds.some((p) => h.includes(p))) : -1;

    const colFull = findCol(['adisoyadi', 'adsoyad', 'fullname', 'vorundnachname', 'name']);
    const colFirst = findCol(['vorname', 'firstname', 'adi']);
    const colLast = findCol(['nachname', 'lastname', 'surname', 'soyadi', 'soyad']);
    const colPhone = findCol(['telefon', 'tel', 'phone', 'handy', 'mobile']);
    const colAddr = findCol(['adres', 'adresse', 'address', 'strasse', 'street']);
    const colBirth = findCol(['dogum', 'geburt', 'birth']);
    const colJoin = findCol(['uyelik', 'kayit', 'eintritt', 'join', 'yil', 'jahr', 'year']);
    const colFee = findCol(['aidat', 'beitrag', 'fee', 'betrag']);
    const colPay = findCol(['odeme', 'zahlung', 'payment', 'method']);
    const colNo = findCol(['uyeno', 'mitgliedsnr', 'mitgliedsnummer', 'memberno', 'nr']);
    const colEmail = findCol(['email', 'eposta', 'mail']);
    const colBio = findCol(['biyografi', 'biografie', 'not', 'notes']);
    const colGender = findCol(['cinsiyet', 'geschlecht', 'gender', 'anrede', 'salutation']);

    const feeFallback = Math.max(0, Number(defaultFee.replace(',', '.')) || 0);
    const drafts: ImportedMemberDraft[] = [];
    const seenInFile = new Set<string>();
    let skipped = 0;

    for (const row of dataRows) {
      let fullName = '';
      if (colFirst >= 0 && colLast >= 0) {
        fullName = `${String(row[colFirst] ?? '').trim()} ${String(row[colLast] ?? '').trim()}`.trim();
      } else if (colFull >= 0) {
        fullName = String(row[colFull] ?? '').trim();
      } else {
        // Fallback: first non-empty text cell
        fullName = String(row[0] ?? '').trim();
      }
      fullName = fullName.replace(/\s+/g, ' ').slice(0, 140);
      if (!fullName) continue;

      const key = fullName.toLocaleLowerCase('tr');
      if (skipDuplicates && (existingNames.has(key) || seenInFile.has(key))) {
        skipped += 1;
        continue;
      }
      seenInFile.add(key);

      const rawFee = colFee >= 0 ? String(row[colFee] ?? '').replace(',', '.').replace(/[^\d.]/g, '') : '';
      const parsedFee = rawFee ? Number(rawFee) : feeFallback;

      const rawGender = colGender >= 0 ? String(row[colGender] ?? '').trim().toLowerCase() : '';
      const rawNo = colNo >= 0 ? String(row[colNo] ?? '').trim() : '';
      const isFemale =
        rawGender === 'k' ||
        rawGender === 'w' ||
        rawGender === 'f' ||
        rawGender.includes('kadin') ||
        rawGender.includes('kadın') ||
        rawGender.includes('frau') ||
        rawGender.includes('bayan') ||
        rawGender.includes('hanim') ||
        rawGender.includes('female') ||
        rawGender.includes('أنثى') ||
        rawNo.toUpperCase().startsWith('K');
      const gender: 'E' | 'K' = isFemale ? 'K' : 'E';

      drafts.push({
        memberNo: rawNo.slice(0, 40),
        gender,
        fullName,
        phone: colPhone >= 0 ? String(row[colPhone] ?? '').trim().slice(0, 60) : '',
        address: colAddr >= 0 ? String(row[colAddr] ?? '').trim().slice(0, 240) : '',
        birthDate: colBirth >= 0 && String(row[colBirth] ?? '').trim()
          ? parseExcelDate(row[colBirth], '')
          : '',
        email: colEmail >= 0 ? String(row[colEmail] ?? '').trim().slice(0, 160) : '',
        joinDate: parseExcelDate(colJoin >= 0 ? row[colJoin] : '', defaultJoinYear),
        status: 'active',
        monthlyFee: Number.isFinite(parsedFee) && parsedFee >= 0 && parsedFee <= 10000 ? parsedFee : feeFallback,
        paymentMethod: colPay >= 0 ? parsePaymentMethod(row[colPay], defaultMethod) : defaultMethod,
        biography: colBio >= 0 ? String(row[colBio] ?? '').trim().slice(0, 2000) : '',
        hasPhoto: false,
      });
    }

    return { drafts, skipped, total: dataRows.length };
  }, [rawRows, defaultFee, defaultMethod, defaultJoinYear, skipDuplicates, existingNames]);

  const handleConfirm = async () => {
    if (parsed.drafts.length === 0) return;
    setBusy(true);
    try {
      await onImport(parsed.drafts);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white border border-[#E2E5E9] rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E5E9]">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-[#15803D]" />
            <div>
              <h2 className="text-base font-bold text-[#14181F]">{tx.title}</h2>
              <p className="text-xs text-[#525B68]">{tx.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#525B68] hover:bg-[#F1F3F6] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Upload + Template */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              {tx.chooseFile}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#14181F] bg-white border border-[#E2E5E9] hover:bg-[#F1F3F6] rounded-xl cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {tx.templateBtn}
            </button>
            {fileName && <span className="text-xs font-mono text-[#525B68]">{fileName}</span>}
          </div>

          {error && (
            <div className="rounded-xl bg-[#FDF2F2] border border-[#E3010B]/40 px-4 py-3 text-xs text-[#B80009]">
              {error}
            </div>
          )}

          {/* Defaults */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F8F9FA] border border-[#E2E5E9] rounded-xl p-4">
            <div>
              <label className="block text-xs font-medium text-[#525B68] mb-1">
                {tx.defaultFee}
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                step="0.5"
                value={defaultFee}
                onChange={(e) => setDefaultFee(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E2E5E9] rounded-xl font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#525B68] mb-1">
                {tx.defaultMethod}
              </label>
              <select
                value={defaultMethod}
                onChange={(e) => setDefaultMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E2E5E9] rounded-xl"
              >
                <option value="cash">{tx.cash}</option>
                <option value="bank">{tx.bank}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#525B68] mb-1">
                {tx.defaultJoinYear}
              </label>
              <input
                type="number"
                min={1970}
                max={2035}
                value={defaultJoinYear}
                onChange={(e) => setDefaultJoinYear(e.target.value)}
                placeholder="2014"
                className="w-full px-3 py-2 text-sm bg-white border border-[#E2E5E9] rounded-xl font-mono tabular-nums"
              />
            </div>
            <label className="sm:col-span-3 inline-flex items-center gap-2 text-xs text-[#14181F] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
                className="w-4 h-4 accent-[#15803D]"
              />
              <span>{tx.skipDuplicates}</span>
            </label>
          </div>

          {/* Preview */}
          {rawRows.length === 0 ? (
            <p className="text-sm text-[#525B68] py-4 text-center">{tx.noFileYet}</p>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-4 text-xs font-semibold">
                <span className="text-[#525B68]">
                  {tx.detectedRows}: <strong className="font-mono text-[#14181F]">{parsed.total}</strong>
                </span>
                <span className="text-[#15803D]">
                  {tx.willImport}: <strong className="font-mono">{parsed.drafts.length}</strong>
                </span>
                <span className="text-[#B45309]">
                  {tx.skippedDup}: <strong className="font-mono">{parsed.skipped}</strong>
                </span>
              </div>

              <div className="border border-[#E2E5E9] rounded-xl overflow-x-auto max-h-64 overflow-y-auto">
                <table className="w-full text-xs border-collapse min-w-[520px]">
                  <thead className="bg-[#F8F9FA] sticky top-0 border-b border-[#E2E5E9] text-[#525B68]">
                    <tr>
                      <th className="py-2 px-3 text-start">{tx.nameCol}</th>
                      <th className="py-2 px-3 text-start">{tx.phoneCol}</th>
                      <th className="py-2 px-3 text-start">{tx.joinCol}</th>
                      <th className="py-2 px-3 text-end">{tx.feeCol}</th>
                      <th className="py-2 px-3 text-start">{tx.payCol}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E5E9]">
                    {parsed.drafts.slice(0, 25).map((r, i) => (
                      <tr key={`${r.fullName}-${i}`}>
                        <td className="py-2 px-3 font-medium text-[#14181F]">{r.fullName}</td>
                        <td className="py-2 px-3 font-mono text-[#525B68]">{r.phone || '—'}</td>
                        <td className="py-2 px-3 font-mono text-[#525B68]">{r.joinDate}</td>
                        <td className="py-2 px-3 font-mono text-end">{r.monthlyFee} €</td>
                        <td className="py-2 px-3 text-[#525B68]">
                          {r.paymentMethod === 'cash' ? tx.cash : tx.bank}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E5E9]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#14181F] border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] cursor-pointer"
            >
              {tx.cancel}
            </button>
            <button
              type="button"
              disabled={parsed.drafts.length === 0 || busy}
              onClick={handleConfirm}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl disabled:opacity-50 cursor-pointer"
            >
              {busy ? tx.importing : `${tx.importBtn} (${parsed.drafts.length})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
