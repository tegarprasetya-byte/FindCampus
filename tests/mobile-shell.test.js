const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..','frontend',p),'utf8');
test('all mobile user pages redirect only top-level mobile sessions into the persistent shell',()=>{
 const entry=read('js/mobile-entry.js');
 assert.match(entry,/window.self!==window.top/);
 assert.match(entry,/localStorage.getItem\('token'\)/);
 assert.match(entry,/location.replace\(shell.href\)/);
 for(const p of ['beranda','dashboard','chat','detail','profil','tersimpan','cari-foto','scan-qr']){
  const h=read(p+'.html');
  assert.match(h,/js\/mobile-entry.js\?v=1/);
  assert.match(h,/css\/mobile-frame.css\?v=\d+/);
  assert.match(h,/js\/nav.js\?v=bell-close-1/);
 }
});
test('shell keeps the liquid navigation mounted and caches main content frames',()=>{
 const h=read('mobile.html'),s=read('js/mobile-shell.js'),n=read('js/nav.js'),css=read('css/mobile-shell.css');
 assert.match(h,/id="fcMobileStage"/);
 assert.match(h,/js\/mobile-shell.js\?v=\d+/);
 assert.match(s,/new Map\(\)/);
 assert.match(s,/\['dashboard.html','beranda.html','chat.html'\]/);
 assert.match(s,/window\.fcMobileNavigate=/);
 assert.match(s,/contentWindow\.location\.replace/);
 assert.match(s,/history\[replace\?'replaceState':'pushState'\]/);
 assert.match(n,/window\.parent\.fcMobileNavigate\(u.href\)/);
 assert.match(css,/height:100dvh/);
 assert.match(css,/\.fc-mobile-frame\.is-active/);
});
test('framed mobile chat has scrollable messages and composer above persistent bar',()=>{
 const s=read('css/mobile-frame.css'),ch=read('css/chat-mobile.css');
 assert.match(s,/fc-in-mobile-frame[\s\S]+padding-bottom:0!important/);
 assert.match(s,/\.chat-page \.room-body\{min-height:0;overflow-y:auto\}/);
 assert.match(ch,/height:100dvh/);
});

test('cached chat pauses polling offscreen and resumes when visible',()=>{const read=p=>fs.readFileSync(path.join(__dirname,'..','frontend',p),'utf8');const chat=read('js/chat.js'),shell=read('js/mobile-shell.js');assert.match(chat,/function setChatPolling\(visible\)/);assert.match(chat,/clearInterval\(pollTimer\)/);assert.match(chat,/findcampus:frame:visible/);assert.match(shell,/currentFrame\.contentWindow\?\.postMessage\(\{type:'findcampus:frame:visible',visible:false\}/);assert.match(shell,/if\(locationHref==='about:blank'\)return/);});
