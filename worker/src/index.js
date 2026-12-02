import { Hono } from 'hono';
import { Pool } from 'pg';

const app = new Hono();

const corsHeaders = (origin, allowed) => {
  if (!origin || !allowed.includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Vary': 'Origin'
  };
};

app.use('*', async (c, next) => {
  const allowed = (c.env.FRONTEND_URLS || '')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean);
  const origin = c.req.header('Origin');
  if (origin && !allowed.includes(origin) && c.req.method !== 'GET' && c.req.method !== 'HEAD' && c.req.method !== 'OPTIONS') {
    return c.json({ success: false, message: 'Origin tidak diizinkan.' }, 403);
  }
  if (c.req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(origin, allowed) });
  }
  await next();
  for (const [key, value] of Object.entries(corsHeaders(origin, allowed))) c.header(key, value);
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'no-referrer');
});

app.get('/healthz', c => c.json({
  success: true,
  service: 'findcampus-api',
  runtime: 'cloudflare-workers',
  database: 'not-checked'
}));

app.get('/api/healthz', async c => {
  if (!c.env.HYPERDRIVE?.connectionString) {
    return c.json({ success: false, service: 'findcampus-api', database: 'not-configured' }, 503);
  }
  let pool;
  try {
    pool = new Pool({
      connectionString: c.env.HYPERDRIVE.connectionString,
      max: 2,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 5000,
      allowExitOnIdle: true
    });
    await pool.query('SELECT 1');
    return c.json({ success: true, service: 'findcampus-api', database: 'postgresql' });
  } catch {
    return c.json({ success: false, service: 'findcampus-api', database: 'unavailable' }, 503);
  } finally {
    if (pool) await pool.end().catch(() => {});
  }
});

app.notFound(c => c.json({ success: false, message: 'Endpoint API tidak ditemukan.' }, 404));

app.onError((error, c) => {
  return c.json({ success: false, message: 'Terjadi kesalahan pada server.' }, 500);
});

export default app;
