const test=require('node:test');const assert=require('node:assert/strict');const express=require('express');const {createPostgresServer}=require('../backend/server.postgres');
test('requires a ready PostgreSQL runtime',()=>assert.throws(()=>createPostgresServer({}),/runtime wajib/));
test('creates PostgreSQL API server with mounted routers',()=>{
 const router=()=>express.Router();
 const runtime={pool:{query:async()=>({rows:[{ok:1}]})},routes:{authRoutes:router(),masterRoutes:router(),laporanRoutes:router(),klaimRoutes:router(),notificationRoutes:router(),chatRoutes:router(),adminRoutes:router(),profileRoutes:router()}};
 const server=createPostgresServer({runtime,allowedOrigins:['https://findcampus.pages.dev']});
 assert.ok(server.app);assert.ok(server.server);assert.ok(server.io);
 assert.equal(typeof server.app,'function');
});
