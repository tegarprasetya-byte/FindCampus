(function(){
  'use strict';
  const KEY='findcampus_guided_tutorial_v10';
  const q=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
  const homeSteps=[
    {role:'female',pose:0,title:'Hai, aku Findy-chan!',text:'Aku Findy-chan, maskot FindCampus. Aku bakal temani kamu kenalan, yuk!',emote:'sparkle'},
    {role:'female',pose:1,title:'Cari barang',text:'Aku contohkan cari “jaket almamater”. Perhatikan caranya, ya.',target:'#filterKeyword',kind:'input',demo:'jaket almamater',emote:'music'},
    {role:'female',pose:1,title:'Buka Filter',text:'Aku buka Filter biar pencarianmu lebih terarah. Coba lihat pilihannya!',target:'#heroSearch [data-filter-toggle]',kind:'click',emote:'fire'},
    {role:'female',pose:2,title:'Atur lokasi pencarian',text:'Pilih lokasi yang ingin kamu cari di sini. Aku sorot langsung pilihannya supaya kamu tahu bagian yang perlu diatur.',target:'#filterLokasi',kind:'input',demo:'choice',emote:'lamp'},
    {role:'female',pose:3,title:'Pilih kategori',text:'Kategori bantu kamu menemukan barang lebih cepat. Yuk, lihat daftarnya!',target:'#catStrip',emote:'lamp'},
    {role:'female',pose:1,title:'Buat laporan',text:'Sekarang kamu tekan ikon Buat Laporan yang kusorot. Setelah formulir terbuka, aku bantu isi data contohnya.',target:'#navBuat',kind:'click',manual:true,emote:'fire'},
    {role:'female',pose:2,title:'Pilih jenis laporan',text:'Aku pilih jenis laporan sebagai contoh. Kamu boleh coba ubah pilihannya.',target:'#formBuatLaporan .radio-toggle-group',demo:'radio',emote:'question'},
    {role:'female',pose:1,title:'Nama barang',text:'Aku isi nama barang contoh. Kamu boleh coba ubah datanya setelah itu.',target:'#lapNama',kind:'input',demo:'Dompet kulit cokelat',emote:'music'},
    {role:'female',pose:2,title:'Kategori barang',text:'Aku pilih kategori untuk contoh ini. Coba lihat pilihannya, ya.',target:'#lapKategori',kind:'input',demo:'choice',emote:'lamp'},
    {role:'female',pose:3,title:'Waktu kejadian',text:'Aku isi waktu contoh supaya laporan lebih jelas. Kamu bisa sesuaikan nanti.',target:'#lapWaktu',kind:'input',demo:'date',emote:'lamp'},
    {role:'female',pose:1,title:'Area kampus',text:'Aku pilih area kampus sebagai contoh. Kamu boleh ganti lokasinya.',target:'#lapLokasi',kind:'input',demo:'choice',emote:'lamp'},
    {role:'female',pose:1,title:'Detail lokasi',text:'Aku tambahkan patokan lokasi. Contohnya dekat Kantin Fakultas Teknik.',target:'#lapDetailLokasi',kind:'input',demo:'Dekat Kantin Fakultas Teknik',emote:'music'},
    {role:'female',pose:3,title:'Ciri-ciri barang',text:'Aku tulis ciri khas barangnya. Detail kecil bantu orang mengenalinya.',target:'#lapDeskripsi',kind:'input',demo:'Dompet cokelat dengan gantungan kunci kecil.',emote:'question'},
    {role:'female',pose:2,title:'Foto barang',text:'Kamu bisa unggah sampai tiga foto. Untuk latihan ini, kita lewati dulu.',target:'#formBuatLaporan .upload-dropzone',emote:'lamp'},
    {role:'female',pose:1,title:'Akhiri latihan',text:'Sekarang kamu tekan Batal untuk menutup formulir latihan. Tenang, laporan contoh ini tidak dikirim.',target:'#modalLaporan .btn-outline',kind:'click',manual:true,emote:'fire'},
    {role:'female',pose:2,title:'Laporan Saya',text:'Pantau laporan dan statusnya lewat menu ini. Coba lihat, ya.',target:'[data-nav="riwayat"]',shellTarget:'[data-mobile-tab="riwayat"]',emote:'lamp'},
    {role:'female',pose:1,title:'Chat',text:'Kamu bisa ngobrol dengan pelapor atau penemu lewat Chat. Yuk, lanjut!',target:'.fc-rail-link[aria-label="Chat"]',shellTarget:'[data-mobile-tab="chat"]',emote:'music'},
    {role:'female',pose:2,title:'Serah terima',text:'Atur jadwal pengembalian setelah klaim diterima. QR bantu verifikasi serah terima.',target:'.fc-rail-link[aria-label="Jadwal Serah Terima"]',shellTarget:'[data-mobile-tab="menu"]',emote:'lamp'},
    {role:'female',pose:3,title:'Notifikasi',text:'Cek kabar status, klaim, dan pesan di sini. Jangan sampai terlewat, ya!',target:'#bellMount .bell-btn, #bellMount button',shellTarget:'[data-mobile-tab="menu"]',emote:'question'},
    {role:'female',pose:4,title:'Kamu siap!',text:'Hore, sekarang kamu siap pakai FindCampus! Tekan tanda tanya kalau butuh panduan lagi.',emote:'celebrate'}
  ];
  // The help button teaches the page the visitor is viewing. Each step reuses
  // the same mascot, typewriter, spotlight, sound and motion engine.
  const guideSteps={
    riwayat:[
      {pose:0,title:'Laporan Saya',text:'Di sini semua laporan yang kamu buat terkumpul. Aku tunjukkan cara memantau perkembangannya!',target:'#pageTitle',emote:'sparkle'},
      {pose:1,title:'Saring status',text:'Pilih status supaya daftar laporan lebih mudah dicek.',target:'#statusFilter',fallback:'#statusFilterWrap',emote:'lamp'},
      {pose:2,title:'Daftar laporan',text:'Setiap kartu menunjukkan barang, jenis, dan status laporannya. Kalau masih kosong, buat laporan pertamamu, ya!',target:'#containerLaporan .pcard',fallback:'#containerLaporan',emote:'music'},
      {pose:1,title:'Buka detail',text:'Buka kartu laporan untuk melihat informasi dan tindak lanjutnya.',target:'#containerLaporan .pc-btn',fallback:'#containerLaporan',emote:'fire'},
      {pose:2,title:'Edit laporan hilang',text:'Laporan hilang yang sudah dipublikasikan dapat diedit lewat ikon ini.',target:'#containerLaporan .pc-icon-action',fallback:'#containerLaporan',emote:'lamp'},
      {pose:3,title:'Tindakan sesuai status',text:'Kamu bisa menandai barang ditemukan atau membatalkan laporan bila tombolnya tersedia.',target:'#containerLaporan .pc-gold-action',fallback:'#containerLaporan',emote:'question'},
      {pose:3,title:'Buat laporan baru',text:'Barangmu hilang atau kamu menemukan barang? Tombol ini membuka formulir laporan.',target:'#navBuat',fallback:'#pageTitle',emote:'lamp'},
      {pose:4,title:'Siap memantau!',text:'Cek halaman ini lagi saat ada perubahan status. Aku siap membantu kapan saja!',emote:'celebrate'}
    ],
    dashboard:[
      {pose:0,title:'Dasbor FindCampus',text:'Hai! Ini ringkasan kegiatanmu di FindCampus. Yuk, aku ajak berkeliling.',target:'.dash-welcome',emote:'sparkle'},
      {pose:1,title:'Ringkasan akun',text:'Angka di sini merangkum aktivitas laporan dan klaimmu.',target:'#dashStats',fallback:'.dash-welcome',emote:'lamp'},
      {pose:2,title:'Smart Matching',text:'Rekomendasi ini mencocokkan kategori, kata kunci, lokasi, dan waktu. Kecocokan bukan bukti kepemilikan, ya.',target:'#dashMatches',fallback:'#dashContent',emote:'question'},
      {pose:1,title:'Perbarui rekomendasi',text:'Tekan Perbarui untuk memuat hasil terbaru saat kamu ingin memeriksanya lagi.',target:'#dashRefresh',fallback:'#dashContent',emote:'fire'},
      {pose:3,title:'Laporan terbarumu',text:'Lihat ringkasan laporanmu di sini. Tekan Lihat semua untuk membuka Laporan Saya.',target:'#dashReports',fallback:'#dashContent',emote:'music'},
      {pose:4,title:'Ayo jelajahi!',text:'Dari dasbor, kamu bisa lanjut mencari barang atau memeriksa laporan.',emote:'celebrate'}
    ],
    chat:[
      {pose:0,title:'Chat FindCampus',text:'Hai, aku Findy-chan! Pilih percakapan di sini untuk membahas barang bersama pengguna terkait.',target:'.chat-list-card h2',emote:'sparkle'},
      {pose:1,title:'Pilih percakapan',text:'Klik salah satu nama untuk membaca pesan dan membalasnya.',target:'#listPercakapan .chat-item:not([style*="pointer-events"])',fallback:'.chat-list-card h2',emote:'fire'},
      {pose:2,title:'Barang yang dibahas',text:'Setelah percakapan dibuka, kartu ini menunjukkan barang yang sedang dibahas.',target:'#itemCard.show',fallback:'#listPercakapan .chat-item.active',emote:'lamp'},
      {pose:1,title:'Baca pesan',text:'Periksa isi pesan dan cocokkan informasi barang dengan teliti.',target:'#chatBody .msg-row:last-child .bubble',fallback:'#chatBody .room-empty',emote:'music'},
      {pose:3,title:'Tulis pesan',text:'Ketik balasanmu di kolom ini setelah memilih percakapan.',target:'#inputPesan',emote:'lamp'},
      {pose:2,title:'Tambahkan foto',text:'Tombol gambar menambahkan foto jika kamu perlu menunjukkan ciri barang.',target:'#btnGambar',emote:'sparkle'},
      {pose:1,title:'Pilih emoji',text:'Tombol wajah membuka emoji untuk membuat obrolan lebih santai.',target:'#btnEmoji',emote:'music'},
      {pose:1,title:'Kirim balasan',text:'Kalau sudah siap, tekan tombol ini untuk mengirim pesanmu.',target:'#btnKirim',emote:'fire'},
      {pose:4,title:'Selesai!',text:'Sekarang kamu tahu bagian penting Chat. Aku tunggu kabar baiknya!',emote:'celebrate'}
    ],
    tersimpan:[
      {pose:0,title:'Barang Tersimpan',text:'Hai! Barang yang kamu simpan dari katalog terkumpul di sini.',target:'#toolTitle',emote:'sparkle'},
      {pose:1,title:'Lihat koleksi',text:'Periksa foto, jenis, status, dan lokasi barang pada kartu yang tersimpan.',target:'.fc-saved-card',fallback:'#toolContent',emote:'music'},
      {pose:2,title:'Buka detail barang',text:'Pilih Lihat Detail untuk membaca laporan lengkap sebelum menghubungi pelapor.',target:'.fc-saved-detail',fallback:'#toolContent',emote:'lamp'},
      {pose:3,title:'Kelola simpanan',text:'Gunakan tombol simpan pada kartu jika barang itu tidak perlu dipantau lagi.',target:'.fc-saved-actions',fallback:'#toolContent',emote:'fire'},
      {pose:4,title:'Tetap terpantau!',text:'Kamu bisa kembali ke sini kapan saja untuk mengecek barang yang menarik.',emote:'celebrate'}
    ],
    visual:[
      {pose:0,title:'Cari dengan Foto',text:'Aku bantu jelaskan pencarian foto. Siapkan gambar barang yang jelas, ya!',target:'#toolTitle',emote:'sparkle'},
      {pose:1,title:'Ambil foto',text:'Tombol ini membuka kamera kalau perangkatmu mendukungnya.',target:'#visualOpenCamera',fallback:'#toolContent',emote:'fire'},
      {pose:2,title:'Atau unggah foto',text:'Kamu juga bisa memilih foto yang sudah tersimpan di perangkat.',target:'.fc-visual-file-label',fallback:'#toolContent',emote:'lamp'},
      {pose:1,title:'Saring kategori',text:'Kategori ini opsional dan bisa membantu mempersempit perbandingan.',target:'#visualForm select[name="kategori"]',fallback:'#visualForm',emote:'music'},
      {pose:3,title:'Mulai pencarian',text:'Tekan Cari untuk membandingkan foto dengan laporan aktif yang punya gambar.',target:'#visualSearchBtn',fallback:'#visualForm',emote:'fire'},
      {pose:2,title:'Periksa hasil',text:'Hasil mirip membantu penelusuran, tetapi belum membuktikan barang itu milikmu.',target:'#visualResult',fallback:'#toolContent',emote:'question'},
      {pose:4,title:'Siap mencari!',text:'Hindari mengunggah foto identitas atau informasi pribadi. Semoga cepat ketemu!',emote:'celebrate'}
    ],
    pickup:[
      {pose:0,title:'Jadwal Serah Terima',text:'Di sini kamu mengatur pengembalian barang setelah klaim diterima. Aku tunjukkan alurnya!',target:'#toolTitle',emote:'sparkle'},
      {pose:1,title:'Jadwal aktif dan riwayat',text:'Pilih Jadwal Aktif untuk proses berjalan, atau Riwayat untuk yang sudah selesai.',target:'.fc-pickup-tabs',fallback:'#toolContent',emote:'lamp'},
      {pose:2,title:'Periksa barang dan jadwal',text:'Kartu ini menampilkan peranmu, status, waktu, dan tempat bertemu.',target:'.fc-pickup-card',fallback:'#pickupCards',emote:'music'},
      {pose:1,title:'Usulkan waktu',text:'Buka bagian jadwal pada kartu untuk mengusulkan waktu dan tempat. Usulan dikirim hanya kalau kamu menekan tombol kirim.',target:'.fc-pickup-edit',fallback:'#pickupCards',emote:'fire'},
      {pose:3,title:'Tanggapi usulan',text:'Jika kamu menerima usulan dari pihak lain, setujui atau tolak melalui tombol pada kartu.',target:'.fc-pickup-actions',fallback:'#pickupCards',emote:'question'},
      {pose:2,title:'Verifikasi QR',text:'Gunakan Scan QR setelah barang benar-benar diterima. Kode yang valid menandai pengembalian selesai.',target:'#pickupShowScan',fallback:'#toolContent',emote:'lamp'},
      {pose:4,title:'Serah terima aman!',text:'Pastikan barang dan pihak yang bertemu sesuai sebelum memindai kode, ya.',emote:'celebrate'}
    ],
    profil:[
      {pose:0,title:'Profil Saya',text:'Hai! Ini halaman identitas dan aktivitas akunmu.',target:'#pfCover',emote:'sparkle'},
      {pose:1,title:'Identitas akun',text:'Di bagian ini kamu bisa memeriksa nama, peran, dan status verifikasi.',target:'.pf-head',fallback:'#pfWrap',emote:'lamp'},
      {pose:2,title:'Foto dan latar',text:'Pemilik akun dapat mengubah foto profil atau latarnya melalui tombol kamera.',target:'[data-act="foto"]',fallback:'#pfCover',emote:'music'},
      {pose:3,title:'Statistik laporan',text:'Pantau jumlah laporan hilang, temuan, dan barang yang sudah kembali.',target:'[aria-label="Statistik laporan"]',fallback:'#pfWrap',emote:'fire'},
      {pose:1,title:'Riwayat laporan',text:'Bagian ini merangkum laporanmu. Tekan Lihat semua untuk membuka daftar lengkap.',target:'[aria-label="Riwayat laporan"]',fallback:'#pfWrap',emote:'lamp'},
      {pose:4,title:'Profil siap!',text:'Periksa kembali identitas akunmu saat ada perubahan. Aku siap membantu!',emote:'celebrate'}
    ],
    adminStats:[
      {pose:0,title:'Dashboard Admin',text:'Di sini kamu memantau aktivitas FindCampus. Aku tunjukkan bagian utamanya!',target:'#tabContentStats',emote:'sparkle'},
      {pose:1,title:'Ringkasan statistik',text:'Kartu ini merangkum data laporan dan aktivitas yang perlu diperhatikan.',target:'#statGrid',fallback:'#tabContentStats',emote:'lamp'},
      {pose:2,title:'Grafik mingguan',text:'Amati perubahan laporan pada grafik ini untuk melihat polanya.',target:'#chartMinggu',fallback:'#tabContentStats',emote:'music'},
      {pose:1,title:'Status laporan',text:'Grafik status membantu kamu membaca kondisi laporan saat ini.',target:'#chartStatus',fallback:'#tabContentStats',emote:'question'},
      {pose:3,title:'Ekspor data',text:'Pilih bulan dan jenis data, lalu gunakan Ekspor jika butuh rekap.',target:'#btnExport',fallback:'#tabContentStats',emote:'fire'},
      {pose:4,title:'Lanjut kerja!',text:'Pilih menu admin untuk memeriksa laporan, klaim, atau pengguna.',emote:'celebrate'}
    ],
    adminVerifikasi:[
      {pose:0,title:'Verifikasi Laporan',text:'Di sini laporan baru menunggu pemeriksaanmu.',target:'#tabContentVerifikasi',emote:'sparkle'},
      {pose:1,title:'Antrean laporan',text:'Periksa identitas barang, isi, dan bukti pada setiap laporan.',target:'#tableAntrean',fallback:'#tabContentVerifikasi',emote:'lamp'},
      {pose:2,title:'Ambil keputusan',text:'Buka aksi pada baris laporan untuk menyetujui atau menolak setelah diperiksa.',target:'#tableAntrean .kebab-btn',fallback:'#tableAntrean',emote:'question'},
      {pose:4,title:'Selesai!',text:'Pastikan alasan keputusan sesuai informasi laporan, ya.',emote:'celebrate'}
    ],
    adminKlaim:[
      {pose:0,title:'Verifikasi Klaim',text:'Klaim kepemilikan barang perlu diperiksa sebelum diterima.',target:'#tabContentKlaim',emote:'sparkle'},
      {pose:1,title:'Daftar klaim',text:'Bandingkan bukti pemohon dengan ciri barang dan laporan.',target:'#tableKlaim',fallback:'#tabContentKlaim',emote:'lamp'},
      {pose:2,title:'Tindakan klaim',text:'Gunakan aksi pada klaim setelah bukti dan identitasnya jelas.',target:'#tableKlaim .kebab-btn',fallback:'#tableKlaim',emote:'fire'},
      {pose:4,title:'Selesai!',text:'Keputusan klaim memengaruhi proses serah terima berikutnya.',emote:'celebrate'}
    ],
    adminUsers:[
      {pose:0,title:'Kelola Pengguna',text:'Halaman ini berisi akun pengguna FindCampus.',target:'#tabContentUsers',emote:'sparkle'},
      {pose:1,title:'Periksa akun',text:'Lihat data dan status verifikasi pengguna pada tabel ini.',target:'#tableUsers',fallback:'#tabContentUsers',emote:'lamp'},
      {pose:2,title:'Aksi pengguna',text:'Buka aksi akun hanya setelah memeriksa datanya dengan teliti.',target:'#tableUsers .kebab-btn',fallback:'#tableUsers',emote:'question'},
      {pose:4,title:'Selesai!',text:'Akun yang terverifikasi membantu menjaga kepercayaan pengguna.',emote:'celebrate'}
    ],
    adminLokasi:[
      {pose:0,title:'Lokasi dan Kategori',text:'Di sini kamu mengelola pilihan yang dipakai dalam laporan.',target:'#tabContentLokasi',emote:'sparkle'},
      {pose:1,title:'Tambah lokasi',text:'Isi nama lokasi kampus lalu simpan untuk menambahkannya.',target:'#formLokasi',fallback:'#tabContentLokasi',emote:'lamp'},
      {pose:2,title:'Daftar lokasi',text:'Tabel ini menampilkan lokasi yang sudah tersedia.',target:'#tableLokasi',fallback:'#tabContentLokasi',emote:'music'},
      {pose:1,title:'Tambah kategori',text:'Isi kategori barang baru bila memang dibutuhkan.',target:'#formKategori',fallback:'#tabContentLokasi',emote:'fire'},
      {pose:3,title:'Daftar kategori',text:'Periksa kategori yang ada agar tidak membuat duplikat.',target:'#tableKategori',fallback:'#tabContentLokasi',emote:'question'},
      {pose:4,title:'Siap!',text:'Perubahan di sini akan dipakai oleh formulir dan filter pengguna.',emote:'celebrate'}
    ],
    adminAbuse:[
      {pose:0,title:'Laporan Penyalahgunaan',text:'Di sini kamu meninjau laporan konten yang bermasalah.',target:'#tabContentAbuse',emote:'sparkle'},
      {pose:1,title:'Periksa laporan',text:'Baca pelapor, konten terlapor, alasan, dan statusnya.',target:'#tableAbuse',fallback:'#tabContentAbuse',emote:'lamp'},
      {pose:2,title:'Tinjau tindakan',text:'Buka aksi pada baris setelah informasi dan bukti diperiksa.',target:'#tableAbuse .kebab-btn',fallback:'#tableAbuse',emote:'question'},
      {pose:4,title:'Selesai!',text:'Jaga keputusan moderasi tetap sesuai hasil pemeriksaan.',emote:'celebrate'}
    ],
    detail:[
      {pose:0,title:'Detail Barang',text:'Di sini informasi satu laporan barang ditampilkan lengkap. Ayo kita periksa bersama!',target:'#txtNamaBarang',fallback:'#galleryMain',emote:'sparkle'},
      {pose:1,title:'Foto barang',text:'Perhatikan foto dan sudut lainnya supaya barang mudah dikenali.',target:'#galleryMain',emote:'lamp'},
      {pose:2,title:'Status laporan',text:'Lihat jenis dan status laporan sebelum mengambil tindakan.',target:'#badgeRow',fallback:'#timeline',emote:'question'},
      {pose:1,title:'Lokasi dan ciri',text:'Cocokkan lokasi serta deskripsi dengan barang yang kamu cari atau temukan.',target:'#txtDeskripsi',fallback:'#txtLokasi',emote:'music'},
      {pose:3,title:'Hubungi pengguna',text:'Kalau tersedia, tombol Chat membuka percakapan terkait barang ini.',target:'#btnChat',fallback:'#sidebarAksi',emote:'fire'},
      {pose:2,title:'Ajukan klaim',text:'Jika memenuhi syarat, kamu bisa mengajukan klaim dengan bukti kepemilikan.',target:'#btnKlaim',fallback:'#sidebarAksi',emote:'lamp'},
      {pose:3,title:'Laporkan masalah',text:'Gunakan tombol laporkan jika isi laporan ini bermasalah.',target:'#btnAbuse',fallback:'#sidebarAksi',emote:'question'},
      {pose:4,title:'Periksa dengan teliti!',text:'Pilih tindakan setelah informasi barang benar-benar cocok, ya.',emote:'celebrate'}
    ]
  };
  let steps=homeSteps;
  function currentGuideSteps(){
    const route=location.pathname.replace(/\/+$/,'').split('/').pop().toLowerCase();
    const page=route.endsWith('.html')?route:route+'.html';
    if(page==='beranda.html'||page==='beranda'){
      return new URLSearchParams(location.search).get('tab')==='riwayat'?guideSteps.riwayat:homeSteps;
    }
    if(page==='admin.html')return guideSteps[({menuStats:'adminStats',menuVerifikasi:'adminVerifikasi',menuKlaim:'adminKlaim',menuUsers:'adminUsers',menuLokasi:'adminLokasi',menuAbuse:'adminAbuse'})[document.querySelector('.admin-menu-btn.active')?.id]||'adminStats'];
    return guideSteps[({'dashboard.html':'dashboard','chat.html':'chat','tersimpan.html':'tersimpan',
      'cari-foto.html':'visual','scan-qr.html':'pickup','profil.html':'profil','detail.html':'detail'})[page]]||homeSteps;
  }
  let poseRequest=0,dialogDock='bottom';
  let root,index=0,target=null,used=false,timer=null,audio=null,voice=true,auto=false,autoTimer=0,idleTimer=0,resizeObserver=null,layoutQueued=false,isDemoForm=false,mobileGuideTarget=false,motion=null,stepEpoch=0,example=null,exampleTimer=0,searchBeforeDemo=null,nextUnlocked=false,nextUnlockTimer=0,musicTimer=0,musicBus=null,musicStep=0,musicAt=0;
  // Recorded dialog for the twenty home tutorial steps; text remains visible.
  let narration=null,narrationBusy=false,narrationPaused=false;
  function duckMusic(talking){
    if(!musicBus||!audio)return;
    const at=audio.currentTime;
    musicBus.gain.cancelScheduledValues(at);
    musicBus.gain.setValueAtTime(musicBus.gain.value,at);
    musicBus.gain.linearRampToValueAtTime(talking?.14:.55,at+.18);
  }
  function stopNarration(){
    const clip=narration;narration=null;narrationBusy=false;narrationPaused=false;
    if(clip){clip.onended=null;clip.onerror=null;clip.pause();clip.currentTime=0;}
    duckMusic(false);
  }
  function stopAngryVoice(){if(angryClip){angryClip.pause();angryClip.currentTime=0;}}
  function playNarration(){
    stopNarration();
    if(!voice||steps!==homeSteps||!root?.classList.contains('is-open'))return;
    const epoch=stepEpoch;
    const clip=new Audio('audio/findy/'+String(index+1).padStart(2,'0')+'.mp3');
    narration=clip;narrationBusy=true;clip.preload='auto';clip.volume=1;
    const finish=()=>{
      if(narration!==clip||epoch!==stepEpoch)return;
      stopNarration();scheduleAuto();
    };
    clip.onended=finish;clip.onerror=finish;
    if(document.hidden){narrationPaused=true;return;}
    duckMusic(true);
    try{const playing=clip.play();if(playing)playing.catch(finish);}catch(e){finish();}
  }
  function narrationVisibility(){
    clearTimeout(autoTimer);
    if(document.hidden){
      if(narration&&narrationBusy){narration.pause();narrationPaused=true;}
      stopMusic();return;
    }
    unlockAudio();startMusic();
    if(narration&&narrationPaused&&voice&&root?.classList.contains('is-open')){
      const clip=narration;narrationPaused=false;duckMusic(true);
      const failed=()=>{if(narration===clip){stopNarration();scheduleAuto();}};
      try{const playing=clip.play();if(playing)playing.catch(failed);}catch(e){failed();}
    }
    scheduleAuto();
  }
  // Louder, distinct sound families: realistic short key clicks for input,
  // softer character blips for dialog, a whoosh for motion and chimes for success.
  function sound(type){
    if(type==='talk'&&narrationBusy)return;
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
        gain.gain.setValueAtTime(.12,now);
        gain.gain.linearRampToValueAtTime(.19,now+.004);
        gain.gain.exponentialRampToValueAtTime(.0001,now+.034);
        source.connect(filter).connect(gain).connect(ctx.destination);
        source.start(now);source.stop(now+.037);
        return;
      }
      const notes=type==='success'?[523,659,784]:
        type==='move'?[320,480]:type==='error'?[220,165]:
        type==='press'?[530,740]:type==='talk'?[520+Math.random()*110]:
        type==='idle'?[360]:[510];
      const peak=type==='talk'?.09:
        type==='success'?.20:type==='error'?.19:type==='press'?.22:
        type==='move'?.16:type==='idle'?.09:.15;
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
  // Schedule a gentle looping melody ahead in Web Audio.
  function stopMusic(){
    clearInterval(musicTimer);musicTimer=0;
    if(!musicBus)return;
    const bus=musicBus,at=audio?.currentTime||0;musicBus=null;
    bus.gain.cancelScheduledValues(at);
    bus.gain.setValueAtTime(bus.gain.value,at);
    bus.gain.linearRampToValueAtTime(0,at+.14);
    setTimeout(()=>{try{bus.disconnect()}catch(e){}},220);
  }
  function musicNote(freq,at,duration,level,type){
    const osc=audio.createOscillator(),gain=audio.createGain();
    osc.type=type;osc.frequency.setValueAtTime(freq,at);
    gain.gain.setValueAtTime(.0001,at);
    gain.gain.exponentialRampToValueAtTime(level,at+.015);
    gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
    osc.connect(gain).connect(musicBus);
    osc.start(at);osc.stop(at+duration+.01);
  }
  function scheduleMusic(){
    if(!audio||audio.state!=='running'||!musicBus)return;
    const melody=[392,440,494,587,494,440,392,0,392,494,587,659,587,494,440,0,
      392,440,494,587,659,587,494,0,440,392,330,392,440,494,392,0];
    const bass=[196,165,174.61,196,196,165,174.61,196],beat=60/108/2;
    while(musicAt<audio.currentTime+.45){
      const i=musicStep%32,n=melody[i];
      if(n)musicNote(n,musicAt,beat*.78,.12,'triangle');
      if(i%4===0)musicNote(bass[Math.floor(i/4)],musicAt,beat*3.45,.095,'sine');
      if(i%8===6)musicNote(n||392,musicAt,beat*.42,.045,'sine');
      musicStep++;musicAt+=beat;
    }
  }
  function startMusic(){
    if(musicTimer||!voice||!root?.classList.contains('is-open')||document.hidden)return;
    if(!audio||audio.state!=='running')return;
    musicBus=audio.createGain();musicBus.gain.setValueAtTime(.0001,audio.currentTime);
    musicBus.gain.linearRampToValueAtTime(narrationBusy?.14:.55,audio.currentTime+.3);
    musicBus.connect(audio.destination);
    musicAt=audio.currentTime+.05;musicStep=0;
    scheduleMusic();musicTimer=setInterval(scheduleMusic,120);
  }

  function ensure(){
    if(root)return;
    root=document.createElement('div');root.id='fcGuide';
    root.innerHTML="\n  <svg class=\"fc-guide-shade\" aria-hidden=\"true\" preserveAspectRatio=\"none\"><defs><mask id=\"fcGuideMask\" maskUnits=\"userSpaceOnUse\"><rect id=\"fcGuideMaskBase\" fill=\"white\"/><rect class=\"fc-guide-hole\" fill=\"black\" rx=\"12\"/></mask></defs><rect class=\"fc-guide-shade-fill\" fill=\"rgba(12,19,14,.78)\" mask=\"url(#fcGuideMask)\"/></svg>\n  <div class=\"fc-guide-guard fc-guide-guard-top\"></div><div class=\"fc-guide-guard fc-guide-guard-bottom\"></div>\n  <div class=\"fc-guide-guard fc-guide-guard-left\"></div><div class=\"fc-guide-guard fc-guide-guard-right\"></div>\n  <div class=\"fc-guide-outline\" aria-hidden=\"true\"></div><div class=\"fc-guide-pointer\" aria-hidden=\"true\">☝</div>\n  <div class=\"fc-guide-mascot\" aria-hidden=\"true\"><span class=\"fc-guide-bubble\">Halo!</span><span class=\"fc-guide-emote\">✦</span></div>\n  <section class=\"fc-guide-dialog\" role=\"dialog\" aria-modal=\"false\" aria-labelledby=\"fcGuideTitle\">\n    <div class=\"fc-guide-head\"><span class=\"fc-guide-brand\">FindCampus <small class=\"fc-guide-name\">Rani</small></span>\n      <div class=\"fc-guide-controls\"><button type=\"button\" class=\"fc-guide-auto\" aria-pressed=\"false\">▶ Auto</button><button type=\"button\" class=\"fc-guide-sound\" aria-pressed=\"true\">♫ Suara aktif</button><button type=\"button\" class=\"fc-guide-skip\">Lewati</button><button type=\"button\" class=\"fc-guide-close\" aria-label=\"Tutup tutorial\">×</button></div>\n    </div>\n    <h2 id=\"fcGuideTitle\"></h2><p class=\"fc-guide-story\"></p><div class=\"fc-guide-feedback\" aria-live=\"polite\"></div>\n    <div class=\"fc-guide-footer\"><div class=\"fc-guide-progress\"><div class=\"fc-guide-progress-fill\"></div></div><button type=\"button\" class=\"fc-guide-next\">Lanjut <span>→</span></button></div>\n  </section>";
    document.body.appendChild(root);
    root.querySelector('.fc-guide-mascot').insertAdjacentHTML('afterbegin',"<img class=\"fc-mascot-art\" data-pose=\"wave\" src=\"img/findy-wave.png?v=2\" alt=\"\" draggable=\"false\"><svg class=\"fc-mascot-svg\" viewBox=\"0 0 186 310\" xmlns=\"http://www.w3.org/2000/svg\" role=\"presentation\"><g class=\"fc-mascot-arm fc-mascot-arm-left\"></g><g class=\"fc-mascot-arm fc-mascot-arm-right\"></g><g class=\"fc-mascot-body\"></g></svg>");
    ['wave','point','pointleft','fire','angry','sleepy','music','lamp','qr','celebrate'].forEach(name=>{const img=new Image();img.src='img/findy-'+name+'.png?v=2'});
    motion=window.FindCampusMotion?.create(root,queueLayout)||null;
    q('.fc-guide-close').onclick=close;
    q('.fc-guide-skip').onclick=close;
    q('.fc-guide-next').onclick=e=>{e.stopPropagation();next()};
    q('.fc-guide-sound').onclick=()=>{
      unlockAudio();voice=!voice;
      q('.fc-guide-sound').setAttribute('aria-pressed',String(voice));
      q('.fc-guide-sound').textContent=voice?'♫ Audio aktif':'♫ Audio mati';
      q('.fc-guide-sound').title='Dialog Findy, musik tutorial, dan efek suara';
      if(voice){startMusic();sound('step');playNarration()}else{stopNarration();stopAngryVoice();stopMusic();scheduleAuto();}
    };
    q('.fc-guide-auto').onclick=()=>{
      unlockAudio();auto=!auto;
      q('.fc-guide-auto').setAttribute('aria-pressed',String(auto));
      q('.fc-guide-auto').textContent=auto?'❚❚ Auto':'▶ Auto';
      clearTimeout(idleTimer);scheduleAuto();if(!auto)startIdle();
    };
    document.addEventListener('visibilitychange',narrationVisibility);
    window.addEventListener('resize',queueLayout);
    window.addEventListener('scroll',queueLayout,{passive:true,capture:true});
    document.addEventListener('submit',e=>{
      if(!root?.classList.contains('is-open')||e.target?.id!=='formBuatLaporan')return;
      e.preventDefault();e.stopImmediatePropagation();
      q('.fc-guide-feedback').textContent='Ini hanya latihan: laporan tidak dikirim. Gunakan tombol Batal.';
      mascotTalk('Eits, ini masih latihan ya!','surprise',true);
      sound('error');
    },true);
    document.addEventListener('click',e=>{
      if(!root?.classList.contains('is-open')||!steps[index]?.manual||used||(!target?.isConnected&&!mobileGuideTarget))return;
      if(e.target.closest?.('.fc-guide-skip, .fc-guide-close'))return;
      if(e.composedPath().includes(target))return;
      e.preventDefault();e.stopImmediatePropagation();
      mascotAngry(steps[index].target==='#navBuat'?'Hei, klik ikon Buat Laporan yang kusorot dulu, ya! 😤':'Hei, klik Batal yang kusorot dulu, ya! 😤');
    },true);
    window.addEventListener('message',e=>{
      if(e.origin!==location.origin||e.source!==window.parent||!root?.classList.contains('is-open')||!mobileGuideTarget||used||steps[index]?.target!=='#navBuat')return;
      if(e.data?.type==='findcampus:guide:create-click'){
        if(typeof window.openModalLaporan==='function')window.openModalLaporan();
        onTarget();
      }else if(e.data?.type==='findcampus:guide:wrong-click'){
        mascotAngry('Hei, klik ikon Buat Laporan yang kusorot dulu, ya! 😤');
      }
    });
    const help=document.getElementById('fcTutorialHelp')||document.createElement('button');
    help.id='fcTutorialHelp';help.type='button';help.textContent='?';
    help.setAttribute('aria-label','Buka tutorial FindCampus');help.title='Buka tutorial';
    help.onclick=()=>{unlockAudio();open(0)};
    if(!help.isConnected)document.body.appendChild(help);
  }
  function unlockAudio(){
    const A=window.AudioContext||window.webkitAudioContext;
    if(!audio&&A)try{audio=new A()}catch(e){}
    if(audio?.state==='suspended')audio.resume().then(startMusic).catch(()=>{});
    else startMusic();
  }
  function scheduleAuto(){
    clearTimeout(autoTimer);
    if(!auto||document.hidden||narrationBusy||!root?.classList.contains('is-open')||index>=steps.length-1||!used||example)return;
    const epoch=stepEpoch;
    autoTimer=setTimeout(()=>{
      if(auto&&root?.classList.contains('is-open')&&epoch===stepEpoch&&used&&!example&&!narrationBusy&&!document.hidden)next();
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
    if(!root?.classList.contains('is-open')||auto)return;
    const epoch=stepEpoch;
    idleTimer=setTimeout(()=>{
      if(epoch!==stepEpoch||!root?.classList.contains('is-open')||auto)return;
      root.dataset.mood='waiting';root.dataset.gesture='idle';
      q('.fc-guide-bubble').textContent=used?'Aku di sini kalau kamu siap lanjut~':'Aku tunggu klikmu di tombol yang kusorot~';
    },5000);
  }
  function endDemo(){
    if(isDemoForm){
      if(typeof window.closeModalLaporan==='function')window.closeModalLaporan();
      document.getElementById('formBuatLaporan')?.reset();
      isDemoForm=false;
    }
  }

  // Tutorial-only demonstration: Findy-chan fills all example fields itself.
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
    q('.fc-guide-feedback').textContent='Perhatikan Findy-chan dan contoh yang sedang diketik...';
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
        :'Findy-chan sudah memilih contoh. Tekan Lanjut.');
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
      if(!['#heroSearch [data-filter-toggle]','#navBuat'].includes(s.target))return;
      motion?.press();sound('press');
      el.click();
      exampleTimer=setTimeout(()=>{
        if(epoch!==stepEpoch||!root?.classList.contains('is-open'))return;
        if(!used)completeExample('Findy-chan telah memperagakan tombol ini. Tekan Lanjut.');
      },460);
    },700);
  }
  function clearTarget(){stopExample(false);motion?.follow(null);if(mobileGuideTarget){mobileGuideTarget=false;window.parent.postMessage({type:'findcampus:guide:target',target:'clear',active:false},location.origin)}if(!target)return;target.classList.remove('fc-guide-target');target.removeEventListener('click',onTarget,true);target.removeEventListener('input',onInput,true);target.removeEventListener('change',onInput,true);if(resizeObserver)resizeObserver.disconnect();target=null}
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
  let angryClip=null;
  function playAngryHmph(){
    if(!voice)return;
    try{
      if(!angryClip){
        angryClip=new Audio('img/findy-angry-hmph.mp3?v=2');
        angryClip.preload='auto';
        angryClip.volume=0.95;
      }
      angryClip.pause();
      angryClip.currentTime=0;
      const playing=angryClip.play();
      if(playing&&typeof playing.catch==='function')playing.catch(()=>sound('error'));
    }catch(e){sound('error')}
  }
  function mascotAngry(message='Eits, tombol yang kutunjuk belum kepencet! 😤'){
    if(!root?.classList.contains('is-open'))return;
    clearTimeout(idleTimer);
    root.dataset.mood='angry';root.dataset.gesture='angry';
    showEmote('angry');
    mascotTalk(message,'angry');playAngryHmph();
    q('.fc-guide-feedback').textContent='Coba tombol yang sedang disorot, lalu kita lanjut.';
    root.classList.add('fc-guide-angry');
    setTimeout(()=>root?.classList.remove('fc-guide-angry'),700);
  }
  function showEmote(name='sparkle'){
    const glyph={sparkle:'✨',music:'🎵',fire:'🔥',question:'❓',lamp:'💡',celebrate:'✨',wave:'✨',sleepy:'💤',angry:'😤'};
    const pose={sparkle:'wave',wave:'wave',music:'music',fire:'fire',question:'angry',lamp:'lamp',celebrate:'celebrate',sleepy:'sleepy',angry:'angry'}[name]||'wave';
    const mascot=q('.fc-guide-mascot');
    const current=[...mascot.querySelectorAll('.fc-mascot-art')].at(-1);
    const src='img/findy-'+pose+'.png?v=2';
    if(current?.dataset.pose!==pose){
      const request=++poseRequest;
      const incoming=new Image();
      incoming.className='fc-mascot-art';
      incoming.dataset.pose=pose;
      incoming.src=src;
      incoming.alt='';
      incoming.draggable=false;
      Promise.resolve(incoming.decode?.()).then(()=>{
        if(request!==poseRequest||!root?.classList.contains('is-open'))return;
        const layers=[...mascot.querySelectorAll('.fc-mascot-art')];
        layers.slice(0,-1).forEach(el=>el.remove());
        const previous=layers.at(-1);
        previous?.getAnimations().forEach(a=>a.cancel());
        mascot.insertBefore(incoming,previous?.nextSibling||mascot.firstChild);
        if(!previous||matchMedia('(prefers-reduced-motion: reduce)').matches||!incoming.animate){
          previous?.remove();
          return;
        }
        const enter=incoming.animate([
          {opacity:0,transform:'translate3d(10px,8px,0) scale(.93) rotate(-4deg)'},
          {opacity:1,transform:'translate3d(-2px,-7px,0) scale(1.03) rotate(2deg)',offset:.7},
          {opacity:1,transform:'none'}
        ],{duration:420,easing:'cubic-bezier(.2,.8,.25,1)',fill:'forwards'});
        previous.animate([
          {opacity:1,transform:'none'},
          {opacity:0,transform:'translate3d(-8px,-5px,0) scale(.96) rotate(3deg)'}
        ],{duration:260,easing:'ease-out',fill:'forwards'});
        enter.finished.catch(()=>{}).then(()=>{previous.remove();enter.cancel()});
      },()=>{});
    }
    const el=q('.fc-guide-emote');el.textContent=glyph[name]||name||glyph.sparkle;
    el.classList.remove('is-pop');void el.offsetWidth;el.classList.add('is-pop');
    spawnEmoteBurst(glyph[name]||glyph.sparkle,name);
  }
  function spawnEmoteBurst(char,name){
    if(!root||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const host=q('.fc-guide-mascot');if(!host)return;
    host.querySelectorAll('.fc-guide-emote-extra').forEach(n=>n.remove());
    const count={music:3,sparkle:3,celebrate:4,fire:2}[name]||0;
    const spots=[[-2,34],[84,4],[10,-4],[74,40]];
    for(let i=0;i<count;i++){
      const n=document.createElement('span');
      n.className='fc-guide-emote-extra';n.setAttribute('aria-hidden','true');
      n.textContent=char;
      n.style.left=spots[i][0]+'%';n.style.top=spots[i][1]+'%';
      n.style.animationDelay=(i*.16)+'s';
      n.style.fontSize=(15+(i%2)*5)+'px';
      n.addEventListener('animationend',()=>n.remove(),{once:true});
      host.appendChild(n);
    }
  }
  function refreshNextLabel(){
    const busy=q('.fc-guide-story')?.classList.contains('is-typing')||!!example||!used;
    q('.fc-guide-next').innerHTML=steps[index]?.manual&&!used?(steps[index].target==='#navBuat'?'Tekan ikon Buat dulu':'Tekan Batal dulu'):index===steps.length-1?'Selesai <span>✓</span>':busy?'Percepat <span>»</span>':'Lanjut <span>→</span>';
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
      if(s.manual){if(s.target==='#modalLaporan .btn-outline'){isDemoForm=false;document.getElementById('formBuatLaporan')?.reset()}clearTarget();queueLayout()}
      root.classList.add('fc-guide-success');
      root.dataset.mood='success';root.dataset.gesture='celebrate';
      showEmote('celebrate');
      q('.fc-guide-bubble').textContent='Yeay! Kamu berhasil!';
      q('.fc-guide-next').classList.add('ready');
      q('.fc-guide-next').setAttribute('aria-disabled','false');
      refreshNextLabel();
      q('.fc-guide-feedback').textContent='Berhasil! Lihat hasilnya, lalu tekan Lanjut.';
      clearTimeout(idleTimer);
      scheduleAuto();if(!auto)startIdle();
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
    if(example?.el===target)return; // ignore events while Findy-chan is demonstrating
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
  function visibleTarget(s){for(const selector of [s.target,s.fallback]){if(!selector)continue;const match=all(selector).find(e=>e.getClientRects().length&&!e.closest('[hidden]')&&getComputedStyle(e).visibility!=='hidden');if(match)return match}return null}
  function layout(){
    if(!root?.classList.contains('is-open'))return;
    const dialog=q('.fc-guide-dialog'),mascot=q('.fc-guide-mascot');
    const W=innerWidth,H=innerHeight,mobile=W<=700;
    const dw=dialog.offsetWidth,dh=dialog.offsetHeight;
    root.dataset.mascotCompact='false';

    // Mobile uses fixed safe zones. The previous free-space solver could put
    // Findy outside the visible area when the target/dialog consumed most of
    // the viewport.
    if(mobile){
      const navReserve=104,topSafe=12,bottom=H-navReserve;
      const r=target?.isConnected&&target.getClientRects().length?target.getBoundingClientRect():null;

      // Keep the story panel in a predictable dock. Prefer the bottom dock;
      // only move it above when it would cover the highlighted target.
      dialog.style.width='';
      const bottomDock=bottom-dh-12;
      const topDock=topSafe+8;
      let dy=bottomDock;
      if(r&&r.bottom+18>bottomDock&&r.top<bottom)dy=topDock;
      dy=Math.max(topSafe,Math.min(bottom-dh-10,dy));
      dialog.style.left='12px';
      dialog.style.top=dy+'px';

      // Full-size Findy. Place her in the largest visible lane next to the
      // target; never shrink her into the tiny left-edge version.
      root.dataset.mascotCompact='false';
      const mw=mascot?.offsetWidth||150,mh=mascot?.offsetHeight||235;
      const aimX=r?r.left+r.width/2:W/2,aimY=r?r.top+r.height/2:H/2;
      let mx;
      if(r){
        const rightSpace=W-r.right,leftSpace=r.left;
        mx=rightSpace>=mw+14?Math.min(W-mw-10,r.right+12):
           leftSpace>=mw+14?Math.max(10,r.left-mw-12):
           (aimX<W/2?W-mw-10:10);
      }else mx=10;
      const upperStart=topSafe+42,upperEnd=dy-12;
      const lowerStart=dy+dh+12,lowerEnd=bottom-8;
      let my;
      if(r&&r.bottom+mh+14<=upperEnd)my=r.bottom+12;
      else if(r&&r.top-mh-14>=upperStart)my=r.top-mh-12;
      else if(upperEnd-upperStart>=mh)my=Math.max(upperStart,upperEnd-mh);
      else if(lowerEnd-lowerStart>=mh)my=lowerStart;
      else my=Math.max(upperStart,Math.min(bottom-mh-8,(r?.top||upperStart)));
      motion?.moveTo(
        Math.max(10,Math.min(W-mw-10,mx)),
        Math.max(upperStart,Math.min(bottom-mh-8,my)),
        aimX,aimY
      );
      return;
    }
    let dx=(W-dw)/2,dy=H-dh-16;
    if(!target||!target.isConnected||!target.getClientRects().length){
      dialog.style.left=Math.max(8,dx)+'px';dialog.style.top=Math.max(8,dy)+'px';
      motion?.moveTo(Math.max(8,W/2-(mascot?.offsetWidth||200)/2),Math.max(100,Math.min(H*.22,H-dh-310)),W/2,H*.42);
      return;
    }
    const r=target.getBoundingClientRect(),pad=9;
    const x=Math.max(4,r.left-pad),y=Math.max(4,r.top-pad),w=Math.max(0,Math.min(W-4,r.right+pad)-x),h=Math.max(0,Math.min(H-4,r.bottom+pad)-y);
    const dockY={bottom:H-dh-16,top:16};
    const covers=top=>y<top+dh+10&&y+h>top-10;
    const order=dialogDock==='top'?['top','bottom']:['bottom','top'];
    const free=order.find(k=>!covers(dockY[k]));
    if(free){dialogDock=free;dy=dockY[free];dialog.style.width='';}
    else{dialog.style.width='';dy=y>H/2?dockY.top:dockY.bottom;}
    dialog.style.left=Math.max(8,dx)+'px';dialog.style.top=Math.max(8,dy)+'px';
    const mw=mascot?.offsetWidth||220,mh=mascot?.offsetHeight||367;
    const mx=Math.max(8,Math.min(W-mw-8,r.right+24));
    const my=Math.max(54,Math.min(H-mh-8,r.top-mh*.45));
    motion?.moveTo(mx,my,x+w/2,y+h/2);
  }
  function bind(s){
    clearTarget();used=!(s.kind||s.demo==='radio');
    if(s.shellTarget&&window.parent!==window){
      mobileGuideTarget=true;
      window.parent.postMessage({type:'findcampus:guide:target',target:'shell',selector:s.shellTarget,active:true,title:s.title},location.origin);
    }
    const feedback=q('.fc-guide-feedback'),nextButton=q('.fc-guide-next');
    feedback.textContent=index===steps.length-1?'Tekan Selesai untuk menutup panduan.':s.manual?(s.target==='#navBuat'?'Sekarang giliranmu: tekan ikon Buat Laporan yang disorot.':'Sekarang giliranmu: tekan Batal yang disorot.'):used?'Tekan Lanjut untuk melihat fitur berikutnya.':'Findy-chan akan memperagakan fitur ini, lalu tombol Lanjut aktif.';
    nextButton.setAttribute('aria-disabled',String(!used));
    nextButton.classList.toggle('ready',used);
    clearTimeout(idleTimer);
    if(!s.target){queueLayout();return}
    if(s.target.startsWith('#lap')||s.target.startsWith('#formBuatLaporan')||s.target.startsWith('#modalLaporan')){
      if(!document.getElementById('modalLaporan')?.classList.contains('active')&&typeof window.openModalLaporan==='function'){
        window.openModalLaporan();isDemoForm=true;
      }
    }
    if(s.target==='#filterLokasi'&&!q('#filterPanel')?.classList.contains('open'))q('#heroSearch [data-filter-toggle]')?.click();
    if(s.manual&&s.target==='#navBuat'&&window.parent!==window&&!visibleTarget(s)){
      mobileGuideTarget=true;
      window.parent.postMessage({type:'findcampus:guide:target',target:'create',active:true},location.origin);
      queueLayout();return;
    }
    if((location.pathname.split('/').pop()||'').split('.')[0]==='chat'){
      if(s.target?.includes('chat-list')||s.target?.includes('listPercakapan'))window.fcChatShowList?.();
      else window.fcChatShowRoom?.();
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
        else completeExample('Findy-chan sudah menunjukkan kolom ini. Tekan Lanjut.');
      }else if(s.kind==='click'&&!s.manual){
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
    stopNarration();stopAngryVoice();
    const s=steps[index];
    stepEpoch++;
    root.dataset.role='findy';root.dataset.mood='talking';root.dataset.gesture=(s.emote==='celebrate'?'celebrate':!s.target?'wave':s.kind==='input'?'typing':'point');root.style.setProperty('--pose',s.pose);
    q('.fc-guide-name').textContent='Findy-chan';
    showEmote(s.emote||'sparkle');
    q('.fc-guide-dialog h2').textContent=s.title;
    q('.fc-guide-progress-fill').style.width=((index+1)/steps.length*100)+'%';
    q('.fc-guide-next').classList.toggle('ready',!(s.kind||s.demo==='radio'));
    q('.fc-guide-next').innerHTML=index===steps.length-1?'Selesai <span>✓</span>':'Percepat <span>»</span>';
    clearTimeout(autoTimer);
    mascotTalk(s.kind==='input'?'Aku tunggu kamu mengisi, ya~':s.emote==='celebrate'?'Yeay! Kita berhasil!':'Lihat yang kutunjuk!', 'talking');
    sound(index===0?'step':'move');playNarration();
    typeInto(q('.fc-guide-dialog p'),s.text,23,()=>{
      if(root?.classList.contains('is-open')){
        root.dataset.mood='waiting';root.dataset.gesture=used?'idle':s.kind==='input'?'typing':'point';startIdle();
        refreshNextLabel();scheduleAuto();
      }
    });
    bind(s);
    unlockNextAfterOneSecond(stepEpoch);
    queueLayout();
  }
  function open(n=0){ensure();if(root.classList.contains('is-open'))close();if(window.parent!==window)window.parent.postMessage({type:'findcampus:guide:state',open:true},location.origin);steps=currentGuideSteps();dialogDock='bottom';index=Math.max(0,Math.min(n,steps.length-1));root.classList.add('is-open');unlockAudio();startMusic();motion?.start();render()}
  function close(){stopNarration();stopAngryVoice();stopMusic();clearTimeout(nextUnlockTimer);nextUnlocked=false;stopExample(false);clearTarget();
    if(searchBeforeDemo!==null){const el=q('#filterKeyword');if(el)el.value=searchBeforeDemo;searchBeforeDemo=null;}motion?.stop();clearTimeout(timer);clearTimeout(idleTimer);clearTimeout(autoTimer);if(resizeObserver)resizeObserver.disconnect();endDemo();root?.querySelectorAll('.is-typing').forEach(el=>{clearTimeout(el._fcTypeTimer);el.classList.remove('is-typing')});if(window.speechSynthesis)speechSynthesis.cancel();root?.classList.remove('is-open');if(window.parent!==window)window.parent.postMessage({type:'findcampus:guide:state',open:false},location.origin);localStorage.setItem(KEY,'1')}

  function unlockNextAfterOneSecond(epoch){
    clearTimeout(nextUnlockTimer);
    nextUnlocked=index===steps.length-1;
    root.dataset.nextReady=String(nextUnlocked);
    const btn=q('.fc-guide-next');
    if(nextUnlocked){
      btn.setAttribute('aria-disabled','false');
      btn.classList.add('ready');
      return;
    }
    btn.setAttribute('aria-disabled','true');
    btn.classList.remove('ready');
    nextUnlockTimer=setTimeout(()=>{
      if(!root?.classList.contains('is-open')||epoch!==stepEpoch)return;
      nextUnlocked=true;
      root.dataset.nextReady='true';
      btn.setAttribute('aria-disabled','false');
      btn.classList.add('ready');refreshNextLabel();
      q('.fc-guide-feedback').textContent=steps[index]?.manual?(steps[index].target==='#navBuat'?'Tekan ikon Buat Laporan yang disorot.':'Tekan tombol Batal yang disorot untuk menutup form latihan.'):example?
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
      }else if(s.target==='#navBuat'&&!s.manual){
        if(!document.getElementById('modalLaporan')?.classList.contains('active')){
          if(typeof window.openModalLaporan==='function')window.openModalLaporan();
          else target?.click();
        }
        isDemoForm=true;
      }
    }
  }
  function scrollTargetOnlyIfNeeded(el){
    if(el.closest('#filterPanel'))return;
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
    const mobileBottom=innerWidth<=700?Math.max(104,innerHeight*.11):margin;
    if(r.top<margin||r.bottom>innerHeight-mobileBottom){
      el.scrollIntoView({behavior:'smooth',block:'center',inline:'nearest'});
    }
  }
  function next(){
    if(!root?.classList.contains('is-open'))return;
    if(index===steps.length-1){close();return;}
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
    if(s.target==='#filterKeyword'&&searchBeforeDemo!==null){
      const el=q('#filterKeyword');if(el)el.value=searchBeforeDemo;searchBeforeDemo=null;
    }
    if(s.target==='#filterPanel'&&typeof window.closeFilterPanel==='function')window.closeFilterPanel();
    index++;
    render();
  }
  window.fcOpenTutorial=open;document.addEventListener('keydown',e=>{if(e.key==='Escape'&&root?.classList.contains('is-open'))close()});
  document.addEventListener('DOMContentLoaded',()=>{if(!q('.navbar')&&!document.body.classList.contains('admin-page'))return;ensure();const p=location.pathname.split('/').pop();if(!localStorage.getItem(KEY)&&localStorage.getItem('token')&&(p==='beranda.html'||p==='beranda')&&new URLSearchParams(location.search).get('tab')!=='riwayat')setTimeout(()=>open(0),900)});
})();

