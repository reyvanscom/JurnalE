import { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCheck,
  Copy,
  Download,
  Edit3,
  Lock,
  Plus,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  ATTENDANCE_META,
  type AbsensiEkstra,
  type AttendanceStatus,
  type Ekstrakurikuler,
  type Siswa,
} from '../../types';
import { formatDateShortId, nowISO, todayISO } from '../../utils/date';
import {
  exportToExcel,
  exportToPdf,
  exportToWord,
  type ExportTablePayload,
} from '../../utils/exportDocs';
import { cleanText, generateId, isSafeImageDataUrl, safeJsonParse } from '../../utils/security';
import { EmptyState, inputCls, labelCls, Modal } from '../ui/FeedbackOverlays';

function readJsonSetting<T>(
  pengaturan: { kunci: string; nilai: string }[],
  key: string,
  fallback: T
): T {
  const found = pengaturan.find((p) => p.kunci === key);
  if (!found || !found.nilai) return fallback;
  return safeJsonParse<T>(found.nilai) ?? fallback;
}

export function useEkstraExportMeta() {
  const { profile, settings } = useStore();
  return {
    schoolName: profile?.nama_sekolah || 'Sekolah',
    teacherName: profile?.nama_lengkap || profile?.nama_panggilan || 'Pembina Ekstrakurikuler',
    teacherNip: settings.nip_guru,
    principalName: settings.nama_ks,
    principalNip: settings.nip_ks,
    logoDataUrl: isSafeImageDataUrl(settings.logo_sekolah) ? settings.logo_sekolah : undefined,
    semester: settings.semester_aktif,
    tahunAjaran: settings.tahun_ajaran_aktif,
  };
}

export function EkstraExportButtons({
  payload,
  label,
}: {
  payload: ExportTablePayload;
  label: string;
}) {
  const { toast, isPro, openAktivasiPro } = useStore();
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => {
          if (!isPro) {
            openAktivasiPro();
            return;
          }
          exportToExcel(payload);
          toast(`${label} (.xlsx) diunduh.`);
        }}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium min-h-[38px] cursor-pointer whitespace-nowrap"
      >
        {isPro ? <Download className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5 text-amber-500" />}
        <span>Excel</span>
      </button>
      <button
        type="button"
        onClick={() => {
          if (!isPro) {
            openAktivasiPro();
            return;
          }
          void exportToWord(payload).then(() => toast(`${label} (.docx) diunduh.`));
        }}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium min-h-[38px] cursor-pointer whitespace-nowrap"
      >
        {isPro ? <Download className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5 text-amber-500" />}
        <span>Word</span>
      </button>
      <button
        type="button"
        onClick={() => {
          if (!isPro) {
            openAktivasiPro();
            return;
          }
          exportToPdf(payload);
          toast(`${label} (.pdf) diunduh.`);
        }}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium min-h-[38px] cursor-pointer whitespace-nowrap"
      >
        {isPro ? <Download className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5 text-amber-500" />}
        <span>PDF</span>
      </button>
    </div>
  );
}

/* ============================================================
 * 1. PROGRAM KERJA EKSTRAKURIKULER
 * ============================================================ */
export interface EkstraProgramItem {
  id: string;
  nama: string;
  waktu: string;
  tujuan: string;
  pj: string;
  status: 'Terencana' | 'Berjalan' | 'Selesai';
}

export function EkstraProgramPanel({ ekstra }: { ekstra: Ekstrakurikuler }) {
  const { db, setSetting, askConfirm, toast } = useStore();
  const meta = useEkstraExportMeta();
  const key = `ekstra_program_${ekstra.id}`;

  const items = useMemo(
    () => readJsonSetting<EkstraProgramItem[]>(db.Pengaturan, key, []),
    [db.Pengaturan, key]
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EkstraProgramItem | null>(null);
  const [form, setForm] = useState<Omit<EkstraProgramItem, 'id'>>({
    nama: '',
    waktu: '',
    tujuan: '',
    pj: meta.teacherName,
    status: 'Terencana',
  });

  const openAdd = () => {
    setEditing(null);
    setForm({
      nama: '',
      waktu: '',
      tujuan: '',
      pj: meta.teacherName,
      status: 'Terencana',
    });
    setModalOpen(true);
  };

  const openEdit = (it: EkstraProgramItem) => {
    setEditing(it);
    setForm({
      nama: it.nama,
      waktu: it.waktu,
      tujuan: it.tujuan,
      pj: it.pj,
      status: it.status,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const nama = cleanText(form.nama, 150);
    if (!nama) return;
    const rec: EkstraProgramItem = {
      id: editing ? editing.id : generateId(),
      nama,
      waktu: cleanText(form.waktu, 80),
      tujuan: cleanText(form.tujuan, 300),
      pj: cleanText(form.pj, 100),
      status: form.status,
    };
    const next = editing ? items.map((x) => (x.id === editing.id ? rec : x)) : [...items, rec];
    setSetting(key, JSON.stringify(next));
    toast('Program kerja ekstrakurikuler disimpan.');
    setModalOpen(false);
  };

  const loadStarterProgram = () => {
    const starter: EkstraProgramItem[] = [
      {
        id: generateId(),
        nama: `Sosialisasi & Pendaftaran Anggota Baru ${ekstra.nama_kegiatan}`,
        waktu: 'Awal Semester / Juli',
        tujuan: 'Menjaring peserta didik yang berminat serta pembentukan pengurus.',
        pj: meta.teacherName,
        status: 'Selesai',
      },
      {
        id: generateId(),
        nama: `Latihan Rutin Mingguan (${ekstra.hari})`,
        waktu: 'Setiap Minggu (Semester Ganjil & Genap)',
        tujuan: 'Meningkatkan keterampilan dasar, disiplin, dan kerja sama peserta.',
        pj: meta.teacherName,
        status: 'Berjalan',
      },
      {
        id: generateId(),
        nama: 'Evaluasi Keterampilan & Penilaian Semester',
        waktu: 'Akhir Semester',
        tujuan: 'Menilai capaian peserta sebagai dasar nilai rapor ekstrakurikuler.',
        pj: meta.teacherName,
        status: 'Terencana',
      },
      {
        id: generateId(),
        nama: `Partisipasi Lomba / Pentas / Uji Kompetensi ${ekstra.nama_kegiatan}`,
        waktu: 'Semester Genap',
        tujuan: 'Mengembangkan kepercayaan diri dan prestasi tingkat sekolah/daerah.',
        pj: meta.teacherName,
        status: 'Terencana',
      },
    ];
    setSetting(key, JSON.stringify([...items, ...starter]));
    toast('Contoh program kerja berhasil ditambahkan.');
  };

  const payload: ExportTablePayload = {
    title: `Program Kerja Ekstrakurikuler ${ekstra.nama_kegiatan}`,
    schoolName: meta.schoolName,
    teacherName: meta.teacherName,
    teacherNip: meta.teacherNip,
    principalName: meta.principalName,
    principalNip: meta.principalNip,
    logoDataUrl: meta.logoDataUrl,
    periodLabel: `Semester ${meta.semester} · TA ${meta.tahunAjaran}`,
    headers: ['No', 'Program / Kegiatan', 'Target Waktu', 'Tujuan / Indikator', 'Penanggung Jawab', 'Status'],
    rows: items.map((it, idx) => [
      idx + 1,
      it.nama,
      it.waktu || '-',
      it.tujuan || '-',
      it.pj || '-',
      it.status,
    ]),
    filenameBase: `program-kerja-${ekstra.nama_kegiatan.replace(/\s+/g, '-')}`,
    paperSize: 'A4',
    orientation: 'landscape',
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <EkstraExportButtons payload={payload} label="Program Kerja" />
        <div className="flex flex-wrap items-center gap-2">
          {items.length === 0 && (
            <button
              type="button"
              onClick={loadStarterProgram}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[42px] cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Isi Contoh Program</span>
            </button>
          )}
          <button
            type="button"
            onClick={openAdd}
            className="accent-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Program</span>
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-5 h-5" />}
          title="Belum ada program kerja"
          description="Susun rencana kerja semesteran untuk kegiatan ekstrakurikuler atau gunakan contoh program kerja."
          actionLabel="Tambah Program"
          onAction={openAdd}
        />
      ) : (
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-2.5">Program Kerja</th>
                  <th className="px-3 py-2.5">Target Waktu</th>
                  <th className="px-3 py-2.5">Tujuan / Indikator</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((it) => (
                  <tr key={it.id}>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                      <div>{it.nama}</div>
                      {it.pj && (
                        <div className="text-[11px] font-normal text-slate-500 mt-0.5">
                          PJ: {it.pj}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {it.waktu || '-'}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-300 max-w-xs">
                      {it.tujuan || '-'}
                    </td>
                    <td className="px-3 py-3 text-xs font-medium">
                      <span
                        className={
                          it.status === 'Selesai'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : it.status === 'Berjalan'
                              ? 'text-blue-700 dark:text-sky-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }
                      >
                        {it.status}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(it)}
                        className="p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                        aria-label={`Edit ${it.nama}`}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          askConfirm({
                            title: 'Hapus program kerja?',
                            message: `"${it.nama}" akan dihapus.`,
                            confirmLabel: 'Hapus',
                            destructive: true,
                            onConfirm: () => {
                              setSetting(
                                key,
                                JSON.stringify(items.filter((x) => x.id !== it.id))
                              );
                              toast('Program kerja dihapus.');
                            },
                          })
                        }
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label={`Hapus ${it.nama}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Program Kerja' : 'Tambah Program Kerja'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className={labelCls}>Nama Program / Kegiatan *</label>
            <input
              type="text"
              required
              value={form.nama}
              onChange={(e) => setForm({ ...form, nama: e.target.value })}
              placeholder="Contoh: Latihan Persiapan Lomba Tingkat Kecamatan"
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Target Waktu</label>
              <input
                type="text"
                value={form.waktu}
                onChange={(e) => setForm({ ...form, waktu: e.target.value })}
                placeholder="Mis. Agustus – Oktober"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Status</label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as EkstraProgramItem['status'] })
                }
                className={inputCls}
              >
                <option value="Terencana">Terencana</option>
                <option value="Berjalan">Berjalan</option>
                <option value="Selesai">Selesai</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Penanggung Jawab</label>
            <input
              type="text"
              value={form.pj}
              onChange={(e) => setForm({ ...form, pj: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Tujuan / Indikator Capaian</label>
            <textarea
              rows={3}
              value={form.tujuan}
              onChange={(e) => setForm({ ...form, tujuan: e.target.value })}
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm min-h-[42px] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer"
            >
              Simpan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/* ============================================================
 * 2. JURNAL KEGIATAN & PERTEMUAN EKSTRAKURIKULER
 * ============================================================ */
export interface EkstraJurnalItem {
  id: string;
  tanggal: string;
  pertemuanKe: string;
  materi: string;
  kegiatan: string;
  kendala: string;
}

export function EkstraJurnalPanel({
  ekstra,
  onOpenAbsensiDate,
}: {
  ekstra: Ekstrakurikuler;
  onOpenAbsensiDate: (dateIso: string) => void;
}) {
  const { db, setSetting, askConfirm, toast } = useStore();
  const meta = useEkstraExportMeta();
  const key = `ekstra_jurnal_${ekstra.id}`;

  const journals = useMemo(
    () =>
      [...readJsonSetting<EkstraJurnalItem[]>(db.Pengaturan, key, [])].sort((a, b) =>
        b.tanggal.localeCompare(a.tanggal)
      ),
    [db.Pengaturan, key]
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EkstraJurnalItem | null>(null);
  const [form, setForm] = useState<Omit<EkstraJurnalItem, 'id'>>({
    tanggal: todayISO(),
    pertemuanKe: '1',
    materi: '',
    kegiatan: '',
    kendala: '',
  });

  const getAttendanceSummary = (tanggal: string) => {
    const recs = db.AbsensiEkstra.filter(
      (a) => a.kegiatan_id === ekstra.id && a.tanggal === tanggal
    );
    return {
      total: recs.length,
      h: recs.filter((r) => r.status === 'H').length,
      s: recs.filter((r) => r.status === 'S').length,
      i: recs.filter((r) => r.status === 'I').length,
      a: recs.filter((r) => r.status === 'A').length,
    };
  };

  const openAdd = () => {
    setEditing(null);
    setForm({
      tanggal: todayISO(),
      pertemuanKe: String(journals.length + 1),
      materi: '',
      kegiatan: '',
      kendala: '',
    });
    setModalOpen(true);
  };

  const openEdit = (jr: EkstraJurnalItem) => {
    setEditing(jr);
    setForm({
      tanggal: jr.tanggal,
      pertemuanKe: jr.pertemuanKe,
      materi: jr.materi,
      kegiatan: jr.kegiatan,
      kendala: jr.kendala,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const materi = cleanText(form.materi, 180);
    if (!materi) {
      toast('Materi / topik kegiatan wajib diisi.', 'error');
      return;
    }
    const rec: EkstraJurnalItem = {
      id: editing ? editing.id : generateId(),
      tanggal: form.tanggal,
      pertemuanKe: cleanText(form.pertemuanKe, 20),
      materi,
      kegiatan: cleanText(form.kegiatan, 500),
      kendala: cleanText(form.kendala, 300),
    };
    const next = editing ? journals.map((x) => (x.id === editing.id ? rec : x)) : [rec, ...journals];
    setSetting(key, JSON.stringify(next));
    toast('Jurnal kegiatan ekstrakurikuler disimpan.');
    setModalOpen(false);
  };

  const payload: ExportTablePayload = {
    title: `Jurnal Kegiatan Ekstrakurikuler ${ekstra.nama_kegiatan}`,
    schoolName: meta.schoolName,
    teacherName: meta.teacherName,
    teacherNip: meta.teacherNip,
    principalName: meta.principalName,
    principalNip: meta.principalNip,
    logoDataUrl: meta.logoDataUrl,
    periodLabel: `Semester ${meta.semester} · TA ${meta.tahunAjaran}`,
    headers: ['No', 'Tanggal', 'Pertemuan', 'Materi / Topik', 'Uraian Kegiatan', 'Kehadiran (H/S/I/A)', 'Catatan'],
    rows: journals
      .slice()
      .reverse()
      .map((jr, idx) => {
        const att = getAttendanceSummary(jr.tanggal);
        return [
          idx + 1,
          formatDateShortId(jr.tanggal),
          jr.pertemuanKe || '-',
          jr.materi,
          jr.kegiatan || '-',
          att.total > 0 ? `H:${att.h} S:${att.s} I:${att.i} A:${att.a}` : 'Belum absen',
          jr.kendala || '-',
        ];
      }),
    filenameBase: `jurnal-ekstra-${ekstra.nama_kegiatan.replace(/\s+/g, '-')}`,
    paperSize: 'A4',
    orientation: 'landscape',
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <EkstraExportButtons payload={payload} label="Jurnal Ekstra" />
        <button
          type="button"
          onClick={openAdd}
          className="accent-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Catat Pertemuan</span>
        </button>
      </div>

      {journals.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-5 h-5" />}
          title="Belum ada jurnal pertemuan"
          description="Catat materi latihan, kegiatan berlangsung, serta catatan kehadiran tiap pertemuan."
          actionLabel="Catat Pertemuan"
          onAction={openAdd}
        />
      ) : (
        <div className="space-y-3">
          {journals.map((jr) => {
            const att = getAttendanceSummary(jr.tanggal);
            return (
              <div key={jr.id} className="surface-card rounded-2xl p-4 sm:p-5 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      Pertemuan {jr.pertemuanKe || '-'} · {formatDateShortId(jr.tanggal)}
                      {att.total > 0 && (
                        <span className="ml-2 font-medium text-emerald-700 dark:text-emerald-400">
                          · Hadir {att.h}/{att.total}
                        </span>
                      )}
                    </div>
                    <h4 className="mt-0.5 text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                      {jr.materi}
                    </h4>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenAbsensiDate(jr.tanggal)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      {att.total > 0 ? 'Lihat Absen' : 'Isi Absensi'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(jr)}
                      className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      aria-label="Edit jurnal"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        askConfirm({
                          title: 'Hapus jurnal pertemuan?',
                          message: `Pertemuan "${jr.materi}" akan dihapus.`,
                          confirmLabel: 'Hapus',
                          destructive: true,
                          onConfirm: () => {
                            setSetting(
                              key,
                              JSON.stringify(journals.filter((x) => x.id !== jr.id))
                            );
                            toast('Jurnal pertemuan dihapus.');
                          },
                        })
                      }
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label="Hapus jurnal"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {jr.kegiatan && (
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {jr.kegiatan}
                  </p>
                )}
                {jr.kendala && (
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Catatan / Kendala: {jr.kendala}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Jurnal Pertemuan' : 'Catat Jurnal Pertemuan'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Tanggal Pertemuan</label>
              <input
                type="date"
                value={form.tanggal}
                onChange={(e) => setForm({ ...form, tanggal: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Pertemuan Ke-</label>
              <input
                type="text"
                value={form.pertemuanKe}
                onChange={(e) => setForm({ ...form, pertemuanKe: e.target.value })}
                placeholder="1"
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>Materi / Topik Latihan *</label>
            <input
              type="text"
              required
              value={form.materi}
              onChange={(e) => setForm({ ...form, materi: e.target.value })}
              placeholder="Contoh: Teknik Dasar PBB & Tali Temali"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Uraian Kegiatan</label>
            <textarea
              rows={3}
              value={form.kegiatan}
              onChange={(e) => setForm({ ...form, kegiatan: e.target.value })}
              placeholder="Rangkaian aktivitas yang dilakukan peserta..."
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Catatan / Kendala / Tindak Lanjut</label>
            <input
              type="text"
              value={form.kendala}
              onChange={(e) => setForm({ ...form, kendala: e.target.value })}
              placeholder="Opsional"
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm min-h-[42px] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer"
            >
              Simpan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/* ============================================================
 * 3. ABSENSI & REKAP KEHADIRAN EKSTRAKURIKULER
 * ============================================================ */
export function EkstraAbsensiPanel({
  ekstra,
  participants,
  absDate,
  onChangeDate,
  onOpenPeserta,
}: {
  ekstra: Ekstrakurikuler;
  participants: Siswa[];
  absDate: string;
  onChangeDate: (d: string) => void;
  onOpenPeserta: () => void;
}) {
  const { db, saveRecord, toast } = useStore();
  const meta = useEkstraExportMeta();
  const [showAllStudents, setShowAllStudents] = useState(false);

  const getKelasName = (kelasId: string) =>
    db.Kelas.find((k) => k.id === kelasId)?.nama_kelas || '-';

  const listStudents = useMemo(() => {
    if (showAllStudents || participants.length === 0) {
      return [...db.Siswa]
        .filter((s) => s.status !== 'Nonaktif')
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
    }
    return participants;
  }, [showAllStudents, participants, db.Siswa]);

  const setAttendance = (siswaId: string, status: AttendanceStatus) => {
    const id = `aeks_${absDate}_${ekstra.id}_${siswaId}`;
    const existing = db.AbsensiEkstra.find((a) => a.id === id);
    const ts = nowISO();
    const rec: AbsensiEkstra = {
      id,
      tanggal: absDate,
      kegiatan_id: ekstra.id,
      siswa_id: siswaId,
      status,
      keterangan: existing?.keterangan || '',
      created_at: existing ? existing.created_at : ts,
      updated_at: ts,
    };
    saveRecord('AbsensiEkstra', rec, true);
  };

  const markAllPresent = () => {
    if (listStudents.length === 0) return;
    for (const s of listStudents) {
      setAttendance(s.id, 'H');
    }
    toast(`${listStudents.length} peserta ditandai Hadir pada ${formatDateShortId(absDate)}.`);
  };

  const recapRows = useMemo(() => {
    const baseStudents = participants.length > 0 ? participants : listStudents;
    return baseStudents.map((s) => {
      const recs = db.AbsensiEkstra.filter(
        (a) => a.kegiatan_id === ekstra.id && a.siswa_id === s.id
      );
      const h = recs.filter((r) => r.status === 'H').length;
      const sk = recs.filter((r) => r.status === 'S').length;
      const i = recs.filter((r) => r.status === 'I').length;
      const a = recs.filter((r) => r.status === 'A').length;
      const total = recs.length;
      const pct = total > 0 ? Math.round((h / total) * 100) : 0;
      return { student: s, h, sk, i, a, total, pct };
    });
  }, [participants, listStudents, db.AbsensiEkstra, ekstra.id]);

  const payload: ExportTablePayload = {
    title: `Rekap Kehadiran Ekstrakurikuler ${ekstra.nama_kegiatan}`,
    schoolName: meta.schoolName,
    teacherName: meta.teacherName,
    teacherNip: meta.teacherNip,
    principalName: meta.principalName,
    principalNip: meta.principalNip,
    logoDataUrl: meta.logoDataUrl,
    periodLabel: `Semester ${meta.semester} · TA ${meta.tahunAjaran}`,
    headers: ['No', 'Nama Peserta', 'Kelas', 'Hadir', 'Sakit', 'Izin', 'Alfa', 'Kehadiran (%)'],
    rows: recapRows.map((r, idx) => [
      idx + 1,
      r.student.nama,
      getKelasName(r.student.kelas_id),
      r.h,
      r.sk,
      r.i,
      r.a,
      `${r.pct}%`,
    ]),
    filenameBase: `absensi-ekstra-${ekstra.nama_kegiatan.replace(/\s+/g, '-')}`,
    paperSize: 'A4',
    orientation: 'portrait',
  };

  return (
    <div className="space-y-5">
      <div className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className={labelCls}>Tanggal Pertemuan</label>
              <input
                type="date"
                value={absDate}
                onChange={(e) => onChangeDate(e.target.value)}
                className={inputCls}
              />
            </div>
            {listStudents.length > 0 && (
              <button
                type="button"
                onClick={markAllPresent}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold min-h-[42px] cursor-pointer whitespace-nowrap"
              >
                <CheckCheck className="w-4 h-4" />
                <span>Hadir Semua</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {participants.length > 0 && (
              <button
                type="button"
                onClick={() => setShowAllStudents((v) => !v)}
                className="text-xs font-medium accent-text hover:underline cursor-pointer"
              >
                {showAllStudents ? 'Hanya peserta terdaftar' : 'Tampilkan semua siswa'}
              </button>
            )}
            <EkstraExportButtons payload={payload} label="Rekap Absensi Ekstra" />
          </div>
        </div>

        {participants.length === 0 && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span>Belum ada peserta khusus dipilih — menampilkan seluruh siswa aktif.</span>
            <button
              type="button"
              onClick={onOpenPeserta}
              className="font-semibold underline cursor-pointer"
            >
              Atur / Upload Peserta
            </button>
          </div>
        )}

        <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {listStudents.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">
              Belum ada siswa. Tambahkan peserta melalui tab Peserta terlebih dahulu.
            </div>
          ) : (
            listStudents.map((s) => {
              const rec = db.AbsensiEkstra.find(
                (a) =>
                  a.tanggal === absDate &&
                  a.kegiatan_id === ekstra.id &&
                  a.siswa_id === s.id
              );
              return (
                <div
                  key={s.id}
                  className="p-3 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {s.nama}
                    </span>
                    <span className="ml-2 text-xs text-slate-400">
                      {getKelasName(s.kelas_id)}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 sm:w-48 shrink-0">
                    {(['H', 'S', 'I', 'A'] as AttendanceStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setAttendance(s.id, st)}
                        className={`min-h-[38px] rounded-lg border text-xs font-bold cursor-pointer ${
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
            })
          )}
        </div>
      </div>

      {/* Rekap akumulasi kehadiran */}
      {recapRows.length > 0 && (
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Rekap Akumulasi Kehadiran Peserta
            </h3>
            <span className="text-xs text-slate-500 tabular-nums">{recapRows.length} siswa</span>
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
                {recapRows.map((r) => (
                  <tr key={r.student.id}>
                    <td className="px-4 py-2.5 font-medium">{r.student.nama}</td>
                    <td className="px-3 py-2.5 text-xs text-slate-500">
                      {getKelasName(r.student.kelas_id)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-emerald-700 dark:text-emerald-400">
                      {r.h}
                    </td>
                    <td className="px-3 py-2.5 text-right">{r.sk}</td>
                    <td className="px-3 py-2.5 text-right">{r.i}</td>
                    <td className="px-3 py-2.5 text-right text-rose-600 dark:text-rose-400">
                      {r.a}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold">{r.pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================
 * 4. PENGURUS, PENILAIAN RAPOR & CATATAN PRESTASI EKSTRA
 * ============================================================ */
const DEFAULT_EKSTRA_ROLES = [
  'Ketua',
  'Wakil Ketua',
  'Sekretaris',
  'Bendahara',
  'Koordinator Perlengkapan',
  'Koordinator Dokumentasi',
];

export interface EkstraGradeEntry {
  predikat: 'Sangat Baik' | 'Baik' | 'Cukup' | 'Kurang' | '';
  deskripsi: string;
}

export interface EkstraPrestasiItem {
  id: string;
  tanggal: string;
  namaLomba: string;
  tingkat: 'Sekolah' | 'Kecamatan' | 'Kabupaten/Kota' | 'Provinsi' | 'Nasional';
  peringkat: string;
  peraih: string;
}

export function EkstraPengurusPrestasiPanel({
  ekstra,
  participants,
}: {
  ekstra: Ekstrakurikuler;
  participants: Siswa[];
}) {
  const { db, setSetting, askConfirm, toast } = useStore();
  const meta = useEkstraExportMeta();

  const pengurusKey = `ekstra_pengurus_${ekstra.id}`;
  const prestasiKey = `ekstra_prestasi_${ekstra.id}`;

  const pengurusData = useMemo(
    () => readJsonSetting<Record<string, string>>(db.Pengaturan, pengurusKey, {}),
    [db.Pengaturan, pengurusKey]
  );
  const prestasiItems = useMemo(
    () =>
      [...readJsonSetting<EkstraPrestasiItem[]>(db.Pengaturan, prestasiKey, [])].sort((a, b) =>
        b.tanggal.localeCompare(a.tanggal)
      ),
    [db.Pengaturan, prestasiKey]
  );

  const [newRole, setNewRole] = useState('');
  const [prestasiModal, setPrestasiModal] = useState(false);
  const [editingPrestasi, setEditingPrestasi] = useState<EkstraPrestasiItem | null>(null);
  const [prestasiForm, setPrestasiForm] = useState<Omit<EkstraPrestasiItem, 'id'>>({
    tanggal: todayISO(),
    namaLomba: '',
    tingkat: 'Kabupaten/Kota',
    peringkat: '',
    peraih: '',
  });

  const allRoles = useMemo(() => {
    const custom = Object.keys(pengurusData).filter((k) => !DEFAULT_EKSTRA_ROLES.includes(k));
    return [...DEFAULT_EKSTRA_ROLES, ...custom];
  }, [pengurusData]);

  const updateRole = (role: string, name: string) => {
    setSetting(pengurusKey, JSON.stringify({ ...pengurusData, [role]: cleanText(name, 100) }));
  };

  const addRole = () => {
    const cleaned = cleanText(newRole, 60);
    if (!cleaned) return;
    if (allRoles.includes(cleaned)) {
      toast('Jabatan pengurus sudah ada.', 'info');
      return;
    }
    setSetting(pengurusKey, JSON.stringify({ ...pengurusData, [cleaned]: '' }));
    setNewRole('');
    toast(`Jabatan "${cleaned}" ditambahkan.`);
  };

  const openAddPrestasi = () => {
    setEditingPrestasi(null);
    setPrestasiForm({
      tanggal: todayISO(),
      namaLomba: '',
      tingkat: 'Kabupaten/Kota',
      peringkat: '',
      peraih: '',
    });
    setPrestasiModal(true);
  };

  const savePrestasi = (e: React.FormEvent) => {
    e.preventDefault();
    const namaLomba = cleanText(prestasiForm.namaLomba, 160);
    if (!namaLomba) return;
    const item: EkstraPrestasiItem = {
      id: editingPrestasi ? editingPrestasi.id : generateId(),
      tanggal: prestasiForm.tanggal,
      namaLomba,
      tingkat: prestasiForm.tingkat,
      peringkat: cleanText(prestasiForm.peringkat, 80),
      peraih: cleanText(prestasiForm.peraih, 180),
    };
    const next = editingPrestasi
      ? prestasiItems.map((x) => (x.id === editingPrestasi.id ? item : x))
      : [item, ...prestasiItems];
    setSetting(prestasiKey, JSON.stringify(next));
    toast('Catatan prestasi disimpan.');
    setPrestasiModal(false);
  };

  const prestasiPayload: ExportTablePayload = {
    title: `Daftar Prestasi Ekstrakurikuler ${ekstra.nama_kegiatan}`,
    schoolName: meta.schoolName,
    teacherName: meta.teacherName,
    teacherNip: meta.teacherNip,
    principalName: meta.principalName,
    principalNip: meta.principalNip,
    logoDataUrl: meta.logoDataUrl,
    periodLabel: `Semester ${meta.semester} · TA ${meta.tahunAjaran}`,
    headers: ['No', 'Tanggal', 'Kejuaraan / Event', 'Tingkat', 'Peringkat / Juara', 'Nama Peserta / Tim'],
    rows: prestasiItems.map((p, idx) => [
      idx + 1,
      formatDateShortId(p.tanggal),
      p.namaLomba,
      p.tingkat,
      p.peringkat || '-',
      p.peraih || '-',
    ]),
    filenameBase: `prestasi-ekstra-${ekstra.nama_kegiatan.replace(/\s+/g, '-')}`,
    paperSize: 'A4',
    orientation: 'landscape',
  };

  return (
    <div className="space-y-6">
      {/* Bagian A: Struktur Pengurus */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
              Struktur Pengurus {ekstra.nama_kegiatan}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pilih dari daftar peserta terdaftar atau ketik langsung. Tersimpan otomatis.
            </p>
          </div>
          <EkstraExportButtons
            label="Struktur Pengurus"
            payload={{
              title: `Struktur Pengurus Ekstrakurikuler ${ekstra.nama_kegiatan}`,
              schoolName: meta.schoolName,
              teacherName: meta.teacherName,
              teacherNip: meta.teacherNip,
              principalName: meta.principalName,
              principalNip: meta.principalNip,
              logoDataUrl: meta.logoDataUrl,
              periodLabel: `Semester ${meta.semester} · TA ${meta.tahunAjaran}`,
              headers: ['No', 'Jabatan', 'Nama Pengurus'],
              rows: allRoles.map((r, i) => [i + 1, r, pengurusData[r] || '-']),
              filenameBase: `pengurus-ekstra-${ekstra.nama_kegiatan.replace(/\s+/g, '-')}`,
            }}
          />
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {allRoles.map((role) => (
            <div
              key={role}
              className="p-3 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <span className="text-sm font-medium text-slate-800 dark:text-slate-100 sm:w-52 shrink-0">
                {role}
              </span>
              <div className="flex-1 flex flex-col sm:flex-row gap-2">
                <select
                  value={participants.some((s) => s.nama === pengurusData[role]) ? pengurusData[role] : ''}
                  onChange={(e) => {
                    if (e.target.value) updateRole(role, e.target.value);
                  }}
                  className={`${inputCls} sm:w-52`}
                >
                  <option value="">-- Pilih peserta --</option>
                  {participants.map((s) => (
                    <option key={s.id} value={s.nama}>
                      {s.nama}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={pengurusData[role] || ''}
                  onChange={(e) => updateRole(role, e.target.value)}
                  placeholder="Nama pengurus"
                  className={inputCls}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex gap-2 max-w-md">
          <input
            type="text"
            value={newRole}
            onChange={(e) => setNewRole(e.target.value)}
            placeholder="Tambah jabatan lain..."
            className={inputCls}
          />
          <button
            type="button"
            onClick={addRole}
            className="accent-btn inline-flex items-center gap-1.5 px-4 rounded-xl text-sm font-medium min-h-[42px] shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah</span>
          </button>
        </div>
      </div>

      {/* Bagian B: Log Prestasi & Kejuaraan */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
              Catatan Prestasi & Kejuaraan
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Dokumentasikan lomba, piala, atau penghargaan yang diraih tim maupun individu.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <EkstraExportButtons payload={prestasiPayload} label="Prestasi Ekstra" />
            <button
              type="button"
              onClick={openAddPrestasi}
              className="accent-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold min-h-[38px] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Catat Prestasi</span>
            </button>
          </div>
        </div>

        {prestasiItems.length === 0 ? (
          <EmptyState
            icon={<Award className="w-5 h-5" />}
            title="Belum ada catatan prestasi"
            description="Tambahkan pencapaian kejuaraan atau penghargaan yang diraih peserta ekstrakurikuler."
            actionLabel="Catat Prestasi"
            onAction={openAddPrestasi}
          />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {prestasiItems.map((p) => (
              <div
                key={p.id}
                className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {p.peringkat ? `${p.peringkat} — ` : ''}
                    {p.namaLomba}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                    {formatDateShortId(p.tanggal)} · Tingkat {p.tingkat}
                    {p.peraih && ` · Peraih: ${p.peraih}`}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPrestasi(p);
                      setPrestasiForm({
                        tanggal: p.tanggal,
                        namaLomba: p.namaLomba,
                        tingkat: p.tingkat,
                        peringkat: p.peringkat,
                        peraih: p.peraih,
                      });
                      setPrestasiModal(true);
                    }}
                    className="p-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                    aria-label="Edit prestasi"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      askConfirm({
                        title: 'Hapus catatan prestasi?',
                        message: `"${p.namaLomba}" akan dihapus.`,
                        confirmLabel: 'Hapus',
                        destructive: true,
                        onConfirm: () => {
                          setSetting(
                            prestasiKey,
                            JSON.stringify(prestasiItems.filter((x) => x.id !== p.id))
                          );
                          toast('Catatan prestasi dihapus.');
                        },
                      })
                    }
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    aria-label="Hapus prestasi"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={prestasiModal}
        title={editingPrestasi ? 'Edit Catatan Prestasi' : 'Catat Prestasi Baru'}
        onClose={() => setPrestasiModal(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={savePrestasi} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Tanggal</label>
              <input
                type="date"
                value={prestasiForm.tanggal}
                onChange={(e) => setPrestasiForm({ ...prestasiForm, tanggal: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Tingkat</label>
              <select
                value={prestasiForm.tingkat}
                onChange={(e) =>
                  setPrestasiForm({
                    ...prestasiForm,
                    tingkat: e.target.value as EkstraPrestasiItem['tingkat'],
                  })
                }
                className={inputCls}
              >
                <option value="Sekolah">Sekolah</option>
                <option value="Kecamatan">Kecamatan</option>
                <option value="Kabupaten/Kota">Kabupaten/Kota</option>
                <option value="Provinsi">Provinsi</option>
                <option value="Nasional">Nasional</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Nama Lomba / Event *</label>
            <input
              type="text"
              required
              value={prestasiForm.namaLomba}
              onChange={(e) => setPrestasiForm({ ...prestasiForm, namaLomba: e.target.value })}
              placeholder="Contoh: Lomba LT II Pramuka"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Peringkat / Juara</label>
            <input
              type="text"
              value={prestasiForm.peringkat}
              onChange={(e) => setPrestasiForm({ ...prestasiForm, peringkat: e.target.value })}
              placeholder="Contoh: Juara 1 / Harapan 2"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Nama Peserta / Tim</label>
            <input
              type="text"
              value={prestasiForm.peraih}
              onChange={(e) => setPrestasiForm({ ...prestasiForm, peraih: e.target.value })}
              placeholder="Contoh: Regu Rajawali / Budi Santoso"
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPrestasiModal(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm min-h-[42px] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer"
            >
              Simpan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/* ============================================================
 * 5. INVENTARIS SARPRAS & KAS KEGIATAN EKSTRA
 * ============================================================ */
interface EkstraInvItem {
  id: string;
  nama: string;
  jumlah: number;
  kondisi: 'Baik' | 'Rusak Ringan' | 'Rusak Berat';
  keterangan: string;
}

interface EkstraKasTx {
  id: string;
  tanggal: string;
  jenis: 'Masuk' | 'Keluar';
  uraian: string;
  nominal: number;
}

export function EkstraSarprasKasPanel({ ekstra }: { ekstra: Ekstrakurikuler }) {
  const { db, setSetting, askConfirm, toast } = useStore();
  const meta = useEkstraExportMeta();

  const invKey = `ekstra_inventaris_${ekstra.id}`;
  const kasKey = `ekstra_kas_${ekstra.id}`;

  const invItems = useMemo(
    () => readJsonSetting<EkstraInvItem[]>(db.Pengaturan, invKey, []),
    [db.Pengaturan, invKey]
  );
  const kasTxs = useMemo(
    () =>
      [...readJsonSetting<EkstraKasTx[]>(db.Pengaturan, kasKey, [])].sort((a, b) =>
        b.tanggal.localeCompare(a.tanggal)
      ),
    [db.Pengaturan, kasKey]
  );

  const [invModal, setInvModal] = useState(false);
  const [editingInv, setEditingInv] = useState<EkstraInvItem | null>(null);
  const [invForm, setInvForm] = useState({
    nama: '',
    jumlah: '1',
    kondisi: 'Baik' as EkstraInvItem['kondisi'],
    keterangan: '',
  });

  const [kasModal, setKasModal] = useState(false);
  const [kasForm, setKasForm] = useState({
    tanggal: todayISO(),
    jenis: 'Masuk' as EkstraKasTx['jenis'],
    uraian: '',
    nominal: '',
  });

  const totalMasuk = kasTxs.filter((t) => t.jenis === 'Masuk').reduce((s, t) => s + t.nominal, 0);
  const totalKeluar = kasTxs.filter((t) => t.jenis === 'Keluar').reduce((s, t) => s + t.nominal, 0);
  const saldoKas = totalMasuk - totalKeluar;

  const saveInv = (e: React.FormEvent) => {
    e.preventDefault();
    const nama = cleanText(invForm.nama, 120);
    if (!nama) return;
    const item: EkstraInvItem = {
      id: editingInv ? editingInv.id : generateId(),
      nama,
      jumlah: Math.max(1, Number(invForm.jumlah) || 1),
      kondisi: invForm.kondisi,
      keterangan: cleanText(invForm.keterangan, 200),
    };
    const next = editingInv
      ? invItems.map((x) => (x.id === editingInv.id ? item : x))
      : [...invItems, item];
    setSetting(invKey, JSON.stringify(next));
    toast('Inventaris perlengkapan disimpan.');
    setInvModal(false);
  };

  const saveKas = (e: React.FormEvent) => {
    e.preventDefault();
    const uraian = cleanText(kasForm.uraian, 180);
    const nominal = Math.max(0, Number(kasForm.nominal) || 0);
    if (!uraian || nominal <= 0) {
      toast('Uraian dan nominal lebih dari 0 wajib diisi.', 'error');
      return;
    }
    const next: EkstraKasTx[] = [
      {
        id: generateId(),
        tanggal: kasForm.tanggal,
        jenis: kasForm.jenis,
        uraian,
        nominal,
      },
      ...kasTxs,
    ];
    setSetting(kasKey, JSON.stringify(next));
    toast('Transaksi kas ekstra dicatat.');
    setKasModal(false);
    setKasForm({ tanggal: todayISO(), jenis: 'Masuk', uraian: '', nominal: '' });
  };

  return (
    <div className="space-y-6">
      {/* Inventaris Perlengkapan Ekstra */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
              Inventaris Perlengkapan {ekstra.nama_kegiatan}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Catat alat, seragam, atau perlengkapan kegiatan beserta kondisinya.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <EkstraExportButtons
              label="Inventaris Ekstra"
              payload={{
                title: `Inventaris Perlengkapan ${ekstra.nama_kegiatan}`,
                schoolName: meta.schoolName,
                teacherName: meta.teacherName,
                teacherNip: meta.teacherNip,
                principalName: meta.principalName,
                principalNip: meta.principalNip,
                logoDataUrl: meta.logoDataUrl,
                periodLabel: `Semester ${meta.semester} · TA ${meta.tahunAjaran}`,
                headers: ['No', 'Nama Perlengkapan', 'Jumlah', 'Kondisi', 'Keterangan'],
                rows: invItems.map((it, i) => [
                  i + 1,
                  it.nama,
                  it.jumlah,
                  it.kondisi,
                  it.keterangan || '-',
                ]),
                filenameBase: `inventaris-ekstra-${ekstra.nama_kegiatan.replace(/\s+/g, '-')}`,
              }}
            />
            <button
              type="button"
              onClick={() => {
                setEditingInv(null);
                setInvForm({ nama: '', jumlah: '1', kondisi: 'Baik', keterangan: '' });
                setInvModal(true);
              }}
              className="accent-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold min-h-[38px] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Alat</span>
            </button>
          </div>
        </div>

        {invItems.length === 0 ? (
          <EmptyState
            icon={<Plus className="w-5 h-5" />}
            title="Belum ada inventaris perlengkapan"
            description="Catat bola, tenda, alat musik, kostum, atau perlengkapan latihan lainnya."
            actionLabel="Tambah Alat"
            onAction={() => {
              setEditingInv(null);
              setInvForm({ nama: '', jumlah: '1', kondisi: 'Baik', keterangan: '' });
              setInvModal(true);
            }}
          />
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-2.5">Nama Alat / Barang</th>
                  <th className="px-3 py-2.5 text-right">Jumlah</th>
                  <th className="px-3 py-2.5">Kondisi</th>
                  <th className="px-3 py-2.5">Keterangan</th>
                  <th className="px-3 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                {invItems.map((it) => (
                  <tr key={it.id}>
                    <td className="px-4 py-2.5 font-medium">{it.nama}</td>
                    <td className="px-3 py-2.5 text-right">{it.jumlah}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={
                          it.kondisi === 'Baik'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : it.kondisi === 'Rusak Ringan'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-rose-700 dark:text-rose-400'
                        }
                      >
                        {it.kondisi}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-500">{it.keterangan || '-'}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingInv(it);
                          setInvForm({
                            nama: it.nama,
                            jumlah: String(it.jumlah),
                            kondisi: it.kondisi,
                            keterangan: it.keterangan,
                          });
                          setInvModal(true);
                        }}
                        className="p-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                        aria-label="Edit perlengkapan"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          askConfirm({
                            title: 'Hapus perlengkapan?',
                            message: `"${it.nama}" akan dihapus.`,
                            confirmLabel: 'Hapus',
                            destructive: true,
                            onConfirm: () => {
                              setSetting(
                                invKey,
                                JSON.stringify(invItems.filter((x) => x.id !== it.id))
                              );
                              toast('Perlengkapan dihapus.');
                            },
                          })
                        }
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label="Hapus perlengkapan"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Kas Kegiatan Ekstra */}
      <div className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
              Kas & Anggaran {ekstra.nama_kegiatan}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Catat pemasukan dana/iuran dan pengeluaran operasional kegiatan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <EkstraExportButtons
              label="Laporan Kas Ekstra"
              payload={{
                title: `Laporan Kas Ekstrakurikuler ${ekstra.nama_kegiatan}`,
                schoolName: meta.schoolName,
                teacherName: meta.teacherName,
                teacherNip: meta.teacherNip,
                principalName: meta.principalName,
                principalNip: meta.principalNip,
                logoDataUrl: meta.logoDataUrl,
                periodLabel: `Semester ${meta.semester} · TA ${meta.tahunAjaran}`,
                headers: ['No', 'Tanggal', 'Uraian', 'Pemasukan', 'Pengeluaran'],
                rows: [
                  ...kasTxs
                    .slice()
                    .reverse()
                    .map((t, i) => [
                      i + 1,
                      formatDateShortId(t.tanggal),
                      t.uraian,
                      t.jenis === 'Masuk' ? t.nominal : 0,
                      t.jenis === 'Keluar' ? t.nominal : 0,
                    ]),
                  ['', '', 'TOTAL', totalMasuk, totalKeluar],
                  ['', '', 'SALDO AKHIR', saldoKas, ''],
                ],
                filenameBase: `kas-ekstra-${ekstra.nama_kegiatan.replace(/\s+/g, '-')}`,
              }}
            />
            <button
              type="button"
              onClick={() => setKasModal(true)}
              className="accent-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold min-h-[38px] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Catat Kas</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
            <div className="text-xs text-slate-500">Total Pemasukan</div>
            <div className="mt-1 text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              Rp {totalMasuk.toLocaleString('id-ID')}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
            <div className="text-xs text-slate-500">Total Pengeluaran</div>
            <div className="mt-1 text-base font-bold tabular-nums text-rose-700 dark:text-rose-400">
              Rp {totalKeluar.toLocaleString('id-ID')}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
            <div className="text-xs text-slate-500">Saldo Akhir</div>
            <div className="mt-1 text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
              Rp {saldoKas.toLocaleString('id-ID')}
            </div>
          </div>
        </div>

        {kasTxs.length > 0 && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {kasTxs.map((t) => (
              <div key={t.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{t.uraian}</div>
                  <div className="text-xs text-slate-500">
                    {formatDateShortId(t.tanggal)} · {t.jenis === 'Masuk' ? 'Pemasukan' : 'Pengeluaran'}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-sm font-semibold tabular-nums ${
                      t.jenis === 'Masuk'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {t.jenis === 'Masuk' ? '+' : '-'}Rp {t.nominal.toLocaleString('id-ID')}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      askConfirm({
                        title: 'Hapus transaksi kas?',
                        message: `"${t.uraian}" akan dihapus.`,
                        confirmLabel: 'Hapus',
                        destructive: true,
                        onConfirm: () => {
                          setSetting(kasKey, JSON.stringify(kasTxs.filter((x) => x.id !== t.id)));
                          toast('Transaksi dihapus.');
                        },
                      })
                    }
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    aria-label="Hapus transaksi"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Inventaris */}
      <Modal
        open={invModal}
        title={editingInv ? 'Edit Perlengkapan' : 'Tambah Perlengkapan'}
        onClose={() => setInvModal(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={saveInv} className="space-y-4">
          <div>
            <label className={labelCls}>Nama Perlengkapan / Alat *</label>
            <input
              type="text"
              required
              value={invForm.nama}
              onChange={(e) => setInvForm({ ...invForm, nama: e.target.value })}
              placeholder="Contoh: Tenda Regu / Bola Basket"
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Jumlah</label>
              <input
                type="number"
                min={1}
                value={invForm.jumlah}
                onChange={(e) => setInvForm({ ...invForm, jumlah: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Kondisi</label>
              <select
                value={invForm.kondisi}
                onChange={(e) =>
                  setInvForm({ ...invForm, kondisi: e.target.value as EkstraInvItem['kondisi'] })
                }
                className={inputCls}
              >
                <option value="Baik">Baik</option>
                <option value="Rusak Ringan">Rusak Ringan</option>
                <option value="Rusak Berat">Rusak Berat</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Keterangan</label>
            <input
              type="text"
              value={invForm.keterangan}
              onChange={(e) => setInvForm({ ...invForm, keterangan: e.target.value })}
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setInvModal(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm min-h-[42px] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer"
            >
              Simpan
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Kas */}
      <Modal
        open={kasModal}
        title="Catat Transaksi Kas Ekstra"
        onClose={() => setKasModal(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={saveKas} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Tanggal</label>
              <input
                type="date"
                value={kasForm.tanggal}
                onChange={(e) => setKasForm({ ...kasForm, tanggal: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Jenis</label>
              <select
                value={kasForm.jenis}
                onChange={(e) =>
                  setKasForm({ ...kasForm, jenis: e.target.value as EkstraKasTx['jenis'] })
                }
                className={inputCls}
              >
                <option value="Masuk">Pemasukan</option>
                <option value="Keluar">Pengeluaran</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Uraian *</label>
            <input
              type="text"
              required
              value={kasForm.uraian}
              onChange={(e) => setKasForm({ ...kasForm, uraian: e.target.value })}
              placeholder="Contoh: Dana BOS / Pembelian konsumsi lomba"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Nominal (Rp) *</label>
            <input
              type="number"
              min={1}
              required
              value={kasForm.nominal}
              onChange={(e) => setKasForm({ ...kasForm, nominal: e.target.value })}
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setKasModal(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm min-h-[42px] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer"
            >
              Simpan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/* ============================================================
 * 6. SURAT IZIN ORANG TUA & PENGUMUMAN KEGIATAN
 * ============================================================ */
export function EkstraSuratPanel({ ekstra }: { ekstra: Ekstrakurikuler }) {
  const { toast } = useStore();
  const meta = useEkstraExportMeta();
  const [templateKey, setTemplateKey] = useState<'izin' | 'lomba' | 'jadwal'>('izin');
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const defaultText = useMemo(() => {
    if (templateKey === 'lomba') {
      return `Assalamu'alaikum Bapak/Ibu Orang Tua/Wali peserta ${ekstra.nama_kegiatan} (${meta.schoolName}),\n\nKami menginformasikan bahwa akan diadakan latihan pemantapan / persiapan lomba pada:\nHari/Tanggal : ${ekstra.hari}, ...\nWaktu        : ${ekstra.jam_mulai} – ${ekstra.jam_selesai} WIB\nTempat       : ${ekstra.tempat || 'Sekolah'}\n\nMohon izin dan dukungan Bapak/Ibu agar putra/putri dapat hadir tepat waktu.\nTerima kasih.\n\nPembina ${ekstra.nama_kegiatan},\n${meta.teacherName}`;
    }
    if (templateKey === 'jadwal') {
      return `PENGUMUMAN JADWAL EKSTRAKURIKULER ${ekstra.nama_kegiatan.toUpperCase()}\n${meta.schoolName}\n\nKepada seluruh peserta ekstrakurikuler ${ekstra.nama_kegiatan}, latihan rutin dilaksanakan:\n- Hari   : ${ekstra.hari}\n- Pukul  : ${ekstra.jam_mulai} – ${ekstra.jam_selesai} WIB\n- Tempat : ${ekstra.tempat || 'Menyesuaikan'}\n\nHarap hadir menggunakan perlengkapan sesuai ketentuan.\n\nPembina,\n${meta.teacherName}`;
    }
    return `SURAT PEMBERITAHUAN & IZIN ORANG TUA/WALI\nKegiatan Ekstrakurikuler ${ekstra.nama_kegiatan} — ${meta.schoolName}\n\nYth. Bapak/Ibu Orang Tua/Wali Peserta Didik,\nDengan ini kami beritahukan bahwa putra/putri Bapak/Ibu terdaftar mengikuti kegiatan ekstrakurikuler ${ekstra.nama_kegiatan} yang rutin dilaksanakan setiap hari ${ekstra.hari} pukul ${ekstra.jam_mulai}–${ekstra.jam_selesai} WIB di ${ekstra.tempat || 'lingkungan sekolah'}.\n\nMohon dukungan dan pengawasan Bapak/Ibu agar kegiatan berjalan lancar serta memberi kabar apabila berhalangan hadir.\n\nHormat kami,\nPembina ${ekstra.nama_kegiatan}\n${meta.teacherName}`;
  }, [templateKey, ekstra, meta]);

  const draftId = `${ekstra.id}_${templateKey}`;
  const currentText = drafts[draftId] ?? defaultText;

  return (
    <div className="surface-card rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'izin', label: 'Surat Izin Orang Tua' },
            { id: 'lomba', label: 'Undangan Latihan / Lomba' },
            { id: 'jadwal', label: 'Pengumuman Jadwal' },
          ] as const
        ).map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => setTemplateKey(tpl.id)}
            className={`px-3 py-2 rounded-xl text-xs font-medium min-h-[38px] cursor-pointer ${
              templateKey === tpl.id
                ? 'accent-btn'
                : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {tpl.label}
          </button>
        ))}
      </div>

      <div>
        <label className={labelCls}>Isi Surat / Pengumuman ({ekstra.nama_kegiatan})</label>
        <textarea
          rows={9}
          value={currentText}
          onChange={(e) => setDrafts((prev) => ({ ...prev, [draftId]: e.target.value }))}
          className={inputCls}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(currentText);
            toast('Teks surat/pengumuman berhasil disalin.');
          }}
          className="accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer"
        >
          <Copy className="w-4 h-4" />
          <span>Salin Teks</span>
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(currentText)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-medium min-h-[42px]"
        >
          <Share2 className="w-4 h-4" />
          <span>Bagikan ke WhatsApp</span>
        </a>
      </div>
    </div>
  );
}
