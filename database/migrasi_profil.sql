-- ============================================================
-- Migrasi: halaman profil (foto profil & latar profil)
-- Jalankan SEKALI pada database yang sudah ada (database findcampus).
-- Isi kolom:
--   foto_profil  = nama file di folder uploads/profil (NULL = inisial nama)
--   latar_profil = 'preset:<nama>' atau 'file:<nama file>' (NULL = ilustrasi kampus bawaan)
-- ============================================================
ALTER TABLE `user`
  ADD COLUMN `foto_profil` VARCHAR(255) DEFAULT NULL AFTER `kartu_identitas`,
  ADD COLUMN `latar_profil` VARCHAR(255) DEFAULT NULL AFTER `foto_profil`;
