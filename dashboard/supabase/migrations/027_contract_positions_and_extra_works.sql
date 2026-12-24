-- ============================================================================
-- RAUMOPS ERP — ADIM 8: SÖZLEŞME POZLARI, YENİ BİRİM FİYAT & İLAVE İŞ (027 UP)
-- Kapsam:
--   1. new_unit_price_requests (sözleşmede olmayan poz için yeni birim fiyat onayı)
--   2. contract_positions: company_id, amendment_id, new_unit_price_id,
--      parent_employer_position_id (taşeron->işveren poz bağı), position_origin,
--      overrun_limit_pct, is_cancelled + kısmi benzersiz indeks
-- Geri alma: 027_contract_positions_and_extra_works.down.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.new_unit_price_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  amendment_id UUID,
  poz_no TEXT NOT NULL,
  name TEXT NOT NULL,
  unit TEXT NOT NULL,
  proposed_price NUMERIC(18,4) NOT NULL CHECK (proposed_price > 0),
  approved_price NUMERIC(18,4) CHECK (approved_price IS NULL OR approved_price > 0),
  analysis_id UUID,
  status TEXT NOT NULL DEFAULT 'taslak'
    CHECK (status IN ('taslak', 'teknik_kontrol', 'onaylandi', 'reddedildi', 'iptal')),
  created_by UUID NOT NULL,
  approved_by UUID,
  approved_at TIMESTAMPTZ,
  decision_reason TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_nupr_company_contract ON public.new_unit_price_requests(company_id, contract_id, status);

ALTER TABLE public.contract_positions
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS amendment_id UUID,
  ADD COLUMN IF NOT EXISTS new_unit_price_id UUID REFERENCES public.new_unit_price_requests(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS parent_employer_position_id UUID REFERENCES public.contract_positions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS position_origin TEXT NOT NULL DEFAULT 'sozlesme'
    CHECK (position_origin IN ('sozlesme', 'ilave_is', 'eksilis', 'yeni_birim_fiyat')),
  ADD COLUMN IF NOT EXISTS overrun_limit_pct NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (overrun_limit_pct >= 0),
  ADD COLUMN IF NOT EXISTS is_cancelled BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS uq_contract_positions_active_poz
  ON public.contract_positions(contract_id, poz_no)
  WHERE NOT is_cancelled;

CREATE INDEX IF NOT EXISTS idx_cp_parent_employer ON public.contract_positions(parent_employer_position_id);

ALTER TABLE public.new_unit_price_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.new_unit_price_requests FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.new_unit_price_requests TO authenticated;
