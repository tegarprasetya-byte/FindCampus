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
    assert.match(hero(s),/img\/hero-student-hd.webp/);
    assert.equal((hero(s).match(/class="fc-orbit-card /g)||[]).length,8);
    assert.doesNotMatch(hero(s),/lp-caps|i-spark|fc-stage-caption|fc-motion-toggle|fc-report-thumb[^>]*>\s*<svg/);
  }
});
test('portrait file and animation assets exist',()=>{
  const img=fs.readFileSync(path.join(root,'img','hero-student-hd.webp'));
  assert.equal(img.toString('ascii',0,4),'RIFF');
  assert.equal(img.toString('ascii',8,12),'WEBP');
  assert.equal(img.readUInt32LE(4)+8,img.length);
  assert.equal(img.toString('ascii',12,16),'VP8X');
  assert.equal(img.readUIntLE(24,3)+1,1200);
  assert.equal(img.readUIntLE(27,3)+1,1062);
  assert.ok(img.length>100000);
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

test('whole card texture bends continuously with one front cylinder projection',()=>{
  const {stripGeometry,project}=require('../frontend/js/hero-orbit.js');
  assert.equal(project(0,300,48).y,-48);
  for(const a of [-.8,0,.8]){
    let prior=null;
    for(let i=0;i<64;i++){
      const g=stripGeometry(a,300,60,35,.34,i/64,(i+1)/64,82);
      assert.ok(g&&g.x1>g.x0&&g.h0>0&&g.h1>0);
      if(prior){
        assert.ok(Math.abs(prior.x1-g.x0)<1e-8);
        assert.ok(Math.abs(prior.y1-g.y0)<1e-8);
        assert.ok(Math.abs(prior.h1-g.h0)<1e-8);
      }
      prior=g;
    }
  }
  assert.equal(stripGeometry(1.58,300,60,0,.34,.75,1,82),null);
  assert.match(read('js/hero-orbit.js'),/ctx.drawImage\(tex/);
  assert.match(read('css/hero-orbit.css'),/fc-cylinder-ready .fc-orbit-card/);
  for(const p of ['index.html','landing.html'])assert.match(read(p),/src="img\/hero-student-hd.webp"/);
});

test('local demo photo atlas and eight varied cards are present',()=>{
  const img=fs.readFileSync(path.join(root,'img','hero-demo-items.webp'));
  assert.equal(img.toString('ascii',0,4),'RIFF');
  assert.equal(img.toString('ascii',8,12),'WEBP');
  assert.equal(img.readUInt32LE(4)+8,img.length);
  const html=read('index.html');
  assert.equal((html.match(/data-photo="[0-7]"/g)||[]).length,8);
  assert.equal(new Set([...html.matchAll(/data-variant="([^"]+)"/g)].map(m=>m[1])).size,5);
  assert.match(html,/data-photo-src="img\/hero-demo-items.webp"/);
  assert.doesNotMatch(read('js/hero-orbit.js'),/fc-motion-toggle/);
  assert.match(read('js/hero-orbit.js'),/drawImage\(atlas/);
});

test('decorative orbit continues while hovering or focusing hero',()=>{
  const js=read('js/hero-orbit.js');
  assert.doesNotMatch(js,/pointerenter|pointerleave|focusin|focusout|hovered|focused/);
  assert.match(js,/!media.matches&&!document.hidden&&visible/);
});

test('hero reveal waits for curtain and bypasses legacy masking',()=>{
 const landing=read('css/landing.css'),hero=read('css/hero-orbit.css');
 assert.ok(landing.includes('.lp-anim :is(.lp-hero:not(.fc-hero) h1,'));
 assert.ok(!landing.includes('.lp-anim :is(.lp-hero h1,'));
 assert.ok(hero.includes('.lp-anim .lp-home .fc-hero h1 { visibility: visible; animation: none; }'));
 assert.ok(hero.includes('animation: fcHeadlineRise 1s cubic-bezier(.22,1,.36,1) 1.35s both;'));
 assert.ok(hero.includes('.fc-headline-line.strong { animation-delay: 1.57s; }'));
 for(const p of ['index.html','landing.html']){assert.ok(read(p).includes('css/landing.css?v=headline-2'));assert.ok(read(p).includes('css/hero-orbit.css?v=headline-2'));}
});
