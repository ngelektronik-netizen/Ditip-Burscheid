export type Language = 'tr' | 'de' | 'ar';

export type NavTab =
  | 'home'
  | 'board'
  | 'qibla'
  | 'vorstand'
  | 'women'
  | 'youth'
  | 'gallery'
  | 'members'
  | 'kasse'
  | 'finanz'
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

export type CommitteeGroup = 'board' | 'audit' | 'advisory' | 'women_board' | 'youth_board';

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
  | 'audit'
  | 'advisory'
  | 'women'
  | 'youth'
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
  staffRole?: 'developer' | 'admin' | 'manager' | 'treasurer';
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

export interface SkrAccountOption {
  code: string;
  label: string;
  range: string;
}

export const SKR_ACCOUNTS: SkrAccountOption[] = [
  { code: '2000', range: '2000–', label: 'Ideeller Bereich' },
  { code: '3200', range: '3200–', label: 'Ertragsneutrale Posten' },
  { code: '4000', range: '4000–', label: 'Vermögensverwaltung' },
  { code: '5000', range: '5000–', label: 'Zweckbetrieb Sport' },
  { code: '6000', range: '6000–', label: 'Weitere Zweckbetriebe' },
  { code: '7000', range: '7000–', label: 'Wirtschaftlicher Geschäftsbetrieb Sport' },
  { code: '8000', range: '8000–', label: 'Sonstige wirtschaftliche Geschäftsbetriebe' },
  { code: '9000', range: '9000–', label: 'Statistikkonten' },
];

export function getDefaultAccountCode(category: TransactionCategory): string {
  switch (category) {
    case 'kermes_sales':
      return '8000';
    case 'education_expense':
      return '6000';
    case 'contribution_cash':
    case 'contribution_bank':
    case 'donation':
    case 'other_income':
    case 'building_expense':
    case 'staff_expense':
    case 'admin_expense':
    case 'other_expense':
    default:
      return '2000';
  }
}

export function getSkrAccountLabel(code: string): string {
  const found = SKR_ACCOUNTS.find((a) => a.code === code);
  return found ? `${found.range} ${found.label}` : `${code}–`;
}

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
  resolvedUrlTr?: string;
  resolvedUrlDe?: string;
  hutbeNumberTr?: number;
  hutbeNumberDe?: number;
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
  accountCode?: string;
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

export type BranchType = 'women' | 'youth';

export interface BranchSaleItem {
  id: string;
  branch: BranchType;
  itemName: string;
  quantity: number;
  unitPrice: number;
  total: number;
  date: string;
  note?: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface BranchActivity {
  id: string;
  branch: BranchType;
  title: string;
  date: string;
  time?: string;
  location?: string;
  description?: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface BranchChatMessage {
  id: string;
  branch: BranchType;
  authorUid: string;
  authorName: string;
  text: string;
  createdAtIso: string;
  createdAt?: unknown;
}
