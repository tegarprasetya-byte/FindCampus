-- Migrasi konfirmasi serah terima barang (tanpa menghapus data).
-- Jalankan di database `findcampus` yang SUDAH ada.
USE `findcampus`;

ALTER TABLE `laporan`
  MODIFY COLUMN `status` ENUM('menunggu_verifikasi', 'dipublikasikan', 'proses_klaim', 'siap_diambil', 'dikembalikan', 'ditolak', 'diarsipkan') NOT NULL DEFAULT 'menunggu_verifikasi',
  ADD COLUMN `konfirmasi_penemu` TINYINT(1) NOT NULL DEFAULT 0 AFTER `alasan_tolak`,
  ADD COLUMN `konfirmasi_pemilik` TINYINT(1) NOT NULL DEFAULT 0 AFTER `konfirmasi_penemu`;

-- Laporan yang sudah berstatus 'dikembalikan' dianggap serah terimanya selesai
UPDATE `laporan` SET `konfirmasi_penemu` = 1, `konfirmasi_pemilik` = 1 WHERE `status` = 'dikembalikan';

-- Perbarui view dashboard: laporan 'siap_diambil' dihitung sebagai laporan aktif
CREATE OR REPLACE VIEW `v_dashboard` AS
SELECT
  (SELECT COUNT(*) FROM `laporan` WHERE `jenis_laporan` = 'Hilang') AS total_hilang,
  (SELECT COUNT(*) FROM `laporan` WHERE `jenis_laporan` = 'Ditemukan') AS total_temuan,
  (SELECT COUNT(*) FROM `laporan`) AS total_laporan,
  (SELECT COUNT(*) FROM `klaim`) AS total_klaim,
  (SELECT COUNT(*) FROM `klaim` WHERE `status_klaim` = 'menunggu') AS total_klaim_menunggu,
  (SELECT COUNT(*) FROM `laporan` WHERE `status` = 'dikembalikan') AS total_dikembalikan,
  (SELECT COUNT(*) FROM `laporan` WHERE `status` IN ('dipublikasikan', 'proses_klaim', 'siap_diambil')) AS total_laporan_aktif,
  (SELECT COUNT(*) FROM `laporan` WHERE `status` = 'diarsipkan') AS total_diarsipkan,
  (SELECT COUNT(*) FROM `laporan` WHERE `status` = 'menunggu_verifikasi') AS total_menunggu_verifikasi,
  (SELECT COUNT(*) FROM `user` WHERE `role` <> 'admin') AS total_pengguna,
  (SELECT COUNT(*) FROM `laporan_abuse` WHERE `status` = 'baru') AS total_abuse_baru;
