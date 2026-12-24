-- ============================================================================
-- RAUMOPS ERP — DİNAMİK PROJE MODELLEME, YAPI AĞACI & İMALAT TAKİP (031 UP)
-- 4 Entegre Motor:
--   Motor 1: Project Modeling Engine (project_templates, structure_node_types,
--            structure_nodes, structure_templates, structure_versions)
--   Motor 2: Work Breakdown Engine (work_categories, work_catalog_items, work_packages)
--   Motor 3: Mapping Engine (work_package_locations)
--   Motor 4: Progress & Control Engine (work_progress_entries, work_progress_approvals,
--            structure_drawing_links)
-- NOT: Mevcut blocks, work_items, progress_entries tablolarına dokunulmaz (geriye dönük uyumlu).
-- Geri alma: 031_dynamic_project_modeling_engine.down.sql
-- ============================================================================

-- 1. Proje Türleri ve Hazır Şablonlar
CREATE TABLE IF NOT EXISTS public.project_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  sector TEXT NOT NULL DEFAULT 'konut',
  description TEXT DEFAULT '',
  default_tree_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  default_categories_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_system BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_project_templates_scope_code
  ON public.project_templates(COALESCE(company_id, '00000000-0000-0000-0000-000000000000'::uuid), code);

-- 2. Yapı Türleri (33 hazır + müşteri özel türleri)
CREATE TABLE IF NOT EXISTS public.structure_node_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  icon TEXT DEFAULT 'building',
  description TEXT DEFAULT '',
  allowed_parent_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
  allowed_child_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
  custom_fields_schema JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_system BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_structure_node_types_scope_code
  ON public.structure_node_types(COALESCE(company_id, '00000000-0000-0000-0000-000000000000'::uuid), code);

-- 3. Sınırsız Derinlikte Dinamik Yapı Ağacı
CREATE TABLE IF NOT EXISTS public.structure_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES public.structure_nodes(id) ON DELETE RESTRICT,
  node_type_id UUID REFERENCES public.structure_node_types(id) ON DELETE SET NULL,
  node_type_code TEXT NOT NULL DEFAULT 'ozel_alan',
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'cancelled')),
  version INTEGER NOT NULL DEFAULT 1,
  legacy_block_id UUID,
  legacy_space_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_structure_nodes_sibling_code
  ON public.structure_nodes(project_id, COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), code)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_structure_nodes_proj_parent
  ON public.structure_nodes(company_id, project_id, parent_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_structure_nodes_type
  ON public.structure_nodes(company_id, project_id, node_type_code);

-- Döngüsel parent ilişkisini DB düzeyinde engelleyen trigger
CREATE OR REPLACE FUNCTION public.prevent_structure_node_cycle()
RETURNS TRIGGER AS $$
DECLARE
  v_curr UUID;
  v_depth INTEGER := 0;
BEGIN
  IF NEW.parent_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.parent_id = NEW.id THEN
    RAISE EXCEPTION 'STRUCTURE_NODE_CYCLE: Bir yapı öğesi kendisinin üst öğesi olamaz.' USING ERRCODE = 'P0001';
  END IF;
  v_curr := NEW.parent_id;
  WHILE v_curr IS NOT NULL LOOP
    v_depth := v_depth + 1;
    IF v_depth > 64 THEN
      RAISE EXCEPTION 'STRUCTURE_NODE_DEPTH_EXCEEDED: Maksimum derinlik (64) aşıldı.' USING ERRCODE = 'P0001';
    END IF;
    IF v_curr = NEW.id THEN
      RAISE EXCEPTION 'STRUCTURE_NODE_CYCLE: Yapı ağacında döngüsel ilişki engellendi.' USING ERRCODE = 'P0001';
    END IF;
    SELECT parent_id INTO v_curr FROM public.structure_nodes WHERE id = v_curr;
  END LOOP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_structure_node_cycle ON public.structure_nodes;
CREATE TRIGGER trg_prevent_structure_node_cycle
  BEFORE INSERT OR UPDATE OF parent_id ON public.structure_nodes
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_structure_node_cycle();

-- 4. Yapı Versiyonlama (Geçmiş raporların üretildiği yapı sürümü)
CREATE TABLE IF NOT EXISTS public.structure_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  version_no INTEGER NOT NULL CHECK (version_no >= 1),
  label TEXT NOT NULL,
  change_summary TEXT DEFAULT '',
  node_count INTEGER NOT NULL DEFAULT 0,
  snapshot_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, version_no)
);

-- 5. Tekrar Kullanılabilir Yapı / Mahal Şablonları
CREATE TABLE IF NOT EXISTS public.structure_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  template_kind TEXT NOT NULL CHECK (template_kind IN ('blok', 'kat', 'bagimsiz_bolum', 'mahal', 'proje')),
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  tree_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, template_kind, code)
);

-- 6. İmalat Kategorileri (30 varsayılan + özel)
CREATE TABLE IF NOT EXISTS public.work_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  parent_category_id UUID REFERENCES public.work_categories(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_work_categories_scope_code
  ON public.work_categories(COALESCE(company_id, '00000000-0000-0000-0000-000000000000'::uuid), code);

-- 7. İmalat Kataloğu (Fiziksel yapıdan bağımsız; global değişiklik mevcut projeyi bozmaz)
CREATE TABLE IF NOT EXISTS public.work_catalog_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.work_categories(id) ON DELETE SET NULL,
  category_code TEXT NOT NULL DEFAULT 'betonarme',
  sub_category TEXT DEFAULT '',
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'm²',
  description TEXT DEFAULT '',
  default_tracking_method TEXT NOT NULL DEFAULT 'quantity'
    CHECK (default_tracking_method IN ('quantity', 'percentage', 'checklist', 'milestone')),
  photo_required BOOLEAN NOT NULL DEFAULT false,
  inspection_required BOOLEAN NOT NULL DEFAULT true,
  prerequisites_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  default_responsible_role TEXT DEFAULT 'saha_muhendisi',
  default_weight NUMERIC(10,4) NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_work_catalog_scope_code
  ON public.work_catalog_items(COALESCE(company_id, '00000000-0000-0000-0000-000000000000'::uuid), code);

-- 8. Proje İş Paketleri (Katalogdan kopyalanır, bağımsızdır)
CREATE TABLE IF NOT EXISTS public.work_packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  work_item_id UUID REFERENCES public.work_catalog_items(id) ON DELETE SET NULL,
  category_code TEXT NOT NULL DEFAULT 'betonarme',
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'm²',
  tracking_method TEXT NOT NULL DEFAULT 'quantity'
    CHECK (tracking_method IN ('quantity', 'percentage', 'checklist', 'milestone')),
  approval_required BOOLEAN NOT NULL DEFAULT true,
  photo_required BOOLEAN NOT NULL DEFAULT false,
  weight_method TEXT NOT NULL DEFAULT 'quantity'
    CHECK (weight_method IN ('quantity', 'budget', 'manual')),
  manual_weight NUMERIC(12,4) NOT NULL DEFAULT 1,
  budget_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  assigned_subcontractor_id UUID,
  planned_start DATE,
  planned_end DATE,
  status TEXT NOT NULL DEFAULT 'baslamadi'
    CHECK (status IN ('baslamadi', 'hazir', 'devam_ediyor', 'kontrol_bekliyor', 'revizyon_gerekli', 'onaylandi', 'tamamlandi', 'iptal_edildi')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, code)
);

CREATE INDEX IF NOT EXISTS idx_work_packages_company_proj
  ON public.work_packages(company_id, project_id, status);

-- 9. İmalat-Konum Eşleştirme Motoru
CREATE TABLE IF NOT EXISTS public.work_package_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  work_package_id UUID NOT NULL REFERENCES public.work_packages(id) ON DELETE CASCADE,
  structure_node_id UUID NOT NULL REFERENCES public.structure_nodes(id) ON DELETE RESTRICT,
  planned_quantity NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (planned_quantity >= 0),
  unit TEXT NOT NULL DEFAULT 'm²',
  scope_status TEXT NOT NULL DEFAULT 'included' CHECK (scope_status IN ('included', 'excluded', 'override')),
  override_settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (work_package_id, structure_node_id)
);

CREATE INDEX IF NOT EXISTS idx_wpl_company_proj_node
  ON public.work_package_locations(company_id, project_id, structure_node_id);

CREATE INDEX IF NOT EXISTS idx_wpl_pkg_scope
  ON public.work_package_locations(work_package_id, scope_status);

-- 10. İmalat Gerçekleşme Kayıtları (Geçmiş silinmez/ezilmez; revizyon yeni satırla)
CREATE TABLE IF NOT EXISTS public.work_progress_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  work_package_id UUID NOT NULL REFERENCES public.work_packages(id) ON DELETE CASCADE,
  structure_node_id UUID NOT NULL REFERENCES public.structure_nodes(id) ON DELETE RESTRICT,
  quantity NUMERIC(18,4) NOT NULL DEFAULT 0,
  percentage NUMERIC(7,4) NOT NULL DEFAULT 0,
  checklist_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  milestone_reached BOOLEAN NOT NULL DEFAULT false,
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  submitted_by UUID NOT NULL,
  submitted_role TEXT NOT NULL DEFAULT 'saha_muhendisi',
  description TEXT DEFAULT '',
  photo_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'kontrol_bekliyor'
    CHECK (status IN ('baslamadi', 'hazir', 'devam_ediyor', 'kontrol_bekliyor', 'revizyon_gerekli', 'onaylandi', 'tamamlandi', 'iptal_edildi')),
  is_overrun_authorized BOOLEAN NOT NULL DEFAULT false,
  supersedes_entry_id UUID REFERENCES public.work_progress_entries(id) ON DELETE SET NULL,
  structure_version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wpe_company_proj_pkg_node
  ON public.work_progress_entries(company_id, project_id, work_package_id, structure_node_id, status);

-- 11. Saha Kontrol ve Kabul Onayları (Taşeron bildirimi ≠ Şantiye şefi kabulü)
CREATE TABLE IF NOT EXISTS public.work_progress_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  progress_entry_id UUID NOT NULL REFERENCES public.work_progress_entries(id) ON DELETE CASCADE,
  decision TEXT NOT NULL CHECK (decision IN ('onaylandi', 'revizyon_gerekli', 'reddedildi')),
  approver_id UUID NOT NULL,
  approver_role TEXT NOT NULL,
  notes TEXT DEFAULT '',
  decided_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wpa_entry ON public.work_progress_approvals(company_id, progress_entry_id);

-- 12. Çizim Bağlantıları
CREATE TABLE IF NOT EXISTS public.structure_drawing_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  structure_node_id UUID REFERENCES public.structure_nodes(id) ON DELETE CASCADE,
  work_package_id UUID REFERENCES public.work_packages(id) ON DELETE CASCADE,
  drawing_no TEXT NOT NULL,
  revision TEXT NOT NULL DEFAULT 'R00',
  file_url TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS & Anon kapatma (Tüm yeni tablolar)
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'project_templates',
    'structure_node_types',
    'structure_nodes',
    'structure_versions',
    'structure_templates',
    'work_categories',
    'work_catalog_items',
    'work_packages',
    'work_package_locations',
    'work_progress_entries',
    'work_progress_approvals',
    'structure_drawing_links'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated;', t);
  END LOOP;
END $$;
