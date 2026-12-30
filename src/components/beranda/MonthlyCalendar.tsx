import { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  getSpecialDaysForDate,
  getSpecialDaysForMonth,
  parseCustomCalendarDays,
  type CustomCalendarDay,
} from '../../data/calendarData';
import type { PageId } from '../../types';
import {
  formatDateLongWithDay,
  formatDateShortId,
  getDayNameId,
  todayISO,
  toMinutes,
} from '../../utils/date';
import { cleanText, generateId } from '../../utils/security';
import { inputCls, labelCls, Modal } from '../ui/FeedbackOverlays';

const MONTH_NAMES = [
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

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function MonthlyCalendar({
  onNavigate,
  onQuickAbsensi,
  compact = false,
}: {
  onNavigate: (page: PageId) => void;
  onQuickAbsensi: (kelasId: string, mapel: string) => void;
  compact?: boolean;
}) {
  const { db, setSetting, deleteRecord, toast } = useStore();
  const today = todayISO();
  const todayParts = today.split('-').map(Number);

  const [viewYear, setViewYear] = useState(todayParts[0]);
  const [viewMonth, setViewMonth] = useState(todayParts[1] - 1);
  const [selectedDate, setSelectedDate] = useState(today);
  const [noteDraft, setNoteDraft] = useState('');
  const [manageOpen, setManageOpen] = useState(false);
  const [customForm, setCustomForm] = useState({
    startDate: today,
    endDate: today,
    label: '',
    kind: 'libur' as CustomCalendarDay['kind'],
    yearly: false,
  });

  const customDays = useMemo(() => parseCustomCalendarDays(db.Pengaturan), [db.Pengaturan]);

  const handleAddCustomDay = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedLabel = cleanText(customForm.label, 120);
    if (!customForm.startDate || !cleanedLabel) {
      toast('Isi tanggal mulai dan keterangan hari libur/khusus.', 'error');
      return;
    }
    const endDateVal = customForm.endDate || customForm.startDate;
    if (endDateVal < customForm.startDate) {
      toast('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.', 'error');
      return;
    }
    const isRange = endDateVal > customForm.startDate;
    const storedStart = customForm.yearly ? customForm.startDate.slice(5, 10) : customForm.startDate;
    const storedEnd = isRange
      ? customForm.yearly
        ? endDateVal.slice(5, 10)
        : endDateVal
      : undefined;

    const entry: CustomCalendarDay = {
      id: generateId(),
      date: storedStart,
      ...(storedEnd ? { endDate: storedEnd } : {}),
      label: cleanedLabel,
      kind: customForm.kind,
    };
    const next = [...customDays, entry].sort((a, b) => a.date.localeCompare(b.date));
    setSetting('kal_libur_kustom', JSON.stringify(next));
    setCustomForm({
      startDate: selectedDate,
      endDate: selectedDate,
      label: '',
      kind: 'libur',
      yearly: false,
    });
    toast(
      isRange
        ? 'Rentang tanggal hari libur/khusus berhasil ditambahkan.'
        : 'Hari libur/khusus berhasil ditambahkan.'
    );
  };

  const handleDeleteCustomDay = (id: string) => {
    const next = customDays.filter((c) => c.id !== id);
    setSetting('kal_libur_kustom', JSON.stringify(next));
    toast('Hari libur/khusus dihapus.');
  };

  // Peta catatan tanggal dari tabel Pengaturan (kunci: tgl_note_YYYY-MM-DD)
  const dateNotes = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of db.Pengaturan) {
      if (p.kunci.startsWith('tgl_note_') && p.nilai && p.nilai.trim()) {
        map.set(p.kunci.slice('tgl_note_'.length), p.nilai);
      }
    }
    return map;
  }, [db.Pengaturan]);

  useEffect(() => {
    setNoteDraft(dateNotes.get(selectedDate) || '');
  }, [selectedDate, dateNotes]);

  const monthSpecialDays = useMemo(
    () => getSpecialDaysForMonth(viewYear, viewMonth, customDays),
    [viewYear, viewMonth, customDays]
  );

  // Hitung grid kalender (Senin sebagai awal minggu)
  const gridCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    // Konversi getDay() (0=Min..6=Sab) ke 0=Sen..6=Min
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells: ({ iso: string; day: number; dayOfWeek: number } | null)[] = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toIsoDate(viewYear, viewMonth, d);
      const dow = new Date(viewYear, viewMonth, d).getDay(); // 0=Min, 6=Sab
      cells.push({ iso, day: d, dayOfWeek: dow });
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const jumpToday = () => {
    setViewYear(todayParts[0]);
    setViewMonth(todayParts[1] - 1);
    setSelectedDate(today);
  };

  const getKelasName = (kelasId: string) =>
    db.Kelas.find((k) => k.id === kelasId)?.nama_kelas || 'Kelas';

  // Data detail tanggal yang dipilih
  const selectedSpecialDays = useMemo(
    () => getSpecialDaysForDate(selectedDate, customDays),
    [selectedDate, customDays]
  );
  const selectedDateObj = new Date(`${selectedDate}T12:00:00`);
  const selectedDow = selectedDateObj.getDay();
  const selectedDayName = getDayNameId(selectedDateObj);
  const isSelectedWeekend = selectedDow === 0 || selectedDow === 6;

  const selectedSchedules = useMemo(
    () =>
      [...db.Jadwal]
        .filter((j) => j.hari === selectedDayName)
        .sort((a, b) => toMinutes(a.jam_mulai) - toMinutes(b.jam_mulai)),
    [db.Jadwal, selectedDayName]
  );

  const selectedAttendanceCount = useMemo(
    () => db.Absensi.filter((a) => a.tanggal === selectedDate).length,
    [db.Absensi, selectedDate]
  );

  const selectedJournals = useMemo(
    () => db.Jurnal.filter((j) => j.tanggal === selectedDate),
    [db.Jurnal, selectedDate]
  );

  const selectedReminders = useMemo(
    () =>
      db.Pengingat.filter((r) => {
        if (!r.aktif) return false;
        if (r.tanggal === selectedDate) return true;
        if (r.pengulangan === 'mingguan' && r.tanggal) {
          return new Date(`${r.tanggal}T12:00:00`).getDay() === selectedDow;
        }
        return false;
      }),
    [db.Pengingat, selectedDate, selectedDow]
  );

  const saveDateNote = () => {
    const cleaned = cleanText(noteDraft, 500);
    const key = `tgl_note_${selectedDate}`;
    if (!cleaned) {
      if (dateNotes.has(selectedDate)) {
        deleteRecord('Pengaturan', key, true);
        toast('Catatan tanggal dihapus.');
      }
      return;
    }
    setSetting(key, cleaned);
    toast('Catatan tanggal berhasil disimpan.');
  };

  const removeDateNote = () => {
    deleteRecord('Pengaturan', `tgl_note_${selectedDate}`, true);
    setNoteDraft('');
    toast('Catatan tanggal dihapus.');
  };

  return (
    <section
      className={`surface-card rounded-2xl ${compact ? 'p-4 space-y-4' : 'p-4 sm:p-6 space-y-5'}`}
      aria-label="Kalender Bulanan"
    >
      {/* Header Bulan */}
      <div className={compact ? 'flex items-center justify-between gap-2' : 'flex flex-col sm:flex-row sm:items-center justify-between gap-3'}>
        <div className="min-w-0">
          <h2 className={`${compact ? 'text-sm font-bold' : 'text-base sm:text-lg font-semibold'} text-slate-900 dark:text-slate-100 truncate`}>
            {MONTH_NAMES[viewMonth]} {viewYear}
          </h2>
          {!compact && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ketuk tanggal untuk melihat jadwal, hari penting, atau menulis catatan.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setCustomForm((f) => ({
                ...f,
                startDate: selectedDate,
                endDate: selectedDate,
              }));
              setManageOpen(true);
            }}
            className={`${compact ? 'px-2 min-h-[34px] text-[11px]' : 'px-3 min-h-[40px] text-xs'} inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap`}
            title="Kelola Libur & Hari Khusus"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            <span>{compact ? 'Libur' : 'Kelola Libur'}</span>
          </button>
          <button
            type="button"
            onClick={goPrevMonth}
            className={`${compact ? 'min-w-[32px] min-h-[34px]' : 'min-w-[40px] min-h-[40px]'} inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer`}
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          {!compact && (
            <button
              type="button"
              onClick={jumpToday}
              className="px-3 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              Hari ini
            </button>
          )}
          <button
            type="button"
            onClick={goNextMonth}
            className={`${compact ? 'min-w-[32px] min-h-[34px]' : 'min-w-[40px] min-h-[40px]'} inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer`}
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Legenda Warna (dengan teks eksplisit, tidak bergantung warna saja) */}
      {!compact && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-500 inline-block" aria-hidden="true" />
            <span>Minggu / Libur Nasional</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" aria-hidden="true" />
            <span>Sabtu / Cuti Bersama</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-violet-500 inline-block" aria-hidden="true" />
            <span>Hari Khusus</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" aria-hidden="true" />
            <span>Ada Aksi / Jurnal / Absensi</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-sky-500 inline-block" aria-hidden="true" />
            <span>Catatan / Pengingat</span>
          </span>
        </div>
      )}

      {/* Grid 1 Bulan */}
      <div className="space-y-1">
        <div className="grid grid-cols-7 gap-0.5 text-center text-[11px] font-semibold">
          {WEEKDAYS.map((wd, idx) => (
            <div
              key={wd}
              className={`py-1 ${
                idx === 6
                  ? 'text-rose-500 dark:text-rose-400'
                  : idx === 5
                    ? 'text-amber-500 dark:text-amber-400'
                    : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              {compact ? wd.slice(0, 1) : wd}
            </div>
          ))}
        </div>

        <div className={`grid grid-cols-7 ${compact ? 'gap-y-1 gap-x-0.5' : 'gap-1 sm:gap-1.5'}`}>
          {gridCells.map((cell, idx) => {
            if (!cell) {
              return (
                <div
                  key={`empty-${idx}`}
                  className={compact ? 'h-9' : 'min-h-[52px] sm:min-h-[68px]'}
                />
              );
            }

            const special = getSpecialDaysForDate(cell.iso, customDays);
            const hasLibur = special.some((s) => s.kind === 'libur');
            const hasCuti = special.some((s) => s.kind === 'cuti');
            const hasEdu = special.some((s) => s.kind === 'pendidikan');
            const isSunday = cell.dayOfWeek === 0;
            const isSaturday = cell.dayOfWeek === 6;
            const isToday = cell.iso === today;
            const isSelected = cell.iso === selectedDate;

            const hasAbsensi = db.Absensi.some((a) => a.tanggal === cell.iso);
            const hasJurnal = db.Jurnal.some((j) => j.tanggal === cell.iso);
            const hasNote = dateNotes.has(cell.iso);
            const hasReminder = db.Pengingat.some(
              (r) => r.aktif && r.tanggal === cell.iso
            );
            const hasAction = hasAbsensi || hasJurnal;

            let bgCls = 'bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800';
            let numCls = 'text-slate-800 dark:text-slate-100';

            if (hasLibur || isSunday) {
              bgCls = 'bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100/80 dark:hover:bg-rose-950/60';
              numCls = 'text-rose-700 dark:text-rose-300';
            } else if (hasCuti || isSaturday) {
              bgCls = 'bg-amber-50 dark:bg-amber-950/35 hover:bg-amber-100/80 dark:hover:bg-amber-950/55';
              numCls = 'text-amber-800 dark:text-amber-300';
            } else if (hasEdu) {
              bgCls = 'bg-violet-50 dark:bg-violet-950/40 hover:bg-violet-100/80 dark:hover:bg-violet-950/60';
              numCls = 'text-violet-700 dark:text-violet-300';
            } else if (hasAction) {
              bgCls = 'bg-emerald-50/80 dark:bg-emerald-950/35 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/55';
              numCls = 'text-emerald-800 dark:text-emerald-300';
            } else if (hasNote || hasReminder) {
              bgCls = 'bg-sky-50/80 dark:bg-sky-950/35 hover:bg-sky-100/70 dark:hover:bg-sky-950/55';
              numCls = 'text-sky-800 dark:text-sky-300';
            }

            const firstLabel =
              special[0]?.label ||
              (hasNote ? dateNotes.get(cell.iso) : '') ||
              (hasJurnal ? 'Jurnal' : hasAbsensi ? 'Absensi' : hasReminder ? 'Pengingat' : '');

            if (compact) {
              const dotColor = hasLibur
                ? 'bg-rose-500'
                : hasCuti
                  ? 'bg-amber-400'
                  : hasEdu
                    ? 'bg-violet-500'
                    : hasAction
                      ? 'bg-[#6b7cf6]'
                      : hasNote || hasReminder
                        ? 'bg-sky-500'
                        : '';
              const compactNumCls = isSelected
                ? 'bg-[#f59e0b] text-white font-bold shadow-sm'
                : isToday
                  ? 'bg-indigo-100 text-[#4f5fe8] dark:bg-indigo-950/70 dark:text-indigo-300 font-bold'
                  : hasLibur || isSunday
                    ? 'text-rose-500 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                    : hasCuti || isSaturday
                      ? 'text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800';

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDate(cell.iso)}
                  className="h-9 flex flex-col items-center justify-center relative cursor-pointer"
                  aria-label={`${cell.day} ${MONTH_NAMES[viewMonth]} ${viewYear}${
                    firstLabel ? ` - ${firstLabel}` : ''
                  }`}
                  aria-pressed={isSelected}
                >
                  <span
                    className={`w-8 h-8 rounded-full text-xs tabular-nums flex items-center justify-center transition-colors ${compactNumCls}`}
                  >
                    {cell.day}
                  </span>
                  {dotColor && !isSelected && (
                    <span className={`w-1 h-1 rounded-full ${dotColor} absolute bottom-0.5`} aria-hidden="true" />
                  )}
                </button>
              );
            }

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => setSelectedDate(cell.iso)}
                className={`min-h-[54px] sm:min-h-[70px] rounded-xl p-1.5 sm:p-2 flex flex-col items-start justify-between text-left transition-all cursor-pointer border ${bgCls} ${
                  isSelected
                    ? 'border-[var(--accent)] ring-2 ring-[var(--accent-ring)]'
                    : 'border-transparent'
                }`}
                aria-label={`${cell.day} ${MONTH_NAMES[viewMonth]} ${viewYear}${
                  firstLabel ? ` - ${firstLabel}` : ''
                }`}
                aria-pressed={isSelected}
              >
                <div className="w-full flex items-center justify-between gap-1">
                  <span
                    className={`text-xs sm:text-sm font-semibold tabular-nums leading-none inline-flex items-center justify-center ${
                      isToday
                        ? 'accent-btn w-6 h-6 rounded-full'
                        : numCls
                    }`}
                  >
                    {cell.day}
                  </span>

                  {/* Penanda warna ringkas */}
                  <div className="flex items-center gap-0.5 shrink-0">
                    {hasEdu && (hasLibur || hasCuti || isSunday || isSaturday) && (
                      <span className="w-1.5 h-1.5 rounded-full bg-violet-500" />
                    )}
                    {hasAction && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    )}
                    {(hasNote || hasReminder) && (
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                    )}
                  </div>
                </div>

                {firstLabel && (
                  <span className="hidden sm:block w-full truncate text-[10px] leading-tight text-slate-600 dark:text-slate-300 mt-1">
                    {firstLabel}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Panel Detail & Editor Catatan Tanggal Terpilih */}
      <div className={`pt-3.5 border-t border-slate-100 dark:border-slate-800 ${compact ? 'space-y-3' : 'grid grid-cols-1 lg:grid-cols-12 gap-5'}`}>
        <div className="lg:col-span-7 space-y-3">
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {formatDateLongWithDay(selectedDateObj)}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-xs">
              {isSelectedWeekend && (
                <span className={selectedDow === 0 ? 'text-rose-600 dark:text-rose-400 font-medium' : 'text-amber-700 dark:text-amber-400 font-medium'}>
                  Libur Akhir Pekan ({selectedDayName})
                </span>
              )}
              {selectedSpecialDays.map((sp) => (
                <span
                  key={`${sp.kind}-${sp.label}`}
                  className={
                    sp.kind === 'libur'
                      ? 'text-rose-600 dark:text-rose-400 font-medium'
                      : sp.kind === 'cuti'
                        ? 'text-amber-700 dark:text-amber-400 font-medium'
                        : 'text-violet-700 dark:text-violet-400 font-medium'
                  }
                >
                  {sp.kind === 'libur'
                    ? 'Libur Nasional'
                    : sp.kind === 'cuti'
                      ? 'Cuti Bersama'
                      : 'Hari Khusus'}
                  : {sp.label}
                </span>
              ))}
              {!isSelectedWeekend && selectedSpecialDays.length === 0 && (
                <span className="text-slate-500 dark:text-slate-400">Hari efektif sekolah</span>
              )}
            </div>
          </div>

          <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
            <div className="font-medium text-slate-700 dark:text-slate-200">
              Jadwal & Aksi pada tanggal ini
            </div>

            {selectedSchedules.length > 0 &&
              !isSelectedWeekend &&
              !selectedSpecialDays.some((s) => s.kind === 'libur' || s.kind === 'cuti') && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>
                  Jadwal ({selectedDayName}):{' '}
                  {selectedSchedules
                    .map((j) => `${getKelasName(j.kelas_id)} ${j.jam_mulai}`)
                    .join(' · ')}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onQuickAbsensi(
                      selectedSchedules[0].kelas_id,
                      selectedSchedules[0].mata_pelajaran
                    )
                  }
                  className="accent-text font-semibold hover:underline cursor-pointer"
                >
                  Isi absensi
                </button>
              </div>
            )}

            <div>
              Absensi tercatat:{' '}
              <span className="tabular-nums font-medium">{selectedAttendanceCount}</span> entri
              {' · '}Jurnal:{' '}
              <span className="tabular-nums font-medium">{selectedJournals.length}</span> catatan
              {selectedJournals.length > 0 && (
                <>
                  {' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('jurnal')}
                    className="accent-text font-semibold hover:underline cursor-pointer"
                  >
                    Lihat jurnal
                  </button>
                </>
              )}
            </div>

            {selectedReminders.length > 0 && (
              <div>
                Pengingat: {selectedReminders.map((r) => `${r.judul} (${r.jam})`).join(' · ')}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-2.5">
          <label
            htmlFor="catatan-tanggal"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            Catatan Guru untuk {selectedDate}
          </label>
          <textarea
            id="catatan-tanggal"
            rows={2}
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Mis. Rapat wali murid, ujian tengah semester, upacara, dll."
            className={inputCls}
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={saveDateNote}
              className="accent-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold min-h-[40px] cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Catatan</span>
            </button>
            {dateNotes.has(selectedDate) && (
              <button
                type="button"
                onClick={removeDateNote}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 text-xs font-medium min-h-[40px] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Ringkasan Hari Libur & Hari Khusus Bulan Ini */}
      {monthSpecialDays.length > 0 && (
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Hari Libur Nasional & Hari Khusus — {MONTH_NAMES[viewMonth]} {viewYear}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1.5 text-xs">
            {monthSpecialDays.map((d) => {
              const dayNum = Number(d.date.slice(8, 10));
              const colorCls =
                d.kind === 'libur'
                  ? 'text-rose-700 dark:text-rose-400'
                  : d.kind === 'cuti'
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-violet-700 dark:text-violet-400';
              return (
                <button
                  key={`${d.date}-${d.label}`}
                  type="button"
                  onClick={() => setSelectedDate(d.date)}
                  className="text-left hover:underline cursor-pointer truncate"
                >
                  <span className={`font-semibold tabular-nums mr-1.5 ${colorCls}`}>
                    {dayNum} {MONTH_NAMES[viewMonth].slice(0, 3)}
                  </span>
                  <span className="text-slate-600 dark:text-slate-300">{d.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <Modal
        open={manageOpen}
        title="Kelola Hari Libur & Hari Khusus"
        onClose={() => setManageOpen(false)}
      >
        <div className="space-y-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tambahkan 1 hari atau rentang tanggal libur (mis. tanggal 1–5 Desember Libur UAS), libur nasional, cuti bersama, atau agenda khusus sekolah.
          </p>

          <form onSubmit={handleAddCustomDay} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Dari Tanggal *</label>
                <input
                  type="date"
                  required
                  value={customForm.startDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setCustomForm((prev) => ({
                      ...prev,
                      startDate: nextStart,
                      endDate: !prev.endDate || prev.endDate < nextStart ? nextStart : prev.endDate,
                    }));
                  }}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Sampai Tanggal (opsional)</label>
                <input
                  type="date"
                  min={customForm.startDate}
                  value={customForm.endDate}
                  onChange={(e) => setCustomForm({ ...customForm, endDate: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>

            {customForm.startDate && customForm.endDate > customForm.startDate && (
              <div className="text-[11px] font-medium text-[#2563eb] dark:text-sky-400 tabular-nums">
                Rentang dipilih: {formatDateShortId(customForm.startDate)} s.d.{' '}
                {formatDateShortId(customForm.endDate)} (
                {Math.round(
                  (new Date(`${customForm.endDate}T12:00:00`).getTime() -
                    new Date(`${customForm.startDate}T12:00:00`).getTime()) /
                    86400000
                ) + 1}{' '}
                hari)
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Jenis</label>
                <select
                  value={customForm.kind}
                  onChange={(e) =>
                    setCustomForm({
                      ...customForm,
                      kind: e.target.value as CustomCalendarDay['kind'],
                    })
                  }
                  className={inputCls}
                >
                  <option value="libur">Libur Nasional / Sekolah</option>
                  <option value="cuti">Cuti Bersama</option>
                  <option value="pendidikan">Hari Khusus</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Nama / Keterangan *</label>
                <input
                  type="text"
                  required
                  value={customForm.label}
                  onChange={(e) => setCustomForm({ ...customForm, label: e.target.value })}
                  placeholder="Mis. Libur UAS, Libur Semester Ganjil"
                  className={inputCls}
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={customForm.yearly}
                onChange={(e) => setCustomForm({ ...customForm, yearly: e.target.checked })}
                className="rounded border-slate-300"
              />
              <span>Ulangi setiap tahun (tanggal &amp; bulan yang sama)</span>
            </label>

            <div>
              <button
                type="submit"
                className="accent-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold min-h-[40px] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {customForm.endDate > customForm.startDate
                    ? 'Tambah Rentang Libur'
                    : 'Tambah Tanggal'}
                </span>
              </button>
            </div>
          </form>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Daftar Tambahan Anda ({customDays.length})
            </div>
            {customDays.length === 0 ? (
              <p className="text-xs text-slate-500">
                Belum ada tanggal tambahan. Daftar bawaan SKB 3 Menteri 2026–2027 dan hari khusus tahunan tetap aktif otomatis.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                {customDays.map((c) => {
                  const kindText =
                    c.kind === 'libur'
                      ? 'Libur'
                      : c.kind === 'cuti'
                        ? 'Cuti Bersama'
                        : 'Hari Khusus';
                  const colorCls =
                    c.kind === 'libur'
                      ? 'text-rose-600 dark:text-rose-400'
                      : c.kind === 'cuti'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-violet-700 dark:text-violet-400';
                  const dateLabel =
                    c.date.length === 5
                      ? c.endDate && c.endDate !== c.date
                        ? `Setiap ${c.date} s.d. ${c.endDate}`
                        : `Setiap ${c.date}`
                      : c.endDate && c.endDate !== c.date
                        ? `${formatDateShortId(c.date)} s.d. ${formatDateShortId(c.endDate)}`
                        : formatDateShortId(c.date);
                  return (
                    <div
                      key={c.id}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {c.label}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                          {dateLabel} · <span className={colorCls}>{kindText}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomDay(c.id)}
                        className="p-2 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        aria-label={`Hapus ${c.label}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </Modal>
    </section>
  );
}
