const {createSupabaseStorageClient,ensureFindCampusBuckets}=require('../middleware/supabaseStorageUpload');
const {createPostgresRouteModules}=require('../routes/postgresRouteModules');
const initPostgresChatSocket=require('../sockets/postgresChatSocket');
const initPostgresCron=require('../utils/postgresCron');
const {createOtpSender}=require('../utils/postgresMailer');
const {createPostgresPool}=require('./postgresPool');

async function createPostgresRuntime({pool:providedPool,storage,sendOtp,io,cron,logger=console,getJwtSecret=()=>process.env.JWT_SECRET,ensureBuckets=true,poolFactory=createPostgresPool,allowedOrigins=(process.env.FRONTEND_URLS||process.env.FRONTEND_URL||'').split(',').map(value=>value.trim()).filter(Boolean)}={}){
 const ownsPool=!providedPool;
 const pool=providedPool||poolFactory();
 if(typeof pool.query!=='function'||typeof pool.connect!=='function')throw new TypeError('Pool PostgreSQL wajib diberikan.');
 let cronJobs;
 try{
  await pool.query('SELECT 1');
  const storageClient=storage||createSupabaseStorageClient();
  if(ensureBuckets)await ensureFindCampusBuckets(storageClient);
  const routes=createPostgresRouteModules({pool,storage:storageClient,sendOtp:sendOtp||createOtpSender(),getJwtSecret,allowedOrigins});
  const verifyToken=token=>require('jsonwebtoken').verify(token,getJwtSecret(),{algorithms:['HS256']});
  let socketAttached=false;
  function attachSocket(socketServer){
   if(!socketServer)throw new TypeError('Socket.IO server wajib diberikan.');
   if(socketAttached)return false;
   initPostgresChatSocket(socketServer,pool,{storage:storageClient,verifyToken,allowedOrigins});
   socketAttached=true;
   return true;
  }
  if(io)attachSocket(io);
  cronJobs=initPostgresCron(pool,cron,logger);
  return {pool,storage:storageClient,routes,get socketAttached(){return socketAttached;},attachSocket,cronJobs};
 }catch(error){
  cronJobs?.archiver?.stop?.();
  cronJobs?.reminders?.stop?.();
  if(ownsPool&&typeof pool.end==='function')await pool.end().catch(()=>{});
  throw error;
 }
}
function mountPostgresRuntime(app,runtime){
 if(!app||typeof app.use!=='function'||!runtime?.routes)throw new TypeError('Express app dan runtime PostgreSQL wajib diberikan.');
 const r=runtime.routes;
 app.use('/api/auth',r.authRoutes);
 app.use('/api/master',r.masterRoutes);
 app.use('/api/laporan',r.laporanRoutes);
 app.use('/api/klaim',r.klaimRoutes);
 app.use('/api/notifikasi',r.notificationRoutes);
 app.use('/api/chat',r.chatRoutes);
 app.use('/api/admin',r.adminRoutes);
 app.use('/api/profil',r.profileRoutes);
 return app;
}
module.exports={createPostgresRuntime,mountPostgresRuntime};
