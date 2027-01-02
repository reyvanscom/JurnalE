import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Crown,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  formatLicenseDateId,
  FREE_MAX_CLASSES,
  FREE_MAX_STUDENTS_PER_CLASS,
  normalizeActivationCodeInput,
} from '../../utils/license';
import { inputCls, labelCls, SectionHeader } from '../ui/FeedbackOverlays';

const FREE_ITEMS = [
  `Maksimal ${FREE_MAX_CLASSES} kelas ajar`,
  `Maksimal ${FREE_MAX_STUDENTS_PER_CLASS} siswa per kelas`,
  'Absensi harian & jurnal mengajar aktif',
  'Melihat pratinjau rekap & grafik di layar',
];

const PRO_ITEMS = [
  'Jumlah kelas dan siswa tanpa batas',
  'Unduh laporan resmi Excel, Word, dan PDF',
  'Cetak dokumen & denah tempat duduk visual',
  'Cadangan (Backup) dan pemulihan data JSON',
];

export function AktivasiProPage() {
  const {
    licenseState,
    isPro,
    isVerifyingLicense,
    isLoggingInGoogle,
    spreadsheet,
    googleUser,
    activateLicense,
    refreshLicense,
    clearLocalLicense,
    signInWithGoogle,
    askConfirm,
  } = useStore();

  const verifiedGoogleEmail = googleUser?.email || '';
  const [email, setEmail] = useState(
    () => verifiedGoogleEmail || licenseState.session?.email || spreadsheet?.userEmail || ''
  );
  const [code, setCode] = useState('');
  const [showChangeForm, setShowChangeForm] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    const bound = verifiedGoogleEmail || licenseState.session?.email || spreadsheet?.userEmail;
    if (bound && (verifiedGoogleEmail ? email !== bound : !email)) {
      setEmail(bound);
    }
  }, [verifiedGoogleEmail, licenseState.session?.email, spreadsheet?.userEmail, email]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const res = await activateLicense(email, code);
    if (res.ok) {
      setCode('');
      setShowChangeForm(false);
      setFeedback({
        type: 'success',
        text: 'Paket Pro berhasil diaktifkan dan terikat pada email Google Anda.',
      });
    } else {
      setFeedback({
        type: 'error',
        text: res.error || 'Kode lisensi tidak dapat digunakan.',
      });
    }
  };

  const session = licenseState.session;

  return (
    <div className="space-y-6 max-w-4xl">
      <SectionHeader
        title="Aktivasi Pro"
        subtitle="Kelola status paket JurnalE dan aktifkan kode lisensi Pro untuk membuka seluruh fitur."
      />

      {/* Ringkasan Status Paket Saat Ini */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                isPro
                  ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {isPro ? <Crown className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Status Paket Saat Ini</div>
              <div className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <span>{isPro ? 'Paket Pro' : 'Gratis Terbatas'}</span>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                    isPro
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {isPro ? 'Pro' : 'Gratis'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isPro ? (
              <>
                <button
                  type="button"
                  disabled={isVerifyingLicense}
                  onClick={() => void refreshLicense(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isVerifyingLicense ? 'animate-spin' : ''}`} />
                  <span>Periksa Status</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    askConfirm({
                      title: 'Lepas lisensi Pro di perangkat ini?',
                      message:
                        'Aplikasi di perangkat ini akan kembali ke Paket Gratis. Data mengajar di perangkat dan Google Drive Anda tidak dihapus.',
                      confirmLabel: 'Kembali ke Gratis',
                      destructive: true,
                      onConfirm: clearLocalLicense,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 min-h-[40px] cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Lepas Lisensi</span>
                </button>
              </>
            ) : verifiedGoogleEmail ? (
              <button
                type="button"
                disabled={isVerifyingLicense}
                onClick={() => void refreshLicense(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/50 min-h-[40px] cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isVerifyingLicense ? 'animate-spin' : ''}`} />
                <span>Cek Aktivasi Email</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isLoggingInGoogle}
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px] cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {isLoggingInGoogle ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <LogIn className="w-3.5 h-3.5" />
                )}
                <span>Masuk dengan Google</span>
              </button>
            )}
          </div>
        </div>

        {licenseState.noticeMessage && (
          <div
            role="status"
            className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{licenseState.noticeMessage}</span>
          </div>
        )}

        {isPro && session ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs sm:text-sm">
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">
                  Akun Google Terikat
                </span>
                <strong className="text-slate-900 dark:text-slate-100 break-all">{session.email}</strong>
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">
                  Tanggal Berakhir
                </span>
                <strong className="text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatLicenseDateId(session.expires_at)}
                </strong>
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">
                  Status & Metode
                </span>
                <strong className="text-slate-900 dark:text-slate-100">
                  {licenseState.status === 'pro_offline_grace'
                    ? `Aktif Offline (sisa ${licenseState.graceDaysLeft} hari)`
                    : session.activationType === 'direct'
                      ? 'Aktif (Aktivasi Langsung)'
                      : 'Aktif & Terverifikasi'}
                </strong>
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Status Pro terikat pada akun Google Anda, sehingga saat masuk di HP atau browser
              lain fitur Pro langsung terbuka tanpa perlu memasukkan kode ulang.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Saat ini Anda memakai versi <strong>Gratis Terbatas</strong>. Anda tetap bisa
              mengelola hingga {FREE_MAX_CLASSES} kelas, {FREE_MAX_STUDENTS_PER_CLASS} siswa per
              kelas, mencatat absensi, mengisi jurnal mengajar, dan melihat rekap di layar.
            </p>
            <div className="rounded-xl border border-sky-200/80 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/30 p-3 flex items-start gap-2.5 text-xs text-sky-900 dark:text-sky-200">
              <MailCheck className="w-4 h-4 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" />
              <span>
                <strong>Aktivasi Langsung:</strong> Jika penjual sudah mengaktifkan email Google
                Anda secara langsung, Anda cukup masuk dengan Google lalu klik{' '}
                <strong>Cek Aktivasi Email</strong> tanpa perlu memasukkan kode lisensi.
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Form Aktivasi Kode Lisensi */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 accent-text shrink-0" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {isPro ? 'Lisensi Pro Terikat' : 'Masukkan Kode Lisensi Pro'}
            </h2>
          </div>
          {isPro && (
            <button
              type="button"
              onClick={() => setShowChangeForm((prev) => !prev)}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {showChangeForm ? 'Tutup Form' : 'Ganti Kode Lisensi'}
            </button>
          )}
        </div>

        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`rounded-xl border p-3.5 flex items-start gap-2.5 text-xs sm:text-sm ${
              feedback.type === 'success'
                ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                : 'border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {(!isPro || showChangeForm) && (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelCls} htmlFor="aktivasi-email">
                  Email Akun Google Guru *
                </label>
                <input
                  id="aktivasi-email"
                  type="email"
                  required
                  readOnly={Boolean(verifiedGoogleEmail)}
                  value={verifiedGoogleEmail || email}
                  onChange={(e) => {
                    if (verifiedGoogleEmail) return;
                    setEmail(e.target.value);
                    if (feedback) setFeedback(null);
                  }}
                  placeholder="nama.guru@gmail.com"
                  className={`${inputCls} ${
                    verifiedGoogleEmail
                      ? 'bg-slate-100/90 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 cursor-not-allowed'
                      : ''
                  }`}
                  autoComplete="email"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {verifiedGoogleEmail
                    ? 'Email terverifikasi otomatis dari akun Google yang sedang login.'
                    : 'Satu kode lisensi hanya terikat pada satu alamat email Google.'}
                </p>
              </div>

              <div>
                <label className={labelCls} htmlFor="aktivasi-kode">
                  Kode Lisensi *
                </label>
                <input
                  id="aktivasi-kode"
                  type="text"
                  required
                  value={code}
                  onChange={(e) => {
                    setCode(normalizeActivationCodeInput(e.target.value));
                    if (feedback) setFeedback(null);
                  }}
                  placeholder="JRN-XXXX-XXXX-XXXX"
                  className={`${inputCls} font-mono uppercase tracking-wider`}
                  autoComplete="off"
                  spellCheck={false}
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Contoh format kode: <span className="font-mono">JRN-XXXX-XXXX-XXXX</span>
                </p>
              </div>
            </div>

            <button
              type="submit"
              disabled={isVerifyingLicense || !email.trim() || !code.trim()}
              className="accent-btn inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold min-h-[44px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              {isVerifyingLicense ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memeriksa Kode...</span>
                </>
              ) : (
                <>
                  <KeyRound className="w-4 h-4" />
                  <span>Aktifkan</span>
                </>
              )}
            </button>
          </form>
        )}
      </section>

      {/* Perbandingan Paket Gratis vs Pro */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="surface-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Paket Gratis</h3>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Gratis
            </span>
          </div>
          <ul className="space-y-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {FREE_ITEMS.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="surface-card rounded-2xl p-5 space-y-3 border-2 border-blue-200 dark:border-sky-800">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 accent-text" />
              <span>Paket Pro</span>
            </h3>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              Pro
            </span>
          </div>
          <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
            {PRO_ITEMS.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
