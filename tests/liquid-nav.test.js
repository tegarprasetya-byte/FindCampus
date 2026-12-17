const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..','frontend',p),'utf8');
const nav=read('js/nav.js');
test('logged-in pages share one liquid nav and same-origin cross-document transitions',()=>{
 for(const p of ['beranda','dashboard','chat','detail','profil','tersimpan','cari-foto','scan-qr']){
  const html=read(p+'.html');
  assert.match(html,/css\/liquid-nav.css\?v=1/);
  assert.match(html,/js\/nav.js\?v=mobile-shell-1/);
 }
 const css=read('css/liquid-nav.css');
 assert.match(css,/@view-transition\s*\{\s*navigation:\s*auto/);
 assert.match(css,/view-transition-name:fc-mobile-active-orb/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/repeat\(6,minmax\(0,1fr\)\)/);
 assert.match(nav,/fc-liquid-indicator/);
 assert.match(nav,/data-mobile-tab="/);
});
test('active mobile tab resolves from clean Cloudflare URLs, details and tool pages',()=>{
 const start=nav.indexOf('function fcMobileRouteKey('),end=nav.indexOf('function setMobileNavActive(',start);
 const route=nav.slice(start,end);
 const cases=[['dashboard','', 'dashboard'],['beranda','', 'beranda'],['beranda','?tab=riwayat','riwayat'],['beranda','?buat=1','create'],['chat','', 'chat'],['cari-foto','', 'menu'],['scan-qr','', 'menu'],['detail','?from=riwayat','riwayat']];
 for(const [page,search,expected] of cases){
   const context=vm.createContext({fcPageName:()=>page+'.html',location:{search},URLSearchParams});
   vm.runInContext(route,context);
   assert.equal(vm.runInContext('fcMobileRouteKey()',context),expected,page+search);
 }
});
test('Beranda and Laporan switch without a full document navigation and support back',()=>{
 const js=read('js/beranda.js');
 assert.match(js,/handleTabNavigation/);
 assert.match(js,/history\.pushState\(/);
 assert.match(js,/document\.startViewTransition\(apply\)/);
 assert.match(js,/window\.addEventListener\('popstate'/);
 assert.match(js,/querySelector\('\.bottom-nav'\)\?\.addEventListener\('click', handleTabNavigation\)/);
 assert.match(js,/classList\.toggle\('fc-history-grid', isRiwayat\)/);
});

test('persistent mobile shell maps every bottom tab to its correct icon, never Menu by default',()=>{
 const routeSource=nav.slice(nav.indexOf('function fcMobileRouteKey('),nav.indexOf('function setMobileNavActive('));
 for(const [route,expected] of [['dashboard.html','dashboard'],['beranda.html','beranda'],['beranda.html?tab=riwayat','riwayat'],['beranda.html?buat=1','create'],['chat.html','chat'],['tersimpan.html','menu'],['cari-foto.html','menu']]){
  const context=vm.createContext({fcPageName:(p='/mobile.html')=>p.split('/').pop(),location:{pathname:'/mobile.html',search:'?route='+encodeURIComponent(route),href:'https://example.test/mobile.html'},URL,URLSearchParams});
  vm.runInContext(routeSource,context);
  assert.equal(vm.runInContext('fcMobileRouteKey()',context),expected,route);
 }
 assert.match(nav,/if\(!rail\|\|!rail\.classList\.contains\('fc-mobile-open'\)\)return/);
 assert.match(nav,/if\(rail\?\.classList\.contains\('fc-mobile-open'\)/);
 const shell=read('js/mobile-shell.js');
 assert.match(shell,/setMobileNavActive\(tabFor\(desiredRoute\|\|frame\.dataset\.route/);
});
