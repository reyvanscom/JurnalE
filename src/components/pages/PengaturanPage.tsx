import { useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Cloud,
  CloudOff,
  Download,
  ExternalLink,
  ImagePlus,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { APP_META } from '../../config';
import { useStore } from '../../context/StoreContext';
import { apiUploadPhoto } from '../../services/api';
import { THEME_OPTIONS, type ColorMode, type Gender, type Kelas } from '../../types';
import { nowISO } from '../../utils/date';
import {
  canAddNewClass,
  formatLicenseDateId,
  FREE_MAX_CLASSES,
} from '../../utils/license';
import { clearPinLock, hasPinLock, isValidPinFormat, savePinLock } from '../../utils/pinLock';
import {
  cleanText,
  generateId,
  isSafeHttpUrl,
  isSafeImageDataUrl,
  isSafeJournalPhotoSrc,
} from '../../utils/security';
import { DriveSetupGuideModal } from '../drive/DriveSetupGuide';
import { PWAInstallButton } from '../PWAInstallButton';
import { TutupBukuPanel } from '../settings/TutupBukuPanel';
import { inputCls, labelCls, SectionHeader } from '../ui/FeedbackOverlays';
import { TeacherAvatar } from '../ui/TeacherAvatar';

export function PengaturanPage() {
  const {
    db,
    profile,
    settings,
    spreadsheet,
    cloudConnected,
    isOnline,
    scriptUrl,
    hasCustomUrl,
    isEnvScriptUrl,
    syncState,
    pendingCount,
    storageBackend,
    theme,
    colorMode,
    setTheme,
    setColorMode,
    updateProfile,
    setSetting,
    saveRecord,
    deleteRecord,
    connectDriveUrl,
    disconnectDriveUrl,
    pushAllLocalToDrive,
    syncNow,
    exportBackupJson,
    restoreBackupJson,
    logoutAndClearDevice,
    askConfirm,
    toast,
    licenseState,
    isPro,
    isVerifyingLicense,
    refreshLicense,
    clearLocalLicense,
    openAktivasiPro,
  } = useStore();

  const [driveUrlInput, setDriveUrlInput] = useState(scriptUrl || '');
  const [driveUrlError, setDriveUrlError] = useState('');
  const [isTestingDrive, setIsTestingDrive] = useState(false);
  const [showDriveGuide, setShowDriveGuide] = useState(false);

  const [namaLengkap, setNamaLengkap] = useState(profile?.nama_lengkap || '');
  const [namaPanggilan, setNamaPanggilan] = useState(profile?.nama_panggilan || '');
  const [nipGuru, setNipGuru] = useState(settings.nip_guru || '');
  const [namaKs, setNamaKs] = useState(settings.nama_ks || '');
  const [nipKs, setNipKs] = useState(settings.nip_ks || '');
  const [jenisKelamin, setJenisKelamin] = useState<Gender>(profile?.jenis_kelamin || 'P');
  const [namaSekolah, setNamaSekolah] = useState(profile?.nama_sekolah || '');
  const [mapel, setMapel] = useState(profile?.mata_pelajaran || '');

  const [ta, setTa] = useState(settings.tahun_ajaran_aktif);
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>(settings.semester_aktif);
  const [kkm, setKkm] = useState(String(settings.kkm));
  const [bKehadiran, setBKehadiran] = useState(String(settings.bobot_kehadiran));
  const [bTugas, setBTugas] = useState(String(settings.bobot_tugas));
  const [bPh, setBPh] = useState(String(settings.bobot_ph));
  const [bUts, setBUts] = useState(String(settings.bobot_uts));
  const [bUas, setBUas] = useState(String(settings.bobot_uas));
  const [bSikap, setBSikap] = useState(String(settings.bobot_sikap));

  const [newClassName, setNewClassName] = useState('');
  const [pinEnabled, setPinEnabled] = useState(() => hasPinLock());
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [isSavingPin, setIsSavingPin] = useState(false);
  const [isUploadingProfilePhoto, setIsUploadingProfilePhoto] = useState(false);

  const restoreRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const profilePhotoInputRef = useRef<HTMLInputElement | null>(null);

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidPinFormat(pinInput)) {
      toast('PIN harus berupa 4 sampai 6 digit angka.', 'error');
      return;
    }
    if (pinInput.trim() !== pinConfirm.trim()) {
      toast('Konfirmasi PIN tidak cocok.', 'error');
      return;
    }
    setIsSavingPin(true);
    try {
      await savePinLock(pinInput);
      setPinEnabled(true);
      setPinInput('');
      setPinConfirm('');
      toast('Kunci PIN aplikasi berhasil diaktifkan di perangkat ini.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menyimpan PIN.', 'error');
    } finally {
      setIsSavingPin(false);
    }
  };

  const handleDisablePin = () => {
    askConfirm({
      title: 'Nonaktifkan Kunci PIN?',
      message: 'Aplikasi tidak akan meminta PIN saat dibuka di perangkat ini.',
      confirmLabel: 'Nonaktifkan PIN',
      destructive: true,
      onConfirm: () => {
        clearPinLock();
        setPinEnabled(false);
        setPinInput('');
        setPinConfirm('');
        toast('Kunci PIN dinonaktifkan.');
      },
    });
  };

  const saveProfil = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      nama_lengkap: cleanText(namaLengkap, 120),
      nama_panggilan: cleanText(namaPanggilan, 60),
      jenis_kelamin: jenisKelamin,
      nama_sekolah: cleanText(namaSekolah, 150),
      mata_pelajaran: cleanText(mapel, 100),
    });
    setSetting('nip_guru', cleanText(nipGuru, 40));
    setSetting('nama_ks', cleanText(namaKs, 120));
    setSetting('nip_ks', cleanText(nipKs, 40));
    toast('Profil guru, sekolah, dan data KS/NIP disimpan.');
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/.test(file.type)) {
      toast('Format logo harus PNG, JPG, atau WebP.', 'error');
      if (logoInputRef.current) logoInputRef.current.value = '';
      return;
    }
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const maxDim = 160;
            const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
            const w = Math.max(1, Math.round(img.width * scale));
            const h = Math.max(1, Math.round(img.height * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('Canvas tidak tersedia'));
              return;
            }
            ctx.clearRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            let out = canvas.toDataURL('image/png');
            if (out.length > 40000) {
              out = canvas.toDataURL('image/jpeg', 0.78);
            }
            if (out.length > 40000) {
              out = canvas.toDataURL('image/jpeg', 0.55);
            }
            if (out.length > 44000) {
              reject(new Error('Ukuran gambar terlalu besar setelah dikompres.'));
              return;
            }
            resolve(out);
          };
          img.onerror = () => reject(new Error('Gambar tidak valid'));
          img.src = String(reader.result || '');
        };
        reader.onerror = () => reject(new Error('Gagal membaca file'));
        reader.readAsDataURL(file);
      });
      setSetting('logo_sekolah', dataUrl);
      toast('Logo sekolah diperbarui dan siap tampil di kop cetak.');
    } catch {
      toast('Logo gagal diproses. Gunakan gambar PNG/JPG yang lebih sederhana.', 'error');
    } finally {
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleRemoveLogo = () => {
    setSetting('logo_sekolah', '');
    toast('Logo sekolah dihapus.');
  };

  const handleProfilePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/.test(file.type)) {
      toast('Format foto profil harus PNG, JPG, atau WebP.', 'error');
      if (profilePhotoInputRef.current) profilePhotoInputRef.current.value = '';
      return;
    }

    setIsUploadingProfilePhoto(true);
    try {
      const processed = await new Promise<{ driveDataUrl: string; compactDataUrl: string }>(
        (resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const img = new Image();
            img.onload = () => {
              const side = Math.min(img.width, img.height);
              const sx = Math.max(0, Math.round((img.width - side) / 2));
              const sy = Math.max(0, Math.round((img.height - side) / 2));

              // Versi berkualitas untuk folder Foto Profil di Google Drive
              const driveDim = Math.min(480, side);
              const driveCanvas = document.createElement('canvas');
              driveCanvas.width = driveDim;
              driveCanvas.height = driveDim;
              const dCtx = driveCanvas.getContext('2d');
              if (!dCtx) {
                reject(new Error('Canvas tidak tersedia'));
                return;
              }
              dCtx.drawImage(img, sx, sy, side, side, 0, 0, driveDim, driveDim);
              const driveDataUrl = driveCanvas.toDataURL('image/jpeg', 0.85);

              // Versi ringkas (<40 KB) sebagai fallback saat offline / Spreadsheet
              const compactDim = Math.min(160, side);
              const compactCanvas = document.createElement('canvas');
              compactCanvas.width = compactDim;
              compactCanvas.height = compactDim;
              const cCtx = compactCanvas.getContext('2d');
              if (!cCtx) {
                reject(new Error('Canvas tidak tersedia'));
                return;
              }
              cCtx.drawImage(img, sx, sy, side, side, 0, 0, compactDim, compactDim);
              let compactDataUrl = compactCanvas.toDataURL('image/jpeg', 0.78);
              if (compactDataUrl.length > 40000) {
                compactDataUrl = compactCanvas.toDataURL('image/jpeg', 0.58);
              }
              if (compactDataUrl.length > 44000) {
                reject(new Error('Ukuran foto terlalu besar setelah dikompres.'));
                return;
              }
              resolve({ driveDataUrl, compactDataUrl });
            };
            img.onerror = () => reject(new Error('Gambar tidak valid'));
            img.src = String(reader.result || '');
          };
          reader.onerror = () => reject(new Error('Gagal membaca file'));
          reader.readAsDataURL(file);
        }
      );

      let finalUrl = processed.compactDataUrl;
      let uploadedToDrive = false;

      if (cloudConnected && isOnline) {
        try {
          const upRes = await apiUploadPhoto({
            fileName: `foto-profil-guru-${Date.now()}`,
            mimeType: 'image/jpeg',
            base64Data: processed.driveDataUrl,
            folderName: 'Foto Profil',
          });
          if (upRes.ok && upRes.data?.viewUrl) {
            finalUrl = upRes.data.viewUrl;
            uploadedToDrive = true;
          }
        } catch {
          // Fallback otomatis ke compact base64 bila offline atau Code.gs lama
        }
      }

      setSetting('foto_guru', finalUrl);
      toast(
        uploadedToDrive
          ? 'Foto profil guru berhasil diunggah ke folder Foto Profil di Google Drive.'
          : 'Foto profil guru disimpan dan ikut tersinkron ke Spreadsheet.'
      );
    } catch {
      toast('Foto profil gagal diproses. Gunakan gambar PNG, JPG, atau WebP.', 'error');
    } finally {
      setIsUploadingProfilePhoto(false);
      if (profilePhotoInputRef.current) profilePhotoInputRef.current.value = '';
    }
  };

  const handleRemoveProfilePhoto = () => {
    setSetting('foto_guru', '');
    toast('Foto profil guru dihapus.');
  };

  const saveAcademic = (e: React.FormEvent) => {
    e.preventDefault();
    setSetting('tahun_ajaran_aktif', cleanText(ta, 30) || '2026/2027');
    setSetting('semester_aktif', semester);
    setSetting('kkm', String(Math.max(0, Math.min(100, Number(kkm) || 75))));
    setSetting('bobot_kehadiran', String(Math.max(0, Number(bKehadiran) || 0)));
    setSetting('bobot_tugas', String(Math.max(0, Number(bTugas) || 0)));
    setSetting('bobot_ph', String(Math.max(0, Number(bPh) || 0)));
    setSetting('bobot_uts', String(Math.max(0, Number(bUts) || 0)));
    setSetting('bobot_uas', String(Math.max(0, Number(bUas) || 0)));
    setSetting('bobot_sikap', String(Math.max(0, Number(bSikap) || 0)));
    toast('Pengaturan akademik dan bobot nilai disimpan.');
  };

  const canCreateClass = canAddNewClass(db.Kelas, isPro);

  const addClass = () => {
    if (!canCreateClass) {
      toast(
        `Paket Gratis maksimal ${FREE_MAX_CLASSES} kelas. Aktifkan Pro untuk menambah kelas lagi.`,
        'info'
      );
      openAktivasiPro();
      return;
    }
    const nama = cleanText(newClassName, 60);
    if (!nama) return;
    if (db.Kelas.some((k) => k.nama_kelas.toLowerCase() === nama.toLowerCase())) {
      toast('Nama kelas sudah ada.', 'info');
      return;
    }
    const ts = nowISO();
    const k: Kelas = {
      id: generateId(),
      nama_kelas: nama,
      tingkat: nama.split(' ')[0] || '',
      rombel: nama.split(' ').slice(1).join(' ') || '',
      tahun_ajaran: settings.tahun_ajaran_aktif,
      keterangan: '',
      created_at: ts,
      updated_at: ts,
    };
    saveRecord('Kelas', k);
    setNewClassName('');
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isPro) {
      if (restoreRef.current) restoreRef.current.value = '';
      openAktivasiPro();
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    askConfirm({
      title: 'Pulihkan data dari cadangan?',
      message:
        'Seluruh data di perangkat saat ini akan ditimpa oleh isi file cadangan JSON. Pastikan Anda sudah mencadangkan data terbaru bila diperlukan.',
      confirmLabel: 'Ya, Pulihkan',
      destructive: true,
      onConfirm: () => {
        const res = restoreBackupJson(text);
        if (!res.ok) toast(res.error || 'Gagal memulihkan file.', 'error');
      },
    });
    if (restoreRef.current) restoreRef.current.value = '';
  };

  const hasSheetUrl = spreadsheet?.spreadsheetUrl && isSafeHttpUrl(spreadsheet.spreadsheetUrl);

  return (
    <div className="space-y-6 max-w-4xl">
      <SectionHeader
        title="Pengaturan"
        subtitle="Kelola lisensi, profil, kelas, bobot nilai, tema tampilan, cadangan, dan keamanan data."
      />

      {/* Lisensi JurnalE (Pengaturan > Lisensi) */}
      <section id="pengaturan-lisensi" className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 accent-text shrink-0" />
              <span>Lisensi & Paket</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Status paket Gratis/Pro, masa berlaku lisensi, dan pengelolaan aktivasi.
            </p>
          </div>
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded-lg ${
              licenseState.status === 'pro_offline_grace'
                ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300'
                : isPro
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            {licenseState.status === 'pro_offline_grace'
              ? `Pro Offline (Sisa ${licenseState.graceDaysLeft} hari)`
              : isPro
                ? 'Pro Aktif'
                : 'Gratis'}
          </span>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400 block">Paket</span>
            <strong className="text-slate-900 dark:text-slate-100">
              {isPro ? 'Paket Pro' : 'Gratis Terbatas'}
            </strong>
          </div>
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400 block">
              Email Terdaftar
            </span>
            <strong className="text-slate-900 dark:text-slate-100 break-all">
              {licenseState.session?.email || '-'}
            </strong>
          </div>
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400 block">Status</span>
            <strong className="text-slate-900 dark:text-slate-100">
              {licenseState.status === 'pro_offline_grace'
                ? `Aktif Offline (Masa tenggang tersisa ${licenseState.graceDaysLeft} hari)`
                : isPro
                  ? 'Aktif & Terverifikasi'
                  : 'Paket Gratis (Maks. 4 kelas, 40 siswa/kelas)'}
            </strong>
          </div>
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400 block">
              Tanggal Berakhir
            </span>
            <strong className="text-slate-900 dark:text-slate-100 tabular-nums">
              {isPro ? formatLicenseDateId(licenseState.session?.expires_at) : '-'}
            </strong>
            {licenseState.session?.last_verified_at && (
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Dicek terakhir:{' '}
                {new Date(licenseState.session.last_verified_at).toLocaleString('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={openAktivasiPro}
            className="accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer whitespace-nowrap"
          >
            <KeyRound className="w-4 h-4" />
            <span>{isPro ? 'Halaman Aktivasi Pro' : 'Aktivasi Pro'}</span>
          </button>

          {licenseState.session && (
            <>
              <button
                type="button"
                disabled={isVerifyingLicense}
                onClick={() => void refreshLicense(false)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[44px] cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className={`w-4 h-4 ${isVerifyingLicense ? 'animate-spin' : ''}`} />
                <span>Periksa Status</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  askConfirm({
                    title: 'Lepas lisensi dari perangkat ini?',
                    message:
                      'Aplikasi akan kembali ke Paket Gratis di perangkat ini. Data siswa, nilai, absensi, dan jurnal di Google Drive maupun lokal tetap aman dan tidak dihapus.',
                    confirmLabel: 'Lepas Lisensi',
                    destructive: true,
                    onConfirm: clearLocalLicense,
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 text-sm font-medium min-h-[44px] cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-4 h-4" />
                <span>Lepas Lisensi</span>
              </button>
            </>
          )}
        </div>
      </section>

      {/* Tema & Mode Gelap */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-5">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Tema Warna & Tampilan
        </h2>

        <div>
          <label className={labelCls}>Pilih Tema Warna</label>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {THEME_OPTIONS.map((t) => {
              const active = theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTheme(t.id)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-xs font-medium min-h-[44px] cursor-pointer transition-colors ${
                    active
                      ? 'accent-soft-bg accent-border font-semibold'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full shrink-0"
                    style={{ backgroundColor: t.swatch }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{t.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className={labelCls}>Mode Tampilan</label>
          <div className="grid grid-cols-3 gap-2.5 max-w-md">
            {(
              [
                { id: 'light', label: 'Terang', icon: Sun },
                { id: 'dark', label: 'Gelap', icon: Moon },
                { id: 'system', label: 'Sistem', icon: Monitor },
              ] as { id: ColorMode; label: string; icon: React.ComponentType<{ className?: string }> }[]
            ).map((m) => {
              const Icon = m.icon;
              const active = colorMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setColorMode(m.id)}
                  className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium min-h-[44px] cursor-pointer ${
                    active
                      ? 'accent-soft-bg accent-border font-semibold'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Foto Profil Guru */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Foto Profil Guru
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Ditampilkan pada header aplikasi, layar kunci PIN, dan kartu sapaan beranda. Disimpan di folder <em>Foto Profil</em> Google Drive Anda.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <TeacherAvatar
            src={settings.foto_guru}
            name={profile?.nama_panggilan || profile?.nama_lengkap}
            sizeClass="w-20 h-20 text-xl"
          />

          <div className="flex-1 space-y-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isUploadingProfilePhoto}
                onClick={() => profilePhotoInputRef.current?.click()}
                className="accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {isUploadingProfilePhoto ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Mengunggah...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    <span>{settings.foto_guru ? 'Ganti Foto Profil' : 'Unggah Foto Profil'}</span>
                  </>
                )}
              </button>
              {settings.foto_guru && isSafeJournalPhotoSrc(settings.foto_guru) && (
                <button
                  type="button"
                  onClick={handleRemoveProfilePhoto}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 text-sm font-medium min-h-[44px] cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Hapus Foto</span>
                </button>
              )}
              <input
                ref={profilePhotoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => void handleProfilePhotoUpload(e)}
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {settings.foto_guru && settings.foto_guru.startsWith('https://')
                ? 'Tersimpan sebagai file di Google Drive (Folder Foto Profil).'
                : settings.foto_guru
                  ? 'Tersimpan lokal & ikut tersinkron di Spreadsheet.'
                  : 'Format PNG, JPG, atau WebP (rasio persegi otomatis). Otomatis diunggah ke Google Drive bila terhubung.'}
            </p>
          </div>
        </div>
      </section>

      {/* Logo Sekolah & Kop Cetak */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Logo Sekolah (Kop Surat Cetak)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Otomatis muncul di header pratinjau cetak, Word (.docx), dan PDF (.pdf).
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-20 h-20 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center overflow-hidden shrink-0">
            {settings.logo_sekolah && isSafeImageDataUrl(settings.logo_sekolah) ? (
              <img
                src={settings.logo_sekolah}
                alt="Logo sekolah"
                className="w-full h-full object-contain p-1.5"
              />
            ) : (
              <ImagePlus className="w-7 h-7 text-slate-300 dark:text-slate-600" />
            )}
          </div>

          <div className="flex-1 space-y-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>{settings.logo_sekolah ? 'Ganti Logo' : 'Unggah Logo'}</span>
              </button>
              {settings.logo_sekolah && (
                <button
                  type="button"
                  onClick={handleRemoveLogo}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 text-sm font-medium min-h-[44px] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Hapus Logo</span>
                </button>
              )}
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => void handleLogoUpload(e)}
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Format PNG, JPG, atau WebP. Gambar dikompres otomatis agar ringan disimpan di Google
              Drive Anda.
            </p>
          </div>
        </div>
      </section>

      {/* Profil Guru, KS & Sekolah */}
      <form onSubmit={saveProfil} className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Profil Guru, Kepala Sekolah & Sekolah
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Nama Lengkap Guru</label>
            <input
              type="text"
              value={namaLengkap}
              onChange={(e) => setNamaLengkap(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>NIP Guru</label>
            <input
              type="text"
              value={nipGuru}
              onChange={(e) => setNipGuru(e.target.value)}
              placeholder="Contoh: 19850101 201001 1 001"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Nama Panggilan</label>
            <input
              type="text"
              value={namaPanggilan}
              onChange={(e) => setNamaPanggilan(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Jenis Kelamin</label>
            <select
              value={jenisKelamin}
              onChange={(e) => setJenisKelamin(e.target.value as Gender)}
              className={inputCls}
            >
              <option value="L">Laki-laki</option>
              <option value="P">Perempuan</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Nama Sekolah</label>
            <input
              type="text"
              value={namaSekolah}
              onChange={(e) => setNamaSekolah(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Mata Pelajaran Utama</label>
            <input
              type="text"
              value={mapel}
              onChange={(e) => setMapel(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Data Kepala Sekolah (muncul di bagian tanda tangan laporan cetak)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Nama Kepala Sekolah (KS)</label>
              <input
                type="text"
                value={namaKs}
                onChange={(e) => setNamaKs(e.target.value)}
                placeholder="Contoh: Drs. Ahmad Suryadi, M.Pd."
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>NIP Kepala Sekolah</label>
              <input
                type="text"
                value={nipKs}
                onChange={(e) => setNipKs(e.target.value)}
                placeholder="Contoh: 19720510 199802 1 002"
                className={inputCls}
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer"
        >
          Simpan Profil & Data KS
        </button>
      </form>

      {/* Kelola Kelas */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Kelola Kelas
          </h2>
          {!isPro && (
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {db.Kelas.length}/{FREE_MAX_CLASSES} kelas (Gratis)
            </span>
          )}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={newClassName}
            onChange={(e) => setNewClassName(e.target.value)}
            placeholder={
              canCreateClass
                ? 'Tambah kelas baru (mis. IX C)'
                : `Batas ${FREE_MAX_CLASSES} kelas Gratis tercapai`
            }
            className={inputCls}
          />
          <button
            type="button"
            onClick={canCreateClass ? addClass : openAktivasiPro}
            className={`inline-flex items-center gap-1.5 px-4 rounded-xl text-sm font-medium min-h-[44px] shrink-0 cursor-pointer whitespace-nowrap ${
              canCreateClass
                ? 'accent-btn'
                : 'border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200'
            }`}
          >
            {canCreateClass ? <Plus className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            <span>{canCreateClass ? 'Tambah' : 'Pro'}</span>
          </button>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {db.Kelas.map((k) => (
            <div key={k.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium">{k.nama_kelas}</div>
                <div className="text-xs text-slate-500">
                  {db.Siswa.filter((s) => s.kelas_id === k.id).length} siswa
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  askConfirm({
                    title: `Hapus kelas ${k.nama_kelas}?`,
                    message:
                      'Kelas akan dihapus dari daftar kelas. Data siswa terkait tetap berada di riwayat hingga Anda menghapusnya.',
                    confirmLabel: 'Hapus',
                    destructive: true,
                    onConfirm: () => deleteRecord('Kelas', k.id),
                  })
                }
                className="p-2 text-slate-400 hover:text-rose-600 cursor-pointer"
                aria-label={`Hapus ${k.nama_kelas}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Akademik, KKM & Bobot */}
      <form onSubmit={saveAcademic} className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Tahun Ajaran, KKM & Bobot Nilai
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>Tahun Ajaran Aktif</label>
            <input
              type="text"
              value={ta}
              onChange={(e) => setTa(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Semester Aktif</label>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value as 'Ganjil' | 'Genap')}
              className={inputCls}
            >
              <option value="Ganjil">Ganjil</option>
              <option value="Genap">Genap</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>KKM</label>
            <input
              type="number"
              min={0}
              max={100}
              value={kkm}
              onChange={(e) => setKkm(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div>
            <label className={labelCls}>Kehadiran (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={bKehadiran}
              onChange={(e) => setBKehadiran(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Rata² Tugas (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={bTugas}
              onChange={(e) => setBTugas(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Bobot PH (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={bPh}
              onChange={(e) => setBPh(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Bobot UTS (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={bUts}
              onChange={(e) => setBUts(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Bobot UAS (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={bUas}
              onChange={(e) => setBUas(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Nilai Sikap (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={bSikap}
              onChange={(e) => setBSikap(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>

        <button
          type="submit"
          className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer"
        >
          Simpan Pengaturan Nilai
        </button>
      </form>

      {/* Tutup Buku, Arsip & Kenaikan Kelas */}
      <TutupBukuPanel />

      {/* Koneksi Backend & Cadangan */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Koneksi Google Drive & Cadangan
          </h2>
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
              cloudConnected
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {cloudConnected ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Terhubung ke Drive</span>
              </>
            ) : (
              <>
                <CloudOff className="w-3.5 h-3.5" />
                <span>Lokal perangkat</span>
              </>
            )}
          </span>
        </div>

        <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 space-y-1">
          <div>
            Status penyimpanan:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {cloudConnected
                ? 'Sinkronisasi otomatis ke Google Drive pribadi'
                : 'Sementara tersimpan lokal di perangkat ini'}
            </strong>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Penyimpanan browser:{' '}
            <strong className="text-slate-700 dark:text-slate-200">
              {storageBackend === 'indexeddb' ? 'IndexedDB (kapasitas besar)' : 'localStorage'}
            </strong>
            {' · '}Foto jurnal dan foto profil guru disimpan ke folder <em>Foto Jurnal</em> /{' '}
            <em>Foto Profil</em> di Google Drive (Code.gs v1.4) dengan fallback kompresi otomatis.
          </div>
          {cloudConnected && (
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Status sinkronisasi: {syncState} · Antrean menunggu: {pendingCount}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setDriveUrlError('');
            setIsTestingDrive(true);
            void connectDriveUrl(driveUrlInput).then((res) => {
              setIsTestingDrive(false);
              if (!res.ok) {
                setDriveUrlError(res.error || 'Gagal terhubung ke Google Apps Script.');
              }
            });
          }}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3"
        >
          <div>
            <label className={labelCls}>URL Web App Google Apps Script (/exec)</label>
            <input
              type="url"
              value={driveUrlInput}
              onChange={(e) => {
                setDriveUrlInput(e.target.value);
                if (driveUrlError) setDriveUrlError('');
              }}
              placeholder="https://script.google.com/macros/s/.../exec"
              disabled={isEnvScriptUrl}
              className={inputCls}
            />
            {isEnvScriptUrl && (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Endpoint ini ditetapkan secara bawaan oleh pengelola aplikasi.
              </p>
            )}
            {driveUrlError && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{driveUrlError}</p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {!isEnvScriptUrl && (
              <button
                type="submit"
                disabled={isTestingDrive}
                className="accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold min-h-[42px] cursor-pointer disabled:opacity-60"
              >
                {isTestingDrive ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Menguji Koneksi...</span>
                  </>
                ) : (
                  <>
                    <Cloud className="w-3.5 h-3.5" />
                    <span>Simpan & Uji Koneksi</span>
                  </>
                )}
              </button>
            )}

            {cloudConnected && hasCustomUrl && !isEnvScriptUrl && (
              <button
                type="button"
                onClick={() =>
                  askConfirm({
                    title: 'Putuskan koneksi Google Drive?',
                    message:
                      'URL Web App yang tersimpan di perangkat ini akan dihapus. Data lokal dan data di Drive Anda tidak akan terhapus.',
                    confirmLabel: 'Putuskan Koneksi',
                    destructive: true,
                    onConfirm: () => {
                      disconnectDriveUrl();
                      setDriveUrlInput('');
                    },
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[42px] cursor-pointer"
              >
                <CloudOff className="w-3.5 h-3.5" />
                <span>Putuskan URL</span>
              </button>
            )}
          </div>

          <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 dark:border-slate-700/60">
            <span className="text-xs text-slate-600 dark:text-slate-300">
              Belum punya URL Web App? Buka panduan lengkap & salin kode siap pakai.
            </span>
            <button
              type="button"
              onClick={() => setShowDriveGuide(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px] cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 accent-text" />
              <span>Panduan & Kode Apps Script</span>
            </button>
          </div>
        </form>

        <DriveSetupGuideModal open={showDriveGuide} onClose={() => setShowDriveGuide(false)} />

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void syncNow(false)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[44px] cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
            <span>Sinkronkan sekarang</span>
          </button>

          {cloudConnected && (
            <button
              type="button"
              onClick={() => void pushAllLocalToDrive()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[44px] cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Kirim Data Lokal ke Drive</span>
            </button>
          )}

          {hasSheetUrl && (
            <a
              href={spreadsheet!.spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[44px]"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Buka Spreadsheet Saya</span>
            </a>
          )}

          <button
            type="button"
            onClick={() => (isPro ? exportBackupJson() : openAktivasiPro())}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[44px] cursor-pointer"
          >
            {isPro ? <Download className="w-4 h-4" /> : <Lock className="w-4 h-4 text-amber-500" />}
            <span>Unduh Cadangan JSON</span>
          </button>

          <button
            type="button"
            onClick={() => (isPro ? restoreRef.current?.click() : openAktivasiPro())}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[44px] cursor-pointer"
          >
            {isPro ? <Upload className="w-4 h-4" /> : <Lock className="w-4 h-4 text-amber-500" />}
            <span>Pulihkan JSON</span>
          </button>
          <input
            ref={restoreRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => void handleRestoreFile(e)}
          />
        </div>

        <PWAInstallButton />

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-2 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
            <Smartphone className="w-4 h-4 accent-text shrink-0" />
            <span>Pasang di HP Android (PWA & APK)</span>
          </div>
          <p>
            <strong>Opsi 1 — Instal Instan (PWA):</strong> Gunakan tombol pasang aplikasi di atas atau menu browser <em>Tambahkan ke Layar Utama</em> untuk memakai JurnalE secara offline tanpa Play Store.
          </p>
          <p>
            <strong>Opsi 2 — Paket APK Android (Capacitor):</strong> Di repositori GitHub, jalankan tab <strong>Actions → Build Android APK (JurnalE) → Run workflow</strong> untuk mengunduh file <code className="px-1 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700/70">JurnalE.apk</code> beserta dukungan alarm notifikasi asli Android.
          </p>
        </div>
      </section>

      {/* Kunci PIN Aplikasi */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Lock className="w-4 h-4 accent-text shrink-0" />
              <span>Kunci PIN Perangkat</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Lindungi data siswa, nilai, dan catatan guru wali dengan PIN 4–6 digit setiap kali aplikasi dibuka di perangkat ini.
            </p>
          </div>
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded-lg ${
              pinEnabled
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            {pinEnabled ? 'Aktif' : 'Nonaktif'}
          </span>
        </div>

        <form onSubmit={(e) => void handleSavePin(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>
              {pinEnabled ? 'PIN Baru (4–6 digit angka)' : 'Buat PIN (4–6 digit angka)'}
            </label>
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Contoh: 1234"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Konfirmasi PIN</label>
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={pinConfirm}
              onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Ulangi PIN"
              className={inputCls}
            />
          </div>

          <div className="sm:col-span-2 flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={isSavingPin || pinInput.length < 4}
              className="accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <KeyRound className="w-4 h-4" />
              <span>{pinEnabled ? 'Ubah PIN' : 'Aktifkan Kunci PIN'}</span>
            </button>
            {pinEnabled && (
              <button
                type="button"
                onClick={handleDisablePin}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 text-sm font-medium min-h-[44px] cursor-pointer whitespace-nowrap"
              >
                <span>Nonaktifkan PIN</span>
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Peringatan Keamanan & Panduan */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold">
          <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
          <h2>Keamanan, Privasi & Panduan Izin Google</h2>
        </div>

        <ul className="list-disc list-inside space-y-1.5 text-xs sm:text-sm">
          <li>
            <strong>Jangan bagikan file Database JurnalE</strong> di Google Drive ke orang lain.
            Siapa pun yang memiliki akses file itu dapat melihat seluruh data siswa, nilai, dan
            kontak orang tua.
          </li>
          <li>
            <strong>Persetujuan izin pertama kali:</strong> bila muncul peringatan{' '}
            <em>“Google belum memverifikasi aplikasi ini”</em>, pastikan tautan resmi dari
            sekolah, lalu klik <strong>Lanjutan</strong> → <strong>Buka JurnalE</strong>.
          </li>
          <li>
            <strong>Data terhapus tidak sengaja?</strong> Gunakan fitur{' '}
            <strong>File → Riwayat versi → Lihat riwayat versi</strong> di Google Sheets atau
            pulihkan dari file <strong>Cadangan JSON</strong> berkala Anda.
          </li>
          <li>
            <strong>Cabut izin kapan saja:</strong> kunjungi{' '}
            <a
              href="https://myaccount.google.com/permissions"
              target="_blank"
              rel="noopener noreferrer"
              className="accent-text underline underline-offset-2"
            >
              pengaturan izin akun Google
            </a>
            .
          </li>
        </ul>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              askConfirm({
                title: 'Keluar & hapus cache perangkat?',
                message: `Cache lokal dan antrean sinkronisasi di perangkat ini akan dihapus agar aman bila memakai perangkat bersama.${
                  pendingCount > 0
                    ? ` Peringatan: ada ${pendingCount} perubahan belum tersinkron.`
                    : ''
                }`,
                confirmLabel: 'Keluar',
                destructive: true,
                onConfirm: logoutAndClearDevice,
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 text-sm font-medium min-h-[44px] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar dari Perangkat Ini</span>
          </button>
        </div>
      </section>

      <footer className="text-center sm:text-left text-xs text-slate-500 dark:text-slate-400 pb-2">
        {APP_META.name} — {APP_META.tagline} · v{APP_META.version} · Dikembangkan oleh{' '}
        <span className="font-medium text-slate-700 dark:text-slate-200">{APP_META.developer}</span>
      </footer>
    </div>
  );
}
