/**
 * Melengkapi data anggota yang diisi MANUAL di sheet anggota.
 *
 * 1. Jalankan periksaAnggotaManual()  → hanya laporan, tidak mengubah apa pun.
 * 2. Perbaiki baris yang dilaporkan bermasalah langsung di sheet.
 * 3. Jalankan lengkapiAnggotaManual() → menerapkan perubahan pada baris yang valid.
 *
 * Aman dijalankan berulang: baris yang sudah lengkap (nomor valid + ada hash sandi) dilewati.
 *
 * Yang dilakukan pada baris valid:
 *  - no_anggota "KKGK-2025-000001" (atau tanpa digit cek / digit cek salah) → "KKGK-2025-00001-<cek>"
 *    (tahun dan nomor urut dipertahankan). Baris tanpa nomor mendapat nomor baru.
 *  - HP dinormalkan ke 08…, email ke huruf kecil.
 *  - Sandi awal = 4 digit terakhir HP, wajib diganti saat login pertama.
 *  - status kosong → aktif; tgl_daftar kosong → waktu sekarang.
 *  - persetujuan_data_at DIBIARKAN KOSONG: anggota diminta menyetujui saat login pertama.
 */

function periksaAnggotaManual() {
  return migrasi_jalankan_(false);
}

function lengkapiAnggotaManual() {
  return migrasi_jalankan_(true);
}

/** Mengurai nomor yang diketik manual. Mengembalikan {tahun, urut, cek} atau null. */
function migrasi_uraiNomorLama(no) {
  const m = /^KKGK[\s\-./]*(\d{4})[\s\-./]*(\d{1,6})(?:[\s\-./]*(\d))?$/i.exec(String(no || '').trim());
  if (!m) return null;
  const urut = Number(m[2]);
  if (!urut) return null;
  return { tahun: Number(m[1]), urut: urut, cek: m[3] === undefined ? null : Number(m[3]) };
}

function migrasi_jalankan_(terapkan) {
  return db_denganLock(function () {
    REF_PETA_SEKOLAH_ = null;
    const t = db_baca('anggota');
    const peta = ref_petaSekolah();
    const k = t.kol;
    const laporan = { diubah: [], masalah: [], catatan: [], dilewati: 0 };
    const sekarang = new Date();

    // ---- Tahap 1: validasi & siapkan nilai baru per baris
    const rencana = []; // {i, nilai: {kolom: nilai}}
    const pakaiHp = {}, pakaiEmail = {}, pakaiNo = {}, urutPerTahun = {};
    let urutMaks = 0;

    const lengkap = function (r) {
      return !!(uraiNoAnggota(r[k.no_anggota]) && String(r[k.hash_sandi] || '').trim());
    };

    // Lintasan 1: daftarkan dulu semua baris yang sudah lengkap (HP, email, nomor)
    t.rows.forEach(function (r, i) {
      if (db_barisKosong(r) || !lengkap(r)) return;
      const baris = 'baris ' + (i + 2);
      laporan.dilewati++;
      const u = uraiNoAnggota(r[k.no_anggota]);
      if (u.urut > urutMaks) urutMaks = u.urut;
      const hp = normalisasiHp(r[k.hp]), email = normalisasiEmail(r[k.email]);
      if (hp) pakaiHp[hp] = baris;
      if (email) pakaiEmail[email] = baris;
      pakaiNo[normalisasiNoAnggota(r[k.no_anggota])] = baris;
    });

    // Lintasan 2: baris yang belum lengkap
    t.rows.forEach(function (r, i) {
      if (db_barisKosong(r) || lengkap(r)) return;
      const baris = 'baris ' + (i + 2);
      const noAsli = String(r[k.no_anggota] || '').trim();
      const hp = normalisasiHp(r[k.hp]);
      const email = normalisasiEmail(r[k.email]);

      const err = [];
      const nama = rapikanTeks(r[k.nama]);
      if (nama.length < 3) err.push('nama kosong/terlalu pendek');
      if (!hp) err.push('HP tidak valid ("' + r[k.hp] + '")');
      else if (pakaiHp[hp]) err.push('HP sama dengan ' + pakaiHp[hp]);
      const emailAsli = String(r[k.email] || '').trim();
      if (emailAsli && !email) err.push('email tidak valid ("' + emailAsli + '")');
      else if (email && pakaiEmail[email]) err.push('email sama dengan ' + pakaiEmail[email]);

      const npsn = String(r[k.npsn] || '').trim();
      if (npsn && !peta[npsn]) err.push('NPSN ' + npsn + ' tidak ada di sheet sekolah');
      if (!npsn && !rapikanTeks(r[k.nama_sekolah])) err.push('NPSN dan nama_sekolah sama-sama kosong');

      let urai = null;
      if (noAsli) {
        urai = migrasi_uraiNomorLama(noAsli);
        if (!urai) err.push('format nomor "' + noAsli + '" tidak dikenali');
      }

      if (err.length) {
        laporan.masalah.push(baris + ' (' + (noAsli || nama || '-') + '): ' + err.join('; '));
        return;
      }

      if (hp) pakaiHp[hp] = baris;
      if (email) pakaiEmail[email] = baris;
      if (!email) laporan.catatan.push(baris + ': email kosong, minta anggota melengkapinya setelah login');

      const nilai = { hp: hp, email: email || '' };
      if (urai) {
        const baru = buatNoAnggota(urai.tahun, urai.urut);
        if (pakaiNo[baru]) {
          laporan.masalah.push(baris + ': nomor ' + baru + ' bentrok dengan ' + pakaiNo[baru]);
          return;
        }
        pakaiNo[baru] = baris;
        nilai.no_anggota = baru;
        if (urai.urut > urutMaks) urutMaks = urai.urut;
        (urutPerTahun[urai.urut] = urutPerTahun[urai.urut] || []).push(urai.tahun + ' (' + baris + ')');
        if (baru !== noAsli) laporan.catatan.push(baris + ': ' + noAsli + ' → ' + baru);
      }
      if (npsn) {
        nilai.input_manual = false;
      } else {
        nilai.input_manual = true;
      }
      if (!String(r[k.status] || '').trim()) nilai.status = STATUS_ANGGOTA.AKTIF;
      if (!(r[k.tgl_daftar] instanceof Date)) nilai.tgl_daftar = sekarang;
      if (!String(r[k.hash_sandi] || '').trim()) {
        const salt = buatSalt();
        nilai.salt = salt;
        nilai.hash_sandi = hashSandi(salt, sandiDefault(hp));
        nilai.wajib_ganti_sandi = true;
      }
      nilai.gagal_login = 0;
      nilai.terkunci_sampai = '';
      nilai.diubah_at = sekarang;
      rencana.push({ i: i, baris: baris, nilai: nilai, perluNomorBaru: !urai });
    });

    // Nomor urut yang sama di tahun berbeda = urutan pernah di-reset (melanggar keputusan SPEC)
    Object.keys(urutPerTahun).forEach(function (u) {
      if (urutPerTahun[u].length > 1) {
        laporan.catatan.push('PERHATIAN: nomor urut ' + u + ' dipakai di beberapa tahun: ' + urutPerTahun[u].join(', ') +
          '. Nomor tetap unik, tetapi urutan tidak berlanjut.');
      }
    });

    // ---- Tahap 2: nomor baru untuk baris tanpa nomor (melanjutkan dari urut tertinggi)
    const c = db_baca('counter');
    let noBarisCounter = 0;
    c.rows.forEach(function (r, i) {
      if (r[c.kol.kunci] === COUNTER_ANGGOTA) {
        noBarisCounter = i + 2;
        urutMaks = Math.max(urutMaks, Number(r[c.kol.nilai]) || 0);
      }
    });
    const tahunIni = Number(formatTanggal(sekarang, 'yyyy'));
    rencana.forEach(function (p) {
      if (!p.perluNomorBaru) return;
      urutMaks++;
      p.nilai.no_anggota = buatNoAnggota(tahunIni, urutMaks);
      laporan.catatan.push(p.baris + ': nomor baru ' + p.nilai.no_anggota);
    });

    rencana.forEach(function (p) { laporan.diubah.push(p.baris + ' → ' + p.nilai.no_anggota); });

    // ---- Tahap 3: terapkan (satu kali tulis per kolom yang berubah)
    if (terapkan && rencana.length) {
      const data = t.rows.map(function (r) { return r.map(db_aman_); });
      rencana.forEach(function (p) {
        Object.keys(p.nilai).forEach(function (kol) { data[p.i][k[kol]] = p.nilai[kol]; });
      });
      const lebar = t.headers.length;
      const range = t.sheet.getRange(2, 1, data.length, lebar);
      (SHEETS.anggota.teks || []).forEach(function (h) {
        t.sheet.getRange(2, k[h] + 1, data.length, 1).setNumberFormat('@');
      });
      range.setValues(data);
      if (!noBarisCounter) throw new Error('Baris counter tidak ada. Jalankan setupSheets().');
      db_ubah(c, noBarisCounter, { nilai: urutMaks });
      db_log('migrasi', 'anggota.lengkapiManual', rencana.length + ' baris', '');
    }

    const teks = [
      (terapkan ? 'DITERAPKAN' : 'PEMERIKSAAN (belum ada yang diubah)'),
      'Sudah lengkap (dilewati): ' + laporan.dilewati,
      'Akan/sudah dilengkapi: ' + rencana.length,
      'Bermasalah (tidak diubah): ' + laporan.masalah.length,
    ];
    if (laporan.masalah.length) teks.push('\n== BERMASALAH ==\n' + laporan.masalah.join('\n'));
    if (laporan.catatan.length) teks.push('\n== CATATAN ==\n' + laporan.catatan.join('\n'));
    console.log(teks.join('\n'));
    return laporan;
  });
}
