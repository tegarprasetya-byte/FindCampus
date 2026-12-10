const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASS ?? process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME || 'findcampus',
  port: Number(process.env.DB_PORT) || 3306,
  waitForConnections: true,
  connectionLimit: process.env.VERCEL ? 3 : 10,
  maxIdle: 2,
  idleTimeout: 30000,
  connectTimeout: 20000,
  queueLimit: 0,
  timezone: '+07:00',
  ssl: process.env.DB_SSL === 'true' || (process.env.DB_SSL !== 'false' && process.env.DB_HOST && !['localhost', '127.0.0.1', '::1'].includes(process.env.DB_HOST))
    ? { minVersion: 'TLSv1.2', rejectUnauthorized: true }
    : undefined
});

module.exports = pool;