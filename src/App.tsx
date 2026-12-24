import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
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
import {
  BarChart3,
  Eye,
  EyeOff,
  FileLock2,
  Fingerprint,
  Lock,
  LogOut,
  Map as MapIcon,
  Menu,
  Shield,
  User as UserIcon,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { BiometricGateModal } from './components/BiometricGateModal';
import { CampaignBackdrop } from './components/CampaignBackdrop';
import { DelegatesManager } from './components/DelegatesManager';
import { DonationsTracker } from './components/DonationsTracker';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SuperAdminConsole } from './components/SuperAdminConsole';
import {
  EMPTY_TERRITORY_FILTER,
  TerritoryCascadeFilter,
} from './components/TerritoryCascadeFilter';
import { VictoryMapView } from './components/VictoryMapView';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
  toIsoString,
} from './lib/firebase';
import {
  authIdentifierToUsername,
  isValidUsername,
  mapAuthErrorMessage,
  normalizeUsername,
  usernameToAuthIdentifier,
} from './lib/auth';
import { recordAuditLog, recordGpsCheckIn } from './lib/campaignService';
import type { DelegateMergeSettings } from './data/slpp14thDelegates';
import {
  createOfficialMatchLookup,
  loadDelegateMergeSettings,
  saveDelegateMergeSettings,
} from './lib/delegateInsights';
import { PDF_DELEGATE_ALLOCATION } from './data/pdfDelegateAllocation';
import {
  buildDelegateTerritoryHierarchy,
  loadHiddenPdfDelegateIds,
  matchesNationalDelegateFilter,
  matchesRecordTerritoryFilter,
  mergeOfficialPdfWithFirestoreEntries,
  NATIONAL_DELEGATE_CAMPAIGN_ID,
  NATIONAL_DELEGATE_COLLECTION,
  resolveTerritoryFilterName,
  saveHiddenPdfDelegateIds,
  summarizeNationalDelegates,
  type CommitteeEntryRecord,
} from './lib/nationalDelegates';
import {
  exportCampaignExcel,
  exportDelegatesPdf,
  exportDonationsPdf,
  exportEncryptedAuditLogsPdf,
} from './lib/exports';
import { seedInitialCampaignData } from './lib/seedData';
import {
  CAMPAIGN_SETTINGS_DOC_ID,
  type AuditCategory,
  type AuditLogEntry,
  type CampaignSettings,
  type DelegateRecord,
  type DonationRecord,
  type GpsCheckIn,
  type TerritoryFilter,
  type TerritoryUnit,
  type UserAccount,
  type UserRole,
} from './types/campaign';

type NavTab = 'analytics' | 'map' | 'delegates' | 'donations' | 'admin';

const DEFAULT_SETTINGS: CampaignSettings = {
  campaignName: 'AK 28 MOVEMENT',
  flagBearerName: 'Hon. Alusine Kamara',
  slogan: 'Grassroots Victory Across Every Sierra Leone Zone',
  fundraisingGoal: 500000000,
  defaultCurrency: 'SLL',
  autoExportLogThreshold: 10,
  requireBiometricForSensitive: true,
  requireBiometricUnlock: false,
  updatedBy: 'system',
};

const LION_SEAL_SRC = '/src/assets/images/lion_crest_seal_1795948656040.jpg';

function CampaignAppShell() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);
  const [bootingProfile, setBootingProfile] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [usernameInput, setUsernameInput] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const pendingDisplayNameRef = useRef<string>('');
  const pendingUsernameRef = useRef<string>('');

  // Navigation & Responsive Drawer
  const [activeTab, setActiveTab] = useState<NavTab>('analytics');
  const [delegatesSubTab, setDelegatesSubTab] = useState<'roster' | 'merge'>('roster');
  const [mergeSettings, setMergeSettings] = useState<DelegateMergeSettings>(
    loadDelegateMergeSettings
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Domain Data State
  const [territories, setTerritories] = useState<TerritoryUnit[]>([]);
  const [delegates, setDelegates] = useState<DelegateRecord[]>([]);
  const [liveNationalDelegates, setLiveNationalDelegates] = useState<CommitteeEntryRecord[]>([]);
  const [hiddenPdfIds, setHiddenPdfIds] = useState<string[]>(loadHiddenPdfDelegateIds);
  const [nationalDelegatesLoading, setNationalDelegatesLoading] = useState(true);
  const [nationalDelegatesError, setNationalDelegatesError] = useState<string | null>(null);
  const [donations, setDonations] = useState<DonationRecord[]>([]);
  const [checkIns, setCheckIns] = useState<GpsCheckIn[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [usersList, setUsersList] = useState<UserAccount[]>([]);
  const [settings, setSettings] = useState<CampaignSettings>(DEFAULT_SETTINGS);
  const [territoryFilter, setTerritoryFilter] =
    useState<TerritoryFilter>(EMPTY_TERRITORY_FILTER);

  // Google Maps Quota Banner State
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  // Biometric Security State
  const [biometricUnlocked, setBiometricUnlocked] = useState(false);
  const [biometricModal, setBiometricModal] = useState<{
    isOpen: boolean;
    mode: 'enroll' | 'verify';
    actionLabel: string;
    canDismiss: boolean;
    onSuccessCallback?: () => Promise<void>;
  }>({
    isOpen: false,
    mode: 'enroll',
    actionLabel: '',
    canDismiss: true,
  });

  // Encrypted PDF Auto-Export Tracking
  const [pdfEncryptionPassword, setPdfEncryptionPassword] = useState('AK28-Victory-2026');
  const [unexportedLogCount, setUnexportedLogCount] = useState(0);
  const [toastMsg, setToastMsg] = useState<string>('');
  const seededOnceRef = useRef(false);
  const prevLogIdsRef = useRef<Set<string> | null>(null);
  const autoExportLockRef = useRef(false);
  const biometricUnlockedRef = useRef(biometricUnlocked);
  const biometricEnrolledRef = useRef(false);

  useEffect(() => {
    biometricUnlockedRef.current = biometricUnlocked;
  }, [biometricUnlocked]);

  useEffect(() => {
    biometricEnrolledRef.current = Boolean(userAccount?.biometricEnrolled);
  }, [userAccount?.biometricEnrolled]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? '' : prev));
    }, 5000);
  }, []);

  // Test Firestore connection + listen for Google Maps Demo Key quota events
  useEffect(() => {
    testFirestoreConnection();
    const handleQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  // Auth State & Profile Bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthError('');

      if (!user) {
        setUserAccount(null);
        setBiometricUnlocked(false);
        setAuthReady(true);
        return;
      }

      setBootingProfile(true);
      try {
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);
        const derivedUsername =
          pendingUsernameRef.current || authIdentifierToUsername(user.email) || user.uid.slice(0, 10);

        let profile: UserAccount;
        if (!snap.exists()) {
          const bootstrapRef = doc(db, 'bootstrap', 'admin');
          const bootstrapSnap = await getDoc(bootstrapRef);
          const isFirstAdminClaim = !bootstrapSnap.exists();
          const initialRole: UserRole = isFirstAdminClaim ? 'super_admin' : 'delegate';
          const resolvedDisplayName =
            pendingDisplayNameRef.current ||
            user.displayName ||
            derivedUsername ||
            'Campaign Officer';

          profile = {
            uid: user.uid,
            username: derivedUsername,
            displayName: resolvedDisplayName,
            role: initialRole,
            status: 'active',
            biometricEnrolled: false,
            biometricType: 'none',
          };

          const batch = writeBatch(db);
          batch.set(userRef, {
            ...profile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'users', user.uid, 'private', 'info'), {
            uid: user.uid,
            username: derivedUsername,
            updatedAt: serverTimestamp(),
          });
          if (isFirstAdminClaim) {
            batch.set(doc(db, 'admins', user.uid), {
              uid: user.uid,
              grantedBy: user.uid,
              createdAt: serverTimestamp(),
            });
            batch.set(bootstrapRef, {
              ownerUid: user.uid,
              claimedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        } else {
          const data = snap.data() as UserAccount;
          profile = {
            ...data,
            username: data.username || derivedUsername,
          };
        }

        pendingDisplayNameRef.current = '';
        pendingUsernameRef.current = '';

        // Seed initial campaign structure once when Super Admin opens an empty DB
        if (profile.role === 'super_admin' && !seededOnceRef.current) {
          seededOnceRef.current = true;
          const terrSnap = await getDocs(
            query(collection(db, 'territories'), where('campaignId', '==', 'ak28'), limit(1))
          );
          if (terrSnap.empty) {
            await seedInitialCampaignData(user.uid, profile.displayName);
          }
        }

        const settingsSnap = await getDoc(doc(db, 'settings', CAMPAIGN_SETTINGS_DOC_ID));
        const loadedSettings = settingsSnap.exists()
          ? (settingsSnap.data() as CampaignSettings)
          : DEFAULT_SETTINGS;

        setUserAccount(profile);
        setBiometricUnlocked(
          !(loadedSettings.requireBiometricUnlock && profile.biometricEnrolled)
        );
      } catch (err) {
        const raw = err instanceof Error ? err.message : '';
        const lower = raw.toLowerCase();
        if (lower.includes('the client is offline') || lower.includes('unavailable')) {
          setAuthError(
            'Unable to reach the database right now. Please check your internet connection, VPN, or browser extensions and try signing in again.'
          );
        } else {
          setAuthError(raw || 'Unable to initialize your campaign profile.');
        }
      } finally {
        setBootingProfile(false);
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, []);

  const userUid = firebaseUser?.uid ?? null;
  const userRole = userAccount?.role ?? null;
  const userStatus = userAccount?.status ?? null;

  // Firestore Real-Time Subscriptions (only when authenticated & active)
  useEffect(() => {
    if (!authReady || !userUid || !userRole || userStatus !== 'active') {
      return;
    }

    const uid = userUid;
    const isSuperAdmin = userRole === 'super_admin';

    const reportSnapshotError = (err: unknown, op: OperationType, path: string) => {
      const code = (err as { code?: string })?.code;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (code === 'unavailable' || msg.includes('the client is offline')) {
        console.warn(`Firestore listener (${path}) temporarily offline; retrying automatically.`);
        return;
      }
      handleFirestoreError(err, op, path);
    };

    const unsubscribers: (() => void)[] = [];

    // 1. Settings
    unsubscribers.push(
      onSnapshot(
        doc(db, 'settings', CAMPAIGN_SETTINGS_DOC_ID),
        (snap) => {
          if (snap.exists()) {
            const nextSettings = snap.data() as CampaignSettings;
            setSettings(nextSettings);
            if (
              nextSettings.requireBiometricUnlock &&
              !biometricUnlockedRef.current &&
              biometricEnrolledRef.current
            ) {
              setBiometricModal({
                isOpen: true,
                mode: 'verify',
                actionLabel: 'Unlock AK 28 Movement Command Center',
                canDismiss: false,
                onSuccessCallback: async () => {
                  setBiometricUnlocked(true);
                },
              });
            }
          }
        },
        (err) => reportSnapshotError(err, OperationType.GET, 'settings/campaign')
      )
    );

    // 2. Territories
    const terrQuery = query(
      collection(db, 'territories'),
      where('campaignId', '==', 'ak28'),
      limit(500)
    );
    unsubscribers.push(
      onSnapshot(
        terrQuery,
        (snap) => {
          const list = snap.docs.map((d) => d.data() as TerritoryUnit);
          list.sort((a, b) => a.name.localeCompare(b.name));
          setTerritories(list);
        },
        (err) => reportSnapshotError(err, OperationType.LIST, 'territories')
      )
    );

    // 3. Delegates
    const delQuery = isSuperAdmin
      ? query(collection(db, 'delegates'), limit(1000))
      : query(collection(db, 'delegates'), where('viewerIds', 'array-contains', uid), limit(1000));
    unsubscribers.push(
      onSnapshot(
        delQuery,
        (snap) => {
          const list = snap.docs.map((d) => d.data() as DelegateRecord);
          list.sort((a, b) => a.fullName.localeCompare(b.fullName));
          setDelegates(list);
        },
        (err) => reportSnapshotError(err, OperationType.LIST, 'delegates')
      )
    );

    // 4. Donations
    const donQuery = isSuperAdmin
      ? query(collection(db, 'donations'), orderBy('createdAt', 'desc'), limit(500))
      : query(
          collection(db, 'donations'),
          where('viewerIds', 'array-contains', uid),
          orderBy('createdAt', 'desc'),
          limit(500)
        );
    unsubscribers.push(
      onSnapshot(
        donQuery,
        (snap) => {
          setDonations(snap.docs.map((d) => d.data() as DonationRecord));
        },
        (err) => reportSnapshotError(err, OperationType.LIST, 'donations')
      )
    );

    // 5. GPS Check-Ins
    const gpsQuery = isSuperAdmin
      ? query(collection(db, 'gpsCheckins'), orderBy('createdAt', 'desc'), limit(40))
      : query(
          collection(db, 'gpsCheckins'),
          where('viewerIds', 'array-contains', uid),
          orderBy('createdAt', 'desc'),
          limit(40)
        );
    unsubscribers.push(
      onSnapshot(
        gpsQuery,
        (snap) => {
          setCheckIns(snap.docs.map((d) => d.data() as GpsCheckIn));
        },
        (err) => reportSnapshotError(err, OperationType.LIST, 'gpsCheckins')
      )
    );

    // 6. Audit Logs
    const logsQuery = isSuperAdmin
      ? query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(100))
      : query(
          collection(db, 'auditLogs'),
          where('viewerIds', 'array-contains', uid),
          orderBy('createdAt', 'desc'),
          limit(100)
        );
    unsubscribers.push(
      onSnapshot(
        logsQuery,
        (snap) => {
          const nextLogs = snap.docs.map((d) => d.data() as AuditLogEntry);
          setAuditLogs(nextLogs);

          if (prevLogIdsRef.current === null) {
            prevLogIdsRef.current = new Set(nextLogs.map((l) => l.id));
          } else {
            let added = 0;
            nextLogs.forEach((l) => {
              if (!prevLogIdsRef.current!.has(l.id)) {
                prevLogIdsRef.current!.add(l.id);
                added += 1;
              }
            });
            if (added > 0) {
              setUnexportedLogCount((c) => c + added);
            }
          }
        },
        (err) => reportSnapshotError(err, OperationType.LIST, 'auditLogs')
      )
    );

    // 7. Users List (for Super Admin)
    if (isSuperAdmin) {
      unsubscribers.push(
        onSnapshot(
          query(collection(db, 'users'), limit(200)),
          (snap) => {
            setUsersList(snap.docs.map((d) => d.data() as UserAccount));
          },
          (err) => reportSnapshotError(err, OperationType.LIST, 'users')
        )
      );
    }

    // 8. National Delegate Committee Sections (single shared listener across app)
    const nationalDelQuery = query(
      collection(db, NATIONAL_DELEGATE_COLLECTION),
      where('campaignId', '==', NATIONAL_DELEGATE_CAMPAIGN_ID),
      limit(2000)
    );
    unsubscribers.push(
      onSnapshot(
        nationalDelQuery,
        (snap) => {
          const items: CommitteeEntryRecord[] = snap.docs
            .map((docSnap) => {
              const d = docSnap.data() as Record<string, unknown>;
              return {
                id: String(d.id ?? docSnap.id),
                campaignId: String(d.campaignId ?? NATIONAL_DELEGATE_CAMPAIGN_ID),
                section: String(d.section ?? ''),
                region: typeof d.region === 'string' ? d.region : undefined,
                district: typeof d.district === 'string' ? d.district : undefined,
                constituent: typeof d.constituent === 'string' ? d.constituent : undefined,
                fullName: String(d.fullName ?? ''),
                role: String(d.role ?? ''),
                ownerId: String(d.ownerId ?? ''),
                createdAt: toIsoString(d.createdAt),
                updatedAt: toIsoString(d.updatedAt),
              };
            })
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

          setLiveNationalDelegates(items);
          setNationalDelegatesError(null);
          setNationalDelegatesLoading(false);
        },
        (err) => {
          setNationalDelegatesLoading(false);
          try {
            reportSnapshotError(err, OperationType.LIST, NATIONAL_DELEGATE_COLLECTION);
          } catch {
            setNationalDelegatesError('Failed to load National Delegate entries.');
          }
        }
      )
    );

    return () => {
      unsubscribers.forEach((fn) => fn());
    };
  }, [authReady, userUid, userRole, userStatus]);

  // Automatic Encrypted PDF Audit Log Exporter
  useEffect(() => {
    if (
      unexportedLogCount >= settings.autoExportLogThreshold &&
      auditLogs.length > 0 &&
      !autoExportLockRef.current
    ) {
      autoExportLockRef.current = true;
      exportEncryptedAuditLogsPdf(auditLogs, pdfEncryptionPassword, 'automatic')
        .then(({ filename }) => {
          setUnexportedLogCount(0);
          showToast(`Auto-exported encrypted audit PDF: ${filename}`);
        })
        .catch(() => {
          // Non-fatal in background
        })
        .finally(() => {
          autoExportLockRef.current = false;
        });
    }
  }, [
    unexportedLogCount,
    settings.autoExportLogThreshold,
    auditLogs,
    pdfEncryptionPassword,
    showToast,
  ]);

  const viewerIds = useMemo(() => {
    const ids = usersList
      .filter((u) => u.role === 'super_admin' || u.role === 'coordinator')
      .map((u) => u.uid);
    if (firebaseUser?.uid && !ids.includes(firebaseUser.uid)) {
      ids.unshift(firebaseUser.uid);
    }
    return ids.slice(0, 10);
  }, [usersList, firebaseUser]);

  const handleAudit = useCallback(
    async (action: string, summary: string, category: AuditCategory = 'delegate') => {
      if (!firebaseUser || !userAccount) return;
      await recordAuditLog({
        actorUid: firebaseUser.uid,
        actorName: userAccount.displayName,
        actorRole: userAccount.role,
        action,
        category,
        summary,
        viewerIds,
      });
    },
    [firebaseUser, userAccount, viewerIds]
  );

  const requireBiometricCheck = useCallback(
    (actionLabel: string, onVerified: () => Promise<void>) => {
      if (!userAccount) return;
      if (!settings.requireBiometricForSensitive) {
        onVerified();
        return;
      }
      if (!userAccount.biometricEnrolled) {
        setBiometricModal({
          isOpen: true,
          mode: 'enroll',
          actionLabel: `Enroll biometrics to continue: ${actionLabel}`,
          canDismiss: true,
          onSuccessCallback: onVerified,
        });
      } else {
        setBiometricModal({
          isOpen: true,
          mode: 'verify',
          actionLabel,
          canDismiss: true,
          onSuccessCallback: onVerified,
        });
      }
    },
    [userAccount, settings.requireBiometricForSensitive]
  );

  const handleUpdateMergeSettings = useCallback((next: DelegateMergeSettings) => {
    setMergeSettings(next);
    saveDelegateMergeSettings(next);
  }, []);

  const handleOpenDelegatesMerge = useCallback(() => {
    setDelegatesSubTab('merge');
    setActiveTab('delegates');
  }, []);

  const handleOpenDelegatesPage = useCallback(() => {
    setDelegatesSubTab('roster');
    setActiveTab('delegates');
  }, []);

  const hiddenPdfIdSet = useMemo(() => new Set(hiddenPdfIds), [hiddenPdfIds]);

  const persistedNationalDelegateIds = useMemo(
    () => new Set(liveNationalDelegates.map((item) => item.id)),
    [liveNationalDelegates]
  );

  const nationalDelegates = useMemo(
    () =>
      mergeOfficialPdfWithFirestoreEntries(
        PDF_DELEGATE_ALLOCATION,
        liveNationalDelegates,
        hiddenPdfIdSet
      ),
    [liveNationalDelegates, hiddenPdfIdSet]
  );

  const handleHidePdfDelegate = useCallback((id: string) => {
    setHiddenPdfIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      saveHiddenPdfDelegateIds(next);
      return next;
    });
  }, []);

  const territoryHierarchy = useMemo(
    () => buildDelegateTerritoryHierarchy(nationalDelegates, territories),
    [nationalDelegates, territories]
  );

  const filteredNationalDelegates = useMemo(
    () =>
      nationalDelegates.filter((entry) =>
        matchesNationalDelegateFilter(entry, territoryFilter, territoryHierarchy)
      ),
    [nationalDelegates, territoryFilter, territoryHierarchy]
  );

  const nationalSummary = useMemo(
    () => summarizeNationalDelegates(nationalDelegates),
    [nationalDelegates]
  );

  const filteredNationalSummary = useMemo(
    () => summarizeNationalDelegates(filteredNationalDelegates),
    [filteredNationalDelegates]
  );

  const matchLookup = useMemo(
    () => createOfficialMatchLookup(delegates, mergeSettings),
    [delegates, mergeSettings]
  );

  // Territory-Filtered Views (reflecting full Delegate database hierarchy)
  const filteredDelegates = useMemo(
    () =>
      delegates.filter((d) =>
        matchesRecordTerritoryFilter(d, territoryFilter, territoryHierarchy, territories)
      ),
    [delegates, territoryFilter, territoryHierarchy, territories]
  );

  const filteredDonations = useMemo(
    () =>
      donations.filter((d) =>
        matchesRecordTerritoryFilter(d, territoryFilter, territoryHierarchy, territories)
      ),
    [donations, territoryFilter, territoryHierarchy, territories]
  );

  const scopeLabel = useMemo(() => {
    const names = [
      territoryFilter.regionId,
      territoryFilter.districtId,
      territoryFilter.constituentId,
      territoryFilter.sectionId,
      territoryFilter.zoneId,
    ]
      .filter(Boolean)
      .map((id) => resolveTerritoryFilterName(id, territoryHierarchy, territories))
      .filter(Boolean);
    return names.length > 0 ? names.join(' / ') : 'All Regions (National)';
  }, [territoryFilter, territoryHierarchy, territories]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    const normalizedUser = normalizeUsername(usernameInput);
    if (!isValidUsername(normalizedUser)) {
      setAuthError(
        'Username must be 3–32 characters using only letters, numbers, dots, underscores, or hyphens.'
      );
      return;
    }

    if (passwordInput.length < 6) {
      setAuthError('Password must be at least 6 characters long.');
      return;
    }

    if (authMode === 'register') {
      if (passwordInput !== confirmPasswordInput) {
        setAuthError('Password confirmation does not match.');
        return;
      }
      if (!displayNameInput.trim()) {
        setAuthError('Please enter your full name.');
        return;
      }
    }

    setAuthBusy(true);
    try {
      const authIdentifier = usernameToAuthIdentifier(normalizedUser);
      pendingUsernameRef.current = normalizedUser;

      if (authMode === 'register') {
        const cleanName = displayNameInput.trim().slice(0, 120);
        pendingDisplayNameRef.current = cleanName;
        const cred = await createUserWithEmailAndPassword(auth, authIdentifier, passwordInput);
        await updateProfile(cred.user, { displayName: cleanName });
      } else {
        await signInWithEmailAndPassword(auth, authIdentifier, passwordInput);
      }

      setPasswordInput('');
      setConfirmPasswordInput('');
    } catch (err) {
      pendingDisplayNameRef.current = '';
      pendingUsernameRef.current = '';
      setAuthError(mapAuthErrorMessage(err, authMode));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (auditLogs.length > 0 && unexportedLogCount > 0) {
      await exportEncryptedAuditLogsPdf(auditLogs, pdfEncryptionPassword, 'automatic').catch(
        () => {}
      );
      setUnexportedLogCount(0);
    }
    await signOut(auth);
  };

  const handleManualEncryptedLogExport = async () => {
    const { filename } = await exportEncryptedAuditLogsPdf(
      auditLogs,
      pdfEncryptionPassword,
      'manual'
    );
    setUnexportedLogCount(0);
    await handleAudit('ENCRYPTED_LOGS_EXPORTED', `Exported ${filename}`, 'export');
    showToast(`Downloaded encrypted audit PDF: ${filename}`);
  };

  if (!authReady || bootingProfile) {
    return (
      <div className="min-h-screen relative flex items-center justify-center p-6">
        <CampaignBackdrop variant="auth" />
        <div className="relative z-10 text-center space-y-3">
          <img
            src={LION_SEAL_SRC}
            alt="AK 28 Lion Crest"
            className="w-16 h-16 rounded-full mx-auto border-2 border-amber-400/70 object-cover"
          />
          <p className="font-display font-bold text-lg text-white">
            Initializing AK 28 Victory Command...
          </p>
        </div>
      </div>
    );
  }

  // Unauthenticated Sign-In Screen
  if (!firebaseUser || !userAccount) {
    return (
      <div className="min-h-screen relative flex items-center justify-center p-6">
        <CampaignBackdrop variant="auth" />

        <div className="relative z-10 max-w-lg w-full bg-[#06361b]/92 border border-emerald-600/50 rounded-2xl p-8 shadow-2xl backdrop-blur-md space-y-6">
          <div className="flex items-center gap-4">
            <img
              src={LION_SEAL_SRC}
              alt="AK 28 Movement Lion Seal"
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-full border-2 border-amber-400 object-cover shrink-0"
            />
            <div>
              <h1 className="font-display text-2xl font-extrabold text-white tracking-tight text-balance">
                AK 28 Movement
              </h1>
              <p className="text-xs font-semibold text-amber-300 tracking-wide">
                VICTORY MAPPING SYSTEM
              </p>
            </div>
          </div>

          <p className="text-sm text-emerald-100/85 leading-relaxed">
            Secure grassroots campaign command center spanning Region, District, Constituent,
            Ward, and Zone units with live geolocation, verified donation tracking, biometric
            authentication, and encrypted PDF audit archival.
          </p>

          <div className="flex items-center gap-1 p-1 bg-[#042411]/90 border border-emerald-700/60 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthError('');
              }}
              className={`flex-1 py-2 px-3 rounded-md text-xs font-bold transition-colors ${
                authMode === 'login'
                  ? 'bg-amber-400 text-[#052E16]'
                  : 'text-emerald-200 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('register');
                setAuthError('');
              }}
              className={`flex-1 py-2 px-3 rounded-md text-xs font-bold transition-colors ${
                authMode === 'register'
                  ? 'bg-amber-400 text-[#052E16]'
                  : 'text-emerald-200 hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>

          {authError && (
            <div className="p-3 rounded-lg bg-red-950/90 border border-red-700 text-xs text-red-200">
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="block text-xs font-semibold text-emerald-100 mb-1.5"
              >
                Username
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-emerald-300/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-username"
                  type="text"
                  required
                  autoComplete="username"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="e.g., commander_ak"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#042411]/90 border border-emerald-600/60 text-sm text-white placeholder:text-emerald-300/40 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>
            </div>

            {authMode === 'register' && (
              <div>
                <label
                  htmlFor="register-fullname"
                  className="block text-xs font-semibold text-emerald-100 mb-1.5"
                >
                  Full Name
                </label>
                <input
                  id="register-fullname"
                  type="text"
                  required
                  maxLength={120}
                  value={displayNameInput}
                  onChange={(e) => setDisplayNameInput(e.target.value)}
                  placeholder="Hon. Alusine Kamara"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#042411]/90 border border-emerald-600/60 text-sm text-white placeholder:text-emerald-300/40 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-emerald-100 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-emerald-300/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#042411]/90 border border-emerald-600/60 text-sm text-white placeholder:text-emerald-300/40 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-300/70 hover:text-amber-300"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {authMode === 'register' && (
              <div>
                <label
                  htmlFor="register-confirm-password"
                  className="block text-xs font-semibold text-emerald-100 mb-1.5"
                >
                  Confirm Password
                </label>
                <input
                  id="register-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#042411]/90 border border-emerald-600/60 text-sm text-white placeholder:text-emerald-300/40 focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full py-3.5 px-5 rounded-xl bg-amber-400 text-[#052E16] font-display font-bold text-sm hover:bg-amber-300 disabled:opacity-60 transition-colors flex items-center justify-center gap-2.5 shadow-lg whitespace-nowrap"
            >
              <Shield className="w-4 h-4" />
              {authBusy
                ? authMode === 'register'
                  ? 'Creating Account...'
                  : 'Signing In...'
                : authMode === 'register'
                ? 'Create Officer Account'
                : 'Sign In'}
            </button>
          </form>

          <div className="pt-3 border-t border-emerald-700/50 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-200/75">
            <span>Role-Based Access Control</span>
            <span aria-hidden="true">·</span>
            <span>WebAuthn Biometric Ready</span>
            <span aria-hidden="true">·</span>
            <span>Encrypted Audit PDFs</span>
          </div>
        </div>
      </div>
    );
  }

  // Suspended Account Guard
  if (userAccount.status === 'suspended') {
    return (
      <div className="min-h-screen relative flex items-center justify-center p-6">
        <CampaignBackdrop variant="auth" />
        <div className="relative z-10 max-w-md w-full bg-white text-slate-900 rounded-2xl p-8 space-y-4 shadow-2xl">
          <h2 className="font-display text-xl font-bold text-red-700">Account Suspended</h2>
          <p className="text-sm text-slate-600">
            Your campaign officer access has been suspended by the Super Admin. Contact campaign
            headquarters to restore permissions.
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const navItems: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'map', label: 'Victory Map', icon: MapIcon },
    { id: 'delegates', label: 'Delegates', icon: Users },
    { id: 'donations', label: 'Donations', icon: Wallet },
    ...(userAccount.role === 'super_admin'
      ? [{ id: 'admin' as NavTab, label: 'Super Admin', icon: Shield }]
      : []),
  ];

  return (
    <div className="min-h-screen relative flex flex-col">
      <CampaignBackdrop variant="workspace" />

      {/* Google Maps Demo Key Quota Banner (Required by Google Maps Platform Case A) */}
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Top Navigation Bar (Clean 3-Zone Contract) */}
      <header className="relative z-20 bg-[#042411]/90 border-b border-emerald-700/50 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 rounded-lg text-emerald-100 hover:bg-emerald-800/70"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <img
              src={LION_SEAL_SRC}
              alt="AK 28 Crest"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full border border-amber-400/70 object-cover shrink-0"
            />
            <span className="font-display font-bold text-base md:text-lg text-white whitespace-nowrap shrink-0">
              {settings.campaignName}
            </span>
          </div>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  activeTab === item.id
                    ? 'text-amber-300 border-amber-300'
                    : 'text-emerald-100/80 border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleManualEncryptedLogExport}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-amber-400 text-[#052E16] text-xs font-bold hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
            >
              <FileLock2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export Encrypted Logs</span>
              <span className="sm:hidden">Audit PDF</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Down Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden relative z-30 bg-[#052E16]/95 border-b border-emerald-700/60 px-4 py-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                  activeTab === item.id
                    ? 'bg-emerald-800 text-amber-300'
                    : 'text-emerald-100 hover:bg-emerald-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
          <div className="pt-2 mt-2 border-t border-emerald-800 flex items-center justify-between px-3 py-2">
            <button
              type="button"
              onClick={() => {
                setBiometricModal({
                  isOpen: true,
                  mode: userAccount.biometricEnrolled ? 'verify' : 'enroll',
                  actionLabel: userAccount.biometricEnrolled
                    ? 'Verify Biometric Credential'
                    : 'Enroll Biometric Security',
                  canDismiss: true,
                });
                setMobileMenuOpen(false);
              }}
              className="text-xs font-medium text-amber-300 flex items-center gap-1.5"
            >
              <Fingerprint className="w-4 h-4" />
              {userAccount.biometricEnrolled ? 'Biometric Verified' : 'Enroll Biometrics'}
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="text-xs font-medium text-emerald-200 flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      )}

      {/* Main Workspace Container */}
      <div className="relative z-10 flex-1 max-w-[1440px] w-full mx-auto px-4 md:px-6 py-6 flex gap-6 pb-24 lg:pb-14">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex flex-col justify-between w-60 shrink-0 bg-[#042411]/85 border border-emerald-700/50 rounded-2xl p-4 backdrop-blur-md h-fit sticky top-6">
          <div className="space-y-1">
            <div className="px-3 py-2 mb-2">
              <div className="text-xs font-semibold text-amber-300 truncate">
                {userAccount.displayName}
              </div>
              <div className="text-[11px] text-emerald-200/75 capitalize">
                {userAccount.role.replace('_', ' ')} ·{' '}
                {userAccount.biometricEnrolled ? 'Biometric Active' : 'Enroll Biometric'}
              </div>
            </div>

            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    activeTab === item.id
                      ? 'bg-emerald-800/90 text-amber-300'
                      : 'text-emerald-100/85 hover:bg-emerald-900/70 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-8 pt-4 border-t border-emerald-800/70 space-y-2">
            <button
              type="button"
              onClick={() =>
                setBiometricModal({
                  isOpen: true,
                  mode: userAccount.biometricEnrolled ? 'verify' : 'enroll',
                  actionLabel: userAccount.biometricEnrolled
                    ? 'Verify Biometric Identity'
                    : 'Enroll Device Biometrics / Passkey',
                  canDismiss: true,
                })
              }
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg bg-emerald-900/70 hover:bg-emerald-800 text-xs font-semibold text-emerald-100 transition-colors"
            >
              <Fingerprint className="w-4 h-4 text-amber-300 shrink-0" />
              <span className="truncate">
                {userAccount.biometricEnrolled ? 'Biometrics Enrolled' : 'Setup Biometrics'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-emerald-200/80 hover:bg-emerald-900/60 hover:text-white transition-colors"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Main Viewport */}
        <main className="flex-1 min-w-0 space-y-6">
          {activeTab !== 'admin' && activeTab !== 'delegates' && (
            <TerritoryCascadeFilter
              territories={territories}
              nationalDelegates={nationalDelegates}
              hierarchy={territoryHierarchy}
              filter={territoryFilter}
              onChange={setTerritoryFilter}
              compact
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsDashboard
              delegates={filteredDelegates}
              nationalDelegates={filteredNationalDelegates}
              nationalSummary={filteredNationalSummary}
              nationalDelegatesLoading={false}
              donations={filteredDonations}
              territories={territories}
              hierarchy={territoryHierarchy}
              checkIns={checkIns}
              settings={settings}
              filter={territoryFilter}
              matchLookup={matchLookup}
              showVerifiedBadges={mergeSettings.showVerifiedBadges}
              onOpenDelegates={handleOpenDelegatesPage}
              onOpenDelegatesMerge={handleOpenDelegatesMerge}
              onExportPdf={() =>
                exportDelegatesPdf(
                  filteredDelegates,
                  scopeLabel,
                  matchLookup,
                  filteredNationalDelegates
                )
              }
              onExportExcel={() =>
                exportCampaignExcel({
                  delegates: filteredDelegates,
                  nationalDelegates: filteredNationalDelegates,
                  donations: filteredDonations,
                  territories,
                  auditLogs,
                  settings,
                  scopeLabel,
                  matchLookup,
                })
              }
            />
          )}

          {activeTab === 'map' && (
            <VictoryMapView
              delegates={filteredDelegates}
              nationalDelegatesCount={filteredNationalSummary.total}
              territories={territories}
              checkIns={checkIns}
              mapsQuotaExceeded={mapsQuotaExceeded}
              matchLookup={matchLookup}
              showVerifiedBadges={mergeSettings.showVerifiedBadges}
              onOpenDelegatesMerge={handleOpenDelegatesMerge}
              onCheckIn={async (params) => {
                const del = delegates.find((d) => d.id === params.delegateId);
                if (!del) return;
                await recordGpsCheckIn({
                  delegateId: del.id,
                  delegateName: del.fullName,
                  territoryPath: del.territoryPath,
                  lat: params.lat,
                  lng: params.lng,
                  accuracyMeters: params.accuracyMeters,
                  activityNote: params.activityNote,
                  ownerId: firebaseUser.uid,
                  viewerIds,
                });
                await handleAudit(
                  'GPS_CHECKIN_LOGGED',
                  `${del.fullName} checked in at ${params.lat.toFixed(4)}, ${params.lng.toFixed(4)}.`,
                  'geolocation'
                );
              }}
            />
          )}

          {activeTab === 'delegates' && (
            <DelegatesManager
              delegates={filteredDelegates}
              allDelegates={delegates}
              committeeEntries={nationalDelegates}
              committeeLoading={false}
              committeeSyncing={nationalDelegatesLoading}
              committeeLoadError={nationalDelegatesError}
              persistedEntryIds={persistedNationalDelegateIds}
              onHidePdfEntry={handleHidePdfDelegate}
              territories={territories}
              currentUserUid={firebaseUser.uid}
              currentUserRole={userAccount.role}
              viewerIds={viewerIds}
              mergeSettings={mergeSettings}
              onUpdateMergeSettings={handleUpdateMergeSettings}
              subTab={delegatesSubTab}
              onChangeSubTab={setDelegatesSubTab}
              onAudit={(action, summary) => handleAudit(action, summary, 'delegate')}
              onExportPdf={(enriched) =>
                exportDelegatesPdf(enriched, scopeLabel, matchLookup, nationalDelegates)
              }
              onExportExcel={(enriched) =>
                exportCampaignExcel({
                  delegates: enriched,
                  nationalDelegates,
                  donations: filteredDonations,
                  territories,
                  auditLogs,
                  settings,
                  scopeLabel,
                  matchLookup,
                })
              }
            />
          )}

          {activeTab === 'donations' && (
            <DonationsTracker
              donations={filteredDonations}
              delegates={delegates}
              nationalDelegates={nationalDelegates}
              territories={territories}
              settings={settings}
              currentUserUid={firebaseUser.uid}
              currentUserName={userAccount.displayName}
              currentUserRole={userAccount.role}
              viewerIds={viewerIds}
              matchLookup={matchLookup}
              showVerifiedBadges={mergeSettings.showVerifiedBadges}
              requireBiometricCheck={requireBiometricCheck}
              onAudit={(action, summary) => handleAudit(action, summary, 'donation')}
              onExportPdf={() =>
                exportDonationsPdf(filteredDonations, scopeLabel, settings.defaultCurrency)
              }
              onExportExcel={() =>
                exportCampaignExcel({
                  delegates: filteredDelegates,
                  nationalDelegates,
                  donations: filteredDonations,
                  territories,
                  auditLogs,
                  settings,
                  scopeLabel,
                  matchLookup,
                })
              }
            />
          )}

          {activeTab === 'admin' && userAccount.role === 'super_admin' && (
            <SuperAdminConsole
              users={usersList}
              delegates={delegates}
              nationalDelegates={nationalDelegates}
              nationalSummary={nationalSummary}
              territories={territories}
              hierarchy={territoryHierarchy}
              auditLogs={auditLogs}
              settings={settings}
              currentUserUid={firebaseUser.uid}
              unexportedLogCount={unexportedLogCount}
              pdfEncryptionPassword={pdfEncryptionPassword}
              matchLookup={matchLookup}
              mergeSettings={mergeSettings}
              onUpdateMergeSettings={handleUpdateMergeSettings}
              onOpenDelegatesMerge={handleOpenDelegatesMerge}
              onChangePdfEncryptionPassword={setPdfEncryptionPassword}
              onManualEncryptedLogExport={handleManualEncryptedLogExport}
              requireBiometricCheck={requireBiometricCheck}
              onAudit={(action, summary, cat) => handleAudit(action, summary, cat || 'settings')}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Thumb Navigation (<= 15% sticky cap) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#042411]/95 border-t border-emerald-700/60 backdrop-blur-md flex items-center justify-around px-2 py-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-2 rounded-lg min-w-[56px] ${
                active ? 'text-amber-300' : 'text-emerald-200/75'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] font-medium whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-16 lg:bottom-6 right-4 z-50 bg-[#042411] text-amber-200 border border-amber-400/60 px-4 py-3 rounded-xl shadow-2xl text-xs font-medium max-w-sm">
          {toastMsg}
        </div>
      )}

      {/* Biometric Verification / Enrollment Modal */}
      <BiometricGateModal
        isOpen={biometricModal.isOpen}
        mode={biometricModal.mode}
        actionLabel={biometricModal.actionLabel}
        userAccount={userAccount}
        username={userAccount.username || authIdentifierToUsername(firebaseUser.email) || userAccount.displayName}
        canDismiss={biometricModal.canDismiss}
        onCancel={() =>
          setBiometricModal((prev) => ({ ...prev, isOpen: false, onSuccessCallback: undefined }))
        }
        onSuccess={async (updatedCredential) => {
          if (updatedCredential && firebaseUser) {
            await updateDoc(doc(db, 'users', firebaseUser.uid), {
              biometricEnrolled: true,
              biometricType: updatedCredential.biometricType,
              biometricCredentialId: updatedCredential.biometricCredentialId,
              updatedAt: serverTimestamp(),
            });
            setUserAccount((prev) =>
              prev
                ? {
                    ...prev,
                    biometricEnrolled: true,
                    biometricType: updatedCredential.biometricType,
                    biometricCredentialId: updatedCredential.biometricCredentialId,
                  }
                : null
            );
            await handleAudit(
              'BIOMETRIC_ENROLLED',
              `Enrolled ${updatedCredential.biometricType} authentication credential.`,
              'biometric'
            );
            showToast('Biometric credential enrolled successfully.');
          } else {
            await handleAudit(
              'BIOMETRIC_VERIFIED',
              `Biometric check passed for: ${biometricModal.actionLabel}`,
              'biometric'
            );
          }

          const cb = biometricModal.onSuccessCallback;
          setBiometricModal((prev) => ({
            ...prev,
            isOpen: false,
            onSuccessCallback: undefined,
          }));
          if (cb) {
            await cb();
          }
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CampaignAppShell />
    </ErrorBoundary>
  );
}
