const test=require('node:test');
const assert=require('node:assert/strict');
const {createPostgresProfileController,normalisasiHp}=require('../backend/controllers/postgresProfileController');
function response(){return{code:null,body:null,status(code){this.code=code;return this;},json(body){this.body=body;return this;}};}

test('normalizes Indonesian mobile numbers',()=>{
 assert.equal(normalisasiHp('+62 812-3456-7890'),'081234567890');
 assert.equal(normalisasiHp('021-123456'),null);
});
test('rejects unauthenticated profile read',async()=>{
 const c=createPostgresProfileController({query:async()=>({rows:[]})});const res=response();
 await c.getProfilSaya({},res);assert.equal(res.code,401);
});
test('returns 404 for invalid public profile id without querying database',async()=>{
 let called=false;const c=createPostgresProfileController({query:async()=>{called=true;return{rows:[]};}});const res=response();
 await c.getProfilPublik({params:{id:'0'}},res);assert.equal(res.code,400);assert.equal(called,false);
});
test('rejects local profile image before database write until Storage is ready',async()=>{
 let called=false;const c=createPostgresProfileController({query:async()=>{called=true;return{rows:[]};}});const res=response();
 await c.uploadFoto({user:{id_user:4},file:{filename:'local.jpg'}},res);assert.equal(res.code,503);assert.equal(called,false);
});
test('validates profile background preset',async()=>{
 let called=false;const c=createPostgresProfileController({query:async()=>{called=true;return{rows:[]};}});const res=response();
 await c.pilihLatarPreset({user:{id_user:4},body:{preset:'unexpected'}},res);assert.equal(res.code,400);assert.equal(called,false);
});

test('cleans uploaded profile photo when user record is missing',async()=>{
 const deleted=[];const storage={deleteObject:async item=>deleted.push(item)};
 const c=createPostgresProfileController({query:async()=>({rows:[]})},{storage});const res=response();
 await c.uploadFoto({user:{id_user:4},file:{storageKey:'profiles/4/new.jpg'}},res);
 assert.equal(res.code,404);assert.deepEqual(deleted,[{bucket:'findcampus-public-media',key:'profiles/4/new.jpg'}]);
});
test('cleans uploaded profile background when user record is missing',async()=>{
 const deleted=[];const storage={deleteObject:async item=>deleted.push(item)};
 const c=createPostgresProfileController({query:async()=>({rows:[]})},{storage});const res=response();
 await c.uploadLatar({user:{id_user:4},file:{storageKey:'profiles-backgrounds/4/new.jpg'}},res);
 assert.equal(res.code,404);assert.deepEqual(deleted,[{bucket:'findcampus-public-media',key:'profiles-backgrounds/4/new.jpg'}]);
});

test('own profile JSON preserves the frontend profile response contract',async()=>{
 const pool={async query(sql){
  if(sql.includes('FROM public.users'))return{rows:[{id_user:4,nama:'Pengguna',email:'u@unila.ac.id',tipe:'mahasiswa',no_hp:'081234567890',foto_profil:null,latar_profil:'preset:kampus',status_verifikasi:'terverifikasi',created_at:'2026-01-01'}]};
  if(sql.includes('COUNT(*) FILTER'))return{rows:[{hilang:2,temuan:1,selesai:1}]};
  if(sql.includes('status IN (\'proses_klaim\', \'siap_diambil\')'))return{rows:[{id_laporan:8,nama_barang:'Tas',jenis:'Ditemukan',status:'proses_klaim',foto:null}]};
  if(sql.includes('WHERE id_user = $1'))return{rows:[{id_laporan:7,nama_barang:'Dompet',jenis:'Hilang',status:'dikembalikan',foto:null,tanggal_laporan:'2026-01-01'}]};
  return{rows:[]};
 }};
 const controller=createPostgresProfileController(pool);
 const res=response();
 await controller.getProfilSaya({user:{id_user:4}},res);
 assert.equal(res.code,200);
 const data=res.body.data;
 for(const key of ['nama','email','tipe','foto_profil','latar_profil','statistik','aktivitas','riwayat','no_hp'])assert.ok(Object.hasOwn(data,key),'missing frontend field: '+key);
 assert.deepEqual(data.statistik,{hilang:2,temuan:1,selesai:1});
 assert.ok(Array.isArray(data.aktivitas));
 assert.ok(Array.isArray(data.riwayat));
});
