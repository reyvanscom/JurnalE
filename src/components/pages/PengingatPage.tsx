import { useEffect, useState } from 'react';
import {
  AlarmClock,
  Bell,
  CheckCircle2,
  Play,
  Plus,
  ShieldCheck,
  Smartphone,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  ALARM_SOUND_OPTIONS,
  type AlarmSoundId,
  type Pengingat,
  type ReminderRepeat,
} from '../../types';
import { playAlarmPreview, stopAlarmPreview } from '../../utils/alarmAudio';
import { formatDateId, nowISO, todayISO } from '../../utils/date';
import {
  getNativeAlarmPermissions,
  isNativeAndroidApp,
  requestNativeAlarmPermissions,
  type NativeAlarmPermissionStatus,
} from '../../utils/nativeAlarm';
import { cleanText, generateId } from '../../utils/security';
import { EmptyState, inputCls, labelCls, Modal, SectionHeader } from '../ui/FeedbackOverlays';

export function PengingatPage() {
  const { db, settings, setSetting, saveRecord, deleteRecord, askConfirm, toast, triggerAlarmPreview } =
    useStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [previewingSound, setPreviewingSound] = useState<AlarmSoundId | null>(null);
  const [nativePerms, setNativePerms] = useState<NativeAlarmPermissionStatus | null>(null);
  const [form, setForm] = useState({
    judul: '',
    catatan: '',
    tanggal: todayISO(),
    jam: '08:00',
    pengulangan: 'sekali' as ReminderRepeat,
  });

  const notifStatus =
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported';
  const [perm, setPerm] = useState(notifStatus);

  useEffect(() => {
    let active = true;
    void getNativeAlarmPermissions().then((res) => {
      if (active) setNativePerms(res);
    });
    return () => {
      active = false;
      stopAlarmPreview();
    };
  }, []);

  const requestNotif = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      toast('Browser ini tidak mendukung notifikasi web.', 'info');
      return;
    }
    const result = await Notification.requestPermission();
    setPerm(result);
    toast(
      result === 'granted'
        ? 'Izin notifikasi diaktifkan.'
        : 'Izin notifikasi belum diaktifkan.',
      result === 'granted' ? 'success' : 'info'
    );
  };

  const handleRequestNativePerms = async () => {
    const res = await requestNativeAlarmPermissions();
    setNativePerms(res);
    if (res.postNotifications && res.fullScreenIntent) {
      toast('Izin alarm layar penuh & layar terkunci sudah aktif.');
    } else {
      toast('Aktifkan izin Notifikasi & Tampilan Layar Penuh di pengaturan Android.', 'info');
    }
  };

  const handleTogglePreviewSound = (id: AlarmSoundId) => {
    if (previewingSound === id) {
      stopAlarmPreview();
      setPreviewingSound(null);
      return;
    }
    setPreviewingSound(id);
    playAlarmPreview(id);
    window.setTimeout(() => {
      setPreviewingSound((curr) => (curr === id ? null : curr));
    }, 1950);
  };

  const handleSelectSound = (id: AlarmSoundId) => {
    setSetting('alarm_suara', id);
    handleTogglePreviewSound(id);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleanText(form.judul)) {
      toast('Judul pengingat wajib diisi.', 'error');
      return;
    }
    const ts = nowISO();
    const rec: Pengingat = {
      id: generateId(),
      judul: cleanText(form.judul, 150),
      catatan: cleanText(form.catatan, 500),
      tanggal: form.tanggal,
      jam: form.jam,
      pengulangan: form.pengulangan,
      aktif: true,
      created_at: ts,
      updated_at: ts,
    };
    saveRecord('Pengingat', rec);
    setModalOpen(false);
    setForm({
      judul: '',
      catatan: '',
      tanggal: todayISO(),
      jam: '08:00',
      pengulangan: 'sekali',
    });
  };

  const sorted = [...db.Pengingat].sort((a, b) => {
    if (a.aktif !== b.aktif) return a.aktif ? -1 : 1;
    return `${a.tanggal} ${a.jam}`.localeCompare(`${b.tanggal} ${b.jam}`);
  });

  const isNative = isNativeAndroidApp();

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Catatan & Pengingat"
        subtitle="Atur pengingat harian, alarm layar penuh sesuai tema aplikasi, dan pilihan suara."
        action={
          <>
            <button
              type="button"
              onClick={() => triggerAlarmPreview()}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[44px] cursor-pointer whitespace-nowrap"
            >
              <AlarmClock className="w-4 h-4 accent-text" />
              <span>Uji Alarm Layar Penuh</span>
            </button>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Pengingat</span>
            </button>
          </>
        }
      />

      {/* Pengaturan Alarm Layar Penuh & Pilihan Suara */}
      <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Volume2 className="w-4 h-4 accent-text shrink-0" />
              <span>Tampilan Alarm Layar Penuh & Pilihan Suara</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Saat jadwal mengajar atau pengingat tiba, alarm tampil penuh seperti alarm HP dengan warna tema aktif dan tetap muncul di layar terkunci.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer min-h-[52px]">
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100">
                Alarm layar penuh
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Tampil penuh & muncul di layar kunci HP
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.alarm_fullscreen}
              onChange={(e) => setSetting('alarm_fullscreen', String(e.target.checked))}
              className="w-4 h-4 accent-[var(--accent)] shrink-0"
            />
          </label>

          <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer min-h-[52px]">
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100">
                Getar saat alarm berbunyi
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Aktifkan pola getar berulang di HP
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.alarm_getar}
              onChange={(e) => setSetting('alarm_getar', String(e.target.checked))}
              className="w-4 h-4 accent-[var(--accent)] shrink-0"
            />
          </label>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Pilih Suara Alarm
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {ALARM_SOUND_OPTIONS.map((opt) => {
              const selected = settings.alarm_suara === opt.id;
              const isPlaying = previewingSound === opt.id;
              return (
                <div
                  key={opt.id}
                  className={`flex items-center justify-between gap-2.5 p-3 rounded-xl border transition-colors ${
                    selected
                      ? 'accent-soft-bg accent-border'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectSound(opt.id)}
                    className="flex-1 min-w-0 text-left cursor-pointer py-0.5"
                  >
                    <div
                      className={`text-xs sm:text-sm font-semibold truncate ${
                        selected ? '' : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {opt.name}
                    </div>
                    <div
                      className={`text-[11px] line-clamp-1 ${
                        selected ? 'opacity-85' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {opt.description}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleTogglePreviewSound(opt.id)}
                    className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                    aria-label={isPlaying ? `Hentikan ${opt.name}` : `Putar pratinjau ${opt.name}`}
                    title={isPlaying ? 'Hentikan' : 'Putar suara'}
                  >
                    {isPlaying ? (
                      <Square className="w-3.5 h-3.5 accent-text fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 accent-text" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Izin Pengingat Browser & Layar Terkunci Android */}
      <div className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            {isNative ? (
              <Smartphone className="w-4 h-4 accent-text shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 accent-text shrink-0" />
            )}
            <span>
              {isNative
                ? `Izin Alarm Layar Penuh Android: ${
                    nativePerms?.postNotifications && nativePerms?.fullScreenIntent
                      ? 'Siap tampil di layar terkunci'
                      : 'Perlu konfirmasi izin Android'
                  }`
                : `Izin Notifikasi Browser: ${
                    perm === 'granted'
                      ? 'Aktif'
                      : perm === 'denied'
                        ? 'Diblokir di browser'
                        : perm === 'unsupported'
                          ? 'Tidak didukung'
                          : 'Belum diizinkan'
                  }`}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {isNative
              ? 'Di APK Android JurnalE, alarm memakai AlarmClock sistem & Full-Screen Intent sehingga tetap menyalakan layar dan tampil penuh meski HP sedang terkunci.'
              : 'Saat aplikasi terbuka atau dipasang sebagai PWA, alarm tampil layar penuh otomatis dan tetap muncul begitu layar HP dibuka kembali.'}
          </p>
        </div>

        {isNative ? (
          (!nativePerms?.postNotifications || !nativePerms?.fullScreenIntent) && (
            <button
              type="button"
              onClick={() => void handleRequestNativePerms()}
              className="accent-btn px-4 py-2.5 rounded-xl text-xs font-semibold min-h-[44px] shrink-0 cursor-pointer whitespace-nowrap"
            >
              Izinkan Layar Terkunci
            </button>
          )
        ) : (
          perm === 'default' && (
            <button
              type="button"
              onClick={() => void requestNotif()}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium min-h-[44px] shrink-0 cursor-pointer whitespace-nowrap"
            >
              Aktifkan Notifikasi
            </button>
          )
        )}
      </div>

      {sorted.length === 0 ? (
        <EmptyState
          icon={<Bell className="w-5 h-5" />}
          title="Belum ada pengingat"
          description="Catat pengingat koreksi tugas, rapat guru, atau pengisian jurnal harian."
          actionLabel="Tambah Pengingat"
          onAction={() => setModalOpen(true)}
        />
      ) : (
        <div className="surface-card rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {sorted.map((r) => (
            <div
              key={r.id}
              className="p-4 flex items-start justify-between gap-3"
            >
              <div className={`min-w-0 ${!r.aktif ? 'opacity-55' : ''}`}>
                <div
                  className={`text-sm font-semibold ${
                    !r.aktif ? 'line-through text-slate-500' : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {r.judul}
                </div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatDateId(r.tanggal)} · {r.jam} · {r.pengulangan}
                </div>
                {r.catatan && (
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{r.catatan}</p>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => saveRecord('Pengingat', { ...r, aktif: !r.aktif }, true)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 min-h-[44px] cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{r.aktif ? 'Selesai' : 'Aktifkan'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    askConfirm({
                      title: 'Hapus pengingat?',
                      message: `Pengingat "${r.judul}" akan dihapus.`,
                      confirmLabel: 'Hapus',
                      destructive: true,
                      onConfirm: () => deleteRecord('Pengingat', r.id),
                    })
                  }
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                  aria-label="Hapus pengingat"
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
        title="Tambah Pengingat"
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className={labelCls}>Judul *</label>
            <input
              type="text"
              required
              value={form.judul}
              onChange={(e) => setForm({ ...form, judul: e.target.value })}
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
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
              <label className={labelCls}>Jam</label>
              <input
                type="time"
                value={form.jam}
                onChange={(e) => setForm({ ...form, jam: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className={labelCls}>Pengulangan</label>
              <select
                value={form.pengulangan}
                onChange={(e) =>
                  setForm({ ...form, pengulangan: e.target.value as ReminderRepeat })
                }
                className={inputCls}
              >
                <option value="sekali">Sekali</option>
                <option value="harian">Harian</option>
                <option value="mingguan">Mingguan</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Catatan</label>
            <textarea
              rows={3}
              value={form.catatan}
              onChange={(e) => setForm({ ...form, catatan: e.target.value })}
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
