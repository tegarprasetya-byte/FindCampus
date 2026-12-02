const bcryptDefault=require('bcrypt');
const jwtDefault=require('jsonwebtoken');
const crypto=require('crypto');
const repo=require('../repositories/postgresAuthRepository');
const OTP_TTL=10,OTP_COOLDOWN=60,OTP_MAX=5;
const DEFAULT_DOMAINS=['@unila.ac.id','@students.unila.ac.id','@staff.unila.ac.id','@mail.unila.ac.id','@pasca.unila.ac.id'];
const ROLE_LABEL={mahasiswa:'Mahasiswa',dosen:'Dosen / Tenaga Pendidik',admin:'Admin'};
function isValidUnilaEmail(email,extra=process.env.ALLOWED_EMAIL_DOMAINS||''){
 if(typeof email!=='string'||!email.trim())return false;
 const domains=[...new Set([...DEFAULT_DOMAINS,...String(extra).split(',').map(x=>x.trim().toLowerCase()).filter(Boolean)])];
 return domains.some(domain=>email.trim().toLowerCase().endsWith(domain));
}
function hashOtp(email,code,secret){return crypto.createHash('sha256').update(String(code)+':'+email+':'+secret).digest('hex');}
function safeEqual(a,b){const x=Buffer.from(String(a||'')),y=Buffer.from(String(b||''));return x.length===y.length&&crypto.timingSafeEqual(x,y);}
function cookieOptions(env=process.env.NODE_ENV){const production=env==='production';return{httpOnly:true,secure:production,sameSite:production?'none':'lax',maxAge:86400000,path:'/'};}
function createPostgresAuthController({pool,storage,sendOtp,getJwtSecret=()=>process.env.JWT_SECRET,bcryptLib=bcryptDefault,jwtLib=jwtDefault,allowedDomains}={}){
 if(!pool||typeof pool.query!=='function'||typeof pool.connect!=='function')throw new TypeError('PostgreSQL pool wajib diberikan.');
 if(typeof sendOtp!=='function')sendOtp=async()=>{throw new Error('Pengiriman OTP belum dikonfigurasi.');};
 const secret=()=>{const s=getJwtSecret();if(!s||s.length<32)throw new Error('JWT_SECRET wajib diatur dan minimal 32 karakter.');return s;};
 const fail=(res,code,message,extra={})=>res.status(code).json({success:false,message,...extra});
 const generic={success:true,cooldown:OTP_COOLDOWN,message:'Jika email terdaftar, kode OTP baru telah dikirim.'};
 async function issueAndSend(user,purpose){
  const code=String(crypto.randomInt(100000,1000000)),digest=hashOtp(user.email,code,secret());
  await repo.withAuthTransaction(pool,client=>repo.issueOtp(client,user.id_user,digest,OTP_TTL));
  await sendOtp(user.email,user.nama,code,purpose||'daftar');
 }
 function signToken(user){
  const payload={id_user:user.id_user,nama:user.nama,email:user.email,tipe:user.role};
  return{token:jwtLib.sign(payload,secret(),{expiresIn:'1d'}),payload:{...payload,status_verifikasi:user.status_verifikasi}};
 }
 return {
  async daftar(req,res){
   const email=String(req.body?.email||'').trim().toLowerCase(),nama=String(req.body?.nama||'').trim(),password=String(req.body?.password||''),role=req.body?.tipe;
   const cleanupIdentity=async()=>{if(req.file?.storageKey&&storage?.deleteObject)await storage.deleteObject({bucket:'findcampus-private-evidence',key:req.file.storageKey}).catch(()=>{});};
   if(nama.length<3){await cleanupIdentity();return fail(res,400,'Nama Lengkap wajib diisi (minimal 3 karakter).');}
   if(!isValidUnilaEmail(email,allowedDomains)){await cleanupIdentity();return fail(res,400,'Gunakan email kampus Unila yang valid.');}
   if(password.length<6){await cleanupIdentity();return fail(res,400,'Password minimal 6 karakter.');}
   if(!['mahasiswa','dosen'].includes(role)){await cleanupIdentity();return fail(res,400,'Pilih peran Mahasiswa atau Dosen / Tenaga Pendidik.');}
   if(!req.file)return fail(res,400,'Unggah foto kartu identitas terlebih dahulu.');
   if(!req.file.storageKey)return fail(res,503,'Penyimpanan kartu identitas belum siap. File belum disimpan ke Storage.');
   let persisted=false;
   try{
    const existing=await repo.findByEmail(pool,email);
    if(existing&&(existing.email_terverifikasi||existing.role==='admin')){await cleanupIdentity();return fail(res,409,'Email sudah terdaftar. Silakan masuk dengan email dan password Anda.');}
    const passwordHash=await bcryptLib.hash(password,10);
    const user=await repo.withAuthTransaction(pool,client=>existing
      ?repo.updatePendingUser(client,{idUser:existing.id_user,nama,email,passwordHash,role,identityFile:req.file.storageKey})
      :repo.createPendingUser(client,{nama,email,passwordHash,role,identityFile:req.file.storageKey}));
    if(!user){await cleanupIdentity();return fail(res,409,'Pendaftaran tidak dapat diperbarui. Silakan coba lagi.');}
    persisted=true;
    if(existing?.kartu_identitas&&existing.kartu_identitas!==req.file.storageKey&&storage?.deleteObject){
     await storage.deleteObject({bucket:'findcampus-private-evidence',key:existing.kartu_identitas}).catch(()=>{});
    }
    await issueAndSend(user,'daftar');
    return res.status(201).json({success:true,need_otp:true,email,cooldown:OTP_COOLDOWN,message:'Kode OTP 6 digit telah dikirim ke '+email+'.'});
   }catch(_){if(!persisted)await cleanupIdentity();return fail(res,502,'Gagal menyimpan pendaftaran atau mengirim kode OTP. Silakan coba lagi.');}
  },
  async verifikasiOtp(req,res){
   const email=String(req.body?.email||'').trim().toLowerCase(),code=String(req.body?.kode||'').trim();
   if(!/^\d{6}$/.test(code))return fail(res,400,'Masukkan kode OTP 6 digit.');
   try{
    const user=await repo.getOtpState(pool,email);
    if(!user||user.email_terverifikasi||!user.otp_hash)return fail(res,400,'Kode tidak valid. Silakan kirim ulang kode.');
    if(user.otp_percobaan>=OTP_MAX)return fail(res,429,'Terlalu banyak percobaan salah. Silakan kirim ulang kode baru.',{code:'OTP_HABIS'});
    if(!user.otp_expires||new Date(user.otp_expires).getTime()<Date.now())return fail(res,400,'Kode sudah kedaluwarsa. Silakan kirim ulang kode baru.',{code:'OTP_KEDALUWARSA'});
    const digest=hashOtp(email,code,secret());
    if(!safeEqual(digest,user.otp_hash)){
     await repo.withAuthTransaction(pool,client=>repo.incrementOtpAttempts(client,user.id_user,OTP_MAX));
     const remaining=Math.max(0,OTP_MAX-(user.otp_percobaan+1));
     return fail(res,400,remaining?'Kode salah. Sisa percobaan: '+remaining+'.':'Kode salah. Silakan kirim ulang kode baru.');
    }
    const verified=await repo.withAuthTransaction(pool,async client=>{
     const row=await repo.consumeRegistrationOtp(client,user.id_user,digest,OTP_MAX);
     if(!row)return null;
     const admins=await client.query("SELECT id_user FROM public.users WHERE role='admin' AND status_akun='aktif'");
     for(const admin of admins.rows)await client.query('INSERT INTO public.notifikasi (id_user,judul,pesan) VALUES ($1,$2,$3)',[admin.id_user,'Pengguna baru mendaftar',row.nama+' ('+(ROLE_LABEL[row.role]||row.role)+') menunggu verifikasi kartu identitas.']);
     return row;
    });
    if(!verified)return fail(res,400,'Kode tidak valid atau sudah kedaluwarsa. Silakan minta kode baru.');
    return res.status(200).json({success:true,menunggu_verifikasi:true,message:'Email berhasil diverifikasi. Akun Anda menunggu verifikasi Admin.'});
   }catch(_){return fail(res,500,'Terjadi kesalahan pada server.');}
  },
  async kirimUlangOtp(req,res){
   const email=String(req.body?.email||'').trim().toLowerCase();
   try{
    const user=await repo.getOtpState(pool,email);
    if(!user||user.email_terverifikasi||user.role==='admin')return res.status(200).json(generic);
    if(user.otp_dikirim&&user.detik!==null&&user.detik<OTP_COOLDOWN){const remaining=OTP_COOLDOWN-user.detik;return fail(res,429,'Tunggu '+remaining+' detik sebelum meminta kode baru.',{cooldown:remaining});}
    await issueAndSend(user,'daftar');return res.status(200).json(generic);
   }catch(_){return fail(res,502,'Gagal mengirim kode OTP. Coba lagi beberapa saat.');}
  },
  async lupaPassword(req,res){
   const email=String(req.body?.email||'').trim().toLowerCase();if(!email)return fail(res,400,'Email wajib diisi.');
   try{
    const user=await repo.getOtpState(pool,email);
    const eligible=user&&user.status_akun==='aktif'&&user.email_terverifikasi;
    const cooling=eligible&&user.otp_dikirim&&user.detik!==null&&user.detik<OTP_COOLDOWN;
    if(eligible&&!cooling)issueAndSend(user,'reset').catch(()=>{});
    return res.status(200).json({success:true,cooldown:OTP_COOLDOWN,message:'Jika email terdaftar, kode OTP reset password telah dikirim.'});
   }catch(_){return fail(res,500,'Terjadi kesalahan pada server.');}
  },
  async resetPassword(req,res){
   const email=String(req.body?.email||'').trim().toLowerCase(),code=String(req.body?.kode||'').trim(),password=req.body?.password_baru;
   if(!/^\d{6}$/.test(code))return fail(res,400,'Masukkan kode OTP 6 digit.');
   if(typeof password!=='string'||password.length<6)return fail(res,400,'Password baru minimal 6 karakter.');
   const invalid=()=>fail(res,400,'Kode tidak valid atau sudah kedaluwarsa. Silakan minta kode baru.');
   try{
    const user=await repo.getOtpState(pool,email);
    if(!user||!user.otp_hash||user.status_akun!=='aktif'||!user.email_terverifikasi)return invalid();
    if(user.otp_percobaan>=OTP_MAX)return fail(res,429,'Terlalu banyak percobaan salah. Silakan minta kode baru.',{code:'OTP_HABIS'});
    if(!user.otp_expires||new Date(user.otp_expires).getTime()<Date.now())return invalid();
    const digest=hashOtp(email,code,secret());
    if(!safeEqual(digest,user.otp_hash)){
     await repo.withAuthTransaction(pool,client=>repo.incrementOtpAttempts(client,user.id_user,OTP_MAX));
     return fail(res,400,'Kode salah. Sisa percobaan: '+Math.max(0,OTP_MAX-(user.otp_percobaan+1))+'.');
    }
    const passwordHash=await bcryptLib.hash(password,10);
    const updated=await repo.withAuthTransaction(pool,client=>repo.resetPasswordWithOtp(client,user.id_user,digest,passwordHash,OTP_MAX));
    if(!updated)return invalid();
    return res.status(200).json({success:true,message:'Password berhasil diubah. Silakan masuk dengan password baru.'});
   }catch(_){return fail(res,500,'Terjadi kesalahan pada server.');}
  },
  async login(req,res){
   const email=String(req.body?.email||'').trim().toLowerCase(),password=String(req.body?.password||'');
   if(!email||!password)return fail(res,400,'Email dan password wajib diisi.');
   try{
    const user=await repo.findByEmail(pool,email);if(!user)return fail(res,401,'Email atau password salah.');
    let valid=false;
    if(String(user.password||'').startsWith('$2'))valid=await bcryptLib.compare(password,user.password);
    else if(user.password===password){valid=true;const hash=await bcryptLib.hash(password,10);await pool.query('UPDATE public.users SET password=$1 WHERE id_user=$2',[hash,user.id_user]);}
    if(!valid)return fail(res,401,'Email atau password salah.');
    if(req.body?.sebagai==='admin'&&user.role!=='admin')return fail(res,403,'Akun ini bukan akun Admin. Gunakan menu Masuk biasa.');
    if(user.status_akun==='nonaktif')return fail(res,403,'Akun Anda dinonaktifkan oleh Admin.');
    if(user.role!=='admin'){
     if(!user.email_terverifikasi)return fail(res,403,'Email Anda belum diverifikasi. Masukkan kode OTP yang dikirim ke email kampus Anda.',{code:'EMAIL_BELUM_VERIFIKASI',email:user.email});
     if(user.status_verifikasi==='ditolak')return fail(res,403,'Verifikasi kartu identitas Anda ditolak oleh Admin. Silakan hubungi Admin kampus.',{code:'DITOLAK'});
     if(user.status_verifikasi!=='terverifikasi')return fail(res,403,'Akun Anda masih menunggu verifikasi Admin.',{code:'MENUNGGU_VERIFIKASI'});
    }
    const signed=signToken(user);res.cookie('token',signed.token,cookieOptions());
    return res.status(200).json({success:true,message:'Login berhasil.',token:signed.token,user:signed.payload});
   }catch(_){return fail(res,500,'Terjadi kesalahan pada server saat login.');}
  },
  async getProfile(req,res){
   const id=Number(req.user?.id_user);if(!id)return fail(res,401,'Tidak terautentikasi.');
   try{
    const user=await repo.findById(pool,id);if(!user)return fail(res,404,'User tidak ditemukan.');
    return res.status(200).json({success:true,data:{id_user:user.id_user,nama:user.nama,email:user.email,tipe:user.role,no_hp:user.no_hp,foto_profil:user.foto_profil&&storage?.publicUrl?storage.publicUrl({bucket:'findcampus-public-media',key:user.foto_profil}):user.foto_profil,status_verifikasi:user.status_verifikasi,status_akun:user.status_akun}});
   }catch(_){return fail(res,500,'Gagal mengambil data profil.');}
  },
  logout(req,res){res.clearCookie('token',{...cookieOptions(),maxAge:undefined});return res.status(200).json({success:true,message:'Berhasil logout.'});}
 };
}
module.exports={createPostgresAuthController,isValidUnilaEmail,hashOtp,cookieOptions,OTP_TTL,OTP_COOLDOWN,OTP_MAX};
