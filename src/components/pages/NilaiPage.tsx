import { useEffect, useMemo, useState } from 'react';
import {
  CheckCheck,
  FileSpreadsheet,
  GraduationCap,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { GradeType, Nilai } from '../../types';
import { formatDateShortId, nowISO, todayISO } from '../../utils/date';
import { buildAttendanceScoreMap, computeStudentGradeSummary } from '../../utils/grading';
import { cleanText, generateId } from '../../utils/security';
import {
  NilaiDeskripsiRaporPanel,
  NilaiExcelModal,
  NilaiRemedialPanel,
} from '../nilai/NilaiExtraPanels';
import { EmptyState, inputCls, labelCls, Modal, SectionHeader } from '../ui/FeedbackOverlays';

const GRADE_TYPES: GradeType[] = ['Tugas', 'PH', 'UTS', 'UAS', 'Sikap'];
const DRAFT_COLS_STORAGE_KEY = 'jurnale_nilai_draft_cols_v1';
const BUILTIN_SIKAP_TITLE = 'Nilai Sikap';

interface AssessmentCol {
  key: string;
  jenis: GradeType;
  judul: string;
  tanggal: string;
}

function loadDraftColsMap(): Record<string, AssessmentCol[]> {
  try {
    const raw = localStorage.getItem(DRAFT_COLS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, AssessmentCol[]>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function NilaiPage() {
  const { db, profile, settings, saveRecord, saveMany, deleteRecord, setSetting, askConfirm, toast } =
    useStore();

  const [subMenu, setSubMenu] = useState<'input' | 'remedial' | 'rapor' | 'bobot'>('input');
  const [kelasId, setKelasId] = useState(db.Kelas[0]?.id || '');
  const [mapel, setMapel] = useState(profile?.mata_pelajaran || 'Matematika');
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>(settings.semester_aktif);
  const [tahunAjaran, setTahunAjaran] = useState(settings.tahun_ajaran_aktif);

  const [addColOpen, setAddColOpen] = useState(false);
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [newCol, setNewCol] = useState({
    jenis: 'Tugas' as GradeType,
    judul: '',
    tanggal: todayISO(),
  });
  const [draftColsMap, setDraftColsMap] = useState<Record<string, AssessmentCol[]>>(loadDraftColsMap);

  const [bulkSikapOpen, setBulkSikapOpen] = useState(false);
  const [bulkSikapVal, setBulkSikapVal] = useState('85');
  const [bulkSikapOnlyEmpty, setBulkSikapOnlyEmpty] = useState(true);

  // State form Bobot Penilaian & KKM
  const [kkmInput, setKkmInput] = useState(String(settings.kkm));
  const [bKehadiran, setBKehadiran] = useState(String(settings.bobot_kehadiran));
  const [bTugas, setBTugas] = useState(String(settings.bobot_tugas));
  const [bPh, setBPh] = useState(String(settings.bobot_ph));
  const [bUts, setBUts] = useState(String(settings.bobot_uts));
  const [bUas, setBUas] = useState(String(settings.bobot_uas));
  const [bSikap, setBSikap] = useState(String(settings.bobot_sikap));

  useEffect(() => {
    setKkmInput(String(settings.kkm));
    setBKehadiran(String(settings.bobot_kehadiran));
    setBTugas(String(settings.bobot_tugas));
    setBPh(String(settings.bobot_ph));
    setBUts(String(settings.bobot_uts));
    setBUas(String(settings.bobot_uas));
    setBSikap(String(settings.bobot_sikap));
  }, [
    settings.kkm,
    settings.bobot_kehadiran,
    settings.bobot_tugas,
    settings.bobot_ph,
    settings.bobot_uts,
    settings.bobot_uas,
    settings.bobot_sikap,
  ]);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_COLS_STORAGE_KEY, JSON.stringify(draftColsMap));
    } catch {
      // Abaikan bila localStorage penuh
    }
  }, [draftColsMap]);

  const scopeKey = `${kelasId}::${mapel.trim()}::${semester}::${tahunAjaran.trim()}`;
  const localCols = draftColsMap[scopeKey] || [];

  const students = useMemo(
    () =>
      [...db.Siswa]
        .filter((s) => s.kelas_id === kelasId && s.status !== 'Nonaktif')
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id')),
    [db.Siswa, kelasId]
  );

  const scopedGrades = useMemo(
    () =>
      db.Nilai.filter(
        (n) =>
          n.kelas_id === kelasId &&
          n.mata_pelajaran === mapel &&
          n.semester === semester &&
          n.tahun_ajaran === tahunAjaran
      ),
    [db.Nilai, kelasId, mapel, semester, tahunAjaran]
  );

  const columns = useMemo<AssessmentCol[]>(() => {
    const map = new Map<string, AssessmentCol>();
    for (const c of localCols) map.set(c.key, c);
    for (const n of scopedGrades) {
      // Kolom bawaan "Nilai Sikap" dirender terpisah di kolom Nilai Sikap khusus
      if (n.jenis === 'Sikap' && n.judul === BUILTIN_SIKAP_TITLE) continue;
      const key = `${n.jenis}::${n.judul}::${n.tanggal}`;
      if (!map.has(key)) {
        map.set(key, { key, jenis: n.jenis, judul: n.judul, tanggal: n.tanggal });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  }, [scopedGrades, localCols]);

  const gradeLookup = useMemo(() => {
    const m = new Map<string, Nilai>();
    for (const n of scopedGrades) {
      if (n.jenis === 'Sikap' && n.judul === BUILTIN_SIKAP_TITLE) {
        m.set(`${n.siswa_id}::BUILTIN_SIKAP`, n);
      } else {
        m.set(`${n.siswa_id}::${n.jenis}::${n.judul}::${n.tanggal}`, n);
      }
    }
    return m;
  }, [scopedGrades]);

  const attendanceMap = useMemo(
    () => buildAttendanceScoreMap(db.Absensi, kelasId, mapel),
    [db.Absensi, kelasId, mapel]
  );

  const gradesByStudent = useMemo(() => {
    const map = new Map<string, Nilai[]>();
    for (const g of scopedGrades) {
      const list = map.get(g.siswa_id) || [];
      list.push(g);
      map.set(g.siswa_id, list);
    }
    return map;
  }, [scopedGrades]);

  const studentSummaries = useMemo(
    () =>
      students.map((s) =>
        computeStudentGradeSummary(
          gradesByStudent.get(s.id) || [],
          attendanceMap.get(s.id),
          settings
        )
      ),
    [students, gradesByStudent, attendanceMap, settings]
  );

  const handleScoreChange = (siswaId: string, col: AssessmentCol, rawVal: string) => {
    const k = `${siswaId}::${col.key}`;
    const existing = gradeLookup.get(k);
    if (rawVal.trim() === '') {
      if (existing) deleteRecord('Nilai', existing.id, true);
      return;
    }
    const num = Math.max(0, Math.min(100, Number(rawVal)));
    if (isNaN(num)) return;
    const ts = nowISO();
    const record: Nilai = {
      id: existing ? existing.id : generateId(),
      kelas_id: kelasId,
      mata_pelajaran: mapel,
      semester,
      tahun_ajaran: tahunAjaran,
      jenis: col.jenis,
      judul: col.judul,
      tanggal: col.tanggal,
      siswa_id: siswaId,
      nilai: num,
      created_at: existing ? existing.created_at : ts,
      updated_at: ts,
    };
    saveRecord('Nilai', record, true);
  };

  const handleBuiltinSikapChange = (siswaId: string, rawVal: string) => {
    const existing = gradeLookup.get(`${siswaId}::BUILTIN_SIKAP`);
    if (rawVal.trim() === '') {
      if (existing) deleteRecord('Nilai', existing.id, true);
      return;
    }
    const num = Math.max(0, Math.min(100, Number(rawVal)));
    if (isNaN(num)) return;
    const ts = nowISO();
    const record: Nilai = {
      id: existing ? existing.id : generateId(),
      kelas_id: kelasId,
      mata_pelajaran: mapel,
      semester,
      tahun_ajaran: tahunAjaran,
      jenis: 'Sikap',
      judul: BUILTIN_SIKAP_TITLE,
      tanggal: existing ? existing.tanggal : todayISO(),
      siswa_id: siswaId,
      nilai: num,
      created_at: existing ? existing.created_at : ts,
      updated_at: ts,
    };
    saveRecord('Nilai', record, true);
  };

  const handleApplyBulkSikap = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.max(0, Math.min(100, Number(bulkSikapVal)));
    if (isNaN(num)) {
      toast('Masukkan angka nilai sikap 0–100.', 'error');
      return;
    }
    const ts = nowISO();
    const today = todayISO();
    const batch: Nilai[] = [];
    for (const s of students) {
      const existing = gradeLookup.get(`${s.id}::BUILTIN_SIKAP`);
      if (bulkSikapOnlyEmpty && existing !== undefined) continue;
      batch.push({
        id: existing ? existing.id : generateId(),
        kelas_id: kelasId,
        mata_pelajaran: mapel,
        semester,
        tahun_ajaran: tahunAjaran,
        jenis: 'Sikap',
        judul: BUILTIN_SIKAP_TITLE,
        tanggal: existing ? existing.tanggal : today,
        siswa_id: s.id,
        nilai: num,
        created_at: existing ? existing.created_at : ts,
        updated_at: ts,
      });
    }
    if (batch.length === 0) {
      toast('Semua siswa sudah memiliki nilai sikap.', 'info');
      setBulkSikapOpen(false);
      return;
    }
    saveMany('Nilai', batch, true);
    setBulkSikapOpen(false);
    toast(`Nilai sikap ${batch.length} siswa diisi ${num}.`);
  };

  const handleAddColumn = (e: React.FormEvent) => {
    e.preventDefault();
    const judul = cleanText(newCol.judul, 80);
    if (!judul) {
      toast('Nama tugas atau judul penilaian wajib diisi.', 'error');
      return;
    }
    if (newCol.jenis === 'Sikap' && judul.toLowerCase() === BUILTIN_SIKAP_TITLE.toLowerCase()) {
      toast('Kolom Nilai Sikap bawaan sudah tersedia di tabel.', 'info');
      return;
    }
    const key = `${newCol.jenis}::${judul}::${newCol.tanggal}`;
    if (columns.some((c) => c.key === key)) {
      toast('Kolom penilaian tersebut sudah ada.', 'info');
      return;
    }
    setDraftColsMap((prev) => ({
      ...prev,
      [scopeKey]: [...(prev[scopeKey] || []), { key, jenis: newCol.jenis, judul, tanggal: newCol.tanggal }],
    }));
    setNewCol({ jenis: newCol.jenis, judul: '', tanggal: todayISO() });
    setAddColOpen(false);
    toast(`Kolom "${judul}" ditambahkan. Silakan isi nilai siswa.`);
  };

  const removeColumn = (col: AssessmentCol) => {
    askConfirm({
      title: 'Hapus kolom penilaian?',
      message: `Seluruh nilai pada "${col.judul}" akan dihapus.`,
      confirmLabel: 'Hapus Kolom',
      destructive: true,
      onConfirm: () => {
        scopedGrades
          .filter((n) => `${n.jenis}::${n.judul}::${n.tanggal}` === col.key)
          .forEach((n) => deleteRecord('Nilai', n.id, true));
        setDraftColsMap((prev) => ({
          ...prev,
          [scopeKey]: (prev[scopeKey] || []).filter((c) => c.key !== col.key),
        }));
        toast('Kolom penilaian dihapus.');
      },
    });
  };

  const totalBobotInput =
    (Math.max(0, Number(bKehadiran) || 0)) +
    (Math.max(0, Number(bTugas) || 0)) +
    (Math.max(0, Number(bPh) || 0)) +
    (Math.max(0, Number(bUts) || 0)) +
    (Math.max(0, Number(bUas) || 0)) +
    (Math.max(0, Number(bSikap) || 0));

  const handleSaveWeights = (e: React.FormEvent) => {
    e.preventDefault();
    setSetting('kkm', String(Math.max(0, Math.min(100, Number(kkmInput) || 75))));
    setSetting('bobot_kehadiran', String(Math.max(0, Number(bKehadiran) || 0)));
    setSetting('bobot_tugas', String(Math.max(0, Number(bTugas) || 0)));
    setSetting('bobot_ph', String(Math.max(0, Number(bPh) || 0)));
    setSetting('bobot_uts', String(Math.max(0, Number(bUts) || 0)));
    setSetting('bobot_uas', String(Math.max(0, Number(bUas) || 0)));
    setSetting('bobot_sikap', String(Math.max(0, Number(bSikap) || 0)));
    toast('Bobot penilaian & KKM berhasil disimpan. Hasil akhir diperbarui.');
    setSubMenu('input');
  };

  const resetDefaultWeights = () => {
    setBKehadiran('10');
    setBTugas('20');
    setBPh('20');
    setBUts('20');
    setBUas('20');
    setBSikap('10');
  };

  const validFinals = studentSummaries
    .map((s) => s.nilaiAkhir)
    .filter((v): v is number => v !== null);
  const classAvg =
    validFinals.length > 0
      ? Math.round((validFinals.reduce((a, b) => a + b, 0) / validFinals.length) * 10) / 10
      : null;

  const hasTugasCols = columns.some((c) => c.jenis === 'Tugas');

  const activeKelasName = db.Kelas.find((k) => k.id === kelasId)?.nama_kelas || 'Kelas';

  const ensureImportedColumn = (col: AssessmentCol) => {
    setDraftColsMap((prev) => {
      const existing = prev[scopeKey] || [];
      if (existing.some((c) => c.key === col.key)) return prev;
      return { ...prev, [scopeKey]: [...existing, col] };
    });
  };

  const handleGridKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIdx: number,
    colIdx: number
  ) => {
    if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const nextRow = e.key === 'ArrowUp' ? rowIdx - 1 : rowIdx + 1;
    if (nextRow < 0 || nextRow >= students.length) return;
    const nextInput = document.querySelector<HTMLInputElement>(
      `input[data-grade-cell="${nextRow}-${colIdx}"]`
    );
    if (nextInput) {
      nextInput.focus();
      nextInput.select();
    }
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Daftar Nilai"
        subtitle={`KKM ${settings.kkm} · Kehadiran ${settings.bobot_kehadiran}% · Tugas ${settings.bobot_tugas}% · PH ${settings.bobot_ph}% · UTS ${settings.bobot_uts}% · UAS ${settings.bobot_uas}% · Sikap ${settings.bobot_sikap}%`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSubMenu((m) => (m === 'bobot' ? 'input' : 'bobot'))}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-medium min-h-[42px] cursor-pointer whitespace-nowrap transition-colors ${
                subMenu === 'bobot'
                  ? 'accent-soft-bg accent-border'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Bobot Penilaian</span>
            </button>
            {subMenu === 'input' && (
              <button
                type="button"
                onClick={() => setExcelModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/70 text-xs sm:text-sm font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Impor Excel</span>
              </button>
            )}
            {subMenu === 'input' && students.length > 0 && (
              <button
                type="button"
                onClick={() => setBulkSikapOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
              >
                <CheckCheck className="w-4 h-4" />
                <span>Isi Sikap Massal</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setNewCol({ jenis: 'Tugas', judul: '', tanggal: todayISO() });
                setAddColOpen(true);
              }}
              className="accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Tugas / Nilai</span>
            </button>
          </div>
        }
      />

      {/* Sub-Menu Tabs */}
      <div
        role="tablist"
        aria-label="Menu Penilaian"
        className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 w-fit"
      >
        {(
          [
            { id: 'input', label: 'Input Nilai & Tugas' },
            { id: 'remedial', label: 'Remedial & Pengayaan' },
            { id: 'rapor', label: 'Deskripsi e-Rapor' },
            { id: 'bobot', label: 'Bobot & KKM' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={subMenu === t.id}
            onClick={() => setSubMenu(t.id)}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[38px] ${
              subMenu === t.id
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subMenu === 'bobot' ? (
        <form onSubmit={handleSaveWeights} className="surface-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Pengaturan Bobot Penilaian &amp; KKM
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Atur persentase Kehadiran, Rata-rata Tugas, PH, UTS, UAS, dan Nilai Sikap untuk menghitung Hasil Akhir siswa secara otomatis.
              </p>
            </div>
            <button
              type="button"
              onClick={resetDefaultWeights}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Standar 100%</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
            <div>
              <label className={labelCls}>Bobot Kehadiran (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={bKehadiran}
                onChange={(e) => setBKehadiran(e.target.value)}
                className={inputCls}
              />
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Otomatis dari data Absensi
              </div>
            </div>

            <div>
              <label className={labelCls}>Bobot Rata-rata Tugas (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={bTugas}
                onChange={(e) => setBTugas(e.target.value)}
                className={inputCls}
              />
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Rata² semua kolom Tugas
              </div>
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
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Penilaian Harian
              </div>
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
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Ujian Tengah Semester
              </div>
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
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Ujian Akhir Semester
              </div>
            </div>

            <div>
              <label className={labelCls}>Bobot Nilai Sikap (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={bSikap}
                onChange={(e) => setBSikap(e.target.value)}
                className={inputCls}
              />
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Sikap &amp; perilaku siswa
              </div>
            </div>

            <div>
              <label className={labelCls}>KKM / Batas Tuntas</label>
              <input
                type="number"
                min={0}
                max={100}
                value={kkmInput}
                onChange={(e) => setKkmInput(e.target.value)}
                className={inputCls}
              />
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Penanda di bawah KKM
              </div>
            </div>
          </div>

          <div
            className={`rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs tabular-nums ${
              totalBobotInput === 100
                ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
            }`}
          >
            <span>
              Total Bobot Aktif: <strong>{totalBobotInput}%</strong>
              {totalBobotInput !== 100
                ? ' — disarankan berjumlah 100% (sistem tetap menormalisasi komponen yang sudah terisi secara proporsional).'
                : ' — pas 100%. Komponen yang belum terisi otomatis dikecualikan agar hasil sementara tetap akurat.'}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setSubMenu('input')}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[44px] cursor-pointer"
            >
              Kembali ke Tabel
            </button>
            <button
              type="submit"
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer"
            >
              Simpan Bobot Penilaian
            </button>
          </div>
        </form>
      ) : (
        <>
          {/* Filter bersama untuk Input, Remedial, dan Deskripsi Rapor */}
          <div className="surface-card rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className={labelCls}>Kelas</label>
              <select
                value={kelasId}
                onChange={(e) => setKelasId(e.target.value)}
                className={inputCls}
              >
                {db.Kelas.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama_kelas}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Mata Pelajaran</label>
              <input
                type="text"
                value={mapel}
                onChange={(e) => setMapel(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Semester</label>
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
              <label className={labelCls}>Tahun Ajaran</label>
              <input
                type="text"
                value={tahunAjaran}
                onChange={(e) => setTahunAjaran(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          {subMenu === 'remedial' ? (
            <NilaiRemedialPanel
              kelasId={kelasId}
              kelasName={activeKelasName}
              mapel={mapel}
              semester={semester}
              tahunAjaran={tahunAjaran}
              students={students}
              scopedGrades={scopedGrades}
              studentSummaries={studentSummaries}
            />
          ) : subMenu === 'rapor' ? (
            <NilaiDeskripsiRaporPanel
              kelasId={kelasId}
              kelasName={activeKelasName}
              mapel={mapel}
              semester={semester}
              tahunAjaran={tahunAjaran}
              students={students}
              studentSummaries={studentSummaries}
            />
          ) : (
            <>
              {/* Ringkasan Rata-rata Kelas */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <span>
              Rata-rata kelas:{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {classAvg !== null ? classAvg : '-'}
              </strong>
              {' · '}Tuntas KKM:{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">
                {validFinals.filter((v) => v >= settings.kkm).length} siswa
              </strong>
              {' · '}Di bawah KKM:{' '}
              <strong className="text-rose-600 dark:text-rose-400">
                {validFinals.filter((v) => v < settings.kkm).length} siswa
              </strong>
              {' · '}
              <button
                type="button"
                onClick={() => setSubMenu('bobot')}
                className="font-semibold text-[#2563eb] dark:text-sky-400 hover:underline cursor-pointer"
              >
                Ubah Bobot ({settings.bobot_kehadiran}/{settings.bobot_tugas}/{settings.bobot_ph}/
                {settings.bobot_uts}/{settings.bobot_uas}/{settings.bobot_sikap})
              </button>
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              Tekan Enter / ↑↓ di laptop untuk pindah baris siswa lebih cepat
            </span>
          </div>

          {students.length === 0 ? (
            <EmptyState
              icon={<GraduationCap className="w-5 h-5" />}
              title="Belum ada siswa di kelas ini"
              description="Tambahkan data siswa terlebih dahulu di menu Data Siswa."
            />
          ) : (
            <div className="surface-card rounded-2xl overflow-hidden">
              {!hasTugasCols && columns.length === 0 && (
                <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-blue-50/50 dark:bg-blue-950/25 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <span>
                    Klik <strong>Tambah Tugas / Nilai</strong> untuk membuat kolom tugas sesuai nama tugas Anda, PH, UTS, atau UAS.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setNewCol({ jenis: 'Tugas', judul: '', tanggal: todayISO() });
                      setAddColOpen(true);
                    }}
                    className="font-semibold text-[#2563eb] dark:text-sky-400 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    + Buat Tugas Pertama
                  </button>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-800 px-4 py-3 min-w-[170px] font-semibold">
                        Nama Siswa
                      </th>
                      <th className="px-3 py-2.5 text-center min-w-[100px] align-top">
                        <div className="font-semibold text-slate-800 dark:text-slate-100">
                          Kehadiran
                        </div>
                        <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                          Bobot {settings.bobot_kehadiran}% · Absensi
                        </div>
                      </th>
                      {columns.map((col) => (
                        <th key={col.key} className="px-2.5 py-2.5 min-w-[122px] align-top">
                          <div className="flex items-start justify-between gap-1">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {col.judul}
                              </div>
                              <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                                {col.jenis} · {formatDateShortId(col.tanggal)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeColumn(col)}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                              aria-label={`Hapus ${col.judul}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </th>
                      ))}
                      <th className="px-3 py-2.5 text-center min-w-[102px] align-top bg-blue-50/50 dark:bg-blue-950/20">
                        <div className="font-semibold text-slate-800 dark:text-slate-100">
                          Rata² Tugas
                        </div>
                        <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                          Bobot {settings.bobot_tugas}%
                        </div>
                      </th>
                      <th className="px-2.5 py-2.5 text-center min-w-[110px] align-top">
                        <div className="font-semibold text-slate-800 dark:text-slate-100">
                          Nilai Sikap
                        </div>
                        <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                          Bobot {settings.bobot_sikap}%
                        </div>
                      </th>
                      <th className="px-4 py-2.5 text-right min-w-[104px] align-top font-semibold">
                        <div>Hasil Akhir</div>
                        <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                          KKM {settings.kkm}
                        </div>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                    {students.map((s, idx) => {
                      const summary = studentSummaries[idx];
                      const finalVal = summary.nilaiAkhir;
                      const belowKkm = finalVal !== null && finalVal < settings.kkm;
                      const builtinSikapRec = gradeLookup.get(`${s.id}::BUILTIN_SIKAP`);
                      const sikapVal =
                        builtinSikapRec !== undefined ? String(builtinSikapRec.nilai) : '';
                      const isSikapLow =
                        builtinSikapRec !== undefined && Number(builtinSikapRec.nilai) < settings.kkm;

                      return (
                        <tr key={s.id}>
                          <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100 border-r border-slate-100 dark:border-slate-800">
                            <span className="truncate block max-w-[190px]">{s.nama}</span>
                          </td>

                          {/* Kehadiran (dari menu Absensi) */}
                          <td
                            className="px-3 py-2 text-center"
                            title={
                              summary.attendance.total > 0
                                ? `Hadir ${summary.attendance.h}, Sakit ${summary.attendance.s}, Izin ${summary.attendance.i}, Alpa ${summary.attendance.a}`
                                : 'Belum ada data absensi'
                            }
                          >
                            {summary.kehadiran !== null ? (
                              <div>
                                <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                                  {summary.kehadiran}
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                  {summary.attendance.h}/{summary.attendance.total} H
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">-</span>
                            )}
                          </td>

                          {/* Kolom Tugas / PH / UTS / UAS / Sikap tambahan */}
                          {columns.map((col, colIdx) => {
                            const rec = gradeLookup.get(`${s.id}::${col.key}`);
                            const val = rec !== undefined ? String(rec.nilai) : '';
                            const isLow = rec !== undefined && Number(rec.nilai) < settings.kkm;
                            return (
                              <td key={col.key} className="px-2 py-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  step="0.5"
                                  value={val}
                                  data-grade-cell={`${idx}-${colIdx}`}
                                  onKeyDown={(e) => handleGridKeyDown(e, idx, colIdx)}
                                  onChange={(e) => handleScoreChange(s.id, col, e.target.value)}
                                  aria-label={`${s.nama} ${col.judul}`}
                                  className={`w-full rounded-lg border px-2.5 py-2 text-center text-sm font-medium min-h-[40px] ${
                                    isLow
                                      ? 'border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                                  }`}
                                />
                              </td>
                            );
                          })}

                          {/* Rata-rata Tugas */}
                          <td className="px-3 py-2 text-center font-semibold text-slate-800 dark:text-slate-100 bg-blue-50/40 dark:bg-blue-950/15">
                            {summary.avgTugas !== null ? summary.avgTugas : '-'}
                          </td>

                          {/* Nilai Sikap bawaan */}
                          <td className="px-2 py-1.5">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step="0.5"
                              value={sikapVal}
                              data-grade-cell={`${idx}-${columns.length}`}
                              onKeyDown={(e) => handleGridKeyDown(e, idx, columns.length)}
                              onChange={(e) => handleBuiltinSikapChange(s.id, e.target.value)}
                              aria-label={`${s.nama} Nilai Sikap`}
                              placeholder="0-100"
                              className={`w-full rounded-lg border px-2.5 py-2 text-center text-sm font-medium min-h-[40px] ${
                                isSikapLow
                                  ? 'border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                              }`}
                            />
                          </td>

                          {/* Hasil Akhir */}
                          <td
                            className={`px-4 py-2.5 text-right font-bold ${
                              belowKkm
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {finalVal !== null ? finalVal : '-'}
                            {belowKkm && <div className="text-[10px] font-medium">&lt; KKM</div>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
            </>
          )}
        </>
      )}

      {/* Modal Tambah Tugas / Penilaian */}
      <Modal
        open={addColOpen}
        title="Tambah Tugas / Kolom Penilaian"
        onClose={() => setAddColOpen(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAddColumn} className="space-y-4">
          <div>
            <label className={labelCls}>Jenis Penilaian</label>
            <div className="grid grid-cols-5 gap-1.5">
              {GRADE_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setNewCol({ ...newCol, jenis: t })}
                  className={`py-2.5 rounded-xl border text-xs font-semibold min-h-[42px] cursor-pointer ${
                    newCol.jenis === t
                      ? 'accent-soft-bg accent-border'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className={labelCls}>
              {newCol.jenis === 'Tugas' ? 'Nama Tugas *' : 'Judul Penilaian *'}
            </label>
            <input
              type="text"
              required
              value={newCol.judul}
              onChange={(e) => setNewCol({ ...newCol, judul: e.target.value })}
              placeholder={
                newCol.jenis === 'Tugas'
                  ? 'Contoh: Tugas 1 Pecahan / PR Bab 2 / Tugas Kelompok'
                  : `Contoh: ${newCol.jenis} 1`
              }
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>Tanggal</label>
            <input
              type="date"
              value={newCol.tanggal}
              onChange={(e) => setNewCol({ ...newCol, tanggal: e.target.value })}
              className={inputCls}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddColOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[44px] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer"
            >
              Tambahkan
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Isi Sikap Massal */}
      <Modal
        open={bulkSikapOpen}
        title="Isi Nilai Sikap Massal"
        onClose={() => setBulkSikapOpen(false)}
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleApplyBulkSikap} className="space-y-4">
          <div>
            <label className={labelCls}>Nilai Sikap (0–100)</label>
            <input
              type="number"
              min={0}
              max={100}
              step="0.5"
              required
              value={bulkSikapVal}
              onChange={(e) => setBulkSikapVal(e.target.value)}
              className={inputCls}
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={bulkSikapOnlyEmpty}
              onChange={(e) => setBulkSikapOnlyEmpty(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Hanya isi siswa yang nilai sikapnya masih kosong</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBulkSikapOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[44px] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer"
            >
              Terapkan
            </button>
          </div>
        </form>
      </Modal>

      <NilaiExcelModal
        open={excelModalOpen}
        onClose={() => setExcelModalOpen(false)}
        kelasId={kelasId}
        kelasName={activeKelasName}
        mapel={mapel}
        semester={semester}
        tahunAjaran={tahunAjaran}
        students={students}
        existingColumns={columns}
        onColumnEnsured={ensureImportedColumn}
      />
    </div>
  );
}

