/* FindCampus | Pusat Jadwal Serah Terima. Menggunakan apiFetch, qrScanner, dan QR existing. */
let pickupView = new URLSearchParams(location.search).get('tab') === 'riwayat' ? 'riwayat' : 'aktif';

function pickupTime(iso) {
  if(!iso)return 'Belum ditentukan';
  const d=new Date(iso);
  return Number.isFinite(d.getTime())
    ? d.toLocaleString('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})+' WIB'
    : 'Waktu tidak valid';
}
function pickupLocalTime(iso) {
  if(!iso)return '';
  const d=new Date(iso);
  return Number.isFinite(d.getTime())
    ? new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(d).replace(' ','T')
    : '';
}
function pickupBadge(item) {
  if(item.status_laporan==='dikembalikan')return ['Selesai','done'];
  if(!item.jadwal)return ['Belum dijadwalkan','empty'];
  const labels={menunggu:['Menunggu persetujuan','pending'],disetujui:['Jadwal disetujui','approved'],ditolak:['Usulan ditolak','rejected']};
  return labels[item.jadwal.status]||['Perlu diperiksa','empty'];
}
async function renderPickupHub(view) {
  stopCamera();
  if(view)pickupView=view==='riwayat'?'riwayat':'aktif';
  const {data}=await apiFetch('/pengambilan');
  const all=Array.isArray(data)?data:[];
  const active=all.filter(x=>x.status_laporan!=='dikembalikan');
  const historyItems=all.filter(x=>x.status_laporan==='dikembalikan');
  const selected=(pickupView==='riwayat'?historyItems:active).slice();
  const focused=Number(new URLSearchParams(location.search).get('id'));
  selected.sort((a,b)=>
    Number(Number(b.id_laporan)===focused)-Number(Number(a.id_laporan)===focused) ||
    ((Date.parse(b.jadwal?.waktu||0)||0)-(Date.parse(a.jadwal?.waktu||0)||0)));
  tool.innerHTML=
    '<div class="fc-pickup-toolbar"><div class="fc-pickup-tabs" role="group" aria-label="Filter jadwal">'+
      '<button type="button" data-pickup-tab="aktif" class="fc-pickup-tab" aria-pressed="'+(pickupView==='aktif')+'">Jadwal Aktif <span>'+active.length+'</span></button>'+
      '<button type="button" data-pickup-tab="riwayat" class="fc-pickup-tab" aria-pressed="'+(pickupView==='riwayat')+'">Riwayat <span>'+historyItems.length+'</span></button>'+
    '</div><button type="button" id="pickupShowScan" class="btn-outline">⌗ Scan QR</button></div>'+
    '<section id="pickupScanPanel" class="fc-pickup-scan" hidden><h2>Scan QR serah terima</h2>'+
      '<p class="tool-notice">Pindai hanya setelah barang benar-benar diterima. QR yang valid langsung menandai laporan selesai.</p>'+
      qrScanner()+'</section>'+
    '<div class="fc-pickup-heading"><h2>'+(pickupView==='riwayat'?'Riwayat pengembalian':'Jadwal serah terima aktif')+'</h2>'+
      '<p>'+(pickupView==='riwayat'?'Daftar pengembalian yang selesai dan jadwal terakhirnya.':'Ajukan, setujui, ubah jadwal, dan akses QR tanpa membuka detail barang.')+'</p></div>'+
    '<div id="pickupCards" class="fc-pickup-list"></div>';
  document.querySelectorAll('[data-pickup-tab]').forEach(button=>{
    button.onclick=()=>{if(pickupView!==button.dataset.pickupTab)renderPickupHub(button.dataset.pickupTab).catch(e=>toast(e.message,'error'));};
  });
  bindScanner();
  const panel=document.getElementById('pickupScanPanel');
  const toggle=document.getElementById('pickupShowScan');
  toggle.setAttribute('aria-controls','pickupScanPanel');
  toggle.setAttribute('aria-expanded','false');
  toggle.onclick=()=>{
    panel.hidden=!panel.hidden;
    toggle.setAttribute('aria-expanded',String(!panel.hidden));
    if(!panel.hidden)document.getElementById('scanCode').focus();else stopCamera();
  };
  const host=document.getElementById('pickupCards');
  if(!selected.length){
    host.innerHTML='<div class="fc-pickup-empty"><strong>'+(pickupView==='riwayat'?'Belum ada pengembalian yang selesai.':'Belum ada jadwal serah terima.')+'</strong>'+
      '<p>'+(pickupView==='riwayat'?'Setelah barang dikembalikan, hasilnya akan muncul di sini.':'Jadwal akan muncul ketika klaim barang temuan sudah diterima.')+'</p>'+
      '<a class="btn-outline" href="beranda.html">Jelajahi laporan</a></div>';
    return;
  }
  for(const item of selected){
    const id=Number(item.id_laporan);
    if(!Number.isSafeInteger(id)||id<1)continue;
    const schedule=item.jadwal,tag=pickupBadge(item);
    const card=document.createElement('article');
    card.className='fc-pickup-card';
    card.innerHTML=
      '<header class="fc-pickup-card-head"><div><span class="fc-pickup-role">'+(item.role==='penemu'?'Sebagai penemu':'Sebagai pemilik')+'</span>'+
      '<h3>'+escapeHtml(item.nama_barang||'Barang')+'</h3></div>'+
      '<span class="fc-pickup-badge is-'+tag[1]+'">'+escapeHtml(tag[0])+'</span></header>'+
      '<div class="fc-pickup-details"><p>📅 <span>'+escapeHtml(pickupTime(schedule?.waktu))+'</span></p>'+
      '<p>📍 <span>'+escapeHtml(schedule?.tempat||'Tempat belum ditentukan')+'</span></p></div>'+
      '<div class="fc-pickup-actions"></div>'+
      (pickupView==='riwayat'
        ? '<p class="fc-pickup-summary">✓ Barang sudah dikembalikan. Kode QR tidak dapat digunakan kembali.</p>'
        : '<div class="fc-pickup-edit"><details><summary>'+(schedule?'Ubah atau usulkan ulang jadwal':'Ajukan jadwal serah terima')+'</summary>'+
            '<form class="tool-form"><label>Waktu pertemuan (WIB)<input class="form-control" name="waktu" type="datetime-local" required></label>'+
            '<label>Tempat serah terima<input class="form-control" name="tempat" maxlength="255" placeholder="Contoh: Lobi Perpustakaan" required></label>'+
            '<button type="submit" class="btn-yellow">Kirim usulan jadwal</button></form></details></div>'+
          '<div class="qr-result" aria-live="polite"></div>');
    host.appendChild(card);
    const actions=card.querySelector('.fc-pickup-actions');
    if(pickupView==='aktif'){
      if(schedule?.status==='menunggu' && Number(schedule.diusulkan_oleh)!==Number(currentUser.id_user)){
        for(const [action,label] of [['setujui','Setujui jadwal'],['tolak','Tolak usulan']]){
          const button=document.createElement('button');
          button.type='button';button.className=action==='setujui'?'btn-yellow':'btn-outline';button.textContent=label;
          button.onclick=async()=>{
            button.disabled=true;
            try{
              await apiFetch('/pengambilan/'+id+'/jadwal',{method:'PUT',body:JSON.stringify({aksi:action,revisi:schedule.revisi})});
              toast(action==='setujui'?'Jadwal disetujui.':'Usulan ditolak.','success');
              await renderPickupHub('aktif');
            }catch(e){toast(e.message,'error');button.disabled=false;}
          };
          actions.appendChild(button);
        }
      }
      if(item.role==='penemu' && !item.qr?.used_at){
        const button=document.createElement('button');
        button.type='button';button.className='btn-navy';button.textContent='Tampilkan QR';
        button.onclick=async()=>{
          if(!confirm('Barang sudah siap diserahkan? QR berlaku 10 menit dan akan menyelesaikan laporan setelah dipindai pemilik.'))return;
          button.disabled=true;
          try{
            const result=await apiFetch('/pengambilan/'+id+'/qr',{method:'POST'});
            const output=card.querySelector('.qr-result');
            output.innerHTML='<div class="fc-pickup-qrbox"><canvas class="tool-qr" aria-label="QR serah terima"></canvas>'+
              '<p>Pemilik dapat memindainya dari menu Jadwal Serah Terima. Berlaku 10 menit.</p><p class="tool-code"></p></div>';
            drawPickupQR(output.querySelector('canvas'),result.data.code);
            output.querySelector('.tool-code').textContent=result.data.code;
          }catch(e){toast(e.message,'error');}finally{button.disabled=false;}
        };
        actions.appendChild(button);
      }
      if(item.role==='pemilik'){
        const button=document.createElement('button');
        button.type='button';button.className='btn-navy';button.textContent='Scan QR';
        button.onclick=()=>{
          if(panel.hidden)toggle.click();
          panel.scrollIntoView({behavior:'smooth',block:'nearest'});
          document.getElementById('scanCode').focus();
        };
        actions.appendChild(button);
      }
      const form=card.querySelector('form');
      form.elements.namedItem('waktu').value=pickupLocalTime(schedule?.waktu);
      form.elements.namedItem('tempat').value=schedule?.tempat||'';
      form.onsubmit=async event=>{
        event.preventDefault();
        const button=form.querySelector('[type=submit]');
        button.disabled=true;
        try{
          const date=new Date(form.elements.namedItem('waktu').value+'+07:00');
          if(!Number.isFinite(date.getTime()))throw Error('Masukkan waktu yang valid.');
          await apiFetch('/pengambilan/'+id+'/jadwal',{method:'PUT',body:JSON.stringify({
            aksi:'usul',waktu:date.toISOString(),tempat:form.elements.namedItem('tempat').value,revisi:schedule?.revisi
          })});
          toast('Usulan jadwal berhasil dikirim.','success');
          await renderPickupHub('aktif');
        }catch(e){toast(e.message||'Jadwal tidak valid.','error');button.disabled=false;}
      };
    }
    const link=document.createElement('a');
    link.className='btn-outline';
    link.href='detail.html?id='+id+'&from=pickup';
    link.textContent='Detail barang';
    actions.appendChild(link);
  }
}
