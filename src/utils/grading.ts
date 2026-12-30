import type { Absensi, AppSettingsConfig, GradeType, Nilai } from '../types';

export interface AttendanceSummary {
  h: number;
  s: number;
  i: number;
  a: number;
  total: number;
  score: number | null;
}

export interface StudentGradeSummary {
  kehadiran: number | null;
  attendance: AttendanceSummary;
  avgTugas: number | null;
  avgPh: number | null;
  avgUts: number | null;
  avgUas: number | null;
  avgSikap: number | null;
  nilaiAkhir: number | null;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function buildAttendanceScoreMap(
  absensiList: Absensi[],
  kelasId: string,
  mapel: string
): Map<string, AttendanceSummary> {
  const normMapel = mapel.trim().toLowerCase();
  const classRecords = absensiList.filter((a) => !kelasId || a.kelas_id === kelasId);
  const mapelRecords = normMapel
    ? classRecords.filter((a) => (a.mata_pelajaran || '').trim().toLowerCase() === normMapel)
    : [];

  const source = mapelRecords.length > 0 ? mapelRecords : classRecords;
  const grouped = new Map<string, { h: number; s: number; i: number; a: number }>();

  for (const r of source) {
    const cur = grouped.get(r.siswa_id) || { h: 0, s: 0, i: 0, a: 0 };
    if (r.status === 'H') cur.h += 1;
    else if (r.status === 'S') cur.s += 1;
    else if (r.status === 'I') cur.i += 1;
    else if (r.status === 'A') cur.a += 1;
    grouped.set(r.siswa_id, cur);
  }

  const out = new Map<string, AttendanceSummary>();
  grouped.forEach((counts, siswaId) => {
    const total = counts.h + counts.s + counts.i + counts.a;
    out.set(siswaId, {
      ...counts,
      total,
      score: total > 0 ? round1((counts.h / total) * 100) : null,
    });
  });
  return out;
}

export function computeStudentGradeSummary(
  studentGrades: Nilai[],
  attendance: AttendanceSummary | undefined,
  settings: Pick<
    AppSettingsConfig,
    'bobot_kehadiran' | 'bobot_tugas' | 'bobot_ph' | 'bobot_uts' | 'bobot_uas' | 'bobot_sikap'
  >
): StudentGradeSummary {
  const byType: Record<GradeType, number[]> = {
    Tugas: [],
    PH: [],
    UTS: [],
    UAS: [],
    Sikap: [],
  };

  for (const g of studentGrades) {
    if (byType[g.jenis]) {
      byType[g.jenis].push(Number(g.nilai) || 0);
    }
  }

  const meanRaw = (arr: number[]): number | null =>
    arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : null;

  const rawTugas = meanRaw(byType.Tugas);
  const rawPh = meanRaw(byType.PH);
  const rawUts = meanRaw(byType.UTS);
  const rawUas = meanRaw(byType.UAS);
  const rawSikap = meanRaw(byType.Sikap);
  const attSummary: AttendanceSummary = attendance || {
    h: 0,
    s: 0,
    i: 0,
    a: 0,
    total: 0,
    score: null,
  };

  const components: { value: number | null; weight: number }[] = [
    { value: attSummary.score, weight: Math.max(0, settings.bobot_kehadiran || 0) },
    { value: rawTugas, weight: Math.max(0, settings.bobot_tugas || 0) },
    { value: rawPh, weight: Math.max(0, settings.bobot_ph || 0) },
    { value: rawUts, weight: Math.max(0, settings.bobot_uts || 0) },
    { value: rawUas, weight: Math.max(0, settings.bobot_uas || 0) },
    { value: rawSikap, weight: Math.max(0, settings.bobot_sikap || 0) },
  ];

  let totalW = 0;
  let weightedSum = 0;
  for (const comp of components) {
    if (comp.value !== null && comp.weight > 0) {
      weightedSum += comp.value * comp.weight;
      totalW += comp.weight;
    }
  }

  return {
    kehadiran: attSummary.score,
    attendance: attSummary,
    avgTugas: rawTugas !== null ? round1(rawTugas) : null,
    avgPh: rawPh !== null ? round1(rawPh) : null,
    avgUts: rawUts !== null ? round1(rawUts) : null,
    avgUas: rawUas !== null ? round1(rawUas) : null,
    avgSikap: rawSikap !== null ? round1(rawSikap) : null,
    nilaiAkhir: totalW > 0 ? round1(weightedSum / totalW) : null,
  };
}
