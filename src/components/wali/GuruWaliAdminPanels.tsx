import { useMemo, useState } from 'react';
import {
  BookOpen,
  ClipboardList,
  Copy,
  Download,
  Edit3,
  Lock,
  Plus,
  Share2,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { Siswa } from '../../types';
import { formatDateShortId, todayISO } from '../../utils/date';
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

export function useGuruWaliExportMeta() {
  const { profile, settings } = useStore();
  return {
    schoolName: profile?.nama_sekolah || 'Sekolah',
    teacherName: profile?.nama_lengkap || profile?.nama_panggilan || 'Guru Wali',
    teacherNip: settings.nip_guru,
    principalName: settings.nama_ks,
    principalNip: settings.nip_ks,
    logoDataUrl: isSafeImageDataUrl(settings.logo_sekolah) ? settings.logo_sekolah : undefined,
    semester: settings.semester_aktif,
    tahunAjaran: settings.tahun_ajaran_aktif,
  };
}

export function GuruWaliExportButtons({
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
 * 1. PROGRAM KERJA & AGENDA PENDAMPINGAN GURU WALI
 * ============================================================ */
export interface GuruWaliProgramItem {
  id: string;
  nama: string;
  waktu: string;
  sasaran: string;
  indikator: string;
  status: 'Terencana' | 'Berjalan' | 'Selesai';
}

export function GuruWaliProgramPanel({
  waliId,
  groupLabel,
}: {
  waliId: string;
  groupLabel: string;
}) {
  const { db, setSetting, askConfirm, toast } = useStore();
  const meta = useGuruWaliExportMeta();
  const key = `gw_program_${waliId}`;

  const items = useMemo(
    () => readJsonSetting<GuruWaliProgramItem[]>(db.Pengaturan, key, []),
    [db.Pengaturan, key]
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GuruWaliProgramItem | null>(null);
  const [form, setForm] = useState<Omit<GuruWaliProgramItem, 'id'>>({
    nama: '',
    waktu: '',
    sasaran: 'Seluruh siswa binaan',
    indikator: '',
    status: 'Terencana',
  });

  const openAdd = () => {
    setEditing(null);
    setForm({
      nama: '',
      waktu: '',
      sasaran: 'Seluruh siswa binaan',
      indikator: '',
      status: 'Terencana',
    });
    setModalOpen(true);
  };

  const openEdit = (it: GuruWaliProgramItem) => {
    setEditing(it);
    setForm({
      nama: it.nama,
      waktu: it.waktu,
      sasaran: it.sasaran,
      indikator: it.indikator,
      status: it.status,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const nama = cleanText(form.nama, 160);
    if (!nama) return;
    const rec: GuruWaliProgramItem = {
      id: editing ? editing.id : generateId(),
      nama,
      waktu: cleanText(form.waktu, 80),
      sasaran: cleanText(form.sasaran, 120),
      indikator: cleanText(form.indikator, 300),
      status: form.status,
    };
    const next = editing ? items.map((x) => (x.id === editing.id ? rec : x)) : [...items, rec];
    setSetting(key, JSON.stringify(next));
    toast('Program kerja guru wali disimpan.');
    setModalOpen(false);
  };

  const loadStarter = () => {
    const starter: GuruWaliProgramItem[] = [
      {
        id: generateId(),
        nama: 'Pemetaan Profil, Minat Bakat & Kontak Orang Tua Siswa Binaan',
        waktu: 'Awal Semester (Minggu 1–2)',
        sasaran: 'Seluruh siswa binaan',
        indikator: '100% profil siswa dan nomor WhatsApp orang tua terdata lengkap.',
        status: 'Selesai',
      },
      {
        id: generateId(),
        nama: 'Pemantauan Kehadiran & Pendampingan Kedisiplinan Bulanan',
        waktu: 'Setiap Bulan',
        sasaran: 'Siswa binaan dengan alpa / kendala belajar',
        indikator: 'Menurunnya angka ketidakhadiran tanpa keterangan dan tindak lanjut tuntas.',
        status: 'Berjalan',
      },
      {
        id: generateId(),
        nama: 'Sesi Bimbingan Kelompok & Konseling Individu Berkala',
        waktu: '1x / 2 Minggu',
        sasaran: 'Seluruh siswa binaan',
        indikator: 'Tercatat dalam jurnal bimbingan minimal 6 sesi per semester.',
        status: 'Berjalan',
      },
      {
        id: generateId(),
        nama: 'Komunikasi Orang Tua / Home Visit & Penyusunan Catatan Rapor',
        waktu: 'Tengah & Akhir Semester',
        sasaran: 'Orang tua / wali siswa binaan',
        indikator: 'Laporan perkembangan karakter dan motivasi siswa tersampaikan ke orang tua.',
        status: 'Terencana',
      },
    ];
    setSetting(key, JSON.stringify([...items, ...starter]));
    toast('Contoh program kerja guru wali ditambahkan.');
  };

  const payload: ExportTablePayload = {
    title: `Program Kerja Guru Wali — ${groupLabel}`,
    schoolName: meta.schoolName,
    teacherName: meta.teacherName,
    teacherNip: meta.teacherNip,
    principalName: meta.principalName,
    principalNip: meta.principalNip,
    logoDataUrl: meta.logoDataUrl,
    periodLabel: `Semester ${meta.semester} · TA ${meta.tahunAjaran}`,
    headers: ['No', 'Program Pendampingan', 'Target Waktu', 'Sasaran', 'Indikator Keberhasilan', 'Status'],
    rows: items.map((it, i) => [
      i + 1,
      it.nama,
      it.waktu || '-',
      it.sasaran || '-',
      it.indikator || '-',
      it.status,
    ]),
    filenameBase: `program-guru-wali-${groupLabel.replace(/\s+/g, '-')}`,
    paperSize: 'A4',
    orientation: 'landscape',
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <GuruWaliExportButtons payload={payload} label="Program Kerja Guru Wali" />
        <div className="flex flex-wrap items-center gap-2">
          {items.length === 0 && (
            <button
              type="button"
              onClick={loadStarter}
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
          icon={<ClipboardList className="w-5 h-5" />}
          title="Belum ada program kerja guru wali"
          description="Susun rencana pendampingan akademik, karakter, dan komunikasi orang tua untuk semester aktif."
          actionLabel="Tambah Program"
          onAction={openAdd}
        />
      ) : (
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-2.5">Program Pendampingan</th>
                  <th className="px-3 py-2.5">Waktu</th>
                  <th className="px-3 py-2.5">Sasaran &amp; Indikator</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((it) => (
                  <tr key={it.id}>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                      {it.nama}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {it.waktu || '-'}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-600 dark:text-slate-300 max-w-xs">
                      <div className="font-medium text-slate-700 dark:text-slate-200">
                        {it.sasaran || '-'}
                      </div>
                      {it.indikator && <div className="text-slate-500 mt-0.5">{it.indikator}</div>}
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
                        aria-label="Edit program"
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
                        aria-label="Hapus program"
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
        title={editing ? 'Edit Program Guru Wali' : 'Tambah Program Guru Wali'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className={labelCls}>Nama Program / Agenda *</label>
            <input
              type="text"
              required
              value={form.nama}
              onChange={(e) => setForm({ ...form, nama: e.target.value })}
              placeholder="Contoh: Pendampingan Persiapan Asesmen Tengah Semester"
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
                placeholder="Mis. Minggu ke-3"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Status</label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as GuruWaliProgramItem['status'] })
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
            <label className={labelCls}>Sasaran</label>
            <input
              type="text"
              value={form.sasaran}
              onChange={(e) => setForm({ ...form, sasaran: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Indikator Keberhasilan</label>
            <textarea
              rows={3}
              value={form.indikator}
              onChange={(e) => setForm({ ...form, indikator: e.target.value })}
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
 * 2. JURNAL BIMBINGAN & KONSELING GURU WALI
 * ============================================================ */
export interface GuruWaliJurnalItem {
  id: string;
  tanggal: string;
  jenis: 'Bimbingan Kelompok' | 'Konseling Individu' | 'Pertemuan Orang Tua' | 'Koordinasi Guru Mapel';
  sasaran: string;
  topik: string;
  hasil: string;
  tindakLanjut: string;
}

export function GuruWaliJurnalPanel({
  waliId,
  groupLabel,
  students,
}: {
  waliId: string;
  groupLabel: string;
  students: Siswa[];
}) {
  const { db, setSetting, askConfirm, toast } = useStore();
  const meta = useGuruWaliExportMeta();
  const key = `gw_jurnal_${waliId}`;

  const journals = useMemo(
    () =>
      [...readJsonSetting<GuruWaliJurnalItem[]>(db.Pengaturan, key, [])].sort((a, b) =>
        b.tanggal.localeCompare(a.tanggal)
      ),
    [db.Pengaturan, key]
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GuruWaliJurnalItem | null>(null);
  const [form, setForm] = useState<Omit<GuruWaliJurnalItem, 'id'>>({
    tanggal: todayISO(),
    jenis: 'Bimbingan Kelompok',
    sasaran: 'Seluruh siswa binaan',
    topik: '',
    hasil: '',
    tindakLanjut: '',
  });

  const openAdd = () => {
    setEditing(null);
    setForm({
      tanggal: todayISO(),
      jenis: 'Bimbingan Kelompok',
      sasaran: 'Seluruh siswa binaan',
      topik: '',
      hasil: '',
      tindakLanjut: '',
    });
    setModalOpen(true);
  };

  const openEdit = (jr: GuruWaliJurnalItem) => {
    setEditing(jr);
    setForm({
      tanggal: jr.tanggal,
      jenis: jr.jenis,
      sasaran: jr.sasaran,
      topik: jr.topik,
      hasil: jr.hasil,
      tindakLanjut: jr.tindakLanjut,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const topik = cleanText(form.topik, 180);
    if (!topik) {
      toast('Topik / materi bimbingan wajib diisi.', 'error');
      return;
    }
    const rec: GuruWaliJurnalItem = {
      id: editing ? editing.id : generateId(),
      tanggal: form.tanggal,
      jenis: form.jenis,
      sasaran: cleanText(form.sasaran, 120),
      topik,
      hasil: cleanText(form.hasil, 500),
      tindakLanjut: cleanText(form.tindakLanjut, 300),
    };
    const next = editing ? journals.map((x) => (x.id === editing.id ? rec : x)) : [rec, ...journals];
    setSetting(key, JSON.stringify(next));
    toast('Jurnal bimbingan guru wali disimpan.');
    setModalOpen(false);
  };

  const payload: ExportTablePayload = {
    title: `Jurnal Bimbingan Guru Wali — ${groupLabel}`,
    schoolName: meta.schoolName,
    teacherName: meta.teacherName,
    teacherNip: meta.teacherNip,
    principalName: meta.principalName,
    principalNip: meta.principalNip,
    logoDataUrl: meta.logoDataUrl,
    periodLabel: `Semester ${meta.semester} · TA ${meta.tahunAjaran}`,
    headers: ['No', 'Tanggal', 'Jenis Layanan', 'Sasaran', 'Topik Bimbingan', 'Hasil', 'Tindak Lanjut'],
    rows: journals
      .slice()
      .reverse()
      .map((jr, i) => [
        i + 1,
        formatDateShortId(jr.tanggal),
        jr.jenis,
        jr.sasaran || '-',
        jr.topik,
        jr.hasil || '-',
        jr.tindakLanjut || '-',
      ]),
    filenameBase: `jurnal-bimbingan-wali-${groupLabel.replace(/\s+/g, '-')}`,
    paperSize: 'A4',
    orientation: 'landscape',
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <GuruWaliExportButtons payload={payload} label="Jurnal Bimbingan" />
        <button
          type="button"
          onClick={openAdd}
          className="accent-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Catat Sesi Bimbingan</span>
        </button>
      </div>

      {journals.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-5 h-5" />}
          title="Belum ada jurnal bimbingan"
          description="Catat setiap sesi pendampingan kelompok, konseling individu, atau koordinasi dengan guru mata pelajaran."
          actionLabel="Catat Sesi Bimbingan"
          onAction={openAdd}
        />
      ) : (
        <div className="space-y-3">
          {journals.map((jr) => (
            <div key={jr.id} className="surface-card rounded-2xl p-4 sm:p-5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {formatDateShortId(jr.tanggal)} · {jr.jenis}
                    {jr.sasaran && ` · ${jr.sasaran}`}
                  </div>
                  <h4 className="mt-0.5 text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                    {jr.topik}
                  </h4>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(jr)}
                    className="p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                    aria-label="Edit jurnal bimbingan"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      askConfirm({
                        title: 'Hapus jurnal bimbingan?',
                        message: `"${jr.topik}" akan dihapus.`,
                        confirmLabel: 'Hapus',
                        destructive: true,
                        onConfirm: () => {
                          setSetting(key, JSON.stringify(journals.filter((x) => x.id !== jr.id)));
                          toast('Jurnal bimbingan dihapus.');
                        },
                      })
                    }
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    aria-label="Hapus jurnal bimbingan"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              {jr.hasil && (
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {jr.hasil}
                </p>
              )}
              {jr.tindakLanjut && (
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Tindak lanjut: {jr.tindakLanjut}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Jurnal Bimbingan' : 'Catat Sesi Bimbingan'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Tanggal</label>
              <input
                type="date"
                value={form.tanggal}
                onChange={(e) => setForm({ ...form, tanggal: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Jenis Pendampingan</label>
              <select
                value={form.jenis}
                onChange={(e) =>
                  setForm({ ...form, jenis: e.target.value as GuruWaliJurnalItem['jenis'] })
                }
                className={inputCls}
              >
                <option value="Bimbingan Kelompok">Bimbingan Kelompok</option>
                <option value="Konseling Individu">Konseling Individu</option>
                <option value="Pertemuan Orang Tua">Pertemuan Orang Tua</option>
                <option value="Koordinasi Guru Mapel">Koordinasi Guru Mapel</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Sasaran Siswa / Kelompok</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={students.some((s) => s.nama === form.sasaran) ? form.sasaran : ''}
                onChange={(e) => {
                  if (e.target.value) setForm({ ...form, sasaran: e.target.value });
                }}
                className={inputCls}
              >
                <option value="">-- Pilih siswa atau ketik --</option>
                <option value="Seluruh siswa binaan">Seluruh siswa binaan</option>
                {students.map((s) => (
                  <option key={s.id} value={s.nama}>
                    {s.nama}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={form.sasaran}
                onChange={(e) => setForm({ ...form, sasaran: e.target.value })}
                placeholder="Nama siswa / kelompok"
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>Topik / Permasalahan *</label>
            <input
              type="text"
              required
              value={form.topik}
              onChange={(e) => setForm({ ...form, topik: e.target.value })}
              placeholder="Contoh: Motivasi belajar & manajemen waktu persiapan ujian"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Hasil Sesi Bimbingan</label>
            <textarea
              rows={3}
              value={form.hasil}
              onChange={(e) => setForm({ ...form, hasil: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Rencana Tindak Lanjut</label>
            <input
              type="text"
              value={form.tindakLanjut}
              onChange={(e) => setForm({ ...form, tindakLanjut: e.target.value })}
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
 * 3. PEMETAAN PROFIL, MINAT BAKAT & KONDISI SISWA BINAAN
 * ============================================================ */
export interface GuruWaliProfilEntry {
  minatBakat: string;
  gayaBelajar: 'Visual' | 'Auditori' | 'Kinestetik' | 'Campuran' | '';
  statusPendampingan: 'Mandiri' | 'Perlu Pendampingan' | 'Prioritas';
  catatanKhusus: string;
}

export function GuruWaliProfilPanel({
  waliId,
  groupLabel,
  students,
}: {
  waliId: string;
  groupLabel: string;
  students: Siswa[];
}) {
  const { db, setSetting } = useStore();
  const meta = useGuruWaliExportMeta();
  const key = `gw_profil_${waliId}`;

  const profilMap = useMemo(
    () => readJsonSetting<Record<string, GuruWaliProfilEntry>>(db.Pengaturan, key, {}),
    [db.Pengaturan, key]
  );

  const getKelasName = (kelasId: string) =>
    db.Kelas.find((k) => k.id === kelasId)?.nama_kelas || '-';

  const updateProfil = (siswaId: string, patch: Partial<GuruWaliProfilEntry>) => {
    const cur: GuruWaliProfilEntry = profilMap[siswaId] || {
      minatBakat: '',
      gayaBelajar: '',
      statusPendampingan: 'Mandiri',
      catatanKhusus: '',
    };
    setSetting(key, JSON.stringify({ ...profilMap, [siswaId]: { ...cur, ...patch } }));
  };

  const payload: ExportTablePayload = {
    title: `Pemetaan Profil & Minat Bakat Siswa Binaan — ${groupLabel}`,
    schoolName: meta.schoolName,
    teacherName: meta.teacherName,
    teacherNip: meta.teacherNip,
    principalName: meta.principalName,
    principalNip: meta.principalNip,
    logoDataUrl: meta.logoDataUrl,
    periodLabel: `Semester ${meta.semester} · TA ${meta.tahunAjaran}`,
    headers: ['No', 'Nama Siswa', 'Kelas', 'Minat & Bakat', 'Gaya Belajar', 'Status Pendampingan', 'Catatan Khusus'],
    rows: students.map((s, i) => {
      const p = profilMap[s.id];
      return [
        i + 1,
        s.nama,
        getKelasName(s.kelas_id),
        p?.minatBakat || '-',
        p?.gayaBelajar || '-',
        p?.statusPendampingan || 'Mandiri',
        p?.catatanKhusus || '-',
      ];
    }),
    filenameBase: `profil-siswa-binaan-${groupLabel.replace(/\s+/g, '-')}`,
    paperSize: 'A4',
    orientation: 'landscape',
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="text-xs text-slate-500 dark:text-slate-400">
          Petakan potensi, minat bakat, gaya belajar, dan tingkat kebutuhan pendampingan tiap siswa. Tersimpan otomatis.
        </div>
        <GuruWaliExportButtons payload={payload} label="Pemetaan Profil" />
      </div>

      {students.length === 0 ? (
        <EmptyState
          icon={<UserCheck className="w-5 h-5" />}
          title="Belum ada siswa binaan"
          description="Tambahkan atau pilih siswa binaan terlebih dahulu di tab Siswa & Ortu."
        />
      ) : (
        <div className="space-y-3">
          {students.map((s) => {
            const entry = profilMap[s.id] || {
              minatBakat: '',
              gayaBelajar: '',
              statusPendampingan: 'Mandiri' as const,
              catatanKhusus: '',
            };
            return (
              <div key={s.id} className="surface-card rounded-2xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {s.nama}
                    </span>
                    <span className="ml-2 text-xs text-slate-500">{getKelasName(s.kelas_id)}</span>
                  </div>
                  <select
                    value={entry.statusPendampingan}
                    onChange={(e) =>
                      updateProfil(s.id, {
                        statusPendampingan: e.target.value as GuruWaliProfilEntry['statusPendampingan'],
                      })
                    }
                    className={`${inputCls} sm:w-52`}
                  >
                    <option value="Mandiri">Status: Mandiri</option>
                    <option value="Perlu Pendampingan">Status: Perlu Pendampingan</option>
                    <option value="Prioritas">Status: Prioritas</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className={labelCls}>Minat / Bakat / Ekstra</label>
                    <input
                      type="text"
                      value={entry.minatBakat}
                      onChange={(e) => updateProfil(s.id, { minatBakat: e.target.value })}
                      placeholder="Mis. Futsal, Sains, Menggambar"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Gaya Belajar</label>
                    <select
                      value={entry.gayaBelajar}
                      onChange={(e) =>
                        updateProfil(s.id, {
                          gayaBelajar: e.target.value as GuruWaliProfilEntry['gayaBelajar'],
                        })
                      }
                      className={inputCls}
                    >
                      <option value="">-- Pilih --</option>
                      <option value="Visual">Visual</option>
                      <option value="Auditori">Auditori</option>
                      <option value="Kinestetik">Kinestetik</option>
                      <option value="Campuran">Campuran</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Catatan Kondisi / Keluarga / Target</label>
                    <input
                      type="text"
                      value={entry.catatanKhusus}
                      onChange={(e) => updateProfil(s.id, { catatanKhusus: e.target.value })}
                      placeholder="Opsional"
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ============================================================
 * 4. SURAT PANGGILAN & PENGUMUMAN GURU WALI
 * ============================================================ */
export function GuruWaliSuratPanel({ groupLabel }: { groupLabel: string }) {
  const { toast } = useStore();
  const meta = useGuruWaliExportMeta();
  const [tpl, setTpl] = useState<'umum' | 'panggilan' | 'perkembangan'>('umum');
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const defaultText = useMemo(() => {
    if (tpl === 'panggilan') {
      return `SURAT UNDANGAN / KONSELING ORANG TUA\n${meta.schoolName}\n\nYth. Bapak/Ibu Orang Tua/Wali dari ...\n\nSehubungan dengan pendampingan belajar dan perkembangan putra/putri Bapak/Ibu (${groupLabel}), kami mengundang Bapak/Ibu untuk hadir berdiskusi bersama Guru Wali pada:\n- Hari/Tanggal : ...\n- Waktu        : ... WIB\n- Tempat       : Ruang BK / Guru Wali ${meta.schoolName}\n\nAtas perhatian dan kerja sama Bapak/Ibu kami ucapkan terima kasih.\n\nGuru Wali,\n${meta.teacherName}`;
    }
    if (tpl === 'perkembangan') {
      return `Assalamu'alaikum Bapak/Ibu Orang Tua/Wali murid,\n\nSebagai Guru Wali (${groupLabel}) di ${meta.schoolName}, kami sampaikan laporan singkat perkembangan kehadiran dan keaktifan putra/putri Bapak/Ibu bulan ini...\n\nMohon dukungan di rumah agar ananda tetap semangat belajar.\n\nSalam hormat,\n${meta.teacherName}`;
    }
    return `Assalamu'alaikum Bapak/Ibu Orang Tua/Wali murid (${groupLabel}),\n\nKami informasikan kepada seluruh orang tua siswa binaan bahwa...`;
  }, [tpl, groupLabel, meta]);

  const draftKey = `${groupLabel}_${tpl}`;
  const text = drafts[draftKey] ?? defaultText;

  return (
    <div className="surface-card rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'umum', label: 'Pengumuman Umum' },
            { id: 'panggilan', label: 'Undangan Orang Tua' },
            { id: 'perkembangan', label: 'Laporan Perkembangan WA' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTpl(item.id)}
            className={`px-3 py-2 rounded-xl text-xs font-medium min-h-[38px] cursor-pointer ${
              tpl === item.id
                ? 'accent-btn'
                : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div>
        <label className={labelCls}>Teks Surat / Pengumuman ({groupLabel})</label>
        <textarea
          rows={8}
          value={text}
          onChange={(e) => setDrafts((prev) => ({ ...prev, [draftKey]: e.target.value }))}
          className={inputCls}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(text);
            toast('Teks berhasil disalin.');
          }}
          className="accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer"
        >
          <Copy className="w-4 h-4" />
          <span>Salin Teks</span>
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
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
