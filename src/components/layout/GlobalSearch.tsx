import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  BookOpen,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  FileSpreadsheet,
  GraduationCap,
  Home,
  Search,
  Settings,
  Trophy,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { PageId } from '../../types';
import { formatDateShortId } from '../../utils/date';

export interface SearchNavigatePreset {
  kelasId?: string;
  search?: string;
}

interface SearchResultItem {
  id: string;
  category: 'Menu' | 'Siswa' | 'Kelas' | 'Jadwal' | 'Jurnal' | 'Ekstra' | 'Pengingat';
  title: string;
  subtitle: string;
  page: PageId;
  preset?: SearchNavigatePreset;
  icon: React.ComponentType<{ className?: string }>;
}

const MENU_ITEMS: {
  id: PageId;
  title: string;
  keywords: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'beranda', title: 'Beranda', keywords: 'dashboard home awal ringkasan progres', subtitle: 'Ringkasan harian, progres jurnal & kalender', icon: Home },
  { id: 'jadwal', title: 'Jadwal Mengajar', keywords: 'jam pelajaran hari alarm', subtitle: 'Atur jadwal Senin–Minggu & alarm', icon: CalendarDays },
  { id: 'absensi', title: 'Absensi Siswa', keywords: 'kehadiran hadir sakit izin alpha', subtitle: 'Catat & rekap kehadiran siswa', icon: ClipboardCheck },
  { id: 'nilai', title: 'Nilai', keywords: 'tugas ph uts uas rapor kkm bobot', subtitle: 'Input nilai tugas, PH, UTS, UAS', icon: GraduationCap },
  { id: 'jurnal', title: 'Jurnal Mengajar', keywords: 'materi kegiatan catatan pertemuan', subtitle: 'Catat jurnal harian mengajar', icon: BookOpen },
  { id: 'siswa', title: 'Data Siswa & Kelas', keywords: 'murid rombel kelas tambah impor excel upload', subtitle: 'Kelola kelas, siswa & upload massal Excel', icon: Users },
  { id: 'wali', title: 'Guru Wali', keywords: 'binaan konseling home visit ortu', subtitle: 'Administrasi guru wali lintas kelas', icon: UserCheck },
  { id: 'walikelas', title: 'Wali Kelas', keywords: 'struktur piket denah duduk kas inventaris', subtitle: 'Administrasi satu kelas perwalian', icon: ClipboardList },
  { id: 'ekstra', title: 'Ekstrakurikuler', keywords: 'eskul les pramuka ekskul kegiatan', subtitle: 'Jadwal, absensi & jurnal ekstra', icon: Trophy },
  { id: 'pengingat', title: 'Pengingat', keywords: 'alarm notif catatan tugas', subtitle: 'Pengingat harian, mingguan & sekali', icon: Bell },
  { id: 'rekap', title: 'Rekap & Unduh', keywords: 'export ekspor pdf word excel cetak print laporan', subtitle: 'Unduh laporan Excel, Word & PDF', icon: FileSpreadsheet },
  { id: 'pengaturan', title: 'Pengaturan', keywords: 'profil sekolah drive apps script logo nip tema gelap cadangan', subtitle: 'Profil, koneksi Drive, tema & cadangan', icon: Settings },
];

export function GlobalSearchButton({
  onNavigate,
}: {
  onNavigate: (page: PageId, preset?: SearchNavigatePreset) => void;
}) {
  const { db } = useStore();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  const getKelasName = (kelasId: string) =>
    db.Kelas.find((k) => k.id === kelasId)?.nama_kelas || '-';

  const results = useMemo<SearchResultItem[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return MENU_ITEMS.slice(0, 8).map((m) => ({
        id: `menu-${m.id}`,
        category: 'Menu',
        title: m.title,
        subtitle: m.subtitle,
        page: m.id,
        icon: m.icon,
      }));
    }

    const hits: SearchResultItem[] = [];

    // Menu
    for (const m of MENU_ITEMS) {
      if (
        m.title.toLowerCase().includes(q) ||
        m.keywords.toLowerCase().includes(q) ||
        m.subtitle.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `menu-${m.id}`,
          category: 'Menu',
          title: m.title,
          subtitle: m.subtitle,
          page: m.id,
          icon: m.icon,
        });
      }
    }

    // Kelas
    for (const k of db.Kelas) {
      if (k.nama_kelas.toLowerCase().includes(q) || (k.tingkat || '').toLowerCase().includes(q)) {
        const count = db.Siswa.filter((s) => s.kelas_id === k.id && s.status !== 'Nonaktif').length;
        hits.push({
          id: `kelas-${k.id}`,
          category: 'Kelas',
          title: `Kelas ${k.nama_kelas}`,
          subtitle: `${count} siswa aktif · TA ${k.tahun_ajaran}`,
          page: 'siswa',
          preset: { kelasId: k.id, search: '' },
          icon: Users,
        });
      }
    }

    // Siswa (limit 8)
    let siswaCount = 0;
    for (const s of db.Siswa) {
      if (siswaCount >= 8) break;
      const kelasName = getKelasName(s.kelas_id);
      if (
        s.nama.toLowerCase().includes(q) ||
        (s.nis || '').toLowerCase().includes(q) ||
        (s.nisn || '').toLowerCase().includes(q) ||
        (s.nama_orang_tua || '').toLowerCase().includes(q) ||
        (s.no_hp_orang_tua || '').toLowerCase().includes(q) ||
        kelasName.toLowerCase().includes(q)
      ) {
        siswaCount += 1;
        hits.push({
          id: `siswa-${s.id}`,
          category: 'Siswa',
          title: s.nama,
          subtitle: `${kelasName}${s.nis ? ` · NIS ${s.nis}` : ''}${s.nama_orang_tua ? ` · Ortu: ${s.nama_orang_tua}` : ''}`,
          page: 'siswa',
          preset: { kelasId: s.kelas_id, search: s.nama },
          icon: Users,
        });
      }
    }

    // Jadwal (limit 5)
    let jadCount = 0;
    for (const j of db.Jadwal) {
      if (jadCount >= 5) break;
      const kelasName = getKelasName(j.kelas_id);
      if (
        j.mata_pelajaran.toLowerCase().includes(q) ||
        j.hari.toLowerCase().includes(q) ||
        kelasName.toLowerCase().includes(q)
      ) {
        jadCount += 1;
        hits.push({
          id: `jadwal-${j.id}`,
          category: 'Jadwal',
          title: `${j.mata_pelajaran} — ${kelasName}`,
          subtitle: `${j.hari}, ${j.jam_mulai}–${j.jam_selesai}`,
          page: 'jadwal',
          icon: CalendarDays,
        });
      }
    }

    // Jurnal (limit 5)
    let jrCount = 0;
    for (const jr of db.Jurnal) {
      if (jrCount >= 5) break;
      if (
        (jr.materi || '').toLowerCase().includes(q) ||
        (jr.mata_pelajaran || '').toLowerCase().includes(q) ||
        (jr.catatan || '').toLowerCase().includes(q)
      ) {
        jrCount += 1;
        hits.push({
          id: `jurnal-${jr.id}`,
          category: 'Jurnal',
          title: jr.materi || jr.mata_pelajaran,
          subtitle: `${formatDateShortId(jr.tanggal)} · ${getKelasName(jr.kelas_id)}`,
          page: 'jurnal',
          icon: BookOpen,
        });
      }
    }

    // Ekstra (limit 4)
    let exCount = 0;
    for (const ex of db.Ekstrakurikuler) {
      if (exCount >= 4) break;
      if (
        (ex.nama_kegiatan || '').toLowerCase().includes(q) ||
        (ex.tempat || '').toLowerCase().includes(q) ||
        (ex.keterangan || '').toLowerCase().includes(q)
      ) {
        exCount += 1;
        hits.push({
          id: `ekstra-${ex.id}`,
          category: 'Ekstra',
          title: ex.nama_kegiatan,
          subtitle: ex.hari
            ? `${ex.hari}${ex.jam_mulai ? ` · ${ex.jam_mulai}` : ''}${ex.tempat ? ` · ${ex.tempat}` : ''}`
            : ex.tempat || 'Ekstrakurikuler',
          page: 'ekstra',
          icon: Trophy,
        });
      }
    }

    // Pengingat (limit 4)
    let remCount = 0;
    for (const r of db.Pengingat) {
      if (remCount >= 4) break;
      if ((r.judul || '').toLowerCase().includes(q) || (r.catatan || '').toLowerCase().includes(q)) {
        remCount += 1;
        hits.push({
          id: `rem-${r.id}`,
          category: 'Pengingat',
          title: r.judul,
          subtitle: `${formatDateShortId(r.tanggal)} · ${r.jam}`,
          page: 'pengingat',
          icon: Bell,
        });
      }
    }

    return hits;
  }, [query, db.Kelas, db.Siswa, db.Jadwal, db.Jurnal, db.Ekstrakurikuler, db.Pengingat]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const selectItem = (item: SearchResultItem) => {
    setOpen(false);
    onNavigate(item.page, item.preset);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (results.length === 0 ? 0 : (prev + 1) % results.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        results.length === 0 ? 0 : (prev - 1 + results.length) % results.length
      );
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      selectItem(results[activeIndex]);
    }
  };

  return (
    <>
      {/* Desktop compact search trigger */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden md:inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/70 hover:bg-white dark:hover:bg-slate-800 text-xs text-slate-500 dark:text-slate-400 min-h-[40px] cursor-pointer transition-colors"
        aria-label="Cari di aplikasi"
      >
        <Search className="w-3.5 h-3.5 shrink-0" />
        <span className="whitespace-nowrap">Cari menu / siswa...</span>
        <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium rounded-md border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-400 ml-1">
          Ctrl K
        </kbd>
      </button>

      {/* Mobile icon search trigger */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer shrink-0"
        aria-label="Cari di aplikasi"
      >
        <Search className="w-4 h-4" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 px-3 pt-14 sm:pt-20 pb-6"
            role="dialog"
            aria-modal="true"
            aria-label="Pencarian cepat"
            onClick={() => setOpen(false)}
          >
            <div
              className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <Search className="w-4 h-4 text-[#2563eb] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Cari menu, nama siswa, kelas, jadwal, jurnal, atau pengingat..."
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none min-h-[36px]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  aria-label="Bersihkan pencarian"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-500 dark:text-slate-400 cursor-pointer"
              >
                Esc
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-2 space-y-1">
              <div className="px-2.5 pt-1 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                {query.trim() ? `Hasil pencarian (${results.length})` : 'Akses cepat menu'}
              </div>

              {results.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Tidak ditemukan hasil untuk “{query}”.
                </div>
              ) : (
                results.map((item, idx) => {
                  const Icon = item.icon;
                  const active = idx === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => selectItem(item)}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer min-h-[48px] ${
                        active
                          ? 'bg-[#eff6ff] dark:bg-blue-500/15'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-gradient-to-r from-[#1d4ed8] to-[#0ea5e9] text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {item.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {item.category} · {item.subtitle}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  );
                })
              )}
            </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
