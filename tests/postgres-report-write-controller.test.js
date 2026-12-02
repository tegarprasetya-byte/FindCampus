const test = require('node:test');
const assert = require('node:assert/strict');
const { createPostgresReportWriteController } = require('../backend/controllers/postgresReportWriteController');

function response() { return { code: null, body: null, status(code) { this.code=code; return this; }, json(body) { this.body=body; return this; } }; }

test('requires PostgreSQL pool', () => {
  assert.throws(() => createPostgresReportWriteController(null), /pool wajib/);
});

test('validates new report before opening transaction', async () => {
  let called=false;
  const controller=createPostgresReportWriteController({connect:async()=>{called=true;}});
  const res=response();
  await controller.createLaporan({user:{id_user:4},body:{jenis:'hilang'}},res);
  assert.equal(res.code,400);
  assert.equal(called,false);
});

test('does not store local upload filenames before Storage migration', async () => {
  let called=false;
  const controller=createPostgresReportWriteController({connect:async()=>{called=true;}});
  const res=response();
  await controller.createLaporan({
    user:{id_user:4},
    body:{jenis:'hilang',nama_barang:'Dompet',id_kategori:'1',id_lokasi:'2',waktu_kejadian:'2026-12-01T10:00:00Z',deskripsi:'Hitam'},
    files:[{filename:'local-upload.jpg'}]
  },res);
  assert.equal(res.code,503);
  assert.equal(called,false);
});

test('validates report id before update', async () => {
  let called=false;
  const controller=createPostgresReportWriteController({connect:async()=>{called=true;}});
  const res=response();
  await controller.updateLaporan({user:{id_user:4},params:{id:'abc'},body:{}},res);
  assert.equal(res.code,400);
  assert.equal(called,false);
});

test('requires authentication before cancellation', async () => {
  let called=false;
  const controller=createPostgresReportWriteController({connect:async()=>{called=true;}});
  const res=response();
  await controller.cancelLaporan({params:{id:'5'}},res);
  assert.equal(res.code,401);
  assert.equal(called,false);
});

test('maps handoff confirmation to the PostgreSQL repository',async()=>{
 const client={async query(sql){if(sql.includes('SELECT id_user, nama_barang'))return{rows:[{id_user:4,nama_barang:'Dompet',status:'siap_diambil',konfirmasi_penemu:false,konfirmasi_pemilik:false}]};if(sql.includes('SELECT id_user FROM public.klaim'))return{rows:[{id_user:8}]};return{rows:[],rowCount:1};},release(){}};
 const pool={connect:async()=>client};
 const controller=createPostgresReportWriteController(pool);const res=response();
 await controller.konfirmasiSerahTerima({user:{id_user:4,nama:'Tegar'},params:{id:'5'}},res);
 assert.equal(res.code,200);assert.equal(res.body.selesai,false);
});
test('cleans uploaded report photos when form validation fails', async () => {
  const deleted=[];
  const storage={deleteObject:async item=>deleted.push(item)};
  const controller=createPostgresReportWriteController({connect:async()=>{throw new Error('database must not be reached');}},{storage});
  const res=response();
  await controller.createLaporan({user:{id_user:4},body:{jenis:'hilang'},files:[{storageKey:'reports/4/photo.jpg'}]},res);
  assert.equal(res.code,400);
  assert.deepEqual(deleted,[{bucket:'findcampus-public-media',key:'reports/4/photo.jpg'}]);
});

