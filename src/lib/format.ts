import { type Language, MONTH_KEYS, type MemberYearPayment } from '../types';

export function formatCurrency(amount: number, lang: Language = 'de'): string {
  const locale = lang === 'tr' ? 'tr-TR' : lang === 'ar' ? 'ar-DE' : 'de-DE';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatCurrencyPlain(amount: number): string {
  return new Intl.NumberFormat('de-DE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatDateDisplay(iso: string, lang: Language = 'de'): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '—';
  const [y, m, d] = iso.split('-');
  if (lang === 'de' || lang === 'tr') return `${d}.${m}.${y}`;
  return `${y}-${m}-${d}`;
}

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function normalizeSortKey(fullName: string): string {
  return fullName
    .trim()
    .toLocaleLowerCase('tr')
    .replace(/\s+/g, ' ')
    .slice(0, 140);
}

export type MemberGender = 'E' | 'K' | 'C';

export function inferMemberGenderFromNo(raw?: string): MemberGender {
  const s = (raw || '').trim().toUpperCase();
  if (s.startsWith('C')) return 'C';
  if (s.startsWith('K') || s.startsWith('W') || s.startsWith('F')) return 'K';
  return 'E';
}

export function extractNumericMemberNo(raw?: string, prefix?: MemberGender): number {
  if (!raw) return 0;
  const trimmed = String(raw).trim().toUpperCase();
  if (prefix) {
    const startsC = trimmed.startsWith('C');
    const startsK = trimmed.startsWith('K') || trimmed.startsWith('W') || trimmed.startsWith('F');
    const startsE = trimmed.startsWith('E') || trimmed.startsWith('M');
    if (prefix === 'C' && !startsC) return 0;
    if (prefix === 'K' && !startsK) return 0;
    if (prefix === 'E' && (startsK || startsC)) return 0;
    if (prefix === 'E' && !startsE && /^\d+$/.test(trimmed)) {
      const num = parseInt(trimmed, 10);
      return Number.isFinite(num) && num > 0 ? num : 0;
    }
  }
  const match = trimmed.match(/\d+/g);
  if (!match || match.length === 0) return 0;
  const n = parseInt(match[match.length - 1], 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function formatMemberNo(num: number, prefix: MemberGender = 'E'): string {
  const safe = Math.max(1, Math.floor(num));
  return `${prefix}${String(safe).padStart(4, '0')}`;
}

export function getNextMemberNumber(
  members: Array<{ memberNo?: string }>,
  prefix: MemberGender = 'E',
): number {
  let max = 0;
  for (const m of members) {
    const n = extractNumericMemberNo(m.memberNo, prefix);
    if (n > max) max = n;
  }
  return max + 1;
}

export function calculateAge(birthDate?: string): number | null {
  if (!birthDate) return null;
  const s = birthDate.trim();
  let y = 0;
  let mo = 1;
  let d = 1;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const parts = s.split('-');
    y = Number(parts[0]);
    mo = Number(parts[1]);
    d = Number(parts[2]);
  } else if (/^\d{2}\.\d{2}\.\d{4}$/.test(s)) {
    const parts = s.split('.');
    d = Number(parts[0]);
    mo = Number(parts[1]);
    y = Number(parts[2]);
  } else {
    return null;
  }
  if (!y || y < 1900 || y > 2100) return null;
  const now = new Date();
  let age = now.getFullYear() - y;
  const mDiff = now.getMonth() + 1 - mo;
  if (mDiff < 0 || (mDiff === 0 && now.getDate() < d)) age -= 1;
  return age >= 0 && age <= 130 ? age : null;
}

export function countPaidMonths(payment?: MemberYearPayment): number {
  if (!payment?.months) return 0;
  return MONTH_KEYS.reduce((acc, k) => acc + (payment.months[k] ? 1 : 0), 0);
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const clean = (fullName || '').trim().replace(/\s+/g, ' ');
  if (!clean) return { firstName: '', lastName: '' };
  const idx = clean.lastIndexOf(' ');
  if (idx === -1) return { firstName: clean, lastName: '' };
  return {
    firstName: clean.slice(0, idx).trim(),
    lastName: clean.slice(idx + 1).trim(),
  };
}

export function joinFullName(firstName: string, lastName: string): string {
  return `${(firstName || '').trim()} ${(lastName || '').trim()}`.replace(/\s+/g, ' ').trim();
}

export function getTopMonthlyFees(
  members: Array<{ monthlyFee?: number }>,
  limit = 8,
): number[] {
  const FALLBACK_FEES = [10, 15, 20, 25, 30, 40, 50, 100];
  const counts = new Map<number, number>();
  for (const m of members) {
    const val = Math.round((Number(m.monthlyFee) || 0) * 100) / 100;
    if (val >= 10) {
      counts.set(val, (counts.get(val) || 0) + 1);
    }
  }
  const ranked = Array.from(counts.entries())
    .sort((a, b) => (b[1] !== a[1] ? b[1] - a[1] : a[0] - b[0]))
    .map(([fee]) => fee);

  const result: number[] = [];
  for (const f of [...ranked, ...FALLBACK_FEES]) {
    if (!result.includes(f)) result.push(f);
    if (result.length >= limit) break;
  }
  return result.sort((a, b) => a - b);
}

export function compressImageFileToDataUrl(
  fileOrBlob: Blob,
  maxWidth = 360,
  maxHeight = 360,
  quality = 0.78,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Image read failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image decode failed'));
      img.onload = () => {
        let { width, height } = img;
        const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 420000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.55);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(fileOrBlob);
  });
}

// German number in words for official Zuwendungsbestätigung amount line
export function amountToGermanWords(amount: number): string {
  const euros = Math.floor(Math.max(0, amount));
  const cents = Math.round((Math.max(0, amount) - euros) * 100);

  const units = ['', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun'];
  const teens = [
    'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn',
    'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn',
  ];
  const tens = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];

  const under1000 = (n: number): string => {
    if (n === 0) return '';
    if (n < 10) return units[n];
    if (n < 20) return teens[n - 10];
    if (n < 100) {
      const t = Math.floor(n / 10);
      const u = n % 10;
      if (u === 0) return tens[t];
      return `${u === 1 ? 'ein' : units[u]}und${tens[t]}`;
    }
    const h = Math.floor(n / 100);
    const rest = n % 100;
    const hWord = h === 1 ? 'einhundert' : `${units[h]}hundert`;
    return `${hWord}${under1000(rest)}`;
  };

  let words = 'null';
  if (euros > 0) {
    const thousands = Math.floor(euros / 1000);
    const rem = euros % 1000;
    const thPart =
      thousands === 0 ? '' : thousands === 1 ? 'eintausend' : `${under1000(thousands)}tausend`;
    words = `${thPart}${under1000(rem)}`;
  }

  const capitalized = words.charAt(0).toUpperCase() + words.slice(1);
  return cents > 0
    ? `${capitalized} Euro und ${String(cents).padStart(2, '0')} Cent`
    : `${capitalized} Euro`;
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
