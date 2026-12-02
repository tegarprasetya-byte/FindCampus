const jwt = require('jsonwebtoken');
const { sendMessage } = require('../repositories/postgresChatWriteRepository');

function parseCookie(header = '') {
  return Object.fromEntries(header.split(';').map((part) => {
    const index = part.indexOf('=');
    if (index < 0) return [part.trim(), ''];
    return [part.slice(0, index).trim(), decodeURIComponent(part.slice(index + 1))];
  }).filter(([key]) => key));
}

module.exports = function initPostgresChatSocket(io, pool, options = {}) {
  const storage = options.storage;
  const verify = options.verifyToken || ((token) => {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) throw new Error('JWT_SECRET belum dikonfigurasi.');
    return jwt.verify(token, secret, { algorithms: ['HS256'] });
  });

  io.use(async (socket, next) => {
    try {
      const cookieToken = parseCookie(socket.handshake.headers?.cookie || '').token;
      const bearerToken = socket.handshake.auth?.token;
      const token = bearerToken || cookieToken;
      if (!token) return next(new Error('Tidak terautentikasi'));
      const origin = socket.handshake.headers?.origin;
      if (!bearerToken && (!origin || !(options.allowedOrigins || (process.env.FRONTEND_URLS || process.env.FRONTEND_URL || '').split(',').map(value => value.trim())).includes(origin))) {
        return next(new Error('Asal koneksi tidak diizinkan'));
      }
      const decoded = verify(token);
      if (!decoded || !Number.isSafeInteger(Number(decoded.id_user)) || Number(decoded.id_user) <= 0) return next(new Error('Token tidak valid'));
      const result = await pool.query(
        `SELECT id_user, nama, role, status_akun, status_verifikasi
         FROM public.users WHERE id_user = $1`,
        [decoded.id_user]
      );
      const user = result.rows[0];
      if (!user || user.status_akun !== 'aktif') return next(new Error('Akun tidak aktif'));
      if (user.role !== 'admin' && user.status_verifikasi !== 'terverifikasi') {
        return next(new Error('Akun belum diverifikasi'));
      }
      socket.user = user;
      return next();
    } catch (error) {
      return next(new Error('Token tidak valid'));
    }
  });

  io.on('connection', (socket) => {
    const me = Number(socket.user.id_user);
    socket.join(`user_${me}`);
    let lastTyping = 0;
    let messageWindowStarted = Date.now();
    let messageCount = 0;

    socket.on('typing', async (data = {}) => {
      const receiverId = Number.parseInt(data.id_penerima, 10);
      const reportId = Number.parseInt(data.id_laporan, 10);
      if (!receiverId || !reportId || receiverId === me || Date.now() - lastTyping < 1000) return;
      lastTyping = Date.now();
      try {
        const result = await pool.query(
          'SELECT id_user FROM public.laporan WHERE id_laporan = $1',
          [reportId]
        );
        const reportOwner = Number(result.rows[0]?.id_user);
        if (!reportOwner) return;
        if (reportOwner !== receiverId && reportOwner !== me) return;
        // A report owner may only send typing events to an existing chat
        // participant or claimant. Interested users may still start a chat
        // with the report owner, matching sendMessage's authorization rules.
        if (reportOwner === me) {
          const participant = await pool.query(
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
            [reportId, me, receiverId]
          );
          if (!participant.rows.length) return;
        }
        io.to(`user_${receiverId}`).emit('typing', { id_laporan: reportId, dari: me });
      } catch (_) {
        // Typing indicator is best-effort and must not affect message delivery.
      }
    });

    socket.on('send_message', async (data = {}, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      const now = Date.now();
      if (now - messageWindowStarted >= 10000) { messageWindowStarted = now; messageCount = 0; }
      messageCount += 1;
      if (messageCount > 10) return reply({ success: false, message: 'Terlalu banyak pesan. Tunggu sebentar.' });
      if (Buffer.byteLength(JSON.stringify(data || {}), 'utf8') > 12000) return reply({ success: false, message: 'Data pesan terlalu besar.' });
      try {
        const result = await sendMessage(pool, {
          reportId: Number.parseInt(data.id_laporan, 10),
          senderId: me,
          receiverId: Number.parseInt(data.id_penerima, 10),
          message: data.pesan,
          image: data.gambar
        });
        if (result.error) {
          const messages = {
            INVALID_MESSAGE: 'Data pesan tidak lengkap.',
            REPORT_NOT_FOUND: 'Laporan tidak ditemukan.',
            CONVERSATION_NOT_ALLOWED: 'Percakapan harus dengan pelapor barang.',
            RECEIVER_NOT_FOUND: 'Penerima tidak ditemukan.'
          };
          return reply({ success: false, message: messages[result.error] || 'Gagal mengirim pesan.' });
        }
        const row = result.data;
        const realtimeRow = row.gambar && storage?.createSignedUrl
          ? { ...row, gambar: await storage.createSignedUrl({ bucket: 'findcampus-private-chat', key: row.gambar, expiresIn: 180 }) }
          : row;
        io.to(`user_${me}`).to(`user_${row.id_penerima}`).emit('receive_message', realtimeRow);
        io.to(`user_${row.id_penerima}`).emit('notif_baru');
        return reply({ success: true });
      } catch (error) {
        return reply({ success: false, message: 'Gagal mengirim pesan.' });
      }
    });
  });
};
