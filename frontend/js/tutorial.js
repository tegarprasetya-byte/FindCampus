(() => {
'use strict';
const steps=[
['cewek','Selamat datang!','Halo! Kami akan menemanimu mengenal FindCampus.',''],
['cowok','Navigasi','Gunakan menu navigasi untuk berpindah fitur.','#fcMobileRail'],
['cewek','Katalog','Cari barang hilang atau temuan yang sudah dipublikasikan.','#containerLaporan'],
['cowok','Buat laporan','Laporkan barang hilang atau ditemukan melalui tombol ini.','#navBuat'],
['cewek','Klaim barang','Buka detail barang dan ajukan klaim dengan bukti kepemilikan.','#containerLaporan'],
['cowok','Chat','Hubungi pengguna terkait untuk berkomunikasi.','[data-nav="chat"]'],
['cewek','Jadwal serah terima','Buka menu Jadwal Serah Terima untuk melihat penjadwalan.','a[href="scan-qr.html"]'],
['cewek','Tampilkan QR','Pada jadwal yang sesuai, gunakan fitur tampilkan QR jika tersedia.','a[href="scan-qr.html"]'],
['cowok','Scan QR','Gunakan pemindaian QR sesuai petunjuk serah terima.','a[href="scan-qr.html"]'],
['cowok','Riwayat jadwal','Lihat kembali riwayat penjadwalan melalui menu serah terima.','a[href="scan-qr.html"]'],
['cewek','Notifikasi','Periksa pemberitahuan terbaru di sini.','#bellMount'],
['cewek','Selesai!','Selamat menjelajahi FindCampus! Kamu bisa mengulang panduan kapan saja.','']
];
let index=0, root, timer, sound=false, previous, key;
const synth=window.speechSynthesis;
const style=document.createElement('style');
style.textContent=`
#fcTour{position:fixed;inset:0;z-index:2147483000;isolation:isolate;font:inherit;color:#343e36}
#fcTour .shade{position:absolute;inset:0;background:rgba(20,28,22,.68)}
#fcTour .spot{position:absolute;border:3px solid #c9a14c;border-radius:12px;box-shadow:0 0 0 200vmax rgba(20,28,22,.68);pointer-events:none}
#fcTour .panel{position:absolute;bottom:24px;right:24px;width:min(540px,calc(100% - 32px));background:#fffcf6;border:1px solid #c9a14c;border-radius:22px;padding:18px;box-sizing:border-box;box-shadow:0 12px 50px #0005;animation:fcTourIn .35s ease}
#fcTour .body{display:flex;gap:14px;align-items:center;min-height:150px}
#fcTour svg{width:115px;flex:none;animation:fcTourFloat 2.4s ease-in-out infinite}
#fcTour .talk .mouth{animation:fcTourTalk .22s alternate infinite}
#fcTour .controls{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
#fcTour button{background:#eae3d6;color:#343e36;border:0;border-radius:9px;padding:10px;cursor:pointer;font:inherit}
#fcTour button[data-act=next]{background:#343e36;color:white;margin-left:auto}
#fcTour button:disabled{opacity:.45}
#fcTour p{margin:8px 0;min-height:65px;line-height:1.5}
@keyframes fcTourIn{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:none}}
@keyframes fcTourFloat{50%{transform:translateY(-5px)}}
@keyframes fcTourTalk{to{transform:scaleY(1.8)}}
@media(max-width:600px){#fcTour .panel{right:16px;bottom:16px}#fcTour svg{width:82px}}
@media(prefers-reduced-motion:reduce){#fcTour *{animation:none!important}}
`;
document.head.append(style);
function avatar(girl){return '<svg viewBox="0 0 120 160" aria-hidden="true"><path d="M22 150Q20 100 60 100T98 150" fill="#343e36"/><path d="M46 100L60 125 74 100" fill="#fffcf6"/><path d="M60 125l-5 25h10z" fill="#c9a14c"/><path d="'+(girl?'M18 100V49Q18 9 60 9T102 49V110L82 96H38Z':'M22 62L18 37 34 12 49 19 66 6 96 25 102 59Z')+'" fill="'+(girl?'#80513c':'#303b39')+'"/><ellipse cx="60" cy="62" rx="35" ry="40" fill="#ffe0c5"/><path d="M25 48Q24 12 60 15T95 48L70 33 59 49 48 34 35 51Z" fill="'+(girl?'#80513c':'#303b39')+'"/><ellipse cx="45" cy="62" rx="7" ry="11" fill="#343e36"/><ellipse cx="75" cy="62" rx="7" ry="11" fill="#343e36"/><circle cx="43" cy="58" r="2.5" fill="white"/><circle cx="73" cy="58" r="2.5" fill="white"/><ellipse cx="36" cy="78" rx="7" ry="3" fill="#efa8a0"/><ellipse cx="84" cy="78" rx="7" ry="3" fill="#efa8a0"/><ellipse class="mouth" cx="60" cy="83" rx="6" ry="3" fill="#9c514b" style="transform-origin:60px 83px"/><path d="M86 122l22-22" stroke="#ffe0c5" stroke-width="10" stroke-linecap="round"/></svg>'}
function stop(){clearInterval(timer);if(synth)synth.cancel();root?.classList.remove('talk')}
function speak(){if(!sound||!synth||!window.SpeechSynthesisUtterance)return; synth.cancel();const u=new SpeechSynthesisUtterance(steps[index][2]);u.lang='id-ID';const voices=synth.getVoices().filter(v=>/^id/i.test(v.lang));u.voice=voices[steps[index][0]==='cewek'?0:1]||voices[0]||null;u.pitch=steps[index][0]==='cewek'?1.35:.85;u.rate=1;u.onstart=()=>root?.classList.add('talk');u.onend=u.onerror=()=>root?.classList.remove('talk');synth.speak(u)}
function position(){if(!root)return;const target=document.querySelector(steps[index][3]||'body');const r=target?.getBoundingClientRect();const spot=root.querySelector('.spot');const shade=root.querySelector('.shade');const visible=steps[index][3]&&r&&r.width&&r.height&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;spot.hidden=!visible;shade.hidden=!!visible;if(visible){Object.assign(spot.style,{left:Math.max(0,r.left-4)+'px',top:Math.max(0,r.top-4)+'px',width:Math.min(innerWidth,r.right+4)-Math.max(0,r.left-4)+'px',height:Math.min(innerHeight,r.bottom+4)-Math.max(0,r.top-4)+'px'})}}
function render(){stop();const [who,title,dialog]=steps[index];root.querySelector('.avatar').innerHTML=avatar(who==='cewek');root.querySelector('h2').textContent=title;root.querySelector('.count').textContent=(index+1)+' / '+steps.length+' · Maskot '+who;const p=root.querySelector('p');p.textContent='';p.setAttribute('aria-label',dialog);let n=0;if(matchMedia('(prefers-reduced-motion: reduce)').matches)p.textContent=dialog;else timer=setInterval(()=>{p.textContent=dialog.slice(0,++n);if(n>=dialog.length)clearInterval(timer)},22);root.querySelector('[data-act=back]').disabled=index===0;root.querySelector('[data-act=next]').textContent=index===steps.length-1?'Selesai':'Lanjut';position();speak()}
function close(){stop();try{localStorage.setItem(key,'1')}catch{}root?.remove();root=null;window.removeEventListener('resize',position);window.removeEventListener('scroll',position,true);document.removeEventListener('keydown',keyboard);previous?.focus()}
function keyboard(e){if(!root)return;if(e.key==='Escape')close();if(e.key==='Tab'){const b=[...root.querySelectorAll('button:not(:disabled)')];if(e.shiftKey&&document.activeElement===b[0]){e.preventDefault();b.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===b.at(-1)){e.preventDefault();b[0].focus()}}}
function start(){if(root)return;index=0;previous=document.activeElement;root=document.createElement('div');root.id='fcTour';root.innerHTML='<div class="shade"></div><div class="spot" hidden></div><section class="panel" role="dialog" aria-modal="true" aria-labelledby="fcTourTitle"><small class="count"></small><div class="body"><div class="avatar"></div><div><h2 id="fcTourTitle"></h2><p></p></div></div><div class="controls"><button data-act="skip">Lewati</button><button data-act="voice">Aktifkan suara</button><button data-act="replay">Ulangi dialog</button><button data-act="back">Kembali</button><button data-act="next">Lanjut</button></div></section>';document.body.append(root);root.addEventListener('click',e=>{const a=e.target.dataset.act;if(a==='skip')close();if(a==='next'){if(index===steps.length-1)close();else{index++;render()}}if(a==='back'&&index){index--;render()}if(a==='voice'){sound=!sound;e.target.textContent=sound?'Bisukan':'Aktifkan suara';if(sound)speak();else stop()}if(a==='replay'){render()}});window.addEventListener('resize',position);window.addEventListener('scroll',position,true);document.addEventListener('keydown',keyboard);render();root.querySelector('[data-act=next]').focus()}
window.addEventListener('pagehide',()=>{if(root)stop()});
let tries=0;const wait=setInterval(()=>{if(++tries>100){clearInterval(wait);return}if(typeof currentUser==='undefined'||!currentUser)return;clearInterval(wait);if(currentUser.tipe==='admin')return;key='fcTutorial:v1:'+String(currentUser.id_user||currentUser.id_pengguna||currentUser.id||currentUser.email||currentUser.nama||'user');const mount=document.querySelector('#railAccount');const button=document.createElement('button');button.type='button';button.className='fc-rail-link';button.setAttribute('aria-label','Ulangi tutorial');button.innerHTML='<span aria-hidden="true">?</span><span class="fc-rail-label">Tutorial</span>';button.onclick=start;(mount||document.body).append(button);if(!localStorage.getItem(key))start()},200);
})();