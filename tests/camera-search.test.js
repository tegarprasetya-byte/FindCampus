const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..','frontend',p),'utf8');
test('visual search camera captures photo and immediately calls existing AI search',()=>{
 const js=read('js/tools.js'),html=read('cari-foto.html'),css=read('css/camera-search.css');
 assert.match(js,/visualOpenCamera/);
 assert.match(js,/getUserMedia\(/);
 assert.match(js,/capture="environment"/);
 assert.match(js,/captureBtn\.addEventListener\('click'/);
 assert.match(js,/drawImage\(video/);
 assert.match(js,/await visualSearchPhoto\(photo\)/);
 assert.match(js,/apiFetch\('\/visual-search'/);
 assert.match(js,/getTracks\(\)\.forEach\(track => track\.stop\(\)\)/);
 assert.match(js,/findcampus:frame:visible/);
 assert.match(html,/css\/camera-search.css\?v=1/);
 assert.match(css,/\.fc-visual-camera\[hidden\]/);
});
test('notification has X close button in loading and populated panel',()=>{
 const nav=read('js/nav.js');
 const occurrences=nav.match(/data-act="close"/g)||[];
 assert.ok(occurrences.length>=3);
 assert.match(nav,/aria-label="Tutup notifikasi"/);
 assert.match(nav,/if \(e\.target\.closest\('\[data-act="close"\]'\)\) \{ closePanel\(\); return; \}/);
 for(const page of ['mobile','dashboard','beranda','chat','detail','profil','tersimpan','cari-foto','scan-qr']){
  assert.match(read(page+'.html'),/css\/camera-search.css\?v=1/);
  assert.match(read(page+'.html'),/js\/nav.js\?v=bell-close-1/);
 }
});