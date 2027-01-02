import {
  Bell,
  BookOpen,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  RefreshCw,
  Settings,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import { APP_META } from '../../config';
import { useStore } from '../../context/StoreContext';
import type { PageId } from '../../types';
import { isSafeHttpUrl } from '../../utils/security';
import { PWAInstallButton } from '../PWAInstallButton';
import { SectionHeader } from '../ui/FeedbackOverlays';

const ITEMS: {
  id: PageId;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'wali',
    title: 'Guru Wali',
    desc: 'Pendampingan siswa, absensi, catatan, home visit, rapor',
    icon: UserCheck,
  },
  {
    id: 'walikelas',
    title: 'Wali Kelas',
    desc: 'Struktur kelas, piket, denah duduk, inventaris, kas kelas',
    icon: ClipboardList,
  },
  {
    id: 'jurnal',
    title: 'Jurnal Mengajar',
    desc: 'Catatan materi, kegiatan, dan tindak lanjut pertemuan',
    icon: BookOpen,
  },
  {
    id: 'siswa',
    title: 'Data Siswa',
    desc: 'Daftar siswa, impor Excel/CSV, tempel massal',
    icon: Users,
  },
  {
    id: 'ekstra',
    title: 'Ekstrakurikuler & Les',
    desc: 'Kegiatan, jadwal, dan absensi peserta',
    icon: Trophy,
  },
  {
    id: 'pengingat',
    title: 'Catatan & Pengingat',
    desc: 'Pengingat sekali, harian, mingguan & izin notifikasi',
    icon: Bell,
  },
  {
    id: 'rekap',
    title: 'Rekap & Unduh',
    desc: 'Ekspor Excel (.xlsx), Word (.docx), dan PDF',
    icon: FileSpreadsheet,
  },
  {
    id: 'aktivasi',
    title: 'Aktivasi Pro',
    desc: 'Status paket Gratis/Pro dan aktivasi kode lisensi',
    icon: KeyRound,
  },
  {
    id: 'pengaturan',
    title: 'Pengaturan',
    desc: 'Profil, tema, mode gelap, KKM, bobot nilai, cadangan',
    icon: Settings,
  },
];

export function LainnyaPage({ onNavigate }: { onNavigate: (page: PageId) => void }) {
  const { spreadsheet, pendingCount, syncNow, askConfirm, logoutAndClearDevice, isPro } =
    useStore();
  const hasUrl = spreadsheet?.spreadsheetUrl && isSafeHttpUrl(spreadsheet.spreadsheetUrl);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Menu Lainnya"
        subtitle="Kelola bimbingan guru wali, administrasi wali kelas, laporan, dan pengaturan."
      />

      <div className="surface-card rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors text-left min-h-[60px] cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-10 h-10 rounded-xl accent-soft-bg flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <span>{item.title}</span>
                    {item.id === 'aktivasi' && (
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                          isPro
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {isPro ? 'Pro' : 'Gratis'}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {item.desc}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          );
        })}
      </div>

      <div className="space-y-2.5">
        <button
          type="button"
          onClick={() => void syncNow(false)}
          className="w-full surface-card rounded-xl px-4 py-3 flex items-center justify-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-100 min-h-[46px] cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Sinkronkan sekarang{pendingCount > 0 ? ` (${pendingCount})` : ''}</span>
        </button>

        {hasUrl && (
          <a
            href={spreadsheet!.spreadsheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full surface-card rounded-xl px-4 py-3 flex items-center justify-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-100 min-h-[46px]"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Buka Spreadsheet Saya</span>
          </a>
        )}

        <PWAInstallButton />

        <button
          type="button"
          onClick={() =>
            askConfirm({
              title: 'Keluar dari perangkat ini?',
              message: `Cache lokal dan antrean sinkronisasi di perangkat ini akan dihapus.${
                pendingCount > 0
                  ? ` Masih ada ${pendingCount} perubahan yang belum terkirim ke Drive.`
                  : ''
              }`,
              confirmLabel: 'Keluar & Hapus Cache',
              destructive: true,
              onConfirm: logoutAndClearDevice,
            })
          }
          className="w-full rounded-xl border border-rose-200 dark:border-rose-900/70 px-4 py-3 flex items-center justify-center gap-2 text-sm font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 min-h-[46px] cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Keluar & Hapus Cache Perangkat</span>
        </button>
      </div>

      <footer className="pt-2 text-center text-xs text-slate-500 dark:text-slate-400">
        {APP_META.name} v{APP_META.version} · Dikembangkan oleh{' '}
        <span className="font-medium text-slate-700 dark:text-slate-200">{APP_META.developer}</span>
      </footer>
    </div>
  );
}
