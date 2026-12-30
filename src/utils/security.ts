/**
 * Utilitas keamanan & sanitasi input frontend JurnalE.
 */

/** Cegah formula injection saat mengekspor atau mengirim teks ke Spreadsheet/Excel/CSV */
export function neutralizeFormula(value: string): string {
  const s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
}

/** Bersihkan karakter kontrol & potong panjang teks input */
export function cleanText(value: unknown, maxLen = 2000): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, maxLen);
}

/** Format nomor telepon Indonesia ke format internasional WhatsApp (628...) */
export function normalizePhoneForWhatsApp(phone: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

/** Validasi URL aman (hanya http/https) */
export function isSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Validasi data URL gambar raster aman untuk logo sekolah */
export function isSafeImageDataUrl(url?: string): boolean {
  if (!url) return false;
  return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(url.trim());
}

/** Validasi sumber foto jurnal aman (data URL gambar atau tautan gambar Google Drive) */
export function isSafeJournalPhotoSrc(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (isSafeImageDataUrl(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'drive.google.com' || host === 'lh3.googleusercontent.com';
  } catch {
    return false;
  }
}

/** Konversi data URL base64 ke Uint8Array untuk disematkan ke Word (.docx) */
export function dataUrlToUint8Array(dataUrl: string): Uint8Array | null {
  if (!isSafeImageDataUrl(dataUrl)) return null;
  try {
    const base64 = dataUrl.split(',')[1];
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

/** Bangun tautan WhatsApp aman tanpa data sensitif berlebih */
export function buildWhatsAppUrl(phone: string, message?: string): string {
  const normalized = normalizePhoneForWhatsApp(phone);
  if (!normalized) return '';
  const base = `https://wa.me/${encodeURIComponent(normalized)}`;
  if (message && message.trim()) {
    return `${base}?text=${encodeURIComponent(message.trim().slice(0, 1000))}`;
  }
  return base;
}

/** Bangun UUID v4 aman */
export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** Validasi apakah objek berasal dari JSON cadangan yang aman (strip __proto__) */
export function safeJsonParse<T>(raw: string): T | null {
  try {
    return JSON.parse(raw, (key, value) => {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        return undefined;
      }
      return value;
    }) as T;
  } catch {
    return null;
  }
}
