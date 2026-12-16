const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..','frontend',p),'utf8');
function render(page,search=''){
  const nav={innerHTML:'',classList:{add(){}},setAttribute(){}};
  const document={querySelector:()=>nav,body:{classList:{add(){}}}};
  vm.runInNewContext(read('js/nav.js'),{document,location:{pathname:'/'+page,search},URLSearchParams});
  return nav.innerHTML;
}
test('app sidebar retains original navigation destinations and search hooks',()=>{
  for(const page of ['beranda.html','chat.html','detail.html','profil.html']){
    const html=render(page);
    assert.match(html,/fc-icon-rail/);
    for(const k of ['data-nav="beranda"','data-nav="riwayat"','data-nav="chat"','id="navBuat"','id="bellMount"','id="navLinks"','href="profil.html"'])assert.ok(html.includes(k),k);
    assert.match(html,/aria-label="Buat Laporan"/);
    assert.equal(html.includes('id="navSearch"'),page==='beranda.html');
  }
  assert.match(render('beranda.html','?tab=riwayat'),/class="nav-item active fc-rail-link" data-nav="riwayat"/);
});
test('admin menu retains six original tabs and mobile controls',()=>{
  const s=read('admin.html');
  for(const k of ['stats','verifikasi','klaim','users','lokasi','abuse'])assert.ok(s.includes("showAdminTab('"+k+"')"));
  assert.match(s,/admin-nav-toggle/);
  assert.match(s,/id="adminName"/);
  assert.match(s,/onclick="logout\(\)"/);
  assert.equal((s.match(/class="fc-rail-icon"/g)||[]).length,7);
});
test('shell styles only on logged-in pages and desktop hover expands without shifting layout',()=>{
  for(const page of ['beranda.html','chat.html','detail.html','profil.html','admin.html'])assert.match(read(page),/css\/app-shell.css\?v=1/);
  for(const page of ['index.html','landing.html','masuk.html'])assert.doesNotMatch(read(page),/css\/app-shell.css/);
  const css=read('css/app-shell.css');
  assert.match(css,/\.fc-icon-rail:hover/);
  assert.match(css,/--fc-rail-open:248px/);
  assert.match(css,/position:fixed/);
  assert.match(css,/prefers-reduced-motion:reduce/);
});
