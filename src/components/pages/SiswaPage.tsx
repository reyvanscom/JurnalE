import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ClipboardPaste,
  Download,
  Edit3,
  FolderPlus,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { Gender, Kelas, Siswa, StudentStatus } from '../../types';
import { nowISO } from '../../utils/date';
import { cleanText, generateId, neutralizeFormula } from '../../utils/security';
import { EmptyState, inputCls, labelCls, Modal, SectionHeader } from '../ui/FeedbackOverlays';

const TINGKAT_OPTIONS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
const ROMBEL_OPTIONS = ['A', 'B', 'C', 'D', 'E', 'F'];

interface ImportPreviewRow {
  rowNum: number;
  kelasName: string;
  isNewKelas: boolean;
  nis: string;
  nisn: string;
  nama: string;
  jenis_kelamin: Gender;
  tanggal_lahir: string;
  nama_orang_tua: string;
  no_hp_orang_tua: string;
  alamat: string;
  issue?: string;
}

interface TemplateOption {
  id: 'multi_lengkap' | 'multi_ringkas' | 'single_lengkap';
  title: string;
  description: string;
  filename: string;
  headers: string[];
  colWidths: number[];
  sampleRows: (string | number)[][];
  notes: string[];
}

const EXCEL_TEMPLATES: TemplateOption[] = [
  {
    id: 'multi_lengkap',
    title: 'Semua Kelas — Lengkap',
    description:
      'Upload banyak kelas sekaligus dalam 1 file lengkap dengan NIS, NISN, nama orang tua, kontak WA, dan alamat.',
    filename: 'template-siswa-semua-kelas-lengkap.xlsx',
    headers: [
      'Nama Siswa',
      'Kelas',
      'NIS',
      'NISN',
      'JK (L/P)',
      'Tanggal Lahir (YYYY-MM-DD)',
      'Nama Orang Tua',
      'Kontak WA',
      'Alamat',
    ],
    colWidths: [24, 12, 12, 14, 10, 22, 22, 16, 28],
    sampleRows: [
      ['Ahmad Pratama', '7 A', '260001', '0123456789', 'L', '2013-05-10', 'Budi Pratama', '081234567890', 'Jl. Melati No. 12'],
      ['Siti Aisyah', '7 B', '260002', '0123456790', 'P', '2013-08-21', 'Hendra Wijaya', '085612345678', 'Jl. Mawar No. 5'],
      ['Rizky Maulana', '8 A', '260003', '0123456791', 'L', '2012-11-04', 'Dedi Maulana', '081398765432', 'Jl. Anggrek No. 3'],
    ],
    notes: [
      'Kolom Wajib: Nama Siswa dan Kelas.',
      'Jika nama kelas pada kolom Kelas belum ada di aplikasi, kelas baru akan dibuat otomatis saat impor.',
      'JK diisi L (Laki-laki) atau P (Perempuan).',
      'Kontak WA ditulis 08xxxxxxxxxx (boleh awali tanda petik satu di Excel agar angka 0 tidak hilang).',
      'Hapus atau ganti baris contoh sebelum mengunggah file.',
    ],
  },
  {
    id: 'multi_ringkas',
    title: 'Semua Kelas — Ringkas',
    description: 'Format cepat untuk mengunggah daftar nama siswa lintas kelas dalam 1 file.',
    filename: 'template-siswa-semua-kelas-ringkas.xlsx',
    headers: ['Nama Siswa', 'Kelas', 'JK (L/P)', 'NIS'],
    colWidths: [26, 12, 10, 14],
    sampleRows: [
      ['Ahmad Pratama', '7 A', 'L', '260001'],
      ['Siti Aisyah', '7 B', 'P', '260002'],
      ['Rizky Maulana', '8 A', 'L', '260003'],
    ],
    notes: [
      'Cocok untuk input awal cepat banyak kelas sekaligus.',
      'Kelas yang belum terdaftar akan dibuat otomatis saat konfirmasi impor.',
      'Biodata orang tua, WA, dan alamat dapat dilengkapi nanti lewat tombol Edit.',
    ],
  },
  {
    id: 'single_lengkap',
    title: 'Satu Kelas — Lengkap',
    description: 'Untuk mengunggah data lengkap ke satu kelas pilihan Anda di aplikasi.',
    filename: 'template-siswa-satu-kelas-lengkap.xlsx',
    headers: [
      'NIS',
      'NISN',
      'Nama Siswa',
      'JK (L/P)',
      'Tanggal Lahir (YYYY-MM-DD)',
      'Nama Orang Tua',
      'Kontak WA',
      'Alamat',
    ],
    colWidths: [12, 14, 24, 10, 22, 22, 16, 28],
    sampleRows: [
      ['260001', '0123456789', 'Ahmad Pratama', 'L', '2013-05-10', 'Budi Pratama', '081234567890', 'Jl. Melati No. 12'],
      ['260002', '0123456790', 'Siti Aisyah', 'P', '2013-08-21', 'Hendra Wijaya', '085612345678', 'Jl. Mawar No. 5'],
    ],
    notes: [
      'File ini tidak memiliki kolom Kelas — seluruh siswa akan dimasukkan ke kelas tujuan yang Anda pilih saat impor.',
      'Kolom Wajib: Nama Siswa.',
    ],
  },
];

export function SiswaPage({
  initialKelasId,
  initialSearch,
}: {
  initialKelasId?: string;
  initialSearch?: string;
} = {}) {
  const { db, settings, saveRecord, saveMany, deleteRecord, askConfirm, toast } = useStore();
  const [selectedKelas, setSelectedKelas] = useState<string>(initialKelasId ?? '');
  const [search, setSearch] = useState(initialSearch ?? '');
  const [filterGender, setFilterGender] = useState<'ALL' | Gender>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | StudentStatus>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [kelasModalOpen, setKelasModalOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<Siswa | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [previewRows, setPreviewRows] = useState<ImportPreviewRow[]>([]);
  const [importHasKelasCol, setImportHasKelasCol] = useState(false);
  const [importTargetKelas, setImportTargetKelas] = useState<string>(
    initialKelasId || db.Kelas[0]?.id || ''
  );
  const fileRef = useRef<HTMLInputElement | null>(null);

  // State kelola kelas
  const [tingkatDraft, setTingkatDraft] = useState('7');
  const [rombelDraft, setRombelDraft] = useState('A');
  const [manualKelasDraft, setManualKelasDraft] = useState('');
  const [editingKelasId, setEditingKelasId] = useState<string | null>(null);
  const [editingKelasName, setEditingKelasName] = useState('');

  const [form, setForm] = useState({
    kelas_id: initialKelasId || db.Kelas[0]?.id || '',
    nis: '',
    nisn: '',
    nama: '',
    jenis_kelamin: 'L' as Gender,
    tanggal_lahir: '',
    nama_orang_tua: '',
    no_hp_orang_tua: '',
    alamat: '',
    status: 'Aktif' as StudentStatus,
  });

  const sortedKelas = useMemo(
    () => [...db.Kelas].sort((a, b) => a.nama_kelas.localeCompare(b.nama_kelas, 'id')),
    [db.Kelas]
  );

  const countByKelas = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of db.Siswa) {
      map.set(s.kelas_id, (map.get(s.kelas_id) || 0) + 1);
    }
    return map;
  }, [db.Siswa]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...db.Siswa]
      .filter((s) => !selectedKelas || s.kelas_id === selectedKelas)
      .filter((s) => filterGender === 'ALL' || s.jenis_kelamin === filterGender)
      .filter((s) => filterStatus === 'ALL' || s.status === filterStatus)
      .filter((s) => {
        if (!q) return true;
        return (
          s.nama.toLowerCase().includes(q) ||
          (s.nis || '').toLowerCase().includes(q) ||
          (s.nisn || '').toLowerCase().includes(q) ||
          (s.nama_orang_tua || '').toLowerCase().includes(q) ||
          (s.no_hp_orang_tua || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [db.Siswa, selectedKelas, filterGender, filterStatus, search]);

  // === Kelola Kelas ===
  const addQuickKelas = () => {
    const nama = `${tingkatDraft} ${rombelDraft}`;
    if (db.Kelas.some((k) => k.nama_kelas.trim().toLowerCase() === nama.toLowerCase())) {
      toast(`Kelas ${nama} sudah ada.`, 'info');
      return;
    }
    const ts = nowISO();
    const k: Kelas = {
      id: generateId(),
      nama_kelas: nama,
      tingkat: tingkatDraft,
      rombel: rombelDraft,
      tahun_ajaran: settings.tahun_ajaran_aktif,
      keterangan: '',
      created_at: ts,
      updated_at: ts,
    };
    saveRecord('Kelas', k, true);
    toast(`Kelas ${nama} berhasil ditambahkan.`);
  };

  const addManualKelas = (e: React.FormEvent) => {
    e.preventDefault();
    const nama = cleanText(manualKelasDraft, 60);
    if (!nama) {
      toast('Isi nama kelas terlebih dahulu.', 'error');
      return;
    }
    if (db.Kelas.some((k) => k.nama_kelas.trim().toLowerCase() === nama.toLowerCase())) {
      toast(`Kelas ${nama} sudah ada.`, 'info');
      return;
    }
    const ts = nowISO();
    const parts = nama.split(/\s+/);
    const k: Kelas = {
      id: generateId(),
      nama_kelas: nama,
      tingkat: parts[0] || '',
      rombel: parts.slice(1).join(' ') || '',
      tahun_ajaran: settings.tahun_ajaran_aktif,
      keterangan: '',
      created_at: ts,
      updated_at: ts,
    };
    saveRecord('Kelas', k, true);
    setManualKelasDraft('');
    toast(`Kelas ${nama} berhasil ditambahkan.`);
  };

  const saveEditKelas = (k: Kelas) => {
    const nama = cleanText(editingKelasName, 60);
    if (!nama) {
      toast('Nama kelas tidak boleh kosong.', 'error');
      return;
    }
    const duplicate = db.Kelas.some(
      (item) => item.id !== k.id && item.nama_kelas.trim().toLowerCase() === nama.toLowerCase()
    );
    if (duplicate) {
      toast(`Nama kelas "${nama}" sudah digunakan.`, 'error');
      return;
    }
    saveRecord('Kelas', { ...k, nama_kelas: nama, updated_at: nowISO() }, true);
    setEditingKelasId(null);
    setEditingKelasName('');
    toast('Nama kelas diperbarui.');
  };

  const handleDeleteKelas = (k: Kelas) => {
    const jumlahSiswa = countByKelas.get(k.id) || 0;
    askConfirm({
      title: `Hapus kelas ${k.nama_kelas}?`,
      message:
        jumlahSiswa > 0
          ? `Terdapat ${jumlahSiswa} siswa di kelas ini. Kelas akan dihapus dari daftar (data siswa tetap tersimpan dan bisa dipindahkan ke kelas lain).`
          : `Kelas "${k.nama_kelas}" akan dihapus dari daftar kelas.`,
      confirmLabel: 'Hapus Kelas',
      destructive: true,
      onConfirm: () => {
        deleteRecord('Kelas', k.id, true);
        if (selectedKelas === k.id) setSelectedKelas('');
        toast(`Kelas ${k.nama_kelas} dihapus.`);
      },
    });
  };

  // === Tambah / Edit Siswa ===
  const openAdd = () => {
    if (db.Kelas.length === 0) {
      toast('Tambahkan kelas terlebih dahulu sebelum menambah siswa.', 'info');
      setKelasModalOpen(true);
      return;
    }
    setEditing(null);
    setForm({
      kelas_id: selectedKelas || db.Kelas[0]?.id || '',
      nis: '',
      nisn: '',
      nama: '',
      jenis_kelamin: 'L',
      tanggal_lahir: '',
      nama_orang_tua: '',
      no_hp_orang_tua: '',
      alamat: '',
      status: 'Aktif',
    });
    setModalOpen(true);
  };

  const openEdit = (s: Siswa) => {
    setEditing(s);
    setForm({
      kelas_id: s.kelas_id,
      nis: s.nis,
      nisn: s.nisn,
      nama: s.nama,
      jenis_kelamin: s.jenis_kelamin,
      tanggal_lahir: s.tanggal_lahir,
      nama_orang_tua: s.nama_orang_tua,
      no_hp_orang_tua: s.no_hp_orang_tua,
      alamat: s.alamat,
      status: s.status || 'Aktif',
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.kelas_id) {
      toast('Pilih kelas siswa.', 'error');
      return;
    }
    if (!cleanText(form.nama)) {
      toast('Nama siswa wajib diisi.', 'error');
      return;
    }
    const ts = nowISO();
    const record: Siswa = {
      id: editing ? editing.id : generateId(),
      kelas_id: form.kelas_id,
      nis: cleanText(form.nis, 30),
      nisn: cleanText(form.nisn, 30),
      nama: cleanText(form.nama, 120),
      jenis_kelamin: form.jenis_kelamin,
      tanggal_lahir: form.tanggal_lahir,
      nama_orang_tua: cleanText(form.nama_orang_tua, 120),
      no_hp_orang_tua: cleanText(form.no_hp_orang_tua, 30),
      alamat: cleanText(form.alamat, 250),
      status: form.status,
      created_at: editing ? editing.created_at : ts,
      updated_at: ts,
    };
    saveRecord('Siswa', record);
    setModalOpen(false);
  };

  // === Unduh Template Excel ===
  const downloadTemplate = async (tpl: TemplateOption) => {
    const XLSX = await import('xlsx');
    const aoa = [tpl.headers, ...tpl.sampleRows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = tpl.colWidths.map((wch) => ({ wch }));

    const petunjukAoa = [
      ['Panduan Penggunaan Template Excel JurnalE'],
      [''],
      ['Nama Template', tpl.title],
      ['Deskripsi', tpl.description],
      [''],
      ['Aturan Pengisian:'],
      ...tpl.notes.map((n, idx) => [`${idx + 1}.`, n]),
    ];
    const wsPetunjuk = XLSX.utils.aoa_to_sheet(petunjukAoa);
    wsPetunjuk['!cols'] = [{ wch: 18 }, { wch: 76 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data Siswa');
    XLSX.utils.book_append_sheet(wb, wsPetunjuk, 'Petunjuk');
    XLSX.writeFile(wb, tpl.filename);
    toast(`Template "${tpl.title}" berhasil diunduh.`);
  };

  // === Impor Excel / CSV (mendukung multi-kelas & auto-buat kelas baru) ===
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const XLSX = await import('xlsx');
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      if (rawRows.length === 0) {
        toast('File kosong atau format kolom tidak terbaca.', 'error');
        return;
      }

      const headers = Object.keys(rawRows[0] || {}).map((h) => h.trim().toLowerCase());
      const hasKelasCol = headers.some(
        (h) => h === 'kelas' || h === 'nama kelas' || h === 'rombel'
      );
      setImportHasKelasCol(hasKelasCol);
      setImportTargetKelas(selectedKelas || db.Kelas[0]?.id || '');

      const existingKelasNames = new Set(
        db.Kelas.map((k) => k.nama_kelas.trim().toLowerCase())
      );
      const existingNis = new Set(
        db.Siswa.filter((s) => s.nis).map((s) => s.nis.trim().toLowerCase())
      );

      const parsed: ImportPreviewRow[] = rawRows.map((r, idx) => {
        const pick = (keys: string[]) => {
          for (const k of keys) {
            const match = Object.keys(r).find(
              (rk) => rk.trim().toLowerCase() === k.toLowerCase()
            );
            if (match) return cleanText(r[match], 250);
          }
          return '';
        };
        const kelasName = hasKelasCol ? pick(['Kelas', 'Nama Kelas', 'Rombel']) : '';
        const isNewKelas =
          Boolean(kelasName) && !existingKelasNames.has(kelasName.trim().toLowerCase());
        const nis = pick(['NIS']);
        const nama = pick(['Nama Siswa', 'Nama', 'Nama Lengkap']);
        const rawJk = pick(['JK (L/P)', 'L/P', 'JK', 'Jenis Kelamin']).toUpperCase();
        const jk: Gender = rawJk.startsWith('P') ? 'P' : 'L';
        let issue = '';
        if (!nama) issue = 'Nama kosong';
        else if (hasKelasCol && !kelasName) issue = 'Kolom Kelas kosong';
        else if (nis && existingNis.has(nis.toLowerCase())) issue = 'NIS sudah ada (akan dilewati/duplikat)';
        else if (
          rawJk &&
          rawJk !== 'L' &&
          rawJk !== 'P' &&
          !rawJk.startsWith('LAKI') &&
          !rawJk.startsWith('PER')
        ) {
          issue = 'JK diisi default L';
        }
        return {
          rowNum: idx + 2,
          kelasName: neutralizeFormula(kelasName),
          isNewKelas,
          nis: neutralizeFormula(nis),
          nisn: neutralizeFormula(pick(['NISN'])),
          nama: neutralizeFormula(nama),
          jenis_kelamin: jk,
          tanggal_lahir: pick(['Tanggal Lahir (YYYY-MM-DD)', 'Tanggal Lahir', 'Tgl Lahir']),
          nama_orang_tua: neutralizeFormula(pick(['Nama Orang Tua', 'Orang Tua', 'Wali'])),
          no_hp_orang_tua: neutralizeFormula(
            pick(['Kontak WA', 'No HP Orang Tua', 'No WA', 'No HP', 'HP', 'Telepon'])
          ),
          alamat: neutralizeFormula(pick(['Alamat', 'Alamat Orang Tua'])),
          issue: issue || undefined,
        };
      });

      setPreviewRows(parsed);
      setImportOpen(true);
    } catch {
      toast('File tidak dapat dibaca. Gunakan format .xlsx atau .csv.', 'error');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const confirmImport = () => {
    const valid = previewRows.filter((r) => r.nama.trim().length > 0);
    if (valid.length === 0) {
      toast('Tidak ada baris valid untuk diimpor.', 'error');
      return;
    }

    const ts = nowISO();
    const kelasIdByLower = new Map<string, string>();
    for (const k of db.Kelas) {
      kelasIdByLower.set(k.nama_kelas.trim().toLowerCase(), k.id);
    }

    const newKelasList: Kelas[] = [];
    const fallbackKelasId = importTargetKelas || selectedKelas || db.Kelas[0]?.id || '';

    if (!importHasKelasCol && !fallbackKelasId) {
      toast('Buat atau pilih kelas tujuan terlebih dahulu.', 'error');
      return;
    }

    const studentRecords: Siswa[] = [];
    for (const r of valid) {
      let kelasId = fallbackKelasId;
      if (importHasKelasCol) {
        const cleanKelas = r.kelasName.replace(/^'/, '').trim();
        if (!cleanKelas) continue;
        const lower = cleanKelas.toLowerCase();
        const existingId = kelasIdByLower.get(lower);
        if (existingId) {
          kelasId = existingId;
        } else {
          const parts = cleanKelas.split(/\s+/);
          const createdKelas: Kelas = {
            id: generateId(),
            nama_kelas: cleanKelas,
            tingkat: parts[0] || '',
            rombel: parts.slice(1).join(' ') || '',
            tahun_ajaran: settings.tahun_ajaran_aktif,
            keterangan: '',
            created_at: ts,
            updated_at: ts,
          };
          newKelasList.push(createdKelas);
          kelasIdByLower.set(lower, createdKelas.id);
          kelasId = createdKelas.id;
        }
      }

      studentRecords.push({
        id: generateId(),
        kelas_id: kelasId,
        nis: r.nis.replace(/^'/, ''),
        nisn: r.nisn.replace(/^'/, ''),
        nama: r.nama.replace(/^'/, ''),
        jenis_kelamin: r.jenis_kelamin,
        tanggal_lahir: r.tanggal_lahir,
        nama_orang_tua: r.nama_orang_tua.replace(/^'/, ''),
        no_hp_orang_tua: r.no_hp_orang_tua.replace(/^'/, ''),
        alamat: r.alamat.replace(/^'/, ''),
        status: 'Aktif',
        created_at: ts,
        updated_at: ts,
      });
    }

    if (studentRecords.length === 0) {
      toast('Tidak ada baris dengan kelas & nama lengkap untuk diimpor.', 'error');
      return;
    }

    if (newKelasList.length > 0) {
      saveMany('Kelas', newKelasList, true);
    }
    saveMany('Siswa', studentRecords, true);
    toast(
      newKelasList.length > 0
        ? `${studentRecords.length} siswa diimpor & ${newKelasList.length} kelas baru dibuat otomatis.`
        : `${studentRecords.length} siswa berhasil diimpor.`
    );
    setImportOpen(false);
    setPreviewRows([]);
  };

  const handlePasteSubmit = () => {
    const targetKelas = selectedKelas || db.Kelas[0]?.id;
    if (!targetKelas) {
      toast('Buat atau pilih kelas tujuan terlebih dahulu.', 'error');
      return;
    }
    const lines = pasteText
      .split(/\r?\n/)
      .map((l) => cleanText(l.replace(/^\d+[.)\s-]+/, ''), 120))
      .filter(Boolean);
    if (lines.length === 0) {
      toast('Tempel minimal satu nama siswa.', 'error');
      return;
    }
    const ts = nowISO();
    const records: Siswa[] = lines.map((rawLine) => {
      const parts = rawLine.split(/[\t,|]/).map((p) => p.trim());
      const nama = parts[0];
      const maybeJk = (parts[1] || '').toUpperCase();
      const jk: Gender = maybeJk.startsWith('P') ? 'P' : 'L';
      return {
        id: generateId(),
        kelas_id: targetKelas,
        nis: '',
        nisn: '',
        nama: nama.replace(/^'/, ''),
        jenis_kelamin: jk,
        tanggal_lahir: '',
        nama_orang_tua: '',
        no_hp_orang_tua: '',
        alamat: '',
        status: 'Aktif',
        created_at: ts,
        updated_at: ts,
      };
    });
    saveMany('Siswa', records);
    setPasteText('');
    setPasteOpen(false);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Data Siswa & Kelas"
        subtitle="Kelola kelas ajar, daftar siswa, template upload massal multi-kelas, dan tempel cepat."
        action={
          <>
            <button
              type="button"
              onClick={() => setKelasModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-[#eef0ff] dark:bg-indigo-950/50 text-xs sm:text-sm font-semibold text-[#4f5fe8] dark:text-indigo-300 min-h-[44px] cursor-pointer whitespace-nowrap"
            >
              <FolderPlus className="w-4 h-4" />
              <span>Kelola Kelas</span>
            </button>
            <button
              type="button"
              onClick={() => setTemplateModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 min-h-[44px] cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Template Excel</span>
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 min-h-[44px] cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              <span>Upload Massal</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => void handleFileUpload(e)}
            />
            <button
              type="button"
              onClick={() => setPasteOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 min-h-[44px] cursor-pointer whitespace-nowrap"
            >
              <ClipboardPaste className="w-4 h-4" />
              <span>Tempel</span>
            </button>
            <button
              type="button"
              onClick={openAdd}
              className="accent-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Siswa</span>
            </button>
          </>
        }
      />

      {/* Strip Filter Kelas Cepat */}
      <div className="surface-card rounded-2xl p-3 sm:p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Filter Kelas ({sortedKelas.length})
          </div>
          <button
            type="button"
            onClick={() => setKelasModalOpen(true)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#5e6ff4] dark:text-indigo-400 hover:underline cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Kelas</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedKelas('')}
            className={`px-3 py-2 rounded-xl text-xs font-semibold min-h-[38px] cursor-pointer transition-colors tabular-nums ${
              selectedKelas === ''
                ? 'bg-[#6b7cf6] text-white shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700'
            }`}
          >
            Semua Kelas ({db.Siswa.length})
          </button>
          {sortedKelas.map((k) => {
            const active = selectedKelas === k.id;
            const total = countByKelas.get(k.id) || 0;
            return (
              <button
                key={k.id}
                type="button"
                onClick={() => setSelectedKelas(k.id)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold min-h-[38px] cursor-pointer transition-colors tabular-nums ${
                  active
                    ? 'bg-[#6b7cf6] text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700'
                }`}
              >
                {k.nama_kelas} ({total})
              </button>
            );
          })}
          {sortedKelas.length === 0 && (
            <span className="text-xs text-slate-500 dark:text-slate-400 py-2">
              Belum ada kelas. Klik <strong>Tambah Kelas</strong> atau unggah Excel multi-kelas.
            </span>
          )}
        </div>
      </div>

      {/* Filter Bar Lanjutan */}
      <div className="surface-card rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className={labelCls}>Kelas</label>
          <select
            value={selectedKelas}
            onChange={(e) => setSelectedKelas(e.target.value)}
            className={inputCls}
          >
            <option value="">Semua kelas</option>
            {sortedKelas.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nama_kelas} ({countByKelas.get(k.id) || 0})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelCls}>Cari Nama / NIS / Ortu</label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ketik nama, NIS, atau ortu..."
              className={`${inputCls} pl-9`}
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>Jenis Kelamin</label>
          <select
            value={filterGender}
            onChange={(e) => setFilterGender(e.target.value as 'ALL' | Gender)}
            className={inputCls}
          >
            <option value="ALL">Semua</option>
            <option value="L">Laki-laki</option>
            <option value="P">Perempuan</option>
          </select>
        </div>

        <div>
          <label className={labelCls}>Status</label>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as 'ALL' | StudentStatus)}
            className={inputCls}
          >
            <option value="ALL">Semua status</option>
            <option value="Aktif">Aktif</option>
            <option value="Pindah">Pindah</option>
            <option value="Nonaktif">Nonaktif</option>
          </select>
        </div>
      </div>

      {/* Ringkasan filter */}
      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums px-1">
        Menampilkan {filtered.length} siswa · L:{' '}
        {filtered.filter((s) => s.jenis_kelamin === 'L').length} · P:{' '}
        {filtered.filter((s) => s.jenis_kelamin === 'P').length}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="w-5 h-5" />}
          title="Belum ada data siswa"
          description="Tambahkan kelas lalu input siswa satu per satu, tempel daftar nama, atau unggah massal lewat Template Excel."
          actionLabel={db.Kelas.length === 0 ? 'Tambah Kelas' : 'Tambah Siswa'}
          onAction={db.Kelas.length === 0 ? () => setKelasModalOpen(true) : openAdd}
        />
      ) : (
        <div className="surface-card rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {filtered.map((s) => {
            const kelasName = db.Kelas.find((k) => k.id === s.kelas_id)?.nama_kelas || '-';
            return (
              <div
                key={s.id}
                className="px-4 py-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {s.nama}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums flex flex-wrap gap-x-1.5">
                    <span className="font-medium text-[#5e6ff4] dark:text-indigo-400">
                      {kelasName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{s.jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan'}</span>
                    {s.nis && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>NIS {s.nis}</span>
                      </>
                    )}
                    {s.nama_orang_tua && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Ortu: {s.nama_orang_tua}</span>
                      </>
                    )}
                    {s.status !== 'Aktif' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-700 dark:text-amber-400">{s.status}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(s)}
                    className="min-w-[42px] min-h-[42px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    aria-label={`Edit ${s.nama}`}
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      askConfirm({
                        title: 'Hapus data siswa?',
                        message: `Data siswa "${s.nama}" akan dihapus dari kelas ${kelasName}.`,
                        confirmLabel: 'Hapus',
                        destructive: true,
                        onConfirm: () => deleteRecord('Siswa', s.id),
                      })
                    }
                    className="min-w-[42px] min-h-[42px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                    aria-label={`Hapus ${s.nama}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Kelola Kelas */}
      <Modal
        open={kelasModalOpen}
        title="Kelola Kelas Ajar"
        subtitle="Tambah, ubah nama, atau hapus kelas langsung dari menu Data Siswa."
        onClose={() => {
          setKelasModalOpen(false);
          setEditingKelasId(null);
        }}
        maxWidth="max-w-xl"
      >
        <div className="space-y-5">
          {/* Tambah cepat Tingkat + Rombel */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 items-end">
            <div>
              <label className={labelCls}>Tingkat</label>
              <select
                value={tingkatDraft}
                onChange={(e) => setTingkatDraft(e.target.value)}
                className={inputCls}
              >
                {TINGKAT_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    Kelas {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Rombel</label>
              <select
                value={rombelDraft}
                onChange={(e) => setRombelDraft(e.target.value)}
                className={inputCls}
              >
                {ROMBEL_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    Rombel {r}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={addQuickKelas}
              className="col-span-2 sm:col-span-1 accent-btn rounded-xl text-xs sm:text-sm font-semibold min-h-[44px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah</span>
            </button>
          </div>

          {/* Tambah manual */}
          <form onSubmit={addManualKelas} className="flex gap-2">
            <input
              type="text"
              value={manualKelasDraft}
              onChange={(e) => setManualKelasDraft(e.target.value)}
              placeholder="Atau nama kelas manual (mis. VII Unggulan)"
              className={inputCls}
            />
            <button
              type="submit"
              className="px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0 min-h-[44px] cursor-pointer"
            >
              Tambah
            </button>
          </form>

          {/* Daftar kelas terdaftar */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Daftar Kelas ({sortedKelas.length})
            </div>
            {sortedKelas.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center text-xs text-slate-500">
                Belum ada kelas terdaftar.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-64 overflow-y-auto">
                {sortedKelas.map((k) => {
                  const isEditing = editingKelasId === k.id;
                  const count = countByKelas.get(k.id) || 0;
                  return (
                    <div
                      key={k.id}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-white dark:bg-slate-900"
                    >
                      {isEditing ? (
                        <div className="flex items-center gap-2 flex-1">
                          <input
                            type="text"
                            value={editingKelasName}
                            onChange={(e) => setEditingKelasName(e.target.value)}
                            className={`${inputCls} min-h-[38px] py-1.5`}
                          />
                          <button
                            type="button"
                            onClick={() => saveEditKelas(k)}
                            className="accent-btn px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[38px] cursor-pointer"
                          >
                            Simpan
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingKelasId(null)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs min-h-[38px] cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {k.nama_kelas}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              {count} siswa · TA {k.tahun_ajaran}
                              {(k.keterangan || '').toLowerCase().includes('guru wali')
                                ? ' · Otomatis Guru Wali'
                                : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingKelasId(k.id);
                                setEditingKelasName(k.nama_kelas);
                              }}
                              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              aria-label={`Edit kelas ${k.nama_kelas}`}
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteKelas(k)}
                              className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                              aria-label={`Hapus kelas ${k.nama_kelas}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* Modal Pilihan Template Excel */}
      <Modal
        open={templateModalOpen}
        title="Template Excel Upload Massal"
        subtitle="Pilih format template sesuai kebutuhan, lalu unggah kembali lewat tombol Upload Massal."
        onClose={() => setTemplateModalOpen(false)}
        maxWidth="max-w-xl"
      >
        <div className="space-y-3">
          {EXCEL_TEMPLATES.map((tpl) => (
            <div
              key={tpl.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {tpl.title}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {tpl.description}
                </p>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Kolom: {tpl.headers.join(', ')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => downloadTemplate(tpl)}
                className="accent-btn inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold min-h-[42px] shrink-0 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh .xlsx</span>
              </button>
            </div>
          ))}
        </div>
      </Modal>

      {/* Modal Tambah/Edit Siswa */}
      <Modal
        open={modalOpen}
        title={editing ? 'Edit Data Siswa' : 'Tambah Siswa'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Kelas *</label>
              <select
                required
                value={form.kelas_id}
                onChange={(e) => setForm({ ...form, kelas_id: e.target.value })}
                className={inputCls}
              >
                <option value="">Pilih kelas</option>
                {sortedKelas.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama_kelas}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as StudentStatus })}
                className={inputCls}
              >
                <option value="Aktif">Aktif</option>
                <option value="Pindah">Pindah</option>
                <option value="Nonaktif">Nonaktif</option>
              </select>
            </div>
          </div>

          <div>
            <label className={labelCls}>Nama Lengkap *</label>
            <input
              type="text"
              required
              value={form.nama}
              onChange={(e) => setForm({ ...form, nama: e.target.value })}
              className={inputCls}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>NIS</label>
              <input
                type="text"
                value={form.nis}
                onChange={(e) => setForm({ ...form, nis: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>NISN</label>
              <input
                type="text"
                value={form.nisn}
                onChange={(e) => setForm({ ...form, nisn: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Jenis Kelamin</label>
              <select
                value={form.jenis_kelamin}
                onChange={(e) => setForm({ ...form, jenis_kelamin: e.target.value as Gender })}
                className={inputCls}
              >
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Tanggal Lahir</label>
              <input
                type="date"
                value={form.tanggal_lahir}
                onChange={(e) => setForm({ ...form, tanggal_lahir: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Data Orang Tua / Wali (opsional — hanya tersimpan di Drive pribadi Anda)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Nama Orang Tua</label>
                <input
                  type="text"
                  value={form.nama_orang_tua}
                  onChange={(e) => setForm({ ...form, nama_orang_tua: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>No. HP / WA Orang Tua</label>
                <input
                  type="tel"
                  value={form.no_hp_orang_tua}
                  onChange={(e) => setForm({ ...form, no_hp_orang_tua: e.target.value })}
                  placeholder="08xxxxxxxxxx"
                  className={inputCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>Alamat</label>
              <input
                type="text"
                value={form.alamat}
                onChange={(e) => setForm({ ...form, alamat: e.target.value })}
                className={inputCls}
              />
            </div>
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
              Simpan Siswa
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Tempel Massal */}
      <Modal
        open={pasteOpen}
        title="Tempel Massal Daftar Siswa"
        subtitle="Satu nama per baris. Opsional tambahkan ', L' atau ', P' di akhir baris."
        onClose={() => setPasteOpen(false)}
      >
        <div className="space-y-4">
          <div>
            <label className={labelCls}>Kelas Tujuan</label>
            <select
              value={selectedKelas}
              onChange={(e) => setSelectedKelas(e.target.value)}
              className={inputCls}
            >
              <option value="">Pilih kelas</option>
              {sortedKelas.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nama_kelas}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Daftar Nama</label>
            <textarea
              rows={8}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={'Ahmad Fauzi, L\nBunga Citra, P\nCahya Pratama'}
              className={`${inputCls} font-sans`}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPasteOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[44px] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handlePasteSubmit}
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer"
            >
              Tambahkan Semua
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal Pratinjau Impor Excel/CSV */}
      <Modal
        open={importOpen}
        title="Pratinjau Upload Massal Siswa"
        subtitle={
          importHasKelasCol
            ? `${previewRows.length} baris terdeteksi (multi-kelas). Kelas baru akan dibuat otomatis.`
            : `${previewRows.length} baris dibaca. Periksa kelas tujuan & catatan sebelum mengonfirmasi.`
        }
        onClose={() => setImportOpen(false)}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          {!importHasKelasCol && (
            <div>
              <label className={labelCls}>Masukkan Semua ke Kelas</label>
              <select
                value={importTargetKelas}
                onChange={(e) => setImportTargetKelas(e.target.value)}
                className={inputCls}
              >
                <option value="">Pilih kelas tujuan</option>
                {sortedKelas.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama_kelas}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl max-h-80 overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 sticky top-0">
                <tr>
                  <th className="px-3 py-2">Baris</th>
                  {importHasKelasCol && <th className="px-3 py-2">Kelas</th>}
                  <th className="px-3 py-2">NIS</th>
                  <th className="px-3 py-2">Nama</th>
                  <th className="px-3 py-2">JK</th>
                  <th className="px-3 py-2">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {previewRows.map((r) => (
                  <tr
                    key={r.rowNum}
                    className={r.issue ? 'bg-amber-50/70 dark:bg-amber-950/30' : ''}
                  >
                    <td className="px-3 py-2 tabular-nums">{r.rowNum}</td>
                    {importHasKelasCol && (
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span className="font-medium">{r.kelasName || '-'}</span>
                        {r.isNewKelas && (
                          <span className="ml-1 text-[10px] font-semibold text-[#5e6ff4] dark:text-indigo-400">
                            (baru)
                          </span>
                        )}
                      </td>
                    )}
                    <td className="px-3 py-2 tabular-nums">{r.nis || '-'}</td>
                    <td className="px-3 py-2 font-medium">{r.nama || '(kosong)'}</td>
                    <td className="px-3 py-2">{r.jenis_kelamin}</td>
                    <td className="px-3 py-2">
                      {r.issue ? (
                        <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{r.issue}</span>
                        </span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400">Siap</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[44px] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={confirmImport}
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer"
            >
              Konfirmasi Impor
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
