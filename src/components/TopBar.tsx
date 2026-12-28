import {
  LogIn,
  LogOut,
  Palette,
  RefreshCw,
  Save,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Translations } from '../i18n';
import type { AppRole, Language } from '../types';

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
  onOpenPalette: () => void;
  palettePickMode?: boolean;
  user: User | null;
  currentRole: AppRole;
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
  onOpenPalette,
  palettePickMode,
  user,
  currentRole,
  onOpenLoginModal,
  onSignOut,
}: TopBarProps) {
  return (
    <header className="no-print sticky top-0 z-40 w-full max-w-full overflow-x-clip bg-white border-b border-[#E2E5E9]">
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

        {/* Actions: Language · Palette · Circular Refresh · Rounded Save · Login/Role */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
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

          {/* Click-to-pick Color Palette icon button */}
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

          {/* Global Save (Speichern + Aktualisieren + GitHub Sync) button with rounded corners */}
          <button
            type="button"
            onClick={onSaveAll}
            disabled={isSaving}
            title={`${t.saveBtn} + ${t.refreshBtn} + ${t.githubSyncLabel}`}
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
