import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore,
  getDocFromServer,
  doc,
  serverTimestamp,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

export function parseFriendlyFirestoreError(error: unknown): string {
  let rawMessage = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(rawMessage) as { error?: string };
    if (parsed && typeof parsed.error === 'string') {
      rawMessage = parsed.error;
    }
  } catch {
    // not JSON
  }

  const lower = rawMessage.toLowerCase();
  if (
    lower.includes('has not been used in project') ||
    lower.includes('service_disabled') ||
    lower.includes('firestore.googleapis.com')
  ) {
    return `A API do Cloud Firestore ainda não está ativada no projeto "${firebaseConfig.projectId}". Ative o Firestore Database (banco "(default)") no Console do Firebase e publique o arquivo firestore.rules, ou use o Modo Demonstração.`;
  }
  if (
    lower.includes('missing or insufficient permissions') ||
    lower.includes('permission-denied') ||
    lower.includes('permission_denied')
  ) {
    return `Sem permissão no Firestore do projeto "${firebaseConfig.projectId}". Publique as regras (firestore.rules) no Console do Firebase ou use o Modo Demonstração.`;
  }
  if (lower.includes('no document to update') || lower.includes('not-found')) {
    return 'Registro não encontrado no banco. Atualize a página ou tente salvar novamente.';
  }
  if (lower.includes('unauthenticated')) {
    return 'Sua sessão expirou. Faça login novamente para salvar.';
  }
  if (lower.includes('the client is offline') || lower.includes('unavailable')) {
    return `Não foi possível conectar ao Firestore do projeto "${firebaseConfig.projectId}". Verifique se o banco Firestore "(default)" já foi criado/ativado no Console do Firebase ou use o Modo Demonstração.`;
  }
  return rawMessage || 'Não foi possível concluir a operação no banco.';
}

export function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null) {
      if (typeof v === 'number' && !Number.isFinite(v)) {
        continue;
      }
      clean[k] = v;
    }
  }
  return clean;
}

export { serverTimestamp };
