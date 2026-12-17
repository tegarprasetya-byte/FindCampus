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
    for(const k of ['data-nav="beranda"','data-nav="riwayat"','data-nav="chat"','id="navBuat"','id="bellMount"','id="navLinks"','id="railAccount"','id="themeMount"'])assert.ok(html.includes(k),k);
    assert.match(html,/aria-label="Buat Laporan"/);
    assert.equal(html.includes('id="navSearch"'),page==='beranda.html');
  }
  assert.match(render('beranda.html','?tab=riwayat'),/class="nav-item active fc-rail-link" aria-current="page" data-nav="riwayat"/);
});
test('admin menu retains six original tabs and mobile controls',()=>{
  const s=read('admin.html');
  for(const k of ['stats','verifikasi','klaim','users','lokasi','abuse'])assert.ok(s.includes("showAdminTab('"+k+"')"));
  assert.match(s,/admin-nav-toggle/);
  assert.match(s,/id="adminName"/);
  assert.match(s,/onclick="logout\(\)"/);
  assert.equal((s.match(/class="fc-rail-icon"/g)||[]).length,7);
});
test('shell styles only on logged-in pages and desktop hover expands and reflows layout',()=>{
  for(const page of ['beranda.html','chat.html','detail.html','profil.html','admin.html'])assert.match(read(page),/css\/app-shell.css\?v=split-2/);
  for(const page of ['index.html','landing.html','masuk.html'])assert.doesNotMatch(read(page),/css\/app-shell.css/);
  const css=read('css/app-shell.css');
  assert.match(css,/\.fc-icon-rail:hover/);
  assert.match(css,/--fc-rail-open:248px/);
  assert.match(css,/position:fixed/);
  assert.match(css,/prefers-reduced-motion:reduce/);
});

test('account and utility buttons belong to sidebar, without a top brand',()=>{
 const html=render('beranda.html');
 assert.doesNotMatch(html,/fc-top-brand/);
 assert.match(html,/fc-rail-bottom[\s\S]*id="bellMount"[\s\S]*id="themeMount"[\s\S]*id="railAccount"/);
 const js=read('js/nav.js');
 assert.match(js,/class="avatar-circle">\$\{avatarCircleInner\(currentUser\)\}/);
 assert.match(js,/fc-rail-logout'\)\.onclick=logout/);
 assert.match(js,/document.body.appendChild\(panel\)/);
 assert.match(js,/fc-mobile-menu-toggle/);
 const admin=read('admin.html');
 assert.ok(admin.indexOf('id="bellMount"')<admin.indexOf('</aside>'));
 assert.ok(admin.indexOf('id="themeMount"')<admin.indexOf('</aside>'));
 assert.match(admin,/id="adminAvatar"/);
});

test('sidebar and content share one width and synchronized transition',()=>{
 const css=read('css/app-shell.css');
 assert.match(css,/--fc-rail-current:var\(--fc-rail-width\)/);
 assert.match(css,/\.fc-app-shell:has\(\.fc-icon-rail:hover,\.fc-icon-rail :focus-visible\)/);
 assert.match(css,/\.admin-page:has\(\.fc-admin-rail:hover,\.fc-admin-rail :focus-visible\)/);
 assert.match(css,/--fc-rail-current:var\(--fc-rail-open\)/);
 assert.match(css,/padding-left:var\(--fc-content-offset\)/);
 assert.match(css,/width:var\(--fc-rail-current\)!important/);
 assert.match(css,/transition:padding-left var\(--fc-rail-duration\) var\(--fc-rail-ease\)/);
 assert.match(css,/transition:width var\(--fc-rail-duration\) var\(--fc-rail-ease\)/);
 assert.match(css,/minmax\(min\(100%,280px\),1fr\)/);
 assert.match(read('js/nav.js'),/new ResizeObserver\(positionPanel\).observe\(rail\)/);
});

test('separate feature routes are individually active',()=>{for(const [p,label] of [['tersimpan.html','Tersimpan'],['cari-foto.html','Cari Foto'],['scan-qr.html','Jadwal Serah Terima']])assert.match(render(p),new RegExp('href="'+p+'" class="nav-item active fc-rail-link fc-extra-link" aria-current="page" aria-label="'+label+'"'));assert.match(render('detail.html','?id=12&from=riwayat'),/class="nav-item active fc-rail-link" aria-current="page" data-nav="riwayat"/);});

test('Cloudflare clean URLs select the same route as .html URLs',()=>{for(const [p,q] of [['dashboard',''],['beranda',''],['beranda','?tab=riwayat'],['chat',''],['tersimpan',''],['cari-foto',''],['scan-qr',''],['detail','?from=visual']]){const a=render(p,q),b=render(p+'.html',q);assert.equal(a,b,p+q);assert.equal((a.match(/aria-current="page"/g)||[]).length,1,p+q);}assert.match(render('chat'),/href="chat.html" class="nav-item active fc-rail-link" aria-current="page"/);});
