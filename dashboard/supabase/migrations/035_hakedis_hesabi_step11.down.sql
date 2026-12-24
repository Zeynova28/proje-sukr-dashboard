-- ============================================================================
-- RAUMOPS ERP — ADIM 11B GERİ ALMA (035 DOWN)
-- ============================================================================

DROP TRIGGER IF EXISTS trg_guard_hakedis_deduction_lines ON public.hakedis_deduction_lines;
DROP TRIGGER IF EXISTS trg_guard_hakedis_lines ON public.hakedis_lines;
DROP FUNCTION IF EXISTS public.fn_guard_hakedis_children();

DROP TRIGGER IF EXISTS trg_guard_hakedis_reports ON public.hakedis_reports;
DROP FUNCTION IF EXISTS public.fn_guard_hakedis_reports();

DROP TABLE IF EXISTS public.hakedis_deduction_lines;
DROP TABLE IF EXISTS public.hakedis_lines;
DROP TABLE IF EXISTS public.hakedis_reports;

NOTIFY pgrst, 'reload schema';
