import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  FileDown,
  FileText,
  FolderOpen,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type { Translations } from '../i18n';
import { compressImageFileToDataUrl, formatCurrency, todayIso } from '../lib/format';
import type { CashTransaction, Language } from '../types';

interface ReceiptCameraModalProps {
  t: Translations;
  lang: Language;
  transaction?: CashTransaction | null;
  existingImageUrl?: string;
  draftMode?: boolean;
  onClose: () => void;
  onSaveReceipt: (dataUrl: string, fileName: string) => Promise<void> | void;
}

const MAX_FIRESTORE_DATAURL_CHARS = 440000;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read text file'));
    reader.readAsText(file);
  });
}

/**
 * Renders any non-image/non-PDF document summary (and optional plain-text snippet)
 * onto a crisp A4-ratio JPEG canvas so it converts cleanly into a Finanzamt-ready PDF.
 */
async function renderDocumentSummaryToJpeg(file: File): Promise<string> {
  const isTextLike =
    file.type.startsWith('text/') ||
    /\.(txt|csv|json|xml|md|log|tsv|ini|yaml|yml)$/i.test(file.name);

  let snippet = '';
  if (isTextLike && file.size <= 512 * 1024) {
    try {
      snippet = (await readFileAsText(file)).slice(0, 2600);
    } catch {
      snippet = '';
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1200;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Header accent strip
  ctx.fillStyle = '#14181F';
  ctx.fillRect(0, 0, canvas.width, 14);

  // Document badge card
  ctx.fillStyle = '#F8F9FA';
  ctx.strokeStyle = '#E2E5E9';
  ctx.lineWidth = 2;
  ctx.fillRect(50, 56, 800, 170);
  ctx.strokeRect(50, 56, 800, 170);

  ctx.fillStyle = '#E3010B';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('BELEG / DOKUMENT (PDF-KONVERTIERT)', 80, 108);

  ctx.fillStyle = '#14181F';
  ctx.font = 'bold 28px sans-serif';
  const safeName = file.name.length > 42 ? `${file.name.slice(0, 39)}...` : file.name;
  ctx.fillText(safeName, 80, 152);

  const kb = Math.max(1, Math.round(file.size / 1024));
  const mimeLabel = file.type || 'application/octet-stream';
  ctx.fillStyle = '#525B68';
  ctx.font = '20px sans-serif';
  ctx.fillText(`Typ: ${mimeLabel}   ·   Größe: ${kb} KB   ·   Datum: ${todayIso()}`, 80, 194);

  ctx.strokeStyle = '#E2E5E9';
  ctx.beginPath();
  ctx.moveTo(50, 260);
  ctx.lineTo(850, 260);
  ctx.stroke();

  if (snippet.trim()) {
    ctx.fillStyle = '#14181F';
    ctx.font = '18px monospace';
    const rawLines = snippet.replace(/\r\n/g, '\n').split('\n');
    let y = 305;
    const maxChars = 72;
    for (const rawLine of rawLines) {
      if (y > 1130) break;
      let remaining = rawLine;
      if (!remaining) {
        y += 18;
        continue;
      }
      while (remaining.length > 0 && y <= 1130) {
        ctx.fillText(remaining.slice(0, maxChars), 60, y);
        remaining = remaining.slice(maxChars);
        y += 26;
      }
    }
  } else {
    ctx.fillStyle = '#525B68';
    ctx.font = '22px sans-serif';
    ctx.fillText('Hochgeladenes Dokument wurde als PDF-Belegnachweis erfasst.', 60, 320);
    ctx.fillText('Originaldatei: ' + safeName, 60, 362);
    ctx.fillText('Für das Finanzamt / Steuerberater archiviert.', 60, 404);
  }

  return canvas.toDataURL('image/jpeg', 0.8);
}

function toPdfFileName(rawName: string | null | undefined, fallbackBase: string): string {
  if (!rawName) return `${fallbackBase}.pdf`;
  const clean = rawName
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
  return `${clean || fallbackBase}.pdf`;
}

export function ReceiptCameraModal({
  t,
  lang,
  transaction,
  existingImageUrl,
  draftMode = false,
  onClose,
  onSaveReceipt,
}: ReceiptCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [step, setStep] = useState<'choose' | 'camera' | 'preview'>(
    existingImageUrl ? 'preview' : 'choose',
  );
  const [capturedUrl, setCapturedUrl] = useState<string | null>(existingImageUrl || null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [processingFile, setProcessingFile] = useState(false);
  const [saving, setSaving] = useState(false);

  const isDraft = draftMode || !transaction;
  const isPdfPreview = Boolean(capturedUrl && capturedUrl.startsWith('data:application/pdf'));

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const startCamera = async () => {
    setCameraError(null);
    setFileError(null);
    setStep('camera');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(t.cameraUnavailable);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError(t.cameraUnavailable);
    }
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const handleTakePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    const maxW = 1100;
    const scale = Math.min(maxW / video.videoWidth, 1);
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    let dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    if (dataUrl.length > 420000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.5);
    }
    setCapturedUrl(dataUrl);
    setSelectedFileName(null);
    setStep('preview');
    stopCamera();
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFileError(null);
    setCameraError(null);
    setProcessingFile(true);
    try {
      if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|heic|heif)$/i.test(file.name)) {
        const compressed = await compressImageFileToDataUrl(file, 1100, 1400, 0.74);
        setCapturedUrl(compressed);
        setSelectedFileName(file.name);
        setStep('preview');
        stopCamera();
      } else if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
        const dataUrl = await readFileAsDataUrl(file);
        if (dataUrl.length > MAX_FIRESTORE_DATAURL_CHARS) {
          setFileError(
            lang === 'de'
              ? 'Diese PDF-Datei ist zu groß (max. ca. 320 KB). Bitte verkleinern oder als Foto aufnehmen.'
              : lang === 'ar'
              ? 'ملف PDF كبير جداً (الحد الأقصى حوالي 320 كيلوبايت).'
              : 'Bu PDF dosyası bulut kayıt sınırı için çok büyük (maks. ~320 KB). Lütfen sıkıştırın veya fotoğraf olarak yükleyin.',
          );
          return;
        }
        setCapturedUrl(dataUrl);
        setSelectedFileName(file.name);
        setStep('preview');
        stopCamera();
      } else {
        const renderedJpeg = await renderDocumentSummaryToJpeg(file);
        setCapturedUrl(renderedJpeg);
        setSelectedFileName(file.name);
        setStep('preview');
        stopCamera();
      }
    } catch {
      setFileError(
        lang === 'de'
          ? 'Datei konnte nicht verarbeitet werden.'
          : lang === 'ar'
          ? 'تعذر قراءة الملف.'
          : 'Dosya işlenemedi. Lütfen başka bir dosya veya resim deneyin.',
      );
    } finally {
      setProcessingFile(false);
    }
  };

  const handleBackToChoices = () => {
    stopCamera();
    setCapturedUrl(null);
    setSelectedFileName(null);
    setCameraError(null);
    setFileError(null);
    setStep('choose');
  };

  const handleSave = async () => {
    if (!capturedUrl) return;
    setSaving(true);
    try {
      const fallbackBase = transaction
        ? `Quittung_${transaction.date}_${transaction.receiptNo || transaction.id}`
        : `Quittung_${todayIso()}_${Date.now()}`;
      const fileName = selectedFileName
        ? toPdfFileName(selectedFileName, fallbackBase)
        : `${fallbackBase}.pdf`;
      await onSaveReceipt(capturedUrl, fileName);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const labels = {
    chooseTitle:
      lang === 'de'
        ? 'Wie möchten Sie den Beleg erfassen?'
        : lang === 'ar'
        ? 'كيف تريد إضافة الإيصال؟'
        : 'Belgeyi nasıl eklemek istersiniz?',
    chooseSub:
      lang === 'de'
        ? 'Jede Aufnahme und jede ausgewählte Datei wird Finanzamt-gerecht als PDF gespeichert.'
        : lang === 'ar'
        ? 'يتم حفظ كل صورة أو ملف بصيغة PDF مناسبة لمكتب الضرائب.'
        : 'Çekilen her fotoğraf ve seçilen her dosya/belge Finanzamt klasörüne uygun şekilde PDF olarak yüklenir.',
    optionCamera:
      lang === 'de' ? 'Kamera öffnen' : lang === 'ar' ? 'فتح الكاميرا' : 'Kamera Aç',
    optionCameraHint:
      lang === 'de'
        ? 'Beleg live fotografieren → automatisch als PDF'
        : lang === 'ar'
        ? 'تصوير الإيصال مباشرة وتحويله إلى PDF'
        : 'Makbuzu kamerayla çekip otomatik PDF olarak kaydet',
    optionFile:
      lang === 'de' ? 'Datei / Bild hochladen' : lang === 'ar' ? 'رفع ملف / صورة' : 'Dosyadan Yükle (Belge / Resim)',
    optionFileHint:
      lang === 'de'
        ? 'PDF, Bild, Word, Excel, TXT usw. → als PDF'
        : lang === 'ar'
        ? 'PDF أو صورة أو مستند → يتم حفظه كـ PDF'
        : 'PDF, resim veya her türlü belgeyi PDF olarak yükle',
    openPhoneCam:
      lang === 'de' ? 'Handy-Kamera öffnen' : lang === 'ar' ? 'فتح كاميرا الهاتف' : 'Kamera ile Çek',
    pickFile:
      lang === 'de' ? 'Andere Datei wählen' : lang === 'ar' ? 'اختيار ملف آخر' : 'Dosya Seç',
    draftSub:
      lang === 'de'
        ? 'Beleg als PDF erfassen – danach Ausgabe ergänzen & speichern'
        : lang === 'ar'
        ? 'إضافة الإيصال كـ PDF ثم إكمال بيانات المصروف'
        : 'Belgeyi PDF olarak ekleyin — ardından tutarı yazıp kaydedin',
    useAsPdf:
      lang === 'de' ? 'Als PDF übernehmen' : lang === 'ar' ? 'اعتماد كـ PDF' : 'PDF Olarak Ekle',
    backChoices:
      lang === 'de' ? 'Auswahl ändern' : lang === 'ar' ? 'تغيير الخيار' : 'Geri (Seçenekler)',
    fallbackHint:
      lang === 'de'
        ? 'Falls die Live-Kamera im Browser blockiert ist, nutzen Sie direkt „Handy-Kamera öffnen“.'
        : lang === 'ar'
        ? 'إذا لم تفتح الكاميرا المباشرة، اضغط على زر فتح كاميرا الهاتف بالأسفل.'
        : 'Canlı kamera tarayıcıda engelliyse doğrudan "Kamera ile Çek" butonuna dokunun.',
    pdfReady:
      lang === 'de'
        ? 'PDF-Dokument bereit für Finanzamt'
        : lang === 'ar'
        ? 'ملف PDF جاهز'
        : 'Finanzamt için PDF belgesi hazır',
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white border border-[#E2E5E9] rounded-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E2E5E9]">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-[#14181F]">{t.captureTitle}</h3>
            <p className="text-xs text-[#525B68] mt-0.5 tabular-nums truncate">
              {transaction
                ? `${transaction.date} · ${t.txCategories[transaction.category]} · ${formatCurrency(transaction.amount, lang)}`
                : labels.draftSub}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#525B68] hover:bg-[#F1F3F6] hover:text-[#14181F] shrink-0 cursor-pointer"
            aria-label={t.closeBtn}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Hidden inputs */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileSelect}
            className="hidden"
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="*/*"
            onChange={handleFileSelect}
            className="hidden"
          />

          {fileError && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#FEF2F2] border border-[#E3010B]/30 text-xs font-medium text-[#B91C1C]">
              {fileError}
            </div>
          )}

          {/* STEP 1: 2-OPTION CHOOSER */}
          {step === 'choose' && (
            <div className="space-y-4 py-1">
              <div className="text-center space-y-1">
                <p className="text-sm font-bold text-[#14181F]">{labels.chooseTitle}</p>
                <p className="text-xs text-[#525B68] leading-relaxed">{labels.chooseSub}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <button
                  type="button"
                  onClick={() => {
                    void startCamera();
                  }}
                  disabled={processingFile}
                  className="group flex flex-col items-center text-center gap-3 p-6 rounded-2xl border-2 border-[#E2E5E9] bg-[#F8F9FA] hover:border-[#E3010B] hover:bg-[#FEF2F2]/60 transition-all cursor-pointer disabled:opacity-60"
                >
                  <div className="w-14 h-14 rounded-2xl bg-[#E3010B] text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                    <Camera className="w-7 h-7" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-[#14181F]">{labels.optionCamera}</p>
                    <p className="text-[11px] text-[#525B68] leading-snug">
                      {labels.optionCameraHint}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={processingFile}
                  className="group flex flex-col items-center text-center gap-3 p-6 rounded-2xl border-2 border-[#E2E5E9] bg-[#F8F9FA] hover:border-[#0B2D59] hover:bg-[#EFF6FF]/70 transition-all cursor-pointer disabled:opacity-60"
                >
                  <div className="w-14 h-14 rounded-2xl bg-[#0B2D59] text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                    <FolderOpen className="w-7 h-7" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-[#14181F]">{labels.optionFile}</p>
                    <p className="text-[11px] text-[#525B68] leading-snug">
                      {labels.optionFileHint}
                    </p>
                  </div>
                </button>
              </div>

              {processingFile && (
                <p className="text-center text-xs font-medium text-[#0B2D59]">
                  {lang === 'de'
                    ? 'Datei wird für PDF vorbereitet...'
                    : lang === 'ar'
                    ? 'جارٍ تجهيز الملف...'
                    : 'Dosya PDF formatına hazırlanıyor...'}
                </p>
              )}
            </div>
          )}

          {/* STEP 2: LIVE CAMERA */}
          {step === 'camera' && (
            <>
              <p className="text-xs text-[#525B68] leading-relaxed">{t.captureHint}</p>
              <div className="bg-[#14181F] rounded-xl min-h-[250px] flex items-center justify-center overflow-hidden border border-[#E2E5E9]">
                {cameraActive ? (
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className="w-full max-h-[360px] object-contain"
                  />
                ) : (
                  <div className="p-6 text-center text-white/90 space-y-3 max-w-sm">
                    <Camera className="w-10 h-10 mx-auto text-[#E3010B]" />
                    <p className="text-sm font-medium">{cameraError || t.loadingLabel}</p>
                    <p className="text-[11px] text-white/70 leading-relaxed">{labels.fallbackHint}</p>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => cameraInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl cursor-pointer"
                      >
                        <Camera className="w-4 h-4" />
                        {labels.openPhoneCam}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleBackToChoices}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#14181F] border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  {labels.backChoices}
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  {cameraActive ? (
                    <button
                      type="button"
                      onClick={handleTakePhoto}
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      {t.captureTakePhoto}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      {labels.openPhoneCam}
                    </button>
                  )}
                </div>
              </div>
            </>
          )}

          {/* STEP 3: PREVIEW & SAVE AS PDF */}
          {step === 'preview' && capturedUrl && (
            <>
              <div className="bg-[#14181F] rounded-xl min-h-[240px] flex items-center justify-center overflow-hidden border border-[#E2E5E9]">
                {isPdfPreview ? (
                  <div className="p-8 text-center text-white space-y-3">
                    <div className="w-16 h-16 rounded-2xl bg-[#E3010B]/20 border border-[#E3010B]/40 flex items-center justify-center mx-auto">
                      <FileText className="w-9 h-9 text-[#F87171]" />
                    </div>
                    <p className="text-sm font-bold">{labels.pdfReady}</p>
                    {selectedFileName && (
                      <p className="text-xs font-mono text-white/80 break-all max-w-md mx-auto">
                        {selectedFileName}
                      </p>
                    )}
                  </div>
                ) : (
                  <img
                    src={capturedUrl}
                    alt="Quittung"
                    className="max-h-[380px] w-auto object-contain"
                  />
                )}
              </div>

              {selectedFileName && !isPdfPreview && (
                <p className="text-[11px] text-[#525B68] font-mono truncate">
                  {selectedFileName} → {toPdfFileName(selectedFileName, `Quittung_${todayIso()}`)}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleBackToChoices}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#14181F] border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    {labels.backChoices}
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#14181F] border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    {labels.pickFile}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl disabled:opacity-60 cursor-pointer"
                >
                  {isDraft ? <Check className="w-4 h-4" /> : <FileDown className="w-4 h-4" />}
                  {saving ? t.savingBtn : isDraft ? labels.useAsPdf : t.captureSavePdf}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
