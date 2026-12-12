import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { ClientDatasetProfile } from './data/advisoryData';

export const SUPER_ADMIN_EMAIL = 'ricardo.herrera.doren@gmail.com';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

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

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export type UserRole = 'admin' | 'analyst' | 'viewer';

export interface AuthorizedUserRecord {
  emailKey: string;
  email: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  addedByUid: string;
  addedByEmail: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface AccessRequestRecord {
  uid: string;
  email: string;
  displayName: string;
  note: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface AuthAccessStatus {
  authorized: boolean;
  role: UserRole | null;
  isSuperAdmin: boolean;
  pendingRequest: AccessRequestRecord | null;
}

export function emailToKey(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

export function isValidFirestoreId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

export async function signInWithGooglePopup(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

export async function syncSignedInUserProfile(user: User): Promise<void> {
  if (!user.uid || !user.email) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = (user.displayName || user.email.split('@')[0] || 'Usuario').slice(0, 120);
    const photoURL = user.photoURL ? user.photoURL.slice(0, 500) : undefined;
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: user.email.toLowerCase().slice(0, 160),
        displayName,
        ...(photoURL ? { photoURL } : {}),
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        email: user.email.toLowerCase().slice(0, 160),
        displayName,
        ...(photoURL ? { photoURL } : {}),
        lastLoginAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function resolveUserAuthorization(user: User): Promise<AuthAccessStatus> {
  const email = (user.email || '').trim().toLowerCase();
  const isSuperAdmin = Boolean(user.emailVerified && email === SUPER_ADMIN_EMAIL);

  if (!user.emailVerified || !email) {
    return { authorized: false, role: null, isSuperAdmin: false, pendingRequest: null };
  }

  if (isSuperAdmin) {
    // Ensure bootstrapped super-admin is registered in authorized_users for visibility
    const eKey = emailToKey(email);
    try {
      const authRef = doc(db, 'authorized_users', eKey);
      const authSnap = await getDoc(authRef);
      if (!authSnap.exists()) {
        await setDoc(authRef, {
          emailKey: eKey,
          email,
          displayName: (user.displayName || 'Super Admin').slice(0, 120),
          role: 'admin',
          active: true,
          addedByUid: user.uid,
          addedByEmail: email,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-blocking bootstrap ensure
    }
    return { authorized: true, role: 'admin', isSuperAdmin: true, pendingRequest: null };
  }

  // Check explicit admin marker
  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    if (adminSnap.exists()) {
      return { authorized: true, role: 'admin', isSuperAdmin: false, pendingRequest: null };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `admins/${user.uid}`);
  }

  // Check allowlist by emailKey
  const eKey = emailToKey(email);
  const allowPath = `authorized_users/${eKey}`;
  try {
    const allowSnap = await getDoc(doc(db, 'authorized_users', eKey));
    if (allowSnap.exists()) {
      const data = allowSnap.data() as AuthorizedUserRecord;
      if (data.active) {
        return {
          authorized: true,
          role: data.role,
          isSuperAdmin: false,
          pendingRequest: null,
        };
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, allowPath);
  }

  // Check if user already submitted an access request
  const reqPath = `access_requests/${user.uid}`;
  try {
    const reqSnap = await getDoc(doc(db, 'access_requests', user.uid));
    if (reqSnap.exists()) {
      return {
        authorized: false,
        role: null,
        isSuperAdmin: false,
        pendingRequest: reqSnap.data() as AccessRequestRecord,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, reqPath);
  }

  return { authorized: false, role: null, isSuperAdmin: false, pendingRequest: null };
}

export async function submitAccessRequest(user: User, note: string): Promise<AccessRequestRecord> {
  if (!user.email) throw new Error('Email de Google requerido.');
  const path = `access_requests/${user.uid}`;
  const ref = doc(db, 'access_requests', user.uid);
  const cleanNote = note.trim().slice(0, 300);
  const displayName = (user.displayName || user.email.split('@')[0] || 'Usuario').slice(0, 120);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        note: cleanNote,
        displayName,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: user.uid,
        email: user.email.toLowerCase().slice(0, 160),
        displayName,
        note: cleanNote,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const fresh = await getDoc(ref);
    return fresh.data() as AccessRequestRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAuthorizedUsers(): Promise<AuthorizedUserRecord[]> {
  const path = 'authorized_users';
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AuthorizedUserRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertAuthorizedUser(
  adminUser: User,
  targetEmail: string,
  displayName: string,
  role: UserRole,
  active = true
): Promise<void> {
  const cleanEmail = targetEmail.trim().toLowerCase().slice(0, 160);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Correo electrónico de Google inválido.');
  }
  const eKey = emailToKey(cleanEmail);
  const path = `authorized_users/${eKey}`;
  const ref = doc(db, 'authorized_users', eKey);
  const cleanName = (displayName.trim() || cleanEmail.split('@')[0]).slice(0, 120);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        emailKey: eKey,
        email: cleanEmail,
        displayName: cleanName,
        role,
        active,
        addedByUid: adminUser.uid,
        addedByEmail: (adminUser.email || SUPER_ADMIN_EMAIL).toLowerCase().slice(0, 160),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: cleanName,
        role,
        active,
        addedByUid: adminUser.uid,
        addedByEmail: (adminUser.email || SUPER_ADMIN_EMAIL).toLowerCase().slice(0, 160),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeAuthorizedUser(emailKey: string): Promise<void> {
  const path = `authorized_users/${emailKey}`;
  try {
    await deleteDoc(doc(db, 'authorized_users', emailKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAccessRequests(): Promise<AccessRequestRecord[]> {
  const path = 'access_requests';
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AccessRequestRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function resolveAccessRequest(
  adminUser: User,
  req: AccessRequestRecord,
  approve: boolean,
  role: UserRole = 'analyst'
): Promise<void> {
  const reqPath = `access_requests/${req.uid}`;
  try {
    if (approve) {
      await upsertAuthorizedUser(adminUser, req.email, req.displayName, role, true);
      if (role === 'admin') {
        await setDoc(doc(db, 'admins', req.uid), {
          uid: req.uid,
          email: req.email.toLowerCase().slice(0, 160),
          createdAt: serverTimestamp(),
        });
      }
    }
    await updateDoc(doc(db, 'access_requests', req.uid), {
      status: approve ? 'approved' : 'rejected',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, reqPath);
  }
}

function stripUndefinedDeep<T>(val: T): T {
  if (Array.isArray(val)) {
    return val.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    Object.entries(val as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    });
    return out as T;
  }
  return val;
}

export interface SharedWorkspaceRecord {
  id: string;
  clientName: string;
  industry: string;
  ownerUid: string;
  updatedByEmail: string;
  profile: ClientDatasetProfile;
  intakeChecked?: string[];
}

export async function loadSharedWorkspaces(): Promise<SharedWorkspaceRecord[]> {
  const path = 'workspaces';
  try {
    const q = query(collection(db, path), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SharedWorkspaceRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveSharedWorkspace(
  client: ClientDatasetProfile,
  user: User,
  intakeChecked: string[]
): Promise<void> {
  const safeId = client.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  if (!safeId) return;
  const path = `workspaces/${safeId}`;
  const ref = doc(db, 'workspaces', safeId);
  const cleanProfile = stripUndefinedDeep({ ...client, id: safeId });
  const cleanIntake = intakeChecked.slice(0, 30);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: safeId,
        clientName: client.clientName.slice(0, 160),
        industry: client.industry.slice(0, 40),
        ownerUid: user.uid,
        updatedByEmail: (user.email || SUPER_ADMIN_EMAIL).toLowerCase().slice(0, 160),
        profile: cleanProfile,
        intakeChecked: cleanIntake,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        clientName: client.clientName.slice(0, 160),
        industry: client.industry.slice(0, 40),
        updatedByEmail: (user.email || SUPER_ADMIN_EMAIL).toLowerCase().slice(0, 160),
        profile: cleanProfile,
        intakeChecked: cleanIntake,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeSharedWorkspace(clientId: string): Promise<void> {
  const safeId = clientId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `workspaces/${safeId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
