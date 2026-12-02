const test=require('node:test');const assert=require('node:assert/strict');const fs=require('fs/promises');const os=require('os');const path=require('path');const {runMediaMigration,findSourceRoot}=require('../scripts/migrate-media-to-supabase');
async function fixture(){const root=await fs.mkdtemp(path.join(os.tmpdir(),'findcampus-media-'));await fs.mkdir(path.join(root,'uploads'),{recursive:true});await fs.mkdir(path.join(root,'uploads','profil'),{recursive:true});await fs.mkdir(path.join(root,'private','kartu'),{recursive:true});await fs.mkdir(path.join(root,'private','bukti'),{recursive:true});await fs.writeFile(path.join(root,'uploads','report.jpg'),Buffer.from('report'));await fs.writeFile(path.join(root,'uploads','profil','profile.png'),Buffer.from('profile'));return root;}
function fakePool(){const calls=[];const client={async query(sql,params){calls.push({sql,params});if(sql.startsWith('SELECT id_laporan'))return{rows:[{id_laporan:2,foto:'report.jpg'}]};if(sql.startsWith('SELECT id_user'))return{rows:[{id_user:9,foto_profil:'profile.png',latar_profil:'preset:kampus',kartu_identitas:null}]};if(sql.startsWith('SELECT id_klaim'))return{rows:[]};if(sql.startsWith('SELECT id_chat'))return{rows:[]};return{rows:[],rowCount:1};},release(){}};return{calls,async connect(){return client;}};}
test('finds extracted project root without opening environment files',async()=>{const root=await fixture();const wrapper=path.join(root,'wrapper');await fs.mkdir(wrapper);await fs.rename(path.join(root,'uploads'),path.join(wrapper,'uploads'));await fs.rename(path.join(root,'private'),path.join(wrapper,'private'));assert.equal(await findSourceRoot(root),wrapper);});
test('dry run plans public media migration without uploading or updating records',async()=>{const root=await fixture(),pool=fakePool();let uploads=0;const result=await runMediaMigration({pool,sourceRoot:root,storageUrl:'https://example.supabase.co',serviceKey:'test',apply:false,fetchImpl:async()=>{uploads++;}});assert.equal(result.reports,1);assert.equal(result.profiles,1);assert.equal(uploads,0);assert.ok(pool.calls.some(x=>x.sql==='ROLLBACK'));assert.ok(!pool.calls.some(x=>x.sql.startsWith('UPDATE')));});
test('apply uploads files and updates database keys',async()=>{const root=await fixture(),pool=fakePool(),requests=[];const result=await runMediaMigration({pool,sourceRoot:root,storageUrl:'https://example.supabase.co',serviceKey:'test',apply:true,fetchImpl:async(url,options)=>{requests.push({url,options});return{ok:true,status:200,text:async()=>''};}});assert.equal(result.reports,1);assert.equal(result.profiles,1);assert.equal(requests.length,2);assert.ok(pool.calls.some(x=>x.sql.includes('UPDATE public.laporan SET foto')));assert.ok(pool.calls.some(x=>x.sql.includes('UPDATE public.users SET foto_profil')));assert.ok(pool.calls.some(x=>x.sql==='COMMIT'));});

test('does not partially rewrite a report when one photo is missing',async()=>{
 const root=await fixture(),pool=fakePool();
 const original=pool.connect;
 pool.connect=async()=>{const client=await original();const query=client.query.bind(client);client.query=async(sql,params)=>sql.startsWith('SELECT id_laporan')?{rows:[{id_laporan:2,foto:'report.jpg,missing.jpg'}]}:query(sql,params);return client;};
 const uploads=[];
 const result=await runMediaMigration({pool,sourceRoot:root,storageUrl:'https://example.supabase.co',serviceKey:'test',apply:true,fetchImpl:async(url)=>{uploads.push(url);return{ok:true,status:200,text:async()=>''};}});
 assert.equal(result.reports,0);
 assert.ok(result.missing.some(x=>x.file==='missing.jpg'));
 assert.ok(!uploads.some(url=>url.includes('/reports/2/')), 'must not upload any photo for an incomplete report row');
 assert.ok(!pool.calls.some(x=>x.sql.startsWith('UPDATE public.laporan SET foto')));
});

test('keeps a missing private identity-card reference unchanged',async()=>{
 const root=await fixture(),pool=fakePool();
 const original=pool.connect;
 pool.connect=async()=>{const client=await original();const query=client.query.bind(client);client.query=async(sql,params)=>sql.startsWith('SELECT id_user')?{rows:[{id_user:3,foto_profil:null,latar_profil:null,kartu_identitas:'1794309151984-174257347.jpg'}]}:query(sql,params);return client;};
 const result=await runMediaMigration({pool,sourceRoot:root,storageUrl:'https://example.supabase.co',serviceKey:'test',apply:true,fetchImpl:async()=>({ok:true,status:200,text:async()=>''})});
 assert.ok(result.missing.some(x=>x.category==='identityCards'&&x.id===3));
 assert.ok(!pool.calls.some(x=>x.sql.startsWith('UPDATE public.users SET kartu_identitas')));
 assert.ok(pool.calls.some(x=>x.sql==='COMMIT'));
});


test('treats legacy uploads paths as source files rather than migrated Storage keys',async()=>{
 const root=await fixture(),pool=fakePool(),requests=[];
 const original=pool.connect;
 pool.connect=async()=>{const client=await original();const query=client.query.bind(client);client.query=async(sql,params)=>{
  if(sql.startsWith('SELECT id_laporan'))return{rows:[{id_laporan:2,foto:'uploads/report.jpg'}]};
  if(sql.startsWith('SELECT id_user'))return{rows:[{id_user:9,foto_profil:'uploads/profil/profile.png',latar_profil:null,kartu_identitas:null}]};
  return query(sql,params);
 };return client;};
 const result=await runMediaMigration({pool,sourceRoot:root,storageUrl:'https://example.supabase.co',serviceKey:'test',apply:true,fetchImpl:async(url,options)=>{requests.push(url);return{ok:true,status:200,text:async()=>''};}});
 assert.equal(result.reports,1);
 assert.equal(result.profiles,1);
 assert.equal(requests.length,2);
 assert.ok(pool.calls.some(x=>x.sql.includes('UPDATE public.laporan SET foto')&&x.params[0]==='reports/2/report.jpg'));
 assert.ok(pool.calls.some(x=>x.sql.includes('UPDATE public.users SET foto_profil')&&x.params[0]==='profiles/9/profile.png'));
});


test('recognizes every current public and private Storage key prefix without reuploading',async()=>{
 const root=await fixture(),pool=fakePool();
 const original=pool.connect;
 pool.connect=async()=>{const client=await original();const query=client.query.bind(client);client.query=async(sql,params)=>{
  if(sql.startsWith('SELECT id_laporan'))return{rows:[{id_laporan:2,foto:'reports/2/photo.jpg'}]};
  if(sql.startsWith('SELECT id_user'))return{rows:[{id_user:9,foto_profil:'profiles/9/profile.png',latar_profil:'file:profiles-backgrounds/9/bg.jpg',kartu_identitas:'identity/9/id.jpg'}]};
  if(sql.startsWith('SELECT id_klaim'))return{rows:[{id_klaim:5,foto_bukti:'claim-evidence/5/proof.jpg'}]};
  if(sql.startsWith('SELECT id_chat'))return{rows:[{id_chat:6,id_pengirim:9,gambar:'chat/9/chat.jpg'}]};
  return query(sql,params);
 };return client;};
 const uploads=[];
 const result=await runMediaMigration({pool,sourceRoot:root,storageUrl:'https://example.supabase.co',serviceKey:'test',apply:true,fetchImpl:async url=>{uploads.push(url);return{ok:true,status:200,text:async()=>''};}});
 assert.equal(uploads.length,0);
 assert.equal(result.alreadyMigrated,6);
 assert.ok(!pool.calls.some(x=>x.sql.startsWith('UPDATE')));
});
