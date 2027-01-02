import { useEffect, useState } from 'react';
import {
  AlarmClock,
  BellOff,
  BellRing,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { ALARM_SOUND_OPTIONS, type ActiveAlarmItem } from '../../types';
import { getAlarmThemePalette, stopAlarmLoop } from '../../utils/alarmAudio';
import { BrandLogo } from './BrandLogo';

interface AlarmOverlayProps {
  alarm: ActiveAlarmItem | null;
  onDismiss: () => void;
  onSnooze: (minutes?: number) => void;
  onOpenJurnal?: (alarm: ActiveAlarmItem) => void;
  onOpenAbsensi?: (alarm: ActiveAlarmItem) => void;
  onCompleteReminder?: (alarm: ActiveAlarmItem) => void;
}

export function AlarmOverlay({
  alarm,
  onDismiss,
  onSnooze,
  onOpenJurnal,
  onOpenAbsensi,
  onCompleteReminder,
}: AlarmOverlayProps) {
  const { theme, colorMode, settings } = useStore();
  const [now, setNow] = useState(() => new Date());
  const [isMuted, setIsMuted] = useState(false);

  const isDark =
    colorMode === 'dark' ||
    (colorMode === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const palette = getAlarmThemePalette(theme, isDark);

  useEffect(() => {
    if (!alarm) return;
    setIsMuted(false);
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, [alarm]);

  if (!alarm) return null;

  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const dateText = now.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const soundLabel =
    ALARM_SOUND_OPTIONS.find((s) => s.id === settings.alarm_suara)?.name || 'Bel Sekolah Klasik';

  const handleToggleMute = () => {
    if (!isMuted) {
      stopAlarmLoop();
      setIsMuted(true);
    } else {
      setIsMuted(false);
      // Putar ulang suara alarm bila belum dimatikan
      window.dispatchEvent(new CustomEvent('jurnale-resume-alarm-audio'));
    }
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="jurnale-alarm-title"
      className="fixed inset-0 z-[100] min-h-[100dvh] flex flex-col justify-between px-5 sm:px-8 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] select-none overflow-y-auto"
      style={{
        background: palette.bgStyle,
        color: palette.textPrimary,
      }}
    >
      {/* Zona Atas: Identitas Aplikasi & Kontrol Senyapkan */}
      <header className="w-full max-w-xl mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="shrink-0 shadow-sm">
            <BrandLogo size={36} />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight truncate">JurnalE</div>
            <div className="text-xs truncate" style={{ color: palette.textMuted }}>
              {alarm.kind === 'jadwal'
                ? 'Alarm Jadwal Mengajar'
                : alarm.kind === 'preview'
                  ? 'Pratinjau Alarm Layar Penuh'
                  : 'Alarm Pengingat'}
              <span aria-hidden="true"> · </span>
              <span>{soundLabel}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleToggleMute}
          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-2xl border transition-transform active:scale-95 cursor-pointer shrink-0"
          style={{
            backgroundColor: palette.secondaryBg,
            borderColor: palette.surfaceBorder,
            color: palette.secondaryText,
          }}
          aria-label={isMuted ? 'Nyalakan suara alarm' : 'Senyapkan suara alarm'}
          title={isMuted ? 'Nyalakan suara' : 'Senyapkan suara'}
        >
          {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
      </header>

      {/* Zona Tengah: Ikon Berdenyut, Jam Digital Besar, & Detail Jadwal/Pengingat */}
      <main className="w-full max-w-xl mx-auto flex-1 flex flex-col items-center justify-center text-center py-6 space-y-6">
        <div className="relative flex items-center justify-center w-28 h-28">
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full animate-ping motion-reduce:animate-none opacity-45"
            style={{ backgroundColor: palette.ringColor }}
          />
          <span
            aria-hidden="true"
            className="absolute inset-3 rounded-full"
            style={{
              backgroundColor: palette.surfaceBg,
              border: `1px solid ${palette.surfaceBorder}`,
            }}
          />
          <div
            className="relative w-16 h-16 rounded-full flex items-center justify-center shadow-lg"
            style={{
              backgroundColor: palette.primaryBg,
              color: palette.primaryText,
            }}
          >
            {alarm.kind === 'jadwal' ? (
              <CalendarClock className="w-8 h-8" />
            ) : (
              <BellRing className="w-8 h-8" />
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-6xl sm:text-7xl font-bold tracking-tight tabular-nums leading-none">
            {hh}:{mm}
            <span className="text-2xl sm:text-3xl font-semibold opacity-75 ml-1">{ss}</span>
          </div>
          <p className="text-sm sm:text-base font-medium" style={{ color: palette.textMuted }}>
            {dateText}
          </p>
        </div>

        <section
          className="w-full rounded-3xl p-5 sm:p-6 text-left space-y-2.5 backdrop-blur-md"
          style={{
            backgroundColor: palette.surfaceBg,
            border: `1px solid ${palette.surfaceBorder}`,
          }}
        >
          <div
            className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold"
            style={{ color: palette.textMuted }}
          >
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>{alarm.subtitle}</span>
            </span>
            {alarm.timeLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{alarm.timeLabel}</span>
              </>
            )}
          </div>

          <h1
            id="jurnale-alarm-title"
            className="text-2xl sm:text-3xl font-bold leading-snug break-words"
          >
            {alarm.title}
          </h1>

          {alarm.detail && (
            <p className="text-sm sm:text-base leading-relaxed" style={{ color: palette.textMuted }}>
              {alarm.detail}
            </p>
          )}
        </section>
      </main>

      {/* Zona Bawah (Thumb Zone): Aksi Cepat + Tunda + Matikan Alarm */}
      <footer className="w-full max-w-xl mx-auto space-y-3">
        {alarm.kind === 'jadwal' && (onOpenJurnal || onOpenAbsensi) && (
          <div className="grid grid-cols-2 gap-2.5">
            {onOpenJurnal && (
              <button
                type="button"
                onClick={() => onOpenJurnal(alarm)}
                className="min-h-[48px] px-4 py-2.5 rounded-2xl border text-sm font-semibold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: palette.secondaryBg,
                  borderColor: palette.surfaceBorder,
                  color: palette.secondaryText,
                }}
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>Isi Jurnal</span>
              </button>
            )}
            {onOpenAbsensi && (
              <button
                type="button"
                onClick={() => onOpenAbsensi(alarm)}
                className="min-h-[48px] px-4 py-2.5 rounded-2xl border text-sm font-semibold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: palette.secondaryBg,
                  borderColor: palette.surfaceBorder,
                  color: palette.secondaryText,
                }}
              >
                <ClipboardCheck className="w-4 h-4 shrink-0" />
                <span>Absen Kelas</span>
              </button>
            )}
          </div>
        )}

        {alarm.kind === 'pengingat' && onCompleteReminder && alarm.targetId && (
          <button
            type="button"
            onClick={() => onCompleteReminder(alarm)}
            className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl border text-sm font-semibold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] cursor-pointer"
            style={{
              backgroundColor: palette.secondaryBg,
              borderColor: palette.surfaceBorder,
              color: palette.secondaryText,
            }}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Tandai Pengingat Selesai</span>
          </button>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onSnooze(5)}
            className="min-h-[56px] px-5 py-3 rounded-2xl border text-base font-semibold inline-flex items-center justify-center gap-2.5 transition-transform active:scale-[0.98] cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: palette.secondaryBg,
              borderColor: palette.surfaceBorder,
              color: palette.secondaryText,
            }}
          >
            <AlarmClock className="w-5 h-5 shrink-0" />
            <span>Tunda 5 Menit</span>
          </button>

          <button
            type="button"
            onClick={onDismiss}
            className="min-h-[56px] px-5 py-3 rounded-2xl text-base font-bold inline-flex items-center justify-center gap-2.5 shadow-xl transition-transform active:scale-[0.98] cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: palette.primaryBg,
              color: palette.primaryText,
            }}
          >
            <BellOff className="w-5 h-5 shrink-0" />
            <span>Matikan Alarm</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
