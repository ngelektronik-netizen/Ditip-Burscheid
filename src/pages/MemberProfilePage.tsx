import { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Camera, Check, Mail, MapPin, Phone, Trash2, UserCheck, X } from 'lucide-react';
import {
  compressImageFileToDataUrl,
  countPaidMonths,
  formatCurrency,
  formatDateDisplay,
  getInitials,
} from '../lib/format';
import { MONTH_KEYS, type Language, type Member, type MemberYearPayment } from '../types';

interface MemberProfilePageProps {
  lang: Language;
  year: number;
  user: User | null;
  member: Member | null;
  photoDataUrl?: string | null;
  yearPayment?: MemberYearPayment;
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
  user,
  member,
  photoDataUrl,
  yearPayment,
  onUpdateOwnPhoto,
  onOpenLogin,
}: MemberProfilePageProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
    } catch (err) {
      setLocalPreview(null);
      setErrorMsg(err instanceof Error ? err.message : 'Resim yüklenemedi.');
    } finally {
      setBusy(false);
    }
  };

  const displayPhoto = localPreview || photoDataUrl || null;

  const paidCount = yearPayment ? countPaidMonths(yearPayment) : 0;
  const totalPaid = member ? paidCount * (member.monthlyFee || 0) : 0;

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <section className="bg-white border border-[#E2E5E9] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-6">
          <div className="relative shrink-0 self-start">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoSelect}
              className="hidden"
            />
            {displayPhoto ? (
              <img
                src={displayPhoto}
                alt={member?.fullName || user.displayName || 'Profil'}
                className="w-24 h-24 rounded-2xl object-cover border border-[#E2E5E9] bg-[#F8F9FA]"
              />
            ) : (
              <div className="w-24 h-24 rounded-2xl bg-[#FEF2F2] border border-[#E3010B]/25 text-[#E3010B] text-2xl font-bold flex items-center justify-center">
                {getInitials(member?.fullName || user.displayName || user.email || '?')}
              </div>
            )}
            <div className="flex items-center gap-1.5 mt-2">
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
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setErrorMsg(null);
                    try {
                      setLocalPreview(null);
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
              )}
            </div>
            {errorMsg && (
              <p className="text-[11px] text-[#E3010B] mt-1 max-w-[140px]">{errorMsg}</p>
            )}
          </div>

          <div className="space-y-1.5 min-w-0">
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
                  {year} {lang === 'de' ? 'Bezahlt' : lang === 'ar' ? 'المدفوع' : 'Ödenen'}
                </p>
                <p className="font-mono text-base font-bold text-[#15803D] mt-0.5">
                  {formatCurrency(totalPaid)}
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
              </div>
              <div className="bg-[#F8F9FA] rounded-xl p-3 border border-[#E2E5E9]">
                <p className="text-[11px] text-[#525B68]">
                  {lang === 'de' ? 'Eintrittsdatum' : lang === 'ar' ? 'تاريخ الانضمام' : 'Kayıt Tarihi'}
                </p>
                <p className="font-mono text-sm font-semibold text-[#14181F] mt-0.5" dir="ltr">
                  {member.joinDate ? formatDateDisplay(member.joinDate, lang) : '—'}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <h2 className="text-sm font-bold text-[#14181F]">
                {year} {lang === 'de' ? 'Monatsübersicht (Jan–Dez)' : lang === 'ar' ? 'حالة الأشهر' : 'Aidat Çizelgesi (Oca–Ara)'}
              </h2>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {MONTH_KEYS.map((mk, idx) => {
                  const paid = Boolean(yearPayment?.months?.[mk]);
                  return (
                    <div
                      key={mk}
                      className={`p-2.5 rounded-xl border text-center ${
                        paid
                          ? 'bg-[#F0FDF4] border-[#15803D]/35 text-[#15803D]'
                          : 'bg-[#F8F9FA] border-[#E2E5E9] text-[#525B68]'
                      }`}
                    >
                      <p className="text-[11px] font-semibold">{MONTH_SHORT[lang][idx]}</p>
                      <div className="mt-1 flex justify-center">
                        {paid ? <Check className="w-4 h-4" /> : <X className="w-4 h-4 opacity-50" />}
                      </div>
                    </div>
                  );
                })}
              </div>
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
      </section>
    </div>
  );
}
