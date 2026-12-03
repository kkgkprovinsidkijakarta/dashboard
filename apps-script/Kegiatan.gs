/**
 * TAHAP 5b — Pengajuan & verifikasi kegiatan (SPEC §7.1–7.2).
 *
 * Alur: admin kota/kecamatan MENGAJUKAN → admin pusat MENYETUJUI atau MENOLAK (dengan catatan).
 * Kegiatan yang diajukan admin pusat (tingkat provinsi) langsung disetujui.
 * Pengajuan paling lambat H-3 (CONFIG.KEGIATAN_MIN_HARI_PENGAJUAN), kecuali oleh admin pusat.
 * Tanggal disimpan sebagai teks 'yyyy-MM-dd' agar tidak bergeser zona waktu.
 * Tanda tangan PNG penandatangan diunggah terpisah (admin.unggahTtd, Sertifikat.gs).
 */

const LEVEL_KEGIATAN = { PROVINSI: 'provinsi', KOTA: 'kota', KECAMATAN: 'kecamatan' };

// ---------- Bantuan ----------

function kegiatan_tanggal_(v) {
  if (v instanceof Date) return formatTanggal(v, 'yyyy-MM-dd');
  return String(v || '').trim();
}

function kegiatan_obj_(o) {
  const mulai = kegiatan_tanggal_(o.tanggal_mulai);
  const selesai = kegiatan_tanggal_(o.tanggal_selesai) || mulai;
  const status = String(o.status || '');
  const lewat = status === STATUS_KEGIATAN.DISETUJUI && hariDariTanggal(selesai) < hariDariTanggal(hariIniJakarta());
  return {
    id_kegiatan: String(o.id_kegiatan || ''),
    judul: rapikanTeks(o.judul),
    tanggal_mulai: mulai,
    tanggal_selesai: selesai,
    jenis: String(o.jenis || ''),
    tempat: rapikanTeks(o.tempat),
    tautan: String(o.tautan || '').trim(),
    jp: Number(o.jp) || 0,
    narasumber: rapikanTeks(o.narasumber),
    level: String(o.level || ''),
    wilayah_sudin: rapikanTeks(o.wilayah_sudin),
    kecamatan: rapikanTeks(o.kecamatan),
    penandatangan_nama: rapikanTeks(o.penandatangan_nama),
    penandatangan_jabatan: rapikanTeks(o.penandatangan_jabatan),
    status: status,
    status_tampil: lewat ? 'selesai' : status,
    diajukan_oleh: String(o.diajukan_oleh || ''),
    diajukan_at: formatTanggal(o.diajukan_at, 'yyyy-MM-dd HH:mm'),
    diverifikasi_oleh: String(o.diverifikasi_oleh || ''),
    diverifikasi_at: formatTanggal(o.diverifikasi_at, 'yyyy-MM-dd HH:mm'),
    catatan_verifikasi: rapikanTeks(o.catatan_verifikasi),
  };
}

function kegiatan_temukan_(tabel, id) {
  const cari = String(id || '').trim().toUpperCase();
  for (let i = 0; i < tabel.rows.length; i++) {
    if (String(tabel.rows[i][tabel.kol.id_kegiatan]).trim().toUpperCase() === cari) {
      return { noBaris: i + 2, obj: db_keObjek(tabel, tabel.rows[i]) };
    }
  }
  return null;
}

/** Kegiatan ini dalam lingkup admin? (untuk melihat & mengajukan ulang) */
function kegiatan_dalamLingkup_(admin, k) {
  if (admin.peran === PERAN.PUSAT) return true;
  if (admin.peran === PERAN.KOTA) {
    return k.level !== LEVEL_KEGIATAN.PROVINSI && kunciTeks(k.wilayah_sudin) === kunciTeks(admin.wilayah_sudin);
  }
  if (admin.peran === PERAN.KECAMATAN) {
    return k.level === LEVEL_KEGIATAN.KECAMATAN &&
      kunciTeks(k.wilayah_sudin) === kunciTeks(admin.wilayah_sudin) &&
      kunciTeks(k.kecamatan) === kunciTeks(admin.kecamatan);
  }
  return false;
}

/** Boleh mengubah/membatalkan: penyelenggara di tingkat yang sama, atau admin pusat. */
function kegiatan_bolehUbah_(admin, k) {
  if (admin.peran === PERAN.PUSAT) return true;
  if (admin.peran === PERAN.KOTA) return k.level === LEVEL_KEGIATAN.KOTA && kegiatan_dalamLingkup_(admin, k);
  if (admin.peran === PERAN.KECAMATAN) return kegiatan_dalamLingkup_(admin, k);
  return false;
}

/** Validasi isian kegiatan. Mengembalikan objek kolom yang siap disimpan. */
function kegiatan_validasi_(data, admin) {
  const judul = rapikanTeks(data.judul);
  if (judul.length < 5) throw new AppError('Judul kegiatan wajib diisi (minimal 5 karakter).', 'VALIDASI');
  if (judul.length > 200) throw new AppError('Judul kegiatan terlalu panjang.', 'VALIDASI');

  const mulai = String(data.tanggal_mulai || '').trim();
  const selesai = String(data.tanggal_selesai || '').trim() || mulai;
  const hMulai = hariDariTanggal(mulai), hSelesai = hariDariTanggal(selesai);
  if (hMulai === null) throw new AppError('Tanggal mulai tidak valid.', 'VALIDASI');
  if (hSelesai === null || hSelesai < hMulai) throw new AppError('Tanggal selesai tidak boleh sebelum tanggal mulai.', 'VALIDASI');
  if (hSelesai - hMulai + 1 > CONFIG.KEGIATAN_MAKS_HARI) {
    throw new AppError('Satu kegiatan paling lama ' + CONFIG.KEGIATAN_MAKS_HARI + ' hari.', 'VALIDASI');
  }
  const hIni = hariDariTanggal(hariIniJakarta());
  if (admin.peran !== PERAN.PUSAT && hMulai - hIni < CONFIG.KEGIATAN_MIN_HARI_PENGAJUAN) {
    throw new AppError('Pengajuan paling lambat H-' + CONFIG.KEGIATAN_MIN_HARI_PENGAJUAN +
      ' sebelum kegiatan, agar sempat diverifikasi provinsi.', 'VALIDASI');
  }
  if (hSelesai < hIni) throw new AppError('Tanggal kegiatan sudah lewat.', 'VALIDASI');

  const jenis = String(data.jenis || '').trim().toLowerCase();
  if (jenis !== 'luring' && jenis !== 'daring') throw new AppError('Jenis kegiatan harus luring atau daring.', 'VALIDASI');
  const tempat = rapikanTeks(data.tempat);
  const tautan = String(data.tautan || '').trim();
  if (jenis === 'luring' && tempat.length < 3) throw new AppError('Tempat kegiatan wajib diisi untuk kegiatan luring.', 'VALIDASI');
  if (jenis === 'daring' && !/^https:\/\/\S+$/i.test(tautan)) {
    throw new AppError('Tautan kegiatan daring wajib diisi dan diawali https://', 'VALIDASI');
  }
  if (tautan && !/^https:\/\/\S+$/i.test(tautan)) throw new AppError('Tautan harus diawali https://', 'VALIDASI');

  const jp = Number(data.jp);
  if (!Number.isInteger(jp) || jp < 1 || jp > 200) throw new AppError('JP harus bilangan bulat 1–200.', 'VALIDASI');

  const narasumber = rapikanTeks(data.narasumber);
  if (narasumber.length < 3) throw new AppError('Narasumber wajib diisi.', 'VALIDASI');
  const ttdNama = rapikanTeks(data.penandatangan_nama);
  const ttdJabatan = rapikanTeks(data.penandatangan_jabatan);
  if (ttdNama.length < 3) throw new AppError('Nama penandatangan sertifikat wajib diisi.', 'VALIDASI');
  if (ttdJabatan.length < 3) throw new AppError('Jabatan penandatangan sertifikat wajib diisi.', 'VALIDASI');

  [judul, tempat, narasumber, ttdNama, ttdJabatan].forEach(function (s) {
    if (s.length > 300) throw new AppError('Isian terlalu panjang.', 'VALIDASI');
  });

  return {
    judul: judul, tanggal_mulai: mulai, tanggal_selesai: selesai, jenis: jenis,
    tempat: tempat, tautan: tautan, jp: jp, narasumber: narasumber,
    penandatangan_nama: ttdNama, penandatangan_jabatan: ttdJabatan,
  };
}

function kegiatan_idBerikut_() {
  const c = db_baca('counter');
  let noBaris = 0, nilai = 0;
  c.rows.forEach(function (r, i) {
    if (r[c.kol.kunci] === COUNTER_KEGIATAN) { noBaris = i + 2; nilai = Number(r[c.kol.nilai]) || 0; }
  });
  const berikut = nilai + 1;
  if (noBaris) db_ubah(c, noBaris, { nilai: berikut });
  else db_tambah('counter', { kunci: COUNTER_KEGIATAN, nilai: berikut });
  return 'KEG-' + formatTanggal(new Date(), 'yyyy') + '-' + ('0000' + berikut).slice(-4);
}

function kegiatan_admin_(token) {
  return admin_profil_(admin_dariSesi_(db_baca('admin'), token).obj);
}

// ---------- Aksi API (admin) ----------

/** admin.ajukanKegiatan — data: isian kegiatan. Level & wilayah otomatis dari akun admin. */
function kegiatan_ajukan(data, token) {
  const admin = kegiatan_admin_(token);
  const isian = kegiatan_validasi_(data, admin);
  const level = admin.peran === PERAN.PUSAT ? LEVEL_KEGIATAN.PROVINSI
    : admin.peran === PERAN.KOTA ? LEVEL_KEGIATAN.KOTA : LEVEL_KEGIATAN.KECAMATAN;
  const langsungSetuju = admin.peran === PERAN.PUSAT;
  const sekarang = new Date();

  return db_denganLock(function () {
    const id = kegiatan_idBerikut_();
    const baris = Object.assign({
      id_kegiatan: id,
      level: level,
      wilayah_sudin: level === LEVEL_KEGIATAN.PROVINSI ? '' : admin.wilayah_sudin,
      kecamatan: level === LEVEL_KEGIATAN.KECAMATAN ? admin.kecamatan : '',
      ttd_file_id: '',
      status: langsungSetuju ? STATUS_KEGIATAN.DISETUJUI : STATUS_KEGIATAN.DIAJUKAN,
      diajukan_oleh: admin.username,
      diajukan_at: sekarang,
      diverifikasi_oleh: langsungSetuju ? admin.username : '',
      diverifikasi_at: langsungSetuju ? sekarang : '',
      catatan_verifikasi: langsungSetuju ? 'Kegiatan provinsi' : '',
    }, isian);
    db_tambah('kegiatan', baris);
    db_log(admin.username, 'kegiatan.ajukan', id, isian.judul);
    return kegiatan_obj_(baris);
  });
}

/**
 * admin.ubahKegiatan — data: { id_kegiatan, ...isian }.
 * Hanya saat status diajukan atau ditolak. Kegiatan yang ditolak lalu diubah otomatis diajukan ulang.
 */
function kegiatan_ubah(data, token) {
  const admin = kegiatan_admin_(token);
  const isian = kegiatan_validasi_(data, admin);
  return db_denganLock(function () {
    const t = db_baca('kegiatan');
    const k = kegiatan_temukan_(t, data.id_kegiatan);
    if (!k) throw new AppError('Kegiatan tidak ditemukan.', 'VALIDASI');
    const lama = kegiatan_obj_(k.obj);
    if (!kegiatan_bolehUbah_(admin, lama)) throw new AppError('Anda tidak berwenang mengubah kegiatan ini.', 'AKSES');
    if (lama.status !== STATUS_KEGIATAN.DIAJUKAN && lama.status !== STATUS_KEGIATAN.DITOLAK) {
      throw new AppError('Kegiatan yang sudah ' + lama.status + ' tidak bisa diubah.', 'VALIDASI');
    }
    const perubahan = Object.assign({}, isian);
    if (lama.status === STATUS_KEGIATAN.DITOLAK && lama.level !== LEVEL_KEGIATAN.PROVINSI) {
      perubahan.status = STATUS_KEGIATAN.DIAJUKAN;
      perubahan.diajukan_at = new Date();
    }
    db_ubah(t, k.noBaris, perubahan);
    db_log(admin.username, 'kegiatan.ubah', lama.id_kegiatan, perubahan.status ? 'diajukan ulang' : '');
    return kegiatan_obj_(Object.assign({}, k.obj, perubahan));
  });
}

/** admin.batalkanKegiatan — data: { id_kegiatan, alasan } */
function kegiatan_batalkan(data, token) {
  const admin = kegiatan_admin_(token);
  const alasan = rapikanTeks(data.alasan);
  if (alasan.length < 3) throw new AppError('Tuliskan alasan pembatalan.', 'VALIDASI');
  return db_denganLock(function () {
    const t = db_baca('kegiatan');
    const k = kegiatan_temukan_(t, data.id_kegiatan);
    if (!k) throw new AppError('Kegiatan tidak ditemukan.', 'VALIDASI');
    const lama = kegiatan_obj_(k.obj);
    if (!kegiatan_bolehUbah_(admin, lama)) throw new AppError('Anda tidak berwenang membatalkan kegiatan ini.', 'AKSES');
    if (lama.status === STATUS_KEGIATAN.DIBATALKAN || lama.status_tampil === 'selesai') {
      throw new AppError('Kegiatan ini sudah ' + lama.status_tampil + '.', 'VALIDASI');
    }
    const perubahan = { status: STATUS_KEGIATAN.DIBATALKAN, catatan_verifikasi: 'Dibatalkan: ' + alasan };
    db_ubah(t, k.noBaris, perubahan);
    db_log(admin.username, 'kegiatan.batalkan', lama.id_kegiatan, alasan);
    return kegiatan_obj_(Object.assign({}, k.obj, perubahan));
  });
}

/** admin.verifikasiKegiatan — data: { id_kegiatan, keputusan: 'setujui'|'tolak', catatan? }. Khusus admin pusat. */
function kegiatan_verifikasi(data, token) {
  const admin = kegiatan_admin_(token);
  if (admin.peran !== PERAN.PUSAT) throw new AppError('Verifikasi kegiatan hanya oleh admin pusat.', 'AKSES');
  const keputusan = String(data.keputusan || '');
  if (keputusan !== 'setujui' && keputusan !== 'tolak') throw new AppError('Keputusan harus setujui atau tolak.', 'VALIDASI');
  const catatan = rapikanTeks(data.catatan);
  if (keputusan === 'tolak' && catatan.length < 5) throw new AppError('Tuliskan alasan penolakan agar pengaju bisa memperbaiki.', 'VALIDASI');
  return db_denganLock(function () {
    const t = db_baca('kegiatan');
    const k = kegiatan_temukan_(t, data.id_kegiatan);
    if (!k) throw new AppError('Kegiatan tidak ditemukan.', 'VALIDASI');
    const lama = kegiatan_obj_(k.obj);
    if (lama.status !== STATUS_KEGIATAN.DIAJUKAN) throw new AppError('Hanya kegiatan berstatus diajukan yang bisa diverifikasi.', 'VALIDASI');
    const perubahan = {
      status: keputusan === 'setujui' ? STATUS_KEGIATAN.DISETUJUI : STATUS_KEGIATAN.DITOLAK,
      diverifikasi_oleh: admin.username,
      diverifikasi_at: new Date(),
      catatan_verifikasi: catatan,
    };
    db_ubah(t, k.noBaris, perubahan);
    db_log(admin.username, 'kegiatan.' + (keputusan === 'setujui' ? 'setujui' : 'tolak'), lama.id_kegiatan, catatan);
    return kegiatan_obj_(Object.assign({}, k.obj, perubahan));
  });
}

/** admin.daftarKegiatan — data: { status? } Kegiatan dalam lingkup admin, terbaru dulu. */
function kegiatan_daftarAdmin(data, token) {
  const admin = kegiatan_admin_(token);
  const status = String(data.status || '').toLowerCase();
  const t = db_baca('kegiatan');
  const hasil = [];
  t.rows.forEach(function (r) {
    if (db_barisKosong(r)) return;
    const raw = db_keObjek(t, r);
    const k = kegiatan_obj_(raw);
    if (!kegiatan_dalamLingkup_(admin, k)) return;
    if (status && k.status_tampil !== status) return;
    k.ada_ttd = !!String(raw.ttd_file_id || '').trim();
    k.boleh_ubah = kegiatan_bolehUbah_(admin, k);
    k.boleh_verifikasi = admin.peran === PERAN.PUSAT && k.status === STATUS_KEGIATAN.DIAJUKAN;
    hasil.push(k);
  });
  hasil.sort(function (a, b) { return a.tanggal_mulai < b.tanggal_mulai ? 1 : a.tanggal_mulai > b.tanggal_mulai ? -1 : 0; });
  return hasil;
}

// ---------- Aksi API (publik) ----------

/**
 * kegiatan.agenda — kegiatan yang DISETUJUI dan belum selesai, terdekat dulu.
 * Tautan daring tidak ditampilkan di agenda publik (dibagikan lewat daftar hadir, tahap 6).
 */
function kegiatan_agenda() {
  const t = db_baca('kegiatan');
  const hIni = hariDariTanggal(hariIniJakarta());
  const hasil = [];
  t.rows.forEach(function (r) {
    if (db_barisKosong(r)) return;
    const k = kegiatan_obj_(db_keObjek(t, r));
    if (k.status !== STATUS_KEGIATAN.DISETUJUI || hariDariTanggal(k.tanggal_selesai) < hIni) return;
    hasil.push({
      id_kegiatan: k.id_kegiatan, judul: k.judul, tanggal_mulai: k.tanggal_mulai, tanggal_selesai: k.tanggal_selesai,
      jenis: k.jenis, tempat: k.jenis === 'luring' ? k.tempat : 'Daring', jp: k.jp, narasumber: k.narasumber,
      level: k.level, wilayah_sudin: k.wilayah_sudin, kecamatan: k.kecamatan,
    });
  });
  hasil.sort(function (a, b) { return a.tanggal_mulai < b.tanggal_mulai ? -1 : a.tanggal_mulai > b.tanggal_mulai ? 1 : 0; });
  return hasil;
}
