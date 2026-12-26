-- Rollback hanya aman sebelum ada ID non-UUID yang dibuat oleh API baru.
BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.mindmap_nodes
    WHERE node_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR (parent_id IS NOT NULL AND parent_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
  ) OR EXISTS (
    SELECT 1 FROM public.mindmap_edges
    WHERE edge_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR source_node_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR target_node_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ) THEN
    RAISE EXCEPTION 'Rollback dibatalkan: ada ID teks yang tidak bisa dikonversi kembali ke UUID.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.generation_logs WHERE status NOT IN ('success', 'repaired', 'fallback', 'failed')
  ) THEN
    RAISE EXCEPTION 'Rollback dibatalkan: generation_logs berisi status yang tidak didukung skema lama.';
  END IF;
END;
$$;

DROP FUNCTION IF EXISTS public.create_project_graph(text, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.save_project_graph(uuid, text, jsonb, jsonb, timestamptz);

ALTER TABLE public.mindmap_edges
  DROP CONSTRAINT IF EXISTS mindmap_edges_source_same_project_fkey,
  DROP CONSTRAINT IF EXISTS mindmap_edges_target_same_project_fkey,
  DROP CONSTRAINT IF EXISTS mindmap_edges_pkey,
  DROP CONSTRAINT IF EXISTS uq_mindmap_edges_project_pair;
ALTER TABLE public.mindmap_nodes
  DROP CONSTRAINT IF EXISTS mindmap_nodes_parent_same_project_fkey,
  DROP CONSTRAINT IF EXISTS mindmap_nodes_pkey,
  DROP CONSTRAINT IF EXISTS mindmap_nodes_position_x_finite,
  DROP CONSTRAINT IF EXISTS mindmap_nodes_position_y_finite;

ALTER TABLE public.mindmap_nodes
  ALTER COLUMN node_id TYPE uuid USING node_id::uuid,
  ALTER COLUMN node_id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN parent_id TYPE uuid USING parent_id::uuid,
  ADD CONSTRAINT mindmap_nodes_pkey PRIMARY KEY (node_id),
  ADD CONSTRAINT mindmap_nodes_parent_id_fkey
    FOREIGN KEY (parent_id) REFERENCES public.mindmap_nodes(node_id)
    ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE public.mindmap_edges
  ALTER COLUMN edge_id TYPE uuid USING edge_id::uuid,
  ALTER COLUMN edge_id SET DEFAULT gen_random_uuid(),
  ALTER COLUMN source_node_id TYPE uuid USING source_node_id::uuid,
  ALTER COLUMN target_node_id TYPE uuid USING target_node_id::uuid,
  ADD CONSTRAINT mindmap_edges_pkey PRIMARY KEY (edge_id),
  ADD CONSTRAINT mindmap_edges_source_node_id_fkey
    FOREIGN KEY (source_node_id) REFERENCES public.mindmap_nodes(node_id)
    ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  ADD CONSTRAINT mindmap_edges_target_node_id_fkey
    FOREIGN KEY (target_node_id) REFERENCES public.mindmap_nodes(node_id)
    ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  ADD CONSTRAINT uq_mindmap_edges_project_pair
    UNIQUE (project_id, source_node_id, target_node_id);

DROP INDEX IF EXISTS public.idx_mindmap_nodes_project_parent_order;
DROP INDEX IF EXISTS public.idx_generation_logs_client_created;

ALTER TABLE public.generation_logs
  DROP CONSTRAINT IF EXISTS generation_logs_status_check,
  ADD CONSTRAINT generation_logs_status_check
    CHECK (status IN ('success', 'repaired', 'fallback', 'failed')),
  DROP COLUMN IF EXISTS client_key,
  DROP COLUMN IF EXISTS duration_ms;

CREATE POLICY generation_logs_insert_own
  ON public.generation_logs FOR INSERT
  WITH CHECK (auth.uid() = user_id);
GRANT INSERT ON TABLE public.generation_logs TO authenticated;

COMMIT;
