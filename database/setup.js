const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

(async () => {
  const host = process.env.DB_HOST || 'localhost';
  const database = process.env.DB_NAME || 'findcampus';
  if (!/^[a-zA-Z0-9_]+$/.test(database)) throw new Error('Nama database tidak valid.');
  const ssl = process.env.DB_SSL === 'true' || (process.env.DB_SSL !== 'false' && !['localhost', '127.0.0.1', '::1'].includes(host));
  const conn = await mysql.createConnection({
    host,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS ?? process.env.DB_PASSWORD ?? '',
    port: Number(process.env.DB_PORT) || 3306,
    multipleStatements: true,
    ssl: ssl ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined
  });
  try {
    await conn.query('CREATE DATABASE IF NOT EXISTS ?? DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', [database]);
    await conn.changeUser({ database });
    const [tables] = await conn.query('SHOW TABLES');
    if (tables.length) throw new Error('Database sudah berisi tabel. Setup dihentikan untuk melindungi data lama. Gunakan database yang ada atau migrasi yang diperlukan.');
    const sql = fs.readFileSync(path.join(__dirname, 'findcampus.sql'), 'utf8')
      .replace(/^DROP DATABASE IF EXISTS `findcampus`\s*;/mi, '')
      .replace(/^CREATE DATABASE `findcampus`[^;]*;/mi, '')
      .replace(/^USE `findcampus`\s*;/mi, '');
    if (/\b(?:DROP|CREATE)\s+DATABASE\b|^USE\s+/mi.test(sql)) throw new Error('SQL masih berisi perintah tingkat database.');
    await conn.query(sql);
    console.log('Tabel database berhasil dibuat.');
  } finally {
    await conn.end();
  }
})().catch((e) => {
  console.error('Gagal setup database:', e.message);
  process.exitCode = 1;
});
