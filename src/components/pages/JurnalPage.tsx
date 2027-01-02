import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarOff,
  Camera,
  Copy,
  Edit3,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { getHolidayStatusForDate, parseCustomCalendarDays } from '../../data/calendarData';
import type { Jurnal } from '../../types';
import { formatDateId, nowISO, todayISO } from '../../utils/date';
import { cleanText, generateId, isSafeJournalPhotoSrc } from '../../utils/security';
import {
  compressJournalPhoto,
  getAttendanceDigest,
  parsePerangkatList,
  PerangkatAjarPanel,
  type PerangkatAjarItem,
} from '../jurnal/PerangkatAjarPanel';
import { EmptyState, inputCls, labelCls, Modal, SectionHeader } from '../ui/FeedbackOverlays';

export interface JurnalQuickPreset {
  kelasId?: string;
  mapel?: string;
  jamKe?: string;
  tanggal?: string;
  nonce?: number;
}

export function JurnalPage({ initialPreset }: { initialPreset?: JurnalQuickPreset }) {
  const {
    db,
    profile,
    saveRecord,
    deleteRecord,
    setSetting,
    askConfirm,
    toast,
  } = useStore();
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [tab, setTab] = useState<'jurnal' | 'perangkat'>('jurnal');
  const [filterKelas, setFilterKelas] = useState('');
  const [filterTanggal, setFilterTanggal] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Jurnal | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  const [form, setForm] = useState({
    tanggal: todayISO(),
    kelas_id: db.Kelas[0]?.id || '',
    mata_pelajaran: profile?.mata_pelajaran || '',
    jam_ke: '1–2',
    materi: '',
    kegiatan: '',
    catatan: '',
    tindak_lanjut: '',
  });
  const [formPhoto, setFormPhoto] = useState<string>('');

  const perangkatList = useMemo(() => parsePerangkatList(db.Pengaturan), [db.Pengaturan]);
  const customDays = useMemo(() => parseCustomCalendarDays(db.Pengaturan), [db.Pengaturan]);
  const todayHoliday = useMemo(
    () => getHolidayStatusForDate(todayISO(), customDays),
    [customDays]
  );
  const formHoliday = useMemo(
    () => getHolidayStatusForDate(form.tanggal || todayISO(), customDays),
    [form.tanggal, customDays]
  );

  const photoMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of db.Pengaturan) {
      if (p.kunci.startsWith('jurnal_foto_') && p.nilai && isSafeJournalPhotoSrc(p.nilai)) {
        map.set(p.kunci.slice('jurnal_foto_'.length), p.nilai);
      }
    }
    return map;
  }, [db.Pengaturan]);

  // Auto-open modal prefilled when navigated from Jadwal / Beranda
  useEffect(() => {
    if (!initialPreset?.nonce) return;
    setTab('jurnal');
    setEditing(null);
    setForm({
      tanggal: initialPreset.tanggal || todayISO(),
      kelas_id: initialPreset.kelasId || db.Kelas[0]?.id || '',
      mata_pelajaran: initialPreset.mapel || profile?.mata_pelajaran || '',
      jam_ke: initialPreset.jamKe || '1–2',
      materi: '',
      kegiatan: '',
      catatan: '',
      tindak_lanjut: '',
    });
    setFormPhoto('');
    setModalOpen(true);
  }, [initialPreset?.nonce]);

  const filtered = useMemo(
    () =>
      [...db.Jurnal]
        .filter((j) => !filterKelas || j.kelas_id === filterKelas)
        .filter((j) => !filterTanggal || j.tanggal === filterTanggal)
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
    [db.Jurnal, filterKelas, filterTanggal]
  );

  const matchingPerangkat = useMemo(() => {
    const normMapel = form.mata_pelajaran.trim().toLowerCase();
    return perangkatList.filter(
      (it) =>
        (!it.kelas_id || it.kelas_id === form.kelas_id) &&
        (!normMapel || !it.mata_pelajaran || it.mata_pelajaran.trim().toLowerCase() === normMapel)
    );
  }, [perangkatList, form.kelas_id, form.mata_pelajaran]);

  const modalAttendance = useMemo(
    () =>
      form.kelas_id
        ? getAttendanceDigest(db.Absensi, db.Siswa, form.tanggal, form.kelas_id, form.mata_pelajaran)
        : null,
    [db.Absensi, db.Siswa, form.tanggal, form.kelas_id, form.mata_pelajaran]
  );

  const getKelasName = (kelasId: string) =>
    db.Kelas.find((k) => k.id === kelasId)?.nama_kelas || '-';

  const openAdd = () => {
    setEditing(null);
    setForm({
      tanggal: todayISO(),
      kelas_id: filterKelas || db.Kelas[0]?.id || '',
      mata_pelajaran: profile?.mata_pelajaran || '',
      jam_ke: '1–2',
      materi: '',
      kegiatan: '',
      catatan: '',
      tindak_lanjut: '',
    });
    setFormPhoto('');
    setModalOpen(true);
  };

  const openEdit = (j: Jurnal) => {
    setEditing(j);
    setForm({
      tanggal: j.tanggal,
      kelas_id: j.kelas_id,
      mata_pelajaran: j.mata_pelajaran,
      jam_ke: j.jam_ke,
      materi: j.materi,
      kegiatan: j.kegiatan,
      catatan: j.catatan,
      tindak_lanjut: j.tindak_lanjut,
    });
    setFormPhoto(photoMap.get(j.id) || '');
    setModalOpen(true);
  };

  const openDuplicate = (j: Jurnal) => {
    setEditing(null);
    setForm({
      tanggal: todayISO(),
      kelas_id: j.kelas_id,
      mata_pelajaran: j.mata_pelajaran,
      jam_ke: j.jam_ke,
      materi: j.materi,
      kegiatan: j.kegiatan,
      catatan: j.catatan,
      tindak_lanjut: j.tindak_lanjut,
    });
    setFormPhoto('');
    setModalOpen(true);
    toast('Materi disalin. Pilih kelas atau sesuaikan tanggal/jam lalu simpan.', 'info');
  };

  const handleUsePerangkat = (item: PerangkatAjarItem) => {
    setTab('jurnal');
    setEditing(null);
    setForm({
      tanggal: todayISO(),
      kelas_id: item.kelas_id || filterKelas || db.Kelas[0]?.id || '',
      mata_pelajaran: item.mata_pelajaran || profile?.mata_pelajaran || '',
      jam_ke: '1–2',
      materi: item.kode ? `${item.kode}: ${item.materi}` : item.materi,
      kegiatan: item.kegiatan_inti || '',
      catatan: '',
      tindak_lanjut: '',
    });
    setFormPhoto('');
    setModalOpen(true);
  };

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compact = await compressJournalPhoto(file);
      setFormPhoto(compact);
      toast('Foto dokumentasi siap dilampirkan.');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memproses foto.', 'error');
    } finally {
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.kelas_id || !cleanText(form.materi)) {
      toast('Kelas dan materi wajib diisi.', 'error');
      return;
    }
    const ts = nowISO();
    const recordId = editing ? editing.id : generateId();
    const record: Jurnal = {
      id: recordId,
      tanggal: form.tanggal,
      kelas_id: form.kelas_id,
      mata_pelajaran: cleanText(form.mata_pelajaran, 100),
      jam_ke: cleanText(form.jam_ke, 30),
      materi: cleanText(form.materi, 300),
      kegiatan: cleanText(form.kegiatan, 1000),
      catatan: cleanText(form.catatan, 1000),
      tindak_lanjut: cleanText(form.tindak_lanjut, 500),
      created_at: editing ? editing.created_at : ts,
      updated_at: ts,
    };

    const existingPhoto = photoMap.get(recordId) || '';
    saveRecord('Jurnal', record);
    if (formPhoto !== existingPhoto) {
      setSetting(`jurnal_foto_${recordId}`, formPhoto);
    }
    setModalOpen(false);
  };

  const appendAttendanceToNotes = () => {
    if (!modalAttendance || modalAttendance.total === 0) return;
    const summaryText =
      `Kehadiran: H ${modalAttendance.h}, S ${modalAttendance.s}, I ${modalAttendance.i}, A ${modalAttendance.a}` +
      (modalAttendance.absentList.length > 0
        ? ` (${modalAttendance.absentList.join(', ')})`
        : ' (Hadir semua)');
    setForm((prev) => ({
      ...prev,
      catatan: prev.catatan ? `${prev.catatan}\n${summaryText}` : summaryText,
    }));
  };

  const duplicateWarning = useMemo(() => {
    if (!modalOpen || !form.kelas_id || !form.tanggal) return null;
    const normMapel = form.mata_pelajaran.trim().toLowerCase();
    const normJam = form.jam_ke.trim().toLowerCase();
    return (
      db.Jurnal.find(
        (item) =>
          item.id !== editing?.id &&
          item.tanggal === form.tanggal &&
          item.kelas_id === form.kelas_id &&
          item.mata_pelajaran.trim().toLowerCase() === normMapel &&
          item.jam_ke.trim().toLowerCase() === normJam
      ) || null
    );
  }, [db.Jurnal, editing?.id, form.jam_ke, form.kelas_id, form.mata_pelajaran, form.tanggal, modalOpen]);

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Jurnal Mengajar"
        subtitle="Catat materi dari perangkat ajar, dokumentasi foto kegiatan, serta ringkasan absensi kelas."
        action={
          <button
            type="button"
            onClick={openAdd}
            className="accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Tulis Jurnal</span>
          </button>
        }
      />

      {/* Tabs Jurnal vs Perangkat Ajar */}
      <div
        role="tablist"
        aria-label="Bagian Jurnal Mengajar"
        className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'jurnal'}
          onClick={() => setTab('jurnal')}
          className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[38px] ${
            tab === 'jurnal'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Jurnal Harian ({db.Jurnal.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'perangkat'}
          onClick={() => setTab('perangkat')}
          className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[38px] ${
            tab === 'perangkat'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Perangkat Ajar &amp; TP ({perangkatList.length})
        </button>
      </div>

      {tab === 'perangkat' ? (
        <PerangkatAjarPanel onUseInJournal={handleUsePerangkat} />
      ) : (
        <>
          {todayHoliday.isHoliday && (
            <div className="surface-card rounded-2xl px-4 py-3.5 bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-900/60 flex items-start gap-3">
              <CalendarOff className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-rose-900 dark:text-rose-200">
                  Hari ini libur: {todayHoliday.reasonText}
                </div>
                <p className="text-xs text-rose-700 dark:text-rose-300 mt-0.5">
                  Tidak perlu mengisi jurnal mengajar untuk hari ini. Anda tetap dapat melihat riwayat atau mencatat jurnal tanggal lain.
                </p>
              </div>
            </div>
          )}

          <div className="surface-card rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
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
              <label className={labelCls}>Filter Tanggal</label>
              <input
                type="date"
                value={filterTanggal}
                onChange={(e) => setFilterTanggal(e.target.value)}
                className={inputCls}
              />
            </div>
            {(filterKelas || filterTanggal) && (
              <button
                type="button"
                onClick={() => {
                  setFilterKelas('');
                  setFilterTanggal('');
                }}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300 min-h-[44px] cursor-pointer"
              >
                Reset filter
              </button>
            )}
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="w-5 h-5" />}
              title="Belum ada jurnal mengajar"
              description="Catat setiap pertemuan mengajar untuk memudahkan laporan dan tindak lanjut siswa."
              actionLabel="Tulis Jurnal Pertama"
              onAction={openAdd}
            />
          ) : (
            <div className="space-y-3">
              {filtered.map((j) => {
                const digest = getAttendanceDigest(
                  db.Absensi,
                  db.Siswa,
                  j.tanggal,
                  j.kelas_id,
                  j.mata_pelajaran
                );
                const foto = photoMap.get(j.id);

                return (
                  <article key={j.id} className="surface-card rounded-2xl p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {formatDateId(j.tanggal)} · {getKelasName(j.kelas_id)}
                          {j.jam_ke && ` · Jam ke-${j.jam_ke}`}
                          {j.mata_pelajaran && ` · ${j.mata_pelajaran}`}
                        </div>
                        <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                          {j.materi}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openDuplicate(j)}
                          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          aria-label="Duplikat jurnal"
                          title="Duplikat untuk kelas atau pertemuan lain"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(j)}
                          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          aria-label="Edit jurnal"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            askConfirm({
                              title: 'Hapus jurnal ini?',
                              message: `Catatan jurnal "${j.materi}" akan dihapus permanen.`,
                              confirmLabel: 'Hapus',
                              destructive: true,
                              onConfirm: () => {
                                deleteRecord('Jurnal', j.id);
                                if (photoMap.has(j.id)) setSetting(`jurnal_foto_${j.id}`, '');
                              },
                            })
                          }
                          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                          aria-label="Hapus jurnal"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {digest.total > 0 && (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums bg-slate-50 dark:bg-slate-800/50 rounded-xl px-3 py-2">
                        <Users className="w-3.5 h-3.5 text-[#2563eb] shrink-0" />
                        <span className="font-semibold">
                          Absensi: H {digest.h} · S {digest.s} · I {digest.i} · A {digest.a}
                        </span>
                        {digest.absentList.length > 0 && (
                          <span className="text-slate-500 dark:text-slate-400">
                            · Tidak hadir: {digest.absentList.join(', ')}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row gap-4 items-start">
                      <div className="flex-1 min-w-0 space-y-2.5">
                        {j.kegiatan && (
                          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                            {j.kegiatan}
                          </p>
                        )}
                      </div>

                      {foto && (
                        <button
                          type="button"
                          onClick={() => setLightboxSrc(foto)}
                          className="shrink-0 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 hover:opacity-90 cursor-pointer"
                          title="Perbesar foto dokumentasi"
                        >
                          <img
                            src={foto}
                            alt={`Dokumentasi ${j.materi}`}
                            referrerPolicy="no-referrer"
                            className="w-28 h-20 object-cover"
                          />
                        </button>
                      )}
                    </div>

                    {(j.catatan || j.tindak_lanjut) && (
                      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        {j.catatan && (
                          <div>
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              Catatan:{' '}
                            </span>
                            <span className="text-slate-600 dark:text-slate-300 whitespace-pre-line">
                              {j.catatan}
                            </span>
                          </div>
                        )}
                        {j.tindak_lanjut && (
                          <div>
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              Tindak lanjut:{' '}
                            </span>
                            <span className="text-slate-600 dark:text-slate-300">
                              {j.tindak_lanjut}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Modal Tulis / Edit Jurnal */}
      <Modal
        open={modalOpen}
        title={editing ? 'Edit Jurnal Mengajar' : 'Tulis Jurnal Mengajar'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Tanggal</label>
              <input
                type="date"
                required
                value={form.tanggal}
                onChange={(e) => setForm({ ...form, tanggal: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Jam ke- / Waktu</label>
              <input
                type="text"
                value={form.jam_ke}
                onChange={(e) => setForm({ ...form, jam_ke: e.target.value })}
                placeholder="1–2 / 07:30–09:00"
                className={inputCls}
              />
            </div>
          </div>

          {formHoliday.isHoliday && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-800 dark:text-rose-200">
              <CalendarOff className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              <span>
                Tanggal {formatDateId(form.tanggal)} termasuk hari libur ({formHoliday.reasonText}), sehingga jurnal tidak wajib diisi.
              </span>
            </div>
          )}

          {duplicateWarning && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 px-3.5 py-2.5 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>
                Sudah ada jurnal untuk <strong>{getKelasName(form.kelas_id)}</strong>
                {form.jam_ke ? ` (Jam ke-${form.jam_ke})` : ''} pada tanggal ini dengan materi:{' '}
                <em>{duplicateWarning.materi}</em>. Pastikan bukan entri ganda.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Kelas *</label>
              <select
                required
                value={form.kelas_id}
                onChange={(e) => setForm({ ...form, kelas_id: e.target.value })}
                className={inputCls}
              >
                <option value="">Pilih kelas</option>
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
          </div>

          {matchingPerangkat.length > 0 && (
            <div>
              <label className={labelCls}>Pilih Cepat dari Perangkat Ajar (TP/ATP)</label>
              <select
                value=""
                onChange={(e) => {
                  const chosen = matchingPerangkat.find((p) => p.id === e.target.value);
                  if (!chosen) return;
                  setForm((prev) => ({
                    ...prev,
                    materi: chosen.kode ? `${chosen.kode}: ${chosen.materi}` : chosen.materi,
                    kegiatan: prev.kegiatan || chosen.kegiatan_inti || '',
                  }));
                }}
                className={inputCls}
              >
                <option value="">— Pilih materi / TP tersimpan (opsional) —</option>
                {matchingPerangkat.map((p) => (
                  <option key={p.id} value={p.id}>
                    [{p.jenis}{p.kode ? ` · ${p.kode}` : ''}] {p.materi}
                  </option>
                ))}
              </select>
            </div>
          )}

          {modalAttendance && modalAttendance.total > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-slate-700 dark:text-slate-200 tabular-nums">
                <strong>Absensi ({modalAttendance.sourceLabel}):</strong> H {modalAttendance.h} · S{' '}
                {modalAttendance.s} · I {modalAttendance.i} · A {modalAttendance.a}
                {modalAttendance.absentList.length > 0 && (
                  <span className="text-slate-500 dark:text-slate-400">
                    {' '}
                    ({modalAttendance.absentList.slice(0, 3).join(', ')}
                    {modalAttendance.absentList.length > 3 ? ', ...' : ''})
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={appendAttendanceToNotes}
                className="font-semibold text-[#2563eb] dark:text-sky-400 hover:underline cursor-pointer shrink-0"
              >
                Salin ke Catatan
              </button>
            </div>
          )}

          <div>
            <label className={labelCls}>Materi Pokok *</label>
            <input
              type="text"
              required
              value={form.materi}
              onChange={(e) => setForm({ ...form, materi: e.target.value })}
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>Kegiatan Pembelajaran</label>
            <textarea
              rows={3}
              value={form.kegiatan}
              onChange={(e) => setForm({ ...form, kegiatan: e.target.value })}
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>Catatan / Kendala</label>
            <textarea
              rows={2}
              value={form.catatan}
              onChange={(e) => setForm({ ...form, catatan: e.target.value })}
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>Tindak Lanjut Pertemuan Berikutnya</label>
            <textarea
              rows={2}
              value={form.tindak_lanjut}
              onChange={(e) => setForm({ ...form, tindak_lanjut: e.target.value })}
              className={inputCls}
            />
          </div>

          {/* Bukti Foto Dokumentasi */}
          <div className="space-y-2">
            <label className={labelCls}>Foto Dokumentasi Kegiatan (opsional)</label>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer min-h-[42px]">
                <Camera className="w-4 h-4 text-[#2563eb]" />
                <span>{formPhoto ? 'Ganti Foto' : 'Unggah / Ambil Foto'}</span>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  capture="environment"
                  onChange={handlePickPhoto}
                  className="hidden"
                />
              </label>
              {formPhoto && (
                <div className="flex items-center gap-2">
                  <img
                    src={formPhoto}
                    alt="Pratinjau foto dokumentasi"
                    referrerPolicy="no-referrer"
                    className="w-16 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setFormPhoto('');
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                  >
                    Hapus
                  </button>
                </div>
              )}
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
              Simpan Jurnal
            </button>
          </div>
        </form>
      </Modal>

      {/* Lightbox Foto Dokumentasi */}
      {lightboxSrc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
          onClick={() => setLightboxSrc(null)}
        >
          <div className="relative max-w-2xl w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxSrc(null)}
              className="absolute -top-10 right-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/15 text-white text-xs font-medium cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Tutup</span>
            </button>
            <img
              src={lightboxSrc}
              alt="Dokumentasi kegiatan"
              referrerPolicy="no-referrer"
              className="w-full max-h-[80vh] object-contain rounded-2xl bg-slate-900"
            />
          </div>
        </div>
      )}
    </div>
  );
}

