const db = require('../config/db');
const { notify } = require('./notify');

// Bobot skor kemiripan (maks. 40 + 45 + 20 + 15 = 120)
const SKOR_KATEGORI = 40;
const SKOR_PER_KATA = 15;
const SKOR_KATA_MAKS = 45;
const SKOR_LOKASI = 20;
const SKOR_WAKTU = 15;
const BATAS_HARI = 7;
const SKOR_MINIMAL = 55;
const STATUS_AKTIF = ['dipublikasikan', 'proses_klaim'];

// Kata umum bahasa Indonesia yang tidak membawa makna pencarian barang
const STOPWORDS = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'ini', 'itu', 'dengan', 'untuk', 'pada', 'dalam', 'atau', 'adalah', 'ada', 'saya', 'aku',
  'kami', 'kita', 'anda', 'dia', 'mereka', 'nya', 'juga', 'sudah', 'telah', 'belum', 'masih', 'akan', 'bisa', 'dapat', 'saat',
  'ketika', 'karena', 'sebuah', 'suatu', 'para', 'oleh', 'sebagai', 'agar', 'supaya', 'jika', 'maka', 'namun', 'tetapi', 'tapi',
  'lagi', 'sangat', 'sekali', 'hanya', 'semua', 'setiap', 'tersebut', 'yaitu', 'yakni', 'seperti', 'antara', 'hingga', 'sampai',
  'sekitar', 'tadi', 'kemarin', 'hari', 'pagi', 'siang', 'sore', 'malam', 'lupa', 'hilang', 'ketinggalan', 'tertinggal',
  'jatuh', 'ditemukan', 'menemukan', 'temuan', 'barang', 'milik', 'punya', 'warna', 'berwarna', 'merk', 'merek', 'tipe',
  'ukuran', 'bagian', 'dekat', 'depan', 'belakang', 'samping', 'lantai', 'ruang', 'ruangan', 'gedung', 'area', 'sana', 'sini',
  'tolong', 'mohon', 'harap', 'segera', 'bila', 'apabila', 'kondisi', 'ada', 'tidak', 'bukan', 'yg', 'dgn', 'utk', 'dr', 'krn',
  'sdh', 'blm', 'tdk', 'jam', 'pukul', 'tanggal', 'bulan', 'tahun', 'kampus', 'unila'
]);

// Pecah teks menjadi himpunan kata kunci (huruf kecil, tanpa tanda baca & stopword, min. 3 huruf)
const ekstrakKataKunci = (...teks) => {
  const set = new Set();
  teks.filter(Boolean).forEach((t) => {
    String(t)
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .forEach((w) => {
        if (w.length >= 3 && !STOPWORDS.has(w)) set.add(w);
      });
  });
  return set;
};

const keWaktuMs = (v) => {
  const t = v instanceof Date ? v.getTime() : new Date(v).getTime();
  return Number.isNaN(t) ? null : t;
};

// Hitung skor kemiripan dua laporan (tanpa menyentuh database)
const hitungSkor = (a, b) => {
  let skor = 0;

  if (a.id_kategori && a.id_kategori === b.id_kategori) skor += SKOR_KATEGORI;

  const kataA = ekstrakKataKunci(a.nama_barang, a.deskripsi);
  const kataB = ekstrakKataKunci(b.nama_barang, b.deskripsi);
  let cocok = 0;
  kataA.forEach((w) => { if (kataB.has(w)) cocok += 1; });
  skor += Math.min(SKOR_KATA_MAKS, cocok * SKOR_PER_KATA);

  if (a.id_lokasi && a.id_lokasi === b.id_lokasi) skor += SKOR_LOKASI;

  const wa = keWaktuMs(a.waktu);
  const wb = keWaktuMs(b.waktu);
  if (wa !== null && wb !== null && Math.abs(wa - wb) <= BATAS_HARI * 24 * 60 * 60 * 1000) skor += SKOR_WAKTU;

  return skor;
};

/**
 * Cari laporan aktif (dipublikasikan / proses_klaim) berjenis berlawanan milik pengguna lain
 * yang skor kemiripannya >= 55. Hasil diurutkan dari skor tertinggi.
 * `conn` boleh koneksi transaksi atau pool (default).
 */
const cariKecocokanLaporan = async (laporanTarget, conn = db) => {
  const jenisLawan = laporanTarget.jenis_laporan === 'Hilang' ? 'Ditemukan' : 'Hilang';
  const [kandidat] = await conn.query(
    `SELECT id_laporan, id_user, id_kategori, id_lokasi, jenis_laporan, nama_barang, deskripsi, waktu
     FROM laporan
     WHERE status IN (?) AND jenis_laporan = ? AND id_user <> ? AND id_laporan <> ?`,
    [STATUS_AKTIF, jenisLawan, laporanTarget.id_user, laporanTarget.id_laporan]
  );

  return kandidat
    .map((k) => ({ ...k, skor: hitungSkor(laporanTarget, k) }))
    .filter((k) => k.skor >= SKOR_MINIMAL)
    .sort((x, y) => y.skor - x.skor || y.id_laporan - x.id_laporan);
};

const MAKS_NOTIF_KECOCOKAN = 3;

// Cari laporan yang kemungkinan cocok dengan laporan `idLaporan`, lalu beri tahu kedua pemilik.
// Gagal di sini TIDAK boleh membatalkan proses pemanggil (error ditelan dan dicatat).
const kirimNotifKecocokan = async (idLaporan, conn = db) => {
  try {
    const [[target]] = await conn.query(
      'SELECT id_laporan, id_user, id_kategori, id_lokasi, jenis_laporan, nama_barang, deskripsi, waktu FROM laporan WHERE id_laporan = ?',
      [idLaporan]
    );
    if (!target) return 0;
    const cocok = (await cariKecocokanLaporan(target, conn)).slice(0, MAKS_NOTIF_KECOCOKAN);
    for (const m of cocok) {
      const persen = Math.min(100, Math.round((m.skor / 120) * 100));
      await notify(target.id_user, 'Kemungkinan barang cocok',
        `Laporan Anda "${target.nama_barang}" mungkin cocok dengan laporan "${m.nama_barang}" (kemiripan ${persen}%). Silakan periksa.`, m.id_laporan, conn);
      await notify(m.id_user, 'Kemungkinan barang cocok',
        `Laporan Anda "${m.nama_barang}" mungkin cocok dengan laporan baru "${target.nama_barang}" (kemiripan ${persen}%). Silakan periksa.`, target.id_laporan, conn);
    }
    return cocok.length;
  } catch (err) {
    console.error('[Matcher Error] Notifikasi kecocokan:', err);
    return 0;
  }
};

module.exports = { kirimNotifKecocokan, cariKecocokanLaporan, hitungSkor, ekstrakKataKunci, SKOR_MINIMAL };
