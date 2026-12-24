-- ============================================================================
-- RAUMOPS ERP — ACİL 0-KAPI GÜVENLİK MİGRATION'I (023 UP)
-- Kapsam:
--   1. public şemasındaki tüm iş tablolarından anon yetkilerini kaldırır
--      (yalnızca kamusal tema/logo için site_settings üzerinde SELECT bırakır).
--   2. 7 budget_* tablosundaki rol kısıtsız allow_all_* (PUBLIC/anon açık)
--      politikalarını kaldırır ve authenticated + private.has_active_access()
--      politikalarıyla değiştirir (budget_audit_logs yalnızca SELECT/INSERT).
--   3. Tüm public tablolarında RLS'nin etkin olduğunu garanti eder ve
--      gelecek tablolar için anon varsayılan yetkisini kapatır.
-- Geri alma: 023_security_revoke_anon_and_rls.down.sql
-- ============================================================================

BEGIN;

-- 1. Tüm public tablolarında anon yetkilerini kaldır ve RLS'yi garanti et
DO $$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', rec.tablename);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', rec.tablename);
  END LOOP;
END
$$;

-- Kamusal tema/logo için yalnızca site_settings üzerinde salt okuma izni
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'site_settings') THEN
    GRANT SELECT ON TABLE public.site_settings TO anon;
  END IF;
END
$$;

-- 2. Tüm public sequence'lerinden anon yetkilerini kaldır
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;

-- 3. 7 budget_* tablosundaki PUBLIC/anon açık allow_all_* politikalarını kapat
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
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', 'allow_all_' || t, t);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated;', t);

      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_select_active', t);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_insert_active', t);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_update_active', t);
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', t || '_delete_active', t);

      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING ((SELECT private.has_active_access()));',
        t || '_select_active', t
      );
      EXECUTE format(
        'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK ((SELECT private.has_active_access()));',
        t || '_insert_active', t
      );

      -- budget_audit_logs append-only kalır (UPDATE/DELETE politikası açılmaz)
      IF t <> 'budget_audit_logs' THEN
        EXECUTE format(
          'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING ((SELECT private.has_active_access())) WITH CHECK ((SELECT private.has_active_access()));',
          t || '_update_active', t
        );
        EXECUTE format(
          'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING ((SELECT private.has_active_access()));',
          t || '_delete_active', t
        );
      END IF;
    END IF;
  END LOOP;
END
$$;

COMMIT;
