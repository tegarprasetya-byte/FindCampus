// Run a callback inside one PostgreSQL transaction using one checked-out client.
// This module is driver-agnostic at load time so it can be unit-tested without connecting to a database.
async function withTransaction(pool, callback) {
  if (!pool || typeof pool.connect !== 'function') {
    throw new TypeError('Pool PostgreSQL harus menyediakan connect().');
  }
  if (typeof callback !== 'function') {
    throw new TypeError('Callback transaksi wajib berupa fungsi.');
  }

  const client = await pool.connect();
  let began = false;
  try {
    await client.query('BEGIN');
    began = true;
    const result = await callback(client);
    await client.query('COMMIT');
    began = false;
    return result;
  } catch (error) {
    if (began) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        // Preserve the original operation error; rollback failure is attached for diagnostics.
        error.rollbackError = rollbackError;
      }
    }
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { withTransaction };
