document.addEventListener('DOMContentLoaded', () => {
  const { api, apiCache, el, pesan, sibuk, sesiAdmin, wilayahSingkat, buatPemilihSekolah } = window.KKGK;
  const $ = (id) => document.getElementById(id);
  const kotakPesan = $('pesan');
  const NAMA_PERAN = { pusat: 'Admin pusat', kota: 'Admin kota', kecamatan: 'Admin kecamatan' };
  let saya = null;
  let pemilih = null;
  let koreksiNo = null;

  // ---------- Bantuan ----------
  function tampil(id, ya) { $(id).hidden = !ya; }

  function galat(e) {
    if (e.code === 'SESI' || e.code === 'NONAKTIF') {
      sesiAdmin.hapus();
      saya = null;
      pesan(kotakPesan, e.message, 'galat');
      layar();
      return;
    }
    if (e.code === 'WAJIB_GANTI_SANDI') { muatSaya(); }
    pesan(kotakPesan, e.message, 'galat');
  }

  function tampilkanSandi(untuk, sandi) {
    $('ks-untuk').textContent = 'Untuk: ' + untuk;
    $('ks-sandi').textContent = sandi;
    tampil('kotak-sandi', true);
    $('kotak-sandi').focus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $('ks-tutup').addEventListener('click', () => {
    $('ks-sandi').textContent = '';
    tampil('kotak-sandi', false);
  });

  // ---------- Status layar ----------
  function layar() {
    const masuk = !!saya;
    tampil('form-masuk', !masuk);
    tampil('panel-sandi', masuk && saya.wajib_ganti_sandi);
    tampil('ps-info', masuk && saya.wajib_ganti_sandi);
    tampil('utama', masuk && !saya.wajib_ganti_sandi);
    $('ps-judul').textContent = masuk && saya.wajib_ganti_sandi ? 'Ganti sandi sementara' : 'Ganti kata sandi';
    if (!masuk) { $('sapaan').textContent = 'Khusus pengurus yang ditunjuk sebagai admin.'; return; }
    const lingkup = saya.peran === 'pusat' ? 'Seluruh DKI Jakarta'
      : wilayahSingkat(saya.wilayah_sudin) + (saya.kecamatan ? ' · Kec. ' + saya.kecamatan : '');
    $('sapaan').textContent = saya.nama + ' · ' + (NAMA_PERAN[saya.peran] || saya.peran) + ' · ' + lingkup;
    if (!saya.wajib_ganti_sandi) {
      const kelolaAnggota = saya.peran === 'pusat' || saya.peran === 'kota';
      tampil('tab-anggota', kelolaAnggota);
      bukaTab(kelolaAnggota ? 'anggota' : 'admin');
    }
  }

  async function muatSaya() {
    try {
      saya = await api('admin.saya');
    } catch (e) {
      saya = null;
      if (e.code !== 'SESI') pesan(kotakPesan, e.message, 'galat');
    }
    layar();
  }

  // ---------- Tab ----------
  function bukaTab(nama) {
    ['anggota', 'admin', 'sandi'].forEach((t) => {
      $('tab-' + t).classList.toggle('tombol-kedua', t !== nama);
    });
    tampil('isi-anggota', nama === 'anggota');
    tampil('isi-admin', nama === 'admin');
    tampil('panel-sandi', nama === 'sandi' || (saya && saya.wajib_ganti_sandi));
    if (nama === 'admin') muatAdmin();
  }
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    pesan(kotakPesan, '');
    bukaTab(b.dataset.tab);
  }));

  // ---------- Masuk / keluar / sandi ----------
  $('form-masuk').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    pesan(kotakPesan, '');
    const username = $('m-user').value.trim().toUpperCase();
    const sandi = $('m-sandi').value;
    if (!username || !sandi) return pesan(kotakPesan, 'Username dan kata sandi wajib diisi.', 'galat');
    await sibuk($('m-tombol'), 'Memeriksa…', async () => {
      try {
        const h = await api('admin.login', { username, sandi });
        sesiAdmin.simpan(h.token);
        saya = h.profil;
        $('m-sandi').value = '';
        layar();
      } catch (e) { pesan(kotakPesan, e.message, 'galat'); $('m-sandi').value = ''; }
    });
  });

  $('tombol-keluar').addEventListener('click', async () => {
    try { await api('admin.keluar'); } catch (e) { /* tetap keluar */ }
    sesiAdmin.hapus();
    saya = null;
    pesan(kotakPesan, 'Anda sudah keluar.', 'info');
    layar();
  });

  $('form-sandi').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    pesan(kotakPesan, '');
    const lama = $('s-lama').value, baru = $('s-baru').value, ulang = $('s-ulang').value;
    if (!lama) return pesan(kotakPesan, 'Isi kata sandi saat ini.', 'galat');
    if (baru.length < 8) return pesan(kotakPesan, 'Kata sandi admin minimal 8 karakter.', 'galat');
    if (baru !== ulang) return pesan(kotakPesan, 'Ulangan kata sandi baru tidak sama.', 'galat');
    await sibuk($('s-tombol'), 'Menyimpan…', async () => {
      try {
        const h = await api('admin.gantiSandi', { sandi_lama: lama, sandi_baru: baru });
        sesiAdmin.simpan(h.token);
        $('form-sandi').reset();
        await muatSaya();
        pesan(kotakPesan, h.pesan, 'sukses');
      } catch (e) { galat(e); }
    });
  });

  // ---------- Anggota ----------
  async function cariAnggota() {
    pesan(kotakPesan, '');
    tampil('panel-koreksi', false);
    await sibuk($('c-tombol'), 'Mencari…', async () => {
      try {
        const h = await api('admin.cariAnggota', {
          q: $('c-q').value, status: $('c-status').value, hanya_manual: $('c-manual').checked,
        });
        isiTabelAnggota(h);
      } catch (e) { galat(e); }
    });
  }
  $('form-cari').addEventListener('submit', (ev) => { ev.preventDefault(); cariAnggota(); });

  function isiTabelAnggota(h) {
    $('c-info').textContent = h.total + ' anggota ditemukan' + (h.dipotong ? ' (menampilkan ' + h.hasil.length + ' pertama; persempit pencarian)' : '') + '.';
    $('c-isi').replaceChildren(...h.hasil.map((a) => {
      const aktif = a.status === 'aktif';
      return el('tr', {},
        el('td', { 'data-label': 'No. Anggota', class: 'nomor' }, a.no_anggota),
        el('td', { 'data-label': 'Nama' }, a.nama, a.terkunci ? el('div', { class: 'bantuan' }, '🔒 terkunci sementara') : null),
        el('td', { 'data-label': 'Sekolah' }, a.nama_sekolah || '-',
          a.input_manual ? el('div', { class: 'bantuan' }, '✎ diketik manual') : null,
          el('div', { class: 'bantuan' }, wilayahSingkat(a.wilayah_sudin) + (a.kecamatan ? ' · ' + a.kecamatan : ''))),
        el('td', { 'data-label': 'HP / Email' }, a.hp || '-', el('div', { class: 'bantuan' }, a.email || '(email kosong)')),
        el('td', { 'data-label': 'Status' }, aktif ? 'Aktif' : 'Nonaktif'),
        el('td', { 'data-label': 'Aksi' }, el('div', { class: 'aksi', style: 'margin:0' },
          el('button', { class: 'tombol tombol-kedua tombol-kecil', type: 'button', onclick: (ev) => resetAnggota(a, ev.currentTarget) }, 'Reset sandi'),
          el('button', { class: 'tombol tombol-kedua tombol-kecil', type: 'button', onclick: (ev) => statusAnggota(a, aktif ? 'nonaktif' : 'aktif', ev.currentTarget) }, aktif ? 'Nonaktifkan' : 'Aktifkan'),
          el('button', { class: 'tombol tombol-kedua tombol-kecil', type: 'button', onclick: () => bukaKoreksi(a) }, 'Koreksi sekolah'))));
    }));
    tampil('c-wadah', h.hasil.length > 0);
  }

  async function resetAnggota(a, tombol) {
    if (!confirm('Reset kata sandi ' + a.nama + ' (' + a.no_anggota + ')?\nSandi lama tidak bisa dipakai lagi.')) return;
    await sibuk(tombol, '…', async () => {
      try {
        const h = await api('admin.resetSandiAnggota', { no_anggota: a.no_anggota });
        tampilkanSandi(a.nama + ' (' + h.no_anggota + ')', h.sandi_sementara);
      } catch (e) { galat(e); }
    });
  }

  async function statusAnggota(a, status, tombol) {
    const kata = status === 'nonaktif' ? 'Nonaktifkan' : 'Aktifkan kembali';
    if (!confirm(kata + ' ' + a.nama + '?' + (status === 'nonaktif' ? '\nAnggota tidak bisa masuk dan tidak tampil di daftar publik.' : ''))) return;
    await sibuk(tombol, '…', async () => {
      try {
        await api('admin.ubahStatusAnggota', { no_anggota: a.no_anggota, status });
        pesan(kotakPesan, a.nama + ' sekarang ' + status + '.', 'sukses');
        cariAnggota();
      } catch (e) { galat(e); }
    });
  }

  function bukaKoreksi(a) {
    koreksiNo = a.no_anggota;
    $('k-nama').textContent = a.nama;
    $('k-lama').textContent = a.nama_sekolah || '-';
    if (!pemilih) pemilih = buatPemilihSekolah($('k-pemilih'));
    tampil('panel-koreksi', true);
    $('panel-koreksi').scrollIntoView({ behavior: 'smooth' });
  }
  $('k-batal').addEventListener('click', () => tampil('panel-koreksi', false));
  $('k-simpan').addEventListener('click', async (ev) => {
    const salah = pemilih.periksa();
    const nilai = pemilih.nilai();
    if (salah) return pesan(kotakPesan, salah, 'galat');
    if (!nilai.npsn) return pesan(kotakPesan, 'Koreksi harus memilih sekolah dari daftar (bukan diketik manual).', 'galat');
    await sibuk(ev.currentTarget, 'Menyimpan…', async () => {
      try {
        const h = await api('admin.koreksiSekolah', { no_anggota: koreksiNo, npsn: nilai.npsn });
        tampil('panel-koreksi', false);
        pesan(kotakPesan, 'Sekolah ' + h.nama + ' diperbarui menjadi ' + h.nama_sekolah + '.', 'sukses');
        cariAnggota();
      } catch (e) { galat(e); }
    });
  });

  // ---------- Akun admin ----------
  async function muatAdmin() {
    $('a-isi').replaceChildren(el('tr', {}, el('td', { colspan: '6', class: 'memuat' }, 'Memuat…')));
    siapkanFormBuat();
    try {
      const daftar = await api('admin.daftarAdmin');
      $('a-isi').replaceChildren(...daftar.map((a) => {
        const aktif = a.status === 'aktif';
        return el('tr', {},
          el('td', { 'data-label': 'Username', class: 'nomor' }, a.username),
          el('td', { 'data-label': 'Nama' }, a.nama, a.wajib_ganti_sandi ? el('div', { class: 'bantuan' }, 'belum mengganti sandi sementara') : null),
          el('td', { 'data-label': 'Peran' }, NAMA_PERAN[a.peran] || a.peran),
          el('td', { 'data-label': 'Wilayah' }, a.peran === 'pusat' ? 'DKI Jakarta' : wilayahSingkat(a.wilayah_sudin) + (a.kecamatan ? ' · ' + a.kecamatan : '')),
          el('td', { 'data-label': 'Status' }, aktif ? 'Aktif' : 'Nonaktif'),
          el('td', { 'data-label': 'Aksi' }, a.boleh_kelola ? el('div', { class: 'aksi', style: 'margin:0' },
            el('button', { class: 'tombol tombol-kedua tombol-kecil', type: 'button', onclick: (ev) => resetAdmin(a, ev.currentTarget) }, 'Reset sandi'),
            el('button', { class: 'tombol tombol-kedua tombol-kecil', type: 'button', onclick: (ev) => statusAdmin(a, aktif ? 'nonaktif' : 'aktif', ev.currentTarget) }, aktif ? 'Nonaktifkan' : 'Aktifkan')) : '-'));
      }));
    } catch (e) { galat(e); }
  }

  async function resetAdmin(a, tombol) {
    if (!confirm('Reset kata sandi admin ' + a.nama + '?')) return;
    await sibuk(tombol, '…', async () => {
      try {
        const h = await api('admin.resetSandiAdmin', { username: a.username });
        tampilkanSandi('admin ' + a.nama + ' (' + h.username + ')', h.sandi_sementara);
      } catch (e) { galat(e); }
    });
  }

  async function statusAdmin(a, status, tombol) {
    if (!confirm((status === 'nonaktif' ? 'Nonaktifkan' : 'Aktifkan kembali') + ' akun admin ' + a.nama + '?')) return;
    await sibuk(tombol, '…', async () => {
      try {
        await api('admin.ubahStatusAdmin', { username: a.username, status });
        muatAdmin();
      } catch (e) { galat(e); }
    });
  }

  let wilayahData = null;
  async function siapkanFormBuat() {
    const peranBoleh = saya.peran === 'pusat' ? ['kota', 'pusat'] : saya.peran === 'kota' ? ['kecamatan'] : [];
    tampil('form-buat', peranBoleh.length > 0);
    if (!peranBoleh.length) return;
    const pilPeran = $('b-peran');
    if (!pilPeran.options.length) {
      pilPeran.replaceChildren(...peranBoleh.map((p) => el('option', { value: p }, NAMA_PERAN[p])));
    }
    try {
      wilayahData = wilayahData || await apiCache('ref.wilayah');
    } catch (e) { return pesan(kotakPesan, 'Gagal memuat wilayah: ' + e.message, 'galat'); }
    if (!$('b-wilayah').options.length) {
      $('b-wilayah').replaceChildren(el('option', { value: '' }, '— pilih wilayah —'),
        ...wilayahData.map((w) => el('option', { value: w.nama }, wilayahSingkat(w.nama))));
    }
    if (!$('b-kec').options.length && saya.peran === 'kota') {
      const w = wilayahData.find((x) => x.nama.toLowerCase() === saya.wilayah_sudin.toLowerCase());
      $('b-kec').replaceChildren(el('option', { value: '' }, '— pilih kecamatan —'),
        ...(w ? w.kecamatan.map((k) => el('option', { value: k.nama }, k.nama)) : []));
    }
    aturFormBuat();
  }
  function aturFormBuat() {
    const p = $('b-peran').value;
    tampil('b-wilayah-wadah', p === 'kota');
    tampil('b-kec-wadah', p === 'kecamatan');
  }
  $('b-peran').addEventListener('change', aturFormBuat);

  $('form-buat').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    pesan(kotakPesan, '');
    const data = {
      username: $('b-user').value.trim().toUpperCase(),
      peran: $('b-peran').value,
      wilayah_sudin: $('b-wilayah').value,
      kecamatan: $('b-kec').value,
    };
    if (!data.username) return pesan(kotakPesan, 'Isi nomor anggota calon admin.', 'galat');
    if (data.peran === 'kota' && !data.wilayah_sudin) return pesan(kotakPesan, 'Pilih wilayah sudin.', 'galat');
    if (data.peran === 'kecamatan' && !data.kecamatan) return pesan(kotakPesan, 'Pilih kecamatan.', 'galat');
    if (data.peran === 'pusat' && !confirm('Admin pusat dapat melihat dan mengelola SELURUH data. Lanjutkan?')) return;
    await sibuk($('b-tombol'), 'Membuat…', async () => {
      try {
        const h = await api('admin.buatAdmin', data);
        $('b-user').value = '';
        tampilkanSandi(NAMA_PERAN[h.peran] + ' ' + h.nama + ' (' + h.username + ')', h.sandi_sementara);
        muatAdmin();
      } catch (e) { galat(e); }
    });
  });

  // ---------- Mulai ----------
  if (sesiAdmin.ada()) muatSaya(); else layar();
});
