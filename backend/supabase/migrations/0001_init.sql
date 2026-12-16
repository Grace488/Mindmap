-- =============================================================================
-- MindMap AI — Migrasi Awal Database (SKPL v1.0)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Trigger helper untuk auto-update kolom updated_at
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Tabel projects
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.projects (
  project_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 100),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  source_text text,
  map_type text NOT NULL DEFAULT 'summary'
    CHECK (map_type IN ('summary', 'brainstorming', 'planning')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_projects_user_id_updated_at
  ON public.projects (user_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_projects_updated_at ON public.projects;
CREATE TRIGGER trg_projects_updated_at
  BEFORE UPDATE ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Tabel mindmap_nodes
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mindmap_nodes (
  node_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(project_id) ON DELETE CASCADE,
  parent_id uuid REFERENCES public.mindmap_nodes(node_id) ON DELETE CASCADE
    DEFERRABLE INITIALLY DEFERRED,
  label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  node_type text NOT NULL DEFAULT 'branch'
    CHECK (node_type IN ('root', 'branch', 'leaf')),
  position_x double precision NOT NULL DEFAULT 0,
  position_y double precision NOT NULL DEFAULT 0,
  order_index integer NOT NULL DEFAULT 0 CHECK (order_index >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mindmap_nodes_no_self_parent
    CHECK (parent_id IS NULL OR parent_id <> node_id),
  CONSTRAINT mindmap_nodes_root_parent_consistency
    CHECK (
      (node_type = 'root' AND parent_id IS NULL) OR
      (node_type <> 'root' AND parent_id IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_mindmap_nodes_project_id
  ON public.mindmap_nodes (project_id);

CREATE INDEX IF NOT EXISTS idx_mindmap_nodes_parent_id
  ON public.mindmap_nodes (parent_id);

-- Maksimal satu node root (parent_id IS NULL) per proyek
CREATE UNIQUE INDEX IF NOT EXISTS uq_mindmap_nodes_single_root
  ON public.mindmap_nodes (project_id)
  WHERE parent_id IS NULL;

-- -----------------------------------------------------------------------------
-- 4. Tabel mindmap_edges (relasi silang / penghubung antar node dalam proyek)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mindmap_edges (
  edge_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(project_id) ON DELETE CASCADE,
  source_node_id uuid NOT NULL REFERENCES public.mindmap_nodes(node_id) ON DELETE CASCADE
    DEFERRABLE INITIALLY DEFERRED,
  target_node_id uuid NOT NULL REFERENCES public.mindmap_nodes(node_id) ON DELETE CASCADE
    DEFERRABLE INITIALLY DEFERRED,
  relation_label text NOT NULL DEFAULT '' CHECK (char_length(relation_label) <= 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mindmap_edges_no_self_loop
    CHECK (source_node_id <> target_node_id),
  CONSTRAINT uq_mindmap_edges_project_pair
    UNIQUE (project_id, source_node_id, target_node_id)
);

CREATE INDEX IF NOT EXISTS idx_mindmap_edges_project_id
  ON public.mindmap_edges (project_id);

-- -----------------------------------------------------------------------------
-- 5. Tabel generation_logs (tanpa menyimpan teks sumber / data sensitif)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.generation_logs (
  log_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid REFERENCES public.projects(project_id) ON DELETE SET NULL,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  operation_type text NOT NULL CHECK (operation_type IN ('generate', 'expand')),
  model_name text NOT NULL,
  status text NOT NULL CHECK (status IN ('success', 'repaired', 'fallback', 'failed')),
  error_code text,
  latency_ms integer NOT NULL DEFAULT 0 CHECK (latency_ms >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_generation_logs_user_created
  ON public.generation_logs (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_generation_logs_project_id
  ON public.generation_logs (project_id);

-- -----------------------------------------------------------------------------
-- 6. Row Level Security (RLS) pada semua tabel
-- -----------------------------------------------------------------------------
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mindmap_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mindmap_edges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.generation_logs ENABLE ROW LEVEL SECURITY;

-- Policy projects: pengguna hanya bisa membaca & mengubah proyek miliknya
DROP POLICY IF EXISTS projects_select_own ON public.projects;
CREATE POLICY projects_select_own
  ON public.projects FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS projects_insert_own ON public.projects;
CREATE POLICY projects_insert_own
  ON public.projects FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS projects_update_own ON public.projects;
CREATE POLICY projects_update_own
  ON public.projects FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS projects_delete_own ON public.projects;
CREATE POLICY projects_delete_own
  ON public.projects FOR DELETE
  USING (auth.uid() = user_id);

-- Policy mindmap_nodes: akses mengikuti kepemilikan proyek
DROP POLICY IF EXISTS mindmap_nodes_owner_all ON public.mindmap_nodes;
CREATE POLICY mindmap_nodes_owner_all
  ON public.mindmap_nodes FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.project_id = mindmap_nodes.project_id
        AND p.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.project_id = mindmap_nodes.project_id
        AND p.user_id = auth.uid()
    )
  );

-- Policy mindmap_edges: akses mengikuti kepemilikan proyek
DROP POLICY IF EXISTS mindmap_edges_owner_all ON public.mindmap_edges;
CREATE POLICY mindmap_edges_owner_all
  ON public.mindmap_edges FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.project_id = mindmap_edges.project_id
        AND p.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.project_id = mindmap_edges.project_id
        AND p.user_id = auth.uid()
    )
  );

-- Policy generation_logs: pengguna hanya melihat dan mencatat log miliknya
DROP POLICY IF EXISTS generation_logs_select_own ON public.generation_logs;
CREATE POLICY generation_logs_select_own
  ON public.generation_logs FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS generation_logs_insert_own ON public.generation_logs;
CREATE POLICY generation_logs_insert_own
  ON public.generation_logs FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 7. RPC Simpan Atomic dalam Satu Transaksi: save_project_graph
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.save_project_graph(
  p_project_id uuid,
  p_nodes jsonb,
  p_edges jsonb DEFAULT '[]'::jsonb,
  p_title text DEFAULT NULL
)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_owner_id uuid;
  v_updated_at timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE = '42501';
  END IF;

  SELECT user_id INTO v_owner_id
  FROM public.projects
  WHERE project_id = p_project_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Proyek tidak ditemukan' USING ERRCODE = 'P0002';
  END IF;

  IF v_owner_id <> auth.uid() THEN
    RAISE EXCEPTION 'Akses ke proyek ditolak' USING ERRCODE = '42501';
  END IF;

  IF jsonb_typeof(p_nodes) <> 'array' OR jsonb_array_length(p_nodes) = 0 THEN
    RAISE EXCEPTION 'Daftar node tidak boleh kosong' USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(p_edges) <> 'array' THEN
    RAISE EXCEPTION 'Daftar edge harus berupa array' USING ERRCODE = '22023';
  END IF;

  -- Hapus graph lama proyek secara atomik (jika gagal di bawah, transaksi rollback)
  DELETE FROM public.mindmap_edges WHERE project_id = p_project_id;
  DELETE FROM public.mindmap_nodes WHERE project_id = p_project_id;

  -- Insert seluruh node baru
  INSERT INTO public.mindmap_nodes (
    node_id,
    project_id,
    parent_id,
    label,
    description,
    node_type,
    position_x,
    position_y,
    order_index
  )
  SELECT
    n.node_id,
    p_project_id,
    n.parent_id,
    n.label,
    COALESCE(n.description, ''),
    n.node_type,
    COALESCE(n.position_x, 0),
    COALESCE(n.position_y, 0),
    COALESCE(n.order_index, 0)
  FROM jsonb_to_recordset(p_nodes) AS n(
    node_id uuid,
    parent_id uuid,
    label text,
    description text,
    node_type text,
    position_x double precision,
    position_y double precision,
    order_index integer
  );

  -- Validasi bahwa seluruh parent_id berada di proyek yang sama
  IF EXISTS (
    SELECT 1
    FROM public.mindmap_nodes child
    LEFT JOIN public.mindmap_nodes parent
      ON parent.node_id = child.parent_id
      AND parent.project_id = p_project_id
    WHERE child.project_id = p_project_id
      AND child.parent_id IS NOT NULL
      AND parent.node_id IS NULL
  ) THEN
    RAISE EXCEPTION 'parent_id merujuk node di luar proyek' USING ERRCODE = '23503';
  END IF;

  -- Insert edge tambahan/relasi dalam proyek
  INSERT INTO public.mindmap_edges (
    edge_id,
    project_id,
    source_node_id,
    target_node_id,
    relation_label
  )
  SELECT
    COALESCE(e.edge_id, gen_random_uuid()),
    p_project_id,
    e.source_node_id,
    e.target_node_id,
    COALESCE(e.relation_label, '')
  FROM jsonb_to_recordset(p_edges) AS e(
    edge_id uuid,
    source_node_id uuid,
    target_node_id uuid,
    relation_label text
  );

  -- Validasi bahwa source & target edge berada di proyek yang sama
  IF EXISTS (
    SELECT 1
    FROM public.mindmap_edges edge
    LEFT JOIN public.mindmap_nodes src
      ON src.node_id = edge.source_node_id AND src.project_id = p_project_id
    LEFT JOIN public.mindmap_nodes tgt
      ON tgt.node_id = edge.target_node_id AND tgt.project_id = p_project_id
    WHERE edge.project_id = p_project_id
      AND (src.node_id IS NULL OR tgt.node_id IS NULL)
  ) THEN
    RAISE EXCEPTION 'Edge merujuk node di luar proyek' USING ERRCODE = '23503';
  END IF;

  UPDATE public.projects
  SET
    title = COALESCE(NULLIF(btrim(p_title), ''), title),
    updated_at = now()
  WHERE project_id = p_project_id
  RETURNING updated_at INTO v_updated_at;

  RETURN v_updated_at;
END;
$$;

-- -----------------------------------------------------------------------------
-- 8. RPC Buat Proyek + Graph Awal dalam Satu Transaksi: create_project_with_graph
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_project_with_graph(
  p_title text,
  p_description text DEFAULT '',
  p_source_text text DEFAULT NULL,
  p_map_type text DEFAULT 'summary',
  p_nodes jsonb DEFAULT '[]'::jsonb,
  p_edges jsonb DEFAULT '[]'::jsonb
)
RETURNS TABLE (
  project_id uuid,
  created_at timestamptz,
  updated_at timestamptz
)
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_user_id uuid;
  v_project_id uuid;
  v_created_at timestamptz;
  v_updated_at timestamptz;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Autentikasi diperlukan' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.projects (user_id, title, description, source_text, map_type)
  VALUES (v_user_id, p_title, COALESCE(p_description, ''), p_source_text, p_map_type)
  RETURNING projects.project_id, projects.created_at, projects.updated_at
  INTO v_project_id, v_created_at, v_updated_at;

  v_updated_at := public.save_project_graph(v_project_id, p_nodes, p_edges, p_title);

  RETURN QUERY SELECT v_project_id, v_created_at, v_updated_at;
END;
$$;
