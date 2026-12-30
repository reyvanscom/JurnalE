export interface CalendarSpecialDay {
  date: string; // YYYY-MM-DD atau MM-DD
  label: string;
  kind: 'libur' | 'cuti' | 'pendidikan';
}

/**
 * Daftar Hari Libur Nasional & Cuti Bersama Indonesia (SKB 3 Menteri 2026 & 2027).
 * Tanggal keagamaan Islam/Imlek/Nyepi/Waisak mengikuti SKB & tetap merujuk keputusan resmi pemerintah.
 */
export const NATIONAL_HOLIDAYS: CalendarSpecialDay[] = [
  // === 2026: Libur Nasional ===
  { date: '2026-01-01', label: 'Tahun Baru 2026 Masehi', kind: 'libur' },
  { date: '2026-01-16', label: 'Isra Mikraj Nabi Muhammad SAW', kind: 'libur' },
  { date: '2026-02-17', label: 'Tahun Baru Imlek 2577 Kongzili', kind: 'libur' },
  { date: '2026-03-19', label: 'Hari Suci Nyepi (Saka 1948)', kind: 'libur' },
  { date: '2026-03-21', label: 'Hari Raya Idulfitri 1447 H', kind: 'libur' },
  { date: '2026-03-22', label: 'Hari Raya Idulfitri 1447 H', kind: 'libur' },
  { date: '2026-04-03', label: 'Wafat Yesus Kristus (Jumat Agung)', kind: 'libur' },
  { date: '2026-04-05', label: 'Kebangkitan Yesus Kristus (Paskah)', kind: 'libur' },
  { date: '2026-05-01', label: 'Hari Buruh Internasional', kind: 'libur' },
  { date: '2026-05-14', label: 'Kenaikan Yesus Kristus', kind: 'libur' },
  { date: '2026-05-27', label: 'Hari Raya Iduladha 1447 H', kind: 'libur' },
  { date: '2026-05-31', label: 'Hari Raya Waisak 2570 BE', kind: 'libur' },
  { date: '2026-06-01', label: 'Hari Lahir Pancasila', kind: 'libur' },
  { date: '2026-06-16', label: 'Tahun Baru Islam 1448 H', kind: 'libur' },
  { date: '2026-08-17', label: 'Hari Proklamasi Kemerdekaan RI', kind: 'libur' },
  { date: '2026-08-25', label: 'Maulid Nabi Muhammad SAW', kind: 'libur' },
  { date: '2026-12-25', label: 'Hari Raya Natal', kind: 'libur' },
  // === 2026: Cuti Bersama ===
  { date: '2026-02-16', label: 'Cuti Bersama Imlek', kind: 'cuti' },
  { date: '2026-03-18', label: 'Cuti Bersama Nyepi', kind: 'cuti' },
  { date: '2026-03-20', label: 'Cuti Bersama Idulfitri', kind: 'cuti' },
  { date: '2026-03-23', label: 'Cuti Bersama Idulfitri', kind: 'cuti' },
  { date: '2026-03-24', label: 'Cuti Bersama Idulfitri', kind: 'cuti' },
  { date: '2026-05-15', label: 'Cuti Bersama Kenaikan Yesus Kristus', kind: 'cuti' },
  { date: '2026-05-28', label: 'Cuti Bersama Iduladha', kind: 'cuti' },
  { date: '2026-12-24', label: 'Cuti Bersama Natal', kind: 'cuti' },

  // === 2027: Libur Nasional ===
  { date: '2027-01-01', label: 'Tahun Baru 2027 Masehi', kind: 'libur' },
  { date: '2027-01-05', label: 'Isra Mikraj Nabi Muhammad SAW 1448 H', kind: 'libur' },
  { date: '2027-02-06', label: 'Tahun Baru Imlek 2578 Kongzili', kind: 'libur' },
  { date: '2027-03-08', label: 'Hari Suci Nyepi (Saka 1949)', kind: 'libur' },
  { date: '2027-03-10', label: 'Hari Raya Idulfitri 1448 H', kind: 'libur' },
  { date: '2027-03-11', label: 'Hari Raya Idulfitri 1448 H', kind: 'libur' },
  { date: '2027-03-26', label: 'Wafat Yesus Kristus (Jumat Agung)', kind: 'libur' },
  { date: '2027-03-28', label: 'Kebangkitan Yesus Kristus (Paskah)', kind: 'libur' },
  { date: '2027-05-01', label: 'Hari Buruh Internasional', kind: 'libur' },
  { date: '2027-05-06', label: 'Kenaikan Yesus Kristus', kind: 'libur' },
  { date: '2027-05-17', label: 'Hari Raya Iduladha 1448 H', kind: 'libur' },
  { date: '2027-05-20', label: 'Hari Raya Waisak 2571 BE', kind: 'libur' },
  { date: '2027-06-01', label: 'Hari Lahir Pancasila', kind: 'libur' },
  { date: '2027-06-06', label: 'Tahun Baru Islam 1449 H', kind: 'libur' },
  { date: '2027-08-15', label: 'Maulid Nabi Muhammad SAW 1449 H', kind: 'libur' },
  { date: '2027-08-17', label: 'Hari Proklamasi Kemerdekaan RI', kind: 'libur' },
  { date: '2027-12-25', label: 'Hari Raya Natal', kind: 'libur' },
  // === 2027: Cuti Bersama ===
  { date: '2027-02-05', label: 'Cuti Bersama Imlek', kind: 'cuti' },
  { date: '2027-03-09', label: 'Cuti Bersama Idulfitri', kind: 'cuti' },
  { date: '2027-03-12', label: 'Cuti Bersama Idulfitri', kind: 'cuti' },
  { date: '2027-03-15', label: 'Cuti Bersama Idulfitri', kind: 'cuti' },
  { date: '2027-05-18', label: 'Cuti Bersama Iduladha', kind: 'cuti' },
  { date: '2027-05-19', label: 'Cuti Bersama Waisak', kind: 'cuti' },
  { date: '2027-12-24', label: 'Cuti Bersama Natal', kind: 'cuti' },
];

/** Hari-hari khusus peringatan tahunan terkait pendidikan & sekolah di Indonesia (MM-DD) */
export const EDUCATION_DAYS: CalendarSpecialDay[] = [
  { date: '01-24', label: 'Hari Pendidikan Internasional', kind: 'pendidikan' },
  { date: '01-25', label: 'Hari Gizi Nasional', kind: 'pendidikan' },
  { date: '02-21', label: 'Hari Bahasa Ibu Internasional', kind: 'pendidikan' },
  { date: '02-22', label: 'Hari Kepanduan Sedunia', kind: 'pendidikan' },
  { date: '03-09', label: 'Hari Musik Nasional', kind: 'pendidikan' },
  { date: '04-21', label: 'Hari Kartini', kind: 'pendidikan' },
  { date: '04-22', label: 'Hari Bumi', kind: 'pendidikan' },
  { date: '04-23', label: 'Hari Buku Sedunia', kind: 'pendidikan' },
  { date: '05-02', label: 'Hari Pendidikan Nasional (Hardiknas)', kind: 'pendidikan' },
  { date: '05-17', label: 'Hari Buku Nasional', kind: 'pendidikan' },
  { date: '05-20', label: 'Hari Kebangkitan Nasional', kind: 'pendidikan' },
  { date: '06-05', label: 'Hari Lingkungan Hidup Sedunia', kind: 'pendidikan' },
  { date: '07-23', label: 'Hari Anak Nasional', kind: 'pendidikan' },
  { date: '08-14', label: 'Hari Pramuka', kind: 'pendidikan' },
  { date: '09-08', label: 'Hari Aksara Internasional', kind: 'pendidikan' },
  { date: '09-14', label: 'Hari Kunjung Perpustakaan', kind: 'pendidikan' },
  { date: '10-01', label: 'Hari Kesaktian Pancasila', kind: 'pendidikan' },
  { date: '10-02', label: 'Hari Batik Nasional', kind: 'pendidikan' },
  { date: '10-05', label: 'Hari Guru Sedunia', kind: 'pendidikan' },
  { date: '10-22', label: 'Hari Santri Nasional', kind: 'pendidikan' },
  { date: '10-28', label: 'Hari Sumpah Pemuda', kind: 'pendidikan' },
  { date: '11-10', label: 'Hari Pahlawan', kind: 'pendidikan' },
  { date: '11-20', label: 'Hari Anak Sedunia', kind: 'pendidikan' },
  { date: '11-25', label: 'Hari Guru Nasional (PGRI)', kind: 'pendidikan' },
  { date: '12-09', label: 'Hari Anti Korupsi Sedunia', kind: 'pendidikan' },
  { date: '12-19', label: 'Hari Bela Negara', kind: 'pendidikan' },
  { date: '12-22', label: 'Hari Ibu', kind: 'pendidikan' },
];

export interface CustomCalendarDay extends CalendarSpecialDay {
  id: string;
  endDate?: string; // YYYY-MM-DD atau MM-DD (opsional untuk rentang tanggal)
}

export function parseCustomCalendarDays(
  pengaturan: { kunci: string; nilai: string }[]
): CustomCalendarDay[] {
  const found = pengaturan.find((p) => p.kunci === 'kal_libur_kustom');
  if (!found?.nilai) return [];
  try {
    const parsed = JSON.parse(found.nilai) as CustomCalendarDay[];
    return Array.isArray(parsed)
      ? parsed.filter((c) => c && typeof c.date === 'string' && typeof c.label === 'string')
      : [];
  } catch {
    return [];
  }
}

function matchesCalendarDay(day: CustomCalendarDay | CalendarSpecialDay, isoDate: string): boolean {
  const mmdd = isoDate.slice(5, 10);
  const endDate = 'endDate' in day ? day.endDate : undefined;

  if (!endDate || endDate === day.date) {
    return day.date === isoDate || (day.date.length === 5 && day.date === mmdd);
  }

  // Rentang tahunan berulang (MM-DD s.d. MM-DD)
  if (day.date.length === 5 && endDate.length === 5) {
    if (day.date <= endDate) {
      return mmdd >= day.date && mmdd <= endDate;
    }
    // Menyeberangi pergantian tahun (mis. 12-25 s.d. 01-02)
    return mmdd >= day.date || mmdd <= endDate;
  }

  // Rentang tanggal lengkap (YYYY-MM-DD s.d. YYYY-MM-DD)
  if (day.date.length === 10 && endDate.length === 10) {
    return isoDate >= day.date && isoDate <= endDate;
  }

  return day.date === isoDate;
}

export function getSpecialDaysForDate(
  isoDate: string,
  customDays: CalendarSpecialDay[] = []
): CalendarSpecialDay[] {
  const mmdd = isoDate.slice(5, 10);
  const exact = NATIONAL_HOLIDAYS.filter((h) => h.date === isoDate);
  const edu = EDUCATION_DAYS.filter((e) => e.date === mmdd);
  const custom = customDays.filter((c) => matchesCalendarDay(c, isoDate));
  return [...exact, ...edu, ...custom];
}

export function getSpecialDaysForMonth(
  year: number,
  monthIndex: number,
  customDays: CalendarSpecialDay[] = []
): CalendarSpecialDay[] {
  const mm = String(monthIndex + 1).padStart(2, '0');
  const prefix = `${year}-${mm}-`;
  const holidays = NATIONAL_HOLIDAYS.filter((h) => h.date.startsWith(prefix));
  const edus = EDUCATION_DAYS.filter((e) => e.date.startsWith(`${mm}-`)).map((e) => ({
    ...e,
    date: `${year}-${e.date}`,
  }));

  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const customs: CalendarSpecialDay[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${prefix}${String(d).padStart(2, '0')}`;
    for (const c of customDays) {
      if (matchesCalendarDay(c, iso)) {
        customs.push({ ...c, date: iso });
      }
    }
  }

  return [...holidays, ...edus, ...customs].sort((a, b) => a.date.localeCompare(b.date));
}

export interface HolidayStatus {
  isHoliday: boolean;
  isWeekend: boolean;
  weekendLabel: string;
  holidayItems: CalendarSpecialDay[];
  reasonText: string;
}

export function getHolidayStatusForDate(
  isoDate: string,
  customDays: CalendarSpecialDay[] = []
): HolidayStatus {
  const dObj = new Date(`${isoDate}T12:00:00`);
  const dow = dObj.getDay();
  const isWeekend = dow === 0 || dow === 6;
  const weekendLabel = dow === 0 ? 'Akhir Pekan (Minggu)' : dow === 6 ? 'Akhir Pekan (Sabtu)' : '';

  const specials = getSpecialDaysForDate(isoDate, customDays);
  const holidayItems = specials.filter((s) => s.kind === 'libur' || s.kind === 'cuti');
  const isHoliday = isWeekend || holidayItems.length > 0;

  const parts: string[] = [];
  if (holidayItems.length > 0) {
    parts.push(...holidayItems.map((h) => h.label));
  }
  if (isWeekend) {
    parts.push(weekendLabel);
  }

  return {
    isHoliday,
    isWeekend,
    weekendLabel,
    holidayItems,
    reasonText: parts.join(' · '),
  };
}
