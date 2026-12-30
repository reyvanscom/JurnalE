import { useCallback, useEffect, useState } from 'react';
import { Delete, KeyRound, Lock, RotateCcw } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { clearPinLock, verifyPinLock } from '../../utils/pinLock';
import { BrandLogo } from './BrandLogo';
import { TeacherAvatar } from './TeacherAvatar';

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function PinLockScreen({ onUnlocked }: { onUnlocked: () => void }) {
  const { profile, settings, logoutAndClearDevice, askConfirm, toast } = useStore();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const attemptVerify = useCallback(
    async (candidate: string) => {
      if (candidate.length < 4 || checking) return;
      setChecking(true);
      setError('');
      const ok = await verifyPinLock(candidate);
      setChecking(false);
      if (ok) {
        setPin('');
        onUnlocked();
      } else {
        setError('PIN tidak cocok. Silakan coba lagi.');
        setPin('');
      }
    },
    [checking, onUnlocked]
  );

  const appendDigit = useCallback((digit: string) => {
    setError('');
    setPin((prev) => (prev.length >= 6 ? prev : `${prev}${digit}`));
  }, []);

  const backspace = useCallback(() => {
    setError('');
    setPin((prev) => prev.slice(0, -1));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      } else if (e.key === 'Enter' && pin.length >= 4) {
        e.preventDefault();
        void attemptVerify(pin);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appendDigit, attemptVerify, backspace, pin]);

  const handleResetDevice = () => {
    askConfirm({
      title: 'Lupa PIN? Reset cache perangkat?',
      message:
        'Untuk menjaga privasi data siswa, membuka kunci tanpa PIN akan menghapus cache lokal dan kunci PIN di perangkat ini. Data Anda yang sudah tersinkron di Google Drive tetap aman dan dapat dimuat ulang setelah masuk kembali.',
      confirmLabel: 'Reset Perangkat',
      destructive: true,
      onConfirm: () => {
        clearPinLock();
        logoutAndClearDevice();
        toast('PIN dan cache lokal perangkat telah direset.', 'info');
      },
    });
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      <div className="surface-card w-full max-w-sm rounded-3xl p-6 sm:p-7 space-y-6 text-center">
        <div className="flex flex-col items-center gap-3">
          <div className="relative">
            {settings.foto_guru ? (
              <TeacherAvatar
                src={settings.foto_guru}
                name={profile?.nama_panggilan || profile?.nama_lengkap}
                sizeClass="w-14 h-14 text-base"
              />
            ) : (
              <BrandLogo size={52} />
            )}
            <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 flex items-center justify-center shadow-sm">
              <Lock className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="space-y-0.5">
            <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              JurnalE Terkunci
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {profile?.nama_lengkap
                ? `${profile.nama_lengkap}${profile.nama_sekolah ? ` · ${profile.nama_sekolah}` : ''}`
                : 'Masukkan PIN 4–6 digit untuk membuka aplikasi'}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div
            className="flex items-center justify-center gap-2.5 py-2"
            aria-label={`Panjang PIN saat ini ${pin.length} digit`}
          >
            {Array.from({ length: 6 }).map((_, idx) => {
              const filled = idx < pin.length;
              return (
                <span
                  key={idx}
                  className={`w-3.5 h-3.5 rounded-full border transition-all ${
                    filled
                      ? 'bg-[var(--accent)] border-[var(--accent)] scale-110'
                      : 'border-slate-300 dark:border-slate-600 bg-transparent'
                  }`}
                />
              );
            })}
          </div>
          {error ? (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400 min-h-[18px]">
              {error}
            </p>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400 min-h-[18px]">
              Masukkan PIN 4–6 digit lalu tekan Buka
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5 max-w-[260px] mx-auto">
          {KEYPAD_KEYS.map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => appendDigit(digit)}
              className="h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-lg font-semibold tabular-nums text-slate-800 dark:text-slate-100 cursor-pointer transition-colors"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={backspace}
            disabled={pin.length === 0}
            aria-label="Hapus digit"
            className="h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
          >
            <Delete className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => appendDigit('0')}
            className="h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-lg font-semibold tabular-nums text-slate-800 dark:text-slate-100 cursor-pointer transition-colors"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => void attemptVerify(pin)}
            disabled={pin.length < 4 || checking}
            className="accent-btn h-12 rounded-xl text-xs font-semibold flex items-center justify-center gap-1 disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            <KeyRound className="w-4 h-4" />
            <span>{checking ? '...' : 'Buka'}</span>
          </button>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={handleResetDevice}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 cursor-pointer py-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Lupa PIN? Reset Perangkat</span>
          </button>
        </div>
      </div>
    </div>
  );
}
