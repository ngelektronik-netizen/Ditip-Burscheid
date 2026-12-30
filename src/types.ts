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

export type HomeSubTab = 'board' | 'prayers' | 'religious' | 'quran' | 'association' | 'gallery' | 'memorial';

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
  | 'finanz'
  | 'reports'
  | 'association'
  | 'profile'
  | 'revisions'
  | 'access';

export interface GranularPagePermission {
  view: boolean;
  edit: boolean;
}

export type PagePermissionMap = Partial<Record<string, GranularPagePermission>>;

export interface CustomUserPermission {
  email: string;
  uid?: string;
  username?: string;
  displayName?: string;
  displayRole?: string;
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
  labelTr: string;
  range: string;
  kostenartDe: string;
  kostenartTr: string;
  kostengruppeDe: string;
  kostengruppeTr: string;
  kostenkategorieDe: string;
  kostenkategorieTr: string;
  defaultSachkonto: string;
}

export const SKR_ACCOUNTS: SkrAccountOption[] = [
  {
    code: '2000',
    range: '2000–',
    label: 'Ideeller Bereich',
    labelTr: 'Dernek / İdeal Faaliyet Alanı',
    kostenartDe: 'Beiträge, Spenden & Betriebskosten',
    kostenartTr: 'Aidat, Bağış ve İşletme Giderleri',
    kostengruppeDe: 'Ideeller Betrieb',
    kostengruppeTr: 'İdeal Faaliyet',
    kostenkategorieDe: 'Ideeller Bereich',
    kostenkategorieTr: 'İdeal Alan (Dernek)',
    defaultSachkonto: '2110',
  },
  {
    code: '3200',
    range: '3200–',
    label: 'Ertragsneutrale Posten',
    labelTr: 'Gelirden Bağımsız Kalemler',
    kostenartDe: 'Durchlaufende Posten / Rücklagen',
    kostenartTr: 'Emanet / Yedek Kalemler',
    kostengruppeDe: 'Ertragsneutral',
    kostengruppeTr: 'Gelir Dışı',
    kostenkategorieDe: 'Ertragsneutrale Posten',
    kostenkategorieTr: 'Gelirden Bağımsız',
    defaultSachkonto: '3200',
  },
  {
    code: '4000',
    range: '4000–',
    label: 'Vermögensverwaltung',
    labelTr: 'Malvarlığı Yönetimi',
    kostenartDe: 'Miete / Zinsen / Kapital',
    kostenartTr: 'Kira / Faiz / Sermaye',
    kostengruppeDe: 'Vermögen',
    kostengruppeTr: 'Malvarlığı',
    kostenkategorieDe: 'Vermögensverwaltung',
    kostenkategorieTr: 'Malvarlığı Yönetimi',
    defaultSachkonto: '4000',
  },
  {
    code: '5000',
    range: '5000–',
    label: 'Zweckbetrieb Sport',
    labelTr: 'Amaçlı Faaliyet (Spor)',
    kostenartDe: 'Sportbetrieb',
    kostenartTr: 'Spor Faaliyeti',
    kostengruppeDe: 'Zweckbetrieb Sport',
    kostengruppeTr: 'Spor Amaçlı İşletme',
    kostenkategorieDe: 'Zweckbetrieb Sport',
    kostenkategorieTr: 'Amaçlı Faaliyet (Spor)',
    defaultSachkonto: '5000',
  },
  {
    code: '6000',
    range: '6000–',
    label: 'Weitere Zweckbetriebe',
    labelTr: 'Diğer Amaçlı Faaliyetler (Eğitim / Gençlik)',
    kostenartDe: 'Bildung, Unterricht & Jugend',
    kostenartTr: 'Eğitim, Ders ve Gençlik',
    kostengruppeDe: 'Zweckbetrieb Bildung',
    kostengruppeTr: 'Eğitim Amaçlı İşletme',
    kostenkategorieDe: 'Weitere Zweckbetriebe',
    kostenkategorieTr: 'Diğer Amaçlı Faaliyetler',
    defaultSachkonto: '6110',
  },
  {
    code: '7000',
    range: '7000–',
    label: 'Wirtschaftlicher Geschäftsbetrieb Sport',
    labelTr: 'Ticari İşletme (Spor)',
    kostenartDe: 'Wirtschaftlich Sport',
    kostenartTr: 'Ticari Spor',
    kostengruppeDe: 'Wirtsch. Betrieb Sport',
    kostengruppeTr: 'Ticari Spor İşletmesi',
    kostenkategorieDe: 'Wirtschaftl. Betrieb Sport',
    kostenkategorieTr: 'Ticari İşletme (Spor)',
    defaultSachkonto: '7000',
  },
  {
    code: '8000',
    range: '8000–',
    label: 'Sonstige wirtschaftliche Geschäftsbetriebe',
    labelTr: 'Diğer Ticari Faaliyetler (Kermes / Satış)',
    kostenartDe: 'Kermes, Verkauf & Gastronomie',
    kostenartTr: 'Kermes, Satış ve Gastronomi',
    kostengruppeDe: 'Veranstaltung & Verkauf',
    kostengruppeTr: 'Etkinlik ve Satış',
    kostenkategorieDe: 'Sonstige wirtsch. Betriebe',
    kostenkategorieTr: 'Ticari Faaliyet',
    defaultSachkonto: '8110',
  },
  {
    code: '9000',
    range: '9000–',
    label: 'Statistikkonten',
    labelTr: 'İstatistik Hesapları',
    kostenartDe: 'Statistische Buchung',
    kostenartTr: 'İstatistiksel Kayıt',
    kostengruppeDe: 'Statistik',
    kostengruppeTr: 'İstatistik',
    kostenkategorieDe: 'Statistikkonten',
    kostenkategorieTr: 'İstatistik Hesapları',
    defaultSachkonto: '9000',
  },
];

export interface ResolvedKontenInfo {
  kontenklasse: string;
  kontenklasseRange: string;
  sachkonto: string;
  kostenartDe: string;
  kostenartTr: string;
  kostengruppeDe: string;
  kostengruppeTr: string;
  kostenkategorieDe: string;
  kostenkategorieTr: string;
}

const CATEGORY_KONTEN_DEFAULTS: Record<TransactionCategory, ResolvedKontenInfo> = {
  contribution_cash: {
    kontenklasse: '2000',
    kontenklasseRange: '2000–',
    sachkonto: '2110',
    kostenartDe: 'Mitgliedsbeitrag (Bar)',
    kostenartTr: 'Üye Aidatı (Elden)',
    kostengruppeDe: 'Mitgliedsbeiträge',
    kostengruppeTr: 'Üyelik Aidatları',
    kostenkategorieDe: 'Ideeller Bereich',
    kostenkategorieTr: 'İdeal Alan (Dernek)',
  },
  contribution_bank: {
    kontenklasse: '2000',
    kontenklasseRange: '2000–',
    sachkonto: '2120',
    kostenartDe: 'Mitgliedsbeitrag (Bank)',
    kostenartTr: 'Üye Aidatı (Banka)',
    kostengruppeDe: 'Mitgliedsbeiträge',
    kostengruppeTr: 'Üyelik Aidatları',
    kostenkategorieDe: 'Ideeller Bereich',
    kostenkategorieTr: 'İdeal Alan (Dernek)',
  },
  donation: {
    kontenklasse: '2000',
    kontenklasseRange: '2000–',
    sachkonto: '2210',
    kostenartDe: 'Geldspende',
    kostenartTr: 'Bağış',
    kostengruppeDe: 'Spenden / Zuwendungen',
    kostengruppeTr: 'Bağışlar',
    kostenkategorieDe: 'Ideeller Bereich',
    kostenkategorieTr: 'İdeal Alan (Dernek)',
  },
  other_income: {
    kontenklasse: '2000',
    kontenklasseRange: '2000–',
    sachkonto: '2900',
    kostenartDe: 'Sonstige Einnahmen',
    kostenartTr: 'Diğer Gelirler',
    kostengruppeDe: 'Sonstige Erlöse',
    kostengruppeTr: 'Diğer Gelirler',
    kostenkategorieDe: 'Ideeller Bereich',
    kostenkategorieTr: 'İdeal Alan (Dernek)',
  },
  building_expense: {
    kontenklasse: '2000',
    kontenklasseRange: '2000–',
    sachkonto: '2510',
    kostenartDe: 'Raum- & Nebenkosten',
    kostenartTr: 'Bina, Kira ve Faturalar',
    kostengruppeDe: 'Betriebskosten',
    kostengruppeTr: 'İşletme Giderleri',
    kostenkategorieDe: 'Ideeller Bereich',
    kostenkategorieTr: 'İdeal Alan (Dernek)',
  },
  staff_expense: {
    kontenklasse: '2000',
    kontenklasseRange: '2000–',
    sachkonto: '2610',
    kostenartDe: 'Personal- & Honorarkosten',
    kostenartTr: 'Personel Giderleri',
    kostengruppeDe: 'Personal & Honorare',
    kostengruppeTr: 'Personel ve Ücretler',
    kostenkategorieDe: 'Ideeller Bereich',
    kostenkategorieTr: 'İdeal Alan (Dernek)',
  },
  admin_expense: {
    kontenklasse: '2000',
    kontenklasseRange: '2000–',
    sachkonto: '2710',
    kostenartDe: 'Verwaltungskosten',
    kostenartTr: 'Yönetim ve Büro Giderleri',
    kostengruppeDe: 'Verwaltung',
    kostengruppeTr: 'Yönetim',
    kostenkategorieDe: 'Ideeller Bereich',
    kostenkategorieTr: 'İdeal Alan (Dernek)',
  },
  other_expense: {
    kontenklasse: '2000',
    kontenklasseRange: '2000–',
    sachkonto: '2890',
    kostenartDe: 'Sonstige Ausgaben',
    kostenartTr: 'Diğer Giderler',
    kostengruppeDe: 'Sonstige Kosten',
    kostengruppeTr: 'Diğer Masraflar',
    kostenkategorieDe: 'Ideeller Bereich',
    kostenkategorieTr: 'İdeal Alan (Dernek)',
  },
  education_expense: {
    kontenklasse: '6000',
    kontenklasseRange: '6000–',
    sachkonto: '6110',
    kostenartDe: 'Bildung & Unterricht',
    kostenartTr: 'Eğitim ve Ders Giderleri',
    kostengruppeDe: 'Zweckbetrieb Bildung',
    kostengruppeTr: 'Eğitim Faaliyetleri',
    kostenkategorieDe: 'Weitere Zweckbetriebe',
    kostenkategorieTr: 'Diğer Amaçlı Faaliyetler',
  },
  kermes_sales: {
    kontenklasse: '8000',
    kontenklasseRange: '8000–',
    sachkonto: '8110',
    kostenartDe: 'Kermes & Verkauf',
    kostenartTr: 'Kermes ve Satış',
    kostengruppeDe: 'Veranstaltung & Verkauf',
    kostengruppeTr: 'Etkinlik ve Satış',
    kostenkategorieDe: 'Sonstige wirtsch. Betriebe',
    kostenkategorieTr: 'Ticari Faaliyet',
  },
  tea_house: {
    kontenklasse: '8000',
    kontenklasseRange: '8000–',
    sachkonto: '8210',
    kostenartDe: 'Teestube-Einnahmen',
    kostenartTr: 'Çay Ocağı Geliri',
    kostengruppeDe: 'Teestube / Gastronomie',
    kostengruppeTr: 'Çay Ocağı / İkram',
    kostenkategorieDe: 'Sonstige wirtsch. Betriebe',
    kostenkategorieTr: 'Ticari Faaliyet',
  },
  canteen_expense: {
    kontenklasse: '8000',
    kontenklasseRange: '8000–',
    sachkonto: '8510',
    kostenartDe: 'Wareneinkauf Teestube',
    kostenartTr: 'Çay Ocağı Mal Alımı',
    kostengruppeDe: 'Teestube / Gastronomie',
    kostengruppeTr: 'Çay Ocağı / İkram',
    kostenkategorieDe: 'Sonstige wirtsch. Betriebe',
    kostenkategorieTr: 'Ticari Faaliyet',
  },
};

export function getDefaultAccountCode(category: TransactionCategory): string {
  return CATEGORY_KONTEN_DEFAULTS[category]?.kontenklasse || '2000';
}

export function getKontenklasseCode(
  explicitCode?: string | null,
  category?: TransactionCategory,
): string {
  const digits = (explicitCode || '').replace(/\D/g, '');
  if (digits.length >= 4) {
    if (digits.startsWith('32')) return '3200';
    const first = digits[0];
    if (first === '2') return '2000';
    if (first === '3') return '3200';
    if (first === '4') return '4000';
    if (first === '5') return '5000';
    if (first === '6') return '6000';
    if (first === '7') return '7000';
    if (first === '8') return '8000';
    if (first === '9') return '9000';
  }
  return category ? getDefaultAccountCode(category) : '2000';
}

export function resolveKontenInfo(
  category: TransactionCategory,
  explicitAccountCode?: string | null,
): ResolvedKontenInfo {
  const base = CATEGORY_KONTEN_DEFAULTS[category] || CATEGORY_KONTEN_DEFAULTS.other_expense;
  const normalizedKlasse = getKontenklasseCode(explicitAccountCode, category);
  if (!explicitAccountCode || normalizedKlasse === base.kontenklasse) {
    const cleanDigits = (explicitAccountCode || '').replace(/\D/g, '');
    const customSachkonto =
      cleanDigits.length >= 4 && !cleanDigits.endsWith('000') && cleanDigits !== '3200'
        ? cleanDigits.slice(0, 4)
        : base.sachkonto;
    return {
      ...base,
      sachkonto: customSachkonto,
    };
  }
  const skr = SKR_ACCOUNTS.find((a) => a.code === normalizedKlasse);
  if (!skr) return base;
  const cleanDigits = explicitAccountCode.replace(/\D/g, '');
  return {
    kontenklasse: skr.code,
    kontenklasseRange: skr.range,
    sachkonto: cleanDigits.length >= 4 ? cleanDigits.slice(0, 4) : skr.defaultSachkonto,
    kostenartDe: base.kostenartDe,
    kostenartTr: base.kostenartTr,
    kostengruppeDe: skr.kostengruppeDe,
    kostengruppeTr: skr.kostengruppeTr,
    kostenkategorieDe: skr.kostenkategorieDe,
    kostenkategorieTr: skr.kostenkategorieTr,
  };
}

export function getSkrAccountLabel(code: string): string {
  const klasse = getKontenklasseCode(code);
  const found = SKR_ACCOUNTS.find((a) => a.code === klasse);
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
  latestIdTr?: number;
  latestIdDe?: number;
  availableIdsTr?: number[];
  availableIdsDe?: number[];
  titleTr: string;
  titleDe: string;
  bodyTr: string;
  bodyDe: string;
  date: string;
}

export interface MemorialEntry {
  id: string;
  firstName?: string;
  lastName?: string;
  fullName: string;
  birthDate?: string;
  deathDate?: string;
  deathYear: string;
  note?: string;
  photoDataUrl?: string;
  sortIndex: number;
  updatedAt?: unknown;
}

export interface MemorialSettings {
  title: string;
  subtitle?: string;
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
  type?: TransactionType;
  itemName: string;
  quantity: number;
  unitPrice: number;
  total: number;
  date: string;
  paymentMethod?: PaymentMethod;
  note?: string;
  linkedTxId?: string;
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
