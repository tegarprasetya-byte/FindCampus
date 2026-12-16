const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..','frontend');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('both landing entrypoints share new hero and retain CTA routes',()=>{
  const a=read('index.html'), b=read('landing.html');
  const hero=s=>s.match(/<section class="lp-hero fc-hero"[\s\S]*?<\/section>/)[0];
  assert.equal(hero(a),hero(b));
  for(const s of [a,b]){
    assert.match(s,/href="beranda.html\?buat=1"/);
    assert.match(s,/href="beranda.html"/);
    assert.match(s,/href="masuk.html"/);
    assert.match(hero(s),/img\/hero-student.webp/);
    assert.equal((hero(s).match(/class="fc-orbit-card /g)||[]).length,4);
    assert.doesNotMatch(hero(s),/lp-caps|i-spark/);
  }
});
test('portrait file and animation assets exist',()=>{
  const img=fs.readFileSync(path.join(root,'img','hero-student.webp'));
  assert.equal(img.toString('ascii',0,4),'RIFF');
  assert.equal(img.toString('ascii',8,12),'WEBP');
  assert.equal(img.readUInt32LE(4)+8,img.length);
  assert.match(read('css/hero-orbit.css'),/@keyframes fcHeadlineRise/);
  assert.doesNotMatch(read('css/hero-orbit.css'),/backdrop-filter\s*:/);
  assert.match(read('index.html'),/fc-headline-line strong/);
  assert.match(read('css/hero-orbit.css'),/prefers-reduced-motion: reduce/);
  new vm.Script(read('js/hero-orbit.js'));
  new vm.Script(read('js/landing.js'));
});

test('orbit stays on front arc, fades continuously and hides reset',()=>{
  const {orbitFrame}=require('../frontend/js/hero-orbit.js');
  const center=orbitFrame(.39,300,76);
  assert.ok(Math.abs(center.x)<.01);
  assert.equal(center.y,-76);
  assert.equal(center.opacity,1);
  assert.equal(orbitFrame(.9,300,76).visible,false);
  assert.equal(orbitFrame(0,300,76).visible,false);
  assert.equal(orbitFrame(.78,300,76).opacity,0);
  let prior=null;
  for(let i=0;i<10000;i++){
    const f=orbitFrame(i/10000,300,76);
    assert.ok(f.opacity>=0&&f.opacity<=1);
    assert.ok(Math.abs(f.x)<=300.001);
    if(prior&&prior.visible&&f.visible){
      assert.ok(Math.abs(f.x-prior.x)<1);
      assert.ok(Math.abs(f.opacity-prior.opacity)<.01);
    }
    prior=f;
  }
});

test('cards are projected from one shared cylinder with consistent width and curvature',()=>{
  const {ribbonGeometry,project}=require('../frontend/js/hero-orbit.js');
  const front=ribbonGeometry(0,300,48,208,140,78);
  const left=ribbonGeometry(-.85,300,48,208,140,78);
  const right=ribbonGeometry(.85,300,48,208,140,78);
  assert.ok(front.width>left.width);
  assert.ok(Math.abs(left.width-right.width)<.001);
  assert.ok(Math.abs(left.dx+right.dx)<.001);
  assert.notEqual(front.d,left.d);
  assert.match(front.d,/^M .* Q .* Z$/);
  assert.doesNotMatch(left.d,/NaN|Infinity/);
  assert.equal(project(0,300,48).y,-48);
  for(const travel of [120,200,330]) for(let i=0;i<=100;i++){
    const g=ribbonGeometry(-1.28+2.56*i/100,travel,48,208,140,78);
    assert.ok(g.width>0&&g.scaleX>0&&g.scaleX<=1.001);
    assert.doesNotMatch(g.d,/NaN|Infinity/);
  }
  for(const p of ['index.html','landing.html']){
    const s=read(p);
    assert.equal((s.match(/class="fc-ribbon-surface"/g)||[]).length,4);
    assert.match(s,/data-hd-src="img\/hero-student-hd.webp"/);
  }
  assert.match(read('css/hero-orbit.css'),/background: transparent; color: var\(--lp-head\)/);
});
