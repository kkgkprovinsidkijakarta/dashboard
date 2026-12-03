// Pemanggil API Apps Script + penyimpanan sesi login.
(function () {
  const KUNCI_TOKEN = 'kkgk_token';

  const sesi = {
    token: () => sessionStorage.getItem(KUNCI_TOKEN),
    simpan: (token) => sessionStorage.setItem(KUNCI_TOKEN, token),
    hapus: () => sessionStorage.removeItem(KUNCI_TOKEN),
    ada: () => !!sessionStorage.getItem(KUNCI_TOKEN),
  };

  /**
   * Memanggil aksi API. Melempar Error dengan .code kalau server menolak.
   * Content-Type text/plain dipakai agar browser tidak mengirim CORS preflight.
   */
  async function api(action, data) {
    let res;
    try {
      res = await fetch(window.KKGK_CONFIG.API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: action, data: data || {}, token: sesi.token() }),
      });
    } catch (e) {
      const err = new Error('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
      err.code = 'JARINGAN';
      throw err;
    }
    let hasil;
    try {
      hasil = await res.json();
    } catch (e) {
      const err = new Error('Jawaban server tidak dapat dibaca. Coba lagi nanti.');
      err.code = 'SERVER';
      throw err;
    }
    if (!hasil.ok) {
      const err = new Error(hasil.error || 'Terjadi kesalahan.');
      err.code = hasil.code || 'ERROR';
      if (err.code === 'SESI') sesi.hapus();
      throw err;
    }
    return hasil.data;
  }

  /** Data referensi di-cache per tab agar pilihan bertingkat terasa cepat. */
  async function apiCache(action, data) {
    const kunci = 'kkgk_cache:' + action + ':' + JSON.stringify(data || {});
    const ada = sessionStorage.getItem(kunci);
    if (ada) return JSON.parse(ada);
    const hasil = await api(action, data);
    try { sessionStorage.setItem(kunci, JSON.stringify(hasil)); } catch (e) { /* penuh: abaikan */ }
    return hasil;
  }

  window.KKGK = Object.assign(window.KKGK || {}, { api: api, apiCache: apiCache, sesi: sesi });
})();
