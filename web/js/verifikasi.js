// Halaman verifikasi sertifikat: verifikasi.html?kode=SRT-2026-XXXXXX
document.addEventListener('DOMContentLoaded', () => {
  const { api, el, pesan, sibuk, param, sertifikat } = window.KKGK;
  const $ = (id) => document.getElementById(id);
  const kotakPesan = $('pesan');

  function tampil(h) {
    const kotak = $('hasil');
    kotak.hidden = false;
    if (!h.sah) {
      kotak.className = 'kartu hasil-tidak';
      kotak.replaceChildren(
        el('h2', {}, '❌ Tidak terdaftar'),
        el('p', {}, 'Kode ', el('strong', {}, h.kode || '-'), ' tidak terdaftar sebagai sertifikat KKGK-SD Provinsi DKI Jakarta.'),
        el('p', { class: 'sub' }, 'Periksa kembali penulisan kode. Huruf I/O dan angka 0/1 tidak dipakai dalam kode sertifikat.'));
      return;
    }
    kotak.className = 'kartu hasil-sah';
    kotak.replaceChildren(
      el('h2', {}, '✅ Sah'),
      el('p', {}, 'Sertifikat ini diterbitkan oleh sistem KKGK-SD Provinsi DKI Jakarta.'),
      el('dl', { class: 'ringkas' },
        el('dt', {}, 'Kode'), el('dd', {}, h.kode),
        el('dt', {}, 'Nama'), el('dd', {}, h.nama || '-'),
        el('dt', {}, 'Kegiatan'), el('dd', {}, h.judul),
        el('dt', {}, 'Tanggal'), el('dd', {}, sertifikat.rentangTgl(h.tanggal_mulai, h.tanggal_selesai)),
        el('dt', {}, 'JP'), el('dd', {}, h.jp + ' jam pelajaran'),
        el('dt', {}, 'Penyelenggara'), el('dd', {}, sertifikat.penyelenggara(h)),
        el('dt', {}, 'Diterbitkan'), el('dd', {}, sertifikat.tglPanjang(h.tanggal_terbit))));
  }

  async function periksa(kode) {
    pesan(kotakPesan, '');
    $('hasil').hidden = true;
    if (!kode) { pesan(kotakPesan, 'Ketik kode sertifikat.', 'galat'); return; }
    await sibuk($('tombol-periksa'), 'Memeriksa…', async () => {
      try {
        tampil(await api('sertifikat.verifikasi', { kode: kode }));
      } catch (e) {
        pesan(kotakPesan, e.message, 'galat');
      }
    });
  }

  $('form-verifikasi').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const kode = $('kode').value.trim().toUpperCase();
    history.replaceState(null, '', kode ? '?kode=' + encodeURIComponent(kode) : location.pathname);
    periksa(kode);
  });

  const awal = String(param('kode') || '').trim().toUpperCase();
  if (awal) { $('kode').value = awal; periksa(awal); }
});
