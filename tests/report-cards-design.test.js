const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..','frontend',p),'utf8');
const js=read('js/beranda.js');
const cardPart=js.slice(js.indexOf('function reportCardIcon('),js.indexOf('async function loadLaporan(reset = true)'));
function render(item, history=false) {
  const ctx={
    escapeHtml(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));},
    STATUS_INFO:{dipublikasikan:{label:'Dipublikasikan'},menunggu_verifikasi:{label:'Menunggu Verifikasi'},ditolak:{label:'Ditolak'},proses_klaim:{label:'Proses Klaim'}},
    formatTanggal(v,withTime){return withTime?'10 Des 2026, 10.30':'10 Des 2026';},
    saveButton(id,opts){return '<button class="pc-save-icon" data-save-id="'+id+'" data-compact="'+opts.compact+'"></button>';}
  };
  vm.runInNewContext(cardPart+';this.cardHtml=cardHtml',ctx);
  return ctx.cardHtml(item,{riwayat:history});
}
const base={id_laporan:12,nama_barang:'Kunci Motor',jenis:'hilang',status:'dipublikasikan',nama_lokasi:'FT Unila',detail_lokasi:'Gedung B',waktu_kejadian:'2026-12-10T10:30:00',foto_utama:'keys.jpg'};
test('catalog cards follow supplied design, show actual status, location and timestamp',()=>{
  const c=render(base);
  assert.match(c,/pc-photo/);assert.match(c,/pc-heading/);assert.match(c,/pc-tags/);
  assert.match(c,/Dipublikasikan/);assert.match(c,/FT Unila, Gedung B/);
  assert.match(c,/10 Des 2026, 10\.30/);
  assert.match(c,/Lihat Detail/);assert.match(c,/pc-save-icon/);
  assert.doesNotMatch(c,/Sudah Ditemukan|Batalkan Laporan|pc-icon-action/);
});
test('owner active lost report shows found gold action and pencil, never cancel',()=>{
  const c=render(base,true);
  assert.match(c,/pc-gold-action/);assert.match(c,/Sudah Ditemukan/);
  assert.match(c,/pc-icon-action/);assert.match(c,/openEditLaporan\(12\)/);
  assert.doesNotMatch(c,/Batalkan Laporan|pc-save-icon/);
});
test('pending and rejected reports permit cancel, preserve rejection reason',()=>{
  let c=render({...base,status:'menunggu_verifikasi'},true);
  assert.match(c,/Batalkan Laporan/);assert.doesNotMatch(c,/Sudah Ditemukan|Edit Laporan/);
  c=render({...base,status:'ditolak',alasan_tolak:'Data <kurang lengkap>'},true);
  assert.match(c,/Batalkan Laporan/);assert.match(c,/Data &lt;kurang lengkap&gt;/);
});
test('found report remains read only in own history; fields and image source escaped',()=>{
  const c=render({...base,jenis:'temuan',nama_barang:'Barang <A>',foto_utama:'https://img.example/a?x=1&y=2'},true);
  assert.match(c,/Ditemukan/);assert.match(c,/Barang &lt;A&gt;/);assert.match(c,/x=1&amp;y=2/);
  assert.doesNotMatch(c,/Sudah Ditemukan|Edit Laporan|Batalkan Laporan/);
});
test('catalog HTML links stylesheet with cache bust and bookmark stays accessible',()=>{
  const html=read('beranda.html'),css=read('css/report-cards.css'),saved=read('js/saved.js');
  assert.match(html,/css\/report-cards\.css\?v=1/);
  assert.match(html,/js\/saved\.js\?v=3/);
  assert.match(css,/#containerLaporan \.pc-gold-action/);
  assert.match(css,/#containerLaporan \.pc-save-icon/);
  assert.match(css,/@media \(max-width: 860px\)/);
  assert.match(saved,/aria-pressed/);assert.match(saved,/aria-label/);
});
