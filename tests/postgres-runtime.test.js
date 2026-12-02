const test=require('node:test');const assert=require('node:assert/strict');const {createPostgresRuntime,mountPostgresRuntime}=require('../backend/config/postgresRuntime');
test('requires a PostgreSQL pool',async()=>{await assert.rejects(createPostgresRuntime({}),/Pool PostgreSQL/);});
test('mounts all PostgreSQL API modules under existing API prefixes',()=>{
 const mounted=[];const app={use(path,router){mounted.push(path);}};
 const routes={authRoutes:{},masterRoutes:{},laporanRoutes:{},klaimRoutes:{},notificationRoutes:{},chatRoutes:{},adminRoutes:{},profileRoutes:{}};
 mountPostgresRuntime(app,{routes});
 assert.deepEqual(mounted,['/api/auth','/api/master','/api/laporan','/api/klaim','/api/notifikasi','/api/chat','/api/admin','/api/profil']);
});
