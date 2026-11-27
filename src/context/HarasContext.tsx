import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  serverTimestamp,
  stripUndefined,
  testConnection,
} from '../lib/firebase';
import { createSeedBundle } from '../data/seedData';
import {
  addDaysToIsoDate,
  getBrowserNotificationPermission,
  sendBrowserNotification,
  todayLocalIso,
} from '../utils/browserNotifications';
import type {
  DocumentRecord,
  FinancialTransaction,
  Haras,
  HarasMember,
  HealthRecord,
  HealthReminder,
  Horse,
  InventoryItem,
  MemberRole,
  NutritionPlan,
  ReproductionRecord,
  TrainingEvent,
} from '../types';

interface HarasContextValue {
  user: User | null;
  authReady: boolean;
  isDemoMode: boolean;
  needsEmailVerification: boolean;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  harasList: Haras[];
  activeHaras: Haras;
  setActiveHarasId: (id: string) => void;
  members: HarasMember[];
  horses: Horse[];
  reproduction: ReproductionRecord[];
  health: HealthRecord[];
  healthReminders: HealthReminder[];
  documents: DocumentRecord[];
  nutrition: NutritionPlan[];
  inventory: InventoryItem[];
  training: TrainingEvent[];
  finance: FinancialTransaction[];
  loadingData: boolean;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, pass: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, pass: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshAuthUser: () => Promise<boolean>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  createHaras: (data: { name: string; cnpjCpf?: string; location?: string; fixedCostPerHorse: number }) => Promise<void>;
  updateHaras: (data: Partial<Haras>) => Promise<void>;
  addMember: (data: { displayName: string; email: string; role: MemberRole }) => Promise<void>;
  updateMemberRole: (memberId: string, role: MemberRole) => Promise<void>;
  removeMember: (memberId: string) => Promise<void>;
  saveHorse: (horse: Omit<Horse, 'id' | 'harasId' | 'ownerId' | 'sharedWithUids'> & { id?: string }) => Promise<string>;
  deleteHorse: (id: string) => Promise<void>;
  saveReproduction: (rec: Omit<ReproductionRecord, 'id' | 'harasId' | 'ownerId' | 'sharedWithUids'> & { id?: string }) => Promise<void>;
  deleteReproduction: (id: string) => Promise<void>;
  saveHealth: (rec: Omit<HealthRecord, 'id' | 'harasId' | 'ownerId' | 'sharedWithUids'> & { id?: string }) => Promise<void>;
  deleteHealth: (id: string) => Promise<void>;
  saveHealthReminder: (rec: Omit<HealthReminder, 'id' | 'harasId' | 'ownerId' | 'sharedWithUids'> & { id?: string }) => Promise<void>;
  deleteHealthReminder: (id: string) => Promise<void>;
  saveDocument: (rec: Omit<DocumentRecord, 'id' | 'harasId' | 'ownerId' | 'sharedWithUids'> & { id?: string }) => Promise<void>;
  deleteDocument: (id: string) => Promise<void>;
  saveNutrition: (rec: Omit<NutritionPlan, 'id' | 'harasId' | 'ownerId' | 'sharedWithUids'> & { id?: string }) => Promise<void>;
  deleteNutrition: (id: string) => Promise<void>;
  saveInventory: (rec: Omit<InventoryItem, 'id' | 'harasId' | 'ownerId' | 'sharedWithUids'> & { id?: string }) => Promise<void>;
  deleteInventory: (id: string) => Promise<void>;
  saveTraining: (rec: Omit<TrainingEvent, 'id' | 'harasId' | 'ownerId' | 'sharedWithUids'> & { id?: string }) => Promise<void>;
  deleteTraining: (id: string) => Promise<void>;
  saveFinance: (rec: Omit<FinancialTransaction, 'id' | 'harasId' | 'ownerId' | 'sharedWithUids'> & { id?: string }) => Promise<void>;
  deleteFinance: (id: string) => Promise<void>;
  resetDemoData: () => void;
  toastMessage: string | null;
  notify: (msg: string) => void;
  uiMode: 'simple' | 'complete';
  setUiMode: (mode: 'simple' | 'complete') => void;
  onboardingOpen: boolean;
  setOnboardingOpen: (open: boolean) => void;
  completeOnboarding: (prefs: { harasName?: string; uiMode: 'simple' | 'complete' }) => Promise<void>;
  pendingSyncCount: number;
  syncingOffline: boolean;
}

const HarasContext = createContext<HarasContextValue | null>(null);

const DEMO_STORAGE_KEY = 'equigestor_demo_bundle_v1';
const THEME_STORAGE_KEY = 'equigestor_theme';
const UI_MODE_STORAGE_KEY = 'equigestor_ui_mode';
const ONBOARDING_STORAGE_KEY = 'equigestor_onboarding_done';
const OFFLINE_QUEUE_KEY = 'equigestor_offline_queue_v1';

interface OfflineQueuedOp {
  opId: string;
  op: 'set' | 'update' | 'delete';
  harasId: string;
  ownerId: string;
  sharedWithUids: string[];
  subName: string;
  docId: string;
  fields?: Record<string, unknown>;
}

function readOfflineQueue(): OfflineQueuedOp[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeOfflineQueue(queue: OfflineQueuedOp[]): void {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // ignore quota errors
  }
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export const HarasProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    return localStorage.getItem('equigestor_demo_active') === '1';
  });
  const [loadingData, setLoadingData] = useState(false);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  });
  const themeRef = React.useRef(theme);
  themeRef.current = theme;

  const [, setAuthTick] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = React.useRef<number | null>(null);

  const [uiMode, setUiModeState] = useState<'simple' | 'complete'>(() => {
    const saved = localStorage.getItem(UI_MODE_STORAGE_KEY);
    return saved === 'simple' ? 'simple' : 'complete';
  });
  const setUiMode = useCallback((mode: 'simple' | 'complete') => {
    setUiModeState(mode);
    localStorage.setItem(UI_MODE_STORAGE_KEY, mode);
  }, []);

  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(() => {
    return localStorage.getItem(ONBOARDING_STORAGE_KEY) !== '1';
  });

  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedOp[]>(() => readOfflineQueue());
  const [syncingOffline, setSyncingOffline] = useState(false);

  const notify = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3200);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Load initial seed state
  const loadDemoBundle = useCallback(() => {
    try {
      const cached = localStorage.getItem(DEMO_STORAGE_KEY);
      if (cached) {
        return JSON.parse(cached) as ReturnType<typeof createSeedBundle>;
      }
    } catch {
      // fallback to fresh seed
    }
    return createSeedBundle();
  }, []);

  const initialBundle = loadDemoBundle();

  const [harasList, setHarasList] = useState<Haras[]>([initialBundle.haras]);
  const [activeHarasId, setActiveHarasId] = useState<string>(initialBundle.haras.id);
  const [cloudHarasLoaded, setCloudHarasLoaded] = useState(false);
  const [members, setMembers] = useState<HarasMember[]>(initialBundle.members);
  const [horses, setHorses] = useState<Horse[]>(initialBundle.horses);
  const [reproduction, setReproduction] = useState<ReproductionRecord[]>(initialBundle.reproduction);
  const [health, setHealth] = useState<HealthRecord[]>(initialBundle.health);
  const [healthReminders, setHealthReminders] = useState<HealthReminder[]>(
    () => initialBundle.healthReminders || createSeedBundle().healthReminders
  );
  const [documents, setDocuments] = useState<DocumentRecord[]>(initialBundle.documents);
  const [nutrition, setNutrition] = useState<NutritionPlan[]>(initialBundle.nutrition);
  const [inventory, setInventory] = useState<InventoryItem[]>(initialBundle.inventory);
  const [training, setTraining] = useState<TrainingEvent[]>(initialBundle.training);
  const [finance, setFinance] = useState<FinancialTransaction[]>(initialBundle.finance);

  const activeHaras = harasList.find((h) => h.id === activeHarasId) || harasList[0] || initialBundle.haras;

  // Persist demo changes to localStorage
  useEffect(() => {
    if (isDemoMode || !user) {
      const payload = {
        haras: activeHaras,
        members,
        horses,
        reproduction,
        health,
        healthReminders,
        documents,
        nutrition,
        inventory,
        training,
        finance,
      };
      try {
        localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // ignore storage quota errors
      }
    }
  }, [isDemoMode, user, activeHaras, members, horses, reproduction, health, healthReminders, documents, nutrition, inventory, training, finance]);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setCloudHarasLoaded(false);
      if (firebaseUser) {
        setIsDemoMode(false);
        localStorage.removeItem('equigestor_demo_active');
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const needsEmailVerification = Boolean(user && !user.emailVerified);
  const isAuthenticatedCloud = Boolean(user && user.emailVerified && !isDemoMode);

  // Seed user's first Haras in Firestore if none exists (and heal partial subcollection seed if needed)
  const seedUserHarasInFirestore = useCallback(async (u: User) => {
    const cleanUid = u.uid.replace(/[^a-zA-Z0-9_-]/g, '') || 'user';
    const defaultHarasId = `haras_${cleanUid.slice(0, 12)}`;

    const userRef = doc(db, 'users', u.uid);
    try {
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        await setDoc(userRef, {
          uid: u.uid,
          displayName: (u.displayName || 'Proprietário').slice(0, 100),
          email: (u.email || 'user@haras.com').slice(0, 160),
          photoUrl: (u.photoURL || '').slice(0, 500),
          activeHarasId: defaultHarasId,
          theme: themeRef.current,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${u.uid}`);
    }

    let existingHarasId: string | null = null;
    let existingOwnerId: string | null = null;
    try {
      const existingHarasQuery = query(
        collection(db, 'haras'),
        where('memberUids', 'array-contains', u.uid)
      );
      const existingSnap = await getDocs(existingHarasQuery);
      if (!existingSnap.empty) {
        const firstDoc = existingSnap.docs[0];
        existingHarasId = firstDoc.id;
        existingOwnerId = String(firstDoc.data().ownerId || '');
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'haras');
    }

    const targetHarasId = existingHarasId || defaultHarasId;
    const bundle = createSeedBundle(
      targetHarasId,
      u.uid,
      u.email || 'proprietario@haras.com.br',
      u.displayName || 'Proprietário do Haras'
    );

    if (existingHarasId) {
      // Heal partial seed only if owner has 0 member docs yet (owner cannot remove self)
      if (existingOwnerId === u.uid) {
        try {
          const membersCheck = await getDocs(
            query(collection(db, 'haras', existingHarasId, 'members'), where('ownerId', '==', u.uid))
          );
          if (!membersCheck.empty) {
            return;
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.LIST, `haras/${existingHarasId}/members`);
        }
      } else {
        return;
      }
    } else {
      // 1. Commit parent Haras document FIRST so subcollection security rules (exists/get) succeed
      const harasRef = doc(db, 'haras', targetHarasId);
      try {
        const { id: _hid, ...harasFields } = bundle.haras;
        await setDoc(harasRef, {
          ...stripUndefined(harasFields),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `haras/${targetHarasId}`);
      }
    }

    // 2. Now commit all subcollection seed records in a batch
    try {
      const batch = writeBatch(db);
      const addSubItems = <T extends { id: string }>(subName: string, items: T[]) => {
        for (const item of items) {
          const { id, ...fields } = item;
          batch.set(doc(db, 'haras', targetHarasId, subName, id), {
            ...stripUndefined(fields as Record<string, unknown>),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      };

      addSubItems('members', bundle.members.slice(0, 1));
      addSubItems('horses', bundle.horses);
      addSubItems('reproduction', bundle.reproduction);
      addSubItems('health', bundle.health);
      addSubItems('health_reminders', bundle.healthReminders);
      addSubItems('documents', bundle.documents);
      addSubItems('nutrition', bundle.nutrition);
      addSubItems('inventory', bundle.inventory);
      addSubItems('training', bundle.training);
      addSubItems('finance', bundle.finance);

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `haras/${targetHarasId}/seed_batch`);
    }
  }, []);

  // Listen to user's Haras list when authenticated & verified
  useEffect(() => {
    if (!isAuthenticatedCloud || !user) return;
    setLoadingData(true);
    setCloudHarasLoaded(false);

    let unsubHaras: (() => void) | undefined;
    let cancelled = false;

    seedUserHarasInFirestore(user)
      .then(() => {
        if (cancelled) return;
        const qHaras = query(
          collection(db, 'haras'),
          where('memberUids', 'array-contains', user.uid)
        );
        unsubHaras = onSnapshot(
          qHaras,
          (snapshot) => {
            const list: Haras[] = snapshot.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<Haras, 'id'>),
            }));
            if (list.length > 0) {
              setHarasList(list);
              setActiveHarasId((curr) => (list.some((h) => h.id === curr) ? curr : list[0].id));
              setCloudHarasLoaded(true);
            }
            setLoadingData(false);
          },
          (error) => {
            setLoadingData(false);
            handleFirestoreError(error, OperationType.LIST, 'haras');
          }
        );
      })
      .catch(() => {
        setLoadingData(false);
      });

    return () => {
      cancelled = true;
      if (unsubHaras) unsubHaras();
    };
  }, [isAuthenticatedCloud, user, seedUserHarasInFirestore]);

  const memberUidsKey = (activeHaras?.memberUids || []).join(',');

  // Attach real-time listeners to activeHaras subcollections ONLY after cloud Haras is loaded
  useEffect(() => {
    if (!isAuthenticatedCloud || !user || !cloudHarasLoaded || !activeHaras?.id) return;
    const isAuthorizedHaras =
      activeHaras.ownerId === user.uid ||
      (Array.isArray(activeHaras.memberUids) && activeHaras.memberUids.includes(user.uid));
    if (!isAuthorizedHaras) return;

    const hId = activeHaras.id;

    const subscribeSub = <T extends { id: string }>(
      subName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      isMembersCollection = false
    ) => {
      const path = `haras/${hId}/${subName}`;
      const qSub = isMembersCollection
        ? activeHaras.ownerId === user.uid
          ? query(collection(db, 'haras', hId, subName), where('ownerId', '==', activeHaras.ownerId))
          : query(collection(db, 'haras', hId, subName), where('uid', '==', user.uid))
        : query(
            collection(db, 'haras', hId, subName),
            where('sharedWithUids', 'array-contains', user.uid)
          );
      return onSnapshot(
        qSub,
        (snap) => {
          setter(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<T, 'id'>),
            })) as T[]
          );
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, path);
        }
      );
    };

    const unsubs = [
      subscribeSub<HarasMember>('members', setMembers, true),
      subscribeSub<Horse>('horses', setHorses),
      subscribeSub<ReproductionRecord>('reproduction', setReproduction),
      subscribeSub<HealthRecord>('health', setHealth),
      subscribeSub<HealthReminder>('health_reminders', setHealthReminders),
      subscribeSub<DocumentRecord>('documents', setDocuments),
      subscribeSub<NutritionPlan>('nutrition', setNutrition),
      subscribeSub<InventoryItem>('inventory', setInventory),
      subscribeSub<TrainingEvent>('training', setTraining),
      subscribeSub<FinancialTransaction>('finance', setFinance),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [isAuthenticatedCloud, user, cloudHarasLoaded, activeHaras?.id, activeHaras?.ownerId, memberUidsKey]);

  const enterDemoMode = useCallback(() => {
    localStorage.setItem('equigestor_demo_active', '1');
    setIsDemoMode(true);
  }, []);

  const exitDemoMode = useCallback(() => {
    localStorage.removeItem('equigestor_demo_active');
    setIsDemoMode(false);
  }, []);

  const loginWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const loginWithEmail = useCallback(async (email: string, pass: string) => {
    await signInWithEmailAndPassword(auth, email, pass);
  }, []);

  const registerWithEmail = useCallback(async (name: string, email: string, pass: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    if (name.trim()) {
      await updateProfile(cred.user, { displayName: name.trim() });
    }
    await sendEmailVerification(cred.user);
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  }, []);

  const refreshAuthUser = useCallback(async () => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    setUser(auth.currentUser);
    setAuthTick((t) => t + 1);
    return auth.currentUser.emailVerified;
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  }, []);

  const logout = useCallback(async () => {
    localStorage.removeItem('equigestor_demo_active');
    setIsDemoMode(false);
    await signOut(auth);
  }, []);

  // Generic subcollection saver
  const saveSubDoc = useCallback(
    async <T extends { id: string; harasId: string; ownerId: string; sharedWithUids: string[] }>(
      subName: string,
      prefix: string,
      payload: Omit<T, 'id' | 'harasId' | 'ownerId' | 'sharedWithUids'> & { id?: string },
      localSetter: React.Dispatch<React.SetStateAction<T[]>>
    ): Promise<string> => {
      const { id, ...rest } = payload;
      const docId = id || makeId(prefix);
      const sharedWithUids = Array.from(
        new Set([activeHaras.ownerId, ...(activeHaras.memberUids || [])].filter(Boolean))
      ).slice(0, 25);

      const fullLocal = {
        ...rest,
        id: docId,
        harasId: activeHaras.id,
        ownerId: activeHaras.ownerId,
        sharedWithUids,
      } as T;

      if (!isAuthenticatedCloud) {
        localSetter((prev) =>
          id ? prev.map((item) => (item.id === id ? fullLocal : item)) : [fullLocal, ...prev]
        );
        return docId;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        localSetter((prev) =>
          id ? prev.map((item) => (item.id === id ? fullLocal : item)) : [fullLocal, ...prev]
        );
        const {
          harasId: _h,
          ownerId: _o,
          sharedWithUids: _s,
          createdAt: _c,
          updatedAt: _u,
          ...cleanFields
        } = rest as Record<string, unknown>;
        const queued: OfflineQueuedOp = {
          opId: makeId('sync'),
          op: id ? 'update' : 'set',
          harasId: activeHaras.id,
          ownerId: activeHaras.ownerId,
          sharedWithUids,
          subName,
          docId,
          fields: stripUndefined(cleanFields),
        };
        setOfflineQueue((prev) => {
          const next = [...prev, queued];
          writeOfflineQueue(next);
          return next;
        });
        notify('Salvo offline no aparelho. Sincronizará ao reconectar.');
        return docId;
      }

      const path = `haras/${activeHaras.id}/${subName}/${docId}`;
      try {
        const ref = doc(db, 'haras', activeHaras.id, subName, docId);
        if (id) {
          const {
            harasId: _h,
            ownerId: _o,
            sharedWithUids: _s,
            createdAt: _c,
            updatedAt: _u,
            ...mutableFields
          } = rest as Record<string, unknown>;
          await updateDoc(ref, {
            ...stripUndefined(mutableFields),
            updatedAt: serverTimestamp(),
          });
        } else {
          const {
            harasId: _h,
            ownerId: _o,
            sharedWithUids: _s,
            createdAt: _c,
            updatedAt: _u,
            ...cleanFields
          } = rest as Record<string, unknown>;
          await setDoc(ref, {
            ...stripUndefined(cleanFields),
            harasId: activeHaras.id,
            ownerId: activeHaras.ownerId,
            sharedWithUids,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        return docId;
      } catch (error) {
        handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [activeHaras, isAuthenticatedCloud, notify]
  );

  const deleteSubDoc = useCallback(
    async <T extends { id: string }>(
      subName: string,
      id: string,
      localSetter: React.Dispatch<React.SetStateAction<T[]>>
    ) => {
      if (!isAuthenticatedCloud) {
        localSetter((prev) => prev.filter((item) => item.id !== id));
        return;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        localSetter((prev) => prev.filter((item) => item.id !== id));
        const queued: OfflineQueuedOp = {
          opId: makeId('sync'),
          op: 'delete',
          harasId: activeHaras.id,
          ownerId: activeHaras.ownerId,
          sharedWithUids: [],
          subName,
          docId: id,
        };
        setOfflineQueue((prev) => {
          const next = [...prev, queued];
          writeOfflineQueue(next);
          return next;
        });
        notify('Exclusão salva offline. Sincronizará ao reconectar.');
        return;
      }
      const path = `haras/${activeHaras.id}/${subName}/${id}`;
      try {
        await deleteDoc(doc(db, 'haras', activeHaras.id, subName, id));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [activeHaras.id, activeHaras.ownerId, isAuthenticatedCloud, notify]
  );

  const createHaras = useCallback(
    async (data: { name: string; cnpjCpf?: string; location?: string; fixedCostPerHorse: number }) => {
      const newId = makeId('haras');
      const ownerUid = user?.uid || 'demo_owner';
      const newHaras: Haras = {
        id: newId,
        name: data.name.trim(),
        cnpjCpf: data.cnpjCpf?.trim() || '',
        location: data.location?.trim() || '',
        fixedCostPerHorse: data.fixedCostPerHorse,
        ownerId: ownerUid,
        memberUids: [ownerUid],
      };

      if (!isAuthenticatedCloud) {
        setHarasList((prev) => [...prev, newHaras]);
        setActiveHarasId(newId);
        return;
      }

      try {
        const { id: _id, ...fields } = newHaras;
        await setDoc(doc(db, 'haras', newId), {
          ...stripUndefined(fields),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setActiveHarasId(newId);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `haras/${newId}`);
      }
    },
    [user?.uid, isAuthenticatedCloud]
  );

  const updateHaras = useCallback(
    async (data: Partial<Haras>) => {
      const { id: _id, ownerId: _o, memberUids: _m, ...allowed } = data;
      if (!isAuthenticatedCloud) {
        setHarasList((prev) =>
          prev.map((h) => (h.id === activeHaras.id ? { ...h, ...allowed } : h))
        );
        return;
      }
      try {
        await updateDoc(doc(db, 'haras', activeHaras.id), {
          ...stripUndefined(allowed as Record<string, unknown>),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `haras/${activeHaras.id}`);
      }
    },
    [activeHaras.id, isAuthenticatedCloud]
  );

  const addMember = useCallback(
    async (data: { displayName: string; email: string; role: MemberRole }) => {
      const mId = makeId('mem');
      const member: HarasMember = {
        id: mId,
        uid: mId,
        harasId: activeHaras.id,
        ownerId: activeHaras.ownerId,
        displayName: data.displayName.trim(),
        email: data.email.trim(),
        role: data.role,
        status: 'invited',
      };
      if (!isAuthenticatedCloud) {
        setMembers((prev) => [...prev, member]);
        return;
      }
      try {
        const { id: _id, ...fields } = member;
        await setDoc(doc(db, 'haras', activeHaras.id, 'members', mId), {
          ...fields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `haras/${activeHaras.id}/members/${mId}`);
      }
    },
    [activeHaras.id, activeHaras.ownerId, isAuthenticatedCloud]
  );

  const updateMemberRole = useCallback(
    async (memberId: string, role: MemberRole) => {
      if (!isAuthenticatedCloud) {
        setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, role } : m)));
        return;
      }
      try {
        await updateDoc(doc(db, 'haras', activeHaras.id, 'members', memberId), {
          role,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `haras/${activeHaras.id}/members/${memberId}`);
      }
    },
    [activeHaras.id, isAuthenticatedCloud]
  );

  const removeMember = useCallback(
    async (memberId: string) => {
      if (!isAuthenticatedCloud) {
        setMembers((prev) => prev.filter((m) => m.id !== memberId));
        return;
      }
      try {
        await deleteDoc(doc(db, 'haras', activeHaras.id, 'members', memberId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `haras/${activeHaras.id}/members/${memberId}`);
      }
    },
    [activeHaras.id, isAuthenticatedCloud]
  );

  const resetDemoData = useCallback(() => {
    const fresh = createSeedBundle();
    localStorage.removeItem(DEMO_STORAGE_KEY);
    setHarasList([fresh.haras]);
    setActiveHarasId(fresh.haras.id);
    setMembers(fresh.members);
    setHorses(fresh.horses);
    setReproduction(fresh.reproduction);
    setHealth(fresh.health);
    setHealthReminders(fresh.healthReminders);
    setDocuments(fresh.documents);
    setNutrition(fresh.nutrition);
    setInventory(fresh.inventory);
    setTraining(fresh.training);
    setFinance(fresh.finance);
  }, []);

  const saveHealthReminder = useCallback(
    async (
      p: Omit<HealthReminder, 'id' | 'harasId' | 'ownerId' | 'sharedWithUids'> & { id?: string }
    ) => {
      await saveSubDoc<HealthReminder>('health_reminders', 'rem', p, setHealthReminders);
    },
    [saveSubDoc]
  );

  const deleteHealthReminder = useCallback(
    (id: string) => deleteSubDoc('health_reminders', id, setHealthReminders),
    [deleteSubDoc]
  );

  // Automatic Browser Notification scheduler for due recurring health reminders
  const triggeredRemindersRef = React.useRef<Set<string>>(new Set());
  useEffect(() => {
    const canRun = isDemoMode || isAuthenticatedCloud;
    if (!canRun || healthReminders.length === 0) return;

    const checkDueReminders = async () => {
      if (getBrowserNotificationPermission() !== 'granted') return;

      const todayIso = todayLocalIso();
      const now = new Date();
      const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

      for (const rem of healthReminders) {
        if (!rem.active) continue;
        const alreadyNotifiedToday = rem.lastNotifiedAt?.slice(0, 10) === todayIso;
        const sessionKey = `${rem.id}_${todayIso}`;
        if (alreadyNotifiedToday || triggeredRemindersRef.current.has(sessionKey)) continue;

        const isPastDate = rem.nextTriggerDate < todayIso;
        const isTodayAndTimeReached = rem.nextTriggerDate === todayIso && nowHHMM >= (rem.notifyTime || '08:00');
        if (!isPastDate && !isTodayAndTimeReached) continue;

        triggeredRemindersRef.current.add(sessionKey);
        const sent = await sendBrowserNotification(
          `Lembrete Sanitário: ${rem.title}`,
          `${rem.horseName} · ${rem.category} (${rem.frequencyLabel})`,
          `equigestor_health_${rem.id}`
        );

        if (sent) {
          const nextDate = addDaysToIsoDate(todayIso, rem.frequencyDays);
          await saveHealthReminder({
            ...rem,
            nextTriggerDate: nextDate,
            lastNotifiedAt: new Date().toISOString(),
          });
          notify(`Notificação enviada: ${rem.title}`);
        }
      }
    };

    void checkDueReminders();
    const timerId = window.setInterval(() => {
      void checkDueReminders();
    }, 30000);

    return () => window.clearInterval(timerId);
  }, [isDemoMode, isAuthenticatedCloud, healthReminders, saveHealthReminder, notify]);

  // Flush queued offline mutations automatically when connection returns
  useEffect(() => {
    if (!isAuthenticatedCloud || !cloudHarasLoaded) return;

    const flushOfflineQueue = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const currentQueue = readOfflineQueue();
      if (currentQueue.length === 0) return;

      setSyncingOffline(true);
      const remaining: OfflineQueuedOp[] = [];
      let syncedCount = 0;

      for (const item of currentQueue) {
        try {
          const ref = doc(db, 'haras', item.harasId, item.subName, item.docId);
          if (item.op === 'delete') {
            await deleteDoc(ref);
          } else if (item.op === 'update') {
            await updateDoc(ref, {
              ...(item.fields || {}),
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(ref, {
              ...(item.fields || {}),
              harasId: item.harasId,
              ownerId: item.ownerId,
              sharedWithUids: item.sharedWithUids,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          syncedCount += 1;
        } catch {
          remaining.push(item);
        }
      }

      writeOfflineQueue(remaining);
      setOfflineQueue(remaining);
      setSyncingOffline(false);

      if (syncedCount > 0) {
        notify(`${syncedCount} registro(s) offline sincronizado(s) com a nuvem!`);
      }
    };

    void flushOfflineQueue();
    const handleOnline = () => {
      void flushOfflineQueue();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [isAuthenticatedCloud, cloudHarasLoaded, notify]);

  const completeOnboarding = useCallback(
    async (prefs: { harasName?: string; uiMode: 'simple' | 'complete' }) => {
      setUiMode(prefs.uiMode);
      localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
      setOnboardingOpen(false);
      if (prefs.harasName && prefs.harasName.trim() && prefs.harasName.trim() !== activeHaras.name) {
        await updateHaras({ name: prefs.harasName.trim() });
      }
      notify('Painel configurado com sucesso!');
    },
    [setUiMode, activeHaras.name, updateHaras, notify]
  );

  return (
    <HarasContext.Provider
      value={{
        user,
        authReady,
        isDemoMode,
        needsEmailVerification,
        theme,
        toggleTheme,
        harasList,
        activeHaras,
        setActiveHarasId,
        members,
        horses,
        reproduction,
        health,
        healthReminders,
        documents,
        nutrition,
        inventory,
        training,
        finance,
        loadingData,
        enterDemoMode,
        exitDemoMode,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        resendVerificationEmail,
        refreshAuthUser,
        resetPassword,
        logout,
        createHaras,
        updateHaras,
        addMember,
        updateMemberRole,
        removeMember,
        saveHorse: (p) => saveSubDoc<Horse>('horses', 'horse', p, setHorses),
        deleteHorse: (id) => deleteSubDoc('horses', id, setHorses),
        saveReproduction: async (p) => {
          await saveSubDoc<ReproductionRecord>('reproduction', 'rep', p, setReproduction);
        },
        deleteReproduction: (id) => deleteSubDoc('reproduction', id, setReproduction),
        saveHealth: async (p) => {
          await saveSubDoc<HealthRecord>('health', 'hlt', p, setHealth);
        },
        deleteHealth: (id) => deleteSubDoc('health', id, setHealth),
        saveHealthReminder,
        deleteHealthReminder,
        saveDocument: async (p) => {
          await saveSubDoc<DocumentRecord>('documents', 'doc', p, setDocuments);
        },
        deleteDocument: (id) => deleteSubDoc('documents', id, setDocuments),
        saveNutrition: async (p) => {
          await saveSubDoc<NutritionPlan>('nutrition', 'nut', p, setNutrition);
        },
        deleteNutrition: (id) => deleteSubDoc('nutrition', id, setNutrition),
        saveInventory: async (p) => {
          await saveSubDoc<InventoryItem>('inventory', 'inv', p, setInventory);
        },
        deleteInventory: (id) => deleteSubDoc('inventory', id, setInventory),
        saveTraining: async (p) => {
          await saveSubDoc<TrainingEvent>('training', 'trn', p, setTraining);
        },
        deleteTraining: (id) => deleteSubDoc('training', id, setTraining),
        saveFinance: async (p) => {
          await saveSubDoc<FinancialTransaction>('finance', 'fin', p, setFinance);
        },
        deleteFinance: (id) => deleteSubDoc('finance', id, setFinance),
        resetDemoData,
        toastMessage,
        notify,
        uiMode,
        setUiMode,
        onboardingOpen,
        setOnboardingOpen,
        completeOnboarding,
        pendingSyncCount: offlineQueue.length,
        syncingOffline,
      }}
    >
      {children}
    </HarasContext.Provider>
  );
};

export function useHaras() {
  const ctx = useContext(HarasContext);
  if (!ctx) {
    throw new Error('useHaras must be used inside HarasProvider');
  }
  return ctx;
}
