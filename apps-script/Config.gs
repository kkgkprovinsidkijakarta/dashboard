/**
 * Konfigurasi proyek. Tidak boleh berisi ID spreadsheet, link, atau kredensial.
 */

const CONFIG = {
  ZONA_WAKTU: 'Asia/Jakarta',
  PREFIX_NO_ANGGOTA: 'KKGK',

  // Login
  MAKS_GAGAL_LOGIN: 5,
  LAMA_KUNCI_MENIT: 15,
  LAMA_SESI_DETIK: 6 * 60 * 60, // batas maksimum CacheService = 6 jam
  SANDI_MIN_PANJANG: 6,

  // Pencarian anggota (halaman publik)
  CARI_MIN_HURUF: 3,
  CARI_MAKS_HASIL: 20,

  // Cache data referensi wilayah & sekolah
  CACHE_REF_DETIK: 10 * 60,

  // Batas tunggu LockService
  LOCK_TUNGGU_MS: 20000,
};

/**
 * Definisi semua sheet.
 * - headers  : nama kolom di baris 1. Kode membaca kolom berdasarkan NAMA, bukan urutan.
 * - teks     : kolom yang wajib berformat Teks biasa (agar angka 0 di depan tidak hilang).
 */
const SHEETS = {
  wilayah: {
    nama: 'wilayah',
    headers: ['wilayah_sudin', 'kecamatan', 'kelurahan', 'status_sk'],
    teks: [],
  },
  sekolah: {
    nama: 'sekolah',
    headers: ['npsn', 'nama_sekolah', 'status', 'kelurahan', 'kecamatan', 'wilayah_sudin', 'aktif'],
    teks: ['npsn'],
  },
  anggota: {
    nama: 'anggota',
    headers: [
      'no_anggota', 'nama', 'npsn', 'nama_sekolah', 'input_manual',
      'wilayah_sudin', 'kecamatan', 'kelurahan', 'hp', 'email',
      'tgl_daftar', 'status', 'salt', 'hash_sandi', 'wajib_ganti_sandi',
      'gagal_login', 'terkunci_sampai', 'persetujuan_data_at', 'diubah_at',
    ],
    teks: ['no_anggota', 'npsn', 'hp', 'salt', 'hash_sandi'],
  },
  admin: {
    nama: 'admin',
    headers: [
      'username', 'nama', 'peran', 'wilayah_sudin', 'kecamatan', 'hp', 'email',
      'salt', 'hash_sandi', 'wajib_ganti_sandi', 'gagal_login', 'terkunci_sampai',
      'status', 'dibuat_oleh', 'dibuat_at',
    ],
    teks: ['username', 'hp', 'salt', 'hash_sandi'],
  },
  kegiatan: {
    nama: 'kegiatan',
    headers: [
      'id_kegiatan', 'judul', 'tanggal_mulai', 'tanggal_selesai', 'jenis', 'tempat', 'tautan',
      'jp', 'narasumber', 'level', 'wilayah_sudin', 'kecamatan',
      'penandatangan_nama', 'penandatangan_jabatan', 'ttd_file_id',
      'status', 'diajukan_oleh', 'diajukan_at', 'diverifikasi_oleh', 'diverifikasi_at', 'catatan_verifikasi',
    ],
    teks: ['id_kegiatan', 'tanggal_mulai', 'tanggal_selesai', 'diajukan_oleh', 'diverifikasi_oleh'],
  },
  kehadiran: {
    nama: 'kehadiran',
    headers: [
      'id_kegiatan', 'tanggal_sesi', 'no_anggota',
      'nama_non_anggota', 'unit_kerja_non_anggota', 'email_non_anggota', 'waktu_absen',
    ],
    teks: ['id_kegiatan', 'tanggal_sesi', 'no_anggota'],
  },
  sertifikat: {
    nama: 'sertifikat',
    headers: ['kode', 'no_anggota', 'id_kegiatan', 'tanggal_terbit'],
    teks: ['kode', 'no_anggota', 'id_kegiatan'],
  },
  counter: {
    nama: 'counter',
    headers: ['kunci', 'nilai'],
    teks: ['kunci'],
  },
  impor_pengurus: {
    nama: 'impor_pengurus',
    headers: [
      'status', 'catatan', 'nama', 'jabatan', 'unit_kerja', 'wilayah_sumber', 'hp', 'email',
      'npsn', 'sekolah_cocok', 'no_anggota', 'hp_asli', 'email_asli', 'sumber_file', 'sumber_sheet',
    ],
    teks: ['hp', 'npsn', 'no_anggota', 'hp_asli'],
  },
  log: {
    nama: 'log',
    headers: ['waktu', 'pelaku', 'aksi', 'target', 'detail'],
    teks: ['pelaku', 'target'],
  },
};

const STATUS_ANGGOTA = { AKTIF: 'aktif', NONAKTIF: 'nonaktif' };
const PERAN = { PUSAT: 'pusat', KOTA: 'kota', KECAMATAN: 'kecamatan' };
const COUNTER_KEGIATAN = 'kegiatan_urut';
const STATUS_KEGIATAN = { DIAJUKAN: 'diajukan', DISETUJUI: 'disetujui', DITOLAK: 'ditolak', DIBATALKAN: 'dibatalkan' };
CONFIG.KEGIATAN_MIN_HARI_PENGAJUAN = 3;   // pengajuan paling lambat H-3
CONFIG.KEGIATAN_MAKS_HARI = 14;           // satu kegiatan paling lama 14 hari
CONFIG.SANDI_SEMENTARA_PANJANG = 8;
CONFIG.ADMIN_CARI_MAKS = 50;
const COUNTER_ANGGOTA = 'anggota_urut';
