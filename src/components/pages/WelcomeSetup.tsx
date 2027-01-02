import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  Cloud,
  Info,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { APP_META } from '../../config';
import { useStore } from '../../context/StoreContext';
import type { Gender } from '../../types';
import { cleanText } from '../../utils/security';
import { DriveSetupGuideModal } from '../drive/DriveSetupGuide';
import { BrandLogo } from '../ui/BrandLogo';
import { inputCls, labelCls } from '../ui/FeedbackOverlays';

const LOGIN_ILLUSTRATION_SRC = '/assets/aistudio/1eb13432-a9e3-4d25-9087-fac2029f01db_613b68ca.png';

function OnboardingArtPanel() {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="relative h-full min-h-[220px] sm:min-h-[260px] lg:min-h-[460px] w-full rounded-[22px] bg-gradient-to-br from-[#2563eb] via-[#60a5fa] to-[#e0f2fe] dark:from-slate-800 dark:via-sky-950/50 dark:to-slate-900 overflow-hidden flex items-center justify-center">
      {!imgFailed ? (
        <img
          src={LOGIN_ILLUSTRATION_SRC}
          alt="Ilustrasi guru JurnalE menyiapkan jadwal, absensi, dan jurnal mengajar"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-right"
        />
      ) : (
        <div className="flex flex-col items-center justify-center text-center p-8 text-white dark:text-sky-100">
          <BrandLogo size={64} />
          <div className="mt-4 text-lg font-bold">{APP_META.name}</div>
          <p className="mt-1 text-xs opacity-90 max-w-xs">{APP_META.tagline}</p>
        </div>
      )}
    </div>
  );
}

export function WelcomeLanding({ onProceedSetup }: { onProceedSetup: () => void }) {
  const { cloudConnected, scriptUrl, isBootstrapping, startAppWithGoogle, connectDriveUrl } =
    useStore();
  const [showPermissionInfo, setShowPermissionInfo] = useState(false);
  const [showDriveForm, setShowDriveForm] = useState(false);
  const [showDriveGuide, setShowDriveGuide] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [urlInput, setUrlInput] = useState(scriptUrl || '');
  const [urlError, setUrlError] = useState('');
  const [isConnectingUrl, setIsConnectingUrl] = useState(false);

  const handleStart = async () => {
    if (!agreed) return;
    const ok = await startAppWithGoogle();
    if (ok) {
      onProceedSetup();
    }
  };

  const handleConnectUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError('');
    setIsConnectingUrl(true);
    const res = await connectDriveUrl(urlInput);
    setIsConnectingUrl(false);
    if (res.ok) {
      setShowDriveForm(false);
    } else {
      setUrlError(res.error || 'Gagal menghubungkan URL Apps Script.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center px-4 py-8 sm:py-12 bg-gradient-to-br from-[#1d4ed8] via-[#2563eb] to-[#38bdf8] dark:from-slate-950 dark:via-[#0f2347] dark:to-slate-950">
      <div className="w-full max-w-5xl mx-auto space-y-6">
        {/* Top editorial headline matching reference */}
        <header className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-8 items-end px-1">
          <div className="md:col-span-7">
            <h1
              className="text-2xl sm:text-3xl lg:text-[34px] font-extrabold tracking-tight text-white leading-tight drop-shadow-[0_1px_12px_rgba(15,23,42,0.22)]"
              style={{ textWrap: 'balance' }}
            >
              Masuk mudah &amp; pengaturan ramah guru
            </h1>
          </div>
          <p className="md:col-span-5 text-xs sm:text-sm text-sky-50/95 dark:text-slate-300 leading-relaxed">
            Kelola jadwal, absensi, nilai, jurnal mengajar, dan tugas wali dari HP maupun laptop.
            Tersimpan langsung di Google Drive pribadi Anda.
          </p>
        </header>

        {/* Main floating card */}
        <main className="rounded-[28px] bg-white dark:bg-slate-900 shadow-[0_28px_80px_-24px_rgba(15,23,42,0.38)] dark:shadow-[0_28px_80px_-24px_rgba(0,0,0,0.65)] p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-2 items-stretch">
          {/* Left panel: Login / Start controls */}
          <div className="lg:col-span-5 flex flex-col justify-between p-4 sm:p-6 lg:p-7 gap-5">
            <div className="space-y-5">
              {/* Brand mark */}
              <div className="flex items-center gap-2.5">
                <BrandLogo size={34} />
                <span className="text-xl font-extrabold tracking-tight text-[#2563eb] dark:text-sky-400">
                  {APP_META.name}
                </span>
              </div>

              {/* Heading + short blue gradient accent bar */}
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Mulai masuk
                </h2>
                <div className="mt-2.5 flex items-center gap-3">
                  <span className="h-[3px] w-10 rounded-full bg-gradient-to-r from-[#1d4ed8] to-[#0ea5e9]" />
                  <span className="text-xs text-slate-400 dark:text-slate-500">
                    {cloudConnected ? 'Drive terhubung' : 'Siap digunakan'}
                  </span>
                </div>
              </div>

              {/* Two quick action buttons mirroring reference */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowPermissionInfo(false);
                    setShowDriveForm((v) => !v);
                  }}
                  className={`inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold min-h-[44px] cursor-pointer transition-colors ${
                    showDriveForm
                      ? 'border-blue-400 bg-blue-50 text-blue-700 dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-200'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Cloud className="w-4 h-4 shrink-0 text-[#2563eb] dark:text-sky-400" />
                  <span className="truncate">
                    {cloudConnected ? 'Atur Drive' : 'Koneksi Drive'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowDriveGuide(true)}
                  className="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px] cursor-pointer transition-colors"
                >
                  <BookOpen className="w-4 h-4 shrink-0 text-[#0ea5e9]" />
                  <span className="truncate">Panduan Skrip</span>
                </button>
              </div>

              {/* Optional inline Drive URL form */}
              {showDriveForm ? (
                <form
                  onSubmit={(e) => void handleConnectUrl(e)}
                  className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 space-y-3"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Hubungkan URL Web App Apps Script
                  </div>
                  <div>
                    <label className={labelCls}>URL Deployment (/exec)</label>
                    <input
                      type="url"
                      required
                      value={urlInput}
                      onChange={(e) => {
                        setUrlInput(e.target.value);
                        if (urlError) setUrlError('');
                      }}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className={inputCls}
                    />
                    {urlError && (
                      <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{urlError}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={isConnectingUrl}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#1d4ed8] to-[#0ea5e9] hover:brightness-105 text-white text-xs font-semibold min-h-[40px] cursor-pointer disabled:opacity-60"
                    >
                      {isConnectingUrl ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Menguji...</span>
                        </>
                      ) : (
                        <span>Uji &amp; Simpan</span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowDriveForm(false)}
                      className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-600 text-xs font-medium text-slate-600 dark:text-slate-300 min-h-[40px] cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>
                </form>
              ) : (
                <div className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 p-4 space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  <div className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Data tersimpan pribadi di perangkat atau Google Drive Anda sendiri.</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Tetap nyaman dipakai offline dan siap ekspor Excel, Word, &amp; PDF.</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Tanpa server pengembang—privasi data siswa dan nilai terjaga penuh.</span>
                  </div>
                </div>
              )}

              {/* Permission info toggle */}
              {showPermissionInfo && (
                <div className="rounded-2xl bg-blue-50/80 dark:bg-sky-950/40 border border-blue-100 dark:border-sky-900/60 p-3.5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <div className="font-semibold text-blue-900 dark:text-sky-200 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Izin Google Drive &amp; Spreadsheet</span>
                  </div>
                  <p>
                    Digunakan khusus untuk membuat folder <strong>JurnalE</strong> dan file
                    spreadsheet database milik Anda sendiri saat Anda menghubungkan Apps Script.
                  </p>
                </div>
              )}
            </div>

            {/* Agreement + Blue Gradient Primary CTA */}
            <div className="space-y-4">
              <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#2563eb] focus:ring-[#2563eb]"
                />
                <span>
                  Saya memahami data disimpan secara pribadi di{' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      setShowPermissionInfo((v) => !v);
                    }}
                    className="font-semibold text-[#2563eb] dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    Google Drive / perangkat saya
                  </button>
                  .
                </span>
              </label>

              <button
                type="button"
                onClick={() => void handleStart()}
                disabled={isBootstrapping || !agreed}
                className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-gradient-to-r from-[#1d4ed8] via-[#2563eb] to-[#0ea5e9] hover:brightness-105 active:scale-[0.99] text-white text-sm font-bold tracking-wide shadow-[0_12px_28px_-8px_rgba(37,99,235,0.52)] min-h-[48px] cursor-pointer transition-all disabled:opacity-55 disabled:cursor-not-allowed"
              >
                {isBootstrapping ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Menghubungkan Drive...</span>
                  </>
                ) : (
                  <>
                    <span>
                      {cloudConnected ? 'Masuk dengan Google Drive' : 'Mulai Gunakan JurnalE'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {cloudConnected
                    ? 'Drive siap dipakai. Lanjut isi data guru singkat.'
                    : 'Koneksi Drive dapat dilakukan sekarang atau nanti di Pengaturan.'}
                </span>
              </div>
            </div>
          </div>

          {/* Right panel: Blue reference illustration */}
          <div className="lg:col-span-7 flex items-stretch">
            <OnboardingArtPanel />
          </div>
        </main>

        <footer className="text-center text-xs text-sky-50/90 dark:text-slate-400">
          {APP_META.name} · {APP_META.tagline} · Dikembangkan oleh{' '}
          <span className="font-semibold text-white dark:text-slate-200">{APP_META.developer}</span>
        </footer>
      </div>

      <DriveSetupGuideModal open={showDriveGuide} onClose={() => setShowDriveGuide(false)} />
    </div>
  );
}

export function InitialSetup({ onComplete }: { onComplete: () => void }) {
  const { profile, updateProfile, setSetting, toast } = useStore();

  const [namaLengkap, setNamaLengkap] = useState(profile?.nama_lengkap || '');
  const [namaPanggilan, setNamaPanggilan] = useState(profile?.nama_panggilan || '');
  const [jenisKelamin, setJenisKelamin] = useState<Gender>(profile?.jenis_kelamin || 'P');
  const [namaSekolah, setNamaSekolah] = useState(profile?.nama_sekolah || '');
  const [mapel, setMapel] = useState(profile?.mata_pelajaran || '');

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
      <div className="w-full max-w-5xl mx-auto space-y-6">
        <header className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-8 items-end px-1">
          <div className="md:col-span-7">
            <h1
              className="text-2xl sm:text-3xl lg:text-[34px] font-extrabold tracking-tight text-white leading-tight drop-shadow-[0_1px_12px_rgba(15,23,42,0.22)]"
              style={{ textWrap: 'balance' }}
            >
              Lengkapi data guru Anda
            </h1>
          </div>
          <p className="md:col-span-5 text-xs sm:text-sm text-sky-50/95 dark:text-slate-300 leading-relaxed">
            Cukup isi profil singkat ini sekali. Data kelas, siswa, dan jadwal dapat diatur nanti di
            dalam menu aplikasi.
          </p>
        </header>

        <main className="rounded-[28px] bg-white dark:bg-slate-900 shadow-[0_28px_80px_-24px_rgba(15,23,42,0.38)] dark:shadow-[0_28px_80px_-24px_rgba(0,0,0,0.65)] p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-2 items-stretch">
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-5 flex flex-col justify-between p-4 sm:p-6 lg:p-7 gap-5"
          >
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
                  <span className="text-xs text-slate-400 dark:text-slate-500">Data guru saja</span>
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

          <div className="lg:col-span-7 flex items-stretch">
            <OnboardingArtPanel />
          </div>
        </main>
      </div>
    </div>
  );
}
