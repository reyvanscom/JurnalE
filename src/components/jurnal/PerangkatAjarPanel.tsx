import { useMemo, useRef, useState } from 'react';
import { BookMarked, Download, Edit3, Plus, Trash2, Upload } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { Absensi, Pengaturan, Siswa } from '../../types';
import { nowISO } from '../../utils/date';
import { cleanText, generateId, safeJsonParse } from '../../utils/security';
import { EmptyState, inputCls, labelCls, Modal } from '../ui/FeedbackOverlays';

export type PerangkatJenis = 'TP/ATP' | 'Prota' | 'Promes' | 'Modul Ajar';

export interface PerangkatAjarItem {
  id: string;
  jenis: PerangkatJenis;
  kode: string;
  kelas_id: string;
  mata_pelajaran: string;
  semester: 'Ganjil' | 'Genap';
  materi: string;
  kegiatan_inti: string;
  target_pertemuan: number;
  created_at: string;
}

export const PERANGKAT_STORAGE_KEY = 'jurnal_perangkat_ajar_v1';
const JENIS_OPTIONS: PerangkatJenis[] = ['TP/ATP', 'Prota', 'Promes', 'Modul Ajar'];

export function parsePerangkatList(pengaturan: Pengaturan[]): PerangkatAjarItem[] {
  const found = pengaturan.find((p) => p.kunci === PERANGKAT_STORAGE_KEY);
  if (!found?.nilai) return [];
  const parsed = safeJsonParse<PerangkatAjarItem[]>(found.nilai);
  return Array.isArray(parsed) ? parsed : [];
}

export interface AttendanceDigest {
  h: number;
  s: number;
  i: number;
  a: number;
  total: number;
  absentList: string[];
  sourceLabel: string;
}

export function getAttendanceDigest(
  absensiList: Absensi[],
  siswaList: Siswa[],
  tanggal: string,
  kelasId: string,
  mapel: string
): AttendanceDigest {
  const normMapel = mapel.trim().toLowerCase();
  const sameDayClass = absensiList.filter(
    (a) => a.tanggal === tanggal && a.kelas_id === kelasId
  );
  const byMapel = normMapel
    ? sameDayClass.filter((a) => (a.mata_pelajaran || '').trim().toLowerCase() === normMapel)
    : [];
  const byHarian = sameDayClass.filter(
    (a) => (a.mata_pelajaran || '').trim().toLowerCase() === 'harian'
  );

  const source =
    byMapel.length > 0 ? byMapel : byHarian.length > 0 ? byHarian : sameDayClass;
  const sourceLabel =
    byMapel.length > 0
      ? mapel
      : byHarian.length > 0
        ? 'Absensi Harian'
        : sameDayClass[0]?.mata_pelajaran || '';

  const nameById = new Map(siswaList.map((s) => [s.id, s.nama]));
  let h = 0;
  let s = 0;
  let i = 0;
  let a = 0;
  const absentList: string[] = [];

  for (const rec of source) {
    if (rec.status === 'H') h += 1;
    else {
      if (rec.status === 'S') s += 1;
      else if (rec.status === 'I') i += 1;
      else if (rec.status === 'A') a += 1;
      const studentName = nameById.get(rec.siswa_id);
      if (studentName) absentList.push(`${studentName} (${rec.status})`);
    }
  }

  return { h, s, i, a, total: h + s + i + a, absentList, sourceLabel };
}

export async function compressJournalPhoto(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
    throw new Error('Format foto harus JPG, PNG, atau WebP.');
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 720;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        let out = canvas.toDataURL('image/jpeg', 0.72);
        if (out.length > 38000) out = canvas.toDataURL('image/jpeg', 0.54);
        if (out.length > 42000) out = canvas.toDataURL('image/jpeg', 0.38);
        if (out.length > 45000) {
          reject(new Error('Ukuran foto masih terlalu besar setelah dikompres.'));
          return;
        }
        resolve(out);
      };
      img.onerror = () => reject(new Error('File gambar tidak valid.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Gagal membaca file foto.'));
    reader.readAsDataURL(file);
  });
}

export async function compressJournalPhotoForDrive(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
    throw new Error('Format foto harus JPG, PNG, atau WebP.');
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        let out = canvas.toDataURL('image/jpeg', 0.82);
        if (out.length > 600000) out = canvas.toDataURL('image/jpeg', 0.65);
        resolve(out);
      };
      img.onerror = () => reject(new Error('File gambar tidak valid.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Gagal membaca file foto.'));
    reader.readAsDataURL(file);
  });
}

export function PerangkatAjarPanel({
  onUseInJournal,
}: {
  onUseInJournal: (item: PerangkatAjarItem) => void;
}) {
  const { db, profile, settings, setSetting, askConfirm, toast } = useStore();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [filterKelas, setFilterKelas] = useState('');
  const [filterJenis, setFilterJenis] = useState<'' | PerangkatJenis>('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PerangkatAjarItem | null>(null);

  const [form, setForm] = useState({
    jenis: 'TP/ATP' as PerangkatJenis,
    kode: '',
    kelas_id: '',
    mata_pelajaran: profile?.mata_pelajaran || '',
    semester: settings.semester_aktif as 'Ganjil' | 'Genap',
    materi: '',
    kegiatan_inti: '',
    target_pertemuan: '2',
  });

  const items = useMemo(() => parsePerangkatList(db.Pengaturan), [db.Pengaturan]);

  const filtered = useMemo(
    () =>
      items.filter(
        (it) =>
          (!filterKelas || it.kelas_id === filterKelas || it.kelas_id === '') &&
          (!filterJenis || it.jenis === filterJenis)
      ),
    [items, filterKelas, filterJenis]
  );

  const saveList = (next: PerangkatAjarItem[], message?: string) => {
    setSetting(PERANGKAT_STORAGE_KEY, JSON.stringify(next));
    if (message) toast(message);
  };

  const getKelasName = (kId: string) =>
    !kId ? 'Semua Kelas' : db.Kelas.find((k) => k.id === kId)?.nama_kelas || '-';

  // Hitung ketercapaian masing-masing TP/materi dari Jurnal Mengajar
  const progressByItem = useMemo(() => {
    const map = new Map<string, number>();
    for (const it of items) {
      const needle = it.materi.trim().toLowerCase();
      const kode = it.kode.trim().toLowerCase();
      const count = db.Jurnal.filter((j) => {
        if (it.kelas_id && j.kelas_id !== it.kelas_id) return false;
        const jMateri = (j.materi || '').trim().toLowerCase();
        return (
          (needle && (jMateri === needle || jMateri.includes(needle) || needle.includes(jMateri))) ||
          (kode && jMateri.includes(kode))
        );
      }).length;
      map.set(it.id, count);
    }
    return map;
  }, [items, db.Jurnal]);

  const totalTargetAll = filtered.reduce((sum, it) => sum + Math.max(1, it.target_pertemuan || 1), 0);
  const totalDoneAll = filtered.reduce(
    (sum, it) => sum + Math.min(Math.max(1, it.target_pertemuan || 1), progressByItem.get(it.id) || 0),
    0
  );
  const overallPct = totalTargetAll > 0 ? Math.min(100, Math.round((totalDoneAll / totalTargetAll) * 100)) : 0;

  const openAdd = () => {
    setEditing(null);
    setForm({
      jenis: 'TP/ATP',
      kode: `TP-${items.length + 1}`,
      kelas_id: filterKelas || '',
      mata_pelajaran: profile?.mata_pelajaran || '',
      semester: settings.semester_aktif,
      materi: '',
      kegiatan_inti: '',
      target_pertemuan: '2',
    });
    setModalOpen(true);
  };

  const openEdit = (it: PerangkatAjarItem) => {
    setEditing(it);
    setForm({
      jenis: it.jenis,
      kode: it.kode,
      kelas_id: it.kelas_id,
      mata_pelajaran: it.mata_pelajaran,
      semester: it.semester,
      materi: it.materi,
      kegiatan_inti: it.kegiatan_inti,
      target_pertemuan: String(it.target_pertemuan || 1),
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const materi = cleanText(form.materi, 300);
    if (!materi) {
      toast('Uraian materi / Tujuan Pembelajaran wajib diisi.', 'error');
      return;
    }
    const nextItem: PerangkatAjarItem = {
      id: editing ? editing.id : generateId(),
      jenis: form.jenis,
      kode: cleanText(form.kode, 30),
      kelas_id: form.kelas_id,
      mata_pelajaran: cleanText(form.mata_pelajaran, 100),
      semester: form.semester,
      materi,
      kegiatan_inti: cleanText(form.kegiatan_inti, 800),
      target_pertemuan: Math.max(1, Math.min(50, Number(form.target_pertemuan) || 1)),
      created_at: editing ? editing.created_at : nowISO(),
    };
    const nextList = editing
      ? items.map((x) => (x.id === editing.id ? nextItem : x))
      : [...items, nextItem];
    saveList(nextList, editing ? 'Perangkat ajar diperbarui.' : 'Perangkat ajar ditambahkan.');
    setModalOpen(false);
  };

  const downloadTemplate = async () => {
    const XLSX = await import('xlsx');
    const aoa = [
      ['Jenis', 'Kode', 'Kelas', 'Mata Pelajaran', 'Semester', 'Materi / TP', 'Kegiatan Inti', 'Target Pertemuan'],
      [
        'TP/ATP',
        'TP-1',
        db.Kelas[0]?.nama_kelas || 'Semua Kelas',
        profile?.mata_pelajaran || 'Matematika',
        settings.semester_aktif,
        'Memahami operasi hitung bilangan bulat dan pecahan',
        'Diskusi kelompok dan latihan soal kontekstual',
        2,
      ],
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
      { wch: 12 },
      { wch: 10 },
      { wch: 14 },
      { wch: 18 },
      { wch: 10 },
      { wch: 44 },
      { wch: 36 },
      { wch: 16 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'PerangkatAjar');
    XLSX.writeFile(wb, 'template-perangkat-ajar-tp-atp.xlsx');
    toast('Template Excel TP/ATP diunduh.');
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const XLSX = await import('xlsx');
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
      const kelasByName = new Map(
        db.Kelas.map((k) => [k.nama_kelas.trim().toLowerCase(), k.id])
      );
      const added: PerangkatAjarItem[] = [];
      const ts = nowISO();

      for (const r of rows) {
        const lower: Record<string, unknown> = {};
        Object.keys(r).forEach((k) => {
          lower[k.trim().toLowerCase()] = r[k];
        });
        const materi = cleanText(
          String(lower['materi / tp'] || lower.materi || lower.tp || lower['tujuan pembelajaran'] || ''),
          300
        );
        if (!materi) continue;
        const rawJenis = String(lower.jenis || 'TP/ATP').trim();
        const jenis: PerangkatJenis = JENIS_OPTIONS.includes(rawJenis as PerangkatJenis)
          ? (rawJenis as PerangkatJenis)
          : 'TP/ATP';
        const rawKelas = String(lower.kelas || '').trim().toLowerCase();
        const kelas_id = kelasByName.get(rawKelas) || '';
        const sem = String(lower.semester || '').toLowerCase() === 'genap' ? 'Genap' : 'Ganjil';

        added.push({
          id: generateId(),
          jenis,
          kode: cleanText(String(lower.kode || `TP-${items.length + added.length + 1}`), 30),
          kelas_id,
          mata_pelajaran: cleanText(
            String(lower['mata pelajaran'] || lower.mapel || profile?.mata_pelajaran || ''),
            100
          ),
          semester: sem,
          materi,
          kegiatan_inti: cleanText(String(lower['kegiatan inti'] || lower.kegiatan || ''), 800),
          target_pertemuan: Math.max(1, Number(lower['target pertemuan'] || lower.target || 2) || 2),
          created_at: ts,
        });
      }

      if (added.length === 0) {
        toast('Tidak ada baris Materi / TP yang terbaca dari file Excel.', 'error');
        return;
      }
      saveList([...items, ...added], `${added.length} perangkat ajar berhasil diimpor.`);
    } catch {
      toast('Gagal membaca file Excel Perangkat Ajar.', 'error');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar & Ketercapaian */}
      <div className="surface-card rounded-2xl p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Bank Perangkat Ajar (TP/ATP, Prota, Promes &amp; Modul Ajar)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {filtered.length} materi terdaftar · Ketercapaian keseluruhan{' '}
              <strong className="text-slate-900 dark:text-slate-100">{overallPct}%</strong> (
              {totalDoneAll}/{totalTargetAll} pertemuan)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={downloadTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px] cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Template Excel</span>
            </button>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px] cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              <span>Impor Excel</span>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleImportExcel}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={openAdd}
              className="accent-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold min-h-[40px] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah TP / Materi</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className={labelCls}>Filter Kelas</label>
            <select
              value={filterKelas}
              onChange={(e) => setFilterKelas(e.target.value)}
              className={inputCls}
            >
              <option value="">Semua kelas</option>
              {db.Kelas.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nama_kelas}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Jenis Perangkat</label>
            <select
              value={filterJenis}
              onChange={(e) => setFilterJenis(e.target.value as '' | PerangkatJenis)}
              className={inputCls}
            >
              <option value="">Semua jenis</option>
              {JENIS_OPTIONS.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<BookMarked className="w-5 h-5" />}
          title="Belum ada perangkat ajar (TP/ATP)"
          description="Simpan daftar Tujuan Pembelajaran, Prota/Promes, atau Modul Ajar agar bisa dipilih langsung saat menulis jurnal dan dipantau ketercapaiannya."
          actionLabel="Tambah TP / Materi"
          onAction={openAdd}
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((it) => {
            const done = progressByItem.get(it.id) || 0;
            const target = Math.max(1, it.target_pertemuan || 1);
            const pct = Math.min(100, Math.round((done / target) * 100));
            return (
              <div
                key={it.id}
                className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {it.jenis}
                    {it.kode ? ` · ${it.kode}` : ''} · {getKelasName(it.kelas_id)} ·{' '}
                    {it.mata_pelajaran || '-'} · Semester {it.semester}
                  </div>
                  <div className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                    {it.materi}
                  </div>
                  {it.kegiatan_inti && (
                    <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {it.kegiatan_inti}
                    </div>
                  )}
                  <div className="pt-1 max-w-md">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mb-1">
                      <span>
                        Ketercapaian di Jurnal: {done}/{target} pertemuan
                      </span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {pct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-blue-50 dark:bg-blue-950/60 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#1d4ed8] via-[#2563eb] to-[#0ea5e9]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onUseInJournal(it)}
                    className="px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-[#1d4ed8] dark:text-sky-300 hover:bg-blue-100 dark:hover:bg-blue-950 text-xs font-semibold min-h-[40px] cursor-pointer whitespace-nowrap"
                  >
                    Pakai di Jurnal
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(it)}
                    className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    aria-label={`Edit ${it.materi}`}
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      askConfirm({
                        title: 'Hapus perangkat ajar?',
                        message: `"${it.materi}" akan dihapus dari daftar perangkat ajar.`,
                        confirmLabel: 'Hapus',
                        destructive: true,
                        onConfirm: () =>
                          saveList(
                            items.filter((x) => x.id !== it.id),
                            'Perangkat ajar dihapus.'
                          ),
                      })
                    }
                    className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 cursor-pointer"
                    aria-label={`Hapus ${it.materi}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editing ? 'Edit Perangkat Ajar' : 'Tambah Perangkat Ajar / TP'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Jenis Perangkat</label>
              <select
                value={form.jenis}
                onChange={(e) => setForm({ ...form, jenis: e.target.value as PerangkatJenis })}
                className={inputCls}
              >
                {JENIS_OPTIONS.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Kode / Bab</label>
              <input
                type="text"
                value={form.kode}
                onChange={(e) => setForm({ ...form, kode: e.target.value })}
                placeholder="TP-1 / Bab 1"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>Kelas</label>
              <select
                value={form.kelas_id}
                onChange={(e) => setForm({ ...form, kelas_id: e.target.value })}
                className={inputCls}
              >
                <option value="">Semua kelas</option>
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
                value={form.mata_pelajaran}
                onChange={(e) => setForm({ ...form, mata_pelajaran: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Semester</label>
              <select
                value={form.semester}
                onChange={(e) => setForm({ ...form, semester: e.target.value as 'Ganjil' | 'Genap' })}
                className={inputCls}
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
          </div>

          <div>
            <label className={labelCls}>Tujuan Pembelajaran (TP) / Materi Pokok *</label>
            <input
              type="text"
              required
              value={form.materi}
              onChange={(e) => setForm({ ...form, materi: e.target.value })}
              placeholder="Contoh: Menyelesaikan masalah persamaan linear satu variabel"
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>Rencana Kegiatan / Langkah Inti (opsional)</label>
            <textarea
              rows={2}
              value={form.kegiatan_inti}
              onChange={(e) => setForm({ ...form, kegiatan_inti: e.target.value })}
              placeholder="Akan otomatis mengisi kolom Kegiatan saat dipilih di Jurnal"
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>Target Pertemuan</label>
            <input
              type="number"
              min={1}
              max={50}
              value={form.target_pertemuan}
              onChange={(e) => setForm({ ...form, target_pertemuan: e.target.value })}
              className={inputCls}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[44px] cursor-pointer"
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
    </div>
  );
}
