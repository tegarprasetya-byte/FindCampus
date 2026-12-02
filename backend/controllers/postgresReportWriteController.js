const { confirmHandoff } = require('../repositories/postgresHandoffRepository');
const {
  createReport,
  updateReport,
  cancelReport,
  markLostReportFound
} = require('../repositories/postgresReportWriteRepository');

function createPostgresReportWriteController(pool, { storage } = {}) {
  if (!pool || typeof pool.connect !== 'function') {
    throw new TypeError('PostgreSQL pool wajib diberikan.');
  }

  const userIdOf = req => Number(req.user?.id_user);
  const validId = value => Number.isInteger(Number(value)) && Number(value) > 0;
  const fail = (res, code, message) => res.status(code).json({ success: false, message });

  return {
    async createLaporan(req, res) {
      const userId = userIdOf(req);
      const files = req.files || [];
      const cleanupUploads = async () => { if (storage?.deleteObject) await Promise.all(files.map(file => file.storageKey ? storage.deleteObject({ bucket: 'findcampus-public-media', key: file.storageKey }).catch(() => {}) : Promise.resolve())); };
      const { jenis, nama_barang, id_kategori, id_lokasi, detail_lokasi, waktu_kejadian, deskripsi } = req.body || {};
      if (!userId) { await cleanupUploads(); return fail(res, 401, 'Tidak terautentikasi.'); }
      if (!jenis || !nama_barang?.trim() || !validId(id_kategori) || !validId(id_lokasi) || !waktu_kejadian || !deskripsi?.trim()) {
        await cleanupUploads();
        return fail(res, 400, 'Semua kolom form wajib diisi.');
      }
      const kind = String(jenis).toLowerCase();
      if (!['hilang', 'temuan'].includes(kind)) { await cleanupUploads(); return fail(res, 400, 'Jenis laporan tidak valid.'); }
      const occurred = new Date(waktu_kejadian);
      if (Number.isNaN(occurred.getTime())) { await cleanupUploads(); return fail(res, 400, 'Format waktu kejadian tidak valid.'); }
      if (files.some(file => !file.storageKey)) {
        await cleanupUploads();
        return fail(res, 503, 'Penyimpanan foto belum siap. Foto belum disimpan ke Storage.');
      }
      try {
        const result = await createReport(pool, {
          userId, categoryId: Number(id_kategori), locationId: Number(id_lokasi),
          type: kind === 'hilang' ? 'Hilang' : 'Ditemukan',
          name: nama_barang.trim(), detailLocation: String(detail_lokasi || '').trim(),
          description: deskripsi.trim(), photos: files.map(file => file.storageKey),
          occurredAt: occurred.toISOString()
        });
        if (result.error === 'daily_limit') { await cleanupUploads(); return fail(res, 429, 'Batas 10 laporan per 24 jam tercapai. Silakan coba lagi nanti.'); }
        if (result.error === 'user_not_found') { await cleanupUploads(); return fail(res, 401, 'Akun pengguna tidak ditemukan.'); }
        return res.status(201).json({
          success: true,
          message: result.status === 'dipublikasikan'
            ? 'Laporan berhasil dibuat dan langsung dipublikasikan.'
            : 'Laporan berhasil dibuat dan sedang menunggu verifikasi dari Admin.',
          data: { id_laporan: result.reportId, nama_barang: nama_barang.trim(), status: result.status }
        });
      } catch (_) {
        await cleanupUploads();
        return fail(res, 500, 'Gagal membuat laporan baru.');
      }
    },

    async updateLaporan(req, res) {
      const userId = userIdOf(req);
      const reportId = Number(req.params?.id);
      if (!userId) return fail(res, 401, 'Tidak terautentikasi.');
      if (!validId(reportId)) return fail(res, 400, 'ID laporan tidak valid.');
      const body = req.body || {};
      let occurredAt;
      if (body.waktu_kejadian) {
        const date = new Date(body.waktu_kejadian);
        if (Number.isNaN(date.getTime())) return fail(res, 400, 'Format waktu kejadian tidak valid.');
        occurredAt = date.toISOString();
      }
      try {
        const result = await updateReport(pool, {
          reportId, userId,
          name: body.nama_barang === undefined ? undefined : String(body.nama_barang).trim(),
          categoryId: body.id_kategori === undefined ? undefined : Number(body.id_kategori),
          locationId: body.id_lokasi === undefined ? undefined : Number(body.id_lokasi),
          detailLocation: body.detail_lokasi === undefined ? undefined : String(body.detail_lokasi).trim(),
          description: body.deskripsi === undefined ? undefined : String(body.deskripsi).trim(),
          occurredAt
        });
        const errors = {
          not_found: [404, 'Laporan tidak ditemukan.'],
          forbidden: [403, 'Anda bukan pemilik laporan ini.'],
          not_editable: [400, 'Laporan yang sudah dipublikasikan tidak dapat diubah.'],
          empty: [400, 'Tidak ada data yang diubah.']
        };
        if (result.error) {
          const [code, message] = errors[result.error] || [400, 'Laporan tidak dapat diubah.'];
          return fail(res, code, message);
        }
        return res.status(200).json({ success: true, message: 'Laporan berhasil diperbarui.' });
      } catch (_) {
        return fail(res, 500, 'Gagal memperbarui laporan.');
      }
    },

    async cancelLaporan(req, res) {
      const userId = userIdOf(req);
      const reportId = Number(req.params?.id);
      if (!userId) return fail(res, 401, 'Tidak terautentikasi.');
      if (!validId(reportId)) return fail(res, 400, 'ID laporan tidak valid.');
      try {
        const result = await cancelReport(pool, reportId, userId);
        const errors = {
          not_found: [404, 'Laporan tidak ditemukan.'],
          forbidden: [403, 'Anda bukan pemilik laporan ini.'],
          not_cancellable: [400, 'Laporan yang sudah dipublikasikan tidak dapat dibatalkan.']
        };
        if (result.error) {
          const [code, message] = errors[result.error] || [400, 'Laporan tidak dapat dibatalkan.'];
          return fail(res, code, message);
        }
        if (result.photos && storage?.deleteObject) {
          await Promise.all(result.photos.split(',').filter(Boolean).map(key => storage.deleteObject({ bucket: 'findcampus-public-media', key }).catch(() => {})));
        }
        return res.status(200).json({ success: true, message: 'Laporan berhasil dibatalkan.' });
      } catch (_) {
        return fail(res, 500, 'Gagal membatalkan laporan.');
      }
    },

    async konfirmasiSerahTerima(req,res) {
      const userId=userIdOf(req),reportId=Number(req.params?.id);
      if(!userId)return fail(res,401,'Tidak terautentikasi.');
      if(!validId(reportId))return fail(res,400,'ID laporan tidak valid.');
      try {
        const result=await confirmHandoff(pool,{reportId,userId,actorName:req.user?.nama});
        const errors={
          NOT_FOUND:[404,'Laporan tidak ditemukan.'],
          NOT_READY_FOR_HANDOFF:[400,'Laporan ini tidak sedang menunggu serah terima.'],
          FORBIDDEN:[403,'Hanya penemu dan pemilik yang klaimnya diterima yang dapat mengonfirmasi serah terima.'],
          ALREADY_CONFIRMED:[400,'Anda sudah mengonfirmasi serah terima ini.']
        };
        if(result.error){const [code,message]=errors[result.error]||[400,'Serah terima tidak dapat dikonfirmasi.'];return fail(res,code,message);}
        return res.status(200).json({success:true,selesai:result.selesai,message:result.selesai?'Serah terima selesai. Barang resmi dikembalikan.':'Konfirmasi tercatat. Menunggu konfirmasi pihak lain.'});
      } catch(_) {return fail(res,500,'Gagal mengonfirmasi serah terima.');}
    },

    async tandaiDitemukan(req, res) {
      const userId = userIdOf(req);
      const reportId = Number(req.params?.id);
      if (!userId) return fail(res, 401, 'Tidak terautentikasi.');
      if (!validId(reportId)) return fail(res, 400, 'ID laporan tidak valid.');
      try {
        const result = await markLostReportFound(pool, reportId, userId);
        const errors = {
          not_found: [404, 'Laporan tidak ditemukan.'],
          forbidden: [403, 'Hanya pemilik laporan yang bisa menandai barang ini.'],
          wrong_type: [400, 'Fitur ini hanya untuk laporan barang hilang.'],
          inactive: [400, 'Laporan ini belum/tidak dalam status aktif.']
        };
        if (result.error) {
          const [code, message] = errors[result.error] || [400, 'Status laporan tidak dapat diperbarui.'];
          return fail(res, code, message);
        }
        return res.status(200).json({ success: true, message: 'Syukurlah! Laporan ditandai sudah ditemukan.' });
      } catch (_) {
        return fail(res, 500, 'Gagal memperbarui status laporan.');
      }
    }
  };
}

module.exports = { createPostgresReportWriteController };
