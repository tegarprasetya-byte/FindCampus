const test=require('node:test');const assert=require('node:assert/strict');const init=require('../backend/sockets/postgresChatSocket');
function fakeIO(){return{middleware:null,handlers:{},emitted:[],use(fn){this.middleware=fn;},on(name,fn){this.handlers[name]=fn;},to(room){const self=this;return{to(other){return self.to(other);},emit(event,data){self.emitted.push({room,event,data});}};}};}
test('rejects missing socket token',async()=>{const io=fakeIO();const pool={query:async()=>({rows:[]}),connect:async()=>({})};init(io,pool,{verifyToken:()=>({id_user:1})});let error;await io.middleware({handshake:{auth:{},headers:{}}},e=>{error=e;});assert.ok(error);});
test('authenticates active verified users from PostgreSQL',async()=>{const io=fakeIO();const pool={query:async()=>({rows:[{id_user:7,nama:'Tegar',role:'mahasiswa',status_akun:'aktif',status_verifikasi:'terverifikasi'}]}),connect:async()=>({})};init(io,pool,{verifyToken:()=>({id_user:7})});let error;const socket={handshake:{auth:{token:'valid'},headers:{} }};await io.middleware(socket,e=>{error=e;});assert.equal(error,undefined);assert.equal(socket.user.id_user,7);});
test('uses authenticated sender id and emits saved PostgreSQL message',async()=>{
 const io=fakeIO(),calls=[];
 const client={async query(sql,params){calls.push({sql,params});if(sql.includes('SELECT id_user, nama_barang'))return{rows:[{id_user:7,nama_barang:'Dompet'}]};if(sql.includes('SELECT 1'))return{rows:[{ '?column?': 1 }]};if(sql.includes("status_akun = 'aktif'"))return{rows:[{id_user:8}]};if(sql.includes('INSERT INTO public.chat'))return{rows:[{id_chat:12,id_laporan:4,id_pengirim:7,id_penerima:8,pesan:'Hai',gambar:'chat/7/photo.png',created_at:'now'}]};if(sql.includes('SELECT nama FROM public.users'))return{rows:[{nama:'Tegar'}]};if(sql.includes('SELECT id_notifikasi'))return{rows:[]};return{rows:[],rowCount:1};},release(){}};
 const pool={async query(){return{rows:[{id_user:7,nama:'Tegar',role:'mahasiswa',status_akun:'aktif',status_verifikasi:'terverifikasi'}]};},async connect(){return client;}};
 init(io,pool,{verifyToken:()=>({id_user:7}),storage:{createSignedUrl:async({bucket,key})=>'https://storage.example/sign/'+bucket+'/'+key}});
 const socket={handshake:{auth:{token:'valid'},headers:{}},handlers:{},join(){},on(name,fn){this.handlers[name]=fn;}};
 socket.user={id_user:7,nama:'Tegar',role:'mahasiswa'};
 const onConnection=io.handlers.connection;
 await onConnection(socket);
 let ack;await socket.handlers.send_message({id_laporan:4,id_penerima:8,pesan:'Hai',gambar:'chat/7/photo.png'},result=>{ack=result;});
 assert.deepEqual(ack,{success:true});
 assert.equal(calls.find(x=>x.sql.includes('INSERT INTO public.chat')).params[1],7);
 const received=io.emitted.find(x=>x.event==='receive_message');
 assert.ok(received);
 assert.equal(received.data.gambar,'https://storage.example/sign/findcampus-private-chat/chat/7/photo.png');
});

test('does not send typing events from a report owner to an unrelated user',async()=>{
 const io=fakeIO(),calls=[];
 const pool={async query(sql,params){calls.push({sql,params});if(sql.includes('SELECT id_user FROM public.laporan'))return{rows:[{id_user:7}]};if(sql.includes('SELECT 1 FROM public.chat'))return{rows:[]};return{rows:[]};},async connect(){throw new Error('unused');}};
 init(io,pool,{verifyToken:()=>({id_user:7})});
 const socket={user:{id_user:7,nama:'Tegar',role:'mahasiswa'},handlers:{},join(){},on(name,fn){this.handlers[name]=fn;}};
 await io.handlers.connection(socket);
 await socket.handlers.typing({id_laporan:4,id_penerima:999});
 assert.ok(calls.some(call=>call.sql.includes('SELECT 1 FROM public.chat')));
 assert.equal(io.emitted.some(item=>item.event==='typing'),false);
});


test('allows an interested user to start typing to the report owner',async()=>{
 const io=fakeIO();
 const pool={async query(sql){
  if(sql.includes('SELECT id_user FROM public.laporan'))return{rows:[{id_user:7}]};
  return{rows:[]};
 },async connect(){throw new Error('unused');}};
 init(io,pool,{verifyToken:()=>({id_user:8})});
 const socket={user:{id_user:8,nama:'Pengguna',role:'mahasiswa'},handlers:{},join(){},on(name,fn){this.handlers[name]=fn;}};
 await io.handlers.connection(socket);
 await socket.handlers.typing({id_laporan:4,id_penerima:7});
 assert.ok(io.emitted.some(item=>item.event==='typing'&&item.room==='user_7'));
});

test('rejects cookie-authenticated Socket.IO clients without a trusted Origin',async()=>{
 const io=fakeIO(),pool={query:async()=>({rows:[]}),connect:async()=>({})};
 init(io,pool,{verifyToken:()=>({id_user:7}),allowedOrigins:['https://findcampus.pages.dev']});
 let error;
 await io.middleware({handshake:{auth:{},headers:{cookie:'token=valid'}}},value=>{error=value;});
 assert.ok(error);
});

test('accepts cookie-authenticated Socket.IO clients from a trusted Origin',async()=>{
 const io=fakeIO(),pool={query:async()=>({rows:[{id_user:7,nama:'Tegar',role:'mahasiswa',status_akun:'aktif',status_verifikasi:'terverifikasi'}]}),connect:async()=>({})};
 init(io,pool,{verifyToken:()=>({id_user:7}),allowedOrigins:['https://findcampus.pages.dev']});
 let error;
 const socket={handshake:{auth:{},headers:{cookie:'token=valid',origin:'https://findcampus.pages.dev'}}};
 await io.middleware(socket,value=>{error=value;});
 assert.equal(error,undefined);
});
