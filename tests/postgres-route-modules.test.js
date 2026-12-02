const test=require('node:test');const assert=require('node:assert/strict');const {createPostgresRouteModules,createMemoryUpload}=require('../backend/routes/postgresRouteModules');
test('requires PostgreSQL and Storage dependencies',()=>assert.throws(()=>createPostgresRouteModules({}),/wajib/));
test('creates all PostgreSQL route modules without opening a database connection',()=>{
 const pool={query:async()=>({rows:[]}),connect:async()=>({query:async()=>({rows:[]}),release(){}})};
 const storage={uploadBuffer:async()=>{},createSignedUrl:async()=>'',publicUrl:()=>''};
 const modules=createPostgresRouteModules({pool,storage,sendOtp:async()=>{},getJwtSecret:()=> 'x'.repeat(40)});
 for(const key of ['authRoutes','masterRoutes','laporanRoutes','klaimRoutes','notificationRoutes','chatRoutes','profileRoutes','adminRoutes'])assert.ok(modules[key]);
});
test('builds an Express-compatible memory upload middleware',()=>{const middleware=createMemoryUpload({field:'files',many:true});assert.equal(typeof middleware,'function');});
