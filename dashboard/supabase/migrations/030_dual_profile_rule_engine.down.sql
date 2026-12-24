-- ============================================================================
-- RAUMOPS ERP — SIRA 1 GERİ ALMA (030 DOWN)
-- ============================================================================
DROP TRIGGER IF EXISTS trg_lock_active_contract_rule_profile ON public.erp_contracts;
DROP FUNCTION IF EXISTS public.prevent_active_contract_profile_change();
ALTER TABLE public.erp_contracts
  DROP COLUMN IF EXISTS cost_plus_fee_rate,
  DROP COLUMN IF EXISTS rule_profile_snapshot,
  DROP COLUMN IF EXISTS rule_profile_version_id;
DROP TABLE IF EXISTS public.rule_profile_versions;
DROP TABLE IF EXISTS public.rule_profiles;
