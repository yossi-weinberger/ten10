-- Rollback for 20261203105000_signup_beta_plan.sql
-- After running: supabase migration repair --status reverted 20261203105000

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
  RETURN NEW;
END;
$function$;

COMMENT ON FUNCTION public.handle_new_user() IS
  'Trigger function to create profile on user signup, capturing full_name, avatar_url, and mailing_list_consent from metadata.';
