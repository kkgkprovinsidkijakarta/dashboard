// Halaman daftar hadir: hadir.html?k=<id_kegiatan>
document.addEventListener('DOMContentLoaded', () => {
  const { api, el, pesan, sibuk, param, wilayahSingkat } = window.KKGK;
  const $ = (id) => document.getElementById(id);
  const kotakPesan = $('pesan');
  const id = String(param('k') || '').trim().toUpperCase();
  let noTerpilih = '';

  function formatTgl(iso) {
    const [y, m, d] = String(iso).split('-').map(Number);
    if (!y) return iso;
    return new Date(y, m - 1, d).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }

  function penyelenggara(k) {
    if (k.level === 'provinsi') return 'Pengurus Provinsi';
    if (k.level === 'kecamatan') return 'Kecamatan ' + k.kecamatan + ' (' + wilayahSingkat(k.wilayah_sudin) + ')';
    return wilayahSingkat(k.wilayah_sudin);
  }

  function tampilInfo(k) {
    const tanggal = k.tanggal_mulai === k.tanggal_selesai
      ? formatTgl(k.tanggal_mulai)
      : formatTgl(k.tanggal_mulai) + ' – ' + formatTgl(k.tanggal_selesai);
    $('info-kegiatan').replaceChildren(el('div', { class: 'kartu' },
      el('h2', {}, k.judul),
      el('p', {}, tanggal, el('br'),
        (k.jenis === 'daring' ? 'Daring' : 'Luring · ' + k.tempat), ' · ', k.jp + ' JP', el('br'),
        'Narasumber: ', k.narasumber, el('br'),
        'Penyelenggara: ', penyelenggara(k))));
  }

  function tampilSelesai(hasil) {
    $('bagian-isi').hidden = true;
    const kotak = $('selesai');
    kotak.hidden = false;
    kotak.replaceChildren(
      el('h2', {}, '✅ Kehadiran tercatat'),
      el('p', {}, hasil.pesan),
      hasil.tautan ? el('p', {}, el('a', { class: 'tombol', href: hasil.tautan, target: '_blank', rel: 'noopener' }, 'Masuk ke ruang kegiatan daring')) : null,
      hasil.anggota
        ? el('p', { class: 'sub' }, 'Riwayat pelatihan dan sertifikat dapat dilihat di halaman Akun Saya setelah kegiatan selesai.')
        : el('p', { class: 'sub' }, 'Ingin tercatat sebagai anggota? ', el('a', { href: 'daftar.html' }, 'Daftar jadi anggota KKGK'), '.'));
    kotak.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  if (!id) {
    $('info-kegiatan').replaceChildren();
    pesan(kotakPesan, 'Tautan daftar hadir tidak lengkap. Pindai ulang QR atau minta tautan kepada panitia.', 'galat');
    return;
  }

  api('kehadiran.info', { id_kegiatan: id }).then((k) => {
    tampilInfo(k);
    if (!k.buka) { pesan(kotakPesan, k.alasan, 'info'); return; }
    $('bagian-isi').hidden = false;
    $('no').focus();
  }).catch((e) => {
    $('info-kegiatan').replaceChildren();
    pesan(kotakPesan, e.message, 'galat');
  });

  // Langkah 1: nomor anggota → konfirmasi nama
  $('form-anggota').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    pesan(kotakPesan, '');
    const no = $('no').value.trim().toUpperCase();
    if (!no) { pesan(kotakPesan, 'Isi nomor anggota Anda.', 'galat'); return; }
    await sibuk($('tombol-cek'), 'Memeriksa…', async () => {
      try {
        const a = await api('kehadiran.cekAnggota', { id_kegiatan: id, no_anggota: no });
        if (a.sudah_hadir) {
          pesan(kotakPesan, 'Kehadiran ' + a.nama + ' hari ini sudah tercatat.', 'sukses');
          return;
        }
        noTerpilih = a.no_anggota;
        $('k-nama').textContent = a.nama;
        $('k-unit').textContent = a.unit_kerja || '';
        $('k-no').textContent = a.no_anggota;
        $('form-anggota').hidden = true;
        $('bagian-non').hidden = true;
        $('konfirmasi').hidden = false;
        $('tombol-hadir').focus();
      } catch (e) {
        pesan(kotakPesan, e.message, 'galat');
      }
    });
  });

  $('tombol-bukan').addEventListener('click', () => {
    noTerpilih = '';
    $('konfirmasi').hidden = true;
    $('form-anggota').hidden = false;
    $('bagian-non').hidden = false;
    $('no').select();
  });

  // Langkah 2: konfirmasi → catat
  $('tombol-hadir').addEventListener('click', async () => {
    pesan(kotakPesan, '');
    await sibuk($('tombol-hadir'), 'Mencatat…', async () => {
      try {
        tampilSelesai(await api('kehadiran.hadir', { id_kegiatan: id, no_anggota: noTerpilih }));
      } catch (e) {
        pesan(kotakPesan, e.message, e.code === 'SUDAH_HADIR' ? 'sukses' : 'galat');
      }
    });
  });

  // Peserta non-anggota
  $('form-non').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    pesan(kotakPesan, '');
    const data = {
      nama: $('n-nama').value.trim(),
      unit_kerja: $('n-unit').value.trim(),
      email: $('n-email').value.trim(),
      persetujuan: $('n-setuju').checked,
    };
    if (!data.nama || !data.unit_kerja || !data.email) {
      pesan(kotakPesan, 'Nama, unit kerja, dan email wajib diisi.', 'galat'); return;
    }
    if (!data.persetujuan) {
      pesan(kotakPesan, 'Centang persetujuan pemrosesan data pribadi.', 'galat'); return;
    }
    await sibuk($('tombol-non'), 'Mencatat…', async () => {
      try {
        tampilSelesai(await api('kehadiran.hadir', { id_kegiatan: id, non_anggota: data }));
      } catch (e) {
        pesan(kotakPesan, e.message, e.code === 'SUDAH_HADIR' ? 'sukses' : 'galat');
        kotakPesan.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  });
});
