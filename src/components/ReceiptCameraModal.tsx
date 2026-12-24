import { useEffect, useRef, useState } from 'react';
import { Camera, FileDown, RotateCcw, Upload, X } from 'lucide-react';
import type { Translations } from '../i18n';
import { compressImageFileToDataUrl, formatCurrency } from '../lib/format';
import type { CashTransaction, Language } from '../types';

interface ReceiptCameraModalProps {
  t: Translations;
  lang: Language;
  transaction: CashTransaction;
  existingImageUrl?: string;
  onClose: () => void;
  onSaveReceipt: (imageDataUrl: string, fileName: string) => Promise<void>;
}

export function ReceiptCameraModal({
  t,
  lang,
  transaction,
  existingImageUrl,
  onClose,
  onSaveReceipt,
}: ReceiptCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [capturedUrl, setCapturedUrl] = useState<string | null>(existingImageUrl || null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file, 1100, 1400, 0.74);
      setCapturedUrl(compressed);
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
      const fileName = `Quittung_${transaction.date}_${transaction.receiptNo || transaction.id}.pdf`;
      await onSaveReceipt(capturedUrl, fileName);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className="bg-white border border-[#E2E5E9] w-full max-w-xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E5E9]">
          <div>
            <h3 className="text-base font-semibold text-[#14181F]">{t.captureTitle}</h3>
            <p className="text-xs text-[#525B68] mt-0.5 tabular-nums">
              {transaction.date} · {t.txCategories[transaction.category]} ·{' '}
              {formatCurrency(transaction.amount, lang)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="w-8 h-8 flex items-center justify-center text-[#525B68] hover:text-[#14181F] cursor-pointer"
            aria-label={t.closeBtn}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-[#525B68] leading-relaxed">{t.captureHint}</p>

          <div className="bg-[#14181F] min-h-[260px] flex items-center justify-center overflow-hidden border border-[#E2E5E9]">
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
              <div className="p-8 text-center text-white/80 space-y-3">
                <Camera className="w-10 h-10 mx-auto opacity-60" />
                <p className="text-sm">{cameraError || t.loadingLabel}</p>
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileSelect}
            className="hidden"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              {!capturedUrl && cameraActive && (
                <button
                  type="button"
                  onClick={handleTakePhoto}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#C81018] hover:bg-[#A10D13] cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  {t.captureTakePhoto}
                </button>
              )}
              {capturedUrl && (
                <button
                  type="button"
                  onClick={handleRetake}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#14181F] border border-[#E2E5E9] hover:bg-[#F1F3F6] cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  {t.captureRetake}
                </button>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#14181F] border border-[#E2E5E9] hover:bg-[#F1F3F6] cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                {t.captureUploadFallback}
              </button>
            </div>

            {capturedUrl && (
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#C81018] disabled:opacity-60 cursor-pointer"
              >
                <FileDown className="w-4 h-4" />
                {saving ? t.savingBtn : t.captureSavePdf}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
