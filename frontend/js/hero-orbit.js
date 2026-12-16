/* Posisi kartu dihitung sepanjang busur depan, tanpa perpindahan keyframe mendadak. */
(function () {
  'use strict';
  const duration = 24000;
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const smooth = n => { const t = clamp(n, 0, 1); return t*t*(3-2*t); };
  // All panels are segments of ONE projected cylinder, not individually rotated rectangles.
  // The camera sees the front half only. The upper and lower edges use the same projection.
  const limit = 1.28;
  function project(angle, travel, arc) {
    return {x:travel*Math.sin(angle),y:-(arc+18)*Math.cos(angle)+18};
  }
  function orbitFrame(phase, travel, arc) {
    phase = ((phase % 1) + 1) % 1;
    if (phase >= .78) return {visible:false, opacity:0, x:0,y:0,angle:0,depth:0};
    const p=phase/.78, angle=(p-.5)*2*limit;
    const q=project(angle,travel,arc);
    const opacity=smooth(p/.18)*smooth((1-p)/.18);
    return {visible:opacity>.001,opacity,x:q.x,y:q.y,angle,depth:Math.cos(angle)};
  }
  // Sample the continuous cylinder at both edges of each panel. SVG coordinates
  // are normalized to the panel's actual projected width; no extra rotation or skew.
  function ribbonGeometry(angle,travel,arc,nominalWidth,panelHeight,contentHeight) {
    const half=Math.min(.40,nominalWidth/(2*travel));
    const a=Math.max(-Math.PI/2,angle-half), b=Math.min(Math.PI/2,angle+half);
    const left=project(a,travel,arc), right=project(b,travel,arc);
    const mid=project(angle,travel,arc);
    const width=Math.max(1,right.x-left.x);
    const dx=(left.x+right.x)/2-mid.x;
    const scaleX=width/nominalWidth;
    const samples=[];
    for(let i=0;i<=16;i++){
      const p=project(a+(b-a)*i/16,travel,arc);
      samples.push({x:(p.x-left.x)/width*nominalWidth,y:panelHeight/2+p.y-mid.y});
    }
    const n=v=>Number(v.toFixed(2));
    const pt=(p,y)=>n(p.x)+' '+n(p.y+y);
    const halfH=contentHeight/2;
    const top=samples.map(p=>pt(p,-halfH));
    const bottom=[...samples].reverse().map(p=>pt(p,halfH));
    // Corners rounded along the same projected surface using short quadratic joins.
    const first=samples[0],last=samples[samples.length-1];
    const r=Math.min(7,nominalWidth*.035);
    const topInner=samples.slice(1,-1).map(p=>pt(p,-halfH));
    const botInner=samples.slice(1,-1).reverse().map(p=>pt(p,halfH));
    const d='M '+n(first.x+r)+' '+n(first.y-halfH)
      +' L '+topInner.join(' L ')
      +' L '+n(last.x-r)+' '+n(last.y-halfH)
      +' Q '+top[top.length-1]+' '+n(last.x)+' '+n(last.y-halfH+r)
      +' L '+n(last.x)+' '+n(last.y+halfH-r)
      +' Q '+bottom[0]+' '+n(last.x-r)+' '+n(last.y+halfH)
      +' L '+botInner.join(' L ')
      +' L '+n(first.x+r)+' '+n(first.y+halfH)
      +' Q '+bottom[bottom.length-1]+' '+n(first.x)+' '+n(first.y+halfH-r)
      +' L '+n(first.x)+' '+n(first.y-halfH+r)
      +' Q '+top[0]+' '+n(first.x+r)+' '+n(first.y-halfH)+' Z';
    return {d,dx,scaleX,width,angle,centerY:mid.y,
      // Text remains readable and moves with the local surface instead of independently tilting.
      thumbY:project(angle-half*.46,travel,arc).y-mid.y,
      copyY:project(angle+half*.25,travel,arc).y-mid.y};
  }
  if(typeof module==='object'&&module.exports){module.exports={orbitFrame,ribbonGeometry,project};return;}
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
  let travel=300,arc=45,nominalWidth=208,panelHeight=140,contentHeight=78;
  function measure(){
    const w=track.clientWidth,h=track.clientHeight;
    nominalWidth=cards[0].offsetWidth||208;
    panelHeight=cards[0].offsetHeight||140;
    contentHeight=w<420?62:78;
    travel=Math.max(75,Math.min(345,w*.43));
    arc=w<420?22:w<680?34:48;
    if(guidePath){
      const pts=[];
      for(let i=0;i<=48;i++){
        const q=project(-limit+2*limit*i/48,travel,arc);
        pts.push((w/2+q.x).toFixed(2)+' '+(h*.48+q.y).toFixed(2));
      }
      guide.setAttribute('viewBox','0 0 '+w+' '+h);
      guidePath.setAttribute('d','M '+pts.join(' L '));
    }
    surfaces.forEach(s=>{if(s)s.ownerSVGElement.setAttribute('viewBox','0 0 '+nominalWidth+' '+panelHeight);});
  }
  function renderCard(card,i,f){
    card.dataset.off=String(!f.visible);
    card.style.opacity=f.visible?f.opacity.toFixed(4):'0';
    card.style.visibility=f.visible?'visible':'hidden';
    if(!f.visible)return;
    const g=ribbonGeometry(f.angle,travel,arc,nominalWidth,panelHeight,contentHeight);
    if(surfaces[i])surfaces[i].setAttribute('d',g.d);
    card.style.zIndex=String(10+Math.round(f.depth*100));
    card.style.setProperty('--fc-thumb-y',g.thumbY.toFixed(2)+'px');
    card.style.setProperty('--fc-copy-y',g.copyY.toFixed(2)+'px');
    card.style.transform='translate(-50%,-50%) translate('+ (f.x+g.dx).toFixed(2)+'px,'+f.y.toFixed(2)+'px) scaleX('+g.scaleX.toFixed(4)+')';
  }
  function paint(){
    cards.forEach((card,i)=>renderCard(card,i,orbitFrame(elapsed/duration+i/cards.length+.13,travel,arc)));
  }
  function staticPaint(){
    [-.72,0,.72,null].forEach((angle,i)=>{
      if(angle===null){renderCard(cards[i],i,{visible:false,opacity:0});return;}
      const q=project(angle,travel,arc);
      renderCard(cards[i],i,{visible:true,opacity:1,angle,x:q.x,y:q.y,depth:Math.cos(angle)});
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
      measure(); staticPaint();
      return;
    }
    measure(); paint();
    if (!paused && !document.hidden && visible) request=requestAnimationFrame(tick);
  }
  button.addEventListener('click',()=>{paused=!paused;sync();});
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('resize',()=>{measure();if(media.matches)staticPaint();else paint();},{passive:true});
  if(media.addEventListener)media.addEventListener('change',sync);else if(media.addListener)media.addListener(sync);
  if ('IntersectionObserver' in window) {
    const observer=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);sync();});
    observer.observe(stage);
  }
  sync();
})();
