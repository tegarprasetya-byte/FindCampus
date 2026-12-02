const test = require('node:test');
const assert = require('node:assert/strict');
const { createPostgresClaimController } = require('../backend/controllers/postgresClaimController');

function response() {
  return { code: null, body: null, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
}

test('requires PostgreSQL pool', () => {
  assert.throws(() => createPostgresClaimController(null), /pool wajib/);
});

test('validates claim payload before database access', async () => {
  let called = false;
  const controller = createPostgresClaimController({ query: async () => { called = true; }, connect: async () => { called = true; } });
  const res = response();
  await controller.createKlaim({ user: { id_user: 7 }, body: { id_laporan: 'x', deskripsi_bukti: '' } }, res);
  assert.equal(res.code, 400);
  assert.equal(called, false);
});

test('requires admin role for claim queue', async () => {
  const controller = createPostgresClaimController({ query: async () => ({ rows: [] }), connect: async () => ({}) });
  const res = response();
  await controller.getDaftarKlaimAdmin({ user: { id_user: 7, tipe: 'mahasiswa' } }, res);
  assert.equal(res.code, 403);
});

test('validates claim decision and reason', async () => {
  let called = false;
  const controller = createPostgresClaimController({ query: async () => { called = true; }, connect: async () => { called = true; } });
  const res = response();
  await controller.verifikasiKlaim({ user: { id_user: 1, tipe: 'admin' }, params: { id: '4' }, body: { keputusan: 'ditolak' } }, res);
  assert.equal(res.code, 400);
  assert.equal(called, false);
});
test('cleans uploaded private evidence when claim payload validation fails', async () => {
  const deleted=[];
  const storage={deleteObject:async item=>deleted.push(item)};
  const controller=createPostgresClaimController({query:async()=>({rows:[]}),connect:async()=>({})},{storage});
  const res=response();
  await controller.createKlaim({user:{id_user:7},body:{id_laporan:'x',deskripsi_bukti:''},files:[{storageKey:'claim-evidence/7/proof.jpg'}]},res);
  assert.equal(res.code,400);
  assert.deepEqual(deleted,[{bucket:'findcampus-private-evidence',key:'claim-evidence/7/proof.jpg'}]);
});

