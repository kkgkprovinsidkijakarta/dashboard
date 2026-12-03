/**
 * TAHAP 5a — Admin: login, akun admin berjenjang, dan pengelolaan anggota.
 *
 * Peran (SPEC §6):
 *  - pusat     : semua data; membuat admin pusat & kota; reset/nonaktifkan admin kota.
 *  - kota      : anggota di wilayah sudinnya; membuat, reset, nonaktifkan admin kecamatan di wilayahnya.
 *  - kecamatan : (kegiatan, tahap 5b) — tidak mengelola data anggota.
 *
 * Username admin = nomor anggota orang tersebut. Sandi admin terpisah dari sandi anggota.
 * Admin pusat pertama dibuat dari editor Apps Script dengan buatAdminPusat().
 */

// ---------- Fungsi editor (dijalankan pemilik spreadsheet) ----------

/**
 * Membuat admin pusat. Ganti nomor di bawah, lalu Jalankan.
 * Sandi sementara ditampilkan di Log eksekusi; berikan ke orangnya secara pribadi.
 */
function buatAdminPusat() {
  const NOMOR_ANGGOTA = 'ISI-NOMOR-ANGGOTA'; // contoh: 'KKGK-2025-00001-5'
  const hasil = admin_buat_(null, { username: NOMOR_ANGGOTA, peran: PERAN.PUSAT });
  console.log('Admin pusat dibuat: ' + hasil.username + '\nSandi sementara: ' + hasil.sandi_sementara +
    '\nWajib diganti saat masuk pertama kali.');
}

/** Jalur pemulihan terakhir: reset sandi admin mana pun (termasuk pusat). Ganti nomor, lalu Jalankan. */
function resetSandiAdminDariEditor() {
  const USERNAME = 'ISI-NOMOR-ANGGOTA';
  const sandi = db_denganLock(function () {
    const t = db_baca('admin');
    const a = admin_temukan_(t, USERNAME);
    if (!a) throw new Error('Admin ' + USERNAME + ' tidak ditemukan.');
    return admin_setSandiSementara_(t, a, 'editor');
  });
  console.log('Sandi sementara untuk ' + USERNAME + ': ' + sandi);
}

// ---------- Bantuan ----------

function admin_temukan_(tabel, username) {
  const u = normalisasiNoAnggota(username);
  if (!u) return null;
  for (let i = 0; i < tabel.rows.length; i++) {
    if (normalisasiNoAnggota(tabel.rows[i][tabel.kol.username]) === u) {
      return { noBaris: i + 2, obj: db_keObjek(tabel, tabel.rows[i]) };
    }
  }
  return null;
}

function admin_profil_(o) {
  return {
    username: normalisasiNoAnggota(o.username),
    nama: rapikanTeks(o.nama),
    peran: String(o.peran || ''),
    wilayah_sudin: rapikanTeks(o.wilayah_sudin),
    kecamatan: rapikanTeks(o.kecamatan),
    status: String(o.status || ''),
    wajib_ganti_sandi: keBoolean(o.wajib_ganti_sandi),
    dibuat_oleh: String(o.dibuat_oleh || ''),
    dibuat_at: formatTanggal(o.dibuat_at),
  };
}

/**
 * Admin dari token sesi. Memeriksa status aktif, sidik sandi, dan (kecuali diizinkan)
 * kewajiban mengganti sandi sementara.
 */
function admin_dariSesi_(tabel, token, bolehWajibGanti) {
  const sesi = sesi_ambil(token, 'admin');
  const a = admin_temukan_(tabel, sesi.username);
  if (!a || !anggota_aktif_(a.obj)) {
    sesi_hapus(token);
    throw new AppError('Akun admin tidak aktif.', 'NONAKTIF');
  }
  if (sesi.h !== sidikSandi(a.obj.hash_sandi)) {
    sesi_hapus(token);
    throw new AppError('Sesi berakhir karena kata sandi berubah. Silakan masuk lagi.', 'SESI');
  }
  if (!bolehWajibGanti && keBoolean(a.obj.wajib_ganti_sandi)) {
    throw new AppError('Ganti kata sandi sementara Anda terlebih dahulu.', 'WAJIB_GANTI_SANDI');
  }
  return a;
}

/** Boleh mereset/menonaktifkan admin target? */
function admin_bolehKelolaAdmin_(pelaku, target) {
  if (normalisasiNoAnggota(pelaku.username) === normalisasiNoAnggota(target.username)) return false;
  if (pelaku.peran === PERAN.PUSAT) return target.peran === PERAN.KOTA;
  if (pelaku.peran === PERAN.KOTA) {
    return target.peran === PERAN.KECAMATAN && kunciTeks(target.wilayah_sudin) === kunciTeks(pelaku.wilayah_sudin);
  }
  return false;
}

/** Boleh melihat admin target di daftar? */
function admin_bolehLihatAdmin_(pelaku, target) {
  if (pelaku.peran === PERAN.PUSAT) return true;
  if (normalisasiNoAnggota(pelaku.username) === normalisasiNoAnggota(target.username)) return true;
  return admin_bolehKelolaAdmin_(pelaku, target);
}

/** Anggota ini dalam lingkup admin? (wilayah dihitung dari sekolah anggota) */
function admin_lingkupAnggota_(pelaku, anggotaObj) {
  if (pelaku.peran === PERAN.PUSAT) return true;
  if (pelaku.peran === PERAN.KOTA) {
    return kunciTeks(anggota_sekolah(anggotaObj).wilayah_sudin) === kunciTeks(pelaku.wilayah_sudin);
  }
  return false;
}

function admin_wajibKelolaAnggota_(pelaku) {
  if (pelaku.peran !== PERAN.PUSAT && pelaku.peran !== PERAN.KOTA) {
    throw new AppError('Peran Anda tidak mengelola data anggota.', 'AKSES');
  }
}

function admin_setSandiSementara_(tabel, a, pelaku) {
  const sandi = sandiSementara(CONFIG.SANDI_SEMENTARA_PANJANG);
  const salt = buatSalt();
  const perubahan = {
    salt: salt,
    hash_sandi: hashSandi(salt, sandi),
    wajib_ganti_sandi: true,
    gagal_login: 0,
    terkunci_sampai: '',
  };
  if ('diubah_at' in tabel.kol) perubahan.diubah_at = new Date();
  db_ubah(tabel, a.noBaris, perubahan);
  const id = tabel.kunci === 'admin' ? a.obj.username : a.obj.no_anggota;
  db_log(pelaku, tabel.kunci + '.resetSandi', normalisasiNoAnggota(id), '');
  return sandi;
}

function admin_validStatus_(status) {
  const s = String(status || '').trim().toLowerCase();
  if (s !== STATUS_ANGGOTA.AKTIF && s !== STATUS_ANGGOTA.NONAKTIF) {
    throw new AppError('Status harus aktif atau nonaktif.', 'VALIDASI');
  }
  return s;
}

/**
 * Membuat akun admin. pelaku = null berarti dari editor (hanya untuk admin pusat).
 * data: { username (no anggota), peran, wilayah_sudin?, kecamatan? }
 */
function admin_buat_(pelaku, data) {
  const peran = String(data.peran || '').trim().toLowerCase();
  if ([PERAN.PUSAT, PERAN.KOTA, PERAN.KECAMATAN].indexOf(peran) === -1) {
    throw new AppError('Peran tidak dikenal.', 'VALIDASI');
  }

  // Wewenang
  let wilayah = '', kecamatan = '';
  if (!pelaku) {
    if (peran !== PERAN.PUSAT) throw new AppError('Dari editor hanya bisa membuat admin pusat.', 'AKSES');
  } else if (pelaku.peran === PERAN.PUSAT) {
    if (peran === PERAN.KECAMATAN) throw new AppError('Admin kecamatan dibuat oleh admin kota.', 'AKSES');
  } else if (pelaku.peran === PERAN.KOTA) {
    if (peran !== PERAN.KECAMATAN) throw new AppError('Admin kota hanya dapat membuat admin kecamatan.', 'AKSES');
  } else {
    throw new AppError('Peran Anda tidak dapat membuat akun admin.', 'AKSES');
  }

  // Lingkup wilayah
  if (peran === PERAN.KOTA) {
    const w = ref_wilayah().filter(function (x) { return kunciTeks(x.nama) === kunciTeks(data.wilayah_sudin); })[0];
    if (!w) throw new AppError('Pilih wilayah sudin untuk admin kota.', 'VALIDASI');
    wilayah = w.nama;
  } else if (peran === PERAN.KECAMATAN) {
    const lok = ref_validLokasi(pelaku.wilayah_sudin, data.kecamatan, '');
    wilayah = lok.wilayah_sudin;
    kecamatan = lok.kecamatan;
  }

  return db_denganLock(function () {
    const ta = db_baca('anggota');
    const anggota = anggota_temukan_(ta, data.username);
    if (!anggota || !anggota_aktif_(anggota.obj)) {
      throw new AppError('Nomor anggota tidak ditemukan atau tidak aktif. Admin harus terdaftar sebagai anggota.', 'VALIDASI');
    }
    const t = db_baca('admin');
    const username = normalisasiNoAnggota(anggota.obj.no_anggota);
    if (admin_temukan_(t, username)) throw new AppError('Anggota ini sudah punya akun admin.', 'DUPLIKAT');

    const sandi = sandiSementara(CONFIG.SANDI_SEMENTARA_PANJANG);
    const salt = buatSalt();
    db_tambah('admin', {
      username: username,
      nama: rapikanTeks(anggota.obj.nama),
      peran: peran,
      wilayah_sudin: wilayah,
      kecamatan: kecamatan,
      hp: normalisasiHp(anggota.obj.hp) || '',
      email: String(anggota.obj.email || ''),
      salt: salt,
      hash_sandi: hashSandi(salt, sandi),
      wajib_ganti_sandi: true,
      gagal_login: 0,
      terkunci_sampai: '',
      status: STATUS_ANGGOTA.AKTIF,
      dibuat_oleh: pelaku ? pelaku.username : 'editor',
      dibuat_at: new Date(),
    });
    db_log(pelaku ? pelaku.username : 'editor', 'admin.buat', username, peran + (wilayah ? ' · ' + wilayah : '') + (kecamatan ? ' · ' + kecamatan : ''));
    return { username: username, nama: rapikanTeks(anggota.obj.nama), peran: peran, sandi_sementara: sandi };
  });
}

// ---------- Aksi API: akun sendiri ----------

/** admin.login — data: { username, sandi } */
function admin_login(data) {
  const username = normalisasiNoAnggota(data.username);
  const sandi = String(data.sandi || '');
  if (!username || !sandi) throw new AppError('Username dan kata sandi wajib diisi.', 'VALIDASI');
  return db_denganLock(function () {
    const t = db_baca('admin');
    const a = admin_temukan_(t, username);
    if (!a) throw new AppError('Username atau kata sandi salah.', 'LOGIN_GAGAL');
    auth_cekSandi_(t, a, sandi, {
      id: username,
      pesanNonaktif: 'Akun admin tidak aktif. Hubungi admin di atas Anda.',
      pesanSalah: 'Username atau kata sandi salah.',
    });
    db_log(username, 'admin.login', username, '');
    const token = sesi_buat({ jenis: 'admin', username: username, h: sidikSandi(a.obj.hash_sandi) });
    return { token: token, profil: admin_profil_(a.obj) };
  });
}

/** admin.saya */
function admin_saya(token) {
  return admin_profil_(admin_dariSesi_(db_baca('admin'), token, true).obj);
}

/** admin.gantiSandi — data: { sandi_lama, sandi_baru } */
function admin_gantiSandi(data, token) {
  const lama = String(data.sandi_lama || ''), baru = String(data.sandi_baru || '');
  if (baru.length < 8) throw new AppError('Kata sandi admin minimal 8 karakter.', 'VALIDASI');
  if (baru.length > 100) throw new AppError('Kata sandi baru terlalu panjang.', 'VALIDASI');
  if (baru === lama) throw new AppError('Kata sandi baru harus berbeda dari yang lama.', 'VALIDASI');
  return db_denganLock(function () {
    const t = db_baca('admin');
    const a = admin_dariSesi_(t, token, true);
    auth_cekSandi_(t, a, lama, {
      id: a.obj.username,
      pesanNonaktif: 'Akun admin tidak aktif.',
      pesanSalah: 'Kata sandi saat ini salah.',
    });
    const salt = buatSalt();
    const hashBaru = hashSandi(salt, baru);
    db_ubah(t, a.noBaris, { salt: salt, hash_sandi: hashBaru, wajib_ganti_sandi: false, gagal_login: 0, terkunci_sampai: '' });
    const u = normalisasiNoAnggota(a.obj.username);
    db_log(u, 'admin.gantiSandi', u, '');
    sesi_hapus(token);
    return {
      pesan: 'Kata sandi berhasil diganti.',
      token: sesi_buat({ jenis: 'admin', username: u, h: sidikSandi(hashBaru) }),
    };
  });
}

// ---------- Aksi API: akun admin lain ----------

/** admin.daftarAdmin — admin yang boleh dilihat pelaku. */
function admin_daftarAdmin(token) {
  const t = db_baca('admin');
  const pelaku = admin_profil_(admin_dariSesi_(t, token).obj);
  const hasil = [];
  t.rows.forEach(function (r) {
    if (db_barisKosong(r)) return;
    const p = admin_profil_(db_keObjek(t, r));
    if (!admin_bolehLihatAdmin_(pelaku, p)) return;
    p.boleh_kelola = admin_bolehKelolaAdmin_(pelaku, p);
    hasil.push(p);
  });
  return hasil;
}

/** admin.buatAdmin — data: { username, peran, wilayah_sudin?, kecamatan? } */
function admin_buatAdmin(data, token) {
  const pelaku = admin_profil_(admin_dariSesi_(db_baca('admin'), token).obj);
  return admin_buat_(pelaku, data);
}

/** admin.resetSandiAdmin — data: { username } */
function admin_resetSandiAdmin(data, token) {
  return db_denganLock(function () {
    const t = db_baca('admin');
    const pelaku = admin_profil_(admin_dariSesi_(t, token).obj);
    const a = admin_temukan_(t, data.username);
    if (!a || !admin_bolehKelolaAdmin_(pelaku, admin_profil_(a.obj))) {
      throw new AppError('Anda tidak berwenang atas akun admin ini.', 'AKSES');
    }
    return { username: normalisasiNoAnggota(a.obj.username), sandi_sementara: admin_setSandiSementara_(t, a, pelaku.username) };
  });
}

/** admin.ubahStatusAdmin — data: { username, status } */
function admin_ubahStatusAdmin(data, token) {
  const status = admin_validStatus_(data.status);
  return db_denganLock(function () {
    const t = db_baca('admin');
    const pelaku = admin_profil_(admin_dariSesi_(t, token).obj);
    const a = admin_temukan_(t, data.username);
    if (!a || !admin_bolehKelolaAdmin_(pelaku, admin_profil_(a.obj))) {
      throw new AppError('Anda tidak berwenang atas akun admin ini.', 'AKSES');
    }
    db_ubah(t, a.noBaris, { status: status });
    db_log(pelaku.username, 'admin.ubahStatus', normalisasiNoAnggota(a.obj.username), status);
    return admin_profil_(Object.assign({}, a.obj, { status: status }));
  });
}

// ---------- Aksi API: kelola anggota ----------

function admin_anggotaUntukAdmin_(obj) {
  const p = anggota_profil_(obj);
  delete p.wajib_persetujuan;
  p.terkunci = obj.terkunci_sampai instanceof Date && obj.terkunci_sampai > new Date();
  return p;
}

/**
 * admin.cariAnggota — data: { q?, hanya_manual?, status? }
 * q kosong = semua anggota dalam lingkup (dibatasi CONFIG.ADMIN_CARI_MAKS).
 * Pencarian pada nama, nomor anggota, HP, email, dan nama sekolah.
 */
function admin_cariAnggota(data, token) {
  const pelaku = admin_profil_(admin_dariSesi_(db_baca('admin'), token).obj);
  admin_wajibKelolaAnggota_(pelaku);
  const kata = rapikanTeks(data.q).toLowerCase().split(' ').filter(Boolean);
  const status = String(data.status || '').toLowerCase();
  const t = db_baca('anggota');
  const hasil = [];
  let total = 0;
  t.rows.forEach(function (r) {
    if (db_barisKosong(r)) return;
    const o = db_keObjek(t, r);
    if (!admin_lingkupAnggota_(pelaku, o)) return;
    const p = admin_anggotaUntukAdmin_(o);
    if (data.hanya_manual && !p.input_manual) return;
    if (status && p.status.toLowerCase() !== status) return;
    const teks = [p.nama, p.no_anggota, p.hp, p.email, p.nama_sekolah].join(' ').toLowerCase();
    if (!kata.every(function (k) { return teks.indexOf(k) !== -1; })) return;
    total++;
    if (hasil.length < CONFIG.ADMIN_CARI_MAKS) hasil.push(p);
  });
  return { hasil: hasil, total: total, dipotong: total > hasil.length };
}

function admin_anggotaDalamLingkup_(t, pelaku, noAnggota) {
  const a = anggota_temukan_(t, noAnggota);
  if (!a) throw new AppError('Anggota tidak ditemukan.', 'VALIDASI');
  if (!admin_lingkupAnggota_(pelaku, a.obj)) throw new AppError('Anggota ini di luar wilayah Anda.', 'AKSES');
  return a;
}

/** admin.resetSandiAnggota — data: { no_anggota } */
function admin_resetSandiAnggota(data, token) {
  const pelaku = admin_profil_(admin_dariSesi_(db_baca('admin'), token).obj);
  admin_wajibKelolaAnggota_(pelaku);
  return db_denganLock(function () {
    const t = db_baca('anggota');
    const a = admin_anggotaDalamLingkup_(t, pelaku, data.no_anggota);
    return { no_anggota: normalisasiNoAnggota(a.obj.no_anggota), sandi_sementara: admin_setSandiSementara_(t, a, pelaku.username) };
  });
}

/** admin.ubahStatusAnggota — data: { no_anggota, status } */
function admin_ubahStatusAnggota(data, token) {
  const status = admin_validStatus_(data.status);
  const pelaku = admin_profil_(admin_dariSesi_(db_baca('admin'), token).obj);
  admin_wajibKelolaAnggota_(pelaku);
  return db_denganLock(function () {
    const t = db_baca('anggota');
    const a = admin_anggotaDalamLingkup_(t, pelaku, data.no_anggota);
    db_ubah(t, a.noBaris, { status: status, diubah_at: new Date() });
    db_log(pelaku.username, 'anggota.ubahStatus', normalisasiNoAnggota(a.obj.no_anggota), status);
    return admin_anggotaUntukAdmin_(Object.assign({}, a.obj, { status: status }));
  });
}

/**
 * admin.koreksiSekolah — data: { no_anggota, npsn }
 * Mengganti sekolah anggota (biasanya yang diketik manual) dengan sekolah dari daftar.
 * Admin kota hanya boleh memilih sekolah di wilayahnya sendiri.
 */
function admin_koreksiSekolah(data, token) {
  const pelaku = admin_profil_(admin_dariSesi_(db_baca('admin'), token).obj);
  admin_wajibKelolaAnggota_(pelaku);
  const s = ref_cariSekolah(data.npsn);
  if (!s) throw new AppError('Sekolah dengan NPSN tersebut tidak ditemukan atau tidak aktif.', 'VALIDASI');
  if (pelaku.peran === PERAN.KOTA && kunciTeks(s.wilayah_sudin) !== kunciTeks(pelaku.wilayah_sudin)) {
    throw new AppError('Sekolah tujuan berada di luar wilayah Anda. Minta admin pusat untuk memindahkan.', 'AKSES');
  }
  return db_denganLock(function () {
    const t = db_baca('anggota');
    const a = admin_anggotaDalamLingkup_(t, pelaku, data.no_anggota);
    const lama = anggota_sekolah(a.obj).nama_sekolah;
    const perubahan = {
      npsn: s.npsn, nama_sekolah: '', input_manual: false,
      wilayah_sudin: '', kecamatan: '', kelurahan: '', diubah_at: new Date(),
    };
    db_ubah(t, a.noBaris, perubahan);
    db_log(pelaku.username, 'anggota.koreksiSekolah', normalisasiNoAnggota(a.obj.no_anggota), lama + ' → ' + s.npsn);
    return admin_anggotaUntukAdmin_(Object.assign({}, a.obj, perubahan));
  });
}
