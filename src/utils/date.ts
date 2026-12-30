const DAY_NAMES_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function nowISO(): string {
  return new Date().toISOString();
}

export function getDayNameId(dateInput?: Date | string): string {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (isNaN(d.getTime())) return 'Senin';
  return DAY_NAMES_ID[d.getDay()];
}

export function formatDateId(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (isNaN(year) || isNaN(month) || isNaN(day) || month < 0 || month > 11) return isoDate;
  return `${day} ${MONTH_NAMES_ID[month]} ${year}`;
}

export function formatDateShortId(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (isNaN(month) || isNaN(day) || month < 0 || month > 11) return isoDate;
  return `${day} ${MONTH_NAMES_ID[month].slice(0, 3)}`;
}

export function formatDateLongWithDay(dateInput?: Date): string {
  const d = dateInput || new Date();
  return `${DAY_NAMES_ID[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES_ID[d.getMonth()]} ${d.getFullYear()}`;
}

export function getGreetingByTime(): string {
  const hour = new Date().getHours();
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 18) return 'Selamat sore';
  return 'Selamat malam';
}

export function isWithinLast7Days(isoDate: string): boolean {
  if (!isoDate) return false;
  const target = new Date(`${isoDate.slice(0, 10)}T00:00:00`).getTime();
  const now = new Date(`${todayISO()}T00:00:00`).getTime();
  const diffDays = (now - target) / (1000 * 60 * 60 * 24);
  return diffDays >= 0 && diffDays < 7;
}

export function isSameMonth(isoDate: string, refYearMonth?: string): boolean {
  if (!isoDate) return false;
  const target = isoDate.slice(0, 7);
  const ref = refYearMonth || todayISO().slice(0, 7);
  return target === ref;
}

export function toMinutes(hhmm: string): number {
  const [h, m] = (hhmm || '00:00').split(':').map(Number);
  return (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m);
}

export function currentMonthRange(): { start: string; end: string } {
  const d = new Date();
  const y = d.getFullYear();
  const m = d.getMonth();
  const start = `${y}-${String(m + 1).padStart(2, '0')}-01`;
  const lastDay = new Date(y, m + 1, 0).getDate();
  const end = `${y}-${String(m + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { start, end };
}
