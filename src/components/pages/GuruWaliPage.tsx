import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCheck,
  CheckCircle2,
  Download,
  Edit3,
  Home,
  MessageCircle,
  Phone,
  Plus,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  ATTENDANCE_META,
  type Absensi,
  type AttendanceStatus,
  type CatatanRapor,
  type CatatanWali,
  type CatatanWaliKategori,
  type KunjunganJenis,
  type KunjunganOrangTua,
  type Siswa,
  type WaliKelas,
} from '../../types';
import { exportToExcel, exportToPdf, exportToWord } from '../../utils/exportDocs';
import { formatDateId, isSameMonth, nowISO, todayISO } from '../../utils/date';
import { buildWhatsAppUrl, cleanText, generateId, isSafeImageDataUrl, safeJsonParse } from '../../utils/security';
import {
  GuruWaliExportButtons,
  GuruWaliJurnalPanel,
  GuruWaliProfilPanel,
  GuruWaliProgramPanel,
  GuruWaliSuratPanel,
  useGuruWaliExportMeta,
  type GuruWaliJurnalItem,
  type GuruWaliProgramItem,
} from '../wali/GuruWaliAdminPanels';
import { EmptyState, inputCls, labelCls, Modal, SectionHeader } from '../ui/FeedbackOverlays';
import { StudentEditModal, StudentExcelBar } from '../wali/StudentExcelTools';

type WaliTab =
  | 'dashboard'
  | 'siswa'
  | 'program'
  | 'profil'
  | 'jurnal'
  | 'absensi'
  | 'catatan'
  | 'kunjungan'
  | 'perhatian'
  | 'rapor'
  | 'pengumuman';

const KATEGORI_LIST: CatatanWaliKategori[] = [
  'Perkembangan',
  'Perilaku',
  'Prestasi',
  'Pelanggaran',
  'Kesehatan',
  'Keluarga',
  'Lainnya',
];

const KUNJUNGAN_JENIS: KunjunganJenis[] = [
  'Home visit',
  'Pertemuan di sekolah',
  'Telepon',
  'WhatsApp',
];

export function GuruWaliPage() {
  const { db, profile, settings, saveRecord, deleteRecord, setSetting, askConfirm, toast } =
    useStore();
  const exportMeta = useGuruWaliExportMeta();
  const [tab, setTab] = useState<WaliTab>('dashboard');

  const isNotGuruWali =
    db.Pengaturan.find((p) => p.kunci === 'guruwali_nonaktif')?.nilai === '1';

  const [selectedWaliId, setSelectedWaliId] = useState<string>(db.WaliKelas[0]?.id || '');
  const activeWali = !isNotGuruWali
    ? db.WaliKelas.find((w) => w.id === selectedWaliId) || db.WaliKelas[0] || null
    : null;
  const activeKelasId = activeWali?.kelas_id || '';
  const activeKelasName =
    db.Kelas.find((k) => k.id === activeKelasId)?.nama_kelas || 'Belum dipilih';

  // Modals
  const [addWaliOpen, setAddWaliOpen] = useState(false);
  const [waliForm, setWaliForm] = useState({
    kelas_id: db.Kelas[0]?.id || '',
    new_kelas_name: '',
    tahun_ajaran: settings.tahun_ajaran_aktif,
    keterangan: '',
  });

  const [catatanOpen, setCatatanOpen] = useState(false);
  const [catatanForm, setCatatanForm] = useState({
    tanggal: todayISO(),
    siswa_id: '',
    kategori: 'Perkembangan' as CatatanWaliKategori,
    catatan: '',
    tindak_lanjut: '',
  });

  const [kunjunganOpen, setKunjunganOpen] = useState(false);
  const [kunjunganForm, setKunjunganForm] = useState({
    tanggal: todayISO(),
    siswa_id: '',
    jenis: 'WhatsApp' as KunjunganJenis,
    hasil: '',
    tindak_lanjut: '',
  });

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerKelasFilter, setPickerKelasFilter] = useState('');
  const [pickerSelection, setPickerSelection] = useState<string[]>([]);
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Siswa | null>(null);

  const [absensiDate, setAbsensiDate] = useState(todayISO());

  const applyBukanGuruWali = () => {
    setSetting('guruwali_nonaktif', '1');
    toast('Status diperbarui: Anda bukan guru wali.');
  };

  const handleSetBukanGuruWali = () => {
    if (db.WaliKelas.length > 0) {
      askConfirm({
        title: 'Tandai bukan guru wali?',
        message:
          'Administrasi Guru Wali akan dinonaktifkan dan tidak tampil di kartu Beranda. Data siswa tetap aman dan dapat diaktifkan lagi kapan saja.',
        confirmLabel: 'Ya, Bukan Guru Wali',
        onConfirm: applyBukanGuruWali,
      });
      return;
    }
    applyBukanGuruWali();
  };

  const handleAktifkanGuruWali = () => {
    setSetting('guruwali_nonaktif', '0');
    toast('Menu Guru Wali diaktifkan kembali.');
  };

  const getKelasName = (kelasId: string) =>
    db.Kelas.find((k) => k.id === kelasId)?.nama_kelas || 'Kelas';

  const getStudentKelasId = (siswaId: string) =>
    db.Siswa.find((s) => s.id === siswaId)?.kelas_id || activeKelasId;

  // Daftar ID siswa binaan kustom (mendukung lintas kelas, tersimpan di Pengaturan)
  const customStudentIds = useMemo(() => {
    if (!activeWali) return null;
    const found = db.Pengaturan.find((p) => p.kunci === `gw_siswa_${activeWali.id}`);
    if (!found?.nilai) return null;
    const parsed = safeJsonParse<string[]>(found.nilai);
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : null;
  }, [db.Pengaturan, activeWali]);

  const isCrossClassMode = customStudentIds !== null;

  const students = useMemo(() => {
    const activeAll = db.Siswa.filter((s) => s.status !== 'Nonaktif');
    const filtered =
      customStudentIds !== null
        ? activeAll.filter((s) => customStudentIds.includes(s.id))
        : activeAll.filter((s) => s.kelas_id === activeKelasId);
    return [...filtered].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [db.Siswa, activeKelasId, customStudentIds]);

  const studentIdSet = useMemo(() => new Set(students.map((s) => s.id)), [students]);

  const studentGenderCounts = useMemo(() => {
    const l = students.filter((s) => s.jenis_kelamin === 'L').length;
    const p = students.filter((s) => s.jenis_kelamin === 'P').length;
    return { l, p };
  }, [students]);

  const distinctClassCount = useMemo(
    () => new Set(students.map((s) => s.kelas_id)).size,
    [students]
  );

  const monthAbsensi = useMemo(
    () =>
      db.Absensi.filter(
        (a) =>
          isSameMonth(a.tanggal) &&
          (isCrossClassMode ? studentIdSet.has(a.siswa_id) : a.kelas_id === activeKelasId)
      ),
    [db.Absensi, activeKelasId, isCrossClassMode, studentIdSet]
  );

  const kehadiranBulanIni = useMemo(() => {
    if (monthAbsensi.length === 0) return 0;
    const h = monthAbsensi.filter((a) => a.status === 'H').length;
    return Math.round((h / monthAbsensi.length) * 100);
  }, [monthAbsensi]);

  const classCatatan = useMemo(
    () =>
      [...db.CatatanWali]
        .filter((c) =>
          isCrossClassMode ? studentIdSet.has(c.siswa_id) : c.kelas_id === activeKelasId
        )
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
    [db.CatatanWali, activeKelasId, isCrossClassMode, studentIdSet]
  );

  const openCatatanCount = classCatatan.filter(
    (c) => c.status_tindak_lanjut !== 'Selesai'
  ).length;

  const classKunjungan = useMemo(
    () =>
      [...db.KunjunganOrangTua]
        .filter((k) =>
          isCrossClassMode ? studentIdSet.has(k.siswa_id) : k.kelas_id === activeKelasId
        )
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
    [db.KunjunganOrangTua, activeKelasId, isCrossClassMode, studentIdSet]
  );

  // Siswa perlu perhatian (alpa >= 2 atau punya catatan pelanggaran atau tindak lanjut belum selesai)
  const attentionList = useMemo(() => {
    return students
      .map((s) => {
        const alpaCount = monthAbsensi.filter(
          (a) => a.siswa_id === s.id && a.status === 'A'
        ).length;
        const pelanggaran = classCatatan.filter(
          (c) => c.siswa_id === s.id && c.kategori === 'Pelanggaran'
        ).length;
        const pendingFollowup = classCatatan.filter(
          (c) => c.siswa_id === s.id && c.status_tindak_lanjut !== 'Selesai'
        ).length;
        const score = alpaCount * 2 + pelanggaran * 2 + pendingFollowup;
        return { siswa: s, alpaCount, pelanggaran, pendingFollowup, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);
  }, [students, monthAbsensi, classCatatan]);

  const getSiswaName = (siswaId: string) =>
    db.Siswa.find((s) => s.id === siswaId)?.nama || 'Siswa';

  const handleAddWali = (e: React.FormEvent) => {
    e.preventDefault();
    const ts = nowISO();
    let targetKelasId = waliForm.kelas_id;
    const customName = cleanText(waliForm.new_kelas_name, 40);
    if (!targetKelasId && customName) {
      const existingKelas = db.Kelas.find(
        (k) => k.nama_kelas.trim().toLowerCase() === customName.toLowerCase()
      );
      if (existingKelas) {
        targetKelasId = existingKelas.id;
      } else {
        targetKelasId = generateId();
        saveRecord(
          'Kelas',
          {
            id: targetKelasId,
            nama_kelas: customName,
            tingkat: '',
            rombel: '',
            tahun_ajaran: cleanText(waliForm.tahun_ajaran, 30) || settings.tahun_ajaran_aktif,
            keterangan: 'Kelompok Guru Wali',
            created_at: ts,
            updated_at: ts,
          },
          true
        );
      }
    }
    if (!targetKelasId) {
      toast('Pilih atau ketik nama kelas/kelompok yang dibina.', 'error');
      return;
    }
    const rec: WaliKelas = {
      id: generateId(),
      kelas_id: targetKelasId,
      tahun_ajaran: cleanText(waliForm.tahun_ajaran, 30) || settings.tahun_ajaran_aktif,
      nama_wali: profile?.nama_lengkap || profile?.nama_panggilan || 'Wali Kelas',
      keterangan: cleanText(waliForm.keterangan, 200),
      created_at: ts,
      updated_at: ts,
    };
    setSetting('guruwali_nonaktif', '0');
    saveRecord('WaliKelas', rec);
    setSelectedWaliId(rec.id);
    setWaliForm({
      kelas_id: targetKelasId,
      new_kelas_name: '',
      tahun_ajaran: settings.tahun_ajaran_aktif,
      keterangan: '',
    });
    setAddWaliOpen(false);
  };

  const openStudentPicker = () => {
    if (!activeWali) return;
    setPickerSearch('');
    setPickerKelasFilter('');
    setPickerSelection(
      customStudentIds !== null
        ? [...customStudentIds]
        : students.map((s) => s.id)
    );
    setPickerOpen(true);
  };

  const saveStudentPicker = () => {
    if (!activeWali) return;
    setSetting(`gw_siswa_${activeWali.id}`, JSON.stringify(pickerSelection));
    setPickerOpen(false);
    toast(`Daftar ${pickerSelection.length} siswa binaan disimpan.`);
  };

  const resetPickerToDefaultClass = () => {
    if (!activeWali) return;
    deleteRecord('Pengaturan', `gw_siswa_${activeWali.id}`, true);
    setPickerOpen(false);
    toast(`Kembali menggunakan siswa kelas ${activeKelasName}.`);
  };

  const pickerFilteredStudents = useMemo(() => {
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

  const handleSaveCatatan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!catatanForm.siswa_id || !cleanText(catatanForm.catatan)) {
      toast('Pilih siswa dan isi catatan.', 'error');
      return;
    }
    const ts = nowISO();
    const rec: CatatanWali = {
      id: generateId(),
      tanggal: catatanForm.tanggal,
      kelas_id: getStudentKelasId(catatanForm.siswa_id),
      siswa_id: catatanForm.siswa_id,
      kategori: catatanForm.kategori,
      catatan: cleanText(catatanForm.catatan, 1000),
      tindak_lanjut: cleanText(catatanForm.tindak_lanjut, 500),
      status_tindak_lanjut: 'Belum',
      created_at: ts,
      updated_at: ts,
    };
    saveRecord('CatatanWali', rec);
    setCatatanOpen(false);
    setCatatanForm({
      tanggal: todayISO(),
      siswa_id: students[0]?.id || '',
      kategori: 'Perkembangan',
      catatan: '',
      tindak_lanjut: '',
    });
  };

  const handleSaveKunjungan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kunjunganForm.siswa_id || !cleanText(kunjunganForm.hasil)) {
      toast('Pilih siswa dan isi hasil komunikasi.', 'error');
      return;
    }
    const ts = nowISO();
    const rec: KunjunganOrangTua = {
      id: generateId(),
      tanggal: kunjunganForm.tanggal,
      kelas_id: getStudentKelasId(kunjunganForm.siswa_id),
      siswa_id: kunjunganForm.siswa_id,
      jenis: kunjunganForm.jenis,
      hasil: cleanText(kunjunganForm.hasil, 1000),
      tindak_lanjut: cleanText(kunjunganForm.tindak_lanjut, 500),
      created_at: ts,
      updated_at: ts,
    };
    saveRecord('KunjunganOrangTua', rec);
    setKunjunganOpen(false);
    setKunjunganForm({
      tanggal: todayISO(),
      siswa_id: students[0]?.id || '',
      jenis: 'WhatsApp',
      hasil: '',
      tindak_lanjut: '',
    });
  };

  const setWaliAbsensi = (siswaId: string, status: AttendanceStatus) => {
    const kId = getStudentKelasId(siswaId);
    const id = `abs_${absensiDate}_${kId}_Harian_${siswaId}`;
    const existing = db.Absensi.find((a) => a.id === id);
    const ts = nowISO();
    const rec: Absensi = {
      id,
      tanggal: absensiDate,
      kelas_id: kId,
      mata_pelajaran: 'Harian',
      siswa_id: siswaId,
      status,
      keterangan: existing?.keterangan || '',
      created_at: existing ? existing.created_at : ts,
      updated_at: ts,
    };
    saveRecord('Absensi', rec, true);
  };

  const markAllWaliHadir = () => {
    if (students.length === 0) return;
    for (const s of students) {
      setWaliAbsensi(s.id, 'H');
    }
    toast(`${students.length} siswa binaan ditandai Hadir pada ${formatDateId(absensiDate)}.`);
  };

  const extraAdminCounts = useMemo(() => {
    if (!activeWali) return { programCount: 0, jurnalCount: 0 };
    const progFound = db.Pengaturan.find((p) => p.kunci === `gw_program_${activeWali.id}`);
    const jrnFound = db.Pengaturan.find((p) => p.kunci === `gw_jurnal_${activeWali.id}`);
    const prog = progFound?.nilai ? safeJsonParse<GuruWaliProgramItem[]>(progFound.nilai) : [];
    const jrn = jrnFound?.nilai ? safeJsonParse<GuruWaliJurnalItem[]>(jrnFound.nilai) : [];
    return {
      programCount: Array.isArray(prog) ? prog.length : 0,
      jurnalCount: Array.isArray(jrn) ? jrn.length : 0,
    };
  }, [activeWali, db.Pengaturan]);

  const saveRaporNote = (siswaId: string, catatan: string) => {
    const kId = getStudentKelasId(siswaId);
    const existing = db.CatatanRapor.find(
      (r) =>
        r.kelas_id === kId &&
        r.siswa_id === siswaId &&
        r.semester === settings.semester_aktif &&
        r.tahun_ajaran === settings.tahun_ajaran_aktif
    );
    const ts = nowISO();
    const rec: CatatanRapor = {
      id: existing ? existing.id : generateId(),
      kelas_id: kId,
      siswa_id: siswaId,
      semester: settings.semester_aktif,
      tahun_ajaran: settings.tahun_ajaran_aktif,
      catatan: cleanText(catatan, 1000),
      created_at: existing ? existing.created_at : ts,
      updated_at: ts,
    };
    saveRecord('CatatanRapor', rec, true);
  };

  const handleExportWali = (format: 'xlsx' | 'docx' | 'pdf') => {
    const rows = students.map((s, idx) => {
      const h = monthAbsensi.filter((a) => a.siswa_id === s.id && a.status === 'H').length;
      const sk = monthAbsensi.filter((a) => a.siswa_id === s.id && a.status === 'S').length;
      const i = monthAbsensi.filter((a) => a.siswa_id === s.id && a.status === 'I').length;
      const a = monthAbsensi.filter((a) => a.siswa_id === s.id && a.status === 'A').length;
      const note =
        db.CatatanRapor.find(
          (r) =>
            r.kelas_id === s.kelas_id &&
            r.siswa_id === s.id &&
            r.semester === settings.semester_aktif
        )?.catatan || '-';
      return [
        idx + 1,
        s.nama,
        getKelasName(s.kelas_id),
        s.jenis_kelamin,
        s.nama_orang_tua || '-',
        h,
        sk,
        i,
        a,
        note,
      ];
    });
    const groupLabel = isCrossClassMode
      ? `Lintas Kelas (${distinctClassCount} kelas)`
      : `Kelas ${activeKelasName}`;
    const payload = {
      title: `Rekap Guru Wali — ${groupLabel}`,
      schoolName: profile?.nama_sekolah || 'Sekolah',
      teacherName: profile?.nama_lengkap || 'Guru Wali',
      teacherNip: settings.nip_guru,
      principalName: settings.nama_ks,
      principalNip: settings.nip_ks,
      logoDataUrl: isSafeImageDataUrl(settings.logo_sekolah) ? settings.logo_sekolah : undefined,
      periodLabel: `Semester ${settings.semester_aktif} · TA ${settings.tahun_ajaran_aktif}`,
      headers: ['No', 'Nama Siswa', 'Kelas', 'JK', 'Orang Tua', 'H', 'S', 'I', 'A', 'Catatan Rapor'],
      rows,
      filenameBase: `rekap-guru-wali-${(isCrossClassMode ? 'lintas-kelas' : activeKelasName).replace(/\s+/g, '-')}-${todayISO()}`,
      paperSize: 'A4' as const,
      orientation: 'landscape' as const,
    };
    if (format === 'xlsx') {
      exportToExcel(payload);
      toast('Rekap Guru Wali (.xlsx) berhasil diunduh.');
    } else if (format === 'docx') {
      void exportToWord(payload).then(() =>
        toast('Rekap Guru Wali (.docx) berhasil diunduh.')
      );
    } else {
      exportToPdf(payload);
      toast('Rekap Guru Wali (.pdf) berhasil diunduh.');
    }
  };

  const groupDisplayLabel = isCrossClassMode
    ? `Lintas Kelas (${distinctClassCount} kelas)`
    : `Kelas ${activeKelasName}`;

  const tabs: { id: WaliTab; label: string }[] = [
    { id: 'dashboard', label: 'Ringkasan' },
    { id: 'siswa', label: 'Siswa & Ortu' },
    { id: 'program', label: 'Program Kerja' },
    { id: 'profil', label: 'Profil & Bakat' },
    { id: 'jurnal', label: 'Jurnal Bimbingan' },
    { id: 'absensi', label: 'Absensi' },
    { id: 'catatan', label: 'Catatan' },
    { id: 'kunjungan', label: 'Home Visit' },
    { id: 'perhatian', label: 'Perlu Perhatian' },
    { id: 'rapor', label: 'Catatan Rapor' },
    { id: 'pengumuman', label: 'Surat & Pengumuman' },
  ];

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Guru Wali"
        subtitle={
          isNotGuruWali
            ? 'Status saat ini: Bukan guru wali (administrasi guru wali tidak perlu diisi).'
            : activeWali
              ? isCrossClassMode
                ? `Siswa Binaan Lintas Kelas (${students.length} siswa · ${distinctClassCount} kelas) · TA ${activeWali.tahun_ajaran}`
                : `Kelas Binaan ${activeKelasName} · TA ${activeWali.tahun_ajaran}`
              : 'Administrasi lengkap guru wali: program kerja, pemetaan profil, jurnal bimbingan, absensi, home visit, dan rapor.'
        }
        action={
          isNotGuruWali ? undefined : (
            <>
              {activeWali && (
                <>
                  <button
                    type="button"
                    onClick={() => handleExportWali('xlsx')}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportWali('docx')}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Word</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportWali('pdf')}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>PDF</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleSetBukanGuruWali}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[42px] cursor-pointer whitespace-nowrap"
              >
                <UserX className="w-4 h-4" />
                <span>{db.WaliKelas.length === 0 ? 'Saya Bukan Guru Wali' : 'Bukan Guru Wali'}</span>
              </button>
              <button
                type="button"
                onClick={() => setAddWaliOpen(true)}
                className="accent-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Kelas Wali</span>
              </button>
            </>
          )
        }
      />

      {isNotGuruWali ? (
        <div className="surface-card rounded-2xl p-6 sm:p-7 space-y-4 max-w-xl">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
              <UserX className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Anda Bukan Guru Wali
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                Administrasi guru wali dilewati dan tidak akan dimunculkan di kartu Beranda. Jika sewaktu-waktu mendapat tugas sebagai guru wali, aktifkan kembali di bawah ini.
              </p>
            </div>
          </div>
          <div className="pt-1">
            <button
              type="button"
              onClick={handleAktifkanGuruWali}
              className="accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold min-h-[42px] cursor-pointer whitespace-nowrap"
            >
              <UserCheck className="w-4 h-4" />
              <span>Saya Menjadi Guru Wali</span>
            </button>
          </div>
        </div>
      ) : db.WaliKelas.length === 0 ? (
        <div className="surface-card rounded-2xl p-6 sm:p-7 space-y-4 max-w-2xl">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3.5">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl accent-soft-bg flex items-center justify-center shrink-0">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Belum Ada Kelompok Guru Wali
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Tetapkan kelas atau kelompok siswa binaan Anda. Jika Anda tidak mendapat tugas sebagai Guru Wali, klik tombol Bukan Guru Wali.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSetBukanGuruWali}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[42px] cursor-pointer whitespace-nowrap shrink-0"
            >
              <UserX className="w-4 h-4" />
              <span>Saya Bukan Guru Wali</span>
            </button>
          </div>
          <div>
            <button
              type="button"
              onClick={() => setAddWaliOpen(true)}
              className="accent-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tetapkan Kelas / Kelompok Wali</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Pilih kelompok guru wali + tombol pilih siswa lintas kelas */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {db.WaliKelas.map((w) => {
                const name = db.Kelas.find((k) => k.id === w.kelas_id)?.nama_kelas || 'Kelas';
                const hasCustom = db.Pengaturan.some((p) => p.kunci === `gw_siswa_${w.id}`);
                const active = activeWali?.id === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setSelectedWaliId(w.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium min-h-[40px] cursor-pointer whitespace-nowrap ${
                      active
                        ? 'accent-soft-bg accent-border border font-semibold'
                        : 'surface-card text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {w.keterangan && hasCustom
                      ? w.keterangan
                      : hasCustom
                        ? `Lintas Kelas (${name})`
                        : `Binaan ${name}`}{' '}
                    · {w.tahun_ajaran}
                  </button>
                );
              })}
            </div>
            {activeWali && (
              <button
                type="button"
                onClick={openStudentPicker}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px] cursor-pointer whitespace-nowrap"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Pilih Siswa (Lintas Kelas)</span>
              </button>
            )}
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

          {/* Tab Contents */}
          {tab === 'dashboard' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="surface-card rounded-2xl p-4 sm:p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Siswa Binaan</div>
                  <div className="mt-1.5 text-2xl font-bold tabular-nums">{students.length}</div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    L: {studentGenderCounts.l} · P: {studentGenderCounts.p}
                  </div>
                </div>
                <div className="surface-card rounded-2xl p-4 sm:p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Kehadiran Bulan Ini</div>
                  <div className="mt-1.5 text-2xl font-bold tabular-nums">{kehadiranBulanIni}%</div>
                </div>
                <div className="surface-card rounded-2xl p-4 sm:p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Program &amp; Bimbingan</div>
                  <div className="mt-1.5 text-2xl font-bold tabular-nums">
                    {extraAdminCounts.jurnalCount}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    sesi · {extraAdminCounts.programCount} program kerja
                  </div>
                </div>
                <div className="surface-card rounded-2xl p-4 sm:p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Perlu Perhatian</div>
                  <div className="mt-1.5 text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
                    {attentionList.length}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {openCatatanCount} tindak lanjut belum
                  </div>
                </div>
              </div>

              <div className="surface-card rounded-2xl p-5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                  Administrasi Guru Wali
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {(
                    [
                      { id: 'siswa', label: 'Siswa & Ortu', desc: 'Upload massal & lintas kelas' },
                      { id: 'program', label: 'Program Kerja', desc: 'Agenda pendampingan' },
                      { id: 'profil', label: 'Profil & Bakat', desc: 'Minat & gaya belajar' },
                      { id: 'jurnal', label: 'Jurnal Bimbingan', desc: 'Sesi kelompok & individu' },
                      { id: 'catatan', label: 'Catatan & Visit', desc: 'Perilaku & home visit' },
                      { id: 'rapor', label: 'Catatan Rapor', desc: 'Deskripsi akhir semester' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors min-h-[44px] cursor-pointer"
                    >
                      <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.label}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {item.desc}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="surface-card rounded-2xl p-5">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                    Kunjungan / Komunikasi Terakhir
                  </h3>
                  {classKunjungan.length === 0 ? (
                    <p className="text-sm text-slate-500">Belum ada catatan komunikasi orang tua.</p>
                  ) : (
                    <div className="space-y-2.5 text-sm">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {getSiswaName(classKunjungan[0].siswa_id)} · {classKunjungan[0].jenis}
                      </div>
                      <div className="text-xs text-slate-500">
                        {formatDateId(classKunjungan[0].tanggal)}
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                        {classKunjungan[0].hasil}
                      </p>
                    </div>
                  )}
                </div>

                <div className="surface-card rounded-2xl p-5">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                    Siswa Sering Alpa / Perlu Perhatian
                  </h3>
                  {attentionList.length === 0 ? (
                    <p className="text-sm text-emerald-700 dark:text-emerald-400">
                      Semua siswa binaan dalam kondisi baik bulan ini.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                      {attentionList.slice(0, 4).map((x) => (
                        <li key={x.siswa.id} className="py-2 flex items-center justify-between gap-2">
                          <span className="font-medium truncate">{x.siswa.nama}</span>
                          <span className="text-xs text-rose-600 dark:text-rose-400 tabular-nums shrink-0">
                            Alpa {x.alpaCount} · Belum {x.pendingFollowup}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'siswa' && (
            <div className="space-y-4">
              <StudentExcelBar
                mode="guruwali"
                activeKelasId={activeKelasId}
                activeKelasName={activeKelasName}
                onAddManual={() => {
                  setEditingStudent(null);
                  setStudentModalOpen(true);
                }}
                onImportedIds={(ids) => {
                  if (!activeWali) return;
                  const base =
                    customStudentIds !== null
                      ? customStudentIds
                      : students.map((st) => st.id);
                  const merged = Array.from(new Set([...base, ...ids]));
                  setSetting(`gw_siswa_${activeWali.id}`, JSON.stringify(merged));
                }}
              />

              <div className="surface-card rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                {students.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    Belum ada siswa binaan. Unduh template Excel bebas kelas di atas, klik Tambah Manual, atau pilih siswa lintas kelas.
                  </div>
                ) : (
                  students.map((s) => {
                    const waUrl = buildWhatsAppUrl(
                      s.no_hp_orang_tua,
                      `Assalamu'alaikum Bapak/Ibu ${s.nama_orang_tua || 'Wali'} dari ${s.nama} (Kelas ${getKelasName(s.kelas_id)}), `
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
                            <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                              {getKelasName(s.kelas_id)}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            Orang tua: {s.nama_orang_tua || '-'}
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
                            onClick={() => {
                              if (!activeWali) return;
                              askConfirm({
                                title: `Keluarkan ${s.nama} dari binaan?`,
                                message:
                                  'Siswa akan dikeluarkan dari daftar binaan Guru Wali ini, tetapi data induk siswa tetap aman di kelasnya.',
                                confirmLabel: 'Keluarkan',
                                destructive: true,
                                onConfirm: () => {
                                  const base =
                                    customStudentIds !== null
                                      ? customStudentIds
                                      : students.map((st) => st.id);
                                  const next = base.filter((id) => id !== s.id);
                                  setSetting(`gw_siswa_${activeWali.id}`, JSON.stringify(next));
                                  toast(`${s.nama} dikeluarkan dari daftar binaan.`);
                                },
                              });
                            }}
                            className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 cursor-pointer"
                            aria-label={`Keluarkan ${s.nama} dari binaan`}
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

          {tab === 'program' && activeWali && (
            <GuruWaliProgramPanel waliId={activeWali.id} groupLabel={groupDisplayLabel} />
          )}

          {tab === 'profil' && activeWali && (
            <GuruWaliProfilPanel
              waliId={activeWali.id}
              groupLabel={groupDisplayLabel}
              students={students}
            />
          )}

          {tab === 'jurnal' && activeWali && (
            <GuruWaliJurnalPanel
              waliId={activeWali.id}
              groupLabel={groupDisplayLabel}
              students={students}
            />
          )}

          {tab === 'absensi' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <label className={labelCls}>Tanggal Absensi Harian Wali</label>
                    <input
                      type="date"
                      value={absensiDate}
                      onChange={(e) => setAbsensiDate(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  {students.length > 0 && (
                    <button
                      type="button"
                      onClick={markAllWaliHadir}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold min-h-[42px] cursor-pointer whitespace-nowrap"
                    >
                      <CheckCheck className="w-4 h-4" />
                      <span>Hadir Semua</span>
                    </button>
                  )}
                </div>
                <GuruWaliExportButtons
                  label="Absensi Guru Wali"
                  payload={{
                    title: `Rekap Kehadiran Siswa Binaan — ${groupDisplayLabel}`,
                    schoolName: exportMeta.schoolName,
                    teacherName: exportMeta.teacherName,
                    teacherNip: exportMeta.teacherNip,
                    principalName: exportMeta.principalName,
                    principalNip: exportMeta.principalNip,
                    logoDataUrl: exportMeta.logoDataUrl,
                    periodLabel: `Semester ${exportMeta.semester} · TA ${exportMeta.tahunAjaran}`,
                    headers: ['No', 'Nama Siswa', 'Kelas', 'Hadir', 'Sakit', 'Izin', 'Alfa', '% Bulan Ini'],
                    rows: students.map((s, idx) => {
                      const h = monthAbsensi.filter((a) => a.siswa_id === s.id && a.status === 'H').length;
                      const sk = monthAbsensi.filter((a) => a.siswa_id === s.id && a.status === 'S').length;
                      const i = monthAbsensi.filter((a) => a.siswa_id === s.id && a.status === 'I').length;
                      const a = monthAbsensi.filter((a) => a.siswa_id === s.id && a.status === 'A').length;
                      const tot = h + sk + i + a;
                      return [
                        idx + 1,
                        s.nama,
                        getKelasName(s.kelas_id),
                        h,
                        sk,
                        i,
                        a,
                        tot > 0 ? `${Math.round((h / tot) * 100)}%` : '-',
                      ];
                    }),
                    filenameBase: `absensi-guru-wali-${groupDisplayLabel.replace(/\s+/g, '-')}`,
                  }}
                />
              </div>

              <div className="surface-card rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                {students.map((s) => {
                  const rec = db.Absensi.find(
                    (a) =>
                      a.tanggal === absensiDate &&
                      a.kelas_id === s.kelas_id &&
                      a.mata_pelajaran === 'Harian' &&
                      a.siswa_id === s.id
                  );
                  return (
                    <div
                      key={s.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="text-sm font-medium">{s.nama}</span>
                        {isCrossClassMode && (
                          <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                            {getKelasName(s.kelas_id)}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-4 gap-1.5 sm:w-56">
                        {(['H', 'S', 'I', 'A'] as AttendanceStatus[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setWaliAbsensi(s.id, st)}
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

              {students.length > 0 && (
                <div className="surface-card rounded-2xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Akumulasi Kehadiran Bulan Ini
                    </h3>
                    <span className="text-xs text-slate-500 tabular-nums">{students.length} siswa</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="px-4 py-2.5">Nama Siswa</th>
                          <th className="px-3 py-2.5">Kelas</th>
                          <th className="px-3 py-2.5 text-right">H</th>
                          <th className="px-3 py-2.5 text-right">S</th>
                          <th className="px-3 py-2.5 text-right">I</th>
                          <th className="px-3 py-2.5 text-right">A</th>
                          <th className="px-4 py-2.5 text-right">%</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                        {students.map((s) => {
                          const h = monthAbsensi.filter((a) => a.siswa_id === s.id && a.status === 'H').length;
                          const sk = monthAbsensi.filter((a) => a.siswa_id === s.id && a.status === 'S').length;
                          const i = monthAbsensi.filter((a) => a.siswa_id === s.id && a.status === 'I').length;
                          const a = monthAbsensi.filter((a) => a.siswa_id === s.id && a.status === 'A').length;
                          const tot = h + sk + i + a;
                          const pct = tot > 0 ? Math.round((h / tot) * 100) : 0;
                          return (
                            <tr key={s.id}>
                              <td className="px-4 py-2.5 font-medium">{s.nama}</td>
                              <td className="px-3 py-2.5 text-xs text-slate-500">
                                {getKelasName(s.kelas_id)}
                              </td>
                              <td className="px-3 py-2.5 text-right text-emerald-700 dark:text-emerald-400">
                                {h}
                              </td>
                              <td className="px-3 py-2.5 text-right">{sk}</td>
                              <td className="px-3 py-2.5 text-right">{i}</td>
                              <td className="px-3 py-2.5 text-right text-rose-600 dark:text-rose-400">
                                {a}
                              </td>
                              <td className="px-4 py-2.5 text-right font-semibold">{pct}%</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'catatan' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <GuruWaliExportButtons
                  label="Catatan Perkembangan"
                  payload={{
                    title: `Catatan Perkembangan Siswa Binaan — ${groupDisplayLabel}`,
                    schoolName: exportMeta.schoolName,
                    teacherName: exportMeta.teacherName,
                    teacherNip: exportMeta.teacherNip,
                    principalName: exportMeta.principalName,
                    principalNip: exportMeta.principalNip,
                    logoDataUrl: exportMeta.logoDataUrl,
                    periodLabel: `Semester ${exportMeta.semester} · TA ${exportMeta.tahunAjaran}`,
                    headers: ['No', 'Tanggal', 'Siswa', 'Kategori', 'Catatan', 'Tindak Lanjut', 'Status'],
                    rows: classCatatan.map((c, idx) => [
                      idx + 1,
                      formatDateId(c.tanggal),
                      getSiswaName(c.siswa_id),
                      c.kategori,
                      c.catatan,
                      c.tindak_lanjut || '-',
                      c.status_tindak_lanjut,
                    ]),
                    filenameBase: `catatan-guru-wali-${groupDisplayLabel.replace(/\s+/g, '-')}`,
                    orientation: 'landscape',
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    setCatatanForm({
                      tanggal: todayISO(),
                      siswa_id: students[0]?.id || '',
                      kategori: 'Perkembangan',
                      catatan: '',
                      tindak_lanjut: '',
                    });
                    setCatatanOpen(true);
                  }}
                  className="accent-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Catatan</span>
                </button>
              </div>
              {classCatatan.length === 0 ? (
                <EmptyState
                  icon={<UserCheck className="w-5 h-5" />}
                  title="Belum ada catatan perkembangan"
                  description="Catat prestasi, perilaku, kesehatan, atau tindak lanjut siswa binaan Anda."
                />
              ) : (
                <div className="space-y-3">
                  {classCatatan.map((c) => {
                    const done = c.status_tindak_lanjut === 'Selesai';
                    return (
                      <div key={c.id} className="surface-card rounded-2xl p-4 sm:p-5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {formatDateId(c.tanggal)} · {c.kategori} ·{' '}
                              <span
                                className={
                                  done
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }
                              >
                                {done ? 'Selesai' : 'Belum selesai'}
                              </span>
                            </div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                              {getSiswaName(c.siswa_id)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                saveRecord(
                                  'CatatanWali',
                                  {
                                    ...c,
                                    status_tindak_lanjut: done ? 'Belum' : 'Selesai',
                                  },
                                  true
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer min-h-[36px]"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{done ? 'Buka lagi' : 'Tandai selesai'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                askConfirm({
                                  title: 'Hapus catatan siswa?',
                                  message: 'Catatan perkembangan ini akan dihapus permanen.',
                                  confirmLabel: 'Hapus',
                                  destructive: true,
                                  onConfirm: () => deleteRecord('CatatanWali', c.id),
                                })
                              }
                              className="p-2 text-slate-400 hover:text-rose-600 cursor-pointer"
                              aria-label="Hapus catatan"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                        <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                          {c.catatan}
                        </p>
                        {c.tindak_lanjut && (
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            Tindak lanjut: {c.tindak_lanjut}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'kunjungan' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <GuruWaliExportButtons
                  label="Catatan Home Visit"
                  payload={{
                    title: `Log Komunikasi & Home Visit Orang Tua — ${groupDisplayLabel}`,
                    schoolName: exportMeta.schoolName,
                    teacherName: exportMeta.teacherName,
                    teacherNip: exportMeta.teacherNip,
                    principalName: exportMeta.principalName,
                    principalNip: exportMeta.principalNip,
                    logoDataUrl: exportMeta.logoDataUrl,
                    periodLabel: `Semester ${exportMeta.semester} · TA ${exportMeta.tahunAjaran}`,
                    headers: ['No', 'Tanggal', 'Siswa', 'Jenis Komunikasi', 'Hasil', 'Tindak Lanjut'],
                    rows: classKunjungan.map((k, idx) => [
                      idx + 1,
                      formatDateId(k.tanggal),
                      getSiswaName(k.siswa_id),
                      k.jenis,
                      k.hasil,
                      k.tindak_lanjut || '-',
                    ]),
                    filenameBase: `home-visit-guru-wali-${groupDisplayLabel.replace(/\s+/g, '-')}`,
                    orientation: 'landscape',
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    setKunjunganForm({
                      tanggal: todayISO(),
                      siswa_id: students[0]?.id || '',
                      jenis: 'WhatsApp',
                      hasil: '',
                      tindak_lanjut: '',
                    });
                    setKunjunganOpen(true);
                  }}
                  className="accent-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Catat Komunikasi</span>
                </button>
              </div>
              {classKunjungan.length === 0 ? (
                <EmptyState
                  icon={<Home className="w-5 h-5" />}
                  title="Belum ada catatan home visit"
                  description="Dokumentasikan hasil home visit, pertemuan sekolah, telepon, atau pesan WhatsApp dengan orang tua."
                />
              ) : (
                <div className="space-y-3">
                  {classKunjungan.map((k) => (
                    <div key={k.id} className="surface-card rounded-2xl p-4 sm:p-5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs text-slate-500">
                            {formatDateId(k.tanggal)} · {k.jenis}
                          </div>
                          <div className="text-sm font-semibold">{getSiswaName(k.siswa_id)}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            askConfirm({
                              title: 'Hapus catatan komunikasi?',
                              message: 'Data kunjungan/komunikasi orang tua ini akan dihapus.',
                              confirmLabel: 'Hapus',
                              destructive: true,
                              onConfirm: () => deleteRecord('KunjunganOrangTua', k.id),
                            })
                          }
                          className="p-2 text-slate-400 hover:text-rose-600 cursor-pointer"
                          aria-label="Hapus kunjungan"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-200">{k.hasil}</p>
                      {k.tindak_lanjut && (
                        <div className="text-xs text-slate-500">Tindak lanjut: {k.tindak_lanjut}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'perhatian' && (
            <div className="surface-card rounded-2xl overflow-hidden">
              {attentionList.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Belum ada siswa yang masuk daftar perlu perhatian.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {attentionList.map((x) => (
                    <div
                      key={x.siswa.id}
                      className="p-4 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3">
                        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-1 shrink-0" />
                        <div>
                          <div className="text-sm font-semibold">{x.siswa.nama}</div>
                          <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                            Alpa bulan ini: {x.alpaCount} · Catatan pelanggaran: {x.pelanggaran} ·
                            Tindak lanjut belum selesai: {x.pendingFollowup}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'rapor' && (
            <div className="space-y-3">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Catatan wali kelas semester {settings.semester_aktif} · TA{' '}
                {settings.tahun_ajaran_aktif} (tersimpan otomatis saat mengetik selesai)
              </div>
              {students.map((s) => {
                const existing = db.CatatanRapor.find(
                  (r) =>
                    r.kelas_id === s.kelas_id &&
                    r.siswa_id === s.id &&
                    r.semester === settings.semester_aktif &&
                    r.tahun_ajaran === settings.tahun_ajaran_aktif
                );
                return (
                  <div key={s.id} className="surface-card rounded-2xl p-4 space-y-2">
                    <div className="text-sm font-semibold">
                      {s.nama}
                      {isCrossClassMode && (
                        <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                          {getKelasName(s.kelas_id)}
                        </span>
                      )}
                    </div>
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

          {tab === 'pengumuman' && <GuruWaliSuratPanel groupLabel={groupDisplayLabel} />}
        </>
      )}

      {/* Modals */}
      <Modal
        open={pickerOpen}
        title="Pilih Siswa Binaan (Lintas Kelas)"
        onClose={() => setPickerOpen(false)}
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Centang siswa dari satu atau beberapa kelas berbeda untuk masuk ke kelompok binaan Guru Wali ini.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
              <option value="">Semua kelas</option>
              {db.Kelas.map((k) => (
                <option key={k.id} value={k.id}>
                  Kelas {k.nama_kelas}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
              {pickerSelection.length} siswa dipilih
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const ids = new Set(pickerSelection);
                  pickerFilteredStudents.forEach((s) => ids.add(s.id));
                  setPickerSelection(Array.from(ids));
                }}
                className="accent-text font-medium hover:underline cursor-pointer"
              >
                Pilih semua di daftar
              </button>
              <button
                type="button"
                onClick={() => setPickerSelection([])}
                className="text-slate-500 hover:underline cursor-pointer"
              >
                Kosongkan
              </button>
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
            {pickerFilteredStudents.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Tidak ada siswa yang sesuai filter.
              </div>
            ) : (
              pickerFilteredStudents.map((s) => {
                const checked = pickerSelection.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className="px-3.5 py-2.5 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setPickerSelection((prev) =>
                          checked ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                        )
                      }
                      className="rounded border-slate-300"
                    />
                    <div className="min-w-0 flex-1 flex items-center justify-between gap-2 text-sm">
                      <span className="font-medium text-slate-800 dark:text-slate-100 truncate">
                        {s.nama}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                        {getKelasName(s.kelas_id)}
                      </span>
                    </div>
                  </label>
                );
              })
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {isCrossClassMode ? (
              <button
                type="button"
                onClick={resetPickerToDefaultClass}
                className="text-xs text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                Kembali ke kelas {activeKelasName}
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm min-h-[42px] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={saveStudentPicker}
                className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer"
              >
                Simpan Pilihan
              </button>
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={addWaliOpen}
        title="Tetapkan Kelas Wali"
        onClose={() => setAddWaliOpen(false)}
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleAddWali} className="space-y-4">
          <div>
            <label className={labelCls}>
              {db.Kelas.length > 0 ? 'Kelas / Kelompok Binaan *' : 'Nama Kelas / Kelompok Baru *'}
            </label>
            {db.Kelas.length > 0 ? (
              <div className="space-y-2">
                <select
                  value={waliForm.kelas_id}
                  onChange={(e) => setWaliForm({ ...waliForm, kelas_id: e.target.value })}
                  className={inputCls}
                >
                  <option value="">-- Buat kelompok baru di bawah --</option>
                  {db.Kelas.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama_kelas}
                    </option>
                  ))}
                </select>
                {!waliForm.kelas_id && (
                  <input
                    type="text"
                    required
                    value={waliForm.new_kelas_name}
                    onChange={(e) =>
                      setWaliForm({ ...waliForm, new_kelas_name: e.target.value })
                    }
                    placeholder="Contoh: Binaan Angkatan 2026 / VII-A"
                    className={inputCls}
                  />
                )}
              </div>
            ) : (
              <input
                type="text"
                required
                value={waliForm.new_kelas_name}
                onChange={(e) =>
                  setWaliForm({ ...waliForm, new_kelas_name: e.target.value })
                }
                placeholder="Contoh: Binaan Angkatan 2026 / VII-A"
                className={inputCls}
              />
            )}
          </div>
          <div>
            <label className={labelCls}>Tahun Ajaran</label>
            <input
              type="text"
              value={waliForm.tahun_ajaran}
              onChange={(e) => setWaliForm({ ...waliForm, tahun_ajaran: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Keterangan</label>
            <input
              type="text"
              value={waliForm.keterangan}
              onChange={(e) => setWaliForm({ ...waliForm, keterangan: e.target.value })}
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddWaliOpen(false)}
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

      <Modal
        open={catatanOpen}
        title="Tambah Catatan Perkembangan"
        onClose={() => setCatatanOpen(false)}
      >
        <form onSubmit={handleSaveCatatan} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Tanggal</label>
              <input
                type="date"
                value={catatanForm.tanggal}
                onChange={(e) => setCatatanForm({ ...catatanForm, tanggal: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Kategori</label>
              <select
                value={catatanForm.kategori}
                onChange={(e) =>
                  setCatatanForm({
                    ...catatanForm,
                    kategori: e.target.value as CatatanWaliKategori,
                  })
                }
                className={inputCls}
              >
                {KATEGORI_LIST.map((kat) => (
                  <option key={kat} value={kat}>
                    {kat}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Siswa *</label>
            <select
              required
              value={catatanForm.siswa_id}
              onChange={(e) => setCatatanForm({ ...catatanForm, siswa_id: e.target.value })}
              className={inputCls}
            >
              <option value="">Pilih siswa</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nama}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Catatan *</label>
            <textarea
              rows={3}
              required
              value={catatanForm.catatan}
              onChange={(e) => setCatatanForm({ ...catatanForm, catatan: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Tindak Lanjut</label>
            <input
              type="text"
              value={catatanForm.tindak_lanjut}
              onChange={(e) =>
                setCatatanForm({ ...catatanForm, tindak_lanjut: e.target.value })
              }
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCatatanOpen(false)}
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

      <Modal
        open={kunjunganOpen}
        title="Catat Home Visit / Komunikasi Orang Tua"
        onClose={() => setKunjunganOpen(false)}
      >
        <form onSubmit={handleSaveKunjungan} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Tanggal</label>
              <input
                type="date"
                value={kunjunganForm.tanggal}
                onChange={(e) =>
                  setKunjunganForm({ ...kunjunganForm, tanggal: e.target.value })
                }
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Jenis</label>
              <select
                value={kunjunganForm.jenis}
                onChange={(e) =>
                  setKunjunganForm({
                    ...kunjunganForm,
                    jenis: e.target.value as KunjunganJenis,
                  })
                }
                className={inputCls}
              >
                {KUNJUNGAN_JENIS.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Siswa *</label>
            <select
              required
              value={kunjunganForm.siswa_id}
              onChange={(e) =>
                setKunjunganForm({ ...kunjunganForm, siswa_id: e.target.value })
              }
              className={inputCls}
            >
              <option value="">Pilih siswa</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nama}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Hasil Komunikasi *</label>
            <textarea
              rows={3}
              required
              value={kunjunganForm.hasil}
              onChange={(e) => setKunjunganForm({ ...kunjunganForm, hasil: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Tindak Lanjut</label>
            <input
              type="text"
              value={kunjunganForm.tindak_lanjut}
              onChange={(e) =>
                setKunjunganForm({ ...kunjunganForm, tindak_lanjut: e.target.value })
              }
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setKunjunganOpen(false)}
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

      <StudentEditModal
        open={studentModalOpen}
        mode="guruwali"
        editing={editingStudent}
        defaultKelasId={activeKelasId}
        onClose={() => setStudentModalOpen(false)}
        onSaved={(savedStudent, isNew) => {
          if (isNew && activeWali) {
            const base =
              customStudentIds !== null
                ? customStudentIds
                : students.map((st) => st.id);
            const merged = Array.from(new Set([...base, savedStudent.id]));
            setSetting(`gw_siswa_${activeWali.id}`, JSON.stringify(merged));
          }
        }}
      />
    </div>
  );
}
