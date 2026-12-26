-- Migrasi ini menyesuaikan skema yang sudah dipakai aplikasi tanpa mengubah
-- migrasi lama yang mungkin sudah dijalankan di database pengguna.
BEGIN;

-- ID dari modul AI adalah string dan hanya unik di dalam satu proyek.
ALTER TABLE public.mindmap_edges
  DROP CONSTRAINT IF EXISTS mindmap_edges_source_node_id_fkey,
  DROP CONSTRAINT IF EXISTS mindmap_edges_target_node_id_fkey,
  DROP CONSTRAINT IF EXISTS mindmap_edges_pkey,
  DROP CONSTRAINT IF EXISTS uq_mindmap_edges_project_pair;

ALTER TABLE public.mindmap_nodes
  DROP CONSTRAINT IF EXISTS mindmap_nodes_parent_id_fkey,
  DROP CONSTRAINT IF EXISTS mindmap_nodes_pkey;

ALTER TABLE public.mindmap_nodes
  ALTER COLUMN node_id DROP DEFAULT,
  ALTER COLUMN node_id TYPE text USING node_id::text,
  ALTER COLUMN parent_id TYPE text USING parent_id::text;

ALTER TABLE public.mindmap_edges
  ALTER COLUMN edge_id DROP DEFAULT,
  ALTER COLUMN edge_id TYPE text USING edge_id::text,
  ALTER COLUMN source_node_id TYPE text USING source_node_id::text,
  ALTER COLUMN target_node_id TYPE text USING target_node_id::text;

ALTER TABLE public.mindmap_nodes
  ADD CONSTRAINT mindmap_nodes_pkey PRIMARY KEY (project_id, node_id),
  ADD CONSTRAINT mindmap_nodes_parent_same_project_fkey
    FOREIGN KEY (project_id, parent_id)
    REFERENCES public.mindmap_nodes(project_id, node_id)
    ON DELETE CASCADE
    DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE public.mindmap_edges
  ADD CONSTRAINT mindmap_edges_pkey PRIMARY KEY (project_id, edge_id),
  ADD CONSTRAINT mindmap_edges_source_same_project_fkey
    FOREIGN KEY (project_id, source_node_id)
    REFERENCES public.mindmap_nodes(project_id, node_id)
    ON DELETE CASCADE
    DEFERRABLE INITIALLY DEFERRED,
  ADD CONSTRAINT mindmap_edges_target_same_project_fkey
    FOREIGN KEY (project_id, target_node_id)
    REFERENCES public.mindmap_nodes(project_id, node_id)
    ON DELETE CASCADE
    DEFERRABLE INITIALLY DEFERRED,
  ADD CONSTRAINT uq_mindmap_edges_project_pair
    UNIQUE (project_id, source_node_id, target_node_id);

ALTER TABLE public.mindmap_nodes
  ADD CONSTRAINT mindmap_nodes_position_x_finite
    CHECK (position_x > '-Infinity'::double precision AND position_x < 'Infinity'::double precision)
    NOT VALID,
  ADD CONSTRAINT mindmap_nodes_position_y_finite
    CHECK (position_y > '-Infinity'::double precision AND position_y < 'Infinity'::double precision)
    NOT VALID;

ALTER TABLE public.mindmap_nodes
  VALIDATE CONSTRAINT mindmap_nodes_position_x_finite,
  VALIDATE CONSTRAINT mindmap_nodes_position_y_finite;

CREATE INDEX IF NOT EXISTS idx_mindmap_nodes_project_parent_order
  ON public.mindmap_nodes (project_id, parent_id, order_index);

ALTER TABLE public.generation_logs
  ADD COLUMN IF NOT EXISTS client_key text,
  ADD COLUMN IF NOT EXISTS duration_ms integer;

UPDATE public.generation_logs
SET duration_ms = latency_ms
WHERE duration_ms IS NULL;

ALTER TABLE public.generation_logs
  ALTER COLUMN duration_ms SET DEFAULT 0,
  ALTER COLUMN duration_ms SET NOT NULL,
  DROP CONSTRAINT IF EXISTS generation_logs_status_check,
  ADD CONSTRAINT generation_logs_status_check
    CHECK (status IN ('success', 'error', 'repaired', 'fallback', 'failed'));

CREATE INDEX IF NOT EXISTS idx_generation_logs_user_created
  ON public.generation_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_generation_logs_client_created
  ON public.generation_logs (client_key, created_at DESC);

-- Penulisan generation_logs dilakukan oleh server dengan service role saja.
DROP POLICY IF EXISTS generation_logs_insert_own ON public.generation_logs;
DROP POLICY IF EXISTS generation_logs_select_own ON public.generation_logs;
CREATE POLICY generation_logs_select_own
  ON public.generation_logs FOR SELECT
  USING (auth.uid() = user_id);

REVOKE ALL ON TABLE public.projects, public.mindmap_nodes,
  public.mindmap_edges, public.generation_logs FROM anon, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.projects, public.mindmap_nodes, public.mindmap_edges TO authenticated;
GRANT SELECT ON TABLE public.generation_logs TO authenticated;
GRANT ALL ON TABLE public.projects, public.mindmap_nodes,
  public.mindmap_edges, public.generation_logs TO service_role;

CREATE OR REPLACE FUNCTION public.create_project_graph(
  p_title text,
  p_nodes jsonb,
  p_edges jsonb
)
RETURNS public.projects
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_project public.projects;
  v_node_count integer;
  v_edge_count integer;
  v_root_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_nodes) IS DISTINCT FROM 'array'
     OR jsonb_typeof(p_edges) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE = 'P0001';
  END IF;

  SELECT jsonb_array_length(p_nodes), jsonb_array_length(p_edges)
  INTO v_node_count, v_edge_count;
  SELECT count(*) INTO v_root_count
  FROM jsonb_array_elements(p_nodes) AS node
  WHERE node->'parent_id' IS NULL OR node->'parent_id' = 'null'::jsonb;

  IF v_node_count > 300 OR v_edge_count > 300 OR v_root_count <> 1 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.projects (user_id, title)
  VALUES (auth.uid(), p_title)
  RETURNING * INTO v_project;

  INSERT INTO public.mindmap_nodes (
    project_id, node_id, parent_id, label, description, node_type,
    order_index, position_x, position_y
  )
  SELECT
    v_project.project_id, node.node_id, node.parent_id, node.label,
    COALESCE(node.description, ''), node.node_type,
    COALESCE(node.order_index, 0), COALESCE(node.position_x, 0),
    COALESCE(node.position_y, 0)
  FROM jsonb_to_recordset(p_nodes) AS node(
    node_id text, parent_id text, label text, description text, node_type text,
    order_index integer, position_x double precision, position_y double precision
  );

  INSERT INTO public.mindmap_edges (
    project_id, edge_id, source_node_id, target_node_id, relation_label
  )
  SELECT
    v_project.project_id, edge.edge_id, edge.source_node_id,
    edge.target_node_id, COALESCE(edge.relation_label, '')
  FROM jsonb_to_recordset(p_edges) AS edge(
    edge_id text, source_node_id text, target_node_id text, relation_label text
  );

  RETURN v_project;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_project_graph(
  p_project_id uuid,
  p_title text,
  p_nodes jsonb,
  p_edges jsonb,
  p_expected_updated_at timestamptz
)
RETURNS public.projects
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_project public.projects;
  v_node_count integer;
  v_edge_count integer;
  v_root_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHORIZED' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_project
  FROM public.projects
  WHERE project_id = p_project_id AND user_id = auth.uid()
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;
  IF p_expected_updated_at IS NOT NULL
     AND p_expected_updated_at IS DISTINCT FROM v_project.updated_at THEN
    RAISE EXCEPTION 'CONFLICT' USING ERRCODE = 'P0001';
  END IF;
  IF jsonb_typeof(p_nodes) IS DISTINCT FROM 'array'
     OR jsonb_typeof(p_edges) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE = 'P0001';
  END IF;

  SELECT jsonb_array_length(p_nodes), jsonb_array_length(p_edges)
  INTO v_node_count, v_edge_count;
  SELECT count(*) INTO v_root_count
  FROM jsonb_array_elements(p_nodes) AS node
  WHERE node->'parent_id' IS NULL OR node->'parent_id' = 'null'::jsonb;
  IF v_node_count > 300 OR v_edge_count > 300 OR v_root_count <> 1 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR' USING ERRCODE = 'P0001';
  END IF;

  DELETE FROM public.mindmap_edges WHERE project_id = p_project_id;
  DELETE FROM public.mindmap_nodes WHERE project_id = p_project_id;

  INSERT INTO public.mindmap_nodes (
    project_id, node_id, parent_id, label, description, node_type,
    order_index, position_x, position_y
  )
  SELECT
    p_project_id, node.node_id, node.parent_id, node.label,
    COALESCE(node.description, ''), node.node_type,
    COALESCE(node.order_index, 0), COALESCE(node.position_x, 0),
    COALESCE(node.position_y, 0)
  FROM jsonb_to_recordset(p_nodes) AS node(
    node_id text, parent_id text, label text, description text, node_type text,
    order_index integer, position_x double precision, position_y double precision
  );

  INSERT INTO public.mindmap_edges (
    project_id, edge_id, source_node_id, target_node_id, relation_label
  )
  SELECT
    p_project_id, edge.edge_id, edge.source_node_id,
    edge.target_node_id, COALESCE(edge.relation_label, '')
  FROM jsonb_to_recordset(p_edges) AS edge(
    edge_id text, source_node_id text, target_node_id text, relation_label text
  );

  UPDATE public.projects
  SET title = COALESCE(p_title, title), updated_at = now()
  WHERE project_id = p_project_id
  RETURNING * INTO v_project;

  RETURN v_project;
END;
$$;

REVOKE ALL ON FUNCTION public.create_project_graph(text, jsonb, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_project_graph(uuid, text, jsonb, jsonb, timestamptz)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_project_graph(text, jsonb, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_project_graph(uuid, text, jsonb, jsonb, timestamptz)
  TO authenticated;

COMMIT;
