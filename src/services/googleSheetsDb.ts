import type { DatabaseState, SheetName, SpreadsheetInfo, SyncOperation } from '../types';
import { nowISO } from '../utils/date';
import { clearInMemoryAccessToken, getAccessToken } from './googleAuth';

const FOLDER_NAME = 'JurnalE';
const SPREADSHEET_NAME = 'Database JurnalE';
const OAUTH_SHEET_ID_KEY = 'jurnale_oauth_sheet_id_v1';
const OAUTH_FOLDER_ID_KEY = 'jurnale_oauth_folder_id_v1';
const MAX_CELL_LENGTH = 45000;

export const SHEET_SCHEMAS: Record<SheetName, string[]> = {
  Profil: [
    'id',
    'nama_lengkap',
    'nama_panggilan',
    'jenis_kelamin',
    'nama_sekolah',
    'mata_pelajaran',
    'tema',
    'mode_gelap',
    'updated_at',
  ],
  Kelas: [
    'id',
    'nama_kelas',
    'tingkat',
    'rombel',
    'tahun_ajaran',
    'keterangan',
    'created_at',
    'updated_at',
  ],
  Siswa: [
    'id',
    'kelas_id',
    'nis',
    'nisn',
    'nama',
    'jenis_kelamin',
    'tanggal_lahir',
    'nama_orang_tua',
    'no_hp_orang_tua',
    'alamat',
    'status',
    'created_at',
    'updated_at',
  ],
  Jadwal: [
    'id',
    'hari',
    'jam_mulai',
    'jam_selesai',
    'kelas_id',
    'mata_pelajaran',
    'ruangan',
    'alarm_menit_sebelum',
    'alarm_aktif',
    'keterangan',
    'created_at',
    'updated_at',
  ],
  Absensi: [
    'id',
    'tanggal',
    'kelas_id',
    'mata_pelajaran',
    'siswa_id',
    'status',
    'keterangan',
    'created_at',
    'updated_at',
  ],
  Nilai: [
    'id',
    'kelas_id',
    'mata_pelajaran',
    'semester',
    'tahun_ajaran',
    'jenis',
    'judul',
    'tanggal',
    'siswa_id',
    'nilai',
    'created_at',
    'updated_at',
  ],
  Jurnal: [
    'id',
    'tanggal',
    'kelas_id',
    'mata_pelajaran',
    'jam_ke',
    'materi',
    'kegiatan',
    'catatan',
    'tindak_lanjut',
    'created_at',
    'updated_at',
  ],
  Ekstrakurikuler: [
    'id',
    'nama_kegiatan',
    'hari',
    'jam_mulai',
    'jam_selesai',
    'tempat',
    'keterangan',
    'created_at',
    'updated_at',
  ],
  AbsensiEkstra: [
    'id',
    'tanggal',
    'kegiatan_id',
    'siswa_id',
    'status',
    'keterangan',
    'created_at',
    'updated_at',
  ],
  Pengingat: [
    'id',
    'judul',
    'catatan',
    'tanggal',
    'jam',
    'pengulangan',
    'aktif',
    'created_at',
    'updated_at',
  ],
  WaliKelas: [
    'id',
    'kelas_id',
    'tahun_ajaran',
    'nama_wali',
    'keterangan',
    'created_at',
    'updated_at',
  ],
  CatatanWali: [
    'id',
    'tanggal',
    'kelas_id',
    'siswa_id',
    'kategori',
    'catatan',
    'tindak_lanjut',
    'status_tindak_lanjut',
    'created_at',
    'updated_at',
  ],
  KunjunganOrangTua: [
    'id',
    'tanggal',
    'kelas_id',
    'siswa_id',
    'jenis',
    'hasil',
    'tindak_lanjut',
    'created_at',
    'updated_at',
  ],
  CatatanRapor: [
    'id',
    'kelas_id',
    'siswa_id',
    'semester',
    'tahun_ajaran',
    'catatan',
    'created_at',
    'updated_at',
  ],
  Pengaturan: ['kunci', 'nilai', 'updated_at'],
};

const ALL_SHEET_NAMES = Object.keys(SHEET_SCHEMAS) as SheetName[];

export class OAuthUnauthorizedError extends Error {
  constructor(message = 'Sesi Google telah berakhir. Silakan masuk kembali dengan Google.') {
    super(message);
    this.name = 'OAuthUnauthorizedError';
  }
}

function getPrimaryKey(sheet: SheetName): 'id' | 'kunci' {
  return sheet === 'Pengaturan' ? 'kunci' : 'id';
}

function columnIndexToLetter(count: number): string {
  let n = count;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result || 'A';
}

function sanitizeCellForSheet(value: unknown): string | number {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return Number.isFinite(value) ? value : '';
  if (typeof value === 'object') {
    return JSON.stringify(value).slice(0, MAX_CELL_LENGTH);
  }
  const str = String(value).slice(0, MAX_CELL_LENGTH);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function unescapeCellFromSheet(value: unknown): unknown {
  if (typeof value === 'string' && /^'[=+\-@\t\r]/.test(value)) {
    return value.slice(1);
  }
  return value ?? '';
}

function parseTimestamp(iso: unknown): number {
  if (!iso) return 0;
  const ms = Date.parse(String(iso));
  return Number.isNaN(ms) ? 0 : ms;
}

export function getSavedOAuthSpreadsheetId(): string {
  if (typeof window === 'undefined') return '';
  return String(localStorage.getItem(OAUTH_SHEET_ID_KEY) || '').trim();
}

export function saveOAuthSpreadsheetId(id: string): void {
  if (typeof window === 'undefined') return;
  if (id) {
    localStorage.setItem(OAUTH_SHEET_ID_KEY, id);
  } else {
    localStorage.removeItem(OAUTH_SHEET_ID_KEY);
  }
}

export function clearOAuthDriveMetadata(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(OAUTH_SHEET_ID_KEY);
  localStorage.removeItem(OAUTH_FOLDER_ID_KEY);
}

async function googleFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  if (!token) {
    throw new OAuthUnauthorizedError('Sesi Google belum aktif. Klik Masuk dengan Google.');
  }

  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, {
    ...init,
    headers,
  });

  if (response.status === 401) {
    clearInMemoryAccessToken();
    throw new OAuthUnauthorizedError();
  }

  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const errObj = parsed as { error?: { message?: string; status?: string } } | null;
    const msg =
      errObj?.error?.message || `Permintaan ke Google gagal (HTTP ${response.status}).`;
    const error = new Error(msg) as Error & { status?: number };
    error.status = response.status;
    throw error;
  }

  return (parsed || {}) as T;
}

interface SpreadsheetMetaResponse {
  spreadsheetId: string;
  spreadsheetUrl?: string;
  properties?: { title?: string };
  sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
}

async function findOrCreateFolder(): Promise<string | null> {
  try {
    const savedId =
      typeof window !== 'undefined' ? localStorage.getItem(OAUTH_FOLDER_ID_KEY) : null;
    if (savedId) {
      try {
        const meta = await googleFetch<{ id?: string; trashed?: boolean }>(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(savedId)}?fields=id,trashed`
        );
        if (meta.id && !meta.trashed) {
          return meta.id;
        }
      } catch (err) {
        if (err instanceof OAuthUnauthorizedError) throw err;
      }
    }

    const q = `name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;
    const listRes = await googleFetch<{ files?: Array<{ id: string; name: string }> }>(
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=5`
    );
    if (listRes.files && listRes.files.length > 0) {
      const folderId = listRes.files[0].id;
      if (typeof window !== 'undefined') {
        localStorage.setItem(OAUTH_FOLDER_ID_KEY, folderId);
      }
      return folderId;
    }

    const created = await googleFetch<{ id: string }>(
      'https://www.googleapis.com/drive/v3/files?fields=id',
      {
        method: 'POST',
        body: JSON.stringify({
          name: FOLDER_NAME,
          mimeType: 'application/vnd.google-apps.folder',
        }),
      }
    );
    if (created.id && typeof window !== 'undefined') {
      localStorage.setItem(OAUTH_FOLDER_ID_KEY, created.id);
    }
    return created.id || null;
  } catch (err) {
    if (err instanceof OAuthUnauthorizedError) throw err;
    return null;
  }
}

async function ensureSchema(meta: SpreadsheetMetaResponse): Promise<void> {
  const existingSheets = meta.sheets || [];
  const existingTitles = new Set(
    existingSheets.map((s) => s.properties?.title || '').filter(Boolean)
  );
  const missingSheets = ALL_SHEET_NAMES.filter((name) => !existingTitles.has(name));

  if (missingSheets.length > 0) {
    const addRequests = missingSheets.map((title) => ({
      addSheet: {
        properties: {
          title,
          gridProperties: { frozenRowCount: 1 },
        },
      },
    }));

    await googleFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(meta.spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        body: JSON.stringify({ requests: addRequests }),
      }
    );

    const headerUpdates = missingSheets.map((name) => {
      const cols = SHEET_SCHEMAS[name];
      const endCol = columnIndexToLetter(cols.length);
      return {
        range: `'${name}'!A1:${endCol}1`,
        majorDimension: 'ROWS',
        values: [cols],
      };
    });

    await googleFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(meta.spreadsheetId)}/values:batchUpdate`,
      {
        method: 'POST',
        body: JSON.stringify({
          valueInputOption: 'RAW',
          data: headerUpdates,
        }),
      }
    );
  }
}

async function findExistingSpreadsheetInDrive(): Promise<string | null> {
  const q = `name='${SPREADSHEET_NAME}' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`;
  const listRes = await googleFetch<{ files?: Array<{ id: string; name: string }> }>(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&orderBy=modifiedTime desc&pageSize=5`
  );
  return listRes.files?.[0]?.id || null;
}

async function createFreshSpreadsheet(): Promise<SpreadsheetMetaResponse> {
  const folderId = await findOrCreateFolder();

  const created = await googleFetch<SpreadsheetMetaResponse>(
    'https://sheets.googleapis.com/v4/spreadsheets',
    {
      method: 'POST',
      body: JSON.stringify({
        properties: {
          title: SPREADSHEET_NAME,
          locale: 'id_ID',
        },
        sheets: ALL_SHEET_NAMES.map((title) => ({
          properties: {
            title,
            gridProperties: { frozenRowCount: 1 },
          },
        })),
      }),
    }
  );

  // Tulis baris header untuk ke-15 tab dalam satu batchUpdate
  const headerUpdates = ALL_SHEET_NAMES.map((name) => {
    const cols = SHEET_SCHEMAS[name];
    const endCol = columnIndexToLetter(cols.length);
    return {
      range: `'${name}'!A1:${endCol}1`,
      majorDimension: 'ROWS',
      values: [cols],
    };
  });

  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(created.spreadsheetId)}/values:batchUpdate`,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: headerUpdates,
      }),
    }
  );

  // Pindahkan ke dalam folder "JurnalE" jika tersedia
  if (folderId) {
    try {
      const fileMeta = await googleFetch<{ parents?: string[] }>(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(created.spreadsheetId)}?fields=parents`
      );
      const prevParents = (fileMeta.parents || []).join(',');
      const params = new URLSearchParams({
        addParents: folderId,
        fields: 'id,parents',
      });
      if (prevParents) params.set('removeParents', prevParents);
      await googleFetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(created.spreadsheetId)}?${params.toString()}`,
        { method: 'PATCH' }
      );
    } catch (err) {
      if (err instanceof OAuthUnauthorizedError) throw err;
    }
  }

  return created;
}

export async function ensureOAuthSpreadsheet(
  userEmail?: string
): Promise<{ info: SpreadsheetInfo; meta: SpreadsheetMetaResponse }> {
  let recreated = false;
  const candidateId = getSavedOAuthSpreadsheetId();

  if (candidateId) {
    try {
      const meta = await googleFetch<SpreadsheetMetaResponse>(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(candidateId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets(properties(sheetId,title))`
      );
      let isTrashed = false;
      try {
        const fileCheck = await googleFetch<{ trashed?: boolean }>(
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(candidateId)}?fields=trashed`
        );
        isTrashed = Boolean(fileCheck.trashed);
      } catch (err) {
        if (err instanceof OAuthUnauthorizedError) throw err;
        isTrashed = false;
      }

      if (!isTrashed) {
        saveOAuthSpreadsheetId(meta.spreadsheetId);
        await ensureSchema(meta);
        return {
          meta,
          info: {
            spreadsheetId: meta.spreadsheetId,
            spreadsheetName: meta.properties?.title || SPREADSHEET_NAME,
            spreadsheetUrl:
              meta.spreadsheetUrl ||
              `https://docs.google.com/spreadsheets/d/${meta.spreadsheetId}/edit`,
            folderName: FOLDER_NAME,
            recreated: false,
            userEmail,
            updatedAt: nowISO(),
          },
        };
      }
      recreated = true;
    } catch (err) {
      if (err instanceof OAuthUnauthorizedError) throw err;
      const status = (err as Error & { status?: number }).status;
      if (status === 404 || status === 403) {
        saveOAuthSpreadsheetId('');
        recreated = true;
      } else {
        throw err;
      }
    }
  }

  // Cari di Google Drive apakah file Database JurnalE sudah pernah dibuat oleh aplikasi ini
  const existingId = await findExistingSpreadsheetInDrive();
  if (existingId) {
    const meta = await googleFetch<SpreadsheetMetaResponse>(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(existingId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets(properties(sheetId,title))`
    );
    saveOAuthSpreadsheetId(meta.spreadsheetId);
    await ensureSchema(meta);
    return {
      meta,
      info: {
        spreadsheetId: meta.spreadsheetId,
        spreadsheetName: meta.properties?.title || SPREADSHEET_NAME,
        spreadsheetUrl:
          meta.spreadsheetUrl ||
          `https://docs.google.com/spreadsheets/d/${meta.spreadsheetId}/edit`,
        folderName: FOLDER_NAME,
        recreated: false,
        userEmail,
        updatedAt: nowISO(),
      },
    };
  }

  const created = await createFreshSpreadsheet();
  saveOAuthSpreadsheetId(created.spreadsheetId);
  return {
    meta: created,
    info: {
      spreadsheetId: created.spreadsheetId,
      spreadsheetName: created.properties?.title || SPREADSHEET_NAME,
      spreadsheetUrl:
        created.spreadsheetUrl ||
        `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
      folderName: FOLDER_NAME,
      recreated,
      userEmail,
      updatedAt: nowISO(),
    },
  };
}

function parseValueMatrixToRows(
  sheetName: SheetName,
  values: unknown[][] | undefined
): Record<string, unknown>[] {
  if (!values || values.length < 2) return [];
  const headers = values[0].map((h) => String(h || '').trim());
  const pk = getPrimaryKey(sheetName);
  const pkIdx = headers.indexOf(pk);
  const rows: Record<string, unknown>[] = [];

  for (let r = 1; r < values.length; r++) {
    const rowArr = values[r] || [];
    if (
      pkIdx >= 0 &&
      (rowArr[pkIdx] === '' || rowArr[pkIdx] === null || rowArr[pkIdx] === undefined)
    ) {
      continue;
    }
    const obj: Record<string, unknown> = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!key) continue;
      obj[key] = unescapeCellFromSheet(rowArr[c]);
    }
    rows.push(obj);
  }

  return rows;
}

export async function oauthGetBootstrap(params?: {
  userEmail?: string;
}): Promise<{
  ok: boolean;
  data?: { spreadsheet: SpreadsheetInfo; sheets: Partial<DatabaseState> };
  message?: string;
  error?: string;
  unauthorized?: boolean;
}> {
  try {
    const { info } = await ensureOAuthSpreadsheet(params?.userEmail);

    const search = new URLSearchParams({ majorDimension: 'ROWS' });
    for (const name of ALL_SHEET_NAMES) {
      const endCol = columnIndexToLetter(SHEET_SCHEMAS[name].length + 4);
      search.append('ranges', `'${name}'!A:${endCol}`);
    }

    const batchRes = await googleFetch<{
      valueRanges?: Array<{ range?: string; values?: unknown[][] }>;
    }>(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(info.spreadsheetId)}/values:batchGet?${search.toString()}`
    );

    const sheets: Partial<DatabaseState> = {};
    const valueRanges = batchRes.valueRanges || [];
    ALL_SHEET_NAMES.forEach((name, idx) => {
      const matrix = valueRanges[idx]?.values;
      (sheets as Record<string, unknown[]>)[name] = parseValueMatrixToRows(name, matrix);
    });

    return {
      ok: true,
      data: {
        spreadsheet: info,
        sheets,
      },
      message: info.recreated
        ? 'Spreadsheet Database JurnalE dibuat ulang di Google Drive Anda.'
        : undefined,
    };
  } catch (err) {
    if (err instanceof OAuthUnauthorizedError) {
      return { ok: false, error: err.message, unauthorized: true };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal membaca data dari Google Sheets.',
    };
  }
}

export async function oauthBulkSave(
  operations: SyncOperation[],
  userEmail?: string
): Promise<{
  ok: boolean;
  data?: {
    summary: { saved: number; skipped: number; deleted: number };
    spreadsheet: SpreadsheetInfo;
  };
  error?: string;
  unauthorized?: boolean;
}> {
  try {
    const { info } = await ensureOAuthSpreadsheet(userEmail);
    if (operations.length === 0) {
      return {
        ok: true,
        data: {
          summary: { saved: 0, skipped: 0, deleted: 0 },
          spreadsheet: info,
        },
      };
    }

    const grouped = new Map<SheetName, SyncOperation[]>();
    for (const op of operations) {
      if (!SHEET_SCHEMAS[op.sheet]) continue;
      const list = grouped.get(op.sheet) || [];
      list.push(op);
      grouped.set(op.sheet, list);
    }

    const targetSheets = Array.from(grouped.keys());
    if (targetSheets.length === 0) {
      return {
        ok: true,
        data: {
          summary: { saved: 0, skipped: 0, deleted: 0 },
          spreadsheet: info,
        },
      };
    }

    // 1. Baca sheet yang berubah dalam satu batchGet
    const search = new URLSearchParams({ majorDimension: 'ROWS' });
    for (const name of targetSheets) {
      const endCol = columnIndexToLetter(SHEET_SCHEMAS[name].length + 4);
      search.append('ranges', `'${name}'!A:${endCol}`);
    }
    const existingRes = await googleFetch<{
      valueRanges?: Array<{ values?: unknown[][] }>;
    }>(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(info.spreadsheetId)}/values:batchGet?${search.toString()}`
    );

    const updatesToWrite: Array<{
      range: string;
      majorDimension: string;
      values: Array<Array<string | number>>;
    }> = [];
    const rangesToClear: string[] = [];

    let saved = 0;
    let skipped = 0;
    let deleted = 0;
    const fallbackTs = nowISO();

    targetSheets.forEach((sheetName, idx) => {
      const cols = SHEET_SCHEMAS[sheetName];
      const pk = getPrimaryKey(sheetName);
      const matrix = existingRes.valueRanges?.[idx]?.values || [];
      const rawHeaders = (matrix[0] || cols).map((h) => String(h || '').trim());
      const headers = [...rawHeaders];
      for (const c of cols) {
        if (!headers.includes(c)) headers.push(c);
      }
      const pkIdx = headers.indexOf(pk);
      const updatedIdx = headers.indexOf('updated_at');
      const createdIdx = headers.indexOf('created_at');

      const dataRows: Array<Array<string | number>> = [];
      const indexById = new Map<string, number>();

      for (let r = 1; r < matrix.length; r++) {
        const rawRow = matrix[r] || [];
        const padded: Array<string | number> = headers.map((_, colI) => {
          const val = rawRow[colI];
          return val === null || val === undefined ? '' : (val as string | number);
        });
        const rowKey = String(padded[pkIdx] ?? '').trim();
        if (!rowKey) continue;
        indexById.set(rowKey, dataRows.length);
        dataRows.push(padded);
      }

      const ops = grouped.get(sheetName) || [];
      for (const op of ops) {
        if (op.type === 'save' && op.record) {
          const rec = op.record;
          const keyVal = String(rec[pk] ?? '').trim();
          if (!keyVal) {
            skipped++;
            continue;
          }
          const incomingTs = parseTimestamp(rec.updated_at || fallbackTs);
          const existingIdx = indexById.get(keyVal);

          if (existingIdx !== undefined) {
            const existingRow = dataRows[existingIdx];
            const existingTs = updatedIdx >= 0 ? parseTimestamp(existingRow[updatedIdx]) : 0;
            if (incomingTs >= existingTs) {
              const merged = [...existingRow];
              headers.forEach((h, c) => {
                if (Object.prototype.hasOwnProperty.call(rec, h)) {
                  merged[c] = sanitizeCellForSheet(rec[h]);
                }
              });
              if (updatedIdx >= 0 && !rec.updated_at) {
                merged[updatedIdx] = fallbackTs;
              }
              dataRows[existingIdx] = merged;
              saved++;
            } else {
              skipped++;
            }
          } else {
            const newRow: Array<string | number> = new Array(headers.length).fill('');
            headers.forEach((h, c) => {
              if (Object.prototype.hasOwnProperty.call(rec, h)) {
                newRow[c] = sanitizeCellForSheet(rec[h]);
              }
            });
            if (createdIdx >= 0 && !rec.created_at) newRow[createdIdx] = fallbackTs;
            if (updatedIdx >= 0 && !rec.updated_at) newRow[updatedIdx] = fallbackTs;
            indexById.set(keyVal, dataRows.length);
            dataRows.push(newRow);
            saved++;
          }
        } else if (op.type === 'delete' && op.id) {
          const keyVal = String(op.id).trim();
          const existingIdx = indexById.get(keyVal);
          if (existingIdx !== undefined) {
            dataRows.splice(existingIdx, 1);
            // Rebuild index map after splice
            indexById.clear();
            dataRows.forEach((row, i) => {
              indexById.set(String(row[pkIdx] ?? '').trim(), i);
            });
            deleted++;
          }
        }
      }

      const endCol = columnIndexToLetter(headers.length);
      const allValues: Array<Array<string | number>> = [headers, ...dataRows];
      updatesToWrite.push({
        range: `'${sheetName}'!A1:${endCol}${allValues.length}`,
        majorDimension: 'ROWS',
        values: allValues,
      });

      if (matrix.length > allValues.length) {
        rangesToClear.push(`'${sheetName}'!A${allValues.length + 1}:${endCol}${matrix.length}`);
      }
    });

    if (updatesToWrite.length > 0) {
      await googleFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(info.spreadsheetId)}/values:batchUpdate`,
        {
          method: 'POST',
          body: JSON.stringify({
            valueInputOption: 'RAW',
            data: updatesToWrite,
          }),
        }
      );
    }

    if (rangesToClear.length > 0) {
      await googleFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(info.spreadsheetId)}/values:batchClear`,
        {
          method: 'POST',
          body: JSON.stringify({ ranges: rangesToClear }),
        }
      );
    }

    return {
      ok: true,
      data: {
        summary: { saved, skipped, deleted },
        spreadsheet: info,
      },
    };
  } catch (err) {
    if (err instanceof OAuthUnauthorizedError) {
      return { ok: false, error: err.message, unauthorized: true };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Gagal menyinkronkan data ke Google Sheets.',
    };
  }
}
