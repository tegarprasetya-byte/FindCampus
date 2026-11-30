const db = require('../config/db');
const { notifyAdmins } = require('./notify');

// Batas waktu tunggu (menit) sebelum sebuah antrean dianggap "terlambat"
const BATAS_MENIT = { akun: 30, laporan: 24 * 60, klaim: 24 * 60 };
// Pengingat yang sama tidak dikirim ulang sebelum jeda ini (jam)
const ULANG_JAM = 6;

const ANTREAN = {
  akun: {
    tabel: 'user',
    waktu: 'COALESCE(menunggu_sejak, created_at)',
    syarat: "role <> 'admin' AND status_verifikasi = 'menunggu' AND email_terverifikasi = 1 AND status_akun = 'aktif'",
    pesan: (n) => `${n} akun baru menunggu verifikasi lebih dari 30 menit.`
  },
  laporan: {
    tabel: 'laporan',
    waktu: 'tanggal_laporan',
    syarat: "status = 'menunggu_verifikasi'",
    pesan: (n) => `${n} laporan menunggu verifikasi lebih dari 24 jam.`
  },
  klaim: {
    tabel: 'klaim',
    waktu: 'tanggal_klaim',
    syarat: "status_klaim = 'menunggu'",
    pesan: (n) => `${n} klaim menunggu verifikasi lebih dari 24 jam.`
  }
};

// Jumlah item yang sudah melewati batas, per jenis antrean (untuk dashboard admin)
const hitungTerlambat = async (conn = db) => {
  const hasil = {};
  for (const [jenis, a] of Object.entries(ANTREAN)) {
    const [[r]] = await conn.query(
      `SELECT COUNT(*) AS n FROM \`${a.tabel}\` WHERE ${a.syarat} AND ${a.waktu} <= (NOW() - INTERVAL ? MINUTE)`,
      [BATAS_MENIT[jenis]]
    );
    hasil[jenis] = Number(r.n);
  }
  return hasil;
};

// Kirim pengingat ringkas ke semua admin untuk antrean yang terlambat.
// UPDATE bersifat atomik: hanya baris yang benar-benar "diambil" yang dihitung, jadi tidak ada pengingat ganda.
const kirimPengingatAntrean = async (conn = db) => {
  const terkirim = {};
  for (const [jenis, a] of Object.entries(ANTREAN)) {
    const [r] = await conn.query(
      `UPDATE \`${a.tabel}\` SET pengingat_dikirim = NOW()
       WHERE ${a.syarat} AND ${a.waktu} <= (NOW() - INTERVAL ? MINUTE)
         AND (pengingat_dikirim IS NULL OR pengingat_dikirim <= (NOW() - INTERVAL ? HOUR))`,
      [BATAS_MENIT[jenis], ULANG_JAM]
    );
    terkirim[jenis] = r.affectedRows;
    if (r.affectedRows > 0) {
      await notifyAdmins('Antrean verifikasi terlambat', a.pesan(r.affectedRows), null, conn);
    }
  }
  return terkirim;
};

module.exports = { BATAS_MENIT, ULANG_JAM, hitungTerlambat, kirimPengingatAntrean };
