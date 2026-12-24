-- ============================================================================
-- RAUMOPS ERP — ADIM 10D GERİ ALMA (034 DOWN)
-- ============================================================================

ALTER TABLE public.audit_logs DROP COLUMN IF EXISTS ip_address;
ALTER TABLE public.metraj_atasman DROP CONSTRAINT IF EXISTS chk_metraj_atasman_approval;
ALTER TABLE public.green_book_movements DROP CONSTRAINT IF EXISTS chk_green_book_minha_sign;
ALTER TABLE public.green_book_movements DROP COLUMN IF EXISTS is_minha;
ALTER TABLE public.erp_contracts DROP COLUMN IF EXISTS allow_qty_overrun;
DROP TABLE IF EXISTS public.metraj_atasman_files;

NOTIFY pgrst, 'reload schema';
