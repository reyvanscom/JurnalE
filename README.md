# JurnalE — Jurnal Guru Elektronik

Aplikasi web administrasi guru Indonesia yang **ringan, mobile-first, dan menjaga privasi**. Seluruh data guru disimpan di **Google Spreadsheet pribadi masing-masing guru** di Google Drive miliknya sendiri—tanpa server pusat, tanpa Google Client ID, dan tanpa Google Cloud Console.

## Fitur Utama

- **Awal Pemakaian & Setup**: Setup profil guru, sekolah, dan pilih kelas yang diajar.
- **Beranda**: Sapaan sesuai waktu, jadwal berikutnya & hari ini, peringatan absensi yang belum diisi, ringkasan minggu ini, dan shortcut cepat.
- **Jadwal Mengajar**: Jadwal Senin–Minggu, salin jadwal antar hari, serta pengingat browser (Notification API).
- **Data Siswa**: Cari/filter siswa, tambah/edit/hapus, tempel massal daftar nama, serta impor Excel/CSV lengkap dengan pratinjau validasi baris bermasalah.
- **Absensi**: Tombol H/S/I/A besar dan nyaman disentuh, "Semua Hadir", tersimpan otomatis ke antrean sinkronisasi, riwayat & rekap.
- **Nilai**: Tambah kolom Tugas/PH/UTS/UAS, nilai akhir berbobot otomatis, dan penanda nilai di bawah KKM.
- **Jurnal Mengajar**: Catatan pertemuan harian, materi, kegiatan, catatan, tindak lanjut, dan filter kalender/kelas.
- **Guru Wali**: Menu khusus wali kelas—dashboard binaan, kontak orang tua (tautan WhatsApp `wa.me` & telepon), absensi wali, catatan perkembangan, home visit, rekap siswa perlu perhatian, catatan rapor per semester, pengumuman kelas, serta ekspor Excel/PDF.
- **Ekstrakurikuler & Les**: Kegiatan, jadwal, absensi kegiatan, dan jurnal.
- **Catatan & Pengingat**: Sekali/harian/mingguan dengan notifikasi browser bila diizinkan.
- **Rekap & Unduh**: Ekspor **Excel (.xlsx)**, **Word (.docx)**, dan **PDF (.pdf)** dengan pilihan ukuran A4/F4, potret/lanskap, kop sekolah, dan pratinjau sebelum unduh.
- **Tema & Mode Gelap**: 5 tema warna (Biru Langit, Hijau Segar, Ungu Modern, Oranye Hangat, Pink Lembut) serta mode Terang, Gelap, dan Ikuti Sistem.
- **PWA & Mode Offline**: Dapat dipasang di layar utama HP. Perubahan tetap masuk antrean saat offline dan otomatis terkirim saat online kembali.

---

## Panduan Pemasangan Backend (Google Apps Script)

### 1. Buat Proyek Google Apps Script
1. Buka [https://script.google.com](https://script.google.com) dan login dengan akun Google pengembang/sekolah.
2. Klik **Proyek Baru** (*New project*), beri nama misalnya `JurnalE Backend`.
3. Buka isi file `apps-script/Code.gs` dari repository ini, salin seluruh isinya, lalu tempel menggantikan isi default `Code.gs`.
4. Klik ikon **Setelan Proyek** (roda gigi) di sidebar kiri, centang **Tampilkan file manifes "appsscript.json" di editor**.
5. Kembali ke **Editor**, buka file `appsscript.json`, lalu ganti seluruh isinya dengan isi dari `apps-script/appsscript.json`.
6. Klik **Simpan** (`Ctrl+S`).

### 2. Deploy sebagai Web App
1. Klik tombol **Terapkan** (*Deploy*) → **Penerapan baru** (*New deployment*).
2. Klik ikon roda gigi di samping "Pilih jenis" → pilih **Aplikasi web** (*Web app*).
3. Isi deskripsi (misal: `JurnalE v1.0`).
4. **Aturan Wajib Deployment (satu proyek Apps Script untuk Drive pribadi Anda)**:
   - **Jalankan sebagai (*Execute as*)**: pilih **Saya (*Me*)**.
   - **Siapa yang memiliki akses (*Who has access*)**: pilih **Siapa saja (*Anyone*)** — *bukan* “Siapa saja yang memiliki Akun Google” (wajib agar browser tidak terblokir CORS).
5. Klik **Terapkan** (*Deploy*), setujui izin Google bila diminta, lalu salin **URL Aplikasi web** yang berakhiran `/exec`.
6. **Dua cara menghubungkan URL ke JurnalE**:
   - **Langsung dari aplikasi**: buka tombol **Hubungkan Drive Sendiri** di halaman awal atau menu **Pengaturan → Koneksi Google Drive & Cadangan**, tempel URL `/exec`, lalu klik **Simpan & Uji Koneksi**.
   - **Atau tanam di kode**: buka file `src/config.ts` dan tempel URL tersebut ke variabel `APPS_SCRIPT_URL`:
     ```ts
     export const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/XXXXXXXX/exec';
     ```
   *(Jika `src/config.ts` dikosongkan, setiap guru menempelkan URL `/exec` Google Apps Script miliknya sendiri dari dalam aplikasi.)*

> **Catatan Keamanan:** **Jangan bagikan URL `/exec` pribadi Anda ke orang lain**, karena URL tersebut terhubung langsung ke Google Drive milik Anda. Setiap guru men-deploy salinan `Code.gs` di akun Google masing-masing agar data tetap terpisah dan privat.

### 3. Memperbarui `Code.gs` di Kemudian Hari
Agar URL Web App tetap sama dan tidak perlu mengganti URL di JurnalE:
1. Edit kode di editor Apps Script lalu klik **Simpan** (`Ctrl+S`).
2. Klik **Terapkan** → **Kelola penerapan** (*Manage deployments*).
3. Klik ikon pensil (**Edit**) pada deployment aktif.
4. Pada dropdown **Versi**, pilih **Versi baru** (*New version*).
5. Klik **Terapkan**. URL `/exec` tetap sama.

### 4. Izin OAuth yang Diminta
File `apps-script/appsscript.json` hanya meminta dua izin (tanpa meminta izin email `userinfo.email`):
- `https://www.googleapis.com/auth/spreadsheets` — untuk membuat, membaca, dan memperbarui sheet di spreadsheet `Database JurnalE`.
- `https://www.googleapis.com/auth/drive` — untuk membuat folder `JurnalE` dan merapikan file `Database JurnalE` ke dalamnya.

---

## Panduan Deploy Frontend ke GitHub Pages

1. Push kode ini ke repository GitHub pada branch `main`.
2. Buka tab **Settings** → **Pages** di repository GitHub Anda.
3. Pada bagian **Build and deployment → Source**, pilih **GitHub Actions**.
4. Workflow `.github/workflows/deploy.yml` otomatis berjalan setiap kali ada push ke branch `main`.
5. **Pengaturan base path**: Proyek ini menggunakan `VITE_BASE_PATH="./"` secara default sehingga aset, ikon PWA, dan service worker bekerja baik di root maupun di subfolder repository (`https://username.github.io/nama-repo/`). Jika Anda perlu mengunci path repository tertentu, ubah `VITE_BASE_PATH` di `.github/workflows/deploy.yml` menjadi `"/nama-repo/"`.

---

## Pengalaman Guru Pertama Kali

1. Guru membuka tautan resmi **JurnalE** yang dibagikan sekolah/saluran resmi.
2. Klik **Mulai — Masuk dengan Google**.
3. Google menampilkan layar otorisasi (karena Apps Script Web App dijalankan atas nama pengguna).
4. Jika muncul peringatan *"Google belum memverifikasi aplikasi ini"*:
   - Pastikan URL berasal dari saluran resmi.
   - Klik **Lanjutan** (*Advanced*).
   - Klik **Buka JurnalE (tidak aman)** / *Go to JurnalE (unsafe)*.
   - Centang izin yang diminta lalu klik **Lanjutkan** (*Continue*).
5. Apps Script otomatis membuat folder **`JurnalE`** dan spreadsheet **`Database JurnalE`** (15 sheet lengkap dengan header) di Google Drive milik guru tersebut.
6. Kunjungan berikutnya otomatis memakai file yang sama tanpa membuat duplikat. Jika file terhapus, aplikasi membuat ulang dan memberi tahu guru.

---

## Sistem Lisensi JurnalE — Gratis Terbatas & Pro

JurnalE tersedia dalam paket **Gratis Terbatas** (maksimal 4 kelas, 40 siswa/kelas, pratinjau rekap di layar, tanpa ekspor Excel/Word/PDF & Cadangan JSON) dan **Paket Pro** (semua fitur terbuka tanpa batas).

Backend lisensi **`JurnalE License`** (`apps-script-license/`) terpisah sepenuhnya dari backend data guru (`apps-script/`) dan **tidak pernah membaca atau menulis Google Drive maupun data siswa guru**.

### 1. Membuat Spreadsheet `JurnalE Licenses`
1. Buka Google Drive dengan akun Google **pemilik aplikasi**.
2. Buat Spreadsheet baru bernama **`JurnalE Licenses`** dan biarkan bersifat pribadi (**Jangan dibagikan** ke siapa pun).
3. Pastikan nama sheet pertama adalah **`Licenses`** dengan 6 kolom header di baris 1:
   - `kode_hash` | `email_terikat` | `tanggal_aktivasi` | `tanggal_berakhir` | `status` | `catatan`
   *(Atau jalankan menu bantu pada langkah berikutnya untuk membuatnya otomatis.)*

### 2. Membuat & Deploy Backend `JurnalE License`
1. Dari Spreadsheet `JurnalE Licenses`, buka **Extensions → Apps Script**, beri nama proyek **`JurnalE License`**.
2. Salin isi `apps-script-license/Code.gs` ke `Code.gs` editor Apps Script.
3. Aktifkan **Setelan Proyek → Tampilkan file manifes "appsscript.json" di editor**, lalu salin isi `apps-script-license/appsscript.json` ke `appsscript.json` dan klik **Simpan**.
4. Muat ulang tab Spreadsheet `JurnalE Licenses`, lalu jalankan menu **JurnalE License → 1. Siapkan Sheet Licenses** (membuat 6 kolom header + kunci rahasia penandatangan token HMAC di **Script Properties** secara otomatis).
5. Klik **Terapkan (Deploy) → Penerapan baru (New deployment)** → pilih **Aplikasi web (Web app)**:
   - **Execute as**: **Me** (akun pemilik aplikasi)
   - **Who has access**: **Anyone**
6. Salin URL Web App yang berakhiran `/exec`, lalu pasang ke `LICENSE_API_URL` di `src/config.ts` (atau environment variable `VITE_LICENSE_API_URL`).

### 3. Membuat Kode Lisensi (`JRN-XXXX-XXXX-XXXX`) & Hash SHA-256
1. Di Spreadsheet **`JurnalE Licenses`**, klik menu **JurnalE License → 2. Buat Kode Lisensi Baru** (atau jalankan fungsi `buatKode1Tahun()` / `buatKodeSelamanya()` dari editor Apps Script).
2. Masukkan jumlah kode, masa berlaku dalam hari (misal `365` untuk 1 tahun, atau `0` untuk selamanya), dan catatan opsional.
3. Sistem otomatis menghasilkan kode berformat **`JRN-XXXX-XXXX-XXXX`** dan langsung menyimpan hash SHA-256-nya ke kolom `kode_hash` dengan `status = aktif`.
4. Catat kode asli yang tampil di dialog/log **Execution log** hanya saat pembuatan (kode asli tidak pernah disimpan di Spreadsheet).

### 4. Mencabut Lisensi & Memindahkan Email
- **Mencabut lisensi langsung dari Spreadsheet:** ubah kolom `status` pada baris terkait menjadi **`dicabut`** (atau gunakan menu **JurnalE License → 3. Cabut Lisensi**). Saat aplikasi melakukan cek berkala (maks. 1x/hari saat online), status otomatis kembali ke **Gratis** tanpa menghapus data guru.
- **Memindahkan ikatan email:** kosongkan isi sel pada kolom **`email_terikat`** di Spreadsheet (atau gunakan menu **JurnalE License → 4. Pindah / Kosongkan Email**). Pengguna baru kemudian dapat mengaktifkan kode yang sama pada email Google barunya.

### 5. Skenario Pengujian Wajib
1. **Kode valid & belum terikat:** Masukkan email guru + kode `JRN-...` di halaman **Aktivasi Pro** → paket berubah ke **Pro**, `email_terikat` & `tanggal_aktivasi` (serta `tanggal_berakhir` jika berdurasi) terisi di Spreadsheet.
2. **Email berbeda untuk kode yang sudah aktif:** Coba aktifkan kode yang sama memakai email lain → muncul pesan `"Kode lisensi tidak dapat digunakan."`.
3. **Kode salah / sudah dicabut (`status = dicabut`):** Aktivasi ditolak dengan pesan umum `"Kode lisensi tidak dapat digunakan."`; setelah 5 kali gagal dalam 1 jam untuk email yang sama, sistem meminta menunggu 1 jam.
4. **Masa aktif habis:** Isi `tanggal_berakhir` dengan tanggal lampau → saat aplikasi mengecek status, akun otomatis kembali ke **Paket Gratis** sementara data siswa/jurnal/nilai tetap utuh.
5. **Offline hingga 7 hari:** Putus internet setelah aktivasi Pro berhasil → fitur Pro tetap berjalan selama 7 hari masa tenggang sejak pengecekan berhasil terakhir.

---

## Keamanan & Privasi Wajib

- **Aktifkan Verifikasi 2 Langkah (2FA)** pada akun Google dan GitHub pengelola kode.
- Bagikan tautan resmi JurnalE hanya melalui saluran resmi agar guru terhindar dari halaman tiruan (*phishing*).
- Sertakan panduan bergambar persetujuan izin Google pertama kali kepada guru saat sosialisasi.
- Jangan membagikan file `Database JurnalE` di Google Drive ke orang lain, karena siapa pun yang memiliki akses file tersebut dapat membaca seluruh data siswa dan orang tua.
- Gunakan tombol **Keluar** saat memakai HP atau komputer bersama untuk membersihkan cache lokal dan antrean sinkronisasi perangkat.
- Manfaatkan fitur **Cadangan JSON** secara berkala serta **Riwayat Versi** (*File → Riwayat versi → Lihat riwayat versi*) di Google Sheets jika data tidak sengaja terhapus atau tertimpa.
- Untuk mencabut izin aplikasi kapan saja, kunjungi [https://myaccount.google.com/permissions](https://myaccount.google.com/permissions).

---

## Batasan yang Jujur

- **Waktu respons backend**: Google Apps Script membutuhkan sekitar **1–3 detik** per permintaan. Karena itu JurnalE selalu menampilkan data dari cache lokal lebih dulu lalu menyinkronkan di latar belakang.
- **Kuota harian Apps Script**: Google membatasi kuota harian panggilan Web App dan penulisan Spreadsheet. Aplikasi ini menggunakan pembacaan/penulisan batch (`getValues`/`setValues`) dan pengiriman antrean gabungan (`bulkSave`) agar hemat kuota.
- **Pengingat browser**: Notifikasi web memakai Notification API browser, sehingga **tidak selalu berbunyi saat aplikasi atau browser tertutup total** (tergantung pembatasan baterai/latar belakang HP).

---

## Pengembang

Dikembangkan oleh **RVN Studio**.
