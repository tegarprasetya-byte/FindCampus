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
            foto_profil_lawan: row.foto_profil_lawan && storage?.publicUrl ? storage.publicUrl({ bucket: 'findcampus-public-media', key: row.foto_profil_lawan }) : row.foto_profil_lawan,
            gambar_terakhir: row.gambar_terakhir && storage?.createSignedUrl ? await storage.createSignedUrl({ bucket: 'findcampus-private-chat', key: row.gambar_terakhir, expiresIn: 180 }) : row.gambar_terakhir
          };
        }));
        return res.status(200).json({ success: true, data: conversations });
      } catch (error) {
        return res.status(500).json({ success: false, message: 'Gagal mengambil daftar percakapan.' });
      }
    },

    async getPresence(req,res) {
      const me=Number(req.user?.id_user),other=Number(req.query?.user),reportId=Number(req.query?.report);
      if(!Number.isSafeInteger(me)||me<1)return res.status(401).json({success:false,message:'Tidak terautentikasi.'});
      if(!Number.isSafeInteger(other)||other<1||other===me||!Number.isSafeInteger(reportId)||reportId<1)return res.status(400).json({success:false,message:'Percakapan tidak valid.'});
      try{
        const report=await pool.query('SELECT id_user FROM public.laporan WHERE id_laporan=$1',[reportId]);
        const owner=Number(report.rows[0]?.id_user);
        if(!owner||(owner!==other&&owner!==me))return res.status(403).json({success:false,message:'Percakapan tidak tersedia.'});
        if(owner===me){
          const thread=await pool.query(
            `SELECT 1 FROM public.chat WHERE id_laporan=$1
             AND ((id_pengirim=$2 AND id_penerima=$3) OR (id_pengirim=$3 AND id_penerima=$2)) LIMIT 1`,
            [reportId,me,other]
          );
          if(!thread.rowCount)return res.status(403).json({success:false,message:'Percakapan tidak tersedia.'});
        }
        const state=await pool.query(
          'SELECT last_seen_at,typing_report_id,typing_to_user_id,typing_until FROM public.chat_presence WHERE id_user=$1',[other]
        );
        const p=state.rows[0],now=Date.now(),online=Boolean(p&&new Date(p.last_seen_at).getTime()>now-45000);
        return res.status(200).json({success:true,data:{online,typing:Boolean(online&&Number(p.typing_report_id)===reportId&&Number(p.typing_to_user_id)===me&&new Date(p.typing_until).getTime()>now)}});
      }catch(_){return res.status(500).json({success:false,message:'Gagal mengambil status chat.'})}
    },
    async setPresence(req,res) {
      const me=Number(req.user?.id_user),online=req.body?.online!==false;
      const reportId=Number(req.body?.report_id),toId=Number(req.body?.to_user_id);
      if(!Number.isSafeInteger(me)||me<1)return res.status(401).json({success:false,message:'Tidak terautentikasi.'});
      let typing=false;
      try {
        if(online&&req.body?.typing===true&&Number.isSafeInteger(reportId)&&reportId>0&&Number.isSafeInteger(toId)&&toId>0&&toId!==me){
          const check=await pool.query(
            `SELECT 1 FROM public.chat WHERE id_laporan=$1
             AND ((id_pengirim=$2 AND id_penerima=$3) OR (id_pengirim=$3 AND id_penerima=$2)) LIMIT 1`,
            [reportId,me,toId]
          );
          typing=check.rowCount>0;
        }
        await pool.query(
          `INSERT INTO public.chat_presence(id_user,last_seen_at,typing_report_id,typing_to_user_id,typing_until)
           VALUES($1,$2,$3,$4,$5)
           ON CONFLICT(id_user) DO UPDATE SET last_seen_at=EXCLUDED.last_seen_at,
             typing_report_id=EXCLUDED.typing_report_id,typing_to_user_id=EXCLUDED.typing_to_user_id,
             typing_until=EXCLUDED.typing_until`,
          [me,new Date(Date.now()+(online?0:-60000)),typing?reportId:null,typing?toId:null,typing?new Date(Date.now()+5500):null]
        );
        return res.status(200).json({success:true});
      }catch(_){return res.status(500).json({success:false,message:'Gagal memperbarui status chat.'})}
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
