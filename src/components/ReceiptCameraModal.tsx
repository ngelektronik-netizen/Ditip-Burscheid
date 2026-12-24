import { useEffect, useRef, useState } from 'react';
import { Camera, Check, FileDown, Image as ImageIcon, RotateCcw, Upload, X } from 'lucide-react';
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
  onSaveReceipt: (imageDataUrl: string, fileName: string) => Promise<void> | void;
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
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const [capturedUrl, setCapturedUrl] = useState<string | null>(existingImageUrl || null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isDraft = draftMode || !transaction;

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const startCamera = async () => {
    setCameraError(null);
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
    if (!existingImageUrl) {
      startCamera();
    }
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    stopCamera();
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file, 1100, 1400, 0.74);
      setCapturedUrl(compressed);
      setCameraError(null);
      stopCamera();
    } catch {
      setCameraError(t.cameraUnavailable);
    }
  };

  const handleRetake = () => {
    setCapturedUrl(null);
    startCamera();
  };

  const handleSave = async () => {
    if (!capturedUrl) return;
    setSaving(true);
    try {
      const fileName = transaction
        ? `Quittung_${transaction.date}_${transaction.receiptNo || transaction.id}.pdf`
        : `Quittung_${todayIso()}_${Date.now()}.pdf`;
      await onSaveReceipt(capturedUrl, fileName);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const labels = {
    openPhoneCam:
      lang === 'de' ? 'Handy-Kamera öffnen' : lang === 'ar' ? 'فتح كاميرا الهاتف' : 'Kamera ile Çek',
    pickGallery:
      lang === 'de' ? 'Galerie / Datei' : lang === 'ar' ? 'المعرض / ملف' : 'Galeriden Seç',
    draftSub:
      lang === 'de'
        ? 'Belegfoto aufnehmen – danach Ausgabe ergänzen & speichern'
        : lang === 'ar'
        ? 'التقط صورة الإيصال أولاً ثم أكمل بيانات المصروف واحفظه'
        : 'Önce makbuz fotoğrafını çekin — ardından tutarı yazıp kaydedin',
    usePhoto:
      lang === 'de' ? 'Foto übernehmen' : lang === 'ar' ? 'اعتماد الصورة' : 'Fotoğrafı Kullan',
    fallbackHint:
      lang === 'de'
        ? 'Falls die Live-Kamera im Browser blockiert ist, nutzen Sie direkt „Handy-Kamera öffnen“.'
        : lang === 'ar'
        ? 'إذا لم تفتح الكاميرا المباشرة، اضغط على زر فتح كاميرا الهاتف بالأسفل.'
        : 'Canlı kamera tarayıcıda engelliyse doğrudan "Kamera ile Çek" butonuna dokunun.',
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
          <p className="text-xs text-[#525B68] leading-relaxed">{t.captureHint}</p>

          <div className="bg-[#14181F] rounded-xl min-h-[250px] flex items-center justify-center overflow-hidden border border-[#E2E5E9]">
            {capturedUrl ? (
              <img
                src={capturedUrl}
                alt="Quittung"
                className="max-h-[380px] w-auto object-contain"
              />
            ) : cameraActive ? (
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
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#14181F] bg-white hover:bg-[#F1F3F6] rounded-xl cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4" />
                    {labels.pickGallery}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Native mobile camera input (opens rear camera directly) */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileSelect}
            className="hidden"
          />

          {/* Gallery / file upload input (without forcing camera) */}
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileSelect}
            className="hidden"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {!capturedUrl && cameraActive && (
                <button
                  type="button"
                  onClick={handleTakePhoto}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  {t.captureTakePhoto}
                </button>
              )}
              {!capturedUrl && !cameraActive && (
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  {labels.openPhoneCam}
                </button>
              )}
              {capturedUrl && (
                <button
                  type="button"
                  onClick={handleRetake}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#14181F] border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  {t.captureRetake}
                </button>
              )}
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#14181F] border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                {labels.pickGallery}
              </button>
            </div>

            {capturedUrl && (
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl disabled:opacity-60 cursor-pointer"
              >
                {isDraft ? <Check className="w-4 h-4" /> : <FileDown className="w-4 h-4" />}
                {saving ? t.savingBtn : isDraft ? labels.usePhoto : t.captureSavePdf}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
