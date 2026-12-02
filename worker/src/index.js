import { Hono } from 'hono';

const app = new Hono();
const SUPABASE_URL = 'https://uqrvgjfdkaatqsuajqoo.supabase.co';
const TABLES = ['users', 'kategori', 'lokasi', 'laporan', 'verifikasi', 'klaim', 'notifikasi', 'chat', 'laporan_abuse'];
const PUBLIC_STATUSES = ['dipublikasikan', 'proses_klaim'];

function corsHeaders(origin, allowed) {
  if (!origin || !allowed.includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Vary': 'Origin'
  };
}
async function db(env, path, init = {}) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('DB_NOT_CONFIGURED');
  const response = await fetch(SUPABASE_URL + '/rest/v1/' + path, {
    ...init,
    headers: { apikey: key, Accept: 'application/json', ...(init.headers || {}) }
  });
  if (!response.ok) {
    const error = new Error('DB_REQUEST_FAILED');
    error.status = response.status;
    throw error;
  }
  return response;
}
async function read(env, path) {
  return (await db(env, path)).json();
}
async function health(env) {
  const tables = await Promise.all(TABLES.map(async table => {
    try {
      const response = await db(env, table + '?select=*&limit=0');
      return { table, ok: true, status: response.status };
    } catch (error) {
      return { table, ok: false, status: error.status || 0 };
    }
  }));
  const failed = tables.some(table => !table.ok);
  return {
    success: !failed, service: 'findcampus-api', ok: !failed,
    status: failed ? 502 : 200,
    database: failed ? 'schema-check-failed' : 'connected',
    provider: 'supabase-rest', checkedTables: tables.length, tables
  };
}
function limit(value, fallback = 12, max = 50) {
  const parsed = Number.parseInt(value || fallback, 10);
  return Number.isFinite(parsed) ? Math.min(Math.max(parsed, 1), max) : fallback;
}

app.use('*', async (c, next) => {
  const allowed = (c.env.FRONTEND_URLS || '').split(',').map(value => value.trim()).filter(Boolean);
  const origin = c.req.header('Origin');
  if (origin && !allowed.includes(origin) && !['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
    return c.json({ success: false, message: 'Origin tidak diizinkan.' }, 403);
  }
  if (c.req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin, allowed) });
  await next();
  for (const [key, value] of Object.entries(corsHeaders(origin, allowed))) c.header(key, value);
  c.header('Cache-Control', 'no-store');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'no-referrer');
});

app.get('/healthz', c => c.json({
  success: true, service: 'findcampus-api', runtime: 'cloudflare-workers', stage: 'staging'
}));
app.get('/api/healthz', async c => {
  const result = await health(c.env);
  return c.json(result, result.status);
});
app.get('/api/supabase-check', async c => {
  const result = await health(c.env);
  return c.json(result, result.status);
});

app.get('/api/master/kategori', async c => {
  try {
    const data = await read(c.env, 'kategori?select=id_kategori,nama_kategori&order=id_kategori.asc');
    return c.json({ success: true, data });
  } catch {
    return c.json({ success: false, message: 'Gagal mengambil data kategori.' }, 502);
  }
});
app.get('/api/master/lokasi', async c => {
  try {
    const data = await read(c.env, 'lokasi?select=id_lokasi,nama_lokasi&order=nama_lokasi.asc');
    return c.json({ success: true, data });
  } catch {
    return c.json({ success: false, message: 'Gagal mengambil data lokasi.' }, 502);
  }
});
app.get('/api/laporan', async c => {
  try {
    const query = new URLSearchParams({
      select: 'id_laporan,id_user,nama_barang,jenis_laporan,deskripsi,waktu,foto,status,tanggal_laporan,id_kategori,id_lokasi,detail_lokasi',
      status: 'in.(dipublikasikan,proses_klaim)',
      order: 'id_laporan.desc',
      limit: String(limit(c.req.query('limit'), 12, 50)),
      offset: String((limit(c.req.query('page'), 1, 100000) - 1) * limit(c.req.query('limit'), 12, 50))
    });
    const keyword = (c.req.query('keyword') || '').trim().replace(/[(),]/g, ' ');
    if (keyword) query.set('or', '(nama_barang.ilike.*' + keyword + '*,deskripsi.ilike.*' + keyword + '*)');
    const jenis = (c.req.query('jenis') || '').toLowerCase();
    if (jenis === 'hilang') query.set('jenis_laporan', 'eq.Hilang');
    if (jenis === 'temuan') query.set('jenis_laporan', 'eq.Ditemukan');
    const kategori = c.req.query('id_kategori');
    const lokasi = c.req.query('id_lokasi');
    if (kategori && /^\d+$/.test(kategori)) query.set('id_kategori', 'eq.' + kategori);
    if (lokasi && /^\d+$/.test(lokasi)) query.set('id_lokasi', 'eq.' + lokasi);
    const rows = await read(c.env, 'laporan?' + query.toString());
    const data = rows.map(row => ({
      ...row,
      jenis: String(row.jenis_laporan || '').toLowerCase() === 'hilang' ? 'hilang' : 'temuan'
    }));
    return c.json({ success: true, data });
  } catch {
    return c.json({ success: false, message: 'Gagal mengambil daftar laporan.' }, 502);
  }
});
app.get('/api/statistik', async c => {
  try {
    const requests = [
      'laporan?select=id_laporan&status=in.(dipublikasikan,proses_klaim)',
      'laporan?select=id_laporan&status=eq.dikembalikan',
      'users?select=id_user&role=neq.admin&status_akun=eq.aktif',
      'laporan?select=id_laporan&jenis_laporan=eq.Hilang&status=in.(dipublikasikan,proses_klaim)',
      'laporan?select=id_laporan&jenis_laporan=eq.Ditemukan&status=in.(dipublikasikan,proses_klaim)'
    ];
    const responses = await Promise.all(requests.map(path => db(c.env, path, {
      method: 'HEAD', headers: { Prefer: 'count=exact', Range: '0-0' }
    })));
    const count = response => {
      const match = (response.headers.get('content-range') || '').match(/\/(\d+)$/);
      return match ? Number(match[1]) : 0;
    };
    return c.json({ success: true, data: {
      aktif: count(responses[0]), dikembalikan: count(responses[1]),
      pengguna: count(responses[2]), hilang: count(responses[3]), temuan: count(responses[4])
    }});
  } catch {
    return c.json({ success: false, message: 'Gagal mengambil statistik.' }, 502);
  }
});

app.notFound(c => c.json({ success: false, message: 'Endpoint API belum tersedia di Workers.' }, 404));
app.onError(() => new Response(JSON.stringify({
  success: false, message: 'Terjadi kesalahan pada server.'
}), { status: 500, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } }));

export default app;
