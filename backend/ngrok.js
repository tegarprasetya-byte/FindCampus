// Entry point khusus demo publik lewat ngrok; mode lokal npm start tetap tersedia.
require('dotenv').config();
const bcrypt = require('bcrypt');
const db = require('./config/db');

async function start() {
  if (process.env.VERCEL) throw new Error('Hapus variabel VERCEL dari lingkungan lokal.');
  const secret = process.env.JWT_SECRET || '';
  if (secret.length < 32 || /ganti_dengan|super_secret_key/i.test(secret)) {
    throw new Error('Isi JWT_SECRET dengan string acak minimal 32 karakter (lihat README).');
  }
  if (process.env.MAIL_MODE === 'json') throw new Error('MAIL_MODE=json hanya untuk pengujian lokal.');
  const [admins] = await db.query("SELECT password FROM user WHERE role = 'admin' AND status_akun = 'aktif'");
  if (!admins.length) throw new Error('Belum ada admin aktif. Periksa database.');
  for (const admin of admins) {
    const hash = admin.password || '';
    if (!hash.startsWith('$2') || await bcrypt.compare('AdminFindCampus2026!', hash)) {
      throw new Error('Password admin belum aman. Jalankan npm run admin:password untuk admin bawaan sebelum membuka tunnel.');
    }
  }
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.warn('SMTP belum diatur; pendaftaran dan reset password melalui OTP tidak akan berfungsi.');
  }
  process.env.NGROK_MODE = '1';
  process.env.NODE_ENV = 'production';
  require('./server');
}
start().catch(async (err) => {
  console.error('[Ngrok] Server tidak dijalankan:', err.message);
  await db.end();
  process.exitCode = 1;
});
