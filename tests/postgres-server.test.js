const test=require('node:test');const assert=require('node:assert/strict');const express=require('express');const {createPostgresServer}=require('../backend/server.postgres');
test('requires a ready PostgreSQL runtime',()=>assert.throws(()=>createPostgresServer({}),/runtime wajib/));
test('creates PostgreSQL API server and attaches realtime chat handlers',()=>{
 const router=()=>express.Router();
 let attached=0;
 const runtime={pool:{query:async()=>({rows:[{ok:1}]})},attachSocket(io){attached++;assert.equal(typeof io.use,'function');assert.equal(typeof io.on,'function');},routes:{authRoutes:router(),masterRoutes:router(),laporanRoutes:router(),klaimRoutes:router(),notificationRoutes:router(),chatRoutes:router(),adminRoutes:router(),profileRoutes:router()}};
 const server=createPostgresServer({runtime,allowedOrigins:['https://findcampus.pages.dev']});
 assert.ok(server.app);assert.ok(server.server);assert.ok(server.io);
 assert.equal(typeof server.app,'function');
 assert.equal(attached,1);
});

test('allows credentialed preflight only from configured frontend origins',async()=>{
 const router=()=>express.Router();
 const runtime={pool:{query:async()=>({rows:[{ok:1}]})},attachSocket(){},routes:{authRoutes:router(),masterRoutes:router(),laporanRoutes:router(),klaimRoutes:router(),notificationRoutes:router(),chatRoutes:router(),adminRoutes:router(),profileRoutes:router()}};
 const instance=createPostgresServer({runtime,allowedOrigins:['https://findcampus.pages.dev']});
 await new Promise((resolve,reject)=>{instance.server.once('error',reject);instance.server.listen(0,'127.0.0.1',resolve);});
 const address=instance.server.address();
 const base='http://127.0.0.1:'+address.port;
 try{
  const allowed=await fetch(base+'/api/auth/me',{method:'OPTIONS',headers:{Origin:'https://findcampus.pages.dev','Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'authorization,content-type'}});
  assert.equal(allowed.status,204);
  assert.equal(allowed.headers.get('access-control-allow-origin'),'https://findcampus.pages.dev');
  assert.equal(allowed.headers.get('access-control-allow-credentials'),'true');
  const blocked=await fetch(base+'/api/auth/me',{method:'OPTIONS',headers:{Origin:'https://untrusted.example','Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'authorization'}});
  assert.equal(blocked.status,403);
 }finally{
  await new Promise(resolve=>instance.server.close(resolve));
 }
});

test('production startup rejects missing critical secrets without exposing their values',()=>{
 const {validateProductionEnvironment}=require('../backend/server.postgres');
 assert.throws(()=>validateProductionEnvironment({NODE_ENV:'production'}),/SUPABASE_DB_URL/);
});
test('production startup accepts complete secure origins and required credentials',()=>{
 const {validateProductionEnvironment}=require('../backend/server.postgres');
 assert.deepEqual(validateProductionEnvironment({
  NODE_ENV:'production',
  SUPABASE_DB_URL:'postgresql://user:pass@db.example:5432/postgres',
  SUPABASE_URL:'https://project.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY:'server-only-secret',
  JWT_SECRET:'x'.repeat(40),
  SMTP_USER:'mailer@example.com',
  SMTP_PASS:'mailer-secret',
  FRONTEND_URLS:'https://findcampus.pages.dev,https://findcampus.example.edu'
 }),[]);
});
test('production startup rejects insecure frontend origins and JSON mail mode',()=>{
 const {validateProductionEnvironment}=require('../backend/server.postgres');
 assert.throws(()=>validateProductionEnvironment({
  NODE_ENV:'production',
  SUPABASE_DB_URL:'postgresql://user:pass@db.example:5432/postgres',
  SUPABASE_URL:'https://project.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY:'server-only-secret',
  JWT_SECRET:'x'.repeat(40),
  SMTP_USER:'mailer@example.com',
  SMTP_PASS:'mailer-secret',
  FRONTEND_URLS:'http://findcampus.pages.dev/path',
  MAIL_MODE:'json'
 }),/FRONTEND_URLS/);
});

test('production startup rejects non-PostgreSQL database URLs',()=>{
 const {validateProductionEnvironment}=require('../backend/server.postgres');
 assert.throws(()=>validateProductionEnvironment({
  NODE_ENV:'production',
  SUPABASE_DB_URL:'https://not-a-postgres-database.example',
  SUPABASE_URL:'https://project.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY:'server-only-secret',
  JWT_SECRET:'x'.repeat(40),
  SMTP_USER:'mailer@example.com',
  SMTP_PASS:'mailer-secret',
  FRONTEND_URLS:'https://findcampus.pages.dev'
 }),/connection string PostgreSQL/);
});

test('runtime shutdown stops cron jobs, closes Socket.IO and releases the pool',async()=>{
 const {closePostgresRuntime}=require('../backend/server.postgres');
 const calls=[];
 const runtime={
  cronJobs:{archiver:{stop(){calls.push('archiver');}},reminders:{stop(){calls.push('reminders');}}},
  pool:{async end(){calls.push('pool');}}
 };
 const instance={io:{close(callback){calls.push('socket');callback();}}};
 await closePostgresRuntime(instance,runtime);
 assert.deepEqual(calls,['archiver','reminders','socket','pool']);
});

test('rejects untrusted Origin on state-changing requests before route handling',async()=>{
 const router=()=>express.Router();
 const runtime={pool:{query:async()=>({rows:[{ok:1}]})},attachSocket(){},routes:{authRoutes:router(),masterRoutes:router(),laporanRoutes:router(),klaimRoutes:router(),notificationRoutes:router(),chatRoutes:router(),adminRoutes:router(),profileRoutes:router()}};
 const instance=createPostgresServer({runtime,allowedOrigins:['https://findcampus.pages.dev']});
 await new Promise((resolve,reject)=>{instance.server.once('error',reject);instance.server.listen(0,'127.0.0.1',resolve);});
 try{
  const response=await fetch('http://127.0.0.1:'+instance.server.address().port+'/api/auth/login',{method:'POST',headers:{Origin:'https://evil.example','Content-Type':'application/json'},body:'{}'});
  assert.equal(response.status,403);
  assert.equal((await response.json()).message,'Asal permintaan tidak diizinkan.');
 }finally{await new Promise(resolve=>instance.server.close(resolve));}
});

test('sets baseline API security headers and hides Express fingerprint',async()=>{
 const router=()=>express.Router();
 const runtime={pool:{query:async()=>({rows:[{ok:1}]})},attachSocket(){},routes:{authRoutes:router(),masterRoutes:router(),laporanRoutes:router(),klaimRoutes:router(),notificationRoutes:router(),chatRoutes:router(),adminRoutes:router(),profileRoutes:router()}};
 const instance=createPostgresServer({runtime,allowedOrigins:[]});
 await new Promise((resolve,reject)=>{instance.server.once('error',reject);instance.server.listen(0,'127.0.0.1',resolve);});
 try{
  const response=await fetch('http://127.0.0.1:'+instance.server.address().port+'/healthz');
  assert.equal(response.headers.get('x-powered-by'),null);
  assert.equal(response.headers.get('x-content-type-options'),'nosniff');
  assert.equal(response.headers.get('x-frame-options'),'DENY');
  assert.equal(response.headers.get('referrer-policy'),'no-referrer');
 }finally{await new Promise(resolve=>instance.server.close(resolve));}
});
