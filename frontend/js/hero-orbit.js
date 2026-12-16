/* Kontrol animasi busur depan: jeda manual, reduced motion dan tab tidak aktif. */
(function () {
  const stage = document.querySelector('.fc-hero-stage');
  if (!stage) return;
  const button = stage.querySelector('.fc-motion-toggle');
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused = false;
  let visible = true;
  function sync() {
    stage.classList.toggle('fc-moving', !media.matches);
    stage.classList.toggle('fc-paused', paused || document.hidden || !visible);
    button.hidden = media.matches;
    button.setAttribute('aria-pressed', String(paused));
    button.textContent = paused ? 'Putar animasi' : 'Jeda animasi';
  }
  button.addEventListener('click', () => { paused = !paused; sync(); });
  document.addEventListener('visibilitychange', sync);
  if (media.addEventListener) media.addEventListener('change', sync);
  else if (media.addListener) media.addListener(sync);
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => { visible = entries.some(entry => entry.isIntersecting); sync(); });
    observer.observe(stage);
  }
  sync();
})();
