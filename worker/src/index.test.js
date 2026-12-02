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
    method: 'POST', headers: { 'Content-Type': 'application/json' },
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
  RESEND_API_KEY: 're_test_key',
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
    if(target==='https://api.resend.com/emails'){
      emailPayload=JSON.parse(init.body);return new Response(JSON.stringify({id:'email_test'}),{status:200});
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
    assert.equal(emailPayload.to[0],'uji@students.unila.ac.id');assert.match(emailPayload.text,/\d{6}/);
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
    if(target==='https://api.resend.com/emails'){sends++;return new Response('{}',{status:200});}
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
