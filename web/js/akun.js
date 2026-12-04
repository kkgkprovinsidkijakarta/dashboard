document.addEventListener('DOMContentLoaded', () => {
  const { api, el, pesan, sibuk, sesi, wilayahSingkat, buatPemilihSekolah, sertifikat, kartu } = window.KKGK;
  const $ = (id) => document.getElementById(id);
  const kotakPesan = $('pesan');
  let profil = null;
  let pemilih = null;

  if (!sesi.ada()) {
    location.replace('masuk.html');
    return;
  }

  function keMasuk() {
    sesi.hapus();
    location.replace('masuk.html?alasan=sesi');
  }

  /** Menangani kesalahan umum; true kalau sudah ditangani dengan pindah halaman. */
  function tanganiGalat(e) {
    if (e.code === 'SESI' || e.code === 'NONAKTIF') {
      if (e.code === 'NONAKTIF') { sesi.hapus(); pesan(kotakPesan, e.message, 'galat'); return true; }
      keMasuk();
      return true;
    }
    pesan(kotakPesan, e.message, 'galat');
    return false;
  }

  async function muat() {
    try {
      profil = await api('anggota.saya');
      tampilkan();
    } catch (e) {
      tanganiGalat(e);
    }
  }

  function tampilkan() {
    $('sapaan').textContent = 'Halo, ' + profil.nama + '.';
    const perluSetuju = profil.wajib_persetujuan;
    const perluSandi = profil.wajib_ganti_sandi;

    $('panel-persetujuan').hidden = !perluSetuju;
    // Panel sandi selalu tersedia setelah persetujuan; wajib kalau masih sandi awal.
    $('panel-sandi').hidden = perluSetuju;
    $('info-sandi').hidden = !perluSandi;
    $('judul-sandi').textContent = perluSandi ? 'Ganti kata sandi awal' : 'Ganti kata sandi';
    $('panel-profil').hidden = perluSetuju || perluSandi;

    // Urutan tampilan: yang wajib di atas.
    const main = $('panel-profil').parentNode;
    if (!perluSandi) main.insertBefore($('panel-profil'), $('panel-sandi'));
    else main.insertBefore($('panel-sandi'), $('panel-profil'));

    $('p-nomor').textContent = profil.no_anggota;
    $('p-nama').value = profil.nama;
    $('p-hp').value = profil.hp;
    $('p-email').value = profil.email;
    $('p-unit').textContent = profil.nama_sekolah || '-';
    $('p-kecamatan').textContent = [profil.kelurahan, profil.kecamatan].filter(Boolean).join(', ') || '-';
    $('p-wilayah').textContent = wilayahSingkat(profil.wilayah_sudin) || '-';
    $('panel-riwayat').hidden = perluSetuju || perluSandi;
    $('panel-kartu').hidden = perluSetuju || perluSandi;
    if (!perluSetuju && !perluSandi) tampilKartu();
    if (!perluSetuju && !perluSandi) muatRiwayat();
    if (!profil.email && !perluSetuju && !perluSandi) {
      pesan(kotakPesan, 'Email Anda belum tercatat. Mohon lengkapi email aktif di bawah.', 'info');
    }
  }

  // ---- Kartu anggota
  async function tampilKartu() {
    try {
      const cv = await kartu.gambar(profil, false);
      $('kartu-pratinjau').replaceChildren(el('img', { src: cv.toDataURL('image/png'), alt: 'Kartu anggota ' + profil.nama + ' ' + profil.no_anggota }));
    } catch (e) {
      $('kartu-pratinjau').replaceChildren(el('p', { class: 'sub' }, 'Pratinjau kartu gagal dibuat. ' + e.message));
    }
  }
  $('kartu-png').addEventListener('click', (ev) => sibuk(ev.currentTarget, 'Menyiapkan…', () => kartu.unduhPng(profil)));
  $('kartu-pdf').addEventListener('click', (ev) => sibuk(ev.currentTarget, 'Menyiapkan…', () => kartu.unduhPdf(profil)));

  // ---- Riwayat pelatihan & sertifikat
  const KET_SERTIFIKAT = {
    belum_selesai: 'Sertifikat tersedia setelah kegiatan selesai.',
    tidak_lengkap: 'Tidak mendapat sertifikat: belum hadir di semua hari kegiatan.',
    menunggu_ttd: 'Menunggu penyelenggara mengunggah tanda tangan.',
    batal: 'Kegiatan dibatalkan.',
  };
  let riwayatDimuat = false;

  async function muatRiwayat() {
    if (riwayatDimuat) return;
    riwayatDimuat = true;
    try {
      const daftar = await api('anggota.riwayat');
      if (!daftar.length) {
        $('riwayat-isi').replaceChildren(el('p', { class: 'sub' }, 'Belum ada pelatihan yang tercatat. Kehadiran tercatat saat Anda mengisi daftar hadir kegiatan dengan nomor anggota.'));
        return;
      }
      $('riwayat-isi').replaceChildren(el('ul', { class: 'daftar-riwayat' }, daftar.map(itemRiwayat)));
    } catch (e) {
      riwayatDimuat = false;
      if (!tanganiGalat(e)) $('riwayat-isi').replaceChildren();
    }
  }

  function itemRiwayat(r) {
    const hadir = r.jumlah_hari > 1 ? ' · hadir ' + r.hari_hadir + ' dari ' + r.jumlah_hari + ' hari' : '';
    const aksi = r.status_sertifikat === 'tersedia'
      ? el('button', { class: 'tombol tombol-kecil', type: 'button', onclick: (ev) => unduhSertifikat(r, ev.currentTarget) }, 'Unduh sertifikat (PDF)')
      : el('span', { class: 'bantuan' }, KET_SERTIFIKAT[r.status_sertifikat] || '');
    return el('li', {},
      el('strong', {}, r.judul),
      el('div', { class: 'bantuan' }, sertifikat.rentangTgl(r.tanggal_mulai, r.tanggal_selesai) + ' · ' + r.jp + ' JP · ' + sertifikat.penyelenggara(r) + hadir),
      r.kode ? el('div', { class: 'bantuan' }, 'Kode sertifikat: ' + r.kode) : null,
      el('div', { class: 'aksi', style: 'margin-top:6px' }, aksi));
  }

  async function unduhSertifikat(r, tombol) {
    pesan(kotakPesan, '');
    await sibuk(tombol, 'Menyiapkan PDF…', async () => {
      try {
        const s = await api('anggota.sertifikat', { id_kegiatan: r.id_kegiatan });
        const pdf = await sertifikat.buatPdf(s);
        sertifikat.unduh(pdf, 'Sertifikat-' + s.kode + '.pdf');
        if (!r.kode) { riwayatDimuat = false; muatRiwayat(); }
      } catch (e) {
        if (!tanganiGalat(e)) pesan(kotakPesan, e.message, 'galat');
      }
    });
  }

  // ---- Persetujuan
  $('tombol-setuju').addEventListener('click', async (ev) => {
    pesan(kotakPesan, '');
    if (!$('setuju').checked) {
      pesan(kotakPesan, 'Centang persetujuan terlebih dahulu.', 'galat');
      return;
    }
    await sibuk(ev.currentTarget, 'Menyimpan…', async () => {
      try {
        await api('anggota.setujuiData', { setuju: true });
        await muat();
      } catch (e) { tanganiGalat(e); }
    });
  });

  // ---- Ganti sandi
  $('form-sandi').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    pesan(kotakPesan, '');
    const lama = $('sandi-lama').value, baru = $('sandi-baru').value, ulang = $('sandi-ulang').value;
    if (!lama) return pesan(kotakPesan, 'Isi kata sandi saat ini.', 'galat');
    if (baru.length < 6) return pesan(kotakPesan, 'Kata sandi baru minimal 6 karakter.', 'galat');
    if (baru !== ulang) return pesan(kotakPesan, 'Ulangan kata sandi baru tidak sama.', 'galat');
    await sibuk($('tombol-sandi'), 'Menyimpan…', async () => {
      try {
        const h = await api('anggota.gantiSandi', { sandi_lama: lama, sandi_baru: baru });
        if (h.token) sesi.simpan(h.token); // sesi lama dibatalkan server
        $('form-sandi').reset();
        await muat();
        pesan(kotakPesan, h.pesan, 'sukses');
      } catch (e) { tanganiGalat(e); }
    });
  });

  // ---- Ubah sekolah
  $('tombol-ubah-sekolah').addEventListener('click', (ev) => {
    const wadah = $('wadah-pemilih');
    if (!pemilih) pemilih = buatPemilihSekolah(wadah);
    wadah.hidden = !wadah.hidden;
    ev.currentTarget.textContent = wadah.hidden ? 'Ubah sekolah' : 'Batal ubah sekolah';
  });

  // ---- Simpan profil (hanya kolom yang berubah)
  $('form-profil').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    pesan(kotakPesan, '');
    const data = {};
    const nama = $('p-nama').value.trim(), hp = $('p-hp').value.trim(), email = $('p-email').value.trim();
    if (nama !== profil.nama) data.nama = nama;
    if (hp !== profil.hp) data.hp = hp;
    if (email !== profil.email) data.email = email;
    if (pemilih && !$('wadah-pemilih').hidden) {
      const salah = pemilih.periksa();
      if (salah) return pesan(kotakPesan, salah, 'galat');
      Object.assign(data, pemilih.nilai());
    }
    if (!Object.keys(data).length) return pesan(kotakPesan, 'Tidak ada perubahan.', 'info');
    await sibuk($('tombol-simpan'), 'Menyimpan…', async () => {
      try {
        const h = await api('anggota.ubah', data);
        profil = h.profil;
        $('wadah-pemilih').hidden = true;
        $('tombol-ubah-sekolah').textContent = 'Ubah sekolah';
        tampilkan();
        pesan(kotakPesan, h.pesan, 'sukses');
      } catch (e) { tanganiGalat(e); }
    });
  });

  // ---- Keluar
  $('tombol-keluar').addEventListener('click', async () => {
    try { await api('anggota.keluar'); } catch (e) { /* tetap keluar */ }
    sesi.hapus();
    location.replace('index.html');
  });

  muat();
});
