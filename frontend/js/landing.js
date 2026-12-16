// Halaman depan: menu mobile, slot foto opsional, akordeon FAQ, kartu geser, baris alur,
// statistik asli dari database, dan penanda tautan aktif saat scroll.
(function () {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Menu mobile ----------
  const burger = document.getElementById('lpBurger');
  const links = document.getElementById('lpLinks');
  function setMenu(open) {
    links.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Tutup menu' : 'Buka menu');
  }
  burger.addEventListener('click', () => setMenu(!links.classList.contains('open')));
  links.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });

  // ---------- Slot foto opsional ----------
  // Taruh foto di frontend/img/ dengan nama foto-hero-1.jpg ... foto-tentang-2.jpg dan otomatis tampil menutupi ilustrasi.
  // Kalau file belum ada, <img> dibuang dan ilustrasi SVG tetap tampil.
  document.querySelectorAll('.lp-photo').forEach((img) => {
    const drop = () => img.remove();
    img.addEventListener('error', drop);
    if (img.complete && img.naturalWidth === 0) drop();
  });

  // ---------- Akordeon FAQ (satu terbuka dalam satu waktu) ----------
  const items = document.querySelectorAll('.lp-qa');
  items.forEach((item) => {
    item.querySelector('.lp-q').addEventListener('click', () => {
      const willOpen = !item.classList.contains('open');
      items.forEach((o) => {
        o.classList.remove('open');
        o.querySelector('.lp-q').setAttribute('aria-expanded', 'false');
      });
      if (willOpen) {
        item.classList.add('open');
        item.querySelector('.lp-q').setAttribute('aria-expanded', 'true');
      }
    });
  });

  // ---------- Kartu fitur geser ----------
  const car = document.getElementById('lpCar');
  const prev = document.getElementById('carPrev');
  const next = document.getElementById('carNext');
  if (car && prev && next) {
    const step = () => {
      const card = car.querySelector('.lp-svc');
      const gap = parseFloat(getComputedStyle(car).columnGap) || 24;
      return card ? card.getBoundingClientRect().width + gap : car.clientWidth;
    };
    const sync = () => {
      const max = car.scrollWidth - car.clientWidth - 2;
      prev.setAttribute('aria-disabled', String(car.scrollLeft <= 2));
      next.setAttribute('aria-disabled', String(car.scrollLeft >= max));
    };
    prev.addEventListener('click', () => car.scrollBy({ left: -step(), behavior: reduceMotion ? 'auto' : 'smooth' }));
    next.addEventListener('click', () => car.scrollBy({ left: step(), behavior: reduceMotion ? 'auto' : 'smooth' }));
    car.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    sync();
  }

  // ---------- Baris alur: sorot langkah yang sedang dilihat ----------
  const steps = [...document.querySelectorAll('.lp-step')];
  const activate = (el) => steps.forEach((s) => s.classList.toggle('active', s === el));
  steps.forEach((s) => {
    s.addEventListener('mouseenter', () => activate(s));
    s.addEventListener('focus', () => activate(s));
    s.addEventListener('click', () => activate(s));
  });

  // ---------- Statistik asli dari database ----------
  const fmt = (n) => Number(n).toLocaleString('id-ID');
  function countUp(el, target) {
    if (reduceMotion || target === 0) { el.textContent = fmt(target); return; }
    const t0 = performance.now(), dur = 1200;
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      el.textContent = fmt(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  const statBox = document.getElementById('lpStats');
  if (statBox) {
    let data = null, visible = false, done = false;
    const run = () => {
      if (done || !data || !visible) return;
      done = true;
      statBox.querySelectorAll('[data-stat]').forEach((el) => countUp(el, Number(data[el.dataset.stat]) || 0));
    };
    fetch(`${(window.FINDCAMPUS_API_URL || '').replace(/\/$/, '')}/api/master/statistik`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
      .then((res) => { data = res.data; run(); })
      .catch(() => { /* angka tetap "-" bila server belum menyala; tidak ada angka karangan */ });
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((en) => en.isIntersecting)) { visible = true; io.disconnect(); run(); }
      }, { threshold: 0.3 });
      io.observe(statBox);
    } else { visible = true; run(); }
  }

  // ---------- Tautan navbar aktif mengikuti bagian yang terlihat ----------
  const navLinks = [...links.querySelectorAll('a[href^="#"]')];
  const map = new Map(navLinks.map((a) => [a.getAttribute('href').slice(1), a]));
  if ('IntersectionObserver' in window) {
    const io2 = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          navLinks.forEach((a) => a.classList.remove('active'));
          const a = map.get(en.target.id);
          if (a) a.classList.add('active');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    map.forEach((_, id) => { const s = document.getElementById(id); if (s) io2.observe(s); });
    const hero = document.getElementById('beranda'); // tidak punya tautan: menghapus sorotan saat kembali ke atas
    if (hero) io2.observe(hero);
  }

  // =====================================================================
  // Gerak: masking teks, parallax gambar, transisi halaman (hanya bila html.lp-anim)
  // =====================================================================
  const animOn = document.documentElement.classList.contains('lp-anim');
  if (animOn) {
    // ---------- Masking teks ----------
    function splitWords(el) {
      const text = el.textContent.trim().replace(/\s+/g, ' ');
      el.setAttribute('aria-label', text);
      el.textContent = '';
      text.split(' ').forEach((w, i, arr) => {
        const m = document.createElement('span'); m.className = 'mk'; m.setAttribute('aria-hidden', 'true');
        const s = document.createElement('span'); s.className = 'mk-i'; s.style.setProperty('--i', i); s.textContent = w;
        m.appendChild(s); el.appendChild(m);
        if (i < arr.length - 1) el.appendChild(document.createTextNode(' '));
      });
      el.classList.add('lp-split');
    }
    const heads = [...document.querySelectorAll('.lp-hero:not(.fc-hero) h1, .lp-h2, .lp-fcta h2, .lp-faq-title')];
    heads.forEach(splitWords);
    const ioMask = 'IntersectionObserver' in window
      ? new IntersectionObserver((entries) => entries.forEach((en) => {
          if (en.isIntersecting) { en.target.classList.add('in'); ioMask.unobserve(en.target); }
        }), { threshold: 0.3 })
      : null;
    heads.forEach((h) => { if (h.closest('.lp-hero')) return; ioMask ? ioMask.observe(h) : h.classList.add('in'); });

    // ---------- Parallax ----------
    const px = [...document.querySelectorAll('.cap[data-parallax]')];
    const live = new Set();
    let queue = () => {};
    if ('IntersectionObserver' in window) {
      const ioPx = new IntersectionObserver((entries) => entries.forEach((en) => { en.isIntersecting ? live.add(en.target) : live.delete(en.target); queue(); }), { rootMargin: '120px 0px' });
      px.forEach((el) => ioPx.observe(el));
    } else { px.forEach((el) => live.add(el)); }
    let ticking = false;
    function paint() {
      ticking = false;
      const vh = window.innerHeight, k = window.innerWidth < 700 ? 0.5 : 1;
      live.forEach((el) => {
        const r = el.getBoundingClientRect();
        const p = Math.max(-1, Math.min(1, (r.top + r.height / 2 - vh / 2) / vh));
        el.style.setProperty('--ty', (p * parseFloat(el.dataset.parallax) * k).toFixed(1) + 'px');
        el.style.setProperty('--iy', (-p * r.height * 0.05).toFixed(1) + 'px');
      });
    }
    queue = () => { if (!ticking) { ticking = true; requestAnimationFrame(paint); } };
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    queue();

    // ---------- Transisi halaman ----------
    // Masuk: tirai membuka otomatis (CSS). Keluar: tirai menutup, lalu pindah halaman.
    const pt = document.querySelector('.lp-pt');
    if (pt) {
      document.addEventListener('click', (e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const a = e.target.closest('a[href]');
        if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
        const url = new URL(a.href, location.href);
        if (url.origin !== location.origin) return;
        if (url.pathname === location.pathname && url.search === location.search) return; // tautan #bagian di halaman ini
        e.preventDefault();
        pt.removeAttribute('style');
        pt.classList.add('leave');
        setTimeout(() => { location.href = url.href; }, 580);
      });
      // Tombol kembali (bfcache): pastikan tirai tidak menutupi halaman
      window.addEventListener('pageshow', (e) => {
        if (!e.persisted) return;
        pt.classList.remove('leave');
        pt.style.cssText = 'animation:none;visibility:hidden;transform:translateY(-101%)';
      });
    }
  }
})();
