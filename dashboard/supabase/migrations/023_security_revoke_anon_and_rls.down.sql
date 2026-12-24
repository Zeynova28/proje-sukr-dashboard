-- ============================================================================
-- RAUMOPS ERP — ACİL 0-KAPI GÜVENLİK MİGRATION'I GERİ ALMA (023 DOWN)
-- Yalnızca acil geri dönüş / test DB rollback doğrulaması içindir.
-- ============================================================================

BEGIN;

-- 1. budget_* politikalarını 012 durumuna geri döndür (sadece test rollback için)
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'budget_versions',
    'budget_positions',
    'budget_position_analysis',
    'budget_cost_entries',
    'budget_revisions',
    'budget_overhead_allocations',
    'budget_audit_logs'
  ] LOOP
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = t) THEN
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_select_active', t);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_insert_active', t);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_update_active', t);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_delete_active', t);
      EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL USING (true) WITH CHECK (true);', 'allow_all_' || t, t);
      EXECUTE format('GRANT ALL ON TABLE public.%I TO anon, authenticated;', t);
    END IF;
  END LOOP;
END
$$;

COMMIT;
