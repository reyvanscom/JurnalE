import { useState } from 'react';
import { Bell, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { Pengingat, ReminderRepeat } from '../../types';
import { formatDateId, nowISO, todayISO } from '../../utils/date';
import { cleanText, generateId } from '../../utils/security';
import { EmptyState, inputCls, labelCls, Modal, SectionHeader } from '../ui/FeedbackOverlays';

export function PengingatPage() {
  const { db, saveRecord, deleteRecord, askConfirm, toast } = useStore();
  const [modalOpen, setModalOpen] = useState(false);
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

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Catatan & Pengingat"
        subtitle="Buat pengingat sekali, harian, atau mingguan untuk tugas mengajar Anda."
        action={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="accent-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium min-h-[44px] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Pengingat</span>
          </button>
        }
      />

      {/* Izin Pengingat Browser */}
      <div className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            Izin Pengingat Browser:{' '}
            {perm === 'granted'
              ? 'Aktif'
              : perm === 'denied'
                ? 'Diblokir di browser'
                : perm === 'unsupported'
                  ? 'Tidak didukung'
                  : 'Belum diizinkan'}
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Pengingat web memakai Notification API browser dan tidak selalu berbunyi saat
            aplikasi atau browser tertutup total.
          </p>
        </div>
        {perm === 'default' && (
          <button
            type="button"
            onClick={() => void requestNotif()}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium min-h-[42px] shrink-0 cursor-pointer whitespace-nowrap"
          >
            Aktifkan Notifikasi
          </button>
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
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1.5 min-h-[40px] cursor-pointer whitespace-nowrap"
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
                  className="p-2.5 text-slate-400 hover:text-rose-600 cursor-pointer"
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
