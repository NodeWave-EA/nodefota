-- 1. List active sessions for the currently authenticated user
CREATE OR REPLACE FUNCTION public.get_user_sessions ()
  RETURNS TABLE (
    id uuid,
    created_at timestamptz,
    updated_at timestamptz,
    user_agent text,
    ip text)
  LANGUAGE sql
  SECURITY DEFINER
  SET search_path = ''
  AS $$
  SELECT
    s.id,
    s.created_at,
    s.updated_at,
    s.user_agent,
    host(s.ip) AS ip
  FROM
    auth.sessions s
  WHERE
    s.user_id = auth.uid ()
    AND (s.not_after IS NULL
      OR s.not_after > now())
    AND EXISTS (
      SELECT
        1
      FROM
        auth.refresh_tokens rt
      WHERE
        rt.session_id = s.id
        AND rt.revoked IS NOT TRUE)
  ORDER BY
    s.updated_at DESC;
$$;

-- 2. Revoke a specific session belonging to the currently authenticated user
CREATE OR REPLACE FUNCTION public.revoke_user_session (target_session_id uuid)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = ''
  AS $$
BEGIN
  IF auth.uid () IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  DELETE FROM auth.sessions
  WHERE id = target_session_id
    AND user_id = auth.uid ();
END;
$$;

-- Lock down execution permissions to authenticated operators only
REVOKE ALL ON FUNCTION public.get_user_sessions () FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_user_sessions () TO authenticated;

REVOKE ALL ON FUNCTION public.revoke_user_session (uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.revoke_user_session (uuid) TO authenticated;

