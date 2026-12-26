BEGIN;

CREATE TABLE IF NOT EXISTS public.api_rate_limit_counters (
  identity_hash text NOT NULL CHECK (identity_hash ~ '^[0-9a-f]{64}$'),
  scope text NOT NULL CHECK (
    scope IN ('ai_minute', 'ai_day', 'project_write_minute')
  ),
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL CHECK (request_count > 0),
  PRIMARY KEY (identity_hash, scope)
);

ALTER TABLE public.api_rate_limit_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.api_rate_limit_counters FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.api_rate_limit_counters TO service_role;

CREATE OR REPLACE FUNCTION public.consume_api_rate_limit(
  p_identity_hash text,
  p_scope text,
  p_max_requests integer,
  p_window_seconds integer
)
RETURNS TABLE (allowed boolean, retry_after_seconds integer)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_now timestamptz;
  v_window_started_at timestamptz;
  v_request_count integer;
BEGIN
  IF p_identity_hash IS NULL
    OR p_identity_hash !~ '^[0-9a-f]{64}$'
    OR p_scope IS NULL
    OR p_scope NOT IN ('ai_minute', 'ai_day', 'project_write_minute')
    OR p_max_requests IS NULL
    OR p_max_requests <= 0
    OR p_window_seconds IS NULL
    OR p_window_seconds NOT IN (60, 86400)
    OR (p_scope = 'ai_day' AND p_window_seconds <> 86400)
    OR (p_scope <> 'ai_day' AND p_window_seconds <> 60)
  THEN
    RAISE EXCEPTION 'Invalid rate limit parameters' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_identity_hash || ':' || p_scope, 0)
  );

  v_now := pg_catalog.clock_timestamp();
  v_window_started_at := pg_catalog.to_timestamp(
    pg_catalog.floor(pg_catalog.date_part('epoch', v_now) / p_window_seconds) * p_window_seconds
  );

  INSERT INTO public.api_rate_limit_counters AS counters (
    identity_hash,
    scope,
    window_started_at,
    request_count
  )
  VALUES (p_identity_hash, p_scope, v_window_started_at, 1)
  ON CONFLICT (identity_hash, scope) DO UPDATE
  SET
    window_started_at = EXCLUDED.window_started_at,
    request_count = CASE
      WHEN counters.window_started_at = EXCLUDED.window_started_at
        THEN counters.request_count + 1
      ELSE 1
    END
  RETURNING counters.window_started_at, counters.request_count
  INTO v_window_started_at, v_request_count;

  allowed := v_request_count <= p_max_requests;
  retry_after_seconds := GREATEST(
    1,
    CEIL(
      EXTRACT(
        epoch FROM (
          v_window_started_at
          + pg_catalog.make_interval(secs => p_window_seconds)
          - v_now
        )
      )
    )::integer
  );
  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_api_rate_limit(text, text, integer, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_api_rate_limit(text, text, integer, integer)
  TO service_role;

COMMIT;
