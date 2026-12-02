const fs=require('fs/promises');
const path=require('path');
const crypto=require('crypto');

function isManagedPublicMediaKey(key){
 if(typeof key!=='string')return false;
 const parts=key.split('/');
 if(parts.length!==3||!['reports','profiles','profiles-backgrounds'].includes(parts[0]))return false;
 if(!/^(?:\\d+|anonymous)$/.test(parts[1]))return false;
 return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\.(?:jpe?g|png|webp|gif)$/i.test(parts[2]);
}

function createSupabaseStorageClient({supabaseUrl=process.env.SUPABASE_URL||process.env.SUPABASE_URL_PUBLIC,serviceRoleKey=process.env.SUPABASE_SERVICE_ROLE_KEY,fetchImpl=globalThis.fetch}={}){
 const base=String(supabaseUrl||'').replace(/\/$/,'');
 if(!base||!serviceRoleKey)throw new Error('SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib dikonfigurasi pada environment backend.');
 if(typeof fetchImpl!=='function')throw new TypeError('Fetch API tidak tersedia.');
 const headers={'apikey':serviceRoleKey,'Authorization':'Bearer '+serviceRoleKey};
 async function request(url,options={}){
  const response=await fetchImpl(base+url,{...options,headers:{...headers,...options.headers}});
  const text=await response.text();
  let body={};try{body=text?JSON.parse(text):{};}catch(_){body={message:text};}
  if(!response.ok){const error=new Error(body.message||body.error||('Supabase Storage request failed: '+response.status));error.status=response.status;error.body=body;throw error;}
  return body;
 }
 return {
  async ensureBucket({id,public:publicBucket,fileSizeLimit=5242880,allowedMimeTypes}){
   const payload={id,name:id,public:!!publicBucket,file_size_limit:fileSizeLimit,allowed_mime_types:allowedMimeTypes};
   try{return await request('/storage/v1/bucket/'+encodeURIComponent(id),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});}
   catch(error){
    if(error.status!==404&&error.status!==400&&error.status!==409)throw error;
    if(error.status===404)return request('/storage/v1/bucket',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    if(error.status===409)return request('/storage/v1/bucket/'+encodeURIComponent(id),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    throw error;
   }
  },
  async uploadBuffer({bucket,key,buffer,contentType,upsert=true}){
   if(!bucket||!key||!Buffer.isBuffer(buffer)||!buffer.length)throw new TypeError('Bucket, object key, dan file buffer wajib diisi.');
   if(key.startsWith('/')||key.includes('\\')||key.split('/').some(part=>!part||part==='.'||part==='..'))throw new TypeError('Object key tidak valid.');
   const objectPath=key.split('/').map(encodeURIComponent).join('/');
   return request('/storage/v1/object/'+encodeURIComponent(bucket)+'/'+objectPath,{method:'POST',headers:{'Content-Type':contentType||'application/octet-stream','x-upsert':upsert?'true':'false'},body:buffer});
  },
  async deleteObject({bucket,key}){
   return request('/storage/v1/object/'+encodeURIComponent(bucket),{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefixes:[key]})});
  },
  async createSignedUrl({bucket,key,expiresIn=300}){
   if(typeof key!=='string'||key.startsWith('/')||key.includes('\\')||key.split('/').some(part=>!part||part==='.'||part==='..'))throw new TypeError('Object key tidak valid.');
   const safeExpiry=Math.max(30,Math.min(600,Number(expiresIn)||300));
   const objectPath=key.split('/').map(encodeURIComponent).join('/');
   const result=await request('/storage/v1/object/sign/'+encodeURIComponent(bucket)+'/'+objectPath,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({expiresIn:safeExpiry})});
   const signed=result.signedURL||result.signedUrl;
   if(!signed)throw new Error('Supabase Storage tidak mengembalikan signed URL.');
   return signed.startsWith('http')?signed:(base+'/storage/v1'+(signed.startsWith('/')?signed:'/'+signed));
  },
  publicUrl({bucket,key}){
   // Existing MySQL media paths are deliberately not treated as Storage object keys.
   // They remain unchanged until a legacy media host or a future migration is configured.
   if(!isManagedPublicMediaKey(key))return key;
   const objectPath=key.split('/').map(encodeURIComponent).join('/');
   return base+'/storage/v1/object/public/'+encodeURIComponent(bucket)+'/'+objectPath;
  }
 };
}

function hasValidFileSignature(buffer,mime){
 if(!Buffer.isBuffer(buffer)||buffer.length<4)return false;
 if(mime==='image/jpeg')return buffer[0]===0xff&&buffer[1]===0xd8&&buffer[2]===0xff;
 if(mime==='image/png')return buffer.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
 if(mime==='image/gif')return ['GIF87a','GIF89a'].includes(buffer.subarray(0,6).toString('ascii'));
 if(mime==='image/webp')return buffer.length>=12&&buffer.subarray(0,4).toString('ascii')==='RIFF'&&buffer.subarray(8,12).toString('ascii')==='WEBP';
 if(mime==='application/pdf')return buffer.subarray(0,5).toString('ascii')==='%PDF-';
 return false;
}
function createStorageUploadMiddleware({storage,bucket,prefix,maxBytes=5*1024*1024,allowedMimeTypes=['image/jpeg','image/png','image/webp','image/gif']}={}){
 if(!storage||typeof storage.uploadBuffer!=='function')throw new TypeError('Storage client wajib diberikan.');
 if(!bucket||!prefix)throw new TypeError('Bucket dan prefix wajib diberikan.');
 return async function uploadToSupabase(req,res,next){
  const files=req.file?[req.file]:(Array.isArray(req.files)?req.files:[]);
  if(!files.length)return next();
  const uploaded=[];
  try{
   for(const file of files){
    const buffer=Buffer.isBuffer(file.buffer)?file.buffer:await fs.readFile(file.path);
    if(buffer.length>maxBytes)throw Object.assign(new Error('Ukuran file melebihi batas 5 MB.'),{status:413});
    const extension=path.extname(file.originalname||file.filename||'').toLowerCase();
    const expectedMime={'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.gif':'image/gif','.pdf':'application/pdf'}[extension];
    if(!expectedMime||!allowedMimeTypes.includes(file.mimetype)||file.mimetype!==expectedMime||!hasValidFileSignature(buffer,expectedMime))throw Object.assign(new Error('Format atau isi file tidak valid.'),{status:400});
    const userId=Number(req.user?.id_user)||0;
    const key=prefix+'/'+(userId||'anonymous')+'/'+crypto.randomUUID()+extension;
    await storage.uploadBuffer({bucket,key,buffer,contentType:file.mimetype||'application/octet-stream',upsert:false});
    file.storageKey=key;
    uploaded.push({file,key});
   }
   for(const {file} of uploaded)if(file.path)await fs.unlink(file.path).catch(()=>{});
   return next();
  }catch(error){
   await Promise.all(uploaded.map(({key})=>storage.deleteObject({bucket,key}).catch(()=>{})));
   await Promise.all(files.map(file=>file.path?fs.unlink(file.path).catch(()=>{}):Promise.resolve()));
   return res.status(error.status||502).json({success:false,message:error.message||'Gagal menyimpan file ke Supabase Storage.'});
  }
 };
}
async function ensureFindCampusBuckets(storage){
 await storage.ensureBucket({id:'findcampus-public-media',public:true,fileSizeLimit:5242880,allowedMimeTypes:['image/jpeg','image/png','image/webp','image/gif']});
 await storage.ensureBucket({id:'findcampus-private-evidence',public:false,fileSizeLimit:5242880,allowedMimeTypes:['image/jpeg','image/png','image/webp','image/gif','application/pdf']});
 await storage.ensureBucket({id:'findcampus-private-chat',public:false,fileSizeLimit:5242880,allowedMimeTypes:['image/jpeg','image/png','image/webp','image/gif']});
}
module.exports={createSupabaseStorageClient,createStorageUploadMiddleware,ensureFindCampusBuckets,hasValidFileSignature,isManagedPublicMediaKey};
