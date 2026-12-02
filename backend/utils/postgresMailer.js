const nodemailerDefault=require('nodemailer');
const escapeHtml=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function createOtpSender({nodemailerLib=nodemailerDefault,env=process.env,logger=console}={}){
 let transporter;
 function getTransporter(){
  if(transporter!==undefined)return transporter;
  if(env.MAIL_MODE==='json')transporter=nodemailerLib.createTransport({jsonTransport:true});
  else if(env.SMTP_USER&&env.SMTP_PASS){
   const port=Number(env.SMTP_PORT||587);
   transporter=nodemailerLib.createTransport({host:env.SMTP_HOST||'smtp.gmail.com',port,secure:port===465,auth:{user:env.SMTP_USER,pass:env.SMTP_PASS},requireTLS:port!==465,tls:{minVersion:'TLSv1.2'}});
  }else transporter=null;
  return transporter;
 }
 return async function sendOtp(to,nama,kode,tujuan='daftar'){
  const transport=getTransporter();
  if(!transport){
   if(env.NODE_ENV==='production')throw new Error('SMTP belum dikonfigurasi.');
   logger.log('[OTP][DEV] SMTP belum diatur. Kode OTP untuk '+to+': '+kode);
   return{dev:true};
  }
  const reset=tujuan==='reset';
  const subject=reset?'Kode reset password FindIT Campus':'Kode verifikasi FindIT Campus';
  const intro=reset?'Gunakan kode berikut untuk mengatur ulang password akun Anda:':'Gunakan kode berikut untuk memverifikasi email kampus Anda:';
  const ignore=reset?'Jika Anda tidak meminta reset password, abaikan email ini dan password Anda tetap aman.':'Jika Anda tidak mendaftar, abaikan email ini.';
  await transport.sendMail({
   from:env.EMAIL_FROM||'"FindIT Campus" <no-reply@findcampus.local>',
   to,subject:subject+': '+kode,
   text:'Halo '+nama+',\n\n'+subject+': '+kode+'\nKode berlaku 10 menit. Jangan berikan kode ini kepada siapa pun.\n\n'+ignore,
   html:'<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden"><div style="background:#013056;color:#fff;padding:20px 24px;font-size:20px;font-weight:bold">FindIT Campus</div><div style="padding:24px;color:#1e293b"><p>Halo <b>'+escapeHtml(nama)+'</b>,</p><p>'+intro+'</p><div style="font-size:34px;font-weight:bold;letter-spacing:10px;text-align:center;background:#F2F7FD;border-radius:12px;padding:16px;color:#013056">'+kode+'</div><p style="font-size:13px;color:#64748b">Kode berlaku <b>10 menit</b>. Jangan berikan kode ini kepada siapa pun.<br>'+ignore+'</p></div></div>'
  });
  return{dev:false};
 };
}
module.exports={createOtpSender,escapeHtml};
