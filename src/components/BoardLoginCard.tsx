import { Lock, LogIn } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Translations } from '../i18n';

interface BoardLoginCardProps {
  t: Translations;
  user: User | null;
  onOpenLogin: () => void;
  onSignOut: () => void;
}

export function BoardLoginCard({ t, user, onOpenLogin, onSignOut }: BoardLoginCardProps) {
  return (
    <section className="max-w-xl mx-auto my-10 bg-white border border-[#E2E5E9] rounded-2xl p-8 space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-[#FDF2F2] text-[#E3010B] flex items-center justify-center shrink-0">
          <Lock className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-[#14181F]">{t.boardLoginTitle}</h2>
          <p className="text-xs text-[#525B68]">{t.adminOnlyHint}</p>
        </div>
      </div>

      <p className="text-sm text-[#525B68] leading-relaxed">{t.boardLoginBody}</p>

      <div className="flex flex-wrap items-center gap-2.5 pt-2">
        <button
          type="button"
          onClick={onOpenLogin}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl transition-colors cursor-pointer"
        >
          <LogIn className="w-4 h-4" />
          Entwickler · Admin · Yönetici · Kassa · Üye
        </button>
        {user && (
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#14181F] border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] cursor-pointer"
          >
            {t.signOutBtn}
          </button>
        )}
      </div>
    </section>
  );
}
