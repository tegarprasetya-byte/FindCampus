const test = require('node:test');
const assert = require('node:assert/strict');
const { createPostgresReportReadController } = require('../backend/controllers/postgresReportReadController');

function res() {
  return { code: 200, body: null, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
}
function poolWith(handler) { return { query: handler }; }

test('rejects invalid detail id', async () => {
  const controller = createPostgresReportReadController(poolWith(async () => ({ rows: [] })));
  const response = res();
  await controller.getLaporanDetail({ params: { id: 'x' }, user: { id_user: 1 } }, response);
  assert.equal(response.code, 400);
});

test('hides private report from unrelated user', async () => {
  const controller = createPostgresReportReadController(poolWith(async (sql) => {
    if (sql.includes('FROM public.laporan l')) return { rows: [{
      id_laporan: 9, id_user: 2, nama_barang: 'Kartu', jenis: 'ditemukan',
      status: 'menunggu_verifikasi', foto: null
    }] };
    if (sql.includes('FROM public.klaim')) return { rows: [] };
    return { rows: [] };
  }));
  const response = res();
  await controller.getLaporanDetail({ params: { id: '9' }, user: { id_user: 7, role: 'user' } }, response);
  assert.equal(response.code, 404);
});

test('allows report owner to view private report and formats photos', async () => {
  const controller = createPostgresReportReadController(poolWith(async (sql) => {
    if (sql.includes('FROM public.laporan l')) return { rows: [{
      id_laporan: 9, id_user: 2, nama_barang: 'Kartu', jenis: 'Ditemukan',
      status: 'menunggu_verifikasi', foto: 'a.jpg,b.png',
      konfirmasi_penemu: false, konfirmasi_pemilik: false
    }] };
    if (sql.includes('FROM public.klaim')) return { rows: [] };
    if (sql.includes('COUNT(*)')) return { rows: [{ jumlah: '0' }] };
    return { rows: [] };
  }));
  const response = res();
  await controller.getLaporanDetail({ params: { id: '9' }, user: { id_user: 2, role: 'user' } }, response);
  assert.equal(response.code, 200);
  assert.equal(response.body.data.foto_utama, 'a.jpg');
  assert.equal(response.body.data.fotos.length, 2);
  assert.equal(response.body.data.is_owner, true);
});

test('returns own report history', async () => {
  const controller = createPostgresReportReadController(poolWith(async () => ({ rows: [{
    id_laporan: 3, nama_barang: 'Dompet', jenis: 'Hilang', foto: null
  }] })));
  const response = res();
  await controller.getRiwayatSaya({ user: { id_user: 5 } }, response);
  assert.equal(response.code, 200);
  assert.equal(response.body.data[0].jenis, 'hilang');
});

test('returns statistics with repository response', async () => {
  const controller = createPostgresReportReadController(poolWith(async () => ({ rows: [{
    aktif: 3, dikembalikan: 2, pengguna: 5, hilang: 1, temuan: 2
  }] })));
  const response = res();
  await controller.getStatistik({}, response);
  assert.equal(response.code, 200);
  assert.equal(response.body.data.aktif, 3);
});

test('requires report id for similar report suggestions', async () => {
  const controller = createPostgresReportReadController(poolWith(async () => ({ rows: [] })));
  const response = res();
  await controller.getSaranMirip({ query: {} }, response);
  assert.equal(response.code, 400);
});

test('hides similar-report suggestions for a private report from unrelated users', async () => {
  let candidateQueryCalled = false;
  const controller = createPostgresReportReadController(poolWith(async (sql) => {
    if (sql.includes('SELECT id_laporan, id_user, id_kategori')) {
      return { rows: [{ id_laporan: 9, id_user: 2, status: 'menunggu_verifikasi', jenis_laporan: 'Hilang' }] };
    }
    candidateQueryCalled = true;
    return { rows: [] };
  }));
  const response = res();
  await controller.getSaranMirip({ query: { id_laporan: '9' }, user: { id_user: 7, tipe: 'mahasiswa' } }, response);
  assert.equal(response.code, 404);
  assert.equal(candidateQueryCalled, false);
});

test('public report JSON contains the fields consumed by the frontend cards', async () => {
  const controller = createPostgresReportReadController(poolWith(async () => ({ rows: [{
    id_laporan: 12, id_user: 4, nama_barang: 'Tas', jenis: 'Ditemukan',
    status: 'dipublikasikan', waktu_kejadian: '2026-12-01T10:00:00.000Z',
    foto: 'reports/4/tas.jpg', nama_lokasi: 'Gedung A', nama_kategori: 'Tas-Dompet'
  }] })), { storage: { publicUrl: ({ key }) => 'https://storage.test/' + key } });
  const response = res();
  await controller.getLaporanPublik({ query: { page: '1', limit: '12' } }, response);
  assert.equal(response.code, 200);
  const item = response.body.data[0];
  for (const key of ['id_laporan', 'nama_barang', 'jenis', 'status', 'waktu_kejadian', 'foto_utama', 'nama_lokasi']) {
    assert.ok(Object.hasOwn(item, key), 'missing frontend field: ' + key);
  }
  assert.equal(item.jenis, 'ditemukan');
  assert.equal(item.foto_utama, 'https://storage.test/reports/4/tas.jpg');
});

test('report detail JSON contains gallery, ownership, and claim fields used by detail page', async () => {
  const controller = createPostgresReportReadController(poolWith(async (sql) => {
    if (sql.includes('FROM public.laporan l')) return { rows: [{
      id_laporan: 13, id_user: 4, nama_barang: 'Dompet', jenis: 'Ditemukan',
      status: 'proses_klaim', foto: 'reports/4/a.jpg,reports/4/b.jpg',
      waktu_kejadian: '2026-12-01T10:00:00.000Z', tanggal_laporan: '2026-12-01',
      nama_pelapor: 'Pelapor', peran_pelapor: 'mahasiswa',
      konfirmasi_penemu: false, konfirmasi_pemilik: false
    }] };
    if (sql.includes('COUNT(*)')) return { rows: [{ jumlah: '1' }] };
    if (sql.includes('FROM public.klaim')) return { rows: [{ status_klaim: 'menunggu' }] };
    return { rows: [] };
  }));
  const response = res();
  await controller.getLaporanDetail({ params: { id: '13' }, user: { id_user: 4, tipe: 'mahasiswa' } }, response);
  assert.equal(response.code, 200);
  const item = response.body.data;
  for (const key of ['fotos', 'foto_utama', 'is_owner', 'klaim_saya', 'jumlah_klaim', 'peran_serah_terima', 'nama_pelapor', 'peran_pelapor']) {
    assert.ok(Object.hasOwn(item, key), 'missing frontend field: ' + key);
  }
  assert.equal(item.fotos.length, 2);
  assert.equal(item.is_owner, true);
  assert.equal(item.klaim_saya, 'menunggu');
  assert.equal(item.jumlah_klaim, 1);
});


test('hides a private report from a user whose claim was rejected', async () => {
  const controller = createPostgresReportReadController(poolWith(async (sql) => {
    if (sql.includes('FROM public.laporan l')) return { rows: [{
      id_laporan: 10, id_user: 2, nama_barang: 'Kartu', jenis: 'ditemukan',
      status: 'ditolak', foto: null
    }] };
    if (sql.includes('FROM public.klaim')) return { rows: [{ status_klaim: 'ditolak' }] };
    return { rows: [] };
  }));
  const response = res();
  await controller.getLaporanDetail({ params: { id: '10' }, user: { id_user: 7, role: 'mahasiswa' } }, response);
  assert.equal(response.code, 404);
});

test('allows a pending claimant to view the report while the report is private', async () => {
  const controller = createPostgresReportReadController(poolWith(async (sql) => {
    if (sql.includes('FROM public.laporan l')) return { rows: [{
      id_laporan: 11, id_user: 2, nama_barang: 'Kartu', jenis: 'ditemukan',
      status: 'ditolak', foto: null
    }] };
    if (sql.includes('FROM public.klaim')) return { rows: [{ status_klaim: 'menunggu' }] };
    if (sql.includes('COUNT(*)')) return { rows: [{ jumlah: '1' }] };
    return { rows: [] };
  }));
  const response = res();
  await controller.getLaporanDetail({ params: { id: '11' }, user: { id_user: 7, role: 'mahasiswa' } }, response);
  assert.equal(response.code, 200);
  assert.equal(response.body.data.klaim_saya, 'menunggu');
});
