(function(){
  'use strict';
  const KEY='findcampus_guided_tutorial_v3';
  const q=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
  const steps=[
    {role:'female',pose:0,title:'Selamat datang di FindCampus!',text:'Aku Rani. Aku akan mengajakmu mencoba fitur-fitur penting FindCampus. Tekan Berikutnya untuk mulai.',target:null},
    {role:'male',pose:1,title:'Cari barang di sini',text:'Kolom ini dipakai untuk mencari barang berdasarkan nama. Coba klik lalu ketik kata pencarianmu.',target:'#filterKeyword',kind:'input'},
    {role:'female',pose:1,title:'Gunakan filter',text:'Kalau hasilnya terlalu banyak, buka Filter untuk memilih lokasi dan jenis laporan.',target:'#heroSearch [data-filter-toggle]',kind:'click'},
    {role:'male',pose:2,title:'Buat laporan baru',text:'Menemukan barang atau kehilangan barang? Tekan tombol ini untuk membuat laporan.',target:'#navBuat',kind:'click'},
    {role:'female',pose:3,title:'Isi nama barang',text:'Coba isi nama barang yang hilang atau ditemukan. Ketik sendiri ya, aku tunggu sampai kamu siap lanjut.',target:'#lapNama',kind:'input'},
    {role:'male',pose:2,title:'Pilih kategori',text:'Pilih kategori yang paling sesuai dengan barangmu dari daftar ini.',target:'#lapKategori',kind:'input'},
    {role:'female',pose:1,title:'Atur waktu kejadian',text:'Pilih kapan barang hilang atau ditemukan. Kolom ini membantu orang lain mencocokkan laporan.',target:'#lapWaktu',kind:'input'},
    {role:'male',pose:3,title:'Pilih area kampus',text:'Pilih area kampus tempat barang terakhir terlihat atau ditemukan.',target:'#lapLokasi',kind:'input'},
    {role:'female',pose:3,title:'Tambahkan detail lokasi',text:'Tuliskan patokan yang lebih spesifik, misalnya nama gedung atau kantin.',target:'#lapDetailLokasi',kind:'input'},
    {role:'male',pose:1,title:'Ceritakan cirinya',text:'Isi deskripsi dengan ciri-ciri barang supaya lebih mudah dikenali pengguna lain.',target:'#lapDeskripsi',kind:'input'},
    {role:'female',pose:0,title:'Akhiri latihan form',text:'Latihan mengisi form selesai. Tekan Batal untuk menutupnya tanpa mengirim laporan sungguhan. Nanti kamu bisa mengirim laporan sendiri saat sudah siap.',target:'#modalLaporan .btn-outline',kind:'click'},
    {role:'male',pose:3,title:'Pantau pemberitahuan',text:'Notifikasi akan memberi tahu perubahan status laporan, klaim, dan pesan baru.',target:'#bellMount',kind:'click'},
    {role:'female',pose:4,title:'Tutorial selesai!',text:'Sekarang kamu sudah tahu alur dasarnya. Kamu bisa membuka tutorial ini lagi dari tombol bantuan.',target:null}
  ];
  let root,index=0,target=null,used=false,timer=null,audio=null,voice=true;
  function sound(type){
    if(!audio)return;
    try{const o=audio.createOscillator(),g=audio.createGain(),now=audio.currentTime;const f={step:440,focus:560,success:740,error:180}[type]||440;o.frequency.value=f;o.type=type==='error'?'sawtooth':'sine';g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(type==='error'?.035:.055,now+.01);g.gain.exponentialRampToValueAtTime(.0001,now+(type==='success'?.22:.12));o.connect(g).connect(audio.destination);o.start(now);o.stop(now+.25)}catch{}
  }
  function say(text){if(!voice||!window.speechSynthesis)return;speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='id-ID';u.rate=.96;u.pitch=root?.dataset.role==='female'?1.2:.9;speechSynthesis.speak(u)}
  function ensure(){
    if(root)return;
    root=document.createElement('div');root.id='fcGuide';root.innerHTML=`<svg class="fc-guide-shade" aria-hidden="true"><defs><mask id="fcGuideMask"><rect width="100%" height="100%" fill="white"/><rect class="fc-guide-hole" fill="black" rx="12"/></mask></defs><rect width="100%" height="100%" fill="rgba(18,24,20,.72)" mask="url(#fcGuideMask)"/></svg><div class="fc-guide-mascot" aria-hidden="true"><span></span></div><section class="fc-guide-dialog" role="dialog" aria-modal="false" aria-labelledby="fcGuideTitle"><button class="fc-guide-close" aria-label="Tutup tutorial">×</button><span class="fc-guide-kicker">PANDUAN FINDCAMPUS</span><h2 id="fcGuideTitle"></h2><p></p><div class="fc-guide-feedback" aria-live="polite"></div><div class="fc-guide-dots"></div><div class="fc-guide-actions"><button class="fc-guide-skip">Lewati</button><button class="fc-guide-sound" type="button" aria-pressed="true">🔊</button><button class="fc-guide-next">Berikutnya <span>→</span></button></div></section>`;
    document.body.appendChild(root);audio=window.AudioContext?new AudioContext():null;
    q('.fc-guide-close').onclick=close;q('.fc-guide-skip').onclick=close;q('.fc-guide-sound').onclick=()=>{voice=!voice;q('.fc-guide-sound').setAttribute('aria-pressed',voice);q('.fc-guide-sound').textContent=voice?'🔊':'🔇';if(!voice)speechSynthesis?.cancel()};q('.fc-guide-next').onclick=next;
    window.addEventListener('resize',layout);window.addEventListener('scroll',layout,{passive:true});
  }
  function clearTarget(){if(!target)return;target.classList.remove('fc-guide-target');target.removeEventListener('click',onTarget,true);target.removeEventListener('input',onInput,true);target.removeEventListener('change',onInput,true);target=null}
  function typeInto(element,text,delay=24,done=()=>{}){
    clearTimeout(element._fcTypeTimer);const chars=Array.from(String(text));let i=0;element.textContent='';element.classList.add('is-typing');
    const tick=()=>{if(!root?.classList.contains('is-open'))return;if(i>=chars.length){element.classList.remove('is-typing');done();return}element.textContent+=chars[i++];const ch=chars[i-1];element._fcTypeTimer=setTimeout(tick,/[,.!?]/.test(ch)?delay*5:delay)};tick();
  }
  function mascotTalk(message,mood='talking',speak=false){
    root.dataset.mood=mood;const bubble=q('.fc-guide-mascot span');
    if(bubble.textContent!==message)typeInto(bubble,message,20,()=>{if(mood==='talking'||mood==='listening')root.dataset.mood='waiting'});
    if(speak)say(message);
  }
  function onTarget(){used=true;sound('success');root.classList.add('fc-guide-success');mascotTalk('Yeay! Berhasil. Kita lanjut, ya.','success',true);setTimeout(()=>{root?.classList.remove('fc-guide-success');if(root?.dataset.mood==='success')root.dataset.mood='waiting'},800)}
  function inputRule(){if(target?.tagName==='SELECT'||target?.type==='datetime-local')return 1;return target?.id==='filterKeyword'?2:target?.id==='lapNama'||target?.id==='lapDetailLokasi'?3:12}
  function onInput(e){
    const value=String(e.target.value||'').trim(), min=inputRule(), count=[...value].length, valid=count>=min;
    const feedback=q('.fc-guide-feedback'),nextButton=q('.fc-guide-next');
    used=valid;nextButton.classList.toggle('ready',valid);nextButton.setAttribute('aria-disabled',String(!valid));
    const isChoice=target?.tagName==='SELECT'||target?.type==='datetime-local';
    feedback.textContent=valid?(isChoice?'Pilihan tersimpan di form. Kalau sudah siap, tekan Berikutnya.':`${count} karakter · sudah cukup. Kalau kamu selesai, tekan Berikutnya.`):(isChoice?'Pilih salah satu opsi di kolom yang disorot.':`${count}/${min} karakter · ${count?'tambah sedikit lagi':'silakan ketik di kolom yang disorot.'}`);
    if(valid&&!root.dataset.inputWasValid){sound('success');root.dataset.inputWasValid='1';root.classList.add('fc-guide-success');mascotTalk('Nah, mantap! Aku lihat sudah terisi.','success',true);setTimeout(()=>{root?.classList.remove('fc-guide-success');if(root?.dataset.mood==='success')root.dataset.mood='waiting'},800)}
    else if(!valid){root.dataset.inputWasValid='';const hint=count?'Sedikit lagi, kamu pasti bisa!':'Aku tunggu kamu mengetik di sini.';if(q('.fc-guide-mascot span').textContent!==hint)mascotTalk(hint,'listening',false);else root.dataset.mood='listening'}
    if(count&&count%4===0)sound('focus');
  }
  function visibleTarget(s){if(!s.target)return null;const candidates=all(s.target).filter(el=>el.getClientRects().length);return candidates.find(el=>!el.closest('[hidden]'))||null}
  function layout(){if(!root?.classList.contains('is-open'))return;const hole=q('.fc-guide-hole'),dialog=q('.fc-guide-dialog'),mascot=q('.fc-guide-mascot');if(!target){hole.setAttribute('width',0);hole.setAttribute('height',0);dialog.style.left='50%';dialog.style.top='50%';dialog.style.transform='translate(-50%,-50%)';mascot.style.left='calc(50% - 230px)';mascot.style.top='calc(50% - 150px)';return}const r=target.getBoundingClientRect(),pad=10,x=Math.max(4,r.left-pad),y=Math.max(4,r.top-pad),w=Math.min(innerWidth-4,r.right+pad)-x,h=Math.min(innerHeight-4,r.bottom+pad)-y;hole.setAttribute('x',x);hole.setAttribute('y',y);hole.setAttribute('width',w);hole.setAttribute('height',h);hole.setAttribute('rx',Math.min(30,parseFloat(getComputedStyle(target).borderTopLeftRadius)||12));const dw=dialog.offsetWidth,dh=dialog.offsetHeight,above=y>dh+24;let dx=Math.max(12,Math.min(innerWidth-dw-12,x+w/2-dw/2));let dy=above?Math.max(12,y-dh-20):Math.min(innerHeight-dh-12,y+h+20);if(dy<y+h&&dy+dh>y){dx=x+w+20+dw<innerWidth?x+w+20:Math.max(12,x-dw-20);dy=Math.max(12,Math.min(innerHeight-dh-12,y+h/2-dh/2))}dialog.style.left=dx+'px';dialog.style.top=dy+'px';dialog.style.transform='none';const mw=innerWidth<=720?135:185,mh=innerWidth<=720?220:300;let mx=x>mw+16?x-mw-16:Math.min(innerWidth-mw-8,x+w+16);let my=y>mh+70?y-mh-58:y+h+54;if(my+mh>innerHeight-8)my=Math.max(8,y-mh-16);my=Math.max(8,Math.min(innerHeight-mh-8,my));mascot.style.left=`${mx}px`;mascot.style.top=`${my}px`}
  function bind(s){clearTarget();delete root.dataset.inputWasValid;used=!s.kind;const feedback=q('.fc-guide-feedback'),nextButton=q('.fc-guide-next');feedback.textContent='';nextButton.setAttribute('aria-disabled',String(Boolean(s.kind)));if(!s.target){layout();return}target=visibleTarget(s);if(!target){mascotTalk('Fitur ini belum terlihat. Kita coba langkah berikutnya ya.','talking');layout();return}target.classList.add('fc-guide-target');target.scrollIntoView({behavior:'smooth',block:'center'});if(s.kind==='click')target.addEventListener('click',onTarget,true);if(s.kind==='input'){target.addEventListener('focus',()=>{if(!root?.classList.contains('is-open'))return;sound('focus');mascotTalk('Sip, kolomnya sudah aktif. Isi dengan caramu ya!','listening',true)}, {once:true});target.addEventListener('input',onInput,true);target.addEventListener('change',onInput,true);onInput({target})}setTimeout(()=>{if(s.kind==='input')target?.focus?.({preventScroll:true});layout()},260)}
  function render(){const s=steps[index];root.dataset.role=s.role;root.style.setProperty('--pose',s.pose);q('.fc-guide-dialog h2').textContent=s.title;typeInto(q('.fc-guide-dialog p'),s.text,21,()=>{if(root.dataset.mood==='talking')root.dataset.mood='waiting'});q('.fc-guide-dots').innerHTML=steps.map((_,i)=>`<i class="${i===index?'on':''}"></i>`).join('');q('.fc-guide-next').classList.toggle('ready',!s.kind);q('.fc-guide-next').innerHTML=index===steps.length-1?'Mulai menggunakan FindCampus <span>✓</span>':'Berikutnya <span>→</span>';mascotTalk(s.kind==='input'?'Coba isi kolom yang aku sorot.':s.text,'talking');sound('step');say(s.text);bind(s)}
  function open(n=0){ensure();index=n;root.classList.add('is-open');if(audio?.state==='suspended')audio.resume();render()}
  function close(){clearTarget();if(timer)clearTimeout(timer);root?.querySelectorAll('.is-typing').forEach(el=>{clearTimeout(el._fcTypeTimer);el.classList.remove('is-typing')});if(window.speechSynthesis)speechSynthesis.cancel();root?.classList.remove('is-open');localStorage.setItem(KEY,'1')}
  function next(){const s=steps[index];if(s.kind&&!used){sound('error');root.classList.add('fc-guide-shake');mascotTalk(s.kind==='input'?'Ketik dulu ya, nanti tombol lanjutnya aktif!':'Coba fitur yang sedang aku tunjuk dulu.','encourage',true);timer=setTimeout(()=>root?.classList.remove('fc-guide-shake'),400);return}if(index<steps.length-1){index++;render()}else close()}
  window.fcOpenTutorial=open;document.addEventListener('keydown',e=>{if(e.key==='Escape'&&root?.classList.contains('is-open'))close()});
  document.addEventListener('DOMContentLoaded',()=>{if(!q('.navbar'))return;const help=document.createElement('button');help.id='fcTutorialHelp';help.type='button';help.textContent='?';help.title='Buka tutorial';help.onclick=()=>open(0);document.body.appendChild(help);if(!localStorage.getItem(KEY)&&location.pathname.endsWith('beranda.html'))setTimeout(()=>open(0),700)});
})();
