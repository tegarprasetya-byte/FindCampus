# Rencana Konversi Auth dan Profil ke PostgreSQL

Dokumen ini menjadi spesifikasi sebelum mengubah controller aktif. Controller MySQL yang sekarang tetap dipertahankan sampai modul PostgreSQL siap diuji.

## Batasan implementasi

- Tabel PostgreSQL bernama `public.users`, bukan `user`.
- Parameter PostgreSQL memakai `$1`, `$2`, dan seterusnya.
- Driver `pg` mengembalikan `{ rows, rowCount }`, bukan tuple mysql2 `[rows]`.
- Kolom boolean harus menerima `TRUE/FALSE`, bukan angka `1/0`.
- Insert yang membutuhkan ID harus memakai `RETURNING id_user`.
- Semua transaksi harus memakai satu client hasil `pool.connect()` dari awal sampai `COMMIT/ROLLBACK`, lalu `client.release()`.
- Jangan mengaktifkan modul ini sebelum dependency `pg`, lockfile, konfigurasi pool, dan tes tersedia.

## Konversi authController

| Alur saat ini | Penyesuaian PostgreSQL |
|---|---|
| Cari akun berdasarkan email | `SELECT ... FROM public.users WHERE email = $1` |
| Upgrade password lama | `UPDATE public.users SET password = $1 WHERE id_user = $2` |
| Simpan OTP dan waktu kedaluwarsa | Gunakan `CURRENT_TIMESTAMP + ($n * INTERVAL '1 minute')`; jangan interpolasi input pengguna |
| Cooldown OTP | Gunakan `EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - otp_dikirim))` |
| Cek OTP kedaluwarsa | Ambil ekspresi boolean PostgreSQL, lalu bandingkan dengan `true` |
| Buat user baru | `INSERT ... RETURNING id_user` |
| Tandai email terverifikasi | Set kolom boolean ke `TRUE` |
| Reset password satu kali | Update bersyarat pada `id_user` dan `otp_hash`; pastikan `rowCount === 1` |
| Login dan profil | Ambil `result.rows`; cek `rows.length` |
| Cookie/JWT | Pertahankan payload, masa berlaku, validasi JWT_SECRET, dan atribut cookie lintas domain |

### Persyaratan keamanan OTP

1. OTP tetap berupa hash SHA-256 yang diikat ke email dan secret server.
2. Perbandingan hash menggunakan `crypto.timingSafeEqual` setelah memastikan panjang buffer sama.
3. OTP berlaku 10 menit, cooldown kirim ulang 60 detik, maksimal 5 percobaan.
4. OTP reset harus sekali pakai. Lakukan update password dan penghapusan OTP secara atomik dengan syarat hash OTP lama masih cocok.
5. Respons lupa password tetap generik agar tidak membocorkan keberadaan email.
6. Kegagalan pengiriman email tidak boleh mengubah akun menjadi seolah-olah sudah diverifikasi.
7. Pertahankan upgrade hash password lama ke bcrypt, tetapi jangan pernah mencatat password atau OTP ke log.

## Konversi profilController

- Ganti semua referensi `user` menjadi `public.users`.
- Ganti placeholder dan mysql2 destructuring sesuai kontrak `pg`.
- Ganti `SUM(boolean-expression)` menjadi `COUNT(*) FILTER (WHERE kondisi)` atau `SUM(CASE WHEN ... THEN 1 ELSE 0 END)`.
- Pastikan hasil agregasi tetap dinormalisasi menjadi Number sebelum dikirim ke frontend.
- Pertahankan batasan profil publik: jangan mengembalikan email, nomor HP, dokumen identitas, atau data privat.
- Foto profil dan latar tidak boleh bergantung pada disk lokal Render. Pindahkan objek ke storage persisten; hapus objek lama hanya setelah update database berhasil.
- Dokumen identitas tetap privat dan tidak boleh menggunakan bucket publik.

## Test cases wajib sebelum aktivasi

### Auth
- Pendaftaran baru berhasil menyimpan user dan mengembalikan OTP flow.
- Email terverifikasi tidak dapat didaftarkan ulang.
- Pendaftaran belum terverifikasi dapat diperbarui sesuai perilaku lama.
- OTP valid berhasil; OTP salah menambah percobaan.
- OTP kedaluwarsa ditolak.
- Percobaan keenam ditolak.
- Kirim ulang sebelum cooldown ditolak dengan sisa waktu yang benar.
- OTP reset tidak dapat digunakan dua kali, termasuk dua request bersamaan.
- Lupa password memberi respons generik untuk email ada maupun tidak ada.
- Login menolak password salah, akun nonaktif, email belum terverifikasi, dan akun menunggu verifikasi admin.
- Admin tetap dapat login sesuai aturan lama.
- Password plaintext lama (bila masih ada) di-upgrade ke bcrypt tanpa mengubah hasil autentikasi.
- Cookie lintas domain dan logout diuji di HTTPS.

### Profil
- Profil sendiri dan profil publik mengembalikan field yang benar.
- Profil publik tidak membocorkan email/no HP/dokumen identitas.
- Statistik hilang/temuan/selesai sama dengan hasil MySQL untuk fixture yang sama.
- Nomor HP valid, invalid, dan kosong diuji.
- Upload, penggantian, dan reset foto/latar diuji pada object storage persisten.
- Kegagalan update DB tidak menghapus file lama.

## Gerbang rilis

Auth dan profil belum dinyatakan selesai sampai:
- Driver PostgreSQL dan lockfile terpasang konsisten.
- Test otomatis berjalan terhadap database PostgreSQL terisolasi.
- Semua route auth/profile diuji melalui HTTP.
- Tidak ada akses langsung frontend ke service-role key atau password database.
- Modul MySQL tetap menjadi jalur aktif sampai semua modul lain selesai dikonversi.

## Implementasi repository PostgreSQL (2 Desember 2026)

Repository query terpisah sudah ditambahkan, tetapi belum dipakai oleh controller aktif:

- `backend/repositories/postgresAuthRepository.js`
  - Pencarian akun melalui `public.users` dan placeholder PostgreSQL.
  - Pendaftaran akun dengan `RETURNING id_user`.
  - Update pendaftaran hanya untuk akun belum terverifikasi dan bukan admin.
  - Penerbitan OTP dengan masa berlaku terparameterisasi.
  - Penghitungan cooldown menggunakan `EXTRACT(EPOCH ...)`.
  - Penambahan percobaan OTP dibatasi secara kondisional.
  - Konsumsi OTP verifikasi dan reset password dilakukan melalui satu conditional UPDATE sehingga OTP tidak dapat dipakai ulang setelah berhasil.
- `backend/repositories/postgresProfileRepository.js`
  - Query profil sendiri dan profil publik terpisah.
  - Query profil publik tidak memilih email atau nomor HP.
  - Statistik menggunakan `COUNT(*) FILTER (WHERE ...)`.
  - Daftar aktivitas, riwayat, dan update profil menggunakan parameter PostgreSQL.

Unit tests untuk repository auth dan profil ditambahkan. Tes ini memakai mock pool/client sehingga memeriksa kontrak query dan parameter; tes tersebut belum menggantikan integrasi nyata terhadap PostgreSQL.

### Batas aktivasi yang masih berlaku

- Controller aktif masih memakai modul MySQL.
- `pg` belum ditambahkan ke dependency karena lockfile belum dibuat ulang dan diverifikasi.
- Upload identitas/foto masih memerlukan migrasi storage.
- Belum ada pengujian HTTP end-to-end untuk auth dan profil.
- Repository PostgreSQL baru tidak boleh dianggap siap produksi sampai tes integrasi PostgreSQL dan seluruh route berhasil.
