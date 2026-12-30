import { useMemo, useState } from 'react';
import {
  Edit3,
  MessageCircle,
  Phone,
  Plus,
  Trash2,
  Trophy,
  UserX,
  Users,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  DAYS_OF_WEEK,
  type Ekstrakurikuler,
  type Siswa,
} from '../../types';
import { isSameMonth, nowISO, todayISO } from '../../utils/date';
import { buildWhatsAppUrl, cleanText, generateId, safeJsonParse } from '../../utils/security';
import {
  EkstraAbsensiPanel,
  EkstraExportButtons,
  EkstraJurnalPanel,
  EkstraPengurusPrestasiPanel,
  EkstraProgramPanel,
  EkstraSarprasKasPanel,
  EkstraSuratPanel,
  useEkstraExportMeta,
  type EkstraGradeEntry,
  type EkstraJurnalItem,
  type EkstraPrestasiItem,
  type EkstraProgramItem,
} from '../ekstra/EkstraAdminPanels';
import {
  EkstraNilaiPanel,
  computeEkstraStudentResult,
  loadEkstraNilaiConfig,
  loadEkstraNilaiSessions,
} from '../ekstra/EkstraNilaiPanel';
import { EmptyState, inputCls, labelCls, Modal, SectionHeader } from '../ui/FeedbackOverlays';
import { StudentEditModal, StudentExcelBar } from '../wali/StudentExcelTools';

type EkstraTab =
  | 'ringkasan'
  | 'peserta'
  | 'program'
  | 'jurnal'
  | 'absensi'
  | 'nilai'
  | 'pengurus'
  | 'sarpras'
  | 'surat';

function readSettingArray<T>(
  pengaturan: { kunci: string; nilai: string }[],
  key: string
): T[] {
  const found = pengaturan.find((p) => p.kunci === key);
  if (!found?.nilai) return [];
  const parsed = safeJsonParse<T[]>(found.nilai);
  return Array.isArray(parsed) ? parsed : [];
}

export function EkstraPage() {
  const { db, saveRecord, deleteRecord, setSetting, askConfirm, toast } = useStore();
  const exportMeta = useEkstraExportMeta();

  const [selectedId, setSelectedId] = useState<string>('');
  const [tab, setTab] = useState<EkstraTab>('ringkasan');
  const [absDate, setAbsDate] = useState(todayISO());

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Ekstrakurikuler | null>(null);
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Siswa | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerKelasFilter, setPickerKelasFilter] = useState('');
  const [pickerSelection, setPickerSelection] = useState<string[]>([]);

  const [form, setForm] = useState({
    nama_kegiatan: '',
    hari: 'Jumat',
    jam_mulai: '14:00',
    jam_selesai: '15:30',
    tempat: '',
    keterangan: '',
  });

  const isNotEkstra =
    db.Pengaturan.find((p) => p.kunci === 'ekstra_nonaktif')?.nilai === '1';

  const applyTidakMengajarEkstra = () => {
    setSetting('ekstra_nonaktif', '1');
    toast('Status diperbarui: tidak mengajar ekstrakurikuler.');
  };

  const handleSetTidakMengajarEkstra = () => {
    if (db.Ekstrakurikuler.length > 0) {
      askConfirm({
        title: 'Tandai tidak mengajar ekstra?',
        message:
          'Menu ekstrakurikuler akan dinonaktifkan dan tidak tampil di kartu Beranda. Data kegiatan tetap aman dan dapat diaktifkan kembali kapan saja.',
        confirmLabel: 'Ya, Tidak Mengajar Ekstra',
        onConfirm: applyTidakMengajarEkstra,
      });
      return;
    }
    applyTidakMengajarEkstra();
  };

  const handleAktifkanEkstra = () => {
    setSetting('ekstra_nonaktif', '0');
    toast('Menu Ekstrakurikuler diaktifkan kembali.');
  };

  const activeEkstra = useMemo(
    () =>
      !isNotEkstra
        ? db.Ekstrakurikuler.find((e) => e.id === selectedId) || db.Ekstrakurikuler[0] || null
        : null,
    [db.Ekstrakurikuler, selectedId, isNotEkstra]
  );

  const getKelasName = (kelasId: string) =>
    db.Kelas.find((k) => k.id === kelasId)?.nama_kelas || '-';

  const getParticipantIds = (ekstraId: string): string[] | null => {
    const found = db.Pengaturan.find((p) => p.kunci === `ekstra_siswa_${ekstraId}`);
    if (!found?.nilai) return null;
    const parsed = safeJsonParse<string[]>(found.nilai);
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : null;
  };

  const getParticipants = (ekstraId: string): Siswa[] => {
    const ids = getParticipantIds(ekstraId);
    if (!ids) return [];
    const set = new Set(ids);
    return [...db.Siswa]
      .filter((s) => s.status !== 'Nonaktif' && set.has(s.id))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  };

  const saveParticipantIds = (ekstraId: string, ids: string[]) => {
    const unique = Array.from(new Set(ids));
    setSetting(`ekstra_siswa_${ekstraId}`, JSON.stringify(unique));
  };

  const participants = useMemo(
    () => (activeEkstra ? getParticipants(activeEkstra.id) : []),
    [activeEkstra, db.Siswa, db.Pengaturan]
  );

  const genderCounts = useMemo(
    () => ({
      l: participants.filter((s) => s.jenis_kelamin === 'L').length,
      p: participants.filter((s) => s.jenis_kelamin === 'P').length,
    }),
    [participants]
  );

  const summaryStats = useMemo(() => {
    if (!activeEkstra) {
      return {
        programCount: 0,
        jurnalCount: 0,
        prestasiCount: 0,
        invCount: 0,
        saldoKas: 0,
        attendancePct: 0,
        monthAttendanceCount: 0,
      };
    }

    const programList = readSettingArray<EkstraProgramItem>(
      db.Pengaturan,
      `ekstra_program_${activeEkstra.id}`
    );
    const jurnalList = readSettingArray<EkstraJurnalItem>(
      db.Pengaturan,
      `ekstra_jurnal_${activeEkstra.id}`
    );
    const prestasiList = readSettingArray<EkstraPrestasiItem>(
      db.Pengaturan,
      `ekstra_prestasi_${activeEkstra.id}`
    );
    const invList = readSettingArray<{ id: string }>(
      db.Pengaturan,
      `ekstra_inventaris_${activeEkstra.id}`
    );
    const kasList = readSettingArray<{ jenis?: 'Masuk' | 'Keluar'; nominal?: number }>(
      db.Pengaturan,
      `ekstra_kas_${activeEkstra.id}`
    );

    const saldoKas = kasList.reduce(
      (acc, tx) =>
        acc + (tx.jenis === 'Keluar' ? -(Number(tx.nominal) || 0) : Number(tx.nominal) || 0),
      0
    );

    const monthAtt = db.AbsensiEkstra.filter(
      (a) => a.kegiatan_id === activeEkstra.id && isSameMonth(a.tanggal)
    );
    const attendancePct =
      monthAtt.length > 0
        ? Math.round((monthAtt.filter((a) => a.status === 'H').length / monthAtt.length) * 100)
        : 0;

    return {
      programCount: programList.length,
      jurnalCount: jurnalList.length,
      prestasiCount: prestasiList.length,
      invCount: invList.length,
      saldoKas,
      attendancePct,
      monthAttendanceCount: monthAtt.length,
    };
  }, [activeEkstra, db.Pengaturan, db.AbsensiEkstra]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      nama_kegiatan: '',
      hari: 'Jumat',
      jam_mulai: '14:00',
      jam_selesai: '15:30',
      tempat: '',
      keterangan: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: Ekstrakurikuler) => {
    setEditing(item);
    setForm({
      nama_kegiatan: item.nama_kegiatan,
      hari: item.hari,
      jam_mulai: item.jam_mulai,
      jam_selesai: item.jam_selesai,
      tempat: item.tempat,
      keterangan: item.keterangan,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleanText(form.nama_kegiatan)) {
      toast('Nama kegiatan wajib diisi.', 'error');
      return;
    }
    const ts = nowISO();
    const id = editing ? editing.id : generateId();
    const rec: Ekstrakurikuler = {
      id,
      nama_kegiatan: cleanText(form.nama_kegiatan, 120),
      hari: form.hari,
      jam_mulai: form.jam_mulai,
      jam_selesai: form.jam_selesai,
      tempat: cleanText(form.tempat, 100),
      keterangan: cleanText(form.keterangan, 500),
      created_at: editing ? editing.created_at : ts,
      updated_at: ts,
    };
    setSetting('ekstra_nonaktif', '0');
    saveRecord('Ekstrakurikuler', rec);
    setSelectedId(id);
    setModalOpen(false);
  };

  const openPicker = () => {
    if (!activeEkstra) return;
    setPickerSearch('');
    setPickerKelasFilter('');
    setPickerSelection(getParticipantIds(activeEkstra.id) || []);
    setPickerOpen(true);
  };

  const pickerFiltered = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return [...db.Siswa]
      .filter((s) => s.status !== 'Nonaktif')
      .filter((s) => (!pickerKelasFilter ? true : s.kelas_id === pickerKelasFilter))
      .filter((s) => (!q ? true : s.nama.toLowerCase().includes(q)))
      .sort((a, b) => {
        const kc = getKelasName(a.kelas_id).localeCompare(getKelasName(b.kelas_id), 'id');
        return kc !== 0 ? kc : a.nama.localeCompare(b.nama, 'id');
      });
  }, [db.Siswa, db.Kelas, pickerSearch, pickerKelasFilter]);

  const fullRecapPayload = useMemo(() => {
    if (!activeEkstra) return null;
    const nilaiFound = db.Pengaturan.find((p) => p.kunci === `ekstra_nilai_${activeEkstra.id}`);
    const nilaiMap = nilaiFound?.nilai
      ? safeJsonParse<Record<string, EkstraGradeEntry>>(nilaiFound.nilai) || {}
      : {};
    const nilaiConfig = loadEkstraNilaiConfig(db.Pengaturan, activeEkstra.id);
    const nilaiSessions = loadEkstraNilaiSessions(db.Pengaturan, activeEkstra.id);
    return {
      title: `Rekap Administrasi Ekstrakurikuler ${activeEkstra.nama_kegiatan}`,
      schoolName: exportMeta.schoolName,
      teacherName: exportMeta.teacherName,
      teacherNip: exportMeta.teacherNip,
      principalName: exportMeta.principalName,
      principalNip: exportMeta.principalNip,
      logoDataUrl: exportMeta.logoDataUrl,
      periodLabel: `Semester ${exportMeta.semester} · TA ${exportMeta.tahunAjaran}`,
      headers: [
        'No',
        'Nama Peserta',
        'JK',
        'Kelas',
        'Orang Tua',
        'Hadir',
        'Sakit',
        'Izin',
        'Alfa',
        'Nilai Akhir',
        'Predikat Rapor',
      ],
      rows: participants.map((s, idx) => {
        const res = computeEkstraStudentResult({
          siswa: s,
          ekstra: activeEkstra,
          absensiEkstra: db.AbsensiEkstra,
          config: nilaiConfig,
          sessionData: nilaiSessions,
          legacyEntry: nilaiMap[s.id],
        });
        return [
          idx + 1,
          s.nama,
          s.jenis_kelamin,
          getKelasName(s.kelas_id),
          s.nama_orang_tua || '-',
          res.h,
          res.s,
          res.i,
          res.a,
          res.nilaiAkhir !== null ? res.nilaiAkhir : '-',
          res.predikat || '-',
        ];
      }),
      filenameBase: `rekap-ekstra-${activeEkstra.nama_kegiatan.replace(/\s+/g, '-')}-${todayISO()}`,
      paperSize: 'A4' as const,
      orientation: 'landscape' as const,
    };
  }, [activeEkstra, participants, db.Pengaturan, db.AbsensiEkstra, exportMeta]);

  const tabs: { id: EkstraTab; label: string }[] = [
    { id: 'ringkasan', label: 'Ringkasan' },
    { id: 'peserta', label: 'Peserta & Excel' },
    { id: 'program', label: 'Program Kerja' },
    { id: 'jurnal', label: 'Jurnal Kegiatan' },
    { id: 'absensi', label: 'Absensi' },
    { id: 'nilai', label: 'Nilai Ekstra' },
    { id: 'pengurus', label: 'Pengurus & Prestasi' },
    { id: 'sarpras', label: 'Inventaris & Kas' },
    { id: 'surat', label: 'Surat & Pengumuman' },
  ];

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Ekstrakurikuler & Les"
        subtitle={
          isNotEkstra
            ? 'Status saat ini: Tidak mengajar ekstrakurikuler (administrasi ekstra tidak perlu diisi).'
            : 'Administrasi lengkap ekstrakurikuler: peserta, program kerja, jurnal, absensi, pengurus, nilai, prestasi, inventaris, kas, dan surat.'
        }
        action={
          isNotEkstra ? undefined : (
            <>
              <button
                type="button"
                onClick={handleSetTidakMengajarEkstra}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[42px] cursor-pointer whitespace-nowrap"
              >
                <UserX className="w-4 h-4" />
                <span>Tidak Mengajar Ekstra</span>
              </button>
              <button
                type="button"
                onClick={openAdd}
                className="accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Kegiatan</span>
              </button>
            </>
          )
        }
      />

      {isNotEkstra ? (
        <div className="surface-card rounded-2xl p-6 sm:p-7 space-y-4 max-w-xl">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
              <UserX className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Tidak Mengajar Ekstrakurikuler
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                Administrasi ekstrakurikuler dilewati dan tidak akan dimunculkan di kartu Beranda. Jika sewaktu-waktu membina kegiatan ekstra atau les, aktifkan kembali di bawah ini.
              </p>
            </div>
          </div>
          <div className="pt-1">
            <button
              type="button"
              onClick={handleAktifkanEkstra}
              className="accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold min-h-[42px] cursor-pointer whitespace-nowrap"
            >
              <Trophy className="w-4 h-4" />
              <span>Saya Mengajar Ekstra</span>
            </button>
          </div>
        </div>
      ) : db.Ekstrakurikuler.length === 0 ? (
        <div className="surface-card rounded-2xl p-6 sm:p-7 space-y-4 max-w-2xl">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3.5">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl accent-soft-bg flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Belum Ada Kegiatan Ekstrakurikuler
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Tambahkan kegiatan pramuka, olahraga, klub belajar, atau les. Jika Anda tidak membina ekstrakurikuler, klik tombol Tidak Mengajar Ekstra.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSetTidakMengajarEkstra}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[42px] cursor-pointer whitespace-nowrap shrink-0"
            >
              <UserX className="w-4 h-4" />
              <span>Tidak Mengajar Ekstra</span>
            </button>
          </div>
          <div>
            <button
              type="button"
              onClick={openAdd}
              className="accent-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Kegiatan</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Pemilih Kegiatan Ekstrakurikuler */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {db.Ekstrakurikuler.map((item) => {
              const count = getParticipants(item.id).length;
              const isSelected = activeEkstra?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 min-h-[42px] cursor-pointer transition-colors ${
                    isSelected
                      ? 'accent-btn'
                      : 'surface-card text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{item.nama_kegiatan}</span>
                  <span className={`ml-2 text-[11px] tabular-nums ${isSelected ? 'opacity-85' : 'text-slate-400'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {activeEkstra && (
            <>
              {/* Info bar kegiatan aktif */}
              <div className="surface-card rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl accent-soft-bg flex items-center justify-center shrink-0 mt-0.5">
                    <Trophy className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {activeEkstra.nama_kegiatan}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {activeEkstra.hari} · {activeEkstra.jam_mulai}–{activeEkstra.jam_selesai}
                      {activeEkstra.tempat && ` · ${activeEkstra.tempat}`}
                      {' · '}
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {participants.length} peserta
                      </span>
                    </div>
                    {activeEkstra.keterangan && (
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {activeEkstra.keterangan}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => openEdit(activeEkstra)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Info</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      askConfirm({
                        title: 'Hapus kegiatan?',
                        message: `Kegiatan "${activeEkstra.nama_kegiatan}" akan dihapus.`,
                        confirmLabel: 'Hapus',
                        destructive: true,
                        onConfirm: () => {
                          deleteRecord('Ekstrakurikuler', activeEkstra.id);
                          setSelectedId('');
                        },
                      })
                    }
                    className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 cursor-pointer"
                    aria-label="Hapus kegiatan"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Sub-tab Administrasi */}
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

              {/* Tab 1: Ringkasan */}
              {tab === 'ringkasan' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <div className="surface-card rounded-2xl p-4 sm:p-5">
                      <div className="text-xs text-slate-500 dark:text-slate-400">Peserta Aktif</div>
                      <div className="mt-1.5 text-2xl font-bold tabular-nums">
                        {participants.length}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        L: {genderCounts.l} · P: {genderCounts.p}
                      </div>
                    </div>
                    <div className="surface-card rounded-2xl p-4 sm:p-5">
                      <div className="text-xs text-slate-500 dark:text-slate-400">Program & Jurnal</div>
                      <div className="mt-1.5 text-2xl font-bold tabular-nums">
                        {summaryStats.jurnalCount}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        pertemuan · {summaryStats.programCount} program kerja
                      </div>
                    </div>
                    <div className="surface-card rounded-2xl p-4 sm:p-5">
                      <div className="text-xs text-slate-500 dark:text-slate-400">Kehadiran Bulan Ini</div>
                      <div className="mt-1.5 text-2xl font-bold tabular-nums">
                        {summaryStats.attendancePct}%
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {summaryStats.monthAttendanceCount} catatan absensi
                      </div>
                    </div>
                    <div className="surface-card rounded-2xl p-4 sm:p-5">
                      <div className="text-xs text-slate-500 dark:text-slate-400">Saldo Kas & Prestasi</div>
                      <div
                        className={`mt-1.5 text-xl sm:text-2xl font-bold tabular-nums ${
                          summaryStats.saldoKas < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        Rp {summaryStats.saldoKas.toLocaleString('id-ID')}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {summaryStats.prestasiCount} prestasi · {summaryStats.invCount} alat
                      </div>
                    </div>
                  </div>

                  {fullRecapPayload && (
                    <div className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Unduh Rekap Lengkap {activeEkstra.nama_kegiatan}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          Ekspor daftar peserta, rekap kehadiran, dan predikat rapor dengan kop sekolah.
                        </p>
                      </div>
                      <EkstraExportButtons
                        payload={fullRecapPayload}
                        label={`Rekap ${activeEkstra.nama_kegiatan}`}
                      />
                    </div>
                  )}

                  <div className="surface-card rounded-2xl p-5">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                      Administrasi Ekstrakurikuler
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                      {(
                        [
                          { id: 'peserta', label: 'Peserta & Excel', desc: 'Upload massal & kontak' },
                          { id: 'program', label: 'Program Kerja', desc: 'Rencana semester' },
                          { id: 'jurnal', label: 'Jurnal Kegiatan', desc: 'Materi tiap pertemuan' },
                          { id: 'absensi', label: 'Absensi & Rekap', desc: 'Daftar hadir peserta' },
                          { id: 'nilai', label: 'Nilai Ekstra', desc: 'Bobot, predikat & deskripsi' },
                          { id: 'pengurus', label: 'Pengurus & Prestasi', desc: 'Struktur & catatan juara' },
                          { id: 'sarpras', label: 'Inventaris & Kas', desc: 'Alat & keuangan ekstra' },
                          { id: 'surat', label: 'Surat & Pengumuman', desc: 'Undangan & pemberitahuan' },
                        ] as const
                      ).map((card) => (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => setTab(card.id)}
                          className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors min-h-[44px] cursor-pointer"
                        >
                          <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {card.label}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {card.desc}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: Peserta & Upload Massal Excel */}
              {tab === 'peserta' && (
                <div className="space-y-4">
                  <StudentExcelBar
                    mode="ekstra"
                    activeKelasId={db.Kelas[0]?.id || ''}
                    activeKelasName={activeEkstra.nama_kegiatan}
                    onAddManual={() => {
                      setEditingStudent(null);
                      setStudentModalOpen(true);
                    }}
                    onImportedIds={(ids) => {
                      const existing = getParticipantIds(activeEkstra.id) || [];
                      saveParticipantIds(activeEkstra.id, [...existing, ...ids]);
                    }}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                      Daftar peserta aktif ({participants.length})
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <EkstraExportButtons
                        label="Daftar Peserta"
                        payload={{
                          title: `Daftar Peserta Ekstrakurikuler ${activeEkstra.nama_kegiatan}`,
                          schoolName: exportMeta.schoolName,
                          teacherName: exportMeta.teacherName,
                          teacherNip: exportMeta.teacherNip,
                          principalName: exportMeta.principalName,
                          principalNip: exportMeta.principalNip,
                          logoDataUrl: exportMeta.logoDataUrl,
                          periodLabel: `Semester ${exportMeta.semester} · TA ${exportMeta.tahunAjaran}`,
                          headers: ['No', 'Nama Siswa', 'JK', 'Kelas', 'Orang Tua / Wali', 'No. HP'],
                          rows: participants.map((s, idx) => [
                            idx + 1,
                            s.nama,
                            s.jenis_kelamin,
                            getKelasName(s.kelas_id),
                            s.nama_orang_tua || '-',
                            s.no_hp_orang_tua || '-',
                          ]),
                          filenameBase: `peserta-ekstra-${activeEkstra.nama_kegiatan.replace(/\s+/g, '-')}`,
                        }}
                      />
                      <button
                        type="button"
                        onClick={openPicker}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px] cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Pilih dari Siswa yang Ada</span>
                      </button>
                    </div>
                  </div>

                  <div className="surface-card rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                    {participants.length === 0 ? (
                      <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                        Belum ada peserta terdaftar. Unduh template Excel di atas, unggah daftar
                        siswa, atau pilih dari data siswa yang sudah ada.
                      </div>
                    ) : (
                      participants.map((s) => {
                        const waUrl = buildWhatsAppUrl(
                          s.no_hp_orang_tua,
                          `Assalamu'alaikum Bapak/Ibu ${s.nama_orang_tua || 'Wali'} dari ${s.nama} (Peserta ${activeEkstra.nama_kegiatan}), `
                        );
                        const cleanTel = (s.no_hp_orang_tua || '').replace(/[^\d+]/g, '');
                        return (
                          <div
                            key={s.id}
                            className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {s.nama}
                                <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                                  {getKelasName(s.kelas_id)}
                                </span>
                              </div>
                              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                {s.jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan'} · Orang tua:{' '}
                                {s.nama_orang_tua || '-'}
                                {s.no_hp_orang_tua && ` · ${s.no_hp_orang_tua}`}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              {waUrl && (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-medium min-h-[38px]"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>WhatsApp</span>
                                </a>
                              )}
                              {cleanTel && (
                                <a
                                  href={`tel:${cleanTel}`}
                                  className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-200"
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
                                className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                                aria-label={`Edit ${s.nama}`}
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const existing = getParticipantIds(activeEkstra.id) || [];
                                  saveParticipantIds(
                                    activeEkstra.id,
                                    existing.filter((id) => id !== s.id)
                                  );
                                  toast(
                                    `${s.nama} dikeluarkan dari ${activeEkstra.nama_kegiatan}.`
                                  );
                                }}
                                className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 cursor-pointer"
                                aria-label={`Keluarkan ${s.nama}`}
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

              {/* Tab 3: Program Kerja */}
              {tab === 'program' && <EkstraProgramPanel ekstra={activeEkstra} />}

              {/* Tab 4: Jurnal Kegiatan */}
              {tab === 'jurnal' && (
                <EkstraJurnalPanel
                  ekstra={activeEkstra}
                  onOpenAbsensiDate={(dateIso) => {
                    setAbsDate(dateIso);
                    setTab('absensi');
                  }}
                />
              )}

              {/* Tab 5: Absensi & Rekap Kehadiran */}
              {tab === 'absensi' && (
                <EkstraAbsensiPanel
                  ekstra={activeEkstra}
                  participants={participants}
                  absDate={absDate}
                  onChangeDate={setAbsDate}
                  onOpenPeserta={() => setTab('peserta')}
                />
              )}

              {/* Tab 6: Nilai Ekstra (Bobot, Skala Predikat & Template Deskripsi) */}
              {tab === 'nilai' && (
                <EkstraNilaiPanel ekstra={activeEkstra} participants={participants} />
              )}

              {/* Tab 7: Struktur Pengurus & Prestasi */}
              {tab === 'pengurus' && (
                <EkstraPengurusPrestasiPanel
                  ekstra={activeEkstra}
                  participants={participants}
                />
              )}

              {/* Tab 7: Inventaris & Kas */}
              {tab === 'sarpras' && <EkstraSarprasKasPanel ekstra={activeEkstra} />}

              {/* Tab 8: Surat Izin & Pengumuman */}
              {tab === 'surat' && <EkstraSuratPanel ekstra={activeEkstra} />}
            </>
          )}
        </>
      )}

      {/* Modal Tambah / Edit Kegiatan */}
      <Modal
        open={modalOpen}
        title={editing ? 'Edit Kegiatan' : 'Tambah Kegiatan'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className={labelCls}>Nama Kegiatan *</label>
            <input
              type="text"
              required
              value={form.nama_kegiatan}
              onChange={(e) => setForm({ ...form, nama_kegiatan: e.target.value })}
              placeholder="Mis. Pramuka / Futsal / PMR / English Club"
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Hari</label>
              <select
                value={form.hari}
                onChange={(e) => setForm({ ...form, hari: e.target.value })}
                className={inputCls}
              >
                {DAYS_OF_WEEK.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Mulai</label>
              <input
                type="time"
                value={form.jam_mulai}
                onChange={(e) => setForm({ ...form, jam_mulai: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Selesai</label>
              <input
                type="time"
                value={form.jam_selesai}
                onChange={(e) => setForm({ ...form, jam_selesai: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>Tempat</label>
            <input
              type="text"
              value={form.tempat}
              onChange={(e) => setForm({ ...form, tempat: e.target.value })}
              placeholder="Mis. Lapangan Utama / Lab IPA"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Keterangan Umum</label>
            <textarea
              rows={3}
              value={form.keterangan}
              onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm min-h-[44px] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer"
            >
              Simpan
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Tambah / Edit Peserta Manual */}
      <StudentEditModal
        open={studentModalOpen}
        mode="ekstra"
        editing={editingStudent}
        defaultKelasId={db.Kelas[0]?.id || ''}
        onClose={() => setStudentModalOpen(false)}
        onSaved={(saved) => {
          if (!activeEkstra) return;
          const existing = getParticipantIds(activeEkstra.id) || [];
          saveParticipantIds(activeEkstra.id, [...existing, saved.id]);
        }}
      />

      {/* Modal Pilih Siswa yang Sudah Ada (Lintas Kelas) */}
      <Modal
        open={pickerOpen}
        title="Pilih Peserta dari Data Siswa"
        onClose={() => setPickerOpen(false)}
        maxWidth="max-w-xl"
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={pickerSearch}
              onChange={(e) => setPickerSearch(e.target.value)}
              placeholder="Cari nama siswa..."
              className={inputCls}
            />
            <select
              value={pickerKelasFilter}
              onChange={(e) => setPickerKelasFilter(e.target.value)}
              className={inputCls}
            >
              <option value="">Semua Kelas</option>
              {db.Kelas.map((k) => (
                <option key={k.id} value={k.id}>
                  Kelas {k.nama_kelas}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">{pickerSelection.length} siswa dipilih</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setPickerSelection((prev) =>
                    Array.from(new Set([...prev, ...pickerFiltered.map((s) => s.id)]))
                  )
                }
                className="accent-text font-medium hover:underline cursor-pointer"
              >
                Pilih yang tampil
              </button>
              <button
                type="button"
                onClick={() => setPickerSelection([])}
                className="text-slate-500 hover:underline cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
            {pickerFiltered.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                Tidak ada siswa yang sesuai filter.
              </div>
            ) : (
              pickerFiltered.map((s) => {
                const checked = pickerSelection.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setPickerSelection((prev) =>
                            e.target.checked
                              ? [...prev, s.id]
                              : prev.filter((id) => id !== s.id)
                          )
                        }
                        className="rounded border-slate-300"
                      />
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {s.nama}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                      {getKelasName(s.kelas_id)}
                    </span>
                  </label>
                );
              })
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setPickerOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm min-h-[42px] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => {
                if (!activeEkstra) return;
                saveParticipantIds(activeEkstra.id, pickerSelection);
                setPickerOpen(false);
                toast(`${pickerSelection.length} peserta disimpan.`);
              }}
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer"
            >
              Simpan Peserta
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
