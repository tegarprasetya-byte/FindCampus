const cronDefault=require('node-cron');
const {archiveOldReports,sendQueueReminders}=require('../repositories/postgresCronRepository');
function initPostgresCron(pool,cron=cronDefault,logger=console){
 if(!pool||typeof pool.query!=='function'||typeof pool.connect!=='function')throw new TypeError('PostgreSQL pool wajib diberikan.');
 const archiver=cron.schedule('0 0 * * *',async()=>{try{const count=await archiveOldReports(pool);logger.log('[Cron PG] Laporan diarsipkan: '+count);}catch(error){logger.error('[Cron PG] Pengarsipan gagal:',error.message);}},{timezone:'Asia/Jakarta'});
 const reminders=cron.schedule('*/10 * * * *',async()=>{try{const counts=await sendQueueReminders(pool);if(counts.akun||counts.laporan||counts.klaim)logger.log('[Cron PG] Pengingat antrean:',counts);}catch(error){logger.error('[Cron PG] Pengingat antrean gagal:',error.message);}},{timezone:'Asia/Jakarta'});
 return {archiver,reminders};
}
module.exports=initPostgresCron;
