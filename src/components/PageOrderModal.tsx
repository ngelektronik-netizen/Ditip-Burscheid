import { useState } from 'react';
import { ArrowDown, ArrowUp, RotateCcw, X } from 'lucide-react';
import {
  DEFAULT_COMMITTEE_ORDER,
  DEFAULT_HOME_SUB_ORDER,
  DEFAULT_KASSE_SUB_ORDER,
  DEFAULT_MEMBERS_SUB_ORDER,
  DEFAULT_TAB_ORDER,
  moveArrayItem,
} from '../lib/order';
import type { CommitteeGroup, HomeSubTab, KasseSubTab, Language, MembersSubTab, NavTab } from '../types';

interface PageOrderModalProps {
  lang: Language;
  tabOrder: NavTab[];
  homeSubOrder: HomeSubTab[];
  membersSubOrder: MembersSubTab[];
  kasseSubOrder: KasseSubTab[];
  committeeOrder: CommitteeGroup[];
  onChangeTabOrder: (next: NavTab[]) => void;
  onChangeHomeSubOrder: (next: HomeSubTab[]) => void;
  onChangeMembersSubOrder: (next: MembersSubTab[]) => void;
  onChangeKasseSubOrder: (next: KasseSubTab[]) => void;
  onChangeCommitteeOrder: (next: CommitteeGroup[]) => void;
  onClose: () => void;
}

const TAB_LABELS: Record<NavTab, Record<Language, string>> = {
  home: { tr: 'Anasayfa', de: 'Startseite', ar: 'الرئيسية' },
  board: { tr: 'Dijital Pano', de: 'Pinnwand', ar: 'لوحة الإعلانات' },
  qibla: { tr: 'Kıble', de: 'Qibla', ar: 'القبلة' },
  vorstand: { tr: 'Yönetim', de: 'Vorstand', ar: 'الإدارة' },
  women: { tr: 'Kadın Kolları', de: 'Frauenabteilung', ar: 'فرع النساء' },
  youth: { tr: 'Gençlik Kolları', de: 'Jugendabteilung', ar: 'فرع الشباب' },
  gallery: { tr: 'Resim Galerisi', de: 'Galerie', ar: 'المعرض' },
  members: { tr: 'Üyeler', de: 'Mitglieder', ar: 'الأعضاء' },
  kasse: { tr: 'Kasa', de: 'Kasse', ar: 'الصندوق' },
  finanz: { tr: 'Finanz', de: 'Finanz', ar: 'المالية' },
  reports: { tr: 'Mali Raporlar', de: 'Finanzamt', ar: 'التقارير المالية' },
  association: { tr: 'Dernek', de: 'Verein', ar: 'الجمعية' },
  profile: { tr: 'Profilim', de: 'Mein Profil', ar: 'ملفي الشخصي' },
  revisions: { tr: 'Revizyonlar', de: 'Revisionen', ar: 'السجل' },
  access: { tr: 'Login', de: 'Login', ar: 'Login' },
};

const HOME_SUB_LABELS: Record<HomeSubTab, Record<Language, string>> = {
  board: { tr: 'Dijital Pano', de: 'Pinnwand', ar: 'لوحة الإعلانات' },
  prayers: { tr: 'Namaz Vakitleri', de: 'Gebetszeiten', ar: 'أوقات الصلاة' },
  religious: { tr: 'Dini Ay ve Günler', de: 'Religiöse Tage', ar: 'الأيام الدينية' },
  quran: { tr: 'Kuran & Elifba', de: 'Koran & Elifba', ar: 'القرآن والألفباء' },
  association: { tr: 'Dernek Faaliyetleri', de: 'Vereinsaktivitäten', ar: 'أنشطة الجمعية' },
  gallery: { tr: 'Resim Galerisi', de: 'Bildergalerie', ar: 'معرض الصور' },
  memorial: { tr: 'Ahde Vefa', de: 'Ahde Vefa', ar: 'أهد وفا' },
};

const MEMBERS_SUB_LABELS: Record<MembersSubTab, Record<Language, string>> = {
  list: { tr: 'Üye Listesi', de: 'Mitgliederliste', ar: 'قائمة الأعضاء' },
  profile: { tr: 'Profilim', de: 'Mein Profil', ar: 'ملفي الشخصي' },
};

const KASSE_SUB_LABELS: Record<KasseSubTab, Record<Language, string>> = {
  all: { tr: 'Genel Özet', de: 'Übersicht', ar: 'ملخص عام' },
  tea_house: { tr: 'Çay Ocağı', de: 'Teestube', ar: 'المقهى' },
  contribution_bank: { tr: 'Banka Aidatı', de: 'Beitrag Überweisung', ar: 'اشتراك بنكي' },
  contribution_cash: { tr: 'Elden Aidat', de: 'Beitrag Bar', ar: 'اشتراك نقدي' },
  donation: { tr: 'Bağış', de: 'Spende', ar: 'التبرعات' },
  expenses: { tr: 'Genel Çıkışlar', de: 'Ausgaben', ar: 'المصروفات' },
  finanzamt: { tr: 'Finanzamt', de: 'Finanzamt', ar: 'مصلحة الضرائب' },
  reports: { tr: 'Vergi / PDF', de: 'Steuer / PDF', ar: 'الضرائب / PDF' },
  stats: { tr: 'İstatistik', de: 'Statistik', ar: 'الإحصائيات' },
};

const COMMITTEE_LABELS: Record<CommitteeGroup, Record<Language, string>> = {
  board: { tr: 'Yönetim Kurulu', de: 'Vorstand', ar: 'مجلس الإدارة' },
  audit: { tr: 'Denetleme Kurulu', de: 'Revisionsausschuss', ar: 'لجنة الرقابة' },
  advisory: { tr: 'Danışma Kurulu', de: 'Beirat', ar: 'المجلس الاستشاري' },
  women_board: { tr: 'Kadın Kolları Vorstand', de: 'Frauen Vorstand', ar: 'إدارة فرع النساء' },
  youth_board: { tr: 'Gençlik Kolları Vorstand', de: 'Jugend Vorstand', ar: 'إدارة فرع الشباب' },
};

export function PageOrderModal({
  lang,
  tabOrder,
  homeSubOrder,
  membersSubOrder,
  kasseSubOrder,
  committeeOrder,
  onChangeTabOrder,
  onChangeHomeSubOrder,
  onChangeMembersSubOrder,
  onChangeKasseSubOrder,
  onChangeCommitteeOrder,
  onClose,
}: PageOrderModalProps) {
  const [section, setSection] = useState<'tabs' | 'home' | 'members' | 'kasse' | 'committees'>('tabs');

  const renderList = <T extends string>(
    items: T[],
    labels: Record<T, Record<Language, string>>,
    onChange: (next: T[]) => void,
    defaults: T[],
  ) => (
    <div className="space-y-2">
      {items.map((key, idx) => (
        <div
          key={key}
          className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[#F8F9FA] border border-[#E2E5E9] rounded-xl"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-6 h-6 rounded-lg bg-white border border-[#E2E5E9] text-[11px] font-mono font-bold text-[#525B68] flex items-center justify-center shrink-0">
              {idx + 1}
            </span>
            <span className="text-sm font-semibold text-[#14181F] truncate">
              {labels[key]?.[lang] || key}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={idx === 0}
              onClick={() => onChange(moveArrayItem(items, idx, -1))}
              className="p-1.5 rounded-lg bg-white border border-[#E2E5E9] text-[#14181F] hover:bg-[#FEF2F2] hover:text-[#E3010B] disabled:opacity-35 cursor-pointer"
              aria-label="Move up"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={idx === items.length - 1}
              onClick={() => onChange(moveArrayItem(items, idx, 1))}
              className="p-1.5 rounded-lg bg-white border border-[#E2E5E9] text-[#14181F] hover:bg-[#FEF2F2] hover:text-[#E3010B] disabled:opacity-35 cursor-pointer"
              aria-label="Move down"
            >
              <ArrowDown className="w-4 h-4" />
            </button>
          </div>
        </div>
      ))}
      <div className="pt-2 flex justify-start">
        <button
          type="button"
          onClick={() => onChange([...defaults])}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#525B68] hover:text-[#E3010B] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {lang === 'de' ? 'Standardreihenfolge' : lang === 'ar' ? 'الترتيب الافتراضي' : 'Varsayılan Sıraya Dön'}
        </button>
      </div>
    </div>
  );

  const navItems: Array<{ key: typeof section; label: string }> = [
    { key: 'tabs', label: lang === 'de' ? 'Hauptseiten' : lang === 'ar' ? 'الرئيسية' : 'Ana Sayfalar' },
    { key: 'home', label: lang === 'de' ? 'Start-Tabs' : lang === 'ar' ? 'تبويبات الرئيسية' : 'Anasayfa' },
    { key: 'members', label: lang === 'de' ? 'Mitglieder' : lang === 'ar' ? 'الأعضاء' : 'Üyeler' },
    { key: 'kasse', label: lang === 'de' ? 'Kasse' : lang === 'ar' ? 'الصندوق' : 'Kasa' },
    { key: 'committees', label: lang === 'de' ? 'Vorstand' : lang === 'ar' ? 'الإدارة' : 'Yönetim' },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white border border-[#E2E5E9] rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E5E9] shrink-0">
          <h2 className="text-base font-bold text-[#14181F]">
            {lang === 'de'
              ? 'Seitenreihenfolge anpassen'
              : lang === 'ar'
              ? 'ترتيب الصفحات والأقسام'
              : 'Sayfa ve Alt Sayfa Sırası'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#525B68] hover:bg-[#F1F3F6] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 sm:px-6 pt-3 flex flex-wrap gap-1.5 border-b border-[#E2E5E9] pb-3 shrink-0">
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setSection(item.key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap ${
                section === item.key ? 'bg-[#E3010B] text-white' : 'bg-[#F1F3F6] text-[#525B68] hover:text-[#14181F]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          {section === 'tabs' &&
            renderList(tabOrder, TAB_LABELS, onChangeTabOrder, DEFAULT_TAB_ORDER)}
          {section === 'home' &&
            renderList(homeSubOrder, HOME_SUB_LABELS, onChangeHomeSubOrder, DEFAULT_HOME_SUB_ORDER)}
          {section === 'members' &&
            renderList(membersSubOrder, MEMBERS_SUB_LABELS, onChangeMembersSubOrder, DEFAULT_MEMBERS_SUB_ORDER)}
          {section === 'kasse' &&
            renderList(kasseSubOrder, KASSE_SUB_LABELS, onChangeKasseSubOrder, DEFAULT_KASSE_SUB_ORDER)}
          {section === 'committees' &&
            renderList(committeeOrder, COMMITTEE_LABELS, onChangeCommitteeOrder, DEFAULT_COMMITTEE_ORDER)}
        </div>

        <div className="px-6 py-3.5 border-t border-[#E2E5E9] bg-[#F8F9FA] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl cursor-pointer"
          >
            {lang === 'de' ? 'Fertig' : lang === 'ar' ? 'تم' : 'Tamam'}
          </button>
        </div>
      </div>
    </div>
  );
}
