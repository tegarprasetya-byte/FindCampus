const { createClaim, listAdminClaims } = require('../repositories/postgresClaimRepository');
const { verifyClaim } = require('../repositories/postgresClaimVerificationRepository');
const BATAS_MENIT_KLAIM = 24 * 60;

function createPostgresClaimController(pool, { storage } = {}) {
  if (!pool || typeof pool.query !== 'function' || typeof pool.connect !== 'function') {
    throw new TypeError('PostgreSQL pool wajib diberikan.');
  }

  return {
    async createKlaim(req, res) {
      const reportId = Number.parseInt(req.body?.id_laporan, 10);
      const evidence = String(req.body?.deskripsi_bukti || '').trim();
      const userId = Number(req.user?.id_user);
      const files = req.files || [];
      const cleanupEvidence = async () => { if (storage?.deleteObject) await Promise.all(files.map(file => file.storageKey ? storage.deleteObject({ bucket: 'findcampus-private-evidence', key: file.storageKey }).catch(() => {}) : Promise.resolve())); };
      if (!userId) { await cleanupEvidence(); return res.status(401).json({ success: false, message: 'Tidak terautentikasi.' }); }
      if (!Number.isInteger(reportId) || reportId < 1 || !evidence) {
        await cleanupEvidence();
        return res.status(400).json({ success: false, message: 'ID Laporan dan bukti kepemilikan wajib diisi.' });
      }
      if (files.some(file => !file.storageKey)) { await cleanupEvidence(); return res.status(503).json({ success: false, message: 'Penyimpanan bukti klaim belum siap. File belum disimpan ke Storage.' }); }
      try {
        const result = await createClaim(pool, {
          reportId, userId, evidence,
          evidenceFiles: (req.files || []).map(file => file.storageKey).filter(Boolean)
        });
        const errors = {
          NOT_FOUND: [404, 'Laporan tidak ditemukan.'],
          NOT_FOUND_CLAIMABLE_TYPE: [400, 'Klaim hanya bisa diajukan pada laporan barang temuan.'],
          NOT_ACCEPTING_CLAIMS: [400, 'Laporan ini tidak sedang menerima klaim.'],
          OWN_REPORT: [400, 'Anda tidak dapat mengklaim laporan milik sendiri.'],
          DUPLICATE_PENDING: [400, 'Anda sudah mengajukan klaim untuk barang ini dan masih menunggu verifikasi.']
        };
        if (result.error) {
          await cleanupEvidence();
          const [code, message] = errors[result.error] || [400, 'Pengajuan klaim tidak dapat diproses.'];
          return res.status(code).json({ success: false, message });
        }
        return res.status(201).json({ success: true, message: 'Pengajuan klaim berhasil dikirim. Menunggu verifikasi Admin.' });
      } catch (_) {
        await cleanupEvidence();
        return res.status(500).json({ success: false, message: 'Gagal mengajukan klaim.' });
      }
    },

    async getBukti(req,res) {
      const file=String(req.params?.file||'');
      const userId=Number(req.user?.id_user);
      const isAdmin=req.user?.tipe==='admin'||req.user?.role==='admin';
      if(!userId)return res.status(401).json({success:false,message:'Tidak terautentikasi.'});
      if(!storage||typeof storage.createSignedUrl!=='function')return res.status(503).json({success:false,message:'Supabase Storage belum dikonfigurasi.'});
      if(!file||file.startsWith('/')||file.includes('\\')||file.split('/').some(part=>!part||part==='.'||part==='..'))return res.status(400).json({success:false,message:'File bukti tidak valid.'});
      try{
        const result=await pool.query(
          `SELECT k.id_user, l.id_user AS report_owner_id FROM public.klaim k JOIN public.laporan l ON l.id_laporan=k.id_laporan WHERE $1 = ANY(string_to_array(COALESCE(k.foto_bukti, ''), ',')) LIMIT 1`,
          [file]
        );
        if(!result.rows[0])return res.status(404).json({success:false,message:'File tidak ditemukan.'});
        if(!isAdmin&&Number(result.rows[0].id_user)!==userId&&Number(result.rows[0].report_owner_id)!==userId)return res.status(403).json({success:false,message:'Anda tidak berhak melihat file ini.'});
        const url=await storage.createSignedUrl({bucket:'findcampus-private-evidence',key:file,expiresIn:180});
        return res.redirect(302,url);
      }catch(_){return res.status(500).json({success:false,message:'Gagal membuka file bukti.'});}
    },

    async getDaftarKlaimAdmin(req, res) {
      if (req.user?.tipe !== 'admin' && req.user?.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'Akses khusus Admin.' });
      }
      try {
        const data = await listAdminClaims(pool, BATAS_MENIT_KLAIM);
        return res.status(200).json({ success: true, data });
      } catch (_) {
        return res.status(500).json({ success: false, message: 'Gagal mengambil daftar klaim.' });
      }
    },

    async verifikasiKlaim(req, res) {
      const adminId = Number(req.user?.id_user);
      const claimId = Number.parseInt(req.params?.id, 10);
      if (!adminId) return res.status(401).json({ success: false, message: 'Tidak terautentikasi.' });
      if (req.user?.tipe !== 'admin' && req.user?.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'Akses khusus Admin.' });
      }
      if (!Number.isInteger(claimId) || claimId < 1) {
        return res.status(400).json({ success: false, message: 'ID klaim tidak valid.' });
      }
      const decision = req.body?.keputusan;
      const reason = String(req.body?.alasan_tolak || '').trim();
      if (!['diterima', 'ditolak'].includes(decision)) {
        return res.status(400).json({ success: false, message: 'Keputusan harus diterima atau ditolak.' });
      }
      if (decision === 'ditolak' && !reason) {
        return res.status(400).json({ success: false, message: 'Alasan penolakan wajib diisi.' });
      }
      try {
        const result = await verifyClaim(pool, { claimId, adminId, decision, rejectionReason: reason });
        const errors = {
          NOT_FOUND: [404, 'Klaim tidak ditemukan.'],
          ALREADY_REVIEWED: [400, 'Klaim ini sudah diverifikasi sebelumnya.'],
          REPORT_NOT_ACTIVE: [400, 'Laporan tidak lagi menerima klaim.']
        };
        if (result.error) {
          const [code, message] = errors[result.error] || [400, 'Klaim tidak dapat diverifikasi.'];
          return res.status(code).json({ success: false, message });
        }
        return res.status(200).json({ success: true, message: `Klaim berhasil ${decision === 'diterima' ? 'diterima' : 'ditolak'}.` });
      } catch (_) {
        return res.status(500).json({ success: false, message: 'Gagal memverifikasi klaim.' });
      }
    }
  };
}

module.exports = { createPostgresClaimController };
