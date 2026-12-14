# FindCampus — Lost & Found Universitas Lampung

Website pelaporan, pencarian, klaim, dan pengembalian barang hilang/temuan di lingkungan kampus.

## Website demo (Cloudflare + Supabase)

- Frontend: https://findcampus-migration-preview.pages.dev
- Backend: Cloudflare Worker staging (`findcampus-api-staging`)
- Database: Supabase PostgreSQL
- Branch: `migration/supabase-postgres`

## Akun dummy

| Akun | Email | Password | Peran |
| --- | --- | --- | --- |
| Demo Mahasiswa 1 | demo1@findcampus.example | FC-Demo1!26 | Mahasiswa |
| Demo Mahasiswa 2 | demo2@findcampus.example | FC-Demo2!26 | Mahasiswa |

Kedua akun sudah aktif dan terverifikasi pada database demo, dibuat khusus untuk presentasi dan pengujian. Gunakan menu Masuk biasa. Alamat email bersifat fiktif, sehingga tidak dapat menerima OTP atau reset password. Kredensial ini sengaja dibagikan untuk demo; jangan gunakan untuk data pribadi atau produksi. Jangan mengubah kata sandi akun bersama. Nonaktifkan akun demo setelah tidak diperlukan. Akun Admin tidak dipublikasikan.

## Fitur utama

- Registrasi email kampus, OTP dan verifikasi identitas Admin.
- Pembuatan laporan hilang (publikasi otomatis) dan temuan (verifikasi Admin).
- Pencarian, filter kategori/lokasi/jenis, detail, saran kecocokan, serta riwayat laporan.
- Edit laporan barang hilang milik sendiri yang masih dipublikasikan: nama, kategori, lokasi, detail lokasi, waktu kejadian, deskripsi. Foto dan status publikasi tidak berubah. Laporan selesai, diarsipkan, milik pengguna lain, dan barang temuan yang sudah dipublikasikan tidak dapat diedit.
- Tombol Sudah Ditemukan untuk menyelesaikan laporan hilang; klaim barang temuan dan konfirmasi serah terima.
- Chat, notifikasi, profil, pelaporan penyalahgunaan dan panel Admin.

## Arsitektur

Frontend HTML/CSS/JavaScript di Cloudflare Pages; API Worker menggunakan Supabase Data API (PostgREST), JWT dan bcrypt. Media baru menggunakan Supabase Storage. Chat Worker menggunakan polling REST, bukan Socket.IO. Database tetap menggunakan sembilan tabel aplikasi tanpa perubahan skema untuk fitur edit.

## Pengembangan dan pengujian

```bash
npm --prefix worker install
npm --prefix worker test
```

Pengujian Worker mencakup alur laporan dan pembatasan edit dengan simulasi database, serta pemeriksaan antarmuka dan landing page. Pengujian simulasi tidak menggantikan pengujian end-to-end pada website live. Frontend menggunakan `frontend/index.html` dan `frontend/landing.html`; dekorasi spark telah dihapus dari keduanya.

## Deployment

Pages terhubung dengan branch migrasi. Untuk API, dari direktori `worker`, gunakan `npm run deploy:staging` setelah konfigurasi Wrangler dan secrets tersedia. Simpan JWT_SECRET, SUPABASE_SERVICE_ROLE_KEY, serta konfigurasi email pada secrets/environment Cloudflare; jangan commit kredensial produksi. Lihat [dokumentasi Worker](worker/README.md).

## Versi lokal (referensi)

Implementasi Express dan MySQL lama dipertahankan sebagai referensi. Gunakan konfigurasi sesuai versi lokal yang dipilih; jangan menjalankan setup atau impor SQL lama pada database Supabase. Cadangkan database sebelum menjalankan skrip setup. Jangan merge branch migrasi ke main tanpa validasi.
