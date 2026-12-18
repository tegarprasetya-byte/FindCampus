import bcrypt from './bcrypt.js';

const SUPABASE_URL = 'https://uqrvgjfdkaatqsuajqoo.supabase.co';
const DEFAULT_ORIGINS = ['https://findcampus.pages.dev'];
const TABLES = ['users','kategori','lokasi','laporan','verifikasi','klaim','notifikasi','chat','laporan_abuse'];
const LOGIN_ATTEMPTS = new Map();
function rateLimit(request,key,max,windowMs){
 const ip=request.headers.get('cf-connecting-ip')||'unknown',now=Date.now(),id=key+':'+ip;
 let item=LOGIN_ATTEMPTS.get(id);if(!item||now-item.start>=windowMs)item={start:now,count:0};
 if(item.count>=max){LOGIN_ATTEMPTS.set(id,item);return Math.max(1,Math.ceil((windowMs-(now-item.start))/1000));}
 item.count++;LOGIN_ATTEMPTS.set(id,item);
 if(LOGIN_ATTEMPTS.size>5000){for(const [k,v] of LOGIN_ATTEMPTS)if(now-v.start>3600000)LOGIN_ATTEMPTS.delete(k);if(LOGIN_ATTEMPTS.size>5000)LOGIN_ATTEMPTS.clear();}
 return 0;
}
const HEADERS = {'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'no-referrer'};
const json = (data,status=200,extra={}) => new Response(JSON.stringify(data),{status,headers:{...HEADERS,...extra}});
const fail = (status,message,extra={}) => ({status,body:{success:false,message,...extra}});
const splitPhotos = value => value ? String(value).split(',').filter(Boolean) : [];
const publicPhoto = key => key ? SUPABASE_URL + '/storage/v1/object/public/findcampus-public-media/' + key.split('/').map(encodeURIComponent).join('/') : null;
const reportShape = row => {const photos=splitPhotos(row.foto).map(publicPhoto);const {foto,...rest}=row;return {...rest,waktu_kejadian:row.waktu??row.waktu_kejadian??null,jenis:String(row.jenis_laporan||row.jenis||'').toLowerCase()==='hilang'?'hilang':'temuan',foto_utama:photos[0]||null,fotos:photos.map((nama_file,index)=>({id_foto:index+1,nama_file}))};};

function cors(origin,env){
 const configured=(env.FRONTEND_URLS||'').split(',').map(x=>x.trim()).filter(Boolean);
 const allowed=configured.length?configured:DEFAULT_ORIGINS;
 if(!origin)return {};
 // Cloudflare Pages creates a new 8-character deployment subdomain on each push.
 // These subdomains all belong to our isolated staging Pages project, so accept
 // them without allowing arbitrary *.pages.dev websites.
 const isStagingPreview = /^https:\/\/[a-z0-9-]+\.findcampus-migration-preview\.pages\.dev$/.test(origin);
 if(!allowed.includes(origin) && origin!=='https://findcampus-migration-preview.pages.dev' && !isStagingPreview)return null;
 return {'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-headers':'Content-Type, Authorization','access-control-allow-methods':'GET, POST, PUT, PATCH, DELETE, OPTIONS','vary':'Origin'};
}
async function db(env,path,init={}){
 const key=env.SUPABASE_SERVICE_ROLE_KEY;
 if(!key)throw new Error('DB_NOT_CONFIGURED');
 const response=await fetch(SUPABASE_URL+'/rest/v1/'+path,{...init,headers:{apikey:key,authorization:'Bearer '+key,accept:'application/json',...(init.headers||{})}});
 if(!response.ok){const error=new Error('DB_REQUEST_FAILED');error.status=response.status;error.body=await response.text().catch(()=> '');try{const detail=JSON.parse(error.body);if(detail&&typeof detail.message==='string')error.message=detail.message;error.code=detail?.code||null;}catch{}throw error;}
 return response;
}
async function rows(env,path,init){return (await db(env,path,init)).json();}
async function atomicTransition(env,action,payload){
 return rows(env,'rpc/findcampus_atomic_transition',{method:'POST',headers:{'content-type':'application/json',prefer:'return=representation'},body:JSON.stringify({p_action:action,p_payload:payload})});
}
async function storageUpload(env,bucket,key,file){
 const response=await fetch(SUPABASE_URL+'/storage/v1/object/'+bucket+'/'+key.split('/').map(encodeURIComponent).join('/'),{method:'POST',headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY,'content-type':file.type||'application/octet-stream','x-upsert':'false'},body:file.stream()});
 if(!response.ok)throw new Error('STORAGE_UPLOAD_FAILED');
 return key;
}
async function storageDelete(env,bucket,keys){
 if(!keys.length)return;
 const response=await fetch(SUPABASE_URL+'/storage/v1/object/'+bucket,{method:'DELETE',headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY,'content-type':'application/json'},body:JSON.stringify({prefixes:keys})});
 if(!response.ok)throw new Error('STORAGE_DELETE_FAILED');
}
async function signedUrl(env,bucket,key,expiresIn=180){
 const response=await fetch(SUPABASE_URL+'/storage/v1/object/sign/'+bucket+'/'+key.split('/').map(encodeURIComponent).join('/'),{method:'POST',headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,'content-type':'application/json'},body:JSON.stringify({expiresIn})});
 if(!response.ok)throw new Error('STORAGE_SIGN_FAILED');
 const body=await response.json();
 return body.signedURL?.startsWith('http')?body.signedURL:SUPABASE_URL+'/storage/v1'+body.signedURL;
}
async function chatAttachmentUrl(env, key, senderId) {
 // Legacy uploads are outside the private chat bucket.
 if (!key || !key.startsWith('chat/' + senderId + '/')) return null;
 try {
  return await signedUrl(env, 'findcampus-private-chat', key, 180);
 } catch {
  return null;
 }
}
function b64url(bytes){let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);return btoa(binary).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');}
function fromB64url(value){const normalized=value.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-value.length%4)%4);const binary=atob(normalized);return Uint8Array.from(binary,c=>c.charCodeAt(0));}
async function signJwt(payload,secret){
 const now=Math.floor(Date.now()/1000),header=b64url(new TextEncoder().encode(JSON.stringify({alg:'HS256',typ:'JWT'})));
 const body=b64url(new TextEncoder().encode(JSON.stringify({...payload,iat:now,exp:now+86400})));
 const data=header+'.'+body,key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const signature=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(data));
 return data+'.'+b64url(new Uint8Array(signature));
}
async function verifyJwt(token,secret){
 try{
  const parts=String(token||'').split('.');if(parts.length!==3)return null;
  const header=JSON.parse(new TextDecoder().decode(fromB64url(parts[0])));
  const payload=JSON.parse(new TextDecoder().decode(fromB64url(parts[1])));
  if(header.alg!=='HS256'||!payload.exp||payload.exp<=Math.floor(Date.now()/1000)||!Number.isSafeInteger(Number(payload.id_user))||Number(payload.id_user)<1)return null;
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  const valid=await crypto.subtle.verify('HMAC',key,fromB64url(parts[2]),new TextEncoder().encode(parts[0]+'.'+parts[1]));
  return valid?payload:null;
 }catch{return null;}
}
async function currentUser(request,env){
 if(!env.JWT_SECRET||env.JWT_SECRET.length<32)return null;
 const auth=request.headers.get('authorization')||'';
 const bearer=auth.match(/^Bearer\s+(.+)$/i)?.[1];
 const cookie=request.headers.get('cookie')||'';
 const cookieToken=cookie.split(';').map(x=>x.trim()).find(x=>x.startsWith('token='))?.slice(6);
 return verifyJwt(bearer||cookieToken,env.JWT_SECRET);
}
async function requireUser(request,env){
 const tokenUser=await currentUser(request,env);if(!tokenUser)return null;
 const record=(await rows(env,'users?select=id_user,nama,email,role,status_akun,status_verifikasi&id_user=eq.'+tokenUser.id_user+'&limit=1'))[0];
 if(!record||record.status_akun!=='aktif'||(record.role!=='admin'&&record.status_verifikasi!=='terverifikasi'))return null;
 return {id_user:record.id_user,nama:record.nama,email:record.email,tipe:record.role};
}
async function health(env){
 const tables=await Promise.all(TABLES.map(async table=>{try{const r=await db(env,table+'?select=*&limit=0');return {table,ok:true,status:r.status};}catch(e){return {table,ok:false,status:e.status||0};}}));
 const failed=tables.some(x=>!x.ok);
 return {success:!failed,service:'findcampus-api',ok:!failed,status:failed?502:200,database:failed?'schema-check-failed':'connected',provider:'supabase-rest',checkedTables:tables.length,tables};
}
const MATCH_STOPWORDS = new Set('yang dan di ke dari ini itu dengan untuk pada dalam atau adalah ada saya aku kami kita anda dia mereka nya juga sudah telah belum masih akan bisa dapat saat ketika karena sebuah suatu para oleh sebagai agar supaya jika maka namun tetapi tapi lagi sangat sekali hanya semua setiap tersebut yaitu yakni seperti antara hingga sampai sekitar tadi kemarin hari pagi siang sore malam lupa hilang ketinggalan tertinggal jatuh ditemukan menemukan temuan barang milik punya warna berwarna merk merek tipe ukuran bagian dekat depan belakang samping lantai ruang ruangan gedung area sana sini tolong mohon harap segera bila apabila kondisi tidak bukan yg dgn utk dr krn sdh blm tdk jam pukul tanggal bulan tahun kampus unila'.split(' '));
function similarityScore(a,b){
 const words=value=>new Set(String(value||'').toLowerCase().replace(/[^a-z0-9\s]/g,' ').split(/\s+/).filter(w=>w.length>=3&&!MATCH_STOPWORDS.has(w)));
 const wa=words((a.nama_barang||'')+' '+(a.deskripsi||'')),wb=words((b.nama_barang||'')+' '+(b.deskripsi||''));
 let common=0;for(const w of wa)if(wb.has(w))common++;
 let score=Number(a.id_kategori)===Number(b.id_kategori)&&a.id_kategori?40:0;
 score+=Math.min(45,common*15);
 if(a.id_lokasi&&Number(a.id_lokasi)===Number(b.id_lokasi))score+=20;
 const ta=new Date(a.waktu).getTime(),tb=new Date(b.waktu).getTime();
 if(Number.isFinite(ta)&&Number.isFinite(tb)&&Math.abs(ta-tb)<=7*86400000)score+=15;
 return score;
}
function safeLimit(value,fallback=12,max=50){const n=Number.parseInt(value||fallback,10);return Number.isFinite(n)?Math.min(Math.max(n,1),max):fallback;}
async function countRows(env,path){
 const r=await db(env,path,{method:'HEAD',headers:{prefer:'count=exact',range:'0-0'}});
 const m=(r.headers.get('content-range')||'').match(/\/(\d+)$/);return m?Number(m[1]):0;
}
function validImage(file,allowPdf=false){
 const allowed=allowPdf?['image/jpeg','image/png','image/webp','image/gif','application/pdf']:['image/jpeg','image/png','image/webp','image/gif'];
 const ext=(file.name.split('.').pop()||'').toLowerCase();
 const extensions=allowPdf?['jpg','jpeg','png','webp','gif','pdf']:['jpg','jpeg','png','webp','gif'];
 return allowed.includes(file.type)&&extensions.includes(ext)&&file.size<=5*1024*1024;
}
function fileKey(prefix,userId,file){
 const ext=(file.name.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z0-9]/g,'');
 return prefix+'/'+userId+'/'+crypto.randomUUID()+'.'+ext;
}
async function uploadFormFiles(request,env,field,bucket,prefix,userId,maxFiles=3,allowPdf=false){
 const length=Number(request.headers.get('content-length')||0);if(length>16*1024*1024)throw Object.assign(new Error('Total ukuran upload maksimal 16MB.'),{status:413});
 const form=await request.formData(),files=form.getAll(field).filter(x=>x instanceof File&&x.size>0);
 if(files.length>maxFiles)throw Object.assign(new Error('Maksimal '+maxFiles+' file.'),{status:400});
 const keys=[];
 try{
  for(const file of files){
   if(!validImage(file,allowPdf))throw Object.assign(new Error('Format file tidak didukung atau ukuran melebihi 5MB.'),{status:400});
   const key=fileKey(prefix,userId,file);await storageUpload(env,bucket,key,file);keys.push(key);
  }
  return {form,keys};
 }catch(error){await storageDelete(env,bucket,keys).catch(()=>{});throw error;}
}
const OTP_TTL_MINUTES=10,OTP_COOLDOWN_SECONDS=60,OTP_MAX_ATTEMPTS=5;
const UNILA_EMAIL_SUFFIXES=['@unila.ac.id','@students.unila.ac.id','@staff.unila.ac.id','@mail.unila.ac.id','@pasca.unila.ac.id'];
function validCampusEmail(email){return UNILA_EMAIL_SUFFIXES.some(suffix=>email.endsWith(suffix));}
function constantTimeEqual(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
async function otpDigest(email,code,secret){const data=new TextEncoder().encode(String(code)+':'+email+':'+secret);const digest=await crypto.subtle.digest('SHA-256',data);return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');}
function parseEmailSender(value){
 const raw=String(value||'').trim(),match=raw.match(/^(.*?)\s*<([^<>]+)>$/);
 const email=(match?match[2]:raw).trim();
 const name=(match?.[1]||'FindCampus').trim().replace(/^["']|["']$/g,'')||'FindCampus';
 return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?{name,email}:null;
}
async function sendOtpEmail(env,email,nama,code,purpose){
 const sender=parseEmailSender(env.EMAIL_FROM);
 if(!env.BREVO_API_KEY||!sender)throw Object.assign(new Error('Pengiriman email OTP belum dikonfigurasi di Cloudflare.'),{status:503});
 const reset=purpose==='reset';
 const subject=reset?'Kode reset password FindCampus':'Kode verifikasi FindCampus';
 const intro=reset?'Gunakan kode berikut untuk mengatur ulang password akun Anda:':'Gunakan kode berikut untuk memverifikasi email kampus Anda:';
 const safeName=String(nama||'Pengguna').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const html='<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden"><div style="background:#013056;color:#fff;padding:20px 24px;font-size:20px;font-weight:bold">FindCampus</div><div style="padding:24px;color:#1e293b"><p>Halo <b>'+safeName+'</b>,</p><p>'+intro+'</p><div style="font-size:34px;font-weight:bold;letter-spacing:10px;text-align:center;background:#F2F7FD;border-radius:12px;padding:16px;color:#013056">'+code+'</div><p style="font-size:13px;color:#64748b">Kode berlaku 10 menit. Jangan berikan kode ini kepada siapa pun.</p><p style="font-size:13px;color:#64748b">'+(reset?'Jika Anda tidak meminta reset password, abaikan email ini.':'Jika Anda tidak mendaftar, abaikan email ini.')+'</p></div></div>';
 const response=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',headers:{'api-key':env.BREVO_API_KEY,'accept':'application/json','content-type':'application/json'},body:JSON.stringify({sender,to:[{email,name:String(nama||'Pengguna')}],subject,textContent:'Halo '+nama+'. '+subject+': '+code+'. Kode berlaku 10 menit. Jangan berikan kode ini kepada siapa pun.',htmlContent:html})});
 const responseText=await response.text();
 if(!response.ok){
  let detail=responseText.slice(0,500);
  try{const parsed=JSON.parse(responseText);detail=String(parsed.message||parsed.code||responseText).slice(0,500);}catch(_){}
  console.error('[FindCampus OTP] Brevo rejected request',{status:response.status,detail});
  throw Object.assign(new Error('Gagal mengirim email OTP melalui penyedia email.'),{status:502});
 }
 try{return responseText?JSON.parse(responseText):{};}catch(_){return {};}
}
async function issueAuthOtp(env,user,purpose,force=false){
 const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%900000+100000);
 const digest=await otpDigest(user.email,code,env.JWT_SECRET);
 const result=await rows(env,'rpc/findcampus_issue_auth_otp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({p_user_id:user.id_user,p_otp_hash:digest,p_ttl_minutes:OTP_TTL_MINUTES,p_cooldown_seconds:OTP_COOLDOWN_SECONDS,p_force:force})});
 const state=Array.isArray(result)?result[0]:result;
 if(!state?.issued)return state||{issued:false};
 try{await sendOtpEmail(env,user.email,user.nama,code,purpose);return state;}
 catch(error){await db(env,'users?id_user=eq.'+user.id_user,{method:'PATCH',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify({otp_hash:null,otp_expires:null,otp_percobaan:0,otp_dikirim:null})}).catch(()=>{});throw error;}
}
async function registrationForm(request,env){
 const length=Number(request.headers.get('content-length')||0);if(length>8*1024*1024)throw Object.assign(new Error('Total ukuran formulir terlalu besar.'),{status:413});
 const form=await request.formData(),nama=String(form.get('nama')||'').trim(),email=String(form.get('email')||'').trim().toLowerCase(),password=String(form.get('password')||''),role=String(form.get('tipe')||''),file=form.get('kartu');
 if(nama.length<3)throw Object.assign(new Error('Nama Lengkap wajib diisi (minimal 3 karakter).'),{status:400});
 if(!validCampusEmail(email))throw Object.assign(new Error('Gunakan email kampus Unila yang valid.'),{status:400});
 if(password.length<6||password.length>72)throw Object.assign(new Error('Password harus terdiri dari 6 sampai 72 karakter.'),{status:400});
 if(!['mahasiswa','dosen'].includes(role))throw Object.assign(new Error('Pilih peran Mahasiswa atau Dosen / Tenaga Pendidik.'),{status:400});
 if(!(file instanceof File)||!validImage(file,false))throw Object.assign(new Error('Unggah foto kartu identitas JPG, PNG, WEBP, atau GIF maksimal 5MB.'),{status:400});
 const existing=(await rows(env,'users?select=id_user,nama,email,role,email_terverifikasi,status_akun,kartu_identitas&email=eq.'+encodeURIComponent(email)+'&limit=1'))[0];
 if(existing&&(existing.email_terverifikasi||existing.role==='admin'))throw Object.assign(new Error('Email sudah terdaftar. Silakan masuk dengan email dan password Anda.'),{status:409});
 if(existing&&existing.status_akun!=='aktif')throw Object.assign(new Error('Akun dinonaktifkan. Silakan hubungi Admin kampus.'),{status:403});
 const key=fileKey('identity',existing?.id_user||'pending',file);
 await storageUpload(env,'findcampus-private-evidence',key,file);
 let persisted=false;
 try{
  const passwordHash=await bcrypt.hash(password,10);
  let user;
  if(existing){
   await db(env,'users?id_user=eq.'+existing.id_user,{method:'PATCH',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify({nama,password:passwordHash,role,kartu_identitas:key,status_verifikasi:'menunggu'})});
   user={id_user:existing.id_user,nama,email,role};
  }else{
   const created=await rows(env,'users',{method:'POST',headers:{'content-type':'application/json',prefer:'return=representation'},body:JSON.stringify({nama,email,password:passwordHash,role,kartu_identitas:key,email_terverifikasi:false,status_verifikasi:'menunggu',status_akun:'aktif'})});
   user=Array.isArray(created)?created[0]:created;
   if(!user?.id_user)throw new Error('USER_CREATE_FAILED');
  }
  persisted=true;
  const issued=await issueAuthOtp(env,user,'register',true);
  if(!issued?.issued)throw new Error('OTP_ISSUE_FAILED');
  return {email,cooldown:OTP_COOLDOWN_SECONDS};
 }catch(error){
  if(!persisted)await storageDelete(env,'findcampus-private-evidence',[key]).catch(()=>{});
  throw error;
 }
}
async function insertNotifications(env,items){
 if(!items.length)return;
 await db(env,'notifikasi',{method:'POST',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify(items)});
}
async function reportDetail(env,id,user){
 const data=await rows(env,'laporan?select=*&id_laporan=eq.'+id+'&limit=1');
 const row=data[0];if(!row)return null;
 const isOwner=Number(row.id_user)===Number(user?.id_user),isAdmin=user?.tipe==='admin';
 const handoff=['siap_diambil','dikembalikan'].includes(row.status)&&row.jenis_laporan==='Ditemukan';
 const accepted=handoff&&user?(await rows(env,'klaim?select=id_klaim,id_user&id_laporan=eq.'+id+'&status_klaim=eq.diterima&limit=1'))[0]:null;
 const isClaimant=accepted&&Number(accepted.id_user)===Number(user?.id_user);
 if(!['dipublikasikan','proses_klaim'].includes(row.status)&&!isOwner&&!isAdmin&&!isClaimant)return null;
 const item=await enrichReport(env,row);item.is_owner=isOwner;item.klaim_saya=null;item.jumlah_klaim=await countRows(env,'klaim?select=id_klaim&id_laporan=eq.'+id);
 item.konfirmasi_penemu=Boolean(row.konfirmasi_penemu);item.konfirmasi_pemilik=Boolean(row.konfirmasi_pemilik);item.peran_serah_terima=accepted?(isOwner?'penemu':isClaimant?'pemilik':null):null;
 if(!isOwner&&!isAdmin)delete item.alasan_tolak;
 return item;
}
async function getStatistics(env,userId){
 const paths=userId?[
  'laporan?select=id_laporan&id_user=eq.'+userId+'&jenis_laporan=eq.Hilang&status=not.in.(ditolak,menunggu_verifikasi)',
  'laporan?select=id_laporan&id_user=eq.'+userId+'&jenis_laporan=eq.Ditemukan&status=not.in.(ditolak,menunggu_verifikasi)',
  'laporan?select=id_laporan&id_user=eq.'+userId+'&status=eq.dikembalikan'
 ]:[
  'laporan?select=id_laporan&status=in.(dipublikasikan,proses_klaim)',
  'laporan?select=id_laporan&status=eq.dikembalikan',
  'users?select=id_user&role=neq.admin&status_akun=eq.aktif',
  'laporan?select=id_laporan&jenis_laporan=eq.Hilang&status=in.(dipublikasikan,proses_klaim)',
  'laporan?select=id_laporan&jenis_laporan=eq.Ditemukan&status=in.(dipublikasikan,proses_klaim)'
 ];
 const values=await Promise.all(paths.map(path=>countRows(env,path)));
 return userId?{hilang:values[0],temuan:values[1],selesai:values[2]}:{aktif:values[0],dikembalikan:values[1],pengguna:values[2],hilang:values[3],temuan:values[4]};
}
async function enrichReport(env,row){
 const [category,location,owner]=await Promise.all([
  row.id_kategori?rows(env,'kategori?select=nama_kategori&id_kategori=eq.'+row.id_kategori+'&limit=1'):Promise.resolve([]),
  row.id_lokasi?rows(env,'lokasi?select=nama_lokasi&id_lokasi=eq.'+row.id_lokasi+'&limit=1'):Promise.resolve([]),
  row.id_user?rows(env,'users?select=nama&id_user=eq.'+row.id_user+'&limit=1'):Promise.resolve([])
 ]);
 return {...reportShape(row),nama_kategori:category[0]?.nama_kategori||null,nama_lokasi:location[0]?.nama_lokasi||null,nama_pelapor:owner[0]?.nama||null};
}

// Match only public opposite-type reports belonging to different users.
export function strongMatches(base,candidates){
 return candidates.filter(r=>['dipublikasikan','proses_klaim'].includes(r.status)&&r.jenis_laporan!==base.jenis_laporan&&Number(r.id_user)!==Number(base.id_user)&&Number(r.id_kategori)===Number(base.id_kategori)).map(r=>({...r,skor:similarityScore(base,r)})).filter(r=>r.skor>=75).sort((a,b)=>b.skor-a.skor||b.id_laporan-a.id_laporan).slice(0,5);
}
async function matchCandidates(env,base){
 const opposite=base.jenis_laporan==='Hilang'?'Ditemukan':'Hilang';
 return strongMatches(base,await rows(env,'laporan?select=*&jenis_laporan=eq.'+opposite+'&status=in.(dipublikasikan,proses_klaim)&id_kategori=eq.'+Number(base.id_kategori)+'&id_user=neq.'+Number(base.id_user)+'&order=id_laporan.desc&limit=200'));
}
async function notifyMatches(env,id){
 const base=(await rows(env,'laporan?select=*&id_laporan=eq.'+Number(id)+'&limit=1'))[0];
 if(!base||!['dipublikasikan','proses_klaim'].includes(base.status))return;
 for(const other of await matchCandidates(env,base)){
  for(const [mine,match] of [[base,other],[other,base]]){
   const title='Smart Matching #'+mine.id_laporan;
   const existing=await rows(env,'notifikasi?select=id_notifikasi&id_user=eq.'+Number(mine.id_user)+'&id_laporan=eq.'+Number(match.id_laporan)+'&judul=eq.'+encodeURIComponent(title)+'&limit=1');
   if(!existing.length)await insertNotifications(env,[{id_user:mine.id_user,id_laporan:match.id_laporan,judul:title,pesan:'Laporan "'+match.nama_barang+'" mungkin cocok dengan "'+mine.nama_barang+'". Periksa detail sebelum mengajukan klaim.'}]);
  }
 }
}
function queueMatches(env,id,ctx){
 const task=notifyMatches(env,id).catch(e=>console.error('Smart Matching failed',String(e.message||e)));
 if(ctx?.waitUntil)ctx.waitUntil(task);
 else return task;
}
const writeJSON=body=>({headers:{'content-type':'application/json',prefer:'return=representation'},body:JSON.stringify(body)});
const publicStatuses='in.(dipublikasikan,proses_klaim)';
async function pickupAccess(env,id,uid,{includeCompleted=false}={}){
 const report=(await rows(env,'laporan?select=id_laporan,id_user,nama_barang,status,jenis_laporan,konfirmasi_penemu,konfirmasi_pemilik&id_laporan=eq.'+id+'&limit=1'))[0];
 if(!report||!(report.status==='siap_diambil'||(includeCompleted&&report.status==='dikembalikan'))||report.jenis_laporan!=='Ditemukan')return null;
 const claim=(await rows(env,'klaim?select=id_klaim,id_user&id_laporan=eq.'+id+'&status_klaim=eq.diterima&limit=1'))[0];
 if(!claim||![Number(report.id_user),Number(claim.id_user)].includes(uid))return null;
 return {report,claim,role:Number(report.id_user)===uid?'penemu':'pemilik',other:Number(report.id_user)===uid?claim.id_user:report.id_user};
}
async function pickupData(env,id,access){
 const [s,q]=await Promise.all([rows(env,'jadwal_pengambilan?select=id_laporan,id_klaim,diusulkan_oleh,waktu,tempat,status,revisi&id_laporan=eq.'+id+'&id_klaim=eq.'+access.claim.id_klaim),rows(env,'serah_terima_qr?select=expires_at,used_at&id_laporan=eq.'+id+'&id_klaim=eq.'+access.claim.id_klaim)]);
 return {id_laporan:id,nama_barang:access.report.nama_barang,role:access.role,status_laporan:access.report.status,jadwal:s[0]||null,qr:q[0]||null,konfirmasi_penemu:access.report.konfirmasi_penemu,konfirmasi_pemilik:access.report.konfirmasi_pemilik};
}
const digestToken=async token=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
export function visualLabelScore(a,b){
 const labels=new Map(b.map(x=>[String(x.label),Number(x.score)||0]));
 return a.reduce((n,x)=>n+Math.min(Number(x.score)||0,labels.get(String(x.label))||0),0);
}
async function classifyImage(env,bytes){
 const result=await env.AI.run('@cf/microsoft/resnet-50',{image:Array.from(bytes)});
 if(!Array.isArray(result))throw Error('AI_RESPONSE_INVALID');
 return result.slice(0,10);
}
export default {async fetch(request,env,ctx){
 const url=new URL(request.url),origin=request.headers.get('Origin'),corsHeaders=cors(origin,env);
 if(corsHeaders===null)return json({success:false,message:'Origin tidak diizinkan.'},403);
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...corsHeaders,'access-control-max-age':'86400'}});
 const send=(data,status=200,extra={})=>json(data,status,{...(corsHeaders||{}),...extra});
 const method=request.method,path=url.pathname;
 if(path==='/healthz'&&method==='GET')return send({success:true,service:'findcampus-api',runtime:'cloudflare-workers',stage:'staging'});
 if((path==='/api/healthz'||path==='/api/supabase-check')&&method==='GET'){const result=await health(env);return send(result,result.status);}
 try{
  if(path==='/api/auth/login'&&method==='POST'){
   const retry=rateLimit(request,'login',10,15*60*1000);if(retry)return send({success:false,message:'Terlalu banyak percobaan login. Coba lagi 15 menit.'},429,{'retry-after':String(retry)});
   const body=await request.json().catch(()=>({})),email=String(body.email||'').trim().toLowerCase(),password=String(body.password||'');
   if(!email||!password)return send({success:false,message:'Email dan password wajib diisi.'},400);
   const users=await rows(env,'users?select=id_user,nama,email,password,role,no_hp,foto_profil,status_verifikasi,status_akun,email_terverifikasi&email=eq.'+encodeURIComponent(email)+'&limit=1');
   const user=users[0];if(!user)return send({success:false,message:'Email atau password salah.'},401);
   let valid=false;
   if(String(user.password||'').startsWith('$2'))valid=await bcrypt.compare(password,user.password);
   else if(user.password===password){valid=true;const hash=await bcrypt.hash(password,10);await db(env,'users?id_user=eq.'+user.id_user,{method:'PATCH',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify({password:hash})});}
   if(!valid)return send({success:false,message:'Email atau password salah.'},401);
   if(body.sebagai==='admin'&&user.role!=='admin')return send({success:false,message:'Akun ini bukan akun Admin. Gunakan menu Masuk biasa.'},403);
   if(user.status_akun==='nonaktif')return send({success:false,message:'Akun Anda dinonaktifkan oleh Admin.'},403);
   if(user.role!=='admin'){
    if(!user.email_terverifikasi)return send({success:false,message:'Email Anda belum diverifikasi. Masukkan kode OTP yang dikirim ke email kampus Anda.',code:'EMAIL_BELUM_VERIFIKASI',email:user.email},403);
    if(user.status_verifikasi==='ditolak')return send({success:false,message:'Verifikasi kartu identitas Anda ditolak oleh Admin. Silakan hubungi Admin kampus.',code:'DITOLAK'},403);
    if(user.status_verifikasi!=='terverifikasi')return send({success:false,message:'Akun Anda masih menunggu verifikasi Admin.',code:'MENUNGGU_VERIFIKASI'},403);
   }
   const payload={id_user:user.id_user,nama:user.nama,email:user.email,tipe:user.role,status_verifikasi:user.status_verifikasi};
   const token=await signJwt({id_user:user.id_user,nama:user.nama,email:user.email,tipe:user.role},env.JWT_SECRET);
   return send({success:true,message:'Login berhasil.',token,user:payload},200,{'set-cookie':'token='+token+'; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=86400'});
  }
  if(path==='/api/auth/daftar'&&method==='POST'){
   const retry=rateLimit(request,'register',5,60*60*1000);if(retry)return send({success:false,message:'Terlalu banyak percobaan pendaftaran. Coba lagi nanti.'},429,{'retry-after':String(retry)});
   if(!env.JWT_SECRET||env.JWT_SECRET.length<32)return send({success:false,message:'Layanan autentikasi belum dikonfigurasi.'},503);
   if(!env.BREVO_API_KEY||!parseEmailSender(env.EMAIL_FROM))return send({success:false,message:'Pendaftaran sementara belum tersedia karena layanan email OTP belum dikonfigurasi.'},503);
   const result=await registrationForm(request,env);
   return send({success:true,need_otp:true,email:result.email,cooldown:result.cooldown,message:'Kode OTP 6 digit telah dikirim ke '+result.email+'.'},201);
  }
  if(path==='/api/auth/verifikasi-otp'&&method==='POST'){
   const retry=rateLimit(request,'auth-otp-verify',20,15*60*1000);if(retry)return send({success:false,message:'Terlalu banyak percobaan verifikasi. Coba lagi nanti.'},429,{'retry-after':String(retry)});
   const body=await request.json().catch(()=>({})),email=String(body.email||'').trim().toLowerCase(),code=String(body.kode||'').trim();
   if(!validCampusEmail(email)||!/^\d{6}$/.test(code))return send({success:false,message:'Email atau kode OTP tidak valid.'},400);
   const user=(await rows(env,'users?select=id_user,nama,email,role,email_terverifikasi,otp_hash,otp_expires,otp_percobaan,status_akun&email=eq.'+encodeURIComponent(email)+'&limit=1'))[0];
   if(!user||user.email_terverifikasi||!user.otp_hash)return send({success:false,message:'Kode tidak valid. Silakan kirim ulang kode.'},400);
   const digest=await otpDigest(email,code,env.JWT_SECRET),valid=constantTimeEqual(digest,user.otp_hash);
   const result=await rows(env,'rpc/findcampus_consume_auth_otp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({p_user_id:user.id_user,p_expected_hash:user.otp_hash,p_is_valid:valid,p_action:'register',p_max_attempts:OTP_MAX_ATTEMPTS})});
   const state=Array.isArray(result)?result[0]:result;
   if(state?.status==='wrong')return send({success:false,message:state.remaining?'Kode salah. Sisa percobaan: '+state.remaining+'.':'Kode salah. Silakan kirim ulang kode baru.'},400);
   if(state?.status==='exhausted')return send({success:false,code:'OTP_HABIS',message:'Terlalu banyak percobaan salah. Silakan kirim ulang kode baru.'},429);
   if(state?.status!=='verified')return send({success:false,message:'Kode tidak valid atau sudah kedaluwarsa. Silakan minta kode baru.'},400);
   return send({success:true,menunggu_verifikasi:true,message:'Email berhasil diverifikasi. Akun Anda menunggu verifikasi Admin.'});
  }
  if(path==='/api/auth/kirim-ulang-otp'&&method==='POST'){
   const retry=rateLimit(request,'auth-otp-resend',8,15*60*1000);if(retry)return send({success:true,cooldown:OTP_COOLDOWN_SECONDS,message:'Jika email terdaftar, kode OTP baru telah dikirim.'});
   if(!env.BREVO_API_KEY||!parseEmailSender(env.EMAIL_FROM))return send({success:false,message:'Pengiriman OTP sementara belum tersedia karena layanan email belum dikonfigurasi.'},503);
   const body=await request.json().catch(()=>({})),email=String(body.email||'').trim().toLowerCase();
   const generic={success:true,cooldown:OTP_COOLDOWN_SECONDS,message:'Jika email terdaftar, kode OTP baru telah dikirim.'};
   if(!validCampusEmail(email))return send(generic);
   const user=(await rows(env,'users?select=id_user,nama,email,role,email_terverifikasi,status_akun&email=eq.'+encodeURIComponent(email)+'&limit=1'))[0];
   if(!user||user.email_terverifikasi||user.role==='admin'||user.status_akun!=='aktif')return send(generic);
   const issued=await issueAuthOtp(env,user,'register',false);
   if(!issued.issued&&issued.cooldown)return send({success:false,message:'Tunggu '+issued.cooldown+' detik sebelum meminta kode baru.',cooldown:issued.cooldown},429);
   if(!issued.issued)return send(generic);
   return send(generic);
  }
  if(path==='/api/auth/lupa-password'&&method==='POST'){
   const retry=rateLimit(request,'auth-password-reset',5,15*60*1000);if(retry)return send({success:true,cooldown:OTP_COOLDOWN_SECONDS,message:'Jika email terdaftar, kode OTP reset password telah dikirim.'});
   if(!env.BREVO_API_KEY||!parseEmailSender(env.EMAIL_FROM))return send({success:false,message:'Pemulihan password sementara belum tersedia karena layanan email belum dikonfigurasi.'},503);
   const body=await request.json().catch(()=>({})),email=String(body.email||'').trim().toLowerCase();
   if(!email)return send({success:false,message:'Email wajib diisi.'},400);
   const generic={success:true,cooldown:OTP_COOLDOWN_SECONDS,message:'Jika email terdaftar, kode OTP reset password telah dikirim.'};
   if(!validCampusEmail(email))return send(generic);
   const user=(await rows(env,'users?select=id_user,nama,email,role,email_terverifikasi,status_akun&email=eq.'+encodeURIComponent(email)+'&limit=1'))[0];
   if(user&&user.status_akun==='aktif'&&user.email_terverifikasi&&user.role!=='admin'){
    try{await issueAuthOtp(env,user,'reset',false);}catch(_){/* identical response prevents account enumeration */ }
   }
   return send(generic);
  }
  if(path==='/api/auth/reset-password'&&method==='POST'){
   const retry=rateLimit(request,'auth-password-reset-verify',10,15*60*1000);if(retry)return send({success:false,message:'Terlalu banyak percobaan reset password. Coba lagi nanti.'},429,{'retry-after':String(retry)});
   const body=await request.json().catch(()=>({})),email=String(body.email||'').trim().toLowerCase(),code=String(body.kode||'').trim(),password=String(body.password_baru||'');
   if(!validCampusEmail(email)||!/^\d{6}$/.test(code))return send({success:false,message:'Kode tidak valid atau sudah kedaluwarsa. Silakan minta kode baru.'},400);
   if(password.length<6||password.length>72)return send({success:false,message:'Password baru harus terdiri dari 6 sampai 72 karakter.'},400);
   const user=(await rows(env,'users?select=id_user,email,role,email_terverifikasi,status_akun,otp_hash&email=eq.'+encodeURIComponent(email)+'&limit=1'))[0];
   if(!user||!user.otp_hash||!user.email_terverifikasi||user.status_akun!=='aktif'||user.role==='admin')return send({success:false,message:'Kode tidak valid atau sudah kedaluwarsa. Silakan minta kode baru.'},400);
   const digest=await otpDigest(email,code,env.JWT_SECRET),valid=constantTimeEqual(digest,user.otp_hash),passwordHash=valid?await bcrypt.hash(password,10):null;
   const result=await rows(env,'rpc/findcampus_consume_auth_otp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({p_user_id:user.id_user,p_expected_hash:user.otp_hash,p_is_valid:valid,p_action:'reset',p_password_hash:passwordHash,p_max_attempts:OTP_MAX_ATTEMPTS})});
   const state=Array.isArray(result)?result[0]:result;
   if(state?.status==='wrong')return send({success:false,message:state.remaining?'Kode salah. Sisa percobaan: '+state.remaining+'.':'Kode salah. Silakan minta kode baru.'},400);
   if(state?.status==='exhausted')return send({success:false,code:'OTP_HABIS',message:'Terlalu banyak percobaan salah. Silakan minta kode baru.'},429);
   if(state?.status!=='reset')return send({success:false,message:'Kode tidak valid atau sudah kedaluwarsa. Silakan minta kode baru.'},400);
   return send({success:true,message:'Password berhasil diubah. Silakan masuk dengan password baru.'});
  }
  if(path==='/api/auth/me'&&method==='GET'){
   const user=await requireUser(request,env);if(!user)return send({success:false,message:'Tidak terautentikasi.'},401);
   const data=(await rows(env,'users?select=id_user,nama,email,role,no_hp,foto_profil,status_verifikasi,status_akun&id_user=eq.'+user.id_user+'&limit=1'))[0];
   if(!data)return send({success:false,message:'User tidak ditemukan.'},404);
   return send({success:true,data:{...data,tipe:data.role,foto_profil:publicPhoto(data.foto_profil)}});
  }
  if(path==='/api/auth/logout'&&method==='POST')return send({success:true,message:'Berhasil logout.'},200,{'set-cookie':'token=; HttpOnly; Secure; SameSite=None; Path=/; Max-Age=0'});

  if(path==='/api/master/kategori'&&method==='GET')return send({success:true,data:await rows(env,'kategori?select=*&order=id_kategori.asc')});
  if(path==='/api/master/lokasi'&&method==='GET')return send({success:true,data:await rows(env,'lokasi?select=*&order=nama_lokasi.asc')});
  if(path==='/api/master/statistik'&&method==='GET'){const [total,returned]=await Promise.all([countRows(env,'laporan?select=id_laporan&status=in.(dipublikasikan,proses_klaim,siap_diambil,dikembalikan,diarsipkan)'),countRows(env,'laporan?select=id_laporan&status=eq.dikembalikan')]);return send({success:true,data:{total_laporan:total,dikembalikan:returned}});}
  if(path==='/api/laporan/statistik'&&method==='GET')return send({success:true,data:await getStatistics(env)});

  if(path==='/api/laporan/publik'&&method==='GET'){
   const p=new URLSearchParams({select:'*',status:'in.(dipublikasikan,proses_klaim)',order:'id_laporan.desc',limit:String(safeLimit(url.searchParams.get('limit'),12,50)),offset:String((safeLimit(url.searchParams.get('page'),1,100000)-1)*safeLimit(url.searchParams.get('limit'),12,50))});
   const keyword=(url.searchParams.get('keyword')||'').trim().replace(/[(),]/g,' ');
   if(keyword)p.set('or','(nama_barang.ilike.*'+keyword+'*,deskripsi.ilike.*'+keyword+'*)');
   const jenis=(url.searchParams.get('jenis')||'').toLowerCase();if(jenis==='hilang')p.set('jenis_laporan','eq.Hilang');if(jenis==='temuan')p.set('jenis_laporan','eq.Ditemukan');
   const kategori=url.searchParams.get('id_kategori'),lokasi=url.searchParams.get('id_lokasi');
   if(kategori&&/^\d+$/.test(kategori))p.set('id_kategori','eq.'+kategori);
   if(lokasi&&/^\d+$/.test(lokasi))p.set('id_lokasi','eq.'+lokasi);
   const data=await rows(env,'laporan?'+p.toString());
   return send({success:true,data:await Promise.all(data.map(row=>enrichReport(env,row)))});
  }
  if(path==='/api/laporan/saran'&&method==='GET'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   const id=Number(url.searchParams.get('id_laporan'));if(!Number.isInteger(id)||id<1)return send({success:false,message:'id_laporan wajib diisi.'},400);
   const base=(await rows(env,'laporan?select=*&id_laporan=eq.'+id+'&limit=1'))[0];if(!base)return send({success:true,data:[]});
   const owner=Number(base.id_user)===Number(actor.id_user),admin=actor.tipe==='admin';if(!['dipublikasikan','proses_klaim'].includes(base.status)&&!owner&&!admin)return send({success:false,message:'Laporan tidak ditemukan.'},404);
   const opposite=base.jenis_laporan==='Hilang'?'Ditemukan':'Hilang';
   const candidates=await rows(env,'laporan?select=*&jenis_laporan=eq.'+opposite+'&status=in.(dipublikasikan,proses_klaim)&id_user=neq.'+base.id_user+'&id_laporan=neq.'+id+'&order=id_laporan.desc&limit=200');
   const matches=candidates.map(row=>({...row,skor:similarityScore(base,row)})).filter(row=>Number(row.id_kategori)===Number(base.id_kategori)||row.skor>=55).sort((a,b)=>b.skor-a.skor||b.id_laporan-a.id_laporan).slice(0,4);
   return send({success:true,data:await Promise.all(matches.map(async row=>({...await enrichReport(env,row),skor:row.skor})))});
  }
  const detailMatch=path.match(/^\/api\/laporan\/detail\/(\d+)$/);
  if(detailMatch&&method==='GET'){
   const user=await requireUser(request,env);if(!user)return send({success:false,message:'Tidak terautentikasi.'},401);
   const item=await reportDetail(env,Number(detailMatch[1]),user);
   if(!item)return send({success:false,message:'Laporan tidak ditemukan.'},404);
   if(user)item.klaim_saya=(await rows(env,'klaim?select=status_klaim&id_laporan=eq.'+detailMatch[1]+'&id_user=eq.'+user.id_user+'&order=id_klaim.desc&limit=1'))[0]?.status_klaim||null;
   return send({success:true,data:item});
  }

  if(path==='/api/tersimpan'&&method==='GET'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   const saved=await rows(env,'barang_tersimpan?select=id_laporan&id_user=eq.'+actor.id_user+'&order=created_at.desc&limit=100');
   const ids=saved.map(x=>Number(x.id_laporan));
   if(url.searchParams.get('ids')==='1')return send({success:true,ids});
   const visible=ids.length?await rows(env,'laporan?select=*&status='+publicStatuses+'&id_laporan=in.('+ids.join(',')+')'):[];
   visible.sort((a,b)=>ids.indexOf(Number(a.id_laporan))-ids.indexOf(Number(b.id_laporan)));
   const pages=Math.max(1,Math.ceil(visible.length/12)),page=Math.min(pages,Math.max(1,Math.trunc(Number(url.searchParams.get('page'))||1)));
   const data=await Promise.all(visible.slice((page-1)*12,page*12).map(r=>enrichReport(env,r)));
   return send({success:true,data,ids,visible_ids:visible.map(r=>Number(r.id_laporan)),page,pages});
  }
  const saveMatch=path.match(/^\/api\/tersimpan\/(\d+)$/);
  if(saveMatch&&['PUT','DELETE'].includes(method)){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   const id=Number(saveMatch[1]),uid=Number(actor.id_user);
   if(method==='DELETE'){await db(env,'barang_tersimpan?id_user=eq.'+uid+'&id_laporan=eq.'+id,{method:'DELETE'});return send({success:true});}
   const report=(await rows(env,'laporan?select=id_laporan&id_laporan=eq.'+id+'&status='+publicStatuses+'&limit=1'))[0];
   if(!report)return send({success:false,message:'Laporan tidak tersedia.'},404);
   if(await countRows(env,'barang_tersimpan?select=id_laporan&id_user=eq.'+uid)>=100)return send({success:false,message:'Maksimal 100 barang tersimpan.'},400);
   await db(env,'barang_tersimpan?on_conflict=id_user,id_laporan',{method:'POST',headers:{'content-type':'application/json',prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify({id_user:uid,id_laporan:id})});
   return send({success:true});
  }
  if(path==='/api/pengambilan'&&method==='GET'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   const uid=Number(actor.id_user);
   // Kumpulkan jadwal aktif dan riwayat selesai dengan query batch.
   const [mine,claims]=await Promise.all([
    rows(env,'laporan?select=id_laporan&id_user=eq.'+uid+'&status=in.(siap_diambil,dikembalikan)&jenis_laporan=eq.Ditemukan&order=id_laporan.desc&limit=100'),
    rows(env,'klaim?select=id_laporan&id_user=eq.'+uid+'&status_klaim=eq.diterima&order=id_laporan.desc&limit=100')
   ]);
   const ids=[...new Set([...mine,...claims].map(r=>Number(r.id_laporan)).filter(id=>Number.isSafeInteger(id)&&id>0))].slice(0,100);
   if(!ids.length)return send({success:true,data:[]});
   const filter='id_laporan=in.('+ids.join(',')+')';
   const [reports,accepted,schedules,qrCodes]=await Promise.all([
    rows(env,'laporan?select=id_laporan,id_user,nama_barang,status,jenis_laporan,konfirmasi_penemu,konfirmasi_pemilik&'+filter+'&status=in.(siap_diambil,dikembalikan)&jenis_laporan=eq.Ditemukan'),
    rows(env,'klaim?select=id_laporan,id_klaim,id_user&'+filter+'&status_klaim=eq.diterima&order=id_klaim.desc'),
    rows(env,'jadwal_pengambilan?select=id_laporan,id_klaim,diusulkan_oleh,waktu,tempat,status,revisi&'+filter),
    rows(env,'serah_terima_qr?select=id_laporan,id_klaim,expires_at,used_at&'+filter)
   ]);
   const claimById=new Map();
   for(const c of accepted)if(!claimById.has(Number(c.id_laporan)))claimById.set(Number(c.id_laporan),c);
   const scheduleById=new Map(schedules.map(row=>[Number(row.id_laporan),row]));
   const qrById=new Map(qrCodes.map(row=>[Number(row.id_laporan),row]));
   const data=[];
   for(const report of reports){
    const id=Number(report.id_laporan),claim=claimById.get(id);
    if(!claim||![Number(report.id_user),Number(claim.id_user)].includes(uid))continue;
    const schedule=scheduleById.get(id),qr=qrById.get(id);
    data.push({id_laporan:id,nama_barang:report.nama_barang,role:Number(report.id_user)===uid?'penemu':'pemilik',
     status_laporan:report.status,jadwal:schedule&&Number(schedule.id_klaim)===Number(claim.id_klaim)?schedule:null,
     qr:qr&&Number(qr.id_klaim)===Number(claim.id_klaim)?{expires_at:qr.expires_at,used_at:qr.used_at}:null,
     konfirmasi_penemu:Boolean(report.konfirmasi_penemu),konfirmasi_pemilik:Boolean(report.konfirmasi_pemilik)});
   }
   return send({success:true,data});
  }
  const pickup=path.match(/^\/api\/pengambilan\/(\d+)(?:\/(jadwal|qr|scan))?$/);
  if(pickup){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   const id=Number(pickup[1]),uid=Number(actor.id_user),action=pickup[2],a=await pickupAccess(env,id,uid,{includeCompleted:!action&&method==='GET'});
   if(!a)return send({success:false,message:'Hanya penemu dan pemilik dengan klaim diterima yang dapat mengakses pengambilan.'},403);
   if(!action&&method==='GET')return send({success:true,data:await pickupData(env,id,a)});
   const key='id_laporan=eq.'+id+'&id_klaim=eq.'+a.claim.id_klaim;
   if(action==='jadwal'&&method==='PUT'){
    const body=await request.json().catch(()=>({})),current=(await rows(env,'jadwal_pengambilan?select=*&'+key))[0];
    let changed;
    if(body.aksi==='usul'){
     const waktu=new Date(body.waktu),tempat=String(body.tempat||'').trim();
     if(!Number.isFinite(waktu.getTime())||waktu.getTime()<=Date.now()||waktu.getTime()>Date.now()+90*86400000||!tempat||tempat.length>255)return send({success:false,message:'Pilih waktu mendatang (maksimal 90 hari) dan tempat yang valid.'},400);
     const patch={diusulkan_oleh:uid,waktu:waktu.toISOString(),tempat,status:'menunggu',updated_at:new Date().toISOString()};
     if(current){
      if(Number(body.revisi)!==current.revisi)return send({success:false,message:'Jadwal telah berubah. Muat ulang.'},409);
      changed=await rows(env,'jadwal_pengambilan?'+key+'&revisi=eq.'+current.revisi,{method:'PATCH',...writeJSON({...patch,revisi:current.revisi+1})});
     }else{
      changed=await rows(env,'jadwal_pengambilan',{method:'POST',...writeJSON({...patch,id_laporan:id,id_klaim:a.claim.id_klaim})});
     }
    }else if(['setujui','tolak'].includes(body.aksi)){
     if(!current||current.status!=='menunggu'||Number(current.diusulkan_oleh)===uid||Number(body.revisi)!==current.revisi)return send({success:false,message:'Hanya pihak penerima usulan dapat merespons jadwal terbaru.'},409);
     if(body.aksi==='setujui'&&new Date(current.waktu).getTime()<=Date.now())return send({success:false,message:'Waktu sudah lewat. Ajukan jadwal baru.'},400);
     changed=await rows(env,'jadwal_pengambilan?'+key+'&revisi=eq.'+current.revisi+'&status=eq.menunggu',{method:'PATCH',...writeJSON({status:body.aksi==='setujui'?'disetujui':'ditolak',revisi:current.revisi+1,updated_at:new Date().toISOString()})});
    }else return send({success:false,message:'Aksi jadwal tidak valid.'},400);
    if(!changed?.length)return send({success:false,message:'Jadwal telah berubah. Muat ulang.'},409);
    await insertNotifications(env,[{id_user:a.other,id_laporan:id,judul:'Jadwal pengambilan',pesan:'Jadwal '+a.report.nama_barang+' telah '+(body.aksi==='usul'?'diusulkan':body.aksi==='setujui'?'disetujui':'ditolak')+'. Buka Jadwal Serah Terima.'}]).catch(()=>{});
    return send({success:true,data:changed[0]});
   }
   if(action==='qr'&&method==='POST'){
    if(a.role!=='penemu')return send({success:false,message:'Hanya penemu yang dapat membuat QR.'},403);
    const old=(await rows(env,'serah_terima_qr?select=used_at&'+key))[0];
    if(old?.used_at)return send({success:false,message:'QR sudah diverifikasi.'},409);
    const token=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
    const expires_at=new Date(Date.now()+10*60000).toISOString(),hash=await digestToken(token);
    if(old){const changed=await rows(env,'serah_terima_qr?'+key+'&used_at=is.null',{method:'PATCH',...writeJSON({token_hash:hash,expires_at})});if(!changed.length)return send({success:false,message:'QR sudah digunakan.'},409);}
    else await db(env,'serah_terima_qr',{method:'POST',...writeJSON({id_laporan:id,id_klaim:a.claim.id_klaim,token_hash:hash,expires_at})});
    return send({success:true,data:{code:'FC1:'+id+':'+token,expires_at}});
   }
   if(action==='scan'&&method==='POST'){
    if(a.role!=='pemilik')return send({success:false,message:'Hanya pemilik terverifikasi yang dapat memindai QR.'},403);
    if(rateLimit(request,'qr-scan:'+uid,10,60000))return send({success:false,message:'Terlalu banyak percobaan.'},429);
    const body=await request.json().catch(()=>({})),m=String(body.code||'').match(/^FC1:(\d+):([a-f0-9]{32})$/);
    if(!m||Number(m[1])!==id)return send({success:false,message:'Kode QR tidak valid.'},400);
    const result=await rows(env,'rpc/findcampus_complete_pickup_qr',{method:'POST',...writeJSON({p_report_id:id,p_actor_id:uid,p_token_hash:await digestToken(m[2])})});
    return send({success:true,message:'QR berhasil diverifikasi. Barang resmi dikembalikan.',data:result});
   }
   return send({success:false,message:'Aksi pengambilan tidak tersedia.'},405);
  }
  if(path==='/api/visual-search'&&method==='POST'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   if(!env.AI)return send({success:false,message:'Model pencarian visual belum tersedia.'},503);
   if(rateLimit(request,'visual:'+actor.id_user,2,60000))return send({success:false,message:'Maksimal dua pencarian per menit.'},429);
   if(Number(request.headers.get('content-length')||0)>1100000)return send({success:false,message:'Foto terlalu besar.'},413);
   const form=await request.formData(),file=form.get('foto'),cat=Number(form.get('kategori')||0);
   if(!file||typeof file.arrayBuffer!=='function'||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>1000000)return send({success:false,message:'Pilih foto JPG/PNG/WebP maksimal 1 MB.'},400);
   const candidates=await rows(env,'laporan?select=*&status='+publicStatuses+'&foto=not.is.null'+(Number.isInteger(cat)&&cat>0?'&id_kategori=eq.'+cat:'')+'&order=id_laporan.desc&limit=6');
   const labels=await classifyImage(env,new Uint8Array(await file.arrayBuffer()));
   const results=await Promise.all(candidates.map(async r=>{
    try{
     const photo=publicPhoto(splitPhotos(r.foto)[0]);if(!photo)return null;
     const response=await fetch(photo);if(!response.ok||!/^image\/(jpeg|png|webp)/.test(response.headers.get('content-type')||'')||Number(response.headers.get('content-length')||0)>2000000)return null;
     const bytes=new Uint8Array(await response.arrayBuffer());if(bytes.length>2000000)return null;
     const score=visualLabelScore(labels,await classifyImage(env,bytes));return score>.025?{...await enrichReport(env,r),visual_score:Math.min(100,Math.round(score*100))}:null;
    }catch{return null;}
   }));
   return send({success:true,data:results.filter(Boolean).sort((a,b)=>b.visual_score-a.visual_score),dibandingkan:candidates.length});
  }

  if(path==='/api/dashboard/saya'&&method==='GET'){
   const user=await requireUser(request,env);if(!user)return send({success:false,message:'Tidak terautentikasi.'},401);
   const uid=Number(user.id_user),own='&id_user=eq.'+uid;
   const [active,returned,claims,recent,bases]=await Promise.all([
    countRows(env,'laporan?select=id_laporan'+own+'&status=in.(menunggu_verifikasi,dipublikasikan,proses_klaim,siap_diambil)'),
    countRows(env,'laporan?select=id_laporan'+own+'&status=eq.dikembalikan'),
    countRows(env,'klaim?select=id_klaim'+own+'&status_klaim=in.(menunggu,diterima)'),
    rows(env,'laporan?select=*'+own+'&order=id_laporan.desc&limit=6'),
    rows(env,'laporan?select=*'+own+'&status=in.(dipublikasikan,proses_klaim)&order=id_laporan.desc&limit=10')
   ]);
   const groups=await Promise.all(bases.map(async b=>(await matchCandidates(env,b)).map(r=>({base:b,match:r}))));
   const pairs=groups.flat().sort((a,b)=>b.match.skor-a.match.skor);
   const matches=await Promise.all(pairs.slice(0,10).map(async p=>({laporan_saya:{id_laporan:p.base.id_laporan,nama_barang:p.base.nama_barang},kandidat:await enrichReport(env,p.match)})));
   return send({success:true,data:{aktif:active,selesai:returned,klaim:claims,potensi_cocok:pairs.length,laporan:await Promise.all(recent.map(r=>enrichReport(env,r))),matches}});
  }
  if(path==='/api/laporan/riwayat-saya'&&method==='GET'){
   const user=await requireUser(request,env);if(!user)return send({success:false,message:'Tidak terautentikasi.'},401);
   const status=url.searchParams.get('status');const filter=['menunggu_verifikasi','dipublikasikan','proses_klaim','siap_diambil','dikembalikan','ditolak','diarsipkan'].includes(status)?'&status=eq.'+status:'';
   const data=await rows(env,'laporan?select=*&id_user=eq.'+user.id_user+filter+'&order=id_laporan.desc&limit=100');
   return send({success:true,data:await Promise.all(data.map(row=>enrichReport(env,row)))});
  }
  if(path==='/api/laporan/create'&&method==='POST'){
   const user=await requireUser(request,env);if(!user)return send({success:false,message:'Tidak terautentikasi.'},401);
   const {form,keys}=await uploadFormFiles(request,env,'files','findcampus-public-media','reports',user.id_user,3,false);
   const kind=String(form.get('jenis')||'').toLowerCase(),name=String(form.get('nama_barang')||'').trim(),category=Number(form.get('id_kategori')),location=Number(form.get('id_lokasi')),occurred=new Date(String(form.get('waktu_kejadian')||'')),description=String(form.get('deskripsi')||'').trim();
   if(!['hilang','temuan'].includes(kind)||name.length<1||name.length>200||!Number.isInteger(category)||category<1||!Number.isInteger(location)||location<1||!description||description.length>5000||Number.isNaN(occurred.getTime())){await storageDelete(env,'findcampus-public-media',keys).catch(()=>{});return send({success:false,message:'Semua kolom form wajib diisi.'},400);}
   const recent=await countRows(env,'laporan?select=id_laporan&id_user=eq.'+user.id_user+'&tanggal_laporan=gte.'+encodeURIComponent(new Date(Date.now()-86400000).toISOString()));
   if(recent>=10){await storageDelete(env,'findcampus-public-media',keys).catch(()=>{});return send({success:false,message:'Batas 10 laporan per 24 jam tercapai. Silakan coba lagi nanti.'},429);}
   const lost=kind==='hilang',status=lost?'dipublikasikan':'menunggu_verifikasi';
   try{
    const inserted=await rows(env,'laporan',{method:'POST',headers:{'content-type':'application/json',prefer:'return=representation'},body:JSON.stringify({id_user:user.id_user,id_kategori:category,id_lokasi:location,jenis_laporan:lost?'Hilang':'Ditemukan',nama_barang:name,detail_lokasi:String(form.get('detail_lokasi')||'').trim()||null,deskripsi:description,foto:keys.join(',')||null,waktu:occurred.toISOString(),status,tanggal_publikasi:lost?new Date().toISOString():null})});
    const reportId=inserted[0].id_laporan;
    if(lost)await db(env,'verifikasi',{method:'POST',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify({id_laporan:reportId,status_verifikasi:'disetujui',catatan:'Tayang otomatis (laporan hilang)'})});
    const admins=await rows(env,"users?select=id_user&role=eq.admin&status_akun=eq.aktif");
    await insertNotifications(env,admins.map(a=>({id_user:a.id_user,judul:lost?'Laporan hilang baru tayang':'Laporan baru menunggu verifikasi',pesan:(user.nama||'Pengguna')+' membuat laporan "'+name+'".',id_laporan:reportId})));
    if(lost&&ctx?.waitUntil)queueMatches(env,reportId,ctx);
    return send({success:true,message:lost?'Laporan berhasil dibuat dan langsung dipublikasikan.':'Laporan berhasil dibuat dan sedang menunggu verifikasi dari Admin.',data:{id_laporan:reportId,nama_barang:name,status}},201);
   }catch(e){await storageDelete(env,'findcampus-public-media',keys).catch(()=>{});throw e;}
  }
  const reportUpdate=path.match(/^\/api\/laporan\/update\/(\d+)$/);
  if(reportUpdate&&method==='PUT'){
   const user=await requireUser(request,env);if(!user)return send({success:false,message:'Tidak terautentikasi.'},401);
   const id=Number(reportUpdate[1]),current=(await rows(env,'laporan?select=id_user,status,jenis_laporan&id_laporan=eq.'+id+'&limit=1'))[0];
   if(!current)return send({success:false,message:'Laporan tidak ditemukan.'},404);
   if(Number(current.id_user)!==Number(user.id_user))return send({success:false,message:'Anda bukan pemilik laporan ini.'},403);
   const hilangAktif=String(current.jenis_laporan).toLowerCase()==='hilang'&&current.status==='dipublikasikan';
   if(!hilangAktif&&!['menunggu_verifikasi','ditolak'].includes(current.status))return send({success:false,message:'Laporan dengan status ini tidak dapat diubah.'},400);
   const body=await request.json().catch(()=>null),patch={};
   if(!body||typeof body!=='object'||Array.isArray(body))return send({success:false,message:'Data perubahan tidak valid.'},400);
   if(body.nama_barang!==undefined){if(typeof body.nama_barang!=='string'||!body.nama_barang.trim()||body.nama_barang.trim().length>150)return send({success:false,message:'Nama barang wajib diisi dan maksimal 150 karakter.'},400);patch.nama_barang=body.nama_barang.trim();}
   for(const col of ['id_kategori','id_lokasi']){
    if(body[col]!==undefined){const value=body[col];if(!['string','number'].includes(typeof value)||!/^\d+$/.test(String(value))||!Number.isSafeInteger(Number(value))||Number(value)<1||Number(value)>2147483647)return send({success:false,message:'Kategori atau lokasi tidak valid.'},400);patch[col]=Number(value);}
   }
   if(body.detail_lokasi!==undefined){if(typeof body.detail_lokasi!=='string'||body.detail_lokasi.trim().length>255)return send({success:false,message:'Detail lokasi maksimal 255 karakter.'},400);patch.detail_lokasi=body.detail_lokasi.trim()||null;}
   if(body.deskripsi!==undefined){if(typeof body.deskripsi!=='string'||!body.deskripsi.trim()||body.deskripsi.trim().length>5000)return send({success:false,message:'Deskripsi wajib diisi dan maksimal 5000 karakter.'},400);patch.deskripsi=body.deskripsi.trim();}
   if(body.waktu_kejadian!==undefined){
    const value=body.waktu_kejadian;
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?$/.test(value))return send({success:false,message:'Format waktu kejadian tidak valid.'},400);
    const date=new Date(value),day=new Date(value.slice(0,10)+'T00:00:00Z');
    if(!Number.isFinite(date.getTime())||!Number.isFinite(day.getTime())||day.toISOString().slice(0,10)!==value.slice(0,10)||date.getTime()>Date.now())return send({success:false,message:'Waktu kejadian tidak valid atau berada di masa depan.'},400);
    patch.waktu=date.toISOString();
   }
   if(!Object.keys(patch).length)return send({success:false,message:'Tidak ada data yang diubah.'},400);
   if(!hilangAktif){patch.status='menunggu_verifikasi';patch.alasan_tolak=null;}
   // Check the owner and state again in the update itself, not only in the earlier read.
   const target='laporan?id_laporan=eq.'+id+'&id_user=eq.'+Number(user.id_user)+'&status=eq.'+encodeURIComponent(current.status)+'&jenis_laporan=eq.'+encodeURIComponent(current.jenis_laporan);
   let changed;
   try{changed=await rows(env,target,{method:'PATCH',headers:{'content-type':'application/json',prefer:'return=representation'},body:JSON.stringify(patch)});}
   catch(e){if(e.code==='23503')return send({success:false,message:'Kategori atau lokasi tidak valid.'},400);throw e;}
   if(!Array.isArray(changed)||!changed.length)return send({success:false,message:'Laporan berubah atau tidak tersedia. Muat ulang halaman.'},409);
   if(hilangAktif&&ctx?.waitUntil)queueMatches(env,id,ctx);
   return send({success:true,message:hilangAktif?'Laporan barang hilang berhasil diperbarui dan tetap dipublikasikan.':'Laporan berhasil diperbarui.'});
  }
  const reportCancel=path.match(/^\/api\/laporan\/cancel\/(\d+)$/);
  if(reportCancel&&method==='DELETE'){
   const user=await requireUser(request,env);if(!user)return send({success:false,message:'Tidak terautentikasi.'},401);
   const id=Number(reportCancel[1]),current=(await rows(env,'laporan?select=id_user,status&id_laporan=eq.'+id+'&limit=1'))[0];
   if(!current)return send({success:false,message:'Laporan tidak ditemukan.'},404);
   if(Number(current.id_user)!==Number(user.id_user))return send({success:false,message:'Anda bukan pemilik laporan ini.'},403);
   if(!['menunggu_verifikasi','ditolak'].includes(current.status))return send({success:false,message:'Laporan yang sudah dipublikasikan tidak dapat dibatalkan.'},400);
   await db(env,'laporan?id_laporan=eq.'+id,{method:'DELETE',headers:{prefer:'return=minimal'}});
   return send({success:true,message:'Laporan berhasil dibatalkan.'});
  }
  const reportFound=path.match(/^\/api\/laporan\/ditemukan\/(\d+)$/);
  if(reportFound&&method==='PUT'){
   const user=await requireUser(request,env);if(!user)return send({success:false,message:'Tidak terautentikasi.'},401);
   const id=Number(reportFound[1]),row=(await rows(env,'laporan?select=id_user,nama_barang,jenis_laporan,status&id_laporan=eq.'+id+'&limit=1'))[0];
   if(!row)return send({success:false,message:'Laporan tidak ditemukan.'},404);
   if(Number(row.id_user)!==Number(user.id_user))return send({success:false,message:'Anda bukan pemilik laporan ini.'},403);
   if(row.jenis_laporan!=='Hilang')return send({success:false,message:'Hanya laporan barang hilang yang dapat ditandai ditemukan.'},400);
   if(row.status!=='dipublikasikan')return send({success:false,message:'Laporan ini tidak sedang aktif.'},400);
   await db(env,'laporan?id_laporan=eq.'+id,{method:'PATCH',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify({status:'dikembalikan'})});
   const admins=await rows(env,'users?select=id_user&role=eq.admin&status_akun=eq.aktif');
   await insertNotifications(env,admins.map(a=>({id_user:a.id_user,judul:'Barang hilang ditemukan',pesan:'Pemilik menandai "'+row.nama_barang+'" sudah ditemukan.',id_laporan:id})));
   return send({success:true,message:'Laporan ditandai sudah ditemukan.'});
  }
  if(path==='/api/klaim/create'&&method==='POST'){
   const user=await requireUser(request,env);if(!user)return send({success:false,message:'Tidak terautentikasi.'},401);
   const {form,keys}=await uploadFormFiles(request,env,'files','findcampus-private-evidence','claim-evidence',user.id_user,3,true);
   const reportId=Number(form.get('id_laporan')),evidence=String(form.get('deskripsi_bukti')||'').trim();
   if(!Number.isInteger(reportId)||reportId<1||!evidence||evidence.length>5000){await storageDelete(env,'findcampus-private-evidence',keys).catch(()=>{});return send({success:false,message:'ID Laporan dan bukti kepemilikan wajib diisi.'},400);}
   try{
    await atomicTransition(env,'claim_create',{id_laporan:reportId,id_user:Number(user.id_user),bukti_kepemilikan:evidence,foto_bukti:keys.join(',')||null,nama_pengaju:user.nama});
   }catch(error){await storageDelete(env,'findcampus-private-evidence',keys).catch(()=>{});throw error;}
   return send({success:true,message:'Pengajuan klaim berhasil dikirim. Menunggu verifikasi Admin.'},201);
  }
    if(path==='/api/klaim/admin/list'&&method==='GET'){
   const user=await requireUser(request,env);if(!user)return send({success:false,message:'Tidak terautentikasi.'},401);
   if(user.tipe!=='admin')return send({success:false,message:'Akses khusus Admin.'},403);
   const claims=await rows(env,'klaim?select=*&order=id_klaim.desc&limit=100');
   const data=await Promise.all(claims.map(async claim=>{
    const [report,claimant]=await Promise.all([
     rows(env,'laporan?select=nama_barang,id_user&id_laporan=eq.'+claim.id_laporan+'&limit=1'),
     rows(env,'users?select=nama,email&id_user=eq.'+claim.id_user+'&limit=1')
    ]);
    const [owner]=await rows(env,'users?select=nama&id_user=eq.'+(report[0]?.id_user||0)+'&limit=1');
    return {...claim,nama_barang:report[0]?.nama_barang||null,nama_pelapor:owner?.nama||null,nama_pengaju:claimant[0]?.nama||null,email_pengaju:claimant[0]?.email||null,foto_bukti:splitPhotos(claim.foto_bukti)};
   }));
   return send({success:true,data});
  }
  const verifyClaimMatch=path.match(/^\/api\/klaim\/verifikasi-klaim\/(\d+)$/);
  if(verifyClaimMatch&&method==='PUT'){
   const user=await requireUser(request,env);if(!user)return send({success:false,message:'Tidak terautentikasi.'},401);
   if(user.tipe!=='admin')return send({success:false,message:'Akses khusus Admin.'},403);
   const id=Number(verifyClaimMatch[1]),body=await request.json().catch(()=>({})),decision=body.keputusan,reason=String(body.alasan_tolak||'').trim();
   if(!['diterima','ditolak'].includes(decision))return send({success:false,message:'Keputusan harus diterima atau ditolak.'},400);
   if(decision==='ditolak'&&!reason)return send({success:false,message:'Alasan penolakan wajib diisi.'},400);
   await atomicTransition(env,'claim_review',{id_klaim:id,id_admin:Number(user.id_user),keputusan:decision,alasan_tolak:reason});
   return send({success:true,message:'Klaim berhasil '+decision+'.'});
  }
    if(path==='/api/admin/dashboard'&&method==='GET'){
   const user=await requireUser(request,env);if(!user)return send({success:false,message:'Tidak terautentikasi.'},401);if(user.tipe!=='admin')return send({success:false,message:'Akses khusus Admin.'},403);
   const [users,reports,claims,lateUsers,lateReports,lateClaims]=await Promise.all([
    countRows(env,"users?select=id_user&role=neq.admin&status_verifikasi=eq.menunggu"),
    countRows(env,"laporan?select=id_laporan&status=eq.menunggu_verifikasi"),
    countRows(env,"klaim?select=id_klaim&status_klaim=eq.menunggu"),
    countRows(env,"users?select=id_user&role=neq.admin&status_verifikasi=eq.menunggu&email_terverifikasi=eq.true&status_akun=eq.aktif&menunggu_sejak=lte."+encodeURIComponent(new Date(Date.now()-1800000).toISOString())),
    countRows(env,"laporan?select=id_laporan&status=eq.menunggu_verifikasi&tanggal_laporan=lte."+encodeURIComponent(new Date(Date.now()-86400000).toISOString())),
    countRows(env,"klaim?select=id_klaim&status_klaim=eq.menunggu&tanggal_klaim=lte."+encodeURIComponent(new Date(Date.now()-86400000).toISOString()))
   ]);
   const filters = {
    total_laporan: 'laporan?select=id_laporan',
    total_laporan_aktif: 'laporan?select=id_laporan&status=in.(dipublikasikan,proses_klaim,siap_diambil)',
    total_hilang: 'laporan?select=id_laporan&jenis_laporan=eq.Hilang',
    total_temuan: 'laporan?select=id_laporan&jenis_laporan=eq.Ditemukan',
    total_klaim: 'klaim?select=id_klaim',
    total_dikembalikan: 'laporan?select=id_laporan&status=eq.dikembalikan',
    total_diarsipkan: 'laporan?select=id_laporan&status=eq.diarsipkan',
    total_pengguna: 'users?select=id_user&role=neq.admin',
    total_abuse_baru: 'laporan_abuse?select=id_abuse&status=eq.baru'
   };
   const totals = Object.fromEntries(await Promise.all(Object.entries(filters).map(async ([key, query]) => [key, await countRows(env, query)])));
   return send({success:true,data:{...totals,total_menunggu_verifikasi:reports,total_user_menunggu:users,total_laporan_menunggu:reports,total_klaim_menunggu:claims,terlambat:{akun:lateUsers,laporan:lateReports,klaim:lateClaims},batas_menit:{akun:30,laporan:1440,klaim:1440}}});
  }
  if(path==='/api/admin/grafik'&&method==='GET'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);if(actor.tipe!=='admin')return send({success:false,message:'Akses khusus Admin.'},403);
   const start=new Date();start.setDate(start.getDate()-56);
   const [reports,statusRows]=await Promise.all([rows(env,'laporan?select=tanggal_laporan,jenis_laporan&tanggal_laporan=gte.'+encodeURIComponent(start.toISOString())+'&order=tanggal_laporan.asc&limit=2000'),rows(env,'laporan?select=status&limit=2000')]);
   const monday=d=>{const x=new Date(d);x.setHours(0,0,0,0);x.setDate(x.getDate()-((x.getDay()+6)%7));return x;},fmt=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
   const first=monday(new Date()),weeks=[];for(let i=7;i>=0;i--){const d=new Date(first);d.setDate(first.getDate()-i*7);weeks.push({awal:fmt(d),hilang:0,temuan:0});}
   for(const row of reports){const slot=weeks.find(w=>w.awal===fmt(monday(new Date(row.tanggal_laporan))));if(slot)slot[row.jenis_laporan==='Hilang'?'hilang':'temuan']++;}
   const counts={};for(const row of statusRows)counts[row.status]=(counts[row.status]||0)+1;
   return send({success:true,data:{minggu:weeks,status:Object.entries(counts).map(([status,total])=>({status,total}))}});
  }
  if(path==='/api/admin/export-laporan'&&method==='GET'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);if(actor.tipe!=='admin')return send({success:false,message:'Akses khusus Admin.'},403);
   const all=await rows(env,'laporan?select=*&order=tanggal_laporan.asc&limit=5000');
   const month=url.searchParams.get('bulan'),kind=(url.searchParams.get('jenis')||'').toLowerCase();
   let data=all;
   if(month){if(!/^\\d{4}-(0[1-9]|1[0-2])$/.test(month))return send({success:false,message:'Format bulan harus YYYY-MM.'},400);data=data.filter(x=>String(x.tanggal_laporan||'').startsWith(month));}
   if(kind){const wanted={hilang:'Hilang',temuan:'Ditemukan',ditemukan:'Ditemukan'}[kind];if(!wanted)return send({success:false,message:'Jenis harus Hilang atau Ditemukan.'},400);data=data.filter(x=>x.jenis_laporan===wanted);}
   const cell=value=>{let text=value===null||value===undefined?'':String(value);const first=text.charAt(0);if('=+-@'.includes(first)||first==='\t'||first==='\r')text="'"+text;return '"'+text.replace(/"/g,'""')+'"';};
   const lines=[['ID Laporan','Jenis','Nama Barang','Lokasi','Detail Lokasi','Waktu Kejadian','Status','Tanggal Laporan','Pelapor'].map(cell).join(',')];
   for(const row of data){const [location,owner]=await Promise.all([rows(env,'lokasi?select=nama_lokasi&id_lokasi=eq.'+row.id_lokasi+'&limit=1'),rows(env,'users?select=nama&id_user=eq.'+row.id_user+'&limit=1')]);lines.push([row.id_laporan,row.jenis_laporan,row.nama_barang,location[0]?.nama_lokasi,row.detail_lokasi,row.waktu,row.status,row.tanggal_laporan,owner[0]?.nama].map(cell).join(','));}
   return new Response('\\uFEFF'+lines.join('\\r\\n')+'\\r\\n',{status:200,headers:{...HEADERS,...corsHeaders,'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename="rekap-findcampus.csv"'}});
  }
  if(path==='/api/admin/laporan/menunggu'&&method==='GET'){
   const user=await requireUser(request,env);if(!user)return send({success:false,message:'Tidak terautentikasi.'},401);if(user.tipe!=='admin')return send({success:false,message:'Akses khusus Admin.'},403);
   const reports=await rows(env,"laporan?select=*&status=eq.menunggu_verifikasi&order=id_laporan.asc&limit=100");
   const data=await Promise.all(reports.map(async row=>{const [owner,location]=await Promise.all([rows(env,'users?select=nama,status_verifikasi&id_user=eq.'+row.id_user+'&limit=1'),rows(env,'lokasi?select=nama_lokasi&id_lokasi=eq.'+row.id_lokasi+'&limit=1')]);return {...reportShape(row),nama_pelapor:owner[0]?.nama||null,status_verifikasi_pelapor:owner[0]?.status_verifikasi||null,nama_lokasi:location[0]?.nama_lokasi||null,menunggu_menit:Math.floor((Date.now()-new Date(row.tanggal_laporan).getTime())/60000),terlambat:Date.now()-new Date(row.tanggal_laporan).getTime()>=86400000};}));
   return send({success:true,data});
  }
  const adminVerifyReport=path.match(/^\/api\/admin\/laporan\/(\d+)\/verifikasi$/);
  if(adminVerifyReport&&method==='PUT'){
   const user=await requireUser(request,env);if(!user)return send({success:false,message:'Tidak terautentikasi.'},401);if(user.tipe!=='admin')return send({success:false,message:'Akses khusus Admin.'},403);
   const id=Number(adminVerifyReport[1]),body=await request.json().catch(()=>({})),decision=body.tindakan,reason=String(body.alasan_tolak||'').trim();
   if(!['setujui','tolak'].includes(decision))return send({success:false,message:'Tindakan harus setujui atau tolak.'},400);
   if(decision==='tolak'&&!reason)return send({success:false,message:'Alasan penolakan wajib diisi.'},400);
   await atomicTransition(env,'report_verify',{id_laporan:id,id_admin:Number(user.id_user),tindakan:decision,alasan_tolak:reason});
   if(decision==='setujui'&&ctx?.waitUntil)queueMatches(env,id,ctx);
   return send({success:true,message:decision==='setujui'?'Laporan #'+id+' disetujui dan dipublikasikan.':'Laporan #'+id+' ditolak.'});
  }
    if(path==='/api/admin/users'&&method==='GET'){
   const user=await requireUser(request,env);if(!user)return send({success:false,message:'Tidak terautentikasi.'},401);if(user.tipe!=='admin')return send({success:false,message:'Akses khusus Admin.'},403);
   const data=await rows(env,'users?select=id_user,nama,email,role,no_hp,status_akun,status_verifikasi,kartu_identitas,created_at,email_terverifikasi,menunggu_sejak&order=id_user.desc');
   return send({success:true,data:data.map(x=>{const pending=x.status_verifikasi==='menunggu'&&x.role!=='admin'&&x.email_terverifikasi;const minutes=pending?Math.floor((Date.now()-new Date(x.menunggu_sejak||x.created_at).getTime())/60000):null;return {...x,tipe:x.role,punya_kartu:Boolean(x.kartu_identitas),...(pending?{menunggu_menit:minutes,terlambat:minutes>=30}:{})};})});
  }
  const userStatusMatch=path.match(/^\/api\/admin\/users\/status\/(\d+)$/);
  if(userStatusMatch&&method==='PUT'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);if(actor.tipe!=='admin')return send({success:false,message:'Akses khusus Admin.'},403);
   const id=Number(userStatusMatch[1]),body=await request.json().catch(()=>({}));if(!['aktif','nonaktif'].includes(body.status_akun))return send({success:false,message:'Status akun harus aktif atau nonaktif.'},400);if(id===Number(actor.id_user))return send({success:false,message:'Anda tidak bisa mengubah status akun Anda sendiri.'},400);
   const result=await db(env,'users?id_user=eq.'+id,{method:'PATCH',headers:{'content-type':'application/json',prefer:'return=representation'},body:JSON.stringify({status_akun:body.status_akun})});const changed=await result.json();if(!changed.length)return send({success:false,message:'Pengguna tidak ditemukan.'},404);
   return send({success:true,message:'Status pengguna diubah menjadi '+body.status_akun+'.'});
  }
  const verifyUserMatch=path.match(/^\/api\/admin\/users\/verifikasi\/(\d+)$/);
  if(verifyUserMatch&&method==='PUT'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);if(actor.tipe!=='admin')return send({success:false,message:'Akses khusus Admin.'},403);
   const id=Number(verifyUserMatch[1]),body=await request.json().catch(()=>({}));if(!['terverifikasi','ditolak'].includes(body.status_verifikasi))return send({success:false,message:'Status verifikasi tidak valid.'},400);
   const target=(await rows(env,'users?select=id_user,email_terverifikasi,status_akun,kartu_identitas,role&id_user=eq.'+id+'&role=neq.admin&limit=1'))[0];
   if(!target)return send({success:false,message:'Pengguna tidak ditemukan.'},404);
   if(!target.email_terverifikasi)return send({success:false,message:'Email pengguna belum diverifikasi melalui OTP.'},409);
   if(target.status_akun!=='aktif')return send({success:false,message:'Akun pengguna tidak aktif.'},409);
   if(body.status_verifikasi==='terverifikasi'&&!target.kartu_identitas)return send({success:false,message:'Kartu identitas pengguna belum tersedia.'},409);
   const result=await db(env,"users?id_user=eq."+id+"&role=neq.admin",{method:'PATCH',headers:{'content-type':'application/json',prefer:'return=representation'},body:JSON.stringify({status_verifikasi:body.status_verifikasi})});const changed=await result.json();if(!changed.length)return send({success:false,message:'Pengguna tidak ditemukan.'},404);
   await insertNotifications(env,[{id_user:id,judul:body.status_verifikasi==='terverifikasi'?'Identitas terverifikasi':'Verifikasi identitas ditolak',pesan:body.status_verifikasi==='terverifikasi'?'Kartu identitas Anda telah diverifikasi oleh Admin.':'Kartu identitas Anda ditolak. Hubungi Admin untuk informasi lebih lanjut.'}]);
   return send({success:true,message:'Pengguna '+body.status_verifikasi+'.'});
  }
  const userCardMatch=path.match(/^\/api\/admin\/users\/(\d+)\/kartu$/);
  if(userCardMatch&&method==='GET'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);if(actor.tipe!=='admin')return send({success:false,message:'Akses khusus Admin.'},403);
   const id=Number(userCardMatch[1]),userRow=(await rows(env,'users?select=kartu_identitas&id_user=eq.'+id+'&limit=1'))[0];if(!userRow?.kartu_identitas)return send({success:false,message:'Kartu identitas tidak ditemukan.'},404);
   return new Response(null,{status:302,headers:{...corsHeaders,'location':await signedUrl(env,'findcampus-private-evidence',userRow.kartu_identitas,180),'cache-control':'no-store'}});
  }
  if(path==='/api/admin/lokasi'&&method==='POST'||path==='/api/admin/kategori'&&method==='POST'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);if(actor.tipe!=='admin')return send({success:false,message:'Akses khusus Admin.'},403);
   const body=await request.json().catch(()=>({})),isLocation=path.endsWith('/lokasi'),table=isLocation?'lokasi':'kategori',column=isLocation?'nama_lokasi':'nama_kategori',name=String(body[column]||'').trim();
   if(!name||name.length>80)return send({success:false,message:'Nama '+(isLocation?'lokasi':'kategori')+' wajib diisi dan maksimal 80 karakter.'},400);
   try{const data=await rows(env,table,{method:'POST',headers:{'content-type':'application/json',prefer:'return=representation'},body:JSON.stringify({[column]:name})});return send({success:true,message:(isLocation?'Lokasi':'Kategori')+' berhasil ditambahkan.',data:data[0]},201);}catch(e){if(e.status===409)return send({success:false,message:'Nama sudah ada.'},400);throw e;}
  }
  const masterDelete=path.match(/^\/api\/admin\/(lokasi|kategori)\/(\d+)$/);
  if(masterDelete&&method==='DELETE'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);if(actor.tipe!=='admin')return send({success:false,message:'Akses khusus Admin.'},403);
   const table=masterDelete[1],id=Number(masterDelete[2]),pk=table==='lokasi'?'id_lokasi':'id_kategori';
   try{const result=await db(env,table+'?'+pk+'=eq.'+id,{method:'DELETE',headers:{prefer:'return=representation'}});const data=await result.json();if(!data.length)return send({success:false,message:'Data tidak ditemukan.'},404);return send({success:true,message:(table==='lokasi'?'Lokasi':'Kategori')+' berhasil dihapus.'});}catch(e){if(e.status===409)return send({success:false,message:'Data tidak bisa dihapus karena masih digunakan laporan.'},400);throw e;}
  }
  if(path==='/api/admin/abuse'&&method==='POST'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   const body=await request.json().catch(()=>({})),reason=String(body.alasan||'').trim(),reportId=body.id_laporan?Number(body.id_laporan):null;
   if(!reason||reason.length>2000)return send({success:false,message:'Alasan pelaporan wajib diisi dan maksimal 2000 karakter.'},400);
   let target=null;if(reportId){target=(await rows(env,'laporan?select=id_user&id_laporan=eq.'+reportId+'&limit=1'))[0];if(!target)return send({success:false,message:'Laporan tidak ditemukan.'},404);}
   await db(env,'laporan_abuse',{method:'POST',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify({id_pelapor:actor.id_user,id_laporan:reportId,id_terlapor:target?.id_user||null,alasan:reason,status:'baru'})});
   return send({success:true,message:'Laporan penyalahgunaan berhasil dikirim ke Admin.'},201);
  }
  if(path==='/api/admin/abuse'&&method==='GET'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);if(actor.tipe!=='admin')return send({success:false,message:'Akses khusus Admin.'},403);
   const abuse=await rows(env,'laporan_abuse?select=*&order=created_at.desc&limit=100'),data=await Promise.all(abuse.map(async a=>{const [reporter,target,report]=await Promise.all([rows(env,'users?select=nama&id_user=eq.'+a.id_pelapor+'&limit=1'),a.id_terlapor?rows(env,'users?select=nama&id_user=eq.'+a.id_terlapor+'&limit=1'):Promise.resolve([]),a.id_laporan?rows(env,'laporan?select=nama_barang,status&id_laporan=eq.'+a.id_laporan+'&limit=1'):Promise.resolve([])]);return {...a,nama_pelapor:reporter[0]?.nama||null,nama_terlapor:target[0]?.nama||null,nama_barang:report[0]?.nama_barang||null,status_laporan:report[0]?.status||null};}));
   return send({success:true,data});
  }
  const abuseStatus=path.match(/^\/api\/admin\/abuse\/status\/(\d+)$/);
  if(abuseStatus&&method==='PUT'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);if(actor.tipe!=='admin')return send({success:false,message:'Akses khusus Admin.'},403);
   const body=await request.json().catch(()=>({}));if(!['ditinjau','selesai'].includes(body.status))return send({success:false,message:'Status harus ditinjau atau selesai.'},400);
   const result=await db(env,'laporan_abuse?id_abuse=eq.'+abuseStatus[1],{method:'PATCH',headers:{'content-type':'application/json',prefer:'return=representation'},body:JSON.stringify({status:body.status})});if(!(await result.json()).length)return send({success:false,message:'Laporan abuse tidak ditemukan.'},404);return send({success:true,message:'Status laporan diubah menjadi '+body.status+'.'});
  }
  const adminTakedown=path.match(/^\/api\/admin\/laporan\/(\d+)\/takedown$/);
  if(adminTakedown&&method==='PUT'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);if(actor.tipe!=='admin')return send({success:false,message:'Akses khusus Admin.'},403);
   const id=Number(adminTakedown[1]),body=await request.json().catch(()=>({})),reason=String(body.alasan||'').trim();
   if(!reason||reason.length>2000)return send({success:false,message:'Alasan takedown wajib diisi dan maksimal 2000 karakter.'},400);
   await atomicTransition(env,'report_takedown',{id_laporan:id,id_admin:Number(actor.id_user),alasan:reason});
   return send({success:true,message:'Laporan #'+id+' berhasil diturunkan (takedown).'});
  }
  const publicProfileMatch=path.match(/^\/api\/profil\/(\d+)$/);
  if(publicProfileMatch&&method==='GET'){
   const id=Number(publicProfileMatch[1]),profile=(await rows(env,"users?select=id_user,nama,role,foto_profil,latar_profil,status_verifikasi,status_akun,created_at&id_user=eq."+id+"&status_akun=eq.aktif&limit=1"))[0];
   if(!profile||profile.role!=='admin'&&profile.status_verifikasi!=='terverifikasi')return send({success:false,message:'Profil tidak ditemukan.'},404);
   const [stats,reports]=await Promise.all([getStatistics(env,id),rows(env,"laporan?select=id_laporan,nama_barang,jenis_laporan,status,foto,tanggal_laporan&id_user=eq."+id+"&status=in.(dipublikasikan,proses_klaim)&order=id_laporan.desc&limit=5")]);
   const {status_akun,...safe}=profile;return send({success:true,data:{...safe,tipe:safe.role,foto_profil:publicPhoto(safe.foto_profil),latar_profil:safe.latar_profil?.startsWith('file:')?'file:'+publicPhoto(safe.latar_profil.slice(5)):safe.latar_profil,statistik:stats,laporan_aktif:reports.map(reportShape)}});
  }
  const handoffMatch=path.match(/^\/api\/laporan\/konfirmasi-serah-terima\/(\d+)$/);
  if(handoffMatch&&method==='PUT'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   const id=Number(handoffMatch[1]);
   const result=await atomicTransition(env,'handoff_confirm',{id_laporan:id,id_user:Number(actor.id_user),nama_pengguna:actor.nama});
   const complete=Boolean(result?.selesai);
   return send({success:true,message:complete?'Serah terima selesai. Barang resmi dikembalikan.':'Konfirmasi Anda berhasil. Menunggu konfirmasi pihak lainnya.',data:{selesai:complete}});
  }
  if(path.startsWith('/api/klaim/bukti/')&&method==='GET'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   const key=decodeURIComponent(path.slice('/api/klaim/bukti/'.length));
   if(!key||key.startsWith('/')||key.includes('\\')||key.split('/').some(x=>!x||x==='.'||x==='..'))return send({success:false,message:'File bukti tidak valid.'},400);
   const claims=await rows(env,'klaim?select=id_user,id_laporan,foto_bukti'),match=claims.find(c=>splitPhotos(c.foto_bukti).includes(key));
   if(!match)return send({success:false,message:'File tidak ditemukan.'},404);
   const report=(await rows(env,'laporan?select=id_user&id_laporan=eq.'+match.id_laporan+'&limit=1'))[0],isAdmin=actor.tipe==='admin';
   if(!isAdmin&&Number(match.id_user)!==Number(actor.id_user)&&Number(report?.id_user)!==Number(actor.id_user))return send({success:false,message:'Anda tidak berhak melihat file ini.'},403);
   return new Response(null,{status:302,headers:{...corsHeaders,location:await signedUrl(env,'findcampus-private-evidence',key,180),'cache-control':'no-store'}});
  }
  if(path==='/api/profil/foto'&&method==='POST'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   const {form,keys}=await uploadFormFiles(request,env,'file','findcampus-public-media','profiles',actor.id_user,1,false);if(!keys[0])return send({success:false,message:'Pilih file gambar terlebih dahulu.'},400);
   const previous=(await rows(env,'users?select=foto_profil&id_user=eq.'+actor.id_user+'&limit=1'))[0];
   await db(env,'users?id_user=eq.'+actor.id_user,{method:'PATCH',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify({foto_profil:keys[0]})});
   return send({success:true,message:'Foto profil diperbarui.',data:{foto_profil:publicPhoto(keys[0])}});
  }
  if(path==='/api/profil/foto'&&method==='DELETE'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   await db(env,'users?id_user=eq.'+actor.id_user,{method:'PATCH',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify({foto_profil:null})});
   return send({success:true,message:'Foto profil dikembalikan ke bawaan.'});
  }
  if(path==='/api/profil/latar'&&method==='POST'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   const {keys}=await uploadFormFiles(request,env,'file','findcampus-public-media','profiles-backgrounds',actor.id_user,1,false);if(!keys[0])return send({success:false,message:'Pilih file gambar terlebih dahulu.'},400);
   await db(env,'users?id_user=eq.'+actor.id_user,{method:'PATCH',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify({latar_profil:'file:'+keys[0]})});
   return send({success:true,message:'Latar profil diperbarui.',data:{latar_profil:'file:'+publicPhoto(keys[0])}});
  }
  if(path==='/api/profil/latar'&&method==='PUT'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   const body=await request.json().catch(()=>({})),preset=String(body.preset||'');if(!['kampus','senja','laut','lembayung','polos'].includes(preset))return send({success:false,message:'Pilihan latar tidak dikenal.'},400);
   await db(env,'users?id_user=eq.'+actor.id_user,{method:'PATCH',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify({latar_profil:'preset:'+preset})});
   return send({success:true,message:'Latar profil diperbarui.',data:{latar_profil:'preset:'+preset}});
  }
  if(path==='/api/profil/latar'&&method==='DELETE'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   await db(env,'users?id_user=eq.'+actor.id_user,{method:'PATCH',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify({latar_profil:null})});
   return send({success:true,message:'Latar profil dikembalikan ke bawaan.'});
  }
  const chatHistory=path.match(/^\/api\/chat\/riwayat\/(\d+)$/);
  if(chatHistory&&method==='GET'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   const reportId=Number(chatHistory[1]),other=Number(url.searchParams.get('dengan'));if(!other||other===Number(actor.id_user))return send({success:false,message:'Laporan dan lawan bicara wajib ditentukan.'},400);
   const report=(await rows(env,'laporan?select=id_user&id_laporan=eq.'+reportId+'&limit=1'))[0];if(!report)return send({success:false,message:'Laporan tidak ditemukan.'},404);
   const claimant=(await rows(env,"klaim?select=id_user&id_laporan=eq."+reportId+"&status_klaim=in.(menunggu,diterima)&id_user=eq."+actor.id_user+"&limit=1")).length>0;
   const otherClaim=(await rows(env,"klaim?select=id_user&id_laporan=eq."+reportId+"&status_klaim=in.(menunggu,diterima)&id_user=eq."+other+"&limit=1")).length>0;
   if(Number(report.id_user)!==Number(actor.id_user)&&Number(report.id_user)!==other&&!claimant&&!otherClaim)return send({success:false,message:'Percakapan tidak diizinkan.'},403);
   const filter='(and(id_pengirim.eq.'+actor.id_user+',id_penerima.eq.'+other+'),and(id_pengirim.eq.'+other+',id_penerima.eq.'+actor.id_user+'))';
   const messages=(await rows(env,'chat?select=id_chat,id_laporan,id_pengirim,id_penerima,pesan,gambar,created_at:tanggal_kirim,status_baca&id_laporan=eq.'+reportId+'&or='+encodeURIComponent(filter)+'&order=id_chat.desc&limit=100')).reverse();
   await db(env,'chat?id_laporan=eq.'+reportId+'&id_pengirim=eq.'+other+'&id_penerima=eq.'+actor.id_user+'&status_baca=eq.false',{method:'PATCH',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify({status_baca:true})});
   const data=await Promise.all(messages.map(async m=>{const sender=(await rows(env,'users?select=nama&id_user=eq.'+m.id_pengirim+'&limit=1'))[0];return {...m,nama_pengirim:sender?.nama||null,ada_gambar:Boolean(m.gambar),gambar:await chatAttachmentUrl(env,m.gambar,m.id_pengirim)};}));
   return send({success:true,data});
  }
  if(path==='/api/chat/send'&&method==='POST'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   const body=await request.json().catch(()=>({})),reportId=Number(body.id_laporan),receiverId=Number(body.id_penerima),message=String(body.pesan||'').trim().slice(0,1000),image=body.gambar?String(body.gambar):null;
   if(!Number.isInteger(reportId)||reportId<1||!Number.isInteger(receiverId)||receiverId<1||receiverId===Number(actor.id_user)||(!message&&!image))return send({success:false,message:'Pesan tidak valid.'},400);
   if(image&&(!image.startsWith('chat/'+actor.id_user+'/')||image.includes('\\')||image.split('/').some(x=>!x||x==='.'||x==='..')||!/[.](jpe?g|png|webp|gif)$/i.test(image)))return send({success:false,message:'File gambar tidak valid.'},400);
   const report=(await rows(env,'laporan?select=id_user,nama_barang,status&id_laporan=eq.'+reportId+'&limit=1'))[0];if(!report)return send({success:false,message:'Laporan tidak ditemukan.'},404);
   const sender=Number(actor.id_user),owner=Number(report.id_user);
   if(owner!==sender&&owner!==receiverId)return send({success:false,message:'Percakapan tidak diizinkan.'},403);
   if(owner===sender || report.status !== 'dipublikasikan'){
    const contact = owner===sender ? receiverId : sender;
    const participant=(await rows(env,'chat?select=id_chat&id_laporan=eq.'+reportId+'&or='+encodeURIComponent('(and(id_pengirim.eq.'+sender+',id_penerima.eq.'+receiverId+'),and(id_pengirim.eq.'+receiverId+',id_penerima.eq.'+sender+'))')+'&limit=1')).length>0;
    const claimant=(await rows(env,"klaim?select=id_klaim&id_laporan=eq."+reportId+"&id_user=eq."+contact+"&status_klaim=in.(menunggu,diterima)&limit=1")).length>0;
    if(!participant&&!claimant)return send({success:false,message:'Percakapan tidak diizinkan.'},403);
   }
   const recipient=(await rows(env,"users?select=id_user&id_user=eq."+receiverId+"&status_akun=eq.aktif&limit=1"))[0];if(!recipient)return send({success:false,message:'Penerima tidak ditemukan.'},404);
   const inserted=await rows(env,'chat',{method:'POST',headers:{'content-type':'application/json',prefer:'return=representation'},body:JSON.stringify({id_laporan:reportId,id_pengirim:sender,id_penerima:receiverId,pesan:message,gambar:image})});
   const saved=inserted[0],title='Pesan baru',existing=await rows(env,"notifikasi?select=id_notifikasi&id_user=eq."+receiverId+"&id_laporan=eq."+reportId+"&judul=eq.Pesan%20baru&status_baca=eq.false&limit=1");
   if(!existing.length)await insertNotifications(env,[{id_user:receiverId,judul:title,pesan:(actor.nama||'Pengguna')+' mengirim pesan tentang "'+report.nama_barang+'".',id_laporan:reportId}]);
   return send({success:true,data:{...saved,created_at:saved.tanggal_kirim,nama_pengirim:actor.nama}},201);
  }
  if(path==='/api/chat/presence'&&method==='GET'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   const other=Number(url.searchParams.get('user')),reportId=Number(url.searchParams.get('report'));
   if(!Number.isSafeInteger(other)||other<1||other===Number(actor.id_user)||!Number.isSafeInteger(reportId)||reportId<1)return send({success:false,message:'Percakapan tidak valid.'},400);
   const reports=await rows(env,'laporan?select=id_user&id_laporan=eq.'+reportId+'&limit=1');
   const owner=Number(reports[0]?.id_user);
   if(!owner||(owner!==other&&owner!==Number(actor.id_user)))return send({success:false,message:'Percakapan tidak tersedia.'},403);
   if(owner===Number(actor.id_user)){
    const pair=await rows(env,'chat?select=id_chat&id_laporan=eq.'+reportId+'&id_pengirim=eq.'+actor.id_user+'&id_penerima=eq.'+other+'&limit=1');
    const reverse=pair.length?pair:await rows(env,'chat?select=id_chat&id_laporan=eq.'+reportId+'&id_pengirim=eq.'+other+'&id_penerima=eq.'+actor.id_user+'&limit=1');
    if(!reverse.length)return send({success:false,message:'Percakapan tidak tersedia.'},403);
   }
   const states=await rows(env,'chat_presence?select=last_seen_at,typing_report_id,typing_to_user_id,typing_until&id_user=eq.'+other+'&limit=1');
   const state=states[0],now=Date.now(),online=Boolean(state&&Date.parse(state.last_seen_at)>now-45000);
   return send({success:true,data:{online,typing:Boolean(online&&Number(state.typing_report_id)===reportId&&Number(state.typing_to_user_id)===Number(actor.id_user)&&Date.parse(state.typing_until)>now)}});
  }
  if(path==='/api/chat/presence'&&method==='POST'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   const body=await request.json().catch(()=>({}));
   const online=body.online!==false,reportId=Number(body.report_id),toId=Number(body.to_user_id);
   let typing=false;
   if(online&&body.typing===true&&Number.isSafeInteger(reportId)&&reportId>0&&Number.isSafeInteger(toId)&&toId>0&&toId!==Number(actor.id_user)){
    const pair='id_laporan=eq.'+reportId+'&id_pengirim=eq.'+actor.id_user+'&id_penerima=eq.'+toId+'&limit=1';
    const reverse='id_laporan=eq.'+reportId+'&id_pengirim=eq.'+toId+'&id_penerima=eq.'+actor.id_user+'&limit=1';
    typing=Boolean((await rows(env,'chat?select=id_chat&'+pair)).length||(await rows(env,'chat?select=id_chat&'+reverse)).length);
   }
   await db(env,'chat_presence?on_conflict=id_user',{method:'POST',headers:{'content-type':'application/json',prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({
    id_user:actor.id_user,last_seen_at:new Date(Date.now()+(online?0:-60000)).toISOString(),
    typing_report_id:typing?reportId:null,typing_to_user_id:typing?toId:null,
    typing_until:typing?new Date(Date.now()+5500).toISOString():null
   })});
   return send({success:true});
  }
  if(path==='/api/chat/percakapan'&&method==='GET'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   const all=await rows(env,'chat?select=*&or='+encodeURIComponent('(id_pengirim.eq.'+actor.id_user+',id_penerima.eq.'+actor.id_user+')')+'&order=id_chat.desc&limit=500');
   const grouped=new Map();for(const msg of all){const other=Number(msg.id_pengirim)===Number(actor.id_user)?msg.id_penerima:msg.id_pengirim;const key=msg.id_laporan+':'+other;if(!grouped.has(key))grouped.set(key,{msg,other});}
   const ids=[...new Set([...grouped.values()].map(({other})=>Number(other)))];
   const presence=ids.length?await rows(env,'chat_presence?select=id_user,last_seen_at,typing_report_id,typing_to_user_id,typing_until&id_user=in.('+ids.join(',')+')'):[];
   const byUser=new Map(presence.map(p=>[Number(p.id_user),p])),now=Date.now();
   const data=await Promise.all([...grouped.values()].map(async ({msg,other})=>{
    const [report,person,unread]=await Promise.all([
     rows(env,'laporan?select=nama_barang,foto&id_laporan=eq.'+msg.id_laporan+'&limit=1'),
     rows(env,'users?select=id_user,nama,role,foto_profil&id_user=eq.'+other+'&limit=1'),
     countRows(env,'chat?select=id_chat&id_laporan=eq.'+msg.id_laporan+'&id_pengirim=eq.'+other+'&id_penerima=eq.'+actor.id_user+'&status_baca=eq.false')
    ]);
    const state=byUser.get(Number(other)),online=Boolean(state&&Date.parse(state.last_seen_at)>now-45000);
    const typing=Boolean(online&&Number(state.typing_report_id)===Number(msg.id_laporan)&&Number(state.typing_to_user_id)===Number(actor.id_user)&&Date.parse(state.typing_until)>now);
    return {id_laporan:msg.id_laporan,nama_barang:report[0]?.nama_barang||null,id_lawan_bicara:other,
     nama_lawan_bicara:person[0]?.nama||null,role_lawan_bicara:person[0]?.role||null,
     foto_profil_lawan:publicPhoto(person[0]?.foto_profil),foto_barang:publicPhoto(splitPhotos(report[0]?.foto)[0]),
     pesan_terakhir:msg.pesan,ada_gambar_terakhir:Boolean(msg.gambar),
     gambar_terakhir:await chatAttachmentUrl(env,msg.gambar,msg.id_pengirim),
     waktu_terakhir:msg.tanggal_kirim,belum_dibaca:unread,online,typing};
   }));
   return send({success:true,data});
  }
  if(path==='/api/chat/gambar'&&method==='POST'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   const {keys}=await uploadFormFiles(request,env,'gambar','findcampus-private-chat','chat',actor.id_user,1,false);if(!keys[0])return send({success:false,message:'Pilih gambar terlebih dahulu.'},400);
   return send({success:true,data:{nama_file:keys[0]}},201);
  }
  if(path==='/api/chat/gambar'&&method==='DELETE'){
   const actor=await requireUser(request,env);if(!actor)return send({success:false,message:'Tidak terautentikasi.'},401);
   const body=await request.json().catch(()=>({})),key=String(body.nama_file||'');if(!key.startsWith('chat/'+actor.id_user+'/')||key.includes('\\')||key.split('/').some(x=>!x||x==='.'||x==='..'))return send({success:false,message:'File gambar tidak valid.'},400);
   await storageDelete(env,'findcampus-private-chat',[key]);return send({success:true,message:'Gambar sementara dihapus.'});
  }
  if(path.startsWith('/api/notifikasi')){
   const user=await requireUser(request,env);if(!user)return send({success:false,message:'Tidak terautentikasi.'},401);
   if((path==='/api/notifikasi'||path==='/api/notifikasi/')&&method==='GET'){
    const data=await rows(env,'notifikasi?select=*&id_user=eq.'+user.id_user+'&order=created_at.desc&limit=30');
    const unread=data.filter(x=>!x.status_baca).length;return send({success:true,data,belum_dibaca:unread});
   }
   if(path==='/api/notifikasi/read-all'&&method==='PUT'){await db(env,'notifikasi?id_user=eq.'+user.id_user+'&status_baca=eq.false',{method:'PATCH',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify({status_baca:true})});return send({success:true,message:'Semua notifikasi ditandai sudah dibaca.'});}
   const readMatch=path.match(/^\/api\/notifikasi\/read\/(\d+)$/);
   if(readMatch&&method==='PUT'){await db(env,'notifikasi?id_notifikasi=eq.'+readMatch[1]+'&id_user=eq.'+user.id_user,{method:'PATCH',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify({status_baca:true})});return send({success:true,message:'Notifikasi ditandai sudah dibaca.'});}
  }
  if(path==='/api/profil/saya'&&method==='GET'){
   const user=await requireUser(request,env);if(!user)return send({success:false,message:'Tidak terautentikasi.'},401);
   const profile=(await rows(env,'users?select=id_user,nama,email,role,no_hp,foto_profil,latar_profil,status_verifikasi,status_akun,created_at&id_user=eq.'+user.id_user+'&limit=1'))[0];
   if(!profile)return send({success:false,message:'User tidak ditemukan.'},404);
   const [stats,activity,history]=await Promise.all([
    getStatistics(env,user.id_user),
    rows(env,'laporan?select=id_laporan,nama_barang,jenis_laporan,status,foto,tanggal_laporan&id_user=eq.'+user.id_user+'&status=in.(siap_diambil,proses_klaim)&order=id_laporan.desc&limit=5'),
    rows(env,'laporan?select=id_laporan,nama_barang,jenis_laporan,status,foto,tanggal_laporan&id_user=eq.'+user.id_user+'&order=id_laporan.desc&limit=5')
   ]);
   const shaped=x=>({...reportShape(x),foto_utama:reportShape(x).foto_utama});
   return send({success:true,data:{...profile,tipe:profile.role,foto_profil:publicPhoto(profile.foto_profil),latar_profil:profile.latar_profil?.startsWith('file:')?'file:'+publicPhoto(profile.latar_profil.slice(5)):profile.latar_profil,statistik:stats,aktivitas:activity.map(shaped),riwayat:history.map(shaped)}});
  }
  if(path==='/api/profil/saya'&&method==='PUT'){
   const user=await requireUser(request,env);if(!user)return send({success:false,message:'Tidak terautentikasi.'},401);
   const body=await request.json().catch(()=>({})),raw=String(body.no_hp??'').trim(),clean=raw.replace(/[\s\-().]/g,'');
   if(raw&&!/^(\+62|62|0)8\d{8,11}$/.test(clean))return send({success:false,message:'Nomor HP tidak valid. Contoh: 0812-3456-7890.'},400);
   const no_hp=raw?'0'+clean.replace(/^(\+62|62|0)/,''):null;
   await db(env,'users?id_user=eq.'+user.id_user,{method:'PATCH',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify({no_hp})});
   return send({success:true,message:'Nomor HP berhasil disimpan.',data:{no_hp}});
  }
  return send({success:false,message:'Endpoint API belum tersedia di Workers.'},404);
 }catch(error){
  const status=error.status&&error.status>=400&&error.status<600?error.status:(error.status===401||error.status===403?502:500);
  const knownCode=['P0001','P0002','22023','42501'].includes(error.code);
  const safeMessage=knownCode?error.message:status===400?'Data tidak valid.':status===401||status===403?'Akses database ditolak.':'Gagal memproses permintaan backend.';
  return send({success:false,message:safeMessage},status);
 }
}};