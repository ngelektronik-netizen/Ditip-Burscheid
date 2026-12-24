import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Code2,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  MailCheck,
  Shield,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AccessRequest, AppRole, Language, PermissionPage } from '../types';

interface RoleLoginModalProps {
  lang: Language;
  user: User | null;
  currentRole: AppRole;
  accessRequest: AccessRequest | null;
  onGoogleSignIn: (selectedPortalRole: string, rememberMe: boolean) => Promise<void>;
  onGoogleRedirectSignIn?: (rememberMe: boolean) => Promise<void>;
  onEmailSignIn: (email: string, password: string, rememberMe: boolean) => Promise<void>;
  onEmailRegister: (email: string, password: string, displayName: string, rememberMe: boolean) => Promise<void>;
  onPasswordReset: (email: string) => Promise<boolean>;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSubmitAccessRequest: (displayName: string, note: string, requestedPages: PermissionPage[]) => Promise<void>;
  onClose: () => void;
  authError?: string | null;
}

const PORTAL_ROLES: Array<{
  key: 'developer' | 'admin' | 'manager' | 'treasurer' | 'member';
  icon: typeof Shield;
  labels: Record<Language, { title: string; desc: string }>;
}> = [
  {
    key: 'developer',
    icon: Code2,
    labels: {
      tr: { title: 'Entwickler Girişi', desc: 'Tam yetki, tema paleti ve teknik yönetim.' },
      de: { title: 'Entwickler-Login', desc: 'Vollzugriff, Design-Palette & Systemverwaltung.' },
      ar: { title: 'دخول المطوّر', desc: 'صلاحيات كاملة وإدارة التصميم والنظام.' },
    },
  },
  {
    key: 'admin',
    icon: Shield,
    labels: {
      tr: { title: 'Admin Girişi', desc: 'Tüm sayfalar, rol atama ve üye giriş onayları.' },
      de: { title: 'Admin-Login', desc: 'Alle Seiten, Rollen & Mitglieder-Freigaben.' },
      ar: { title: 'دخول المدير العام', desc: 'كل الصفحات والموافقات وإدارة الصلاحيات.' },
    },
  },
  {
    key: 'manager',
    icon: Users,
    labels: {
      tr: { title: 'Yönetici Girişi', desc: 'Pano, etkinlikler, üyeler ve dernek bilgileri.' },
      de: { title: 'Vorstand-Login', desc: 'Pinnwand, Termine, Mitglieder & Vereinsdaten.' },
      ar: { title: 'دخول مجلس الإدارة', desc: 'الإعلانات والفعاليات والأعضاء وبيانات الجمعية.' },
    },
  },
  {
    key: 'treasurer',
    icon: Wallet,
    labels: {
      tr: { title: 'Kasa Girişi', desc: 'Kasa defteri, makbuz PDF ve mali raporlar.' },
      de: { title: 'Kassenwart-Login', desc: 'Kassenbuch, Beleg-PDF & Finanzamt-Berichte.' },
      ar: { title: 'دخول أمين الصندوق', desc: 'الصندوق والإيصالات وتقارير الضرائب.' },
    },
  },
  {
    key: 'member',
    icon: UserCheck,
    labels: {
      tr: { title: 'Üye Girişi', desc: 'Giriş talebi oluştur; onay sonrası izinli sayfaları gör.' },
      de: { title: 'Mitglieder-Login', desc: 'Zugang anfordern; nach Freigabe nur Lesen.' },
      ar: { title: 'دخول العضو', desc: 'اطلب الدخول لمشاهدة الصفحات المسموح بها فقط.' },
    },
  },
];

const REQUESTABLE_PAGES: Array<{ key: PermissionPage; labels: Record<Language, string> }> = [
  { key: 'board', labels: { tr: 'Dijital Pano', de: 'Pinnwand', ar: 'لوحة الإعلانات' } },
  { key: 'qibla', labels: { tr: 'Kıble & Vakitler', de: 'Qibla & Zeiten', ar: 'القبلة والمواقيت' } },
  { key: 'members', labels: { tr: 'Üye Listesi', de: 'Mitglieder', ar: 'الأعضاء' } },
  { key: 'kasse', labels: { tr: 'Kasa Özeti', de: 'Kasse', ar: 'الصندوق' } },
  { key: 'reports', labels: { tr: 'Mali Raporlar / PDF', de: 'Finanzamt / PDF', ar: 'التقارير الضريبية / PDF' } },
  { key: 'association', labels: { tr: 'Dernek Bilgileri', de: 'Verein', ar: 'الجمعية' } },
];

type AuthMode = 'login' | 'register' | 'forgot';

export function RoleLoginModal({
  lang,
  user,
  currentRole,
  accessRequest,
  onGoogleSignIn,
  onGoogleRedirectSignIn,
  onEmailSignIn,
  onEmailRegister,
  onPasswordReset,
  onResendVerification,
  onRefreshVerification,
  onSignOut,
  onSubmitAccessRequest,
  onClose,
  authError,
}: RoleLoginModalProps) {
  const [selectedRole, setSelectedRole] = useState<'developer' | 'admin' | 'manager' | 'treasurer' | 'member'>('developer');
  const [mode, setMode] = useState<AuthMode>('login');
  const [busy, setBusy] = useState(false);

  // Email/Password form state
  const [email, setEmail] = useState(() => localStorage.getItem('ditib_last_email') || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [localMsg, setLocalMsg] = useState<{ text: string; tone: 'error' | 'success' } | null>(null);

  // Member access request form
  const [reqName, setReqName] = useState(user?.displayName || '');
  const [reqNote, setReqNote] = useState('');
  const [reqPages, setReqPages] = useState<PermissionPage[]>(['board', 'qibla', 'association']);
  const [reqSent, setReqSent] = useState(false);

  const toggleReqPage = (p: PermissionPage) => {
    setReqPages((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  };

  const handleGoogleClick = async () => {
    setLocalMsg(null);
    setBusy(true);
    try {
      await onGoogleSignIn(selectedRole, rememberMe);
    } finally {
      setBusy(false);
    }
  };

  const handleEmailFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalMsg(null);

    if (!email.trim()) return;

    if (mode === 'forgot') {
      setBusy(true);
      try {
        const ok = await onPasswordReset(email.trim());
        if (ok) {
          setLocalMsg({
            tone: 'success',
            text:
              lang === 'de'
                ? 'Passwort-Reset-Link wurde per E-Mail gesendet. Bitte Posteingang (auch Spam) prüfen.'
                : lang === 'ar'
                ? 'تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.'
                : 'Yeni parola oluşturma bağlantısı e-posta adresinize gönderildi. Lütfen gelen kutunuzu (ve spam klasörünü) kontrol edin.',
          });
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'register') {
      if (password.length < 6) {
        setLocalMsg({
          tone: 'error',
          text: lang === 'de' ? 'Passwort muss mind. 6 Zeichen lang sein.' : 'Parola en az 6 karakter olmalıdır.',
        });
        return;
      }
      if (password !== confirmPassword) {
        setLocalMsg({
          tone: 'error',
          text: lang === 'de' ? 'Passwörter stimmen nicht überein.' : 'Parolalar eşleşmiyor.',
        });
        return;
      }
      setBusy(true);
      try {
        if (rememberMe) localStorage.setItem('ditib_last_email', email.trim());
        else localStorage.removeItem('ditib_last_email');
        await onEmailRegister(email.trim(), password, displayName.trim(), rememberMe);
        setLocalMsg({
          tone: 'success',
          text:
            lang === 'de'
              ? 'Konto erstellt. Bitte bestätigen Sie Ihre E-Mail-Adresse über den gesendeten Link.'
              : 'Hesabınız oluşturuldu! E-postanıza gelen doğrulama bağlantısına tıklayın.',
        });
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      if (rememberMe) localStorage.setItem('ditib_last_email', email.trim());
      else localStorage.removeItem('ditib_last_email');
      await onEmailSignIn(email.trim(), password, rememberMe);
    } finally {
      setBusy(false);
    }
  };

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqName.trim()) return;
    setBusy(true);
    try {
      await onSubmitAccessRequest(reqName.trim(), reqNote.trim(), reqPages);
      setReqSent(true);
    } finally {
      setBusy(false);
    }
  };

  const heading =
    lang === 'de'
      ? 'Anmeldung & Zugangsrollen'
      : lang === 'ar'
      ? 'تسجيل الدخول وأدوار الصلاحيات'
      : 'Giriş & Yetki Seçimi';

  const displayedError = localMsg?.tone === 'error' ? localMsg.text : authError;
  const displayedSuccess = localMsg?.tone === 'success' ? localMsg.text : null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white border border-[#E2E5E9] rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E5E9]">
          <h2 className="text-base font-bold text-[#14181F]">{heading}</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#525B68] hover:bg-[#F1F3F6] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* 5 Role cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {PORTAL_ROLES.map((item) => {
              const Icon = item.icon;
              const active = selectedRole === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSelectedRole(item.key)}
                  className={`p-3 rounded-xl border text-start flex items-start gap-2.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FDF2F2] border-[#E3010B] text-[#14181F]'
                      : 'bg-[#F8F9FA] border-[#E2E5E9] text-[#14181F] hover:bg-[#F1F3F6]'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      active ? 'bg-[#E3010B] text-white' : 'bg-white border border-[#E2E5E9] text-[#525B68]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold">{item.labels[lang].title}</p>
                    <p className="text-[11px] text-[#525B68] mt-0.5 leading-snug">
                      {item.labels[lang].desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {displayedError && (
            <div className="rounded-xl bg-[#FDF2F2] border border-[#E3010B]/40 px-4 py-3 text-xs text-[#B80009]">
              {displayedError}
            </div>
          )}
          {displayedSuccess && (
            <div className="rounded-xl bg-[#F0FDF4] border border-[#15803D]/40 px-4 py-3 text-xs text-[#166534]">
              {displayedSuccess}
            </div>
          )}

          {/* Signed-out: Email/Password (Login / Register / Forgot Password) + Google */}
          {!user ? (
            <div className="pt-4 border-t border-[#E2E5E9] space-y-4">
              {/* Auth Mode Switcher */}
              <div className="flex flex-wrap gap-1.5 bg-[#F1F3F6] p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setLocalMsg(null);
                  }}
                  className={`flex-1 min-w-[110px] py-2 px-3 text-xs font-semibold rounded-lg cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                    mode === 'login' ? 'bg-white text-[#14181F] shadow-xs' : 'text-[#525B68]'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  {lang === 'de' ? 'Anmelden' : lang === 'ar' ? 'دخول' : 'Giriş Yap'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setLocalMsg(null);
                  }}
                  className={`flex-1 min-w-[120px] py-2 px-3 text-xs font-semibold rounded-lg cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                    mode === 'register' ? 'bg-white text-[#14181F] shadow-xs' : 'text-[#525B68]'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {lang === 'de' ? 'Passwort festlegen' : lang === 'ar' ? 'إنشاء حساب' : 'Kayıt / Parola Belirle'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setLocalMsg(null);
                  }}
                  className={`flex-1 min-w-[110px] py-2 px-3 text-xs font-semibold rounded-lg cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                    mode === 'forgot' ? 'bg-white text-[#14181F] shadow-xs' : 'text-[#525B68]'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  {lang === 'de' ? 'Passwort vergessen' : lang === 'ar' ? 'نسيت كلمة المرور' : 'Parolamı Unuttum'}
                </button>
              </div>

              <form onSubmit={handleEmailFormSubmit} className="space-y-3">
                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-medium text-[#525B68] mb-1">
                      {lang === 'de' ? 'Vor- und Nachname' : lang === 'ar' ? 'الاسم الكامل' : 'Adı Soyadı'}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E5E9]"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">E-Mail</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@beispiel.de"
                    dir="ltr"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E5E9]"
                  />
                </div>

                {mode !== 'forgot' && (
                  <div>
                    <label className="block text-xs font-medium text-[#525B68] mb-1">
                      {lang === 'de' ? 'Passwort' : lang === 'ar' ? 'كلمة المرور' : 'Parola'}
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={mode === 'register' ? 6 : 1}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        dir="ltr"
                        className="w-full px-3.5 py-2.5 pe-10 text-sm rounded-xl border border-[#E2E5E9]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label="Toggle password visibility"
                        className="absolute inset-y-0 end-0 px-3 text-[#525B68] hover:text-[#14181F] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-medium text-[#525B68] mb-1">
                      {lang === 'de' ? 'Passwort wiederholen' : lang === 'ar' ? 'تأكيد كلمة المرور' : 'Parola Tekrar'}
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      dir="ltr"
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E5E9]"
                    />
                  </div>
                )}

                {mode !== 'forgot' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-[#14181F] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 accent-[#E3010B] rounded cursor-pointer"
                      />
                      <span>
                        {lang === 'de' ? 'Angemeldet bleiben' : lang === 'ar' ? 'تذكرني' : 'Beni hatırla'}
                      </span>
                    </label>

                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setLocalMsg(null);
                        }}
                        className="text-xs font-semibold text-[#E3010B] hover:underline cursor-pointer"
                      >
                        {lang === 'de'
                          ? 'Passwort vergessen?'
                          : lang === 'ar'
                          ? 'نسيت كلمة المرور؟'
                          : 'Parolamı unuttum?'}
                      </button>
                    )}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#E3010B] rounded-xl cursor-pointer disabled:opacity-60"
                  >
                    {mode === 'forgot' ? (
                      <>
                        <KeyRound className="w-4 h-4" />
                        {busy
                          ? '…'
                          : lang === 'de'
                          ? 'Reset-Link senden'
                          : lang === 'ar'
                          ? 'إرسال رابط الاستعادة'
                          : 'Yeni Parola Bağlantısı Gönder'}
                      </>
                    ) : mode === 'register' ? (
                      <>
                        <UserPlus className="w-4 h-4" />
                        {busy
                          ? '…'
                          : lang === 'de'
                          ? 'Registrieren & speichern'
                          : lang === 'ar'
                          ? 'إنشاء الحساب'
                          : 'Kaydol & Parolayı Kaydet'}
                      </>
                    ) : (
                      <>
                        <LogIn className="w-4 h-4" />
                        {busy ? '…' : lang === 'de' ? 'Mit E-Mail anmelden' : lang === 'ar' ? 'دخول بالبريد' : 'E-Posta ile Giriş Yap'}
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleGoogleClick}
                    disabled={busy}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#14181F] bg-white border border-[#E2E5E9] hover:bg-[#F1F3F6] rounded-xl whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    <span>Google</span>
                  </button>
                </div>

                {onGoogleRedirectSignIn && (
                  <p className="text-[11px] text-[#525B68] text-center pt-1">
                    {lang === 'de'
                      ? 'Probleme mit Google am Handy? '
                      : lang === 'ar'
                      ? 'هل تواجه مشكلة في دخول Google على الهاتف؟ '
                      : 'Telefonda Google penceresi açılmıyorsa: '}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setLocalMsg(null);
                        setBusy(true);
                        try {
                          await onGoogleRedirectSignIn(rememberMe);
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="font-semibold text-[#E3010B] hover:underline cursor-pointer"
                    >
                      {lang === 'de'
                        ? 'Per Weiterleitung anmelden'
                        : lang === 'ar'
                        ? 'الدخول عبر إعادة التوجيه'
                        : 'Yönlendirme ile giriş yap'}
                    </button>
                  </p>
                )}
              </form>
            </div>
          ) : (
            <div className="space-y-4 pt-4 border-t border-[#E2E5E9]">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F8F9FA] border border-[#E2E5E9] rounded-xl px-4 py-3">
                <div className="text-xs">
                  <p className="font-semibold text-[#14181F]">{user.email}</p>
                  <p className="text-[#525B68] mt-0.5">
                    {lang === 'de' ? 'Aktive Rolle' : lang === 'ar' ? 'الدور الحالي' : 'Aktif Rol'}:{' '}
                    <strong className="text-[#E3010B] uppercase">{currentRole}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="px-3.5 py-1.5 text-xs font-semibold text-[#14181F] bg-white border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] cursor-pointer"
                >
                  {lang === 'de' ? 'Abmelden' : lang === 'ar' ? 'خروج' : 'Çıkış Yap'}
                </button>
              </div>

              {/* Email verification notice for Email/Password accounts */}
              {!user.emailVerified && (
                <div className="rounded-xl border border-[#B45309]/40 bg-[#FFFBEB] p-4 space-y-2.5">
                  <div className="flex items-start gap-2.5 text-xs text-[#92400E]">
                    <MailCheck className="w-4 h-4 shrink-0 mt-0.5" />
                    <p>
                      {lang === 'de'
                        ? 'Bitte bestätigen Sie Ihre E-Mail-Adresse über den Link in Ihrem Postfach, damit die Zugriffsrechte aktiviert werden.'
                        : 'Yetkilerinizin aktif olması için lütfen e-posta adresinize gönderilen doğrulama bağlantısına tıklayın.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onResendVerification}
                      className="px-3 py-1.5 text-xs font-semibold text-[#92400E] bg-white border border-[#B45309]/40 rounded-xl hover:bg-[#FEF3C7] cursor-pointer"
                    >
                      {lang === 'de' ? 'Link erneut senden' : 'Tekrar Gönder'}
                    </button>
                    <button
                      type="button"
                      onClick={onRefreshVerification}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#15803D] rounded-xl hover:bg-[#166534] cursor-pointer"
                    >
                      {lang === 'de' ? 'Bestätigt — Aktualisieren' : 'Doğruladım, Yenile'}
                    </button>
                  </div>
                </div>
              )}

              {/* Member Login Request Status / Form */}
              {user.emailVerified && currentRole === 'guest' && !accessRequest && !reqSent && (
                <form onSubmit={handleRequestSubmit} className="space-y-3 border border-[#E2E5E9] rounded-xl p-4">
                  <h3 className="text-sm font-semibold text-[#14181F]">
                    {lang === 'de'
                      ? 'Mitglieder-Zugang anfordern'
                      : lang === 'ar'
                      ? 'طلب إذن دخول عضو'
                      : 'Üye Giriş İzni İste'}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={reqName}
                      onChange={(e) => setReqName(e.target.value)}
                      placeholder={lang === 'de' ? 'Vor- und Nachname' : 'Adı Soyadı'}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E5E9]"
                    />
                    <input
                      type="text"
                      value={reqNote}
                      onChange={(e) => setReqNote(e.target.value)}
                      placeholder={lang === 'de' ? 'Notiz / Telefon (optional)' : 'Not / Telefon (isteğe bağlı)'}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-[#E2E5E9]"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {REQUESTABLE_PAGES.map((p) => {
                      const active = reqPages.includes(p.key);
                      return (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => toggleReqPage(p.key)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-xl border cursor-pointer ${
                            active
                              ? 'bg-[#14181F] text-white border-[#14181F]'
                              : 'bg-white text-[#525B68] border-[#E2E5E9]'
                          }`}
                        >
                          {p.labels[lang]}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {lang === 'de' ? 'Anfrage senden' : lang === 'ar' ? 'إرسال الطلب' : 'Talep Gönder'}
                  </button>
                </form>
              )}

              {(accessRequest || reqSent) && currentRole !== 'developer' && currentRole !== 'admin' && (
                <div className="rounded-xl border border-[#E2E5E9] bg-[#F8F9FA] p-4 flex items-start gap-3">
                  {accessRequest?.status === 'approved' ? (
                    <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0" />
                  ) : (
                    <Clock className="w-5 h-5 text-[#B45309] shrink-0" />
                  )}
                  <div className="text-xs space-y-1">
                    <p className="font-semibold text-[#14181F]">
                      {accessRequest?.status === 'approved'
                        ? lang === 'de'
                          ? 'Ihr Zugang wurde freigegeben (Nur Lesen).'
                          : lang === 'ar'
                          ? 'تمت الموافقة على دخولك (للقراءة فقط).'
                          : 'Giriş talebiniz onaylandı (sadece görüntüleme).'
                        : accessRequest?.status === 'rejected'
                        ? lang === 'de'
                          ? 'Ihre Anfrage wurde abgelehnt.'
                          : lang === 'ar'
                          ? 'تم رفض طلب الدخول.'
                          : 'Giriş talebiniz reddedildi.'
                        : lang === 'de'
                        ? 'Anfrage gesendet — wartet auf Freigabe.'
                        : lang === 'ar'
                        ? 'تم إرسال الطلب — بانتظار الموافقة.'
                        : 'Giriş talebiniz alındı — onay bekleniyor.'}
                    </p>
                    {accessRequest?.allowedPages && accessRequest.allowedPages.length > 0 && (
                      <p className="text-[#525B68]">
                        {accessRequest.allowedPages.join(' · ')}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
