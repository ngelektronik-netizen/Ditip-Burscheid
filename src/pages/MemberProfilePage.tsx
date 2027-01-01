import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Calendar,
  Camera,
  Check,
  Lock,
  Mail,
  MapPin,
  PenTool,
  Phone,
  RotateCcw,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { SignaturePadModal } from '../components/SignaturePadModal';
import {
  compressImageFileToDataUrl,
  countPaidMonths,
  formatCurrency,
  formatDateDisplay,
  getInitials,
} from '../lib/format';
import {
  type CashTransaction,
  type Language,
  type Member,
  type MemberYearPayment,
  MONTH_KEYS,
} from '../types';
import { clearLegacySignatureKeys, getSignatureStorageKey } from './ReportsPage';

interface PhotoTransform {
  posX: number;
  posY: number;
  zoom: number;
}

const DEFAULT_PHOTO_TRANSFORM: PhotoTransform = { posX: 50, posY: 50, zoom: 100 };

interface MemberProfilePageProps {
  lang: Language;
  year: number;
  years?: number[];
  onChangeYear?: (y: number) => void;
  user: User | null;
  member: Member | null;
  photoDataUrl?: string | null;
  yearPayment?: MemberYearPayment;
  donations?: CashTransaction[];
  currentUserKey?: string | null;
  canManageSignature?: boolean;
  onUpdateOwnPhoto: (memberId: string | null, dataUrl: string | null) => Promise<void>;
  onOpenLogin: () => void;
}

const MONTH_SHORT: Record<Language, string[]> = {
  tr: ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'],
  de: ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'],
  ar: ['ينا', 'فبر', 'مار', 'أبر', 'ماي', 'يون', 'يول', 'أغس', 'سبت', 'أكت', 'نوف', 'ديس'],
};

export function MemberProfilePage({
  lang,
  year,
  years = [],
  onChangeYear,
  user,
  member,
  photoDataUrl,
  yearPayment,
  donations = [],
  currentUserKey = null,
  canManageSignature = false,
  onUpdateOwnPhoto,
  onOpenLogin,
}: MemberProfilePageProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showAdjust, setShowAdjust] = useState(false);
  const [sigModalOpen, setSigModalOpen] = useState(false);
  const [transform, setTransform] = useState<PhotoTransform>(DEFAULT_PHOTO_TRANSFORM);

  const posStorageKey = user?.uid ? `ditib_own_photo_pos_${user.uid}` : null;
  const sigOwnerKey = currentUserKey || user?.uid || user?.email;
  const sigStorageKey = getSignatureStorageKey(sigOwnerKey);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(() => {
    clearLegacySignatureKeys(sigOwnerKey);
    try {
      const saved = localStorage.getItem(sigStorageKey);
      return saved && saved.startsWith('data:image/png;base64,') ? saved : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    clearLegacySignatureKeys(sigOwnerKey);
    try {
      const saved = localStorage.getItem(sigStorageKey);
      setSignatureDataUrl(saved && saved.startsWith('data:image/png;base64,') ? saved : null);
    } catch {
      setSignatureDataUrl(null);
    }
  }, [sigStorageKey, sigOwnerKey]);

  const handleSaveDrawnSignature = (url: string) => {
    if (!url.startsWith('data:image/png;base64,')) return;
    setSignatureDataUrl(url);
    try {
      clearLegacySignatureKeys(sigOwnerKey);
      localStorage.setItem(sigStorageKey, url);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!posStorageKey) return;
    try {
      const raw = localStorage.getItem(posStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PhotoTransform>;
        setTransform({
          posX: typeof parsed.posX === 'number' ? Math.max(0, Math.min(100, parsed.posX)) : 50,
          posY: typeof parsed.posY === 'number' ? Math.max(0, Math.min(100, parsed.posY)) : 50,
          zoom: typeof parsed.zoom === 'number' ? Math.max(100, Math.min(220, parsed.zoom)) : 100,
        });
      }
    } catch {
      // ignore
    }
  }, [posStorageKey]);

  const updateTransform = (patch: Partial<PhotoTransform>) => {
    setTransform((prev) => {
      const next: PhotoTransform = {
        posX: Math.max(0, Math.min(100, patch.posX ?? prev.posX)),
        posY: Math.max(0, Math.min(100, patch.posY ?? prev.posY)),
        zoom: Math.max(100, Math.min(220, patch.zoom ?? prev.zoom)),
      };
      if (posStorageKey) {
        try {
          localStorage.setItem(posStorageKey, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  if (!user) {
    return (
      <section className="bg-white border border-[#E2E5E9] rounded-2xl p-10 text-center space-y-4">
        <UserCheck className="w-10 h-10 mx-auto text-[#E3010B]/60" />
        <h1 className="font-display text-xl font-bold">
          {lang === 'de' ? 'Mein Mitgliederprofil' : lang === 'ar' ? 'ملفي الشخصي' : 'Üye Profilim'}
        </h1>
        <p className="text-sm text-[#525B68]">
          {lang === 'de'
            ? 'Bitte melden Sie sich an, um Ihr eigenes Profil und Ihren Beitragsstatus zu sehen.'
            : lang === 'ar'
            ? 'يرجى تسجيل الدخول لمشاهدة ملفك الشخصي وحالة الاشتراك.'
            : 'Kendi profilinizi ve aidat durumunuzu görmek için giriş yapın.'}
        </p>
        <button
          type="button"
          onClick={onOpenLogin}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl cursor-pointer"
        >
          Login
        </button>
      </section>
    );
  }

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 320, 320, 0.82);
      setLocalPreview(dataUrl);
      await onUpdateOwnPhoto(member?.id || null, dataUrl);
      setShowAdjust(true);
    } catch (err) {
      setLocalPreview(null);
      setErrorMsg(err instanceof Error ? err.message : 'Resim yüklenemedi.');
    } finally {
      setBusy(false);
    }
  };

  const displayPhoto = localPreview || photoDataUrl || null;

  const paidCount = yearPayment ? countPaidMonths(yearPayment) : 0;
  const openCount = Math.max(0, 12 - paidCount);
  const totalPaid = member ? paidCount * (member.monthlyFee || 0) : 0;
  const totalOpen = member ? openCount * (member.monthlyFee || 0) : 0;

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <section className="bg-white border border-[#E2E5E9] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start gap-6">
          <div className="relative shrink-0 self-start space-y-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoSelect}
              className="hidden"
            />
            {displayPhoto ? (
              <div className="w-28 h-28 rounded-2xl overflow-hidden border border-[#E2E5E9] bg-[#F8F9FA]">
                <img
                  src={displayPhoto}
                  alt={member?.fullName || user.displayName || 'Profil'}
                  className="w-full h-full object-cover transition-transform duration-100"
                  style={{
                    objectPosition: `${transform.posX}% ${transform.posY}%`,
                    transform: `scale(${transform.zoom / 100})`,
                  }}
                />
              </div>
            ) : (
              <div className="w-28 h-28 rounded-2xl bg-[#FEF2F2] border border-[#E3010B]/25 text-[#E3010B] text-2xl font-bold flex items-center justify-center">
                {getInitials(member?.fullName || user.displayName || user.email || '?')}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#14181F] hover:bg-[#E3010B] text-white rounded-lg cursor-pointer disabled:opacity-50"
              >
                <Camera className="w-3.5 h-3.5" />
                {busy ? '...' : lang === 'de' ? 'Foto' : lang === 'ar' ? 'صورة' : 'Resim'}
              </button>
              {displayPhoto && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowAdjust((v) => !v)}
                    className={`px-2 py-1 text-[11px] font-semibold rounded-lg border cursor-pointer ${
                      showAdjust
                        ? 'bg-[#E3010B] border-[#E3010B] text-white'
                        : 'bg-white border-[#E2E5E9] text-[#14181F] hover:bg-[#F1F3F6]'
                    }`}
                  >
                    {lang === 'de' ? 'Ausrichten' : lang === 'ar' ? 'توسيط' : 'Konum'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setErrorMsg(null);
                      try {
                        setLocalPreview(null);
                        setShowAdjust(false);
                        await onUpdateOwnPhoto(member?.id || null, null);
                      } finally {
                        setBusy(false);
                      }
                    }}
                    title={lang === 'de' ? 'Foto entfernen' : lang === 'ar' ? 'حذف الصورة' : 'Resmi sil'}
                    className="p-1 text-[#E3010B] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
            {errorMsg && (
              <p className="text-[11px] text-[#E3010B] mt-1 max-w-[160px]">{errorMsg}</p>
            )}
          </div>

          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-bold text-[#14181F]">
                {member?.fullName || user.displayName || user.email}
              </h1>
              {member?.memberNo && (
                <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-lg bg-[#FEF2F2] text-[#E3010B] border border-[#E3010B]/30">
                  {member.memberNo}
                </span>
              )}
            </div>
            <p className="text-xs text-[#525B68] flex items-center gap-1.5" dir="ltr">
              <Mail className="w-3.5 h-3.5 text-[#E3010B]" />
              {user.email}
            </p>
            {member?.phone && (
              <p className="text-xs text-[#525B68] flex items-center gap-1.5 font-mono" dir="ltr">
                <Phone className="w-3.5 h-3.5 text-[#E3010B]" />
                {member.phone}
              </p>
            )}
            {member?.address && (
              <p className="text-xs text-[#525B68] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#E3010B]" />
                {member.address}
              </p>
            )}
            {member?.birthDate && (
              <p className="text-xs text-[#525B68] flex items-center gap-1.5 font-mono" dir="ltr">
                <Calendar className="w-3.5 h-3.5 text-[#E3010B]" />
                {lang === 'de' ? 'Geb.: ' : 'Doğum: '}
                {formatDateDisplay(member.birthDate, lang)}
              </p>
            )}
            {member?.status && (
              <p className="text-[11px] font-semibold text-[#0B2D59]">
                {lang === 'de' ? 'Status: ' : 'Üyelik Durumu: '}
                {member.status === 'active'
                  ? lang === 'de' ? 'Aktiv' : 'Aktif'
                  : member.status === 'family'
                  ? lang === 'de' ? 'Familie' : 'Aile'
                  : member.status === 'honorary'
                  ? lang === 'de' ? 'Ehrenmitglied' : 'Fahri'
                  : lang === 'de' ? 'Inaktiv' : 'Pasif'}
              </p>
            )}
            {member?.biography && (
              <p className="text-xs text-[#525B68] pt-1 whitespace-pre-line leading-relaxed">
                {member.biography}
              </p>
            )}

            <p className="inline-flex items-center gap-1.5 text-[11px] text-[#525B68] bg-[#F8F9FA] border border-[#E2E5E9] rounded-lg px-2.5 py-1 mt-2">
              <Lock className="w-3 h-3 text-[#E3010B] shrink-0" />
              <span>
                {lang === 'de'
                  ? 'Auf dieser Seite können Sie nur Ihr Profilbild hochladen. Alle anderen Daten sind schreibgeschützt.'
                  : lang === 'ar'
                  ? 'في هذه الصفحة يمكنك فقط رفع صورتك الشخصية. جميع البيانات الأخرى للعرض فقط.'
                  : 'Bu sayfada sadece profil resminizi yükleyebilirsiniz. Diğer tüm bilgiler salt okunurdur.'}
              </span>
            </p>

            {displayPhoto && showAdjust && (
              <div className="mt-4 p-3.5 rounded-xl bg-[#F8F9FA] border border-[#E2E5E9] space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#14181F]">
                    {lang === 'de'
                      ? 'Foto verschieben & zentrieren'
                      : lang === 'ar'
                      ? 'تحريك وتوسيط الصورة'
                      : 'Resmi Kaydır & Ortala'}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateTransform({ posX: transform.posX - 5 })}
                      className="p-1 bg-white border border-[#E2E5E9] rounded-lg hover:bg-[#FEF2F2] cursor-pointer"
                      aria-label="Left"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateTransform({ posX: transform.posX + 5 })}
                      className="p-1 bg-white border border-[#E2E5E9] rounded-lg hover:bg-[#FEF2F2] cursor-pointer"
                      aria-label="Right"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateTransform({ posY: transform.posY - 5 })}
                      className="p-1 bg-white border border-[#E2E5E9] rounded-lg hover:bg-[#FEF2F2] cursor-pointer"
                      aria-label="Up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateTransform({ posY: transform.posY + 5 })}
                      className="p-1 bg-white border border-[#E2E5E9] rounded-lg hover:bg-[#FEF2F2] cursor-pointer"
                      aria-label="Down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateTransform(DEFAULT_PHOTO_TRANSFORM)}
                      className="p-1 bg-white border border-[#E2E5E9] rounded-lg hover:bg-[#FEF2F2] text-[#E3010B] cursor-pointer"
                      title={lang === 'de' ? 'Zentrieren' : 'Ortala'}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span className="flex justify-between text-[#525B68]">
                      <span>{lang === 'de' ? 'Links/Rechts' : 'Sağ / Sol'}</span>
                      <span className="font-mono">{transform.posX}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={transform.posX}
                      onChange={(e) => updateTransform({ posX: Number(e.target.value) })}
                      className="w-full accent-[#E3010B]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="flex justify-between text-[#525B68]">
                      <span>{lang === 'de' ? 'Oben/Unten' : 'Yukarı / Aşağı'}</span>
                      <span className="font-mono">{transform.posY}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={transform.posY}
                      onChange={(e) => updateTransform({ posY: Number(e.target.value) })}
                      className="w-full accent-[#E3010B]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="flex justify-between text-[#525B68]">
                      <span>Zoom</span>
                      <span className="font-mono">{transform.zoom}%</span>
                    </span>
                    <input
                      type="range"
                      min={100}
                      max={220}
                      step={5}
                      value={transform.zoom}
                      onChange={(e) => updateTransform({ zoom: Number(e.target.value) })}
                      className="w-full accent-[#E3010B]"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        </div>

        {member ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#E2E5E9]">
              <div className="bg-[#F8F9FA] rounded-xl p-3 border border-[#E2E5E9]">
                <p className="text-[11px] text-[#525B68]">
                  {lang === 'de' ? 'Monatsbeitrag' : lang === 'ar' ? 'الاشتراك الشهري' : 'Aylık Aidat'}
                </p>
                <p className="font-mono text-base font-bold text-[#14181F] mt-0.5">
                  {formatCurrency(member.monthlyFee || 0)}
                </p>
              </div>
              <div className="bg-[#F0FDF4] rounded-xl p-3 border border-[#15803D]/25">
                <p className="text-[11px] text-[#15803D]">
                  {year} {lang === 'de' ? 'Bezahlt' : lang === 'ar' ? 'المدفوع' : 'Ödenen Aidat'} ({paidCount}/12)
                </p>
                <p className="font-mono text-base font-bold text-[#15803D] mt-0.5">
                  {formatCurrency(totalPaid)}
                </p>
              </div>
              <div className="bg-[#FEF2F2] rounded-xl p-3 border border-[#E3010B]/25">
                <p className="text-[11px] text-[#B91C1C]">
                  {year} {lang === 'de' ? 'Offen' : lang === 'ar' ? 'المتبقي' : 'Ödenmemiş'} ({openCount}/12)
                </p>
                <p className="font-mono text-base font-bold text-[#B91C1C] mt-0.5">
                  {formatCurrency(totalOpen)}
                </p>
              </div>
              <div className="bg-[#F8F9FA] rounded-xl p-3 border border-[#E2E5E9]">
                <p className="text-[11px] text-[#525B68]">
                  {lang === 'de' ? 'Zahlungsart' : lang === 'ar' ? 'طريقة الدفع' : 'Ödeme Şekli'}
                </p>
                <p className="text-sm font-semibold text-[#14181F] mt-0.5">
                  {member.paymentMethod === 'bank'
                    ? lang === 'de' ? 'Überweisung' : lang === 'ar' ? 'بنكي' : 'Banka'
                    : lang === 'de' ? 'Bar' : lang === 'ar' ? 'نقدي' : 'Elden'}
                </p>
                <p className="text-[10px] font-mono text-[#525B68] mt-0.5" dir="ltr">
                  {member.joinDate ? formatDateDisplay(member.joinDate, lang) : ''}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#14181F]">
                  {year} {lang === 'de' ? 'Monatsübersicht (Jan–Dez)' : lang === 'ar' ? 'حالة الأشهر' : 'Aidat Çizelgesi (Oca–Ara)'}
                </h2>
                {years.length > 1 && onChangeYear && (
                  <select
                    aria-label={lang === 'de' ? 'Jahr' : 'Yıl'}
                    value={year}
                    onChange={(e) => onChangeYear(Number(e.target.value))}
                    className="px-2.5 py-1 text-xs font-mono font-semibold bg-white border border-[#E2E5E9] rounded-lg text-[#14181F] cursor-pointer"
                  >
                    {years.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {MONTH_KEYS.map((mk, idx) => {
                  const paid = Boolean(yearPayment?.months?.[mk]);
                  return (
                    <div
                      key={mk}
                      className={`p-2.5 rounded-xl border text-center ${
                        paid
                          ? 'bg-[#F0FDF4] border-[#15803D]/35 text-[#15803D]'
                          : 'bg-[#FEF2F2]/60 border-[#E3010B]/25 text-[#B91C1C]'
                      }`}
                    >
                      <p className="text-[11px] font-semibold">{MONTH_SHORT[lang][idx]}</p>
                      <div className="mt-1 flex items-center justify-center gap-1 text-[10px] font-semibold">
                        {paid ? (
                          <>
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>{lang === 'de' ? 'Bezahlt' : 'Ödendi'}</span>
                          </>
                        ) : (
                          <>
                            <X className="w-3.5 h-3.5 opacity-80 shrink-0" />
                            <span>{lang === 'de' ? 'Offen' : 'Ödenmedi'}</span>
                          </>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-[10px] opacity-85 tabular-nums">
                        {formatCurrency(member.monthlyFee || 0, lang)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Member Donations (Spenden) */}
            <div className="space-y-2.5 pt-4 border-t border-[#E2E5E9]">
              <h2 className="text-sm font-bold text-[#14181F]">
                {year} {lang === 'de' ? 'Meine Spenden' : lang === 'ar' ? 'تبرعاتي' : 'Bağışlarım (Spenden)'}
              </h2>
              {donations.length === 0 ? (
                <p className="text-xs text-[#525B68]">
                  {lang === 'de'
                    ? 'Für dieses Jahr sind keine Spenden verzeichnet.'
                    : 'Bu yıl için kayıtlı bağışınız bulunmuyor.'}
                </p>
              ) : (
                <div className="divide-y divide-[#E2E5E9] border border-[#E2E5E9] rounded-xl overflow-hidden">
                  {donations.map((d) => (
                    <div key={d.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs bg-white">
                      <div className="min-w-0">
                        <span className="font-mono text-[#525B68]">{formatDateDisplay(d.date, lang)}</span>
                        <span className="mx-2 text-[#E2E5E9]">·</span>
                        <span className="font-medium text-[#14181F]">{d.description || 'Spende / Bağış'}</span>
                      </div>
                      <span className="font-mono font-bold text-[#15803D] shrink-0">
                        {formatCurrency(d.amount, lang)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="p-4 rounded-xl bg-[#FEF2F2]/60 border border-[#E3010B]/25 text-xs text-[#525B68] leading-relaxed">
            {lang === 'de'
              ? 'Ihre E-Mail-Adresse ist noch keinem Mitgliedseintrag zugeordnet. Bitte wenden Sie sich an den Vorstand, damit Ihre E-Mail im Mitgliederprofil hinterlegt wird.'
              : lang === 'ar'
              ? 'بريدك الإلكتروني غير مرتبط بسجل عضو بعد. يرجى التواصل مع الإدارة.'
              : 'E-posta adresiniz henüz bir üye kaydıyla eşleştirilmemiş. Yönetim kurulundan üye kartınıza e-posta adresinizi eklemesini isteyebilirsiniz. Yine de profil resminizi yukarıdan ekleyebilirsiniz.'}
          </div>
        )}

        {/* Stored signature for automatic loading in Steuer/PDF certificates (staff only) */}
        {canManageSignature && (
        <div className="pt-4 border-t border-[#E2E5E9] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#14181F] flex items-center gap-1.5">
                <PenTool className="w-4 h-4 text-[#E3010B]" />
                <span>{lang === 'de' ? 'Gespeicherte Unterschrift (für PDF)' : 'Kayıtlı İmzam (Vergi/PDF için)'}</span>
              </h2>
              <p className="text-[11px] text-[#525B68]">
                {lang === 'de'
                  ? 'Wird automatisch in Spenden-/Beitragsbestätigungen übernommen.'
                  : 'Bu imza Vergi Defteri / Mali Raporlar belgelerine otomatik yüklenir.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSigModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#14181F] bg-white border border-[#E2E5E9] hover:bg-[#F1F3F6] rounded-lg cursor-pointer"
              >
                <PenTool className="w-3.5 h-3.5" />
                {signatureDataUrl ? (lang === 'de' ? 'Neu zeichnen' : 'Yeniden İmzala') : (lang === 'de' ? 'Unterschreiben' : 'İmza At')}
              </button>
              {signatureDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setSignatureDataUrl(null);
                    try {
                      clearLegacySignatureKeys(sigOwnerKey);
                      localStorage.removeItem(sigStorageKey);
                    } catch {
                      // ignore
                    }
                  }}
                  className="p-1.5 text-[#E3010B] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
          {signatureDataUrl && (
            <div className="p-3 bg-[#F8F9FA] border border-[#E2E5E9] rounded-xl inline-block">
              <img src={signatureDataUrl} alt="Unterschrift" className="h-14 max-w-[220px] object-contain" />
            </div>
          )}
        </div>
        )}
      </section>

      <SignaturePadModal
        open={sigModalOpen}
        lang={lang}
        signerName={member?.fullName || user.displayName || user.email || ''}
        initialDataUrl={signatureDataUrl}
        onClose={() => setSigModalOpen(false)}
        onSave={handleSaveDrawnSignature}
        onClear={() => {
          setSignatureDataUrl(null);
          try {
            clearLegacySignatureKeys(sigOwnerKey);
            localStorage.removeItem(sigStorageKey);
          } catch {
            // ignore
          }
        }}
      />
    </div>
  );
}
