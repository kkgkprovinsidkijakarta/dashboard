# Memasang & Men-deploy Apps Script

Semua langkah dilakukan dengan **akun Google KKGK**.

## 1. Pasang kode (salin-tempel)

1. Buat spreadsheet baru di akun KKGK, lalu buka **Ekstensi → Apps Script**.
2. Di editor, buat file sesuai isi folder `apps-script/`. Nama file di editor tidak perlu berakhiran `.gs`:
   `Config`, `Util`, `Db`, `Setup`, `Referensi`, `Sesi`, `Anggota`, `Migrasi`, `Api`.
   Hapus isi bawaan `Code.gs`, atau ganti namanya menjadi salah satu file di atas.
3. **Setelan proyek** (ikon roda gigi):
   - Zona waktu: **(GMT+07:00) Jakarta**
   - Centang **Tampilkan file manifes "appsscript.json" di editor**, lalu salin isi `apps-script/appsscript.json`.
4. Simpan.

### Alternatif: unggah otomatis dengan clasp (disarankan)

Dengan clasp, semua file di `apps-script/` diunggah sekaligus, dan tes lokal dijalankan dulu sebelum mengunggah.

**Penting:**
- `clasp push` **menimpa seluruh isi proyek Apps Script**. File yang tidak ada di `apps-script/` (misalnya `Code.gs` bawaan) akan terhapus, dan perubahan yang dibuat langsung di editor web akan hilang. Setelah memakai clasp, ubah kode **hanya lewat repo ini**.
- `clasp login` menyimpan token akun KKGK di `C:\Users\<nama>\.clasprc.json`. Jangan bagikan file itu. Jalankan `clasp logout` kalau komputer dipakai bersama.

**Persiapan (sekali saja):**

1. Buka <https://script.google.com/home/usersettings> dengan **akun KKGK**, lalu aktifkan **Google Apps Script API**.
2. Pasang clasp di komputer (butuh Node.js):
   ```powershell
   npm install -g @google/clasp
   ```
3. Login dengan akun KKGK. Browser akan terbuka untuk memilih akun:
   ```powershell
   clasp login
   ```
4. Ambil **Script ID**: buka editor Apps Script, klik **Setelan proyek** (ikon roda gigi), lalu salin **ID Skrip**.
5. Di folder proyek, salin `.clasp.json.example` menjadi `.clasp.json`, lalu ganti `GANTI_DENGAN_SCRIPT_ID` dengan ID tadi. File `.clasp.json` sudah dikecualikan dari git, jadi tidak akan ikut ter-commit.

**Setiap kali kode berubah:**

```powershell
npm run push
```

Perintah ini menjalankan semua tes lokal dulu. Kalau ada tes yang gagal, kode **tidak diunggah**. Kalau clasp bertanya soal manifest (`appsscript.json`), jawab **y**.

Setelah mengunggah, Web App **belum** memakai kode baru. Lanjutkan dengan langkah "Saat memperbarui kode" di bagian 3.

## 2. Buat struktur sheet (tahap 1)

1. Pilih fungsi **`setupSheets`** di toolbar, lalu klik **Jalankan**.
2. Pertama kali dijalankan, Google akan meminta izin. Pilih akun KKGK → *Lanjutan* → *Buka proyek (tidak aman)* → *Izinkan*. Peringatan ini muncul karena skrip belum diverifikasi Google dan wajar untuk skrip milik sendiri.
3. Periksa **Log eksekusi**. Setiap sheet harus berstatus `[BARU]` atau `[OK]`.
4. Isi sheet `wilayah` dan `sekolah` (lihat [struktur-sheet.md](struktur-sheet.md)), lalu jalankan **`periksaDataReferensi`** sampai lognya `Data referensi OK.`

`setupSheets` aman dijalankan ulang kapan saja, misalnya setelah kode diperbarui dan ada kolom baru.

### Anggota yang diisi manual

Baris anggota yang diketik langsung di sheet belum punya nomor dengan digit cek, kata sandi, dan status. Isi minimal `nama`, `hp`, dan `npsn` (atau `nama_sekolah` + `wilayah_sudin` + `kecamatan`). `no_anggota` dan `email` boleh diisi atau dikosongkan. Lalu:

1. Jalankan **`periksaAnggotaManual`**. Fungsi ini hanya membuat laporan di Log eksekusi dan tidak mengubah apa pun:
   - **BERMASALAH**: baris yang tidak akan diproses (HP/email ganda, HP tidak valid, NPSN tidak ada, format nomor tidak dikenali). Perbaiki langsung di sheet.
   - **CATATAN**: perubahan nomor (misalnya `KKGK-2025-000001 → KKGK-2025-00001-4`), nomor baru untuk baris tanpa nomor, email kosong, dan peringatan kalau nomor urut pernah dimulai ulang di tahun berbeda.
2. Ulangi sampai bagian BERMASALAH kosong, atau sampai sisanya memang mau Anda tunda.
3. Jalankan **`lengkapiAnggotaManual`**. Baris valid mendapat nomor format resmi, HP `08…`, status `aktif`, dan sandi awal 4 digit terakhir HP. Fungsi ini aman dijalankan ulang, karena baris yang sudah lengkap dilewati.

Anggota hasil input manual belum pernah menyetujui pemrosesan data pribadi. Saat login pertama, mereka diminta menyetujuinya dulu, lalu mengganti sandi, sebelum bisa mengubah data.

## 3. Deploy Web App

1. **Deploy → Deployment baru** → jenis **Aplikasi web**.
2. *Jalankan sebagai*: **Saya (akun KKGK)**. *Yang memiliki akses*: **Siapa saja**.
3. Salin **URL Web App** (`https://script.google.com/macros/s/…/exec`). Hanya URL ini yang nanti dimasukkan ke konfigurasi frontend.
4. Uji dengan membuka URL itu di browser. Hasilnya harus `{"ok":true,...}`.

**Saat memperbarui kode:** gunakan **Deploy → Kelola deployment → edit (pensil) → Versi: Versi baru**. Jangan membuat deployment baru, karena URL-nya akan berubah.

## 4. Kontrak API (untuk frontend tahap 4)

```js
const res = await fetch(URL_WEB_APP, {
  method: 'POST',
  headers: { 'Content-Type': 'text/plain;charset=utf-8' },
  body: JSON.stringify({ action, data, token }),
});
const { ok, data, error, code } = await res.json();
```

| `action` | `data` | Token | Hasil |
|---|---|---|---|
| `ref.wilayah` | – | – | `[{nama, kecamatan:[{nama, kelurahan:[…]}]}]` |
| `ref.sekolah` | `wilayah_sudin, kecamatan, kelurahan?, status?` | – | `[{npsn, nama, status, kelurahan}]` |
| `anggota.daftar` | `nama, hp, email, persetujuan:true` + (`npsn` **atau** `nama_sekolah, wilayah_sudin, kecamatan, kelurahan?`) | – | `{no_anggota, nama, unit_kerja, wilayah_sudin, pesan}` |
| `anggota.cari` | `q` (≥3 huruf, atau diawali `KKGK-`) | – | `{hasil:[{no_anggota, nama, unit_kerja, wilayah_sudin}], lebih_banyak, pesan}` |
| `anggota.login` | `no_anggota, sandi` | – | `{token, wajib_persetujuan, wajib_ganti_sandi, profil}` |
| `anggota.saya` | – | ✔ | `profil` |
| `anggota.setujuiData` | `setuju: true` | ✔ | `{pesan}` |
| `anggota.gantiSandi` | `sandi_lama, sandi_baru` | ✔ | `{pesan}` |
| `anggota.ubah` | yang berubah saja: `nama, hp, email`, dan/atau sekolah (format sama dengan daftar) | ✔ | `{profil, pesan}` |
| `anggota.keluar` | – | ✔ | `true` |

`anggota.gantiSandi` mengembalikan `token` baru. Simpan token itu, karena sesi lama (di perangkat mana pun) otomatis batal setiap kali sandi diganti atau di-reset admin.

**Aksi admin** (token = sesi admin, terpisah dari sesi anggota):

| `action` | `data` | Siapa | Hasil |
|---|---|---|---|
| `admin.login` | `username, sandi` | – | `{token, profil}` |
| `admin.saya` | – | semua | `profil` |
| `admin.gantiSandi` | `sandi_lama, sandi_baru` (min. 8) | semua | `{pesan, token}` |
| `admin.keluar` | – | semua | `true` |
| `admin.daftarAdmin` | – | semua | daftar admin yang boleh dilihat, + `boleh_kelola` |
| `admin.buatAdmin` | `username, peran, wilayah_sudin?, kecamatan?` | pusat → pusat/kota; kota → kecamatan | `{username, nama, peran, sandi_sementara}` |
| `admin.resetSandiAdmin` | `username` | pusat → kota; kota → kecamatan | `{username, sandi_sementara}` |
| `admin.ubahStatusAdmin` | `username, status` | sama dengan reset | `profil` |
| `admin.cariAnggota` | `q?, status?, hanya_manual?` | pusat (semua), kota (wilayahnya) | `{hasil, total, dipotong}` (termasuk HP & email) |
| `admin.resetSandiAnggota` | `no_anggota` | pusat, kota | `{no_anggota, sandi_sementara}` |
| `admin.ubahStatusAnggota` | `no_anggota, status` | pusat, kota | data anggota |
| `admin.koreksiSekolah` | `no_anggota, npsn` | pusat, kota (sekolah di wilayahnya) | data anggota |

**Aksi kegiatan (tahap 5b):**

| `action` | `data` | Siapa | Hasil |
|---|---|---|---|
| `admin.ajukanKegiatan` | `judul, tanggal_mulai, tanggal_selesai?, jenis (luring/daring), tempat / tautan, jp, narasumber, penandatangan_nama, penandatangan_jabatan` | semua admin | kegiatan (pusat: langsung `disetujui`, level provinsi) |
| `admin.ubahKegiatan` | `id_kegiatan` + isian | penyelenggara / pusat, saat `diajukan` atau `ditolak` | kegiatan (yang `ditolak` menjadi `diajukan` lagi) |
| `admin.batalkanKegiatan` | `id_kegiatan, alasan` | penyelenggara / pusat | kegiatan `dibatalkan` |
| `admin.verifikasiKegiatan` | `id_kegiatan, keputusan (setujui/tolak), catatan` (wajib kalau tolak) | pusat | kegiatan |
| `admin.daftarKegiatan` | `status?` | semua admin (sesuai lingkup) | daftar + `boleh_ubah`, `boleh_verifikasi` |
| `kegiatan.agenda` | – | publik | kegiatan disetujui yang belum lewat (tanpa tautan daring & penandatangan) |

Aturan: tanggal disimpan sebagai teks `yyyy-MM-dd`. Pengajuan oleh admin kota/kecamatan paling lambat **H-3**. Satu kegiatan paling lama 14 hari. Kegiatan disetujui yang tanggal selesainya sudah lewat ditampilkan sebagai `selesai`. ID kegiatan berformat `KEG-<tahun>-<4 digit>`.

Kode error tambahan: `AKSES` (di luar wewenang atau wilayah).

**Aksi daftar hadir (tahap 6):**

| `action` | `data` | Siapa | Hasil |
|---|---|---|---|
| `kehadiran.info` | `id_kegiatan` | publik | info kegiatan (tanpa tautan daring & penandatangan) + `buka`, `alasan`, `hari_ini` |
| `kehadiran.cekAnggota` | `id_kegiatan, no_anggota` | publik, hanya saat terbuka | `no_anggota, nama, unit_kerja, sudah_hadir` (tanpa HP/email) |
| `kehadiran.hadir` | `id_kegiatan` + `no_anggota` **atau** `non_anggota: {nama, unit_kerja, email, persetujuan: true}` | publik, hanya saat terbuka | `pesan, tanggal_sesi, tautan` (tautan hanya untuk kegiatan daring, diberikan setelah tercatat), `anggota` |
| `admin.rekapKehadiran` | `id_kegiatan` | admin sesuai lingkup kegiatan | `per_hari, total, daftar[]`, `boleh_hapus` |
| `admin.hapusKehadiran` | `id_kegiatan, tanggal_sesi, no_anggota` atau `email`, `alasan` | penyelenggara / pusat | kehadiran dihapus, dicatat di `log` |

Aturan: daftar hadir hanya terbuka untuk kegiatan `disetujui`, pada tanggal kegiatan (00.00–23.59 WIB, dicek di server). Kegiatan beberapa hari dicatat per tanggal (`tanggal_sesi`). Satu orang tercatat sekali per hari (anggota menurut nomor, non-anggota menurut email). Kode error: `TUTUP` (belum/tidak dibuka), `SUDAH_HADIR`.

Tautan untuk peserta: `hadir.html?k=<id_kegiatan>`. Di panel admin, kegiatan yang disetujui punya tombol **Link & QR** dan **Rekap hadir** (termasuk unduh CSV).

**Aksi sertifikat (tahap 7):**

| `action` | `data` | Siapa | Hasil |
|---|---|---|---|
| `anggota.riwayat` | – | anggota (login) | riwayat pelatihan: `hari_hadir, jumlah_hari, status_sertifikat, kode` |
| `anggota.sertifikat` | `id_kegiatan` | anggota (login), hanya bila `tersedia` | isi sertifikat + `kode` + `ttd` (data URL PNG); PDF dibuat di browser |
| `sertifikat.verifikasi` | `kode` | publik | `{sah: true, nama, judul, tanggal, jp, penyelenggara, tanggal_terbit}` atau `{sah: false}` |
| `admin.unggahTtd` | `id_kegiatan, png` (data URL PNG, maks. 150 KB) | penyelenggara / pusat | tanda tangan disimpan di Drive; berkas lama dibuang ke sampah |
| `admin.lihatTtd` | `id_kegiatan` | penyelenggara / pusat | `ttd` untuk pratinjau |

`status_sertifikat`: `tersedia`, `belum_selesai` (baru bisa mulai hari setelah tanggal selesai), `tidak_lengkap` (tidak hadir di semua hari), `menunggu_ttd`, `batal`. Sertifikat hanya untuk **anggota**. Kode `SRT-<tahun kegiatan>-<6 karakter>` dibuat saat unduhan pertama dan dicatat di sheet `sertifikat`. Untuk membatalkan sertifikat, hapus barisnya di sheet itu.

Tanda tangan disimpan di folder Drive **"KKGK - Tanda Tangan Sertifikat (PRIVAT, jangan dibagikan)"** milik akun KKGK. Folder ini dibuat otomatis saat unggahan pertama, dan ID-nya disimpan di Script Properties `TTD_FOLDER_ID`. **Jangan bagikan folder ini.**

**Kartu anggota (tahap 4b):**

| `action` | `data` | Siapa | Hasil |
|---|---|---|---|
| `anggota.verifikasi` | `no_anggota` | publik | `{terdaftar, aktif, no_anggota, nama, unit_kerja, wilayah_sudin, tahun_daftar}`. Untuk anggota nonaktif hanya statusnya. Nomor yang salah format menghasilkan `format_salah: true`. |

Kartu digambar di browser dari data `anggota.saya`, lalu diunduh sebagai PNG atau PDF berukuran kartu ID-1 (85,6 × 54 mm). QR di kartu mengarah ke `verifikasi.html?no=<nomor>`. Halaman yang sama memeriksa sertifikat lewat `?kode=SRT-…`.

**Dasbor rekap (tahap 8):**

| `action` | `data` | Siapa | Hasil |
|---|---|---|---|
| `admin.rekap` | `tahun?` (bawaan: tahun ini) | semua admin | `ringkas`, `baris[]`, `per_bulan`, `tahun_tersedia`, `lingkup` |

Baris mengikuti peran. Admin pusat mendapat satu baris per wilayah sudin ditambah baris "Provinsi". Admin kota mendapat satu baris per kecamatan ditambah baris "Tingkat kota". Admin kecamatan hanya mendapat kecamatannya sendiri.

Anggota dan "ikut pelatihan" dihitung menurut **unit kerja anggota**. Kegiatan, kehadiran, JP, dan sertifikat dihitung menurut **penyelenggara**. Anggota aktif selalu jumlah saat ini. Angka lain mengikuti tahun yang dipilih: tanggal kegiatan, tanggal sesi, tanggal daftar, atau tanggal terbit.

Semua penulisan ke sheet menambahkan `'` di depan teks yang diawali `= + - @`, supaya isian pengguna tidak dijalankan sebagai rumus.

Kode error (`code`) yang perlu ditangani frontend:

- `DUPLIKAT`: arahkan ke halaman Daftar Anggota.
- `SESI`: arahkan ke halaman login.
- `WAJIB_PERSETUJUAN`: tampilkan centang persetujuan data pribadi (dengan tautan kebijakan privasi), lalu panggil `anggota.setujuiData`.
- `WAJIB_GANTI_SANDI`: arahkan ke form ganti sandi.

Setelah login, periksa `wajib_persetujuan` lalu `wajib_ganti_sandi` (urutannya begitu), supaya anggota langsung diarahkan tanpa harus menunggu error.
- `TERKUNCI`, `LOGIN_GAGAL`, `NONAKTIF`, `VALIDASI`: tampilkan `error` apa adanya.
- `SIBUK`, `SERVER`: minta pengguna mencoba lagi.

Catatan untuk form pendaftaran:

- Kolom email **wajib**. Beri keterangan *"Tuliskan email aktif yang masih Anda gunakan."*
- Kolom HP menerima `08…`, `+62…`, atau `62…`, dengan atau tanpa spasi/strip.
- Centang persetujuan data pribadi harus mengirim nilai boolean `true` dan menautkan ke halaman kebijakan privasi.

## 5. Admin (tahap 5a)

Panel admin ada di `…/dashboard/admin.html`. Halaman ini sengaja tidak ditautkan dari menu publik. Username admin adalah **nomor anggota** orang tersebut, tetapi sandinya terpisah dari sandi anggota.

**Membuat admin pusat pertama** (dari editor Apps Script, dengan akun KKGK):
1. Buka file **`Admin`**, cari fungsi `buatAdminPusat`, lalu ganti `'ISI-NOMOR-ANGGOTA'` dengan nomor anggota calon admin. Contoh: `'KKGK-2025-00001-5'`.
2. Pilih `buatAdminPusat`, lalu klik **Jalankan**. **Sandi sementara** muncul di Log eksekusi. Berikan secara pribadi.
3. Orang tersebut masuk di `admin.html` dan wajib membuat sandi baru (minimal 8 karakter).
4. Admin pusat pertama lalu membuat **admin pusat kedua** dari panel (SPEC: minimal 2), dan **admin kota** untuk tiap wilayah.

Nomor yang diketik di editor akan tertimpa saat `npm run push` berikutnya. Ini tidak masalah, karena akun admin yang sudah dibuat tersimpan di sheet `admin`.

**Pemulihan:** kalau satu-satunya admin pusat lupa sandi, jalankan `resetSandiAdminDariEditor` dengan cara yang sama.

**Wewenang:**

| Peran | Kelola anggota | Buat akun | Reset/nonaktifkan akun |
|---|---|---|---|
| Pusat | Semua anggota | Admin pusat & kota | Admin kota |
| Kota | Anggota di wilayahnya | Admin kecamatan di wilayahnya | Admin kecamatan di wilayahnya |
| Kecamatan | – | – | – |

**Kegiatan:**
- Admin kota dan kecamatan **mengajukan** kegiatan di wilayahnya.
- Admin pusat **menyetujui atau menolak**, dengan alasan. Kegiatan tingkat provinsi yang dibuat admin pusat langsung disetujui.
- Admin kota bisa melihat kegiatan kecamatan di wilayahnya, tetapi tidak bisa mengubahnya.

Reset sandi menghasilkan **sandi sementara acak 8 karakter** yang ditampilkan sekali dan wajib diganti saat dipakai. Semua tindakan admin dicatat di sheet `log`.

### Impor pengurus dari folder "BANK DATA PENGURUS"

File `Impor` membaca file-file Excel susunan pengurus (satu sheet per wilayah/kecamatan) dari satu folder Drive. Fungsi ini hanya membaca kolom **JABATAN, NAMA LENGKAP, UNIT KERJA, NO HP, EMAIL**. NIK, NIP, dan NRK **tidak dibaca**. File yang namanya diawali "Copy of" dilewati.

1. Pastikan kode terbaru sudah di-push (`npm run push`). Manifest mengaktifkan layanan lanjutan **Drive API v3**, jadi kalau clasp bertanya soal manifest, jawab **y**.
2. Di editor, buka file **`Impor`**. Di fungsi `siapkanImporPengurus`, ganti `'ISI-ID-FOLDER'` dengan ID folder, yaitu bagian setelah `/folders/` pada link folder.
3. Jalankan **`siapkanImporPengurus`**. Pertama kali, Google meminta izin akses Drive. Hasilnya ditulis ke sheet **`impor_pengurus`**:

| Status | Arti | Tindakan |
|---|---|---|
| `SIAP` | HP valid, sekolah cocok dengan NPSN | Akan dipindahkan |
| `SUDAH ANGGOTA` | HP, email, atau nama sudah ada di sheet anggota | Tidak dipindahkan. Kalau catatannya "Nama sama", periksa apakah memang orang yang sama |
| `GANDA` | Orang yang sama muncul di sheet lain | Datanya sudah digabung ke baris pertama |
| `TANPA HP` | HP kosong atau rusak | Minta HP ke pengurus wilayah, isi kolom `hp` |
| `SEKOLAH TIDAK COCOK` | Unit kerja tidak ditemukan atau ambigu | Isi kolom `npsn` (kandidat ada di `catatan`) |

4. Perbaiki kolom `hp`, `email`, atau `npsn` di sheet `impor_pengurus` kalau perlu.
5. Jalankan **`terapkanImporPengurus`**. Baris yang valid dipindahkan ke `anggota` dan statusnya berubah menjadi `DIIMPOR`. Fungsi ini aman dijalankan ulang setelah perbaikan berikutnya.
6. Jalankan **`periksaAnggotaManual`** lalu **`lengkapiAnggotaManual`** seperti biasa.

**Perhatian:** menjalankan `siapkanImporPengurus` lagi akan **menimpa** sheet `impor_pengurus`, sehingga perbaikan manual di sana hilang. Perbaikan permanen sebaiknya dilakukan di file Excel sumbernya. Orang yang sudah menjadi anggota tidak akan diimpor dua kali.

## 6. Frontend (GitHub Pages)

Folder `web/` diterbitkan otomatis oleh GitHub Actions (`.github/workflows/pages.yml`) setiap ada perubahan di `web/` yang di-push ke branch `main`.

**Aktifkan sekali:** buka repo di GitHub → **Settings → Pages → Build and deployment → Source: GitHub Actions**. Setelah push berikutnya, situs tersedia di `https://kkgkprovinsidkijakarta.github.io/dashboard/`.

- URL Web App ada di `web/js/config.js`. Kalau deployment Apps Script dibuat ulang dan URL-nya berubah, ganti di file ini.
- Pratinjau lokal: `python -m http.server 5173 --directory web`, lalu buka `http://localhost:5173`. Pratinjau lokal memakai **API dan data sungguhan**. Jangan mengirim formulir pendaftaran dengan data palsu.
- Sebelum situs dibuka untuk umum, **Kebijakan Privasi (`web/privasi.html`) wajib ditinjau**: lengkapi bagian `[ … ]` lalu hapus kotak "DRAF".

## 7. Tes lokal

Kode di `apps-script/` diuji di komputer dengan layanan Google tiruan:

```
npm test
```

Tes ini tidak menggantikan uji coba di Apps Script sungguhan setelah deploy.
