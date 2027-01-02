import React from 'react';
import {
  Bell,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  Cloud,
  CloudOff,
  ExternalLink,
  FileSpreadsheet,
  GraduationCap,
  Home,
  KeyRound,
  Lock,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  ShieldCheck,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import { APP_META } from '../../config';
import { useStore } from '../../context/StoreContext';
import type { PageId } from '../../types';
import { formatDateLongWithDay } from '../../utils/date';
import { isSafeHttpUrl } from '../../utils/security';
import { PWAInstallButton } from '../PWAInstallButton';
import { BrandLogo } from '../ui/BrandLogo';
import { TeacherAvatar } from '../ui/TeacherAvatar';
import { GlobalSearchButton, type SearchNavigatePreset } from './GlobalSearch';
import { NotificationBell } from './NotificationBell';

interface NavItem {
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconTone: string;
}

const DESKTOP_NAV_MAIN: NavItem[] = [
  {
    id: 'beranda',
    label: 'Beranda',
    icon: Home,
    iconTone: 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300',
  },
  {
    id: 'jadwal',
    label: 'Jadwal',
    icon: CalendarDays,
    iconTone: 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300',
  },
  {
    id: 'absensi',
    label: 'Absensi',
    icon: ClipboardCheck,
    iconTone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
  },
  {
    id: 'nilai',
    label: 'Nilai',
    icon: GraduationCap,
    iconTone: 'bg-violet-100 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300',
  },
  {
    id: 'jurnal',
    label: 'Jurnal',
    icon: BookOpen,
    iconTone: 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
  },
  {
    id: 'siswa',
    label: 'Data Siswa',
    icon: Users,
    iconTone: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-950/70 dark:text-cyan-300',
  },
];

const DESKTOP_NAV_EXTRA: NavItem[] = [
  {
    id: 'wali',
    label: 'Guru Wali',
    icon: UserCheck,
    iconTone: 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300',
  },
  {
    id: 'walikelas',
    label: 'Wali Kelas',
    icon: ClipboardList,
    iconTone: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300',
  },
  {
    id: 'ekstra',
    label: 'Ekstrakurikuler',
    icon: Trophy,
    iconTone: 'bg-orange-100 text-orange-700 dark:bg-orange-950/70 dark:text-orange-300',
  },
  {
    id: 'pengingat',
    label: 'Pengingat',
    icon: Bell,
    iconTone: 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950/70 dark:text-fuchsia-300',
  },
  {
    id: 'rekap',
    label: 'Rekap & Unduh',
    icon: FileSpreadsheet,
    iconTone: 'bg-teal-100 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300',
  },
  {
    id: 'aktivasi',
    label: 'Lisensi Pro',
    icon: KeyRound,
    iconTone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
  },
  {
    id: 'pengaturan',
    label: 'Pengaturan',
    icon: Settings,
    iconTone: 'bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
];

const MOBILE_NAV: NavItem[] = [
  {
    id: 'beranda',
    label: 'Beranda',
    icon: Home,
    iconTone: 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300',
  },
  {
    id: 'jadwal',
    label: 'Jadwal',
    icon: CalendarDays,
    iconTone: 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300',
  },
  {
    id: 'absensi',
    label: 'Absensi',
    icon: ClipboardCheck,
    iconTone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
  },
  {
    id: 'nilai',
    label: 'Nilai',
    icon: GraduationCap,
    iconTone: 'bg-violet-100 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300',
  },
  {
    id: 'lainnya',
    label: 'Lainnya',
    icon: Menu,
    iconTone: 'bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
];

const MORE_PAGES: PageId[] = [
  'jurnal',
  'siswa',
  'wali',
  'walikelas',
  'ekstra',
  'pengingat',
  'rekap',
  'aktivasi',
  'admin',
  'pengaturan',
  'lainnya',
];

export function AppShell({
  activePage,
  onNavigate,
  onLockScreen,
  children,
}: {
  activePage: PageId;
  onNavigate: (page: PageId, preset?: SearchNavigatePreset) => void;
  onLockScreen?: () => void;
  children: React.ReactNode;
}) {
  const {
    cloudConnected,
    authMode,
    needsAuth,
    googleUser,
    settings,
    syncState,
    lastSyncedAt,
    pendingCount,
    isOnline,
    spreadsheet,
    profile,
    syncNow,
    signInWithGoogle,
    logoutAndClearDevice,
    askConfirm,
    isPro,
    isAdmin,
  } = useStore();

  const handleSyncButtonClick = () => {
    if (authMode === 'oauth' && needsAuth) {
      void signInWithGoogle();
      return;
    }
    void syncNow(false);
  };

  const renderSyncLabel = () => {
    if (authMode === 'oauth' && needsAuth) {
      return pendingCount > 0 ? `Masuk Google (${pendingCount})` : 'Hubungkan Google';
    }
    if (!cloudConnected) return 'Lokal perangkat';
    if (!isOnline || syncState === 'offline') {
      return pendingCount > 0 ? `Offline, ${pendingCount} menunggu` : 'Offline';
    }
    if (syncState === 'syncing') return 'Menyimpan...';
    if (syncState === 'error') return 'Gagal, coba lagi';
    if (pendingCount > 0) {
      return authMode === 'oauth' ? `Simpan ke Drive (${pendingCount})` : `${pendingCount} menunggu`;
    }
    return 'Tersimpan di Drive';
  };

  const syncToneCls =
    authMode === 'oauth' && needsAuth
      ? 'text-amber-700 dark:text-amber-400'
      : syncState === 'error'
        ? 'text-rose-600 dark:text-rose-400'
        : syncState === 'offline' || !isOnline
          ? 'text-amber-700 dark:text-amber-400'
          : syncState === 'syncing'
            ? 'accent-text'
            : pendingCount > 0 && authMode === 'oauth'
              ? 'accent-text font-semibold'
              : !cloudConnected
                ? 'text-slate-600 dark:text-slate-300'
                : 'text-emerald-700 dark:text-emerald-400';

  const handleLogout = () => {
    const warnPending =
      pendingCount > 0
        ? ` Masih ada ${pendingCount} perubahan yang belum tersinkron ke Google Drive dan akan hilang jika Anda keluar sekarang.`
        : '';
    askConfirm({
      title: 'Keluar dari perangkat ini?',
      message: `Cache lokal dan antrean sinkronisasi di perangkat ini akan dihapus agar aman bila memakai HP/laptop bersama.${warnPending}`,
      confirmLabel: 'Keluar & Hapus Cache',
      destructive: true,
      onConfirm: logoutAndClearDevice,
    });
  };

  const hasSheetUrl = spreadsheet?.spreadsheetUrl && isSafeHttpUrl(spreadsheet.spreadsheetUrl);

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      {/* Sidebar Desktop */}
      <aside className="hidden md:flex md:w-60 lg:w-[252px] shrink-0 flex-col border-r border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 h-screen no-print">
        <div className="px-5 py-5 flex items-center gap-3">
          <BrandLogo size={34} />
          <div className="min-w-0">
            <div className="text-[17px] font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
              JurnalE
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Jurnal Guru Elektronik
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-0 pr-3 py-2 space-y-5" aria-label="Menu utama">
          <div className="space-y-1">
            {DESKTOP_NAV_MAIN.map((item) => {
              const Icon = item.icon;
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`w-full flex items-center gap-3 pl-5 pr-3 py-2 rounded-r-2xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer min-h-[42px] border-l-[3px] ${
                    active
                      ? 'nav-active-ref font-semibold'
                      : 'border-transparent text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${item.iconTone}`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
            <div className="pl-5 pb-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Bimbingan & Lainnya
            </div>
            {DESKTOP_NAV_EXTRA.map((item) => {
              const Icon = item.icon;
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`w-full flex items-center gap-3 pl-5 pr-3 py-2 rounded-r-2xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer min-h-[42px] border-l-[3px] ${
                    active
                      ? 'nav-active-ref font-semibold'
                      : 'border-transparent text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${item.iconTone}`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="truncate">{item.label}</span>
                  {item.id === 'aktivasi' && (
                    <span
                      className={`ml-auto text-[10px] font-semibold px-1.5 py-0.5 rounded-md shrink-0 ${
                        isPro
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {isPro ? 'Pro' : 'Gratis'}
                    </span>
                  )}
                </button>
              );
            })}
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className={`w-full flex items-center gap-3 pl-5 pr-3 py-2 rounded-r-2xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer min-h-[42px] border-l-[3px] ${
                  activePage === 'admin'
                    ? 'nav-active-ref font-semibold'
                    : 'border-transparent text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                  <ShieldCheck className="w-4 h-4" />
                </span>
                <span className="truncate">Panel Admin</span>
              </button>
            )}
          </div>
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="px-2 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <div className={`flex items-center gap-2 text-xs font-medium ${syncToneCls}`}>
              {!isOnline || syncState === 'offline' ? (
                <CloudOff className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Cloud className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">{renderSyncLabel()}</span>
            </div>
            {cloudConnected && lastSyncedAt && (
              <div className="mt-0.5 pl-5 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                Terakhir:{' '}
                {new Date(lastSyncedAt).toLocaleTimeString('id-ID', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                WIB
              </div>
            )}
            <div className="mt-2 flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleSyncButtonClick}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3 h-3 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
                <span>
                  {authMode === 'oauth' && needsAuth
                    ? 'Masuk Ulang'
                    : pendingCount > 0 && authMode === 'oauth'
                      ? `Simpan (${pendingCount})`
                      : 'Sinkronkan'}
                </span>
              </button>
              {hasSheetUrl && (
                <a
                  href={spreadsheet!.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  title="Buka Spreadsheet Saya"
                  aria-label="Buka Spreadsheet Saya"
                >
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>

          <PWAInstallButton compact />

          <div className="flex items-center justify-between gap-2 px-2 pt-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <TeacherAvatar
                src={settings.foto_guru}
                name={profile?.nama_panggilan || profile?.nama_lengkap}
                sizeClass="w-8 h-8 text-[11px]"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {profile?.nama_panggilan || profile?.nama_lengkap || 'Guru'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {googleUser?.email || `${settings.tahun_ajaran_aktif} · ${settings.semester_aktif}`}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
              title="Keluar & hapus cache perangkat"
              aria-label="Keluar"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
          <div className="px-2 pt-1 text-[10px] text-slate-400 dark:text-slate-500">
            Dikembangkan oleh {APP_META.developer}
          </div>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">

        {/* Mobile Top Header */}
        <header className="md:hidden sticky top-0 z-30 h-12 px-4 flex items-center justify-between gap-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 no-print">
          <button
            type="button"
            onClick={() => onNavigate('beranda')}
            className="flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BrandLogo size={26} />
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
              JurnalE
            </span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleSyncButtonClick}
              className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 min-h-[36px] px-2 rounded-lg cursor-pointer ${syncToneCls}`}
              aria-label="Sinkronkan sekarang"
            >
              {syncState === 'syncing' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : !isOnline || syncState === 'offline' ? (
                <CloudOff className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Cloud className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="max-w-[110px] truncate">{renderSyncLabel()}</span>
            </button>
            <GlobalSearchButton onNavigate={onNavigate} />
            <NotificationBell onNavigate={onNavigate} />
            {onLockScreen && (
              <button
                type="button"
                onClick={onLockScreen}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                title="Kunci Layar"
                aria-label="Kunci Layar"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* Desktop Top Bar */}
        <header className="hidden md:flex sticky top-0 z-20 h-16 px-6 lg:px-8 items-center justify-between gap-4 bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 no-print">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
              {profile?.nama_sekolah || 'Sekolah belum diatur'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {formatDateLongWithDay()} · TA {settings.tahun_ajaran_aktif} ({settings.semester_aktif})
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <GlobalSearchButton onNavigate={onNavigate} />
            <button
              type="button"
              onClick={handleSyncButtonClick}
              className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap min-h-[40px] ${syncToneCls}`}
            >
              {syncState === 'syncing' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : !isOnline || syncState === 'offline' ? (
                <CloudOff className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Cloud className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{renderSyncLabel()}</span>
            </button>
            <NotificationBell onNavigate={onNavigate} />
            {onLockScreen && (
              <button
                type="button"
                onClick={onLockScreen}
                className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                aria-label="Kunci Layar"
                title="Kunci Layar"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('pengaturan')}
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              aria-label="Pengaturan"
              title="Pengaturan"
            >
              <Settings className="w-4 h-4" />
            </button>
            <div className="hidden lg:flex items-center gap-2.5 pl-2 ml-1 border-l border-slate-200 dark:border-slate-800">
              <div className="text-right min-w-0 max-w-[165px]">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {profile?.nama_panggilan || profile?.nama_lengkap || 'Guru'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {profile?.mata_pelajaran || 'Pendidik'}
                </div>
              </div>
              <TeacherAvatar
                src={settings.foto_guru}
                name={profile?.nama_panggilan || profile?.nama_lengkap}
                sizeClass="w-9 h-9 text-xs"
              />
            </div>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-7 pt-5 pb-24 md:py-6">
          {children}
        </main>
      </div>

      {/* Bottom Navigation Mobile */}
      <nav
        aria-label="Navigasi bawah"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 pb-safe no-print"
      >
        <div className="grid grid-cols-5 h-16">
          {MOBILE_NAV.map((item) => {
            const Icon = item.icon;
            const active =
              item.id === 'lainnya'
                ? MORE_PAGES.includes(activePage)
                : activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors cursor-pointer ${
                  active
                    ? 'accent-text font-semibold'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span
                  className={`w-7 h-6 rounded-lg inline-flex items-center justify-center transition-transform ${
                    item.iconTone
                  } ${active ? 'scale-105 ring-1 ring-current/25 shadow-xs' : 'opacity-90'}`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="text-[11px] leading-none whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
