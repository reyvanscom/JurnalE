import { useMemo, useState } from 'react';
import { AlertTriangle, Archive, ArrowUpRight, Database, GraduationCap, Lock } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { Kelas, Siswa } from '../../types';
import { nowISO } from '../../utils/date';
import { FREE_MAX_CLASSES, FREE_MAX_STUDENTS_PER_CLASS } from '../../utils/license';
import { cleanText, generateId } from '../../utils/security';
import { inputCls, labelCls } from '../ui/FeedbackOverlays';

type PromotionAction = 'promote' | 'graduate' | 'stay';

interface ClassMappingState {
  action: PromotionAction;
  targetName: string;
}

function suggestNextTahunAjaran(current: string): string {
  const m = /^(\d{4})\s*\/\s*(\d{4})$/.exec(current.trim());
  if (!m) return current;
  return `${Number(m[1]) + 1}/${Number(m[2]) + 1}`;
}

const ROMAN_UP: Record<string, { next?: string; graduate?: boolean }> = {
  I: { next: 'II' },
  II: { next: 'III' },
  III: { next: 'IV' },
  IV: { next: 'V' },
  V: { next: 'VI' },
  VI: { graduate: true },
  VII: { next: 'VIII' },
  VIII: { next: 'IX' },
  IX: { graduate: true },
  X: { next: 'XI' },
  XI: { next: 'XII' },
  XII: { graduate: true },
};

function suggestPromotion(namaKelas: string): ClassMappingState {
  const trimmed = namaKelas.trim();
  const numMatch = /^(1[0-2]|[1-9])([\s-].*)?$/.exec(trimmed);
  if (numMatch) {
    const level = Number(numMatch[1]);
    const suffix = numMatch[2] || '';
    if (level === 6 || level === 9 || level === 12) {
      return { action: 'graduate', targetName: trimmed };
    }
    return { action: 'promote', targetName: `${level + 1}${suffix}` };
  }

  const romMatch = /^(XII|XI|X|IX|VIII|VII|VI|IV|V|III|II|I)([\s-].*)?$/i.exec(trimmed);
  if (romMatch) {
    const key = romMatch[1].toUpperCase();
    const suffix = romMatch[2] || '';
    const info = ROMAN_UP[key];
    if (info?.graduate) {
      return { action: 'graduate', targetName: trimmed };
    }
    if (info?.next) {
      return { action: 'promote', targetName: `${info.next}${suffix}` };
    }
  }

  return { action: 'stay', targetName: trimmed };
}

export function TutupBukuPanel() {
  const {
    db,
    settings,
    exportBackupJson,
    saveMany,
    deleteMany,
    setSetting,
    askConfirm,
    toast,
    isPro,
    openAktivasiPro,
  } = useStore();

  const [openWizard, setOpenWizard] = useState(false);
  const [nextTa, setNextTa] = useState(() => suggestNextTahunAjaran(settings.tahun_ajaran_aktif));
  const [nextSemester, setNextSemester] = useState<'Ganjil' | 'Genap'>('Ganjil');
  const [mappings, setMappings] = useState<Record<string, ClassMappingState>>({});

  const [clearAbsensi, setClearAbsensi] = useState(false);
  const [clearNilai, setClearNilai] = useState(false);
  const [clearJurnal, setClearJurnal] = useState(false);
  const [clearWali, setClearWali] = useState(false);

  const activeStudentsByClass = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of db.Siswa) {
      if (s.status !== 'Aktif') continue;
      counts.set(s.kelas_id, (counts.get(s.kelas_id) || 0) + 1);
    }
    return counts;
  }, [db.Siswa]);

  const capacityStats = useMemo(() => {
    const absensi = db.Absensi.length;
    const nilai = db.Nilai.length;
    const jurnal = db.Jurnal.length;
    const siswa = db.Siswa.length;
    const waliEkstra =
      db.CatatanWali.length +
      db.KunjunganOrangTua.length +
      db.CatatanRapor.length +
      db.AbsensiEkstra.length;
    const total = absensi + nilai + jurnal + siswa + waliEkstra;
    return { absensi, nilai, jurnal, siswa, waliEkstra, total };
  }, [
    db.Absensi.length,
    db.Nilai.length,
    db.Jurnal.length,
    db.Siswa.length,
    db.CatatanWali.length,
    db.KunjunganOrangTua.length,
    db.CatatanRapor.length,
    db.AbsensiEkstra.length,
  ]);

  const getMapping = (k: Kelas): ClassMappingState =>
    mappings[k.id] || suggestPromotion(k.nama_kelas);

  const updateMapping = (kelasId: string, patch: Partial<ClassMappingState>, fallback: ClassMappingState) => {
    setMappings((prev) => ({
      ...prev,
      [kelasId]: {
        ...(prev[kelasId] || fallback),
        ...patch,
      },
    }));
  };

  const executeTutupBuku = () => {
    const cleanTa = cleanText(nextTa, 30) || suggestNextTahunAjaran(settings.tahun_ajaran_aktif);
    const ts = nowISO();

    const byNameLower = new Map<string, Kelas>();
    for (const k of db.Kelas) {
      byNameLower.set(k.nama_kelas.trim().toLowerCase(), k);
    }

    const newKelasToSave: Kelas[] = [];
    const targetClassIdBySource = new Map<string, string>();
    const actionBySource = new Map<string, PromotionAction>();

    for (const k of db.Kelas) {
      const m = getMapping(k);
      actionBySource.set(k.id, m.action);
      if (m.action !== 'promote') continue;

      const targetName = cleanText(m.targetName, 60) || k.nama_kelas;
      const existing = byNameLower.get(targetName.toLowerCase());
      if (existing) {
        targetClassIdBySource.set(k.id, existing.id);
      } else {
        const created: Kelas = {
          id: generateId(),
          nama_kelas: targetName,
          tingkat: targetName.split(' ')[0] || '',
          rombel: targetName.split(' ').slice(1).join(' ') || '',
          tahun_ajaran: cleanTa,
          keterangan: '',
          created_at: ts,
          updated_at: ts,
        };
        byNameLower.set(targetName.toLowerCase(), created);
        newKelasToSave.push(created);
        targetClassIdBySource.set(k.id, created.id);
      }
    }

    if (!isPro) {
      if (db.Kelas.length + newKelasToSave.length > FREE_MAX_CLASSES) {
        toast(
          `Paket Gratis maksimal ${FREE_MAX_CLASSES} kelas. Aktifkan Pro untuk membuat kelas baru saat tutup buku.`,
          'info'
        );
        openAktivasiPro();
        return;
      }

      const projectedCounts = new Map<string, number>();
      for (const s of db.Siswa) {
        projectedCounts.set(s.kelas_id, (projectedCounts.get(s.kelas_id) || 0) + 1);
      }
      for (const s of db.Siswa) {
        if (s.status !== 'Aktif') continue;
        if (actionBySource.get(s.kelas_id) !== 'promote') continue;
        const nextKelasId = targetClassIdBySource.get(s.kelas_id);
        if (nextKelasId && nextKelasId !== s.kelas_id) {
          projectedCounts.set(s.kelas_id, Math.max(0, (projectedCounts.get(s.kelas_id) || 0) - 1));
          projectedCounts.set(nextKelasId, (projectedCounts.get(nextKelasId) || 0) + 1);
        }
      }
      for (const count of projectedCounts.values()) {
        if (count > FREE_MAX_STUDENTS_PER_CLASS) {
          toast(
            `Paket Gratis maksimal ${FREE_MAX_STUDENTS_PER_CLASS} siswa per kelas. Aktifkan Pro untuk melanjutkan.`,
            'info'
          );
          openAktivasiPro();
          return;
        }
      }
    }

    if (newKelasToSave.length > 0) {
      saveMany('Kelas', newKelasToSave, true);
    }

    const updatedStudents: Siswa[] = [];
    let promotedCount = 0;
    let graduatedCount = 0;

    for (const s of db.Siswa) {
      if (s.status !== 'Aktif') continue;
      const act = actionBySource.get(s.kelas_id) || 'stay';
      if (act === 'graduate') {
        updatedStudents.push({ ...s, status: 'Nonaktif', updated_at: ts });
        graduatedCount += 1;
      } else if (act === 'promote') {
        const nextKelasId = targetClassIdBySource.get(s.kelas_id);
        if (nextKelasId && nextKelasId !== s.kelas_id) {
          updatedStudents.push({ ...s, kelas_id: nextKelasId, updated_at: ts });
          promotedCount += 1;
        }
      }
    }

    if (updatedStudents.length > 0) {
      saveMany('Siswa', updatedStudents, true);
    }

    if (clearAbsensi && db.Absensi.length > 0) {
      deleteMany('Absensi', db.Absensi.map((r) => r.id), true);
    }
    if (clearNilai && db.Nilai.length > 0) {
      deleteMany('Nilai', db.Nilai.map((r) => r.id), true);
    }
    if (clearJurnal && db.Jurnal.length > 0) {
      deleteMany('Jurnal', db.Jurnal.map((r) => r.id), true);
    }
    if (clearWali) {
      if (db.CatatanWali.length > 0) {
        deleteMany('CatatanWali', db.CatatanWali.map((r) => r.id), true);
      }
      if (db.KunjunganOrangTua.length > 0) {
        deleteMany('KunjunganOrangTua', db.KunjunganOrangTua.map((r) => r.id), true);
      }
      if (db.CatatanRapor.length > 0) {
        deleteMany('CatatanRapor', db.CatatanRapor.map((r) => r.id), true);
      }
      if (db.AbsensiEkstra.length > 0) {
        deleteMany('AbsensiEkstra', db.AbsensiEkstra.map((r) => r.id), true);
      }
    }

    setSetting('tahun_ajaran_aktif', cleanTa);
    setSetting('semester_aktif', nextSemester);
    setOpenWizard(false);
    toast(
      `Tutup buku selesai: TA ${cleanTa} (${nextSemester}). ${promotedCount} siswa naik kelas, ${graduatedCount} siswa lulus.`
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const hasDeletion = clearAbsensi || clearNilai || clearJurnal || clearWali;
    askConfirm({
      title: 'Jalankan Tutup Buku & Kenaikan Kelas?',
      message: hasDeletion
        ? 'Tahun ajaran akan diperbarui, siswa diproses sesuai pemetaan kelas, dan tabel operasional yang Anda centang akan dikosongkan. Pastikan Anda sudah mengunduh arsip JSON terlebih dahulu.'
        : 'Tahun ajaran dan semester akan diperbarui serta status/kelas siswa akan disesuaikan menurut pemetaan. Data riwayat lama tetap dipertahankan.',
      confirmLabel: 'Proses Tutup Buku',
      destructive: hasDeletion,
      onConfirm: executeTutupBuku,
    });
  };

  const isHeavyDataset = capacityStats.total >= 4000;

  return (
    <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <GraduationCap className="w-5 h-5 accent-text shrink-0" />
            <span>Tutup Buku, Arsip & Kenaikan Kelas Massal</span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Arsipkan data tahun ajaran lama, naikkan kelas siswa sekaligus, dan siapkan tahun ajaran baru dalam satu langkah.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => (isPro ? exportBackupJson() : openAktivasiPro())}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px] cursor-pointer whitespace-nowrap"
          >
            {isPro ? <Archive className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5 text-amber-500" />}
            <span>Unduh Arsip JSON</span>
          </button>
          <button
            type="button"
            onClick={() => setOpenWizard((v) => !v)}
            className="accent-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold min-h-[40px] cursor-pointer whitespace-nowrap"
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>{openWizard ? 'Tutup Wizard' : 'Mulai Tutup Buku'}</span>
          </button>
        </div>
      </div>

      <div
        className={`rounded-xl border px-4 py-3 text-xs space-y-1.5 ${
          isHeavyDataset
            ? 'border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
            : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-slate-600 dark:text-slate-300'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
            {isHeavyDataset ? (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            ) : (
              <Database className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
            )}
            <span>Kapasitas Data Operasional</span>
          </div>
          <span className="font-semibold tabular-nums">
            Total {capacityStats.total.toLocaleString('id-ID')} baris
          </span>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums text-[11px] opacity-90">
          <span>Siswa: {capacityStats.siswa.toLocaleString('id-ID')}</span>
          <span>Absensi: {capacityStats.absensi.toLocaleString('id-ID')}</span>
          <span>Nilai: {capacityStats.nilai.toLocaleString('id-ID')}</span>
          <span>Jurnal: {capacityStats.jurnal.toLocaleString('id-ID')}</span>
          <span>Wali & Ekstra: {capacityStats.waliEkstra.toLocaleString('id-ID')}</span>
        </div>
        {isHeavyDataset && (
          <p className="text-[11px] leading-relaxed">
            Jumlah baris data sudah cukup besar. Unduh Arsip JSON dan bersihkan data tahun ajaran lama melalui Tutup Buku agar sinkronisasi Google Sheets tetap cepat.
          </p>
        )}
      </div>

      {openWizard && (
        <form
          onSubmit={handleSubmit}
          className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-5"
        >
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
            Disarankan menekan tombol <strong>Unduh Arsip JSON</strong> di atas sebelum memproses tutup buku agar arsip tahun ajaran {settings.tahun_ajaran_aktif} tersimpan aman.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Tahun Ajaran Baru</label>
              <input
                type="text"
                value={nextTa}
                onChange={(e) => setNextTa(e.target.value)}
                placeholder="Mis. 2027/2028"
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className={labelCls}>Semester Awal</label>
              <select
                value={nextSemester}
                onChange={(e) => setNextSemester(e.target.value as 'Ganjil' | 'Genap')}
                className={inputCls}
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Pemetaan Kenaikan Kelas ({db.Kelas.length} kelas)
            </div>
            {db.Kelas.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Belum ada data kelas. Hanya tahun ajaran dan semester yang akan diperbarui.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {db.Kelas.map((k) => {
                  const m = getMapping(k);
                  const activeCount = activeStudentsByClass.get(k.id) || 0;
                  return (
                    <div
                      key={k.id}
                      className="p-3 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center bg-white dark:bg-slate-900/60"
                    >
                      <div className="md:col-span-4">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {k.nama_kelas}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {activeCount} siswa aktif
                        </div>
                      </div>
                      <div className="md:col-span-4">
                        <select
                          value={m.action}
                          onChange={(e) =>
                            updateMapping(
                              k.id,
                              { action: e.target.value as PromotionAction },
                              m
                            )
                          }
                          className={inputCls}
                        >
                          <option value="promote">Naik ke kelas tujuan</option>
                          <option value="graduate">Lulus (Nonaktifkan siswa)</option>
                          <option value="stay">Tetap di kelas ini</option>
                        </select>
                      </div>
                      <div className="md:col-span-4">
                        <input
                          type="text"
                          value={m.targetName}
                          disabled={m.action !== 'promote'}
                          onChange={(e) =>
                            updateMapping(k.id, { targetName: e.target.value }, m)
                          }
                          placeholder="Nama kelas tujuan"
                          className={`${inputCls} disabled:opacity-50`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Pembersihan Data Operasional Lama (Opsional)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700 dark:text-slate-300">
              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearAbsensi}
                  onChange={(e) => setClearAbsensi(e.target.checked)}
                />
                <span>Bersihkan riwayat Absensi ({db.Absensi.length})</span>
              </label>
              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearNilai}
                  onChange={(e) => setClearNilai(e.target.checked)}
                />
                <span>Bersihkan riwayat Nilai ({db.Nilai.length})</span>
              </label>
              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearJurnal}
                  onChange={(e) => setClearJurnal(e.target.checked)}
                />
                <span>Bersihkan riwayat Jurnal ({db.Jurnal.length})</span>
              </label>
              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearWali}
                  onChange={(e) => setClearWali(e.target.checked)}
                />
                <span>
                  Bersihkan Catatan Wali, Kunjungan, Rapor & Ekstra (
                  {db.CatatanWali.length +
                    db.KunjunganOrangTua.length +
                    db.CatatanRapor.length +
                    db.AbsensiEkstra.length}
                  )
                </span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-semibold min-h-[44px] cursor-pointer whitespace-nowrap"
            >
              Proses Tutup Buku & Kenaikan Kelas
            </button>
            <button
              type="button"
              onClick={() => setOpenWizard(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 min-h-[44px] cursor-pointer whitespace-nowrap"
            >
              Batal
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
