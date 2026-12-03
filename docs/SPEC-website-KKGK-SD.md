# Spesifikasi Website KKGK-SD Provinsi DKI Jakarta

Dokumen ini merangkum hasil diskusi perencanaan. Bisa dipakai sebagai konteks awal di Claude Code (misalnya disalin ke `CLAUDE.md` atau `docs/SPEC.md` di repo).

- **[KEPUTUSAN]** = sudah diputuskan pemilik proyek.
- **[REKOMENDASI]** = saran teknis yang belum diputuskan.

_Terakhir diperbarui: 27 November 2026_

---

## 1. Latar belakang

- KKGK-SD Provinsi DKI Jakarta punya cabang berjenjang (lihat §3).
- Pelatihan sudah berjalan di semua level, tapi memakai platform yang berbeda-beda, sehingga tidak semuanya terekam oleh pengurus provinsi.
- SK sudah ada untuk sebagian unit, belum untuk semua.
- Tujuannya adalah sistem siap pakai yang tetap jalan walaupun pengurus berganti. Hosting dibayar KKGK.

## 2. Stack [KEPUTUSAN]

| Lapisan | Teknologi |
|---|---|
| Database | Google Sheets |
| Backend/API | Google Apps Script (Web App) |
| Frontend | HTML/CSS/JS statis di GitHub (GitHub Pages) |

- **[KEPUTUSAN]** Logo akan diletakkan pemilik proyek di folder proyek.

[REKOMENDASI]
- Semua akun (Google, GitHub, domain) milik **akun organisasi**, bukan akun pribadi, dan diserahterimakan saat pergantian pengurus.
- Spreadsheet **tidak dibagikan** ke admin wilayah. Semua akses lewat Apps Script, yang memeriksa peran (role) pengguna.
- Apps Script hanya mengirim kolom yang boleh dilihat. Penyaringan data dilakukan di server, bukan disembunyikan di HTML.
- Frontend tidak boleh berisi rahasia (repo GitHub Pages bisa publik).
- Panggilan ke Apps Script: `POST` dengan `Content-Type: text/plain` untuk menghindari masalah CORS preflight.
- Penomoran dan penulisan data memakai `LockService` agar tidak terjadi nomor ganda atau baris bentrok saat banyak orang absen bersamaan.
- Kata sandi disimpan sebagai **hash** (misalnya SHA-256 + salt lewat `Utilities.computeDigest`), bukan teks biasa.
- Zona waktu proyek Apps Script: `Asia/Jakarta`.
- Masih perlu ditentukan: warna identitas dan nama domain.

## 3. Struktur wilayah [KEPUTUSAN]

```
Provinsi
 ├─ Jakarta Pusat Wilayah I  ─ kecamatan…
 ├─ Jakarta Pusat Wilayah II ─ kecamatan…
 ├─ Jakarta Utara Wilayah I / II
 ├─ Jakarta Barat Wilayah I / II
 ├─ Jakarta Selatan Wilayah I / II
 ├─ Jakarta Timur Wilayah I / II
 └─ Kepulauan Seribu (tidak dibagi wilayah)
```
- Kepengurusan tingkat kota dibagi 2 **mengikuti wilayah Sudin Pendidikan**, kecuali Kepulauan Seribu. Totalnya 11 wilayah.
- Pemilik proyek akan membuat **sheet database wilayah**: wilayah sudin → kecamatan → kelurahan.

## 4. Konten website [KEPUTUSAN]

- Profil organisasi: visi-misi, dasar hukum/SK, AD/ART
- Struktur pengurus berjenjang beserta kontak per wilayah
- Agenda kegiatan & pengumuman
- Berita/dokumentasi kegiatan
- Repositori materi pelatihan
- Kebijakan privasi (wajib karena menyimpan data pribadi, sesuai UU PDP No. 27/2022)

## 5. Keanggotaan

### 5.1 Pendaftaran [KEPUTUSAN]
- Hanya guru yang mendaftar yang menjadi anggota (tidak otomatis).
- **Tidak ada verifikasi admin.** Data langsung masuk database dan nomor langsung terbit.
- Pendaftaran **ditolak kalau nomor HP/email sudah terdaftar**, untuk mencegah pendaftaran ganda. Pesan penolakan mengarahkan ke halaman daftar anggota.
- Form pendaftaran wajib memuat **centang persetujuan pemrosesan data pribadi** dengan tautan ke kebijakan privasi.

[REKOMENDASI] Admin bisa menonaktifkan entri yang tidak valid atau duplikat.

### 5.2 Format nomor anggota [KEPUTUSAN]

```
KKGK-<TAHUN DAFTAR>-<NOMOR URUT 5 DIGIT>-<DIGIT CEK>
contoh: KKGK-2026-00001-7
```
- Nomor urut **terus berlanjut**, tidak di-reset tiap tahun. Tahun = tahun anggota mendaftar.
- Digit cek dihitung otomatis dari angka nomor (misalnya algoritma Luhn atas `TAHUN+URUT`) untuk mendeteksi salah ketik.
- Nomor dibuat oleh sistem, tidak pernah diketik manual.
- [REKOMENDASI] Anggota yang keluar lalu kembali memakai nomor lama (status diaktifkan kembali).

### 5.3 Nomor HP [KEPUTUSAN]
- Disimpan dengan format **diawali `08`** (contoh `081234567890`).
- Google Sheets **tidak boleh menghilangkan angka 0 di depan.**

[REKOMENDASI]
- Kolom HP di sheet berformat **Teks biasa** (Format → Angka → Teks biasa).
- Apps Script menulis kolom itu dengan `range.setNumberFormat('@')` dan menyimpan nilainya sebagai string.
- Input `+62…` atau `62…` otomatis diubah menjadi `0…` sebelum disimpan dan sebelum dicek duplikat.

### 5.4 Unit kerja (sekolah) [KEPUTUSAN]
- Pemilik proyek akan membuat **sheet database sekolah**.
- Pemilihan sekolah bertingkat: **wilayah sudin → kecamatan → kelurahan → sekolah**.
- Kalau sekolah **tidak ada di daftar**, anggota **mengetik sendiri nama sekolahnya**. Ini terutama untuk SD swasta, yang datanya sangat dinamis.
- **Admin bisa mengoreksi data sekolah** anggota, termasuk nama sekolah yang diketik manual.

[REKOMENDASI]
- SD swasta dimasukkan ke **sheet database sekolah yang sama**, dengan kolom `status` (Negeri/Swasta). SD swasta juga berada di suatu kelurahan, jadi alur bertingkatnya tetap sama.
- Di langkah terakhir, daftar sekolah bisa disaring Negeri/Swasta dan **dicari dengan mengetik**, karena nama SD swasta tidak berpola seperti SDN (misalnya "SD Islam …", "SD Kristen …").
- Langkah kelurahan boleh dilewati, karena banyak guru tidak hafal kelurahan sekolahnya.
- Gunakan **NPSN** sebagai ID unik sekolah, sehingga data anggota tetap benar walaupun nama sekolah berubah (regrouping).
- Nama sekolah yang diketik manual diberi tanda `input_manual = TRUE`. Admin wilayah bisa memasukkannya ke database sekolah atau menggabungkannya dengan sekolah yang sudah ada, lalu data anggota ikut diperbarui.

Kolom usulan sheet `sekolah`: `npsn, nama_sekolah, status, kelurahan, kecamatan, wilayah_sudin, aktif`.

### 5.5 Halaman daftar anggota [KEPUTUSAN]
- Tabel kolom: **No, No. Anggota, Nama (tidak disamarkan), Unit Kerja, Wilayah Sudin, Aksi**.
- Fungsinya membantu anggota yang lupa nomornya.
- Aksi **Edit** meminta kata sandi. **Kata sandi default = 4 digit terakhir nomor HP.**
- Kalau data tidak ditemukan, ada tombol **Daftar**.

[REKOMENDASI]
- Hanya kolom di atas yang dikirim ke frontend. Nomor HP, email, dan data sensitif lain **tidak pernah** dikirim ke halaman publik.
- Wajibkan ganti kata sandi saat login pertama.
- Kunci akun sementara setelah ±5 kali salah kata sandi (4 digit hanya 10.000 kemungkinan).

### 5.6 Kartu anggota digital [KEPUTUSAN]
- Kartu anggota digital disediakan, **tanpa foto**.

[REKOMENDASI]
- Isi kartu: logo, nama, nomor anggota, unit kerja, wilayah sudin, tahun daftar, dan QR ke halaman verifikasi keanggotaan.
- Bisa dilihat di web dan diunduh sebagai PNG/PDF.

### 5.7 Data anggota (kolom minimal)
No. anggota, nama lengkap + gelar, NPSN/unit kerja, nama sekolah manual + tanda `input_manual`, wilayah sudin, kecamatan, kelurahan, nomor HP (teks, `08…`), email, tanggal daftar, status (aktif/nonaktif), hash kata sandi, persetujuan data (waktu centang).
[REKOMENDASI] Jangan simpan NIK.

## 6. Peran admin [KEPUTUSAN]

| Peran | Dibuat oleh | Cakupan |
|---|---|---|
| Admin pusat (provinsi) | — (minimal 2 orang) | Semua data; memverifikasi pengajuan kegiatan; membuat akun & mereset kata sandi admin kota (wilayah) |
| Admin kota (wilayah sudin) | Admin pusat | Kegiatan & rekap di wilayahnya; membuat akun admin kecamatan; mereset kata sandi anggota di wilayahnya |
| Admin kecamatan | Admin kota | Kegiatan & rekap di kecamatannya |

- Minimal ada **2 admin pusat**. Jalur pemulihan terakhir adalah akun Google organisasi pemilik spreadsheet.

## 7. Kegiatan & daftar hadir

### 7.1 Alur [KEPUTUSAN]
1. Pengurus kota/kecamatan **mengajukan kegiatan** di website.
2. **Admin provinsi memverifikasi** pengajuan, supaya semua kegiatan diketahui provinsi.
3. Setelah disetujui, sistem membuat **link/QR daftar hadir**.
4. Peserta **mengetik nomor anggota**, lalu datanya otomatis terisi dan peserta mengonfirmasi kehadiran.
5. **Tidak memakai kode sesi.**
6. **Daftar hadir hanya terbuka pada hari kegiatan, dari 00.00 sampai 23.59 WIB.** Risiko peserta absen tanpa benar-benar mengikuti kegiatan diterima sebagai tanggung jawab peserta sendiri.

### 7.2 Data kegiatan [KEPUTUSAN]
Minimal: judul, tanggal, jenis (luring/daring), tempat/tautan, penyelenggara (level & wilayah, otomatis dari akun admin), **JP (jam pelajaran)**, **narasumber**, data penandatangan sertifikat (§8).

[REKOMENDASI]
- Jam buka/tutup divalidasi di **server** (Apps Script), bukan di browser.
- Untuk kegiatan lebih dari satu hari, daftar hadir dibuat per hari (satu sesi per tanggal).
- Saat nomor diketik, tampilkan nama dan unit kerja untuk konfirmasi, jangan tampilkan HP/email.
- Sediakan form **peserta non-anggota**, dengan tombol "daftar jadi anggota".
- Tetapkan batas waktu pengajuan (misalnya paling lambat H-3) supaya verifikasi provinsi tidak menjadi hambatan.
- Membuat kegiatan harus lebih mudah daripada Google Form.

### 7.3 Arsip pelatihan per anggota [KEPUTUSAN]
- Setiap anggota bisa melihat riwayat pelatihan yang diikutinya (provinsi/kota/kecamatan).
- Pemakaian sertifikat (naik pangkat, dll.) diserahkan kepada anggota.
- **Pelatihan sebelum sistem berjalan tidak diinput.** Arsip dimulai sejak sistem diluncurkan. [REKOMENDASI] Cantumkan keterangan ini di halaman arsip.

## 8. Sertifikat & verifikasi [KEPUTUSAN]

1. Kegiatan selesai, lalu peserta yang hadir bisa mengunduh sertifikat.
2. Setiap sertifikat punya **kode unik acak** (misalnya `SRT-2026-K3F9QX`), bukan berurutan, plus **QR code**.
3. QR mengarah ke halaman verifikasi publik: `/verifikasi?kode=SRT-2026-K3F9QX`.
4. Halaman menampilkan ✅ **Sah** (nama, kegiatan, tanggal, JP, penyelenggara) atau ❌ **Tidak terdaftar**.
5. **Template sertifikat sudah disediakan.** Pengurus penyelenggara hanya mengisi data yang dibutuhkan, termasuk **nama penandatangan dan tanda tangan (PNG)**.
6. **Penandatangan hanya 1 orang.**
7. **PDF dibuat saat diunduh**, tidak disimpan di Drive. Kalau nama dikoreksi, sertifikat otomatis ikut benar.

[REKOMENDASI]
- File PNG tanda tangan disimpan **privat** di Drive organisasi dan tidak pernah bisa diunduh langsung dari web.
- Kode sertifikat dibuat dan dicatat saat kegiatan ditutup (atau saat unduhan pertama), lalu tetap sama untuk setiap unduhan berikutnya.

## 9. Struktur sheet (usulan) [REKOMENDASI]

| Sheet | Isi |
|---|---|
| `wilayah` | wilayah sudin, kecamatan, kelurahan, status SK |
| `sekolah` | npsn, nama, status negeri/swasta, kelurahan, kecamatan, wilayah sudin, aktif |
| `anggota` | data anggota (§5.7) |
| `admin` | akun admin, peran, wilayah, hash kata sandi, dibuat oleh |
| `kegiatan` | pengajuan kegiatan + status (diajukan/disetujui/ditolak/selesai), JP, narasumber, penandatangan |
| `kehadiran` | id_kegiatan, tanggal sesi, no_anggota (atau data non-anggota), waktu absen |
| `sertifikat` | kode, no_anggota, id_kegiatan, tanggal terbit |
| `counter` | nomor urut anggota terakhir |
| `log` | catatan perubahan data (siapa, kapan, apa) |

## 10. Akun & deployment

- **[KEPUTUSAN]** Spreadsheet dan Apps Script dimiliki **akun Google KKGK**. Akun Claude pemilik proyek berbeda dari akun KKGK, dan itu tidak masalah: Claude Code hanya menulis kode di komputer, tidak mengakses spreadsheet.

[REKOMENDASI]
- **Jangan** membagikan spreadsheet lewat link "siapa saja dapat mengedit", dan jangan menulis link/ID spreadsheet di repo. Kalau perlu akses dari akun pribadi, undang email pribadi sebagai editor.
- Apps Script dibuat dari dalam spreadsheet (Ekstensi → Apps Script), jadi kode memakai `SpreadsheetApp.getActive()` dan tidak butuh ID spreadsheet.
- Deploy sebagai Web App: *Execute as: Me (akun KKGK)*, *Who has access: Anyone*. Hanya URL Web App yang dimasukkan ke konfigurasi frontend.
- Tahap awal: **salin-tempel** kode ke editor Apps Script. Kalau perubahan sudah sering, pindah ke **clasp** (`clasp login` dengan akun KKGK, aktifkan Apps Script API, lalu `clasp push`).
- `.clasprc.json` dan file berisi kredensial lain **tidak boleh** masuk repo (masukkan ke `.gitignore`).
- Struktur repo yang disarankan: `apps-script/` (kode backend, `.gs`) dan `web/` (frontend untuk GitHub Pages).

## 11. Keberlanjutan [REKOMENDASI]

- Dokumentasi: alur sistem, panduan admin per level, cara deploy ulang Apps Script.
- Minimal satu orang cadangan yang paham teknisnya.
- Backup spreadsheet berkala (salinan otomatis mingguan lewat trigger Apps Script).

## 12. Urutan pengerjaan yang disarankan

1. Sheet `wilayah` & `sekolah` (disiapkan pemilik proyek) + struktur sheet lainnya
2. API Apps Script dasar (anggota: daftar, cari, edit dengan login)
3. Halaman publik: profil, struktur, agenda, berita
4. Halaman daftar anggota + pendaftaran + kartu anggota
5. Peran admin + pengajuan & verifikasi kegiatan
6. Daftar hadir
7. Sertifikat + halaman verifikasi
8. Dasbor rekap per wilayah
