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
import {
  formatAccountIdentifier,
  formatPortalRoleLabel,
  isSyntheticEmail,
  PORTAL_ROLE_LIST,
  sanitizeUsername,
  type PortalRoleKey,
} from '../lib/authRoles';

export type RequestableRole = PortalRoleKey;

export interface RequestWithCredentialsInput {
  displayName: string;
  username: string;
  email?: string;
  password: string;
  requestedRole: RequestableRole;
  requestedPages: PermissionPage[];
  note: string;
  rememberMe: boolean;
}

interface RoleLoginModalProps {
  lang: Language;
  user: User | null;
  currentRole: AppRole;
  displayRole?: string;
  accessRequest: AccessRequest | null;
  onGoogleSignIn: (selectedPortalRole: string, rememberMe: boolean) => Promise<void>;
  onGoogleRedirectSignIn?: (rememberMe: boolean) => Promise<void>;
  onEmailSignIn: (identifier: string, password: string, rememberMe: boolean, selectedRole?: PortalRoleKey) => Promise<void>;
  onEmailRegister: (email: string, password: string, displayName: string, rememberMe: boolean) => Promise<void>;
  onRequestWithCredentials?: (input: RequestWithCredentialsInput) => Promise<boolean>;
  onPasswordReset: (identifier: string) => Promise<boolean>;
  onChangeOwnPassword?: (
    currentPassword: string,
    newPassword: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSubmitAccessRequest: (
    displayName: string,
    note: string,
    requestedPages: PermissionPage[],
    requestedRole?: RequestableRole,
    username?: string,
  ) => Promise<void>;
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

const REQUEST_ROLE_OPTIONS = PORTAL_ROLE_LIST;

const REQUESTABLE_PAGES: Array<{ key: PermissionPage; labels: Record<Language, string> }> = [
  { key: 'home', labels: { tr: 'Anasayfa', de: 'Start', ar: 'الرئيسية' } },
  { key: 'members', labels: { tr: 'Üyeler', de: 'Mitglieder', ar: 'الأعضاء' } },
  { key: 'vorstand', labels: { tr: 'Yönetim', de: 'Vorstand', ar: 'الإدارة' } },
  { key: 'women', labels: { tr: 'Kadın Kolları', de: 'Kadın Kolları', ar: 'فرع النساء' } },
  { key: 'youth', labels: { tr: 'Gençlik Kolları', de: 'Gençlik Kolları', ar: 'فرع الشباب' } },
  { key: 'kasse', labels: { tr: 'Kasse', de: 'Kasse', ar: 'الصندوق' } },
  { key: 'finanz', labels: { tr: 'Finanz', de: 'Finanz', ar: 'المالية' } },
];

export function formatRoleLabel(role: string | undefined, lang: Language): string {
  return formatPortalRoleLabel(role, lang);
}

function sanitizeUsernameInput(val: string): string {
  return sanitizeUsername(val);
}

type AuthMode = 'login' | 'register' | 'forgot';

export function RoleLoginModal({
  lang,
  user,
  currentRole,
  displayRole,
  accessRequest,
  onGoogleSignIn,
  onGoogleRedirectSignIn,
  onEmailSignIn,
  onEmailRegister,
  onRequestWithCredentials,
  onPasswordReset,
  onChangeOwnPassword,
  onResendVerification,
  onRefreshVerification,
  onSignOut,
  onSubmitAccessRequest,
  onClose,
  authError,
}: RoleLoginModalProps) {
  const [selectedRole, setSelectedRole] = useState<'developer' | 'admin' | 'manager' | 'treasurer' | 'member'>('member');
  const [loginRole, setLoginRole] = useState<PortalRoleKey>('member');
  const [mode, setMode] = useState<AuthMode>('login');
  const [busy, setBusy] = useState(false);

  // Login form state (supports Benutzername without email, OR E-Mail)
  const [identifier, setIdentifier] = useState(() => localStorage.getItem('ditib_last_email') || '');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Login Request ("Login anfordern") form state with role + username + password (email optional!)
  const [reqRole, setReqRole] = useState<RequestableRole>('member');
  const [reqName, setReqName] = useState(user?.displayName || '');
  const [reqUsername, setReqUsername] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqPassword, setReqPassword] = useState('');
  const [reqConfirmPassword, setReqConfirmPassword] = useState('');
  const [showReqPassword, setShowReqPassword] = useState(false);
  const [showReqConfirmPassword, setShowReqConfirmPassword] = useState(false);
  const [reqNote, setReqNote] = useState('');
  const [reqPages, setReqPages] = useState<PermissionPage[]>(['home', 'members', 'vorstand']);
  const [reqSent, setReqSent] = useState(false);
  const [previewRequestForm, setPreviewRequestForm] = useState(false);

  // Signed-in self-service password change state
  const [showPwChange, setShowPwChange] = useState(false);
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newPwConfirm, setNewPwConfirm] = useState('');
  const [showCurPw, setShowCurPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [pwChangeMsg, setPwChangeMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  const [localMsg, setLocalMsg] = useState<{ text: string; tone: 'error' | 'success' } | null>(null);

  const toggleReqPage = (p: PermissionPage) => {
    setReqPages((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  };

  const handleSelectRequestRole = (role: RequestableRole) => {
    setReqRole(role);
    const opt = REQUEST_ROLE_OPTIONS.find((r) => r.key === role);
    if (opt) setReqPages([...opt.defaultPages]);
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

  const handleAuthFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalMsg(null);

    if (mode === 'forgot') {
      const trimmed = identifier.trim();
      if (!trimmed) return;
      if (!trimmed.includes('@')) {
        setLocalMsg({
          tone: 'error',
          text:
            lang === 'de'
              ? 'Konten ohne echte E-Mail-Adresse können keinen Reset-Link empfangen. Bitte wenden Sie sich an den Admin (Login-Bereich), um ein neues Passwort zu erhalten, oder geben Sie Ihre hinterlegte E-Mail-Adresse ein.'
              : lang === 'ar'
              ? 'الحسابات بدون بريد إلكتروني لا يمكنها استقبال رابط إعادة التعيين. يرجى التواصل مع المدير.'
              : 'E-posta olmadan açılan kullanıcı adı hesaplarına sıfırlama bağlantısı gönderilemez. Kayıtlı e-posta adresiniz varsa onu yazın; yoksa lütfen dernek yöneticisine (Login bölümü) başvurup yeni parola tanımlatın.',
        });
        return;
      }
      setBusy(true);
      try {
        const ok = await onPasswordReset(trimmed);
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
      const cleanUsername = sanitizeUsernameInput(reqUsername);
      if (!reqName.trim()) return;
      if (cleanUsername.length < 3) {
        setLocalMsg({
          tone: 'error',
          text:
            lang === 'de'
              ? 'Benutzername muss mind. 3 Zeichen lang sein (a-z, 0-9, _ oder -).'
              : lang === 'ar'
              ? 'يجب أن يكون اسم المستخدم 3 أحرف على الأقل.'
              : 'Kullanıcı adı en az 3 karakter olmalıdır (harf, rakam, _ veya -).',
        });
        return;
      }
      if (reqPassword.length < 6) {
        setLocalMsg({
          tone: 'error',
          text: lang === 'de' ? 'Passwort muss mind. 6 Zeichen lang sein.' : 'Parola en az 6 karakter olmalıdır.',
        });
        return;
      }
      if (reqPassword !== reqConfirmPassword) {
        setLocalMsg({
          tone: 'error',
          text: lang === 'de' ? 'Passwörter stimmen nicht überein.' : 'Parolalar eşleşmiyor.',
        });
        return;
      }
      setBusy(true);
      try {
        if (rememberMe) localStorage.setItem('ditib_last_email', cleanUsername);
        if (onRequestWithCredentials) {
          const ok = await onRequestWithCredentials({
            displayName: reqName.trim(),
            username: cleanUsername,
            email: reqEmail.trim() ? reqEmail.trim().toLowerCase() : undefined,
            password: reqPassword,
            requestedRole: reqRole,
            requestedPages: reqPages,
            note: reqNote.trim(),
            rememberMe,
          });
          if (ok) {
            setReqSent(true);
            setLocalMsg({
              tone: 'success',
              text:
                lang === 'de'
                  ? 'Anfrage gesendet! Nach Freigabe können Sie sich mit Benutzername und Passwort anmelden.'
                  : lang === 'ar'
                  ? 'تم إرسال الطلب! بعد الموافقة يمكنك الدخول باسم المستخدم وكلمة المرور.'
                  : 'Talebiniz gönderildi! Onay sonrası kullanıcı adınız ve parolanızla giriş yapabilirsiniz.',
            });
          }
        } else if (reqEmail.trim()) {
          await onEmailRegister(reqEmail.trim().toLowerCase(), reqPassword, reqName.trim(), rememberMe);
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    // Login mode (Benutzername OR E-Mail)
    if (!identifier.trim()) return;
    setBusy(true);
    try {
      if (rememberMe) localStorage.setItem('ditib_last_email', identifier.trim());
      else localStorage.removeItem('ditib_last_email');
      await onEmailSignIn(identifier.trim(), password, rememberMe, loginRole);
    } finally {
      setBusy(false);
    }
  };

  const handleSignedInRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqName.trim()) return;
    setBusy(true);
    try {
      await onSubmitAccessRequest(
        reqName.trim(),
        reqNote.trim(),
        reqPages,
        reqRole,
        sanitizeUsernameInput(reqUsername) || undefined,
      );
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

  const passwordToggleLabel =
    lang === 'de'
      ? 'Passwort anzeigen/ausblenden'
      : lang === 'ar'
      ? 'إظهار/إخفاء كلمة المرور'
      : 'Parolayı göster/gizle';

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
          {/* 5 Role overview cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {PORTAL_ROLES.map((item) => {
              const Icon = item.icon;
              const active = selectedRole === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setSelectedRole(item.key);
                    if (
                      item.key === 'member' ||
                      item.key === 'manager' ||
                      item.key === 'admin' ||
                      item.key === 'developer'
                    ) {
                      setLoginRole(item.key);
                      handleSelectRequestRole(item.key);
                    } else if (item.key === 'treasurer') {
                      setLoginRole('kasse');
                      handleSelectRequestRole('kasse');
                    }
                  }}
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

          {/* Signed-out: Login (Username/E-Mail + Password) / Login Anfordern (Role + Username + Password) / Forgot */}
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
                  className={`flex-1 min-w-[130px] py-2 px-3 text-xs font-bold rounded-lg cursor-pointer inline-flex items-center justify-center gap-1.5 border transition-colors ${
                    mode === 'register'
                      ? 'bg-[#E3010B] text-white border-[#E3010B] shadow-xs'
                      : 'bg-[#FEF2F2] text-[#E3010B] border-[#E3010B]/30 hover:bg-[#FEE2E2]'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {lang === 'de' ? 'Login anfordern' : lang === 'ar' ? 'طلب دخول' : 'Login Anfordern'}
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

              <form onSubmit={handleAuthFormSubmit} className="space-y-3">
                {mode === 'register' ? (
                  <>
                    {/* Role selection (all 9 roles) */}
                    <div>
                      <label className="block text-xs font-semibold text-[#14181F] mb-1.5">
                        {lang === 'de'
                          ? 'Rolle wählen'
                          : lang === 'ar'
                          ? 'اختر الدور المطلوب'
                          : 'Rol Seçin (Rolle)'}
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {REQUEST_ROLE_OPTIONS.map((opt) => {
                          const active = reqRole === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => handleSelectRequestRole(opt.key)}
                              className={`flex items-center justify-center px-2.5 py-2 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#E3010B] text-white border-[#E3010B]'
                                  : 'bg-[#F8F9FA] text-[#14181F] border-[#E2E5E9] hover:bg-[#F1F3F6]'
                              }`}
                            >
                              <span>{opt.labels[lang]}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#525B68] mb-1">
                          {lang === 'de' ? 'Vor- und Nachname' : lang === 'ar' ? 'الاسم الكامل' : 'Adı Soyadı'}
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={120}
                          value={reqName}
                          onChange={(e) => setReqName(e.target.value)}
                          placeholder={lang === 'de' ? 'z. B. Ahmet Yılmaz' : 'Örn. Ahmet Yılmaz'}
                          className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E5E9]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#525B68] mb-1">
                          {lang === 'de' ? 'Benutzer (ohne E-Mail)' : lang === 'ar' ? 'اسم المستخدم' : 'Benutzer (Kullanıcı Adı)'}
                        </label>
                        <input
                          type="text"
                          required
                          minLength={3}
                          maxLength={32}
                          value={reqUsername}
                          onChange={(e) => setReqUsername(sanitizeUsernameInput(e.target.value))}
                          placeholder="ahmet_burscheid"
                          dir="ltr"
                          className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-[#E2E5E9]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#525B68] mb-1">
                          {lang === 'de' ? 'E-Mail (optional)' : lang === 'ar' ? 'البريد الإلكتروني (اختياري)' : 'E-Mail (isteğe bağlı)'}
                        </label>
                        <input
                          type="email"
                          value={reqEmail}
                          onChange={(e) => setReqEmail(e.target.value)}
                          placeholder={lang === 'de' ? 'Nicht erforderlich' : 'Gerekli değil'}
                          dir="ltr"
                          className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E5E9]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#525B68] mb-1">
                          {lang === 'de' ? 'Notiz / Telefon (optional)' : lang === 'ar' ? 'ملاحظة / هاتف (اختياري)' : 'Not / Telefon (isteğe bağlı)'}
                        </label>
                        <input
                          type="text"
                          maxLength={500}
                          value={reqNote}
                          onChange={(e) => setReqNote(e.target.value)}
                          placeholder={lang === 'de' ? 'Telefon oder Grund' : 'Telefon veya açıklama'}
                          className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E5E9]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#525B68] mb-1">
                          {lang === 'de' ? 'Passwort wählen' : lang === 'ar' ? 'اختر كلمة المرور' : 'Parola Belirle'}
                        </label>
                        <div className="relative">
                          <input
                            type={showReqPassword ? 'text' : 'password'}
                            required
                            minLength={6}
                            value={reqPassword}
                            onChange={(e) => setReqPassword(e.target.value)}
                            dir="ltr"
                            className="w-full px-3.5 py-2.5 pe-10 text-sm rounded-xl border border-[#E2E5E9]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowReqPassword((v) => !v)}
                            aria-label={passwordToggleLabel}
                            title={passwordToggleLabel}
                            className="absolute inset-y-0 end-0 px-3 flex items-center text-[#525B68] hover:text-[#14181F] cursor-pointer"
                          >
                            {showReqPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#525B68] mb-1">
                          {lang === 'de' ? 'Passwort wiederholen' : lang === 'ar' ? 'تأكيد كلمة المرور' : 'Parola Tekrar'}
                        </label>
                        <div className="relative">
                          <input
                            type={showReqConfirmPassword ? 'text' : 'password'}
                            required
                            minLength={6}
                            value={reqConfirmPassword}
                            onChange={(e) => setReqConfirmPassword(e.target.value)}
                            dir="ltr"
                            className="w-full px-3.5 py-2.5 pe-10 text-sm rounded-xl border border-[#E2E5E9]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowReqConfirmPassword((v) => !v)}
                            aria-label={passwordToggleLabel}
                            title={passwordToggleLabel}
                            className="absolute inset-y-0 end-0 px-3 flex items-center text-[#525B68] hover:text-[#14181F] cursor-pointer"
                          >
                            {showReqConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#525B68] mb-1.5">
                        {lang === 'de' ? 'Angeforderte Seiten' : lang === 'ar' ? 'الصفحات المطلوبة' : 'Talep Edilen Sayfalar'}
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {REQUESTABLE_PAGES.map((p) => {
                          const active = reqPages.includes(p.key);
                          return (
                            <button
                              key={p.key}
                              type="button"
                              onClick={() => toggleReqPage(p.key)}
                              className={`px-2.5 py-1.5 text-xs font-medium rounded-xl border cursor-pointer ${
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
                    </div>
                  </>
                ) : (
                  <>
                    {mode === 'login' && selectedRole === 'developer' && (
                      <div className="rounded-xl bg-[#F8F9FA] border border-[#E2E5E9] px-3.5 py-2.5 text-[11px] text-[#525B68] leading-relaxed">
                        {lang === 'de'
                          ? 'Entwickler-Login unterstützt Google oder E-Mail & Passwort. Falls Ihr Konto bisher nur über Google genutzt wurde oder E-Mail/Passwort in Firebase noch deaktiviert ist, aktivieren Sie E-Mail/Passwort in der Firebase Console (Authentication → Sign-in method) und nutzen Sie „Passwort vergessen?“, um ein Passwort zu setzen.'
                          : 'Entwickler girişinde hem Google hem E-Posta & Parola kullanabilirsiniz. E-posta/Parola ile giriş çalışmıyorsa Firebase Console → Authentication → Sign-in method bölümünden Email/Password sağlayıcısını etkinleştirip "Parolamı unuttum?" ile parola tanımlayın.'}
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-medium text-[#525B68] mb-1">
                        {mode === 'forgot'
                          ? lang === 'de'
                            ? 'Hinterlegte E-Mail-Adresse'
                            : lang === 'ar'
                            ? 'البريد الإلكتروني المسجل'
                            : 'Kayıtlı E-Posta Adresi'
                          : lang === 'de'
                          ? 'Benutzer (oder E-Mail für Admin)'
                          : lang === 'ar'
                          ? 'اسم المستخدم'
                          : 'Benutzer (Kullanıcı Adı)'}
                      </label>
                      <input
                        type="text"
                        required
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder={
                          mode === 'forgot'
                            ? 'ornek@mail.com'
                            : lang === 'de'
                            ? 'z. B. ahmet_burscheid'
                            : 'Örn. ahmet_burscheid'
                        }
                        dir="ltr"
                        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#E2E5E9]"
                      />
                      {mode === 'forgot' && (
                        <p className="text-[11px] text-[#525B68] mt-1.5 leading-relaxed">
                          {lang === 'de'
                            ? 'Für Konten mit echter E-Mail senden wir einen Reset-Link. Benutzername-Konten ohne E-Mail werden vom Admin zurückgesetzt.'
                            : 'Gerçek e-posta tanımlı hesaplara yeni parola oluşturma bağlantısı gönderilir. E-postasız kullanıcı adı hesaplarında parola için yöneticinizle iletişime geçin.'}
                        </p>
                      )}
                    </div>

                    {mode === 'login' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-[#525B68] mb-1">
                            {lang === 'de' ? 'Passwort' : lang === 'ar' ? 'كلمة المرور' : 'Password (Parola)'}
                          </label>
                          <div className="relative">
                            <input
                              type={showLoginPassword ? 'text' : 'password'}
                              required
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              dir="ltr"
                              className="w-full px-3.5 py-2.5 pe-10 text-sm rounded-xl border border-[#E2E5E9]"
                            />
                            <button
                              type="button"
                              onClick={() => setShowLoginPassword((v) => !v)}
                              aria-label={passwordToggleLabel}
                              title={passwordToggleLabel}
                              className="absolute inset-y-0 end-0 px-3 flex items-center text-[#525B68] hover:text-[#14181F] cursor-pointer"
                            >
                              {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#525B68] mb-1">
                            {lang === 'de' ? 'Rolle' : lang === 'ar' ? 'الدور' : 'Rolle (Rol)'}
                          </label>
                          <select
                            value={loginRole}
                            onChange={(e) => setLoginRole(e.target.value as PortalRoleKey)}
                            className="w-full px-3.5 py-2.5 text-sm font-semibold rounded-xl border border-[#E2E5E9] bg-white"
                          >
                            {REQUEST_ROLE_OPTIONS.map((opt) => (
                              <option key={opt.key} value={opt.key}>
                                {opt.labels[lang]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </>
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
                          ? 'Login anfordern & senden'
                          : lang === 'ar'
                          ? 'إرسال طلب الدخول'
                          : 'Onaya Gönder (Login Anfordern)'}
                      </>
                    ) : (
                      <>
                        <LogIn className="w-4 h-4" />
                        {busy ? '…' : lang === 'de' ? 'Anmelden' : lang === 'ar' ? 'دخول' : 'Giriş Yap'}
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

                {mode === 'login' && (
                  <div className="pt-1 text-center">
                    <span className="text-xs text-[#525B68]">
                      {lang === 'de'
                        ? 'Noch kein Zugang? '
                        : lang === 'ar'
                        ? 'ليس لديك حساب؟ '
                        : 'Henüz hesabınız yok mu? '}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('register');
                        setLocalMsg(null);
                      }}
                      className="text-xs font-bold text-[#E3010B] hover:underline cursor-pointer"
                    >
                      {lang === 'de'
                        ? 'Login anfordern (Vorstand / Kasse / Mitglied)'
                        : lang === 'ar'
                        ? 'طلب دخول (إدارة / صندوق / عضو)'
                        : 'Login Anfordern (Yönetici / Kasa / Üye)'}
                    </button>
                  </div>
                )}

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
                  <p className="font-semibold text-[#14181F]">
                    {user.displayName ? `${user.displayName} · ` : ''}
                    <span className="font-mono">{formatAccountIdentifier(user.email, accessRequest?.username)}</span>
                  </p>
                  <p className="text-[#525B68] mt-0.5">
                    {lang === 'de' ? 'Aktive Rolle' : lang === 'ar' ? 'الدور الحالي' : 'Aktif Rol'}:{' '}
                    <strong className="text-[#E3010B] uppercase">{formatRoleLabel(displayRole || currentRole, lang)}</strong>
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

              {/* Quick actions while signed in */}
              <div className="flex flex-wrap items-center gap-2">
                {onChangeOwnPassword && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowPwChange((v) => !v);
                      setPwChangeMsg(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border cursor-pointer ${
                      showPwChange
                        ? 'bg-[#0B2D59] text-white border-[#0B2D59]'
                        : 'border-[#0B2D59]/30 bg-white text-[#0B2D59] hover:bg-[#EFF6FF]'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    {lang === 'de' ? 'Passwort ändern' : 'Parolamı Değiştir'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewRequestForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border border-[#E3010B]/40 bg-[#FEF2F2] text-[#E3010B] hover:bg-[#FEE2E2] cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {previewRequestForm
                    ? lang === 'de'
                      ? 'Login-Anfordern-Vorschau schließen'
                      : lang === 'ar'
                      ? 'إخفاء نموذج طلب الدخول'
                      : 'Login Anfordern Önizlemesini Gizle'
                    : lang === 'de'
                    ? 'Login anfordern (Formular anzeigen)'
                    : lang === 'ar'
                    ? 'عرض نموذج طلب الدخول'
                    : 'Login Anfordern Formunu Gör'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await onSignOut();
                    setMode('register');
                    setPreviewRequestForm(false);
                    setLocalMsg(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#E2E5E9] bg-white text-[#14181F] hover:bg-[#F1F3F6] cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#525B68]" />
                  {lang === 'de'
                    ? 'Abmelden & neuen Login anfordern'
                    : lang === 'ar'
                    ? 'خروج وطلب دخول جديد'
                    : 'Çıkış Yap & Yeni Talep Gönder'}
                </button>
              </div>

              {showPwChange && onChangeOwnPassword && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setPwChangeMsg(null);
                    if (newPw.length < 6) {
                      setPwChangeMsg({
                        tone: 'error',
                        text: lang === 'de' ? 'Neues Passwort mind. 6 Zeichen.' : 'Yeni parola en az 6 karakter olmalıdır.',
                      });
                      return;
                    }
                    if (newPw !== newPwConfirm) {
                      setPwChangeMsg({
                        tone: 'error',
                        text: lang === 'de' ? 'Passwörter stimmen nicht überein.' : 'Yeni parolalar eşleşmiyor.',
                      });
                      return;
                    }
                    setBusy(true);
                    try {
                      const res = await onChangeOwnPassword(curPw, newPw);
                      if (res.ok) {
                        setPwChangeMsg({
                          tone: 'success',
                          text:
                            lang === 'de'
                              ? 'Ihr Passwort wurde erfolgreich geändert!'
                              : 'Parolanız başarıyla değiştirildi!',
                        });
                        setCurPw('');
                        setNewPw('');
                        setNewPwConfirm('');
                      } else {
                        setPwChangeMsg({
                          tone: 'error',
                          text:
                            res.error ||
                            (lang === 'de'
                              ? 'Aktuelles Passwort ist falsch.'
                              : 'Mevcut parola hatalı veya değiştirilemedi.'),
                        });
                      }
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="rounded-xl border border-[#0B2D59]/25 bg-[#F8FAFC] p-4 space-y-2.5"
                >
                  <div className="text-xs font-bold text-[#0B2D59]">
                    {lang === 'de' ? 'Eigenes Passwort ändern' : 'Yeni Parola Oluştur'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="relative">
                      <input
                        type={showCurPw ? 'text' : 'password'}
                        required
                        value={curPw}
                        onChange={(e) => setCurPw(e.target.value)}
                        placeholder={lang === 'de' ? 'Aktuelles Passwort' : 'Mevcut Parola'}
                        dir="ltr"
                        className="w-full px-3 py-2 pe-9 text-xs bg-white border border-[#E2E5E9] rounded-xl"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurPw((v) => !v)}
                        className="absolute inset-y-0 end-0 px-2.5 flex items-center text-[#525B68] cursor-pointer"
                      >
                        {showCurPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showNewPw ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={newPw}
                        onChange={(e) => setNewPw(e.target.value)}
                        placeholder={lang === 'de' ? 'Neues Passwort' : 'Yeni Parola'}
                        dir="ltr"
                        className="w-full px-3 py-2 pe-9 text-xs bg-white border border-[#E2E5E9] rounded-xl"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPw((v) => !v)}
                        className="absolute inset-y-0 end-0 px-2.5 flex items-center text-[#525B68] cursor-pointer"
                      >
                        {showNewPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <input
                      type={showNewPw ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={newPwConfirm}
                      onChange={(e) => setNewPwConfirm(e.target.value)}
                      placeholder={lang === 'de' ? 'Wiederholen' : 'Yeni Parola Tekrar'}
                      dir="ltr"
                      className="w-full px-3 py-2 text-xs bg-white border border-[#E2E5E9] rounded-xl"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-[#525B68]">
                      {user.providerData.some((p) => p.providerId === 'google.com') &&
                      !user.providerData.some((p) => p.providerId === 'password')
                        ? lang === 'de'
                          ? 'Google-Konto: Passwort wird bei Google verwaltet.'
                          : 'Google hesabı: Parola Google ayarlarından yönetilir.'
                        : ''}
                    </span>
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0B2D59] hover:bg-[#E3010B] rounded-xl cursor-pointer disabled:opacity-60"
                    >
                      {busy ? '…' : lang === 'de' ? 'Speichern' : 'Kaydet'}
                    </button>
                  </div>
                  {pwChangeMsg && (
                    <p
                      className={`text-xs font-medium px-3 py-1.5 rounded-lg ${
                        pwChangeMsg.tone === 'success'
                          ? 'bg-[#DCFCE7] text-[#166534]'
                          : 'bg-[#FEF2F2] text-[#B91C1C]'
                      }`}
                    >
                      {pwChangeMsg.text}
                    </p>
                  )}
                </form>
              )}

              {previewRequestForm && (
                <div className="rounded-xl border border-[#E3010B]/30 bg-[#FFFBFB] p-4 space-y-3">
                  <p className="text-xs text-[#525B68] leading-relaxed">
                    {lang === 'de'
                      ? 'So sehen neue Mitglieder / Vorstand / Kasse das Login-Anfordern-Formular (mit Benutzername, Passwort & Auge-Symbol). Zum Absenden für ein neues Konto bitte oben „Abmelden & neuen Login anfordern“ wählen.'
                      : lang === 'ar'
                      ? 'هكذا يرى الأعضاء الجدد نموذج طلب الدخول (مع اسم المستخدم وكلمة المرور وزر الإظهار). لإرسال طلب بحساب جديد اضغط على "خروج وطلب دخول جديد".'
                      : 'Yeni üye, yönetici veya kasadarların gördüğü Login Anfordern formu böyledir (yetki seçimi, kullanıcı adı ve göz simgeli parola ile). Başka bir hesap adına talep göndermek için üstteki "Çıkış Yap & Yeni Talep Gönder" butonunu kullanabilirsiniz.'}
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {REQUEST_ROLE_OPTIONS.map((opt) => {
                      const active = reqRole === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => handleSelectRequestRole(opt.key)}
                          className={`flex items-center justify-center px-2.5 py-2 text-xs font-semibold rounded-xl border cursor-pointer ${
                            active
                              ? 'bg-[#E3010B] text-white border-[#E3010B]'
                              : 'bg-white text-[#14181F] border-[#E2E5E9]'
                          }`}
                        >
                          <span>{opt.labels[lang]}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="px-3 py-2 rounded-xl border border-[#E2E5E9] bg-white text-[#525B68]">
                      {lang === 'de' ? 'Vor- und Nachname' : 'Adı Soyadı'}
                    </div>
                    <div className="px-3 py-2 rounded-xl border border-[#E2E5E9] bg-white text-[#525B68] font-mono">
                      Benutzername (ahmet_burscheid)
                    </div>
                    <div className="px-3 py-2 rounded-xl border border-[#E2E5E9] bg-white text-[#525B68]">
                      E-Mail
                    </div>
                    <div className="px-3 py-2 rounded-xl border border-[#E2E5E9] bg-white text-[#525B68] flex items-center justify-between">
                      <span>••••••••</span>
                      <Eye className="w-3.5 h-3.5 text-[#525B68]" />
                    </div>
                  </div>
                </div>
              )}

              {/* Email verification notice only for real Email/Password accounts (skipped for username-only accounts) */}
              {!user.emailVerified && !isSyntheticEmail(user.email) && (
                <div className="rounded-xl border border-[#B45309]/40 bg-[#FFFBEB] p-4 space-y-2.5">
                  <div className="flex items-start gap-2.5 text-xs text-[#92400E]">
                    <MailCheck className="w-4 h-4 shrink-0 mt-0.5" />
                    <p>
                      {lang === 'de'
                        ? 'Bitte bestätigen Sie Ihre E-Mail-Adresse über den Link in Ihrem Postfach, damit die Zugriffsrechte aktiviert werden.'
                        : lang === 'ar'
                        ? 'يرجى تأكيد بريدك الإلكتروني عبر الرابط المرسل لتفعيل الصلاحيات.'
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

              {/* Signed-in user without access request yet (e.g. Google login) */}
              {currentRole === 'guest' && !accessRequest && !reqSent && (
                <form onSubmit={handleSignedInRequestSubmit} className="space-y-3 border border-[#E2E5E9] rounded-xl p-4">
                  <h3 className="text-sm font-semibold text-[#14181F]">
                    {lang === 'de'
                      ? 'Login / Rolle anfordern'
                      : lang === 'ar'
                      ? 'طلب إذن الدخول والدور'
                      : 'Giriş & Yetki Talebi Gönder'}
                  </h3>
                  <div className="grid grid-cols-3 gap-1.5">
                    {REQUEST_ROLE_OPTIONS.map((opt) => {
                      const active = reqRole === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => handleSelectRequestRole(opt.key)}
                          className={`flex items-center justify-center px-2.5 py-2 text-xs font-semibold rounded-xl border cursor-pointer ${
                            active
                              ? 'bg-[#E3010B] text-white border-[#E3010B]'
                              : 'bg-[#F8F9FA] text-[#14181F] border-[#E2E5E9]'
                          }`}
                        >
                          <span>{opt.labels[lang]}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                      value={reqUsername}
                      onChange={(e) => setReqUsername(sanitizeUsernameInput(e.target.value))}
                      placeholder={lang === 'de' ? 'Benutzername (opt.)' : 'Kullanıcı adı (ops.)'}
                      dir="ltr"
                      className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-[#E2E5E9]"
                    />
                    <input
                      type="text"
                      value={reqNote}
                      onChange={(e) => setReqNote(e.target.value)}
                      placeholder={lang === 'de' ? 'Notiz / Telefon (opt.)' : 'Not / Telefon (ops.)'}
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
                          ? 'Ihr Zugang wurde freigegeben!'
                          : lang === 'ar'
                          ? 'تمت الموافقة على دخولك!'
                          : 'Giriş talebiniz onaylandı!'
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
                    <p className="text-[#525B68]">
                      {lang === 'de' ? 'Angeforderte Rolle' : lang === 'ar' ? 'الدور المطلوب' : 'Talep Edilen Rol'}:{' '}
                      <strong className="text-[#14181F]">
                        {formatRoleLabel(accessRequest?.requestedRole || reqRole, lang)}
                      </strong>
                      {(accessRequest?.username || reqUsername) && (
                        <span className="ms-2 font-mono">@{accessRequest?.username || reqUsername}</span>
                      )}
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
