-- Rollback for 20261203180000_backfill_signup_beta_gap.sql
-- After running: supabase migration repair --status reverted 20261203180000
-- Removes only the rows this backfill inserted. Signup-trigger rows stay.

DELETE FROM public.user_plans
WHERE note = 'signup backfill 2026-12-03'
  AND source = 'manual'
  AND plan = 'beta';
