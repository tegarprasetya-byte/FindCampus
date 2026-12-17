# FindCampus — Lost & Found Universitas Lampung (MySQL + Ngrok)

Web Lost & Found kampus: lapor barang hilang/temuan, verifikasi Admin, klaim kepemilikan, chat real-time, notifikasi, arsip otomatis 3 bulan.

**Stack:** HTML/CSS/JS, Node.js + Express, MySQL (`mysql2`), Socket.IO, JWT + bcrypt, Multer, node-cron.

## Cara menjalankan (Laragon)
1. Start **MySQL** di Laragon.
2. `npm ci`
3. Salin `.env.example` menjadi `.env` lalu isi pengaturan (lihat bagian OTP di bawah).
4. Jika database baru, jalankan `npm run setup`. Script menolak database yang sudah berisi tabel. Jika database lama sudah tersedia, gunakan database tersebut. Jangan import ulang `database/findcampus.sql` karena file SQL mentah menghapus database `findcampus`.
5. `npm start` lalu buka http://localhost:3000

## Akses publik lewat ngrok (Windows / Laragon)

1. Start MySQL di Laragon. Apache tidak diperlukan.
2. Siapkan dependensi dengan `npm ci` dan salin `.env.example` ke `.env` jika belum ada. Atur DB_HOST=localhost, DB_PORT=3306, DB_NAME=findcampus, DB_SSL=false dan kredensial MySQL sesuai Laragon. Gunakan database lama bila tersedia; cadangkan data dan folder uploads/private terlebih dahulu.
3. Untuk database baru saja, jalankan `npm run setup`.
4. Buat JWT secret baru dengan `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` dan masukkan hasilnya ke JWT_SECRET di .env. Ini mengakhiri sesi lama. Jangan membagikan file .env.
5. Jika masih memakai password admin bawaan, jalankan `npm run admin:password` sekali dan simpan password acak yang muncul secara pribadi. Script ini mengganti password admin di database lokal; jangan jalankan jika password sudah aman.
6. Isi SMTP_USER, SMTP_PASS, EMAIL_FROM di .env agar OTP berfungsi. Jangan gunakan MAIL_MODE=json untuk akses publik.
7. Terminal pertama: `npm run start:ngrok`.
8. Instal ngrok dari https://ngrok.com/download dan konfigurasi authtoken akun melalui `ngrok config add-authtoken TOKEN_ANDA` sekali di PC sendiri. Terminal kedua: `ngrok http 3000` (sesuaikan PORT di .env).
9. Buka URL HTTPS Forwarding yang ditampilkan ngrok. Gunakan URL itu untuk seluruh frontend, API, upload, dan Socket.IO. Tidak perlu memasukkan domain ngrok ke kode frontend.

Server dan ngrok harus terus berjalan. Database MySQL tidak perlu diekspos. Mode ngrok mendengarkan di 127.0.0.1, menggunakan cookie Secure (akses dari URL HTTPS ngrok), dan menolak origin asing. Untuk akses localhost biasa, gunakan `npm start` setelah menghentikan server ngrok. Untuk demo, gunakan data fiktif; jangan expose data identitas mahasiswa asli tanpa izin. Tutup tunnel setelah demo. Folder uploads dan private tetap lokal, bukan di GitHub. Mode ini tidak menggantikan audit keamanan produksi.

## Kode OTP email kampus
Pendaftaran memakai kode OTP 6 digit yang dikirim ke email kampus (`@students.unila.ac.id` untuk mahasiswa, `@staff.unila.ac.id` untuk dosen/tendik), sehingga satu email kampus = satu pemilik akun.
- Kode berlaku 10 menit, maksimal 5 kali salah, kirim ulang setiap 60 detik.
- Pengirim memakai SMTP. Contoh Gmail: aktifkan *Verifikasi 2 Langkah* di akun Google, buat **App Password**, lalu isi di `.env`:
  ```
  SMTP_HOST=smtp.gmail.com
  SMTP_PORT=587
  SMTP_USER=emailkamu@gmail.com
  SMTP_PASS=app_password_16_huruf
  EMAIL_FROM="FindIT Campus" <emailkamu@gmail.com>
  ```
- Bila `SMTP_USER`/`SMTP_PASS` dikosongkan, kode OTP **dicetak di terminal server** (mode pengembangan) sehingga bisa dites tanpa email.

## Akun dummy mahasiswa

| Akun | Email | Password |
| --- | --- | --- |
| Demo Mahasiswa 1 | demo1@findcampus.example | FC-Demo1!26 |
| Demo Mahasiswa 2 | demo2@findcampus.example | FC-Demo2!26 |

Akun fiktif ini otomatis tersedia pada database baru setelah `npm run setup` atau impor SQL pada database baru. Untuk database lama, jalankan `npm run demo:accounts` (tidak menimpa akun yang sudah ada). Keduanya aktif dan terverifikasi; gunakan menu Masuk biasa. Tidak dapat menerima email/OTP. Jangan gunakan data asli saat demo publik; nonaktifkan akun demo sesudah pengujian.

## Akun admin bawaan (database baru)

| Keterangan | Nilai |
| --- | --- |
| Email | `admin@unila.ac.id` |
| Password awal | `AdminFindCampus2026!` |
| Role | Admin |

**Hanya untuk pengujian lokal pada database baru:** password di atas berasal dari seed `database/findcampus.sql`. Jika password admin pernah diubah, gunakan password baru; seed ini tidak mereset password database lama.

**Wajib ganti password bawaan sebelum membuka aplikasi lewat ngrok atau akses publik.** Jalankan `npm run admin:password` pada mesin lokal, lalu simpan password acak yang muncul secara pribadi. Jangan memakai password bawaan untuk akun atau data nyata.

## Alur login
- **MASUK** (halaman utama): cukup Email + Password.
- **Daftar Akun** (popup): pilih peran, isi Nama Lengkap, Email kampus, Password (min. 6 karakter), unggah foto kartu identitas, lalu masukkan **kode OTP** yang dikirim ke email. Setelah mendaftar akun **belum bisa dipakai masuk** sampai Admin memverifikasi kartu identitas di menu *Kelola Pengguna* (Verifikasi kartu). Akun yang ditolak juga tidak bisa masuk.
- **Masuk sebagai Admin** (popup): khusus akun Admin. Gunakan `admin@unila.ac.id` dengan password admin yang sudah dibuat secara lokal.
- Kartu identitas & bukti klaim disimpan di folder `private/` (tidak bisa diakses publik, hanya lewat Admin).

## Alur sistem
Laporan hilang langsung tampil di Beranda; laporan temuan menunggu verifikasi Admin. Pemilik laporan hilang aktif dapat membuka Laporan Saya → Edit Laporan, mengubah nama, kategori, lokasi, detail lokasi, waktu WIB dan deskripsi. Foto dan status publikasi tetap. Laporan temuan yang sudah tayang, laporan selesai/diarsipkan dan milik orang lain tidak dapat diedit. Pemilik laporan hilang dapat memilih Sudah Ditemukan. Untuk barang temuan: pengguna lain mengajukan klaim + bukti → Admin memeriksa → konfirmasi serah terima kedua pihak → status *dikembalikan*. Notifikasi (ikon lonceng) dikirim di tiap langkah. Chat real-time dengan pelapor dari halaman detail.

## Gambar hero (opsional)
Hero beranda memakai ilustrasi kampus bawaan. Untuk memakai foto sendiri (misalnya foto kampus Unila), simpan file dengan nama `hero.jpg` (atau `hero.png` / `hero.webp`) di folder `frontend/img/`. Foto otomatis menggantikan ilustrasi dan memudar halus ke sisi kiri.

## Pengujian
Jalankan `npm test` untuk pengujian logika edit laporan dan integrasi frontend secara simulasi. Uji juga login, unggah foto, pencarian, klaim, chat dan serah terima melalui Laragon + ngrok pada mesin lokal. Branch ini menggunakan MySQL, bukan Supabase, dan tidak membutuhkan Cloudflare.
