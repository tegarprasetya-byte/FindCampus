const {
  getConversationMessages,
  markIncomingRead,
  listConversations
} = require('../repositories/postgresChatRepository');

function createPostgresChatController(pool, { storage } = {}) {
  if (!pool || typeof pool.query !== 'function') {
    throw new TypeError('PostgreSQL pool wajib diberikan.');
  }

  return {
    async getRiwayatChat(req, res) {
      const reportId = Number.parseInt(req.params.id_laporan, 10);
      const otherUserId = Number.parseInt(req.query.dengan, 10);
      const userId = Number(req.user?.id_user);
      if (!reportId || !otherUserId || !userId) {
        return res.status(400).json({ success: false, message: 'Laporan dan lawan bicara wajib ditentukan.' });
      }
      if (otherUserId === userId) {
        return res.status(400).json({ success: false, message: 'Lawan bicara tidak valid.' });
      }
      try {
        const data = await getConversationMessages(pool, {
          reportId, userId, otherUserId
        });
        await markIncomingRead(pool, {
          reportId, userId, otherUserId
        });
        const messages = await Promise.all(data.map(async row => row.gambar && storage?.createSignedUrl ? { ...row, gambar: await storage.createSignedUrl({ bucket: 'findcampus-private-chat', key: row.gambar, expiresIn: 180 }) } : row));
        return res.status(200).json({ success: true, data: messages });
      } catch (error) {
        return res.status(500).json({ success: false, message: 'Gagal mengambil riwayat pesan.' });
      }
    },

    async getDaftarPercakapan(req, res) {
      const userId = Number(req.user?.id_user);
      if (!userId) return res.status(401).json({ success: false, message: 'Tidak terautentikasi.' });
      try {
        const data = await listConversations(pool, userId);
        const conversations = await Promise.all(data.map(async row => {
          const firstPhoto = row.foto_barang ? row.foto_barang.split(',').filter(Boolean)[0] : null;
          return {
            ...row,
            foto_barang: firstPhoto && storage?.publicUrl ? storage.publicUrl({ bucket: 'findcampus-public-media', key: firstPhoto }) : firstPhoto,
            gambar_terakhir: row.gambar_terakhir && storage?.createSignedUrl ? await storage.createSignedUrl({ bucket: 'findcampus-private-chat', key: row.gambar_terakhir, expiresIn: 180 }) : row.gambar_terakhir
          };
        }));
        return res.status(200).json({ success: true, data: conversations });
      } catch (error) {
        return res.status(500).json({ success: false, message: 'Gagal mengambil daftar percakapan.' });
      }
    },

    uploadGambar(req, res) {
      if (!req.file) return res.status(400).json({ success: false, message: 'Pilih gambar terlebih dahulu.' });
      if (!req.file.storageKey) return res.status(503).json({ success: false, message: 'Penyimpanan gambar chat belum siap. Gambar belum disimpan ke Storage.' });
      return res.status(201).json({ success: true, data: { nama_file: req.file.storageKey } });
    },
    async hapusGambar(req, res) {
      const userId=Number(req.user?.id_user);
      const key=String(req.body?.nama_file||'');
      if(!userId)return res.status(401).json({success:false,message:'Tidak terautentikasi.'});
      if(!key||!key.startsWith('chat/'+userId+'/')||key.includes('\\')||key.split('/').some(part=>!part||part==='.'||part==='..')){
        return res.status(400).json({success:false,message:'File gambar tidak valid.'});
      }
      if(!storage||typeof storage.deleteObject!=='function')return res.status(503).json({success:false,message:'Supabase Storage belum dikonfigurasi.'});
      try{
        await storage.deleteObject({bucket:'findcampus-private-chat',key});
        return res.status(200).json({success:true,message:'Gambar sementara dihapus.'});
      }catch(_){return res.status(500).json({success:false,message:'Gagal menghapus gambar sementara.'});}
    }
  };
}

module.exports = { createPostgresChatController };
