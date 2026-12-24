-- ============================================================================
-- RAUMOPS ERP — DİNAMİK PROJE MODELLEME GERİ ALMA (031 DOWN)
-- ============================================================================
DROP TABLE IF EXISTS public.structure_drawing_links;
DROP TABLE IF EXISTS public.work_progress_approvals;
DROP TABLE IF EXISTS public.work_progress_entries;
DROP TABLE IF EXISTS public.work_package_locations;
DROP TABLE IF EXISTS public.work_packages;
DROP TABLE IF EXISTS public.work_catalog_items;
DROP TABLE IF EXISTS public.work_categories;
DROP TABLE IF EXISTS public.structure_templates;
DROP TABLE IF EXISTS public.structure_versions;
DROP TRIGGER IF EXISTS trg_prevent_structure_node_cycle ON public.structure_nodes;
DROP FUNCTION IF EXISTS public.prevent_structure_node_cycle();
DROP TABLE IF EXISTS public.structure_nodes;
DROP TABLE IF EXISTS public.structure_node_types;
DROP TABLE IF EXISTS public.project_templates;
