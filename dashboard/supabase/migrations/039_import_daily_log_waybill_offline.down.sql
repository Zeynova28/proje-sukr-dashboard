-- ============================================================================
-- RAUMOPS ERP — 039 GERİ ALMA (DOWN)
-- ============================================================================

DROP TRIGGER IF EXISTS trg_audit_site_daily_attachments ON public.site_daily_attachments;
DROP TRIGGER IF EXISTS trg_audit_site_daily_materials ON public.site_daily_materials;
DROP TRIGGER IF EXISTS trg_audit_site_daily_work_items ON public.site_daily_work_items;
DROP TRIGGER IF EXISTS trg_audit_site_daily_equipment ON public.site_daily_equipment;
DROP TRIGGER IF EXISTS trg_audit_site_daily_labor ON public.site_daily_labor;
DROP TRIGGER IF EXISTS trg_audit_site_daily_logs ON public.site_daily_logs;
DROP FUNCTION IF EXISTS public.fn_write_site_daily_audit_log();
ALTER TABLE public.audit_logs DROP COLUMN IF EXISTS changed_fields;

DROP FUNCTION IF EXISTS public.fn_get_project_daily_vs_hakedis_reconciliation(UUID, INTEGER, UUID, NUMERIC);
DROP VIEW IF EXISTS public.v_site_daily_log_rollups;
DROP FUNCTION IF EXISTS public.fn_transfer_work_items_to_green_book(UUID, UUID, UUID, UUID, UUID[], UUID, NUMERIC);
DROP TRIGGER IF EXISTS trg_guard_import_closed_period ON public.erp_import_batches;
DROP FUNCTION IF EXISTS public.fn_guard_import_closed_period();
DROP TRIGGER IF EXISTS trg_block_transferred_file_delete ON public.metraj_atasman_files;
DROP FUNCTION IF EXISTS public.fn_block_transferred_file_delete();
DROP TRIGGER IF EXISTS trg_guard_site_daily_work_items ON public.site_daily_work_items;
DROP FUNCTION IF EXISTS public.fn_guard_site_daily_work_items();

DROP TRIGGER IF EXISTS trg_daily_materials_lock ON public.site_daily_materials;
DROP TRIGGER IF EXISTS trg_daily_work_items_lock ON public.site_daily_work_items;
DROP TRIGGER IF EXISTS trg_daily_equipment_lock ON public.site_daily_equipment;
DROP TRIGGER IF EXISTS trg_daily_labor_lock ON public.site_daily_labor;
DROP FUNCTION IF EXISTS public.fn_guard_daily_child_lock();
DROP TRIGGER IF EXISTS trg_site_daily_logs_lock ON public.site_daily_logs;
DROP FUNCTION IF EXISTS public.fn_guard_site_daily_logs();
DROP TRIGGER IF EXISTS trg_guard_site_daily_attachments ON public.site_daily_attachments;
DROP FUNCTION IF EXISTS public.fn_guard_site_daily_attachments();
DROP TABLE IF EXISTS public.site_daily_attachments;
DROP TABLE IF EXISTS public.work_item_waybill_links;
DROP INDEX IF EXISTS uq_atasman_files_client_uuid;
ALTER TABLE public.metraj_atasman_files
  DROP COLUMN IF EXISTS attachment_type,
  DROP COLUMN IF EXISTS work_item_id,
  DROP COLUMN IF EXISTS client_uuid,
  DROP COLUMN IF EXISTS storage_key;

DROP TABLE IF EXISTS public.site_daily_work_items;
DROP TABLE IF EXISTS public.site_daily_materials;
DROP TABLE IF EXISTS public.site_daily_equipment;
DROP TABLE IF EXISTS public.site_daily_labor;
DROP TABLE IF EXISTS public.site_daily_logs;
DROP TABLE IF EXISTS public.site_daily_import_errors;
DROP TABLE IF EXISTS public.site_daily_import_batches;
DROP TABLE IF EXISTS public.erp_import_staging_rows;
DROP TABLE IF EXISTS public.erp_import_batches;

NOTIFY pgrst, 'reload schema';
