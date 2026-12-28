
REVOKE EXECUTE ON FUNCTION public.ai_inventory_turnover(INT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.ai_upcoming_obligations() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.ai_cashiers_summary() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.ai_liquidity_kpis() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ai_inventory_turnover(INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ai_upcoming_obligations() TO authenticated;
GRANT EXECUTE ON FUNCTION public.ai_cashiers_summary() TO authenticated;
GRANT EXECUTE ON FUNCTION public.ai_liquidity_kpis() TO authenticated;
