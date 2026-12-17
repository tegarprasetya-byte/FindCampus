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
  assert.match(js, /findcampus_guided_tutorial_v9/);
  assert.match(html, /js\/tutorial\.js\?v=9/);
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

test('tutorial has a continuous physics engine for mascot and focus',()=>{
 const js=get('js/tutorial.js'), motion=get('js/tutorial-motion.js'), html=get('beranda.html');
 assert.match(js,/motion\?\.start\(\)/);
 assert.match(js,/motion\?\.follow\(target\)/);
 assert.match(js,/motion\?\.moveTo/);
 assert.match(motion,/requestAnimationFrame\(tick\)/);
 assert.match(motion,/const spring\s*=/);
 assert.match(motion,/function clipRect\(/);
 assert.match(motion,/leftWrap\.setAttribute/);
 assert.match(motion,/rightWrap\.setAttribute/);
 assert.match(motion,/setGuard\(guards\.top/);
 assert.match(html,/tutorial-motion\.js\?v=9/);
});

test('Findy types examples while keeping backend report submission blocked',()=>{
 const js=get('js/tutorial.js');
 assert.match(js,/function beginExample\(field,value\)/);
 assert.match(js,/target\.addEventListener\('input',onInput,true\)/);
 assert.match(js,/formBuatLaporan.*return/);
 assert.match(js,/speechSynthesis|rhythmic character SFX/);
});


test('demonstration types examples and enables Next only after completion',()=>{
 const js=get('js/tutorial.js'),css=get('css/tutorial.css');
 assert.match(js,/function beginExample\(field,value\)/);
 assert.match(js,/function stopExample\(restore=false\)/);
 assert.match(js,/demo:'jaket almamater'/);
 assert.match(js,/field\.value=state\.shown/);
 assert.match(js,/function completeExample\(/);
 assert.match(js,/nextButton\.setAttribute\('aria-disabled',String\(!used\)\)/);
 assert.match(js,/if\(example\)/);
 assert.match(css,/\.fc-guide-target\.fc-guide-example/);
});

test('no visible overlay join lines because the backdrop is one shadow',()=>{
 const css=get('css/tutorial.css'),motion=get('js/tutorial-motion.js');
 assert.match(css,/box-shadow:0 0 0 150vmax rgba\(10,17,13,\.76\)!important/);
 assert.match(css,/background:transparent!important/);
 assert.match(motion,/dataset\.spotlight=activeFocus\?'on':'off'/);
});

test('mascot fills all practice fields while the visitor uses Next only',()=>{
 const js=get('js/tutorial.js');
 assert.match(js,/demo:'jaket almamater'/);
 assert.match(js,/demo:'Dompet kulit cokelat'/);
 assert.match(js,/demo:'choice'/);
 assert.match(js,/demo:'date'/);
 assert.match(js,/demo:'radio'/);
 assert.match(js,/function demoClick\(s,el\)/);
 assert.match(js,/function demoSelect\(field,mode\)/);
 assert.match(js,/function completeExample\(/);
 assert.match(js,/field\.value=state\.shown/);
 assert.match(js,/field\.value=val/);
 assert.match(js,/nextButton\.setAttribute\('aria-disabled','false'\)/);
 assert.match(js,/e\.preventDefault\(\);e\.stopImmediatePropagation\(\)/);
 assert.doesNotMatch(js,/field\.dispatchEvent\(new Event\('input'/);
 assert.match(js,/if\(!auto\|\|!root\?\.classList\.contains\('is-open'\)\|\|index>=steps\.length-1\|\|!used\|\|example\)return/);
});
