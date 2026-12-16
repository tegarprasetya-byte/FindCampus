const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..','frontend',p),'utf8');
test('visual result grid stays compact for one or many results and shows two columns on mobile',()=>{
 const css=read('css/visual-results.css');
 assert.match(read('cari-foto.html'),/css\/visual-results.css\?v=1/);
 for(const page of ['tersimpan.html','scan-qr.html','beranda.html'])assert.doesNotMatch(read(page),/visual-results.css/);
 assert.match(css,/repeat\(auto-fill, minmax\(min\(100%, 220px\), 270px\)\)/);
 assert.match(css,/max-height: 200px/);
 assert.match(css,/@media \(max-width: 860px\)[\s\S]+repeat\(2, minmax\(0, 1fr\)\)/);
 assert.match(css,/min-height: 44px/);
});