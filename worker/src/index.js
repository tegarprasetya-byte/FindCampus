const SUPABASE_URL="https://uqrvgjfdkaatqsuajqoo.supabase.co";
const DEFAULT_ORIGINS=["https://findcampus.pages.dev"];
const TABLES=["users","kategori","lokasi","laporan","verifikasi","klaim","notifikasi","chat","laporan_abuse"];
const baseHeaders={"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","x-frame-options":"DENY","referrer-policy":"no-referrer"};
const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{...baseHeaders,...extra}});
function cors(origin,env){const configured=(env.FRONTEND_URLS||"").split(",").map(x=>x.trim()).filter(Boolean);const allowed=configured.length?configured:DEFAULT_ORIGINS;if(!origin)return {};if(allowed.length&&!allowed.includes(origin))return null;return {"access-control-allow-origin":origin,"access-control-allow-credentials":"true","vary":"Origin"};}
async function db(env,path,init={}){const key=env.SUPABASE_SERVICE_ROLE_KEY;if(!key)throw new Error("DB_NOT_CONFIGURED");const r=await fetch(SUPABASE_URL+"/rest/v1/"+path,{...init,headers:{"apikey":key,"accept":"application/json",...(init.headers||{})}});if(!r.ok){const e=new Error("DB_REQUEST_FAILED");e.status=r.status;throw e;}return r;}
async function read(env,path){return (await db(env,path)).json();}
async function health(env){const tables=await Promise.all(TABLES.map(async table=>{try{const r=await db(env,table+"?select=*&limit=0");return {table,ok:true,status:r.status};}catch(e){return {table,ok:false,status:e.status||0};}}));const failed=tables.some(x=>!x.ok);return {success:!failed,service:"findcampus-api",ok:!failed,status:failed?502:200,database:failed?"schema-check-failed":"connected",provider:"supabase-rest",checkedTables:tables.length,tables};}
function limit(value,fallback=12,max=50){const n=Number.parseInt(value||fallback,10);return Number.isFinite(n)?Math.min(Math.max(n,1),max):fallback;}
export default {async fetch(request,env){
 const url=new URL(request.url),origin=request.headers.get("Origin"),corsHeaders=cors(origin,env);
 if(corsHeaders===null)return json({success:false,message:"Origin tidak diizinkan."},403);
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:{...corsHeaders,"access-control-allow-headers":"Content-Type, Authorization","access-control-allow-methods":"GET, POST, PUT, PATCH, DELETE, OPTIONS"}});
 if(origin&&!corsHeaders&& !["GET","HEAD"].includes(request.method))return json({success:false,message:"Origin tidak diizinkan."},403);
 const send=(data,status=200)=>json(data,status,corsHeaders||{});
 if(url.pathname==="/healthz"&&request.method==="GET")return send({success:true,service:"findcampus-api",runtime:"cloudflare-workers",stage:"staging"});
 if((url.pathname==="/api/healthz"||url.pathname==="/api/supabase-check")&&request.method==="GET"){const result=await health(env);return send(result,result.status);}
 try{
  if(url.pathname==="/api/master/kategori"&&request.method==="GET")return send({success:true,data:await read(env,"kategori?select=id_kategori,nama_kategori&order=id_kategori.asc")});
  if(url.pathname==="/api/master/lokasi"&&request.method==="GET")return send({success:true,data:await read(env,"lokasi?select=id_lokasi,nama_lokasi&order=nama_lokasi.asc")});
  if(url.pathname==="/api/laporan"&&request.method==="GET"){
   const p=new URLSearchParams({select:"id_laporan,id_user,nama_barang,jenis_laporan,deskripsi,waktu,foto,status,tanggal_laporan,id_kategori,id_lokasi,detail_lokasi",status:"in.(dipublikasikan,proses_klaim)",order:"id_laporan.desc",limit:String(limit(url.searchParams.get("limit"),12,50)),offset:String((limit(url.searchParams.get("page"),1,100000)-1)*limit(url.searchParams.get("limit"),12,50))});
   const keyword=(url.searchParams.get("keyword")||"").trim().replace(/[(),]/g," ");if(keyword)p.set("or","(nama_barang.ilike.*"+keyword+"*,deskripsi.ilike.*"+keyword+"*)");
   const jenis=(url.searchParams.get("jenis")||"").toLowerCase();if(jenis==="hilang")p.set("jenis_laporan","eq.Hilang");if(jenis==="temuan")p.set("jenis_laporan","eq.Ditemukan");
   const kategori=url.searchParams.get("id_kategori"),lokasi=url.searchParams.get("id_lokasi");if(kategori&&/^\d+$/.test(kategori))p.set("id_kategori","eq."+kategori);if(lokasi&&/^\d+$/.test(lokasi))p.set("id_lokasi","eq."+lokasi);
   const rows=await read(env,"laporan?"+p.toString());return send({success:true,data:rows.map(row=>({...row,jenis:String(row.jenis_laporan||"").toLowerCase()==="hilang"?"hilang":"temuan"}))});
  }
  if(url.pathname==="/api/statistik"&&request.method==="GET"){
   const paths=["laporan?select=id_laporan&status=in.(dipublikasikan,proses_klaim)","laporan?select=id_laporan&status=eq.dikembalikan","users?select=id_user&role=neq.admin&status_akun=eq.aktif","laporan?select=id_laporan&jenis_laporan=eq.Hilang&status=in.(dipublikasikan,proses_klaim)","laporan?select=id_laporan&jenis_laporan=eq.Ditemukan&status=in.(dipublikasikan,proses_klaim)"];
   const responses=await Promise.all(paths.map(path=>db(env,path,{method:"HEAD",headers:{prefer:"count=exact",range:"0-0"}})));
   const count=r=>{const m=(r.headers.get("content-range")||"").match(/\/(\d+)$/);return m?Number(m[1]):0;};
   return send({success:true,data:{aktif:count(responses[0]),dikembalikan:count(responses[1]),pengguna:count(responses[2]),hilang:count(responses[3]),temuan:count(responses[4])}});
  }
  return send({success:false,message:"Endpoint API belum tersedia di Workers."},404);
 }catch(e){return send({success:false,message:e.status===401||e.status===403?"Akses database ditolak.":"Gagal memproses permintaan backend."},e.status===401||e.status===403?502:500);}
}};