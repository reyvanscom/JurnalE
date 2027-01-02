import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  RefreshCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { GradeType, Nilai, Pengaturan, Siswa } from '../../types';
import { formatDateShortId, nowISO, todayISO } from '../../utils/date';
import { exportToExcel, exportToPdf, exportToWord, type ExportTablePayload } from '../../utils/exportDocs';
import type { StudentGradeSummary } from '../../utils/grading';
import { cleanText, generateId, isSafeImageDataUrl, safeJsonParse } from '../../utils/security';
import { parsePerangkatList } from '../jurnal/PerangkatAjarPanel';
import { EmptyState, inputCls, labelCls, Modal } from '../ui/FeedbackOverlays';

const REMEDIAL_STORAGE_KEY = 'nilai_remedial_v1';
const DESKRIPSI_RAPOR_KEY = 'nilai_deskripsi_rapor_v1';
const BUILTIN_SIKAP_TITLE = 'Nilai Sikap';
const GRADE_TYPES: GradeType[] = ['Tugas', 'PH', 'UTS', 'UAS', 'Sikap'];

export interface RemedialRecord {
  id: string;
  kelas_id: string;
  mata_pelajaran: string;
  semester: 'Ganjil' | 'Genap';
  tahun_ajaran: string;
  siswa_id: string;
  jenis_kegiatan: 'Remedial' | 'Pengayaan';
  nilai_awal: number | null;
  nilai_remedial: number | null;
  bentuk_kegiatan: string;
  tanggal: string;
  tuntas: boolean;
  catatan: string;
  updated_at: string;
}

export function parseRemedialList(pengaturan: Pengaturan[]): RemedialRecord[] {
  const found = pengaturan.find((p) => p.kunci === REMEDIAL_STORAGE_KEY);
  if (!found?.nilai) return [];
  const parsed = safeJsonParse<RemedialRecord[]>(found.nilai);
  return Array.isArray(parsed) ? parsed : [];
}

function parseDeskripsiMap(pengaturan: Pengaturan[]): Record<string, string> {
  const found = pengaturan.find((p) => p.kunci === DESKRIPSI_RAPOR_KEY);
  if (!found?.nilai) return {};
  const parsed = safeJsonParse<Record<string, string>>(found.nilai);
  return parsed && typeof parsed === 'object' ? parsed : {};
}

function normName(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ');
}

interface ParsedImportRow {
  rowNum: number;
  nis: string;
  nama: string;
  nilai: number | null;
  matchedStudent: Siswa | null;
}

export function NilaiExcelModal({
  open,
  onClose,
  kelasId,
  kelasName,
  mapel,
  semester,
  tahunAjaran,
  students,
  existingColumns,
  onColumnEnsured,
}: {
  open: boolean;
  onClose: () => void;
  kelasId: string;
  kelasName: string;
  mapel: string;
  semester: 'Ganjil' | 'Genap';
  tahunAjaran: string;
  students: Siswa[];
  existingColumns: { key: string; jenis: GradeType; judul: string; tanggal: string }[];
  onColumnEnsured: (col: { key: string; jenis: GradeType; judul: string; tanggal: string }) => void;
}) {
  const { db, saveMany, toast } = useStore();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [selectedExistingKey, setSelectedExistingKey] = useState(existingColumns[0]?.key || '');
  const [jenis, setJenis] = useState<GradeType>('Tugas');
  const [judul, setJudul] = useState('');
  const [tanggal, setTanggal] = useState(todayISO());
  const [previewRows, setPreviewRows] = useState<ParsedImportRow[]>([]);
  const [fileName, setFileName] = useState('');

  useEffect(() => {
    if (open) {
      setPreviewRows([]);
      setFileName('');
      if (existingColumns.length > 0 && !selectedExistingKey) {
        setSelectedExistingKey(existingColumns[0].key);
      }
    }
  }, [open, existingColumns, selectedExistingKey]);

  const handleDownloadTemplate = async () => {
    const XLSX = await import('xlsx');
    const rows: (string | number)[][] = [
      ['No', 'NIS', 'Nama Siswa', 'Nilai', 'Catatan'],
      ...students.map((s, idx) => [idx + 1, s.nis || '', s.nama, '', '']),
    ];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [{ wch: 5 }, { wch: 15 }, { wch: 30 }, { wch: 10 }, { wch: 24 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template Nilai');
    XLSX.writeFile(
      wb,
      `template-nilai-${kelasName.replace(/\s+/g, '-')}-${mapel.replace(/\s+/g, '-') || 'mapel'}.xlsx`
    );
    toast('Template Excel berhasil diunduh.');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const XLSX = await import('xlsx');
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

      const byNis = new Map<string, Siswa>();
      const byNama = new Map<string, Siswa>();
      for (const s of students) {
        if (s.nis?.trim()) byNis.set(s.nis.trim().toLowerCase(), s);
        byNama.set(normName(s.nama), s);
      }

      const parsed: ParsedImportRow[] = [];
      rawRows.forEach((row, idx) => {
        const entries = Object.entries(row);
        const pick = (keys: string[]) => {
          for (const [k, v] of entries) {
            const lk = k.trim().toLowerCase();
            if (keys.some((p) => lk === p || lk.includes(p))) return String(v ?? '').trim();
          }
          return '';
        };
        const nis = pick(['nis', 'nisn']);
        const nama = pick(['nama siswa', 'nama lengkap', 'nama']);
        const rawScore = pick(['nilai', 'skor', 'score', 'angka']).replace(',', '.');
        if (!nis && !nama && !rawScore) return;
        const num = rawScore === '' ? null : Number(rawScore);
        const validNum =
          num !== null && !Number.isNaN(num) ? Math.max(0, Math.min(100, num)) : null;

        const matched =
          (nis ? byNis.get(nis.toLowerCase()) : undefined) ||
          (nama ? byNama.get(normName(nama)) : undefined) ||
          null;

        parsed.push({
          rowNum: idx + 2,
          nis,
          nama,
          nilai: validNum,
          matchedStudent: matched,
        });
      });

      setPreviewRows(parsed);
      setFileName(file.name);
      if (parsed.length === 0) {
        toast('Tidak ada baris data nilai yang terbaca dari file.', 'error');
      }
    } catch {
      toast('Gagal membaca file Excel/CSV. Pastikan format sesuai template.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const validMatches = previewRows.filter((r) => r.matchedStudent && r.nilai !== null);

  const handleImportCommit = () => {
    if (validMatches.length === 0) {
      toast('Tidak ada siswa cocok dengan nilai valid untuk diimpor.', 'error');
      return;
    }

    let targetJenis = jenis;
    let targetJudul = cleanText(judul, 80);
    let targetTanggal = tanggal;

    if (mode === 'existing') {
      const col = existingColumns.find((c) => c.key === selectedExistingKey);
      if (!col) {
        toast('Pilih kolom penilaian tujuan.', 'error');
        return;
      }
      targetJenis = col.jenis;
      targetJudul = col.judul;
      targetTanggal = col.tanggal;
    } else if (!targetJudul) {
      toast('Isi nama tugas / judul penilaian terlebih dahulu.', 'error');
      return;
    }

    const ts = nowISO();
    const existingByStudent = new Map<string, Nilai>();
    for (const n of db.Nilai) {
      if (
        n.kelas_id === kelasId &&
        n.mata_pelajaran === mapel &&
        n.semester === semester &&
        n.tahun_ajaran === tahunAjaran &&
        n.jenis === targetJenis &&
        n.judul === targetJudul &&
        (targetJudul === BUILTIN_SIKAP_TITLE || n.tanggal === targetTanggal)
      ) {
        existingByStudent.set(n.siswa_id, n);
      }
    }

    const batch: Nilai[] = [];
    for (const r of validMatches) {
      if (!r.matchedStudent || r.nilai === null) continue;
      const prev = existingByStudent.get(r.matchedStudent.id);
      batch.push({
        id: prev ? prev.id : generateId(),
        kelas_id: kelasId,
        mata_pelajaran: mapel,
        semester,
        tahun_ajaran: tahunAjaran,
        jenis: targetJenis,
        judul: targetJudul,
        tanggal: targetTanggal,
        siswa_id: r.matchedStudent.id,
        nilai: r.nilai,
        created_at: prev ? prev.created_at : ts,
        updated_at: ts,
      });
    }

    saveMany('Nilai', batch, true);
    if (!(targetJenis === 'Sikap' && targetJudul === BUILTIN_SIKAP_TITLE)) {
      onColumnEnsured({
        key: `${targetJenis}::${targetJudul}::${targetTanggal}`,
        jenis: targetJenis,
        judul: targetJudul,
        tanggal: targetTanggal,
      });
    }
    toast(`${batch.length} nilai berhasil diimpor ke "${targetJudul}".`);
    onClose();
  };

  return (
    <Modal
      open={open}
      title="Impor Nilai dari Excel / CSV"
      subtitle={`${kelasName} · ${mapel} · ${semester}`}
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Step 1: Download Template */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              1. Unduh Template Nilai ({students.length} siswa)
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Berisi NIS &amp; Nama Siswa kelas aktif agar pencocokan data akurat.
            </div>
          </div>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            disabled={students.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Template</span>
          </button>
        </div>

        {/* Step 2: Target Kolom */}
        <div className="space-y-3">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            2. Pilih Kolom Penilaian Tujuan
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMode('new')}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                mode === 'new'
                  ? 'accent-soft-bg accent-border'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              Buat Kolom Baru
            </button>
            {existingColumns.length > 0 && (
              <button
                type="button"
                onClick={() => setMode('existing')}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                  mode === 'existing'
                    ? 'accent-soft-bg accent-border'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                Perbarui Kolom yang Ada
              </button>
            )}
          </div>

          {mode === 'existing' ? (
            <div>
              <label className={labelCls}>Kolom Penilaian</label>
              <select
                value={selectedExistingKey}
                onChange={(e) => setSelectedExistingKey(e.target.value)}
                className={inputCls}
              >
                {existingColumns.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.judul} ({c.jenis} · {formatDateShortId(c.tanggal)})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelCls}>Jenis</label>
                <select
                  value={jenis}
                  onChange={(e) => setJenis(e.target.value as GradeType)}
                  className={inputCls}
                >
                  {GRADE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Judul Penilaian *</label>
                <input
                  type="text"
                  value={judul}
                  onChange={(e) => setJudul(e.target.value)}
                  placeholder="Contoh: PH 1 / Tugas Bab 2"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Tanggal</label>
                <input
                  type="date"
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          )}
        </div>

        {/* Step 3: Upload File */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            3. Unggah File Excel (.xlsx / .csv)
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-dashed border-blue-400 dark:border-blue-700 bg-blue-50/50 dark:bg-blue-950/30 text-xs font-semibold text-blue-700 dark:text-sky-300 hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>{fileName ? `Ganti File (${fileName})` : 'Pilih File Excel / CSV'}</span>
            </button>
            {previewRows.length > 0 && (
              <span className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                Terbaca {previewRows.length} baris ·{' '}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {validMatches.length} cocok &amp; siap disimpan
                </strong>
              </span>
            )}
          </div>
        </div>

        {/* Pratinjau */}
        {previewRows.length > 0 && (
          <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-50 dark:bg-slate-800 sticky top-0">
                <tr>
                  <th className="px-3 py-2 font-semibold">NIS</th>
                  <th className="px-3 py-2 font-semibold">Nama di File</th>
                  <th className="px-3 py-2 font-semibold">Cocok dengan</th>
                  <th className="px-3 py-2 font-semibold text-right">Nilai</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                {previewRows.slice(0, 50).map((r) => (
                  <tr key={r.rowNum}>
                    <td className="px-3 py-1.5 text-slate-500">{r.nis || '-'}</td>
                    <td className="px-3 py-1.5">{r.nama || '-'}</td>
                    <td className="px-3 py-1.5">
                      {r.matchedStudent ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                          {r.matchedStudent.nama}
                        </span>
                      ) : (
                        <span className="text-rose-600 dark:text-rose-400">Tidak ditemukan</span>
                      )}
                    </td>
                    <td className="px-3 py-1.5 text-right font-semibold">
                      {r.nilai !== null ? r.nilai : <span className="text-slate-400">Kosong</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[42px] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleImportCommit}
            disabled={validMatches.length === 0}
            className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer disabled:opacity-50"
          >
            Simpan {validMatches.length > 0 ? `(${validMatches.length})` : ''} Nilai
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function NilaiRemedialPanel({
  kelasId,
  kelasName,
  mapel,
  semester,
  tahunAjaran,
  students,
  scopedGrades,
  studentSummaries,
}: {
  kelasId: string;
  kelasName: string;
  mapel: string;
  semester: 'Ganjil' | 'Genap';
  tahunAjaran: string;
  students: Siswa[];
  scopedGrades: Nilai[];
  studentSummaries: StudentGradeSummary[];
}) {
  const { db, profile, settings, saveRecord, setSetting, toast, isPro, openAktivasiPro } = useStore();
  const [filterMode, setFilterMode] = useState<'remedial' | 'pengayaan'>('remedial');
  const [applyModal, setApplyModal] = useState<{
    student: Siswa;
    remedialScore: number;
    targetGradeId: string;
    capToKkm: boolean;
    catatan: string;
    bentuk: string;
  } | null>(null);

  const allRecords = useMemo(() => parseRemedialList(db.Pengaturan), [db.Pengaturan]);
  const [drafts, setDrafts] = useState<
    Record<string, { nilai: string; bentuk: string; tanggal: string; catatan: string }>
  >({});

  const scopedRecordMap = useMemo(() => {
    const map = new Map<string, RemedialRecord>();
    for (const r of allRecords) {
      if (
        r.kelas_id === kelasId &&
        r.mata_pelajaran === mapel &&
        r.semester === semester &&
        r.tahun_ajaran === tahunAjaran
      ) {
        map.set(r.siswa_id, r);
      }
    }
    return map;
  }, [allRecords, kelasId, mapel, semester, tahunAjaran]);

  const rows = useMemo(() => {
    return students
      .map((s, idx) => {
        const sum = studentSummaries[idx];
        const grades = scopedGrades.filter((g) => g.siswa_id === s.id);
        const lowGrades = grades.filter((g) => Number(g.nilai) < settings.kkm);
        const needsRemedial =
          (sum.nilaiAkhir !== null && sum.nilaiAkhir < settings.kkm) || lowGrades.length > 0;
        const saved = scopedRecordMap.get(s.id);
        return { student: s, sum, grades, lowGrades, needsRemedial, saved };
      })
      .filter((row) =>
        filterMode === 'remedial'
          ? row.needsRemedial || row.saved?.jenis_kegiatan === 'Remedial'
          : !row.needsRemedial && row.sum.nilaiAkhir !== null && row.sum.nilaiAkhir >= settings.kkm
      );
  }, [students, studentSummaries, scopedGrades, settings.kkm, scopedRecordMap, filterMode]);

  const getDraft = (siswaId: string, saved?: RemedialRecord) => {
    if (drafts[siswaId]) return drafts[siswaId];
    return {
      nilai: saved?.nilai_remedial !== null && saved?.nilai_remedial !== undefined ? String(saved.nilai_remedial) : '',
      bentuk:
        saved?.bentuk_kegiatan ||
        (filterMode === 'remedial' ? 'Tes / Tugas Ulang' : 'Soal Tantangan / Pengayaan'),
      tanggal: saved?.tanggal || todayISO(),
      catatan: saved?.catatan || '',
    };
  };

  const updateDraft = (
    siswaId: string,
    patch: Partial<{ nilai: string; bentuk: string; tanggal: string; catatan: string }>,
    saved?: RemedialRecord
  ) => {
    const cur = getDraft(siswaId, saved);
    setDrafts((prev) => ({ ...prev, [siswaId]: { ...cur, ...patch } }));
  };

  const saveRemedialRecord = (
    s: Siswa,
    nilaiAwal: number | null,
    override?: Partial<RemedialRecord>
  ) => {
    const saved = scopedRecordMap.get(s.id);
    const d = getDraft(s.id, saved);
    const remNum = d.nilai.trim() === '' ? null : Math.max(0, Math.min(100, Number(d.nilai)));
    if (d.nilai.trim() !== '' && Number.isNaN(remNum)) {
      toast('Masukkan angka nilai 0–100.', 'error');
      return;
    }

    const nextRec: RemedialRecord = {
      id: saved?.id || generateId(),
      kelas_id: kelasId,
      mata_pelajaran: mapel,
      semester,
      tahun_ajaran: tahunAjaran,
      siswa_id: s.id,
      jenis_kegiatan: filterMode === 'remedial' ? 'Remedial' : 'Pengayaan',
      nilai_awal: nilaiAwal,
      nilai_remedial: remNum,
      bentuk_kegiatan: cleanText(d.bentuk, 80) || (filterMode === 'remedial' ? 'Remedial' : 'Pengayaan'),
      tanggal: d.tanggal || todayISO(),
      tuntas:
        override?.tuntas ??
        (filterMode === 'pengayaan' || (remNum !== null && remNum >= settings.kkm)),
      catatan: cleanText(d.catatan, 200),
      updated_at: nowISO(),
      ...override,
    };

    const nextAll = [
      ...allRecords.filter(
        (r) =>
          !(
            r.kelas_id === kelasId &&
            r.mata_pelajaran === mapel &&
            r.semester === semester &&
            r.tahun_ajaran === tahunAjaran &&
            r.siswa_id === s.id
          )
      ),
      nextRec,
    ];
    setSetting(REMEDIAL_STORAGE_KEY, JSON.stringify(nextAll));
    toast(`Catatan ${nextRec.jenis_kegiatan} ${s.nama} disimpan.`);
  };

  const openApplyGrade = (s: Siswa, lowGrades: Nilai[], saved?: RemedialRecord) => {
    const d = getDraft(s.id, saved);
    const num = Number(d.nilai);
    if (d.nilai.trim() === '' || Number.isNaN(num)) {
      toast('Isi skor hasil remedial terlebih dahulu sebelum diterapkan ke nilai.', 'error');
      return;
    }
    const target =
      [...lowGrades].sort((a, b) => Number(a.nilai) - Number(b.nilai))[0] ||
      scopedGrades.find((g) => g.siswa_id === s.id);

    setApplyModal({
      student: s,
      remedialScore: Math.max(0, Math.min(100, num)),
      targetGradeId: target?.id || 'NEW_PH_REMEDIAL',
      capToKkm: true,
      catatan: d.catatan,
      bentuk: d.bentuk,
    });
  };

  const handleConfirmApplyGrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyModal) return;
    const ts = nowISO();
    const finalScore = applyModal.capToKkm
      ? Math.min(applyModal.remedialScore, settings.kkm)
      : applyModal.remedialScore;

    if (applyModal.targetGradeId === 'NEW_PH_REMEDIAL') {
      saveRecord(
        'Nilai',
        {
          id: generateId(),
          kelas_id: kelasId,
          mata_pelajaran: mapel,
          semester,
          tahun_ajaran: tahunAjaran,
          jenis: 'PH',
          judul: 'Nilai Remedial',
          tanggal: todayISO(),
          siswa_id: applyModal.student.id,
          nilai: finalScore,
          created_at: ts,
          updated_at: ts,
        },
        true
      );
    } else {
      const target = scopedGrades.find((g) => g.id === applyModal.targetGradeId);
      if (target) {
        saveRecord(
          'Nilai',
          {
            ...target,
            nilai: Math.max(Number(target.nilai), finalScore),
            updated_at: ts,
          },
          true
        );
      }
    }

    saveRemedialRecord(applyModal.student, null, {
      tuntas: finalScore >= settings.kkm,
      nilai_remedial: applyModal.remedialScore,
    });
    setApplyModal(null);
    toast(`Nilai remedial ${applyModal.student.nama} (${finalScore}) diterapkan ke Daftar Nilai.`);
  };

  const buildExportPayload = (): ExportTablePayload => {
    const title =
      filterMode === 'remedial'
        ? `Daftar Remedial Kelas ${kelasName} — ${mapel}`
        : `Daftar Pengayaan Kelas ${kelasName} — ${mapel}`;
    return {
      title,
      schoolName: profile?.nama_sekolah || 'Sekolah',
      teacherName: profile?.nama_lengkap || profile?.nama_panggilan || 'Guru',
      teacherNip: settings.nip_guru,
      principalName: settings.nama_ks,
      principalNip: settings.nip_ks,
      logoDataUrl: isSafeImageDataUrl(settings.logo_sekolah) ? settings.logo_sekolah : undefined,
      periodLabel: `Semester ${semester} · TA ${tahunAjaran} · KKM ${settings.kkm}`,
      headers: ['No', 'Nama Siswa', 'Nilai Akhir', 'Nilai Remedial', 'Bentuk Kegiatan', 'Tanggal', 'Status', 'Catatan'],
      rows: rows.map((r, i) => {
        const d = getDraft(r.student.id, r.saved);
        return [
          i + 1,
          r.student.nama,
          r.sum.nilaiAkhir ?? '-',
          d.nilai || '-',
          d.bentuk,
          formatDateShortId(d.tanggal),
          r.saved?.tuntas ? 'Tuntas' : filterMode === 'pengayaan' ? 'Pengayaan' : 'Belum Tuntas',
          d.catatan || '-',
        ];
      }),
      filenameBase: `${filterMode}-${kelasName.replace(/\s+/g, '-')}-${todayISO()}`,
      paperSize: 'A4',
      orientation: 'landscape',
      fitMode: 'one-page',
    };
  };

  return (
    <div className="space-y-4">
      <div className="surface-card rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterMode('remedial')}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap ${
              filterMode === 'remedial'
                ? 'bg-blue-600 text-white'
                : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            Siswa Remedial (&lt; KKM {settings.kkm})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('pengayaan')}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap ${
              filterMode === 'pengayaan'
                ? 'bg-blue-600 text-white'
                : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            Siswa Pengayaan (&ge; KKM {settings.kkm})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!isPro) {
                openAktivasiPro();
                return;
              }
              exportToExcel(buildExportPayload());
              toast('Excel remedial/pengayaan diunduh.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            {isPro ? <FileSpreadsheet className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isPro) {
                openAktivasiPro();
                return;
              }
              void exportToWord(buildExportPayload()).then(() =>
                toast('Word remedial/pengayaan diunduh.')
              );
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            {isPro ? <FileText className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>Word</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isPro) {
                openAktivasiPro();
                return;
              }
              exportToPdf(buildExportPayload());
              toast('PDF remedial/pengayaan diunduh.');
            }}
            className="accent-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            {isPro ? <FileText className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>PDF</span>
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="w-5 h-5" />}
          title={
            filterMode === 'remedial'
              ? 'Tidak ada siswa di bawah KKM'
              : 'Belum ada siswa dengan nilai tuntas'
          }
          description={
            filterMode === 'remedial'
              ? `Seluruh siswa yang memiliki nilai di ${kelasName} telah memenuhi KKM ${settings.kkm}.`
              : 'Isi nilai tugas/PH/UTS/UAS terlebih dahulu agar siswa yang siap pengayaan terdeteksi otomatis.'
          }
        />
      ) : (
        <div className="space-y-3">
          {rows.map(({ student: s, sum, lowGrades, saved }) => {
            const d = getDraft(s.id, saved);
            return (
              <div key={s.id} className="surface-card rounded-2xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {s.nama}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                      Hasil Akhir:{' '}
                      <strong
                        className={
                          sum.nilaiAkhir !== null && sum.nilaiAkhir < settings.kkm
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }
                      >
                        {sum.nilaiAkhir ?? '-'}
                      </strong>
                      {lowGrades.length > 0 && (
                        <span>
                          {' · '}Komponen &lt; KKM:{' '}
                          {lowGrades.map((g) => `${g.judul} (${g.nilai})`).join(', ')}
                        </span>
                      )}
                      {saved?.tuntas && (
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                          {' · '}Tuntas Remedial
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <div>
                    <label className={labelCls}>
                      {filterMode === 'remedial' ? 'Nilai Remedial' : 'Skor Tambahan (opsional)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={d.nilai}
                      onChange={(e) => updateDraft(s.id, { nilai: e.target.value }, saved)}
                      placeholder="0–100"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Bentuk Kegiatan</label>
                    <input
                      type="text"
                      value={d.bentuk}
                      onChange={(e) => updateDraft(s.id, { bentuk: e.target.value }, saved)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Tanggal</label>
                    <input
                      type="date"
                      value={d.tanggal}
                      onChange={(e) => updateDraft(s.id, { tanggal: e.target.value }, saved)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Catatan Guru</label>
                    <input
                      type="text"
                      value={d.catatan}
                      onChange={(e) => updateDraft(s.id, { catatan: e.target.value }, saved)}
                      placeholder="Progress siswa..."
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => saveRemedialRecord(s, sum.nilaiAkhir)}
                    className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Simpan Catatan
                  </button>
                  {filterMode === 'remedial' && (
                    <button
                      type="button"
                      onClick={() => openApplyGrade(s, lowGrades, saved)}
                      className="accent-btn px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      Terapkan ke Nilai
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Terapkan Remedial ke Nilai */}
      <Modal
        open={Boolean(applyModal)}
        title={`Terapkan Nilai Remedial — ${applyModal?.student.nama || ''}`}
        onClose={() => setApplyModal(null)}
        maxWidth="max-w-md"
      >
        {applyModal && (
          <form onSubmit={handleConfirmApplyGrade} className="space-y-4">
            <div>
              <label className={labelCls}>Perbarui Komponen Nilai</label>
              <select
                value={applyModal.targetGradeId}
                onChange={(e) => setApplyModal({ ...applyModal, targetGradeId: e.target.value })}
                className={inputCls}
              >
                {scopedGrades
                  .filter((g) => g.siswa_id === applyModal.student.id)
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.judul} ({g.jenis}) — nilai saat ini: {g.nilai}
                    </option>
                  ))}
                <option value="NEW_PH_REMEDIAL">+ Tambah Kolom PH "Nilai Remedial"</option>
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={applyModal.capToKkm}
                onChange={(e) => setApplyModal({ ...applyModal, capToKkm: e.target.checked })}
              />
              <span>
                Batas maksimal nilai akhir remedial sesuai KKM ({settings.kkm})
              </span>
            </label>

            <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 p-3 text-xs text-slate-700 dark:text-slate-200 tabular-nums">
              Nilai yang akan disimpan:{' '}
              <strong>
                {applyModal.capToKkm
                  ? Math.min(applyModal.remedialScore, settings.kkm)
                  : applyModal.remedialScore}
              </strong>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setApplyModal(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium cursor-pointer"
              >
                Batal
              </button>
              <button type="submit" className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium cursor-pointer">
                Terapkan Sekarang
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function NilaiDeskripsiRaporPanel({
  kelasId,
  kelasName,
  mapel,
  semester,
  tahunAjaran,
  students,
  studentSummaries,
}: {
  kelasId: string;
  kelasName: string;
  mapel: string;
  semester: 'Ganjil' | 'Genap';
  tahunAjaran: string;
  students: Siswa[];
  studentSummaries: StudentGradeSummary[];
}) {
  const { db, profile, settings, setSetting, toast, isPro, openAktivasiPro } = useStore();
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const savedMap = useMemo(() => parseDeskripsiMap(db.Pengaturan), [db.Pengaturan]);
  const makeKey = (siswaId: string) =>
    `${semester}::${tahunAjaran.trim()}::${kelasId}::${mapel.trim()}::${siswaId}`;

  const topicList = useMemo(() => {
    const normMapel = mapel.trim().toLowerCase();
    const tpTopics = parsePerangkatList(db.Pengaturan)
      .filter(
        (it) =>
          (!it.kelas_id || it.kelas_id === kelasId) &&
          (!normMapel || it.mata_pelajaran.trim().toLowerCase() === normMapel) &&
          it.semester === semester
      )
      .map((it) => it.materi.trim())
      .filter(Boolean);

    const journalTopics = db.Jurnal.filter(
      (j) =>
        j.kelas_id === kelasId &&
        (!normMapel || j.mata_pelajaran.trim().toLowerCase() === normMapel)
    )
      .map((j) => j.materi.trim())
      .filter(Boolean);

    return Array.from(new Set([...tpTopics, ...journalTopics])).slice(0, 3);
  }, [db.Pengaturan, db.Jurnal, kelasId, mapel, semester]);

  const buildAutoDescription = (nama: string, sum: StudentGradeSummary): string => {
    const materiPhrase =
      topicList.length > 0 ? topicList.join(', ') : `materi pokok ${mapel || 'pelajaran'}`;
    const score = sum.nilaiAkhir;
    const kkm = settings.kkm;
    const attitudeNote =
      sum.avgSikap !== null && sum.avgSikap >= 85
        ? 'menunjukkan sikap belajar yang sangat baik dan tekun'
        : sum.avgSikap !== null && sum.avgSikap >= kkm
          ? 'menunjukkan sikap belajar yang baik'
          : 'perlu penguatan konsistensi belajar';

    if (score === null) {
      return `${nama} belum memiliki nilai akhir lengkap pada mata pelajaran ${mapel}; lengkapi nilai tugas atau evaluasi untuk menyusun deskripsi capaian kompetensi.`;
    }
    if (score >= 90) {
      return `Menunjukkan penguasaan sangat baik pada ${materiPhrase} (nilai akhir ${score}), serta ${attitudeNote} selama pembelajaran ${mapel}.`;
    }
    if (score >= kkm) {
      return `Menunjukkan penguasaan baik pada ${materiPhrase} (nilai akhir ${score}) dan telah melampaui KKTP (${kkm}), serta ${attitudeNote}.`;
    }
    return `Perlu bimbingan dan pendampingan lebih lanjut dalam memahami ${materiPhrase} agar dapat mencapai KKTP (${kkm}); capaian saat ini ${score} dengan kehadiran ${sum.kehadiran ?? '-'}%.`;
  };

  const handleGenerateAll = (onlyEmpty: boolean) => {
    const next = { ...savedMap };
    let count = 0;
    students.forEach((s, idx) => {
      const k = makeKey(s.id);
      if (onlyEmpty && next[k]?.trim()) return;
      next[k] = buildAutoDescription(s.nama, studentSummaries[idx]);
      count += 1;
    });
    setSetting(DESKRIPSI_RAPOR_KEY, JSON.stringify(next));
    toast(`${count} deskripsi capaian rapor berhasil disusun.`);
  };

  const handleChangeText = (siswaId: string, text: string) => {
    const k = makeKey(siswaId);
    const next = { ...savedMap, [k]: text };
    setSetting(DESKRIPSI_RAPOR_KEY, JSON.stringify(next));
  };

  const handleCopy = async (siswaId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(siswaId);
      setTimeout(() => setCopiedId((cur) => (cur === siswaId ? null : cur)), 1500);
    } catch {
      toast('Tidak dapat menyalin otomatis, silakan salin manual.', 'info');
    }
  };

  const buildPayload = (): ExportTablePayload => ({
    title: `Deskripsi Capaian Kompetensi Rapor — ${kelasName} (${mapel})`,
    schoolName: profile?.nama_sekolah || 'Sekolah',
    teacherName: profile?.nama_lengkap || profile?.nama_panggilan || 'Guru',
    teacherNip: settings.nip_guru,
    principalName: settings.nama_ks,
    principalNip: settings.nip_ks,
    logoDataUrl: isSafeImageDataUrl(settings.logo_sekolah) ? settings.logo_sekolah : undefined,
    periodLabel: `Semester ${semester} · TA ${tahunAjaran} · KKM ${settings.kkm}`,
    headers: ['No', 'NIS', 'Nama Siswa', 'Nilai Akhir', 'Predikat', 'Deskripsi Capaian Kompetensi'],
    rows: students.map((s, idx) => {
      const sum = studentSummaries[idx];
      const text = savedMap[makeKey(s.id)] ?? buildAutoDescription(s.nama, sum);
      const val = sum.nilaiAkhir;
      const pred =
        val === null
          ? '-'
          : val >= 90
            ? 'Sangat Baik'
            : val >= settings.kkm
              ? 'Baik'
              : 'Perlu Bimbingan';
      return [idx + 1, s.nis || '-', s.nama, val ?? '-', pred, text];
    }),
    filenameBase: `deskripsi-rapor-${kelasName.replace(/\s+/g, '-')}-${todayISO()}`,
    paperSize: 'A4',
    orientation: 'landscape',
    fitMode: 'one-page',
  });

  if (students.length === 0) {
    return (
      <EmptyState
        icon={<Sparkles className="w-5 h-5" />}
        title="Belum ada siswa di kelas ini"
        description="Pilih kelas yang memiliki siswa aktif untuk menyusun draf deskripsi e-Rapor."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="surface-card rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            Draf Deskripsi Otomatis e-Rapor ({topicList.length} materi dari TP/Jurnal)
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Menggabungkan Nilai Akhir, KKTP ({settings.kkm}), Sikap, dan materi TP/Jurnal kelas ini.
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleGenerateAll(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Isi yang Kosong</span>
          </button>
          <button
            type="button"
            onClick={() => handleGenerateAll(false)}
            className="accent-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Generate Semua Draf</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isPro) {
                openAktivasiPro();
                return;
              }
              exportToExcel(buildPayload());
              toast('Excel deskripsi rapor diunduh.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            {isPro ? <FileSpreadsheet className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isPro) {
                openAktivasiPro();
                return;
              }
              void exportToWord(buildPayload()).then(() =>
                toast('Word deskripsi rapor diunduh.')
              );
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            {isPro ? <FileText className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>Word</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isPro) {
                openAktivasiPro();
                return;
              }
              exportToPdf(buildPayload());
              toast('PDF deskripsi rapor diunduh.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            {isPro ? <FileText className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5 text-amber-500" />}
            <span>PDF</span>
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {students.map((s, idx) => {
          const sum = studentSummaries[idx];
          const k = makeKey(s.id);
          const value = savedMap[k] ?? buildAutoDescription(s.nama, sum);
          const belowKkm = sum.nilaiAkhir !== null && sum.nilaiAkhir < settings.kkm;
          return (
            <div key={s.id} className="surface-card rounded-2xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {s.nama}
                  </span>
                  <span className="ml-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Nilai Akhir:{' '}
                    <strong
                      className={
                        belowKkm
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }
                    >
                      {sum.nilaiAkhir ?? '-'}
                    </strong>
                    {' · '}Hadir {sum.kehadiran ?? '-'}%
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleChangeText(s.id, buildAutoDescription(s.nama, sum))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Reset Draf</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy(s.id, value)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 text-xs font-semibold text-blue-600 dark:text-sky-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer"
                  >
                    {copiedId === s.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedId === s.id ? 'Tersalin' : 'Salin'}</span>
                  </button>
                </div>
              </div>
              <textarea
                rows={2}
                value={value}
                onChange={(e) => handleChangeText(s.id, e.target.value)}
                className={inputCls}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
