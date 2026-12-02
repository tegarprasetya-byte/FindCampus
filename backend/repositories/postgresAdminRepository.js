const {withTransaction}=require('../config/pgTransaction');
const {hitungSkor,SKOR_MINIMAL}=require('../utils/matcherCore');
const ACTIVE=['dipublikasikan','proses_klaim'];

async function getDashboard(pool){
 const [view,users,lateUsers,lateReports,lateClaims]=await Promise.all([
  pool.query('SELECT * FROM public.v_dashboard LIMIT 1'),
  pool.query("SELECT COUNT(*)::integer AS total FROM public.users WHERE role <> 'admin' AND status_verifikasi = 'menunggu'"),
  pool.query("SELECT COUNT(*)::integer AS total FROM public.users WHERE role <> 'admin' AND status_verifikasi = 'menunggu' AND email_terverifikasi = TRUE AND status_akun='aktif' AND COALESCE(menunggu_sejak,created_at) <= CURRENT_TIMESTAMP - INTERVAL '30 minutes'"),
  pool.query("SELECT COUNT(*)::integer AS total FROM public.laporan WHERE status='menunggu_verifikasi' AND tanggal_laporan <= CURRENT_TIMESTAMP - INTERVAL '24 hours'"),
  pool.query("SELECT COUNT(*)::integer AS total FROM public.klaim WHERE status_klaim='menunggu' AND tanggal_klaim <= CURRENT_TIMESTAMP - INTERVAL '24 hours'")
 ]);
 return {...(view.rows[0]||{}),total_user_menunggu:Number(users.rows[0]?.total||0),
  terlambat:{akun:Number(lateUsers.rows[0]?.total||0),laporan:Number(lateReports.rows[0]?.total||0),klaim:Number(lateClaims.rows[0]?.total||0)},
  batas_menit:{akun:30,laporan:1440,klaim:1440}};
}
async function listPendingReports(pool,lateAfter=30){
 const r=await pool.query(`SELECT l.id_laporan,l.nama_barang,l.jenis_laporan AS jenis,l.waktu AS waktu_kejadian,l.deskripsi,
 loc.nama_lokasi,l.detail_lokasi,u.nama AS nama_pelapor,u.status_verifikasi AS status_verifikasi_pelapor,
 FLOOR(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP-l.tanggal_laporan))/60)::integer AS menunggu_menit
 FROM public.laporan l JOIN public.lokasi loc ON l.id_lokasi=loc.id_lokasi JOIN public.users u ON u.id_user=l.id_user
 WHERE l.status='menunggu_verifikasi' ORDER BY l.id_laporan ASC`);
 return r.rows.map(row=>({...row,jenis:String(row.jenis).toLowerCase(),terlambat:Number(row.menunggu_menit)>=lateAfter}));
}
async function verifyReport(pool,{reportId,adminId,decision,reason}){
 if(!['setujui','tolak'].includes(decision))return{error:'INVALID_DECISION'};
 if(decision==='tolak'&&!String(reason||'').trim())return{error:'REASON_REQUIRED'};
 return withTransaction(pool,async client=>{
  const locked=await client.query('SELECT id_user,nama_barang,status,jenis_laporan,id_kategori,id_lokasi,deskripsi,waktu FROM public.laporan WHERE id_laporan=$1 FOR UPDATE',[reportId]);
  const row=locked.rows[0];if(!row)return{error:'NOT_FOUND'};if(row.status!=='menunggu_verifikasi')return{error:'ALREADY_REVIEWED'};
  const approved=decision==='setujui',note=approved?'Laporan telah diverifikasi dan disetujui oleh Admin.':reason.trim();
  await client.query(approved?"UPDATE public.laporan SET status='dipublikasikan',tanggal_publikasi=CURRENT_TIMESTAMP,alasan_tolak=NULL WHERE id_laporan=$1":"UPDATE public.laporan SET status='ditolak',alasan_tolak=$1 WHERE id_laporan=$2",approved?[reportId]:[note,reportId]);
  await client.query('INSERT INTO public.verifikasi (id_laporan,id_admin,status_verifikasi,catatan) VALUES ($1,$2,$3,$4)',[reportId,adminId,approved?'disetujui':'ditolak',note]);
  await client.query('INSERT INTO public.notifikasi (id_user,judul,pesan,id_laporan) VALUES ($1,$2,$3,$4)',[row.id_user,approved?'Laporan disetujui':'Laporan ditolak',approved?'Laporan "'+row.nama_barang+'" sudah dipublikasikan.':'Laporan "'+row.nama_barang+'" ditolak. Alasan: '+note,reportId]);
  if(approved){
   const opposite=row.jenis_laporan==='Hilang'?'Ditemukan':'Hilang';
   const candidates=await client.query(`SELECT id_laporan,id_user,id_kategori,id_lokasi,nama_barang,deskripsi,waktu FROM public.laporan
    WHERE status=ANY($1::text[]) AND jenis_laporan=$2 AND id_user<>$3 AND id_laporan<>$4 ORDER BY id_laporan DESC LIMIT 200`,[ACTIVE,opposite,row.id_user,reportId]);
   const matches=candidates.rows.map(c=>({...c,skor:hitungSkor(row,c)}))
    .filter(c=>c.id_kategori===row.id_kategori||c.skor>=SKOR_MINIMAL)
    .sort((a,b)=>b.skor-a.skor||b.id_laporan-a.id_laporan).slice(0,3);
   for(const match of matches){
    const pct=Math.min(100,Math.round(match.skor/120*100));
    await client.query('INSERT INTO public.notifikasi (id_user,judul,pesan,id_laporan) VALUES ($1,$2,$3,$4)',[row.id_user,'Kemungkinan barang cocok','Laporan Anda "'+row.nama_barang+'" mungkin cocok dengan laporan "'+match.nama_barang+'" (kemiripan '+pct+'%). Silakan periksa.',match.id_laporan]);
    await client.query('INSERT INTO public.notifikasi (id_user,judul,pesan,id_laporan) VALUES ($1,$2,$3,$4)',[match.id_user,'Kemungkinan barang cocok','Laporan Anda "'+match.nama_barang+'" mungkin cocok dengan laporan baru "'+row.nama_barang+'" (kemiripan '+pct+'%). Silakan periksa.',reportId]);
   }
  }
  return{success:true,reportId:Number(reportId),decision};
 });
}
async function takedownReport(pool,{reportId,adminId,reason}){
 if(!String(reason||'').trim())return{error:'REASON_REQUIRED'};
 return withTransaction(pool,async client=>{
  const locked=await client.query('SELECT id_user,nama_barang,status FROM public.laporan WHERE id_laporan=$1 FOR UPDATE',[reportId]);
  const row=locked.rows[0];if(!row)return{error:'NOT_FOUND'};if(!ACTIVE.includes(row.status))return{error:'NOT_ACTIVE'};
  await client.query("UPDATE public.laporan SET status='ditolak',alasan_tolak=$1 WHERE id_laporan=$2",[reason.trim(),reportId]);
  await client.query("INSERT INTO public.verifikasi (id_laporan,id_admin,status_verifikasi,catatan) VALUES ($1,$2,'ditolak',$3)",[reportId,adminId,'Takedown oleh Admin: '+reason.trim()]);
  const claims=await client.query("SELECT id_klaim,id_user FROM public.klaim WHERE id_laporan=$1 AND status_klaim='menunggu' FOR UPDATE",[reportId]);
  for(const claim of claims.rows){
   await client.query("UPDATE public.klaim SET status_klaim='ditolak',alasan_penolakan='Laporan diturunkan oleh Admin.',id_admin=$1,verified_at=CURRENT_TIMESTAMP WHERE id_klaim=$2",[adminId,claim.id_klaim]);
   await client.query('INSERT INTO public.notifikasi (id_user,judul,pesan,id_laporan) VALUES ($1,$2,$3,$4)',[claim.id_user,'Klaim dibatalkan','Laporan "'+row.nama_barang+'" diturunkan oleh Admin sehingga klaim Anda dibatalkan.',reportId]);
  }
  await client.query('INSERT INTO public.notifikasi (id_user,judul,pesan,id_laporan) VALUES ($1,$2,$3,$4)',[row.id_user,'Laporan diturunkan Admin','Laporan "'+row.nama_barang+'" diturunkan oleh Admin. Alasan: '+reason.trim(),reportId]);
  return{success:true};
 });
}
async function listUsers(pool,lateAfter=30){
 const r=await pool.query(`SELECT id_user,nama,email,role AS tipe,no_hp,status_akun,status_verifikasi,
 (kartu_identitas IS NOT NULL) AS punya_kartu,created_at,
 FLOOR(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP-COALESCE(menunggu_sejak,created_at)))/60)::integer AS menunggu_menit
 FROM public.users ORDER BY (status_verifikasi='menunggu' AND role<>'admin' AND email_terverifikasi=TRUE) DESC,
 CASE WHEN status_verifikasi='menunggu' AND role<>'admin' AND email_terverifikasi=TRUE THEN COALESCE(menunggu_sejak,created_at) END ASC,id_user DESC`);
 return r.rows.map(row=>{const{menunggu_menit,email_terverifikasi,...rest}=row;const pending=row.status_verifikasi==='menunggu'&&row.tipe!=='admin'&&row.email_terverifikasi;return pending?{...rest,menunggu_menit,terlambat:Number(menunggu_menit)>=lateAfter}:rest;});
}
async function updateUserStatus(pool,{userId,status,actorId}){
 if(!['aktif','nonaktif'].includes(status))return{error:'INVALID_STATUS'};
 if(Number(userId)===Number(actorId))return{error:'SELF_UPDATE'};
 const r=await pool.query('UPDATE public.users SET status_akun=$1 WHERE id_user=$2 RETURNING id_user',[status,userId]);
 return r.rowCount?{success:true}:{error:'NOT_FOUND'};
}
async function verifyUser(pool,{userId,status}){
 if(!['terverifikasi','ditolak'].includes(status))return{error:'INVALID_STATUS'};
 return withTransaction(pool,async client=>{
  const r=await client.query("UPDATE public.users SET status_verifikasi=$1 WHERE id_user=$2 AND role<>'admin' RETURNING id_user,nama",[status,userId]);
  if(!r.rows[0])return{error:'NOT_FOUND'};
  await client.query('INSERT INTO public.notifikasi (id_user,judul,pesan) VALUES ($1,$2,$3)',[userId,status==='terverifikasi'?'Identitas terverifikasi':'Verifikasi identitas ditolak',status==='terverifikasi'?'Kartu identitas Anda telah diverifikasi oleh Admin.':'Kartu identitas Anda ditolak. Hubungi Admin untuk informasi lebih lanjut.']);
  return{success:true};
 });
}
async function addMaster(pool,table,column,name){
 if(!['kategori','lokasi'].includes(table))throw new TypeError('Tabel master tidak diizinkan.');
 const col=table==='kategori'?'nama_kategori':'nama_lokasi';
 const result=await pool.query('INSERT INTO public.'+table+' ('+col+') VALUES ($1) RETURNING *',[name.trim()]);
 return result.rows[0];
}
async function deleteMaster(pool,table,id){
 if(!['kategori','lokasi'].includes(table))throw new TypeError('Tabel master tidak diizinkan.');
 const col=table==='kategori'?'id_kategori':'id_lokasi';
 const result=await pool.query('DELETE FROM public.'+table+' WHERE '+col+'=$1',[id]);
 return result.rowCount;
}
async function createAbuse(pool,{reportId,reporterId,reason}){
 if(!String(reason||'').trim())return{error:'REASON_REQUIRED'};
 return withTransaction(pool,async client=>{
  let targetId=null;
  if(reportId){const r=await client.query('SELECT id_user FROM public.laporan WHERE id_laporan=$1',[reportId]);if(!r.rows[0])return{error:'REPORT_NOT_FOUND'};targetId=r.rows[0].id_user;}
  const r=await client.query("INSERT INTO public.laporan_abuse (id_pelapor,id_laporan,id_terlapor,alasan,status) VALUES ($1,$2,$3,$4,'baru') RETURNING id_abuse",[reporterId,reportId||null,targetId,reason.trim()]);
  return{success:true,id_abuse:r.rows[0]?.id_abuse};
 });
}
async function listAbuse(pool){
 const r=await pool.query(`SELECT a.id_abuse,a.id_laporan,a.alasan,a.status,a.created_at,u1.nama AS nama_pelapor,
 u2.nama AS nama_terlapor,l.nama_barang,l.status AS status_laporan
 FROM public.laporan_abuse a JOIN public.users u1 ON a.id_pelapor=u1.id_user
 LEFT JOIN public.users u2 ON a.id_terlapor=u2.id_user LEFT JOIN public.laporan l ON a.id_laporan=l.id_laporan
 ORDER BY (a.status='selesai') ASC,a.created_at DESC`);
 return r.rows;
}
async function updateAbuse(pool,id,status){
 if(!['ditinjau','selesai'].includes(status))return{error:'INVALID_STATUS'};
 const r=await pool.query('UPDATE public.laporan_abuse SET status=$1 WHERE id_abuse=$2 RETURNING id_abuse',[status,id]);
 return r.rowCount?{success:true}:{error:'NOT_FOUND'};
}
async function listCategories(pool){const r=await pool.query('SELECT * FROM public.kategori ORDER BY id_kategori ASC');return r.rows;}
async function listLocations(pool){const r=await pool.query('SELECT * FROM public.lokasi ORDER BY nama_lokasi ASC');return r.rows;}
module.exports={getDashboard,listPendingReports,verifyReport,takedownReport,listUsers,updateUserStatus,verifyUser,addMaster,deleteMaster,createAbuse,listAbuse,updateAbuse,listCategories,listLocations};
