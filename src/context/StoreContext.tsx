import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { APP_META } from '../config';
import { createEmptyDatabase } from '../data/emptyDatabase';
import {
  apiBulkSave,
  apiGetBootstrap,
  apiPing,
  clearScriptUrlLocal,
  getScriptUrl,
  hasCustomScriptUrl,
  isEnvConfiguredScriptUrl,
  saveScriptUrlLocal,
  validateScriptUrl,
} from '../services/api';
import type {
  AppSettingsConfig,
  ColorMode,
  DatabaseState,
  Profil,
  SheetName,
  SpreadsheetInfo,
  SyncOperation,
  SyncState,
  ThemeId,
} from '../types';
import { nowISO } from '../utils/date';
import { idbDelete, idbGet, idbSet } from '../utils/localDb';
import { generateId, safeJsonParse } from '../utils/security';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

export interface ConfirmState {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
}

const DEFAULT_SETTINGS: AppSettingsConfig = {
  tahun_ajaran_aktif: '2026/2027',
  semester_aktif: 'Ganjil',
  kkm: 75,
  bobot_kehadiran: 10,
  bobot_tugas: 20,
  bobot_ph: 20,
  bobot_uts: 20,
  bobot_uas: 20,
  bobot_sikap: 10,
  setup_selesai: false,
  nip_guru: '',
  nama_ks: '',
  nip_ks: '',
  logo_sekolah: '',
  foto_guru: '',
};

function getPrimaryKey(sheet: SheetName): 'id' | 'kunci' {
  return sheet === 'Pengaturan' ? 'kunci' : 'id';
}

function parseSettings(rows: DatabaseState['Pengaturan']): AppSettingsConfig {
  const map: Record<string, string> = {};
  for (const r of rows) {
    map[r.kunci] = String(r.nilai ?? '');
  }
  return {
    tahun_ajaran_aktif: map.tahun_ajaran_aktif || DEFAULT_SETTINGS.tahun_ajaran_aktif,
    semester_aktif: map.semester_aktif === 'Genap' ? 'Genap' : 'Ganjil',
    kkm: Number(map.kkm) || DEFAULT_SETTINGS.kkm,
    bobot_kehadiran:
      map.bobot_kehadiran !== undefined
        ? Number(map.bobot_kehadiran)
        : DEFAULT_SETTINGS.bobot_kehadiran,
    bobot_tugas:
      map.bobot_tugas !== undefined ? Number(map.bobot_tugas) : DEFAULT_SETTINGS.bobot_tugas,
    bobot_ph: map.bobot_ph !== undefined ? Number(map.bobot_ph) : DEFAULT_SETTINGS.bobot_ph,
    bobot_uts: map.bobot_uts !== undefined ? Number(map.bobot_uts) : DEFAULT_SETTINGS.bobot_uts,
    bobot_uas: map.bobot_uas !== undefined ? Number(map.bobot_uas) : DEFAULT_SETTINGS.bobot_uas,
    bobot_sikap:
      map.bobot_sikap !== undefined ? Number(map.bobot_sikap) : DEFAULT_SETTINGS.bobot_sikap,
    setup_selesai: map.setup_selesai === 'true',
    nip_guru: map.nip_guru || '',
    nama_ks: map.nama_ks || '',
    nip_ks: map.nip_ks || '',
    logo_sekolah: map.logo_sekolah || '',
    foto_guru: map.foto_guru || '',
  };
}

function normalizeRecordForSheet<T>(sheet: SheetName, row: T): T {
  if (sheet === 'Jadwal') {
    const r = row as Record<string, unknown>;
    return {
      ...r,
      alarm_aktif: r.alarm_aktif === true || r.alarm_aktif === 'true',
      alarm_menit_sebelum: Number(r.alarm_menit_sebelum) || 0,
    } as T;
  }
  if (sheet === 'Pengingat') {
    const r = row as Record<string, unknown>;
    return {
      ...r,
      aktif: r.aktif === true || r.aktif === 'true',
    } as T;
  }
  if (sheet === 'Nilai') {
    const r = row as Record<string, unknown>;
    return {
      ...r,
      nilai: Number(r.nilai) || 0,
    } as T;
  }
  return row;
}

interface StoreContextValue {
  db: DatabaseState;
  profile: Profil | null;
  settings: AppSettingsConfig;
  spreadsheet: SpreadsheetInfo | null;
  syncState: SyncState;
  syncMessage: string;
  pendingCount: number;
  isOnline: boolean;
  cloudConnected: boolean;
  scriptUrl: string;
  hasCustomUrl: boolean;
  isEnvScriptUrl: boolean;
  hasStarted: boolean;
  isStorageReady: boolean;
  storageBackend: 'indexeddb' | 'localstorage';
  isBootstrapping: boolean;
  theme: ThemeId;
  colorMode: ColorMode;
  toasts: ToastItem[];
  confirmState: ConfirmState | null;
  toast: (message: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
  askConfirm: (cfg: Omit<ConfirmState, 'open'>) => void;
  closeConfirm: () => void;
  saveRecord: <K extends SheetName>(sheet: K, record: DatabaseState[K][number], silent?: boolean) => void;
  saveMany: <K extends SheetName>(sheet: K, records: DatabaseState[K][number][], silent?: boolean) => void;
  deleteRecord: (sheet: SheetName, id: string, silent?: boolean) => void;
  deleteMany: (sheet: SheetName, ids: string[], silent?: boolean) => void;
  setSetting: (kunci: string, nilai: string) => void;
  updateProfile: (patch: Partial<Profil>) => void;
  setTheme: (theme: ThemeId) => void;
  setColorMode: (mode: ColorMode) => void;
  startAppWithGoogle: () => Promise<boolean>;
  connectDriveUrl: (rawUrl: string) => Promise<{ ok: boolean; error?: string }>;
  disconnectDriveUrl: () => void;
  pushAllLocalToDrive: () => Promise<void>;
  syncNow: (silent?: boolean) => Promise<void>;
  exportBackupJson: () => void;
  restoreBackupJson: (jsonText: string) => { ok: boolean; error?: string };
  logoutAndClearDevice: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const META_STARTED_KEY = 'jurnale_started_v1';
const META_SHEET_INFO_KEY = 'jurnale_sheet_info_v1';

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [scriptUrl, setScriptUrl] = useState<string>(() => getScriptUrl());
  const cloudConnected = scriptUrl.length > 0;
  const isEnvScriptUrl = isEnvConfiguredScriptUrl();
  const [hasCustomUrl, setHasCustomUrl] = useState<boolean>(() => hasCustomScriptUrl());

  const [db, setDb] = useState<DatabaseState>(() => {
    const raw = localStorage.getItem(APP_META.storageKey);
    if (raw) {
      const parsed = safeJsonParse<Partial<DatabaseState>>(raw);
      if (parsed && typeof parsed === 'object') {
        const hadOldDemo =
          Array.isArray(parsed.Pengaturan) &&
          parsed.Pengaturan.some(
            (row) =>
              row &&
              typeof row === 'object' &&
              (row as { kunci?: string; nilai?: string }).kunci === 'is_demo_seeded' &&
              String((row as { nilai?: string }).nilai) === 'true'
          );
        if (hadOldDemo) {
          localStorage.removeItem(APP_META.storageKey);
          localStorage.removeItem(APP_META.queueKey);
          localStorage.removeItem(META_STARTED_KEY);
          return createEmptyDatabase();
        }
        const empty = createEmptyDatabase();
        (Object.keys(empty) as SheetName[]).forEach((k) => {
          if (Array.isArray(parsed[k])) {
            (empty as unknown as Record<string, unknown>)[k] = parsed[k]!.map((r) =>
              normalizeRecordForSheet(k, r)
            );
          }
        });
        return empty;
      }
    }
    return createEmptyDatabase();
  });

  const [queue, setQueue] = useState<SyncOperation[]>(() => {
    const raw = localStorage.getItem(APP_META.queueKey);
    if (!raw) return [];
    const parsed = safeJsonParse<SyncOperation[]>(raw);
    return Array.isArray(parsed) ? parsed : [];
  });

  const [spreadsheet, setSpreadsheet] = useState<SpreadsheetInfo | null>(() => {
    const raw = localStorage.getItem(META_SHEET_INFO_KEY);
    return raw ? safeJsonParse<SpreadsheetInfo>(raw) : null;
  });

  const [hasStarted, setHasStarted] = useState<boolean>(() => {
    return localStorage.getItem(META_STARTED_KEY) === 'true';
  });

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isStorageReady, setIsStorageReady] = useState(false);
  const [storageBackend, setStorageBackend] = useState<'indexeddb' | 'localstorage'>('localstorage');
  const [isBootstrapping, setIsBootstrapping] = useState(false);
  const [syncState, setSyncState] = useState<SyncState>(() => {
    const hasUrl = getScriptUrl().length > 0;
    if (!hasUrl) return 'local';
    return navigator.onLine ? 'idle' : 'offline';
  });
  const [syncMessage, setSyncMessage] = useState<string>('');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  const dbRef = useRef<DatabaseState>(db);
  const queueRef = useRef<SyncOperation[]>(queue);
  const cloudConnectedRef = useRef<boolean>(cloudConnected);
  const isSyncingRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);

  // Hydrate & migrasi otomatis dari localStorage ke IndexedDB (kapasitas jauh lebih besar)
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const idbDb = await idbGet<Partial<DatabaseState>>(APP_META.storageKey);
      const idbQueue = await idbGet<SyncOperation[]>(APP_META.queueKey);
      if (cancelled) return;

      if (idbDb && typeof idbDb === 'object') {
        const empty = createEmptyDatabase();
        (Object.keys(empty) as SheetName[]).forEach((k) => {
          if (Array.isArray(idbDb[k])) {
            (empty as unknown as Record<string, unknown>)[k] = idbDb[k]!.map((r) =>
              normalizeRecordForSheet(k, r)
            );
          }
        });
        setDb(empty);
        dbRef.current = empty;
        setStorageBackend('indexeddb');
        try {
          localStorage.removeItem(APP_META.storageKey);
        } catch {
          // Abaikan
        }
      } else {
        const ok = await idbSet(APP_META.storageKey, dbRef.current);
        if (!cancelled && ok) {
          setStorageBackend('indexeddb');
          try {
            localStorage.removeItem(APP_META.storageKey);
          } catch {
            // Abaikan
          }
        }
      }

      if (Array.isArray(idbQueue)) {
        setQueue(idbQueue);
        queueRef.current = idbQueue;
        try {
          localStorage.removeItem(APP_META.queueKey);
        } catch {
          // Abaikan
        }
      } else if (queueRef.current.length > 0) {
        const qOk = await idbSet(APP_META.queueKey, queueRef.current);
        if (qOk) {
          try {
            localStorage.removeItem(APP_META.queueKey);
          } catch {
            // Abaikan
          }
        }
      }

      if (!cancelled) setIsStorageReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    dbRef.current = db;
    if (!isStorageReady) return;
    void idbSet(APP_META.storageKey, db).then((ok) => {
      if (ok) {
        setStorageBackend('indexeddb');
      } else {
        try {
          localStorage.setItem(APP_META.storageKey, JSON.stringify(db));
        } catch {
          // Abaikan bila kuota penuh
        }
      }
    });
  }, [db, isStorageReady]);

  useEffect(() => {
    cloudConnectedRef.current = cloudConnected;
  }, [cloudConnected]);

  useEffect(() => {
    queueRef.current = queue;
    if (!isStorageReady) return;
    void idbSet(APP_META.queueKey, queue).then((ok) => {
      if (!ok) {
        try {
          localStorage.setItem(APP_META.queueKey, JSON.stringify(queue));
        } catch {
          // Abaikan
        }
      }
    });
  }, [queue, isStorageReady]);

  useEffect(() => {
    if (spreadsheet) {
      localStorage.setItem(META_SHEET_INFO_KEY, JSON.stringify(spreadsheet));
    }
  }, [spreadsheet]);

  const toast = useCallback((message: string, tone: ToastItem['tone'] = 'success') => {
    const id = generateId();
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const askConfirm = useCallback((cfg: Omit<ConfirmState, 'open'>) => {
    setConfirmState({ ...cfg, open: true });
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmState(null);
  }, []);

  const profile = db.Profil[0] || null;
  const settings = useMemo(() => parseSettings(db.Pengaturan), [db.Pengaturan]);
  const theme: ThemeId = profile?.tema || 'sky';
  const colorMode: ColorMode = profile?.mode_gelap || 'light';

  // Terapkan tema dan mode gelap ke documentElement
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);

    const applyDark = () => {
      const prefersDark =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;
      const shouldDark = colorMode === 'dark' || (colorMode === 'system' && prefersDark);
      root.classList.toggle('dark', shouldDark);
    };

    applyDark();

    if (colorMode === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const listener = () => applyDark();
      mq.addEventListener('change', listener);
      return () => mq.removeEventListener('change', listener);
    }
  }, [theme, colorMode]);

  // Flush queue ke Apps Script secara batch
  const syncNow = useCallback(
    async (silent = false) => {
      if (!cloudConnectedRef.current) {
        setSyncState('local');
        if (!silent) {
          toast('Google Drive belum dihubungkan. Buka menu Pengaturan untuk menempelkan URL Web App.', 'info');
        }
        return;
      }
      if (!navigator.onLine) {
        setSyncState('offline');
        if (!silent) toast('Perangkat sedang offline. Perubahan akan dikirim saat online.', 'info');
        return;
      }
      if (isSyncingRef.current) return;

      const ops = queueRef.current;
      if (ops.length === 0) {
        setSyncState('synced');
        if (!silent) toast('Semua data sudah tersimpan di Google Drive.');
        return;
      }

      isSyncingRef.current = true;
      setSyncState('syncing');
      setSyncMessage('Menyimpan ke Google Drive...');

      // Kirim hingga 250 operasi sekaligus
      const batch = ops.slice(0, 250);
      const sentIds = new Set(batch.map((o) => o.opId));
      const res = await apiBulkSave(batch);

      isSyncingRef.current = false;

      if (res.ok) {
        const nextQueue = queueRef.current.filter((o) => !sentIds.has(o.opId));
        queueRef.current = nextQueue;
        setQueue(nextQueue);
        if (res.data?.spreadsheet) {
          setSpreadsheet(res.data.spreadsheet);
          if (res.data.spreadsheet.recreated && res.message) {
            toast(res.message, 'info');
          }
        }
        setSyncState(nextQueue.length > 0 ? 'syncing' : 'synced');
        setSyncMessage('Tersimpan di Drive');
        if (nextQueue.length > 0) {
          window.setTimeout(() => {
            void syncNow(silent);
          }, 400);
        } else if (!silent) {
          toast('Perubahan berhasil disinkronkan ke Google Drive.');
        }
      } else {
        setSyncState('error');
        setSyncMessage(res.error || 'Gagal menyinkronkan');
        if (!silent) toast(res.error || 'Gagal menyinkronkan data.', 'error');
      }
    },
    [toast]
  );

  // Jadwalkan auto-sync 1.2 detik setelah perubahan
  const scheduleSync = useCallback(() => {
    if (!cloudConnectedRef.current) {
      setSyncState('local');
      return;
    }
    if (!navigator.onLine) {
      setSyncState('offline');
      return;
    }
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      void syncNow(true);
    }, 1200);
  }, [syncNow]);

  // Monitor status online/offline
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      if (cloudConnectedRef.current) {
        void syncNow(true);
      }
    };
    const onOffline = () => {
      setIsOnline(false);
      if (cloudConnectedRef.current) setSyncState('offline');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [syncNow]);

  const enqueueOp = useCallback(
    (ops: SyncOperation[]) => {
      if (!cloudConnectedRef.current) return;
      setQueue((prev) => {
        const next = [...prev, ...ops];
        queueRef.current = next;
        return next;
      });
      scheduleSync();
    },
    [scheduleSync]
  );

  const saveRecord = useCallback(
    <K extends SheetName>(sheet: K, record: DatabaseState[K][number], silent = false) => {
      const pk = getPrimaryKey(sheet);
      const ts = nowISO();
      const rawRec = record as unknown as Record<string, unknown>;
      const enriched = normalizeRecordForSheet(sheet, {
        ...rawRec,
        created_at: sheet === 'Profil' || sheet === 'Pengaturan' ? undefined : rawRec.created_at || ts,
        updated_at: ts,
      }) as Record<string, unknown>;
      if (sheet === 'Profil' || sheet === 'Pengaturan') {
        delete enriched.created_at;
      }

      setDb((prev) => {
        const list = [...(prev[sheet] as unknown as Record<string, unknown>[])];
        const keyVal = String(enriched[pk] ?? '');
        const idx = list.findIndex((item) => String(item[pk] ?? '') === keyVal);
        if (idx >= 0) {
          list[idx] = enriched;
        } else {
          list.push(enriched);
        }
        return { ...prev, [sheet]: list };
      });

      enqueueOp([
        {
          opId: generateId(),
          type: 'save',
          sheet,
          id: String(enriched[pk] ?? ''),
          record: enriched,
          queuedAt: ts,
        },
      ]);

      if (!silent) toast('Data tersimpan.');
    },
    [enqueueOp, toast]
  );

  const saveMany = useCallback(
    <K extends SheetName>(sheet: K, records: DatabaseState[K][number][], silent = false) => {
      if (records.length === 0) return;
      const pk = getPrimaryKey(sheet);
      const ts = nowISO();
      const enrichedList = records.map((rec) => {
        const rawRec = rec as unknown as Record<string, unknown>;
        const en = normalizeRecordForSheet(sheet, {
          ...rawRec,
          created_at: sheet === 'Profil' || sheet === 'Pengaturan' ? undefined : rawRec.created_at || ts,
          updated_at: ts,
        }) as Record<string, unknown>;
        if (sheet === 'Profil' || sheet === 'Pengaturan') delete en.created_at;
        return en;
      });

      setDb((prev) => {
        const list = [...(prev[sheet] as unknown as Record<string, unknown>[])];
        const idxMap = new Map<string, number>();
        list.forEach((item, idx) => idxMap.set(String(item[pk] ?? ''), idx));
        for (const en of enrichedList) {
          const k = String(en[pk] ?? '');
          const found = idxMap.get(k);
          if (found !== undefined) {
            list[found] = en;
          } else {
            idxMap.set(k, list.length);
            list.push(en);
          }
        }
        return { ...prev, [sheet]: list };
      });

      enqueueOp(
        enrichedList.map((en) => ({
          opId: generateId(),
          type: 'save',
          sheet,
          id: String(en[pk] ?? ''),
          record: en,
          queuedAt: ts,
        }))
      );

      if (!silent) toast(`${records.length} data tersimpan.`);
    },
    [enqueueOp, toast]
  );

  const deleteRecord = useCallback(
    (sheet: SheetName, id: string, silent = false) => {
      const pk = getPrimaryKey(sheet);
      setDb((prev) => {
        const list = (prev[sheet] as unknown as Record<string, unknown>[]).filter(
          (item) => String(item[pk] ?? '') !== String(id)
        );
        return { ...prev, [sheet]: list };
      });
      enqueueOp([
        {
          opId: generateId(),
          type: 'delete',
          sheet,
          id,
          queuedAt: nowISO(),
        },
      ]);
      if (!silent) toast('Data dihapus.');
    },
    [enqueueOp, toast]
  );

  const deleteMany = useCallback(
    (sheet: SheetName, ids: string[], silent = false) => {
      if (ids.length === 0) return;
      const pk = getPrimaryKey(sheet);
      const idSet = new Set(ids.map((x) => String(x)));
      setDb((prev) => {
        const list = (prev[sheet] as unknown as Record<string, unknown>[]).filter(
          (item) => !idSet.has(String(item[pk] ?? ''))
        );
        return { ...prev, [sheet]: list };
      });
      const ts = nowISO();
      enqueueOp(
        ids.map((id) => ({
          opId: generateId(),
          type: 'delete',
          sheet,
          id,
          queuedAt: ts,
        }))
      );
      if (!silent) toast(`${ids.length} data dihapus.`);
    },
    [enqueueOp, toast]
  );

  const setSetting = useCallback(
    (kunci: string, nilai: string) => {
      saveRecord('Pengaturan', { kunci, nilai, updated_at: nowISO() }, true);
    },
    [saveRecord]
  );

  const updateProfile = useCallback(
    (patch: Partial<Profil>) => {
      const current: Profil = profile || {
        id: 'profil-utama',
        nama_lengkap: '',
        nama_panggilan: '',
        jenis_kelamin: 'P',
        nama_sekolah: '',
        mata_pelajaran: '',
        tema: 'sky',
        mode_gelap: 'light',
        updated_at: nowISO(),
      };
      saveRecord('Profil', { ...current, ...patch, updated_at: nowISO() }, true);
    },
    [profile, saveRecord]
  );

  const setTheme = useCallback(
    (nextTheme: ThemeId) => {
      updateProfile({ tema: nextTheme });
    },
    [updateProfile]
  );

  const setColorMode = useCallback(
    (nextMode: ColorMode) => {
      updateProfile({ mode_gelap: nextMode });
    },
    [updateProfile]
  );

  // Merge data dari server dengan strategi updated_at terbaru menang
  const mergeBootstrapData = useCallback((remoteSheets: Partial<DatabaseState>) => {
    setDb((prev) => {
      const next: DatabaseState = { ...prev };
      (Object.keys(createEmptyDatabase()) as SheetName[]).forEach((sheetName) => {
        const remoteRows = remoteSheets[sheetName];
        if (!Array.isArray(remoteRows)) return;
        const pk = getPrimaryKey(sheetName);
        const mergedMap = new Map<string, Record<string, unknown>>();
        for (const r of prev[sheetName] as unknown as Record<string, unknown>[]) {
          mergedMap.set(String(r[pk] ?? ''), r);
        }
        for (const r of remoteRows as unknown as Record<string, unknown>[]) {
          const normalized = normalizeRecordForSheet(sheetName, r);
          const key = String(normalized[pk] ?? '');
          if (!key) continue;
          const existing = mergedMap.get(key);
          if (!existing) {
            mergedMap.set(key, normalized);
          } else {
            const remTs = Date.parse(String(normalized.updated_at || '')) || 0;
            const locTs = Date.parse(String(existing.updated_at || '')) || 0;
            if (remTs >= locTs) {
              mergedMap.set(key, normalized);
            }
          }
        }
        (next as unknown as Record<string, unknown>)[sheetName] = Array.from(mergedMap.values());
      });
      return next;
    });
  }, []);

  const buildAllSaveOps = useCallback((source: DatabaseState): SyncOperation[] => {
    const ops: SyncOperation[] = [];
    const ts = nowISO();
    (Object.keys(createEmptyDatabase()) as SheetName[]).forEach((sheetName) => {
      const pk = getPrimaryKey(sheetName);
      for (const rec of source[sheetName] as unknown as Record<string, unknown>[]) {
        const idVal = String(rec[pk] ?? '');
        if (!idVal) continue;
        ops.push({
          opId: generateId(),
          type: 'save',
          sheet: sheetName,
          id: idVal,
          record: rec,
          queuedAt: ts,
        });
      }
    });
    return ops;
  }, []);

  const pushAllLocalToDrive = useCallback(async () => {
    if (!cloudConnectedRef.current) {
      toast('Hubungkan URL Google Apps Script terlebih dahulu di Pengaturan.', 'error');
      return;
    }
    const ops = buildAllSaveOps(dbRef.current);
    if (ops.length === 0) {
      toast('Belum ada data lokal untuk dikirim ke Google Drive.', 'info');
      return;
    }
    queueRef.current = ops;
    setQueue(ops);
    await syncNow(false);
  }, [buildAllSaveOps, syncNow, toast]);

  const connectDriveUrl = useCallback(
    async (rawUrl: string): Promise<{ ok: boolean; error?: string }> => {
      const check = validateScriptUrl(rawUrl);
      if (!check.ok) {
        return { ok: false, error: check.error };
      }

      setIsBootstrapping(true);
      setSyncState('syncing');

      const pingRes = await apiPing(check.normalized);
      if (!pingRes.ok) {
        setIsBootstrapping(false);
        setSyncState(cloudConnectedRef.current ? 'error' : 'local');
        return {
          ok: false,
          error: pingRes.error || 'Tidak dapat menghubungi URL Google Apps Script tersebut.',
        };
      }

      const saved = saveScriptUrlLocal(check.normalized);
      if (!saved.ok) {
        setIsBootstrapping(false);
        setSyncState(cloudConnectedRef.current ? 'error' : 'local');
        return { ok: false, error: saved.error };
      }

      setScriptUrl(saved.normalized);
      setHasCustomUrl(true);
      cloudConnectedRef.current = true;

      if (pingRes.data) {
        setSpreadsheet(pingRes.data);
      }

      const bootRes = await apiGetBootstrap(saved.normalized);
      setIsBootstrapping(false);

      if (bootRes.ok && bootRes.data) {
        setSpreadsheet(bootRes.data.spreadsheet);
        mergeBootstrapData(bootRes.data.sheets);

        const remoteProfil = bootRes.data.sheets.Profil;
        const remoteEmpty = !Array.isArray(remoteProfil) || remoteProfil.length === 0;
        const localOps = buildAllSaveOps(dbRef.current);
        if (remoteEmpty && localOps.length > 0) {
          queueRef.current = localOps;
          setQueue(localOps);
          await syncNow(true);
        } else {
          setSyncState('synced');
        }

        toast('Berhasil terhubung ke Google Drive Anda.');
        return { ok: true };
      }

      setSyncState('synced');
      toast('URL Drive tersimpan dan merespon normal.');
      return { ok: true };
    },
    [buildAllSaveOps, mergeBootstrapData, syncNow, toast]
  );

  const disconnectDriveUrl = useCallback(() => {
    clearScriptUrlLocal();
    localStorage.removeItem(META_SHEET_INFO_KEY);
    setSpreadsheet(null);
    const fallbackUrl = getScriptUrl();
    setScriptUrl(fallbackUrl);
    setHasCustomUrl(false);
    cloudConnectedRef.current = fallbackUrl.length > 0;
    setSyncState(fallbackUrl.length > 0 ? 'idle' : 'local');
    toast('Koneksi URL Google Drive diputuskan. Data lokal tetap aman di perangkat.', 'info');
  }, [toast]);

  const startAppWithGoogle = useCallback(async (): Promise<boolean> => {
    if (!cloudConnectedRef.current) {
      localStorage.setItem(META_STARTED_KEY, 'true');
      setHasStarted(true);
      setSyncState('local');
      return true;
    }

    setIsBootstrapping(true);
    setSyncState('syncing');
    const res = await apiGetBootstrap();
    setIsBootstrapping(false);

    if (res.ok && res.data) {
      setSpreadsheet(res.data.spreadsheet);
      mergeBootstrapData(res.data.sheets);
      localStorage.setItem(META_STARTED_KEY, 'true');
      setHasStarted(true);
      setSyncState('synced');
      if (res.data.spreadsheet.recreated && res.message) {
        toast(res.message, 'info');
      } else {
        toast('Terhubung ke Google Drive Anda.');
      }
      return true;
    }

    setSyncState('error');
    toast(res.error || 'Gagal terhubung ke Google Drive.', 'error');
    return false;
  }, [mergeBootstrapData, toast]);

  const exportBackupJson = useCallback(() => {
    const payload = {
      app: 'JurnalE',
      version: APP_META.version,
      exported_at: nowISO(),
      database: db,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cadangan-jurnale-${nowISO().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Cadangan JSON berhasil diunduh.');
  }, [db, toast]);

  const restoreBackupJson = useCallback(
    (jsonText: string): { ok: boolean; error?: string } => {
      const parsed = safeJsonParse<{ database?: Partial<DatabaseState> } & Partial<DatabaseState>>(
        jsonText
      );
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, error: 'File JSON tidak valid.' };
      }
      const source = parsed.database && typeof parsed.database === 'object' ? parsed.database : parsed;
      const next = createEmptyDatabase();
      let foundAny = false;
      (Object.keys(next) as SheetName[]).forEach((sheetName) => {
        if (Array.isArray(source[sheetName])) {
          foundAny = true;
          (next as unknown as Record<string, unknown>)[sheetName] = source[sheetName]!.map((r) =>
            normalizeRecordForSheet(sheetName, r)
          );
        }
      });
      if (!foundAny) {
        return { ok: false, error: 'Struktur cadangan JurnalE tidak ditemukan di dalam file.' };
      }
      setDb(next);
      // Masukkan semua record ke antrean sinkronisasi bila terhubung ke Apps Script
      if (cloudConnectedRef.current) {
        enqueueOp(buildAllSaveOps(next));
      }
      toast('Data berhasil dipulihkan dari file cadangan.');
      return { ok: true };
    },
    [buildAllSaveOps, enqueueOp, toast]
  );

  const logoutAndClearDevice = useCallback(() => {
    localStorage.removeItem(APP_META.storageKey);
    localStorage.removeItem(APP_META.queueKey);
    localStorage.removeItem(META_STARTED_KEY);
    localStorage.removeItem(META_SHEET_INFO_KEY);
    void idbDelete(APP_META.storageKey);
    void idbDelete(APP_META.queueKey);
    queueRef.current = [];
    setQueue([]);
    setSpreadsheet(null);
    setDb(createEmptyDatabase());
    setHasStarted(false);
    setSyncState(cloudConnectedRef.current ? 'idle' : 'local');
    toast('Cache lokal dan antrean di perangkat ini telah dihapus.', 'info');
  }, [toast]);

  // Sinkronkan notifikasi native Capacitor Android (bila dibungkus APK) agar berbunyi walau aplikasi tertutup
  useEffect(() => {
    const capWin = window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: {
          LocalNotifications?: {
            requestPermissions?: () => Promise<{ display?: string }>;
            getPending?: () => Promise<{ notifications: { id: number }[] }>;
            cancel?: (opts: { notifications: { id: number }[] }) => Promise<void>;
            schedule?: (opts: { notifications: unknown[] }) => Promise<void>;
          };
        };
      };
    };
    const plugin = capWin.Capacitor?.Plugins?.LocalNotifications;
    if (!capWin.Capacitor?.isNativePlatform?.() || !plugin?.schedule) return;

    void (async () => {
      try {
        const perm = await plugin.requestPermissions?.();
        if (perm && perm.display && perm.display !== 'granted') return;
        const pending = await plugin.getPending?.();
        if (pending?.notifications?.length && plugin.cancel) {
          await plugin.cancel({ notifications: pending.notifications });
        }

        const notifications: unknown[] = [];
        let nid = 1001;
        for (const rem of db.Pengingat) {
          if (!rem.aktif || !rem.jam) continue;
          const [hh, mm] = rem.jam.split(':').map(Number);
          if (rem.pengulangan === 'harian') {
            notifications.push({
              id: nid++,
              title: rem.judul,
              body: rem.catatan || 'Pengingat JurnalE',
              schedule: { on: { hour: hh || 8, minute: mm || 0 }, repeats: true, allowWhileIdle: true },
            });
          } else if (rem.tanggal) {
            const at = new Date(`${rem.tanggal}T${rem.jam}:00`);
            if (at.getTime() > Date.now()) {
              notifications.push({
                id: nid++,
                title: rem.judul,
                body: rem.catatan || 'Pengingat JurnalE',
                schedule: { at, allowWhileIdle: true },
              });
            }
          }
        }
        const dayIndex: Record<string, number> = {
          Minggu: 1,
          Senin: 2,
          Selasa: 3,
          Rabu: 4,
          Kamis: 5,
          Jumat: 6,
          Sabtu: 7,
        };
        for (const j of db.Jadwal) {
          if (!j.alarm_aktif || !j.jam_mulai) continue;
          const [jh, jm] = j.jam_mulai.split(':').map(Number);
          let totalMin = (jh || 0) * 60 + (jm || 0) - (Number(j.alarm_menit_sebelum) || 0);
          if (totalMin < 0) totalMin += 24 * 60;
          const kelas = db.Kelas.find((k) => k.id === j.kelas_id)?.nama_kelas || '';
          notifications.push({
            id: nid++,
            title: `Mengajar ${j.mata_pelajaran} ${kelas}`,
            body: `Mulai pukul ${j.jam_mulai}${j.ruangan ? ` · ${j.ruangan}` : ''}`,
            schedule: {
              on: {
                weekday: dayIndex[j.hari] || 2,
                hour: Math.floor(totalMin / 60),
                minute: totalMin % 60,
              },
              repeats: true,
              allowWhileIdle: true,
            },
          });
        }
        if (notifications.length > 0 && plugin.schedule) {
          await plugin.schedule({ notifications: notifications.slice(0, 60) });
        }
      } catch {
        // Abaikan jika plugin belum terpasang di shell web
      }
    })();
  }, [db.Jadwal, db.Kelas, db.Pengingat]);

  // Pengingat notifikasi browser saat aplikasi terbuka
  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    const firedKey = 'jurnale_notified_today';
    const interval = window.setInterval(() => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const fired = safeJsonParse<string[]>(sessionStorage.getItem(firedKey) || '[]') || [];

      for (const rem of db.Pengingat) {
        if (!rem.aktif) continue;
        const stamp = `rem-${rem.id}-${today}-${hhmm}`;
        if (fired.includes(stamp)) continue;
        const matchTime = rem.jam === hhmm;
        const matchDay =
          rem.pengulangan === 'harian' ||
          rem.tanggal === today ||
          (rem.pengulangan === 'mingguan' &&
            rem.tanggal &&
            new Date(`${rem.tanggal}T12:00:00`).getDay() === now.getDay());
        if (matchTime && matchDay) {
          try {
            new Notification(rem.judul, { body: rem.catatan || 'Pengingat JurnalE' });
            fired.push(stamp);
            sessionStorage.setItem(firedKey, JSON.stringify(fired));
          } catch {
            // Abaikan bila browser memblokir notifikasi
          }
        }
      }

      // Cek alarm jadwal mengajar
      const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
      const todayDay = dayNames[now.getDay()];
      const nowMin = now.getHours() * 60 + now.getMinutes();
      for (const j of db.Jadwal) {
        if (!j.alarm_aktif || j.hari !== todayDay) continue;
        const [jh, jm] = (j.jam_mulai || '00:00').split(':').map(Number);
        const startMin = (jh || 0) * 60 + (jm || 0);
        const triggerMin = startMin - (Number(j.alarm_menit_sebelum) || 0);
        const stamp = `jad-${j.id}-${today}-${triggerMin}`;
        if (nowMin === triggerMin && !fired.includes(stamp)) {
          const kelas = db.Kelas.find((k) => k.id === j.kelas_id)?.nama_kelas || '';
          try {
            new Notification(`Mengajar ${j.mata_pelajaran} ${kelas}`, {
              body: `Mulai pukul ${j.jam_mulai}${j.ruangan ? ` · ${j.ruangan}` : ''}`,
            });
            fired.push(stamp);
            sessionStorage.setItem(firedKey, JSON.stringify(fired));
          } catch {
            // Abaikan
          }
        }
      }
    }, 30000);
    return () => window.clearInterval(interval);
  }, [db.Jadwal, db.Kelas, db.Pengingat]);

  return (
    <StoreContext.Provider
      value={{
        db,
        profile,
        settings,
        spreadsheet,
        syncState,
        syncMessage,
        pendingCount: queue.length,
        isOnline,
        cloudConnected,
        scriptUrl,
        hasCustomUrl,
        isEnvScriptUrl,
        hasStarted,
        isStorageReady,
        storageBackend,
        isBootstrapping,
        theme,
        colorMode,
        toasts,
        confirmState,
        toast,
        dismissToast,
        askConfirm,
        closeConfirm,
        saveRecord,
        saveMany,
        deleteRecord,
        deleteMany,
        setSetting,
        updateProfile,
        setTheme,
        setColorMode,
        startAppWithGoogle,
        connectDriveUrl,
        disconnectDriveUrl,
        pushAllLocalToDrive,
        syncNow,
        exportBackupJson,
        restoreBackupJson,
        logoutAndClearDevice,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore harus digunakan di dalam StoreProvider');
  return ctx;
}
