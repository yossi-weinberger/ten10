-- Accounts created after the manual beta grant and before signup started
-- assigning a plan. The signup trigger does not revisit them.
-- Safe to run again: only users who still have no plan row are inserted.
--
-- Rollback: supabase/migrations/rollback/20261203180000_backfill_signup_beta_gap_down.sql

INSERT INTO public.user_plans (user_id, plan, expires_at, note, source, is_active)
SELECT u.id, 'beta', NULL, 'signup backfill 2026-12-03', 'manual', true
FROM auth.users u
WHERE u.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.user_plans up WHERE up.user_id = u.id
  );
