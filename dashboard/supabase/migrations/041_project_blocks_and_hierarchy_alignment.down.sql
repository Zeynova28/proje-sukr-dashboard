-- ============================================================================
-- RAUMOPS ERP — 041 GERİ ALMA (DOWN)
-- ============================================================================

DROP TRIGGER IF EXISTS trg_block_locked_project_block_delete ON public.project_blocks;
DROP FUNCTION IF EXISTS public.fn_block_locked_project_block_delete();
DROP TABLE IF EXISTS public.project_blocks;

ALTER TABLE public.spaces
  DROP COLUMN IF EXISTS unit_type;

ALTER TABLE public.projects
  DROP COLUMN IF EXISTS created_by,
  DROP COLUMN IF EXISTS status,
  DROP COLUMN IF EXISTS default_sla_hours,
  DROP COLUMN IF EXISTS period_type,
  DROP COLUMN IF EXISTS location_text;

NOTIFY pgrst, 'reload schema';
