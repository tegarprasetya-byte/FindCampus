const {
  PUBLIC_STATUSES,
  getPublicReports,
  getOwnReports,
  getStatistics,
  getReportById,
  getLatestClaimForUser,
  getClaimCount
} = require('../repositories/postgresReportRepository');
const { hitungSkor, SKOR_MINIMAL } = require('../utils/matcherCore');

const splitFoto = (foto) => (foto ? foto.split(',').filter(Boolean) : []);
const withFoto = (row, storage) => {
  const fotos = splitFoto(row.foto).map(key => storage?.publicUrl ? storage.publicUrl({ bucket: 'findcampus-public-media', key }) : key);
  const { foto, ...rest } = row;
  return {
    ...rest,
    jenis: String(row.jenis || '').toLowerCase(),
    foto_utama: fotos[0] || null,
    fotos: fotos.map((nama_file, index) => ({ id_foto: index + 1, nama_file }))
  };
};

function createPostgresReportReadController(pool, { storage } = {}) {
  if (!pool || typeof pool.query !== 'function') {
    throw new TypeError('PostgreSQL pool wajib diberikan.');
  }

  return {
    async getLaporanPublik(req, res) {
      try {
        const data = await getPublicReports(pool, req.query || {});
        return res.status(200).json({ success: true, data: data.map(row => withFoto(row, storage)) });
      } catch (_) {
        return res.status(500).json({ success: false, message: 'Gagal mengambil daftar laporan.' });
      }
    },

    async getLaporanDetail(req, res) {
      const reportId = Number.parseInt(req.params.id, 10);
      const userId = Number(req.user?.id_user);
      if (!reportId || !userId) return res.status(400).json({ success: false, message: 'Laporan tidak valid.' });
      try {
        const row = await getReportById(pool, reportId);
        if (!row) return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan.' });

        const item = withFoto(row, storage);
        const isOwner = Number(item.id_user) === userId;
        const isAdmin = req.user?.role === 'admin' || req.user?.tipe === 'admin';
        const claim = await getLatestClaimForUser(pool, reportId, userId);
        item.klaim_saya = claim?.status_klaim || null;

        if (!PUBLIC_STATUSES.includes(item.status) && !isOwner && !isAdmin && !['menunggu', 'diterima'].includes(item.klaim_saya)) {
          return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan.' });
        }
        if (!isOwner && !isAdmin) delete item.alasan_tolak;

        item.is_owner = isOwner;
        const finder = isOwner && item.jenis !== 'hilang';
        const claimant = item.klaim_saya === 'diterima';
        item.peran_serah_terima = finder ? 'penemu' : claimant ? 'pemilik' : null;
        item.konfirmasi_penemu = Boolean(item.konfirmasi_penemu);
        item.konfirmasi_pemilik = Boolean(item.konfirmasi_pemilik);
        item.jumlah_klaim = await getClaimCount(pool, reportId);
        return res.status(200).json({ success: true, data: item });
      } catch (_) {
        return res.status(500).json({ success: false, message: 'Gagal mengambil detail laporan.' });
      }
    },

    async getRiwayatSaya(req, res) {
      const userId = Number(req.user?.id_user);
      if (!userId) return res.status(401).json({ success: false, message: 'Tidak terautentikasi.' });
      try {
        const data = await getOwnReports(pool, userId);
        return res.status(200).json({ success: true, data: data.map(row => withFoto(row, storage)) });
      } catch (_) {
        return res.status(500).json({ success: false, message: 'Gagal mengambil riwayat laporan Anda.' });
      }
    },

    async getStatistik(_req, res) {
      try {
        const data = await getStatistics(pool);
        return res.status(200).json({ success: true, data });
      } catch (_) {
        return res.status(500).json({ success: false, message: 'Gagal mengambil statistik.' });
      }
    },

    async getSaranMirip(req, res) {
      const reportId = Number.parseInt(req.query?.id_laporan, 10);
      if (!reportId) return res.status(400).json({ success: false, message: 'id_laporan wajib diisi.' });
      try {
        const baseResult = await pool.query(
          'SELECT id_laporan, id_user, id_kategori, id_lokasi, jenis_laporan, nama_barang, deskripsi, waktu, status FROM public.laporan WHERE id_laporan = $1',
          [reportId]
        );
        const base = baseResult.rows[0];
        if (!base) return res.status(200).json({ success: true, data: [] });

        const isOwner = Number(base.id_user) === Number(req.user?.id_user);
        const isAdmin = req.user?.tipe === 'admin' || req.user?.role === 'admin';
        if (!PUBLIC_STATUSES.includes(base.status) && !isOwner && !isAdmin) {
          return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan.' });
        }

        const oppositeType = base.jenis_laporan === 'Hilang' ? 'Ditemukan' : 'Hilang';
        const candidates = await pool.query(
          `SELECT l.id_laporan, l.id_user, l.id_kategori, l.id_lokasi,
                  l.nama_barang, l.deskripsi, l.jenis_laporan AS jenis,
                  l.foto, l.waktu AS waktu_kejadian, l.waktu,
                  loc.nama_lokasi
           FROM public.laporan l
           JOIN public.lokasi loc ON loc.id_lokasi = l.id_lokasi
           WHERE l.jenis_laporan = $1
             AND l.status = ANY($2::text[])
             AND l.id_user <> $3
             AND l.id_laporan <> $4
           ORDER BY l.id_laporan DESC LIMIT 200`,
          [oppositeType, PUBLIC_STATUSES, base.id_user, reportId]
        );
        const data = candidates.rows
          .map((candidate) => ({
            ...candidate,
            skor: hitungSkor(base, { ...candidate, waktu: candidate.waktu_kejadian })
          }))
          .filter((candidate) => Number(candidate.id_kategori) === Number(base.id_kategori) || candidate.skor >= SKOR_MINIMAL)
          .sort((a, b) => b.skor - a.skor || b.id_laporan - a.id_laporan)
          .slice(0, 4)
          .map(({ id_user, id_kategori, id_lokasi, deskripsi, ...candidate }) => withFoto(candidate, storage));
        return res.status(200).json({ success: true, data });
      } catch (_) {
        return res.status(500).json({ success: false, message: 'Gagal mengambil saran laporan.' });
      }
    }
  };
}

module.exports = { createPostgresReportReadController };
