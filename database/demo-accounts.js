// Tambahkan akun fiktif ke database lokal yang sudah ada tanpa menimpa akun.
require('dotenv').config();
const bcrypt = require('bcrypt');
const db = require('../backend/config/db');

(async () => {
  try {
    if (!['localhost', '127.0.0.1', '::1'].includes(process.env.DB_HOST || 'localhost')) {
      throw new Error('Script akun demo hanya untuk MySQL lokal.');
    }
    for (const [nama, email, password] of [
      ['Demo Mahasiswa 1', 'demo1@findcampus.example', 'FC-Demo1!26'],
      ['Demo Mahasiswa 2', 'demo2@findcampus.example', 'FC-Demo2!26']
    ]) {
      const hash = await bcrypt.hash(password, 12);
      const [result] = await db.execute(
        "INSERT INTO user (nama,email,password,role,email_terverifikasi,status_verifikasi,status_akun) VALUES (?,?,?,'mahasiswa',1,'terverifikasi','aktif') ON DUPLICATE KEY UPDATE id_user=id_user",
        [nama,email,hash]
      );
      console.log(email + ': dipastikan tersedia (akun yang sudah ada tidak diubah).');
    }
  } finally { await db.end(); }
})().catch(err => {
  console.error('Gagal menambahkan akun demo:', err.message);
  process.exitCode = 1;
});
