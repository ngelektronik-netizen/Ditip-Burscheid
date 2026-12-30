import { useEffect, useRef, useState } from 'react';
import {
  LogIn,
  LogOut,
  Palette,
  RefreshCw,
  Save,
  Undo2,
  Users,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Translations } from '../i18n';
import type { AppRole, Language } from '../types';

export interface OnlineUserEntry {
  uid: string;
  displayName: string;
  roleLabel: string;
  isSelf?: boolean;
}

interface TopBarProps {
  t: Translations;
  lang: Language;
  onChangeLang: (lang: Language) => void;
  onOpenHome: () => void;
  onSaveAll: () => void;
  isSaving: boolean;
  hasUnsavedChanges: boolean;
  onRefreshAll: () => void;
  isRefreshing: boolean;
  onUndo?: () => void;
  canUndo?: boolean;
  isUndoing?: boolean;
  undoLabel?: string;
  onOpenPalette: () => void;
  palettePickMode?: boolean;
  canEditColors?: boolean;
  user: User | null;
  currentRole: AppRole;
  onlineUsers?: OnlineUserEntry[];
  onOpenLoginModal: () => void;
  onSignOut: () => void;
}

const ROLE_LABELS: Record<Language, Record<AppRole, string>> = {
  tr: {
    developer: 'Geliştirici',
    admin: 'Yönetici',
    manager: 'Kurul',
    treasurer: 'Muhasip',
    member: 'Üye',
    guest: 'Giriş',
  },
  de: {
    developer: 'Entwickler',
    admin: 'Admin',
    manager: 'Vorstand',
    treasurer: 'Kassenwart',
    member: 'Mitglied',
    guest: 'Anmelden',
  },
  ar: {
    developer: 'مطوّر',
    admin: 'مدير',
    manager: 'إدارة',
    treasurer: 'محاسب',
    member: 'عضو',
    guest: 'دخول',
  },
};

export function TopBar({
  t,
  lang,
  onChangeLang,
  onOpenHome,
  onSaveAll,
  isSaving,
  hasUnsavedChanges,
  onRefreshAll,
  isRefreshing,
  onUndo,
  canUndo = false,
  isUndoing = false,
  undoLabel,
  onOpenPalette,
  palettePickMode,
  canEditColors = false,
  user,
  currentRole,
  onlineUsers = [],
  onOpenLoginModal,
  onSignOut,
}: TopBarProps) {
  const [onlineOpen, setOnlineOpen] = useState(false);
  const onlineRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!onlineOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (onlineRef.current && !onlineRef.current.contains(e.target as Node)) {
        setOnlineOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [onlineOpen]);

  const onlineCount = user ? Math.max(1, onlineUsers.length) : 1;
  const onlineLabel =
    lang === 'de'
      ? 'Online-Nutzer'
      : lang === 'ar'
      ? 'المتصلون الآن'
      : 'Çevrimiçi Kişiler';
  const guestOnlineHint =
    lang === 'de'
      ? 'Melden Sie sich an, um zu sehen, wer online ist.'
      : lang === 'ar'
      ? 'سجل الدخول لرؤية المتصلين الآن.'
      : 'Kimlerin çevrimiçi olduğunu görmek için giriş yapın.';

  return (
    <header className="no-print sticky top-0 z-40 w-full max-w-full bg-white border-b border-[#E2E5E9]">
      <div className="w-full min-w-0 max-w-[1440px] mx-auto px-2.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-1 sm:gap-4">
        {/* Brand */}
        <button
          type="button"
          onClick={onOpenHome}
          className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink cursor-pointer rounded-xl px-0.5 sm:px-1 py-1 hover:bg-[#F8F9FA]"
        >
          <img
            src="/assets/ditib-logo.png"
            alt="DITIB"
            className="h-6 sm:h-7 w-auto object-contain shrink-0"
            referrerPolicy="no-referrer"
          />
          <span className="font-heading text-[12.5px] sm:text-base font-bold tracking-tight text-[#14181F] truncate">
            Ditib-Burscheid
          </span>
        </button>

        {/* Actions: Online Counter · Language · Palette · Circular Refresh · Rounded Save · Login/Role */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Circular Online Users Counter (left of Language selector) */}
          <div
            ref={onlineRef}
            className="relative shrink-0"
            onMouseEnter={() => setOnlineOpen(true)}
            onMouseLeave={() => setOnlineOpen(false)}
          >
            <button
              type="button"
              onClick={() => setOnlineOpen((v) => !v)}
              aria-label={onlineLabel}
              aria-expanded={onlineOpen}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full inline-flex items-center justify-center bg-[#F0FDF4] border border-[#15803D]/50 text-[#15803D] text-xs sm:text-sm font-bold tabular-nums hover:bg-[#DCFCE7] hover:border-[#15803D] transition-colors cursor-pointer"
            >
              {onlineCount}
            </button>

            {onlineOpen && (
              <div className="absolute end-0 top-full pt-2 z-50 w-64">
                <div className="bg-white border border-[#E2E5E9] rounded-2xl shadow-xl overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-[#E2E5E9] bg-[#F8F9FA] flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#14181F]">
                      <Users className="w-3.5 h-3.5 text-[#15803D]" />
                      {onlineLabel}
                    </span>
                    <span className="text-[11px] font-bold text-[#15803D] tabular-nums">
                      {onlineCount}
                    </span>
                  </div>
                  <div className="max-h-60 overflow-y-auto divide-y divide-[#F1F3F6]">
                    {!user ? (
                      <div className="px-3.5 py-3 text-xs text-[#525B68] leading-relaxed">
                        {guestOnlineHint}
                      </div>
                    ) : onlineUsers.length === 0 ? (
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="w-2 h-2 rounded-full bg-[#15803D] shrink-0" />
                          <span className="font-semibold text-[#14181F] truncate">
                            {user.displayName || user.email?.split('@')[0] || 'Üye'}
                          </span>
                        </span>
                        <span className="text-[11px] text-[#525B68] shrink-0">
                          {ROLE_LABELS[lang][currentRole]}
                        </span>
                      </div>
                    ) : (
                      onlineUsers.map((entry) => (
                        <div
                          key={entry.uid}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="w-2 h-2 rounded-full bg-[#15803D] shrink-0" />
                            <span className="font-semibold text-[#14181F] truncate">
                              {entry.displayName}
                              {entry.isSelf && (
                                <span className="ms-1 text-[10px] font-medium text-[#15803D]">
                                  ({lang === 'de' ? 'Du' : lang === 'ar' ? 'أنت' : 'Ben'})
                                </span>
                              )}
                            </span>
                          </span>
                          <span className="text-[11px] text-[#525B68] shrink-0">
                            {entry.roleLabel}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Compact Language Select (mobile) */}
          <select
            value={lang}
            onChange={(e) => onChangeLang(e.target.value as Language)}
            aria-label="Language"
            className="sm:hidden h-8 w-11 px-1 text-[11px] font-bold uppercase bg-[#F8F9FA] border border-[#E2E5E9] rounded-lg text-[#14181F] cursor-pointer text-center"
          >
            <option value="tr">TR</option>
            <option value="de">DE</option>
            <option value="ar">AR</option>
          </select>

          {/* Segmented Language selector (desktop / tablet) */}
          <div
            className="hidden sm:flex items-center border border-[#E2E5E9] bg-[#F8F9FA] rounded-xl p-0.5"
            role="group"
            aria-label="Language"
          >
            {(['tr', 'de', 'ar'] as Language[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onChangeLang(code)}
                className={`px-2 py-1 text-[11px] font-semibold uppercase rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  lang === code
                    ? 'bg-[#14181F] text-white'
                    : 'text-[#525B68] hover:text-[#14181F]'
                }`}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>

          {/* Click-to-pick Color Palette icon button (Developer & Admin only) */}
          {canEditColors && (
            <button
              type="button"
              onClick={onOpenPalette}
              aria-pressed={Boolean(palettePickMode)}
              title={lang === 'de' ? 'Farbpalette (klicken & Bereich wählen)' : lang === 'ar' ? 'لوحة الألوان' : 'Renk Paleti (tıklayıp alan seçin)'}
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full inline-flex items-center justify-center border transition-colors shrink-0 cursor-pointer ${
                palettePickMode
                  ? 'bg-[#E3010B] text-white border-[#E3010B]'
                  : 'text-[#14181F] bg-white border-[#E2E5E9] hover:border-[#E3010B] hover:text-[#E3010B]'
              }`}
            >
              <Palette className="w-4 h-4" />
            </button>
          )}

          {/* Circular Refresh + GitHub Sync button */}
          <button
            type="button"
            onClick={onRefreshAll}
            disabled={isRefreshing}
            title={`${t.refreshBtn} + ${t.githubSyncLabel}`}
            aria-label={t.refreshBtn}
            className="w-8 h-8 sm:w-10 sm:h-10 rounded-full inline-flex items-center justify-center text-[#14181F] bg-white border border-[#E2E5E9] hover:bg-[#F1F3F6] hover:border-[#14181F] disabled:opacity-60 transition-colors shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>

          {/* Circular Global Rückgängig (Undo) button between Refresh and Save */}
          <button
            type="button"
            onClick={onUndo}
            disabled={!onUndo || !canUndo || isUndoing}
            title={
              canUndo && undoLabel
                ? `${lang === 'de' ? 'Rückgängig' : lang === 'ar' ? 'تراجع' : 'Geri Al'}: ${undoLabel}`
                : lang === 'de'
                ? 'Rückgängig (keine Änderung)'
                : lang === 'ar'
                ? 'تراجع (لا توجد تغييرات)'
                : 'Geri Al (değişiklik yok)'
            }
            aria-label={lang === 'de' ? 'Rückgängig' : lang === 'ar' ? 'تراجع' : 'Geri Al'}
            className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full inline-flex items-center justify-center border transition-colors shrink-0 ${
              canUndo && !isUndoing
                ? 'text-[#0B2D59] bg-white border-[#0B2D59]/40 hover:bg-[#EFF6FF] hover:border-[#0B2D59] cursor-pointer'
                : 'text-[#94A3B8] bg-[#F8F9FA] border-[#E2E5E9] opacity-55 cursor-not-allowed'
            }`}
          >
            <Undo2 className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isUndoing ? 'animate-pulse' : ''}`} />
          </button>

          {/* Global Save (Firebase only) button with rounded corners */}
          <button
            type="button"
            onClick={onSaveAll}
            disabled={isSaving}
            title={t.saveBtn}
            aria-label={t.saveBtn}
            className={`w-8 h-8 sm:w-auto sm:h-auto sm:px-3.5 sm:py-2 inline-flex items-center justify-center sm:gap-1.5 text-xs font-semibold text-white rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
              hasUnsavedChanges
                ? 'bg-[#E3010B] hover:bg-[#B80009]'
                : 'bg-[#14181F] hover:bg-[#E3010B]'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isSaving ? t.savingBtn : t.saveBtn}</span>
          </button>

          {/* Always-visible Role / Login button */}
          <button
            type="button"
            onClick={onOpenLoginModal}
            title={user ? ROLE_LABELS[lang][currentRole] : ROLE_LABELS[lang].guest}
            aria-label={user ? ROLE_LABELS[lang][currentRole] : ROLE_LABELS[lang].guest}
            className="relative w-8 h-8 sm:w-auto sm:h-auto sm:px-3 sm:py-2 inline-flex items-center justify-center sm:gap-1.5 text-xs font-semibold text-[#14181F] bg-[#F8F9FA] border border-[#E2E5E9] hover:bg-[#F1F3F6] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5 text-[#E3010B]" />
            {user && (
              <span
                aria-hidden="true"
                className="sm:hidden absolute top-1 end-1 w-1.5 h-1.5 rounded-full bg-[#15803D]"
              />
            )}
            <span className="hidden sm:inline">
              {user ? ROLE_LABELS[lang][currentRole] : ROLE_LABELS[lang].guest}
            </span>
          </button>

          {user && (
            <button
              type="button"
              onClick={onSignOut}
              title={t.signOutBtn}
              aria-label={t.signOutBtn}
              className="hidden md:inline-flex items-center justify-center w-9 h-9 rounded-full text-[#525B68] border border-[#E2E5E9] hover:text-[#E3010B] hover:bg-[#FDF2F2] transition-colors shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
