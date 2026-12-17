(function(){
  'use strict';
  const KEY='findcampus_tutorial_seen_v2';
  const steps=[
    {role:'female',title:'Hai! Aku Rani 👋',text:'Aku akan ikut bergerak dan memandumu. Kita coba langsung, ya?',focus:null,pose:0,action:null},
    {role:'male',title:'Coba cari barang',text:'Klik kolom pencarian, lalu ketik kata seperti “dompet”. Aku akan tahu kalau kamu berhasil.',focus:'#filterKeyword',pose:1,action:'input'},
    {role:'female',title:'Sekarang buat laporan',text:'Klik tombol Buat Laporan. Tombolnya akan membuka formulir laporan untukmu.',focus:'#navBuat',pose:1,action:'click'},
    {role:'male',title:'Pantau laporanmu',text:'Klik Laporan Saya. Di sana kamu bisa melihat status barang yang kamu laporkan.',focus:'[data-nav="riwayat"]',pose:2,action:'click'},
    {role:'female',title:'Ajak bicara pengguna lain',text:'Klik Chat untuk berkomunikasi tentang barang dan mengatur pengembaliannya.',focus:'[aria-label="Chat"]',pose:2,action:'click'},
    {role:'male',title:'Kamu sudah bisa!',text:'Aku dan Rani siap menemani kapan saja. Tekan tombol bantuan untuk mengulang tutorial.',focus:null,pose:3,action:null}
  ];
  let index=0, activeTarget=null, completed=false, speechTimer=null;
  const q=s=>document.querySelector(s);
  function ensure(){
    if(q('#fcTutorial'))return;
    const root=document.createElement('div'); root.id='fcTutorial'; root.innerHTML=`<svg class="fc-tut-shade" aria-hidden="true"><defs><mask id="fcTutMask"><rect width="100%" height="100%" fill="white"/><rect id="fcTutHole" fill="black" rx="14"/></mask></defs><rect width="100%" height="100%" fill="rgba(20,25,22,.72)" mask="url(#fcTutMask)"/></svg><div class="fc-tut-scene" aria-hidden="true"><div class="fc-tut-character"></div></div><section class="fc-tut-card" role="dialog" aria-modal="false" aria-labelledby="fcTutTitle"><button class="fc-tut-close" aria-label="Tutup tutorial">×</button><div class="fc-tut-copy"><span class="fc-tut-kicker">PANDUAN INTERAKTIF</span><h2 id="fcTutTitle"></h2><p></p><div class="fc-tut-progress"></div><div class="fc-tut-actions"><button class="fc-tut-skip">Lewati</button><button class="fc-tut-next">Coba sekarang <span>→</span></button></div></div></section><div class="fc-tut-ring" aria-hidden="true"></div>`;
    document.body.appendChild(root); root.querySelector('.fc-tut-close').onclick=close; root.querySelector('.fc-tut-skip').onclick=close; root.querySelector('.fc-tut-next').onclick=next;
    const help=document.createElement('button'); help.id='fcTutorialHelp'; help.type='button'; help.setAttribute('aria-label','Buka tutorial FindCampus'); help.textContent='?'; help.onclick=()=>open(0); document.body.appendChild(help);
  }
  function speak(text){if(!window.speechSynthesis)return;speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='id-ID';u.rate=.96;u.pitch=1.1;speechSynthesis.speak(u)}
  function typeBubble(text){clearInterval(speechTimer);const b=q('.fc-tut-bubble');b.textContent='';let n=0;speechTimer=setInterval(()=>{b.textContent=text.slice(0,++n);if(n>=text.length)clearInterval(speechTimer)},18)}
  function clearTarget(){if(activeTarget){activeTarget.classList.remove('fc-tut-target');activeTarget.removeEventListener('click',onTargetClick,true);activeTarget.removeEventListener('input',onTargetInput,true);activeTarget=null}}
  function onTargetClick(){completed=true;success()}
  function onTargetInput(e){if(e.target.value.trim().length>0){completed=true;success()}}
  function success(){const b=q('.fc-tut-next');b.classList.add('is-success');b.innerHTML='Bagus! Lanjut <span>→</span>';typeBubble('Mantap! Kamu berhasil mencoba fitur ini.');speak('Mantap! Kamu berhasil mencoba fitur ini.')}
  function positionGuide(){
    const root=q('#fcTutorial'), scene=q('.fc-tut-scene'), card=q('.fc-tut-card'), target=activeTarget;
    if(!target){scene.style.left='clamp(20px,8vw,130px)';scene.style.top='auto';scene.style.bottom='24px';card.style.left='50%';card.style.right='auto';card.style.top='50%';card.style.bottom='auto';card.style.transform='translate(-50%,-50%)';return}
    const r=target.getBoundingClientRect(), pad=16, x=Math.max(0,r.left-pad), y=Math.max(0,r.top-pad), w=Math.min(innerWidth,x+r.width+pad)-x, h=Math.min(innerHeight,y+r.height+pad)-y;
    const rx=Math.min(28,parseFloat(getComputedStyle(target).borderTopLeftRadius)||14), hole=q('#fcTutHole'), ring=q('.fc-tut-ring');hole.setAttribute('x',x);hole.setAttribute('y',y);hole.setAttribute('width',w);hole.setAttribute('height',h);hole.setAttribute('rx',rx);ring.style.left=`${x}px`;ring.style.top=`${y}px`;ring.style.width=`${w}px`;ring.style.height=`${h}px`;ring.style.borderRadius=`${rx}px`;
    const above=r.top>260; const cardTop=above?Math.max(16,r.top-188):Math.min(innerHeight-195,r.bottom+22); card.style.left=`${Math.max(14,Math.min(innerWidth-414,r.left+r.width/2-200))}px`;card.style.right='auto';card.style.top=`${cardTop}px`;card.style.bottom='auto';card.style.transform='none';
    const sx=Math.max(8,Math.min(innerWidth-170,r.left-155));const sy=above?Math.max(10,r.top-215):Math.min(innerHeight-340,r.bottom+8);scene.style.left=`${sx}px`;scene.style.top=`${sy}px`;scene.style.bottom='auto';
  }
  function bindTarget(s){clearTarget();completed=s.action===null;if(!s.focus){positionGuide();return}const target=q(s.focus);if(!target){positionGuide();return}activeTarget=target;target.classList.add('fc-tut-target');target.scrollIntoView({behavior:'smooth',block:'center'});requestAnimationFrame(()=>setTimeout(()=>{target.focus({preventScroll:true});positionGuide()},180));if(s.action==='click')target.addEventListener('click',onTargetClick,true);if(s.action==='input')target.addEventListener('input',onTargetInput,true)}
  function render(){const s=steps[index],root=q('#fcTutorial');root.dataset.role=s.role;root.querySelector('.fc-tut-character').style.setProperty('--pose',s.pose);root.querySelector('h2').textContent=s.title;root.querySelector('p').textContent=s.text;root.querySelector('.fc-tut-progress').innerHTML=steps.map((_,n)=>`<i class="${n===index?'on':''}"></i>`).join('');root.querySelector('.fc-tut-next').classList.remove('is-success');root.querySelector('.fc-tut-next').innerHTML=s.action?'Coba sekarang <span>→</span>':(index===steps.length-1?'Mulai menggunakan FindCampus <span>✓</span>':'Lanjut <span>→</span>');typeBubble(s.text);speak(s.text);bindTarget(s)}
  function open(n=0){ensure();index=n;q('#fcTutorial').classList.add('is-open');render()}
  function close(){clearTarget();clearInterval(speechTimer);if(window.speechSynthesis)speechSynthesis.cancel();const r=q('#fcTutorial');if(r)r.classList.remove('is-open');localStorage.setItem(KEY,'1')}
  function next(){const s=steps[index];if(s.action&&!completed){q('.fc-tut-card').classList.add('fc-tut-shake');setTimeout(()=>q('.fc-tut-card')?.classList.remove('fc-tut-shake'),400);typeBubble('Coba klik atau gunakan fitur yang aku tunjuk dulu, ya.');return}if(index<steps.length-1){index++;render()}else close()}
  window.addEventListener('resize',positionGuide); window.addEventListener('scroll',positionGuide,{passive:true}); document.addEventListener('keydown',e=>{if(e.key==='Escape'&&q('#fcTutorial')?.classList.contains('is-open'))close()}); window.fcOpenTutorial=open;
  document.addEventListener('DOMContentLoaded',()=>{if(!q('.navbar'))return;ensure();if(!localStorage.getItem(KEY)&&location.pathname.endsWith('beranda.html'))setTimeout(()=>open(),650)});
})();
