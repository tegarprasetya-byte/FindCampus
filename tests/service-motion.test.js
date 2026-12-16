const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..','frontend',p),'utf8');
test('all four service cards have independent, accessible motion on both landing pages',()=>{
 const a=read('index.html'),b=read('landing.html');
 const section=s=>s.slice(s.indexOf('<div class="lp-car" id="lpCar"'),s.indexOf('<!-- ===== TENTANG + STATISTIK'));
 assert.equal(section(a),section(b));
 for(const page of [a,b]){assert.match(page,/css\/service-motion.css\?v=1/);for(const key of ['search','chat','notice','archive'])assert.ok(page.includes('lp-svc lp-svc-'+key+'" tabindex="0"'));assert.equal((section(page).match(/class="svc-char"/g)||[]).length,14);}
 const css=read('css/service-motion.css');
 assert.match(css,/prefers-reduced-motion:no-preference/);
 assert.match(css,/:hover,:focus-visible/);
 for(const k of ['svc-search-icon','svc-result','svc-dot','svc-ring','svc-clock','svc-lid'])assert.ok(css.includes('@keyframes '+k));
});