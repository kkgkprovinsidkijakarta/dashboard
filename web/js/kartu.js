// Kartu anggota digital (SPEC §5.6): tanpa foto, dengan QR ke halaman verifikasi keanggotaan.
// Ukuran kartu ID-1 (85,6 × 54 mm), digambar di canvas 300 dpi, diunduh sebagai PNG atau PDF.
(function () {
  const L = 1012, T = 638;
  const MERAH = '#c8102e', MERAH_TUA = '#8f0b21', EMAS = '#b08d3c', TEKS = '#1f2328', LEMBUT = '#57606a';
  const SANS = 'Arial, "Helvetica Neue", sans-serif';
  const MONO = 'Consolas, "Courier New", monospace';

  /** Tulis teks rata kiri; ukuran diperkecil sampai muat dalam maksBaris. Mengembalikan y baris terakhir. */
  function teksKiri(ctx, teks, x, y, opsi) {
    const { bungkus } = window.KKGK.kanvas;
    let ukuran = opsi.ukuran, baris;
    for (;;) {
      ctx.font = (opsi.tebal ? 'bold ' : '') + ukuran + 'px ' + (opsi.huruf || SANS);
      baris = bungkus(ctx, teks, opsi.lebar);
      if (baris.length <= (opsi.maksBaris || 1) || ukuran <= opsi.ukuran * 0.65) break;
      ukuran -= 1;
    }
    baris = baris.slice(0, opsi.maksBaris || 1);
    ctx.fillStyle = opsi.warna || TEKS;
    ctx.textAlign = 'left';
    const jarak = ukuran * 1.2;
    baris.forEach((b, i) => ctx.fillText(b, x, y + i * jarak));
    return y + (baris.length - 1) * jarak;
  }

  function sudutBulat(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /** p = profil dari anggota.saya. latarPutih: true untuk PDF/JPEG (tanpa sudut transparan). */
  async function gambar(p, latarPutih) {
    const { muatGambar, gambarQr } = window.KKGK.kanvas;
    const cv = document.createElement('canvas');
    cv.width = L; cv.height = T;
    const ctx = cv.getContext('2d');
    const logo = await muatGambar('img/logo-kkgk.png');

    if (latarPutih) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, L, T); }
    ctx.save();
    sudutBulat(ctx, 0, 0, L, T, latarPutih ? 0 : 36);
    ctx.clip();
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, L, T);

    // Pita kepala
    const g = ctx.createLinearGradient(0, 0, L, 0);
    g.addColorStop(0, MERAH_TUA); g.addColorStop(1, MERAH);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, L, 150);
    ctx.fillStyle = EMAS;
    ctx.fillRect(0, 150, L, 6);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(95, 75, 58, 0, Math.PI * 2); ctx.fill();
    const uk = 100;
    ctx.drawImage(logo, 95 - uk / 2, 75 - uk / 2, uk, uk * (logo.naturalHeight / logo.naturalWidth || 1));
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px ' + SANS;
    ctx.fillText('KARTU ANGGOTA', 180, 70);
    ctx.font = '26px ' + SANS;
    ctx.fillText('KKGK-SD Provinsi DKI Jakarta', 180, 112);

    // Isi
    const xi = 50, lebar = 610;
    let y = teksKiri(ctx, p.nama, xi, 235, { ukuran: 44, tebal: true, lebar: lebar, maksBaris: 2 });
    ctx.fillStyle = MERAH;
    ctx.font = 'bold 38px ' + MONO;
    ctx.fillText(p.no_anggota, xi, y + 62);
    y += 62;
    ctx.fillStyle = LEMBUT;
    ctx.font = '22px ' + SANS;
    ctx.fillText('UNIT KERJA', xi, y + 52);
    y = teksKiri(ctx, p.nama_sekolah || '-', xi, y + 86, { ukuran: 30, lebar: lebar, maksBaris: 2 });
    ctx.fillStyle = LEMBUT;
    ctx.font = '22px ' + SANS;
    ctx.fillText('WILAYAH', xi, y + 48);
    teksKiri(ctx, window.KKGK.wilayahSingkat(p.wilayah_sudin) + (p.kecamatan ? ' · Kec. ' + p.kecamatan : ''), xi, y + 82,
      { ukuran: 28, lebar: lebar, maksBaris: 1 });

    // QR verifikasi
    const url = new URL('verifikasi.html?no=' + encodeURIComponent(p.no_anggota), location.href).href;
    gambarQr(ctx, url, 712, 210, 250);
    ctx.textAlign = 'center';
    ctx.fillStyle = LEMBUT;
    ctx.font = '20px ' + SANS;
    ctx.fillText('Pindai untuk verifikasi', 837, 500);

    // Kaki
    const tahun = /^KKGK-(\d{4})-/.exec(p.no_anggota);
    ctx.fillStyle = '#f6f2e8';
    ctx.fillRect(0, T - 70, L, 70);
    ctx.fillStyle = EMAS;
    ctx.fillRect(0, T - 70, L, 3);
    ctx.textAlign = 'left';
    ctx.fillStyle = TEKS;
    ctx.font = '22px ' + SANS;
    ctx.fillText(tahun ? 'Anggota sejak ' + tahun[1] : '', xi, T - 27);
    ctx.textAlign = 'right';
    ctx.fillStyle = LEMBUT;
    ctx.fillText('Kelompok Kerja Guru Kelas SD', L - 40, T - 27);
    ctx.restore();

    if (!latarPutih) {
      ctx.strokeStyle = '#d0d7de'; ctx.lineWidth = 2;
      sudutBulat(ctx, 1, 1, L - 2, T - 2, 36);
      ctx.stroke();
    }
    return cv;
  }

  async function unduhPng(p) {
    const cv = await gambar(p, false);
    const blob = await new Promise((ok) => cv.toBlob(ok, 'image/png'));
    window.KKGK.pdf.unduh(blob, 'Kartu-' + p.no_anggota + '.png');
  }

  async function unduhPdf(p) {
    const cv = await gambar(p, true);
    const mm = 72 / 25.4;
    window.KKGK.pdf.unduh(await window.KKGK.pdf.dariCanvas(cv, 85.6 * mm, 54 * mm), 'Kartu-' + p.no_anggota + '.pdf');
  }

  window.KKGK = Object.assign(window.KKGK || {}, { kartu: { gambar, unduhPng, unduhPdf } });
})();
