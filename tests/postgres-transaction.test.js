const test = require('node:test');
const assert = require('node:assert/strict');
const { withTransaction } = require('../backend/config/pgTransaction');

function fakePool({ failAt } = {}) {
  const calls = [];
  let released = 0;
  const client = {
    async query(sql) {
      calls.push(sql);
      if (sql === failAt) throw new Error('simulated failure at ' + sql);
      return { rows: [], rowCount: 0 };
    },
    release() { released += 1; }
  };
  return {
    calls,
    get released() { return released; },
    async connect() { calls.push('CONNECT'); return client; }
  };
}

test('transaction commits and releases the same client after success', async () => {
  const pool = fakePool();
  const value = await withTransaction(pool, async (client) => {
    await client.query('UPDATE sample SET value = $1');
    return 'ok';
  });
  assert.equal(value, 'ok');
  assert.deepEqual(pool.calls, ['CONNECT', 'BEGIN', 'UPDATE sample SET value = $1', 'COMMIT']);
  assert.equal(pool.released, 1);
});

test('transaction rolls back and releases the client after callback failure', async () => {
  const pool = fakePool();
  await assert.rejects(
    withTransaction(pool, async () => { throw new Error('business failure'); }),
    /business failure/
  );
  assert.deepEqual(pool.calls, ['CONNECT', 'BEGIN', 'ROLLBACK']);
  assert.equal(pool.released, 1);
});

test('transaction preserves original error when rollback also fails', async () => {
  const pool = fakePool({ failAt: 'ROLLBACK' });
  await assert.rejects(
    withTransaction(pool, async () => { throw new Error('original failure'); }),
    (error) => error.message === 'original failure' && error.rollbackError?.message.includes('ROLLBACK')
  );
  assert.equal(pool.released, 1);
});

test('invalid pool and callback are rejected', async () => {
  await assert.rejects(withTransaction({}, async () => {}), /connect/);
  await assert.rejects(withTransaction({ connect() {} }, null), /Callback/);
});
