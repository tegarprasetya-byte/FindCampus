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
  assert.match(js, /findcampus_guided_tutorial_v6/);
  assert.match(html, /js\/tutorial\.js\?v=6/);
});

test('search tutorial has working input handler and unobscured spotlight', () => {
 const js=get('js/tutorial.js'), css=get('css/tutorial.css');
 assert.match(js,/function onInput\(event\)/);
 assert.match(js,/target\.addEventListener\('input',onInput,true\)/);
 assert.match(js,/function inputRule\(el\)/);
 assert.match(css,/\.fc-guide-shade\{display:none!important\}/);
 assert.match(css,/background:rgba\(10,17,13,\.76\)!important/);
 const a=js.indexOf('function render(){'),b=js.indexOf('function open(n=0)',a);
 const section=js.slice(a,b);
 assert.ok(section.indexOf("typeInto(q('.fc-guide-dialog p')") < section.indexOf('bind(s);'));
});
