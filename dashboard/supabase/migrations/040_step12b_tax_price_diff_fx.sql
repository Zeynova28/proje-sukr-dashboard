-- ============================================================================
-- RAUMOPS ERP — ADIM 12B: VERGİ PARAMETRELERİ, FİYAT FARKI & TCMB KUR TABLOLARI (040 UP)
-- Altın Kural (K3): Oranlar koda gömülmez; tarihli + mali müşavir onaylı DB kaydıdır.
-- Geri alma: 040_step12b_tax_price_diff_fx.down.sql
-- ============================================================================

-- 1. TAX_DEDUCTION_PARAMETERS GENİŞLETME
ALTER TABLE public.tax_deduction_parameters
  ADD COLUMN IF NOT EXISTS valid_to DATE,
  ADD COLUMN IF NOT EXISTS sector_scope TEXT NOT NULL DEFAULT 'genel'
    CHECK (sector_scope IN ('kamu', 'ozel', 'genel')),
  ADD COLUMN IF NOT EXISTS buyer_tax_category TEXT
    CHECK (buyer_tax_category IS NULL OR buyer_tax_category IN ('belirlenmis_alici', 'kdv_mukellefi', 'diger')),
  ADD COLUMN IF NOT EXISTS legal_basis TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS version_tag TEXT NOT NULL DEFAULT 'v1',
  ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'mali_musavir_onayi_bekliyor'
    CHECK (approval_status IN ('mali_musavir_onayi_bekliyor', 'onaylandi', 'arsiv')),
  ADD COLUMN IF NOT EXISTS approved_by UUID,
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_tax_param_valid_range') THEN
    ALTER TABLE public.tax_deduction_parameters
      ADD CONSTRAINT chk_tax_param_valid_range
      CHECK (valid_to IS NULL OR valid_to >= valid_from);
  END IF;
END $$;

-- 2. SÖZLEŞME BAZLI KESİNTİ İSTİSNALARI & İLK HAKEDİŞ SONRASI REVİZYON KİLİDİ
CREATE TABLE IF NOT EXISTS public.contract_deductions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  deduction_code TEXT NOT NULL CHECK (deduction_code IN ('avans', 'nakit_teminat', 'tevkifat_istisna', 'stopaj_istisna', 'diger')),
  base_type TEXT NOT NULL DEFAULT 'I_PLUS_FF' CHECK (base_type IN ('I', 'I_PLUS_FF', 'KDV', 'G')),
  rate NUMERIC(10, 6) NOT NULL DEFAULT 0 CHECK (rate >= 0),
  withholding_override_applies BOOLEAN,
  withholding_override_reason TEXT NOT NULL DEFAULT '',
  withholding_override_approved_by UUID,
  revision_no INTEGER NOT NULL DEFAULT 1 CHECK (revision_no >= 1),
  revision_reason TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_contract_deduction_rev UNIQUE (contract_id, deduction_code, revision_no)
);

CREATE OR REPLACE FUNCTION public.fn_guard_contract_deduction_revision()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_approved_hak INT := 0;
BEGIN
  SELECT count(*) INTO v_approved_hak
  FROM public.hakedis_reports
  WHERE contract_id = NEW.contract_id
    AND status IN ('onayli', 'faturalandi', 'odendi');

  IF v_approved_hak > 0 THEN
    IF (NEW.base_type IS DISTINCT FROM OLD.base_type OR NEW.rate IS DISTINCT FROM OLD.rate)
       AND length(trim(COALESCE(NEW.revision_reason, ''))) < 5
    THEN
      RAISE EXCEPTION 'ILK_HAKEDIS_SONRASI_GEREKCE_ZORUNLU: Onaylı hakedişi olan sözleşmede matrah/oran değişikliği için en az 5 karakter revizyon gerekçesi zorunludur.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_contract_deduction_revision ON public.contract_deductions;
CREATE TRIGGER trg_guard_contract_deduction_revision
  BEFORE UPDATE ON public.contract_deductions
  FOR EACH ROW EXECUTE FUNCTION public.fn_guard_contract_deduction_revision();

-- 3. FİYAT FARKI ENDEKS SERİSİ, KONFİGÜRASYON & HAKEDİŞ FF KAYDI
CREATE TABLE IF NOT EXISTS public.price_index_series (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  index_code TEXT NOT NULL,
  period_ym TEXT NOT NULL CHECK (period_ym ~ '^\d{4}-\d{2}$'),
  index_value NUMERIC(18, 6) NOT NULL CHECK (index_value > 0),
  source TEXT NOT NULL DEFAULT 'TUIK',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_price_index_series UNIQUE (company_id, index_code, period_ym)
);

CREATE TABLE IF NOT EXISTS public.contract_price_diff_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  is_enabled BOOLEAN NOT NULL DEFAULT false,
  formula_version TEXT NOT NULL DEFAULT 'ozel_pn_v1' CHECK (formula_version IN ('ozel_pn_v1', 'kamu_4734_taslak')),
  base_month TEXT CHECK (base_month IS NULL OR base_month ~ '^\d{4}-\d{2}$'),
  a NUMERIC(6, 4) NOT NULL DEFAULT 1.0000 CHECK (a >= 0),
  b1 NUMERIC(6, 4) NOT NULL DEFAULT 0.0000 CHECK (b1 >= 0),
  b2 NUMERIC(6, 4) NOT NULL DEFAULT 0.0000 CHECK (b2 >= 0),
  b3 NUMERIC(6, 4) NOT NULL DEFAULT 0.0000 CHECK (b3 >= 0),
  b4 NUMERIC(6, 4) NOT NULL DEFAULT 0.0000 CHECK (b4 >= 0),
  b5 NUMERIC(6, 4) NOT NULL DEFAULT 0.0000 CHECK (b5 >= 0),
  c NUMERIC(6, 4) NOT NULL DEFAULT 0.0000 CHECK (c >= 0),
  index_map_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_contract_price_diff_config UNIQUE (contract_id),
  CONSTRAINT chk_price_diff_weights_sum_one CHECK (
    NOT is_enabled OR ROUND(a + b1 + b2 + b3 + b4 + b5 + c, 4) = 1.0000
  )
);

CREATE TABLE IF NOT EXISTS public.contract_price_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  hakedis_id UUID NOT NULL REFERENCES public.hakedis_reports(id) ON DELETE CASCADE,
  apply_month TEXT NOT NULL CHECK (apply_month ~ '^\d{4}-\d{2}$'),
  base_amount NUMERIC(18, 2) NOT NULL,
  pn_value NUMERIC(12, 6) NOT NULL,
  adjustment_amount NUMERIC(18, 2) NOT NULL,
  formula_snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_price_adjustment_per_hakedis UNIQUE (hakedis_id)
);

-- 4. TCMB GÜNLÜK & MANUEL KUR TABLOSU
CREATE TABLE IF NOT EXISTS public.exchange_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  currency CHAR(3) NOT NULL CHECK (currency IN ('USD', 'EUR')),
  rate_date DATE NOT NULL,
  published_date DATE NOT NULL,
  forex_buying NUMERIC(14, 6) NOT NULL CHECK (forex_buying > 0),
  forex_selling NUMERIC(14, 6) NOT NULL CHECK (forex_selling > 0),
  effective_buying NUMERIC(14, 6) CHECK (effective_buying IS NULL OR effective_buying > 0),
  effective_selling NUMERIC(14, 6) CHECK (effective_selling IS NULL OR effective_selling > 0),
  source TEXT NOT NULL DEFAULT 'TCMB_AUTO' CHECK (source IN ('TCMB_AUTO', 'MANUAL')),
  manual_reason TEXT NOT NULL DEFAULT '',
  entered_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_exchange_rates_comp_cur_date_src UNIQUE (company_id, currency, rate_date, source),
  CONSTRAINT chk_manual_fx_reason CHECK (
    source <> 'MANUAL' OR length(trim(manual_reason)) >= 5
  )
);

CREATE INDEX IF NOT EXISTS idx_exchange_rates_lookup
  ON public.exchange_rates(company_id, currency, published_date DESC);

-- 5. HAKEDIS_REPORTS KUR & PARAMETRE SNAPSHOT ALANLARI
ALTER TABLE public.hakedis_reports
  ADD COLUMN IF NOT EXISTS fx_rate_used NUMERIC(14, 6) NOT NULL DEFAULT 1.000000 CHECK (fx_rate_used > 0),
  ADD COLUMN IF NOT EXISTS fx_rate_date DATE,
  ADD COLUMN IF NOT EXISTS fx_published_date DATE,
  ADD COLUMN IF NOT EXISTS fx_rate_source TEXT NOT NULL DEFAULT 'BASE_TRY'
    CHECK (fx_rate_source IN ('BASE_TRY', 'TCMB_AUTO', 'MANUAL')),
  ADD COLUMN IF NOT EXISTS try_equivalent_amount NUMERIC(18, 2),
  ADD COLUMN IF NOT EXISTS parameter_snapshot_json JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 6. RLS VE YETKİLER (ANON TAMAMEN KAPALI)
ALTER TABLE public.contract_deductions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_index_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_price_diff_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contract_price_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exchange_rates ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.contract_deductions, public.price_index_series,
  public.contract_price_diff_configs, public.contract_price_adjustments,
  public.exchange_rates FROM anon;

GRANT SELECT, INSERT, UPDATE ON TABLE public.contract_deductions, public.price_index_series,
  public.contract_price_diff_configs, public.contract_price_adjustments,
  public.exchange_rates TO authenticated;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'contract_deductions','price_index_series','contract_price_diff_configs',
    'contract_price_adjustments','exchange_rates'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I_company_isolation ON public.%I', t, t);
    EXECUTE format(
      'CREATE POLICY %I_company_isolation ON public.%I FOR ALL TO authenticated USING (company_id = (auth.jwt() ->> ''company_id'')::uuid) WITH CHECK (company_id = (auth.jwt() ->> ''company_id'')::uuid)',
      t, t
    );
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
