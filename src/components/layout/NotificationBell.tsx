import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BookOpen,
  ClipboardCheck,
  UserCheck,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { PageId } from '../../types';
import { formatDateShortId, getDayNameId, todayISO, toMinutes } from '../../utils/date';

interface NotifItem {
  id: string;
  title: string;
  desc: string;
  target: PageId;
  tone: 'amber' | 'rose' | 'sky';
  icon: React.ComponentType<{ className?: string }>;
}

export function NotificationBell({
  onNavigate,
}: {
  onNavigate: (page: PageId) => void;
}) {
  const { db } = useStore();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const notifications = useMemo<NotifItem[]>(() => {
    const list: NotifItem[] = [];
    const today = todayISO();
    const todayDayName = getDayNameId();

    const todaySchedules = [...db.Jadwal]
      .filter((j) => j.hari === todayDayName)
      .sort((a, b) => toMinutes(a.jam_mulai) - toMinutes(b.jam_mulai));

    const getKelasName = (kelasId: string) =>
      db.Kelas.find((k) => k.id === kelasId)?.nama_kelas || 'Kelas';

    // 1. Absensi hari ini yang belum diisi
    const missingAbsensi = todaySchedules.filter(
      (j) =>
        !db.Absensi.some(
          (a) =>
            a.tanggal === today &&
            a.kelas_id === j.kelas_id &&
            (a.mata_pelajaran === j.mata_pelajaran || a.mata_pelajaran === 'Harian')
        )
    );
    if (missingAbsensi.length > 0) {
      list.push({
        id: 'missing-absensi',
        title: `${missingAbsensi.length} kelas belum diabsen hari ini`,
        desc: missingAbsensi
          .slice(0, 3)
          .map((m) => `${getKelasName(m.kelas_id)} (${m.jam_mulai})`)
          .join(' · '),
        target: 'absensi',
        tone: 'amber',
        icon: ClipboardCheck,
      });
    }

    // 2. Jurnal harian belum lengkap
    if (todaySchedules.length > 0) {
      const filledJurnalCount = db.Jurnal.filter((j) => j.tanggal === today).length;
      if (filledJurnalCount < todaySchedules.length) {
        const sisa = todaySchedules.length - filledJurnalCount;
        list.push({
          id: 'missing-jurnal',
          title: `${sisa} jurnal harian belum diisi`,
          desc: `Terisi ${filledJurnalCount} dari ${todaySchedules.length} jadwal hari ini.`,
          target: 'jurnal',
          tone: 'sky',
          icon: BookOpen,
        });
      }
    }

    // 3. Tindak lanjut Guru Wali belum selesai
    const pendingWali = db.CatatanWali.filter(
      (c) => c.status_tindak_lanjut !== 'Selesai'
    ).length;
    if (pendingWali > 0) {
      list.push({
        id: 'pending-wali',
        title: `${pendingWali} tindak lanjut Guru Wali belum selesai`,
        desc: 'Cek catatan perkembangan siswa binaan Anda.',
        target: 'wali',
        tone: 'rose',
        icon: UserCheck,
      });
    }

    // 4. Pengingat aktif (hari ini diutamakan, maksimal 4)
    const activeReminders = [...db.Pengingat]
      .filter((r) => r.aktif)
      .sort((a, b) => `${a.tanggal} ${a.jam}`.localeCompare(`${b.tanggal} ${b.jam}`))
      .slice(0, 4);

    for (const r of activeReminders) {
      const isToday = r.tanggal === today || r.pengulangan === 'harian';
      list.push({
        id: `rem-${r.id}`,
        title: r.judul,
        desc: `${isToday ? 'Hari ini' : formatDateShortId(r.tanggal)} · ${r.jam}${
          r.pengulangan !== 'sekali' ? ` · ${r.pengulangan}` : ''
        }`,
        target: 'pengingat',
        tone: isToday ? 'amber' : 'sky',
        icon: AlertCircle,
      });
    }

    return list;
  }, [db.Jadwal, db.Absensi, db.Jurnal, db.CatatanWali, db.Pengingat, db.Kelas]);

  const badgeCount = notifications.length;

  return (
    <div ref={wrapRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition-colors"
        aria-label={`Notifikasi dan pengingat (${badgeCount})`}
        aria-expanded={open}
      >
        <Bell className="w-4 h-4" />
        {badgeCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold leading-none inline-flex items-center justify-center tabular-nums">
            {badgeCount > 9 ? '9+' : badgeCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[310px] sm:w-[340px] max-w-[calc(100vw-1.5rem)] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Notifikasi & Pengingat
            </span>
            {badgeCount > 0 && (
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {badgeCount} info
              </span>
            )}
          </div>

          {notifications.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Tidak ada notifikasi penting saat ini. Semua jadwal dan pengingat dalam kondisi aman.
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.map((item) => {
                const Icon = item.icon;
                const iconTone =
                  item.tone === 'rose'
                    ? 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50'
                    : item.tone === 'amber'
                      ? 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50'
                      : 'text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/50';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onNavigate(item.target);
                    }}
                    className="w-full px-4 py-3 flex items-start gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${iconTone}`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                        {item.title}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        {item.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex justify-end">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNavigate('pengingat');
              }}
              className="text-xs font-semibold accent-text hover:underline cursor-pointer"
            >
              Kelola semua pengingat
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
