import { useState } from 'react';
import {
  Check,
  KeyRound,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  AccessRequest,
  AdminUserRecord,
  CustomUserPermission,
  Language,
  PagePermissionMap,
  PermissionPage,
} from '../types';

interface AccessControlPageProps {
  lang: Language;
  requests: AccessRequest[];
  admins: AdminUserRecord[];
  customPermissions: Record<string, CustomUserPermission>;
  onSaveCustomPermission: (email: string, next: CustomUserPermission) => void;
  onDeleteCustomPermission: (email: string) => void;
  onApproveRequest: (
    req: AccessRequest,
    allowedPages: PermissionPage[],
    permMatrix: PagePermissionMap,
    canApproveLogins: boolean,
    grantedRole?: 'member' | 'manager' | 'treasurer' | 'admin',
  ) => Promise<void>;
  onRejectRequest: (req: AccessRequest) => Promise<void>;
  onDeleteRequest: (uid: string) => Promise<void>;
  onSaveStaffAdmin: (
    uid: string,
    email: string,
    displayName: string,
    role: AdminUserRecord['role'],
  ) => Promise<void>;
  onDeleteStaffAdmin: (uid: string) => Promise<void>;
}

const PAGES: Array<{ key: PermissionPage; label: Record<Language, string> }> = [
  { key: 'home', label: { tr: 'Anasayfa', de: 'Startseite', ar: 'الرئيسية' } },
  { key: 'board', label: { tr: 'Dijital Pano', de: 'Pinnwand', ar: 'الإعلانات' } },
  { key: 'qibla', label: { tr: 'Kıble', de: 'Qibla', ar: 'القبلة' } },
  { key: 'vorstand', label: { tr: 'Yönetim', de: 'Vorstand', ar: 'الإدارة' } },
  { key: 'gallery', label: { tr: 'Resim Galerisi', de: 'Galerie', ar: 'المعرض' } },
  { key: 'members', label: { tr: 'Üyeler', de: 'Mitglieder', ar: 'الأعضاء' } },
  { key: 'kasse', label: { tr: 'Kasa', de: 'Kasse', ar: 'الصندوق' } },
  { key: 'reports', label: { tr: 'Mali Raporlar', de: 'Finanzamt', ar: 'الضرائب' } },
  { key: 'association', label: { tr: 'Dernek', de: 'Verein', ar: 'الجمعية' } },
  { key: 'profile', label: { tr: 'Profilim', de: 'Mein Profil', ar: 'ملفي' } },
];

export function AccessControlPage({
  lang,
  requests,
  admins,
  customPermissions,
  onSaveCustomPermission,
  onDeleteCustomPermission,
  onApproveRequest,
  onRejectRequest,
  onDeleteRequest,
  onSaveStaffAdmin,
  onDeleteStaffAdmin,
}: AccessControlPageProps) {
  const [matrixDrafts, setMatrixDrafts] = useState<Record<string, PagePermissionMap>>({});
  const [approverDrafts, setApproverDrafts] = useState<Record<string, boolean>>({});
  const [roleDrafts, setRoleDrafts] = useState<Record<string, 'member' | 'manager' | 'treasurer' | 'admin'>>({});

  const getReqRole = (req: AccessRequest): 'member' | 'manager' | 'treasurer' | 'admin' => {
    if (roleDrafts[req.uid]) return roleDrafts[req.uid];
    const r = (req.requestedRole || 'member').toLowerCase();
    if (r === 'manager' || r === 'board') return 'manager';
    if (r === 'treasurer' || r === 'kassa') return 'treasurer';
    if (r === 'admin') return 'admin';
    return 'member';
  };

  // Custom email permission form (also used to designate approvers!)
  const [customEmail, setCustomEmail] = useState('');
  const [customName, setCustomName] = useState('');
  const [customCanApprove, setCustomCanApprove] = useState(true);

  // Staff form
  const [staffUid, setStaffUid] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<AdminUserRecord['role']>('manager');

  const getReqMatrix = (req: AccessRequest): PagePermissionMap => {
    const emailKey = req.email.trim().toLowerCase();
    if (matrixDrafts[req.uid]) return matrixDrafts[req.uid];
    if (customPermissions[emailKey]?.pages) return customPermissions[emailKey].pages;
    const base: PagePermissionMap = {};
    const initialList: PermissionPage[] =
      req.allowedPages?.length > 0
        ? req.allowedPages
        : req.requestedPages?.length
        ? req.requestedPages
        : ['board', 'qibla', 'profile'];
    for (const p of initialList) {
      base[p] = { view: true, edit: p === 'profile' };
    }
    return base;
  };

  const getReqApproverFlag = (req: AccessRequest): boolean => {
    if (req.uid in approverDrafts) return approverDrafts[req.uid];
    const emailKey = req.email.trim().toLowerCase();
    return Boolean(customPermissions[emailKey]?.canApproveLogins);
  };

  const toggleReqPerm = (
    req: AccessRequest,
    page: PermissionPage,
    field: 'view' | 'edit',
  ) => {
    const cur = getReqMatrix(req);
    const prev = cur[page] || { view: false, edit: false };
    const nextVal = !prev[field];
    const updated = {
      view: field === 'edit' && nextVal ? true : field === 'view' ? nextVal : prev.view,
      edit: field === 'view' && !nextVal ? false : field === 'edit' ? nextVal : prev.edit,
    };
    setMatrixDrafts((m) => ({
      ...m,
      [req.uid]: { ...cur, [page]: updated },
    }));
  };

  const handleAddCustomEmail = (e: React.FormEvent) => {
    e.preventDefault();
    const key = customEmail.trim().toLowerCase();
    if (!key) return;
    const existing = customPermissions[key];
    onSaveCustomPermission(key, {
      email: key,
      displayName: customName.trim() || existing?.displayName || key,
      canApproveLogins: customCanApprove,
      pages: existing?.pages || {
        home: { view: true, edit: false },
        board: { view: true, edit: customCanApprove },
        qibla: { view: true, edit: false },
        vorstand: { view: true, edit: false },
        gallery: { view: true, edit: false },
        profile: { view: true, edit: true },
      },
      updatedAt: new Date().toISOString(),
    });
    setCustomEmail('');
    setCustomName('');
  };

  const handleToggleSavedPerm = (
    emailKey: string,
    page: PermissionPage,
    field: 'view' | 'edit',
  ) => {
    const rec = customPermissions[emailKey];
    if (!rec) return;
    const prev = rec.pages[page] || { view: false, edit: false };
    const nextVal = !prev[field];
    const updated = {
      view: field === 'edit' && nextVal ? true : field === 'view' ? nextVal : prev.view,
      edit: field === 'view' && !nextVal ? false : field === 'edit' ? nextVal : prev.edit,
    };
    onSaveCustomPermission(emailKey, {
      ...rec,
      pages: { ...rec.pages, [page]: updated },
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffUid.trim() || !staffEmail.trim() || !staffName.trim()) return;
    await onSaveStaffAdmin(staffUid.trim(), staffEmail.trim(), staffName.trim(), staffRole);
    setStaffUid('');
    setStaffEmail('');
    setStaffName('');
  };

  const savedPermList = Object.values(customPermissions).sort((a, b) =>
    a.email.localeCompare(b.email),
  );

  return (
    <div className="space-y-8">
      <div className="pb-4 border-b border-[#E2E5E9]">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#14181F]">
          {lang === 'de'
            ? 'Rollen, Berechtigungen & Freigaben'
            : lang === 'ar'
            ? 'الصلاحيات التفصيلية وموافقات الأعضاء'
            : 'Roller, Detaylı İzinler & Giriş Onayları'}
        </h1>
        <p className="text-sm text-[#525B68] mt-1">
          {lang === 'de'
            ? 'Bestimmen Sie für jedes Mitglied exakt, welche Seiten es sehen und bearbeiten darf sowie wer Anfragen freigeben kann.'
            : lang === 'ar'
            ? 'حدد لكل عضو الصفحات التي يمكنه مشاهدتها أو تعديلها ومن يحق له الموافقة على الطلبات.'
            : 'Her üyenin hangi sayfalarda görüntüleme ve düzenleme yapabileceğini ve giriş onaylarını sizinle birlikte kimlerin verebileceğini belirleyin.'}
        </p>
      </div>

      {/* Pending & Approved Member Access Requests */}
      <section className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E5E9] flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#14181F]">
            {lang === 'de'
              ? 'Mitglieder-Zugangsanfragen'
              : lang === 'ar'
              ? 'طلبات دخول الأعضاء'
              : 'Üye Giriş Talepleri'}
          </h2>
          <span className="font-mono text-xs text-[#525B68] tabular-nums">
            {requests.filter((r) => r.status === 'pending').length} / {requests.length}
          </span>
        </div>

        {requests.length === 0 ? (
          <p className="p-8 text-sm text-[#525B68] text-center">
            {lang === 'de'
              ? 'Keine offenen Zugangsanfragen vorhanden.'
              : lang === 'ar'
              ? 'لا توجد طلبات حالياً.'
              : 'Henüz bekleyen veya onaylanmış üye giriş talebi yok.'}
          </p>
        ) : (
          <div className="divide-y divide-[#E2E5E9]">
            {requests.map((req) => {
              const matrix = getReqMatrix(req);
              const canApproveFlag = getReqApproverFlag(req);
              const selectedGrantRole = getReqRole(req);
              const allowedPages = PAGES.map((p) => p.key).filter((k) => matrix[k]?.view);

              return (
                <div key={req.uid} className="p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#14181F]">{req.displayName}</span>
                        {req.username && (
                          <span className="text-xs font-mono font-semibold text-[#525B68]">@{req.username}</span>
                        )}
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#F1F3F6] text-[#14181F] border border-[#E2E5E9]">
                          {req.requestedRole === 'manager' || req.requestedRole === 'board'
                            ? lang === 'de' ? 'Vorstand' : 'Yönetici'
                            : req.requestedRole === 'treasurer' || req.requestedRole === 'kassa'
                            ? lang === 'de' ? 'Kassenwart' : 'Kasa'
                            : req.requestedRole === 'admin'
                            ? 'Admin'
                            : lang === 'de' ? 'Mitglied' : 'Üye'}
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            req.status === 'approved'
                              ? 'text-[#15803D]'
                              : req.status === 'rejected'
                              ? 'text-[#B91C1C]'
                              : 'text-[#B45309]'
                          }`}
                        >
                          · {req.status === 'approved' ? (lang === 'de' ? 'Freigegeben' : 'Onaylı') : req.status === 'rejected' ? (lang === 'de' ? 'Abgelehnt' : 'Reddedildi') : (lang === 'de' ? 'Wartend' : 'Onay Bekliyor')}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-[#525B68]" dir="ltr">{req.email}</p>
                      {req.note && <p className="text-xs text-[#525B68] mt-1">{req.note}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <select
                        value={selectedGrantRole}
                        onChange={(e) =>
                          setRoleDrafts((prev) => ({
                            ...prev,
                            [req.uid]: e.target.value as 'member' | 'manager' | 'treasurer' | 'admin',
                          }))
                        }
                        className="px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-[#E2E5E9] bg-white cursor-pointer"
                      >
                        <option value="member">{lang === 'de' ? 'Mitglied' : lang === 'ar' ? 'عضو' : 'Üye'}</option>
                        <option value="manager">{lang === 'de' ? 'Vorstand' : lang === 'ar' ? 'إداري' : 'Yönetici'}</option>
                        <option value="treasurer">{lang === 'de' ? 'Kassenwart' : lang === 'ar' ? 'الصندوق' : 'Kasa'}</option>
                        <option value="admin">Admin</option>
                      </select>
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-xl border border-[#E2E5E9] bg-[#F8F9FA] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={canApproveFlag}
                          onChange={(e) =>
                            setApproverDrafts((prev) => ({ ...prev, [req.uid]: e.target.checked }))
                          }
                          className="accent-[#E3010B]"
                        />
                        <span>
                          {lang === 'de' ? 'Darf Anfragen freigeben' : lang === 'ar' ? 'يحق له الموافقة' : 'Giriş Onayı Verebilir'}
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => onApproveRequest(req, allowedPages, matrix, canApproveFlag, selectedGrantRole)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {lang === 'de' ? 'Freigeben' : lang === 'ar' ? 'موافقة' : 'Onayla'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectRequest(req)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#B91C1C] bg-[#FDF2F2] border border-[#E3010B]/30 rounded-xl cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        {lang === 'de' ? 'Ablehnen' : lang === 'ar' ? 'رفض' : 'Reddet'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRequest(req.uid)}
                        className="p-1.5 text-[#E3010B] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Per-page View + Edit permission grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                    {PAGES.map((p) => {
                      const state = matrix[p.key] || { view: false, edit: false };
                      return (
                        <div
                          key={p.key}
                          className={`p-2.5 rounded-xl border text-xs space-y-1.5 ${
                            state.edit
                              ? 'bg-[#FEF2F2] border-[#E3010B]/40'
                              : state.view
                              ? 'bg-[#F0FDF4] border-[#15803D]/35'
                              : 'bg-[#F8F9FA] border-[#E2E5E9]'
                          }`}
                        >
                          <p className="font-semibold text-[#14181F] truncate">{p.label[lang]}</p>
                          <div className="flex items-center gap-3 text-[11px]">
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={state.view}
                                onChange={() => toggleReqPerm(req, p.key, 'view')}
                                className="accent-[#15803D]"
                              />
                              <span>{lang === 'de' ? 'Lesen' : lang === 'ar' ? 'عرض' : 'Gör'}</span>
                            </label>
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={state.edit}
                                onChange={() => toggleReqPerm(req, p.key, 'edit')}
                                className="accent-[#E3010B]"
                              />
                              <span>{lang === 'de' ? 'Ändern' : lang === 'ar' ? 'تعديل' : 'Düzenle'}</span>
                            </label>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Designated Approvers & Custom Per-User Page Permissions */}
      <section className="bg-white border border-[#E2E5E9] rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2 pb-3 border-b border-[#E2E5E9]">
          <KeyRound className="w-4 h-4 text-[#E3010B]" />
          <h2 className="text-base font-semibold text-[#14181F]">
            {lang === 'de'
              ? 'Freigabe-Berechtigte & Individuelle Seitenrechte'
              : lang === 'ar'
              ? 'المخولون بالموافقة والصلاحيات الفردية'
              : 'Onay Yetkilileri & Üye Bazlı Düzenleme İzinleri'}
          </h2>
        </div>

        <form onSubmit={handleAddCustomEmail} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <input
            type="email"
            required
            placeholder="E-Mail"
            value={customEmail}
            onChange={(e) => setCustomEmail(e.target.value)}
            dir="ltr"
            className="px-3 py-2 text-xs rounded-xl border border-[#E2E5E9]"
          />
          <input
            type="text"
            placeholder={lang === 'de' ? 'Name (optional)' : lang === 'ar' ? 'الاسم (اختياري)' : 'Adı Soyadı (isteğe bağlı)'}
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-[#E2E5E9]"
          />
          <label className="inline-flex items-center gap-2 px-3 py-2 text-xs rounded-xl border border-[#E2E5E9] bg-[#F8F9FA] cursor-pointer">
            <input
              type="checkbox"
              checked={customCanApprove}
              onChange={(e) => setCustomCanApprove(e.target.checked)}
              className="accent-[#E3010B]"
            />
            <span>{lang === 'de' ? 'Login-Onay Yetkilisi' : lang === 'ar' ? 'مخول بالموافقة' : 'Giriş talebi onaylayabilir'}</span>
          </label>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl cursor-pointer"
          >
            <UserCheck className="w-3.5 h-3.5" />
            {lang === 'de' ? 'Hinzufügen' : lang === 'ar' ? 'إضافة' : 'Kişi Ekle'}
          </button>
        </form>

        {savedPermList.length > 0 && (
          <div className="space-y-3">
            {savedPermList.map((rec) => (
              <div key={rec.email} className="border border-[#E2E5E9] rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#14181F]">
                      {rec.displayName || rec.email}{' '}
                      <span className="font-mono text-xs font-normal text-[#525B68]" dir="ltr">
                        ({rec.email})
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14181F] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rec.canApproveLogins}
                        onChange={(e) =>
                          onSaveCustomPermission(rec.email, {
                            ...rec,
                            canApproveLogins: e.target.checked,
                            updatedAt: new Date().toISOString(),
                          })
                        }
                        className="accent-[#E3010B]"
                      />
                      <span>{lang === 'de' ? 'Onay Yetkilisi' : lang === 'ar' ? 'مخول بالموافقة' : 'Onay Yetkilisi'}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomPermission(rec.email)}
                      className="p-1.5 text-[#E3010B] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  {PAGES.map((p) => {
                    const state = rec.pages[p.key] || { view: false, edit: false };
                    return (
                      <div
                        key={p.key}
                        className={`p-2 rounded-lg border text-[11px] space-y-1 ${
                          state.edit
                            ? 'bg-[#FEF2F2] border-[#E3010B]/35'
                            : state.view
                            ? 'bg-[#F0FDF4] border-[#15803D]/30'
                            : 'bg-[#F8F9FA] border-[#E2E5E9]'
                        }`}
                      >
                        <p className="font-semibold text-[#14181F] truncate">{p.label[lang]}</p>
                        <div className="flex items-center gap-2.5">
                          <label className="inline-flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={state.view}
                              onChange={() => handleToggleSavedPerm(rec.email, p.key, 'view')}
                              className="accent-[#15803D]"
                            />
                            <span>{lang === 'de' ? 'Lesen' : lang === 'ar' ? 'عرض' : 'Gör'}</span>
                          </label>
                          <label className="inline-flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={state.edit}
                              onChange={() => handleToggleSavedPerm(rec.email, p.key, 'edit')}
                              className="accent-[#E3010B]"
                            />
                            <span>{lang === 'de' ? 'Ändern' : lang === 'ar' ? 'تعديل' : 'Düzenle'}</span>
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Staff Roles (Entwickler, Admin, Yönetici, Kassa) */}
      <section className="bg-white border border-[#E2E5E9] rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2 pb-3 border-b border-[#E2E5E9]">
          <Shield className="w-4 h-4 text-[#E3010B]" />
          <h2 className="text-base font-semibold text-[#14181F]">
            {lang === 'de' ? 'Vorstand / Kassa / Entwickler Rollen' : lang === 'ar' ? 'أدوار الإدارة' : 'Yetkili Görevli Rolleri'}
          </h2>
        </div>

        <form onSubmit={handleAddStaff} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <input
            type="text"
            required
            placeholder="Firebase UID"
            value={staffUid}
            onChange={(e) => setStaffUid(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-[#E2E5E9] font-mono"
          />
          <input
            type="email"
            required
            placeholder="E-Mail"
            value={staffEmail}
            onChange={(e) => setStaffEmail(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-[#E2E5E9]"
          />
          <input
            type="text"
            required
            placeholder={lang === 'de' ? 'Name' : lang === 'ar' ? 'الاسم' : 'Adı Soyadı'}
            value={staffName}
            onChange={(e) => setStaffName(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-[#E2E5E9]"
          />
          <select
            value={staffRole}
            onChange={(e) => setStaffRole(e.target.value as AdminUserRecord['role'])}
            className="px-3 py-2 text-xs rounded-xl border border-[#E2E5E9] bg-white"
          >
            <option value="developer">{lang === 'de' ? 'Entwickler' : lang === 'ar' ? 'مطوّر' : 'Geliştirici'}</option>
            <option value="admin">{lang === 'de' ? 'Admin' : lang === 'ar' ? 'مدير عام' : 'Sistem Yöneticisi'}</option>
            <option value="manager">{lang === 'de' ? 'Vorstand' : lang === 'ar' ? 'مجلس الإدارة' : 'Yönetici'}</option>
            <option value="treasurer">{lang === 'de' ? 'Kassenwart' : lang === 'ar' ? 'أمين الصندوق' : 'Kasa Sorumlusu'}</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#14181F] hover:bg-[#E3010B] rounded-xl cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            {lang === 'de' ? 'Zuweisen' : lang === 'ar' ? 'تعيين' : 'Ata'}
          </button>
        </form>

        {admins.length > 0 && (
          <div className="divide-y divide-[#E2E5E9] border border-[#E2E5E9] rounded-xl">
            {admins.map((a) => (
              <div key={a.uid} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-semibold text-[#14181F]">{a.displayName}</span>
                  <span className="text-[#525B68]"> · {a.email} · </span>
                  <strong className="text-[#E3010B] uppercase">{a.role}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteStaffAdmin(a.uid)}
                  className="p-1.5 text-[#E3010B] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
