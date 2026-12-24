-- ============================================================================
-- RAUMOPS ERP — ADIM 5: FİRMA, PROJE, CARİ (PARTIES) VE MAHAL HİYERARŞİSİ (025 UP)
-- Kapsam:
--   1. companies: vergi no, vergi dairesi, varsayılan para birimi, iletişim alanları
--   2. projects: company_id, is_cancelled, cancel_reason
--   3. parties: company_id, buyer_tax_category (belirlenmis_alici|kdv_mukellefi|diger), is_cancelled
--   4. blocks > floors > spaces (Proje > Blok > Kat > Mahal hiyerarşisi)
-- Geri alma: 025_company_project_party_cards.down.sql
-- ============================================================================

-- 1. Firma kartı ek alanları
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS tax_no TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS tax_office TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS default_currency TEXT NOT NULL DEFAULT 'TRY'
    CHECK (default_currency IN ('TRY', 'USD', 'EUR')),
  ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS email TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS address TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS uq_companies_tax_no
  ON public.companies(tax_no) WHERE tax_no <> '';

-- 2. Proje kartı şirket bağı ve iptal alanı
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS is_cancelled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cancel_reason TEXT DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_projects_company ON public.projects(company_id);

-- 3. Cari kartlar (parties): şirket bağı, alıcı vergi kategorisi (tevkifat için) ve iptal
ALTER TABLE public.parties
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS buyer_tax_category TEXT NOT NULL DEFAULT 'kdv_mukellefi'
    CHECK (buyer_tax_category IN ('belirlenmis_alici', 'kdv_mukellefi', 'diger')),
  ADD COLUMN IF NOT EXISTS is_cancelled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cancel_reason TEXT DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_parties_company_type ON public.parties(company_id, party_type, is_active);

-- 4. Mahal Hiyerarşisi: Proje > Blok > Kat (floors) > Mahal (spaces)
CREATE TABLE IF NOT EXISTS public.floors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  block_id UUID NOT NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_cancelled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (block_id, code)
);
CREATE INDEX IF NOT EXISTS idx_floors_company_block ON public.floors(company_id, block_id);

CREATE TABLE IF NOT EXISTS public.spaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  block_id UUID NOT NULL,
  floor_id UUID NOT NULL REFERENCES public.floors(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  space_type TEXT NOT NULL DEFAULT 'mahal',
  area_m2 NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (area_m2 >= 0),
  is_cancelled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (floor_id, code)
);
CREATE INDEX IF NOT EXISTS idx_spaces_hierarchy ON public.spaces(company_id, project_id, block_id, floor_id);

-- 5. RLS ve anon kapama
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['floors', 'spaces'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated;', t);
  END LOOP;
END
$$;
