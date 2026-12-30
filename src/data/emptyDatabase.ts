import type { DatabaseState } from '../types';

export function createEmptyDatabase(): DatabaseState {
  return {
    Profil: [],
    Kelas: [],
    Siswa: [],
    Jadwal: [],
    Absensi: [],
    Nilai: [],
    Jurnal: [],
    Ekstrakurikuler: [],
    AbsensiEkstra: [],
    Pengingat: [],
    WaliKelas: [],
    CatatanWali: [],
    KunjunganOrangTua: [],
    CatatanRapor: [],
    Pengaturan: [],
  };
}
