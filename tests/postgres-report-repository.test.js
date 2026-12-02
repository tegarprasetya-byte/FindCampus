const test = require('node:test');
const assert = require('node:assert/strict');
const reports = require('../backend/repositories/postgresReportRepository');

function fakePool(rows = []) {
  const calls = [];
  return { calls, async query(sql, params) { calls.push({ sql, params }); return { rows }; } };
}

test('public report list uses PostgreSQL array status filter and bounded pagination', async () => {
  const pool = fakePool([{ id_laporan: 4 }]);
  const rows = await reports.getPublicReports(pool, { limit: 999, page: 2 });
  assert.deepEqual(rows, [{ id_laporan: 4 }]);
  assert.match(pool.calls[0].sql, /l\.status = ANY\(\$1::text\[\]\)/);
  assert.deepEqual(pool.calls[0].params, [['dipublikasikan', 'proses_klaim'], 50, 50]);
});

test('public report filters use ILIKE and numbered placeholders', async () => {
  const pool = fakePool([]);
  await reports.getPublicReports(pool, { keyword: 'tas', id_kategori: 3, id_lokasi: 5, jenis: 'temuan' });
  const { sql, params } = pool.calls[0];
  assert.match(sql, /l\.nama_barang ILIKE \$2 OR l\.deskripsi ILIKE \$2/);
  assert.match(sql, /l\.id_kategori = \$3/);
  assert.match(sql, /l\.id_lokasi = \$4/);
  assert.match(sql, /l\.jenis_laporan = \$5/);
  assert.deepEqual(params, [['dipublikasikan', 'proses_klaim'], '%tas%', 3, 5, 'Ditemukan', 12, 0]);
});

test('own report history is scoped to the authenticated user', async () => {
  const pool = fakePool([]);
  await reports.getOwnReports(pool, 21);
  assert.match(pool.calls[0].sql, /WHERE l\.id_user = \$1/);
  assert.deepEqual(pool.calls[0].params, [21]);
});

test('dashboard statistics normalize PostgreSQL count strings', async () => {
  const pool = fakePool([{ aktif: '8', dikembalikan: '2', pengguna: '5', hilang: '4', temuan: '4' }]);
  assert.deepEqual(await reports.getStatistics(pool), { aktif: 8, dikembalikan: 2, pengguna: 5, hilang: 4, temuan: 4 });
});

test('report detail and claim lookups are parameterized', async () => {
  const pool = fakePool([{ id_laporan: 7, status: 'dipublikasikan' }]);
  assert.equal((await reports.getReportById(pool, 7)).id_laporan, 7);
  assert.deepEqual(pool.calls[0].params, [7]);
  await reports.getLatestClaimForUser(pool, 7, 21);
  assert.deepEqual(pool.calls[1].params, [7, 21]);
  await reports.getClaimCount(pool, 7);
  assert.deepEqual(pool.calls[2].params, [7]);
});
