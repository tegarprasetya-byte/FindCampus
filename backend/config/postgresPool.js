// PostgreSQL pool factory for the migration path.
// This module is intentionally not wired into backend/config/db.js yet:
// the active application continues using MySQL until every SQL consumer is migrated.
function createPostgresPool(options = {}) {
  const Pool = options.Pool || require('pg').Pool;
  const connectionString =
    options.connectionString ||
    process.env.SUPABASE_DB_URL ||
    process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error('SUPABASE_DB_URL atau DATABASE_URL wajib diatur pada environment backend.');
  }

  const poolOptions = {
    connectionString,
    // Supabase PostgreSQL requires TLS. Do not disable certificate verification.
    ssl: { rejectUnauthorized: true },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    application_name: 'findcampus-backend',
    ...(options.poolOptions || {})
  };

  return new Pool(poolOptions);
}

module.exports = { createPostgresPool };
