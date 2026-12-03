/**
 * TAHAP 6 — Daftar hadir (SPEC §7.1).
 *
 * - Satu link per kegiatan; daftar hadir TERBUKA hanya pada tanggal kegiatan (00.00–23.59 WIB),
 *   diperiksa di server. Kegiatan beberapa hari: kehadiran dicatat per tanggal (tanggal_sesi).
 * - Anggota: ketik nomor → tampil nama & unit kerja → konfirmasi. Sekali per hari per kegiatan.
 * - Non-anggota: nama, unit kerja, email + persetujuan data. Sekali per hari per email.
 * - Tautan kegiatan daring baru diberikan setelah peserta tercatat hadir.
 */

// ---------- Bantuan ----------

function hadir_kegiatanTerbuka_(id) {
  const t = db_baca('kegiatan');
  const k = kegiatan_temukan_(t, id);
  if (!k) throw new AppError('Kegiatan tidak ditemukan.', 'VALIDASI');
  const o = kegiatan_obj_(k.obj);
  if (o.status !== STATUS_KEGIATAN.DISETUJUI) throw new AppError('Daftar hadir kegiatan ini tidak tersedia.', 'TUTUP');
  const hari = hariIniJakarta();
  const h = hariDariTanggal(hari);
  if (h < hariDariTanggal(o.tanggal_mulai)) {
    throw new AppError('Daftar hadir baru dibuka pada hari kegiatan (' + o.tanggal_mulai + ').', 'TUTUP');
  }
  if (h > hariDariTanggal(o.tanggal_selesai)) throw new AppError('Daftar hadir sudah ditutup.', 'TUTUP');
  return { kegiatan: o, tanggal: hari };
}

function hadir_infoPublik_(o) {
  return {
    id_kegiatan: o.id_kegiatan, judul: o.judul, tanggal_mulai: o.tanggal_mulai, tanggal_selesai: o.tanggal_selesai,
    jenis: o.jenis, tempat: o.jenis === 'luring' ? o.tempat : 'Daring', jp: o.jp, narasumber: o.narasumber,
    level: o.level, wilayah_sudin: o.wilayah_sudin, kecamatan: o.kecamatan,
  };
}

/** Sudah tercatat hari ini? kunci = no_anggota atau email non-anggota. */
function hadir_sudah_(tabel, id, tanggal, noAnggota, email) {
  const k = tabel.kol;
  return tabel.rows.some(function (r) {
    if (db_barisKosong(r)) return false;
    if (String(r[k.id_kegiatan]).trim().toUpperCase() !== id) return false;
    if (kegiatan_tanggal_(r[k.tanggal_sesi]) !== tanggal) return false;
    if (noAnggota) return normalisasiNoAnggota(r[k.no_anggota]) === noAnggota;
    return !r[k.no_anggota] && normalisasiEmail(r[k.email_non_anggota]) === email;
  });
}

function hadir_anggotaAktif_(noAnggota) {
  const t = db_baca('anggota');
  const a = anggota_temukan_(t, noAnggota);
  if (!a || !anggota_aktif_(a.obj)) {
    throw new AppError('Nomor anggota tidak ditemukan. Periksa kembali, atau isi sebagai peserta non-anggota.', 'VALIDASI');
  }
  return a.obj;
}

// ---------- Aksi API (publik) ----------

/** kehadiran.info — data: { id_kegiatan } → info kegiatan + apakah daftar hadir terbuka hari ini. */
function hadir_info(data) {
  const t = db_baca('kegiatan');
  const k = kegiatan_temukan_(t, data.id_kegiatan);
  if (!k) throw new AppError('Kegiatan tidak ditemukan.', 'VALIDASI');
  const o = kegiatan_obj_(k.obj);
  if (o.status !== STATUS_KEGIATAN.DISETUJUI) throw new AppError('Daftar hadir kegiatan ini tidak tersedia.', 'TUTUP');
  let buka = true, alasan = '';
  try { hadir_kegiatanTerbuka_(o.id_kegiatan); } catch (e) { buka = false; alasan = e.message; }
  return Object.assign(hadir_infoPublik_(o), { buka: buka, alasan: alasan, hari_ini: hariIniJakarta() });
}

/** kehadiran.cekAnggota — data: { id_kegiatan, no_anggota } → nama & unit kerja untuk konfirmasi. */
function hadir_cekAnggota(data) {
  const sesi = hadir_kegiatanTerbuka_(data.id_kegiatan);
  const no = normalisasiNoAnggota(data.no_anggota);
  const o = hadir_anggotaAktif_(no);
  const s = anggota_sekolah(o);
  return {
    no_anggota: normalisasiNoAnggota(o.no_anggota),
    nama: rapikanTeks(o.nama),
    unit_kerja: s.nama_sekolah,
    sudah_hadir: hadir_sudah_(db_baca('kehadiran'), sesi.kegiatan.id_kegiatan, sesi.tanggal, normalisasiNoAnggota(o.no_anggota), null),
  };
}

/**
 * kehadiran.hadir
 * data: { id_kegiatan, no_anggota }  ATAU
 *       { id_kegiatan, non_anggota: { nama, unit_kerja, email, persetujuan: true } }
 */
function hadir_catat(data) {
  const sesi = hadir_kegiatanTerbuka_(data.id_kegiatan);
  const id = sesi.kegiatan.id_kegiatan;
  let baris, nama;

  if (data.non_anggota) {
    const n = data.non_anggota;
    nama = rapikanTeks(n.nama);
    const unit = rapikanTeks(n.unit_kerja);
    const email = normalisasiEmail(n.email);
    if (nama.length < 3 || nama.length > 150) throw new AppError('Nama lengkap wajib diisi.', 'VALIDASI');
    if (unit.length < 3 || unit.length > 150) throw new AppError('Unit kerja wajib diisi.', 'VALIDASI');
    if (!email) throw new AppError('Email wajib diisi dengan email aktif.', 'VALIDASI');
    if (n.persetujuan !== true) throw new AppError('Setujui pemrosesan data pribadi untuk mengisi daftar hadir.', 'VALIDASI');
    baris = { nama_non_anggota: nama, unit_kerja_non_anggota: unit, email_non_anggota: email, _email: email };
  } else {
    const o = hadir_anggotaAktif_(normalisasiNoAnggota(data.no_anggota));
    nama = rapikanTeks(o.nama);
    baris = { no_anggota: normalisasiNoAnggota(o.no_anggota) };
  }

  return db_denganLock(function () {
    const t = db_baca('kehadiran');
    if (hadir_sudah_(t, id, sesi.tanggal, baris.no_anggota || null, baris._email || null)) {
      throw new AppError('Kehadiran Anda hari ini sudah tercatat.', 'SUDAH_HADIR');
    }
    db_tambah('kehadiran', {
      id_kegiatan: id,
      tanggal_sesi: sesi.tanggal,
      no_anggota: baris.no_anggota || '',
      nama_non_anggota: baris.nama_non_anggota || '',
      unit_kerja_non_anggota: baris.unit_kerja_non_anggota || '',
      email_non_anggota: baris.email_non_anggota || '',
      waktu_absen: new Date(),
    });
    return {
      pesan: 'Terima kasih! Kehadiran ' + nama + ' pada ' + sesi.tanggal + ' sudah tercatat.',
      tanggal_sesi: sesi.tanggal,
      tautan: sesi.kegiatan.jenis === 'daring' ? sesi.kegiatan.tautan : '',
      anggota: !!baris.no_anggota,
    };
  });
}

// ---------- Aksi API (admin) ----------

/** admin.rekapKehadiran — data: { id_kegiatan } */
function hadir_rekap(data, token) {
  const admin = kegiatan_admin_(token);
  const tk = db_baca('kegiatan');
  const k = kegiatan_temukan_(tk, data.id_kegiatan);
  if (!k) throw new AppError('Kegiatan tidak ditemukan.', 'VALIDASI');
  const keg = kegiatan_obj_(k.obj);
  if (!kegiatan_dalamLingkup_(admin, keg)) throw new AppError('Kegiatan ini di luar wilayah Anda.', 'AKSES');

  const t = db_baca('kehadiran');
  const ta = db_baca('anggota');
  const petaAnggota = {};
  ta.rows.forEach(function (r) {
    if (db_barisKosong(r)) return;
    petaAnggota[normalisasiNoAnggota(r[ta.kol.no_anggota])] = db_keObjek(ta, r);
  });
  const kol = t.kol;
  const daftar = [];
  const perHari = {};
  t.rows.forEach(function (r) {
    if (db_barisKosong(r) || String(r[kol.id_kegiatan]).trim().toUpperCase() !== keg.id_kegiatan) return;
    const no = normalisasiNoAnggota(r[kol.no_anggota]);
    const a = no ? petaAnggota[no] : null;
    const tanggal = kegiatan_tanggal_(r[kol.tanggal_sesi]);
    perHari[tanggal] = (perHari[tanggal] || 0) + 1;
    daftar.push({
      tanggal_sesi: tanggal,
      waktu: formatTanggal(r[kol.waktu_absen], 'yyyy-MM-dd HH:mm'),
      jenis: no ? 'anggota' : 'non-anggota',
      no_anggota: no,
      nama: a ? rapikanTeks(a.nama) : rapikanTeks(r[kol.nama_non_anggota]) || '(anggota tidak ditemukan)',
      unit_kerja: a ? anggota_sekolah(a).nama_sekolah : rapikanTeks(r[kol.unit_kerja_non_anggota]),
      email: no ? '' : String(r[kol.email_non_anggota] || ''),
    });
  });
  daftar.sort(function (x, y) { return x.tanggal_sesi === y.tanggal_sesi ? (x.waktu < y.waktu ? -1 : 1) : (x.tanggal_sesi < y.tanggal_sesi ? -1 : 1); });
  return {
    kegiatan: hadir_infoPublik_(keg),
    boleh_hapus: kegiatan_bolehUbah_(admin, keg),
    per_hari: perHari,
    total: daftar.length,
    daftar: daftar,
  };
}

/** admin.hapusKehadiran — data: { id_kegiatan, tanggal_sesi, no_anggota? , email? , alasan } */
function hadir_hapus(data, token) {
  const admin = kegiatan_admin_(token);
  const alasan = rapikanTeks(data.alasan);
  if (alasan.length < 3) throw new AppError('Tuliskan alasan penghapusan.', 'VALIDASI');
  const tk = db_baca('kegiatan');
  const k = kegiatan_temukan_(tk, data.id_kegiatan);
  if (!k) throw new AppError('Kegiatan tidak ditemukan.', 'VALIDASI');
  const keg = kegiatan_obj_(k.obj);
  if (!kegiatan_bolehUbah_(admin, keg)) throw new AppError('Anda tidak berwenang atas kegiatan ini.', 'AKSES');
  const no = normalisasiNoAnggota(data.no_anggota);
  const email = normalisasiEmail(data.email);
  const tanggal = String(data.tanggal_sesi || '').trim();
  return db_denganLock(function () {
    const t = db_baca('kehadiran');
    const kol = t.kol;
    const i = t.rows.findIndex(function (r) {
      if (db_barisKosong(r)) return false;
      if (String(r[kol.id_kegiatan]).trim().toUpperCase() !== keg.id_kegiatan) return false;
      if (kegiatan_tanggal_(r[kol.tanggal_sesi]) !== tanggal) return false;
      return no ? normalisasiNoAnggota(r[kol.no_anggota]) === no
        : !r[kol.no_anggota] && normalisasiEmail(r[kol.email_non_anggota]) === email;
    });
    if (i === -1) throw new AppError('Data kehadiran tidak ditemukan.', 'VALIDASI');
    t.sheet.deleteRow(i + 2);
    db_log(admin.username, 'kehadiran.hapus', keg.id_kegiatan, tanggal + ' · ' + (no || email) + ' · ' + alasan);
    return { pesan: 'Kehadiran dihapus.' };
  });
}
