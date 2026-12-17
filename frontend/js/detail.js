const idLaporan = new URLSearchParams(location.search).get('id');
let detailData = null;

function goBackDetail() {
  const sources={riwayat:'beranda.html?tab=riwayat',saved:'tersimpan.html',
    visual:'cari-foto.html',pickup:'scan-qr.html',dashboard:'dashboard.html',chat:'chat.html'};
  const source=new URLSearchParams(location.search).get('from');
  if(Object.prototype.hasOwnProperty.call(sources,source)){location.href=sources[source];return;}
  try{
    const previous=new URL(document.referrer),page=previous.pathname.split('/').pop();
    if(previous.origin===location.origin &&
       ['beranda.html','dashboard.html','chat.html','tersimpan.html','cari-foto.html','scan-qr.html','profil.html'].includes(page) &&
       history.length>1){history.back();return;}
  }catch(_){ /* Detail dibuka langsung */ }
  location.href='beranda.html';
}

document.addEventListener('DOMContentLoaded', async () => {
  if (!idLaporan) {
    location.href = 'beranda.html';
    return;
  }
  try {
    await requireLogin();
  } catch (e) { return; }

  mountBell(document.getElementById('bellMount'));
  mountUserMenu();
  await loadDetail();
});

const PERAN_LABEL = { mahasiswa: 'Mahasiswa', dosen: 'Dosen / Tendik', admin: 'Admin' };
const IR_ICON = {
  cal: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  pin: '<path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  tag: '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>'
};
// Baris info bergaya ikon: ikon + label tebal + nilai (nilai di-escape)
function infoRow(icon, label, value) {
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IR_ICON[icon]}</svg><span><b>${escapeHtml(label)}:</b> ${escapeHtml(value)}</span>`;
}

async function loadDetail() {
  try {
    const res = await apiFetch(`/laporan/detail/${idLaporan}`);
    const d = (detailData = res.data);
    const isHilang = d.jenis === 'hilang';

    document.querySelectorAll('.is-skel').forEach((el) => el.classList.remove('is-skel'));
    document.title = `${d.nama_barang} - FindCampus`;
    document.getElementById('txtNamaBarang').innerText = d.nama_barang;
    document.getElementById('badgeRow').innerHTML = jenisBadge(d.jenis) + statusBadge(d.status);
    document.getElementById('txtWaktu').innerHTML = infoRow('cal', `Tanggal ${isHilang ? 'Hilang' : 'Ditemukan'}`, formatTanggal(d.waktu_kejadian, true));
    document.getElementById('txtLokasi').innerHTML = infoRow('pin', 'Lokasi', `${d.nama_lokasi}${d.detail_lokasi ? ` (${d.detail_lokasi})` : ''}`);
    document.getElementById('txtKategori').innerHTML = infoRow('tag', 'Kategori', d.nama_kategori);
    // Nama pelapor menuju profil publik (kecuali admin)
    const pelaporRow = infoRow('user', 'Pelapor', `${d.nama_pelapor}${PERAN_LABEL[d.peran_pelapor] ? ` (${PERAN_LABEL[d.peran_pelapor]})` : ''}`);
    document.getElementById('txtPelapor').innerHTML = d.peran_pelapor === 'admin'
      ? pelaporRow
      : pelaporRow.replace(/<span><b>Pelapor:<\/b> (.*)<\/span>$/, (m, v) => `<span><b>Pelapor:</b> <a class="pf-link" href="profil.html?id=${d.id_user}">${v}</a></span>`);
    document.getElementById('txtDeskripsi').innerText = d.deskripsi;

    if (d.status === 'ditolak' && d.alasan_tolak) {
      const box = document.getElementById('boxDitolak');
      box.style.display = 'block';
      box.innerText = `Laporan ini ditolak Admin. Alasan: ${d.alasan_tolak}`;
    }

    setupGallery(d.fotos.map((f) => f.nama_file));
    renderTimeline(d, isHilang);

    document.getElementById('btnSerahTerima')?.remove();
    configureActions(d, isHilang);
    const extra=document.getElementById('detailExtras');
    extra.innerHTML=(['dipublikasikan','proses_klaim'].includes(d.status)?saveButton(d.id_laporan):'')+(d.peran_serah_terima&&d.status==='siap_diambil'?'<a class="btn-outline" href="scan-qr.html?id='+Number(d.id_laporan)+'">Buka Jadwal Serah Terima</a>':'');
    refreshSaveButtons();
    loadSaran(isHilang);
    loadKategoriSama(d);
  } catch (err) {
    document.querySelectorAll('.is-skel').forEach((el) => el.classList.remove('is-skel'));
    toast(err.message, 'error');
    setTimeout(() => (location.href = 'beranda.html'), 1500);
  }
}

// ---------- Galeri + lightbox ----------
let galeri = [];
let galeriIdx = 0;

function setupGallery(files) {
  galeri = files.map((f) => /^https?:\/\//i.test(f) ? f : `/uploads/${encodeURIComponent(f)}`);
  galeriIdx = 0;
  const thumbs = document.getElementById('thumbContainer');
  if (galeri.length === 0) return;
  document.getElementById('noImg').style.display = 'none';
  document.getElementById('mainImg').style.display = 'block';
  document.getElementById('zoomHint').style.display = 'block';
  thumbs.innerHTML = galeri.length > 1 ? galeri.map((src, i) => `<img src="${src}" data-i="${i}" alt="" onerror="this.style.display='none'">`).join('') : '';
  thumbs.onclick = (e) => { if (e.target.dataset.i !== undefined) showFoto(parseInt(e.target.dataset.i)); };
  showFoto(0);
}
document.addEventListener('DOMContentLoaded', () => {
  const img = document.getElementById('mainImg');
  img.onerror = () => { img.style.display = 'none'; document.getElementById('noImg').style.display = 'block'; document.getElementById('zoomHint').style.display = 'none'; galeri = []; };
});

function showFoto(i) {
  galeriIdx = (i + galeri.length) % galeri.length;
  document.getElementById('mainImg').src = galeri[galeriIdx];
  document.querySelectorAll('#thumbContainer img').forEach((el, n) => el.classList.toggle('active', n === galeriIdx));
}
function openLightbox() {
  if (!galeri.length) return;
  document.getElementById('lbImg').src = galeri[galeriIdx];
  document.getElementById('lightbox').classList.add('open');
  const multi = galeri.length > 1;
  document.querySelector('.lb-prev').style.display = document.querySelector('.lb-next').style.display = multi ? '' : 'none';
}
function closeLightbox() { document.getElementById('lightbox').classList.remove('open'); }
function stepLightbox(d) { showFoto(galeriIdx + d); document.getElementById('lbImg').src = galeri[galeriIdx]; }
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.getElementById('modalKlaim').classList.contains('active')) closeModalKlaim();
  if (!document.getElementById('lightbox').classList.contains('open')) return;
  if (e.key === 'Escape') closeLightbox();
  if (e.key === 'ArrowLeft') stepLightbox(-1);
  if (e.key === 'ArrowRight') stepLightbox(1);
});

// ---------- Timeline status ----------
function renderTimeline(d, isHilang) {
  const ditolak = d.status === 'ditolak';
  const diarsip = d.status === 'diarsipkan';
  const sudahVerif = !['menunggu_verifikasi', 'ditolak'].includes(d.status);
  const adaKlaim = d.jumlah_klaim > 0 || (d.status === 'dikembalikan' && !isHilang);
  const selesai = d.status === 'dikembalikan';
  const siapDiambil = d.status === 'siap_diambil';

  const steps = [
    { label: 'Dibuat', sub: formatTanggal(d.tanggal_laporan), state: 'done' },
    { label: ditolak ? 'Ditolak' : 'Diverifikasi', sub: ditolak ? 'Oleh Admin' : (d.tanggal_publikasi ? formatTanggal(d.tanggal_publikasi) : 'Menunggu Admin'),
      state: ditolak ? 'fail' : sudahVerif ? 'done' : 'current' }
  ];
  if (!isHilang) {
    steps.push({ label: 'Diklaim', sub: adaKlaim ? 'Klaim masuk' : 'Belum ada klaim', state: adaKlaim ? (selesai || siapDiambil ? 'done' : 'current') : 'pending' });
    steps.push({
      label: 'Siap Diambil',
      sub: selesai ? 'Dikonfirmasi' : siapDiambil ? `Penemu ${d.konfirmasi_penemu ? '✓' : '…'} · Pemilik ${d.konfirmasi_pemilik ? '✓' : '…'}` : 'Belum',
      state: selesai ? 'done' : siapDiambil ? 'current' : 'pending'
    });
  }
  steps.push({ label: diarsip ? 'Diarsipkan' : (isHilang ? 'Ditemukan' : 'Dikembalikan'), sub: selesai ? 'Selesai' : (diarsip ? 'Lewat 3 bulan' : 'Belum'), state: selesai ? 'done' : diarsip ? 'fail' : 'pending' });

  // Langkah aktif terakhir diberi tanda "current" bila belum ada yang current
  document.getElementById('timeline').innerHTML = steps.map((st, i) => `
    <div class="tl-step ${st.state}">
      <div class="tl-dot">${st.state === 'done' ? '✓' : st.state === 'fail' ? '✕' : i + 1}</div>
      <b>${st.label}</b>${escapeHtml(st.sub)}
    </div>`).join('');
}

function configureActions(d, isHilang) {
  const btnKlaim = document.getElementById('btnKlaim');
  const btnChat = document.getElementById('btnChat');
  const info = document.getElementById('infoBox');
  const isAdmin = currentUser.tipe === 'admin';

  // Pemilik laporan / admin tidak perlu tombol klaim & chat
  if (d.is_owner || isAdmin) {
    btnKlaim.style.display = 'none';
    btnChat.style.display = 'none';
    document.getElementById('btnAbuse').style.display = 'none';
    info.innerText = d.is_owner
      ? 'Ini adalah laporan Anda. Anda akan menerima notifikasi jika ada klaim atau pesan masuk.'
      : 'Anda melihat laporan ini sebagai Admin.';

    // Penemu: konfirmasi setelah barang diserahkan kepada pemilik yang klaimnya diterima
    if (d.is_owner && !isHilang && d.status === 'siap_diambil') tambahTombolSerahTerima(d);

    // Pemilik laporan HILANG: tandai sendiri bila barangnya sudah ketemu
    if (d.is_owner && isHilang && d.status === 'dipublikasikan') {
      const b = document.createElement('button');
      b.className = 'btn-yellow';
      b.style.cssText = 'width:100%; justify-content:center; padding:14px; margin-bottom:12px;';
      b.textContent = 'Barang Saya Sudah Ditemukan';
      b.onclick = tandaiDitemukan;
      document.getElementById('sidebarAksi').prepend(b);
      info.innerText = 'Sudah menemukan barangmu? Tekan tombol di atas agar laporan ditutup. Orang yang membantumu lewat chat akan diberi tahu.';
    }
    return;
  }

  if (isHilang) {
    // Barang hilang: orang lain yang menemukan cukup menghubungi pelapor
    btnKlaim.style.display = 'none';
    btnChat.innerText = 'Saya Menemukan Barang Ini';
    info.innerText = 'Jika Anda menemukan barang ini, hubungi pelapor melalui chat.';
    return;
  }

  // Barang temuan
  btnChat.innerText = 'Hubungi Penemu';
  if (d.klaim_saya === 'menunggu') {
    btnKlaim.disabled = true;
    btnKlaim.innerText = 'Klaim Anda Sedang Diproses';
  } else if (d.klaim_saya === 'diterima') {
    btnKlaim.disabled = true;
    btnKlaim.innerText = 'Klaim Anda Diterima';
    // Pemilik: konfirmasi setelah barang diterima dari penemu
    if (d.status === 'siap_diambil') tambahTombolSerahTerima(d);
  } else if (d.status === 'dikembalikan') {
    btnKlaim.disabled = true;
    btnKlaim.innerText = 'Barang Sudah Dikembalikan';
  }
}

// ---------- Konfirmasi serah terima ----------
function tambahTombolSerahTerima(d) {
  const penemu = d.peran_serah_terima === 'penemu';
  if (!penemu && d.peran_serah_terima !== 'pemilik') return;
  const sudah = penemu ? d.konfirmasi_penemu : d.konfirmasi_pemilik;
  const info = document.getElementById('infoBox');

  const lama = document.getElementById('btnSerahTerima');
  if (lama) lama.remove();
  const b = document.createElement('button');
  b.id = 'btnSerahTerima';
  b.className = 'btn-yellow';
  b.style.cssText = 'width:100%; justify-content:center; padding:14px; margin-bottom:12px;';
  if (sudah) {
    b.disabled = true;
    b.textContent = `Menunggu Konfirmasi ${penemu ? 'Pemilik' : 'Penemu'}`;
    info.innerText = 'Konfirmasi Anda sudah tercatat. Laporan selesai setelah pihak lain juga mengonfirmasi.';
  } else {
    b.textContent = penemu ? 'Konfirmasi manual: Sudah Diserahkan' : 'Konfirmasi manual: Sudah Diterima';
    b.onclick = () => konfirmasiSerahTerima(b);
    info.innerText = penemu
      ? 'Klaim diterima Admin. Buat QR langsung dari menu Jadwal Serah Terima ketika menyerahkan barang. Jika pemilik memindai QR, laporan langsung selesai. Konfirmasi manual adalah alternatif.'
      : 'Klaim Anda diterima. Pindai QR penemu atau masukkan kode manual setelah barang diterima untuk langsung menyelesaikan laporan. Konfirmasi manual adalah alternatif.';
  }
  document.getElementById('sidebarAksi').prepend(b);
}

async function konfirmasiSerahTerima(btn) {
  if (!confirm('Konfirmasi serah terima barang ini? Tindakan ini tidak dapat dibatalkan.')) return;
  setLoading(btn, true);
  try {
    const res = await apiFetch(`/laporan/konfirmasi-serah-terima/${idLaporan}`, { method: 'PUT' });
    toast(res.message, 'success');
    if (res.selesai && window.fxConfetti) fxConfetti();
    await loadDetail();
  } catch (err) {
    toast(err.message, 'error');
    setLoading(btn, false);
  }
}

function miniCard(s) {
  return `
      <div class="saran-item" onclick="location.href='detail.html?id=${s.id_laporan}'">
        <div class="img">${s.foto_utama ? `<img src="${/^https?:\/\//i.test(s.foto_utama) ? s.foto_utama : `/uploads/${encodeURIComponent(s.foto_utama)}`}" alt="" onerror="this.outerHTML='Tidak Ada Foto'">` : 'Tidak Ada Foto'}</div>
        <strong>${escapeHtml(s.nama_barang)}</strong>
        <div style="color:var(--text-muted); margin-top:2px;">${escapeHtml(s.nama_lokasi)}</div>
      </div>`;
}

async function loadSaran(isHilang) {
  try {
    const res = await apiFetch(`/laporan/saran?id_laporan=${idLaporan}`);
    if (!res.data.length) return;
    document.getElementById('saranTitle').innerText = isHilang ? 'Barang Temuan yang Mungkin Cocok' : 'Laporan Kehilangan yang Mirip';
    document.getElementById('saranSection').style.display = 'block';
    document.getElementById('saranGrid').innerHTML = res.data.slice(0, 3).map(miniCard).join('');
  } catch (e) { /* saran bersifat opsional */ }
}

// Kartu kanan bawah: barang aktif lain di kategori yang sama
async function loadKategoriSama(d) {
  try {
    const res = await apiFetch(`/laporan/publik?id_kategori=${d.id_kategori}&limit=9`);
    const items = res.data.filter((x) => String(x.id_laporan) !== String(idLaporan)).slice(0, 3);
    if (!items.length) return;
    document.getElementById('kategoriTitle').innerText = `Barang Lain di Kategori ${d.nama_kategori}`;
    document.getElementById('kategoriGrid').innerHTML = items.map(miniCard).join('');
    document.getElementById('kategoriSection').style.display = 'block';
  } catch (e) { /* opsional */ }
}

function openModalKlaim() { document.getElementById('modalKlaim').classList.add('active'); }
function closeModalKlaim() { document.getElementById('modalKlaim').classList.remove('active'); }

document.getElementById('klaimFoto').addEventListener('change', (e) => {
  if (e.target.files.length > 3) {
    toast('Maksimal 3 file. Silakan pilih ulang.', 'error');
    e.target.value = '';
  }
});

document.getElementById('formKlaim').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('btnKirimKlaim');
  const fd = new FormData();
  fd.append('id_laporan', idLaporan);
  fd.append('deskripsi_bukti', document.getElementById('klaimBukti').value);
  Array.from(document.getElementById('klaimFoto').files).forEach((f) => fd.append('files', f));

  setLoading(btn, true);
  try {
    const res = await apiFetch('/klaim/create', { method: 'POST', body: fd });
    toast(res.message, 'success');
    closeModalKlaim();
    document.getElementById('formKlaim').reset();
    await loadDetail();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    setLoading(btn, false);
  }
});

async function tandaiDitemukan() {
  if (!confirm('Tandai barang ini sudah ditemukan? Laporan akan ditutup dan tidak bisa dibuka lagi.')) return;
  try {
    const res = await apiFetch(`/laporan/ditemukan/${idLaporan}`, { method: 'PUT' });
    toast(res.message, 'success');
    window.fxConfetti && fxConfetti();
    setTimeout(() => location.reload(), 1800);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function goToChat() {
  if (!detailData) return;
  const q = new URLSearchParams({
    id_laporan: idLaporan,
    id_penerima: detailData.id_user,
    nama: detailData.nama_pelapor,
    barang: detailData.nama_barang
  });
  location.href = `chat.html?${q}`;
}

async function laporkanAbuse() {
  const alasan = prompt('Jelaskan alasan Anda melaporkan postingan ini:');
  if (alasan === null) return;
  try {
    const res = await apiFetch('/admin/abuse', { method: 'POST', body: JSON.stringify({ id_laporan: idLaporan, alasan }) });
    toast(res.message, 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}
