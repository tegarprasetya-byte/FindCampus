import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './index.js';

const env = { SUPABASE_SERVICE_ROLE_KEY: 'test-only-secret', FRONTEND_URLS: 'https://findcampus.pages.dev' };

test('health endpoint reports Worker staging liveness', async () => {
  const response = await worker.fetch(new Request('https://worker.test/healthz'), env);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).runtime, 'cloudflare-workers');
});

test('rejects untrusted origins for state-changing requests', async () => {
  const request = new Request('https://worker.test/api/laporan', {
    method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' }, body: '{}'
  });
  const response = await worker.fetch(request, env);
  assert.equal(response.status, 403);
});

test('category endpoint reads only public category fields from Supabase REST', async () => {
  const originalFetch = globalThis.fetch;
  let requested = '';
  globalThis.fetch = async (url, init) => {
    requested = String(url);
    assert.equal(new Headers(init.headers).get('apikey'), 'test-only-secret');
    return new Response(JSON.stringify([{ id_kategori: 1, nama_kategori: 'Elektronik' }]), { status: 200 });
  };
  try {
    const response = await worker.fetch(new Request('https://worker.test/api/master/kategori'), env);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.data[0].nama_kategori, 'Elektronik');
    assert.match(requested, /kategori\?select=id_kategori,nama_kategori/);
  } finally { globalThis.fetch = originalFetch; }
});

test('public report endpoint restricts results to published statuses', async () => {
  const originalFetch = globalThis.fetch;
  let requested = '';
  globalThis.fetch = async url => {
    requested = String(url);
    return new Response(JSON.stringify([]), { status: 200 });
  };
  try {
    const response = await worker.fetch(new Request('https://worker.test/api/laporan?jenis=hilang&page=2'), env);
    assert.equal(response.status, 200);
    assert.match(requested, /status=in.%28dipublikasikan%2Cproses_klaim%29/);
    assert.match(requested, /jenis_laporan=eq\.Hilang/);
    assert.match(requested, /offset=12/);
  } finally { globalThis.fetch = originalFetch; }
});
