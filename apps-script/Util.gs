/**
 * Fungsi bantu. Sebagian besar murni (tanpa akses spreadsheet) sehingga bisa diuji di Node.
 */

/** Kesalahan yang pesannya aman ditampilkan ke pengguna. */
function AppError(message, code) {
  this.message = message;
  this.code = code || 'ERROR';
  this.isAppError = true;
}

// ---------- Nomor anggota ----------

/** Digit cek Luhn untuk string angka. */
function luhnCheckDigit(digits) {
  let sum = 0;
  let dobel = true; // digit paling kanan payload digandakan karena digit cek akan ditambahkan di kanannya
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits.charAt(i));
    if (dobel) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dobel = !dobel;
  }
  return (10 - (sum % 10)) % 10;
}

function padUrut(urut) {
  const s = String(urut);
  return s.length >= 5 ? s : ('00000' + s).slice(-5);
}

/** KKGK-<TAHUN>-<URUT 5 DIGIT>-<CEK> */
function buatNoAnggota(tahun, urut) {
  const payload = String(tahun) + padUrut(urut);
  return CONFIG.PREFIX_NO_ANGGOTA + '-' + tahun + '-' + padUrut(urut) + '-' + luhnCheckDigit(payload);
}

/** Mengembalikan {tahun, urut} kalau format & digit cek benar, selain itu null. */
function uraiNoAnggota(no) {
  const m = /^KKGK-(\d{4})-(\d{5,})-(\d)$/.exec(String(no || '').trim().toUpperCase());
  if (!m) return null;
  if (luhnCheckDigit(m[1] + m[2]) !== Number(m[3])) return null;
  return { tahun: Number(m[1]), urut: Number(m[2]) };
}

function normalisasiNoAnggota(no) {
  return String(no || '').trim().toUpperCase();
}

// ---------- Normalisasi input ----------

/**
 * Mengubah nomor HP ke format 08…. Mengembalikan null kalau tidak valid.
 * Menerima: 0812…, +62812…, 62812…, 812… (angka 0 hilang karena format sheet), dengan spasi/strip/titik.
 */
function normalisasiHp(input) {
  let s = String(input == null ? '' : input).replace(/[\s\-.()]/g, '');
  if (s.indexOf('+62') === 0) s = '0' + s.slice(3);
  else if (s.indexOf('62') === 0) s = '0' + s.slice(2);
  else if (s.indexOf('8') === 0) s = '0' + s;
  return /^08\d{8,11}$/.test(s) ? s : null;
}

/** Huruf kecil + trim. Mengembalikan null kalau format email tidak valid. */
function normalisasiEmail(input) {
  const s = String(input == null ? '' : input).trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? s : null;
}

/** Trim dan rapikan spasi ganda. */
function rapikanTeks(input) {
  return String(input == null ? '' : input).replace(/\s+/g, ' ').trim();
}

/** Untuk perbandingan nama wilayah/kecamatan/kelurahan tanpa peduli huruf besar-kecil. */
function kunciTeks(input) {
  return rapikanTeks(input).toLowerCase();
}

function keBoolean(v) {
  if (v === true) return true;
  const s = String(v == null ? '' : v).trim().toUpperCase();
  return s === 'TRUE' || s === 'YA' || s === '1';
}

// ---------- Kata sandi & token ----------

function bytesKeHex(bytes) {
  return bytes.map(function (b) {
    const v = b < 0 ? b + 256 : b;
    return (v < 16 ? '0' : '') + v.toString(16);
  }).join('');
}

function hashSandi(salt, sandi) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + ':' + sandi,
    Utilities.Charset.UTF_8
  );
  return bytesKeHex(bytes);
}

function buatSalt() {
  return Utilities.getUuid().replace(/-/g, '');
}

function buatToken() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

/** Perbandingan string dengan waktu konstan. */
function samaAman(a, b) {
  a = String(a);
  b = String(b);
  if (a.length !== b.length) return false;
  let beda = 0;
  for (let i = 0; i < a.length; i++) beda |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return beda === 0;
}

/** Huruf untuk sandi sementara (tanpa karakter yang mirip: 0/O, 1/l/I). */
const HURUF_SANDI = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

/** Sandi sementara acak untuk reset oleh admin. */
function sandiSementara(panjang) {
  const hex = (Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  let s = '';
  for (let i = 0; i < panjang; i++) {
    s += HURUF_SANDI.charAt(parseInt(hex.substr(i * 4, 4), 16) % HURUF_SANDI.length);
  }
  return s;
}

/** Sidik hash sandi yang disimpan di sesi: sesi otomatis batal kalau sandi diganti/di-reset. */
function sidikSandi(hash) {
  return String(hash || '').slice(0, 16);
}

/** Sandi awal = 4 digit terakhir nomor HP. */
function sandiDefault(hp) {
  return String(hp).slice(-4);
}

// ---------- Tanggal ----------

/** 'yyyy-MM-dd' yang valid → nomor hari (UTC) untuk dibandingkan; selain itu null. */
function hariDariTanggal(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim());
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(t);
  if (d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) return null;
  return Math.round(t / 86400000);
}

/** Tanggal hari ini di Jakarta, format yyyy-MM-dd. */
function hariIniJakarta() {
  return formatTanggal(new Date(), 'yyyy-MM-dd');
}

function formatTanggal(d, pola) {
  if (!(d instanceof Date)) return d === undefined || d === null ? '' : String(d);
  return Utilities.formatDate(d, CONFIG.ZONA_WAKTU, pola || 'yyyy-MM-dd');
}
