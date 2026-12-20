-- ============================================================================
-- RAUMOPS ERP - AKILLI POZ KUTUPHANESI VE OTOMATIK POZ AKTARIM SISTEMI (015)
-- Mevcut position_library, position_price_versions, position_analyses,
-- position_analysis_resources ve budget_positions tablolarini koruyarak genisletir.
-- ============================================================================

-- 1. RESMI VE OZEL VERI KAYNAKLARI
CREATE TABLE IF NOT EXISTS public.position_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL DEFAULT '',
  source_type TEXT NOT NULL DEFAULT 'resmi'
    CHECK (source_type IN ('resmi', 'ozel', 'tedarikci', 'kurum_ici')),
  official_url TEXT NOT NULL DEFAULT '',
  feed_url TEXT DEFAULT '',
  adapter_type TEXT NOT NULL DEFAULT 'file_upload'
    CHECK (adapter_type IN ('api', 'excel', 'csv', 'xml', 'pdf', 'web_check', 'file_upload')),
  requires_license BOOLEAN NOT NULL DEFAULT false,
  license_note TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  check_interval_hours INT NOT NULL DEFAULT 24,
  connection_status TEXT NOT NULL DEFAULT 'bagli_degil'
    CHECK (connection_status IN (
      'bagli',
      'son_kontrol_basarili',
      'yeni_yayin_bulundu',
      'ice_aktarma_bekliyor',
      'lisans_gerekiyor',
      'baglanti_hatasi',
      'veri_formati_degismis',
      'bagli_degil'
    )),
  last_checked_at TIMESTAMPTZ,
  last_success_at TIMESTAMPTZ,
  last_publication_label TEXT DEFAULT '',
  last_content_hash TEXT DEFAULT '',
  last_error TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. KAYNAK BAGLANTI AYARLARI
CREATE TABLE IF NOT EXISTS public.source_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID NOT NULL REFERENCES public.position_sources(id) ON DELETE CASCADE,
  endpoint_url TEXT DEFAULT '',
  auth_mode TEXT NOT NULL DEFAULT 'none'
    CHECK (auth_mode IN ('none', 'api_key', 'oauth2', 'basic', 'subscription')),
  headers_json JSONB DEFAULT '{}'::jsonb,
  format_signature TEXT DEFAULT '',
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  last_status_code INT,
  last_response_ms INT,
  last_verified_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(source_id)
);

-- 3. KAYNAK YAYIN VERSIYONLARI (YIL / DONEM BAZLI ARSIV)
CREATE TABLE IF NOT EXISTS public.source_publication_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID NOT NULL REFERENCES public.position_sources(id) ON DELETE CASCADE,
  publication_year INT NOT NULL,
  publication_period TEXT NOT NULL DEFAULT 'yillik',
  publication_label TEXT NOT NULL,
  content_hash TEXT DEFAULT '',
  original_file_url TEXT DEFAULT '',
  file_name TEXT DEFAULT '',
  file_format TEXT DEFAULT 'xlsx',
  total_rows INT NOT NULL DEFAULT 0,
  new_count INT NOT NULL DEFAULT 0,
  updated_count INT NOT NULL DEFAULT 0,
  removed_count INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'onizleme'
    CHECK (status IN ('onizleme', 'onay_bekliyor', 'yayimlandi', 'arsivlendi', 'hatali')),
  published_by TEXT DEFAULT '',
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. KAYNAK ICE AKTARMA ISLERI
CREATE TABLE IF NOT EXISTS public.source_import_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID REFERENCES public.position_sources(id) ON DELETE SET NULL,
  publication_version_id UUID REFERENCES public.source_publication_versions(id) ON DELETE SET NULL,
  job_type TEXT NOT NULL DEFAULT 'file_import'
    CHECK (job_type IN ('auto_check', 'api_sync', 'file_import', 'excel_import', 'csv_import', 'xml_import', 'pdf_import')),
  file_name TEXT DEFAULT '',
  file_format TEXT DEFAULT '',
  content_hash TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'bekliyor'
    CHECK (status IN ('bekliyor', 'isleniyor', 'onizleme_hazir', 'onaylandi', 'tamamlandi', 'hatali', 'iptal')),
  total_rows INT NOT NULL DEFAULT 0,
  new_count INT NOT NULL DEFAULT 0,
  price_changed_count INT NOT NULL DEFAULT 0,
  desc_changed_count INT NOT NULL DEFAULT 0,
  unit_changed_count INT NOT NULL DEFAULT 0,
  removed_count INT NOT NULL DEFAULT 0,
  error_count INT NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  created_by TEXT DEFAULT '',
  summary_note TEXT DEFAULT ''
);

-- 5. ORIJINAL KAYNAK BELGELERI (DEGISTIRILEMEZ KOPYA + HASH)
CREATE TABLE IF NOT EXISTS public.source_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID REFERENCES public.position_sources(id) ON DELETE SET NULL,
  import_job_id UUID REFERENCES public.source_import_jobs(id) ON DELETE SET NULL,
  file_name TEXT NOT NULL,
  file_format TEXT NOT NULL DEFAULT 'xlsx',
  file_size BIGINT NOT NULL DEFAULT 0,
  storage_path TEXT DEFAULT '',
  file_url TEXT DEFAULT '',
  content_hash TEXT NOT NULL DEFAULT '',
  uploaded_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. MEVCUT position_library GENISLETME
ALTER TABLE public.position_library
  ADD COLUMN IF NOT EXISTS source_id UUID REFERENCES public.position_sources(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_poz_id TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS source_book TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS publication_period TEXT DEFAULT 'yillik',
  ADD COLUMN IF NOT EXISTS price_date DATE,
  ADD COLUMN IF NOT EXISTS valid_until DATE,
  ADD COLUMN IF NOT EXISTS classification TEXT NOT NULL DEFAULT 'resmi'
    CHECK (classification IN ('resmi', 'ozel', 'sirket_ortak')),
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'aktif'
    CHECK (status IN ('aktif', 'guncelleme_bekliyor', 'arsiv', 'kullanimdan_kaldirildi')),
  ADD COLUMN IF NOT EXISTS price_method TEXT DEFAULT 'manuel'
    CHECK (price_method IN ('analiz', 'manuel', 'teklif', 'kopya', 'resmi_kaynak')),
  ADD COLUMN IF NOT EXISTS is_vat_included BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_shared_company BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS analysis_summary JSONB DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_position_library_source_id ON public.position_library(source_id);
CREATE INDEX IF NOT EXISTS idx_position_library_classification ON public.position_library(classification, status);

-- 7. MEVCUT position_price_versions GENISLETME
ALTER TABLE public.position_price_versions
  ADD COLUMN IF NOT EXISTS source_id UUID REFERENCES public.position_sources(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS publication_version_id UUID REFERENCES public.source_publication_versions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS publication_period TEXT DEFAULT 'yillik',
  ADD COLUMN IF NOT EXISTS previous_price NUMERIC(18,4),
  ADD COLUMN IF NOT EXISTS change_type TEXT DEFAULT 'guncelleme';

-- 8. MEVCUT position_analysis_resources GENISLETME
ALTER TABLE public.position_analysis_resources
  ADD COLUMN IF NOT EXISTS source_price_date DATE,
  ADD COLUMN IF NOT EXISTS source_document_ref TEXT DEFAULT '';

-- 9. KAYNAK / RAYIC KATALOGU
CREATE TABLE IF NOT EXISTS public.position_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_code TEXT NOT NULL UNIQUE,
  resource_name TEXT NOT NULL,
  resource_type TEXT NOT NULL DEFAULT 'malzeme'
    CHECK (resource_type IN ('malzeme', 'iscilik', 'makine', 'nakliye', 'taseron', 'diger')),
  unit TEXT NOT NULL DEFAULT 'adet',
  unit_price NUMERIC(18,4) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'TRY',
  price_date DATE DEFAULT CURRENT_DATE,
  source_id UUID REFERENCES public.position_sources(id) ON DELETE SET NULL,
  source_document_ref TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. ANALIZ KALEMLERI (NORMALIZE EDILMIS)
CREATE TABLE IF NOT EXISTS public.position_analysis_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  analysis_id UUID NOT NULL REFERENCES public.position_analyses(id) ON DELETE CASCADE,
  resource_id UUID REFERENCES public.position_resources(id) ON DELETE SET NULL,
  resource_type TEXT NOT NULL DEFAULT 'malzeme',
  resource_code TEXT DEFAULT '',
  resource_name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'adet',
  quantity NUMERIC(16,6) NOT NULL DEFAULT 0,
  waste_rate NUMERIC(6,2) NOT NULL DEFAULT 0,
  unit_price NUMERIC(18,4) NOT NULL DEFAULT 0,
  total_amount NUMERIC(18,4) NOT NULL DEFAULT 0,
  source_price_date DATE,
  source_document_ref TEXT DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. OZEL POZLARIM TABLOSU
CREATE TABLE IF NOT EXISTS public.custom_positions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  position_library_id UUID REFERENCES public.position_library(id) ON DELETE SET NULL,
  company_poz_code TEXT NOT NULL,
  name TEXT NOT NULL,
  work_group TEXT NOT NULL DEFAULT 'İnşaat',
  sub_group TEXT DEFAULT '',
  unit TEXT NOT NULL DEFAULT 'm³',
  technical_spec TEXT DEFAULT '',
  price_method TEXT NOT NULL DEFAULT 'manuel'
    CHECK (price_method IN ('analiz', 'manuel', 'teklif', 'kopya')),
  unit_price NUMERIC(18,4) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'TRY',
  price_date DATE DEFAULT CURRENT_DATE,
  source_info TEXT DEFAULT '',
  supplier_name TEXT DEFAULT '',
  is_vat_included BOOLEAN NOT NULL DEFAULT false,
  kdv_rate NUMERIC(5,2) NOT NULL DEFAULT 20,
  is_published_to_company BOOLEAN NOT NULL DEFAULT false,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 12. POZ ESLESTIRME (OZEL POZ <-> RESMI POZ)
CREATE TABLE IF NOT EXISTS public.position_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  custom_position_id UUID NOT NULL REFERENCES public.position_library(id) ON DELETE CASCADE,
  official_position_id UUID NOT NULL REFERENCES public.position_library(id) ON DELETE CASCADE,
  match_type TEXT NOT NULL DEFAULT 'manuel'
    CHECK (match_type IN ('otomatik_oneri', 'manuel')),
  similarity_score NUMERIC(5,2) DEFAULT 0,
  scope_mismatch_note TEXT DEFAULT '',
  workflow_status TEXT NOT NULL DEFAULT 'oneri'
    CHECK (workflow_status IN ('oneri', 'teknik_kontrol', 'onaylandi', 'reddedildi')),
  has_source_change_alert BOOLEAN NOT NULL DEFAULT false,
  source_change_note TEXT DEFAULT '',
  checked_by TEXT DEFAULT '',
  approved_by TEXT DEFAULT '',
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(custom_position_id, official_position_id)
);

-- 13. ICE AKTARMA ONIZLEME / STAGING (GUNCELLEME MERKEZI)
CREATE TABLE IF NOT EXISTS public.position_import_staging (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  import_job_id UUID REFERENCES public.source_import_jobs(id) ON DELETE CASCADE,
  source_id UUID REFERENCES public.position_sources(id) ON DELETE SET NULL,
  publication_year INT DEFAULT 2026,
  publication_period TEXT DEFAULT 'yillik',
  poz_no TEXT NOT NULL,
  old_name TEXT DEFAULT '',
  new_name TEXT DEFAULT '',
  old_unit TEXT DEFAULT '',
  new_unit TEXT DEFAULT '',
  old_price NUMERIC(18,4),
  new_price NUMERIC(18,4),
  price_diff NUMERIC(18,4),
  work_group TEXT DEFAULT 'İnşaat',
  technical_spec TEXT DEFAULT '',
  change_type TEXT NOT NULL DEFAULT 'yeni'
    CHECK (change_type IN ('yeni', 'fiyat_degisti', 'aciklama_degisti', 'birim_degisti', 'analiz_degisti', 'silindi', 'degismedi', 'mukerrer')),
  confidence_score NUMERIC(5,2) DEFAULT 100,
  review_status TEXT NOT NULL DEFAULT 'bekliyor'
    CHECK (review_status IN ('bekliyor', 'onaylandi', 'reddedildi', 'uygulandi')),
  existing_position_id UUID REFERENCES public.position_library(id) ON DELETE SET NULL,
  raw_payload JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pos_staging_job ON public.position_import_staging(import_job_id, change_type);

-- 14. ICE AKTARMA HATALARI
CREATE TABLE IF NOT EXISTS public.position_import_errors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  import_job_id UUID REFERENCES public.source_import_jobs(id) ON DELETE CASCADE,
  source_id UUID REFERENCES public.position_sources(id) ON DELETE SET NULL,
  row_number INT,
  poz_no TEXT DEFAULT '',
  error_code TEXT NOT NULL DEFAULT 'FORMAT_ERROR',
  error_message TEXT NOT NULL,
  raw_row JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 15. POZ DEGISIKLIK / DENETIM GECMISI
CREATE TABLE IF NOT EXISTS public.position_change_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  position_id UUID REFERENCES public.position_library(id) ON DELETE SET NULL,
  source_id UUID REFERENCES public.position_sources(id) ON DELETE SET NULL,
  poz_no TEXT DEFAULT '',
  action TEXT NOT NULL,
  change_summary TEXT NOT NULL,
  old_value JSONB,
  new_value JSONB,
  changed_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 16. POZ DOKUMANLARI
CREATE TABLE IF NOT EXISTS public.position_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  position_id UUID NOT NULL REFERENCES public.position_library(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL DEFAULT 'teknik_sartname',
  title TEXT NOT NULL,
  file_name TEXT DEFAULT '',
  file_url TEXT DEFAULT '',
  uploaded_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 17. POZ KULLANIM GECMISI
CREATE TABLE IF NOT EXISTS public.position_usage_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  position_id UUID NOT NULL REFERENCES public.position_library(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  project_name TEXT DEFAULT '',
  module_name TEXT NOT NULL DEFAULT 'butce',
  budget_version_label TEXT DEFAULT '',
  used_qty NUMERIC(16,4) NOT NULL DEFAULT 0,
  used_unit_price NUMERIC(18,4) NOT NULL DEFAULT 0,
  used_date DATE DEFAULT CURRENT_DATE,
  approval_status TEXT DEFAULT 'taslak',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 18. RESMI KAYNAK TOHUM VERILERI (SABIT KOD YERINE DB TABLOSUNDA)
INSERT INTO public.position_sources (
  code, name, short_name, source_type, official_url, adapter_type,
  requires_license, license_note, connection_status
) VALUES
  (
    'CSB_YFK',
    'ÇŞİDB Yüksek Fen Kurulu Birim Fiyatları',
    'ÇŞİDB YFK',
    'resmi',
    'https://yfk.csb.gov.tr/birim-fiyatlar-100468',
    'web_check',
    false,
    'Resmî yayımlanan PDF/Excel listeleri üzerinden kontrol ve dosya aktarımı.',
    'bagli_degil'
  ),
  (
    'CSB_YFK_AYLIK',
    'ÇŞİDB Aylık Güncel Rayiç ve Birim Fiyat Listeleri',
    'YFK Aylık',
    'resmi',
    'https://yfk.csb.gov.tr/aylik-guncel-rayic-ve-birim-fiyat-listeleri-113351',
    'web_check',
    false,
    'Aylık yayımlanan güncel rayiç ve birim fiyat listeleri.',
    'bagli_degil'
  ),
  (
    'KGM',
    'Karayolları Genel Müdürlüğü Birim Fiyatları',
    'KGM',
    'resmi',
    'https://www.kgm.gov.tr/sayfalar/kgm/sitetr/baskanliklar/baskanliklarteknikarastirma/birimfiyatlar.aspx',
    'web_check',
    false,
    'KGM Teknik Araştırma Dairesi birim fiyat kitapları.',
    'bagli_degil'
  ),
  (
    'DSI',
    'Devlet Su İşleri Birim Fiyatları',
    'DSİ',
    'resmi',
    'https://www.dsi.gov.tr/Sayfa/Detay/738',
    'web_check',
    false,
    'DSİ Genel Müdürlüğü resmî birim fiyat listeleri.',
    'bagli_degil'
  ),
  (
    'TEDAS',
    'TEDAŞ Birim Fiyatları',
    'TEDAŞ',
    'resmi',
    'https://birimfiyat.tedas.gov.tr/',
    'file_upload',
    true,
    'Yalnızca uygun abonelik, lisans ve kullanım koşulları kapsamında içe aktarım yapılmalıdır.',
    'lisans_gerekiyor'
  )
ON CONFLICT (code) DO NOTHING;

-- 19. RLS VE GUVENLI ERISIM POLITIKALARI (MEVCUT private.has_active_access() MODELI)
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'position_sources',
    'source_connections',
    'source_publication_versions',
    'source_import_jobs',
    'source_documents',
    'position_resources',
    'position_analysis_items',
    'custom_positions',
    'position_mappings',
    'position_import_staging',
    'position_import_errors',
    'position_change_logs',
    'position_documents',
    'position_usage_history'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon;', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO authenticated;', t);

    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = t || '_select_active'
    ) THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING ((SELECT private.has_active_access()));', t || '_select_active', t);
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = t || '_insert_active'
    ) THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK ((SELECT private.has_active_access()));', t || '_insert_active', t);
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = t || '_update_active'
    ) THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING ((SELECT private.has_active_access())) WITH CHECK ((SELECT private.has_active_access()));', t || '_update_active', t);
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t AND policyname = t || '_delete_active'
    ) THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING ((SELECT private.has_active_access()));', t || '_delete_active', t);
    END IF;
  END LOOP;
END
$$;
