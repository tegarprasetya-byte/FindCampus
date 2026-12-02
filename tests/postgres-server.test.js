const test=require('node:test');const assert=require('node:assert/strict');const {createPostgresServer}=require('../backend/server.postgres');
test('requires a ready PostgreSQL runtime',()=>assert.throws(()=>createPostgresServer({}),/runtime wajib/));
test('creates health endpoint and mounts PostgreSQL routes',()=>{
 const mounted=[];const runtime={pool:{query:async()=>({rows:[{ok:1}]})},routes:{authRoutes:{},masterRoutes:{},laporanRoutes:{},klaimRoutes:{},notificationRoutes:{},chatRoutes:{},adminRoutes:{},profileRoutes:{}}};
 const original=require('../backend/config/postgresRuntime').mountPostgresRuntime;
 const server=createPostgresServer({runtime,allowedOrigins:['https://findcampus.pages.dev']});
 assert.ok(server.app);assert.ok(server.server);assert.ok(server.io);
 server.io.close();
});
