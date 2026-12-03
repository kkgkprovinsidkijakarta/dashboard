// Membuat sertifikat PDF di browser (SPEC §8: PDF dibuat saat diunduh, tidak disimpan di Drive).
// Sertifikat digambar di <canvas>, disimpan sebagai JPEG, lalu dibungkus menjadi PDF A4 mendatar
// satu halaman. Tidak memakai pustaka PDF; QR memakai js/vendor/qrcode.js.
(function () {
  const MERAH = '#c8102e';
  const EMAS = '#b08d3c';
  const TEKS = '#1f2328';
  const LEMBUT = '#57606a';
  const SERIF = 'Georgia, "Times New Roman", serif';
  const SANS = 'Arial, "Helvetica Neue", sans-serif';
  const L = 2339, T = 1654; // A4 mendatar ±200 dpi

  function tglPanjang(iso) {
    const [y, m, d] = String(iso).split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  }

  function rentangTgl(a, b) {
    if (!b || a === b) return tglPanjang(a);
    const [ya, ma] = a.split('-'), [yb, mb] = b.split('-');
    if (ya === yb && ma === mb) return Number(a.slice(8)) + '–' + tglPanjang(b);
    return tglPanjang(a) + ' – ' + tglPanjang(b);
  }

  function penyelenggara(s) {
    const w = window.KKGK.wilayahSingkat(s.wilayah_sudin);
    if (s.level === 'provinsi') return 'KKGK-SD Provinsi DKI Jakarta';
    if (s.level === 'kecamatan') return 'KKGK-SD Kecamatan ' + s.kecamatan + ', ' + w;
    return 'KKGK-SD ' + w;
  }

  function muatGambar(src) {
    return new Promise((ok, gagal) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => gagal(new Error('Gambar gagal dimuat.'));
      img.src = src;
    });
  }

  /** Pecah teks menjadi baris yang muat di lebar tertentu. */
  function bungkus(ctx, teks, lebar) {
    const kata = String(teks).split(/\s+/);
    const baris = [];
    let kini = '';
    kata.forEach((k) => {
      const coba = kini ? kini + ' ' + k : k;
      if (ctx.measureText(coba).width > lebar && kini) { baris.push(kini); kini = k; } else kini = coba;
    });
    if (kini) baris.push(kini);
    return baris;
  }

  /** Teks tengah; ukuran huruf diperkecil sampai muat dalam maksBaris. */
  function teksTengah(ctx, teks, y, opsi) {
    let ukuran = opsi.ukuran;
    let baris;
    for (;;) {
      ctx.font = (opsi.tebal ? 'bold ' : '') + (opsi.miring ? 'italic ' : '') + ukuran + 'px ' + opsi.huruf;
      baris = bungkus(ctx, teks, opsi.lebar);
      if (baris.length <= (opsi.maksBaris || 1) || ukuran <= opsi.ukuran * 0.6) break;
      ukuran -= 2;
    }
    ctx.fillStyle = opsi.warna || TEKS;
    ctx.textAlign = 'center';
    const jarak = ukuran * (opsi.spasi || 1.3);
    baris.forEach((b, i) => ctx.fillText(b, L / 2, y + i * jarak));
    return y + (baris.length - 1) * jarak;
  }

  function gambarQr(ctx, teks, x, y, ukuran) {
    const qr = window.qrcode(0, 'M');
    qr.addData(teks);
    qr.make();
    const n = qr.getModuleCount();
    const sel = ukuran / n;
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - 10, y - 10, ukuran + 20, ukuran + 20);
    ctx.fillStyle = '#000';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qr.isDark(r, c)) ctx.fillRect(Math.floor(x + c * sel), Math.floor(y + r * sel), Math.ceil(sel), Math.ceil(sel));
      }
    }
  }

  /** Menggambar sertifikat ke canvas baru. s = hasil anggota.sertifikat. */
  async function gambar(s) {
    const cv = document.createElement('canvas');
    cv.width = L; cv.height = T;
    const ctx = cv.getContext('2d');
    const [logo, ttd] = await Promise.all([muatGambar('img/logo-kkgk.png'), muatGambar(s.ttd)]);

    // Latar & bingkai
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, L, T);
    ctx.fillStyle = MERAH;
    ctx.fillRect(0, 0, L, 34);
    ctx.fillRect(0, T - 34, L, 34);
    ctx.strokeStyle = MERAH; ctx.lineWidth = 14;
    ctx.strokeRect(70, 70, L - 140, T - 140);
    ctx.strokeStyle = EMAS; ctx.lineWidth = 4;
    ctx.strokeRect(100, 100, L - 200, T - 200);

    // Kepala
    const ukLogo = 150;
    ctx.drawImage(logo, (L - ukLogo) / 2, 140, ukLogo, ukLogo * (logo.naturalHeight / logo.naturalWidth || 1));
    ctx.textBaseline = 'alphabetic';
    teksTengah(ctx, 'KELOMPOK KERJA GURU KELAS SD · PROVINSI DKI JAKARTA', 340, { ukuran: 32, huruf: SANS, tebal: true, warna: LEMBUT, lebar: 1800 });
    teksTengah(ctx, 'SERTIFIKAT', 450, { ukuran: 110, huruf: SERIF, tebal: true, warna: MERAH, lebar: 1800 });
    teksTengah(ctx, 'Nomor: ' + s.kode, 505, { ukuran: 34, huruf: SANS, warna: LEMBUT, lebar: 1800 });

    teksTengah(ctx, 'diberikan kepada', 585, { ukuran: 40, huruf: SERIF, miring: true, warna: LEMBUT, lebar: 1800 });
    const yNama = teksTengah(ctx, s.nama, 680, { ukuran: 84, huruf: SERIF, tebal: true, lebar: 1850 });
    ctx.fillStyle = EMAS;
    ctx.fillRect(L / 2 - 650, yNama + 26, 1300, 4);
    teksTengah(ctx, s.no_anggota + (s.unit_kerja ? '  ·  ' + s.unit_kerja : ''), yNama + 75, { ukuran: 34, huruf: SANS, warna: LEMBUT, lebar: 1800 });

    teksTengah(ctx, 'sebagai PESERTA dalam kegiatan', yNama + 145, { ukuran: 40, huruf: SERIF, lebar: 1800 });
    const yJudul = teksTengah(ctx, s.judul, yNama + 225, { ukuran: 54, huruf: SERIF, tebal: true, lebar: 1850, maksBaris: 2, spasi: 1.2 });
    const ket = 'yang diselenggarakan oleh ' + penyelenggara(s) + ' pada ' + rentangTgl(s.tanggal_mulai, s.tanggal_selesai) +
      (s.jenis === 'daring' ? ' secara daring' : ' di ' + s.tempat) + ', dengan narasumber ' + s.narasumber +
      ', setara ' + s.jp + ' jam pelajaran (JP).';
    teksTengah(ctx, ket, yJudul + 75, { ukuran: 34, huruf: SERIF, lebar: 1750, maksBaris: 3, spasi: 1.35 });

    // Tanda tangan (kanan bawah)
    const xT = L - 560;
    ctx.textAlign = 'center';
    ctx.fillStyle = TEKS;
    ctx.font = '34px ' + SERIF;
    ctx.fillText('Jakarta, ' + tglPanjang(s.tanggal_selesai), xT, 1250);
    ctx.font = '32px ' + SERIF;
    bungkus(ctx, s.penandatangan_jabatan, 700).slice(0, 2).forEach((b, i) => ctx.fillText(b, xT, 1292 + i * 38));
    const tinggiTtd = 140, lebarTtd = Math.min(520, tinggiTtd * (ttd.naturalWidth / ttd.naturalHeight || 3));
    ctx.drawImage(ttd, xT - lebarTtd / 2, 1335, lebarTtd, tinggiTtd);
    ctx.font = 'bold 36px ' + SERIF;
    ctx.fillStyle = TEKS;
    ctx.fillText(s.penandatangan_nama, xT, 1512);
    const lebarNama = Math.min(700, ctx.measureText(s.penandatangan_nama).width);
    ctx.fillRect(xT - lebarNama / 2, 1524, lebarNama, 3);

    // QR verifikasi (kiri bawah)
    const urlVerifikasi = new URL('verifikasi.html?kode=' + encodeURIComponent(s.kode), location.href).href;
    gambarQr(ctx, urlVerifikasi, 180, 1270, 230);
    ctx.textAlign = 'left';
    ctx.fillStyle = LEMBUT;
    ctx.font = '26px ' + SANS;
    ctx.fillText('Pindai untuk memeriksa keabsahan', 440, 1340);
    ctx.font = 'bold 30px ' + SANS;
    ctx.fillStyle = TEKS;
    ctx.fillText(s.kode, 440, 1385);
    ctx.font = '24px ' + SANS;
    ctx.fillStyle = LEMBUT;
    ctx.fillText('Diterbitkan ' + tglPanjang(s.tanggal_terbit), 440, 1425);
    return cv;
  }

  /** Bungkus satu gambar JPEG menjadi PDF satu halaman A4 mendatar. */
  function pdfDariJpeg(jpg, w, h) {
    const enc = new TextEncoder();
    const bagian = [];
    const offset = [];
    let panjang = 0;
    const tulis = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; bagian.push(b); panjang += b.length; };
    const obj = (n, isi) => { offset[n] = panjang; tulis(n + ' 0 obj\n'); isi(); tulis('\nendobj\n'); };
    const W = '841.89', H = '595.28';
    tulis('%PDF-1.4\n');
    tulis(new Uint8Array([37, 226, 227, 207, 211, 10])); // penanda berkas biner
    obj(1, () => tulis('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2, () => tulis('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
    obj(3, () => tulis('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>'));
    obj(4, () => {
      tulis('<< /Type /XObject /Subtype /Image /Width ' + w + ' /Height ' + h +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n');
      tulis(jpg);
      tulis('\nendstream');
    });
    const isi = 'q ' + W + ' 0 0 ' + H + ' 0 0 cm /Im0 Do Q';
    obj(5, () => tulis('<< /Length ' + isi.length + ' >>\nstream\n' + isi + '\nendstream'));
    const posXref = panjang;
    let xref = 'xref\n0 6\n0000000000 65535 f \n';
    for (let i = 1; i <= 5; i++) xref += String(offset[i]).padStart(10, '0') + ' 00000 n \n';
    tulis(xref + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + posXref + '\n%%EOF\n');
    return new Blob(bagian, { type: 'application/pdf' });
  }

  async function buatPdf(s) {
    const cv = await gambar(s);
    const jpgBlob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.9));
    const jpg = new Uint8Array(await jpgBlob.arrayBuffer());
    return pdfDariJpeg(jpg, cv.width, cv.height);
  }

  function unduh(blob, nama) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nama;
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  window.KKGK = Object.assign(window.KKGK || {}, {
    sertifikat: { gambar, buatPdf, unduh, penyelenggara, rentangTgl, tglPanjang },
  });
})();
