import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  CachedLicenseSession,
  CloudLicenseCodeRecord,
  CloudProLicenseRecord,
  GeneratedLicenseCodeItem,
} from '../types';
import { buildCloudLicenseSession, isValidEmailAddress, isValidLicenseCodeFormat } from '../utils/license';
import { cleanText } from '../utils/security';
import { auth, firestoreDb } from './googleAuth';

export const PRIMARY_ADMIN_EMAIL = 'reyvanscom@gmail.com';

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

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function parseFirestoreErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) return 'Terjadi kesalahan saat menghubungi layanan lisensi.';
  try {
    const parsed = JSON.parse(error.message) as Partial<FirestoreErrorInfo>;
    const raw = String(parsed.error || error.message);
    if (/permission|insufficient/i.test(raw)) {
      return 'Akses ditolak atau kode sudah digunakan oleh akun lain.';
    }
    if (/offline|unavailable|network/i.test(raw)) {
      return 'Perangkat sedang offline atau jaringan tidak stabil.';
    }
    return raw;
  } catch {
    return error.message || 'Terjadi kesalahan pada layanan lisensi.';
  }
}

export async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timestampToIso(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return null;
}

function toProLicenseRecord(id: string, data: Record<string, unknown>): CloudProLicenseRecord {
  const nowIso = new Date().toISOString();
  return {
    id,
    email: String(data.email || '').trim().toLowerCase(),
    status: data.status === 'dicabut' ? 'dicabut' : 'aktif',
    activationType: data.activationType === 'code' ? 'code' : 'direct',
    codeHash: String(data.codeHash || ''),
    activatedAt: timestampToIso(data.activatedAt) || nowIso,
    expiresAt: timestampToIso(data.expiresAt),
    note: String(data.note || ''),
    grantedBy: String(data.grantedBy || ''),
    updatedAt: timestampToIso(data.updatedAt) || nowIso,
  };
}

function toLicenseCodeRecord(id: string, data: Record<string, unknown>): CloudLicenseCodeRecord {
  const nowIso = new Date().toISOString();
  return {
    codeHash: String(data.codeHash || id),
    codeHint: String(data.codeHint || ''),
    durationDays: Number(data.durationDays) || 0,
    status:
      data.status === 'terpakai'
        ? 'terpakai'
        : data.status === 'dicabut'
          ? 'dicabut'
          : 'aktif',
    boundEmail: String(data.boundEmail || ''),
    boundEmailHash: String(data.boundEmailHash || ''),
    note: String(data.note || ''),
    createdBy: String(data.createdBy || ''),
    createdAt: timestampToIso(data.createdAt) || nowIso,
    claimedAt: timestampToIso(data.claimedAt),
    expiresAt: timestampToIso(data.expiresAt),
    updatedAt: timestampToIso(data.updatedAt) || nowIso,
  };
}

export async function checkIsAdminUser(uid?: string | null, email?: string | null): Promise<boolean> {
  const currentUser = auth.currentUser;
  const resolvedUid = uid || currentUser?.uid;
  const resolvedEmail = String(email || currentUser?.email || '')
    .trim()
    .toLowerCase();
  const isVerified = Boolean(currentUser?.emailVerified);

  if (!resolvedUid || !resolvedEmail || !isVerified) return false;
  if (resolvedEmail === PRIMARY_ADMIN_EMAIL) return true;

  const path = `admins/${resolvedUid}`;
  try {
    const snap = await getDoc(doc(firestoreDb, 'admins', resolvedUid));
    return snap.exists() && snap.data()?.role === 'admin';
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface CloudLicenseLookupResult {
  found: boolean;
  active: boolean;
  status?: 'aktif' | 'dicabut' | 'expired';
  session?: CachedLicenseSession;
  record?: CloudProLicenseRecord;
}

export async function fetchCloudLicenseForCurrentUser(): Promise<CloudLicenseLookupResult> {
  const user = auth.currentUser;
  const verifiedEmail = String(user?.email || '')
    .trim()
    .toLowerCase();
  if (!user || !user.emailVerified || !verifiedEmail) {
    return { found: false, active: false };
  }

  const path = 'pro_licenses';
  try {
    const q = query(
      collection(firestoreDb, path),
      where('email', '==', verifiedEmail),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) {
      return { found: false, active: false };
    }

    const docSnap = snap.docs[0];
    const record = toProLicenseRecord(docSnap.id, docSnap.data() as Record<string, unknown>);

    if (record.status === 'dicabut') {
      return { found: true, active: false, status: 'dicabut', record };
    }
    if (record.expiresAt) {
      const expMs = Date.parse(record.expiresAt);
      if (!Number.isNaN(expMs) && Date.now() > expMs) {
        return { found: true, active: false, status: 'expired', record };
      }
    }

    const session = buildCloudLicenseSession({
      licenseId: record.id,
      email: record.email,
      activationType: record.activationType,
      activatedAt: record.activatedAt,
      expiresAt: record.expiresAt,
    });

    return {
      found: true,
      active: true,
      status: 'aktif',
      session,
      record,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface CloudRedeemResult {
  foundInFirestore: boolean;
  ok: boolean;
  session?: CachedLicenseSession;
  error?: string;
}

export async function redeemCodeInFirestore(
  emailRaw: string,
  codeRaw: string
): Promise<CloudRedeemResult> {
  const user = auth.currentUser;
  const verifiedEmail = String(user?.email || '')
    .trim()
    .toLowerCase();
  const targetEmail = String(emailRaw || '').trim().toLowerCase();
  const normalizedCode = String(codeRaw || '').trim().toUpperCase();

  if (!isValidEmailAddress(targetEmail) || !isValidLicenseCodeFormat(normalizedCode)) {
    return { foundInFirestore: false, ok: false, error: 'Format email atau kode tidak valid.' };
  }

  if (!user || !user.emailVerified || !verifiedEmail) {
    return { foundInFirestore: false, ok: false };
  }

  if (verifiedEmail !== targetEmail) {
    return {
      foundInFirestore: true,
      ok: false,
      error: `Email harus sama dengan akun Google yang sedang login (${verifiedEmail}).`,
    };
  }

  const codeHash = await sha256Hex(normalizedCode);
  const codePath = `license_codes/${codeHash}`;
  let codeSnap;
  try {
    codeSnap = await getDoc(doc(firestoreDb, 'license_codes', codeHash));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, codePath);
  }

  if (!codeSnap.exists()) {
    return { foundInFirestore: false, ok: false };
  }

  const codeData = toLicenseCodeRecord(codeSnap.id, codeSnap.data() as Record<string, unknown>);

  if (codeData.status === 'dicabut') {
    return {
      foundInFirestore: true,
      ok: false,
      error: 'Kode lisensi ini telah dicabut oleh admin.',
    };
  }

  if (codeData.status === 'terpakai') {
    if (codeData.boundEmail === verifiedEmail) {
      const lookup = await fetchCloudLicenseForCurrentUser();
      if (lookup.active && lookup.session) {
        return { foundInFirestore: true, ok: true, session: lookup.session };
      }
      if (lookup.status === 'dicabut') {
        return {
          foundInFirestore: true,
          ok: false,
          error: 'Lisensi untuk akun ini telah dicabut oleh admin.',
        };
      }
      if (lookup.status === 'expired') {
        return {
          foundInFirestore: true,
          ok: false,
          error: 'Masa aktif kode lisensi ini telah berakhir.',
        };
      }
    }
    return {
      foundInFirestore: true,
      ok: false,
      error: 'Kode lisensi ini sudah terpakai dan terikat pada akun lain.',
    };
  }

  const emailHash = await sha256Hex(verifiedEmail);
  const expiresAtDate =
    codeData.durationDays > 0
      ? new Date(Date.now() + codeData.durationDays * 24 * 60 * 60 * 1000)
      : null;
  const expiresAtTimestamp = expiresAtDate ? Timestamp.fromDate(expiresAtDate) : null;
  const safeNote = cleanText(codeData.note || '', 240);

  const batch = writeBatch(firestoreDb);
  batch.update(doc(firestoreDb, 'license_codes', codeHash), {
    status: 'terpakai',
    boundEmail: verifiedEmail,
    boundEmailHash: emailHash,
    claimedAt: serverTimestamp(),
    expiresAt: expiresAtTimestamp,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(firestoreDb, 'pro_licenses', emailHash), {
    email: verifiedEmail,
    status: 'aktif',
    activationType: 'code',
    codeHash,
    activatedAt: serverTimestamp(),
    expiresAt: expiresAtTimestamp,
    note: safeNote,
    grantedBy: 'self_redeem',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pro_licenses/${emailHash}`);
  }

  const session = buildCloudLicenseSession({
    licenseId: emailHash,
    email: verifiedEmail,
    activationType: 'code',
    activatedAt: new Date().toISOString(),
    expiresAt: expiresAtDate ? expiresAtDate.toISOString() : null,
  });

  return { foundInFirestore: true, ok: true, session };
}

function generateReadableCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  let chars = '';
  for (let i = 0; i < 12; i += 1) {
    chars += alphabet[bytes[i] % alphabet.length];
  }
  return `JRN-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

export async function adminActivateDirectEmail(params: {
  email: string;
  durationDays: number;
  note?: string;
}): Promise<CloudProLicenseRecord> {
  const adminEmail = String(auth.currentUser?.email || '')
    .trim()
    .toLowerCase();
  const targetEmail = String(params.email || '')
    .trim()
    .toLowerCase();

  if (!isValidEmailAddress(targetEmail) || targetEmail.length > 160) {
    throw new Error('Alamat email Google tujuan tidak valid.');
  }

  const days = Math.max(0, Math.min(3650, Math.floor(Number(params.durationDays) || 0)));
  const note = cleanText(params.note || '', 240);
  const emailHash = await sha256Hex(targetEmail);
  const docRef = doc(firestoreDb, 'pro_licenses', emailHash);
  const path = `pro_licenses/${emailHash}`;

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const expiresAtDate =
    days > 0 ? new Date(Date.now() + days * 24 * 60 * 60 * 1000) : null;
  const expiresAtValue = expiresAtDate ? Timestamp.fromDate(expiresAtDate) : null;

  try {
    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        email: targetEmail,
        status: 'aktif',
        activationType: 'direct',
        codeHash: '',
        activatedAt: serverTimestamp(),
        expiresAt: expiresAtValue,
        note,
        grantedBy: adminEmail || PRIMARY_ADMIN_EMAIL,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        email: targetEmail,
        status: 'aktif',
        activationType: 'direct',
        codeHash: '',
        expiresAt: expiresAtValue,
        note,
        grantedBy: adminEmail || PRIMARY_ADMIN_EMAIL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existingSnap.exists() ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }

  const nowIso = new Date().toISOString();
  return {
    id: emailHash,
    email: targetEmail,
    status: 'aktif',
    activationType: 'direct',
    codeHash: '',
    activatedAt: existingSnap.exists()
      ? timestampToIso(existingSnap.data()?.activatedAt) || nowIso
      : nowIso,
    expiresAt: expiresAtDate ? expiresAtDate.toISOString() : null,
    note,
    grantedBy: adminEmail || PRIMARY_ADMIN_EMAIL,
    updatedAt: nowIso,
  };
}

export async function adminGenerateLicenseCodes(params: {
  count: number;
  durationDays: number;
  note?: string;
}): Promise<GeneratedLicenseCodeItem[]> {
  const adminEmail = String(auth.currentUser?.email || PRIMARY_ADMIN_EMAIL)
    .trim()
    .toLowerCase();
  const count = Math.max(1, Math.min(20, Math.floor(Number(params.count) || 1)));
  const durationDays = Math.max(0, Math.min(3650, Math.floor(Number(params.durationDays) || 0)));
  const note = cleanText(params.note || '', 240);

  const generated: GeneratedLicenseCodeItem[] = [];
  const batch = writeBatch(firestoreDb);

  for (let i = 0; i < count; i += 1) {
    const code = generateReadableCode();
    const codeHash = await sha256Hex(code);
    const codeHint = `JRN-****-****-${code.slice(-4)}`;
    generated.push({ code, codeHash, codeHint, durationDays, note });

    batch.set(doc(firestoreDb, 'license_codes', codeHash), {
      codeHash,
      codeHint,
      durationDays,
      status: 'aktif',
      boundEmail: '',
      boundEmailHash: '',
      note,
      createdBy: adminEmail,
      createdAt: serverTimestamp(),
      claimedAt: null,
      expiresAt: null,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'license_codes');
  }

  return generated;
}

export async function adminListProLicenses(maxRows = 100): Promise<CloudProLicenseRecord[]> {
  const path = 'pro_licenses';
  try {
    const q = query(
      collection(firestoreDb, path),
      orderBy('updatedAt', 'desc'),
      limit(Math.max(1, Math.min(200, maxRows)))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => toProLicenseRecord(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminListLicenseCodes(maxRows = 100): Promise<CloudLicenseCodeRecord[]> {
  const path = 'license_codes';
  try {
    const q = query(
      collection(firestoreDb, path),
      orderBy('createdAt', 'desc'),
      limit(Math.max(1, Math.min(200, maxRows)))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => toLicenseCodeRecord(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateProLicense(
  licenseId: string,
  patch: {
    status?: 'aktif' | 'dicabut';
    expiresAt?: Date | null;
    note?: string;
  }
): Promise<void> {
  const path = `pro_licenses/${licenseId}`;
  const adminEmail = String(auth.currentUser?.email || PRIMARY_ADMIN_EMAIL)
    .trim()
    .toLowerCase();
  const payload: Record<string, unknown> = {
    grantedBy: adminEmail,
    updatedAt: serverTimestamp(),
  };
  if (patch.status !== undefined) {
    payload.status = patch.status;
  }
  if (patch.expiresAt !== undefined) {
    payload.expiresAt = patch.expiresAt ? Timestamp.fromDate(patch.expiresAt) : null;
  }
  if (patch.note !== undefined) {
    payload.note = cleanText(patch.note, 240);
  }

  try {
    await updateDoc(doc(firestoreDb, 'pro_licenses', licenseId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateLicenseCode(
  codeHash: string,
  patch: {
    status?: 'aktif' | 'dicabut';
    unbindEmail?: boolean;
    note?: string;
  }
): Promise<void> {
  const path = `license_codes/${codeHash}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.unbindEmail) {
    payload.status = 'aktif';
    payload.boundEmail = '';
    payload.boundEmailHash = '';
    payload.claimedAt = null;
    payload.expiresAt = null;
  } else if (patch.status !== undefined) {
    payload.status = patch.status;
  }
  if (patch.note !== undefined) {
    payload.note = cleanText(patch.note, 240);
  }

  try {
    await updateDoc(doc(firestoreDb, 'license_codes', codeHash), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
