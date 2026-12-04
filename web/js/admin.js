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
      bukaTab('kegiatan');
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
    ['kegiatan', 'rekap', 'anggota', 'admin', 'sandi'].forEach((t) => {
      $('tab-' + t).classList.toggle('tombol-kedua', t !== nama);
    });
    tampil('isi-kegiatan', nama === 'kegiatan');
    if (nama === 'kegiatan') muatKegiatan();
    tampil('isi-rekap', nama === 'rekap');
    if (nama === 'rekap') muatRekapWilayah();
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

  // ---------- Kegiatan ----------
  const NAMA_STATUS = {
    diajukan: 'Menunggu verifikasi', disetujui: 'Disetujui', ditolak: 'Ditolak',
    selesai: 'Selesai', dibatalkan: 'Dibatalkan',
  };
  let ubahId = null;

  function formatTgl(s) {
    if (!s) return '-';
    const [y, m, d] = s.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }
  function rentang(k) {
    return k.tanggal_selesai && k.tanggal_selesai !== k.tanggal_mulai
      ? formatTgl(k.tanggal_mulai) + ' – ' + formatTgl(k.tanggal_selesai) : formatTgl(k.tanggal_mulai);
  }
  function penyelenggara(k) {
    if (k.level === 'provinsi') return 'Provinsi DKI Jakarta';
    return wilayahSingkat(k.wilayah_sudin) + (k.level === 'kecamatan' ? ' · Kec. ' + k.kecamatan : '');
  }

  async function muatKegiatan() {
    $('g-isi').replaceChildren(el('tr', {}, el('td', { colspan: '5', class: 'memuat' }, 'Memuat…')));
    try {
      const daftar = await api('admin.daftarKegiatan', { status: $('g-status').value });
      if (!daftar.length) {
        $('g-isi').replaceChildren(el('tr', {}, el('td', { colspan: '5' }, 'Belum ada kegiatan.')));
        return;
      }
      $('g-isi').replaceChildren(...daftar.map(barisKegiatan));
    } catch (e) { galat(e); }
  }
  $('g-status').addEventListener('change', muatKegiatan);

  function barisKegiatan(k) {
    const tombol = [];
    const kecil = 'tombol tombol-kedua tombol-kecil';
    if (k.boleh_verifikasi) {
      tombol.push(el('button', { class: 'tombol tombol-kecil', type: 'button', onclick: (ev) => verifikasi(k, 'setujui', ev.currentTarget) }, 'Setujui'));
      tombol.push(el('button', { class: kecil, type: 'button', onclick: (ev) => verifikasi(k, 'tolak', ev.currentTarget) }, 'Tolak'));
    }
    if (k.boleh_ubah && (k.status === 'diajukan' || k.status === 'ditolak')) {
      tombol.push(el('button', { class: kecil, type: 'button', onclick: () => bukaForm(k) }, k.status === 'ditolak' ? 'Perbaiki & ajukan ulang' : 'Ubah'));
    }
    if (k.boleh_ubah && (k.status === 'diajukan' || k.status === 'disetujui')) {
      tombol.push(el('button', { class: k.ada_ttd ? kecil : 'tombol tombol-kecil', type: 'button', onclick: () => bukaTtd(k) }, k.ada_ttd ? 'Tanda tangan ✓' : 'Unggah tanda tangan'));
    }
    if (k.status === 'disetujui') {
      tombol.push(el('button', { class: kecil, type: 'button', onclick: () => tampilLink(k) }, 'Link & QR'));
      tombol.push(el('button', { class: kecil, type: 'button', onclick: (ev) => muatRekap(k, ev.currentTarget) }, 'Rekap hadir'));
    }
    if (k.boleh_ubah && k.status !== 'dibatalkan' && k.status_tampil !== 'selesai') {
      tombol.push(el('button', { class: kecil, type: 'button', onclick: (ev) => batalkan(k, ev.currentTarget) }, 'Batalkan'));
    }
    return el('tr', {},
      el('td', { 'data-label': 'Tanggal' }, rentang(k)),
      el('td', { 'data-label': 'Kegiatan' }, el('strong', {}, k.judul),
        el('div', { class: 'bantuan' }, k.id_kegiatan + ' · ' + k.jp + ' JP · ' + (k.jenis === 'daring' ? 'Daring' : k.tempat)),
        el('div', { class: 'bantuan' }, 'Narasumber: ' + k.narasumber),
        el('div', { class: 'bantuan' }, 'Penandatangan: ' + k.penandatangan_nama + ' (' + k.penandatangan_jabatan + ')')),
      el('td', { 'data-label': 'Penyelenggara' }, penyelenggara(k), el('div', { class: 'bantuan' }, 'oleh ' + k.diajukan_oleh)),
      el('td', { 'data-label': 'Status' }, NAMA_STATUS[k.status_tampil] || k.status_tampil,
        k.catatan_verifikasi ? el('div', { class: 'bantuan' }, k.catatan_verifikasi) : null),
      el('td', { 'data-label': 'Aksi' }, tombol.length ? el('div', { class: 'aksi', style: 'margin:0' }, tombol) : '-'));
  }

  async function verifikasi(k, keputusan, tombol) {
    let catatan = '';
    if (keputusan === 'tolak') {
      catatan = prompt('Alasan penolakan "' + k.judul + '" (akan dibaca pengaju):', '');
      if (catatan === null) return;
    } else if (!confirm('Setujui kegiatan "' + k.judul + '" (' + rentang(k) + ')?')) {
      return;
    }
    await sibuk(tombol, '…', async () => {
      try {
        await api('admin.verifikasiKegiatan', { id_kegiatan: k.id_kegiatan, keputusan, catatan });
        pesan(kotakPesan, 'Kegiatan ' + (keputusan === 'setujui' ? 'disetujui' : 'ditolak') + '.', 'sukses');
        muatKegiatan();
      } catch (e) { galat(e); }
    });
  }

  async function batalkan(k, tombol) {
    const alasan = prompt('Alasan membatalkan "' + k.judul + '":', '');
    if (alasan === null) return;
    await sibuk(tombol, '…', async () => {
      try {
        await api('admin.batalkanKegiatan', { id_kegiatan: k.id_kegiatan, alasan });
        pesan(kotakPesan, 'Kegiatan dibatalkan.', 'sukses');
        muatKegiatan();
      } catch (e) { galat(e); }
    });
  }

  // ---------- Dasbor rekap per wilayah ----------
  let dataRekap = null;
  const KOLOM_REKAP = [
    ['nama', 'Wilayah'], ['anggota_aktif', 'Anggota aktif'], ['anggota_baru', 'Daftar tahun ini'],
    ['anggota_ikut', 'Ikut pelatihan'], ['kegiatan', 'Kegiatan disetujui'], ['kegiatan_menunggu', 'Menunggu verifikasi'],
    ['jp', 'Total JP'], ['kehadiran', 'Kehadiran'], ['peserta_unik', 'Peserta (orang)'], ['sertifikat', 'Sertifikat terbit'],
  ];
  const angka = (n) => Number(n || 0).toLocaleString('id-ID');
  const persen = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '–');

  async function muatRekapWilayah() {
    const pilih = $('r-tahun');
    $('r-isi').replaceChildren(el('tr', {}, el('td', { colspan: String(KOLOM_REKAP.length), class: 'memuat' }, 'Memuat…')));
    $('r-csv').disabled = true;
    try {
      const r = await api('admin.rekap', pilih.value ? { tahun: Number(pilih.value) } : {});
      dataRekap = r;
      if (!pilih.options.length || ![...pilih.options].some((o) => Number(o.value) === r.tahun)) {
        pilih.replaceChildren(...r.tahun_tersedia.map((t) => el('option', { value: String(t) }, String(t))));
      }
      pilih.value = String(r.tahun);
      tampilRekapWilayah(r);
    } catch (e) { galat(e); }
  }
  $('r-tahun').addEventListener('change', muatRekapWilayah);
  $('r-muat').addEventListener('click', muatRekapWilayah);

  function tampilRekapWilayah(r) {
    const g = r.ringkas;
    const lk = r.lingkup;
    $('r-lingkup').textContent = lk.peran === 'pusat' ? 'Lingkup: seluruh DKI Jakarta, per wilayah sudin.'
      : lk.peran === 'kota' ? 'Lingkup: ' + wilayahSingkat(lk.wilayah_sudin) + ', per kecamatan.'
        : 'Lingkup: Kecamatan ' + lk.kecamatan + ' (' + wilayahSingkat(lk.wilayah_sudin) + ').';
    const ubin = (judul, nilai, ket) => el('div', { class: 'kartu ubin-isi' },
      el('div', { class: 'ubin-judul' }, judul), el('div', { class: 'ubin-nilai' }, nilai), ket ? el('div', { class: 'ubin-ket' }, ket) : null);
    $('r-ubin').replaceChildren(
      ubin('Anggota aktif', angka(g.anggota_aktif), angka(g.anggota_baru) + ' mendaftar tahun ' + r.tahun),
      ubin('Ikut pelatihan ' + r.tahun, persen(g.anggota_ikut, g.anggota_aktif), angka(g.anggota_ikut) + ' dari ' + angka(g.anggota_aktif) + ' anggota'),
      ubin('Kegiatan disetujui', angka(g.kegiatan), angka(g.jp) + ' JP' + (g.kegiatan_menunggu ? ' · ' + angka(g.kegiatan_menunggu) + ' menunggu verifikasi' : '')),
      ubin('Kehadiran', angka(g.kehadiran), angka(g.peserta_unik) + ' orang · ' + angka(g.non_anggota) + ' non-anggota'),
      ubin('Sertifikat terbit', angka(g.sertifikat)),
      ubin('Sekolah diketik manual', angka(g.anggota_manual), 'anggota yang perlu dicocokkan ke data sekolah'));

    const kolom = KOLOM_REKAP.map(([k, label]) => [k, k === 'nama' ? (lk.peran === 'pusat' ? 'Wilayah' : 'Kecamatan') : label]);
    $('r-kepala').replaceChildren(el('tr', {}, kolom.map(([, label]) => el('th', {}, label))));
    const sel = (b, k, label) => {
      if (k === 'nama') return el('td', { 'data-label': label }, el('strong', {}, b.kunci.indexOf('__') === 0 ? b.nama : wilayahSingkat(b.nama)));
      if (k === 'anggota_ikut') {
        return el('td', { 'data-label': label }, angka(b[k]),
          b.anggota_aktif ? el('span', { class: 'bantuan-sel' }, ' (' + persen(b[k], b.anggota_aktif) + ')') : null);
      }
      return el('td', { 'data-label': label, class: b[k] ? '' : 'nol' }, angka(b[k]));
    };
    const total = Object.assign({ kunci: '__total', nama: 'Total' }, g);
    total.peserta_unik = g.peserta_unik;
    $('r-isi').replaceChildren(
      ...r.baris.map((b) => el('tr', {}, kolom.map(([k, label]) => sel(b, k, label)))),
      el('tr', { class: 'baris-total' }, kolom.map(([k, label]) => sel(total, k, label))));
    $('r-dibuat').textContent = 'Dihitung ' + r.dibuat + ' WIB.';
    $('r-csv').disabled = false;
  }

  $('r-csv').addEventListener('click', () => {
    const r = dataRekap;
    if (!r) return;
    const kepala = KOLOM_REKAP.map(([, label]) => label);
    const isi = r.baris.map((b) => KOLOM_REKAP.map(([k]) => (k === 'nama' ? b.nama : b[k])));
    isi.push(KOLOM_REKAP.map(([k]) => (k === 'nama' ? 'Total' : r.ringkas[k])));
    unduhTabelCsv([kepala].concat(isi), 'rekap-' + r.tahun + '.csv');
  });

  // ---------- Daftar hadir: link, QR, rekap ----------
  function bukaPanelHadir(judul, ...isi) {
    $('ph-judul').textContent = judul;
    $('ph-isi').replaceChildren(...isi);
    tampil('panel-hadir', true);
    $('panel-hadir').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('panel-hadir').focus({ preventScroll: true });
  }
  $('ph-tutup').addEventListener('click', () => {
    $('ph-isi').replaceChildren();
    tampil('panel-hadir', false);
  });

  function tautanHadir(k) {
    return new URL('hadir.html?k=' + encodeURIComponent(k.id_kegiatan), location.href).href;
  }

  function tampilLink(k) {
    const url = tautanHadir(k);
    let gambar = null;
    if (typeof window.qrcode === 'function') {
      const qr = window.qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      gambar = qr.createDataURL(8, 4);
    }
    const unduh = gambar ? el('a', { class: 'tombol tombol-kedua', href: gambar, download: 'QR-hadir-' + k.id_kegiatan + '.gif' }, 'Unduh QR') : null;
    const salin = el('button', {
      class: 'tombol', type: 'button',
      onclick: async (ev) => {
        try {
          await navigator.clipboard.writeText(url);
          ev.currentTarget.textContent = 'Tersalin ✓';
        } catch (e) { pesan(kotakPesan, 'Gagal menyalin otomatis. Salin tautan secara manual.', 'galat'); }
      },
    }, 'Salin tautan');
    bukaPanelHadir('Daftar hadir: ' + k.judul,
      el('p', { class: 'sub' }, 'Daftar hadir hanya terbuka pada ' + rentang(k) + ', pukul 00.00–23.59 WIB. Bagikan tautan atau tampilkan QR ini kepada peserta.'),
      gambar ? el('p', {}, el('img', { src: gambar, alt: 'QR daftar hadir ' + k.judul, width: '264', height: '264', style: 'max-width:100%;height:auto;image-rendering:pixelated' })) : null,
      el('div', { class: 'isian' },
        el('label', { for: 'ph-url' }, 'Tautan daftar hadir'),
        el('input', { id: 'ph-url', type: 'text', readonly: true, value: url, onfocus: (ev) => ev.currentTarget.select() })),
      el('div', { class: 'aksi' }, salin, unduh,
        el('a', { class: 'tombol tombol-kedua', href: url, target: '_blank', rel: 'noopener' }, 'Buka halaman')));
  }

  async function muatRekap(k, tombol) {
    await sibuk(tombol, '…', async () => {
      try {
        tampilRekap(k, await api('admin.rekapKehadiran', { id_kegiatan: k.id_kegiatan }));
      } catch (e) { galat(e); }
    });
  }

  function tampilRekap(k, r) {
    const hari = Object.keys(r.per_hari).sort();
    const ringkas = el('p', {}, el('strong', {}, r.total + ' kehadiran'),
      hari.length > 1 ? ' · ' + hari.map((h) => formatTgl(h) + ': ' + r.per_hari[h]).join(' · ') : '');
    const kolom = ['Tanggal', 'Waktu', 'Nama', 'Unit kerja', 'No. anggota / email'];
    if (r.boleh_hapus) kolom.push('Aksi');
    const baris = r.daftar.map((d, i) => el('tr', {},
      el('td', { 'data-label': 'Tanggal' }, formatTgl(d.tanggal_sesi)),
      el('td', { 'data-label': 'Waktu' }, d.waktu.slice(11)),
      el('td', { 'data-label': 'Nama' }, (i + 1) + '. ' + d.nama),
      el('td', { 'data-label': 'Unit kerja' }, d.unit_kerja || '-'),
      el('td', { 'data-label': 'No. anggota / email' }, d.no_anggota || el('span', {}, d.email, el('div', { class: 'bantuan' }, 'non-anggota'))),
      r.boleh_hapus ? el('td', { 'data-label': 'Aksi' },
        el('button', { class: 'tombol tombol-kedua tombol-kecil', type: 'button', onclick: (ev) => hapusHadir(k, d, ev.currentTarget) }, 'Hapus')) : null));
    const tabel = r.daftar.length
      ? el('div', { class: 'tabel-gulir' }, el('table', { class: 'responsif' },
        el('thead', {}, el('tr', {}, kolom.map((c) => el('th', {}, c)))),
        el('tbody', {}, baris)))
      : el('p', { class: 'sub' }, 'Belum ada peserta yang mengisi daftar hadir.');
    bukaPanelHadir('Rekap hadir: ' + k.judul, ringkas, tabel,
      el('div', { class: 'aksi' },
        r.daftar.length ? el('button', { class: 'tombol', type: 'button', onclick: () => unduhCsv(k, r) }, 'Unduh CSV') : null,
        el('button', { class: 'tombol tombol-kedua', type: 'button', onclick: (ev) => muatRekap(k, ev.currentTarget) }, 'Muat ulang')));
  }

  async function hapusHadir(k, d, tombol) {
    const alasan = prompt('Hapus kehadiran ' + d.nama + ' (' + formatTgl(d.tanggal_sesi) + ')?\nTuliskan alasannya (dicatat di log):', '');
    if (alasan === null) return;
    await sibuk(tombol, '…', async () => {
      try {
        await api('admin.hapusKehadiran', {
          id_kegiatan: k.id_kegiatan, tanggal_sesi: d.tanggal_sesi, no_anggota: d.no_anggota, email: d.email, alasan,
        });
        pesan(kotakPesan, 'Kehadiran ' + d.nama + ' dihapus.', 'sukses');
        tampilRekap(k, await api('admin.rekapKehadiran', { id_kegiatan: k.id_kegiatan }));
      } catch (e) { galat(e); }
    });
  }

  function unduhTabelCsv(baris, namaBerkas) {
    const sel = (v) => {
      let t = String(v == null ? '' : v);
      if (/^[=+\-@]/.test(t)) t = "'" + t; // cegah formula injection saat dibuka di Excel/Sheets
      return '"' + t.replace(/"/g, '""') + '"';
    };
    const csv = '\uFEFF' + baris.map((b) => b.map(sel).join(';')).join('\r\n');
    const a = el('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: namaBerkas });
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function unduhCsv(k, r) {
    const kepala = ['No', 'Tanggal', 'Waktu', 'Jenis', 'No. Anggota', 'Nama', 'Unit Kerja', 'Email (non-anggota)'];
    const isi = r.daftar.map((d, i) => [i + 1, d.tanggal_sesi, d.waktu, d.jenis, d.no_anggota, d.nama, d.unit_kerja, d.email]);
    unduhTabelCsv([kepala].concat(isi), 'hadir-' + k.id_kegiatan + '.csv');
  }

  // ---------- Tanda tangan sertifikat ----------
  function muatGambarBerkas(file) {
    return new Promise((ok, gagal) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); ok(img); };
      img.onerror = () => { URL.revokeObjectURL(url); gagal(new Error('Berkas bukan gambar yang dapat dibaca.')); };
      img.src = url;
    });
  }

  /** Latar putih → transparan, dipotong sekitar coretan, maks. 800×300 px, keluaran PNG. */
  async function olahTtd(file) {
    if (!/^image\/(png|jpeg)$/.test(file.type)) throw new Error('Pilih gambar PNG atau JPG.');
    if (file.size > 8 * 1024 * 1024) throw new Error('Gambar terlalu besar (maks. 8 MB).');
    const img = await muatGambarBerkas(file);
    const skala = Math.min(1, 1600 / img.naturalWidth, 1000 / img.naturalHeight);
    const w = Math.round(img.naturalWidth * skala), h = Math.round(img.naturalHeight * skala);
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h);
    const p = data.data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const terang = (p[i] + p[i + 1] + p[i + 2]) / 3;
        if (p[i + 3] < 40 || terang > 210) { p[i + 3] = 0; continue; }
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    if (x1 < 0) throw new Error('Tidak ada coretan tanda tangan yang terbaca. Gunakan tinta gelap di atas kertas putih.');
    ctx.putImageData(data, 0, 0);
    const pad = 8;
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
    x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
    const lw = x1 - x0 + 1, lh = y1 - y0 + 1;
    const s2 = Math.min(1, 800 / lw, 300 / lh);
    const keluar = document.createElement('canvas');
    keluar.width = Math.round(lw * s2); keluar.height = Math.round(lh * s2);
    keluar.getContext('2d').drawImage(cv, x0, y0, lw, lh, 0, 0, keluar.width, keluar.height);
    const hasil = keluar.toDataURL('image/png');
    if (hasil.length * 0.75 > 150 * 1024) throw new Error('Hasil gambar masih terlalu besar. Potong gambar agar hanya berisi tanda tangan.');
    return hasil;
  }

  function bukaTtd(k) {
    let siap = null;
    const pratinjau = el('div', { class: 'kotak-ttd' }, el('span', { class: 'memuat' }, 'Memuat tanda tangan…'));
    const input = el('input', { id: 'ttd-berkas', type: 'file', accept: 'image/png,image/jpeg' });
    const tombolUnggah = el('button', { class: 'tombol', type: 'button', disabled: true }, 'Simpan tanda tangan');
    const isiPratinjau = (src, ket) => pratinjau.replaceChildren(
      src ? el('img', { src: src, alt: 'Tanda tangan ' + k.penandatangan_nama }) : null,
      el('div', { class: 'bantuan' }, ket));

    input.addEventListener('change', async () => {
      siap = null;
      tombolUnggah.disabled = true;
      if (!input.files[0]) return;
      try {
        siap = await olahTtd(input.files[0]);
        isiPratinjau(siap, 'Pratinjau (latar putih dibuat transparan). Klik Simpan bila sudah sesuai.');
        tombolUnggah.disabled = false;
      } catch (e) { pesan(kotakPesan, e.message, 'galat'); }
    });
    tombolUnggah.addEventListener('click', async () => {
      if (!siap) return;
      await sibuk(tombolUnggah, 'Menyimpan…', async () => {
        try {
          await api('admin.unggahTtd', { id_kegiatan: k.id_kegiatan, png: siap });
          k.ada_ttd = true;
          pesan(kotakPesan, 'Tanda tangan untuk "' + k.judul + '" tersimpan.', 'sukses');
          isiPratinjau(siap, 'Tanda tangan tersimpan.');
          input.value = '';
          siap = null;
          muatKegiatan();
        } catch (e) { galat(e); }
      });
      tombolUnggah.disabled = true;
    });

    bukaPanelHadir('Tanda tangan sertifikat: ' + k.judul,
      el('p', { class: 'sub' }, 'Penandatangan: ' + k.penandatangan_nama + ' (' + k.penandatangan_jabatan + '). ' +
        'Gunakan foto/pindaian tanda tangan bertinta gelap di atas kertas putih. Gambar disimpan privat di Drive KKGK dan hanya tampil di sertifikat peserta.'),
      pratinjau,
      el('div', { class: 'isian' }, el('label', { for: 'ttd-berkas' }, k.ada_ttd ? 'Ganti dengan gambar baru (PNG/JPG)' : 'Pilih gambar (PNG/JPG)'), input),
      el('div', { class: 'aksi' }, tombolUnggah));

    if (k.ada_ttd) {
      api('admin.lihatTtd', { id_kegiatan: k.id_kegiatan })
        .then((r) => { if (!siap) isiPratinjau(r.ttd, 'Tanda tangan saat ini.'); })
        .catch((e) => { isiPratinjau('', ''); galat(e); });
    } else {
      isiPratinjau('', 'Belum ada tanda tangan. Peserta belum bisa mengunduh sertifikat sebelum tanda tangan diunggah.');
    }
  }

  function jenisTerpilih() { return document.querySelector('input[name="fk-jenis"]:checked').value; }
  function aturJenis() {
    const daring = jenisTerpilih() === 'daring';
    tampil('fk-tempat-wadah', !daring);
    tampil('fk-tautan-wadah', daring);
  }
  document.querySelectorAll('input[name="fk-jenis"]').forEach((r) => r.addEventListener('change', aturJenis));

  function bukaForm(k) {
    ubahId = k ? k.id_kegiatan : null;
    $('fk-judul-form').textContent = k ? 'Ubah kegiatan ' + k.id_kegiatan : 'Ajukan kegiatan';
    $('fk-simpan').textContent = k ? (k.status === 'ditolak' ? 'Simpan & ajukan ulang' : 'Simpan perubahan') : (saya.peran === 'pusat' ? 'Simpan kegiatan' : 'Ajukan');
    $('fk-info').textContent = saya.peran === 'pusat'
      ? 'Kegiatan tingkat provinsi langsung berstatus disetujui.'
      : 'Pengajuan paling lambat 3 hari sebelum kegiatan. Kegiatan baru tampil di agenda setelah disetujui admin provinsi.';
    $('fk-judul').value = k ? k.judul : '';
    $('fk-mulai').value = k ? k.tanggal_mulai : '';
    $('fk-selesai').value = k && k.tanggal_selesai !== k.tanggal_mulai ? k.tanggal_selesai : '';
    $('fk-jp').value = k ? k.jp : '';
    document.querySelector('input[name="fk-jenis"][value="' + (k ? k.jenis : 'luring') + '"]').checked = true;
    $('fk-tempat').value = k ? k.tempat : '';
    $('fk-tautan').value = k ? k.tautan : '';
    $('fk-narsum').value = k ? k.narasumber : '';
    $('fk-ttd-nama').value = k ? k.penandatangan_nama : '';
    $('fk-ttd-jabatan').value = k ? k.penandatangan_jabatan : '';
    aturJenis();
    tampil('form-kegiatan', true);
    $('form-kegiatan').scrollIntoView({ behavior: 'smooth' });
    $('fk-judul').focus();
  }
  $('g-baru').addEventListener('click', () => bukaForm(null));
  $('fk-batal').addEventListener('click', () => tampil('form-kegiatan', false));

  $('form-kegiatan').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    pesan(kotakPesan, '');
    const daring = jenisTerpilih() === 'daring';
    const data = {
      judul: $('fk-judul').value.trim(),
      tanggal_mulai: $('fk-mulai').value,
      tanggal_selesai: $('fk-selesai').value,
      jp: Number($('fk-jp').value),
      jenis: jenisTerpilih(),
      tempat: daring ? '' : $('fk-tempat').value.trim(),
      tautan: daring ? $('fk-tautan').value.trim() : '',
      narasumber: $('fk-narsum').value.trim(),
      penandatangan_nama: $('fk-ttd-nama').value.trim(),
      penandatangan_jabatan: $('fk-ttd-jabatan').value.trim(),
    };
    if (!data.judul || !data.tanggal_mulai || !data.jp) return pesan(kotakPesan, 'Judul, tanggal mulai, dan JP wajib diisi.', 'galat');
    await sibuk($('fk-simpan'), 'Menyimpan…', async () => {
      try {
        const h = ubahId
          ? await api('admin.ubahKegiatan', Object.assign({ id_kegiatan: ubahId }, data))
          : await api('admin.ajukanKegiatan', data);
        tampil('form-kegiatan', false);
        pesan(kotakPesan, h.id_kegiatan + ' tersimpan dengan status: ' + (NAMA_STATUS[h.status] || h.status) + '.', 'sukses');
        muatKegiatan();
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
