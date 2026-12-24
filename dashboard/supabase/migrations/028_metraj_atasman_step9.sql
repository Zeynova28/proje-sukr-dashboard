-- ============================================================================
-- RAUMOPS ERP — ADIM 9: METRAJ VE ATAŞMAN (028 UP)
-- Kapsam:
--   1. metraj_atasman (mahal bağlı bağımsız ataşman kaydı ve onay akışı)
--   2. hakedis_metraj_rows: company_id, contract_id, contract_position_id,
--      space_id, atasman_id, measurement_line_key, computed_qty, is_cancelled
--   3. Mükerrer metraj kilidi: UQ(contract_id, contract_position_id, space_id, measurement_line_key)
-- Geri alma: 028_metraj_atasman_step9.down.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.metraj_atasman (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  space_id UUID NOT NULL REFERENCES public.spaces(id) ON DELETE RESTRICT,
  atasman_no TEXT NOT NULL,
  record_date DATE NOT NULL DEFAULT CURRENT_DATE,
  title TEXT NOT NULL,
  notes TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'taslak'
    CHECK (status IN ('taslak', 'kontrol', 'onaylandi', 'reddedildi', 'iptal')),
  created_by UUID NOT NULL,
  approved_by UUID,
  approved_at TIMESTAMPTZ,
  decision_reason TEXT DEFAULT '',
  is_cancelled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_metraj_atasman_no
  ON public.metraj_atasman(contract_id, atasman_no)
  WHERE NOT is_cancelled;

CREATE INDEX IF NOT EXISTS idx_metraj_atasman_space
  ON public.metraj_atasman(company_id, contract_id, space_id);

CREATE TABLE IF NOT EXISTS public.hakedis_metraj_rows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  sheet_no TEXT NOT NULL DEFAULT '01',
  period_index INTEGER NOT NULL DEFAULT 1,
  row_no INTEGER NOT NULL DEFAULT 1,
  record_date DATE,
  protocol_no TEXT DEFAULT '',
  description TEXT DEFAULT '',
  adet NUMERIC(18,4) NOT NULL DEFAULT 1,
  benzer NUMERIC(18,4) NOT NULL DEFAULT 1,
  width NUMERIC(18,4) NOT NULL DEFAULT 1,
  length NUMERIC(18,4) NOT NULL DEFAULT 1,
  height NUMERIC(18,4) NOT NULL DEFAULT 1,
  unit TEXT DEFAULT 'm²',
  manual_qty NUMERIC(18,4),
  measurement_type TEXT DEFAULT 'alan',
  is_deduction BOOLEAN NOT NULL DEFAULT false,
  approval_status TEXT NOT NULL DEFAULT 'taslak',
  prepared_by TEXT,
  approved_by TEXT,
  is_billed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.hakedis_metraj_rows
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS contract_id UUID REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS contract_position_id UUID REFERENCES public.contract_positions(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS space_id UUID REFERENCES public.spaces(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS atasman_id UUID REFERENCES public.metraj_atasman(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS measurement_line_key TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS computed_qty NUMERIC(18,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_cancelled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS legacy_sheet_no TEXT DEFAULT '';

ALTER TABLE public.hakedis_metraj_rows ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.hakedis_metraj_rows FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.hakedis_metraj_rows TO authenticated;

-- Kabul #2: Aynı poz + mahal + ölçü satırı mükerrer girişi DB düzeyinde engellenir
CREATE UNIQUE INDEX IF NOT EXISTS uq_metraj_pos_space_line
  ON public.hakedis_metraj_rows(contract_id, contract_position_id, space_id, measurement_line_key)
  WHERE NOT is_cancelled AND contract_position_id IS NOT NULL AND space_id IS NOT NULL AND measurement_line_key <> '';

ALTER TABLE public.metraj_atasman ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.metraj_atasman FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.metraj_atasman TO authenticated;
