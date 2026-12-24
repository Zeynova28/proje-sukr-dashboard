-- ============================================================================
-- RAUMOPS ERP — 038 GERİ ALMA (DOWN)
-- ============================================================================

DROP FUNCTION IF EXISTS public.fn_get_hakedis_icmal_by_entry_type(UUID, INTEGER, TEXT);
DROP TRIGGER IF EXISTS trg_block_locked_floor_delete ON public.floors;
DROP TRIGGER IF EXISTS trg_block_locked_space_delete ON public.spaces;
DROP FUNCTION IF EXISTS public.fn_block_locked_structure_delete();
DROP TABLE IF EXISTS public.project_revisions;
ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS chk_projects_code_format;
ALTER TABLE public.projects
  DROP COLUMN IF EXISTS source_project_id,
  DROP COLUMN IF EXISTS current_revision_no,
  DROP COLUMN IF EXISTS work_calendar_json,
  DROP COLUMN IF EXISTS default_unit_system,
  DROP COLUMN IF EXISTS project_type;

NOTIFY pgrst, 'reload schema';
