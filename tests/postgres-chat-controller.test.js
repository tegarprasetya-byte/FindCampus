const test=require('node:test');
const assert=require('node:assert/strict');
const {createPostgresChatController}=require('../backend/controllers/postgresChatController');

function response(){
 return {code:null,body:null,status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
}

test('requires a PostgreSQL pool',()=>{
 assert.throws(()=>createPostgresChatController(null),/pool wajib/);
});

test('rejects invalid conversation parameters',async()=>{
 const controller=createPostgresChatController({query:async()=>({rows:[]})});
 const res=response();
 await controller.getRiwayatChat({params:{id_laporan:'1'},query:{dengan:'7'},user:{id_user:7}},res);
 assert.equal(res.code,400);
});

test('returns chat history and marks incoming messages read',async()=>{
 const calls=[];
 const pool={async query(sql,params){calls.push({sql,params});return sql.includes('SELECT c.id_chat')?{rows:[{id_chat:1}]}:{rowCount:1,rows:[]};}};
 const controller=createPostgresChatController(pool);
 const res=response();
 await controller.getRiwayatChat({params:{id_laporan:'5'},query:{dengan:'8'},user:{id_user:7}},res);
 assert.equal(res.code,200);
 assert.equal(res.body.data.length,1);
 assert.equal(calls.length,2);
});

test('returns conversation list for authenticated user',async()=>{
 let args;
 const pool={async query(sql,params){args=params;return {rows:[{id_laporan:5}]};}};
 const controller=createPostgresChatController(pool);
 const res=response();
 await controller.getDaftarPercakapan({user:{id_user:7}},res);
 assert.equal(res.code,200);
 assert.deepEqual(args,[7]);
});

test('rejects local chat image paths until Storage integration is ready',()=>{
 const controller=createPostgresChatController({query:async()=>({rows:[]})});
 const res=response();
 controller.uploadGambar({file:{filename:'chat.png'}},res);
 assert.equal(res.code,503);
});
test('returns Storage object key for uploaded chat image',()=>{
 const controller=createPostgresChatController({query:async()=>({rows:[]})});
 const res=response();
 controller.uploadGambar({file:{storageKey:'chat/7/abc.png'}},res);
 assert.equal(res.code,201);
 assert.deepEqual(res.body,{success:true,data:{nama_file:'chat/7/abc.png'}});
});

test('deletes only the authenticated user chat image',async()=>{
 const deleted=[];
 const controller=createPostgresChatController({query:async()=>({rows:[]})},{storage:{deleteObject:async args=>deleted.push(args)}});
 const res=response();
 await controller.hapusGambar({user:{id_user:7},body:{nama_file:'chat/7/photo.png'}},res);
 assert.equal(res.code,200);
 assert.deepEqual(deleted,[{bucket:'findcampus-private-chat',key:'chat/7/photo.png'}]);
});
test('rejects deleting another user chat image',async()=>{
 const deleted=[];
 const controller=createPostgresChatController({query:async()=>({rows:[]})},{storage:{deleteObject:async args=>deleted.push(args)}});
 const res=response();
 await controller.hapusGambar({user:{id_user:7},body:{nama_file:'chat/8/photo.png'}},res);
 assert.equal(res.code,400);
 assert.equal(deleted.length,0);
});

test('returns chat images as short-lived private signed URLs',async()=>{
 const pool={async query(sql){return sql.includes('SELECT c.id_chat')?{rows:[{id_chat:1,gambar:'chat/7/photo.png'}]}:{rows:[],rowCount:0};}};
 const signed=[];
 const controller=createPostgresChatController(pool,{storage:{createSignedUrl:async args=>{signed.push(args);return 'https://storage.example/signed';}}});
 const res=response();
 await controller.getRiwayatChat({params:{id_laporan:'5'},query:{dengan:'8'},user:{id_user:7}},res);
 assert.equal(res.code,200);
 assert.equal(res.body.data[0].gambar,'https://storage.example/signed');
 assert.deepEqual(signed,[{bucket:'findcampus-private-chat',key:'chat/7/photo.png',expiresIn:180}]);
});

test('typing presence is scoped to an existing two-person conversation',async()=>{
 const calls=[];
 const pool={async query(sql,params){calls.push({sql,params});return sql.includes('SELECT 1 FROM public.chat')?{rowCount:1,rows:[{x:1}]}:{rowCount:1,rows:[]}}};
 const controller=createPostgresChatController(pool),res=response();
 await controller.setPresence({user:{id_user:7},body:{online:true,typing:true,report_id:5,to_user_id:8}},res);
 assert.equal(res.code,200);
 assert.deepEqual(calls[0].params,[5,7,8]);
 assert.equal(calls[1].params[2],5);
 assert.equal(calls[1].params[3],8);
});
test('typing presence never targets a user without a shared chat',async()=>{
 const calls=[];
 const pool={async query(sql,params){calls.push({sql,params});return sql.includes('SELECT 1 FROM public.chat')?{rowCount:0,rows:[]}:{rowCount:1,rows:[]}}};
 const controller=createPostgresChatController(pool),res=response();
 await controller.setPresence({user:{id_user:7},body:{online:true,typing:true,report_id:5,to_user_id:9}},res);
 assert.equal(res.code,200);
 assert.equal(calls[1].params[2],null);
 assert.equal(calls[1].params[3],null);
});

test('presence lookup requires a report relationship before revealing online state',async()=>{
 const pool={async query(sql){if(sql.startsWith('SELECT id_user FROM public.laporan'))return {rows:[{id_user:10}]};return {rows:[],rowCount:0}}};
 const controller=createPostgresChatController(pool),res=response();
 await controller.getPresence({user:{id_user:7},query:{report:'5',user:'8'}},res);
 assert.equal(res.code,403);
});
