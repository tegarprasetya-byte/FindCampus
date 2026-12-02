const admin=require('../repositories/postgresAdminRepository');
function createPostgresMasterController(pool){
 if(!pool||typeof pool.query!=='function')throw new TypeError('PostgreSQL pool wajib diberikan.');
 let cache={data:null,at:0};
 return {
  async getKategori(req,res){try{return res.status(200).json({success:true,data:await admin.listCategories(pool)});}catch(_){return res.status(500).json({success:false,message:'Gagal mengambil data kategori.'});}},
  async getLokasi(req,res){try{return res.status(200).json({success:true,data:await admin.listLocations(pool)});}catch(_){return res.status(500).json({success:false,message:'Gagal mengambil data lokasi.'});}},
  async getStatistikPublik(req,res){
   if(cache.data&&Date.now()-cache.at<60000)return res.status(200).json({success:true,data:cache.data});
   try{
    const r=await pool.query("SELECT COUNT(*) FILTER (WHERE status IN ('dipublikasikan','proses_klaim','siap_diambil','dikembalikan','diarsipkan'))::integer AS total_laporan,COUNT(*) FILTER (WHERE status='dikembalikan')::integer AS dikembalikan FROM public.laporan");
    cache={data:{total_laporan:Number(r.rows[0]?.total_laporan||0),dikembalikan:Number(r.rows[0]?.dikembalikan||0)},at:Date.now()};
    return res.status(200).json({success:true,data:cache.data});
   }catch(_){return res.status(500).json({success:false,message:'Gagal mengambil statistik.'});}
  }
 };
}
module.exports={createPostgresMasterController};
