/* Posisi kartu dihitung sepanjang busur depan, tanpa perpindahan keyframe mendadak. */
(function () {
  'use strict';
  const duration = 24000;
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const smooth = n => { const t = clamp(n, 0, 1); return t*t*(3-2*t); };
  function orbitFrame(phase, travel, arc) {
    phase = ((phase % 1) + 1) % 1;
    // 22% siklus sepenuhnya tersembunyi. Tidak ada kartu di bagian belakang.
    if (phase >= .78) return {visible:false, opacity:0, x:0, y:0, tilt:0, scaleX:1, scaleY:1, depth:0};
    const p = phase / .78;
    const angle = (p - .5) * Math.PI;
    const depth = Math.cos(angle);
    const x = Math.sin(angle) * travel;
    const y = 42 - (42 + arc) * depth;
    const opacity = smooth(p / .16) * smooth((1-p) / .16);
    return {visible:opacity > .001, opacity, x, y, tilt:Math.sin(angle)*20,
      scaleX:.48+.52*depth, scaleY:.8+.2*depth, depth};
  }
  // Export fungsi geometri murni untuk tes Node.js.
  if (typeof module === 'object' && module.exports) { module.exports = {orbitFrame}; return; }
  const stage = document.querySelector('.fc-hero-stage');
  if (!stage) return;
  const track = stage.querySelector('.fc-front-track');
  const cards = [...stage.querySelectorAll('.fc-orbit-card')];
  const button = stage.querySelector('.fc-motion-toggle');
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused = false, visible = true, request = 0, last = null, elapsed = 0;
  let travel = 300, arc = 76;
  function measure() {
    const w = track.clientWidth;
    travel = Math.min(330, w * .42);
    arc = w < 420 ? 36 : w < 680 ? 62 : 76;
  }
  function paint() {
    cards.forEach((card,i) => {
      const f = orbitFrame(elapsed / duration + i/cards.length + .13, travel, arc);
      card.dataset.off = String(!f.visible);
      card.style.opacity = f.visible ? f.opacity.toFixed(4) : '0';
      card.style.visibility = f.visible ? 'visible' : 'hidden';
      card.style.zIndex = String(10+Math.round(f.depth*100));
      if (f.visible) card.style.transform = 'translate(-50%,-50%) translate('+f.x.toFixed(2)+'px,'+f.y.toFixed(2)+'px) rotate('+f.tilt.toFixed(2)+'deg) scale('+f.scaleX.toFixed(4)+','+f.scaleY.toFixed(4)+')';
    });
  }
  function tick(now) {
    if (last !== null) elapsed = (elapsed + Math.min(64,now-last)) % duration;
    last = now; paint(); request = requestAnimationFrame(tick);
  }
  function stop() { if(request) cancelAnimationFrame(request); request=0; last=null; }
  function sync() {
    stop();
    stage.classList.toggle('fc-moving', !media.matches);
    button.hidden = media.matches;
    button.setAttribute('aria-pressed', String(paused));
    button.textContent = paused ? 'Putar animasi' : 'Jeda animasi';
    if (media.matches) {
      cards.forEach(card=>{card.removeAttribute('data-off');card.removeAttribute('style');});
      return;
    }
    measure(); paint();
    if (!paused && !document.hidden && visible) request=requestAnimationFrame(tick);
  }
  button.addEventListener('click',()=>{paused=!paused;sync();});
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('resize',()=>{measure();if(!media.matches)paint();},{passive:true});
  if(media.addEventListener)media.addEventListener('change',sync);else if(media.addListener)media.addListener(sync);
  if ('IntersectionObserver' in window) {
    const observer=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);sync();});
    observer.observe(stage);
  }
  sync();
})();
