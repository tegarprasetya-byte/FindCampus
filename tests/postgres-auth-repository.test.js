const test = require('node:test');
const assert = require('node:assert/strict');
const auth = require('../backend/repositories/postgresAuthRepository');

function fakeClient(result = { rows: [], rowCount: 0 }) {
  const calls = [];
  return { calls, async query(sql, params) { calls.push({ sql, params }); return result; } };
}

test('user lookup uses public.users and positional parameter', async () => {
  const client = fakeClient({ rows: [{ id_user: 7 }] });
  assert.deepEqual(await auth.findByEmail(client, 'student@students.unila.ac.id'), { id_user: 7 });
  assert.match(client.calls[0].sql, /FROM public\.users WHERE email = \$1/);
  assert.deepEqual(client.calls[0].params, ['student@students.unila.ac.id']);
});

test('new user insert returns PostgreSQL-generated id', async () => {
  const client = fakeClient({ rows: [{ id_user: 42, email: 'a@b.c' }] });
  const user = await auth.createPendingUser(client, {
    nama: 'Test User', email: 'a@b.c', passwordHash: 'bcrypt-hash',
    role: 'mahasiswa', identityFile: 'identity-object-key'
  });
  assert.equal(user.id_user, 42);
  assert.match(client.calls[0].sql, /RETURNING id_user, nama, email, role/);
  assert.match(client.calls[0].sql, /FALSE, 'menunggu', 'aktif'/);
});

test('OTP expiry is parameterized and bounded', async () => {
  const client = fakeClient({ rows: [{ id_user: 1 }] });
  await auth.issueOtp(client, 1, 'otp-hash', 10);
  assert.match(client.calls[0].sql, /CURRENT_TIMESTAMP \+ \(\$2 \* INTERVAL '1 minute'\)/);
  assert.deepEqual(client.calls[0].params, ['otp-hash', 10, 1]);
  await assert.rejects(auth.issueOtp(client, 1, 'otp-hash', 999), /1 sampai 30/);
});

test('registration OTP is consumed atomically and only once', async () => {
  const client = fakeClient({ rows: [] });
  assert.equal(await auth.consumeRegistrationOtp(client, 5, 'hash', 5), null);
  const sql = client.calls[0].sql;
  assert.match(sql, /otp_hash = \$2/);
  assert.match(sql, /otp_expires >= CURRENT_TIMESTAMP/);
  assert.match(sql, /otp_percobaan < \$3/);
  assert.match(sql, /email_terverifikasi = FALSE/);
  assert.match(sql, /otp_hash = NULL/);
});

test('password reset atomically consumes OTP and requires active verified account', async () => {
  const client = fakeClient({ rows: [{ id_user: 5 }] });
  const result = await auth.resetPasswordWithOtp(client, 5, 'otp-hash', 'new-bcrypt-hash', 5);
  assert.equal(result.id_user, 5);
  const sql = client.calls[0].sql;
  assert.match(sql, /email_terverifikasi = TRUE/);
  assert.match(sql, /status_akun = 'aktif'/);
  assert.match(sql, /otp_hash = NULL/);
  assert.match(sql, /RETURNING id_user/);
});

test('OTP attempt increment cannot exceed configured maximum', async () => {
  const client = fakeClient({ rows: [] });
  assert.equal(await auth.incrementOtpAttempts(client, 1, 5), null);
  assert.match(client.calls[0].sql, /otp_percobaan < \$2/);
});

test('cooldown uses PostgreSQL epoch arithmetic', async () => {
  const client = fakeClient({ rows: [{ detik: 23 }] });
  const state = await auth.getOtpState(client, 'a@b.c');
  assert.equal(state.detik, 23);
  assert.match(client.calls[0].sql, /EXTRACT\(EPOCH FROM \(CURRENT_TIMESTAMP - otp_dikirim\)\)/);
});
