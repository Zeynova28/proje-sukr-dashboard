-- ============================================================================
-- RAUMOPS ERP — PROJE REVİZYONLARI, KİLİTLİ KIRILIM KORUMASI &
-- NORMAL / MINHA / REVISION_ADJUST KÜMÜLATİF İCMAL SORGUSU (038 UP)
-- Mevcut raumops.com şemasına hizalıdır (sıfır çift tablo).
-- Geri alma: 038_project_revisions_and_structure_locks.down.sql
-- ============================================================================

-- 1. PROJECTS: MODELLEME METADATA & KOD FORMAT KISITI (MEVCUT VERİYİ BOZMADAN NOT VALID)
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS project_type TEXT NOT NULL DEFAULT 'konut',
  ADD COLUMN IF NOT EXISTS default_unit_system TEXT NOT NULL DEFAULT 'm²'
    CHECK (default_unit_system IN ('m²', 'm³', 'mtül', 'adet')),
  ADD COLUMN IF NOT EXISTS work_calendar_json JSONB NOT NULL DEFAULT '{"workDays":[1,2,3,4,5],"shiftHours":9}'::jsonb,
  ADD COLUMN IF NOT EXISTS current_revision_no INTEGER NOT NULL DEFAULT 0 CHECK (current_revision_no >= 0),
  ADD COLUMN IF NOT EXISTS source_project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_projects_code_format') THEN
    ALTER TABLE public.projects
      ADD CONSTRAINT chk_projects_code_format
      CHECK (code ~ '^[A-Z0-9-]{3,15}$') NOT VALID;
  END IF;
END $$;

-- 2. PROJECT_REVISIONS: RUHSAT / BLOK / KAT DEĞİŞİKLİK SÜRÜM AĞACI (REV. 0 -> REV. 1)
CREATE TABLE IF NOT EXISTS public.project_revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  revision_no INTEGER NOT NULL CHECK (revision_no >= 0),
  revision_label TEXT NOT NULL DEFAULT 'Rev. 0',
  summary TEXT NOT NULL DEFAULT '',
  diff_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_project_revision_no UNIQUE (project_id, revision_no)
);

CREATE INDEX IF NOT EXISTS idx_project_revisions_lookup
  ON public.project_revisions(company_id, project_id, revision_no DESC);

ALTER TABLE public.project_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.project_revisions FROM anon;
GRANT SELECT, INSERT ON TABLE public.project_revisions TO authenticated;

DROP POLICY IF EXISTS project_revisions_company_isolation ON public.project_revisions;
CREATE POLICY project_revisions_company_isolation ON public.project_revisions FOR ALL TO authenticated
  USING (company_id = (auth.jwt() ->> 'company_id')::uuid)
  WITH CHECK (company_id = (auth.jwt() ->> 'company_id')::uuid);

-- 3. KİLİTLİ KIRILIM SİLME / BÖLME ENGELİ (APPROVED / LOCKED HAKEDİŞE BAĞLI BLOK/KAT/MAHAL)
CREATE OR REPLACE FUNCTION public.fn_block_locked_structure_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_locked_refs INT := 0;
BEGIN
  IF TG_TABLE_NAME = 'spaces' THEN
    SELECT count(*) INTO v_locked_refs
    FROM public.green_book_movements gbm
    JOIN public.hakedis_reports hr ON hr.green_book_period_id = gbm.period_id
    WHERE gbm.space_id = OLD.id
      AND NOT gbm.is_reversed
      AND hr.status IN ('onayli', 'faturalandi', 'odendi');

    IF v_locked_refs > 0 AND (TG_OP = 'DELETE' OR NEW.is_cancelled = true OR NEW.floor_id IS DISTINCT FROM OLD.floor_id) THEN
      RAISE EXCEPTION 'KILITLI_MAHAL_SILINEMEZ: Onaylı/kilitli hakedişe bağlı mahal (id=%) silinemez veya taşınamaz; yalnızca yeniden adlandırılabilir.', OLD.id
        USING ERRCODE = 'restrict_violation';
    END IF;
  ELSIF TG_TABLE_NAME = 'floors' THEN
    SELECT count(*) INTO v_locked_refs
    FROM public.spaces s
    JOIN public.green_book_movements gbm ON gbm.space_id = s.id AND NOT gbm.is_reversed
    JOIN public.hakedis_reports hr ON hr.green_book_period_id = gbm.period_id
    WHERE s.floor_id = OLD.id
      AND hr.status IN ('onayli', 'faturalandi', 'odendi');

    IF v_locked_refs > 0 AND (TG_OP = 'DELETE' OR NEW.is_cancelled = true) THEN
      RAISE EXCEPTION 'KILITLI_KAT_SILINEMEZ: Onaylı/kilitli hakedişe bağlı kat (id=%) silinemez veya bölünemez.', OLD.id
        USING ERRCODE = 'restrict_violation';
    END IF;
  END IF;

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DROP TRIGGER IF EXISTS trg_block_locked_space_delete ON public.spaces;
CREATE TRIGGER trg_block_locked_space_delete
  BEFORE UPDATE OR DELETE ON public.spaces
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_block_locked_structure_delete();

DROP TRIGGER IF EXISTS trg_block_locked_floor_delete ON public.floors;
CREATE TRIGGER trg_block_locked_floor_delete
  BEFORE UPDATE OR DELETE ON public.floors
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_block_locked_structure_delete();

-- 4. NORMAL / MINHA / REVISION_ADJUST AYRIŞTIRMALI KÜMÜLATİF İCMAL & AŞIM SORGUSU
CREATE OR REPLACE FUNCTION public.fn_get_hakedis_icmal_by_entry_type(
  p_contract_id UUID,
  p_period_no INTEGER,
  p_ledger_direction TEXT DEFAULT 'isveren'
)
RETURNS TABLE (
  contract_position_id UUID,
  poz_code TEXT,
  description TEXT,
  unit TEXT,
  contract_qty NUMERIC(18, 4),
  unit_price NUMERIC(18, 4),
  normal_qty NUMERIC(18, 4),
  minha_qty NUMERIC(18, 4),
  revision_adjust_qty NUMERIC(18, 4),
  prev_cum_qty NUMERIC(18, 4),
  curr_period_qty NUMERIC(18, 4),
  total_cum_qty NUMERIC(18, 4),
  prev_cum_amount NUMERIC(18, 2),
  curr_period_amount NUMERIC(18, 2),
  total_cum_amount NUMERIC(18, 2),
  is_overrun BOOLEAN,
  overrun_qty NUMERIC(18, 4)
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  WITH gb AS (
    SELECT
      m.contract_position_id,
      COALESCE(SUM(m.quantity) FILTER (WHERE m.entry_type = 'NORMAL' AND p.period_no <= p_period_no), 0)::NUMERIC(18, 4) AS normal_qty,
      COALESCE(SUM(m.quantity) FILTER (WHERE m.entry_type = 'MINHA' AND p.period_no <= p_period_no), 0)::NUMERIC(18, 4) AS minha_qty,
      COALESCE(SUM(m.quantity) FILTER (WHERE m.entry_type = 'REVISION_ADJUST' AND p.period_no <= p_period_no), 0)::NUMERIC(18, 4) AS revision_adjust_qty,
      COALESCE(SUM(m.quantity) FILTER (WHERE p.period_no < p_period_no), 0)::NUMERIC(18, 4) AS prev_cum_qty,
      COALESCE(SUM(m.quantity) FILTER (WHERE p.period_no = p_period_no), 0)::NUMERIC(18, 4) AS curr_period_qty,
      COALESCE(SUM(m.quantity) FILTER (WHERE p.period_no <= p_period_no), 0)::NUMERIC(18, 4) AS total_cum_qty
    FROM public.green_book_movements m
    JOIN public.green_book_periods p ON p.id = m.period_id
    WHERE m.contract_id = p_contract_id
      AND p.ledger_direction = p_ledger_direction
      AND p.period_no <= p_period_no
      AND m.movement_kind IN ('imalat', 'duzeltme')
      AND NOT m.is_reversed
    GROUP BY m.contract_position_id
  ),
  calc AS (
    SELECT
      cp.id AS contract_position_id,
      cp.poz_no::TEXT AS poz_code,
      cp.name::TEXT AS description,
      cp.unit::TEXT AS unit,
      cp.contract_qty::NUMERIC(18, 4) AS contract_qty,
      cp.unit_price::NUMERIC(18, 4) AS unit_price,
      COALESCE(gb.normal_qty, 0)::NUMERIC(18, 4) AS normal_qty,
      COALESCE(gb.minha_qty, 0)::NUMERIC(18, 4) AS minha_qty,
      COALESCE(gb.revision_adjust_qty, 0)::NUMERIC(18, 4) AS revision_adjust_qty,
      COALESCE(gb.prev_cum_qty, 0)::NUMERIC(18, 4) AS prev_cum_qty,
      COALESCE(gb.curr_period_qty, 0)::NUMERIC(18, 4) AS curr_period_qty,
      COALESCE(gb.total_cum_qty, 0)::NUMERIC(18, 4) AS total_cum_qty,
      ROUND(COALESCE(gb.prev_cum_qty, 0) * cp.unit_price, 2)::NUMERIC(18, 2) AS prev_cum_amount,
      ROUND(COALESCE(gb.total_cum_qty, 0) * cp.unit_price, 2)::NUMERIC(18, 2) AS total_cum_amount
    FROM public.contract_positions cp
    LEFT JOIN gb ON gb.contract_position_id = cp.id
    WHERE cp.contract_id = p_contract_id
      AND NOT cp.is_cancelled
  )
  SELECT
    c.contract_position_id,
    c.poz_code,
    c.description,
    c.unit,
    c.contract_qty,
    c.unit_price,
    c.normal_qty,
    c.minha_qty,
    c.revision_adjust_qty,
    c.prev_cum_qty,
    c.curr_period_qty,
    c.total_cum_qty,
    c.prev_cum_amount,
    (c.total_cum_amount - c.prev_cum_amount)::NUMERIC(18, 2) AS curr_period_amount,
    c.total_cum_amount,
    (c.total_cum_qty > c.contract_qty) AS is_overrun,
    GREATEST(c.total_cum_qty - c.contract_qty, 0)::NUMERIC(18, 4) AS overrun_qty
  FROM calc c
  ORDER BY c.poz_code;
$$;

REVOKE ALL ON FUNCTION public.fn_get_hakedis_icmal_by_entry_type(UUID, INTEGER, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.fn_get_hakedis_icmal_by_entry_type(UUID, INTEGER, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.fn_get_hakedis_icmal_by_entry_type(UUID, INTEGER, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
