export type Language = 'tr' | 'de' | 'ar';

export type NavTab =
  | 'home'
  | 'board'
  | 'qibla'
  | 'vorstand'
  | 'gallery'
  | 'members'
  | 'kasse'
  | 'reports'
  | 'association'
  | 'profile'
  | 'revisions'
  | 'access';

export type KasseSubTab =
  | 'all'
  | 'tea_house'
  | 'contribution_bank'
  | 'contribution_cash'
  | 'donation'
  | 'expenses'
  | 'finanzamt'
  | 'reports'
  | 'stats';

export type HomeSubTab = 'board' | 'prayers' | 'religious' | 'association' | 'gallery';

export type MembersSubTab = 'list' | 'profile';

export type CommitteeGroup = 'board' | 'audit' | 'advisory';

export interface CommitteeMember {
  id: string;
  group: CommitteeGroup;
  roleTitle: string;
  fullName: string;
  phone?: string;
  email?: string;
  duties?: string;
  photoDataUrl?: string;
}

export interface GalleryPhoto {
  id: string;
  title: string;
  category: 'mosque' | 'event' | 'kermes' | 'youth' | 'community';
  date: string;
  caption?: string;
  dataUrl: string;
}

export type AppRole = 'developer' | 'admin' | 'manager' | 'treasurer' | 'member' | 'guest';

export type StaffRole = 'developer' | 'admin' | 'manager' | 'treasurer';

export type PermissionPage =
  | 'home'
  | 'board'
  | 'qibla'
  | 'vorstand'
  | 'gallery'
  | 'members'
  | 'kasse'
  | 'reports'
  | 'association'
  | 'profile';

export interface GranularPagePermission {
  view: boolean;
  edit: boolean;
}

export type PagePermissionMap = Partial<Record<PermissionPage, GranularPagePermission>>;

export interface CustomUserPermission {
  email: string;
  uid?: string;
  displayName?: string;
  canApproveLogins: boolean;
  pages: PagePermissionMap;
  updatedAt: string;
}

export interface RevisionEntry {
  id: string;
  timestamp: string;
  userEmail: string;
  userName: string;
  userRole: string;
  action: string;
  summary: string;
  snapshot: {
    publicConfig: PublicConfig;
    privateConfig?: PrivateConfig;
    committees: CommitteeMember[];
    themeMap: Record<string, unknown>;
    tabOrder: NavTab[];
    kasseSubOrder: KasseSubTab[];
    committeeOrder: CommitteeGroup[];
    customPermissions: Record<string, CustomUserPermission>;
  };
}

export interface AccessRequest {
  id: string;
  uid: string;
  email: string;
  username?: string;
  displayName: string;
  note?: string;
  requestedRole?: string;
  requestedPages?: PermissionPage[];
  status: 'pending' | 'approved' | 'rejected';
  allowedPages: PermissionPage[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MonthKey = '01' | '02' | '03' | '04' | '05' | '06' | '07' | '08' | '09' | '10' | '11' | '12';

export const MONTH_KEYS: MonthKey[] = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];

export type PaymentMethod = 'cash' | 'bank';

export type MemberStatus = 'active' | 'family' | 'honorary' | 'inactive';

export type AnnouncementCategory = 'news' | 'event' | 'prayer' | 'kermes' | 'youth' | 'urgent';

export type EventCategory = 'religious' | 'kermes' | 'youth' | 'women' | 'meeting' | 'education';

export type TransactionType = 'income' | 'expense';

export type IncomeCategory =
  | 'tea_house'
  | 'contribution_cash'
  | 'contribution_bank'
  | 'donation'
  | 'kermes_sales'
  | 'other_income';

export type ExpenseCategory =
  | 'canteen_expense'
  | 'building_expense'
  | 'staff_expense'
  | 'admin_expense'
  | 'education_expense'
  | 'other_expense';

export type TransactionCategory = IncomeCategory | ExpenseCategory;

export const INCOME_CATEGORIES: IncomeCategory[] = [
  'tea_house',
  'contribution_cash',
  'contribution_bank',
  'donation',
  'kermes_sales',
  'other_income',
];

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'canteen_expense',
  'building_expense',
  'staff_expense',
  'admin_expense',
  'education_expense',
  'other_expense',
];

export interface PrayerTimes {
  fajr: string;
  sunrise: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
  jumuah1: string;
  jumuah2: string;
}

export interface PublicConfig {
  clubName: string;
  legalName: string;
  street: string;
  postalCity: string;
  phone: string;
  publicEmail: string;
  openingHours: string;
  iban: string;
  bic: string;
  bankName: string;
  funeralFundNote: string;
  prayerCity: string;
  prayerTimes: PrayerTimes;
  updatedAt?: unknown;
}

export interface PrivateConfig {
  steuernummer: string;
  finanzamt: string;
  vereinsregister: string;
  amtsgericht: string;
  freistellungDatum: string;
  freistellungZeitraum: string;
  beguenstigterZweck: string;
  satzungDatum: string;
  vorsitzenderName: string;
  kassiererName: string;
  imamName: string;
  updatedAt?: unknown;
}

export type AnnouncementPriority = 'white' | 'yellow' | 'red';

export interface NotifyChannels {
  push?: boolean;
  whatsapp?: boolean;
  email?: boolean;
}

export interface HutbeConfig {
  urlTr: string;
  urlDe: string;
  titleTr: string;
  titleDe: string;
  bodyTr: string;
  bodyDe: string;
  date: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  titleDe?: string;
  bodyDe?: string;
  priority?: AnnouncementPriority;
  category: AnnouncementCategory;
  date: string;
  pinned: boolean;
  authorName?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommunityEvent {
  id: string;
  title: string;
  category: EventCategory;
  date: string;
  time?: string;
  location?: string;
  description?: string;
  reminders?: string[];
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Member {
  id: string;
  memberNo?: string;
  fullName: string;
  sortKey: string;
  phone?: string;
  address?: string;
  birthDate?: string;
  email?: string;
  joinDate?: string;
  status: MemberStatus;
  monthlyFee: number;
  paymentMethod: PaymentMethod;
  biography?: string;
  hasPhoto: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MemberYearPayment {
  id: string;
  memberId: string;
  year: number;
  months: Partial<Record<MonthKey, boolean>>;
  updatedAt?: unknown;
}

export interface CashTransaction {
  id: string;
  type: TransactionType;
  category: TransactionCategory;
  date: string;
  year: number;
  month: number;
  amount: number;
  paymentMethod: PaymentMethod;
  description?: string;
  personName?: string;
  memberId?: string;
  notes?: string;
  receiptId?: string;
  receiptNo?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReceiptRecord {
  id: string;
  transactionId: string;
  receiptNo?: string;
  date: string;
  year: number;
  category?: string;
  amount: number;
  description?: string;
  imageDataUrl: string;
  fileName?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SyncLog {
  id: string;
  status: 'success' | 'exported' | 'unconfigured' | 'error';
  commitSha?: string;
  targetRepo?: string;
  summary?: string;
  memberCount: number;
  txCount: number;
  createdBy: string;
  createdAt?: unknown;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  displayName: string;
  role: 'developer' | 'admin' | 'manager' | 'treasurer' | 'kassa' | 'board';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GitHubSyncStatus {
  configured: boolean;
  repo: string | null;
  branch: string | null;
}
