-- Give every new account a beta plan as part of signup.
-- The plan insert sits in its own block: a failure there must not roll back the
-- profile, because this function runs inside the signup transaction.
--
-- Rollback: supabase/migrations/rollback/20261203105000_signup_beta_plan_down.sql

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (id, full_name, avatar_url, mailing_list_consent)
  VALUES (
    NEW.id,
    coalesce(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name'),
    coalesce(NEW.raw_user_meta_data->>'avatar_url', NEW.raw_user_meta_data->>'picture'),
    coalesce((NEW.raw_user_meta_data->>'mailing_list_consent') = 'true', false)
  );

  BEGIN
    INSERT INTO public.user_plans (user_id, plan, expires_at, note, source, is_active)
    VALUES (NEW.id, 'beta', NULL, 'signup', 'manual', true)
    ON CONFLICT (user_id) DO NOTHING;
  EXCEPTION
    WHEN OTHERS THEN
      RAISE WARNING 'handle_new_user: beta plan was not assigned for %', NEW.id;
  END;

  RETURN NEW;
END;
$function$;

COMMENT ON FUNCTION public.handle_new_user() IS
  'Creates the profile on signup, then assigns an active beta plan. A plan-insert failure does not roll back the profile.';
