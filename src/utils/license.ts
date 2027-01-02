import { APP_META, LICENSE_API_URL } from '../config';
import type { CachedLicenseSession, Kelas, LicenseStateSummary, Siswa } from '../types';
import { cleanText, safeJsonParse } from './security';

export const OFFLINE_GRACE_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari
export const DAILY_VERIFY_INTERVAL_MS = 24 * 60 * 60 * 1000; // Maksimal 1x sehari

export const FREE_MAX_CLASSES = 4;
export const FREE_MAX_STUDENTS_PER_CLASS = 40;

interface SignedTokenPayload {
  v?: number;
  tier?: string;
  email?: string;
  code_hash?: string;
  activated_at?: string;
  verified_at?: string;
  token_exp?: string;
  expires_at?: string | null;
}

interface LicenseApiResponse {
  ok?: boolean;
  valid?: boolean;
  tier?: string;
  status?: string;
  token?: string;
  error?: string;
  license?: {
    email?: string;
    tier?: string;
    status?: string;
    activated_at?: string;
    last_verified_at?: string;
    token_exp?: string;
    expires_at?: string | null;
  };
}

export function validateLicenseApiUrl(rawUrl: string): { ok: boolean; url: string; error?: string } {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return {
      ok: false,
      url: '',
      error:
        'Layanan aktivasi lisensi belum dikonfigurasi oleh pemilik aplikasi. Aplikasi tetap dapat digunakan dalam Paket Gratis.',
    };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { ok: false, url: '', error: 'Alamat layanan aktivasi tidak valid.' };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return { ok: false, url: '', error: 'Alamat layanan aktivasi tidak valid.' };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return { ok: false, url: '', error: 'Alamat layanan aktivasi tidak valid.' };
  }
}

export function normalizeActivationCodeInput(raw: string): string {
  const upper = String(raw || '').toUpperCase();
  const alnum = upper.replace(/[^A-Z0-9]/g, '');
  if (!alnum) return '';
  if (upper === 'J' || upper === 'JR' || upper === 'JRN') return upper;
  const body = alnum.startsWith('JRN') ? alnum.slice(3, 15) : alnum.slice(0, 12);
  const chunks: string[] = [];
  for (let i = 0; i < body.length; i += 4) {
    chunks.push(body.slice(i, i + 4));
  }
  return chunks.length > 0 ? `JRN-${chunks.join('-')}` : 'JRN-';
}

export function isValidLicenseCodeFormat(raw: string): boolean {
  return /^JRN-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(String(raw || '').trim().toUpperCase());
}

export function isValidEmailAddress(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(raw || '').trim().toLowerCase());
}

function decodeBase64UrlText(input: string): string | null {
  try {
    const padded =
      input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function decodeSignedTokenPayload(token: string): SignedTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(parts[0]) || !/^[A-Za-z0-9_-]+$/.test(parts[1])) {
    return null;
  }
  const decoded = decodeBase64UrlText(parts[0]);
  if (!decoded) return null;
  const parsed = safeJsonParse<SignedTokenPayload>(decoded);
  if (!parsed || typeof parsed !== 'object' || !parsed.email || parsed.tier !== 'pro') {
    return null;
  }
  return parsed;
}

export const DRIVE_LICENSE_TOKEN_KEY = 'lisensi_pro_token';
export const DRIVE_LICENSE_EMAIL_KEY = 'lisensi_pro_email';

export function isCloudLicenseToken(token: string): boolean {
  return typeof token === 'string' && token.startsWith('cloud:');
}

export function buildCloudLicenseSession(params: {
  licenseId: string;
  email: string;
  activationType?: 'direct' | 'code';
  activatedAt?: string;
  expiresAt?: string | null;
}): CachedLicenseSession {
  const nowIso = new Date().toISOString();
  const cleanEmail = String(params.email || '').trim().toLowerCase();
  return {
    token: `cloud:${params.licenseId}`,
    email: cleanEmail,
    tier: 'pro',
    status: 'aktif',
    source: 'cloud',
    activationType: params.activationType || 'direct',
    activated_at: cleanText(String(params.activatedAt || nowIso), 40),
    last_verified_at: cleanText(nowIso, 40),
    token_exp: cleanText(new Date(Date.now() + OFFLINE_GRACE_MS).toISOString(), 40),
    expires_at: params.expiresAt ?? null,
  };
}

export function buildSessionFromToken(token: string): CachedLicenseSession | null {
  if (!token || typeof token !== 'string') return null;
  const payload = decodeSignedTokenPayload(token);
  if (!payload) return null;

  const email = String(payload.email || '').trim().toLowerCase();
  if (!email || !isValidEmailAddress(email)) return null;

  const verifiedAt = cleanText(
    String(payload.verified_at || new Date().toISOString()),
    40
  );
  const activatedAt = cleanText(
    String(payload.activated_at || verifiedAt || new Date().toISOString()),
    40
  );
  const tokenExp = cleanText(
    String(payload.token_exp || new Date(Date.now() + OFFLINE_GRACE_MS).toISOString()),
    40
  );

  return {
    token: token.trim(),
    email,
    tier: 'pro',
    status: 'aktif',
    source: 'apps-script',
    activated_at: activatedAt,
    last_verified_at: verifiedAt,
    token_exp: tokenExp,
    expires_at: payload.expires_at ?? null,
  };
}

export function loadCachedLicenseSession(): CachedLicenseSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(APP_META.licenseCacheKey);
    if (!raw) return null;
    const parsed = safeJsonParse<Partial<CachedLicenseSession>>(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.token) return null;

    if (isCloudLicenseToken(parsed.token)) {
      const email = String(parsed.email || '').trim().toLowerCase();
      if (!email || !isValidEmailAddress(email)) return null;
      return {
        token: parsed.token,
        email,
        tier: 'pro',
        status: parsed.status === 'dicabut' ? 'dicabut' : 'aktif',
        source: 'cloud',
        activationType: parsed.activationType === 'code' ? 'code' : 'direct',
        activated_at: cleanText(String(parsed.activated_at || new Date().toISOString()), 40),
        last_verified_at: cleanText(
          String(parsed.last_verified_at || new Date().toISOString()),
          40
        ),
        token_exp: cleanText(String(parsed.token_exp || ''), 40),
        expires_at: parsed.expires_at ?? null,
      };
    }

    const payload = decodeSignedTokenPayload(parsed.token);
    if (!payload) return null;

    const email = String(payload.email || '').trim().toLowerCase();
    if (!email) return null;

    return {
      token: parsed.token,
      email,
      tier: 'pro',
      status: parsed.status === 'dicabut' ? 'dicabut' : 'aktif',
      source: 'apps-script',
      activated_at: cleanText(
        String(payload.activated_at || parsed.activated_at || new Date().toISOString()),
        40
      ),
      last_verified_at: cleanText(
        String(payload.verified_at || parsed.last_verified_at || new Date().toISOString()),
        40
      ),
      token_exp: cleanText(String(payload.token_exp || parsed.token_exp || ''), 40),
      expires_at: payload.expires_at ?? parsed.expires_at ?? null,
    };
  } catch {
    return null;
  }
}

export function saveCachedLicenseSession(session: CachedLicenseSession): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(APP_META.licenseCacheKey, JSON.stringify(session));
  } catch {
    // Abaikan jika penyimpanan penuh
  }
}

export function clearCachedLicenseSession(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(APP_META.licenseCacheKey);
    localStorage.removeItem(APP_META.licenseLastCheckKey);
  } catch {
    // Abaikan
  }
}

export function getLastDailyLicenseCheckMs(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(APP_META.licenseLastCheckKey);
    const n = Number(raw || '0');
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function recordDailyLicenseCheckMs(ts = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(APP_META.licenseLastCheckKey, String(ts));
  } catch {
    // Abaikan
  }
}

export function shouldRunDailyLicenseCheck(nowMs = Date.now()): boolean {
  const last = getLastDailyLicenseCheckMs();
  if (!last) return true;
  return nowMs - last >= DAILY_VERIFY_INTERVAL_MS;
}

export function evaluateLicenseSummary(
  session: CachedLicenseSession | null,
  isOnline: boolean,
  downgradeNotice?: { status: 'revoked' | 'expired' | 'grace_expired'; message: string } | null
): LicenseStateSummary {
  if (downgradeNotice) {
    return {
      tier: 'gratis',
      isPro: false,
      status: downgradeNotice.status,
      session: null,
      graceDaysLeft: 0,
      noticeMessage: downgradeNotice.message,
    };
  }

  if (!session || session.status !== 'aktif') {
    return {
      tier: 'gratis',
      isPro: false,
      status: session?.status === 'dicabut' ? 'revoked' : 'gratis',
      session: null,
      graceDaysLeft: 0,
    };
  }

  if (session.expires_at) {
    const expMs = Date.parse(session.expires_at);
    if (!Number.isNaN(expMs) && Date.now() > expMs) {
      return {
        tier: 'gratis',
        isPro: false,
        status: 'expired',
        session: null,
        graceDaysLeft: 0,
        noticeMessage:
          'Masa aktif lisensi Pro telah berakhir. Aplikasi otomatis kembali ke Paket Gratis dan seluruh data Anda tetap aman tersimpan.',
      };
    }
  }

  const verifiedMs = Date.parse(session.last_verified_at);
  const tokenExpMs = Date.parse(session.token_exp);
  const deadlineMs = !Number.isNaN(tokenExpMs)
    ? tokenExpMs
    : !Number.isNaN(verifiedMs)
      ? verifiedMs + OFFLINE_GRACE_MS
      : 0;
  const remainingMs = deadlineMs - Date.now();

  if (!deadlineMs || remainingMs <= 0) {
    return {
      tier: 'gratis',
      isPro: false,
      status: 'grace_expired',
      session: null,
      graceDaysLeft: 0,
      noticeMessage:
        'Masa tenggang offline 7 hari telah habis. Sambungkan internet untuk memeriksa status Pro, atau lanjutkan dengan Paket Gratis.',
    };
  }

  const graceDaysLeft = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
  return {
    tier: 'pro',
    isPro: true,
    status: isOnline ? 'pro_active' : 'pro_offline_grace',
    session,
    graceDaysLeft,
  };
}

function buildSessionFromApi(data: LicenseApiResponse): CachedLicenseSession | null {
  if (!data.token || !data.license?.email) return null;
  const payload = decodeSignedTokenPayload(data.token);
  if (!payload) return null;

  return {
    token: data.token,
    email: String(data.license.email).trim().toLowerCase(),
    tier: 'pro',
    status: 'aktif',
    activated_at: String(
      data.license.activated_at || payload.activated_at || new Date().toISOString()
    ),
    last_verified_at: String(data.license.last_verified_at || new Date().toISOString()),
    token_exp: String(
      data.license.token_exp || new Date(Date.now() + OFFLINE_GRACE_MS).toISOString()
    ),
    expires_at: data.license.expires_at ?? payload.expires_at ?? null,
  };
}

export async function activateLicenseApi(
  emailRaw: string,
  codeRaw: string
): Promise<{ ok: boolean; session?: CachedLicenseSession; status?: string; error?: string }> {
  const email = String(emailRaw || '').trim().toLowerCase();
  const code = String(codeRaw || '').trim().toUpperCase();

  if (!isValidEmailAddress(email) || !isValidLicenseCodeFormat(code)) {
    return { ok: false, error: 'Kode lisensi tidak dapat digunakan.' };
  }

  const urlCheck = validateLicenseApiUrl(LICENSE_API_URL);
  if (!urlCheck.ok) {
    return { ok: false, error: urlCheck.error };
  }

  try {
    const res = await fetch(urlCheck.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'activate',
        email,
        code,
      }),
    });

    if (!res.ok) {
      return { ok: false, error: 'Layanan aktivasi sedang sibuk. Coba lagi sesaat lagi.' };
    }

    const text = await res.text();
    const data = safeJsonParse<LicenseApiResponse>(text);
    if (!data || typeof data !== 'object') {
      return { ok: false, error: 'Respons server lisensi tidak dikenali.' };
    }

    if (!data.ok || !data.valid) {
      return {
        ok: false,
        status: data.status,
        error: data.error || 'Kode lisensi tidak dapat digunakan.',
      };
    }

    const session = buildSessionFromApi(data);
    if (!session) {
      return { ok: false, error: 'Token lisensi dari server tidak valid.' };
    }
    return { ok: true, session, status: 'aktif' };
  } catch {
    return {
      ok: false,
      error: 'Tidak dapat terhubung ke server lisensi. Pastikan koneksi internet aktif.',
    };
  }
}

export async function verifyLicenseApi(session: CachedLicenseSession): Promise<{
  ok: boolean;
  networkError?: boolean;
  session?: CachedLicenseSession;
  status?: string;
  error?: string;
}> {
  const urlCheck = validateLicenseApiUrl(LICENSE_API_URL);
  if (!urlCheck.ok) {
    return { ok: false, networkError: true, error: urlCheck.error };
  }

  try {
    const res = await fetch(urlCheck.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'verify',
        token: session.token,
        email: session.email,
      }),
    });

    if (!res.ok) {
      return {
        ok: false,
        networkError: true,
        error: 'Layanan lisensi sedang sibuk.',
      };
    }

    const text = await res.text();
    const data = safeJsonParse<LicenseApiResponse>(text);
    if (!data || typeof data !== 'object') {
      return { ok: false, networkError: true, error: 'Respons server lisensi tidak valid.' };
    }

    if (!data.ok || !data.valid) {
      return {
        ok: false,
        networkError: false,
        status: data.status,
        error: data.error || 'Lisensi Pro sudah tidak aktif. Aplikasi beralih ke Paket Gratis.',
      };
    }

    const refreshed = buildSessionFromApi(data);
    if (!refreshed) {
      return { ok: false, networkError: true, error: 'Token pembaruan lisensi tidak valid.' };
    }

    return { ok: true, session: refreshed, status: 'aktif' };
  } catch {
    return {
      ok: false,
      networkError: true,
      error: 'Tidak dapat menghubungi server lisensi (sedang offline).',
    };
  }
}

export function formatLicenseDateId(isoOrNull?: string | null): string {
  if (!isoOrNull) return 'Selamanya';
  const ms = Date.parse(isoOrNull);
  if (Number.isNaN(ms)) return 'Selamanya';
  return new Date(ms).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function canAddNewClass(classes: Kelas[], isPro: boolean): boolean {
  if (isPro) return true;
  return classes.length < FREE_MAX_CLASSES;
}

export function countStudentsInClass(students: Siswa[], kelasId: string): number {
  if (!kelasId) return 0;
  let count = 0;
  for (const s of students) {
    if (s.kelas_id === kelasId) count += 1;
  }
  return count;
}

export function canAddStudentsToClass(
  students: Siswa[],
  kelasId: string,
  additionalCount: number,
  isPro: boolean
): boolean {
  if (isPro || !kelasId || additionalCount <= 0) return true;
  return countStudentsInClass(students, kelasId) + additionalCount <= FREE_MAX_STUDENTS_PER_CLASS;
}
