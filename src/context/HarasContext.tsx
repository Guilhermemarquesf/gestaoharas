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
  sendSignInLinkToEmail,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  arrayUnion,
  Timestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  parseFriendlyFirestoreError,
  serverTimestamp,
  stripUndefined,
  testConnection,
} from '../lib/firebase';
import { createSeedBundle, HARAS_CREST_URL } from '../data/seedData';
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
  TeamInviteRole,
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
  cloudError: string | null;
  retryCloudSync: () => void;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  loginWithGoogle: (inviteCode?: string) => Promise<void>;
  loginWithEmail: (email: string, pass: string, inviteCode?: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, pass: string, inviteCode?: string) => Promise<void>;
  validateTeamInvite: (code: string) => Promise<TeamInvitePreview | null>;
  createTeamInvite: (role: TeamInviteRole) => Promise<string>;
  sendTeamInviteEmail: (email: string, role: TeamInviteRole) => Promise<string>;
  deleteOrLeaveHaras: (harasId: string) => Promise<void>;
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
  toastType: 'success' | 'error';
  notify: (msg: string, type?: 'success' | 'error') => void;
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
const PENDING_TEAM_INVITE_KEY = 'equigestor_pending_team_invite';
const TEAM_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface TeamInvitePreview {
  harasId: string;
  role: TeamInviteRole;
  expiresAt: Date;
}

class TeamInviteError extends Error {}

function isTeamInviteRole(value: unknown): value is TeamInviteRole {
  return value === 'Veterinario' || value === 'Tratador' || value === 'Financeiro';
}

function makeTeamInviteCode(): string {
  if (typeof crypto === 'undefined' || typeof crypto.getRandomValues !== 'function') {
    throw new Error('Este navegador não oferece geração segura de convites.');
  }
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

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
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudSyncTick, setCloudSyncTick] = useState(0);
  const retryCloudSync = useCallback(() => {
    setCloudError(null);
    setCloudSyncTick((t) => t + 1);
  }, []);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastType, setToastType] = useState<'success' | 'error'>('success');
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

  const notify = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToastType(type);
    setToastMessage(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, type === 'error' ? 5000 : 3200);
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
  const hasStoredDemo = localStorage.getItem('equigestor_demo_active') === '1';

  const [harasList, setHarasList] = useState<Haras[]>(() =>
    hasStoredDemo
      ? [initialBundle.haras]
      : [
          {
            id: 'haras_loading',
            name: 'Meu Haras',
            cnpjCpf: '',
            location: '',
            logoUrl: HARAS_CREST_URL,
            ownerId: '',
            memberUids: [],
            fixedCostPerHorse: 0,
          },
        ]
  );
  const [activeHarasId, setActiveHarasId] = useState<string>(() =>
    hasStoredDemo ? initialBundle.haras.id : 'haras_loading'
  );
  const [cloudHarasLoaded, setCloudHarasLoaded] = useState(false);
  const [members, setMembers] = useState<HarasMember[]>(() =>
    hasStoredDemo ? initialBundle.members : []
  );
  const [horses, setHorses] = useState<Horse[]>(() =>
    hasStoredDemo ? initialBundle.horses : []
  );
  const [reproduction, setReproduction] = useState<ReproductionRecord[]>(() =>
    hasStoredDemo ? initialBundle.reproduction : []
  );
  const [health, setHealth] = useState<HealthRecord[]>(() =>
    hasStoredDemo ? initialBundle.health : []
  );
  const [healthReminders, setHealthReminders] = useState<HealthReminder[]>(() =>
    hasStoredDemo ? initialBundle.healthReminders || createSeedBundle().healthReminders : []
  );
  const [documents, setDocuments] = useState<DocumentRecord[]>(() =>
    hasStoredDemo ? initialBundle.documents : []
  );
  const [nutrition, setNutrition] = useState<NutritionPlan[]>(() =>
    hasStoredDemo ? initialBundle.nutrition : []
  );
  const [inventory, setInventory] = useState<InventoryItem[]>(() =>
    hasStoredDemo ? initialBundle.inventory : []
  );
  const [training, setTraining] = useState<TrainingEvent[]>(() =>
    hasStoredDemo ? initialBundle.training : []
  );
  const [finance, setFinance] = useState<FinancialTransaction[]>(() =>
    hasStoredDemo ? initialBundle.finance : []
  );

  const activeHaras = harasList.find((h) => h.id === activeHarasId) || harasList[0] || initialBundle.haras;

  const applyDemoBundleToState = useCallback((bundle: ReturnType<typeof createSeedBundle>) => {
    setHarasList([bundle.haras]);
    setActiveHarasId(bundle.haras.id);
    setMembers(bundle.members);
    setHorses(bundle.horses);
    setReproduction(bundle.reproduction);
    setHealth(bundle.health);
    setHealthReminders(bundle.healthReminders);
    setDocuments(bundle.documents);
    setNutrition(bundle.nutrition);
    setInventory(bundle.inventory);
    setTraining(bundle.training);
    setFinance(bundle.finance);
  }, []);

  const clearCollectionsState = useCallback(() => {
    setMembers([]);
    setHorses([]);
    setReproduction([]);
    setHealth([]);
    setHealthReminders([]);
    setDocuments([]);
    setNutrition([]);
    setInventory([]);
    setTraining([]);
    setFinance([]);
  }, []);

  // Persist demo changes to localStorage only while actively in Demo Mode
  useEffect(() => {
    if (isDemoMode) {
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
  }, [isDemoMode, activeHaras, members, horses, reproduction, health, healthReminders, documents, nutrition, inventory, training, finance]);

  useEffect(() => {
    void testConnection().then((ok) => {
      if (!ok) {
        setCloudError(
          'Não foi possível conectar ao Cloud Firestore. Verifique no Console do Firebase se o banco "(default)" está criado/ativado e com as regras publicadas, ou use o Modo Demonstração.'
        );
      }
    });
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setCloudHarasLoaded(false);
      if (firebaseUser) {
        setIsDemoMode(false);
        localStorage.removeItem('equigestor_demo_active');
        clearCollectionsState();
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [clearCollectionsState]);

  const needsEmailVerification = Boolean(user && !user.emailVerified);
  const isAuthenticatedCloud = Boolean(user && user.emailVerified && !isDemoMode);

  const validateTeamInvite = useCallback(async (code: string): Promise<TeamInvitePreview | null> => {
    if (!/^[A-Za-z0-9_-]{43}$/.test(code)) return null;
    try {
      const inviteSnap = await getDoc(doc(db, 'teamInvites', code));
      if (!inviteSnap.exists()) return null;
      const invite = inviteSnap.data();
      if (
        typeof invite.harasId !== 'string' ||
        !isTeamInviteRole(invite.role) ||
        !(invite.expiresAt instanceof Timestamp) ||
        invite.expiresAt.toMillis() <= Date.now() ||
        invite.usedAt
      ) {
        return null;
      }
      return {
        harasId: invite.harasId,
        role: invite.role,
        expiresAt: invite.expiresAt.toDate(),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `teamInvites/${code}`);
    }
  }, []);

  const redeemTeamInvite = useCallback(async (code: string, joiningUser: User): Promise<string> => {
    if (!/^[A-Za-z0-9_-]{43}$/.test(code)) {
      throw new TeamInviteError('O código do convite é inválido.');
    }
    if (!joiningUser.emailVerified) {
      throw new TeamInviteError('Confirme seu e-mail antes de aceitar o convite.');
    }
    await joiningUser.getIdToken(true);
    const inviteRef = doc(db, 'teamInvites', code);
    try {
      return await runTransaction(db, async (transaction) => {
        const inviteSnap = await transaction.get(inviteRef);
        if (!inviteSnap.exists()) {
          throw new TeamInviteError('Este convite não existe ou já foi removido.');
        }

        const invite = inviteSnap.data();
        const harasId = invite.harasId;
        if (
          typeof harasId !== 'string' ||
          typeof invite.ownerId !== 'string' ||
          !isTeamInviteRole(invite.role)
        ) {
          throw new TeamInviteError('Este convite é inválido.');
        }

        const harasRef = doc(db, 'haras', harasId);
        const memberRef = doc(db, 'haras', harasId, 'members', joiningUser.uid);
        const memberSnap = await transaction.get(memberRef);

        if (memberSnap.exists()) return harasId;
        if (invite.usedAt) {
          throw new TeamInviteError('Este convite já foi utilizado.');
        }
        if (!(invite.expiresAt instanceof Timestamp) || invite.expiresAt.toMillis() <= Date.now()) {
          throw new TeamInviteError('Este convite expirou. Peça um novo link ao proprietário do Haras.');
        }
        transaction.update(harasRef, {
          memberUids: arrayUnion(joiningUser.uid),
          updatedAt: serverTimestamp(),
        });
        transaction.set(memberRef, {
          uid: joiningUser.uid,
          harasId,
          ownerId: invite.ownerId,
          displayName: (joiningUser.displayName || 'Membro da equipe').trim().slice(0, 100),
          email: (joiningUser.email || '').trim().slice(0, 160),
          role: invite.role,
          status: 'active',
          inviteCode: code,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        transaction.update(inviteRef, {
          usedAt: serverTimestamp(),
        });
        return harasId;
      });
    } catch (error) {
      if (error instanceof TeamInviteError) throw error;
      if ((error as { code?: string })?.code === 'permission-denied') {
        throw new TeamInviteError(
          'Não foi possível aceitar este convite. Ele pode ter sido usado, expirado ou o Haras pode ter atingido o limite de membros.'
        );
      }
      handleFirestoreError(error, OperationType.WRITE, `teamInvites/${code}`);
    }
  }, []);

  // Create a clean, empty Haras profile in Firestore for new accounts (no demo pre-fill)
  const seedUserHarasInFirestore = useCallback(async (u: User): Promise<string | null> => {
    const cleanUid = u.uid.replace(/[^a-zA-Z0-9_-]/g, '') || 'user';
    const defaultHarasId = `haras_${cleanUid.slice(0, 12)}`;
    const firstName = (u.displayName || '').trim().split(/\s+/)[0];
    const defaultHarasName = firstName ? `Haras ${firstName}` : 'Meu Haras';
    const ownerDisplayName = (u.displayName || 'Proprietário do Haras').slice(0, 100);
    const ownerEmail = (u.email || 'proprietario@haras.com.br').slice(0, 160);
    const pendingInviteCode = sessionStorage.getItem(PENDING_TEAM_INVITE_KEY);
    let acceptedHarasId: string | null = null;
    if (pendingInviteCode) {
      try {
        acceptedHarasId = await redeemTeamInvite(pendingInviteCode, u);
        sessionStorage.removeItem(PENDING_TEAM_INVITE_KEY);
      } catch (error) {
        if (error instanceof TeamInviteError) {
          sessionStorage.removeItem(PENDING_TEAM_INVITE_KEY);
        }
        throw error;
      }
    }

    const userRef = doc(db, 'users', u.uid);
    try {
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        await setDoc(userRef, {
          uid: u.uid,
          displayName: ownerDisplayName,
          email: ownerEmail,
          photoUrl: (u.photoURL || '').slice(0, 500),
          activeHarasId: acceptedHarasId || defaultHarasId,
          theme: themeRef.current,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (acceptedHarasId && userSnap.data().activeHarasId !== acceptedHarasId) {
        await updateDoc(userRef, {
          activeHarasId: acceptedHarasId,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${u.uid}`);
    }

    if (acceptedHarasId) return acceptedHarasId;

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

    if (existingHarasId) {
      // Ensure owner's own member document exists (required by RBAC rules)
      if (existingOwnerId === u.uid) {
        try {
          const membersCheck = await getDocs(
            query(collection(db, 'haras', existingHarasId, 'members'), where('ownerId', '==', u.uid))
          );
          return existingHarasId;
        } catch (error) {
          handleFirestoreError(error, OperationType.LIST, `haras/${existingHarasId}/members`);
        }
      } else {
        return existingHarasId;
      }
    } else {
      // 1. Commit empty parent Haras document FIRST so subcollection security rules succeed
      const harasRef = doc(db, 'haras', targetHarasId);
      try {
        await setDoc(harasRef, {
          name: defaultHarasName,
          cnpjCpf: '',
          location: '',
          logoUrl: HARAS_CREST_URL,
          ownerId: u.uid,
          memberUids: [u.uid],
          fixedCostPerHorse: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `haras/${targetHarasId}`);
      }
    }

    // 2. Commit ONLY the owner member document so the account starts completely clean/empty
    try {
      await setDoc(doc(db, 'haras', targetHarasId, 'members', u.uid), {
        uid: u.uid,
        harasId: targetHarasId,
        ownerId: u.uid,
        displayName: ownerDisplayName,
        email: ownerEmail,
        role: 'Proprietario',
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `haras/${targetHarasId}/members/${u.uid}`);
    }
    return targetHarasId;
  }, [redeemTeamInvite]);

  // Listen to user's Haras list when authenticated & verified
  useEffect(() => {
    if (!isAuthenticatedCloud || !user) {
      setCloudError(null);
      return;
    }
    setLoadingData(true);
    setCloudHarasLoaded(false);
    setCloudError(null);

    let unsubHaras: (() => void) | undefined;
    let cancelled = false;

    seedUserHarasInFirestore(user)
      .then((preferredHarasId) => {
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
              setActiveHarasId((curr) =>
                preferredHarasId && list.some((h) => h.id === preferredHarasId)
                  ? preferredHarasId
                  : list.some((h) => h.id === curr)
                    ? curr
                    : list[0].id
              );
              setCloudHarasLoaded(true);
              setCloudError(null);
            }
            setLoadingData(false);
          },
          (error) => {
            setLoadingData(false);
            setCloudError(parseFriendlyFirestoreError(error));
            try {
              handleFirestoreError(error, OperationType.LIST, 'haras');
            } catch {
              // logged via handleFirestoreError; surfaced via cloudError banner
            }
          }
        );
      })
      .catch((error) => {
        if (cancelled) return;
        setLoadingData(false);
        setCloudError(parseFriendlyFirestoreError(error));
      });

    return () => {
      cancelled = true;
      if (unsubHaras) unsubHaras();
    };
  }, [isAuthenticatedCloud, user, seedUserHarasInFirestore, cloudSyncTick]);

  const memberUidsKey = (activeHaras?.memberUids || []).join(',');

  // Attach real-time listeners to activeHaras subcollections ONLY after cloud Haras is loaded
  useEffect(() => {
    if (!isAuthenticatedCloud || !user || !cloudHarasLoaded || !activeHaras?.id) return;
    const isAuthorizedHaras =
      activeHaras.ownerId === user.uid ||
      (Array.isArray(activeHaras.memberUids) && activeHaras.memberUids.includes(user.uid));
    if (!isAuthorizedHaras) return;

    const hId = activeHaras.id;
    clearCollectionsState();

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
          setCloudError(parseFriendlyFirestoreError(error));
          try {
            handleFirestoreError(error, OperationType.LIST, path);
          } catch {
            // logged via handleFirestoreError; surfaced via cloudError banner
          }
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
    applyDemoBundleToState(loadDemoBundle());
  }, [applyDemoBundleToState, loadDemoBundle]);

  const exitDemoMode = useCallback(() => {
    localStorage.removeItem('equigestor_demo_active');
    setIsDemoMode(false);
    clearCollectionsState();
  }, [clearCollectionsState]);

  const loginWithGoogle = useCallback(async (inviteCode?: string) => {
    if (inviteCode) {
      sessionStorage.setItem(PENDING_TEAM_INVITE_KEY, inviteCode);
    } else {
      sessionStorage.removeItem(PENDING_TEAM_INVITE_KEY);
    }
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      sessionStorage.removeItem(PENDING_TEAM_INVITE_KEY);
      throw error;
    }
  }, []);

  const loginWithEmail = useCallback(async (email: string, pass: string, inviteCode?: string) => {
    if (inviteCode) {
      sessionStorage.setItem(PENDING_TEAM_INVITE_KEY, inviteCode);
    } else {
      sessionStorage.removeItem(PENDING_TEAM_INVITE_KEY);
    }
    try {
      await signInWithEmailAndPassword(auth, email, pass);
    } catch (error) {
      sessionStorage.removeItem(PENDING_TEAM_INVITE_KEY);
      throw error;
    }
  }, []);

  const registerWithEmail = useCallback(async (
    name: string,
    email: string,
    pass: string,
    inviteCode?: string
  ) => {
    if (inviteCode) {
      sessionStorage.setItem(PENDING_TEAM_INVITE_KEY, inviteCode);
    } else {
      sessionStorage.removeItem(PENDING_TEAM_INVITE_KEY);
    }
    let cred: Awaited<ReturnType<typeof createUserWithEmailAndPassword>>;
    try {
      cred = await createUserWithEmailAndPassword(auth, email, pass);
    } catch (error) {
      sessionStorage.removeItem(PENDING_TEAM_INVITE_KEY);
      throw error;
    }
    if (name.trim()) {
      await updateProfile(cred.user, { displayName: name.trim() });
    }
    if (inviteCode) {
      sessionStorage.setItem(PENDING_TEAM_INVITE_KEY, inviteCode);
    } else {
      sessionStorage.removeItem(PENDING_TEAM_INVITE_KEY);
    }
    localStorage.removeItem(ONBOARDING_STORAGE_KEY);
    setOnboardingOpen(true);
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
    if (auth.currentUser.emailVerified) {
      await auth.currentUser.getIdToken(true);
    }
    setUser(auth.currentUser);
    setAuthTick((t) => t + 1);
    return auth.currentUser.emailVerified;
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  }, []);

  const logout = useCallback(async () => {
    localStorage.removeItem('equigestor_demo_active');
    sessionStorage.removeItem(PENDING_TEAM_INVITE_KEY);
    setIsDemoMode(false);
    clearCollectionsState();
    await signOut(auth);
  }, [clearCollectionsState]);

  const ensureCloudReady = useCallback(() => {
    if (!isAuthenticatedCloud) return;
    if (cloudError) {
      throw new Error(cloudError);
    }
    if (!cloudHarasLoaded || activeHaras.id === 'haras_imperial_demo' || activeHaras.id === 'haras_loading') {
      throw new Error('Sincronização inicial com a nuvem em andamento. Tente novamente em instantes.');
    }
  }, [isAuthenticatedCloud, cloudError, cloudHarasLoaded, activeHaras.id]);

  const createTeamInvite = useCallback(async (role: TeamInviteRole): Promise<string> => {
    if (!isAuthenticatedCloud || !user) {
      throw new TeamInviteError('Entre com a conta proprietária do Haras para gerar convites.');
    }
    if (activeHaras.ownerId !== user.uid) {
      throw new TeamInviteError('Somente o proprietário do Haras pode gerar convites.');
    }
    ensureCloudReady();

    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const code = makeTeamInviteCode();
        const inviteRef = doc(db, 'teamInvites', code);
        const created = await runTransaction(db, async (transaction) => {
          const currentInvite = await transaction.get(inviteRef);
          if (currentInvite.exists()) return false;
          transaction.set(inviteRef, {
            harasId: activeHaras.id,
            ownerId: activeHaras.ownerId,
            role,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            expiresAt: Timestamp.fromMillis(Date.now() + TEAM_INVITE_TTL_MS),
          });
          return true;
        });
        if (created) return code;
      }
      throw new Error('Não foi possível gerar um código de convite único.');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'teamInvites');
    }
  }, [activeHaras.id, activeHaras.ownerId, ensureCloudReady, isAuthenticatedCloud, user]);

  const sendTeamInviteEmail = useCallback(async (email: string, role: TeamInviteRole): Promise<string> => {
    const code = await createTeamInvite(role);
    const actionCodeSettings = {
      url: `${window.location.origin}/?invite=${code}`,
      handleCodeInApp: true,
    };
    await sendSignInLinkToEmail(auth, email.trim(), actionCodeSettings);
    return code;
  }, [createTeamInvite]);

  const deleteOrLeaveHaras = useCallback(async (harasId: string) => {
    const targetHaras = harasList.find((h) => h.id === harasId);
    if (!targetHaras) return;
    const isOwner = targetHaras.ownerId === user?.uid;

    if (!isAuthenticatedCloud) {
      if (isOwner && harasList.length <= 1) {
        throw new Error('Você não pode excluir o único Haras ativo.');
      }
      setHarasList((prev) => prev.filter((h) => h.id !== harasId));
      if (activeHaras.id === harasId) {
        const remaining = harasList.filter((h) => h.id !== harasId);
        if (remaining.length > 0) setActiveHarasId(remaining[0].id);
      }
      return;
    }

    ensureCloudReady();

    try {
      if (isOwner) {
        if (harasList.length <= 1) {
          throw new Error('Você não pode excluir seu único Haras. Crie outra unidade antes de excluir esta.');
        }
        await deleteDoc(doc(db, 'haras', harasId));
      } else {
        const memberRef = doc(db, 'haras', harasId, 'members', user!.uid);
        const harasRef = doc(db, 'haras', harasId);
        await runTransaction(db, async (transaction) => {
          const harasSnap = await transaction.get(harasRef);
          if (!harasSnap.exists()) return;
          const memberUids = harasSnap.data().memberUids || [];
          transaction.delete(memberRef);
          transaction.update(harasRef, {
            memberUids: memberUids.filter((uid: unknown) => uid !== user!.uid),
            updatedAt: serverTimestamp(),
          });
        });
      }

      const remaining = harasList.filter((h) => h.id !== harasId);
      setHarasList(remaining);
      if (activeHaras.id === harasId && remaining.length > 0) {
        setActiveHarasId(remaining[0].id);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `haras/${harasId}`);
    }
  }, [harasList, user?.uid, isAuthenticatedCloud, ensureCloudReady, activeHaras.id]);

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

      const {
        harasId: _h,
        ownerId: _o,
        sharedWithUids: _s,
        createdAt: _c,
        updatedAt: _u,
        ...cleanRest
      } = rest as Record<string, unknown>;

      const fullLocal = {
        ...cleanRest,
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
        const queued: OfflineQueuedOp = {
          opId: makeId('sync'),
          op: id ? 'update' : 'set',
          harasId: activeHaras.id,
          ownerId: activeHaras.ownerId,
          sharedWithUids,
          subName,
          docId,
          fields: stripUndefined(cleanRest),
        };
        setOfflineQueue((prev) => {
          const next = [...prev, queued];
          writeOfflineQueue(next);
          return next;
        });
        notify('Salvo offline no aparelho. Sincronizará ao reconectar.');
        return docId;
      }

      ensureCloudReady();

      const path = `haras/${activeHaras.id}/${subName}/${docId}`;
      try {
        const ref = doc(db, 'haras', activeHaras.id, subName, docId);
        if (id) {
          try {
            await updateDoc(ref, {
              ...stripUndefined(cleanRest),
              updatedAt: serverTimestamp(),
            });
          } catch (updateErr: unknown) {
            const code = (updateErr as { code?: string })?.code || '';
            const msg = updateErr instanceof Error ? updateErr.message.toLowerCase() : '';
            if (code === 'not-found' || msg.includes('no document to update')) {
              await setDoc(ref, {
                ...stripUndefined(cleanRest),
                harasId: activeHaras.id,
                ownerId: activeHaras.ownerId,
                sharedWithUids,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } else {
              throw updateErr;
            }
          }
        } else {
          await setDoc(ref, {
            ...stripUndefined(cleanRest),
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
    [activeHaras, isAuthenticatedCloud, notify, ensureCloudReady]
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

      ensureCloudReady();

      const path = `haras/${activeHaras.id}/${subName}/${id}`;
      try {
        await deleteDoc(doc(db, 'haras', activeHaras.id, subName, id));
      } catch (error: unknown) {
        const code = (error as { code?: string })?.code || '';
        if (code === 'not-found') {
          localSetter((prev) => prev.filter((item) => item.id !== id));
          return;
        }
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [activeHaras.id, activeHaras.ownerId, isAuthenticatedCloud, notify, ensureCloudReady]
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
        logoUrl: HARAS_CREST_URL,
        fixedCostPerHorse: data.fixedCostPerHorse,
        ownerId: ownerUid,
        memberUids: [ownerUid],
      };

      if (!isAuthenticatedCloud) {
        setHarasList((prev) => [...prev, newHaras]);
        setActiveHarasId(newId);
        clearCollectionsState();
        setMembers([
          {
            id: ownerUid,
            uid: ownerUid,
            harasId: newId,
            ownerId: ownerUid,
            displayName: user?.displayName || 'Proprietário',
            email: user?.email || 'gestor@haras.com.br',
            role: 'Proprietario',
            status: 'active',
          },
        ]);
        return;
      }

      if (cloudError) {
        throw new Error(cloudError);
      }

      try {
        const { id: _id, ...fields } = newHaras;
        await setDoc(doc(db, 'haras', newId), {
          ...stripUndefined(fields),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'haras', newId, 'members', ownerUid), {
          uid: ownerUid,
          harasId: newId,
          ownerId: ownerUid,
          displayName: (user?.displayName || 'Proprietário do Haras').slice(0, 100),
          email: (user?.email || 'proprietario@haras.com.br').slice(0, 160),
          role: 'Proprietario',
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        clearCollectionsState();
        setActiveHarasId(newId);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `haras/${newId}`);
      }
    },
    [user?.uid, user?.displayName, user?.email, isAuthenticatedCloud, cloudError, clearCollectionsState]
  );

  const updateHaras = useCallback(
    async (data: Partial<Haras>) => {
      const { id: _id, ownerId: _o, memberUids: _m, createdAt: _c, updatedAt: _u, ...allowed } =
        data as Partial<Haras> & { createdAt?: unknown; updatedAt?: unknown };
      if (!isAuthenticatedCloud) {
        setHarasList((prev) =>
          prev.map((h) => (h.id === activeHaras.id ? { ...h, ...allowed } : h))
        );
        return;
      }

      ensureCloudReady();

      const harasRef = doc(db, 'haras', activeHaras.id);
      try {
        try {
          await updateDoc(harasRef, {
            ...stripUndefined(allowed as Record<string, unknown>),
            updatedAt: serverTimestamp(),
          });
        } catch (updateErr: unknown) {
          const code = (updateErr as { code?: string })?.code || '';
          const msg = updateErr instanceof Error ? updateErr.message.toLowerCase() : '';
          if (code === 'not-found' || msg.includes('no document to update')) {
            const { id: _hid, ...baseFields } = activeHaras;
            await setDoc(harasRef, {
              ...stripUndefined({ ...baseFields, ...allowed } as Record<string, unknown>),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            throw updateErr;
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `haras/${activeHaras.id}`);
      }
    },
    [activeHaras, isAuthenticatedCloud, ensureCloudReady]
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

      ensureCloudReady();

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
    [activeHaras.id, activeHaras.ownerId, isAuthenticatedCloud, ensureCloudReady]
  );

  const updateMemberRole = useCallback(
    async (memberId: string, role: MemberRole) => {
      if (!isAuthenticatedCloud) {
        setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, role } : m)));
        return;
      }

      ensureCloudReady();

      try {
        await updateDoc(doc(db, 'haras', activeHaras.id, 'members', memberId), {
          role,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `haras/${activeHaras.id}/members/${memberId}`);
      }
    },
    [activeHaras.id, isAuthenticatedCloud, ensureCloudReady]
  );

  const removeMember = useCallback(
    async (memberId: string) => {
      if (memberId === activeHaras.ownerId) {
        throw new Error('O proprietário do haras não pode ser removido.');
      }
      if (!isAuthenticatedCloud) {
        setMembers((prev) => prev.filter((m) => m.id !== memberId));
        return;
      }

      ensureCloudReady();

      try {
        const memberRef = doc(db, 'haras', activeHaras.id, 'members', memberId);
        const harasRef = doc(db, 'haras', activeHaras.id);
        await runTransaction(db, async (transaction) => {
          const [memberSnap, harasSnap] = await Promise.all([
            transaction.get(memberRef),
            transaction.get(harasRef),
          ]);
          if (!memberSnap.exists() || !harasSnap.exists()) {
            throw new Error('Membro ou Haras não encontrado.');
          }

          const memberUid = memberSnap.data().uid;
          const memberUids = harasSnap.data().memberUids;
          if (
            typeof memberUid !== 'string' ||
            memberUid === activeHaras.ownerId ||
            !Array.isArray(memberUids)
          ) {
            throw new Error('Não foi possível validar a associação do membro.');
          }

          transaction.delete(memberRef);
          transaction.update(harasRef, {
            memberUids: memberUids.filter((uid: unknown) => uid !== memberUid),
            updatedAt: serverTimestamp(),
          });
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `haras/${activeHaras.id}/members/${memberId}`);
      }
    },
    [activeHaras.id, activeHaras.ownerId, isAuthenticatedCloud, ensureCloudReady]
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
        try {
          await updateHaras({ name: prefs.harasName.trim() });
        } catch (err) {
          notify(parseFriendlyFirestoreError(err), 'error');
          return;
        }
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
        cloudError,
        retryCloudSync,
        enterDemoMode,
        exitDemoMode,
        loginWithGoogle,
        loginWithEmail,
        registerWithEmail,
        validateTeamInvite,
        createTeamInvite,
        sendTeamInviteEmail,
        deleteOrLeaveHaras,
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
        toastType,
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
