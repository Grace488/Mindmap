-- Ganti USER_A dan USER_B dengan UUID dua pengguna nyata di auth.users.
-- Jalankan di Supabase SQL Editor pada database uji, bukan database produksi.
BEGIN;
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  v_user_a uuid := 'USER_A';
  v_user_b uuid := 'USER_B';
  v_project_id uuid;
  v_updated_at timestamptz;
  v_found boolean;
  v_node_count integer;
BEGIN
  IF has_table_privilege(
    'authenticated',
    'public.api_rate_limit_counters',
    'SELECT'
  ) THEN
    RAISE EXCEPTION 'GAGAL: authenticated dapat membaca counter rate limit.';
  END IF;
  IF has_function_privilege(
    'authenticated',
    'public.consume_api_rate_limit(text,text,integer,integer)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'GAGAL: authenticated dapat menjalankan RPC rate limit.';
  END IF;
  IF NOT has_function_privilege(
    'service_role',
    'public.consume_api_rate_limit(text,text,integer,integer)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'GAGAL: service_role tidak dapat menjalankan RPC rate limit.';
  END IF;
  RAISE NOTICE 'LULUS: counter/RPC rate limit hanya tersedia untuk server.';

  PERFORM set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_user_a::text, 'role', 'authenticated')::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', v_user_a::text, true);

  SELECT project_id INTO v_project_id
  FROM public.create_project_graph(
    'Verifikasi sementara',
    '[{"node_id":"root","parent_id":null,"label":"Root","description":"","node_type":"root","order_index":0,"position_x":0,"position_y":0}]'::jsonb,
    '[]'::jsonb
  );

  SELECT EXISTS (
    SELECT 1 FROM public.projects WHERE project_id = v_project_id
  ) INTO v_found;
  IF NOT v_found THEN RAISE EXCEPTION 'GAGAL: user A tidak dapat membaca proyeknya.'; END IF;
  RAISE NOTICE 'LULUS: user A membuat dan membaca proyek.';

  SELECT updated_at INTO v_updated_at
  FROM public.projects WHERE project_id = v_project_id;
  UPDATE public.projects SET title = 'Verifikasi sementara 2'
  WHERE project_id = v_project_id;

  BEGIN
    PERFORM public.save_project_graph(
      v_project_id,
      NULL,
      '[{"node_id":"root","parent_id":null,"label":"Root","description":"","node_type":"root","order_index":0,"position_x":0,"position_y":0}]'::jsonb,
      '[]'::jsonb,
      v_updated_at
    );
    RAISE EXCEPTION 'GAGAL: expected_updated_at lama tidak ditolak.' USING ERRCODE = 'Z0001';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    RAISE NOTICE 'LULUS: expected_updated_at lama ditolak sebagai conflict.';
  END;

  BEGIN
    PERFORM public.create_project_graph(
      'Dua root tidak valid',
      '[{"node_id":"r1","parent_id":null,"label":"Root 1","node_type":"root"},{"node_id":"r2","parent_id":null,"label":"Root 2","node_type":"root"}]'::jsonb,
      '[]'::jsonb
    );
    RAISE EXCEPTION 'GAGAL: dua root diterima.' USING ERRCODE = 'Z0001';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    RAISE NOTICE 'LULUS: dua root ditolak.';
  END;

  PERFORM set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_user_b::text, 'role', 'authenticated')::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', v_user_b::text, true);
  SELECT EXISTS (
    SELECT 1 FROM public.projects WHERE project_id = v_project_id
  ) INTO v_found;
  IF v_found THEN RAISE EXCEPTION 'GAGAL: user B melihat proyek user A.'; END IF;
  RAISE NOTICE 'LULUS: RLS menyembunyikan proyek A dari user B.';

  UPDATE public.projects SET title = 'Tidak boleh'
  WHERE project_id = v_project_id;
  GET DIAGNOSTICS v_node_count = ROW_COUNT;
  IF v_node_count <> 0 THEN RAISE EXCEPTION 'GAGAL: user B mengubah proyek A.'; END IF;

  BEGIN
    PERFORM public.save_project_graph(
      v_project_id,
      NULL,
      '[{"node_id":"root","parent_id":null,"label":"Root","node_type":"root"}]'::jsonb,
      '[]'::jsonb,
      NULL
    );
    RAISE EXCEPTION 'GAGAL: user B dapat menyimpan proyek A.';
  EXCEPTION WHEN SQLSTATE 'P0002' THEN
    RAISE NOTICE 'LULUS: user B tidak dapat menyimpan proyek A.';
  END;

  DELETE FROM public.projects WHERE project_id = v_project_id;
  GET DIAGNOSTICS v_node_count = ROW_COUNT;
  IF v_node_count <> 0 THEN RAISE EXCEPTION 'GAGAL: user B menghapus proyek A.'; END IF;
  RAISE NOTICE 'LULUS: user B tidak dapat mengubah atau menghapus proyek A.';

  PERFORM set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_user_a::text, 'role', 'authenticated')::text,
    true
  );
  PERFORM set_config('request.jwt.claim.sub', v_user_a::text, true);

  BEGIN
    SELECT project_id INTO v_project_id
    FROM public.create_project_graph(
      'Orphan tidak valid',
      '[{"node_id":"root","parent_id":null,"label":"Root","node_type":"root"},{"node_id":"child","parent_id":"missing","label":"Orphan","node_type":"leaf"}]'::jsonb,
      '[]'::jsonb
    );
    SET CONSTRAINTS mindmap_nodes_parent_same_project_fkey IMMEDIATE;
    RAISE EXCEPTION 'GAGAL: node orphan diterima.';
  EXCEPTION WHEN foreign_key_violation THEN
    RAISE NOTICE 'LULUS: node orphan ditolak oleh foreign key.';
  END;

  SELECT project_id INTO v_project_id
  FROM public.create_project_graph(
    'Hapus cascade',
    '[{"node_id":"root","parent_id":null,"label":"Root","node_type":"root"},{"node_id":"child","parent_id":"root","label":"Child","node_type":"leaf"}]'::jsonb,
    '[]'::jsonb
  );
  DELETE FROM public.projects WHERE project_id = v_project_id;
  SELECT count(*) INTO v_node_count
  FROM public.mindmap_nodes WHERE project_id = v_project_id;
  IF v_node_count <> 0 THEN RAISE EXCEPTION 'GAGAL: node tidak ikut terhapus.'; END IF;
  RAISE NOTICE 'LULUS: penghapusan proyek menghapus node.';
END;
$$;

ROLLBACK;
