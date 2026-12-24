-- ============================================================================
-- RAUMOPS ERP — ADIM 5 GERİ ALMA (025 DOWN)
-- ============================================================================
DROP TABLE IF EXISTS public.spaces;
DROP TABLE IF EXISTS public.floors;
DROP INDEX IF EXISTS public.idx_parties_company_type;
DROP INDEX IF EXISTS public.idx_projects_company;
DROP INDEX IF EXISTS public.uq_companies_tax_no;
