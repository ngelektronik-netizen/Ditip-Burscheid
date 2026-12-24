import { useEffect, useState } from 'react';
import { Compass, RotateCcw } from 'lucide-react';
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
    subtitle: string;
    qiblaAngle: string;
    distance: string;
    directionSE: string;
    liveSensorBtn: string;
    sensorActive: string;
    sensorUnsupported: string;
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
    subtitle: 'Burscheid (Massiefen 1) → Kâbe-i Muazzama',
    qiblaAngle: 'Kıble Açısı',
    distance: 'Mesafe',
    directionSE: 'Güneydoğu (GD)',
    liveSensorBtn: 'Telefon Pusulasını Aç',
    sensorActive: 'Canlı pusula aktif',
    sensorUnsupported: 'Cihazınızda pusula sensörü algılanmadı — aşağıdaki sürgüyü kullanabilirsiniz.',
    manualHint: 'Bilgisayar / test için kuzey yönünü çevirin:',
    north: 'K',
    east: 'D',
    south: 'G',
    west: 'B',
    reset: 'Sıfırla',
  },
  de: {
    title: 'Qibla-Kompass',
    subtitle: 'Burscheid (Massiefen 1) → Kaaba (Mekka)',
    qiblaAngle: 'Qibla-Winkel',
    distance: 'Entfernung',
    directionSE: 'Südosten (SO)',
    liveSensorBtn: 'Geräte-Kompass aktivieren',
    sensorActive: 'Live-Kompass aktiv',
    sensorUnsupported: 'Kein Kompasssensor erkannt — nutzen Sie den Drehregler unten.',
    manualHint: 'Nordrichtung manuell drehen (Desktop):',
    north: 'N',
    east: 'O',
    south: 'S',
    west: 'W',
    reset: 'Reset',
  },
  ar: {
    title: 'بوصلة القبلة',
    subtitle: 'بورشيد ← الكعبة المشرفة (مكة المكرمة)',
    qiblaAngle: 'زاوية القبلة',
    distance: 'المسافة',
    directionSE: 'جنوب شرق',
    liveSensorBtn: 'تفعيل بوصلة الهاتف',
    sensorActive: 'البوصلة المباشرة مفعّلة',
    sensorUnsupported: 'لم يتم العثور على حساس بوصلة — يمكنك استخدام المؤشر أدناه.',
    manualHint: 'تدوير اتجاه الشمال يدوياً:',
    north: 'ش',
    east: 'ق',
    south: 'ج',
    west: 'غ',
    reset: 'إعادة',
  },
};

export function QiblaCompass({ lang, compact = false }: QiblaCompassProps) {
  const tx = LABELS[lang];
  const qiblaBearing = calculateQiblaBearing(BURSCHEID_COORDS.lat, BURSCHEID_COORDS.lon);
  const distanceKm = calculateDistanceToKaabaKm(BURSCHEID_COORDS.lat, BURSCHEID_COORDS.lon);

  const [deviceHeading, setDeviceHeading] = useState(0);
  const [sensorOn, setSensorOn] = useState(false);
  const [sensorMsg, setSensorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!sensorOn) return;
    const handler = (event: DeviceOrientationEvent) => {
      const webkitHeading = (event as DeviceOrientationEvent & { webkitCompassHeading?: number })
        .webkitCompassHeading;
      if (typeof webkitHeading === 'number' && Number.isFinite(webkitHeading)) {
        setDeviceHeading(Math.round(webkitHeading));
      } else if (typeof event.alpha === 'number' && Number.isFinite(event.alpha)) {
        setDeviceHeading(Math.round((360 - event.alpha) % 360));
      }
    };
    window.addEventListener('deviceorientation', handler, true);
    return () => window.removeEventListener('deviceorientation', handler, true);
  }, [sensorOn]);

  const enableSensor = async () => {
    setSensorMsg(null);
    const DOE = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (!window.DeviceOrientationEvent) {
      setSensorMsg(tx.sensorUnsupported);
      return;
    }
    try {
      if (typeof DOE?.requestPermission === 'function') {
        const res = await DOE.requestPermission();
        if (res !== 'granted') {
          setSensorMsg(tx.sensorUnsupported);
          return;
        }
      }
      setSensorOn(true);
    } catch {
      setSensorMsg(tx.sensorUnsupported);
    }
  };

  // Dial rotates counter to device heading; Qibla needle points at (qiblaBearing - deviceHeading)
  const dialRotation = -deviceHeading;
  const relativeQibla = (qiblaBearing - deviceHeading + 360) % 360;
  const size = compact ? 188 : 260;

  return (
    <div className={`flex flex-col items-center ${compact ? 'gap-3' : 'gap-6'}`}>
      {!compact && (
        <div className="text-center space-y-1">
          <h2 className="font-display text-2xl font-semibold text-[#14181F]">{tx.title}</h2>
          <p className="text-sm text-[#525B68]">{tx.subtitle}</p>
        </div>
      )}

      {/* Compass SVG Dial */}
      <div className="relative select-none" style={{ width: size, height: size }}>
        {/* Fixed top marker */}
        <div
          aria-hidden="true"
          className="absolute -top-2 left-1/2 -translate-x-1/2 w-0 h-0 border-x-[7px] border-x-transparent border-b-[10px] border-b-[#14181F] z-10"
        />

        <svg
          viewBox="0 0 240 240"
          className="w-full h-full drop-shadow-xs"
          role="img"
          aria-label={`${tx.title} ${qiblaBearing}°`}
        >
          {/* Outer bezel */}
          <circle cx="120" cy="120" r="114" fill="#FFFFFF" stroke="#CFD5DE" strokeWidth="3" />
          <circle cx="120" cy="120" r="102" fill="#F8F9FA" stroke="#E2E5E9" strokeWidth="1" />

          {/* Rotating compass rose */}
          <g
            style={{
              transform: `rotate(${dialRotation}deg)`,
              transformOrigin: '120px 120px',
              transition: 'transform 180ms ease-out',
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
                  y2={major ? 28 : 25}
                  stroke={ang === 0 ? '#C81018' : '#64748B'}
                  strokeWidth={major ? 2.5 : 1.2}
                  transform={`rotate(${ang} 120 120)`}
                />
              );
            })}

            {/* Cardinal labels */}
            <text x="120" y="45" textAnchor="middle" fontSize="14" fontWeight="700" fill="#C81018">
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

            {/* Qibla direction arrow (fixed to true bearing on rose) */}
            <g transform={`rotate(${qiblaBearing} 120 120)`}>
              <line
                x1="120"
                y1="120"
                x2="120"
                y2="34"
                stroke="#15803D"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <polygon points="120,22 111,40 129,40" fill="#15803D" />
              {/* Kaaba miniature cube marker */}
              <rect
                x="112"
                y="50"
                width="16"
                height="16"
                rx="2"
                fill="#14181F"
                stroke="#D97706"
                strokeWidth="2"
              />
            </g>
          </g>

          {/* Center pivot */}
          <circle cx="120" cy="120" r="8" fill="#14181F" />
          <circle cx="120" cy="120" r="3" fill="#FFFFFF" />
        </svg>
      </div>

      {/* Bearing metrics */}
      <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-[#525B68]">
        <div>
          <span>{tx.qiblaAngle}: </span>
          <strong className="font-mono text-[#15803D] tabular-nums">
            {qiblaBearing}° {tx.directionSE}
          </strong>
        </div>
        <span aria-hidden="true">·</span>
        <div>
          <span>{tx.distance}: </span>
          <strong className="font-mono text-[#14181F] tabular-nums">{distanceKm} km</strong>
        </div>
      </div>

      {/* Live sensor button & manual calibration slider */}
      <div className="w-full max-w-xs space-y-2.5">
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={enableSensor}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl cursor-pointer transition-colors"
          >
            <Compass className="w-3.5 h-3.5" />
            {sensorOn ? tx.sensorActive : tx.liveSensorBtn}
          </button>
          {deviceHeading !== 0 && (
            <button
              type="button"
              onClick={() => {
                setDeviceHeading(0);
                setSensorOn(false);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-[#525B68] bg-white border border-[#E2E5E9] rounded-xl cursor-pointer"
              title={tx.reset}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {sensorMsg && <p className="text-[11px] text-[#B45309] text-center">{sensorMsg}</p>}

        {!compact && (
          <div className="space-y-1 pt-2 border-t border-[#E2E5E9]">
            <div className="flex items-center justify-between text-[11px] text-[#525B68]">
              <span>{tx.manualHint}</span>
              <span className="font-mono tabular-nums">{Math.round(relativeQibla)}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={359}
              value={deviceHeading}
              onChange={(e) => {
                setSensorOn(false);
                setDeviceHeading(Number(e.target.value));
              }}
              className="w-full accent-[#15803D] cursor-pointer"
            />
          </div>
        )}
      </div>
    </div>
  );
}
