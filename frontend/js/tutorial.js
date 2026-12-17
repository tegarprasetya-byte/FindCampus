(function(){
  'use strict';
  const KEY='findcampus_guided_tutorial_v10';
  const q=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
  const steps=[
    {role:'female',pose:0,title:'Hai, aku Findy!',text:'Aku Findy, maskot FindCampus. Aku bakal temani kamu kenalan, yuk!',emote:'sparkle'},
    {role:'male',pose:1,title:'Cari barang',text:'Aku contohkan cari “jaket almamater”. Perhatikan caranya, ya.',target:'#filterKeyword',kind:'input',demo:'jaket almamater',emote:'music'},
    {role:'female',pose:1,title:'Buka Filter',text:'Aku buka Filter biar pencarianmu lebih terarah. Coba lihat pilihannya!',target:'#heroSearch [data-filter-toggle]',kind:'click',emote:'fire'},
    {role:'male',pose:2,title:'Atur pencarian',text:'Pilih lokasi dan jenis laporan di sini. Ini tips biar hasilnya lebih pas.',target:'#filterPanel',emote:'lamp'},
    {role:'female',pose:3,title:'Pilih kategori',text:'Kategori bantu kamu menemukan barang lebih cepat. Yuk, lihat daftarnya!',target:'#catStrip',emote:'lamp'},
    {role:'male',pose:1,title:'Buat laporan',text:'Aku buka formulir latihan buat kamu. Kita isi pakai data contoh, ya.',target:'#navBuat',kind:'click',emote:'fire'},
    {role:'female',pose:2,title:'Pilih jenis laporan',text:'Aku pilih jenis laporan sebagai contoh. Kamu boleh coba ubah pilihannya.',target:'#formBuatLaporan .radio-toggle-group',demo:'radio',emote:'question'},
    {role:'male',pose:1,title:'Nama barang',text:'Aku isi nama barang contoh. Kamu boleh coba ubah datanya setelah itu.',target:'#lapNama',kind:'input',demo:'Dompet kulit cokelat',emote:'music'},
    {role:'female',pose:2,title:'Kategori barang',text:'Aku pilih kategori untuk contoh ini. Coba lihat pilihannya, ya.',target:'#lapKategori',kind:'input',demo:'choice',emote:'lamp'},
    {role:'male',pose:3,title:'Waktu kejadian',text:'Aku isi waktu contoh supaya laporan lebih jelas. Kamu bisa sesuaikan nanti.',target:'#lapWaktu',kind:'input',demo:'date',emote:'lamp'},
    {role:'female',pose:1,title:'Area kampus',text:'Aku pilih area kampus sebagai contoh. Kamu boleh ganti lokasinya.',target:'#lapLokasi',kind:'input',demo:'choice',emote:'lamp'},
    {role:'male',pose:1,title:'Detail lokasi',text:'Aku tambahkan patokan lokasi. Contohnya dekat Kantin Fakultas Teknik.',target:'#lapDetailLokasi',kind:'input',demo:'Dekat Kantin Fakultas Teknik',emote:'music'},
    {role:'female',pose:3,title:'Ciri-ciri barang',text:'Aku tulis ciri khas barangnya. Detail kecil bantu orang mengenalinya.',target:'#lapDeskripsi',kind:'input',demo:'Dompet cokelat dengan gantungan kunci kecil.',emote:'question'},
    {role:'male',pose:2,title:'Foto barang',text:'Kamu bisa unggah sampai tiga foto. Untuk latihan ini, kita lewati dulu.',target:'#formBuatLaporan .upload-dropzone',emote:'lamp'},
    {role:'female',pose:1,title:'Latihan selesai',text:'Aku tutup formulir latihannya. Tenang, tidak ada laporan yang terkirim.',target:'#modalLaporan .btn-outline',kind:'click',emote:'sparkle'},
    {role:'male',pose:2,title:'Laporan Saya',text:'Pantau laporan dan statusnya lewat menu ini. Coba lihat, ya.',target:'[data-nav="riwayat"]',emote:'lamp'},
    {role:'female',pose:1,title:'Chat',text:'Kamu bisa ngobrol dengan pelapor atau penemu lewat Chat. Yuk, lanjut!',target:'.fc-rail-link[aria-label="Chat"]',emote:'music'},
    {role:'male',pose:2,title:'Serah terima',text:'Atur jadwal pengembalian setelah klaim diterima. QR bantu verifikasi serah terima.',target:'.fc-rail-link[aria-label="Jadwal Serah Terima"]',emote:'lamp'},
    {role:'female',pose:3,title:'Notifikasi',text:'Cek kabar status, klaim, dan pesan di sini. Jangan sampai terlewat, ya!',target:'#bellMount .bell-btn, #bellMount button',emote:'question'},
    {role:'female',pose:4,title:'Kamu siap!',text:'Hore, sekarang kamu siap pakai FindCampus! Tekan tanda tanya kalau butuh panduan lagi.',emote:'celebrate'}
  ];
  let root,index=0,target=null,used=false,timer=null,audio=null,voice=true,auto=false,autoTimer=0,idleTimer=0,resizeObserver=null,layoutQueued=false,isDemoForm=false,motion=null,stepEpoch=0,example=null,exampleTimer=0,searchBeforeDemo=null,nextUnlocked=false,nextUnlockTimer=0;
  // Louder, distinct sound families: realistic short key clicks for input,
  // softer character blips for dialog, a whoosh for motion and chimes for success.
  function sound(type){
    if(!voice || window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    unlockAudio();
    if(!audio||audio.state!=='running')return;
    try{
      const ctx=audio,now=ctx.currentTime;
      if(type==='typing'){
        const buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.036),ctx.sampleRate);
        const samples=buffer.getChannelData(0);
        for(let i=0;i<samples.length;i++){
          const decay=Math.pow(1-i/samples.length,3);
          samples[i]=(Math.random()*2-1)*decay;
        }
        const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
        source.buffer=buffer;filter.type='bandpass';filter.frequency.value=1800+Math.random()*700;filter.Q.value=.65;
        gain.gain.setValueAtTime(.085,now);
        gain.gain.linearRampToValueAtTime(.12,now+.004);
        gain.gain.exponentialRampToValueAtTime(.0001,now+.034);
        source.connect(filter).connect(gain).connect(ctx.destination);
        source.start(now);source.stop(now+.037);
        return;
      }
      const notes=type==='success'?[523,659,784]:
        type==='move'?[320,480]:type==='error'?[220,165]:
        type==='press'?[530,740]:type==='talk'?[520+Math.random()*110]:
        type==='idle'?[360]:[510];
      const peak=type==='talk'?.055:
        type==='success'?.12:type==='error'?.12:type==='press'?.14:
        type==='move'?.10:type==='idle'?.06:.09;
      const duration=type==='talk'?.055:type==='move'?.16:.18;
      notes.forEach((freq,i)=>{
        const t=now+i*.065,osc=ctx.createOscillator(),gain=ctx.createGain();
        osc.type=type==='error'?'triangle':type==='press'?'square':'sine';
        osc.frequency.setValueAtTime(freq,t);
        if(type==='move')osc.frequency.exponentialRampToValueAtTime(freq*1.18,t+.12);
        gain.gain.setValueAtTime(.0001,t);
        gain.gain.exponentialRampToValueAtTime(peak,t+.009);
        gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);osc.stop(t+duration+.005);
      });
    }catch(e){}
  }
  // EventArt-style voices are short synthesized bleeps synchronized to typed text.
  function say(_text){ /* spoken TTS intentionally replaced with rhythmic character SFX */ }
  function ensure(){
    if(root)return;
    root=document.createElement('div');root.id='fcGuide';
    root.innerHTML="\n  <svg class=\"fc-guide-shade\" aria-hidden=\"true\" preserveAspectRatio=\"none\"><defs><mask id=\"fcGuideMask\" maskUnits=\"userSpaceOnUse\"><rect id=\"fcGuideMaskBase\" fill=\"white\"/><rect class=\"fc-guide-hole\" fill=\"black\" rx=\"12\"/></mask></defs><rect class=\"fc-guide-shade-fill\" fill=\"rgba(12,19,14,.78)\" mask=\"url(#fcGuideMask)\"/></svg>\n  <div class=\"fc-guide-guard fc-guide-guard-top\"></div><div class=\"fc-guide-guard fc-guide-guard-bottom\"></div>\n  <div class=\"fc-guide-guard fc-guide-guard-left\"></div><div class=\"fc-guide-guard fc-guide-guard-right\"></div>\n  <div class=\"fc-guide-outline\" aria-hidden=\"true\"></div><div class=\"fc-guide-pointer\" aria-hidden=\"true\">☝</div>\n  <div class=\"fc-guide-mascot\" aria-hidden=\"true\"><span class=\"fc-guide-bubble\">Halo!</span><span class=\"fc-guide-emote\">✦</span></div>\n  <section class=\"fc-guide-dialog\" role=\"dialog\" aria-modal=\"false\" aria-labelledby=\"fcGuideTitle\">\n    <div class=\"fc-guide-head\"><span class=\"fc-guide-brand\">FindCampus <small class=\"fc-guide-name\">Rani</small></span>\n      <div class=\"fc-guide-controls\"><button type=\"button\" class=\"fc-guide-auto\" aria-pressed=\"false\">▶ Auto</button><button type=\"button\" class=\"fc-guide-sound\" aria-pressed=\"true\">♫ Suara aktif</button><button type=\"button\" class=\"fc-guide-skip\">Lewati</button><button type=\"button\" class=\"fc-guide-close\" aria-label=\"Tutup tutorial\">×</button></div>\n    </div>\n    <h2 id=\"fcGuideTitle\"></h2><p class=\"fc-guide-story\"></p><div class=\"fc-guide-feedback\" aria-live=\"polite\"></div>\n    <div class=\"fc-guide-footer\"><div class=\"fc-guide-progress\"><div class=\"fc-guide-progress-fill\"></div></div><button type=\"button\" class=\"fc-guide-next\">Lanjut <span>→</span></button></div>\n  </section>";
    document.body.appendChild(root);
    root.querySelector('.fc-guide-mascot').insertAdjacentHTML('afterbegin',"<svg class=\"fc-mascot-svg\" viewBox=\"0 0 240 310\" xmlns=\"http://www.w3.org/2000/svg\" role=\"presentation\">\n<defs>\n <linearGradient id=\"fcPinShade\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop stop-color=\"#617247\"/><stop offset=\".55\" stop-color=\"#344A2C\"/><stop offset=\"1\" stop-color=\"#263B29\"/></linearGradient>\n <linearGradient id=\"fcFaceCream\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop stop-color=\"#FFF9E7\"/><stop offset=\"1\" stop-color=\"#F5E9CA\"/></linearGradient>\n <filter id=\"fcMascotSoft\"><feGaussianBlur stdDeviation=\"2.4\"/></filter>\n</defs>\n<ellipse class=\"fc-mascot-shadow\" cx=\"120\" cy=\"290\" rx=\"57\" ry=\"9\" fill=\"#000\" opacity=\".26\" filter=\"url(#fcMascotSoft)\"/>\n<g class=\"fc-mascot-legs\">\n <path d=\"M91 222 L85 264\" stroke=\"#F8ECCF\" stroke-width=\"18\" stroke-linecap=\"round\"/>\n <path d=\"M147 223 L154 264\" stroke=\"#F8ECCF\" stroke-width=\"18\" stroke-linecap=\"round\"/>\n <path d=\"M64 269 Q62 251 81 253 Q98 255 104 269 Q105 280 89 282 L72 282 Q62 280 64 269\" fill=\"#4A603A\" stroke=\"#273A2C\" stroke-width=\"4\"/>\n <path d=\"M139 268 Q148 248 164 253 Q183 260 180 276 Q168 283 147 281 Q136 279 139 268\" fill=\"#4A603A\" stroke=\"#273A2C\" stroke-width=\"4\"/>\n <path d=\"M65 272 L99 273 M142 272 L177 275\" stroke=\"#EBD8A5\" stroke-width=\"5\" stroke-linecap=\"round\"/>\n</g>\n<g class=\"fc-mascot-arm fc-mascot-arm-left\">\n <path d=\"M60 157 C43 170 25 160 16 143\" fill=\"none\" stroke=\"#2B4031\" stroke-width=\"20\" stroke-linecap=\"round\"/>\n <path d=\"M60 157 C43 170 25 160 16 143\" fill=\"none\" stroke=\"#F7E8C6\" stroke-width=\"13\" stroke-linecap=\"round\"/>\n <path class=\"fc-mascot-glove\" d=\"M14 146 C3 139 1 129 5 122 Q8 119 14 124 L9 110 Q10 105 15 108 L22 121 L22 105 Q24 98 29 102 L31 123 L38 116 Q44 115 44 121 L36 137 Q29 155 14 146\" fill=\"#FFFDF5\" stroke=\"#526143\" stroke-width=\"3\" stroke-linejoin=\"round\"/>\n</g>\n<g class=\"fc-mascot-arm fc-mascot-arm-right\">\n <path d=\"M178 159 C197 163 208 155 218 139\" fill=\"none\" stroke=\"#2B4031\" stroke-width=\"20\" stroke-linecap=\"round\"/>\n <path d=\"M178 159 C197 163 208 155 218 139\" fill=\"none\" stroke=\"#F7E8C6\" stroke-width=\"13\" stroke-linecap=\"round\"/>\n <path class=\"fc-mascot-glove\" d=\"M213 135 Q218 127 228 120 L239 115 Q243 111 238 108 Q236 106 232 108 L220 113 L224 101 Q223 95 218 97 L209 119 L199 116 Q194 119 198 126 Q204 137 213 135\" fill=\"#FFFDF5\" stroke=\"#526143\" stroke-width=\"3\" stroke-linejoin=\"round\"/>\n</g>\n<g class=\"fc-mascot-body\">\n <path d=\"M120 38 C70 38 35 73 35 122 C35 170 73 221 120 258 C167 221 205 170 205 122 C205 73 170 38 120 38Z\" fill=\"url(#fcPinShade)\" stroke=\"#263A27\" stroke-width=\"7\" stroke-linejoin=\"round\"/>\n <path d=\"M41 150 Q120 204 200 148\" fill=\"none\" stroke=\"#D5A744\" stroke-width=\"10\" opacity=\".95\"/>\n <path d=\"M60 173 Q120 218 177 174\" fill=\"none\" stroke=\"#9D782D\" stroke-width=\"3\" opacity=\".65\"/>\n <ellipse cx=\"120\" cy=\"122\" rx=\"73\" ry=\"68\" fill=\"url(#fcFaceCream)\" stroke=\"#D9C8A0\" stroke-width=\"2.4\"/>\n <g class=\"fc-mascot-brows\" fill=\"none\" stroke=\"#4B3B2B\" stroke-width=\"4.8\" stroke-linecap=\"round\">\n  <path d=\"M74 89 Q87 78 100 87\"/><path d=\"M141 87 Q155 78 167 89\"/>\n </g>\n <g class=\"fc-mascot-eyes\">\n   <g class=\"fc-eye-left\"><ellipse cx=\"88\" cy=\"113\" rx=\"10\" ry=\"17\" fill=\"#2D2923\"/><ellipse cx=\"84\" cy=\"107\" rx=\"3.8\" ry=\"5.8\" fill=\"#FFF\"/></g>\n   <g class=\"fc-eye-right\"><ellipse cx=\"151\" cy=\"113\" rx=\"10\" ry=\"17\" fill=\"#2D2923\"/><ellipse cx=\"147\" cy=\"107\" rx=\"3.8\" ry=\"5.8\" fill=\"#FFF\"/></g>\n </g>\n <ellipse cx=\"72\" cy=\"139\" rx=\"10\" ry=\"5.4\" fill=\"#F9B78C\" opacity=\".75\"/>\n <ellipse cx=\"169\" cy=\"139\" rx=\"10\" ry=\"5.4\" fill=\"#F9B78C\" opacity=\".75\"/>\n <path class=\"fc-mascot-mouth-smile\" d=\"M101 143 Q120 162 138 143\" fill=\"none\" stroke=\"#473228\" stroke-width=\"5\" stroke-linecap=\"round\"/>\n <path class=\"fc-mascot-mouth-talk\" d=\"M105 144 Q120 136 136 144 Q139 159 121 165 Q104 161 105 144Z\" fill=\"#A95246\" stroke=\"#5A352F\" stroke-width=\"3\"/>\n <ellipse class=\"fc-mascot-mouth-surprise\" cx=\"121\" cy=\"151\" rx=\"9\" ry=\"13\" fill=\"#A95246\" stroke=\"#5A352F\" stroke-width=\"3\"/>\n <path class=\"fc-mascot-bagstrap\" d=\"M158 172 Q185 186 185 211\" fill=\"none\" stroke=\"#D6AA4B\" stroke-width=\"6\" />\n <rect x=\"158\" y=\"194\" width=\"46\" height=\"40\" rx=\"9\" fill=\"#334936\" stroke=\"#1D332A\" stroke-width=\"4\" transform=\"rotate(10 181 214)\"/>\n <circle cx=\"182\" cy=\"209\" r=\"10\" fill=\"none\" stroke=\"#D6AA4B\" stroke-width=\"5\"/><path d=\"M188 215 L196 223\" stroke=\"#D6AA4B\" stroke-width=\"5\" stroke-linecap=\"round\"/>\n <path d=\"M78 198 L111 221 L143 198\" fill=\"none\" stroke=\"#FAEFDB\" stroke-width=\"6\" opacity=\".7\"/>\n</g>\n<g class=\"fc-mascot-hat\">\n <path d=\"M66 39 Q120 12 177 39 L172 52 Q120 39 70 51Z\" fill=\"#30432F\" stroke=\"#192E22\" stroke-width=\"5\"/>\n <path d=\"M50 31 L120 7 L191 31 L121 56Z\" fill=\"#3B5031\" stroke=\"#22362A\" stroke-width=\"5\" stroke-linejoin=\"round\"/>\n <path d=\"M119 7 L176 25\" fill=\"none\" stroke=\"#748354\" stroke-width=\"3\" opacity=\".7\"/>\n <path class=\"fc-mascot-tassel\" d=\"M175 28 C188 47 176 55 181 68\" fill=\"none\" stroke=\"#D9AB45\" stroke-width=\"5\" stroke-linecap=\"round\"/>\n <path d=\"M176 67 L187 67 L189 80 L174 80Z\" fill=\"#D9AB45\"/>\n</g>\n<g class=\"fc-mascot-stars\" fill=\"#E1B953\"><path d=\"M208 56 L213 66 L223 71 L213 76 L208 86 L204 75 L194 71 L205 66Z\"/><path d=\"M24 73 L27 80 L34 83 L27 87 L24 95 L21 87 L14 83 L21 79Z\"/></g>\n<g class=\"fc-mascot-zzz\" fill=\"#FFF0BA\" font-weight=\"900\" font-size=\"19\"><text x=\"191\" y=\"77\">Z</text><text x=\"206\" y=\"54\" font-size=\"14\">z</text></g>\n</svg>");
    motion=window.FindCampusMotion?.create(root,queueLayout)||null;
    q('.fc-guide-close').onclick=close;
    q('.fc-guide-skip').onclick=close;
    q('.fc-guide-next').onclick=next;
    q('.fc-guide-sound').onclick=()=>{
      unlockAudio();voice=!voice;
      q('.fc-guide-sound').setAttribute('aria-pressed',String(voice));
      q('.fc-guide-sound').textContent=voice?'♫ Suara aktif':'♫ Suara';
      if(voice)sound('step');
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
    if(!auto||!root?.classList.contains('is-open')||index>=steps.length-1||!used||example)return;
    const epoch=stepEpoch;
    autoTimer=setTimeout(()=>{
      if(auto&&root?.classList.contains('is-open')&&epoch===stepEpoch&&used&&!example)next();
    },1900);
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
    if(!root?.classList.contains('is-open')||used)return;
    const epoch=stepEpoch;
    idleTimer=setTimeout(()=>{
      if(epoch!==stepEpoch||!root?.classList.contains('is-open')||used)return;
      root.dataset.mood='thinking';root.dataset.gesture='thinking';
      q('.fc-guide-bubble').textContent='Hmm, aku tunggu kamu~';
      showEmote('question');
      sound('idle');
      idleTimer=setTimeout(()=>{
        if(epoch!==stepEpoch||!root?.classList.contains('is-open')||used)return;
        root.dataset.mood='sleepy';root.dataset.gesture='thinking';
        q('.fc-guide-bubble').textContent='Huaaah... santai saja~';
        showEmote('sleepy');
        sound('idle');
      },19000);
    },6000);
  }
  function endDemo(){
    if(isDemoForm){
      if(typeof window.closeModalLaporan==='function')window.closeModalLaporan();
      document.getElementById('formBuatLaporan')?.reset();
      isDemoForm=false;
    }
  }

  // Tutorial-only demonstration: Findy fills all example fields itself.
  // No synthetic input/change/submit event is dispatched, so demonstration
  // cannot create a report or trigger live catalog searches.
  function stopExample(restore=false){
    clearTimeout(exampleTimer);
    if(!example)return;
    const state=example;
    example=null;
    if(state.el?.isConnected){
      state.el.classList.remove('fc-guide-example');
      state.el.removeAttribute('data-fc-demo-active');
      if(restore && state.el.value===state.shown)state.el.value=state.original;
    }
    if(root)root.dataset.demo='off';
  }
  function completeExample(message='Contoh selesai. Kamu boleh coba ubah, atau tekan Lanjut.'){
    stopExample(false);
    used=true;
    clearTimeout(idleTimer);
    q('.fc-guide-next').setAttribute('aria-disabled','false');
    q('.fc-guide-next').classList.add('ready');
    refreshNextLabel();
    q('.fc-guide-feedback').textContent=message;
    root.dataset.demo='done';
    root.dataset.mood='success';
    root.dataset.gesture='celebrate';
    showEmote('sparkle');
    q('.fc-guide-bubble').textContent='Selesai! Kamu boleh coba ubah datanya, atau lanjut.';
    motion?.press();sound('success');
    const epoch=stepEpoch;
    setTimeout(()=>{
      if(stepEpoch!==epoch || !root?.classList.contains('is-open'))return;
      root.dataset.mood='waiting';
      root.dataset.gesture='idle';
      scheduleAuto();
    },900);
  }
  function beginExample(field,value){
    stopExample(false);
    if(!root?.classList.contains('is-open')||!field||!field.isConnected||
       !field.matches('input:not([type="file"]),textarea'))return false;
    const epoch=stepEpoch,chars=Array.from(String(value));
    const state={el:field,original:field.value,shown:''};
    example=state;
    if(field.id==='filterKeyword' && searchBeforeDemo===null)searchBeforeDemo=field.value;
    root.dataset.demo='typing';
    root.dataset.mood='talking';
    root.dataset.gesture='typing';
    q('.fc-guide-feedback').textContent='Perhatikan tangan Findy dan contoh yang sedang diketik...';
    q('.fc-guide-bubble').textContent='Lihat caraku mengetik!';
    field.classList.add('fc-guide-example');
    field.setAttribute('data-fc-demo-active','true');
    let offset=0;
    const tick=()=>{
      if(example!==state||epoch!==stepEpoch||!root?.classList.contains('is-open')||!field.isConnected)return;
      state.shown=chars.slice(0,offset).join('');
      field.value=state.shown;
      if(offset>0)sound('typing');
      if(offset>=chars.length){
        exampleTimer=setTimeout(()=>completeExample(),400);
        return;
      }
      offset++;
      exampleTimer=setTimeout(tick,75);
    };
    exampleTimer=setTimeout(tick,250);
    return true;
  }
  function demoSelect(field,mode){
    stopExample(false);
    const epoch=stepEpoch;
    root.dataset.demo='choosing';
    root.dataset.mood='talking';
    root.dataset.gesture='point';
    q('.fc-guide-feedback').textContent='Aku memilih contoh di kolom yang disorot...';
    const choose=(tries=0)=>{
      if(epoch!==stepEpoch||!root?.classList.contains('is-open')||target!==field)return;
      if(mode==='date'){
        const d=new Date(Date.now()-86400000);
        const pad=n=>String(n).padStart(2,'0');
        const val=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'T'+pad(d.getHours())+':'+pad(d.getMinutes());
        field.value=val;
      }else if(mode==='radio'){
        const radio=field.querySelector('input[type="radio"][value="hilang"]') || field.querySelector('input[type="radio"]');
        if(radio)radio.checked=true;
      }else if(field.tagName==='SELECT'){
        const option=Array.from(field.options).find(o=>o.value && !o.disabled);
        if(option)field.value=option.value;
        else if(tries<12){exampleTimer=setTimeout(()=>choose(tries+1),180);return}
      }
      completeExample(field.tagName==='SELECT' && !field.value
        ?'Daftar pilihan belum tersedia, tetapi kamu bisa lanjut ke penjelasan berikutnya.'
        :'Findy sudah memilih contoh. Tekan Lanjut.');
    };
    exampleTimer=setTimeout(()=>choose(),600);
    return true;
  }
  function demoClick(s,el){
    const epoch=stepEpoch;
    root.dataset.demo='clicking';
    root.dataset.mood='talking';
    root.dataset.gesture='point';
    q('.fc-guide-feedback').textContent='Aku contohkan cara menekan tombol ini...';
    exampleTimer=setTimeout(()=>{
      if(!root?.classList.contains('is-open')||epoch!==stepEpoch||target!==el||used)return;
      // Only harmless UI buttons are demonstrated; never click Submit or links.
      if(s.target==='#heroSearch [data-filter-toggle]'){
        if(document.getElementById('filterPanel')?.classList.contains('open')){
          completeExample('Panel Filter sudah terbuka. Tekan Lanjut.');
          return;
        }
      }else if(s.target==='#navBuat'){
        if(document.getElementById('modalLaporan')?.classList.contains('active')){
          isDemoForm=true;
          completeExample('Form contoh sudah terbuka. Tekan Lanjut.');
          return;
        }
      }
      if(!['#heroSearch [data-filter-toggle]','#navBuat','#modalLaporan .btn-outline'].includes(s.target))return;
      motion?.press();sound('press');
      el.click();
      if(s.target==='#modalLaporan .btn-outline')isDemoForm=true;
      exampleTimer=setTimeout(()=>{
        if(epoch!==stepEpoch||!root?.classList.contains('is-open'))return;
        if(!used)completeExample('Findy telah memperagakan tombol ini. Tekan Lanjut.');
      },460);
    },700);
  }
  function clearTarget(){stopExample(false);motion?.follow(null);if(!target)return;target.classList.remove('fc-guide-target');target.removeEventListener('click',onTarget,true);target.removeEventListener('input',onInput,true);target.removeEventListener('change',onInput,true);if(resizeObserver)resizeObserver.disconnect();target=null}
  function typeInto(element,text,delay=24,done=()=>{}){
    clearTimeout(element._fcTypeTimer);
    const version=(element._fcTypeVersion||0)+1;
    element._fcTypeVersion=version;
    const chars=Array.from(String(text));
    const story=element.classList.contains('fc-guide-story');
    let seen=element,remaining=null,i=0;
    element.textContent='';
    if(story){
      seen=document.createElement('span');
      remaining=document.createElement('span');
      remaining.className='fc-guide-invisible-remainder';
      remaining.setAttribute('aria-hidden','true');
      element.append(seen,remaining);
      element.setAttribute('aria-label',text);
    }
    element.classList.add('is-typing');
    const update=()=>{
      seen.textContent=chars.slice(0,i).join('');
      if(remaining)remaining.textContent=chars.slice(i).join('');
    };
    update();
    const tick=()=>{
      if(!root?.classList.contains('is-open')||element._fcTypeVersion!==version)return;
      if(i>=chars.length){element.classList.remove('is-typing');done();return}
      const char=chars[i++];
      update();
      if(story && i%3===1 && /[\p{L}\d]/u.test(char))sound('talk');
      element._fcTypeTimer=setTimeout(tick,/[,.!?]/.test(char)?delay*5:delay);
    };
    tick();
  }
  function mascotTalk(message,mood='talking',speak=false){
    root.dataset.mood=mood;const bubble=q('.fc-guide-bubble');
    if(bubble.textContent!==message)typeInto(bubble,message,20,()=>{if(mood==='talking'||mood==='listening')root.dataset.mood='waiting'});
    if(speak)say(message);
  }
  function mascotAngry(message='Eits, tombol yang kutunjuk belum kepencet! 😤'){
    if(!root?.classList.contains('is-open'))return;
    clearTimeout(idleTimer);
    root.dataset.mood='angry';root.dataset.gesture='angry';
    showEmote('angry');
    mascotTalk(message,'angry');sound('error');
    q('.fc-guide-feedback').textContent='Coba tombol yang sedang disorot, lalu kita lanjut.';
    root.classList.add('fc-guide-angry');
    setTimeout(()=>root?.classList.remove('fc-guide-angry'),700);
  }
  function showEmote(name='sparkle'){
    const glyph={sparkle:'✨',music:'🎵',fire:'🔥',question:'❓',lamp:'💡',celebrate:'✨',wave:'✨',sleepy:'💤',angry:'😤'};
    const el=q('.fc-guide-emote');el.textContent=glyph[name]||name||glyph.sparkle;
    el.classList.remove('is-pop');void el.offsetWidth;el.classList.add('is-pop');
  }
  function refreshNextLabel(){
    const busy=q('.fc-guide-story')?.classList.contains('is-typing')||!!example||!used;
    q('.fc-guide-next').innerHTML=index===steps.length-1&&!busy?'Mulai Gunakan FindCampus ✓':busy?'Percepat <span>»</span>':'Lanjut <span>→</span>';
  }
  function onTarget(){
    const pressedEpoch=stepEpoch;
    if(used)return;
    motion?.press();sound('press');
    setTimeout(()=>{
      if(pressedEpoch!==stepEpoch||!root?.classList.contains('is-open'))return;
      const s=steps[index];
      if(s.target==='#navBuat'&&document.getElementById('modalLaporan')?.classList.contains('active'))isDemoForm=true;
      if(s.target?.includes('filter-toggle')&&!document.getElementById('filterPanel')?.classList.contains('open')){mascotAngry('Aduh, Filter-nya belum kebuka! Coba klik tombolnya lagi 😤');return;}
      if(s.target==='#navBuat'&&!document.getElementById('modalLaporan')?.classList.contains('active')){mascotAngry('Eh, formulirnya belum muncul. Coba tombol Buat Laporan sekali lagi 😤');return;}
      used=true;unlockAudio();sound('success');
      root.classList.add('fc-guide-success');
      root.dataset.mood='success';root.dataset.gesture='celebrate';
      showEmote('sparkle');
      q('.fc-guide-bubble').textContent='Yeay! Kamu berhasil!';
      q('.fc-guide-next').classList.add('ready');
      q('.fc-guide-next').setAttribute('aria-disabled','false');
      refreshNextLabel();
      q('.fc-guide-feedback').textContent='Berhasil! Lihat hasilnya, lalu tekan Lanjut.';
      scheduleAuto();
      clearTimeout(idleTimer);
      setTimeout(()=>{root?.classList.remove('fc-guide-success');if(root)root.dataset.mood='waiting';if(root)root.dataset.gesture='idle'},1050);
    },110);
  }

  // Practice inputs must be filled by the user before advancing.
  function inputRule(el){
    if(!el)return 1;
    if(el.tagName==='SELECT'||el.type==='datetime-local')return 1;
    if(el.id==='filterKeyword')return 2;
    if(el.id==='lapNama'||el.id==='lapDetailLokasi')return 3;
    if(el.id==='lapDeskripsi')return 12;
    return 1;
  }
  function onInput(event){
    if(!root?.classList.contains('is-open')||!target||event.target!==target)return;
    if(example?.el===target)return; // ignore events while Findy is demonstrating
    const value=String(target.value||'').trim();
    const count=Array.from(value).length;
    const kind=target.tagName==='SELECT'||target.type==='datetime-local'?'choice':'text';
    const valid=(target.checkValidity?.()??true)&&count>=inputRule(target);
    const wasUsed=used;
    used=valid;refreshNextLabel();
    q('.fc-guide-next').setAttribute('aria-disabled',String(!valid));
    q('.fc-guide-next').classList.toggle('ready',valid);
    q('.fc-guide-feedback').textContent=valid
      ? 'Bagus! Kamu sudah mengisi bagian ini. Tekan Lanjut untuk melanjutkan.'
      : kind==='choice'?'Pilih opsi yang sesuai pada kolom yang disorot.':
        count?'Sudah '+count+' karakter. Isi sedikit lagi, ya.':'Silakan isi kolom yang sedang disorot.';
    if(valid&&!wasUsed){
      motion?.press();
      clearTimeout(idleTimer);
      unlockAudio();sound('success');
      root.dataset.mood='success';
      root.dataset.gesture='celebrate';
      showEmote('sparkle');
      mascotTalk('Yeay! Kamu berhasil!','success');
      root.classList.add('fc-guide-success');
      setTimeout(()=>{
        if(!root?.classList.contains('is-open')||target!==event.target)return;
        root.classList.remove('fc-guide-success');
        root.dataset.mood='waiting';
        root.dataset.gesture='idle';
      },950);
    }else if(!valid){
      root.dataset.mood='listening';
      root.dataset.gesture='typing';
      if(!wasUsed)startIdle();
    }else if(count%4===0&&count>0){
      sound('tick');
    }
  }
  function visibleTarget(s){if(!s.target)return null;return all(s.target).find(e=>e.getClientRects().length&&!e.closest('[hidden]')&&getComputedStyle(e).visibility!=='hidden')||null}
  function layout(){
    if(!root?.classList.contains('is-open'))return;
    const dialog=q('.fc-guide-dialog');
    const dw=dialog.offsetWidth,dh=dialog.offsetHeight;
    const W=innerWidth,H=innerHeight;
    let dx=(W-dw)/2,dy=H-dh-16;
    if(!target||!target.isConnected||!target.getClientRects().length){
      dialog.style.left=Math.max(8,dx)+'px';
      dialog.style.top=Math.max(8,dy)+'px';
      motion?.moveTo(Math.max(8,W/2-95),Math.max(12,Math.min(H*.22,H-dh-255)),W/2,H*.42);
      return;
    }
    const r=target.getBoundingClientRect(), pad=9;
    const x=Math.max(4,r.left-pad),y=Math.max(4,r.top-pad),
      w=Math.max(0,Math.min(W-4,r.right+pad)-x),
      h=Math.max(0,Math.min(H-4,r.bottom+pad)-y);
    if(y+h>dy-10 && y<dy+dh+10)dy=16;
    if(y<dy+dh+10 && y+h>dy-10)dy=y>H/2?16:H-dh-16;
    if(y<dy+dh+10 && y+h>dy-10 && W>880){
      const sideWidth=Math.min(530,Math.max(300,Math.max(x,W-x-w)-24));
      if(sideWidth>300){
        dialog.style.width=sideWidth+'px';
        dx=(x>W-x-w)?14:W-sideWidth-14;
        dy=Math.max(12,Math.min(H-dh-12,y));
      }
    }else dialog.style.width='';
    dialog.style.left=Math.max(8,dx)+'px';
    dialog.style.top=Math.max(8,dy)+'px';
    const mw=Math.max(118,Math.min(215,W*.15)),mh=mw*310/240;
    const options=[
      {x:r.right+25,y:r.top-mh*.48},
      {x:r.left-mw-25,y:r.top-mh*.48},
      {x:r.left+r.width/2-mw/2,y:r.top-mh-30},
      {x:r.left+r.width/2-mw/2,y:r.bottom+20}
    ];
    const panel={left:dx,top:dy,right:dx+dialog.offsetWidth,bottom:dy+dialog.offsetHeight};
    const intersect=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*
      Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));
    let best=null;
    options.forEach((o,i)=>{
      const px=Math.max(8,Math.min(W-mw-8,o.x)),py=Math.max(8,Math.min(H-mh-8,o.y));
      const box={left:px,top:py,right:px+mw,bottom:py+mh};
      const penalty=intersect(box,{left:x,top:y,right:x+w,bottom:y+h})*3.2+
        intersect(box,panel)*3.6+
        (Math.abs(px-o.x)+Math.abs(py-o.y))*4+i*18;
      if(!best||penalty<best.penalty)best={x:px,y:py,penalty};
    });
    motion?.moveTo(best.x,best.y,x+w/2,y+h/2);
  }
  function bind(s){
    clearTarget();used=!(s.kind||s.demo==='radio');
    const feedback=q('.fc-guide-feedback'),nextButton=q('.fc-guide-next');
    feedback.textContent=used?'Tekan Lanjut untuk melihat fitur berikutnya.':'Findy akan memperagakan fitur ini, lalu tombol Lanjut aktif.';
    nextButton.setAttribute('aria-disabled',String(!used));
    nextButton.classList.toggle('ready',used);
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
    motion?.follow(target);
    if(s.kind==='click')target.addEventListener('click',onTarget,true);
    if(s.kind==='input'){
      target.addEventListener('input',onInput,true);
      target.addEventListener('change',onInput,true);
      if(String(target.value||'').trim()&&inputRule(target)<=String(target.value).trim().length)onInput({target});
    }
    if(s.target==='#filterPanel'){} // Info stage remains inspectable without interaction.
    scrollTargetOnlyIfNeeded(target);
    if(resizeObserver)resizeObserver.disconnect();
    if('ResizeObserver' in window){resizeObserver=new ResizeObserver(queueLayout);resizeObserver.observe(target);}
    const currentTarget=target,epoch=stepEpoch;
    setTimeout(()=>{
      if(!root?.classList.contains('is-open')||stepEpoch!==epoch||target!==currentTarget)return;
      if(s.kind==='input'){
        if(s.demo==='choice'||s.demo==='date')demoSelect(target,s.demo);
        else if(s.demo)beginExample(target,s.demo);
        else completeExample('Findy sudah menunjukkan kolom ini. Tekan Lanjut.');
      }else if(s.kind==='click'){
        demoClick(s,target);
      }else if(s.demo==='radio'){
        demoSelect(target,'radio');
      }
      queueLayout();
    },350);
    setTimeout(queueLayout,700);setTimeout(queueLayout,1100);
    if(!used && !s.demo && s.kind!=='click')startIdle();
  }
  function render(){
    const s=steps[index];
    stepEpoch++;
    root.dataset.role='findy';root.dataset.mood='talking';root.dataset.gesture=(s.emote==='celebrate'?'celebrate':!s.target?'wave':s.kind==='input'?'typing':'point');root.style.setProperty('--pose',s.pose);
    q('.fc-guide-name').textContent='Findy';
    showEmote(s.emote||'sparkle');
    q('.fc-guide-dialog h2').textContent=s.title;
    q('.fc-guide-progress-fill').style.width=((index+1)/steps.length*100)+'%';
    q('.fc-guide-next').classList.toggle('ready',!(s.kind||s.demo==='radio'));
    q('.fc-guide-next').innerHTML='Percepat <span>»</span>';
    clearTimeout(autoTimer);
    mascotTalk(s.kind==='input'?'Aku tunggu kamu mengisi, ya~':s.emote==='celebrate'?'Yeay! Kita berhasil!':'Lihat yang kutunjuk!', 'talking');
    sound(index===0?'step':'move');say(s.text);
    typeInto(q('.fc-guide-dialog p'),s.text,23,()=>{
      if(root?.classList.contains('is-open')){
        root.dataset.mood='waiting';if(!used){root.dataset.gesture=s.kind==='input'?'typing':'point';startIdle();}
        refreshNextLabel();scheduleAuto();
      }
    });
    bind(s);
    unlockNextAfterOneSecond(stepEpoch);
    queueLayout();
  }
  function open(n=0){ensure();index=n;root.classList.add('is-open');motion?.start();render()}
  function close(){clearTimeout(nextUnlockTimer);nextUnlocked=false;stopExample(false);clearTarget();
    if(searchBeforeDemo!==null){const el=q('#filterKeyword');if(el)el.value=searchBeforeDemo;searchBeforeDemo=null;}motion?.stop();clearTimeout(timer);clearTimeout(idleTimer);clearTimeout(autoTimer);if(resizeObserver)resizeObserver.disconnect();endDemo();root?.querySelectorAll('.is-typing').forEach(el=>{clearTimeout(el._fcTypeTimer);el.classList.remove('is-typing')});if(window.speechSynthesis)speechSynthesis.cancel();root?.classList.remove('is-open');localStorage.setItem(KEY,'1')}

  function unlockNextAfterOneSecond(epoch){
    clearTimeout(nextUnlockTimer);
    nextUnlocked=false;
    root.dataset.nextReady='false';
    const btn=q('.fc-guide-next');
    btn.setAttribute('aria-disabled','true');
    btn.classList.remove('ready');
    nextUnlockTimer=setTimeout(()=>{
      if(!root?.classList.contains('is-open')||epoch!==stepEpoch)return;
      nextUnlocked=true;
      root.dataset.nextReady='true';
      btn.setAttribute('aria-disabled','false');
      btn.classList.add('ready');
      q('.fc-guide-feedback').textContent=example?
        'Aku lagi mencontohkan. Tekan Percepat kalau mau langsung lanjut.':
        'Kamu bisa tekan Lanjut untuk melanjutkan tutorial.';
    },1000);
  }
  function completeCurrentDemonstration(){
    const s=steps[index];
    clearTimeout(exampleTimer);
    if(example){
      const e=example.el;
      if(e?.isConnected){
        e.value=String(s.demo||example.shown);
      }
      stopExample(false);
    }
    if(s.demo==='radio'){
      const radio=document.querySelector('#formBuatLaporan input[name="jenis"][value="hilang"]');
      if(radio)radio.checked=true;
    }
    if(s.demo==='choice'||s.demo==='date'){
      const el=target;
      if(el?.isConnected){
        if(s.demo==='choice'&&el.tagName==='SELECT'){
          const option=Array.from(el.options).find(o=>o.value&&!o.disabled);
          if(option)el.value=option.value;
        }else if(s.demo==='date'){
          const d=new Date(Date.now()-86400000);
          const p=n=>String(n).padStart(2,'0');
          el.value=d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'T'+p(d.getHours())+':'+p(d.getMinutes());
        }
      }
    }
    if(s.kind==='click'){
      if(s.target==='#heroSearch [data-filter-toggle]'){
        if(!document.getElementById('filterPanel')?.classList.contains('open'))target?.click();
      }else if(s.target==='#navBuat'){
        if(!document.getElementById('modalLaporan')?.classList.contains('active')){
          if(typeof window.openModalLaporan==='function')window.openModalLaporan();
          else target?.click();
        }
        isDemoForm=true;
      }else if(s.target==='#modalLaporan .btn-outline'){
        endDemo();
      }
    }
  }
  function scrollTargetOnlyIfNeeded(el){
    const r=el.getBoundingClientRect(),margin=18;
    const scroller=el.closest('.modal-card');
    if(scroller){
      const c=scroller.getBoundingClientRect();
      if(r.top<c.top+65||r.bottom>c.bottom-28){
        const delta=r.top+r.height/2-c.top-c.height/2;
        scroller.scrollBy({top:delta,behavior:'smooth'});
      }
      return;
    }
    // Do not recenter visible content. Recentring the hero on every step
    // previously cropped the page and made the UI look broken.
    if(r.top<margin||r.bottom>innerHeight-margin){
      el.scrollIntoView({behavior:'smooth',block:'nearest',inline:'nearest'});
    }
  }
  function next(){
    unlockAudio();
    if(!nextUnlocked){
      q('.fc-guide-feedback').textContent='Sebentar, tombolnya aktif satu detik lagi.';
      return;
    }
    clearTimeout(exampleTimer);
    clearTimeout(nextUnlockTimer);
    const s=steps[index];
    if(s.kind==='click'&&!used){mascotAngry();return;}
    if(root?.querySelector('.fc-guide-story.is-typing')){
      const el=q('.fc-guide-story');
      clearTimeout(el._fcTypeTimer);
      el._fcTypeVersion=(el._fcTypeVersion||0)+1;
      el.textContent=s.text;
      el.classList.remove('is-typing');
    }
    completeCurrentDemonstration();
    if(index===steps.length-1){close();return}
    if(s.target==='#filterKeyword'&&searchBeforeDemo!==null){
      const el=q('#filterKeyword');if(el)el.value=searchBeforeDemo;searchBeforeDemo=null;
    }
    if(s.target==='#filterPanel'&&typeof window.closeFilterPanel==='function')window.closeFilterPanel();
    if(s.target?.includes('#modalLaporan .btn-outline'))endDemo();
    index++;
    render();
  }
  window.fcOpenTutorial=open;document.addEventListener('keydown',e=>{if(e.key==='Escape'&&root?.classList.contains('is-open'))close()});
  document.addEventListener('DOMContentLoaded',()=>{if(!q('.navbar'))return;ensure();const p=location.pathname.split('/').pop();if(!localStorage.getItem(KEY)&&localStorage.getItem('token')&&(p==='beranda.html'||p==='beranda'))setTimeout(()=>open(0),900)});
})();
