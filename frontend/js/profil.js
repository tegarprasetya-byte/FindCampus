// ===== Halaman Profil =====
//   profil.html            -> profil milik sendiri (foto, latar, nomor HP, statistik, serah terima, riwayat)
//   profil.html?id=<angka> -> profil publik terbatas milik pengguna lain
// Memakai: api.js (apiFetch, escapeHtml, toast, setLoading, statusBadge, jenisBadge, formatTanggal)
//          nav.js (requireLogin, mountBell, mountUserMenu, avatarCircleInner, currentUser)
// Catatan: jangan menyalin isi nav.js ke file ini. Deklarasi `let`/`const` yang sama di dua <script>
// membuat salah satunya gagal dimuat, dan halaman berhenti di skeleton loading.

// Daftar latar bawaan: HARUS sama dengan PRESET_LATAR di backend/controllers/profilController.js
const PF_PRESETS = [
  { key: 'kampus', label: 'Kampus' },
  { key: 'senja', label: 'Senja' },
  { key: 'laut', label: 'Laut' },
  { key: 'lembayung', label: 'Lembayung' },
  { key: 'polos', label: 'Polos' }
];
const PF_PERAN = { mahasiswa: 'Mahasiswa', dosen: 'Dosen / Tendik', admin: 'Admin' };
const PF_TIPE_GAMBAR = ['image/jpeg', 'image/png', 'image/webp'];
const PF_MAKS_MB = 5;

const pf = { own: true, idParam: null, data: null, file: null, previewUrl: null, lastFocus: null };
const pfEl = (id) => document.getElementById(id);

// ---------- Ikon ----------
const pfSvg = (inner, size = 20, sw = 2) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`;
const PF_IC = {
  check: pfSvg('<path d="M5 12.5l4.5 4.5L19 7"/>', 11, 3.5),
  cam: pfSvg('<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>', 18),
  pen: pfSvg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>', 14),
  img: pfSvg('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>', 26),
  chart: pfSvg('<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>', 22),
  swap: pfSvg('<path d="M7 7h13l-3-3M17 17H4l3 3"/>', 22),
  clock: pfSvg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', 22),
  flag: pfSvg('<path d="M5 22V4"/><path d="M5 4h13l-2 4 2 4H5"/>', 22)
};

// ---------- Ilustrasi kampus bawaan (warna diatur lewat CSS: .pf-art[data-latar]) ----------
const PF_SKYLINE = `<svg viewBox="0 0 1200 250" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
  <circle class="skw" cx="1010" cy="78" r="44"/>
  <ellipse class="skw" cx="230" cy="64" rx="86" ry="17"/><ellipse class="skw" cx="660" cy="46" rx="64" ry="13"/>
  <path class="sk1" d="M0 182C140 140 280 168 430 160S720 128 880 158 1110 150 1200 138V250H0Z"/>
  <path class="sk2" d="M0 212C170 184 320 206 500 200S860 182 1020 202 1150 196 1200 190V250H0Z"/>
  <rect class="sk3" x="250" y="162" width="170" height="70"/><rect class="sk3" x="790" y="154" width="190" height="78"/>
  <g class="skw"><rect x="268" y="178" width="16" height="16"/><rect x="298" y="178" width="16" height="16"/><rect x="328" y="178" width="16" height="16"/><rect x="358" y="178" width="16" height="16"/><rect x="388" y="178" width="16" height="16"/>
  <rect x="808" y="170" width="16" height="16"/><rect x="838" y="170" width="16" height="16"/><rect x="868" y="170" width="16" height="16"/><rect x="898" y="170" width="16" height="16"/><rect x="928" y="170" width="16" height="16"/></g>
  <rect class="sk3" x="470" y="128" width="260" height="104"/>
  <polygon class="sk4" points="450,128 600,84 750,128"/>
  <rect class="sk4" x="594" y="56" width="12" height="30"/><rect class="skt" x="606" y="56" width="26" height="12"/>
  <g class="skw"><rect x="490" y="150" width="14" height="82"/><rect x="522" y="150" width="14" height="82"/><rect x="554" y="150" width="14" height="82"/><rect x="632" y="150" width="14" height="82"/><rect x="664" y="150" width="14" height="82"/><rect x="696" y="150" width="14" height="82"/></g>
  <rect class="sk4" x="582" y="176" width="36" height="56"/>
  <rect class="sk4" x="146" y="208" width="8" height="26"/><circle class="skt" cx="150" cy="200" r="26"/>
  <rect class="sk4" x="1056" y="206" width="8" height="28"/><circle class="skt" cx="1060" cy="196" r="28"/>
  <rect class="sk4" x="0" y="232" width="1200" height="18"/>
</svg>`;

// ---------- Pembantu ----------
const pfFotoUrl = (nama) => /^https?:\/\//i.test(nama) ? nama : `/uploads/${encodeURIComponent(nama)}`;
const pfProfilUrl = (nama) => /^https?:\/\//i.test(nama) ? nama : `/uploads/profil/${encodeURIComponent(nama)}`;
const pfVerified = (d) => d.tipe === 'admin' || d.status_verifikasi === 'terverifikasi';
// Satu huruf pertama, sama seperti avatar di navbar (avatarCircleInner di nav.js)
function pfInisial(nama) {
  return String(nama || '?').trim().charAt(0).toUpperCase() || '?';
}
function pfAvatarInner(d) {
  return d.foto_profil
    ? `<img src="${pfProfilUrl(d.foto_profil)}" alt="Foto profil ${escapeHtml(d.nama)}">`
    : `<span>${escapeHtml(pfInisial(d.nama))}</span>`;
}
function pfArt(key) {
  return `<div class="pf-art" data-latar="${key}">${key === 'polos' ? '' : PF_SKYLINE}</div>`;
}
function pfLatarHtml(latar) {
  const v = latar || '';
  if (v.startsWith('file:')) {
    const url = pfProfilUrl(v.slice(5)).replace(/'/g, '%27');
    return `<div class="pf-art pf-art-img" style="background-image:url('${url}')"></div>`;
  }
  const k = v.startsWith('preset:') ? v.slice(7) : 'kampus';
  return pfArt(PF_PRESETS.some((p) => p.key === k) ? k : 'kampus');
}
function pfThumb(it) {
  return `<span class="pf-thumb">${it.foto_utama ? `<img src="${pfFotoUrl(it.foto_utama)}" alt="" loading="lazy" onerror="this.remove()">` : PF_IC.img}</span>`;
}

// ---------- Render ----------
function pfRenderCover() {
  const tombol = pf.own ? `<button type="button" class="pf-cover-btn" data-act="latar">${PF_IC.cam} Ubah latar</button>` : '';
  pfEl('pfCover').innerHTML = pfLatarHtml(pf.data?.latar_profil) + tombol;
}

function pfHeadHtml(d) {
  const ok = pfVerified(d);
  const verif = `<span class="pf-verif${ok ? '' : ' no'}"><span class="pf-ok${ok ? '' : ' no'}">${PF_IC.check}</span>${ok ? 'Akun terverifikasi' : 'Menunggu verifikasi Admin'}</span>`;
  const cam = pf.own ? `<button type="button" class="pf-cam" data-act="foto" aria-label="Ubah foto profil">${PF_IC.cam}</button>` : '';
  const peran = escapeHtml(PF_PERAN[d.tipe] || d.tipe || '-');
  const strip = pf.own
    ? `<div class="pf-strip">
         <div class="pf-s-email"><b>Email:</b> ${escapeHtml(d.email || '-')}</div>
         <div><b>Peran:</b> ${peran}</div>
         <div class="pf-s-hp"><b>No. HP:</b> <span id="hpArea"></span>${ok ? '' : '<span class="pf-lock">Bisa diubah setelah akun diverifikasi Admin.</span>'}</div>
       </div>`
    : `<div class="pf-strip pf-strip-pub">
         <div><b>Peran:</b> ${peran}</div>
         <div><b>Bergabung:</b> ${formatTanggal(d.created_at)}</div>
       </div>`;
  return `<section class="pf-card pf-head" aria-label="Identitas pengguna">
    ${verif}
    <div class="pf-avatar" id="pfAvatar">${pfAvatarInner(d)}${cam}</div>
    <h2 class="pf-name">${escapeHtml(d.nama)}</h2>
    <span class="pf-bar"></span>
    ${strip}
  </section>`;
}

function pfStatHtml(s) {
  return `<section class="pf-card pf-pad" aria-label="Statistik laporan">
    <h2 class="pf-h">${PF_IC.chart}Statistik Laporan</h2><span class="pf-hbar"></span>
    <ul class="pf-list">
      <li>Barang hilang dilaporkan: <b>${s.hilang}</b></li>
      <li>Barang temuan dilaporkan: <b>${s.temuan}</b></li>
      <li>Berhasil dikembalikan: <b>${s.selesai}</b></li>
    </ul>
  </section>`;
}

function pfListAktif(judul, ikon, sub, list, kosong) {
  const isi = list.length
    ? list.map((it) => `<a class="pf-act" href="detail.html?id=${it.id_laporan}">${pfThumb(it)}<span class="pf-act-t"><strong>${escapeHtml(it.nama_barang)}</strong><span>${jenisBadge(it.jenis)} ${statusBadge(it.status)}</span></span></a>`).join('')
    : `<p class="pf-empty">${kosong}</p>`;
  return `<section class="pf-card pf-pad" aria-label="${escapeHtml(judul)}">
    <h2 class="pf-h">${ikon}${escapeHtml(judul)}</h2><span class="pf-hbar"></span>
    ${sub ? `<p class="pf-sub">${sub}</p>` : ''}${isi}
  </section>`;
}

function pfRiwayatHtml(list) {
  const isi = list.length
    ? list.map((it) => `<a class="pf-row" href="detail.html?id=${it.id_laporan}">${pfThumb(it)}<span class="pf-row-t"><span class="pf-row-n"><strong>${escapeHtml(it.nama_barang)}</strong>${jenisBadge(it.jenis)}${statusBadge(it.status)}</span></span><time>${formatTanggal(it.tanggal_laporan)}</time></a>`).join('')
    : `<p class="pf-empty">Belum ada laporan. <a href="beranda.html?buat=1">Buat laporan pertamamu</a>.</p>`;
  return `<section class="pf-card pf-pad" aria-label="Riwayat laporan">
    <div class="pf-h-row"><div><h2 class="pf-h">${PF_IC.clock}Riwayat Laporan</h2><span class="pf-hbar"></span></div><a class="pf-all" href="beranda.html?tab=riwayat">Lihat semua</a></div>
    ${isi}
  </section>`;
}

function pfRenderHp(edit) {
  const area = pfEl('hpArea');
  if (!area) return;
  const d = pf.data;
  if (edit) {
    area.innerHTML = `<form class="pf-hp-form" id="hpForm" novalidate>
      <input type="tel" id="hpInput" inputmode="tel" maxlength="20" placeholder="0812-3456-7890" aria-label="Nomor HP" value="${escapeHtml(d.no_hp || '')}">
      <button type="submit" class="btn-yellow pf-mini">Simpan</button>
      <button type="button" class="btn-outline pf-mini" data-act="hp-batal">Batal</button>
    </form>`;
    pfEl('hpInput').focus();
    return;
  }
  area.innerHTML = `${d.no_hp ? escapeHtml(d.no_hp) : '<span class="pf-ph">Belum diisi</span>'}<button type="button" class="pf-pen" data-act="hp-ubah" aria-label="Ubah nomor HP"${pfVerified(d) ? '' : ' disabled'}>${PF_IC.pen}</button>`;
}

function pfRender() {
  const d = pf.data;
  document.title = `FindCampus - ${pf.own ? 'Profil Saya' : d.nama}`;
  const h1 = document.querySelector('h1.sr-only');
  if (h1) h1.textContent = pf.own ? 'Profil saya' : `Profil ${d.nama}`;
  pfRenderCover();
  const kepala = pfHeadHtml(d);
  const stat = pfStatHtml(d.statistik);
  pfEl('pfWrap').innerHTML = pf.own
    ? `${kepala}<div class="pf-grid">${stat}${pfListAktif('Serah Terima Berjalan', PF_IC.swap, '', d.aktivitas || [], 'Belum ada serah terima yang sedang berjalan.')}</div>${pfRiwayatHtml(d.riwayat || [])}`
    : `${kepala}<div class="pf-grid">${stat}${pfListAktif('Laporan Aktif', PF_IC.flag, '', d.laporan_aktif || [], 'Belum ada laporan aktif.')}</div>`;
  if (pf.own) pfRenderHp(false);
}

function pfShowError(e) {
  if (!pfEl('pfCover').innerHTML.trim()) pfEl('pfCover').innerHTML = pfArt('kampus');
  const tidakAda = e.status === 404 || e.status === 400;
  const pesan = e.status ? e.message : 'Tidak bisa terhubung ke server. Pastikan server FindCampus sedang berjalan.';
  pfEl('pfWrap').innerHTML = `<section class="pf-card pf-pad" role="alert">
    <h2 class="pf-h">${tidakAda ? 'Profil tidak ditemukan' : 'Profil belum bisa dimuat'}</h2><span class="pf-hbar"></span>
    <p class="pf-sub">${escapeHtml(pesan)}</p>
    <div class="pf-mact">
      ${tidakAda ? '' : '<button type="button" class="btn-yellow" data-act="muat-ulang">Coba lagi</button>'}
      <a class="btn-outline" href="beranda.html" style="text-decoration:none">Ke beranda</a>
    </div>
  </section>`;
}

async function pfMuat() {
  pfEl('pfWrap').innerHTML = '<i class="skeleton" style="height:280px;border-radius:26px;"></i><i class="skeleton" style="height:220px;border-radius:26px;"></i>';
  if (!pf.own && !/^\d+$/.test(pf.idParam)) return pfShowError({ status: 400, message: 'ID pengguna tidak valid.' });
  try {
    const res = await apiFetch(pf.own ? '/profil/saya' : `/profil/${pf.idParam}`);
    pf.data = res.data;
    pfRender();
  } catch (e) {
    pfShowError(e);
  }
}

// ---------- Nomor HP ----------
async function pfSimpanHp(form) {
  const btn = form.querySelector('[type="submit"]');
  setLoading(btn, true);
  try {
    const res = await apiFetch('/profil/saya', { method: 'PUT', body: JSON.stringify({ no_hp: form.querySelector('input').value.trim() }) });
    pf.data.no_hp = res.data.no_hp;
    toast(res.message || 'Nomor HP disimpan.', 'success');
    pfRenderHp(false);
  } catch (e) {
    toast(e.message, 'error');
    setLoading(btn, false);
  }
}

// ---------- Jendela ubah foto / latar ----------
function pfBersihkanPreview() {
  if (pf.previewUrl) URL.revokeObjectURL(pf.previewUrl);
  pf.previewUrl = null;
  pf.file = null;
}
function pfModalHead(judul) {
  return `<div class="pf-mhead"><h3 id="pfModalTitle">${judul}</h3><button type="button" class="lp-close" style="position:static" data-act="tutup" aria-label="Tutup">&times;</button></div>`;
}
function pfModalFoto() {
  const d = pf.data;
  return `${pfModalHead('Ubah foto profil')}
    <div class="pf-mprev"><div class="pf-avatar static" id="pfPrevAvatar">${pfAvatarInner(d)}</div></div>
    <p class="pf-note">Format JPG, PNG, atau WEBP, maksimal ${PF_MAKS_MB} MB.</p>
    <input type="file" id="pfFile" accept="image/jpeg,image/png,image/webp" hidden>
    <div class="pf-mact">
      <button type="button" class="btn-outline pf-file" data-act="pilih">Pilih foto</button>
      <button type="button" class="btn-yellow" data-act="simpan-foto" disabled>Simpan foto</button>
      ${d.foto_profil ? '<button type="button" class="btn-outline" data-act="hapus-foto">Hapus foto</button>' : ''}
    </div>`;
}
function pfModalLatar() {
  const v = pf.data.latar_profil || '';
  const aktif = v.startsWith('preset:') ? v.slice(7) : (v.startsWith('file:') ? '' : 'kampus');
  return `${pfModalHead('Ubah latar profil')}
    <div class="pf-mprev"><div id="pfPrevCover" style="position:relative;height:130px;border-radius:16px;overflow:hidden">${pfLatarHtml(v)}</div></div>
    <p class="pf-note">Pilih latar bawaan, atau unggah gambar sendiri (JPG, PNG, WEBP, maksimal ${PF_MAKS_MB} MB).</p>
    <div class="pf-presets">${PF_PRESETS.map((p) => `<button type="button" class="pf-preset${aktif === p.key ? ' active' : ''}" data-act="preset" data-key="${p.key}" aria-pressed="${aktif === p.key}" aria-label="Latar ${p.label}">${pfArt(p.key)}<span>${p.label}</span></button>`).join('')}</div>
    <input type="file" id="pfFile" accept="image/jpeg,image/png,image/webp" hidden>
    <div class="pf-mact">
      <button type="button" class="btn-outline pf-file" data-act="pilih">Unggah gambar</button>
      <button type="button" class="btn-yellow" data-act="simpan-latar" disabled>Simpan latar</button>
      ${v ? '<button type="button" class="btn-outline" data-act="reset-latar">Kembalikan bawaan</button>' : ''}
    </div>`;
}

function pfBukaModal(jenis) {
  pf.lastFocus = document.activeElement;
  pfBersihkanPreview();
  pfEl('pfModalCard').innerHTML = jenis === 'foto' ? pfModalFoto() : pfModalLatar();
  pfEl('pfModal').setAttribute('aria-labelledby', 'pfModalTitle');
  pfEl('pfModal').classList.add('active');
  pfEl('pfModalCard').querySelector('.lp-close').focus();
}
function pfTutupModal() {
  pfEl('pfModal').classList.remove('active');
  pfBersihkanPreview();
  if (pf.lastFocus && pf.lastFocus.focus) pf.lastFocus.focus();
}

function pfPilihFile(input, jenis) {
  const f = input.files && input.files[0];
  const simpan = pfEl('pfModalCard').querySelector(`[data-act="simpan-${jenis}"]`);
  if (!f) return;
  const ext = (f.name.split('.').pop() || '').toLowerCase();
  const tipeOk = PF_TIPE_GAMBAR.includes(f.type) || (!f.type && ['jpg', 'jpeg', 'png', 'webp'].includes(ext));
  if (!tipeOk) { input.value = ''; return toast('File harus berupa gambar JPG, PNG, atau WEBP.', 'error'); }
  if (f.size > PF_MAKS_MB * 1024 * 1024) { input.value = ''; return toast(`Ukuran file terlalu besar (maksimal ${PF_MAKS_MB} MB).`, 'error'); }
  pfBersihkanPreview();
  pf.file = f;
  pf.previewUrl = URL.createObjectURL(f);
  if (jenis === 'foto') pfEl('pfPrevAvatar').innerHTML = `<img src="${pf.previewUrl}" alt="Pratinjau foto profil">`;
  else pfEl('pfPrevCover').innerHTML = `<div class="pf-art pf-art-img" style="background-image:url('${pf.previewUrl}')"></div>`;
  if (simpan) simpan.disabled = false;
}

// Perbarui foto di halaman ini dan di navbar tanpa memuat ulang
function pfSegarkanFoto() {
  const av = pfEl('pfAvatar');
  if (av) av.innerHTML = pfAvatarInner(pf.data) + `<button type="button" class="pf-cam" data-act="foto" aria-label="Ubah foto profil">${PF_IC.cam}</button>`;
  if (currentUser) {
    currentUser.foto_profil = pf.data.foto_profil || null;
    document.querySelectorAll('.avatar-circle').forEach((el) => { el.innerHTML = avatarCircleInner(currentUser); });
  }
}

async function pfKirim(aksi, btn, { selesai }) {
  setLoading(btn, true);
  try {
    const res = await aksi();
    selesai(res);
    toast(res.message || 'Berhasil disimpan.', 'success');
    pfTutupModal();
  } catch (e) {
    toast(e.message, 'error');
    setLoading(btn, false);
  }
}
function pfFormData() {
  const fd = new FormData();
  fd.append('file', pf.file);
  return fd;
}

// ---------- Event ----------
function pfAksi(e) {
  const t = e.target.closest('[data-act]');
  if (!t || t.disabled) return;
  switch (t.dataset.act) {
    case 'latar': return pfBukaModal('latar');
    case 'foto': return pfBukaModal('foto');
    case 'tutup': return pfTutupModal();
    case 'muat-ulang': return pfMuat();
    case 'hp-ubah': return pfRenderHp(true);
    case 'hp-batal': return pfRenderHp(false);
    case 'pilih': return pfEl('pfFile').click();
    case 'simpan-foto':
      if (!pf.file) return;
      return pfKirim(() => apiFetch('/profil/foto', { method: 'POST', body: pfFormData() }), t,
        { selesai: (r) => { pf.data.foto_profil = r.data.foto_profil; pfSegarkanFoto(); } });
    case 'hapus-foto':
      return pfKirim(() => apiFetch('/profil/foto', { method: 'DELETE' }), t,
        { selesai: () => { pf.data.foto_profil = null; pfSegarkanFoto(); } });
    case 'preset':
      return pfKirim(() => apiFetch('/profil/latar', { method: 'PUT', body: JSON.stringify({ preset: t.dataset.key }) }), t,
        { selesai: (r) => { pf.data.latar_profil = r.data.latar_profil; pfRenderCover(); } });
    case 'simpan-latar':
      if (!pf.file) return;
      return pfKirim(() => apiFetch('/profil/latar', { method: 'POST', body: pfFormData() }), t,
        { selesai: (r) => { pf.data.latar_profil = r.data.latar_profil; pfRenderCover(); } });
    case 'reset-latar':
      return pfKirim(() => apiFetch('/profil/latar', { method: 'DELETE' }), t,
        { selesai: () => { pf.data.latar_profil = null; pfRenderCover(); } });
  }
}

function pfPasangEvent() {
  ['pfCover', 'pfWrap', 'pfModal'].forEach((id) => pfEl(id).addEventListener('click', pfAksi));
  pfEl('pfWrap').addEventListener('submit', (e) => {
    if (e.target.id !== 'hpForm') return;
    e.preventDefault();
    pfSimpanHp(e.target);
  });
  pfEl('pfModal').addEventListener('click', (e) => { if (e.target === pfEl('pfModal')) pfTutupModal(); });
  pfEl('pfModal').addEventListener('change', (e) => {
    if (e.target.id !== 'pfFile') return;
    pfPilihFile(e.target, pfEl('pfModalCard').querySelector('[data-act="simpan-foto"]') ? 'foto' : 'latar');
  });
  document.addEventListener('keydown', (e) => {
    const modal = pfEl('pfModal');
    if (!modal.classList.contains('active')) return;
    if (e.key === 'Escape') return pfTutupModal();
    if (e.key !== 'Tab') return;
    const fokus = [...modal.querySelectorAll('button:not([disabled]), [href], input:not([hidden])')];
    if (!fokus.length) return;
    const awal = fokus[0], akhir = fokus[fokus.length - 1];
    if (e.shiftKey && document.activeElement === awal) { e.preventDefault(); akhir.focus(); }
    else if (!e.shiftKey && document.activeElement === akhir) { e.preventDefault(); awal.focus(); }
  });
}

// ---------- Mulai ----------
document.addEventListener('DOMContentLoaded', async () => {
  pfPasangEvent();
  try {
    await requireLogin();
  } catch (e) {
    // Tanpa token: sedang diarahkan ke halaman masuk. Selain itu (server mati, dsb.) tampilkan pesan, jangan loading terus.
    if (localStorage.getItem('token')) pfShowError(e);
    return;
  }
  mountBell(pfEl('bellMount'));
  mountUserMenu();
  pf.idParam = new URLSearchParams(location.search).get('id');
  pf.own = !pf.idParam || Number(pf.idParam) === currentUser.id_user;
  await pfMuat();
});
