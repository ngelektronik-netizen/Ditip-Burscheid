import { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AccessRequest,
  AdminUserRecord,
  CustomUserPermission,
  Language,
  Member,
  PagePermissionMap,
  PermissionPage,
} from '../types';
import {
  defaultMatrixForPortalRole,
  formatAccountIdentifier,
  formatPortalRoleLabel,
  getPortalRoleOption,
  isSyntheticEmail,
  normalizePortalRole,
  PORTAL_ROLE_LIST,
  sanitizeUsername,
  type PortalRoleKey,
} from '../lib/authRoles';

export interface DynamicPermissionPageOption {
  key: PermissionPage;
  label: string;
  children?: Array<{ key: string; label: string }>;
}

interface AccessControlPageProps {
  lang: Language;
  requests: AccessRequest[];
  members?: Member[];
  admins: AdminUserRecord[];
  customPermissions: Record<string, CustomUserPermission>;
  availablePages?: DynamicPermissionPageOption[];
  notificationPermission?: NotificationPermission | 'unsupported';
  onRequestNotificationPermission?: () => void;
  onSaveCustomPermission: (email: string, next: CustomUserPermission) => void;
  onDeleteCustomPermission: (email: string) => void;
  onApproveRequest: (
    req: AccessRequest,
    allowedPages: PermissionPage[],
    permMatrix: PagePermissionMap,
    canApproveLogins: boolean,
    grantedRole: PortalRoleKey,
  ) => Promise<void>;
  onRejectRequest: (req: AccessRequest) => Promise<void>;
  onDeleteRequest: (uid: string) => Promise<void>;
  onSaveStaffAdmin: (
    email: string,
    displayName: string,
    role: AdminUserRecord['role'],
    uid?: string,
    displayRole?: PortalRoleKey,
    username?: string,
  ) => Promise<void>;
  onDeleteStaffAdmin: (uid: string, email?: string) => Promise<void>;
  onAdminCreateUsernameUser?: (input: {
    displayName: string;
    username: string;
    password: string;
    role: PortalRoleKey;
    pages: PagePermissionMap;
  }) => Promise<{ ok: boolean; email?: string; error?: string }>;
  onAdminChangeUserPassword?: (
    emailOrUsername: string,
    currentPassword: string,
    newPassword: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  onAdminSendPasswordReset?: (email: string) => Promise<boolean>;
}

const MEMBER_CORE_PAGES = new Set<string>(['home', 'members', 'vorstand']);

const FALLBACK_PAGES: Array<{ key: PermissionPage; label: Record<Language, string> }> = [
  { key: 'home', label: { tr: 'Anasayfa', de: 'Start', ar: 'الرئيسية' } },
  { key: 'vorstand', label: { tr: 'Yönetim', de: 'Vorstand', ar: 'الإدارة' } },
  { key: 'women', label: { tr: 'Kadın Kolları', de: 'Frauenabteilung', ar: 'النساء' } },
  { key: 'youth', label: { tr: 'Gençlik Kolları', de: 'Jugendabteilung', ar: 'الشباب' } },
  { key: 'kasse', label: { tr: 'Kasse', de: 'Kasse', ar: 'الصندوق' } },
  { key: 'finanz', label: { tr: 'Finanz', de: 'Finanz', ar: 'المالية' } },
  { key: 'reports', label: { tr: 'Vergi / PDF', de: 'Steuer / PDF', ar: 'الضرائب' } },
  { key: 'members', label: { tr: 'Üyeler', de: 'Mitglieder', ar: 'الأعضاء' } },
  { key: 'revisions', label: { tr: 'Revizyonlar', de: 'Revisionen', ar: 'السجل' } },
  { key: 'access', label: { tr: 'Login', de: 'Login', ar: 'الدخول' } },
];

export function AccessControlPage({
  lang,
  requests,
  members = [],
  admins,
  customPermissions,
  availablePages,
  notificationPermission,
  onRequestNotificationPermission,
  onSaveCustomPermission,
  onDeleteCustomPermission,
  onApproveRequest,
  onRejectRequest,
  onDeleteRequest,
  onSaveStaffAdmin,
  onDeleteStaffAdmin,
  onAdminCreateUsernameUser,
  onAdminChangeUserPassword,
  onAdminSendPasswordReset,
}: AccessControlPageProps) {
  const PAGES: DynamicPermissionPageOption[] = useMemo(
    () =>
      availablePages && availablePages.length > 0
        ? availablePages
        : FALLBACK_PAGES.map((p) => ({ key: p.key, label: p.label[lang] })),
    [availablePages, lang],
  );

  // Create-user form state
  const [newName, setNewName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [newRole, setNewRole] = useState<PortalRoleKey>('member');
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // One-time transient card shown immediately after Admin creates a new account (never stored in DB/localStorage)
  const [lastCreated, setLastCreated] = useState<{
    displayName: string;
    username: string;
    password: string;
    role: PortalRoleKey;
    visible: boolean;
  } | null>(null);

  // Filter & search state (scales smoothly to hundreds of members)
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');

  // Collapsible per-row dropdown state (permissions matrix + extra pages toggle for member rows)
  const [openPermKey, setOpenPermKey] = useState<string | null>(null);
  const [showAllMemberPages, setShowAllMemberPages] = useState<Record<string, boolean>>({});

  // Inline password reveal (Eye) & change panel (Key) state per user row.
  // NOTE: sessionPasswords lives strictly in React memory (never Firestore/localStorage).
  const [sessionPasswords, setSessionPasswords] = useState<Record<string, string>>({});
  const [revealedPwKeys, setRevealedPwKeys] = useState<Record<string, boolean>>({});
  const [openPwKey, setOpenPwKey] = useState<string | null>(null);
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNext, setPwNext] = useState('');
  const [pwShowCurrent, setPwShowCurrent] = useState(false);
  const [pwShowNext, setPwShowNext] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [draftMatrices, setDraftMatrices] = useState<Record<string, PagePermissionMap>>({});
  const [draftRoles, setDraftRoles] = useState<Record<string, PortalRoleKey>>({});
  const [savedFlash, setSavedFlash] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const flashSaved = (key: string) => {
    setSavedFlash(key);
    setTimeout(() => {
      setSavedFlash((cur) => (cur === key ? null : cur));
    }, 1800);
  };

  const copyText = (val: string, key: string) => {
    if (!val) return;
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1500);
  };

  // Pending requests
  const pendingRequests = useMemo(
    () => requests.filter((r) => r.status === 'pending'),
    [requests],
  );

  // Unified list of existing people (admins + saved customPermissions + approved/rejected requests)
  const unifiedRows = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{
      email: string;
      username?: string;
      name: string;
      uid?: string;
      role: PortalRoleKey;
      pages: PagePermissionMap;
      canApproveLogins: boolean;
    }> = [];

    for (const a of admins) {
      const em = (a.email || '').trim().toLowerCase();
      if (!em || seen.has(em)) continue;
      seen.add(em);
      const cp = customPermissions[em];
      const reqMatch = requests.find((r) => (r.email || '').trim().toLowerCase() === em);
      const role = normalizePortalRole(cp?.displayRole || cp?.staffRole || a.role);
      list.push({
        email: em,
        username: cp?.username || reqMatch?.username,
        name: cp?.displayName || a.displayName || em,
        uid: a.uid,
        role,
        pages: cp?.pages && Object.keys(cp.pages).length > 0 ? cp.pages : defaultMatrixForPortalRole(role),
        canApproveLogins: Boolean(cp?.canApproveLogins || getPortalRoleOption(role).canApproveLogins),
      });
    }

    for (const cp of Object.values(customPermissions)) {
      const em = (cp.email || '').trim().toLowerCase();
      if (!em || seen.has(em)) continue;
      seen.add(em);
      const reqMatch = requests.find((r) => (r.email || '').trim().toLowerCase() === em);
      const role = normalizePortalRole(cp.displayRole || cp.staffRole || reqMatch?.requestedRole);
      list.push({
        email: em,
        username: cp.username || reqMatch?.username,
        name: cp.displayName || em,
        uid: cp.uid || reqMatch?.uid,
        role,
        pages: cp.pages && Object.keys(cp.pages).length > 0 ? cp.pages : defaultMatrixForPortalRole(role),
        canApproveLogins: Boolean(cp.canApproveLogins || getPortalRoleOption(role).canApproveLogins),
      });
    }

    for (const r of requests) {
      if (r.status === 'pending') continue;
      const em = (r.email || '').trim().toLowerCase();
      if (!em || seen.has(em)) continue;
      seen.add(em);
      const role = normalizePortalRole(r.requestedRole);
      list.push({
        email: em,
        username: r.username,
        name: r.displayName || em,
        uid: r.uid,
        role,
        pages: defaultMatrixForPortalRole(role),
        canApproveLogins: getPortalRoleOption(role).canApproveLogins,
      });
    }

    list.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    return list;
  }, [admins, customPermissions, requests]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedRows.filter((row) => {
      const effectiveRole = draftRoles[`row:${row.email}`] || row.role;
      if (roleFilter !== 'all' && effectiveRole !== roleFilter) return false;
      if (!q) return true;
      const hay = `${row.name} ${row.username || ''} ${row.email} ${formatPortalRoleLabel(effectiveRole, lang)}`.toLowerCase();
      return hay.includes(q);
    });
  }, [unifiedRows, searchQuery, roleFilter, draftRoles, lang]);

  const getMatrix = (key: string, fallback: PagePermissionMap): PagePermissionMap =>
    draftMatrices[key] || fallback;

  const getEffectiveCell = (
    matrix: PagePermissionMap,
    permKey: string,
    parentKey?: string,
  ): { view: boolean; edit: boolean } => {
    const direct = matrix[permKey];
    if (direct !== undefined) return { view: Boolean(direct.view), edit: Boolean(direct.edit) };
    if (parentKey && matrix[parentKey] !== undefined) {
      return { view: Boolean(matrix[parentKey]!.view), edit: Boolean(matrix[parentKey]!.edit) };
    }
    return { view: false, edit: false };
  };

  const countVisiblePages = (matrix: PagePermissionMap): number =>
    PAGES.filter((p) => getEffectiveCell(matrix, p.key).view).length;

  const togglePerm = (
    key: string,
    fallback: PagePermissionMap,
    pageKey: string,
    field: 'view' | 'edit',
    parentPage?: DynamicPermissionPageOption,
    isChildOf?: DynamicPermissionPageOption,
  ) => {
    const cur = getMatrix(key, fallback);
    const prev = getEffectiveCell(cur, pageKey, isChildOf?.key);
    const nextVal = !prev[field];
    const nextCell = {
      view: field === 'edit' && nextVal ? true : field === 'view' ? nextVal : prev.view,
      edit: field === 'view' && !nextVal ? false : field === 'edit' ? nextVal : prev.edit,
    };
    const nextMap: PagePermissionMap = { ...cur, [pageKey]: nextCell };

    // Cascade main-page toggles down to sub-pages
    if (parentPage?.children && parentPage.children.length > 0) {
      for (const ch of parentPage.children) {
        const chPrev = getEffectiveCell(cur, ch.key, parentPage.key);
        if (field === 'view') {
          nextMap[ch.key] = nextVal
            ? { view: true, edit: chPrev.edit }
            : { view: false, edit: false };
        } else {
          nextMap[ch.key] = nextVal
            ? { view: true, edit: true }
            : { view: chPrev.view, edit: false };
        }
      }
    }

    // Ensure parent is viewable when enabling a sub-page
    if (isChildOf && nextCell.view) {
      const pPrev = getEffectiveCell(cur, isChildOf.key);
      if (!pPrev.view) {
        nextMap[isChildOf.key] = { view: true, edit: pPrev.edit };
      }
    }

    setDraftMatrices((prevMap) => ({
      ...prevMap,
      [key]: nextMap,
    }));
  };

  const renderPermissionGroups = (
    rowKey: string,
    role: PortalRoleKey,
    matrix: PagePermissionMap,
    fallback: PagePermissionMap,
  ) => {
    const isMemberRole = role === 'member';
    const expandedExtras = Boolean(showAllMemberPages[rowKey]);
    const visiblePages =
      isMemberRole && !expandedExtras
        ? PAGES.filter((p) => MEMBER_CORE_PAGES.has(p.key))
        : PAGES;
    const hiddenCount = PAGES.length - visiblePages.length;

    return (
      <div className="space-y-2">
        {isMemberRole && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <span className="text-[11px] font-medium text-[#525B68]">
              {lang === 'de'
                ? 'Mitglieder sehen standardmäßig nur Start, Mitglieder & Vorstand (Lesen).'
                : 'Üyelerde varsayılan olarak sadece Anasayfa, Üyeler ve Yönetim açıktır (Sadece Gör).'}
            </span>
            {(hiddenCount > 0 || expandedExtras) && (
              <button
                type="button"
                onClick={() =>
                  setShowAllMemberPages((prev) => ({ ...prev, [rowKey]: !prev[rowKey] }))
                }
                className="text-[11px] font-semibold text-[#0B2D59] hover:text-[#E3010B] underline cursor-pointer"
              >
                {expandedExtras
                  ? lang === 'de'
                    ? 'Nur Standard-Seiten anzeigen'
                    : 'Sadece üye sayfalarını göster'
                  : lang === 'de'
                  ? `Weitere Seiten anzeigen (+${hiddenCount})`
                  : `Diğer sayfaları da göster (+${hiddenCount})`}
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-2">
          {visiblePages.map((p) => {
            const st = getEffectiveCell(matrix, p.key);
            const hasChildren = Boolean(p.children && p.children.length > 0);
            return (
              <div
                key={p.key}
                className={`rounded-xl border px-3 py-2 space-y-1.5 ${
                  st.edit
                    ? 'bg-[#FEF2F2]/60 border-[#E3010B]/25'
                    : st.view
                    ? 'bg-[#F0FDF4]/60 border-[#15803D]/25'
                    : 'bg-[#F8F9FA] border-[#E2E5E9]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#14181F]">{p.label}</span>
                  <div className="flex items-center gap-3 text-[11px] font-semibold">
                    <label className="inline-flex items-center gap-1 cursor-pointer text-[#15803D]">
                      <input
                        type="checkbox"
                        checked={st.view}
                        onChange={() => togglePerm(rowKey, fallback, p.key, 'view', p)}
                        className="accent-[#15803D]"
                      />
                      <span>{lang === 'de' ? 'Lesen (L)' : 'Gör (G)'}</span>
                    </label>
                    <label className="inline-flex items-center gap-1 cursor-pointer text-[#E3010B]">
                      <input
                        type="checkbox"
                        checked={st.edit}
                        onChange={() => togglePerm(rowKey, fallback, p.key, 'edit', p)}
                        className="accent-[#E3010B]"
                      />
                      <span>{lang === 'de' ? 'Ändern (Ä)' : 'Düzenle (D)'}</span>
                    </label>
                  </div>
                </div>

                {hasChildren && (
                  <div className="flex flex-wrap gap-1.5 ps-2 border-s-2 border-[#CBD5E1]/70">
                    {p.children!.map((ch) => {
                      const chSt = getEffectiveCell(matrix, ch.key, p.key);
                      return (
                        <div
                          key={ch.key}
                          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] ${
                            chSt.edit
                              ? 'bg-white border-[#E3010B]/35'
                              : chSt.view
                              ? 'bg-white border-[#15803D]/35'
                              : 'bg-white/70 border-[#E2E5E9]'
                          }`}
                        >
                          <span className="font-medium text-[#334155]">{ch.label}</span>
                          <label className="inline-flex items-center gap-0.5 cursor-pointer text-[#15803D]">
                            <input
                              type="checkbox"
                              checked={chSt.view}
                              onChange={() =>
                                togglePerm(rowKey, fallback, ch.key, 'view', undefined, p)
                              }
                              className="accent-[#15803D]"
                            />
                            <span>{lang === 'de' ? 'L' : 'G'}</span>
                          </label>
                          <label className="inline-flex items-center gap-0.5 cursor-pointer text-[#E3010B]">
                            <input
                              type="checkbox"
                              checked={chSt.edit}
                              onChange={() =>
                                togglePerm(rowKey, fallback, ch.key, 'edit', undefined, p)
                              }
                              className="accent-[#E3010B]"
                            />
                            <span>{lang === 'de' ? 'Ä' : 'D'}</span>
                          </label>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    const cleanUser = sanitizeUsername(newUsername);
    const display = newName.trim() || cleanUser;

    if (cleanUser.length < 3) {
      setCreateError(
        lang === 'de'
          ? 'Benutzername muss mind. 3 Zeichen lang sein.'
          : 'Kullanıcı adı en az 3 karakter olmalıdır.',
      );
      return;
    }
    if (newPassword.length < 6) {
      setCreateError(
        lang === 'de'
          ? 'Passwort muss mind. 6 Zeichen lang sein.'
          : 'Şifre en az 6 karakter olmalıdır.',
      );
      return;
    }
    if (!onAdminCreateUsernameUser) {
      setCreateError(
        lang === 'de'
          ? 'Benutzererstellung ist derzeit nicht verfügbar.'
          : 'Kullanıcı oluşturma şu an kullanılamıyor.',
      );
      return;
    }

    setCreateBusy(true);
    try {
      const pages = defaultMatrixForPortalRole(newRole);
      const res = await onAdminCreateUsernameUser({
        displayName: display,
        username: cleanUser,
        password: newPassword,
        role: newRole,
        pages,
      });
      if (!res.ok) {
        setCreateError(
          res.error || (lang === 'de' ? 'Konto konnte nicht erstellt werden.' : 'Hesap oluşturulamadı.'),
        );
        return;
      }
      setLastCreated({
        displayName: display,
        username: cleanUser,
        password: newPassword,
        role: newRole,
        visible: true,
      });
      setSessionPasswords((prev) => ({
        ...prev,
        ...(res.email ? { [res.email.trim().toLowerCase()]: newPassword } : {}),
        [cleanUser.toLowerCase()]: newPassword,
      }));
      setNewName('');
      setNewUsername('');
      setNewPassword('');
      setShowNewPassword(false);
      setNewRole('member');
      flashSaved(`new:${cleanUser}`);
    } finally {
      setCreateBusy(false);
    }
  };

  const handleSaveRow = async (row: (typeof unifiedRows)[number]) => {
    const key = `row:${row.email}`;
    const role = draftRoles[key] || row.role;
    const roleOpt = getPortalRoleOption(role);
    const matrix = getMatrix(key, row.pages);
    onSaveCustomPermission(row.email, {
      email: row.email,
      uid: row.uid,
      username: row.username,
      displayName: row.name,
      displayRole: role,
      canApproveLogins: roleOpt.canApproveLogins || row.canApproveLogins,
      staffRole: roleOpt.isStaffAdminDoc ? roleOpt.firestoreAdminRole : undefined,
      pages: matrix,
      updatedAt: new Date().toISOString(),
    });
    if (roleOpt.isStaffAdminDoc && roleOpt.firestoreAdminRole) {
      await onSaveStaffAdmin(row.email, row.name, roleOpt.firestoreAdminRole, row.uid, role, row.username);
    } else {
      if (row.uid && admins.some((a) => a.uid === row.uid)) {
        await onDeleteStaffAdmin(row.uid, row.email);
      }
      const reqMatch = requests.find((r) => (r.email || '').trim().toLowerCase() === row.email);
      if (reqMatch) {
        const allowedPages = PAGES.map((p) => p.key).filter((k) => matrix[k]?.view);
        await onApproveRequest(reqMatch, allowedPages, matrix, roleOpt.canApproveLogins, role);
      }
    }
    flashSaved(key);
  };

  const handleApprovePending = async (req: AccessRequest) => {
    const key = `req:${req.uid}`;
    const role = draftRoles[key] || normalizePortalRole(req.requestedRole);
    const roleOpt = getPortalRoleOption(role);
    const matrix = getMatrix(key, defaultMatrixForPortalRole(role));
    const allowedPages = PAGES.map((p) => p.key).filter((k) => matrix[k]?.view);
    await onApproveRequest(req, allowedPages, matrix, roleOpt.canApproveLogins, role);
    setOpenPermKey((cur) => (cur === key ? null : cur));
    flashSaved(key);
  };

  const togglePermPanel = (rowKey: string) => {
    setOpenPermKey((cur) => (cur === rowKey ? null : rowKey));
    if (openPwKey === rowKey) setOpenPwKey(null);
  };

  const toggleRevealPw = (rowKey: string) => {
    setRevealedPwKeys((prev) => ({ ...prev, [rowKey]: !prev[rowKey] }));
  };

  const togglePwPanel = (rowKey: string, initialCurrent?: string) => {
    if (openPwKey === rowKey) {
      setOpenPwKey(null);
      setPwCurrent('');
    } else {
      setOpenPwKey(rowKey);
      setPwCurrent(initialCurrent || '');
      if (openPermKey === rowKey) setOpenPermKey(null);
    }
    setPwNext('');
    setPwShowCurrent(false);
    setPwShowNext(false);
    setPwFeedback(null);
  };

  const handleChangePasswordSubmit = async (row: (typeof unifiedRows)[number]) => {
    if (!onAdminChangeUserPassword) return;
    setPwFeedback(null);
    if (!pwCurrent) {
      setPwFeedback({
        tone: 'err',
        text: lang === 'de' ? 'Bitte aktuelles Passwort eingeben.' : 'Lütfen mevcut şifreyi girin.',
      });
      return;
    }
    if (pwNext.length < 6) {
      setPwFeedback({
        tone: 'err',
        text: lang === 'de' ? 'Neues Passwort mind. 6 Zeichen.' : 'Yeni şifre en az 6 karakter olmalıdır.',
      });
      return;
    }
    setPwBusy(true);
    try {
      const target = row.username || row.email;
      const res = await onAdminChangeUserPassword(target, pwCurrent, pwNext);
      if (res.ok) {
        const updatedPw = pwNext;
        setSessionPasswords((prev) => ({
          ...prev,
          [row.email.trim().toLowerCase()]: updatedPw,
          ...(row.username ? { [row.username.trim().toLowerCase()]: updatedPw } : {}),
        }));
        setPwFeedback({
          tone: 'ok',
          text:
            lang === 'de'
              ? 'Passwort wurde erfolgreich geändert!'
              : 'Şifre başarıyla güncellendi! Kullanıcı yeni şifreyle giriş yapabilir.',
        });
        setPwCurrent('');
        setPwNext('');
      } else {
        setPwFeedback({
          tone: 'err',
          text:
            res.error ||
            (lang === 'de'
              ? 'Aktuelles Passwort ist falsch oder Änderung fehlgeschlagen.'
              : 'Mevcut şifre hatalı veya güncelleme başarısız oldu.'),
        });
      }
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="pb-3 border-b border-[#E2E5E9] flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#14181F]">
            Login
          </h1>
          <p className="text-sm text-[#525B68] mt-1">
            {lang === 'de'
              ? 'Benutzername, Passwort, Rolle & Seitenrechte in einer kompakten Übersicht verwalten.'
              : 'Kullanıcı adı (Benutzer), parola, rol ve sayfa izinlerini tek satırlık kompakt listeden yönetin.'}
          </p>
        </div>

        {onRequestNotificationPermission && notificationPermission !== 'unsupported' && (
          <button
            type="button"
            onClick={onRequestNotificationPermission}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border cursor-pointer transition-colors ${
              notificationPermission === 'granted'
                ? 'bg-[#F0FDF4] text-[#15803D] border-[#15803D]/35'
                : notificationPermission === 'denied'
                ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#E3010B]/30'
                : 'bg-white text-[#0B2D59] border-[#0B2D59]/30 hover:bg-[#EFF6FF]'
            }`}
          >
            {notificationPermission === 'granted' ? (
              <>
                <Bell className="w-3.5 h-3.5" />
                {lang === 'de' ? 'Push-Benachrichtigungen aktiv' : 'Bildirimler Açık'}
              </>
            ) : notificationPermission === 'denied' ? (
              <>
                <BellOff className="w-3.5 h-3.5" />
                {lang === 'de' ? 'Browser-Benachrichtigung blockiert' : 'Tarayıcı Bildirimi Engelli'}
              </>
            ) : (
              <>
                <Bell className="w-3.5 h-3.5" />
                {lang === 'de' ? 'Push-Benachrichtigungen aktivieren' : 'Bildirimleri Aç'}
              </>
            )}
          </button>
        )}
      </div>

      {/* Create User Form */}
      <form
        onSubmit={handleQuickAdd}
        className="bg-white border border-[#E2E5E9] rounded-2xl p-4 space-y-3"
      >
        <div className="text-xs font-bold text-[#14181F] uppercase tracking-wide">
          {lang === 'de'
            ? 'Neuen Benutzer anlegen (ohne E-Mail)'
            : 'Yeni Kullanıcı Oluştur (E-Posta Gerekmeden)'}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={lang === 'de' ? 'Vor- und Nachname' : 'Üye Adı Soyadı'}
            list="ditib-member-names"
            className="px-3 py-2 text-sm border border-[#E2E5E9] rounded-xl"
          />
          <datalist id="ditib-member-names">
            {members.map((m) => (
              <option key={m.id} value={m.fullName} />
            ))}
          </datalist>

          <input
            type="text"
            required
            minLength={3}
            maxLength={32}
            value={newUsername}
            onChange={(e) => setNewUsername(sanitizeUsername(e.target.value))}
            placeholder={lang === 'de' ? 'Benutzer (z. B. ahmet)' : 'Benutzer (örn. mturksoy)'}
            dir="ltr"
            className="px-3 py-2 text-sm font-mono border border-[#E2E5E9] rounded-xl"
          />

          <div className="relative">
            <input
              type={showNewPassword ? 'text' : 'password'}
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={lang === 'de' ? 'Passwort (mind. 6)' : 'Parola (min. 6)'}
              dir="ltr"
              className="w-full px-3 py-2 pe-9 text-sm border border-[#E2E5E9] rounded-xl"
            />
            <button
              type="button"
              onClick={() => setShowNewPassword((v) => !v)}
              aria-label={lang === 'de' ? 'Passwort anzeigen' : 'Parolayı göster/gizle'}
              title={lang === 'de' ? 'Passwort anzeigen' : 'Parolayı göster/gizle'}
              className="absolute inset-y-0 end-0 px-2.5 flex items-center text-[#525B68] hover:text-[#14181F] cursor-pointer"
            >
              {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as PortalRoleKey)}
            className="px-3 py-2 text-sm font-semibold border border-[#E2E5E9] rounded-xl bg-white"
          >
            {PORTAL_ROLE_LIST.map((r) => (
              <option key={r.key} value={r.key}>
                {r.labels[lang]}
              </option>
            ))}
          </select>

          <button
            type="submit"
            disabled={createBusy}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-xl cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            {createBusy ? '…' : lang === 'de' ? 'OK / Erstellen' : 'OK / Oluştur'}
          </button>
        </div>

        {createError && (
          <p className="text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#E3010B]/30 rounded-xl px-3 py-2">
            {createError}
          </p>
        )}

        {lastCreated && (
          <div className="rounded-xl border border-[#15803D]/40 bg-[#F0FDF4] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs space-y-1">
              <p className="font-bold text-[#166534]">
                {lang === 'de'
                  ? `Konto erstellt: ${lastCreated.displayName} (${formatPortalRoleLabel(lastCreated.role, lang)})`
                  : `Hesap oluşturuldu: ${lastCreated.displayName} (${formatPortalRoleLabel(lastCreated.role, lang)})`}
              </p>
              <p className="text-[#14181F] font-mono">
                Benutzer: <strong>{lastCreated.username}</strong> · Parola:{' '}
                <strong>{lastCreated.visible ? lastCreated.password : '••••••••'}</strong>
              </p>
              <p className="text-[11px] text-[#166534]/80">
                {lang === 'de'
                  ? 'Aus Sicherheitsgründen wird das Passwort nur jetzt einmalig angezeigt und nicht im Klartext gespeichert.'
                  : 'Güvenlik nedeniyle bu parola yalnızca şimdi tek seferlik gösterilir, veritabanında düz metin olarak saklanmaz.'}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setLastCreated((prev) => (prev ? { ...prev, visible: !prev.visible } : null))
                }
                className="p-2 rounded-lg bg-white border border-[#15803D]/30 text-[#166534] hover:bg-[#DCFCE7] cursor-pointer"
                title={lang === 'de' ? 'Anzeigen/Verbergen' : 'Göster/Gizle'}
              >
                {lastCreated.visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() =>
                  copyText(
                    `Benutzer: ${lastCreated.username}\nPassword: ${lastCreated.password}\nRolle: ${formatPortalRoleLabel(lastCreated.role, lang)}`,
                    'lastCreated',
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-white border border-[#15803D]/30 text-xs font-semibold text-[#166534] hover:bg-[#DCFCE7] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedKey === 'lastCreated' ? '✓' : lang === 'de' ? 'Kopieren' : 'Kopyala'}
              </button>
              <button
                type="button"
                onClick={() => setLastCreated(null)}
                className="p-2 rounded-lg text-[#525B68] hover:bg-white cursor-pointer"
                aria-label="Kapat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </form>

      {/* Pending Requests (Compact rows + collapsible Dropdown) */}
      {pendingRequests.length > 0 && (
        <section className="bg-white border border-[#B45309]/40 rounded-2xl overflow-hidden">
          <div className="px-4 py-2.5 bg-[#FFFBEB] border-b border-[#B45309]/25 flex items-center justify-between text-xs font-bold text-[#92400E]">
            <span>
              {lang === 'de'
                ? `Offene Login-Anfragen (${pendingRequests.length})`
                : `Bekleyen Giriş Talepleri (${pendingRequests.length})`}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[720px]">
              <thead className="bg-[#FFFBEB]/60 border-b border-[#B45309]/15 text-[11px] font-semibold uppercase text-[#92400E]">
                <tr>
                  <th className="px-4 py-2">{lang === 'de' ? 'Name / Rolle' : 'Üye ismi / Rol'}</th>
                  <th className="px-3 py-2">Benutzer</th>
                  <th className="px-3 py-2">{lang === 'de' ? 'Seiten (Dropdown)' : 'Sayfa İzinleri (Dropdown)'}</th>
                  <th className="px-4 py-2 text-right">{lang === 'de' ? 'Aktion' : 'İşlem'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E5E9]">
                {pendingRequests.map((req) => {
                  const key = `req:${req.uid}`;
                  const role = draftRoles[key] || normalizePortalRole(req.requestedRole);
                  const matrix = getMatrix(key, defaultMatrixForPortalRole(role));
                  const isPermOpen = openPermKey === key;
                  const viewCount = countVisiblePages(matrix);
                  return (
                    <PendingRequestRows
                      key={req.uid}
                      req={req}
                      lang={lang}
                      role={role}
                      viewCount={viewCount}
                      totalPages={PAGES.length}
                      isPermOpen={isPermOpen}
                      onRoleChange={(r) => {
                        setDraftRoles((p) => ({ ...p, [key]: r }));
                        setDraftMatrices((p) => ({ ...p, [key]: defaultMatrixForPortalRole(r) }));
                      }}
                      onTogglePerm={() => togglePermPanel(key)}
                      onApprove={() => handleApprovePending(req)}
                      onReject={() => onRejectRequest(req)}
                      onDelete={() => onDeleteRequest(req.uid)}
                      dropdownContent={renderPermissionGroups(
                        key,
                        role,
                        matrix,
                        defaultMatrixForPortalRole(role),
                      )}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Compact Single-Row Users & Permissions Table */}
      <section className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden">
        <div className="px-4 py-3 bg-[#F8F9FA] border-b border-[#E2E5E9] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-[#14181F]">
              {lang === 'de' ? 'Benutzerliste' : 'Kullanıcılar'} ({filteredRows.length}
              {filteredRows.length !== unifiedRows.length ? ` / ${unifiedRows.length}` : ''})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={lang === 'de' ? 'Name oder Benutzer suchen...' : 'Üye veya kullanıcı ara...'}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#E2E5E9] rounded-xl"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-semibold bg-white border border-[#E2E5E9] rounded-xl"
            >
              <option value="all">{lang === 'de' ? 'Alle Rollen' : 'Tüm Roller'}</option>
              {PORTAL_ROLE_LIST.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.labels[lang]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#525B68]">
            {unifiedRows.length === 0
              ? lang === 'de'
                ? 'Noch keine Benutzer hinzugefügt.'
                : 'Yukarıdan Kullanıcı Adı ve Parola ile yeni kişi ekleyebilirsiniz.'
              : lang === 'de'
              ? 'Keine Treffer für den Filter.'
              : 'Arama kriterine uyan kullanıcı bulunamadı.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead className="bg-[#F8F9FA]/70 border-b border-[#E2E5E9] text-[11px] font-semibold uppercase tracking-wide text-[#525B68]">
                <tr>
                  <th className="px-4 py-2.5">{lang === 'de' ? 'Mitglied / Name' : 'Üye ismi'}</th>
                  <th className="px-3 py-2.5">Benutzer</th>
                  <th className="px-3 py-2.5">{lang === 'de' ? 'Passwort' : 'Parola'}</th>
                  <th className="px-3 py-2.5">Dropdown</th>
                  <th className="px-4 py-2.5 text-right">{lang === 'de' ? 'Aktion' : 'İşlem'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E5E9]">
                {filteredRows.map((row) => {
                  const key = `row:${row.email}`;
                  const role = draftRoles[key] || row.role;
                  const matrix = getMatrix(key, row.pages);
                  const isSaved = savedFlash === key;
                  const isPwOpen = openPwKey === key;
                  const isPwRevealed = Boolean(revealedPwKeys[key]);
                  const knownSessionPw =
                    sessionPasswords[row.email.trim().toLowerCase()] ||
                    (row.username ? sessionPasswords[row.username.trim().toLowerCase()] : undefined);
                  const isPermOpen = openPermKey === key;
                  const isSynth = isSyntheticEmail(row.email);
                  const displayIdent = formatAccountIdentifier(row.email, row.username);
                  const viewCount = countVisiblePages(matrix);

                  return (
                    <UserTableRowGroup
                      key={row.email}
                      row={row}
                      lang={lang}
                      role={role}
                      displayIdent={displayIdent}
                      isSynth={isSynth}
                      isSaved={isSaved}
                      isPwOpen={isPwOpen}
                      isPwRevealed={isPwRevealed}
                      knownSessionPw={knownSessionPw}
                      isPermOpen={isPermOpen}
                      viewCount={viewCount}
                      totalPages={PAGES.length}
                      onRoleChange={(r) => {
                        setDraftRoles((p) => ({ ...p, [key]: r }));
                        setDraftMatrices((p) => ({ ...p, [key]: defaultMatrixForPortalRole(r) }));
                      }}
                      onToggleRevealPw={() => toggleRevealPw(key)}
                      onTogglePw={() => togglePwPanel(key, knownSessionPw)}
                      onTogglePerm={() => togglePermPanel(key)}
                      onSave={() => handleSaveRow(row)}
                      onDelete={async () => {
                        onDeleteCustomPermission(row.email);
                        if (row.uid) await onDeleteStaffAdmin(row.uid, row.email);
                      }}
                      permPanel={renderPermissionGroups(key, role, matrix, row.pages)}
                      pwPanel={
                        <div className="rounded-xl border border-[#0B2D59]/25 bg-white p-3.5 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-[#0B2D59]">
                              <KeyRound className="w-3.5 h-3.5" />
                              <span>
                                {lang === 'de' ? 'Passwort-Verwaltung' : 'Parola Yönetimi'} ·{' '}
                                <span className="font-mono">{displayIdent}</span>
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => copyText(row.email, `id:${key}`)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-[#F8F9FA] border border-[#E2E5E9] rounded-lg text-[#525B68] hover:text-[#14181F] cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                              {copiedKey === `id:${key}`
                                ? '✓'
                                : lang === 'de'
                                ? 'Auth-ID kopieren'
                                : 'Giriş ID Kopyala'}
                            </button>
                          </div>

                          <p className="text-[11px] text-[#525B68] leading-relaxed">
                            {lang === 'de'
                              ? 'Aus Sicherheitsgründen werden bestehende Passwörter niemals im Klartext gespeichert. Sie können das Passwort hier mit dem aktuellen Passwort direkt ändern oder für E-Mail-Konten einen Reset-Link senden.'
                              : 'Güvenlik nedeniyle mevcut parolalar düz metin olarak saklanmaz ve sonradan okunamaz. Mevcut parolayı biliyorsanız aşağıdan yeni parola belirleyebilirsiniz.'}
                          </p>

                          {onAdminChangeUserPassword && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <div className="relative">
                                <input
                                  type={pwShowCurrent ? 'text' : 'password'}
                                  value={pwCurrent}
                                  onChange={(e) => setPwCurrent(e.target.value)}
                                  placeholder={lang === 'de' ? 'Aktuelles Passwort' : 'Mevcut Parola'}
                                  dir="ltr"
                                  className="w-full px-3 py-1.5 pe-8 text-xs bg-white border border-[#E2E5E9] rounded-xl"
                                />
                                <button
                                  type="button"
                                  onClick={() => setPwShowCurrent((v) => !v)}
                                  className="absolute inset-y-0 end-0 px-2 flex items-center text-[#525B68] hover:text-[#14181F] cursor-pointer"
                                >
                                  {pwShowCurrent ? (
                                    <EyeOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                              <div className="relative">
                                <input
                                  type={pwShowNext ? 'text' : 'password'}
                                  value={pwNext}
                                  onChange={(e) => setPwNext(e.target.value)}
                                  placeholder={
                                    lang === 'de' ? 'Neues Passwort (mind. 6)' : 'Yeni Parola (min. 6)'
                                  }
                                  dir="ltr"
                                  className="w-full px-3 py-1.5 pe-8 text-xs bg-white border border-[#E2E5E9] rounded-xl"
                                />
                                <button
                                  type="button"
                                  onClick={() => setPwShowNext((v) => !v)}
                                  className="absolute inset-y-0 end-0 px-2 flex items-center text-[#525B68] hover:text-[#14181F] cursor-pointer"
                                >
                                  {pwShowNext ? (
                                    <EyeOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                              <button
                                type="button"
                                disabled={pwBusy}
                                onClick={() => handleChangePasswordSubmit(row)}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B2D59] hover:bg-[#E3010B] rounded-xl cursor-pointer disabled:opacity-60"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                {pwBusy
                                  ? '…'
                                  : lang === 'de'
                                  ? 'Passwort ändern'
                                  : 'Parolayı Değiştir'}
                              </button>
                            </div>
                          )}

                          {!isSynth && onAdminSendPasswordReset && (
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await onAdminSendPasswordReset(row.email);
                                setPwFeedback({
                                  tone: ok ? 'ok' : 'err',
                                  text: ok
                                    ? lang === 'de'
                                      ? 'Reset-Link wurde per E-Mail gesendet.'
                                      : 'Parola sıfırlama bağlantısı e-posta adresine gönderildi.'
                                    : lang === 'de'
                                    ? 'Reset-Link konnte nicht gesendet werden.'
                                    : 'Sıfırlama bağlantısı gönderilemedi.',
                                });
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B2D59] bg-white border border-[#0B2D59]/30 rounded-xl hover:bg-[#EFF6FF] cursor-pointer"
                            >
                              <Mail className="w-3.5 h-3.5" />
                              {lang === 'de'
                                ? 'Passwort-Reset per E-Mail senden'
                                : 'E-Posta ile Parola Sıfırlama Gönder'}
                            </button>
                          )}

                          {isSynth && (
                            <p className="text-[11px] text-[#525B68]">
                              {lang === 'de'
                                ? 'Passwort komplett vergessen? In der Firebase Console (Authentication → Users) nach der obigen Auth-ID suchen und zurücksetzen.'
                                : 'Parola tamamen unutulduysa yukarıdaki Giriş ID’sini kopyalayıp Firebase Console → Authentication → Users bölümünden sıfırlayabilirsiniz.'}
                            </p>
                          )}

                          {pwFeedback && (
                            <p
                              className={`text-xs font-medium px-3 py-1.5 rounded-lg ${
                                pwFeedback.tone === 'ok'
                                  ? 'bg-[#DCFCE7] text-[#166534]'
                                  : 'bg-[#FEF2F2] text-[#B91C1C]'
                              }`}
                            >
                              {pwFeedback.text}
                            </p>
                          )}
                        </div>
                      }
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

interface PendingRequestRowsProps {
  req: AccessRequest;
  lang: Language;
  role: PortalRoleKey;
  viewCount: number;
  totalPages: number;
  isPermOpen: boolean;
  onRoleChange: (r: PortalRoleKey) => void;
  onTogglePerm: () => void;
  onApprove: () => void;
  onReject: () => void;
  onDelete: () => void;
  dropdownContent: React.ReactNode;
}

function PendingRequestRows({
  req,
  lang,
  role,
  viewCount,
  totalPages,
  isPermOpen,
  onRoleChange,
  onTogglePerm,
  onApprove,
  onReject,
  onDelete,
  dropdownContent,
}: PendingRequestRowsProps) {
  return (
    <>
      <tr className="bg-white hover:bg-[#FFFBEB]/40 transition-colors">
        <td className="px-4 py-2.5 align-middle">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-sm text-[#14181F]">{req.displayName}</span>
            <select
              value={role}
              onChange={(e) => onRoleChange(e.target.value as PortalRoleKey)}
              className="px-2 py-0.5 text-[11px] font-semibold border border-[#E2E5E9] rounded-lg bg-white"
            >
              {PORTAL_ROLE_LIST.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.labels[lang]}
                </option>
              ))}
            </select>
          </div>
          {req.note && <p className="text-[11px] text-[#525B68] mt-0.5 truncate max-w-xs">{req.note}</p>}
        </td>
        <td className="px-3 py-2.5 align-middle font-mono text-xs text-[#334155]" dir="ltr">
          {formatAccountIdentifier(req.email, req.username)}
        </td>
        <td className="px-3 py-2.5 align-middle">
          <button
            type="button"
            onClick={onTogglePerm}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
              isPermOpen
                ? 'bg-[#0B2D59] text-white border-[#0B2D59]'
                : 'bg-[#F8F9FA] text-[#14181F] border-[#E2E5E9] hover:bg-[#EEF2F6]'
            }`}
          >
            <span>
              {lang === 'de' ? `Rechte (${viewCount}/${totalPages})` : `İzinler (${viewCount}/${totalPages})`}
            </span>
            {isPermOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </td>
        <td className="px-4 py-2.5 align-middle text-right whitespace-nowrap">
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={onApprove}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-lg cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              {lang === 'de' ? 'OK' : 'Onayla'}
            </button>
            <button
              type="button"
              onClick={onReject}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] bg-[#FEF2F2] border border-[#E3010B]/30 rounded-lg cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              {lang === 'de' ? 'Nein' : 'Reddet'}
            </button>
            <button
              type="button"
              onClick={onDelete}
              title={lang === 'de' ? 'Löschen' : 'Sil'}
              className="p-1.5 text-[#E3010B] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </td>
      </tr>
      {isPermOpen && (
        <tr className="bg-[#F8FAFC]">
          <td colSpan={4} className="px-4 py-3 border-t border-[#E2E5E9]/70">
            {dropdownContent}
          </td>
        </tr>
      )}
    </>
  );
}

interface UserTableRowGroupProps {
  row: { email: string; name: string; role: PortalRoleKey };
  lang: Language;
  role: PortalRoleKey;
  displayIdent: string;
  isSynth: boolean;
  isSaved: boolean;
  isPwOpen: boolean;
  isPermOpen: boolean;
  viewCount: number;
  totalPages: number;
  onRoleChange: (r: PortalRoleKey) => void;
  onTogglePw: () => void;
  onTogglePerm: () => void;
  onSave: () => void;
  onDelete: () => void;
  permPanel: React.ReactNode;
  pwPanel: React.ReactNode;
  isPwRevealed: boolean;
  knownSessionPw?: string;
  onToggleRevealPw: () => void;
}

function UserTableRowGroup({
  row,
  lang,
  role,
  displayIdent,
  isSaved,
  isPwOpen,
  isPwRevealed,
  knownSessionPw,
  isPermOpen,
  viewCount,
  totalPages,
  onRoleChange,
  onToggleRevealPw,
  onTogglePw,
  onTogglePerm,
  onSave,
  onDelete,
  permPanel,
  pwPanel,
}: UserTableRowGroupProps) {
  return (
    <>
      <tr className="hover:bg-[#F8FAFC] transition-colors">
        {/* Col 1: Member Name + compact Role dropdown */}
        <td className="px-4 py-2.5 align-middle">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-sm text-[#14181F]">{row.name}</span>
            <select
              value={role}
              onChange={(e) => onRoleChange(e.target.value as PortalRoleKey)}
              className="px-2 py-0.5 text-[11px] font-semibold border border-[#E2E5E9] rounded-lg bg-white text-[#0B2D59]"
            >
              {PORTAL_ROLE_LIST.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.labels[lang]}
                </option>
              ))}
            </select>
          </div>
        </td>

        {/* Col 2: Benutzer */}
        <td className="px-3 py-2.5 align-middle font-mono text-xs text-[#334155]" dir="ltr">
          {displayIdent}
        </td>

        {/* Col 3: Parola (Eye = reveal/hide inline, Key = open password change panel) */}
        <td className="px-3 py-2.5 align-middle">
          <div className="inline-flex items-center gap-1">
            <span
              className={`px-2 py-1 text-xs font-mono rounded-lg border select-all ${
                isPwRevealed && knownSessionPw
                  ? 'bg-[#F0FDF4] text-[#166534] border-[#15803D]/35 font-semibold'
                  : 'bg-[#F8F9FA] text-[#334155] border-[#E2E5E9]'
              }`}
              dir="ltr"
            >
              {isPwRevealed && knownSessionPw ? knownSessionPw : '••••••'}
            </span>
            <button
              type="button"
              onClick={onToggleRevealPw}
              aria-label={
                isPwRevealed
                  ? lang === 'de'
                    ? 'Passwort verbergen'
                    : 'Parolayı gizle'
                  : lang === 'de'
                  ? 'Passwort anzeigen'
                  : 'Parolayı göster'
              }
              title={
                isPwRevealed
                  ? lang === 'de'
                    ? 'Passwort verbergen'
                    : 'Parolayı gizle'
                  : lang === 'de'
                  ? 'Aktuelles Passwort anzeigen'
                  : 'Aktüel parolayı göster'
              }
              className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                isPwRevealed
                  ? 'bg-[#0B2D59] text-white border-[#0B2D59]'
                  : 'bg-white text-[#334155] border-[#E2E5E9] hover:bg-[#EEF2F6]'
              }`}
            >
              {isPwRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={onTogglePw}
              aria-label={lang === 'de' ? 'Passwort ändern' : 'Parolayı değiştir'}
              title={lang === 'de' ? 'Passwort ändern' : 'Parolayı değiştir'}
              className={`p-1.5 rounded-lg border cursor-pointer transition-colors ${
                isPwOpen
                  ? 'bg-[#E3010B] text-white border-[#E3010B]'
                  : 'bg-white text-[#0B2D59] border-[#E2E5E9] hover:bg-[#FEF2F2] hover:text-[#E3010B]'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
            </button>
          </div>
        </td>

        {/* Col 4: Dropdown (collapsible main + sub-page checkboxes) */}
        <td className="px-3 py-2.5 align-middle">
          <button
            type="button"
            onClick={onTogglePerm}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
              isPermOpen
                ? 'bg-[#0B2D59] text-white border-[#0B2D59]'
                : role === 'member'
                ? 'bg-[#F0FDF4] text-[#166534] border-[#15803D]/30 hover:bg-[#DCFCE7]'
                : 'bg-white text-[#14181F] border-[#E2E5E9] hover:bg-[#F1F3F6]'
            }`}
          >
            <span>
              {lang === 'de'
                ? `Seiten (${viewCount}/${totalPages})`
                : `İzinler (${viewCount}/${totalPages})`}
            </span>
            {isPermOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </td>

        {/* Col 5: Save / Delete */}
        <td className="px-4 py-2.5 align-middle text-right whitespace-nowrap">
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={onSave}
              className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white rounded-lg cursor-pointer transition-colors ${
                isSaved ? 'bg-[#15803D]' : 'bg-[#0B2D59] hover:bg-[#E3010B]'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              {isSaved ? 'OK ✓' : 'OK'}
            </button>
            <button
              type="button"
              onClick={onDelete}
              title={lang === 'de' ? 'Löschen' : 'Sil'}
              className="p-1.5 text-[#E3010B] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </td>
      </tr>

      {isPwRevealed && !knownSessionPw && !isPwOpen && (
        <tr className="bg-[#FFFBEB]">
          <td colSpan={5} className="px-4 py-2 border-t border-[#B45309]/20">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E]">
              <span>
                {lang === 'de'
                  ? 'Dieses Passwort wurde bereits früher verschlüsselt in Firebase gespeichert und kann aus Sicherheitsgründen nicht ausgelesen werden. Nur in dieser Sitzung erstellte/geänderte Passwörter sind per Auge sichtbar.'
                  : 'Bu parola daha önce Firebase Auth içinde şifrelenerek (tek yönlü) saklandığı için güvenlik gereği geri okunamaz. Bu oturumda oluşturduğunuz veya değiştirdiğiniz parolalar göz simgesiyle görünür; değiştirmek için anahtar simgesine tıklayın.'}
              </span>
              <button
                type="button"
                onClick={onTogglePw}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-white border border-[#B45309]/35 rounded-lg text-[#0B2D59] hover:bg-[#FEF3C7] cursor-pointer shrink-0"
              >
                <KeyRound className="w-3 h-3" />
                {lang === 'de' ? 'Passwort ändern' : 'Parolayı Değiştir'}
              </button>
            </div>
          </td>
        </tr>
      )}

      {isPwOpen && (
        <tr className="bg-[#F8FAFC]">
          <td colSpan={5} className="px-4 py-3 border-t border-[#E2E5E9]/70">
            {pwPanel}
          </td>
        </tr>
      )}

      {isPermOpen && (
        <tr className="bg-[#F8FAFC]">
          <td colSpan={5} className="px-4 py-3 border-t border-[#E2E5E9]/70">
            {permPanel}
          </td>
        </tr>
      )}
    </>
  );
}
