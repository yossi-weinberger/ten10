-- Fix: get_analytics_range_stats.chomesh_amount counted every is_chomesh row,
-- including donations and recognized expenses, so the Home income card subtitle
-- ("X מתוכם עם חומש") could exceed total income.
--
-- chomesh_amount now counts only type = 'income' rows, matching the balance math
-- (calculate_user_tithe_balance_as_of and the desktop compute_tithe_balance), which
-- adds chomesh only for 'income'. exempt-income with is_chomesh adds nothing there,
-- so it is not counted here either. total_income is unchanged. Signature, return
-- keys, SECURITY DEFINER, search_path and grants are unchanged (CREATE OR REPLACE keeps the
-- existing ACL). Based on 20261005120000_add_titheable_income_to_range_stats.sql,
-- the latest definition of this function.
CREATE OR REPLACE FUNCTION public.get_analytics_range_stats(
  p_start_date text,
  p_end_date text
)
RETURNS json
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH range_data AS (
    SELECT amount, type, is_chomesh
    FROM public.transactions
    WHERE user_id = auth.uid()
      AND date BETWEEN p_start_date::date AND p_end_date::date
  )
  SELECT json_build_object(
    'total_income',              COALESCE(SUM(CASE WHEN type IN ('income', 'exempt-income')                              THEN amount ELSE 0 END), 0),
    'titheable_income',          COALESCE(SUM(CASE WHEN type = 'income'                                                  THEN amount ELSE 0 END), 0),
    'chomesh_amount',            COALESCE(SUM(CASE WHEN is_chomesh = true AND type = 'income'                         THEN amount ELSE 0 END), 0),
    'total_expenses',            COALESCE(SUM(CASE WHEN type IN ('expense', 'recognized-expense')                        THEN amount ELSE 0 END), 0),
    'total_donations',           COALESCE(SUM(CASE WHEN type IN ('donation', 'non_tithe_donation')                       THEN amount ELSE 0 END), 0),
    'non_tithe_donation_amount', COALESCE(SUM(CASE WHEN type = 'non_tithe_donation'                                      THEN amount ELSE 0 END), 0)
  )
  FROM range_data;
$$;
