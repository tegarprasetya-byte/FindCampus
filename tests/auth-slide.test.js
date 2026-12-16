const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..','frontend',p),'utf8');
test('auth slide preserves every authentication form and identifier',()=>{
 const h=read('masuk.html'),s=read('js/auth.js');
 for(const id of ['formLogin','loginEmail','loginPassword','btnLogin','openLupa','openDaftar','openAdmin','modalDaftar','formDaftar','daftarNama','daftarEmail','daftarPassword','inputKartu','dropKartu','roleMahasiswa','roleDosen','formOtp','otpInput','daftarOtp','daftarSukses','btnMengerti','modalAdmin','formAdmin'])assert.equal((h.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 for(const route of ['/auth/login','/auth/daftar','/auth/verifikasi-otp','/auth/kirim-ulang-otp','/auth/lupa-password','/auth/reset-password'])assert.ok(s.includes(route),route);
 assert.match(h,/id="modalDaftar" class="fc-auth-pane fc-auth-register"[^>]* inert/);
 assert.doesNotMatch(h,/class="lp-overlay" id="modalDaftar"/);
 assert.match(h,/class="lp-overlay" id="modalAdmin"/);
});
test('desktop overlay slides, mobile stacks, reduced motion supported',()=>{
 const css=read('css/auth-slide.css');assert.match(css,/translateX\(-100%\)/);assert.match(css,/data-mode="register"\] \.fc-auth-register/);assert.match(css,/prefers-reduced-motion:reduce/);assert.match(css,/@media\(max-width:800px\)/);
});
test('login/register switch controls inactive form access and returns to login',()=>{
 const s=read('js/auth.js'),code=s.slice(s.indexOf('function setAuthMode('),s.indexOf("$('authSwitch').addEventListener"));
 const elements=new Map();const get=id=>{if(!elements.has(id))elements.set(id,{dataset:{},style:{display:'none'},setAttribute(k,v){this[k]=v},contains(){return false},focus(){}});return elements.get(id)};
 const context=vm.createContext({$:get,document:{activeElement:null},setTimeout:fn=>fn()});
 vm.runInContext(code,context);vm.runInContext("setAuthMode('register')",context);
 assert.equal(get('authShell').dataset.mode,'register');assert.equal(get('authLoginPane').inert,true);assert.equal(get('modalDaftar').inert,false);
 vm.runInContext("setAuthMode('login')",context);assert.equal(get('modalDaftar').inert,true);assert.equal(get('authLoginPane').inert,false);
});