import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './index.js';
import bcrypt from './bcrypt.js';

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
    const response = await worker.fetch(new Request('https://worker.test/api/laporan/publik?jenis=hilang&page=2'), env);
    assert.equal(response.status, 200);
    assert.match(requested, /status=in.%28dipublikasikan%2Cproses_klaim%29/);
    assert.match(requested, /jenis_laporan=eq\.Hilang/);
    assert.match(requested, /offset=12/);
  } finally { globalThis.fetch = originalFetch; }
});

test('login verifies bcrypt password and returns HS256 bearer token', async () => {
  const originalFetch = globalThis.fetch;
  const hash = await bcrypt.hash('worker-test-password', 4);
  globalThis.fetch = async (url, init) => {
    assert.match(String(url), /users\?select=/);
    return new Response(JSON.stringify([{
      id_user: 42, nama: 'Pengguna Uji', email: 'uji@unila.ac.id', password: hash,
      role: 'mahasiswa', status_akun: 'aktif', email_terverifikasi: true,
      status_verifikasi: 'terverifikasi'
    }]), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    const response = await worker.fetch(new Request('https://worker.test/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'uji@unila.ac.id', password: 'worker-test-password' })
    }), { ...env, JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long' });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.user.id_user, 42);
    assert.match(body.token, /^[^.]+\.[^.]+\.[^.]+$/);
    assert.match(response.headers.get('set-cookie'), /HttpOnly/);
  } finally { globalThis.fetch = originalFetch; }
});

test('login rejects an incorrect password', async () => {
  const originalFetch = globalThis.fetch;
  const hash = await bcrypt.hash('correct-password', 4);
  globalThis.fetch = async () => new Response(JSON.stringify([{
    id_user: 7, nama: 'Pengguna', email: 'uji@unila.ac.id', password: hash,
    role: 'mahasiswa', status_akun: 'aktif', email_terverifikasi: true,
    status_verifikasi: 'terverifikasi'
  }]), { status: 200 });
  try {
    const response = await worker.fetch(new Request('https://worker.test/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'uji@unila.ac.id', password: 'wrong-password' })
    }), { ...env, JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long' });
    assert.equal(response.status, 401);
  } finally { globalThis.fetch = originalFetch; }
});

test('JWT from login authenticates the protected profile endpoint', async () => {
  const originalFetch = globalThis.fetch;
  const hash = await bcrypt.hash('profile-test-password', 4);
  globalThis.fetch = async url => {
    const target = String(url);
    if (target.includes('password,role')) {
      return new Response(JSON.stringify([{
        id_user: 23, nama: 'Profil Uji', email: 'profil@unila.ac.id', password: hash,
        role: 'mahasiswa', status_akun: 'aktif', email_terverifikasi: true,
        status_verifikasi: 'terverifikasi'
      }]), { status: 200 });
    }
    if (target.includes('status_akun&id_user=eq.23')) {
      return new Response(JSON.stringify([{
        id_user: 23, nama: 'Profil Uji', email: 'profil@unila.ac.id',
        role: 'mahasiswa', no_hp: null, foto_profil: null,
        status_verifikasi: 'terverifikasi', status_akun: 'aktif'
      }]), { status: 200 });
    }
    throw new Error('Unexpected test request: ' + target);
  };
  try {
    const workerEnv = { ...env, JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long' };
    const login = await worker.fetch(new Request('https://worker.test/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'profil@unila.ac.id', password: 'profile-test-password' })
    }), workerEnv);
    const { token } = await login.json();
    const profile = await worker.fetch(new Request('https://worker.test/api/auth/me', {
      headers: { Authorization: 'Bearer ' + token }
    }), workerEnv);
    const body = await profile.json();
    assert.equal(profile.status, 200);
    assert.equal(body.data.id_user, 23);
    assert.equal(body.data.tipe, 'mahasiswa');
  } finally { globalThis.fetch = originalFetch; }
});

test('login blocks accounts awaiting identity verification', async () => {
  const originalFetch = globalThis.fetch;
  const hash = await bcrypt.hash('pending-password', 4);
  globalThis.fetch = async () => new Response(JSON.stringify([{
    id_user: 24, nama: 'Pending', email: 'pending@unila.ac.id', password: hash,
    role: 'mahasiswa', status_akun: 'aktif', email_terverifikasi: true,
    status_verifikasi: 'menunggu'
  }]), { status: 200 });
  try {
    const response = await worker.fetch(new Request('https://worker.test/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'pending@unila.ac.id', password: 'pending-password' })
    }), { ...env, JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long' });
    const body = await response.json();
    assert.equal(response.status, 403);
    assert.equal(body.code, 'MENUNGGU_VERIFIKASI');
  } finally { globalThis.fetch = originalFetch; }
});


test('profile image upload streams the selected file into Supabase Storage', async () => {
  const originalFetch = globalThis.fetch;
  const hash = await bcrypt.hash('upload-test-password', 4);
  let uploaded = false;
  globalThis.fetch = async (url, init = {}) => {
    const target = String(url);
    if (target.includes('/rest/v1/users?select=id_user,nama,email,password')) {
      return new Response(JSON.stringify([{
        id_user: 31, nama: 'Uploader', email: 'upload@unila.ac.id', password: hash,
        role: 'mahasiswa', status_akun: 'aktif', email_terverifikasi: true,
        status_verifikasi: 'terverifikasi'
      }]), { status: 200 });
    }
    if (target.includes('/rest/v1/users?select=id_user,nama,email,role,status_akun,status_verifikasi')) {
      return new Response(JSON.stringify([{
        id_user: 31, nama: 'Uploader', email: 'upload@unila.ac.id',
        role: 'mahasiswa', status_akun: 'aktif', status_verifikasi: 'terverifikasi'
      }]), { status: 200 });
    }
    if (target.includes('/storage/v1/object/findcampus-public-media/profiles/')) {
      assert.equal(init.method, 'POST');
      assert.equal(new Headers(init.headers).get('content-type'), 'image/png');
      const bytes = await new Response(init.body).arrayBuffer();
      assert.deepEqual([...new Uint8Array(bytes)], [137, 80, 78, 71]);
      uploaded = true;
      return new Response(JSON.stringify({ Key: 'stored' }), { status: 200 });
    }
    if (target.includes('/rest/v1/users?select=foto_profil')) return new Response(JSON.stringify([{ foto_profil: null }]), { status: 200 });
    if (target.includes('/rest/v1/users?id_user=eq.31')) return new Response(null, { status: 204 });
    throw new Error('Unexpected upload test request: ' + target);
  };
  try {
    const workerEnv = { ...env, JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long' };
    const login = await worker.fetch(new Request('https://worker.test/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'upload@unila.ac.id', password: 'upload-test-password' })
    }), workerEnv);
    const { token } = await login.json();
    const form = new FormData();
    form.append('file', new File([new Uint8Array([137, 80, 78, 71])], 'profile.png', { type: 'image/png' }));
    const response = await worker.fetch(new Request('https://worker.test/api/profil/foto', {
      method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: form
    }), workerEnv);
    assert.equal(response.status, 200);
    assert.equal(uploaded, true);
  } finally { globalThis.fetch = originalFetch; }
});
