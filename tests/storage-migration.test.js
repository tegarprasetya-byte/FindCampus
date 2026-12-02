const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sqlPath = path.join(__dirname, '..', 'database', 'postgres', 'storage_buckets.sql');
const sql = fs.readFileSync(sqlPath, 'utf8');

test('public media bucket is explicitly public-read', () => {
  assert.match(sql, /'findcampus-public-media'[\s\S]*?TRUE/);
  assert.match(sql, /'image\/jpeg'[\s\S]*?'image\/gif'/);
});

test('identity and claim evidence bucket is private', () => {
  assert.match(sql, /'findcampus-private-evidence'[\s\S]*?FALSE/);
  assert.match(sql, /'application\/pdf'/);
});

test('chat bucket is private and accepts images only',()=>{\n  assert.match(sql,/'findcampus-private-chat'[\\s\\S]*?FALSE/);\n  assert.doesNotMatch(sql.slice(sql.indexOf("'findcampus-private-chat'")),/application\\/pdf/);\n});\n\ntest('all buckets enforce the existing 5 MiB per-file limit', () => {
  const limits = [...sql.matchAll(/5242880/g)];
  assert.equal(limits.length, 3);
});

test('migration does not add browser write policies for storage objects', () => {
  assert.doesNotMatch(sql, /CREATE\s+POLICY[\s\S]*?ON\s+storage\.objects/i);
  assert.match(sql, /No storage\.objects policies are created here/i);
});

test('bucket setup is repeatable and wrapped in a transaction', () => {
  assert.match(sql, /\bBEGIN;/);
  assert.equal((sql.match(/ON CONFLICT \(id\) DO UPDATE/g) || []).length, 3);
  assert.match(sql, /\bCOMMIT;/);
});
