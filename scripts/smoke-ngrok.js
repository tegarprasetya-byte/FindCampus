// Pengujian hanya terhadap database MySQL sementara dari GitHub Actions.
const assert = require('node:assert/strict');
const db = require('../backend/config/db');
const origin = 'http://127.0.0.1:' + (process.env.PORT || 3000);
async function request(path, options = {}, token) {
  const headers = {...options.headers};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (options.body && !(options.body instanceof FormData)) headers['Content-Type']='application/json';
  const res = await fetch(origin + '/api' + path, {...options, headers});
  return {status:res.status,data:await res.json()};
}
async function main() {
  if (process.env.CI !== 'true' || process.env.DB_NAME !== 'findcampus_ci') throw new Error('Smoke test hanya untuk database CI.');
  const login = async (email,password) => {
    const r = await request('/auth/login',{method:'POST',body:JSON.stringify({email,password})});
    assert.equal(r.status,200,r.data.message);
    assert.equal(r.data.user.tipe,'mahasiswa');
    return r.data.token;
  };
  const owner = await login('demo1@findcampus.example','FC-Demo1!26');
  const other = await login('demo2@findcampus.example','FC-Demo2!26');
  const form = new FormData();
  const data = {jenis:'hilang',nama_barang:'Dompet Uji CI',id_kategori:'1',id_lokasi:'1',detail_lokasi:'Perpustakaan',waktu_kejadian:'2025-01-01T10:00',deskripsi:'Dompet cokelat uji otomatis'};
  Object.entries(data).forEach(([k,v])=>form.set(k,v));
  const created = await request('/laporan/create',{method:'POST',body:form},owner);
  assert.equal(created.status,201,created.data.message);
  const id=created.data.data.id_laporan;
  assert.equal(created.data.data.status,'dipublikasikan');
  const detail=await request('/laporan/detail/'+id,{},owner);
  assert.equal(detail.status,200);
  assert.equal(detail.data.data.id_lokasi,1);
  assert.equal(detail.data.data.is_owner,true);
  const updated={nama_barang:'Dompet Uji Diperbarui',id_kategori:2,id_lokasi:3,detail_lokasi:'',waktu_kejadian:'2025-01-01T12:30:00+07:00',deskripsi:'Dompet biru'};
  const edit=(token)=>request('/laporan/update/'+id,{method:'PUT',body:JSON.stringify(updated)},token);
  assert.equal((await edit(other)).status,403);
  const result=await edit(owner);
  assert.equal(result.status,200,result.data.message);
  const [rows]=await db.query('SELECT nama_barang,id_lokasi,status,foto,detail_lokasi,DATE_FORMAT(waktu,"%Y-%m-%d %H:%i:%s") AS waktu FROM laporan WHERE id_laporan=?',[id]);
  assert.equal(rows[0].nama_barang,updated.nama_barang);
  assert.equal(rows[0].id_lokasi,3);
  assert.equal(rows[0].status,'dipublikasikan');
  assert.equal(rows[0].foto,null);
  assert.equal(rows[0].detail_lokasi,null);
  assert.equal(rows[0].waktu,'2025-01-01 12:30:00');
  const closed=await request('/laporan/ditemukan/'+id,{method:'PUT'},owner);
  assert.equal(closed.status,200,closed.data.message);
  assert.equal((await edit(owner)).status,400);
  console.log('MySQL smoke test: dua login demo, create, detail, edit, otorisasi, dan penyelesaian berhasil.');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.end());
