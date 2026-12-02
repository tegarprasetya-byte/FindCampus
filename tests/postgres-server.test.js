const test=require('node:test');const assert=require('node:assert/strict');const express=require('express');const {createPostgresServer}=require('../backend/server.postgres');
test('requires a ready PostgreSQL runtime',()=>assert.throws(()=>createPostgresServer({}),/runtime wajib/));
test('creates PostgreSQL API server and attaches realtime chat handlers',()=>{
 const router=()=>express.Router();
 let attached=0;
 const runtime={pool:{query:async()=>({rows:[{ok:1}]})},attachSocket(io){attached++;assert.equal(typeof io.use,'function');assert.equal(typeof io.on,'function');},routes:{authRoutes:router(),masterRoutes:router(),laporanRoutes:router(),klaimRoutes:router(),notificationRoutes:router(),chatRoutes:router(),adminRoutes:router(),profileRoutes:router()}};
 const server=createPostgresServer({runtime,allowedOrigins:['https://findcampus.pages.dev']});
 assert.ok(server.app);assert.ok(server.server);assert.ok(server.io);
 assert.equal(typeof server.app,'function');
 assert.equal(attached,1);
});
