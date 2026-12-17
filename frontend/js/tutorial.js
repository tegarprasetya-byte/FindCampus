(function(){
  'use strict';
  const KEY='findcampus_guided_tutorial_v4';
  const q=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
  const steps=[
    {role:'female',pose:0,title:'Hai! Selamat datang di FindCampus!',text:'Aku Rani dan ini Raka. Kami akan mengajakmu mengenal FindCampus, langkah demi langkah. Yuk, mulai!',emote:'wave'},
    {role:'male',pose:1,title:'Coba cari barang',text:'Tulis nama barang yang ingin kamu cari di sini, misalnya jaket almamater.',target:'#filterKeyword',kind:'input'},
    {role:'female',pose:1,title:'Buka filter pencarian',text:'Klik tombol Filter untuk melihat pilihan lokasi dan jenis laporan.',target:'#heroSearch [data-filter-toggle]',kind:'click'},
    {role:'male',pose:2,title:'Filter mempermudah pencarian',text:'Di panel ini kamu bisa memilih lokasi dan jenis barang. Kita lanjut ke fitur lain, ya!',target:'#filterPanel'},
    {role:'female',pose:3,title:'Jelajahi kategori barang',text:'Kategori membantu kamu menemukan barang tanpa harus mengetik nama barang.',target:'#catStrip'},
    {role:'male',pose:1,title:'Sekarang buat laporan',text:'Klik tombol Buat Laporan. Kita akan mencoba formulirnya tanpa mengirim laporan sungguhan.',target:'#navBuat',kind:'click'},
    {role:'female',pose:2,title:'Pilih jenis laporan',text:'Kamu bisa memilih Barang Hilang atau Barang Ditemukan. Pilih sendiri jenis yang sesuai.',target:'#formBuatLaporan .radio-toggle-group'},
    {role:'male',pose:1,title:'Isi nama barang',text:'Ketik nama barangnya. Aku akan menunggu sampai kamu selesai mengisi.',target:'#lapNama',kind:'input'},
    {role:'female',pose:2,title:'Pilih kategori',text:'Pilih kategori yang cocok dengan barangmu dari daftar ini.',target:'#lapKategori',kind:'input'},
    {role:'male',pose:3,title:'Atur waktu kejadian',text:'Kapan barang hilang atau ditemukan? Pilih tanggal serta jam kejadiannya.',target:'#lapWaktu',kind:'input'},
    {role:'female',pose:1,title:'Pilih area kampus',text:'Pilih area kampus lokasi barang hilang atau ditemukan.',target:'#lapLokasi',kind:'input'},
    {role:'male',pose:1,title:'Tambahkan detail lokasi',text:'Tuliskan patokan yang lebih spesifik, misalnya Gedung L1C atau kantin.',target:'#lapDetailLokasi',kind:'input'},
    {role:'female',pose:3,title:'Ceritakan ciri-ciri barang',text:'Isi deskripsi supaya pengguna lain lebih mudah mengenalinya. Kamu yang mengetik, kami menunggu.',target:'#lapDeskripsi',kind:'input'},
    {role:'male',pose:2,title:'Foto barang (opsional)',text:'Di sini kamu bisa mengunggah sampai tiga foto. Saat latihan, kamu tidak perlu mengunggah foto.',target:'#formBuatLaporan .upload-dropzone'},
    {role:'female',pose:1,title:'Latihan formulir selesai!',text:'Tekan Batal untuk menutup latihan. Data latihan tidak akan dikirim sebagai laporan sungguhan.',target:'#modalLaporan .btn-outline',kind:'click'},
    {role:'male',pose:2,title:'Laporan Saya',text:'Di menu ini, kamu bisa melihat laporan dan memantau perubahan statusnya.',target:'[data-nav="riwayat"]'},
    {role:'female',pose:1,title:'Chat dengan pengguna lain',text:'Chat membantu komunikasi antara pelapor, penemu, dan pihak yang mengajukan klaim.',target:'.fc-rail-link[aria-label="Chat"]'},
    {role:'male',pose:2,title:'Jadwal serah terima',text:'Setelah klaim diterima, atur jadwal pengembalian dan verifikasi serah terima melalui QR.',target:'.fc-rail-link[aria-label="Jadwal Serah Terima"]'},
    {role:'female',pose:3,title:'Notifikasi',text:'Perubahan status laporan, klaim, dan pesan baru bisa kamu pantau lewat tombol notifikasi.',target:'#bellMount .bell-btn, #bellMount button'},
    {role:'female',pose:4,title:'Selesai! Selamat menjelajah!',text:'Yeay! Kamu sudah siap menggunakan FindCampus. Jika butuh bantuan lagi, klik tombol tanda tanya.',emote:'celebrate'}
  ];
  let root,index=0,target=null,used=false,timer=null,audio=null,voice=false,auto=false,autoTimer=0,idleTimer=0,resizeObserver=null,layoutQueued=false,isDemoForm=false;
  function sound(type){
    if(!audio)return;
    try{const o=audio.createOscillator(),g=audio.createGain(),now=audio.currentTime;const f={step:440,move:370,focus:560,tick:860,success:740,error:180,idle:390}[type]||440;o.frequency.value=f;o.type=type==='error'?'sawtooth':'sine';g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(type==='error'?.035:.055,now+.01);g.gain.exponentialRampToValueAtTime(.0001,now+(type==='success'?.22:.12));o.connect(g).connect(audio.destination);o.start(now);o.stop(now+.25)}catch{}
  }
  function say(text){if(!voice||!window.speechSynthesis)return;speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='id-ID';u.rate=.96;u.pitch=root?.dataset.role==='female'?1.2:.9;speechSynthesis.speak(u)}
  function ensure(){
    if(root)return;
    root=document.createElement('div');root.id='fcGuide';
    root.innerHTML="\n  <svg class=\"fc-guide-shade\" aria-hidden=\"true\" preserveAspectRatio=\"none\"><defs><mask id=\"fcGuideMask\" maskUnits=\"userSpaceOnUse\"><rect id=\"fcGuideMaskBase\" fill=\"white\"/><rect class=\"fc-guide-hole\" fill=\"black\" rx=\"12\"/></mask></defs><rect class=\"fc-guide-shade-fill\" fill=\"rgba(12,19,14,.78)\" mask=\"url(#fcGuideMask)\"/></svg>\n  <div class=\"fc-guide-guard fc-guide-guard-top\"></div><div class=\"fc-guide-guard fc-guide-guard-bottom\"></div>\n  <div class=\"fc-guide-guard fc-guide-guard-left\"></div><div class=\"fc-guide-guard fc-guide-guard-right\"></div>\n  <div class=\"fc-guide-outline\" aria-hidden=\"true\"></div><div class=\"fc-guide-pointer\" aria-hidden=\"true\">☝</div>\n  <div class=\"fc-guide-mascot\" aria-hidden=\"true\"><span class=\"fc-guide-bubble\">Halo!</span><span class=\"fc-guide-emote\">✦</span></div>\n  <section class=\"fc-guide-dialog\" role=\"dialog\" aria-modal=\"false\" aria-labelledby=\"fcGuideTitle\">\n    <div class=\"fc-guide-head\"><span class=\"fc-guide-brand\">FindCampus <small class=\"fc-guide-name\">Rani</small></span>\n      <div class=\"fc-guide-controls\"><button type=\"button\" class=\"fc-guide-auto\" aria-pressed=\"false\">▶ Auto</button><button type=\"button\" class=\"fc-guide-sound\" aria-pressed=\"false\">♫ Suara</button><button type=\"button\" class=\"fc-guide-skip\">Lewati</button><button type=\"button\" class=\"fc-guide-close\" aria-label=\"Tutup tutorial\">×</button></div>\n    </div>\n    <h2 id=\"fcGuideTitle\"></h2><p class=\"fc-guide-story\"></p><div class=\"fc-guide-feedback\" aria-live=\"polite\"></div>\n    <div class=\"fc-guide-footer\"><div class=\"fc-guide-progress\"><div class=\"fc-guide-progress-fill\"></div></div><button type=\"button\" class=\"fc-guide-next\">Lanjut <span>→</span></button></div>\n  </section>";
    document.body.appendChild(root);
    q('.fc-guide-close').onclick=close;
    q('.fc-guide-skip').onclick=close;
    q('.fc-guide-next').onclick=next;
    q('.fc-guide-sound').onclick=()=>{
      unlockAudio();voice=!voice;
      q('.fc-guide-sound').setAttribute('aria-pressed',String(voice));
      q('.fc-guide-sound').textContent=voice?'♫ Suara aktif':'♫ Suara';
      if(voice)say(steps[index].text);else if(window.speechSynthesis)speechSynthesis.cancel();
    };
    q('.fc-guide-auto').onclick=()=>{
      unlockAudio();auto=!auto;
      q('.fc-guide-auto').setAttribute('aria-pressed',String(auto));
      q('.fc-guide-auto').textContent=auto?'❚❚ Auto':'▶ Auto';
      scheduleAuto();
    };
    window.addEventListener('resize',queueLayout);
    window.addEventListener('scroll',queueLayout,{passive:true,capture:true});
    document.addEventListener('submit',e=>{
      if(!root?.classList.contains('is-open')||e.target?.id!=='formBuatLaporan')return;
      e.preventDefault();e.stopImmediatePropagation();
      q('.fc-guide-feedback').textContent='Ini hanya latihan: laporan tidak dikirim. Gunakan tombol Batal.';
      mascotTalk('Eits, ini masih latihan ya!','surprise',true);
      sound('error');
    },true);
    const help=document.getElementById('fcTutorialHelp')||document.createElement('button');
    help.id='fcTutorialHelp';help.type='button';help.textContent='?';
    help.setAttribute('aria-label','Buka tutorial FindCampus');help.title='Buka tutorial';
    help.onclick=()=>{unlockAudio();open(0)};
    if(!help.isConnected)document.body.appendChild(help);
  }
  function unlockAudio(){
    const A=window.AudioContext||window.webkitAudioContext;
    if(!audio&&A)try{audio=new A()}catch(e){}
    if(audio?.state==='suspended')audio.resume().catch(()=>{});
  }
  function scheduleAuto(){
    clearTimeout(autoTimer);
    if(auto&&root?.classList.contains('is-open')&&!steps[index].kind&&index<steps.length-1){
      autoTimer=setTimeout(()=>{if(auto&&root?.classList.contains('is-open'))next()},3000);
    }
  }
  function queueLayout(){
    if(layoutQueued)return;
    layoutQueued=true;
    requestAnimationFrame(()=>{layoutQueued=false;layout()});
  }
  function setRect(elem,x,y,w,h){
    elem.style.left=x+'px';elem.style.top=y+'px';
    elem.style.width=Math.max(0,w)+'px';elem.style.height=Math.max(0,h)+'px';
  }
  function startIdle(){
    clearTimeout(idleTimer);
    idleTimer=setTimeout(()=>{
      if(!root?.classList.contains('is-open')||used)return;
      root.dataset.mood='thinking';root.style.setProperty('--pose','3');
      q('.fc-guide-bubble').textContent='Hmm, aku tunggu kamu~';
      q('.fc-guide-emote').textContent='?';
      sound('idle');
      idleTimer=setTimeout(()=>{
        if(root?.classList.contains('is-open')&&!used){
          root.dataset.mood='waiting';q('.fc-guide-bubble').textContent='Santai aja ya~';
          q('.fc-guide-emote').textContent='♪';
        }
      },4500);
    },4800);
  }
  function endDemo(){
    if(isDemoForm){
      if(typeof window.closeModalLaporan==='function')window.closeModalLaporan();
      document.getElementById('formBuatLaporan')?.reset();
      isDemoForm=false;
    }
  }
  function clearTarget(){if(!target)return;target.classList.remove('fc-guide-target');target.removeEventListener('click',onTarget,true);target.removeEventListener('input',onInput,true);target.removeEventListener('change',onInput,true);if(resizeObserver)resizeObserver.disconnect();target=null}
  function typeInto(element,text,delay=24,done=()=>{}){
    clearTimeout(element._fcTypeTimer);const chars=Array.from(String(text));let i=0;element.textContent='';element.classList.add('is-typing');
    const tick=()=>{if(!root?.classList.contains('is-open'))return;if(i>=chars.length){element.classList.remove('is-typing');done();return}element.textContent+=chars[i++];const ch=chars[i-1];element._fcTypeTimer=setTimeout(tick,/[,.!?]/.test(ch)?delay*5:delay)};tick();
  }
  function mascotTalk(message,mood='talking',speak=false){
    root.dataset.mood=mood;const bubble=q('.fc-guide-mascot span');
    if(bubble.textContent!==message)typeInto(bubble,message,20,()=>{if(mood==='talking'||mood==='listening')root.dataset.mood='waiting'});
    if(speak)say(message);
  }
  function onTarget(){
    setTimeout(()=>{
      const s=steps[index];
      if(s.target==='#navBuat'&&document.getElementById('modalLaporan')?.classList.contains('active'))isDemoForm=true;
      if(s.target?.includes('filter-toggle')&&!document.getElementById('filterPanel')?.classList.contains('open'))return;
      if(s.target==='#navBuat'&&!document.getElementById('modalLaporan')?.classList.contains('active'))return;
      used=true;unlockAudio();sound('success');
      root.classList.add('fc-guide-success');
      root.dataset.mood='success';root.style.setProperty('--pose','4');
      q('.fc-guide-emote').textContent='✨';
      q('.fc-guide-bubble').textContent='Mantap, berhasil!';
      q('.fc-guide-next').classList.add('ready');
      q('.fc-guide-next').setAttribute('aria-disabled','false');
      q('.fc-guide-feedback').textContent='Bagus! Tekan Lanjut untuk meneruskan.';
      clearTimeout(idleTimer);
      setTimeout(()=>{root?.classList.remove('fc-guide-success');if(root)root.dataset.mood='waiting'},1050);
    },110);
  }
  function visibleTarget(s){if(!s.target)return null;return all(s.target).find(e=>e.getClientRects().length&&!e.closest('[hidden]')&&getComputedStyle(e).visibility!=='hidden')||null}
  function layout(){
    if(!root?.classList.contains('is-open'))return;
    const svg=q('.fc-guide-shade'),base=q('#fcGuideMaskBase'),fill=q('.fc-guide-shade-fill'),hole=q('.fc-guide-hole'),ring=q('.fc-guide-outline'),pointer=q('.fc-guide-pointer');
    svg.setAttribute('viewBox','0 0 '+innerWidth+' '+innerHeight);
    base.setAttribute('width',innerWidth);base.setAttribute('height',innerHeight);
    fill.setAttribute('width',innerWidth);fill.setAttribute('height',innerHeight);
    const dialog=q('.fc-guide-dialog'),mascot=q('.fc-guide-mascot');
    const dw=dialog.offsetWidth,dh=dialog.offsetHeight;
    let dx=(innerWidth-dw)/2,dy=innerHeight-dh-16;
    if(!target||!target.getClientRects().length){
      hole.setAttribute('width',0);hole.setAttribute('height',0);ring.style.opacity='0';pointer.style.opacity='0';
      setRect(q('.fc-guide-guard-top'),0,0,innerWidth,innerHeight);
      for(const p of ['bottom','left','right'])setRect(q('.fc-guide-guard-'+p),0,0,0,0);
      dialog.style.left=dx+'px';dialog.style.top=dy+'px';
      mascot.style.left=Math.max(8,innerWidth/2-90)+'px';
      mascot.style.top=Math.max(8,Math.min(innerHeight-dh-265,innerHeight*.24))+'px';
      return;
    }
    const r=target.getBoundingClientRect(),pad=9;
    const x=Math.max(4,r.left-pad),y=Math.max(4,r.top-pad);
    const w=Math.max(0,Math.min(innerWidth-4,r.right+pad)-x),h=Math.max(0,Math.min(innerHeight-4,r.bottom+pad)-y);
    const radius=Math.min(w/2,h/2,Math.max(9,parseFloat(getComputedStyle(target).borderTopLeftRadius)||12));
    hole.setAttribute('x',x);hole.setAttribute('y',y);hole.setAttribute('width',w);hole.setAttribute('height',h);hole.setAttribute('rx',radius);
    setRect(ring,x,y,w,h);ring.style.borderRadius=radius+'px';ring.style.opacity='1';
    setRect(q('.fc-guide-guard-top'),0,0,innerWidth,y);
    setRect(q('.fc-guide-guard-bottom'),0,y+h,innerWidth,innerHeight-y-h);
    setRect(q('.fc-guide-guard-left'),0,y,x,h);
    setRect(q('.fc-guide-guard-right'),x+w,y,innerWidth-x-w,h);
    if(y+h>dy-12&&y<dy+dh+12)dy=16;
    if(y<dy+dh+12&&y+h>dy-12)dy=y>innerHeight/2?16:innerHeight-dh-16;
    dialog.style.left=dx+'px';dialog.style.top=dy+'px';
    const mw=innerWidth<720?130:174,mh=innerWidth<720?205:268;
    const options=[
      {x:r.right+18,y:r.top-mh*.5},
      {x:r.left-mw-18,y:r.top-mh*.5},
      {x:r.left+r.width/2-mw/2,y:r.top-mh-20},
      {x:r.left+r.width/2-mw/2,y:r.bottom+18}
    ];
    const panel={left:dx,top:dy,right:dx+dw,bottom:dy+dh};
    const intersection=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
    let best={x:8,y:8,score:Infinity};
    options.forEach((o,i)=>{
      const px=Math.min(Math.max(8,o.x),Math.max(8,innerWidth-mw-8)),py=Math.min(Math.max(8,o.y),Math.max(8,innerHeight-mh-8));
      const a={left:px,top:py,right:px+mw,bottom:py+mh};
      const score=3*intersection(a,{left:x,top:y,right:x+w,bottom:y+h})+3*intersection(a,panel)+5*(Math.abs(px-o.x)+Math.abs(py-o.y))+i*20;
      if(score<best.score)best={x:px,y:py,score};
    });
    mascot.style.left=best.x+'px';mascot.style.top=best.y+'px';
    pointer.style.left=Math.max(8,Math.min(innerWidth-40,r.left+r.width/2-13))+'px';
    pointer.style.top=Math.max(8,Math.min(innerHeight-40,r.top+r.height/2-13))+'px';pointer.style.opacity='1';
  }
  function bind(s){
    clearTarget();used=!s.kind;
    const feedback=q('.fc-guide-feedback'),nextButton=q('.fc-guide-next');
    feedback.textContent=used?'Tekan Lanjut untuk melihat fitur berikutnya.':'Coba sendiri fitur yang disorot.';
    nextButton.setAttribute('aria-disabled',String(!used));
    clearTimeout(idleTimer);
    if(!s.target){queueLayout();return}
    if(s.target.startsWith('#lap')||s.target.startsWith('#formBuatLaporan')||s.target.startsWith('#modalLaporan')){
      if(!document.getElementById('modalLaporan')?.classList.contains('active')&&typeof window.openModalLaporan==='function'){
        window.openModalLaporan();isDemoForm=true;
      }
    }
    target=visibleTarget(s);
    if(!target){
      used=true;nextButton.classList.add('ready');nextButton.setAttribute('aria-disabled','false');
      feedback.textContent='Fitur belum tersedia di halaman ini. Kamu bisa lanjut.';
      queueLayout();return;
    }
    target.classList.add('fc-guide-target');
    if(s.kind==='click')target.addEventListener('click',onTarget,true);
    if(s.kind==='input'){
      target.addEventListener('input',onInput,true);
      target.addEventListener('change',onInput,true);
      if(String(target.value||'').trim()&&inputRule()<=String(target.value).trim().length)onInput({target});
    }
    if(s.target==='#filterPanel'){} // Info stage remains inspectable without interaction.
    if(target.closest('.modal-card')){
      const card=target.closest('.modal-card'),r=target.getBoundingClientRect(),c=card.getBoundingClientRect();
      if(r.top<c.top+70||r.bottom>c.bottom-70)card.scrollTo({top:card.scrollTop+r.top+r.height/2-c.top-c.height/2,behavior:'smooth'});
    }else target.scrollIntoView({behavior:'smooth',block:'center'});
    if(resizeObserver)resizeObserver.disconnect();
    if('ResizeObserver' in window){resizeObserver=new ResizeObserver(queueLayout);resizeObserver.observe(target);}
    setTimeout(()=>{if(root?.classList.contains('is-open')&&target){
      if(s.kind==='input'&&target.matches('input,textarea,select'))target.focus({preventScroll:true});
      queueLayout();
    }},350);
    setTimeout(queueLayout,700);setTimeout(queueLayout,1100);
    if(!used)startIdle();
  }
  function render(){
    const s=steps[index];
    root.dataset.role=s.role;root.dataset.mood='talking';root.style.setProperty('--pose',s.pose);
    q('.fc-guide-name').textContent=s.role==='female'?'Rani':'Raka';
    q('.fc-guide-emote').textContent=s.emote==='celebrate'?'✨':'✦';
    q('.fc-guide-dialog h2').textContent=s.title;
    q('.fc-guide-progress-fill').style.width=((index+1)/steps.length*100)+'%';
    q('.fc-guide-next').classList.toggle('ready',!s.kind);
    q('.fc-guide-next').innerHTML=index===steps.length-1?'Mulai Gunakan FindCampus ✓':'Lanjut <span>→</span>';
    clearTimeout(autoTimer);
    mascotTalk(s.kind==='input'?'Aku tunggu kamu mengisi, ya~':s.emote==='celebrate'?'Yeay! Kita berhasil!':'Lihat yang kutunjuk!', 'talking');
    sound(index===0?'step':'move');say(s.text);bind(s);
    typeInto(q('.fc-guide-dialog p'),s.text,23,()=>{
      if(root?.classList.contains('is-open')){
        root.dataset.mood='waiting';if(!used)startIdle();
        scheduleAuto();
      }
    });
    queueLayout();
  }
  function open(n=0){ensure();index=n;root.classList.add('is-open');render()}
  function close(){clearTarget();clearTimeout(timer);clearTimeout(idleTimer);clearTimeout(autoTimer);if(resizeObserver)resizeObserver.disconnect();endDemo();root?.querySelectorAll('.is-typing').forEach(el=>{clearTimeout(el._fcTypeTimer);el.classList.remove('is-typing')});if(window.speechSynthesis)speechSynthesis.cancel();root?.classList.remove('is-open');localStorage.setItem(KEY,'1')}
  function next(){
    unlockAudio();
    const s=steps[index];
    if(s.kind&&!used){
      sound('error');root.classList.add('fc-guide-shake');
      mascotTalk('Coba dulu bagian yang aku tunjuk, ya!','surprise');
      q('.fc-guide-feedback').textContent='Coba fitur tersebut dulu. Setelah berhasil, tombol Lanjut akan aktif.';
      timer=setTimeout(()=>root?.classList.remove('fc-guide-shake'),420);
      return;
    }
    if(index===steps.length-1){close();return}
    if(s.target==='#filterPanel'&&typeof window.closeFilterPanel==='function')window.closeFilterPanel();
    if(s.target?.includes('#modalLaporan .btn-outline')){endDemo();}
    index++;render();
  }
  window.fcOpenTutorial=open;document.addEventListener('keydown',e=>{if(e.key==='Escape'&&root?.classList.contains('is-open'))close()});
  document.addEventListener('DOMContentLoaded',()=>{if(!q('.navbar'))return;ensure();const p=location.pathname.split('/').pop();if(!localStorage.getItem(KEY)&&localStorage.getItem('token')&&(p==='beranda.html'||p==='beranda'))setTimeout(()=>open(0),900)});
})();
