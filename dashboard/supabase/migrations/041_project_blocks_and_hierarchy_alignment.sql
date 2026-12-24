-- ============================================================================
-- RAUMOPS ERP — PROJE HİYERARŞİ HİZALAMA & PROJECT_BLOCKS (041 UP)
-- Mevcut raumops.com şemasına hizalıdır (sıfır çift tablo):
--   projects (genişletilir), project_blocks (YENİ), floors (mevcut), spaces (mevcut).
-- Geri alma: 041_project_blocks_and_hierarchy_alignment.down.sql
-- ============================================================================

-- 1. PROJECTS: DÖNEM TİPİ, VARSAYILAN SLA SAATİ, KONUM & DURUM ALANLARI
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS location_text TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS period_type TEXT NOT NULL DEFAULT 'MONTHLY'
    CHECK (period_type IN ('MONTHLY', 'BIWEEKLY')),
  ADD COLUMN IF NOT EXISTS default_sla_hours INTEGER NOT NULL DEFAULT 48
    CHECK (default_sla_hours > 0),
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('DRAFT', 'ACTIVE', 'ARCHIVED')),
  ADD COLUMN IF NOT EXISTS created_by UUID;

-- 2. PROJECT_BLOCKS: PROJE > BLOK > KAT (floors) > MAHAL/BÖLÜM (spaces)
CREATE TABLE IF NOT EXISTS public.project_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE RESTRICT,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_cancelled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_project_blocks_project_code UNIQUE (project_id, code)
);

CREATE INDEX IF NOT EXISTS idx_project_blocks_lookup
  ON public.project_blocks(company_id, project_id, sort_order);

-- 3. SPACES: BAĞIMSIZ BÖLÜM / MAHAL KATEGORİSİ (APARTMENT | COMMERCIAL | COMMON | AREA)
ALTER TABLE public.spaces
  ADD COLUMN IF NOT EXISTS unit_type TEXT NOT NULL DEFAULT 'AREA'
    CHECK (unit_type IN ('APARTMENT', 'COMMERCIAL', 'COMMON', 'AREA'));

-- 4. KİLİTLİ HAKEDİŞE BAĞLI BLOK SİLME / İPTAL ENGELİ
CREATE OR REPLACE FUNCTION public.fn_block_locked_project_block_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_locked_refs INT := 0;
BEGIN
  SELECT count(*) INTO v_locked_refs
  FROM public.spaces s
  JOIN public.green_book_movements gbm ON gbm.space_id = s.id AND NOT gbm.is_reversed
  JOIN public.hakedis_reports hr ON hr.green_book_period_id = gbm.period_id
  WHERE s.block_id = OLD.id
    AND hr.status IN ('onayli', 'faturalandi', 'odendi');

  IF v_locked_refs > 0 AND (TG_OP = 'DELETE' OR NEW.is_cancelled = true) THEN
    RAISE EXCEPTION 'KILITLI_BLOK_SILINEMEZ: Onaylı/kilitli hakedişe bağlı blok (id=%) silinemez veya iptal edilemez.', OLD.id
      USING ERRCODE = 'restrict_violation';
  END IF;

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DROP TRIGGER IF EXISTS trg_block_locked_project_block_delete ON public.project_blocks;
CREATE TRIGGER trg_block_locked_project_block_delete
  BEFORE UPDATE OR DELETE ON public.project_blocks
  FOR EACH ROW EXECUTE FUNCTION public.fn_block_locked_project_block_delete();

-- 5. RLS VE YETKİLER (ANON TAMAMEN KAPALI)
ALTER TABLE public.project_blocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.project_blocks FROM anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.project_blocks TO authenticated;

DROP POLICY IF EXISTS project_blocks_company_isolation ON public.project_blocks;
CREATE POLICY project_blocks_company_isolation ON public.project_blocks
  FOR ALL TO authenticated
  USING (company_id = (auth.jwt() ->> 'company_id')::uuid)
  WITH CHECK (company_id = (auth.jwt() ->> 'company_id')::uuid);

NOTIFY pgrst, 'reload schema';
