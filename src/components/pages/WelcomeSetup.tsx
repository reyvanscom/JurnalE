import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ClipboardCheck,
  FileSpreadsheet,
  Info,
  Leaf,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { APP_META } from '../../config';
import { useStore } from '../../context/StoreContext';
import type { Gender } from '../../types';
import { cleanText } from '../../utils/security';
import { BrandLogo } from '../ui/BrandLogo';
import { inputCls, labelCls } from '../ui/FeedbackOverlays';
import { GoogleSignInButton } from '../ui/GoogleSignInButton';

const LOGIN_BENEFITS = [
  {
    icon: ClipboardCheck,
    iconWrapClass: 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400',
    text: 'Isi absensi sekali ketuk, rekap otomatis jadi',
  },
  {
    icon: FileSpreadsheet,
    iconWrapClass: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400',
    text: 'Nilai akhir terhitung sendiri, ekspor ke Excel, Word, dan PDF',
  },
  {
    icon: Smartphone,
    iconWrapClass: 'bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400',
    text: 'Data aman di Google Drive Anda, ganti HP/perangkat tinggal masuk lagi',
  },
  {
    icon: RefreshCw,
    iconWrapClass: 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400',
    text: 'Bisa dipakai offline, tersinkron saat ada internet',
  },
] as const;

export function WelcomeLanding({ onProceedSetup }: { onProceedSetup: () => void }) {
  const {
    isBootstrapping,
    isLoggingInGoogle,
    authNotice,
    signInWithGoogle,
    startAppWithGoogle,
  } = useStore();

  const [showPermissionInfo, setShowPermissionInfo] = useState(false);

  const handleGoogleSignIn = async () => {
    const res = await signInWithGoogle();
    if (res.ok) {
      onProceedSetup();
    }
  };

  const handleStartLocal = async () => {
    const ok = await startAppWithGoogle();
    if (ok) {
      onProceedSetup();
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center px-4 py-8 sm:py-12 bg-gradient-to-br from-[#1d4ed8] via-[#2563eb] to-[#38bdf8] dark:from-slate-950 dark:via-[#0f2347] dark:to-slate-950">
      <div className="w-full max-w-[520px] mx-auto space-y-5">
        <main className="rounded-[28px] bg-white dark:bg-slate-900 shadow-[0_28px_80px_-24px_rgba(15,23,42,0.38)] dark:shadow-[0_28px_80px_-24px_rgba(0,0,0,0.65)] p-6 sm:p-8 space-y-6">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <BrandLogo size={38} />
              <div className="leading-tight">
                <div className="text-xl font-extrabold tracking-tight text-[#2563eb] dark:text-sky-400">
                  {APP_META.name}
                </div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Jurnal Guru Elektronik
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h1
                className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 leading-snug"
                style={{ textWrap: 'balance' }}
              >
                Administrasi guru beres, tinggal klik.
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Absensi, nilai, jurnal, wali kelas, ekstrakurikuler, dan Guru Wali selesai dari
                perangkat Anda tanpa buku tulis, tanpa hitung manual, tanpa tumpukan kertas.
              </p>
            </div>

            {authNotice && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-3 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authNotice}</span>
              </div>
            )}

            <ul className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
              {LOGIN_BENEFITS.map(({ icon: Icon, iconWrapClass, text }) => (
                <li
                  key={text}
                  className="flex items-center gap-3 text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 leading-snug"
                >
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${iconWrapClass}`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span>{text}</span>
                </li>
              ))}
            </ul>

            {showPermissionInfo && (
              <div className="rounded-2xl bg-blue-50/80 dark:bg-sky-950/40 border border-blue-100 dark:border-sky-900/60 p-3.5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <div className="font-semibold text-blue-900 dark:text-sky-200 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Izin Google Drive &amp; Sheets</span>
                </div>
                <p>
                  Dengan izin Anda, JurnalE hanya mengakses folder <strong>JurnalE</strong> dan
                  spreadsheet database milik Anda sendiri—bukan file pribadi Anda yang lain.
                </p>
              </div>
            )}
          </div>

          <div className="space-y-3 pt-1">
            <GoogleSignInButton
              fullWidth
              onClick={() => void handleGoogleSignIn()}
              loading={isLoggingInGoogle || isBootstrapping}
              label="Masuk dengan Google"
              loadingLabel="Menyiapkan Google Drive..."
            />

            <p className="flex items-center justify-center gap-1.5 text-center text-xs text-slate-600 dark:text-slate-300">
              <span>Gratis untuk mulai. Hemat kertas, ramah lingkungan.</span>
              <Leaf className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            </p>

            <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>
                Hanya mengakses file database JurnalE dengan{' '}
                <button
                  type="button"
                  onClick={() => setShowPermissionInfo((v) => !v)}
                  className="font-semibold text-[#2563eb] dark:text-sky-400 hover:underline cursor-pointer"
                >
                  izin Anda
                </button>
                .
              </span>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => void handleStartLocal()}
                disabled={isBootstrapping || isLoggingInGoogle}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[44px] cursor-pointer disabled:opacity-60 transition-colors"
              >
                <span>Mulai tanpa login (simpan lokal di perangkat)</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>
          </div>
        </main>

        <footer className="text-center text-xs text-sky-50/90 dark:text-slate-400">
          {APP_META.name} · {APP_META.tagline} · Dikembangkan oleh{' '}
          <span className="font-semibold text-white dark:text-slate-200">{APP_META.developer}</span>
        </footer>
      </div>
    </div>
  );
}

export function GoogleReconnectGate() {
  const {
    googleUser,
    authNotice,
    isLoggingInGoogle,
    isBootstrapping,
    signInWithGoogle,
    setAllowOfflineBypass,
    logoutAndClearDevice,
    askConfirm,
  } = useStore();

  return (
    <div className="min-h-screen flex flex-col justify-center px-4 py-8 sm:py-12 bg-gradient-to-br from-[#1d4ed8] via-[#2563eb] to-[#38bdf8] dark:from-slate-950 dark:via-[#0f2347] dark:to-slate-950">
      <div className="w-full max-w-md mx-auto space-y-6">
        <main className="rounded-[28px] bg-white dark:bg-slate-900 shadow-[0_28px_80px_-24px_rgba(15,23,42,0.38)] dark:shadow-[0_28px_80px_-24px_rgba(0,0,0,0.65)] p-6 sm:p-8 space-y-6">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <BrandLogo size={34} />
              <span className="text-xl font-extrabold tracking-tight text-[#2563eb] dark:text-sky-400">
                {APP_META.name}
              </span>
            </div>

            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Hubungkan kembali Google Drive
              </h1>
              <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Untuk keamanan, sesi akses Google Drive &amp; Google Sheets perlu disambungkan
                kembali pada sesi browser ini.
              </p>
            </div>

            {googleUser?.email && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 text-xs">
                <span className="text-slate-500 dark:text-slate-400 block">Akun terdaftar</span>
                <strong className="text-slate-900 dark:text-slate-100 break-all">
                  {googleUser.email}
                </strong>
              </div>
            )}

            {authNotice && (
              <div
                role="alert"
                className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 p-3 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authNotice}</span>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <GoogleSignInButton
              fullWidth
              onClick={() => void signInWithGoogle()}
              loading={isLoggingInGoogle || isBootstrapping}
              label="Lanjutkan dengan Google"
              loadingLabel="Menghubungkan Drive..."
            />

            <button
              type="button"
              onClick={() => setAllowOfflineBypass(true)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[42px] cursor-pointer"
            >
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              <span>Gunakan Offline Sementara</span>
            </button>

            <button
              type="button"
              onClick={() =>
                askConfirm({
                  title: 'Keluar & hapus cache perangkat?',
                  message:
                    'Data di Google Drive tetap aman. Cache lokal dan sesi di perangkat ini akan dibersihkan.',
                  confirmLabel: 'Keluar',
                  destructive: true,
                  onConfirm: logoutAndClearDevice,
                })
              }
              className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline py-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar / Ganti Akun</span>
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}

export function InitialSetup({ onComplete }: { onComplete: () => void }) {
  const { profile, googleUser, updateProfile, setSetting, toast } = useStore();

  const [namaLengkap, setNamaLengkap] = useState(
    () => profile?.nama_lengkap || googleUser?.displayName || ''
  );
  const [namaPanggilan, setNamaPanggilan] = useState(() => {
    if (profile?.nama_panggilan) return profile.nama_panggilan;
    if (googleUser?.displayName) return googleUser.displayName.split(' ')[0] || '';
    return '';
  });
  const [jenisKelamin, setJenisKelamin] = useState<Gender>(profile?.jenis_kelamin || 'P');
  const [namaSekolah, setNamaSekolah] = useState(profile?.nama_sekolah || '');
  const [mapel, setMapel] = useState(profile?.mata_pelajaran || '');

  useEffect(() => {
    if (!namaLengkap && googleUser?.displayName) {
      setNamaLengkap(googleUser.displayName);
      if (!namaPanggilan) {
        setNamaPanggilan(googleUser.displayName.split(' ')[0] || '');
      }
    }
  }, [googleUser?.displayName, namaLengkap, namaPanggilan]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleanText(namaLengkap) || !cleanText(namaSekolah)) {
      toast('Nama lengkap dan nama sekolah wajib diisi.', 'error');
      return;
    }
    updateProfile({
      nama_lengkap: cleanText(namaLengkap, 120),
      nama_panggilan: cleanText(namaPanggilan || namaLengkap.split(' ')[0], 60),
      jenis_kelamin: jenisKelamin,
      nama_sekolah: cleanText(namaSekolah, 150),
      mata_pelajaran: cleanText(mapel, 100),
    });
    setSetting('setup_selesai', 'true');
    toast('Profil guru tersimpan! Selamat menggunakan JurnalE.');
    onComplete();
  };

  return (
    <div className="min-h-screen flex flex-col justify-center px-4 py-8 sm:py-12 bg-gradient-to-br from-[#1d4ed8] via-[#2563eb] to-[#38bdf8] dark:from-slate-950 dark:via-[#0f2347] dark:to-slate-950">
      <div className="w-full max-w-xl mx-auto space-y-6">
        <header className="text-center space-y-2 px-1">
          <h1
            className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-tight drop-shadow-[0_1px_12px_rgba(15,23,42,0.22)]"
            style={{ textWrap: 'balance' }}
          >
            Lengkapi data guru Anda
          </h1>
          <p className="text-xs sm:text-sm text-sky-50/95 dark:text-slate-300 leading-relaxed max-w-md mx-auto">
            Cukup isi profil singkat ini sekali. Data kelas, siswa, dan jadwal dapat diatur nanti di
            dalam menu aplikasi.
          </p>
        </header>

        <main className="rounded-[28px] bg-white dark:bg-slate-900 shadow-[0_28px_80px_-24px_rgba(15,23,42,0.38)] dark:shadow-[0_28px_80px_-24px_rgba(0,0,0,0.65)] p-6 sm:p-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <BrandLogo size={32} />
                <span className="text-xl font-extrabold tracking-tight text-[#2563eb] dark:text-sky-400">
                  {APP_META.name}
                </span>
              </div>

              <div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Pengaturan awal
                </h2>
                <div className="mt-2 flex items-center gap-3">
                  <span className="h-[3px] w-10 rounded-full bg-gradient-to-r from-[#1d4ed8] to-[#0ea5e9]" />
                  <span className="text-xs text-slate-400 dark:text-slate-500">
                    {googleUser?.email || 'Data guru saja'}
                  </span>
                </div>
              </div>

              <div>
                <label className={labelCls}>Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={namaLengkap}
                  onChange={(e) => setNamaLengkap(e.target.value)}
                  placeholder="Contoh: Budi Santoso, S.Pd."
                  className={inputCls}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Nama Panggilan</label>
                  <input
                    type="text"
                    value={namaPanggilan}
                    onChange={(e) => setNamaPanggilan(e.target.value)}
                    placeholder="Pak Budi / Bu Rina"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Jenis Kelamin</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['L', 'P'] as Gender[]).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setJenisKelamin(g)}
                        className={`rounded-xl border text-xs font-semibold min-h-[44px] cursor-pointer transition-colors ${
                          jenisKelamin === g
                            ? 'border-[#2563eb] bg-blue-50 text-[#1d4ed8] dark:bg-sky-950/60 dark:border-sky-400 dark:text-sky-200'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {g === 'L' ? 'Laki-laki' : 'Perempuan'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className={labelCls}>Nama Sekolah *</label>
                <input
                  type="text"
                  required
                  value={namaSekolah}
                  onChange={(e) => setNamaSekolah(e.target.value)}
                  placeholder="Contoh: SMP Negeri 1 Nusantara"
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Mata Pelajaran Utama</label>
                <input
                  type="text"
                  value={mapel}
                  onChange={(e) => setMapel(e.target.value)}
                  placeholder="Contoh: Matematika / Guru Kelas"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#1d4ed8] via-[#2563eb] to-[#0ea5e9] hover:brightness-105 active:scale-[0.99] text-white text-sm font-bold tracking-wide shadow-[0_12px_28px_-8px_rgba(37,99,235,0.52)] min-h-[48px] cursor-pointer transition-all"
              >
                <span>Simpan &amp; Masuk ke Beranda</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
                Kelas &amp; data siswa dapat ditambahkan nanti di menu{' '}
                <strong className="text-slate-700 dark:text-slate-200">Data Siswa &amp; Kelas</strong>.
              </p>
            </div>
          </form>
        </main>
      </div>
    </div>
  );
}
