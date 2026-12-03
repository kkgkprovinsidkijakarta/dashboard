# Struktur Sheet

Semua sheet dibuat otomatis oleh fungsi `setupSheets()` (lihat [deploy-apps-script.md](deploy-apps-script.md)).
Sistem membaca kolom berdasarkan **nama header di baris 1**, jadi:

- **Jangan mengganti nama header.** Urutan kolom boleh diubah, dan kolom tambahan boleh ditambahkan (akan diabaikan sistem).
- **Jangan menghapus atau mengurutkan ulang baris** di sheet `anggota`, `counter`, dan `log` secara manual. Untuk menonaktifkan anggota, ubah kolom `status` menjadi `nonaktif`.
- Kolom bertanda **(teks)** sudah diformat *Teks biasa* oleh `setupSheets()`. Kalau Anda menempel data dari Excel, tempel dengan *Tempel khusus → Hanya nilai* agar formatnya tidak berubah.

## Yang perlu Anda isi

### `wilayah`: satu baris per kelurahan

| Kolom | Isi | Contoh |
|---|---|---|
| `wilayah_sudin` | salah satu dari 11 wilayah | `Jakarta Pusat Wilayah I` |
| `kecamatan` | nama kecamatan | `Gambir` |
| `kelurahan` | nama kelurahan | `Cideng` |
| `status_sk` | opsional, status SK pengurus | `Sudah SK` |

Tulis nama wilayah sudin **persis sama** di setiap baris. Contoh nama yang disarankan:
`Jakarta Pusat Wilayah I`, `Jakarta Pusat Wilayah II`, `Jakarta Utara Wilayah I`, `Jakarta Utara Wilayah II`,
`Jakarta Barat Wilayah I`, `Jakarta Barat Wilayah II`, `Jakarta Selatan Wilayah I`, `Jakarta Selatan Wilayah II`,
`Jakarta Timur Wilayah I`, `Jakarta Timur Wilayah II`, `Kepulauan Seribu`.

Huruf besar/kecil tidak berpengaruh saat pencocokan, tetapi tampilan di website mengikuti tulisan di sheet.

### `sekolah`: satu baris per SD (negeri dan swasta)

| Kolom | Isi | Contoh |
|---|---|---|
| `npsn` (teks) | NPSN 8 digit, unik | `20100001` |
| `nama_sekolah` | nama resmi | `SDN Gambir 01` |
| `status` | `Negeri` atau `Swasta` | `Negeri` |
| `kelurahan` | harus ada di sheet `wilayah` | `Gambir` |
| `kecamatan` | harus ada di sheet `wilayah` | `Gambir` |
| `wilayah_sudin` | harus ada di sheet `wilayah` | `Jakarta Pusat Wilayah I` |
| `aktif` | kosong/`TRUE` = tampil, `FALSE` = disembunyikan | `TRUE` |

Jangan hapus sekolah yang sudah tidak ada (misalnya karena regrouping). Ubah `aktif` menjadi `FALSE` agar data anggota lama tetap utuh.

Setelah selesai mengisi atau mengubah kedua sheet ini, jalankan **`periksaDataReferensi()`** dari editor Apps Script.
Fungsi itu melaporkan NPSN ganda, NPSN yang bukan 8 digit, status yang salah, dan sekolah yang lokasinya tidak ada di sheet `wilayah`. Fungsi itu juga langsung memperbarui cache website, yang biasanya diperbarui sendiri setiap 10 menit.

## Diisi sistem, jangan diedit manual kecuali perlu

### `anggota`

| Kolom | Keterangan |
|---|---|
| `no_anggota` (teks) | `KKGK-<tahun>-<urut 5 digit>-<digit cek Luhn>`, dibuat sistem |
| `nama` | nama lengkap + gelar |
| `npsn` (teks) | diisi kalau sekolah dipilih dari daftar; kosong kalau diketik manual |
| `nama_sekolah` | **hanya** untuk sekolah yang diketik manual |
| `input_manual` | `TRUE` kalau sekolah diketik manual, untuk dikoreksi admin |
| `wilayah_sudin`, `kecamatan`, `kelurahan` | **hanya** untuk sekolah yang diketik manual |
| `hp` (teks) | selalu `08…` |
| `email` | huruf kecil |
| `tgl_daftar` | waktu pendaftaran |
| `status` | `aktif` / `nonaktif` |
| `salt`, `hash_sandi` (teks) | kata sandi tersandi, **jangan diubah** |
| `wajib_ganti_sandi` | `TRUE` sampai anggota mengganti sandi awal |
| `gagal_login`, `terkunci_sampai` | penguncian setelah 5 kali salah sandi |
| `persetujuan_data_at` | waktu anggota mencentang persetujuan data pribadi |
| `diubah_at` | perubahan data terakhir |

#### Relasi anggota → sekolah

Untuk anggota yang memilih sekolah dari daftar, sheet `anggota` hanya menyimpan **NPSN**. Nama dan lokasi sekolah selalu dibaca sistem dari sheet `sekolah`. Akibatnya:

- Kalau nama sekolah diubah di sheet `sekolah` (misalnya karena regrouping), semua anggotanya ikut tampil dengan nama baru.
- Sekolah yang di-nonaktifkan (`aktif = FALSE`) tetap tampil untuk anggota lamanya, tetapi tidak bisa dipilih pendaftar baru.
- **Jangan menghapus baris sekolah** yang masih dipakai anggota. Kalau terlanjur terhapus, anggota akan tampil dengan keterangan "NPSN … (tidak ada di data sekolah)", dan `periksaDataReferensi()` akan melaporkannya.

Karena kolom nama sekolah di sheet `anggota` kosong untuk anggota ber-NPSN, buat sheet terpisah (misalnya `laporan_anggota`) kalau Anda ingin melihat nama sekolahnya langsung di spreadsheet. Isi A1 dengan judul `unit_kerja`, lalu isi A2 dengan rumus berikut. Hasilnya sebaris dengan sheet `anggota`.

```
=ARRAYFORMULA(IF(anggota!C2:C="", anggota!D2:D, IFERROR(XLOOKUP(anggota!C2:C, sekolah!A2:A, sekolah!B2:B), "tidak ada")))
```

Rumus ini mengasumsikan urutan kolom bawaan: `npsn` = kolom C dan `nama_sekolah` = kolom D di sheet `anggota`; `npsn` = kolom A dan `nama_sekolah` = kolom B di sheet `sekolah`. Jangan menaruh rumus di sheet yang ditulis sistem.

### `counter`

Satu baris `anggota_urut` berisi nomor urut terakhir. Kalau angka ini tidak sengaja diubah menjadi lebih kecil, sistem tetap melanjutkan dari nomor tertinggi yang sudah ada di sheet `anggota`.

### `log`

Catatan siapa melakukan apa dan kapan (`anggota.daftar`, `anggota.ubah`, `anggota.gantiSandi`, `anggota.terkunci`). Kolom `detail` hanya memuat nama kolom yang diubah, bukan isinya.

## Disiapkan untuk tahap berikutnya

Struktur berikut masih usulan dan bisa berubah saat tahap 5–7 dikerjakan.

- `admin`: `username, nama, peran, wilayah_sudin, kecamatan, hp, email, salt, hash_sandi, wajib_ganti_sandi, gagal_login, terkunci_sampai, status, dibuat_oleh, dibuat_at`
- `kegiatan`: `id_kegiatan, judul, tanggal_mulai, tanggal_selesai, jenis, tempat, tautan, jp, narasumber, level, wilayah_sudin, kecamatan, penandatangan_nama, penandatangan_jabatan, ttd_file_id, status, diajukan_oleh, diajukan_at, diverifikasi_oleh, diverifikasi_at, catatan_verifikasi`
- `kehadiran`: `id_kegiatan, tanggal_sesi, no_anggota, nama_non_anggota, unit_kerja_non_anggota, email_non_anggota, waktu_absen`
- `sertifikat`: `kode, no_anggota, id_kegiatan, tanggal_terbit`
