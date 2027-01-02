import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { APP_META } from '../config';
import { createEmptyDatabase } from '../data/emptyDatabase';
import {
  getAccessToken,
  googleLogout,
  googleSignIn,
  initGoogleAuth,
  type GoogleAuthUser,
} from '../services/googleAuth';
import {
  clearOAuthDriveMetadata,
  oauthBulkSave,
  oauthGetBootstrap,
} from '../services/googleSheetsDb';
import {
  checkIsAdminUser,
  fetchCloudLicenseForCurrentUser,
  parseFirestoreErrorMessage,
  redeemCodeInFirestore,
} from '../services/licenseFirestore';
import type {
  ActiveAlarmItem,
  AlarmSoundId,
  AppSettingsConfig,
  AuthMode,
  CachedLicenseSession,
  ColorMode,
  DatabaseState,
  LicenseStateSummary,
  Profil,
  SheetName,
  SpreadsheetInfo,
  SyncOperation,
  SyncState,
  ThemeId,
} from '../types';
import { ALARM_SOUND_OPTIONS } from '../types';
import { playAlarmPreview, startAlarmLoop, stopAlarmLoop } from '../utils/alarmAudio';
import { nowISO } from '../utils/date';
import {
  activateLicenseApi,
  buildSessionFromToken,
  clearCachedLicenseSession,
  DRIVE_LICENSE_EMAIL_KEY,
  DRIVE_LICENSE_TOKEN_KEY,
  evaluateLicenseSummary,
  loadCachedLicenseSession,
  recordDailyLicenseCheckMs,
  saveCachedLicenseSession,
  shouldRunDailyLicenseCheck,
  verifyLicenseApi,
} from '../utils/license';
import { idbDelete, idbGet, idbSet } from '../utils/localDb';
import {
  consumePendingNativeAlarm,
  scheduleNativeSnooze,
  stopNativeAlarm,
  syncNativeAlarms,
} from '../utils/nativeAlarm';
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
  alarm_suara: 'bell',
  alarm_fullscreen: true,
  alarm_getar: true,
};

function isValidAlarmSound(value: unknown): value is AlarmSoundId {
  return ALARM_SOUND_OPTIONS.some((opt) => opt.id === value);
}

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
    alarm_suara: isValidAlarmSound(map.alarm_suara) ? map.alarm_suara : DEFAULT_SETTINGS.alarm_suara,
    alarm_fullscreen: map.alarm_fullscreen !== 'false',
    alarm_getar: map.alarm_getar !== 'false',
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
  lastSyncedAt: string | null;
  pendingCount: number;
  isOnline: boolean;
  cloudConnected: boolean;
  authMode: AuthMode;
  isCheckingAuth: boolean;
  needsAuth: boolean;
  googleUser: GoogleAuthUser | null;
  hasGoogleToken: boolean;
  isLoggingInGoogle: boolean;
  authNotice: string | null;
  allowOfflineBypass: boolean;
  setAllowOfflineBypass: (val: boolean) => void;
  hasStarted: boolean;
  isStorageReady: boolean;
  storageBackend: 'indexeddb' | 'localstorage';
  isBootstrapping: boolean;
  theme: ThemeId;
  colorMode: ColorMode;
  toasts: ToastItem[];
  confirmState: ConfirmState | null;
  activeAlarm: ActiveAlarmItem | null;
  toast: (message: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
  askConfirm: (cfg: Omit<ConfirmState, 'open'>) => void;
  closeConfirm: () => void;
  triggerAlarmPreview: (sample?: Partial<ActiveAlarmItem>) => void;
  dismissActiveAlarm: () => void;
  snoozeActiveAlarm: (minutes?: number) => void;
  saveRecord: <K extends SheetName>(sheet: K, record: DatabaseState[K][number], silent?: boolean) => void;
  saveMany: <K extends SheetName>(sheet: K, records: DatabaseState[K][number][], silent?: boolean) => void;
  deleteRecord: (sheet: SheetName, id: string, silent?: boolean) => void;
  deleteMany: (sheet: SheetName, ids: string[], silent?: boolean) => void;
  setSetting: (kunci: string, nilai: string) => void;
  updateProfile: (patch: Partial<Profil>) => void;
  setTheme: (theme: ThemeId) => void;
  setColorMode: (mode: ColorMode) => void;
  signInWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  disconnectGoogleAccount: () => Promise<void>;
  startAppWithGoogle: () => Promise<boolean>;
  pushAllLocalToDrive: () => Promise<void>;
  pullFromDrive: () => Promise<void>;
  syncNow: (silent?: boolean) => Promise<void>;
  exportBackupJson: () => void;
  restoreBackupJson: (jsonText: string) => { ok: boolean; error?: string };
  logoutAndClearDevice: () => void;
  licenseState: LicenseStateSummary;
  isPro: boolean;
  isAdmin: boolean;
  isVerifyingLicense: boolean;
  activateLicense: (email: string, code: string) => Promise<{ ok: boolean; error?: string }>;
  refreshLicense: (silent?: boolean) => Promise<{ ok: boolean; error?: string }>;
  clearLocalLicense: () => void;
  openAktivasiPro: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const META_STARTED_KEY = 'jurnale_started_v1';
const META_SHEET_INFO_KEY = 'jurnale_sheet_info_v1';
const META_AUTH_MODE_KEY = 'jurnale_auth_mode_v1';
const META_LAST_SYNCED_KEY = 'jurnale_last_synced_at_v1';

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [authMode, setAuthMode] = useState<AuthMode>(() => {
    const saved = localStorage.getItem(META_AUTH_MODE_KEY);
    return saved === 'oauth' ? 'oauth' : 'local';
  });
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [needsAuth, setNeedsAuth] = useState<boolean>(() => {
    const saved = localStorage.getItem(META_AUTH_MODE_KEY);
    return saved === 'oauth';
  });
  const [googleUser, setGoogleUser] = useState<GoogleAuthUser | null>(null);
  const [hasGoogleToken, setHasGoogleToken] = useState<boolean>(false);
  const [isLoggingInGoogle, setIsLoggingInGoogle] = useState<boolean>(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [allowOfflineBypass, setAllowOfflineBypass] = useState<boolean>(false);

  const cloudConnected = authMode === 'oauth' && hasGoogleToken;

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
    if (authMode !== 'oauth') return 'local';
    return navigator.onLine ? 'idle' : 'offline';
  });
  const [syncMessage, setSyncMessage] = useState<string>('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => {
    try {
      return localStorage.getItem(META_LAST_SYNCED_KEY);
    } catch {
      return null;
    }
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [activeAlarm, setActiveAlarm] = useState<ActiveAlarmItem | null>(null);

  const [licenseSession, setLicenseSession] = useState<CachedLicenseSession | null>(() =>
    loadCachedLicenseSession()
  );
  const [downgradeNotice, setDowngradeNotice] = useState<{
    status: 'revoked' | 'expired' | 'grace_expired';
    message: string;
  } | null>(null);
  const [isVerifyingLicense, setIsVerifyingLicense] = useState<boolean>(false);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);

  const dbRef = useRef<DatabaseState>(db);
  const queueRef = useRef<SyncOperation[]>(queue);
  const authModeRef = useRef<AuthMode>(authMode);
  const cloudConnectedRef = useRef<boolean>(cloudConnected);
  const isSyncingRef = useRef(false);
  const autoSyncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    authModeRef.current = authMode;
    localStorage.setItem(META_AUTH_MODE_KEY, authMode);
  }, [authMode]);

  useEffect(() => {
    const unsubscribe = initGoogleAuth({
      onAuthSuccess: (user) => {
        setGoogleUser(user);
        setHasGoogleToken(true);
        setNeedsAuth(false);
        setAuthNotice(null);
        setIsCheckingAuth(false);
      },
      onNeedsToken: (user) => {
        setGoogleUser(user);
        setHasGoogleToken(false);
        setNeedsAuth(authModeRef.current === 'oauth');
        setIsCheckingAuth(false);
      },
      onSignedOut: () => {
        setGoogleUser(null);
        setHasGoogleToken(false);
        setNeedsAuth(authModeRef.current === 'oauth');
        setIsCheckingAuth(false);
      },
    });
    return unsubscribe;
  }, []);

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

  const licenseState = useMemo(
    () => evaluateLicenseSummary(licenseSession, isOnline, downgradeNotice),
    [licenseSession, isOnline, downgradeNotice]
  );
  const isPro = licenseState.isPro;

  const openAktivasiPro = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('jurnale-open-aktivasi'));
    }
  }, []);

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

  const executeOAuthSyncConfirmed = useCallback(
    async (ops: SyncOperation[], silent = false) => {
      if (isSyncingRef.current || ops.length === 0) return;
      if (!getAccessToken()) {
        setHasGoogleToken(false);
        setNeedsAuth(true);
        setAuthNotice('Sesi Google diperlukan untuk menyimpan perubahan ke Google Drive.');
        return;
      }

      isSyncingRef.current = true;
      setSyncState('syncing');
      setSyncMessage('Menyimpan ke Google Drive...');

      const batch = ops.slice(0, 250);
      const sentIds = new Set(batch.map((o) => o.opId));
      const res = await oauthBulkSave(batch, googleUser?.email);

      isSyncingRef.current = false;

      if (res.unauthorized) {
        setHasGoogleToken(false);
        setNeedsAuth(true);
        setAllowOfflineBypass(false);
        setSyncState('error');
        setAuthNotice(
          res.error || 'Sesi Google berakhir. Silakan masuk kembali dengan Google.'
        );
        if (!silent) toast('Sesi Google berakhir. Silakan masuk kembali.', 'error');
        return;
      }

      if (res.ok) {
        const nextQueue = queueRef.current.filter((o) => !sentIds.has(o.opId));
        queueRef.current = nextQueue;
        setQueue(nextQueue);
        if (res.data?.spreadsheet) {
          setSpreadsheet(res.data.spreadsheet);
        }
        const syncedTs = nowISO();
        setLastSyncedAt(syncedTs);
        try {
          localStorage.setItem(META_LAST_SYNCED_KEY, syncedTs);
        } catch {
          // Abaikan
        }
        setSyncState(nextQueue.length > 0 ? 'syncing' : 'synced');
        setSyncMessage('Tersimpan di Drive');
        if (nextQueue.length > 0) {
          window.setTimeout(() => {
            void executeOAuthSyncConfirmed(nextQueue, silent);
          }, 300);
        } else if (!silent) {
          toast('Perubahan berhasil disimpan ke Google Drive & Sheets Anda.');
        }
      } else {
        setSyncState('error');
        setSyncMessage(res.error || 'Gagal menyinkronkan');
        if (!silent) toast(res.error || 'Gagal menyinkronkan ke Google Sheets.', 'error');
      }
    },
    [googleUser?.email, toast]
  );

  // Flush queue ke Google Sheets OAuth (dengan konfirmasi pengguna)
  const syncNow = useCallback(
    async (silent = false) => {
      if (authModeRef.current !== 'oauth') {
        setSyncState('local');
        if (!silent) {
          toast('Anda sedang menggunakan mode lokal perangkat. Masuk dengan Google di Pengaturan untuk sinkronisasi Drive.', 'info');
        }
        return;
      }

      if (!getAccessToken()) {
        setHasGoogleToken(false);
        setNeedsAuth(true);
        setAllowOfflineBypass(false);
        setAuthNotice(
          'Sesi Google belum aktif atau telah berakhir. Klik Masuk dengan Google untuk menyinkronkan.'
        );
        if (!silent) {
          toast('Silakan masuk ulang dengan Google untuk menyinkronkan ke Drive.', 'info');
        }
        return;
      }
      if (!navigator.onLine) {
        setSyncState('offline');
        if (!silent) toast('Perangkat sedang offline. Perubahan akan disimpan saat online.', 'info');
        return;
      }
      if (isSyncingRef.current) return;

      const ops = queueRef.current;
      if (ops.length === 0) {
        setSyncState('syncing');
        const boot = await oauthGetBootstrap({ userEmail: googleUser?.email });
        if (boot.unauthorized) {
          setHasGoogleToken(false);
          setNeedsAuth(true);
          setSyncState('error');
          setAuthNotice(boot.error || 'Sesi Google berakhir. Silakan masuk kembali.');
          return;
        }
        if (boot.ok && boot.data) {
          setSpreadsheet(boot.data.spreadsheet);
          const syncedTs = nowISO();
          setLastSyncedAt(syncedTs);
          try {
            localStorage.setItem(META_LAST_SYNCED_KEY, syncedTs);
          } catch {
            // Abaikan
          }
          setSyncState('synced');
          setSyncMessage('Tersimpan di Drive');
          if (!silent) toast('Semua data sudah sinkron dengan Google Drive.');
        } else {
          setSyncState('error');
          if (!silent) toast(boot.error || 'Gagal memeriksa Google Drive.', 'error');
        }
        return;
      }

      const saveCount = ops.filter((o) => o.type === 'save').length;
      const deleteCount = ops.filter((o) => o.type === 'delete').length;

      if (silent) {
        if (deleteCount === 0) {
          void executeOAuthSyncConfirmed(ops, true);
        }
        return;
      }

      if (deleteCount === 0) {
        void executeOAuthSyncConfirmed(ops, false);
        return;
      }

      const sheetList = Array.from(new Set(ops.map((o) => o.sheet))).join(', ');
      askConfirm({
        title: 'Simpan perubahan ke Google Sheets?',
        message: `Akan memperbarui ${saveCount} data dan menghapus ${deleteCount} data pada spreadsheet "Database JurnalE" (tab: ${sheetList}). Lanjutkan sinkronisasi ke Google Drive Anda?`,
        confirmLabel: 'Ya, Hapus & Sinkronkan',
        destructive: true,
        onConfirm: () => {
          void executeOAuthSyncConfirmed(ops, false);
        },
      });
    },
    [askConfirm, executeOAuthSyncConfirmed, googleUser?.email, toast]
  );

  // Jadwalkan sinkronisasi otomatis untuk penyimpanan non-destruktif saat terhubung ke Drive
  const scheduleSync = useCallback(() => {
    if (autoSyncTimerRef.current !== null) {
      window.clearTimeout(autoSyncTimerRef.current);
      autoSyncTimerRef.current = null;
    }

    if (authModeRef.current !== 'oauth') {
      setSyncState('local');
      return;
    }

    if (!navigator.onLine) {
      setSyncState('offline');
      return;
    }

    const tokenActive = Boolean(hasGoogleToken && getAccessToken());
    if (!tokenActive) {
      setSyncState('local');
      return;
    }

    setSyncState('idle');
    autoSyncTimerRef.current = window.setTimeout(() => {
      autoSyncTimerRef.current = null;
      const pending = queueRef.current;
      if (
        authModeRef.current === 'oauth' &&
        navigator.onLine &&
        getAccessToken() &&
        !isSyncingRef.current &&
        pending.length > 0 &&
        pending.every((o) => o.type === 'save')
      ) {
        void executeOAuthSyncConfirmed(pending, true);
      }
    }, 2500);
  }, [executeOAuthSyncConfirmed, hasGoogleToken]);

  useEffect(() => {
    return () => {
      if (autoSyncTimerRef.current !== null) {
        window.clearTimeout(autoSyncTimerRef.current);
      }
    };
  }, []);

  // Peringatkan pengguna jika menutup tab saat masih ada antrean yang belum tersinkronkan
  useEffect(() => {
    if (authMode !== 'oauth' || queue.length === 0) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [authMode, queue.length]);

  // Monitor status online/offline
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      if (authModeRef.current === 'oauth') {
        if (getAccessToken()) {
          setSyncState('idle');
          if (queueRef.current.length > 0) {
            scheduleSync();
          }
        } else {
          setSyncState('local');
        }
      }
    };
    const onOffline = () => {
      setIsOnline(false);
      if (autoSyncTimerRef.current !== null) {
        window.clearTimeout(autoSyncTimerRef.current);
        autoSyncTimerRef.current = null;
      }
      if (authModeRef.current === 'oauth') setSyncState('offline');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [scheduleSync]);

  const enqueueOp = useCallback(
    (ops: SyncOperation[]) => {
      if (!cloudConnectedRef.current && authModeRef.current !== 'oauth') return;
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
    if (authModeRef.current !== 'oauth') {
      toast('Masuk dengan Google terlebih dahulu di menu Pengaturan.', 'error');
      return;
    }
    if (!getAccessToken()) {
      setHasGoogleToken(false);
      setNeedsAuth(true);
      toast('Silakan masuk kembali dengan Google terlebih dahulu.', 'error');
      return;
    }
    const ops = buildAllSaveOps(dbRef.current);
    if (ops.length === 0) {
      toast('Belum ada data lokal untuk dikirim ke Google Drive.', 'info');
      return;
    }
    askConfirm({
      title: 'Kirim seluruh data lokal ke Google Sheets?',
      message: `Sebanyak ${ops.length} baris data lokal akan ditulis/diperbarui ke spreadsheet "Database JurnalE" di Google Drive Anda.`,
      confirmLabel: 'Ya, Kirim ke Drive',
      onConfirm: () => {
        queueRef.current = ops;
        setQueue(ops);
        void executeOAuthSyncConfirmed(ops, false);
      },
    });
  }, [askConfirm, buildAllSaveOps, executeOAuthSyncConfirmed, toast]);

  const signInWithGoogle = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    setIsLoggingInGoogle(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setGoogleUser(result.user);
      setHasGoogleToken(true);
      setNeedsAuth(false);
      setAllowOfflineBypass(false);
      authModeRef.current = 'oauth';
      setAuthMode('oauth');
      cloudConnectedRef.current = true;

      setIsBootstrapping(true);
      setSyncState('syncing');
      const bootRes = await oauthGetBootstrap({ userEmail: result.user.email });
      setIsBootstrapping(false);

      if (bootRes.ok && bootRes.data) {
        setSpreadsheet(bootRes.data.spreadsheet);
        mergeBootstrapData(bootRes.data.sheets);
        const syncedTs = nowISO();
        setLastSyncedAt(syncedTs);
        try {
          localStorage.setItem(META_LAST_SYNCED_KEY, syncedTs);
        } catch {
          // Abaikan
        }
        localStorage.setItem(META_STARTED_KEY, 'true');
        setHasStarted(true);
        setSyncState(queueRef.current.length > 0 ? 'idle' : 'synced');
        setSyncMessage('Tersimpan di Drive');

        const remoteProfil = bootRes.data.sheets.Profil;
        const remoteEmpty = !Array.isArray(remoteProfil) || remoteProfil.length === 0;
        const localOps = buildAllSaveOps(dbRef.current);
        if (remoteEmpty && localOps.length > 0) {
          askConfirm({
            title: 'Simpan data lokal ke Google Drive baru?',
            message: `Ditemukan ${localOps.length} data tersimpan di perangkat ini. Kirimkan data tersebut ke spreadsheet "Database JurnalE" di Google Drive Anda?`,
            confirmLabel: 'Ya, Simpan ke Drive',
            onConfirm: () => {
              queueRef.current = localOps;
              setQueue(localOps);
              void executeOAuthSyncConfirmed(localOps, false);
            },
          });
        } else if (bootRes.message) {
          toast(bootRes.message, 'info');
        } else {
          toast(`Terhubung sebagai ${result.user.email}`);
        }
        return { ok: true };
      }

      if (bootRes.unauthorized) {
        setHasGoogleToken(false);
        setNeedsAuth(true);
      }
      setSyncState('error');
      const errMsg = bootRes.error || 'Gagal mengakses Google Drive & Google Sheets.';
      setAuthNotice(errMsg);
      toast(errMsg, 'error');
      return { ok: false, error: errMsg };
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Login Google dibatalkan atau pop-up diblokir. Izinkan pop-up lalu coba lagi.';
      setAuthNotice(msg);
      toast(msg, 'error');
      return { ok: false, error: msg };
    } finally {
      setIsLoggingInGoogle(false);
      setIsBootstrapping(false);
    }
  }, [askConfirm, buildAllSaveOps, executeOAuthSyncConfirmed, mergeBootstrapData, toast]);

  const disconnectGoogleAccount = useCallback(async () => {
    if (autoSyncTimerRef.current !== null) {
      window.clearTimeout(autoSyncTimerRef.current);
      autoSyncTimerRef.current = null;
    }
    try {
      await googleLogout();
    } catch {
      // Abaikan error signOut
    }
    clearOAuthDriveMetadata();
    localStorage.removeItem(META_SHEET_INFO_KEY);
    localStorage.removeItem(META_LAST_SYNCED_KEY);
    setSpreadsheet(null);
    setLastSyncedAt(null);
    setGoogleUser(null);
    setHasGoogleToken(false);
    setNeedsAuth(false);
    setAuthNotice(null);
    setAllowOfflineBypass(false);
    authModeRef.current = 'local';
    setAuthMode('local');
    cloudConnectedRef.current = false;
    setSyncState('local');
    toast('Koneksi akun Google diputuskan. Data lokal tetap aman di perangkat.', 'info');
  }, [toast]);

  const startAppWithGoogle = useCallback(async (): Promise<boolean> => {
    authModeRef.current = 'local';
    setAuthMode('local');
    cloudConnectedRef.current = false;
    setNeedsAuth(false);
    localStorage.setItem(META_STARTED_KEY, 'true');
    setHasStarted(true);
    setSyncState('local');
    return true;
  }, []);

  const exportBackupJson = useCallback(() => {
    if (!isPro) {
      toast('Fitur cadangan JSON tersedia di Paket Pro.', 'info');
      openAktivasiPro();
      return;
    }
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
  }, [db, isPro, openAktivasiPro, toast]);

  const restoreBackupJson = useCallback(
    (jsonText: string): { ok: boolean; error?: string } => {
      if (!isPro) {
        openAktivasiPro();
        return { ok: false, error: 'Pemulihan cadangan JSON tersedia di Paket Pro.' };
      }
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
      // Masukkan semua record ke antrean sinkronisasi bila terhubung ke Google Drive
      if (cloudConnectedRef.current) {
        enqueueOp(buildAllSaveOps(next));
      }
      toast('Data berhasil dipulihkan dari file cadangan.');
      return { ok: true };
    },
    [buildAllSaveOps, enqueueOp, isPro, openAktivasiPro, toast]
  );

  const logoutAndClearDevice = useCallback(() => {
    if (autoSyncTimerRef.current !== null) {
      window.clearTimeout(autoSyncTimerRef.current);
      autoSyncTimerRef.current = null;
    }
    void googleLogout().catch(() => undefined);
    clearOAuthDriveMetadata();
    localStorage.removeItem(META_AUTH_MODE_KEY);
    localStorage.removeItem(APP_META.storageKey);
    localStorage.removeItem(APP_META.queueKey);
    localStorage.removeItem(META_STARTED_KEY);
    localStorage.removeItem(META_SHEET_INFO_KEY);
    localStorage.removeItem(META_LAST_SYNCED_KEY);
    clearCachedLicenseSession();
    void idbDelete(APP_META.storageKey);
    void idbDelete(APP_META.queueKey);
    queueRef.current = [];
    setQueue([]);
    setSpreadsheet(null);
    setLastSyncedAt(null);
    setDb(createEmptyDatabase());
    setHasStarted(false);
    setGoogleUser(null);
    setHasGoogleToken(false);
    setNeedsAuth(false);
    setAuthNotice(null);
    setAllowOfflineBypass(false);
    authModeRef.current = 'local';
    setAuthMode('local');
    setLicenseSession(null);
    setDowngradeNotice(null);
    setIsAdmin(false);
    setSyncState('local');
    toast('Sesi akun, cache lokal, lisensi, dan antrean di perangkat ini telah dihapus.', 'info');
  }, [toast]);

  const persistLicenseToDrive = useCallback(
    (token: string, email: string) => {
      const ts = nowISO();
      saveMany(
        'Pengaturan',
        [
          { kunci: DRIVE_LICENSE_TOKEN_KEY, nilai: token, updated_at: ts },
          { kunci: DRIVE_LICENSE_EMAIL_KEY, nilai: email, updated_at: ts },
        ],
        true
      );
    },
    [saveMany]
  );

  const clearLocalLicense = useCallback(() => {
    clearCachedLicenseSession();
    setLicenseSession(null);
    setDowngradeNotice(null);
    persistLicenseToDrive('', '');
    toast('Lisensi Pro dilepas dari perangkat ini. Aplikasi beralih ke Paket Gratis.', 'info');
  }, [persistLicenseToDrive, toast]);

  const activateLicense = useCallback(
    async (email: string, code: string): Promise<{ ok: boolean; error?: string }> => {
      setIsVerifyingLicense(true);
      try {
        try {
          const cloudRes = await redeemCodeInFirestore(email, code);
          if (cloudRes.foundInFirestore) {
            if (!cloudRes.ok || !cloudRes.session) {
              return { ok: false, error: cloudRes.error || 'Kode lisensi tidak dapat digunakan.' };
            }
            saveCachedLicenseSession(cloudRes.session);
            recordDailyLicenseCheckMs();
            setLicenseSession(cloudRes.session);
            setDowngradeNotice(null);
            toast('Lisensi Pro JurnalE berhasil diaktifkan!');
            return { ok: true };
          }
        } catch (err) {
          return { ok: false, error: parseFirestoreErrorMessage(err) };
        }

        const res = await activateLicenseApi(email, code);
        if (!res.ok || !res.session) {
          return { ok: false, error: res.error || 'Kode lisensi tidak dapat digunakan.' };
        }
        saveCachedLicenseSession(res.session);
        recordDailyLicenseCheckMs();
        setLicenseSession(res.session);
        setDowngradeNotice(null);
        persistLicenseToDrive(res.session.token, res.session.email);
        toast('Lisensi Pro JurnalE berhasil diaktifkan!');
        return { ok: true };
      } finally {
        setIsVerifyingLicense(false);
      }
    },
    [persistLicenseToDrive, toast]
  );

  const refreshLicense = useCallback(
    async (silent = false): Promise<{ ok: boolean; error?: string }> => {
      setIsVerifyingLicense(true);
      try {
        if (googleUser?.uid && googleUser.emailVerified) {
          try {
            const lookup = await fetchCloudLicenseForCurrentUser();
            if (lookup.active && lookup.session) {
              saveCachedLicenseSession(lookup.session);
              recordDailyLicenseCheckMs();
              setLicenseSession(lookup.session);
              setDowngradeNotice(null);
              if (!silent) toast('Status Pro aktif melalui akun Google Anda.');
              return { ok: true };
            }
            if (lookup.found && !lookup.active) {
              clearCachedLicenseSession();
              setLicenseSession(null);
              const noticeStatus = lookup.status === 'expired' ? 'expired' : 'revoked';
              const noticeMsg =
                lookup.status === 'expired'
                  ? 'Masa aktif lisensi Pro telah berakhir. Aplikasi kembali ke Paket Gratis dan seluruh data Anda tetap aman.'
                  : 'Lisensi Pro untuk akun ini telah dicabut oleh admin. Aplikasi kembali ke Paket Gratis dan data Anda tetap aman.';
              setDowngradeNotice({ status: noticeStatus, message: noticeMsg });
              if (!silent) toast(noticeMsg, 'info');
              return { ok: false, error: noticeMsg };
            }
            if (!lookup.found && licenseSession?.source === 'cloud') {
              clearCachedLicenseSession();
              setLicenseSession(null);
              if (!silent) toast('Lisensi Pro akun Google ini belum aktif.', 'info');
              return { ok: false, error: 'Belum ditemukan lisensi Pro aktif.' };
            }
          } catch (err) {
            const msg = parseFirestoreErrorMessage(err);
            if (!silent) toast(msg, 'info');
            return { ok: false, error: msg };
          }
        }

        if (!licenseSession) {
          if (!silent) {
            toast(
              googleUser?.email
                ? 'Belum ada aktivasi Pro langsung untuk email Google Anda.'
                : 'Masuk dengan Google atau masukkan kode lisensi Pro terlebih dahulu.',
              'info'
            );
          }
          return { ok: false, error: 'Anda sedang menggunakan Paket Gratis.' };
        }

        if (licenseSession.source === 'cloud') {
          if (!silent) {
            toast(
              isOnline
                ? 'Silakan masuk kembali dengan Google untuk menyinkronkan status Pro.'
                : 'Perangkat sedang offline. Status Pro tetap aktif selama masa tenggang 7 hari.',
              'info'
            );
          }
          return { ok: false, error: 'Perlu sesi Google aktif untuk menyegarkan lisensi cloud.' };
        }

        const res = await verifyLicenseApi(licenseSession);
        if (res.ok && res.session) {
          saveCachedLicenseSession(res.session);
          recordDailyLicenseCheckMs();
          setLicenseSession(res.session);
          setDowngradeNotice(null);
          if (res.session.token !== licenseSession.token) {
            persistLicenseToDrive(res.session.token, res.session.email);
          }
          if (!silent) toast('Status Pro aktif dan terverifikasi.');
          return { ok: true };
        }

        if (res.networkError) {
          if (!silent) {
            toast(
              'Perangkat sedang offline. Status Pro tetap aktif selama masa tenggang 7 hari sejak pemeriksaan terakhir.',
              'info'
            );
          }
          return { ok: false, error: res.error };
        }

        // Ditolak secara eksplisit oleh backend (dicabut / kedaluwarsa / email berubah):
        // Data guru TIDAK dihapus, hanya kembali ke Paket Gratis secara otomatis.
        clearCachedLicenseSession();
        setLicenseSession(null);
        persistLicenseToDrive('', '');
        const noticeStatus = res.status === 'expired' ? 'expired' : 'revoked';
        const noticeMsg =
          res.error ||
          'Status Pro tidak lagi aktif. Aplikasi otomatis kembali ke Paket Gratis dan data Anda tetap aman.';
        setDowngradeNotice({ status: noticeStatus, message: noticeMsg });
        if (!silent) toast(noticeMsg, 'info');
        return { ok: false, error: noticeMsg };
      } finally {
        setIsVerifyingLicense(false);
      }
    },
    [googleUser?.email, googleUser?.emailVerified, googleUser?.uid, isOnline, licenseSession, persistLicenseToDrive, toast]
  );

  // Sinkronisasi otomatis lisensi langsung (by Google email) & status admin dari Firestore
  const syncedCloudKeyRef = useRef<string>('');
  useEffect(() => {
    if (!googleUser?.uid || !googleUser.emailVerified) {
      setIsAdmin(false);
      syncedCloudKeyRef.current = '';
      return;
    }
    if (!isOnline) return;

    const syncKey = `${googleUser.uid}:${googleUser.email}`;
    if (syncedCloudKeyRef.current === syncKey) return;
    syncedCloudKeyRef.current = syncKey;

    let cancelled = false;
    void (async () => {
      try {
        const adminFlag = await checkIsAdminUser(googleUser.uid, googleUser.email);
        if (!cancelled) setIsAdmin(adminFlag);
      } catch {
        if (!cancelled) setIsAdmin(false);
      }

      try {
        const lookup = await fetchCloudLicenseForCurrentUser();
        if (cancelled) return;
        if (lookup.active && lookup.session) {
          const hadNoSession = !licenseSession;
          saveCachedLicenseSession(lookup.session);
          recordDailyLicenseCheckMs();
          setLicenseSession(lookup.session);
          setDowngradeNotice(null);
          if (hadNoSession) {
            toast('Lisensi Pro Anda aktif otomatis melalui akun Google!');
          }
        } else if (lookup.found && !lookup.active && licenseSession?.source === 'cloud') {
          clearCachedLicenseSession();
          setLicenseSession(null);
          setDowngradeNotice({
            status: lookup.status === 'expired' ? 'expired' : 'revoked',
            message:
              lookup.status === 'expired'
                ? 'Masa aktif lisensi Pro telah berakhir. Aplikasi kembali ke Paket Gratis dan data Anda tetap aman.'
                : 'Lisensi Pro telah dicabut oleh admin. Aplikasi kembali ke Paket Gratis dan data Anda tetap aman.',
          });
        }
      } catch {
        // Biarkan sesi offline grace tetap berlaku jika gagal jaringan
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [googleUser?.email, googleUser?.emailVerified, googleUser?.uid, isOnline, licenseSession, toast]);

  // Deteksi & pulihkan otomatis lisensi Pro dari sheet Pengaturan di Google Drive saat ganti HP/browser
  const restoredDriveTokenRef = useRef<string>('');
  useEffect(() => {
    if (!isStorageReady || licenseSession || downgradeNotice) return;
    const driveToken =
      db.Pengaturan.find((p) => p.kunci === DRIVE_LICENSE_TOKEN_KEY)?.nilai?.trim() || '';
    if (!driveToken || restoredDriveTokenRef.current === driveToken) return;

    const driveSession = buildSessionFromToken(driveToken);
    if (!driveSession) return;

    if (driveSession.expires_at) {
      const expMs = Date.parse(driveSession.expires_at);
      if (!Number.isNaN(expMs) && Date.now() > expMs) return;
    }

    restoredDriveTokenRef.current = driveToken;
    const tokenExpMs = Date.parse(driveSession.token_exp);
    const withinGrace = !Number.isNaN(tokenExpMs) && tokenExpMs > Date.now();

    if (withinGrace) {
      saveCachedLicenseSession(driveSession);
      setLicenseSession(driveSession);
      toast('Lisensi Pro otomatis dipulihkan dari Google Drive Anda.', 'info');
      return;
    }

    if (isOnline) {
      void (async () => {
        setIsVerifyingLicense(true);
        try {
          const res = await verifyLicenseApi(driveSession);
          if (res.ok && res.session) {
            saveCachedLicenseSession(res.session);
            recordDailyLicenseCheckMs();
            setLicenseSession(res.session);
            setDowngradeNotice(null);
            persistLicenseToDrive(res.session.token, res.session.email);
            toast('Lisensi Pro otomatis dipulihkan dari Google Drive Anda.');
          } else if (!res.networkError) {
            persistLicenseToDrive('', '');
          }
        } finally {
          setIsVerifyingLicense(false);
        }
      })();
    }
  }, [db.Pengaturan, downgradeNotice, isOnline, isStorageReady, licenseSession, persistLicenseToDrive, toast]);

  // Periksa ulang status lisensi saat aplikasi dibuka (jika online) maksimal 1 kali sehari
  const lastBgVerifyAttemptRef = useRef<number>(0);
  useEffect(() => {
    if (!isStorageReady || !licenseSession || !isOnline) return;
    if (!shouldRunDailyLicenseCheck()) return;
    const nowMs = Date.now();
    if (nowMs - lastBgVerifyAttemptRef.current < 15_000) return;
    lastBgVerifyAttemptRef.current = nowMs;
    recordDailyLicenseCheckMs(nowMs);
    void refreshLicense(true);
  }, [isOnline, isStorageReady, licenseSession, refreshLicense]);

  const activeAlarmRef = useRef<ActiveAlarmItem | null>(activeAlarm);
  activeAlarmRef.current = activeAlarm;

  const fireAlarm = useCallback(
    (item: ActiveAlarmItem, forceFullScreen = false) => {
      if (settings.alarm_fullscreen || forceFullScreen) {
        setActiveAlarm(item);
        startAlarmLoop(settings.alarm_suara, settings.alarm_getar);
      } else {
        playAlarmPreview(settings.alarm_suara);
      }

      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          const notif = new Notification(item.title, {
            body: item.detail || item.subtitle,
            tag: item.id,
            icon: './pwa-192x192.png',
            requireInteraction: true,
          });
          notif.onclick = () => {
            window.focus();
            setActiveAlarm(item);
            notif.close();
          };
        } catch {
          // Abaikan bila browser memblokir notifikasi
        }
      }
    },
    [settings.alarm_fullscreen, settings.alarm_getar, settings.alarm_suara]
  );

  const triggerAlarmPreview = useCallback(
    (sample?: Partial<ActiveAlarmItem>) => {
      const sampleJadwal = db.Jadwal.find((j) => j.alarm_aktif) || db.Jadwal[0];
      const sampleKelas = sampleJadwal
        ? db.Kelas.find((k) => k.id === sampleJadwal.kelas_id)?.nama_kelas || 'Kelas VII A'
        : 'Kelas VII A';
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const previewItem: ActiveAlarmItem = {
        id: `preview-${Date.now()}`,
        kind: sample?.kind || 'preview',
        title:
          sample?.title ||
          (sampleJadwal
            ? `${sampleJadwal.mata_pelajaran} — ${sampleKelas}`
            : 'Matematika — Kelas VII A'),
        subtitle:
          sample?.subtitle ||
          (sampleJadwal ? `Jadwal Mengajar Hari ${sampleJadwal.hari}` : 'Pratinjau Alarm Mengajar'),
        timeLabel:
          sample?.timeLabel ||
          (sampleJadwal ? `${sampleJadwal.jam_mulai} – ${sampleJadwal.jam_selesai}` : hhmm),
        detail:
          sample?.detail ||
          (sampleJadwal?.ruangan
            ? `Mulai pukul ${sampleJadwal.jam_mulai} · ${sampleJadwal.ruangan}`
            : 'Tampilan alarm layar penuh ini otomatis mengikuti warna tema JurnalE.'),
        kelasId: sampleJadwal?.kelas_id,
        mapel: sampleJadwal?.mata_pelajaran,
        targetId: sampleJadwal?.id,
        triggeredAt: Date.now(),
      };
      fireAlarm(previewItem, true);
    },
    [db.Jadwal, db.Kelas, fireAlarm]
  );

  const dismissActiveAlarm = useCallback(() => {
    stopAlarmLoop();
    void stopNativeAlarm();
    setActiveAlarm(null);
  }, []);

  const snoozeActiveAlarm = useCallback(
    (minutes = 5) => {
      const current = activeAlarmRef.current;
      stopAlarmLoop();
      void stopNativeAlarm();
      setActiveAlarm(null);
      if (!current) return;

      const snoozeUntil = Date.now() + minutes * 60_000;
      const snoozeKey = 'jurnale_snoozed_alarms_v1';
      const existing =
        safeJsonParse<{ triggerAt: number; item: ActiveAlarmItem }[]>(
          localStorage.getItem(snoozeKey) || '[]'
        ) || [];
      const nextSnoozed = [
        ...existing.filter((x) => x.item.id !== current.id),
        {
          triggerAt: snoozeUntil,
          item: {
            ...current,
            subtitle: `${current.subtitle} (Tunda ${minutes} menit)`,
            triggeredAt: snoozeUntil,
          },
        },
      ];
      localStorage.setItem(snoozeKey, JSON.stringify(nextSnoozed));

      void scheduleNativeSnooze(current, minutes, {
        soundId: settings.alarm_suara,
        fullScreenEnabled: settings.alarm_fullscreen,
        vibrateEnabled: settings.alarm_getar,
      });

      toast(`Alarm ditunda ${minutes} menit.`, 'info');
    },
    [settings.alarm_fullscreen, settings.alarm_getar, settings.alarm_suara, toast]
  );

  // Dengarkan tombol nyalakan ulang suara dari AlarmOverlay
  useEffect(() => {
    const resumeAudio = () => {
      if (activeAlarmRef.current) {
        startAlarmLoop(settings.alarm_suara, settings.alarm_getar);
      }
    };
    window.addEventListener('jurnale-resume-alarm-audio', resumeAudio);
    return () => window.removeEventListener('jurnale-resume-alarm-audio', resumeAudio);
  }, [settings.alarm_getar, settings.alarm_suara]);

  // Sinkronkan alarm native Android APK + dengarkan peluncuran alarm saat layar terkunci
  useEffect(() => {
    void syncNativeAlarms(db.Jadwal, db.Kelas, db.Pengingat, {
      soundId: settings.alarm_suara,
      fullScreenEnabled: settings.alarm_fullscreen,
      vibrateEnabled: settings.alarm_getar,
    });
  }, [
    db.Jadwal,
    db.Kelas,
    db.Pengingat,
    settings.alarm_suara,
    settings.alarm_fullscreen,
    settings.alarm_getar,
  ]);

  useEffect(() => {
    const checkPendingNative = async () => {
      const pending = await consumePendingNativeAlarm();
      if (pending) {
        fireAlarm(pending, true);
      }
    };
    void checkPendingNative();

    const handleNativeEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<Partial<ActiveAlarmItem>>).detail;
      if (detail && detail.title) {
        fireAlarm(
          {
            id: detail.id || `native-${Date.now()}`,
            kind: detail.kind === 'jadwal' ? 'jadwal' : 'pengingat',
            title: detail.title,
            subtitle: detail.subtitle || 'Pengingat JurnalE',
            timeLabel: detail.timeLabel || '',
            detail: detail.detail || '',
            kelasId: detail.kelasId,
            mapel: detail.mapel,
            targetId: detail.targetId,
            triggeredAt: Number(detail.triggeredAt) || Date.now(),
          },
          true
        );
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkPendingNative();
      }
    };

    window.addEventListener('jurnale-native-alarm', handleNativeEvent);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('jurnale-native-alarm', handleNativeEvent);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fireAlarm]);

  // Penjadwal alarm layar penuh & notifikasi web (berjalan setiap 10 detik + catch-up saat layar bangun)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const firedKey = 'jurnale_notified_today';
    const snoozeKey = 'jurnale_snoozed_alarms_v1';

    const evaluateAlarms = () => {
      const now = new Date();
      const nowMs = now.getTime();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const fired = safeJsonParse<string[]>(localStorage.getItem(firedKey) || '[]') || [];
      const cleanedFired = fired.filter((s) => s.includes(today));

      // 1. Cek alarm tunda (snooze)
      const snoozed =
        safeJsonParse<{ triggerAt: number; item: ActiveAlarmItem }[]>(
          localStorage.getItem(snoozeKey) || '[]'
        ) || [];
      if (snoozed.length > 0) {
        const remaining: typeof snoozed = [];
        let firedSnooze: ActiveAlarmItem | null = null;
        for (const s of snoozed) {
          if (nowMs >= s.triggerAt && nowMs - s.triggerAt <= 5 * 60_000 && !firedSnooze) {
            firedSnooze = { ...s.item, triggeredAt: nowMs };
          } else if (s.triggerAt > nowMs) {
            remaining.push(s);
          }
        }
        localStorage.setItem(snoozeKey, JSON.stringify(remaining));
        if (firedSnooze) {
          fireAlarm(firedSnooze);
          return;
        }
      }

      const nowMin = now.getHours() * 60 + now.getMinutes();

      // 2. Cek daftar Pengingat aktif (dengan jendela tangkap 2 menit agar tetap muncul saat layar baru dinyalakan)
      for (const rem of db.Pengingat) {
        if (!rem.aktif || !rem.jam) continue;
        const [rh, rm] = rem.jam.split(':').map(Number);
        const targetMin = (rh || 0) * 60 + (rm || 0);
        const diffMin = nowMin - targetMin;
        if (diffMin < 0 || diffMin > 2) continue;

        const matchDay =
          rem.pengulangan === 'harian' ||
          rem.tanggal === today ||
          (rem.pengulangan === 'mingguan' &&
            rem.tanggal &&
            new Date(`${rem.tanggal}T12:00:00`).getDay() === now.getDay());
        if (!matchDay) continue;

        const stamp = `rem-${rem.id}-${today}-${rem.jam}`;
        if (cleanedFired.includes(stamp)) continue;

        cleanedFired.push(stamp);
        localStorage.setItem(firedKey, JSON.stringify(cleanedFired));
        fireAlarm({
          id: stamp,
          kind: 'pengingat',
          title: rem.judul,
          subtitle:
            rem.pengulangan === 'harian'
              ? 'Pengingat Harian'
              : rem.pengulangan === 'mingguan'
                ? 'Pengingat Mingguan'
                : 'Pengingat Jadwal',
          timeLabel: rem.jam,
          detail: rem.catatan || 'Waktunya melaksanakan agenda pengingat Anda.',
          targetId: rem.id,
          triggeredAt: nowMs,
        });
        return;
      }

      // 3. Cek alarm Jadwal Mengajar
      const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
      const todayDay = dayNames[now.getDay()];
      for (const j of db.Jadwal) {
        if (!j.alarm_aktif || j.hari !== todayDay) continue;
        const [jh, jm] = (j.jam_mulai || '00:00').split(':').map(Number);
        const startMin = (jh || 0) * 60 + (jm || 0);
        const beforeMin = Number(j.alarm_menit_sebelum) || 0;
        const triggerMin = startMin - beforeMin;
        const diffMin = nowMin - triggerMin;
        if (diffMin < 0 || diffMin > 2) continue;

        const stamp = `jad-${j.id}-${today}-${triggerMin}`;
        if (cleanedFired.includes(stamp)) continue;

        const kelasName = db.Kelas.find((k) => k.id === j.kelas_id)?.nama_kelas || 'Kelas';
        cleanedFired.push(stamp);
        localStorage.setItem(firedKey, JSON.stringify(cleanedFired));
        fireAlarm({
          id: stamp,
          kind: 'jadwal',
          title: `${j.mata_pelajaran} — ${kelasName}`,
          subtitle: `Jadwal Mengajar Hari ${j.hari}`,
          timeLabel: `${j.jam_mulai}${j.jam_selesai ? ` – ${j.jam_selesai}` : ''}`,
          detail: `${beforeMin > 0 ? `${beforeMin} menit lagi · Mulai pukul ${j.jam_mulai}` : `Mulai pukul ${j.jam_mulai}`}${j.ruangan ? ` · ${j.ruangan}` : ''}`,
          kelasId: j.kelas_id,
          mapel: j.mata_pelajaran,
          targetId: j.id,
          jamKe: `${j.jam_mulai}–${j.jam_selesai}`,
          triggeredAt: nowMs,
        });
        return;
      }
    };

    evaluateAlarms();
    const interval = window.setInterval(evaluateAlarms, 10000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        evaluateAlarms();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [db.Jadwal, db.Kelas, db.Pengingat, fireAlarm]);

  const pullFromDrive = useCallback(async () => {
    if (authModeRef.current !== 'oauth') {
      toast('Masuk dengan Google terlebih dahulu untuk menarik data dari Drive.', 'info');
      return;
    }
    if (!getAccessToken()) {
      setHasGoogleToken(false);
      setNeedsAuth(true);
      toast('Silakan masuk kembali dengan Google terlebih dahulu.', 'info');
      return;
    }
    if (!navigator.onLine) {
      toast('Perangkat sedang offline. Sambungkan internet untuk menarik data dari Drive.', 'info');
      return;
    }
    if (isSyncingRef.current) return;

    isSyncingRef.current = true;
    setSyncState('syncing');
    setSyncMessage('Mengambil data dari Drive...');
    try {
      const boot = await oauthGetBootstrap({ userEmail: googleUser?.email });
      if (boot.unauthorized) {
        setHasGoogleToken(false);
        setNeedsAuth(true);
        setSyncState('error');
        setAuthNotice(boot.error || 'Sesi Google berakhir. Silakan masuk kembali.');
        toast('Sesi Google berakhir. Silakan masuk kembali.', 'error');
        return;
      }
      if (boot.ok && boot.data) {
        setSpreadsheet(boot.data.spreadsheet);
        mergeBootstrapData(boot.data.sheets);
        const syncedTs = nowISO();
        setLastSyncedAt(syncedTs);
        try {
          localStorage.setItem(META_LAST_SYNCED_KEY, syncedTs);
        } catch {
          // Abaikan
        }
        setSyncState(queueRef.current.length > 0 ? 'idle' : 'synced');
        setSyncMessage('Tersimpan di Drive');
        toast('Data terbaru berhasil ditarik dan digabungkan dari Google Drive.');
      } else {
        setSyncState('error');
        toast(boot.error || 'Gagal menarik data dari Google Drive.', 'error');
      }
    } finally {
      isSyncingRef.current = false;
    }
  }, [googleUser?.email, mergeBootstrapData, toast]);

  return (
    <StoreContext.Provider
      value={{
        db,
        profile,
        settings,
        spreadsheet,
        syncState,
        syncMessage,
        lastSyncedAt,
        pendingCount: queue.length,
        isOnline,
        cloudConnected,
        authMode,
        isCheckingAuth,
        needsAuth,
        googleUser,
        hasGoogleToken,
        isLoggingInGoogle,
        authNotice,
        allowOfflineBypass,
        setAllowOfflineBypass,
        hasStarted,
        isStorageReady,
        storageBackend,
        isBootstrapping,
        theme,
        colorMode,
        toasts,
        confirmState,
        activeAlarm,
        toast,
        dismissToast,
        askConfirm,
        closeConfirm,
        triggerAlarmPreview,
        dismissActiveAlarm,
        snoozeActiveAlarm,
        saveRecord,
        saveMany,
        deleteRecord,
        deleteMany,
        setSetting,
        updateProfile,
        setTheme,
        setColorMode,
        signInWithGoogle,
        disconnectGoogleAccount,
        startAppWithGoogle,
        pushAllLocalToDrive,
        pullFromDrive,
        syncNow,
        exportBackupJson,
        restoreBackupJson,
        logoutAndClearDevice,
        licenseState,
        isPro,
        isAdmin,
        isVerifyingLicense,
        activateLicense,
        refreshLicense,
        clearLocalLicense,
        openAktivasiPro,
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
