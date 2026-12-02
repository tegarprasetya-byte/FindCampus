# FindCampus — Status Migrasi PostgreSQL

Branch kerja: `migration/supabase-postgres`

## Perubahan yang sudah diterapkan

- JWT tidak lagi memiliki fallback secret bawaan. Backend mensyaratkan `JWT_SECRET` dengan panjang minimal 32 karakter.
- Cookie autentikasi menggunakan `HttpOnly`; pada production menggunakan `Secure` dan `SameSite=None` agar dapat digunakan lintas subdomain/domain.
- CORS untuk HTTP API dan Socket.IO dibatasi ke daftar origin yang dikonfigurasi.
- Ditambahkan endpoint pemeriksaan kesehatan `GET /healthz`.

## Environment backend yang perlu disiapkan saat deployment

Jangan pernah menaruh nilai rahasia di frontend atau repository.

- `NODE_ENV=production`
- `PORT` (disediakan otomatis oleh Render)
- `JWT_SECRET` (acak, rahasia, minimal 32 karakter; gunakan nilai baru, jangan gunakan secret lama)
- `FRONTEND_URLS` (daftar origin frontend dipisahkan koma, misalnya domain Cloudflare Pages dan domain custom jika ada)
- Kredensial koneksi PostgreSQL Supabase akan ditentukan setelah modul database Node.js dimigrasikan ke `pg`.
- Variabel SMTP diperlukan untuk pengiriman OTP; nama variabelnya harus disesuaikan dengan implementasi mailer yang ada setelah audit.

## Belum selesai — jangan deploy dahulu

- Kode database masih menggunakan `mysql2` dan sintaks SQL MySQL.
- Belum seluruh query, transaksi, penamaan tabel `user` → `users`, dan fungsi SQL dikonversi ke PostgreSQL.
- Frontend masih menggunakan URL API relatif `/api`; perlu konfigurasi alamat backend Render.
- Upload masih menggunakan filesystem lokal; perlu migrasi ke Supabase Storage dengan bucket privat untuk kartu identitas dan bukti klaim.
- Belum dilakukan pengujian integrasi end-to-end.

## Prinsip migrasi

- Branch `main` dan database MySQL lama tidak diubah.
- Jangan menaruh `.env`, token, password, service-role key, atau data pribadi ke commit.
- Pertahankan tampilan dan perilaku fitur selama perubahan teknis.
