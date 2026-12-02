const fs=require('fs/promises');
const path=require('path');
const {Pool}=require('pg');

const PUBLIC_BUCKET='findcampus-public-media';
const PRIVATE_BUCKET='findcampus-private-evidence';
const MIME={'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.gif':'image/gif','.pdf':'application/pdf'};

function isObjectKey(value){return typeof value==='string'&&['reports/','profiles/','profiles-backgrounds/','profile-backgrounds/','identity/','claim-evidence/','chat/'].some(prefix=>value.startsWith(prefix));}
async function findSourceRoot(source){
 const candidates=[source];
 for(const entry of await fs.readdir(source,{withFileTypes:true})){
  if(entry.isDirectory()&&!entry.name.startsWith('.'))candidates.push(path.join(source,entry.name));
 }
 for(const candidate of candidates){
  try{
   const uploads=await fs.stat(path.join(candidate,'uploads'));
   const privateDir=await fs.stat(path.join(candidate,'private'));
   if(uploads.isDirectory()&&privateDir.isDirectory())return candidate;
  }catch(_){}
 }
 throw new Error('Folder sumber tidak memiliki struktur uploads/ dan private/ yang dikenali.');
}
function safeFilePath(root,relative){
 const resolved=path.resolve(root,relative);
 if(!resolved.startsWith(path.resolve(root)+path.sep))throw new Error('Path file sumber tidak valid.');
 return resolved;
}
async function locateFile(root,relativeCandidates){
 for(const relative of relativeCandidates){
  try{const file=safeFilePath(root,relative);const stat=await fs.stat(file);if(stat.isFile())return file;}catch(_){}
 }
 return null;
}
async function uploadObject({storageUrl,serviceKey,bucket,key,filePath,fetchImpl=fetch}){
 const buffer=await fs.readFile(filePath);
 const extension=path.extname(filePath).toLowerCase();
 const contentType=MIME[extension];
 if(!contentType)throw new Error('Jenis file tidak didukung: '+path.basename(filePath));
 const objectPath=key.split('/').map(encodeURIComponent).join('/');
 const response=await fetchImpl(storageUrl.replace(/\/$/,'')+'/storage/v1/object/'+encodeURIComponent(bucket)+'/'+objectPath,{
  method:'POST',
  headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,'Content-Type':contentType,'x-upsert':'true'},
  body:buffer
 });
 if(!response.ok)throw new Error('Storage upload gagal ('+response.status+'): '+(await response.text()).slice(0,300));
 return buffer.length;
}
async function deleteObject({storageUrl,serviceKey,bucket,key,fetchImpl=fetch}){
 const response=await fetchImpl(storageUrl.replace(/\/$/,'')+'/storage/v1/object/'+encodeURIComponent(bucket),{
  method:'DELETE',headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,'Content-Type':'application/json'},body:JSON.stringify({prefixes:[key]})
 });
 if(!response.ok)throw new Error('Storage cleanup gagal ('+response.status+').');
}

async function runMediaMigration({pool,storageUrl,serviceKey,sourceRoot,apply=false,fetchImpl=fetch,logger=console}={}){
 if(!pool||typeof pool.connect!=='function')throw new TypeError('PostgreSQL pool wajib diberikan.');
 if(apply&&(!storageUrl||!serviceKey))throw new Error('SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib tersedia saat --apply.');
 const root=await findSourceRoot(path.resolve(sourceRoot));
 const client=await pool.connect();
 const uploaded=[];
 const summary={reports:0,profiles:0,backgrounds:0,identityCards:0,claimEvidence:0,chatImages:0,missing:[],alreadyMigrated:0};
 try{
  await client.query('BEGIN');
  const [reports,users,claims,chats]=await Promise.all([
   client.query("SELECT id_laporan,foto FROM public.laporan WHERE foto IS NOT NULL AND btrim(foto)<>'' ORDER BY id_laporan"),
   client.query("SELECT id_user,foto_profil,latar_profil,kartu_identitas FROM public.users WHERE foto_profil IS NOT NULL OR latar_profil IS NOT NULL OR kartu_identitas IS NOT NULL ORDER BY id_user"),
   client.query("SELECT id_klaim,foto_bukti FROM public.klaim WHERE foto_bukti IS NOT NULL AND btrim(foto_bukti)<>'' ORDER BY id_klaim"),
   client.query("SELECT id_chat,id_pengirim,gambar FROM public.chat WHERE gambar IS NOT NULL AND btrim(gambar)<>'' ORDER BY id_chat")
  ]);
  async function migrateList({bucket,items,field,folder,keyFor,update,category}){
   for(const item of items){
    const old=String(item[field]||'');
    if(!old)continue;
    const names=old.split(',').map(x=>x.trim()).filter(Boolean);
    const mapped=[];
    const pending=[];
    let changed=false,complete=true;
    for(const name of names){
     if(isObjectKey(name)){mapped.push(name);summary.alreadyMigrated++;continue;}
     const filename=path.basename(name);
     const file=await locateFile(root,folder(filename));
     if(!file){mapped.push(name);complete=false;summary.missing.push({category,id:item.id_laporan||item.id_user||item.id_klaim||item.id_chat,file:name});continue;}
     const key=keyFor(item,filename);
     pending.push({key,filePath:file});
     mapped.push(key);changed=true;
    }
    // Resolve every file for this row before uploading any of them. This avoids
    // leaving orphaned objects when one photo in a multi-photo record is missing.
    if(changed&&complete){
     if(apply){
      for(const object of pending){
       const bytes=await uploadObject({storageUrl,serviceKey,bucket,key:object.key,filePath:object.filePath,fetchImpl});
       uploaded.push({bucket,key:object.key});
       summary.bytes=(summary.bytes||0)+bytes;
      }
      await update(client,item,mapped.join(','));
     }
     summary[category]++;
    }
   }
  }
  await migrateList({
   bucket:PUBLIC_BUCKET,items:reports.rows,field:'foto',category:'reports',
   folder:name=>['uploads/'+name],
   keyFor:(row,name)=>'reports/'+row.id_laporan+'/'+name,
   update:(db,row,value)=>db.query('UPDATE public.laporan SET foto=$1 WHERE id_laporan=$2',[value,row.id_laporan])
  });
  await migrateList({
   bucket:PUBLIC_BUCKET,items:users.rows.filter(x=>x.foto_profil),field:'foto_profil',category:'profiles',
   folder:name=>['uploads/profil/'+name,'uploads/'+name],
   keyFor:(row,name)=>'profiles/'+row.id_user+'/'+name,
   update:(db,row,value)=>db.query('UPDATE public.users SET foto_profil=$1 WHERE id_user=$2',[value,row.id_user])
  });
  for(const user of users.rows){
   const value=String(user.latar_profil||'');
   if(!value.startsWith('file:'))continue;
   const name=value.slice(5);
   if(isObjectKey(name)){summary.alreadyMigrated++;continue;}
   const filename=path.basename(name);
   const file=await locateFile(root,['uploads/profil/'+filename,'uploads/'+filename]);
   if(!file){summary.missing.push({category:'backgrounds',id:user.id_user,file:name});continue;}
   const key='profile-backgrounds/'+user.id_user+'/'+filename;
   if(apply){const bytes=await uploadObject({storageUrl,serviceKey,bucket:PUBLIC_BUCKET,key,filePath:file,fetchImpl});uploaded.push({bucket:PUBLIC_BUCKET,key});summary.bytes=(summary.bytes||0)+bytes;await client.query("UPDATE public.users SET latar_profil=$1 WHERE id_user=$2",['file:'+key,user.id_user]);}
   summary.backgrounds++;
  }
  for(const user of users.rows){
   const name=String(user.kartu_identitas||'');
   if(!name||isObjectKey(name)){if(isObjectKey(name))summary.alreadyMigrated++;continue;}
   const filename=path.basename(name);
   const file=await locateFile(root,['private/kartu/'+filename]);
   if(!file){summary.missing.push({category:'identityCards',id:user.id_user,file:name});continue;}
   const key='identity/'+user.id_user+'/'+filename;
   if(apply){const bytes=await uploadObject({storageUrl,serviceKey,bucket:PRIVATE_BUCKET,key,filePath:file,fetchImpl});uploaded.push({bucket:PRIVATE_BUCKET,key});summary.bytes=(summary.bytes||0)+bytes;await client.query('UPDATE public.users SET kartu_identitas=$1 WHERE id_user=$2',[key,user.id_user]);}
   summary.identityCards++;
  }
  await migrateList({
   bucket:PRIVATE_BUCKET,items:claims.rows,field:'foto_bukti',category:'claimEvidence',
   folder:name=>['private/bukti/'+name],
   keyFor:(row,name)=>'claim-evidence/'+row.id_klaim+'/'+name,
   update:(db,row,value)=>db.query('UPDATE public.klaim SET foto_bukti=$1 WHERE id_klaim=$2',[value,row.id_klaim])
  });
  await migrateList({
   bucket:PRIVATE_BUCKET,items:chats.rows,field:'gambar',category:'chatImages',
   folder:name=>['uploads/'+name],
   keyFor:(row,name)=>'chat/'+row.id_pengirim+'/'+row.id_chat+'-'+name,
   update:(db,row,value)=>db.query('UPDATE public.chat SET gambar=$1 WHERE id_chat=$2',[value,row.id_chat])
  });
  if(apply)await client.query('COMMIT');else await client.query('ROLLBACK');
  logger.log('[Media migration]',JSON.stringify({...summary,missing:summary.missing.length+' file(s)'}));
  return summary;
 }catch(error){
  await client.query('ROLLBACK').catch(()=>{});
  if(apply){
   for(const object of uploaded.reverse())await deleteObject({storageUrl,serviceKey,...object,fetchImpl}).catch(()=>{});
  }
  throw error;
 }finally{client.release();}
}

async function main(){
 const source=process.argv.find(x=>x.startsWith('--source='))?.slice('--source='.length)||process.argv[2];
 const apply=process.argv.includes('--apply');
 if(!source){console.error('Usage: node scripts/migrate-media-to-supabase.js --source=/path/to/extracted-project [--apply]');process.exitCode=2;return;}
 const pool=new Pool({connectionString:process.env.SUPABASE_DB_URL||process.env.DATABASE_URL,ssl:{rejectUnauthorized:true}});
 try{
  await runMediaMigration({pool,storageUrl:process.env.SUPABASE_URL,serviceKey:process.env.SUPABASE_SERVICE_ROLE_KEY,sourceRoot:source,apply});
 }finally{await pool.end();}
}
if(require.main===module)main().catch(error=>{console.error('[Media migration] Gagal:',error.message);process.exitCode=1;});
module.exports={findSourceRoot,runMediaMigration};
