/**
 * TAHAP 1 — Struktur sheet.
 *
 * Jalankan setupSheets() sekali dari editor Apps Script (pilih fungsi → Jalankan).
 * Aman dijalankan berulang:
 *  - sheet yang belum ada dibuat beserta header-nya;
 *  - sheet yang sudah ada TIDAK dihapus isinya; kolom yang kurang ditambahkan di ujung kanan;
 *  - kolom teks (HP, NPSN, no. anggota, dll.) diformat Teks biasa.
 * Hasilnya ditulis di Log eksekusi.
 */
function setupSheets() {
  const ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetTimeZone(CONFIG.ZONA_WAKTU);
  const laporan = [];

  Object.keys(SHEETS).forEach(function (kunci) {
    const def = SHEETS[kunci];
    let sh = ss.getSheetByName(def.nama);

    if (!sh) {
      sh = ss.insertSheet(def.nama);
      sh.getRange(1, 1, 1, def.headers.length).setValues([def.headers]);
      laporan.push('[BARU] ' + def.nama);
    } else {
      const lebar = Math.max(sh.getLastColumn(), 1);
      const ada = sh.getRange(1, 1, 1, lebar).getValues()[0].map(function (h) { return String(h).trim(); });
      const kosong = ada.every(function (h) { return h === ''; });
      if (kosong) {
        sh.getRange(1, 1, 1, def.headers.length).setValues([def.headers]);
        laporan.push('[HEADER DITULIS] ' + def.nama);
      } else {
        const kurang = def.headers.filter(function (h) { return ada.indexOf(h) === -1; });
        if (kurang.length) {
          sh.getRange(1, ada.length + 1, 1, kurang.length).setValues([kurang]);
          laporan.push('[KOLOM DITAMBAH] ' + def.nama + ': ' + kurang.join(', '));
        } else {
          laporan.push('[OK] ' + def.nama);
        }
        const asing = ada.filter(function (h) { return h && def.headers.indexOf(h) === -1; });
        if (asing.length) laporan.push('   catatan: kolom tambahan diabaikan sistem: ' + asing.join(', '));
      }
    }

    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, sh.getLastColumn()).setFontWeight('bold');
    formatKolomTeks_(sh, def);
  });

  isiCounterAwal_();

  console.log(laporan.join('\n'));
  return laporan;
}

function formatKolomTeks_(sh, def) {
  if (!def.teks || !def.teks.length) return;
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
  def.teks.forEach(function (nama) {
    const i = headers.indexOf(nama);
    if (i === -1) return;
    sh.getRange(2, i + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@');
  });
}

function isiCounterAwal_() {
  const tabel = db_baca('counter');
  const sudahAda = tabel.rows.some(function (r) { return r[tabel.kol.kunci] === COUNTER_ANGGOTA; });
  if (!sudahAda) db_tambah('counter', { kunci: COUNTER_ANGGOTA, nilai: 0 });
}

/**
 * Memeriksa isi sheet wilayah & sekolah setelah diisi. Jalankan dari editor.
 * Melaporkan baris yang tidak lengkap atau sekolah yang lokasinya tidak ada di sheet wilayah.
 */
function periksaDataReferensi() {
  REF_PETA_SEKOLAH_ = null;
  const w = db_baca('wilayah');
  const lokasi = {};
  const masalah = [];
  w.rows.forEach(function (r, i) {
    if (db_barisKosong(r)) return;
    const ws = rapikanTeks(r[w.kol.wilayah_sudin]);
    const kec = rapikanTeks(r[w.kol.kecamatan]);
    const kel = rapikanTeks(r[w.kol.kelurahan]);
    if (!ws || !kec || !kel) masalah.push('wilayah baris ' + (i + 2) + ': wilayah_sudin/kecamatan/kelurahan kosong');
    lokasi[kunciTeks(ws) + '|' + kunciTeks(kec) + '|' + kunciTeks(kel)] = true;
    lokasi[kunciTeks(ws) + '|' + kunciTeks(kec)] = true;
  });

  const s = db_baca('sekolah');
  const npsnTerpakai = {};
  s.rows.forEach(function (r, i) {
    if (db_barisKosong(r)) return;
    const baris = 'sekolah baris ' + (i + 2);
    const npsn = String(r[s.kol.npsn]).trim();
    if (!/^\d{8}$/.test(npsn)) masalah.push(baris + ': NPSN "' + npsn + '" bukan 8 digit');
    if (npsnTerpakai[npsn]) masalah.push(baris + ': NPSN ' + npsn + ' ganda (juga di baris ' + npsnTerpakai[npsn] + ')');
    npsnTerpakai[npsn] = i + 2;
    if (!rapikanTeks(r[s.kol.nama_sekolah])) masalah.push(baris + ': nama_sekolah kosong');
    const status = kunciTeks(r[s.kol.status]);
    if (status !== 'negeri' && status !== 'swasta') masalah.push(baris + ': status harus Negeri atau Swasta');
    const k = kunciTeks(r[s.kol.wilayah_sudin]) + '|' + kunciTeks(r[s.kol.kecamatan]);
    const kel = kunciTeks(r[s.kol.kelurahan]);
    if (!lokasi[k]) masalah.push(baris + ': wilayah_sudin + kecamatan tidak ada di sheet wilayah');
    else if (kel && !lokasi[k + '|' + kel]) masalah.push(baris + ': kelurahan tidak ada di sheet wilayah');
  });

  // Anggota yang NPSN-nya tidak ada (lagi) di sheet sekolah
  const a = db_baca('anggota');
  a.rows.forEach(function (r, i) {
    if (db_barisKosong(r)) return;
    const npsn = String(r[a.kol.npsn]).trim();
    if (npsn && !npsnTerpakai[npsn]) {
      masalah.push('anggota baris ' + (i + 2) + ' (' + r[a.kol.no_anggota] + '): NPSN ' + npsn +
        ' tidak ada di sheet sekolah. Kembalikan sekolahnya (boleh aktif = FALSE) atau koreksi NPSN anggota.');
    }
  });

  console.log(masalah.length ? masalah.join('\n') : 'Data referensi OK.');
  ref_hapusCache();
  return masalah;
}
