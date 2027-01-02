import type { AlarmSoundId, ThemeId } from '../types';

let activeCtx: AudioContext | null = null;
let loopTimer: number | null = null;
let vibrateTimer: number | null = null;
let previewTimer: number | null = null;
let wakeLockSentinel: { release: () => Promise<void> } | null = null;
let activeCycleCleanup: (() => void) | null = null;

function ensureAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!activeCtx || activeCtx.state === 'closed') {
    activeCtx = new Ctor();
  }
  if (activeCtx.state === 'suspended') {
    void activeCtx.resume().catch(() => {});
  }
  return activeCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType,
  peakGain: number,
  endFreq?: number
): OscillatorNode {
  const start = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
  }
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(peakGain, start + Math.min(0.025, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
  return osc;
}

function playCycle(soundId: AlarmSoundId): () => void {
  const ctx = ensureAudioContext();
  if (!ctx) return () => {};

  const oscs: OscillatorNode[] = [];

  if (soundId === 'bell') {
    // Bel sekolah klasik: dering ganda dengan harmonik logam cerah
    [0, 0.34, 0.78, 1.12].forEach((t) => {
      oscs.push(playTone(ctx, 880, t, 0.24, 'triangle', 0.28));
      oscs.push(playTone(ctx, 1318.5, t, 0.24, 'sine', 0.16));
    });
  } else if (soundId === 'chime') {
    // Lonceng harmoni C5 -> E5 -> G5 -> C6
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      oscs.push(playTone(ctx, f, idx * 0.2, 0.55, 'sine', 0.26));
      oscs.push(playTone(ctx, f * 2, idx * 0.2, 0.35, 'sine', 0.07));
    });
  } else if (soundId === 'marimba') {
    // Nada ceria ritmis G4-B4-D5-G5-D5-G5
    const notes = [392, 493.88, 587.33, 783.99, 587.33, 783.99];
    notes.forEach((f, idx) => {
      oscs.push(playTone(ctx, f, idx * 0.16, 0.2, 'triangle', 0.3, f * 0.99));
    });
  } else if (soundId === 'digital') {
    // Pulsa alarm digital tegas 4 ketukan cepat
    [0, 0.18, 0.36, 0.54, 0.92, 1.1, 1.28, 1.46].forEach((t, idx) => {
      const f = idx % 2 === 0 ? 1046.5 : 1318.5;
      oscs.push(playTone(ctx, f, t, 0.12, 'square', 0.14));
    });
  } else {
    // Melodi pagi lembut (gentle chord swell F4-A4-C5-E5)
    const notes = [349.23, 440, 523.25, 659.25];
    notes.forEach((f, idx) => {
      oscs.push(playTone(ctx, f, idx * 0.26, 0.85, 'sine', 0.2));
    });
  }

  return () => {
    for (const o of oscs) {
      try {
        o.stop();
        o.disconnect();
      } catch {
        // Abaikan jika sudah berhenti
      }
    }
  };
}

export function playAlarmPreview(soundId: AlarmSoundId): void {
  stopAlarmPreview();
  activeCycleCleanup = playCycle(soundId);
  previewTimer = window.setTimeout(() => {
    activeCycleCleanup?.();
    activeCycleCleanup = null;
    previewTimer = null;
  }, 1900);
}

export function stopAlarmPreview(): void {
  if (previewTimer !== null) {
    window.clearTimeout(previewTimer);
    previewTimer = null;
  }
  if (activeCycleCleanup) {
    activeCycleCleanup();
    activeCycleCleanup = null;
  }
}

export async function acquireAlarmWakeLock(): Promise<void> {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & {
    wakeLock?: {
      request: (type: 'screen') => Promise<{ release: () => Promise<void> }>;
    };
  };
  if (!nav.wakeLock) return;
  try {
    if (!wakeLockSentinel) {
      wakeLockSentinel = await nav.wakeLock.request('screen');
    }
  } catch {
    // WakeLock tidak didukung atau ditolak
  }
}

export async function releaseAlarmWakeLock(): Promise<void> {
  if (!wakeLockSentinel) return;
  try {
    await wakeLockSentinel.release();
  } catch {
    // Abaikan
  } finally {
    wakeLockSentinel = null;
  }
}

export function startAlarmLoop(soundId: AlarmSoundId, vibrate: boolean): void {
  stopAlarmLoop();
  void acquireAlarmWakeLock();

  activeCycleCleanup = playCycle(soundId);
  loopTimer = window.setInterval(() => {
    activeCycleCleanup?.();
    activeCycleCleanup = playCycle(soundId);
  }, 2100);

  if (vibrate && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    const pulse = () => {
      try {
        navigator.vibrate([450, 220, 450, 220, 650]);
      } catch {
        // Abaikan
      }
    };
    pulse();
    vibrateTimer = window.setInterval(pulse, 2400);
  }
}

export function stopAlarmLoop(): void {
  stopAlarmPreview();
  if (loopTimer !== null) {
    window.clearInterval(loopTimer);
    loopTimer = null;
  }
  if (vibrateTimer !== null) {
    window.clearInterval(vibrateTimer);
    vibrateTimer = null;
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(0);
    } catch {
      // Abaikan
    }
  }
  void releaseAlarmWakeLock();
}

export interface AlarmThemePalette {
  bgStyle: string;
  ringColor: string;
  accentHex: string;
  surfaceBg: string;
  surfaceBorder: string;
  primaryBg: string;
  primaryText: string;
  secondaryBg: string;
  secondaryText: string;
  textPrimary: string;
  textMuted: string;
}

export function getAlarmThemePalette(theme: ThemeId, isDark: boolean): AlarmThemePalette {
  const lightMap: Record<ThemeId, AlarmThemePalette> = {
    sky: {
      bgStyle: 'linear-gradient(160deg, #0369a1 0%, #0284c7 48%, #0ea5e9 100%)',
      ringColor: 'rgba(224, 242, 254, 0.28)',
      accentHex: '#0284c7',
      surfaceBg: 'rgba(255, 255, 255, 0.16)',
      surfaceBorder: 'rgba(255, 255, 255, 0.3)',
      primaryBg: '#ffffff',
      primaryText: '#0369a1',
      secondaryBg: 'rgba(255, 255, 255, 0.2)',
      secondaryText: '#ffffff',
      textPrimary: '#ffffff',
      textMuted: 'rgba(240, 249, 255, 0.86)',
    },
    emerald: {
      bgStyle: 'linear-gradient(160deg, #047857 0%, #059669 50%, #10b981 100%)',
      ringColor: 'rgba(209, 250, 229, 0.28)',
      accentHex: '#059669',
      surfaceBg: 'rgba(255, 255, 255, 0.16)',
      surfaceBorder: 'rgba(255, 255, 255, 0.3)',
      primaryBg: '#ffffff',
      primaryText: '#047857',
      secondaryBg: 'rgba(255, 255, 255, 0.2)',
      secondaryText: '#ffffff',
      textPrimary: '#ffffff',
      textMuted: 'rgba(236, 253, 245, 0.86)',
    },
    violet: {
      bgStyle: 'linear-gradient(160deg, #5b21b6 0%, #7c3aed 52%, #8b5cf6 100%)',
      ringColor: 'rgba(237, 233, 254, 0.28)',
      accentHex: '#7c3aed',
      surfaceBg: 'rgba(255, 255, 255, 0.16)',
      surfaceBorder: 'rgba(255, 255, 255, 0.3)',
      primaryBg: '#ffffff',
      primaryText: '#6d28d9',
      secondaryBg: 'rgba(255, 255, 255, 0.2)',
      secondaryText: '#ffffff',
      textPrimary: '#ffffff',
      textMuted: 'rgba(245, 243, 255, 0.86)',
    },
    orange: {
      bgStyle: 'linear-gradient(160deg, #c2410c 0%, #ea580c 52%, #f97316 100%)',
      ringColor: 'rgba(255, 237, 213, 0.3)',
      accentHex: '#ea580c',
      surfaceBg: 'rgba(255, 255, 255, 0.16)',
      surfaceBorder: 'rgba(255, 255, 255, 0.3)',
      primaryBg: '#ffffff',
      primaryText: '#c2410c',
      secondaryBg: 'rgba(255, 255, 255, 0.2)',
      secondaryText: '#ffffff',
      textPrimary: '#ffffff',
      textMuted: 'rgba(255, 247, 237, 0.88)',
    },
    rose: {
      bgStyle: 'linear-gradient(160deg, #be185d 0%, #db2777 52%, #ec4899 100%)',
      ringColor: 'rgba(252, 231, 243, 0.28)',
      accentHex: '#db2777',
      surfaceBg: 'rgba(255, 255, 255, 0.16)',
      surfaceBorder: 'rgba(255, 255, 255, 0.3)',
      primaryBg: '#ffffff',
      primaryText: '#be185d',
      secondaryBg: 'rgba(255, 255, 255, 0.2)',
      secondaryText: '#ffffff',
      textPrimary: '#ffffff',
      textMuted: 'rgba(253, 242, 248, 0.88)',
    },
  };

  const darkMap: Record<ThemeId, AlarmThemePalette> = {
    sky: {
      bgStyle: 'radial-gradient(circle at 50% 24%, rgba(56, 189, 248, 0.26) 0%, #0b1120 62%, #070b16 100%)',
      ringColor: 'rgba(56, 189, 248, 0.32)',
      accentHex: '#38bdf8',
      surfaceBg: 'rgba(17, 24, 39, 0.78)',
      surfaceBorder: 'rgba(56, 189, 248, 0.32)',
      primaryBg: '#38bdf8',
      primaryText: '#0b1120',
      secondaryBg: 'rgba(30, 41, 59, 0.85)',
      secondaryText: '#f1f5f9',
      textPrimary: '#f8fafc',
      textMuted: '#bae6fd',
    },
    emerald: {
      bgStyle: 'radial-gradient(circle at 50% 24%, rgba(52, 211, 153, 0.26) 0%, #0b1120 62%, #070b16 100%)',
      ringColor: 'rgba(52, 211, 153, 0.32)',
      accentHex: '#34d399',
      surfaceBg: 'rgba(17, 24, 39, 0.78)',
      surfaceBorder: 'rgba(52, 211, 153, 0.32)',
      primaryBg: '#34d399',
      primaryText: '#0b1120',
      secondaryBg: 'rgba(30, 41, 59, 0.85)',
      secondaryText: '#f1f5f9',
      textPrimary: '#f8fafc',
      textMuted: '#a7f3d0',
    },
    violet: {
      bgStyle: 'radial-gradient(circle at 50% 24%, rgba(167, 139, 250, 0.28) 0%, #0b1120 62%, #070b16 100%)',
      ringColor: 'rgba(167, 139, 250, 0.34)',
      accentHex: '#a78bfa',
      surfaceBg: 'rgba(17, 24, 39, 0.78)',
      surfaceBorder: 'rgba(167, 139, 250, 0.32)',
      primaryBg: '#a78bfa',
      primaryText: '#0b1120',
      secondaryBg: 'rgba(30, 41, 59, 0.85)',
      secondaryText: '#f1f5f9',
      textPrimary: '#f8fafc',
      textMuted: '#ddd6fe',
    },
    orange: {
      bgStyle: 'radial-gradient(circle at 50% 24%, rgba(251, 146, 60, 0.26) 0%, #0b1120 62%, #070b16 100%)',
      ringColor: 'rgba(251, 146, 60, 0.32)',
      accentHex: '#fb923c',
      surfaceBg: 'rgba(17, 24, 39, 0.78)',
      surfaceBorder: 'rgba(251, 146, 60, 0.32)',
      primaryBg: '#fb923c',
      primaryText: '#0b1120',
      secondaryBg: 'rgba(30, 41, 59, 0.85)',
      secondaryText: '#f1f5f9',
      textPrimary: '#f8fafc',
      textMuted: '#fed7aa',
    },
    rose: {
      bgStyle: 'radial-gradient(circle at 50% 24%, rgba(244, 114, 182, 0.26) 0%, #0b1120 62%, #070b16 100%)',
      ringColor: 'rgba(244, 114, 182, 0.32)',
      accentHex: '#f472b6',
      surfaceBg: 'rgba(17, 24, 39, 0.78)',
      surfaceBorder: 'rgba(244, 114, 182, 0.32)',
      primaryBg: '#f472b6',
      primaryText: '#0b1120',
      secondaryBg: 'rgba(30, 41, 59, 0.85)',
      secondaryText: '#f1f5f9',
      textPrimary: '#f8fafc',
      textMuted: '#fbcfe8',
    },
  };

  return (isDark ? darkMap[theme] : lightMap[theme]) || lightMap.sky;
}
