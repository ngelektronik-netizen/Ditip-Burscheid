import { useState } from 'react';
import {
  Check,
  Shield,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  AccessRequest,
  AdminUserRecord,
  Language,
  PermissionPage,
} from '../types';

interface AccessControlPageProps {
  lang: Language;
  requests: AccessRequest[];
  admins: AdminUserRecord[];
  onApproveRequest: (req: AccessRequest, allowedPages: PermissionPage[]) => Promise<void>;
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
  { key: 'home', label: { tr: 'Anasayfa', de: 'Start', ar: 'الرئيسية' } },
  { key: 'board', label: { tr: 'Dijital Pano', de: 'Pinnwand', ar: 'الإعلانات' } },
  { key: 'qibla', label: { tr: 'Kıble', de: 'Qibla', ar: 'القبلة' } },
  { key: 'members', label: { tr: 'Üyeler', de: 'Mitglieder', ar: 'الأعضاء' } },
  { key: 'kasse', label: { tr: 'Kasa', de: 'Kasse', ar: 'الصندوق' } },
  { key: 'reports', label: { tr: 'Mali Raporlar', de: 'Finanzamt', ar: 'الضرائب' } },
  { key: 'association', label: { tr: 'Dernek', de: 'Verein', ar: 'الجمعية' } },
];

export function AccessControlPage({
  lang,
  requests,
  admins,
  onApproveRequest,
  onRejectRequest,
  onDeleteRequest,
  onSaveStaffAdmin,
  onDeleteStaffAdmin,
}: AccessControlPageProps) {
  const [pageDrafts, setPageDrafts] = useState<Record<string, PermissionPage[]>>({});
  const [staffUid, setStaffUid] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<AdminUserRecord['role']>('manager');

  const getDraftPages = (req: AccessRequest): PermissionPage[] => {
    if (pageDrafts[req.uid]) return pageDrafts[req.uid];
    if (req.allowedPages?.length > 0) return req.allowedPages;
    if (req.requestedPages?.length) return req.requestedPages;
    return ['board', 'qibla'];
  };

  const toggleDraftPage = (req: AccessRequest, page: PermissionPage) => {
    const cur = getDraftPages(req);
    const next = cur.includes(page) ? cur.filter((p) => p !== page) : [...cur, page];
    setPageDrafts((prev) => ({ ...prev, [req.uid]: next }));
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffUid.trim() || !staffEmail.trim() || !staffName.trim()) return;
    await onSaveStaffAdmin(staffUid.trim(), staffEmail.trim(), staffName.trim(), staffRole);
    setStaffUid('');
    setStaffEmail('');
    setStaffName('');
  };

  return (
    <div className="space-y-8">
      <div className="pb-4 border-b border-[#E2E5E9]">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#14181F]">
          {lang === 'de'
            ? 'Rollen & Mitglieder-Freigaben'
            : lang === 'ar'
            ? 'الصلاحيات وموافقات الأعضاء'
            : 'Roller & Üye Giriş Onayları'}
        </h1>
        <p className="text-sm text-[#525B68] mt-1">
          {lang === 'de'
            ? 'Verwalten Sie Entwickler, Admin, Vorstand, Kassenwart sowie Lese-Freigaben für Mitglieder.'
            : lang === 'ar'
            ? 'إدارة صلاحيات المطوّر والمدير ومجلس الإدارة وأمين الصندوق وطلبات الأعضاء.'
            : 'Geliştirici, yönetici, kasa sorumlusu rollerini ve üye giriş taleplerini yönetin.'}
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
          <span className="font-mono text-xs text-[#525B68] tabular-nums">{requests.length}</span>
        </div>

        {requests.length === 0 ? (
          <p className="p-8 text-sm text-[#525B68] text-center">
            {lang === 'de'
              ? 'Keine offenen Zugangsanfragen vorhanden.'
              : 'Henüz bekleyen veya onaylanmış üye giriş talebi yok.'}
          </p>
        ) : (
          <div className="divide-y divide-[#E2E5E9]">
            {requests.map((req) => {
              const draft = getDraftPages(req);
              return (
                <div key={req.uid} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#14181F]">{req.displayName}</span>
                        <span
                          className={`text-xs font-semibold ${
                            req.status === 'approved'
                              ? 'text-[#15803D]'
                              : req.status === 'rejected'
                              ? 'text-[#B91C1C]'
                              : 'text-[#B45309]'
                          }`}
                        >
                          · {req.status.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-[#525B68]">{req.email}</p>
                      {req.note && <p className="text-xs text-[#525B68] mt-1">{req.note}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onApproveRequest(req, draft)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {lang === 'de' ? 'Freigeben' : 'Onayla'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectRequest(req)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#B91C1C] bg-[#FDF2F2] border border-[#C81018]/30 rounded-xl cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        {lang === 'de' ? 'Ablehnen' : 'Reddet'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRequest(req.uid)}
                        className="p-1.5 text-[#525B68] hover:text-[#C81018] rounded-xl cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Per-page read-only permission toggles */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[11px] text-[#525B68] me-1">
                      {lang === 'de' ? 'Sichtbare Seiten (Nur-Lesen):' : 'Görüntüleme izinli sayfalar:'}
                    </span>
                    {PAGES.map((p) => {
                      const active = draft.includes(p.key);
                      return (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => toggleDraftPage(req, p.key)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#14181F] text-white border-[#14181F]'
                              : 'bg-[#F8F9FA] text-[#525B68] border-[#E2E5E9]'
                          }`}
                        >
                          {p.label[lang]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Staff Roles (Entwickler, Admin, Yönetici, Kassa) */}
      <section className="bg-white border border-[#E2E5E9] rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2 pb-3 border-b border-[#E2E5E9]">
          <Shield className="w-4 h-4 text-[#C81018]" />
          <h2 className="text-base font-semibold text-[#14181F]">
            {lang === 'de' ? 'Vorstand / Kassa / Entwickler Rollen' : 'Yetkili Görevli Rolleri'}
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
            placeholder={lang === 'de' ? 'Name' : 'Adı Soyadı'}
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
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#14181F] hover:bg-[#C81018] rounded-xl cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            {lang === 'de' ? 'Zuweisen' : 'Ata'}
          </button>
        </form>

        {admins.length > 0 && (
          <div className="divide-y divide-[#E2E5E9] border border-[#E2E5E9] rounded-xl">
            {admins.map((a) => (
              <div key={a.uid} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <span className="font-semibold text-[#14181F]">{a.displayName}</span>
                  <span className="text-[#525B68]"> · {a.email} · </span>
                  <strong className="text-[#C81018] uppercase">{a.role}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteStaffAdmin(a.uid)}
                  className="p-1.5 text-[#525B68] hover:text-[#C81018] rounded-lg cursor-pointer"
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
