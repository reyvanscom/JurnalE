import { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  CheckCheck,
  FileText,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Table2,
  Trash2,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { AbsensiEkstra, Ekstrakurikuler, Pengaturan, Siswa } from '../../types';
import { formatDateShortId, todayISO } from '../../utils/date';
import type { ExportTablePayload } from '../../utils/exportDocs';
import { cleanText, generateId, safeJsonParse } from '../../utils/security';
import { EmptyState, inputCls, labelCls, Modal } from '../ui/FeedbackOverlays';
import {
  EkstraExportButtons,
  useEkstraExportMeta,
  type EkstraGradeEntry,
} from './EkstraAdminPanels';

export type EkstraPredikat = 'Sangat Baik' | 'Baik' | 'Cukup' | 'Kurang';

export const EKSTRA_PREDIKAT_LIST: EkstraPredikat[] = [
  'Sangat Baik',
  'Baik',
  'Cukup',
  'Kurang',
];

export interface EkstraNilaiConfig {
  bobotKehadiran: number;
  bobotCapaian: number;
  scalePoints: Record<EkstraPredikat, number>;
  thresholds: {
    sangatBaik: number;
    baik: number;
    cukup: number;
  };
  templates: Record<EkstraPredikat, string>;
}

export interface EkstraNilaiSession {
  id: string;
  tanggal: string;
  judul: string;
}

export interface EkstraNilaiSessionData {
  sessions: EkstraNilaiSession[];
  scores: Record<string, Record<string, EkstraPredikat | ''>>;
  customDeskripsi: Record<string, string>;
}

export interface EkstraStudentComputedResult {
  h: number;
  s: number;
  i: number;
  a: number;
  totalAbsensi: number;
  kehadiranPct: number | null;
  filledSessions: number;
  avgPertemuanScore: number | null;
  nilaiAkhir: number | null;
  predikat: EkstraPredikat | '';
  deskripsi: string;
  isCustomDeskripsi: boolean;
}

export const DEFAULT_EKSTRA_TEMPLATES: Record<EkstraPredikat, string> = {
  'Sangat Baik':
    'Ananda {nama} sangat aktif, disiplin, dan menunjukkan capaian yang sangat baik dalam kegiatan ekstrakurikuler {ekstra} dengan tingkat kehadiran {hadir_pct}.',
  Baik:
    'Ananda {nama} aktif dan berpartisipasi dengan baik dalam kegiatan ekstrakurikuler {ekstra} serta mampu mengikuti latihan secara konsisten.',
  Cukup:
    'Ananda {nama} cukup aktif mengikuti kegiatan ekstrakurikuler {ekstra}, namun perlu meningkatkan kedisiplinan kehadiran dan latihan rutin.',
  Kurang:
    'Ananda {nama} masih kurang aktif mengikuti kegiatan ekstrakurikuler {ekstra} dan memerlukan pendampingan lebih lanjut agar lebih konsisten.',
};

export const DEFAULT_EKSTRA_NILAI_CONFIG: EkstraNilaiConfig = {
  bobotKehadiran: 40,
  bobotCapaian: 60,
  scalePoints: {
    'Sangat Baik': 95,
    Baik: 82,
    Cukup: 70,
    Kurang: 55,
  },
  thresholds: {
    sangatBaik: 88,
    baik: 75,
    cukup: 60,
  },
  templates: { ...DEFAULT_EKSTRA_TEMPLATES },
};

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function clamp100(val: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(0, Math.min(100, val));
}

export function loadEkstraNilaiConfig(
  pengaturan: Pengaturan[],
  ekstraId: string
): EkstraNilaiConfig {
  const found = pengaturan.find((p) => p.kunci === `ekstra_nilai_config_${ekstraId}`);
  const raw = found?.nilai ? safeJsonParse<Partial<EkstraNilaiConfig>>(found.nilai) : null;
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_EKSTRA_NILAI_CONFIG,
      scalePoints: { ...DEFAULT_EKSTRA_NILAI_CONFIG.scalePoints },
      thresholds: { ...DEFAULT_EKSTRA_NILAI_CONFIG.thresholds },
      templates: { ...DEFAULT_EKSTRA_NILAI_CONFIG.templates },
    };
  }
  return {
    bobotKehadiran: clamp100(Number(raw.bobotKehadiran ?? 40), 40),
    bobotCapaian: clamp100(Number(raw.bobotCapaian ?? 60), 60),
    scalePoints: {
      'Sangat Baik': clamp100(Number(raw.scalePoints?.['Sangat Baik'] ?? 95), 95),
      Baik: clamp100(Number(raw.scalePoints?.Baik ?? 82), 82),
      Cukup: clamp100(Number(raw.scalePoints?.Cukup ?? 70), 70),
      Kurang: clamp100(Number(raw.scalePoints?.Kurang ?? 55), 55),
    },
    thresholds: {
      sangatBaik: clamp100(Number(raw.thresholds?.sangatBaik ?? 88), 88),
      baik: clamp100(Number(raw.thresholds?.baik ?? 75), 75),
      cukup: clamp100(Number(raw.thresholds?.cukup ?? 60), 60),
    },
    templates: {
      'Sangat Baik': raw.templates?.['Sangat Baik'] || DEFAULT_EKSTRA_TEMPLATES['Sangat Baik'],
      Baik: raw.templates?.Baik || DEFAULT_EKSTRA_TEMPLATES.Baik,
      Cukup: raw.templates?.Cukup || DEFAULT_EKSTRA_TEMPLATES.Cukup,
      Kurang: raw.templates?.Kurang || DEFAULT_EKSTRA_TEMPLATES.Kurang,
    },
  };
}

export function loadEkstraNilaiSessions(
  pengaturan: Pengaturan[],
  ekstraId: string
): EkstraNilaiSessionData {
  const found = pengaturan.find((p) => p.kunci === `ekstra_nilai_sesi_${ekstraId}`);
  const raw = found?.nilai ? safeJsonParse<Partial<EkstraNilaiSessionData>>(found.nilai) : null;
  if (!raw || typeof raw !== 'object') {
    return { sessions: [], scores: {}, customDeskripsi: {} };
  }
  return {
    sessions: Array.isArray(raw.sessions) ? raw.sessions : [],
    scores: raw.scores && typeof raw.scores === 'object' ? raw.scores : {},
    customDeskripsi:
      raw.customDeskripsi && typeof raw.customDeskripsi === 'object' ? raw.customDeskripsi : {},
  };
}

export function resolvePredikatFromScore(
  score: number,
  thresholds: EkstraNilaiConfig['thresholds']
): EkstraPredikat {
  if (score >= thresholds.sangatBaik) return 'Sangat Baik';
  if (score >= thresholds.baik) return 'Baik';
  if (score >= thresholds.cukup) return 'Cukup';
  return 'Kurang';
}

export function formatEkstraTemplate(
  template: string,
  vars: {
    nama: string;
    ekstra: string;
    predikat: EkstraPredikat;
    hadirPct: number | null;
    pertemuanCount: number;
  }
): string {
  const hadirText = vars.hadirPct !== null ? `${vars.hadirPct}%` : '-';
  const pertemuanText = `${vars.pertemuanCount} pertemuan`;
  return template
    .replace(/\{nama\}/gi, vars.nama)
    .replace(/\{ekstra\}/gi, vars.ekstra)
    .replace(/\{predikat\}/gi, vars.predikat.toLowerCase())
    .replace(/\{hadir_pct\}/gi, hadirText)
    .replace(/\{pertemuan\}/gi, pertemuanText);
}

export function computeEkstraStudentResult(params: {
  siswa: Siswa;
  ekstra: Ekstrakurikuler;
  absensiEkstra: AbsensiEkstra[];
  config: EkstraNilaiConfig;
  sessionData: EkstraNilaiSessionData;
  legacyEntry?: EkstraGradeEntry;
}): EkstraStudentComputedResult {
  const { siswa, ekstra, absensiEkstra, config, sessionData, legacyEntry } = params;
  const recs = absensiEkstra.filter(
    (a) => a.kegiatan_id === ekstra.id && a.siswa_id === siswa.id
  );
  const h = recs.filter((r) => r.status === 'H').length;
  const s = recs.filter((r) => r.status === 'S').length;
  const i = recs.filter((r) => r.status === 'I').length;
  const a = recs.filter((r) => r.status === 'A').length;
  const totalAbsensi = h + s + i + a;
  const kehadiranPct = totalAbsensi > 0 ? round1((h / totalAbsensi) * 100) : null;

  const studentScores = sessionData.scores[siswa.id] || {};
  const filledPoints: number[] = [];
  for (const ses of sessionData.sessions) {
    const val = studentScores[ses.id];
    if (val && val in config.scalePoints) {
      filledPoints.push(config.scalePoints[val as EkstraPredikat]);
    }
  }
  const filledSessions = filledPoints.length;
  const avgPertemuanScore =
    filledSessions > 0
      ? round1(filledPoints.reduce((acc, v) => acc + v, 0) / filledSessions)
      : null;

  // Hitung nilai akhir berbobot dengan normalisasi komponen yang tersedia
  let weightedSum = 0;
  let activeWeight = 0;

  if (kehadiranPct !== null && config.bobotKehadiran > 0) {
    weightedSum += kehadiranPct * config.bobotKehadiran;
    activeWeight += config.bobotKehadiran;
  }
  if (avgPertemuanScore !== null && config.bobotCapaian > 0) {
    weightedSum += avgPertemuanScore * config.bobotCapaian;
    activeWeight += config.bobotCapaian;
  }

  let nilaiAkhir: number | null = null;
  let predikat: EkstraPredikat | '' = '';

  if (activeWeight > 0) {
    nilaiAkhir = round1(weightedSum / activeWeight);
    predikat = resolvePredikatFromScore(nilaiAkhir, config.thresholds);
  } else if (legacyEntry?.predikat) {
    predikat = legacyEntry.predikat;
  }

  const customDesc = (sessionData.customDeskripsi[siswa.id] || '').trim();
  let deskripsi = '';
  let isCustomDeskripsi = false;

  if (customDesc) {
    deskripsi = sessionData.customDeskripsi[siswa.id];
    isCustomDeskripsi = true;
  } else if (predikat) {
    const tpl = config.templates[predikat] || DEFAULT_EKSTRA_TEMPLATES[predikat];
    deskripsi = formatEkstraTemplate(tpl, {
      nama: siswa.nama,
      ekstra: ekstra.nama_kegiatan,
      predikat,
      hadirPct: kehadiranPct,
      pertemuanCount: filledSessions || totalAbsensi,
    });
  } else if (legacyEntry?.deskripsi) {
    deskripsi = legacyEntry.deskripsi;
  }

  return {
    h,
    s,
    i,
    a,
    totalAbsensi,
    kehadiranPct,
    filledSessions,
    avgPertemuanScore,
    nilaiAkhir,
    predikat,
    deskripsi,
    isCustomDeskripsi,
  };
}

function predikatTextClass(predikat: EkstraPredikat | ''): string {
  switch (predikat) {
    case 'Sangat Baik':
      return 'text-emerald-700 dark:text-emerald-300';
    case 'Baik':
      return 'text-blue-700 dark:text-blue-300';
    case 'Cukup':
      return 'text-amber-700 dark:text-amber-300';
    case 'Kurang':
      return 'text-rose-700 dark:text-rose-300';
    default:
      return 'text-slate-400 dark:text-slate-500';
  }
}

export function EkstraNilaiPanel({
  ekstra,
  participants,
}: {
  ekstra: Ekstrakurikuler;
  participants: Siswa[];
}) {
  const { db, setSetting, askConfirm, toast } = useStore();
  const meta = useEkstraExportMeta();

  const configKey = `ekstra_nilai_config_${ekstra.id}`;
  const sessionKey = `ekstra_nilai_sesi_${ekstra.id}`;
  const legacyNilaiKey = `ekstra_nilai_${ekstra.id}`;

  const config = useMemo(
    () => loadEkstraNilaiConfig(db.Pengaturan, ekstra.id),
    [db.Pengaturan, ekstra.id]
  );
  const sessionData = useMemo(
    () => loadEkstraNilaiSessionSafe(db.Pengaturan, ekstra.id),
    [db.Pengaturan, ekstra.id]
  );
  const legacyNilaiMap = useMemo(() => {
    const found = db.Pengaturan.find((p) => p.kunci === legacyNilaiKey);
    return found?.nilai ? safeJsonParse<Record<string, EkstraGradeEntry>>(found.nilai) || {} : {};
  }, [db.Pengaturan, legacyNilaiKey]);

  const [subMenu, setSubMenu] = useState<'tabel' | 'bobot' | 'template'>('tabel');

  // Modal Tambah Pertemuan
  const [addSessionOpen, setAddSessionOpen] = useState(false);
  const [newSessionForm, setNewSessionForm] = useState({
    judul: '',
    tanggal: todayISO(),
  });

  // Modal Isi Massal Pertemuan
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkSessionId, setBulkSessionId] = useState('');
  const [bulkPredikat, setBulkPredikat] = useState<EkstraPredikat>('Sangat Baik');
  const [bulkOnlyEmpty, setBulkOnlyEmpty] = useState(true);

  // State form Bobot & Skala
  const [bKehadiran, setBKehadiran] = useState(String(config.bobotKehadiran));
  const [bCapaian, setBCapaian] = useState(String(config.bobotCapaian));
  const [ptSB, setPtSB] = useState(String(config.scalePoints['Sangat Baik']));
  const [ptB, setPtB] = useState(String(config.scalePoints.Baik));
  const [ptC, setPtC] = useState(String(config.scalePoints.Cukup));
  const [ptK, setPtK] = useState(String(config.scalePoints.Kurang));
  const [minSB, setMinSB] = useState(String(config.thresholds.sangatBaik));
  const [minB, setMinB] = useState(String(config.thresholds.baik));
  const [minC, setMinC] = useState(String(config.thresholds.cukup));

  // State form Template Deskripsi
  const [tplDraft, setTplDraft] = useState<Record<EkstraPredikat, string>>({
    ...config.templates,
  });

  useEffect(() => {
    setBKehadiran(String(config.bobotKehadiran));
    setBCapaian(String(config.bobotCapaian));
    setPtSB(String(config.scalePoints['Sangat Baik']));
    setPtB(String(config.scalePoints.Baik));
    setPtC(String(config.scalePoints.Cukup));
    setPtK(String(config.scalePoints.Kurang));
    setMinSB(String(config.thresholds.sangatBaik));
    setMinB(String(config.thresholds.baik));
    setMinC(String(config.thresholds.cukup));
    setTplDraft({ ...config.templates });
  }, [config]);

  const getKelasName = (kelasId: string) =>
    db.Kelas.find((k) => k.id === kelasId)?.nama_kelas || '-';

  const persistSessionsAndSyncLegacy = (
    nextData: EkstraNilaiSessionData,
    activeCfg: EkstraNilaiConfig = config
  ) => {
    setSetting(sessionKey, JSON.stringify(nextData));
    const syncedLegacy: Record<string, EkstraGradeEntry> = {};
    for (const s of participants) {
      const res = computeEkstraStudentResult({
        siswa: s,
        ekstra,
        absensiEkstra: db.AbsensiEkstra,
        config: activeCfg,
        sessionData: nextData,
        legacyEntry: legacyNilaiMap[s.id],
      });
      if (res.predikat || res.deskripsi) {
        syncedLegacy[s.id] = {
          predikat: res.predikat,
          deskripsi: res.deskripsi,
        };
      }
    }
    setSetting(legacyNilaiKey, JSON.stringify(syncedLegacy));
  };

  const results = useMemo(
    () =>
      participants.map((s) => ({
        siswa: s,
        result: computeEkstraStudentResult({
          siswa: s,
          ekstra,
          absensiEkstra: db.AbsensiEkstra,
          config,
          sessionData,
          legacyEntry: legacyNilaiMap[s.id],
        }),
      })),
    [participants, ekstra, db.AbsensiEkstra, config, sessionData, legacyNilaiMap]
  );

  // Kumpulkan tanggal absensi yang sudah tercatat tapi belum jadi kolom pertemuan
  const missingAttendanceDates = useMemo(() => {
    const existingDates = new Set(sessionData.sessions.map((s) => s.tanggal));
    const absDates = Array.from(
      new Set(
        db.AbsensiEkstra.filter((a) => a.kegiatan_id === ekstra.id).map((a) => a.tanggal)
      )
    )
      .filter((d) => d && !existingDates.has(d))
      .sort((a, b) => a.localeCompare(b));
    return absDates;
  }, [db.AbsensiEkstra, ekstra.id, sessionData.sessions]);

  const handleOpenAddSession = () => {
    const nextNum = sessionData.sessions.length + 1;
    setNewSessionForm({
      judul: `Pertemuan ${nextNum}`,
      tanggal: todayISO(),
    });
    setAddSessionOpen(true);
  };

  const handleSaveNewSession = (e: React.FormEvent) => {
    e.preventDefault();
    const judul = cleanText(newSessionForm.judul, 60);
    if (!judul) {
      toast('Nama pertemuan wajib diisi.', 'error');
      return;
    }
    const newSes: EkstraNilaiSession = {
      id: generateId(),
      judul,
      tanggal: newSessionForm.tanggal || todayISO(),
    };
    const nextSessions = [...sessionData.sessions, newSes].sort((a, b) =>
      a.tanggal.localeCompare(b.tanggal)
    );
    persistSessionsAndSyncLegacy({ ...sessionData, sessions: nextSessions });
    setAddSessionOpen(false);
    toast(`Kolom "${judul}" ditambahkan.`);
  };

  const handleSyncFromAttendance = () => {
    if (missingAttendanceDates.length === 0) {
      toast('Semua tanggal absensi sudah tersedia sebagai kolom pertemuan.', 'info');
      return;
    }
    const baseNum = sessionData.sessions.length;
    const added: EkstraNilaiSession[] = missingAttendanceDates.map((d, idx) => ({
      id: generateId(),
      judul: `Pertemuan ${baseNum + idx + 1}`,
      tanggal: d,
    }));
    const nextSessions = [...sessionData.sessions, ...added].sort((a, b) =>
      a.tanggal.localeCompare(b.tanggal)
    );
    persistSessionsAndSyncLegacy({ ...sessionData, sessions: nextSessions });
    toast(`${added.length} kolom pertemuan dibuat dari riwayat absensi.`);
  };

  const handleDeleteSession = (ses: EkstraNilaiSession) => {
    askConfirm({
      title: 'Hapus kolom pertemuan?',
      message: `Seluruh predikat siswa pada "${ses.judul}" akan dihapus.`,
      confirmLabel: 'Hapus Kolom',
      destructive: true,
      onConfirm: () => {
        const nextScores: EkstraNilaiSessionData['scores'] = {};
        for (const [sid, map] of Object.entries(sessionData.scores)) {
          const copy = { ...map };
          delete copy[ses.id];
          nextScores[sid] = copy;
        }
        persistSessionsAndSyncLegacy({
          ...sessionData,
          sessions: sessionData.sessions.filter((s) => s.id !== ses.id),
          scores: nextScores,
        });
        toast(`Kolom "${ses.judul}" dihapus.`);
      },
    });
  };

  const handleScoreChange = (
    siswaId: string,
    sessionId: string,
    value: EkstraPredikat | ''
  ) => {
    const prevStudent = sessionData.scores[siswaId] || {};
    const nextStudent = { ...prevStudent };
    if (!value) {
      delete nextStudent[sessionId];
    } else {
      nextStudent[sessionId] = value;
    }
    persistSessionsAndSyncLegacy({
      ...sessionData,
      scores: {
        ...sessionData.scores,
        [siswaId]: nextStudent,
      },
    });
  };

  const handleCustomDeskripsiChange = (siswaId: string, text: string) => {
    const nextCustom = { ...sessionData.customDeskripsi };
    if (!text.trim()) {
      delete nextCustom[siswaId];
    } else {
      nextCustom[siswaId] = cleanText(text, 500);
    }
    persistSessionsAndSyncLegacy({
      ...sessionData,
      customDeskripsi: nextCustom,
    });
  };

  const handleResetStudentDeskripsi = (siswaId: string) => {
    const nextCustom = { ...sessionData.customDeskripsi };
    delete nextCustom[siswaId];
    persistSessionsAndSyncLegacy({
      ...sessionData,
      customDeskripsi: nextCustom,
    });
    toast('Deskripsi dikembalikan mengikuti template predikat.');
  };

  const handleApplyBulk = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkSessionId) return;
    const nextScores: EkstraNilaiSessionData['scores'] = { ...sessionData.scores };
    let changed = 0;
    for (const s of participants) {
      const cur = nextScores[s.id] || {};
      if (bulkOnlyEmpty && cur[bulkSessionId]) continue;
      nextScores[s.id] = { ...cur, [bulkSessionId]: bulkPredikat };
      changed += 1;
    }
    if (changed === 0) {
      toast('Semua siswa pada pertemuan tersebut sudah memiliki predikat.', 'info');
      setBulkOpen(false);
      return;
    }
    persistSessionsAndSyncLegacy({ ...sessionData, scores: nextScores });
    setBulkOpen(false);
    toast(`${changed} siswa diisi predikat ${bulkPredikat}.`);
  };

  const totalBobotDraft =
    Math.max(0, Number(bKehadiran) || 0) + Math.max(0, Number(bCapaian) || 0);

  const handleSaveWeights = (e: React.FormEvent) => {
    e.preventDefault();
    const nextConfig: EkstraNilaiConfig = {
      ...config,
      bobotKehadiran: clamp100(Number(bKehadiran), 40),
      bobotCapaian: clamp100(Number(bCapaian), 60),
      scalePoints: {
        'Sangat Baik': clamp100(Number(ptSB), 95),
        Baik: clamp100(Number(ptB), 82),
        Cukup: clamp100(Number(ptC), 70),
        Kurang: clamp100(Number(ptK), 55),
      },
      thresholds: {
        sangatBaik: clamp100(Number(minSB), 88),
        baik: clamp100(Number(minB), 75),
        cukup: clamp100(Number(minC), 60),
      },
    };
    setSetting(configKey, JSON.stringify(nextConfig));
    persistSessionsAndSyncLegacy(sessionData, nextConfig);
    toast('Bobot dan skala predikat berhasil disimpan.');
    setSubMenu('tabel');
  };

  const handleResetDefaultConfig = () => {
    setBKehadiran(String(DEFAULT_EKSTRA_NILAI_CONFIG.bobotKehadiran));
    setBCapaian(String(DEFAULT_EKSTRA_NILAI_CONFIG.bobotCapaian));
    setPtSB(String(DEFAULT_EKSTRA_NILAI_CONFIG.scalePoints['Sangat Baik']));
    setPtB(String(DEFAULT_EKSTRA_NILAI_CONFIG.scalePoints.Baik));
    setPtC(String(DEFAULT_EKSTRA_NILAI_CONFIG.scalePoints.Cukup));
    setPtK(String(DEFAULT_EKSTRA_NILAI_CONFIG.scalePoints.Kurang));
    setMinSB(String(DEFAULT_EKSTRA_NILAI_CONFIG.thresholds.sangatBaik));
    setMinB(String(DEFAULT_EKSTRA_NILAI_CONFIG.thresholds.baik));
    setMinC(String(DEFAULT_EKSTRA_NILAI_CONFIG.thresholds.cukup));
  };

  const handleSaveTemplates = (e: React.FormEvent) => {
    e.preventDefault();
    const nextConfig: EkstraNilaiConfig = {
      ...config,
      templates: {
        'Sangat Baik': cleanText(tplDraft['Sangat Baik'], 500) || DEFAULT_EKSTRA_TEMPLATES['Sangat Baik'],
        Baik: cleanText(tplDraft.Baik, 500) || DEFAULT_EKSTRA_TEMPLATES.Baik,
        Cukup: cleanText(tplDraft.Cukup, 500) || DEFAULT_EKSTRA_TEMPLATES.Cukup,
        Kurang: cleanText(tplDraft.Kurang, 500) || DEFAULT_EKSTRA_TEMPLATES.Kurang,
      },
    };
    setSetting(configKey, JSON.stringify(nextConfig));
    persistSessionsAndSyncLegacy(sessionData, nextConfig);
    toast('Template deskripsi predikat disimpan & diterapkan otomatis.');
    setSubMenu('tabel');
  };

  const handleResetDefaultTemplates = () => {
    setTplDraft({ ...DEFAULT_EKSTRA_TEMPLATES });
  };

  // Pratinjau rumus contoh siswa selalu hadir (100%) + Sangat Baik
  const previewFinalScore = useMemo(() => {
    const wH = Math.max(0, Number(bKehadiran) || 0);
    const wC = Math.max(0, Number(bCapaian) || 0);
    const total = wH + wC;
    if (total === 0) return null;
    const sbPt = clamp100(Number(ptSB), 95);
    return round1((100 * wH + sbPt * wC) / total);
  }, [bKehadiran, bCapaian, ptSB]);

  const previewPredikat = useMemo(() => {
    if (previewFinalScore === null) return '-';
    return resolvePredikatFromScore(previewFinalScore, {
      sangatBaik: clamp100(Number(minSB), 88),
      baik: clamp100(Number(minB), 75),
      cukup: clamp100(Number(minC), 60),
    });
  }, [previewFinalScore, minSB, minB, minC]);

  const exportPayload: ExportTablePayload = useMemo(
    () => ({
      title: `Daftar Nilai Ekstrakurikuler ${ekstra.nama_kegiatan}`,
      schoolName: meta.schoolName,
      teacherName: meta.teacherName,
      teacherNip: meta.teacherNip,
      principalName: meta.principalName,
      principalNip: meta.principalNip,
      logoDataUrl: meta.logoDataUrl,
      periodLabel: `Semester ${meta.semester} · TA ${meta.tahunAjaran}`,
      headers: [
        'No',
        'Nama Siswa',
        'Kelas',
        'Kehadiran (%)',
        'Rata² Pertemuan',
        'Nilai Akhir',
        'Predikat',
        'Deskripsi Rapor',
      ],
      rows: results.map(({ siswa, result }, idx) => [
        idx + 1,
        siswa.nama,
        getKelasName(siswa.kelas_id),
        result.kehadiranPct !== null ? `${result.kehadiranPct}% (${result.h}/${result.totalAbsensi})` : '-',
        result.avgPertemuanScore !== null ? result.avgPertemuanScore : '-',
        result.nilaiAkhir !== null ? result.nilaiAkhir : '-',
        result.predikat || '-',
        result.deskripsi || '-',
      ]),
      filenameBase: `nilai-ekstra-${ekstra.nama_kegiatan.replace(/\s+/g, '-')}`,
      paperSize: 'A4',
      orientation: 'landscape',
    }),
    [ekstra.nama_kegiatan, meta, results]
  );

  // Ringkasan distribusi predikat
  const predikatCounts = useMemo(() => {
    const counts: Record<EkstraPredikat, number> = {
      'Sangat Baik': 0,
      Baik: 0,
      Cukup: 0,
      Kurang: 0,
    };
    for (const r of results) {
      if (r.result.predikat) counts[r.result.predikat] += 1;
    }
    return counts;
  }, [results]);

  return (
    <div className="space-y-5">
      {/* Header & Aksi Utama */}
      <div className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
            Nilai Ekstrakurikuler {ekstra.nama_kegiatan}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            Bobot: Kehadiran {config.bobotKehadiran}% · Nilai Pertemuan {config.bobotCapaian}% ·
            Skala SB ≥{config.thresholds.sangatBaik}, B ≥{config.thresholds.baik}, C ≥
            {config.thresholds.cukup}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {subMenu === 'tabel' && (
            <>
              <EkstraExportButtons payload={exportPayload} label="Nilai Ekstra" />
              {sessionData.sessions.length > 0 && participants.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setBulkSessionId(sessionData.sessions[sessionData.sessions.length - 1].id);
                    setBulkPredikat('Sangat Baik');
                    setBulkOnlyEmpty(true);
                    setBulkOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px] cursor-pointer whitespace-nowrap"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Isi Massal</span>
                </button>
              )}
              {missingAttendanceDates.length > 0 && (
                <button
                  type="button"
                  onClick={handleSyncFromAttendance}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[38px] cursor-pointer whitespace-nowrap"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  <span>Ambil Tgl Absensi ({missingAttendanceDates.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleOpenAddSession}
                className="accent-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold min-h-[38px] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Pertemuan</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Sub-Menu Tabs mirip menu Nilai Jurnal */}
      <div
        role="tablist"
        aria-label="Pengaturan Nilai Ekstra"
        className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 w-fit"
      >
        {(
          [
            { id: 'tabel', label: 'Tabel Nilai', icon: Table2 },
            { id: 'bobot', label: 'Bobot & Skala Predikat', icon: SlidersHorizontal },
            { id: 'template', label: 'Template Deskripsi', icon: FileText },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = subMenu === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubMenu(item.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[38px] ${
                active
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: TABEL NILAI EKSTRA */}
      {subMenu === 'tabel' && (
        <>
          {participants.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              <span>
                Sangat Baik: <strong className="text-emerald-700 dark:text-emerald-300">{predikatCounts['Sangat Baik']}</strong>
                {' · '}Baik: <strong className="text-blue-700 dark:text-blue-300">{predikatCounts.Baik}</strong>
                {' · '}Cukup: <strong className="text-amber-700 dark:text-amber-300">{predikatCounts.Cukup}</strong>
                {' · '}Kurang: <strong className="text-rose-700 dark:text-rose-300">{predikatCounts.Kurang}</strong>
              </span>
              <span className="text-slate-500 dark:text-slate-400">
                Nilai akhir = ({config.bobotKehadiran}% Kehadiran + {config.bobotCapaian}% Rata² Pertemuan)
              </span>
            </div>
          )}

          {participants.length === 0 ? (
            <EmptyState
              icon={<Table2 className="w-5 h-5" />}
              title="Belum ada peserta terdaftar"
              description="Tambahkan peserta terlebih dahulu di tab Peserta & Excel untuk mulai mengisi nilai ekstrakurikuler."
            />
          ) : (
            <div className="surface-card rounded-2xl overflow-hidden">
              {sessionData.sessions.length === 0 && (
                <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-blue-50/50 dark:bg-blue-950/25 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <span>
                    Klik <strong>Tambah Pertemuan</strong> untuk menilai predikat siswa tiap pertemuan, atau ambil tanggal dari riwayat Absensi.
                  </span>
                  <button
                    type="button"
                    onClick={handleOpenAddSession}
                    className="font-semibold text-[#2563eb] dark:text-sky-400 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    + Buat Pertemuan 1
                  </button>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-800 px-4 py-3 min-w-[175px] font-semibold">
                        Nama Siswa
                      </th>
                      <th className="px-3 py-2.5 text-center min-w-[104px] align-top">
                        <div className="font-semibold text-slate-800 dark:text-slate-100">
                          Kehadiran
                        </div>
                        <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                          Bobot {config.bobotKehadiran}% · Absensi
                        </div>
                      </th>
                      {sessionData.sessions.map((ses) => (
                        <th key={ses.id} className="px-2.5 py-2.5 min-w-[138px] align-top">
                          <div className="flex items-start justify-between gap-1">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {ses.judul}
                              </div>
                              <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                                {formatDateShortId(ses.tanggal)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteSession(ses)}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                              aria-label={`Hapus ${ses.judul}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </th>
                      ))}
                      <th className="px-3 py-2.5 text-center min-w-[112px] align-top bg-blue-50/50 dark:bg-blue-950/20">
                        <div className="font-semibold text-slate-800 dark:text-slate-100">
                          Rata² Pertemuan
                        </div>
                        <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                          Bobot {config.bobotCapaian}%
                        </div>
                      </th>
                      <th className="px-3.5 py-2.5 text-center min-w-[125px] align-top font-semibold">
                        <div>Nilai Akhir</div>
                        <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                          &amp; Predikat
                        </div>
                      </th>
                      <th className="px-3.5 py-2.5 min-w-[270px] align-top font-semibold">
                        <div>Deskripsi Rapor</div>
                        <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                          Otomatis sesuai predikat (bisa diedit)
                        </div>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                    {results.map(({ siswa, result }) => (
                      <tr key={siswa.id} className="align-top">
                        <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 px-4 py-2.5 border-r border-slate-100 dark:border-slate-800">
                          <div className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[190px]">
                            {siswa.nama}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {getKelasName(siswa.kelas_id)}
                          </div>
                        </td>

                        {/* Kehadiran dari AbsensiEkstra */}
                        <td
                          className="px-3 py-2.5 text-center"
                          title={
                            result.totalAbsensi > 0
                              ? `Hadir ${result.h}, Sakit ${result.s}, Izin ${result.i}, Alfa ${result.a}`
                              : 'Belum ada data absensi ekstra'
                          }
                        >
                          {result.kehadiranPct !== null ? (
                            <div>
                              <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                                {result.kehadiranPct}%
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                {result.h}/{result.totalAbsensi} H
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>

                        {/* Predikat Per Pertemuan */}
                        {sessionData.sessions.map((ses) => {
                          const val = sessionData.scores[siswa.id]?.[ses.id] || '';
                          return (
                            <td key={ses.id} className="px-2 py-2">
                              <select
                                value={val}
                                onChange={(e) =>
                                  handleScoreChange(
                                    siswa.id,
                                    ses.id,
                                    e.target.value as EkstraPredikat | ''
                                  )
                                }
                                aria-label={`${siswa.nama} ${ses.judul}`}
                                className={`w-full rounded-lg border px-2 py-2 text-xs font-medium min-h-[38px] cursor-pointer ${
                                  val === 'Sangat Baik'
                                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                                    : val === 'Baik'
                                    ? 'border-blue-300 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 text-blue-800 dark:text-blue-200'
                                    : val === 'Cukup'
                                    ? 'border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200'
                                    : val === 'Kurang'
                                    ? 'border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
                                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                <option value="">- Pilih -</option>
                                {EKSTRA_PREDIKAT_LIST.map((p) => (
                                  <option key={p} value={p}>
                                    {p}
                                  </option>
                                ))}
                              </select>
                            </td>
                          );
                        })}

                        {/* Rata-rata Pertemuan */}
                        <td className="px-3 py-2.5 text-center bg-blue-50/40 dark:bg-blue-950/15">
                          {result.avgPertemuanScore !== null ? (
                            <div>
                              <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                                {result.avgPertemuanScore}
                              </div>
                              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                {result.filledSessions}/{sessionData.sessions.length} nilai
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>

                        {/* Nilai Akhir & Predikat */}
                        <td className="px-3.5 py-2.5 text-center">
                          {result.predikat ? (
                            <div>
                              <div
                                className={`text-xs sm:text-sm font-bold ${predikatTextClass(
                                  result.predikat
                                )}`}
                              >
                                {result.predikat}
                              </div>
                              {result.nilaiAkhir !== null && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Skor {result.nilaiAkhir}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>

                        {/* Deskripsi Rapor Otomatis / Custom */}
                        <td className="px-3 py-2">
                          <div className="space-y-1">
                            <textarea
                              rows={2}
                              value={result.deskripsi}
                              onChange={(e) =>
                                handleCustomDeskripsiChange(siswa.id, e.target.value)
                              }
                              placeholder="Otomatis muncul setelah absensi / nilai pertemuan diisi..."
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                            />
                            {result.isCustomDeskripsi && (
                              <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                                <span>Diedit manual</span>
                                <button
                                  type="button"
                                  onClick={() => handleResetStudentDeskripsi(siswa.id)}
                                  className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-sky-400 hover:underline cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Ikuti Template</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 2: PENGATURAN BOBOT & SKALA PREDIKAT */}
      {subMenu === 'bobot' && (
        <form onSubmit={handleSaveWeights} className="surface-card rounded-2xl p-5 sm:p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Pengaturan Bobot &amp; Skala Predikat Ekstrakurikuler
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Atur bobot rata-rata kehadiran, bobot nilai pertemuan, konversi poin predikat, dan batas akhir predikat.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetDefaultConfig}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Standar Bawaan</span>
            </button>
          </div>

          {/* 1. Bobot Persentase */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              1. Bobot Nilai Akhir (%)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-w-xl">
              <div>
                <label className={labelCls}>Bobot Rata-rata Kehadiran (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={bKehadiran}
                  onChange={(e) => setBKehadiran(e.target.value)}
                  className={inputCls}
                />
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Dihitung otomatis dari data Absensi Ekstra
                </div>
              </div>
              <div>
                <label className={labelCls}>Bobot Rata-rata Nilai Pertemuan (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={bCapaian}
                  onChange={(e) => setBCapaian(e.target.value)}
                  className={inputCls}
                />
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Rata-rata predikat hasil kegiatan per pertemuan
                </div>
              </div>
            </div>
            <div
              className={`rounded-xl border px-4 py-2.5 text-xs tabular-nums ${
                totalBobotDraft === 100
                  ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                  : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
              }`}
            >
              Total Bobot: <strong>{totalBobotDraft}%</strong>
              {totalBobotDraft !== 100
                ? ' — disarankan berjumlah 100% (sistem tetap menormalisasi secara proporsional).'
                : ' — pas 100%.'}
            </div>
          </div>

          {/* 2. Poin Konversi Predikat Pertemuan */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              2. Nilai Konversi Predikat Per Pertemuan (0–100)
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <div>
                <label className={labelCls}>Sangat Baik</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={ptSB}
                  onChange={(e) => setPtSB(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Baik</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={ptB}
                  onChange={(e) => setPtB(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Cukup</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={ptC}
                  onChange={(e) => setPtC(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Kurang</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={ptK}
                  onChange={(e) => setPtK(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
          </div>

          {/* 3. Batas Predikat Nilai Akhir */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              3. Batas Nilai Akhir Penentu Predikat Rapor
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 max-w-2xl">
              <div>
                <label className={labelCls}>Minimal Sangat Baik</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={minSB}
                  onChange={(e) => setMinSB(e.target.value)}
                  className={inputCls}
                />
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Skor ≥ {minSB || 0} → Sangat Baik
                </div>
              </div>
              <div>
                <label className={labelCls}>Minimal Baik</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={minB}
                  onChange={(e) => setMinB(e.target.value)}
                  className={inputCls}
                />
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {minB || 0} – {(Number(minSB) || 0) - 0.1} → Baik
                </div>
              </div>
              <div>
                <label className={labelCls}>Minimal Cukup</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={minC}
                  onChange={(e) => setMinC(e.target.value)}
                  className={inputCls}
                />
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Di bawah {minC || 0} → Kurang
                </div>
              </div>
            </div>
          </div>

          {/* Simulasi Contoh */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-3 text-xs text-slate-700 dark:text-slate-300 tabular-nums">
            <strong>Simulasi Contoh:</strong> Siswa hadir 4/4 pertemuan (100%) dan rata-rata pertemuan berpredikat <strong>Sangat Baik</strong> ({ptSB || 95}): skor akhir{' '}
            <strong>{previewFinalScore ?? '-'}</strong> → Predikat Akhir:{' '}
            <strong className={predikatTextClass(previewPredikat === '-' ? '' : previewPredikat)}>
              {previewPredikat}
            </strong>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setSubMenu('tabel')}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[44px] cursor-pointer"
            >
              Kembali ke Tabel
            </button>
            <button
              type="submit"
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer"
            >
              Simpan Bobot &amp; Skala
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: TEMPLATE DESKRIPSI PREDIKAT */}
      {subMenu === 'template' && (
        <form onSubmit={handleSaveTemplates} className="surface-card rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Template Deskripsi Otomatis Per Predikat
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Deskripsi rapor muncul otomatis sesuai predikat akhir siswa. Variabel yang tersedia:{' '}
                <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{'{nama}'}</code>,{' '}
                <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{'{ekstra}'}</code>,{' '}
                <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{'{hadir_pct}'}</code>,{' '}
                <code className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{'{pertemuan}'}</code>.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetDefaultTemplates}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Template Bawaan</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {EKSTRA_PREDIKAT_LIST.map((p) => (
              <div
                key={p}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <label className={`text-sm font-bold ${predikatTextClass(p)}`}>
                    Predikat {p}
                  </label>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {p === 'Sangat Baik'
                      ? `Skor ≥ ${config.thresholds.sangatBaik}`
                      : p === 'Baik'
                      ? `Skor ≥ ${config.thresholds.baik}`
                      : p === 'Cukup'
                      ? `Skor ≥ ${config.thresholds.cukup}`
                      : `Skor < ${config.thresholds.cukup}`}
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={tplDraft[p]}
                  onChange={(e) => setTplDraft((prev) => ({ ...prev, [p]: e.target.value }))}
                  className={inputCls}
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setSubMenu('tabel')}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[44px] cursor-pointer"
            >
              Kembali ke Tabel
            </button>
            <button
              type="submit"
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer"
            >
              Simpan Template Deskripsi
            </button>
          </div>
        </form>
      )}

      {/* Modal Tambah Pertemuan */}
      <Modal
        open={addSessionOpen}
        title="Tambah Kolom Pertemuan"
        onClose={() => setAddSessionOpen(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveNewSession} className="space-y-4">
          <div>
            <label className={labelCls}>Nama Pertemuan / Materi</label>
            <input
              type="text"
              required
              value={newSessionForm.judul}
              onChange={(e) => setNewSessionForm({ ...newSessionForm, judul: e.target.value })}
              placeholder="Contoh: Pertemuan 1 / Latihan PBB"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Tanggal Pertemuan</label>
            <input
              type="date"
              required
              value={newSessionForm.tanggal}
              onChange={(e) => setNewSessionForm({ ...newSessionForm, tanggal: e.target.value })}
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setAddSessionOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[42px] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer"
            >
              Tambahkan
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Isi Massal Pertemuan */}
      <Modal
        open={bulkOpen}
        title="Isi Predikat Pertemuan Massal"
        onClose={() => setBulkOpen(false)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleApplyBulk} className="space-y-4">
          <div>
            <label className={labelCls}>Pilih Pertemuan</label>
            <select
              value={bulkSessionId}
              onChange={(e) => setBulkSessionId(e.target.value)}
              className={inputCls}
            >
              {sessionData.sessions.map((ses) => (
                <option key={ses.id} value={ses.id}>
                  {ses.judul} ({formatDateShortId(ses.tanggal)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Predikat yang Diisikan</label>
            <select
              value={bulkPredikat}
              onChange={(e) => setBulkPredikat(e.target.value as EkstraPredikat)}
              className={inputCls}
            >
              {EKSTRA_PREDIKAT_LIST.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={bulkOnlyEmpty}
              onChange={(e) => setBulkOnlyEmpty(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Hanya isi siswa yang nilainya masih kosong</span>
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setBulkOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[42px] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[42px] cursor-pointer"
            >
              Terapkan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function loadEkstraNilaiSessionSafe(
  pengaturan: Pengaturan[],
  ekstraId: string
): EkstraNilaiSessionData {
  return loadEkstraNilaiSessions(pengaturan, ekstraId);
}
