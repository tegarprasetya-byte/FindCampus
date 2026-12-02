const {withTransaction}=require('../config/pgTransaction');
const QUEUES=[
 {key:'akun',table:'users',where:"role<>'admin' AND status_verifikasi='menunggu' AND email_terverifikasi=TRUE AND status_akun='aktif'",time:'COALESCE(menunggu_sejak,created_at)',minutes:30,message:n=>n+' akun baru menunggu verifikasi lebih dari 30 menit.'},
 {key:'laporan',table:'laporan',where:"status='menunggu_verifikasi'",time:'tanggal_laporan',minutes:1440,message:n=>n+' laporan menunggu verifikasi lebih dari 24 jam.'},
 {key:'klaim',table:'klaim',where:"status_klaim='menunggu'",time:'tanggal_klaim',minutes:1440,message:n=>n+' klaim menunggu verifikasi lebih dari 24 jam.'}
];
async function archiveOldReports(pool){
 const r=await pool.query("UPDATE public.laporan SET status='diarsipkan' WHERE status='dipublikasikan' AND tanggal_publikasi IS NOT NULL AND tanggal_publikasi<=CURRENT_TIMESTAMP-INTERVAL '3 months' RETURNING id_laporan");
 return r.rowCount;
}
async function sendQueueReminders(pool){
 return withTransaction(pool,async client=>{
  const counts={akun:0,laporan:0,klaim:0};
  for(const queue of QUEUES){
   const sql='UPDATE public.'+queue.table+' SET pengingat_dikirim=CURRENT_TIMESTAMP WHERE '+queue.where+' AND '+queue.time+'<=CURRENT_TIMESTAMP-($1*INTERVAL \'1 minute\') AND (pengingat_dikirim IS NULL OR pengingat_dikirim<=CURRENT_TIMESTAMP-INTERVAL \'6 hours\') RETURNING 1';
   const r=await client.query(sql,[queue.minutes]);counts[queue.key]=r.rowCount;
  }
  const admins=await client.query("SELECT id_user FROM public.users WHERE role='admin' AND status_akun='aktif'");
  for(const queue of QUEUES){
   if(!counts[queue.key])continue;
   for(const admin of admins.rows)await client.query('INSERT INTO public.notifikasi (id_user,judul,pesan) VALUES ($1,$2,$3)',[admin.id_user,'Antrean verifikasi terlambat',queue.message(counts[queue.key])]);
  }
  return counts;
 });
}
module.exports={archiveOldReports,sendQueueReminders,QUEUES};
