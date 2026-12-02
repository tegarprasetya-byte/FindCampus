const express=require('express');
const http=require('http');
const {Server}=require('socket.io');
const cors=require('cors');
const cookieParser=require('cookie-parser');
const {createPostgresRuntime,mountPostgresRuntime}=require('./config/postgresRuntime');

function validateProductionEnvironment(env=process.env){
 if(env.NODE_ENV!=='production')return [];
 const missing=[];
 const databaseUrl=env.SUPABASE_DB_URL||env.DATABASE_URL;
 if(!databaseUrl)missing.push('SUPABASE_DB_URL (atau DATABASE_URL)');
 else{
  try{const url=new URL(databaseUrl);if(!['postgres:','postgresql:'].includes(url.protocol)||!url.hostname)missing.push('SUPABASE_DB_URL harus berupa connection string PostgreSQL yang valid');}
  catch(_){missing.push('SUPABASE_DB_URL harus berupa connection string PostgreSQL yang valid');}
 }
 if(!env.SUPABASE_URL)missing.push('SUPABASE_URL');
 if(!env.SUPABASE_SERVICE_ROLE_KEY)missing.push('SUPABASE_SERVICE_ROLE_KEY');
 if(!env.JWT_SECRET||env.JWT_SECRET.length<32)missing.push('JWT_SECRET (minimal 32 karakter)');
 if(!env.SMTP_USER)missing.push('SMTP_USER');
 if(!env.SMTP_PASS)missing.push('SMTP_PASS');
 if(!(env.FRONTEND_URLS||env.FRONTEND_URL||'').trim())missing.push('FRONTEND_URLS');
 if(env.MAIL_MODE==='json')missing.push('MAIL_MODE tidak boleh json di production');
 if(env.SUPABASE_URL){
  try{const url=new URL(env.SUPABASE_URL);if(url.protocol!=='https:'||!url.hostname||url.pathname!=='/'||url.search||url.hash)missing.push('SUPABASE_URL harus berupa origin HTTPS tanpa path');}
  catch(_){missing.push('SUPABASE_URL harus berupa URL HTTPS yang valid');}
 }
 const origins=(env.FRONTEND_URLS||env.FRONTEND_URL||'').split(',').map(value=>value.trim()).filter(Boolean);
 for(const origin of origins){
  try{const url=new URL(origin);if(url.protocol!=='https:'||!url.hostname||url.origin!==origin||url.pathname!=='/'||url.search||url.hash)missing.push('FRONTEND_URLS harus berisi origin HTTPS tanpa path');}
  catch(_){missing.push('FRONTEND_URLS berisi origin yang tidak valid');}
 }
 if(missing.length)throw new Error('Konfigurasi production belum lengkap: '+[...new Set(missing)].join(', ')+'.');
 return [];
}

function createPostgresServer({runtime,allowedOrigins=(process.env.FRONTEND_URLS||process.env.FRONTEND_URL||'').split(',').map(x=>x.trim()).filter(Boolean)}={}){
 if(!runtime)throw new TypeError('PostgreSQL runtime wajib diberikan.');
 const app=express();
 app.disable('x-powered-by');
 app.set('query parser','simple');
 // Render terminates TLS at one trusted proxy; this preserves the real client IP for throttling.
 app.set('trust proxy',1);
 const server=http.createServer(app);
 server.headersTimeout=15000;
 server.requestTimeout=30000;
 server.keepAliveTimeout=5000;
 const corsOptions={
  origin(origin,callback){
   if(!origin||allowedOrigins.includes(origin))return callback(null,true);
   const error=new Error('Origin tidak diizinkan oleh CORS.');
   error.status=403;
   return callback(error);
  },
  credentials:true
 };
 const io=new Server(server,{cors:corsOptions,maxHttpBufferSize:64*1024,connectTimeout:10000,pingTimeout:20000,pingInterval:25000});
 if(typeof runtime.attachSocket==='function')runtime.attachSocket(io);
 app.use((req,res,next)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');if(process.env.NODE_ENV==='production')res.setHeader('Strict-Transport-Security','max-age=15552000; includeSubDomains');next();});
 app.use((req,res,next)=>{
  const method=String(req.method||'GET').toUpperCase();
  const origin=req.headers.origin;
  if(['POST','PUT','PATCH','DELETE'].includes(method)&&origin&&!allowedOrigins.includes(origin))return res.status(403).json({success:false,message:'Asal permintaan tidak diizinkan.'});
  return next();
 });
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
  const status=Number.isInteger(error.status)&&error.status>=400&&error.status<600?error.status:500;
  return res.status(status).json({success:false,message:status===400?'Permintaan tidak valid.':status===403?'Origin tidak diizinkan.':'Terjadi kesalahan pada server.'});
 });
 return {app,server,io};
}

async function closePostgresRuntime(instance,runtime){
 if(runtime){
  runtime.cronJobs?.archiver?.stop?.();
  runtime.cronJobs?.reminders?.stop?.();
 }
 if(instance?.io)await new Promise(resolve=>instance.io.close(()=>resolve()));
 else if(instance?.server?.listening)await new Promise(resolve=>instance.server.close(()=>resolve()));
 if(runtime?.pool&&typeof runtime.pool.end==='function')await runtime.pool.end();
}

async function startPostgresServer(){
 validateProductionEnvironment();
 let runtime;
 let instance;
 try{
  runtime=await createPostgresRuntime();
  instance=createPostgresServer({runtime});
  const port=Number(process.env.PORT||3000);
  await new Promise((resolve,reject)=>{
   const onError=error=>{instance.server.removeListener('listening',onListening);reject(error);};
   const onListening=()=>{instance.server.removeListener('error',onError);resolve();};
   instance.server.once('error',onError);
   instance.server.once('listening',onListening);
   instance.server.listen(port,'0.0.0.0');
  });
  console.log('[FindCampus] PostgreSQL API berjalan pada port '+port);
  let shutdownPromise;
  const shutdown=()=>shutdownPromise||(shutdownPromise=closePostgresRuntime(instance,runtime));
  process.once('SIGTERM',()=>shutdown().finally(()=>process.exit(0)));
  process.once('SIGINT',()=>shutdown().finally(()=>process.exit(0)));
  return {...instance,runtime,shutdown};
 }catch(error){
  await closePostgresRuntime(instance,runtime).catch(cleanupError=>console.error('[FindCampus] Pembersihan startup gagal:',cleanupError.message));
  throw error;
 }
}

if(require.main===module){
 startPostgresServer().catch(error=>{
  console.error('[FindCampus] Gagal memulai PostgreSQL API:',error.message);
  process.exitCode=1;
 });
}
module.exports={createPostgresServer,startPostgresServer,validateProductionEnvironment,closePostgresRuntime};
