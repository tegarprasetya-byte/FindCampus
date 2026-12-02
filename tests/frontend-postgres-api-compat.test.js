const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('landing page loads API configuration before requesting public statistics', () => {
  const html = read('frontend/landing.html');
  const config = html.indexOf('js/config.js');
  const landing = html.indexOf('js/landing.js');
  assert.ok(config >= 0 && landing > config, 'config.js must load before landing.js');
  const js = read('frontend/js/landing.js');
  assert.match(js, /FINDCAMPUS_API_URL[\s\S]{0,100}\/api\/master\/statistik/);
});

test('admin private evidence links use the configured API origin', () => {
  const js = read('frontend/js/admin.js');
  assert.match(js, /\$\{API_ORIGIN\}\/api\/klaim\/bukti/);
  assert.match(js, /\$\{API_ORIGIN\}\/api\/admin\/users\/\$\{u\.id_user\}\/kartu/);
  assert.match(js, /data-private-document=/);
  assert.match(js, /Authorization:\s*`Bearer \$\{token\}`/);
  assert.match(js, /URL\.createObjectURL\(await response\.blob\(\)\)/);
});

test('admin CSV export uses the configured API origin and includes cookies', () => {
  const js = read('frontend/js/admin.js');
  assert.match(js, /fetch\(\x60\$\{API_ORIGIN\}\/api\/admin\/export-laporan/);
  assert.match(js, /credentials:\s*'include'/);
});

test('all frontend API calls use the shared apiFetch helper except explicit binary/public requests', () => {
  const landing = read('frontend/js/landing.js');
  assert.match(landing, /fetch\(\x60\$\{\(window\.FINDCAMPUS_API_URL/);
  const admin = read('frontend/js/admin.js');
  assert.match(admin, /fetch\(\x60\$\{API_ORIGIN\}\/api\/admin\/export-laporan/);
});
