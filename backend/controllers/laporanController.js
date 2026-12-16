const db = require('../config/db');
const { removeFiles } = require('../middleware/uploadMiddleware');
const { toMysqlDateTime } = require('../utils/validators');
const { notify, notifyAdmins } = require('../utils/notify');
const { hitungSkor, SKOR_MINIMAL, kirimNotifKecocokan } = require('../utils/matcher');

// Batas pembuatan laporan per akun dalam 24 jam (mencegah banjir laporan)
const BATAS_LAPORAN_HARIAN = 10;

const STATUS_PUBLIK = ['dipublikasikan', 'proses_klaim'];

const splitFoto = (foto) => (foto ? foto.split(',').filter(Boolean) : []);
const withFoto = (row) => {
  const fotos = splitFoto(row.foto);
  const { foto, ...rest } = row;
  return { ...rest, jenis: (row.jenis || '').toLowerCase(), foto_utama: fotos[0] || null, fotos: fotos.map((f, i) => ({ id_foto: i + 1, nama_file: f })) };
};

// 1. BUAT LAPORAN
exports.createLaporan = async (req, res) => {
  const files = req.files || [];
  const { jenis, nama_barang, id_kategori, id_lokasi, detail_lokasi, waktu_kejadian, deskripsi } = req.body;
  const id_user = req.user.id_user;

  if (!jenis || !nama_barang || !id_kategori || !id_lokasi || !waktu_kejadian || !deskripsi) {
    removeFiles(files);
    return res.status(400).json({ success: false, message: 'Semua kolom form wajib diisi.' });
  }
  if (!['hilang', 'temuan'].includes(jenis.toLowerCase())) {
    removeFiles(files);
    return res.status(400).json({ success: false, message: 'Jenis laporan tidak valid.' });
  }
  const waktu = toMysqlDateTime(waktu_kejadian);
  if (!waktu) {
    removeFiles(files);
    return res.status(400).json({ success: false, message: 'Format waktu kejadian tidak valid.' });
  }

  const jenisDb = jenis.toLowerCase() === 'hilang' ? 'Hilang' : 'Ditemukan';
  const foto = files.map((f) => f.filename).join(',') || null;

  const langsungTayang = jenisDb === 'Hilang';

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // Batas harian per akun (dikunci per user agar permintaan serentak tidak lolos)
    await conn.query('SELECT id_user FROM user WHERE id_user = ? FOR UPDATE', [id_user]);
    const [[hitung]] = await conn.query(
      'SELECT COUNT(*) AS n FROM laporan WHERE id_user = ? AND tanggal_laporan >= (NOW() - INTERVAL 24 HOUR)',
      [id_user]
    );
    if (hitung.n >= BATAS_LAPORAN_HARIAN) {
      throw { http: 429, message: `Batas ${BATAS_LAPORAN_HARIAN} laporan per 24 jam tercapai. Silakan coba lagi nanti.` };
    }

    // Laporan "hilang" langsung tayang (dimoderasi setelah tayang); "ditemukan" tetap menunggu verifikasi Admin
    const [result] = await conn.query(
      `INSERT INTO laporan (id_user, id_kategori, id_lokasi, jenis_laporan, nama_barang, detail_lokasi, deskripsi, foto, waktu, status, tanggal_publikasi)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${langsungTayang ? 'NOW()' : 'NULL'})`,
      [id_user, id_kategori, id_lokasi, jenisDb, nama_barang.trim(), (detail_lokasi || '').trim() || null, deskripsi.trim(), foto, waktu,
       langsungTayang ? 'dipublikasikan' : 'menunggu_verifikasi']
    );
    const idBaru = result.insertId;

    if (langsungTayang) {
      await conn.query(
        "INSERT INTO verifikasi (id_laporan, id_admin, status_verifikasi, catatan) VALUES (?, NULL, 'disetujui', 'Tayang otomatis (laporan hilang)')",
        [idBaru]
      );
      await kirimNotifKecocokan(idBaru, conn);
    }

    await conn.commit();

    notifyAdmins(
      langsungTayang ? 'Laporan hilang baru tayang' : 'Laporan baru menunggu verifikasi',
      langsungTayang
        ? `${req.user.nama} membuat laporan hilang "${nama_barang.trim()}" (tayang otomatis, bisa diturunkan bila perlu).`
        : `${req.user.nama} membuat laporan "${nama_barang.trim()}".`,
      idBaru
    ).catch(() => {});

    return res.status(201).json({
      success: true,
      message: langsungTayang
        ? 'Laporan berhasil dibuat dan langsung dipublikasikan.'
        : 'Laporan berhasil dibuat dan sedang menunggu verifikasi dari Admin.',
      data: { id_laporan: idBaru, nama_barang, status: langsungTayang ? 'dipublikasikan' : 'menunggu_verifikasi' }
    });
  } catch (error) {
    await conn.rollback();
    removeFiles(files);
    if (error.http) return res.status(error.http).json({ success: false, message: error.message });
    if (error.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({ success: false, message: 'Kategori atau lokasi tidak valid.' });
    }
    console.error('[Laporan Error] Create:', error);
    return res.status(500).json({ success: false, message: 'Gagal membuat laporan baru.' });
  } finally {
    conn.release();
  }
};

// 2. DAFTAR LAPORAN PUBLIK (hanya yang sudah diverifikasi admin)
exports.getLaporanPublik = async (req, res) => {
  try {
    const { keyword, id_kategori, id_lokasi, jenis } = req.query;
    const limit = Math.min(parseInt(req.query.limit) || 12, 50);
    const page = Math.max(parseInt(req.query.page) || 1, 1);

    let query = `
      SELECT l.id_laporan, l.id_user, l.nama_barang, l.jenis_laporan AS jenis, l.deskripsi, l.foto,
             l.waktu AS waktu_kejadian, l.status, l.tanggal_laporan AS created_at,
             k.id_kategori, k.nama_kategori, loc.id_lokasi, loc.nama_lokasi, u.nama AS nama_pelapor
      FROM laporan l
      JOIN kategori k ON l.id_kategori = k.id_kategori
      JOIN lokasi loc ON l.id_lokasi = loc.id_lokasi
      JOIN user u ON l.id_user = u.id_user
      WHERE l.status IN (?)`;
    const params = [STATUS_PUBLIK];

    if (keyword) {
      query += ' AND (l.nama_barang LIKE ? OR l.deskripsi LIKE ?)';
      params.push(`%${keyword}%`, `%${keyword}%`);
    }
    if (id_kategori) { query += ' AND l.id_kategori = ?'; params.push(id_kategori); }
    if (id_lokasi) { query += ' AND l.id_lokasi = ?'; params.push(id_lokasi); }
    if (jenis && ['hilang', 'temuan'].includes(jenis.toLowerCase())) {
      query += ' AND l.jenis_laporan = ?';
      params.push(jenis.toLowerCase() === 'hilang' ? 'Hilang' : 'Ditemukan');
    }

    query += ' ORDER BY l.id_laporan DESC LIMIT ? OFFSET ?';
    params.push(limit, (page - 1) * limit);

    const [rows] = await db.query(query, params);
    return res.status(200).json({ success: true, data: rows.map(withFoto) });
  } catch (error) {
    console.error('[Laporan Error] Get Publik:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengambil daftar laporan.' });
  }
};

// 3. DETAIL LAPORAN
exports.getLaporanDetail = async (req, res) => {
  const { id } = req.params;
  try {
    const [rows] = await db.query(
      `SELECT l.id_laporan, l.id_user, l.nama_barang, l.jenis_laporan AS jenis, l.deskripsi, l.foto, l.detail_lokasi,
              l.waktu AS waktu_kejadian, l.status, l.alasan_tolak, l.id_kategori, l.id_lokasi, l.tanggal_laporan, l.tanggal_publikasi,
              l.konfirmasi_penemu, l.konfirmasi_pemilik,
              k.nama_kategori, loc.nama_lokasi, u.nama AS nama_pelapor, u.role AS peran_pelapor
       FROM laporan l
       JOIN kategori k ON l.id_kategori = k.id_kategori
       JOIN lokasi loc ON l.id_lokasi = loc.id_lokasi
       JOIN user u ON l.id_user = u.id_user
       WHERE l.id_laporan = ?`,
      [id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan.' });
    }

    const item = withFoto(rows[0]);
    const isOwner = item.id_user === req.user.id_user;
    const isAdmin = req.user.tipe === 'admin';

    const [klaim] = await db.query(
      'SELECT status_klaim FROM klaim WHERE id_laporan = ? AND id_user = ? ORDER BY id_klaim DESC LIMIT 1',
      [id, req.user.id_user]
    );
    item.klaim_saya = klaim.length ? klaim[0].status_klaim : null;

    // Laporan yang belum/tidak dipublikasikan hanya boleh dilihat pemilik, admin, dan pengaju klaim
    if (!STATUS_PUBLIK.includes(item.status) && !isOwner && !isAdmin && !item.klaim_saya) {
      return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan.' });
    }
    if (!isOwner && !isAdmin) delete item.alasan_tolak;

    item.is_owner = isOwner;

    // Peran pengguna ini pada tahap serah terima (penemu = pelapor barang temuan, pemilik = pengaju klaim yang diterima)
    const penemu = isOwner && item.jenis !== 'hilang';
    const pemilik = item.klaim_saya === 'diterima';
    item.peran_serah_terima = penemu ? 'penemu' : pemilik ? 'pemilik' : null;
    item.konfirmasi_penemu = !!item.konfirmasi_penemu;
    item.konfirmasi_pemilik = !!item.konfirmasi_pemilik;

    const [[jk]] = await db.query('SELECT COUNT(*) AS n FROM klaim WHERE id_laporan = ?', [id]);
    item.jumlah_klaim = jk.n;

    return res.status(200).json({ success: true, data: item });
  } catch (error) {
    console.error('[Laporan Error] Get Detail:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengambil detail laporan.' });
  }
};

// 4. RIWAYAT LAPORAN SAYA
exports.getRiwayatSaya = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT l.id_laporan, l.nama_barang, l.jenis_laporan AS jenis, l.waktu AS waktu_kejadian, l.status, l.alasan_tolak, l.foto,
              k.nama_kategori, loc.nama_lokasi
       FROM laporan l
       JOIN kategori k ON l.id_kategori = k.id_kategori
       JOIN lokasi loc ON l.id_lokasi = loc.id_lokasi
       WHERE l.id_user = ?
       ORDER BY l.id_laporan DESC`,
      [req.user.id_user]
    );
    return res.status(200).json({ success: true, data: rows.map(withFoto) });
  } catch (error) {
    console.error('[Laporan Error] Get Riwayat Saya:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengambil riwayat laporan Anda.' });
  }
};

// 5. SARAN LAPORAN MIRIP (jenis berlawanan, diurutkan dari skor kemiripan tertinggi)
exports.getSaranMirip = async (req, res) => {
  const { id_laporan } = req.query;
  if (!id_laporan) return res.status(400).json({ success: false, message: 'id_laporan wajib diisi.' });

  try {
    const [base] = await db.query(
      'SELECT id_laporan, id_kategori, id_lokasi, jenis_laporan, nama_barang, deskripsi, waktu FROM laporan WHERE id_laporan = ?',
      [id_laporan]
    );
    if (base.length === 0) return res.status(200).json({ success: true, data: [] });

    const jenisLawan = base[0].jenis_laporan === 'Hilang' ? 'Ditemukan' : 'Hilang';
    const [rows] = await db.query(
      `SELECT l.id_laporan, l.id_kategori, l.id_lokasi, l.nama_barang, l.deskripsi, l.jenis_laporan AS jenis, l.foto,
              l.waktu AS waktu_kejadian, loc.nama_lokasi
       FROM laporan l
       JOIN lokasi loc ON l.id_lokasi = loc.id_lokasi
       WHERE l.jenis_laporan = ? AND l.status IN (?) AND l.id_laporan <> ?
       ORDER BY l.id_laporan DESC LIMIT 200`,
      [jenisLawan, STATUS_PUBLIK, id_laporan]
    );

    // Kategori sama (perilaku lama) atau skor cukup tinggi; urutkan dari skor tertinggi
    const hasil = rows
      .map((r) => ({ ...r, skor: hitungSkor(base[0], { ...r, waktu: r.waktu_kejadian }) }))
      .filter((r) => r.id_kategori === base[0].id_kategori || r.skor >= SKOR_MINIMAL)
      .sort((a, b) => b.skor - a.skor || b.id_laporan - a.id_laporan)
      .slice(0, 4)
      .map(({ id_kategori, id_lokasi, deskripsi, ...r }) => withFoto(r));

    return res.status(200).json({ success: true, data: hasil });
  } catch (error) {
    console.error('[Laporan Error] Saran:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengambil saran laporan.' });
  }
};

// 6. UBAH LAPORAN (pemilik: pending/ditolak atau barang hilang aktif)
exports.updateLaporan = async (req, res) => {
  const { id } = req.params;
  const body = req.body || {};
  try {
    const [rows] = await db.query(
      'SELECT id_user, status, jenis_laporan FROM laporan WHERE id_laporan = ?', [id]
    );
    const report = rows[0];
    if (!report) return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan.' });
    if (report.id_user !== req.user.id_user) return res.status(403).json({ success: false, message: 'Anda bukan pemilik laporan ini.' });
    const activeLost = report.status === 'dipublikasikan' && report.jenis_laporan === 'Hilang';
    if (!activeLost && !['menunggu_verifikasi', 'ditolak'].includes(report.status)) {
      return res.status(400).json({ success: false, message: 'Laporan ini tidak dapat diubah.' });
    }

    const sets = [];
    const params = [];
    const add = (col, value) => { sets.push(col + ' = ?'); params.push(value); };
    // Semua field utama wajib diisi untuk edit laporan aktif; laporan pending/ditolak
    // tetap mendukung pembaruan sebagian seperti sebelumnya.
    for (const [field, max, required] of [
      ['nama_barang', 150, true], ['detail_lokasi', 255, false], ['deskripsi', 5000, true]
    ]) {
      if (body[field] === undefined && !(activeLost && required)) continue;
      if (typeof body[field] !== 'string' || body[field].trim().length > max || (required && !body[field].trim())) {
        return res.status(400).json({ success: false, message: 'Isi ' + field + ' dengan benar.' });
      }
      add(field, body[field].trim() || null);
    }
    for (const field of ['id_kategori', 'id_lokasi']) {
      if (body[field] === undefined && !activeLost) continue;
      const value = Number(body[field]);
      if (!Number.isSafeInteger(value) || value < 1) {
        return res.status(400).json({ success: false, message: 'Kategori atau lokasi tidak valid.' });
      }
      add(field, value);
    }
    if (body.waktu_kejadian !== undefined || activeLost) {
      const raw = body.waktu_kejadian;
      const validFormat = typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\+07:00)?$/.test(raw);
      const local = validFormat ? raw.replace(/\+07:00$/, '') : '';
      const date = new Date(local + '+07:00');
      const normalized = Number.isNaN(date.getTime()) ? '' :
        new Date(date.getTime() + 7 * 60 * 60000).toISOString().slice(0, local.length);
      const waktu = normalized === local && date.getTime() <= Date.now() ? toMysqlDateTime(local) : null;
      if (!waktu) return res.status(400).json({ success: false, message: 'Format waktu kejadian tidak valid atau melebihi waktu sekarang.' });
      add('waktu', waktu);
    }
    if (!sets.length) return res.status(400).json({ success: false, message: 'Tidak ada data yang diubah.' });

    // Edit aktif mempertahankan status, foto, tanggal publikasi dan catatan verifikasi.
    // Edit laporan pending/ditolak mengajukan ulang seperti perilaku sebelumnya.
    if (!activeLost) sets.push("status = 'menunggu_verifikasi'", 'alasan_tolak = NULL');
    const [result] = await db.query(
      'UPDATE laporan SET ' + sets.join(', ') +
      ' WHERE id_laporan = ? AND id_user = ? AND status = ? AND jenis_laporan = ?',
      [...params, id, req.user.id_user, report.status, report.jenis_laporan]
    );
    if (!result.affectedRows) return res.status(409).json({ success: false, message: 'Status laporan berubah. Muat ulang dan coba lagi.' });
    return res.status(200).json({ success: true, message: 'Laporan berhasil diperbarui.' });
  } catch (error) {
    if (error.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({ success: false, message: 'Kategori atau lokasi tidak valid.' });
    }
    console.error('[Laporan Error] Update:', error);
    return res.status(500).json({ success: false, message: 'Gagal memperbarui laporan.' });
  }
};

// 7. BATALKAN LAPORAN (hanya pemilik, selama belum dipublikasikan)
exports.cancelLaporan = async (req, res) => {
  const { id } = req.params;
  try {
    const [rows] = await db.query('SELECT id_user, status, foto FROM laporan WHERE id_laporan = ?', [id]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan.' });
    if (rows[0].id_user !== req.user.id_user) return res.status(403).json({ success: false, message: 'Anda bukan pemilik laporan ini.' });
    if (!['menunggu_verifikasi', 'ditolak'].includes(rows[0].status)) {
      return res.status(400).json({ success: false, message: 'Laporan yang sudah dipublikasikan tidak dapat dibatalkan.' });
    }

    await db.query('DELETE FROM laporan WHERE id_laporan = ?', [id]);
    removeFiles(splitFoto(rows[0].foto));
    return res.status(200).json({ success: true, message: 'Laporan berhasil dibatalkan.' });
  } catch (error) {
    console.error('[Laporan Error] Cancel:', error);
    return res.status(500).json({ success: false, message: 'Gagal membatalkan laporan.' });
  }
};

// 8. STATISTIK RINGKAS UNTUK BERANDA
exports.getStatistik = async (req, res) => {
  try {
    const [[r]] = await db.query(
      `SELECT
         (SELECT COUNT(*) FROM laporan WHERE status IN ('dipublikasikan','proses_klaim')) AS aktif,
         (SELECT COUNT(*) FROM laporan WHERE status = 'dikembalikan') AS dikembalikan,
         (SELECT COUNT(*) FROM user WHERE role <> 'admin' AND status_akun = 'aktif') AS pengguna,
         (SELECT COUNT(*) FROM laporan WHERE jenis_laporan = 'Hilang' AND status IN ('dipublikasikan','proses_klaim')) AS hilang,
         (SELECT COUNT(*) FROM laporan WHERE jenis_laporan = 'Ditemukan' AND status IN ('dipublikasikan','proses_klaim')) AS temuan`
    );
    return res.status(200).json({ success: true, data: r });
  } catch (error) {
    console.error('[Laporan Error] Statistik:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengambil statistik.' });
  }
};

// 9. TANDAI BARANG HILANG SUDAH DITEMUKAN (oleh pemilik laporan hilang)
exports.tandaiDitemukan = async (req, res) => {
  const { id } = req.params;
  try {
    const [rows] = await db.query('SELECT id_user, nama_barang, jenis_laporan, status FROM laporan WHERE id_laporan = ?', [id]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan.' });
    const l = rows[0];

    if (l.id_user !== req.user.id_user) return res.status(403).json({ success: false, message: 'Hanya pemilik laporan yang bisa menandai barang ini.' });
    if (l.jenis_laporan !== 'Hilang') return res.status(400).json({ success: false, message: 'Fitur ini hanya untuk laporan barang hilang.' });
    if (l.status !== 'dipublikasikan') return res.status(400).json({ success: false, message: 'Laporan ini belum/tidak dalam status aktif.' });

    await db.query("UPDATE laporan SET status = 'dikembalikan' WHERE id_laporan = ?", [id]);

    // Beri tahu admin dan orang yang sempat chat (kemungkinan penemu)
    await notifyAdmins('Barang hilang ditemukan', `${req.user.nama} menandai "${l.nama_barang}" sudah ditemukan.`, id);
    const [penemu] = await db.query('SELECT DISTINCT IF(id_pengirim = ?, id_penerima, id_pengirim) AS id_user FROM chat WHERE id_laporan = ?', [req.user.id_user, id]);
    for (const p of penemu) {
      await notify(p.id_user, 'Terima kasih sudah membantu', `Pemilik menandai "${l.nama_barang}" sudah ditemukan.`, id);
    }
    return res.status(200).json({ success: true, message: 'Syukurlah! Laporan ditandai sudah ditemukan.' });
  } catch (error) {
    console.error('[Laporan Error] Tandai Ditemukan:', error);
    return res.status(500).json({ success: false, message: 'Gagal memperbarui status laporan.' });
  }
};

// 10. KONFIRMASI SERAH TERIMA (penemu & pemilik yang klaimnya diterima, saat status siap_diambil)
exports.konfirmasiSerahTerima = async (req, res) => {
  const { id } = req.params;
  const idUser = req.user.id_user;

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.query(
      'SELECT id_user, nama_barang, status, konfirmasi_penemu, konfirmasi_pemilik FROM laporan WHERE id_laporan = ? FOR UPDATE',
      [id]
    );
    if (rows.length === 0) throw { http: 404, message: 'Laporan tidak ditemukan.' };
    const l = rows[0];
    if (l.status !== 'siap_diambil') throw { http: 400, message: 'Laporan ini tidak sedang menunggu serah terima.' };

    const [klaim] = await conn.query(
      "SELECT id_user FROM klaim WHERE id_laporan = ? AND status_klaim = 'diterima' ORDER BY id_klaim DESC LIMIT 1",
      [id]
    );
    const idPemilik = klaim.length ? klaim[0].id_user : null;

    let kolom;
    let idLawan;
    if (l.id_user === idUser) {
      kolom = 'konfirmasi_penemu';
      idLawan = idPemilik;
    } else if (idPemilik === idUser) {
      kolom = 'konfirmasi_pemilik';
      idLawan = l.id_user;
    } else {
      throw { http: 403, message: 'Hanya penemu dan pemilik yang klaimnya diterima yang dapat mengonfirmasi serah terima.' };
    }
    if (l[kolom]) throw { http: 400, message: 'Anda sudah mengonfirmasi serah terima ini.' };

    await conn.query(`UPDATE laporan SET ${kolom} = 1 WHERE id_laporan = ?`, [id]);
    const selesai = !!(kolom === 'konfirmasi_penemu' ? l.konfirmasi_pemilik : l.konfirmasi_penemu);

    if (selesai) {
      await conn.query("UPDATE laporan SET status = 'dikembalikan' WHERE id_laporan = ?", [id]);
      const pesan = `Serah terima "${l.nama_barang}" telah dikonfirmasi oleh kedua pihak. Barang resmi dikembalikan.`;
      await notify(l.id_user, 'Serah terima selesai', pesan, id, conn);
      if (idPemilik) await notify(idPemilik, 'Serah terima selesai', pesan, id, conn);
      await notifyAdmins('Serah terima selesai', pesan, id, conn);
    } else if (idLawan) {
      await notify(idLawan, 'Menunggu konfirmasi Anda', `${req.user.nama} sudah mengonfirmasi serah terima "${l.nama_barang}". Silakan konfirmasi juga setelah barang diterima/diserahkan.`, id, conn);
    }

    await conn.commit();
    return res.status(200).json({
      success: true,
      selesai,
      message: selesai ? 'Serah terima selesai. Barang resmi dikembalikan.' : 'Konfirmasi tercatat. Menunggu konfirmasi pihak lain.'
    });
  } catch (error) {
    await conn.rollback();
    if (error.http) return res.status(error.http).json({ success: false, message: error.message });
    console.error('[Laporan Error] Konfirmasi Serah Terima:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengonfirmasi serah terima.' });
  } finally {
    conn.release();
  }
};
