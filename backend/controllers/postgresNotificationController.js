const {
  listForUser,
  markAsRead,
  markAllAsRead
} = require('../repositories/postgresNotificationRepository');

function createPostgresNotificationController(pool) {
  if (!pool || typeof pool.query !== 'function') {
    throw new TypeError('PostgreSQL pool wajib diberikan.');
  }

  return {
    async getNotifikasiSaya(req, res) {
      const userId = Number(req.user?.id_user);
      if (!userId) return res.status(401).json({ success: false, message: 'Tidak terautentikasi.' });
      try {
        const result = await listForUser(pool, userId, 30);
        return res.status(200).json({ success: true, ...result });
      } catch (_) {
        return res.status(500).json({ success: false, message: 'Gagal mengambil data notifikasi.' });
      }
    },

    async markAsRead(req, res) {
      const userId = Number(req.user?.id_user);
      const notificationId = Number.parseInt(req.params.id, 10);
      if (!userId) return res.status(401).json({ success: false, message: 'Tidak terautentikasi.' });
      if (!Number.isInteger(notificationId) || notificationId <= 0) {
        return res.status(400).json({ success: false, message: 'Notifikasi tidak valid.' });
      }
      try {
        await markAsRead(pool, notificationId, userId);
        return res.status(200).json({ success: true, message: 'Notifikasi ditandai sudah dibaca.' });
      } catch (_) {
        return res.status(500).json({ success: false, message: 'Gagal memperbarui notifikasi.' });
      }
    },

    async markAllAsRead(req, res) {
      const userId = Number(req.user?.id_user);
      if (!userId) return res.status(401).json({ success: false, message: 'Tidak terautentikasi.' });
      try {
        await markAllAsRead(pool, userId);
        return res.status(200).json({ success: true, message: 'Semua notifikasi ditandai sudah dibaca.' });
      } catch (_) {
        return res.status(500).json({ success: false, message: 'Gagal memperbarui notifikasi.' });
      }
    }
  };
}

module.exports = { createPostgresNotificationController };
