// Halaman verifikasi: verifikasi.html?kode=SRT-2026-XXXXXX (sertifikat) atau ?no=KKGK-2026-00001-4 (anggota)
document.addEventListener('DOMContentLoaded', () => {
  const { api, el, pesan, sibuk, param, sertifikat, wilayahSingkat } = window.KKGK;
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

  function tampilAnggota(h) {
    const kotak = $('hasil');
    kotak.hidden = false;
    if (!h.aktif) {
      kotak.className = 'kartu hasil-tidak';
      kotak.replaceChildren(
        el('h2', {}, h.terdaftar ? '❌ Keanggotaan tidak aktif' : '❌ Tidak terdaftar'),
        el('p', {}, 'Nomor ', el('strong', {}, h.no_anggota || '-'),
          h.terdaftar ? ' terdaftar, tetapi keanggotaannya sedang tidak aktif.'
            : h.format_salah ? ' bukan nomor anggota yang valid (periksa penulisan dan digit terakhir).'
              : ' tidak terdaftar sebagai anggota KKGK-SD Provinsi DKI Jakarta.'));
      return;
    }
    kotak.className = 'kartu hasil-sah';
    kotak.replaceChildren(
      el('h2', {}, '✅ Anggota aktif'),
      el('dl', { class: 'ringkas' },
        el('dt', {}, 'Nomor anggota'), el('dd', {}, h.no_anggota),
        el('dt', {}, 'Nama'), el('dd', {}, h.nama),
        el('dt', {}, 'Unit kerja'), el('dd', {}, h.unit_kerja || '-'),
        el('dt', {}, 'Wilayah'), el('dd', {}, wilayahSingkat(h.wilayah_sudin) || '-'),
        el('dt', {}, 'Anggota sejak'), el('dd', {}, String(h.tahun_daftar))));
  }

  async function periksa(kode) {
    pesan(kotakPesan, '');
    $('hasil').hidden = true;
    if (!kode) { pesan(kotakPesan, 'Ketik kode sertifikat atau nomor anggota.', 'galat'); return; }
    const modeAnggota = /^KKGK-/.test(kode);
    await sibuk($('tombol-periksa'), 'Memeriksa…', async () => {
      try {
        if (modeAnggota) tampilAnggota(await api('anggota.verifikasi', { no_anggota: kode }));
        else tampil(await api('sertifikat.verifikasi', { kode: kode }));
      } catch (e) {
        pesan(kotakPesan, e.message, 'galat');
      }
    });
  }

  $('form-verifikasi').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const kode = $('kode').value.trim().toUpperCase();
    const kunci = /^KKGK-/.test(kode) ? 'no' : 'kode';
    history.replaceState(null, '', kode ? '?' + kunci + '=' + encodeURIComponent(kode) : location.pathname);
    periksa(kode);
  });

  const awal = String(param('kode') || param('no') || '').trim().toUpperCase();
  if (awal) { $('kode').value = awal; periksa(awal); }
});
