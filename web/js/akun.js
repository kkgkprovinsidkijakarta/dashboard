document.addEventListener('DOMContentLoaded', () => {
  const { api, pesan, sibuk, sesi, wilayahSingkat, buatPemilihSekolah } = window.KKGK;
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
    if (!profil.email && !perluSetuju && !perluSandi) {
      pesan(kotakPesan, 'Email Anda belum tercatat. Mohon lengkapi email aktif di bawah.', 'info');
    }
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
