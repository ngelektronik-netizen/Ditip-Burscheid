import type { Language, PagePermissionMap, PermissionPage } from '../types';

export const SYNTHETIC_EMAIL_DOMAIN = 'users.ditib-burscheid.internal';

export type PortalRoleKey =
  | 'member'
  | 'manager'
  | 'audit'
  | 'advisory'
  | 'kasse'
  | 'finanz'
  | 'admin'
  | 'developer'
  | 'president'
  | 'women'
  | 'youth';

export type LegacyOrPortalRole = PortalRoleKey | 'treasurer' | 'kassa' | 'board' | 'guest';

export interface PortalRoleOption {
  key: PortalRoleKey;
  labels: Record<Language, string>;
  defaultPages: PermissionPage[];
  isStaffAdminDoc: boolean;
  firestoreAdminRole?: 'developer' | 'admin' | 'manager' | 'treasurer';
  canApproveLogins: boolean;
}

export const PORTAL_ROLE_LIST: PortalRoleOption[] = [
  {
    key: 'member',
    labels: { tr: 'Üye', de: 'Mitglied', ar: 'عضو' },
    defaultPages: ['home', 'members', 'vorstand'],
    isStaffAdminDoc: false,
    canApproveLogins: false,
  },
  {
    key: 'manager',
    labels: { tr: 'Yönetici', de: 'Yönetici (Vorstand)', ar: 'إداري' },
    defaultPages: ['home', 'board', 'vorstand', 'audit', 'advisory', 'women', 'youth', 'gallery', 'members', 'association', 'profile'],
    isStaffAdminDoc: true,
    firestoreAdminRole: 'manager',
    canApproveLogins: false,
  },
  {
    key: 'audit',
    labels: { tr: 'Denetleme', de: 'Denetleme (Revision)', ar: 'الرقابة' },
    defaultPages: ['home', 'board', 'vorstand', 'audit', 'advisory', 'women', 'youth', 'gallery', 'members', 'kasse', 'reports', 'association', 'profile'],
    isStaffAdminDoc: false,
    canApproveLogins: false,
  },
  {
    key: 'advisory',
    labels: { tr: 'Danışma', de: 'Danışma (Beirat)', ar: 'المجلس الاستشاري' },
    defaultPages: ['home', 'board', 'vorstand', 'audit', 'advisory', 'women', 'youth', 'gallery', 'association', 'profile'],
    isStaffAdminDoc: false,
    canApproveLogins: false,
  },
  {
    key: 'kasse',
    labels: { tr: 'Kasse', de: 'Kasse (Kassenwart)', ar: 'الصندوق' },
    defaultPages: ['home', 'vorstand', 'members', 'kasse'],
    isStaffAdminDoc: true,
    firestoreAdminRole: 'treasurer',
    canApproveLogins: false,
  },
  {
    key: 'finanz',
    labels: { tr: 'Finanz', de: 'Finanz (Finanzwesen)', ar: 'المالية' },
    defaultPages: ['home', 'vorstand', 'members', 'finanz', 'reports'],
    isStaffAdminDoc: true,
    firestoreAdminRole: 'treasurer',
    canApproveLogins: false,
  },
  {
    key: 'admin',
    labels: { tr: 'Admin', de: 'Admin', ar: 'أدمن' },
    defaultPages: ['home', 'vorstand', 'women', 'youth', 'kasse', 'finanz', 'reports', 'members', 'revisions', 'access'],
    isStaffAdminDoc: true,
    firestoreAdminRole: 'admin',
    canApproveLogins: true,
  },
  {
    key: 'developer',
    labels: { tr: 'Geliştirici', de: 'Entwickler', ar: 'مطوّر' },
    defaultPages: ['home', 'vorstand', 'women', 'youth', 'kasse', 'finanz', 'reports', 'members', 'revisions', 'access'],
    isStaffAdminDoc: true,
    firestoreAdminRole: 'developer',
    canApproveLogins: true,
  },
  {
    key: 'president',
    labels: { tr: 'Başkan', de: 'Başkan (Vorsitz)', ar: 'الرئيس' },
    defaultPages: ['home', 'vorstand', 'women', 'youth', 'kasse', 'finanz', 'reports', 'members', 'revisions', 'access'],
    isStaffAdminDoc: true,
    firestoreAdminRole: 'admin',
    canApproveLogins: true,
  },
  {
    key: 'women',
    labels: { tr: 'K-Kolları', de: 'K-Kolları (Frauen)', ar: 'فرع النساء' },
    defaultPages: ['home', 'board', 'women', 'gallery', 'members', 'association', 'profile'],
    isStaffAdminDoc: false,
    canApproveLogins: false,
  },
  {
    key: 'youth',
    labels: { tr: 'G-Kolları', de: 'G-Kolları (Jugend)', ar: 'فرع الشباب' },
    defaultPages: ['home', 'board', 'youth', 'gallery', 'members', 'association', 'profile'],
    isStaffAdminDoc: false,
    canApproveLogins: false,
  },
];

export const PORTAL_ROLE_MAP: Record<PortalRoleKey, PortalRoleOption> = PORTAL_ROLE_LIST.reduce(
  (acc, item) => {
    acc[item.key] = item;
    return acc;
  },
  {} as Record<PortalRoleKey, PortalRoleOption>,
);

const TURKISH_CHAR_MAP: Record<string, string> = {
  ç: 'c',
  Ç: 'c',
  ğ: 'g',
  Ğ: 'g',
  ı: 'i',
  İ: 'i',
  ö: 'o',
  Ö: 'o',
  ş: 's',
  Ş: 's',
  ü: 'u',
  Ü: 'u',
  ä: 'ae',
  Ä: 'ae',
  ß: 'ss',
};

export function sanitizeUsername(raw: string): string {
  const mapped = raw
    .trim()
    .split('')
    .map((ch) => TURKISH_CHAR_MAP[ch] ?? ch)
    .join('');
  return mapped
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 32);
}

export function usernameToSyntheticEmail(username: string): string {
  const clean = sanitizeUsername(username);
  return `${clean}@${SYNTHETIC_EMAIL_DOMAIN}`;
}

export function isSyntheticEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase().endsWith(`@${SYNTHETIC_EMAIL_DOMAIN}`);
}

export function syntheticEmailToUsername(email?: string | null): string {
  if (!email) return '';
  const lower = email.trim().toLowerCase();
  const suffix = `@${SYNTHETIC_EMAIL_DOMAIN}`;
  if (!lower.endsWith(suffix)) return lower;
  return lower.slice(0, -suffix.length);
}

export function formatAccountIdentifier(email?: string | null, username?: string | null): string {
  if (username && username.trim()) return `@${sanitizeUsername(username)}`;
  if (!email) return '';
  if (isSyntheticEmail(email)) return `@${syntheticEmailToUsername(email)}`;
  return email.trim().toLowerCase();
}

export function normalizePortalRole(raw?: string | null): PortalRoleKey {
  const r = (raw || 'member').trim().toLowerCase();
  if (r === 'developer' || r === 'gelistirici' || r === 'geliştirici' || r === 'entwickler') return 'developer';
  if (r === 'admin') return 'admin';
  if (r === 'president' || r === 'baskan' || r === 'başkan') return 'president';
  if (r === 'audit' || r === 'denetleme') return 'audit';
  if (r === 'advisory' || r === 'danisma' || r === 'danışma') return 'advisory';
  if (r === 'women' || r === 'k-kollari' || r === 'k_kollari' || r === 'kadin' || r === 'k-kolları') return 'women';
  if (r === 'youth' || r === 'g-kollari' || r === 'g_kollari' || r === 'genclik' || r === 'g-kolları') return 'youth';
  if (r === 'manager' || r === 'board' || r === 'yonetici' || r === 'yönetici' || r === 'vorstand') return 'manager';
  if (r === 'finanz' || r === 'finans') return 'finanz';
  if (r === 'kasse' || r === 'kasa' || r === 'kassa' || r === 'kase' || r === 'treasurer') return 'kasse';
  return 'member';
}

export function formatPortalRoleLabel(role: string | undefined | null, lang: Language): string {
  const raw = (role || 'member').trim().toLowerCase();
  if (raw === 'guest') {
    return lang === 'de' ? 'Gast' : lang === 'ar' ? 'زائر' : 'Misafir';
  }
  const key = normalizePortalRole(raw);
  return PORTAL_ROLE_MAP[key].labels[lang];
}

export function getPortalRoleOption(role?: string | null): PortalRoleOption {
  return PORTAL_ROLE_MAP[normalizePortalRole(role)];
}

export function defaultMatrixForPortalRole(role: PortalRoleKey): PagePermissionMap {
  if (role === 'developer' || role === 'admin' || role === 'president') {
    return {
      home: { view: true, edit: true },
      vorstand: { view: true, edit: true },
      women: { view: true, edit: true },
      youth: { view: true, edit: true },
      kasse: { view: true, edit: true },
      finanz: { view: true, edit: true },
      reports: { view: true, edit: true },
      members: { view: true, edit: true },
      revisions: { view: true, edit: true },
      access: { view: true, edit: true },
    };
  }
  if (role === 'manager') {
    return {
      home: { view: true, edit: true },
      vorstand: { view: true, edit: true },
      women: { view: true, edit: true },
      youth: { view: true, edit: true },
      kasse: { view: true, edit: false },
      finanz: { view: true, edit: false },
      reports: { view: false, edit: false },
      members: { view: true, edit: true },
      revisions: { view: false, edit: false },
      access: { view: false, edit: false },
    };
  }
  if (role === 'kasse') {
    return {
      home: { view: true, edit: false },
      vorstand: { view: true, edit: false },
      women: { view: false, edit: false },
      youth: { view: false, edit: false },
      kasse: { view: true, edit: true },
      finanz: { view: false, edit: false },
      reports: { view: false, edit: false },
      members: { view: true, edit: false },
      revisions: { view: false, edit: false },
      access: { view: false, edit: false },
    };
  }
  if (role === 'finanz') {
    return {
      home: { view: true, edit: false },
      vorstand: { view: true, edit: false },
      women: { view: false, edit: false },
      youth: { view: false, edit: false },
      kasse: { view: false, edit: false },
      finanz: { view: true, edit: true },
      reports: { view: true, edit: true },
      members: { view: true, edit: false },
      revisions: { view: false, edit: false },
      access: { view: false, edit: false },
    };
  }
  if (role === 'audit') {
    return {
      home: { view: true, edit: false },
      vorstand: { view: true, edit: false },
      women: { view: true, edit: false },
      youth: { view: true, edit: false },
      kasse: { view: true, edit: false },
      finanz: { view: true, edit: false },
      reports: { view: true, edit: false },
      members: { view: true, edit: false },
      revisions: { view: true, edit: false },
      access: { view: false, edit: false },
    };
  }
  if (role === 'advisory') {
    return {
      home: { view: true, edit: false },
      vorstand: { view: true, edit: false },
      women: { view: true, edit: false },
      youth: { view: true, edit: false },
      kasse: { view: false, edit: false },
      finanz: { view: false, edit: false },
      reports: { view: false, edit: false },
      members: { view: false, edit: false },
      revisions: { view: false, edit: false },
      access: { view: false, edit: false },
    };
  }
  if (role === 'women') {
    return {
      home: { view: true, edit: false },
      vorstand: { view: true, edit: false },
      women: { view: true, edit: true },
      youth: { view: false, edit: false },
      kasse: { view: false, edit: false },
      finanz: { view: false, edit: false },
      reports: { view: false, edit: false },
      members: { view: true, edit: false },
      revisions: { view: false, edit: false },
      access: { view: false, edit: false },
    };
  }
  if (role === 'youth') {
    return {
      home: { view: true, edit: false },
      vorstand: { view: true, edit: false },
      women: { view: false, edit: false },
      youth: { view: true, edit: true },
      kasse: { view: false, edit: false },
      finanz: { view: false, edit: false },
      reports: { view: false, edit: false },
      members: { view: true, edit: false },
      revisions: { view: false, edit: false },
      access: { view: false, edit: false },
    };
  }
  return {
    home: { view: true, edit: false },
    'home:board': { view: true, edit: false },
    'home:prayers': { view: true, edit: false },
    'home:religious': { view: true, edit: false },
    'home:association': { view: true, edit: false },
    'home:gallery': { view: true, edit: false },
    vorstand: { view: true, edit: false },
    'vorstand:board': { view: true, edit: false },
    'vorstand:audit': { view: true, edit: false },
    'vorstand:advisory': { view: true, edit: false },
    'vorstand:women_board': { view: true, edit: false },
    'vorstand:youth_board': { view: true, edit: false },
    women: { view: false, edit: false },
    youth: { view: false, edit: false },
    kasse: { view: false, edit: false },
    finanz: { view: false, edit: false },
    reports: { view: false, edit: false },
    members: { view: true, edit: false },
    'members:list': { view: true, edit: false },
    'members:profile': { view: true, edit: false },
    revisions: { view: false, edit: false },
    access: { view: false, edit: false },
  };
}
