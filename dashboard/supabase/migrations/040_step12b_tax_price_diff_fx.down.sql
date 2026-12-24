-- ============================================================================
-- RAUMOPS ERP — 040 GERİ ALMA (DOWN)
-- ============================================================================

ALTER TABLE public.hakedis_reports
  DROP COLUMN IF EXISTS parameter_snapshot_json,
  DROP COLUMN IF EXISTS try_equivalent_amount,
  DROP COLUMN IF EXISTS fx_rate_source,
  DROP COLUMN IF EXISTS fx_published_date,
  DROP COLUMN IF EXISTS fx_rate_date,
  DROP COLUMN IF EXISTS fx_rate_used;

DROP TABLE IF EXISTS public.exchange_rates;
DROP TABLE IF EXISTS public.contract_price_adjustments;
DROP TABLE IF EXISTS public.contract_price_diff_configs;
DROP TABLE IF EXISTS public.price_index_series;

DROP TRIGGER IF EXISTS trg_guard_contract_deduction_revision ON public.contract_deductions;
DROP FUNCTION IF EXISTS public.fn_guard_contract_deduction_revision();
DROP TABLE IF EXISTS public.contract_deductions;

ALTER TABLE public.tax_deduction_parameters
  DROP CONSTRAINT IF EXISTS chk_tax_param_valid_range,
  DROP COLUMN IF EXISTS approved_at,
  DROP COLUMN IF EXISTS approved_by,
  DROP COLUMN IF EXISTS approval_status,
  DROP COLUMN IF EXISTS version_tag,
  DROP COLUMN IF EXISTS legal_basis,
  DROP COLUMN IF EXISTS buyer_tax_category,
  DROP COLUMN IF EXISTS sector_scope,
  DROP COLUMN IF EXISTS valid_to;

NOTIFY pgrst, 'reload schema';
