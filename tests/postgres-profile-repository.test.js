const test = require('node:test');
const assert = require('node:assert/strict');
const profile = require('../backend/repositories/postgresProfileRepository');

function fakePool(rows) {
  const calls = [];
  return { calls, async query(sql, params) { calls.push({ sql, params }); return { rows }; } };
}

test('public profile query excludes private email and phone fields', async () => {
  const pool = fakePool([{ id_user: 3, nama: 'Public User' }]);
  await profile.getPublicProfile(pool, 3);
  const sql = pool.calls[0].sql;
  assert.match(sql, /status_akun = 'aktif'/);
  assert.match(sql, /status_verifikasi = 'terverifikasi'/);
  assert.doesNotMatch(sql, /SELECT[^]*\bemail\b|\bno_hp\b/i);
});

test('own profile query is parameterized and returns private fields only for owner route', async () => {
  const pool = fakePool([{ id_user: 3, email: 'owner@unila.ac.id' }]);
  const row = await profile.getOwnProfile(pool, 3);
  assert.equal(row.email, 'owner@unila.ac.id');
  assert.deepEqual(pool.calls[0].params, [3]);
  assert.match(pool.calls[0].sql, /FROM public\.users\s+WHERE id_user = \$1/);
});

test('statistics use PostgreSQL FILTER and normalize counts to numbers', async () => {
  const pool = fakePool([{ hilang: '2', temuan: '4', selesai: '1' }]);
  const result = await profile.getStatistics(pool, 3);
  assert.deepEqual(result, { hilang: 2, temuan: 4, selesai: 1 });
  assert.match(pool.calls[0].sql, /COUNT\(\*\) FILTER \(WHERE jenis_laporan = 'Hilang'\)/);
});

test('active handoff query uses the accepted claim owner', async () => {
  const pool = fakePool([]);
  await profile.getActiveHandoffs(pool, 8);
  assert.match(pool.calls[0].sql, /status_klaim = 'diterima'/);
  assert.deepEqual(pool.calls[0].params, [8]);
});

test('recent report limit is bounded and parameterized', async () => {
  const pool = fakePool([]);
  await profile.getRecentReports(pool, 8, 999);
  assert.deepEqual(pool.calls[0].params, [8, 20]);
  assert.match(pool.calls[0].sql, /LIMIT \$2/);
});

test('profile mutations use PostgreSQL placeholders and return updated value', async () => {
  const pool = fakePool([{ no_hp: '081234567890' }]);
  const result = await profile.updatePhone(pool, 8, '081234567890');
  assert.equal(result.no_hp, '081234567890');
  assert.match(pool.calls[0].sql, /no_hp = \$1 WHERE id_user = \$2 RETURNING no_hp/);
});

test('public active reports filter hidden statuses before applying limit', async () => {
  const pool = fakePool([]);
  await profile.getPublicActiveReports(pool, 3, 5);
  assert.match(pool.calls[0].sql, /status IN \('dipublikasikan', 'proses_klaim'\)/);
  assert.deepEqual(pool.calls[0].params, [3, 5]);
});
