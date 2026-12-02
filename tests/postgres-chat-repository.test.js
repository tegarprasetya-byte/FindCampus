const test=require('node:test');
const assert=require('node:assert/strict');
const {getConversationMessages,markIncomingRead,listConversations}=require('../backend/repositories/postgresChatRepository');

test('loads only the selected report and two-party conversation',async()=>{
 let args;
 const pool={async query(sql,p){args={sql,p};return {rows:[{id_chat:1}]};}};
 const rows=await getConversationMessages(pool,{reportId:5,userId:7,otherUserId:8});
 assert.equal(rows.length,1);
 assert.deepEqual(args.p,[5,7,8]);
 assert.match(args.sql,/public\.users/);
});

test('marks only messages received by the current user as read',async()=>{
 let args;
 const pool={async query(sql,p){args={sql,p};return {rowCount:2,rows:[]};}};
 assert.equal(await markIncomingRead(pool,{reportId:5,userId:7,otherUserId:8}),2);
 assert.deepEqual(args.p,[5,8,7]);
 assert.match(args.sql,/status_baca = FALSE/);
});

test('lists latest conversation per report and counterpart with unread count',async()=>{
 let args;
 const pool={async query(sql,p){args={sql,p};return {rows:[{id_laporan:5,id_lawan_bicara:8}]};}};
 const rows=await listConversations(pool,7);
 assert.equal(rows[0].id_lawan_bicara,8);
 assert.deepEqual(args.p,[7]);
 assert.match(args.sql,/ROW_NUMBER\(\) OVER/);
 assert.match(args.sql,/belum_dibaca/);
});
