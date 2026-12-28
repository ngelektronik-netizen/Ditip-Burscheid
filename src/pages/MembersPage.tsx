import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Camera,
  Check,
  ChevronDown,
  FileSpreadsheet,
  FileText,
  Hash,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { ExcelImportModal, type ImportedMemberDraft } from '../components/ExcelImportModal';
import { getSubTabTextColor, SubTabPaletteButton } from '../components/SubTabPaletteButton';
import { YearSelector } from '../components/YearSelector';
import type { Translations } from '../i18n';
import {
  calculateAge,
  compressImageFileToDataUrl,
  countPaidMonths,
  formatCurrency,
  formatDateDisplay,
  formatMemberNo,
  getInitials,
  getNextMemberNumber,
  getTopMonthlyFees,
  inferMemberGenderFromNo,
  joinFullName,
  type MemberGender,
  splitFullName,
  todayIso,
} from '../lib/format';
import { DEFAULT_MEMBERS_SUB_ORDER, mergeOrderWithDefaults } from '../lib/order';
import { generateMembersListPdf, type MembersPdfMode } from '../lib/pdf';
import { DEFAULT_PUBLIC_CONFIG } from '../lib/seedData';
import {
  type CashTransaction,
  type Language,
  type Member,
  type MemberStatus,
  type MembersSubTab,
  type MemberYearPayment,
  MONTH_KEYS,
  type MonthKey,
  type PaymentMethod,
  type PrivateConfig,
  type PublicConfig,
} from '../types';
import { MemberProfilePage } from './MemberProfilePage';

interface MembersPageProps {
  t: Translations;
  lang: Language;
  year: number;
  years: number[];
  onChangeYear: (y: number) => void;
  onAddYear: (y: number) => void;
  members: Member[];
  memberPhotos: Record<string, string>;
  yearPayments: Record<string, MemberYearPayment>;
  transactions: CashTransaction[];
  onSaveMember: (
    data: Omit<Member, 'id' | 'sortKey' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    photoDataUrl: string | null | undefined,
    editId?: string,
  ) => Promise<boolean | void>;
  onBulkImportMembers: (rows: ImportedMemberDraft[]) => Promise<void>;
  onAssignMissingMemberIds: () => Promise<void>;
  onDeleteMember: (id: string) => Promise<void>;
  onToggleMonth: (member: Member, year: number, month: MonthKey) => Promise<void>;
  onSaveMemberMonths?: (
    member: Member,
    year: number,
    months: Partial<Record<MonthKey, boolean>>,
  ) => Promise<void>;
  onTogglePaymentMethod: (member: Member, method: PaymentMethod) => Promise<void>;
  onJumpToTaxPdf: (memberId: string) => void;
  canDeleteMembers?: boolean;
  canEditDues?: boolean;
  // Sub-tab integration for Profilim
  canViewList?: boolean;
  initialSubTab?: 'list' | 'profile';
  profileSubTabTrigger?: number;
  user?: User | null;
  ownMember?: Member | null;
  ownPhotoUrl?: string | null;
  onUpdateOwnPhoto?: (memberId: string | null, dataUrl: string | null) => Promise<void>;
  onOpenLogin?: () => void;
  subTabOrder?: MembersSubTab[];
  publicConfig?: PublicConfig;
  privateConfig?: PrivateConfig | null;
  subTabColors?: Record<string, string>;
  onChangeSubTabColor?: (key: string, color: string | null) => void;
  canUndoSubTabColor?: boolean;
  onUndoSubTabColor?: () => void;
  canEditColors?: boolean;
  isMemberReadOnly?: boolean;
  canManageSignature?: boolean;
}

const JOIN_YEARS = Array.from({ length: 57 }, (_, i) => 2030 - i); // 2030..1974

export function MembersPage({
  t,
  lang,
  year,
  years,
  onChangeYear,
  onAddYear,
  members,
  memberPhotos,
  yearPayments,
  transactions,
  onSaveMember,
  onBulkImportMembers,
  onAssignMissingMemberIds,
  onDeleteMember,
  onToggleMonth,
  onSaveMemberMonths,
  onTogglePaymentMethod,
  onJumpToTaxPdf,
  canDeleteMembers = true,
  canEditDues = true,
  canViewList = true,
  initialSubTab,
  profileSubTabTrigger,
  user = null,
  ownMember = null,
  ownPhotoUrl = null,
  onUpdateOwnPhoto,
  onOpenLogin,
  subTabOrder,
  publicConfig,
  privateConfig = null,
  subTabColors = {},
  onChangeSubTabColor,
  canUndoSubTabColor = false,
  onUndoSubTabColor,
  canEditColors = false,
  isMemberReadOnly = false,
  canManageSignature = false,
}: MembersPageProps) {
  const [subTab, setSubTab] = useState<'list' | 'profile'>(
    !canViewList ? 'profile' : initialSubTab || 'list',
  );
  const [printOpen, setPrintOpen] = useState(false);
  const printMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!printOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (printMenuRef.current && !printMenuRef.current.contains(e.target as Node)) {
        setPrintOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [printOpen]);

  const orderedSubTabs = useMemo(
    () => mergeOrderWithDefaults(subTabOrder, DEFAULT_MEMBERS_SUB_ORDER),
    [subTabOrder],
  );

  useEffect(() => {
    if (!canViewList) setSubTab('profile');
  }, [canViewList]);

  useEffect(() => {
    if (profileSubTabTrigger && initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [profileSubTabTrigger, initialSubTab]);

  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [categoryFilter, setCategoryFilter] = useState<
    'all' | 'male' | 'female' | 'child' | 'paid' | 'open'
  >('all');
  const [sortBy, setSortBy] = useState<'name' | 'nachname'>('name');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);

  // Form states
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [gender, setGender] = useState<MemberGender>('E');
  const [memberNo, setMemberNo] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [email, setEmail] = useState('');
  const [joinDate, setJoinDate] = useState(todayIso());
  const [status, setStatus] = useState<MemberStatus>('active');
  const [monthlyFee, setMonthlyFee] = useState('10');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [biography, setBiography] = useState('');
  const [photoDraft, setPhotoDraft] = useState<string | null | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [idError, setIdError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [assigningIds, setAssigningIds] = useState(false);

  // Draft state for Member Profile payment method & monthly dues (committed by OK, discarded by Abbrechen)
  const [draftPayMethod, setDraftPayMethod] = useState<PaymentMethod>('cash');
  const [draftMonths, setDraftMonths] = useState<Partial<Record<MonthKey, boolean>>>({});
  const [savingProfile, setSavingProfile] = useState(false);

  // In-app delete confirmation (avoids iframe-blocked window.confirm)
  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null);
  const [deletingMember, setDeletingMember] = useState(false);

  const topFeeOptions = useMemo(() => getTopMonthlyFees(members, 8), [members]);

  const missingIdCount = useMemo(
    () => members.filter((m) => !m.memberNo?.trim()).length,
    [members],
  );

  const sortedMembers = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr');
    return [...members]
      .filter((m) =>
        isMemberReadOnly || methodFilter === 'all' ? true : m.paymentMethod === methodFilter,
      )
      .filter((m) => {
        if (isMemberReadOnly || categoryFilter === 'all') return true;
        const g = inferMemberGenderFromNo(m.memberNo);
        const age = calculateAge(m.birthDate);
        const paidCnt = countPaidMonths(yearPayments[m.id]);
        if (categoryFilter === 'male') return g === 'E';
        if (categoryFilter === 'female') return g === 'K';
        if (categoryFilter === 'child') return g === 'C' || (age !== null && age < 18);
        if (categoryFilter === 'paid') return paidCnt > 0;
        if (categoryFilter === 'open') return paidCnt < 12;
        return true;
      })
      .filter((m) => {
        if (!q) return true;
        if (m.fullName.toLocaleLowerCase('tr').includes(q)) return true;
        if (isMemberReadOnly) return false;
        return (
          (m.phone || '').toLowerCase().includes(q) ||
          (m.memberNo || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'nachname' && !isMemberReadOnly) {
          const sa = splitFullName(a.fullName);
          const sb = splitFullName(b.fullName);
          const cmp = (sa.lastName || sa.firstName).localeCompare(
            sb.lastName || sb.firstName,
            'tr',
            { sensitivity: 'base' },
          );
          if (cmp !== 0) return cmp;
          return sa.firstName.localeCompare(sb.firstName, 'tr', { sensitivity: 'base' });
        }
        return a.fullName.localeCompare(b.fullName, 'tr', { sensitivity: 'base' });
      });
  }, [members, search, methodFilter, categoryFilter, sortBy, isMemberReadOnly, yearPayments]);

  const selectedMember = useMemo(
    () => members.find((m) => m.id === selectedMemberId) || null,
    [members, selectedMemberId],
  );

  // Initialize profile draft whenever a member modal opens or fiscal year switches
  useEffect(() => {
    if (!selectedMember) return;
    setDraftPayMethod(selectedMember.paymentMethod);
    setDraftMonths({ ...(yearPayments[selectedMember.id]?.months || {}) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMemberId, year]);

  const stats = useMemo(() => {
    let expected = 0;
    let collected = 0;
    let cashCount = 0;
    let bankCount = 0;
    for (const m of members) {
      if (m.paymentMethod === 'cash') cashCount += 1;
      else bankCount += 1;
      if (m.status !== 'inactive') {
        expected += (m.monthlyFee || 0) * 12;
      }
      const paidCnt = countPaidMonths(yearPayments[m.id]);
      collected += paidCnt * (m.monthlyFee || 0);
    }
    return { expected, collected, cashCount, bankCount };
  }, [members, yearPayments]);

  const selectedDonations = useMemo(() => {
    if (!selectedMember) return [];
    const nameKey = selectedMember.fullName.trim().toLowerCase();
    return transactions.filter(
      (tx) =>
        tx.type === 'income' &&
        tx.category === 'donation' &&
        tx.year === year &&
        (tx.memberId === selectedMember.id ||
          (tx.personName || '').trim().toLowerCase() === nameKey),
    );
  }, [selectedMember, transactions, year]);

  const ownDonations = useMemo(() => {
    if (!ownMember) return [];
    const nameKey = ownMember.fullName.trim().toLowerCase();
    return transactions.filter(
      (tx) =>
        tx.type === 'income' &&
        tx.category === 'donation' &&
        tx.year === year &&
        (tx.memberId === ownMember.id ||
          (tx.personName || '').trim().toLowerCase() === nameKey),
    );
  }, [ownMember, transactions, year]);

  const openNewForm = () => {
    setEditingMember(null);
    setFirstName('');
    setLastName('');
    setGender('E');
    setMemberNo(formatMemberNo(getNextMemberNumber(members, 'E'), 'E'));
    setPhone('');
    setAddress('');
    setBirthDate('');
    setEmail('');
    setJoinDate(todayIso());
    setStatus('active');
    setMonthlyFee('10');
    setPaymentMethod('cash');
    setBiography('');
    setPhotoDraft(null);
    setIdError(null);
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (m: Member) => {
    const inferred = inferMemberGenderFromNo(m.memberNo);
    const parts = splitFullName(m.fullName);
    setEditingMember(m);
    setFirstName(parts.firstName);
    setLastName(parts.lastName);
    setGender(inferred);
    setMemberNo(m.memberNo || formatMemberNo(getNextMemberNumber(members, inferred), inferred));
    setPhone(m.phone || '');
    setAddress(m.address || '');
    setBirthDate(m.birthDate || '');
    setEmail(m.email || '');
    setJoinDate(m.joinDate || '');
    setStatus(m.status);
    setMonthlyFee(String(m.monthlyFee >= 10 ? m.monthlyFee : 10));
    setPaymentMethod(m.paymentMethod);
    setBiography(m.biography || '');
    setPhotoDraft(memberPhotos[m.id] || null);
    setIdError(null);
    setFormError(null);
    setFormOpen(true);
  };

  const handleSelectGender = (nextGender: MemberGender) => {
    setGender(nextGender);
    if (!editingMember || !editingMember.memberNo?.trim() || inferMemberGenderFromNo(editingMember.memberNo) !== nextGender) {
      setMemberNo(formatMemberNo(getNextMemberNumber(members, nextGender), nextGender));
    } else if (editingMember?.memberNo) {
      setMemberNo(editingMember.memberNo);
    }
  };

  const handlePhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 260, 260, 0.78);
      setPhotoDraft(dataUrl);
    } catch {
      // Ignore corrupt image
    }
  };

  const submitMemberForm = async () => {
    if (submitting) return;
    setFormError(null);
    setIdError(null);

    if (!firstName.trim()) {
      setFormError(
        lang === 'de'
          ? 'Bitte geben Sie den Vornamen ein.'
          : lang === 'ar'
          ? 'يرجى إدخال الاسم الأول.'
          : 'Lütfen üyenin Adını girin.',
      );
      return;
    }
    if (!lastName.trim()) {
      setFormError(
        lang === 'de'
          ? 'Bitte geben Sie den Nachnamen ein.'
          : lang === 'ar'
          ? 'يرجى إدخال اسم العائلة.'
          : 'Lütfen üyenin Soyadını girin.',
      );
      return;
    }
    const trimmedEmail = email.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFormError(
        lang === 'de'
          ? 'Bitte geben Sie eine gültige E-Mail-Adresse ein.'
          : 'Lütfen geçerli bir e-posta adresi girin.',
      );
      return;
    }

    const combinedName = joinFullName(firstName, lastName);
    if (!combinedName) return;
    const normalizedNo = memberNo.trim().toUpperCase();
    if (normalizedNo) {
      const dup = members.find(
        (m) => m.id !== editingMember?.id && (m.memberNo || '').trim().toUpperCase() === normalizedNo,
      );
      if (dup) {
        setIdError(
          lang === 'de'
            ? `Die ID "${normalizedNo}" wird bereits von ${dup.fullName} verwendet. Bitte wählen Sie eine andere ID.`
            : lang === 'ar'
            ? `الرقم "${normalizedNo}" مستخدم بالفعل لعضو آخر.`
            : `"${normalizedNo}" numarası zaten ${dup.fullName} adlı üyede kayıtlı. Lütfen benzersiz bir ID girin.`,
        );
        return;
      }
    }

    const feeRaw = Number(String(monthlyFee).replace(',', '.'));
    if (monthlyFee.trim() !== '' && (!Number.isFinite(feeRaw) || feeRaw < 10)) {
      setFormError(
        lang === 'de'
          ? 'Der monatliche Beitrag muss mindestens 10 € betragen.'
          : 'Aylık aidat bedeli en az 10 € olmalıdır.',
      );
      return;
    }
    const feeNum = Number.isFinite(feeRaw) ? Math.max(10, Math.min(10000, feeRaw)) : 10;

    setSubmitting(true);
    try {
      const ok = await onSaveMember(
        {
          memberNo: normalizedNo,
          fullName: combinedName,
          phone: phone.trim(),
          address: address.trim(),
          birthDate: birthDate.trim(),
          email: trimmedEmail,
          joinDate: joinDate.trim(),
          status,
          monthlyFee: feeNum,
          paymentMethod,
          biography: biography.trim(),
          hasPhoto: Boolean(photoDraft),
        },
        photoDraft,
        editingMember?.id,
      );
      if (ok === false) {
        setFormError(
          lang === 'de'
            ? 'Mitglied konnte nicht gespeichert werden. Bitte prüfen Sie Ihre Berechtigung.'
            : 'Üye kaydedilemedi. Lütfen yönetici girişinizi ve bilgilerinizi kontrol edin.',
        );
        return;
      }
      setFormOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setFormError(
        lang === 'de'
          ? `Speicherfehler: ${msg.slice(0, 140)}`
          : `Kayıt hatası: ${msg.slice(0, 140)}`,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitMemberForm();
  };

  const statusLabel = (s: MemberStatus) => {
    switch (s) {
      case 'active': return t.statusActive;
      case 'family': return t.statusFamily;
      case 'honorary': return t.statusHonorary;
      case 'inactive': return t.statusInactive;
    }
  };

  const selectedPaidCount = selectedMember
    ? MONTH_KEYS.filter((mk) => Boolean(draftMonths[mk])).length
    : 0;
  const selectedYearTotal = selectedMember ? selectedPaidCount * (selectedMember.monthlyFee || 0) : 0;

  const hasProfileDraftChanges = useMemo(() => {
    if (!selectedMember) return false;
    if (draftPayMethod !== selectedMember.paymentMethod) return true;
    const savedMonths = yearPayments[selectedMember.id]?.months || {};
    return MONTH_KEYS.some((mk) => Boolean(draftMonths[mk]) !== Boolean(savedMonths[mk]));
  }, [selectedMember, draftPayMethod, draftMonths, yearPayments]);

  const handleCloseProfileModal = () => {
    setSelectedMemberId(null);
  };

  const handleSaveProfileDues = async () => {
    if (!selectedMember || savingProfile) return;
    if (!canEditDues) {
      setSelectedMemberId(null);
      return;
    }
    setSavingProfile(true);
    try {
      if (draftPayMethod !== selectedMember.paymentMethod) {
        await onTogglePaymentMethod(selectedMember, draftPayMethod);
      }
      const savedMonths = yearPayments[selectedMember.id]?.months || {};
      const changedKeys = MONTH_KEYS.filter(
        (mk) => Boolean(draftMonths[mk]) !== Boolean(savedMonths[mk]),
      );
      if (changedKeys.length > 0) {
        if (onSaveMemberMonths) {
          await onSaveMemberMonths(selectedMember, year, draftMonths);
        } else {
          for (const mk of changedKeys) {
            await onToggleMonth(selectedMember, year, mk);
          }
        }
      }
      setSelectedMemberId(null);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deletingMember) return;
    setDeletingMember(true);
    try {
      const id = deleteTarget.id;
      await onDeleteMember(id);
      if (selectedMemberId === id) setSelectedMemberId(null);
      if (editingMember?.id === id) setFormOpen(false);
      setDeleteTarget(null);
    } finally {
      setDeletingMember(false);
    }
  };

  const listColor = subTabColors['members:list'];
  const profileColor = subTabColors['members:profile'];
  const activeColor = subTab === 'list' ? listColor : profileColor;

  const handlePrintList = async (mode: MembersPdfMode) => {
    setPrintOpen(false);
    await generateMembersListPdf(
      members,
      year,
      yearPayments,
      mode,
      publicConfig || DEFAULT_PUBLIC_CONFIG,
      privateConfig,
    );
  };

  return (
    <div className="space-y-6">
      {/* Registerkarte Sub-Tabs: Üye Listesi | Profilim */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E5E9]">
        <div className="flex flex-wrap items-center gap-1.5">
          {orderedSubTabs.map((key) => {
            if (key === 'list' && !canViewList) return null;
            const isList = key === 'list';
            const color = isList ? listColor : profileColor;
            const active = subTab === key;
            const Icon = isList ? Users : UserCheck;
            const label = isList
              ? lang === 'de'
                ? 'Mitgliederliste'
                : lang === 'ar'
                ? 'قائمة الأعضاء'
                : 'Üye Listesi'
              : lang === 'de'
              ? 'Mein Profil'
              : lang === 'ar'
              ? 'ملفي الشخصي'
              : 'Profilim';
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSubTab(key)}
                style={
                  color
                    ? {
                        backgroundColor: color,
                        color: getSubTabTextColor(color),
                        borderColor: active ? '#E3010B' : 'rgba(0,0,0,0.12)',
                      }
                    : undefined
                }
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl border transition-all cursor-pointer ${
                  !color
                    ? active
                      ? 'bg-[#E3010B] text-white border-[#E3010B]'
                      : 'bg-white text-[#14181F] border-[#E2E5E9] hover:bg-[#F1F3F6]'
                    : active
                    ? 'ring-2 ring-[#E3010B]/40'
                    : 'opacity-85 hover:opacity-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            );
          })}
        </div>

        {canEditColors && onChangeSubTabColor && (
          <SubTabPaletteButton
            lang={lang}
            label={
              subTab === 'list'
                ? lang === 'de' ? 'Mitgliederliste' : 'Üye Listesi'
                : lang === 'de' ? 'Mein Profil' : 'Profilim'
            }
            value={activeColor}
            onChange={(hex) => onChangeSubTabColor(`members:${subTab}`, hex)}
            canUndo={canUndoSubTabColor}
            onUndo={onUndoSubTabColor}
          />
        )}
      </div>

      {subTab === 'profile' ? (
        <MemberProfilePage
          lang={lang}
          year={year}
          years={years}
          onChangeYear={onChangeYear}
          user={user}
          member={ownMember}
          photoDataUrl={ownPhotoUrl}
          yearPayment={ownMember ? yearPayments[ownMember.id] : undefined}
          donations={ownDonations}
          currentUserKey={user?.uid || user?.email || null}
          canManageSignature={canManageSignature}
          onUpdateOwnPhoto={onUpdateOwnPhoto || (async () => {})}
          onOpenLogin={onOpenLogin || (() => {})}
        />
      ) : (
      <>
      {/* Header */}
      <div className="space-y-3 pb-4 border-b border-[#E2E5E9]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#14181F]">
            {t.membersTitle}
          </h1>
          <p className="text-sm text-[#525B68] mt-1">
            {t.membersSubtitle} · {t.alphabeticalHint}
          </p>
        </div>

        {/* Actions + Dropdown Filters + Search (between ID-Düzenle and Excel Import) */}
        {!isMemberReadOnly && (
        <div className="flex flex-wrap items-center gap-2">
          <YearSelector
            lang={lang}
            year={year}
            years={years}
            onChangeYear={onChangeYear}
            onAddYear={onAddYear}
            ariaLabel={t.fiscalYearLabel}
          />
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {t.addMemberBtn}
          </button>
          {members.length > 0 && (
            <button
              type="button"
              disabled={assigningIds}
              onClick={async () => {
                setAssigningIds(true);
                try {
                  await onAssignMissingMemberIds();
                } finally {
                  setAssigningIds(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0B2D59] bg-white border border-[#0B2D59]/35 hover:bg-[#EFF6FF] rounded-xl transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <Hash className="w-3.5 h-3.5" />
              {missingIdCount > 0 ? `ID-Düzenle (${missingIdCount})` : 'ID-Düzenle'}
            </button>
          )}

          {/* Dropdowns & Search placed right before Excel Import */}
          <select
            aria-label={t.paymentMethodLabel}
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as 'all' | PaymentMethod)}
            className="px-3 py-2 text-xs font-semibold bg-white border border-[#E2E5E9] hover:border-[#14181F] rounded-xl text-[#14181F] cursor-pointer"
          >
            <option value="all">{t.allLabel}</option>
            <option value="cash">{t.payCash}</option>
            <option value="bank">{t.payBank}</option>
          </select>

          <select
            aria-label="Sortierung"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'name' | 'nachname')}
            className="px-3 py-2 text-xs font-semibold bg-white border border-[#E2E5E9] hover:border-[#14181F] rounded-xl text-[#14181F] cursor-pointer"
          >
            <option value="name">Name (A–Z)</option>
            <option value="nachname">Nachname (A–Z)</option>
          </select>

          <select
            aria-label="Filter"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(
                e.target.value as 'all' | 'male' | 'female' | 'child' | 'paid' | 'open',
              )
            }
            className="px-3 py-2 text-xs font-semibold bg-white border border-[#E2E5E9] hover:border-[#14181F] rounded-xl text-[#14181F] cursor-pointer"
          >
            <option value="all">{t.allLabel}</option>
            <option value="male">{lang === 'de' ? 'Männer (E)' : 'Erkek Üyeler (E)'}</option>
            <option value="female">{lang === 'de' ? 'Frauen (K)' : 'Kadın Üyeler (K)'}</option>
            <option value="child">{lang === 'de' ? 'Kinder (C)' : 'Çocuk Üyeler (C)'}</option>
            <option value="paid">Bezahlte Beitrag</option>
            <option value="open">Offene Beitrag</option>
          </select>

          <div className="relative min-w-[180px] flex-1 sm:flex-none sm:w-56">
            <Search className="w-3.5 h-3.5 text-[#525B68] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchMembersPlaceholder}
              className="w-full ps-8 pe-3 py-2 text-xs bg-white border border-[#E2E5E9] rounded-xl text-[#14181F]"
            />
          </div>

          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold text-[#15803D] bg-white border border-[#15803D]/40 hover:bg-[#F0FDF4] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {lang === 'de' ? 'Excel-Import' : lang === 'ar' ? 'استيراد Excel' : 'Excel Yükle'}
          </button>
          <div ref={printMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setPrintOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-[#14181F] bg-white border border-[#E2E5E9] hover:border-[#14181F] hover:bg-[#F8F9FA] rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-4 h-4 text-[#0B2D59]" />
              <span>Drucken</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-70" />
            </button>
            {printOpen && (
              <div className="absolute end-0 mt-1.5 w-56 bg-white border border-[#E2E5E9] rounded-xl shadow-lg py-1.5 z-40">
                {(
                  [
                    { mode: 'all', tr: 'Üye Listesi', de: 'Mitgliederliste (Gesamt)' },
                    { mode: 'cash', tr: 'Elden Aidat Listesi', de: 'Barzahler-Liste (Elden)' },
                    { mode: 'bank', tr: 'Banka Aidat Listesi', de: 'Überweisung-Liste (Bank)' },
                    { mode: 'male', tr: 'Erkek Üye Listesi (E)', de: 'Herren-Liste (E)' },
                    { mode: 'female', tr: 'Kadın Üye Listesi (K)', de: 'Damen-Liste (K)' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.mode}
                    type="button"
                    onClick={() => handlePrintList(item.mode)}
                    className="w-full px-3.5 py-2 text-start text-xs font-medium text-[#14181F] hover:bg-[#F1F3F6] flex items-center gap-2 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#E3010B] shrink-0" />
                    <span>{lang === 'de' ? item.de : item.tr}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        )}
      </div>

      {/* KPI Strip (hidden for read-only members) */}
      {!isMemberReadOnly && (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#E2E5E9] border border-[#E2E5E9]">
        <div className="bg-white p-3 sm:p-4 min-w-0">
          <p className="text-xs text-[#525B68] truncate">{t.totalMembersCount}</p>
          <p className="font-mono text-lg sm:text-2xl font-semibold text-[#14181F] mt-1 tabular-nums">
            {members.length}
          </p>
          <p className="text-[11px] sm:text-xs text-[#525B68] mt-1 tabular-nums truncate">
            {t.cashMembersLabel}: {stats.cashCount} · {t.bankMembersLabel}: {stats.bankCount}
          </p>
        </div>
        <div className="bg-white p-3 sm:p-4 min-w-0">
          <p className="text-xs text-[#525B68] truncate">{t.expectedYearlyLabel} ({year})</p>
          <p className="font-mono text-lg sm:text-2xl font-semibold text-[#14181F] mt-1 tabular-nums truncate">
            {formatCurrency(stats.expected, lang)}
          </p>
        </div>
        <div className="bg-white p-3 sm:p-4 min-w-0">
          <p className="text-xs text-[#525B68] truncate">{t.collectedYearlyLabel} ({year})</p>
          <p className="font-mono text-lg sm:text-2xl font-semibold text-[#15803D] mt-1 tabular-nums truncate">
            {formatCurrency(stats.collected, lang)}
          </p>
        </div>
        <div className="bg-white p-3 sm:p-4 min-w-0">
          <p className="text-xs text-[#525B68] truncate">{t.fiscalYearLabel}</p>
          <p className="font-mono text-lg sm:text-2xl font-semibold text-[#14181F] mt-1 tabular-nums">
            {year}
          </p>
          <p className="text-xs text-[#525B68] mt-1">
            {stats.expected > 0
              ? `${Math.round((stats.collected / stats.expected) * 100)}%`
              : '0%'}
          </p>
        </div>
      </div>
      )}

      {/* Read-only member privacy bar OR compact result count */}
      {isMemberReadOnly ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-[#525B68]">
            {lang === 'de'
              ? 'Aus Datenschutzgründen werden nur Vor- und Nachname angezeigt.'
              : 'Gizlilik nedeniyle diğer üyelerin yalnızca adı ve soyadı görüntülenir.'}
          </div>
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-[#525B68] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'de' ? 'Name suchen...' : 'İsim ara...'}
              className="w-full ps-9 pe-3 py-2 text-sm bg-white border border-[#E2E5E9] rounded-xl text-[#14181F]"
            />
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-end text-xs font-mono text-[#525B68] tabular-nums -mt-3">
          {sortedMembers.length} / {members.length}
        </div>
      )}

      {/* Alphabetical Member List */}
      <div className="w-full min-w-0 bg-white border border-[#E2E5E9] rounded-2xl overflow-x-auto">
        {sortedMembers.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-[#525B68]">{t.emptyMembers}</p>
            {!isMemberReadOnly && (
              <button
                type="button"
                onClick={openNewForm}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#14181F] hover:bg-[#E3010B] rounded-xl cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.addMemberBtn}
              </button>
            )}
          </div>
        ) : isMemberReadOnly ? (
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-[#F8F9FA] border-b border-[#E2E5E9] text-xs font-semibold text-[#525B68]">
                <th className="py-3 px-4 text-start">{lang === 'de' ? 'Vorname & Nachname' : 'Adı Soyadı'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E5E9]">
              {sortedMembers.map((m) => (
                <tr key={m.id}>
                  <td className="py-3 px-4 font-semibold text-[#14181F]">{m.fullName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-sm border-collapse min-w-[760px]">
            <thead>
              <tr className="bg-[#F8F9FA] border-b border-[#E2E5E9] text-xs font-semibold text-[#525B68]">
                <th className="py-3 px-3 text-start w-20">ID</th>
                <th className="py-3 px-4 text-start">{t.fullNameLabel}</th>
                <th className="py-3 px-3 text-start">{t.phoneLabel}</th>
                <th className="py-3 px-3 text-start">{t.paymentMethodLabel}</th>
                <th className="py-3 px-3 text-end">{t.monthlyFeeLabel}</th>
                <th className="py-3 px-3 text-center">
                  {t.monthsShort['01']}–{t.monthsShort['12']} ({year})
                </th>
                <th className="py-3 px-4 text-end">{t.yearlyPaidLabel}</th>
                <th className="py-3 px-3 text-end">{t.editBtn}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E5E9]">
              {sortedMembers.map((m) => {
                const photo = memberPhotos[m.id];
                const paidCnt = countPaidMonths(yearPayments[m.id]);
                const yearTotal = paidCnt * (m.monthlyFee || 0);
                return (
                  <tr key={m.id} className="hover:bg-[#F8F9FA] transition-colors">
                    <td className="py-3 px-3 font-mono text-xs font-semibold text-[#0B2D59] tabular-nums whitespace-nowrap">
                      {m.memberNo ? `#${m.memberNo}` : '—'}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => setSelectedMemberId(m.id)}
                        className="flex items-center gap-3 text-start group cursor-pointer"
                      >
                        {photo ? (
                          <img
                            src={photo}
                            alt={m.fullName}
                            className="w-9 h-9 rounded-lg object-cover border border-[#E2E5E9] shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-[#F1F3F6] border border-[#E2E5E9] flex items-center justify-center text-xs font-semibold text-[#525B68] shrink-0">
                            {getInitials(m.fullName)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-[#14181F] group-hover:text-[#E3010B] transition-colors truncate">
                            {m.fullName}
                          </div>
                          <div className="text-xs text-[#525B68] truncate">
                            {statusLabel(m.status)}
                            {m.joinDate ? ` · ${m.joinDate.slice(0, 4)}` : ''}
                          </div>
                        </div>
                      </button>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-[#525B68] tabular-nums" dir="ltr">
                      {m.phone || '—'}
                    </td>
                    <td className="py-3 px-3 text-xs text-[#14181F]">
                      {m.paymentMethod === 'cash' ? t.payCash : t.payBank}
                    </td>
                    <td className="py-3 px-3 text-end font-mono tabular-nums text-[#14181F]">
                      {formatCurrency(m.monthlyFee || 0, lang)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="font-mono text-xs tabular-nums text-[#14181F]">
                        {paidCnt}/12
                      </span>
                    </td>
                    <td className="py-3 px-4 text-end font-mono font-semibold tabular-nums text-[#15803D]">
                      {formatCurrency(yearTotal, lang)}
                    </td>
                    <td className="py-3 px-3 text-end">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedMemberId(m.id)}
                          title={t.memberProfileTitle}
                          className="p-1.5 text-[#525B68] hover:text-[#14181F] hover:bg-[#F1F3F6] cursor-pointer"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditForm(m)}
                          title={t.editMemberBtn}
                          className="p-1.5 text-[#525B68] hover:text-[#14181F] hover:bg-[#F1F3F6] cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        {canDeleteMembers && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(m)}
                            title={t.deleteBtn}
                            className="p-1.5 text-[#E3010B] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Member Profile & Biography Modal (opened by clicking member name) */}
      {selectedMember && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-[#E2E5E9] rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-b border-[#E2E5E9] shrink-0 bg-white">
              <h2 className="text-base font-semibold text-[#14181F]">{t.memberProfileTitle}</h2>
              <div className="flex flex-wrap items-center gap-2">
                {!isMemberReadOnly && (
                  <>
                    <button
                      type="button"
                      onClick={() => onJumpToTaxPdf(selectedMember.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#14181F] hover:bg-[#E3010B] rounded-lg cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {t.generateMemberPdfBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditForm(selectedMember)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#14181F] border border-[#E2E5E9] hover:bg-[#F1F3F6] rounded-lg cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      {t.editMemberBtn}
                    </button>
                  </>
                )}
                {canDeleteMembers && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(selectedMember)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#E3010B] border border-[#E3010B]/40 hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {lang === 'de' ? 'Löschen' : t.deleteBtn}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCloseProfileModal}
                  className="p-1 text-[#525B68] hover:text-[#14181F] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6 flex-1 overflow-y-auto">
              {/* Top left portrait + details */}
              <div className="flex flex-col sm:flex-row gap-6 items-start">
                <div className="shrink-0">
                  {memberPhotos[selectedMember.id] ? (
                    <img
                      src={memberPhotos[selectedMember.id]}
                      alt={selectedMember.fullName}
                      className="w-28 h-28 object-cover border border-[#E2E5E9]"
                    />
                  ) : (
                    <div className="w-28 h-28 bg-[#F1F3F6] border border-[#E2E5E9] flex items-center justify-center text-2xl font-semibold text-[#525B68]">
                      {getInitials(selectedMember.fullName)}
                    </div>
                  )}
                </div>

                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm w-full">
                  <div className="sm:col-span-2">
                    <h3 className="font-display text-2xl font-semibold text-[#14181F]">
                      {selectedMember.fullName}
                    </h3>
                    <p className="text-xs text-[#525B68]">
                      {selectedMember.memberNo ? `${t.memberNoLabel}: ${selectedMember.memberNo} · ` : ''}
                      {statusLabel(selectedMember.status)}
                      {selectedMember.joinDate
                        ? ` · ${t.joinDateLabel}: ${formatDateDisplay(selectedMember.joinDate, lang)}`
                        : ''}
                    </p>
                  </div>
                  <div>
                    <span className="block text-xs text-[#525B68]">{t.phoneLabel}</span>
                    <span className="font-mono text-[#14181F] tabular-nums" dir="ltr">
                      {selectedMember.phone || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-[#525B68]">{t.birthDateLabel}</span>
                    <span className="font-mono text-[#14181F] tabular-nums" dir="ltr">
                      {selectedMember.birthDate
                        ? formatDateDisplay(selectedMember.birthDate, lang)
                        : '—'}
                    </span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="block text-xs text-[#525B68]">{t.addressLabel}</span>
                    <span className="text-[#14181F]">{selectedMember.address || '—'}</span>
                  </div>
                  {selectedMember.biography && (
                    <div className="sm:col-span-2 pt-2 border-t border-[#E2E5E9]">
                      <span className="block text-xs text-[#525B68] mb-1">{t.biographyLabel}</span>
                      <p className="text-sm text-[#14181F] whitespace-pre-line leading-relaxed">
                        {selectedMember.biography}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Monthly Fee · Elden/Banka Toggle · Yearly Beitrag Gesamt */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-b border-[#E2E5E9] py-4 items-center">
                <div>
                  <span className="block text-xs text-[#525B68]">{t.monthlyFeeLabel}</span>
                  <span className="font-mono text-xl font-semibold text-[#14181F] tabular-nums">
                    {formatCurrency(selectedMember.monthlyFee || 0, lang)}
                  </span>
                </div>

                <div className="flex flex-col sm:items-center gap-1.5">
                  <span className="text-xs text-[#525B68]">{t.paymentMethodLabel}</span>
                  <div className="inline-flex border border-[#E2E5E9] bg-[#F1F3F6] p-0.5 rounded-xl">
                    <button
                      type="button"
                      disabled={!canEditDues}
                      onClick={() => setDraftPayMethod('cash')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors disabled:opacity-60 ${
                        draftPayMethod === 'cash'
                          ? 'bg-white text-[#14181F] shadow-xs'
                          : 'text-[#525B68]'
                      }`}
                    >
                      {t.payCash}
                    </button>
                    <button
                      type="button"
                      disabled={!canEditDues}
                      onClick={() => setDraftPayMethod('bank')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors disabled:opacity-60 ${
                        draftPayMethod === 'bank'
                          ? 'bg-white text-[#14181F] shadow-xs'
                          : 'text-[#525B68]'
                      }`}
                    >
                      {t.payBank}
                    </button>
                  </div>
                </div>

                <div className="sm:text-end">
                  <span className="block text-xs text-[#525B68]">
                    {t.yearlyPaidLabel} ({year})
                  </span>
                  <span className="font-mono text-xl font-semibold text-[#15803D] tabular-nums">
                    {formatCurrency(selectedYearTotal, lang)}
                  </span>
                </div>
              </div>

              {/* Jan - Dez Ja / Nein Matrix */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-semibold text-[#14181F]">
                      {t.janDecMatrixTitle} · {year}
                    </h4>
                    {hasProfileDraftChanges && (
                      <span className="px-2 py-0.5 text-[10px] font-semibold bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]/40 rounded">
                        {lang === 'de' ? 'Ungespeichert' : 'Kaydedilmedi'}
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-mono text-[#525B68] tabular-nums">
                    {selectedPaidCount} / 12
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                  {MONTH_KEYS.map((mk) => {
                    const paid = Boolean(draftMonths[mk]);
                    return (
                      <button
                        key={mk}
                        type="button"
                        disabled={!canEditDues}
                        onClick={() =>
                          setDraftMonths((prev) => ({
                            ...prev,
                            [mk]: !prev[mk],
                          }))
                        }
                        className={`p-3 border rounded-xl text-center transition-colors cursor-pointer disabled:opacity-70 ${
                          paid
                            ? 'bg-[#F0FDF4] border-[#15803D]/50 text-[#15803D]'
                            : 'bg-white border-[#E2E5E9] text-[#525B68] hover:border-[#E3010B]/50'
                        }`}
                      >
                        <div className="text-xs font-semibold">{t.monthsShort[mk]}</div>
                        <div className="mt-1 inline-flex items-center gap-1 text-xs font-medium">
                          {paid ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>{t.yesLabel}</span>
                            </>
                          ) : (
                            <span>{t.noLabel}</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Member Donations for selected year */}
              <div className="space-y-2 pt-3 border-t border-[#E2E5E9]">
                <h4 className="text-sm font-semibold text-[#14181F]">
                  {t.memberDonationsTitle} ({year})
                </h4>
                {selectedDonations.length === 0 ? (
                  <p className="text-xs text-[#525B68]">{t.noDonationsForMember}</p>
                ) : (
                  <div className="divide-y divide-[#E2E5E9] border border-[#E2E5E9]">
                    {selectedDonations.map((d) => (
                      <div key={d.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-mono text-[#525B68] tabular-nums">
                            {formatDateDisplay(d.date, lang)}
                          </span>
                          <span className="mx-2 text-[#E2E5E9]">·</span>
                          <span className="text-[#14181F]">{d.description || t.txCategories.donation}</span>
                          {d.notes && <span className="text-[#525B68]"> ({d.notes})</span>}
                        </div>
                        <span className="font-mono font-semibold text-[#15803D] tabular-nums">
                          {formatCurrency(d.amount, lang)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Sticky Footer: Abbrechen (left) & OK (right) */}
            <div className="shrink-0 flex items-center justify-between gap-2 px-6 py-3.5 border-t border-[#E2E5E9] bg-[#F8F9FA]">
              <button
                type="button"
                onClick={handleCloseProfileModal}
                disabled={savingProfile}
                className="px-4 py-2 text-sm font-medium text-[#14181F] bg-white border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] disabled:opacity-60 cursor-pointer"
              >
                Abbrechen
              </button>
              <button
                type="button"
                onClick={handleSaveProfileDues}
                disabled={savingProfile}
                className="px-6 py-2 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl disabled:opacity-60 cursor-pointer"
              >
                {savingProfile ? t.savingBtn : 'OK'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Member Modal with Sticky Bottom-Right Save (Speichern) Button */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-[#E2E5E9] rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E5E9] shrink-0 bg-white">
              <h2 className="text-base font-semibold text-[#14181F]">
                {editingMember ? t.editMemberBtn : t.addMemberBtn}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="text-[#525B68] hover:text-[#14181F] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              id="member-edit-form"
              noValidate
              onSubmit={handleSubmit}
              className="p-6 space-y-5 flex-1 overflow-y-auto"
            >
              {(idError || formError) && (
                <div className="rounded-xl bg-[#FEF2F2] border border-[#E3010B]/40 px-4 py-2.5 text-xs font-medium text-[#B80009]">
                  {idError || formError}
                </div>
              )}
              {/* Top-left Profile Photo + core identity */}
              <div className="flex flex-col sm:flex-row gap-5 items-start">
                <div className="space-y-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="w-28 h-28 bg-[#F8F9FA] border border-dashed border-[#BFC5CE] hover:border-[#E3010B] flex flex-col items-center justify-center overflow-hidden cursor-pointer relative group"
                  >
                    {photoDraft ? (
                      <img src={photoDraft} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <>
                        <Camera className="w-6 h-6 text-[#525B68]" />
                        <span className="text-[11px] text-[#525B68] mt-1 text-center px-1">
                          {t.uploadPhotoBtn}
                        </span>
                      </>
                    )}
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoFile}
                    className="hidden"
                  />
                  {photoDraft && (
                    <button
                      type="button"
                      onClick={() => setPhotoDraft(null)}
                      className="text-xs text-[#E3010B] hover:underline cursor-pointer block"
                    >
                      {t.removePhotoBtn}
                    </button>
                  )}
                </div>

                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
                  <div>
                    <label className="block text-xs font-medium text-[#525B68] mb-1">
                      {lang === 'de' ? 'Vorname' : lang === 'ar' ? 'الاسم الأول' : 'Adı'} *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={70}
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#525B68] mb-1">
                      {lang === 'de' ? 'Nachname' : lang === 'ar' ? 'اسم العائلة' : 'Soyadı'} *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={70}
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#525B68] mb-1">
                      {t.phoneLabel}
                    </label>
                    <input
                      type="tel"
                      maxLength={60}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#E2E5E9] bg-white text-[#14181F] font-mono"
                      dir="ltr"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#525B68] mb-1">
                      {t.birthDateLabel}
                    </label>
                    <input
                      type="date"
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-[#E2E5E9] bg-white text-[#14181F] tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {t.addressLabel}
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] bg-white text-[#14181F]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <span className="block text-xs font-medium text-[#525B68] mb-1">
                    {lang === 'de' ? 'Geschlecht (ID)' : lang === 'ar' ? 'الجنس (الرقم)' : 'Cinsiyet (ID)'}
                  </span>
                  <div className="grid grid-cols-3 border border-[#E2E5E9] rounded-xl bg-[#F1F3F6] p-0.5">
                    <button
                      type="button"
                      onClick={() => handleSelectGender('E')}
                      className={`py-2 text-[11px] font-semibold rounded-lg cursor-pointer transition-colors ${
                        gender === 'E'
                          ? 'bg-[#0B2D59] text-white shadow-xs'
                          : 'text-[#525B68] hover:text-[#14181F]'
                      }`}
                    >
                      {lang === 'de' ? 'E' : lang === 'ar' ? 'E' : 'Erkek'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectGender('K')}
                      className={`py-2 text-[11px] font-semibold rounded-lg cursor-pointer transition-colors ${
                        gender === 'K'
                          ? 'bg-[#E3010B] text-white shadow-xs'
                          : 'text-[#525B68] hover:text-[#14181F]'
                      }`}
                    >
                      {lang === 'de' ? 'K' : lang === 'ar' ? 'K' : 'Kadın'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectGender('C')}
                      className={`py-2 text-[11px] font-semibold rounded-lg cursor-pointer transition-colors ${
                        gender === 'C'
                          ? 'bg-[#15803D] text-white shadow-xs'
                          : 'text-[#525B68] hover:text-[#14181F]'
                      }`}
                    >
                      {lang === 'de' ? 'C' : lang === 'ar' ? 'C' : 'Çocuk'}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">
                    {t.memberNoLabel}{' '}
                    <span className="text-[11px] font-normal text-[#0B2D59]">
                      ({lang === 'de' ? 'auto' : lang === 'ar' ? 'تلقائي' : 'otomatik'})
                    </span>
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={memberNo}
                    onChange={(e) => setMemberNo(e.target.value)}
                    placeholder={formatMemberNo(getNextMemberNumber(members, gender), gender)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-[#F8F9FA] text-[#0B2D59] font-semibold font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">
                    {t.emailLabel}
                  </label>
                  <input
                    type="email"
                    maxLength={160}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">
                    {t.statusLabel}
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as MemberStatus)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F]"
                  >
                    <option value="active">{t.statusActive}</option>
                    <option value="family">{t.statusFamily}</option>
                    <option value="honorary">{t.statusHonorary}</option>
                    <option value="inactive">{t.statusInactive}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">
                  {t.biographyLabel}
                </label>
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={biography}
                  onChange={(e) => setBiography(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] bg-white text-[#14181F]"
                />
              </div>

              {/* Bottom row: Monthly Fee, Payment Toggle, Join Year + Exact Join Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-[#E2E5E9] items-end">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[#525B68]">
                    {t.monthlyFeeLabel} (€ · min. 10€)
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      aria-label="Hızlı aidat seçimi"
                      value={topFeeOptions.includes(Number(monthlyFee)) ? String(Number(monthlyFee)) : ''}
                      onChange={(e) => {
                        if (e.target.value) setMonthlyFee(e.target.value);
                      }}
                      className="w-full px-2 py-2 text-xs border border-[#E2E5E9] rounded-xl bg-[#F8F9FA] text-[#14181F] font-mono tabular-nums"
                    >
                      <option value="">
                        {lang === 'de' ? 'Wahl' : lang === 'ar' ? 'اختيار' : 'Seç'}
                      </option>
                      {topFeeOptions.map((fee) => (
                        <option key={fee} value={String(fee)}>
                          {fee} €
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="10"
                      max="10000"
                      step="0.01"
                      value={monthlyFee}
                      onChange={(e) => setMonthlyFee(e.target.value)}
                      className="w-full px-2.5 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F] font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#525B68] mb-1">
                    {t.paymentMethodLabel}
                  </span>
                  <div className="grid grid-cols-2 border border-[#E2E5E9] rounded-xl bg-[#F1F3F6] p-0.5">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cash')}
                      className={`py-2 text-xs font-semibold rounded-lg cursor-pointer ${
                        paymentMethod === 'cash' ? 'bg-white text-[#14181F] shadow-xs' : 'text-[#525B68]'
                      }`}
                    >
                      {t.payCash}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('bank')}
                      className={`py-2 text-xs font-semibold rounded-lg cursor-pointer ${
                        paymentMethod === 'bank' ? 'bg-white text-[#14181F] shadow-xs' : 'text-[#525B68]'
                      }`}
                    >
                      {t.payBank}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">
                    {t.joinYearLabel}
                  </label>
                  <select
                    value={joinDate ? joinDate.slice(0, 4) : ''}
                    onChange={(e) => {
                      const y = e.target.value;
                      if (!y) setJoinDate('');
                      else setJoinDate(`${y}-${joinDate.slice(5, 10) || '01-01'}`);
                    }}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F] font-mono tabular-nums"
                  >
                    <option value="">—</option>
                    {JOIN_YEARS.map((y) => (
                      <option key={y} value={String(y)}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">
                    {t.joinDateLabel}
                  </label>
                  <input
                    type="date"
                    value={joinDate}
                    onChange={(e) => setJoinDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl bg-white text-[#14181F] tabular-nums"
                  />
                </div>
              </div>

            </form>

            {/* Always-visible Sticky Footer with Löschen (left, when editing) + Abbrechen / Speichern (right) */}
            <div className="shrink-0 flex items-center justify-between gap-2 px-6 py-3.5 border-t border-[#E2E5E9] bg-[#F8F9FA]">
              <div>
                {editingMember && canDeleteMembers && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(editingMember)}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-[#E3010B] bg-white border border-[#E3010B]/40 hover:bg-[#FEF2F2] rounded-xl disabled:opacity-60 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>{lang === 'de' ? 'Löschen' : t.deleteBtn}</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#14181F] bg-white border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] cursor-pointer"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="button"
                  onClick={submitMemberForm}
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? t.savingBtn : t.saveBtn}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* In-App Delete Member Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E5E9] rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E5E9]">
              <h3 className="text-base font-semibold text-[#14181F]">
                {lang === 'de' ? 'Mitglied löschen' : 'Üyeyi Sil'}
              </h3>
            </div>
            <div className="p-6 text-sm text-[#374151] space-y-2">
              <p>
                {lang === 'de'
                  ? `Möchten Sie das Mitglied "${deleteTarget.fullName}" wirklich unwiderruflich löschen?`
                  : `"${deleteTarget.fullName}" adlı üyeyi kalıcı olarak silmek istediğinize emin misiniz?`}
              </p>
              <p className="text-xs text-[#525B68]">
                {lang === 'de'
                  ? 'Diese Aktion entfernt den Mitgliedseintrag und das zugehörige Profilfoto.'
                  : 'Bu işlem üye kaydını ve profil fotoğrafını listeden kaldırır.'}
              </p>
            </div>
            <div className="flex items-center justify-between gap-2 px-6 py-3.5 border-t border-[#E2E5E9] bg-[#F8F9FA]">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deletingMember}
                className="px-4 py-2 text-sm font-medium text-[#14181F] bg-white border border-[#E2E5E9] rounded-xl hover:bg-[#F1F3F6] cursor-pointer"
              >
                Abbrechen
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deletingMember}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl disabled:opacity-60 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{deletingMember ? '...' : lang === 'de' ? 'Löschen' : 'Evet, Sil'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Excel Bulk Member Import Modal */}
      {importOpen && (
        <ExcelImportModal
          lang={lang}
          existingNames={new Set(members.map((m) => m.fullName.trim().toLocaleLowerCase('tr')))}
          onImport={onBulkImportMembers}
          onClose={() => setImportOpen(false)}
        />
      )}
      </>
      )}
    </div>
  );
}
