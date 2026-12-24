-- ============================================================================
-- RAUMOPS ERP — ADIM 9B: METRAJ HESAP MOTORU, KÖPRÜLÜ METRAJ, ŞABLON & PARAMETRELER (029 UP)
-- Geri alma: 029_metraj_engine_and_templates_9b.down.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.metraj_discipline_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  discipline_code TEXT NOT NULL,
  name TEXT NOT NULL,
  prerequisite_discipline TEXT,
  default_unit TEXT NOT NULL DEFAULT 'm3',
  default_formula TEXT NOT NULL DEFAULT 'benzer * adet * boy * en * yukseklik',
  columns_config JSONB NOT NULL DEFAULT '[]'::jsonb,
  deduction_rule_ref TEXT DEFAULT '',
  is_detailed BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_metraj_disc_tpl_company_code
  ON public.metraj_discipline_templates(COALESCE(company_id, '00000000-0000-0000-0000-000000000000'::uuid), discipline_code);

CREATE TABLE IF NOT EXISTS public.space_type_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  space_type TEXT NOT NULL,
  name TEXT NOT NULL,
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, space_type, name)
);

CREATE TABLE IF NOT EXISTS public.unit_weight_tables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('donati', 'celik_profil', 'sac', 'boru', 'diger')),
  code TEXT NOT NULL,
  label TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'kg/m',
  unit_weight NUMERIC(14,6) NOT NULL CHECK (unit_weight > 0),
  standard_source TEXT NOT NULL,
  valid_from DATE NOT NULL DEFAULT CURRENT_DATE,
  valid_to DATE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_unit_weight_company_cat_code_date
  ON public.unit_weight_tables(COALESCE(company_id, '00000000-0000-0000-0000-000000000000'::uuid), category, code, valid_from);

CREATE TABLE IF NOT EXISTS public.project_drawings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  drawing_no TEXT NOT NULL,
  title TEXT NOT NULL,
  discipline_code TEXT NOT NULL DEFAULT 'beton',
  current_revision TEXT NOT NULL DEFAULT 'R00',
  revised_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  file_attachment_id UUID,
  is_cancelled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_project_drawings_no
  ON public.project_drawings(project_id, drawing_no)
  WHERE NOT is_cancelled;

ALTER TABLE public.hakedis_metraj_rows
  ADD COLUMN IF NOT EXISTS row_kind TEXT NOT NULL DEFAULT 'olcu'
    CHECK (row_kind IN ('olcu', 'minha', 'ara_toplam', 'bolum', 'aciklama')),
  ADD COLUMN IF NOT EXISTS entry_kind TEXT NOT NULL DEFAULT 'imalat'
    CHECK (entry_kind IN ('imalat', 'ihzarat')),
  ADD COLUMN IF NOT EXISTS discipline_code TEXT NOT NULL DEFAULT 'beton',
  ADD COLUMN IF NOT EXISTS formula_expr TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS unit_weight NUMERIC(14,6),
  ADD COLUMN IF NOT EXISTS unit_weight_table_id UUID REFERENCES public.unit_weight_tables(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS waste_rate NUMERIC(6,4) NOT NULL DEFAULT 0 CHECK (waste_rate >= 0 AND waste_rate <= 1),
  ADD COLUMN IF NOT EXISTS drawing_id UUID REFERENCES public.project_drawings(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS drawing_revision TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS drawing_rev_acknowledged BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS photo_attachment_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS supersedes_row_id UUID REFERENCES public.hakedis_metraj_rows(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS client_sync_id TEXT,
  ADD COLUMN IF NOT EXISTS row_version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS final_account_ref_id UUID;

CREATE UNIQUE INDEX IF NOT EXISTS uq_metraj_client_sync_id
  ON public.hakedis_metraj_rows(company_id, client_sync_id)
  WHERE client_sync_id IS NOT NULL AND client_sync_id <> '';

ALTER TABLE public.metraj_atasman
  ADD COLUMN IF NOT EXISTS atasman_kind TEXT NOT NULL DEFAULT 'imalat'
    CHECK (atasman_kind IN ('imalat', 'ihzarat', 'kesin_hesap')),
  ADD COLUMN IF NOT EXISTS drawing_id UUID REFERENCES public.project_drawings(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS drawing_revision TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS photo_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS checked_by UUID,
  ADD COLUMN IF NOT EXISTS checked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS return_reason TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS locked_in_hakedis_id UUID;

CREATE TABLE IF NOT EXISTS public.metraj_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  source_row_id UUID NOT NULL REFERENCES public.hakedis_metraj_rows(id) ON DELETE CASCADE,
  target_row_id UUID NOT NULL REFERENCES public.hakedis_metraj_rows(id) ON DELETE CASCADE,
  multiplier NUMERIC(14,6) NOT NULL DEFAULT 1,
  formula_override TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (source_row_id <> target_row_id),
  UNIQUE (source_row_id, target_row_id)
);

CREATE INDEX IF NOT EXISTS idx_metraj_links_source ON public.metraj_links(company_id, source_row_id);
CREATE INDEX IF NOT EXISTS idx_metraj_links_target ON public.metraj_links(company_id, target_row_id);

-- RLS & Anon kapatma
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'metraj_discipline_templates',
    'space_type_templates',
    'unit_weight_tables',
    'project_drawings',
    'metraj_links'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated;', t);
  END LOOP;
END $$;
