-- ============================================================================
-- RAUMOPS ERP - POZ YONETIMI VERITABANI VE YETKI TEMELI (021 UP)
-- Kapsam: companies + company_members, poz tablolarinda company_id,
-- UNIQUE (source_id, normalize_kod, publication_version_id),
-- position_sources admin-only yazma RLS ve denetim kaydi (audit) triggeri.
-- Geri alma: 021_poz_foundation_constraints_audit.down.sql
-- ============================================================================

-- 1. COK KIRACILI SIRKET VE UYELIK TABLOLARI
CREATE TABLE IF NOT EXISTS public.companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.company_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_role TEXT NOT NULL DEFAULT 'okuyucu'
    CHECK (company_role IN ('okuyucu', 'teknik_personel', 'maliyet_uzmani', 'yetkili_mudur', 'sirket_yoneticisi')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, user_id)
);

ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.companies, public.company_members FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.companies, public.company_members TO authenticated;

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = (SELECT auth.uid()) AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION private.is_company_member(p_company_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    p_company_id IS NULL
    OR private.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.company_id = p_company_id
        AND cm.user_id = (SELECT auth.uid())
    );
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'companies' AND policyname = 'companies_select_member') THEN
    CREATE POLICY companies_select_member ON public.companies FOR SELECT TO authenticated
      USING (private.is_company_member(id));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'companies' AND policyname = 'companies_admin_write') THEN
    CREATE POLICY companies_admin_write ON public.companies FOR ALL TO authenticated
      USING (private.is_admin()) WITH CHECK (private.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'company_members' AND policyname = 'company_members_select_own') THEN
    CREATE POLICY company_members_select_own ON public.company_members FOR SELECT TO authenticated
      USING (user_id = (SELECT auth.uid()) OR private.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'company_members' AND policyname = 'company_members_admin_write') THEN
    CREATE POLICY company_members_admin_write ON public.company_members FOR ALL TO authenticated
      USING (private.is_admin()) WITH CHECK (private.is_admin());
  END IF;
END
$$;

-- 2. POZ TABLOLARINA NULLABLE company_id (global resmi katalog: company_id IS NULL)
ALTER TABLE public.position_library
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS publication_version_id UUID REFERENCES public.source_publication_versions(id) ON DELETE SET NULL;

ALTER TABLE public.position_price_versions
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE public.position_analyses
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE public.position_analysis_items
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE public.position_resources
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE public.source_publication_versions
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE public.source_import_jobs
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE public.source_documents
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE public.position_import_staging
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE public.position_import_errors
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE public.position_change_logs
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE;

-- 3. UNIQUE (source_id, normalize_kod, publication_version_id) KISITI
CREATE UNIQUE INDEX IF NOT EXISTS uq_position_library_src_norm_pub
  ON public.position_library (source_id, normalize_kod, publication_version_id)
  WHERE source_id IS NOT NULL AND publication_version_id IS NOT NULL AND normalize_kod IS NOT NULL;

-- 4. SIRKET IZOLASYONU (RLS) - position_library
-- Global resmi katalog (company_id IS NULL) aktif kullanicilara okunabilir;
-- sirkete ozel pozlar (company_id IS NOT NULL) yalnizca o sirketin uyesine veya admin'e aciktir.
DROP POLICY IF EXISTS position_library_select_active ON public.position_library;
CREATE POLICY position_library_select_tenant ON public.position_library
  FOR SELECT TO authenticated
  USING (
    (SELECT private.has_active_access())
    AND (company_id IS NULL OR private.is_company_member(company_id))
  );

DROP POLICY IF EXISTS position_library_insert_active ON public.position_library;
CREATE POLICY position_library_insert_tenant ON public.position_library
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT private.has_active_access())
    AND (
      (company_id IS NULL AND private.is_admin())
      OR (company_id IS NOT NULL AND private.is_company_member(company_id))
    )
  );

DROP POLICY IF EXISTS position_library_update_active ON public.position_library;
CREATE POLICY position_library_update_tenant ON public.position_library
  FOR UPDATE TO authenticated
  USING (
    (SELECT private.has_active_access())
    AND (
      (company_id IS NULL AND private.is_admin())
      OR (company_id IS NOT NULL AND private.is_company_member(company_id))
    )
  )
  WITH CHECK (
    (SELECT private.has_active_access())
    AND (
      (company_id IS NULL AND private.is_admin())
      OR (company_id IS NOT NULL AND private.is_company_member(company_id))
    )
  );

-- 5. position_sources: KAYNAK AYARLARI YALNIZCA ADMIN DEGISTIREBILIR
DROP POLICY IF EXISTS position_sources_insert_active ON public.position_sources;
DROP POLICY IF EXISTS position_sources_update_active ON public.position_sources;
DROP POLICY IF EXISTS position_sources_delete_active ON public.position_sources;

CREATE POLICY position_sources_insert_admin ON public.position_sources
  FOR INSERT TO authenticated WITH CHECK (private.is_admin());
CREATE POLICY position_sources_update_admin ON public.position_sources
  FOR UPDATE TO authenticated USING (private.is_admin()) WITH CHECK (private.is_admin());
CREATE POLICY position_sources_delete_admin ON public.position_sources
  FOR DELETE TO authenticated USING (private.is_admin());

-- 6. GENEL POZ DENETIM KAYDI (AUDIT) TRIGGERI
CREATE OR REPLACE FUNCTION public.log_poz_table_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_poz_no TEXT := '';
  v_pos_id UUID := NULL;
  v_src_id UUID := NULL;
  v_comp_id UUID := NULL;
  v_actor TEXT := COALESCE((SELECT email FROM public.profiles WHERE id = (SELECT auth.uid())), 'system');
  v_old JSONB := NULL;
  v_new JSONB := NULL;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_old := to_jsonb(OLD);
    v_poz_no := COALESCE(v_old->>'poz_no', v_old->>'code', v_old->>'resource_code', '');
    v_comp_id := NULLIF(v_old->>'company_id', '')::uuid;
  ELSE
    v_new := to_jsonb(NEW);
    IF TG_OP = 'UPDATE' THEN
      v_old := to_jsonb(OLD);
    END IF;
    v_poz_no := COALESCE(v_new->>'poz_no', v_new->>'code', v_new->>'resource_code', '');
    v_comp_id := NULLIF(v_new->>'company_id', '')::uuid;
  END IF;

  IF TG_TABLE_NAME = 'position_library' THEN
    v_pos_id := COALESCE(NULLIF(COALESCE(v_new, v_old)->>'id', '')::uuid, NULL);
    v_src_id := COALESCE(NULLIF(COALESCE(v_new, v_old)->>'source_id', '')::uuid, NULL);
  ELSIF TG_TABLE_NAME = 'position_sources' THEN
    v_src_id := COALESCE(NULLIF(COALESCE(v_new, v_old)->>'id', '')::uuid, NULL);
  END IF;

  INSERT INTO public.position_change_logs (
    position_id, source_id, company_id, poz_no, action, change_summary, old_value, new_value, changed_by
  ) VALUES (
    v_pos_id,
    v_src_id,
    v_comp_id,
    v_poz_no,
    TG_TABLE_NAME || '_' || LOWER(TG_OP),
    TG_TABLE_NAME || ' tablosunda ' || TG_OP || ' islemi',
    v_old,
    v_new,
    v_actor
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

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
    EXECUTE format('CREATE TRIGGER trg_audit_%I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.log_poz_table_change();', t, t);
  END LOOP;
END
$$;
