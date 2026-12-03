/**
 * Sesi login disimpan di CacheService (maks. 6 jam).
 * Kalau cache terhapus lebih awal, pengguna cukup login ulang.
 */

function sesi_buat(payload) {
  const token = buatToken();
  CacheService.getScriptCache().put('sesi:' + token, JSON.stringify(payload), CONFIG.LAMA_SESI_DETIK);
  return token;
}

function sesi_ambil(token, jenis) {
  if (!/^[a-f0-9]{64}$/.test(String(token || ''))) {
    throw new AppError('Silakan masuk terlebih dahulu.', 'SESI');
  }
  const v = CacheService.getScriptCache().get('sesi:' + token);
  if (!v) throw new AppError('Sesi berakhir. Silakan masuk lagi.', 'SESI');
  const sesi = JSON.parse(v);
  if (jenis && sesi.jenis !== jenis) throw new AppError('Silakan masuk terlebih dahulu.', 'SESI');
  return sesi;
}

function sesi_hapus(token) {
  if (/^[a-f0-9]{64}$/.test(String(token || ''))) {
    CacheService.getScriptCache().remove('sesi:' + token);
  }
}
