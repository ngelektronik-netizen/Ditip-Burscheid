import { useRef, useState } from 'react';
import {
  Camera,
  Mail,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  compressImageFileToDataUrl,
  getInitials,
  joinFullName,
  splitFullName,
} from '../lib/format';
import type { CommitteeGroup, CommitteeMember, Language, Member } from '../types';

export const COMMITTEES_STORAGE_KEY = 'ditib_committees_v1';

export function buildDefaultCommittees(lang: Language, chairmanName = ''): CommitteeMember[] {
  const role = (tr: string, de: string, ar: string) =>
    lang === 'de' ? de : lang === 'ar' ? ar : tr;

  return [
    // Yönetim Kurulu (Vorstand)
    {
      id: 'vor_baskan',
      group: 'board',
      roleTitle: role('Başkan', '1. Vorsitzender', 'رئيس الجمعية'),
      fullName: chairmanName || '',
      phone: '',
      email: '',
      duties: role(
        'Derneğin genel yönetimi, temsili ve koordinasyonu.',
        'Gesamtleitung, Vertretung und Koordination des Vereins.',
        'الإدارة العامة وتمثيل وتنسيق شؤون الجمعية.',
      ),
    },
    {
      id: 'vor_baskanyrd',
      group: 'board',
      roleTitle: role('Başkan Yardımcısı', '2. Vorsitzender', 'نائب الرئيس'),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Başkana vekâlet eder, toplantı ve organizasyonları koordine eder.',
        'Vertritt den Vorsitzenden und koordiniert Sitzungen & Projekte.',
        'ينوب عن الرئيس وينسق الاجتماعات والمشاريع.',
      ),
    },
    {
      id: 'vor_kasa',
      group: 'board',
      roleTitle: role('Kasa', 'Kassenwart', 'أمين الصندوق'),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Aidat, bağış, gelir-gider defteri, makbuz ve mali raporların takibi.',
        'Verwaltung von Beiträgen, Spenden, Kassenbuch, Belegen und Berichten.',
        'متابعة الاشتراكات والتبرعات وسجل الصندوق والتقارير المالية.',
      ),
    },
    {
      id: 'vor_genclik',
      group: 'board',
      roleTitle: role('Yönetici (Gençlik Kolları)', 'Vorstandsmitglied (Jugend)', 'عضو إدارة (الشباب)'),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Gençlik faaliyetleri, eğitim, spor ve sosyal etkinliklerin planlanması.',
        'Planung von Jugendaktivitäten, Bildung, Sport und Ausflügen.',
        'تخطيط أنشطة الشباب والتعليم والرياضة والرحلات.',
      ),
    },
    {
      id: 'vor_kadin',
      group: 'board',
      roleTitle: role('Yönetici (Kadın Kolları)', 'Vorstandsmitglied (Frauen)', 'عضو إدارة (النساء)'),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Kadınlara yönelik eğitim, sohbet, kermes ve dayanışma çalışmaları.',
        'Bildungs-, Begegnungs-, Kermes- und Sozialarbeit der Frauengruppe.',
        'تنظيم الأنشطة التعليمية والاجتماعية والخيرية للنساء.',
      ),
    },
    {
      id: 'vor_yabancilar',
      group: 'board',
      roleTitle: role(
        'Yönetici (Yabancılar Kolları)',
        'Vorstandsmitglied (Integration)',
        'عضو إدارة (شؤون الجاليات)',
      ),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Diyalog, uyum ve resmi kurumlarla ilişkilerin yürütülmesi.',
        'Dialog-, Integrationsarbeit und Zusammenarbeit mit Behörden.',
        'التواصل مع الجهات الرسمية وأعمال الاندماج والحوار.',
      ),
    },
    {
      id: 'vor_yonetici',
      group: 'board',
      roleTitle: role('Yönetici', 'Beisitzer', 'عضو مجلس إدارة'),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Genel dernek işleri ve etkinlik organizasyonlarına destek.',
        'Unterstützung der allgemeinen Vereinsarbeit und Veranstaltungen.',
        'دعم أعمال الجمعية العامة وتنظيم الفعاليات.',
      ),
    },

    // Denetleme Kurulu (Revisionsausschuss)
    {
      id: 'den_baskan',
      group: 'audit',
      roleTitle: role('Denetleme Başkanı', 'Vorsitzender Revision', 'رئيس لجنة الرقابة'),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Mali ve idari işlerin denetimi ve yıllık raporun sunulması.',
        'Prüfung der Kasse und Verwaltung sowie jährliche Berichterstattung.',
        'مراقبة الشؤون المالية والإدارية وتقديم التقرير السنوي.',
      ),
    },
    {
      id: 'den_uye1',
      group: 'audit',
      roleTitle: role('Denetleme Yöneticisi', 'Revisor', 'عضو لجنة الرقابة'),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Kasa kayıtları ve makbuz kontrollerine katılım.',
        'Mitwirkung bei der Kassen- und Belegprüfung.',
        'المشاركة في مراجعة الصندوق والإيصالات.',
      ),
    },
    {
      id: 'den_uye2',
      group: 'audit',
      roleTitle: role('Denetleme Yöneticisi', 'Revisor', 'عضو لجنة الرقابة'),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Yönetim kararlarının tüzüğe uygunluğunun takibi.',
        'Prüfung der satzungsgemäßen Vereinsführung.',
        'متابعة توافق القرارات مع النظام الأساسي للجمعية.',
      ),
    },

    // Danışma Kurulu (Beirat)
    {
      id: 'dan_baskan',
      group: 'advisory',
      roleTitle: role('Danışma Başkanı', 'Vorsitzender Beirat', 'رئيس المجلس الاستشاري'),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Stratejik konularda yönetim kuruluna görüş ve istişare desteği.',
        'Beratung des Vorstands in strategischen Gemeindeangelegenheiten.',
        'تقديم المشورة لمجلس الإدارة في القضايا الاستراتيجية.',
      ),
    },
    {
      id: 'dan_uye1',
      group: 'advisory',
      roleTitle: role('Danışma Yöneticisi', 'Beiratsmitglied', 'عضو المجلس الاستشاري'),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Cemaat görüş ve önerilerinin yönetime aktarılması.',
        'Einbringen von Anregungen und Perspektiven der Gemeinde.',
        'نقل آراء ومقترحات الجالية إلى مجلس الإدارة.',
      ),
    },
    {
      id: 'dan_uye2',
      group: 'advisory',
      roleTitle: role('Danışma Yöneticisi', 'Beiratsmitglied', 'عضو المجلس الاستشاري'),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Sosyal, kültürel ve eğitim projelerinde danışmanlık.',
        'Beratung bei sozialen, kulturellen und Bildungsprojekten.',
        'المشورة في المشاريع الاجتماعية والثقافية والتعليمية.',
      ),
    },

    // Kadın Kolları Vorstand (Frauen Vorstand)
    {
      id: 'wvor_baskan',
      group: 'women_board',
      roleTitle: role('Kadın Kolları Başkanı', 'Vorsitzende Frauenabteilung', 'رئيسة فرع النساء'),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Kadın kolları çalışmalarının yönetimi ve koordinasyonu.',
        'Leitung und Koordination der Frauenabteilung.',
        'إدارة وتنسيق أنشطة فرع النساء.',
      ),
    },
    {
      id: 'wvor_baskanyrd',
      group: 'women_board',
      roleTitle: role('Kadın Kolları Başkan Yardımcısı', 'Stellv. Vorsitzende Frauen', 'نائبة رئيسة فرع النساء'),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Başkana vekâlet eder, program ve satış çalışmalarını koordine eder.',
        'Vertritt die Vorsitzende und koordiniert Programme & Verkauf.',
        'تنوب عن الرئيسة وتنسق البرامج والمبيعات.',
      ),
    },
    {
      id: 'wvor_yonetici1',
      group: 'women_board',
      roleTitle: role('Kadın Kolları Yöneticisi', 'Vorstandsmitglied Frauen', 'عضوة إدارة فرع النساء'),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Kermes, eğitim, sohbet ve dayanışma organizasyonları.',
        'Mitarbeit bei Kermes, Bildung, Begegnung und Sozialarbeit.',
        'المشاركة في الأنشطة التعليمية والاجتماعية والخيرية.',
      ),
    },
    {
      id: 'wvor_yonetici2',
      group: 'women_board',
      roleTitle: role('Kadın Kolları Yöneticisi', 'Vorstandsmitglied Frauen', 'عضوة إدارة فرع النساء'),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Kermes, eğitim, sohbet ve dayanışma organizasyonları.',
        'Mitarbeit bei Kermes, Bildung, Begegnung und Sozialarbeit.',
        'المشاركة في الأنشطة التعليمية والاجتماعية والخيرية.',
      ),
    },

    // Gençlik Kolları Vorstand (Jugend Vorstand)
    {
      id: 'yvor_baskan',
      group: 'youth_board',
      roleTitle: role('Gençlik Kolları Başkanı', 'Vorsitzender Jugendabteilung', 'رئيس فرع الشباب'),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Gençlik kolları faaliyetlerinin yönetimi ve koordinasyonu.',
        'Leitung und Koordination der Jugendabteilung.',
        'إدارة وتنسيق أنشطة فرع الشباب.',
      ),
    },
    {
      id: 'yvor_baskanyrd',
      group: 'youth_board',
      roleTitle: role('Gençlik Kolları Başkan Yardımcısı', 'Stellv. Vorsitzender Jugend', 'نائب رئيس فرع الشباب'),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Başkana vekâlet eder, gençlik etkinlik ve projelerini koordine eder.',
        'Vertritt den Vorsitzenden und koordiniert Jugendprojekte.',
        'ينوب عن الرئيس وينسق مشاريع الشباب.',
      ),
    },
    {
      id: 'yvor_yonetici1',
      group: 'youth_board',
      roleTitle: role('Gençlik Kolları Yöneticisi', 'Vorstandsmitglied Jugend', 'عضو إدارة فرع الشباب'),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Spor, eğitim, gezi ve gençlik buluşmalarının düzenlenmesi.',
        'Organisation von Sport, Bildung, Ausflügen und Jugendtreffen.',
        'تنظيم الرياضة والتعليم والرحلات ولقاءات الشباب.',
      ),
    },
    {
      id: 'yvor_yonetici2',
      group: 'youth_board',
      roleTitle: role('Gençlik Kolları Yöneticisi', 'Vorstandsmitglied Jugend', 'عضو إدارة فرع الشباب'),
      fullName: '',
      phone: '',
      email: '',
      duties: role(
        'Spor, eğitim, gezi ve gençlik buluşmalarının düzenlenmesi.',
        'Organisation von Sport, Bildung, Ausflügen und Jugendtreffen.',
        'تنظيم الرياضة والتعليم والرحلات ولقاءات الشباب.',
      ),
    },
  ];
}

export function ensureBranchBoardsPresent(list: CommitteeMember[], lang: Language): CommitteeMember[] {
  const defaults = buildDefaultCommittees(lang);
  const next = [...list];
  if (!next.some((m) => m.group === 'women_board')) {
    next.push(...defaults.filter((m) => m.group === 'women_board'));
  }
  if (!next.some((m) => m.group === 'youth_board')) {
    next.push(...defaults.filter((m) => m.group === 'youth_board'));
  }
  return next;
}

export function loadCommittees(lang: Language, chairmanName = ''): CommitteeMember[] {
  try {
    const raw = localStorage.getItem(COMMITTEES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CommitteeMember[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return ensureBranchBoardsPresent(parsed, lang);
      }
    }
  } catch {
    // ignore corrupt storage
  }
  return buildDefaultCommittees(lang, chairmanName);
}

interface CommitteesPageProps {
  lang: Language;
  members: CommitteeMember[];
  allMembers?: Member[];
  memberPhotos?: Record<string, string>;
  canEdit: boolean;
  groupOrder?: CommitteeGroup[];
  onChange: (next: CommitteeMember[]) => void;
}

const SECTION_META: Record<
  CommitteeGroup,
  {
    icon: typeof Users;
    title: Record<Language, string>;
    subtitle: Record<Language, string>;
    addLabel: Record<Language, string>;
    defaultRole: Record<Language, string>;
  }
> = {
  board: {
    icon: Users,
    title: {
      tr: 'Yönetim Kurulu',
      de: 'Vorstand',
      ar: 'مجلس الإدارة',
    },
    subtitle: {
      tr: 'Başkan, başkan yardımcısı, kasa ve kollar dahil tüm yönetim görevleri.',
      de: 'Vorsitz, Kasse und alle Arbeitsbereiche des Vereinsvorstands.',
      ar: 'الرئيس ونائبه وأمين الصندوق ومسؤولو اللجان.',
    },
    addLabel: {
      tr: 'Yönetici Ekle',
      de: 'Vorstandsmitglied hinzufügen',
      ar: 'إضافة عضو إدارة',
    },
    defaultRole: {
      tr: 'Yönetici',
      de: 'Beisitzer',
      ar: 'عضو مجلس إدارة',
    },
  },
  audit: {
    icon: ShieldCheck,
    title: {
      tr: 'Denetleme Kurulu',
      de: 'Revisionsausschuss',
      ar: 'لجنة الرقابة',
    },
    subtitle: {
      tr: 'Başkan ve denetleme yöneticileri.',
      de: 'Vorsitzender und Mitglieder der Kassen- und Vereinsprüfung.',
      ar: 'رئيس وأعضاء لجنة الرقابة والتدقيق.',
    },
    addLabel: {
      tr: 'Denetçi Ekle',
      de: 'Prüfer hinzufügen',
      ar: 'إضافة مراقب',
    },
    defaultRole: {
      tr: 'Denetleme Yöneticisi',
      de: 'Revisor',
      ar: 'عضو لجنة الرقابة',
    },
  },
  advisory: {
    icon: UserCheck,
    title: {
      tr: 'Danışma Kurulu',
      de: 'Beirat',
      ar: 'المجلس الاستشاري',
    },
    subtitle: {
      tr: 'Başkan ve danışma yöneticileri.',
      de: 'Vorsitzender und Mitglieder des beratenden Gremiums.',
      ar: 'رئيس وأعضاء المجلس الاستشاري.',
    },
    addLabel: {
      tr: 'Danışman Ekle',
      de: 'Beirat hinzufügen',
      ar: 'إضافة مستشار',
    },
    defaultRole: {
      tr: 'Danışma Yöneticisi',
      de: 'Beiratsmitglied',
      ar: 'عضو المجلس الاستشاري',
    },
  },
  women_board: {
    icon: Users,
    title: {
      tr: 'Kadın Kolları Vorstand (Frauen Vorstand)',
      de: 'Frauen Vorstand',
      ar: 'إدارة فرع النساء',
    },
    subtitle: {
      tr: 'Kadın kolları başkanı, başkan yardımcısı ve yöneticileri.',
      de: 'Vorsitzende, Stellvertreterin und Vorstandsmitglieder der Frauenabteilung.',
      ar: 'رئيسة ونائبة وأعضاء إدارة فرع النساء.',
    },
    addLabel: {
      tr: 'Kadın Kolları Yöneticisi Ekle',
      de: 'Frauen-Vorstand hinzufügen',
      ar: 'إضافة عضوة إدارة',
    },
    defaultRole: {
      tr: 'Kadın Kolları Yöneticisi',
      de: 'Vorstandsmitglied Frauen',
      ar: 'عضوة إدارة فرع النساء',
    },
  },
  youth_board: {
    icon: Users,
    title: {
      tr: 'Gençlik Kolları Vorstand (Jugend Vorstand)',
      de: 'Gençlik Kolları Vorstand (Jugend)',
      ar: 'إدارة فرع الشباب',
    },
    subtitle: {
      tr: 'Gençlik kolları başkanı, başkan yardımcısı ve yöneticileri.',
      de: 'Vorsitzender, Stellvertreter und Vorstandsmitglieder der Jugendabteilung.',
      ar: 'رئيس ونائب وأعضاء إدارة فرع الشباب.',
    },
    addLabel: {
      tr: 'Gençlik Kolları Yöneticisi Ekle',
      de: 'Jugend-Vorstand hinzufügen',
      ar: 'إضافة عضو إدارة',
    },
    defaultRole: {
      tr: 'Gençlik Kolları Yöneticisi',
      de: 'Vorstandsmitglied Jugend',
      ar: 'عضو إدارة فرع الشباب',
    },
  },
};

export function CommitteesPage({
  lang,
  members,
  allMembers = [],
  memberPhotos = {},
  canEdit,
  groupOrder,
  onChange,
}: CommitteesPageProps) {
  const [editing, setEditing] = useState<CommitteeMember | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [isNew, setIsNew] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const sortedDirectory = [...allMembers].sort((a, b) =>
    a.fullName.localeCompare(b.fullName, 'tr', { sensitivity: 'base' }),
  );

  const openAdd = (group: CommitteeGroup) => {
    setIsNew(true);
    setFirstName('');
    setLastName('');
    setSelectedMemberId('');
    setEditing({
      id: `cm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      group,
      roleTitle: SECTION_META[group].defaultRole[lang],
      fullName: '',
      phone: '',
      email: '',
      duties: '',
      photoDataUrl: '',
    });
  };

  const openEdit = (item: CommitteeMember) => {
    setIsNew(false);
    const parts = splitFullName(item.fullName || '');
    setFirstName(parts.firstName);
    setLastName(parts.lastName);
    setSelectedMemberId('');
    setEditing({ ...item });
  };

  const handlePickExistingMember = (memberId: string) => {
    setSelectedMemberId(memberId);
    if (!editing || !memberId) return;
    const found = allMembers.find((m) => m.id === memberId);
    if (!found) return;
    const parts = splitFullName(found.fullName);
    setFirstName(parts.firstName);
    setLastName(parts.lastName);
    setEditing({
      ...editing,
      fullName: found.fullName,
      phone: found.phone || editing.phone || '',
      email: found.email || editing.email || '',
      photoDataUrl: memberPhotos[found.id] || editing.photoDataUrl || '',
    });
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 360, 360, 0.82);
      setEditing({ ...editing, photoDataUrl: dataUrl });
    } catch {
      // ignore invalid image
    }
    e.target.value = '';
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.roleTitle.trim()) return;
    const combinedName = joinFullName(firstName, lastName);
    const cleaned: CommitteeMember = {
      ...editing,
      roleTitle: editing.roleTitle.trim(),
      fullName: combinedName,
      phone: (editing.phone || '').trim(),
      email: (editing.email || '').trim(),
      duties: (editing.duties || '').trim(),
    };
    const next = isNew
      ? [...members, cleaned]
      : members.map((m) => (m.id === cleaned.id ? cleaned : m));
    onChange(next);
    setEditing(null);
  };

  const handleDelete = (id: string) => {
    const msg =
      lang === 'de'
        ? 'Diesen Eintrag wirklich löschen?'
        : lang === 'ar'
        ? 'هل تريد حذف هذا السجل؟'
        : 'Bu yönetici kaydını silmek istediğinize emin misiniz?';
    if (!window.confirm(msg)) return;
    onChange(members.filter((m) => m.id !== id));
  };

  const groups: CommitteeGroup[] = groupOrder?.length
    ? groupOrder
    : ['board', 'audit', 'advisory', 'women_board', 'youth_board'];

  return (
    <div className="space-y-8">
      <div className="pb-4 border-b border-[#E2E5E9]">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#14181F]">
          {lang === 'de'
            ? 'Vereinsführung & Gremien'
            : lang === 'ar'
            ? 'إدارة الجمعية واللجان'
            : 'Dernek Yönetimi & Kurullar'}
        </h1>
        <p className="text-sm text-[#525B68] mt-1">
          {lang === 'de'
            ? 'Vorstand, Revisionsausschuss und Beirat — Aufgaben und Personen jederzeit bearbeitbar.'
            : lang === 'ar'
            ? 'مجلس الإدارة ولجنة الرقابة والمجلس الاستشاري مع إمكانية تعديل المهام والأسماء.'
            : 'Yönetim kurulu, denetleme kurulu ve danışma kurulu — tüm görev ve isimleri düzenleyebilirsiniz.'}
        </p>
      </div>

      {groups.map((grp) => {
        const meta = SECTION_META[grp];
        const Icon = meta.icon;
        const list = members.filter((m) => m.group === grp);

        return (
          <section
            key={grp}
            className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#E2E5E9] flex flex-wrap items-center justify-between gap-3 bg-[#F8F9FA]">
              <div className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-5 h-5 text-[#E3010B] shrink-0" />
                <div>
                  <h2 className="text-base font-bold text-[#14181F]">{meta.title[lang]}</h2>
                  <p className="text-xs text-[#525B68]">{meta.subtitle[lang]}</p>
                </div>
              </div>

              {canEdit && (
                <button
                  type="button"
                  onClick={() => openAdd(grp)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  {meta.addLabel[lang]}
                </button>
              )}
            </div>

            <div className="p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {list.map((person) => (
                <article
                  key={person.id}
                  className="border border-[#E2E5E9] rounded-xl p-4 bg-white hover:border-[#E3010B]/35 transition-colors flex flex-col justify-between gap-3"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {person.photoDataUrl ? (
                          <img
                            src={person.photoDataUrl}
                            alt={person.fullName || person.roleTitle}
                            className="w-20 h-20 rounded-xl object-cover object-top border border-[#E2E5E9] shrink-0"
                          />
                        ) : (
                          <div className="w-20 h-20 rounded-xl bg-[#FEF2F2] border border-[#E3010B]/20 flex items-center justify-center text-lg font-bold text-[#E3010B] shrink-0">
                            {person.fullName ? getInitials(person.fullName) : <Users className="w-7 h-7" />}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#E3010B] leading-snug">
                            {person.roleTitle}
                          </p>
                          <h3 className="text-sm font-semibold text-[#14181F] truncate mt-0.5">
                            {person.fullName ||
                              (lang === 'de'
                                ? 'Noch nicht eingetragen'
                                : lang === 'ar'
                                ? 'لم يُحدد الاسم بعد'
                                : 'İsim girilmedi')}
                          </h3>
                        </div>
                      </div>

                      {canEdit && (
                        <div className="inline-flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEdit(person)}
                            title={lang === 'de' ? 'Bearbeiten' : lang === 'ar' ? 'تعديل' : 'Düzenle'}
                            className="p-1.5 text-[#525B68] hover:text-[#14181F] hover:bg-[#F1F3F6] rounded-lg cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(person.id)}
                            title={lang === 'de' ? 'Löschen' : lang === 'ar' ? 'حذف' : 'Sil'}
                            className="p-1.5 text-[#E3010B] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {person.duties && (
                      <p className="text-xs text-[#525B68] leading-relaxed bg-[#F8F9FA] border border-[#E2E5E9] rounded-lg px-3 py-2">
                        {person.duties}
                      </p>
                    )}
                  </div>

                  {(person.phone || person.email) && (
                    <div className="pt-2 border-t border-[#E2E5E9] space-y-1 text-xs text-[#525B68]">
                      {person.phone && (
                        <div className="flex items-center gap-1.5 font-mono tabular-nums" dir="ltr">
                          <Phone className="w-3.5 h-3.5 text-[#E3010B] shrink-0" />
                          <a href={`tel:${person.phone.replace(/\s+/g, '')}`} className="hover:text-[#E3010B]">
                            {person.phone}
                          </a>
                        </div>
                      )}
                      {person.email && (
                        <div className="flex items-center gap-1.5 truncate" dir="ltr">
                          <Mail className="w-3.5 h-3.5 text-[#E3010B] shrink-0" />
                          <a href={`mailto:${person.email}`} className="hover:text-[#E3010B] truncate">
                            {person.email}
                          </a>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        );
      })}

      {/* Add / Edit Committee Member Modal with Sticky Bottom-Right Save Button */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-[#E2E5E9] rounded-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E5E9] shrink-0">
              <h2 className="text-base font-bold text-[#14181F]">
                {isNew
                  ? lang === 'de'
                    ? 'Neues Mitglied hinzufügen'
                    : lang === 'ar'
                    ? 'إضافة عضو جديد'
                    : 'Yeni Yönetici Ekle'
                  : lang === 'de'
                  ? 'Aufgabe & Daten bearbeiten'
                  : lang === 'ar'
                  ? 'تعديل المهمة والبيانات'
                  : 'Görev & Bilgileri Düzenle'}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="text-[#525B68] hover:text-[#14181F] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              id="committee-member-form"
              onSubmit={handleSave}
              className="p-6 space-y-4 flex-1 overflow-y-auto"
            >
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="w-28 h-28 rounded-xl bg-[#F8F9FA] border border-dashed border-[#BFC5CE] hover:border-[#E3010B] flex flex-col items-center justify-center overflow-hidden cursor-pointer shrink-0"
                >
                  {editing.photoDataUrl ? (
                    <img src={editing.photoDataUrl} alt="" className="w-full h-full object-cover object-top" />
                  ) : (
                    <Camera className="w-7 h-7 text-[#525B68]" />
                  )}
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="hidden"
                />
                <div className="flex-1 space-y-2">
                  <label className="block text-xs font-medium text-[#525B68]">
                    {lang === 'de' ? 'Kurul / Gremium' : lang === 'ar' ? 'اللجنة' : 'Kurul'}
                  </label>
                  <select
                    value={editing.group}
                    onChange={(e) =>
                      setEditing({ ...editing, group: e.target.value as CommitteeGroup })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                  >
                    <option value="board">{SECTION_META.board.title[lang]}</option>
                    <option value="audit">{SECTION_META.audit.title[lang]}</option>
                    <option value="advisory">{SECTION_META.advisory.title[lang]}</option>
                    <option value="women_board">{SECTION_META.women_board.title[lang]}</option>
                    <option value="youth_board">{SECTION_META.youth_board.title[lang]}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de' ? 'Amt / Aufgabe *' : lang === 'ar' ? 'المنصب / المهمة *' : 'Görev / Ünvan *'}
                </label>
                <input
                  type="text"
                  required
                  value={editing.roleTitle}
                  onChange={(e) => setEditing({ ...editing, roleTitle: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F] font-semibold"
                />
              </div>

              {sortedDirectory.length > 0 && (
                <div className="p-3 rounded-xl bg-[#F8F9FA] border border-[#E2E5E9]">
                  <label className="block text-xs font-semibold text-[#14181F] mb-1">
                    {lang === 'de'
                      ? 'Aus Mitgliederliste wählen (auto-ausfüllen)'
                      : lang === 'ar'
                      ? 'اختر من قائمة الأعضاء'
                      : 'Üye Listesinden Seç (Bilgileri otomatik doldur)'}
                  </label>
                  <select
                    value={selectedMemberId}
                    onChange={(e) => handlePickExistingMember(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                  >
                    <option value="">
                      {lang === 'de'
                        ? '— Mitglied auswählen (optional) —'
                        : lang === 'ar'
                        ? '— اختر عضواً —'
                        : '— Üye seçin (isteğe bağlı) —'}
                    </option>
                    {sortedDirectory.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.memberNo ? `[${m.memberNo}] ` : ''}
                        {m.fullName}
                        {m.monthlyFee ? ` (${m.monthlyFee}€)` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">
                    {lang === 'de' ? 'Vorname' : lang === 'ar' ? 'الاسم الأول' : 'Adı'}
                  </label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">
                    {lang === 'de' ? 'Nachname' : lang === 'ar' ? 'اسم العائلة' : 'Soyadı'}
                  </label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">
                    {lang === 'de' ? 'Telefon' : lang === 'ar' ? 'الهاتف' : 'Telefon'}
                  </label>
                  <input
                    type="tel"
                    value={editing.phone || ''}
                    onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F] font-mono"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">
                    {lang === 'de' ? 'E-Mail' : lang === 'ar' ? 'البريد الإلكتروني' : 'E-Posta'}
                  </label>
                  <input
                    type="email"
                    value={editing.email || ''}
                    onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                    dir="ltr"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {lang === 'de'
                    ? 'Aufgabenbeschreibung'
                    : lang === 'ar'
                    ? 'وصف المهام والمسؤوليات'
                    : 'Görev Tanımı'}
                </label>
                <textarea
                  rows={3}
                  value={editing.duties || ''}
                  onChange={(e) => setEditing({ ...editing, duties: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                />
              </div>
            </form>

            {/* Sticky Bottom-Right Save Button */}
            <div className="shrink-0 flex justify-end gap-2 px-6 py-3.5 border-t border-[#E2E5E9] bg-[#F8F9FA]">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 text-sm font-medium text-[#14181F] bg-white border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] cursor-pointer"
              >
                {lang === 'de' ? 'Abbrechen' : lang === 'ar' ? 'إلغاء' : 'İptal'}
              </button>
              <button
                type="submit"
                form="committee-member-form"
                className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl cursor-pointer"
              >
                {lang === 'de' ? 'Speichern' : lang === 'ar' ? 'حفظ' : 'Kaydet'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
