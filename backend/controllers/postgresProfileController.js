const {
  getOwnProfile, getPublicProfile, getStatistics, getActiveHandoffs, getRecentReports, getPublicActiveReports,
  updatePhone, updateProfilePhoto, updateProfileBackground
} = require('../repositories/postgresProfileRepository');

const PRESET_LATAR = ['kampus', 'senja', 'laut', 'lembayung', 'polos'];
const splitFoto = foto => (foto ? foto.split(',').filter(Boolean) : []);
const withFotoUtama = (row, storage) => {
  const { foto, ...rest } = row;
  const key=splitFoto(foto)[0] || null;
  return { ...rest, jenis: String(row.jenis || '').toLowerCase(), foto_utama: key && storage?.publicUrl ? storage.publicUrl({bucket:'findcampus-public-media',key}) : key };
};
const normalisasiHp = input => {
  const clean = String(input).replace(/[\s\-().]/g, '');
  if (!/^(\+62|62|0)8\d{8,11}$/.test(clean)) return null;
  return '0' + clean.replace(/^(\+62|62|0)/, '');
};

function createPostgresProfileController(pool, { storage } = {}) {
  if (!pool || typeof pool.query !== 'function') throw new TypeError('PostgreSQL pool wajib diberikan.');
  const fail = (res, code, message) => res.status(code).json({ success: false, message });
  return {
    async getProfilSaya(req,res) {
      const id=Number(req.user?.id_user);
      if(!id) return fail(res,401,'Tidak terautentikasi.');
      try {
        const user=await getOwnProfile(pool,id);
        if(!user) return fail(res,404,'User tidak ditemukan.');
        const [statistik,aktivitas,riwayat]=await Promise.all([
          getStatistics(pool,id),getActiveHandoffs(pool,id),getRecentReports(pool,id,5)
        ]);
        return res.status(200).json({success:true,data:{...user,foto_profil:user.foto_profil&&storage?.publicUrl?storage.publicUrl({bucket:'findcampus-public-media',key:user.foto_profil}):user.foto_profil,latar_profil:user.latar_profil?.startsWith('file:')&&storage?.publicUrl?'file:'+storage.publicUrl({bucket:'findcampus-public-media',key:user.latar_profil.slice(5)}):user.latar_profil,statistik,aktivitas:aktivitas.map(row=>withFotoUtama(row,storage)),riwayat:riwayat.map(row=>withFotoUtama(row,storage))}});
      } catch(_) { return fail(res,500,'Gagal mengambil data profil.'); }
    },
    async getProfilPublik(req,res) {
      const id=Number.parseInt(req.params?.id,10);
      if(!Number.isInteger(id)||id<1) return fail(res,400,'ID pengguna tidak valid.');
      try {
        const user=await getPublicProfile(pool,id);
        if(!user) return fail(res,404,'Profil tidak ditemukan.');
        const [statistik,laporanAktif]=await Promise.all([
          getStatistics(pool,id),getPublicActiveReports(pool,id,5)
        ]);
        const {status_akun,...safe}=user;
        safe.foto_profil=safe.foto_profil&&storage?.publicUrl?storage.publicUrl({bucket:'findcampus-public-media',key:safe.foto_profil}):safe.foto_profil;
        safe.latar_profil=safe.latar_profil?.startsWith('file:')&&storage?.publicUrl?'file:'+storage.publicUrl({bucket:'findcampus-public-media',key:safe.latar_profil.slice(5)}):safe.latar_profil;
        const visible=laporanAktif.map(row=>withFotoUtama(row,storage));
        return res.status(200).json({success:true,data:{...safe,statistik,laporan_aktif:visible}});
      } catch(_) { return fail(res,500,'Gagal mengambil profil.'); }
    },
    async updateProfilSaya(req,res) {
      const id=Number(req.user?.id_user);
      if(!id) return fail(res,401,'Tidak terautentikasi.');
      try {
        const user=await getOwnProfile(pool,id);
        if(!user) return fail(res,404,'User tidak ditemukan.');
        if(user.tipe!=='admin'&&user.status_verifikasi!=='terverifikasi') return fail(res,403,'Nomor HP dapat diubah setelah akun diverifikasi Admin.');
        const raw=String(req.body?.no_hp??'').trim();
        const phone=raw===''?null:normalisasiHp(raw);
        if(raw!==''&&!phone) return fail(res,400,'Nomor HP tidak valid. Contoh: 0812-3456-7890.');
        const updated=await updatePhone(pool,id,phone);
        if(!updated) return fail(res,404,'User tidak ditemukan.');
        return res.status(200).json({success:true,message:'Nomor HP berhasil disimpan.',data:updated});
      } catch(_) { return fail(res,500,'Gagal menyimpan profil.'); }
    },
    async uploadFoto(req,res) {
      const id=Number(req.user?.id_user);
      if(!id) return fail(res,401,'Tidak terautentikasi.');
      if(!req.file) return fail(res,400,'Pilih file gambar terlebih dahulu.');
      if(!req.file.storageKey) return fail(res,503,'Penyimpanan foto profil belum siap. Foto belum disimpan ke Storage.');
      const cleanupUpload=async()=>{if(req.file?.storageKey&&storage?.deleteObject)await storage.deleteObject({bucket:'findcampus-public-media',key:req.file.storageKey}).catch(()=>{});};
      try {
        const previous=await getOwnProfile(pool,id);
        if(!previous){await cleanupUpload();return fail(res,404,'User tidak ditemukan.');}
        const updated=await updateProfilePhoto(pool,id,req.file.storageKey);
        if(!updated){await cleanupUpload();return fail(res,404,'User tidak ditemukan.');}
        if(previous.foto_profil&&previous.foto_profil!==req.file.storageKey&&storage?.deleteObject)await storage.deleteObject({bucket:'findcampus-public-media',key:previous.foto_profil}).catch(()=>{});
        return res.status(200).json({success:true,message:'Foto profil diperbarui.',data:{foto_profil:storage?.publicUrl?storage.publicUrl({bucket:'findcampus-public-media',key:updated.foto_profil}):updated.foto_profil}});
      } catch(_) { await cleanupUpload(); return fail(res,500,'Gagal menyimpan foto profil.'); }
    },
    async resetFoto(req,res) {
      const id=Number(req.user?.id_user);
      if(!id) return fail(res,401,'Tidak terautentikasi.');
      try {
        const previous=await getOwnProfile(pool,id);
        if(!previous) return fail(res,404,'User tidak ditemukan.');
        const updated=await updateProfilePhoto(pool,id,null);
        if(!updated) return fail(res,404,'User tidak ditemukan.');
        if(previous.foto_profil&&storage?.deleteObject)await storage.deleteObject({bucket:'findcampus-public-media',key:previous.foto_profil}).catch(()=>{});
        return res.status(200).json({success:true,message:'Foto profil dikembalikan ke bawaan.'});
      } catch(_) { return fail(res,500,'Gagal mengatur ulang foto profil.'); }
    },
    async uploadLatar(req,res) {
      const id=Number(req.user?.id_user);
      if(!id) return fail(res,401,'Tidak terautentikasi.');
      if(!req.file) return fail(res,400,'Pilih file gambar terlebih dahulu.');
      if(!req.file.storageKey) return fail(res,503,'Penyimpanan latar profil belum siap. Gambar belum disimpan ke Storage.');
      const cleanupUpload=async()=>{if(req.file?.storageKey&&storage?.deleteObject)await storage.deleteObject({bucket:'findcampus-public-media',key:req.file.storageKey}).catch(()=>{});};
      try {
        const previous=await getOwnProfile(pool,id);
        if(!previous){await cleanupUpload();return fail(res,404,'User tidak ditemukan.');}
        const value='file:'+req.file.storageKey;
        const updated=await updateProfileBackground(pool,id,value);
        if(!updated){await cleanupUpload();return fail(res,404,'User tidak ditemukan.');}
        if(previous.latar_profil?.startsWith('file:')&&storage?.deleteObject)await storage.deleteObject({bucket:'findcampus-public-media',key:previous.latar_profil.slice(5)}).catch(()=>{});
        return res.status(200).json({success:true,message:'Latar profil diperbarui.',data:{latar_profil:'file:'+(storage?.publicUrl?storage.publicUrl({bucket:'findcampus-public-media',key:req.file.storageKey}):req.file.storageKey)}});
      } catch(_) { await cleanupUpload(); return fail(res,500,'Gagal menyimpan foto latar.'); }
    },
    async pilihLatarPreset(req,res) {
      const id=Number(req.user?.id_user);
      const preset=String(req.body?.preset||'');
      if(!id) return fail(res,401,'Tidak terautentikasi.');
      if(!PRESET_LATAR.includes(preset)) return fail(res,400,'Pilihan latar tidak dikenal.');
      try {
        const previous=await getOwnProfile(pool,id);
        if(!previous) return fail(res,404,'User tidak ditemukan.');
        const updated=await updateProfileBackground(pool,id,'preset:'+preset);
        if(!updated) return fail(res,404,'User tidak ditemukan.');
        if(previous.latar_profil?.startsWith('file:')&&storage?.deleteObject)await storage.deleteObject({bucket:'findcampus-public-media',key:previous.latar_profil.slice(5)}).catch(()=>{});
        return res.status(200).json({success:true,message:'Latar profil diperbarui.',data:updated});
      } catch(_) { return fail(res,500,'Gagal menyimpan latar profil.'); }
    },
    async resetLatar(req,res) {
      const id=Number(req.user?.id_user);
      if(!id) return fail(res,401,'Tidak terautentikasi.');
      try {
        const previous=await getOwnProfile(pool,id);
        if(!previous) return fail(res,404,'User tidak ditemukan.');
        const updated=await updateProfileBackground(pool,id,null);
        if(!updated) return fail(res,404,'User tidak ditemukan.');
        if(previous.latar_profil?.startsWith('file:')&&storage?.deleteObject)await storage.deleteObject({bucket:'findcampus-public-media',key:previous.latar_profil.slice(5)}).catch(()=>{});
        return res.status(200).json({success:true,message:'Latar profil dikembalikan ke bawaan.'});
      } catch(_) { return fail(res,500,'Gagal mengatur ulang latar profil.'); }
    }
  };
}
module.exports={createPostgresProfileController,normalisasiHp};
