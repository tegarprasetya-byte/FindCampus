const test=require('node:test');const assert=require('node:assert/strict');const {createOtpSender,escapeHtml}=require('../backend/utils/postgresMailer');
test('escapes HTML in OTP recipient name',()=>assert.equal(escapeHtml('<Tegar & Co>'),'&lt;Tegar &amp; Co&gt;'));
test('logs OTP only outside production when SMTP is absent',async()=>{const messages=[];const send=createOtpSender({env:{NODE_ENV:'development'},logger:{log:m=>messages.push(m)}});const result=await send('a@b.c','Tegar','123456');assert.deepEqual(result,{dev:true});assert.match(messages[0],/123456/);});
test('requires SMTP in production without printing OTP',async()=>{const messages=[];const send=createOtpSender({env:{NODE_ENV:'production'},logger:{log:m=>messages.push(m)}});await assert.rejects(send('a@b.c','Tegar','123456'),/SMTP/);assert.equal(messages.length,0);});
test('sends email through injected SMTP transport',async()=>{let sent;const send=createOtpSender({env:{SMTP_USER:'u',SMTP_PASS:'p',SMTP_PORT:'465',EMAIL_FROM:'FindCampus'},nodemailerLib:{createTransport:options=>({sendMail:async mail=>{sent={options,mail};}})}});await send('a@b.c','Tegar','123456');assert.equal(sent.options.secure,true);assert.equal(sent.mail.to,'a@b.c');assert.match(sent.mail.text,/123456/);});

test('requires STARTTLS and TLS 1.2 or newer on SMTP port 587',async()=>{
 let options;
 const send=createOtpSender({env:{SMTP_USER:'u',SMTP_PASS:'p',SMTP_PORT:'587'},nodemailerLib:{createTransport:value=>{options=value;return{sendMail:async()=>{}};}}});
 await send('a@b.c','Tegar','123456');
 assert.equal(options.secure,false);
 assert.equal(options.requireTLS,true);
 assert.equal(options.tls.minVersion,'TLSv1.2');
});
