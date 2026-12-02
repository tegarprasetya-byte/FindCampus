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

  const tuning = options.poolOptions || {};
  const poolOptions = {
    ...tuning,
    connectionString,
    // Enforce TLS certificate verification; caller tuning cannot disable it.
    ssl: { rejectUnauthorized: true },
    max: tuning.max ?? 10,
    idleTimeoutMillis: tuning.idleTimeoutMillis ?? 30000,
    connectionTimeoutMillis: tuning.connectionTimeoutMillis ?? 10000,
    application_name: 'findcampus-backend'
  };

  return new Pool(poolOptions);
}

module.exports = { createPostgresPool };
