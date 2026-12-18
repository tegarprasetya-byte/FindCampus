// PostgreSQL chat read repository. Message sending/socket integration remains a separate migration step.
async function getConversationMessages(pool, { reportId, userId, otherUserId }) {
  const result = await pool.query(`
    SELECT c.id_chat, c.id_laporan, c.id_pengirim, c.id_penerima,
           c.pesan, c.gambar, c.tanggal_kirim AS created_at,
           u.nama AS nama_pengirim
    FROM public.chat c
    JOIN public.users u ON u.id_user = c.id_pengirim
    WHERE c.id_laporan = $1
      AND ((c.id_pengirim = $2 AND c.id_penerima = $3)
        OR (c.id_pengirim = $3 AND c.id_penerima = $2))
      AND EXISTS (
        SELECT 1 FROM public.laporan l
        WHERE l.id_laporan = c.id_laporan
          AND (l.id_user = $2 OR l.id_user = $3)
      )
    ORDER BY c.id_chat ASC
  `, [reportId, userId, otherUserId]);
  return result.rows;
}

async function markIncomingRead(pool, { reportId, userId, otherUserId }) {
  const result = await pool.query(`
    UPDATE public.chat SET status_baca = TRUE
    WHERE id_laporan = $1 AND id_pengirim = $2
      AND id_penerima = $3 AND status_baca = FALSE
      AND EXISTS (
        SELECT 1 FROM public.laporan l
        WHERE l.id_laporan = chat.id_laporan
          AND (l.id_user = $2 OR l.id_user = $3)
      )
  `, [reportId, otherUserId, userId]);
  return result.rowCount;
}

async function listConversations(pool, userId) {
  const result = await pool.query(`
    WITH ranked AS (
      SELECT c.*,
             CASE WHEN c.id_pengirim = $1 THEN c.id_penerima ELSE c.id_pengirim END AS id_lawan,
             ROW_NUMBER() OVER (
               PARTITION BY c.id_laporan,
                 LEAST(c.id_pengirim, c.id_penerima),
                 GREATEST(c.id_pengirim, c.id_penerima)
               ORDER BY c.id_chat DESC
             ) AS rn
      FROM public.chat c
      WHERE c.id_pengirim = $1 OR c.id_penerima = $1
    )
    SELECT r.id_laporan, l.nama_barang,
           u.id_user AS id_lawan_bicara, u.nama AS nama_lawan_bicara,
           u.role AS role_lawan_bicara, u.foto_profil AS foto_profil_lawan, l.foto AS foto_barang,
           r.pesan AS pesan_terakhir, r.gambar AS gambar_terakhir,
           r.tanggal_kirim AS waktu_terakhir,
           (p.last_seen_at > now() - interval '45 seconds') AS online,
           (p.last_seen_at > now() - interval '45 seconds'
             AND p.typing_until > now()
             AND p.typing_report_id = r.id_laporan
             AND p.typing_to_user_id = $1) AS typing,
           (SELECT COUNT(*)::integer FROM public.chat x
             WHERE x.id_laporan = r.id_laporan
               AND x.id_pengirim = r.id_lawan
               AND x.id_penerima = $1
               AND x.status_baca = FALSE) AS belum_dibaca
    FROM ranked r
    JOIN public.laporan l ON l.id_laporan = r.id_laporan
    JOIN public.users u ON u.id_user = r.id_lawan
    LEFT JOIN public.chat_presence p ON p.id_user = u.id_user
    WHERE r.rn = 1
    ORDER BY r.id_chat DESC
  `, [userId]);
  return result.rows;
}

module.exports = { getConversationMessages, markIncomingRead, listConversations };
