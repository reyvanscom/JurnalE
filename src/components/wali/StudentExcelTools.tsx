import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  Lock,
  Plus,
  Upload,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { Gender, Kelas, Siswa } from '../../types';
import { nowISO, todayISO } from '../../utils/date';
import {
  canAddNewClass,
  canAddStudentsToClass,
  FREE_MAX_CLASSES,
  FREE_MAX_STUDENTS_PER_CLASS,
} from '../../utils/license';
import { cleanText, generateId, neutralizeFormula } from '../../utils/security';
import { inputCls, labelCls, Modal } from '../ui/FeedbackOverlays';

export type StudentToolMode = 'walikelas' | 'guruwali' | 'ekstra';

interface TemplateDef {
  id: string;
  label: string;
  description: string;
  headers: string[];
  sampleRows: (string | number)[][];
  notes: string[];
}

const WALI_KELAS_TEMPLATES: TemplateDef[] = [
  {
    id: 'wk_lengkap',
    label: 'Lengkap (Siswa, Ortu, WA, Alamat)',
    description: 'Berisi biodata lengkap siswa, nama orang tua, kontak WA, dan alamat.',
    headers: ['Nama Siswa', 'NIS', 'NISN', 'JK (L/P)', 'Nama Orang Tua', 'Kontak WA', 'Alamat Orang Tua'],
    sampleRows: [
      ['Ahmad Pratama', '2026001', '0123456789', 'L', 'Budi Pratama', '081234567890', 'Jl. Melati No. 12 RT 02/03'],
      ['Siti Aisyah', '2026002', '0123456790', 'P', 'Hendra Wijaya', '085612345678', 'Jl. Mawar No. 5 RT 01/04'],
    ],
    notes: [
      'Ganti baris contoh dengan data siswa kelas Anda (boleh hapus baris contoh).',
      'Kolom Nama Siswa wajib diisi; kolom lain boleh dikosongkan bila belum ada.',
      'Kontak WA ditulis seperti 081234567890 atau 6281234567890 (awali tanda petik jika 0 hilang di Excel).',
      'JK diisi L (Laki-laki) atau P (Perempuan).',
    ],
  },
  {
    id: 'wk_kontak',
    label: 'Kontak Ortu & WA Saja',
    description: 'Cocok untuk melengkapi atau memperbarui nama orang tua dan nomor WA siswa.',
    headers: ['Nama Siswa', 'Nama Orang Tua', 'Kontak WA'],
    sampleRows: [
      ['Ahmad Pratama', 'Budi Pratama', '081234567890'],
      ['Siti Aisyah', 'Hendra Wijaya', '085612345678'],
    ],
    notes: [
      'Jika Nama Siswa sudah ada di kelas ini, data Orang Tua & Kontak WA akan diperbarui tanpa menghapus biodata lainnya.',
      'Jika Nama Siswa belum ada, siswa baru akan ditambahkan otomatis ke kelas ini.',
    ],
  },
  {
    id: 'wk_alamat',
    label: 'Alamat & Biodata Ringkas',
    description: 'Fokus pada NISN, jenis kelamin, nama orang tua, alamat rumah, dan WA.',
    headers: ['Nama Siswa', 'NISN', 'JK (L/P)', 'Nama Orang Tua', 'Alamat Orang Tua', 'Kontak WA'],
    sampleRows: [
      ['Ahmad Pratama', '0123456789', 'L', 'Budi Pratama', 'Jl. Melati No. 12 RT 02/03', '081234567890'],
      ['Siti Aisyah', '0123456790', 'P', 'Hendra Wijaya', 'Jl. Mawar No. 5 RT 01/04', '085612345678'],
    ],
    notes: [
      'Cocok untuk pendataan rumah tangga / keperluan home visit dan rapor.',
      'Siswa dengan nama atau NISN yang sama di kelas ini akan diperbarui otomatis.',
    ],
  },
];

const GURU_WALI_TEMPLATES: TemplateDef[] = [
  {
    id: 'gw_lengkap',
    label: 'Siswa Binaan Lengkap (Bebas Kelas)',
    description: 'Mencakup kolom Kelas bebas sehingga cocok untuk siswa binaan acak/lintas kelas.',
    headers: ['Nama Siswa', 'Kelas', 'NISN', 'JK (L/P)', 'Nama Orang Tua', 'Kontak WA', 'Alamat Orang Tua'],
    sampleRows: [
      ['Ahmad Pratama', 'VII-A', '0123456789', 'L', 'Budi Pratama', '081234567890', 'Jl. Melati No. 12'],
      ['Nabila Putri', 'VIII-C', '0123456791', 'P', 'Rina Susanti', '085712345678', 'Jl. Kenanga No. 8'],
      ['Rizky Maulana', 'IX-B', '0123456792', 'L', 'Dedi Maulana', '081398765432', 'Jl. Anggrek No. 3'],
    ],
    notes: [
      'Kolom Kelas bebas diisi (mis. VII-A, VIII-C, IX-B). Jika kelas belum ada di aplikasi, akan dibuat otomatis.',
      'Semua siswa yang diimpor otomatis dimasukkan ke daftar binaan Guru Wali ini.',
      'Jika siswa sudah ada (nama & kelas sama atau NISN sama), datanya akan diperbarui tanpa membuat duplikat.',
    ],
  },
  {
    id: 'gw_ringkas',
    label: 'Binaan Ringkas (Nama, Kelas & WA)',
    description: 'Format cepat untuk daftar siswa binaan lintas kelas beserta kontak orang tua.',
    headers: ['Nama Siswa', 'Kelas', 'Nama Orang Tua', 'Kontak WA'],
    sampleRows: [
      ['Ahmad Pratama', 'VII-A', 'Budi Pratama', '081234567890'],
      ['Nabila Putri', 'VIII-C', 'Rina Susanti', '085712345678'],
    ],
    notes: [
      'Format tercepat untuk mengunggah daftar siswa binaan acak dari SK pembagian tugas.',
      'Anda dapat melengkapi alamat atau NISN nanti secara manual lewat tombol Edit di aplikasi.',
    ],
  },
  {
    id: 'gw_alamat',
    label: 'Binaan & Alamat Home Visit',
    description: 'Format fokus alamat rumah orang tua dan WA lintas kelas untuk keperluan home visit.',
    headers: ['Nama Siswa', 'Kelas', 'Nama Orang Tua', 'Kontak WA', 'Alamat Orang Tua'],
    sampleRows: [
      ['Ahmad Pratama', 'VII-A', 'Budi Pratama', '081234567890', 'Jl. Melati No. 12 RT 02/03'],
      ['Nabila Putri', 'VIII-C', 'Rina Susanti', '085712345678', 'Jl. Kenanga No. 8 RT 04/01'],
    ],
    notes: [
      'Cocok untuk pendataan komunikasi orang tua dan kunjungan rumah (home visit) lintas kelas.',
    ],
  },
];

const EKSTRA_TEMPLATES: TemplateDef[] = [
  {
    id: 'eks_lengkap',
    label: 'Peserta Ekstra Lengkap (Lintas Kelas)',
    description: 'Berisi data lengkap peserta ekstrakurikuler lintas kelas beserta kontak orang tua.',
    headers: ['Nama Siswa', 'Kelas', 'NISN', 'JK (L/P)', 'Nama Orang Tua', 'Kontak WA', 'Alamat Orang Tua'],
    sampleRows: [
      ['Ahmad Pratama', 'VII-A', '0123456789', 'L', 'Budi Pratama', '081234567890', 'Jl. Melati No. 12'],
      ['Nabila Putri', 'VIII-C', '0123456791', 'P', 'Rina Susanti', '085712345678', 'Jl. Kenanga No. 8'],
      ['Rizky Maulana', 'IX-B', '0123456792', 'L', 'Dedi Maulana', '081398765432', 'Jl. Anggrek No. 3'],
    ],
    notes: [
      'Kolom Kelas bebas diisi (mis. VII-A, VIII-C, IX-B). Kelas baru akan dibuat otomatis jika belum tersedia.',
      'Semua siswa yang diimpor otomatis dimasukkan ke daftar peserta kegiatan ekstrakurikuler ini.',
      'Jika nama & kelas atau NISN siswa sudah ada, data siswa akan diperbarui tanpa duplikat.',
    ],
  },
  {
    id: 'eks_ringkas',
    label: 'Peserta Ekstra Ringkas (Nama & Kelas)',
    description: 'Format paling cepat untuk mengunggah daftar anggota ekstrakurikuler atau les.',
    headers: ['Nama Siswa', 'Kelas', 'JK (L/P)'],
    sampleRows: [
      ['Ahmad Pratama', 'VII-A', 'L'],
      ['Nabila Putri', 'VIII-C', 'P'],
      ['Rizky Maulana', 'IX-B', 'L'],
    ],
    notes: [
      'Cocok untuk mengunggah cepat daftar hadir anggota pramuka, olahraga, klub belajar, atau les.',
      'Kolom JK boleh dikosongkan bila belum ada.',
    ],
  },
  {
    id: 'eks_kontak',
    label: 'Peserta Ekstra & Kontak WA Ortu',
    description: 'Daftar peserta lintas kelas lengkap dengan nama orang tua dan nomor WhatsApp.',
    headers: ['Nama Siswa', 'Kelas', 'Nama Orang Tua', 'Kontak WA'],
    sampleRows: [
      ['Ahmad Pratama', 'VII-A', 'Budi Pratama', '081234567890'],
      ['Nabila Putri', 'VIII-C', 'Rina Susanti', '085712345678'],
    ],
    notes: [
      'Memudahkan koordinasi izin kegiatan atau jadwal latihan dengan orang tua peserta.',
      'Kontak WA otomatis diformat sebagai teks agar angka 0 di depan tidak hilang.',
    ],
  },
];

function normHeader(h: string): string {
  return String(h || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function parseGender(val: string): Gender {
  const s = String(val || '').trim().toUpperCase();
  if (s === 'P' || s.startsWith('PEREM') || s === 'W' || s === 'F') return 'P';
  return 'L';
}

function hasText(v: unknown): string {
  return cleanText(String(v ?? ''), 300);
}

interface ParsedRow {
  rowNum: number;
  nama: string;
  kelasLabel: string;
  nis: string;
  nisn: string;
  jkRaw: string;
  nama_orang_tua: string;
  no_hp_orang_tua: string;
  alamat: string;
  existingId?: string;
  resolvedKelasId?: string;
  willCreateKelas?: boolean;
  issue?: string;
}

async function downloadTemplateFile(tpl: TemplateDef, fileLabel: string) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const data = [
    tpl.headers,
    ...tpl.sampleRows.map((row) =>
      row.map((cell) => neutralizeFormula(String(cell ?? '')))
    ),
  ];
  const ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = tpl.headers.map((h) => {
    const k = normHeader(h);
    if (k.includes('alamat')) return { wch: 32 };
    if (k.includes('nama')) return { wch: 24 };
    if (k.includes('wa') || k.includes('hp') || k.includes('kontak')) return { wch: 18 };
    if (k.includes('kelas')) return { wch: 12 };
    if (k.includes('jk')) return { wch: 10 };
    return { wch: 16 };
  });

  // Pastikan kolom WA / NIS / NISN diformat sebagai teks agar angka 0 di depan tidak hilang
  const textColIndexes = tpl.headers
    .map((h, i) => ({ k: normHeader(h), i }))
    .filter(
      ({ k }) =>
        k.includes('wa') ||
        k.includes('hp') ||
        k.includes('kontak') ||
        k.includes('nis')
    )
    .map(({ i }) => i);

  for (let r = 1; r <= tpl.sampleRows.length; r++) {
    for (const c of textColIndexes) {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (ws[ref]) {
        ws[ref].t = 's';
        ws[ref].z = '@';
      }
    }
  }

  XLSX.utils.book_append_sheet(wb, ws, 'Data Siswa');

  const noteRows = [
    ['PETUNJUK PENGISIAN TEMPLATE'],
    ['Template:', tpl.label],
    [''],
    ...tpl.notes.map((n, idx) => [`${idx + 1}.`, n]),
  ];
  const wsNote = XLSX.utils.aoa_to_sheet(noteRows);
  wsNote['!cols'] = [{ wch: 12 }, { wch: 80 }];
  XLSX.utils.book_append_sheet(wb, wsNote, 'Petunjuk');

  const safeSlug = fileLabel.replace(/[^a-zA-Z0-9_-]+/g, '-');
  XLSX.writeFile(wb, `template-${tpl.id}-${safeSlug}-${todayISO()}.xlsx`);
}

function mapRowFromHeaders(
  headers: string[],
  rawRow: unknown[],
  fallbackKelasName: string
): Omit<ParsedRow, 'rowNum'> {
  const getByAliases = (aliases: string[]): string => {
    for (let i = 0; i < headers.length; i++) {
      const h = normHeader(headers[i]);
      if (!h) continue;
      if (aliases.some((a) => h === a || h.includes(a))) {
        return String(rawRow[i] ?? '').trim();
      }
    }
    return '';
  };

  // Urutan spesifik agar "namaorangtua" tidak tertangkap oleh "nama"
  const namaOrtuIdx = headers.findIndex((hdr) => {
    const h = normHeader(hdr);
    return h.includes('orangtua') || h.includes('ortu') || h.includes('wali');
  });
  const namaSiswaIdx = headers.findIndex((hdr, idx) => {
    if (idx === namaOrtuIdx) return false;
    const h = normHeader(hdr);
    return h === 'namasiswa' || h === 'nama' || h === 'namalengkap' || h.includes('siswa');
  });

  const nama =
    namaSiswaIdx >= 0 ? hasText(rawRow[namaSiswaIdx]) : hasText(rawRow[0]);
  const nama_orang_tua =
    namaOrtuIdx >= 0 ? hasText(rawRow[namaOrtuIdx]) : '';

  const kelasRaw = getByAliases(['kelas', 'rombel']);
  const nis = getByAliases(['nis']);
  // Bedakan nis vs nisn secara eksplisit
  const nisIdx = headers.findIndex((hdr) => normHeader(hdr) === 'nis');
  const nisnIdx = headers.findIndex((hdr) => normHeader(hdr).includes('nisn'));
  const fixedNis = nisIdx >= 0 ? hasText(rawRow[nisIdx]) : nis === getByAliases(['nisn']) ? '' : hasText(nis);
  const fixedNisn = nisnIdx >= 0 ? hasText(rawRow[nisnIdx]) : '';

  const jkRaw = getByAliases(['jk', 'jeniskelamin', 'gender', 'kelamin']);
  const waRaw = getByAliases(['kontakwa', 'whatsapp', 'nohp', 'nomorhp', 'hp', 'telp', 'telepon', 'kontak', 'wa']);
  const alamat = hasText(getByAliases(['alamat']));

  return {
    nama,
    kelasLabel: hasText(kelasRaw) || fallbackKelasName,
    nis: fixedNis,
    nisn: fixedNisn,
    jkRaw,
    nama_orang_tua,
    no_hp_orang_tua: cleanText(waRaw, 30),
    alamat,
  };
}

export function StudentExcelBar({
  mode,
  activeKelasId,
  activeKelasName,
  onAddManual,
  onImportedIds,
}: {
  mode: StudentToolMode;
  activeKelasId: string;
  activeKelasName: string;
  onAddManual: () => void;
  onImportedIds?: (studentIds: string[]) => void;
}) {
  const { db, settings, saveMany, toast, isPro, openAktivasiPro } = useStore();
  const isCrossClass = mode === 'guruwali' || mode === 'ekstra';
  const templates =
    mode === 'guruwali'
      ? GURU_WALI_TEMPLATES
      : mode === 'ekstra'
        ? EKSTRA_TEMPLATES
        : WALI_KELAS_TEMPLATES;
  const [selectedTplId, setSelectedTplId] = useState<string>(templates[0].id);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewRows, setPreviewRows] = useState<ParsedRow[]>([]);
  const [autoAssignBinaan, setAutoAssignBinaan] = useState(true);

  const activeTemplate =
    templates.find((t) => t.id === selectedTplId) || templates[0];

  const handleDownload = () => {
    void downloadTemplateFile(
      activeTemplate,
      mode === 'guruwali' ? 'guru-wali' : mode === 'ekstra' ? `ekstra-${activeKelasName}` : activeKelasName
    ).then(() => {
      toast(`Template "${activeTemplate.label}" (.xlsx) berhasil diunduh.`);
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const XLSX = await import('xlsx');
        const buf = reader.result as ArrayBuffer;
        const wb = XLSX.read(buf, { type: 'array' });
        const sheetName =
          wb.SheetNames.find((n) => normHeader(n).includes('siswa')) ||
          wb.SheetNames[0];
        if (!sheetName) {
          toast('File Excel tidak memiliki sheet data.', 'error');
          return;
        }
        const ws = wb.Sheets[sheetName];
        const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, {
          header: 1,
          raw: false,
          defval: '',
        });
        if (aoa.length < 2) {
          toast('File kosong atau belum berisi data siswa.', 'error');
          return;
        }

        const headers = (aoa[0] || []).map((c) => String(c ?? '').trim());
        const kelasByNorm = new Map<string, Kelas>();
        db.Kelas.forEach((k) => kelasByNorm.set(normHeader(k.nama_kelas), k));

        const parsed: ParsedRow[] = [];
        for (let i = 1; i < aoa.length; i++) {
          const row = aoa[i] || [];
          const hasAny = row.some((c) => String(c ?? '').trim() !== '');
          if (!hasAny) continue;

          const mapped = mapRowFromHeaders(
            headers,
            row,
            mode === 'walikelas' ? activeKelasName : activeKelasName !== 'Belum dipilih' ? activeKelasName : ''
          );

          const kelasKey = normHeader(mapped.kelasLabel);
          const matchedKelas =
            mode === 'walikelas'
              ? db.Kelas.find((k) => k.id === activeKelasId)
              : kelasByNorm.get(kelasKey);

          let issue: string | undefined;
          if (!mapped.nama) issue = 'Nama siswa kosong';
          else if (isCrossClass && !mapped.kelasLabel) issue = 'Kelas kosong';

          // Cari siswa yang sudah ada untuk update (bukan duplikat)
          const existing = !issue
            ? db.Siswa.find((s) => {
                if (mapped.nisn && s.nisn && s.nisn === mapped.nisn) return true;
                const sameName =
                  s.nama.trim().toLowerCase() === mapped.nama.toLowerCase();
                if (!sameName) return false;
                if (mode === 'walikelas') return s.kelas_id === activeKelasId;
                return matchedKelas ? s.kelas_id === matchedKelas.id : false;
              })
            : undefined;

          parsed.push({
            rowNum: i + 1,
            ...mapped,
            existingId: existing?.id,
            resolvedKelasId: mode === 'walikelas' ? activeKelasId : matchedKelas?.id,
            willCreateKelas:
              isCrossClass && Boolean(mapped.kelasLabel) && !matchedKelas,
            issue,
          });
        }

        if (parsed.length === 0) {
          toast('Tidak ditemukan baris data siswa pada file tersebut.', 'error');
          return;
        }
        setPreviewRows(parsed);
        setPreviewOpen(true);
      } catch {
        toast('Gagal membaca file Excel/CSV. Pastikan format file valid.', 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const summary = useMemo(() => {
    const valid = previewRows.filter((r) => !r.issue);
    const updates = valid.filter((r) => r.existingId).length;
    const news = valid.length - updates;
    const newKelasNames = Array.from(
      new Set(
        valid
          .filter((r) => r.willCreateKelas && r.kelasLabel)
          .map((r) => r.kelasLabel.trim())
      )
    );
    const errors = previewRows.length - valid.length;
    return { validCount: valid.length, news, updates, newKelasNames, errors };
  }, [previewRows]);

  const confirmImport = () => {
    const validRows = previewRows.filter((r) => !r.issue);
    if (validRows.length === 0) {
      toast('Tidak ada baris valid untuk diimpor.', 'error');
      return;
    }

    const ts = nowISO();
    const kelasMap = new Map<string, string>();
    db.Kelas.forEach((k) => kelasMap.set(normHeader(k.nama_kelas), k.id));

    const newKelasToSave: Kelas[] = [];
    if (isCrossClass) {
      for (const r of validRows) {
        const key = normHeader(r.kelasLabel);
        if (!key) continue;
        if (!kelasMap.has(key)) {
          const newId = generateId();
          kelasMap.set(key, newId);
          newKelasToSave.push({
            id: newId,
            nama_kelas: cleanText(r.kelasLabel, 40),
            tingkat: '',
            rombel: '',
            tahun_ajaran: settings.tahun_ajaran_aktif,
            keterangan:
              mode === 'ekstra'
                ? 'Dibuat otomatis dari impor Ekstrakurikuler'
                : 'Dibuat otomatis dari impor Guru Wali',
            created_at: ts,
            updated_at: ts,
          });
        }
      }
      if (!isPro && db.Kelas.length + newKelasToSave.length > FREE_MAX_CLASSES) {
        toast(
          `Paket Gratis maksimal ${FREE_MAX_CLASSES} kelas. Aktifkan Pro untuk membuat kelas baru.`,
          'info'
        );
        setPreviewOpen(false);
        openAktivasiPro();
        return;
      }
    }

    const siswaToSave: Siswa[] = [];
    const affectedIds: string[] = [];
    const projectedCounts = new Map<string, number>();
    const touchedKelasIds = new Set<string>();
    for (const s of db.Siswa) {
      if (s.kelas_id) {
        projectedCounts.set(s.kelas_id, (projectedCounts.get(s.kelas_id) || 0) + 1);
      }
    }

    for (const r of validRows) {
      const targetKelasId =
        mode === 'walikelas'
          ? activeKelasId
          : kelasMap.get(normHeader(r.kelasLabel)) || activeKelasId;
      if (!targetKelasId) continue;

      const existing = r.existingId
        ? db.Siswa.find((s) => s.id === r.existingId)
        : undefined;

      if (existing) {
        const nextKelasId = isCrossClass ? targetKelasId : existing.kelas_id;
        if (nextKelasId && nextKelasId !== existing.kelas_id) {
          if (existing.kelas_id) {
            projectedCounts.set(
              existing.kelas_id,
              Math.max(0, (projectedCounts.get(existing.kelas_id) || 0) - 1)
            );
          }
          projectedCounts.set(nextKelasId, (projectedCounts.get(nextKelasId) || 0) + 1);
          touchedKelasIds.add(nextKelasId);
        }
        const updated: Siswa = {
          ...existing,
          kelas_id: nextKelasId,
          nis: r.nis || existing.nis,
          nisn: r.nisn || existing.nisn,
          nama: r.nama || existing.nama,
          jenis_kelamin: r.jkRaw ? parseGender(r.jkRaw) : existing.jenis_kelamin,
          nama_orang_tua: r.nama_orang_tua || existing.nama_orang_tua,
          no_hp_orang_tua: r.no_hp_orang_tua || existing.no_hp_orang_tua,
          alamat: r.alamat || existing.alamat,
          updated_at: ts,
        };
        siswaToSave.push(updated);
        affectedIds.push(updated.id);
      } else {
        projectedCounts.set(targetKelasId, (projectedCounts.get(targetKelasId) || 0) + 1);
        touchedKelasIds.add(targetKelasId);
        const newId = generateId();
        const created: Siswa = {
          id: newId,
          kelas_id: targetKelasId,
          nis: r.nis,
          nisn: r.nisn,
          nama: r.nama,
          jenis_kelamin: r.jkRaw ? parseGender(r.jkRaw) : 'L',
          tanggal_lahir: '',
          nama_orang_tua: r.nama_orang_tua,
          no_hp_orang_tua: r.no_hp_orang_tua,
          alamat: r.alamat,
          status: 'Aktif',
          created_at: ts,
          updated_at: ts,
        };
        siswaToSave.push(created);
        affectedIds.push(newId);
      }
    }

    if (!isPro) {
      for (const kId of touchedKelasIds) {
        if ((projectedCounts.get(kId) || 0) > FREE_MAX_STUDENTS_PER_CLASS) {
          toast(
            `Paket Gratis maksimal ${FREE_MAX_STUDENTS_PER_CLASS} siswa per kelas. Aktifkan Pro untuk mengimpor semua siswa.`,
            'info'
          );
          setPreviewOpen(false);
          openAktivasiPro();
          return;
        }
      }
    }

    if (newKelasToSave.length > 0) {
      saveMany('Kelas', newKelasToSave, true);
    }
    if (siswaToSave.length > 0) {
      saveMany('Siswa', siswaToSave, true);
    }

    if (isCrossClass && autoAssignBinaan && onImportedIds && affectedIds.length > 0) {
      onImportedIds(affectedIds);
    }

    setPreviewOpen(false);
    setPreviewRows([]);

    const extraKelasMsg =
      newKelasToSave.length > 0 ? `, ${newKelasToSave.length} kelas baru dibuat` : '';
    toast(
      `Berhasil: ${summary.news} siswa baru, ${summary.updates} diperbarui${extraKelasMsg}.`
    );
  };

  return (
    <>
      <div className="surface-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
          <div className="flex-1 min-w-0">
            <label className={labelCls}>
              Pilihan Template Excel{' '}
              {mode === 'guruwali'
                ? '(Siswa Binaan Bebas Kelas)'
                : mode === 'ekstra'
                  ? `(Peserta ${activeKelasName})`
                  : `(Kelas ${activeKelasName})`}
            </label>
            <select
              value={selectedTplId}
              onChange={(e) => setSelectedTplId(e.target.value)}
              className={inputCls}
            >
              {templates.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {activeTemplate.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[42px] cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh Template</span>
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[42px] cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Excel</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (
                  mode === 'walikelas' &&
                  activeKelasId &&
                  !canAddStudentsToClass(db.Siswa, activeKelasId, 1, isPro)
                ) {
                  openAktivasiPro();
                  return;
                }
                onAddManual();
              }}
              className="accent-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold min-h-[42px] cursor-pointer whitespace-nowrap"
            >
              {mode === 'walikelas' &&
              activeKelasId &&
              !canAddStudentsToClass(db.Siswa, activeKelasId, 1, isPro) ? (
                <Lock className="w-3.5 h-3.5" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>Tambah Manual</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>
        </div>
      </div>

      <Modal
        open={previewOpen}
        title="Pratinjau Upload Data Siswa"
        onClose={() => setPreviewOpen(false)}
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
            <span>
              Valid: <strong className="tabular-nums text-slate-900 dark:text-slate-100">{summary.validCount}</strong>
            </span>
            <span>
              Baru: <strong className="tabular-nums text-emerald-700 dark:text-emerald-400">{summary.news}</strong>
            </span>
            <span>
              Perbarui: <strong className="tabular-nums text-sky-700 dark:text-sky-400">{summary.updates}</strong>
            </span>
            {summary.errors > 0 && (
              <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{summary.errors} baris dilewati</span>
              </span>
            )}
          </div>

          {summary.newKelasNames.length > 0 && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
              Kelas baru yang akan dibuat otomatis:{' '}
              <strong>{summary.newKelasNames.join(', ')}</strong>
            </div>
          )}

          {isCrossClass && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={autoAssignBinaan}
                onChange={(e) => setAutoAssignBinaan(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>
                {mode === 'ekstra'
                  ? 'Masukkan otomatis semua siswa ini ke daftar peserta kegiatan aktif'
                  : 'Masukkan otomatis semua siswa ini ke daftar binaan Guru Wali aktif'}
              </span>
            </label>
          )}

          <div className="max-h-72 overflow-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 sticky top-0">
                <tr>
                  <th className="px-3 py-2 font-semibold">Baris</th>
                  <th className="px-3 py-2 font-semibold">Nama</th>
                  <th className="px-3 py-2 font-semibold">Kelas</th>
                  <th className="px-3 py-2 font-semibold">Orang Tua</th>
                  <th className="px-3 py-2 font-semibold">Kontak WA</th>
                  <th className="px-3 py-2 font-semibold">Alamat</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {previewRows.map((r) => (
                  <tr key={r.rowNum}>
                    <td className="px-3 py-2 tabular-nums text-slate-400">{r.rowNum}</td>
                    <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {r.nama || '-'}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {r.kelasLabel || '-'}
                      {r.willCreateKelas && (
                        <span className="ml-1 text-[10px] text-amber-700 dark:text-amber-400">
                          (baru)
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">{r.nama_orang_tua || '-'}</td>
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                      {r.no_hp_orang_tua || '-'}
                    </td>
                    <td className="px-3 py-2 max-w-[180px] truncate">{r.alamat || '-'}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {r.issue ? (
                        <span className="text-rose-600 dark:text-rose-400 font-medium">
                          {r.issue}
                        </span>
                      ) : r.existingId ? (
                        <span className="text-sky-700 dark:text-sky-400 font-medium">
                          Perbarui
                        </span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                          Baru
                        </span>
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
              onClick={() => setPreviewOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm min-h-[42px] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={confirmImport}
              disabled={summary.validCount === 0}
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer disabled:opacity-50"
            >
              Impor {summary.validCount} Siswa
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}

export function StudentEditModal({
  open,
  mode,
  editing,
  defaultKelasId,
  onClose,
  onSaved,
}: {
  open: boolean;
  mode: StudentToolMode;
  editing: Siswa | null;
  defaultKelasId: string;
  onClose: () => void;
  onSaved?: (savedStudent: Siswa, isNew: boolean) => void;
}) {
  const { db, settings, saveRecord, toast, isPro, openAktivasiPro } = useStore();
  const [nama, setNama] = useState('');
  const [kelasId, setKelasId] = useState(defaultKelasId);
  const [customKelasMode, setCustomKelasMode] = useState(false);
  const [customKelasName, setCustomKelasName] = useState('');
  const [nis, setNis] = useState('');
  const [nisn, setNisn] = useState('');
  const [jk, setJk] = useState<Gender>('L');
  const [namaOrtu, setNamaOrtu] = useState('');
  const [noHpOrtu, setNoHpOrtu] = useState('');
  const [alamat, setAlamat] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setNama(editing.nama);
      setKelasId(editing.kelas_id);
      setCustomKelasMode(false);
      setCustomKelasName('');
      setNis(editing.nis || '');
      setNisn(editing.nisn || '');
      setJk(editing.jenis_kelamin || 'L');
      setNamaOrtu(editing.nama_orang_tua || '');
      setNoHpOrtu(editing.no_hp_orang_tua || '');
      setAlamat(editing.alamat || '');
    } else {
      setNama('');
      setKelasId(defaultKelasId || db.Kelas[0]?.id || '');
      setCustomKelasMode(db.Kelas.length === 0);
      setCustomKelasName('');
      setNis('');
      setNisn('');
      setJk('L');
      setNamaOrtu('');
      setNoHpOrtu('');
      setAlamat('');
    }
  }, [open, editing, defaultKelasId, db.Kelas]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedNama = cleanText(nama, 120);
    if (!cleanedNama) {
      toast('Nama siswa wajib diisi.', 'error');
      return;
    }

    const ts = nowISO();
    let targetKelasId = kelasId;

    let pendingNewKelas: Kelas | null = null;

    if ((mode === 'guruwali' || mode === 'ekstra') && customKelasMode) {
      const cleanedKelas = cleanText(customKelasName, 40);
      if (!cleanedKelas) {
        toast('Isi nama kelas siswa.', 'error');
        return;
      }
      const existingKelas = db.Kelas.find(
        (k) => normHeader(k.nama_kelas) === normHeader(cleanedKelas)
      );
      if (existingKelas) {
        targetKelasId = existingKelas.id;
      } else {
        if (!canAddNewClass(db.Kelas, isPro)) {
          toast(
            `Paket Gratis maksimal ${FREE_MAX_CLASSES} kelas. Aktifkan Pro untuk membuat kelas baru.`,
            'info'
          );
          onClose();
          openAktivasiPro();
          return;
        }
        targetKelasId = generateId();
        pendingNewKelas = {
          id: targetKelasId,
          nama_kelas: cleanedKelas,
          tingkat: '',
          rombel: '',
          tahun_ajaran: settings.tahun_ajaran_aktif,
          keterangan:
            mode === 'ekstra'
              ? 'Dibuat dari menu Ekstrakurikuler'
              : 'Dibuat dari menu Guru Wali',
          created_at: ts,
          updated_at: ts,
        };
      }
    }

    if (!targetKelasId) {
      toast('Pilih atau isi kelas siswa.', 'error');
      return;
    }

    const isEnteringTargetClass = !editing || editing.kelas_id !== targetKelasId;
    if (isEnteringTargetClass && !canAddStudentsToClass(db.Siswa, targetKelasId, 1, isPro)) {
      toast(
        `Paket Gratis maksimal ${FREE_MAX_STUDENTS_PER_CLASS} siswa per kelas. Aktifkan Pro untuk menambah lebih banyak siswa.`,
        'info'
      );
      onClose();
      openAktivasiPro();
      return;
    }

    if (pendingNewKelas) {
      saveRecord('Kelas', pendingNewKelas, true);
    }

    const saved: Siswa = editing
      ? {
          ...editing,
          kelas_id: targetKelasId,
          nama: cleanedNama,
          nis: cleanText(nis, 30),
          nisn: cleanText(nisn, 30),
          jenis_kelamin: jk,
          nama_orang_tua: cleanText(namaOrtu, 120),
          no_hp_orang_tua: cleanText(noHpOrtu, 30),
          alamat: cleanText(alamat, 300),
          updated_at: ts,
        }
      : {
          id: generateId(),
          kelas_id: targetKelasId,
          nama: cleanedNama,
          nis: cleanText(nis, 30),
          nisn: cleanText(nisn, 30),
          jenis_kelamin: jk,
          tanggal_lahir: '',
          nama_orang_tua: cleanText(namaOrtu, 120),
          no_hp_orang_tua: cleanText(noHpOrtu, 30),
          alamat: cleanText(alamat, 300),
          status: 'Aktif',
          created_at: ts,
          updated_at: ts,
        };

    saveRecord('Siswa', saved, true);
    onSaved?.(saved, !editing);
    onClose();
    toast(editing ? `Data ${saved.nama} berhasil diperbarui.` : `${saved.nama} berhasil ditambahkan.`);
  };

  return (
    <Modal
      open={open}
      title={
        editing
          ? 'Edit Data Siswa & Orang Tua'
          : mode === 'guruwali'
            ? 'Tambah Siswa Binaan (Bebas Kelas)'
            : mode === 'ekstra'
              ? 'Tambah Peserta Ekstrakurikuler'
              : 'Tambah Siswa Kelas'
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={labelCls}>Nama Siswa *</label>
          <input
            type="text"
            required
            value={nama}
            onChange={(e) => setNama(e.target.value)}
            placeholder="Nama lengkap siswa"
            className={inputCls}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Kelas *
              </label>
              {(mode === 'guruwali' || mode === 'ekstra') && db.Kelas.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCustomKelasMode((v) => !v)}
                  className="text-[11px] accent-text font-medium hover:underline cursor-pointer"
                >
                  {customKelasMode ? 'Pilih dari daftar' : '+ Kelas baru'}
                </button>
              )}
            </div>
            {(mode === 'guruwali' || mode === 'ekstra') && customKelasMode ? (
              <input
                type="text"
                required
                value={customKelasName}
                onChange={(e) => setCustomKelasName(e.target.value)}
                placeholder="Mis. VII-A, VIII-C"
                className={inputCls}
              />
            ) : (
              <select
                required
                value={kelasId}
                onChange={(e) => setKelasId(e.target.value)}
                className={inputCls}
              >
                {db.Kelas.map((k) => (
                  <option key={k.id} value={k.id}>
                    Kelas {k.nama_kelas}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className={labelCls}>Jenis Kelamin</label>
            <select
              value={jk}
              onChange={(e) => setJk(e.target.value as Gender)}
              className={inputCls}
            >
              <option value="L">Laki-laki (L)</option>
              <option value="P">Perempuan (P)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>NIS</label>
            <input
              type="text"
              value={nis}
              onChange={(e) => setNis(e.target.value)}
              placeholder="Opsional"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>NISN</label>
            <input
              type="text"
              value={nisn}
              onChange={(e) => setNisn(e.target.value)}
              placeholder="Opsional"
              className={inputCls}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>Nama Orang Tua / Wali</label>
            <input
              type="text"
              value={namaOrtu}
              onChange={(e) => setNamaOrtu(e.target.value)}
              placeholder="Nama ayah / ibu / wali"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Kontak WA / No. HP</label>
            <input
              type="tel"
              value={noHpOrtu}
              onChange={(e) => setNoHpOrtu(e.target.value)}
              placeholder="Contoh: 081234567890"
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>Alamat Orang Tua / Rumah</label>
          <textarea
            rows={2}
            value={alamat}
            onChange={(e) => setAlamat(e.target.value)}
            placeholder="Jl. ..., RT/RW, Desa/Kelurahan"
            className={inputCls}
          />
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm min-h-[42px] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer"
          >
            {editing ? 'Simpan Perubahan' : 'Simpan Siswa'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
