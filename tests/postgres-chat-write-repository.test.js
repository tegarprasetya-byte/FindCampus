const test=require('node:test');
const assert=require('node:assert/strict');
const {sendMessage}=require('../backend/repositories/postgresChatWriteRepository');

function poolFor({reportRows=[{id_user:10,nama_barang:'Dompet'}],receiverRows=[{id_user:20}],participantRows=[{ '?column?': 1 }],existingRows=[],insertRows=[{id_chat:44,id_laporan:5,id_pengirim:10,id_penerima:20,pesan:'Hai',gambar:null,created_at:'now'}],senderRows=[{nama:'Tegar'}]}={}) {
 const calls=[];
 const client={async query(sql,params){calls.push({sql,params});
  if(sql.includes('SELECT id_user, nama_barang')) return {rows:reportRows};
  if(sql.includes('SELECT 1') && sql.includes('FROM public.chat')) return {rows:participantRows};
  if(sql.includes("status_akun = 'aktif'")) return {rows:receiverRows};
  if(sql.includes('INSERT INTO public.chat')) return {rows:insertRows};
  if(sql.includes('SELECT nama FROM public.users')) return {rows:senderRows};
  if(sql.includes('SELECT id_notifikasi')) return {rows:existingRows};
  return {rows:[],rowCount:1};
 },release(){calls.push({sql:'RELEASE'});}};
 return {calls,async connect(){return client;}};
}

test('rejects invalid message payload before opening transaction',async()=>{
 const pool=poolFor();
 assert.deepEqual(await sendMessage(pool,{reportId:1,senderId:2,receiverId:2,message:'x'}),{error:'INVALID_MESSAGE'});
 assert.equal(pool.calls.length,0);
});

test('only allows conversation between report author and other participant',async()=>{
 const pool=poolFor();
 const result=await sendMessage(pool,{reportId:5,senderId:30,receiverId:20,message:'Hi'});
 assert.deepEqual(result,{error:'CONVERSATION_NOT_ALLOWED'});
 assert.ok(pool.calls.some(c=>c.sql==='COMMIT'));
 assert.equal(pool.calls.some(c=>c.sql.includes('INSERT INTO public.chat')),false);
});

test('stores message and creates one unread notification',async()=>{
 const pool=poolFor();
 const result=await sendMessage(pool,{reportId:5,senderId:10,receiverId:20,message:'  Hai  '});
 assert.equal(result.data.id_chat,44);
 assert.equal(result.data.nama_pengirim,'Tegar');
 const insert=pool.calls.find(c=>c.sql.includes('INSERT INTO public.chat'));
 assert.deepEqual(insert.params,[5,10,20,'Hai',null]);
 assert.ok(pool.calls.some(c=>c.sql.includes('INSERT INTO public.notifikasi')));
 assert.ok(pool.calls.some(c=>c.sql==='COMMIT'));
});

test('does not duplicate an unread message notification',async()=>{
 const pool=poolFor({existingRows:[{id_notifikasi:2}]});
 await sendMessage(pool,{reportId:5,senderId:10,receiverId:20,message:'Hai'});
 assert.equal(pool.calls.filter(c=>c.sql.includes('INSERT INTO public.notifikasi')).length,0);
});

test('rejects unsafe image object keys before opening a transaction',async()=>{
 const pool=poolFor();
 const result=await sendMessage(pool,{reportId:5,senderId:10,receiverId:20,message:'Hello',image:'../../private.png'});
 assert.deepEqual(result,{error:'INVALID_MESSAGE'});
 assert.equal(pool.calls.length,0);
});

test('rejects inactive receiver accounts',async()=>{
 const pool=poolFor({receiverRows:[]});
 const result=await sendMessage(pool,{reportId:5,senderId:10,receiverId:20,message:'Hello'});
 assert.deepEqual(result,{error:'RECEIVER_NOT_FOUND'});
 assert.ok(pool.calls.some(c=>c.sql==='COMMIT'));
 assert.equal(pool.calls.some(c=>c.sql.includes('INSERT INTO public.chat')),false);
});

test('accepts safe relative Storage object keys for chat images',async()=>{
 const pool=poolFor();
 const result=await sendMessage(pool,{reportId:5,senderId:10,receiverId:20,message:'',image:'chat/10/unique-image.webp'});
 assert.equal(pool.calls.find(c=>c.sql.includes('INSERT INTO public.chat')).params[4],'chat/10/unique-image.webp');
});

test('prevents report owner from messaging an unrelated active account',async()=>{
 const pool=poolFor({participantRows:[]});
 const result=await sendMessage(pool,{reportId:5,senderId:10,receiverId:20,message:'Hello'});
 assert.deepEqual(result,{error:'CONVERSATION_NOT_ALLOWED'});
 assert.equal(pool.calls.some(c=>c.sql.includes('INSERT INTO public.chat')),false);
});
