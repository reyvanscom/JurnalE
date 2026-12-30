import { APP_META, APPS_SCRIPT_URL } from '../config';
import type { DatabaseState, SheetName, SpreadsheetInfo, SyncOperation } from '../types';

export interface ApiResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export function validateScriptUrl(raw: string): { ok: boolean; normalized: string; error?: string } {
  const trimmed = String(raw || '').replace(/[\s\u200B-\u200D\uFEFF]+/g, '');
  if (!trimmed) {
    return { ok: false, normalized: '', error: 'URL Web App Google Apps Script wajib diisi.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      normalized: '',
      error: 'Format URL tidak valid. Salin URL lengkap yang dimulai dengan https://',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      normalized: '',
      error: 'URL Web App wajib menggunakan HTTPS.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'script.google.com' && host !== 'script.googleusercontent.com') {
    return {
      ok: false,
      normalized: '',
      error: 'Gunakan URL Web App Google Apps Script (script.google.com).',
    };
  }

  if (parsed.pathname.endsWith('/dev')) {
    return {
      ok: false,
      normalized: '',
      error: 'Gunakan URL deployment produksi yang berakhiran /exec, bukan /dev.',
    };
  }

  if (!parsed.pathname.endsWith('/exec')) {
    return {
      ok: false,
      normalized: '',
      error: 'URL Web App Google Apps Script harus berakhiran /exec.',
    };
  }

  return { ok: true, normalized: parsed.toString() };
}

export function isEnvConfiguredScriptUrl(): boolean {
  return String(APPS_SCRIPT_URL || '').trim().length > 0;
}

export function hasCustomScriptUrl(): boolean {
  if (typeof window === 'undefined') return false;
  return String(localStorage.getItem(APP_META.scriptUrlKey) || '').trim().length > 0;
}

export function getScriptUrl(): string {
  const envUrl = String(APPS_SCRIPT_URL || '').trim();
  if (envUrl) return envUrl;
  if (typeof window === 'undefined') return '';
  const stored = String(localStorage.getItem(APP_META.scriptUrlKey) || '').trim();
  if (!stored) return '';
  const check = validateScriptUrl(stored);
  return check.ok ? check.normalized : '';
}

export function saveScriptUrlLocal(raw: string): { ok: boolean; normalized: string; error?: string } {
  const check = validateScriptUrl(raw);
  if (!check.ok) return check;
  localStorage.setItem(APP_META.scriptUrlKey, check.normalized);
  return check;
}

export function clearScriptUrlLocal(): void {
  localStorage.removeItem(APP_META.scriptUrlKey);
}

export function isCloudConnected(): boolean {
  return getScriptUrl().length > 0;
}

async function diagnoseGetAccess(url: string): Promise<'json_ok' | 'html_login' | 'blocked'> {
  try {
    const res = await fetch(url, {
      method: 'GET',
      credentials: 'omit',
      redirect: 'follow',
    });
    const text = await res.text();
    try {
      const parsed = JSON.parse(text) as { ok?: boolean };
      if (parsed && parsed.ok === true) return 'json_ok';
      return 'html_login';
    } catch {
      return 'html_login';
    }
  } catch {
    return 'blocked';
  }
}

async function callBackend<T>(
  action: string,
  payload: Record<string, unknown> = {},
  overrideUrl?: string
): Promise<ApiResponse<T>> {
  const targetUrl = overrideUrl ? String(overrideUrl).trim() : getScriptUrl();
  if (!targetUrl) {
    return {
      ok: false,
      error: 'Google Drive belum dihubungkan. Tempelkan URL Web App Apps Script di menu Pengaturan.',
    };
  }

  const check = validateScriptUrl(targetUrl);
  if (!check.ok) {
    return {
      ok: false,
      error: check.error || 'URL Web App Google Apps Script tidak valid.',
    };
  }

  try {
    const response = await fetch(check.normalized, {
      method: 'POST',
      credentials: 'omit',
      // text/plain;charset=utf-8 mencegah CORS preflight pada Google Apps Script Web App
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({ action, payload }),
      redirect: 'follow',
    });

    if (!response.ok) {
      return {
        ok: false,
        error: `Google Apps Script mengembalikan status HTTP ${response.status}. Periksa kembali URL /exec dan akses deployment.`,
      };
    }

    const text = await response.text();
    let parsed: ApiResponse<T>;
    try {
      parsed = JSON.parse(text) as ApiResponse<T>;
    } catch {
      return {
        ok: false,
        error:
          'Google Apps Script masih mengembalikan halaman login/HTML (bukan JSON). Pastikan deployment memakai "Jalankan sebagai: Saya (Me)" dan "Siapa yang memiliki akses: Siapa saja (Anyone)", lalu gunakan URL /exec dari Penerapan baru.',
      };
    }

    if (
      parsed &&
      !parsed.ok &&
      typeof parsed.error === 'string' &&
      parsed.error.includes('Terjadi kendala saat mengakses Google Drive Anda')
    ) {
      return {
        ok: false,
        error:
          'Deployment Apps Script Anda masih menjalankan Code.gs versi lama (v1.0). Salin ulang Code.gs dan appsscript.json terbaru dari "Panduan & Kode Apps Script", tekan Ctrl+S, lalu klik Terapkan → Kelola penerapan → ikon pensil (Edit) → ubah Versi menjadi "Versi baru" → Terapkan.',
      };
    }

    return parsed;
  } catch {
    if (action === 'ping') {
      const diag = await diagnoseGetAccess(check.normalized);
      if (diag === 'json_ok') {
        return {
          ok: false,
          error:
            'Koneksi GET berhasil tetapi permintaan POST diblokir oleh browser/ekstensi. Coba buka JurnalE di tab browser biasa (bukan pratinjau) atau nonaktifkan pemblokir iklan/ekstensi privasi untuk script.google.com.',
        };
      }
      if (diag === 'html_login') {
        return {
          ok: false,
          error:
            'URL /exec masih meminta login Google (belum publik). Di editor Apps Script, pastikan appsscript.json sudah diperbarui, lalu klik Terapkan → Penerapan baru → Aplikasi web → Jalankan sebagai: Saya (Me) & Siapa yang memiliki akses: Siapa saja (Anyone).',
        };
      }
    }
    return {
      ok: false,
      error:
        'Browser memblokir koneksi ke script.google.com (CORS / masih meminta login). Pastikan appsscript.json sudah diperbarui ke USER_DEPLOYING + ANYONE_ANONYMOUS, buat Penerapan baru (Jalankan sebagai: Saya, Akses: Siapa saja), dan matikan pemblokir iklan bila aktif.',
    };
  }
}

export async function apiPing(overrideUrl?: string) {
  return callBackend<SpreadsheetInfo>('ping', {}, overrideUrl);
}

export async function apiGetBootstrap(overrideUrl?: string) {
  return callBackend<{
    spreadsheet: SpreadsheetInfo;
    sheets: Partial<DatabaseState>;
  }>('getBootstrap', {}, overrideUrl);
}

export async function apiSaveRecord(sheet: SheetName, record: Record<string, unknown>) {
  return callBackend<{ saved: number; skipped: number }>('saveRecord', {
    sheet,
    record,
  });
}

export async function apiDeleteRecord(sheet: SheetName, id: string) {
  return callBackend<{ deleted: boolean }>('deleteRecord', {
    sheet,
    id,
  });
}

export async function apiBulkSave(operations: SyncOperation[]) {
  return callBackend<{
    summary: { saved: number; skipped: number; deleted: number };
    spreadsheet: SpreadsheetInfo;
  }>('bulkSave', { operations });
}

export async function apiImportStudents(students: Record<string, unknown>[]) {
  return callBackend<{ saved: number; skipped: number }>('importStudents', { students });
}

export async function apiGetSpreadsheetInfo() {
  return callBackend<SpreadsheetInfo>('getSpreadsheetInfo');
}

export async function apiUploadPhoto(params: {
  fileName: string;
  mimeType: string;
  base64Data: string;
  folderName?: 'Foto Jurnal' | 'Foto Profil';
}) {
  return callBackend<{
    fileId: string;
    viewUrl: string;
    webViewLink: string;
  }>('uploadPhoto', params);
}
