const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const {qrMatrix}=require('../frontend/js/qr.js');test('QR version 3-L generates complete matrix',()=>{const m=qrMatrix('FC1:123:0123456789abcdef0123456789abcdef');assert.equal(m.length,29);assert.ok(m.every(r=>r.length===29&&r.every(v=>typeof v==='boolean')));assert.equal(m[21][8],true);assert.throws(()=>qrMatrix('x'.repeat(54)));});test('feature page and saved/filter assets exist',()=>{const read=p=>fs.readFileSync(path.join(__dirname,'..','frontend',p),'utf8');assert.match(read('scan-qr.html'),/js\/qr.js/);assert.match(read('beranda.html'),/id="statusFilter"/);assert.match(read('js/nav.js'),/logo-warm.webp/);assert.match(read('css/app-shell.css'),/background:#C9A14C!important/);});
test('features have separate pages, no internal feature tab strip, and status filter in heading',()=>{const read=p=>fs.readFileSync(path.join(__dirname,'..','frontend',p),'utf8');for(const p of ['tersimpan.html','cari-foto.html','scan-qr.html']){const h=read(p);assert.doesNotMatch(h,/class="tool-tabs"|FindCampus 2\.0/i);assert.match(h,/js\/tools.js/);}const h=read('beranda.html');assert.ok(h.indexOf('id="statusFilterWrap"')>h.indexOf('id="pageSubTitle"'));assert.match(read('tools.html'),/location.replace/);});

test('each feature declares its own page identity and filter is stacked',()=>{const read=p=>fs.readFileSync(path.join(__dirname,'..','frontend',p),'utf8');for(const [p,key] of [['tersimpan','saved'],['cari-foto','visual'],['scan-qr','pickup']])assert.match(read(p+'.html'),new RegExp('data-feature="'+key+'"'));assert.match(read('css/app-shell.css'),/\.list-head\.fc-report-heading\{display:block\}/);assert.match(read('js/tools.js'),/document.body.dataset.feature/);});

test('QR completion directs to report detail and text links have no underline',()=>{const read=p=>fs.readFileSync(path.join(__dirname,'..','frontend',p),'utf8');assert.match(read('js/tools.js'),/r\.data\?\.selesai/);assert.match(read('css/style.css'),/\.abuse-link[^}]+text-decoration:\s*none/);assert.doesNotMatch(read('css/style.css'),/text-decoration:\s*underline/);});

test('jadwal serah terima has history, QR access, and detail back button',()=>{
 const read=p=>fs.readFileSync(path.join(__dirname,'..','frontend',p),'utf8');
 assert.match(read('js/nav.js'),/Jadwal Serah Terima/);
 assert.match(read('scan-qr.html'),/js\/pickup-hub\.js/);
 assert.match(read('js/pickup-hub.js'),/data-pickup-tab="riwayat"/);
 assert.match(read('js/pickup-hub.js'),/Tampilkan QR/);
 assert.match(read('js/tools.js'),/scan-qr\.html\?tab=riwayat/);
 assert.match(read('detail.html'),/id="detailBack"/);
 assert.match(read('js/detail.js'),/function goBackDetail/);
});
