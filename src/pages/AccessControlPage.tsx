import { useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import type {
  AccessRequest,
  AdminUserRecord,
  CustomUserPermission,
  Language,
  Member,
  PagePermissionMap,
  PermissionPage,
} from '../types';

interface AccessControlPageProps {
  lang: Language;
  requests: AccessRequest[];
  members?: Member[];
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
    email: string,
    displayName: string,
    role: AdminUserRecord['role'],
    uid?: string,
  ) => Promise<void>;
  onDeleteStaffAdmin: (uid: string, email?: string) => Promise<void>;
}

const PAGES: Array<{ key: PermissionPage; label: Record<Language, string> }> = [
  { key: 'home', label: { tr: 'Anasayfa', de: 'Start', ar: 'الرئيسية' } },
  { key: 'board', label: { tr: 'Pano', de: 'Pinnwand', ar: 'الإعلانات' } },
  { key: 'vorstand', label: { tr: 'Yönetim', de: 'Vorstand', ar: 'الإدارة' } },
  { key: 'women', label: { tr: 'Kadın Kolları', de: 'Frauen', ar: 'النساء' } },
  { key: 'youth', label: { tr: 'Gençlik', de: 'Jugend', ar: 'الشباب' } },
  { key: 'gallery', label: { tr: 'Galeri', de: 'Galerie', ar: 'المعرض' } },
  { key: 'members', label: { tr: 'Üyeler', de: 'Mitglieder', ar: 'الأعضاء' } },
  { key: 'kasse', label: { tr: 'Kasa', de: 'Kasse', ar: 'الصندوق' } },
  { key: 'reports', label: { tr: 'Vergi/PDF', de: 'Steuer', ar: 'الضرائب' } },
  { key: 'profile', label: { tr: 'Profilim', de: 'Profil', ar: 'ملفي' } },
];

type SimpleRole = 'member' | 'manager' | 'treasurer' | 'admin' | 'developer';

function defaultMatrixForRole(role: SimpleRole): PagePermissionMap {
  if (role === 'developer' || role === 'admin') {
    const m: PagePermissionMap = {};
    for (const p of PAGES) m[p.key] = { view: true, edit: true };
    return m;
  }
  if (role === 'treasurer') {
    return {
      home: { view: true, edit: false },
      board: { view: true, edit: false },
      vorstand: { view: true, edit: false },
      women: { view: true, edit: false },
      youth: { view: true, edit: false },
      gallery: { view: true, edit: false },
      members: { view: true, edit: false },
      kasse: { view: true, edit: true },
      reports: { view: true, edit: true },
      profile: { view: true, edit: true },
    };
  }
  if (role === 'manager') {
    return {
      home: { view: true, edit: true },
      board: { view: true, edit: true },
      vorstand: { view: true, edit: true },
      women: { view: true, edit: true },
      youth: { view: true, edit: true },
      gallery: { view: true, edit: true },
      members: { view: true, edit: true },
      kasse: { view: true, edit: false },
      reports: { view: false, edit: false },
      profile: { view: true, edit: true },
    };
  }
  return {
    home: { view: true, edit: false },
    board: { view: true, edit: false },
    vorstand: { view: true, edit: false },
    women: { view: true, edit: false },
    youth: { view: true, edit: false },
    gallery: { view: true, edit: false },
    members: { view: true, edit: false },
    kasse: { view: false, edit: false },
    reports: { view: false, edit: false },
    profile: { view: true, edit: true },
  };
}

function normalizeRole(raw?: string): SimpleRole {
  const r = (raw || 'member').toLowerCase();
  if (r === 'developer') return 'developer';
  if (r === 'admin') return 'admin';
  if (r === 'treasurer' || r === 'kassa') return 'treasurer';
  if (r === 'manager' || r === 'board') return 'manager';
  return 'member';
}

export function AccessControlPage({
  lang,
  requests,
  members = [],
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
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<SimpleRole>('member');
  const [draftMatrices, setDraftMatrices] = useState<Record<string, PagePermissionMap>>({});
  const [draftRoles, setDraftRoles] = useState<Record<string, SimpleRole>>({});
  const [savedFlash, setSavedFlash] = useState<string | null>(null);

  const flashSaved = (key: string) => {
    setSavedFlash(key);
    setTimeout(() => {
      setSavedFlash((cur) => (cur === key ? null : cur));
    }, 1800);
  };

  // Pending requests
  const pendingRequests = requests.filter((r) => r.status === 'pending');

  // Unified list of existing people (admins + saved customPermissions + approved requests)
  const unifiedEmails = new Set<string>();
  const unifiedRows: Array<{
    email: string;
    name: string;
    uid?: string;
    role: SimpleRole;
    pages: PagePermissionMap;
    canApproveLogins: boolean;
  }> = [];

  for (const a of admins) {
    const em = (a.email || '').trim().toLowerCase();
    if (!em || unifiedEmails.has(em)) continue;
    unifiedEmails.add(em);
    const cp = customPermissions[em];
    const role = normalizeRole(cp?.staffRole || a.role);
    unifiedRows.push({
      email: em,
      name: cp?.displayName || a.displayName || em,
      uid: a.uid,
      role,
      pages: cp?.pages && Object.keys(cp.pages).length > 0 ? cp.pages : defaultMatrixForRole(role),
      canApproveLogins: Boolean(cp?.canApproveLogins || role === 'admin' || role === 'developer'),
    });
  }

  for (const cp of Object.values(customPermissions)) {
    const em = (cp.email || '').trim().toLowerCase();
    if (!em || unifiedEmails.has(em)) continue;
    unifiedEmails.add(em);
    const role = normalizeRole(cp.staffRole);
    unifiedRows.push({
      email: em,
      name: cp.displayName || em,
      uid: cp.uid,
      role,
      pages: cp.pages && Object.keys(cp.pages).length > 0 ? cp.pages : defaultMatrixForRole(role),
      canApproveLogins: Boolean(cp.canApproveLogins),
    });
  }

  for (const r of requests) {
    if (r.status === 'pending') continue;
    const em = (r.email || '').trim().toLowerCase();
    if (!em || unifiedEmails.has(em)) continue;
    unifiedEmails.add(em);
    const role = normalizeRole(r.requestedRole);
    unifiedRows.push({
      email: em,
      name: r.displayName || em,
      uid: r.uid,
      role,
      pages: defaultMatrixForRole(role),
      canApproveLogins: false,
    });
  }

  unifiedRows.sort((a, b) => a.name.localeCompare(b.name, 'tr'));

  const getMatrix = (key: string, fallback: PagePermissionMap): PagePermissionMap =>
    draftMatrices[key] || fallback;

  const togglePerm = (
    key: string,
    fallback: PagePermissionMap,
    page: PermissionPage,
    field: 'view' | 'edit',
  ) => {
    const cur = getMatrix(key, fallback);
    const prev = cur[page] || { view: false, edit: false };
    const nextVal = !prev[field];
    const nextCell = {
      view: field === 'edit' && nextVal ? true : field === 'view' ? nextVal : prev.view,
      edit: field === 'view' && !nextVal ? false : field === 'edit' ? nextVal : prev.edit,
    };
    setDraftMatrices((prevMap) => ({
      ...prevMap,
      [key]: { ...cur, [page]: nextCell },
    }));
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const em = newEmail.trim().toLowerCase();
    if (!em) return;
    const display = newName.trim() || em.split('@')[0];
    const pages = defaultMatrixForRole(newRole);
    const isStaffRole = newRole !== 'member';
    onSaveCustomPermission(em, {
      email: em,
      displayName: display,
      canApproveLogins: newRole === 'admin' || newRole === 'developer',
      staffRole: isStaffRole ? newRole : undefined,
      pages,
      updatedAt: new Date().toISOString(),
    });
    if (isStaffRole) {
      await onSaveStaffAdmin(em, display, newRole);
    }
    setNewName('');
    setNewEmail('');
    setNewRole('member');
    flashSaved(em);
  };

  const handleSaveRow = async (row: (typeof unifiedRows)[number]) => {
    const key = `row:${row.email}`;
    const role = draftRoles[key] || row.role;
    const matrix = getMatrix(key, row.pages);
    const isStaffRole = role !== 'member';
    onSaveCustomPermission(row.email, {
      email: row.email,
      uid: row.uid,
      displayName: row.name,
      canApproveLogins: row.canApproveLogins || role === 'admin' || role === 'developer',
      staffRole: isStaffRole ? role : undefined,
      pages: matrix,
      updatedAt: new Date().toISOString(),
    });
    if (isStaffRole) {
      await onSaveStaffAdmin(row.email, row.name, role, row.uid);
    } else if (row.uid && admins.some((a) => a.uid === row.uid)) {
      await onDeleteStaffAdmin(row.uid, row.email);
    }
    flashSaved(key);
  };

  const handleApprovePending = async (req: AccessRequest) => {
    const key = `req:${req.uid}`;
    const role = draftRoles[key] || normalizeRole(req.requestedRole);
    const grantRole: 'member' | 'manager' | 'treasurer' | 'admin' =
      role === 'developer' ? 'admin' : role;
    const matrix = getMatrix(key, defaultMatrixForRole(role));
    const allowedPages = PAGES.map((p) => p.key).filter((k) => matrix[k]?.view);
    await onApproveRequest(req, allowedPages, matrix, grantRole === 'admin', grantRole);
    flashSaved(key);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="pb-3 border-b border-[#E2E5E9]">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#14181F]">
          {lang === 'de' ? 'Rollen & Berechtigungen' : 'Roller & Onay'}
        </h1>
        <p className="text-sm text-[#525B68] mt-1">
          {lang === 'de'
            ? 'Einfach Rolle und Seitenrechte (Lesen / Ändern) wählen und mit OK speichern.'
            : 'Kişinin rolünü ve her sayfa için Gör / Düzenle izinlerini seçip OK ile kaydedin.'}
        </p>
      </div>

      {/* Simple Top Add Form */}
      <form
        onSubmit={handleQuickAdd}
        className="bg-white border border-[#E2E5E9] rounded-2xl p-4 flex flex-wrap items-center gap-2.5"
      >
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder={lang === 'de' ? 'Name' : 'Ad Soyad'}
          className="flex-1 min-w-[160px] px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl"
        />
        <input
          type="email"
          required
          value={newEmail}
          onChange={(e) => setNewEmail(e.target.value)}
          placeholder="E-Mail"
          dir="ltr"
          list="ditib-member-emails"
          className="flex-1 min-w-[200px] px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl"
        />
        <datalist id="ditib-member-emails">
          {members
            .filter((m) => m.email)
            .map((m) => (
              <option key={m.id} value={m.email}>
                {m.fullName}
              </option>
            ))}
        </datalist>
        <select
          value={newRole}
          onChange={(e) => setNewRole(e.target.value as SimpleRole)}
          className="px-3 py-2 text-sm font-semibold border border-[#E2E5E9] rounded-xl bg-white"
        >
          <option value="member">{lang === 'de' ? 'Mitglied' : 'Üye'}</option>
          <option value="manager">{lang === 'de' ? 'Vorstand' : 'Yönetici'}</option>
          <option value="treasurer">{lang === 'de' ? 'Kassenwart' : 'Kasa'}</option>
          <option value="admin">Admin</option>
          <option value="developer">{lang === 'de' ? 'Entwickler' : 'Geliştirici'}</option>
        </select>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          OK
        </button>
      </form>

      {/* Pending Requests */}
      {pendingRequests.length > 0 && (
        <section className="bg-white border border-[#B45309]/40 rounded-2xl overflow-hidden">
          <div className="px-5 py-3 bg-[#FFFBEB] border-b border-[#B45309]/25 text-sm font-bold text-[#92400E]">
            {lang === 'de'
              ? `Offene Anfragen (${pendingRequests.length})`
              : `Bekleyen Giriş Talepleri (${pendingRequests.length})`}
          </div>
          <div className="divide-y divide-[#E2E5E9]">
            {pendingRequests.map((req) => {
              const key = `req:${req.uid}`;
              const role = draftRoles[key] || normalizeRole(req.requestedRole);
              const matrix = getMatrix(key, defaultMatrixForRole(role));
              return (
                <div key={req.uid} className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-[#14181F]">{req.displayName}</p>
                      <p className="text-xs font-mono text-[#525B68]" dir="ltr">
                        {req.username ? `@${req.username} · ` : ''}{req.email}
                      </p>
                      {req.requestedPages && req.requestedPages.length > 0 && (
                        <p className="text-[11px] font-semibold text-[#92400E] mt-1">
                          {lang === 'de' ? 'Angefordert: ' : 'Talep edilen: '}
                          {req.requestedPages
                            .map((k) => {
                              const map: Record<string, string> = {
                                vorstand: 'Yönetici',
                                audit: 'Denetleme',
                                advisory: 'Danışma',
                                women: 'Kadın Kolları',
                                youth: 'Gençlik Kolları',
                                kasse: 'Kasse',
                                members: 'Mitglieder',
                              };
                              return map[k] || k;
                            })
                            .join(' · ')}
                        </p>
                      )}
                      {req.note && (
                        <p className="text-[11px] text-[#525B68] mt-0.5">{req.note}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={role}
                        onChange={(e) => {
                          const r = e.target.value as SimpleRole;
                          setDraftRoles((p) => ({ ...p, [key]: r }));
                          setDraftMatrices((p) => ({ ...p, [key]: defaultMatrixForRole(r) }));
                        }}
                        className="px-2.5 py-1.5 text-xs font-semibold border border-[#E2E5E9] rounded-xl bg-white"
                      >
                        <option value="member">{lang === 'de' ? 'Mitglied' : 'Üye'}</option>
                        <option value="manager">{lang === 'de' ? 'Vorstand' : 'Yönetici'}</option>
                        <option value="treasurer">{lang === 'de' ? 'Kassenwart' : 'Kasa'}</option>
                        <option value="admin">Admin</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleApprovePending(req)}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {lang === 'de' ? 'OK / Freigeben' : 'Onayla (OK)'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectRequest(req)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#B91C1C] bg-[#FEF2F2] border border-[#E3010B]/30 rounded-xl cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        {lang === 'de' ? 'Ablehnen' : 'Reddet'}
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
                  <div className="flex flex-wrap gap-1.5">
                    {PAGES.map((p) => {
                      const st = matrix[p.key] || { view: false, edit: false };
                      return (
                        <div
                          key={p.key}
                          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#E2E5E9] bg-[#F8F9FA] text-[11px]"
                        >
                          <span className="font-semibold text-[#14181F]">{p.label[lang]}</span>
                          <label className="inline-flex items-center gap-0.5 cursor-pointer text-[#15803D]">
                            <input
                              type="checkbox"
                              checked={st.view}
                              onChange={() => togglePerm(key, defaultMatrixForRole(role), p.key, 'view')}
                              className="accent-[#15803D]"
                            />
                            <span>{lang === 'de' ? 'L' : 'G'}</span>
                          </label>
                          <label className="inline-flex items-center gap-0.5 cursor-pointer text-[#E3010B]">
                            <input
                              type="checkbox"
                              checked={st.edit}
                              onChange={() => togglePerm(key, defaultMatrixForRole(role), p.key, 'edit')}
                              className="accent-[#E3010B]"
                            />
                            <span>{lang === 'de' ? 'Ä' : 'D'}</span>
                          </label>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Unified Permissions List */}
      <section className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden">
        <div className="px-5 py-3 bg-[#F8F9FA] border-b border-[#E2E5E9] flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#14181F]">
            {lang === 'de' ? 'Benutzer & Seitenrechte' : 'Kullanıcılar & Sayfa İzinleri'} ({unifiedRows.length})
          </h2>
          <span className="text-[11px] text-[#525B68]">
            {lang === 'de' ? 'L = Lesen · Ä = Ändern' : 'G = Gör · D = Düzenle'}
          </span>
        </div>

        {unifiedRows.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#525B68]">
            {lang === 'de'
              ? 'Noch keine Benutzer hinzugefügt.'
              : 'Yukarıdan isim ve e-posta ile kişi ekleyebilirsiniz.'}
          </p>
        ) : (
          <div className="divide-y divide-[#E2E5E9]">
            {unifiedRows.map((row) => {
              const key = `row:${row.email}`;
              const role = draftRoles[key] || row.role;
              const matrix = getMatrix(key, row.pages);
              const isSaved = savedFlash === key;
              return (
                <div key={row.email} className="p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-semibold text-sm text-[#14181F]">{row.name}</span>
                      <span className="text-xs font-mono text-[#525B68] ms-2" dir="ltr">
                        {row.email}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={role}
                        onChange={(e) => {
                          const r = e.target.value as SimpleRole;
                          setDraftRoles((p) => ({ ...p, [key]: r }));
                          setDraftMatrices((p) => ({ ...p, [key]: defaultMatrixForRole(r) }));
                        }}
                        className="px-2.5 py-1.5 text-xs font-semibold border border-[#E2E5E9] rounded-xl bg-white"
                      >
                        <option value="member">{lang === 'de' ? 'Mitglied' : 'Üye'}</option>
                        <option value="manager">{lang === 'de' ? 'Vorstand' : 'Yönetici'}</option>
                        <option value="treasurer">{lang === 'de' ? 'Kassenwart' : 'Kasa'}</option>
                        <option value="admin">Admin</option>
                        <option value="developer">{lang === 'de' ? 'Entwickler' : 'Geliştirici'}</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleSaveRow(row)}
                        className={`inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold text-white rounded-xl cursor-pointer transition-colors ${
                          isSaved ? 'bg-[#15803D]' : 'bg-[#0B2D59] hover:bg-[#E3010B]'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        {isSaved ? 'OK ✓' : 'OK / Speichern'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          onDeleteCustomPermission(row.email);
                          if (row.uid) await onDeleteStaffAdmin(row.uid, row.email);
                        }}
                        className="p-1.5 text-[#E3010B] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {PAGES.map((p) => {
                      const st = matrix[p.key] || { view: false, edit: false };
                      return (
                        <div
                          key={p.key}
                          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] ${
                            st.edit
                              ? 'bg-[#FEF2F2] border-[#E3010B]/35'
                              : st.view
                              ? 'bg-[#F0FDF4] border-[#15803D]/30'
                              : 'bg-[#F8F9FA] border-[#E2E5E9]'
                          }`}
                        >
                          <span className="font-semibold text-[#14181F]">{p.label[lang]}</span>
                          <label className="inline-flex items-center gap-0.5 cursor-pointer text-[#15803D]">
                            <input
                              type="checkbox"
                              checked={st.view}
                              onChange={() => togglePerm(key, row.pages, p.key, 'view')}
                              className="accent-[#15803D]"
                            />
                            <span>{lang === 'de' ? 'L' : 'G'}</span>
                          </label>
                          <label className="inline-flex items-center gap-0.5 cursor-pointer text-[#E3010B]">
                            <input
                              type="checkbox"
                              checked={st.edit}
                              onChange={() => togglePerm(key, row.pages, p.key, 'edit')}
                              className="accent-[#E3010B]"
                            />
                            <span>{lang === 'de' ? 'Ä' : 'D'}</span>
                          </label>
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
    </div>
  );
}
