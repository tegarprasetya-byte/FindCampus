// ===== Sesi login + lonceng notifikasi (dipakai semua halaman setelah login) =====
let currentUser = null;

// Pencarian di navbar (hanya beranda): muncul saat pencarian di hero tergulir keluar layar
const NAV_SEARCH_HTML = `
    <form class="nav-search" id="navSearch" role="search" autocomplete="off">
      <svg class="ns-ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      <input type="text" id="navKeyword" placeholder="Cari nama barang..." aria-label="Cari barang">
      <button type="button" class="filter-btn" data-filter-toggle aria-label="Filter">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h18M6 12h12M10 19h4"/></svg>
        <span>Filter</span><i class="filter-dot"></i>
      </button>
      <button type="submit" class="ns-go">Cari</button>
    </form>`;

// Pages canonicalizes .html links to clean URLs. Support both forms.
function fcPageName(path=location.pathname){
  const name=String(path).replace(/\/+$/,'').split('/').pop()||'index';
  return name.endsWith('.html')?name:name+'.html';
}
// ---------- Navbar: satu sumber markup agar SAMA di semua halaman ----------
function renderNavbar() {
  const nav = document.querySelector('.navbar');
  if (!nav) return;
  const page = fcPageName();
  const tab = new URLSearchParams(location.search).get('tab');
  const active = ({'tersimpan.html':'saved','cari-foto.html':'visual','scan-qr.html':'pickup'})[page] || (page === 'detail.html' ? (['riwayat','saved','visual','pickup'].includes(new URLSearchParams(location.search).get('from')) ? new URLSearchParams(location.search).get('from') : 'beranda') : page === 'dashboard.html' ? 'dashboard' : page === 'chat.html' ? 'chat' : page === 'beranda.html' ? (tab === 'riwayat' ? 'riwayat' : 'beranda') : '');
  const cls = (k) => `nav-item${active === k ? ' active' : ''}`;
  const current = k => active === k ? 'aria-current="page"' : '';
  document.body.classList.add('fc-app-shell');
  nav.classList.add('fc-utility-bar');
  nav.setAttribute('aria-label','Navigasi FindCampus');
  nav.innerHTML = `
    ${page === 'beranda.html' ? NAV_SEARCH_HTML : ''}
    <div class="fc-icon-rail" id="fcMobileRail" role="group" aria-label="Menu utama">
      <div class="fc-rail-brand"><img src="img/logo-warm.webp" alt="" width="40" height="40"><span class="fc-rail-label">FindCampus</span></div>
      <div class="fc-rail-menu">
        <a href="dashboard.html" class="${cls('dashboard')} fc-rail-link" ${current('dashboard')} aria-label="Dashboard"><svg class="fc-rail-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg><span class="fc-rail-label">Dashboard</span></a>
        <a href="beranda.html" class="${cls('beranda')} fc-rail-link" ${current('beranda')} data-nav="beranda" aria-label="Beranda"><svg class="fc-rail-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></svg><span class="fc-rail-label">Beranda</span></a>
        <a href="beranda.html?tab=riwayat" class="${cls('riwayat')} fc-rail-link" ${current('riwayat')} data-nav="riwayat" aria-label="Laporan Saya"><svg class="fc-rail-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 8h6M9 12h6M9 16h4"/></svg><span class="fc-rail-label">Laporan Saya</span></a>
        <a href="chat.html" class="${cls('chat')} fc-rail-link" ${current('chat')} data-nav="chat" aria-label="Chat"><svg class="fc-rail-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.8-4A8.5 8.5 0 1 1 21 11.5Z"/></svg><span class="fc-rail-label">Chat</span></a>
        <a href="tersimpan.html" class="${cls('saved')} fc-rail-link fc-extra-link" ${current('saved')} aria-label="Tersimpan"><svg class="fc-rail-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4z"/></svg><span class="fc-rail-label">Tersimpan</span></a>
        <a href="cari-foto.html" class="${cls('visual')} fc-rail-link fc-extra-link" ${current('visual')} aria-label="Cari Foto"><svg class="fc-rail-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8" cy="9" r="2"/><path d="m4 17 5-4 4 4 4-6 4 4"/></svg><span class="fc-rail-label">Cari Foto</span></a>
        <a href="scan-qr.html" class="${cls('pickup')} fc-rail-link fc-extra-link" ${current('pickup')} aria-label="Jadwal Serah Terima"><svg class="fc-rail-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h4v4h-7z"/></svg><span class="fc-rail-label">Jadwal Serah Terima</span></a>
        <a href="beranda.html?buat=1" class="btn-yellow fc-rail-link fc-rail-primary" id="navBuat" aria-label="Buat Laporan"><svg class="fc-rail-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><span class="fc-rail-label">Buat Laporan</span></a>
      </div>
      <div class="fc-rail-bottom" id="navLinks">
        <span id="bellMount" class="fc-rail-tool"></span>
        <span id="themeMount" class="fc-rail-tool"></span>
        <span class="nav-skel"><i class="skeleton circle"></i></span>
        <div id="railAccount"></div>
      </div>
    </div>`;
  // Render before the /auth/me request so cross-document transitions keep the bar present.
  if(typeof document.createElement==='function' && document.body)mountBottomNav();
}
renderNavbar();

async function requireLogin({ adminOnly = false } = {}) {
  if (!localStorage.getItem('token')) {
    location.href = 'index.html';
    throw new Error('Belum login');
  }
  const me = await apiFetch('/auth/me');
  currentUser = me.data;
  if (adminOnly && currentUser.tipe !== 'admin') {
    toast('Halaman ini khusus Administrator.', 'error');
    setTimeout(() => (location.href = 'beranda.html'), 800);
    throw new Error('Bukan admin');
  }
  return currentUser;
}

async function logout() {
  try { await apiFetch('/auth/logout', { method: 'POST' }); } catch (e) { /* abaikan */ }
  localStorage.removeItem('token');
  location.href = 'index.html';
}

// ---------- Tema gelap / terang ----------
const ICON_MOON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
const ICON_SUN = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';

function isDark() { return document.documentElement.dataset.theme === 'dark'; }
function setTheme(t) {
  document.documentElement.classList.add('theme-anim');
  setTimeout(() => document.documentElement.classList.remove('theme-anim'), 500);
  document.documentElement.dataset.theme = t;
  localStorage.setItem('theme', t);
  document.querySelectorAll('[data-theme-icon]').forEach((el) => (el.innerHTML = isDark() ? ICON_SUN : ICON_MOON));
  document.querySelectorAll('[data-theme-label]').forEach((el) => (el.textContent = isDark() ? 'Mode Terang' : 'Mode Gelap'));
  document.dispatchEvent(new Event('themechange'));
}
function toggleTheme() { setTheme(isDark() ? 'light' : 'dark'); }

function mountThemeToggle(container, { dark = false } = {}) {
  if (!container) return;
  const b = document.createElement('button');
  b.className = 'theme-toggle';
  b.type='button'; b.setAttribute('aria-label','Ganti mode warna');
  b.title = 'Ganti tema';
  if (dark) b.style.color = 'var(--heading)';
  b.innerHTML = `<span data-theme-icon>${isDark() ? ICON_SUN : ICON_MOON}</span>${container.classList.contains('fc-rail-tool') ? '<span class="fc-rail-label" data-theme-label>'+(isDark() ? 'Mode Terang' : 'Mode Gelap')+'</span>' : ''}`;
  b.onclick = toggleTheme;
  container.appendChild(b);
}

// ---------- Avatar + dropdown di navbar ----------
// Isi lingkaran avatar: foto profil bila ada, jika tidak huruf pertama nama
function avatarCircleInner(u) {
  return u.foto_profil
    ? `<img src="${/^https?:\/\//i.test(u.foto_profil) ? u.foto_profil : `/uploads/profil/${encodeURIComponent(u.foto_profil)}`}" alt="">`
    : escapeHtml((u.nama || '?').trim().charAt(0).toUpperCase());
}
function mountUserMenu() {
  if(typeof window!=='undefined'&&window.self!==window.top)return;
  const nav=document.getElementById('navLinks'), account=document.getElementById('railAccount');
  if(!nav||!account||!currentUser)return;
  nav.querySelector('.nav-skel')?.remove();
  const theme=document.getElementById('themeMount');
  if(theme&&!theme.querySelector('button'))mountThemeToggle(theme);
  const peran={mahasiswa:'Mahasiswa',dosen:'Dosen / Tenaga Pendidik',admin:'Admin'}[currentUser.tipe]||'Pengguna';
  account.innerHTML=`
    <a href="profil.html" class="fc-rail-link fc-rail-profile ${fcPageName()==='profil.html'?'active':''}" aria-label="Profil Saya" ${fcPageName()==='profil.html'?'aria-current="page"':''}><span class="avatar-circle">${avatarCircleInner(currentUser)}</span><span class="fc-rail-label fc-rail-usertext"><strong>${escapeHtml(currentUser.nama||'')}</strong><small>${escapeHtml(peran)}</small></span></a>
    <button type="button" class="fc-rail-link fc-rail-logout" aria-label="Keluar"><svg class="fc-rail-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg><span class="fc-rail-label">Keluar</span></button>`;
  account.querySelector('.fc-rail-logout').onclick=logout;
  mountBottomNav();
}

// ---------- Animated bottom navigation (mobile) ----------
function fcMobileRouteKey(){
 // The persistent shell URL is mobile.html?route=<actual user page>.
 // Resolve its inner route instead of treating mobile.html as the "Menu" tab.
 const outer=new URLSearchParams(location.search);
 const route=fcPageName()==='mobile.html'?(outer.get('route')||'beranda.html'):null;
 let page=fcPageName(),query=outer;
 if(route){
  const inner=new URL(route,location.href);
  page=fcPageName(inner.pathname);
  query=inner.searchParams;
 }
 const tab=query.get('tab');
 if(page==='dashboard.html')return 'dashboard';
 if(page==='chat.html')return 'chat';
 if(page==='beranda.html')return query.get('buat')==='1'?'create':tab==='riwayat'?'riwayat':'beranda';
 if(page==='detail.html')return query.get('from')==='riwayat'?'riwayat':['saved','visual','pickup'].includes(query.get('from'))?'menu':'beranda';
 return 'menu';
}

function setMobileNavActive(key){
 const nav=document.querySelector('.bottom-nav.fc-liquid-nav');
 if(!nav)return;
 const keys=['dashboard','beranda','riwayat','create','chat','menu'];
 const selected=keys.includes(key)?key:'beranda';
 nav.dataset.active=selected;
 nav.style.setProperty('--fc-active-index',String(keys.indexOf(selected)));
 nav.querySelectorAll('[data-mobile-tab]').forEach(el=>{
  const active=el.dataset.mobileTab===selected;
  el.classList.toggle('active',active);
  if(active)el.setAttribute('aria-current','page');
  else el.removeAttribute('aria-current');
 });
}

function mountBottomNav(){
 if(typeof window!=='undefined'&&window.self!==window.top)return;
 if(document.querySelector('.bottom-nav'))return;
 const icon=(d)=>`<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
 const link=(key,url,label,paths,extra='')=>`<a href="${url}" class="fc-liquid-item ${extra}" data-mobile-tab="${key}" aria-label="${label}"><span class="fc-liquid-icon ${key==='create'?'pl':''}">${icon(paths)}</span><span class="fc-liquid-label">${label}</span></a>`;
 const nav=document.createElement('nav');
 nav.className='bottom-nav fc-liquid-nav';
 nav.setAttribute('aria-label','Navigasi utama mobile');
 nav.innerHTML=`
   <span class="fc-liquid-indicator" aria-hidden="true"><svg class="fc-liquid-wave" viewBox="0 0 110 48" preserveAspectRatio="none"><path d="M0 48C18 48 13 31 31 26C39 23 42 13 55 13S71 23 79 26C97 31 92 48 110 48Z" fill="currentColor"/></svg><span class="fc-liquid-orb"></span></span>
   ${link('dashboard','dashboard.html','Dasbor','<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>')}
   ${link('beranda','beranda.html','Beranda','<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>')}
   ${link('riwayat','beranda.html?tab=riwayat','Laporan','<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 8h6M9 12h6M9 16h4"/>')}
   ${link('create','beranda.html?buat=1','Buat','<path d="M12 5v14M5 12h14"/>','plus')}
   ${link('chat','chat.html','Chat','<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.8-4A8.5 8.5 0 1 1 21 11.5Z"/>')}
   <button type="button" class="fc-mobile-menu-toggle fc-liquid-item" data-mobile-tab="menu" aria-label="Menu lainnya" aria-expanded="false" aria-controls="fcMobileRail"><span class="fc-liquid-icon">${icon('<path d="M4 6h16M4 12h16M4 18h16"/>')}</span><span class="fc-liquid-label">Menu</span></button>
 `;
 document.body.appendChild(nav);
 setMobileNavActive(fcMobileRouteKey());
 const toggle=nav.querySelector('.fc-mobile-menu-toggle'),rail=document.getElementById('fcMobileRail')||document.querySelector('.fc-icon-rail');
 const close=()=>{
  if(!rail||!rail.classList.contains('fc-mobile-open'))return;
  rail.classList.remove('fc-mobile-open');
  toggle.setAttribute('aria-expanded','false');
  setMobileNavActive(fcMobileRouteKey());
 };
 toggle.onclick=()=>{
  if(!rail)return;
  const open=rail.classList.toggle('fc-mobile-open');
  toggle.setAttribute('aria-expanded',String(open));
  setMobileNavActive(open?'menu':fcMobileRouteKey());
 };
 document.addEventListener('click',e=>{
  // Never reset the liquid indicator on ordinary tab clicks.
  if(rail?.classList.contains('fc-mobile-open')&&!rail.contains(e.target)&&!toggle.contains(e.target)&&!e.target.closest('.fc-rail-bell-panel'))close();
 });
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
 const modal=document.getElementById('modalLaporan');
 if(modal&&typeof MutationObserver!=='undefined'){
  new MutationObserver(()=>{
   const open=modal.classList.contains('active');
   if(!open&&new URLSearchParams(location.search).get('buat')==='1')history.replaceState(null,'','beranda.html');
   setMobileNavActive(open?'create':fcMobileRouteKey());
  }).observe(modal,{attributes:true,attributeFilter:['class']});
 }
 window.addEventListener('pageshow',()=>setMobileNavActive(fcMobileRouteKey()));
}

// Lonceng notifikasi. `container` = elemen tempat lonceng dipasang.
function mountBell(container, { dark = false } = {}) {
  if(typeof window!=='undefined'&&window.self!==window.top)return;
  if (!container) return;
  const wrap = document.createElement('div');
  wrap.className = 'bell-wrap';
  wrap.innerHTML = `
    <button type="button" class="bell-btn" title="Notifikasi" aria-label="Notifikasi" aria-expanded="false" style="${dark ? 'color:var(--heading)' : ''}">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
      <span class="bell-badge"></span>
      ${container.classList.contains('fc-rail-tool') ? '<span class="fc-rail-label">Notifikasi</span>' : ''}
    </button>
    <div class="bell-panel"></div>`;
  container.appendChild(wrap);

  const btn = wrap.querySelector('.bell-btn');
  const badge = wrap.querySelector('.bell-badge');
  const panel = wrap.querySelector('.bell-panel');
  const inRail=container.classList.contains('fc-rail-tool');
  if(inRail){panel.classList.add('fc-rail-bell-panel');document.body.appendChild(panel);}
  function positionPanel(){
    if(!inRail||!panel.classList.contains('open'))return;
    const rect=btn.getBoundingClientRect(),rail=container.closest('.fc-icon-rail,.fc-admin-rail');
    const width=Math.min(340,window.innerWidth-24);
    const left=window.innerWidth>860?Math.min(window.innerWidth-width-12,(rail?.getBoundingClientRect().right||rect.right)+12):Math.max(12,window.innerWidth-width-12);
    panel.style.width=width+'px';panel.style.left=Math.max(12,left)+'px';
    panel.style.top=Math.max(12,Math.min(rect.top,window.innerHeight-panel.offsetHeight-12))+'px';
  }
  function closePanel(){panel.classList.remove('open');btn.setAttribute('aria-expanded','false');}
  if(inRail){
    window.addEventListener('resize',positionPanel);
    window.addEventListener('scroll',positionPanel,{passive:true});
    const rail=container.closest('.fc-icon-rail,.fc-admin-rail');
    if(rail&&'ResizeObserver' in window)new ResizeObserver(positionPanel).observe(rail);
  }

  let lastCount = null;
  function ring() { btn.classList.remove('ring'); void btn.offsetWidth; btn.classList.add('ring'); }

  async function refresh(renderList = false) {
    try {
      const res = await apiFetch('/notifikasi');
      if (lastCount !== null && res.unread_count > lastCount) ring();
      lastCount = res.unread_count;
      badge.textContent = res.unread_count > 99 ? '99+' : res.unread_count;
      badge.classList.toggle('show', res.unread_count > 0);
      if (renderList) renderPanel(res.data);
    } catch (e) { /* diam */ }
  }

  function renderPanel(list) {
    const items = list.length
      ? list.map((n) => `
        <div class="bell-item ${n.status_baca ? '' : 'unread'}" data-id="${n.id_notifikasi}" data-laporan="${n.id_laporan || ''}" data-judul="${escapeHtml(n.judul)}">
          <strong>${escapeHtml(n.judul)}</strong>
          <span>${escapeHtml(n.pesan)}</span>
          <small>${formatTanggal(n.created_at, true)}</small>
        </div>`).join('')
      : '<div class="bell-empty">Belum ada notifikasi.</div>';
    panel.innerHTML = `<div class="bell-head"><span>Notifikasi</span><div class="fc-bell-head-actions"><button type="button" data-act="all">Tandai semua dibaca</button><button type="button" class="fc-bell-close" data-act="close" aria-label="Tutup notifikasi" title="Tutup notifikasi">&times;</button></div></div>${items}`;
  }

  btn.onclick = async (e) => {
    e.stopPropagation();
    const open = panel.classList.toggle('open');
    btn.setAttribute('aria-expanded',String(open));
    if (open) {
      panel.innerHTML = '<div class="bell-head"><span>Notifikasi</span><button type="button" class="fc-bell-close" data-act="close" aria-label="Tutup notifikasi" title="Tutup notifikasi">&times;</button></div>' + Array.from({ length: 3 }, () => '<div class="bell-item"><div class="skeleton" style="height:13px;width:55%;margin-bottom:8px"></div><div class="skeleton" style="height:11px;width:90%"></div></div>').join('');
      positionPanel();
      await refresh(true);
      positionPanel();
    }
  };
  panel.onclick = async (e) => {
    e.stopPropagation();
    if (e.target.closest('[data-act="close"]')) { closePanel(); return; }
    if (e.target.dataset.act === 'all') {
      await apiFetch('/notifikasi/read-all', { method: 'PUT' });
      return refresh(true);
    }
    const item = e.target.closest('.bell-item');
    if (!item) return;
    await apiFetch(`/notifikasi/read/${item.dataset.id}`, { method: 'PUT' });
    const idLap = item.dataset.laporan;
    if (item.dataset.judul === 'Pesan baru') location.href = 'chat.html';
    else if (idLap) location.href = `detail.html?id=${idLap}`;
    else refresh(true);
  };
  document.addEventListener('click',closePanel);
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closePanel();});

  refresh();
  setInterval(refresh, 20000);
  window.refreshBell = refresh;
}

/* Route content links to the persistent mobile navigation when framed. */
if(typeof window!=='undefined' && window.self!==window.top){
  document.addEventListener('click',e=>{
    if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    const a=e.target.closest('a[href]');
    if(!a||a.target&&a.target!=='_self'||a.hasAttribute('download'))return;
    let u;try{u=new URL(a.href,location.href);}catch{return;}
    if(u.origin!==location.origin)return;
    let page=u.pathname.replace(/\/+$/,'').split('/').pop();
    if(!page.endsWith('.html'))page+='.html';
    if(!['beranda.html','dashboard.html','chat.html','detail.html','profil.html','tersimpan.html','cari-foto.html','scan-qr.html'].includes(page))return;
    if(typeof window.parent.fcMobileNavigate!=='function')return;
    e.preventDefault();
    window.parent.fcMobileNavigate(u.href);
  },true);
}
