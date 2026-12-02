const test = require('node:test');
const assert = require('node:assert/strict');
const { createReport, updateReport, cancelReport, markLostReportFound } = require('../backend/repositories/postgresReportWriteRepository');

function fakePool(handler) {
  const calls = [];
  const client = {
    async query(sql, values = []) { calls.push({ sql, values }); return handler(sql, values, calls); },
    release() {}
  };
  return { calls, async connect() { return client; } };
}

test('creates lost report and records automatic verification in transaction', async () => {
  const pool = fakePool((sql) => {
    if (sql.includes('SELECT id_user, nama FROM public.users')) return { rowCount: 1, rows: [{ id_user: 3, nama: 'Tegar' }] };
    if (sql.includes('COUNT(*)')) return { rowCount: 1, rows: [{ total: 0 }] };
    if (sql.includes('INSERT INTO public.laporan')) return { rowCount: 1, rows: [{ id_laporan: 42 }] };
    return { rowCount: 1, rows: [] };
  });
  const result = await createReport(pool, { userId: 3, categoryId: 1, locationId: 2, type: 'Hilang', name: 'Dompet', description: 'Hitam', occurredAt: '2026-12-01 10:00:00' });
  assert.deepEqual(result, { reportId: 42, status: 'dipublikasikan' });
  assert.ok(pool.calls.some(x => x.sql.includes('INSERT INTO public.verifikasi')));
});

test('enforces daily report limit', async () => {
  const pool = fakePool(sql => sql.includes('SELECT id_user, nama FROM public.users')
    ? { rowCount: 1, rows: [{ id_user: 3, nama: 'Tegar' }] }
    : { rowCount: 1, rows: [{ total: 10 }] });
  const result = await createReport(pool, { userId: 3 });
  assert.equal(result.error, 'daily_limit');
  assert.ok(!pool.calls.some(x => x.sql.includes('INSERT INTO public.laporan')));
});

test('updates only owner reports in moderation queue', async () => {
  const pool = fakePool(sql => sql.includes('SELECT id_user,status')
    ? { rowCount: 1, rows: [{ id_user: 3, status: 'ditolak' }] }
    : { rowCount: 1, rows: [] });
  const result = await updateReport(pool, { reportId: 8, userId: 3, name: 'Dompet baru' });
  assert.deepEqual(result, { updated: true });
  assert.ok(pool.calls.some(x => x.sql.includes("status = 'menunggu_verifikasi'")));
});

test('does not allow another user to edit report', async () => {
  const pool = fakePool(() => ({ rowCount: 1, rows: [{ id_user: 99, status: 'ditolak' }] }));
  const result = await updateReport(pool, { reportId: 8, userId: 3, name: 'X' });
  assert.equal(result.error, 'forbidden');
});

test('cancels only unreviewed owner report', async () => {
  const pool = fakePool(sql => sql.includes('SELECT id_user,status,foto')
    ? { rowCount: 1, rows: [{ id_user: 3, status: 'menunggu_verifikasi', foto: 'x.jpg' }] }
    : { rowCount: 1, rows: [] });
  const result = await cancelReport(pool, 8, 3);
  assert.deepEqual(result, { cancelled: true, photos: 'x.jpg' });
});

test('refuses to cancel published report', async () => {
  const pool = fakePool(() => ({ rowCount: 1, rows: [{ id_user: 3, status: 'dipublikasikan', foto: null }] }));
  const result = await cancelReport(pool, 8, 3);
  assert.equal(result.error, 'not_cancellable');
});

test('marks own active lost report found and creates notifications', async () => {
  const pool = fakePool(sql => {
    if (sql.includes('FROM public.laporan')) return { rowCount: 1, rows: [{ id_user: 3, nama_barang: 'Dompet', jenis_laporan: 'Hilang', status: 'dipublikasikan' }] };
    if (sql.includes("role = 'admin'")) return { rowCount: 1, rows: [{ id_user: 1 }] };
    if (sql.includes('FROM public.chat')) return { rowCount: 1, rows: [{ id_user: 4 }] };
    return { rowCount: 1, rows: [] };
  });
  const result = await markLostReportFound(pool, 8, 3);
  assert.deepEqual(result, { found: true });
  assert.equal(pool.calls.filter(x => x.sql.includes('INSERT INTO public.notifikasi')).length, 2);
});

test('stores multiple Storage photo keys as comma-separated text',async()=>{
 const pool=fakePool(sql=>{
  if(sql.includes('SELECT id_user, nama FROM public.users'))return{rowCount:1,rows:[{id_user:3,nama:'Tegar'}]};
  if(sql.includes('COUNT(*)'))return{rowCount:1,rows:[{total:0}]};
  if(sql.includes('INSERT INTO public.laporan'))return{rowCount:1,rows:[{id_laporan:51}]};
  return{rowCount:1,rows:[]};
 });
 await createReport(pool,{userId:3,categoryId:1,locationId:2,type:'Ditemukan',name:'Tas',description:'Biru',photos:['reports/3/a.png','reports/3/b.png'],occurredAt:'2026-12-01T10:00:00Z'});
 const insert=pool.calls.find(x=>x.sql.includes('INSERT INTO public.laporan'));
 assert.equal(insert.values[7],'reports/3/a.png,reports/3/b.png');
});
