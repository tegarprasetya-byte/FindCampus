import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const frontend = new URL('../../frontend/', import.meta.url);
const read = name => readFileSync(new URL(name,frontend),'utf8');
test('both landing routes contain no decorative spark symbols or uses', () => {
  for (const page of ['index.html','landing.html']) {
    const html=read(page);
    assert.doesNotMatch(html, /i-spark|lp-spark/);
    assert.match(html, /<h1(?:\s[^>]*)?>/);
  }
  assert.doesNotMatch(read('css/landing.css'), /\.lp-spark\b/);
});
test('edit form renders only for active own lost reports and reads Worker time correctly', async () => {
  const elements=new Map(), calls=[], messages=[];
  const get=id=>{
    if(!elements.has(id)){const active=new Set();elements.set(id,{value:'',innerHTML:'',style:{},listeners:{},classList:{add:x=>active.add(x),remove:x=>active.delete(x),contains:x=>active.has(x),toggle:()=>{}},addEventListener(type,fn){this.listeners[type]=fn;},focus(){}});}
    return elements.get(id);
  };
  const report={id_laporan:55,is_owner:true,jenis:'hilang',status:'dipublikasikan',nama_barang:'Dompet',id_kategori:1,id_lokasi:2,detail_lokasi:'Lantai 1',deskripsi:'Awal',waktu:'2020-01-01T01:00:00.000Z'};
  const context=vm.createContext({console,document:{getElementById:get,addEventListener(){},querySelector(){return null;},querySelectorAll(){return [];}},window:{addEventListener(){}},escapeHtml:x=>String(x??''),formatTanggal:x=>String(x??''),statusBadge:x=>x,toast:(...args)=>messages.push(args),setLoading(){},apiFetch:async(path,opts)=>{calls.push({path,opts});return path.includes('/detail/')?{data:report}:{message:'Sukses',data:[]};}});
  vm.runInContext(read('js/saved.js'),context);
  vm.runInContext(read('js/beranda.js'),context);
  vm.runInContext('cardFoto = () => ""; switchTab = () => {};',context);
  for(const [kind,status,own,allowed] of [['hilang','dipublikasikan',true,true],['hilang','dipublikasikan',false,false],['temuan','dipublikasikan',true,false],['hilang','dikembalikan',true,false],['hilang','diarsipkan',true,false]]){
    context.item={...report,jenis:kind,status};
    context.riwayat=own;
    assert.equal(vm.runInContext('cardHtml(item,{riwayat})',context).includes('Edit Laporan'),allowed);
  }
  await vm.runInContext('openEditLaporan(55)',context);
  assert.equal(get('editNama').value,'Dompet');
  assert.equal(get('editWaktu').value,'2020-01-01T08:00:00');
  assert.equal(get('modalEditLaporan').classList.contains('active'),true);
  get('editNama').value='Dompet baru';
  await get('formEditLaporan').listeners.submit({preventDefault(){}});
  const update=calls.find(x=>x.path==='/laporan/update/55');
  assert.equal(update.opts.method,'PUT');
  assert.equal(JSON.parse(update.opts.body).nama_barang,'Dompet baru');
  assert.equal(JSON.parse(update.opts.body).waktu_kejadian,'2020-01-01T08:00:00+07:00');
  assert.equal(get('modalEditLaporan').classList.contains('active'),false);
});
