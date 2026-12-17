const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = p => fs.readFileSync(path.join(__dirname,'..','frontend',p),'utf8');
const script = read('js/tools.js');
const isolated = script.slice(script.indexOf('function savedCards('),script.indexOf('let savedPageNumber=1;'));
function render(items) {
  const context = {
    escapeHtml: v => String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
    formatTanggal: () => '17 Des 2026, 10.30',
    saveButton: (id,opts) => '<button data-id="' + id + '" data-compact="' + opts.compact + '"></button>',
    STATUS_INFO: { dipublikasikan: { label: 'Dipublikasikan' } }
  };
  vm.runInNewContext(isolated+';this.savedCards=savedCards',context);
  return context.savedCards(items);
}
test('saved cards use a compact dedicated grid, retain controls and real data',()=>{
  assert.match(script,/r\.data\.length\?savedCards\(r\.data\)/);
  const card = render([{id_laporan:7,jenis:'hilang',status:'dipublikasikan',nama_barang:'Kunci <motor>',
    nama_lokasi:'FMIPA',detail_lokasi:'Lantai 1',waktu_kejadian:'2026-12-17T03:30:00Z',foto_utama:'photo.jpg'}]);
  assert.match(card,/fc-saved-grid/);
  assert.match(card,/fc-saved-card/);
  assert.match(card,/Kunci &lt;motor&gt;/);
  assert.match(card,/FMIPA, Lantai 1/);
  assert.match(card,/17 Des 2026, 10.30/);
  assert.match(card,/\/uploads\/photo\.jpg/);
  assert.match(card,/Lihat Detail/);
  assert.match(card,/data-compact="true"/);
});
test('missing and broken saved photos display a contained placeholder',()=>{
  const missing = render([{id_laporan:2,jenis:'temuan',nama_barang:'Dompet',nama_lokasi:'Unila'}]);
  assert.match(missing,/Foto tidak tersedia/);
  assert.doesNotMatch(missing,/<img/);
  const invalid = render([{id_laporan:3,jenis:'hilang',nama_barang:'Botol',foto_utama:'https:\/\/example.com\/x?y=1&z=2'}]);
  assert.match(invalid,/onerror="this.style.display='none'"/);
  assert.match(invalid,/y=1&amp;z=2/);
});
test('saved only stylesheet uses capped card widths; visual AI uses unchanged cards()',()=>{
  const css=read('css/saved-cards.css');
  const html=read('tersimpan.html');
  assert.match(css,/data-feature="saved"/);
  assert.match(css,/grid-template-columns:\s*repeat\(auto-fill,\s*minmax\(min\(100%,\s*215px\),\s*255px\)\)/);
  assert.match(css,/align-items:\s*start/);
  assert.match(css,/aspect-ratio:\s*1\.43\s*\/\s*1/);
  assert.match(css,/@media \(max-width: 660px\)/);
  assert.match(html,/css\/saved-cards\.css\?v=1/);
  assert.match(html,/js\/saved\.js\?v=3/);
  assert.match(html,/js\/tools\.js\?v=6/);
  assert.match(script,/result\.data\.length \? cards\(result\.data\)/);
});
