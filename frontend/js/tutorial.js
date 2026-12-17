(function(){
  const KEY='findcampus_tutorial_seen_v1';
  const steps=[
    {role:'female',title:'Selamat datang di FindCampus!',text:'Aku Rani. Aku akan menemanimu mengenal fitur penting FindCampus.',focus:null,pos:0},
    {role:'male',title:'Cari barang dengan cepat',text:'Gunakan kolom pencarian dan filter untuk menemukan laporan barang hilang atau temuan.',focus:'#heroSearch',pos:1},
    {role:'female',title:'Buat laporan',text:'Kalau barangmu hilang atau menemukan barang, tekan tombol Buat Laporan dan isi detailnya.',focus:'#navBuat',pos:3},
    {role:'male',title:'Lihat laporanmu',text:'Menu Laporan Saya menyimpan laporan dan status prosesnya agar mudah dipantau.',focus:'[data-nav="riwayat"]',pos:2},
    {role:'female',title:'Chat dan serah terima',text:'Hubungi pengguna melalui Chat, lalu atur jadwal pengembalian barang dengan aman.',focus:'[aria-label="Chat"]',pos:4},
    {role:'male',title:'Selesai!',text:'Sekarang kamu siap menggunakan FindCampus. Tutorial ini bisa dibuka lagi dari tombol bantuan.',focus:null,pos:4}
  ];
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function ensure(){
    if(document.getElementById('fcTutorial'))return;
    const el=document.createElement('div'); el.id='fcTutorial'; el.innerHTML=`<div class="fc-tut-backdrop"></div><section class="fc-tut" role="dialog" aria-modal="true" aria-labelledby="fcTutTitle"><button class="fc-tut-close" aria-label="Tutup tutorial">×</button><div class="fc-tut-character" aria-hidden="true"></div><div class="fc-tut-copy"><span class="fc-tut-kicker">PANDUAN FIN目CAMPUS</span><h2 id="fcTutTitle"></h2><p></p><div class="fc-tut-progress"></div><div class="fc-tut-actions"><button class="fc-tut-skip">Lewati</button><button class="fc-tut-next">Berikutnya <span>→</span></button></div></div></section>`;
    document.body.appendChild(el); el.querySelector('.fc-tut-close').onclick=close; el.querySelector('.fc-tut-skip').onclick=close; el.querySelector('.fc-tut-next').onclick=next; el.querySelector('.fc-tut-backdrop').onclick=close;
    const help=document.createElement('button'); help.id='fcTutorialHelp'; help.type='button'; help.setAttribute('aria-label','Buka tutorial FindCampus'); help.textContent='?'; help.onclick=()=>open(0); document.body.appendChild(help);
  }
  let i=0;
  function open(n=0){ensure();i=n;document.getElementById('fcTutorial').classList.add('is-open');render();}
  function close(){const e=document.getElementById('fcTutorial');if(!e)return;e.classList.remove('is-open');document.querySelectorAll('.fc-tut-target').forEach(x=>x.classList.remove('fc-tut-target'));localStorage.setItem(KEY,'1');}
  function next(){if(i<steps.length-1){i++;render();}else close();}
  function render(){const s=steps[i],root=document.getElementById('fcTutorial');root.dataset.role=s.role; const ch=root.querySelector('.fc-tut-character');ch.style.setProperty('--pose',s.pos);root.querySelector('h2').textContent=s.title;root.querySelector('p').textContent=s.text;root.querySelector('.fc-tut-progress').innerHTML=steps.map((_,n)=>`<i class="${n===i?'on':''}"></i>`).join('');root.querySelector('.fc-tut-next').innerHTML=i===steps.length-1?'Mulai menggunakan FindCampus <span>✓</span>':'Berikutnya <span>→</span>';document.querySelectorAll('.fc-tut-target').forEach(x=>x.classList.remove('fc-tut-target'));if(s.focus){const target=document.querySelector(s.focus);if(target){target.classList.add('fc-tut-target');target.scrollIntoView({behavior:'smooth',block:'center'});}}}
  document.addEventListener('keydown',e=>{if(e.key==='Escape')close();if(e.key==='Enter'&&document.getElementById('fcTutorial')?.classList.contains('is-open'))next();});
  window.fcOpenTutorial=open;
  document.addEventListener('DOMContentLoaded',()=>{if(!document.querySelector('.navbar'))return;ensure();if(!localStorage.getItem(KEY)&&location.pathname.endsWith('beranda.html'))setTimeout(()=>open(),650);});
})();
