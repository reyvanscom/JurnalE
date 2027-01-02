/**
 * ============================================================================
 * JurnalE License — Backend Lisensi Pro (Google Apps Script)
 * ============================================================================
 *
 * ATURAN ARSITEKTUR & KEAMANAN:
 * - Backend ini TERPISAH dari apps-script/Code.gs milik masing-masing guru.
 * - Deploy sebagai Web App dengan pengaturan:
 *   * Execute as: Me (akun Google pemilik aplikasi)
 *   * Who has access: Anyone
 * - Backend ini HANYA membaca & menulis Spreadsheet pribadi pemilik
 *   bernama "JurnalE Licenses". Jangan pernah membagikan spreadsheet tersebut.
 * - Backend ini TIDAK BOLEH mengakses data guru atau siswa.
 * - Kunci rahasia penandatangan token (TOKEN_SIGNING_SECRET) disimpan di
 *   Script Properties, tidak pernah ditulis di frontend atau GitHub.
 */

var LICENSE_DB_NAME = 'JurnalE Licenses';
var LICENSE_SHEET_NAME = 'Licenses';

// Kolom wajib sesuai spesifikasi (urutan tepat A..F)
var LICENSE_HEADERS = [
  'kode_hash',
  'email_terikat',
  'tanggal_aktivasi',
  'tanggal_berakhir',
  'status',
  'catatan',
];

var TOKEN_GRACE_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari masa tenggang offline
var RATE_LIMIT_WINDOW_SEC = 3600; // 1 jam
var RATE_LIMIT_MAX_FAILS = 5; // Maksimal 5 kali gagal per jam per email
var MAX_PAYLOAD_BYTES = 2048;

var GENERIC_AUTH_ERROR = 'Kode lisensi tidak dapat digunakan.';
var RATE_LIMIT_ERROR =
  'Terlalu banyak percobaan aktivasi yang gagal untuk email ini. Silakan tunggu 1 jam sebelum mencoba lagi.';

function sanitizeCell_(val, maxLen) {
  var limit = maxLen || 500;
  var s = String(val === null || val === undefined ? '' : val)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, limit);
  if (/^[=+\-@\t\r]/.test(s)) {
    return "'" + s;
  }
  return s;
}

function unsanitizeCell_(val) {
  var s = String(val === null || val === undefined ? '' : val);
  if (s.charAt(0) === "'" && /^[=+\-@\t\r]/.test(s.charAt(1))) {
    return s.slice(1);
  }
  return s;
}

function escapeHtml_(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function bytesToHex_(bytes) {
  var out = '';
  for (var i = 0; i < bytes.length; i++) {
    var v = bytes[i] & 0xff;
    out += (v < 16 ? '0' : '') + v.toString(16);
  }
  return out;
}

function sha256Hex_(input) {
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(input || ''),
    Utilities.Charset.UTF_8
  );
  return bytesToHex_(digest);
}

function toBase64UrlBytes_(bytes) {
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/g, '');
}

function toBase64UrlText_(text) {
  return Utilities.base64EncodeWebSafe(text, Utilities.Charset.UTF_8).replace(/=+$/g, '');
}

function fromBase64UrlText_(b64u) {
  var bytes = Utilities.base64DecodeWebSafe(b64u);
  return Utilities.newBlob(bytes).getDataAsString('UTF-8');
}

function timingSafeEqual_(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length === 0 || a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function getOrCreateSigningSecret_() {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('TOKEN_SIGNING_SECRET');
  if (!secret || secret.length < 32) {
    secret = sha256Hex_(Utilities.getUuid() + ':' + Utilities.getUuid() + ':' + Date.now());
    props.setProperty('TOKEN_SIGNING_SECRET', secret);
  }
  return secret;
}

function signTokenPayload_(payloadObj) {
  var secret = getOrCreateSigningSecret_();
  var payloadB64 = toBase64UrlText_(JSON.stringify(payloadObj));
  var sigBytes = Utilities.computeHmacSha256Signature(payloadB64, secret, Utilities.Charset.UTF_8);
  return payloadB64 + '.' + toBase64UrlBytes_(sigBytes);
}

function verifySignedToken_(tokenStr) {
  if (!tokenStr || typeof tokenStr !== 'string' || tokenStr.length > 1600) {
    return null;
  }
  var parts = tokenStr.split('.');
  if (parts.length !== 2) return null;
  var payloadB64 = parts[0];
  var sigB64 = parts[1];
  if (!/^[A-Za-z0-9_-]+$/.test(payloadB64) || !/^[A-Za-z0-9_-]+$/.test(sigB64)) {
    return null;
  }
  var secret = getOrCreateSigningSecret_();
  var expectedSigBytes = Utilities.computeHmacSha256Signature(
    payloadB64,
    secret,
    Utilities.Charset.UTF_8
  );
  var expectedSigB64 = toBase64UrlBytes_(expectedSigBytes);
  if (!timingSafeEqual_(sigB64, expectedSigB64)) {
    return null;
  }
  try {
    return JSON.parse(fromBase64UrlText_(payloadB64));
  } catch (e) {
    return null;
  }
}

function getLicenseSpreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  var ss = null;
  try {
    var active = SpreadsheetApp.getActiveSpreadsheet();
    if (active && (active.getName() === LICENSE_DB_NAME || active.getSheetByName(LICENSE_SHEET_NAME))) {
      ss = active;
    }
  } catch (e) {
    ss = null;
  }

  if (ss) {
    if (props.getProperty('LICENSE_SPREADSHEET_ID') !== ss.getId()) {
      props.setProperty('LICENSE_SPREADSHEET_ID', ss.getId());
    }
    return ss;
  }

  var storedId = props.getProperty('LICENSE_SPREADSHEET_ID');
  if (storedId) {
    try {
      ss = SpreadsheetApp.openById(storedId);
    } catch (e2) {
      ss = null;
    }
  }

  if (!ss) {
    var files = DriveApp.getFilesByName(LICENSE_DB_NAME);
    if (files.hasNext()) {
      ss = SpreadsheetApp.open(files.next());
    } else {
      ss = SpreadsheetApp.create(LICENSE_DB_NAME);
    }
    props.setProperty('LICENSE_SPREADSHEET_ID', ss.getId());
  }

  return ss;
}

function getLicensesSheet_() {
  var ss = getLicenseSpreadsheet_();
  var sheet = ss.getSheetByName(LICENSE_SHEET_NAME);
  if (!sheet) {
    var first = ss.getSheets()[0];
    if (first && first.getLastRow() === 0 && ss.getSheets().length === 1) {
      first.setName(LICENSE_SHEET_NAME);
      sheet = first;
    } else {
      sheet = ss.insertSheet(LICENSE_SHEET_NAME);
    }
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(LICENSE_HEADERS);
    sheet.getRange(1, 1, 1, LICENSE_HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function siapkanSpreadsheetLisensi() {
  getOrCreateSigningSecret_();
  var sheet = getLicensesSheet_();
  return {
    spreadsheetId: sheet.getParent().getId(),
    spreadsheetName: sheet.getParent().getName(),
    sheetName: sheet.getName(),
  };
}

function normalizeEmail_(raw) {
  return String(raw || '').trim().toLowerCase().slice(0, 160);
}

function isValidEmail_(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function normalizeCode_(raw) {
  return String(raw || '').trim().toUpperCase().slice(0, 32);
}

function isValidCodeFormat_(code) {
  return /^JRN-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code);
}

function generateReadableCode_() {
  var alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function block() {
    var seed = sha256Hex_(Utilities.getUuid() + ':' + Math.random() + ':' + Date.now());
    var out = '';
    for (var i = 0; i < 4; i++) {
      var byteVal = parseInt(seed.substr(i * 4, 4), 16);
      out += alphabet.charAt(byteVal % alphabet.length);
    }
    return out;
  }
  return 'JRN-' + block() + '-' + block() + '-' + block();
}

function parseDurationDaysFromNotes_(notes) {
  var m = /\[DURASI:(\d+)H\]/i.exec(String(notes || ''));
  if (!m) return 0;
  var d = parseInt(m[1], 10);
  if (isNaN(d) || d <= 0) return 0;
  return Math.min(3650, d);
}

function parseExpiryDateMs_(rawValue) {
  if (rawValue === null || rawValue === undefined || rawValue === '') return null;
  if (Object.prototype.toString.call(rawValue) === '[object Date]') {
    var t = rawValue.getTime();
    return isNaN(t) ? null : t;
  }
  var s = unsanitizeCell_(rawValue).trim();
  if (!s) return null;
  // Jika ditulis YYYY-MM-DD, jadikan berlaku hingga akhir hari 23:59:59 UTC/WIB
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    var endOfDay = Date.parse(s + 'T23:59:59+07:00');
    return isNaN(endOfDay) ? null : endOfDay;
  }
  var parsed = Date.parse(s);
  return isNaN(parsed) ? null : parsed;
}

function normalizeStatusValue_(raw) {
  var s = unsanitizeCell_(raw).trim().toLowerCase();
  if (!s || s === 'aktif' || s === 'active') return 'aktif';
  if (s === 'dicabut' || s === 'revoked' || s === 'nonaktif') return 'dicabut';
  return s;
}

function findLicenseRowByHash_(sheet, codeHash) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;
  var values = sheet.getRange(2, 1, lastRow - 1, LICENSE_HEADERS.length).getValues();
  for (var i = 0; i < values.length; i++) {
    if (unsanitizeCell_(values[i][0]).trim().toLowerCase() === codeHash) {
      return { rowIndex: i + 2, row: values[i] };
    }
  }
  return null;
}

function rateLimitKeyForEmail_(email) {
  return 'rl_jrn_e_' + sha256Hex_(email).slice(0, 28);
}

function isRateLimited_(email) {
  if (!email) return false;
  var cache = CacheService.getScriptCache();
  var val = Number(cache.get(rateLimitKeyForEmail_(email)) || '0');
  return val >= RATE_LIMIT_MAX_FAILS;
}

function recordFailedAttempt_(email) {
  if (!email) return;
  var cache = CacheService.getScriptCache();
  var key = rateLimitKeyForEmail_(email);
  var cur = Number(cache.get(key) || '0');
  cache.put(key, String(cur + 1), RATE_LIMIT_WINDOW_SEC);
}

function clearRateLimit_(email) {
  if (!email) return;
  CacheService.getScriptCache().remove(rateLimitKeyForEmail_(email));
}

function buildProTokenResponse_(codeHash, email, activatedAtIso, expiresAtIso, nowMs) {
  var verifiedAtIso = new Date(nowMs).toISOString();
  var tokenExpIso = new Date(nowMs + TOKEN_GRACE_MS).toISOString();
  var payload = {
    v: 2,
    tier: 'pro',
    email: email,
    code_hash: codeHash,
    activated_at: activatedAtIso || verifiedAtIso,
    verified_at: verifiedAtIso,
    token_exp: tokenExpIso,
    expires_at: expiresAtIso || null,
  };
  return {
    ok: true,
    valid: true,
    tier: 'pro',
    status: 'aktif',
    token: signTokenPayload_(payload),
    license: {
      email: email,
      tier: 'pro',
      status: 'aktif',
      activated_at: activatedAtIso || verifiedAtIso,
      last_verified_at: verifiedAtIso,
      token_exp: tokenExpIso,
      expires_at: expiresAtIso || null,
    },
  };
}

function handleActivate_(body) {
  var email = normalizeEmail_(body.email);
  var code = normalizeCode_(body.code);

  if (!isValidEmail_(email)) {
    return { ok: false, valid: false, status: 'invalid', error: GENERIC_AUTH_ERROR };
  }

  if (isRateLimited_(email)) {
    return { ok: false, valid: false, status: 'rate_limited', error: RATE_LIMIT_ERROR };
  }

  if (!isValidCodeFormat_(code)) {
    recordFailedAttempt_(email);
    return { ok: false, valid: false, status: 'invalid', error: GENERIC_AUTH_ERROR };
  }

  var codeHash = sha256Hex_(code);

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    siapkanSpreadsheetLisensi();
    var sheet = getLicensesSheet_();
    var found = findLicenseRowByHash_(sheet, codeHash);
    if (!found) {
      recordFailedAttempt_(email);
      return { ok: false, valid: false, status: 'invalid', error: GENERIC_AUTH_ERROR };
    }

    var row = found.row;
    var rowIdx = found.rowIndex;
    var boundEmail = normalizeEmail_(unsanitizeCell_(row[1]));
    var activatedAtRaw = unsanitizeCell_(row[2]).trim();
    var expiresRaw = row[3];
    var status = normalizeStatusValue_(row[4]);
    var notes = unsanitizeCell_(row[5]);

    if (status !== 'aktif') {
      recordFailedAttempt_(email);
      return { ok: false, valid: false, status: 'invalid', error: GENERIC_AUTH_ERROR };
    }

    if (boundEmail && boundEmail !== email) {
      recordFailedAttempt_(email);
      return { ok: false, valid: false, status: 'invalid', error: GENERIC_AUTH_ERROR };
    }

    var nowMs = Date.now();
    var nowIso = new Date(nowMs).toISOString();

    var expMs = parseExpiryDateMs_(expiresRaw);
    if (expMs !== null && nowMs > expMs) {
      recordFailedAttempt_(email);
      return { ok: false, valid: false, status: 'invalid', error: GENERIC_AUTH_ERROR };
    }

    var activatedAtIso = activatedAtRaw || nowIso;
    var expiresAtIso = expMs !== null ? new Date(expMs).toISOString() : null;

    if (!boundEmail) {
      sheet.getRange(rowIdx, 2).setValue(sanitizeCell_(email, 160));
    }
    if (!activatedAtRaw) {
      sheet.getRange(rowIdx, 3).setValue(nowIso);
      activatedAtIso = nowIso;
    }
    // Jika belum ada tanggal_berakhir manual tetapi catatan memuat durasi (mis. [DURASI:365H])
    if (expMs === null && (!boundEmail || !activatedAtRaw)) {
      var durationDays = parseDurationDaysFromNotes_(notes);
      if (durationDays > 0) {
        var computedExpIso = new Date(nowMs + durationDays * 24 * 60 * 60 * 1000).toISOString();
        sheet.getRange(rowIdx, 4).setValue(computedExpIso);
        expiresAtIso = computedExpIso;
      }
    }

    SpreadsheetApp.flush();
    clearRateLimit_(email);
    return buildProTokenResponse_(codeHash, email, activatedAtIso, expiresAtIso, nowMs);
  } finally {
    lock.releaseLock();
  }
}

function handleVerify_(body) {
  var email = normalizeEmail_(body.email);
  var payload = verifySignedToken_(body.token);

  if (
    !payload ||
    !isValidEmail_(email) ||
    normalizeEmail_(payload.email) !== email ||
    typeof payload.code_hash !== 'string' ||
    !/^[a-f0-9]{64}$/.test(payload.code_hash)
  ) {
    return {
      ok: false,
      valid: false,
      status: 'invalid',
      error: 'Sesi lisensi Pro tidak sah. Aplikasi beralih ke Paket Gratis.',
    };
  }

  var codeHash = payload.code_hash;
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    siapkanSpreadsheetLisensi();
    var sheet = getLicensesSheet_();
    var found = findLicenseRowByHash_(sheet, codeHash);
    if (!found) {
      return {
        ok: false,
        valid: false,
        status: 'dicabut',
        error: 'Lisensi Pro tidak lagi aktif. Aplikasi beralih ke Paket Gratis.',
      };
    }

    var row = found.row;
    var boundEmail = normalizeEmail_(unsanitizeCell_(row[1]));
    var activatedAtRaw = unsanitizeCell_(row[2]).trim();
    var expiresRaw = row[3];
    var status = normalizeStatusValue_(row[4]);

    if (status !== 'aktif') {
      return {
        ok: false,
        valid: false,
        status: 'dicabut',
        error: 'Lisensi Pro Anda telah dicabut. Aplikasi beralih ke Paket Gratis.',
      };
    }

    if (!boundEmail || boundEmail !== email) {
      return {
        ok: false,
        valid: false,
        status: 'dicabut',
        error: 'Ikatan email lisensi telah berubah. Aplikasi beralih ke Paket Gratis.',
      };
    }

    var nowMs = Date.now();
    var expMs = parseExpiryDateMs_(expiresRaw);
    if (expMs !== null && nowMs > expMs) {
      return {
        ok: false,
        valid: false,
        status: 'expired',
        error: 'Masa aktif lisensi Pro telah berakhir. Aplikasi beralih ke Paket Gratis.',
      };
    }

    var expiresAtIso = expMs !== null ? new Date(expMs).toISOString() : null;
    return buildProTokenResponse_(codeHash, email, activatedAtRaw, expiresAtIso, nowMs);
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return jsonOut_({
    ok: true,
    service: 'JurnalE License',
    status: 'online',
  });
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? String(e.postData.contents) : '';
    if (!raw || raw.length > MAX_PAYLOAD_BYTES) {
      return jsonOut_({ ok: false, valid: false, status: 'invalid', error: GENERIC_AUTH_ERROR });
    }
    var body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonOut_({ ok: false, valid: false, status: 'invalid', error: GENERIC_AUTH_ERROR });
    }
    var action = typeof body.action === 'string' ? body.action.trim() : '';
    if (action === 'activate') {
      return jsonOut_(handleActivate_(body));
    }
    if (action === 'verify') {
      return jsonOut_(handleVerify_(body));
    }
    return jsonOut_({ ok: false, valid: false, status: 'invalid', error: GENERIC_AUTH_ERROR });
  } catch (err) {
    return jsonOut_({
      ok: false,
      valid: false,
      status: 'error',
      error: 'Server lisensi sedang sibuk. Coba lagi sesaat lagi.',
    });
  }
}

// ============================================================================
// FUNGSI & MENU KHUSUS PEMILIK APLIKASI (EDITOR APPS SCRIPT & SPREADSHEET)
// ============================================================================

/**
 * Buat kode lisensi baru beserta hash SHA-256 dan langsung simpan ke sheet "Licenses".
 * Jalankan dari editor Apps Script lalu buka menu "View -> Execution log" / "Log eksekusi"
 * untuk menyalin kode asli (spreadsheet hanya menyimpan hash SHA-256).
 *
 * @param {number} jumlah Jumlah kode (1 - 50)
 * @param {number} masaAktifHari Masa aktif setelah aktivasi pertama dalam hari (0 = selamanya)
 * @param {string} catatan Catatan pemilik (opsional)
 */
function buatKodeLisensiBaru(jumlah, masaAktifHari, catatan) {
  var count = Math.max(1, Math.min(50, Number(jumlah) || 1));
  var days = Math.max(0, Math.min(3650, Number(masaAktifHari) || 0));
  var baseNote = sanitizeCell_(catatan || 'Lisensi Pro JurnalE', 240);
  var fullNote = days > 0 ? baseNote + ' [DURASI:' + days + 'H]' : baseNote;

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    siapkanSpreadsheetLisensi();
    var sheet = getLicensesSheet_();
    var rows = [];
    var result = [];

    for (var i = 0; i < count; i++) {
      var code = generateReadableCode_();
      var hash = sha256Hex_(code);
      rows.push([hash, '', '', '', 'aktif', fullNote]);
      result.push({
        kode_asli: code,
        kode_hash: hash,
        masa_aktif: days > 0 ? days + ' hari sejak aktivasi pertama' : 'Selamanya',
      });
    }

    var startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, rows.length, LICENSE_HEADERS.length).setValues(rows);

    Logger.log('=== KODE LISENSI PRO BARU (SIMPAN BAIK-BAIK, HANYA HASH DISIMPAN DI SHEET) ===');
    for (var j = 0; j < result.length; j++) {
      Logger.log(
        (j + 1) +
          '. KODE: ' +
          result[j].kode_asli +
          ' | MASA AKTIF: ' +
          result[j].masa_aktif +
          ' | HASH: ' +
          result[j].kode_hash
      );
    }

    return result;
  } finally {
    lock.releaseLock();
  }
}

/** Pintasan cepat dari editor Apps Script: buat 1 kode Pro masa aktif 1 tahun (365 hari). */
function buatKode1Tahun() {
  return buatKodeLisensiBaru(1, 365, 'Paket Pro 1 Tahun');
}

/** Pintasan cepat dari editor Apps Script: buat 1 kode Pro aktif selamanya. */
function buatKodeSelamanya() {
  return buatKodeLisensiBaru(1, 0, 'Paket Pro Selamanya');
}

/**
 * Mencabut lisensi berdasarkan email_terikat, kode asli, atau kode_hash.
 */
function cabutLisensi(emailAtauKode, alasan) {
  var qRaw = String(emailAtauKode || '').trim();
  if (!qRaw) return false;
  var qLower = qRaw.toLowerCase();
  var qCodeHash = isValidCodeFormat_(qRaw.toUpperCase()) ? sha256Hex_(qRaw.toUpperCase()) : '';

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = getLicensesSheet_();
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return false;
    var rows = sheet.getRange(2, 1, lastRow - 1, LICENSE_HEADERS.length).getValues();
    var updated = false;
    var noteReason = sanitizeCell_(alasan || 'Dicabut pemilik', 240);

    for (var i = 0; i < rows.length; i++) {
      var hashVal = unsanitizeCell_(rows[i][0]).trim().toLowerCase();
      var emailVal = normalizeEmail_(unsanitizeCell_(rows[i][1]));
      if (hashVal === qLower || (qCodeHash && hashVal === qCodeHash) || (emailVal && emailVal === qLower)) {
        sheet.getRange(i + 2, 5).setValue('dicabut');
        if (noteReason) {
          sheet.getRange(i + 2, 6).setValue(noteReason);
        }
        updated = true;
      }
    }
    return updated;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Mengosongkan ikatan email lama (atau memindahkan ke email baru) agar lisensi bisa dipakai di akun baru.
 */
function pindahEmailLisensi(emailLamaAtauKode, emailBaru) {
  var qRaw = String(emailLamaAtauKode || '').trim();
  if (!qRaw) return { ok: false, error: 'Masukkan email lama, kode, atau kode_hash.' };
  var cleanNew = emailBaru ? normalizeEmail_(emailBaru) : '';
  if (cleanNew && !isValidEmail_(cleanNew)) {
    return { ok: false, error: 'Format email baru tidak valid.' };
  }
  var qLower = qRaw.toLowerCase();
  var qCodeHash = isValidCodeFormat_(qRaw.toUpperCase()) ? sha256Hex_(qRaw.toUpperCase()) : '';

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = getLicensesSheet_();
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return { ok: false, error: 'Belum ada data lisensi.' };
    var rows = sheet.getRange(2, 1, lastRow - 1, LICENSE_HEADERS.length).getValues();

    for (var i = 0; i < rows.length; i++) {
      var hashVal = unsanitizeCell_(rows[i][0]).trim().toLowerCase();
      var emailVal = normalizeEmail_(unsanitizeCell_(rows[i][1]));
      if (hashVal === qLower || (qCodeHash && hashVal === qCodeHash) || (emailVal && emailVal === qLower)) {
        sheet.getRange(i + 2, 2).setValue(cleanNew ? sanitizeCell_(cleanNew, 160) : '');
        sheet.getRange(i + 2, 6).setValue(
          sanitizeCell_(
            cleanNew
              ? 'Email dipindahkan ke ' + cleanNew + ' (' + new Date().toISOString().slice(0, 10) + ')'
              : 'Ikatan email direset (' + new Date().toISOString().slice(0, 10) + ')',
            240
          )
        );
        return { ok: true };
      }
    }
    return { ok: false, error: 'Lisensi tidak ditemukan.' };
  } finally {
    lock.releaseLock();
  }
}

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('JurnalE License')
      .addItem('1. Siapkan Sheet Licenses', 'menuSetupDatabase')
      .addItem('2. Buat Kode Pro Baru', 'menuGenerateLicenses')
      .addItem('3. Cabut Lisensi', 'menuRevokeLicense')
      .addItem('4. Reset / Pindahkan Email Terikat', 'menuTransferLicense')
      .addItem('5. Cek Status Kode', 'menuCheckCodeStatus')
      .addToUi();
  } catch (e) {
    // Abaikan jika dijalankan dari editor tanpa konteks UI
  }
}

function menuSetupDatabase() {
  siapkanSpreadsheetLisensi();
  SpreadsheetApp.getUi().alert(
    'Sheet "Licenses" pada Spreadsheet "JurnalE Licenses" dan kunci rahasia token di Script Properties sudah siap.'
  );
}

function menuGenerateLicenses() {
  var ui = SpreadsheetApp.getUi();
  var countRes = ui.prompt(
    'Buat Kode Lisensi Pro',
    'Masukkan jumlah kode yang ingin dibuat (1 - 50):',
    ui.ButtonSet.OK_CANCEL
  );
  if (countRes.getSelectedButton() !== ui.Button.OK) return;
  var count = Math.max(1, Math.min(50, parseInt(countRes.getResponseText(), 10) || 1));

  var daysRes = ui.prompt(
    'Masa Aktif (Hari)',
    'Masukkan jumlah hari setelah aktivasi pertama (misal 365 untuk 1 tahun, atau 0 untuk selamanya):',
    ui.ButtonSet.OK_CANCEL
  );
  if (daysRes.getSelectedButton() !== ui.Button.OK) return;
  var days = Math.max(0, parseInt(daysRes.getResponseText(), 10) || 0);

  var noteRes = ui.prompt('Catatan (opsional)', 'Misal nama penerima atau keterangan:', ui.ButtonSet.OK_CANCEL);
  var note = noteRes.getSelectedButton() === ui.Button.OK ? noteRes.getResponseText() : '';

  var issued = buatKodeLisensiBaru(count, days, note);
  var lines = issued.map(function (it) {
    return it.kode_asli + '   (' + it.masa_aktif + ')';
  });

  var html =
    '<div style="font-family:sans-serif;padding:12px;">' +
    '<h3 style="margin:0 0 8px;">Salin Kode Lisensi Pro (Tampil Sekali Saja)</h3>' +
    '<p style="font-size:12px;color:#b45309;margin:0 0 10px;">' +
    'Spreadsheet hanya menyimpan hash SHA-256. Segera salin kode berikut karena kode asli tidak disimpan di sheet.</p>' +
    '<textarea readonly style="width:100%;height:190px;font-family:monospace;font-size:13px;padding:8px;">' +
    escapeHtml_(lines.join('\n')) +
    '</textarea></div>';

  try {
    ui.showModalDialog(
      HtmlService.createHtmlOutput(html).setWidth(520).setHeight(320),
      'Kode Lisensi Pro Baru'
    );
  } catch (err) {
    ui.alert(
      'Kode Lisensi Pro Baru (Segera Salin)',
      lines.join('\n') +
        '\n\nCatatan: Spreadsheet hanya menyimpan hash SHA-256. Kode ini tidak dapat dilihat ulang.',
      ui.ButtonSet.OK
    );
  }
}

function menuRevokeLicense() {
  var ui = SpreadsheetApp.getUi();
  var res = ui.prompt(
    'Cabut Lisensi',
    'Masukkan email terikat, kode asli (JRN-...), atau kode_hash:',
    ui.ButtonSet.OK_CANCEL
  );
  if (res.getSelectedButton() !== ui.Button.OK) return;
  var query = String(res.getResponseText() || '').trim();
  if (!query) return;

  var reasonRes = ui.prompt('Catatan pencabutan (opsional):', ui.ButtonSet.OK_CANCEL);
  var reason =
    reasonRes.getSelectedButton() === ui.Button.OK ? reasonRes.getResponseText() : 'Dicabut pemilik';

  var ok = cabutLisensi(query, reason);
  ui.alert(ok ? 'Status lisensi berhasil diubah menjadi "dicabut".' : 'Lisensi tidak ditemukan.');
}

function menuTransferLicense() {
  var ui = SpreadsheetApp.getUi();
  var idRes = ui.prompt(
    'Reset / Pindahkan Email Terikat',
    'Masukkan email terikat lama, kode asli (JRN-...), atau kode_hash:',
    ui.ButtonSet.OK_CANCEL
  );
  if (idRes.getSelectedButton() !== ui.Button.OK) return;
  var query = String(idRes.getResponseText() || '').trim();
  if (!query) return;

  var newEmailRes = ui.prompt(
    'Email Google Baru (Opsional)',
    'Kosongkan untuk melepas ikatan email (agar guru mengaktifkan ulang di akun barunya), atau ketik email Google baru:',
    ui.ButtonSet.OK_CANCEL
  );
  if (newEmailRes.getSelectedButton() !== ui.Button.OK) return;

  var result = pindahEmailLisensi(query, newEmailRes.getResponseText());
  ui.alert(
    result.ok
      ? 'Ikatan email lisensi berhasil diperbarui.'
      : result.error || 'Gagal memperbarui ikatan email.'
  );
}

function menuCheckCodeStatus() {
  var ui = SpreadsheetApp.getUi();
  var res = ui.prompt(
    'Cek Status Kode Lisensi',
    'Masukkan kode lisensi (contoh: JRN-XXXX-XXXX-XXXX):',
    ui.ButtonSet.OK_CANCEL
  );
  if (res.getSelectedButton() !== ui.Button.OK) return;
  var code = normalizeCode_(res.getResponseText());
  if (!isValidCodeFormat_(code)) {
    ui.alert('Format kode tidak valid. Gunakan format JRN-XXXX-XXXX-XXXX.');
    return;
  }

  siapkanSpreadsheetLisensi();
  var sheet = getLicensesSheet_();
  var found = findLicenseRowByHash_(sheet, sha256Hex_(code));
  if (!found) {
    ui.alert(
      'Kode TIDAK DITEMUKAN di sheet "Licenses" pada Spreadsheet ini.\n\n' +
        'Pastikan kode dibuat di Spreadsheet ini dan tidak terhapus.'
    );
    return;
  }

  var row = found.row;
  ui.alert(
    'Kode DITEMUKAN (Baris ' +
      found.rowIndex +
      ')\n' +
      'Status: ' +
      normalizeStatusValue_(row[4]) +
      '\n' +
      'Email Terikat: ' +
      (unsanitizeCell_(row[1]).trim() || '(Belum terikat — siap diaktifkan)') +
      '\n' +
      'Tanggal Aktivasi: ' +
      (unsanitizeCell_(row[2]).trim() || '-') +
      '\n' +
      'Tanggal Berakhir: ' +
      (row[3] ? String(row[3]) : 'Selamanya') +
      '\n' +
      'Catatan: ' +
      (unsanitizeCell_(row[5]).trim() || '-')
  );
}
