let pollTimer = null;
const renderedMessageIds = new Set();
let currentLaporanId = null;
let currentLawanId = null;
let pendingImage = null; // File yang dipilih, belum dikirim

const ROLE_LABEL = { mahasiswa: 'Mahasiswa', dosen: 'Dosen / Tenaga Pendidik', admin: 'Admin' };
const EMOJIS = ['😀', '😊', '😂', '🙂', '😉', '😍', '🙏', '👍', '👌', '🙌', '😅', '🤝', '😢', '😮', '🎉', '❤️', '👋', '✅', '🕒', '📍', '🎒', '👜', '📱', '🔑'];

const $ = (id) => document.getElementById(id);
const initial = (nama) => (nama || '?').trim().charAt(0).toUpperCase();

function setChatPolling(visible) {
  if(!visible){
    if(pollTimer)clearInterval(pollTimer);
    pollTimer=null;
    return;
  }
  if(pollTimer)return;
  pollTimer=setInterval(async()=>{
    if(currentLaporanId&&currentLawanId)await refreshRiwayatChat();
    await loadDaftarPercakapan();
  },4000);
}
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

async function loadDaftarPercakapan() {
  try {
    const res = await apiFetch('/chat/percakapan');
    const container = $('listPercakapan');

    if (res.data.length === 0) {
      container.innerHTML = '<p style="text-align:center; color:var(--text-muted); font-size:13px; margin-top:20px;">Belum ada percakapan.</p>';
      return;
    }

    container.innerHTML = '';
    res.data.forEach((p) => {
      const aktif = p.id_laporan === currentLaporanId && p.id_lawan_bicara === currentLawanId;
      const item = document.createElement('div');
      item.className = `chat-item${aktif ? ' active' : ''}`;

      const av = document.createElement('div');
      av.className = 'avatar';
      av.textContent = initial(p.nama_lawan_bicara);

      const info = document.createElement('div');
      info.className = 'info';
      const nm = document.createElement('div');
      nm.className = 'nm';
      nm.textContent = p.nama_lawan_bicara;
      const pv = document.createElement('div');
      pv.className = 'pv';
      pv.textContent = p.pesan_terakhir || ((p.ada_gambar_terakhir || p.gambar_terakhir) ? 'Foto' : '...');
      info.append(nm, pv);
      item.append(av, info);

      if (p.belum_dibaca > 0 && !aktif) {
        const b = document.createElement('div');
        b.className = 'unread-badge';
        b.textContent = p.belum_dibaca;
        item.appendChild(b);
      }

      item.onclick = () => switchChat(p.id_laporan, p.id_lawan_bicara, p.nama_lawan_bicara, p);
      container.appendChild(item);
    });
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function switchChat(id_laporan, id_lawan, nama_lawan, info) {
  currentLaporanId = id_laporan;
  currentLawanId = id_lawan;
  batalGambar();

  $('roomHead').style.visibility = 'visible';
  $('roomAvatar').textContent = initial(nama_lawan);
  $('txtNamaLawan').textContent = nama_lawan;
  $('txtRoleLawan').textContent = info?.role_lawan_bicara ? ROLE_LABEL[info.role_lawan_bicara] : '';
  setAktif(true);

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
    av.textContent = initial(msg.nama_pengirim);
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
