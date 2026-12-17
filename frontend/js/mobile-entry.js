/* Open the persistent mobile shell on direct visits to authenticated user pages. */
(function(){
  if(window.self!==window.top){
    document.documentElement.classList.add('fc-in-mobile-frame');
    return;
  }
  if(!window.matchMedia('(max-width:860px)').matches)return;
  if(!localStorage.getItem('token'))return;
  const route=location.pathname.replace(/^.*\//,'')+location.search+location.hash;
  const shell=new URL('mobile.html',location.href);
  shell.searchParams.set('route',route);
  location.replace(shell.href);
})();