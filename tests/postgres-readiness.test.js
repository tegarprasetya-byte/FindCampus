const test=require('node:test');
const assert=require('node:assert/strict');
const {REQUIRED_TABLES,REQUIRED_BUCKETS,inspectEnvironment,inspectDatabase}=require('../scripts/check-postgres-readiness');
test('environment check does not expose values and requires production prerequisites',()=>{
 const env=inspectEnvironment({NODE_ENV:'production',SUPABASE_DB_URL:'postgres://secret',JWT_SECRET:'x'.repeat(32),SUPABASE_URL:'https://example.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'secret',FRONTEND_URLS:'https://example.pages.dev',SMTP_USER:'user',SMTP_PASS:'pass'});
 assert.equal(env.ready,true);
 assert.equal(env.checks.length,7);
 assert.equal(env.databaseUrl,'postgres://secret');
});
test('environment check blocks missing JWT and SMTP settings',()=>{
 const env=inspectEnvironment({NODE_ENV:'production',SUPABASE_DB_URL:'postgres://db'});
 assert.equal(env.ready,false);
 assert.equal(env.checks.find(x=>x.name.startsWith('JWT')).ok,false);
 assert.equal(env.checks.find(x=>x.name==='SMTP credentials').ok,false);
});
test('database readiness reports missing tables, RLS and buckets without mutation',async()=>{
 const pool={async query(sql,params){
  if(sql.includes('pg_class'))return{rows:[{name:'users',rls_enabled:true},{name:'laporan',rls_enabled:false}]};
  if(sql.includes('storage.buckets'))return{rows:[{id:'findcampus-public-media',public:true},{id:'findcampus-private-evidence',public:false},{id:'findcampus-private-chat',public:false}]};
  if(sql.includes('storage.objects'))return{rows:[{bucket_id:'findcampus-public-media',count:0}]};
  throw new Error('Unexpected query');
 }};
 const result=await inspectDatabase(pool);
 assert.equal(result.tables.length,REQUIRED_TABLES.length);
 assert.equal(result.tables.find(x=>x.name==='users').rlsEnabled,true);
 assert.equal(result.tables.find(x=>x.name==='laporan').rlsEnabled,false);
 assert.equal(result.tables.filter(x=>!x.exists).length,7);
 assert.equal(result.buckets.length,REQUIRED_BUCKETS.length);
 assert.equal(result.buckets.find(x=>x.name==='findcampus-private-evidence').exists,true);
 assert.equal(result.buckets.find(x=>x.name==='findcampus-public-media').visibilityCorrect,true);
 assert.equal(result.buckets.find(x=>x.name==='findcampus-private-evidence').visibilityCorrect,true);
 assert.equal(result.buckets.find(x=>x.name==='findcampus-private-chat').exists,true);
 assert.equal(result.buckets.find(x=>x.name==='findcampus-private-chat').visibilityCorrect,true);
});
