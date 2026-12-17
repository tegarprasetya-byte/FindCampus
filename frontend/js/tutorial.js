(function(){
  'use strict';
  const KEY='findcampus_guided_tutorial_v3';
  const q=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
  const steps=[
    {role:'female',pose:0,title:'Selamat datang di FindCampus!',text:'Aku Rani. Aku akan mengajakmu mencoba fitur-fitur penting FindCampus. Tekan Berikutnya untuk mulai.',target:null},
    {role:'male',pose:1,title:'Cari barang di sini',text:'Kolom ini dipakai untuk mencari barang berdasarkan nama. Coba klik lalu ketik kata pencarianmu.',target:'#filterKeyword',kind:'input'},
    {role:'female',pose:1,title:'Gunakan filter',text:'Kalau hasilnya terlalu banyak, buka Filter untuk memilih lokasi dan jenis laporan.',target:'#heroSearch [data-filter-toggle]',kind:'click'},
    {role:'male',pose:2,title:'Buat laporan baru',text:'Menemukan barang atau kehilangan barang? Tekan tombol ini untuk membuat laporan.',target:'#navBuat',kind:'click'},
    {role:'female',pose:3,title:'Isi informasi barang',text:'Sekarang isi sendiri nama barang yang hilang atau ditemukan. Setelah selesai, tekan Berikutnya.',target:'#lapNama',kind:'input'},
    {role:'male',pose:1,title:'Ceritakan cirinya',text:'Isi deskripsi dengan ciri-ciri barang supaya lebih mudah dikenali pengguna lain.',target:'#lapDeskripsi',kind:'input'},
    {role:'female',pose:2,title:'Kirim laporan',text:'Setelah bagian lain selesai kamu isi, kirim laporan lewat tombol ini.',target:'#btnKirimLaporan',kind:'click'},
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
    root=document.createElement('div');root.id='fcGuide';root.innerHTML=`<div class="fc-guide-shade"></div><div class="fc-guide-hole" aria-hidden="true"></div><div class="fc-guide-mascot" aria-hidden="true"></div><section class="fc-guide-dialog" role="dialog" aria-modal="false" aria-labelledby="fcGuideTitle"><button class="fc-guide-close" aria-label="Tutup tutorial">×</button><span class="fc-guide-kicker">PANDUAN FINDCAMPUS</span><h2 id="fcGuideTitle"></h2><p></p><div class="fc-guide-dots"></div><div class="fc-guide-actions"><button class="fc-guide-skip">Lewati</button><button class="fc-guide-sound" type="button" aria-pressed="true">🔊</button><button class="fc-guide-next">Berikutnya <span>→</span></button></div></section>`;
    document.body.appendChild(root);audio=window.AudioContext?new AudioContext():null;
    q('.fc-guide-close').onclick=close;q('.fc-guide-skip').onclick=close;q('.fc-guide-sound').onclick=()=>{voice=!voice;q('.fc-guide-sound').setAttribute('aria-pressed',voice);q('.fc-guide-sound').textContent=voice?'🔊':'🔇';if(!voice)speechSynthesis?.cancel()};q('.fc-guide-next').onclick=next;
    window.addEventListener('resize',layout);window.addEventListener('scroll',layout,{passive:true});
  }
  function clearTarget(){if(!target)return;target.classList.remove('fc-guide-target');target.removeEventListener('click',onTarget,true);target.removeEventListener('input',onInput,true);target.removeEventListener('change',onInput,true);target=null}
  function onTarget(e){used=true;sound('success');root.classList.add('fc-guide-success');setTimeout(()=>root?.classList.remove('fc-guide-success'),500);if(index===2&&q('#filterPanel')&&!q('#filterPanel').classList.contains('open'))return;say('Bagus, fitur ini sudah dibuka.')}
  function onInput(e){if(String(e.target.value||'').trim().length){used=true;sound('success');q('.fc-guide-next').classList.add('ready');}}
  function visibleTarget(s){if(!s.target)return null;const candidates=all(s.target).filter(el=>el.getClientRects().length);return candidates.find(el=>!el.closest('[hidden]'))||null}
  function layout(){if(!root?.classList.contains('is-open'))return;const hole=q('.fc-guide-hole'),dialog=q('.fc-guide-dialog'),mascot=q('.fc-guide-mascot');if(!target){hole.style.cssText='display:none';dialog.style.left='50%';dialog.style.top='50%';dialog.style.transform='translate(-50%,-50%)';mascot.style.left='calc(50% - 230px)';mascot.style.top='calc(50% - 150px)';return}const r=target.getBoundingClientRect(),pad=8,x=Math.max(4,r.left-pad),y=Math.max(4,r.top-pad),w=Math.min(innerWidth-4,r.right+pad)-x,h=Math.min(innerHeight-4,r.bottom+pad)-y;hole.style.display='block';hole.style.left=x+'px';hole.style.top=y+'px';hole.style.width=w+'px';hole.style.height=h+'px';hole.style.borderRadius=getComputedStyle(target).borderTopLeftRadius||'10px';const above=y>230;dialog.style.left=Math.max(12,Math.min(innerWidth-432,x+w/2-210))+'px';dialog.style.top=(above?Math.max(14,y-190):Math.min(innerHeight-205,y+h+20))+'px';dialog.style.transform='none';const mx=Math.max(8,Math.min(innerWidth-200,x-165)),my=above?Math.max(8,y-220):Math.min(innerHeight-330,y+h+8);mascot.style.left=mx+'px';mascot.style.top=my+'px'}
  function bind(s){clearTarget();used=!s.kind;if(!s.target){layout();return}target=visibleTarget(s);if(!target){layout();return}target.classList.add('fc-guide-target');target.scrollIntoView({behavior:'smooth',block:'center'});setTimeout(()=>{target?.focus?.({preventScroll:true});layout()},260);if(s.kind==='click')target.addEventListener('click',onTarget,true);if(s.kind==='input'){target.addEventListener('input',onInput,true);target.addEventListener('change',onInput,true)}}
  function render(){const s=steps[index];root.dataset.role=s.role;root.style.setProperty('--pose',s.pose);q('.fc-guide-dialog h2').textContent=s.title;q('.fc-guide-dialog p').textContent=s.text;q('.fc-guide-dots').innerHTML=steps.map((_,i)=>`<i class="${i===index?'on':''}"></i>`).join('');q('.fc-guide-next').classList.toggle('ready',!s.kind);q('.fc-guide-next').innerHTML=index===steps.length-1?'Mulai menggunakan FindCampus <span>✓</span>':'Berikutnya <span>→</span>';sound('step');say(s.text);bind(s)}
  function open(n=0){ensure();index=n;root.classList.add('is-open');if(audio?.state==='suspended')audio.resume();render()}
  function close(){clearTarget();if(timer)clearTimeout(timer);if(window.speechSynthesis)speechSynthesis.cancel();root?.classList.remove('is-open');localStorage.setItem(KEY,'1')}
  function next(){const s=steps[index];if(s.kind&&!used){sound('error');root.classList.add('fc-guide-shake');say('Coba fitur yang sedang aku tunjuk dulu.');timer=setTimeout(()=>root?.classList.remove('fc-guide-shake'),400);return}if(index<steps.length-1){index++;render()}else close()}
  window.fcOpenTutorial=open;document.addEventListener('keydown',e=>{if(e.key==='Escape'&&root?.classList.contains('is-open'))close()});
  document.addEventListener('DOMContentLoaded',()=>{if(!q('.navbar'))return;const help=document.createElement('button');help.id='fcTutorialHelp';help.type='button';help.textContent='?';help.title='Buka tutorial';help.onclick=()=>open(0);document.body.appendChild(help);if(!localStorage.getItem(KEY)&&location.pathname.endsWith('beranda.html'))setTimeout(()=>open(0),700)});
})();
