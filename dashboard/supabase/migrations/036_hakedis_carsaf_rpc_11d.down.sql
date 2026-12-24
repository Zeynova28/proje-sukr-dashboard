-- ============================================================================
-- RAUMOPS ERP — ADIM 11D GERİ ALMA (036 DOWN)
-- ============================================================================

DROP FUNCTION IF EXISTS public.fn_get_hakedis_carsaf(UUID, INTEGER, TEXT);
NOTIFY pgrst, 'reload schema';
