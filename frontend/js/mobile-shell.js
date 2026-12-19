/* Persistent mobile app shell: retain live frames for main navigation tabs.
   All feature code continues to run in its own original, same-origin page. */
(function(){
 'use strict';
 const stage=document.getElementById('fcMobileStage');
 const loading=document.getElementById('fcMobileLoading');
 const tutorialHelp=document.getElementById('fcMobileTutorialHelp');
 if(!stage)return;
 const allowed=new Set(['beranda.html','dashboard.html','chat.html','detail.html',
    'profil.html','tersimpan.html','cari-foto.html','scan-qr.html']);
 if(!matchMedia('(max-width:860px)').matches){
   const dest=new URLSearchParams(location.search).get('route')||'beranda.html';
   location.replace(new URL(dest,location.href).href);
   return;
 }
 if(!localStorage.getItem('token')){location.replace('masuk.html');return;}
 const cache=new Map();
 let currentFrame=null;
 let desiredRoute='';
 let pendingFrame=null;
 let seq=0;
 let guideCreateActive=false;
 let shellGuideTarget=null;
 let shellGuideSpotlight=null;
 function clearShellGuideTarget(){
   shellGuideTarget?.classList.remove('fc-shell-guide-target');
   shellGuideTarget=null;
   shellGuideSpotlight?.remove();shellGuideSpotlight=null;
   document.body.classList.remove('fc-shell-guide-active');
 }
 function setShellGuideTarget(selector){
   clearShellGuideTarget();
   if(!selector)return;
   shellGuideTarget=document.querySelector(selector);
   if(!shellGuideTarget)return;
   shellGuideTarget.classList.add('fc-shell-guide-target');
   const r=shellGuideTarget.getBoundingClientRect();
   shellGuideSpotlight=document.createElement('div');
   shellGuideSpotlight.className='fc-shell-guide-spotlight';
   Object.assign(shellGuideSpotlight.style,{left:(r.left-7)+'px',top:(r.top-7)+'px',width:(r.width+14)+'px',height:(r.height+14)+'px'});
   document.body.appendChild(shellGuideSpotlight);
   document.body.classList.add('fc-shell-guide-active');
 }

 function normalize(input){
   let u;
   try{u=new URL(input,location.href);}catch{return null;}
   if(u.origin!==location.origin)return null;
   let page=u.pathname.replace(/\/+$/,'').split('/').pop();
   if(!page.endsWith('.html'))page+='.html';
   if(!allowed.has(page))return null;
   return page+u.search+u.hash;
 }
 function tabFor(route){
   const url=new URL(route,location.href);
   const page=url.pathname.split('/').pop(),query=url.searchParams;
   if(page==='dashboard.html')return 'dashboard';
   if(page==='chat.html')return 'chat';
   if(page==='beranda.html')return query.get('buat')==='1'?'create':query.get('tab')==='riwayat'?'riwayat':'beranda';
   if(page==='detail.html'){
     const from=query.get('from');
     return from==='riwayat'?'riwayat':from==='saved'||from==='visual'||from==='pickup'?'menu':'beranda';
   }
   return 'menu';
 }
 function cacheKey(route){
   const page=route.split(/[?#]/,1)[0];
   return ['dashboard.html','beranda.html','chat.html'].includes(page)?page:'other';
 }
 function shellUrl(route){
   const url=new URL('mobile.html',location.href);
   url.searchParams.set('route',route);
   return url.pathname+url.search;
 }
 function announce(route,replace){
   history[replace?'replaceState':'pushState']({fcMobileRoute:route},'',shellUrl(route));
   document.title='FindCampus';
   document.body.dataset.fcMobileTab=tabFor(route);
   if(typeof setMobileNavActive==='function')setMobileNavActive(tabFor(route));
 }
 if(tutorialHelp)tutorialHelp.onclick=()=>{const fn=currentFrame?.contentWindow?.fcOpenTutorial;if(typeof fn==='function')fn(0)};
 window.addEventListener('message',event=>{
   if(event.origin!==location.origin||event.source!==currentFrame?.contentWindow)return;
   if(event.data?.type==='findcampus:guide:target'){
     if(event.data.target==='create'){
       clearShellGuideTarget();
       guideCreateActive=!!event.data.active;
       document.body.classList.toggle('fc-guide-create-active',guideCreateActive);
     }else if(event.data.target==='shell'&&event.data.active){
       guideCreateActive=false;document.body.classList.remove('fc-guide-create-active');
       setShellGuideTarget(event.data.selector);
     }else if(event.data.target==='clear'){
       guideCreateActive=false;document.body.classList.remove('fc-guide-create-active');clearShellGuideTarget();
     }
   }else if(event.data?.type==='findcampus:guide:state'){
     if(tutorialHelp)tutorialHelp.hidden=!!event.data.open;
     if(!event.data.open){guideCreateActive=false;document.body.classList.remove('fc-guide-create-active');clearShellGuideTarget()}
   }
 });
 document.addEventListener('click',e=>{
   if(!guideCreateActive||!currentFrame?.contentWindow)return;
   const create=e.target.closest?.('[data-mobile-tab="create"]');
   e.preventDefault();e.stopImmediatePropagation();
   currentFrame.contentWindow.postMessage({type:create?'findcampus:guide:create-click':'findcampus:guide:wrong-click'},location.origin);
 },true);
 function show(frame){
   if(tutorialHelp){tutorialHelp.disabled=false;tutorialHelp.hidden=!!frame.contentDocument?.getElementById('fcGuide')?.classList.contains('is-open');}
   if(currentFrame&&currentFrame!==frame){
     guideCreateActive=false;document.body.classList.remove('fc-guide-create-active');
     currentFrame.classList.remove('is-active');
     currentFrame.contentWindow?.postMessage({type:'findcampus:frame:visible',visible:false},location.origin);
   }
   currentFrame=frame;
   document.body.dataset.fcMobileTab=tabFor(desiredRoute||frame.dataset.route||'beranda.html');
   frame.classList.add('is-active');
   frame.contentWindow?.postMessage({type:'findcampus:frame:visible',visible:true},location.origin);
   frame.setAttribute('aria-hidden','false');
   for(const other of stage.querySelectorAll('iframe')){
     if(other!==frame){other.classList.remove('is-active');other.setAttribute('aria-hidden','true');}
   }
   loading.hidden=true;
   // Cached frames may become visible after an async load: reassert the real tab.
   if(typeof setMobileNavActive==='function')setMobileNavActive(tabFor(desiredRoute||frame.dataset.route||'beranda.html'));
   try{document.title=frame.contentDocument?.title||'FindCampus';}catch{}
 }
 function updateBeranda(frame,route){
   const cw=frame.contentWindow;
   if(!cw||typeof cw.switchTab!=='function')return false;
   const u=new URL(route,location.href);
   const next=u.searchParams.get('tab')==='riwayat'?'riwayat':'beranda';
   cw.history.replaceState(null,'',route);
   if(cw.currentTab!==next)cw.switchTab(next);
   if(u.searchParams.get('buat')==='1'&&typeof cw.openModalLaporan==='function')
     cw.openModalLaporan();
   frame.dataset.route=route;
   return true;
 }
 function dispose(frame){
   if(!frame)return;
   frame.remove();
   for(const [key,value] of cache)if(value===frame)cache.delete(key);
 }
 function frameLoaded(frame){
   let route;
   let locationHref='';
   try{locationHref=frame.contentWindow.location.href;route=normalize(locationHref);}catch{route=null;}
   if(locationHref==='about:blank')return; // Initial iframe document is not a page redirect.
   if(!route){
     // A login/logout redirect must leave the shell, never trap the sign-in screen inside a frame.
     try{location.replace(frame.contentWindow.location.href);}catch{location.replace('masuk.html');}
     return;
   }
   frame.dataset.loaded='1';
   frame.dataset.route=route;
   frame.setAttribute('title','FindCampus - '+route.split(/[?#]/)[0].replace('.html',''));
   if(pendingFrame===frame){
     pendingFrame=null;
     desiredRoute=route;
     if(route!==new URLSearchParams(location.search).get('route'))announce(route,true);
     const key=cacheKey(route);
     const old=cache.get(key);
     if(old&&old!==frame)dispose(old);
     cache.set(key,frame);
     show(frame);
   }else if(frame===currentFrame&&desiredRoute!==route){
     desiredRoute=route;
     const key=cacheKey(route);
     for(const [k,v] of cache)if(v===frame&&k!==key)cache.delete(k);
     const old=cache.get(key);
     if(old&&old!==frame)dispose(old);
     cache.set(key,frame);
     announce(route,false);
     show(frame);
   }
 }
 function newFrame(route){
   const frame=document.createElement('iframe');
   frame.className='fc-mobile-frame';
   frame.setAttribute('title','Konten FindCampus');
   frame.setAttribute('aria-hidden','true');
   frame.setAttribute('allow','camera; microphone');
   frame.loading='eager';
   frame.referrerPolicy='same-origin';
   frame.addEventListener('load',()=>frameLoaded(frame));
   frame.src=route;
   stage.appendChild(frame);
   return frame;
 }
 function navigate(input,opts={}){
   const route=normalize(input);
   if(!route){
     // Off-app links still use ordinary browser navigation.
     location.href=new URL(input,location.href).href;
     return;
   }
   const fromPop=!!opts.fromPop;
   if(!fromPop&&route!==desiredRoute)announce(route,!!opts.replace);
   desiredRoute=route;
   if(typeof setMobileNavActive==='function')setMobileNavActive(tabFor(route));
   const key=cacheKey(route);
   const frame=cache.get(key);
   if(frame&&frame.dataset.loaded==='1'){
     if(frame.dataset.route===route){
       ++seq;pendingFrame=null;show(frame);return;
     }
     if(key==='beranda.html'&&updateBeranda(frame,route)){
       ++seq;pendingFrame=null;show(frame);return;
     }
     if(key!=='other'){
       ++seq;pendingFrame=frame;loading.hidden=false;
       try{frame.contentWindow.location.replace(route);}catch{frame.src=route;}
       return;
     }
   }
   ++seq;
   const created=newFrame(route);
   pendingFrame=created;
   // Keep the existing content visible until the incoming frame is ready.
   if(!currentFrame)loading.hidden=false;
 }
 window.fcMobileNavigate=(input)=>navigate(input);
 document.addEventListener('click',e=>{
   if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
   const a=e.target.closest('a[href]');
   if(!a||a.target&&a.target!=='_self'||a.hasAttribute('download'))return;
   const target=normalize(a.href);
   if(!target)return;
   e.preventDefault();
   navigate(target);
 },true);
 window.addEventListener('popstate',()=>{
   const route=new URLSearchParams(location.search).get('route')||'beranda.html';
   navigate(route,{fromPop:true});
 });
 window.addEventListener('pageshow',()=>{if(desiredRoute)setMobileNavActive(tabFor(desiredRoute));});
 const start=new URLSearchParams(location.search).get('route')||'beranda.html';
 const valid=normalize(start);
 if(!valid){location.replace('beranda.html');return;}
 navigate(valid,{replace:true});
 requireLogin().then(user=>{
   if(user.tipe==='admin'){location.replace('admin.html');return;}
   mountBell(document.getElementById('bellMount'));
   mountUserMenu();
 }).catch(()=>location.replace('masuk.html'));
})();
