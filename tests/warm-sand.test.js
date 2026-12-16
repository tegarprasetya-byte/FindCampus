const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..','frontend',p),'utf8');
test('Warm Sand palette is shared by all eight entrypoints',()=>{
 const css=read('css/style.css'),landing=read('css/landing.css');
 for(const [token,value] of [['bg-ice','EAE3D6'],['surface','FFFCF6'],['primary-navy','343E36'],['accent-yellow','C9A14C'],['text-dark','343E36']])assert.ok(new RegExp('--'+token+':\\s*#'+value,'i').test(css),token);
 for(const [token,value] of [['bg','EAE3D6'],['card','FFFCF6'],['btn','343E36'],['or','C9A14C'],['text','343E36']])assert.ok(new RegExp('--lp-'+token+':\\s*#'+value,'i').test(landing),token);
 for(const page of ['index','landing','masuk','beranda','chat','detail','profil','admin'])assert.match(read(page+'.html'),/css\/style.css\?v=warm-sand-1/);
 assert.match(css,/:root\[data-theme="dark"\]/);
 assert.match(css,/--badge-hilang-bg: #FCE7F3/);
 assert.match(css,/--badge-temuan-bg: #DCFCE7/);
});
