export type ThemeId = 'sky' | 'emerald' | 'violet' | 'orange' | 'rose';
export type ColorMode = 'light' | 'dark' | 'system';
export type AlarmSoundId = 'bell' | 'chime' | 'marimba' | 'digital' | 'gentle';
export type AttendanceStatus = 'H' | 'S' | 'I' | 'A';
export type GradeType = 'Tugas' | 'PH' | 'UTS' | 'UAS' | 'Sikap';
export type Gender = 'L' | 'P';
export type StudentStatus = 'Aktif' | 'Pindah' | 'Nonaktif';
export type ReminderRepeat = 'sekali' | 'harian' | 'mingguan';
export type CatatanWaliKategori =
  | 'Perkembangan'
  | 'Perilaku'
  | 'Prestasi'
  | 'Pelanggaran'
  | 'Kesehatan'
  | 'Keluarga'
  | 'Lainnya';
export type KunjunganJenis =
  | 'Home visit'
  | 'Pertemuan di sekolah'
  | 'Telepon'
  | 'WhatsApp';

export type PlanTier = 'gratis' | 'pro';

export type LicenseStatus =
  | 'gratis'
  | 'pro_active'
  | 'pro_offline_grace'
  | 'expired'
  | 'revoked'
  | 'grace_expired';

export interface CachedLicenseSession {
  token: string;
  email: string;
  tier: 'pro';
  status: 'aktif' | 'dicabut';
  source?: 'cloud' | 'apps-script';
  activationType?: 'direct' | 'code';
  activated_at: string;
  last_verified_at: string;
  token_exp: string;
  expires_at: string | null;
}

export interface CloudProLicenseRecord {
  id: string;
  email: string;
  status: 'aktif' | 'dicabut';
  activationType: 'direct' | 'code';
  codeHash: string;
  activatedAt: string;
  expiresAt: string | null;
  note: string;
  grantedBy: string;
  updatedAt: string;
}

export interface CloudLicenseCodeRecord {
  codeHash: string;
  codeHint: string;
  durationDays: number;
  status: 'aktif' | 'terpakai' | 'dicabut';
  boundEmail: string;
  boundEmailHash: string;
  note: string;
  createdBy: string;
  createdAt: string;
  claimedAt: string | null;
  expiresAt: string | null;
  updatedAt: string;
}

export interface GeneratedLicenseCodeItem {
  code: string;
  codeHash: string;
  codeHint: string;
  durationDays: number;
  note: string;
}

export interface LicenseStateSummary {
  tier: PlanTier;
  isPro: boolean;
  status: LicenseStatus;
  session: CachedLicenseSession | null;
  graceDaysLeft: number;
  noticeMessage?: string;
}

export type SheetName =
  | 'Profil'
  | 'Kelas'
  | 'Siswa'
  | 'Jadwal'
  | 'Absensi'
  | 'Nilai'
  | 'Jurnal'
  | 'Ekstrakurikuler'
  | 'AbsensiEkstra'
  | 'Pengingat'
  | 'WaliKelas'
  | 'CatatanWali'
  | 'KunjunganOrangTua'
  | 'CatatanRapor'
  | 'Pengaturan';

export interface Profil {
  id: string;
  nama_lengkap: string;
  nama_panggilan: string;
  jenis_kelamin: Gender;
  nama_sekolah: string;
  mata_pelajaran: string;
  tema: ThemeId;
  mode_gelap: ColorMode;
  updated_at: string;
}

export interface Kelas {
  id: string;
  nama_kelas: string;
  tingkat: string;
  rombel: string;
  tahun_ajaran: string;
  keterangan: string;
  created_at: string;
  updated_at: string;
}

export interface Siswa {
  id: string;
  kelas_id: string;
  nis: string;
  nisn: string;
  nama: string;
  jenis_kelamin: Gender;
  tanggal_lahir: string;
  nama_orang_tua: string;
  no_hp_orang_tua: string;
  alamat: string;
  status: StudentStatus;
  created_at: string;
  updated_at: string;
}

export interface Jadwal {
  id: string;
  hari: string; // Senin..Minggu
  jam_mulai: string;
  jam_selesai: string;
  kelas_id: string;
  mata_pelajaran: string;
  ruangan: string;
  alarm_menit_sebelum: number;
  alarm_aktif: boolean;
  keterangan: string;
  created_at: string;
  updated_at: string;
}

export interface Absensi {
  id: string;
  tanggal: string; // YYYY-MM-DD
  kelas_id: string;
  mata_pelajaran: string; // nama mapel atau 'Harian'
  siswa_id: string;
  status: AttendanceStatus;
  keterangan: string;
  created_at: string;
  updated_at: string;
}

export interface Nilai {
  id: string;
  kelas_id: string;
  mata_pelajaran: string;
  semester: string; // Ganjil / Genap
  tahun_ajaran: string;
  jenis: GradeType;
  judul: string;
  tanggal: string;
  siswa_id: string;
  nilai: number;
  created_at: string;
  updated_at: string;
}

export interface Jurnal {
  id: string;
  tanggal: string;
  kelas_id: string;
  mata_pelajaran: string;
  jam_ke: string;
  materi: string;
  kegiatan: string;
  catatan: string;
  tindak_lanjut: string;
  created_at: string;
  updated_at: string;
}

export interface Ekstrakurikuler {
  id: string;
  nama_kegiatan: string;
  hari: string;
  jam_mulai: string;
  jam_selesai: string;
  tempat: string;
  keterangan: string; // dapat menyimpan catatan/peserta metadata
  created_at: string;
  updated_at: string;
}

export interface AbsensiEkstra {
  id: string;
  tanggal: string;
  kegiatan_id: string;
  siswa_id: string;
  status: AttendanceStatus;
  keterangan: string;
  created_at: string;
  updated_at: string;
}

export interface Pengingat {
  id: string;
  judul: string;
  catatan: string;
  tanggal: string;
  jam: string;
  pengulangan: ReminderRepeat;
  aktif: boolean;
  created_at: string;
  updated_at: string;
}

export interface WaliKelas {
  id: string;
  kelas_id: string;
  tahun_ajaran: string;
  nama_wali: string;
  keterangan: string;
  created_at: string;
  updated_at: string;
}

export interface CatatanWali {
  id: string;
  tanggal: string;
  kelas_id: string;
  siswa_id: string;
  kategori: CatatanWaliKategori;
  catatan: string;
  tindak_lanjut: string;
  status_tindak_lanjut: 'Belum' | 'Selesai';
  created_at: string;
  updated_at: string;
}

export interface KunjunganOrangTua {
  id: string;
  tanggal: string;
  kelas_id: string;
  siswa_id: string;
  jenis: KunjunganJenis;
  hasil: string;
  tindak_lanjut: string;
  created_at: string;
  updated_at: string;
}

export interface CatatanRapor {
  id: string;
  kelas_id: string;
  siswa_id: string;
  semester: string;
  tahun_ajaran: string;
  catatan: string;
  created_at: string;
  updated_at: string;
}

export interface Pengaturan {
  kunci: string;
  nilai: string;
  updated_at: string;
}

export interface SpreadsheetInfo {
  spreadsheetId: string;
  spreadsheetName: string;
  spreadsheetUrl: string;
  folderName: string;
  recreated?: boolean;
  userEmail?: string;
  updatedAt?: string;
}

export interface AppSettingsConfig {
  tahun_ajaran_aktif: string;
  semester_aktif: 'Ganjil' | 'Genap';
  kkm: number;
  bobot_kehadiran: number;
  bobot_tugas: number;
  bobot_ph: number;
  bobot_uts: number;
  bobot_uas: number;
  bobot_sikap: number;
  setup_selesai: boolean;
  nip_guru: string;
  nama_ks: string;
  nip_ks: string;
  logo_sekolah: string;
  foto_guru: string;
  alarm_suara: AlarmSoundId;
  alarm_fullscreen: boolean;
  alarm_getar: boolean;
}

export interface ActiveAlarmItem {
  id: string;
  kind: 'jadwal' | 'pengingat' | 'preview';
  title: string;
  subtitle: string;
  timeLabel: string;
  detail?: string;
  kelasId?: string;
  mapel?: string;
  targetId?: string;
  jamKe?: string;
  triggeredAt: number;
}

export interface SyncOperation {
  opId: string;
  type: 'save' | 'delete';
  sheet: SheetName;
  id?: string;
  record?: Record<string, unknown>;
  queuedAt: string;
}

export interface DatabaseState {
  Profil: Profil[];
  Kelas: Kelas[];
  Siswa: Siswa[];
  Jadwal: Jadwal[];
  Absensi: Absensi[];
  Nilai: Nilai[];
  Jurnal: Jurnal[];
  Ekstrakurikuler: Ekstrakurikuler[];
  AbsensiEkstra: AbsensiEkstra[];
  Pengingat: Pengingat[];
  WaliKelas: WaliKelas[];
  CatatanWali: CatatanWali[];
  KunjunganOrangTua: KunjunganOrangTua[];
  CatatanRapor: CatatanRapor[];
  Pengaturan: Pengaturan[];
}

export type SyncState = 'idle' | 'syncing' | 'synced' | 'offline' | 'error' | 'local';
export type AuthMode = 'oauth' | 'local';

export type PageId =
  | 'beranda'
  | 'jadwal'
  | 'absensi'
  | 'nilai'
  | 'jurnal'
  | 'siswa'
  | 'wali'
  | 'walikelas'
  | 'ekstra'
  | 'pengingat'
  | 'rekap'
  | 'aktivasi'
  | 'admin'
  | 'pengaturan'
  | 'lainnya';

export const THEME_OPTIONS: { id: ThemeId; name: string; swatch: string }[] = [
  { id: 'sky', name: 'Biru Langit', swatch: '#0284c7' },
  { id: 'emerald', name: 'Hijau Segar', swatch: '#059669' },
  { id: 'violet', name: 'Ungu Modern', swatch: '#7c3aed' },
  { id: 'orange', name: 'Oranye Hangat', swatch: '#ea580c' },
  { id: 'rose', name: 'Pink Lembut', swatch: '#db2777' },
];

export const ALARM_SOUND_OPTIONS: {
  id: AlarmSoundId;
  name: string;
  description: string;
}[] = [
  {
    id: 'bell',
    name: 'Bel Sekolah Klasik',
    description: 'Dering lonceng ganda nyaring khas bel pergantian jam',
  },
  {
    id: 'chime',
    name: 'Lonceng Harmoni',
    description: 'Nada naik C–E–G–C yang jernih dan nyaman didengar',
  },
  {
    id: 'marimba',
    name: 'Nada Ceria',
    description: 'Ketukan marimba ritmis yang membangkitkan semangat',
  },
  {
    id: 'digital',
    name: 'Alarm Digital Tegas',
    description: 'Bunyi pulsa alarm tegas untuk ruang kelas atau suasana ramai',
  },
  {
    id: 'gentle',
    name: 'Melodi Pagi Lembut',
    description: 'Alunan akor lembut yang tenang untuk pengingat pribadi',
  },
];

export const DAYS_OF_WEEK = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
  'Minggu',
] as const;

export const ATTENDANCE_META: Record<
  AttendanceStatus,
  { label: string; short: string; btnActive: string; textColor: string; softBg: string }
> = {
  H: {
    label: 'Hadir',
    short: 'H',
    btnActive: 'bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:text-slate-950 dark:border-emerald-500',
    textColor: 'text-emerald-700 dark:text-emerald-400',
    softBg: 'bg-emerald-50 dark:bg-emerald-950/50',
  },
  S: {
    label: 'Sakit',
    short: 'S',
    btnActive: 'bg-amber-500 text-white border-amber-500 dark:bg-amber-400 dark:text-slate-950 dark:border-amber-400',
    textColor: 'text-amber-700 dark:text-amber-400',
    softBg: 'bg-amber-50 dark:bg-amber-950/50',
  },
  I: {
    label: 'Izin',
    short: 'I',
    btnActive: 'bg-sky-600 text-white border-sky-600 dark:bg-sky-400 dark:text-slate-950 dark:border-sky-400',
    textColor: 'text-sky-700 dark:text-sky-400',
    softBg: 'bg-sky-50 dark:bg-sky-950/50',
  },
  A: {
    label: 'Alpa',
    short: 'A',
    btnActive: 'bg-rose-600 text-white border-rose-600 dark:bg-rose-500 dark:text-white dark:border-rose-500',
    textColor: 'text-rose-700 dark:text-rose-400',
    softBg: 'bg-rose-50 dark:bg-rose-950/50',
  },
};
