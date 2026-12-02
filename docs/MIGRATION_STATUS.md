# FindCampus — Status Migrasi PostgreSQL

Tanggal pemeriksaan: 2 Desember 2026  
Branch kerja: `migration/supabase-postgres`

## Prinsip yang wajib dipertahankan

- Branch `main` tidak diubah dan tidak di-merge.
- Database MySQL lama tidak dihapus, dimodifikasi, atau dijadikan target migrasi balik.
- Tidak membaca, menyalin, atau mengunggah file `.env` apa pun.
- Perubahan runtime PostgreSQL tetap terisolasi dari server MySQL lama.
- Jangan mengalihkan trafik produksi sampai seluruh gate di bawah lulus.

## Sudah tersedia

- Proyek Supabase aktif di region Singapore.
- Sembilan tabel aplikasi PostgreSQL sudah dibuat dan diisi dari dump MySQL; foreign-key orphan checks sebelumnya bernilai nol.
- RLS aktif pada seluruh sembilan tabel aplikasi.
- Bucket Storage publik dan privat sudah dibuat; bucket privat dipakai untuk kartu identitas dan bukti klaim.
- Repositori, controller, middleware, Socket.IO, cron, dan server PostgreSQL terpisah telah disiapkan.
- Audit startup menemukan Socket.IO belum otomatis dihubungkan pada jalur startup normal; sudah diperbaiki dengan mekanisme `attachSocket` yang dipanggil server setelah instance Socket.IO dibuat. Tes memastikan handler realtime terpasang satu kali.
- Audit alur chat juga menemukan gambar yang dikirim lewat Socket.IO masih berupa object key, sedangkan frontend membutuhkan URL publik Storage. Event realtime sekarang mengubah key menjadi URL dari bucket publik sebelum dikirim; tes mencakup payload gambar.
- Audit upload menemukan file foto laporan dan bukti klaim yang sudah terunggah ke Storage bisa tertinggal sebagai orphan jika validasi form gagal sebelum transaksi. Controller sekarang menghapus objek baru tersebut pada jalur validasi gagal; tes regresi mencakup kedua alur.
- GitHub Actions #195 berhasil setelah tes pembersihan upload orphan: https://github.com/tegarprasetya-byte/FindCampus/actions/runs/46885293683
- Audit unggah foto profil dan latar menemukan potensi file orphan ketika data pengguna tidak ditemukan atau update tidak menghasilkan baris. Controller kini menghapus objek upload baru pada jalur tersebut; tes regresi mencakup kedua endpoint.
- Cron PostgreSQL kini memakai zona waktu `Asia/Jakarta` secara eksplisit agar pengarsipan harian berjalan pukul 00.00 WIB, tidak bergantung pada zona waktu host Render. Tes memverifikasi kedua jadwal cron.
- GitHub Actions #199 berhasil untuk cleanup upload profil/latar: https://github.com/tegarprasetya-byte/FindCampus/actions/runs/46885797946
- GitHub Actions #201 berhasil untuk jadwal cron WIB: https://github.com/tegarprasetya-byte/FindCampus/actions/runs/46886002515
- GitHub Actions #190 berhasil setelah tes integrasi Socket.IO dan gambar chat: https://github.com/tegarprasetya-byte/FindCampus/actions/runs/46884498342
- Frontend memiliki konfigurasi origin API untuk backend Render; konfigurasi tetap kosong sampai URL Render tersedia.
- Skrip migrasi media memiliki mode dry-run sebagai default, mode `--apply`, penanganan rollback, dan tidak menghapus referensi media yang file sumbernya tidak ditemukan.
- Skrip `scripts/check-postgres-readiness.js` memeriksa konfigurasi environment tanpa menampilkan nilainya, tabel, RLS, bucket, serta visibilitas bucket melalui query read-only.
- GitHub Actions terbaru #179 berhasil. Workflow #176–#179 juga berstatus success.

## Masih tertahan / belum boleh dianggap selesai

1. **Render API belum dibuat.** Percobaan pembuatan layanan `findcampus-api` di workspace Render ditolak dengan HTTP 402; workspace meminta informasi pembayaran. Tidak ada layanan atau deployment yang dibuat.
2. **Media belum diunggah.** Bucket Storage masih belum berisi objek dari arsip. Jangan jalankan `--apply` sebelum memeriksa dry-run dan memastikan semua file sumber tersedia.
3. **Kartu identitas user ID 3 hilang dari arsip yang diperiksa.** Referensi database tidak dihapus atau diubah. File harus ditemukan dari sumber yang sah sebelum migrasi media dianggap lengkap.
4. **URL frontend ke Render belum diisi.** Isi `frontend/js/config.js` hanya setelah URL layanan tersedia.
5. **Environment production belum dikonfigurasi.** Backend memerlukan `SUPABASE_DB_URL` atau `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET` minimal 32 karakter, `FRONTEND_URLS`, `SMTP_USER`, `SMTP_PASS`, dan `NODE_ENV=production`. Jangan masukkan nilai rahasia ke repository atau frontend.
6. **End-to-end test terhadap deployment Render belum dilakukan.** Unit tests yang lulus bukan bukti bahwa seluruh fitur sudah berjalan pada deployment.
7. **Perlu audit keamanan final** terhadap akses Storage privat, CORS, autentikasi, izin database, dan semua endpoint sebelum produksi. Perbaikan Socket.IO, URL gambar realtime, dan cleanup Storage tetap memerlukan pengujian end-to-end setelah API tersedia.

## Urutan pekerjaan berikutnya

1. Selesaikan prasyarat Render billing dan buat layanan dari branch migrasi dengan auto-deploy dinonaktifkan.
2. Siapkan environment secrets secara langsung di dashboard Render; jangan membaca atau mengirim file `.env`.
3. Jalankan `npm ci`, `npm test`, dan `node scripts/check-postgres-readiness.js` setelah environment tersedia.
4. Pulihkan kartu identitas user ID 3; lalu ekstrak arsip media dan jalankan dry-run skrip migrasi.
5. Periksa hasil dry-run; baru jalankan `--apply` setelah semua file yang direferensikan ditemukan dan bucket privat/publik tervalidasi.
6. Isi origin frontend, lakukan smoke test API, autentikasi, upload, klaim, chat realtime, notifikasi, cron, dan seluruh alur admin.
7. Minta persetujuan eksplisit sebelum merge ke `main` atau mengalihkan trafik produksi.

## Menjalankan pemeriksaan read-only

```bash
npm ci
npm test
node scripts/check-postgres-readiness.js
```

Skrip readiness tidak memuat dotenv dan tidak membuka file `.env`. Ia tidak mengubah database maupun objek Storage. Hasilnya hanya pemeriksaan konfigurasi dan struktur, bukan persetujuan deployment.

## Catatan rollback

Database MySQL lama dipertahankan sebagai sumber rollback. Jangan menghapus atau memodifikasi database tersebut selama migrasi dan masa validasi.
