// PostgreSQL claim data access. Kept separate from active MySQL claim controller.
const { withTransaction } = require('../config/pgTransaction');

async function createClaim(pool, { reportId, userId, evidence, evidenceFiles }) {
  return withTransaction(pool, async (client) => {
    const reportResult = await client.query(
      'SELECT id_user, nama_barang, jenis_laporan, status FROM public.laporan WHERE id_laporan = $1 FOR UPDATE',
      [reportId]
    );
    const report = reportResult.rows[0];
    if (!report) return { error: 'NOT_FOUND' };
    if (report.jenis_laporan !== 'Ditemukan') return { error: 'NOT_FOUND_CLAIMABLE_TYPE' };
    if (!['dipublikasikan', 'proses_klaim'].includes(report.status)) return { error: 'NOT_ACCEPTING_CLAIMS' };
    if (Number(report.id_user) === Number(userId)) return { error: 'OWN_REPORT' };

    const duplicate = await client.query(
      "SELECT id_klaim FROM public.klaim WHERE id_laporan = $1 AND id_user = $2 AND status_klaim = 'menunggu' LIMIT 1",
      [reportId, userId]
    );
    if (duplicate.rows.length) return { error: 'DUPLICATE_PENDING' };

    const inserted = await client.query(
      "INSERT INTO public.klaim (id_laporan, id_user, bukti_kepemilikan, foto_bukti, status_klaim) VALUES ($1, $2, $3, $4, 'menunggu') RETURNING id_klaim, id_laporan, id_user, status_klaim",
      [reportId, userId, evidence.trim(), evidenceFiles?.length ? evidenceFiles.join(',') : null]
    );
    await client.query("UPDATE public.laporan SET status = 'proses_klaim' WHERE id_laporan = $1", [reportId]);

    const claimant = await client.query('SELECT nama FROM public.users WHERE id_user = $1', [userId]);
    const claimantName = claimant.rows[0]?.nama || 'Seorang pengguna';
    await client.query(
      'INSERT INTO public.notifikasi (id_user, judul, pesan, id_laporan) VALUES ($1, $2, $3, $4)',
      [report.id_user, 'Ada klaim untuk barang Anda', `Seseorang mengajukan klaim atas "${report.nama_barang}". Admin akan memverifikasinya.`, reportId]
    );
    const admins = await client.query("SELECT id_user FROM public.users WHERE role = 'admin' AND status_akun = 'aktif'");
    for (const admin of admins.rows) {
      await client.query(
        'INSERT INTO public.notifikasi (id_user, judul, pesan, id_laporan) VALUES ($1, $2, $3, $4)',
        [admin.id_user, 'Klaim baru menunggu verifikasi', `${claimantName} mengklaim "${report.nama_barang}".`, reportId]
      );
    }
    return { claim: inserted.rows[0], report };
  });
}

async function listAdminClaims(pool, lateAfterMinutes) {
  if (!Number.isInteger(lateAfterMinutes) || lateAfterMinutes < 1) {
    throw new RangeError('Batas keterlambatan klaim tidak valid.');
  }
  const result = await pool.query(`
    SELECT k.id_klaim, k.id_laporan, k.bukti_kepemilikan, k.foto_bukti,
           k.status_klaim, k.alasan_penolakan, k.tanggal_klaim,
           l.nama_barang, pel.nama AS nama_pelapor, u.nama AS nama_pengaju,
           u.email AS email_pengaju,
           FLOOR(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - k.tanggal_klaim)) / 60)::integer AS menunggu_menit
    FROM public.klaim k
    JOIN public.laporan l ON k.id_laporan = l.id_laporan
    JOIN public.users pel ON l.id_user = pel.id_user
    JOIN public.users u ON k.id_user = u.id_user
    ORDER BY (k.status_klaim = 'menunggu') DESC, k.id_klaim DESC
  `);
  return result.rows.map((row) => {
    const { menunggu_menit, ...rest } = row;
    const pending = row.status_klaim === 'menunggu';
    return {
      ...rest,
      foto_bukti: row.foto_bukti ? row.foto_bukti.split(',').filter(Boolean) : [],
      ...(pending ? { menunggu_menit, terlambat: menunggu_menit >= lateAfterMinutes } : {})
    };
  });
}

async function findClaimForVerification(client, claimId) {
  const result = await client.query(`
    SELECT k.id_klaim, k.id_laporan, k.id_user, k.status_klaim,
           l.nama_barang, l.id_user AS id_pelapor
    FROM public.klaim k
    JOIN public.laporan l ON k.id_laporan = l.id_laporan
    WHERE k.id_klaim = $1
    FOR UPDATE OF k
  `, [claimId]);
  return result.rows[0] || null;
}

module.exports = { createClaim, listAdminClaims, findClaimForVerification };
