// PostgreSQL notification repository. Not wired to active MySQL routes yet.
async function listForUser(pool, userId, limit = 30) {
  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 30, 1), 100);
  const [items, unread] = await Promise.all([
    pool.query(`SELECT id_notifikasi, judul, pesan, id_laporan, status_baca, created_at
      FROM public.notifikasi WHERE id_user = $1
      ORDER BY id_notifikasi DESC LIMIT $2`, [userId, safeLimit]),
    pool.query('SELECT COUNT(*)::integer AS total FROM public.notifikasi WHERE id_user = $1 AND status_baca = FALSE', [userId])
  ]);
  return { unread_count: Number(unread.rows[0]?.total || 0), data: items.rows };
}

async function markAsRead(pool, notificationId, userId) {
  const result = await pool.query(
    'UPDATE public.notifikasi SET status_baca = TRUE WHERE id_notifikasi = $1 AND id_user = $2 RETURNING id_notifikasi',
    [notificationId, userId]
  );
  return result.rowCount > 0;
}

async function markAllAsRead(pool, userId) {
  const result = await pool.query(
    'UPDATE public.notifikasi SET status_baca = TRUE WHERE id_user = $1 AND status_baca = FALSE',
    [userId]
  );
  return result.rowCount;
}

module.exports = { listForUser, markAsRead, markAllAsRead };
