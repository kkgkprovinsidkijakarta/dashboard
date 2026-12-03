document.addEventListener('DOMContentLoaded', () => {
  const { api, el, pesan, sibuk, wilayahSingkat, param } = window.KKGK;
  const form = document.getElementById('form-cari');
  const input = document.getElementById('q');
  const tombol = document.getElementById('tombol-cari');
  const kotakPesan = document.getElementById('pesan');
  const hasil = document.getElementById('hasil');
  const isi = document.getElementById('isi-tabel');
  const tidakKetemu = document.getElementById('tidak-ketemu');

  async function cari(q) {
    pesan(kotakPesan, '');
    hasil.hidden = true;
    tidakKetemu.hidden = true;
    await sibuk(tombol, 'Mencari…', async () => {
      try {
        const data = await api('anggota.cari', { q: q });
        tampilkan(data);
        history.replaceState(null, '', '?q=' + encodeURIComponent(q));
      } catch (e) {
        pesan(kotakPesan, e.message, 'galat');
      }
    });
  }

  function tampilkan(data) {
    isi.replaceChildren();
    if (!data.hasil.length) {
      tidakKetemu.hidden = false;
      return;
    }
    data.hasil.forEach((a, i) => {
      isi.append(el('tr', {},
        el('td', { 'data-label': 'No' }, String(i + 1)),
        el('td', { 'data-label': 'No. Anggota', class: 'nomor' }, a.no_anggota),
        el('td', { 'data-label': 'Nama' }, a.nama),
        el('td', { 'data-label': 'Unit Kerja' }, a.unit_kerja || '-'),
        el('td', { 'data-label': 'Wilayah Sudin' }, wilayahSingkat(a.wilayah_sudin) || '-'),
        el('td', { 'data-label': 'Aksi' },
          el('a', { class: 'tombol tombol-kedua tombol-kecil', href: 'masuk.html?no=' + encodeURIComponent(a.no_anggota) }, 'Edit'))));
    });
    hasil.hidden = false;
    if (data.lebih_banyak) pesan(kotakPesan, data.pesan, 'info');
  }

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const q = input.value.trim();
    if (q) cari(q);
  });

  const awal = param('q');
  if (awal) {
    input.value = awal;
    cari(awal);
  }
});
