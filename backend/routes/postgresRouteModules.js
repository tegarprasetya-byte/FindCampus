const express=require('express');
const multer=require('multer');
const jwt=require('jsonwebtoken');
const {createPostgresAuthMiddleware}=require('../middleware/postgresAuthMiddleware');
const {createStorageUploadMiddleware}=require('../middleware/supabaseStorageUpload');
const {createPostgresAuthController}=require('../controllers/postgresAuthController');
const {createPostgresMasterController}=require('../controllers/postgresMasterController');
const {createPostgresReportReadController}=require('../controllers/postgresReportReadController');
const {createPostgresReportWriteController}=require('../controllers/postgresReportWriteController');
const {createPostgresClaimController}=require('../controllers/postgresClaimController');
const {createPostgresNotificationController}=require('../controllers/postgresNotificationController');
const {createPostgresChatController}=require('../controllers/postgresChatController');
const {createPostgresAdminController}=require('../controllers/postgresAdminController');
const {createPostgresProfileController}=require('../controllers/postgresProfileController');
const {createInMemoryRateLimiter}=require('../middleware/inMemoryRateLimit');

function createMemoryUpload({many=false,field,maxFiles=3,allowPdf=false}={}){
 const allowed=allowPdf?['image/jpeg','image/png','image/webp','image/gif','application/pdf']:['image/jpeg','image/png','image/webp','image/gif'];
 const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:5*1024*1024,files:maxFiles},fileFilter(_req,file,cb){
  const ext=require('path').extname(file.originalname||'').toLowerCase();
  const extAllowed=allowPdf?['.jpg','.jpeg','.png','.webp','.gif','.pdf']:['.jpg','.jpeg','.png','.webp','.gif'];
  if(!allowed.includes(file.mimetype)||!extAllowed.includes(ext))return cb(new Error('Format file tidak didukung.'));
  cb(null,true);
 }});
 const handler=many?upload.array(field,maxFiles):upload.single(field);
 return (req,res,next)=>handler(req,res,error=>{
  if(!error)return next();
  const status=error.code==='LIMIT_FILE_SIZE'?413:400;
  return res.status(status).json({success:false,message:error.code==='LIMIT_FILE_SIZE'?'Ukuran file terlalu besar (maksimal 5MB per file).':error.message||'Gagal mengunggah file.'});
 });
}

function createPostgresRouteModules({pool,storage,sendOtp,getJwtSecret=()=>process.env.JWT_SECRET,allowedOrigins}={}){
 if(!pool||!storage)throw new TypeError('Pool PostgreSQL dan Supabase Storage wajib diberikan.');
 const auth=createPostgresAuthMiddleware({pool,jwt,getJwtSecret,allowedOrigins});
 const authController=createPostgresAuthController({pool,storage,sendOtp,getJwtSecret});
 const master=createPostgresMasterController(pool);
 const reportRead=createPostgresReportReadController(pool,{storage});
 const reportWrite=createPostgresReportWriteController(pool,{storage});
 const claims=createPostgresClaimController(pool,{storage});
 const notifications=createPostgresNotificationController(pool);
 const chat=createPostgresChatController(pool,{storage});
 const admin=createPostgresAdminController(pool,{storage});
 const profile=createPostgresProfileController(pool,{storage});
 const publicUpload=(prefix,field,many=false)=>[
  createMemoryUpload({many,field}),
  createStorageUploadMiddleware({storage,bucket:'findcampus-public-media',prefix})
 ];
 const privateUpload=(prefix,field,many=false,allowPdf=false,bucket='findcampus-private-evidence')=>[
  createMemoryUpload({many,field,allowPdf}),
  createStorageUploadMiddleware({storage,bucket,prefix,allowedMimeTypes:allowPdf?['image/jpeg','image/png','image/webp','image/gif','application/pdf']:['image/jpeg','image/png','image/webp','image/gif']})
 ];

 const authRoutes=express.Router();
 const loginLimit=createInMemoryRateLimiter({windowMs:15*60*1000,max:10,message:'Terlalu banyak percobaan login. Coba lagi 15 menit.'});
 const registrationLimit=createInMemoryRateLimiter({windowMs:60*60*1000,max:5,message:'Terlalu banyak percobaan pendaftaran. Coba lagi nanti.'});
 const otpVerifyLimit=createInMemoryRateLimiter({windowMs:15*60*1000,max:10,message:'Terlalu banyak percobaan OTP. Coba lagi nanti.'});
 const otpRequestLimit=createInMemoryRateLimiter({windowMs:15*60*1000,max:5,message:'Terlalu banyak permintaan OTP. Coba lagi nanti.'});
 authRoutes.post('/daftar',registrationLimit,...privateUpload('identity','kartu'),authController.daftar);
 authRoutes.post('/verifikasi-otp',otpVerifyLimit,authController.verifikasiOtp);
 authRoutes.post('/kirim-ulang-otp',otpRequestLimit,authController.kirimUlangOtp);
 authRoutes.post('/lupa-password',otpRequestLimit,authController.lupaPassword);
 authRoutes.post('/reset-password',otpVerifyLimit,authController.resetPassword);
 authRoutes.post('/login',loginLimit,authController.login);
 authRoutes.get('/me',auth,authController.getProfile);
 authRoutes.post('/logout',auth,authController.logout);

 const masterRoutes=express.Router();
 masterRoutes.get('/kategori',master.getKategori);
 masterRoutes.get('/lokasi',master.getLokasi);
 masterRoutes.get('/statistik',master.getStatistikPublik);

 const laporanRoutes=express.Router();
 laporanRoutes.use(auth);
 laporanRoutes.get('/publik',reportRead.getLaporanPublik);
 laporanRoutes.get('/statistik',reportRead.getStatistik);
 laporanRoutes.get('/saran',reportRead.getSaranMirip);
 laporanRoutes.get('/riwayat-saya',reportRead.getRiwayatSaya);
 laporanRoutes.get('/detail/:id',reportRead.getLaporanDetail);
 laporanRoutes.post('/create',...publicUpload('reports','files',true),reportWrite.createLaporan);
 laporanRoutes.put('/update/:id',reportWrite.updateLaporan);
 laporanRoutes.put('/ditemukan/:id',reportWrite.tandaiDitemukan);
 laporanRoutes.put('/konfirmasi-serah-terima/:id',reportWrite.konfirmasiSerahTerima);
 laporanRoutes.delete('/cancel/:id',reportWrite.cancelLaporan);

 const klaimRoutes=express.Router();
 klaimRoutes.use(auth);
 klaimRoutes.post('/create',...privateUpload('claim-evidence','files',true,true),claims.createKlaim);
 klaimRoutes.get('/bukti/*',(req,res,next)=>{req.params.file=req.params[0];next();},claims.getBukti);
 klaimRoutes.get('/admin/list',claims.getDaftarKlaimAdmin);
 klaimRoutes.put('/verifikasi-klaim/:id',claims.verifikasiKlaim);

 const notificationRoutes=express.Router();
 notificationRoutes.use(auth);
 notificationRoutes.get('/',notifications.getNotifikasiSaya);
 notificationRoutes.put('/read-all',notifications.markAllAsRead);
 notificationRoutes.put('/read/:id',notifications.markAsRead);

 const chatRoutes=express.Router();
 chatRoutes.get('/riwayat/:id_laporan',auth,chat.getRiwayatChat);
 chatRoutes.get('/percakapan',auth,chat.getDaftarPercakapan);
 chatRoutes.get('/presence',auth,chat.getPresence);
 chatRoutes.post('/presence',auth,chat.setPresence);
 chatRoutes.post('/gambar',auth,...privateUpload('chat','gambar',false,false,'findcampus-private-chat'),chat.uploadGambar);
 chatRoutes.delete('/gambar',auth,chat.hapusGambar);

 const profileRoutes=express.Router();
 profileRoutes.use(auth);
 profileRoutes.get('/saya',profile.getProfilSaya);
 profileRoutes.put('/saya',profile.updateProfilSaya);
 profileRoutes.post('/foto',...publicUpload('profiles','file'),profile.uploadFoto);
 profileRoutes.delete('/foto',profile.resetFoto);
 profileRoutes.post('/latar',...publicUpload('profiles-backgrounds','file'),profile.uploadLatar);
 profileRoutes.put('/latar',profile.pilihLatarPreset);
 profileRoutes.delete('/latar',profile.resetLatar);
 profileRoutes.get('/:id',profile.getProfilPublik);

 const adminRoutes=express.Router();
 adminRoutes.use(auth);
 adminRoutes.post('/abuse',admin.createAbuseReport);
 adminRoutes.get('/dashboard',admin.getDashboardStats);
 adminRoutes.get('/grafik',admin.getGrafik);
 adminRoutes.get('/laporan/menunggu',admin.getLaporanMenunggu);
 adminRoutes.put('/laporan/:id/verifikasi',admin.verifikasiLaporan);
 adminRoutes.put('/laporan/:id/takedown',admin.takedownLaporan);
 adminRoutes.get('/export-laporan',admin.exportLaporan);
 adminRoutes.get('/users',admin.getAllUsers);
 adminRoutes.put('/users/status/:id',admin.updateUserStatus);
 adminRoutes.put('/users/verifikasi/:id',admin.verifikasiUser);
 adminRoutes.get('/users/:id/kartu',admin.getKartuUser);
 adminRoutes.post('/lokasi',admin.addLokasi);
 adminRoutes.delete('/lokasi/:id',admin.deleteLokasi);
 adminRoutes.post('/kategori',admin.addKategori);
 adminRoutes.delete('/kategori/:id',admin.deleteKategori);
 adminRoutes.get('/abuse',admin.getAbuseReports);
 adminRoutes.put('/abuse/status/:id',admin.updateAbuseStatus);

 return {authRoutes,masterRoutes,laporanRoutes,klaimRoutes,notificationRoutes,chatRoutes,profileRoutes,adminRoutes,controllers:{authController,master,reportRead,reportWrite,claims,notifications,chat,admin,profile}};
}
module.exports={createPostgresRouteModules,createMemoryUpload};
