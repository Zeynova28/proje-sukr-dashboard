-- ============================================================================
-- RAUMOPS ERP — PROJECT TEMPLATES LIBRARY GERİ ALMA (032 DOWN)
-- ============================================================================
DROP TABLE IF EXISTS public.template_favorites;
DROP TABLE IF EXISTS public.template_media;
DROP TABLE IF EXISTS public.template_room_types;
DROP TABLE IF EXISTS public.template_work_items;
DROP TABLE IF EXISTS public.template_work_categories;
DROP TABLE IF EXISTS public.template_structure_nodes;
DROP INDEX IF EXISTS public.uq_projects_creation_idempotency;
DROP INDEX IF EXISTS public.uq_project_templates_slug;
DROP TABLE IF EXISTS public.template_categories;
