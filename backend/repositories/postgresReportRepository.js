const PUBLIC_STATUSES = ['dipublikasikan', 'proses_klaim'];

async function getPublicReports(pool, filters = {}) {
  const limit = Math.min(Math.max(Number.parseInt(filters.limit, 10) || 12, 1), 50);
  const page = Math.max(Number.parseInt(filters.page, 10) || 1, 1);
  const params = [PUBLIC_STATUSES];
  let sql = `
    SELECT l.id_laporan, l.id_user, l.nama_barang, l.jenis_laporan AS jenis,
           l.deskripsi, l.foto, l.waktu AS waktu_kejadian, l.status,
           l.tanggal_laporan AS created_at, k.id_kategori, k.nama_kategori,
           loc.id_lokasi, loc.nama_lokasi, u.nama AS nama_pelapor
    FROM public.laporan l
    JOIN public.kategori k ON l.id_kategori = k.id_kategori
    JOIN public.lokasi loc ON l.id_lokasi = loc.id_lokasi
    JOIN public.users u ON l.id_user = u.id_user
    WHERE l.status = ANY($1::text[])
  `;
  if (filters.keyword) {
    params.push(`%${String(filters.keyword).trim()}%`);
    sql += ` AND (l.nama_barang ILIKE $${params.length} OR l.deskripsi ILIKE $${params.length})`;
  }
  if (filters.id_kategori) {
    params.push(filters.id_kategori);
    sql += ` AND l.id_kategori = $${params.length}`;
  }
  if (filters.id_lokasi) {
    params.push(filters.id_lokasi);
    sql += ` AND l.id_lokasi = $${params.length}`;
  }
  if (filters.jenis && ['hilang', 'temuan'].includes(String(filters.jenis).toLowerCase())) {
    params.push(String(filters.jenis).toLowerCase() === 'hilang' ? 'Hilang' : 'Ditemukan');
    sql += ` AND l.jenis_laporan = $${params.length}`;
  }
  params.push(limit, (page - 1) * limit);
  sql += ` ORDER BY l.id_laporan DESC LIMIT $${params.length - 1} OFFSET $${params.length}`;
  const result = await pool.query(sql, params);
  return result.rows;
}

async function getOwnReports(pool, userId) {
  const result = await pool.query(`
    SELECT l.id_laporan, l.nama_barang, l.jenis_laporan AS jenis,
           l.waktu AS waktu_kejadian, l.status, l.alasan_tolak, l.foto,
           k.nama_kategori, loc.nama_lokasi
    FROM public.laporan l
    JOIN public.kategori k ON l.id_kategori = k.id_kategori
    JOIN public.lokasi loc ON l.id_lokasi = loc.id_lokasi
    WHERE l.id_user = $1
    ORDER BY l.id_laporan DESC
  `, [userId]);
  return result.rows;
}

async function getStatistics(pool) {
  const result = await pool.query(`
    SELECT
      (SELECT COUNT(*) FROM public.laporan WHERE status IN ('dipublikasikan','proses_klaim')) AS aktif,
      (SELECT COUNT(*) FROM public.laporan WHERE status = 'dikembalikan') AS dikembalikan,
      (SELECT COUNT(*) FROM public.users WHERE role <> 'admin' AND status_akun = 'aktif') AS pengguna,
      (SELECT COUNT(*) FROM public.laporan WHERE jenis_laporan = 'Hilang' AND status IN ('dipublikasikan','proses_klaim')) AS hilang,
      (SELECT COUNT(*) FROM public.laporan WHERE jenis_laporan = 'Ditemukan' AND status IN ('dipublikasikan','proses_klaim')) AS temuan
  `);
  const row = result.rows[0] || {};
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, Number(value)]));
}

async function getReportById(pool, reportId) {
  const result = await pool.query(`
    SELECT l.id_laporan, l.id_user, l.nama_barang, l.jenis_laporan AS jenis,
           l.deskripsi, l.foto, l.detail_lokasi, l.waktu AS waktu_kejadian,
           l.status, l.alasan_tolak, l.id_kategori, l.tanggal_laporan,
           l.tanggal_publikasi, l.konfirmasi_penemu, l.konfirmasi_pemilik,
           k.nama_kategori, loc.nama_lokasi, u.nama AS nama_pelapor,
           u.role AS peran_pelapor
    FROM public.laporan l
    JOIN public.kategori k ON l.id_kategori = k.id_kategori
    JOIN public.lokasi loc ON l.id_lokasi = loc.id_lokasi
    JOIN public.users u ON l.id_user = u.id_user
    WHERE l.id_laporan = $1
    LIMIT 1
  `, [reportId]);
  return result.rows[0] || null;
}

async function getLatestClaimForUser(pool, reportId, userId) {
  const result = await pool.query(
    'SELECT status_klaim FROM public.klaim WHERE id_laporan = $1 AND id_user = $2 ORDER BY id_klaim DESC LIMIT 1',
    [reportId, userId]
  );
  return result.rows[0] || null;
}

async function getClaimCount(pool, reportId) {
  const result = await pool.query(
    'SELECT COUNT(*) AS jumlah FROM public.klaim WHERE id_laporan = $1',
    [reportId]
  );
  return Number(result.rows[0]?.jumlah || 0);
}

module.exports = {
  PUBLIC_STATUSES,
  getPublicReports,
  getOwnReports,
  getStatistics,
  getReportById,
  getLatestClaimForUser,
  getClaimCount
};
