document.addEventListener('DOMContentLoaded', () => {
  const { api, pesan, sibuk, sesi, param } = window.KKGK;
  const form = document.getElementById('form-masuk');
  const kotakPesan = document.getElementById('pesan');
  const tombol = document.getElementById('tombol-masuk');
  const inputNo = document.getElementById('no');
  const inputSandi = document.getElementById('sandi');

  if (param('no')) {
    inputNo.value = param('no');
    inputSandi.focus();
  }
  if (param('alasan') === 'sesi') {
    pesan(kotakPesan, 'Sesi Anda sudah berakhir. Silakan masuk lagi.', 'info');
  } else if (sesi.ada()) {
    location.replace('akun.html');
    return;
  }

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    pesan(kotakPesan, '');
    const no = inputNo.value.trim().toUpperCase();
    const sandi = inputSandi.value;
    if (!no || !sandi) {
      pesan(kotakPesan, 'Nomor anggota dan kata sandi wajib diisi.', 'galat');
      return;
    }
    await sibuk(tombol, 'Memeriksa…', async () => {
      try {
        const hasil = await api('anggota.login', { no_anggota: no, sandi: sandi });
        sesi.simpan(hasil.token);
        location.replace('akun.html');
      } catch (e) {
        pesan(kotakPesan, e.message, 'galat');
        inputSandi.value = '';
        inputSandi.focus();
      }
    });
  });
});
