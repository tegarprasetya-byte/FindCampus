const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=fs.readFileSync(path.join(__dirname,'../frontend/js/tutorial.js'),'utf8')
  .replace('window.fcOpenTutorial=open;', 'window.__guideSteps=currentGuideSteps;window.fcOpenTutorial=open;');

function firstStep(pathname,search=''){
  const context={window:{},document:{addEventListener(){}},location:{pathname,search},URLSearchParams};
  vm.runInNewContext(source,context);
  return context.window.__guideSteps()[0].title;
}

test('the help button selects the current feature on extensionless Cloudflare Pages routes',()=>{
  for(const [route,title] of [
    ['/dashboard','Dasbor FindCampus'],['/chat','Chat FindCampus'],
    ['/tersimpan','Barang Tersimpan'],['/cari-foto','Cari dengan Foto'],
    ['/scan-qr','Jadwal Serah Terima'],['/profil','Profil Saya'],
    ['/detail','Detail Barang']
  ]){
    assert.equal(firstStep(route),title,route);
    assert.equal(firstStep(route+'.html'),title,route+'.html');
  }
  assert.equal(firstStep('/beranda','?tab=riwayat'),'Laporan Saya');
  assert.equal(firstStep('/beranda'),'Hai, aku Findy-chan!');
});
