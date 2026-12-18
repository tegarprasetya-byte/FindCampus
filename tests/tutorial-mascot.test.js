const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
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
  assert.match(js, /findcampus_guided_tutorial_v10/);
  assert.match(html, /js\/tutorial\.js\?v=10/);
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
 assert.match(html,/tutorial-motion\.js\?v=10/);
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


test('typing uses dedicated louder per-keystroke sound rather than every third key', () => {
 const js=get('js/tutorial.js');
 assert.match(js, /if\(type==='typing'\)/);
 assert.match(js, /createBufferSource\(\)/);
 assert.match(js, /gain\.gain\.setValueAtTime\(\.12,now\)/);
 assert.match(js, /if\(offset>0\)sound\('typing'\)/);
 assert.doesNotMatch(js, /if\(offset && offset%3===0\)sound\('tick'\)/);
});

test('manual Batal remains highlighted until the visitor clicks, then spotlight clears', () => {
 const js=get('js/tutorial.js');
 assert.match(js,/target:'#modalLaporan \.btn-outline',kind:'click',manual:true/);
 assert.match(js,/target:'#navBuat',kind:'click',manual:true/);
 assert.match(js,/s\.kind==='click'&&!s\.manual/);
 assert.match(js,/if\(s\.manual\)\{if\(s\.target==='#modalLaporan \.btn-outline'\).*clearTarget\(\);queueLayout\(\)/);
 assert.doesNotMatch(js,/s\.target==='#modalLaporan \.btn-outline'\)endDemo\(\)/);
});

test('mobile Buat icon forwards the real click and wrong clicks to the tutorial', () => {
 const js=get('js/mobile-shell.js');
 const start=js.indexOf("document.addEventListener('click',e=>{\n   if(!guideCreateActive");
 assert.ok(start>0);
 const source=js.slice(start,js.indexOf('},true);',start)+8);
 const sent=[];let handler,prevented=0;
 vm.runInNewContext(source,{
  document:{addEventListener:(_,fn)=>{handler=fn}},guideCreateActive:true,
  currentFrame:{contentWindow:{postMessage:data=>sent.push(data.type)}},location:{origin:'https://example.test'}
 });
 for(const create of [true,false])handler({target:{closest:()=>create?{}:null},preventDefault:()=>{prevented++},stopImmediatePropagation:()=>{}});
 assert.deepEqual(sent,['findcampus:guide:create-click','findcampus:guide:wrong-click']);
 assert.equal(prevented,2);
});

test('mobile tutorial opens practice form only after Buat icon activation', () => {
 const js=get('js/tutorial.js');
 const start=js.indexOf("window.addEventListener('message',e=>{\n      if(e.origin!==location.origin");
 assert.ok(start>0);
 const source=js.slice(start,js.indexOf('    });',start)+7);
 let handler,opened=0,confirmed=0,angry=0;
 const parent={};
 vm.runInNewContext(source,{
  window:{parent,addEventListener:(_,fn)=>{handler=fn},openModalLaporan:()=>{opened++}},
  location:{origin:'https://example.test'},root:{classList:{contains:()=>true}},
  mobileGuideTarget:true,used:false,steps:[{target:'#navBuat'}],index:0,
  onTarget:()=>{confirmed++},mascotAngry:()=>{angry++}
 });
 handler({origin:'https://example.test',source:parent,data:{type:'findcampus:guide:wrong-click'}});
 assert.equal(opened,0);assert.equal(angry,1);
 handler({origin:'https://example.test',source:parent,data:{type:'findcampus:guide:create-click'}});
 assert.equal(opened,1);assert.equal(confirmed,1);
});

test('wrong click during Batal triggers anger; waiting and skip or close do not', () => {
 const js=get('js/tutorial.js'),css=get('css/tutorial.css');
 const start=js.indexOf("document.addEventListener('click',e=>{");
 const click=js.slice(start,js.indexOf('},true);',start)+8);
 const idle=js.slice(js.indexOf('function startIdle()'),js.indexOf('function endDemo()'));
 let handler,angry=0,prevented=0;
 const target={isConnected:true};
 vm.runInNewContext(click,{
  document:{addEventListener:(_,fn)=>{handler=fn}},
  root:{classList:{contains:()=>true}},steps:[{manual:true}],index:0,used:false,target,
  mascotAngry:()=>{angry++}
 });
 const fire=(kind,hitTarget=false)=>handler({
  target:{closest:()=>kind==='skip'||kind==='close'},
  composedPath:()=>hitTarget?[target]:[],
  preventDefault:()=>{prevented++},stopImmediatePropagation:()=>{}
 });
 fire('other');assert.equal(angry,1);assert.equal(prevented,1);
 fire('batal',true);fire('skip');fire('close');assert.equal(angry,1);
 assert.doesNotMatch(idle,/mascotAngry\(/);
 assert.match(idle,/root\.dataset\.gesture='idle'/);
 assert.match(css,/@keyframes fcFindyIdle/);
 assert.match(css,/@keyframes fcFindyAngry/);
 assert.match(css,/fcFindyIdle 5\.6s ease-in-out/);
 assert.match(js,/function startMusic\(\)/);
 assert.match(js,/function stopMusic\(\)/);
});

test('Next unlocks in one second even while Findy is still typing', () => {
 const js=get('js/tutorial.js'),html=get('beranda.html');
 assert.match(js,/function unlockNextAfterOneSecond\(epoch\)/);
 assert.match(js,/nextUnlockTimer=setTimeout\(/);
 assert.match(js,/^\s*\},1000\);/m);
 assert.match(js,/function completeCurrentDemonstration\(\)/);
 assert.match(js,/clearTimeout\(exampleTimer\);/);
 assert.match(js,/if\(example\)\{/);
 assert.match(js,/e\.value=String\(s\.demo\|\|example\.shown\)/);
 assert.match(js,/unlockNextAfterOneSecond\(stepEpoch\)/);
 assert.match(html,/js\/tutorial\.js\?v=10/);
});

test('visible target is never forcibly recentered during tutorial', () => {
 const js=get('js/tutorial.js');
 assert.match(js,/function scrollTargetOnlyIfNeeded\(el\)/);
 assert.match(js,/if\(r\.top<margin\|\|r\.bottom>innerHeight-margin\)/);
 assert.match(js,/block:'nearest'/);
 assert.doesNotMatch(js,/scrollIntoView\(\{behavior:'smooth',block:'center'\}\)/);
});
