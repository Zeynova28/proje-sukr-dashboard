-- ============================================================================
-- RAUMOPS ERP — ADIM 6: SÖZLEŞME YÖNETİMİ, TEMİNAT/SİGORTA VE PARAMETRE (026 UP)
-- Kapsam:
--   1. erp_contracts: company_id, party_id, subcontracted_from_contract_id,
--      tender_announcement_date, yigs_rule_version, 32 sayılı Karar döviz alanları,
--      duration_days, delay_penalty_daily_rate, delay_penalty_cap_rate, row_version
--   2. contract_bonds & contract_insurances (tutar, kurum, vade, iade, remind_before_days)
--   3. contract_documents: version_no, parent_document_id, is_signed_copy, is_current
--   4. tax_deduction_parameters (onaylı DB parametre tablosu; kodda fallback yok)
-- Geri alma: 026_contracts_management_step6.down.sql
-- ============================================================================

-- 1. Sözleşme ek alanları ve eşzamanlı düzenleme sürümü (row_version)
ALTER TABLE public.erp_contracts
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS subcontracted_from_contract_id UUID REFERENCES public.erp_contracts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tender_announcement_date DATE,
  ADD COLUMN IF NOT EXISTS yigs_rule_version TEXT DEFAULT 'rg_32971_2025_09'
    CHECK (yigs_rule_version IN ('pre_2025_09', 'rg_32971_2025_09')),
  ADD COLUMN IF NOT EXISTS fx_exemption_reason TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS fx_rate_source TEXT DEFAULT 'TCMB',
  ADD COLUMN IF NOT EXISTS fx_rate_type TEXT DEFAULT 'forex_buying'
    CHECK (fx_rate_type IN ('forex_buying', 'forex_selling', 'banknote_buying', 'banknote_selling')),
  ADD COLUMN IF NOT EXISTS fx_rate_date_rule TEXT DEFAULT 'hakedis_tarihi',
  ADD COLUMN IF NOT EXISTS duration_days INT NOT NULL DEFAULT 0 CHECK (duration_days >= 0),
  ADD COLUMN IF NOT EXISTS delay_penalty_daily_rate NUMERIC(8,5) NOT NULL DEFAULT 0 CHECK (delay_penalty_daily_rate >= 0),
  ADD COLUMN IF NOT EXISTS delay_penalty_cap_rate NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (delay_penalty_cap_rate >= 0),
  ADD COLUMN IF NOT EXISTS withholding_override_reason TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS withholding_override_approved_by UUID,
  ADD COLUMN IF NOT EXISTS row_version INT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_cancelled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cancel_reason TEXT DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_erp_contracts_company_status ON public.erp_contracts(company_id, status);
CREATE INDEX IF NOT EXISTS idx_erp_contracts_parent_sub ON public.erp_contracts(subcontracted_from_contract_id);

-- 2. Teminatlar (kullanıcı ayarlı remind_before_days vade uyarılı)
CREATE TABLE IF NOT EXISTS public.contract_bonds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  bond_kind TEXT NOT NULL CHECK (bond_kind IN ('kesin', 'avans', 'nakit_kesinti', 'ek_kesin')),
  instrument_type TEXT NOT NULL CHECK (instrument_type IN ('mektup', 'nakit', 'kefalet_senedi')),
  issuer_institution TEXT NOT NULL DEFAULT '',
  letter_no TEXT DEFAULT '',
  amount NUMERIC(18,2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'TRY' CHECK (currency IN ('TRY', 'USD', 'EUR')),
  issue_date DATE,
  expiry_date DATE,
  return_date DATE,
  remind_before_days INT NOT NULL DEFAULT 30 CHECK (remind_before_days >= 0),
  status TEXT NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'iade_edildi', 'irad_kaydedildi', 'iptal')),
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_contract_bonds_exp ON public.contract_bonds(company_id, contract_id, expiry_date);

-- 3. Sigortalar (All-Risk, İşveren Mali Mesuliyet vb., remind_before_days uyarılı)
CREATE TABLE IF NOT EXISTS public.contract_insurances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  insurance_type TEXT NOT NULL DEFAULT 'all_risk',
  insurer_company TEXT NOT NULL DEFAULT '',
  policy_no TEXT NOT NULL DEFAULT '',
  coverage_amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (coverage_amount >= 0),
  currency TEXT NOT NULL DEFAULT 'TRY' CHECK (currency IN ('TRY', 'USD', 'EUR')),
  start_date DATE,
  expiry_date DATE,
  remind_before_days INT NOT NULL DEFAULT 30 CHECK (remind_before_days >= 0),
  status TEXT NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'yenilendi', 'suresi_doldu', 'iptal')),
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_contract_insurances_exp ON public.contract_insurances(company_id, contract_id, expiry_date);

-- 4. Sözleşme belgeleri sürümleme ve imzalı nüsha ayrımı
ALTER TABLE public.contract_documents
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS parent_document_id UUID REFERENCES public.contract_documents(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS version_no INT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_signed_copy BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_current BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS expiry_date DATE,
  ADD COLUMN IF NOT EXISTS remind_before_days INT NOT NULL DEFAULT 30 CHECK (remind_before_days >= 0);

-- 5. Onaylı Vergi ve Kesinti Parametre Tablosu (kodda sabit oran/fallback yok)
CREATE TABLE IF NOT EXISTS public.tax_deduction_parameters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  param_code TEXT NOT NULL,
  sector_type TEXT NOT NULL DEFAULT 'tumu' CHECK (sector_type IN ('kamu', 'ozel', 'tumu')),
  buyer_tax_category TEXT NOT NULL DEFAULT 'tumu' CHECK (buyer_tax_category IN ('belirlenmis_alici', 'kdv_mukellefi', 'diger', 'tumu')),
  is_subcontract_transfer BOOLEAN NOT NULL DEFAULT false,
  value NUMERIC(18,6) NOT NULL,
  value_type TEXT NOT NULL DEFAULT 'oran' CHECK (value_type IN ('oran', 'kesir', 'tutar')),
  valid_from DATE NOT NULL,
  valid_to DATE,
  approval_status TEXT NOT NULL DEFAULT 'mali_musavir_onayi_bekliyor'
    CHECK (approval_status IN ('mali_musavir_onayi_bekliyor', 'onayli', 'pasif')),
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tdp_company_code_date ON public.tax_deduction_parameters(company_id, param_code, valid_from DESC);

-- 6. RLS ve anon kapama
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['contract_bonds', 'contract_insurances', 'tax_deduction_parameters'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated;', t);
  END LOOP;
END
$$;
