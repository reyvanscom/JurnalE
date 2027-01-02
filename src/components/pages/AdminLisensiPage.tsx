import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  Infinity as InfinityIcon,
  KeyRound,
  Loader2,
  LogIn,
  MailCheck,
  MessageSquareText,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Unlink,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  adminActivateDirectEmail,
  adminGenerateLicenseCodes,
  adminListLicenseCodes,
  adminListProLicenses,
  adminUpdateLicenseCode,
  adminUpdateProLicense,
  parseFirestoreErrorMessage,
} from '../../services/licenseFirestore';
import type {
  CloudLicenseCodeRecord,
  CloudProLicenseRecord,
  GeneratedLicenseCodeItem,
} from '../../types';
import { formatLicenseDateId, isValidEmailAddress } from '../../utils/license';
import { inputCls, labelCls, SectionHeader } from '../ui/FeedbackOverlays';

type AdminTab = 'direct' | 'codes' | 'manage';
type ManageSubTab = 'licenses' | 'codes';
type DurationPreset = '365' | '180' | '0' | 'custom';

function resolveDurationDays(preset: DurationPreset, customDays: string): number {
  if (preset === '365') return 365;
  if (preset === '180') return 180;
  if (preset === '0') return 0;
  const n = Math.floor(Number(customDays) || 0);
  return Math.max(1, Math.min(3650, n || 30));
}

function formatDurationLabel(days: number): string {
  if (!days || days <= 0) return 'Selamanya';
  if (days === 365) return '1 Tahun (365 hari)';
  if (days === 180) return '6 Bulan (180 hari)';
  return `${days} hari`;
}

function buildDirectWaMessage(email: string, expiresAt: string | null): string {
  const masa = expiresAt ? `berlaku hingga ${formatLicenseDateId(expiresAt)}` : 'masa aktif Selamanya';
  return [
    'Halo Bapak/Ibu Guru,',
    '',
    `Lisensi *JurnalE Pro* untuk akun Google *${email}* sudah berhasil diaktifkan secara langsung (${masa}).`,
    '',
    'Cara menggunakan:',
    '1. Buka aplikasi JurnalE',
    '2. Masuk dengan akun Google tersebut (atau buka menu Lisensi Pro lalu klik *Cek Aktivasi Email*)',
    '3. Semua fitur Pro langsung terbuka tanpa perlu memasukkan kode.',
    '',
    'Terima kasih telah menggunakan JurnalE!',
  ].join('\n');
}

function buildCodeWaMessage(code: string, durationDays: number): string {
  return [
    'Halo Bapak/Ibu Guru,',
    '',
    `Berikut kode aktivasi *JurnalE Pro* (${formatDurationLabel(durationDays)}):`,
    `*${code}*`,
    '',
    'Cara aktivasi:',
    '1. Buka aplikasi JurnalE > masuk ke menu *Lisensi Pro*',
    '2. Pastikan email Google yang login sesuai dengan akun Anda',
    '3. Masukkan kode di atas lalu klik *Aktifkan*.',
    '',
    'Satu kode hanya terikat pada satu akun Google. Terima kasih!',
  ].join('\n');
}

export function AdminLisensiPage() {
  const { isAdmin, googleUser, isLoggingInGoogle, signInWithGoogle, toast, askConfirm } =
    useStore();

  const [activeTab, setActiveTab] = useState<AdminTab>('direct');
  const [manageTab, setManageTab] = useState<ManageSubTab>('licenses');

  const [proLicenses, setProLicenses] = useState<CloudProLicenseRecord[]>([]);
  const [licenseCodes, setLicenseCodes] = useState<CloudLicenseCodeRecord[]>([]);
  const [isLoadingLists, setIsLoadingLists] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  // Form Aktivasi Langsung
  const [directEmail, setDirectEmail] = useState('');
  const [directPreset, setDirectPreset] = useState<DurationPreset>('365');
  const [directCustomDays, setDirectCustomDays] = useState('30');
  const [directNote, setDirectNote] = useState('');
  const [isActivatingDirect, setIsActivatingDirect] = useState(false);
  const [lastActivatedRecord, setLastActivatedRecord] = useState<CloudProLicenseRecord | null>(
    null
  );

  // Form Buat Kode Lisensi
  const [codeCount, setCodeCount] = useState('1');
  const [codePreset, setCodePreset] = useState<DurationPreset>('365');
  const [codeCustomDays, setCodeCustomDays] = useState('30');
  const [codeNote, setCodeNote] = useState('');
  const [isGeneratingCodes, setIsGeneratingCodes] = useState(false);
  const [generatedCodes, setGeneratedCodes] = useState<GeneratedLicenseCodeItem[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Filter & Search Kelola
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'aktif' | 'terpakai' | 'dicabut'>('all');
  const [busyRowId, setBusyRowId] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setIsLoadingLists(true);
    setListError(null);
    try {
      const [licenses, codes] = await Promise.all([
        adminListProLicenses(120),
        adminListLicenseCodes(120),
      ]);
      setProLicenses(licenses);
      setLicenseCodes(codes);
    } catch (err) {
      setListError(parseFirestoreErrorMessage(err));
    } finally {
      setIsLoadingLists(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      void loadAdminData();
    }
  }, [isAdmin, loadAdminData]);

  const copyText = async (text: string, key: string, successLabel: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast(successLabel);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      toast('Gagal menyalin ke clipboard.', 'error');
    }
  };

  const stats = useMemo(() => {
    const now = Date.now();
    const activeLicenses = proLicenses.filter((item) => {
      if (item.status !== 'aktif') return false;
      if (!item.expiresAt) return true;
      const ms = Date.parse(item.expiresAt);
      return Number.isNaN(ms) || ms > now;
    }).length;
    const availableCodes = licenseCodes.filter((c) => c.status === 'aktif').length;
    const usedCodes = licenseCodes.filter((c) => c.status === 'terpakai').length;
    return {
      totalLicenses: proLicenses.length,
      activeLicenses,
      availableCodes,
      usedCodes,
    };
  }, [proLicenses, licenseCodes]);

  const filteredLicenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return proLicenses.filter((item) => {
      if (statusFilter === 'aktif' && item.status !== 'aktif') return false;
      if (statusFilter === 'dicabut' && item.status !== 'dicabut') return false;
      if (statusFilter === 'terpakai') return false;
      if (!q) return true;
      return (
        item.email.toLowerCase().includes(q) ||
        item.note.toLowerCase().includes(q) ||
        item.grantedBy.toLowerCase().includes(q)
      );
    });
  }, [proLicenses, searchQuery, statusFilter]);

  const filteredCodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return licenseCodes.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.codeHint.toLowerCase().includes(q) ||
        item.boundEmail.toLowerCase().includes(q) ||
        item.note.toLowerCase().includes(q)
      );
    });
  }, [licenseCodes, searchQuery, statusFilter]);

  const handleDirectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = directEmail.trim().toLowerCase();
    if (!isValidEmailAddress(cleanEmail)) {
      toast('Masukkan alamat email Google yang valid.', 'error');
      return;
    }

    const days = resolveDurationDays(directPreset, directCustomDays);
    setIsActivatingDirect(true);
    try {
      const record = await adminActivateDirectEmail({
        email: cleanEmail,
        durationDays: days,
        note: directNote,
      });
      setLastActivatedRecord(record);
      setDirectEmail('');
      setDirectNote('');
      toast(`Akun ${record.email} berhasil diaktifkan ke Paket Pro!`);
      await loadAdminData();
    } catch (err) {
      toast(parseFirestoreErrorMessage(err), 'error');
    } finally {
      setIsActivatingDirect(false);
    }
  };

  const handleGenerateCodesSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const count = Math.max(1, Math.min(20, Math.floor(Number(codeCount) || 1)));
    const days = resolveDurationDays(codePreset, codeCustomDays);

    setIsGeneratingCodes(true);
    try {
      const created = await adminGenerateLicenseCodes({
        count,
        durationDays: days,
        note: codeNote,
      });
      setGeneratedCodes(created);
      setCodeNote('');
      toast(`${created.length} kode lisensi Pro berhasil dibuat.`);
      await loadAdminData();
    } catch (err) {
      toast(parseFirestoreErrorMessage(err), 'error');
    } finally {
      setIsGeneratingCodes(false);
    }
  };

  const handleExtendOneYear = async (item: CloudProLicenseRecord) => {
    setBusyRowId(item.id);
    try {
      const baseMs =
        item.expiresAt && !Number.isNaN(Date.parse(item.expiresAt))
          ? Math.max(Date.now(), Date.parse(item.expiresAt))
          : Date.now();
      const nextDate = new Date(baseMs + 365 * 24 * 60 * 60 * 1000);
      await adminUpdateProLicense(item.id, {
        status: 'aktif',
        expiresAt: nextDate,
      });
      toast(`Masa aktif ${item.email} diperpanjang +1 tahun.`);
      await loadAdminData();
    } catch (err) {
      toast(parseFirestoreErrorMessage(err), 'error');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleMakeLifetime = async (item: CloudProLicenseRecord) => {
    setBusyRowId(item.id);
    try {
      await adminUpdateProLicense(item.id, {
        status: 'aktif',
        expiresAt: null,
      });
      toast(`Masa aktif ${item.email} diubah menjadi Selamanya.`);
      await loadAdminData();
    } catch (err) {
      toast(parseFirestoreErrorMessage(err), 'error');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleToggleLicenseStatus = (item: CloudProLicenseRecord) => {
    const nextStatus = item.status === 'aktif' ? 'dicabut' : 'aktif';
    const run = async () => {
      setBusyRowId(item.id);
      try {
        await adminUpdateProLicense(item.id, { status: nextStatus });
        toast(
          nextStatus === 'dicabut'
            ? `Lisensi ${item.email} dicabut.`
            : `Lisensi ${item.email} diaktifkan kembali.`
        );
        await loadAdminData();
      } catch (err) {
        toast(parseFirestoreErrorMessage(err), 'error');
      } finally {
        setBusyRowId(null);
      }
    };

    if (nextStatus === 'dicabut') {
      askConfirm({
        title: 'Cabut lisensi Pro?',
        message: `Akun ${item.email} akan otomatis kembali ke Paket Gratis saat pemeriksaan berikutnya. Data mengajar guru tidak akan terhapus.`,
        confirmLabel: 'Cabut Lisensi',
        destructive: true,
        onConfirm: () => void run(),
      });
    } else {
      void run();
    }
  };

  const handleToggleCodeStatus = (code: CloudLicenseCodeRecord) => {
    const nextStatus = code.status === 'dicabut' ? 'aktif' : 'dicabut';
    const run = async () => {
      setBusyRowId(code.codeHash);
      try {
        await adminUpdateLicenseCode(code.codeHash, { status: nextStatus });
        toast(
          nextStatus === 'dicabut'
            ? `Kode ${code.codeHint} dicabut.`
            : `Kode ${code.codeHint} diaktifkan kembali.`
        );
        await loadAdminData();
      } catch (err) {
        toast(parseFirestoreErrorMessage(err), 'error');
      } finally {
        setBusyRowId(null);
      }
    };

    if (nextStatus === 'dicabut') {
      askConfirm({
        title: 'Cabut kode lisensi?',
        message: `Kode ${code.codeHint} tidak lagi dapat diklaim oleh pengguna.`,
        confirmLabel: 'Cabut Kode',
        destructive: true,
        onConfirm: () => void run(),
      });
    } else {
      void run();
    }
  };

  const handleUnbindCode = (code: CloudLicenseCodeRecord) => {
    askConfirm({
      title: 'Lepas ikatan email pada kode?',
      message: `Kode ${code.codeHint} akan direset menjadi belum terpakai sehingga dapat diklaim oleh email Google lain. (Catatan: jika ingin mencabut Pro pada email ${code.boundEmail}, cabut juga di tab Daftar Email Pro.)`,
      confirmLabel: 'Lepas Ikatan',
      destructive: true,
      onConfirm: () => {
        void (async () => {
          setBusyRowId(code.codeHash);
          try {
            await adminUpdateLicenseCode(code.codeHash, { unbindEmail: true });
            toast(`Ikatan email pada kode ${code.codeHint} dilepas.`);
            await loadAdminData();
          } catch (err) {
            toast(parseFirestoreErrorMessage(err), 'error');
          } finally {
            setBusyRowId(null);
          }
        })();
      },
    });
  };

  if (!isAdmin) {
    return (
      <div className="max-w-2xl space-y-4">
        <SectionHeader
          title="Panel Admin Penjual"
          subtitle="Area khusus penjual untuk aktivasi langsung dan pengelolaan kode lisensi JurnalE Pro."
        />
        <div className="surface-card rounded-2xl p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Akses Terbatas untuk Admin Penjual
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {googleUser?.email
                  ? `Akun ${googleUser.email} tidak terdaftar sebagai admin penjual JurnalE.`
                  : 'Silakan masuk menggunakan akun Google admin penjual yang terdaftar untuk mengelola lisensi Pro.'}
              </p>
            </div>
          </div>
          {!googleUser?.email && (
            <button
              type="button"
              disabled={isLoggingInGoogle}
              onClick={() => void signInWithGoogle()}
              className="accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold min-h-[44px] cursor-pointer disabled:opacity-50"
            >
              {isLoggingInGoogle ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              <span>Masuk dengan Akun Admin Google</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SectionHeader
          title="Panel Admin Penjual"
          subtitle="Aktifkan Pro langsung lewat email Google pembeli, buat kode lisensi, dan kelola masa aktif."
        />
        <button
          type="button"
          disabled={isLoadingLists}
          onClick={() => void loadAdminData()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px] cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLists ? 'animate-spin' : ''}`} />
          <span>Muat Ulang</span>
        </button>
      </div>

      {/* Ringkasan Angka */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Akun Pro Aktif</div>
          <div className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {stats.activeLicenses}
          </div>
        </div>
        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Riwayat Lisensi</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {stats.totalLicenses}
          </div>
        </div>
        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Kode Siap Jual</div>
          <div className="mt-1 text-2xl font-bold text-sky-600 dark:text-sky-400 tabular-nums">
            {stats.availableCodes}
          </div>
        </div>
        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Kode Sudah Terpakai</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {stats.usedCodes}
          </div>
        </div>
      </div>

      {listError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{listError}</span>
        </div>
      )}

      {/* Tab Navigasi Panel Admin */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('direct')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer min-h-[42px] transition-colors ${
            activeTab === 'direct'
              ? 'accent-btn'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <MailCheck className="w-4 h-4" />
          <span>Aktivasi Langsung</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('codes')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer min-h-[42px] transition-colors ${
            activeTab === 'codes'
              ? 'accent-btn'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <KeyRound className="w-4 h-4" />
          <span>Buat Kode Lisensi</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('manage')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer min-h-[42px] transition-colors ${
            activeTab === 'manage'
              ? 'accent-btn'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Daftar Lisensi & Kode</span>
        </button>
      </div>

      {/* Tab 1: Aktivasi Langsung via Email Google */}
      {activeTab === 'direct' && (
        <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Aktivasi Pro Langsung ke Email Google Pembeli
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Guru cukup login dengan akun Google yang sama di JurnalE — Pro langsung terbuka
              otomatis tanpa perlu mengetik kode.
            </p>
          </div>

          <form onSubmit={(e) => void handleDirectSubmit(e)} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelCls} htmlFor="admin-direct-email">
                  Email Google Pembeli *
                </label>
                <input
                  id="admin-direct-email"
                  type="email"
                  required
                  value={directEmail}
                  onChange={(e) => setDirectEmail(e.target.value)}
                  placeholder="contoh.guru@gmail.com"
                  className={inputCls}
                  autoComplete="off"
                />
              </div>

              <div>
                <label className={labelCls} htmlFor="admin-direct-duration">
                  Masa Aktif Lisensi *
                </label>
                <select
                  id="admin-direct-duration"
                  value={directPreset}
                  onChange={(e) => setDirectPreset(e.target.value as DurationPreset)}
                  className={inputCls}
                >
                  <option value="365">1 Tahun (365 hari)</option>
                  <option value="180">6 Bulan (180 hari)</option>
                  <option value="0">Selamanya (Lifetime)</option>
                  <option value="custom">Custom Jumlah Hari</option>
                </select>
              </div>
            </div>

            {directPreset === 'custom' && (
              <div className="max-w-xs">
                <label className={labelCls} htmlFor="admin-direct-custom-days">
                  Jumlah Hari Aktif (1 – 3650)
                </label>
                <input
                  id="admin-direct-custom-days"
                  type="number"
                  min={1}
                  max={3650}
                  value={directCustomDays}
                  onChange={(e) => setDirectCustomDays(e.target.value)}
                  className={inputCls}
                />
              </div>
            )}

            <div>
              <label className={labelCls} htmlFor="admin-direct-note">
                Catatan Penjual (Opsional)
              </label>
              <input
                id="admin-direct-note"
                type="text"
                maxLength={240}
                value={directNote}
                onChange={(e) => setDirectNote(e.target.value)}
                placeholder="Contoh: Ibu Rina - SMAN 1 / Transfer BCA 0812..."
                className={inputCls}
              />
            </div>

            <button
              type="submit"
              disabled={isActivatingDirect || !directEmail.trim()}
              className="accent-btn inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold min-h-[44px] cursor-pointer disabled:opacity-50"
            >
              {isActivatingDirect ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Mengaktifkan Pro...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Aktifkan Pro Langsung</span>
                </>
              )}
            </button>
          </form>

          {lastActivatedRecord && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-3">
              <div className="flex items-start gap-2.5 text-emerald-900 dark:text-emerald-200 text-xs sm:text-sm">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <strong>{lastActivatedRecord.email}</strong> sekarang aktif di{' '}
                  <strong>Paket Pro</strong> (berlaku:{' '}
                  <strong>{formatLicenseDateId(lastActivatedRecord.expiresAt)}</strong>).
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  void copyText(
                    buildDirectWaMessage(
                      lastActivatedRecord.email,
                      lastActivatedRecord.expiresAt
                    ),
                    `wa-direct-${lastActivatedRecord.id}`,
                    'Pesan konfirmasi WhatsApp disalin.'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 cursor-pointer"
              >
                {copiedKey === `wa-direct-${lastActivatedRecord.id}` ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <MessageSquareText className="w-3.5 h-3.5" />
                )}
                <span>Salin Pesan Konfirmasi WhatsApp</span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* Tab 2: Generator Kode Lisensi JRN-XXXX-XXXX-XXXX */}
      {activeTab === 'codes' && (
        <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Buat Kode Lisensi Baru
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Cocok untuk voucher, penjualan tanpa menanyakan email terlebih dahulu, atau paket
              bundling sekolah.
            </p>
          </div>

          <form onSubmit={(e) => void handleGenerateCodesSubmit(e)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className={labelCls} htmlFor="admin-code-count">
                  Jumlah Kode (1 – 20)
                </label>
                <input
                  id="admin-code-count"
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={codeCount}
                  onChange={(e) => setCodeCount(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls} htmlFor="admin-code-duration">
                  Masa Aktif Setelah Diklaim
                </label>
                <select
                  id="admin-code-duration"
                  value={codePreset}
                  onChange={(e) => setCodePreset(e.target.value as DurationPreset)}
                  className={inputCls}
                >
                  <option value="365">1 Tahun (365 hari)</option>
                  <option value="180">6 Bulan (180 hari)</option>
                  <option value="0">Selamanya (Lifetime)</option>
                  <option value="custom">Custom Jumlah Hari</option>
                </select>
              </div>

              <div>
                <label className={labelCls} htmlFor="admin-code-note">
                  Catatan Batch (Opsional)
                </label>
                <input
                  id="admin-code-note"
                  type="text"
                  maxLength={240}
                  value={codeNote}
                  onChange={(e) => setCodeNote(e.target.value)}
                  placeholder="Mis. Stok Mei / Sekolah X"
                  className={inputCls}
                />
              </div>
            </div>

            {codePreset === 'custom' && (
              <div className="max-w-xs">
                <label className={labelCls} htmlFor="admin-code-custom-days">
                  Jumlah Hari Aktif (1 – 3650)
                </label>
                <input
                  id="admin-code-custom-days"
                  type="number"
                  min={1}
                  max={3650}
                  value={codeCustomDays}
                  onChange={(e) => setCodeCustomDays(e.target.value)}
                  className={inputCls}
                />
              </div>
            )}

            <button
              type="submit"
              disabled={isGeneratingCodes}
              className="accent-btn inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold min-h-[44px] cursor-pointer disabled:opacity-50"
            >
              {isGeneratingCodes ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Membuat Kode...</span>
                </>
              ) : (
                <>
                  <KeyRound className="w-4 h-4" />
                  <span>Buat Kode Lisensi</span>
                </>
              )}
            </button>
          </form>

          {generatedCodes.length > 0 && (
            <div className="rounded-xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/60 dark:bg-sky-950/30 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Kode Lisensi Baru ({generatedCodes.length})
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Segera salin dan kirim ke pembeli. Demi keamanan, kode lengkap hanya tampil
                    sekali saat dibuat.
                  </p>
                </div>
                {generatedCodes.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        generatedCodes.map((c) => c.code).join('\n'),
                        'copy-all-codes',
                        'Semua kode baru disalin.'
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
                  >
                    {copiedKey === 'copy-all-codes' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>Salin Semua</span>
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {generatedCodes.map((item) => (
                  <div
                    key={item.codeHash}
                    className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-mono text-sm font-bold tracking-wider text-slate-900 dark:text-slate-100">
                        {item.code}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatDurationLabel(item.durationDays)}
                        {item.note ? ` · ${item.note}` : ''}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(
                            item.code,
                            `code-${item.codeHash}`,
                            `Kode ${item.code} disalin.`
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {copiedKey === `code-${item.codeHash}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>Salin Kode</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(
                            buildCodeWaMessage(item.code, item.durationDays),
                            `wa-${item.codeHash}`,
                            'Template pesan WhatsApp disalin.'
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-xs font-medium text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/70 cursor-pointer"
                      >
                        {copiedKey === `wa-${item.codeHash}` ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <MessageSquareText className="w-3.5 h-3.5" />
                        )}
                        <span>Salin Pesan WA</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Tab 3: Daftar & Pengelolaan Lisensi / Kode */}
      {activeTab === 'manage' && (
        <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => {
                  setManageTab('licenses');
                  setStatusFilter('all');
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  manageTab === 'licenses'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Daftar Email Pro ({proLicenses.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setManageTab('codes');
                  setStatusFilter('all');
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  manageTab === 'codes'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Daftar Kode ({licenseCodes.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    manageTab === 'licenses' ? 'Cari email atau catatan...' : 'Cari kode / email...'
                  }
                  className={`${inputCls} pl-9`}
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | 'aktif' | 'terpakai' | 'dicabut')
                }
                aria-label="Filter status"
                className={`${inputCls} w-auto min-w-[125px]`}
              >
                <option value="all">Semua Status</option>
                <option value="aktif">Aktif</option>
                {manageTab === 'codes' && <option value="terpakai">Terpakai</option>}
                <option value="dicabut">Dicabut</option>
              </select>
            </div>
          </div>

          {isLoadingLists ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin accent-text" />
              <span>Memuat data lisensi...</span>
            </div>
          ) : manageTab === 'licenses' ? (
            filteredLicenses.length === 0 ? (
              <div className="py-10 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Belum ada data lisensi email yang sesuai filter.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
                {filteredLicenses.map((item) => {
                  const isBusy = busyRowId === item.id;
                  const isExpired =
                    Boolean(item.expiresAt) &&
                    !Number.isNaN(Date.parse(item.expiresAt || '')) &&
                    Date.now() > Date.parse(item.expiresAt || '');
                  return (
                    <div
                      key={item.id}
                      className="p-3.5 sm:p-4 bg-white dark:bg-slate-900 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 break-all">
                            {item.email}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                              item.status === 'dicabut'
                                ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                : isExpired
                                  ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                  : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            }`}
                          >
                            {item.status === 'dicabut'
                              ? 'Dicabut'
                              : isExpired
                                ? 'Kedaluwarsa'
                                : 'Aktif'}
                          </span>
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {item.activationType === 'direct' ? 'Langsung' : 'Kode'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
                          <span>Berlaku: {formatLicenseDateId(item.expiresAt)}</span>
                          <span>Diaktifkan: {formatLicenseDateId(item.activatedAt)}</span>
                          {item.note && <span>Catatan: {item.note}</span>}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleExtendOneYear(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                          <span>+1 Tahun</span>
                        </button>
                        {item.expiresAt !== null && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleMakeLifetime(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                          >
                            <InfinityIcon className="w-3.5 h-3.5" />
                            <span>Selamanya</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleLicenseStatus(item)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                            item.status === 'aktif'
                              ? 'border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                              : 'border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                          }`}
                        >
                          {item.status === 'aktif' ? (
                            <span>Cabut</span>
                          ) : (
                            <>
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Aktifkan</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : filteredCodes.length === 0 ? (
            <div className="py-10 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Belum ada kode lisensi yang sesuai filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
              {filteredCodes.map((code) => {
                const isBusy = busyRowId === code.codeHash;
                return (
                  <div
                    key={code.codeHash}
                    className="p-3.5 sm:p-4 bg-white dark:bg-slate-900 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                          {code.codeHint}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                            code.status === 'dicabut'
                              ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              : code.status === 'terpakai'
                                ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                                : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          }`}
                        >
                          {code.status === 'terpakai'
                            ? 'Terpakai'
                            : code.status === 'dicabut'
                              ? 'Dicabut'
                              : 'Siap Pakai'}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {formatDurationLabel(code.durationDays)}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
                        {code.boundEmail ? (
                          <span className="text-slate-700 dark:text-slate-200 font-medium break-all">
                            Email: {code.boundEmail}
                          </span>
                        ) : (
                          <span>Belum diklaim</span>
                        )}
                        {code.expiresAt && <span>Berakhir: {formatLicenseDateId(code.expiresAt)}</span>}
                        {code.note && <span>Catatan: {code.note}</span>}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {code.status === 'terpakai' && code.boundEmail && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleUnbindCode(code)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                        >
                          <Unlink className="w-3.5 h-3.5" />
                          <span>Lepas Email</span>
                        </button>
                      )}
                      {code.status !== 'terpakai' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleCodeStatus(code)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                            code.status === 'dicabut'
                              ? 'border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                              : 'border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                          }`}
                        >
                          {code.status === 'dicabut' ? 'Aktifkan' : 'Cabut'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
