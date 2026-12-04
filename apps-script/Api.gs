/**
 * Pintu masuk Web App.
 *
 * Frontend memanggil dengan:
 *   fetch(URL_WEB_APP, {
 *     method: 'POST',
 *     headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // menghindari CORS preflight
 *     body: JSON.stringify({ action: 'anggota.cari', data: { q: 'siti' }, token: '...' })
 *   })
 *
 * Respons selalu: { ok: true, data: ... }  atau  { ok: false, error: 'pesan', code: 'KODE' }
 */

const BATAS_UKURAN_BODY = 250000; // cukup untuk unggah tanda tangan PNG (maks. 150 KB)

function api_rute_() {
  return {
    'ref.wilayah': function () { return ref_wilayah(); },
    'ref.sekolah': function (d) { return ref_sekolah(d); },

    'anggota.daftar': function (d) { return anggota_daftar(d); },
    'anggota.cari': function (d) { return anggota_cari(d); },
    'anggota.login': function (d) { return anggota_login(d); },
    'anggota.saya': function (d, req) { return anggota_saya(req.token); },
    'anggota.ubah': function (d, req) { return anggota_ubah(d, req.token); },
    'anggota.gantiSandi': function (d, req) { return anggota_gantiSandi(d, req.token); },
    'anggota.setujuiData': function (d, req) { return anggota_setujuiData(d, req.token); },
    'anggota.keluar': function (d, req) { sesi_hapus(req.token); return true; },
    'anggota.verifikasi': function (d) { return anggota_verifikasi(d); },

    // Admin (tahap 5a)
    'admin.login': function (d) { return admin_login(d); },
    'admin.saya': function (d, req) { return admin_saya(req.token); },
    'admin.gantiSandi': function (d, req) { return admin_gantiSandi(d, req.token); },
    'admin.keluar': function (d, req) { sesi_hapus(req.token); return true; },
    'admin.daftarAdmin': function (d, req) { return admin_daftarAdmin(req.token); },
    'admin.buatAdmin': function (d, req) { return admin_buatAdmin(d, req.token); },
    'admin.resetSandiAdmin': function (d, req) { return admin_resetSandiAdmin(d, req.token); },
    'admin.ubahStatusAdmin': function (d, req) { return admin_ubahStatusAdmin(d, req.token); },
    'admin.cariAnggota': function (d, req) { return admin_cariAnggota(d, req.token); },
    'admin.resetSandiAnggota': function (d, req) { return admin_resetSandiAnggota(d, req.token); },
    'admin.ubahStatusAnggota': function (d, req) { return admin_ubahStatusAnggota(d, req.token); },
    'admin.koreksiSekolah': function (d, req) { return admin_koreksiSekolah(d, req.token); },

    // Kegiatan (tahap 5b)
    'admin.ajukanKegiatan': function (d, req) { return kegiatan_ajukan(d, req.token); },
    'admin.ubahKegiatan': function (d, req) { return kegiatan_ubah(d, req.token); },
    'admin.batalkanKegiatan': function (d, req) { return kegiatan_batalkan(d, req.token); },
    'admin.verifikasiKegiatan': function (d, req) { return kegiatan_verifikasi(d, req.token); },
    'admin.daftarKegiatan': function (d, req) { return kegiatan_daftarAdmin(d, req.token); },
    'kegiatan.agenda': function () { return kegiatan_agenda(); },

    // Daftar hadir (tahap 6)
    'kehadiran.info': function (d) { return hadir_info(d); },
    'kehadiran.cekAnggota': function (d) { return hadir_cekAnggota(d); },
    'kehadiran.hadir': function (d) { return hadir_catat(d); },
    'admin.rekapKehadiran': function (d, req) { return hadir_rekap(d, req.token); },
    'admin.hapusKehadiran': function (d, req) { return hadir_hapus(d, req.token); },

    // Sertifikat (tahap 7)
    'anggota.riwayat': function (d, req) { return sert_riwayat(req.token); },
    'anggota.sertifikat': function (d, req) { return sert_ambil(d, req.token); },
    'sertifikat.verifikasi': function (d) { return sert_verifikasi(d); },
    'admin.unggahTtd': function (d, req) { return sert_unggahTtd(d, req.token); },
    'admin.lihatTtd': function (d, req) { return sert_lihatTtd(d, req.token); },

    // Dasbor rekap (tahap 8)
    'admin.rekap': function (d, req) { return rekap_ambil(d, req.token); },
  };
}

function doPost(e) {
  let keluaran;
  REF_PETA_SEKOLAH_ = null; // memo per permintaan
  try {
    const isi = (e && e.postData && e.postData.contents) || '';
    if (isi.length > BATAS_UKURAN_BODY) throw new AppError('Permintaan terlalu besar.', 'VALIDASI');
    let req;
    try {
      req = JSON.parse(isi || '{}');
    } catch (err) {
      throw new AppError('Format permintaan tidak valid.', 'VALIDASI');
    }
    const rute = api_rute_();
    const handler = Object.prototype.hasOwnProperty.call(rute, req.action) ? rute[req.action] : null;
    if (!handler) throw new AppError('Aksi tidak dikenal.', 'AKSI');
    const data = req.data && typeof req.data === 'object' ? req.data : {};
    keluaran = { ok: true, data: handler(data, req) };
  } catch (err) {
    if (err && err.isAppError) {
      keluaran = { ok: false, error: err.message, code: err.code };
    } else {
      console.error(err && err.stack ? err.stack : err);
      keluaran = { ok: false, error: 'Terjadi kesalahan di server. Coba lagi nanti.', code: 'SERVER' };
    }
  }
  return ContentService.createTextOutput(JSON.stringify(keluaran)).setMimeType(ContentService.MimeType.JSON);
}

/** Cek cepat bahwa Web App hidup: buka URL Web App di browser. */
function doGet() {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, data: { layanan: 'API KKGK-SD DKI Jakarta', waktu: new Date() } }))
    .setMimeType(ContentService.MimeType.JSON);
}
