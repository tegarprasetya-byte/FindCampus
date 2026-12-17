let currentJenis = '';
let currentKategori = '';
let kategoriList = [];
let katExpanded = false;
let currentTab = 'beranda';
let currentPage = 1;
const PAGE_SIZE = 12;

// Opsional: bila ada foto kampus di frontend/img/hero.webp (atau .gif/.jpg/.png), pakai sebagai gambar hero
function loadHeroPhoto() {
  ['img/hero-poster.jpg', 'img/hero.webp', 'img/hero.gif', 'img/hero.jpg', 'img/hero.png'].reduce((chain, src) => chain.then((found) => found || new Promise((res) => {
    const im = new Image();
    im.onload = () => res(src);
    im.onerror = () => res(null);
    im.src = src;
  })), Promise.resolve(null)).then((src) => {
    if (!src) return;
    const box = document.getElementById('heroPhoto');
    box.style.backgroundImage = `url('${src}')`;
    box.classList.add('has-photo');
    document.getElementById('heroArt').style.display = 'none';
  });
}

// Opsional: bila ada frontend/img/hero.mp4, putar sebagai video latar hero (senyap, berulang).
// Tidak dipakai di layar kecil (hero kanan disembunyikan) atau bila pengguna memilih "kurangi gerakan".
function loadHeroVideo() {
  const box = document.getElementById('heroPhoto');
  const visual = box && box.parentElement;
  if (!box || !visual || getComputedStyle(visual).display === 'none') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const v = document.createElement('video');
  v.className = 'hero-video';
  v.muted = true; v.loop = true; v.autoplay = true; v.playsInline = true; v.preload = 'metadata';
  v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
  v.tabIndex = -1; v.disablePictureInPicture = true;
  v.addEventListener('canplay', () => {
    box.insertBefore(v, box.firstChild);
    document.getElementById('heroArt').style.display = 'none';
    box.classList.add('has-photo');
    requestAnimationFrame(() => v.classList.add('on'));
    v.play().catch(() => {});
    // tombol jeda: gerak lebih dari 5 detik wajib bisa dihentikan
    let userPaused = false;
    const pb = document.createElement('button');
    pb.type = 'button'; pb.className = 'hero-pause'; pb.textContent = 'Jeda';
    pb.setAttribute('aria-label', 'Jeda video latar');
    pb.addEventListener('click', () => {
      userPaused = !userPaused;
      if (userPaused) { v.pause(); } else { v.play().catch(() => {}); }
      pb.textContent = userPaused ? 'Putar' : 'Jeda';
      pb.setAttribute('aria-label', userPaused ? 'Putar video latar' : 'Jeda video latar');
    });
    box.appendChild(pb);
    // hemat baterai: jeda saat hero tidak terlihat
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => { e.isIntersecting && !userPaused ? v.play().catch(() => {}) : v.pause(); }).observe(box);
    }
  }, { once: true });
  v.addEventListener('error', () => v.remove(), { once: true });
  v.src = 'img/hero.mp4';
}

document.addEventListener('DOMContentLoaded', async () => {
  try {
    await requireLogin();
  } catch (e) { return; }

  if (currentUser.tipe === 'admin') {
    // Admin diarahkan ke panel admin
    location.href = 'admin.html';
    return;
  }

  mountBell(document.getElementById('bellMount'));
  mountUserMenu();

  // Sidebar and bottom nav switch Beranda/Riwayat within the same document.
  // Other pages use native same-origin View Transitions, keeping their JS state isolated.
  const handleTabNavigation = (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button > 0) return;
    const a = e.target.closest('[data-nav="beranda"], [data-nav="riwayat"], #navBuat, [data-mobile-tab="beranda"], [data-mobile-tab="riwayat"], [data-mobile-tab="create"]');
    if (!a) return;
    if (a.id === 'navBuat' || a.dataset.mobileTab === 'create') {
      e.preventDefault();
      openModalLaporan();
      return;
    }
    const nextTab = a.dataset.nav || a.dataset.mobileTab;
    if (nextTab !== 'beranda' && nextTab !== 'riwayat') return;
    e.preventDefault();
    if (nextTab === currentTab) return;
    history.pushState({fcTab:nextTab}, '', nextTab === 'riwayat' ? 'beranda.html?tab=riwayat' : 'beranda.html');
    const apply = () => switchTab(nextTab);
    if (document.startViewTransition && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
      document.startViewTransition(apply);
    else apply();
  };
  document.querySelector('.navbar').addEventListener('click', handleTabNavigation);
  document.querySelector('.bottom-nav')?.addEventListener('click', handleTabNavigation);
  window.addEventListener('popstate', () => {
    const nextTab = new URLSearchParams(location.search).get('tab') === 'riwayat' ? 'riwayat' : 'beranda';
    if (nextTab === currentTab) return;
    const apply = () => switchTab(nextTab);
    if (document.startViewTransition && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
      document.startViewTransition(apply);
    else apply();
  });
  await loadOptions();
  loadStatistik();
  loadHeroPhoto();
  loadHeroVideo();

  const params = new URLSearchParams(location.search);
  if (params.get('tab') === 'riwayat') switchTab('riwayat');
  else await loadLaporan(true);
  if (params.get('buat') === '1') openModalLaporan();
});

function switchTab(tabName) {
  currentTab = tabName;
  const isRiwayat = tabName === 'riwayat';
  const list = document.getElementById('containerLaporan');
  list.classList.add('fc-catalog-grid'); // the shared mobile two-column presentation
  list.classList.toggle('fc-history-grid', isRiwayat);

  document.querySelectorAll('[data-nav]').forEach(a=>{
    const selected=a.dataset.nav === (isRiwayat ? 'riwayat' : 'beranda');
    a.classList.toggle('active',selected);
    if(selected)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  });
  if (typeof setMobileNavActive === 'function') setMobileNavActive(isRiwayat ? 'riwayat' : 'beranda');
  document.getElementById('heroBox').style.display = isRiwayat ? 'none' : 'flex';
  document.getElementById('catStrip').style.display = isRiwayat ? 'none' : '';
  document.getElementById('activeFilters').style.display = isRiwayat ? 'none' : '';
  closeFilterPanel();
  updateNavSearch();
  document.getElementById('pageTitle').innerText = isRiwayat ? 'Riwayat Laporan Saya' : 'Terbaru di Kampus';
  document.getElementById('pageSubTitle').innerText = isRiwayat
    ? 'Daftar semua laporan barang hilang & temuan yang pernah Anda buat'
    : 'Barang yang ditampilkan sudah diverifikasi oleh Admin';

  document.getElementById('statusFilterWrap').hidden=!isRiwayat;
  if (isRiwayat) loadRiwayatSaya();
  else loadLaporan(true);
}

async function loadOptions() {
  try {
    const [kat, lok] = await Promise.all([apiFetch('/master/kategori'), apiFetch('/master/lokasi')]);
    kategoriList = kat.data;

    document.getElementById('lapKategori').innerHTML =
      '<option value="" disabled selected>-- Pilih Kategori --</option>' + kat.data.map((k) => `<option value="${k.id_kategori}">${escapeHtml(k.nama_kategori)}</option>`).join('');
    document.getElementById('filterLokasi').innerHTML =
      '<option value="">Semua Lokasi</option>' + lok.data.map((l) => `<option value="${l.id_lokasi}">${escapeHtml(l.nama_lokasi)}</option>`).join('');
    document.getElementById('lapLokasi').innerHTML =
      '<option value="" disabled selected>-- Pilih Area Kampus --</option>' + lok.data.map((l) => `<option value="${l.id_lokasi}">${escapeHtml(l.nama_lokasi)}</option>`).join('');
    renderKategori();
  } catch (err) {
    toast('Gagal memuat data kategori/lokasi. Muat ulang halaman, lalu coba lagi.', 'error');
  }
}

// ---------- Ikon kategori (klik = filter) ----------
const KAT_ICON = {
  elektronik: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  dokumen: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="11" r="2"/><path d="M14 10h4M14 14h4M6 16.5c.8-1.6 4.2-1.6 6 0"/>',
  buku: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  pakaian: '<path d="M8 3L3 6l2.5 4L8 9v12h8V9l2.5 1L21 6l-5-3a4 4 0 0 1-8 0z"/>',
  aksesori: '<circle cx="12" cy="12" r="5"/><path d="M9 17l.5 4h5l.5-4M9 7l.5-4h5l.5 4M12 10v2l1.5 1"/>',
  kuliah: '<path d="M22 10L12 5 2 10l10 5 10-5z"/><path d="M6 12.5V17c3 2.2 9 2.2 12 0v-4.5"/>',
  kunci: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M16 7l3 3M14 9l2 2"/>',
  tas: '<path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2z"/><circle cx="16" cy="14.5" r="1"/>',
  lain: '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
  semua: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.8"/>'
};
function katIcon(nama) {
  const n = (nama || '').toLowerCase();
  let key = 'lain';
  if (/elektro|gadget|laptop|ponsel|hp\b/.test(n)) key = 'elektronik';
  else if (/dokumen|kartu|identitas|ktm|ktp/.test(n)) key = 'dokumen';
  else if (/buku|tulis/.test(n)) key = 'buku';
  else if (/pakaian|baju|jaket|busana/.test(n)) key = 'pakaian';
  else if (/aksesor|jam|kacamata|perhiasan/.test(n)) key = 'aksesori';
  else if (/kuliah|perlengkapan|kampus/.test(n)) key = 'kuliah';
  else if (/kunci/.test(n)) key = 'kunci';
  else if (/tas|dompet/.test(n)) key = 'tas';
  return `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${KAT_ICON[key]}</svg>`;
}

const KAT_TAMPIL = 8;
function renderKategori() {
  const row = document.getElementById('catRow');
  if (!row) return;
  const lebih = kategoriList.length > KAT_TAMPIL;
  const tampil = katExpanded || !lebih ? kategoriList : kategoriList.slice(0, KAT_TAMPIL);
  row.classList.toggle('expanded', katExpanded && lebih);
  row.innerHTML = tampil.map((k, i) => `
    <button type="button" class="cat-item${String(k.id_kategori) === String(currentKategori) ? ' active' : ''}" data-kat="${k.id_kategori}" aria-pressed="${String(k.id_kategori) === String(currentKategori)}">
      <span class="cat-ic c${i % 8}">${katIcon(k.nama_kategori)}</span>
      <span class="cat-nm">${escapeHtml(k.nama_kategori)}</span>
    </button>`).join('') + (lebih ? `
    <button type="button" class="cat-item" data-kat-more="1">
      <span class="cat-ic c-all"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${KAT_ICON.semua}</svg></span>
      <span class="cat-nm">${katExpanded ? 'Lebih Sedikit' : 'Lihat Semua'}</span>
    </button>` : '');
}

document.getElementById('catRow').addEventListener('click', (e) => {
  if (e.target.closest('[data-kat-more]')) { katExpanded = !katExpanded; return renderKategori(); }
  const b = e.target.closest('[data-kat]');
  if (!b) return;
  currentKategori = String(currentKategori) === b.dataset.kat ? '' : b.dataset.kat; // klik lagi = batal
  renderKategori();
  renderActiveFilters();
  loadLaporan(true);
});

// ---------- Panel filter (lokasi + jenis) ----------
const filterPanel = document.getElementById('filterPanel');
let filterAnchor = null;

function openFilterPanel(btn) {
  filterAnchor = btn;
  filterPanel.classList.add('open');
  const r = btn.getBoundingClientRect();
  const w = Math.min(320, window.innerWidth - 24);
  const viewportH = Math.min(window.innerHeight, window.visualViewport?.height || window.innerHeight);
  filterPanel.style.width = `${w}px`;
  filterPanel.style.maxHeight = `${Math.max(180, viewportH - 24)}px`;
  filterPanel.style.overflowY = 'auto';
  filterPanel.style.left = `${Math.max(12, Math.min(window.innerWidth - w - 12, r.right - w))}px`;
  const panelH = filterPanel.offsetHeight;
  filterPanel.style.top = `${Math.max(12, Math.min(viewportH - panelH - 12, r.bottom + 10))}px`;
}
function closeFilterPanel() { filterPanel.classList.remove('open'); filterAnchor = null; }

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-filter-toggle]');
  if (t) {
    e.stopPropagation();
    return filterPanel.classList.contains('open') && filterAnchor === t ? closeFilterPanel() : openFilterPanel(t);
  }
  if (!e.target.closest('#filterPanel')) closeFilterPanel();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  closeFilterPanel();
  if (document.getElementById('modalLaporan').classList.contains('active')) closeModalLaporan();
  if (document.getElementById('modalEditLaporan').classList.contains('active')) closeEditLaporan();
});
window.addEventListener('resize', closeFilterPanel);
window.addEventListener('scroll', () => { if (filterAnchor) openFilterPanel(filterAnchor); }, { passive: true });

document.getElementById('filterLokasi').addEventListener('change', () => { renderActiveFilters(); loadLaporan(true); });
document.getElementById('jenisSeg').addEventListener('click', (e) => {
  const b = e.target.closest('[data-jenis]');
  if (b) filterJenis(b.dataset.jenis);
});
document.getElementById('fpReset').addEventListener('click', resetFilter);

function resetFilter() {
  currentKategori = '';
  document.getElementById('filterLokasi').value = '';
  currentJenis = '';
  syncJenisSeg();
  renderKategori();
  renderActiveFilters();
  loadLaporan(true);
}

function syncJenisSeg() {
  document.querySelectorAll('#jenisSeg [data-jenis]').forEach((b) => b.classList.toggle('on', b.dataset.jenis === currentJenis));
}

// Chip filter aktif + titik penanda pada tombol Filter
function renderActiveFilters() {
  const lokSel = document.getElementById('filterLokasi');
  const chips = [];
  if (currentKategori) {
    const k = kategoriList.find((x) => String(x.id_kategori) === String(currentKategori));
    if (k) chips.push(['kat', `Kategori: ${k.nama_kategori}`]);
  }
  if (lokSel.value) chips.push(['lok', `Lokasi: ${lokSel.options[lokSel.selectedIndex].text}`]);
  if (currentJenis) chips.push(['jenis', currentJenis === 'hilang' ? 'Barang Hilang' : 'Barang Temuan']);

  document.getElementById('activeFilters').innerHTML = chips.map(([k, t]) =>
    `<span class="chip">${escapeHtml(t)}<button type="button" data-rm="${k}" aria-label="Hapus filter">×</button></span>`).join('')
    + (chips.length > 1 ? '<button type="button" class="link-like" data-rm="all">Hapus semua</button>' : '');
  document.querySelectorAll('.filter-btn').forEach((b) => b.classList.toggle('has-filter', !!(lokSel.value || currentJenis)));
}
document.getElementById('activeFilters').addEventListener('click', (e) => {
  const rm = e.target.closest('[data-rm]')?.dataset.rm;
  if (!rm) return;
  if (rm === 'all') return resetFilter();
  if (rm === 'kat') { currentKategori = ''; renderKategori(); }
  if (rm === 'lok') document.getElementById('filterLokasi').value = '';
  if (rm === 'jenis') { currentJenis = ''; syncJenisSeg(); }
  renderActiveFilters();
  loadLaporan(true);
});

// ---------- Pencarian di navbar: muncul saat pencarian hero tergulir keluar ----------
let heroSearchVisible = true;
function updateNavSearch() {
  const ns = document.getElementById('navSearch');
  if (!ns) return;
  const on = currentTab === 'beranda' && !heroSearchVisible;
  ns.classList.toggle('show', on);
  if (!on) ns.querySelector('input')?.blur();
}
(function initNavSearch() {
  const target = document.getElementById('heroSearch');
  if (target && 'IntersectionObserver' in window) {
    const navH = document.querySelector('.navbar')?.offsetHeight || 0;
    new IntersectionObserver(([en]) => { heroSearchVisible = en.isIntersecting; updateNavSearch(); },
      { rootMargin: `-${navH}px 0px 0px 0px`, threshold: 0 }).observe(target);
  }
  const hero = document.getElementById('filterKeyword');
  const nav = document.getElementById('navKeyword');
  if (hero && nav) {
    hero.addEventListener('input', () => { nav.value = hero.value; });
    nav.addEventListener('input', () => { hero.value = nav.value; });
  }
  document.getElementById('navSearch')?.addEventListener('submit', (e) => {
    e.preventDefault();
    loadLaporan(true);
    document.querySelector('.list-head')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
})();

async function loadStatistik() {
  try {
    const { data } = await apiFetch('/laporan/statistik');
    if (data.pengguna > 0) {
      document.getElementById('proofText').innerText = `Bergabung bersama ${data.pengguna} mahasiswa & dosen Unila`;
      document.getElementById('heroProof').style.display = 'flex';
    }
  } catch (e) { /* opsional */ }
}

function showSkeleton(n = 6) {
  document.getElementById('containerLaporan').innerHTML = Array.from({ length: n }, () =>
    '<div class="skel-card"><div class="skeleton skel-img"></div><div class="skeleton skel-line"></div><div class="skeleton skel-line short"></div></div>').join('');
}

function emptyState(judul, teks, tombol = true) {
  return `<div class="empty-card">
    <svg width="96" height="96" viewBox="0 0 96 96" fill="none"><circle cx="48" cy="48" r="44" fill="var(--surface-2)"/><rect x="26" y="34" width="44" height="34" rx="6" fill="var(--surface)" stroke="#78866F" stroke-width="3"/><path d="M26 44h44" stroke="#78866F" stroke-width="3"/><circle cx="62" cy="62" r="11" fill="#C9A14C" stroke="#343E36" stroke-width="3"/><path d="M70 70l8 8" stroke="#343E36" stroke-width="3" stroke-linecap="round"/></svg>
    <h4>${judul}</h4><p>${teks}</p>
    ${tombol ? '<button class="btn-yellow" onclick="openModalLaporan()">+ Buat Laporan</button>' : ''}
  </div>`;
}

// Icons used only by the catalog/report cards (decorative SVGs are hidden from screen readers).
function reportCardIcon(type) {
  const paths = {
    location: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    edit: '<path d="M12 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-6"/><path d="m14 4 6 6-8.5 8.5L7 19l.5-4.5L16 6a2.1 2.1 0 0 1 3 0Z"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>'
  };
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${paths[type] || ''}</svg>`;
}

function cardHtml(item, { riwayat = false } = {}) {
  const id = Number(item.id_laporan);
  const hilang = item.jenis === 'hilang';
  const canEdit = riwayat && hilang && item.status === 'dipublikasikan';
  const canCancel = riwayat && ['menunggu_verifikasi', 'ditolak'].includes(item.status);
  const nama = escapeHtml(item.nama_barang || 'Barang tanpa nama');
  const lokasi = escapeHtml([item.nama_lokasi, item.detail_lokasi].filter(Boolean).join(', ') || 'Lokasi belum dicantumkan');
  const waktu = escapeHtml(item.waktu_kejadian ? formatTanggal(item.waktu_kejadian, true) : 'Waktu belum dicantumkan');
  const labelStatus = ((typeof STATUS_INFO !== 'undefined' && STATUS_INFO[item.status]) || {}).label || String(item.status || 'Status belum tersedia').replace(/_/g, ' ');
  const status = escapeHtml(labelStatus);
  const action = canEdit
    ? `<button type="button" class="pc-gold-action" onclick="tandaiDitemukan(${id})">Sudah Ditemukan</button>`
    : canCancel
      ? `<button type="button" class="pc-gold-action" onclick="batalkanLaporan(${id})">Batalkan Laporan</button>`
      : '';
  const sideAction = canEdit
    ? `<button type="button" class="pc-icon-action" title="Edit Laporan" aria-label="Edit laporan ${nama}" onclick="openEditLaporan(${id})">${reportCardIcon('edit')}</button>`
    : !riwayat ? saveButton(id, { compact: true }) : '';
  return `
    <article class="card-item pcard">
      <div class="card-img-placeholder pc-photo">
        <span class="pc-photo-fallback">${reportCardIcon('image')}<span>Foto tidak tersedia</span></span>
        ${cardFoto(item)}
      </div>
      <div class="card-body">
        <div class="pc-heading">
          <h4 class="pc-title">${nama}</h4>
          <div class="pc-tags">
            <span class="pc-jenis ${hilang ? 'hilang' : 'temuan'}">${hilang ? 'Hilang' : 'Ditemukan'}</span>
            <span class="pc-status" title="${status}">${status}</span>
          </div>
        </div>
        <div class="pc-info">
          <p class="pc-meta" title="${lokasi}">${reportCardIcon('location')}<span>${lokasi}</span></p>
          <p class="pc-meta" title="${waktu}">${reportCardIcon('calendar')}<span>${waktu}</span></p>
        </div>
        ${riwayat && item.status === 'ditolak' && item.alasan_tolak ? `<p class="pc-reject">Alasan ditolak: ${escapeHtml(item.alasan_tolak)}</p>` : ''}
        <div class="pc-actions">
          ${action}
          <div class="pc-footer">
            <a class="pc-btn" href="detail.html?id=${id}${riwayat ? '&from=riwayat' : ''}">Lihat Detail</a>
            ${sideAction}
          </div>
        </div>
      </div>
    </article>`;
}

function cardFoto(item) {
  if (!item.foto_utama) return '';
  const source = String(item.foto_utama);
  const url = /^https?:\/\//i.test(source) ? source : `/uploads/${encodeURIComponent(source)}`;
  return `<img src="${escapeHtml(url)}" alt="Foto ${escapeHtml(item.nama_barang || 'barang')}" loading="lazy" decoding="async" onerror="this.style.display='none'">`;
}

async function loadLaporan(reset = true) {
  if (reset) currentPage = 1;

  const keyword = document.getElementById('filterKeyword').value.trim();
  const id_kategori = currentKategori;
  const id_lokasi = document.getElementById('filterLokasi').value;

  const q = new URLSearchParams({ keyword, id_kategori, id_lokasi, limit: PAGE_SIZE, page: currentPage });
  if (currentJenis) q.set('jenis', currentJenis);

  if (reset) showSkeleton();
  try {
    const res = await apiFetch(`/laporan/publik?${q}`);
    const container = document.getElementById('containerLaporan');

    if (reset && res.data.length === 0) {
      container.innerHTML = emptyState('Belum ada barang yang cocok', 'Coba kata kunci atau filter lain, atau buat laporan baru.');
      document.getElementById('loadMoreWrap').style.display = 'none';
      return;
    }

    const html = res.data.map((item) => cardHtml(item)).join('');

    if (reset) container.innerHTML = html;
    else container.insertAdjacentHTML('beforeend', html);

    document.getElementById('loadMoreWrap').style.display = res.data.length === PAGE_SIZE ? 'block' : 'none';
    currentPage++;
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function loadRiwayatSaya() {
  document.getElementById('loadMoreWrap').style.display = 'none';
  showSkeleton(3);
  try {
    const filter=document.getElementById('statusFilter').value;
    const res = await apiFetch('/laporan/riwayat-saya'+(filter?'?status='+encodeURIComponent(filter):''));
    if(currentTab!=='riwayat'||filter!==document.getElementById('statusFilter').value)return;
    const container = document.getElementById('containerLaporan');

    if (res.data.length === 0) {
      container.innerHTML = emptyState(filter?'Tidak ada laporan dengan status ini':'Belum ada laporan', 'Pilih status lain atau buat laporan baru.');
      return;
    }
    container.innerHTML = res.data.map((item) => cardHtml(item, { riwayat: true })).join('');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function tandaiDitemukan(id) {
  if (!confirm('Tandai barang ini sudah ditemukan? Laporan akan ditutup.')) return;
  try {
    const res = await apiFetch(`/laporan/ditemukan/${id}`, { method: 'PUT' });
    toast(res.message, 'success');
    window.fxConfetti && fxConfetti();
    loadRiwayatSaya();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function batalkanLaporan(id) {
  if (!confirm('Batalkan dan hapus laporan ini?')) return;
  try {
    const res = await apiFetch(`/laporan/cancel/${id}`, { method: 'DELETE' });
    toast(res.message, 'success');
    loadRiwayatSaya();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function filterJenis(jenis) {
  currentJenis = jenis;
  syncJenisSeg();
  renderActiveFilters();
  loadLaporan(true);
}

document.getElementById('filterKeyword').addEventListener('keydown', (e) => { if (e.key === 'Enter') loadLaporan(true); });

function openModalLaporan() {
  // Batasi waktu kejadian sampai sekarang
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  document.getElementById('lapWaktu').max = now.toISOString().slice(0, 16);
  document.getElementById('modalLaporan').classList.add('active');
}
function closeModalLaporan() {
  document.getElementById('modalLaporan').classList.remove('active');
}

function updateFotoPreview(input) {
  const p = document.getElementById('previewText');
  if (input.files.length > 3) {
    toast('Maksimal 3 foto. Silakan pilih ulang.', 'error');
    input.value = '';
    p.innerText = 'Klik untuk Mengunggah Foto';
    return;
  }
  p.innerText = input.files.length ? `Terpilih ${input.files.length} foto` : 'Klik untuk Mengunggah Foto';
}

document.getElementById('formBuatLaporan').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('btnKirimLaporan');
  const fd = new FormData();

  fd.append('jenis', document.querySelector('input[name="jenis"]:checked').value);
  fd.append('nama_barang', document.getElementById('lapNama').value);
  fd.append('id_kategori', document.getElementById('lapKategori').value);
  fd.append('waktu_kejadian', document.getElementById('lapWaktu').value);
  fd.append('id_lokasi', document.getElementById('lapLokasi').value);
  fd.append('detail_lokasi', document.getElementById('lapDetailLokasi').value);
  fd.append('deskripsi', document.getElementById('lapDeskripsi').value);
  Array.from(document.getElementById('lapFoto').files).forEach((f) => fd.append('files', f));

  setLoading(btn, true);
  try {
    const res = await apiFetch('/laporan/create', { method: 'POST', body: fd });
    toast(res.message, 'success');
    closeModalLaporan();
    document.getElementById('formBuatLaporan').reset();
    document.getElementById('previewText').innerText = 'Klik untuk Mengunggah Foto';
    switchTab('riwayat'); // tampilkan laporan baru beserta status verifikasinya
  } catch (err) {
    toast(err.message || 'Gagal mengirim laporan. Periksa koneksi, lalu coba lagi.', 'error');
  } finally {
    setLoading(btn, false);
  }
});

let editLaporanId = null;
let editLaporanLoading = false;
let editLaporanSaving = false;

function editLocalWib(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Date(date.getTime() + 7 * 60 * 60000).toISOString().slice(0, 19);
}
async function openEditLaporan(id) {
  if (editLaporanLoading || editLaporanSaving) return;
  editLaporanLoading = true;
  try {
    const { data: item } = await apiFetch(`/laporan/detail/${id}`);
    if (!item.is_owner || item.jenis !== 'hilang' || item.status !== 'dipublikasikan') {
      throw new Error('Hanya pemilik laporan barang hilang yang masih aktif dapat mengedit laporan ini.');
    }
    const el = key => document.getElementById(key);
    el('editKategori').innerHTML = el('lapKategori').innerHTML;
    el('editLokasi').innerHTML = el('lapLokasi').innerHTML;
    el('editNama').value = item.nama_barang;
    el('editKategori').value = item.id_kategori;
    el('editLokasi').value = item.id_lokasi;
    el('editDetailLokasi').value = item.detail_lokasi || '';
    el('editDeskripsi').value = item.deskripsi;
    el('editWaktu').max = editLocalWib(new Date());
    el('editWaktu').value = editLocalWib(item.waktu_kejadian ?? item.waktu);
    editLaporanId = id;
    el('modalEditLaporan').classList.add('active');
    el('editNama').focus();
  } catch (err) { toast(err.message, 'error'); }
  finally { editLaporanLoading = false; }
}
function closeEditLaporan() {
  if (editLaporanSaving) return;
  document.getElementById('modalEditLaporan').classList.remove('active');
  editLaporanId = null;
}
document.getElementById('formEditLaporan').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (editLaporanId === null || editLaporanSaving) return;
  const el = key => document.getElementById(key);
  const btn = el('btnSimpanEdit');
  const body = {
    nama_barang: el('editNama').value.trim(),
    id_kategori: el('editKategori').value,
    id_lokasi: el('editLokasi').value,
    detail_lokasi: el('editDetailLokasi').value.trim(),
    waktu_kejadian: el('editWaktu').value + '+07:00',
    deskripsi: el('editDeskripsi').value.trim()
  };
  editLaporanSaving = true;
  setLoading(btn, true);
  try {
    const res = await apiFetch(`/laporan/update/${editLaporanId}`, { method: 'PUT', body: JSON.stringify(body) });
    toast(res.message, 'success');
    editLaporanSaving = false;
    closeEditLaporan();
    switchTab('riwayat');
  } catch (err) { toast(err.message, 'error'); }
  finally { editLaporanSaving = false; setLoading(btn, false); }
});

document.getElementById('statusFilter').addEventListener('change',()=>{if(currentTab==='riwayat')loadRiwayatSaya();});
