-- FindCampus: read-only verification for the imported PostgreSQL dataset.
-- Safe to run in Supabase SQL Editor. This script does not modify data.

-- 1) Row counts for the nine migrated tables.
SELECT 'users' AS tabel, COUNT(*) AS jumlah FROM public.users
UNION ALL SELECT 'kategori', COUNT(*) FROM public.kategori
UNION ALL SELECT 'lokasi', COUNT(*) FROM public.lokasi
UNION ALL SELECT 'laporan', COUNT(*) FROM public.laporan
UNION ALL SELECT 'verifikasi', COUNT(*) FROM public.verifikasi
UNION ALL SELECT 'klaim', COUNT(*) FROM public.klaim
UNION ALL SELECT 'notifikasi', COUNT(*) FROM public.notifikasi
UNION ALL SELECT 'chat', COUNT(*) FROM public.chat
UNION ALL SELECT 'laporan_abuse', COUNT(*) FROM public.laporan_abuse
ORDER BY tabel;

-- 2) Foreign-key orphan checks. Every result should be zero.
SELECT 'laporan -> users' AS pemeriksaan, COUNT(*) AS yatim
FROM public.laporan l LEFT JOIN public.users u ON u.id_user = l.id_user
WHERE u.id_user IS NULL
UNION ALL
SELECT 'laporan -> kategori', COUNT(*)
FROM public.laporan l LEFT JOIN public.kategori k ON k.id_kategori = l.id_kategori
WHERE k.id_kategori IS NULL
UNION ALL
SELECT 'laporan -> lokasi', COUNT(*)
FROM public.laporan l LEFT JOIN public.lokasi lo ON lo.id_lokasi = l.id_lokasi
WHERE lo.id_lokasi IS NULL
UNION ALL
SELECT 'verifikasi -> laporan', COUNT(*)
FROM public.verifikasi v LEFT JOIN public.laporan l ON l.id_laporan = v.id_laporan
WHERE l.id_laporan IS NULL
UNION ALL
SELECT 'klaim -> laporan', COUNT(*)
FROM public.klaim k LEFT JOIN public.laporan l ON l.id_laporan = k.id_laporan
WHERE l.id_laporan IS NULL
UNION ALL
SELECT 'notifikasi -> users', COUNT(*)
FROM public.notifikasi n LEFT JOIN public.users u ON u.id_user = n.id_user
WHERE u.id_user IS NULL
UNION ALL
SELECT 'chat -> laporan', COUNT(*)
FROM public.chat c LEFT JOIN public.laporan l ON l.id_laporan = c.id_laporan
WHERE l.id_laporan IS NULL
UNION ALL
SELECT 'chat -> sender', COUNT(*)
FROM public.chat c LEFT JOIN public.users u ON u.id_user = c.id_pengirim
WHERE u.id_user IS NULL
UNION ALL
SELECT 'chat -> receiver', COUNT(*)
FROM public.chat c LEFT JOIN public.users u ON u.id_user = c.id_penerima
WHERE u.id_user IS NULL
UNION ALL
SELECT 'laporan_abuse -> reporter', COUNT(*)
FROM public.laporan_abuse a LEFT JOIN public.users u ON u.id_user = a.id_pelapor
WHERE u.id_user IS NULL
ORDER BY pemeriksaan;

-- 3) Identity sequence state (must be >= the current maximum ID).
SELECT 'users' AS tabel, pg_get_serial_sequence('public.users', 'id_user') AS sequence_name,
       (SELECT COALESCE(MAX(id_user), 0) FROM public.users) AS max_id
UNION ALL
SELECT 'laporan', pg_get_serial_sequence('public.laporan', 'id_laporan'),
       (SELECT COALESCE(MAX(id_laporan), 0) FROM public.laporan)
UNION ALL
SELECT 'chat', pg_get_serial_sequence('public.chat', 'id_chat'),
       (SELECT COALESCE(MAX(id_chat), 0) FROM public.chat)
UNION ALL
SELECT 'klaim', pg_get_serial_sequence('public.klaim', 'id_klaim'),
       (SELECT COALESCE(MAX(id_klaim), 0) FROM public.klaim);
