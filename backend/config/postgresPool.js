const { Pool } = require('pg');

// Koneksi PostgreSQL terpisah selama masa migrasi.
// Tidak membaca atau memuat nilai dari file .env di sini; konfigurasi disediakan
// melalui environment variables pada lingkungan deployment.
const connectionString = process.env.SUPABASE_DB_URL || process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('SUPABASE_DB_URL atau DATABASE_URL wajib dikonfigurasi.');
}

const pool = new Pool({
  connectionString,
  ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: true },
  max: Number(process.env.PG_POOL_MAX) || 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 20000,
  application_name: 'findcampus-api'
});

pool.on('error', (error) => {
  console.error('[PostgreSQL] Koneksi idle bermasalah:', error.message);
});

module.exports = pool;
