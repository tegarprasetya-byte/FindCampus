const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

(async () => {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'test',
    port: process.env.DB_PORT || 3306,
    multipleStatements: true,
    ssl: {
      minVersion: 'TLSv1.2',
      rejectUnauthorized: true
    }
  });

  let sql = fs.readFileSync(path.join(__dirname, 'findcampus.sql'), 'utf8');
  sql = sql.replace(/CREATE DATABASE.*?;/gi, '').replace(/USE\s+`?\w+`?;/gi, '');

  await conn.query(sql);
  console.log('Tabel database berhasil dibuat!');
  await conn.end();
})().catch((e) => {
  console.error('Gagal setup database:', e.message);
  process.exit(1);
});