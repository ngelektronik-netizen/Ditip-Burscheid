import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  type CashTransaction,
  getKontenklasseCode,
  INCOME_CATEGORIES,
  type Member,
  type MemberYearPayment,
  MONTH_KEYS,
  type PrivateConfig,
  type PublicConfig,
  type ReceiptRecord,
  resolveKontenInfo,
  SKR_ACCOUNTS,
} from '../types';
import { formatLedgerNotesDisplay, isIncludedInFinanzamt } from './finance';
import { amountToGermanWords, formatCurrencyPlain, formatDateDisplay, triggerFileDownload } from './format';

// jsPDF standard Helvetica handles Latin-1 (German ä, ö, ü, ß, €) cleanly.
// Transliterate Turkish-only glyphs (ş, ğ, ı, İ) so no garbled boxes appear in PDF output.
function pdfSafe(text: string | undefined | null): string {
  if (!text) return '';
  return String(text)
    .replace(/ğ/g, 'g')
    .replace(/Ğ/g, 'G')
    .replace(/ş/g, 's')
    .replace(/Ş/g, 'S')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'I')
    .replace(/€/g, 'EUR')
    .replace(/[–—]/g, '-')
    .replace(/[“”„]/g, '"')
    .replace(/[’‘]/g, "'");
}

let cachedLogoDataUrl: string | null = null;
let cachedMosqueHeaderDataUrl: string | null = null;
let cachedStampDataUrl: string | null = null;

async function fetchImageAsDataUrl(path: string): Promise<string | null> {
  try {
    const resp = await fetch(path);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

let cachedLogoJpegDataUrl: string | null = null;

async function flattenToJpegDataUrl(
  dataUrl: string,
  maxW: number,
  maxH: number,
  quality = 0.8,
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const scale = Math.min(1, maxW / Math.max(img.width, 1), maxH / Math.max(img.height, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

async function getLogoDataUrl(): Promise<string | null> {
  if (cachedLogoDataUrl) return cachedLogoDataUrl;
  cachedLogoDataUrl = await fetchImageAsDataUrl('/assets/ditib-logo.png');
  return cachedLogoDataUrl;
}

async function getLogoJpegDataUrl(): Promise<string | null> {
  if (cachedLogoJpegDataUrl) return cachedLogoJpegDataUrl;
  const raw = await getLogoDataUrl();
  if (!raw) return null;
  cachedLogoJpegDataUrl = await flattenToJpegDataUrl(raw, 280, 160, 0.82);
  return cachedLogoJpegDataUrl;
}

async function getMosqueHeaderDataUrl(): Promise<string | null> {
  if (cachedMosqueHeaderDataUrl) return cachedMosqueHeaderDataUrl;
  cachedMosqueHeaderDataUrl = await fetchImageAsDataUrl('/assets/ditib-mosque-header.png');
  return cachedMosqueHeaderDataUrl;
}

async function tintImageToRed(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const maxDim = 340;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a > 20) {
            const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            if (lum < 0.88) {
              // Map dark/ink pixels into rich DITIB red (#C81018)
              const strength = Math.max(0, Math.min(1, 1 - lum * 0.65));
              data[i] = Math.round(205 - (1 - strength) * 20);
              data[i + 1] = Math.round(18 + (1 - strength) * 65);
              data[i + 2] = Math.round(24 + (1 - strength) * 65);
            }
          }
        }
        ctx.putImageData(imageData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

async function getStampDataUrl(): Promise<string | null> {
  if (cachedStampDataUrl) return cachedStampDataUrl;
  const raw = await fetchImageAsDataUrl('/assets/ditib-burscheid-stamp.png');
  if (!raw) return null;
  cachedStampDataUrl = await tintImageToRed(raw);
  return cachedStampDataUrl;
}

async function addPdfLetterhead(
  doc: jsPDF,
  publicConfig: PublicConfig,
  privateConfig: PrivateConfig | null,
  documentTitle: string,
  subtitle?: string,
  titleOffsetY?: number,
): Promise<number> {
  const logo = await getLogoJpegDataUrl();
  if (logo) {
    doc.addImage(logo, sigDataUrlFormat(logo), 15, 12, 34, 19);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(20, 24, 31);
  doc.text(pdfSafe(publicConfig.clubName), 54, 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(70, 78, 90);
  doc.text(pdfSafe(publicConfig.legalName), 54, 22);
  doc.text(
    pdfSafe(`${publicConfig.street}, ${publicConfig.postalCity} · Tel.: ${publicConfig.phone} · Fax: 02174 8966747`),
    54,
    26.5,
  );
  if (privateConfig?.steuernummer || privateConfig?.finanzamt) {
    doc.text(
      pdfSafe(
        `Finanzamt: ${privateConfig.finanzamt || '-'} · St.-Nr.: ${privateConfig.steuernummer || '-'}`,
      ),
      54,
      31,
    );
  }

  // Crimson hairline rule
  doc.setDrawColor(200, 16, 24);
  doc.setLineWidth(0.6);
  doc.line(15, 36, 195, 36);

  const titleY = titleOffsetY ?? 45;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(20, 24, 31);
  doc.text(pdfSafe(documentTitle), 15, titleY);

  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(90, 98, 110);
    doc.text(pdfSafe(subtitle), 15, titleY + 5.5);
    return titleY + 12;
  }

  return titleY + 7;
}

const DE_CATEGORY_LABELS: Record<string, string> = {
  tea_house: 'Teestube / Cay Ocagi',
  contribution_cash: 'Mitgliedsbeitrag (Bar)',
  contribution_bank: 'Mitgliedsbeitrag (Bank)',
  donation: 'Spende',
  kermes_sales: 'Verkauf & Kermes',
  other_income: 'Sonstige Einnahmen',
  canteen_expense: 'Kantine / Teestube',
  building_expense: 'Gebaeude & Betrieb',
  staff_expense: 'Personal / Imam',
  admin_expense: 'Buero & Steuerberater',
  education_expense: 'Bildung & Veranstaltungen',
  other_expense: 'Sonstige Ausgaben',
};

export function isPdfDataUrl(dataUrl?: string | null): boolean {
  return Boolean(dataUrl && dataUrl.startsWith('data:application/pdf'));
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const header = parts[0] || '';
  const b64 = parts[1] || '';
  const mimeMatch = header.match(/data:([^;]+);base64/);
  const mime = mimeMatch ? mimeMatch[1] : 'application/pdf';
  const binary = atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function generateReceiptPdf(
  receipt: {
    receiptNo?: string;
    date: string;
    category: string;
    amount: number;
    description?: string;
    imageDataUrl: string;
  },
  publicConfig: PublicConfig,
  privateConfig: PrivateConfig | null,
  downloadName?: string,
): Promise<Blob> {
  if (isPdfDataUrl(receipt.imageDataUrl)) {
    const blob = dataUrlToBlob(receipt.imageDataUrl);
    if (downloadName) {
      triggerFileDownload(blob, downloadName.endsWith('.pdf') ? downloadName : `${downloadName}.pdf`);
    }
    return blob;
  }
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const yStart = await addPdfLetterhead(
    doc,
    publicConfig,
    privateConfig,
    'Belegnachweis / Quittung (Kassenbon)',
    `Ausgestellt fuer Steuerberater / Finanzamt · Erstellt am ${formatDateDisplay(
      new Date().toISOString().slice(0, 10),
      'de',
    )}`,
  );

  autoTable(doc, {
    startY: yStart,
    margin: { left: 15, right: 15 },
    theme: 'grid',
    styles: { fontSize: 9.5, cellPadding: 3, textColor: [20, 24, 31] },
    headStyles: { fillColor: [241, 243, 246], textColor: [20, 24, 31], fontStyle: 'bold' },
    head: [['Beleg-Nr.', 'Datum', 'Kategorie', 'Betrag']],
    body: [
      [
        pdfSafe(receipt.receiptNo || '-'),
        pdfSafe(formatDateDisplay(receipt.date, 'de')),
        pdfSafe(DE_CATEGORY_LABELS[receipt.category] || receipt.category),
        pdfSafe(formatCurrencyPlain(receipt.amount).replace('€', 'EUR')),
      ],
    ],
  });

  const afterTableY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? yStart + 20;

  if (receipt.description) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(40, 46, 56);
    doc.text(pdfSafe(`Beschreibung: ${receipt.description}`), 15, afterTableY + 8);
  }

  // Fit receipt image cleanly within remaining A4 height
  const imgTop = afterTableY + (receipt.description ? 14 : 8);
  const maxW = 180;
  const maxH = Math.max(80, 275 - imgTop);

  try {
    const imgProps = doc.getImageProperties(receipt.imageDataUrl);
    const ratio = Math.min(maxW / imgProps.width, maxH / imgProps.height);
    const drawW = imgProps.width * ratio;
    const drawH = imgProps.height * ratio;
    const drawX = 15 + (maxW - drawW) / 2;
    doc.setDrawColor(210, 214, 220);
    doc.rect(drawX - 1, imgTop - 1, drawW + 2, drawH + 2);
    doc.addImage(receipt.imageDataUrl, 'JPEG', drawX, imgTop, drawW, drawH);
  } catch {
    doc.text('Belegbild konnte nicht eingebettet werden.', 15, imgTop + 10);
  }

  doc.setFontSize(8);
  doc.setTextColor(120, 126, 136);
  doc.text(
    pdfSafe(`${publicConfig.legalName} · ${publicConfig.street}, ${publicConfig.postalCity}`),
    15,
    287,
  );

  const blob = doc.output('blob');
  if (downloadName) {
    triggerFileDownload(blob, downloadName);
  }
  return blob;
}

export async function generateReceiptBundlePdf(
  receipts: ReceiptRecord[],
  year: number,
  publicConfig: PublicConfig,
  privateConfig: PrivateConfig | null,
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const sorted = [...receipts].sort((a, b) => a.date.localeCompare(b.date));

  const yStart = await addPdfLetterhead(
    doc,
    publicConfig,
    privateConfig,
    `Belegsammlung ${year} (Quittungen / Kassenbons)`,
    `Gesamtanzahl Belege: ${sorted.length} · Fuer Steuerberater und Finanzamt`,
  );

  autoTable(doc, {
    startY: yStart,
    margin: { left: 15, right: 15 },
    theme: 'striped',
    styles: { fontSize: 9, cellPadding: 2.5 },
    headStyles: { fillColor: [20, 24, 31], textColor: [255, 255, 255] },
    head: [['Nr.', 'Beleg-Nr.', 'Datum', 'Kategorie', 'Beschreibung', 'Betrag']],
    body: sorted.map((r, idx) => [
      String(idx + 1),
      pdfSafe(r.receiptNo || '-'),
      formatDateDisplay(r.date, 'de'),
      pdfSafe(DE_CATEGORY_LABELS[r.category || ''] || r.category || '-'),
      pdfSafe(r.description || '-'),
      pdfSafe(formatCurrencyPlain(r.amount).replace('€', 'EUR')),
    ]),
  });

  for (let i = 0; i < sorted.length; i += 1) {
    const r = sorted[i];
    doc.addPage();
    const topY = await addPdfLetterhead(
      doc,
      publicConfig,
      privateConfig,
      `Beleg ${i + 1} / ${sorted.length} · ${r.receiptNo || 'Ohne Nr.'}`,
      `${formatDateDisplay(r.date, 'de')} · ${DE_CATEGORY_LABELS[r.category || ''] || r.category || ''} · ${formatCurrencyPlain(r.amount).replace('€', 'EUR')}`,
    );
    if (r.description) {
      doc.setFontSize(9.5);
      doc.setTextColor(40, 46, 56);
      doc.text(pdfSafe(`Beschreibung: ${r.description}`), 15, topY + 2);
    }
    const imgTop = topY + (r.description ? 8 : 2);
    const maxW = 180;
    const maxH = 272 - imgTop;
    if (isPdfDataUrl(r.imageDataUrl)) {
      doc.setDrawColor(210, 214, 220);
      doc.setFillColor(248, 249, 250);
      doc.rect(15, imgTop, maxW, 38, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(20, 24, 31);
      doc.text('PDF-Beleg separat hinterlegt', 22, imgTop + 14);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(82, 91, 104);
      doc.text(pdfSafe(`Dateiname: ${r.fileName || `Quittung_${r.date}.pdf`}`), 22, imgTop + 24);
      doc.text('Bitte laden Sie diese Original-PDF-Datei in der Belegübersicht herunter.', 22, imgTop + 31);
    } else {
      try {
        const imgProps = doc.getImageProperties(r.imageDataUrl);
        const ratio = Math.min(maxW / imgProps.width, maxH / imgProps.height);
        const drawW = imgProps.width * ratio;
        const drawH = imgProps.height * ratio;
        const drawX = 15 + (maxW - drawW) / 2;
        doc.setDrawColor(210, 214, 220);
        doc.rect(drawX - 1, imgTop - 1, drawW + 2, drawH + 2);
        doc.addImage(r.imageDataUrl, 'JPEG', drawX, imgTop, drawW, drawH);
      } catch {
        doc.text('Bild konnte nicht dargestellt werden.', 15, imgTop + 10);
      }
    }
  }

  doc.save(`Ditib-Burscheid-Belegsammlung-${year}.pdf`);
}

export async function generateMemberTaxPdf(
  member: Member,
  year: number,
  payment: MemberYearPayment | undefined,
  memberContribTxs: CashTransaction[],
  memberDonationTxs: CashTransaction[],
  publicConfig: PublicConfig,
  privateConfig: PrivateConfig | null,
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const paidMonths = MONTH_KEYS.filter((k) => Boolean(payment?.months?.[k]));
  const matrixContribTotal = paidMonths.length * (member.monthlyFee || 0);
  const ledgerContribTotal = memberContribTxs.reduce((s, t) => s + t.amount, 0);
  const effectiveContribTotal = Math.max(matrixContribTotal, ledgerContribTotal);
  const donationTotal = memberDonationTxs.reduce((s, t) => s + t.amount, 0);
  const grandTotal = effectiveContribTotal + donationTotal;

  const yStart = await addPdfLetterhead(
    doc,
    publicConfig,
    privateConfig,
    'Bestaetigung ueber Geldzuwendungen / Mitgliedsbeitraege',
    `im Sinne des § 10b des Einkommensteuergesetzes (Kalenderjahr ${year})`,
  );

  // Recipient block (Zuwendender)
  doc.setDrawColor(210, 214, 220);
  doc.setFillColor(248, 249, 250);
  doc.rect(15, yStart, 180, 24, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(95, 102, 112);
  doc.text('Name und Anschrift des Zuwendenden (Mitglied):', 19, yStart + 6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(20, 24, 31);
  doc.text(pdfSafe(member.fullName), 19, yStart + 12.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    pdfSafe(`${member.address || 'Anschrift nicht hinterlegt'}${member.memberNo ? ` · Mitglieds-Nr.: ${member.memberNo}` : ''}`),
    19,
    yStart + 18.5,
  );

  // Amount summary box
  const amtY = yStart + 30;
  doc.setDrawColor(200, 16, 24);
  doc.setLineWidth(0.4);
  doc.rect(15, amtY, 180, 20);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(95, 102, 112);
  doc.text('Betrag in Ziffern', 19, amtY + 6);
  doc.text('Betrag in Buchstaben', 72, amtY + 6);
  doc.text('Zeitraum', 162, amtY + 6);

  doc.setFontSize(12);
  doc.setTextColor(20, 24, 31);
  doc.text(pdfSafe(formatCurrencyPlain(grandTotal).replace('€', 'EUR')), 19, amtY + 14);
  doc.setFontSize(9.5);
  doc.text(pdfSafe(amountToGermanWords(grandTotal)), 72, amtY + 14, { maxWidth: 85 });
  doc.text(pdfSafe(`01.01. - 31.12.${year}`), 162, amtY + 14);

  // Breakdown table
  const rows: Array<[string, string, string, string]> = [];
  rows.push([
    'Mitgliedsbeitrag',
    pdfSafe(
      paidMonths.length > 0
        ? `Bezahlte Monate: ${paidMonths.join(', ')} (${member.paymentMethod === 'cash' ? 'Bar' : 'Bank'})`
        : 'Beitraege lt. Kassenbuch',
    ),
    String(year),
    pdfSafe(formatCurrencyPlain(effectiveContribTotal).replace('€', 'EUR')),
  ]);

  memberDonationTxs.forEach((tx) => {
    rows.push([
      'Spende',
      pdfSafe(`${tx.description || 'Allgemeine Spende'}${tx.notes ? ` (${tx.notes})` : ''}`),
      formatDateDisplay(tx.date, 'de'),
      pdfSafe(formatCurrencyPlain(tx.amount).replace('€', 'EUR')),
    ]);
  });

  if (memberDonationTxs.length === 0) {
    rows.push(['Spende', 'Keine gesonderten Spenden verbucht', String(year), '0,00 EUR']);
  }

  autoTable(doc, {
    startY: amtY + 26,
    margin: { left: 15, right: 15 },
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 3, textColor: [20, 24, 31] },
    headStyles: { fillColor: [241, 243, 246], textColor: [20, 24, 31], fontStyle: 'bold' },
    head: [['Art der Zuwendung', 'Hinweis / Zeitraum', 'Datum / Jahr', 'Betrag']],
    body: rows,
    foot: [['Gesamtbetrag', '', '', pdfSafe(formatCurrencyPlain(grandTotal).replace('€', 'EUR'))]],
    footStyles: { fillColor: [253, 242, 242], textColor: [20, 24, 31], fontStyle: 'bold' },
  });

  const afterTableY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? amtY + 65;

  // Official legal text for German Finanzamt
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(55, 62, 72);

  const legalParagraphs = [
    `Es wird bestaetigt, dass die Zuwendung nur zur Foerderung (${pdfSafe(
      privateConfig?.beguenstigterZweck || 'der Religion sowie mildtaetiger und kultureller Zwecke',
    )}) verwendet wird.`,
    `Wir sind wegen Foerderung gemeinnuetziger Zwecke nach dem Freistellungsbescheid des ${pdfSafe(
      privateConfig?.finanzamt || 'Finanzamt Leverkusen',
    )}, St.-Nr. ${pdfSafe(privateConfig?.steuernummer || '______________')}, vom ${pdfSafe(
      privateConfig?.freistellungDatum || '__________'
    )} fuer den letzten Veranlagungszeitraum ${pdfSafe(
      privateConfig?.freistellungZeitraum || '__________'
    )} nach § 5 Abs. 1 Nr. 9 des Koerperschaftsteuergesetzes von der Koerperschaftsteuer befreit.`,
    `Vereinsregister: ${pdfSafe(privateConfig?.vereinsregister || '__________')} (${pdfSafe(
      privateConfig?.amtsgericht || 'Amtsgericht Koeln'
    )}). Satzung vom: ${pdfSafe(privateConfig?.satzungDatum || '__________')}.`,
    'Hinweis: Diese Bescheinigung dient als Nachweis fuer die Steuererklaerung beim Finanzamt. Bitte pruefen Sie vor der Einreichung die eingetragenen Freistellungsdaten und unterschreiben Sie im Original.',
  ];

  let textY = afterTableY + 10;
  for (const para of legalParagraphs) {
    const lines = doc.splitTextToSize(para, 180) as string[];
    doc.text(lines, 15, textY);
    textY += lines.length * 4.2 + 3.5;
  }

  // Signature lines
  const sigY = Math.max(textY + 16, 240);
  doc.setDrawColor(120, 126, 136);
  doc.setLineWidth(0.3);
  doc.line(15, sigY, 90, sigY);
  doc.line(115, sigY, 195, sigY);

  doc.setFontSize(8.5);
  doc.setTextColor(70, 78, 90);
  doc.text(
    pdfSafe(`Burscheid, den ${formatDateDisplay(new Date().toISOString().slice(0, 10), 'de')}`),
    15,
    sigY + 5,
  );
  doc.text(pdfSafe('Ort, Datum'), 15, sigY + 9);

  doc.text(
    pdfSafe(
      `${privateConfig?.vorsitzenderName || '1. Vorsitzender'} / ${privateConfig?.kassiererName || 'Kassierer'}`,
    ),
    115,
    sigY + 5,
  );
  doc.text('Unterschrift des Vereins / Stempel', 115, sigY + 9);

  doc.setFontSize(7.5);
  doc.setTextColor(125, 132, 142);
  doc.text(
    pdfSafe(`${publicConfig.legalName} · ${publicConfig.street}, ${publicConfig.postalCity} · Tel. ${publicConfig.phone} · Fax: 02174 8966747`),
    15,
    287,
  );

  const safeFile = member.fullName.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Zuwendungsbestaetigung-${safeFile}-${year}.pdf`);
}

export async function generateSteuerberaterReportPdf(
  year: number,
  monthFilter: number | 'all',
  transactions: CashTransaction[],
  receipts: ReceiptRecord[],
  publicConfig: PublicConfig,
  privateConfig: PrivateConfig | null,
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const periodLabel =
    monthFilter === 'all'
      ? `Gesamtjahr ${year}`
      : `${String(monthFilter).padStart(2, '0')}/${year}`;

  const yStart = await addPdfLetterhead(
    doc,
    publicConfig,
    privateConfig,
    `Einnahmen-Ueberschuss-Rechnung (EUeR) · ${periodLabel}`,
    `Kassenbericht fuer Steuerberater / Finanzamt · Erstellt am ${formatDateDisplay(
      new Date().toISOString().slice(0, 10),
      'de',
    )}`,
  );

  const taxFiltered = transactions.filter((t) => isIncludedInFinanzamt(t));
  const incomes = taxFiltered.filter((t) => t.type === 'income');
  const expenses = taxFiltered.filter((t) => t.type === 'expense');

  const totalIncome = incomes.reduce((s, t) => s + t.amount, 0);
  const totalExpense = expenses.reduce((s, t) => s + t.amount, 0);
  const net = totalIncome - totalExpense;
  const cashIn = incomes.filter((t) => t.paymentMethod === 'cash').reduce((s, t) => s + t.amount, 0);
  const bankIn = incomes.filter((t) => t.paymentMethod === 'bank').reduce((s, t) => s + t.amount, 0);
  const cashOut = expenses.filter((t) => t.paymentMethod === 'cash').reduce((s, t) => s + t.amount, 0);
  const bankOut = expenses.filter((t) => t.paymentMethod === 'bank').reduce((s, t) => s + t.amount, 0);

  // KPI Overview Table
  autoTable(doc, {
    startY: yStart,
    margin: { left: 15, right: 15 },
    theme: 'grid',
    styles: { fontSize: 9.5, cellPadding: 3 },
    headStyles: { fillColor: [20, 24, 31], textColor: [255, 255, 255] },
    head: [['Kennzahl', 'Bar (Kasse)', 'Bank (Konto)', 'Gesamt']],
    body: [
      [
        'Einnahmen',
        pdfSafe(formatCurrencyPlain(cashIn).replace('€', 'EUR')),
        pdfSafe(formatCurrencyPlain(bankIn).replace('€', 'EUR')),
        pdfSafe(formatCurrencyPlain(totalIncome).replace('€', 'EUR')),
      ],
      [
        'Ausgaben',
        pdfSafe(formatCurrencyPlain(cashOut).replace('€', 'EUR')),
        pdfSafe(formatCurrencyPlain(bankOut).replace('€', 'EUR')),
        pdfSafe(formatCurrencyPlain(totalExpense).replace('€', 'EUR')),
      ],
      [
        'Jahresergebnis / Saldo',
        pdfSafe(formatCurrencyPlain(cashIn - cashOut).replace('€', 'EUR')),
        pdfSafe(formatCurrencyPlain(bankIn - bankOut).replace('€', 'EUR')),
        pdfSafe(formatCurrencyPlain(net).replace('€', 'EUR')),
      ],
    ],
  });

  // Category Breakdown
  const catMap = new Map<string, { type: string; amount: number; count: number }>();
  taxFiltered.forEach((t) => {
    const cur = catMap.get(t.category) ?? { type: t.type, amount: 0, count: 0 };
    cur.amount += t.amount;
    cur.count += 1;
    catMap.set(t.category, cur);
  });

  const catBody: Array<[string, string, string, string]> = [];
  for (const cat of INCOME_CATEGORIES) {
    const row = catMap.get(cat);
    if (row) {
      catBody.push([
        'Einnahme',
        pdfSafe(DE_CATEGORY_LABELS[cat] || cat),
        String(row.count),
        pdfSafe(formatCurrencyPlain(row.amount).replace('€', 'EUR')),
      ]);
    }
  }
  for (const [cat, row] of catMap.entries()) {
    if (row.type === 'expense') {
      catBody.push([
        'Ausgabe',
        pdfSafe(DE_CATEGORY_LABELS[cat] || cat),
        String(row.count),
        pdfSafe(`-${formatCurrencyPlain(row.amount).replace('€', 'EUR')}`),
      ]);
    }
  }

  const afterKpiY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? yStart + 30;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Aufstellung nach Kategorien', 15, afterKpiY + 9);

  autoTable(doc, {
    startY: afterKpiY + 12,
    margin: { left: 15, right: 15 },
    theme: 'striped',
    styles: { fontSize: 9, cellPadding: 2.5 },
    headStyles: { fillColor: [241, 243, 246], textColor: [20, 24, 31], fontStyle: 'bold' },
    head: [['Art', 'Kategorie', 'Buchungen', 'Summe']],
    body: catBody.length > 0 ? catBody : [['-', 'Keine Buchungen', '0', '0,00 EUR']],
  });

  // Full Journal on Page 2
  doc.addPage();
  const journalStart = await addPdfLetterhead(
    doc,
    publicConfig,
    privateConfig,
    `Buchungsjournal (Einzelbuchungen) · ${periodLabel}`,
    `Anzahl Buchungen: ${taxFiltered.length} · Belege hinterlegt: ${receipts.length}`,
  );

  const sortedTxs = [...taxFiltered].sort((a, b) => a.date.localeCompare(b.date));
  autoTable(doc, {
    startY: journalStart,
    margin: { left: 12, right: 12 },
    theme: 'striped',
    styles: { fontSize: 7.8, cellPadding: 2 },
    headStyles: { fillColor: [20, 24, 31], textColor: [255, 255, 255] },
    head: [['Datum', 'Beleg', 'Art', 'Kategorie', 'Name / Notiz', 'Zahlung', 'Betrag']],
    body: sortedTxs.map((t) => [
      formatDateDisplay(t.date, 'de'),
      pdfSafe(t.receiptNo || (t.receiptId ? 'PDF' : '-')),
      t.type === 'income' ? 'Ein' : 'Aus',
      pdfSafe(DE_CATEGORY_LABELS[t.category] || t.category),
      pdfSafe([t.personName, t.description, t.notes].filter(Boolean).join(' · ').slice(0, 56)),
      t.paymentMethod === 'cash' ? 'Bar' : 'Bank',
      pdfSafe(`${t.type === 'expense' ? '-' : ''}${formatCurrencyPlain(t.amount).replace('€', 'EUR')}`),
    ]),
  });

  doc.save(`Ditib-Burscheid-Steuerberater-EUeR-${year}${monthFilter === 'all' ? '' : `-M${monthFilter}`}.pdf`);
}

export function exportTransactionsCsv(transactions: CashTransaction[], year: number): void {
  const header = [
    'Datum',
    'Art',
    'Kategorie',
    'Zahlungsart',
    'Betrag_EUR',
    'Name_Spender',
    'Beschreibung',
    'Notiz',
    'Beleg_Nr',
  ];
  const esc = (v: string | number | undefined) => {
    const s = String(v ?? '').replace(/"/g, '""');
    return `"${s}"`;
  };
  const lines = [
    header.join(';'),
    ...[...transactions]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((t) =>
        [
          esc(formatDateDisplay(t.date, 'de')),
          esc(t.type === 'income' ? 'Einnahme' : 'Ausgabe'),
          esc(DE_CATEGORY_LABELS[t.category] || t.category),
          esc(t.paymentMethod === 'cash' ? 'Bar' : 'Bank'),
          esc((t.type === 'expense' ? -t.amount : t.amount).toFixed(2).replace('.', ',')),
          esc(t.personName),
          esc(t.description),
          esc(t.notes),
          esc(t.receiptNo),
        ].join(';'),
      ),
  ];
  // UTF-8 BOM so Excel opens umlauts and Turkish characters cleanly
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
  triggerFileDownload(blob, `Ditib-Burscheid-Kassenbuch-${year}.csv`);
}

export type CertificateKind = 'beitrag' | 'spende' | 'sachspende' | 'alle';

export interface BeitragCertificateOptions {
  member: Member;
  year: number;
  amount: number;
  salutation: 'Herr / Frau' | 'Herr' | 'Frau';
  issueDate: string; // YYYY-MM-DD
  chairmanName?: string;
  chairmanTitle?: string;
  treasurerName?: string;
  includeStamp: boolean;
  includeSignature?: boolean;
  includeMemberId: boolean;
  signatureDataUrl?: string | null;
  certKind?: CertificateKind;
  sachspendeDescription?: string;
  itemizedLines?: Array<{ date: string; label: string; amount: number }>;
  privateConfig?: PrivateConfig | null;
  download?: boolean;
}

export interface GeneratedCertificatePdfResult {
  blob: Blob;
  dataUrl: string;
  fileName: string;
}

async function shrinkSignatureForPdf(dataUrl: string): Promise<string> {
  if (dataUrl.length <= 120000) return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxW = 480;
        const maxH = 220;
        const scale = Math.min(1, maxW / Math.max(img.width, 1), maxH / Math.max(img.height, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

async function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function compositeStampAndSignatureJpeg(
  stampDataUrl: string | null,
  sigDataUrl: string | null,
  quality = 0.78,
): Promise<string | null> {
  if (!stampDataUrl && !sigDataUrl) return null;
  const canvasW = 460;
  const canvasH = 252;
  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvasW, canvasH);

  const [stampEl, sigEl] = await Promise.all([
    stampDataUrl ? loadImageElement(stampDataUrl) : Promise.resolve(null),
    sigDataUrl ? loadImageElement(sigDataUrl) : Promise.resolve(null),
  ]);

  if (stampEl) {
    const maxStamp = canvasH - 8;
    const ratio = Math.min(maxStamp / Math.max(stampEl.width, 1), maxStamp / Math.max(stampEl.height, 1));
    const sw = stampEl.width * ratio;
    const sh = stampEl.height * ratio;
    ctx.globalAlpha = 0.88;
    ctx.drawImage(stampEl, (canvasW - sw) / 2, canvasH - sh - 2, sw, sh);
    ctx.globalAlpha = 1;
  }

  if (sigEl) {
    const maxSigW = canvasW * 0.88;
    const maxSigH = canvasH * 0.62;
    const ratio = Math.min(maxSigW / Math.max(sigEl.width, 1), maxSigH / Math.max(sigEl.height, 1));
    const dw = sigEl.width * ratio;
    const dh = sigEl.height * ratio;
    ctx.drawImage(sigEl, (canvasW - dw) / 2, canvasH - dh - 10, dw, dh);
  }

  return canvas.toDataURL('image/jpeg', quality);
}

export async function generateBeitragCertificatePdf(
  opts: BeitragCertificateOptions,
  publicConfig: PublicConfig,
): Promise<GeneratedCertificatePdfResult> {
  const {
    member,
    year,
    amount,
    issueDate,
    treasurerName,
    includeStamp,
    includeSignature = true,
    includeMemberId,
    signatureDataUrl,
    certKind = 'beitrag',
    sachspendeDescription,
    itemizedLines = [],
    privateConfig,
    download = true,
  } = opts;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  const pageW = 210;
  const marginX = 18;
  const contentW = pageW - marginX * 2;

  const [stampImg] = await Promise.all([
    includeStamp ? getStampDataUrl() : Promise.resolve(null),
  ]);
  const validSigDataUrl =
    includeSignature && signatureDataUrl && signatureDataUrl.startsWith('data:image/png;base64,')
      ? await shrinkSignatureForPdf(signatureDataUrl)
      : null;
  const combinedStampSigJpeg = await compositeStampAndSignatureJpeg(stampImg, validSigDataUrl, 0.78);

  // Center the "Bestätigung" section vertically between the header rule (y=36) and Hinweis footer (y=246).
  // Shift down to y=68mm for standard certificates (right beneath the requested marker line), reducing shift only if an itemized table is present.
  const hasItemizedTable = itemizedLines.length > 0 && certKind !== 'beitrag';
  const titleOffsetY = hasItemizedTable
    ? 45 + Math.max(6, 23 - Math.min(17, itemizedLines.length * 4))
    : 68;

  // Original official DITIB-Burscheid letterhead with crimson hairline rule
  let curY = await addPdfLetterhead(
    doc,
    publicConfig,
    privateConfig || null,
    'Bestätigung',
    undefined,
    titleOffsetY,
  );

  // Legal Subtitle (Muster.pdf text)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(55, 65, 81);
  const subtitle =
    'Über Zuwendungen im Sinne des § 10 b des Einkommensteuergesetzes an eine der in § 5 Abs. 1 Nr.9 des Körperschaftssteuer Gesetzes bezeichneten Körperschaften, Personaleinigungen oder Vermögensmassen';
  const subLines = doc.splitTextToSize(subtitle, contentW) as string[];
  doc.text(subLines, marginX, curY - 1.5);
  curY += subLines.length * 4.5 + 4;

  const kindMain = certKind === 'sachspende' ? 'Sachzuwendung' : 'Geldzuwendung';
  const kindSub =
    certKind === 'beitrag'
      ? 'Beitrag'
      : certKind === 'spende'
      ? 'Spende'
      : certKind === 'sachspende'
      ? 'Sachspende'
      : 'Beitrag / Spende / Sachspende';
  const tagLabel =
    certKind === 'beitrag'
      ? 'Mitgliedsbeitrag'
      : certKind === 'spende'
      ? 'Spende'
      : certKind === 'sachspende'
      ? 'Sachspende'
      : 'Zuwendungen';

  const amtFormatted = new Intl.NumberFormat('de-DE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.max(0, amount));
  const words = amountToGermanWords(amount).replace(/Euro/g, 'EUR');

  const memberNameLine = pdfSafe(
    includeMemberId && member.memberNo
      ? `${member.fullName} (ID: ${member.memberNo})`
      : member.fullName,
  );
  const addrLines = doc.splitTextToSize(
    pdfSafe(member.address || 'Massiefen 1, 51399 Burscheid'),
    92,
  ) as string[];

  // Clean styled summary box matching the original certificate visual layout
  const boxTop = curY;
  const boxHeight = 36 + Math.max(addrLines.length - 1, 0) * 4.5;
  doc.setFillColor(248, 249, 250);
  doc.setDrawColor(226, 229, 233);
  doc.setLineWidth(0.4);
  doc.roundedRect(marginX, boxTop, contentW, boxHeight, 2, 2, 'FD');

  doc.setFontSize(8.2);
  doc.setTextColor(82, 91, 104);
  doc.text('Art der Zuwendung', marginX + 5, boxTop + 6);
  doc.text('Tag der Zuwendung', marginX + 76, boxTop + 6);
  doc.text('Zeitraum', pageW - marginX - 5, boxTop + 6, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(20, 24, 31);
  doc.text(pdfSafe(`${kindMain} · ${kindSub}`), marginX + 5, boxTop + 11);
  doc.text(tagLabel, marginX + 76, boxTop + 11);
  doc.text(`von 01.01.${year} bis 31.12.${year}`, pageW - marginX - 5, boxTop + 11, { align: 'right' });

  doc.setDrawColor(226, 229, 233);
  doc.line(marginX + 5, boxTop + 14.5, pageW - marginX - 5, boxTop + 14.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(82, 91, 104);
  doc.text('Name und Vorname', marginX + 5, boxTop + 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(20, 24, 31);
  doc.text(memberNameLine, marginX + 5, boxTop + 25);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(82, 91, 104);
  doc.text('Anschrift', marginX + 5, boxTop + 30);
  doc.setFontSize(8.8);
  doc.setTextColor(20, 24, 31);
  doc.text(addrLines, marginX + 5, boxTop + 34.5);

  // Highlighted amount badge inside right half of card
  const badgeW = 68;
  const badgeX = pageW - marginX - badgeW - 5;
  doc.setFillColor(253, 242, 242);
  doc.setDrawColor(227, 1, 11);
  doc.setLineWidth(0.25);
  doc.roundedRect(badgeX, boxTop + 17, badgeW, 17, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(82, 91, 104);
  doc.text('Betrag in Ziffern / in Buchstaben', badgeX + badgeW / 2, boxTop + 21, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(200, 16, 24);
  doc.text(`${amtFormatted} EUR`, badgeX + badgeW / 2, boxTop + 27, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(55, 65, 81);
  doc.text(pdfSafe(words), badgeX + badgeW / 2, boxTop + 31.5, { align: 'center', maxWidth: badgeW - 4 });

  curY = boxTop + boxHeight + 8;

  if (certKind === 'sachspende' || (certKind === 'alle' && sachspendeDescription?.trim())) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(20, 24, 31);
    doc.text(
      pdfSafe(`Bezeichnung der Sachzuwendung: ${sachspendeDescription?.trim() || '-'}`),
      marginX,
      curY,
    );
    curY += 7;
  }

  // Optional compact itemized table when items exist (Spende / Alle)
  if (itemizedLines.length > 0 && certKind !== 'beitrag') {
    autoTable(doc, {
      startY: curY,
      margin: { left: marginX, right: marginX },
      theme: 'striped',
      styles: { fontSize: 7.8, cellPadding: 1.8 },
      headStyles: { fillColor: [241, 243, 246], textColor: [20, 24, 31], fontStyle: 'bold' },
      head: [['Datum', 'Bezeichnung', 'Betrag']],
      body: itemizedLines.slice(0, 12).map((row) => [
        formatDateDisplay(row.date, 'de'),
        pdfSafe(row.label),
        pdfSafe(formatCurrencyPlain(row.amount).replace('€', 'EUR')),
      ]),
    });
    const tableEndY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? curY + 20;
    curY = tableEndY + 8;
  }

  // Verzicht sentence (Muster.pdf wording)
  doc.setTextColor(20, 24, 31);
  doc.setFontSize(9.2);
  doc.setFont('helvetica', 'normal');
  const pStart = 'Es handelt sich ';
  doc.text(pStart, marginX, curY);
  const wStart = doc.getTextWidth(pStart);
  doc.setFont('helvetica', 'bold');
  const pBold = 'nicht um den Verzicht';
  doc.text(pBold, marginX + wStart, curY);
  const wBold = doc.getTextWidth(pBold);
  doc.setFont('helvetica', 'normal');
  doc.text(' auf Erstattung von Aufwendungen.', marginX + wStart + wBold, curY);

  curY += 9;

  // Freistellungsbescheid paragraph (Muster.pdf wording)
  const freistDatum = privateConfig?.freistellungDatum || '30.04.2026';
  const finanzamtName = privateConfig?.finanzamt || 'Finanzamts AG Leverkusen';
  const regNr = privateConfig?.vereinsregister || 'Reg Nr. 1231';
  const stNr = privateConfig?.steuernummer || '230 - 5724/2226';
  const vorsteuerZeitraum = privateConfig?.freistellungZeitraum || '2022-2024';

  const exemptionText = pdfSafe(
    `Wir sind wegen Förderung Religiöser Zwecke durch letzten uns zugegangenen Freistellungsbescheid von ${freistDatum} ${finanzamtName} ${regNr} - St Nr. ${stNr} Vorsteuer ${vorsteuerZeitraum} nach § 5 Abs 1 Nr. 9 des Körperschaftssteuers Gesetz von der Körperschaftssteuer befreit.`,
  );
  const exLines = doc.splitTextToSize(exemptionText, contentW) as string[];
  doc.text(exLines, marginX, curY);
  curY += exLines.length * 4.8 + 6;

  doc.text(
    'Es wird bestätigt, dass die Zuwendung nur zur Förderung Religiöser Zwecke verwendet wird.',
    marginX,
    curY,
  );
  curY += 16;

  // Signature block: Ort/Datum left, only i.V. Name & stamp right (no Vorstandsvorsitzender signature)
  const sigLineW = 76;
  const rightLineX = pageW - marginX - sigLineW;
  const rightCenterX = rightLineX + sigLineW / 2;

  doc.setFontSize(8.5);
  doc.setTextColor(82, 91, 104);
  doc.text('Ort, Datum und Unterschrift des Zuwendungsempfängers', marginX, curY);
  doc.setTextColor(20, 24, 31);
  doc.text(`Burscheid'den    ${formatDateDisplay(issueDate, 'de')}`, rightCenterX, curY, {
    align: 'center',
  });

  const lineY = curY + 35;

  doc.setDrawColor(20, 24, 31);
  doc.setLineWidth(0.35);
  doc.line(rightLineX, lineY, rightLineX + sigLineW, lineY);

  if (combinedStampSigJpeg) {
    try {
      const boxW = 60;
      const boxH = 32.9;
      doc.addImage(
        combinedStampSigJpeg,
        'JPEG',
        rightCenterX - boxW / 2,
        lineY - boxH - 0.5,
        boxW,
        boxH,
        undefined,
        'FAST',
      );
    } catch {
      // ignore invalid image
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(20, 24, 31);
  doc.text(
    pdfSafe(`i.V. ${treasurerName || privateConfig?.kassiererName || 'Murat Türksoy'}`),
    rightCenterX,
    lineY + 5,
    { align: 'center' },
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(82, 91, 104);
  doc.text('Kassenwart / Bevollmaechtigter', rightCenterX, lineY + 9.5, { align: 'center' });

  // Hinweis footer (Muster.pdf text)
  const hintY = 250;
  doc.setDrawColor(226, 229, 233);
  doc.setLineWidth(0.3);
  doc.line(marginX, hintY - 4, pageW - marginX, hintY - 4);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(55, 65, 81);
  doc.text('Hinweis:', marginX, hintY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(82, 91, 104);
  const hinweis =
    'Wer vorsätzlich oder grob fahrlässig eine unrichtige Zuwendungsbestätigung erstellt oder wer veranlasst, dass Zuwendungen nicht zu den in der Zuwendungsbestätigung angegebenen steuerbegünstigten Zwecken verwendet werden, haftet für die Steuer, die dem Fiskus durch einen etwaigen Abzug der Zuwendungen bei Zuwendungen (§ 10 b Abs. 4 EStG, § 9 Abs. 3 KStG, § 9 Nr. 5 GEWStG). Diese Bestätigung wird nicht als Nachweis für die steuerliche Berücksichtigung der Zuwendung anerkannt, wenn das Datum des Freistellungsbescheides länger als 5 Jahre zurückliegt (BMF vom 15.12.1994-BStB1 I s.884)';
  const hLines = doc.splitTextToSize(hinweis, contentW) as string[];
  doc.text(hLines, marginX, hintY + 4);

  const safeFile = member.fullName.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const fileName = `Zuwendungsbestaetigung-${certKind}-${safeFile}-${year}.pdf`;
  const blob = doc.output('blob');
  const dataUrl = doc.output('datauristring');
  if (download) {
    triggerFileDownload(blob, fileName);
  }
  return { blob, dataUrl, fileName };
}

function sigDataUrlFormat(url: string): 'PNG' | 'JPEG' {
  return url.startsWith('data:image/jpeg') || url.startsWith('data:image/jpg') ? 'JPEG' : 'PNG';
}

export type MembersPdfMode = 'all' | 'cash' | 'bank' | 'male' | 'female';

export async function generateMembersListPdf(
  members: Member[],
  year: number,
  yearPayments: Record<string, MemberYearPayment>,
  mode: MembersPdfMode,
  publicConfig: PublicConfig,
  privateConfig: PrivateConfig | null,
): Promise<void> {
  const modeMeta: Record<MembersPdfMode, { title: string; file: string }> = {
    all: { title: 'Mitgliederliste (Gesamt)', file: 'Mitgliederliste' },
    cash: { title: 'Mitgliederliste - Barzahler (Elden Aidat)', file: 'Elden-Aidat-Listesi' },
    bank: { title: 'Mitgliederliste - Ueberweisung (Banka Aidat)', file: 'Banka-Aidat-Listesi' },
    male: { title: 'Mitgliederliste - Herren (Erkek / E)', file: 'Erkek-Uye-Listesi' },
    female: { title: 'Mitgliederliste - Damen (Kadin / K)', file: 'Kadin-Uye-Listesi' },
  };

  const filtered = [...members]
    .filter((m) => {
      if (mode === 'cash') return m.paymentMethod === 'cash';
      if (mode === 'bank') return m.paymentMethod === 'bank';
      if (mode === 'male') return (m.memberNo || '').trim().toUpperCase().startsWith('E');
      if (mode === 'female') return (m.memberNo || '').trim().toUpperCase().startsWith('K');
      return true;
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'tr', { sensitivity: 'base' }));

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const yStart = await addPdfLetterhead(
    doc,
    publicConfig,
    privateConfig,
    `${modeMeta[mode].title} · ${year}`,
    `Anzahl Mitglieder: ${filtered.length} · Erstellt am ${formatDateDisplay(new Date().toISOString().slice(0, 10), 'de')}`,
  );

  let sumExpected = 0;
  let sumPaid = 0;

  const body = filtered.map((m, idx) => {
    const pay = yearPayments[m.id];
    const paidMonths = MONTH_KEYS.filter((k) => Boolean(pay?.months?.[k])).length;
    const annualExpected = (m.monthlyFee || 0) * 12;
    const annualPaid = paidMonths * (m.monthlyFee || 0);
    sumExpected += annualExpected;
    sumPaid += annualPaid;
    return [
      String(idx + 1),
      pdfSafe(m.memberNo || '-'),
      pdfSafe(m.fullName),
      pdfSafe(m.phone || '-'),
      m.paymentMethod === 'bank' ? 'Bank' : 'Bar',
      pdfSafe(`${formatCurrencyPlain(m.monthlyFee || 0).replace('€', 'EUR')}`),
      `${paidMonths}/12`,
      pdfSafe(`${formatCurrencyPlain(annualPaid).replace('€', 'EUR')}`),
    ];
  });

  autoTable(doc, {
    startY: yStart,
    margin: { left: 12, right: 12 },
    theme: 'striped',
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    headStyles: { fillColor: [200, 16, 24], textColor: [255, 255, 255] },
    head: [['Nr.', 'ID', 'Name / Vorname', 'Telefon', 'Zahlung', 'Monatl.', 'Monate', `Bezahlt ${year}`]],
    body: body.length > 0 ? body : [['-', '-', 'Keine Mitglieder gefunden', '-', '-', '-', '-', '-']],
    foot: [
      [
        '',
        '',
        `Gesamt (${filtered.length} Mitglieder)`,
        '',
        '',
        '',
        '',
        pdfSafe(
          `${formatCurrencyPlain(sumPaid).replace('€', 'EUR')} / ${formatCurrencyPlain(sumExpected).replace('€', 'EUR')}`,
        ),
      ],
    ],
    footStyles: { fillColor: [241, 243, 246], textColor: [20, 24, 31], fontStyle: 'bold' },
  });

  doc.save(`Ditib-Burscheid-${modeMeta[mode].file}-${year}.pdf`);
}

export function isTeaHouseCategory(cat: string): boolean {
  return cat === 'tea_house' || cat === 'canteen_expense';
}

const DE_MONTH_SHORT = [
  'Januar', 'Februar', 'Maerz', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];

export async function generateFinanzamtMonthlyPdf(
  year: number,
  transactions: CashTransaction[],
  publicConfig: PublicConfig,
  privateConfig: PrivateConfig | null,
): Promise<void> {
  const filtered = transactions.filter((tx) => tx.year === year && isIncludedInFinanzamt(tx));
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const stampImg = await getStampDataUrl();

  const yStart = await addPdfLetterhead(
    doc,
    publicConfig,
    privateConfig,
    `Steuererklaerung / EUeR ${year} - Finanzamt`,
    `Einnahmen-Ueberschuss-Rechnung gem. § 5 Abs. 1 Nr. 9 KStG (Finanz & Mitgliedsbeitraege) · Stand: ${formatDateDisplay(
      new Date().toISOString().slice(0, 10),
      'de',
    )}`,
  );

  // Official Tax & Bank metadata box
  const ibanText = publicConfig.iban || 'DE70 3705 0299 1381 1004 79';
  const bicText = publicConfig.bic || 'COKSDE33xxx';
  const bankText = publicConfig.bankName || 'Kreissparkasse Koeln/Bonn';
  const stNrText = privateConfig?.steuernummer || '230 - 5724/2226';
  const faText = privateConfig?.finanzamt || 'Finanzamt AG Leverkusen';
  const regText = privateConfig?.vereinsregister || 'Reg Nr. 1231';
  const freistText = privateConfig?.freistellungDatum || '30.04.2026';

  doc.setFillColor(248, 249, 250);
  doc.setDrawColor(210, 214, 220);
  doc.setLineWidth(0.3);
  doc.roundedRect(15, yStart - 1, 180, 18, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(11, 45, 89);
  doc.text('Steuer- & Vereinsangaben fuer das Finanzamt', 18, yStart + 4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(35, 42, 52);
  doc.text(
    pdfSafe(`Finanzamt: ${faText}  |  St.-Nr.: ${stNrText}  |  Vereinsreg.: ${regText}`),
    18,
    yStart + 9,
  );
  doc.text(
    pdfSafe(`Freistellungsbescheid vom: ${freistText}  |  Bank: ${bankText}  |  IBAN: ${ibanText}  |  BIC: ${bicText}`),
    18,
    yStart + 13.5,
  );

  let grandIn = 0;
  let grandOut = 0;
  const monthlyRows = DE_MONTH_SHORT.map((name, i) => {
    const mNum = i + 1;
    const mTxs = filtered.filter((tx) => tx.month === mNum);
    const inc = mTxs.filter((tx) => tx.type === 'income').reduce((s, x) => s + x.amount, 0);
    const exp = mTxs.filter((tx) => tx.type === 'expense').reduce((s, x) => s + x.amount, 0);
    grandIn += inc;
    grandOut += exp;
    return [
      `${String(mNum).padStart(2, '0')} - ${name}`,
      String(mTxs.length),
      pdfSafe(formatCurrencyPlain(inc).replace('€', 'EUR')),
      pdfSafe(formatCurrencyPlain(exp).replace('€', 'EUR')),
      pdfSafe(formatCurrencyPlain(inc - exp).replace('€', 'EUR')),
    ];
  });

  // Compact monthly table
  autoTable(doc, {
    startY: yStart + 21,
    margin: { left: 15, right: 15 },
    theme: 'grid',
    styles: { fontSize: 8.2, cellPadding: 2.1 },
    headStyles: { fillColor: [11, 45, 89], textColor: [255, 255, 255] },
    head: [['Monat', 'Buchungen', 'Einnahmen', 'Ausgaben', 'Saldo / Ueberschuss']],
    body: monthlyRows,
    foot: [
      [
        'Gesamtjahr',
        String(filtered.length),
        pdfSafe(formatCurrencyPlain(grandIn).replace('€', 'EUR')),
        pdfSafe(formatCurrencyPlain(grandOut).replace('€', 'EUR')),
        pdfSafe(formatCurrencyPlain(grandIn - grandOut).replace('€', 'EUR')),
      ],
    ],
    footStyles: { fillColor: [241, 243, 246], textColor: [20, 24, 31], fontStyle: 'bold' },
  });

  const skrTotals = new Map<string, { income: number; expense: number; count: number }>();
  for (const acct of SKR_ACCOUNTS) {
    skrTotals.set(acct.code, { income: 0, expense: 0, count: 0 });
  }
  for (const tx of filtered) {
    const code = getKontenklasseCode(tx.accountCode, tx.category);
    const prev = skrTotals.get(code) || { income: 0, expense: 0, count: 0 };
    prev.count += 1;
    if (tx.type === 'income') prev.income += tx.amount;
    else prev.expense += tx.amount;
    skrTotals.set(code, prev);
  }

  const afterMonthY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? yStart + 100;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(20, 24, 31);
  doc.text('Kontenrahmen / Kontenklasse-Uebersicht (SKR 49)', 15, afterMonthY + 7);

  autoTable(doc, {
    startY: afterMonthY + 9.5,
    margin: { left: 15, right: 15 },
    theme: 'striped',
    styles: { fontSize: 7.5, cellPadding: 1.8 },
    headStyles: { fillColor: [200, 16, 24], textColor: [255, 255, 255] },
    head: [['Kontenklasse', 'Kostenkategorie / Bereich', 'Kostengruppe', 'Anzahl', 'Einnahmen', 'Ausgaben', 'Saldo']],
    body: SKR_ACCOUNTS.map((acct) => {
      const v = skrTotals.get(acct.code) || { income: 0, expense: 0, count: 0 };
      return [
        acct.range,
        pdfSafe(acct.label),
        pdfSafe(acct.kostengruppeDe),
        String(v.count),
        pdfSafe(formatCurrencyPlain(v.income).replace('€', 'EUR')),
        pdfSafe(formatCurrencyPlain(v.expense).replace('€', 'EUR')),
        pdfSafe(formatCurrencyPlain(v.income - v.expense).replace('€', 'EUR')),
      ];
    }),
    foot: [
      [
        'Gesamt',
        'Alle Kontenklassen',
        '',
        String(filtered.length),
        pdfSafe(formatCurrencyPlain(grandIn).replace('€', 'EUR')),
        pdfSafe(formatCurrencyPlain(grandOut).replace('€', 'EUR')),
        pdfSafe(formatCurrencyPlain(grandIn - grandOut).replace('€', 'EUR')),
      ],
    ],
    footStyles: { fillColor: [241, 243, 246], textColor: [20, 24, 31], fontStyle: 'bold' },
  });

  // Official signature & stamp block at bottom of Page 1
  const afterSkrY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 235;
  const sigLineY = Math.min(272, Math.max(afterSkrY + 20, 256));
  doc.setDrawColor(90, 98, 110);
  doc.setLineWidth(0.3);
  doc.line(15, sigLineY, 85, sigLineY);
  doc.line(120, sigLineY, 195, sigLineY);

  if (stampImg) {
    doc.addImage(stampImg, 'PNG', 161, sigLineY - 24, 30, 29.5);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(70, 78, 90);
  doc.text(
    pdfSafe(`Burscheid, den ${formatDateDisplay(new Date().toISOString().slice(0, 10), 'de')}`),
    15,
    sigLineY + 4.5,
  );
  doc.text('Ort, Datum', 15, sigLineY + 8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(20, 24, 31);
  doc.text(
    pdfSafe(`${privateConfig?.vorsitzenderName || 'Vorstandsvorsitzender'} / ${privateConfig?.kassiererName || 'Kassenwart'}`),
    120,
    sigLineY + 4.5,
  );
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(70, 78, 90);
  doc.text('Unterschrift & Vereinsstempel (Richtigkeit bestaetigt)', 120, sigLineY + 8.5);

  // Page 2: Detailed journal with member dues summarized per member
  doc.addPage();
  const duesGrouped = new Map<string, { date: string; name: string; count: number; amount: number; hasCash: boolean; hasBank: boolean }>();
  const nonDues: CashTransaction[] = [];
  for (const tx of filtered) {
    if (tx.type === 'income' && (tx.category === 'contribution_cash' || tx.category === 'contribution_bank')) {
      const key = tx.memberId || (tx.personName || '').trim().toLowerCase() || tx.id;
      const existing = duesGrouped.get(key);
      if (existing) {
        existing.count += 1;
        existing.amount += tx.amount;
        if (tx.date > existing.date) existing.date = tx.date;
        if (tx.paymentMethod === 'bank') existing.hasBank = true;
        else existing.hasCash = true;
      } else {
        duesGrouped.set(key, {
          date: tx.date,
          name: tx.personName || 'Mitglied',
          count: 1,
          amount: tx.amount,
          hasCash: tx.paymentMethod !== 'bank',
          hasBank: tx.paymentMethod === 'bank',
        });
      }
    } else {
      nonDues.push(tx);
    }
  }
  const pdfDetailRows: Array<[string, string, string, string, string, string, string, string]> = [];
  Array.from(duesGrouped.values())
    .sort((a, b) => a.name.localeCompare(b.name, 'tr'))
    .forEach((g) => {
      const info = resolveKontenInfo(g.hasBank && !g.hasCash ? 'contribution_bank' : 'contribution_cash');
      pdfDetailRows.push([
        formatDateDisplay(g.date, 'de'),
        info.kontenklasseRange,
        g.hasBank && g.hasCash ? '2110/2120' : info.sachkonto,
        pdfSafe(g.hasBank && g.hasCash ? 'Mitgliedsbeitrag (Bar/Bank)' : info.kostenartDe),
        pdfSafe(info.kostengruppeDe),
        pdfSafe(`${g.name} (${g.count} Monat(e) Gesamt)`),
        g.hasBank && g.hasCash ? 'Bar/Bank' : g.hasBank ? 'Bank' : 'Bar',
        pdfSafe(formatCurrencyPlain(g.amount).replace('€', 'EUR')),
      ]);
    });
  [...nonDues]
    .sort((a, b) => a.date.localeCompare(b.date))
    .forEach((t) => {
      const info = resolveKontenInfo(t.category, t.accountCode);
      pdfDetailRows.push([
        formatDateDisplay(t.date, 'de'),
        info.kontenklasseRange,
        info.sachkonto,
        pdfSafe(info.kostenartDe),
        pdfSafe(info.kostengruppeDe),
        pdfSafe([t.personName, t.description, formatLedgerNotesDisplay(t.notes)].filter(Boolean).join(' · ').slice(0, 42)),
        t.paymentMethod === 'bank' ? 'Bank' : 'Bar',
        pdfSafe(`${t.type === 'expense' ? '-' : ''}${formatCurrencyPlain(t.amount).replace('€', 'EUR')}`),
      ]);
    });

  const detailStart = await addPdfLetterhead(
    doc,
    publicConfig,
    privateConfig,
    `Buchungen & Mitgliedsbeitraege ${year}`,
    `SKR 49 Kontenrahmen · ${pdfDetailRows.length} Zeilen`,
  );

  autoTable(doc, {
    startY: detailStart,
    margin: { left: 8, right: 8 },
    theme: 'striped',
    styles: { fontSize: 6.9, cellPadding: 1.6 },
    headStyles: { fillColor: [20, 24, 31], textColor: [255, 255, 255] },
    head: [['Datum', 'Klasse', 'Sachkonto', 'Kostenart', 'Kostengruppe', 'Name / Beschreibung', 'Zahlung', 'Betrag']],
    body:
      pdfDetailRows.length > 0
        ? pdfDetailRows
        : [['-', '-', '-', 'Keine Buchungen vorhanden', '-', '-', '-', '-']],
  });

  doc.save(`Ditib-Burscheid-Finanzamt-Steuererklaerung-${year}.pdf`);
}

export type KasseCustomPdfMode = 'tea_house' | 'donations' | 'balance';

export async function generateKasseCustomPdf(
  year: number,
  transactions: CashTransaction[],
  mode: KasseCustomPdfMode,
  publicConfig: PublicConfig,
  privateConfig: PrivateConfig | null,
): Promise<void> {
  const yearTxs = transactions.filter((tx) => tx.year === year);
  const filtered =
    mode === 'tea_house'
      ? yearTxs.filter((tx) => isTeaHouseCategory(tx.category))
      : mode === 'donations'
      ? yearTxs.filter((tx) => tx.type === 'income' && tx.category === 'donation')
      : yearTxs;

  const sorted = [...filtered].sort((a, b) => a.date.localeCompare(b.date));
  const totalIn = sorted.filter((t) => t.type === 'income').reduce((s, x) => s + x.amount, 0);
  const totalOut = sorted.filter((t) => t.type === 'expense').reduce((s, x) => s + x.amount, 0);

  const meta: Record<KasseCustomPdfMode, { title: string; file: string }> = {
    tea_house: { title: `Teestube / Cay Ocagi Liste · ${year}`, file: 'Cay-Ocagi' },
    donations: { title: `Spendenliste (Bagislar) · ${year}`, file: 'Bagislar' },
    balance: { title: `Gesamtbilanz (Genel Bilanco) · ${year}`, file: 'Genel-Bilanco' },
  };

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const yStart = await addPdfLetterhead(
    doc,
    publicConfig,
    privateConfig,
    meta[mode].title,
    `Einnahmen: ${formatCurrencyPlain(totalIn).replace('€', 'EUR')} · Ausgaben: ${formatCurrencyPlain(totalOut).replace('€', 'EUR')} · Saldo: ${formatCurrencyPlain(totalIn - totalOut).replace('€', 'EUR')}`,
  );

  autoTable(doc, {
    startY: yStart,
    margin: { left: 12, right: 12 },
    theme: 'striped',
    styles: { fontSize: 8.2, cellPadding: 2.2 },
    headStyles: { fillColor: [20, 24, 31], textColor: [255, 255, 255] },
    head: [['Datum', 'Art', 'Kategorie', 'Name / Notiz', 'Zahlung', 'Betrag']],
    body:
      sorted.length > 0
        ? sorted.map((t) => [
            formatDateDisplay(t.date, 'de'),
            t.type === 'income' ? 'Ein' : 'Aus',
            pdfSafe(DE_CATEGORY_LABELS[t.category] || t.category),
            pdfSafe([t.personName, t.description, t.notes].filter(Boolean).join(' · ').slice(0, 56)),
            t.paymentMethod === 'bank' ? 'Bank' : 'Bar',
            pdfSafe(`${t.type === 'expense' ? '-' : ''}${formatCurrencyPlain(t.amount).replace('€', 'EUR')}`),
          ])
        : [['-', '-', 'Keine Buchungen', '-', '-', '-']],
    foot: [
      [
        'Summe',
        '',
        '',
        `Ein: ${pdfSafe(formatCurrencyPlain(totalIn).replace('€', 'EUR'))} / Aus: ${pdfSafe(formatCurrencyPlain(totalOut).replace('€', 'EUR'))}`,
        'Saldo:',
        pdfSafe(formatCurrencyPlain(totalIn - totalOut).replace('€', 'EUR')),
      ],
    ],
    footStyles: { fillColor: [241, 243, 246], textColor: [20, 24, 31], fontStyle: 'bold' },
  });

  doc.save(`Ditib-Burscheid-${meta[mode].file}-${year}.pdf`);
}
