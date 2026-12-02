const REQUIRED_TABLES=['users','kategori','lokasi','laporan','verifikasi','klaim','notifikasi','chat','laporan_abuse'];
const REQUIRED_BUCKETS=['findcampus-public-media','findcampus-private-evidence','findcampus-private-chat'];
function inspectEnvironment(env=process.env){
 const databaseUrl=env.SUPABASE_DB_URL||env.DATABASE_URL;
 const checks=[
  {name:'PostgreSQL connection URL',ok:Boolean(databaseUrl)},
  {name:'JWT secret (minimum 32 characters)',ok:typeof env.JWT_SECRET==='string'&&env.JWT_SECRET.length>=32},
  {name:'Supabase project URL',ok:Boolean(env.SUPABASE_URL||env.SUPABASE_URL_PUBLIC)},
  {name:'Supabase service role key',ok:Boolean(env.SUPABASE_SERVICE_ROLE_KEY)},
  {name:'Frontend origin allowlist',ok:Boolean(env.FRONTEND_URLS||env.FRONTEND_URL)},
  {name:'SMTP credentials',ok:Boolean(env.SMTP_USER&&env.SMTP_PASS)},
  {name:'Production mode',ok:env.NODE_ENV==='production'}
 ];
 return{databaseUrl,checks,ready:checks.every(x=>x.ok)};
}
async function inspectDatabase(pool){
 const [tables,buckets,objects]=await Promise.all([
  pool.query("SELECT c.relname AS name,c.relrowsecurity AS rls_enabled FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relname=ANY($1::text[])",[REQUIRED_TABLES]),
  pool.query("SELECT id,public FROM storage.buckets WHERE id=ANY($1::text[])",[REQUIRED_BUCKETS]),
  pool.query("SELECT bucket_id,COUNT(*)::integer AS count FROM storage.objects WHERE bucket_id=ANY($1::text[]) GROUP BY bucket_id",[REQUIRED_BUCKETS])
 ]);
 const tableMap=new Map(tables.rows.map(row=>[row.name,row]));
 const bucketMap=new Map(buckets.rows.map(row=>[row.id,row]));
 const objectMap=new Map(objects.rows.map(row=>[row.bucket_id,Number(row.count)]));
 return{
  tables:REQUIRED_TABLES.map(name=>({name,exists:tableMap.has(name),rlsEnabled:tableMap.get(name)?.rls_enabled===true})),
  buckets:REQUIRED_BUCKETS.map(name=>({name,exists:bucketMap.has(name),public:bucketMap.get(name)?.public===true,visibilityCorrect:bucketMap.has(name)&&bucketMap.get(name).public===(name==='findcampus-public-media'),objects:objectMap.get(name)||0}))
 };
}
async function main(){
 const env=inspectEnvironment();
 console.log('FindCampus PostgreSQL readiness (environment values are never displayed)');
 for(const check of env.checks)console.log((check.ok?'[OK] ':'[MISSING] ')+check.name);
 if(!env.databaseUrl){console.error('Readiness blocked: PostgreSQL URL is missing.');process.exitCode=1;return;}
 const {Pool}=require('pg');
 const pool=new Pool({connectionString:env.databaseUrl,ssl:{rejectUnauthorized:true},connectionTimeoutMillis:10000});
 try{
  await pool.query('SELECT 1');
  const db=await inspectDatabase(pool);
  for(const table of db.tables)console.log((table.exists&&table.rlsEnabled?'[OK] ':'[MISSING/REVIEW] ')+ 'table '+table.name+' (RLS '+(table.rlsEnabled?'enabled':'not enabled')+')');
  for(const bucket of db.buckets)console.log((bucket.exists&&bucket.visibilityCorrect?'[OK] ':'[MISSING/REVIEW] ')+'bucket '+bucket.name+' ('+bucket.objects+' objects)');
  const databaseReady=db.tables.every(x=>x.exists&&x.rlsEnabled)&&db.buckets.every(x=>x.exists&&x.visibilityCorrect);
  if(!env.ready||!databaseReady){console.error('Readiness blocked: complete the missing checks before deployment.');process.exitCode=1;return;}
  console.log('Configuration and schema checks passed. Media object counts are informational; they are not a deployment approval.');
 }catch(error){
  console.error('Readiness check failed:',error.code||'DATABASE_ERROR');
  process.exitCode=1;
 }finally{await pool.end();}
}
if(require.main===module)main();
module.exports={REQUIRED_TABLES,REQUIRED_BUCKETS,inspectEnvironment,inspectDatabase};
