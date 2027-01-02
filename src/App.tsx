import { lazy, Suspense, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AppShell } from './components/layout/AppShell';
import type { JurnalQuickPreset } from './components/pages/JurnalPage';
import {
  GoogleReconnectGate,
  InitialSetup,
  WelcomeLanding,
} from './components/pages/WelcomeSetup';
import { BrandLogo } from './components/ui/BrandLogo';
import { AlarmOverlay } from './components/ui/AlarmOverlay';
import { ConfirmDialog, ToastHost } from './components/ui/FeedbackOverlays';
import { PinLockScreen } from './components/ui/PinLockScreen';
import { StoreProvider, useStore } from './context/StoreContext';
import type { ActiveAlarmItem, PageId } from './types';
import { dismissNativeKeyguard } from './utils/nativeAlarm';
import { hasPinLock } from './utils/pinLock';

const BerandaPage = lazy(() =>
  import('./components/pages/BerandaPage').then((m) => ({ default: m.BerandaPage }))
);
const JadwalPage = lazy(() =>
  import('./components/pages/JadwalPage').then((m) => ({ default: m.JadwalPage }))
);
const AbsensiPage = lazy(() =>
  import('./components/pages/AbsensiPage').then((m) => ({ default: m.AbsensiPage }))
);
const NilaiPage = lazy(() =>
  import('./components/pages/NilaiPage').then((m) => ({ default: m.NilaiPage }))
);
const JurnalPage = lazy(() =>
  import('./components/pages/JurnalPage').then((m) => ({ default: m.JurnalPage }))
);
const SiswaPage = lazy(() =>
  import('./components/pages/SiswaPage').then((m) => ({ default: m.SiswaPage }))
);
const GuruWaliPage = lazy(() =>
  import('./components/pages/GuruWaliPage').then((m) => ({ default: m.GuruWaliPage }))
);
const WaliKelasPage = lazy(() =>
  import('./components/pages/WaliKelasPage').then((m) => ({ default: m.WaliKelasPage }))
);
const EkstraPage = lazy(() =>
  import('./components/pages/EkstraPage').then((m) => ({ default: m.EkstraPage }))
);
const PengingatPage = lazy(() =>
  import('./components/pages/PengingatPage').then((m) => ({ default: m.PengingatPage }))
);
const RekapPage = lazy(() =>
  import('./components/pages/RekapPage').then((m) => ({ default: m.RekapPage }))
);
const AktivasiProPage = lazy(() =>
  import('./components/pages/AktivasiProPage').then((m) => ({ default: m.AktivasiProPage }))
);
const AdminLisensiPage = lazy(() =>
  import('./components/pages/AdminLisensiPage').then((m) => ({ default: m.AdminLisensiPage }))
);
const PengaturanPage = lazy(() =>
  import('./components/pages/PengaturanPage').then((m) => ({ default: m.PengaturanPage }))
);
const LainnyaPage = lazy(() =>
  import('./components/pages/LainnyaPage').then((m) => ({ default: m.LainnyaPage }))
);

function PageLoadingFallback() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[240px] gap-2.5 text-slate-500 dark:text-slate-400">
      <Loader2 className="w-6 h-6 animate-spin accent-text" />
      <span className="text-xs font-medium">Memuat halaman...</span>
    </div>
  );
}

function JurnalEApp() {
  const {
    db,
    hasStarted,
    isStorageReady,
    isCheckingAuth,
    authMode,
    needsAuth,
    allowOfflineBypass,
    settings,
    activeAlarm,
    dismissActiveAlarm,
    snoozeActiveAlarm,
    saveRecord,
    toast,
  } = useStore();
  const [activePage, setActivePage] = useState<PageId>('beranda');
  const [pinConfigured, setPinConfigured] = useState(() => hasPinLock());
  const [pinUnlocked, setPinUnlocked] = useState(() => !hasPinLock());
  const [absensiPreset, setAbsensiPreset] = useState<{ kelasId?: string; mapel?: string }>({});
  const [jurnalPreset, setJurnalPreset] = useState<JurnalQuickPreset>({});
  const [siswaPreset, setSiswaPreset] = useState<{ kelasId?: string; search?: string; nonce?: number }>({});

  useEffect(() => {
    const syncPinState = () => {
      const enabled = hasPinLock();
      setPinConfigured(enabled);
      if (!enabled) {
        setPinUnlocked(true);
      }
    };
    window.addEventListener('jurnale-pin-change', syncPinState);
    return () => window.removeEventListener('jurnale-pin-change', syncPinState);
  }, []);

  const navigate = (page: PageId, preset?: { kelasId?: string; search?: string }) => {
    if (page === 'siswa' && preset) {
      setSiswaPreset({ kelasId: preset.kelasId, search: preset.search, nonce: Date.now() });
    }
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  useEffect(() => {
    const handleOpenAktivasi = () => {
      setActivePage('aktivasi');
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    window.addEventListener('jurnale-open-aktivasi', handleOpenAktivasi);
    return () => window.removeEventListener('jurnale-open-aktivasi', handleOpenAktivasi);
  }, []);

  const handleQuickAbsensi = (kelasId: string, mapel: string) => {
    setAbsensiPreset({ kelasId, mapel });
    navigate('absensi');
  };

  const handleQuickJurnal = (preset: Omit<JurnalQuickPreset, 'nonce'>) => {
    setJurnalPreset({ ...preset, nonce: Date.now() });
    navigate('jurnal');
  };

  const handleAlarmOpenJurnal = (alarm: ActiveAlarmItem) => {
    dismissActiveAlarm();
    void dismissNativeKeyguard();
    if (alarm.kelasId && alarm.mapel) {
      handleQuickJurnal({
        kelasId: alarm.kelasId,
        mapel: alarm.mapel,
        jamKe: alarm.jamKe,
      });
    } else {
      navigate('jurnal');
    }
  };

  const handleAlarmOpenAbsensi = (alarm: ActiveAlarmItem) => {
    dismissActiveAlarm();
    void dismissNativeKeyguard();
    if (alarm.kelasId && alarm.mapel) {
      handleQuickAbsensi(alarm.kelasId, alarm.mapel);
    } else {
      navigate('absensi');
    }
  };

  const handleAlarmCompleteReminder = (alarm: ActiveAlarmItem) => {
    if (alarm.targetId) {
      const target = db.Pengingat.find((r) => r.id === alarm.targetId);
      if (target && target.aktif) {
        saveRecord('Pengingat', { ...target, aktif: false }, true);
        toast(`Pengingat "${target.judul}" ditandai selesai.`);
      }
    }
    dismissActiveAlarm();
  };

  const alarmLayer = (
    <AlarmOverlay
      alarm={activeAlarm}
      onDismiss={dismissActiveAlarm}
      onSnooze={(mins) => snoozeActiveAlarm(mins)}
      onOpenJurnal={handleAlarmOpenJurnal}
      onOpenAbsensi={handleAlarmOpenAbsensi}
      onCompleteReminder={handleAlarmCompleteReminder}
    />
  );

  if (!isStorageReady || isCheckingAuth) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[var(--surface-canvas)] text-[var(--text-primary)]">
        <BrandLogo size={44} />
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin accent-text" />
          <span>
            {!isStorageReady ? 'Menyiapkan penyimpanan lokal...' : 'Memeriksa sesi Google...'}
          </span>
        </div>
      </div>
    );
  }

  if (pinConfigured && !pinUnlocked) {
    return (
      <>
        <PinLockScreen onUnlocked={() => setPinUnlocked(true)} />
        {alarmLayer}
        <ToastHost />
        <ConfirmDialog />
      </>
    );
  }

  if (!hasStarted) {
    return (
      <>
        <WelcomeLanding onProceedSetup={() => setActivePage('beranda')} />
        {alarmLayer}
        <ToastHost />
        <ConfirmDialog />
      </>
    );
  }

  if (authMode === 'oauth' && needsAuth && !allowOfflineBypass) {
    return (
      <>
        <GoogleReconnectGate />
        {alarmLayer}
        <ToastHost />
        <ConfirmDialog />
      </>
    );
  }

  if (!settings.setup_selesai) {
    return (
      <>
        <InitialSetup
          onComplete={() => {
            setActivePage('beranda');
          }}
        />
        {alarmLayer}
        <ToastHost />
        <ConfirmDialog />
      </>
    );
  }

  const renderPage = () => {
    switch (activePage) {
      case 'beranda':
        return (
          <BerandaPage
            onNavigate={navigate}
            onQuickAbsensi={handleQuickAbsensi}
            onQuickJurnal={handleQuickJurnal}
          />
        );
      case 'jadwal':
        return <JadwalPage onQuickJurnal={handleQuickJurnal} />;
      case 'absensi':
        return (
          <AbsensiPage
            initialKelasId={absensiPreset.kelasId}
            initialMapel={absensiPreset.mapel}
            onQuickJurnal={handleQuickJurnal}
          />
        );
      case 'nilai':
        return <NilaiPage />;
      case 'jurnal':
        return <JurnalPage initialPreset={jurnalPreset} />;
      case 'siswa':
        return (
          <SiswaPage
            key={siswaPreset.nonce || 0}
            initialKelasId={siswaPreset.kelasId}
            initialSearch={siswaPreset.search}
          />
        );
      case 'wali':
        return <GuruWaliPage />;
      case 'walikelas':
        return <WaliKelasPage />;
      case 'ekstra':
        return <EkstraPage />;
      case 'pengingat':
        return <PengingatPage />;
      case 'rekap':
        return <RekapPage onOpenSettings={() => navigate('pengaturan')} />;
      case 'aktivasi':
        return <AktivasiProPage />;
      case 'admin':
        return <AdminLisensiPage />;
      case 'pengaturan':
        return <PengaturanPage />;
      case 'lainnya':
        return <LainnyaPage onNavigate={navigate} />;
      default:
        return (
          <BerandaPage
            onNavigate={navigate}
            onQuickAbsensi={handleQuickAbsensi}
            onQuickJurnal={handleQuickJurnal}
          />
        );
    }
  };

  return (
    <AppShell
      activePage={activePage}
      onNavigate={navigate}
      onLockScreen={pinConfigured ? () => setPinUnlocked(false) : undefined}
    >
      <Suspense fallback={<PageLoadingFallback />}>{renderPage()}</Suspense>
      {alarmLayer}
      <ToastHost />
      <ConfirmDialog />
    </AppShell>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <JurnalEApp />
    </StoreProvider>
  );
}
