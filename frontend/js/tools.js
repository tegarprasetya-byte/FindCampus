
const tool=document.getElementById('toolContent'),params=new URLSearchParams(location.search),tab=document.body.dataset.feature || ({'tersimpan.html':'saved','cari-foto.html':'visual','scan-qr.html':'pickup'})[fcPageName()];
const titles={saved:['Barang tersimpan','Simpan barang yang ingin diperiksa kembali.'],visual:['AI Visual Search','Bandingkan foto barang dengan laporan aktif.'],pickup:['Scan QR & Pengambilan','Sepakati jadwal dengan pihak lain, lalu verifikasi QR saat bertemu.']};
document.getElementById('toolTitle').textContent=titles[tab][0];document.getElementById('toolSubtitle').textContent=titles[tab][1];
function cards(items){return '<div class="tool-grid">'+items.map(r=>'<article class="tool-card">'+(r.foto_utama?'<img src="'+escapeHtml(r.foto_utama)+'" alt="Foto barang">':'')+jenisBadge(r.jenis)+'<h3>'+escapeHtml(r.nama_barang)+'</h3><p>'+escapeHtml(r.nama_lokasi||'-')+'</p>'+(r.visual_score!==undefined?'<p>Skor kemiripan klasifikasi: '+Number(r.visual_score)+'%</p>':'')+'<div class="tool-actions"><a class="btn-outline btn-sm" href="detail.html?id='+Number(r.id_laporan)+'&from='+tab+'">Lihat detail</a>'+saveButton(r.id_laporan)+'</div></article>').join('')+'</div>';}

/* Tersimpan uses the same compact, warm-sand report card language as Beranda.
   Keep visual-search cards separate so its result layout does not change. */
function savedCards(items) {
  const icons = {
    image: '<svg aria-hidden="true" viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>',
    location: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    calendar: '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>'
  };
  return '<div class="tool-grid fc-saved-grid">' + items.map(r => {
    const id = Number(r.id_laporan);
    const name = escapeHtml(r.nama_barang || 'Barang tanpa nama');
    const location = escapeHtml([r.nama_lokasi, r.detail_lokasi].filter(Boolean).join(', ') || 'Lokasi belum dicantumkan');
    const date = r.waktu_kejadian || r.waktu;
    const dateLine = date ? '<p class="fc-saved-meta">' + icons.calendar + '<span>' + escapeHtml(formatTanggal(date, true)) + '</span></p>' : '';
    const source = String(r.foto_utama || '');
    const photo = source && (/^https?:\/\//i.test(source) || source.startsWith('/') || !/^[a-z][a-z\d+.-]*:/i.test(source))
      ? '<img src="' + escapeHtml(/^https?:\/\//i.test(source) || source.startsWith('/') ? source : '/uploads/' + encodeURIComponent(source)) +
        '" alt="Foto ' + name + '" loading="lazy" decoding="async" onerror="this.style.display=\'none\'">'
      : '';
    const status = r.status ? '<span class="fc-saved-status">' +
      escapeHtml((typeof STATUS_INFO !== 'undefined' && STATUS_INFO[r.status] ? STATUS_INFO[r.status].label : String(r.status).replace(/_/g, ' '))) +
      '</span>' : '';
    return '<article class="fc-saved-card">' +
      '<div class="fc-saved-photo">' +
        '<span class="fc-saved-placeholder">' + icons.image + '<span>Foto tidak tersedia</span></span>' + photo +
      '</div>' +
      '<div class="fc-saved-body">' +
        '<h3 class="fc-saved-title">' + name + '</h3>' +
        '<div class="fc-saved-badges"><span class="fc-saved-jenis">' + (r.jenis === 'hilang' ? 'Hilang' : 'Ditemukan') + '</span>' + status + '</div>' +
        '<div class="fc-saved-details"><p class="fc-saved-meta">' + icons.location + '<span>' + location + '</span></p>' + dateLine + '</div>' +
        '<div class="fc-saved-actions"><a class="fc-saved-detail" href="detail.html?id=' + id + '&from=saved">Lihat Detail</a>' +
          saveButton(id, { compact: true }) + '</div>' +
      '</div>' +
    '</article>';
  }).join('') + '</div>';
}

let savedPageNumber=1;
async function savedPage(page=savedPageNumber){const r=await refreshSaved(page);if(!r){tool.textContent='Gagal memuat barang tersimpan.';return;}savedPageNumber=r.page||1;const visible=new Set((r.visible_ids||r.data.map(x=>x.id_laporan)).map(Number));tool.innerHTML=(r.data.length?savedCards(r.data):'<p>Belum ada barang tersimpan.</p>')+(r.pages>1?'<div class="tool-actions" style="margin-top:16px"><button class="btn-outline" id="savedPrev" '+(savedPageNumber<=1?'disabled':'')+'>Sebelumnya</button><span>Halaman '+savedPageNumber+' / '+r.pages+'</span><button class="btn-outline" id="savedNext" '+(savedPageNumber>=r.pages?'disabled':'')+'>Berikutnya</button></div>':'')+r.ids.filter(x=>!visible.has(Number(x))).map(id=>'<div class="tool-card">Laporan tidak lagi tersedia '+saveButton(id)+'</div>').join('');refreshSaveButtons();document.getElementById('savedPrev')?.addEventListener('click',()=>savedPage(savedPageNumber-1));document.getElementById('savedNext')?.addEventListener('click',()=>savedPage(savedPageNumber+1));}

let camera=null,scanTimer=null;
function stopCamera(){if(camera)camera.getTracks().forEach(t=>t.stop());camera=null;if(scanTimer)clearInterval(scanTimer);scanTimer=null;}
window.addEventListener('pagehide',stopCamera);
function qrScanner(){return '<form id="scanForm" class="tool-form"><label>Kode QR atau kode manual<input class="form-control" id="scanCode" placeholder="FC1:..." required></label><div class="tool-actions"><button class="btn-yellow">Verifikasi kode</button><button type="button" class="btn-outline" id="startCam">Scan dengan kamera</button><button type="button" class="btn-outline" id="stopCam">Hentikan kamera</button></div><label>Atau pilih gambar QR<input type="file" id="qrFile" accept="image/*"></label><video class="tool-video" id="scanVideo" hidden playsinline muted></video><p class="tool-notice" id="scanMsg">Jika browser tidak mendukung pemindaian, gunakan kode manual yang ditampilkan penemu.</p></form>';}
async function scanCode(code){const m=String(code).trim().match(/^FC1:(\d+):[a-f0-9]{32}$/);if(!m){toast('Format kode tidak valid.','error');return;}try{const r=await apiFetch('/pengambilan/'+Number(m[1])+'/scan',{method:'POST',body:JSON.stringify({code:String(code).trim()})});stopCamera();toast(r.message,'success');if(r.data?.selesai){location.href='detail.html?id='+Number(m[1])+'&from=pickup';return;}await pickupPage();}catch(e){toast(e.message,'error');}}
function bindScanner(){const form=document.getElementById('scanForm'),field=document.getElementById('scanCode'),video=document.getElementById('scanVideo'),msg=document.getElementById('scanMsg');form.onsubmit=e=>{e.preventDefault();scanCode(field.value);};document.getElementById('stopCam').onclick=()=>{stopCamera();video.hidden=true;};document.getElementById('startCam').onclick=async()=>{if(!('BarcodeDetector' in window)||!navigator.mediaDevices?.getUserMedia){msg.textContent='Pemindaian kamera tidak didukung. Masukkan kode manual.';return;}try{stopCamera();const detector=new BarcodeDetector({formats:['qr_code']});camera=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});video.srcObject=camera;video.hidden=false;await video.play();let busy=false;scanTimer=setInterval(async()=>{if(busy)return;busy=true;try{const x=await detector.detect(video);if(x.length){field.value=x[0].rawValue;stopCamera();video.hidden=true;await scanCode(field.value);}}catch{}finally{busy=false;}},350);}catch(e){stopCamera();msg.textContent='Kamera tidak dapat dibuka. Gunakan kode manual.';}};document.getElementById('qrFile').onchange=async e=>{if(!e.target.files[0])return;if(!('BarcodeDetector' in window)){msg.textContent='Browser tidak mendukung pemindaian gambar QR. Gunakan kode manual.';return;}try{const image=await createImageBitmap(e.target.files[0]);const x=await new BarcodeDetector({formats:['qr_code']}).detect(image);image.close();if(x.length){field.value=x[0].rawValue;await scanCode(field.value);}else msg.textContent='QR tidak ditemukan.';}catch{msg.textContent='Gambar tidak dapat dibaca.';}};}
async function pickupPage(){stopCamera();const {data}=await apiFetch('/pengambilan');tool.innerHTML='<h2>Verifikasi QR</h2><p class="tool-notice">Pindai hanya setelah menerima barang. QR atau kode manual yang valid langsung menyelesaikan serah terima.</p>'+qrScanner()+'<h2 style="margin:22px 0 12px">Pengambilan aktif</h2><div id="pickupCards"></div>';bindScanner();const host=document.getElementById('pickupCards');if(!data.length){host.textContent='Belum ada klaim diterima yang siap diambil.';return;}data.sort((a,b)=>Number(b.id_laporan===Number(params.get('id')))-Number(a.id_laporan===Number(params.get('id'))));for(const r of data){const id=Number(r.id_laporan),s=r.jadwal,c=document.createElement('article');c.className='tool-card';c.innerHTML='<h2>'+escapeHtml(r.nama_barang)+'</h2><p>Peran: '+escapeHtml(r.role)+'</p><p>Jadwal: '+(s?escapeHtml(s.status)+' · '+escapeHtml(new Date(s.waktu).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'}))+' WIB · '+escapeHtml(s.tempat):'Belum diusulkan')+'</p><form class="tool-form"><label>Waktu (WIB)<input class="form-control" name="waktu" type="datetime-local" required></label><label>Tempat pengambilan<input class="form-control" name="tempat" maxlength="255" required></label><button class="btn-yellow">Usulkan / ubah jadwal</button></form><div class="tool-actions">'+(s&&s.status==='menunggu'&&Number(s.diusulkan_oleh)!==Number(currentUser.id_user)?'<button class="btn-navy" data-action="setujui">Setujui jadwal</button><button class="btn-outline" data-action="tolak">Tolak jadwal</button>':'')+(r.role==='penemu'&&!r.qr?.used_at?'<button class="btn-outline" data-qr>Buat QR serah terima (10 menit)</button>':'')+'<a class="btn-outline" href="detail.html?id='+id+'&from=pickup">Lihat detail barang</a></div><p>'+ (r.qr?.used_at?'QR sudah dipindai sebelum pembaruan. Gunakan konfirmasi manual jika masih diperlukan.':'QR belum diverifikasi.')+'</p><div class="qr-result"></div>';host.appendChild(c);const form=c.querySelector('form');form.onsubmit=async e=>{e.preventDefault();try{await apiFetch('/pengambilan/'+id+'/jadwal',{method:'PUT',body:JSON.stringify({aksi:'usul',waktu:new Date(form.waktu.value+'+07:00').toISOString(),tempat:form.tempat.value,revisi:s?.revisi})});toast('Usulan dikirim.','success');await pickupPage();}catch(e){toast(e.message,'error');}};c.querySelectorAll('[data-action]').forEach(b=>b.onclick=async()=>{try{await apiFetch('/pengambilan/'+id+'/jadwal',{method:'PUT',body:JSON.stringify({aksi:b.dataset.action,revisi:s.revisi})});await pickupPage();}catch(e){toast(e.message,'error');}});const qr=c.querySelector('[data-qr]');if(qr)qr.onclick=async()=>{if(!confirm('Buat QR setelah barang siap diserahkan kepada pemilik yang terverifikasi? Scan yang valid langsung menyelesaikan laporan.'))return;qr.disabled=true;try{const {data}=await apiFetch('/pengambilan/'+id+'/qr',{method:'POST'});const out=c.querySelector('.qr-result');out.innerHTML='<canvas class="tool-qr" aria-label="Kode QR pengambilan"></canvas><p>Scan setelah barang benar-benar diterima. Kode manual (rahasia, berlaku 10 menit):</p><p class="tool-code"></p>';drawPickupQR(out.querySelector('canvas'),data.code);out.querySelector('.tool-code').textContent=data.code;}catch(e){toast(e.message,'error');}finally{qr.disabled=false;}};}}

let visualStream = null;
let visualBusy = false;
function stopVisualCamera() {
  if (visualStream) visualStream.getTracks().forEach(track => track.stop());
  visualStream = null;
  const video = document.getElementById('visualCameraVideo');
  if (video) video.srcObject = null;
  const preview = document.getElementById('visualCameraPreview');
  if (preview) preview.hidden = true;
}
window.addEventListener('pagehide', stopVisualCamera);
window.addEventListener('message', (event) => {
  if (event.origin === location.origin && event.data?.type === 'findcampus:frame:visible' && event.data.visible === false) stopVisualCamera();
});

async function visualSearchPhoto(file) {
  const form = document.getElementById('visualForm');
  const out = document.getElementById('visualResult');
  const searchBtn = document.getElementById('visualSearchBtn');
  const takeBtn = document.getElementById('visualCaptureBtn');
  const cameraBtn = document.getElementById('visualOpenCamera');
  if (!file || visualBusy) return;
  visualBusy = true;
  [searchBtn, takeBtn, cameraBtn].forEach(btn => { if (btn) btn.disabled = true; });
  out.textContent = 'Menganalisis foto...';
  try {
    if (!file.type.startsWith('image/')) throw new Error('Pilih foto atau ambil gambar barang terlebih dahulu.');
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 512 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .85));
    if (!blob) throw new Error('Foto tidak bisa diproses.');
    const fd = new FormData();
    fd.append('foto', blob, 'query.jpg');
    fd.append('kategori', form.elements.namedItem('kategori').value);
    const result = await apiFetch('/visual-search', {method:'POST', body: fd});
    out.innerHTML = '<p class="tool-notice">' + Number(result.dibandingkan) + ' kandidat diperiksa.</p>' +
      (result.data.length ? cards(result.data) : '<p>Belum ada hasil yang cukup mirip. Coba kategori atau foto lain.</p>');
    refreshSaveButtons();
  } catch (error) {
    out.textContent = error.message || 'Pencarian gagal.';
  } finally {
    visualBusy = false;
    [searchBtn, takeBtn, cameraBtn].forEach(btn => { if (btn) btn.disabled = false; });
  }
}

async function visualPage() {
  tool.innerHTML = `
    <h2>Cari dengan foto</h2>
    <p class="tool-notice">ResNet-50 membandingkan kategori objek dari foto. Maksimal 6 laporan terbaru yang memiliki foto; hasil bukan bukti kepemilikan. Foto pencarian dikirim ke Cloudflare AI untuk analisis, tidak disimpan sebagai laporan. Hindari foto identitas atau data sensitif.</p>
    <form class="tool-form" id="visualForm">
      <div class="fc-visual-choose">
        <button class="btn-yellow" type="button" id="visualOpenCamera">📷 Ambil Foto Langsung</button>
        <label class="fc-visual-file-label">Atau unggah foto
          <input name="foto" type="file" accept="image/jpeg,image/png,image/webp">
        </label>
      </div>
      <input id="visualCameraFallback" type="file" accept="image/*" capture="environment" hidden aria-label="Ambil foto dengan kamera">
      <div id="visualCameraPreview" class="fc-visual-camera" hidden>
        <video id="visualCameraVideo" playsinline autoplay muted aria-label="Pratinjau kamera"></video>
        <div class="tool-actions">
          <button type="button" id="visualCaptureBtn" class="btn-yellow">📸 Foto & Cari Sekarang</button>
          <button type="button" id="visualCancelCamera" class="btn-outline">Tutup Kamera</button>
        </div>
      </div>
      <label>Kategori (opsional)
        <select name="kategori" class="form-control"><option value="">Semua kategori</option></select>
      </label>
      <button type="submit" id="visualSearchBtn" class="btn-outline">Cari menggunakan foto unggahan</button>
    </form>
    <div id="visualResult" role="status" aria-live="polite"></div>`;
  const form = document.getElementById('visualForm');
  const fileInput = form.elements.namedItem('foto');
  const fallback = document.getElementById('visualCameraFallback');
  const cameraBtn = document.getElementById('visualOpenCamera');
  const cameraPreview = document.getElementById('visualCameraPreview');
  const video = document.getElementById('visualCameraVideo');
  const captureBtn = document.getElementById('visualCaptureBtn');
  const cancelBtn = document.getElementById('visualCancelCamera');
  const out = document.getElementById('visualResult');
  try {
    const {data} = await apiFetch('/master/kategori');
    form.elements.namedItem('kategori').insertAdjacentHTML('beforeend',
      data.map(x => '<option value="' + Number(x.id_kategori) + '">' + escapeHtml(x.nama_kategori) + '</option>').join(''));
  } catch { /* Kategori tetap opsional jika endpoint master gagal. */ }

  cameraBtn.addEventListener('click', async () => {
    if (visualBusy) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      fallback.click();
      return;
    }
    try {
      stopVisualCamera();
      visualStream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: {facingMode: {ideal:'environment'}}
      });
      video.srcObject = visualStream;
      cameraPreview.hidden = false;
      await video.play();
      video.scrollIntoView({behavior:'smooth',block:'nearest'});
    } catch (error) {
      stopVisualCamera();
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        out.textContent = 'Izin kamera ditolak. Aktifkan izin kamera atau gunakan unggah foto.';
      } else {
        // The native camera capture remains a fallback for browsers without in-page camera.
        fallback.click();
      }
    }
  });

  captureBtn.addEventListener('click', async () => {
    if (visualBusy || !video.videoWidth || !video.videoHeight) {
      out.textContent = 'Kamera belum siap. Coba lagi.';
      return;
    }
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1024 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    const photo = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .9));
    stopVisualCamera();
    if (photo) await visualSearchPhoto(photo);
    else out.textContent = 'Foto gagal diambil. Coba ulangi.';
  });
  cancelBtn.addEventListener('click', stopVisualCamera);
  fallback.addEventListener('change', async () => {
    const photo = fallback.files?.[0];
    if (photo) {
      stopVisualCamera();
      await visualSearchPhoto(photo);
      fallback.value = '';
    }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const photo = fileInput.files?.[0];
    if (!photo) { out.textContent = 'Pilih foto terlebih dahulu atau tekan Ambil Foto Langsung.'; return; }
    stopVisualCamera();
    await visualSearchPhoto(photo);
  });
}

(async()=>{try{await requireLogin();mountBell(document.getElementById('bellMount'));mountUserMenu();if(tab==='saved'){await savedPage();document.addEventListener('savedchange',()=>savedPage());}else if(tab==='pickup')await pickupPage();else if(tab==='visual')await visualPage();else throw new Error('Halaman fitur tidak dikenali.');}catch(e){tool.textContent=e.message||'Tidak dapat memuat fitur.';}})();
