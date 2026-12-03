/**
 * Akses sheet. Kolom selalu dibaca berdasarkan nama header di baris 1,
 * jadi urutan kolom di sheet boleh berubah.
 */

function db_sheet(kunci) {
  const def = SHEETS[kunci];
  const sh = SpreadsheetApp.getActive().getSheetByName(def.nama);
  if (!sh) throw new Error('Sheet "' + def.nama + '" belum ada. Jalankan setupSheets().');
  return sh;
}

function db_petaKolom_(kunci, headers) {
  const kol = {};
  headers.forEach(function (h, i) { if (h) kol[h] = i; });
  SHEETS[kunci].headers.forEach(function (h) {
    if (!(h in kol)) {
      throw new Error('Kolom "' + h + '" tidak ada di sheet "' + SHEETS[kunci].nama + '". Jalankan setupSheets().');
    }
  });
  return kol;
}

/** Hanya membaca baris header (murah, untuk menambah baris). */
function db_header(kunci) {
  const sh = db_sheet(kunci);
  const lebar = Math.max(sh.getLastColumn(), 1);
  const headers = sh.getRange(1, 1, 1, lebar).getValues()[0].map(function (h) { return String(h).trim(); });
  return { kunci: kunci, sheet: sh, headers: headers, kol: db_petaKolom_(kunci, headers) };
}

/**
 * Membaca seluruh isi sheet.
 * Baris data rows[i] berada di nomor baris sheet (i + 2). Baris kosong tetap ada di array.
 */
function db_baca(kunci) {
  const sh = db_sheet(kunci);
  const values = sh.getDataRange().getValues();
  const headers = (values[0] || []).map(function (h) { return String(h).trim(); });
  return { kunci: kunci, sheet: sh, headers: headers, kol: db_petaKolom_(kunci, headers), rows: values.slice(1) };
}

function db_barisKosong(row) {
  return row.every(function (c) { return c === '' || c === null; });
}

function db_keObjek(tabel, row) {
  const o = {};
  tabel.headers.forEach(function (h, i) { if (h) o[h] = row[i]; });
  return o;
}

/** Menambah satu baris. Kolom teks diformat '@' dulu agar 0 di depan tidak hilang. */
function db_tambah(kunci, obj) {
  const tabel = db_header(kunci);
  const row = tabel.headers.map(function (h) { return h in obj ? db_aman_(obj[h]) : ''; });
  const noBaris = tabel.sheet.getLastRow() + 1;
  db_formatTeks_(tabel, noBaris);
  tabel.sheet.getRange(noBaris, 1, 1, row.length).setValues([row]);
  return noBaris;
}

/** Memperbarui sebagian kolom pada satu baris (nomor baris sheet). */
function db_ubah(tabel, noBaris, perubahan) {
  db_formatTeks_(tabel, noBaris);
  Object.keys(perubahan).forEach(function (h) {
    if (!(h in tabel.kol)) throw new Error('Kolom tidak dikenal: ' + h);
    tabel.sheet.getRange(noBaris, tabel.kol[h] + 1).setValue(db_aman_(perubahan[h]));
  });
}

/**
 * Cegah formula injection: teks dari pengguna yang diawali = + - @ akan dijalankan Sheets
 * sebagai rumus (mis. =IMPORTXML(...) bisa mengirim isi sheet ke luar). Awali dengan '
 * agar disimpan sebagai teks biasa; getValues() tetap mengembalikan teks aslinya.
 */
function db_aman_(v) {
  return typeof v === 'string' && /^[=+\-@]/.test(v) && v.length > 1 ? "'" + v : v;
}

function db_formatTeks_(tabel, noBaris) {
  (SHEETS[tabel.kunci].teks || []).forEach(function (h) {
    if (h in tabel.kol) tabel.sheet.getRange(noBaris, tabel.kol[h] + 1).setNumberFormat('@');
  });
}

function db_log(pelaku, aksi, target, detail) {
  try {
    db_tambah('log', {
      waktu: new Date(),
      pelaku: pelaku || '',
      aksi: aksi,
      target: target || '',
      detail: typeof detail === 'string' ? detail : JSON.stringify(detail || ''),
    });
  } catch (err) {
    console.error('Gagal menulis log: ' + err);
  }
}

/** Menjalankan fn di dalam script lock. */
function db_denganLock(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(CONFIG.LOCK_TUNGGU_MS)) {
    throw new AppError('Server sedang sibuk. Coba lagi beberapa saat lagi.', 'SIBUK');
  }
  try {
    return fn();
  } finally {
    SpreadsheetApp.flush(); // tulis juga perubahan sebelum error (mis. hitungan salah sandi)
    lock.releaseLock();
  }
}
