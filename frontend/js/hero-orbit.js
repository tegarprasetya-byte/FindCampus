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
  const canvas=document.createElement('canvas');
  canvas.className='fc-cylinder-canvas';
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  if(!ctx||!cards.length)return;
  track.appendChild(canvas);
  const media=window.matchMedia('(prefers-reduced-motion: reduce)');
  let hovered=false,focused=false,visible=true,request=0,last=null,elapsed=0;
  let w=0,h=0,dpr=1,travel=300,arc=65,scaleFactor=1,rowGap=104;
  let textures=[];
  const atlas=new Image();
  atlas.onload=()=>sync();
  atlas.onerror=()=>{stop();track.classList.remove('fc-cylinder-ready');};
  atlas.src=track.dataset.photoSrc;
  const sizes={wide:[222,78],compact:[155,65],portrait:[130,115],photo:[188,106],medium:[185,82]};
  function photo(g,index,x,y,width,height,r){
    if(!atlas.complete||!atlas.naturalWidth)return;
    const cellW=atlas.naturalWidth/4,cellH=atlas.naturalHeight/2;
    const fit=Math.max(width/cellW,height/cellH),sw=width/fit,sh=height/fit;
    const sx=(index%4)*cellW+(cellW-sw)/2,sy=Math.floor(index/4)*cellH+(cellH-sh)/2;
    g.save();rounded(g,x,y,width,height,r);g.clip();
    g.drawImage(atlas,sx,sy,sw,sh,x,y,width,height);g.restore();
  }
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
      const variant=card.dataset.variant;
      const [bw,bh]=sizes[variant]||sizes.medium;
      const panelW=Math.round(bw*scaleFactor),panelH=Math.round(bh*scaleFactor);
      const c=document.createElement('canvas');c.width=panelW*scale;c.height=panelH*scale;
      const g=c.getContext('2d');g.scale(scale,scale);
      rounded(g,1,1,panelW-2,panelH-2,10*scaleFactor);
      g.fillStyle=paper;g.fill();g.strokeStyle=line;g.lineWidth=1;g.stroke();
      const pad=Math.max(5,Math.round(9*scaleFactor)),index=Number(card.dataset.photo);
      const status=card.querySelector('.fc-report-status'),lost=status.classList.contains('lost');
      const title=card.querySelector('b').textContent,loc=card.querySelector('small').textContent;
      const font=(n,bold=false)=>(bold?'600 ':'')+Math.max(8,Math.round(n*scaleFactor))+'px Poppins, Arial, sans-serif';
      g.textBaseline='middle';
      const text=(str,x,y,max,n,bold=false,fill=ink)=>{g.fillStyle=fill;g.font=font(n,bold);g.fillText(str,x,y,Math.max(1,max));};
      const badge=(x,y,max)=>{g.font=font(9,true);const bh=Math.max(12,15*scaleFactor),bw=Math.min(max,g.measureText(status.textContent).width+10);rounded(g,x,y,bw,bh,bh/2);g.fillStyle=lost?'#ffe5df':'#dcf5e6';g.fill();text(status.textContent,x+5,y+bh/2,bw-8,9,true,lost?'#a13124':'#19643f');};
      if(variant==='photo'){
        photo(g,index,2,2,panelW-4,panelH-4,10*scaleFactor);
        const grad=g.createLinearGradient(0,panelH*.43,0,panelH);grad.addColorStop(0,'rgba(10,25,30,0)');grad.addColorStop(1,'rgba(10,25,30,.82)');
        g.save();rounded(g,2,2,panelW-4,panelH-4,10*scaleFactor);g.clip();g.fillStyle=grad;g.fillRect(2,panelH*.43,panelW-4,panelH*.57);g.restore();
        text(title,pad,panelH*.79,panelW-2*pad,12,true,'#fff');
        text(loc,pad,panelH*.91,panelW-2*pad,9,false,'#fff');
      }else if(variant==='portrait'){
        const ph=panelH*.61;
        photo(g,index,pad,pad,panelW-2*pad,ph-pad,7*scaleFactor);
        text(title,pad,panelH*.73,panelW-2*pad,11,true);
        badge(pad,panelH*.82,panelW-2*pad);
      }else{
        const thumb=Math.min(panelH-2*pad,variant==='wide'?56*scaleFactor:45*scaleFactor);
        photo(g,index,pad,(panelH-thumb)/2,thumb,thumb,7*scaleFactor);
        const x=pad+thumb+6,max=panelW-x-pad;
        text(title,x,panelH*.26,max,12,true);
        text(loc,x,panelH*.47,max,10,false,muted);
        badge(x,panelH*.65,max);
      }
      return {canvas:c,width:panelW,height:panelH};
    });
  }
  function measure(){
    w=track.clientWidth;h=track.clientHeight;if(!w||!h)return;
    dpr=Math.min(2,window.devicePixelRatio||1);
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    canvas.style.width=w+'px';canvas.style.height=h+'px';
    ctx.setTransform(dpr,0,0,dpr,0,0);
    scaleFactor=w<400?.62:w<650?.80:1;
    travel=Math.min(350,w*.45);arc=w<400?32:w<650?48:60;rowGap=w<400?75:w<650?96:116;
    makeTextures();
  }
  function renderPanel(index,angle,opacity,row){
    const item=textures[index];if(!item||opacity<=.001)return;
    const tex=item.canvas,panelH=item.height;
    const half=Math.min(.43,item.width/(2*travel)),count=48;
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
      const row=i%2===0?-rowGap/2:rowGap/2;
      if(still){
        const angle=[-.92,-.63,.02,.34,.91,1.18,null,null][i];
        return {index:i,angle,opacity:1,visible:angle!==null,depth:Math.cos(angle||0),row};
      }
      const f=orbitFrame(elapsed/duration+i/8+.12,travel,arc);
      return {...f,index:i,row};
    }).filter(f=>f.visible).sort((a,b)=>a.depth-b.depth);
    frames.forEach(f=>renderPanel(f.index,f.angle,f.opacity,f.row));
  }
  function tick(now){
    if(last!==null)elapsed=(elapsed+Math.min(64,now-last))%duration;
    last=now;paint();request=requestAnimationFrame(tick);
  }
  function stop(){if(request)cancelAnimationFrame(request);request=0;last=null;}
  function sync(){
    stop();measure();paint(media.matches);
    if(atlas.complete&&atlas.naturalWidth)track.classList.add('fc-cylinder-ready');
    if(!media.matches&&!hovered&&!focused&&!document.hidden&&visible&&atlas.naturalWidth)request=requestAnimationFrame(tick);
  }
  // No visible pause button; hovering or keyboard focus pauses decorative motion.
  stage.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){hovered=true;sync();}});
  stage.addEventListener('pointerleave',()=>{hovered=false;sync();});
  const hero=stage.closest('.fc-hero');
  hero.addEventListener('focusin',()=>{focused=true;sync();});
  hero.addEventListener('focusout',e=>{if(!hero.contains(e.relatedTarget)){focused=false;sync();}});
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
