import { useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  Lock,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { Siswa } from '../../types';
import { formatDateShortId, todayISO } from '../../utils/date';
import {
  exportDenahVisualPdf,
  exportToExcel,
  exportToPdf,
  exportToWord,
  type ExportTablePayload,
} from '../../utils/exportDocs';
import { cleanText, generateId, isSafeImageDataUrl, safeJsonParse } from '../../utils/security';
import { EmptyState, inputCls, labelCls, Modal } from '../ui/FeedbackOverlays';

interface ExportMeta {
  kelasId: string;
  kelasName: string;
  schoolName: string;
  teacherName: string;
  teacherNip: string;
  principalName: string;
  principalNip: string;
  logoDataUrl?: string;
  semester: string;
  tahunAjaran: string;
}

function useExportMeta(kelasId: string, kelasName: string): ExportMeta {
  const { profile, settings } = useStore();
  return {
    kelasId,
    kelasName,
    schoolName: profile?.nama_sekolah || 'Sekolah',
    teacherName: profile?.nama_lengkap || profile?.nama_panggilan || 'Wali Kelas',
    teacherNip: settings.nip_guru,
    principalName: settings.nama_ks,
    principalNip: settings.nip_ks,
    logoDataUrl: isSafeImageDataUrl(settings.logo_sekolah) ? settings.logo_sekolah : undefined,
    semester: settings.semester_aktif,
    tahunAjaran: settings.tahun_ajaran_aktif,
  };
}

function ExportButtons({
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

function readJsonSetting<T>(
  pengaturan: { kunci: string; nilai: string }[],
  key: string,
  fallback: T
): T {
  const found = pengaturan.find((p) => p.kunci === key);
  if (!found || !found.nilai) return fallback;
  return safeJsonParse<T>(found.nilai) ?? fallback;
}

/* ============================================================
 * 1. STRUKTUR ORGANISASI KELAS
 * ============================================================ */
const DEFAULT_ROLES = [
  'Ketua Kelas',
  'Wakil Ketua Kelas',
  'Sekretaris 1',
  'Sekretaris 2',
  'Bendahara 1',
  'Bendahara 2',
  'Seksi Kebersihan',
  'Seksi Keamanan',
  'Seksi Kerohanian',
  'Seksi Upacara & Perlengkapan',
  'Seksi Olahraga',
];

export function StrukturKelasPanel({
  kelasId,
  kelasName,
  students,
}: {
  kelasId: string;
  kelasName: string;
  students: Siswa[];
}) {
  const { db, setSetting, toast } = useStore();
  const meta = useExportMeta(kelasId, kelasName);
  const key = `wk_struktur_${kelasId}`;

  const data = useMemo(
    () => readJsonSetting<Record<string, string>>(db.Pengaturan, key, {}),
    [db.Pengaturan, key]
  );

  const [newRole, setNewRole] = useState('');

  const allRoles = useMemo(() => {
    const customKeys = Object.keys(data).filter((k) => !DEFAULT_ROLES.includes(k));
    return [...DEFAULT_ROLES, ...customKeys];
  }, [data]);

  const updateRole = (role: string, name: string) => {
    const next = { ...data, [role]: cleanText(name, 100) };
    setSetting(key, JSON.stringify(next));
  };

  const addCustomRole = () => {
    const cleaned = cleanText(newRole, 60);
    if (!cleaned) return;
    if (allRoles.includes(cleaned)) {
      toast('Jabatan tersebut sudah ada.', 'info');
      return;
    }
    setSetting(key, JSON.stringify({ ...data, [cleaned]: '' }));
    setNewRole('');
    toast(`Jabatan "${cleaned}" ditambahkan.`);
  };

  const payload: ExportTablePayload = {
    title: `Struktur Organisasi Kelas ${kelasName}`,
    schoolName: meta.schoolName,
    teacherName: meta.teacherName,
    teacherNip: meta.teacherNip,
    principalName: meta.principalName,
    principalNip: meta.principalNip,
    logoDataUrl: meta.logoDataUrl,
    periodLabel: `Semester ${meta.semester} · TA ${meta.tahunAjaran}`,
    headers: ['No', 'Jabatan', 'Nama Pengurus'],
    rows: allRoles.map((role, idx) => [idx + 1, role, data[role] || '-']),
    filenameBase: `struktur-kelas-${kelasName.replace(/\s+/g, '-')}`,
    paperSize: 'A4',
    orientation: 'portrait',
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-slate-500 dark:text-slate-400">
          Pilih pengurus dari daftar siswa binaan atau ketik langsung. Tersimpan otomatis.
        </div>
        <ExportButtons payload={payload} label="Struktur Kelas" />
      </div>

      <div className="surface-card rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
        {allRoles.map((role) => (
          <div
            key={role}
            className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          >
            <span className="text-sm font-medium text-slate-800 dark:text-slate-100 sm:w-56 shrink-0">
              {role}
            </span>
            <div className="flex-1 flex flex-col sm:flex-row gap-2">
              <select
                value={students.some((s) => s.nama === data[role]) ? data[role] : ''}
                onChange={(e) => {
                  if (e.target.value) updateRole(role, e.target.value);
                }}
                className={`${inputCls} sm:w-56`}
                aria-label={`Pilih siswa untuk ${role}`}
              >
                <option value="">-- Pilih siswa --</option>
                {students.map((s) => (
                  <option key={s.id} value={s.nama}>
                    {s.nama}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={data[role] || ''}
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
          placeholder="Tambah jabatan lain (mis. Seksi Literasi)"
          className={inputCls}
        />
        <button
          type="button"
          onClick={addCustomRole}
          className="accent-btn inline-flex items-center gap-1.5 px-4 rounded-xl text-sm font-medium min-h-[44px] shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah</span>
        </button>
      </div>
    </div>
  );
}

/* ============================================================
 * 2. JADWAL PIKET KELAS
 * ============================================================ */
const PIKET_DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as const;

export function JadwalPiketPanel({
  kelasId,
  kelasName,
  students,
}: {
  kelasId: string;
  kelasName: string;
  students: Siswa[];
}) {
  const { db, setSetting } = useStore();
  const meta = useExportMeta(kelasId, kelasName);
  const key = `wk_piket_${kelasId}`;

  const data = useMemo(
    () => readJsonSetting<Record<string, string[]>>(db.Pengaturan, key, {}),
    [db.Pengaturan, key]
  );

  const [editingDay, setEditingDay] = useState<string | null>(null);

  const toggleStudentInDay = (day: string, nama: string) => {
    const current = Array.isArray(data[day]) ? data[day] : [];
    const exists = current.includes(nama);
    const nextList = exists ? current.filter((n) => n !== nama) : [...current, nama];
    setSetting(key, JSON.stringify({ ...data, [day]: nextList }));
  };

  const payload: ExportTablePayload = {
    title: `Jadwal Piket Kelas ${kelasName}`,
    schoolName: meta.schoolName,
    teacherName: meta.teacherName,
    teacherNip: meta.teacherNip,
    principalName: meta.principalName,
    principalNip: meta.principalNip,
    logoDataUrl: meta.logoDataUrl,
    periodLabel: `Semester ${meta.semester} · TA ${meta.tahunAjaran}`,
    headers: ['Hari', 'Petugas Piket'],
    rows: PIKET_DAYS.map((day) => [
      day,
      (data[day] || []).length > 0 ? (data[day] || []).join(', ') : '-',
    ]),
    filenameBase: `jadwal-piket-${kelasName.replace(/\s+/g, '-')}`,
    paperSize: 'A4',
    orientation: 'portrait',
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-slate-500 dark:text-slate-400">
          Atur regu piket kebersihan kelas untuk hari Senin–Sabtu.
        </div>
        <ExportButtons payload={payload} label="Jadwal Piket" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {PIKET_DAYS.map((day) => {
          const members = Array.isArray(data[day]) ? data[day] : [];
          return (
            <div key={day} className="surface-card rounded-2xl p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {day}
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {members.length} siswa
                  </span>
                </div>
                {members.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-400">Belum ada petugas piket.</p>
                ) : (
                  <ul className="mt-2.5 space-y-1 text-sm text-slate-700 dark:text-slate-200">
                    {members.map((m, i) => (
                      <li key={`${day}-${m}`} className="truncate">
                        <span className="text-xs text-slate-400 tabular-nums mr-1.5">{i + 1}.</span>
                        {m}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <button
                type="button"
                onClick={() => setEditingDay(day)}
                className="w-full py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px] cursor-pointer"
              >
                Atur Petugas {day}
              </button>
            </div>
          );
        })}
      </div>

      <Modal
        open={Boolean(editingDay)}
        title={`Pilih Petugas Piket — ${editingDay || ''}`}
        subtitle="Centang siswa yang bertugas piket pada hari ini."
        onClose={() => setEditingDay(null)}
        maxWidth="max-w-md"
      >
        {students.length === 0 ? (
          <p className="text-sm text-slate-500">Belum ada data siswa di kelas ini.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {students.map((s) => {
              const checked = editingDay ? (data[editingDay] || []).includes(s.nama) : false;
              return (
                <label
                  key={s.id}
                  className="py-2.5 flex items-center gap-3 cursor-pointer min-h-[44px]"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => editingDay && toggleStudentInDay(editingDay, s.nama)}
                    className="w-4 h-4 accent-[var(--accent)]"
                  />
                  <span className="text-sm text-slate-800 dark:text-slate-100">{s.nama}</span>
                </label>
              );
            })}
          </div>
        )}
      </Modal>
    </div>
  );
}

/* ============================================================
 * 3. DENAH TEMPAT DUDUK
 * ============================================================ */
interface DenahData {
  cols: number;
  rows: number;
  seats: Record<string, string>; // "r-c" => nama siswa
}

export function DenahDudukPanel({
  kelasId,
  kelasName,
  students,
}: {
  kelasId: string;
  kelasName: string;
  students: Siswa[];
}) {
  const { db, setSetting, toast, isPro, openAktivasiPro } = useStore();
  const meta = useExportMeta(kelasId, kelasName);
  const key = `wk_denah_${kelasId}`;

  const data = useMemo(
    () =>
      readJsonSetting<DenahData>(db.Pengaturan, key, {
        cols: 4,
        rows: 5,
        seats: {},
      }),
    [db.Pengaturan, key]
  );

  const [activeSeat, setActiveSeat] = useState<string | null>(null);

  const updateSize = (cols: number, rows: number) => {
    setSetting(
      key,
      JSON.stringify({
        ...data,
        cols: Math.max(2, Math.min(8, cols)),
        rows: Math.max(2, Math.min(8, rows)),
      })
    );
  };

  const setSeat = (seatKey: string, studentName: string) => {
    const nextSeats = { ...data.seats };
    if (!studentName) delete nextSeats[seatKey];
    else nextSeats[seatKey] = studentName;
    setSetting(key, JSON.stringify({ ...data, seats: nextSeats }));
    setActiveSeat(null);
  };

  const rowsArr = Array.from({ length: data.rows }, (_, r) => r);
  const colsArr = Array.from({ length: data.cols }, (_, c) => c);

  const payload: ExportTablePayload = {
    title: `Denah Tempat Duduk Kelas ${kelasName}`,
    schoolName: meta.schoolName,
    teacherName: meta.teacherName,
    teacherNip: meta.teacherNip,
    principalName: meta.principalName,
    principalNip: meta.principalNip,
    logoDataUrl: meta.logoDataUrl,
    periodLabel: `Semester ${meta.semester} · TA ${meta.tahunAjaran}`,
    headers: ['Baris', ...colsArr.map((c) => `Kolom ${c + 1}`)],
    rows: rowsArr.map((r) => [
      `Baris ${r + 1}`,
      ...colsArr.map((c) => data.seats[`${r}-${c}`] || '(kosong)'),
    ]),
    filenameBase: `denah-duduk-${kelasName.replace(/\s+/g, '-')}`,
    paperSize: 'A4',
    orientation: 'landscape',
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span>Kolom</span>
            <input
              type="number"
              min={2}
              max={8}
              value={data.cols}
              onChange={(e) => updateSize(Number(e.target.value) || 4, data.rows)}
              className="w-14 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-center"
            />
          </label>
          <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span>Baris</span>
            <input
              type="number"
              min={2}
              max={8}
              value={data.rows}
              onChange={(e) => updateSize(data.cols, Number(e.target.value) || 5)}
              className="w-14 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-center"
            />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (!isPro) {
                openAktivasiPro();
                return;
              }
              exportDenahVisualPdf({
                kelasName,
                schoolName: meta.schoolName,
                teacherName: meta.teacherName,
                teacherNip: meta.teacherNip,
                principalName: meta.principalName,
                principalNip: meta.principalNip,
                logoDataUrl: meta.logoDataUrl,
                periodLabel: `Semester ${meta.semester} · TA ${meta.tahunAjaran}`,
                rows: data.rows,
                cols: data.cols,
                seats: data.seats,
                filenameBase: `denah-visual-${kelasName.replace(/\s+/g, '-')}`,
              });
              toast('Denah duduk visual (.pdf) berhasil diunduh.');
            }}
            className="accent-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold min-h-[38px] cursor-pointer whitespace-nowrap"
          >
            {isPro ? <Printer className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>Cetak Denah Visual</span>
          </button>
          <ExportButtons payload={payload} label="Denah Duduk" />
        </div>
      </div>

      <div className="surface-card rounded-2xl p-4 space-y-3 overflow-x-auto">
        <div className="mx-auto max-w-xs rounded-xl surface-muted py-2 text-center text-xs font-semibold text-slate-600 dark:text-slate-300">
          Meja Guru / Papan Tulis
        </div>

        <div
          className="grid gap-2 min-w-[460px]"
          style={{ gridTemplateColumns: `repeat(${data.cols}, minmax(0, 1fr))` }}
        >
          {rowsArr.flatMap((r) =>
            colsArr.map((c) => {
              const sk = `${r}-${c}`;
              const occupant = data.seats[sk] || '';
              return (
                <button
                  key={sk}
                  type="button"
                  onClick={() => setActiveSeat(sk)}
                  className={`min-h-[58px] rounded-xl border p-2 text-left transition-colors cursor-pointer flex flex-col justify-between ${
                    occupant
                      ? 'accent-soft-bg accent-border'
                      : 'border-dashed border-slate-300 dark:border-slate-700 text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <span className="text-[10px] opacity-70 tabular-nums">
                    B{r + 1}·K{c + 1}
                  </span>
                  <span className="text-xs font-medium truncate">
                    {occupant || 'Kosong'}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      <Modal
        open={Boolean(activeSeat)}
        title={`Pilih Siswa untuk Bangku ${activeSeat ? `B${Number(activeSeat.split('-')[0]) + 1} · K${Number(activeSeat.split('-')[1]) + 1}` : ''}`}
        onClose={() => setActiveSeat(null)}
        maxWidth="max-w-sm"
      >
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => activeSeat && setSeat(activeSeat, '')}
            className="w-full text-left px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm text-rose-600 dark:text-rose-400 cursor-pointer min-h-[42px]"
          >
            Kosongkan bangku
          </button>
          {students.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => activeSeat && setSeat(activeSeat, s.nama)}
              className="w-full text-left px-3.5 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100 cursor-pointer min-h-[42px]"
            >
              {s.nama}
            </button>
          ))}
        </div>
      </Modal>
    </div>
  );
}

/* ============================================================
 * 4. INVENTARIS KELAS
 * ============================================================ */
interface InventarisItem {
  id: string;
  nama: string;
  jumlah: number;
  kondisi: 'Baik' | 'Rusak Ringan' | 'Rusak Berat';
  keterangan: string;
}

export function InventarisPanel({
  kelasId,
  kelasName,
}: {
  kelasId: string;
  kelasName: string;
}) {
  const { db, setSetting, askConfirm, toast } = useStore();
  const meta = useExportMeta(kelasId, kelasName);
  const key = `wk_inventaris_${kelasId}`;

  const items = useMemo(
    () => readJsonSetting<InventarisItem[]>(db.Pengaturan, key, []),
    [db.Pengaturan, key]
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<InventarisItem | null>(null);
  const [form, setForm] = useState({
    nama: '',
    jumlah: '1',
    kondisi: 'Baik' as InventarisItem['kondisi'],
    keterangan: '',
  });

  const openAdd = () => {
    setEditing(null);
    setForm({ nama: '', jumlah: '1', kondisi: 'Baik', keterangan: '' });
    setModalOpen(true);
  };

  const openEdit = (it: InventarisItem) => {
    setEditing(it);
    setForm({
      nama: it.nama,
      jumlah: String(it.jumlah),
      kondisi: it.kondisi,
      keterangan: it.keterangan,
    });
    setModalOpen(true);
  };

  const saveItem = (e: React.FormEvent) => {
    e.preventDefault();
    const nama = cleanText(form.nama, 100);
    if (!nama) return;
    const item: InventarisItem = {
      id: editing ? editing.id : generateId(),
      nama,
      jumlah: Math.max(1, Number(form.jumlah) || 1),
      kondisi: form.kondisi,
      keterangan: cleanText(form.keterangan, 200),
    };
    const next = editing
      ? items.map((x) => (x.id === editing.id ? item : x))
      : [...items, item];
    setSetting(key, JSON.stringify(next));
    toast('Data inventaris kelas disimpan.');
    setModalOpen(false);
  };

  const payload: ExportTablePayload = {
    title: `Daftar Inventaris Kelas ${kelasName}`,
    schoolName: meta.schoolName,
    teacherName: meta.teacherName,
    teacherNip: meta.teacherNip,
    principalName: meta.principalName,
    principalNip: meta.principalNip,
    logoDataUrl: meta.logoDataUrl,
    periodLabel: `Semester ${meta.semester} · TA ${meta.tahunAjaran}`,
    headers: ['No', 'Nama Barang', 'Jumlah', 'Kondisi', 'Keterangan'],
    rows: items.map((it, idx) => [idx + 1, it.nama, it.jumlah, it.kondisi, it.keterangan || '-']),
    filenameBase: `inventaris-kelas-${kelasName.replace(/\s+/g, '-')}`,
    paperSize: 'A4',
    orientation: 'portrait',
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <ExportButtons payload={payload} label="Inventaris Kelas" />
        <button
          type="button"
          onClick={openAdd}
          className="accent-btn inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Barang</span>
        </button>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<Plus className="w-5 h-5" />}
          title="Belum ada inventaris kelas"
          description="Catat meja, kursi, papan tulis, sapu, jam dinding, dan perlengkapan kelas lainnya."
          actionLabel="Tambah Barang"
          onAction={openAdd}
        />
      ) : (
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-2.5">Nama Barang</th>
                  <th className="px-3 py-2.5 text-right">Jumlah</th>
                  <th className="px-3 py-2.5">Kondisi</th>
                  <th className="px-3 py-2.5">Keterangan</th>
                  <th className="px-3 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                {items.map((it) => (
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
                            title: 'Hapus barang inventaris?',
                            message: `"${it.nama}" akan dihapus dari daftar inventaris.`,
                            confirmLabel: 'Hapus',
                            destructive: true,
                            onConfirm: () => {
                              setSetting(
                                key,
                                JSON.stringify(items.filter((x) => x.id !== it.id))
                              );
                              toast('Barang inventaris dihapus.');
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
        title={editing ? 'Edit Inventaris' : 'Tambah Barang Inventaris'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={saveItem} className="space-y-4">
          <div>
            <label className={labelCls}>Nama Barang *</label>
            <input
              type="text"
              required
              value={form.nama}
              onChange={(e) => setForm({ ...form, nama: e.target.value })}
              placeholder="Contoh: Meja Siswa"
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Jumlah</label>
              <input
                type="number"
                min={1}
                value={form.jumlah}
                onChange={(e) => setForm({ ...form, jumlah: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Kondisi</label>
              <select
                value={form.kondisi}
                onChange={(e) =>
                  setForm({ ...form, kondisi: e.target.value as InventarisItem['kondisi'] })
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
    </div>
  );
}

/* ============================================================
 * 5. KAS KELAS
 * ============================================================ */
interface KasTx {
  id: string;
  tanggal: string;
  jenis: 'Masuk' | 'Keluar';
  uraian: string;
  nominal: number;
}

function formatRp(n: number): string {
  return `Rp ${n.toLocaleString('id-ID')}`;
}

export function KasKelasPanel({
  kelasId,
  kelasName,
}: {
  kelasId: string;
  kelasName: string;
}) {
  const { db, setSetting, askConfirm, toast } = useStore();
  const meta = useExportMeta(kelasId, kelasName);
  const key = `wk_kas_${kelasId}`;

  const txs = useMemo(
    () =>
      [...readJsonSetting<KasTx[]>(db.Pengaturan, key, [])].sort((a, b) =>
        b.tanggal.localeCompare(a.tanggal)
      ),
    [db.Pengaturan, key]
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    tanggal: todayISO(),
    jenis: 'Masuk' as KasTx['jenis'],
    uraian: '',
    nominal: '',
  });

  const totalMasuk = txs.filter((t) => t.jenis === 'Masuk').reduce((s, t) => s + t.nominal, 0);
  const totalKeluar = txs.filter((t) => t.jenis === 'Keluar').reduce((s, t) => s + t.nominal, 0);
  const saldo = totalMasuk - totalKeluar;

  const saveTx = (e: React.FormEvent) => {
    e.preventDefault();
    const uraian = cleanText(form.uraian, 180);
    const nominal = Math.max(0, Number(form.nominal) || 0);
    if (!uraian || nominal <= 0) {
      toast('Uraian dan nominal lebih dari 0 wajib diisi.', 'error');
      return;
    }
    const next: KasTx[] = [
      {
        id: generateId(),
        tanggal: form.tanggal,
        jenis: form.jenis,
        uraian,
        nominal,
      },
      ...txs,
    ];
    setSetting(key, JSON.stringify(next));
    toast('Transaksi kas kelas dicatat.');
    setModalOpen(false);
    setForm({ tanggal: todayISO(), jenis: 'Masuk', uraian: '', nominal: '' });
  };

  const payload: ExportTablePayload = {
    title: `Laporan Kas Kelas ${kelasName}`,
    schoolName: meta.schoolName,
    teacherName: meta.teacherName,
    teacherNip: meta.teacherNip,
    principalName: meta.principalName,
    principalNip: meta.principalNip,
    logoDataUrl: meta.logoDataUrl,
    periodLabel: `Semester ${meta.semester} · TA ${meta.tahunAjaran}`,
    headers: ['No', 'Tanggal', 'Uraian', 'Pemasukan', 'Pengeluaran'],
    rows: [
      ...txs
        .slice()
        .reverse()
        .map((t, idx) => [
          idx + 1,
          formatDateShortId(t.tanggal),
          t.uraian,
          t.jenis === 'Masuk' ? t.nominal : 0,
          t.jenis === 'Keluar' ? t.nominal : 0,
        ]),
      ['', '', 'TOTAL', totalMasuk, totalKeluar],
      ['', '', 'SALDO AKHIR', saldo, ''],
    ],
    filenameBase: `kas-kelas-${kelasName.replace(/\s+/g, '-')}`,
    paperSize: 'A4',
    orientation: 'portrait',
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs text-slate-500">Total Pemasukan</div>
          <div className="mt-1 text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatRp(totalMasuk)}
          </div>
        </div>
        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs text-slate-500">Total Pengeluaran</div>
          <div className="mt-1 text-lg font-bold tabular-nums text-rose-700 dark:text-rose-400">
            {formatRp(totalKeluar)}
          </div>
        </div>
        <div className="surface-card rounded-2xl p-4">
          <div className="text-xs text-slate-500">Saldo Kas Kelas</div>
          <div className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {formatRp(saldo)}
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <ExportButtons payload={payload} label="Laporan Kas Kelas" />
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="accent-btn inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Catat Transaksi</span>
        </button>
      </div>

      {txs.length === 0 ? (
        <EmptyState
          icon={<Plus className="w-5 h-5" />}
          title="Belum ada transaksi kas kelas"
          description="Catat pemasukan iuran dan pengeluaran keperluan kelas dengan perhitungan saldo otomatis."
          actionLabel="Catat Transaksi"
          onAction={() => setModalOpen(true)}
        />
      ) : (
        <div className="surface-card rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {txs.map((t) => (
            <div key={t.id} className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                  {t.uraian}
                </div>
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
                  {t.jenis === 'Masuk' ? '+' : '-'}
                  {formatRp(t.nominal)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    askConfirm({
                      title: 'Hapus transaksi kas?',
                      message: `Transaksi "${t.uraian}" akan dihapus.`,
                      confirmLabel: 'Hapus',
                      destructive: true,
                      onConfirm: () => {
                        setSetting(key, JSON.stringify(txs.filter((x) => x.id !== t.id)));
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

      <Modal
        open={modalOpen}
        title="Catat Transaksi Kas Kelas"
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={saveTx} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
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
              <label className={labelCls}>Jenis</label>
              <select
                value={form.jenis}
                onChange={(e) => setForm({ ...form, jenis: e.target.value as KasTx['jenis'] })}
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
              value={form.uraian}
              onChange={(e) => setForm({ ...form, uraian: e.target.value })}
              placeholder="Contoh: Iuran kas mingguan / Beli spidol"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Nominal (Rp) *</label>
            <input
              type="number"
              min={1}
              required
              value={form.nominal}
              onChange={(e) => setForm({ ...form, nominal: e.target.value })}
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
    </div>
  );
}
