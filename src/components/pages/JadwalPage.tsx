import { useMemo, useState } from 'react';
import {
  AlarmClock,
  AlertTriangle,
  Bell,
  BellOff,
  BookOpen,
  Clock,
  Copy,
  Edit3,
  Plus,
  Trash2,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { ALARM_SOUND_OPTIONS, DAYS_OF_WEEK, type Jadwal } from '../../types';
import { getDayNameId, nowISO, toMinutes } from '../../utils/date';
import { cleanText, generateId } from '../../utils/security';
import { EmptyState, inputCls, labelCls, Modal, SectionHeader } from '../ui/FeedbackOverlays';

const ALARM_OPTIONS = [0, 5, 10, 15, 30];

export function JadwalPage({
  onQuickJurnal,
}: {
  onQuickJurnal?: (preset: {
    kelasId: string;
    mapel: string;
    jamKe?: string;
  }) => void;
} = {}) {
  const { db, profile, settings, saveRecord, saveMany, deleteRecord, askConfirm, toast, triggerAlarmPreview } =
    useStore();
  const [activeDay, setActiveDay] = useState<string>(() => {
    const today = getDayNameId();
    return DAYS_OF_WEEK.includes(today as (typeof DAYS_OF_WEEK)[number]) ? today : 'Senin';
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const [copyTargetDay, setCopyTargetDay] = useState<string>('Selasa');
  const [editing, setEditing] = useState<Jadwal | null>(null);

  const [form, setForm] = useState({
    hari: activeDay,
    jam_mulai: '07:30',
    jam_selesai: '09:00',
    kelas_id: db.Kelas[0]?.id || '',
    mata_pelajaran: profile?.mata_pelajaran || '',
    ruangan: '',
    alarm_menit_sebelum: 10,
    alarm_aktif: true,
    keterangan: '',
  });

  const daySchedules = [...db.Jadwal]
    .filter((j) => j.hari === activeDay)
    .sort((a, b) => toMinutes(a.jam_mulai) - toMinutes(b.jam_mulai));

  const overlappingDayIds = useMemo(() => {
    const ids = new Set<string>();
    for (let i = 0; i < daySchedules.length; i++) {
      const a = daySchedules[i];
      const aStart = toMinutes(a.jam_mulai);
      const aEnd = toMinutes(a.jam_selesai);
      for (let k = i + 1; k < daySchedules.length; k++) {
        const b = daySchedules[k];
        const bStart = toMinutes(b.jam_mulai);
        const bEnd = toMinutes(b.jam_selesai);
        if (aStart < bEnd && bStart < aEnd) {
          ids.add(a.id);
          ids.add(b.id);
        }
      }
    }
    return ids;
  }, [daySchedules]);

  const conflictingSchedule = useMemo(() => {
    if (!modalOpen) return null;
    const startA = toMinutes(form.jam_mulai);
    const endA = toMinutes(form.jam_selesai);
    if (endA <= startA) return null;
    return (
      db.Jadwal.find((j) => {
        if (j.id === editing?.id || j.hari !== form.hari) return false;
        const startB = toMinutes(j.jam_mulai);
        const endB = toMinutes(j.jam_selesai);
        return startA < endB && startB < endA;
      }) || null
    );
  }, [db.Jadwal, editing?.id, form.hari, form.jam_mulai, form.jam_selesai, modalOpen]);

  const getKelasName = (kelasId: string) =>
    db.Kelas.find((k) => k.id === kelasId)?.nama_kelas || 'Kelas dihapus';

  const openAdd = () => {
    setEditing(null);
    setForm({
      hari: activeDay,
      jam_mulai: '07:30',
      jam_selesai: '09:00',
      kelas_id: db.Kelas[0]?.id || '',
      mata_pelajaran: profile?.mata_pelajaran || '',
      ruangan: '',
      alarm_menit_sebelum: 10,
      alarm_aktif: true,
      keterangan: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item: Jadwal) => {
    setEditing(item);
    setForm({
      hari: item.hari,
      jam_mulai: item.jam_mulai,
      jam_selesai: item.jam_selesai,
      kelas_id: item.kelas_id,
      mata_pelajaran: item.mata_pelajaran,
      ruangan: item.ruangan,
      alarm_menit_sebelum: Number(item.alarm_menit_sebelum) || 0,
      alarm_aktif: Boolean(item.alarm_aktif),
      keterangan: item.keterangan,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.kelas_id) {
      toast('Pilih kelas terlebih dahulu.', 'error');
      return;
    }
    if (!cleanText(form.mata_pelajaran)) {
      toast('Mata pelajaran wajib diisi.', 'error');
      return;
    }
    if (toMinutes(form.jam_selesai) <= toMinutes(form.jam_mulai)) {
      toast('Jam selesai harus setelah jam mulai.', 'error');
      return;
    }
    const ts = nowISO();
    const record: Jadwal = {
      id: editing ? editing.id : generateId(),
      hari: form.hari,
      jam_mulai: form.jam_mulai,
      jam_selesai: form.jam_selesai,
      kelas_id: form.kelas_id,
      mata_pelajaran: cleanText(form.mata_pelajaran, 100),
      ruangan: cleanText(form.ruangan, 50),
      alarm_menit_sebelum: Number(form.alarm_menit_sebelum) || 0,
      alarm_aktif: form.alarm_aktif,
      keterangan: cleanText(form.keterangan, 250),
      created_at: editing ? editing.created_at : ts,
      updated_at: ts,
    };
    saveRecord('Jadwal', record);
    setActiveDay(form.hari);
    setModalOpen(false);
  };

  const toggleAlarm = async (item: Jadwal) => {
    const nextActive = !item.alarm_aktif;
    if (nextActive && typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        await Notification.requestPermission();
      }
    }
    saveRecord('Jadwal', { ...item, alarm_aktif: nextActive }, true);
    toast(nextActive ? 'Pengingat jadwal diaktifkan.' : 'Pengingat jadwal dimatikan.');
  };

  const handleCopyDay = () => {
    if (daySchedules.length === 0) {
      toast('Tidak ada jadwal pada hari ini untuk disalin.', 'info');
      return;
    }
    if (copyTargetDay === activeDay) {
      toast('Pilih hari tujuan yang berbeda.', 'error');
      return;
    }
    const ts = nowISO();
    const clones: Jadwal[] = daySchedules.map((j) => ({
      ...j,
      id: generateId(),
      hari: copyTargetDay,
      created_at: ts,
      updated_at: ts,
    }));
    saveMany('Jadwal', clones, true);
    toast(`${clones.length} jadwal disalin ke hari ${copyTargetDay}.`);
    setCopyOpen(false);
    setActiveDay(copyTargetDay);
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Jadwal Mengajar"
        subtitle="Atur jadwal per hari dan pengingat sebelum jam pelajaran dimulai."
        action={
          <>
            <button
              type="button"
              onClick={() => triggerAlarmPreview()}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px] cursor-pointer whitespace-nowrap"
            >
              <AlarmClock className="w-4 h-4 accent-text" />
              <span>Uji Alarm</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCopyTargetDay(DAYS_OF_WEEK.find((d) => d !== activeDay) || 'Selasa');
                setCopyOpen(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px] cursor-pointer whitespace-nowrap"
            >
              <Copy className="w-4 h-4" />
              <span>Salin hari</span>
            </button>
            <button
              type="button"
              onClick={openAdd}
              className="accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Jadwal</span>
            </button>
          </>
        }
      />

      {/* Tabs Hari Senin–Minggu */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {DAYS_OF_WEEK.map((day) => {
          const count = db.Jadwal.filter((j) => j.hari === day).length;
          const active = activeDay === day;
          return (
            <button
              key={day}
              type="button"
              onClick={() => setActiveDay(day)}
              className={`px-3.5 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap shrink-0 min-h-[44px] transition-colors cursor-pointer ${
                active
                  ? 'accent-btn'
                  : 'surface-card text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {day}
              {count > 0 && <span className="ml-1.5 opacity-75 tabular-nums text-xs">{count}</span>}
            </button>
          );
        })}
      </div>

      {/* Daftar jadwal */}
      {daySchedules.length === 0 ? (
        <EmptyState
          icon={<Clock className="w-5 h-5" />}
          title={`Belum ada jadwal hari ${activeDay}`}
          description="Tambahkan jadwal mengajar untuk memudahkan pengingat dan pengisian absensi harian."
          actionLabel="Tambah Jadwal"
          onAction={openAdd}
        />
      ) : (
        <div className="surface-card rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {daySchedules.map((item) => (
            <div
              key={item.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-4 min-w-0">
                <div className="w-20 shrink-0 text-left tabular-nums">
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {item.jam_mulai}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {item.jam_selesai}
                  </div>
                </div>

                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {getKelasName(item.kelas_id)} — {item.mata_pelajaran}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-1.5 gap-y-0.5">
                    <span>{item.ruangan || 'Ruang belum diisi'}</span>
                    {overlappingDayIds.has(item.id) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          Jam bentrok dengan jadwal lain
                        </span>
                      </>
                    )}
                    {item.alarm_aktif && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Pengingat {item.alarm_menit_sebelum} menit sebelum</span>
                      </>
                    )}
                    {item.keterangan && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{item.keterangan}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-end sm:self-center">
                {onQuickJurnal && (
                  <button
                    type="button"
                    onClick={() =>
                      onQuickJurnal({
                        kelasId: item.kelas_id,
                        mapel: item.mata_pelajaran,
                        jamKe: `${item.jam_mulai}–${item.jam_selesai}`,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-xs font-semibold min-h-[40px] cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Isi Jurnal</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void toggleAlarm(item)}
                  className={`min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border cursor-pointer ${
                    item.alarm_aktif
                      ? 'accent-soft-bg accent-border'
                      : 'border-slate-200 dark:border-slate-700 text-slate-400'
                  }`}
                  title={item.alarm_aktif ? 'Matikan pengingat' : 'Aktifkan pengingat'}
                  aria-label={item.alarm_aktif ? 'Matikan pengingat' : 'Aktifkan pengingat'}
                >
                  {item.alarm_aktif ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Edit jadwal"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    askConfirm({
                      title: 'Hapus jadwal ini?',
                      message: `Jadwal ${getKelasName(item.kelas_id)} (${item.jam_mulai}–${item.jam_selesai}) akan dihapus.`,
                      confirmLabel: 'Hapus',
                      destructive: true,
                      onConfirm: () => deleteRecord('Jadwal', item.id),
                    })
                  }
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                  aria-label="Hapus jadwal"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Catatan alarm layar penuh & pilihan suara */}
      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
        Alarm aktif akan muncul layar penuh sesuai warna tema dengan suara{' '}
        <strong className="text-slate-700 dark:text-slate-200">
          {ALARM_SOUND_OPTIONS.find((s) => s.id === settings.alarm_suara)?.name || 'Bel Sekolah Klasik'}
        </strong>
        . Anda dapat mengganti pilihan suara atau menguji tampilan alarm di menu{' '}
        <strong>Catatan & Pengingat</strong>. Di APK Android, alarm juga tetap menyala di layar terkunci.
      </p>

      {/* Modal Tambah/Edit */}
      <Modal
        open={modalOpen}
        title={editing ? 'Edit Jadwal Mengajar' : 'Tambah Jadwal Mengajar'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Hari</label>
              <select
                value={form.hari}
                onChange={(e) => setForm({ ...form, hari: e.target.value })}
                className={inputCls}
              >
                {DAYS_OF_WEEK.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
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
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Jam Mulai *</label>
              <input
                type="time"
                required
                value={form.jam_mulai}
                onChange={(e) => setForm({ ...form, jam_mulai: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Jam Selesai *</label>
              <input
                type="time"
                required
                value={form.jam_selesai}
                onChange={(e) => setForm({ ...form, jam_selesai: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>

          {conflictingSchedule && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/30 px-3.5 py-2.5 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>
                Jadwal bentrok di hari {form.hari} dengan{' '}
                <strong>
                  {getKelasName(conflictingSchedule.kelas_id)} — {conflictingSchedule.mata_pelajaran}
                </strong>{' '}
                ({conflictingSchedule.jam_mulai}–{conflictingSchedule.jam_selesai}).
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Mata Pelajaran *</label>
              <input
                type="text"
                required
                value={form.mata_pelajaran}
                onChange={(e) => setForm({ ...form, mata_pelajaran: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Ruangan</label>
              <input
                type="text"
                value={form.ruangan}
                onChange={(e) => setForm({ ...form, ruangan: e.target.value })}
                placeholder="R. 7A / Lab IPA"
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200 min-h-[44px] cursor-pointer">
              <input
                type="checkbox"
                checked={form.alarm_aktif}
                onChange={(e) => setForm({ ...form, alarm_aktif: e.target.checked })}
                className="w-4 h-4 accent-[var(--accent)]"
              />
              <span>Aktifkan alarm pengingat layar penuh</span>
            </label>
            <div>
              <label className={labelCls}>Ingatkan sebelum</label>
              <select
                value={form.alarm_menit_sebelum}
                onChange={(e) =>
                  setForm({ ...form, alarm_menit_sebelum: Number(e.target.value) })
                }
                className={inputCls}
                disabled={!form.alarm_aktif}
              >
                {ALARM_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m === 0 ? 'Saat jam mulai' : `${m} menit sebelumnya`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={labelCls}>Keterangan</label>
            <input
              type="text"
              value={form.keterangan}
              onChange={(e) => setForm({ ...form, keterangan: e.target.value })}
              placeholder="Catatan tambahan (opsional)"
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
              Simpan Jadwal
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Salin Hari */}
      <Modal
        open={copyOpen}
        title={`Salin Jadwal Hari ${activeDay}`}
        subtitle={`${daySchedules.length} jadwal akan disalin ke hari tujuan.`}
        onClose={() => setCopyOpen(false)}
        maxWidth="max-w-sm"
      >
        <div className="space-y-4">
          <div>
            <label className={labelCls}>Hari Tujuan</label>
            <select
              value={copyTargetDay}
              onChange={(e) => setCopyTargetDay(e.target.value)}
              className={inputCls}
            >
              {DAYS_OF_WEEK.filter((d) => d !== activeDay).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCopyOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium min-h-[44px] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleCopyDay}
              className="accent-btn px-5 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer"
            >
              Salin Sekarang
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
