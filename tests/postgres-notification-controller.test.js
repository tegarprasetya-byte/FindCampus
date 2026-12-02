const test = require('node:test');
const assert = require('node:assert/strict');
const { createPostgresNotificationController } = require('../backend/controllers/postgresNotificationController');

function response() {
  return {
    code: 200,
    body: null,
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

test('requires an authenticated user for notification list', async () => {
  const controller = createPostgresNotificationController({ query: async () => ({ rows: [] }) });
  const res = response();
  await controller.getNotifikasiSaya({ user: null }, res);
  assert.equal(res.code, 401);
});

test('returns notification data and unread count', async () => {
  let calls = 0;
  const pool = { query: async () => {
    calls += 1;
    return calls === 1
      ? { rows: [{ id_notifikasi: 1, judul: 'Pesan baru' }] }
      : { rows: [{ total: 2 }] };
  }};
  const controller = createPostgresNotificationController(pool);
  const res = response();
  await controller.getNotifikasiSaya({ user: { id_user: 7 } }, res);
  assert.equal(res.code, 200);
  assert.equal(res.body.unread_count, 2);
  assert.equal(res.body.data.length, 1);
});

test('validates notification id before marking read', async () => {
  let called = false;
  const controller = createPostgresNotificationController({ query: async () => { called = true; return { rows: [] }; } });
  const res = response();
  await controller.markAsRead({ user: { id_user: 7 }, params: { id: 'abc' } }, res);
  assert.equal(res.code, 400);
  assert.equal(called, false);
});

test('marks one notification as read for the authenticated owner', async () => {
  let params;
  const controller = createPostgresNotificationController({ query: async (_sql, values) => { params = values; return { rows: [{ id_notifikasi: 3 }], rowCount: 1 }; } });
  const res = response();
  await controller.markAsRead({ user: { id_user: 7 }, params: { id: '3' } }, res);
  assert.equal(res.code, 200);
  assert.deepEqual(params, [3, 7]);
});

test('marks all notifications as read for the authenticated owner', async () => {
  let params;
  const controller = createPostgresNotificationController({ query: async (_sql, values) => { params = values; return { rows: [], rowCount: 4 }; } });
  const res = response();
  await controller.markAllAsRead({ user: { id_user: 7 } }, res);
  assert.equal(res.code, 200);
  assert.deepEqual(params, [7]);
});
