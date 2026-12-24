-- ============================================================================
-- RAUMOPS ERP — PROJECT TEMPLATES DYNAMIC LIBRARY (032 UP)
-- Mevcut project_templates tablosunu genişletir; tekrar tablo oluşturmaz.
-- Yeni tablolar: template_categories, template_structure_nodes,
--   template_work_categories, template_work_items, template_room_types,
--   template_media, template_favorites
-- Geri alma: 032_project_templates_library.down.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.template_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT DEFAULT '',
  cover_image TEXT DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.project_templates
  ADD COLUMN IF NOT EXISTS slug TEXT,
  ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES public.template_categories(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cover_image TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS gallery_images JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS sub_templates JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS template_version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  ADD COLUMN IF NOT EXISTS usage_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS uq_project_templates_slug
  ON public.project_templates(slug)
  WHERE slug IS NOT NULL AND slug <> '';

-- Tekrarlı şablon-proje oluşturmada idempotency kontrolü
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS source_template_id UUID REFERENCES public.project_templates(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_template_version INTEGER,
  ADD COLUMN IF NOT EXISTS creation_idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_projects_creation_idempotency
  ON public.projects(company_id, creation_idempotency_key)
  WHERE creation_idempotency_key IS NOT NULL AND creation_idempotency_key <> '';

CREATE TABLE IF NOT EXISTS public.template_structure_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID NOT NULL REFERENCES public.project_templates(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES public.template_structure_nodes(id) ON DELETE CASCADE,
  node_type TEXT NOT NULL,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_tsn_template ON public.template_structure_nodes(template_id, sort_order);

CREATE TABLE IF NOT EXISTS public.template_work_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID NOT NULL REFERENCES public.project_templates(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE (template_id, code)
);

CREATE TABLE IF NOT EXISTS public.template_work_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID NOT NULL REFERENCES public.project_templates(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.template_work_categories(id) ON DELETE SET NULL,
  category_code TEXT NOT NULL DEFAULT 'betonarme',
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'm²',
  tracking_method TEXT NOT NULL DEFAULT 'quantity' CHECK (tracking_method IN ('quantity', 'percentage', 'checklist', 'milestone')),
  default_settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (template_id, code)
);

CREATE TABLE IF NOT EXISTS public.template_room_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID NOT NULL REFERENCES public.project_templates(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (template_id, code)
);

CREATE TABLE IF NOT EXISTS public.template_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID NOT NULL REFERENCES public.project_templates(id) ON DELETE CASCADE,
  media_type TEXT NOT NULL DEFAULT 'cover' CHECK (media_type IN ('cover', 'gallery', 'diagram')),
  media_url TEXT NOT NULL,
  alt_text TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.template_favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  template_id UUID NOT NULL REFERENCES public.project_templates(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, template_id)
);

-- RLS & Anon kapatma
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'template_categories',
    'template_structure_nodes',
    'template_work_categories',
    'template_work_items',
    'template_room_types',
    'template_media',
    'template_favorites'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated;', t);
  END LOOP;
END $$;
