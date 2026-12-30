/**
 * JurnalE — Backend Google Apps Script (Web App)
 *
 * Deployment WAJIB (satu proyek Apps Script untuk Google Drive pribadi Anda sendiri):
 * - Execute as (Jalankan sebagai): Me (Saya)
 * - Who has access (Siapa yang memiliki akses): Anyone (Siapa saja)
 *
 * CATATAN KEAMANAN:
 * - JANGAN bagikan URL /exec pribadi Anda ke orang lain, karena skrip ini
 *   terhubung langsung ke folder "JurnalE" dan spreadsheet "Database JurnalE"
 *   di Google Drive milik Anda sendiri.
 * - Setiap guru men-deploy salinan Code.gs di akun Google masing-masing agar
 *   data tetap 100% terpisah dan privat.
 * - Pengaturan "Anyone (Siapa saja)" wajib agar browser tidak terblokir CORS
 *   saat aplikasi web mengirim data ke Google Apps Script.
 */

const FOLDER_NAME = 'JurnalE';
const SPREADSHEET_NAME = 'Database JurnalE';
const PROP_FOLDER_ID = 'JURNALE_FOLDER_ID';
const PROP_SHEET_ID = 'JURNALE_SPREADSHEET_ID';
const MAX_PAYLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_BULK_RECORDS = 500;
const MAX_CELL_LENGTH = 45000;

const ALLOWED_ACTIONS = {
  ping: true,
  getBootstrap: true,
  saveRecord: true,
  deleteRecord: true,
  bulkSave: true,
  importStudents: true,
  getSpreadsheetInfo: true,
  uploadPhoto: true,
};

const SHEET_SCHEMAS = {
  Profil: [
    'id',
    'nama_lengkap',
    'nama_panggilan',
    'jenis_kelamin',
    'nama_sekolah',
    'mata_pelajaran',
    'tema',
    'mode_gelap',
    'updated_at',
  ],
  Kelas: [
    'id',
    'nama_kelas',
    'tingkat',
    'rombel',
    'tahun_ajaran',
    'keterangan',
    'created_at',
    'updated_at',
  ],
  Siswa: [
    'id',
    'kelas_id',
    'nis',
    'nisn',
    'nama',
    'jenis_kelamin',
    'tanggal_lahir',
    'nama_orang_tua',
    'no_hp_orang_tua',
    'alamat',
    'status',
    'created_at',
    'updated_at',
  ],
  Jadwal: [
    'id',
    'hari',
    'jam_mulai',
    'jam_selesai',
    'kelas_id',
    'mata_pelajaran',
    'ruangan',
    'alarm_menit_sebelum',
    'alarm_aktif',
    'keterangan',
    'created_at',
    'updated_at',
  ],
  Absensi: [
    'id',
    'tanggal',
    'kelas_id',
    'mata_pelajaran',
    'siswa_id',
    'status',
    'keterangan',
    'created_at',
    'updated_at',
  ],
  Nilai: [
    'id',
    'kelas_id',
    'mata_pelajaran',
    'semester',
    'tahun_ajaran',
    'jenis',
    'judul',
    'tanggal',
    'siswa_id',
    'nilai',
    'created_at',
    'updated_at',
  ],
  Jurnal: [
    'id',
    'tanggal',
    'kelas_id',
    'mata_pelajaran',
    'jam_ke',
    'materi',
    'kegiatan',
    'catatan',
    'tindak_lanjut',
    'created_at',
    'updated_at',
  ],
  Ekstrakurikuler: [
    'id',
    'nama_kegiatan',
    'hari',
    'jam_mulai',
    'jam_selesai',
    'tempat',
    'keterangan',
    'created_at',
    'updated_at',
  ],
  AbsensiEkstra: [
    'id',
    'tanggal',
    'kegiatan_id',
    'siswa_id',
    'status',
    'keterangan',
    'created_at',
    'updated_at',
  ],
  Pengingat: [
    'id',
    'judul',
    'catatan',
    'tanggal',
    'jam',
    'pengulangan',
    'aktif',
    'created_at',
    'updated_at',
  ],
  WaliKelas: [
    'id',
    'kelas_id',
    'tahun_ajaran',
    'nama_wali',
    'keterangan',
    'created_at',
    'updated_at',
  ],
  CatatanWali: [
    'id',
    'tanggal',
    'kelas_id',
    'siswa_id',
    'kategori',
    'catatan',
    'tindak_lanjut',
    'status_tindak_lanjut',
    'created_at',
    'updated_at',
  ],
  KunjunganOrangTua: [
    'id',
    'tanggal',
    'kelas_id',
    'siswa_id',
    'jenis',
    'hasil',
    'tindak_lanjut',
    'created_at',
    'updated_at',
  ],
  CatatanRapor: [
    'id',
    'kelas_id',
    'siswa_id',
    'semester',
    'tahun_ajaran',
    'catatan',
    'created_at',
    'updated_at',
  ],
  Pengaturan: ['kunci', 'nilai', 'updated_at'],
};

function getPrimaryKey_(sheetName) {
  return sheetName === 'Pengaturan' ? 'kunci' : 'id';
}

function jsonResponse_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function okResponse_(data, message) {
  const res = { ok: true, data: data };
  if (message) res.message = message;
  return jsonResponse_(res);
}

function errResponse_(errorMessage) {
  return jsonResponse_({ ok: false, error: errorMessage });
}

function sanitizeCellForSheet_(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return isFinite(value) ? value : '';
  if (typeof value === 'object') {
    const serialized = JSON.stringify(value);
    return serialized.slice(0, MAX_CELL_LENGTH);
  }
  const str = String(value).slice(0, MAX_CELL_LENGTH);
  // Cegah formula injection pada Google Sheets / Excel
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function normalizeReadValue_(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value;
}

function isValidSheet_(sheetName) {
  return (
    typeof sheetName === 'string' &&
    Object.prototype.hasOwnProperty.call(SHEET_SCHEMAS, sheetName)
  );
}

function parseTimestamp_(iso) {
  if (!iso) return 0;
  const ms = Date.parse(String(iso));
  return isNaN(ms) ? 0 : ms;
}

function getOrCreateFolder_(props) {
  try {
    const savedFolderId = props.getProperty(PROP_FOLDER_ID);
    if (savedFolderId) {
      try {
        const folder = DriveApp.getFolderById(savedFolderId);
        if (folder && !folder.isTrashed()) {
          return folder;
        }
      } catch (e) {
        // Folder mungkin telah dihapus atau akses dicabut
      }
    }

    // Cari folder JurnalE yang mungkin sudah dibuat oleh skrip ini
    const existing = DriveApp.getFoldersByName(FOLDER_NAME);
    while (existing.hasNext()) {
      const f = existing.next();
      if (!f.isTrashed()) {
        props.setProperty(PROP_FOLDER_ID, f.getId());
        return f;
      }
    }

    const newFolder = DriveApp.createFolder(FOLDER_NAME);
    props.setProperty(PROP_FOLDER_ID, newFolder.getId());
    return newFolder;
  } catch (driveErr) {
    // Jika scope hanya drive.file / spreadsheets tanpa drive penuh, lewati pembuatan folder
    return null;
  }
}

function ensureSchema_(ss) {
  const sheetNames = Object.keys(SHEET_SCHEMAS);
  for (let i = 0; i < sheetNames.length; i++) {
    const name = sheetNames[i];
    const requiredCols = SHEET_SCHEMAS[name];
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
      sheet.getRange(1, 1, 1, requiredCols.length).setValues([requiredCols]);
      sheet.setFrozenRows(1);
    } else {
      const lastCol = Math.max(sheet.getLastColumn(), 1);
      const headerRow = sheet
        .getRange(1, 1, 1, lastCol)
        .getValues()[0]
        .map(function (c) {
          return String(c || '').trim();
        });
      const missing = [];
      for (let j = 0; j < requiredCols.length; j++) {
        if (headerRow.indexOf(requiredCols[j]) === -1) {
          missing.push(requiredCols[j]);
        }
      }
      if (headerRow.length === 1 && headerRow[0] === '') {
        sheet.getRange(1, 1, 1, requiredCols.length).setValues([requiredCols]);
        sheet.setFrozenRows(1);
      } else if (missing.length > 0) {
        const startCol = headerRow.length + 1;
        sheet.getRange(1, startCol, 1, missing.length).setValues([missing]);
      }
    }
  }

  // Hapus sheet default "Sheet1" bila kosong dan sudah ada sheet JurnalE
  const defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
    try {
      ss.deleteSheet(defaultSheet);
    } catch (e) {
      // Abaikan jika tidak bisa dihapus
    }
  }
}

function getOrCreateSpreadsheet_() {
  const props = PropertiesService.getUserProperties();
  const savedSheetId = props.getProperty(PROP_SHEET_ID);
  let recreated = false;

  if (savedSheetId) {
    try {
      let trashed = false;
      try {
        const file = DriveApp.getFileById(savedSheetId);
        trashed = Boolean(file && file.isTrashed());
      } catch (driveCheckErr) {
        // Jika DriveApp tidak tersedia karena batas scope, tetap buka langsung lewat SpreadsheetApp
        trashed = false;
      }
      if (!trashed) {
        const ss = SpreadsheetApp.openById(savedSheetId);
        ensureSchema_(ss);
        return { ss: ss, recreated: false };
      }
      recreated = true;
    } catch (e) {
      recreated = true;
    }
  }

  const folder = getOrCreateFolder_(props);

  // Cek apakah di dalam folder sudah ada "Database JurnalE" yang tidak terhapus
  if (!recreated && folder) {
    try {
      const files = folder.getFilesByName(SPREADSHEET_NAME);
      while (files.hasNext()) {
        const f = files.next();
        if (!f.isTrashed() && f.getMimeType() === MimeType.GOOGLE_SHEETS) {
          const ssFound = SpreadsheetApp.openById(f.getId());
          props.setProperty(PROP_SHEET_ID, f.getId());
          ensureSchema_(ssFound);
          return { ss: ssFound, recreated: false };
        }
      }
    } catch (findErr) {
      // Lanjut buat spreadsheet baru
    }
  }

  // Buat spreadsheet baru di Drive milik guru sendiri
  const ssNew = SpreadsheetApp.create(SPREADSHEET_NAME);
  if (folder) {
    try {
      const newFile = DriveApp.getFileById(ssNew.getId());
      newFile.moveTo(folder);
    } catch (moveErr) {
      // Spreadsheet tetap tersimpan di root Google Drive bila izin pindah folder tidak aktif
    }
  }
  props.setProperty(PROP_SHEET_ID, ssNew.getId());
  ensureSchema_(ssNew);

  return { ss: ssNew, recreated: recreated };
}

function readSheetRows_(ss, sheetName) {
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];

  const values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = values[0].map(function (h) {
    return String(h || '').trim();
  });
  const pk = getPrimaryKey_(sheetName);
  const pkIdx = headers.indexOf(pk);
  const rows = [];

  for (let r = 1; r < values.length; r++) {
    const rowArr = values[r];
    if (pkIdx >= 0 && (rowArr[pkIdx] === '' || rowArr[pkIdx] === null || rowArr[pkIdx] === undefined)) {
      continue;
    }
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!key) continue;
      obj[key] = normalizeReadValue_(rowArr[c]);
    }
    rows.push(obj);
  }
  return rows;
}

function upsertBatchToSheet_(ss, sheetName, incomingRecords) {
  if (!isValidSheet_(sheetName)) {
    throw new Error('Nama tabel tidak diizinkan.');
  }
  if (!incomingRecords || incomingRecords.length === 0) {
    return { saved: 0, skipped: 0 };
  }

  const sheet = ss.getSheetByName(sheetName);
  const cols = SHEET_SCHEMAS[sheetName];
  const pk = getPrimaryKey_(sheetName);

  const lastRow = sheet.getLastRow();
  const lastCol = Math.max(sheet.getLastColumn(), cols.length);
  const values =
    lastRow >= 1
      ? sheet.getRange(1, 1, lastRow, lastCol).getValues()
      : [cols.slice()];

  const headers = values[0].map(function (h) {
    return String(h || '').trim();
  });
  // Pastikan semua kolom schema ada di headers array
  for (let i = 0; i < cols.length; i++) {
    if (headers.indexOf(cols[i]) === -1) {
      headers.push(cols[i]);
    }
  }
  const pkIdx = headers.indexOf(pk);
  const updatedIdx = headers.indexOf('updated_at');

  const existingIndexById = {};
  const dataRows = [];
  for (let r = 1; r < values.length; r++) {
    const row = values[r].slice();
    while (row.length < headers.length) row.push('');
    const rowKey = String(row[pkIdx] || '').trim();
    if (!rowKey) continue;
    existingIndexById[rowKey] = dataRows.length;
    dataRows.push(row);
  }

  let saved = 0;
  let skipped = 0;
  const nowIso = new Date().toISOString();

  for (let k = 0; k < incomingRecords.length; k++) {
    const rec = incomingRecords[k];
    if (!rec || typeof rec !== 'object') {
      skipped++;
      continue;
    }
    const keyVal = String(rec[pk] || '').trim();
    if (!keyVal) {
      skipped++;
      continue;
    }

    const incomingTs = parseTimestamp_(rec.updated_at || nowIso);

    if (Object.prototype.hasOwnProperty.call(existingIndexById, keyVal)) {
      const idx = existingIndexById[keyVal];
      const existingRow = dataRows[idx];
      const existingTs = updatedIdx >= 0 ? parseTimestamp_(existingRow[updatedIdx]) : 0;

      // Resolusi konflik: updated_at terbaru yang menang
      if (incomingTs >= existingTs) {
        const mergedRow = existingRow.slice();
        for (let c = 0; c < headers.length; c++) {
          const h = headers[c];
          if (Object.prototype.hasOwnProperty.call(rec, h)) {
            mergedRow[c] = sanitizeCellForSheet_(rec[h]);
          }
        }
        if (updatedIdx >= 0 && !rec.updated_at) {
          mergedRow[updatedIdx] = nowIso;
        }
        dataRows[idx] = mergedRow;
        saved++;
      } else {
        skipped++;
      }
    } else {
      const newRow = new Array(headers.length).fill('');
      for (let c = 0; c < headers.length; c++) {
        const h = headers[c];
        if (Object.prototype.hasOwnProperty.call(rec, h)) {
          newRow[c] = sanitizeCellForSheet_(rec[h]);
        }
      }
      if (headers.indexOf('created_at') >= 0 && !rec.created_at) {
        newRow[headers.indexOf('created_at')] = nowIso;
      }
      if (updatedIdx >= 0 && !rec.updated_at) {
        newRow[updatedIdx] = nowIso;
      }
      existingIndexById[keyVal] = dataRows.length;
      dataRows.push(newRow);
      saved++;
    }
  }

  const allValues = [headers].concat(dataRows);
  sheet.clearContents();
  sheet.getRange(1, 1, allValues.length, headers.length).setValues(allValues);
  sheet.setFrozenRows(1);

  return { saved: saved, skipped: skipped };
}

function deleteRecordFromSheet_(ss, sheetName, targetId) {
  if (!isValidSheet_(sheetName)) {
    throw new Error('Nama tabel tidak diizinkan.');
  }
  const key = String(targetId || '').trim();
  if (!key) {
    throw new Error('ID data wajib diisi.');
  }

  const sheet = ss.getSheetByName(sheetName);
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) {
    return { deleted: false };
  }

  const values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = values[0].map(function (h) {
    return String(h || '').trim();
  });
  const pk = getPrimaryKey_(sheetName);
  const pkIdx = headers.indexOf(pk);
  if (pkIdx < 0) return { deleted: false };

  const kept = [values[0]];
  let deleted = false;
  for (let r = 1; r < values.length; r++) {
    if (String(values[r][pkIdx] || '').trim() === key) {
      deleted = true;
    } else {
      kept.push(values[r]);
    }
  }

  if (deleted) {
    sheet.clearContents();
    sheet.getRange(1, 1, kept.length, headers.length).setValues(kept);
    sheet.setFrozenRows(1);
  }
  return { deleted: deleted };
}

function getSpreadsheetInfoData_(ss, recreated) {
  return {
    spreadsheetId: ss.getId(),
    spreadsheetName: ss.getName(),
    spreadsheetUrl: ss.getUrl(),
    folderName: FOLDER_NAME,
    recreated: Boolean(recreated),
    userEmail: '',
    updatedAt: new Date().toISOString(),
  };
}

function uploadPhotoToDrive_(payload) {
  const rawBase64 = String(payload.base64Data || '');
  const cleanedBase64 = rawBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
  if (!cleanedBase64 || cleanedBase64.length > 2 * 1024 * 1024) {
    throw new Error('Ukuran foto terlalu besar atau tidak valid.');
  }

  const rawMime = String(payload.mimeType || 'image/jpeg').toLowerCase();
  const mimeType =
    rawMime === 'image/png' || rawMime === 'image/webp' ? rawMime : 'image/jpeg';
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const safeName =
    String(payload.fileName || 'jurnal-' + new Date().getTime())
      .replace(/[^a-zA-Z0-9_.-]+/g, '-')
      .slice(0, 80) +
    '.' +
    ext;

  const bytes = Utilities.base64Decode(cleanedBase64);
  const blob = Utilities.newBlob(bytes, mimeType, safeName);

  const props = PropertiesService.getUserProperties();
  const rootFolder = getOrCreateFolder_(props);
  let targetFolder = rootFolder;

  if (rootFolder) {
    try {
      const requestedSub = String(payload.folderName || '').trim();
      const subName = requestedSub === 'Foto Profil' ? 'Foto Profil' : 'Foto Jurnal';
      const subs = rootFolder.getFoldersByName(subName);
      if (subs.hasNext()) {
        const existingSub = subs.next();
        if (!existingSub.isTrashed()) targetFolder = existingSub;
      } else {
        targetFolder = rootFolder.createFolder(subName);
      }
    } catch (subErr) {
      targetFolder = rootFolder;
    }
  }

  const file = targetFolder ? targetFolder.createFile(blob) : DriveApp.createFile(blob);
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (shareErr) {
    // Domain sekolah tertentu melarang sharing publik; file tetap tersimpan aman di Drive pribadi guru
  }

  const fileId = file.getId();
  return {
    fileId: fileId,
    viewUrl: 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w1200',
    webViewLink: file.getUrl(),
  };
}

function doGet() {
  return okResponse_(
    { service: 'JurnalE Backend', version: '1.4' },
    'Backend JurnalE v1.4 aktif. Gunakan metode POST untuk mengakses data.'
  );
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return errResponse_('Permintaan kosong. Silakan coba lagi.');
    }
    const rawBody = e.postData.contents;
    if (rawBody.length > MAX_PAYLOAD_BYTES) {
      return errResponse_('Ukuran data terlalu besar. Kirim secara bertahap.');
    }

    let req;
    try {
      req = JSON.parse(rawBody);
    } catch (parseErr) {
      return errResponse_('Format data tidak valid.');
    }

    const action = req && req.action ? String(req.action) : '';
    const payload = req && req.payload && typeof req.payload === 'object' ? req.payload : {};

    if (!Object.prototype.hasOwnProperty.call(ALLOWED_ACTIONS, action)) {
      return errResponse_('Perintah tidak dikenali atau tidak diizinkan.');
    }

    if (action === 'ping') {
      const dbPing = getOrCreateSpreadsheet_();
      return okResponse_(
        getSpreadsheetInfoData_(dbPing.ss, dbPing.recreated),
        dbPing.recreated
          ? 'File Database JurnalE sebelumnya terhapus, sistem telah membuat ulang file baru di Google Drive Anda.'
          : 'Koneksi ke Google Drive berhasil.'
      );
    }

    if (action === 'getSpreadsheetInfo') {
      const dbInfo = getOrCreateSpreadsheet_();
      return okResponse_(getSpreadsheetInfoData_(dbInfo.ss, dbInfo.recreated));
    }

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(15000)) {
      return errResponse_(
        'Sedang ada proses penyimpanan lain. Silakan coba kembali beberapa detik lagi.'
      );
    }

    try {
      const db = getOrCreateSpreadsheet_();
      const ss = db.ss;
      const recreatedMsg = db.recreated
        ? 'File Database JurnalE sebelumnya tidak ditemukan/terhapus. JurnalE telah membuat ulang spreadsheet baru di folder JurnalE pada Google Drive Anda.'
        : undefined;

      if (action === 'getBootstrap') {
        const sheetsData = {};
        const names = Object.keys(SHEET_SCHEMAS);
        for (let i = 0; i < names.length; i++) {
          sheetsData[names[i]] = readSheetRows_(ss, names[i]);
        }
        return okResponse_(
          {
            spreadsheet: getSpreadsheetInfoData_(ss, db.recreated),
            sheets: sheetsData,
          },
          recreatedMsg
        );
      }

      if (action === 'saveRecord') {
        const sheetName = String(payload.sheet || '');
        if (!isValidSheet_(sheetName)) {
          return errResponse_('Nama tabel tidak diizinkan.');
        }
        if (!payload.record || typeof payload.record !== 'object') {
          return errResponse_('Data yang disimpan tidak valid.');
        }
        const pk = getPrimaryKey_(sheetName);
        if (!payload.record[pk]) {
          return errResponse_('ID data wajib diisi.');
        }
        const result = upsertBatchToSheet_(ss, sheetName, [payload.record]);
        return okResponse_(result, recreatedMsg || 'Data berhasil disimpan ke Google Drive.');
      }

      if (action === 'deleteRecord') {
        const sheetName = String(payload.sheet || '');
        if (!isValidSheet_(sheetName)) {
          return errResponse_('Nama tabel tidak diizinkan.');
        }
        const delId = payload.id || payload.kunci;
        if (!delId) {
          return errResponse_('ID data yang akan dihapus tidak ditemukan.');
        }
        const delResult = deleteRecordFromSheet_(ss, sheetName, delId);
        return okResponse_(delResult, recreatedMsg || 'Data berhasil dihapus dari Google Drive.');
      }

      if (action === 'bulkSave') {
        const ops = Array.isArray(payload.operations) ? payload.operations : [];
        if (ops.length > MAX_BULK_RECORDS) {
          return errResponse_('Jumlah data sinkronisasi melebihi batas satu kali kirim.');
        }

        const upsertsBySheet = {};
        const deletesBySheet = {};

        for (let i = 0; i < ops.length; i++) {
          const op = ops[i];
          if (!op || typeof op !== 'object') continue;
          const sName = String(op.sheet || '');
          if (!isValidSheet_(sName)) continue;

          if (op.type === 'delete') {
            if (!deletesBySheet[sName]) deletesBySheet[sName] = [];
            if (op.id) deletesBySheet[sName].push(String(op.id));
          } else if (op.type === 'save' && op.record && typeof op.record === 'object') {
            if (!upsertsBySheet[sName]) upsertsBySheet[sName] = [];
            upsertsBySheet[sName].push(op.record);
          }
        }

        const summary = { saved: 0, skipped: 0, deleted: 0 };
        const upsertSheets = Object.keys(upsertsBySheet);
        for (let u = 0; u < upsertSheets.length; u++) {
          const sName = upsertSheets[u];
          const r = upsertBatchToSheet_(ss, sName, upsertsBySheet[sName]);
          summary.saved += r.saved;
          summary.skipped += r.skipped;
        }

        const deleteSheets = Object.keys(deletesBySheet);
        for (let d = 0; d < deleteSheets.length; d++) {
          const sName = deleteSheets[d];
          const ids = deletesBySheet[sName];
          for (let j = 0; j < ids.length; j++) {
            const dr = deleteRecordFromSheet_(ss, sName, ids[j]);
            if (dr.deleted) summary.deleted++;
          }
        }

        return okResponse_(
          {
            summary: summary,
            spreadsheet: getSpreadsheetInfoData_(ss, db.recreated),
          },
          recreatedMsg || 'Sinkronisasi berhasil.'
        );
      }

      if (action === 'importStudents') {
        const students = Array.isArray(payload.students) ? payload.students : [];
        if (students.length === 0) {
          return errResponse_('Tidak ada data siswa untuk diimpor.');
        }
        if (students.length > MAX_BULK_RECORDS) {
          return errResponse_('Maksimal 500 siswa dalam satu kali impor.');
        }
        const resImport = upsertBatchToSheet_(ss, 'Siswa', students);
        return okResponse_(
          resImport,
          recreatedMsg || 'Data siswa berhasil diimpor ke Google Drive.'
        );
      }

      if (action === 'uploadPhoto') {
        const uploaded = uploadPhotoToDrive_(payload);
        return okResponse_(uploaded, 'Foto berhasil diunggah ke folder Foto Jurnal di Google Drive.');
      }

      return errResponse_('Perintah tidak dapat diproses.');
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    const detail = err && err.message ? String(err.message).slice(0, 180) : '';
    return errResponse_(
      detail
        ? 'Kendala Google Drive: ' + detail
        : 'Kendala Google Drive tanpa detail. Pastikan izin spreadsheets dan drive sudah disetujui pada deployment versi terbaru.'
    );
  }
}
