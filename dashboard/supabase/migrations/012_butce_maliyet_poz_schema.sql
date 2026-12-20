-- ============================================================================
-- RAUMOPS - BÜTÇE VE MALİYET YÖNETİMİ (POZ MERKEZLİ) VERİTABANI ŞEMASI
-- Mevcut public.projects, public.contracts, public.position_library,
-- public.hakedis_*, public.materials ve public.module_records tablolarını korur.
-- ============================================================================

-- 1. PROJE BÜTÇE VERSİYONLARI (İlk bütçe ve revize bütçeler ayrı versiyonlanır)
CREATE TABLE IF NOT EXISTS public.budget_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  version_no INT NOT NULL DEFAULT 1,
  version_label TEXT NOT NULL DEFAULT 'v1 - İlk Onaylı Bütçe',
  employer_name TEXT DEFAULT '',
  project_manager TEXT DEFAULT '',
  start_date DATE,
  end_date DATE,
  contract_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'TRY',
  status TEXT NOT NULL DEFAULT 'taslak' CHECK (status IN ('taslak', 'onay_bekliyor', 'onaylandi', 'arsiv')),
  is_current BOOLEAN NOT NULL DEFAULT true,
  notes TEXT DEFAULT '',
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(project_id, version_no)
);

-- 2. POZ BAZLI BÜTÇE KALEMLERİ (Her pozun miktar, birim maliyet, gelir ve genel gider tanımı)
CREATE TABLE IF NOT EXISTS public.budget_positions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  budget_version_id UUID REFERENCES public.budget_versions(id) ON DELETE CASCADE,
  position_library_id UUID REFERENCES public.position_library(id) ON DELETE SET NULL,
  poz_code TEXT NOT NULL,
  poz_name TEXT NOT NULL,
  work_group TEXT NOT NULL DEFAULT 'Kaba İnşaat',
  unit TEXT NOT NULL DEFAULT 'm³',
  is_overhead BOOLEAN NOT NULL DEFAULT false,
  overhead_method TEXT DEFAULT 'imalat_tutari'
    CHECK (overhead_method IN ('imalat_tutari', 'iscilik_saati', 'metraj_miktari', 'makine_saati', 'sabit_oran', 'manuel')),
  -- Miktarlar birbirine karıştırılmadan ayrı saklanır
  discovery_qty NUMERIC(16,3) NOT NULL DEFAULT 0,
  contract_qty NUMERIC(16,3) NOT NULL DEFAULT 0,
  initial_qty NUMERIC(16,3) NOT NULL DEFAULT 0,
  revised_qty NUMERIC(16,3) NOT NULL DEFAULT 0,
  completed_qty NUMERIC(16,3) NOT NULL DEFAULT 0,
  -- Birim maliyet ve gelir hedefleri
  initial_unit_cost NUMERIC(18,4) NOT NULL DEFAULT 0,
  revised_unit_cost NUMERIC(18,4) NOT NULL DEFAULT 0,
  remaining_unit_estimate NUMERIC(18,4),
  revenue_unit_price NUMERIC(18,4) NOT NULL DEFAULT 0,
  -- İsteğe bağlı manuel gelir / sözleşme tutarı override
  contract_revenue NUMERIC(18,2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_budget_positions_proj
  ON public.budget_positions(project_id, poz_code);

-- 3. POZ BİRİM FİYAT ANALİZ BİLEŞENLERİ (Bütçe vs Gerçekleşen kırılımı)
CREATE TABLE IF NOT EXISTS public.budget_position_analysis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  budget_position_id UUID NOT NULL REFERENCES public.budget_positions(id) ON DELETE CASCADE,
  version_no INT NOT NULL DEFAULT 1,
  component_type TEXT NOT NULL DEFAULT 'malzeme'
    CHECK (component_type IN ('malzeme', 'nakliye', 'pompa', 'iscilik', 'makine', 'taseron', 'genel_gider', 'diger')),
  component_name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'm³',
  budget_unit_cost NUMERIC(18,4) NOT NULL DEFAULT 0,
  actual_unit_cost NUMERIC(18,4) NOT NULL DEFAULT 0,
  supplier_name TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  is_current BOOLEAN NOT NULL DEFAULT true,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_budget_pos_analysis_pos
  ON public.budget_position_analysis(budget_position_id);

-- 4. POZ MERKEZLİ MALİYET, TAAHHÜT, FATURA, ÖDEME VE GELİR HAREKETLERİ
-- Çift sayım kuralı: yalnızca is_cost_recognized = true ve financial_stage IN ('tuketim','gerceklesen')
-- gerçekleşen maliyete dahil edilir. Taahhüt, mal kabul, stok, fatura ve ödeme ayrı takip edilir.
CREATE TABLE IF NOT EXISTS public.budget_cost_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  budget_position_id UUID NOT NULL REFERENCES public.budget_positions(id) ON DELETE CASCADE,
  source_module TEXT NOT NULL
    CHECK (source_module IN (
      'satinalma', 'depo', 'ik_puantaj', 'hakedis_taseron',
      'hakedis_isveren', 'makine', 'genel_gider', 'finans', 'teknik_ofis', 'saha'
    )),
  financial_stage TEXT NOT NULL
    CHECK (financial_stage IN (
      'taahhut', 'mal_kabul', 'stok', 'tuketim',
      'gerceklesen', 'fatura', 'odeme', 'gelir', 'tahsilat'
    )),
  is_cost_recognized BOOLEAN NOT NULL DEFAULT false,
  document_no TEXT DEFAULT '',
  party_name TEXT DEFAULT '',
  description TEXT NOT NULL,
  quantity NUMERIC(16,3) NOT NULL DEFAULT 0,
  unit TEXT DEFAULT '',
  unit_price NUMERIC(18,4) NOT NULL DEFAULT 0,
  amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  over_budget_rate NUMERIC(8,2) DEFAULT 0,
  block_name TEXT DEFAULT '',
  floor_name TEXT DEFAULT '',
  area_name TEXT DEFAULT '',
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  approval_status TEXT NOT NULL DEFAULT 'onaylandi'
    CHECK (approval_status IN ('taslak', 'onay_bekliyor', 'onaylandi', 'reddedildi')),
  source_ref_key TEXT,
  notes TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_budget_cost_entries_proj_pos
  ON public.budget_cost_entries(project_id, budget_position_id, source_module);

CREATE UNIQUE INDEX IF NOT EXISTS idx_budget_cost_entries_ref
  ON public.budget_cost_entries(project_id, source_ref_key)
  WHERE source_ref_key IS NOT NULL;

-- 5. BÜTÇE REVİZYONLARI (Onaylı bütçe doğrudan değiştirilmez; versiyonlu revizyon kaydı tutulur)
CREATE TABLE IF NOT EXISTS public.budget_revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  budget_position_id UUID NOT NULL REFERENCES public.budget_positions(id) ON DELETE CASCADE,
  revision_no INT NOT NULL DEFAULT 1,
  revision_type TEXT NOT NULL DEFAULT 'miktar_ve_fiyat'
    CHECK (revision_type IN ('miktar', 'fiyat', 'miktar_ve_fiyat', 'yeni_poz', 'kapsam_disi')),
  old_qty NUMERIC(16,3) NOT NULL DEFAULT 0,
  new_qty NUMERIC(16,3) NOT NULL DEFAULT 0,
  old_unit_cost NUMERIC(18,4) NOT NULL DEFAULT 0,
  new_unit_cost NUMERIC(18,4) NOT NULL DEFAULT 0,
  delta_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'onay_bekliyor'
    CHECK (status IN ('taslak', 'onay_bekliyor', 'onaylandi', 'reddedildi')),
  requested_by TEXT DEFAULT '',
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. GENEL GİDER DAĞITIM KURALLARI (GG.* pozlarından imalat pozlarına dağıtım)
CREATE TABLE IF NOT EXISTS public.budget_overhead_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  overhead_position_id UUID NOT NULL REFERENCES public.budget_positions(id) ON DELETE CASCADE,
  target_position_id UUID NOT NULL REFERENCES public.budget_positions(id) ON DELETE CASCADE,
  allocation_method TEXT NOT NULL DEFAULT 'imalat_tutari'
    CHECK (allocation_method IN ('imalat_tutari', 'iscilik_saati', 'metraj_miktari', 'makine_saati', 'sabit_oran', 'manuel')),
  share_percent NUMERIC(8,4) NOT NULL DEFAULT 0,
  allocated_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(overhead_position_id, target_position_id)
);

-- 7. DENETİM VE YETKİ KAYITLARI (Audit Log)
CREATE TABLE IF NOT EXISTS public.budget_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  action TEXT NOT NULL,
  actor_name TEXT DEFAULT 'Sistem',
  actor_role TEXT DEFAULT 'Proje Müdürü',
  summary TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_budget_audit_logs_proj
  ON public.budget_audit_logs(project_id, created_at DESC);

-- RLS & Yetkiler
ALTER TABLE public.budget_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_position_analysis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_cost_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_overhead_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budget_audit_logs ENABLE ROW LEVEL SECURITY;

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
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "allow_all_%s" ON public.%I;', t, t);
    EXECUTE format('CREATE POLICY "allow_all_%s" ON public.%I FOR ALL USING (true) WITH CHECK (true);', t, t);
    EXECUTE format('GRANT ALL ON public.%I TO anon, authenticated;', t);
  END LOOP;
END $$;
