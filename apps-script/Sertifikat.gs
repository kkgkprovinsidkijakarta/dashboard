/**
 * TAHAP 7 — Sertifikat & verifikasi (SPEC §8, §7.3).
 *
 * - Hanya ANGGOTA yang mendapat sertifikat, diunduh dari halaman Akun Saya.
 * - Syarat: kegiatan disetujui, sudah selesai (mulai hari setelah tanggal selesai),
 *   anggota hadir di SEMUA hari kegiatan, dan tanda tangan penandatangan sudah diunggah.
 * - Kode unik acak SRT-<tahun kegiatan>-<6 huruf/angka> dibuat saat unduhan pertama,
 *   lalu tetap sama untuk unduhan berikutnya.
 * - PDF dibuat di browser saat diunduh (tidak disimpan di Drive). Nama yang dikoreksi otomatis ikut benar.
 * - Tanda tangan PNG disimpan PRIVAT di Drive akun KKGK; hanya dikirim ke anggota yang berhak
 *   (tertanam di sertifikatnya) dan ke admin penyelenggara untuk pratinjau.
 */

const HURUF_KODE_SRT = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // tanpa I, O, 0, 1 agar tidak tertukar
const TTD_MAKS_BYTE = 150 * 1024;
const PROP_FOLDER_TTD = 'TTD_FOLDER_ID';

// ---------- Bantuan ----------

function sert_kodeAcak_(tahun) {
  const hex = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  let s = '';
  for (let i = 0; i < 6; i++) s += HURUF_KODE_SRT.charAt(parseInt(hex.substr(i * 4, 4), 16) % HURUF_KODE_SRT.length);
  return 'SRT-' + tahun + '-' + s;
}

function sert_normalisasiKode(kode) {
  return String(kode || '').toUpperCase().replace(/\s+/g, '').trim();
}

function sert_jumlahHari_(k) {
  return hariDariTanggal(k.tanggal_selesai) - hariDariTanggal(k.tanggal_mulai) + 1;
}

/** { id_kegiatan: { tanggal: true } } untuk satu anggota. */
function sert_hariHadir_(noAnggota) {
  const t = db_baca('kehadiran');
  const peta = {};
  t.rows.forEach(function (r) {
    if (db_barisKosong(r) || normalisasiNoAnggota(r[t.kol.no_anggota]) !== noAnggota) return;
    const id = String(r[t.kol.id_kegiatan]).trim().toUpperCase();
    (peta[id] = peta[id] || {})[kegiatan_tanggal_(r[t.kol.tanggal_sesi])] = true;
  });
  return peta;
}

/** Status sertifikat: tersedia | belum_selesai | tidak_lengkap | menunggu_ttd | batal */
function sert_status_(k, adaTtd, jumlahHadir) {
  if (k.status !== STATUS_KEGIATAN.DISETUJUI) return 'batal';
  if (hariDariTanggal(k.tanggal_selesai) >= hariDariTanggal(hariIniJakarta())) return 'belum_selesai';
  if (jumlahHadir < sert_jumlahHari_(k)) return 'tidak_lengkap';
  if (!adaTtd) return 'menunggu_ttd';
  return 'tersedia';
}

/** Hitung hari hadir yang berada dalam rentang kegiatan. */
function sert_hitungHadir_(k, hari) {
  const a = hariDariTanggal(k.tanggal_mulai), b = hariDariTanggal(k.tanggal_selesai);
  return Object.keys(hari || {}).filter(function (h) { const n = hariDariTanggal(h); return n >= a && n <= b; }).length;
}

function sert_folderTtd_() {
  const p = PropertiesService.getScriptProperties();
  const id = p.getProperty(PROP_FOLDER_TTD);
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* folder terhapus: buat lagi */ }
  }
  const f = DriveApp.createFolder('KKGK - Tanda Tangan Sertifikat (PRIVAT, jangan dibagikan)');
  p.setProperty(PROP_FOLDER_TTD, f.getId());
  return f;
}

function sert_ttdDataUrl_(fileId) {
  try {
    const blob = DriveApp.getFileById(fileId).getBlob();
    return 'data:image/png;base64,' + Utilities.base64Encode(blob.getBytes());
  } catch (e) {
    throw new AppError('Berkas tanda tangan tidak dapat dibaca. Minta penyelenggara mengunggah ulang.', 'VALIDASI');
  }
}

// ---------- Aksi API (anggota) ----------

/** anggota.riwayat — riwayat pelatihan anggota yang login + status sertifikatnya. */
function sert_riwayat(token) {
  const a = anggota_dariSesi_(db_baca('anggota'), token).obj;
  const no = normalisasiNoAnggota(a.no_anggota);
  const hadir = sert_hariHadir_(no);
  const ts = db_baca('sertifikat');
  const kodeAda = {};
  ts.rows.forEach(function (r) {
    if (normalisasiNoAnggota(r[ts.kol.no_anggota]) === no) kodeAda[String(r[ts.kol.id_kegiatan]).trim().toUpperCase()] = String(r[ts.kol.kode]);
  });
  const tk = db_baca('kegiatan');
  const hasil = [];
  tk.rows.forEach(function (r) {
    if (db_barisKosong(r)) return;
    const raw = db_keObjek(tk, r);
    const k = kegiatan_obj_(raw);
    if (!hadir[k.id_kegiatan]) return;
    const jumlah = sert_hitungHadir_(k, hadir[k.id_kegiatan]);
    hasil.push({
      id_kegiatan: k.id_kegiatan, judul: k.judul, tanggal_mulai: k.tanggal_mulai, tanggal_selesai: k.tanggal_selesai,
      jenis: k.jenis, jp: k.jp, level: k.level, wilayah_sudin: k.wilayah_sudin, kecamatan: k.kecamatan,
      hari_hadir: jumlah, jumlah_hari: sert_jumlahHari_(k),
      status_sertifikat: sert_status_(k, !!String(raw.ttd_file_id || '').trim(), jumlah),
      kode: kodeAda[k.id_kegiatan] || '',
    });
  });
  hasil.sort(function (x, y) { return x.tanggal_mulai < y.tanggal_mulai ? 1 : x.tanggal_mulai > y.tanggal_mulai ? -1 : 0; });
  return hasil;
}

/** anggota.sertifikat — data: { id_kegiatan } → isi sertifikat (dirender jadi PDF di browser). */
function sert_ambil(data, token) {
  const a = anggota_dariSesi_(db_baca('anggota'), token).obj;
  const no = normalisasiNoAnggota(a.no_anggota);
  const tk = db_baca('kegiatan');
  const ditemukan = kegiatan_temukan_(tk, data.id_kegiatan);
  if (!ditemukan) throw new AppError('Kegiatan tidak ditemukan.', 'VALIDASI');
  const raw = ditemukan.obj;
  const k = kegiatan_obj_(raw);
  const ttdId = String(raw.ttd_file_id || '').trim();
  const status = sert_status_(k, !!ttdId, sert_hitungHadir_(k, sert_hariHadir_(no)[k.id_kegiatan]));
  const PESAN = {
    batal: 'Kegiatan ini tidak berstatus disetujui.',
    belum_selesai: 'Sertifikat dapat diunduh mulai hari setelah kegiatan selesai.',
    tidak_lengkap: 'Sertifikat hanya untuk peserta yang hadir di semua hari kegiatan.',
    menunggu_ttd: 'Penyelenggara belum mengunggah tanda tangan sertifikat. Coba lagi nanti.',
  };
  if (status !== 'tersedia') throw new AppError(PESAN[status], 'VALIDASI');

  const terbit = db_denganLock(function () {
    const ts = db_baca('sertifikat');
    const semua = {};
    let ada = null;
    ts.rows.forEach(function (r) {
      if (db_barisKosong(r)) return;
      const kode = sert_normalisasiKode(r[ts.kol.kode]);
      semua[kode] = true;
      if (normalisasiNoAnggota(r[ts.kol.no_anggota]) === no && String(r[ts.kol.id_kegiatan]).trim().toUpperCase() === k.id_kegiatan) {
        ada = { kode: kode, tanggal: r[ts.kol.tanggal_terbit] };
      }
    });
    if (ada) return ada;
    const tahun = k.tanggal_mulai.slice(0, 4);
    let kode;
    do { kode = sert_kodeAcak_(tahun); } while (semua[kode]);
    const sekarang = new Date();
    db_tambah('sertifikat', { kode: kode, no_anggota: no, id_kegiatan: k.id_kegiatan, tanggal_terbit: sekarang });
    return { kode: kode, tanggal: sekarang };
  });

  return {
    kode: terbit.kode,
    tanggal_terbit: formatTanggal(terbit.tanggal, 'yyyy-MM-dd'),
    nama: rapikanTeks(a.nama),
    no_anggota: no,
    unit_kerja: anggota_sekolah(a).nama_sekolah,
    judul: k.judul, tanggal_mulai: k.tanggal_mulai, tanggal_selesai: k.tanggal_selesai,
    jenis: k.jenis, tempat: k.jenis === 'luring' ? k.tempat : 'Daring', jp: k.jp, narasumber: k.narasumber,
    level: k.level, wilayah_sudin: k.wilayah_sudin, kecamatan: k.kecamatan,
    penandatangan_nama: k.penandatangan_nama, penandatangan_jabatan: k.penandatangan_jabatan,
    ttd: sert_ttdDataUrl_(ttdId),
  };
}

// ---------- Aksi API (publik) ----------

/** sertifikat.verifikasi — data: { kode } → { sah: true, ... } atau { sah: false } */
function sert_verifikasi(data) {
  const kode = sert_normalisasiKode(data.kode);
  if (!/^SRT-\d{4}-[A-Z0-9]{6}$/.test(kode)) return { sah: false, kode: kode };
  const ts = db_baca('sertifikat');
  const r = ts.rows.find(function (x) { return sert_normalisasiKode(x[ts.kol.kode]) === kode; });
  if (!r) return { sah: false, kode: kode };
  const ditemukan = kegiatan_temukan_(db_baca('kegiatan'), r[ts.kol.id_kegiatan]);
  if (!ditemukan) return { sah: false, kode: kode };
  const k = kegiatan_obj_(ditemukan.obj);
  if (k.status !== STATUS_KEGIATAN.DISETUJUI) return { sah: false, kode: kode };
  const a = anggota_temukan_(db_baca('anggota'), r[ts.kol.no_anggota]);
  return {
    sah: true,
    kode: kode,
    nama: a ? rapikanTeks(a.obj.nama) : '',
    judul: k.judul, tanggal_mulai: k.tanggal_mulai, tanggal_selesai: k.tanggal_selesai, jp: k.jp,
    level: k.level, wilayah_sudin: k.wilayah_sudin, kecamatan: k.kecamatan,
    tanggal_terbit: formatTanggal(r[ts.kol.tanggal_terbit], 'yyyy-MM-dd'),
  };
}

// ---------- Aksi API (admin) ----------

function sert_kegiatanAdmin_(data, token) {
  const admin = kegiatan_admin_(token);
  const t = db_baca('kegiatan');
  const k = kegiatan_temukan_(t, data.id_kegiatan);
  if (!k) throw new AppError('Kegiatan tidak ditemukan.', 'VALIDASI');
  const o = kegiatan_obj_(k.obj);
  if (!kegiatan_bolehUbah_(admin, o)) throw new AppError('Anda tidak berwenang atas kegiatan ini.', 'AKSES');
  return { admin: admin, tabel: t, noBaris: k.noBaris, raw: k.obj, kegiatan: o };
}

/** admin.unggahTtd — data: { id_kegiatan, png: 'data:image/png;base64,...' } */
function sert_unggahTtd(data, token) {
  const c = sert_kegiatanAdmin_(data, token);
  if (c.kegiatan.status === STATUS_KEGIATAN.DIBATALKAN || c.kegiatan.status === STATUS_KEGIATAN.DITOLAK) {
    throw new AppError('Kegiatan ini dibatalkan/ditolak.', 'VALIDASI');
  }
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(data.png || ''));
  if (!m) throw new AppError('Tanda tangan harus berupa gambar PNG.', 'VALIDASI');
  const bytes = Utilities.base64Decode(m[1]);
  if (bytes.length > TTD_MAKS_BYTE) throw new AppError('Gambar tanda tangan terlalu besar (maks. 150 KB).', 'VALIDASI');
  if (bytes.length < 8 || (bytes[0] & 0xff) !== 0x89 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) {
    throw new AppError('Berkas bukan gambar PNG yang valid.', 'VALIDASI');
  }
  const blob = Utilities.newBlob(bytes, 'image/png', 'ttd-' + c.kegiatan.id_kegiatan + '.png');
  const file = sert_folderTtd_().createFile(blob);
  const lama = String(c.raw.ttd_file_id || '').trim();
  db_denganLock(function () {
    db_ubah(c.tabel, c.noBaris, { ttd_file_id: file.getId() });
  });
  if (lama) {
    try { DriveApp.getFileById(lama).setTrashed(true); } catch (e) { /* sudah tidak ada */ }
  }
  db_log(c.admin.username, 'kegiatan.ttd', c.kegiatan.id_kegiatan, lama ? 'ganti' : 'baru');
  return { pesan: 'Tanda tangan tersimpan.', ada_ttd: true };
}

/** admin.lihatTtd — data: { id_kegiatan } → pratinjau tanda tangan untuk penyelenggara. */
function sert_lihatTtd(data, token) {
  const c = sert_kegiatanAdmin_(data, token);
  const id = String(c.raw.ttd_file_id || '').trim();
  return { ttd: id ? sert_ttdDataUrl_(id) : '' };
}
