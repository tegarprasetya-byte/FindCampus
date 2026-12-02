const test=require('node:test');const assert=require('node:assert/strict');const {createPostgresRuntime,mountPostgresRuntime}=require('../backend/config/postgresRuntime');
test('requires a PostgreSQL connection string when no pool is injected',async()=>{await assert.rejects(createPostgresRuntime({}),/SUPABASE_DB_URL/);});
test('mounts all PostgreSQL API modules under existing API prefixes',()=>{
 const mounted=[];const app={use(path,router){mounted.push(path);}};
 const routes={authRoutes:{},masterRoutes:{},laporanRoutes:{},klaimRoutes:{},notificationRoutes:{},chatRoutes:{},adminRoutes:{},profileRoutes:{}};
 mountPostgresRuntime(app,{routes});
 assert.deepEqual(mounted,['/api/auth','/api/master','/api/laporan','/api/klaim','/api/notifikasi','/api/chat','/api/admin','/api/profil']);
});

test('initializes PostgreSQL runtime, checks database, ensures buckets and builds routes',async()=>{
 const calls=[],buckets=[];
 const pool={async query(sql){calls.push(sql);return{rows:[{ok:1}]};},async connect(){return{query:async()=>({rows:[]}),release(){}};}};
 const storage={async ensureBucket(options){buckets.push(options);},async uploadBuffer(){},async deleteObject(){},async createSignedUrl(){return'https://signed.example/file';},publicUrl({key}){return'https://public.example/'+key;}};
 const cron={schedule(expression,handler){return{expression,handler};}};
 const runtime=await createPostgresRuntime({pool,storage,sendOtp:async()=>{},cron,ensureBuckets:true});
 assert.deepEqual(calls,['SELECT 1']);
 assert.equal(buckets.length,3);
 assert.ok(buckets.some(bucket=>bucket.id==='findcampus-private-chat'&&bucket.public===false));
 assert.ok(runtime.routes.authRoutes);
 assert.equal(runtime.cronJobs.archiver.expression,'0 0 * * *');
 assert.equal(runtime.cronJobs.reminders.expression,'*/10 * * * *');
 assert.equal(runtime.socketAttached,false);
 const io={middleware:null,handlers:{},use(fn){this.middleware=fn;},on(name,fn){this.handlers[name]=fn;}};
 assert.equal(runtime.attachSocket(io),true);
 assert.equal(typeof io.middleware,'function');
 assert.equal(typeof io.handlers.connection,'function');
 assert.equal(runtime.socketAttached,true);
 assert.equal(runtime.attachSocket(io),false);
});

test('releases an owned pool when runtime initialization fails',async()=>{
 let ended=0;
 const pool={async query(){throw new Error('database unavailable');},async connect(){},async end(){ended++;}};
 await assert.rejects(createPostgresRuntime({poolFactory:()=>pool}),/database unavailable/);
 assert.equal(ended,1);
});

test('does not release a caller-owned pool when runtime initialization fails',async()=>{
 let ended=0;
 const pool={async query(){throw new Error('database unavailable');},async connect(){},async end(){ended++;}};
 await assert.rejects(createPostgresRuntime({pool}),/database unavailable/);
 assert.equal(ended,0);
});
