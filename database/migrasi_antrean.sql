-- ============================================================
-- Migrasi: antrean verifikasi lebih cepat
--  - pengingat_dikirim : kapan pengingat antrean terakhir dikirim ke admin
--  - menunggu_sejak    : kapan akun mulai menunggu verifikasi admin (setelah OTP email)
-- Jalankan SEKALI pada database yang sudah ada.
-- ============================================================
ALTER TABLE `user`
  ADD COLUMN `pengingat_dikirim` DATETIME DEFAULT NULL,
  ADD COLUMN `menunggu_sejak` DATETIME DEFAULT NULL;
ALTER TABLE `laporan` ADD COLUMN `pengingat_dikirim` DATETIME DEFAULT NULL;
ALTER TABLE `klaim`   ADD COLUMN `pengingat_dikirim` DATETIME DEFAULT NULL;

-- Akun yang sudah menunggu: hitung dari waktu pendaftaran
UPDATE `user` SET `menunggu_sejak` = `created_at` WHERE `status_verifikasi` = 'menunggu' AND `role` <> 'admin';
