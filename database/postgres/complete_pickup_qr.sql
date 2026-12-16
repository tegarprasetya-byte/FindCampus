begin;
create or replace function public.findcampus_complete_pickup_qr(p_report_id integer,p_actor_id integer,p_token_hash text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
 v_report public.laporan%rowtype;
 v_claim public.klaim%rowtype;
 v_now timestamptz := clock_timestamp();
 v_message text;
begin
 if p_report_id is null or p_actor_id is null or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
  raise exception using errcode='22023',message='Kode QR tidak valid.';
 end if;
 select * into v_report from public.laporan where id_laporan=p_report_id for update;
 if not found or v_report.status <> 'siap_diambil' or v_report.jenis_laporan <> 'Ditemukan' then
  raise exception using errcode='P0001',message='Laporan tidak sedang menunggu pengambilan.';
 end if;
 select * into v_claim from public.klaim where id_laporan=p_report_id and status_klaim='diterima' order by id_klaim desc limit 1 for update;
 if not found or v_claim.id_user<>p_actor_id or v_report.id_user=p_actor_id then
  raise exception using errcode='42501',message='Hanya pemilik terverifikasi yang dapat memindai QR.';
 end if;
 update public.serah_terima_qr set used_at=v_now
 where id_laporan=p_report_id and id_klaim=v_claim.id_klaim and token_hash=p_token_hash and used_at is null and expires_at>clock_timestamp();
 if not found then
  raise exception using errcode='22023',message='Kode salah, kedaluwarsa atau sudah dipakai.';
 end if;
 update public.laporan set status='dikembalikan',konfirmasi_penemu=true,konfirmasi_pemilik=true where id_laporan=p_report_id;
 v_message := 'Serah terima "'||v_report.nama_barang||'" selesai melalui verifikasi QR. Barang resmi dikembalikan.';
 insert into public.notifikasi(id_user,judul,pesan,id_laporan)
 select id_user,'Serah terima selesai',v_message,p_report_id from public.users
 where id_user in (v_report.id_user,p_actor_id) or (role='admin' and status_akun='aktif');
 return jsonb_build_object('success',true,'selesai',true,'id_laporan',p_report_id,'status','dikembalikan');
end;
$function$;
revoke all on function public.findcampus_complete_pickup_qr(integer,integer,text) from public,anon,authenticated;
grant execute on function public.findcampus_complete_pickup_qr(integer,integer,text) to service_role;
commit;