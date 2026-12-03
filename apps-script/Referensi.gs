/**
 * Data referensi wilayah & sekolah untuk form bertingkat:
 * wilayah sudin → kecamatan → kelurahan → sekolah.
 *
 * Hasil di-cache 10 menit. Setelah mengubah sheet wilayah/sekolah, jalankan
 * periksaDataReferensi() (atau ref_hapusCache()) agar perubahan langsung terlihat.
 */

function ref_kunciCache_(nama) {
  const versi = PropertiesService.getScriptProperties().getProperty('REF_CACHE_VERSI') || '1';
  return 'ref:' + versi + ':' + nama;
}

function ref_denganCache_(nama, fn) {
  const cache = CacheService.getScriptCache();
  const kunci = ref_kunciCache_(nama);
  const ada = cache.get(kunci);
  if (ada) return JSON.parse(ada);
  const hasil = fn();
  try {
    cache.put(kunci, JSON.stringify(hasil), CONFIG.CACHE_REF_DETIK);
  } catch (err) {
    // nilai > 100 KB tidak bisa di-cache; tetap kembalikan hasilnya
  }
  return hasil;
}

/** Membuang semua cache referensi (dengan menaikkan nomor versi kunci). */
function ref_hapusCache() {
  const props = PropertiesService.getScriptProperties();
  const versi = Number(props.getProperty('REF_CACHE_VERSI') || '1') + 1;
  props.setProperty('REF_CACHE_VERSI', String(versi));
}

/**
 * @return [{ nama, kecamatan: [{ nama, kelurahan: [nama, ...] }] }]
 */
function ref_wilayah() {
  return ref_denganCache_('wilayah', function () {
    const t = db_baca('wilayah');
    const pohon = [];
    const idxW = {};
    const idxK = {};
    t.rows.forEach(function (r) {
      if (db_barisKosong(r)) return;
      const ws = rapikanTeks(r[t.kol.wilayah_sudin]);
      const kec = rapikanTeks(r[t.kol.kecamatan]);
      const kel = rapikanTeks(r[t.kol.kelurahan]);
      if (!ws || !kec) return;
      const kw = kunciTeks(ws);
      const kk = kw + '|' + kunciTeks(kec);
      if (!idxW[kw]) {
        idxW[kw] = { nama: ws, kecamatan: [] };
        pohon.push(idxW[kw]);
      }
      if (!idxK[kk]) {
        idxK[kk] = { nama: kec, kelurahan: [] };
        idxW[kw].kecamatan.push(idxK[kk]);
      }
      if (kel && idxK[kk].kelurahan.indexOf(kel) === -1) idxK[kk].kelurahan.push(kel);
    });
    return pohon;
  });
}

/**
 * Memastikan kombinasi lokasi ada di sheet wilayah. Mengembalikan nama baku dari sheet.
 * Kelurahan boleh kosong.
 */
function ref_validLokasi(wilayahSudin, kecamatan, kelurahan) {
  const w = ref_wilayah().filter(function (x) { return kunciTeks(x.nama) === kunciTeks(wilayahSudin); })[0];
  if (!w) throw new AppError('Wilayah sudin tidak valid.', 'VALIDASI');
  const k = w.kecamatan.filter(function (x) { return kunciTeks(x.nama) === kunciTeks(kecamatan); })[0];
  if (!k) throw new AppError('Kecamatan tidak ada di wilayah ' + w.nama + '.', 'VALIDASI');
  let kel = '';
  if (rapikanTeks(kelurahan)) {
    kel = k.kelurahan.filter(function (x) { return kunciTeks(x) === kunciTeks(kelurahan); })[0];
    if (!kel) throw new AppError('Kelurahan tidak ada di kecamatan ' + k.nama + '.', 'VALIDASI');
  }
  return { wilayah_sudin: w.nama, kecamatan: k.nama, kelurahan: kel };
}

function ref_sekolahAktif_(r, kol) {
  const v = r[kol.aktif];
  // kosong dianggap aktif; FALSE / TIDAK / 0 dianggap nonaktif
  if (v === '' || v === null) return true;
  return keBoolean(v);
}

/**
 * data: { wilayah_sudin, kecamatan, kelurahan?, status? ('Negeri'|'Swasta') }
 * @return [{ npsn, nama, status, kelurahan }] urut nama
 */
function ref_sekolah(data) {
  const lok = ref_validLokasi(data.wilayah_sudin, data.kecamatan, '');
  const semua = ref_denganCache_('sekolah:' + kunciTeks(lok.wilayah_sudin) + '|' + kunciTeks(lok.kecamatan), function () {
    const t = db_baca('sekolah');
    const hasil = [];
    t.rows.forEach(function (r) {
      if (db_barisKosong(r) || !ref_sekolahAktif_(r, t.kol)) return;
      if (kunciTeks(r[t.kol.wilayah_sudin]) !== kunciTeks(lok.wilayah_sudin)) return;
      if (kunciTeks(r[t.kol.kecamatan]) !== kunciTeks(lok.kecamatan)) return;
      hasil.push({
        npsn: String(r[t.kol.npsn]).trim(),
        nama: rapikanTeks(r[t.kol.nama_sekolah]),
        status: rapikanTeks(r[t.kol.status]),
        kelurahan: rapikanTeks(r[t.kol.kelurahan]),
      });
    });
    hasil.sort(function (a, b) { return a.nama.localeCompare(b.nama, 'id'); });
    return hasil;
  });

  const kel = kunciTeks(data.kelurahan);
  const status = kunciTeks(data.status);
  return semua.filter(function (s) {
    return (!kel || kunciTeks(s.kelurahan) === kel) && (!status || kunciTeks(s.status) === status);
  });
}

/**
 * Peta NPSN → data sekolah, TERMASUK sekolah nonaktif (agar anggota dari sekolah yang
 * sudah di-regrouping tetap tampil benar). Dibaca sekali per permintaan.
 * Sheet sekolah adalah satu-satunya sumber nama & lokasi sekolah untuk anggota ber-NPSN.
 */
let REF_PETA_SEKOLAH_ = null;

function ref_petaSekolah() {
  if (REF_PETA_SEKOLAH_) return REF_PETA_SEKOLAH_;
  const t = db_baca('sekolah');
  const peta = {};
  t.rows.forEach(function (r) {
    if (db_barisKosong(r)) return;
    const npsn = String(r[t.kol.npsn]).trim();
    if (!npsn) return;
    peta[npsn] = {
      npsn: npsn,
      nama_sekolah: rapikanTeks(r[t.kol.nama_sekolah]),
      status: rapikanTeks(r[t.kol.status]),
      wilayah_sudin: rapikanTeks(r[t.kol.wilayah_sudin]),
      kecamatan: rapikanTeks(r[t.kol.kecamatan]),
      kelurahan: rapikanTeks(r[t.kol.kelurahan]),
      aktif: ref_sekolahAktif_(r, t.kol),
    };
  });
  REF_PETA_SEKOLAH_ = peta;
  return peta;
}

/** Mencari satu sekolah AKTIF berdasarkan NPSN (untuk memilih sekolah saat daftar/ubah). */
function ref_cariSekolah(npsn) {
  npsn = String(npsn || '').trim();
  const s = npsn ? ref_petaSekolah()[npsn] : null;
  return s && s.aktif ? s : null;
}
