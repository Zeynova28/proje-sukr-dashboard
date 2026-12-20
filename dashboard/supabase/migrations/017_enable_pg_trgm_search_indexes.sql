-- ============================================================================
-- RAUMOPS ERP - PG_TRGM ARAMA INDEKSLERI (017)
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS idx_position_library_name_trgm ON public.position_library USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_position_library_pozno_trgm ON public.position_library USING gin (poz_no gin_trgm_ops);
