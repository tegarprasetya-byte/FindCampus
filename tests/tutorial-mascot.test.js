const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const get = file => fs.readFileSync(path.join(__dirname, '..', 'frontend', file), 'utf8');

test('mascot guided tutorial uses FindCampus pin character with articulated hands', () => {
  const js = get('js/tutorial.js');
  const css = get('css/tutorial.css');
  assert.match(js, /Aku Findy/);
  assert.match(js, /fc-mascot-svg/);
  assert.match(js, /fc-mascot-arm-left/);
  assert.match(js, /fc-mascot-arm-right/);
  assert.match(css, /fcMascotWave/);
  assert.match(css, /fcMascotTyping/);
  assert.match(css, /fcMascotHooray/);
  assert.doesNotMatch(js, /Aku Rani dan ini Raka/);
});

test('guided tutorial keeps input and optional form in practice mode', () => {
  const js = get('js/tutorial.js');
  const html = get('beranda.html');
  assert.match(js, /fc-guide-shade/);
  assert.match(js, /fc-guide-progress-fill/);
  assert.match(js, /kind:'input'/);
  assert.match(js, /formBuatLaporan/);
  assert.match(js, /stopImmediatePropagation/);
  assert.match(js, /findcampus_guided_tutorial_v5/);
  assert.match(html, /js\/tutorial\.js\?v=5/);
});
