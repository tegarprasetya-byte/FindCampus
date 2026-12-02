// PostgreSQL-only auth middleware factory, mounted on protected PostgreSQL API routes.
function createPostgresAuthMiddleware({ pool, jwt, getJwtSecret = () => process.env.JWT_SECRET }) {
  if (!pool || typeof pool.query !== 'function') throw new TypeError('Pool PostgreSQL wajib disediakan.');
  if (!jwt || typeof jwt.verify !== 'function') throw new TypeError('Modul JWT wajib disediakan.');

  return async function postgresAuthMiddleware(req, res, next) {
    // Prefer the explicit bearer token sent by the configured frontend.
    // A stale cross-site cookie must not override a freshly refreshed token.
    let token = req.headers?.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : req.cookies?.token;
    if (!token) {
      return res.status(401).json({ success: false, message: 'Akses ditolak. Silakan login terlebih dahulu.' });
    }

    let decoded;
    try {
      const secret = getJwtSecret();
      if (!secret || secret.length < 32) throw new Error('JWT_SECRET belum dikonfigurasi dengan benar.');
      decoded = jwt.verify(token, secret);
    } catch (error) {
      return res.status(401).json({ success: false, message: 'Sesi tidak valid atau telah berakhir. Silakan login kembali.' });
    }

    try {
      const result = await pool.query(
        'SELECT id_user, nama, email, role, status_akun, status_verifikasi FROM public.users WHERE id_user = $1 LIMIT 1',
        [decoded.id_user]
      );
      const user = result.rows[0];
      if (!user) {
        return res.status(401).json({ success: false, message: 'Akun tidak ditemukan. Silakan login kembali.' });
      }
      if (user.status_akun === 'nonaktif') {
        return res.status(403).json({ success: false, message: 'Akun Anda dinonaktifkan oleh Admin.' });
      }
      if (user.role !== 'admin' && user.status_verifikasi !== 'terverifikasi') {
        return res.status(403).json({
          success: false,
          code: user.status_verifikasi === 'ditolak' ? 'DITOLAK' : 'MENUNGGU_VERIFIKASI',
          message: 'Akun Anda belum diverifikasi oleh Admin.'
        });
      }
      req.user = { id_user: user.id_user, nama: user.nama, email: user.email, tipe: user.role };
      return next();
    } catch (error) {
      console.error('[PostgreSQL Auth Middleware Error]', error.message);
      return res.status(500).json({ success: false, message: 'Gagal memeriksa sesi login.' });
    }
  };
}

module.exports = { createPostgresAuthMiddleware };
