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

test('accepts each FindCampus staging Pages deployment origin for credentialed login', async () => {
 for (const origin of [
   'https://findcampus-migration-preview.pages.dev',
   'https://56704d8e.findcampus-migration-preview.pages.dev',
   'https://abcdef12.findcampus-migration-preview.pages.dev',
   'https://branch-preview.findcampus-migration-preview.pages.dev'
 ]) {
   const response = await worker.fetch(new Request('https://worker.test/api/auth/login', {
     method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' }
   }), env);
   assert.equal(response.status, 204, origin);
   assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
   assert.equal(response.headers.get('Access-Control-Allow-Credentials'), 'true');
 }
});

test('rejects lookalike origins and arbitrary external Pages sites', async () => {
 for (const origin of [
   'https://evil.pages.dev',
   'https://findcampus-migration-preview.pages.dev.evil.example',
   'https://evil.findcampus-migration-preview.pages.dev.attacker.test',
   'http://56704d8e.findcampus-migration-preview.pages.dev',
   'https://other-project.pages.dev'
 ]) {
   const response = await worker.fetch(new Request('https://worker.test/api/auth/login', {
     method: 'OPTIONS', headers: { Origin: origin }
   }), env);
   assert.equal(response.status, 403, origin);
   assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
 }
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
    assert.match(requested, /kategori\?select=\*/);
  } finally { globalThis.fetch = originalFetch; }
});

test('report statistics endpoint returns the public dashboard counters', async () => {
  const originalFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async (url, init = {}) => {
    requests++;
    assert.equal(init.method, 'HEAD');
    return new Response(null, { status: 200, headers: { 'content-range': '0-0/3' } });
  };
  try {
    const response = await worker.fetch(new Request('https://worker.test/api/laporan/statistik'), env);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(body.data, { aktif: 3, dikembalikan: 3, pengguna: 3, hilang: 3, temuan: 3 });
    assert.equal(requests, 5);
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
    if (target.includes('id_user=eq.23')) {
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


let adminClientId = 0;

async function adminBearerToken(workerEnv, originalFetch) {
  const hash = await bcrypt.hash('atomic-admin-password', 4);
  globalThis.fetch = async (url) => {
    const target = String(url);
    if (target.includes('/rest/v1/users?select=id_user,nama,email,password,role')) {
      return new Response(JSON.stringify([{
        id_user: 901, nama: 'Admin Uji', email: 'atomic-admin@unila.ac.id', password: hash,
        role: 'admin', status_akun: 'aktif', email_terverifikasi: true, status_verifikasi: 'terverifikasi'
      }]), { status: 200 });
    }
    if (target.includes('/rest/v1/users?select=id_user,nama,email,role,status_akun,status_verifikasi&id_user=eq.901')) {
      return new Response(JSON.stringify([{
        id_user: 901, nama: 'Admin Uji', email: 'atomic-admin@unila.ac.id',
        role: 'admin', status_akun: 'aktif', status_verifikasi: 'terverifikasi'
      }]), { status: 200 });
    }
    throw new Error('Unexpected auth request: ' + target);
  };
  const login = await worker.fetch(new Request('https://worker.test/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': `192.0.2.${++adminClientId}` },
    body: JSON.stringify({ email: 'atomic-admin@unila.ac.id', password: 'atomic-admin-password', sebagai: 'admin' })
  }), workerEnv);
  assert.equal(login.status, 200);
  return (await login.json()).token;
}

test('admin report verification delegates all database writes to one atomic RPC', async () => {
  const originalFetch = globalThis.fetch;
  const workerEnv = { ...env, JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long' };
  let rpcPayload = null;
  try {
    const token = await adminBearerToken(workerEnv, originalFetch);
    globalThis.fetch = async (url, init = {}) => {
      const target = String(url);
      if (target.includes('/rest/v1/users?select=id_user,nama,email,role,status_akun,status_verifikasi&id_user=eq.901')) {
        return new Response(JSON.stringify([{ id_user: 901, nama: 'Admin Uji', email: 'atomic-admin@unila.ac.id', role: 'admin', status_akun: 'aktif', status_verifikasi: 'terverifikasi' }]), { status: 200 });
      }
      if (target.endsWith('/rest/v1/rpc/findcampus_atomic_transition')) {
        rpcPayload = JSON.parse(init.body);
        return new Response(JSON.stringify({ success: true, id_laporan: 55, status: 'dipublikasikan' }), { status: 200 });
      }
      throw new Error('Unexpected request: ' + target);
    };
    const response = await worker.fetch(new Request('https://worker.test/api/admin/laporan/55/verifikasi', {
      method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ tindakan: 'setujui' })
    }), workerEnv);
    assert.equal(response.status, 200);
    assert.equal(rpcPayload.p_action, 'report_verify');
    assert.equal(rpcPayload.p_payload.id_laporan, 55);
    assert.equal(rpcPayload.p_payload.id_admin, 901);
  } finally { globalThis.fetch = originalFetch; }
});

test('admin claim review uses one atomic RPC instead of sequential table updates', async () => {
  const originalFetch = globalThis.fetch;
  const workerEnv = { ...env, JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long' };
  let rpcPayload = null;
  try {
    const token = await adminBearerToken(workerEnv, originalFetch);
    globalThis.fetch = async (url, init = {}) => {
      const target = String(url);
      if (target.includes('/rest/v1/users?select=id_user,nama,email,role,status_akun,status_verifikasi&id_user=eq.901')) {
        return new Response(JSON.stringify([{ id_user: 901, nama: 'Admin Uji', email: 'atomic-admin@unila.ac.id', role: 'admin', status_akun: 'aktif', status_verifikasi: 'terverifikasi' }]), { status: 200 });
      }
      if (target.endsWith('/rest/v1/rpc/findcampus_atomic_transition')) {
        rpcPayload = JSON.parse(init.body);
        return new Response(JSON.stringify({ success: true, keputusan: 'diterima', id_klaim: 77 }), { status: 200 });
      }
      throw new Error('Unexpected request: ' + target);
    };
    const response = await worker.fetch(new Request('https://worker.test/api/klaim/verifikasi-klaim/77', {
      method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ keputusan: 'diterima' })
    }), workerEnv);
    assert.equal(response.status, 200);
    assert.equal(rpcPayload.p_action, 'claim_review');
    assert.equal(rpcPayload.p_payload.id_klaim, 77);
    assert.equal(rpcPayload.p_payload.id_admin, 901);
  } finally { globalThis.fetch = originalFetch; }
});

test('handoff confirmation is delegated to the atomic transaction function', async () => {
  const originalFetch = globalThis.fetch;
  const workerEnv = { ...env, JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long' };
  let rpcPayload = null;
  try {
    const token = await adminBearerToken(workerEnv, originalFetch);
    globalThis.fetch = async (url, init = {}) => {
      const target = String(url);
      if (target.includes('/rest/v1/users?select=id_user,nama,email,role,status_akun,status_verifikasi&id_user=eq.901')) {
        return new Response(JSON.stringify([{ id_user: 901, nama: 'Admin Uji', email: 'atomic-admin@unila.ac.id', role: 'admin', status_akun: 'aktif', status_verifikasi: 'terverifikasi' }]), { status: 200 });
      }
      if (target.endsWith('/rest/v1/rpc/findcampus_atomic_transition')) {
        rpcPayload = JSON.parse(init.body);
        return new Response(JSON.stringify({ success: true, selesai: false, id_laporan: 88 }), { status: 200 });
      }
      throw new Error('Unexpected request: ' + target);
    };
    const response = await worker.fetch(new Request('https://worker.test/api/laporan/konfirmasi-serah-terima/88', {
      method: 'PUT', headers: { Authorization: 'Bearer ' + token }
    }), workerEnv);
    assert.equal(response.status, 200);
    assert.equal(rpcPayload.p_action, 'handoff_confirm');
    assert.equal(rpcPayload.p_payload.id_laporan, 88);
    assert.equal(rpcPayload.p_payload.id_user, 901);
  } finally { globalThis.fetch = originalFetch; }
});

test('notifications endpoint accepts the exact path used by the frontend', async () => {
  const originalFetch = globalThis.fetch;
  const workerEnv = { ...env, JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long' };
  try {
    const token = await adminBearerToken(workerEnv, originalFetch);
    globalThis.fetch = async url => {
      const target = String(url);
      if (target.includes('/rest/v1/users?select=id_user,nama,email,role,status_akun,status_verifikasi&id_user=eq.901')) {
        return new Response(JSON.stringify([{ id_user: 901, nama: 'Admin Uji', email: 'atomic-admin@unila.ac.id', role: 'admin', status_akun: 'aktif', status_verifikasi: 'terverifikasi' }]), { status: 200 });
      }
      if (target.includes('/rest/v1/notifikasi?select=')) {
        return new Response(JSON.stringify([{ id_notifikasi: 1, status_baca: false }, { id_notifikasi: 2, status_baca: true }]), { status: 200 });
      }
      throw new Error('Unexpected request: ' + target);
    };
    const response = await worker.fetch(new Request('https://worker.test/api/notifikasi', {
      headers: { Authorization: 'Bearer ' + token }
    }), workerEnv);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.data.length, 2);
    assert.equal(body.belum_dibaca, 1);
  } finally { globalThis.fetch = originalFetch; }
});

const authEnv = {
  ...env,
  JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long',
  BREVO_API_KEY: 'test_brevo_key',
  EMAIL_FROM: 'FindCampus Test <test@verified.example>'
};
async function testOtpHash(email,code){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code+':'+email+':'+authEnv.JWT_SECRET));
  return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
}

test('registration validates, uploads private identity card, creates pending user and sends OTP', async () => {
  const originalFetch=globalThis.fetch;
  let created=null,issued=null,emailPayload=null,uploaded=false;
  globalThis.fetch=async(url,init={})=>{
    const target=String(url);
    if(target.includes('/rest/v1/users?select=')&&target.includes('email=eq.'))return new Response('[]',{status:200});
    if(target.includes('/storage/v1/object/findcampus-private-evidence/identity/')){
      uploaded=true;assert.equal(init.method,'POST');return new Response('{}',{status:200});
    }
    if(target.endsWith('/rest/v1/users')&&init.method==='POST'){
      created=JSON.parse(init.body);return new Response(JSON.stringify([{id_user:100,nama:created.nama,email:created.email,role:created.role}]),{status:201});
    }
    if(target.endsWith('/rest/v1/rpc/findcampus_issue_auth_otp')){
      issued=JSON.parse(init.body);return new Response(JSON.stringify({issued:true,cooldown:60}),{status:200});
    }
    if(target==='https://api.brevo.com/v3/smtp/email'){
      emailPayload=JSON.parse(init.body);return new Response(JSON.stringify({messageId:'email_test'}),{status:200});
    }
    throw new Error('Unexpected request: '+target);
  };
  try{
    const form=new FormData();form.set('nama','Mahasiswa Uji');form.set('email','uji@students.unila.ac.id');form.set('password','password-uji');form.set('tipe','mahasiswa');
    form.set('kartu',new File([new Uint8Array([137,80,78,71])],'ktm.png',{type:'image/png'}));
    const response=await worker.fetch(new Request('https://worker.test/api/auth/daftar',{method:'POST',body:form}),authEnv);
    const body=await response.json();
    assert.equal(response.status,201);assert.equal(body.need_otp,true);assert.equal(body.email,'uji@students.unila.ac.id');
    assert.equal(uploaded,true);assert.equal(created.email_terverifikasi,false);assert.equal(created.status_verifikasi,'menunggu');
    assert.equal(issued.p_user_id,100);assert.match(issued.p_otp_hash,/^[a-f0-9]{64}$/);
    assert.equal(emailPayload.to[0].email,'uji@students.unila.ac.id');assert.match(emailPayload.textContent,/\d{6}/);
  }finally{globalThis.fetch=originalFetch;}
});

test('registration OTP verification delegates one-time consumption to the database', async()=>{
  const originalFetch=globalThis.fetch,email='verify@students.unila.ac.id',code='123456',hash=await testOtpHash(email,code);
  let consumed=null;
  globalThis.fetch=async(url,init={})=>{
    const target=String(url);
    if(target.includes('/rest/v1/users?select=')&&target.includes('email=eq.'))return new Response(JSON.stringify([{id_user:101,nama:'Verifikator',email,role:'mahasiswa',email_terverifikasi:false,otp_hash:hash,status_akun:'aktif'}]),{status:200});
    if(target.endsWith('/rest/v1/rpc/findcampus_consume_auth_otp')){consumed=JSON.parse(init.body);return new Response(JSON.stringify({status:'verified'}),{status:200});}
    throw new Error('Unexpected request: '+target);
  };
  try{
    const response=await worker.fetch(new Request('https://worker.test/api/auth/verifikasi-otp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,kode:code})}),authEnv);
    const body=await response.json();assert.equal(response.status,200);assert.equal(body.menunggu_verifikasi,true);
    assert.equal(consumed.p_action,'register');assert.equal(consumed.p_is_valid,true);
  }finally{globalThis.fetch=originalFetch;}
});

test('resend OTP respects database cooldown and does not send a duplicate email',async()=>{
  const originalFetch=globalThis.fetch,email='pending@students.unila.ac.id';let sends=0;
  globalThis.fetch=async(url,init={})=>{
    const target=String(url);
    if(target.includes('/rest/v1/users?select=')&&target.includes('email=eq.'))return new Response(JSON.stringify([{id_user:102,nama:'Pending',email,role:'mahasiswa',email_terverifikasi:false,status_akun:'aktif'}]),{status:200});
    if(target.endsWith('/rest/v1/rpc/findcampus_issue_auth_otp'))return new Response(JSON.stringify({issued:false,cooldown:37}),{status:200});
    if(target==='https://api.brevo.com/v3/smtp/email'){sends++;return new Response('{}',{status:200});}
    throw new Error('Unexpected request: '+target);
  };
  try{
    const response=await worker.fetch(new Request('https://worker.test/api/auth/kirim-ulang-otp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email})}),authEnv);
    const body=await response.json();assert.equal(response.status,429);assert.equal(body.cooldown,37);assert.equal(sends,0);
  }finally{globalThis.fetch=originalFetch;}
});

test('password reset validates OTP and atomically replaces password hash',async()=>{
  const originalFetch=globalThis.fetch,email='reset@students.unila.ac.id',code='654321',hash=await testOtpHash(email,code);let consumed=null;
  globalThis.fetch=async(url,init={})=>{
    const target=String(url);
    if(target.includes('/rest/v1/users?select=')&&target.includes('email=eq.'))return new Response(JSON.stringify([{id_user:103,email,role:'mahasiswa',email_terverifikasi:true,status_akun:'aktif',otp_hash:hash}]),{status:200});
    if(target.endsWith('/rest/v1/rpc/findcampus_consume_auth_otp')){consumed=JSON.parse(init.body);return new Response(JSON.stringify({status:'reset'}),{status:200});}
    throw new Error('Unexpected request: '+target);
  };
  try{
    const response=await worker.fetch(new Request('https://worker.test/api/auth/reset-password',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,kode:code,password_baru:'password-baru'})}),authEnv);
    const body=await response.json();assert.equal(response.status,200);assert.equal(body.success,true);
    assert.equal(consumed.p_action,'reset');assert.equal(consumed.p_is_valid,true);assert.match(consumed.p_password_hash,/^\$2[aby]\$/);
  }finally{globalThis.fetch=originalFetch;}
});


test('admin cannot approve an identity card before email OTP verification', async () => {
  const originalFetch = globalThis.fetch;
  const workerEnv = { ...env, JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long' };
  let patched = false;
  try {
    const token = await adminBearerToken(workerEnv, originalFetch);
    globalThis.fetch = async (url, init = {}) => {
      const target = String(url);
      if (target.includes('/rest/v1/users?select=id_user,nama,email,role,status_akun,status_verifikasi&id_user=eq.901')) {
        return new Response(JSON.stringify([{ id_user: 901, nama: 'Admin Uji', email: 'atomic-admin@unila.ac.id', role: 'admin', status_akun: 'aktif', status_verifikasi: 'terverifikasi' }]), { status: 200 });
      }
      if (target.includes('/rest/v1/users?select=id_user,email_terverifikasi,status_akun,kartu_identitas,role&id_user=eq.902')) {
        return new Response(JSON.stringify([{ id_user: 902, email_terverifikasi: false, status_akun: 'aktif', kartu_identitas: 'identity/902/ktm.png', role: 'mahasiswa' }]), { status: 200 });
      }
      if (target.includes('/rest/v1/users?id_user=eq.902')) patched = true;
      throw new Error('Unexpected request: ' + target);
    };
    const response = await worker.fetch(new Request('https://worker.test/api/admin/users/verifikasi/902', {
      method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status_verifikasi: 'terverifikasi' })
    }), workerEnv);
    const body = await response.json();
    assert.equal(response.status, 409);
    assert.match(body.message, /belum diverifikasi melalui OTP/);
    assert.equal(patched, false);
  } finally { globalThis.fetch = originalFetch; }
});

test('admin users response includes the frontend role, card and email-verification fields', async () => {
  const originalFetch = globalThis.fetch;
  const workerEnv = { ...env, JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long' };
  try {
    const token = await adminBearerToken(workerEnv, originalFetch);
    globalThis.fetch = async (url) => {
      const target = String(url);
      if (target.includes('/rest/v1/users?select=id_user,nama,email,role,status_akun,status_verifikasi&id_user=eq.901')) {
        return new Response(JSON.stringify([{ id_user: 901, nama: 'Admin Uji', email: 'atomic-admin@unila.ac.id', role: 'admin', status_akun: 'aktif', status_verifikasi: 'terverifikasi' }]), { status: 200 });
      }
      if (target.includes('/rest/v1/users?select=id_user,nama,email,role,no_hp,status_akun,status_verifikasi,kartu_identitas')) {
        return new Response(JSON.stringify([
          { id_user: 902, nama: 'Mahasiswa Pending', email: 'pending@students.unila.ac.id', role: 'mahasiswa', status_akun: 'aktif', status_verifikasi: 'menunggu', kartu_identitas: 'identity/902/ktm.png', email_terverifikasi: false, created_at: '2026-12-01T00:00:00Z' },
          { id_user: 901, nama: 'Admin Uji', email: 'atomic-admin@unila.ac.id', role: 'admin', status_akun: 'aktif', status_verifikasi: 'terverifikasi', kartu_identitas: null, email_terverifikasi: true, created_at: '2026-12-01T00:00:00Z' }
        ]), { status: 200 });
      }
      throw new Error('Unexpected request: ' + target);
    };
    const response = await worker.fetch(new Request('https://worker.test/api/admin/users', {
      headers: { Authorization: 'Bearer ' + token }
    }), workerEnv);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.data[0].tipe, 'mahasiswa');
    assert.equal(body.data[0].punya_kartu, true);
    assert.equal(body.data[0].email_terverifikasi, false);
    assert.equal(body.data[1].tipe, 'admin');
    assert.equal(body.data[1].punya_kartu, false);
  } finally { globalThis.fetch = originalFetch; }
});

test('registration to OTP to admin approval to login completes with mocked email and database services', async () => {
  const originalFetch = globalThis.fetch;
  const workerEnv = {
    ...env,
    JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long',
    BREVO_API_KEY: 'test_brevo_key',
    EMAIL_FROM: 'FindCampus Test <no-reply@example.test>'
  };
  const email = 'e2e-pendaftaran@students.unila.ac.id';
  const password = 'password-e2e-123';
  const adminEmail = 'admin-e2e@unila.ac.id';
  const adminPassword = 'admin-e2e-password';
  const adminHash = await bcrypt.hash(adminPassword, 4);
  let user = null;
  let admin = { id_user: 901, nama: 'Admin Uji', email: adminEmail, password: adminHash, role: 'admin', status_akun: 'aktif', status_verifikasi: 'terverifikasi', email_terverifikasi: true };
  let deliveredCode = null;
  try {
    globalThis.fetch = async (url, init = {}) => {
      const target = String(url);
      if (target.includes('/storage/v1/object/findcampus-private-evidence/identity/')) {
        assert.equal(init.method, 'POST');
        return new Response('{}', { status: 200 });
      }
      if (target === 'https://api.brevo.com/v3/smtp/email') {
        const payload = JSON.parse(init.body);
        assert.equal(payload.to[0].email, email);
        deliveredCode = payload.textContent.match(/(\d{6})/)?.[1] || null;
        return new Response(JSON.stringify({ messageId: 'email-e2e' }), { status: 200 });
      }
      if (target.includes('/rest/v1/users?select=id_user,nama,email,role,email_terverifikasi,status_akun,kartu_identitas&email=eq.' + encodeURIComponent(email))) {
        return new Response(JSON.stringify(user ? [user] : []), { status: 200 });
      }
      if (target.endsWith('/rest/v1/users') && init.method === 'POST') {
        const row = JSON.parse(init.body);
        user = { ...row, id_user: 902, email, nama: row.nama, password: row.password, role: row.role, status_akun: 'aktif', status_verifikasi: 'menunggu', email_terverifikasi: false, otp_hash: null, otp_percobaan: 0 };
        return new Response(JSON.stringify([user]), { status: 201 });
      }
      if (target.endsWith('/rest/v1/rpc/findcampus_issue_auth_otp')) {
        const payload = JSON.parse(init.body);
        user.otp_hash = payload.p_otp_hash;
        user.otp_expires = new Date(Date.now() + 600000).toISOString();
        return new Response(JSON.stringify({ issued: true, cooldown: 60 }), { status: 200 });
      }
      if (target.includes('/rest/v1/users?select=id_user,nama,email,role,email_terverifikasi,otp_hash,otp_expires,otp_percobaan,status_akun&email=eq.' + encodeURIComponent(email))) {
        return new Response(JSON.stringify(user ? [user] : []), { status: 200 });
      }
      if (target.endsWith('/rest/v1/rpc/findcampus_consume_auth_otp')) {
        const payload = JSON.parse(init.body);
        assert.equal(payload.p_is_valid, true);
        assert.equal(payload.p_action, 'register');
        user.email_terverifikasi = true;
        user.otp_hash = null;
        user.menunggu_sejak = new Date().toISOString();
        return new Response(JSON.stringify({ status: 'verified' }), { status: 200 });
      }
      if (target.includes('/rest/v1/users?select=id_user,nama,email,password,role,no_hp,foto_profil,status_verifikasi,status_akun,email_terverifikasi&email=eq.' + encodeURIComponent(adminEmail))) {
        return new Response(JSON.stringify([admin]), { status: 200 });
      }
      if (target.includes('/rest/v1/users?select=id_user,nama,email,role,status_akun,status_verifikasi&id_user=eq.901')) {
        return new Response(JSON.stringify([{ id_user: 901, nama: admin.nama, email: admin.email, role: 'admin', status_akun: 'aktif', status_verifikasi: 'terverifikasi' }]), { status: 200 });
      }
      if (target.includes('/rest/v1/users?select=id_user,email_terverifikasi,status_akun,kartu_identitas,role&id_user=eq.902')) {
        return new Response(JSON.stringify([user]), { status: 200 });
      }
      if (target.includes('/rest/v1/users?id_user=eq.902&role=neq.admin') && init.method === 'PATCH') {
        user.status_verifikasi = JSON.parse(init.body).status_verifikasi;
        return new Response(JSON.stringify([user]), { status: 200 });
      }
      if (target.endsWith('/rest/v1/notifikasi') && init.method === 'POST') return new Response(null, { status: 201 });
      if (target.includes('/rest/v1/users?select=id_user,nama,email,password,role,no_hp,foto_profil,status_verifikasi,status_akun,email_terverifikasi&email=eq.' + encodeURIComponent(email))) {
        return new Response(JSON.stringify([user]), { status: 200 });
      }
      throw new Error('Unexpected request: ' + target);
    };

    const form = new FormData();
    form.set('nama', 'Mahasiswa E2E');
    form.set('email', email);
    form.set('password', password);
    form.set('tipe', 'mahasiswa');
    form.set('kartu', new File([new Uint8Array([137, 80, 78, 71])], 'ktm.png', { type: 'image/png' }));
    const registration = await worker.fetch(new Request('https://worker.test/api/auth/daftar', {
      method: 'POST', headers: { 'cf-connecting-ip': '198.51.100.101' }, body: form
    }), workerEnv);
    assert.equal(registration.status, 201);
    assert.equal((await registration.json()).need_otp, true);
    assert.ok(deliveredCode);

    const verification = await worker.fetch(new Request('https://worker.test/api/auth/verifikasi-otp', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '198.51.100.102' },
      body: JSON.stringify({ email, kode: deliveredCode })
    }), workerEnv);
    assert.equal(verification.status, 200);
    assert.equal(user.email_terverifikasi, true);
    assert.equal(user.status_verifikasi, 'menunggu');

    const adminLogin = await worker.fetch(new Request('https://worker.test/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '198.51.100.103' },
      body: JSON.stringify({ email: adminEmail, password: adminPassword, sebagai: 'admin' })
    }), workerEnv);
    assert.equal(adminLogin.status, 200);
    const adminToken = (await adminLogin.json()).token;

    const approval = await worker.fetch(new Request('https://worker.test/api/admin/users/verifikasi/902', {
      method: 'PUT', headers: { Authorization: 'Bearer ' + adminToken, 'Content-Type': 'application/json', 'cf-connecting-ip': '198.51.100.104' },
      body: JSON.stringify({ status_verifikasi: 'terverifikasi' })
    }), workerEnv);
    assert.equal(approval.status, 200);
    assert.equal(user.status_verifikasi, 'terverifikasi');

    const userLogin = await worker.fetch(new Request('https://worker.test/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '198.51.100.105' },
      body: JSON.stringify({ email, password })
    }), workerEnv);
    assert.equal(userLogin.status, 200);
    const loginBody = await userLogin.json();
    assert.equal(loginBody.user.id_user, 902);
    assert.equal(loginBody.user.tipe, 'mahasiswa');
  } finally { globalThis.fetch = originalFetch; }
});


test('registration fails fast without email provider and creates no user or storage object', async () => {
  const originalFetch = globalThis.fetch;
  let externalRequests = 0;
  globalThis.fetch = async () => { externalRequests++; throw new Error('No external request should be made'); };
  try {
    const form = new FormData();
    form.set('nama', 'Pendaftar Uji');
    form.set('email', 'belum-setup@students.unila.ac.id');
    form.set('password', 'password-uji');
    form.set('tipe', 'mahasiswa');
    form.set('kartu', new File([new Uint8Array([137, 80, 78, 71])], 'ktm.png', { type: 'image/png' }));
    const response = await worker.fetch(new Request('https://worker.test/api/auth/daftar', {
      method: 'POST', headers: { 'cf-connecting-ip': '198.51.100.106' }, body: form
    }), { ...env, JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long' });
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.match(body.message, /layanan email OTP belum dikonfigurasi/);
    assert.equal(externalRequests, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test('a verified finder can message the published report owner before filing a claim', async () => {
  const original = globalThis.fetch;
  const workerEnv = { ...env, JWT_SECRET: 'local-test-signing-value-for-worker-tests' };
  try {
    const token = await adminBearerToken(workerEnv, original);
    let saved;
    globalThis.fetch = async (url, init) => {
      const path = String(url).split('/rest/v1/')[1];
      if (path.startsWith('users?select=id_user,nama,email,role')) return Response.json([{ id_user: 901, role: 'mahasiswa', status_akun: 'aktif', status_verifikasi: 'terverifikasi' }]);
      if (path.startsWith('laporan?')) return Response.json([{ id_user: 902, status: 'dipublikasikan', nama_barang: 'Dompet' }]);
      if (path.startsWith('users?select=id_user&')) return Response.json([{ id_user: 902 }]);
      if (path === 'chat') {
        saved = JSON.parse(init.body);
        return Response.json([{ ...saved, id_chat: 1 }]);
      }
      if (path.startsWith('notifikasi?')) return Response.json([{ id_notifikasi: 1 }]);
      throw new Error('Unexpected test request');
    };
    const response = await worker.fetch(new Request('https://worker.test/api/chat/send', {
      method: 'POST', headers: { Authorization: 'Bearer ' + token },
      body: JSON.stringify({ id_laporan: 3, id_penerima: 902, pesan: 'Dompet sudah ditemukan' })
    }), workerEnv);
    assert.equal(response.status, 201);
    assert.equal(saved.id_pengirim, 901);
    assert.equal(saved.id_penerima, 902);
  } finally { globalThis.fetch = original; }
});

test('dashboard returns a count for every admin statistics card', async () => {
  const original = globalThis.fetch;
  const workerEnv = { ...env, JWT_SECRET: 'local-test-signing-value-for-worker-tests' };
  try {
    const token = await adminBearerToken(workerEnv, original);
    globalThis.fetch = async (url, init) => init.method === 'HEAD'
      ? new Response(null, { headers: { 'content-range': '0-0/7' } })
      : Response.json([{ id_user: 901, role: 'admin', status_akun: 'aktif' }]);
    const response = await worker.fetch(new Request('https://worker.test/api/admin/dashboard', {
      headers: { Authorization: 'Bearer ' + token }
    }), workerEnv);
    assert.equal(response.status, 200);
    const { data } = await response.json();
    for (const key of ['total_laporan','total_menunggu_verifikasi','total_laporan_aktif','total_hilang','total_temuan','total_klaim','total_klaim_menunggu','total_dikembalikan','total_diarsipkan','total_pengguna','total_user_menunggu','total_abuse_baru']) assert.equal(data[key], 7, key);
  } finally { globalThis.fetch = original; }
});

test('history keeps text when a legacy or missing chat attachment cannot be opened', async () => {
  const original = globalThis.fetch;
  const workerEnv = { ...env, JWT_SECRET: 'local-test-signing-value-for-worker-tests' };
  try {
    const token = await adminBearerToken(workerEnv, original);
    const signCalls = [];
    globalThis.fetch = async (url, init) => {
      const path = String(url);
      if (path.includes('/storage/')) {
        signCalls.push(path);
        return new Response(null, { status: 400 });
      }
      if (path.includes('users?select=id_user,nama,email')) return Response.json([{ id_user: 901, role: 'admin', status_akun: 'aktif' }]);
      if (path.includes('/laporan?')) return Response.json([{ id_user: 902 }]);
      if (path.includes('/klaim?')) return Response.json([]);
      if (path.includes('chat?select=id_chat')) return Response.json(['old.jpg','chat/902/missing.jpg'].map((gambar,i) => ({ id_chat: i+1, id_pengirim: 902, gambar, pesan: 'Pesan' })));
      if (init.method === 'PATCH') return new Response(null, { status: 204 });
      if (path.includes('/users?select=nama')) return Response.json([{ nama: 'Pelapor' }]);
      throw new Error('Unexpected history request');
    };
    const result = await worker.fetch(new Request('https://worker.test/api/chat/riwayat/3?dengan=902', {
      headers: { Authorization: 'Bearer ' + token }
    }),workerEnv);
    assert.equal(result.status, 200);
    const { data } = await result.json();
    assert.equal(data.length, 2);
    assert.ok(data.every(m => m.pesan === 'Pesan' && m.ada_gambar && m.gambar === null));
    assert.equal(signCalls.length, 1);
    assert.ok(signCalls[0].endsWith('/chat/902/missing.jpg'));
  } finally { globalThis.fetch = original; }
});

test('edit laporan: lost owner stays published, found or closed reports stay protected', async () => {
  const originalFetch = globalThis.fetch;
  const workerEnv = { ...env, JWT_SECRET: 'test-jwt-secret-at-least-32-characters-long' };
  try {
    const token = await adminBearerToken(workerEnv, originalFetch);
    const scenarios = [
      { kind: 'Hilang', status: 'dipublikasikan', owner: 901, code: 200 },
      { kind: 'Ditemukan', status: 'dipublikasikan', owner: 901, code: 400 },
      { kind: 'Hilang', status: 'dikembalikan', owner: 901, code: 400 },
      { kind: 'Hilang', status: 'diarsipkan', owner: 901, code: 400 },
      { kind: 'Hilang', status: 'dipublikasikan', owner: 902, code: 403 },
      { kind: 'Ditemukan', status: 'ditolak', owner: 901, code: 200 },
      { kind: 'Hilang', status: 'dipublikasikan', owner: 901, code: 400, body: {} },
      { kind: 'Hilang', status: 'dipublikasikan', owner: 901, code: 400, body: { nama_barang: ' ' } },
      { kind: 'Hilang', status: 'dipublikasikan', owner: 901, code: 409, race: true }
    ];
    for (const s of scenarios) {
      let patch = null;
      globalThis.fetch = async (url, init = {}) => {
        const target = new URL(url);
        if (target.pathname.endsWith('/users')) return new Response(JSON.stringify([{ id_user: 901, nama: 'Pengguna Uji', role: 'mahasiswa', status_akun: 'aktif', status_verifikasi: 'terverifikasi' }]), {status: 200});
        if (target.pathname.endsWith('/laporan') && init.method === 'PATCH') {
          patch = JSON.parse(init.body);
          assert.equal(target.searchParams.get('id_user'), 'eq.901');
          assert.equal(target.searchParams.get('status'), 'eq.' + s.status);
          assert.equal(target.searchParams.get('jenis_laporan'), 'eq.' + s.kind);
          assert.equal(target.searchParams.get('id_laporan'), 'eq.55');
          return new Response(JSON.stringify(s.race ? [] : [{ id_laporan: 55 }]), {status: 200});
        }
        if (target.pathname.endsWith('/laporan')) return new Response(JSON.stringify([{ id_user: s.owner, status: s.status, jenis_laporan: s.kind }]), {status: 200});
        throw new Error('Unexpected request: ' + target);
      };
      const response = await worker.fetch(new Request('https://worker.test/api/laporan/update/55', {
        method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(s.body || { nama_barang: 'Dompet baru', id_lokasi: 2, waktu_kejadian: '2020-01-01T08:00:00+07:00' })
      }), workerEnv);
      assert.equal(response.status, s.code, JSON.stringify(s));
      if (s.code === 200 || s.race) {
        assert.equal(patch.nama_barang, 'Dompet baru');
        assert.equal(patch.waktu, '2020-01-01T01:00:00.000Z');
        assert.equal(patch.foto, undefined);
        assert.equal(patch.status, s.status === 'ditolak' ? 'menunggu_verifikasi' : undefined);
      } else assert.equal(patch, null);
    }
  } finally { globalThis.fetch = originalFetch; }
});

test('manajemen laporan: buat, riwayat, detail, edit, tandai ditemukan, tolak edit setelah selesai', async () => {
  const originalFetch = globalThis.fetch;
  const workerEnv = {...env, JWT_SECRET:'test-jwt-secret-at-least-32-characters-long'};
  let report, verifications = 0;
  try {
    const token = await adminBearerToken(workerEnv, originalFetch);
    globalThis.fetch = async (url, init = {}) => {
      const target = new URL(url), table = target.pathname.split('/').pop(), method = init.method || 'GET';
      const json = data => new Response(JSON.stringify(data), {status:200});
      if (method==='HEAD') return new Response(null,{status:200,headers:{'content-range':'0-0/0'}});
      if(table==='users'){
        if(target.searchParams.get('role')==='eq.admin')return json([]);
        return json([{id_user:901,nama:'Pengguna Uji',role:'mahasiswa',status_akun:'aktif',status_verifikasi:'terverifikasi'}]);
      }
      if(table==='kategori')return json([{id_kategori:1,nama_kategori:'Aksesori'}]);
      if(table==='lokasi')return json([{id_lokasi:2,nama_lokasi:'Perpustakaan'}]);
      if(table==='klaim')return json([]);
      if(table==='verifikasi'&&method==='POST'){verifications++;return new Response(null,{status:204});}
      if(table==='laporan'){
        if(method==='POST'){report={...JSON.parse(init.body),id_laporan:55};return json([report]);}
        if(method==='PATCH'){Object.assign(report,JSON.parse(init.body));return json([report]);}
        if(method==='GET')return json(report?[report]:[]);
      }
      throw new Error('Unexpected request: '+method+' '+target);
    };
    const request = async (path,method='GET',body) => {
      const headers={Authorization:'Bearer '+token};
      if(body && !(body instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(body);}
      return worker.fetch(new Request('https://worker.test/api/laporan/'+path,{method,headers,body}),workerEnv);
    };
    const form=new FormData();
    for(const [key,value] of Object.entries({jenis:'hilang',nama_barang:'Dompet Uji',id_kategori:'1',id_lokasi:'2',waktu_kejadian:'2020-01-01T08:00:00+07:00',deskripsi:'Deskripsi awal'}))form.append(key,value);
    assert.equal((await request('create','POST',form)).status,201);
    assert.equal(report.status,'dipublikasikan');
    assert.equal(verifications,1);
    let history=await (await request('riwayat-saya')).json();
    assert.equal(history.data[0].waktu_kejadian,'2020-01-01T01:00:00.000Z');
    const detail=await (await request('detail/55')).json();
    assert.equal(detail.data.is_owner,true);
    assert.equal(detail.data.id_lokasi,2);
    assert.equal((await request('update/55','PUT',{nama_barang:'Dompet diperbarui',deskripsi:'Ciri baru'})).status,200);
    history=await (await request('riwayat-saya')).json();
    assert.equal(history.data[0].nama_barang,'Dompet diperbarui');
    assert.equal(history.data[0].status,'dipublikasikan');
    assert.equal((await request('ditemukan/55','PUT')).status,200);
    assert.equal(report.status,'dikembalikan');
    assert.equal((await request('update/55','PUT',{nama_barang:'Tidak boleh'})).status,400);
    assert.equal((await request('ditemukan/55','PUT')).status,400);
  } finally {globalThis.fetch=originalFetch;}
});

test('strong matching excludes own, hidden, same-type and weak reports',async()=>{const {strongMatches}=await import('./index.js');const base={id_laporan:1,id_user:1,jenis_laporan:'Hilang',id_kategori:2,id_lokasi:3,nama_barang:'dompet cokelat',waktu:'2026-12-01'};const good={...base,id_laporan:2,id_user:2,jenis_laporan:'Ditemukan',status:'dipublikasikan'};assert.deepEqual(strongMatches(base,[good,{...good,id_laporan:3,id_user:1},{...good,id_laporan:4,status:'menunggu_verifikasi'},{...good,id_laporan:5,jenis_laporan:'Hilang'},{...good,id_laporan:6,nama_barang:'payung',id_lokasi:9,waktu:'2026-10-01'}]).map(r=>r.id_laporan),[2]);});
test('personal dashboard requires authentication',async()=>{const r=await worker.fetch(new Request('https://worker.test/api/dashboard/saya'),env);assert.equal(r.status,401);});

test('new protected routes reject unauthenticated requests',async()=>{for(const p of ['/api/tersimpan','/api/pengambilan','/api/pengambilan/1']){const r=await worker.fetch(new Request('https://worker.test'+p),env);assert.equal(r.status,401);}const r=await worker.fetch(new Request('https://worker.test/api/visual-search',{method:'POST'}),env);assert.equal(r.status,401);});
test('visual score compares overlapping neural classification labels',async()=>{const {visualLabelScore}=await import('./index.js');assert.equal(visualLabelScore([{label:'wallet',score:.8}],[{label:'wallet',score:.6}]),.6);assert.equal(visualLabelScore([{label:'wallet',score:.8}],[{label:'shoe',score:.6}]),0);});

test('saved IDs are restricted to authenticated user and QR generation rejects nonparticipants',async()=>{
 const originalFetch=globalThis.fetch,workerEnv={...env,JWT_SECRET:'test-jwt-secret-at-least-32-characters-long'};
 try{
  const token=await adminBearerToken(workerEnv,originalFetch);
  globalThis.fetch=async(url,init={})=>{
   const u=new URL(url),table=u.pathname.split('/').pop(),json=d=>new Response(JSON.stringify(d),{status:200});
   if(table==='users')return json([{id_user:901,nama:'Uji',role:'mahasiswa',status_akun:'aktif',status_verifikasi:'terverifikasi'}]);
   if(table==='barang_tersimpan'){assert.equal(u.searchParams.get('id_user'),'eq.901');return json([{id_laporan:55}]);}
   if(table==='laporan')return json([{id_laporan:55,id_user:1,status:'siap_diambil',jenis_laporan:'Ditemukan'}]);
   if(table==='klaim')return json([{id_klaim:10,id_user:2}]);
   throw Error('Unexpected '+table);
  };
  const headers={Authorization:'Bearer '+token};
  const saved=await worker.fetch(new Request('https://worker.test/api/tersimpan?ids=1',{headers}),workerEnv);
  assert.equal(saved.status,200);assert.deepEqual((await saved.json()).ids,[55]);
  const qr=await worker.fetch(new Request('https://worker.test/api/pengambilan/55/qr',{headers,method:'POST'}),workerEnv);
  assert.equal(qr.status,403);
 }finally{globalThis.fetch=originalFetch;}
});

test('valid pickup QR delegates completion to a single atomic RPC',async()=>{
 const originalFetch=globalThis.fetch,workerEnv={...env,JWT_SECRET:'test-jwt-secret-at-least-32-characters-long'};
 try{
  const token=await adminBearerToken(workerEnv,originalFetch);let rpc=0;
  globalThis.fetch=async(url,init={})=>{
   const u=new URL(url),table=u.pathname.split('/').pop(),json=d=>new Response(JSON.stringify(d),{status:200});
   if(table==='users')return json([{id_user:901,nama:'Uji',role:'mahasiswa',status_akun:'aktif',status_verifikasi:'terverifikasi'}]);
   if(table==='laporan')return json([{id_laporan:55,id_user:2,status:'siap_diambil',jenis_laporan:'Ditemukan'}]);
   if(table==='klaim')return json([{id_klaim:10,id_user:901}]);
   if(table==='findcampus_complete_pickup_qr'){rpc++;assert.equal(init.method,'POST');const body=JSON.parse(init.body);assert.equal(body.p_report_id,55);assert.equal(body.p_actor_id,901);assert.match(body.p_token_hash,/^[0-9a-f]{64}$/);return json({success:true,selesai:true,id_laporan:55,status:'dikembalikan'});}
   throw Error('Unexpected '+table);
  };
  const response=await worker.fetch(new Request('https://worker.test/api/pengambilan/55/scan',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({code:'FC1:55:0123456789abcdef0123456789abcdef'})}),workerEnv);
  assert.equal(response.status,200);assert.equal((await response.json()).data.status,'dikembalikan');assert.equal(rpc,1);
 }finally{globalThis.fetch=originalFetch;}
});
