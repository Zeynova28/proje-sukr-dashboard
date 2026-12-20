-- ============================================================================
-- RAUMOPS ERP - CARI, MALIYET MERKEZI VE WBS (018)
-- Tablo Esleme Tablosu "Kismi" maddeleri: Cari, Maliyet merkezi, Is kirilimi
-- ============================================================================

-- 0. Ortak RLS yardimcisi (private semada, disari acik degil)
CREATE OR REPLACE FUNCTION private.apply_active_rls(p_table TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', p_table);
  EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', p_table);
  EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated;', p_table);
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = p_table AND policyname = p_table || '_select_active') THEN
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING ((SELECT private.has_active_access()));', p_table || '_select_active', p_table);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = p_table AND policyname = p_table || '_insert_active') THEN
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK ((SELECT private.has_active_access()));', p_table || '_insert_active', p_table);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = p_table AND policyname = p_table || '_update_active') THEN
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING ((SELECT private.has_active_access())) WITH CHECK ((SELECT private.has_active_access()));', p_table || '_update_active', p_table);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = p_table AND policyname = p_table || '_delete_active') THEN
    EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING ((SELECT private.has_active_access()));', p_table || '_delete_active', p_table);
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION private.apply_active_rls(TEXT) FROM PUBLIC, anon, authenticated;

-- 1. CARI HESAPLAR (parties)
CREATE TABLE IF NOT EXISTS public.parties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  party_code TEXT NOT NULL UNIQUE,
  party_type TEXT NOT NULL DEFAULT 'tedarikci'
    CHECK (party_type IN ('isveren', 'musteri', 'tedarikci', 'taseron', 'personel', 'kamu', 'diger')),
  name TEXT NOT NULL,
  tax_no TEXT DEFAULT '',
  tax_office TEXT DEFAULT '',
  authorized_person TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  address TEXT DEFAULT '',
  iban TEXT DEFAULT '',
  payment_term_days INT NOT NULL DEFAULT 30,
  is_active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_parties_type ON public.parties(party_type, is_active);
CREATE UNIQUE INDEX IF NOT EXISTS uq_parties_tax_no ON public.parties(tax_no) WHERE tax_no <> '';

-- 2. MALIYET MERKEZLERI (cost_centers)
CREATE TABLE IF NOT EXISTS public.cost_centers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES public.cost_centers(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  center_type TEXT NOT NULL DEFAULT 'dogrudan'
    CHECK (center_type IN ('dogrudan', 'santiye_genel', 'genel_yonetim', 'makine', 'depo', 'merkez')),
  budget_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, code)
);
CREATE INDEX IF NOT EXISTS idx_cost_centers_project ON public.cost_centers(project_id);

-- 3. IS KIRILIMI (wbs_nodes) - blok / kat / mahal / is grubu / imalat agaci
CREATE TABLE IF NOT EXISTS public.wbs_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES public.wbs_nodes(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  node_type TEXT NOT NULL DEFAULT 'is_grubu'
    CHECK (node_type IN ('proje', 'blok', 'kat', 'mahal', 'is_grubu', 'imalat')),
  block_id UUID REFERENCES public.blocks(id) ON DELETE SET NULL,
  floor_name TEXT DEFAULT '',
  work_item_id UUID REFERENCES public.work_items(id) ON DELETE SET NULL,
  position_id UUID REFERENCES public.position_library(id) ON DELETE SET NULL,
  cost_center_id UUID REFERENCES public.cost_centers(id) ON DELETE SET NULL,
  planned_qty NUMERIC(16,4) NOT NULL DEFAULT 0,
  unit TEXT DEFAULT '',
  weight NUMERIC(8,4) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, code)
);
CREATE INDEX IF NOT EXISTS idx_wbs_nodes_parent ON public.wbs_nodes(project_id, parent_id);

-- 4. Mevcut tablolara opsiyonel baglanti sutunlari (geriye donuk uyumlu, NULL olabilir)
ALTER TABLE public.progress_entries ADD COLUMN IF NOT EXISTS wbs_node_id UUID REFERENCES public.wbs_nodes(id) ON DELETE SET NULL;
ALTER TABLE public.erp_contracts ADD COLUMN IF NOT EXISTS party_id UUID REFERENCES public.parties(id) ON DELETE SET NULL;
ALTER TABLE public.hakedis_payments ADD COLUMN IF NOT EXISTS party_id UUID REFERENCES public.parties(id) ON DELETE SET NULL;
ALTER TABLE public.subcontractor_material_issues ADD COLUMN IF NOT EXISTS party_id UUID REFERENCES public.parties(id) ON DELETE SET NULL;
ALTER TABLE public.project_cost_entries ADD COLUMN IF NOT EXISTS party_id UUID REFERENCES public.parties(id) ON DELETE SET NULL;
ALTER TABLE public.project_cost_entries ADD COLUMN IF NOT EXISTS cost_center_id UUID REFERENCES public.cost_centers(id) ON DELETE SET NULL;
ALTER TABLE public.budget_cost_entries ADD COLUMN IF NOT EXISTS party_id UUID REFERENCES public.parties(id) ON DELETE SET NULL;
ALTER TABLE public.budget_cost_entries ADD COLUMN IF NOT EXISTS cost_center_id UUID REFERENCES public.cost_centers(id) ON DELETE SET NULL;
ALTER TABLE public.budget_positions ADD COLUMN IF NOT EXISTS cost_center_id UUID REFERENCES public.cost_centers(id) ON DELETE SET NULL;
ALTER TABLE public.budget_positions ADD COLUMN IF NOT EXISTS wbs_node_id UUID REFERENCES public.wbs_nodes(id) ON DELETE SET NULL;

-- 5. RLS
SELECT private.apply_active_rls('parties');
SELECT private.apply_active_rls('cost_centers');
SELECT private.apply_active_rls('wbs_nodes');
