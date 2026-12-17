const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const css=fs.readFileSync(path.join(__dirname,'..','frontend/css/liquid-nav.css'),'utf8');
const shell=fs.readFileSync(path.join(__dirname,'..','frontend/mobile.html'),'utf8');
test('mobile liquid icon stays olive and orb size is identical for all six items',()=>{
 assert.match(css,/\.fc-liquid-orb\s*\{[\s\S]*?width:48px;height:48px/);
 assert.match(css,/\.fc-liquid-item\.active \.fc-liquid-icon\s*\{[\s\S]*?translateY\(-25px\)/);
 assert.match(css,/\.fc-liquid-item \.fc-liquid-icon svg\{color:#343E36!important;stroke:#343E36!important\}/);
 assert.doesNotMatch(css,/\.fc-liquid-orb\{width:44px/);
 assert.match(shell,/css\/liquid-nav.css\?v=8/);
 assert.match(css,/--fc-active-index/);
 for(const page of ['beranda','dashboard','chat','detail','profil','tersimpan','cari-foto','scan-qr']){
  const html=fs.readFileSync(path.join(__dirname,'..','frontend',page+'.html'),'utf8');
  assert.match(html,/css\/liquid-nav.css\?v=8/);
 }
 assert.match(css,/min-width:28px!important;min-height:28px!important/);
 assert.match(css,/\.fc-liquid-item\.plus \.fc-liquid-icon/);
});


test('Buat morphs from olive background + cream icon to gold background + olive icon when selected',()=>{
 assert.match(css,/\.fc-liquid-item\.plus \.fc-liquid-icon::before\s*\{/);
 assert.match(css,/width:48px;\s*height:48px;\s*box-sizing:border-box/);
 assert.match(css,/background-color:#343E36/);
 assert.match(css,/transition:background-color 550ms cubic-bezier/);
 assert.match(css,/\.fc-liquid-item\.plus\.active \.fc-liquid-icon::before\s*\{\s*background-color:var\(--accent-yellow\)/);
 assert.match(css,/\.fc-liquid-item\.plus\.active \.fc-liquid-icon svg\s*\{[\s\S]*?stroke:#343E36!important/);
 assert.match(css,/\.fc-liquid-item\.plus \.fc-liquid-icon svg\s*\{[\s\S]*?stroke:#FFFCF6!important/);
 assert.match(css,/\.fc-liquid-item\.plus:not\(\.active\) \.fc-liquid-icon,[\s\S]*?transform:translateY\(-25px\)/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.doesNotMatch(css,/\.fc-liquid-item\.plus\.active \.fc-liquid-icon::before\s*\{\s*opacity:1;\s*background:#343E36/);
});
