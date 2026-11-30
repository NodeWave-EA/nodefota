-- Permanently delete the currently authenticated operator and cascade all auth/linked records
CREATE OR REPLACE FUNCTION public.delete_current_user ()
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = ''
  AS $$
DECLARE
  target_uid uuid := auth.uid ();
BEGIN
  IF target_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  -- TODO: Add explicit cleanup here for any custom public tables without ON DELETE CASCADE:
  -- DELETE FROM public.api_keys WHERE user_id = target_uid;
  -- Delete the operator from auth.users (cascades to identities, sessions, MFA, passkeys, and FK tables)
  -- Storage objects are removed via the Storage API in the client before calling this RPC
  DELETE FROM auth.users
  WHERE id = target_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_current_user () FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.delete_current_user () TO authenticated;

