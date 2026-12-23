ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS decorations jsonb
  CHECK (decorations IS NULL OR jsonb_typeof(decorations) = 'object');

CREATE OR REPLACE FUNCTION public.save_project_document(
  p_project_id uuid,
  p_nodes jsonb,
  p_edges jsonb,
  p_title text,
  p_decorations jsonb
)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_updated_at timestamptz;
BEGIN
  IF p_decorations IS NULL OR jsonb_typeof(p_decorations) <> 'object' THEN
    RAISE EXCEPTION 'Dekorasi proyek harus berupa object JSON' USING ERRCODE = '22023';
  END IF;

  v_updated_at := public.save_project_graph(p_project_id, p_nodes, p_edges, p_title);

  UPDATE public.projects
  SET decorations = p_decorations
  WHERE project_id = p_project_id
    AND user_id = auth.uid()
  RETURNING updated_at INTO v_updated_at;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Proyek tidak ditemukan' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_updated_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_project_with_document(
  p_title text,
  p_description text,
  p_source_text text,
  p_map_type text,
  p_nodes jsonb,
  p_edges jsonb,
  p_decorations jsonb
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
  v_project_id uuid;
  v_created_at timestamptz;
  v_updated_at timestamptz;
BEGIN
  IF p_decorations IS NULL OR jsonb_typeof(p_decorations) <> 'object' THEN
    RAISE EXCEPTION 'Dekorasi proyek harus berupa object JSON' USING ERRCODE = '22023';
  END IF;

  SELECT created.project_id, created.created_at, created.updated_at
  INTO v_project_id, v_created_at, v_updated_at
  FROM public.create_project_with_graph(
    p_title,
    p_description,
    p_source_text,
    p_map_type,
    p_nodes,
    p_edges
  ) AS created;

  UPDATE public.projects
  SET decorations = p_decorations
  WHERE projects.project_id = v_project_id
    AND projects.user_id = auth.uid()
  RETURNING projects.updated_at INTO v_updated_at;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Proyek tidak ditemukan' USING ERRCODE = 'P0002';
  END IF;

  RETURN QUERY SELECT v_project_id, v_created_at, v_updated_at;
END;
$$;
