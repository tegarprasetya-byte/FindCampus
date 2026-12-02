const test = require('node:test');
const assert = require('node:assert/strict');
const { createPostgresPool } = require('../backend/config/postgresPool');

test('pool factory passes connection and secure defaults to pg Pool', () => {
  let received;
  class FakePool {
    constructor(options) { received = options; }
  }
  const pool = createPostgresPool({
    Pool: FakePool,
    connectionString: 'postgresql://test.invalid/db'
  });
  assert.ok(pool instanceof FakePool);
  assert.equal(received.connectionString, 'postgresql://test.invalid/db');
  assert.deepEqual(received.ssl, { rejectUnauthorized: true });
  assert.equal(received.max, 10);
  assert.equal(received.application_name, 'findcampus-backend');
});

test('pool factory rejects missing connection configuration', () => {
  class FakePool {}
  assert.throws(
    () => createPostgresPool({ Pool: FakePool, connectionString: '' }),
    /SUPABASE_DB_URL atau DATABASE_URL/
  );
});

test('explicit pool options can tune capacity without disabling TLS defaults', () => {
  let received;
  class FakePool {
    constructor(options) { received = options; }
  }
  createPostgresPool({
    Pool: FakePool,
    connectionString: 'postgresql://test.invalid/db',
    poolOptions: { max: 4, connectionTimeoutMillis: 5000, ssl: false, application_name: 'override-attempt' }
  });
  assert.equal(received.max, 4);
  assert.equal(received.connectionTimeoutMillis, 5000);
  assert.deepEqual(received.ssl, { rejectUnauthorized: true });
  assert.equal(received.application_name, 'findcampus-backend');
});
