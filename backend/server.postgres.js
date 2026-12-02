const express=require('express');
const http=require('http');
const {Server}=require('socket.io');
const cors=require('cors');
const cookieParser=require('cookie-parser');
const {createPostgresRuntime,mountPostgresRuntime}=require('./config/postgresRuntime');

function createPostgresServer({runtime,allowedOrigins=(process.env.FRONTEND_URLS||process.env.FRONTEND_URL||'').split(',').map(x=>x.trim()).filter(Boolean)}={}){
 if(!runtime)throw new TypeError('PostgreSQL runtime wajib diberikan.');
 const app=express();
 const server=http.createServer(app);
 const corsOptions={
  origin(origin,callback){
   if(!origin||allowedOrigins.includes(origin))return callback(null,true);
   const error=new Error('Origin tidak diizinkan oleh CORS.');
   error.status=403;
   return callback(error);
  },
  credentials:true
 };
 const io=new Server(server,{cors:corsOptions});
 // The runtime is created before Socket.IO exists in the normal startup path.
 // Attach the realtime handlers here so production chat events are not silently skipped.
 if(typeof runtime.attachSocket==='function')runtime.attachSocket(io);
 app.use(cors(corsOptions));
 app.use(express.json({limit:'1mb'}));
 app.use(express.urlencoded({extended:true,limit:'1mb'}));
 app.use(cookieParser());
 app.get('/healthz',async(_req,res)=>{
  try{await runtime.pool.query('SELECT 1');return res.status(200).json({success:true,service:'findcampus-api',database:'postgresql'});}
  catch(_){return res.status(503).json({success:false,service:'findcampus-api',database:'unavailable'});}
 });
 mountPostgresRuntime(app,runtime);
 app.use('/api',(req,res)=>res.status(404).json({success:false,message:'Endpoint API tidak ditemukan.'}));
 app.use((error,_req,res,_next)=>{
  const status=error.status||500;
  return res.status(status).json({success:false,message:status===400?'Permintaan tidak valid.':'Terjadi kesalahan pada server.'});
 });
 return {app,server,io};
}

async function startPostgresServer(){
 const runtime=await createPostgresRuntime();
 const instance=createPostgresServer({runtime});
 const port=Number(process.env.PORT||3000);
 await new Promise((resolve,reject)=>{
  instance.server.once('error',reject);
  instance.server.listen(port,resolve);
 });
 console.log('[FindCampus] PostgreSQL API berjalan pada port '+port);
 const shutdown=async()=>{
  runtime.cronJobs?.archiver?.stop?.();
  runtime.cronJobs?.reminders?.stop?.();
  await new Promise(resolve=>instance.io.close(resolve));
  await runtime.pool.end();
 };
 process.once('SIGTERM',()=>shutdown().finally(()=>process.exit(0)));
 process.once('SIGINT',()=>shutdown().finally(()=>process.exit(0)));
 return {...instance,runtime};
}

if(require.main===module){
 startPostgresServer().catch(error=>{
  console.error('[FindCampus] Gagal memulai PostgreSQL API:',error.message);
  process.exitCode=1;
 });
}
module.exports={createPostgresServer,startPostgresServer};
