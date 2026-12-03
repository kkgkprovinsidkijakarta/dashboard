/**
 * Impor data pengurus wilayah/kecamatan dari file Excel "BANK DATA PENGURUS …" di satu folder Drive.
 *
 * 1. siapkanImporPengurus()  — baca semua file di folder → sheet `impor_pengurus` (TIDAK mengubah anggota).
 *    Hanya kolom JABATAN, NAMA LENGKAP, UNIT KERJA, NO HP, EMAIL yang dibaca. NIK/NIP/NRK tidak dibaca.
 * 2. Periksa sheet `impor_pengurus`. Boleh memperbaiki kolom `hp`, `email`, atau `npsn` langsung di sana.
 * 3. terapkanImporPengurus() — baris yang valid dipindahkan ke sheet `anggota`.
 * 4. Jalankan lengkapiAnggotaManual() seperti biasa (nomor anggota, sandi awal, status aktif).
 *
 * Menjalankan ulang langkah 1 MENIMPA sheet `impor_pengurus` (perbaikan manual di sana hilang);
 * perbaikan yang permanen sebaiknya di file Excel sumbernya.
 */

const STATUS_IMPOR = {
  SIAP: 'SIAP',
  SUDAH: 'SUDAH ANGGOTA',
  GANDA: 'GANDA',
  TANPA_HP: 'TANPA HP',
  SEKOLAH: 'SEKOLAH TIDAK COCOK',
  DIIMPOR: 'DIIMPOR',
};

// ---------- Fungsi editor ----------

function siapkanImporPengurus() {
  const ID_FOLDER = 'ISI-ID-FOLDER'; // bagian setelah /folders/ pada link folder Drive
  if (ID_FOLDER.indexOf('ISI-') === 0) throw new Error('Isi dulu ID_FOLDER di fungsi siapkanImporPengurus.');

  const folder = DriveApp.getFolderById(ID_FOLDER);
  const iter = folder.getFiles();
  const semua = [];
  const ringkas = [];
  while (iter.hasNext()) {
    const f = iter.next();
    const nama = f.getName();
    if (/^copy of /i.test(nama) || /^salinan /i.test(nama)) { ringkas.push('[DILEWATI] ' + nama + ' (salinan)'); continue; }
    const mime = f.getMimeType();
    let ss = null, idSementara = null;
    try {
      if (mime === MimeType.GOOGLE_SHEETS) {
        ss = SpreadsheetApp.openById(f.getId());
      } else if (mime === MimeType.MICROSOFT_EXCEL || /\.xlsx?$/i.test(nama)) {
        // Ubah Excel menjadi Google Sheet sementara (layanan lanjutan Drive v3)
        const salinan = Drive.Files.copy({ name: 'sementara-impor-' + nama, mimeType: MimeType.GOOGLE_SHEETS }, f.getId());
        idSementara = salinan.id;
        ss = SpreadsheetApp.openById(idSementara);
      } else {
        ringkas.push('[DILEWATI] ' + nama + ' (bukan spreadsheet)');
        continue;
      }
      let jumlah = 0;
      ss.getSheets().forEach(function (sh) {
        const rec = impor_uraiSheet_(sh.getDataRange().getValues(), sh.getName(), nama);
        jumlah += rec.length;
        Array.prototype.push.apply(semua, rec);
      });
      ringkas.push('[DIBACA] ' + nama + ': ' + jumlah + ' baris berisi nama');
    } finally {
      if (idSementara) Drive.Files.remove(idSementara);
    }
  }

  const hasil = impor_proses_(semua, ref_petaSekolah(), db_baca('anggota'));
  impor_tulisStaging_(hasil);

  const hitung = {};
  hasil.forEach(function (h) { hitung[h.status] = (hitung[h.status] || 0) + 1; });
  ringkas.push('', 'Hasil (sheet impor_pengurus):');
  Object.keys(hitung).forEach(function (s) { ringkas.push('  ' + s + ': ' + hitung[s]); });
  ringkas.push('', 'Baris SIAP akan dipindahkan oleh terapkanImporPengurus().');
  console.log(ringkas.join('\n'));
  return hitung;
}

function terapkanImporPengurus() {
  return db_denganLock(function () {
    REF_PETA_SEKOLAH_ = null;
    const st = db_baca('impor_pengurus');
    const ta = db_baca('anggota');
    const k = st.kol;

    const pakaiHp = {}, pakaiEmail = {};
    ta.rows.forEach(function (r) {
      if (db_barisKosong(r)) return;
      const hp = normalisasiHp(r[ta.kol.hp]); if (hp) pakaiHp[hp] = normalisasiNoAnggota(r[ta.kol.no_anggota]) || 'anggota';
      const em = normalisasiEmail(r[ta.kol.email]); if (em) pakaiEmail[em] = normalisasiNoAnggota(r[ta.kol.no_anggota]) || 'anggota';
    });

    const barisBaru = [];
    const perubahanStaging = [];
    const sekarang = formatTanggal(new Date(), 'yyyy-MM-dd HH:mm');
    st.rows.forEach(function (r, i) {
      if (db_barisKosong(r)) return;
      const status = String(r[k.status]);
      if (status === STATUS_IMPOR.GANDA || status === STATUS_IMPOR.SUDAH || status === STATUS_IMPOR.DIIMPOR) return;
      // Validasi ulang (kolom boleh diperbaiki manual di sheet impor_pengurus)
      const hp = impor_bersihHp(r[k.hp]);
      const email = impor_bersihEmail(r[k.email]);
      const npsn = String(r[k.npsn] || '').trim();
      const sek = npsn ? ref_cariSekolah(npsn) : null;
      const nama = rapikanTeks(r[k.nama]);
      let baru = null;
      if (!hp) baru = { status: STATUS_IMPOR.TANPA_HP, catatan: 'HP kosong atau tidak valid' };
      else if (pakaiHp[hp]) baru = { status: STATUS_IMPOR.SUDAH, catatan: 'HP sudah dipakai ' + pakaiHp[hp] };
      else if (email && pakaiEmail[email]) baru = { status: STATUS_IMPOR.SUDAH, catatan: 'Email sudah dipakai ' + pakaiEmail[email] };
      else if (!sek) baru = { status: STATUS_IMPOR.SEKOLAH, catatan: npsn ? 'NPSN ' + npsn + ' tidak aktif/tidak ada' : 'Isi kolom npsn' };
      else if (nama.length < 3) baru = { status: STATUS_IMPOR.SEKOLAH, catatan: 'Nama kosong' };
      if (baru) {
        if (baru.status !== status || baru.catatan !== String(r[k.catatan])) perubahanStaging.push({ noBaris: i + 2, nilai: baru });
        return;
      }
      pakaiHp[hp] = 'impor';
      if (email) pakaiEmail[email] = 'impor';
      barisBaru.push({ nama: nama, npsn: sek.npsn, hp: hp, email: email || '' });
      perubahanStaging.push({ noBaris: i + 2, nilai: { status: STATUS_IMPOR.DIIMPOR, catatan: 'Dipindahkan ' + sekarang, hp: hp, email: email || '' } });
    });

    if (barisBaru.length) {
      const h = db_header('anggota');
      const awal = h.sheet.getLastRow() + 1;
      (SHEETS.anggota.teks || []).forEach(function (kol) {
        h.sheet.getRange(awal, h.kol[kol] + 1, barisBaru.length, 1).setNumberFormat('@');
      });
      h.sheet.getRange(awal, 1, barisBaru.length, h.headers.length)
        .setValues(barisBaru.map(function (o) { return h.headers.map(function (kol) { return kol in o ? db_aman_(o[kol]) : ''; }); }));
    }
    if (perubahanStaging.length) {
      // Satu kali tulis untuk seluruh sheet impor_pengurus (cepat untuk ratusan baris)
      const data = st.rows.map(function (r) { return r.map(db_aman_); });
      perubahanStaging.forEach(function (p) {
        Object.keys(p.nilai).forEach(function (kol) { data[p.noBaris - 2][k[kol]] = p.nilai[kol]; });
      });
      st.sheet.getRange(2, 1, data.length, st.headers.length).setValues(data);
    }
    db_log('impor', 'anggota.imporPengurus', barisBaru.length + ' baris', '');

    const pesan = barisBaru.length + ' pengurus dipindahkan ke sheet anggota.\n' +
      'Langkah berikutnya: jalankan periksaAnggotaManual lalu lengkapiAnggotaManual.';
    console.log(pesan);
    return { dipindahkan: barisBaru.length };
  });
}

// ---------- Fungsi murni (diuji di tests/) ----------

/** HP dari sel Excel yang berantakan: '\*0812…', '81,314,846,505', '0857-1744-3925', angka. */
function impor_bersihHp(v) {
  if (typeof v === 'number') {
    if (!Number.isInteger(v)) return null;
    v = String(v);
  }
  return normalisasiHp(String(v == null ? '' : v).replace(/\D/g, ''));
}

/** Email: buang spasi, ganti koma jadi titik, huruf kecil. */
function impor_bersihEmail(v) {
  const s = String(v == null ? '' : v).toLowerCase().replace(/\s+/g, '').replace(/,/g, '.');
  return normalisasiEmail(s);
}

/** Kunci nama sekolah untuk pencocokan longgar. */
function impor_kunciSekolah(s) {
  let t = String(s || '').toLowerCase()
    .replace(/sd\s*negeri/g, 'sdn').replace(/\bsd\s*n\b\.?/g, 'sdn')
    .replace(/^\s*sds\b/, 'sd').replace(/^\s*sd\s*swasta\b/, 'sd')
    .replace(/\bpercontohan\b/g, '')
    .replace(/\b(pagi|pg|petang|pt|ptg)\b\.?/g, '');
  t = t.replace(/[^a-z0-9]/g, '').replace(/(\D)0*(\d+)$/, '$1$2');
  return t;
}

function impor_kunciNama(s) {
  return String(s || '').toLowerCase().split(',')[0].replace(/[^a-z]/g, '');
}

/**
 * Mengurai satu sheet "SUSUNAN KEPENGURUSAN …".
 * Mencari baris judul yang memuat "NAMA LENGKAP", lalu membaca baris di bawahnya.
 */
function impor_uraiSheet_(values, namaSheet, namaFile) {
  const teks = function (v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); };
  let iHeader = -1, wilayah = '';
  for (let i = 0; i < Math.min(values.length, 15); i++) {
    const baris = values[i].map(function (v) { return teks(v).toUpperCase(); });
    const w = baris.findIndex(function (c) { return c.indexOf('WILAYAH') === 0; });
    if (w !== -1) {
      const isi = teks(values[i][w]).replace(/^WILAYAH\s*:?\s*/i, '') || baris.slice(w + 1).filter(Boolean).join(' ');
      if (isi && isi !== '…' && isi !== '...') wilayah = isi;
    }
    if (baris.indexOf('NAMA LENGKAP') !== -1) { iHeader = i; break; }
  }
  if (iHeader === -1) return [];
  const h = values[iHeader].map(function (v) { return teks(v).toUpperCase(); });
  const kol = function (awal) { return h.findIndex(function (c) { return c.indexOf(awal) === 0; }); };
  const kJab = kol('JABATAN'), kNama = h.indexOf('NAMA LENGKAP'), kUnit = kol('UNIT KERJA'), kHp = kol('NO HP'), kEmail = kol('EMAIL');
  const hasil = [];
  for (let i = iHeader + 1; i < values.length; i++) {
    const r = values[i];
    const nama = teks(r[kNama]);
    if (!nama || /^[-–—.…]+$/.test(nama)) continue;
    hasil.push({
      nama: nama,
      jabatan: kJab >= 0 ? teks(r[kJab]) : '',
      unit_kerja: kUnit >= 0 ? teks(r[kUnit]) : '',
      hp_asli: kHp >= 0 ? r[kHp] : '',
      email_asli: kEmail >= 0 ? teks(r[kEmail]) : '',
      wilayah_sumber: wilayah || namaSheet,
      sumber_file: namaFile || '',
      sumber_sheet: namaSheet,
    });
  }
  return hasil;
}

/**
 * Membersihkan, menggabungkan orang yang sama, mencocokkan sekolah, dan memberi status.
 * @param rekaman   hasil impor_uraiSheet_ dari semua sheet
 * @param peta      ref_petaSekolah() (npsn → sekolah)
 * @param tAnggota  db_baca('anggota')
 */
function impor_proses_(rekaman, peta, tAnggota) {
  // Indeks sekolah aktif per kunci nama
  const indeks = {};
  Object.keys(peta).forEach(function (npsn) {
    const s = peta[npsn];
    if (!s.aktif) return;
    const kunci = impor_kunciSekolah(s.nama_sekolah);
    (indeks[kunci] = indeks[kunci] || []).push(s);
  });
  function cocokkan(unit) {
    if (!unit) return { daftar: [] };
    let k = impor_kunciSekolah(unit);
    let d = indeks[k] || [];
    if (!d.length && !/^sd/.test(k)) d = indeks['sdn' + k] || [];
    return { daftar: d };
  }

  // Anggota yang sudah ada
  const ada = { hp: {}, email: {}, nama: {} };
  tAnggota.rows.forEach(function (r) {
    if (db_barisKosong(r)) return;
    const no = normalisasiNoAnggota(r[tAnggota.kol.no_anggota]) || '(tanpa nomor)';
    const hp = normalisasiHp(r[tAnggota.kol.hp]); if (hp) ada.hp[hp] = no;
    const em = normalisasiEmail(r[tAnggota.kol.email]); if (em) ada.email[em] = no;
    const nm = impor_kunciNama(r[tAnggota.kol.nama]); if (nm) ada.nama[nm] = { no: no, hp: hp };
  });

  const byHp = {}, byEmail = {}, byNama = {};
  const hasil = rekaman.map(function (r, i) {
    const o = Object.assign({}, r);
    o.urutan = i + 1;
    o.hp = impor_bersihHp(r.hp_asli) || '';
    o.email = impor_bersihEmail(r.email_asli) || '';
    o.kunciNama = impor_kunciNama(r.nama);
    const c = cocokkan(r.unit_kerja);
    o.npsn = c.daftar.length === 1 ? c.daftar[0].npsn : '';
    o.sekolah_cocok = c.daftar.length === 1 ? c.daftar[0].nama_sekolah : '';
    o.kandidat = c.daftar.length > 1 ? c.daftar.slice(0, 3).map(function (s) { return s.nama_sekolah + ' (' + s.npsn + ')'; }).join('; ') : '';
    o.no_anggota = '';
    o.status = '';
    o.catatan = '';
    return o;
  });

  // Gabungkan orang yang sama (HP, lalu email, lalu nama bila salah satu tak ber-HP)
  hasil.forEach(function (o) {
    let p = (o.hp && byHp[o.hp]) || (o.email && byEmail[o.email]) || null;
    const pn = byNama[o.kunciNama];
    if (!p && pn && (!o.hp || !pn.hp)) p = pn;
    if (p) {
      o.status = STATUS_IMPOR.GANDA;
      o.catatan = 'Sama dengan ' + p.nama + ' (' + p.sumber_sheet + ')';
      if (!p.hp && o.hp) { p.hp = o.hp; byHp[o.hp] = p; }
      if (!p.email && o.email) { p.email = o.email; byEmail[o.email] = p; }
      if (!p.npsn && o.npsn) { p.npsn = o.npsn; p.sekolah_cocok = o.sekolah_cocok; }
      return;
    }
    if (o.hp) byHp[o.hp] = o;
    if (o.email) byEmail[o.email] = o;
    if (o.kunciNama && !byNama[o.kunciNama]) byNama[o.kunciNama] = o;
  });

  // Status akhir untuk baris utama
  hasil.forEach(function (o) {
    if (o.status) return;
    const noHp = o.hp && ada.hp[o.hp];
    const noEm = o.email && ada.email[o.email];
    const nm = ada.nama[o.kunciNama];
    if (noHp || noEm) {
      o.status = STATUS_IMPOR.SUDAH; o.no_anggota = noHp || noEm;
      o.catatan = noHp ? 'HP cocok' : 'Email cocok';
    } else if (nm && (!o.hp || !nm.hp)) {
      o.status = STATUS_IMPOR.SUDAH; o.no_anggota = nm.no; o.catatan = 'Nama sama — periksa apakah orang yang sama';
    } else if (!o.hp) {
      o.status = STATUS_IMPOR.TANPA_HP; o.catatan = o.hp_asli !== '' ? 'HP tidak valid: ' + o.hp_asli : 'HP kosong';
    } else if (!o.npsn) {
      o.status = STATUS_IMPOR.SEKOLAH;
      o.catatan = o.kandidat ? 'Lebih dari satu kemungkinan: ' + o.kandidat : (o.unit_kerja ? 'Tidak ditemukan: ' + o.unit_kerja : 'Unit kerja kosong');
    } else {
      o.status = STATUS_IMPOR.SIAP;
    }
  });
  return hasil;
}

function impor_tulisStaging_(hasil) {
  const def = SHEETS.impor_pengurus;
  let sh = SpreadsheetApp.getActive().getSheetByName(def.nama);
  if (!sh) sh = SpreadsheetApp.getActive().insertSheet(def.nama);
  sh.clearContents();
  const baris = [def.headers].concat(hasil.map(function (o) {
    return def.headers.map(function (h) { return o[h] === undefined || o[h] === null ? '' : o[h]; });
  }));
  def.teks.forEach(function (h) {
    const i = def.headers.indexOf(h);
    sh.getRange(1, i + 1, baris.length, 1).setNumberFormat('@');
  });
  sh.getRange(1, 1, baris.length, def.headers.length).setValues(baris.map(function (r) {
    return r.map(function (v) { return typeof v === 'number' ? String(v) : db_aman_(v); });
  }));
  sh.setFrozenRows(1);
}
