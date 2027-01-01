import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { Bell, CheckCircle2, Info, X } from 'lucide-react';
import { BoardLoginCard } from './components/BoardLoginCard';
import {
  DeployStatusBanner,
  type CloudflareDeployStatus,
  type GitHubSyncReport,
} from './components/DeployStatusBanner';
import type { ImportedMemberDraft } from './components/ExcelImportModal';
import { ExcelTabBar, type ExcelTabItem } from './components/ExcelTabBar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { PageOrderModal } from './components/PageOrderModal';
import { PaletteDrawer } from './components/PaletteDrawer';
import {
  RoleLoginModal,
  type RequestableRole,
  type RequestWithCredentialsInput,
} from './components/RoleLoginModal';
import { TopBar, type OnlineUserEntry } from './components/TopBar';
import { TRANSLATIONS } from './i18n';
import {
  adminChangeUserPassword,
  adminCreateUsernameAccount,
  auth,
  changeOwnPassword,
  db,
  handleFirestoreError,
  makeSafeId,
  isOwnerAdminEmail,
  OperationType,
  registerWithEmail,
  resendVerificationEmail,
  consumeGoogleRedirectResult,
  sendResetPasswordEmail,
  signInWithEmail,
  signInWithGoogle,
  signInWithGoogleRedirect,
  signOutUser,
  testConnection,
} from './lib/firebase';
import {
  formatPortalRoleLabel,
  getPortalRoleOption,
  isSyntheticEmail,
  normalizePortalRole,
  sanitizeUsername,
  usernameToSyntheticEmail,
  type PortalRoleKey,
} from './lib/authRoles';
import { belongsToLedgerScope } from './lib/finance';
import {
  formatMemberNo,
  getNextMemberNumber,
  inferMemberGenderFromNo,
  normalizeSortKey,
  triggerFileDownload,
} from './lib/format';
import {
  fetchDitibBurscheidPrayerTimes,
  getUpcomingReligiousDays,
} from './lib/islamic';
import { generateReceiptPdf } from './lib/pdf';
import {
  DEFAULT_PRIVATE_CONFIG,
  DEFAULT_PUBLIC_CONFIG,
  SAMPLE_PUBLIC_ANNOUNCEMENTS,
  SAMPLE_PUBLIC_EVENTS,
} from './lib/seedData';
import {
  type AppElementThemeMap,
  type AppThemeMap,
  type AreaStyleConfig,
  buildAreaCssDecls,
  elementKeyToCssSelector,
  getAreaInlineStyle,
  loadLocalElementTheme,
  loadLocalTheme,
  type PickedElementTarget,
  resolvePickedElementTarget,
  saveLocalElementTheme,
  saveLocalTheme,
  type ThemeAreaKey,
} from './lib/theme';
import { AccessControlPage } from './pages/AccessControlPage';
import {
  COMMITTEES_STORAGE_KEY,
  CommitteesPage,
  ensureBranchBoardsPresent,
  loadCommittees,
} from './pages/CommitteesPage';
import {
  GALLERY_STORAGE_KEY,
  loadGalleryPhotos,
} from './pages/GalleryPage';
import {
  DEFAULT_COMMITTEE_ORDER,
  DEFAULT_HOME_SUB_ORDER,
  DEFAULT_KASSE_SUB_ORDER,
  DEFAULT_MEMBERS_SUB_ORDER,
  loadLayoutOrder,
  mergeHomeSubOrderWithDefaults,
  mergeOrderWithDefaults,
  mergeTabOrderWithDefaults,
  saveLayoutOrder,
  type LayoutOrderConfig,
} from './lib/order';
import {
  createRevisionEntry,
  CUSTOM_PERMISSIONS_STORAGE_KEY,
  loadRevisions,
  saveRevisions,
} from './lib/revisions';
import { HomePage, type HomeHeroMedia } from './pages/HomePage';
import { KassePage } from './pages/KassePage';
import { MembersPage } from './pages/MembersPage';
import { DEFAULT_MEMORIAL_SETTINGS } from './pages/MemorialPage';
import { RevisionsPage } from './pages/RevisionsPage';
import { WomenBranchPage } from './pages/WomenBranchPage';
import { YouthBranchPage } from './pages/YouthBranchPage';
import type {
  AccessRequest,
  AdminUserRecord,
  Announcement,
  AppRole,
  CashTransaction,
  CommitteeMember,
  CommunityEvent,
  CustomUserPermission,
  GalleryPhoto,
  GitHubSyncStatus,
  HomeSubTab,
  KasseSubTab,
  Language,
  Member,
  MemberYearPayment,
  MemorialEntry,
  MemorialSettings,
  MonthKey,
  NavTab,
  NotifyChannels,
  PagePermissionMap,
  PaymentMethod,
  PermissionPage,
  PrayerTimes,
  PrivateConfig,
  PublicConfig,
  ReceiptRecord,
  RevisionEntry,
  SyncLog,
} from './types';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'info' | 'error';
}

function toSafeDocId(raw: string, prefix = 'doc'): string {
  const cleaned = raw.trim().toLowerCase().replace(/@/g, '_at_').replace(/[^a-z0-9_-]/g, '_');
  const full = cleaned ? `${prefix}_${cleaned}` : `${prefix}_${Date.now()}`;
  return full.slice(0, 120);
}

async function shrinkDataUrlForFirestore(dataUrl: string, maxChars = 620000): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith('data:image/') || dataUrl.length <= maxChars) {
    return dataUrl;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        let scale = Math.min(1, 1100 / Math.max(img.width, img.height, 1));
        for (const quality of [0.76, 0.62, 0.48, 0.36]) {
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) break;
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const candidate = canvas.toDataURL('image/jpeg', quality);
          if (candidate.length <= maxChars) {
            resolve(candidate);
            return;
          }
          scale *= 0.8;
        }
        resolve(dataUrl.slice(0, maxChars));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem('ditib_lang');
    return saved === 'de' || saved === 'ar' || saved === 'tr' ? saved : 'tr';
  });
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [years, setYears] = useState<number[]>(() => {
    const base = Array.from({ length: 14 }, (_, i) => 2014 + i); // 2014..2027
    try {
      const saved = JSON.parse(localStorage.getItem('ditib_years_v1') || '[]');
      if (Array.isArray(saved)) {
        const merged = Array.from(
          new Set([...base, ...saved.filter((n) => typeof n === 'number' && n >= 2000 && n <= 2100)]),
        ).sort((a, b) => a - b);
        return merged;
      }
    } catch {
      // ignore storage errors
    }
    return base;
  });
  const themeSaveTimerRef = useRef<number | null>(null);
  const elementThemeSaveTimerRef = useRef<number | null>(null);
  const heroSaveTimerRef = useRef<number | null>(null);
  const localThemeDirtyUntilRef = useRef(0);
  const localElementThemeDirtyUntilRef = useRef(0);
  const localSubTabColorsDirtyUntilRef = useRef(0);
  const localHeroDirtyUntilRef = useRef(0);
  const hasCloudAnnouncementsRef = useRef(false);
  const hasCloudEventsRef = useRef(false);
  const hasCloudCommitteesRef = useRef(false);
  const hasCloudGalleryRef = useRef(false);
  const hasCloudMemorialsRef = useRef(false);

  const handleAddYear = useCallback((newYear: number) => {
    if (!Number.isFinite(newYear) || newYear < 2000 || newYear > 2100) return;
    setYears((prev) => {
      if (prev.includes(newYear)) return prev;
      const next = [...prev, newYear].sort((a, b) => a - b);
      try {
        localStorage.setItem('ditib_years_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      if (auth.currentUser && (currentRoleRef.current === 'developer' || currentRoleRef.current === 'admin' || currentRoleRef.current === 'manager')) {
        void setDoc(doc(db, 'appSettings', 'layout'), {
          tabOrder: layoutOrderRef.current.tabOrder,
          homeSubOrder: layoutOrderRef.current.homeSubOrder,
          membersSubOrder: layoutOrderRef.current.membersSubOrder,
          kasseSubOrder: layoutOrderRef.current.kasseSubOrder,
          committeeOrder: layoutOrderRef.current.committeeOrder,
          years: next,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      return next;
    });
  }, []);
  const [taxPreselectMemberId, setTaxPreselectMemberId] = useState<string | null>(null);

  // Per-page & per-element Color Palette theme maps & interactive click-to-pick mode
  const [themeMap, setThemeMap] = useState<AppThemeMap>(() => loadLocalTheme());
  const [elementThemeMap, setElementThemeMap] = useState<AppElementThemeMap>(() =>
    loadLocalElementTheme(),
  );
  const themeMapRef = useRef<AppThemeMap>(themeMap);
  const elementThemeMapRef = useRef<AppElementThemeMap>(elementThemeMap);
  themeMapRef.current = themeMap;
  elementThemeMapRef.current = elementThemeMap;
  const [palettePage, setPalettePage] = useState<NavTab | null>(null);
  const [paletteSelectedArea, setPaletteSelectedArea] = useState<ThemeAreaKey>('tab');
  const [paletteSelectedElement, setPaletteSelectedElement] =
    useState<PickedElementTarget | null>(null);
  const [palettePickMode, setPalettePickMode] = useState(false);

  // Auth & RBAC state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [currentRole, setCurrentRole] = useState<AppRole>('guest');
  const [myAccessRequest, setMyAccessRequest] = useState<AccessRequest | null>(null);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Admin management lists
  const [accessRequests, setAccessRequests] = useState<AccessRequest[]>([]);
  const [staffAdmins, setStaffAdmins] = useState<AdminUserRecord[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUserEntry[]>([]);

  // Real-time push notification state for incoming "Login anfordern" requests
  const seenPendingUidsRef = useRef<Set<string>>(new Set());
  const pendingInitializedRef = useRef(false);
  const [incomingLoginAlert, setIncomingLoginAlert] = useState<AccessRequest | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported',
  );

  // GitHub source sync & Cloudflare deploy status report
  const [deployReport, setDeployReport] = useState<GitHubSyncReport | null>(null);
  const deployPollTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (deployPollTimerRef.current) {
        window.clearTimeout(deployPollTimerRef.current);
      }
    };
  }, []);

  const playLoginAlertChime = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.36);
    } catch {
      // Audio may be blocked until user interaction
    }
  }, []);

  const handleRequestNotificationPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
    } catch {
      // Ignore permission request errors
    }
  }, []);

  // Public data & Islamic schedule
  const [publicConfig, setPublicConfig] = useState<PublicConfig>(DEFAULT_PUBLIC_CONFIG);
  const [livePrayerTimes, setLivePrayerTimes] = useState<PrayerTimes>(DEFAULT_PUBLIC_CONFIG.prayerTimes);
  const [prayerSource, setPrayerSource] = useState<'diyanet' | 'manual'>('manual');
  const [hijriDate, setHijriDate] = useState<string | undefined>(undefined);
  const [announcements, setAnnouncements] = useState<Announcement[]>(SAMPLE_PUBLIC_ANNOUNCEMENTS);
  const [events, setEvents] = useState<CommunityEvent[]>(SAMPLE_PUBLIC_EVENTS);

  const religiousDays = useMemo(() => getUpcomingReligiousDays(370), []);

  // Private admin data
  const [privateConfig, setPrivateConfig] = useState<PrivateConfig>(DEFAULT_PRIVATE_CONFIG);
  const [committees, setCommittees] = useState<CommitteeMember[]>(() =>
    loadCommittees(lang, DEFAULT_PRIVATE_CONFIG.vorsitzenderName),
  );
  const [heroMedia, setHeroMedia] = useState<HomeHeroMedia | null>(() => {
    try {
      const raw = localStorage.getItem('ditib_home_hero_media_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as HomeHeroMedia;
        if (parsed && typeof parsed.dataUrl === 'string') {
          return parsed;
        }
      }
    } catch {
      // ignore corrupt storage
    }
    return null;
  });
  const [galleryPhotos, setGalleryPhotos] = useState<GalleryPhoto[]>(() => loadGalleryPhotos());
  const [memorialEntries, setMemorialEntries] = useState<MemorialEntry[]>(() => {
    try {
      const raw = localStorage.getItem('ditib_memorials_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as MemorialEntry[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore corrupt storage
    }
    return [];
  });
  const [memorialSettings, setMemorialSettings] = useState<MemorialSettings>(() => {
    try {
      const raw = localStorage.getItem('ditib_memorial_settings_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as MemorialSettings;
        if (parsed && typeof parsed === 'object' && typeof parsed.title === 'string' && parsed.title.trim()) {
          return {
            title: parsed.title,
            subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle : DEFAULT_MEMORIAL_SETTINGS.subtitle,
          };
        }
      }
    } catch {
      // ignore corrupt storage
    }
    return DEFAULT_MEMORIAL_SETTINGS;
  });
  const [members, setMembers] = useState<Member[]>([]);
  const [memberPhotos, setMemberPhotos] = useState<Record<string, string>>({});
  const [yearPayments, setYearPayments] = useState<Record<string, MemberYearPayment>>({});
  const [transactions, setTransactions] = useState<CashTransaction[]>([]);
  const [receipts, setReceipts] = useState<ReceiptRecord[]>([]);
  const [syncLogs, setSyncLogs] = useState<SyncLog[]>([]);
  const [githubStatus, setGithubStatus] = useState<GitHubSyncStatus>({
    configured: false,
    repo: null,
    branch: null,
  });

  // Sub-tab navigation triggers & reactive local profile photo fallback
  const [homeSubTab, setHomeSubTab] = useState<HomeSubTab>('board');
  const [homeSubTabTrigger, setHomeSubTabTrigger] = useState(0);
  const [membersSubTab, setMembersSubTab] = useState<'list' | 'profile'>('list');
  const [membersSubTabTrigger, setMembersSubTabTrigger] = useState(0);
  const [kasseSubTab, setKasseSubTab] = useState<KasseSubTab>('all');
  const [kasseSubTabTrigger, setKasseSubTabTrigger] = useState(0);
  const [finanzSubTab, setFinanzSubTab] = useState<KasseSubTab>('all');
  const [finanzSubTabTrigger, setFinanzSubTabTrigger] = useState(0);
  const [ownLocalPhoto, setOwnLocalPhoto] = useState<string | null>(null);
  const [subTabColors, setSubTabColors] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem('ditib_subtab_colors_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, string>;
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore corrupt storage
    }
    return {};
  });
  const themeHistoryRef = useRef<Array<{ theme: AppThemeMap; elements: AppElementThemeMap }>>([]);
  const [themeUndoCount, setThemeUndoCount] = useState(0);
  const subTabColorHistoryRef = useRef<Array<Record<string, string>>>([]);
  const [subTabColorUndoCount, setSubTabColorUndoCount] = useState(0);

  // Layout ordering, Revisions, and Granular per-user permissions
  const [layoutOrder, setLayoutOrder] = useState<LayoutOrderConfig>(() => loadLayoutOrder());
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [revisions, setRevisions] = useState<RevisionEntry[]>(() => loadRevisions());
  const [customPermissions, setCustomPermissions] = useState<Record<string, CustomUserPermission>>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_PERMISSIONS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, CustomUserPermission>;
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore corrupt storage
    }
    return {};
  });

  // UI states
  const [isSaving, setIsSaving] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isUndoing, setIsUndoing] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Global cross-page Undo stack (Rückgängig button between Refresh and Save in TopBar)
  const globalUndoStackRef = useRef<
    Array<{ id: string; label: string; undo: () => Promise<void> | void }>
  >([]);
  const isRunningGlobalUndoRef = useRef(false);
  const [globalUndoCount, setGlobalUndoCount] = useState(0);
  const [globalUndoLabel, setGlobalUndoLabel] = useState<string>('');

  const pushGlobalUndo = useCallback((label: string, undo: () => Promise<void> | void) => {
    if (isRunningGlobalUndoRef.current) return;
    const entry = { id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, label, undo };
    globalUndoStackRef.current = [...globalUndoStackRef.current.slice(-29), entry];
    setGlobalUndoCount(globalUndoStackRef.current.length);
    setGlobalUndoLabel(label);
  }, []);

  const currentRoleRef = useRef<AppRole>(currentRole);
  const claimedAdminUidRef = useRef<string>('');
  const layoutOrderRef = useRef<LayoutOrderConfig>(layoutOrder);
  const yearsRef = useRef<number[]>(years);
  const committeesRef = useRef<CommitteeMember[]>(committees);
  const galleryPhotosRef = useRef<GalleryPhoto[]>(galleryPhotos);
  const heroMediaRef = useRef<HomeHeroMedia | null>(heroMedia);
  const memorialSettingsRef = useRef<MemorialSettings>(memorialSettings);
  const memorialEntriesRef = useRef<MemorialEntry[]>(memorialEntries);
  useEffect(() => { currentRoleRef.current = currentRole; }, [currentRole]);
  useEffect(() => { layoutOrderRef.current = layoutOrder; }, [layoutOrder]);
  useEffect(() => { yearsRef.current = years; }, [years]);
  useEffect(() => { committeesRef.current = committees; }, [committees]);
  useEffect(() => { galleryPhotosRef.current = galleryPhotos; }, [galleryPhotos]);
  useEffect(() => { heroMediaRef.current = heroMedia; }, [heroMedia]);
  useEffect(() => { memorialSettingsRef.current = memorialSettings; }, [memorialSettings]);
  useEffect(() => { memorialEntriesRef.current = memorialEntries; }, [memorialEntries]);

  const t = TRANSLATIONS[lang];

  const isSuperAdmin = currentRole === 'developer' || currentRole === 'admin';
  const myEmailKey = (user?.email || '').trim().toLowerCase();
  const myCustomPerm = myEmailKey ? customPermissions[myEmailKey] : undefined;
  const isDesignatedApprover = Boolean(isSuperAdmin || myCustomPerm?.canApproveLogins);
  const isManagerOrAbove = isSuperAdmin || currentRole === 'manager';
  const isTreasurerOrAbove = isSuperAdmin || currentRole === 'treasurer';
  const isStaff = isManagerOrAbove || isTreasurerOrAbove;

  const canViewPage = useCallback(
    (page: NavTab): boolean => {
      if (isSuperAdmin) return true;
      // If admin explicitly configured a checkbox for this user on this page, obey it!
      const explicitPerm = myCustomPerm?.pages?.[page as PermissionPage];
      if (explicitPerm !== undefined) {
        return Boolean(explicitPerm.view);
      }
      if (
        page === 'home' ||
        page === 'board' ||
        page === 'qibla' ||
        page === 'vorstand' ||
        page === 'women' ||
        page === 'youth' ||
        page === 'gallery' ||
        page === 'association'
      ) {
        return true;
      }
      if (page === 'profile') return Boolean(user);
      if (page === 'revisions') return isDesignatedApprover;
      if (page === 'access') return isDesignatedApprover;
      if (page === 'kasse') {
        if (myCustomPerm?.displayRole === 'finanz') return false;
        return isStaff;
      }
      if (page === 'finanz' || page === 'reports') {
        if (myCustomPerm?.displayRole === 'kasse') return false;
        return isStaff;
      }
      if (isStaff) {
        return true;
      }
      if (currentRole === 'member' && myAccessRequest?.status === 'approved') {
        return myAccessRequest.allowedPages.includes(page as PermissionPage);
      }
      return false;
    },
    [currentRole, isDesignatedApprover, isStaff, isSuperAdmin, myAccessRequest, myCustomPerm, user],
  );

  const canEditPage = useCallback(
    (page: PermissionPage): boolean => {
      if (isSuperAdmin) return true;
      const explicitPerm = myCustomPerm?.pages?.[page];
      if (explicitPerm !== undefined) {
        return Boolean(explicitPerm.edit);
      }
      if (page === 'profile') return Boolean(user);
      if (page === 'kasse') return isTreasurerOrAbove && myCustomPerm?.displayRole !== 'finanz';
      if (page === 'finanz' || page === 'reports') return isTreasurerOrAbove && myCustomPerm?.displayRole !== 'kasse';
      if (page === 'revisions' || page === 'access') return isDesignatedApprover;
      if (
        page === 'home' ||
        page === 'board' ||
        page === 'vorstand' ||
        page === 'women' ||
        page === 'youth' ||
        page === 'gallery' ||
        page === 'members' ||
        page === 'association'
      ) {
        return isManagerOrAbove;
      }
      return false;
    },
    [isDesignatedApprover, isManagerOrAbove, isSuperAdmin, isTreasurerOrAbove, myCustomPerm, user],
  );

  const recordRevision = useCallback(
    (action: string, summary: string) => {
      // Strip heavy base64 portraits so revision snapshots stay compact for Firestore
      const compactCommittees = committees.map(({ photoDataUrl: _p, ...rest }) => rest);
      const entry = createRevisionEntry({
        userEmail: user?.email || 'system',
        userName: user?.displayName || user?.email || 'Sistem',
        userRole: currentRole,
        action,
        summary,
        snapshot: {
          publicConfig,
          privateConfig: isStaff ? privateConfig : undefined,
          committees: compactCommittees,
          themeMap: themeMap as Record<string, unknown>,
          tabOrder: layoutOrder.tabOrder,
          kasseSubOrder: layoutOrder.kasseSubOrder,
          committeeOrder: layoutOrder.committeeOrder,
          customPermissions,
        },
      });
      setRevisions((prev) => {
        const next = [entry, ...prev].slice(0, 10);
        saveRevisions(next);
        return next;
      });
      if (user && isStaff) {
        const safeRevId = entry.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
        const snapshotJson = JSON.stringify(entry.snapshot);
        if (snapshotJson.length <= 390000) {
          void setDoc(doc(db, 'revisions', safeRevId), {
            timestamp: entry.timestamp.slice(0, 60),
            userEmail: entry.userEmail.slice(0, 180),
            userName: entry.userName.slice(0, 140),
            userRole: entry.userRole.slice(0, 40),
            action: entry.action.slice(0, 180),
            summary: entry.summary.slice(0, 500),
            snapshotJson,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
      }
    },
    [
      committees,
      currentRole,
      customPermissions,
      isStaff,
      layoutOrder,
      privateConfig,
      publicConfig,
      themeMap,
      user,
    ],
  );

  const updateLayoutOrder = useCallback(
    (patch: Partial<LayoutOrderConfig>) => {
      const prevSnapshot = layoutOrderRef.current;
      pushGlobalUndo(
        lang === 'de' ? 'Seitenreihenfolge' : 'Sayfa Sıralaması',
        async () => {
          setLayoutOrder(prevSnapshot);
          saveLayoutOrder(prevSnapshot);
          if (auth.currentUser && isManagerOrAbove) {
            await setDoc(doc(db, 'appSettings', 'layout'), {
              tabOrder: prevSnapshot.tabOrder,
              homeSubOrder: prevSnapshot.homeSubOrder,
              membersSubOrder: prevSnapshot.membersSubOrder,
              kasseSubOrder: prevSnapshot.kasseSubOrder,
              committeeOrder: prevSnapshot.committeeOrder,
              years: yearsRef.current,
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        },
      );
      setLayoutOrder((prev) => {
        const next = { ...prev, ...patch };
        saveLayoutOrder(next);
        if (auth.currentUser && isManagerOrAbove) {
          void setDoc(doc(db, 'appSettings', 'layout'), {
            tabOrder: next.tabOrder,
            homeSubOrder: next.homeSubOrder,
            membersSubOrder: next.membersSubOrder,
            kasseSubOrder: next.kasseSubOrder,
            committeeOrder: next.committeeOrder,
            years: yearsRef.current,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
        return next;
      });
      setHasUnsavedChanges(false);
    },
    [isManagerOrAbove, lang, pushGlobalUndo],
  );

  const handleSaveCustomPermission = useCallback(
    (email: string, rec: CustomUserPermission) => {
      const key = email.trim().toLowerCase();
      setCustomPermissions((prev) => {
        const next = { ...prev, [key]: rec };
        try {
          localStorage.setItem(CUSTOM_PERMISSIONS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      if (auth.currentUser && isSuperAdmin) {
        const permDocId = toSafeDocId(key, 'perm');
        void setDoc(doc(db, 'userPermissions', permDocId), {
          email: key.slice(0, 180),
          uid: (rec.uid || '').slice(0, 128),
          username: (rec.username || '').slice(0, 40),
          displayName: (rec.displayName || '').slice(0, 120),
          displayRole: (rec.displayRole || '').slice(0, 40),
          canApproveLogins: Boolean(rec.canApproveLogins),
          staffRole: rec.staffRole || '',
          pages: rec.pages || {},
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    },
    [isSuperAdmin],
  );

  const handleDeleteCustomPermission = useCallback(
    (email: string) => {
      const key = email.trim().toLowerCase();
      setCustomPermissions((prev) => {
        const next = { ...prev };
        delete next[key];
        try {
          localStorage.setItem(CUSTOM_PERMISSIONS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      if (auth.currentUser && isSuperAdmin) {
        const permDocId = toSafeDocId(key, 'perm');
        void deleteDoc(doc(db, 'userPermissions', permDocId)).catch(() => {});
      }
    },
    [isSuperAdmin],
  );

  const syncCommitteesDiff = useCallback(
    async (prevList: CommitteeMember[], nextList: CommitteeMember[]) => {
      if (!auth.currentUser || !isManagerOrAbove) return;
      hasCloudCommitteesRef.current = true;
      const prevMap = new Map(prevList.map((m) => [m.id, m]));
      const nextIds = new Set(nextList.map((m) => m.id));
      for (const oldItem of prevList) {
        if (!nextIds.has(oldItem.id)) {
          const safeId = oldItem.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
          await deleteDoc(doc(db, 'committees', safeId)).catch(() => {});
        }
      }
      for (let i = 0; i < nextList.length; i++) {
        const item = nextList[i];
        const prev = prevMap.get(item.id);
        const prevIdx = prevList.findIndex((p) => p.id === item.id);
        if (prev && prevIdx === i && JSON.stringify(prev) === JSON.stringify(item)) {
          continue;
        }
        const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
        const photoDataUrl = item.photoDataUrl
          ? await shrinkDataUrlForFirestore(item.photoDataUrl, 320000)
          : '';
        await setDoc(doc(db, 'committees', safeId), {
          group: item.group,
          roleTitle: (item.roleTitle || 'Üye').trim().slice(0, 120),
          fullName: (item.fullName || '').trim().slice(0, 140),
          phone: (item.phone || '').trim().slice(0, 60),
          email: (item.email || '').trim().slice(0, 160),
          duties: (item.duties || '').trim().slice(0, 1000),
          photoDataUrl,
          sortIndex: i,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    },
    [isManagerOrAbove],
  );

  const handleRestoreRevision = useCallback(
    (entry: RevisionEntry) => {
      const s = entry.snapshot;
      if (s.publicConfig) {
        setPublicConfig(s.publicConfig);
        if (auth.currentUser && isManagerOrAbove) {
          void setDoc(doc(db, 'publicConfig', 'main'), {
            clubName: s.publicConfig.clubName.trim().slice(0, 120),
            legalName: s.publicConfig.legalName.trim().slice(0, 180),
            street: s.publicConfig.street.trim().slice(0, 160),
            postalCity: s.publicConfig.postalCity.trim().slice(0, 120),
            phone: s.publicConfig.phone.trim().slice(0, 60),
            publicEmail: (s.publicConfig.publicEmail || '').trim().slice(0, 160),
            openingHours: (s.publicConfig.openingHours || '').trim().slice(0, 240),
            iban: (s.publicConfig.iban || '').trim().slice(0, 64),
            bic: (s.publicConfig.bic || '').trim().slice(0, 32),
            bankName: (s.publicConfig.bankName || '').trim().slice(0, 120),
            funeralFundNote: (s.publicConfig.funeralFundNote || '').trim().slice(0, 600),
            prayerCity: (s.publicConfig.prayerCity || '').trim().slice(0, 80),
            prayerTimes: s.publicConfig.prayerTimes,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      }
      if (s.privateConfig) {
        setPrivateConfig(s.privateConfig);
        if (auth.currentUser && isTreasurerOrAbove) {
          void setDoc(doc(db, 'privateConfig', 'tax'), {
            ...s.privateConfig,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      }
      if (Array.isArray(s.committees)) {
        const prev = committeesRef.current;
        setCommittees(s.committees);
        try {
          localStorage.setItem(COMMITTEES_STORAGE_KEY, JSON.stringify(s.committees));
        } catch {
          // ignore
        }
        void syncCommitteesDiff(prev, s.committees);
      }
      if (s.themeMap && typeof s.themeMap === 'object') {
        const restoredTheme = s.themeMap as AppThemeMap;
        setThemeMap(restoredTheme);
        saveLocalTheme(restoredTheme);
        if (auth.currentUser && isSuperAdmin) {
          localThemeDirtyUntilRef.current = Date.now() + 2000;
          void setDoc(doc(db, 'themeConfig', 'main'), {
            pages: restoredTheme,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      }
      if (Array.isArray(s.tabOrder) && Array.isArray(s.kasseSubOrder) && Array.isArray(s.committeeOrder)) {
        const restoredOrder: LayoutOrderConfig = {
          tabOrder: s.tabOrder,
          homeSubOrder: layoutOrderRef.current.homeSubOrder,
          membersSubOrder: layoutOrderRef.current.membersSubOrder,
          kasseSubOrder: mergeOrderWithDefaults(s.kasseSubOrder, DEFAULT_KASSE_SUB_ORDER),
          committeeOrder: mergeOrderWithDefaults(s.committeeOrder, DEFAULT_COMMITTEE_ORDER),
        };
        setLayoutOrder(restoredOrder);
        saveLayoutOrder(restoredOrder);
        if (auth.currentUser && isManagerOrAbove) {
          void setDoc(doc(db, 'appSettings', 'layout'), {
            tabOrder: restoredOrder.tabOrder,
            homeSubOrder: restoredOrder.homeSubOrder,
            membersSubOrder: restoredOrder.membersSubOrder,
            kasseSubOrder: restoredOrder.kasseSubOrder,
            committeeOrder: restoredOrder.committeeOrder,
            years: yearsRef.current,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      }
      if (s.customPermissions && typeof s.customPermissions === 'object') {
        setCustomPermissions(s.customPermissions);
        try {
          localStorage.setItem(CUSTOM_PERMISSIONS_STORAGE_KEY, JSON.stringify(s.customPermissions));
        } catch {
          // ignore
        }
        if (auth.currentUser && isSuperAdmin) {
          Object.entries(s.customPermissions).forEach(([emailKey, rec]) => {
            void setDoc(doc(db, 'userPermissions', toSafeDocId(emailKey, 'perm')), {
              email: emailKey.trim().toLowerCase().slice(0, 180),
              uid: (rec.uid || '').slice(0, 128),
              displayName: (rec.displayName || '').slice(0, 120),
              canApproveLogins: Boolean(rec.canApproveLogins),
              pages: rec.pages || {},
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          });
        }
      }
      recordRevision(
        lang === 'de' ? 'Revision wiederhergestellt' : lang === 'ar' ? 'تمت الاستعادة' : 'Revizyon Geri Yüklendi',
        `${new Date(entry.timestamp).toLocaleString()} — ${entry.action}`,
      );
      showToast(
        lang === 'de'
          ? 'Revisionsstand wurde wiederhergestellt.'
          : lang === 'ar'
          ? 'تمت استعادة النسخة بنجاح.'
          : 'Seçilen revizyon başarıyla geri yüklendi.',
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isManagerOrAbove, isSuperAdmin, isTreasurerOrAbove, lang, recordRevision, syncCommitteesDiff],
  );

  const handleDeleteRevision = useCallback(
    (id: string) => {
      setRevisions((prev) => {
        const next = prev.filter((r) => r.id !== id);
        saveRevisions(next);
        return next;
      });
      if (auth.currentUser && isSuperAdmin) {
        const safeRevId = id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
        void deleteDoc(doc(db, 'revisions', safeRevId)).catch(() => {});
      }
    },
    [isSuperAdmin],
  );

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = Date.now();
    setToast({ id, text, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4500);
  }, []);

  const handleGlobalUndo = useCallback(async () => {
    const stack = globalUndoStackRef.current;
    if (stack.length === 0 || isRunningGlobalUndoRef.current) return;
    const entry = stack[stack.length - 1];
    globalUndoStackRef.current = stack.slice(0, -1);
    setGlobalUndoCount(globalUndoStackRef.current.length);
    setGlobalUndoLabel(
      globalUndoStackRef.current.length > 0
        ? globalUndoStackRef.current[globalUndoStackRef.current.length - 1].label
        : '',
    );
    isRunningGlobalUndoRef.current = true;
    setIsUndoing(true);
    try {
      await entry.undo();
      showToast(
        lang === 'de'
          ? `Rückgängig gemacht: ${entry.label}`
          : lang === 'ar'
          ? `تم التراجع عن: ${entry.label}`
          : `Geri alındı: ${entry.label}`,
        'info',
      );
    } catch (err) {
      console.warn('Global undo failed:', err);
      showToast(
        lang === 'de'
          ? 'Änderung konnte nicht rückgängig gemacht werden.'
          : 'Son değişiklik geri alınamadı.',
        'error',
      );
    } finally {
      isRunningGlobalUndoRef.current = false;
      setIsUndoing(false);
    }
  }, [lang, showToast]);

  const handleSaveCommittees = useCallback(
    (next: CommitteeMember[]) => {
      const prev = committeesRef.current;
      pushGlobalUndo(
        lang === 'de' ? 'Vorstand' : 'Yönetim Kurulu',
        async () => {
          const cur = committeesRef.current;
          setCommittees(prev);
          try {
            localStorage.setItem(COMMITTEES_STORAGE_KEY, JSON.stringify(prev));
          } catch {
            // ignore
          }
          await syncCommitteesDiff(cur, prev);
        },
      );
      setCommittees(next);
      try {
        localStorage.setItem(COMMITTEES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      void syncCommitteesDiff(prev, next);
      showToast(t.savedToast);
    },
    [lang, pushGlobalUndo, showToast, syncCommitteesDiff, t.savedToast],
  );

  const handleChangeHeroMedia = useCallback(
    (next: HomeHeroMedia | null) => {
      const prevHero = heroMediaRef.current;
      pushGlobalUndo(
        lang === 'de' ? 'Startseiten-Banner' : 'Ana Sayfa Banner',
        () => {
          handleChangeHeroMedia(prevHero);
        },
      );
      localHeroDirtyUntilRef.current = Date.now() + 2500;
      setHeroMedia(next);
      try {
        if (next) localStorage.setItem('ditib_home_hero_media_v1', JSON.stringify(next));
        else localStorage.removeItem('ditib_home_hero_media_v1');
      } catch {
        // ignore local quota errors if cloud save succeeds
      }
      if (heroSaveTimerRef.current) {
        window.clearTimeout(heroSaveTimerRef.current);
        heroSaveTimerRef.current = null;
      }
      if (auth.currentUser && isManagerOrAbove) {
        if (!next) {
          void deleteDoc(doc(db, 'appSettings', 'heroMedia')).catch(() => {});
        } else {
          heroSaveTimerRef.current = window.setTimeout(async () => {
            try {
              const safeUrl = next.dataUrl
                ? await shrinkDataUrlForFirestore(next.dataUrl, 560000)
                : '';
              const safeRightLogo = next.rightLogoDataUrl
                ? await shrinkDataUrlForFirestore(next.rightLogoDataUrl, 220000)
                : '';
              await setDoc(doc(db, 'appSettings', 'heroMedia'), {
                dataUrl: safeUrl,
                height: Math.max(120, Math.min(800, Math.round(next.height))),
                scale: Math.max(30, Math.min(300, Math.round(next.scale))),
                fit: next.fit === 'contain' ? 'contain' : 'cover',
                posY: Math.max(0, Math.min(100, Math.round(next.posY))),
                opacity: Math.max(0, Math.min(100, Math.round(next.opacity ?? 22))),
                rightLogoDataUrl: safeRightLogo,
                heroExtraText: (next.heroExtraText || '').slice(0, 400),
                heroKicker: (next.heroKicker || '').slice(0, 120),
                updatedAt: serverTimestamp(),
              });
            } catch {
              // ignore transient error
            }
          }, 900);
        }
      }
      if (!next) showToast(t.deletedToast, 'info');
    },
    [isManagerOrAbove, lang, pushGlobalUndo, showToast, t.deletedToast],
  );

  const handleSaveGalleryPhotos = useCallback(
    (next: GalleryPhoto[]) => {
      const prev = galleryPhotosRef.current;
      pushGlobalUndo(
        lang === 'de' ? 'Bildergalerie' : 'Resim Galerisi',
        () => {
          handleSaveGalleryPhotos(prev);
        },
      );
      setGalleryPhotos(next);
      try {
        localStorage.setItem(GALLERY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore local storage quota if cloud sync handles it
      }
      if (auth.currentUser && isManagerOrAbove) {
        hasCloudGalleryRef.current = true;
        void (async () => {
          const prevIds = new Set(prev.map((p) => p.id));
          const nextIds = new Set(next.map((p) => p.id));
          for (const oldItem of prev) {
            if (!nextIds.has(oldItem.id)) {
              const safeId = oldItem.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
              await deleteDoc(doc(db, 'galleryPhotos', safeId)).catch(() => {});
            }
          }
          for (const item of next) {
            if (prevIds.has(item.id)) continue;
            const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
            const safeUrl = await shrinkDataUrlForFirestore(item.dataUrl, 620000);
            await setDoc(doc(db, 'galleryPhotos', safeId), {
              title: (item.title || 'Foto').trim().slice(0, 180),
              category: item.category,
              date: item.date || new Date().toISOString().slice(0, 10),
              caption: (item.caption || '').trim().slice(0, 400),
              dataUrl: safeUrl,
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        })();
      }
      showToast(t.savedToast);
    },
    [isManagerOrAbove, lang, pushGlobalUndo, showToast, t.savedToast],
  );

  const handleSaveMemorialSettings = useCallback(
    async (next: MemorialSettings) => {
      const prevSettings = memorialSettingsRef.current;
      const sanitized: MemorialSettings = {
        title: (next.title || DEFAULT_MEMORIAL_SETTINGS.title).trim().slice(0, 160),
        subtitle: (next.subtitle || '').trim().slice(0, 400),
      };
      setMemorialSettings(sanitized);
      try {
        localStorage.setItem('ditib_memorial_settings_v1', JSON.stringify(sanitized));
      } catch {
        // ignore storage quota
      }
      if (auth.currentUser && isManagerOrAbove) {
        try {
          await setDoc(doc(db, 'appSettings', 'memorial'), {
            title: sanitized.title,
            subtitle: sanitized.subtitle || '',
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'appSettings/memorial');
        }
      }
      pushGlobalUndo('Ahde Vefa', async () => {
        await handleSaveMemorialSettings(prevSettings);
      });
      showToast(t.savedToast);
    },
    [isManagerOrAbove, pushGlobalUndo, showToast, t.savedToast],
  );

  const handleSaveMemorialEntry = useCallback(
    async (entry: MemorialEntry) => {
      const safeId = entry.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
      const safePhoto = entry.photoDataUrl
        ? await shrinkDataUrlForFirestore(entry.photoDataUrl, 320000)
        : '';
      const cleanFirst = (entry.firstName || '').trim().slice(0, 80);
      const cleanLast = (entry.lastName || '').trim().slice(0, 80);
      const cleanFull = (entry.fullName || `${cleanFirst} ${cleanLast}`).trim().slice(0, 140);
      const cleanBirth = (entry.birthDate || '').trim().slice(0, 40);
      const cleanDeath = (entry.deathDate || '').trim().slice(0, 40);
      const cleanDeathYear = (entry.deathYear || cleanDeath).trim().slice(0, 40);

      const sanitized: MemorialEntry = {
        id: safeId,
        firstName: cleanFirst,
        lastName: cleanLast,
        fullName: cleanFull,
        birthDate: cleanBirth,
        deathDate: cleanDeath,
        deathYear: cleanDeathYear,
        note: (entry.note || '').trim().slice(0, 300),
        photoDataUrl: safePhoto,
        sortIndex: Math.min(500, Math.max(0, Math.floor(Number.isFinite(entry.sortIndex) ? entry.sortIndex : 0))),
      };
      if (!sanitized.fullName) return;

      const prevEntry = memorialEntriesRef.current.find((item) => item.id === safeId);
      setMemorialEntries((prev) => {
        const exists = prev.some((item) => item.id === sanitized.id);
        const next = exists
          ? prev.map((item) => (item.id === sanitized.id ? sanitized : item))
          : [...prev, sanitized];
        next.sort((a, b) => a.sortIndex - b.sortIndex);
        try {
          localStorage.setItem('ditib_memorials_v1', JSON.stringify(next));
        } catch {
          // ignore storage quota
        }
        return next;
      });

      if (auth.currentUser && isManagerOrAbove) {
        hasCloudMemorialsRef.current = true;
        try {
          await setDoc(doc(db, 'memorials', safeId), {
            firstName: sanitized.firstName || '',
            lastName: sanitized.lastName || '',
            fullName: sanitized.fullName,
            birthDate: sanitized.birthDate || '',
            deathDate: sanitized.deathDate || '',
            deathYear: sanitized.deathYear,
            note: sanitized.note || '',
            photoDataUrl: sanitized.photoDataUrl || '',
            sortIndex: sanitized.sortIndex,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `memorials/${safeId}`);
        }
      }
      pushGlobalUndo(
        `Ahde Vefa: ${sanitized.fullName}`,
        async () => {
          if (prevEntry) {
            await handleSaveMemorialEntry(prevEntry);
          } else {
            await handleDeleteMemorialEntry(safeId);
          }
        },
      );
      showToast(t.savedToast);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isManagerOrAbove, pushGlobalUndo, showToast, t.savedToast],
  );

  const handleReorderMemorialEntries = useCallback(
    async (nextList: MemorialEntry[]) => {
      const prevOrder = [...memorialEntriesRef.current];
      const reindexed = nextList.map((item, idx) => ({
        ...item,
        sortIndex: Math.min(500, Math.max(0, idx)),
      }));
      setMemorialEntries(reindexed);
      try {
        localStorage.setItem('ditib_memorials_v1', JSON.stringify(reindexed));
      } catch {
        // ignore storage quota
      }
      if (auth.currentUser && isManagerOrAbove) {
        hasCloudMemorialsRef.current = true;
        try {
          const batch = writeBatch(db);
          reindexed.forEach((item) => {
            const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
            batch.update(doc(db, 'memorials', safeId), {
              sortIndex: item.sortIndex,
              updatedAt: serverTimestamp(),
            });
          });
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'memorials');
        }
      }
      pushGlobalUndo('Ahde Vefa Sıralama', async () => {
        await handleReorderMemorialEntries(prevOrder);
      });
      showToast(t.savedToast);
    },
    [isManagerOrAbove, pushGlobalUndo, showToast, t.savedToast],
  );

  const handleDeleteMemorialEntry = useCallback(
    async (id: string) => {
      const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
      const removed = memorialEntriesRef.current.find((item) => item.id === id || item.id === safeId);
      setMemorialEntries((prev) => {
        const next = prev.filter((item) => item.id !== id && item.id !== safeId);
        try {
          localStorage.setItem('ditib_memorials_v1', JSON.stringify(next));
        } catch {
          // ignore storage quota
        }
        return next;
      });

      if (auth.currentUser && isManagerOrAbove) {
        hasCloudMemorialsRef.current = true;
        try {
          await deleteDoc(doc(db, 'memorials', safeId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `memorials/${safeId}`);
        }
      }
      if (removed) {
        pushGlobalUndo(`Ahde Vefa: ${removed.fullName}`, async () => {
          await handleSaveMemorialEntry(removed);
        });
      }
      showToast(t.deletedToast);
    },
    [handleSaveMemorialEntry, isManagerOrAbove, pushGlobalUndo, showToast, t.deletedToast],
  );

  // Language + RTL wiring
  useEffect(() => {
    localStorage.setItem('ditib_lang', lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  // Body class, live hover highlight & Esc shortcut for click-to-pick Palette Mode
  useEffect(() => {
    document.body.classList.toggle('palette-pick-mode', palettePickMode);
    if (!palettePickMode) return;
    let hoveredEl: HTMLElement | null = null;
    const clearHover = () => {
      if (hoveredEl) {
        hoveredEl.removeAttribute('data-palette-hover');
        hoveredEl = null;
      }
    };
    const onPointerOver = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || target.closest('[data-palette-drawer]')) {
        clearHover();
        return;
      }
      const root = target.closest('[data-sheet-page]') as HTMLElement | null;
      if (!root) {
        clearHover();
        return;
      }
      const picked = resolvePickedElementTarget(target, root);
      const pageAttr = root.getAttribute('data-sheet-page') as NavTab | null;
      let nextEl: HTMLElement | null = null;
      if (picked && pageAttr) {
        try {
          const fullSel = elementKeyToCssSelector(pageAttr, picked.key);
          const innerSel = fullSel
            .replace(/^#root\s+/, '')
            .replace(`[data-sheet-page="${pageAttr}"] `, '');
          nextEl = root.querySelector(innerSel) as HTMLElement | null;
        } catch {
          nextEl = null;
        }
      }
      if (nextEl !== hoveredEl) {
        clearHover();
        if (nextEl) {
          hoveredEl = nextEl;
          nextEl.setAttribute('data-palette-hover', 'true');
        }
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPalettePickMode(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerover', onPointerOver, true);
    document.addEventListener('pointerleave', clearHover, true);
    return () => {
      clearHover();
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerover', onPointerOver, true);
      document.removeEventListener('pointerleave', clearHover, true);
      document.body.classList.remove('palette-pick-mode');
    };
  }, [palettePickMode]);

  // Immediately close & clear palette state whenever role is not Developer/Admin
  useEffect(() => {
    if (!isSuperAdmin) {
      setPalettePickMode(false);
      setPalettePage(null);
      setPaletteSelectedElement(null);
    }
  }, [isSuperAdmin]);

  // Startup connection validation & GitHub status
  useEffect(() => {
    testConnection();
    fetch('/api/github-status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.configured === 'boolean') {
          setGithubStatus({
            configured: data.configured,
            repo: data.repo || null,
            branch: data.branch || null,
          });
        }
      })
      .catch(() => {});
  }, []);

  // Fetch live DITIB/Diyanet prayer times for Burscheid
  useEffect(() => {
    fetchDitibBurscheidPrayerTimes(publicConfig.prayerTimes).then((res) => {
      setLivePrayerTimes(res.times);
      setPrayerSource(res.source);
      setHijriDate(res.hijriDate);
    });
  }, [publicConfig.prayerTimes]);

  // Auth listener resolving all 9 portal roles (real verified emails + approved synthetic username accounts)
  const resolveUserRole = useCallback(async (u: User | null) => {
    const trusted = Boolean(u && (u.emailVerified || isSyntheticEmail(u.email)));
    if (!u || !trusted) {
      setCurrentRole('guest');
      setMyAccessRequest(null);
      return;
    }

    if (isOwnerAdminEmail(u.email)) {
      setCurrentRole('developer');
      setMyAccessRequest(null);
      return;
    }

    try {
      const admSnap = await getDoc(doc(db, 'admins', u.uid));
      if (admSnap.exists()) {
        const role = (admSnap.data() as AdminUserRecord).role;
        if (role === 'developer') setCurrentRole('developer');
        else if (role === 'admin') setCurrentRole('admin');
        else if (role === 'treasurer' || role === 'kassa') setCurrentRole('treasurer');
        else setCurrentRole('manager');
        setMyAccessRequest(null);
        return;
      }
    } catch {
      // Not a staff admin
    }

    try {
      const reqSnap = await getDoc(doc(db, 'accessRequests', u.uid));
      if (reqSnap.exists()) {
        const req = { id: reqSnap.id, ...(reqSnap.data() as Omit<AccessRequest, 'id'>) };
        setMyAccessRequest(req);
        if (req.status === 'approved') {
          setCurrentRole('member');
          return;
        }
      } else {
        setMyAccessRequest(null);
      }
    } catch {
      setMyAccessRequest(null);
    }

    setCurrentRole('guest');
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      await resolveUserRole(u);
      setAuthReady(true);
    });
    return unsub;
  }, [resolveUserRole]);

  // Load public data + cloud theme
  const loadPublicData = useCallback(async () => {
    try {
      const cfgSnap = await getDoc(doc(db, 'publicConfig', 'main'));
      if (cfgSnap.exists()) {
        const d = cfgSnap.data() as PublicConfig;
        const normalizedLegalName =
          d.legalName && /DITIB\s*[–—-]\s*Türkisch/i.test(d.legalName)
            ? 'DITIB-Burscheid Türkisch Islamischer Kultur Verein e. V.'
            : d.legalName || DEFAULT_PUBLIC_CONFIG.legalName;
        setPublicConfig({
          ...DEFAULT_PUBLIC_CONFIG,
          ...d,
          legalName: normalizedLegalName,
          prayerTimes: { ...DEFAULT_PUBLIC_CONFIG.prayerTimes, ...(d.prayerTimes || {}) },
        });
      }
    } catch {
      // Keep defaults
    }

    try {
      const [thSnap, elSnap] = await Promise.all([
        getDoc(doc(db, 'themeConfig', 'main')),
        getDoc(doc(db, 'themeConfig', 'elements')),
      ]);
      if (thSnap.exists()) {
        const pages = (thSnap.data() as { pages?: AppThemeMap }).pages;
        if (pages && typeof pages === 'object') {
          setThemeMap(pages);
          saveLocalTheme(pages);
        }
      }
      if (elSnap.exists()) {
        const pages = (elSnap.data() as { pages?: AppElementThemeMap }).pages;
        if (pages && typeof pages === 'object') {
          setElementThemeMap(pages);
          saveLocalElementTheme(pages);
        }
      }
    } catch {
      // Keep local theme
    }

    try {
      const annQ = query(
        collection(db, 'announcements'),
        where('category', 'in', ['news', 'event', 'prayer', 'kermes', 'youth', 'urgent']),
        limit(100),
      );
      const annSnap = await getDocs(annQ);
      if (!annSnap.empty) {
        setAnnouncements(
          annSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) })),
        );
      }
    } catch {
      // Fallback
    }

    try {
      const evtQ = query(
        collection(db, 'events'),
        where('category', 'in', ['religious', 'kermes', 'youth', 'women', 'meeting', 'education']),
        limit(100),
      );
      const evtSnap = await getDocs(evtQ);
      if (!evtSnap.empty) {
        setEvents(
          evtSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityEvent, 'id'>) })),
        );
      }
    } catch {
      // Fallback
    }
  }, []);

  // Load private data gated by exact role/approved pages
  const loadPrivateData = useCallback(
    async (targetYear: number) => {
      if (!auth.currentUser) return;

      const allowMembers = isStaff || (currentRole === 'member' && myAccessRequest?.allowedPages.includes('members'));
      const allowKasse = isStaff || (currentRole === 'member' && myAccessRequest?.allowedPages.includes('kasse'));
      const allowReports = isStaff || (currentRole === 'member' && myAccessRequest?.allowedPages.includes('reports'));

      if (isStaff || allowReports) {
        try {
          const privSnap = await getDoc(doc(db, 'privateConfig', 'tax'));
          if (privSnap.exists()) {
            setPrivateConfig({ ...DEFAULT_PRIVATE_CONFIG, ...(privSnap.data() as PrivateConfig) });
          }
        } catch {
          // Skip if denied
        }
      }

      if (allowMembers || allowReports) {
        try {
          const mSnap = await getDocs(query(collection(db, 'members'), limit(1500)));
          setMembers(mSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Member, 'id'>) })));
        } catch (err) {
          if (isStaff) handleFirestoreError(err, OperationType.LIST, 'members');
        }

        try {
          const paySnap = await getDocs(
            query(collection(db, 'memberPayments'), where('year', '==', targetYear), limit(500)),
          );
          const payMap: Record<string, MemberYearPayment> = {};
          paySnap.docs.forEach((d) => {
            const data = d.data() as Omit<MemberYearPayment, 'id'>;
            payMap[data.memberId] = { id: d.id, ...data };
          });
          setYearPayments(payMap);
        } catch {
          // Skip if denied
        }
      }

      if (allowMembers) {
        try {
          const photoSnap = await getDocs(query(collection(db, 'memberPhotos'), limit(500)));
          const photos: Record<string, string> = {};
          photoSnap.docs.forEach((d) => {
            const data = d.data() as { memberId?: string; dataUrl?: string };
            if (data.dataUrl) photos[data.memberId || d.id] = data.dataUrl;
          });
          setMemberPhotos(photos);
        } catch {
          // Skip
        }
      }

      if (allowKasse || allowReports) {
        try {
          const txSnap = await getDocs(query(collection(db, 'transactions'), limit(1000)));
          setTransactions(
            txSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CashTransaction, 'id'>) })),
          );
        } catch (err) {
          if (isTreasurerOrAbove) handleFirestoreError(err, OperationType.LIST, 'transactions');
        }

        try {
          const recSnap = await getDocs(query(collection(db, 'receipts'), limit(300)));
          setReceipts(
            recSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReceiptRecord, 'id'>) })),
          );
        } catch {
          // Skip
        }
      }

      if (isSuperAdmin) {
        try {
          const reqSnap = await getDocs(query(collection(db, 'accessRequests'), limit(200)));
          setAccessRequests(
            reqSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AccessRequest, 'id'>) })),
          );
        } catch {
          // Skip
        }
        try {
          const admSnap = await getDocs(query(collection(db, 'admins'), limit(100)));
          setStaffAdmins(admSnap.docs.map((d) => d.data() as AdminUserRecord));
        } catch {
          // Skip
        }
        try {
          const logSnap = await getDocs(query(collection(db, 'syncLogs'), limit(30)));
          setSyncLogs(
            logSnap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<SyncLog, 'id'>) }))
              .reverse(),
          );
        } catch {
          // Skip
        }
      }
    },
    [currentRole, isStaff, isSuperAdmin, isTreasurerOrAbove, myAccessRequest],
  );

  // Live real-time listeners for ALL public data (changes push instantly to every phone!)
  useEffect(() => {
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'publicConfig', 'main'),
        (snap) => {
          if (!snap.exists()) return;
          const d = snap.data() as PublicConfig;
          const normalizedLegalName =
            d.legalName && /DITIB\s*[–—-]\s*Türkisch/i.test(d.legalName)
              ? 'DITIB-Burscheid Türkisch Islamischer Kultur Verein e. V.'
              : d.legalName || DEFAULT_PUBLIC_CONFIG.legalName;
          setPublicConfig({
            ...DEFAULT_PUBLIC_CONFIG,
            ...d,
            legalName: normalizedLegalName,
            prayerTimes: { ...DEFAULT_PUBLIC_CONFIG.prayerTimes, ...(d.prayerTimes || {}) },
          });
        },
        () => {},
      ),
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'themeConfig', 'main'),
        (snap) => {
          if (!snap.exists()) return;
          if (Date.now() < localThemeDirtyUntilRef.current || snap.metadata.hasPendingWrites) return;
          const pages = (snap.data() as { pages?: AppThemeMap }).pages;
          if (pages && typeof pages === 'object') {
            setThemeMap(pages);
            saveLocalTheme(pages);
          }
        },
        () => {},
      ),
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'themeConfig', 'elements'),
        (snap) => {
          if (!snap.exists()) return;
          if (
            Date.now() < localElementThemeDirtyUntilRef.current ||
            snap.metadata.hasPendingWrites
          ) {
            return;
          }
          const pages = (snap.data() as { pages?: AppElementThemeMap }).pages;
          if (pages && typeof pages === 'object') {
            setElementThemeMap(pages);
            saveLocalElementTheme(pages);
          }
        },
        () => {},
      ),
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'themeConfig', 'subtabs'),
        (snap) => {
          if (!snap.exists()) return;
          if (snap.metadata.hasPendingWrites) return;
          if (Date.now() < localSubTabColorsDirtyUntilRef.current) return;
          const pages = (snap.data() as { pages?: Record<string, string> }).pages;
          if (pages && typeof pages === 'object') {
            setSubTabColors(pages);
            try {
              localStorage.setItem('ditib_subtab_colors_v1', JSON.stringify(pages));
            } catch {
              // ignore
            }
          }
        },
        () => {},
      ),
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'appSettings', 'layout'),
        (snap) => {
          if (!snap.exists()) return;
          const d = snap.data() as Partial<LayoutOrderConfig> & { years?: number[] };
          if (Array.isArray(d.tabOrder) && Array.isArray(d.kasseSubOrder) && Array.isArray(d.committeeOrder)) {
            const nextOrder: LayoutOrderConfig = {
              tabOrder: mergeTabOrderWithDefaults(d.tabOrder),
              homeSubOrder: mergeHomeSubOrderWithDefaults(d.homeSubOrder),
              membersSubOrder: mergeOrderWithDefaults(d.membersSubOrder, DEFAULT_MEMBERS_SUB_ORDER),
              kasseSubOrder: mergeOrderWithDefaults(d.kasseSubOrder, DEFAULT_KASSE_SUB_ORDER),
              committeeOrder: mergeOrderWithDefaults(d.committeeOrder, DEFAULT_COMMITTEE_ORDER),
            };
            setLayoutOrder(nextOrder);
            saveLayoutOrder(nextOrder);
          }
          if (Array.isArray(d.years) && d.years.length > 0) {
            const validYears = Array.from(
              new Set(d.years.filter((n) => typeof n === 'number' && n >= 2000 && n <= 2100)),
            ).sort((a, b) => a - b);
            if (validYears.length > 0) {
              setYears(validYears);
              try {
                localStorage.setItem('ditib_years_v1', JSON.stringify(validYears));
              } catch {
                // ignore
              }
            }
          }
        },
        () => {},
      ),
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'appSettings', 'heroMedia'),
        (snap) => {
          if (Date.now() < localHeroDirtyUntilRef.current || snap.metadata.hasPendingWrites) return;
          if (!snap.exists()) {
            setHeroMedia(null);
            try {
              localStorage.removeItem('ditib_home_hero_media_v1');
            } catch {
              // ignore
            }
            return;
          }
          const d = snap.data() as HomeHeroMedia;
          if (d && typeof d.dataUrl === 'string') {
            setHeroMedia(d);
            try {
              localStorage.setItem('ditib_home_hero_media_v1', JSON.stringify(d));
            } catch {
              // ignore
            }
          }
        },
        () => {},
      ),
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'announcements'),
          where('category', 'in', ['news', 'event', 'prayer', 'kermes', 'youth', 'urgent']),
          limit(100),
        ),
        (snap) => {
          if (!snap.empty) {
            hasCloudAnnouncementsRef.current = true;
            setAnnouncements(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, 'id'>) })),
            );
          } else if (hasCloudAnnouncementsRef.current) {
            setAnnouncements([]);
          }
        },
        () => {},
      ),
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'events'),
          where('category', 'in', ['religious', 'kermes', 'youth', 'women', 'meeting', 'education']),
          limit(100),
        ),
        (snap) => {
          if (!snap.empty) {
            hasCloudEventsRef.current = true;
            setEvents(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityEvent, 'id'>) })),
            );
          } else if (hasCloudEventsRef.current) {
            setEvents([]);
          }
        },
        () => {},
      ),
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'committees'),
          where('group', 'in', ['board', 'audit', 'advisory', 'women_board', 'youth_board']),
          limit(100),
        ),
        (snap) => {
          if (!snap.empty) {
            hasCloudCommitteesRef.current = true;
            const list = snap.docs
              .map((d) => {
                const raw = d.data() as CommitteeMember & { sortIndex?: number };
                return {
                  item: {
                    id: d.id,
                    group: raw.group,
                    roleTitle: raw.roleTitle,
                    fullName: raw.fullName,
                    phone: raw.phone || undefined,
                    email: raw.email || undefined,
                    duties: raw.duties || undefined,
                    photoDataUrl: raw.photoDataUrl || undefined,
                  } as CommitteeMember,
                  sortIndex: typeof raw.sortIndex === 'number' ? raw.sortIndex : 0,
                };
              })
              .sort((a, b) => a.sortIndex - b.sortIndex)
              .map((x) => x.item);
            const mergedList = ensureBranchBoardsPresent(list, lang);
            setCommittees(mergedList);
            try {
              localStorage.setItem(COMMITTEES_STORAGE_KEY, JSON.stringify(mergedList));
            } catch {
              // ignore
            }
          } else if (hasCloudCommitteesRef.current) {
            setCommittees([]);
          }
        },
        () => {},
      ),
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'galleryPhotos'),
          where('category', 'in', ['mosque', 'event', 'kermes', 'youth', 'community']),
          limit(200),
        ),
        (snap) => {
          if (!snap.empty) {
            hasCloudGalleryRef.current = true;
            const list = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<GalleryPhoto, 'id'>),
            }));
            setGalleryPhotos(list);
            try {
              localStorage.setItem(GALLERY_STORAGE_KEY, JSON.stringify(list));
            } catch {
              // ignore
            }
          } else if (hasCloudGalleryRef.current) {
            setGalleryPhotos([]);
          }
        },
        () => {},
      ),
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'appSettings', 'memorial'),
        (snap) => {
          if (!snap.exists()) return;
          const data = snap.data() as Partial<MemorialSettings>;
          if (typeof data.title === 'string' && data.title.trim()) {
            const nextSettings: MemorialSettings = {
              title: data.title,
              subtitle: typeof data.subtitle === 'string' ? data.subtitle : '',
            };
            setMemorialSettings(nextSettings);
            try {
              localStorage.setItem('ditib_memorial_settings_v1', JSON.stringify(nextSettings));
            } catch {
              // ignore
            }
          }
        },
        () => {},
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'memorials'), where('sortIndex', '>=', 0), limit(200)),
        (snap) => {
          if (!snap.empty) {
            hasCloudMemorialsRef.current = true;
            const list = snap.docs
              .map((d) => ({
                id: d.id,
                ...(d.data() as Omit<MemorialEntry, 'id'>),
              }))
              .sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0));
            setMemorialEntries(list);
            try {
              localStorage.setItem('ditib_memorials_v1', JSON.stringify(list));
            } catch {
              // ignore
            }
          } else if (hasCloudMemorialsRef.current) {
            setMemorialEntries([]);
          }
        },
        () => {},
      ),
    );

    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, []);

  // Live listener for own admin role, access request approval, and granular permissions
  const currentUid = user?.uid || '';
  const currentEmailLower = (user?.email || '').trim().toLowerCase();
  const currentVerified = Boolean(user && (user.emailVerified || isSyntheticEmail(currentEmailLower)));

  useEffect(() => {
    if (!authReady || !currentUid) return;
    if (isOwnerAdminEmail(currentEmailLower)) return;

    const unsubs: Array<() => void> = [];
    let isStaffDocPresent = false;

    if (currentVerified) {
      unsubs.push(
        onSnapshot(
          doc(db, 'admins', currentUid),
          (admSnap) => {
            if (admSnap.exists()) {
              isStaffDocPresent = true;
              const role = (admSnap.data() as AdminUserRecord).role;
              if (role === 'developer') setCurrentRole('developer');
              else if (role === 'admin') setCurrentRole('admin');
              else if (role === 'treasurer' || role === 'kassa') setCurrentRole('treasurer');
              else setCurrentRole('manager');
              setMyAccessRequest(null);
            } else if (isStaffDocPresent) {
              isStaffDocPresent = false;
              setCurrentRole('guest');
            }
          },
          () => {},
        ),
      );
    }

    unsubs.push(
      onSnapshot(
        doc(db, 'accessRequests', currentUid),
        (reqSnap) => {
          if (isStaffDocPresent) return;
          if (reqSnap.exists()) {
            const req = { id: reqSnap.id, ...(reqSnap.data() as Omit<AccessRequest, 'id'>) };
            setMyAccessRequest(req);
            if (currentVerified && req.status === 'approved') {
              setCurrentRole('member');
            } else {
              setCurrentRole('guest');
            }
          } else {
            setMyAccessRequest(null);
            setCurrentRole('guest');
          }
        },
        () => {},
      ),
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, currentEmailLower, currentUid, currentVerified]);

  // Live listener for custom per-user View/Edit permissions (own doc for members, all docs for super admins)
  useEffect(() => {
    if (!authReady || !currentUid || !currentVerified) return;
    const permQuery = isSuperAdmin
      ? query(collection(db, 'userPermissions'), limit(200))
      : query(
          collection(db, 'userPermissions'),
          where('email', '==', currentEmailLower),
          limit(5),
        );
    return onSnapshot(
      permQuery,
      (snap) => {
        const next: Record<string, CustomUserPermission> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as {
            email?: string;
            uid?: string;
            username?: string;
            displayName?: string;
            displayRole?: string;
            canApproveLogins?: boolean;
            staffRole?: string;
            pages?: PagePermissionMap;
          };
          const emailKey = (data.email || '').trim().toLowerCase();
          if (!emailKey) return;
          const sr = data.staffRole;
          const validStaffRole =
            sr === 'developer' || sr === 'admin' || sr === 'manager' || sr === 'treasurer'
              ? sr
              : sr === 'kassa'
              ? 'treasurer'
              : sr === 'board'
              ? 'manager'
              : undefined;
          next[emailKey] = {
            email: emailKey,
            uid: data.uid || undefined,
            username: data.username || undefined,
            displayName: data.displayName || undefined,
            displayRole: data.displayRole || undefined,
            canApproveLogins: Boolean(data.canApproveLogins),
            staffRole: validStaffRole,
            pages: data.pages || {},
            updatedAt: new Date().toISOString(),
          };
        });
        setCustomPermissions(next);
        try {
          localStorage.setItem(CUSTOM_PERMISSIONS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }

        // Auto-activate email-assigned staffRole on first verified login (NO manual Firebase UID needed!)
        const myInvite = next[currentEmailLower];
        if (
          myInvite?.staffRole &&
          !isOwnerAdminEmail(currentEmailLower) &&
          currentRole !== myInvite.staffRole &&
          claimedAdminUidRef.current !== currentUid
        ) {
          claimedAdminUidRef.current = currentUid;
          void setDoc(doc(db, 'admins', currentUid), {
            uid: currentUid,
            email: currentEmailLower,
            displayName: (myInvite.displayName || user?.displayName || currentEmailLower.split('@')[0]).slice(0, 120),
            role: myInvite.staffRole,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
            .then(() => {
              setCurrentRole(myInvite.staffRole!);
            })
            .catch(() => {
              // If already created with same role or updated, ignore silently
            });
        }
      },
      () => {},
    );
  }, [authReady, currentEmailLower, currentRole, currentUid, currentVerified, isSuperAdmin, user?.displayName]);

  // Lightweight online presence tracking (quota-safe 3-minute heartbeat while tab is visible)
  useEffect(() => {
    if (!authReady || !currentUid) {
      setOnlineUsers([]);
      return;
    }
    const isTrusted = currentVerified || isSyntheticEmail(currentEmailLower);
    if (!isTrusted) {
      setOnlineUsers([]);
      return;
    }
    const safeName = (
      user?.displayName ||
      myAccessRequest?.displayName ||
      (currentEmailLower ? currentEmailLower.split('@')[0] : '') ||
      'Üye'
    )
      .trim()
      .slice(0, 80);
    const roleMap: Record<AppRole, string> = {
      developer: 'Geliştirici',
      admin: 'Yönetici',
      manager: 'Kurul',
      treasurer: 'Muhasip',
      member: 'Üye',
      guest: 'Misafir',
    };
    const roleLabel = (roleMap[currentRole] || 'Üye').slice(0, 40);
    const presenceRef = doc(db, 'presence', currentUid);
    let lastWriteAt = 0;

    const sendHeartbeat = (force = false) => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden' && !force) {
        return;
      }
      const now = Date.now();
      if (!force && now - lastWriteAt < 2 * 60 * 1000) return;
      lastWriteAt = now;
      void setDoc(presenceRef, {
        uid: currentUid,
        displayName: safeName,
        roleLabel,
        online: true,
        lastSeenMs: now,
        updatedAt: serverTimestamp(),
      }).catch(() => {
        // Ignore transient offline/quota errors for presence heartbeat
      });
    };

    sendHeartbeat(true);
    const intervalId = window.setInterval(() => sendHeartbeat(false), 3 * 60 * 1000);
    const onVisChange = () => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat(false);
      }
    };
    document.addEventListener('visibilitychange', onVisChange);

    const q = query(collection(db, 'presence'), where('online', '==', true), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const cutoff = Date.now() - 5 * 60 * 1000;
        const list: OnlineUserEntry[] = [];
        snap.docs.forEach((d) => {
          const data = d.data() as {
            uid?: string;
            displayName?: string;
            roleLabel?: string;
            online?: boolean;
            lastSeenMs?: number;
          };
          if (!data.online || !data.uid) return;
          if (data.uid !== currentUid && (data.lastSeenMs || 0) < cutoff) return;
          list.push({
            uid: data.uid,
            displayName: (data.displayName || 'Üye').trim(),
            roleLabel: (data.roleLabel || 'Üye').trim(),
            isSelf: data.uid === currentUid,
          });
        });
        list.sort((a, b) => {
          if (Boolean(a.isSelf) !== Boolean(b.isSelf)) return a.isSelf ? -1 : 1;
          return a.displayName.localeCompare(b.displayName, 'tr');
        });
        setOnlineUsers(list);
      },
      () => {
        // Keep silent if presence read is unavailable
      },
    );

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisChange);
      unsub();
    };
  }, [
    authReady,
    currentEmailLower,
    currentRole,
    currentUid,
    currentVerified,
    myAccessRequest?.displayName,
    user?.displayName,
  ]);

  // Live real-time listeners for private data gated by exact role / approved pages
  const allowedPagesKey = (myAccessRequest?.allowedPages || []).slice().sort().join(',');
  useEffect(() => {
    if (!authReady || !currentUid) return;
    if (!isStaff && currentRole !== 'member') {
      setMembers([]);
      setMemberPhotos({});
      setYearPayments({});
      setTransactions([]);
      setReceipts([]);
      setSyncLogs([]);
      setAccessRequests([]);
      setStaffAdmins([]);
      return;
    }

    const allowedList = allowedPagesKey ? allowedPagesKey.split(',') : [];
    const allowMembers = isStaff || (currentRole === 'member' && allowedList.includes('members'));
    const allowKasse = isStaff || (currentRole === 'member' && allowedList.includes('kasse'));
    const allowReports = isStaff || (currentRole === 'member' && allowedList.includes('reports'));

    const unsubs: Array<() => void> = [];

    if (isStaff || allowReports) {
      unsubs.push(
        onSnapshot(
          doc(db, 'privateConfig', 'tax'),
          (snap) => {
            if (snap.exists()) {
              setPrivateConfig({ ...DEFAULT_PRIVATE_CONFIG, ...(snap.data() as PrivateConfig) });
            }
          },
          () => {},
        ),
      );
    }

    if (allowMembers || allowReports) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'members'), limit(1500)),
          (snap) => {
            setMembers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Member, 'id'>) })));
          },
          () => {},
        ),
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'memberPayments'), where('year', '==', year), limit(500)),
          (snap) => {
            const payMap: Record<string, MemberYearPayment> = {};
            snap.docs.forEach((d) => {
              const data = d.data() as Omit<MemberYearPayment, 'id'>;
              payMap[data.memberId] = { id: d.id, ...data };
            });
            setYearPayments(payMap);
          },
          () => {},
        ),
      );
    }

    if (allowMembers) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'memberPhotos'), limit(500)),
          (snap) => {
            const photos: Record<string, string> = {};
            snap.docs.forEach((d) => {
              const data = d.data() as { memberId?: string; dataUrl?: string };
              if (data.dataUrl) photos[data.memberId || d.id] = data.dataUrl;
            });
            setMemberPhotos(photos);
          },
          () => {},
        ),
      );
    }

    if (allowKasse || allowReports) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'transactions'), limit(1000)),
          (snap) => {
            setTransactions(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CashTransaction, 'id'>) })),
            );
          },
          () => {},
        ),
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'receipts'), limit(300)),
          (snap) => {
            setReceipts(
              snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReceiptRecord, 'id'>) })),
            );
          },
          () => {},
        ),
      );
    }

    if (isSuperAdmin) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'accessRequests'), limit(200)),
          (snap) => {
            const list = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<AccessRequest, 'id'>),
            }));
            setAccessRequests(list);

            const pendingList = list.filter((r) => r.status === 'pending');
            if (!pendingInitializedRef.current) {
              seenPendingUidsRef.current = new Set(pendingList.map((r) => r.uid));
              pendingInitializedRef.current = true;
            } else {
              const newlyAdded = pendingList.find((r) => !seenPendingUidsRef.current.has(r.uid));
              seenPendingUidsRef.current = new Set(pendingList.map((r) => r.uid));
              if (newlyAdded) {
                setIncomingLoginAlert(newlyAdded);
                playLoginAlertChime();
                if (
                  typeof window !== 'undefined' &&
                  'Notification' in window &&
                  Notification.permission === 'granted'
                ) {
                  try {
                    const n = new Notification('Yeni Login Talebi · DITIB Burscheid', {
                      body: `${newlyAdded.displayName || 'Kullanıcı'}${
                        newlyAdded.username ? ` (@${newlyAdded.username})` : ''
                      } — ${formatPortalRoleLabel(newlyAdded.requestedRole, lang)}`,
                    });
                    n.onclick = () => {
                      window.focus();
                      setActiveTab('access');
                      setIncomingLoginAlert(null);
                      n.close();
                    };
                  } catch {
                    // Browser notification failed gracefully; in-app popup still visible
                  }
                }
              }
            }
          },
          () => {},
        ),
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'admins'), limit(100)),
          (snap) => {
            setStaffAdmins(snap.docs.map((d) => d.data() as AdminUserRecord));
          },
          () => {},
        ),
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'syncLogs'), limit(30)),
          (snap) => {
            setSyncLogs(
              snap.docs
                .map((d) => ({ id: d.id, ...(d.data() as Omit<SyncLog, 'id'>) }))
                .reverse(),
            );
          },
          () => {},
        ),
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'revisions'), orderBy('timestamp', 'desc'), limit(10)),
          (snap) => {
            if (snap.empty) return;
            const list: RevisionEntry[] = [];
            snap.docs.forEach((d) => {
              const raw = d.data() as {
                timestamp: string;
                userEmail: string;
                userName: string;
                userRole: string;
                action: string;
                summary: string;
                snapshotJson: string;
              };
              try {
                const snapshot = JSON.parse(raw.snapshotJson) as RevisionEntry['snapshot'];
                list.push({
                  id: d.id,
                  timestamp: raw.timestamp,
                  userEmail: raw.userEmail,
                  userName: raw.userName,
                  userRole: raw.userRole,
                  action: raw.action,
                  summary: raw.summary,
                  snapshot,
                });
              } catch {
                // ignore invalid snapshot json
              }
            });
            list.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
            const latestTen = list.slice(0, 10);
            setRevisions(latestTen);
            saveRevisions(latestTen);
          },
          () => {},
        ),
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [allowedPagesKey, authReady, currentRole, currentUid, isStaff, isSuperAdmin, isTreasurerOrAbove, year]);

  // Theme editing handlers (with automatic debounced live sync to Firestore for all phones)
  const scheduleThemeCloudSync = useCallback(
    (nextTheme: AppThemeMap) => {
      localThemeDirtyUntilRef.current = Date.now() + 4000;
      if (!auth.currentUser || !isSuperAdmin) return;
      if (themeSaveTimerRef.current) {
        window.clearTimeout(themeSaveTimerRef.current);
      }
      themeSaveTimerRef.current = window.setTimeout(() => {
        localThemeDirtyUntilRef.current = Date.now() + 4000;
        void setDoc(doc(db, 'themeConfig', 'main'), {
          pages: nextTheme,
          updatedAt: serverTimestamp(),
        })
          .then(() => {
            localThemeDirtyUntilRef.current = Date.now() + 2000;
          })
          .catch((err) => {
            console.warn('themeConfig/main sync failed:', err);
          });
      }, 600);
    },
    [isSuperAdmin],
  );

  const scheduleElementThemeCloudSync = useCallback(
    (nextElements: AppElementThemeMap) => {
      localElementThemeDirtyUntilRef.current = Date.now() + 4000;
      if (!auth.currentUser || !isSuperAdmin) return;
      if (elementThemeSaveTimerRef.current) {
        window.clearTimeout(elementThemeSaveTimerRef.current);
      }
      elementThemeSaveTimerRef.current = window.setTimeout(() => {
        localElementThemeDirtyUntilRef.current = Date.now() + 4000;
        void setDoc(doc(db, 'themeConfig', 'elements'), {
          pages: nextElements,
          updatedAt: serverTimestamp(),
        })
          .then(() => {
            localElementThemeDirtyUntilRef.current = Date.now() + 2000;
          })
          .catch((err) => {
            console.warn('themeConfig/elements sync failed:', err);
          });
      }, 600);
    },
    [isSuperAdmin],
  );

  const pushThemeHistory = () => {
    const prevTheme = themeMapRef.current;
    const prevElements = elementThemeMapRef.current;
    themeHistoryRef.current = [
      ...themeHistoryRef.current.slice(-29),
      { theme: prevTheme, elements: prevElements },
    ];
    setThemeUndoCount(themeHistoryRef.current.length);
    pushGlobalUndo(
      lang === 'de' ? 'Farbänderung' : 'Renk Değişikliği',
      () => {
        setThemeMap(prevTheme);
        saveLocalTheme(prevTheme);
        scheduleThemeCloudSync(prevTheme);
        setElementThemeMap(prevElements);
        saveLocalElementTheme(prevElements);
        scheduleElementThemeCloudSync(prevElements);
      },
    );
  };

  const handleChangeThemeArea = (
    page: NavTab,
    area: ThemeAreaKey,
    patch: Partial<AreaStyleConfig>,
  ) => {
    pushThemeHistory();
    const prev = themeMapRef.current;
    const next: AppThemeMap = {
      ...prev,
      [page]: {
        ...(prev[page] || {}),
        [area]: {
          ...(prev[page]?.[area] || {}),
          ...patch,
        },
      },
    };
    setThemeMap(next);
    saveLocalTheme(next);
    scheduleThemeCloudSync(next);
  };

  const handleChangeThemeElement = (
    page: NavTab,
    elementKey: string,
    patch: Partial<AreaStyleConfig>,
  ) => {
    pushThemeHistory();
    const prev = elementThemeMapRef.current;
    const next: AppElementThemeMap = {
      ...prev,
      [page]: {
        ...(prev[page] || {}),
        [elementKey]: {
          ...(prev[page]?.[elementKey] || {}),
          ...patch,
        },
      },
    };
    setElementThemeMap(next);
    saveLocalElementTheme(next);
    scheduleElementThemeCloudSync(next);
  };

  const handleResetThemeElement = (page: NavTab, elementKey: string) => {
    pushThemeHistory();
    const prev = elementThemeMapRef.current;
    const pageMap = { ...(prev[page] || {}) };
    delete pageMap[elementKey];
    const next: AppElementThemeMap = { ...prev };
    if (Object.keys(pageMap).length === 0) {
      delete next[page];
    } else {
      next[page] = pageMap;
    }
    setElementThemeMap(next);
    saveLocalElementTheme(next);
    scheduleElementThemeCloudSync(next);
  };

  const handleResetThemePage = (page: NavTab) => {
    pushThemeHistory();
    const nextTheme = { ...themeMapRef.current };
    delete nextTheme[page];
    setThemeMap(nextTheme);
    saveLocalTheme(nextTheme);
    scheduleThemeCloudSync(nextTheme);

    const nextElements = { ...elementThemeMapRef.current };
    delete nextElements[page];
    setElementThemeMap(nextElements);
    saveLocalElementTheme(nextElements);
    scheduleElementThemeCloudSync(nextElements);
    setPaletteSelectedElement(null);
  };

  const handleUndoTheme = () => {
    const stack = themeHistoryRef.current;
    if (stack.length === 0) return;
    const previous = stack[stack.length - 1];
    themeHistoryRef.current = stack.slice(0, -1);
    setThemeUndoCount(themeHistoryRef.current.length);
    setThemeMap(previous.theme);
    saveLocalTheme(previous.theme);
    scheduleThemeCloudSync(previous.theme);
    setElementThemeMap(previous.elements);
    saveLocalElementTheme(previous.elements);
    scheduleElementThemeCloudSync(previous.elements);
  };

  const handleSaveThemeCloud = async () => {
    saveLocalTheme(themeMap);
    saveLocalElementTheme(elementThemeMap);
    if (!isSuperAdmin) {
      showToast(
        lang === 'de'
          ? 'Farben lokal gespeichert.'
          : 'Renk ayarları tarayıcıda kaydedildi.',
        'info',
      );
      return;
    }
    if (themeSaveTimerRef.current) {
      window.clearTimeout(themeSaveTimerRef.current);
      themeSaveTimerRef.current = null;
    }
    if (elementThemeSaveTimerRef.current) {
      window.clearTimeout(elementThemeSaveTimerRef.current);
      elementThemeSaveTimerRef.current = null;
    }
    localThemeDirtyUntilRef.current = Date.now() + 2000;
    localElementThemeDirtyUntilRef.current = Date.now() + 2000;
    try {
      await Promise.all([
        setDoc(doc(db, 'themeConfig', 'main'), {
          pages: themeMap,
          updatedAt: serverTimestamp(),
        }),
        setDoc(doc(db, 'themeConfig', 'elements'), {
          pages: elementThemeMap,
          updatedAt: serverTimestamp(),
        }),
      ]);
      showToast(t.savedToast);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'themeConfig/main');
    }
  };

  const syncBackupToGithub = async (
    fbLabel: string,
  ): Promise<{ ok: boolean; skipped?: boolean; configured?: boolean; message?: string }> => {
    if (!user || !isStaff) {
      return { ok: false, configured: githubStatus.configured };
    }
    const payload = {
      ...buildBackupPayload(),
      layoutOrder,
      customPermissions,
      revisionCount: revisions.length + 1,
    };
    const idToken = await user.getIdToken();
    const resp = await fetch('/api/github-sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        payload,
        commitMessage: `Ditib Burscheid sync (${members.length} members, ${transactions.length} tx)`,
      }),
    });
    const result = (await resp.json()) as {
      ok?: boolean;
      skipped?: boolean;
      configured?: boolean;
      commitSha?: string;
      repo?: string;
      message?: string;
    };

    const logId = makeSafeId('sync');
    if (result.ok) {
      await setDoc(doc(db, 'syncLogs', logId), {
        status: 'success',
        commitSha: String(result.commitSha || '').slice(0, 80),
        targetRepo: String(result.repo || '').slice(0, 160),
        summary: result.skipped
          ? `${fbLabel} · GitHub yedek güncel`
          : `${fbLabel} · GitHub ✓ · ${members.length} members · ${transactions.length} tx`,
        memberCount: members.length,
        txCount: transactions.length,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      return { ok: true, skipped: Boolean(result.skipped), configured: true };
    }
    if (result.configured === false) {
      await setDoc(doc(db, 'syncLogs', logId), {
        status: 'unconfigured',
        summary: `${fbLabel} · GitHub token pending`,
        memberCount: members.length,
        txCount: transactions.length,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      return { ok: false, configured: false };
    }
    await setDoc(doc(db, 'syncLogs', logId), {
      status: 'error',
      summary: `${fbLabel} · ${String(result.message || 'Sync error').slice(0, 340)}`,
      memberCount: members.length,
      txCount: transactions.length,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
    });
    return { ok: false, configured: true, message: result.message || 'Sync failed' };
  };

  const checkCloudflareDeployStatus = async (commitSha: string, attempt = 0) => {
    if (!user || !isOwnerAdminEmail(user.email) || !commitSha) return;
    if (deployPollTimerRef.current) {
      window.clearTimeout(deployPollTimerRef.current);
      deployPollTimerRef.current = null;
    }
    setDeployReport((prev) => (prev ? { ...prev, checkingCloudflare: true } : prev));
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch(`/api/github-deploy-status?sha=${encodeURIComponent(commitSha)}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        cloudflare?: CloudflareDeployStatus;
      };
      if (data.ok && data.cloudflare) {
        const cf = data.cloudflare;
        setDeployReport((prev) =>
          prev && prev.source.commitSha === commitSha
            ? { ...prev, cloudflare: cf, checkingCloudflare: false }
            : prev,
        );
        // Auto-poll while Cloudflare build is waiting/running (up to ~80s)
        if ((cf.state === 'waiting' || cf.state === 'pending') && attempt < 10) {
          deployPollTimerRef.current = window.setTimeout(() => {
            void checkCloudflareDeployStatus(commitSha, attempt + 1);
          }, 8000);
        }
        return;
      }
    } catch {
      // Ignore transient polling failures
    }
    setDeployReport((prev) => (prev ? { ...prev, checkingCloudflare: false } : prev));
  };

  const syncSourceToGithub = async () => {
    if (!user) return null;
    const idToken = await user.getIdToken();
    const resp = await fetch('/api/github-source-sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        commitMessage: `chore: update Ditib Burscheid (${new Date().toISOString().slice(0, 16).replace('T', ' ')})`,
      }),
    });
    const data = (await resp.json()) as {
      ok?: boolean;
      configured?: boolean;
      skipped?: boolean;
      repo?: string;
      branch?: string;
      commitSha?: string;
      commitUrl?: string;
      changedCount?: number;
      deletedCount?: number;
      totalFiles?: number;
      message?: string;
      cloudflare?: CloudflareDeployStatus;
    };
    return { statusCode: resp.status, ...data };
  };

  const handleRefreshAll = async (options?: {
    silentToast?: boolean;
    fbLabel?: string;
  }): Promise<{ ok: boolean; configured?: boolean; message?: string }> => {
    setIsRefreshing(true);
    if (deployPollTimerRef.current) {
      window.clearTimeout(deployPollTimerRef.current);
      deployPollTimerRef.current = null;
    }
    const isOwner = Boolean(user && isOwnerAdminEmail(user.email));
    const defaultRepo = githubStatus.repo || 'ngelektronik-netizen/Ditip-Burscheid';
    const defaultBranch = githubStatus.branch || 'main';

    if (isOwner) {
      setDeployReport({
        running: true,
        backup: { status: 'idle' },
        source: { status: 'idle', repo: defaultRepo, branch: defaultBranch },
        cloudflare: null,
      });
    }

    try {
      await loadPublicData();
      if (isStaff || currentRole === 'member') {
        await loadPrivateData(year);
      }
      const res = await fetchDitibBurscheidPrayerTimes(publicConfig.prayerTimes);
      setLivePrayerTimes(res.times);
      setPrayerSource(res.source);
      setHijriDate(res.hijriDate);

      try {
        const stResp = await fetch('/api/github-status');
        if (stResp.ok) {
          const st = (await stResp.json()) as GitHubSyncStatus;
          setGithubStatus(st);
        }
      } catch {
        // Keep current status if unreachable
      }

      let syncRes: { ok: boolean; skipped?: boolean; configured?: boolean; message?: string } = {
        ok: false,
      };
      if (user && isStaff) {
        // 1. Preserve existing JSON backup sync
        syncRes = await syncBackupToGithub(options?.fbLabel || 'Güncelle');
        if (isOwner) {
          setDeployReport((prev) =>
            prev
              ? {
                  ...prev,
                  backup: {
                    status: syncRes.ok
                      ? syncRes.skipped
                        ? 'skipped'
                        : 'ok'
                      : syncRes.configured === false
                      ? 'unconfigured'
                      : 'error',
                    message: syncRes.message,
                  },
                }
              : prev,
          );
        }

        // 2. Push source code files to GitHub main branch (owner admin only)
        if (isOwner) {
          const srcRes = await syncSourceToGithub();
          if (srcRes) {
            const nextStatus: GitHubSyncReport['source']['status'] = srcRes.ok
              ? srcRes.skipped
                ? 'skipped'
                : 'ok'
              : srcRes.configured === false
              ? 'unconfigured'
              : srcRes.statusCode === 403
              ? 'forbidden'
              : 'error';
            setDeployReport((prev) => ({
              running: false,
              backup: prev?.backup || { status: syncRes.ok ? 'ok' : 'error' },
              source: {
                status: nextStatus,
                repo: srcRes.repo || defaultRepo,
                branch: srcRes.branch || defaultBranch,
                commitSha: srcRes.commitSha,
                commitUrl: srcRes.commitUrl,
                changedCount: srcRes.changedCount,
                deletedCount: srcRes.deletedCount,
                totalFiles: srcRes.totalFiles,
                message: srcRes.message,
              },
              cloudflare: srcRes.cloudflare || null,
            }));

            if (
              srcRes.ok &&
              srcRes.commitSha &&
              (!srcRes.cloudflare ||
                srcRes.cloudflare.state === 'waiting' ||
                srcRes.cloudflare.state === 'pending')
            ) {
              deployPollTimerRef.current = window.setTimeout(() => {
                void checkCloudflareDeployStatus(srcRes.commitSha!, 1);
              }, 8000);
            }

            if (!options?.silentToast) {
              if (srcRes.ok && srcRes.skipped) {
                showToast(`${t.refreshedToast} · GitHub güncel (yeni commit gerekmedi)`, 'info');
              } else if (srcRes.ok) {
                showToast(
                  `${t.refreshedToast} · GitHub ✓ (${srcRes.changedCount || 0} dosya gönderildi)`,
                  'success',
                );
              } else if (srcRes.configured === false) {
                showToast(`${t.refreshedToast} · ${t.githubNotConfigured}`, 'info');
              } else {
                showToast(`${t.refreshedToast} · GitHub: ${srcRes.message || 'Hata'}`, 'error');
              }
            }
          }
        } else if (!options?.silentToast) {
          if (syncRes.ok) {
            showToast(`${t.refreshedToast} · GitHub ✓`, 'success');
          } else if (syncRes.configured === false) {
            showToast(`${t.refreshedToast} · ${t.githubNotConfigured}`, 'info');
          } else {
            showToast(`${t.refreshedToast} · GitHub: ${syncRes.message || 'Sync failed'}`, 'error');
          }
        }
      } else if (!options?.silentToast) {
        showToast(t.refreshedToast, 'info');
      }
      return syncRes;
    } catch (err) {
      if (isOwner) {
        setDeployReport((prev) =>
          prev
            ? {
                ...prev,
                running: false,
                source: {
                  ...prev.source,
                  status: 'error',
                  message: err instanceof Error ? err.message : 'Sync failed',
                },
              }
            : prev,
        );
      }
      if (!options?.silentToast) {
        showToast(`${t.errorPrefix}: ${err instanceof Error ? err.message : ''}`, 'error');
      }
      return { ok: false, message: err instanceof Error ? err.message : 'Refresh failed' };
    } finally {
      setIsRefreshing(false);
    }
  };

  const buildBackupPayload = () => ({
    exportedAt: new Date().toISOString(),
    app: 'Ditib Burscheid',
    publicConfig: {
      clubName: publicConfig.clubName,
      legalName: publicConfig.legalName,
      street: publicConfig.street,
      postalCity: publicConfig.postalCity,
      phone: publicConfig.phone,
      publicEmail: publicConfig.publicEmail,
      openingHours: publicConfig.openingHours,
      iban: publicConfig.iban,
      bic: publicConfig.bic,
      bankName: publicConfig.bankName,
      prayerCity: publicConfig.prayerCity,
      prayerTimes: publicConfig.prayerTimes,
      funeralFundNote: publicConfig.funeralFundNote,
    },
    privateConfig: isStaff ? { ...privateConfig, updatedAt: undefined } : undefined,
    committees,
    galleryMeta: galleryPhotos.map(({ id, title, category, date, caption }) => ({
      id,
      title,
      category,
      date,
      caption,
    })),
    announcements: announcements.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
    events: events.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
    members: members.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
    yearPayments: Object.values(yearPayments).map(({ updatedAt: _u, ...rest }) => rest),
    transactions: transactions.map(({ createdAt: _c, updatedAt: _u, ...rest }) => rest),
    receiptsMeta: receipts.map(({ imageDataUrl: _img, createdAt: _c, updatedAt: _u, ...rest }) => rest),
  });

  const handleDownloadJsonBackup = () => {
    const payload = buildBackupPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    triggerFileDownload(blob, `ditib-burscheid-backup-${new Date().toISOString().slice(0, 10)}.json`);
  };

  const handleSaveAllAndSyncGithub = async () => {
    if (!isStaff || !user) {
      setLoginModalOpen(true);
      return;
    }
    setIsSaving(true);
    let firebaseOk = false;
    try {
      // 1. Sync active config & theme directly to Firebase Firestore
      try {
        if (isManagerOrAbove) {
          await setDoc(doc(db, 'publicConfig', 'main'), {
            clubName: publicConfig.clubName.trim().slice(0, 120),
            legalName: publicConfig.legalName.trim().slice(0, 180),
            street: publicConfig.street.trim().slice(0, 160),
            postalCity: publicConfig.postalCity.trim().slice(0, 120),
            phone: publicConfig.phone.trim().slice(0, 60),
            publicEmail: publicConfig.publicEmail.trim().slice(0, 160),
            openingHours: publicConfig.openingHours.trim().slice(0, 240),
            iban: publicConfig.iban.trim().slice(0, 64),
            bic: publicConfig.bic.trim().slice(0, 32),
            bankName: publicConfig.bankName.trim().slice(0, 120),
            funeralFundNote: publicConfig.funeralFundNote.trim().slice(0, 600),
            prayerCity: publicConfig.prayerCity.trim().slice(0, 80),
            prayerTimes: publicConfig.prayerTimes,
            updatedAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'appSettings', 'layout'), {
            tabOrder: layoutOrder.tabOrder,
            homeSubOrder: layoutOrder.homeSubOrder,
            membersSubOrder: layoutOrder.membersSubOrder,
            kasseSubOrder: layoutOrder.kasseSubOrder,
            committeeOrder: layoutOrder.committeeOrder,
            years,
            updatedAt: serverTimestamp(),
          });
          if (heroMedia) {
            const safeHeroUrl = heroMedia.dataUrl
              ? await shrinkDataUrlForFirestore(heroMedia.dataUrl, 560000)
              : '';
            const safeRightLogo = heroMedia.rightLogoDataUrl
              ? await shrinkDataUrlForFirestore(heroMedia.rightLogoDataUrl, 220000)
              : '';
            await setDoc(doc(db, 'appSettings', 'heroMedia'), {
              dataUrl: safeHeroUrl,
              height: Math.max(120, Math.min(800, Math.round(heroMedia.height))),
              scale: Math.max(30, Math.min(300, Math.round(heroMedia.scale))),
              fit: heroMedia.fit === 'contain' ? 'contain' : 'cover',
              posY: Math.max(0, Math.min(100, Math.round(heroMedia.posY))),
              opacity: Math.max(0, Math.min(100, Math.round(heroMedia.opacity ?? 22))),
              rightLogoDataUrl: safeRightLogo,
              heroExtraText: (heroMedia.heroExtraText || '').slice(0, 400),
              heroKicker: (heroMedia.heroKicker || '').slice(0, 120),
              updatedAt: serverTimestamp(),
            });
          }
          for (let i = 0; i < committees.length; i++) {
            const item = committees[i];
            const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
            const photoDataUrl = item.photoDataUrl
              ? await shrinkDataUrlForFirestore(item.photoDataUrl, 320000)
              : '';
            await setDoc(doc(db, 'committees', safeId), {
              group: item.group,
              roleTitle: (item.roleTitle || 'Üye').trim().slice(0, 120),
              fullName: (item.fullName || '').trim().slice(0, 140),
              phone: (item.phone || '').trim().slice(0, 60),
              email: (item.email || '').trim().slice(0, 160),
              duties: (item.duties || '').trim().slice(0, 1000),
              photoDataUrl,
              sortIndex: i,
              updatedAt: serverTimestamp(),
            });
          }
          for (const photo of galleryPhotos) {
            const safeId = photo.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
            const safeUrl = await shrinkDataUrlForFirestore(photo.dataUrl, 620000);
            await setDoc(doc(db, 'galleryPhotos', safeId), {
              title: (photo.title || 'Foto').trim().slice(0, 180),
              category: photo.category,
              date: photo.date || new Date().toISOString().slice(0, 10),
              caption: (photo.caption || '').trim().slice(0, 400),
              dataUrl: safeUrl,
              updatedAt: serverTimestamp(),
            });
          }
        }
        if (isSuperAdmin) {
          localThemeDirtyUntilRef.current = Date.now() + 2000;
          localElementThemeDirtyUntilRef.current = Date.now() + 2000;
          localSubTabColorsDirtyUntilRef.current = Date.now() + 2000;
          await Promise.all([
            setDoc(doc(db, 'themeConfig', 'main'), {
              pages: themeMap,
              updatedAt: serverTimestamp(),
            }),
            setDoc(doc(db, 'themeConfig', 'elements'), {
              pages: elementThemeMap,
              updatedAt: serverTimestamp(),
            }),
            setDoc(doc(db, 'themeConfig', 'subtabs'), {
              pages: subTabColors,
              updatedAt: serverTimestamp(),
            }),
          ]);
          for (const [emailKey, rec] of Object.entries(customPermissions)) {
            await setDoc(doc(db, 'userPermissions', toSafeDocId(emailKey, 'perm')), {
              email: emailKey.trim().toLowerCase().slice(0, 180),
              uid: (rec.uid || '').slice(0, 128),
              displayName: (rec.displayName || '').slice(0, 120),
              canApproveLogins: Boolean(rec.canApproveLogins),
              pages: rec.pages || {},
              updatedAt: serverTimestamp(),
            });
          }
        }
        if (isTreasurerOrAbove) {
          await setDoc(doc(db, 'privateConfig', 'tax'), {
            steuernummer: privateConfig.steuernummer.trim().slice(0, 80),
            finanzamt: privateConfig.finanzamt.trim().slice(0, 160),
            vereinsregister: privateConfig.vereinsregister.trim().slice(0, 80),
            amtsgericht: privateConfig.amtsgericht.trim().slice(0, 120),
            freistellungDatum: privateConfig.freistellungDatum.trim().slice(0, 40),
            freistellungZeitraum: privateConfig.freistellungZeitraum.trim().slice(0, 80),
            beguenstigterZweck: privateConfig.beguenstigterZweck.trim().slice(0, 240),
            satzungDatum: privateConfig.satzungDatum.trim().slice(0, 40),
            vorsitzenderName: privateConfig.vorsitzenderName.trim().slice(0, 120),
            kassiererName: privateConfig.kassiererName.trim().slice(0, 120),
            imamName: privateConfig.imamName.trim().slice(0, 120),
            updatedAt: serverTimestamp(),
          });
        }
        firebaseOk = true;
      } catch (fbErr) {
        console.warn('Firebase sync partial warning:', fbErr);
      }

      const fbLabel = firebaseOk ? 'Firebase ✓' : 'Firebase ⚠';

      // 2. Only save changes locally/Firebase — Güncelle (refresh + GitHub/Cloudflare sync) is triggered manually
      if (firebaseOk) {
        showToast(`${t.savedToast} · ${fbLabel}`, 'success');
      } else {
        showToast(`${t.savedToast} · ${fbLabel}`, 'error');
      }

      // 3. Record restorable Revision snapshot
      recordRevision(
        lang === 'de'
          ? 'Speichern (Firebase)'
          : lang === 'ar'
          ? 'حفظ (Firebase)'
          : 'Kayıt (Firebase)',
        `${fbLabel} · ${members.length} üye · ${transactions.length} işlem`,
      );

      setHasUnsavedChanges(false);
    } catch (err) {
      showToast(`${t.errorPrefix}: ${err instanceof Error ? err.message : ''}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // Handle Google sign-in redirect result (important for mobile browsers)
  useEffect(() => {
    consumeGoogleRedirectResult()
      .then(async (redirectUser) => {
        if (!redirectUser) return;
        setUser(redirectUser);
        await resolveUserRole(redirectUser);
        if (isOwnerAdminEmail(redirectUser.email)) {
          setLoginModalOpen(false);
          showToast('Entwickler / Admin girişi başarılı.');
        } else {
          showToast('Google girişi başarılı.');
        }
      })
      .catch((err) => {
        setAuthError(friendlyAuthError(err));
        setLoginModalOpen(true);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auth actions
  const friendlyAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('unauthorized-domain')) {
      return 'Bu alan adı Firebase Console → Authentication → Settings → Authorized domains listesine eklenmeli.';
    }
    if (msg.includes('popup')) {
      return 'Telefonda Google giriş penceresi engellendi. Alttaki "Yönlendirme ile giriş yap" bağlantısını deneyin.';
    }
    if (msg.includes('operation-not-allowed')) {
      return 'E-Posta/Parola girişi Firebase Console içinde henüz etkinleştirilmemiş (Authentication → Sign-in method → Email/Password → Enable). O zamana kadar Google ile giriş yapabilirsiniz.';
    }
    if (msg.includes('invalid-credential') || msg.includes('wrong-password') || msg.includes('user-not-found')) {
      return 'E-posta veya parola hatalı. Bu hesap daha önce sadece Google ile açıldıysa "Parolamı unuttum?" üzerinden yeni bir parola belirleyebilir veya Google ile giriş yapabilirsiniz.';
    }
    if (msg.includes('email-already-in-use')) {
      return 'Bu e-posta adresi zaten kayıtlı. Giriş yapabilir veya "Parolamı unuttum" kullanabilirsiniz.';
    }
    if (msg.includes('weak-password')) {
      return 'Parola çok zayıf (en az 6 karakter girin).';
    }
    if (msg.includes('invalid-email')) {
      return 'Geçerli bir e-posta adresi girin.';
    }
    return msg;
  };

  const handleGoogleSignIn = async (_selectedPortalRole: string, rememberMe = true) => {
    setAuthError(null);
    try {
      const signedInUser = await signInWithGoogle(rememberMe);
      if (!signedInUser) return; // Redirect flow initiated
      await resolveUserRole(signedInUser);
      if (isOwnerAdminEmail(signedInUser.email)) {
        setLoginModalOpen(false);
        showToast('Entwickler / Admin girişi başarılı.');
      }
    } catch (err) {
      setAuthError(friendlyAuthError(err));
    }
  };

  const handleGoogleRedirectSignIn = async (rememberMe = true) => {
    setAuthError(null);
    try {
      await signInWithGoogleRedirect(rememberMe);
    } catch (err) {
      setAuthError(friendlyAuthError(err));
    }
  };

  const resolveLoginEmail = async (identifier: string): Promise<string> => {
    const trimmed = identifier.trim().toLowerCase();
    if (trimmed.includes('@')) return trimmed;
    const cleanUsername = sanitizeUsername(trimmed);
    if (cleanUsername.length < 3) {
      throw new Error(
        lang === 'de'
          ? 'Bitte gültigen Benutzernamen eingeben.'
          : lang === 'ar'
          ? 'يرجى إدخال اسم مستخدم صحيح.'
          : 'Lütfen geçerli bir kullanıcı adı girin.',
      );
    }
    try {
      const snap = await getDoc(doc(db, 'usernames', cleanUsername));
      if (snap.exists()) {
        const data = snap.data() as { email?: string };
        if (data.email) return data.email;
      }
    } catch {
      // Fallback to synthetic domain
    }
    return usernameToSyntheticEmail(cleanUsername);
  };

  const handleEmailSignIn = async (
    identifier: string,
    password: string,
    rememberMe: boolean,
    selectedRole?: PortalRoleKey,
  ) => {
    setAuthError(null);
    try {
      const targetEmail = await resolveLoginEmail(identifier);
      const signedInUser = await signInWithEmail(targetEmail, password, rememberMe);
      await resolveUserRole(signedInUser);
      const isTrusted = signedInUser.emailVerified || isSyntheticEmail(signedInUser.email);
      if (isOwnerAdminEmail(signedInUser.email) && signedInUser.emailVerified) {
        setLoginModalOpen(false);
        showToast('Entwickler / Admin girişi başarılı.');
      } else if (isTrusted) {
        const roleLabel = selectedRole ? formatPortalRoleLabel(selectedRole, lang) : '';
        showToast(roleLabel ? `Giriş başarılı (${roleLabel}).` : 'Giriş başarılı.');
      }
    } catch (err) {
      setAuthError(friendlyAuthError(err));
    }
  };

  const handleEmailRegister = async (
    email: string,
    password: string,
    displayName: string,
    rememberMe: boolean,
  ) => {
    setAuthError(null);
    try {
      const newUser = await registerWithEmail(email, password, displayName, rememberMe);
      await resolveUserRole(newUser);
      showToast('Hesabınız oluşturuldu! E-postanızdaki doğrulama bağlantısına tıklayın.', 'info');
    } catch (err) {
      setAuthError(friendlyAuthError(err));
    }
  };

  const handleRequestWithCredentials = async (
    input: RequestWithCredentialsInput,
  ): Promise<boolean> => {
    setAuthError(null);
    const cleanUsername = sanitizeUsername(input.username);
    const authEmail =
      input.email && input.email.trim()
        ? input.email.trim().toLowerCase()
        : usernameToSyntheticEmail(cleanUsername);
    const isSynth = isSyntheticEmail(authEmail);
    try {
      // Ensure username is not already taken before creating Auth account
      const existingUsername = await getDoc(doc(db, 'usernames', cleanUsername));
      if (existingUsername.exists()) {
        setAuthError(
          lang === 'de'
            ? 'Dieser Benutzername ist bereits vergeben. Bitte wählen Sie einen anderen.'
            : lang === 'ar'
            ? 'اسم المستخدم هذا مستخدم بالفعل. اختر اسماً آخر.'
            : 'Bu kullanıcı adı zaten alınmış. Lütfen başka bir kullanıcı adı seçin.',
        );
        return false;
      }

      const newUser = await registerWithEmail(
        authEmail,
        input.password,
        input.displayName,
        input.rememberMe,
      );

      await setDoc(doc(db, 'usernames', cleanUsername), {
        username: cleanUsername,
        email: authEmail,
        uid: newUser.uid,
        createdAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'accessRequests', newUser.uid), {
        uid: newUser.uid,
        email: authEmail,
        username: cleanUsername,
        displayName: input.displayName.trim().slice(0, 120),
        note: input.note.trim().slice(0, 500),
        requestedRole: input.requestedRole,
        requestedPages: input.requestedPages,
        status: 'pending' as const,
        allowedPages: [] as PermissionPage[],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setUser(newUser);
      showToast(
        isSynth
          ? lang === 'de'
            ? 'Login-Anfrage gesendet! Nach Freigabe können Sie sich direkt mit Benutzer & Passwort anmelden.'
            : 'Giriş talebiniz onay için gönderildi! Onaylandığında kullanıcı adı ve şifrenizle giriş yapabilirsiniz.'
          : lang === 'de'
          ? 'Login-Anfrage gesendet! Bitte E-Mail bestätigen und auf Freigabe warten.'
          : 'Giriş talebiniz onay için gönderildi! E-postanızı doğrulayıp onay bekleyebilirsiniz.',
        'info',
      );
      return true;
    } catch (err) {
      setAuthError(friendlyAuthError(err));
      return false;
    }
  };

  const handlePasswordReset = async (identifier: string): Promise<boolean> => {
    setAuthError(null);
    try {
      const targetEmail = await resolveLoginEmail(identifier);
      await sendResetPasswordEmail(targetEmail);
      return true;
    } catch (err) {
      setAuthError(friendlyAuthError(err));
      return false;
    }
  };

  const handleResendVerification = async () => {
    setAuthError(null);
    try {
      await resendVerificationEmail();
      showToast('Doğrulama e-postası tekrar gönderildi.', 'info');
    } catch (err) {
      setAuthError(friendlyAuthError(err));
    }
  };

  const handleRefreshVerification = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    const fresh = auth.currentUser;
    setUser(fresh);
    await resolveUserRole(fresh);
    if (fresh.emailVerified) {
      showToast('E-posta doğrulandı! Yetkileriniz güncellendi.');
    } else {
      showToast('E-posta henüz doğrulanmamış. Lütfen gelen kutunuzdaki bağlantıya tıklayın.', 'info');
    }
  };

  const handleSignOut = async () => {
    if (user?.uid) {
      await deleteDoc(doc(db, 'presence', user.uid)).catch(() => {});
    }
    await signOutUser();
    setCurrentRole('guest');
    setMyAccessRequest(null);
    setOnlineUsers([]);
  };

  // Member Access Requests CRUD
  const handleSubmitAccessRequest = async (
    displayName: string,
    note: string,
    requestedPages: PermissionPage[],
    requestedRole: RequestableRole = 'member',
    username?: string,
  ) => {
    if (!user) return;
    try {
      const cleanUsername = username
        ? username.trim().toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_-]/g, '').slice(0, 32)
        : '';
      if (cleanUsername.length >= 3) {
        const snap = await getDoc(doc(db, 'usernames', cleanUsername));
        if (!snap.exists()) {
          await setDoc(doc(db, 'usernames', cleanUsername), {
            username: cleanUsername,
            email: (user.email || '').toLowerCase(),
            uid: user.uid,
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
      }
      const payload = {
        uid: user.uid,
        email: (user.email || '').toLowerCase(),
        ...(cleanUsername.length >= 3 ? { username: cleanUsername } : {}),
        displayName: displayName.slice(0, 120),
        note: note.slice(0, 500),
        requestedRole,
        requestedPages,
        status: 'pending' as const,
        allowedPages: [] as PermissionPage[],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'accessRequests', user.uid), payload);
      await resolveUserRole(user);
      showToast('Giriş talebiniz Admin onayına gönderildi.', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `accessRequests/${user.uid}`);
    }
  };

  const handleApproveRequest = async (
    req: AccessRequest,
    allowedPages: PermissionPage[],
    permMatrix?: PagePermissionMap,
    canApproveLogins = false,
    grantedRole: PortalRoleKey = 'member',
  ) => {
    if (!isSuperAdmin && !isDesignatedApprover) return;
    const roleOpt = getPortalRoleOption(grantedRole);
    const ruleSafePages = allowedPages.filter((p) =>
      ['home', 'board', 'qibla', 'vorstand', 'audit', 'advisory', 'women', 'youth', 'gallery', 'members', 'kasse', 'finanz', 'reports', 'association', 'profile', 'revisions', 'access'].includes(p),
    );
    try {
      if (isSuperAdmin) {
        await updateDoc(doc(db, 'accessRequests', req.uid), {
          status: 'approved',
          requestedRole: grantedRole,
          allowedPages: ruleSafePages,
          updatedAt: serverTimestamp(),
        });
        if (roleOpt.isStaffAdminDoc && roleOpt.firestoreAdminRole) {
          const existingAdmin = staffAdmins.find((a) => a.uid === req.uid);
          if (existingAdmin) {
            await updateDoc(doc(db, 'admins', req.uid), {
              email: req.email.trim().toLowerCase(),
              displayName: req.displayName.slice(0, 120),
              role: roleOpt.firestoreAdminRole,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(doc(db, 'admins', req.uid), {
              uid: req.uid,
              email: req.email.trim().toLowerCase(),
              displayName: req.displayName.slice(0, 120),
              role: roleOpt.firestoreAdminRole,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } else {
          // Least-privilege roles (Üye, Denetleme, Danışma, K-Kolları, G-Kolları) use accessRequests allowedPages
          const existingAdmin = staffAdmins.find((a) => a.uid === req.uid);
          if (existingAdmin) {
            await deleteDoc(doc(db, 'admins', req.uid)).catch(() => {});
          }
        }
      }
      if (permMatrix) {
        handleSaveCustomPermission(req.email, {
          email: req.email.trim().toLowerCase(),
          uid: req.uid,
          username: req.username,
          displayName: req.displayName,
          displayRole: grantedRole,
          canApproveLogins: canApproveLogins || roleOpt.canApproveLogins,
          staffRole: roleOpt.isStaffAdminDoc ? roleOpt.firestoreAdminRole : undefined,
          pages: permMatrix,
          updatedAt: new Date().toISOString(),
        });
      }
      recordRevision(
        lang === 'de' ? 'Zugang freigegeben' : 'Giriş Onaylandı',
        `${req.displayName} (${req.username ? `@${req.username}` : req.email}) → ${formatPortalRoleLabel(grantedRole, lang)}`,
      );
      showToast(`${req.displayName} (${formatPortalRoleLabel(grantedRole, lang)}) onaylandı.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `accessRequests/${req.uid}`);
    }
  };

  const handleRejectRequest = async (req: AccessRequest) => {
    if (!isSuperAdmin) return;
    try {
      await updateDoc(doc(db, 'accessRequests', req.uid), {
        status: 'rejected',
        allowedPages: [],
        updatedAt: serverTimestamp(),
      });
      showToast(`${req.displayName} reddedildi.`, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `accessRequests/${req.uid}`);
    }
  };

  const handleDeleteRequest = async (uid: string) => {
    if (!isSuperAdmin) return;
    try {
      await deleteDoc(doc(db, 'accessRequests', uid));
      setAccessRequests((prev) => prev.filter((r) => r.uid !== uid));
      showToast(t.deletedToast, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `accessRequests/${uid}`);
    }
  };

  const handleSaveStaffAdmin = async (
    email: string,
    displayName: string,
    role: AdminUserRecord['role'],
    explicitUid?: string,
    displayRole?: PortalRoleKey,
    username?: string,
  ) => {
    if (!isSuperAdmin) return;
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = (displayName || cleanEmail.split('@')[0]).trim().slice(0, 120);
    const resolvedUid =
      explicitUid?.trim() ||
      accessRequests.find((r) => (r.email || '').trim().toLowerCase() === cleanEmail)?.uid ||
      staffAdmins.find((a) => (a.email || '').trim().toLowerCase() === cleanEmail)?.uid ||
      '';
    const mappedStaffRole: 'developer' | 'admin' | 'manager' | 'treasurer' =
      role === 'developer'
        ? 'developer'
        : role === 'admin'
        ? 'admin'
        : role === 'treasurer' || role === 'kassa'
        ? 'treasurer'
        : 'manager';

    try {
      const existingPerm = customPermissions[cleanEmail];
      const permDocId = toSafeDocId(cleanEmail, 'perm');
      const nextPerm: CustomUserPermission = {
        email: cleanEmail,
        uid: resolvedUid || existingPerm?.uid || undefined,
        username: username || existingPerm?.username || undefined,
        displayName: cleanName,
        displayRole: displayRole || existingPerm?.displayRole || normalizePortalRole(mappedStaffRole),
        canApproveLogins:
          existingPerm?.canApproveLogins ||
          mappedStaffRole === 'developer' ||
          mappedStaffRole === 'admin',
        staffRole: mappedStaffRole,
        pages: existingPerm?.pages || {
          home: { view: true, edit: mappedStaffRole !== 'treasurer' },
          board: { view: true, edit: mappedStaffRole !== 'treasurer' },
          qibla: { view: true, edit: false },
          vorstand: { view: true, edit: mappedStaffRole === 'developer' || mappedStaffRole === 'admin' },
          women: { view: true, edit: mappedStaffRole !== 'treasurer' },
          youth: { view: true, edit: mappedStaffRole !== 'treasurer' },
          gallery: { view: true, edit: mappedStaffRole !== 'treasurer' },
          members: { view: true, edit: mappedStaffRole !== 'treasurer' },
          kasse: { view: mappedStaffRole !== 'manager', edit: mappedStaffRole !== 'manager' },
          reports: { view: mappedStaffRole !== 'manager', edit: mappedStaffRole !== 'manager' },
          association: { view: true, edit: mappedStaffRole !== 'treasurer' },
          profile: { view: true, edit: true },
        },
        updatedAt: new Date().toISOString(),
      };
      handleSaveCustomPermission(cleanEmail, nextPerm);
      await setDoc(doc(db, 'userPermissions', permDocId), {
        email: cleanEmail.slice(0, 180),
        uid: (resolvedUid || '').slice(0, 128),
        username: (nextPerm.username || '').slice(0, 40),
        displayName: cleanName,
        displayRole: (nextPerm.displayRole || '').slice(0, 40),
        canApproveLogins: Boolean(nextPerm.canApproveLogins),
        staffRole: mappedStaffRole,
        pages: nextPerm.pages,
        updatedAt: serverTimestamp(),
      });

      if (resolvedUid) {
        await setDoc(doc(db, 'admins', resolvedUid), {
          uid: resolvedUid,
          email: cleanEmail,
          displayName: cleanName,
          role: mappedStaffRole,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      showToast(
        resolvedUid
          ? t.savedToast
          : lang === 'de'
          ? 'Rolle zugewiesen — aktiv beim nächsten Login.'
          : 'Rol atandı — kişi giriş yapınca aktifleşecek.',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `userPermissions/${cleanEmail}`);
    }
  };

  const handleAdminCreateUsernameUser = async (input: {
    displayName: string;
    username: string;
    password: string;
    role: PortalRoleKey;
    pages: PagePermissionMap;
  }): Promise<{ ok: boolean; email?: string; error?: string }> => {
    if (!isSuperAdmin) return { ok: false, error: 'Bu işlem için yetkiniz yok.' };
    const cleanUsername = sanitizeUsername(input.username);
    if (cleanUsername.length < 3) {
      return { ok: false, error: 'Kullanıcı adı en az 3 karakter olmalıdır.' };
    }
    try {
      const existingSnap = await getDoc(doc(db, 'usernames', cleanUsername));
      if (existingSnap.exists()) {
        return { ok: false, error: 'Bu kullanıcı adı zaten alınmış.' };
      }

      const created = await adminCreateUsernameAccount(
        cleanUsername,
        input.password,
        input.displayName,
      );
      const roleOpt = getPortalRoleOption(input.role);
      const ruleSafePages = (Object.keys(input.pages) as PermissionPage[]).filter(
        (p) =>
          input.pages[p]?.view &&
          ['home', 'board', 'qibla', 'vorstand', 'audit', 'advisory', 'women', 'youth', 'gallery', 'members', 'kasse', 'finanz', 'reports', 'association', 'profile', 'revisions', 'access'].includes(p),
      );

      await setDoc(doc(db, 'usernames', cleanUsername), {
        username: cleanUsername,
        email: created.email,
        uid: created.uid,
        createdAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'accessRequests', created.uid), {
        uid: created.uid,
        email: created.email,
        username: cleanUsername,
        displayName: input.displayName.trim().slice(0, 120),
        requestedRole: input.role,
        requestedPages: ruleSafePages,
        status: 'approved' as const,
        allowedPages: ruleSafePages,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (roleOpt.isStaffAdminDoc && roleOpt.firestoreAdminRole) {
        await setDoc(doc(db, 'admins', created.uid), {
          uid: created.uid,
          email: created.email,
          displayName: input.displayName.trim().slice(0, 120),
          role: roleOpt.firestoreAdminRole,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      handleSaveCustomPermission(created.email, {
        email: created.email,
        uid: created.uid,
        username: cleanUsername,
        displayName: input.displayName.trim().slice(0, 120),
        displayRole: input.role,
        canApproveLogins: roleOpt.canApproveLogins,
        staffRole: roleOpt.isStaffAdminDoc ? roleOpt.firestoreAdminRole : undefined,
        pages: input.pages,
        updatedAt: new Date().toISOString(),
      });

      recordRevision(
        lang === 'de' ? 'Benutzer erstellt' : 'Kullanıcı Oluşturuldu',
        `${input.displayName} (@${cleanUsername}) → ${formatPortalRoleLabel(input.role, lang)}`,
      );
      showToast(`${input.displayName} (@${cleanUsername}) oluşturuldu.`);
      return { ok: true, email: created.email };
    } catch (err) {
      return { ok: false, error: friendlyAuthError(err) };
    }
  };

  const handleAdminChangeUserPassword = async (
    emailOrUsername: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!isSuperAdmin) return { ok: false, error: 'Bu işlem için yetkiniz yok.' };
    try {
      await adminChangeUserPassword(emailOrUsername, currentPassword, newPassword);
      showToast('Şifre başarıyla güncellendi.');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: friendlyAuthError(err) };
    }
  };

  const handleChangeOwnPassword = async (
    currentPassword: string,
    newPassword: string,
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      await changeOwnPassword(currentPassword, newPassword);
      showToast('Parolanız başarıyla güncellendi.');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: friendlyAuthError(err) };
    }
  };

  const handleDeleteStaffAdmin = async (uid: string, email?: string) => {
    if (!isSuperAdmin) return;
    try {
      if (uid) {
        await deleteDoc(doc(db, 'admins', uid));
        setStaffAdmins((prev) => prev.filter((a) => a.uid !== uid));
      }
      const cleanEmail = (
        email ||
        staffAdmins.find((a) => a.uid === uid)?.email ||
        ''
      )
        .trim()
        .toLowerCase();
      if (cleanEmail && customPermissions[cleanEmail]?.staffRole) {
        const updatedPerm: CustomUserPermission = {
          ...customPermissions[cleanEmail],
          staffRole: undefined,
          updatedAt: new Date().toISOString(),
        };
        handleSaveCustomPermission(cleanEmail, updatedPerm);
      }
      showToast(t.deletedToast, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, uid ? `admins/${uid}` : `userPermissions/${email}`);
    }
  };

  // CRUD: Public Config
  const handleSavePublicConfig = async (cfg: PublicConfig) => {
    if (!user || !isManagerOrAbove) return;
    const payload = {
      clubName: cfg.clubName.trim().slice(0, 120),
      legalName: cfg.legalName.trim().slice(0, 180),
      street: cfg.street.trim().slice(0, 160),
      postalCity: cfg.postalCity.trim().slice(0, 120),
      phone: cfg.phone.trim().slice(0, 60),
      publicEmail: cfg.publicEmail.trim().slice(0, 160),
      openingHours: cfg.openingHours.trim().slice(0, 240),
      iban: cfg.iban.trim().slice(0, 64),
      bic: cfg.bic.trim().slice(0, 32),
      bankName: cfg.bankName.trim().slice(0, 120),
      funeralFundNote: cfg.funeralFundNote.trim().slice(0, 600),
      prayerCity: cfg.prayerCity.trim().slice(0, 80),
      prayerTimes: cfg.prayerTimes,
      updatedAt: serverTimestamp(),
    };
    try {
      const prevPublic = publicConfig;
      await setDoc(doc(db, 'publicConfig', 'main'), payload);
      setPublicConfig({ ...cfg });
      pushGlobalUndo(
        lang === 'de' ? 'Vereinsdaten' : 'Dernek Bilgileri',
        async () => {
          await handleSavePublicConfig(prevPublic);
        },
      );
      setHasUnsavedChanges(true);
      showToast(t.savedToast);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'publicConfig/main');
    }
  };

  // CRUD: Private Tax Config
  const handleSavePrivateConfig = async (cfg: PrivateConfig) => {
    if (!user || !isTreasurerOrAbove) return;
    const payload = {
      steuernummer: cfg.steuernummer.trim().slice(0, 80),
      finanzamt: cfg.finanzamt.trim().slice(0, 160),
      vereinsregister: cfg.vereinsregister.trim().slice(0, 80),
      amtsgericht: cfg.amtsgericht.trim().slice(0, 120),
      freistellungDatum: cfg.freistellungDatum.trim().slice(0, 40),
      freistellungZeitraum: cfg.freistellungZeitraum.trim().slice(0, 80),
      beguenstigterZweck: cfg.beguenstigterZweck.trim().slice(0, 240),
      satzungDatum: cfg.satzungDatum.trim().slice(0, 40),
      vorsitzenderName: cfg.vorsitzenderName.trim().slice(0, 120),
      kassiererName: cfg.kassiererName.trim().slice(0, 120),
      imamName: cfg.imamName.trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    };
    try {
      const prevPrivate = privateConfig;
      await setDoc(doc(db, 'privateConfig', 'tax'), payload);
      setPrivateConfig({ ...cfg });
      pushGlobalUndo(
        lang === 'de' ? 'Steuerdaten' : 'Vergi Bilgileri',
        async () => {
          await handleSavePrivateConfig(prevPrivate);
        },
      );
      setHasUnsavedChanges(true);
      showToast(t.savedToast);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'privateConfig/tax');
    }
  };

  // CRUD: Announcements
  const handleSaveAnnouncement = async (
    data: Omit<Announcement, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    editId?: string,
    notifyChannels?: NotifyChannels,
  ) => {
    if (!user || !canEditPage('board')) return;
    const id = editId || makeSafeId('ann');
    const safePriority =
      data.priority === 'red' || data.priority === 'yellow' || data.priority === 'white'
        ? data.priority
        : 'white';
    const baseFields = {
      title: data.title,
      body: data.body,
      titleDe: data.titleDe || '',
      bodyDe: data.bodyDe || '',
      priority: safePriority,
      category: data.category,
      date: data.date,
      pinned: data.pinned,
      authorName: data.authorName || '',
      updatedAt: serverTimestamp(),
    };
    try {
      const prevAnn = editId ? announcements.find((a) => a.id === editId) : undefined;
      if (editId && !editId.startsWith('sample_')) {
        await updateDoc(doc(db, 'announcements', editId), baseFields);
      } else {
        await setDoc(doc(db, 'announcements', id), {
          ...baseFields,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
      }
      pushGlobalUndo(
        editId
          ? `${lang === 'de' ? 'Ankündigung' : 'Duyuru'}: ${data.title}`
          : `${lang === 'de' ? 'Neue Ankündigung' : 'Yeni Duyuru'}: ${data.title}`,
        async () => {
          if (prevAnn) {
            await handleSaveAnnouncement(
              {
                title: prevAnn.title,
                body: prevAnn.body,
                titleDe: prevAnn.titleDe || '',
                bodyDe: prevAnn.bodyDe || '',
                priority: prevAnn.priority,
                category: prevAnn.category,
                date: prevAnn.date,
                pinned: prevAnn.pinned,
                authorName: prevAnn.authorName || '',
              },
              prevAnn.id,
            );
          } else {
            await handleDeleteAnnouncement(id);
          }
        },
      );
      setHasUnsavedChanges(true);
      recordRevision(
        editId ? 'Duyuru Güncellendi' : 'Duyuru Eklendi',
        data.title,
      );

      // Selected channel dispatch: Push / Email (WhatsApp link handled inline in BoardPage)
      const wantPush = Boolean(notifyChannels?.push);
      const wantEmail = Boolean(notifyChannels?.email);
      if (wantPush && typeof window !== 'undefined' && 'Notification' in window) {
        try {
          if (Notification.permission === 'default') {
            await Notification.requestPermission();
          }
          if (Notification.permission === 'granted') {
            new Notification(`DITIB-Burscheid: ${data.title}`, {
              body: (data.bodyDe ? `${data.body}\n${data.bodyDe}` : data.body).slice(0, 140),
              icon: '/app-icon.png',
            });
          }
        } catch {
          // ignore browser notification error
        }
      }
      if (wantEmail) {
        try {
          const recipients = members
            .map((m) => (m.email || '').trim().toLowerCase())
            .filter((e) => e.includes('@'));
          const idToken = await user.getIdToken();
          const resp = await fetch('/api/notify-announcement', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              title: data.titleDe ? `${data.title} / ${data.titleDe}` : data.title,
              body: data.bodyDe ? `${data.body}\n\n---\n\n${data.bodyDe}` : data.body,
              date: data.date,
              recipients,
            }),
          });
          const res = (await resp.json()) as {
            ok?: boolean;
            configured?: boolean;
            sentCount?: number;
          };
          if (res.ok && res.sentCount) {
            showToast(`${t.savedToast} · ${res.sentCount} üyeye e-posta & bildirim gönderildi.`);
          } else if (res.configured === false) {
            showToast(`${t.savedToast} · Bildirim gönderildi (e-posta için RESEND_API_KEY gerekli).`, 'info');
          } else {
            showToast(t.savedToast);
          }
        } catch {
          showToast(t.savedToast);
        }
      } else if (wantPush) {
        showToast(`${t.savedToast} · Push bildirimi gönderildi.`);
      } else {
        showToast(t.savedToast);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `announcements/${id}`);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    if (!user || !isManagerOrAbove) return;
    const removed = announcements.find((a) => a.id === id);
    try {
      if (!id.startsWith('sample_')) {
        hasCloudAnnouncementsRef.current = true;
        await deleteDoc(doc(db, 'announcements', id));
      }
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
      if (removed) {
        pushGlobalUndo(
          `${lang === 'de' ? 'Ankündigung gelöscht' : 'Duyuru silindi'}: ${removed.title}`,
          async () => {
            await setDoc(doc(db, 'announcements', removed.id), {
              title: removed.title,
              body: removed.body,
              titleDe: removed.titleDe || '',
              bodyDe: removed.bodyDe || '',
              priority:
                removed.priority === 'red' || removed.priority === 'yellow' || removed.priority === 'white'
                  ? removed.priority
                  : 'white',
              category: removed.category,
              date: removed.date,
              pinned: removed.pinned,
              authorName: removed.authorName || '',
              createdBy: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            setAnnouncements((prev) =>
              prev.some((a) => a.id === removed.id) ? prev : [removed, ...prev],
            );
          },
        );
      }
      setHasUnsavedChanges(true);
      showToast(t.deletedToast, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
    }
  };

  const handleTogglePin = async (item: Announcement) => {
    if (!user || !isManagerOrAbove || item.id.startsWith('sample_')) return;
    try {
      const nextPinned = !item.pinned;
      await updateDoc(doc(db, 'announcements', item.id), {
        pinned: nextPinned,
        updatedAt: serverTimestamp(),
      });
      pushGlobalUndo(
        `${lang === 'de' ? 'Anpinnen' : 'Sabitleme'}: ${item.title}`,
        async () => {
          await updateDoc(doc(db, 'announcements', item.id), {
            pinned: !nextPinned,
            updatedAt: serverTimestamp(),
          });
        },
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `announcements/${item.id}`);
    }
  };

  // CRUD: Events
  const handleSaveEvent = async (
    data: Omit<CommunityEvent, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    editId?: string,
  ) => {
    if (!user || !isManagerOrAbove) return;
    const id = editId || makeSafeId('evt');
    const safeReminders = Array.isArray(data.reminders)
      ? data.reminders.filter((r) => r === '1h' || r === '1d' || r === '3d')
      : [];
    const baseFields = {
      title: data.title,
      category: data.category,
      date: data.date,
      time: data.time || '',
      location: data.location || '',
      description: data.description || '',
      reminders: safeReminders,
      updatedAt: serverTimestamp(),
    };
    try {
      const prevEvt = editId ? events.find((e) => e.id === editId) : undefined;
      if (editId && !editId.startsWith('sample_')) {
        await updateDoc(doc(db, 'events', editId), baseFields);
      } else {
        await setDoc(doc(db, 'events', id), {
          ...baseFields,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
      }
      pushGlobalUndo(
        `${lang === 'de' ? 'Veranstaltung' : 'Etkinlik'}: ${data.title}`,
        async () => {
          if (prevEvt) {
            await handleSaveEvent(
              {
                title: prevEvt.title,
                category: prevEvt.category,
                date: prevEvt.date,
                time: prevEvt.time || '',
                location: prevEvt.location || '',
                description: prevEvt.description || '',
                reminders: prevEvt.reminders,
              },
              prevEvt.id,
            );
          } else {
            await handleDeleteEvent(id);
          }
        },
      );
      setHasUnsavedChanges(true);
      showToast(t.savedToast);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `events/${id}`);
    }
  };

  const handleDeleteEvent = async (id: string) => {
    if (!user || !isManagerOrAbove) return;
    const removed = events.find((e) => e.id === id);
    try {
      if (!id.startsWith('sample_')) {
        hasCloudEventsRef.current = true;
        await deleteDoc(doc(db, 'events', id));
      }
      setEvents((prev) => prev.filter((e) => e.id !== id));
      if (removed) {
        pushGlobalUndo(
          `${lang === 'de' ? 'Veranstaltung gelöscht' : 'Etkinlik silindi'}: ${removed.title}`,
          async () => {
            await setDoc(doc(db, 'events', removed.id), {
              title: removed.title,
              category: removed.category,
              date: removed.date,
              time: removed.time || '',
              location: removed.location || '',
              description: removed.description || '',
              reminders: Array.isArray(removed.reminders) ? removed.reminders : [],
              createdBy: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            setEvents((prev) =>
              prev.some((e) => e.id === removed.id) ? prev : [...prev, removed],
            );
          },
        );
      }
      showToast(t.deletedToast, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `events/${id}`);
    }
  };

  const handleSeedPublicSamples = async () => {
    if (!user || !isManagerOrAbove) return;
    try {
      for (const a of SAMPLE_PUBLIC_ANNOUNCEMENTS) {
        await setDoc(doc(db, 'announcements', a.id), {
          title: a.title,
          body: a.body,
          category: a.category,
          date: a.date,
          pinned: a.pinned,
          authorName: a.authorName || 'Yönetim Kurulu',
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const e of SAMPLE_PUBLIC_EVENTS) {
        await setDoc(doc(db, 'events', e.id), {
          title: e.title,
          category: e.category,
          date: e.date,
          time: e.time || '',
          location: e.location || '',
          description: e.description || '',
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      showToast(t.savedToast);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'announcements');
    }
  };

  // CRUD: Members
  const handleSaveMember = async (
    data: Omit<Member, 'id' | 'sortKey' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    photoDataUrl: string | null | undefined,
    editId?: string,
  ): Promise<boolean> => {
    if (!user || !isManagerOrAbove) {
      showToast(
        lang === 'de'
          ? 'Keine Berechtigung zum Speichern von Mitgliedern.'
          : 'Üye kaydetmek için yönetici girişi gereklidir.',
        'error',
      );
      return false;
    }
    const id = editId || makeSafeId('mem');
    const cleanFullName = data.fullName.trim().slice(0, 140);
    const sortKey = normalizeSortKey(cleanFullName) || cleanFullName.toLowerCase().slice(0, 140) || 'u';
    const safeFee =
      Number.isFinite(Number(data.monthlyFee)) && Number(data.monthlyFee) >= 0
        ? Math.min(10000, Number(data.monthlyFee))
        : 10;

    try {
      if (editId) {
        await updateDoc(doc(db, 'members', id), {
          memberNo: (data.memberNo || '').trim().slice(0, 40),
          fullName: cleanFullName,
          sortKey,
          phone: (data.phone || '').trim().slice(0, 60),
          address: (data.address || '').trim().slice(0, 240),
          birthDate: (data.birthDate || '').trim().slice(0, 20),
          email: (data.email || '').trim().slice(0, 160),
          joinDate: (data.joinDate || '').trim().slice(0, 20),
          status: data.status,
          monthlyFee: safeFee,
          paymentMethod: data.paymentMethod,
          biography: (data.biography || '').trim().slice(0, 2000),
          hasPhoto: Boolean(photoDataUrl),
          updatedAt: serverTimestamp(),
        });
      } else {
        const trimmedNo = (data.memberNo || '').trim().slice(0, 40);
        const genderPrefix = inferMemberGenderFromNo(trimmedNo);
        const autoMemberNo =
          trimmedNo && /\d/.test(trimmedNo)
            ? trimmedNo
            : formatMemberNo(getNextMemberNumber(members, genderPrefix), genderPrefix);
        await setDoc(doc(db, 'members', id), {
          memberNo: autoMemberNo,
          fullName: cleanFullName,
          sortKey,
          phone: (data.phone || '').trim().slice(0, 60),
          address: (data.address || '').trim().slice(0, 240),
          birthDate: (data.birthDate || '').trim().slice(0, 20),
          email: (data.email || '').trim().slice(0, 160),
          joinDate: (data.joinDate || '').trim().slice(0, 20),
          status: data.status,
          monthlyFee: safeFee,
          paymentMethod: data.paymentMethod,
          biography: (data.biography || '').trim().slice(0, 2000),
          hasPhoto: Boolean(photoDataUrl),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (photoDataUrl) {
        await setDoc(doc(db, 'memberPhotos', id), {
          memberId: id,
          dataUrl: photoDataUrl,
          updatedAt: serverTimestamp(),
        });
        setMemberPhotos((prev) => ({ ...prev, [id]: photoDataUrl }));
      } else if (editId && photoDataUrl === null) {
        try {
          await deleteDoc(doc(db, 'memberPhotos', id));
        } catch {
          // optional
        }
        setMemberPhotos((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }

      setHasUnsavedChanges(true);
      showToast(t.savedToast);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      showToast(
        lang === 'de' ? `Fehler beim Speichern: ${msg.slice(0, 100)}` : `Üye kaydedilemedi: ${msg.slice(0, 100)}`,
        'error',
      );
      return false;
    }
  };

  const handleBulkImportMembers = async (rows: ImportedMemberDraft[]) => {
    if (!user || !isManagerOrAbove || rows.length === 0) return;
    try {
      let nextE = getNextMemberNumber(members, 'E');
      let nextK = getNextMemberNumber(members, 'K');
      let nextC = getNextMemberNumber(members, 'C');
      const CHUNK = 400;
      for (let i = 0; i < rows.length; i += CHUNK) {
        const slice = rows.slice(i, i + CHUNK);
        const batch = writeBatch(db);
        for (const row of slice) {
          const id = makeSafeId('mem');
          const sortKey = normalizeSortKey(row.fullName);
          const trimmedNo = row.memberNo?.trim() || '';
          const gender = row.gender || inferMemberGenderFromNo(trimmedNo);
          const assignedNo =
            trimmedNo && /\d/.test(trimmedNo)
              ? trimmedNo.slice(0, 40)
              : formatMemberNo(gender === 'K' ? nextK++ : gender === 'C' ? nextC++ : nextE++, gender);
          batch.set(doc(db, 'members', id), {
            memberNo: assignedNo,
            fullName: row.fullName.slice(0, 140),
            sortKey: sortKey.slice(0, 140),
            phone: (row.phone || '').slice(0, 60),
            address: (row.address || '').slice(0, 240),
            birthDate: (row.birthDate || '').slice(0, 20),
            email: (row.email || '').slice(0, 160),
            joinDate: (row.joinDate || '').slice(0, 20),
            status: row.status,
            monthlyFee: Math.max(0, Math.min(10000, Number(row.monthlyFee) || 0)),
            paymentMethod: row.paymentMethod,
            biography: (row.biography || '').slice(0, 2000),
            hasPhoto: false,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      setHasUnsavedChanges(true);
      showToast(
        lang === 'de'
          ? `${rows.length} Mitglieder erfolgreich importiert.`
          : lang === 'ar'
          ? `تم استيراد ${rows.length} عضو بنجاح.`
          : `${rows.length} üye Excel dosyasından başarıyla eklendi.`,
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'members');
    }
  };

  const handleAssignMissingMemberIds = async () => {
    if (!user || !canEditPage('members')) return;
    // Normalize ALL members into unique, identical-format sequential E#### / K#### IDs
    const sorted = [...members].sort((a, b) => {
      const dA = a.joinDate || '9999-99-99';
      const dB = b.joinDate || '9999-99-99';
      if (dA !== dB) return dA.localeCompare(dB);
      return a.fullName.localeCompare(b.fullName, 'tr');
    });
    if (sorted.length === 0) return;

    const updates: Array<{ id: string; nextNo: string }> = [];
    let nextE = 1;
    let nextK = 1;
    let nextC = 1;
    for (const m of sorted) {
      const g = inferMemberGenderFromNo(m.memberNo);
      const nextNo = formatMemberNo(g === 'K' ? nextK++ : g === 'C' ? nextC++ : nextE++, g);
      if ((m.memberNo || '').trim().toUpperCase() !== nextNo) {
        updates.push({ id: m.id, nextNo });
      }
    }
    if (updates.length === 0) {
      showToast(
        lang === 'de'
          ? 'Alle Mitglieder-IDs sind bereits einheitlich (E/K) und eindeutig.'
          : lang === 'ar'
          ? 'جميع الأرقام موحدة بالفعل.'
          : 'Tüm üye ID numaraları zaten benzersiz ve E/K formatında düzenli.',
        'info',
      );
      return;
    }

    try {
      const CHUNK = 400;
      for (let i = 0; i < updates.length; i += CHUNK) {
        const slice = updates.slice(i, i + CHUNK);
        const batch = writeBatch(db);
        for (const u of slice) {
          batch.update(doc(db, 'members', u.id), {
            memberNo: u.nextNo,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      setHasUnsavedChanges(true);
      recordRevision(
        'Üye ID Düzenleme (E/K)',
        `${updates.length} üyenin ID numarası benzersiz E/K formatında yeniden düzenlendi.`,
      );
      showToast(
        lang === 'de'
          ? `${updates.length} Mitglieder-IDs wurden einheitlich (E/K) neu geordnet.`
          : lang === 'ar'
          ? `تم توحيد ${updates.length} رقم عضو بنجاح.`
          : `${updates.length} üyenin ID numarası benzersiz E/K formatında düzenlendi.`,
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'members');
    }
  };

  const handleDeleteMember = async (id: string) => {
    if (!user || !isManagerOrAbove) {
      showToast(
        lang === 'de'
          ? 'Nur Vorstand / Admin darf Mitglieder löschen.'
          : 'Üye silme yetkisi yalnızca Yönetici / Admin rollerindedir.',
        'error',
      );
      return;
    }
    const removedMember = members.find((m) => m.id === id);
    const removedPhoto = memberPhotos[id];
    try {
      await deleteDoc(doc(db, 'members', id));
      try {
        await deleteDoc(doc(db, 'memberPhotos', id));
      } catch {
        // optional
      }
      if (isSuperAdmin) {
        try {
          await deleteDoc(doc(db, 'memberPayments', `${id}_${year}`));
        } catch {
          // optional
        }
      }
      setMembers((prev) => prev.filter((m) => m.id !== id));
      setMemberPhotos((prev) => {
        if (!(id in prev)) return prev;
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
      setYearPayments((prev) => {
        if (!(id in prev)) return prev;
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
      if (removedMember) {
        pushGlobalUndo(
          `${lang === 'de' ? 'Mitglied gelöscht' : 'Üye silindi'}: ${removedMember.fullName}`,
          async () => {
            await setDoc(doc(db, 'members', removedMember.id), {
              memberNo: removedMember.memberNo || '',
              fullName: removedMember.fullName,
              sortKey: removedMember.sortKey,
              phone: removedMember.phone || '',
              address: removedMember.address || '',
              birthDate: removedMember.birthDate || '',
              email: removedMember.email || '',
              joinDate: removedMember.joinDate || '',
              status: removedMember.status,
              monthlyFee: removedMember.monthlyFee,
              paymentMethod: removedMember.paymentMethod,
              biography: removedMember.biography || '',
              hasPhoto: Boolean(removedPhoto),
              createdBy: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            if (removedPhoto) {
              await setDoc(doc(db, 'memberPhotos', removedMember.id), {
                memberId: removedMember.id,
                dataUrl: removedPhoto,
                updatedAt: serverTimestamp(),
              }).catch(() => {});
              setMemberPhotos((prev) => ({ ...prev, [removedMember.id]: removedPhoto }));
            }
            setMembers((prev) =>
              prev.some((m) => m.id === removedMember.id) ? prev : [...prev, removedMember],
            );
          },
        );
      }
      setHasUnsavedChanges(true);
      showToast(t.deletedToast, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `members/${id}`);
    }
  };

  const handleSaveMemberMonths = async (
    member: Member,
    targetYear: number,
    months: Partial<Record<MonthKey, boolean>>,
  ) => {
    if (!user || (!isManagerOrAbove && !isTreasurerOrAbove)) return;
    const payId = `${member.id}_${targetYear}`;
    const existingPay = yearPayments[member.id];
    const cleanMonths: Partial<Record<MonthKey, boolean>> = {};
    for (const mk of Object.keys(months) as MonthKey[]) {
      cleanMonths[mk] = Boolean(months[mk]);
    }
    try {
      if (existingPay) {
        await updateDoc(doc(db, 'memberPayments', payId), {
          months: cleanMonths,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'memberPayments', payId), {
          memberId: member.id,
          year: targetYear,
          months: cleanMonths,
          updatedAt: serverTimestamp(),
        });
      }
      setYearPayments((prev) => ({
        ...prev,
        [member.id]: {
          id: payId,
          memberId: member.id,
          year: targetYear,
          months: cleanMonths,
        },
      }));
      setHasUnsavedChanges(true);
      showToast(t.savedToast);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `memberPayments/${payId}`);
    }
  };

  const handleToggleMonth = async (member: Member, targetYear: number, month: MonthKey) => {
    if (!user || (!isManagerOrAbove && !isTreasurerOrAbove)) return;
    const payId = `${member.id}_${targetYear}`;
    const existingPay = yearPayments[member.id];
    const nextMonths = { ...(existingPay?.months || {}), [month]: !existingPay?.months?.[month] };
    try {
      if (existingPay) {
        await updateDoc(doc(db, 'memberPayments', payId), {
          months: nextMonths,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'memberPayments', payId), {
          memberId: member.id,
          year: targetYear,
          months: nextMonths,
          updatedAt: serverTimestamp(),
        });
      }
      setYearPayments((prev) => ({
        ...prev,
        [member.id]: {
          id: payId,
          memberId: member.id,
          year: targetYear,
          months: nextMonths,
        },
      }));
      const prevMonthVal = Boolean(existingPay?.months?.[month]);
      pushGlobalUndo(
        `${lang === 'de' ? 'Beitrag' : 'Aidat'}: ${member.fullName} (${month})`,
        async () => {
          const revertMonths = { ...(existingPay?.months || {}), [month]: prevMonthVal };
          await setDoc(doc(db, 'memberPayments', payId), {
            memberId: member.id,
            year: targetYear,
            months: revertMonths,
            updatedAt: serverTimestamp(),
          });
          setYearPayments((prev) => ({
            ...prev,
            [member.id]: { id: payId, memberId: member.id, year: targetYear, months: revertMonths },
          }));
        },
      );
      setHasUnsavedChanges(true);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `memberPayments/${payId}`);
    }
  };

  const handleTogglePaymentMethod = async (member: Member, method: PaymentMethod) => {
    if (!user || (!isManagerOrAbove && !isTreasurerOrAbove) || member.paymentMethod === method) return;
    const prevMethod = member.paymentMethod;
    try {
      await updateDoc(doc(db, 'members', member.id), {
        paymentMethod: method,
        updatedAt: serverTimestamp(),
      });
      setMembers((prev) =>
        prev.map((m) => (m.id === member.id ? { ...m, paymentMethod: method } : m)),
      );
      pushGlobalUndo(
        `${lang === 'de' ? 'Zahlungsart' : 'Ödeme Şekli'}: ${member.fullName}`,
        async () => {
          await handleTogglePaymentMethod({ ...member, paymentMethod: method }, prevMethod);
        },
      );
      setHasUnsavedChanges(true);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `members/${member.id}`);
    }
  };

  // CRUD: Cash Transactions
  const handleAddTransaction = async (
    data: Omit<CashTransaction, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
  ): Promise<CashTransaction | null> => {
    if (!user || !isTreasurerOrAbove) return null;
    const id = makeSafeId('tx');
    try {
      await setDoc(doc(db, 'transactions', id), {
        type: data.type,
        category: data.category,
        date: data.date,
        year: data.year,
        month: data.month,
        amount: data.amount,
        paymentMethod: data.paymentMethod,
        description: data.description || '',
        personName: data.personName || '',
        memberId: data.memberId || '',
        notes: data.notes || '',
        receiptNo: data.receiptNo || '',
        accountCode: data.accountCode || '',
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setHasUnsavedChanges(true);
      pushGlobalUndo(
        `${lang === 'de' ? 'Buchung' : 'Kayıt'}: ${data.description || data.amount}`,
        async () => {
          await deleteDoc(doc(db, 'transactions', id));
          setTransactions((prev) => prev.filter((x) => x.id !== id));
        },
      );
      showToast(t.savedToast);
      return {
        ...data,
        id,
        createdBy: user.uid,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `transactions/${id}`);
      return null;
    }
  };

  const handleDeleteTransaction = async (tx: CashTransaction) => {
    if (!user || !isTreasurerOrAbove) return;
    try {
      await deleteDoc(doc(db, 'transactions', tx.id));
      if (tx.receiptId) {
        try {
          await deleteDoc(doc(db, 'receipts', tx.receiptId));
        } catch {
          // optional
        }
      }
      setTransactions((prev) => prev.filter((x) => x.id !== tx.id));
      setReceipts((prev) => prev.filter((r) => r.transactionId !== tx.id));
      pushGlobalUndo(
        `${lang === 'de' ? 'Buchung gelöscht' : 'Kayıt silindi'}: ${tx.description || tx.amount}`,
        async () => {
          await setDoc(doc(db, 'transactions', tx.id), {
            type: tx.type,
            category: tx.category,
            date: tx.date,
            year: tx.year,
            month: tx.month,
            amount: tx.amount,
            paymentMethod: tx.paymentMethod,
            description: tx.description || '',
            personName: tx.personName || '',
            memberId: tx.memberId || '',
            notes: tx.notes || '',
            receiptNo: tx.receiptNo || '',
            accountCode: tx.accountCode || '',
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setTransactions((prev) => (prev.some((x) => x.id === tx.id) ? prev : [tx, ...prev]));
        },
      );
      setHasUnsavedChanges(true);
      showToast(t.deletedToast, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `transactions/${tx.id}`);
    }
  };

  const handleSaveReceipt = async (
    tx: CashTransaction,
    imageDataUrl: string,
    fileName: string,
  ) => {
    if (!user || !isTreasurerOrAbove) return;
    const receiptId = tx.receiptId || makeSafeId('rec');
    try {
      if (tx.receiptId) {
        await updateDoc(doc(db, 'receipts', receiptId), {
          receiptNo: tx.receiptNo || '',
          date: tx.date,
          year: tx.year,
          category: tx.category,
          amount: tx.amount,
          description: tx.description || '',
          imageDataUrl,
          fileName,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'receipts', receiptId), {
          transactionId: tx.id,
          receiptNo: tx.receiptNo || '',
          date: tx.date,
          year: tx.year,
          category: tx.category,
          amount: tx.amount,
          description: tx.description || '',
          imageDataUrl,
          fileName,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'transactions', tx.id), {
          receiptId,
          updatedAt: serverTimestamp(),
        });
      }

      await generateReceiptPdf(
        {
          receiptNo: tx.receiptNo,
          date: tx.date,
          category: tx.category,
          amount: tx.amount,
          description: tx.description,
          imageDataUrl,
        },
        publicConfig,
        privateConfig,
        fileName,
      );

      setHasUnsavedChanges(true);
      showToast(`${t.receiptAttachedLabel} · PDF downloaded`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `receipts/${receiptId}`);
    }
  };

  const handleSaveCertificateReceipt = async (payload: {
    memberId: string;
    memberNo?: string;
    memberName: string;
    certKind: 'beitrag' | 'spende' | 'sachspende' | 'alle';
    year: number;
    issueDate: string;
    amount: number;
    pdfDataUrl: string;
    fileName: string;
  }): Promise<boolean> => {
    if (!user || !isTreasurerOrAbove) {
      showToast(
        lang === 'de'
          ? 'Keine Berechtigung zum Speichern.'
          : 'Kaydetme yetkiniz yok.',
        'error',
      );
      return false;
    }
    if (!payload.pdfDataUrl || payload.pdfDataUrl.length < 10) return false;
    if (payload.pdfDataUrl.length > 445000) {
      showToast(
        lang === 'de'
          ? 'PDF-Datei ist zu groß zum Speichern (bitte Signatur verkleinern).'
          : 'PDF dosyası kayıt için çok büyük (lütfen imzayı küçültün).',
        'error',
      );
      return false;
    }

    const safeMemberId = payload.memberId.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60) || 'member';
    const txId = `cert_${safeMemberId}_${payload.year}_${payload.certKind}`.slice(0, 120);
    const kindLabel =
      payload.certKind === 'beitrag'
        ? 'Beitrag'
        : payload.certKind === 'spende'
        ? 'Spende'
        : payload.certKind === 'sachspende'
        ? 'Sachspende'
        : 'Alle';
    const existingCert = receipts.find((r) => r.transactionId === txId);
    const receiptId = existingCert?.id || makeSafeId('cert');
    const receiptNo = `ZB-${payload.year}-${(payload.memberNo || safeMemberId.slice(0, 6)).replace(/[^a-zA-Z0-9_-]+/g, '')}`.slice(0, 60);
    const description = `${payload.memberName.trim()} | ${kindLabel}`.slice(0, 240);
    const fileName = payload.fileName.slice(0, 180);
    const category = `cert_${payload.certKind}`.slice(0, 60);
    const cleanAmount = Math.max(0, Math.min(1000000, Number(payload.amount) || 0));

    try {
      if (existingCert) {
        await updateDoc(doc(db, 'receipts', receiptId), {
          receiptNo,
          date: payload.issueDate,
          year: payload.year,
          category,
          amount: cleanAmount,
          description,
          imageDataUrl: payload.pdfDataUrl,
          fileName,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'receipts', receiptId), {
          transactionId: txId,
          receiptNo,
          date: payload.issueDate,
          year: payload.year,
          category,
          amount: cleanAmount,
          description,
          imageDataUrl: payload.pdfDataUrl,
          fileName,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setHasUnsavedChanges(true);
      showToast(
        lang === 'de'
          ? `Bescheinigung in Belege gespeichert (${payload.memberName})`
          : `Belge Belege bölümüne kaydedildi (${payload.memberName})`,
      );
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `receipts/${receiptId}`);
      return false;
    }
  };

  const handleDeleteReceipt = async (receipt: ReceiptRecord): Promise<void> => {
    if (!user || !isTreasurerOrAbove) return;
    try {
      await deleteDoc(doc(db, 'receipts', receipt.id));
      const linkedTx = transactions.find((tx) => tx.receiptId === receipt.id);
      if (linkedTx) {
        await updateDoc(doc(db, 'transactions', linkedTx.id), {
          receiptId: '',
          updatedAt: serverTimestamp(),
        });
      }
      setHasUnsavedChanges(true);
      showToast(t.deletedToast, 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `receipts/${receipt.id}`);
    }
  };

  // Load own local fallback photo whenever signed-in user changes
  useEffect(() => {
    try {
      setOwnLocalPhoto(user ? localStorage.getItem(`ditib_own_photo_${user.uid}`) : null);
    } catch {
      setOwnLocalPhoto(null);
    }
  }, [user]);

  const handleChangeSubTabColor = useCallback(
    (key: string, color: string | null) => {
      if (!isSuperAdmin) return;
      localSubTabColorsDirtyUntilRef.current = Date.now() + 2500;
      setSubTabColors((prev) => {
        subTabColorHistoryRef.current = [...subTabColorHistoryRef.current.slice(-29), prev];
        setSubTabColorUndoCount(subTabColorHistoryRef.current.length);
        const prevSnapshot = prev;
        pushGlobalUndo(
          lang === 'de' ? 'Registerkartenfarbe' : 'Alt Sekme Rengi',
          () => {
            localSubTabColorsDirtyUntilRef.current = Date.now() + 2500;
            setSubTabColors(prevSnapshot);
            try {
              localStorage.setItem('ditib_subtab_colors_v1', JSON.stringify(prevSnapshot));
            } catch {
              // ignore
            }
            if (auth.currentUser && isSuperAdmin) {
              void setDoc(doc(db, 'themeConfig', 'subtabs'), {
                pages: prevSnapshot,
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
          },
        );
        const next = { ...prev };
        if (color) next[key] = color;
        else delete next[key];
        try {
          localStorage.setItem('ditib_subtab_colors_v1', JSON.stringify(next));
        } catch {
          // ignore
        }
        if (auth.currentUser && isSuperAdmin) {
          void setDoc(doc(db, 'themeConfig', 'subtabs'), {
            pages: next,
            updatedAt: serverTimestamp(),
          }).catch((err) => {
            handleFirestoreError(err, OperationType.WRITE, 'themeConfig/subtabs');
          });
        }
        return next;
      });
    },
    [isSuperAdmin, lang, pushGlobalUndo],
  );

  const handleUndoSubTabColor = useCallback(() => {
    if (!isSuperAdmin) return;
    const stack = subTabColorHistoryRef.current;
    if (stack.length === 0) return;
    localSubTabColorsDirtyUntilRef.current = Date.now() + 2500;
    const previous = stack[stack.length - 1];
    subTabColorHistoryRef.current = stack.slice(0, -1);
    setSubTabColorUndoCount(subTabColorHistoryRef.current.length);
    setSubTabColors(previous);
    try {
      localStorage.setItem('ditib_subtab_colors_v1', JSON.stringify(previous));
    } catch {
      // ignore
    }
    if (auth.currentUser && isSuperAdmin) {
      void setDoc(doc(db, 'themeConfig', 'subtabs'), {
        pages: previous,
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        handleFirestoreError(err, OperationType.WRITE, 'themeConfig/subtabs');
      });
    }
  }, [isSuperAdmin]);

  const navigateTo = useCallback((tab: NavTab) => {
    if (tab === 'board') {
      setHomeSubTab('board');
      setHomeSubTabTrigger((n) => n + 1);
      setActiveTab('home');
      return;
    }
    if (tab === 'qibla') {
      setHomeSubTab('prayers');
      setHomeSubTabTrigger((n) => n + 1);
      setActiveTab('home');
      return;
    }
    if (tab === 'gallery') {
      setHomeSubTab('gallery');
      setHomeSubTabTrigger((n) => n + 1);
      setActiveTab('home');
      return;
    }
    if (tab === 'association') {
      setHomeSubTab('association');
      setHomeSubTabTrigger((n) => n + 1);
      setActiveTab('home');
      return;
    }
    if (tab === 'profile') {
      setMembersSubTab('profile');
      setMembersSubTabTrigger((n) => n + 1);
      setActiveTab('members');
      return;
    }
    if (tab === 'reports') {
      setKasseSubTab('reports');
      setKasseSubTabTrigger((n) => n + 1);
      setActiveTab('kasse');
      return;
    }
    setActiveTab(tab);
  }, []);

  const navTabLabels: Record<NavTab, string> = useMemo(
    () => ({
      home: t.navHome,
      board: t.navBoard,
      qibla: lang === 'de' ? 'Qibla' : lang === 'ar' ? 'القبلة' : 'Kıble',
      vorstand: lang === 'de' ? 'Vorstand' : lang === 'ar' ? 'الإدارة' : 'Yönetim',
      women: lang === 'de' ? 'Frauenabteilung' : lang === 'ar' ? 'النساء' : 'Kadın Kolları',
      youth: lang === 'de' ? 'Jugendabteilung' : lang === 'ar' ? 'الشباب' : 'Gençlik Kolları',
      gallery: lang === 'de' ? 'Galerie' : lang === 'ar' ? 'المعرض' : 'Resim Galerisi',
      members: t.navMembers,
      kasse: t.navKasse,
      finanz: 'Finanz',
      reports: t.navReports,
      association: t.navAssociation,
      profile: lang === 'de' ? 'Mein Profil' : lang === 'ar' ? 'ملفي' : 'Profilim',
      revisions: lang === 'de' ? 'Revisionen' : lang === 'ar' ? 'السجل' : 'Revizyonlar',
      access: 'Login',
    }),
    [lang, t],
  );

  // Dynamically built from layoutOrder (main pages + all sub-pages) so any future page or sub-page appears here automatically!
  const permissionPagesList = useMemo(() => {
    const homeSubLabels: Record<string, string> = {
      board: navTabLabels.board,
      prayers: lang === 'de' ? 'Gebetszeiten / Qibla' : lang === 'ar' ? 'مواقيت الصلاة' : 'Namaz Vakitleri / Kıble',
      religious: lang === 'de' ? 'Religiöse Tage' : lang === 'ar' ? 'الأيام الدينية' : 'Dini Günler',
      quran: lang === 'de' ? 'Koran & Elifba' : lang === 'ar' ? 'القرآن والألفباء' : 'Kuran & Elifba',
      association: navTabLabels.association,
      gallery: navTabLabels.gallery,
      memorial: 'Ahde Vefa',
    };
    const committeeLabels: Record<string, string> = {
      board: lang === 'de' ? 'Vorstand' : lang === 'ar' ? 'مجلس الإدارة' : 'Yönetim Kurulu',
      audit: lang === 'de' ? 'Aufsichtsrat' : lang === 'ar' ? 'الرقابة' : 'Denetleme Kurulu',
      advisory: lang === 'de' ? 'Beirat' : lang === 'ar' ? 'الاستشاري' : 'Danışma Kurulu',
      women_board: lang === 'de' ? 'Frauen-Vorstand' : lang === 'ar' ? 'إدارة النساء' : 'Kadın Kolları Yön.',
      youth_board: lang === 'de' ? 'Jugend-Vorstand' : lang === 'ar' ? 'إدارة الشباب' : 'Gençlik Kolları Yön.',
    };
    const membersSubLabels: Record<string, string> = {
      list: lang === 'de' ? 'Mitgliederliste' : lang === 'ar' ? 'قائمة الأعضاء' : 'Üye Listesi',
      profile: lang === 'de' ? 'Mitgliederprofil & Beiträge' : lang === 'ar' ? 'ملف العضو' : 'Üye Profili & Aidat',
    };
    const ledgerSubLabels: Record<string, string> = {
      all: lang === 'de' ? 'Gesamtübersicht' : lang === 'ar' ? 'الملخص العام' : 'Genel Özet',
      tea_house: lang === 'de' ? 'Teestube' : lang === 'ar' ? 'المقهى' : 'Çay Ocağı',
      contribution_bank: lang === 'de' ? 'Bankbeitrag' : lang === 'ar' ? 'اشتراك بنكي' : 'Banka Aidatı',
      contribution_cash: lang === 'de' ? 'Barbeitrag' : lang === 'ar' ? 'اشتراك نقدي' : 'Elden Aidat',
      donation: lang === 'de' ? 'Spenden' : lang === 'ar' ? 'التبرعات' : 'Bağış',
      expenses: lang === 'de' ? 'Ausgaben' : lang === 'ar' ? 'المصروفات' : 'Genel Çıkışlar',
      finanzamt: 'Finanzamt',
      reports: navTabLabels.reports,
      stats: lang === 'de' ? 'Statistik' : lang === 'ar' ? 'الإحصائيات' : 'İstatistik',
    };

    const getChildrenFor = (k: NavTab): Array<{ key: string; label: string }> | undefined => {
      if (k === 'home') {
        return layoutOrder.homeSubOrder.map((s) => ({
          key: `home:${s}`,
          label: homeSubLabels[s] || s,
        }));
      }
      if (k === 'vorstand') {
        return layoutOrder.committeeOrder.map((s) => ({
          key: `vorstand:${s}`,
          label: committeeLabels[s] || s,
        }));
      }
      if (k === 'members') {
        return layoutOrder.membersSubOrder.map((s) => ({
          key: `members:${s}`,
          label: membersSubLabels[s] || s,
        }));
      }
      if (k === 'kasse') {
        return layoutOrder.kasseSubOrder
          .filter((s) => s !== 'finanzamt' && s !== 'reports')
          .map((s) => ({
            key: `kasse:${s}`,
            label: ledgerSubLabels[s] || s,
          }));
      }
      if (k === 'finanz') {
        return layoutOrder.kasseSubOrder.map((s) => ({
          key: `finanz:${s}`,
          label: s === 'tea_house' ? 'Bar Einkomme' : ledgerSubLabels[s] || s,
        }));
      }
      return undefined;
    };

    const out: Array<{
      key: PermissionPage;
      label: string;
      children?: Array<{ key: string; label: string }>;
    }> = [];
    const seen = new Set<string>();
    for (const k of layoutOrder.tabOrder) {
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({
        key: k as PermissionPage,
        label: navTabLabels[k] || k,
        children: getChildrenFor(k),
      });
    }
    return out;
  }, [
    lang,
    layoutOrder.committeeOrder,
    layoutOrder.homeSubOrder,
    layoutOrder.kasseSubOrder,
    layoutOrder.membersSubOrder,
    layoutOrder.tabOrder,
    navTabLabels,
  ]);

  const excelTabs: ExcelTabItem[] = useMemo(() => {
    const allowedTop: NavTab[] = ['home', 'vorstand', 'women', 'youth', 'kasse', 'finanz', 'members', 'revisions', 'access'];
    const pendingCnt = accessRequests.filter((r) => r.status === 'pending').length;
    const labelMap: Record<NavTab, ExcelTabItem> = {
      home: { key: 'home', label: navTabLabels.home },
      board: { key: 'board', label: navTabLabels.board },
      qibla: { key: 'qibla', label: navTabLabels.qibla },
      vorstand: { key: 'vorstand', label: navTabLabels.vorstand },
      women: { key: 'women', label: navTabLabels.women },
      youth: { key: 'youth', label: navTabLabels.youth },
      gallery: { key: 'gallery', label: navTabLabels.gallery },
      members: {
        key: 'members',
        label: navTabLabels.members,
        locked: !canViewPage('members') && !user,
      },
      kasse: { key: 'kasse', label: navTabLabels.kasse, locked: !canViewPage('kasse') },
      finanz: { key: 'finanz', label: navTabLabels.finanz, locked: !canViewPage('finanz') && !canViewPage('reports') },
      reports: { key: 'reports', label: navTabLabels.reports, locked: !canViewPage('reports') },
      association: { key: 'association', label: navTabLabels.association },
      profile: { key: 'profile', label: navTabLabels.profile },
      revisions: { key: 'revisions', label: navTabLabels.revisions },
      access: {
        key: 'access',
        label: pendingCnt > 0 ? `${navTabLabels.access} (${pendingCnt})` : navTabLabels.access,
      },
    };

    const visibleKeys = layoutOrder.tabOrder.filter((k) => {
      if (!allowedTop.includes(k)) return false;
      if (k === 'kasse') return canViewPage('kasse');
      if (k === 'finanz') return canViewPage('finanz') || canViewPage('reports');
      if (k === 'access') return isSuperAdmin || isDesignatedApprover || canViewPage('access');
      if (k === 'revisions') return isSuperAdmin || isDesignatedApprover || canViewPage('revisions');
      if (user && !isSuperAdmin && myCustomPerm?.pages?.[k as PermissionPage] !== undefined) {
        return Boolean(myCustomPerm.pages[k as PermissionPage]?.view);
      }
      return true;
    });
    return visibleKeys.map((k) => labelMap[k]).filter(Boolean);
  }, [accessRequests, canViewPage, isDesignatedApprover, isSuperAdmin, layoutOrder.tabOrder, myCustomPerm, navTabLabels, user]);

  const togglePalettePickMode = () => {
    if (!isSuperAdmin) return;
    setPalettePickMode((prev) => {
      const next = !prev;
      if (next && !palettePage) {
        setPalettePage(activeTab);
      }
      return next;
    });
  };

  const handlePickAreaOnCanvas = (e: React.MouseEvent<HTMLElement>) => {
    if (!isSuperAdmin || !palettePickMode) return;
    const target = e.target as HTMLElement | null;
    if (!target || target.closest('[data-palette-drawer]')) return;

    e.preventDefault();
    e.stopPropagation();

    const picked = resolvePickedElementTarget(target, e.currentTarget);
    setPalettePage(activeTab);
    if (picked) {
      setPaletteSelectedArea(picked.fallbackArea);
      setPaletteSelectedElement(picked);
    } else {
      setPaletteSelectedArea('pageBg');
      setPaletteSelectedElement(null);
    }
  };

  // Women branch chat posting rule:
  // Only female members (K prefix / women_board) OR Developer, Admin, Başkan, Başkan Yardımcısı, Kasse, Finanz.
  const canPostWomenChat = useMemo(() => {
    if (!user) return false;
    if (isSuperAdmin || isTreasurerOrAbove) return true;
    const staffRole = (myCustomPerm?.staffRole || '').toLowerCase();
    if (['developer', 'admin', 'treasurer', 'kassa'].includes(staffRole)) return true;

    const emailLower = (user.email || '').trim().toLowerCase();
    const normName = normalizeSortKey(user.displayName || myCustomPerm?.displayName || '');
    const exemptRoleRegex = /başkan|baskan|vorsitz|kasse|kasa|kassenwart|finanz|muhasip/i;

    const displayRole = `${myCustomPerm?.displayRole || ''} ${myAccessRequest?.requestedRole || ''}`;
    if (exemptRoleRegex.test(displayRole)) return true;

    const inCommitteesAllowed = committees.some((cm) => {
      const cmEmail = (cm.email || '').trim().toLowerCase();
      const cmName = normalizeSortKey(cm.fullName || '');
      const matchesUser =
        (emailLower && cmEmail && cmEmail === emailLower) ||
        (normName && cmName && cmName === normName);
      if (!matchesUser) return false;
      if (cm.group === 'women_board') return true;
      if (cm.group === 'board' && exemptRoleRegex.test(cm.roleTitle || '')) return true;
      return false;
    });
    if (inCommitteesAllowed) return true;

    const isFemaleMember = members.some((m) => {
      if (inferMemberGenderFromNo(m.memberNo) !== 'K') return false;
      const mEmail = (m.email || '').trim().toLowerCase();
      const mName = normalizeSortKey(m.fullName || '');
      return (
        (emailLower && mEmail && mEmail === emailLower) ||
        (normName && mName && mName === normName)
      );
    });
    return isFemaleMember;
  }, [committees, isSuperAdmin, isTreasurerOrAbove, members, myAccessRequest?.requestedRole, myCustomPerm, user]);

  const pageBgStyle = getAreaInlineStyle(themeMap, activeTab, 'pageBg');

  const renderContent = () => {
    const readOnlyMemberBanner =
      currentRole === 'member' &&
      (activeTab === 'members' ||
        activeTab === 'kasse' ||
        activeTab === 'finanz' ||
        activeTab === 'reports') ? (
        <div className="mb-4 px-4 py-2.5 rounded-xl bg-[#EFF6FF] border border-[#1D4ED8]/30 text-xs text-[#1E3A8A]">
          {lang === 'de'
            ? 'Mitglieder-Ansicht: Nur-Lesen (durch Admin freigegeben).'
            : lang === 'ar'
            ? 'وضع العضو: للقراءة فقط (بإذن المدير).'
            : 'Üye Görünümü: Sadece görüntüleme (Admin tarafından izin verildi).'}
        </div>
      ) : null;

    const ownMember = user
      ? members.find((m) => {
          if (user.email && (m.email || '').trim().toLowerCase() === user.email.toLowerCase()) {
            return true;
          }
          if (
            user.displayName &&
            m.fullName.trim().toLowerCase() === user.displayName.trim().toLowerCase()
          ) {
            return true;
          }
          return false;
        }) || null
      : null;

    const handleUpdateOwnPhoto = async (memberId: string | null, dataUrl: string | null) => {
      if (!user) return;
      // 1. Always update reactive state + local storage immediately so UI updates instantly
      setOwnLocalPhoto(dataUrl);
      try {
        if (dataUrl) localStorage.setItem(`ditib_own_photo_${user.uid}`, dataUrl);
        else localStorage.removeItem(`ditib_own_photo_${user.uid}`);
      } catch {
        // ignore quota errors
      }
      // 2. Sync to memberPhotos collection so it also shows in MembersPage member list
      if (memberId) {
        if (dataUrl) {
          setMemberPhotos((prev) => ({ ...prev, [memberId]: dataUrl }));
          try {
            await setDoc(doc(db, 'memberPhotos', memberId), {
              memberId,
              dataUrl,
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            console.warn('Could not sync profile photo to Firestore:', err);
          }
        } else {
          setMemberPhotos((prev) => {
            const next = { ...prev };
            delete next[memberId];
            return next;
          });
          try {
            await deleteDoc(doc(db, 'memberPhotos', memberId));
          } catch {
            // ignore
          }
        }
      }
      showToast(dataUrl ? t.savedToast : t.deletedToast, dataUrl ? 'success' : 'info');
    };

    const effectiveTab: NavTab =
      activeTab === 'board' || activeTab === 'qibla' || activeTab === 'gallery' || activeTab === 'association'
        ? 'home'
        : activeTab === 'profile'
        ? 'members'
        : activeTab === 'reports'
        ? 'kasse'
        : activeTab;

    const renderHome = (initialSub: HomeSubTab = homeSubTab) => (
      <HomePage
        t={t}
        lang={lang}
        config={publicConfig}
        privateConfig={privateConfig}
        livePrayerTimes={livePrayerTimes}
        prayerSource={prayerSource}
        hijriDate={hijriDate}
        religiousDays={religiousDays}
        announcements={announcements}
        events={events}
        galleryPhotos={galleryPhotos}
        memorialEntries={memorialEntries}
        memorialSettings={memorialSettings}
        syncLogs={syncLogs}
        githubStatus={githubStatus}
        themeMap={themeMap}
        canEdit={canEditPage('home')}
        canEditBoard={canEditPage('board')}
        canEditAssociation={canEditPage('association')}
        canEditGallery={canEditPage('gallery')}
        canEditMemorial={canEditPage('home')}
        heroMedia={heroMedia}
        onChangeHeroMedia={handleChangeHeroMedia}
        onNavigate={navigateTo}
        homeSubOrder={layoutOrder.homeSubOrder}
        onSaveAnnouncement={handleSaveAnnouncement}
        onDeleteAnnouncement={handleDeleteAnnouncement}
        onTogglePin={handleTogglePin}
        onSavePublicConfig={handleSavePublicConfig}
        onSavePrivateConfig={handleSavePrivateConfig}
        onSaveEvent={handleSaveEvent}
        onDeleteEvent={handleDeleteEvent}
        onDownloadJsonBackup={handleDownloadJsonBackup}
        onSeedPublicSamples={handleSeedPublicSamples}
        onSaveGalleryPhotos={handleSaveGalleryPhotos}
        onSaveMemorialSettings={handleSaveMemorialSettings}
        onSaveMemorialEntry={handleSaveMemorialEntry}
        onDeleteMemorialEntry={handleDeleteMemorialEntry}
        onReorderMemorialEntries={handleReorderMemorialEntries}
        initialSubTab={initialSub}
        subTabTrigger={homeSubTabTrigger}
        subTabColors={subTabColors}
        onChangeSubTabColor={handleChangeSubTabColor}
        canUndoSubTabColor={subTabColorUndoCount > 0}
        onUndoSubTabColor={handleUndoSubTabColor}
        canEditColors={isSuperAdmin}
      />
    );

    switch (effectiveTab) {
      case 'home':
        return renderHome(homeSubTab);
      case 'vorstand':
        return (
          <CommitteesPage
            lang={lang}
            members={committees}
            allMembers={members}
            memberPhotos={memberPhotos}
            canEdit={canEditPage('vorstand')}
            groupOrder={layoutOrder.committeeOrder}
            onChange={handleSaveCommittees}
          />
        );
      case 'women':
        return (
          <WomenBranchPage
            lang={lang}
            user={user}
            members={members}
            memberPhotos={memberPhotos}
            canEditSales={canEditPage('women')}
            isMemberReadOnly={!isStaff}
            canModerateChat={isSuperAdmin || isManagerOrAbove}
            canPostChat={canPostWomenChat}
            onOpenLogin={() => setLoginModalOpen(true)}
            subTabColors={subTabColors}
            onChangeSubTabColor={handleChangeSubTabColor}
            canUndoSubTabColor={subTabColorUndoCount > 0}
            onUndoSubTabColor={handleUndoSubTabColor}
            canEditColors={isSuperAdmin}
            cardColors={elementThemeMap.women || {}}
            onChangeCardColor={(key, patch) => handleChangeThemeElement('women', key, patch)}
            onResetCardColor={(key) => handleResetThemeElement('women', key)}
            canUndoCardColor={themeUndoCount > 0}
            onUndoCardColor={handleUndoTheme}
          />
        );
      case 'youth':
        return (
          <YouthBranchPage
            lang={lang}
            user={user}
            members={members}
            memberPhotos={memberPhotos}
            canEditActivities={canEditPage('youth')}
            isMemberReadOnly={!isStaff}
            canModerateChat={isSuperAdmin || isManagerOrAbove}
            onOpenLogin={() => setLoginModalOpen(true)}
            subTabColors={subTabColors}
            onChangeSubTabColor={handleChangeSubTabColor}
            canUndoSubTabColor={subTabColorUndoCount > 0}
            onUndoSubTabColor={handleUndoSubTabColor}
            canEditColors={isSuperAdmin}
            cardColors={elementThemeMap.youth || {}}
            onChangeCardColor={(key, patch) => handleChangeThemeElement('youth', key, patch)}
            onResetCardColor={(key) => handleResetThemeElement('youth', key)}
            canUndoCardColor={themeUndoCount > 0}
            onUndoCardColor={handleUndoTheme}
          />
        );
      case 'members':
        if (!authReady) {
          return <div className="py-20 text-center text-sm text-[#525B68]">{t.loadingLabel}</div>;
        }
        if (!canViewPage('members') && !user) {
          return (
            <BoardLoginCard
              t={t}
              user={user}
              onOpenLogin={() => setLoginModalOpen(true)}
              onSignOut={handleSignOut}
            />
          );
        }
        return (
          <>
            {canViewPage('members') ? readOnlyMemberBanner : null}
            <MembersPage
              t={t}
              lang={lang}
              year={year}
              years={years}
              onChangeYear={setYear}
              onAddYear={handleAddYear}
              members={members}
              memberPhotos={memberPhotos}
              yearPayments={yearPayments}
              transactions={transactions}
              onSaveMember={handleSaveMember}
              onBulkImportMembers={handleBulkImportMembers}
              onAssignMissingMemberIds={handleAssignMissingMemberIds}
              onDeleteMember={handleDeleteMember}
              onToggleMonth={handleToggleMonth}
              onSaveMemberMonths={handleSaveMemberMonths}
              onTogglePaymentMethod={handleTogglePaymentMethod}
              canDeleteMembers={isManagerOrAbove}
              canEditDues={isManagerOrAbove || isTreasurerOrAbove}
              onJumpToTaxPdf={(memberId) => {
                setTaxPreselectMemberId(memberId);
                setFinanzSubTab('reports');
                setFinanzSubTabTrigger((n) => n + 1);
                setActiveTab('finanz');
              }}
              canViewList={canViewPage('members')}
              initialSubTab={membersSubTab}
              profileSubTabTrigger={membersSubTabTrigger}
              user={user}
              ownMember={ownMember}
              ownPhotoUrl={(ownMember ? memberPhotos[ownMember.id] : null) || ownLocalPhoto}
              onUpdateOwnPhoto={handleUpdateOwnPhoto}
              onOpenLogin={() => setLoginModalOpen(true)}
              subTabOrder={layoutOrder.membersSubOrder}
              publicConfig={publicConfig}
              privateConfig={privateConfig}
              subTabColors={subTabColors}
              onChangeSubTabColor={handleChangeSubTabColor}
              canUndoSubTabColor={subTabColorUndoCount > 0}
              onUndoSubTabColor={handleUndoSubTabColor}
              canEditColors={isSuperAdmin}
              isMemberReadOnly={!isStaff && currentRole === 'member'}
              canManageSignature={isStaff}
            />
          </>
        );
      case 'kasse':
      case 'finanz': {
        const ledgerScope = activeTab === 'finanz' ? 'finanz' : 'kasse';
        if (!authReady) {
          return <div className="py-20 text-center text-sm text-[#525B68]">{t.loadingLabel}</div>;
        }
        const canViewLedger =
          ledgerScope === 'finanz'
            ? canViewPage('finanz') || canViewPage('reports')
            : canViewPage('kasse');
        if (!canViewLedger) {
          return (
            <BoardLoginCard
              t={t}
              user={user}
              onOpenLogin={() => setLoginModalOpen(true)}
              onSignOut={handleSignOut}
            />
          );
        }
        const scopedTransactions = transactions.filter((tx) =>
          belongsToLedgerScope(tx, ledgerScope),
        );
        const scopedTxIds = new Set(scopedTransactions.map((tx) => tx.id));
        const scopedReceipts = receipts.filter(
          (r) =>
            scopedTxIds.has(r.transactionId) ||
            (ledgerScope === 'finanz' && (r.category || '').startsWith('cert_')),
        );
        return (
          <>
            {readOnlyMemberBanner}
            <KassePage
              key={ledgerScope}
              ledgerScope={ledgerScope}
              t={t}
              lang={lang}
              year={year}
              years={years}
              onChangeYear={setYear}
              onAddYear={handleAddYear}
              members={members}
              yearPayments={yearPayments}
              transactions={scopedTransactions}
              receipts={scopedReceipts}
              publicConfig={publicConfig}
              privateConfig={privateConfig}
              onAddTransaction={handleAddTransaction}
              onDeleteTransaction={handleDeleteTransaction}
              onSaveReceipt={handleSaveReceipt}
              onSaveCertificateReceipt={handleSaveCertificateReceipt}
              onDeleteReceipt={handleDeleteReceipt}
              canManageReceipts={isTreasurerOrAbove}
              subTabOrder={layoutOrder.kasseSubOrder}
              initialSubTab={
                ledgerScope === 'finanz'
                  ? finanzSubTab
                  : kasseSubTab === 'reports' || kasseSubTab === 'finanzamt'
                  ? 'all'
                  : kasseSubTab
              }
              subTabTrigger={
                ledgerScope === 'finanz' ? finanzSubTabTrigger : kasseSubTabTrigger
              }
              preselectedMemberId={ledgerScope === 'finanz' ? taxPreselectMemberId : null}
              subTabColors={subTabColors}
              onChangeSubTabColor={handleChangeSubTabColor}
              canUndoSubTabColor={subTabColorUndoCount > 0}
              onUndoSubTabColor={handleUndoSubTabColor}
              canEditColors={isSuperAdmin}
              restrictedSummaryOnly={currentRole === 'manager' && !isSuperAdmin && !myCustomPerm?.pages?.kasse?.edit}
              currentUserKey={user?.uid || user?.email || null}
            />
          </>
        );
      }
      case 'revisions':
        if (!isSuperAdmin && !isDesignatedApprover) {
          return (
            <BoardLoginCard
              t={t}
              user={user}
              onOpenLogin={() => setLoginModalOpen(true)}
              onSignOut={handleSignOut}
            />
          );
        }
        return (
          <RevisionsPage
            lang={lang}
            revisions={revisions}
            canManage={isSuperAdmin || isDesignatedApprover}
            onRestore={handleRestoreRevision}
            onDelete={handleDeleteRevision}
            onCreateManualSnapshot={() => {
              recordRevision(
                lang === 'de' ? 'Manuelle Revision' : 'Manuel Revizyon',
                `${members.length} üye · ${transactions.length} işlem`,
              );
              showToast(t.savedToast);
            }}
          />
        );
      case 'access':
        if (!isSuperAdmin && !isDesignatedApprover) {
          return (
            <BoardLoginCard
              t={t}
              user={user}
              onOpenLogin={() => setLoginModalOpen(true)}
              onSignOut={handleSignOut}
            />
          );
        }
        return (
          <AccessControlPage
            lang={lang}
            requests={accessRequests}
            members={members}
            admins={staffAdmins}
            customPermissions={customPermissions}
            availablePages={permissionPagesList}
            notificationPermission={notificationPermission}
            onRequestNotificationPermission={handleRequestNotificationPermission}
            onSaveCustomPermission={handleSaveCustomPermission}
            onDeleteCustomPermission={handleDeleteCustomPermission}
            onApproveRequest={handleApproveRequest}
            onRejectRequest={handleRejectRequest}
            onDeleteRequest={handleDeleteRequest}
            onSaveStaffAdmin={handleSaveStaffAdmin}
            onDeleteStaffAdmin={handleDeleteStaffAdmin}
            onAdminCreateUsernameUser={handleAdminCreateUsernameUser}
            onAdminChangeUserPassword={handleAdminChangeUserPassword}
            onAdminSendPasswordReset={handlePasswordReset}
          />
        );
    }
  };

  const activeTabStyles = (() => {
    const p = themeMap[activeTab];
    const elMap = elementThemeMap[activeTab];
    const rules: string[] = [];
    if (p) {
      const cardDecl = buildAreaCssDecls(p.card);
      if (cardDecl) {
        rules.push(
          `[data-sheet-page="${activeTab}"] section, [data-sheet-page="${activeTab}"] article, [data-sheet-page="${activeTab}"] [data-theme-card="true"] { ${cardDecl} }`,
        );
      }
      const tableDecl = buildAreaCssDecls(p.table);
      if (tableDecl) rules.push(`[data-sheet-page="${activeTab}"] table { ${tableDecl} }`);
      const headerDecl = buildAreaCssDecls(p.header);
      if (headerDecl) {
        rules.push(
          `[data-sheet-page="${activeTab}"] > div:first-of-type + div, [data-sheet-page="${activeTab}"] h1 { ${headerDecl} }`,
        );
      }
      const btnDecl = buildAreaCssDecls(p.button);
      if (btnDecl) {
        rules.push(`[data-sheet-page="${activeTab}"] button[type="submit"] { ${btnDecl} }`);
      }
    }
    if (elMap) {
      const sortedEntries = Object.entries(elMap).sort(([a], [b]) => {
        const aIsId = a.startsWith('id:') ? 1 : 0;
        const bIsId = b.startsWith('id:') ? 1 : 0;
        return aIsId - bIsId;
      });
      sortedEntries.forEach(([elementKey, override]) => {
        const decl = buildAreaCssDecls(override);
        if (!decl) return;
        const selector = elementKeyToCssSelector(activeTab, elementKey);
        if (!selector) return;
        rules.push(`${selector} { ${decl} }`);
        if (override?.textColor && !selector.endsWith('button')) {
          rules.push(
            `${selector} h1, ${selector} h2, ${selector} h3, ${selector} h4, ${selector} p, ${selector} span, ${selector} a { color: ${override.textColor} !important; }`,
          );
        }
      });
    }
    if (palettePickMode) {
      rules.push(
        `[data-sheet-page="${activeTab}"] [data-palette-hover="true"] { outline: 2px dashed #E3010B !important; outline-offset: 2px !important; cursor: crosshair !important; }`,
      );
    }
    return rules.join('\n');
  })();

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-[#ECEFF3] text-[#14181F] pb-16 md:pb-0">
      {activeTabStyles && <style>{activeTabStyles}</style>}
      <TopBar
        t={t}
        lang={lang}
        onChangeLang={setLang}
        onOpenHome={() => setActiveTab('home')}
        onSaveAll={handleSaveAllAndSyncGithub}
        isSaving={isSaving}
        hasUnsavedChanges={hasUnsavedChanges}
        onRefreshAll={() => {
          void handleRefreshAll();
        }}
        isRefreshing={isRefreshing}
        onUndo={() => {
          void handleGlobalUndo();
        }}
        canUndo={globalUndoCount > 0}
        isUndoing={isUndoing}
        undoLabel={globalUndoLabel}
        onOpenPalette={togglePalettePickMode}
        palettePickMode={palettePickMode}
        canEditColors={isSuperAdmin}
        user={user}
        currentRole={currentRole}
        onlineUsers={onlineUsers}
        onOpenLoginModal={() => setLoginModalOpen(true)}
        onSignOut={handleSignOut}
      />

      {/* Excel Registerkarte Tab Bar (ONE Palette button at the end of the row — Developer/Admin only!) */}
      <ExcelTabBar
        tabs={excelTabs}
        activeTab={activeTab}
        themeMap={themeMap}
        palettePickMode={palettePickMode}
        canEditColors={isSuperAdmin}
        onSelectTab={setActiveTab}
        onTogglePalettePick={togglePalettePickMode}
        onPickTabForPalette={(tab) => {
          if (!isSuperAdmin) return;
          setPalettePage(tab);
          setPaletteSelectedArea('tab');
          setPaletteSelectedElement(null);
        }}
        onOpenOrderModal={isManagerOrAbove ? () => setOrderModalOpen(true) : undefined}
      />

      {orderModalOpen && (
        <PageOrderModal
          lang={lang}
          tabOrder={layoutOrder.tabOrder}
          homeSubOrder={layoutOrder.homeSubOrder}
          membersSubOrder={layoutOrder.membersSubOrder}
          kasseSubOrder={layoutOrder.kasseSubOrder}
          committeeOrder={layoutOrder.committeeOrder}
          onChangeTabOrder={(tabOrder) => updateLayoutOrder({ tabOrder })}
          onChangeHomeSubOrder={(homeSubOrder) => updateLayoutOrder({ homeSubOrder })}
          onChangeMembersSubOrder={(membersSubOrder) => updateLayoutOrder({ membersSubOrder })}
          onChangeKasseSubOrder={(kasseSubOrder) => updateLayoutOrder({ kasseSubOrder })}
          onChangeCommitteeOrder={(committeeOrder) => updateLayoutOrder({ committeeOrder })}
          onClose={() => setOrderModalOpen(false)}
        />
      )}

      {/* Active Sheet Canvas with click-to-pick Palette Mode */}
      <main
        data-sheet-page={activeTab}
        style={pageBgStyle}
        onClickCapture={handlePickAreaOnCanvas}
        className="flex-1 w-full min-w-0 max-w-[1440px] mx-auto px-3 sm:px-4 lg:px-6 py-5 sm:py-6 lg:py-8 bg-[#F8F9FA] relative"
      >
        {renderContent()}
      </main>

      <footer className="no-print border-t border-[#E2E5E9] bg-white">
        <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-[#525B68]">
          <div className="space-y-0.5">
            <p className="font-semibold text-[#14181F]">{publicConfig.legalName}</p>
            <p>
              {publicConfig.street}, {publicConfig.postalCity} · {t.phoneLabel}:{' '}
              <span className="font-mono tabular-nums" dir="ltr">
                {publicConfig.phone}
              </span>{' '}
              · Fax:{' '}
              <span className="font-mono tabular-nums" dir="ltr">
                02174 8966747
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => navigateTo('home')} className="hover:text-[#14181F] cursor-pointer">
              {t.navHome}
            </button>
            <button type="button" onClick={() => navigateTo('qibla')} className="hover:text-[#14181F] cursor-pointer">
              {lang === 'de' ? 'Gebetszeiten & Qibla' : lang === 'ar' ? 'أوقات الصلاة والقبلة' : 'Namaz Vakitleri & Kıble'}
            </button>
            <button type="button" onClick={() => navigateTo('board')} className="hover:text-[#14181F] cursor-pointer">
              {t.navBoard}
            </button>
            <button type="button" onClick={() => navigateTo('gallery')} className="hover:text-[#14181F] cursor-pointer">
              {lang === 'de' ? 'Galerie' : lang === 'ar' ? 'المعرض' : 'Resim Galerisi'}
            </button>
            <button
              type="button"
              onClick={() => setLoginModalOpen(true)}
              className="hover:text-[#E3010B] font-medium cursor-pointer"
            >
              Login
            </button>
          </div>
        </div>
      </footer>

      {/* Floating Color Palette Drawer (Developer & Admin only!) */}
      {isSuperAdmin && palettePage && (
        <PaletteDrawer
          lang={lang}
          pageKey={palettePage}
          pageTitle={excelTabs.find((x) => x.key === palettePage)?.label || palettePage}
          selectedArea={paletteSelectedArea}
          onSelectArea={setPaletteSelectedArea}
          selectedElement={
            paletteSelectedElement && palettePage === activeTab ? paletteSelectedElement : null
          }
          onClearElement={() => setPaletteSelectedElement(null)}
          elementThemeMap={elementThemeMap}
          onChangeElement={handleChangeThemeElement}
          onResetElement={handleResetThemeElement}
          pickMode={palettePickMode}
          onTogglePickMode={() => setPalettePickMode((v) => !v)}
          themeMap={themeMap}
          canPersistCloud={isSuperAdmin}
          onChangeArea={handleChangeThemeArea}
          onResetPage={handleResetThemePage}
          canUndo={themeUndoCount > 0}
          onUndo={handleUndoTheme}
          onSaveTheme={handleSaveThemeCloud}
          onClose={() => {
            setPalettePage(null);
            setPaletteSelectedElement(null);
            setPalettePickMode(false);
          }}
        />
      )}

      {/* 5-Role Login Modal (Email/Password + Remember Me + Forgot Password + Google) */}
      {loginModalOpen && (
        <RoleLoginModal
          lang={lang}
          user={user}
          currentRole={currentRole}
          displayRole={myCustomPerm?.displayRole || myAccessRequest?.requestedRole || currentRole}
          accessRequest={myAccessRequest}
          onGoogleSignIn={handleGoogleSignIn}
          onGoogleRedirectSignIn={handleGoogleRedirectSignIn}
          onEmailSignIn={handleEmailSignIn}
          onEmailRegister={handleEmailRegister}
          onRequestWithCredentials={handleRequestWithCredentials}
          onPasswordReset={handlePasswordReset}
          onChangeOwnPassword={handleChangeOwnPassword}
          onResendVerification={handleResendVerification}
          onRefreshVerification={handleRefreshVerification}
          onSignOut={handleSignOut}
          onSubmitAccessRequest={handleSubmitAccessRequest}
          onClose={() => setLoginModalOpen(false)}
          authError={authError}
        />
      )}

      {/* Fixed Mobile Bottom Navigation Bar */}
      <MobileBottomNav
        lang={lang}
        activeTab={activeTab}
        activeHomeSubTab={homeSubTab}
        isSignedIn={Boolean(user)}
        onSelectTab={navigateTo}
        onOpenLogin={() => setLoginModalOpen(true)}
      />

      {deployReport && isSuperAdmin && (
        <DeployStatusBanner
          lang={lang}
          report={deployReport}
          onRefreshCloudflare={() => {
            if (deployReport.source.commitSha) {
              void checkCloudflareDeployStatus(deployReport.source.commitSha, 0);
            }
          }}
          onClose={() => {
            if (deployPollTimerRef.current) {
              window.clearTimeout(deployPollTimerRef.current);
              deployPollTimerRef.current = null;
            }
            setDeployReport(null);
          }}
        />
      )}

      {/* Real-time Push Notification Banner for new Login anfordern requests */}
      {incomingLoginAlert && isSuperAdmin && (
        <div
          role="alert"
          className="no-print fixed top-4 right-4 z-[60] w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-[#B45309]/50 bg-[#FFFBEB] shadow-2xl p-4 space-y-3"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#D97706] text-white flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase tracking-wide text-[#92400E]">
                {lang === 'de' ? 'Neue Login-Anfrage!' : 'Yeni Login Talebi!'}
              </p>
              <p className="text-sm font-semibold text-[#14181F] truncate mt-0.5">
                {incomingLoginAlert.displayName}
              </p>
              <p className="text-xs text-[#525B68] font-mono truncate" dir="ltr">
                {incomingLoginAlert.username ? `@${incomingLoginAlert.username} · ` : ''}
                {formatPortalRoleLabel(incomingLoginAlert.requestedRole, lang)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIncomingLoginAlert(null)}
              aria-label="Kapat"
              className="p-1 text-[#92400E] hover:bg-[#FEF3C7] rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('access');
                setIncomingLoginAlert(null);
              }}
              className="flex-1 px-3 py-2 text-xs font-bold text-white bg-[#0B2D59] hover:bg-[#E3010B] rounded-xl cursor-pointer transition-colors"
            >
              {lang === 'de' ? 'Login öffnen & prüfen' : "Login'i Aç / Onayla"}
            </button>
            <button
              type="button"
              onClick={() => setIncomingLoginAlert(null)}
              className="px-3 py-2 text-xs font-semibold text-[#92400E] bg-white border border-[#B45309]/30 rounded-xl hover:bg-[#FEF3C7] cursor-pointer"
            >
              {lang === 'de' ? 'Später' : 'Kapat'}
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className={`no-print fixed bottom-20 md:bottom-5 inset-x-3 sm:inset-x-auto sm:end-5 z-50 sm:max-w-md rounded-xl border px-4 py-3 shadow-sm flex items-start gap-2.5 text-sm ${
            toast.tone === 'success'
              ? 'bg-white border-[#15803D]/50 text-[#14181F]'
              : toast.tone === 'error'
              ? 'bg-[#FDF2F2] border-[#E3010B]/50 text-[#B80009]'
              : 'bg-white border-[#E2E5E9] text-[#14181F]'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-[#525B68] shrink-0 mt-0.5" />
          )}
          <span className="flex-1 text-xs leading-relaxed">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-[#525B68] hover:text-[#14181F] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
