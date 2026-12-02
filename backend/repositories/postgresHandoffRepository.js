// PostgreSQL handoff confirmation repository. Kept separate from active MySQL controller.
const { withTransaction } = require('../config/pgTransaction');

async function confirmHandoff(pool, { reportId, userId, actorName }) {
  return withTransaction(pool, async (client) => {
    const locked = await client.query(
      'SELECT id_user, nama_barang, status, konfirmasi_penemu, konfirmasi_pemilik FROM public.laporan WHERE id_laporan = $1 FOR UPDATE',
      [reportId]
    );
    const report = locked.rows[0];
    if (!report) return { error: 'NOT_FOUND' };
    if (report.status !== 'siap_diambil') return { error: 'NOT_READY_FOR_HANDOFF' };

    const accepted = await client.query(
      "SELECT id_user FROM public.klaim WHERE id_laporan = $1 AND status_klaim = 'diterima' ORDER BY id_klaim DESC LIMIT 1",
      [reportId]
    );
    const ownerId = accepted.rows[0]?.id_user ?? null;
    let confirmationColumn;
    let otherPartyId;
    if (Number(report.id_user) === Number(userId)) {
      confirmationColumn = 'konfirmasi_penemu';
      otherPartyId = ownerId;
    } else if (ownerId !== null && Number(ownerId) === Number(userId)) {
      confirmationColumn = 'konfirmasi_pemilik';
      otherPartyId = report.id_user;
    } else {
      return { error: 'FORBIDDEN' };
    }

    if (report[confirmationColumn]) return { error: 'ALREADY_CONFIRMED' };
    await client.query(
      `UPDATE public.laporan SET ${confirmationColumn} = TRUE WHERE id_laporan = $1`,
      [reportId]
    );
    const counterpartConfirmed = confirmationColumn === 'konfirmasi_penemu'
      ? Boolean(report.konfirmasi_pemilik)
      : Boolean(report.konfirmasi_penemu);

    const notify = async (targetId, title, message) => {
      await client.query(
        'INSERT INTO public.notifikasi (id_user, judul, pesan, id_laporan) VALUES ($1, $2, $3, $4)',
        [targetId, title, message, reportId]
      );
    };

    if (counterpartConfirmed) {
      await client.query(
        "UPDATE public.laporan SET status = 'dikembalikan' WHERE id_laporan = $1",
        [reportId]
      );
      const message = `Serah terima "${report.nama_barang}" telah dikonfirmasi oleh kedua pihak. Barang resmi dikembalikan.`;
      await notify(report.id_user, 'Serah terima selesai', message);
      if (ownerId !== null) await notify(ownerId, 'Serah terima selesai', message);
      const admins = await client.query(
        "SELECT id_user FROM public.users WHERE role = 'admin' AND status_akun = 'aktif'"
      );
      for (const admin of admins.rows) await notify(admin.id_user, 'Serah terima selesai', message);
      return { success: true, selesai: true, reportId: Number(reportId) };
    }

    if (otherPartyId !== null) {
      await notify(
        otherPartyId,
        'Menunggu konfirmasi Anda',
        `${actorName || 'Pengguna'} sudah mengonfirmasi serah terima "${report.nama_barang}". Silakan konfirmasi juga setelah barang diterima/diserahkan.`
      );
    }
    return { success: true, selesai: false, reportId: Number(reportId) };
  });
}

module.exports = { confirmHandoff };
