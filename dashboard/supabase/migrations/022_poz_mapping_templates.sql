-- ============================================================================
-- RAUMOPS ERP - EXCEL / CSV SUTUN ESLEME SABLONLARI (022)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.position_import_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  source_id UUID REFERENCES public.position_sources(id) ON DELETE SET NULL,
  template_name TEXT NOT NULL,
  file_format TEXT NOT NULL DEFAULT 'xlsx' CHECK (file_format IN ('xlsx', 'csv')),
  mapping_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

SELECT private.apply_active_rls('position_import_templates');

-- position_import_staging.change_type kisitina 'kod_degisti_olasi' ekle
ALTER TABLE public.position_import_staging
  DROP CONSTRAINT IF EXISTS position_import_staging_change_type_check;
ALTER TABLE public.position_import_staging
  ADD CONSTRAINT position_import_staging_change_type_check
  CHECK (change_type IN (
    'yeni',
    'fiyat_degisti',
    'aciklama_degisti',
    'birim_degisti',
    'analiz_degisti',
    'kod_degisti_olasi',
    'silindi',
    'degismedi',
    'mukerrer'
  ));
