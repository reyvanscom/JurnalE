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
}

const DESKTOP_NAV_MAIN: NavItem[] = [
  { id: 'beranda', label: 'Beranda', icon: Home },
  { id: 'jadwal', label: 'Jadwal', icon: CalendarDays },
  { id: 'absensi', label: 'Absensi', icon: ClipboardCheck },
  { id: 'nilai', label: 'Nilai', icon: GraduationCap },
  { id: 'jurnal', label: 'Jurnal', icon: BookOpen },
  { id: 'siswa', label: 'Data Siswa', icon: Users },
];

const DESKTOP_NAV_EXTRA: NavItem[] = [
  { id: 'wali', label: 'Guru Wali', icon: UserCheck },
  { id: 'walikelas', label: 'Wali Kelas', icon: ClipboardList },
  { id: 'ekstra', label: 'Ekstrakurikuler', icon: Trophy },
  { id: 'pengingat', label: 'Pengingat', icon: Bell },
  { id: 'rekap', label: 'Rekap & Unduh', icon: FileSpreadsheet },
  { id: 'aktivasi', label: 'Aktivasi Pro', icon: KeyRound },
  { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
];

const MOBILE_NAV: NavItem[] = [
  { id: 'beranda', label: 'Beranda', icon: Home },
  { id: 'jadwal', label: 'Jadwal', icon: CalendarDays },
  { id: 'absensi', label: 'Absensi', icon: ClipboardCheck },
  { id: 'nilai', label: 'Nilai', icon: GraduationCap },
  { id: 'lainnya', label: 'Lainnya', icon: Menu },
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
    settings,
    syncState,
    pendingCount,
    isOnline,
    spreadsheet,
    profile,
    syncNow,
    logoutAndClearDevice,
    askConfirm,
    isPro,
  } = useStore();

  const renderSyncLabel = () => {
    if (!cloudConnected) return 'Lokal perangkat';
    if (!isOnline || syncState === 'offline') {
      return pendingCount > 0 ? `Offline, ${pendingCount} menunggu` : 'Offline';
    }
    if (syncState === 'syncing') return 'Menyimpan...';
    if (syncState === 'error') return 'Gagal, coba lagi';
    if (pendingCount > 0) return `${pendingCount} perubahan menunggu`;
    return 'Tersimpan di Drive';
  };

  const syncToneCls =
    syncState === 'error'
      ? 'text-rose-600 dark:text-rose-400'
      : syncState === 'offline' || !isOnline
        ? 'text-amber-700 dark:text-amber-400'
        : syncState === 'syncing'
          ? 'accent-text'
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
                  className={`w-full flex items-center gap-3 pl-5 pr-3 py-2.5 rounded-r-2xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer min-h-[42px] border-l-[3px] ${
                    active
                      ? 'nav-active-ref font-semibold'
                      : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
            <div className="pl-5 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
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
                  className={`w-full flex items-center gap-3 pl-5 pr-3 py-2.5 rounded-r-2xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer min-h-[42px] border-l-[3px] ${
                    active
                      ? 'nav-active-ref font-semibold'
                      : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span className="truncate">{item.label}</span>
                  {item.id === 'aktivasi' && (
                    <span
                      className={`ml-auto text-[10px] font-semibold px-1.5 py-0.5 rounded-md shrink-0 ${
                        isPro
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {isPro ? 'Pro' : 'Gratis'}
                    </span>
                  )}
                </button>
              );
            })}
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
            <div className="mt-2 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void syncNow(false)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3 h-3 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
                <span>Sinkronkan</span>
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
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {profile?.nama_panggilan || profile?.nama_lengkap || 'Guru'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('aktivasi')}
                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md shrink-0 cursor-pointer ${
                      isPro
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {isPro ? 'Pro' : 'Gratis'}
                  </button>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {settings.tahun_ajaran_aktif} · {settings.semester_aktif}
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
              onClick={() => void syncNow(false)}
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
              onClick={() => void syncNow(false)}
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
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => onNavigate('aktivasi')}
                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md shrink-0 cursor-pointer ${
                      isPro
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {isPro ? 'Pro' : 'Gratis'}
                  </button>
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {profile?.nama_panggilan || profile?.nama_lengkap || 'Guru'}
                  </span>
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
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] leading-none whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
