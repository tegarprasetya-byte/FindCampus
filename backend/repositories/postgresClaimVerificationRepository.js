// Transactional PostgreSQL claim verification. Notification inserts share the same transaction.
const { withTransaction } = require('../config/pgTransaction');

async function verifyClaim(pool, { claimId, adminId, decision, rejectionReason }) {
  if (!['diterima', 'ditolak'].includes(decision)) return { error: 'INVALID_DECISION' };
  if (decision === 'ditolak' && !String(rejectionReason || '').trim()) return { error: 'REJECTION_REASON_REQUIRED' };

  return withTransaction(pool, async (client) => {
    const locked = await client.query(`
      SELECT k.id_klaim, k.id_laporan, k.id_user, k.status_klaim,
             l.nama_barang, l.id_user AS id_pelapor, l.status AS status_laporan
      FROM public.klaim k
      JOIN public.laporan l ON l.id_laporan = k.id_laporan
      WHERE k.id_klaim = $1
      FOR UPDATE OF k, l
    `, [claimId]);
    const claim = locked.rows[0];
    if (!claim) return { error: 'NOT_FOUND' };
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
