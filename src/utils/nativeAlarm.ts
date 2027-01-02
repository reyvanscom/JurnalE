import type { ActiveAlarmItem, AlarmSoundId, Jadwal, Kelas, Pengingat } from '../types';

export interface NativeAlarmSchedulePayload {
  id: string;
  reqCode: number;
  kind: 'jadwal' | 'pengingat';
  title: string;
  subtitle: string;
  timeLabel: string;
  detail: string;
  kelasId: string;
  mapel: string;
  targetId: string;
  triggerAt: number;
  repeatDays: number; // 0 = sekali, 1 = harian, 7 = mingguan
}

export interface NativeAlarmPermissionStatus {
  isNative: boolean;
  hasCustomAlarmPlugin: boolean;
  postNotifications: boolean;
  fullScreenIntent: boolean;
}

interface JurnaleAlarmPluginInterface {
  scheduleAlarms?: (opts: {
    alarms: NativeAlarmSchedulePayload[];
    soundId: AlarmSoundId;
    fullScreenEnabled: boolean;
    vibrateEnabled: boolean;
  }) => Promise<void>;
  scheduleSnooze?: (opts: {
    alarm: NativeAlarmSchedulePayload;
    minutes: number;
    soundId: AlarmSoundId;
    fullScreenEnabled: boolean;
    vibrateEnabled: boolean;
  }) => Promise<void>;
  stopActiveAlarm?: () => Promise<void>;
  consumeLaunchAlarm?: () => Promise<{ alarm?: Partial<ActiveAlarmItem> | null }>;
  getAlarmPermissionStatus?: () => Promise<{
    postNotifications?: boolean;
    fullScreenIntent?: boolean;
  }>;
  requestAlarmPermissions?: () => Promise<{
    postNotifications?: boolean;
    fullScreenIntent?: boolean;
  }>;
  dismissKeyguard?: () => Promise<void>;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      JurnaleAlarm?: JurnaleAlarmPluginInterface;
      LocalNotifications?: {
        requestPermissions?: () => Promise<{ display?: string }>;
        getPending?: () => Promise<{ notifications: { id: number }[] }>;
        cancel?: (opts: { notifications: { id: number }[] }) => Promise<void>;
        schedule?: (opts: { notifications: unknown[] }) => Promise<void>;
        createChannel?: (opts: {
          id: string;
          name: string;
          description?: string;
          importance: number;
          sound?: string;
          vibration?: boolean;
          visibility?: number;
        }) => Promise<void>;
      };
    };
  };
}

function getCap(): CapacitorWindow['Capacitor'] | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as CapacitorWindow).Capacitor;
}

export function isNativeAndroidApp(): boolean {
  return Boolean(getCap()?.isNativePlatform?.());
}

export function hasNativeAlarmPlugin(): boolean {
  return Boolean(getCap()?.Plugins?.JurnaleAlarm?.scheduleAlarms);
}

const DAY_INDEX_JS: Record<string, number> = {
  Minggu: 0,
  Senin: 1,
  Selasa: 2,
  Rabu: 3,
  Kamis: 4,
  Jumat: 5,
  Sabtu: 6,
};

const DAY_INDEX_CAP: Record<string, number> = {
  Minggu: 1,
  Senin: 2,
  Selasa: 3,
  Rabu: 4,
  Kamis: 5,
  Jumat: 6,
  Sabtu: 7,
};

function computeNextWeeklyTrigger(dayName: string, totalMinutesFromMidnight: number): number {
  const now = new Date();
  const targetDow = DAY_INDEX_JS[dayName] ?? 1;
  const currentDow = now.getDay();
  let diffDays = targetDow - currentDow;
  if (diffDays < 0) diffDays += 7;

  const candidate = new Date(now);
  candidate.setDate(now.getDate() + diffDays);
  candidate.setHours(Math.floor(totalMinutesFromMidnight / 60), totalMinutesFromMidnight % 60, 0, 0);

  if (candidate.getTime() <= now.getTime()) {
    candidate.setDate(candidate.getDate() + 7);
  }
  return candidate.getTime();
}

export function buildUpcomingNativeAlarms(
  jadwalList: Jadwal[],
  kelasList: Kelas[],
  pengingatList: Pengingat[]
): NativeAlarmSchedulePayload[] {
  const items: NativeAlarmSchedulePayload[] = [];
  let reqCode = 6001;
  const nowMs = Date.now();

  for (const rem of pengingatList) {
    if (!rem.aktif || !rem.jam) continue;
    const [hh, mm] = rem.jam.split(':').map(Number);
    const hour = Number.isFinite(hh) ? hh : 8;
    const minute = Number.isFinite(mm) ? mm : 0;

    let triggerAt = 0;
    let repeatDays = 0;

    if (rem.pengulangan === 'harian') {
      repeatDays = 1;
      const d = new Date();
      d.setHours(hour, minute, 0, 0);
      if (d.getTime() <= nowMs) d.setDate(d.getDate() + 1);
      triggerAt = d.getTime();
    } else if (rem.pengulangan === 'mingguan' && rem.tanggal) {
      repeatDays = 7;
      const base = new Date(`${rem.tanggal}T${rem.jam}:00`);
      const targetDow = Number.isNaN(base.getTime()) ? new Date().getDay() : base.getDay();
      const d = new Date();
      let diff = targetDow - d.getDay();
      if (diff < 0) diff += 7;
      d.setDate(d.getDate() + diff);
      d.setHours(hour, minute, 0, 0);
      if (d.getTime() <= nowMs) d.setDate(d.getDate() + 7);
      triggerAt = d.getTime();
    } else if (rem.tanggal) {
      const at = new Date(`${rem.tanggal}T${rem.jam}:00`);
      if (!Number.isNaN(at.getTime()) && at.getTime() > nowMs) {
        triggerAt = at.getTime();
      }
    }

    if (triggerAt > nowMs) {
      items.push({
        id: `rem-${rem.id}`,
        reqCode: reqCode++,
        kind: 'pengingat',
        title: rem.judul,
        subtitle:
          rem.pengulangan === 'harian'
            ? 'Pengingat Harian'
            : rem.pengulangan === 'mingguan'
              ? 'Pengingat Mingguan'
              : 'Pengingat Jadwal',
        timeLabel: rem.jam,
        detail: rem.catatan || 'Waktunya melaksanakan agenda pengingat Anda.',
        kelasId: '',
        mapel: '',
        targetId: rem.id,
        triggerAt,
        repeatDays,
      });
    }
  }

  for (const j of jadwalList) {
    if (!j.alarm_aktif || !j.jam_mulai) continue;
    const [jh, jm] = j.jam_mulai.split(':').map(Number);
    const beforeMin = Number(j.alarm_menit_sebelum) || 0;
    let totalMin = (jh || 0) * 60 + (jm || 0) - beforeMin;
    let targetDay = j.hari;
    if (totalMin < 0) {
      totalMin += 24 * 60;
      const idx = ((DAY_INDEX_JS[j.hari] ?? 1) + 6) % 7;
      targetDay =
        Object.keys(DAY_INDEX_JS).find((k) => DAY_INDEX_JS[k] === idx) || j.hari;
    }
    const kelasName = kelasList.find((k) => k.id === j.kelas_id)?.nama_kelas || 'Kelas';
    const triggerAt = computeNextWeeklyTrigger(targetDay, totalMin);
    const timeText = `${j.jam_mulai}${j.jam_selesai ? ` – ${j.jam_selesai}` : ''}`;
    const leadInfo =
      beforeMin > 0 ? `${beforeMin} menit lagi · Mulai ${j.jam_mulai}` : `Mulai pukul ${j.jam_mulai}`;

    items.push({
      id: `jad-${j.id}`,
      reqCode: reqCode++,
      kind: 'jadwal',
      title: `${j.mata_pelajaran} — ${kelasName}`,
      subtitle: `Jadwal Mengajar Hari ${j.hari}`,
      timeLabel: timeText,
      detail: `${leadInfo}${j.ruangan ? ` · ${j.ruangan}` : ''}`,
      kelasId: j.kelas_id,
      mapel: j.mata_pelajaran,
      targetId: j.id,
      triggerAt,
      repeatDays: 7,
    });
  }

  return items.slice(0, 60);
}

export async function syncNativeAlarms(
  jadwalList: Jadwal[],
  kelasList: Kelas[],
  pengingatList: Pengingat[],
  options: {
    soundId: AlarmSoundId;
    fullScreenEnabled: boolean;
    vibrateEnabled: boolean;
  }
): Promise<void> {
  const cap = getCap();
  if (!cap?.isNativePlatform?.()) return;

  const alarms = buildUpcomingNativeAlarms(jadwalList, kelasList, pengingatList);
  const customPlugin = cap.Plugins?.JurnaleAlarm;

  if (customPlugin?.scheduleAlarms) {
    try {
      await customPlugin.scheduleAlarms({
        alarms,
        soundId: options.soundId,
        fullScreenEnabled: options.fullScreenEnabled,
        vibrateEnabled: options.vibrateEnabled,
      });
      return;
    } catch {
      // Lanjut fallback LocalNotifications jika ada kendala
    }
  }

  const localNotif = cap.Plugins?.LocalNotifications;
  if (!localNotif?.schedule) return;
  try {
    const perm = await localNotif.requestPermissions?.();
    if (perm && perm.display && perm.display !== 'granted') return;
    const channelId = `jurnale_alarm_${options.soundId}`;
    await localNotif.createChannel?.({
      id: channelId,
      name: 'Alarm Mengajar & Pengingat',
      description: 'Notifikasi alarm jadwal mengajar JurnalE',
      importance: 5,
      sound: `alarm_${options.soundId}.wav`,
      vibration: options.vibrateEnabled,
      visibility: 1,
    });

    const pending = await localNotif.getPending?.();
    if (pending?.notifications?.length && localNotif.cancel) {
      await localNotif.cancel({ notifications: pending.notifications });
    }

    const notifications: unknown[] = [];
    let nid = 1001;
    for (const rem of pengingatList) {
      if (!rem.aktif || !rem.jam) continue;
      const [hh, mm] = rem.jam.split(':').map(Number);
      if (rem.pengulangan === 'harian') {
        notifications.push({
          id: nid++,
          channelId,
          title: rem.judul,
          body: rem.catatan || 'Pengingat JurnalE',
          schedule: { on: { hour: hh || 8, minute: mm || 0 }, repeats: true, allowWhileIdle: true },
        });
      } else if (rem.tanggal) {
        const at = new Date(`${rem.tanggal}T${rem.jam}:00`);
        if (at.getTime() > Date.now()) {
          notifications.push({
            id: nid++,
            channelId,
            title: rem.judul,
            body: rem.catatan || 'Pengingat JurnalE',
            schedule: { at, allowWhileIdle: true },
          });
        }
      }
    }

    for (const j of jadwalList) {
      if (!j.alarm_aktif || !j.jam_mulai) continue;
      const [jh, jm] = j.jam_mulai.split(':').map(Number);
      let totalMin = (jh || 0) * 60 + (jm || 0) - (Number(j.alarm_menit_sebelum) || 0);
      if (totalMin < 0) totalMin += 24 * 60;
      const kelas = kelasList.find((k) => k.id === j.kelas_id)?.nama_kelas || '';
      notifications.push({
        id: nid++,
        channelId,
        title: `Mengajar ${j.mata_pelajaran} ${kelas}`,
        body: `Mulai pukul ${j.jam_mulai}${j.ruangan ? ` · ${j.ruangan}` : ''}`,
        schedule: {
          on: {
            weekday: DAY_INDEX_CAP[j.hari] || 2,
            hour: Math.floor(totalMin / 60),
            minute: totalMin % 60,
          },
          repeats: true,
          allowWhileIdle: true,
        },
      });
    }

    if (notifications.length > 0) {
      await localNotif.schedule({ notifications: notifications.slice(0, 60) });
    }
  } catch {
    // Abaikan jika plugin belum tersedia
  }
}

export async function scheduleNativeSnooze(
  alarm: ActiveAlarmItem,
  minutes: number,
  options: {
    soundId: AlarmSoundId;
    fullScreenEnabled: boolean;
    vibrateEnabled: boolean;
  }
): Promise<void> {
  const customPlugin = getCap()?.Plugins?.JurnaleAlarm;
  if (!customPlugin?.scheduleSnooze) return;
  try {
    await customPlugin.scheduleSnooze({
      alarm: {
        id: alarm.id,
        reqCode: 6990,
        kind: alarm.kind === 'jadwal' ? 'jadwal' : 'pengingat',
        title: alarm.title,
        subtitle: `${alarm.subtitle} (Tunda ${minutes} menit)`,
        timeLabel: alarm.timeLabel,
        detail: alarm.detail || '',
        kelasId: alarm.kelasId || '',
        mapel: alarm.mapel || '',
        targetId: alarm.targetId || '',
        triggerAt: Date.now() + minutes * 60_000,
        repeatDays: 0,
      },
      minutes,
      soundId: options.soundId,
      fullScreenEnabled: options.fullScreenEnabled,
      vibrateEnabled: options.vibrateEnabled,
    });
  } catch {
    // Abaikan
  }
}

export async function stopNativeAlarm(): Promise<void> {
  const customPlugin = getCap()?.Plugins?.JurnaleAlarm;
  if (!customPlugin?.stopActiveAlarm) return;
  try {
    await customPlugin.stopActiveAlarm();
  } catch {
    // Abaikan
  }
}

export async function dismissNativeKeyguard(): Promise<void> {
  const customPlugin = getCap()?.Plugins?.JurnaleAlarm;
  if (!customPlugin?.dismissKeyguard) return;
  try {
    await customPlugin.dismissKeyguard();
  } catch {
    // Abaikan
  }
}

export async function consumePendingNativeAlarm(): Promise<ActiveAlarmItem | null> {
  const customPlugin = getCap()?.Plugins?.JurnaleAlarm;
  if (!customPlugin?.consumeLaunchAlarm) return null;
  try {
    const res = await customPlugin.consumeLaunchAlarm();
    const raw = res?.alarm;
    if (!raw || !raw.title) return null;
    return {
      id: raw.id || `native-${Date.now()}`,
      kind: raw.kind === 'jadwal' ? 'jadwal' : 'pengingat',
      title: raw.title,
      subtitle: raw.subtitle || 'Pengingat JurnalE',
      timeLabel: raw.timeLabel || '',
      detail: raw.detail || '',
      kelasId: raw.kelasId || undefined,
      mapel: raw.mapel || undefined,
      targetId: raw.targetId || undefined,
      triggeredAt: Number(raw.triggeredAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

export async function getNativeAlarmPermissions(): Promise<NativeAlarmPermissionStatus> {
  const isNative = isNativeAndroidApp();
  const customPlugin = getCap()?.Plugins?.JurnaleAlarm;
  if (!isNative) {
    return {
      isNative: false,
      hasCustomAlarmPlugin: false,
      postNotifications:
        typeof Notification !== 'undefined' && Notification.permission === 'granted',
      fullScreenIntent: false,
    };
  }
  if (!customPlugin?.getAlarmPermissionStatus) {
    return {
      isNative: true,
      hasCustomAlarmPlugin: false,
      postNotifications: true,
      fullScreenIntent: false,
    };
  }
  try {
    const res = await customPlugin.getAlarmPermissionStatus();
    return {
      isNative: true,
      hasCustomAlarmPlugin: true,
      postNotifications: Boolean(res?.postNotifications),
      fullScreenIntent: Boolean(res?.fullScreenIntent),
    };
  } catch {
    return {
      isNative: true,
      hasCustomAlarmPlugin: true,
      postNotifications: false,
      fullScreenIntent: false,
    };
  }
}

export async function requestNativeAlarmPermissions(): Promise<NativeAlarmPermissionStatus> {
  const customPlugin = getCap()?.Plugins?.JurnaleAlarm;
  if (!customPlugin?.requestAlarmPermissions) {
    return getNativeAlarmPermissions();
  }
  try {
    const res = await customPlugin.requestAlarmPermissions();
    return {
      isNative: true,
      hasCustomAlarmPlugin: true,
      postNotifications: Boolean(res?.postNotifications),
      fullScreenIntent: Boolean(res?.fullScreenIntent),
    };
  } catch {
    return getNativeAlarmPermissions();
  }
}
