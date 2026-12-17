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
  assert.match(js, /findcampus_guided_tutorial_v8/);
  assert.match(html, /js\/tutorial\.js\?v=8/);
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
 assert.match(html,/tutorial-motion\.js\?v=8/);
});

test('the mascot follows input manually and auto mode cannot fill fields',()=>{
 const js=get('js/tutorial.js');
 assert.match(js,/if\(s\.kind==='input'\)return/);
 assert.match(js,/target\.addEventListener\('input',onInput,true\)/);
 assert.match(js,/formBuatLaporan.*return/);
 assert.match(js,/speechSynthesis|rhythmic character SFX/);
});


test('demonstration types example then clears it before actual input',()=>{
 const js=get('js/tutorial.js'),css=get('css/tutorial.css');
 assert.match(js,/function beginExample\(field,value\)/);
 assert.match(js,/function stopExample\(restore=true\)/);
 assert.match(js,/demo:'jaket almamater'/);
 assert.match(js,/field\.value=state\.shown/);
 assert.match(js,/field\.value=original/);
 assert.match(js,/field\.focus\(\{preventScroll:true\}\)/);
 assert.match(js,/if\(example\)/);
 assert.match(css,/\.fc-guide-target\.fc-guide-example/);
});

test('no visible overlay join lines because the backdrop is one shadow',()=>{
 const css=get('css/tutorial.css'),motion=get('js/tutorial-motion.js');
 assert.match(css,/box-shadow:0 0 0 150vmax rgba\(10,17,13,\.76\)!important/);
 assert.match(css,/background:transparent!important/);
 assert.match(motion,/dataset\.spotlight=activeFocus\?'on':'off'/);
});
