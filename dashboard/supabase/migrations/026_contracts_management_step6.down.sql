-- ============================================================================
-- RAUMOPS ERP — ADIM 6 GERİ ALMA (026 DOWN)
-- ============================================================================
DROP TABLE IF EXISTS public.tax_deduction_parameters;
DROP TABLE IF EXISTS public.contract_insurances;
DROP TABLE IF EXISTS public.contract_bonds;
DROP INDEX IF EXISTS public.idx_erp_contracts_parent_sub;
DROP INDEX IF EXISTS public.idx_erp_contracts_company_status;
