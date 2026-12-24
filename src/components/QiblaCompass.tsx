import { useEffect, useRef, useState } from 'react';
import { Compass, LocateFixed, RotateCcw } from 'lucide-react';
import {
  BURSCHEID_COORDS,
  calculateDistanceToKaabaKm,
  calculateQiblaBearing,
} from '../lib/islamic';
import type { Language } from '../types';

interface QiblaCompassProps {
  lang: Language;
  compact?: boolean;
}

const LABELS: Record<
  Language,
  {
    title: string;
    subtitleBurscheid: string;
    subtitleGps: string;
    qiblaAngle: string;
    distance: string;
    headingLabel: string;
    turnLeft: string;
    turnRight: string;
    alignedLabel: string;
    directionSE: string;
    liveSensorBtn: string;
    sensorActive: string;
    sensorWaiting: string;
    sensorUnsupported: string;
    gpsBtn: string;
    gpsActive: string;
    gpsDenied: string;
    manualHint: string;
    north: string;
    east: string;
    south: string;
    west: string;
    reset: string;
  }
> = {
  tr: {
    title: 'Kıble Pusulası',
    subtitleBurscheid: 'Burscheid (Massiefen 1) → Kâbe-i Muazzama',
    subtitleGps: 'Canlı Konumunuz → Kâbe-i Muazzama',
    qiblaAngle: 'Kıble Açısı',
    distance: 'Mesafe',
    headingLabel: 'Cihaz Yönü',
    turnLeft: 'sola dönün',
    turnRight: 'sağa dönün',
    alignedLabel: 'Kıbleye yöneldiniz!',
    directionSE: 'GD',
    liveSensorBtn: 'Pusula Sensörünü Aç',
    sensorActive: 'Canlı pusula aktif',
    sensorWaiting: 'Sensör verisi bekleniyor… Telefonu düz tutup 8 çizin.',
    sensorUnsupported: 'Bu cihazda gerçek pusula sensörü yok. Bilgisayarda alttaki sürgü ile yönünüzü ayarlayın.',
    gpsBtn: 'Konumumu Kullan',
    gpsActive: 'GPS aktif',
    gpsDenied: 'Konum izni alınamadı — Burscheid konumu kullanılıyor.',
    manualHint: 'Cihazınızın baktığı kuzey açısını ayarlayın:',
    north: 'K',
    east: 'D',
    south: 'G',
    west: 'B',
    reset: 'Sıfırla',
  },
  de: {
    title: 'Qibla-Kompass',
    subtitleBurscheid: 'Burscheid (Massiefen 1) → Kaaba (Mekka)',
    subtitleGps: 'Ihr Standort → Kaaba (Mekka)',
    qiblaAngle: 'Qibla-Winkel',
    distance: 'Entfernung',
    headingLabel: 'Ausrichtung',
    turnLeft: 'links drehen',
    turnRight: 'rechts drehen',
    alignedLabel: 'Genau auf Qibla ausgerichtet!',
    directionSE: 'SO',
    liveSensorBtn: 'Kompass-Sensor aktivieren',
    sensorActive: 'Live-Kompass aktiv',
    sensorWaiting: 'Warte auf Sensordaten… Telefon flach halten & kalibrieren.',
    sensorUnsupported: 'Kein echter Kompasssensor erkannt. Am Computer den Regler unten nutzen.',
    gpsBtn: 'Meinen Standort nutzen',
    gpsActive: 'GPS aktiv',
    gpsDenied: 'Standort nicht verfügbar — Burscheid wird verwendet.',
    manualHint: 'Blickrichtung (0° = Nord) manuell einstellen:',
    north: 'N',
    east: 'O',
    south: 'S',
    west: 'W',
    reset: 'Zurücksetzen',
  },
  ar: {
    title: 'بوصلة القبلة',
    subtitleBurscheid: 'بورشيد ← الكعبة المشرفة (مكة المكرمة)',
    subtitleGps: 'موقعك الحالي ← الكعبة المشرفة',
    qiblaAngle: 'زاوية القبلة',
    distance: 'المسافة',
    headingLabel: 'اتجاه الجهاز',
    turnLeft: 'استدر يساراً',
    turnRight: 'استدر يميناً',
    alignedLabel: 'أنت تتجه نحو القبلة!',
    directionSE: 'جنوب شرق',
    liveSensorBtn: 'تفعيل حساس البوصلة',
    sensorActive: 'البوصلة المباشرة مفعّلة',
    sensorWaiting: 'بانتظار بيانات الحساس… أمسك الهاتف أفقياً.',
    sensorUnsupported: 'لا يوجد حساس بوصلة في هذا الجهاز. استخدم المؤشر أدناه.',
    gpsBtn: 'استخدام موقعي',
    gpsActive: 'GPS مفعّل',
    gpsDenied: 'تعذر الوصول للموقع — يتم استخدام بورشيد.',
    manualHint: 'اضبط اتجاه الشمال يدوياً:',
    north: 'ش',
    east: 'ق',
    south: 'ج',
    west: 'غ',
    reset: 'إعادة',
  },
};

function getScreenOrientationAngle(): number {
  if (typeof window === 'undefined') return 0;
  const so = window.screen?.orientation?.angle;
  if (typeof so === 'number' && Number.isFinite(so)) return so;
  const legacy = (window as unknown as { orientation?: number }).orientation;
  return typeof legacy === 'number' && Number.isFinite(legacy) ? legacy : 0;
}

function getCompassDirectionLabel(deg: number, lang: Language): string {
  const norm = ((deg % 360) + 360) % 360;
  const tr = ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'];
  const de = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
  const ar = ['ش', 'ش.ق', 'ق', 'ج.ق', 'ج', 'ج.غ', 'غ', 'ش.غ'];
  const idx = Math.round(norm / 45) % 8;
  return lang === 'de' ? de[idx] : lang === 'ar' ? ar[idx] : tr[idx];
}

export function QiblaCompass({ lang, compact = false }: QiblaCompassProps) {
  const tx = LABELS[lang];
  const [coords, setCoords] = useState(BURSCHEID_COORDS);
  const [usingGps, setUsingGps] = useState(false);

  const qiblaBearing = calculateQiblaBearing(coords.lat, coords.lon);
  const distanceKm = calculateDistanceToKaabaKm(coords.lat, coords.lon);

  const [deviceHeading, setDeviceHeading] = useState(0);
  // Accumulated continuous rotation angle so dial never spins 359° backward across North
  const [unwrappedDialDeg, setUnwrappedDialDeg] = useState(0);
  const lastTargetDialRef = useRef(0);

  const [sensorRequested, setSensorRequested] = useState(false);
  const [hasLiveReading, setHasLiveReading] = useState(false);
  const [sensorMsg, setSensorMsg] = useState<string | null>(null);
  const [gpsMsg, setGpsMsg] = useState<string | null>(null);
  const vibratedRef = useRef(false);

  const applyHeading = (nextHeadingRaw: number) => {
    const nextHeading = ((nextHeadingRaw % 360) + 360) % 360;
    const rounded = Math.round(nextHeading);
    setDeviceHeading(rounded);

    const targetDial = -nextHeading;
    const prev = lastTargetDialRef.current;
    // Shortest signed angular delta in [-180, 180]
    const delta = ((((targetDial - prev) % 360) + 540) % 360) - 180;
    lastTargetDialRef.current = targetDial;
    setUnwrappedDialDeg((u) => u + delta);
  };

  useEffect(() => {
    if (!sensorRequested) return;
    let receivedAny = false;
    const timer = window.setTimeout(() => {
      if (!receivedAny) {
        setSensorMsg(tx.sensorUnsupported);
        setSensorRequested(false);
      }
    }, 2000);

    const handleOrientation = (event: DeviceOrientationEvent) => {
      const ev = event as DeviceOrientationEvent & {
        webkitCompassHeading?: number;
        webkitCompassAccuracy?: number;
      };

      let heading: number | null = null;
      const screenAngle = getScreenOrientationAngle();

      // 1. iOS Safari true magnetic heading
      if (typeof ev.webkitCompassHeading === 'number' && Number.isFinite(ev.webkitCompassHeading)) {
        heading = ev.webkitCompassHeading + screenAngle;
      }
      // 2. Android Chrome absolute orientation (alpha is CCW from North -> heading = 360 - alpha)
      else if (event.type === 'deviceorientationabsolute' && typeof event.alpha === 'number') {
        heading = (360 - event.alpha + screenAngle) % 360;
      }
      // 3. Fallback only if marked explicitly absolute
      else if (event.absolute === true && typeof event.alpha === 'number') {
        heading = (360 - event.alpha + screenAngle) % 360;
      }

      if (heading !== null && Number.isFinite(heading)) {
        receivedAny = true;
        setHasLiveReading(true);
        setSensorMsg(null);
        applyHeading(heading);
      }
    };

    // Listen to absolute orientation first (Android Chrome true compass), plus standard (iOS webkitCompassHeading)
    window.addEventListener('deviceorientationabsolute' as keyof WindowEventMap, handleOrientation as EventListener, true);
    window.addEventListener('deviceorientation', handleOrientation, true);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('deviceorientationabsolute' as keyof WindowEventMap, handleOrientation as EventListener, true);
      window.removeEventListener('deviceorientation', handleOrientation, true);
    };
  }, [sensorRequested, tx.sensorUnsupported]);

  // Signed shortest offset from current device heading to Qibla (-180..+180)
  const signedDiff = ((((qiblaBearing - deviceHeading) % 360) + 540) % 360) - 180;
  const absDiff = Math.abs(signedDiff);
  const isAligned = absDiff <= 5;

  useEffect(() => {
    if (hasLiveReading && isAligned && !vibratedRef.current) {
      vibratedRef.current = true;
      try {
        navigator.vibrate?.(40);
      } catch {
        // ignore unsupported vibrate
      }
    } else if (!isAligned) {
      vibratedRef.current = false;
    }
  }, [hasLiveReading, isAligned]);

  const enableSensor = async () => {
    setSensorMsg(null);
    setHasLiveReading(false);
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setSensorMsg(tx.sensorUnsupported);
      return;
    }
    const DOE = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    try {
      if (typeof DOE?.requestPermission === 'function') {
        const res = await DOE.requestPermission();
        if (res !== 'granted') {
          setSensorMsg(tx.sensorUnsupported);
          return;
        }
      }
      setSensorRequested(true);
      setSensorMsg(tx.sensorWaiting);
    } catch {
      setSensorMsg(tx.sensorUnsupported);
    }
  };

  const enableGps = () => {
    setGpsMsg(null);
    if (!navigator.geolocation) {
      setGpsMsg(tx.gpsDenied);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lon: Number(pos.coords.longitude.toFixed(4)),
        });
        setUsingGps(true);
      },
      () => {
        setGpsMsg(tx.gpsDenied);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const size = compact ? 188 : 272;
  const dirLabel = getCompassDirectionLabel(qiblaBearing, lang);

  return (
    <div className={`flex flex-col items-center ${compact ? 'gap-3' : 'gap-5'}`}>
      {!compact && (
        <div className="text-center space-y-1">
          <h2 className="font-display text-2xl font-semibold text-[#14181F]">{tx.title}</h2>
          <p className="text-sm text-[#525B68]">
            {usingGps ? tx.subtitleGps : tx.subtitleBurscheid}
          </p>
        </div>
      )}

      {/* Compass SVG Dial */}
      <div
        className="relative select-none mx-auto"
        style={{ width: size, height: size, maxWidth: '100%', aspectRatio: '1 / 1' }}
      >
        {/* Fixed top phone-heading pointer */}
        <div
          aria-hidden="true"
          className={`absolute -top-2.5 left-1/2 -translate-x-1/2 w-0 h-0 border-x-[8px] border-x-transparent border-b-[12px] z-10 transition-colors ${
            isAligned ? 'border-b-[#15803D]' : 'border-b-[#E3010B]'
          }`}
        />

        <svg
          viewBox="0 0 240 240"
          className="w-full h-full drop-shadow-xs"
          role="img"
          aria-label={`${tx.title} ${qiblaBearing}°`}
        >
          {/* Outer bezel (turns green when aligned to Qibla!) */}
          <circle
            cx="120"
            cy="120"
            r="114"
            fill="#FFFFFF"
            stroke={isAligned ? '#15803D' : '#CFD5DE'}
            strokeWidth={isAligned ? '5' : '3'}
          />
          <circle cx="120" cy="120" r="102" fill={isAligned ? '#F0FDF4' : '#F8F9FA'} stroke="#E2E5E9" strokeWidth="1" />

          {/* Rotating compass rose (rotates -deviceHeading so North always points to true North) */}
          <g
            style={{
              transform: `rotate(${unwrappedDialDeg}deg)`,
              transformOrigin: '120px 120px',
              transition: hasLiveReading ? 'transform 120ms linear' : 'transform 180ms ease-out',
            }}
          >
            {/* Tick marks every 15 deg */}
            {Array.from({ length: 24 }).map((_, i) => {
              const ang = i * 15;
              const major = ang % 90 === 0;
              return (
                <line
                  key={ang}
                  x1="120"
                  y1={major ? 16 : 20}
                  x2="120"
                  y2={major ? 29 : 25}
                  stroke={ang === 0 ? '#E3010B' : '#64748B'}
                  strokeWidth={major ? 2.6 : 1.2}
                  transform={`rotate(${ang} 120 120)`}
                />
              );
            })}

            {/* Cardinal labels */}
            <text x="120" y="45" textAnchor="middle" fontSize="14" fontWeight="700" fill="#E3010B">
              {tx.north}
            </text>
            <text x="196" y="125" textAnchor="middle" fontSize="13" fontWeight="600" fill="#334155">
              {tx.east}
            </text>
            <text x="120" y="203" textAnchor="middle" fontSize="13" fontWeight="600" fill="#334155">
              {tx.south}
            </text>
            <text x="44" y="125" textAnchor="middle" fontSize="13" fontWeight="600" fill="#334155">
              {tx.west}
            </text>

            {/* Qibla direction arrow anchored at exact true bearing on rose */}
            <g transform={`rotate(${qiblaBearing} 120 120)`}>
              <line
                x1="120"
                y1="120"
                x2="120"
                y2="34"
                stroke="#15803D"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              <polygon points="120,19 110,39 130,39" fill="#15803D" />
              {/* Kaaba miniature cube marker */}
              <rect
                x="111"
                y="48"
                width="18"
                height="18"
                rx="2.5"
                fill="#14181F"
                stroke="#D97706"
                strokeWidth="2.2"
              />
              <line x1="111" y1="53" x2="129" y2="53" stroke="#D97706" strokeWidth="1.5" />
            </g>
          </g>

          {/* Center pivot */}
          <circle cx="120" cy="120" r="8" fill="#14181F" />
          <circle cx="120" cy="120" r="3" fill="#FFFFFF" />
        </svg>
      </div>

      {/* Live alignment guidance */}
      <div
        className={`text-xs font-semibold px-3 py-1 rounded-full ${
          isAligned ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#F1F3F6] text-[#14181F]'
        }`}
      >
        {isAligned
          ? tx.alignedLabel
          : `${Math.round(absDiff)}° ${signedDiff > 0 ? tx.turnRight : tx.turnLeft}`}
      </div>

      {/* Bearing metrics */}
      <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-[#525B68]">
        <div>
          <span>{tx.qiblaAngle}: </span>
          <strong className="font-mono text-[#15803D] tabular-nums">
            {qiblaBearing}° ({dirLabel})
          </strong>
        </div>
        <span aria-hidden="true">·</span>
        <div>
          <span>{tx.distance}: </span>
          <strong className="font-mono text-[#14181F] tabular-nums">{distanceKm} km</strong>
        </div>
      </div>

      {/* Sensor & GPS Controls */}
      <div className="w-full max-w-xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={enableSensor}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl cursor-pointer transition-colors"
          >
            <Compass className="w-3.5 h-3.5" />
            {hasLiveReading ? tx.sensorActive : tx.liveSensorBtn}
          </button>

          {!compact && (
            <button
              type="button"
              onClick={enableGps}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border cursor-pointer transition-colors ${
                usingGps
                  ? 'bg-[#EFF6FF] text-[#0B2D59] border-[#0B2D59]/35'
                  : 'bg-white text-[#14181F] border-[#E2E5E9] hover:bg-[#F1F3F6]'
              }`}
            >
              <LocateFixed className="w-3.5 h-3.5" />
              {usingGps ? tx.gpsActive : tx.gpsBtn}
            </button>
          )}

          {(deviceHeading !== 0 || sensorRequested || hasLiveReading) && (
            <button
              type="button"
              onClick={() => {
                setSensorRequested(false);
                setHasLiveReading(false);
                setSensorMsg(null);
                applyHeading(0);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-[#525B68] bg-white border border-[#E2E5E9] rounded-xl cursor-pointer"
              title={tx.reset}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {sensorMsg && <p className="text-[11px] text-[#B45309] text-center leading-snug">{sensorMsg}</p>}
        {gpsMsg && <p className="text-[11px] text-[#B45309] text-center leading-snug">{gpsMsg}</p>}

        {!compact && (
          <div className="space-y-1 pt-2 border-t border-[#E2E5E9]">
            <div className="flex items-center justify-between text-[11px] text-[#525B68]">
              <span>{tx.manualHint}</span>
              <span className="font-mono font-semibold text-[#14181F] tabular-nums">
                {deviceHeading}° ({getCompassDirectionLabel(deviceHeading, lang)})
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={359}
              value={deviceHeading}
              onChange={(e) => {
                setSensorRequested(false);
                setHasLiveReading(false);
                applyHeading(Number(e.target.value));
              }}
              className="w-full accent-[#15803D] cursor-pointer"
            />
          </div>
        )}
      </div>
    </div>
  );
}
