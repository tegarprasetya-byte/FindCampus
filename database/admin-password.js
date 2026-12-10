// Jalankan lokal saja. Password acak dicetak satu kali, jangan commit atau bagikan.
require('dotenv').config();
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const db = require('../backend/config/db');

(async () => {
  try {
    const password = crypto.randomBytes(24).toString('base64url');
    const hash = await bcrypt.hash(password, 12);
    const [result] = await db.execute("UPDATE user SET password = ? WHERE email = ? AND role = 'admin'", [hash, 'admin@unila.ac.id']);
    if (result.affectedRows !== 1) throw new Error('Admin bawaan tidak ditemukan.');
    console.log('Password admin baru (simpan secara pribadi): ' + password);
  } finally {
    await db.end();
  }
})().catch(err => {
  console.error('Gagal mengubah password admin:', err.message);
  process.exitCode = 1;
});
