-- Atomic FindCampus workflow transitions for the Cloudflare Worker.
-- SECURITY INVOKER is intentional: the Worker calls this through its server-side
-- service_role key. Public client roles receive no EXECUTE privilege.

create or replace function public.findcampus_atomic_transition(
  p_action text,
  p_payload jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_report public.laporan%rowtype;
  v_claim public.klaim%rowtype;
  v_other record;
  v_admin record;
  v_id integer;
  v_actor integer;
  v_decision text;
  v_reason text;
  v_evidence text;
  v_photos text;
  v_owner integer;
  v_is_finder boolean;
  v_is_owner boolean;
  v_complete boolean;
  v_message text;
  v_status text;
begin
  if p_action = 'claim_create' then
    v_id := nullif(p_payload->>'id_laporan','')::integer;
    v_actor := nullif(p_payload->>'id_user','')::integer;
    v_evidence := btrim(coalesce(p_payload->>'bukti_kepemilikan',''));
    v_photos := nullif(p_payload->>'foto_bukti','');
    if v_id is null or v_id < 1 or v_actor is null or v_actor < 1
       or v_evidence = '' or length(v_evidence) > 5000 then
      raise exception using errcode = '22023', message = 'Data klaim tidak valid.';
    end if;

    select * into v_report from public.laporan
      where id_laporan = v_id for update;
    if not found then
      raise exception using errcode = 'P0002', message = 'Laporan tidak ditemukan.';
    end if;
    if v_report.jenis_laporan <> 'Ditemukan' then
      raise exception using errcode = 'P0001', message = 'Klaim hanya bisa diajukan pada laporan barang temuan.';
    end if;
    if v_report.status not in ('dipublikasikan','proses_klaim') then
      raise exception using errcode = 'P0001', message = 'Laporan ini tidak sedang menerima klaim.';
    end if;
    if v_report.id_user = v_actor then
      raise exception using errcode = 'P0001', message = 'Anda tidak dapat mengklaim laporan milik sendiri.';
    end if;
    if exists(select 1 from public.klaim where id_laporan=v_id and id_user=v_actor and status_klaim='menunggu') then
      raise exception using errcode = 'P0001', message = 'Anda sudah mengajukan klaim untuk barang ini dan masih menunggu verifikasi.';
    end if;

    insert into public.klaim(id_laporan,id_user,bukti_kepemilikan,foto_bukti,status_klaim)
      values(v_id,v_actor,v_evidence,v_photos,'menunggu')
      returning * into v_claim;
    update public.laporan set status='proses_klaim' where id_laporan=v_id;
    insert into public.notifikasi(id_user,judul,pesan,id_laporan)
      values(v_report.id_user,'Ada klaim untuk barang Anda',
        'Seseorang mengajukan klaim atas "'||v_report.nama_barang||'". Admin akan memverifikasinya.',v_id);
    for v_admin in select id_user,nama from public.users where role='admin' and status_akun='aktif' loop
      insert into public.notifikasi(id_user,judul,pesan,id_laporan)
        values(v_admin.id_user,'Klaim baru menunggu verifikasi',
          coalesce(nullif(p_payload->>'nama_pengaju',''),'Pengguna')||' mengklaim "'||v_report.nama_barang||'".',v_id);
    end loop;
    return jsonb_build_object('success',true,'id_klaim',v_claim.id_klaim,'id_laporan',v_id);
  
  elsif p_action = 'claim_review' then
    v_id := nullif(p_payload->>'id_klaim','')::integer;
    v_actor := nullif(p_payload->>'id_admin','')::integer;
    v_decision := p_payload->>'keputusan';
    v_reason := btrim(coalesce(p_payload->>'alasan_tolak',''));
    if v_id is null or v_actor is null or v_decision is null or v_decision not in ('diterima','ditolak')
       or (v_decision='ditolak' and v_reason='') then
      raise exception using errcode = '22023', message = 'Keputusan klaim tidak valid.';
    end if;
    select id_laporan into v_id from public.klaim where id_klaim=v_id;
    if not found then
      raise exception using errcode = 'P0002', message = 'Klaim tidak ditemukan.';
    end if;
    select * into v_report from public.laporan where id_laporan=v_id for update;
    if not found then
      raise exception using errcode = 'P0002', message = 'Laporan tidak ditemukan.';
    end if;
    select * into v_claim from public.klaim
      where id_klaim=(p_payload->>'id_klaim')::integer for update;
    if not found then
      raise exception using errcode = 'P0002', message = 'Klaim tidak ditemukan.';
    end if;
    if v_claim.status_klaim <> 'menunggu' then
      raise exception using errcode = 'P0001', message = 'Klaim ini sudah diverifikasi sebelumnya.';
    end if;
    if v_report.status not in ('dipublikasikan','proses_klaim') then
      raise exception using errcode = 'P0001', message = 'Laporan tidak lagi menerima klaim.';
    end if;

    update public.klaim set status_klaim=v_decision,
      alasan_penolakan=case when v_decision='ditolak' then v_reason else null end,
      id_admin=v_actor,verified_at=now()
      where id_klaim=v_claim.id_klaim;
    if v_decision='diterima' then
      update public.laporan set status='siap_diambil',
        konfirmasi_penemu=false,konfirmasi_pemilik=false
        where id_laporan=v_report.id_laporan;
      insert into public.notifikasi(id_user,judul,pesan,id_laporan)
        values(v_claim.id_user,'Klaim diterima',
          'Klaim Anda atas "'||v_report.nama_barang||'" diterima. Hubungi pelapor untuk mengambil barang.',v_id),
          (v_report.id_user,'Barang siap diambil',
          'Klaim atas "'||v_report.nama_barang||'" telah diverifikasi. Serahkan barang kepada pemiliknya.',v_id);
      for v_other in
        update public.klaim set status_klaim='ditolak',
          alasan_penolakan='Barang sudah diserahkan kepada pemilik yang terverifikasi.',
          id_admin=v_actor,verified_at=now()
          where id_laporan=v_id and status_klaim='menunggu' and id_klaim<>v_claim.id_klaim
          returning id_user
      loop
        insert into public.notifikasi(id_user,judul,pesan,id_laporan)
          values(v_other.id_user,'Klaim ditolak',
            'Barang sudah diserahkan kepada pemilik yang terverifikasi.',v_id);
      end loop;
    else
      if not exists(select 1 from public.klaim where id_laporan=v_id and status_klaim='menunggu') then
        update public.laporan set status='dipublikasikan'
          where id_laporan=v_id and status='proses_klaim';
      end if;
      insert into public.notifikasi(id_user,judul,pesan,id_laporan)
        values(v_claim.id_user,'Klaim ditolak',
          'Klaim Anda atas "'||v_report.nama_barang||'" ditolak. Alasan: '||v_reason,v_id);
    end if;
    return jsonb_build_object('success',true,'keputusan',v_decision,'id_klaim',v_claim.id_klaim,'id_laporan',v_id);

  elsif p_action = 'report_verify' then
    v_id := nullif(p_payload->>'id_laporan','')::integer;
    v_actor := nullif(p_payload->>'id_admin','')::integer;
    v_decision := p_payload->>'tindakan';
    v_reason := btrim(coalesce(p_payload->>'alasan_tolak',''));
    if v_id is null or v_actor is null or v_decision is null or v_decision not in ('setujui','tolak')
       or (v_decision='tolak' and v_reason='') then
      raise exception using errcode = '22023', message = 'Tindakan verifikasi tidak valid.';
    end if;
    select * into v_report from public.laporan where id_laporan=v_id for update;
    if not found then
      raise exception using errcode = 'P0002', message = 'Laporan tidak ditemukan.';
    end if;
    if v_report.status <> 'menunggu_verifikasi' then
      raise exception using errcode = 'P0001', message = 'Laporan ini sudah diverifikasi sebelumnya.';
    end if;
    v_status := case when v_decision='setujui' then 'dipublikasikan' else 'ditolak' end;
    update public.laporan set status=v_status,
      tanggal_publikasi=case when v_decision='setujui' then now() else null end,
      alasan_tolak=case when v_decision='setujui' then null else v_reason end
      where id_laporan=v_id;
    insert into public.verifikasi(id_laporan,id_admin,status_verifikasi,catatan)
      values(v_id,v_actor,case when v_decision='setujui' then 'disetujui' else 'ditolak' end,
        case when v_decision='setujui' then 'Laporan telah diverifikasi dan disetujui oleh Admin.' else v_reason end);
    insert into public.notifikasi(id_user,judul,pesan,id_laporan)
      values(v_report.id_user,
        case when v_decision='setujui' then 'Laporan disetujui' else 'Laporan ditolak' end,
        case when v_decision='setujui' then 'Laporan "'||v_report.nama_barang||'" sudah dipublikasikan.'
          else 'Laporan "'||v_report.nama_barang||'" ditolak. Alasan: '||v_reason end,v_id);
    return jsonb_build_object('success',true,'id_laporan',v_id,'status',v_status);

  elsif p_action = 'report_takedown' then
    v_id := nullif(p_payload->>'id_laporan','')::integer;
    v_actor := nullif(p_payload->>'id_admin','')::integer;
    v_reason := btrim(coalesce(p_payload->>'alasan',''));
    if v_id is null or v_actor is null or v_reason='' or length(v_reason)>2000 then
      raise exception using errcode = '22023', message = 'Alasan takedown wajib diisi (maksimal 2000 karakter).';
    end if;
    select * into v_report from public.laporan where id_laporan=v_id for update;
    if not found then
      raise exception using errcode = 'P0002', message = 'Laporan tidak ditemukan.';
    end if;
    if v_report.status not in ('dipublikasikan','proses_klaim') then
      raise exception using errcode = 'P0001', message = 'Takedown hanya bisa dilakukan pada laporan aktif.';
    end if;
    update public.laporan set status='ditolak',alasan_tolak=v_reason where id_laporan=v_id;
    insert into public.notifikasi(id_user,judul,pesan,id_laporan)
      values(v_report.id_user,'Laporan diturunkan Admin',
        'Laporan "'||v_report.nama_barang||'" diturunkan oleh Admin. Alasan: '||v_reason,v_id);
    for v_other in
      update public.klaim set status_klaim='ditolak',
        alasan_penolakan='Laporan diturunkan oleh Admin.',
        id_admin=v_actor,verified_at=now()
        where id_laporan=v_id and status_klaim='menunggu'
        returning id_user
    loop
      insert into public.notifikasi(id_user,judul,pesan,id_laporan)
        values(v_other.id_user,'Klaim dibatalkan',
          'Laporan diturunkan oleh Admin sehingga klaim Anda dibatalkan.',v_id);
    end loop;
    return jsonb_build_object('success',true,'id_laporan',v_id,'status','ditolak');

  elsif p_action = 'handoff_confirm' then
    v_id := nullif(p_payload->>'id_laporan','')::integer;
    v_actor := nullif(p_payload->>'id_user','')::integer;
    if v_id is null or v_actor is null then
      raise exception using errcode = '22023', message = 'Data konfirmasi serah-terima tidak valid.';
    end if;
    select * into v_report from public.laporan where id_laporan=v_id for update;
    if not found then
      raise exception using errcode = 'P0002', message = 'Laporan tidak ditemukan.';
    end if;
    if v_report.status <> 'siap_diambil' then
      raise exception using errcode = 'P0001', message = 'Laporan ini tidak sedang menunggu serah terima.';
    end if;
    select id_user into v_owner from public.klaim
      where id_laporan=v_id and status_klaim='diterima'
      order by id_klaim desc limit 1;
    v_is_finder := v_report.id_user=v_actor;
    v_is_owner := v_owner=v_actor;
    if not coalesce(v_is_finder,false) and not coalesce(v_is_owner,false) then
      raise exception using errcode = '42501', message = 'Hanya penemu dan pemilik terverifikasi yang dapat mengonfirmasi serah terima.';
    end if;
    if (v_is_finder and v_report.konfirmasi_penemu)
       or (v_is_owner and v_report.konfirmasi_pemilik) then
      raise exception using errcode = 'P0001', message = 'Anda sudah mengonfirmasi serah terima ini.';
    end if;
    update public.laporan set
      konfirmasi_penemu=case when v_is_finder then true else konfirmasi_penemu end,
      konfirmasi_pemilik=case when v_is_owner then true else konfirmasi_pemilik end
      where id_laporan=v_id;
    v_complete := case when v_is_finder then v_report.konfirmasi_pemilik else v_report.konfirmasi_penemu end;
    v_message := 'Serah terima "'||v_report.nama_barang||'" telah dikonfirmasi oleh kedua pihak. Barang resmi dikembalikan.';
    if v_complete then
      update public.laporan set status='dikembalikan' where id_laporan=v_id;
      insert into public.notifikasi(id_user,judul,pesan,id_laporan)
        values(v_report.id_user,'Serah terima selesai',v_message,v_id),
          (v_owner,'Serah terima selesai',v_message,v_id);
      for v_admin in select id_user from public.users where role='admin' and status_akun='aktif' loop
        insert into public.notifikasi(id_user,judul,pesan,id_laporan)
          values(v_admin.id_user,'Serah terima selesai',v_message,v_id);
      end loop;
    else
      insert into public.notifikasi(id_user,judul,pesan,id_laporan)
        values(case when v_is_finder then v_owner else v_report.id_user end,
          'Menunggu konfirmasi Anda',
          coalesce(nullif(p_payload->>'nama_pengguna',''),'Pengguna')||
          ' sudah mengonfirmasi serah terima "'||v_report.nama_barang||
          '". Silakan konfirmasi juga setelah barang diterima/diserahkan.',v_id);
    end if;
    return jsonb_build_object('success',true,'selesai',v_complete,'id_laporan',v_id);
  else
    raise exception using errcode = '22023', message = 'Aksi transaksi tidak dikenal.';
  end if;
end;
$function$;

revoke all on function public.findcampus_atomic_transition(text,jsonb) from public;
revoke all on function public.findcampus_atomic_transition(text,jsonb) from anon, authenticated;
grant execute on function public.findcampus_atomic_transition(text,jsonb) to service_role;
