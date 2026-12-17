const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..','frontend',p),'utf8');
test('mobile catalog and report history use the same two-column layout without changing desktop',()=>{
 const h=read('beranda.html'),js=read('js/beranda.js'),css=read('css/catalog-mobile.css');
 assert.ok(h.includes('css/catalog-mobile.css?v=2'));
 assert.ok(h.includes('class="grid-container fc-catalog-grid" id="containerLaporan"'));
 assert.ok(js.includes("classList.add('fc-catalog-grid')"));
 assert.match(css,/@media \(max-width: 860px\)\s*\{\s*#containerLaporan\.fc-catalog-grid\s*\{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
 assert.ok(js.includes("classList.toggle('fc-history-grid', isRiwayat)"));
 assert.match(css,/#containerLaporan\.fc-history-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
 assert.match(css,/\.empty-state \{ grid-column: 1 \/ -1; \}/);
 assert.match(css,/min-height: 44px/);
});