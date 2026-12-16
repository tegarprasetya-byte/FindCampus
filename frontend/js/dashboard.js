const dashEl=id=>document.getElementById(id);
async function loadDashboard(){
 const status=dashEl('dashStatus');status.hidden=false;status.textContent='Memuat dashboard...';
 try{
  const {data:d}=await apiFetch('/dashboard/saya');
  dashEl('dashStats').innerHTML=[['Laporan aktif',d.aktif],['Potensi cocok',d.potensi_cocok],['Klaim aktif diajukan',d.klaim],['Laporan selesai',d.selesai]].map(([label,n])=>'<article class="dash-stat">'+escapeHtml(label)+'<strong>'+Number(n)+'</strong></article>').join('');
  dashEl('dashMatches').innerHTML=d.matches.length?d.matches.map(({laporan_saya:m,kandidat:k})=>'<a class="dash-match" href="detail.html?id='+Number(k.id_laporan)+'">'+jenisBadge(k.jenis)+'<strong>'+escapeHtml(k.nama_barang)+'</strong><p>Untuk laporan: '+escapeHtml(m.nama_barang)+'</p><p>'+escapeHtml(k.nama_lokasi||'-')+' · '+escapeHtml(formatTanggal(k.waktu_kejadian))+'</p><span class="dash-score">Skor kecocokan '+Number(k.skor)+' / 120</span></a>').join(''):'<p class="dash-empty">Belum ada kecocokan kuat. Sistem akan memberi notifikasi saat laporan baru cocok.</p>';
  dashEl('dashReports').innerHTML=d.laporan.length?d.laporan.map(r=>'<a class="dash-report" href="detail.html?id='+Number(r.id_laporan)+'"><div><strong>'+escapeHtml(r.nama_barang)+'</strong><small>'+escapeHtml(formatTanggal(r.waktu_kejadian))+'</small></div>'+statusBadge(r.status)+'</a>').join(''):'<p class="dash-empty">Belum ada laporan. Buat laporan pertama Anda.</p>';
  dashEl('dashContent').hidden=false;status.hidden=true;
 }catch(e){status.textContent='Dashboard belum dapat dimuat. Silakan muat ulang halaman.';}
}
(async()=>{try{await requireLogin();mountBell(dashEl('bellMount'));mountUserMenu();dashEl('dashGreeting').textContent='Halo, '+(currentUser.nama||'Pengguna')+'!';dashEl('dashRefresh').onclick=loadDashboard;await loadDashboard();}catch(e){dashEl('dashStatus').textContent='Silakan masuk kembali.';}})();