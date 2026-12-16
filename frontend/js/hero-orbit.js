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
  // Bidang kartu melengkung, dengan tepi kiri/kanan berubah mengikuti sudut orbit.
  // Kurva atas dan bawah mempunyai kelengkungan yang sama agar menyerupai pita.
  function ribbonPath(bend, skew) {
    bend = clamp(bend, 8, 24);
    skew = clamp(skew, -9, 9);
    const left = 12+bend+skew, right = 12+bend-skew;
    const control = 24-(left+right)/2;
    const h = 70, r = 9;
    const n = v => Number(v.toFixed(2));
    return 'M 2 '+n(left+r)+' Q 2 '+n(left)+' 12 '+n(left)
      +' Q 104 '+n(control)+' 196 '+n(right)
      +' Q 206 '+n(right)+' 206 '+n(right+r)
      +' L 206 '+n(right+h-r)+' Q 206 '+n(right+h)+' 196 '+n(right+h)
      +' Q 104 '+n(control+h)+' 12 '+n(left+h)
      +' Q 2 '+n(left+h)+' 2 '+n(left+h-r)+' Z';
  }
  // Export fungsi geometri murni untuk tes Node.js.
  if (typeof module === 'object' && module.exports) { module.exports = {orbitFrame,ribbonPath}; return; }
  const stage = document.querySelector('.fc-hero-stage');
  if (!stage) return;
  const track = stage.querySelector('.fc-front-track');
  const cards = [...stage.querySelectorAll('.fc-orbit-card')];
  const surfaces = cards.map(card=>card.querySelector('.fc-ribbon-surface path'));
  const guide = track.querySelector('.fc-front-curve');
  const guidePath = guide && guide.querySelector('path');
  const button = stage.querySelector('.fc-motion-toggle');
  // Gunakan aset HD jika tersedia; gambar lama tetap tampil bila aset belum diunggah.
  const portrait=stage.querySelector('.fc-student');
  if (portrait && portrait.dataset.hdSrc) {
    const hd=new Image();
    hd.onload=()=>{portrait.width=hd.naturalWidth;portrait.height=hd.naturalHeight;portrait.src=hd.src;};
    hd.src=portrait.dataset.hdSrc;
  }
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused = false, visible = true, request = 0, last = null, elapsed = 0;
  let travel = 300, arc = 76;
  function measure() {
    const w = track.clientWidth;
    travel = Math.min(330, w * .42);
    arc = w < 420 ? 42 : w < 680 ? 72 : 88;
    // Garis dekoratif mengikuti persis pusat bidang kartu, hanya separuh depan.
    if(guidePath){
      const h=track.clientHeight;
      const pts=[];
      for(let i=0;i<=32;i++){
        const a=(i/32-.5)*Math.PI;
        pts.push((w/2+Math.sin(a)*travel).toFixed(2)+' '+(h*.48+42-(42+arc)*Math.cos(a)).toFixed(2));
      }
      guide.setAttribute('viewBox','0 0 '+w+' '+h);
      guidePath.setAttribute('d','M '+pts.join(' L '));
    }
  }
  function paint() {
    cards.forEach((card,i) => {
      const f = orbitFrame(elapsed / duration + i/cards.length + .13, travel, arc);
      card.dataset.off = String(!f.visible);
      card.style.opacity = f.visible ? f.opacity.toFixed(4) : '0';
      card.style.visibility = f.visible ? 'visible' : 'hidden';
      card.style.zIndex = String(10+Math.round(f.depth*100));
      if (f.visible) {
        const side = travel ? f.x/travel : 0;
        // Semakin ke pinggir, permukaan lebih membungkus dan asimetris.
        const bend = 12 + (1-f.depth)*12;
        const skew = -side*8;
        if (surfaces[i]) surfaces[i].setAttribute('d',ribbonPath(bend,skew));
        card.style.setProperty('--fc-thumb-y',(bend*.12+skew*.36).toFixed(2)+'px');
        card.style.setProperty('--fc-copy-y',(-bend*.08-skew*.18).toFixed(2)+'px');
        card.style.transform = 'translate(-50%,-50%) translate('+f.x.toFixed(2)+'px,'+f.y.toFixed(2)+'px) rotate('+f.tilt.toFixed(2)+'deg) scale('+f.scaleX.toFixed(4)+','+f.scaleY.toFixed(4)+')';
      }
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
      cards.forEach((card,i)=>{card.removeAttribute('data-off');card.removeAttribute('style');if(surfaces[i])surfaces[i].setAttribute('d',ribbonPath(16,0));});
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
