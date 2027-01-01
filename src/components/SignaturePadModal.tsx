import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Eraser, PenTool, Undo2, Upload, X } from 'lucide-react';
import type { Language } from '../types';

interface SignaturePadModalProps {
  open: boolean;
  lang: Language;
  signerName: string;
  initialDataUrl?: string | null;
  onClose: () => void;
  onSave: (dataUrl: string) => void;
  onClear?: () => void;
}

const INK_COLORS = [
  { id: 'navy', value: '#0B2D59', label: 'Navy' },
  { id: 'black', value: '#111827', label: 'Schwarz' },
  { id: 'blue', value: '#1D4ED8', label: 'Blau' },
];

export function SignaturePadModal({
  open,
  lang,
  signerName,
  initialDataUrl = null,
  onClose,
  onSave,
  onClear,
}: SignaturePadModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const historyRef = useRef<string[]>([]);

  const [inkColor, setInkColor] = useState<string>('#0B2D59');
  const [strokeWidth, setStrokeWidth] = useState<number>(3.2);
  const [hasInk, setHasInk] = useState<boolean>(false);
  const [canUndo, setCanUndo] = useState<boolean>(false);
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);

  const setupCanvas = useCallback((existingUrl: string | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || 640));
    const h = Math.max(200, Math.round(rect.height || 260));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    historyRef.current = [];
    setCanUndo(false);
    setUploadedPreview(null);

    if (existingUrl) {
      const img = new Image();
      img.onload = () => {
        const currentCanvas = canvasRef.current;
        if (!currentCanvas) return;
        const c = currentCanvas.getContext('2d');
        if (!c) return;
        const maxW = w * 0.88;
        const maxH = h * 0.82;
        const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
        const dw = img.width * ratio;
        const dh = img.height * ratio;
        c.clearRect(0, 0, w, h);
        c.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
        setHasInk(true);
      };
      img.src = existingUrl;
    } else {
      setHasInk(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const id = window.requestAnimationFrame(() => setupCanvas(initialDataUrl));
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(id);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, initialDataUrl, onClose, setupCanvas]);

  if (!open) return null;

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const pushSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const snap = canvas.toDataURL('image/png');
      historyRef.current = [...historyRef.current.slice(-19), snap];
      setCanUndo(true);
    } catch {
      // ignore snapshot errors
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (uploadedPreview) {
      setUploadedPreview(null);
      setupCanvas(null);
    }
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    e.preventDefault();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
    pushSnapshot();
    const pt = getCanvasPoint(e);
    isDrawingRef.current = true;
    lastPointRef.current = pt;

    const pressure = e.pointerType === 'pen' && e.pressure > 0 ? Math.max(0.45, Math.min(1.6, e.pressure * 1.4)) : 1;
    ctx.fillStyle = inkColor;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, (strokeWidth * pressure) / 2, 0, Math.PI * 2);
    ctx.fill();
    setHasInk(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !lastPointRef.current) return;
    e.preventDefault();

    const pt = getCanvasPoint(e);
    const pressure = e.pointerType === 'pen' && e.pressure > 0 ? Math.max(0.45, Math.min(1.6, e.pressure * 1.4)) : 1;

    ctx.strokeStyle = inkColor;
    ctx.lineWidth = strokeWidth * pressure;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPointRef.current = pt;
    setHasInk(true);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || historyRef.current.length === 0) return;

    const prev = historyRef.current[historyRef.current.length - 1];
    historyRef.current = historyRef.current.slice(0, -1);
    setCanUndo(historyRef.current.length > 0);

    const rect = canvas.getBoundingClientRect();
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, rect.width, rect.height);
      ctx.drawImage(img, 0, 0, rect.width, rect.height);
      setHasInk(historyRef.current.length > 0 || !isCanvasBlank(canvas));
    };
    img.src = prev;
  };

  const handleClearCanvas = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      pushSnapshot();
      const ctx = canvas.getContext('2d');
      const rect = canvas.getBoundingClientRect();
      ctx?.clearRect(0, 0, rect.width, rect.height);
    }
    setUploadedPreview(null);
    setHasInk(false);
  };

  const handleDeleteSaved = () => {
    handleClearCanvas();
    historyRef.current = [];
    setCanUndo(false);
    onClear?.();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      if (!url) return;
      setUploadedPreview(url);
      setupCanvas(url);
    };
    reader.readAsDataURL(file);
  };

  const exportTrimmedSignature = (): string | null => {
    if (uploadedPreview) return uploadedPreview;
    const canvas = canvasRef.current;
    if (!canvas) return null;
    if (isCanvasBlank(canvas)) return null;

    // Trim excess transparent whitespace so the signature sits tightly above the line
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas.toDataURL('image/png');
    const data = ctx.getImageData(0, 0, w, h).data;

    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;
    let found = false;

    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const alpha = data[(y * w + x) * 4 + 3];
        if (alpha > 12) {
          found = true;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (!found) return null;

    const pad = 16;
    const sx = Math.max(0, minX - pad);
    const sy = Math.max(0, minY - pad);
    const sw = Math.min(w - sx, maxX - minX + pad * 2);
    const sh = Math.min(h - sy, maxY - minY + pad * 2);

    const out = document.createElement('canvas');
    const maxOutW = 640;
    const scale = Math.min(1, maxOutW / Math.max(sw, 1));
    out.width = Math.max(1, Math.round(sw * scale));
    out.height = Math.max(1, Math.round(sh * scale));
    const outCtx = out.getContext('2d');
    if (!outCtx) return canvas.toDataURL('image/png');
    outCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
  };

  const handleConfirmSave = () => {
    const dataUrl = exportTrimmedSignature();
    if (!dataUrl) {
      onClear?.();
      onClose();
      return;
    }
    onSave(dataUrl);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'de' ? 'Digitale Unterschrift' : 'Dijital İmza'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-[#E2E5E9] rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E2E5E9] bg-[#F8F9FA]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#0B2D59] text-white flex items-center justify-center shrink-0">
              <PenTool className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#14181F] truncate">
                {lang === 'de'
                  ? 'Digitale Unterschrift (Stempel-Bereich)'
                  : lang === 'ar'
                  ? 'التوقيع الرقمي'
                  : 'Dijital İmza (Mühür / İmza Alanı)'}
              </h3>
              <p className="text-xs text-[#525B68] truncate">
                {lang === 'de'
                  ? `i.V. ${signerName} · Mit Stift, Finger oder Maus unterschreiben`
                  : lang === 'ar'
                  ? `i.V. ${signerName} · وقّع بالقلم أو الإصبع أو الماوس`
                  : `i.V. ${signerName} · Kalem, parmak veya fare ile imza atın`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl border border-[#E2E5E9] bg-white text-[#525B68] hover:text-[#14181F] hover:bg-[#F1F3F6] flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawing Area */}
        <div className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Ink colors */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#525B68]">
                {lang === 'de' ? 'Stift:' : 'Kalem:'}
              </span>
              {INK_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setInkColor(c.value)}
                  title={c.label}
                  className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                    inkColor === c.value ? 'border-[#E3010B] scale-110' : 'border-[#CBD5E1]'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
              <select
                value={String(strokeWidth)}
                onChange={(e) => setStrokeWidth(Number(e.target.value))}
                className="ms-1 px-2 py-1 text-xs border border-[#E2E5E9] rounded-lg bg-white text-[#14181F]"
                aria-label={lang === 'de' ? 'Strichstärke' : 'Kalem Kalınlığı'}
              >
                <option value="2.2">{lang === 'de' ? 'Fein' : 'İnce'}</option>
                <option value="3.2">{lang === 'de' ? 'Normal' : 'Orta'}</option>
                <option value="4.6">{lang === 'de' ? 'Dick' : 'Kalın'}</option>
              </select>
            </div>

            {/* Utility buttons */}
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#0B2D59] bg-[#F8F9FA] border border-[#CBD5E1] rounded-lg hover:bg-[#EFF6FF] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {lang === 'de' ? 'Bild laden' : 'Resim Yükle'}
              </button>
              <button
                type="button"
                onClick={handleUndo}
                disabled={!canUndo}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#14181F] bg-white border border-[#E2E5E9] rounded-lg hover:bg-[#F1F3F6] disabled:opacity-40 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                {lang === 'de' ? 'Zurück' : 'Geri'}
              </button>
              <button
                type="button"
                onClick={handleClearCanvas}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#B91C1C] bg-white border border-[#FECACA] rounded-lg hover:bg-[#FEF2F2] cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" />
                {lang === 'de' ? 'Löschen' : 'Temizle'}
              </button>
            </div>
          </div>

          {/* Enlarged Canvas with faint stamp preview watermark & baseline */}
          <div className="relative w-full h-[260px] sm:h-[300px] rounded-2xl border-2 border-dashed border-[#0B2D59]/35 bg-[#FCFDFF] overflow-hidden select-none">
            <img
              src="/assets/ditib-burscheid-stamp.png"
              alt=""
              aria-hidden="true"
              className="pointer-events-none select-none h-44 w-44 object-contain absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-15"
              style={{
                filter: 'sepia(1) saturate(8) hue-rotate(-52deg) brightness(0.86) contrast(1.15)',
              }}
            />
            <div className="pointer-events-none absolute inset-x-10 bottom-10 border-b border-[#94A3B8]" />
            <span className="pointer-events-none absolute inset-x-10 bottom-4 text-center text-[11px] font-medium text-[#64748B]">
              i.V. {signerName}
            </span>

            {!hasInk && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="px-3 py-1.5 rounded-full bg-white/85 border border-[#E2E5E9] text-xs font-medium text-[#64748B] shadow-2xs">
                  {lang === 'de'
                    ? 'Hier mit Stift oder Finger unterschreiben'
                    : lang === 'ar'
                    ? 'وقّع هنا بالقلم أو الإصبع'
                    : 'Buraya kalem veya parmağınızla imza atın'}
                </span>
              </div>
            )}

            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="relative z-10 w-full h-full touch-none cursor-crosshair block"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-t border-[#E2E5E9] bg-[#F8F9FA]">
          <button
            type="button"
            onClick={handleDeleteSaved}
            className="text-xs font-medium text-[#B91C1C] hover:underline cursor-pointer"
          >
            {lang === 'de' ? 'Gespeicherte Signatur entfernen' : 'Kayıtlı imzayı kaldır'}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-[#14181F] bg-white border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] cursor-pointer"
            >
              {lang === 'de' ? 'Abbrechen' : 'İptal'}
            </button>
            <button
              type="button"
              onClick={handleConfirmSave}
              disabled={!hasInk}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0B2D59] hover:bg-[#092347] disabled:opacity-50 rounded-xl cursor-pointer"
            >
              <Check className="w-4 h-4" />
              {lang === 'de' ? 'Unterschrift übernehmen' : 'İmzayı Uygula'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function isCanvasBlank(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx) return true;
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 10) return false;
  }
  return true;
}
