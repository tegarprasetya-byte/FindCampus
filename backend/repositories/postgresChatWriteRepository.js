// PostgreSQL chat write repository. Socket handlers must pass the authenticated sender ID.
const { withTransaction } = require('../config/pgTransaction');

async function sendMessage(pool, { reportId, senderId, receiverId, message = '', image = null }) {
  const text = String(message || '').trim().slice(0, 1000);
  const safeImage = typeof image === 'string' && image.length <= 500 && image.startsWith('chat/' + Number(senderId) + '/') && !image.startsWith('/') && !image.includes('\\') && image.split('/').every(part => part && part !== '.' && part !== '..') && /^[\w./-]+\.(jpe?g|png|webp|gif)$/i.test(image)
    ? image : null;
  if (image !== null && image !== undefined && image !== '' && !safeImage) return { error: 'INVALID_MESSAGE' };
  if (!Number.isInteger(Number(reportId)) || Number(reportId) <= 0 ||
      !Number.isInteger(Number(senderId)) || Number(senderId) <= 0 ||
      !Number.isInteger(Number(receiverId)) || Number(receiverId) <= 0 ||
      Number(senderId) === Number(receiverId) || (!text && !safeImage)) {
    return { error: 'INVALID_MESSAGE' };
  }

  return withTransaction(pool, async (client) => {
    const reportResult = await client.query(
      'SELECT id_user, nama_barang FROM public.laporan WHERE id_laporan = $1 FOR SHARE',
      [reportId]
    );
    const report = reportResult.rows[0];
    if (!report) return { error: 'REPORT_NOT_FOUND' };
    if (Number(report.id_user) !== Number(senderId) &&
        Number(report.id_user) !== Number(receiverId)) {
      return { error: 'CONVERSATION_NOT_ALLOWED' };
    }

    // A report owner must not be able to initiate unsolicited chats with any
    // active account. The other participant must already have a conversation
    // or a claim associated with this report.
    if (Number(report.id_user) === Number(senderId)) {
      const participant = await client.query(
        `SELECT 1
         WHERE EXISTS (
           SELECT 1 FROM public.chat
           WHERE id_laporan = $1
             AND ((id_pengirim = $2 AND id_penerima = $3)
               OR (id_pengirim = $3 AND id_penerima = $2))
         )
         OR EXISTS (
           SELECT 1 FROM public.klaim
           WHERE id_laporan = $1 AND id_user = $3
         )
         LIMIT 1`,
        [reportId, senderId, receiverId]
      );
      if (!participant.rows.length) return { error: 'CONVERSATION_NOT_ALLOWED' };
    }

    const receiverResult = await client.query(
      "SELECT id_user FROM public.users WHERE id_user = $1 AND status_akun = 'aktif'",
      [receiverId]
    );
    if (!receiverResult.rows.length) return { error: 'RECEIVER_NOT_FOUND' };

    const inserted = await client.query(
      `INSERT INTO public.chat (id_laporan, id_pengirim, id_penerima, pesan, gambar)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id_chat, id_laporan, id_pengirim, id_penerima, pesan, gambar,
                 tanggal_kirim AS created_at`,
      [reportId, senderId, receiverId, text, safeImage]
    );
    const senderResult = await client.query(
      'SELECT nama FROM public.users WHERE id_user = $1',
      [senderId]
    );
    const row = { ...inserted.rows[0], nama_pengirim: senderResult.rows[0]?.nama || null };

    const title = 'Pesan baru';
    const existing = await client.query(
      `SELECT id_notifikasi FROM public.notifikasi
       WHERE id_user = $1 AND id_laporan = $2 AND judul = $3 AND status_baca = FALSE
       LIMIT 1`,
      [receiverId, reportId, title]
    );
    if (!existing.rows.length) {
      await client.query(
        'INSERT INTO public.notifikasi (id_user, judul, pesan, id_laporan) VALUES ($1, $2, $3, $4)',
        [receiverId, title, `${row.nama_pengirim || 'Pengguna'} mengirim pesan tentang "${report.nama_barang}".`, reportId]
      );
    }
    return { data: row };
  });
}

module.exports = { sendMessage };
