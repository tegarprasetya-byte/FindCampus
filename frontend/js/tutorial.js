(function(){
  'use strict';
  const KEY='findcampus_guided_tutorial_v8';
  const q=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
  const steps=[
    {role:'female',pose:0,title:'Hai! Selamat datang di FindCampus!',text:'Hai! Aku Findy, maskot FindCampus! Aku akan memandumu mengenal fitur di website ini. Yuk, kita mulai!',emote:'wave'},
    {role:'male',pose:1,title:'Coba cari barang',text:'Perhatikan Findy mengetik contoh pencarian. Setelah contohnya dihapus, ketik barang yang kamu cari sendiri.',target:'#filterKeyword',kind:'input',demo:'jaket almamater'},
    {role:'female',pose:1,title:'Buka filter pencarian',text:'Klik tombol Filter untuk melihat pilihan lokasi dan jenis laporan.',target:'#heroSearch [data-filter-toggle]',kind:'click'},
    {role:'male',pose:2,title:'Filter mempermudah pencarian',text:'Di panel ini kamu bisa memilih lokasi dan jenis barang. Kita lanjut ke fitur lain, ya!',target:'#filterPanel'},
    {role:'female',pose:3,title:'Jelajahi kategori barang',text:'Kategori membantu kamu menemukan barang tanpa harus mengetik nama barang.',target:'#catStrip'},
    {role:'male',pose:1,title:'Sekarang buat laporan',text:'Klik tombol Buat Laporan. Kita akan mencoba formulirnya tanpa mengirim laporan sungguhan.',target:'#navBuat',kind:'click'},
    {role:'female',pose:2,title:'Pilih jenis laporan',text:'Kamu bisa memilih Barang Hilang atau Barang Ditemukan. Pilih sendiri jenis yang sesuai.',target:'#formBuatLaporan .radio-toggle-group'},
    {role:'male',pose:1,title:'Isi nama barang',text:'Ketik nama barangnya. Aku akan menunggu sampai kamu selesai mengisi.',target:'#lapNama',kind:'input',demo:'Dompet kulit cokelat'},
    {role:'female',pose:2,title:'Pilih kategori',text:'Pilih kategori yang cocok dengan barangmu dari daftar ini.',target:'#lapKategori',kind:'input'},
    {role:'male',pose:3,title:'Atur waktu kejadian',text:'Kapan barang hilang atau ditemukan? Pilih tanggal serta jam kejadiannya.',target:'#lapWaktu',kind:'input'},
    {role:'female',pose:1,title:'Pilih area kampus',text:'Pilih area kampus lokasi barang hilang atau ditemukan.',target:'#lapLokasi',kind:'input'},
    {role:'male',pose:1,title:'Tambahkan detail lokasi',text:'Tuliskan patokan yang lebih spesifik, misalnya Gedung L1C atau kantin.',target:'#lapDetailLokasi',kind:'input',demo:'Dekat Kantin Fakultas Teknik'},
    {role:'female',pose:3,title:'Ceritakan ciri-ciri barang',text:'Isi deskripsi supaya pengguna lain lebih mudah mengenalinya. Kamu yang mengetik, aku menunggu.',target:'#lapDeskripsi',kind:'input',demo:'Dompet cokelat dengan gantungan kunci kecil.'},
    {role:'male',pose:2,title:'Foto barang (opsional)',text:'Di sini kamu bisa mengunggah sampai tiga foto. Saat latihan, kamu tidak perlu mengunggah foto.',target:'#formBuatLaporan .upload-dropzone'},
    {role:'female',pose:1,title:'Latihan formulir selesai!',text:'Tekan Batal untuk menutup latihan. Data latihan tidak akan dikirim sebagai laporan sungguhan.',target:'#modalLaporan .btn-outline',kind:'click'},
    {role:'male',pose:2,title:'Laporan Saya',text:'Di menu ini, kamu bisa melihat laporan dan memantau perubahan statusnya.',target:'[data-nav="riwayat"]'},
    {role:'female',pose:1,title:'Chat dengan pengguna lain',text:'Chat membantu komunikasi antara pelapor, penemu, dan pihak yang mengajukan klaim.',target:'.fc-rail-link[aria-label="Chat"]'},
    {role:'male',pose:2,title:'Jadwal serah terima',text:'Setelah klaim diterima, atur jadwal pengembalian dan verifikasi serah terima melalui QR.',target:'.fc-rail-link[aria-label="Jadwal Serah Terima"]'},
    {role:'female',pose:3,title:'Notifikasi',text:'Perubahan status laporan, klaim, dan pesan baru bisa kamu pantau lewat tombol notifikasi.',target:'#bellMount .bell-btn, #bellMount button'},
    {role:'female',pose:4,title:'Selesai! Selamat menjelajah!',text:'Yeay! Kamu sudah siap menggunakan FindCampus. Jika butuh bantuan lagi, klik tombol tanda tanya.',emote:'celebrate'}
  ];
  let root,index=0,target=null,used=false,timer=null,audio=null,voice=true,auto=false,autoTimer=0,idleTimer=0,resizeObserver=null,layoutQueued=false,isDemoForm=false,motion=null,stepEpoch=0,example=null,exampleTimer=0;
  function sound(type){
    if(!audio || !voice || window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    try{
      const when=audio.currentTime;
      const notes=type==='success'?[523,659,784]:type==='move'?[320,480]:type==='error'?[240,174]:type==='tick'?[800]:type==='idle'?[390]:type==='press'?[640,820]:type==='talk'?[480+Math.random()*80]:[500];
      notes.forEach((freq,i)=>{
        const t=when+i*.065,osc=audio.createOscillator(),gain=audio.createGain();
        osc.type=type==='error'?'triangle':'sine';
        osc.frequency.setValueAtTime(freq,t);
        osc.frequency.exponentialRampToValueAtTime(type==='move'?Math.max(120,freq*1.18):Math.max(120,freq*.92),t+.1);
        gain.gain.setValueAtTime(.0001,t);
        gain.gain.exponentialRampToValueAtTime(type==='talk'?.008:type==='tick'?.013:.036,t+.014);
        gain.gain.exponentialRampToValueAtTime(.0001,t+(type==='talk'?.055:.17));
        osc.connect(gain).connect(audio.destination);
        osc.start(t);osc.stop(t+(type==='talk'?.065:.19));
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
    if(!auto||!root?.classList.contains('is-open')||index>=steps.length-1)return;
    const s=steps[index],epoch=stepEpoch;
    if(s.kind==='input')return; // The user always fills actual fields.
    const delay=1100 + s.text.length * 22;
    autoTimer=setTimeout(()=>{
      if(!auto||!root?.classList.contains('is-open')||epoch!==stepEpoch)return;
      if(s.kind==='click'){
        // Only these UI operations are safe to demonstrate, never submit.
        if(!['#heroSearch [data-filter-toggle]','#navBuat','#modalLaporan .btn-outline'].includes(s.target))return;
        if(!target||!target.isConnected)return;
        unlockAudio();motion?.press();sound('press');target.click();
        return; // onTarget waits until the real UI has opened/closed.
      }
      next();
    },Math.max(2500,delay));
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
      q('.fc-guide-emote').textContent='?';
      sound('idle');
      idleTimer=setTimeout(()=>{
        if(epoch!==stepEpoch||!root?.classList.contains('is-open')||used)return;
        root.dataset.mood='sleepy';root.dataset.gesture='thinking';
        q('.fc-guide-bubble').textContent='Huaaah... santai saja~';
        q('.fc-guide-emote').textContent='💤';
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

  // A short, visible demonstration. It only writes a temporary example to the
  // focused field: no input/change events, no form submit, no search request.
  // The example is erased, so the visitor must enter their own information.
  function stopExample(restore=true){
    clearTimeout(exampleTimer);
    if(!example)return;
    const state=example;
    example=null;
    if(state.el?.isConnected){
      state.el.classList.remove('fc-guide-example');
      state.el.removeAttribute('data-fc-demo-active');
      state.el.removeEventListener('pointerdown',state.cancel,true);
      state.el.removeEventListener('keydown',state.cancel,true);
      if(restore && state.el.value===state.shown)state.el.value=state.original;
    }
    if(root){root.dataset.demo='off';}
  }
  function beginExample(field,value){
    stopExample();
    if(!root?.classList.contains('is-open')||!field||!field.isConnected||
       !field.matches('input:not([type="file"]),textarea')||field.value.trim())return false;
    const epoch=stepEpoch,chars=Array.from(String(value)),original=field.value;
    const state={el:field,original,shown:original,cancel:null};
    example=state;
    root.dataset.demo='typing';
    root.dataset.mood='talking';
    root.dataset.gesture='typing';
    q('.fc-guide-feedback').textContent='Perhatikan contoh Findy terlebih dahulu. Setelah itu, isi dengan kata-katamu sendiri.';
    q('.fc-guide-bubble').textContent='Lihat, begini caranya!';
    field.classList.add('fc-guide-example');
    field.setAttribute('data-fc-demo-active','true');
    // Clicking or typing during the animation hands control back immediately.
    state.cancel=()=>{
      if(example!==state)return;
      stopExample(true);
      root.dataset.mood='listening';
      root.dataset.gesture='typing';
      field.focus({preventScroll:true});
      q('.fc-guide-feedback').textContent='Giliranmu! Isi kolom sendiri sampai tombol Lanjut aktif.';
    };
    field.addEventListener('pointerdown',state.cancel,true);
    field.addEventListener('keydown',state.cancel,true);
    let offset=0,phase='type';
    const step=()=>{
      if(example!==state||epoch!==stepEpoch||
         !root?.classList.contains('is-open')||!field.isConnected){
        if(example===state)stopExample(true);
        return;
      }
      if(phase==='type'){
        state.shown=chars.slice(0,offset).join('');
        field.value=state.shown; // no synthetic input events: never counts as real input
        if(offset>0 && offset%3===0)sound('tick');
        if(offset>=chars.length){
          phase='hold';
          q('.fc-guide-feedback').textContent='Ini hanya contoh. Findy akan menghapusnya sebelum kamu mencoba.';
          exampleTimer=setTimeout(step,1000);
          return;
        }
        offset++;
        exampleTimer=setTimeout(step,85);
      }else if(phase==='hold'){
        phase='erase';
        exampleTimer=setTimeout(step,180);
      }else{
        offset=Math.max(0,offset-1);
        state.shown=chars.slice(0,offset).join('');
        field.value=state.shown;
        if(offset){
          exampleTimer=setTimeout(step,33);
          return;
        }
        stopExample(true);
        field.value=original;
        root.dataset.mood='listening';
        root.dataset.gesture='typing';
        q('.fc-guide-bubble').textContent='Sekarang giliranmu, ya!';
        q('.fc-guide-feedback').textContent='Sekarang ketik sendiri. Contoh tadi tidak disimpan atau dikirim.';
        field.focus({preventScroll:true});
        startIdle();
      }
    };
    // Begin after the target has scrolled into view.
    exampleTimer=setTimeout(step,500);
    return true;
  }
  function clearTarget(){stopExample(true);motion?.follow(null);if(!target)return;target.classList.remove('fc-guide-target');target.removeEventListener('click',onTarget,true);target.removeEventListener('input',onInput,true);target.removeEventListener('change',onInput,true);if(resizeObserver)resizeObserver.disconnect();target=null}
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
  function onTarget(){
    const pressedEpoch=stepEpoch;
    motion?.press();sound('press');
    setTimeout(()=>{
      if(pressedEpoch!==stepEpoch||!root?.classList.contains('is-open'))return;
      const s=steps[index];
      if(s.target==='#navBuat'&&document.getElementById('modalLaporan')?.classList.contains('active'))isDemoForm=true;
      if(s.target?.includes('filter-toggle')&&!document.getElementById('filterPanel')?.classList.contains('open'))return;
      if(s.target==='#navBuat'&&!document.getElementById('modalLaporan')?.classList.contains('active'))return;
      used=true;unlockAudio();sound('success');
      root.classList.add('fc-guide-success');
      root.dataset.mood='success';root.dataset.gesture='celebrate';
      q('.fc-guide-emote').textContent='✨';
      q('.fc-guide-bubble').textContent='Mantap, berhasil!';
      q('.fc-guide-next').classList.add('ready');
      q('.fc-guide-next').setAttribute('aria-disabled','false');
      q('.fc-guide-feedback').textContent='Bagus! Lihat hasilnya, lalu tekan Lanjut.';
      if(auto)setTimeout(()=>{if(root?.classList.contains('is-open')&&pressedEpoch===stepEpoch&&used)next()},950);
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
    if(example?.el===target)stopExample(false);
    const value=String(target.value||'').trim();
    const count=Array.from(value).length;
    const kind=target.tagName==='SELECT'||target.type==='datetime-local'?'choice':'text';
    const valid=(target.checkValidity?.()??true)&&count>=inputRule(target);
    const wasUsed=used;
    used=valid;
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
      q('.fc-guide-emote').textContent='✨';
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
    motion?.follow(target);
    if(s.kind==='click')target.addEventListener('click',onTarget,true);
    if(s.kind==='input'){
      target.addEventListener('input',onInput,true);
      target.addEventListener('change',onInput,true);
      if(String(target.value||'').trim()&&inputRule(target)<=String(target.value).trim().length)onInput({target});
    }
    if(s.target==='#filterPanel'){} // Info stage remains inspectable without interaction.
    if(target.closest('.modal-card')){
      const card=target.closest('.modal-card'),r=target.getBoundingClientRect(),c=card.getBoundingClientRect();
      if(r.top<c.top+70||r.bottom>c.bottom-70)card.scrollTo({top:card.scrollTop+r.top+r.height/2-c.top-c.height/2,behavior:'smooth'});
    }else target.scrollIntoView({behavior:'smooth',block:'center'});
    if(resizeObserver)resizeObserver.disconnect();
    if('ResizeObserver' in window){resizeObserver=new ResizeObserver(queueLayout);resizeObserver.observe(target);}
    const currentTarget=target,epoch=stepEpoch;
    setTimeout(()=>{
      if(!root?.classList.contains('is-open')||stepEpoch!==epoch||target!==currentTarget)return;
      if(s.kind==='input'&&target.matches('input,textarea,select')){
        const showing=s.demo&&beginExample(target,s.demo);
        if(!showing)target.focus({preventScroll:true});
      }
      queueLayout();
    },350);
    setTimeout(queueLayout,700);setTimeout(queueLayout,1100);
    if(!used)startIdle();
  }
  function render(){
    const s=steps[index];
    stepEpoch++;
    root.dataset.role='findy';root.dataset.mood='talking';root.dataset.gesture=(s.emote==='celebrate'?'celebrate':!s.target?'wave':s.kind==='input'?'typing':'point');root.style.setProperty('--pose',s.pose);
    q('.fc-guide-name').textContent='Findy';
    q('.fc-guide-emote').textContent=s.emote==='celebrate'?'✨':'✦';
    q('.fc-guide-dialog h2').textContent=s.title;
    q('.fc-guide-progress-fill').style.width=((index+1)/steps.length*100)+'%';
    q('.fc-guide-next').classList.toggle('ready',!s.kind);
    q('.fc-guide-next').innerHTML=index===steps.length-1?'Mulai Gunakan FindCampus ✓':'Lanjut <span>→</span>';
    clearTimeout(autoTimer);
    mascotTalk(s.kind==='input'?'Aku tunggu kamu mengisi, ya~':s.emote==='celebrate'?'Yeay! Kita berhasil!':'Lihat yang kutunjuk!', 'talking');
    sound(index===0?'step':'move');say(s.text);
    typeInto(q('.fc-guide-dialog p'),s.text,23,()=>{
      if(root?.classList.contains('is-open')){
        root.dataset.mood='waiting';if(!used){root.dataset.gesture=s.kind==='input'?'typing':'point';startIdle();}
        scheduleAuto();
      }
    });
    bind(s);
    queueLayout();
  }
  function open(n=0){ensure();index=n;root.classList.add('is-open');motion?.start();render()}
  function close(){stopExample(true);clearTarget();motion?.stop();clearTimeout(timer);clearTimeout(idleTimer);clearTimeout(autoTimer);if(resizeObserver)resizeObserver.disconnect();endDemo();root?.querySelectorAll('.is-typing').forEach(el=>{clearTimeout(el._fcTypeTimer);el.classList.remove('is-typing')});if(window.speechSynthesis)speechSynthesis.cancel();root?.classList.remove('is-open');localStorage.setItem(KEY,'1')}
  function next(){
    unlockAudio();
    if(example){
      q('.fc-guide-feedback').textContent='Perhatikan contohnya dulu, lalu isi kolomnya sendiri.';
      return;
    }
    if(root?.querySelector('.fc-guide-story.is-typing')){
      const el=q('.fc-guide-story');clearTimeout(el._fcTypeTimer);el._fcTypeVersion=(el._fcTypeVersion||0)+1;el.textContent=steps[index].text;el.classList.remove('is-typing');return;
    }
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
