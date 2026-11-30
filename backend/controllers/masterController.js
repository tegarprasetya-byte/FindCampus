const db = require('../config/db');

exports.getKategori = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM kategori ORDER BY id_kategori ASC');
    return res.status(200).json({ success: true, data: rows });
  } catch (error) {
    console.error('[Master Error] Get Kategori:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengambil data kategori.' });
  }
};

exports.getLokasi = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM lokasi ORDER BY nama_lokasi ASC');
    return res.status(200).json({ success: true, data: rows });
  } catch (error) {
    console.error('[Master Error] Get Lokasi:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengambil data lokasi.' });
  }
};

// Statistik publik untuk halaman depan (tanpa login, hanya angka agregat).
// Laporan yang belum pernah tayang (menunggu_verifikasi / ditolak) tidak dihitung.
// Hasil disimpan 60 detik di memori supaya halaman depan tidak membebani database.
let statistikCache = { data: null, waktu: 0 };

exports.getStatistikPublik = async (req, res) => {
  try {
    if (statistikCache.data && Date.now() - statistikCache.waktu < 60 * 1000) {
      return res.status(200).json({ success: true, data: statistikCache.data });
    }
    const [rows] = await db.query(
      `SELECT
         COALESCE(SUM(status IN ('dipublikasikan', 'proses_klaim', 'siap_diambil', 'dikembalikan', 'diarsipkan')), 0) AS total_laporan,
         COALESCE(SUM(status = 'dikembalikan'), 0) AS dikembalikan
       FROM laporan`
    );
    const data = {
      total_laporan: Number(rows[0].total_laporan),
      dikembalikan: Number(rows[0].dikembalikan)
    };
    statistikCache = { data, waktu: Date.now() };
    return res.status(200).json({ success: true, data });
  } catch (error) {
    console.error('[Master Error] Statistik Publik:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengambil statistik.' });
  }
};
