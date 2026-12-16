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
  assert.match(read('css/hero-orbit.css'),/@keyframes fcFrontArc/);
  assert.match(read('css/hero-orbit.css'),/80%,100%[^}]*opacity: 0/);
  assert.match(read('css/hero-orbit.css'),/prefers-reduced-motion: reduce/);
  new vm.Script(read('js/hero-orbit.js'));
  new vm.Script(read('js/landing.js'));
});
