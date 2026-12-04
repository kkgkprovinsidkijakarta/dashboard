/**
 * TAHAP 8 — Dasbor rekap per wilayah (SPEC §12 no. 8).
 *
 * Lingkup mengikuti peran admin:
 *   pusat     → baris per wilayah sudin (+ baris "Provinsi" untuk kegiatan tingkat provinsi)
 *   kota      → baris per kecamatan di wilayahnya
 *   kecamatan → satu baris kecamatannya
 *
 * Dua sudut pandang dalam satu baris:
 *   - Anggota & partisipasi: menurut UNIT KERJA anggota (anggota wilayah X yang ikut pelatihan apa pun).
 *   - Kegiatan & kehadiran: menurut PENYELENGGARA kegiatan.
 * Angka tahunan memakai tanggal kegiatan / tanggal sesi / tanggal daftar / tanggal terbit.
 */

function rekap_tahun_(v) {
  if (v instanceof Date) return Number(formatTanggal(v, 'yyyy'));
  const m = /(20\d{2})/.exec(String(v || ''));
  return m ? Number(m[1]) : null;
}

function rekap_barisKosong_(nama) {
  return {
    nama: nama, anggota_aktif: 0, anggota_baru: 0, anggota_manual: 0, anggota_ikut: 0,
    kegiatan: 0, kegiatan_menunggu: 0, kehadiran: 0, peserta_unik: 0, jp: 0, sertifikat: 0,
  };
}

/** admin.rekap — data: { tahun? } */
function rekap_ambil(data, token) {
  const admin = kegiatan_admin_(token);
  const tahunIni = Number(hariIniJakarta().slice(0, 4));
  const tahun = Number(data.tahun) || tahunIni;
  if (tahun < 2000 || tahun > tahunIni + 1) throw new AppError('Tahun tidak valid.', 'VALIDASI');

  // ---- Baris & fungsi pengelompokan sesuai lingkup
  const baris = {};
  const urutan = [];
  const tambahBaris = function (kunci, nama) {
    if (!baris[kunci]) { baris[kunci] = rekap_barisKosong_(nama); urutan.push(kunci); }
    return baris[kunci];
  };
  const wAdmin = kunciTeks(admin.wilayah_sudin);
  const kAdmin = kunciTeks(admin.kecamatan);
  ref_wilayah().forEach(function (w) {
    if (admin.peran === PERAN.PUSAT) { tambahBaris(kunciTeks(w.nama), w.nama); return; }
    if (kunciTeks(w.nama) !== wAdmin) return;
    w.kecamatan.forEach(function (k) {
      if (admin.peran === PERAN.KECAMATAN && kunciTeks(k.nama) !== kAdmin) return;
      tambahBaris(kunciTeks(k.nama), k.nama);
    });
  });
  /** Kunci baris untuk lokasi (wilayah, kecamatan), atau null kalau di luar lingkup. */
  const kunciLokasi = function (wilayah, kecamatan) {
    const kw = kunciTeks(wilayah), kk = kunciTeks(kecamatan);
    if (admin.peran === PERAN.PUSAT) {
      if (!kw) { tambahBaris('__tanpa', '(wilayah belum diisi)'); return '__tanpa'; }
      tambahBaris(kw, rapikanTeks(wilayah));
      return kw;
    }
    if (kw !== wAdmin) return null;
    if (admin.peran === PERAN.KECAMATAN && kk !== kAdmin) return null;
    if (!kk) return null;
    if (!baris[kk]) tambahBaris(kk, rapikanTeks(kecamatan));
    return kk;
  };
  const kunciKegiatan = function (k) {
    if (admin.peran === PERAN.PUSAT && k.level === LEVEL_KEGIATAN.PROVINSI) {
      tambahBaris('__provinsi', 'Provinsi (penyelenggara pusat)');
      return '__provinsi';
    }
    if (!kegiatan_dalamLingkup_(admin, k)) return null;
    if (admin.peran === PERAN.PUSAT) return kunciLokasi(k.wilayah_sudin, '');
    // kota: kegiatan tingkat kota masuk baris khusus; kecamatan: per kecamatan
    if (k.level === LEVEL_KEGIATAN.KOTA) { tambahBaris('__kota', 'Tingkat kota (penyelenggara wilayah)'); return '__kota'; }
    return kunciLokasi(k.wilayah_sudin, k.kecamatan);
  };

  // ---- Anggota
  const ta = db_baca('anggota');
  const lokasiAnggota = {}; // no_anggota → kunci baris (hanya yang aktif & dalam lingkup)
  const ringkas = { anggota_aktif: 0, anggota_baru: 0, anggota_manual: 0, anggota_ikut: 0 };
  const tahunTersedia = {};
  tahunTersedia[tahunIni] = true;
  ta.rows.forEach(function (r) {
    if (db_barisKosong(r)) return;
    const a = db_keObjek(ta, r);
    if (!anggota_aktif_(a)) return;
    const s = anggota_sekolah(a);
    const kunci = kunciLokasi(s.wilayah_sudin, s.kecamatan);
    if (kunci === null) return;
    const b = baris[kunci];
    lokasiAnggota[normalisasiNoAnggota(a.no_anggota)] = kunci;
    b.anggota_aktif++; ringkas.anggota_aktif++;
    if (s.input_manual) { b.anggota_manual++; ringkas.anggota_manual++; }
    const th = rekap_tahun_(a.tgl_daftar);
    if (th) tahunTersedia[th] = true;
    if (th === tahun) { b.anggota_baru++; ringkas.anggota_baru++; }
  });

  // ---- Kegiatan
  const tk = db_baca('kegiatan');
  const kegiatan = {}; // id → { kunci, jp, status }
  const ringkasK = { kegiatan: 0, kegiatan_menunggu: 0, jp: 0 };
  tk.rows.forEach(function (r) {
    if (db_barisKosong(r)) return;
    const k = kegiatan_obj_(db_keObjek(tk, r));
    const th = rekap_tahun_(k.tanggal_mulai);
    if (th) tahunTersedia[th] = true;
    const kunci = kunciKegiatan(k);
    kegiatan[k.id_kegiatan] = { kunci: kunci, jp: k.jp, status: k.status, tahun: th };
    if (kunci === null || th !== tahun) return;
    if (k.status === STATUS_KEGIATAN.DISETUJUI) {
      baris[kunci].kegiatan++; ringkasK.kegiatan++;
      baris[kunci].jp += k.jp; ringkasK.jp += k.jp;
    } else if (k.status === STATUS_KEGIATAN.DIAJUKAN) {
      baris[kunci].kegiatan_menunggu++; ringkasK.kegiatan_menunggu++;
    }
  });

  // ---- Kehadiran (tahun = tanggal sesi)
  const th = db_baca('kehadiran');
  const unikPerBaris = {};
  const unikSemua = {};
  const ikut = {};
  const ringkasH = { kehadiran: 0, non_anggota: 0 };
  const perBulan = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  th.rows.forEach(function (r) {
    if (db_barisKosong(r)) return;
    const tanggal = kegiatan_tanggal_(r[th.kol.tanggal_sesi]);
    if (rekap_tahun_(tanggal) !== tahun) return;
    const keg = kegiatan[String(r[th.kol.id_kegiatan]).trim().toUpperCase()];
    const no = normalisasiNoAnggota(r[th.kol.no_anggota]);
    // Partisipasi menurut unit kerja anggota (pelatihan dari penyelenggara mana pun)
    if (no && lokasiAnggota[no] !== undefined && keg && keg.status === STATUS_KEGIATAN.DISETUJUI && !ikut[no]) {
      ikut[no] = true;
      baris[lokasiAnggota[no]].anggota_ikut++;
      ringkas.anggota_ikut++;
    }
    // Kehadiran menurut penyelenggara
    if (!keg || keg.kunci === null) return;
    const b = baris[keg.kunci];
    b.kehadiran++; ringkasH.kehadiran++;
    perBulan[Number(tanggal.slice(5, 7)) - 1]++;
    const idOrang = no || 'email:' + normalisasiEmail(r[th.kol.email_non_anggota]);
    if (!no) ringkasH.non_anggota++;
    const kb = keg.kunci + '|' + idOrang;
    if (!unikPerBaris[kb]) { unikPerBaris[kb] = true; b.peserta_unik++; }
    unikSemua[idOrang] = true;
  });

  // ---- Sertifikat (tahun = tanggal terbit, menurut penyelenggara)
  const ts = db_baca('sertifikat');
  let jumlahSertifikat = 0;
  ts.rows.forEach(function (r) {
    if (db_barisKosong(r) || rekap_tahun_(r[ts.kol.tanggal_terbit]) !== tahun) return;
    const keg = kegiatan[String(r[ts.kol.id_kegiatan]).trim().toUpperCase()];
    if (!keg || keg.kunci === null) return;
    baris[keg.kunci].sertifikat++;
    jumlahSertifikat++;
  });

  return {
    lingkup: { peran: admin.peran, wilayah_sudin: admin.wilayah_sudin, kecamatan: admin.kecamatan },
    tahun: tahun,
    tahun_tersedia: Object.keys(tahunTersedia).map(Number).sort(function (a, b) { return b - a; }),
    ringkas: Object.assign({}, ringkas, ringkasK, ringkasH, {
      peserta_unik: Object.keys(unikSemua).length,
      sertifikat: jumlahSertifikat,
    }),
    per_bulan: perBulan,
    baris: urutan.map(function (k) { return Object.assign({ kunci: k }, baris[k]); }),
    dibuat: formatTanggal(new Date(), 'yyyy-MM-dd HH:mm'),
  };
}
