import { useMemo, useState } from 'react';
import {
  ClipboardList,
  Copy,
  Download,
  Edit3,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Share2,
  Trash2,
  UserX,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  ATTENDANCE_META,
  type Absensi,
  type AttendanceStatus,
  type CatatanRapor,
  type Siswa,
} from '../../types';
import { isSameMonth, nowISO, todayISO } from '../../utils/date';
import { exportToExcel, exportToPdf, exportToWord } from '../../utils/exportDocs';
import {
  buildWhatsAppUrl,
  cleanText,
  generateId,
  isSafeImageDataUrl,
  safeJsonParse,
} from '../../utils/security';
import { inputCls, labelCls, Modal, SectionHeader } from '../ui/FeedbackOverlays';
import {
  DenahDudukPanel,
  InventarisPanel,
  JadwalPiketPanel,
  KasKelasPanel,
  StrukturKelasPanel,
} from '../wali/AdministrasiPanels';
import { StudentEditModal, StudentExcelBar } from '../wali/StudentExcelTools';

type WaliKelasTab =
  | 'ringkasan'
  | 'siswa'
  | 'struktur'
  | 'piket'
  | 'denah'
  | 'absensi'
  | 'inventaris'
  | 'kas'
  | 'rapor'
  | 'pengumuman';

interface InventarisSummaryItem {
  jumlah?: number;
  kondisi?: string;
}

interface KasSummaryTx {
  jenis?: 'Masuk' | 'Keluar';
  nominal?: number;
}

export function WaliKelasPage() {
  const { db, profile, settings, saveRecord, deleteRecord, setSetting, askConfirm, toast } =
    useStore();
  const [tab, setTab] = useState<WaliKelasTab>('ringkasan');
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Siswa | null>(null);
  const [pickModalOpen, setPickModalOpen] = useState(false);
  const [newKelasForm, setNewKelasForm] = useState({
    nama_kelas: '',
    tingkat: '',
    rombel: '',
  });

  // 1 guru wali kelas = 1 kelas saja (tersimpan di Pengaturan: walikelas_kelas_id)
  const isNotWaliKelas =
    db.Pengaturan.find((p) => p.kunci === 'walikelas_nonaktif')?.nilai === '1';
  const savedKelasId =
    db.Pengaturan.find((p) => p.kunci === 'walikelas_kelas_id')?.nilai || '';
  const activeKelas = !isNotWaliKelas && savedKelasId
    ? db.Kelas.find((k) => k.id === savedKelasId) || null
    : null;
  const activeKelasId = activeKelas?.id || '';
  const activeKelasName = activeKelas?.nama_kelas || 'Belum dipilih';

  // Prioritaskan kelas yang ditambahkan di Data Siswa (kecualikan kelas acak buatan menu Guru Wali)
  const availableKelas = useMemo(() => {
    const teaching = db.Kelas.filter(
      (k) => !(k.keterangan || '').toLowerCase().includes('guru wali')
    );
    return teaching.length > 0 ? teaching : db.Kelas;
  }, [db.Kelas]);

  const countStudentsInKelas = (kelasId: string) =>
    db.Siswa.filter((s) => s.kelas_id === kelasId && s.status !== 'Nonaktif').length;

  const assignHomeroomKelas = (kelasId: string, kelasName: string) => {
    setSetting('walikelas_nonaktif', '0');
    setSetting('walikelas_kelas_id', kelasId);
    setPickModalOpen(false);
    setTab('ringkasan');
    toast(`Kelas ${kelasName} ditetapkan sebagai kelas wali Anda.`);
  };

  const applyBukanWaliKelas = () => {
    setSetting('walikelas_nonaktif', '1');
    setSetting('walikelas_kelas_id', '');
    setPickModalOpen(false);
    toast('Status diperbarui: Anda bukan wali kelas.');
  };

  const handleSetBukanWaliKelas = () => {
    if (activeKelas) {
      askConfirm({
        title: 'Tandai bukan wali kelas?',
        message: `Administrasi wali kelas untuk Kelas ${activeKelas.nama_kelas} akan dinonaktifkan dan tidak tampil di kartu Beranda. Data siswa tetap aman.`,
        confirmLabel: 'Ya, Bukan Wali Kelas',
        onConfirm: applyBukanWaliKelas,
      });
      return;
    }
    applyBukanWaliKelas();
  };

  const handleAktifkanWaliKelas = () => {
    setSetting('walikelas_nonaktif', '0');
    toast('Silakan pilih atau tambahkan kelas wali Anda.');
  };

  const handleCreateManualKelas = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = cleanText(newKelasForm.nama_kelas, 40);
    if (!cleanedName) {
      toast('Nama kelas wajib diisi.', 'error');
      return;
    }
    const existing = db.Kelas.find(
      (k) => k.nama_kelas.trim().toLowerCase() === cleanedName.toLowerCase()
    );
    if (existing) {
      assignHomeroomKelas(existing.id, existing.nama_kelas);
      setNewKelasForm({ nama_kelas: '', tingkat: '', rombel: '' });
      return;
    }
    const ts = nowISO();
    const newId = generateId();
    saveRecord(
      'Kelas',
      {
        id: newId,
        nama_kelas: cleanedName,
        tingkat: cleanText(newKelasForm.tingkat, 20),
        rombel: cleanText(newKelasForm.rombel, 20),
        tahun_ajaran: settings.tahun_ajaran_aktif,
        keterangan: 'Kelas Wali Kelas',
        created_at: ts,
        updated_at: ts,
      },
      true
    );
    setNewKelasForm({ nama_kelas: '', tingkat: '', rombel: '' });
    assignHomeroomKelas(newId, cleanedName);
  };

  const [absensiDate, setAbsensiDate] = useState(todayISO());
  const [pengumumanDrafts, setPengumumanDrafts] = useState<Record<string, string>>({});
  const pengumumanText =
    pengumumanDrafts[activeKelasId] ??
    `Assalamu'alaikum Bapak/Ibu Orang Tua/Wali murid kelas ${activeKelasName},\n\nKami informasikan bahwa...`;

  const students = useMemo(
    () =>
      [...db.Siswa]
        .filter((s) => s.kelas_id === activeKelasId && s.status !== 'Nonaktif')
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id')),
    [db.Siswa, activeKelasId]
  );

  const genderCounts = useMemo(
    () => ({
      l: students.filter((s) => s.jenis_kelamin === 'L').length,
      p: students.filter((s) => s.jenis_kelamin === 'P').length,
    }),
    [students]
  );

  const monthAbsensi = useMemo(
    () =>
      db.Absensi.filter(
        (a) => a.kelas_id === activeKelasId && isSameMonth(a.tanggal)
      ),
    [db.Absensi, activeKelasId]
  );

  const kehadiranBulanIni = useMemo(() => {
    if (monthAbsensi.length === 0) return 0;
    const h = monthAbsensi.filter((a) => a.status === 'H').length;
    return Math.round((h / monthAbsensi.length) * 100);
  }, [monthAbsensi]);

  const adminSummary = useMemo(() => {
    const readJson = <T,>(key: string, fallback: T): T => {
      const found = db.Pengaturan.find((p) => p.kunci === key);
      if (!found?.nilai) return fallback;
      return safeJsonParse<T>(found.nilai) ?? fallback;
    };

    const struktur = readJson<Record<string, string>>(`wk_struktur_${activeKelasId}`, {});
    const pengurusTerisi = Object.values(struktur).filter(
      (v) => typeof v === 'string' && v.trim().length > 0
    ).length;

    const piket = readJson<Record<string, string[]>>(`wk_piket_${activeKelasId}`, {});
    const hariPiketTerisi = Object.values(piket).filter(
      (list) => Array.isArray(list) && list.length > 0
    ).length;

    const inventaris = readJson<InventarisSummaryItem[]>(`wk_inventaris_${activeKelasId}`, []);
    const inventarisTotal = Array.isArray(inventaris) ? inventaris.length : 0;
    const inventarisRusak = Array.isArray(inventaris)
      ? inventaris.filter((i) => i.kondisi && i.kondisi !== 'Baik').length
      : 0;

    const kas = readJson<KasSummaryTx[]>(`wk_kas_${activeKelasId}`, []);
    const saldoKas = Array.isArray(kas)
      ? kas.reduce(
          (acc, tx) => acc + (tx.jenis === 'Keluar' ? -(Number(tx.nominal) || 0) : Number(tx.nominal) || 0),
          0
        )
      : 0;

    return { pengurusTerisi, hariPiketTerisi, inventarisTotal, inventarisRusak, saldoKas };
  }, [db.Pengaturan, activeKelasId]);

  const setHarianAbsensi = (siswaId: string, status: AttendanceStatus) => {
    const id = `abs_${absensiDate}_${activeKelasId}_Harian_${siswaId}`;
    const existing = db.Absensi.find((a) => a.id === id);
    const ts = nowISO();
    const rec: Absensi = {
      id,
      tanggal: absensiDate,
      kelas_id: activeKelasId,
      mata_pelajaran: 'Harian',
      siswa_id: siswaId,
      status,
      keterangan: existing?.keterangan || '',
      created_at: existing ? existing.created_at : ts,
      updated_at: ts,
    };
    saveRecord('Absensi', rec, true);
  };

  const saveRaporNote = (siswaId: string, catatan: string) => {
    const existing = db.CatatanRapor.find(
      (r) =>
        r.kelas_id === activeKelasId &&
        r.siswa_id === siswaId &&
        r.semester === settings.semester_aktif &&
        r.tahun_ajaran === settings.tahun_ajaran_aktif
    );
    const ts = nowISO();
    const rec: CatatanRapor = {
      id: existing ? existing.id : generateId(),
      kelas_id: activeKelasId,
      siswa_id: siswaId,
      semester: settings.semester_aktif,
      tahun_ajaran: settings.tahun_ajaran_aktif,
      catatan: cleanText(catatan, 1000),
      created_at: existing ? existing.created_at : ts,
      updated_at: ts,
    };
    saveRecord('CatatanRapor', rec, true);
  };

  const handleExport = (format: 'xlsx' | 'docx' | 'pdf') => {
    const rows = students.map((s, idx) => {
      const h = monthAbsensi.filter((a) => a.siswa_id === s.id && a.status === 'H').length;
      const sk = monthAbsensi.filter((a) => a.siswa_id === s.id && a.status === 'S').length;
      const i = monthAbsensi.filter((a) => a.siswa_id === s.id && a.status === 'I').length;
      const a = monthAbsensi.filter((a) => a.siswa_id === s.id && a.status === 'A').length;
      const note =
        db.CatatanRapor.find(
          (r) =>
            r.kelas_id === activeKelasId &&
            r.siswa_id === s.id &&
            r.semester === settings.semester_aktif
        )?.catatan || '-';
      return [idx + 1, s.nama, s.jenis_kelamin, s.nama_orang_tua || '-', h, sk, i, a, note];
    });
    const payload = {
      title: `Rekap Administrasi Wali Kelas ${activeKelasName}`,
      schoolName: profile?.nama_sekolah || 'Sekolah',
      teacherName: profile?.nama_lengkap || profile?.nama_panggilan || 'Wali Kelas',
      teacherNip: settings.nip_guru,
      principalName: settings.nama_ks,
      principalNip: settings.nip_ks,
      logoDataUrl: isSafeImageDataUrl(settings.logo_sekolah) ? settings.logo_sekolah : undefined,
      periodLabel: `Semester ${settings.semester_aktif} · TA ${settings.tahun_ajaran_aktif}`,
      headers: ['No', 'Nama Siswa', 'JK', 'Orang Tua', 'H', 'S', 'I', 'A', 'Catatan Rapor'],
      rows,
      filenameBase: `administrasi-wali-kelas-${activeKelasName.replace(/\s+/g, '-')}-${todayISO()}`,
      paperSize: 'A4' as const,
      orientation: 'landscape' as const,
    };
    if (format === 'xlsx') {
      exportToExcel(payload);
      toast('Rekap Wali Kelas (.xlsx) berhasil diunduh.');
    } else if (format === 'docx') {
      void exportToWord(payload).then(() =>
        toast('Rekap Wali Kelas (.docx) berhasil diunduh.')
      );
    } else {
      exportToPdf(payload);
      toast('Rekap Wali Kelas (.pdf) berhasil diunduh.');
    }
  };

  const tabs: { id: WaliKelasTab; label: string }[] = [
    { id: 'ringkasan', label: 'Ringkasan' },
    { id: 'siswa', label: 'Siswa & Ortu' },
    { id: 'struktur', label: 'Struktur Kelas' },
    { id: 'piket', label: 'Jadwal Piket' },
    { id: 'denah', label: 'Denah Duduk' },
    { id: 'absensi', label: 'Absensi' },
    { id: 'inventaris', label: 'Inventaris' },
    { id: 'kas', label: 'Kas Kelas' },
    { id: 'rapor', label: 'Catatan Rapor' },
    { id: 'pengumuman', label: 'Pengumuman' },
  ];

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Wali Kelas"
        subtitle={
          isNotWaliKelas
            ? 'Status saat ini: Bukan wali kelas (administrasi wali kelas tidak perlu diisi).'
            : activeKelas
              ? `Administrasi Kelas ${activeKelasName} · Semester ${settings.semester_aktif} · TA ${settings.tahun_ajaran_aktif}`
              : 'Kelola administrasi kelas: struktur, piket, denah duduk, inventaris, kas, dan rapor.'
        }
        action={
          activeKelas ? (
            <>
              <button
                type="button"
                onClick={() => handleExport('xlsx')}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('docx')}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Word</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('pdf')}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>PDF</span>
              </button>
            </>
          ) : undefined
        }
      />

      {isNotWaliKelas ? (
        <div className="surface-card rounded-2xl p-6 sm:p-7 space-y-4 max-w-xl">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
              <UserX className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Anda Bukan Wali Kelas
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                Administrasi wali kelas dilewati dan tidak akan dimunculkan di kartu Beranda. Jika sewaktu-waktu Anda ditugaskan menjadi wali kelas, aktifkan kembali di bawah ini.
              </p>
            </div>
          </div>
          <div className="pt-1">
            <button
              type="button"
              onClick={handleAktifkanWaliKelas}
              className="accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold min-h-[42px] cursor-pointer whitespace-nowrap"
            >
              <ClipboardList className="w-4 h-4" />
              <span>Saya Menjadi Wali Kelas</span>
            </button>
          </div>
        </div>
      ) : !activeKelas ? (
        <div className="surface-card rounded-2xl p-5 sm:p-6 space-y-6 max-w-2xl">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3.5">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl accent-soft-bg flex items-center justify-center shrink-0">
                <ClipboardList className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Tetapkan Satu Kelas Wali Anda
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Setiap guru wali kelas mengelola 1 kelas. Jika Anda tidak menjadi wali kelas, klik tombol di samping agar tidak perlu mengisi administrasi wali kelas.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSetBukanWaliKelas}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[42px] cursor-pointer whitespace-nowrap shrink-0"
            >
              <UserX className="w-4 h-4" />
              <span>Saya Bukan Wali Kelas</span>
            </button>
          </div>

          {availableKelas.length > 0 && (
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Pilih dari Data Siswa yang Sudah Ada
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {availableKelas.map((k) => {
                  const jml = countStudentsInKelas(k.id);
                  return (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => assignHomeroomKelas(k.id, k.nama_kelas)}
                      className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors flex items-center justify-between gap-2 min-h-[48px] cursor-pointer"
                    >
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Kelas {k.nama_kelas}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                        {jml} siswa
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <form
            onSubmit={handleCreateManualKelas}
            className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
          >
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Atau Tambah Kelas Secara Manual
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-1">
                <label className={labelCls}>Nama Kelas *</label>
                <input
                  type="text"
                  required
                  value={newKelasForm.nama_kelas}
                  onChange={(e) =>
                    setNewKelasForm({ ...newKelasForm, nama_kelas: e.target.value })
                  }
                  placeholder="Mis. VII-A"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Tingkat</label>
                <input
                  type="text"
                  value={newKelasForm.tingkat}
                  onChange={(e) =>
                    setNewKelasForm({ ...newKelasForm, tingkat: e.target.value })
                  }
                  placeholder="Mis. VII / 7"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Rombel</label>
                <input
                  type="text"
                  value={newKelasForm.rombel}
                  onChange={(e) =>
                    setNewKelasForm({ ...newKelasForm, rombel: e.target.value })
                  }
                  placeholder="Mis. A"
                  className={inputCls}
                />
              </div>
            </div>
            <button
              type="submit"
              className="accent-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold min-h-[42px] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Simpan & Jadikan Kelas Wali</span>
            </button>
          </form>
        </div>
      ) : (
        <>
          {/* Informasi 1 kelas wali aktif */}
          <div className="surface-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-sm">
              <div className="w-8 h-8 rounded-lg accent-soft-bg flex items-center justify-center shrink-0">
                <ClipboardList className="w-4 h-4" />
              </div>
              <div>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Kelas {activeKelas.nama_kelas}
                </span>
                <span className="ml-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {students.length} siswa aktif
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPickModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px] cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Ganti Kelas</span>
              </button>
              <button
                type="button"
                onClick={handleSetBukanWaliKelas}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px] cursor-pointer whitespace-nowrap"
              >
                <UserX className="w-3.5 h-3.5" />
                <span>Bukan Wali Kelas</span>
              </button>
            </div>
          </div>

          {/* Sub-tab scrollable */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer ${
                  tab === t.id
                    ? 'accent-btn'
                    : 'surface-card text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'ringkasan' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="surface-card rounded-2xl p-4 sm:p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Jumlah Siswa</div>
                  <div className="mt-1.5 text-2xl font-bold tabular-nums">{students.length}</div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    L: {genderCounts.l} · P: {genderCounts.p}
                  </div>
                </div>
                <div className="surface-card rounded-2xl p-4 sm:p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Kehadiran Bulan Ini</div>
                  <div className="mt-1.5 text-2xl font-bold tabular-nums">{kehadiranBulanIni}%</div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {monthAbsensi.length} catatan
                  </div>
                </div>
                <div className="surface-card rounded-2xl p-4 sm:p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Inventaris Kelas</div>
                  <div className="mt-1.5 text-2xl font-bold tabular-nums">
                    {adminSummary.inventarisTotal}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {adminSummary.inventarisRusak > 0
                      ? `${adminSummary.inventarisRusak} perlu perbaikan`
                      : 'Semua baik'}
                  </div>
                </div>
                <div className="surface-card rounded-2xl p-4 sm:p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Saldo Kas Kelas</div>
                  <div
                    className={`mt-1.5 text-xl sm:text-2xl font-bold tabular-nums ${
                      adminSummary.saldoKas < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    Rp {adminSummary.saldoKas.toLocaleString('id-ID')}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {adminSummary.pengurusTerisi} pengurus · {adminSummary.hariPiketTerisi}/6 hari piket
                  </div>
                </div>
              </div>

              {students.length === 0 && (
                <div className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Data siswa kelas {activeKelasName} masih kosong
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Unduh template Excel dan unggah data siswa beserta kontak orang tua secara massal.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('siswa')}
                    className="accent-btn inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold min-h-[42px] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>Template &amp; Upload Excel</span>
                  </button>
                </div>
              )}

              <div className="surface-card rounded-2xl p-5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                  Administrasi Kelas
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                  {(
                    [
                      { id: 'struktur', label: 'Struktur Kelas', desc: 'Pengurus kelas' },
                      { id: 'piket', label: 'Jadwal Piket', desc: 'Senin–Sabtu' },
                      { id: 'denah', label: 'Denah Duduk', desc: 'Atur posisi kursi' },
                      { id: 'inventaris', label: 'Inventaris', desc: 'Sarana & kondisi' },
                      { id: 'kas', label: 'Kas Kelas', desc: 'Masuk, keluar, saldo' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors min-h-[44px] cursor-pointer"
                    >
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.label}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {item.desc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'siswa' && (
            <div className="space-y-4">
              <StudentExcelBar
                mode="walikelas"
                activeKelasId={activeKelasId}
                activeKelasName={activeKelasName}
                onAddManual={() => {
                  setEditingStudent(null);
                  setStudentModalOpen(true);
                }}
              />

              <div className="surface-card rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                {students.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    Belum ada siswa aktif di kelas {activeKelasName}. Unduh template Excel di atas atau klik Tambah Manual.
                  </div>
                ) : (
                  students.map((s) => {
                    const waUrl = buildWhatsAppUrl(
                      s.no_hp_orang_tua,
                      `Assalamu'alaikum Bapak/Ibu ${s.nama_orang_tua || 'Wali'} dari ${s.nama} (Kelas ${activeKelasName}), `
                    );
                    const cleanTel = (s.no_hp_orang_tua || '').replace(/[^\d+]/g, '');
                    return (
                      <div
                        key={s.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {s.nama}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {s.jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan'} · Orang tua:{' '}
                            {s.nama_orang_tua || '-'}
                            {s.no_hp_orang_tua && ` · ${s.no_hp_orang_tua}`}
                          </div>
                          {s.alamat && (
                            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                              {s.alamat}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {waUrl ? (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-medium min-h-[40px]"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </a>
                          ) : (
                            <span className="text-xs text-slate-400 mr-1">No. WA belum ada</span>
                          )}
                          {cleanTel && (
                            <a
                              href={`tel:${cleanTel}`}
                              className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-200"
                              aria-label={`Telepon orang tua ${s.nama}`}
                            >
                              <Phone className="w-4 h-4" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingStudent(s);
                              setStudentModalOpen(true);
                            }}
                            className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                            aria-label={`Edit data ${s.nama}`}
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              askConfirm({
                                title: `Hapus siswa ${s.nama}?`,
                                message: 'Data siswa ini akan dihapus permanen dari daftar kelas.',
                                confirmLabel: 'Hapus',
                                destructive: true,
                                onConfirm: () => deleteRecord('Siswa', s.id),
                              })
                            }
                            className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 cursor-pointer"
                            aria-label={`Hapus ${s.nama}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {tab === 'struktur' && (
            <StrukturKelasPanel
              kelasId={activeKelasId}
              kelasName={activeKelasName}
              students={students}
            />
          )}

          {tab === 'piket' && (
            <JadwalPiketPanel
              kelasId={activeKelasId}
              kelasName={activeKelasName}
              students={students}
            />
          )}

          {tab === 'denah' && (
            <DenahDudukPanel
              kelasId={activeKelasId}
              kelasName={activeKelasName}
              students={students}
            />
          )}

          {tab === 'inventaris' && (
            <InventarisPanel
              kelasId={activeKelasId}
              kelasName={activeKelasName}
            />
          )}

          {tab === 'kas' && (
            <KasKelasPanel
              kelasId={activeKelasId}
              kelasName={activeKelasName}
            />
          )}

          {tab === 'absensi' && (
            <div className="space-y-4">
              <div className="max-w-xs">
                <label className={labelCls}>Tanggal Absensi Harian Kelas</label>
                <input
                  type="date"
                  value={absensiDate}
                  onChange={(e) => setAbsensiDate(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div className="surface-card rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                {students.map((s) => {
                  const rec = db.Absensi.find(
                    (a) =>
                      a.tanggal === absensiDate &&
                      a.kelas_id === activeKelasId &&
                      a.mata_pelajaran === 'Harian' &&
                      a.siswa_id === s.id
                  );
                  return (
                    <div
                      key={s.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <span className="text-sm font-medium">{s.nama}</span>
                      <div className="grid grid-cols-4 gap-1.5 sm:w-56">
                        {(['H', 'S', 'I', 'A'] as AttendanceStatus[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setHarianAbsensi(s.id, st)}
                            className={`min-h-[40px] rounded-xl border text-xs font-bold cursor-pointer ${
                              rec?.status === st
                                ? ATTENDANCE_META[st].btnActive
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'rapor' && (
            <div className="space-y-3">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Catatan wali kelas semester {settings.semester_aktif} · TA{' '}
                {settings.tahun_ajaran_aktif} (tersimpan otomatis saat selesai mengetik)
              </div>
              {students.map((s) => {
                const existing = db.CatatanRapor.find(
                  (r) =>
                    r.kelas_id === activeKelasId &&
                    r.siswa_id === s.id &&
                    r.semester === settings.semester_aktif &&
                    r.tahun_ajaran === settings.tahun_ajaran_aktif
                );
                return (
                  <div key={s.id} className="surface-card rounded-2xl p-4 space-y-2">
                    <div className="text-sm font-semibold">{s.nama}</div>
                    <textarea
                      rows={2}
                      defaultValue={existing?.catatan || ''}
                      onBlur={(e) => {
                        if (e.target.value !== (existing?.catatan || '')) {
                          saveRaporNote(s.id, e.target.value);
                          toast(`Catatan rapor ${s.nama} tersimpan.`);
                        }
                      }}
                      placeholder="Tulis catatan sikap, perkembangan, atau motivasi untuk rapor..."
                      className={inputCls}
                    />
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'pengumuman' && (
            <div className="surface-card rounded-2xl p-5 space-y-4">
              <div>
                <label className={labelCls}>Teks Pengumuman Kelas {activeKelasName}</label>
                <textarea
                  rows={6}
                  value={pengumumanText}
                  onChange={(e) =>
                    setPengumumanDrafts((prev) => ({
                      ...prev,
                      [activeKelasId]: e.target.value,
                    }))
                  }
                  className={inputCls}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(pengumumanText);
                    toast('Teks pengumuman berhasil disalin.');
                  }}
                  className="accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer"
                >
                  <Copy className="w-4 h-4" />
                  <span>Salin Teks</span>
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(pengumumanText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-medium min-h-[44px]"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Bagikan ke WhatsApp</span>
                </a>
              </div>
            </div>
          )}
        </>
      )}

      <StudentEditModal
        open={studentModalOpen}
        mode="walikelas"
        editing={editingStudent}
        defaultKelasId={activeKelasId}
        onClose={() => setStudentModalOpen(false)}
      />

      <Modal
        open={pickModalOpen}
        title="Pilih atau Tambah Kelas Wali"
        onClose={() => setPickModalOpen(false)}
      >
        <div className="space-y-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Menu Wali Kelas menampilkan 1 kelas yang Anda ampu. Pilih kelas lain dari Data Siswa atau tambahkan kelas baru secara manual.
          </p>

          {availableKelas.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Kelas dari Data Siswa
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto">
                {availableKelas.map((k) => {
                  const isCurrent = k.id === activeKelasId;
                  return (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => assignHomeroomKelas(k.id, k.nama_kelas)}
                      className={`text-left px-3.5 py-2.5 rounded-xl border text-sm flex items-center justify-between gap-2 min-h-[44px] cursor-pointer ${
                        isCurrent
                          ? 'accent-soft-bg accent-border font-semibold'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <span>Kelas {k.nama_kelas}</span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                        {countStudentsInKelas(k.id)} siswa
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <form
            onSubmit={handleCreateManualKelas}
            className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
          >
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Tambah Kelas Baru Secara Manual
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className={labelCls}>Nama Kelas *</label>
                <input
                  type="text"
                  required
                  value={newKelasForm.nama_kelas}
                  onChange={(e) =>
                    setNewKelasForm({ ...newKelasForm, nama_kelas: e.target.value })
                  }
                  placeholder="Mis. VII-A"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Tingkat</label>
                <input
                  type="text"
                  value={newKelasForm.tingkat}
                  onChange={(e) =>
                    setNewKelasForm({ ...newKelasForm, tingkat: e.target.value })
                  }
                  placeholder="Mis. VII"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Rombel</label>
                <input
                  type="text"
                  value={newKelasForm.rombel}
                  onChange={(e) =>
                    setNewKelasForm({ ...newKelasForm, rombel: e.target.value })
                  }
                  placeholder="Mis. A"
                  className={inputCls}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPickModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm min-h-[42px] cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="submit"
                className="accent-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Simpan Kelas</span>
              </button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
}
