const test = require('node:test');
const assert = require('node:assert/strict');
const { createPostgresAuthMiddleware } = require('../backend/middleware/postgresAuthMiddleware');

function harness({ rows = [], token = 'valid-token', cookieValue = token, authorization, cookie = true, verifyError, secret = 'x'.repeat(40) } = {}) {
  const calls = [];
  const pool = { async query(sql, params) { calls.push({ sql, params }); return { rows }; } };
  const jwt = { verify(value, key) { assert.equal(key, secret); if (verifyError) throw verifyError; assert.equal(value, token); return { id_user: 9 }; } };
  const req = { cookies: cookie ? { token: cookieValue } : {}, headers: authorization ? { authorization } : {} };
  const response = { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  let nextCalled = false;
  const next = () => { nextCalled = true; };
  const middleware = createPostgresAuthMiddleware({ pool, jwt, getJwtSecret: () => secret });
  return { calls, req, response, next, wasNextCalled: () => nextCalled, run: () => middleware(req, response, next) };
}

test('accepts verified active student and attaches current database role', async () => {
  const h = harness({ rows: [{ id_user: 9, nama: 'A', email: 'a@b.c', role: 'mahasiswa', status_akun: 'aktif', status_verifikasi: 'terverifikasi' }] });
  await h.run();
  assert.equal(h.wasNextCalled(), true);
  assert.deepEqual(h.req.user, { id_user: 9, nama: 'A', email: 'a@b.c', tipe: 'mahasiswa' });
  assert.match(h.calls[0].sql, /FROM public\.users WHERE id_user = \$1/);
  assert.deepEqual(h.calls[0].params, [9]);
});

test('accepts bearer token when cookie is absent', async () => {
  const h = harness({ cookie: false, authorization: 'Bearer valid-token', rows: [{ id_user: 9, role: 'admin', status_akun: 'aktif', status_verifikasi: 'menunggu' }] });
  await h.run();
  assert.equal(h.wasNextCalled(), true);
});

test('rejects missing token and invalid JWT', async () => {
  const missing = harness({ cookie: false });
  await missing.run();
  assert.equal(missing.response.statusCode, 401);
  assert.equal(missing.calls.length, 0);
  const invalid = harness({ verifyError: new Error('bad token') });
  await invalid.run();
  assert.equal(invalid.response.statusCode, 401);
  assert.equal(invalid.calls.length, 0);
});

test('rejects missing, disabled, and unverified users with expected statuses', async () => {
  const missing = harness({ rows: [] });
  await missing.run();
  assert.equal(missing.response.statusCode, 401);
  const disabled = harness({ rows: [{ status_akun: 'nonaktif', role: 'mahasiswa' }] });
  await disabled.run();
  assert.equal(disabled.response.statusCode, 403);
  const pending = harness({ rows: [{ status_akun: 'aktif', role: 'mahasiswa', status_verifikasi: 'menunggu' }] });
  await pending.run();
  assert.equal(pending.response.statusCode, 403);
  assert.equal(pending.response.body.code, 'MENUNGGU_VERIFIKASI');
});

test('reports rejected verification separately and handles database errors', async () => {
  const rejected = harness({ rows: [{ status_akun: 'aktif', role: 'mahasiswa', status_verifikasi: 'ditolak' }] });
  await rejected.run();
  assert.equal(rejected.response.body.code, 'DITOLAK');
  const pool = { async query() { throw new Error('db unavailable'); } };
  const jwt = { verify: () => ({ id_user: 9 }) };
  const req = { cookies: { token: 'valid' }, headers: {} };
  const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  const mw = createPostgresAuthMiddleware({ pool, jwt, getJwtSecret: () => 'x'.repeat(40) });
  const originalError = console.error;
  console.error = () => {};
  try { await mw(req, res, () => assert.fail('next must not run')); }
  finally { console.error = originalError; }
  assert.equal(res.statusCode, 500);
});

test('prefers a fresh bearer token over a stale cross-domain cookie', async () => {
  const h = harness({
    token: 'fresh-token',
    cookieValue: 'expired-cookie-token',
    authorization: 'Bearer fresh-token',
    rows: [{ id_user: 9, nama: 'A', email: 'a@b.c', role: 'mahasiswa', status_akun: 'aktif', status_verifikasi: 'terverifikasi' }]
  });
  await h.run();
  assert.equal(h.wasNextCalled(), true);
  assert.equal(h.response.statusCode, 200);
});

test('blocks cookie-authenticated state changes without a trusted Origin',async()=>{
 const h=harness({rows:[],cookie:true});
 h.req.method='POST';
 await h.run();
 assert.equal(h.response.statusCode,403);
 assert.equal(h.calls.length,0);
});

test('allows cookie-authenticated state changes from an exact trusted Origin',async()=>{
 const h=harness({rows:[{id_user:9,nama:'A',email:'a@b.c',role:'mahasiswa',status_akun:'aktif',status_verifikasi:'terverifikasi'}]});
 h.req.method='POST';
 h.req.headers.origin='https://findcampus.pages.dev';
 const middleware=createPostgresAuthMiddleware({
  pool:{async query(){return{rows:[{id_user:9,nama:'A',email:'a@b.c',role:'mahasiswa',status_akun:'aktif',status_verifikasi:'terverifikasi'}]};}},
  jwt:{verify:()=>({id_user:9})},
  getJwtSecret:()=> 'x'.repeat(40),
  allowedOrigins:['https://findcampus.pages.dev']
 });
 await middleware(h.req,h.response,h.next);
 assert.equal(h.wasNextCalled(),true);
});

test('allows bearer-authenticated mutations without relying on cookies',async()=>{
 const h=harness({rows:[{id_user:9,nama:'A',email:'a@b.c',role:'mahasiswa',status_akun:'aktif',status_verifikasi:'terverifikasi'}],cookie:false,authorization:'Bearer valid-token'});
 h.req.method='POST';
 await h.run();
 assert.equal(h.wasNextCalled(),true);
});
