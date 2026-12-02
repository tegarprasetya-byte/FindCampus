const test = require('node:test');
const assert = require('node:assert/strict');
const { createClaim, listAdminClaims, findClaimForVerification } = require('../backend/repositories/postgresClaimRepository');

function transactionalPool(handler) {
  const calls = [];
  const client = { async query(sql, params) { calls.push({sql,params}); return handler(sql,params); }, release() { calls.push({sql:'RELEASE'}); } };
  return { calls, async connect() { return client; } };
}

test('claim creation locks report and inserts claim atomically', async () => {
  const pool=transactionalPool(async (sql) => {
    if (sql.includes('SELECT id_user, nama_barang')) return {rows:[{id_user:2,nama_barang:'Dompet',jenis_laporan:'Ditemukan',status:'dipublikasikan'}]};
    if (sql.includes('SELECT id_klaim')) return {rows:[]};
    if (sql.includes('INSERT INTO public.klaim')) return {rows:[{id_klaim:8,status_klaim:'menunggu'}]};
    return {rows:[]};
  });
  const result=await createClaim(pool,{reportId:4,userId:9,evidence:'Ciri khusus',evidenceFiles:['a.jpg']});
  assert.equal(result.claim.id_klaim,8);
  assert.ok(pool.calls.some(c=>/FOR UPDATE/.test(c.sql)));
  assert.ok(pool.calls.some(c=>/BEGIN/.test(c.sql)));
  assert.ok(pool.calls.some(c=>/COMMIT/.test(c.sql)));
  assert.deepEqual(pool.calls.find(c=>c.sql.includes('INSERT INTO public.klaim')).params,[4,9,'Ciri khusus','a.jpg']);
});

test('claim creation returns business errors without inserting', async () => {
  for (const report of [
    null,
    {id_user:2,jenis_laporan:'Hilang',status:'dipublikasikan'},
    {id_user:2,jenis_laporan:'Ditemukan',status:'menunggu_verifikasi'},
    {id_user:9,jenis_laporan:'Ditemukan',status:'dipublikasikan'}
  ]) {
    const pool=transactionalPool(async sql=>sql.includes('SELECT id_user, nama_barang')?{rows:report?[report]:[]}:{rows:[]});
    const result=await createClaim(pool,{reportId:4,userId:9,evidence:'Bukti',evidenceFiles:[]});
    assert.ok(result.error);
    assert.equal(pool.calls.some(c=>c.sql.includes('INSERT INTO public.klaim')),false);
  }
});

test('claim creation rejects duplicate pending claims', async () => {
  const pool=transactionalPool(async sql=>{
    if(sql.includes('SELECT id_user, nama_barang')) return {rows:[{id_user:2,nama_barang:'Tas',jenis_laporan:'Ditemukan',status:'proses_klaim'}]};
    if(sql.includes('SELECT id_klaim')) return {rows:[{id_klaim:3}]};
    return {rows:[]};
  });
  const result=await createClaim(pool,{reportId:4,userId:9,evidence:'Bukti'});
  assert.equal(result.error,'DUPLICATE_PENDING');
  assert.equal(pool.calls.some(c=>c.sql.includes('INSERT INTO public.klaim')),false);
});

test('admin claim list uses PostgreSQL elapsed-minute calculation and private evidence filenames', async () => {
  const pool={async query(sql){assert.match(sql,/EXTRACT\(EPOCH FROM/);return {rows:[{id_klaim:1,status_klaim:'menunggu',foto_bukti:'a.jpg,b.jpg',menunggu_menit:12},{id_klaim:2,status_klaim:'diterima',foto_bukti:null,menunggu_menit:90}]};}};
  const rows=await listAdminClaims(pool,10);
  assert.deepEqual(rows[0].foto_bukti,['a.jpg','b.jpg']);
  assert.equal(rows[0].terlambat,true);
  assert.equal('menunggu_menit' in rows[1],false);
});

test('claim verification lookup is parameterized and locks the claim row', async () => {
  let called;
  const client={async query(sql,params){called={sql,params};return {rows:[{id_klaim:6}]};}};
  assert.equal((await findClaimForVerification(client,6)).id_klaim,6);
  assert.match(called.sql,/FOR UPDATE OF k/);
  assert.deepEqual(called.params,[6]);
});
