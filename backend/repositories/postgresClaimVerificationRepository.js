// Transactional PostgreSQL claim verification. Notification inserts share the same transaction.
const { withTransaction } = require('../config/pgTransaction');

async function verifyClaim(pool, { claimId, adminId, decision, rejectionReason }) {
  if (!['diterima', 'ditolak'].includes(decision)) return { error: 'INVALID_DECISION' };
  if (decision === 'ditolak' && !String(rejectionReason || '').trim()) return { error: 'REJECTION_REASON_REQUIRED' };

  return withTransaction(pool, async (client) => {
    // Always lock the report first, then its claim. Claim creation and every
    // verification for this report use the same lock order, preventing a
    // cross-claim deadlock when two admins review different claims at once.
    const reportResult = await client.query(`
      SELECT id_laporan, nama_barang, id_user AS id_pelapor, status AS status_laporan
      FROM public.laporan
      WHERE id_laporan = (SELECT id_laporan FROM public.klaim WHERE id_klaim = $1)
      FOR UPDATE
    `, [claimId]);
    const report = reportResult.rows[0];
    if (!report) return { error: 'NOT_FOUND' };

    const claimResult = await client.query(`
      SELECT id_klaim, id_laporan, id_user, status_klaim
      FROM public.klaim
      WHERE id_klaim = $1 AND id_laporan = $2
      FOR UPDATE
    `, [claimId, report.id_laporan]);
    const claimRow = claimResult.rows[0];
    if (!claimRow) return { error: 'NOT_FOUND' };
    const claim = { ...claimRow, ...report };
    if (claim.status_klaim !== 'menunggu') return { error: 'ALREADY_REVIEWED' };
    if (!['dipublikasikan', 'proses_klaim'].includes(claim.status_laporan)) return { error: 'REPORT_NOT_ACTIVE' };

    await client.query(
      'UPDATE public.klaim SET status_klaim = $1, alasan_penolakan = $2, id_admin = $3, verified_at = CURRENT_TIMESTAMP WHERE id_klaim = $4',
      [decision, decision === 'ditolak' ? rejectionReason.trim() : null, adminId, claimId]
    );

    const notify = async (userId, title, message) => {
      await client.query(
        'INSERT INTO public.notifikasi (id_user, judul, pesan, id_laporan) VALUES ($1, $2, $3, $4)',
        [userId, title, message, claim.id_laporan]
      );
    };
    const admins = await client.query(
      "SELECT id_user FROM public.users WHERE role = 'admin' AND status_akun = 'aktif'"
    );

    if (decision === 'diterima') {
      await client.query(
        "UPDATE public.laporan SET status = 'siap_diambil', konfirmasi_penemu = FALSE, konfirmasi_pemilik = FALSE WHERE id_laporan = $1",
        [claim.id_laporan]
      );
      const otherPending = await client.query(
        "SELECT id_klaim, id_user FROM public.klaim WHERE id_laporan = $1 AND id_klaim <> $2 AND status_klaim = 'menunggu' FOR UPDATE",
        [claim.id_laporan, claimId]
      );
      for (const other of otherPending.rows) {
        await client.query(
          "UPDATE public.klaim SET status_klaim = 'ditolak', alasan_penolakan = $1, id_admin = $2, verified_at = CURRENT_TIMESTAMP WHERE id_klaim = $3",
          ['Barang sudah diserahkan kepada pemilik yang terverifikasi.', adminId, other.id_klaim]
        );
        await notify(other.id_user, 'Klaim ditolak', `Klaim Anda atas "${claim.nama_barang}" ditolak karena barang sudah diserahkan kepada pemilik lain.`);
      }
      await notify(claim.id_user, 'Klaim diterima', `Klaim Anda atas "${claim.nama_barang}" diterima. Hubungi pelapor untuk mengambil barang, lalu konfirmasi serah terima.`);
      await notify(claim.id_pelapor, 'Barang siap diambil', `Klaim atas "${claim.nama_barang}" telah diverifikasi. Serahkan barang kepada pemiliknya, lalu konfirmasi serah terima.`);
    } else {
      const remaining = await client.query(
        "SELECT COUNT(*)::integer AS jumlah FROM public.klaim WHERE id_laporan = $1 AND status_klaim = 'menunggu'",
        [claim.id_laporan]
      );
      if (Number(remaining.rows[0]?.jumlah || 0) === 0) {
        await client.query(
          "UPDATE public.laporan SET status = 'dipublikasikan' WHERE id_laporan = $1 AND status = 'proses_klaim'",
          [claim.id_laporan]
        );
      }
      await notify(claim.id_user, 'Klaim ditolak', `Klaim Anda atas "${claim.nama_barang}" ditolak. Alasan: ${rejectionReason.trim()}`);
    }

    for (const admin of admins.rows) {
      await notify(admin.id_user, 'Aktivitas verifikasi klaim', `Klaim #${claimId} telah ${decision}.`);
    }
    return { success: true, decision, claimId: Number(claimId), reportId: claim.id_laporan };
  });
}

module.exports = { verifyClaim };
