import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  onAuthStateChanged,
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
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AccountStatus,
  IntakeRecord,
  LinkedSpreadsheet,
  PosShopSettings,
  PurchaseOrder,
  SavedTransaction,
  StockItem,
  StoreBusinessType,
  StorePlanType,
  UserRole,
} from '../types/pos';
import { getBusinessPreset, normalizeBusinessType } from './businessPresets';
import {
  clearAccessToken,
  getRememberMePreference,
  googleSignIn,
} from './googleAuth';

export const SUPER_ADMIN_EMAIL = 'edie.pwo@gmail.com';
export const SUPER_ADMIN_STORE_ID = 'platform';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
// Explicitly bind the provisioned Enterprise Firestore database ID
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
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

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function sanitizeDocId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return clean || `id_${Date.now()}`;
}

function clampStr(val: string | undefined | null, max: number): string {
  return String(val ?? '').slice(0, max);
}

function safeNonNeg(val: number | undefined | null): number {
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

export interface DbUserProfile {
  uid: string;
  email: string;
  displayName: string;
  whatsapp: string;
  storeId: string;
  storeName: string;
  role: UserRole;
  status: AccountStatus;
}

export const STORE_PLAN_OPTIONS: Array<{
  value: StorePlanType;
  label: string;
  shortLabel: string;
}> = [
  { value: '7_days', label: '7 Hari', shortLabel: '7H' },
  { value: '1_month', label: '1 Bulan', shortLabel: '1B' },
  { value: '3_months', label: '3 Bulan', shortLabel: '3B' },
  { value: '6_months', label: '6 Bulan', shortLabel: '6B' },
  { value: '12_months', label: '12 Bulan', shortLabel: '12B' },
  { value: 'unlimited', label: 'Unlimited', shortLabel: '∞' },
];

export function formatPlanLabel(planType?: StorePlanType | null): string {
  const found = STORE_PLAN_OPTIONS.find((o) => o.value === planType);
  return found ? found.label : 'Belum diatur';
}

export function computeExpiryDate(
  planType: StorePlanType,
  baseDate: Date = new Date()
): Date | null {
  if (planType === 'unlimited') return null;
  const d = new Date(baseDate.getTime());
  if (planType === '7_days') {
    d.setDate(d.getDate() + 7);
    return d;
  }
  const months =
    planType === '1_month'
      ? 1
      : planType === '3_months'
        ? 3
        : planType === '6_months'
          ? 6
          : 12;
  d.setMonth(d.getMonth() + months);
  return d;
}

export function isStoreExpired(store: Pick<DbStore, 'planType' | 'expiresAt'>): boolean {
  if (store.planType === 'unlimited') return false;
  if (!store.expiresAt) return false;
  const ts = Date.parse(store.expiresAt);
  return Number.isFinite(ts) && ts < Date.now();
}

export function getStoreRemainingDays(
  store: Pick<DbStore, 'planType' | 'expiresAt'>
): number | null {
  if (store.planType === 'unlimited' || !store.expiresAt) return null;
  const ts = Date.parse(store.expiresAt);
  if (!Number.isFinite(ts)) return null;
  return Math.ceil((ts - Date.now()) / (24 * 60 * 60 * 1000));
}

function toIsoString(val: unknown): string | null {
  if (!val) return null;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: unknown }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && !Number.isNaN(Date.parse(val))) {
    return val;
  }
  return null;
}

function mapStoreDoc(id: string, s: Record<string, unknown>, fallbackName = ''): DbStore {
  const validPlans: StorePlanType[] = [
    '7_days',
    '1_month',
    '3_months',
    '6_months',
    '12_months',
    'unlimited',
  ];
  const rawPlan = typeof s.planType === 'string' ? s.planType : '';
  const planType = validPlans.includes(rawPlan as StorePlanType)
    ? (rawPlan as StorePlanType)
    : null;
  return {
    id,
    name: String(s.name ?? fallbackName),
    ownerUid: String(s.ownerUid ?? ''),
    ownerEmail: String(s.ownerEmail ?? ''),
    status: (s.status as AccountStatus) ?? 'Menunggu',
    tagline: String(s.tagline ?? 'Servis HP, Laptop & Elektronik'),
    phone: String(s.phone ?? ''),
    address: String(s.address ?? ''),
    defaultWarranty: String(s.defaultWarranty ?? '30 Hari'),
    receiptFooter: String(
      s.receiptFooter ?? 'Terima kasih telah mempercayakan servis di toko kami.'
    ),
    businessType: normalizeBusinessType(s.businessType),
    planType,
    expiresAt: toIsoString(s.expiresAt),
    adminNote: typeof s.adminNote === 'string' ? s.adminNote : '',
    sheetId: typeof s.sheetId === 'string' ? s.sheetId : '',
    sheetTitle: typeof s.sheetTitle === 'string' ? s.sheetTitle : '',
    sheetUrl: typeof s.sheetUrl === 'string' ? s.sheetUrl : '',
    sheetLastSyncedAt: typeof s.sheetLastSyncedAt === 'string' ? s.sheetLastSyncedAt : '',
    appsScriptUrl: typeof s.appsScriptUrl === 'string' ? s.appsScriptUrl : '',
    appsScriptSecret:
      typeof s.appsScriptSecret === 'string' ? s.appsScriptSecret : '',
    createdAt: toIsoString(s.createdAt) ?? undefined,
  };
}

export interface DbStore {
  id: string;
  name: string;
  ownerUid: string;
  ownerEmail: string;
  status: AccountStatus;
  tagline: string;
  phone: string;
  address: string;
  defaultWarranty: string;
  receiptFooter: string;
  businessType?: StoreBusinessType;
  planType?: StorePlanType | null;
  expiresAt?: string | null;
  adminNote?: string;
  sheetId?: string;
  sheetTitle?: string;
  sheetUrl?: string;
  sheetLastSyncedAt?: string;
  appsScriptUrl?: string;
  appsScriptSecret?: string;
  createdAt?: string;
}

export interface DbStoreMember {
  uid: string;
  storeId: string;
  email: string;
  displayName: string;
  whatsapp: string;
  role: Exclude<UserRole, 'super_admin'>;
  status: Exclude<AccountStatus, 'Menunggu'>;
}

export interface DbMemberInvite {
  id: string;
  storeId: string;
  storeName: string;
  ownerUid: string;
  email: string;
  displayName: string;
  whatsapp: string;
  role: 'pengguna';
  status: 'Diundang' | 'Dipakai' | 'Dibatalkan';
}

export type ResolvedAccountState =
  | { kind: 'signed_out' }
  | { kind: 'needs_store_onboarding'; user: User }
  | { kind: 'pending_store'; user: User; profile: DbUserProfile; store: DbStore }
  | { kind: 'expired_store'; user: User; profile: DbUserProfile; store: DbStore }
  | { kind: 'blocked'; user: User; profile: DbUserProfile; store: DbStore | null }
  | { kind: 'ready'; user: User; profile: DbUserProfile; store: DbStore | null };

export function subscribePosAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGooglePos(): Promise<User> {
  const { user } = await googleSignIn(
    getRememberMePreference(),
    false,
    undefined,
    { requireAccessToken: false }
  );
  return user;
}

export async function signOutPos(): Promise<void> {
  clearAccessToken();
  await auth.signOut();
}

export async function fetchPlatformRequireApproval(): Promise<boolean> {
  const path = 'settings/platform';
  try {
    const snap = await getDoc(doc(db, 'settings', 'platform'));
    if (!snap.exists()) return true;
    return snap.data().requireApproval === true;
  } catch (error) {
    // Allow non-admin fallback cleanly if uncreated
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      return true;
    }
    return true;
  }
}

export async function updatePlatformRequireApproval(
  requireApproval: boolean
): Promise<void> {
  const path = 'settings/platform';
  try {
    await setDoc(doc(db, 'settings', 'platform'), {
      requireApproval,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

const inFlightResolutions = new Map<string, Promise<ResolvedAccountState>>();

export function resolvePosAccount(user: User): Promise<ResolvedAccountState> {
  const existing = inFlightResolutions.get(user.uid);
  if (existing) return existing;

  const task = resolvePosAccountInternal(user).finally(() => {
    inFlightResolutions.delete(user.uid);
  });
  inFlightResolutions.set(user.uid, task);
  return task;
}

async function resolvePosAccountInternal(user: User): Promise<ResolvedAccountState> {
  const email = (user.email ?? '').trim().toLowerCase();
  const isBootstrappedSuperAdmin =
    email === SUPER_ADMIN_EMAIL && user.emailVerified;

  // 1. Check existing profile doc
  const userPath = `users/${user.uid}`;
  let profileSnap;
  try {
    profileSnap = await getDoc(doc(db, 'users', user.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (profileSnap.exists()) {
    const data = profileSnap.data();
    const profile: DbUserProfile = {
      uid: user.uid,
      email: String(data.email ?? email),
      displayName: String(data.displayName ?? user.displayName ?? email),
      whatsapp: String(data.whatsapp ?? ''),
      storeId: String(data.storeId ?? ''),
      storeName: String(data.storeName ?? ''),
      role: (data.role as UserRole) ?? 'pengguna',
      status: (data.status as AccountStatus) ?? 'Menunggu',
    };

    if (profile.role === 'super_admin' || isBootstrappedSuperAdmin) {
      return {
        kind: 'ready',
        user,
        profile: { ...profile, role: 'super_admin', status: 'Aktif' },
        store: null,
      };
    }

    const storePath = `stores/${profile.storeId}`;
    const memberPath = `stores/${profile.storeId}/members/${user.uid}`;
    try {
      const [storeSnap, memberSnap] = await Promise.all([
        getDoc(doc(db, 'stores', profile.storeId)),
        getDoc(doc(db, 'stores', profile.storeId, 'members', user.uid)),
      ]);
      if (!storeSnap.exists()) {
        return { kind: 'blocked', user, profile, store: null };
      }
      const store = mapStoreDoc(
        storeSnap.id,
        storeSnap.data() as Record<string, unknown>,
        profile.storeName
      );

      const memberStatus = memberSnap.exists()
        ? (memberSnap.data().status as AccountStatus)
        : 'Diblokir';

      if (store.status === 'Menunggu') {
        return { kind: 'pending_store', user, profile, store };
      }
      if (store.status === 'Diblokir' || memberStatus === 'Diblokir') {
        return { kind: 'blocked', user, profile, store };
      }
      if (isStoreExpired(store)) {
        return { kind: 'expired_store', user, profile, store };
      }
      return { kind: 'ready', user, profile, store };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `${storePath} / ${memberPath}`);
    }
  }

  // 2. First login as bootstrapped Super Admin (edie.pwo@gmail.com)
  if (isBootstrappedSuperAdmin) {
    const profileData = {
      uid: user.uid,
      email,
      displayName: clampStr(user.displayName || 'Super Admin', 80),
      whatsapp: '',
      storeId: SUPER_ADMIN_STORE_ID,
      storeName: 'Pusat (Penyedia POS)',
      role: 'super_admin' as const,
      status: 'Aktif' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'users', user.uid), profileData);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
    return {
      kind: 'ready',
      user,
      profile: {
        uid: user.uid,
        email,
        displayName: profileData.displayName,
        whatsapp: '',
        storeId: SUPER_ADMIN_STORE_ID,
        storeName: profileData.storeName,
        role: 'super_admin',
        status: 'Aktif',
      },
      store: null,
    };
  }

  // 3. Check if invited as employee ('pengguna') by an Admin Toko
  const inviteQueryPath = 'memberInvites';
  try {
    const inviteQ = query(
      collection(db, inviteQueryPath),
      where('email', '==', email),
      where('status', '==', 'Diundang'),
      limit(5)
    );
    const inviteSnap = await getDocs(inviteQ);
    if (!inviteSnap.empty) {
      const inviteDoc = inviteSnap.docs[0];
      const inv = inviteDoc.data();
      const storeId = String(inv.storeId);
      const storeName = String(inv.storeName);
      const displayName = clampStr(
        String(inv.displayName || user.displayName || email.split('@')[0]),
        80
      );
      const whatsapp = clampStr(String(inv.whatsapp || ''), 24);

      const batch = writeBatch(db);
      batch.update(doc(db, 'memberInvites', inviteDoc.id), {
        status: 'Dipakai',
        claimedByUid: user.uid,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'stores', storeId, 'members', user.uid), {
        uid: user.uid,
        storeId,
        email,
        displayName,
        whatsapp,
        role: 'pengguna',
        status: 'Aktif',
        inviteId: inviteDoc.id,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', user.uid), {
        uid: user.uid,
        email,
        displayName,
        whatsapp,
        storeId,
        storeName,
        role: 'pengguna',
        status: 'Aktif',
        inviteId: inviteDoc.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      return resolvePosAccountInternal(user);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, inviteQueryPath);
  }

  // 4. New store owner onboarding (needs store name + WA)
  return { kind: 'needs_store_onboarding', user };
}

export async function registerNewStore(params: {
  user: User;
  storeName: string;
  whatsapp: string;
  businessType?: StoreBusinessType;
}): Promise<ResolvedAccountState> {
  const { user } = params;
  const email = (user.email ?? '').trim().toLowerCase();
  const cleanName = clampStr(params.storeName.trim(), 80);
  const cleanWa = clampStr(params.whatsapp.trim(), 24);
  const businessType = normalizeBusinessType(params.businessType);
  const preset = getBusinessPreset(businessType);
  const displayName = clampStr(user.displayName || cleanName, 80);
  const storeId = sanitizeDocId(`store_${Date.now()}_${user.uid.slice(0, 6)}`);

  const requireApproval = await fetchPlatformRequireApproval();
  const initialStatus: AccountStatus = requireApproval ? 'Menunggu' : 'Aktif';

  const batch = writeBatch(db);
  batch.set(doc(db, 'stores', storeId), {
    name: cleanName,
    ownerUid: user.uid,
    ownerEmail: email,
    status: initialStatus,
    businessType,
    tagline: preset.defaultTagline,
    phone: cleanWa,
    address: '',
    defaultWarranty: preset.defaultWarranty,
    receiptFooter: clampStr(preset.defaultReceiptFooter(cleanName), 240),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'stores', storeId, 'members', user.uid), {
    uid: user.uid,
    storeId,
    email,
    displayName,
    whatsapp: cleanWa,
    role: 'admin_toko',
    status: 'Aktif',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', user.uid), {
    uid: user.uid,
    email,
    displayName,
    whatsapp: cleanWa,
    storeId,
    storeName: cleanName,
    role: 'admin_toko',
    status: initialStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stores/${storeId}`);
  }

  return resolvePosAccount(user);
}

export async function fetchAllStoresForSuperAdmin(): Promise<DbStore[]> {
  const path = 'stores';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapStoreDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateStoreStatusBySuperAdmin(
  storeId: string,
  ownerUid: string,
  status: AccountStatus
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'stores', storeId), {
    status,
    updatedAt: serverTimestamp(),
  });
  if (ownerUid) {
    batch.update(doc(db, 'users', ownerUid), {
      status,
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stores/${storeId}`);
  }
}

export async function updateStoreLicenseBySuperAdmin(params: {
  storeId: string;
  ownerUid: string;
  planType: StorePlanType;
  status?: AccountStatus;
  extendFromCurrent?: boolean;
  currentExpiresAt?: string | null;
}): Promise<{ expiresAt: string | null; status?: AccountStatus }> {
  const { storeId, ownerUid, planType, status, extendFromCurrent, currentExpiresAt } = params;
  const now = new Date();
  let base = now;
  if (extendFromCurrent && currentExpiresAt) {
    const parsed = Date.parse(currentExpiresAt);
    if (Number.isFinite(parsed) && parsed > now.getTime()) {
      base = new Date(parsed);
    }
  }
  const expiryDate = computeExpiryDate(planType, base);
  const storePatch: Record<string, unknown> = {
    planType,
    expiresAt: expiryDate ? Timestamp.fromDate(expiryDate) : null,
    updatedAt: serverTimestamp(),
  };
  if (status) {
    storePatch.status = status;
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'stores', storeId), storePatch);
  if (status && ownerUid) {
    batch.update(doc(db, 'users', ownerUid), {
      status,
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
    return { expiresAt: expiryDate ? expiryDate.toISOString() : null, status };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stores/${storeId}`);
  }
}

export async function updateStoreAdminNoteBySuperAdmin(
  storeId: string,
  adminNote: string
): Promise<void> {
  const path = `stores/${storeId}`;
  try {
    await updateDoc(doc(db, 'stores', storeId), {
      adminNote: clampStr(adminNote.trim(), 240),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateStoreBusinessTypeBySuperAdmin(
  storeId: string,
  businessType: StoreBusinessType
): Promise<void> {
  const path = `stores/${storeId}`;
  try {
    await updateDoc(doc(db, 'stores', storeId), {
      businessType,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStoreBySuperAdmin(store: DbStore): Promise<void> {
  const storePath = `stores/${store.id}`;
  try {
    const [memSnap, invSnap] = await Promise.all([
      getDocs(query(collection(db, storePath, 'members'), limit(100))),
      store.ownerUid
        ? getDocs(
            query(
              collection(db, 'memberInvites'),
              where('ownerUid', '==', store.ownerUid),
              limit(100)
            )
          )
        : Promise.resolve(null),
    ]);

    const batch = writeBatch(db);
    const deletedUserIds = new Set<string>();

    for (const mDoc of memSnap.docs) {
      batch.delete(mDoc.ref);
      const memberUid = String(mDoc.data().uid ?? mDoc.id);
      if (memberUid && !deletedUserIds.has(memberUid)) {
        deletedUserIds.add(memberUid);
        batch.delete(doc(db, 'users', memberUid));
      }
    }

    if (store.ownerUid && !deletedUserIds.has(store.ownerUid)) {
      deletedUserIds.add(store.ownerUid);
      batch.delete(doc(db, 'users', store.ownerUid));
    }

    if (invSnap) {
      for (const iDoc of invSnap.docs) {
        if (String(iDoc.data().storeId ?? '') === store.id) {
          batch.delete(iDoc.ref);
        }
      }
    }

    batch.delete(doc(db, 'stores', store.id));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, storePath);
  }
}

export async function saveStoreSheetLink(
  storeId: string,
  sheet: LinkedSpreadsheet | null
): Promise<void> {
  const path = `stores/${storeId}`;
  try {
    await updateDoc(doc(db, 'stores', storeId), {
      sheetId: sheet ? clampStr(sheet.id, 120) : '',
      sheetTitle: sheet ? clampStr(sheet.title, 120) : '',
      sheetUrl: sheet ? clampStr(sheet.url, 300) : '',
      sheetLastSyncedAt: sheet?.lastSyncedAt ? clampStr(sheet.lastSyncedAt, 40) : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveStoreAppsScriptConfig(
  storeId: string,
  config: { url: string; secret: string } | null,
  sheet?: LinkedSpreadsheet | null
): Promise<void> {
  const path = `stores/${storeId}`;
  try {
    await updateDoc(doc(db, 'stores', storeId), {
      appsScriptUrl: config ? clampStr(config.url, 300) : '',
      appsScriptSecret: config ? clampStr(config.secret, 120) : '',
      ...(sheet !== undefined
        ? {
            sheetId: sheet ? clampStr(sheet.id, 120) : '',
            sheetTitle: sheet ? clampStr(sheet.title, 120) : '',
            sheetUrl: sheet ? clampStr(sheet.url, 300) : '',
            sheetLastSyncedAt: sheet?.lastSyncedAt
              ? clampStr(sheet.lastSyncedAt, 40)
              : '',
          }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchStoreTeam(
  storeId: string,
  ownerUid: string
): Promise<{ members: DbStoreMember[]; invites: DbMemberInvite[] }> {
  const membersPath = `stores/${storeId}/members`;
  const invitesPath = 'memberInvites';
  try {
    const [memSnap, invSnap] = await Promise.all([
      getDocs(query(collection(db, membersPath), limit(100))),
      getDocs(
        query(
          collection(db, invitesPath),
          where('ownerUid', '==', ownerUid),
          limit(100)
        )
      ),
    ]);

    const members: DbStoreMember[] = memSnap.docs.map((d) => {
      const m = d.data();
      return {
        uid: String(m.uid ?? d.id),
        storeId: String(m.storeId ?? storeId),
        email: String(m.email ?? ''),
        displayName: String(m.displayName ?? ''),
        whatsapp: String(m.whatsapp ?? ''),
        role: (m.role as Exclude<UserRole, 'super_admin'>) ?? 'pengguna',
        status: (m.status as Exclude<AccountStatus, 'Menunggu'>) ?? 'Aktif',
      };
    });

    const invites: DbMemberInvite[] = invSnap.docs
      .map((d) => {
        const i = d.data();
        return {
          id: d.id,
          storeId: String(i.storeId ?? ''),
          storeName: String(i.storeName ?? ''),
          ownerUid: String(i.ownerUid ?? ''),
          email: String(i.email ?? ''),
          displayName: String(i.displayName ?? ''),
          whatsapp: String(i.whatsapp ?? ''),
          role: 'pengguna' as const,
          status:
            (i.status as 'Diundang' | 'Dipakai' | 'Dibatalkan') ?? 'Diundang',
        };
      })
      .filter((i) => i.storeId === storeId && i.status === 'Diundang');

    return { members, invites };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, membersPath);
  }
}

export async function inviteEmployeeToStore(params: {
  storeId: string;
  storeName: string;
  ownerUid: string;
  email: string;
  displayName: string;
  whatsapp: string;
}): Promise<DbMemberInvite> {
  const cleanEmail = clampStr(params.email.trim().toLowerCase(), 160);
  const cleanName = clampStr(params.displayName.trim(), 80);
  const cleanWa = clampStr(params.whatsapp.trim(), 24);
  const inviteId = sanitizeDocId(`inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const path = `memberInvites/${inviteId}`;
  try {
    await setDoc(doc(db, 'memberInvites', inviteId), {
      storeId: params.storeId,
      storeName: clampStr(params.storeName, 80),
      ownerUid: params.ownerUid,
      email: cleanEmail,
      displayName: cleanName,
      whatsapp: cleanWa,
      role: 'pengguna',
      status: 'Diundang',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: inviteId,
      storeId: params.storeId,
      storeName: params.storeName,
      ownerUid: params.ownerUid,
      email: cleanEmail,
      displayName: cleanName,
      whatsapp: cleanWa,
      role: 'pengguna',
      status: 'Diundang',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cancelEmployeeInvite(inviteId: string): Promise<void> {
  const path = `memberInvites/${inviteId}`;
  try {
    await updateDoc(doc(db, 'memberInvites', inviteId), {
      status: 'Dibatalkan',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateEmployeeMemberStatus(
  storeId: string,
  memberUid: string,
  status: Exclude<AccountStatus, 'Menunggu'>
): Promise<void> {
  const path = `stores/${storeId}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, 'stores', storeId, 'members', memberUid), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Cloud POS Data (scoped per storeId) ---

export async function loadStorePosData(storeId: string): Promise<{
  intakes: IntakeRecord[];
  stocks: StockItem[];
  purchaseOrders: PurchaseOrder[];
  transactions: SavedTransaction[];
}> {
  const basePath = `stores/${storeId}`;
  try {
    const [inSnap, stSnap, poSnap, txSnap] = await Promise.all([
      getDocs(query(collection(db, basePath, 'intakes'), limit(200))),
      getDocs(query(collection(db, basePath, 'stocks'), limit(200))),
      getDocs(query(collection(db, basePath, 'purchaseOrders'), limit(200))),
      getDocs(query(collection(db, basePath, 'transactions'), limit(200))),
    ]);

    const intakes: IntakeRecord[] = inSnap.docs.map((d) => {
      const r = d.data();
      return {
        id: d.id,
        ticketNo: String(r.ticketNo ?? ''),
        receivedAt: String(r.receivedAt ?? ''),
        customerName: String(r.customerName ?? ''),
        customerPhone: String(r.customerPhone ?? ''),
        deviceKind: r.deviceKind as IntakeRecord['deviceKind'],
        deviceModel: String(r.deviceModel ?? ''),
        serialOrImei: String(r.serialOrImei ?? ''),
        complaint: String(r.complaint ?? ''),
        physicalCondition: String(r.physicalCondition ?? ''),
        accessories: Array.isArray(r.accessories) ? r.accessories.map(String) : [],
        estimatedCost: safeNonNeg(r.estimatedCost),
        deposit: safeNonNeg(r.deposit),
        estimatedDone: String(r.estimatedDone ?? ''),
        status: r.status as IntakeRecord['status'],
      };
    });

    const stocks: StockItem[] = stSnap.docs.map((d) => {
      const s = d.data();
      return {
        id: d.id,
        sku: String(s.sku ?? ''),
        name: String(s.name ?? ''),
        category: s.category as StockItem['category'],
        buyPrice: safeNonNeg(s.buyPrice),
        sellPrice: safeNonNeg(s.sellPrice),
        quantity: safeNonNeg(s.quantity),
        minStock: safeNonNeg(s.minStock),
        updatedAt:
          s.updatedAt && typeof s.updatedAt.toDate === 'function'
            ? s.updatedAt.toDate().toISOString()
            : new Date().toISOString(),
      };
    });

    const purchaseOrders: PurchaseOrder[] = poSnap.docs.map((d) => {
      const p = d.data();
      return {
        id: d.id,
        poNumber: String(p.poNumber ?? ''),
        createdAt: String(p.createdAt ?? ''),
        supplierName: String(p.supplierName ?? ''),
        supplierPhone: String(p.supplierPhone ?? ''),
        expectedDate: String(p.expectedDate ?? ''),
        status: p.status as PurchaseOrder['status'],
        notes: String(p.notes ?? ''),
        items: Array.isArray(p.items) ? (p.items as PurchaseOrder['items']) : [],
        totalCost: safeNonNeg(p.totalCost),
        ...(typeof p.receivedAt === 'string' ? { receivedAt: p.receivedAt } : {}),
      };
    });

    const transactions: SavedTransaction[] = txSnap.docs
      .map((d) => {
        const t = d.data();
        return {
          id: d.id,
          invoiceNo: String(t.invoiceNo ?? ''),
          createdAt: String(t.createdAt ?? ''),
          customerName: String(t.customerName ?? ''),
          customerPhone: String(t.customerPhone ?? ''),
          deviceKind: t.deviceKind as SavedTransaction['deviceKind'],
          deviceDetail: String(t.deviceDetail ?? ''),
          warranty: String(t.warranty ?? '30 Hari'),
          paymentMethod: t.paymentMethod as SavedTransaction['paymentMethod'],
          paymentStatus: t.paymentStatus as SavedTransaction['paymentStatus'],
          items: Array.isArray(t.items) ? (t.items as SavedTransaction['items']) : [],
          subtotal: safeNonNeg(t.subtotal),
          discount: safeNonNeg(t.discount),
          total: safeNonNeg(t.total),
          paidAmount: safeNonNeg(t.paidAmount),
          remainingBalance: safeNonNeg(t.remainingBalance),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return { intakes, stocks, purchaseOrders, transactions };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, basePath);
  }
}

export async function saveStoreIntake(storeId: string, record: IntakeRecord): Promise<void> {
  const id = sanitizeDocId(record.id);
  const path = `stores/${storeId}/intakes/${id}`;
  try {
    await setDoc(doc(db, 'stores', storeId, 'intakes', id), {
      storeId,
      ticketNo: clampStr(record.ticketNo, 48),
      receivedAt: clampStr(record.receivedAt, 40),
      customerName: clampStr(record.customerName, 100),
      customerPhone: clampStr(record.customerPhone, 30),
      deviceKind: record.deviceKind,
      deviceModel: clampStr(record.deviceModel, 120),
      serialOrImei: clampStr(record.serialOrImei, 64),
      complaint: clampStr(record.complaint, 400),
      physicalCondition: clampStr(record.physicalCondition, 240),
      accessories: record.accessories.slice(0, 20).map((a) => clampStr(a, 60)),
      estimatedCost: safeNonNeg(record.estimatedCost),
      deposit: safeNonNeg(record.deposit),
      estimatedDone: clampStr(record.estimatedDone, 40),
      status: record.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStoreIntake(storeId: string, intakeId: string): Promise<void> {
  const id = sanitizeDocId(intakeId);
  try {
    await deleteDoc(doc(db, 'stores', storeId, 'intakes', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stores/${storeId}/intakes/${id}`);
  }
}

export async function saveStoreStock(storeId: string, item: StockItem): Promise<void> {
  const id = sanitizeDocId(item.id);
  const path = `stores/${storeId}/stocks/${id}`;
  try {
    await setDoc(doc(db, 'stores', storeId, 'stocks', id), {
      storeId,
      sku: clampStr(item.sku, 40),
      name: clampStr(item.name, 120),
      category: item.category,
      buyPrice: safeNonNeg(item.buyPrice),
      sellPrice: safeNonNeg(item.sellPrice),
      quantity: safeNonNeg(item.quantity),
      minStock: safeNonNeg(item.minStock),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStoreStock(storeId: string, stockId: string): Promise<void> {
  const id = sanitizeDocId(stockId);
  try {
    await deleteDoc(doc(db, 'stores', storeId, 'stocks', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stores/${storeId}/stocks/${id}`);
  }
}

export async function saveStorePurchaseOrder(
  storeId: string,
  po: PurchaseOrder
): Promise<void> {
  const id = sanitizeDocId(po.id);
  const path = `stores/${storeId}/purchaseOrders/${id}`;
  try {
    await setDoc(doc(db, 'stores', storeId, 'purchaseOrders', id), {
      storeId,
      poNumber: clampStr(po.poNumber, 48),
      createdAt: clampStr(po.createdAt, 40),
      supplierName: clampStr(po.supplierName, 120),
      supplierPhone: clampStr(po.supplierPhone, 30),
      expectedDate: clampStr(po.expectedDate, 40),
      status: po.status,
      notes: clampStr(po.notes, 400),
      items: po.items.slice(0, 100),
      totalCost: safeNonNeg(po.totalCost),
      ...(po.receivedAt ? { receivedAt: clampStr(po.receivedAt, 40) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStorePurchaseOrder(storeId: string, poId: string): Promise<void> {
  const id = sanitizeDocId(poId);
  try {
    await deleteDoc(doc(db, 'stores', storeId, 'purchaseOrders', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stores/${storeId}/purchaseOrders/${id}`);
  }
}

export async function saveStoreTransaction(
  storeId: string,
  tx: SavedTransaction
): Promise<void> {
  const id = sanitizeDocId(tx.id);
  const path = `stores/${storeId}/transactions/${id}`;
  try {
    await setDoc(doc(db, 'stores', storeId, 'transactions', id), {
      storeId,
      invoiceNo: clampStr(tx.invoiceNo, 48),
      createdAt: clampStr(tx.createdAt, 40),
      customerName: clampStr(tx.customerName, 100),
      customerPhone: clampStr(tx.customerPhone, 30),
      deviceKind: tx.deviceKind,
      deviceDetail: clampStr(tx.deviceDetail, 240),
      warranty: clampStr(tx.warranty, 40),
      paymentMethod: tx.paymentMethod,
      paymentStatus: tx.paymentStatus,
      items: tx.items.slice(0, 100),
      subtotal: safeNonNeg(tx.subtotal),
      discount: safeNonNeg(tx.discount),
      total: safeNonNeg(tx.total),
      paidAmount: safeNonNeg(tx.paidAmount),
      remainingBalance: safeNonNeg(tx.remainingBalance),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function settleStoreTransaction(
  storeId: string,
  tx: SavedTransaction
): Promise<void> {
  const id = sanitizeDocId(tx.id);
  const path = `stores/${storeId}/transactions/${id}`;
  try {
    await updateDoc(doc(db, 'stores', storeId, 'transactions', id), {
      paymentStatus: 'Lunas',
      paidAmount: safeNonNeg(tx.total),
      remainingBalance: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStoreTransaction(storeId: string, txId: string): Promise<void> {
  const id = sanitizeDocId(txId);
  try {
    await deleteDoc(doc(db, 'stores', storeId, 'transactions', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stores/${storeId}/transactions/${id}`);
  }
}

export async function saveStoreProfileSettings(
  storeId: string,
  settings: PosShopSettings
): Promise<void> {
  const path = `stores/${storeId}`;
  try {
    await updateDoc(doc(db, 'stores', storeId), {
      name: clampStr(settings.shopName, 80),
      tagline: clampStr(settings.tagline, 120),
      phone: clampStr(settings.phone, 30),
      address: clampStr(settings.address, 240),
      defaultWarranty: clampStr(settings.defaultWarranty, 40),
      receiptFooter: clampStr(settings.receiptFooter, 240),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
