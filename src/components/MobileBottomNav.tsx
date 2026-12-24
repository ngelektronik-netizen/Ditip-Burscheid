import { Home, LogIn, UserCheck, Users, Wallet } from 'lucide-react';
import type { Language, NavTab } from '../types';

interface MobileBottomNavProps {
  lang: Language;
  activeTab: NavTab;
  isSignedIn: boolean;
  onSelectTab: (tab: NavTab) => void;
  onOpenLogin: () => void;
}

export function MobileBottomNav({
  lang,
  activeTab,
  isSignedIn,
  onSelectTab,
  onOpenLogin,
}: MobileBottomNavProps) {
  const labels = {
    home: lang === 'de' ? 'Start' : lang === 'ar' ? 'الرئيسية' : 'Anasayfa',
    kasse: lang === 'de' ? 'Kasse' : lang === 'ar' ? 'الصندوق' : 'Kasse',
    members: lang === 'de' ? 'Mitglieder' : lang === 'ar' ? 'الأعضاء' : 'Mitglieder',
    vorstand: lang === 'de' ? 'Vorstand' : lang === 'ar' ? 'الإدارة' : 'Yönetim',
    login: lang === 'de' ? 'Login' : lang === 'ar' ? 'دخول' : 'Login',
  };

  const items: Array<{
    key: 'home' | 'kasse' | 'members' | 'vorstand';
    label: string;
    icon: typeof Home;
  }> = [
    { key: 'home', label: labels.home, icon: Home },
    { key: 'kasse', label: labels.kasse, icon: Wallet },
    { key: 'members', label: labels.members, icon: Users },
    { key: 'vorstand', label: labels.vorstand, icon: UserCheck },
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="no-print md:hidden fixed bottom-0 inset-x-0 w-full max-w-full overflow-hidden z-40 bg-white border-t border-[#E2E5E9] shadow-[0_-4px_16px_rgba(15,23,42,0.08)]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <div className="grid grid-cols-5 h-16 w-full min-w-0">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectTab(item.key)}
              className={`min-w-0 w-full px-0.5 flex flex-col items-center justify-center gap-0.5 text-[10px] leading-tight font-semibold transition-colors cursor-pointer ${
                active ? 'text-[#E3010B]' : 'text-[#525B68] hover:text-[#14181F]'
              }`}
            >
              <div
                className={`p-1 rounded-lg transition-colors ${
                  active ? 'bg-[#FEF2F2]' : ''
                }`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <span className="truncate max-w-full px-0.5">{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenLogin}
          className={`min-w-0 w-full px-0.5 flex flex-col items-center justify-center gap-0.5 text-[10px] leading-tight font-semibold transition-colors cursor-pointer ${
            isSignedIn ? 'text-[#15803D]' : 'text-[#525B68] hover:text-[#E3010B]'
          }`}
        >
          <div
            className={`relative p-1 rounded-lg ${
              isSignedIn ? 'bg-[#F0FDF4]' : ''
            }`}
          >
            <LogIn className="w-5 h-5" />
            {isSignedIn && (
              <span
                aria-hidden="true"
                className="absolute top-0.5 end-0.5 w-2 h-2 rounded-full bg-[#15803D] ring-2 ring-white"
              />
            )}
          </div>
          <span className="truncate max-w-full px-0.5">{labels.login}</span>
        </button>
      </div>
    </nav>
  );
}
