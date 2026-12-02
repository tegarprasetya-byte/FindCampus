const test = require('node:test');
const assert = require('node:assert/strict');
const { confirmHandoff } = require('../backend/repositories/postgresHandoffRepository');

function makePool(handler) {
  const calls=[];
  const client={async query(sql,params){calls.push({sql,params});return handler(sql,params);},release(){calls.push({sql:'RELEASE'});}};
  return {calls,async connect(){return client;}};
}
const report={id_user:10,nama_barang:'Dompet',status:'siap_diambil',konfirmasi_penemu:false,konfirmasi_pemilik:false};

test('rejects missing or non-ready report without changing data',async()=>{
  for(const rows of [[],[{...report,status:'dipublikasikan'}]]) {
    const pool=makePool(async sql=>sql.includes('SELECT id_user, nama_barang')?{rows}: {rows:[]});
    const result=await confirmHandoff(pool,{reportId:2,userId:10});
    assert.equal(result.error,rows.length?'NOT_READY_FOR_HANDOFF':'NOT_FOUND');
    assert.equal(pool.calls.some(c=>c.sql.startsWith('UPDATE')),false);
  }
});

test('only finder or accepted claimant may confirm',async()=>{
  const pool=makePool(async sql=>sql.includes('SELECT id_user, nama_barang')?{rows:[report]}:sql.includes('SELECT id_user FROM public.klaim')?{rows:[{id_user:20}]}:{rows:[]});
  const result=await confirmHandoff(pool,{reportId:2,userId:30});
  assert.deepEqual(result,{error:'FORBIDDEN'});
  assert.equal(pool.calls.some(c=>c.sql.startsWith('UPDATE')),false);
});

test('first party confirmation records flag and notifies counterpart',async()=>{
  const pool=makePool(async sql=>sql.includes('SELECT id_user, nama_barang')?{rows:[report]}:sql.includes('SELECT id_user FROM public.klaim')?{rows:[{id_user:20}]}:{rows:[]});
  const result=await confirmHandoff(pool,{reportId:2,userId:10,actorName:'Finder'});
  assert.equal(result.selesai,false);
  assert.ok(pool.calls.some(c=>c.sql.includes('SET konfirmasi_penemu = TRUE')));
  assert.ok(pool.calls.some(c=>c.sql.includes('INSERT INTO public.notifikasi')));
  assert.ok(pool.calls.some(c=>c.sql==='COMMIT'));
});

test('second party confirmation completes handoff and notifies both parties and admins',async()=>{
  const pool=makePool(async sql=>{
    if(sql.includes('SELECT id_user, nama_barang')) return {rows:[{...report,konfirmasi_penemu:true}]};
    if(sql.includes('SELECT id_user FROM public.klaim')) return {rows:[{id_user:20}]};
    if(sql.includes("SELECT id_user FROM public.users")) return {rows:[{id_user:1}]};
    return {rows:[]};
  });
  const result=await confirmHandoff(pool,{reportId:2,userId:20});
  assert.equal(result.selesai,true);
  assert.ok(pool.calls.some(c=>c.sql.includes("status = 'dikembalikan'")));
  assert.equal(pool.calls.filter(c=>c.sql.includes('INSERT INTO public.notifikasi')).length,3);
  assert.ok(pool.calls.some(c=>c.sql==='COMMIT'));
});

test('prevents the same party from confirming twice',async()=>{
  const pool=makePool(async sql=>sql.includes('SELECT id_user, nama_barang')?{rows:[{...report,konfirmasi_penemu:true}]}:sql.includes('SELECT id_user FROM public.klaim')?{rows:[{id_user:20}]}:{rows:[]});
  const result=await confirmHandoff(pool,{reportId:2,userId:10});
  assert.deepEqual(result,{error:'ALREADY_CONFIRMED'});
  assert.equal(pool.calls.some(c=>c.sql.startsWith('UPDATE')),false);
});
