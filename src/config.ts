/**
 * Konfigurasi Backend JurnalE
 *
 * Opsional: tempelkan URL Web App Google Apps Script (berakhiran /exec) ke
 * APPS_SCRIPT_URL bila satu sekolah memakai endpoint bawaan yang sama.
 * Jika dikosongkan (""), setiap guru dapat menghubungkan URL Apps Script
 * Google Drive miliknya sendiri langsung dari halaman awal atau menu Pengaturan.
 */
export const APPS_SCRIPT_URL: string = 'https://script.google.com/macros/s/AKfycbxCmxyIdxM2ybps-KJ38INcTI4av0fsNZzHV--kBv_F3J7FX_eN3k8MhKi2gehWwgLL/exec';

/**
 * URL Web App Google Apps Script "JurnalE License" (/exec) milik pemilik aplikasi.
 */
export const LICENSE_API_URL: string = String(import.meta.env.VITE_LICENSE_API_URL || '').trim();

export const APP_META = {
  name: 'JurnalE',
  tagline: 'Jurnal Guru Elektronik',
  developer: 'RVN Studio',
  version: '1.0.0',
  storageKey: 'jurnale_store_v1',
  queueKey: 'jurnale_sync_queue_v1',
  scriptUrlKey: 'jurnale_script_url_v1',
  licenseCacheKey: 'jurnale_license_cache_v1',
  licenseLastCheckKey: 'jurnale_license_last_check_v1',
};
