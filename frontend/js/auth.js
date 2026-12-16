const $ = (id) => document.getElementById(id);
let currentRole = 'mahasiswa';

function showMsg(el, text, type = 'error') {
  el.textContent = text;
  el.className = 'login-msg';
  void el.offsetWidth; // mulai ulang animasi getar
  el.className = `login-msg show ${type}`;
}
function clearMsg(el) { el.className = 'login-msg'; }
function markInvalid(...els) { void document.body.offsetWidth; els.forEach((e) => e.classList.add('invalid')); }
function clearInvalid(root) { root.querySelectorAll('.invalid').forEach((el) => el.classList.remove('invalid')); }

function goHome(user, delay = 300) {
  setTimeout(() => { location.href = user.tipe === 'admin' ? 'admin.html' : 'beranda.html'; }, delay);
}

// ================= PANEL MASUK / DAFTAR =================
function setAuthMode(mode, focus = true) {
  const register = mode === 'register';
  const shell = $('authShell');
  shell.dataset.mode = register ? 'register' : 'login';
  const loginPane = $('authLoginPane');
  const registerPane = $('modalDaftar');
  // Move focus before marking the previously focused pane inert.
  const target = register ? $('daftarNama') : $('loginEmail');
  const switchButton = $('authSwitch');
  if (focus && document.activeElement && (register ? loginPane : registerPane).contains(document.activeElement)) switchButton.focus();
  loginPane.inert = register;
  registerPane.inert = !register;
  loginPane.setAttribute('aria-hidden', String(register));
  registerPane.setAttribute('aria-hidden', String(!register));
  $('authCoverTitle').textContent = register ? 'Selamat datang kembali!' : 'Halo, Sobat Kampus!';
  $('authCoverText').textContent = register ? 'Sudah punya akun? Masuk untuk kembali mencari, melaporkan, dan membantu sesama.' : 'Barang hilang bukan akhir cerita. Bergabunglah dan temukan kembali apa yang berarti.';
  switchButton.innerHTML = register ? '<span aria-hidden="true">←</span> Masuk' : 'Daftar sekarang <span aria-hidden="true">→</span>';
  if (focus) {
    const visibleTarget = register && $('daftarOtp').style.display !== 'none' ? $('otpInput') : register && $('daftarSukses').style.display !== 'none' ? $('btnMengerti') : target;
    setTimeout(() => { if (shell.dataset.mode === (register ? 'register' : 'login')) visibleTarget.focus({ preventScroll:true }); }, 180);
  }
}
$('authSwitch').addEventListener('click', () => setAuthMode($('authShell').dataset.mode === 'register' ? 'login' : 'register'));
$('backLogin').addEventListener('click', () => setAuthMode('login'));

// ================= POPUP (latar blur) =================
function openModal(id) {
  if (id === "modalDaftar") { setAuthMode("register", false); return; }
  const m = $(id);
  m.classList.add('open');
  m.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  setTimeout(() => m.querySelector('input:not([hidden])')?.focus(), 150);
}
function closeModal(m) {
  if (m.id === "modalDaftar") { setAuthMode("login"); return; }
  m.classList.remove('open');
  m.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}
document.querySelectorAll('.lp-overlay').forEach((m) => {
  m.addEventListener('mousedown', (e) => { if (e.target === m) closeModal(m); });
  m.querySelector('[data-close]').addEventListener('click', () => closeModal(m));
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') document.querySelectorAll('.lp-overlay.open').forEach(closeModal);
});
$('openDaftar').addEventListener('click', () => setAuthMode('register'));
$('openAdmin').addEventListener('click', () => openModal('modalAdmin'));

// ================= LOGIN BIASA (email + password) =================
$('formLogin').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearInvalid($('formLogin'));
  clearMsg($('loginMessage'));

  const email = $('loginEmail').value.trim();
  const password = $('loginPassword').value;
  if (!email || !password) {
    if (!email) markInvalid($('loginEmail'));
    if (!password) markInvalid($('loginPassword'));
    return showMsg($('loginMessage'), 'Email dan password wajib diisi.');
  }

  const btn = $('btnLogin');
  setLoading(btn, true);
  try {
    const res = await apiFetch('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    localStorage.setItem('token', res.token);
    showMsg($('loginMessage'), 'Berhasil masuk.', 'success');
    goHome(res.user);
  } catch (err) {
    if (err.data?.code === 'EMAIL_BELUM_VERIFIKASI') {
      // Lanjutkan ke langkah OTP dan kirim kode baru
      otpEmail = err.data.email || email;
      openModal('modalDaftar');
      showStep('otp');
      requestNewOtp(true);
    } else {
      showMsg($('loginMessage'), err.message, err.data?.code === 'MENUNGGU_VERIFIKASI' ? 'warn' : 'error');
    }
    setLoading(btn, false);
  }
});

// ================= LOGIN ADMIN =================
$('formAdmin').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearInvalid($('formAdmin'));
  clearMsg($('adminMessage'));

  const email = $('adminEmail').value.trim();
  const password = $('adminPassword').value;
  if (!email || !password) {
    if (!email) markInvalid($('adminEmail'));
    if (!password) markInvalid($('adminPassword'));
    return showMsg($('adminMessage'), 'Email dan password Admin wajib diisi.');
  }

  const btn = $('btnAdmin');
  setLoading(btn, true);
  try {
    const res = await apiFetch('/auth/login', { method: 'POST', body: JSON.stringify({ email, password, sebagai: 'admin' }) });
    localStorage.setItem('token', res.token);
    showMsg($('adminMessage'), 'Berhasil masuk sebagai Admin.', 'success');
    goHome(res.user);
  } catch (err) {
    showMsg($('adminMessage'), err.message);
    setLoading(btn, false);
  }
});

// ================= DAFTAR AKUN =================
const drop = $('dropKartu');
const dropText = $('dropText');
const fileInput = $('inputKartu');
const DROP_DEFAULT = dropText.innerHTML;

function setRole(role) {
  currentRole = role;
  $('roleMahasiswa').classList.toggle('active', role === 'mahasiswa');
  $('roleDosen').classList.toggle('active', role === 'dosen');
  $('daftarEmail').placeholder = role === 'dosen' ? 'user@staff.unila.ac.id' : 'npm@students.unila.ac.id';
}
document.querySelectorAll('.role-tab').forEach((b) => b.addEventListener('click', () => setRole(b.dataset.role)));

function setKartu(file) {
  if (!file) return;
  if (!file.type.startsWith('image/')) return showMsg($('daftarMessage'), 'File kartu harus berupa gambar (JPG/PNG).');
  if (file.size > 5 * 1024 * 1024) return showMsg($('daftarMessage'), 'Ukuran foto kartu maksimal 5MB.');

  const dt = new DataTransfer();
  dt.items.add(file);
  fileInput.files = dt.files;

  const reader = new FileReader();
  reader.onload = (e) => {
    dropText.innerHTML = '';
    const img = document.createElement('img');
    img.src = e.target.result;
    const label = document.createElement('span');
    label.textContent = file.name;
    dropText.append(img, label);
  };
  reader.readAsDataURL(file);
  drop.classList.add('filled');
  drop.classList.remove('invalid');
  clearMsg($('daftarMessage'));
}

drop.addEventListener('click', () => fileInput.click());
drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });
fileInput.addEventListener('change', () => setKartu(fileInput.files[0]));
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('dragover'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('dragover'); }));
drop.addEventListener('drop', (e) => setKartu(e.dataTransfer.files[0]));

$('formDaftar').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearInvalid($('formDaftar'));
  clearMsg($('daftarMessage'));

  const nama = $('daftarNama').value.trim();
  const email = $('daftarEmail').value.trim();
  const password = $('daftarPassword').value;
  const kartu = fileInput.files[0];

  const kosong = [];
  if (nama.length < 3) kosong.push($('daftarNama'));
  if (!email) kosong.push($('daftarEmail'));
  if (password.length < 6) kosong.push($('daftarPassword'));
  if (!kartu) kosong.push(drop);
  if (kosong.length) {
    markInvalid(...kosong);
    return showMsg($('daftarMessage'),
      !kartu && nama.length >= 3 && email && password.length >= 6
        ? 'Unggah foto Kartu Tanda Mahasiswa (KTM) atau Kartu Tanda Identitas Dosen.'
        : 'Lengkapi semua data: nama (min. 3 huruf), email, password (min. 6 karakter), dan kartu identitas.');
  }

  const fd = new FormData();
  fd.append('tipe', currentRole);
  fd.append('nama', nama);
  fd.append('email', email);
  fd.append('password', password);
  fd.append('kartu', kartu);

  const btn = $('btnDaftar');
  setLoading(btn, true);
  try {
    const res = await apiFetch('/auth/daftar', { method: 'POST', body: fd });
    otpEmail = res.email || email;
    $('loginEmail').value = otpEmail;
    showStep('otp');
    startCooldown(res.cooldown || 60);
    setLoading(btn, false);
  } catch (err) {
    if (err.status === 409) markInvalid($('daftarEmail'));
    showMsg($('daftarMessage'), err.message);
    setLoading(btn, false);
  }
});

$('btnMengerti').addEventListener('click', () => {
  closeModal($('modalDaftar'));
  setTimeout(() => { resetDaftar(); $('loginPassword').focus(); }, 300);
});

// ================= LANGKAH: form -> OTP -> menunggu verifikasi Admin =================
let otpEmail = '';
let cooldownTimer = null;

function showStep(step) {
  $('formDaftar').style.display = step === 'form' ? '' : 'none';
  $('daftarOtp').style.display = step === 'otp' ? 'block' : 'none';
  $('daftarSukses').style.display = step === 'sukses' ? 'block' : 'none';
  const header = step === 'form' ? '' : 'none';
  $('daftarTitle').style.display = header;
  $('daftarSub').style.display = header;
  if (step === 'otp') {
    $('otpEmailText').textContent = otpEmail;
    $('otpInput').value = '';
    clearMsg($('otpMessage'));
    setTimeout(() => $('otpInput').focus(), 150);
  }
}

function resetDaftar() {
  showStep('form');
  clearMsg($('daftarMessage'));
  $('formDaftar').reset();
  fileInput.value = '';
  dropText.innerHTML = DROP_DEFAULT;
  drop.classList.remove('filled');
  clearInvalid($('formDaftar'));
}

function startCooldown(detik) {
  clearInterval(cooldownTimer);
  const btn = $('btnKirimUlang');
  let sisa = detik;
  const render = () => {
    btn.disabled = sisa > 0;
    btn.textContent = sisa > 0 ? `Kirim ulang kode (${sisa}d)` : 'Kirim ulang kode';
  };
  render();
  cooldownTimer = setInterval(() => { sisa -= 1; render(); if (sisa <= 0) clearInterval(cooldownTimer); }, 1000);
}

async function requestNewOtp(silent = false) {
  try {
    const res = await apiFetch('/auth/kirim-ulang-otp', { method: 'POST', body: JSON.stringify({ email: otpEmail }) });
    startCooldown(res.cooldown || 60);
    if (!silent) showMsg($('otpMessage'), 'Kode baru telah dikirim ke email Anda.', 'success');
    else showMsg($('otpMessage'), 'Email Anda belum diverifikasi. Kode baru telah dikirim.', 'warn');
  } catch (err) {
    if (err.data?.cooldown) startCooldown(err.data.cooldown);
    showMsg($('otpMessage'), err.message, silent ? 'warn' : 'error');
  }
}

$('btnKirimUlang').addEventListener('click', () => requestNewOtp(false));
$('btnGantiEmail').addEventListener('click', () => { clearInterval(cooldownTimer); showStep('form'); });
$('otpInput').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); });

$('formOtp').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearMsg($('otpMessage'));
  const kode = $('otpInput').value.trim();
  if (!/^\d{6}$/.test(kode)) return showMsg($('otpMessage'), 'Masukkan kode OTP 6 digit.');

  const btn = $('btnOtp');
  setLoading(btn, true);
  try {
    await apiFetch('/auth/verifikasi-otp', { method: 'POST', body: JSON.stringify({ email: otpEmail, kode }) });
    clearInterval(cooldownTimer);
    showStep('sukses');
  } catch (err) {
    showMsg($('otpMessage'), err.message);
    $('otpInput').select();
  } finally {
    setLoading(btn, false);
  }
});

// ================= LUPA PASSWORD (modal 2 langkah: email -> OTP + password baru) =================
(function initLupaPassword() {
  const modal = document.createElement('div');
  modal.className = 'lp-overlay';
  modal.id = 'modalLupa';
  modal.setAttribute('aria-hidden', 'true');
  modal.innerHTML = `
    <div class="lp-modal small" role="dialog" aria-labelledby="lupaTitle">
      <button type="button" class="lp-close" data-close aria-label="Tutup">×</button>

      <div id="lupaStep1">
        <div class="wait-icon"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></div>
        <h3 class="lp-title" id="lupaTitle" style="text-align:center;">Lupa Password</h3>
        <p class="login-sub" style="text-align:center;">Masukkan email kampus Anda. Kami akan mengirim kode OTP 6 digit untuk mengatur ulang password.</p>
        <form id="formLupaEmail" novalidate>
          <label class="login-label" for="lupaEmail">Email</label>
          <input type="email" id="lupaEmail" class="login-input" autocomplete="email">
          <div class="login-msg" id="lupaMessage1" role="alert"></div>
          <button type="submit" class="login-btn" id="btnLupaKirim">KIRIM KODE</button>
        </form>
      </div>

      <div id="lupaStep2" style="display:none;">
        <div class="wait-icon"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg></div>
        <h3 class="lp-title" style="text-align:center;">Atur Password Baru</h3>
        <p class="wait-text" style="text-align:center;">Jika email terdaftar, kode 6 digit telah dikirim ke<br><b id="lupaEmailText"></b></p>
        <form id="formLupaReset" novalidate>
          <input type="text" id="lupaOtp" class="otp-input" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••">
          <label class="login-label" for="lupaPasswordBaru">Password baru</label>
          <input type="password" id="lupaPasswordBaru" class="login-input" autocomplete="new-password" placeholder="Minimal 6 karakter">
          <div class="login-msg" id="lupaMessage2" role="alert"></div>
          <button type="submit" class="login-btn" id="btnLupaReset">UBAH PASSWORD</button>
        </form>
        <div class="otp-actions">
          <button type="button" class="link-like" id="btnLupaUlang" disabled>Kirim ulang kode</button>
          <span>•</span>
          <button type="button" class="link-like" id="btnLupaGanti">Ganti email</button>
        </div>
        <p class="wait-sub" style="text-align:center;">Kode berlaku 10 menit. Cek juga folder spam bila belum masuk.</p>
      </div>
    </div>`;
  document.body.appendChild(modal);

  // Tutup lewat klik latar atau tombol ×
  modal.addEventListener('mousedown', (e) => { if (e.target === modal) closeModal(modal); });
  modal.querySelector('[data-close]').addEventListener('click', () => closeModal(modal));

  let lupaEmail = '';
  let lupaTimer = null;

  const showLupaStep = (n) => {
    $('lupaStep1').style.display = n === 1 ? '' : 'none';
    $('lupaStep2').style.display = n === 2 ? '' : 'none';
    if (n === 1) {
      clearInterval(lupaTimer);
      clearMsg($('lupaMessage1'));
      setTimeout(() => $('lupaEmail').focus(), 100);
    } else {
      $('lupaEmailText').textContent = lupaEmail;
      $('lupaOtp').value = '';
      $('lupaPasswordBaru').value = '';
      clearMsg($('lupaMessage2'));
      setTimeout(() => $('lupaOtp').focus(), 100);
    }
  };

  const startLupaCooldown = (detik) => {
    clearInterval(lupaTimer);
    const btn = $('btnLupaUlang');
    let sisa = detik;
    const render = () => {
      btn.disabled = sisa > 0;
      btn.textContent = sisa > 0 ? `Kirim ulang kode (${sisa}d)` : 'Kirim ulang kode';
    };
    render();
    lupaTimer = setInterval(() => { sisa -= 1; render(); if (sisa <= 0) clearInterval(lupaTimer); }, 1000);
  };

  $('openLupa').addEventListener('click', () => {
    $('lupaEmail').value = $('loginEmail').value.trim();
    showLupaStep(1);
    openModal('modalLupa');
  });

  // Langkah 1: minta kode
  $('formLupaEmail').addEventListener('submit', async (e) => {
    e.preventDefault();
    clearInvalid($('formLupaEmail'));
    clearMsg($('lupaMessage1'));
    const email = $('lupaEmail').value.trim().toLowerCase();
    if (!email) {
      markInvalid($('lupaEmail'));
      return showMsg($('lupaMessage1'), 'Email wajib diisi.');
    }
    const btn = $('btnLupaKirim');
    setLoading(btn, true);
    try {
      const res = await apiFetch('/auth/lupa-password', { method: 'POST', body: JSON.stringify({ email }) });
      lupaEmail = email;
      showLupaStep(2);
      startLupaCooldown(res.cooldown || 60);
    } catch (err) {
      showMsg($('lupaMessage1'), err.message);
    } finally {
      setLoading(btn, false);
    }
  });

  // Kirim ulang kode
  $('btnLupaUlang').addEventListener('click', async () => {
    try {
      const res = await apiFetch('/auth/lupa-password', { method: 'POST', body: JSON.stringify({ email: lupaEmail }) });
      startLupaCooldown(res.cooldown || 60);
      showMsg($('lupaMessage2'), 'Jika email terdaftar, kode baru telah dikirim.', 'success');
    } catch (err) {
      showMsg($('lupaMessage2'), err.message);
    }
  });
  $('btnLupaGanti').addEventListener('click', () => showLupaStep(1));
  $('lupaOtp').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); });

  // Langkah 2: kode OTP + password baru
  $('formLupaReset').addEventListener('submit', async (e) => {
    e.preventDefault();
    clearInvalid($('formLupaReset'));
    clearMsg($('lupaMessage2'));
    const kode = $('lupaOtp').value.trim();
    const password_baru = $('lupaPasswordBaru').value;
    if (!/^\d{6}$/.test(kode)) {
      markInvalid($('lupaOtp'));
      return showMsg($('lupaMessage2'), 'Masukkan kode OTP 6 digit.');
    }
    if (password_baru.length < 6) {
      markInvalid($('lupaPasswordBaru'));
      return showMsg($('lupaMessage2'), 'Password baru minimal 6 karakter.');
    }
    const btn = $('btnLupaReset');
    setLoading(btn, true);
    try {
      const res = await apiFetch('/auth/reset-password', { method: 'POST', body: JSON.stringify({ email: lupaEmail, kode, password_baru }) });
      clearInterval(lupaTimer);
      closeModal(modal);
      $('loginEmail').value = lupaEmail;
      $('loginPassword').value = '';
      showMsg($('loginMessage'), res.message, 'success');
      setTimeout(() => $('loginPassword').focus(), 300);
    } catch (err) {
      showMsg($('lupaMessage2'), err.message);
      if (err.data?.code === 'OTP_HABIS') $('lupaOtp').value = '';
    } finally {
      setLoading(btn, false);
    }
  });
})();

// Jika sesi masih berlaku, langsung masuk
(async () => {
  if (!localStorage.getItem('token')) return;
  try {
    const me = await apiFetch('/auth/me');
    goHome(me.data, 0);
  } catch (e) { localStorage.removeItem('token'); }
})();
