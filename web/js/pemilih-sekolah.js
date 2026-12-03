// Pemilih sekolah bertingkat: wilayah sudin → kecamatan → kelurahan (opsional) → sekolah.
// Dipakai di halaman Pendaftaran dan Akun Saya.
(function () {
  const { el, apiCache, wilayahSingkat } = window.KKGK;

  function opsi(value, teks) { return el('option', { value: value }, teks); }

  /**
   * @param {HTMLElement} wadah
   * @return {{ nilai: () => object, periksa: () => string|null }}
   */
  function buatPemilihSekolah(wadah) {
    let pohon = [];        // data ref.wilayah
    let sekolah = [];      // sekolah aktif di kecamatan terpilih

    const pilWilayah = el('select', { id: 'ps-wilayah', required: true }, opsi('', 'Memuat…'));
    const pilKec = el('select', { id: 'ps-kecamatan', required: true, disabled: true }, opsi('', '— pilih wilayah dulu —'));
    const pilKel = el('select', { id: 'ps-kelurahan', disabled: true }, opsi('', '— semua kelurahan —'));
    const statusRadio = ['', 'Negeri', 'Swasta'].map((s) =>
      el('label', {}, el('input', { type: 'radio', name: 'ps-status', value: s, checked: s === '' }), s || 'Semua'));
    const cariSekolah = el('input', { id: 'ps-cari', type: 'search', placeholder: 'Ketik untuk mencari nama sekolah…', disabled: true, autocomplete: 'off' });
    const daftarSekolah = el('select', { id: 'ps-sekolah', size: '8', disabled: true });
    const infoJumlah = el('span', { class: 'bantuan', 'aria-live': 'polite' });
    const centangManual = el('input', { type: 'checkbox', id: 'ps-manual' });
    const namaManual = el('input', { id: 'ps-nama-manual', type: 'text', maxlength: '150', placeholder: 'contoh: SD Islam Al-Hikmah' });
    const kotakManual = el('div', { class: 'isian', hidden: true },
      el('label', { for: 'ps-nama-manual' }, 'Nama sekolah'), namaManual,
      el('span', { class: 'bantuan' }, 'Tulis nama lengkap sekolah. Admin wilayah akan memeriksanya.'));
    const kotakDaftar = el('div', {},
      el('div', { class: 'isian' }, el('span', { class: 'label' }, 'Status sekolah'), el('div', { class: 'pilihan-radio' }, statusRadio)),
      el('div', { class: 'isian' },
        el('label', { for: 'ps-cari' }, 'Sekolah'), cariSekolah,
        el('div', { style: 'margin-top:8px' }, daftarSekolah), infoJumlah));

    wadah.append(
      el('div', { class: 'baris' },
        el('div', { class: 'isian' }, el('label', { for: 'ps-wilayah' }, 'Wilayah Sudin'), pilWilayah),
        el('div', { class: 'isian' }, el('label', { for: 'ps-kecamatan' }, 'Kecamatan'), pilKec)),
      el('div', { class: 'isian' },
        el('label', { for: 'ps-kelurahan' }, 'Kelurahan ', el('span', { class: 'opsional' }, '(boleh dilewati)')), pilKel),
      kotakDaftar,
      el('div', { class: 'isian centang' }, centangManual,
        el('label', { for: 'ps-manual', style: 'font-weight:400' }, 'Sekolah saya tidak ada di daftar')),
      kotakManual);

    function wilayahTerpilih() { return pohon.find((w) => w.nama === pilWilayah.value); }
    function kecTerpilih() { const w = wilayahTerpilih(); return w && w.kecamatan.find((k) => k.nama === pilKec.value); }
    function statusTerpilih() { return wadah.querySelector('input[name="ps-status"]:checked').value; }

    function saringSekolah() {
      const kel = pilKel.value.toLowerCase();
      const status = statusTerpilih().toLowerCase();
      const kata = cariSekolah.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const lolos = sekolah.filter((s) =>
        (!kel || s.kelurahan.toLowerCase() === kel) &&
        (!status || s.status.toLowerCase() === status) &&
        kata.every((k) => s.nama.toLowerCase().includes(k)));
      const pilihanLama = daftarSekolah.value;
      daftarSekolah.replaceChildren(...lolos.map((s) => {
        const o = opsi(s.npsn, s.nama + ' · ' + s.status + (s.kelurahan ? ' · ' + s.kelurahan : ''));
        return o;
      }));
      if (lolos.some((s) => s.npsn === pilihanLama)) daftarSekolah.value = pilihanLama;
      infoJumlah.textContent = sekolah.length ? lolos.length + ' sekolah ditampilkan' : '';
    }

    async function muatSekolah() {
      sekolah = [];
      daftarSekolah.replaceChildren();
      daftarSekolah.disabled = cariSekolah.disabled = true;
      const w = wilayahTerpilih(), k = kecTerpilih();
      if (!w || !k) { infoJumlah.textContent = ''; return; }
      infoJumlah.textContent = 'Memuat daftar sekolah…';
      try {
        sekolah = await apiCache('ref.sekolah', { wilayah_sudin: w.nama, kecamatan: k.nama });
        daftarSekolah.disabled = cariSekolah.disabled = false;
        saringSekolah();
      } catch (e) {
        infoJumlah.textContent = 'Gagal memuat sekolah: ' + e.message;
      }
    }

    pilWilayah.addEventListener('change', () => {
      const w = wilayahTerpilih();
      pilKec.replaceChildren(opsi('', w ? '— pilih kecamatan —' : '— pilih wilayah dulu —'),
        ...(w ? w.kecamatan.map((k) => opsi(k.nama, k.nama)) : []));
      pilKec.disabled = !w;
      pilKel.replaceChildren(opsi('', '— semua kelurahan —'));
      pilKel.disabled = true;
      muatSekolah();
    });
    pilKec.addEventListener('change', () => {
      const k = kecTerpilih();
      pilKel.replaceChildren(opsi('', '— semua kelurahan —'), ...(k ? k.kelurahan.map((x) => opsi(x, x)) : []));
      pilKel.disabled = !k;
      muatSekolah();
    });
    pilKel.addEventListener('change', saringSekolah);
    cariSekolah.addEventListener('input', saringSekolah);
    statusRadio.forEach((l) => l.querySelector('input').addEventListener('change', saringSekolah));
    centangManual.addEventListener('change', () => {
      kotakManual.hidden = !centangManual.checked;
      kotakDaftar.hidden = centangManual.checked;
      if (centangManual.checked) namaManual.focus();
    });

    apiCache('ref.wilayah').then((data) => {
      pohon = data;
      pilWilayah.replaceChildren(opsi('', '— pilih wilayah —'),
        ...data.map((w) => opsi(w.nama, wilayahSingkat(w.nama))));
    }).catch((e) => {
      pilWilayah.replaceChildren(opsi('', 'Gagal memuat: ' + e.message));
    });

    return {
      /** Nilai untuk dikirim ke API (format anggota.daftar / anggota.ubah). */
      nilai() {
        if (centangManual.checked) {
          return {
            npsn: '',
            nama_sekolah: namaManual.value.trim(),
            wilayah_sudin: pilWilayah.value,
            kecamatan: pilKec.value,
            kelurahan: pilKel.value,
          };
        }
        return { npsn: daftarSekolah.value };
      },
      /** Pesan kesalahan untuk pengguna, atau null kalau sudah lengkap. */
      periksa() {
        if (!pilWilayah.value) return 'Pilih wilayah sudin sekolah Anda.';
        if (!pilKec.value) return 'Pilih kecamatan sekolah Anda.';
        if (centangManual.checked) {
          if (namaManual.value.trim().length < 4) return 'Tulis nama sekolah Anda dengan lengkap.';
        } else if (!daftarSekolah.value) {
          return 'Pilih sekolah dari daftar, atau centang "Sekolah saya tidak ada di daftar".';
        }
        return null;
      },
    };
  }

  window.KKGK.buatPemilihSekolah = buatPemilihSekolah;
})();
