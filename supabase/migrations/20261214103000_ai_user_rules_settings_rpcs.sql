-- Assistant rules settings: let a signed-in user list all of their own rules
-- (active and disabled), re-enable a disabled rule, and hard-delete a rule.
--
-- ai.user_rules stays read-only for clients: authenticated keeps SELECT only and
-- the only policy stays user_rules_select. All writes go through these
-- SECURITY DEFINER RPCs, which touch only rows WHERE user_id = auth.uid().
-- Existing functions (list_ai_user_rules, disable_ai_user_rule,
-- approve_ai_user_rule, list_ai_reader_rules) and the classifier are unchanged.
-- The classifier and list_ai_reader_rules keep reading status = 'active' only.

CREATE FUNCTION public.list_ai_user_rules_all() RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'ai'
    AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', id,
    'name', match->>'name',
    'type', action->>'type',
    'status', status
  ) ORDER BY created_at, id), '[]'::jsonb)
  FROM ai.user_rules
  WHERE user_id = auth.uid()
    AND status IN ('active', 'disabled');
$$;

CREATE FUNCTION public.enable_ai_user_rule(p_rule_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'ai'
    AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_name text;
  v_type text;
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;

  -- Lock the caller's own rules so two concurrent enables cannot both pass the duplicate check.
  PERFORM 1
  FROM ai.user_rules
  WHERE user_id = v_uid
  FOR UPDATE;

  SELECT match->>'name', action->>'type'
  INTO v_name, v_type
  FROM ai.user_rules
  WHERE id = p_rule_id
    AND user_id = v_uid
    AND status = 'disabled';

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'NOT_FOUND');
  END IF;

  IF EXISTS (
    SELECT 1
    FROM ai.user_rules
    WHERE user_id = v_uid
      AND status = 'active'
      AND match->>'name' = v_name
      AND action->>'type' = v_type
  ) THEN
    RETURN jsonb_build_object('error', 'DUPLICATE_ACTIVE');
  END IF;

  UPDATE ai.user_rules
  SET status = 'active',
      version = version + 1,
      updated_at = now()
  WHERE id = p_rule_id
    AND user_id = v_uid
    AND status = 'disabled'
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    RETURN jsonb_build_object('error', 'NOT_FOUND');
  END IF;

  RETURN jsonb_build_object('enabled', true);
END;
$$;

-- Hard delete: the row is removed completely (approved by Yossi, 2026-12-14).
CREATE FUNCTION public.delete_ai_user_rule(p_rule_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'ai'
    AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;

  DELETE FROM ai.user_rules
  WHERE id = p_rule_id
    AND user_id = v_uid
    AND status IN ('active', 'disabled')
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    RETURN jsonb_build_object('error', 'NOT_FOUND');
  END IF;

  RETURN jsonb_build_object('deleted', true);
END;
$$;

REVOKE ALL ON FUNCTION public.list_ai_user_rules_all() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_ai_user_rules_all() TO authenticated;

REVOKE ALL ON FUNCTION public.enable_ai_user_rule(p_rule_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.enable_ai_user_rule(p_rule_id uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_ai_user_rule(p_rule_id uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_ai_user_rule(p_rule_id uuid) TO authenticated;
