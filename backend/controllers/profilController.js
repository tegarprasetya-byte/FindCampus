const fs = require('fs');
const path = require('path');
const db = require('../config/db');
const { DIRS, removeFiles } = require('../middleware/uploadMiddleware');

// Daftar latar bawaan yang boleh dipilih (harus sama dengan frontend/js/profil.js)
const PRESET_LATAR = ['kampus', 'senja', 'laut', 'lembayung', 'polos'];

const splitFoto = (foto) => (foto ? foto.split(',').filter(Boolean) : []);
const withFotoUtama = (row) => {
  const { foto, ...rest } = row;
  return { ...rest, jenis: (row.jenis || '').toLowerCase(), foto_utama: splitFoto(foto)[0] || null };
};


// Hapus file latar lama bila berupa unggahan ('file:xxx')
const hapusLatarLama = (nilai) => {
  if (nilai && nilai.startsWith('file:')) removeFiles([nilai.slice(5)], 'profil');
};

const statistik = async (idUser) => {
  const [[r]] = await db.query(
    `SELECT
       COALESCE(SUM(jenis_laporan = 'Hilang'), 0) AS hilang,
       COALESCE(SUM(jenis_laporan = 'Ditemukan'), 0) AS temuan,
       COALESCE(SUM(status = 'dikembalikan'), 0) AS selesai
     FROM laporan
     WHERE id_user = ? AND status NOT IN ('ditolak', 'menunggu_verifikasi')`,
    [idUser]
  );
  return { hilang: Number(r.hilang), temuan: Number(r.temuan), selesai: Number(r.selesai) };
};

// Normalisasi nomor HP Indonesia -> 08xxxxxxxxxx. Mengembalikan null jika tidak valid.
const normalisasiHp = (input) => {
  const bersih = String(input).replace(/[\s\-().]/g, '');
  if (!/^(\+62|62|0)8\d{8,11}$/.test(bersih)) return null;
  return '0' + bersih.replace(/^(\+62|62|0)/, '');
};

// GET /api/profil/saya
exports.getProfilSaya = async (req, res) => {
  const id = req.user.id_user;
  try {
    const [[user]] = await db.query(
      `SELECT id_user, nama, email, role AS tipe, no_hp, foto_profil, latar_profil, status_verifikasi, created_at
       FROM user WHERE id_user = ?`,
      [id]
    );
    if (!user) return res.status(404).json({ success: false, message: 'User tidak ditemukan.' });

    const stat = await statistik(id);

    // Serah terima yang sedang berjalan: laporan milik sendiri + barang temuan yang klaim-nya saya terima
    const [aktif] = await db.query(
      `SELECT l.id_laporan, l.nama_barang, l.jenis_laporan AS jenis, l.status, l.foto
       FROM laporan l
       WHERE (l.id_user = ? AND l.status IN ('proses_klaim', 'siap_diambil'))
          OR (l.status = 'siap_diambil' AND l.id_laporan IN
              (SELECT id_laporan FROM klaim WHERE id_user = ? AND status_klaim = 'diterima'))
       ORDER BY l.id_laporan DESC LIMIT 5`,
      [id, id]
    );

    const [riwayat] = await db.query(
      `SELECT id_laporan, nama_barang, jenis_laporan AS jenis, status, foto, tanggal_laporan
       FROM laporan WHERE id_user = ? ORDER BY id_laporan DESC LIMIT 5`,
      [id]
    );

    return res.status(200).json({
      success: true,
      data: { ...user, statistik: stat, aktivitas: aktif.map(withFotoUtama), riwayat: riwayat.map(withFotoUtama) }
    });
  } catch (error) {
    console.error('[Profil Error] Saya:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengambil data profil.' });
  }
};

// GET /api/profil/:id  (publik terbatas: tanpa email & no HP)
exports.getProfilPublik = async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ success: false, message: 'ID pengguna tidak valid.' });
  try {
    const [[user]] = await db.query(
      `SELECT id_user, nama, role AS tipe, foto_profil, latar_profil, status_verifikasi, status_akun, created_at
       FROM user WHERE id_user = ?`,
      [id]
    );
    if (!user || user.status_akun !== 'aktif' || (user.tipe !== 'admin' && user.status_verifikasi !== 'terverifikasi')) {
      return res.status(404).json({ success: false, message: 'Profil tidak ditemukan.' });
    }
    const stat = await statistik(id);
    const [aktif] = await db.query(
      `SELECT id_laporan, nama_barang, jenis_laporan AS jenis, status, foto, tanggal_laporan
       FROM laporan WHERE id_user = ? AND status IN ('dipublikasikan', 'proses_klaim')
       ORDER BY id_laporan DESC LIMIT 5`,
      [id]
    );
    const { status_akun, ...aman } = user;
    return res.status(200).json({ success: true, data: { ...aman, statistik: stat, laporan_aktif: aktif.map(withFotoUtama) } });
  } catch (error) {
    console.error('[Profil Error] Publik:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengambil profil.' });
  }
};

// PUT /api/profil/saya  -> ubah nomor HP (hanya akun yang sudah diverifikasi Admin)
exports.updateProfilSaya = async (req, res) => {
  try {
    const [[user]] = await db.query('SELECT role, status_verifikasi FROM user WHERE id_user = ?', [req.user.id_user]);
    if (!user) return res.status(404).json({ success: false, message: 'User tidak ditemukan.' });
    if (user.role !== 'admin' && user.status_verifikasi !== 'terverifikasi') {
      return res.status(403).json({ success: false, message: 'Nomor HP dapat diubah setelah akun diverifikasi Admin.' });
    }

    const mentah = (req.body.no_hp ?? '').toString().trim();
    let noHp = null;
    if (mentah !== '') {
      noHp = normalisasiHp(mentah);
      if (!noHp) return res.status(400).json({ success: false, message: 'Nomor HP tidak valid. Contoh: 0812-3456-7890.' });
    }
    await db.query('UPDATE user SET no_hp = ? WHERE id_user = ?', [noHp, req.user.id_user]);
    return res.status(200).json({ success: true, message: 'Nomor HP berhasil disimpan.', data: { no_hp: noHp } });
  } catch (error) {
    console.error('[Profil Error] Update:', error);
    return res.status(500).json({ success: false, message: 'Gagal menyimpan profil.' });
  }
};

// POST /api/profil/foto
exports.uploadFoto = async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'Pilih file gambar terlebih dahulu.' });
  try {
    const [[lama]] = await db.query('SELECT foto_profil FROM user WHERE id_user = ?', [req.user.id_user]);
    await db.query('UPDATE user SET foto_profil = ? WHERE id_user = ?', [req.file.filename, req.user.id_user]);
    if (lama?.foto_profil) removeFiles([lama.foto_profil], 'profil');
    return res.status(200).json({ success: true, message: 'Foto profil diperbarui.', data: { foto_profil: req.file.filename } });
  } catch (error) {
    removeFiles([req.file.filename], 'profil');
    console.error('[Profil Error] Foto:', error);
    return res.status(500).json({ success: false, message: 'Gagal menyimpan foto profil.' });
  }
};

// DELETE /api/profil/foto  -> kembali ke inisial
exports.resetFoto = async (req, res) => {
  try {
    const [[lama]] = await db.query('SELECT foto_profil FROM user WHERE id_user = ?', [req.user.id_user]);
    await db.query('UPDATE user SET foto_profil = NULL WHERE id_user = ?', [req.user.id_user]);
    if (lama?.foto_profil) removeFiles([lama.foto_profil], 'profil');
    return res.status(200).json({ success: true, message: 'Foto profil dikembalikan ke bawaan.' });
  } catch (error) {
    console.error('[Profil Error] Reset foto:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengatur ulang foto profil.' });
  }
};

// POST /api/profil/latar  (unggah gambar sendiri)
exports.uploadLatar = async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'Pilih file gambar terlebih dahulu.' });
  try {
    const [[lama]] = await db.query('SELECT latar_profil FROM user WHERE id_user = ?', [req.user.id_user]);
    const nilai = 'file:' + req.file.filename;
    await db.query('UPDATE user SET latar_profil = ? WHERE id_user = ?', [nilai, req.user.id_user]);
    hapusLatarLama(lama?.latar_profil);
    return res.status(200).json({ success: true, message: 'Latar profil diperbarui.', data: { latar_profil: nilai } });
  } catch (error) {
    removeFiles([req.file.filename], 'profil');
    console.error('[Profil Error] Latar:', error);
    return res.status(500).json({ success: false, message: 'Gagal menyimpan latar profil.' });
  }
};

// PUT /api/profil/latar  { preset }
exports.pilihLatarPreset = async (req, res) => {
  const preset = String(req.body.preset || '');
  if (!PRESET_LATAR.includes(preset)) return res.status(400).json({ success: false, message: 'Pilihan latar tidak dikenal.' });
  try {
    const [[lama]] = await db.query('SELECT latar_profil FROM user WHERE id_user = ?', [req.user.id_user]);
    const nilai = 'preset:' + preset;
    await db.query('UPDATE user SET latar_profil = ? WHERE id_user = ?', [nilai, req.user.id_user]);
    hapusLatarLama(lama?.latar_profil);
    return res.status(200).json({ success: true, message: 'Latar profil diperbarui.', data: { latar_profil: nilai } });
  } catch (error) {
    console.error('[Profil Error] Preset:', error);
    return res.status(500).json({ success: false, message: 'Gagal menyimpan latar profil.' });
  }
};

// DELETE /api/profil/latar  -> ilustrasi kampus bawaan
exports.resetLatar = async (req, res) => {
  try {
    const [[lama]] = await db.query('SELECT latar_profil FROM user WHERE id_user = ?', [req.user.id_user]);
    await db.query('UPDATE user SET latar_profil = NULL WHERE id_user = ?', [req.user.id_user]);
    hapusLatarLama(lama?.latar_profil);
    return res.status(200).json({ success: true, message: 'Latar profil dikembalikan ke bawaan.' });
  } catch (error) {
    console.error('[Profil Error] Reset latar:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengatur ulang latar profil.' });
  }
};
