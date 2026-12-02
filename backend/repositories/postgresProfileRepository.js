// PostgreSQL-only profile data access. Does not handle local files or activate the new DB path.
async function getOwnProfile(pool, idUser) {
  const result = await pool.query(
    `SELECT id_user, nama, email, role AS tipe, no_hp, foto_profil,
            latar_profil, status_verifikasi, created_at
       FROM public.users
      WHERE id_user = $1`,
    [idUser]
  );
  return result.rows[0] || null;
}

async function getPublicProfile(pool, idUser) {
  const result = await pool.query(
    `SELECT id_user, nama, role AS tipe, foto_profil, latar_profil,
            status_verifikasi, status_akun, created_at
       FROM public.users
      WHERE id_user = $1
        AND status_akun = 'aktif'
        AND (role = 'admin' OR status_verifikasi = 'terverifikasi')`,
    [idUser]
  );
  return result.rows[0] || null;
}

async function getStatistics(pool, idUser) {
  const result = await pool.query(
    `SELECT
       COUNT(*) FILTER (WHERE jenis_laporan = 'Hilang')::integer AS hilang,
       COUNT(*) FILTER (WHERE jenis_laporan = 'Ditemukan')::integer AS temuan,
       COUNT(*) FILTER (WHERE status = 'dikembalikan')::integer AS selesai
     FROM public.laporan
     WHERE id_user = $1
       AND status NOT IN ('ditolak', 'menunggu_verifikasi')`,
    [idUser]
  );
  const row = result.rows[0] || {};
  return {
    hilang: Number(row.hilang || 0),
    temuan: Number(row.temuan || 0),
    selesai: Number(row.selesai || 0)
  };
}

async function getActiveHandoffs(pool, idUser) {
  const result = await pool.query(
    `SELECT l.id_laporan, l.nama_barang, l.jenis_laporan AS jenis, l.status, l.foto
       FROM public.laporan l
      WHERE (l.id_user = $1 AND l.status IN ('proses_klaim', 'siap_diambil'))
         OR (l.status = 'siap_diambil' AND l.id_laporan IN
             (SELECT k.id_laporan FROM public.klaim k
               WHERE k.id_user = $1 AND k.status_klaim = 'diterima'))
      ORDER BY l.id_laporan DESC
      LIMIT 5`,
    [idUser]
  );
  return result.rows;
}

async function getPublicActiveReports(pool, idUser, limit = 5) {
  const safeLimit = Math.min(20, Math.max(1, Number.parseInt(limit, 10) || 5));
  const result = await pool.query(
    `SELECT id_laporan, nama_barang, jenis_laporan AS jenis, status, foto, tanggal_laporan
       FROM public.laporan
      WHERE id_user = $1 AND status IN ('dipublikasikan', 'proses_klaim')
      ORDER BY id_laporan DESC
      LIMIT $2`,
    [idUser, safeLimit]
  );
  return result.rows;
}

async function getRecentReports(pool, idUser, limit = 5) {
  const safeLimit = Math.min(20, Math.max(1, Number.parseInt(limit, 10) || 5));
  const result = await pool.query(
    `SELECT id_laporan, nama_barang, jenis_laporan AS jenis, status, foto, tanggal_laporan
       FROM public.laporan
      WHERE id_user = $1
      ORDER BY id_laporan DESC
      LIMIT $2`,
    [idUser, safeLimit]
  );
  return result.rows;
}

async function updatePhone(pool, idUser, phone) {
  const result = await pool.query(
    'UPDATE public.users SET no_hp = $1 WHERE id_user = $2 RETURNING no_hp',
    [phone, idUser]
  );
  return result.rows[0] || null;
}

async function updateProfilePhoto(pool, idUser, objectKey) {
  const result = await pool.query(
    'UPDATE public.users SET foto_profil = $1 WHERE id_user = $2 RETURNING foto_profil',
    [objectKey, idUser]
  );
  return result.rows[0] || null;
}

async function updateProfileBackground(pool, idUser, value) {
  const result = await pool.query(
    'UPDATE public.users SET latar_profil = $1 WHERE id_user = $2 RETURNING latar_profil',
    [value, idUser]
  );
  return result.rows[0] || null;
}

module.exports = {
  getOwnProfile,
  getPublicProfile,
  getStatistics,
  getActiveHandoffs,
  getRecentReports,
  getPublicActiveReports,
  updatePhone,
  updateProfilePhoto,
  updateProfileBackground
};
