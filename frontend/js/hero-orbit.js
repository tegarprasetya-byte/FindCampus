/* FindCampus: texture-mapped front cylinder. Every pixel of each card follows the same curved surface. */
(function () {
  'use strict';
  const duration=22000, limit=1.48, visiblePart=.78;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const smooth=n=>{const t=clamp(n,0,1);return t*t*(3-2*t);};
  function project(angle,travel,arc,row=0){
    const depth=Math.cos(angle);
    // Orthographic front projection with a vertical perspective taper.
    return {x:travel*Math.sin(angle),y:-arc*depth+row*(.73+.27*depth),scale:.73+.27*depth,depth};
  }
  function orbitFrame(phase,travel,arc){
    phase=((phase%1)+1)%1;
    if(phase>=visiblePart)return {visible:false,opacity:0,x:0,y:0,angle:0,depth:0};
    const p=phase/visiblePart,angle=(p-.5)*2*limit,q=project(angle,travel,arc);
    const opacity=smooth(p/.17)*smooth((1-p)/.17);
    return {...q,angle,opacity,visible:opacity>.001};
  }
  // A narrow strip is a tangent patch of a single cylinder. Adjacent strips share
  // endpoints; top, bottom, icons and letters therefore bend together.
  function stripGeometry(angle,travel,arc,row,half,u0,u1,height){
    const a=angle+(u0-.5)*2*half,b=angle+(u1-.5)*2*half;
    if(a < -Math.PI/2 || b > Math.PI/2)return null;
    const p=project(a,travel,arc,row),q=project(b,travel,arc,row);
    const x0=p.x,x1=q.x,y0=p.y-height*p.scale/2,y1=q.y-height*q.scale/2;
    return {x0,x1,y0,y1,h0:height*p.scale,h1:height*q.scale};
  }
  if(typeof module==='object'&&module.exports){module.exports={project,orbitFrame,stripGeometry};return;}
  const stage=document.querySelector('.fc-hero-stage');
  if(!stage)return;
  const track=stage.querySelector('.fc-front-track');
  const cards=[...stage.querySelectorAll('.fc-orbit-card')];
  const button=stage.querySelector('.fc-motion-toggle');
  const portrait=stage.querySelector('.fc-student');
  if(portrait&&portrait.dataset.hdSrc){
    const hd=new Image();
    hd.onload=()=>{portrait.width=hd.naturalWidth;portrait.height=hd.naturalHeight;portrait.src=hd.src;};
    hd.src=portrait.dataset.hdSrc;
  }
  const canvas=document.createElement('canvas');
  canvas.className='fc-cylinder-canvas';
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  if(!ctx||cards.length!==4)return;
  track.appendChild(canvas);
  const media=window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused=false,visible=true,request=0,last=null,elapsed=0;
  let w=0,h=0,dpr=1,travel=300,arc=65,panelW=208,panelH=86,rowGap=72;
  let textures=[];
  const icons=cards.map(card=>{
    const svg=card.querySelector('.fc-report-thumb svg');
    const img=new Image();
    if(svg){
      const clone=svg.cloneNode(true);
      clone.setAttribute('xmlns','http://www.w3.org/2000/svg');
      clone.setAttribute('width','64');clone.setAttribute('height','64');
      img.onload=()=>{makeTextures();paint(media.matches);};
      img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(clone));
    }
    return img;
  });
  function rounded(c,x,y,width,height,r){
    r=Math.min(r,width/2,height/2);
    c.beginPath();c.moveTo(x+r,y);c.arcTo(x+width,y,x+width,y+height,r);
    c.arcTo(x+width,y+height,x,y+height,r);c.arcTo(x,y+height,x,y,r);
    c.arcTo(x,y,x+width,y,r);c.closePath();
  }
  function color(name,fallback){return getComputedStyle(stage).getPropertyValue(name).trim()||fallback;}
  function makeTextures(){
    const scale=2;
    const ink=color('--lp-head','#12383f'),muted=color('--lp-muted','#52676c');
    const paper=color('--lp-card','#ffffff'),mint=color('--lp-mint2','#eaf4f2'),line=color('--lp-line','#dce8e8');
    textures=cards.map((card,i)=>{
      const c=document.createElement('canvas');c.width=panelW*scale;c.height=panelH*scale;
      const g=c.getContext('2d');g.scale(scale,scale);
      rounded(g,1,1,panelW-2,panelH-2,12);
      g.fillStyle=paper;g.fill();g.strokeStyle=line;g.lineWidth=1;g.stroke();
      const thumb=panelW<160?32:49,pad=panelW<160?8:12;
      rounded(g,pad,(panelH-thumb)/2,thumb,thumb,9);g.fillStyle=mint;g.fill();
      if(icons[i].complete&&icons[i].naturalWidth)g.drawImage(icons[i],pad+3,(panelH-thumb)/2+3,thumb-6,thumb-6);
      const x=pad+thumb+8,max=panelW-x-6,small=panelW<160;
      const status=card.querySelector('.fc-report-status');
      const lost=status.classList.contains('lost');
      g.textBaseline='middle';g.fillStyle=ink;g.font='600 '+(small?10:13)+'px Poppins, Arial, sans-serif';
      g.fillText(card.querySelector('b').textContent,x,panelH*.29,max);
      g.fillStyle=muted;g.font=(small?8:10)+'px Poppins, Arial, sans-serif';
      g.fillText(card.querySelector('small').textContent,x,panelH*.49,max);
      g.font='600 '+(small?8:9)+'px Poppins, Arial, sans-serif';
      const label=status.textContent,chipW=Math.min(max,g.measureText(label).width+12),chipH=small?13:16;
      rounded(g,x,panelH*.66,chipW,chipH,chipH/2);g.fillStyle=lost?'#ffe5df':'#dcf5e6';g.fill();
      g.fillStyle=lost?'#a13124':'#19643f';g.fillText(label,x+6,panelH*.66+chipH/2,chipW-9);
      return c;
    });
  }
  function measure(){
    w=track.clientWidth;h=track.clientHeight;if(!w||!h)return;
    dpr=Math.min(2,window.devicePixelRatio||1);
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    canvas.style.width=w+'px';canvas.style.height=h+'px';
    ctx.setTransform(dpr,0,0,dpr,0,0);
    panelW=w<400?124:w<650?174:208;panelH=w<400?60:82;
    travel=Math.min(350,w*.45);arc=w<400?32:w<650?48:60;rowGap=w<400?56:77;
    makeTextures();
  }
  function renderPanel(index,angle,opacity,row){
    const tex=textures[index];if(!tex||opacity<=.001)return;
    const half=Math.min(.47,panelW/(2*travel)),count=64;
    ctx.globalAlpha=opacity;
    // Warp the complete card bitmap using a series of adjoining affine strips.
    // Only front-facing slices are drawn. No back surface exists to flash black.
    for(let i=0;i<count;i++){
      const u0=i/count,u1=(i+1)/count;
      const g=stripGeometry(angle,travel,arc,row,half,u0,u1,panelH);
      if(!g)continue;
      const dx=g.x1-g.x0;if(dx<=.001)continue;
      const x=w/2+g.x0,y=h*.48+g.y0;
      const sourceX=u0*tex.width,sourceW=tex.width/count;
      // Subpixel overlap prevents visible hairline gaps between texture strips.
      ctx.save();
      ctx.transform(dx+.35,g.y1-g.y0,0,(g.h0+g.h1)/2,x,y);
      ctx.drawImage(tex,sourceX,0,sourceW,tex.height,0,0,1,1);
      ctx.restore();
    }
    ctx.globalAlpha=1;
  }
  function paint(still=false){
    if(!w||!h)return;
    ctx.clearRect(0,0,w,h);
    const frames=cards.map((_,i)=>{
      if(still){const angle=[-.88,.05,.85,-.43][i];return {index:i,angle,opacity:1,visible:true,depth:Math.cos(angle),row:i%2===0?-rowGap/2:rowGap/2};}
      const f=orbitFrame(elapsed/duration+i/4+.12,travel,arc);
      return {...f,index:i,row:i%2===0?-rowGap/2:rowGap/2};
    }).filter(f=>f.visible).sort((a,b)=>a.depth-b.depth);
    frames.forEach(f=>renderPanel(f.index,f.angle,f.opacity,f.row));
  }
  function tick(now){
    if(last!==null)elapsed=(elapsed+Math.min(64,now-last))%duration;
    last=now;paint();request=requestAnimationFrame(tick);
  }
  function stop(){if(request)cancelAnimationFrame(request);request=0;last=null;}
  function sync(){
    stop();button.hidden=media.matches;button.setAttribute('aria-pressed',String(paused));
    button.textContent=paused?'Putar animasi':'Jeda animasi';
    measure();paint(media.matches);
    track.classList.add('fc-cylinder-ready');
    if(!media.matches&&!paused&&!document.hidden&&visible)request=requestAnimationFrame(tick);
  }
  button.addEventListener('click',()=>{paused=!paused;sync();});
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('resize',sync,{passive:true});
  if(media.addEventListener)media.addEventListener('change',sync);else if(media.addListener)media.addListener(sync);
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);sync();});
    observer.observe(stage);
  }
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{makeTextures();paint(media.matches);});
  sync();
})();
