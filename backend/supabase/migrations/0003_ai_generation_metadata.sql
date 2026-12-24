ALTER TABLE public.generation_logs
  ADD COLUMN IF NOT EXISTS repaired boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS mocked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS node_count integer,
  ADD COLUMN IF NOT EXISTS depth integer;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'generation_logs_node_count_nonnegative'
      AND conrelid = 'public.generation_logs'::regclass
  ) THEN
    ALTER TABLE public.generation_logs
      ADD CONSTRAINT generation_logs_node_count_nonnegative
        CHECK (node_count IS NULL OR node_count >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'generation_logs_depth_nonnegative'
      AND conrelid = 'public.generation_logs'::regclass
  ) THEN
    ALTER TABLE public.generation_logs
      ADD CONSTRAINT generation_logs_depth_nonnegative
        CHECK (depth IS NULL OR depth >= 0);
  END IF;
END $$;
