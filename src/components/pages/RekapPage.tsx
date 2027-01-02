import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  BarChart3,
  FileSpreadsheet,
  FileText,
  Layers,
  Lock,
  Minimize2,
  Printer,
  Settings,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { currentMonthRange, formatDateShortId, todayISO } from '../../utils/date';
import {
  computePdfLayoutFit,
  computePdfLayoutFitAsync,
  exportMonthlyBundleExcel,
  exportToExcel,
  exportToPdf,
  exportToWord,
  type ExportFitMode,
  type ExportTablePayload,
  type PdfLayoutFit,
} from '../../utils/exportDocs';
import { buildAttendanceScoreMap, computeStudentGradeSummary } from '../../utils/grading';
import { isSafeImageDataUrl } from '../../utils/security';
import { getAttendanceDigest } from '../jurnal/PerangkatAjarPanel';
import { RekapAnalyticsPanel } from '../rekap/RekapAnalyticsPanel';
import { inputCls, labelCls, SectionHeader } from '../ui/FeedbackOverlays';

type ReportKind = 'Absensi' | 'Nilai' | 'Jurnal' | 'Guru Wali' | 'Wali Kelas';

const FIT_MODE_STORAGE_KEY = 'jurnale_rekap_fit_modes_v1';

const DEFAULT_FIT_MODES: Record<ReportKind, ExportFitMode> = {
  Absensi: 'one-page',
  Nilai: 'one-page',
  Jurnal: 'one-page',
  'Guru Wali': 'one-page',
  'Wali Kelas': 'one-page',
};

function loadSavedFitModes(): Record<ReportKind, ExportFitMode> {
  try {
    const raw = localStorage.getItem(FIT_MODE_STORAGE_KEY);
    if (!raw) return DEFAULT_FIT_MODES;
    const parsed = JSON.parse(raw) as Partial<Record<ReportKind, ExportFitMode>>;
    const next = { ...DEFAULT_FIT_MODES };
    (Object.keys(DEFAULT_FIT_MODES) as ReportKind[]).forEach((k) => {
      if (parsed[k] === 'one-page' || parsed[k] === 'standard') {
        next[k] = parsed[k];
      }
    });
    return next;
  } catch {
    return DEFAULT_FIT_MODES;
  }
}

export function RekapPage({ onOpenSettings }: { onOpenSettings?: () => void }) {
  const { db, profile, settings, toast, isPro, openAktivasiPro } = useStore();
  const range = currentMonthRange();
  const printSheetRef = useRef<HTMLDivElement>(null);

  const [rekapTab, setRekapTab] = useState<'dokumen' | 'grafik'>('dokumen');
  const [kind, setKind] = useState<ReportKind>('Absensi');
  const [absensiMode, setAbsensiMode] = useState<'ringkas' | 'tanggal'>('ringkas');
  const [kelasId, setKelasId] = useState(db.Kelas[0]?.id || '');
  const [mapel, setMapel] = useState('');
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>(settings.semester_aktif);
  const [startDate, setStartDate] = useState(range.start);
  const [endDate, setEndDate] = useState(range.end);
  const [paperSize, setPaperSize] = useState<'A4' | 'F4'>('A4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [fitModeByKind, setFitModeByKind] = useState<Record<ReportKind, ExportFitMode>>(
    loadSavedFitModes
  );

  const activeFitMode: ExportFitMode = fitModeByKind[kind] || 'one-page';

  useEffect(() => {
    try {
      localStorage.setItem(FIT_MODE_STORAGE_KEY, JSON.stringify(fitModeByKind));
    } catch {
      // Abaikan jika penyimpanan lokal penuh
    }
  }, [fitModeByKind]);

  const updateFitModeForKind = (mode: ExportFitMode) => {
    setFitModeByKind((prev) => ({
      ...prev,
      [kind]: mode,
    }));
  };

  const handleKindChange = (nextKind: ReportKind) => {
    setKind(nextKind);
    if (
      nextKind === 'Wali Kelas' ||
      nextKind === 'Guru Wali' ||
      (nextKind === 'Absensi' && absensiMode === 'tanggal')
    ) {
      setOrientation('landscape');
    } else {
      setOrientation('portrait');
    }
  };

  const handleAbsensiModeChange = (nextMode: 'ringkas' | 'tanggal') => {
    setAbsensiMode(nextMode);
    setOrientation(nextMode === 'tanggal' ? 'landscape' : 'portrait');
  };

  const kelasName = db.Kelas.find((k) => k.id === kelasId)?.nama_kelas || 'Semua Kelas';

  const payload = useMemo<ExportTablePayload>(() => {
    const students = [...db.Siswa]
      .filter((s) => (!kelasId || s.kelas_id === kelasId) && s.status !== 'Nonaktif')
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

    const schoolName = profile?.nama_sekolah || 'Sekolah';
    const teacherName = profile?.nama_lengkap || profile?.nama_panggilan || 'Guru';
    const headerMeta = {
      schoolName,
      teacherName,
      teacherNip: settings.nip_guru,
      principalName: settings.nama_ks,
      principalNip: settings.nip_ks,
      logoDataUrl: isSafeImageDataUrl(settings.logo_sekolah) ? settings.logo_sekolah : undefined,
      fitMode: activeFitMode,
    };

    if (kind === 'Absensi') {
      const records = db.Absensi.filter(
        (a) =>
          (!kelasId || a.kelas_id === kelasId) &&
          (!mapel || a.mata_pelajaran === mapel) &&
          a.tanggal >= startDate &&
          a.tanggal <= endDate
      );

      if (absensiMode === 'ringkas') {
        const rows = students.map((s, idx) => {
          const sr = records.filter((r) => r.siswa_id === s.id);
          const h = sr.filter((r) => r.status === 'H').length;
          const sk = sr.filter((r) => r.status === 'S').length;
          const i = sr.filter((r) => r.status === 'I').length;
          const a = sr.filter((r) => r.status === 'A').length;
          const total = h + sk + i + a;
          const pct = total > 0 ? `${Math.round((h / total) * 100)}%` : '-';
          return [idx + 1, s.nis || '-', s.nama, h, sk, i, a, pct];
        });
        return {
          title: `Rekap Absensi Kelas ${kelasName}`,
          ...headerMeta,
          periodLabel: `${formatDateShortId(startDate)} s.d. ${formatDateShortId(endDate)}`,
          headers: ['No', 'NIS', 'Nama Siswa', 'H', 'S', 'I', 'A', '% Hadir'],
          rows,
          filenameBase: `rekap-absensi-${kelasName.replace(/\s+/g, '-')}-${todayISO()}`,
          paperSize,
          orientation,
        };
      } else {
        const dates = Array.from(new Set(records.map((r) => r.tanggal))).sort();
        const headers = ['No', 'Nama Siswa', ...dates.map((d) => formatDateShortId(d)), 'H', 'S', 'I', 'A'];
        const rows = students.map((s, idx) => {
          const cells = dates.map((d) => {
            const match = records.find((r) => r.siswa_id === s.id && r.tanggal === d);
            return match ? match.status : '-';
          });
          const sr = records.filter((r) => r.siswa_id === s.id);
          return [
            idx + 1,
            s.nama,
            ...cells,
            sr.filter((r) => r.status === 'H').length,
            sr.filter((r) => r.status === 'S').length,
            sr.filter((r) => r.status === 'I').length,
            sr.filter((r) => r.status === 'A').length,
          ];
        });
        return {
          title: `Rekap Absensi Per Tanggal — Kelas ${kelasName}`,
          ...headerMeta,
          periodLabel: `${formatDateShortId(startDate)} s.d. ${formatDateShortId(endDate)}`,
          headers,
          rows,
          filenameBase: `absensi-tanggal-${kelasName.replace(/\s+/g, '-')}-${todayISO()}`,
          paperSize,
          orientation,
        };
      }
    }

    if (kind === 'Nilai') {
      const scoped = db.Nilai.filter(
        (n) =>
          (!kelasId || n.kelas_id === kelasId) &&
          (!mapel || n.mata_pelajaran === mapel) &&
          n.semester === semester
      );
      const attCache = new Map<string, ReturnType<typeof buildAttendanceScoreMap>>();
      const getAttForClass = (kId: string) => {
        if (!attCache.has(kId)) {
          attCache.set(kId, buildAttendanceScoreMap(db.Absensi, kId, mapel));
        }
        return attCache.get(kId)!;
      };

      const rows = students.map((s, idx) => {
        const studentGrades = scoped.filter((n) => n.siswa_id === s.id);
        const att = getAttForClass(s.kelas_id).get(s.id);
        const sum = computeStudentGradeSummary(studentGrades, att, settings);
        return [
          idx + 1,
          s.nama,
          sum.kehadiran ?? '-',
          sum.avgTugas ?? '-',
          sum.avgPh ?? '-',
          sum.avgUts ?? '-',
          sum.avgUas ?? '-',
          sum.avgSikap ?? '-',
          sum.nilaiAkhir ?? '-',
        ];
      });
      return {
        title: `Rekap Nilai Kelas ${kelasName}`,
        ...headerMeta,
        periodLabel: `Semester ${semester} · TA ${settings.tahun_ajaran_aktif}`,
        headers: ['No', 'Nama Siswa', 'Hadir', 'Rata² Tugas', 'PH', 'UTS', 'UAS', 'Sikap', 'Nilai Akhir'],
        rows,
        filenameBase: `rekap-nilai-${kelasName.replace(/\s+/g, '-')}-${todayISO()}`,
        paperSize,
        orientation,
      };
    }

    if (kind === 'Jurnal') {
      const list = [...db.Jurnal]
        .filter(
          (j) =>
            (!kelasId || j.kelas_id === kelasId) &&
            j.tanggal >= startDate &&
            j.tanggal <= endDate
        )
        .sort((a, b) => a.tanggal.localeCompare(b.tanggal));
      const rows = list.map((j, idx) => {
        const digest = getAttendanceDigest(
          db.Absensi,
          db.Siswa,
          j.tanggal,
          j.kelas_id,
          j.mata_pelajaran
        );
        const attText =
          digest.total > 0
            ? `H ${digest.h} · S ${digest.s} · I ${digest.i} · A ${digest.a}`
            : '-';
        return [
          idx + 1,
          formatDateShortId(j.tanggal),
          db.Kelas.find((k) => k.id === j.kelas_id)?.nama_kelas || '-',
          j.jam_ke || '-',
          j.materi,
          j.kegiatan || '-',
          attText,
          j.tindak_lanjut || '-',
        ];
      });
      return {
        title: `Rekap Jurnal Mengajar`,
        ...headerMeta,
        periodLabel: `${formatDateShortId(startDate)} s.d. ${formatDateShortId(endDate)}`,
        headers: [
          'No',
          'Tanggal',
          'Kelas',
          'Jam',
          'Materi',
          'Kegiatan',
          'Kehadiran',
          'Tindak Lanjut',
        ],
        rows,
        filenameBase: `rekap-jurnal-${todayISO()}`,
        paperSize,
        orientation,
      };
    }

    if (kind === 'Wali Kelas') {
      const rows = students.map((s, idx) => {
        const sr = db.Absensi.filter(
          (a) => a.kelas_id === s.kelas_id && a.siswa_id === s.id
        );
        const rapor =
          db.CatatanRapor.find((r) => r.siswa_id === s.id && r.semester === semester)?.catatan || '-';
        return [
          idx + 1,
          s.nama,
          s.jenis_kelamin,
          s.nama_orang_tua || '-',
          sr.filter((r) => r.status === 'H').length,
          sr.filter((r) => r.status === 'S').length,
          sr.filter((r) => r.status === 'I').length,
          sr.filter((r) => r.status === 'A').length,
          rapor,
        ];
      });
      return {
        title: `Rekap Wali Kelas ${kelasName}`,
        ...headerMeta,
        periodLabel: `Semester ${semester} · TA ${settings.tahun_ajaran_aktif}`,
        headers: ['No', 'Nama Siswa', 'JK', 'Orang Tua', 'H', 'S', 'I', 'A', 'Catatan Rapor'],
        rows,
        filenameBase: `rekap-wali-kelas-${kelasName.replace(/\s+/g, '-')}-${todayISO()}`,
        paperSize,
        orientation,
      };
    }

    // Guru Wali
    const rows = students.map((s, idx) => {
      const sr = db.Absensi.filter(
        (a) => a.kelas_id === s.kelas_id && a.siswa_id === s.id
      );
      const notes = db.CatatanWali.filter((c) => c.siswa_id === s.id).length;
      const rapor =
        db.CatatanRapor.find((r) => r.siswa_id === s.id && r.semester === semester)?.catatan || '-';
      return [
        idx + 1,
        s.nama,
        s.nama_orang_tua || '-',
        sr.filter((r) => r.status === 'H').length,
        sr.filter((r) => r.status === 'S').length,
        sr.filter((r) => r.status === 'I').length,
        sr.filter((r) => r.status === 'A').length,
        notes,
        rapor,
      ];
    });
    return {
      title: `Rekap Guru Wali Kelas ${kelasName}`,
      ...headerMeta,
      periodLabel: `Semester ${semester} · TA ${settings.tahun_ajaran_aktif}`,
      headers: ['No', 'Nama Siswa', 'Orang Tua', 'H', 'S', 'I', 'A', 'Catatan', 'Catatan Rapor'],
      rows,
      filenameBase: `rekap-guru-wali-${kelasName.replace(/\s+/g, '-')}-${todayISO()}`,
      paperSize,
      orientation,
    };
  }, [
    db,
    profile,
    settings,
    kind,
    absensiMode,
    kelasId,
    kelasName,
    mapel,
    semester,
    startDate,
    endDate,
    paperSize,
    orientation,
    activeFitMode,
  ]);

  const estimatedFit = useMemo(() => computePdfLayoutFit(payload), [payload]);
  const [exactFit, setExactFit] = useState<PdfLayoutFit | null>(null);

  useEffect(() => {
    if (rekapTab !== 'dokumen') return;
    let active = true;
    void computePdfLayoutFitAsync(payload).then((res) => {
      if (active) setExactFit(res);
    });
    return () => {
      active = false;
    };
  }, [payload, rekapTab]);

  const layoutFit = exactFit || estimatedFit;

  const handleBrowserPrint = () => {
    const el = printSheetRef.current;
    if (!el) {
      window.print();
      return;
    }

    if (activeFitMode === 'one-page') {
      const rawW = paperSize === 'F4' ? 215 : 210;
      const rawH = paperSize === 'F4' ? 330 : 297;
      const pageHeightMm = orientation === 'landscape' ? rawW : rawH;
      const printablePx = (pageHeightMm - layoutFit.marginMm * 2) * (96 / 25.4);
      const actualHeight = el.scrollHeight;
      const zoomFactor =
        actualHeight > printablePx ? Math.max(0.45, Math.min(1, printablePx / actualHeight)) : 1;
      el.style.setProperty('--print-zoom', zoomFactor.toFixed(3));
    } else {
      el.style.setProperty('--print-zoom', '1');
    }

    const cleanup = () => {
      el.style.removeProperty('--print-zoom');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
  };

  const screenTableFontPx =
    activeFitMode === 'one-page'
      ? Math.max(10, Math.round(layoutFit.fontSize * 1.48 * 10) / 10)
      : 13;
  const screenCellPadY =
    activeFitMode === 'one-page'
      ? Math.max(3, Math.round(layoutFit.cellPadding * 3.8))
      : 8;
  const screenCellPadX =
    activeFitMode === 'one-page'
      ? Math.max(6, Math.round(layoutFit.cellPadding * 5.2))
      : 12;

  const printPageRule = `@media print { @page { size: ${
    paperSize === 'F4' ? '215mm 330mm' : 'A4'
  } ${orientation}; margin: ${layoutFit.marginMm}mm; } }`;

  const handleExportMonthlyBundle = () => {
    if (!isPro) {
      openAktivasiPro();
      return;
    }
    const students = [...db.Siswa]
      .filter((s) => (!kelasId || s.kelas_id === kelasId) && s.status !== 'Nonaktif')
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

    const absensiRecords = db.Absensi.filter(
      (a) =>
        (!kelasId || a.kelas_id === kelasId) &&
        (!mapel || a.mata_pelajaran === mapel) &&
        a.tanggal >= startDate &&
        a.tanggal <= endDate
    );

    const absensiRows = students.map((s, idx) => {
      const sr = absensiRecords.filter((r) => r.siswa_id === s.id);
      const h = sr.filter((r) => r.status === 'H').length;
      const sk = sr.filter((r) => r.status === 'S').length;
      const i = sr.filter((r) => r.status === 'I').length;
      const a = sr.filter((r) => r.status === 'A').length;
      const total = h + sk + i + a;
      const pct = total > 0 ? `${Math.round((h / total) * 100)}%` : '-';
      return [idx + 1, s.nis || '-', s.nama, h, sk, i, a, pct];
    });

    const jurnalList = [...db.Jurnal]
      .filter(
        (j) =>
          (!kelasId || j.kelas_id === kelasId) &&
          j.tanggal >= startDate &&
          j.tanggal <= endDate
      )
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal));

    const jurnalRows = jurnalList.map((j, idx) => {
      const digest = getAttendanceDigest(
        db.Absensi,
        db.Siswa,
        j.tanggal,
        j.kelas_id,
        j.mata_pelajaran
      );
      const attText =
        digest.total > 0
          ? `H ${digest.h} · S ${digest.s} · I ${digest.i} · A ${digest.a}`
          : '-';
      return [
        idx + 1,
        formatDateShortId(j.tanggal),
        db.Kelas.find((k) => k.id === j.kelas_id)?.nama_kelas || '-',
        j.jam_ke || '-',
        j.materi,
        j.kegiatan || '-',
        attText,
        j.tindak_lanjut || '-',
      ];
    });

    const scopedNilai = db.Nilai.filter(
      (n) =>
        (!kelasId || n.kelas_id === kelasId) &&
        (!mapel || n.mata_pelajaran === mapel) &&
        n.semester === semester
    );
    const attCache = new Map<string, ReturnType<typeof buildAttendanceScoreMap>>();
    const getAttForClass = (kId: string) => {
      if (!attCache.has(kId)) {
        attCache.set(kId, buildAttendanceScoreMap(db.Absensi, kId, mapel));
      }
      return attCache.get(kId)!;
    };
    const nilaiRows = students.map((s, idx) => {
      const studentGrades = scopedNilai.filter((n) => n.siswa_id === s.id);
      const att = getAttForClass(s.kelas_id).get(s.id);
      const sum = computeStudentGradeSummary(studentGrades, att, settings);
      return [
        idx + 1,
        s.nama,
        sum.kehadiran ?? '-',
        sum.avgTugas ?? '-',
        sum.avgPh ?? '-',
        sum.avgUts ?? '-',
        sum.avgUas ?? '-',
        sum.avgSikap ?? '-',
        sum.nilaiAkhir ?? '-',
      ];
    });

    void exportMonthlyBundleExcel({
      schoolName: profile?.nama_sekolah || 'Sekolah',
      teacherName: profile?.nama_lengkap || profile?.nama_panggilan || 'Guru',
      teacherNip: settings.nip_guru,
      principalName: settings.nama_ks,
      principalNip: settings.nip_ks,
      periodLabel: `${formatDateShortId(startDate)} s.d. ${formatDateShortId(endDate)}`,
      kelasName,
      semester,
      tahunAjaran: settings.tahun_ajaran_aktif,
      filenameBase: `bundel-laporan-${kelasName.replace(/\s+/g, '-')}-${todayISO()}`,
      summaryStats: {
        totalStudents: students.length,
        absensiCount: absensiRecords.length,
        jurnalCount: jurnalList.length,
        nilaiCount: scopedNilai.length,
      },
      absensi: {
        headers: ['No', 'NIS', 'Nama Siswa', 'H', 'S', 'I', 'A', '% Hadir'],
        rows: absensiRows,
      },
      jurnal: {
        headers: ['No', 'Tanggal', 'Kelas', 'Jam', 'Materi', 'Kegiatan', 'Kehadiran', 'Tindak Lanjut'],
        rows: jurnalRows,
      },
      nilai: {
        headers: ['No', 'Nama Siswa', 'Hadir', 'Rata² Tugas', 'PH', 'UTS', 'UAS', 'Sikap', 'Nilai Akhir'],
        rows: nilaiRows,
      },
    }).then(() => toast('Bundel laporan Excel 4 sheet berhasil diunduh.'));
  };

  return (
    <div className="space-y-5">
      <style>{printPageRule}</style>

      <SectionHeader
        title="Rekap & Unduh"
        subtitle="Pratinjau dokumen cetak ber-kop sekolah serta laporan lintas-kelas & grafik perkembangan siswa."
        action={
          rekapTab === 'dokumen' ? (
            <div className="flex flex-wrap gap-2 no-print">
              <button
                type="button"
                onClick={handleExportMonthlyBundle}
                title={!isPro ? 'Aktifkan Pro untuk mengunduh Bundel Laporan 4 sheet' : 'Unduh Ringkasan, Absensi, Jurnal & Nilai sekaligus dalam 1 file Excel'}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
              >
                {isPro ? <Layers className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                <span>Bundel Laporan</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!isPro) {
                    openAktivasiPro();
                    return;
                  }
                  void exportToExcel(payload).then(() =>
                    toast('File Excel (.xlsx) berhasil diunduh.')
                  );
                }}
                title={!isPro ? 'Aktifkan Pro untuk mengunduh Excel' : undefined}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
              >
                {isPro ? <FileSpreadsheet className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!isPro) {
                    openAktivasiPro();
                    return;
                  }
                  void exportToWord(payload).then(() =>
                    toast('File Word (.docx) berhasil diunduh.')
                  );
                }}
                title={!isPro ? 'Aktifkan Pro untuk mengunduh Word' : undefined}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-sky-600 text-white text-xs sm:text-sm font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
              >
                {isPro ? <FileText className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                <span>Word</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!isPro) {
                    openAktivasiPro();
                    return;
                  }
                  void exportToPdf(payload).then(() =>
                    toast('File PDF (.pdf) berhasil diunduh.')
                  );
                }}
                title={!isPro ? 'Aktifkan Pro untuk mengunduh PDF' : undefined}
                className="accent-btn inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
              >
                {isPro ? <FileText className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                <span>PDF</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!isPro) {
                    openAktivasiPro();
                    return;
                  }
                  handleBrowserPrint();
                }}
                title={!isPro ? 'Aktifkan Pro untuk mencetak dokumen' : undefined}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
              >
                {isPro ? <Printer className="w-4 h-4" /> : <Lock className="w-4 h-4 text-amber-500" />}
                <span>Cetak</span>
              </button>
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium min-h-[42px] cursor-pointer whitespace-nowrap"
                >
                  <Settings className="w-4 h-4" />
                  <span>Logo &amp; KS/NIP</span>
                </button>
              )}
            </div>
          ) : undefined
        }
      />

      {/* Segmented Tabs Rekap */}
      <div
        role="tablist"
        aria-label="Mode Rekap"
        className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 no-print"
      >
        <button
          type="button"
          role="tab"
          aria-selected={rekapTab === 'dokumen'}
          onClick={() => setRekapTab('dokumen')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[38px] ${
            rekapTab === 'dokumen'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Dokumen &amp; Cetak</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={rekapTab === 'grafik'}
          onClick={() => setRekapTab('grafik')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[38px] ${
            rekapTab === 'grafik'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Grafik &amp; Lintas-Kelas</span>
        </button>
      </div>

      {rekapTab === 'grafik' ? (
        <RekapAnalyticsPanel />
      ) : (
        <>
          {/* Filter & Prioritas Cetak Panel */}
      <div className="surface-card rounded-2xl p-4 space-y-4 no-print">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className={labelCls}>Jenis Data</label>
            <select
              value={kind}
              onChange={(e) => handleKindChange(e.target.value as ReportKind)}
              className={inputCls}
            >
              <option value="Absensi">Absensi</option>
              <option value="Nilai">Nilai</option>
              <option value="Jurnal">Jurnal</option>
              <option value="Guru Wali">Guru Wali</option>
              <option value="Wali Kelas">Wali Kelas</option>
            </select>
          </div>

          <div>
            <label className={labelCls}>Kelas</label>
            <select
              value={kelasId}
              onChange={(e) => setKelasId(e.target.value)}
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

          {kind === 'Absensi' && (
            <div>
              <label className={labelCls}>Bentuk Rekap Absensi</label>
              <select
                value={absensiMode}
                onChange={(e) => handleAbsensiModeChange(e.target.value as 'ringkas' | 'tanggal')}
                className={inputCls}
              >
                <option value="ringkas">Ringkas (Jumlah H/S/I/A)</option>
                <option value="tanggal">Per Tanggal</option>
              </select>
            </div>
          )}

          {(kind === 'Nilai' || kind === 'Guru Wali' || kind === 'Wali Kelas') && (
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
          )}

          {(kind === 'Absensi' || kind === 'Nilai') && (
            <div>
              <label className={labelCls}>Filter Mapel (opsional)</label>
              <input
                type="text"
                value={mapel}
                onChange={(e) => setMapel(e.target.value)}
                placeholder="Semua mapel"
                className={inputCls}
              />
            </div>
          )}

          {(kind === 'Absensi' || kind === 'Jurnal') && (
            <>
              <div>
                <label className={labelCls}>Dari Tanggal</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Sampai Tanggal</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className={inputCls}
                />
              </div>
            </>
          )}

          <div>
            <label className={labelCls}>Ukuran Kertas</label>
            <select
              value={paperSize}
              onChange={(e) => setPaperSize(e.target.value as 'A4' | 'F4')}
              className={inputCls}
            >
              <option value="A4">A4 (210 × 297 mm)</option>
              <option value="F4">F4 (215 × 330 mm)</option>
            </select>
          </div>

          <div>
            <label className={labelCls}>Orientasi</label>
            <select
              value={orientation}
              onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')}
              className={inputCls}
            >
              <option value="portrait">Potret</option>
              <option value="landscape">Lanskap</option>
            </select>
          </div>
        </div>

        {/* Menu Prioritas Cetak per Jenis Data */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              Prioritas Tata Letak Cetak ({kind})
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Otomatis sesuaikan huruf dan jarak sel menjadi 1 halaman untuk hemat kertas, atau pilih standar bila huruf terlalu kecil.
            </div>
          </div>

          <div
            role="group"
            aria-label={`Prioritas cetak untuk ${kind}`}
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shrink-0 self-start lg:self-auto"
          >
            <button
              type="button"
              onClick={() => updateFitModeForKind('one-page')}
              aria-pressed={activeFitMode === 'one-page'}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[36px] ${
                activeFitMode === 'one-page'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Minimize2 className="w-3.5 h-3.5 shrink-0" />
              <span>Prioritas 1 Halaman</span>
            </button>
            <button
              type="button"
              onClick={() => updateFitModeForKind('standard')}
              aria-pressed={activeFitMode === 'standard'}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[36px] ${
                activeFitMode === 'standard'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Standar (&gt; 1 Halaman)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Ringkasan Skala Cetak Otomatis */}
      <div
        className={`rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 no-print ${
          activeFitMode === 'one-page' && layoutFit.tooSmall
            ? 'border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
        }`}
      >
        <div className="text-xs leading-relaxed tabular-nums">
          {activeFitMode === 'one-page' ? (
            layoutFit.tooSmall ? (
              <span>
                Data <strong>{kind}</strong> cukup padat: ukuran huruf otomatis disesuaikan ke{' '}
                <strong>{layoutFit.fontSize.toFixed(1)} pt</strong> dengan jarak sel{' '}
                <strong>{layoutFit.cellPadding.toFixed(1)} mm</strong> (
                {layoutFit.fitsOnePage
                  ? 'pas 1 halaman'
                  : `estimasi ${layoutFit.pageCount} halaman`}
                ). Jika terasa terlalu kecil saat dicetak, beralih ke mode Standar.
              </span>
            ) : (
              <span>
                <strong>Prioritas 1 Halaman ({kind})</strong> · Huruf otomatis{' '}
                <strong>{layoutFit.fontSize.toFixed(1)} pt</strong> · Jarak sel{' '}
                <strong>{layoutFit.cellPadding.toFixed(1)} mm</strong> · Pas 1 halaman ({paperSize}{' '}
                {orientation === 'portrait' ? 'Potret' : 'Lanskap'})
              </span>
            )
          ) : (
            <span>
              <strong>Mode Standar ({kind})</strong> · Huruf normal{' '}
              <strong>{layoutFit.fontSize.toFixed(1)} pt</strong> · Jarak sel{' '}
              <strong>{layoutFit.cellPadding.toFixed(1)} mm</strong> · Estimasi{' '}
              <strong>{layoutFit.pageCount} halaman</strong> ({paperSize}{' '}
              {orientation === 'portrait' ? 'Potret' : 'Lanskap'})
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() =>
            updateFitModeForKind(activeFitMode === 'one-page' ? 'standard' : 'one-page')
          }
          className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          {activeFitMode === 'one-page' ? 'Beralih ke Standar' : 'Prioritaskan 1 Halaman'}
        </button>
      </div>

      {/* Pratinjau Dokumen */}
      <div
        ref={printSheetRef}
        className={`surface-card print-sheet rounded-2xl ${
          activeFitMode === 'one-page' ? 'p-4 sm:p-5 space-y-3.5' : 'p-5 sm:p-7 space-y-5'
        }`}
      >
        <div
          className={`flex items-center gap-4 border-b-2 border-slate-800 dark:border-slate-300 ${
            activeFitMode === 'one-page' && layoutFit.fontSize <= 6.5 ? 'pb-2.5' : 'pb-4'
          }`}
        >
          {payload.logoDataUrl && (
            <img
              src={payload.logoDataUrl}
              alt="Logo sekolah"
              className={`object-contain shrink-0 ${
                activeFitMode === 'one-page' && layoutFit.fontSize <= 6.5
                  ? 'w-12 h-12'
                  : 'w-16 h-16'
              }`}
            />
          )}
          <div className={`flex-1 text-center ${payload.logoDataUrl ? 'sm:pr-14' : ''}`}>
            <div className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
              {payload.schoolName}
            </div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
              {payload.title}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              Guru: {payload.teacherName}
              {payload.teacherNip ? ` (NIP. ${payload.teacherNip})` : ''} · {payload.periodLabel} ·{' '}
              {paperSize} ({orientation === 'portrait' ? 'Potret' : 'Lanskap'}) ·{' '}
              {activeFitMode === 'one-page' ? 'Prioritas 1 Halaman' : 'Standar'}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table
            className="w-full text-left border-collapse"
            style={{ fontSize: `${screenTableFontPx}px` } as CSSProperties}
          >
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700">
                {payload.headers.map((h) => (
                  <th
                    key={h}
                    className="font-semibold whitespace-nowrap border-b border-slate-200 dark:border-slate-700"
                    style={{ padding: `${screenCellPadY}px ${screenCellPadX}px` }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
              {payload.rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={payload.headers.length}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Tidak ada data pada filter yang dipilih.
                  </td>
                </tr>
              ) : (
                payload.rows.map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      <td
                        key={ci}
                        className="text-slate-700 dark:text-slate-200"
                        style={{ padding: `${screenCellPadY}px ${screenCellPadX}px` }}
                      >
                        {String(cell ?? '')}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Blok Tanda Tangan KS & Guru */}
        <div
          className={`print-sig-block grid grid-cols-2 gap-6 text-xs sm:text-sm text-slate-800 dark:text-slate-200 ${
            activeFitMode === 'one-page' && layoutFit.fontSize <= 6.5 ? 'pt-3' : 'pt-6'
          }`}
        >
          <div>
            <div>Mengetahui,</div>
            <div>Kepala Sekolah</div>
            <div
              className={`font-semibold underline underline-offset-2 ${
                activeFitMode === 'one-page' && layoutFit.fontSize <= 6.5 ? 'mt-8' : 'mt-14'
              }`}
            >
              {payload.principalName || '____________________'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              NIP. {payload.principalNip || '-'}
            </div>
          </div>
          <div className="text-left sm:pl-16">
            <div>&nbsp;</div>
            <div>Guru,</div>
            <div
              className={`font-semibold underline underline-offset-2 ${
                activeFitMode === 'one-page' && layoutFit.fontSize <= 6.5 ? 'mt-8' : 'mt-14'
              }`}
            >
              {payload.teacherName || '____________________'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              NIP. {payload.teacherNip || '-'}
            </div>
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
}

