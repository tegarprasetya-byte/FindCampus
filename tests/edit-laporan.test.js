const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
function controller(report, affectedRows = 1, error = null) {
  const calls = [];
  const db = { query: async (sql, params) => {
    calls.push({sql, params});
    if (sql.startsWith('SELECT')) return [report ? [report] : []];
    if (error) throw error;
    return [{affectedRows}];
  }};
  const exports = {};
  vm.runInNewContext(read('backend/controllers/laporanController.js'), {
    require: name => name === '../config/db' ? db : name.endsWith('/validators') ?
      {toMysqlDateTime: s => s.replace('T',' ') + (s.length === 16 ? ':00' : '')} : {},
    exports, console
  });
  return {handler: exports.updateLaporan, calls};
}
const payload = {nama_barang:'Dompet baru',id_kategori:2,id_lokasi:3,detail_lokasi:'',waktu_kejadian:'2025-01-01T10:20:30+07:00',deskripsi:'Warna cokelat'};
const active = {id_user:7,status:'dipublikasikan',jenis_laporan:'Hilang'};
async function run(report, body=payload, user=7, count=1, error=null) {
  const {handler,calls}=controller(report,count,error);
  const res={status(n){this.code=n;return this},json(data){this.data=data;return this}};
  await handler({params:{id:'8'},user:{id_user:user},body},res);
  return {res,calls};
}
test('pemilik dapat mengedit laporan hilang aktif tanpa mengubah foto atau status',async()=>{
  const {res,calls}=await run(active);
  assert.equal(res.code,200);
  assert.match(calls[1].sql,/WHERE id_laporan = \? AND id_user = \? AND status = \? AND jenis_laporan = \?/);
  assert.doesNotMatch(calls[1].sql.split(' WHERE ')[0],/foto|status|tanggal_publikasi/);
  assert.ok(calls[1].params.includes('2025-01-01 10:20:30'));
  assert.ok(calls[1].params.includes(null));
});
test('bukan pemilik ditolak tanpa UPDATE',async()=>{const x=await run(active,payload,9);assert.equal(x.res.code,403);assert.equal(x.calls.length,1)});
for(const status of ['dikembalikan','diarsipkan','proses_klaim','siap_diambil']){
  test('edit ditolak pada status '+status,async()=>{const x=await run({...active,status});assert.equal(x.res.code,400);assert.equal(x.calls.length,1)});
}
test('barang temuan aktif ditolak',async()=>{assert.equal((await run({...active,jenis_laporan:'Ditemukan'})).res.code,400)});
test('laporan ditolak dapat diajukan ulang',async()=>{const x=await run({...active,status:'ditolak'},{nama_barang:'Perbaikan'});assert.equal(x.res.code,200);assert.match(x.calls[1].sql,/status = 'menunggu_verifikasi'/)});
test('validasi data dan waktu',async()=>{for(const change of [{nama_barang:' '},{id_lokasi:0},{deskripsi:''},{waktu_kejadian:'2025-02-30T10:00'},{waktu_kejadian:'2999-01-01T10:00'}])assert.equal((await run(active,{...payload,...change})).res.code,400)});
test('perubahan status serentak tidak mengedit laporan',async()=>{assert.equal((await run(active,payload,7,0)).res.code,409)});
test('kategori/lokasi tidak ada menghasilkan 400',async()=>{assert.equal((await run(active,payload,7,1,{code:'ER_NO_REFERENCED_ROW_2'})).res.code,400)});
test('form edit dan detail MySQL tersedia tanpa config Cloudflare',()=>{
  const html=read('frontend/beranda.html'),js=read('frontend/js/beranda.js');
  assert.match(html,/id="formEditLaporan"/);
  assert.match(js,/openEditLaporan\(\$\{item.id_laporan\}\)/);
  assert.match(js,/\/laporan\/update\/\$\{editLaporanId\}/);
  assert.match(read('backend/controllers/laporanController.js'),/l.id_kategori, l.id_lokasi, l.tanggal_laporan/);
  assert.doesNotMatch(html,/js\/config\.js/);
  new vm.Script(js);
});
test('spark hilang dari landing dan index',()=>{for(const p of ['frontend/landing.html','frontend/index.html','frontend/css/landing.css'])assert.doesNotMatch(read(p),/#i-spark|id="i-spark"|\.lp-spark/)});
test('SQL demo berisi dua hash bcrypt, tidak menggunakan password plaintext',()=>{
  const sql=read('database/findcampus.sql');
  for(const email of ['demo1@findcampus.example','demo2@findcampus.example'])assert.match(sql,new RegExp(email.replaceAll('.','\\.')+"', '\\$2b\\$12\\$"));
  assert.doesNotMatch(sql,/FC-Demo[12]!26/);
});
