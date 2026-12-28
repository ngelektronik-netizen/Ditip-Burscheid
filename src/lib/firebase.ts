import { getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updatePassword,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { isSyntheticEmail, sanitizeUsername, usernameToSyntheticEmail } from './authRoles';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

function getSecondaryAuth(): Auth {
  const existing = getApps().find((a) => a.name === 'ditibSecondaryAuth');
  const secApp = existing || initializeApp(firebaseConfig, 'ditibSecondaryAuth');
  return getAuth(secApp);
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const OWNER_ADMIN_EMAIL = 'ngelektronik@gmail.com';
export const OWNER_ADMIN_EMAILS = [
  'ngelektronik@gmail.com',
  'ngelektronik@googlemail.com',
];

export function isOwnerAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return OWNER_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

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
  path: string | null,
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
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

async function applyPersistence(rememberMe: boolean): Promise<void> {
  try {
    await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
  } catch {
    // Fallback to default persistence in restricted storage environments
  }
}

export async function signInWithGoogleRedirect(rememberMe = true): Promise<void> {
  await applyPersistence(rememberMe);
  await signInWithRedirect(auth, googleProvider);
}

export async function consumeGoogleRedirectResult(): Promise<User | null> {
  const result = await getRedirectResult(auth);
  return result?.user ?? null;
}

export async function signInWithGoogle(rememberMe = true): Promise<User | null> {
  await applyPersistence(rememberMe);
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      code === 'auth/web-storage-unsupported'
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function signInWithEmail(
  email: string,
  password: string,
  rememberMe: boolean,
): Promise<User> {
  await applyPersistence(rememberMe);
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName: string,
  rememberMe: boolean,
): Promise<User> {
  await applyPersistence(rememberMe);
  const cleanEmail = email.trim().toLowerCase();
  const result = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  if (displayName.trim()) {
    await updateProfile(result.user, { displayName: displayName.trim() });
  }
  if (!isSyntheticEmail(cleanEmail)) {
    await sendEmailVerification(result.user);
  }
  return result.user;
}

export async function adminCreateUsernameAccount(
  username: string,
  password: string,
  displayName: string,
): Promise<{ uid: string; email: string; username: string }> {
  const cleanUsername = sanitizeUsername(username);
  if (cleanUsername.length < 3) {
    throw new Error('Kullanıcı adı en az 3 karakter olmalıdır.');
  }
  if (password.length < 6) {
    throw new Error('Parola en az 6 karakter olmalıdır.');
  }
  const syntheticEmail = usernameToSyntheticEmail(cleanUsername);
  const secAuth = getSecondaryAuth();
  try {
    const cred = await createUserWithEmailAndPassword(secAuth, syntheticEmail, password);
    if (displayName.trim()) {
      await updateProfile(cred.user, { displayName: displayName.trim() });
    }
    const uid = cred.user.uid;
    return { uid, email: syntheticEmail, username: cleanUsername };
  } finally {
    await signOut(secAuth).catch(() => {});
  }
}

export async function adminChangeUserPassword(
  emailOrUsername: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const targetEmail = emailOrUsername.includes('@')
    ? emailOrUsername.trim().toLowerCase()
    : usernameToSyntheticEmail(emailOrUsername);
  if (!currentPassword || newPassword.length < 6) {
    throw new Error('Mevcut parola gerekli ve yeni parola en az 6 karakter olmalıdır.');
  }
  const secAuth = getSecondaryAuth();
  try {
    const cred = await signInWithEmailAndPassword(secAuth, targetEmail, currentPassword);
    await updatePassword(cred.user, newPassword);
  } finally {
    await signOut(secAuth).catch(() => {});
  }
}

export async function changeOwnPassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const cur = auth.currentUser;
  if (!cur || !cur.email) {
    throw new Error('Önce giriş yapmalısınız.');
  }
  if (!currentPassword || newPassword.length < 6) {
    throw new Error('Mevcut parola gerekli ve yeni parola en az 6 karakter olmalıdır.');
  }
  const cred = EmailAuthProvider.credential(cur.email, currentPassword);
  await reauthenticateWithCredential(cur, cred);
  await updatePassword(cur, newPassword);
}

export async function sendResetPasswordEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerificationEmail(): Promise<void> {
  if (auth.currentUser) {
    await sendEmailVerification(auth.currentUser);
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function makeSafeId(prefix = 'id'): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'id';
  const rand = Math.random().toString(36).slice(2, 10);
  return `${cleanPrefix}_${Date.now().toString(36)}_${rand}`;
}