-- ============================================================================
-- RAUMOPS ERP — 037 GERİ ALMA (DOWN)
-- ============================================================================

DROP FUNCTION IF EXISTS public.fn_get_sla_control_queue(UUID, UUID, TIMESTAMPTZ);
DROP TRIGGER IF EXISTS trg_guard_hakedis_overrun_lock ON public.hakedis_reports;
DROP FUNCTION IF EXISTS public.fn_guard_hakedis_overrun_lock();
DROP TRIGGER IF EXISTS trg_guard_approval_logs ON public.approval_logs;
DROP FUNCTION IF EXISTS public.fn_guard_approval_logs();
DROP TRIGGER IF EXISTS trg_block_transferred_metraj_revert ON public.hakedis_metraj_rows;
DROP TRIGGER IF EXISTS trg_block_transferred_atasman_revert ON public.metraj_atasman;
DROP FUNCTION IF EXISTS public.fn_block_transferred_atasman_revert();

DROP TABLE IF EXISTS public.contract_material_offsets;
DROP TABLE IF EXISTS public.contract_bond_movements;
DROP TABLE IF EXISTS public.contract_advance_movements;
DROP TABLE IF EXISTS public.approval_logs;
DROP TABLE IF EXISTS public.sla_holidays;
DROP TABLE IF EXISTS public.sla_rules;

ALTER TABLE public.green_book_movements DROP CONSTRAINT IF EXISTS chk_gb_entry_type_sign;
ALTER TABLE public.green_book_movements DROP COLUMN IF EXISTS entry_type;

NOTIFY pgrst, 'reload schema';
