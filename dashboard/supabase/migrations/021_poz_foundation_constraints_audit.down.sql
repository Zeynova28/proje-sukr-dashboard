-- ============================================================================
-- RAUMOPS ERP - 021 ROLLBACK (DOWN)
-- ============================================================================

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'position_sources',
    'position_library',
    'position_analyses',
    'position_analysis_items',
    'position_resources',
    'source_publication_versions'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_audit_%I ON public.%I;', t, t);
  END LOOP;
END
$$;

DROP FUNCTION IF EXISTS public.log_poz_table_change();

DROP POLICY IF EXISTS position_sources_insert_admin ON public.position_sources;
DROP POLICY IF EXISTS position_sources_update_admin ON public.position_sources;
DROP POLICY IF EXISTS position_sources_delete_admin ON public.position_sources;
CREATE POLICY position_sources_insert_active ON public.position_sources FOR INSERT TO authenticated WITH CHECK ((SELECT private.has_active_access()));
CREATE POLICY position_sources_update_active ON public.position_sources FOR UPDATE TO authenticated USING ((SELECT private.has_active_access())) WITH CHECK ((SELECT private.has_active_access()));
CREATE POLICY position_sources_delete_active ON public.position_sources FOR DELETE TO authenticated USING ((SELECT private.has_active_access()));

DROP POLICY IF EXISTS position_library_select_tenant ON public.position_library;
DROP POLICY IF EXISTS position_library_insert_tenant ON public.position_library;
DROP POLICY IF EXISTS position_library_update_tenant ON public.position_library;
CREATE POLICY position_library_select_active ON public.position_library FOR SELECT TO authenticated USING ((SELECT private.has_active_access()));
CREATE POLICY position_library_insert_active ON public.position_library FOR INSERT TO authenticated WITH CHECK ((SELECT private.has_active_access()));
CREATE POLICY position_library_update_active ON public.position_library FOR UPDATE TO authenticated USING ((SELECT private.has_active_access())) WITH CHECK ((SELECT private.has_active_access()));

DROP INDEX IF EXISTS public.uq_position_library_src_norm_pub;

ALTER TABLE public.position_change_logs DROP COLUMN IF EXISTS company_id;
ALTER TABLE public.position_import_errors DROP COLUMN IF EXISTS company_id;
ALTER TABLE public.position_import_staging DROP COLUMN IF EXISTS company_id;
ALTER TABLE public.source_documents DROP COLUMN IF EXISTS company_id;
ALTER TABLE public.source_import_jobs DROP COLUMN IF EXISTS company_id;
ALTER TABLE public.source_publication_versions DROP COLUMN IF EXISTS company_id;
ALTER TABLE public.position_resources DROP COLUMN IF EXISTS company_id;
ALTER TABLE public.position_analysis_items DROP COLUMN IF EXISTS company_id;
ALTER TABLE public.position_analyses DROP COLUMN IF EXISTS company_id;
ALTER TABLE public.position_price_versions DROP COLUMN IF EXISTS company_id;
ALTER TABLE public.position_library DROP COLUMN IF EXISTS publication_version_id, DROP COLUMN IF EXISTS company_id;

DROP TABLE IF EXISTS public.company_members;
DROP TABLE IF EXISTS public.companies;
DROP FUNCTION IF EXISTS private.is_company_member(UUID);
DROP FUNCTION IF EXISTS private.is_admin();
