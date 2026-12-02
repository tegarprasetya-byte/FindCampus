const test = require('node:test');
const assert = require('node:assert/strict');
const { verifyClaim } = require('../backend/repositories/postgresClaimVerificationRepository');

function poolFor(handler) {
  const calls=[];
  const client={async query(sql,params){calls.push({sql,params});return handler(sql,params);},release(){calls.push({sql:'RELEASE'});}};
  return {calls,async connect(){return client;}};
}

test('rejects invalid decisions and missing rejection reason before transaction', async()=>{
  const pool=poolFor(async()=>({rows:[]}));
  assert.deepEqual(await verifyClaim(pool,{claimId:1,adminId:2,decision:'maybe'}),{error:'INVALID_DECISION'});
  assert.deepEqual(await verifyClaim(pool,{claimId:1,adminId:2,decision:'ditolak',rejectionReason:'  '}),{error:'REJECTION_REASON_REQUIRED'});
  assert.equal(pool.calls.length,0);
});

test('accepts one claim, rejects other pending claims, and writes notifications atomically', async()=>{
  const pool=poolFor(async(sql)=>{
    if(sql.includes('FROM public.laporan') && sql.includes('FOR UPDATE')) return {rows:[{id_laporan:9,nama_barang:'Tas',id_pelapor:10,status_laporan:'proses_klaim'}]};
    if(sql.includes('SELECT id_klaim, id_user')) return {rows:[{id_klaim:6,id_user:21}]};
    if(sql.includes('FROM public.klaim') && sql.includes('FOR UPDATE')) return {rows:[{id_klaim:5,id_laporan:9,id_user:20,status_klaim:'menunggu'}]};
    if(sql.includes("SELECT id_user FROM public.users")) return {rows:[{id_user:1}]};
    return {rows:[]};
  });
  const result=await verifyClaim(pool,{claimId:5,adminId:1,decision:'diterima'});
  assert.equal(result.success,true);
  assert.ok(pool.calls.some(c=>c.sql.includes("status = 'siap_diambil'")));
  assert.ok(pool.calls.some(c=>c.sql.includes("status_klaim = 'ditolak'")));
  assert.equal(pool.calls.filter(c=>c.sql.includes('INSERT INTO public.notifikasi')).length,4);
  assert.ok(pool.calls.some(c=>c.sql==='COMMIT'));
});

test('rejects stale claim and rolls back no business changes', async()=>{
  const pool=poolFor(async(sql)=>{
    if(sql.includes('FROM public.laporan') && sql.includes('FOR UPDATE')) return {rows:[{id_laporan:9,nama_barang:'Tas',id_pelapor:10,status_laporan:'proses_klaim'}]};
    if(sql.includes('FROM public.klaim') && sql.includes('FOR UPDATE')) return {rows:[{id_klaim:5,id_laporan:9,id_user:20,status_klaim:'diterima'}]};
    return {rows:[]};
  });
  const result=await verifyClaim(pool,{claimId:5,adminId:1,decision:'ditolak',rejectionReason:'Bukti tidak cocok'});
  assert.deepEqual(result,{error:'ALREADY_REVIEWED'});
  assert.equal(pool.calls.some(c=>c.sql.includes('UPDATE public.klaim')),false);
});

test('rejecting last pending claim republishes report and notifies claimant', async()=>{
  const pool=poolFor(async(sql)=> {
    if(sql.includes('FROM public.laporan') && sql.includes('FOR UPDATE')) return {rows:[{id_laporan:9,nama_barang:'Dompet',id_pelapor:10,status_laporan:'proses_klaim'}]};
    if(sql.includes('FROM public.klaim') && sql.includes('FOR UPDATE')) return {rows:[{id_klaim:5,id_laporan:9,id_user:20,status_klaim:'menunggu'}]};
    if(sql.includes('COUNT(*)::integer')) return {rows:[{jumlah:0}]};
    if(sql.includes("SELECT id_user FROM public.users")) return {rows:[]};
    return {rows:[]};
  });
  const result=await verifyClaim(pool,{claimId:5,adminId:1,decision:'ditolak',rejectionReason:'Bukti tidak sesuai'});
  assert.equal(result.decision,'ditolak');
  assert.ok(pool.calls.some(c=>c.sql.includes("status = 'dipublikasikan'")));
  assert.ok(pool.calls.some(c=>c.sql.includes('INSERT INTO public.notifikasi')));
  assert.ok(pool.calls.some(c=>c.sql==='COMMIT'));
});

test('locks the report before the claim to serialize concurrent reviews safely', async()=>{
  const pool=poolFor(async(sql)=>{
    if(sql.includes('FROM public.laporan') && sql.includes('FOR UPDATE')) return {rows:[{id_laporan:9,nama_barang:'Tas',id_pelapor:10,status_laporan:'proses_klaim'}]};
    if(sql.includes('FROM public.klaim') && sql.includes('FOR UPDATE')) return {rows:[{id_klaim:5,id_laporan:9,id_user:20,status_klaim:'menunggu'}]};
    if(sql.includes("SELECT id_user FROM public.users")) return {rows:[]};
    if(sql.includes('SELECT id_klaim, id_user')) return {rows:[]};
    return {rows:[]};
  });
  const result=await verifyClaim(pool,{claimId:5,adminId:1,decision:'diterima'});
  assert.equal(result.success,true);
  const reportLock=pool.calls.findIndex(c=>c.sql.includes('FROM public.laporan')&&c.sql.includes('FOR UPDATE'));
  const claimLock=pool.calls.findIndex(c=>c.sql.includes('WHERE id_klaim = $1 AND id_laporan = $2')&&c.sql.includes('FOR UPDATE'));
  assert.ok(reportLock>=0);
  assert.ok(claimLock>reportLock);
});
