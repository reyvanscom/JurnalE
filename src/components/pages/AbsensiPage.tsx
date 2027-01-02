import { useEffect, useMemo, useState } from 'react';
import { BookOpen, CheckCheck, ClipboardCheck, History } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { ATTENDANCE_META, type Absensi, type AttendanceStatus } from '../../types';
import { currentMonthRange, formatDateShortId, nowISO, todayISO } from '../../utils/date';
import { EmptyState, inputCls, labelCls, SectionHeader } from '../ui/FeedbackOverlays';

const STATUS_LIST: AttendanceStatus[] = ['H', 'S', 'I', 'A'];

export function AbsensiPage({
  initialKelasId,
  initialMapel,
  onQuickJurnal,
}: {
  initialKelasId?: string;
  initialMapel?: string;
  onQuickJurnal?: (preset: { kelasId: string; mapel: string; tanggal?: string }) => void;
}) {
  const { db, profile, saveRecord, saveMany, toast } = useStore();
  const [tab, setTab] = useState<'input' | 'rekap'>('input');
  const [tanggal, setTanggal] = useState(todayISO());
  const [kelasId, setKelasId] = useState(initialKelasId || db.Kelas[0]?.id || '');
  const [mapel, setMapel] = useState(initialMapel || 'Harian');

  const monthRange = currentMonthRange();
  const [startDate, setStartDate] = useState(monthRange.start);
  const [endDate, setEndDate] = useState(monthRange.end);

  useEffect(() => {
    if (initialKelasId) setKelasId(initialKelasId);
    if (initialMapel) setMapel(initialMapel);
  }, [initialKelasId, initialMapel]);

  const students = useMemo(
    () =>
      [...db.Siswa]
        .filter((s) => s.kelas_id === kelasId && s.status !== 'Nonaktif')
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id')),
    [db.Siswa, kelasId]
  );

  const mapelOptions = useMemo(() => {
    const set = new Set<string>(['Harian']);
    if (profile?.mata_pelajaran) set.add(profile.mata_pelajaran);
    db.Jadwal.forEach((j) => {
      if (j.mata_pelajaran) set.add(j.mata_pelajaran);
    });
    return Array.from(set);
  }, [db.Jadwal, profile?.mata_pelajaran]);

  const attendanceMap = useMemo(() => {
    const map = new Map<string, Absensi>();
    for (const a of db.Absensi) {
      if (a.tanggal === tanggal && a.kelas_id === kelasId && a.mata_pelajaran === mapel) {
        map.set(a.siswa_id, a);
      }
    }
    return map;
  }, [db.Absensi, tanggal, kelasId, mapel]);

  const counts = useMemo(() => {
    const c = { H: 0, S: 0, I: 0, A: 0, belum: 0 };
    for (const s of students) {
      const rec = attendanceMap.get(s.id);
      if (!rec) c.belum++;
      else c[rec.status]++;
    }
    return c;
  }, [students, attendanceMap]);

  const makeAbsensiId = (tgl: string, kId: string, mpl: string, sId: string) =>
    `abs_${tgl}_${kId}_${mpl.replace(/\s+/g, '_')}_${sId}`;

  const setStatus = (siswaId: string, status: AttendanceStatus) => {
    const existing = attendanceMap.get(siswaId);
    const ts = nowISO();
    const record: Absensi = {
      id: existing ? existing.id : makeAbsensiId(tanggal, kelasId, mapel, siswaId),
      tanggal,
      kelas_id: kelasId,
      mata_pelajaran: mapel,
      siswa_id: siswaId,
      status,
      keterangan: existing?.keterangan || '',
      created_at: existing ? existing.created_at : ts,
      updated_at: ts,
    };
    saveRecord('Absensi', record, true);
  };

  const setNote = (siswaId: string, keterangan: string) => {
    const existing = attendanceMap.get(siswaId);
    if (!existing) return;
    saveRecord('Absensi', { ...existing, keterangan }, true);
  };

  const markAllPresent = () => {
    if (students.length === 0) return;
    const ts = nowISO();
    const records: Absensi[] = students.map((s) => {
      const existing = attendanceMap.get(s.id);
      return {
        id: existing ? existing.id : makeAbsensiId(tanggal, kelasId, mapel, s.id),
        tanggal,
        kelas_id: kelasId,
        mata_pelajaran: mapel,
        siswa_id: s.id,
        status: 'H',
        keterangan: existing?.keterangan || '',
        created_at: existing ? existing.created_at : ts,
        updated_at: ts,
      };
    });
    saveMany('Absensi', records, true);
    toast('Semua siswa ditandai Hadir.');
  };

  // Rekap per siswa dalam rentang tanggal
  const rekapRows = useMemo(() => {
    return students.map((s) => {
      const recs = db.Absensi.filter(
        (a) =>
          a.kelas_id === kelasId &&
          a.siswa_id === s.id &&
          (mapel === 'Harian' ? true : a.mata_pelajaran === mapel) &&
          a.tanggal >= startDate &&
          a.tanggal <= endDate
      );
      const h = recs.filter((r) => r.status === 'H').length;
      const sk = recs.filter((r) => r.status === 'S').length;
      const i = recs.filter((r) => r.status === 'I').length;
      const a = recs.filter((r) => r.status === 'A').length;
      const total = h + sk + i + a;
      const pct = total > 0 ? Math.round((h / total) * 100) : 0;
      return { siswa: s, H: h, S: sk, I: i, A: a, total, pct };
    });
  }, [db.Absensi, students, kelasId, mapel, startDate, endDate]);

  // Riwayat tanggal yang sudah diabsen
  const recentDates = useMemo(() => {
    const map = new Map<string, { H: number; S: number; I: number; A: number }>();
    db.Absensi.filter(
      (a) =>
        a.kelas_id === kelasId &&
        (mapel === 'Harian' ? true : a.mata_pelajaran === mapel) &&
        a.tanggal >= startDate &&
        a.tanggal <= endDate
    ).forEach((a) => {
      const cur = map.get(a.tanggal) || { H: 0, S: 0, I: 0, A: 0 };
      cur[a.status]++;
      map.set(a.tanggal, cur);
    });
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [db.Absensi, kelasId, mapel, startDate, endDate]);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Absensi Siswa"
        subtitle="Ketuk status H/S/I/A. Tersimpan otomatis ke antrean sinkronisasi."
        action={
          <div className="flex items-center gap-1 p-1 rounded-xl surface-muted">
            <button
              type="button"
              onClick={() => setTab('input')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium min-h-[38px] cursor-pointer whitespace-nowrap ${
                tab === 'input'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Isi Absensi
            </button>
            <button
              type="button"
              onClick={() => setTab('rekap')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium min-h-[38px] cursor-pointer whitespace-nowrap ${
                tab === 'rekap'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Riwayat & Rekap
            </button>
          </div>
        }
      />

      {/* Filter */}
      <div className="surface-card rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className={labelCls}>Kelas</label>
          <select
            value={kelasId}
            onChange={(e) => setKelasId(e.target.value)}
            className={inputCls}
          >
            {db.Kelas.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nama_kelas}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelCls}>Mata Pelajaran</label>
          <select
            value={mapel}
            onChange={(e) => setMapel(e.target.value)}
            className={inputCls}
          >
            {mapelOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        {tab === 'input' ? (
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Tanggal
              </label>
              {tanggal !== todayISO() && (
                <button
                  type="button"
                  onClick={() => setTanggal(todayISO())}
                  className="text-[11px] font-semibold accent-text hover:underline cursor-pointer"
                >
                  Hari Ini
                </button>
              )}
            </div>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className={inputCls}
            />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={labelCls}>Dari</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Sampai</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
        )}
      </div>

      {tab === 'input' ? (
        <>
          {/* Live counters + Semua Hadir */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="grid grid-cols-4 gap-2 flex-1">
              {STATUS_LIST.map((st) => (
                <div
                  key={st}
                  className={`rounded-xl px-3 py-2 text-center border border-slate-200 dark:border-slate-800 ${ATTENDANCE_META[st].softBg}`}
                >
                  <div className={`text-lg font-bold tabular-nums ${ATTENDANCE_META[st].textColor}`}>
                    {counts[st]}
                  </div>
                  <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {ATTENDANCE_META[st].label}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onQuickJurnal && kelasId && students.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onQuickJurnal({
                      kelasId,
                      mapel: mapel === 'Harian' ? profile?.mata_pelajaran || '' : mapel,
                      tanggal,
                    })
                  }
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300 hover:bg-amber-100/80 dark:hover:bg-amber-950/55 text-sm font-semibold min-h-[48px] cursor-pointer whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Lanjut Tulis Jurnal</span>
                </button>
              )}
              <button
                type="button"
                onClick={markAllPresent}
                className="accent-btn inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold min-h-[48px] cursor-pointer whitespace-nowrap"
              >
                <CheckCheck className="w-4 h-4" />
                <span>Semua Hadir</span>
              </button>
            </div>
          </div>

          {students.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck className="w-5 h-5" />}
              title="Belum ada siswa di kelas ini"
              description="Tambahkan data siswa di menu Data Siswa terlebih dahulu."
            />
          ) : (
            <div className="surface-card rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              {students.map((s, idx) => {
                const rec = attendanceMap.get(s.id);
                return (
                  <div key={s.id} className="p-3.5 sm:px-5 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          <span className="text-slate-400 font-normal tabular-nums mr-2">
                            {idx + 1}.
                          </span>
                          {s.nama}
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 sm:w-64 shrink-0">
                        {STATUS_LIST.map((st) => {
                          const active = rec?.status === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() => setStatus(s.id, st)}
                              aria-label={`${s.nama} ${ATTENDANCE_META[st].label}`}
                              aria-pressed={active}
                              className={`min-h-[44px] rounded-xl border text-sm font-bold transition-colors cursor-pointer ${
                                active
                                  ? ATTENDANCE_META[st].btnActive
                                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                              }`}
                            >
                              {st}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {rec && rec.status !== 'H' && (
                      <input
                        type="text"
                        value={rec.keterangan || ''}
                        onChange={(e) => setNote(s.id, e.target.value)}
                        placeholder={`Keterangan ${ATTENDANCE_META[rec.status].label.toLowerCase()} (opsional)`}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 min-h-[38px]"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-5">
          {/* Rekap per siswa */}
          <div className="surface-card rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Rekap per Siswa
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-2.5">Nama Siswa</th>
                    <th className="px-3 py-2.5 text-right text-emerald-700 dark:text-emerald-400">H</th>
                    <th className="px-3 py-2.5 text-right text-amber-700 dark:text-amber-400">S</th>
                    <th className="px-3 py-2.5 text-right text-sky-700 dark:text-sky-400">I</th>
                    <th className="px-3 py-2.5 text-right text-rose-700 dark:text-rose-400">A</th>
                    <th className="px-4 py-2.5 text-right">% Hadir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                  {rekapRows.map((r) => {
                    const needsAttention = r.total > 0 && (r.A >= 3 || r.pct < 75);
                    return (
                      <tr
                        key={r.siswa.id}
                        className={needsAttention ? 'bg-rose-50/50 dark:bg-rose-950/20' : ''}
                      >
                        <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                          <div>{r.siswa.nama}</div>
                          {needsAttention && (
                            <div className="text-[11px] font-medium text-rose-700 dark:text-rose-400">
                              Perlu perhatian ({r.A >= 3 ? `Alpa ${r.A}x` : `Hadir ${r.pct}%`})
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right">{r.H}</td>
                        <td className="px-3 py-2.5 text-right">{r.S}</td>
                        <td className="px-3 py-2.5 text-right">{r.I}</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-rose-700 dark:text-rose-400">
                          {r.A}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-medium ${
                            needsAttention ? 'text-rose-700 dark:text-rose-400 font-semibold' : ''
                          }`}
                        >
                          {r.pct}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Riwayat per tanggal */}
          <div className="surface-card rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <History className="w-4 h-4 text-slate-400" />
              <span>Riwayat Harian</span>
            </div>
            {recentDates.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                Belum ada riwayat absensi pada rentang tanggal ini.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentDates.map(([tgl, c]) => (
                  <button
                    key={tgl}
                    type="button"
                    onClick={() => {
                      setTanggal(tgl);
                      setTab('input');
                    }}
                    className="w-full px-4 py-3 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left min-h-[48px] cursor-pointer"
                  >
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {formatDateShortId(tgl)}
                    </span>
                    <span className="text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      H {c.H} · S {c.S} · I {c.I} · A {c.A}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
