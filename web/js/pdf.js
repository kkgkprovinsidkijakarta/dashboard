// PDF satu halaman dari <canvas>: gambar disimpan sebagai JPEG lalu dibungkus PDF minimal.
// Tanpa pustaka PDF. Dipakai sertifikat (A4) dan kartu anggota (ukuran kartu ID-1).
(function () {
  /** wPt, hPt = ukuran halaman dalam point (1 pt = 1/72 inci). */
  function dariJpeg(jpg, w, h, wPt, hPt) {
    const enc = new TextEncoder();
    const bagian = [];
    const offset = [];
    let panjang = 0;
    const tulis = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; bagian.push(b); panjang += b.length; };
    const obj = (n, isi) => { offset[n] = panjang; tulis(n + ' 0 obj\n'); isi(); tulis('\nendobj\n'); };
    const W = wPt.toFixed(2), H = hPt.toFixed(2);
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

  async function dariCanvas(cv, wPt, hPt) {
    const jpgBlob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.92));
    const jpg = new Uint8Array(await jpgBlob.arrayBuffer());
    return dariJpeg(jpg, cv.width, cv.height, wPt, hPt);
  }

  function unduh(blob, nama) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nama;
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  window.KKGK = Object.assign(window.KKGK || {}, { pdf: { dariJpeg, dariCanvas, unduh } });
})();
