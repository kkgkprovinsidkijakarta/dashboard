document.addEventListener('DOMContentLoaded', () => {
  const { api, el, pesan, sibuk, wilayahSingkat, buatPemilihSekolah } = window.KKGK;
  const form = document.getElementById('form-daftar');
  const kotakPesan = document.getElementById('pesan');
  const tombol = document.getElementById('tombol-daftar');
  const pemilih = buatPemilihSekolah(document.getElementById('pemilih-sekolah'));
  const $ = (id) => document.getElementById(id);

  function periksa() {
    const nama = $('nama').value.trim();
    const hp = $('hp').value.replace(/[\s\-.()]/g, '');
    const email = $('email').value.trim();
    if (nama.length < 3) return ['nama', 'Nama lengkap wajib diisi.'];
    if (!/^(\+?62|0)?8\d{8,11}$/.test(hp)) return ['hp', 'Nomor HP tidak valid. Contoh: 081234567890.'];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return ['email', 'Email wajib diisi dengan email aktif.'];
    const s = pemilih.periksa();
    if (s) return ['ps-wilayah', s];
    if (!$('setuju').checked) return ['setuju', 'Centang persetujuan pemrosesan data pribadi untuk mendaftar.'];
    return null;
  }

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    pesan(kotakPesan, '');
    const salah = periksa();
    if (salah) {
      pesan(kotakPesan, salah[1], 'galat');
      const f = $(salah[0]);
      if (f) f.focus();
      return;
    }
    const data = Object.assign({
      nama: $('nama').value.trim(),
      hp: $('hp').value.trim(),
      email: $('email').value.trim(),
      persetujuan: $('setuju').checked === true,
    }, pemilih.nilai());

    await sibuk(tombol, 'Mendaftarkan…', async () => {
      try {
        const hasil = await api('anggota.daftar', data);
        tampilkanBerhasil(hasil);
      } catch (e) {
        if (e.code === 'DUPLIKAT') {
          pesan(kotakPesan, el('span', {}, e.message + ' ',
            el('a', { href: 'anggota.html?q=' + encodeURIComponent(data.nama) }, 'Buka Daftar Anggota')), 'galat');
        } else {
          pesan(kotakPesan, e.message, 'galat');
        }
      }
    });
  });

  function tampilkanBerhasil(h) {
    form.hidden = true;
    $('b-nama').textContent = h.nama;
    $('b-nomor').textContent = h.no_anggota;
    $('b-unit').textContent = h.unit_kerja || '-';
    $('b-wilayah').textContent = wilayahSingkat(h.wilayah_sudin) || '-';
    $('b-masuk').href = 'masuk.html?no=' + encodeURIComponent(h.no_anggota);
    const b = $('berhasil');
    b.hidden = false;
    b.focus();
    window.scrollTo({ top: 0 });
  }
});
