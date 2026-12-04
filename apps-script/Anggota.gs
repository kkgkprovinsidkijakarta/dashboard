/**
 * TAHAP 2 — API anggota: daftar, cari, login, lihat & ubah data sendiri, ganti sandi.
 */

// ---------- Bantuan internal ----------

function anggota_validasiNama_(nama) {
  nama = rapikanTeks(nama);
  if (nama.length < 3) throw new AppError('Nama lengkap wajib diisi.', 'VALIDASI');
  if (nama.length > 150) throw new AppError('Nama terlalu panjang (maks. 150 karakter).', 'VALIDASI');
  return nama;
}

function anggota_validasiHp_(hp) {
  const hasil = normalisasiHp(hp);
  if (!hasil) throw new AppError('Nomor HP tidak valid. Contoh: 081234567890.', 'VALIDASI');
  return hasil;
}

function anggota_validasiEmail_(email) {
  const hasil = normalisasiEmail(email);
  if (!hasil) throw new AppError('Email wajib diisi dengan email aktif yang masih Anda pakai.', 'VALIDASI');
  return hasil;
}

/**
 * Sekolah dipilih dari daftar (npsn) ATAU diketik manual (nama_sekolah + wilayah_sudin + kecamatan, kelurahan opsional).
 *
 * Nilai yang DISIMPAN ke sheet anggota:
 *  - pilih dari daftar : hanya npsn; nama_sekolah & lokasi dikosongkan, karena selalu dibaca dari sheet sekolah.
 *  - ketik manual      : npsn kosong; nama_sekolah & lokasi diisi dari input, input_manual = TRUE.
 */
function anggota_validasiSekolah_(data) {
  const npsn = String(data.npsn || '').trim();
  if (npsn) {
    if (!ref_cariSekolah(npsn)) {
      throw new AppError('Sekolah yang dipilih tidak ditemukan. Muat ulang halaman lalu pilih lagi.', 'VALIDASI');
    }
    return { npsn: npsn, nama_sekolah: '', input_manual: false, wilayah_sudin: '', kecamatan: '', kelurahan: '' };
  }
  const nama = rapikanTeks(data.nama_sekolah);
  if (nama.length < 4) throw new AppError('Pilih sekolah dari daftar, atau tulis nama sekolah lengkap.', 'VALIDASI');
  if (nama.length > 150) throw new AppError('Nama sekolah terlalu panjang.', 'VALIDASI');
  const lok = ref_validLokasi(data.wilayah_sudin, data.kecamatan, data.kelurahan);
  return {
    npsn: '',
    nama_sekolah: nama,
    input_manual: true,
    wilayah_sudin: lok.wilayah_sudin,
    kecamatan: lok.kecamatan,
    kelurahan: lok.kelurahan,
  };
}

function anggota_temukan_(tabel, no) {
  no = normalisasiNoAnggota(no);
  if (!no) return null;
  for (let i = 0; i < tabel.rows.length; i++) {
    const r = tabel.rows[i];
    if (normalisasiNoAnggota(r[tabel.kol.no_anggota]) === no) {
      return { noBaris: i + 2, obj: db_keObjek(tabel, r) };
    }
  }
  return null;
}

/** Tolak kalau HP/email sudah dipakai anggota lain (semua status). */
function anggota_cekDuplikat_(tabel, hp, email, kecualiNoBaris) {
  for (let i = 0; i < tabel.rows.length; i++) {
    if (i + 2 === kecualiNoBaris) continue;
    const r = tabel.rows[i];
    if (db_barisKosong(r)) continue;
    const hpLain = normalisasiHp(r[tabel.kol.hp]);
    const emailLain = normalisasiEmail(r[tabel.kol.email]);
    if ((hp && hpLain === hp) || (email && emailLain === email)) {
      throw new AppError(
        'Nomor HP atau email ini sudah terdaftar. Cari nama Anda di halaman Daftar Anggota untuk melihat nomor anggota Anda.',
        'DUPLIKAT'
      );
    }
  }
}

/** Nomor urut berikutnya = maks(counter, urut tertinggi yang sudah ada) + 1. */
function anggota_urutBerikut_(tabelAnggota) {
  const c = db_baca('counter');
  let noBarisCounter = 0;
  let nilai = 0;
  c.rows.forEach(function (r, i) {
    if (r[c.kol.kunci] === COUNTER_ANGGOTA) {
      noBarisCounter = i + 2;
      nilai = Number(r[c.kol.nilai]) || 0;
    }
  });
  if (!noBarisCounter) throw new Error('Baris counter "' + COUNTER_ANGGOTA + '" tidak ada. Jalankan setupSheets().');

  tabelAnggota.rows.forEach(function (r) {
    const u = uraiNoAnggota(r[tabelAnggota.kol.no_anggota]);
    if (u && u.urut > nilai) nilai = u.urut;
  });
  const berikut = nilai + 1;
  return {
    urut: berikut,
    simpan: function () { db_ubah(c, noBarisCounter, { nilai: berikut }); },
  };
}

function anggota_aktif_(obj) {
  return String(obj.status).trim().toLowerCase() === STATUS_ANGGOTA.AKTIF;
}

/**
 * Sekolah & lokasi yang berlaku untuk seorang anggota ("join" anggota.npsn → sekolah.npsn).
 * Anggota ber-NPSN selalu memakai data terbaru dari sheet sekolah (termasuk sekolah yang sudah nonaktif).
 */
function anggota_sekolah(obj) {
  const npsn = String(obj.npsn || '').trim();
  if (npsn) {
    const s = ref_petaSekolah()[npsn];
    if (s) {
      return {
        npsn: npsn, nama_sekolah: s.nama_sekolah, input_manual: false,
        wilayah_sudin: s.wilayah_sudin, kecamatan: s.kecamatan, kelurahan: s.kelurahan,
      };
    }
    // NPSN terhapus dari sheet sekolah: tampilkan apa adanya agar admin bisa memperbaikinya
    return {
      npsn: npsn, nama_sekolah: 'NPSN ' + npsn + ' (tidak ada di data sekolah)', input_manual: false,
      wilayah_sudin: '', kecamatan: '', kelurahan: '',
    };
  }
  return {
    npsn: '',
    nama_sekolah: rapikanTeks(obj.nama_sekolah),
    input_manual: true,
    wilayah_sudin: rapikanTeks(obj.wilayah_sudin),
    kecamatan: rapikanTeks(obj.kecamatan),
    kelurahan: rapikanTeks(obj.kelurahan),
  };
}

/** Data publik: hanya kolom yang boleh tampil di halaman Daftar Anggota. */
function anggota_publik_(obj) {
  const s = anggota_sekolah(obj);
  return {
    no_anggota: normalisasiNoAnggota(obj.no_anggota),
    nama: rapikanTeks(obj.nama),
    unit_kerja: s.nama_sekolah,
    wilayah_sudin: s.wilayah_sudin,
  };
}

/** Data lengkap milik anggota sendiri (tanpa salt/hash/kolom keamanan). */
function anggota_profil_(obj) {
  const s = anggota_sekolah(obj);
  return {
    no_anggota: normalisasiNoAnggota(obj.no_anggota),
    nama: rapikanTeks(obj.nama),
    npsn: s.npsn,
    nama_sekolah: s.nama_sekolah,
    input_manual: s.input_manual,
    wilayah_sudin: s.wilayah_sudin,
    kecamatan: s.kecamatan,
    kelurahan: s.kelurahan,
    hp: normalisasiHp(obj.hp) || String(obj.hp || ''),
    email: String(obj.email || ''),
    tgl_daftar: formatTanggal(obj.tgl_daftar),
    status: String(obj.status || ''),
    wajib_ganti_sandi: keBoolean(obj.wajib_ganti_sandi),
    wajib_persetujuan: !obj.persetujuan_data_at,
  };
}

/**
 * Memeriksa sandi beserta penguncian akun. Melempar AppError kalau gagal.
 * Harus dipanggil di dalam db_denganLock.
 */
function anggota_cekSandi_(tabel, a, sandi) {
  const no = normalisasiNoAnggota(a.obj.no_anggota);
  return auth_cekSandi_(tabel, a, sandi, {
    id: no,
    pesanNonaktif: 'Keanggotaan tidak aktif. Hubungi admin wilayah Anda.',
    pesanSalah: 'Nomor anggota atau kata sandi salah.',
  });
}

/**
 * Pemeriksaan sandi bersama untuk anggota dan admin (kolom status, salt, hash_sandi,
 * gagal_login, terkunci_sampai). Melempar AppError kalau gagal. Harus di dalam db_denganLock.
 */
function auth_cekSandi_(tabel, a, sandi, opsi) {
  const o = a.obj;
  const sekarang = new Date();

  if (!anggota_aktif_(o)) {
    throw new AppError(opsi.pesanNonaktif, 'NONAKTIF');
  }

  const kunci = o.terkunci_sampai instanceof Date ? o.terkunci_sampai : null;
  if (kunci && kunci > sekarang) {
    const menit = Math.ceil((kunci - sekarang) / 60000);
    throw new AppError('Terlalu banyak percobaan salah. Coba lagi dalam ' + menit + ' menit.', 'TERKUNCI');
  }

  if (samaAman(hashSandi(String(o.salt), String(sandi)), String(o.hash_sandi))) {
    if (Number(o.gagal_login) || kunci) db_ubah(tabel, a.noBaris, { gagal_login: 0, terkunci_sampai: '' });
    return;
  }

  const gagal = (Number(o.gagal_login) || 0) + 1;
  if (gagal >= CONFIG.MAKS_GAGAL_LOGIN) {
    db_ubah(tabel, a.noBaris, {
      gagal_login: 0,
      terkunci_sampai: new Date(sekarang.getTime() + CONFIG.LAMA_KUNCI_MENIT * 60000),
    });
    db_log(opsi.id, tabel.kunci + '.terkunci', opsi.id, '');
    throw new AppError(
      'Terlalu banyak percobaan salah. Akun dikunci ' + CONFIG.LAMA_KUNCI_MENIT + ' menit.',
      'TERKUNCI'
    );
  }
  db_ubah(tabel, a.noBaris, { gagal_login: gagal, terkunci_sampai: '' });
  throw new AppError(
    opsi.pesanSalah + ' Sisa percobaan: ' + (CONFIG.MAKS_GAGAL_LOGIN - gagal) + '.',
    'LOGIN_GAGAL'
  );
}

/** Ambil anggota dari token sesi. Harus dipanggil dengan tabel yang baru dibaca. */
function anggota_dariSesi_(tabel, token) {
  const sesi = sesi_ambil(token, 'anggota');
  const a = anggota_temukan_(tabel, sesi.no_anggota);
  if (!a || !anggota_aktif_(a.obj)) {
    sesi_hapus(token);
    throw new AppError('Keanggotaan tidak aktif. Hubungi admin wilayah Anda.', 'NONAKTIF');
  }
  if (sesi.h !== sidikSandi(a.obj.hash_sandi)) {
    // Sandi sudah diganti atau di-reset admin sejak sesi ini dibuat.
    sesi_hapus(token);
    throw new AppError('Sesi berakhir karena kata sandi berubah. Silakan masuk lagi.', 'SESI');
  }
  return a;
}

// ---------- Aksi API ----------

/**
 * anggota.daftar
 * data: { nama, hp, email, persetujuan: true,
 *         npsn  ATAU  nama_sekolah + wilayah_sudin + kecamatan (+ kelurahan) }
 */
function anggota_daftar(data) {
  const nama = anggota_validasiNama_(data.nama);
  const hp = anggota_validasiHp_(data.hp);
  const email = anggota_validasiEmail_(data.email);
  if (data.persetujuan !== true) {
    throw new AppError('Anda harus menyetujui pemrosesan data pribadi untuk mendaftar.', 'VALIDASI');
  }
  const sekolah = anggota_validasiSekolah_(data);

  return db_denganLock(function () {
    const tabel = db_baca('anggota');
    anggota_cekDuplikat_(tabel, hp, email, 0);

    const urut = anggota_urutBerikut_(tabel);
    const sekarang = new Date();
    const no = buatNoAnggota(Number(formatTanggal(sekarang, 'yyyy')), urut.urut);
    const salt = buatSalt();

    db_tambah('anggota', Object.assign({
      no_anggota: no,
      nama: nama,
      hp: hp,
      email: email,
      tgl_daftar: sekarang,
      status: STATUS_ANGGOTA.AKTIF,
      salt: salt,
      hash_sandi: hashSandi(salt, sandiDefault(hp)),
      wajib_ganti_sandi: true,
      gagal_login: 0,
      terkunci_sampai: '',
      persetujuan_data_at: sekarang,
      diubah_at: sekarang,
    }, sekolah));
    urut.simpan();
    db_log(no, 'anggota.daftar', no, sekolah.input_manual ? 'sekolah manual' : 'npsn ' + sekolah.npsn);

    const tampil = anggota_sekolah(sekolah);
    return {
      no_anggota: no,
      nama: nama,
      unit_kerja: tampil.nama_sekolah,
      wilayah_sudin: tampil.wilayah_sudin,
      pesan: 'Pendaftaran berhasil. Kata sandi awal adalah 4 digit terakhir nomor HP Anda. Ganti kata sandi saat pertama kali masuk.',
    };
  });
}

/**
 * anggota.verifikasi — publik, untuk QR di kartu anggota (tahap 4b).
 * data: { no_anggota } → { terdaftar, aktif, no_anggota, nama, unit_kerja, wilayah_sudin, tahun_daftar }
 * Anggota nonaktif: hanya status, tanpa nama. HP/email tidak pernah dikirim.
 */
function anggota_verifikasi(data) {
  const no = normalisasiNoAnggota(data.no_anggota);
  const urai = uraiNoAnggota(no);
  if (!urai) return { terdaftar: false, aktif: false, no_anggota: no, format_salah: true };
  const a = anggota_temukan_(db_baca('anggota'), no);
  if (!a) return { terdaftar: false, aktif: false, no_anggota: no };
  if (!anggota_aktif_(a.obj)) return { terdaftar: true, aktif: false, no_anggota: no };
  return Object.assign(anggota_publik_(a.obj), { terdaftar: true, aktif: true, tahun_daftar: urai.tahun });
}

/**
 * anggota.cari (publik)
 * data: { q } — minimal 3 huruf nama, atau nomor anggota (boleh sebagian, diawali "KKGK-").
 * Semua kata di q harus ada di nama (urutan bebas).
 */
function anggota_cari(data) {
  const q = rapikanTeks(data.q);
  const qNo = normalisasiNoAnggota(q);
  const modeNo = qNo.indexOf(CONFIG.PREFIX_NO_ANGGOTA + '-') === 0;
  if (!modeNo && q.length < CONFIG.CARI_MIN_HURUF) {
    throw new AppError('Ketik minimal ' + CONFIG.CARI_MIN_HURUF + ' huruf nama, atau nomor anggota.', 'VALIDASI');
  }
  if (q.length > 100) throw new AppError('Kata pencarian terlalu panjang.', 'VALIDASI');

  const kata = q.toLowerCase().split(' ');
  const t = db_baca('anggota');
  const hasil = [];
  let lebih = false;

  for (let i = 0; i < t.rows.length; i++) {
    const r = t.rows[i];
    if (db_barisKosong(r)) continue;
    const o = db_keObjek(t, r);
    if (!anggota_aktif_(o)) continue;
    const cocok = modeNo
      ? normalisasiNoAnggota(o.no_anggota).indexOf(qNo) === 0
      : kata.every(function (k) { return String(o.nama).toLowerCase().indexOf(k) !== -1; });
    if (!cocok) continue;
    if (hasil.length >= CONFIG.CARI_MAKS_HASIL) {
      lebih = true;
      break;
    }
    hasil.push(anggota_publik_(o));
  }

  return {
    hasil: hasil,
    lebih_banyak: lebih,
    pesan: lebih ? 'Hasil terlalu banyak. Ketik nama lebih lengkap.' : (hasil.length ? '' : 'Data tidak ditemukan.'),
  };
}

/**
 * anggota.login
 * data: { no_anggota, sandi }
 */
function anggota_login(data) {
  const no = normalisasiNoAnggota(data.no_anggota);
  const sandi = String(data.sandi || '');
  if (!no || !sandi) throw new AppError('Nomor anggota dan kata sandi wajib diisi.', 'VALIDASI');

  return db_denganLock(function () {
    const t = db_baca('anggota');
    const a = anggota_temukan_(t, no);
    if (!a) throw new AppError('Nomor anggota atau kata sandi salah.', 'LOGIN_GAGAL');
    anggota_cekSandi_(t, a, sandi);

    const token = sesi_buat({ jenis: 'anggota', no_anggota: no, h: sidikSandi(a.obj.hash_sandi) });
    return {
      token: token,
      wajib_ganti_sandi: keBoolean(a.obj.wajib_ganti_sandi),
      wajib_persetujuan: !a.obj.persetujuan_data_at,
      profil: anggota_profil_(a.obj),
    };
  });
}

/** anggota.saya — data lengkap milik sendiri. Perlu token. */
function anggota_saya(token) {
  const t = db_baca('anggota');
  return anggota_profil_(anggota_dariSesi_(t, token).obj);
}

/**
 * anggota.ubah — perlu token, dan sandi default sudah diganti.
 * data (semua opsional, kirim yang berubah saja):
 *   nama, hp, email,
 *   npsn  ATAU  nama_sekolah + wilayah_sudin + kecamatan (+ kelurahan)
 * Nomor anggota, tanggal daftar, status, dan waktu persetujuan tidak bisa diubah.
 */
function anggota_ubah(data, token) {
  return db_denganLock(function () {
    const t = db_baca('anggota');
    const a = anggota_dariSesi_(t, token);
    const o = a.obj;
    if (!o.persetujuan_data_at) {
      throw new AppError('Setujui pemrosesan data pribadi terlebih dahulu.', 'WAJIB_PERSETUJUAN');
    }
    if (keBoolean(o.wajib_ganti_sandi)) {
      throw new AppError('Ganti kata sandi awal Anda terlebih dahulu.', 'WAJIB_GANTI_SANDI');
    }

    const baru = {};
    if ('nama' in data) baru.nama = anggota_validasiNama_(data.nama);
    if ('hp' in data) baru.hp = anggota_validasiHp_(data.hp);
    if ('email' in data) baru.email = anggota_validasiEmail_(data.email);
    const ubahSekolah = ['npsn', 'nama_sekolah', 'wilayah_sudin', 'kecamatan', 'kelurahan']
      .some(function (k) { return k in data; });
    if (ubahSekolah) Object.assign(baru, anggota_validasiSekolah_(data));

    // Hanya kolom yang nilainya benar-benar berubah
    const perubahan = {};
    Object.keys(baru).forEach(function (k) {
      const lama = k === 'input_manual' ? keBoolean(o[k]) : k === 'hp' ? normalisasiHp(o[k]) : rapikanTeks(o[k]);
      if (lama !== baru[k]) perubahan[k] = baru[k];
    });
    if (!Object.keys(perubahan).length) {
      return { profil: anggota_profil_(o), pesan: 'Tidak ada perubahan.' };
    }

    if (perubahan.hp || perubahan.email) {
      anggota_cekDuplikat_(t, perubahan.hp || null, perubahan.email || null, a.noBaris);
    }

    perubahan.diubah_at = new Date();
    db_ubah(t, a.noBaris, perubahan);
    const no = normalisasiNoAnggota(o.no_anggota);
    db_log(no, 'anggota.ubah', no, Object.keys(perubahan).filter(function (k) { return k !== 'diubah_at'; }).join(', '));

    return { profil: anggota_profil_(Object.assign({}, o, perubahan)), pesan: 'Data berhasil disimpan.' };
  });
}

/**
 * anggota.setujuiData — perlu token. Untuk anggota yang datanya diinput manual
 * (belum pernah mencentang persetujuan pemrosesan data pribadi).
 * data: { setuju: true }
 */
function anggota_setujuiData(data, token) {
  if (data.setuju !== true) {
    throw new AppError('Anda harus menyetujui pemrosesan data pribadi untuk melanjutkan.', 'VALIDASI');
  }
  return db_denganLock(function () {
    const t = db_baca('anggota');
    const a = anggota_dariSesi_(t, token);
    if (!a.obj.persetujuan_data_at) {
      const sekarang = new Date();
      db_ubah(t, a.noBaris, { persetujuan_data_at: sekarang, diubah_at: sekarang });
      const no = normalisasiNoAnggota(a.obj.no_anggota);
      db_log(no, 'anggota.setujuiData', no, '');
    }
    return { pesan: 'Terima kasih. Persetujuan Anda telah dicatat.' };
  });
}

/**
 * anggota.gantiSandi — perlu token.
 * data: { sandi_lama, sandi_baru }
 */
function anggota_gantiSandi(data, token) {
  const sandiLama = String(data.sandi_lama || '');
  const sandiBaru = String(data.sandi_baru || '');
  if (sandiBaru.length < CONFIG.SANDI_MIN_PANJANG) {
    throw new AppError('Kata sandi baru minimal ' + CONFIG.SANDI_MIN_PANJANG + ' karakter.', 'VALIDASI');
  }
  if (sandiBaru.length > 100) throw new AppError('Kata sandi baru terlalu panjang.', 'VALIDASI');
  if (sandiBaru === sandiLama) throw new AppError('Kata sandi baru harus berbeda dari yang lama.', 'VALIDASI');

  return db_denganLock(function () {
    const t = db_baca('anggota');
    const a = anggota_dariSesi_(t, token);
    anggota_cekSandi_(t, a, sandiLama);

    const hp = normalisasiHp(a.obj.hp) || '';
    if (hp && hp.indexOf(sandiBaru) !== -1) {
      throw new AppError('Kata sandi baru tidak boleh berupa bagian dari nomor HP.', 'VALIDASI');
    }

    const salt = buatSalt();
    const hashBaru = hashSandi(salt, sandiBaru);
    db_ubah(t, a.noBaris, {
      salt: salt,
      hash_sandi: hashBaru,
      wajib_ganti_sandi: false,
      gagal_login: 0,
      terkunci_sampai: '',
      diubah_at: new Date(),
    });
    const no = normalisasiNoAnggota(a.obj.no_anggota);
    db_log(no, 'anggota.gantiSandi', no, '');
    // Sesi lain (perangkat lain) otomatis batal; perangkat ini mendapat token baru.
    sesi_hapus(token);
    const tokenBaru = sesi_buat({ jenis: 'anggota', no_anggota: no, h: sidikSandi(hashBaru) });
    return { pesan: 'Kata sandi berhasil diganti.', token: tokenBaru };
  });
}
