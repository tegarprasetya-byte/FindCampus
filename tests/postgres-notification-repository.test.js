const test=require('node:test');
const assert=require('node:assert/strict');
const {listForUser,markAsRead,markAllAsRead}=require('../backend/repositories/postgresNotificationRepository');

test('lists user notifications and unread count without leaking other users',async()=>{
 const calls=[];
 const pool={async query(sql,params){calls.push({sql,params});return sql.includes('COUNT(*)')?{rows:[{total:2}]}:{rows:[{id_notifikasi:9,id_user:7,status_baca:false}]};}};
 const result=await listForUser(pool,7,30);
 assert.equal(result.unread_count,2);
 assert.equal(result.data[0].id_notifikasi,9);
 assert.ok(calls.every(c=>c.params[0]===7));
});

test('clamps requested notification limit',async()=>{
 const calls=[];
 const pool={async query(sql,p){calls.push({sql,p});return sql.includes('COUNT(*)')?{rows:[{total:0}]}:{rows:[]};}};
 await listForUser(pool,7,5000);
 const listCall=calls.find(c=>c.sql.includes('ORDER BY id_notifikasi'));
 assert.equal(listCall.p[1],100);
});

test('marks only the current user notification as read',async()=>{
 let args;
 const pool={async query(sql,p){args={sql,p};return {rowCount:1,rows:[{id_notificacao:4}]};}};
 assert.equal(await markAsRead(pool,4,7),true);
 assert.match(args.sql,/id_notifikasi = \$1 AND id_user = \$2/);
 assert.deepEqual(args.p,[4,7]);
});

test('returns false when notification is not owned by user',async()=>{
 const pool={async query(){return {rowCount:0,rows:[]};}};
 assert.equal(await markAsRead(pool,4,7),false);
});

test('marks all unread notifications for user only',async()=>{
 let args;
 const pool={async query(sql,p){args={sql,p};return {rowCount:3,rows:[]};}};
 assert.equal(await markAllAsRead(pool,7),3);
 assert.match(args.sql,/id_user = \$1 AND status_baca = FALSE/);
 assert.deepEqual(args.p,[7]);
});
