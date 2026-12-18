let pollTimer = null;
let presenceTimer = null;
let typingStopTimer = null;
let lastTypingPing = 0;
let frameVisible = true;
const contactStates = new Map();
const renderedMessageIds = new Set();
let currentLaporanId = null;
let currentLawanId = null;
let pendingImage = null; // File yang dipilih, belum dikirim

const ROLE_LABEL = { mahasiswa: 'Mahasiswa', dosen: 'Dosen / Tenaga Pendidik', admin: 'Admin' };
const EMOJIS = ['😀', '😊', '😂', '🙂', '😉', '😍', '🙏', '👍', '👌', '🙌', '😅', '🤝', '😢', '😮', '🎉', '❤️', '👋', '✅', '🕒', '📍', '🎒', '👜', '📱', '🔑'];

const $ = (id) => document.getElementById(id);
const initial = (nama) => (nama || '?').trim().charAt(0).toUpperCase();

function setChatPolling(visible) {
  frameVisible=visible;
  if(!visible){
    clearInterval(pollTimer);clearInterval(presenceTimer);clearTimeout(typingStopTimer);
    pollTimer=null;presenceTimer=null;
    sendPresence(false,false);
    return;
  }
  sendPresence(true,false);
  if(pollTimer)return;
  pollTimer=setInterval(async()=>{
    if(currentLaporanId&&currentLawanId)await refreshRiwayatChat();
    await loadDaftarPercakapan();
  },4000);
  presenceTimer=setInterval(()=>sendPresence(true,false),15000);
}
async function sendPresence(online,typing) {
  if(!currentUser?.id_user)return;
  try {
    await apiFetch('/chat/presence',{method:'POST',keepalive:!online,
      body:JSON.stringify({online,typing:!!typing,report_id:typing?currentLaporanId:null,to_user_id:typing?currentLawanId:null})});
  } catch (_) { /* Status is best-effort; messaging still works. */ }
}
function handleOwnTyping(){
  if(!currentLaporanId||!currentLawanId||!frameVisible)return;
  clearTimeout(typingStopTimer);
  if($('inputPesan').value.trim()&&Date.now()-lastTypingPing>1500){
    lastTypingPing=Date.now();sendPresence(true,true);
  }
  typingStopTimer=setTimeout(()=>sendPresence(true,false),3500);
}
function showChatList(){document.querySelector('.chat-page')?.classList.remove('is-room-open')}
function showChatRoom(){document.querySelector('.chat-page')?.classList.add('is-room-open')}
window.fcChatShowList=showChatList;
window.fcChatShowRoom=showChatRoom;
function contactKey(reportId,userId){return String(reportId)+':'+String(userId)}
function profileUrl(id){return 'profil.html?id='+encodeURIComponent(Number(id))}
function setContactAvatar(el,name,photo){
  el.textContent=initial(name);
  if(!photo)return;
  const img=document.createElement('img');
  img.alt='';
  img.src=/^https?:\/\//i.test(photo)?photo:'/uploads/profil/'+encodeURIComponent(photo);
  img.onerror=()=>{img.remove();el.textContent=initial(name)};
  el.replaceChildren(img);
}
function formatChatTime(value){
  const date=new Date(value);
  if(Number.isNaN(date.getTime()))return '';
  const today=new Date();
  return date.toDateString()===today.toDateString()
    ?date.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})
    :date.toLocaleDateString('id-ID',{day:'numeric',month:'short'});
}
function updateContactStatus(){
  const item=contactStates.get(contactKey(currentLaporanId,currentLawanId));
  const online=Boolean(item?.online);
  $('chatStatus').textContent=item?.typing?'Sedang mengetik…':online?'Online':'Offline';
  $('chatStatus').classList.toggle('is-online',online);
  $('roomAvatar').classList.toggle('is-online',online);
  $('typingBar').classList.toggle('show',Boolean(item?.typing));
  if(item?.typing)$('typingName').textContent=item.nama_lawan_bicara||$('txtNamaLawan').textContent;
}
document.addEventListener('visibilitychange',()=>setChatPolling(!document.hidden&&frameVisible));
window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.data?.type!=='findcampus:frame:visible')return;
  setChatPolling(!!e.data.visible);
  if(e.data.visible && currentLaporanId && currentLawanId)refreshRiwayatChat();
});

document.addEventListener('DOMContentLoaded', async () => {
  try {
    await requireLogin();
  } catch (e) { return; }

  mountBell($('bellMount'));
  mountUserMenu();

  if (currentUser.tipe === 'admin') {
    location.href = 'admin.html';
    return;
  }

  setupInput();
  await loadDaftarPercakapan();
  setChatPolling(true);

  // Dibuka dari halaman detail -> langsung masuk ke percakapan dengan pelapor
  const p = new URLSearchParams(location.search);
  if (p.get('id_laporan') && p.get('id_penerima')) {
    await switchChat(parseInt(p.get('id_laporan')), parseInt(p.get('id_penerima')), p.get('nama') || 'Pelapor', null);
  }
});

function setupInput() {
  $('emojiPanel').innerHTML = EMOJIS.map((e) => `<button type="button">${e}</button>`).join('');
  $('emojiPanel').addEventListener('click', (e) => {
    if (e.target.tagName !== 'BUTTON') return;
    const input = $('inputPesan');
    input.value += e.target.textContent;
    input.focus();
  });
  $('btnEmoji').onclick = (e) => { e.stopPropagation(); $('emojiPanel').classList.toggle('open'); };
  document.addEventListener('click', (e) => { if (!e.target.closest('#emojiPanel')) $('emojiPanel').classList.remove('open'); });

  $('btnGambar').onclick = () => $('inputGambar').click();
  $('inputGambar').onchange = () => {
    const f = $('inputGambar').files[0];
    if (!f) return;
    if (!f.type.startsWith('image/')) { toast('File harus berupa gambar.', 'error'); return batalGambar(); }
    if (f.size > 5 * 1024 * 1024) { toast('Ukuran gambar maksimal 5MB.', 'error'); return batalGambar(); }
    pendingImage = f;
    $('previewImg').src = URL.createObjectURL(f);
    $('previewName').textContent = f.name;
    $('previewBar').classList.add('show');
  };

  $('chatBack').onclick=showChatList;
  $('chatProfile').onclick=()=>{if(currentLawanId)location.href=profileUrl(currentLawanId)};
  $('inputPesan').addEventListener('input',handleOwnTyping);
  $('btnKirim').onclick = kirimPesan;
  $('inputPesan').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); kirimPesan(); } });
}

function batalGambar() {
  pendingImage = null;
  $('inputGambar').value = '';
  $('previewBar').classList.remove('show');
}

function setAktif(aktif) {
  ['inputPesan', 'btnGambar', 'btnEmoji', 'btnKirim'].forEach((id) => ($(id).disabled = !aktif));
}

async function loadDirectPresence(){
  if(!currentLaporanId||!currentLawanId)return;
  const key=contactKey(currentLaporanId,currentLawanId);
  if(contactStates.has(key))return;
  try{
    const {data}=await apiFetch('/chat/presence?report='+encodeURIComponent(currentLaporanId)+'&user='+encodeURIComponent(currentLawanId));
    if(key!==contactKey(currentLaporanId,currentLawanId))return;
    contactStates.set(key,{nama_lawan_bicara:$('txtNamaLawan').textContent,online:!!data.online,typing:!!data.typing});
    updateContactStatus();
  }catch(_){ /* A new chat may not have a visible presence yet. */ }
}
async function loadDaftarPercakapan() {
  try {
    const res=await apiFetch('/chat/percakapan');
    const container=$('listPercakapan'),scroll=container.scrollTop;
    const list=Array.isArray(res.data)?res.data:[];
    contactStates.clear();
    for(const p of list)contactStates.set(contactKey(p.id_laporan,p.id_lawan_bicara),p);
    if(!list.length){
      container.innerHTML='<p class="chat-empty-list">Belum ada percakapan.</p>';
      updateContactStatus();await loadDirectPresence();return;
    }
    const fragment=document.createDocumentFragment();
    for(const p of list){
      const active=Number(p.id_laporan)===Number(currentLaporanId)&&Number(p.id_lawan_bicara)===Number(currentLawanId);
      const item=document.createElement('div');
      item.className='chat-item'+(active?' active':'');
      item.setAttribute('role','button');item.tabIndex=0;
      item.setAttribute('aria-label','Buka chat dengan '+(p.nama_lawan_bicara||'Pengguna'));
      const avatarLink=document.createElement('a');
      avatarLink.className='chat-avatar-link';avatarLink.href=profileUrl(p.id_lawan_bicara);
      avatarLink.setAttribute('aria-label','Lihat profil '+(p.nama_lawan_bicara||'Pengguna'));
      avatarLink.onclick=e=>e.stopPropagation();
      const avatar=document.createElement('span');
      avatar.className='avatar'+(p.online?' is-online':'');
      setContactAvatar(avatar,p.nama_lawan_bicara,p.foto_profil_lawan);
      avatarLink.appendChild(avatar);
      const info=document.createElement('div');info.className='info';
      const top=document.createElement('div');top.className='chat-item-top';
      const name=document.createElement('span');name.className='nm';name.textContent=p.nama_lawan_bicara||'Pengguna';
      const time=document.createElement('time');time.textContent=formatChatTime(p.waktu_terakhir);
      top.append(name,time);
      const bottom=document.createElement('div');bottom.className='chat-item-bottom';
      const preview=document.createElement('span');preview.className='pv'+(p.typing?' is-typing':'');
      preview.textContent=p.typing?'Sedang mengetik…':p.pesan_terakhir||((p.ada_gambar_terakhir||p.gambar_terakhir)?'📷 Foto':'Belum ada pesan');
      bottom.appendChild(preview);
      if(Number(p.belum_dibaca)>0){
        const badge=document.createElement('span');badge.className='unread-badge';
        badge.textContent=String(Math.min(Number(p.belum_dibaca),99))+(Number(p.belum_dibaca)>99?'+':'');
        badge.setAttribute('aria-label',p.belum_dibaca+' pesan belum dibaca');
        bottom.appendChild(badge);
      }
      const status=document.createElement('div');status.className='chat-presence';
      status.textContent=p.online?'● Online':'○ Offline';
      info.append(top,bottom,status);item.append(avatarLink,info);
      item.onclick=()=>switchChat(p.id_laporan,p.id_lawan_bicara,p.nama_lawan_bicara,p);
      item.onkeydown=e=>{if(e.target!==item)return;if(e.key==='Enter'||e.key===' '){e.preventDefault();item.click()}};
      fragment.appendChild(item);
    }
    container.replaceChildren(fragment);
    container.scrollTop=scroll;
    updateContactStatus();
    await loadDirectPresence();
  } catch(err){toast(err.message,'error')}
}

async function switchChat(id_laporan, id_lawan, nama_lawan, info) {
  currentLaporanId = id_laporan;
  currentLawanId = id_lawan;
  batalGambar();

  $('roomHead').style.visibility='visible';
  showChatRoom();
  setContactAvatar($('roomAvatar'),nama_lawan,info?.foto_profil_lawan);
  $('txtNamaLawan').textContent=nama_lawan||'Pengguna';
  $('txtRoleLawan').textContent=info?.role_lawan_bicara?ROLE_LABEL[info.role_lawan_bicara]||info.role_lawan_bicara:'';
  updateContactStatus();
  setAktif(true);
  if(!info?.foto_profil_lawan){
    apiFetch('/profil/'+encodeURIComponent(id_lawan)).then(({data})=>{
      if(Number(currentLawanId)!==Number(id_lawan))return;
      setContactAvatar($('roomAvatar'),data?.nama||nama_lawan,data?.foto_profil);
      $('txtNamaLawan').textContent=data?.nama||nama_lawan;
      $('txtRoleLawan').textContent=ROLE_LABEL[data?.tipe]||data?.tipe||'';
    }).catch(()=>{});
  }

  // Kartu barang terkait + peran lawan bicara bila belum diketahui
  apiFetch(`/laporan/detail/${id_laporan}`).then((r) => {
    const d = r.data;
    $('itemName').textContent = d.nama_barang;
    $('itemThumb').innerHTML = d.foto_utama ? `<img src="${/^https?:\/\//i.test(d.foto_utama) ? d.foto_utama : `/uploads/${encodeURIComponent(d.foto_utama)}`}" alt="">` : '';
    $('itemCard').classList.add('show');
    $('itemCard').onclick = () => (location.href = `detail.html?id=${id_laporan}`);
  }).catch(() => $('itemCard').classList.remove('show'));

  await loadRiwayatChat();
  await loadDaftarPercakapan();
  if (window.refreshBell) window.refreshBell();
  $('inputPesan').focus();
}

function skeletonMessages() {
  const row = (mine, w) => `<div class="msg-row ${mine ? 'out' : 'in'}" style="animation:none">${mine ? '' : '<i class="skeleton" style="width:34px;height:34px;border-radius:50%;flex-shrink:0"></i>'}<i class="skeleton" style="display:block;height:54px;width:${w}px;border-radius:10px"></i></div>`;
  return row(false, 260) + row(true, 200) + row(false, 320) + row(true, 240);
}

async function loadRiwayatChat() {
  $('chatBody').innerHTML = skeletonMessages();
  try {
    const res = await apiFetch(`/chat/riwayat/${currentLaporanId}?dengan=${currentLawanId}`);
    const body = $('chatBody');
    body.innerHTML = '';
    renderedMessageIds.clear();
    if (res.data.length === 0) {
      body.innerHTML = '<p class="room-empty" id="chatKosong">Belum ada pesan. Mulai sapa sekarang!</p>';
      return;
    }
    res.data.forEach(appendMessage);
  } catch (err) {
    toast(err.message, 'error');
  }
}


async function refreshRiwayatChat() {
  if (!currentLaporanId || !currentLawanId) return;
  try {
    const res = await apiFetch(`/chat/riwayat/${currentLaporanId}?dengan=${currentLawanId}`);
    res.data.forEach(appendMessage);
  } catch (_) { /* polling berikutnya akan mencoba lagi */ }
}

function appendMessage(msg) {
  if (msg.id_chat && renderedMessageIds.has(Number(msg.id_chat))) return;
  if (msg.id_chat) renderedMessageIds.add(Number(msg.id_chat));
  const body = $('chatBody');
  $('chatKosong')?.remove();
  const mine = Number(msg.id_pengirim) === Number(currentUser.id_user);

  const row = document.createElement('div');
  row.className = `msg-row ${mine ? 'out' : 'in'}`;

  if (!mine) {
    const av = document.createElement('div');
    av.className = 'avatar';
    setContactAvatar(av,msg.nama_pengirim,contactStates.get(contactKey(currentLaporanId,currentLawanId))?.foto_profil_lawan);
    row.appendChild(av);
  }

  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  if (msg.gambar) {
    const img = document.createElement('img');
    img.src = /^https?:\/\//i.test(msg.gambar) ? msg.gambar : `/uploads/${encodeURIComponent(msg.gambar)}`;
    img.alt = 'Gambar';
    img.onclick = () => window.open(img.src, '_blank');
    img.onload = () => (body.scrollTop = body.scrollHeight);
    bubble.appendChild(img);
  } else if (msg.ada_gambar) {
    const note = document.createElement('small');
    note.textContent = 'Foto tidak tersedia.';
    bubble.appendChild(note);
  }
  if (msg.pesan) {
    const t = document.createElement('span');
    t.textContent = msg.pesan;
    bubble.appendChild(t);
  }
  const time = document.createElement('time');
  time.textContent = new Date(msg.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  bubble.appendChild(time);

  row.appendChild(bubble);
  body.appendChild(row);
  body.scrollTop = body.scrollHeight;
}

async function kirimPesan() {
  const input = $('inputPesan');
  const pesan = input.value.trim();
  if ((!pesan && !pendingImage) || !currentLaporanId || !currentLawanId) return;

  $('btnKirim').disabled = true;
  let gambar = null;
  try {
    if (pendingImage) {
      const fd = new FormData();
      fd.append('gambar', pendingImage);
      const up = await apiFetch('/chat/gambar', { method: 'POST', body: fd });
      gambar = up.data.nama_file;
    }
    await apiFetch('/chat/send', {
      method: 'POST',
      body: JSON.stringify({ id_laporan: currentLaporanId, id_penerima: currentLawanId, pesan, gambar })
    });
    input.value = '';
    clearTimeout(typingStopTimer);sendPresence(true,false);
    batalGambar();
    await refreshRiwayatChat();
    await loadDaftarPercakapan();
  } catch (err) {
    if (gambar) {
      try { await apiFetch('/chat/gambar', { method: 'DELETE', body: JSON.stringify({ nama_file: gambar }) }); } catch (_) {}
      batalGambar();
    }
    toast(err.message, 'error');
  } finally {
    $('btnKirim').disabled = false;
    input.focus();
  }
}
