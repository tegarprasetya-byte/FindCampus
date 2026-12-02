const { withTransaction } = require('../config/pgTransaction');

const DAILY_LIMIT = 10;
const PUBLIC_STATUSES = ['dipublikasikan', 'proses_klaim'];

async function createReport(pool, input) {
  return withTransaction(pool, async (client) => {
    const owner = await client.query('SELECT id_user FROM public.users WHERE id_user = $1 FOR UPDATE', [input.userId]);
    if (!owner.rowCount) return { error: 'user_not_found' };
    const count = await client.query(
      "SELECT COUNT(*)::int AS total FROM public.laporan WHERE id_user = $1 AND tanggal_laporan >= NOW() - INTERVAL '24 hours'",
      [input.userId]
    );
    if (count.rows[0].total >= DAILY_LIMIT) return { error: 'daily_limit' };

    const isLost = input.type === 'Hilang';
    const status = isLost ? 'dipublikasikan' : 'menunggu_verifikasi';
    const inserted = await client.query(
      `INSERT INTO public.laporan
       (id_user,id_kategori,id_lokasi,jenis_laporan,nama_barang,detail_lokasi,deskripsi,foto,waktu,status,tanggal_publikasi)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,CASE WHEN $10 = 'dipublikasikan' THEN NOW() ELSE NULL END)
       RETURNING id_laporan`,
      [input.userId,input.categoryId,input.locationId,input.type,input.name,input.detailLocation || null,input.description,input.photos || null,input.occurredAt,status]
    );
    const reportId = inserted.rows[0].id_laporan;
    if (isLost) {
      await client.query(
        "INSERT INTO public.verifikasi (id_laporan,id_admin,status_verifikasi,catatan) VALUES ($1,NULL,'disetujui','Tayang otomatis (laporan hilang)')",
        [reportId]
      );
    }
    return { reportId, status };
  });
}

async function updateReport(pool, input) {
  return withTransaction(pool, async (client) => {
    const current = await client.query('SELECT id_user,status FROM public.laporan WHERE id_laporan = $1 FOR UPDATE', [input.reportId]);
    if (!current.rowCount) return { error: 'not_found' };
    if (Number(current.rows[0].id_user) !== Number(input.userId)) return { error: 'forbidden' };
    if (!['menunggu_verifikasi','ditolak'].includes(current.rows[0].status)) return { error: 'not_editable' };

    const allowed = {
      name: ['nama_barang', input.name],
      categoryId: ['id_kategori', input.categoryId],
      locationId: ['id_lokasi', input.locationId],
      detailLocation: ['detail_lokasi', input.detailLocation],
      description: ['deskripsi', input.description],
      occurredAt: ['waktu', input.occurredAt]
    };
    const sets = [], values = [];
    for (const [key, [column, value]] of Object.entries(allowed)) {
      if (value !== undefined && value !== '') {
        values.push(value);
        sets.push(`${column} = $${values.length}`);
      }
    }
    if (!sets.length) return { error: 'empty' };
    values.push(input.reportId);
    sets.push("status = 'menunggu_verifikasi'", 'alasan_tolak = NULL');
    await client.query(`UPDATE public.laporan SET ${sets.join(', ')} WHERE id_laporan = $${values.length}`, values);
    return { updated: true };
  });
}

async function cancelReport(pool, reportId, userId) {
  return withTransaction(pool, async (client) => {
    const current = await client.query('SELECT id_user,status,foto FROM public.laporan WHERE id_laporan = $1 FOR UPDATE', [reportId]);
    if (!current.rowCount) return { error: 'not_found' };
    const row = current.rows[0];
    if (Number(row.id_user) !== Number(userId)) return { error: 'forbidden' };
    if (!['menunggu_verifikasi','ditolak'].includes(row.status)) return { error: 'not_cancellable' };
    await client.query('DELETE FROM public.laporan WHERE id_laporan = $1', [reportId]);
    return { cancelled: true, photos: row.foto };
  });
}

async function markLostReportFound(pool, reportId, userId) {
  return withTransaction(pool, async (client) => {
    const current = await client.query('SELECT id_user,nama_barang,jenis_laporan,status FROM public.laporan WHERE id_laporan = $1 FOR UPDATE', [reportId]);
    if (!current.rowCount) return { error: 'not_found' };
    const row = current.rows[0];
    if (Number(row.id_user) !== Number(userId)) return { error: 'forbidden' };
    if (row.jenis_laporan !== 'Hilang') return { error: 'wrong_type' };
    if (row.status !== 'dipublikasikan') return { error: 'inactive' };
    await client.query("UPDATE public.laporan SET status = 'dikembalikan' WHERE id_laporan = $1", [reportId]);

    const admins = await client.query("SELECT id_user FROM public.users WHERE role = 'admin' AND status_akun = 'aktif'");
    const chatters = await client.query(
      'SELECT DISTINCT CASE WHEN id_pengirim = $1 THEN id_penerima ELSE id_pengirim END AS id_user FROM public.chat WHERE id_laporan = $2 AND (id_pengirim = $1 OR id_penerima = $1)',
      [userId, reportId]
    );
    const recipients = new Map();
    for (const admin of admins.rows) recipients.set(Number(admin.id_user), ['Barang hilang ditemukan', `Pemilik menandai "${row.nama_barang}" sudah ditemukan.`]);
    for (const chatter of chatters.rows) {
      if (Number(chatter.id_user) !== Number(userId)) recipients.set(Number(chatter.id_user), ['Terima kasih sudah membantu', `Pemilik menandai "${row.nama_barang}" sudah ditemukan.`]);
    }
    for (const [recipientId, [title, message]] of recipients) {
      await client.query('INSERT INTO public.notifikasi (id_user,judul,pesan,id_laporan) VALUES ($1,$2,$3,$4)', [recipientId,title,message,reportId]);
    }
    return { found: true };
  });
}

module.exports = { DAILY_LIMIT, createReport, updateReport, cancelReport, markLostReportFound };
