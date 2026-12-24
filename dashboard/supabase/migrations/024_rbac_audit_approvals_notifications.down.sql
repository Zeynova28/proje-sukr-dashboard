-- ============================================================================
-- RAUMOPS ERP — ADIM 4 GERİ ALMA (024 DOWN)
-- ============================================================================
DROP TRIGGER IF EXISTS trg_prevent_last_admin_removal ON public.company_members;
DROP FUNCTION IF EXISTS public.prevent_last_admin_removal();
DROP TRIGGER IF EXISTS trg_immutable_audit_logs ON public.audit_logs;
DROP FUNCTION IF EXISTS public.prevent_audit_log_mutation();

DROP TABLE IF EXISTS public.notifications;
DROP TABLE IF EXISTS public.approval_events;
DROP TABLE IF EXISTS public.approval_requests;
DROP TABLE IF EXISTS public.audit_logs;
DROP TABLE IF EXISTS public.role_permission_overrides;
DROP TABLE IF EXISTS public.project_members;
