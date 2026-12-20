-- ============================================================================
-- ŞANTİYE ERP - SÖZLEŞME VE POZ YÖNETİMİ MODÜLÜ VERİTABANI ŞEMASI
-- Mevcut public.contracts, public.projects, public.hakedis_* tablolarını korur.
-- ============================================================================

-- 1. POZ KÜTÜPHANESİ (Tüm projelerde ortak kullanılabilir + proje özel)
CREATE TABLE IF NOT EXISTS public.position_library (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  poz_no TEXT NOT NULL,
  name TEXT NOT NULL,
  short_name TEXT DEFAULT '',
  main_group TEXT NOT NULL DEFAULT 'İnşaat',
  sub_group TEXT DEFAULT '',
  unit TEXT NOT NULL DEFAULT 'm²',
  poz_type TEXT NOT NULL DEFAULT 'standart', -- 'standart' | 'ozel'
  source_institution TEXT NOT NULL DEFAULT 'Firma Özel', -- 'Çevre Şehircilik', 'Karayolları', 'DSİ', 'Diğer Kamu', 'Firma Özel', 'Taşeron Özel', 'Serbest Piyasa'
  source_year INT NOT NULL DEFAULT 2026,
  source_document TEXT DEFAULT '',
  unit_price NUMERIC(18,4) NOT NULL DEFAULT 0,
  unit_cost NUMERIC(18,4) NOT NULL DEFAULT 0,
  overhead_rate NUMERIC(6,2) NOT NULL DEFAULT 10,
  profit_rate NUMERIC(6,2) NOT NULL DEFAULT 15,
  waste_rate NUMERIC(6,2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'TRY',
  kdv_rate NUMERIC(5,2) NOT NULL DEFAULT 20,
  technical_spec TEXT DEFAULT '',
  execution_terms TEXT DEFAULT '',
  included_works TEXT DEFAULT '',
  excluded_works TEXT DEFAULT '',
  materials_info TEXT DEFAULT '',
  labor_info TEXT DEFAULT '',
  machinery_info TEXT DEFAULT '',
  transport_info TEXT DEFAULT '',
  valid_from DATE DEFAULT CURRENT_DATE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(poz_no, source_year)
);

-- 2. POZ FİYAT VERSİYONLARI (Geçmiş yıl/dönem fiyatları)
CREATE TABLE IF NOT EXISTS public.position_price_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  position_id UUID NOT NULL REFERENCES public.position_library(id) ON DELETE CASCADE,
  price_year INT NOT NULL,
  effective_date DATE NOT NULL DEFAULT CURRENT_DATE,
  unit_price NUMERIC(18,4) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'TRY',
  source_note TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. POZ BİRİM FİYAT ANALİZLERİ
CREATE TABLE IF NOT EXISTS public.position_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  position_id UUID NOT NULL REFERENCES public.position_library(id) ON DELETE CASCADE,
  version_no INT NOT NULL DEFAULT 1,
  title TEXT NOT NULL DEFAULT 'Standart Analiz',
  direct_cost NUMERIC(18,4) NOT NULL DEFAULT 0,
  overhead_rate NUMERIC(6,2) NOT NULL DEFAULT 10,
  overhead_amount NUMERIC(18,4) NOT NULL DEFAULT 0,
  profit_rate NUMERIC(6,2) NOT NULL DEFAULT 15,
  profit_basis TEXT NOT NULL DEFAULT 'direct_plus_overhead', -- 'direct' | 'direct_plus_overhead'
  profit_amount NUMERIC(18,4) NOT NULL DEFAULT 0,
  calculated_unit_price NUMERIC(18,4) NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  is_current BOOLEAN NOT NULL DEFAULT true,
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. POZ ANALİZ KAYNAKLARI (Malzeme, İşçilik, Makine, Nakliye, Alt Analiz)
CREATE TABLE IF NOT EXISTS public.position_analysis_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  analysis_id UUID NOT NULL REFERENCES public.position_analyses(id) ON DELETE CASCADE,
  resource_type TEXT NOT NULL DEFAULT 'malzeme', -- 'malzeme' | 'iscilik' | 'makine' | 'nakliye' | 'alt_analiz' | 'diger'
  resource_code TEXT DEFAULT '',
  resource_name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'adet',
  quantity NUMERIC(18,4) NOT NULL DEFAULT 1,
  waste_rate NUMERIC(6,2) NOT NULL DEFAULT 0,
  unit_price NUMERIC(18,4) NOT NULL DEFAULT 0,
  total_amount NUMERIC(18,4) NOT NULL DEFAULT 0,
  sub_position_id UUID REFERENCES public.position_library(id) ON DELETE SET NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. KURUMSAL SÖZLEŞMELER (Mevcut contracts tablosunu bozmadan yeni kapsamlı yapı)
CREATE TABLE IF NOT EXISTS public.erp_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  contract_no TEXT NOT NULL,
  name TEXT NOT NULL,
  site_name TEXT DEFAULT '',
  employer_name TEXT DEFAULT '',
  contractor_name TEXT DEFAULT '',
  subcontractor_name TEXT DEFAULT '',
  tax_no TEXT DEFAULT '',
  tax_office TEXT DEFAULT '',
  authorized_person TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  contract_type TEXT NOT NULL DEFAULT 'birim_fiyat', -- 'birim_fiyat' | 'goturu_bedel' | 'karma' | 'saat_gun' | 'malzeme_tedarik'
  sector_type TEXT NOT NULL DEFAULT 'ozel', -- 'kamu' | 'ozel'
  currency TEXT NOT NULL DEFAULT 'TRY',
  initial_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  current_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  kdv_included BOOLEAN NOT NULL DEFAULT false,
  kdv_rate NUMERIC(5,2) NOT NULL DEFAULT 20,
  hakedis_period TEXT DEFAULT 'Aylık',
  payment_term_days INT DEFAULT 30,
  payment_method TEXT DEFAULT 'Havale / EFT',
  hakedis_day INT DEFAULT 25,
  approval_days INT DEFAULT 10,
  payment_days INT DEFAULT 15,
  work_increase_limit NUMERIC(6,2) DEFAULT 20,
  work_decrease_limit NUMERIC(6,2) DEFAULT 20,
  price_adjustment_enabled BOOLEAN NOT NULL DEFAULT false,
  price_adjustment_method TEXT DEFAULT '',
  contract_date DATE,
  site_delivery_date DATE,
  start_date DATE,
  planned_end_date DATE,
  actual_end_date DATE,
  subject TEXT DEFAULT '',
  scope TEXT DEFAULT '',
  contract_manager TEXT DEFAULT '',
  technical_office_manager TEXT DEFAULT '',
  project_manager TEXT DEFAULT '',
  description TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'taslak', -- 'taslak' | 'onay_bekliyor' | 'onaylandi' | 'aktif' | 'askida' | 'suresi_uzatildi' | 'tamamlandi' | 'feshedildi' | 'iptal'
  approval_status TEXT NOT NULL DEFAULT 'taslak', -- 'taslak' | 'teknik_onay' | 'pm_onay' | 'finans_onay' | 'yonetici_onay' | 'onaylandi' | 'reddedildi'
  current_version INT NOT NULL DEFAULT 1,
  -- Avans & Teminat özet alanları
  advance_enabled BOOLEAN NOT NULL DEFAULT false,
  advance_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  advance_rate NUMERIC(6,2) NOT NULL DEFAULT 0,
  advance_payment_date DATE,
  advance_deduction_method TEXT DEFAULT 'oransal',
  advance_deduction_rate NUMERIC(6,2) NOT NULL DEFAULT 0,
  advance_remaining NUMERIC(18,2) NOT NULL DEFAULT 0,
  cash_bond_rate NUMERIC(6,2) NOT NULL DEFAULT 0,
  performance_bond_rate NUMERIC(6,2) NOT NULL DEFAULT 0,
  bond_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  bond_type TEXT DEFAULT 'Teminat Mektubu',
  bond_letter_no TEXT DEFAULT '',
  bond_bank_name TEXT DEFAULT '',
  bond_start_date DATE,
  bond_end_date DATE,
  bond_return_terms TEXT DEFAULT '',
  bond_return_date DATE,
  -- Fiyat farkı temel ayarları
  price_diff_config JSONB DEFAULT '{}'::jsonb,
  -- İş programı özeti
  work_schedule JSONB DEFAULT '[]'::jsonb,
  -- Onay bilgileri
  approvals JSONB DEFAULT '{}'::jsonb,
  created_by TEXT DEFAULT '',
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(project_id, contract_no)
);

-- 6. SÖZLEŞME VERSİYONLARI
CREATE TABLE IF NOT EXISTS public.contract_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  version_no INT NOT NULL,
  reason TEXT DEFAULT '',
  amount_snapshot NUMERIC(18,2) NOT NULL DEFAULT 0,
  snapshot_data JSONB DEFAULT '{}'::jsonb,
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(contract_id, version_no)
);

-- 7. SÖZLEŞME VERGİ VE KESİNTİ KURALLARI
CREATE TABLE IF NOT EXISTS public.contract_deductions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  deduction_type TEXT NOT NULL, -- 'kdv' | 'kdv_tevkifat' | 'stopaj' | 'damga' | 'sgk' | 'teminat' | 'avans' | 'malzeme' | 'ceza' | 'diger'
  name TEXT NOT NULL,
  calc_method TEXT NOT NULL DEFAULT 'oran', -- 'oran' | 'sabit'
  rate NUMERIC(8,4) NOT NULL DEFAULT 0,
  fixed_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  basis TEXT NOT NULL DEFAULT 'hakedis_tutari', -- 'hakedis_tutari' | 'kdv_tutari' | 'kdv_dahil_tutar'
  calc_order INT NOT NULL DEFAULT 1,
  valid_from DATE,
  valid_to DATE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. SÖZLEŞME BELGELERİ
CREATE TABLE IF NOT EXISTS public.contract_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL DEFAULT 'sozlesme', -- 'sozlesme' | 'teknik_sartname' | 'idari_sartname' | 'birim_fiyat' | 'kesif' | 'is_programi' | 'teminat' | 'vergi' | 'diger'
  title TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_url TEXT DEFAULT '',
  file_size INT DEFAULT 0,
  uploaded_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. SÖZLEŞME POZLARI VE KEŞİF CETVELİ
CREATE TABLE IF NOT EXISTS public.contract_positions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  position_id UUID REFERENCES public.position_library(id) ON DELETE SET NULL,
  row_no INT NOT NULL DEFAULT 1,
  poz_no TEXT NOT NULL,
  name TEXT NOT NULL,
  work_group TEXT DEFAULT 'İnşaat',
  unit TEXT NOT NULL DEFAULT 'm²',
  contract_qty NUMERIC(18,4) NOT NULL DEFAULT 0,
  unit_price NUMERIC(18,4) NOT NULL DEFAULT 0,
  total_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  prev_approved_qty NUMERIC(18,4) NOT NULL DEFAULT 0,
  curr_period_qty NUMERIC(18,4) NOT NULL DEFAULT 0,
  curr_approved_qty NUMERIC(18,4) NOT NULL DEFAULT 0,
  draft_qty NUMERIC(18,4) NOT NULL DEFAULT 0,
  rejected_qty NUMERIC(18,4) NOT NULL DEFAULT 0,
  revision_status TEXT NOT NULL DEFAULT 'orijinal', -- 'orijinal' | 'revize' | 'yeni_poz'
  -- Mahal / İmalat bağlantısı
  block_name TEXT DEFAULT '',
  floor_name TEXT DEFAULT '',
  apartment_no TEXT DEFAULT '',
  mahal_name TEXT DEFAULT '',
  section_name TEXT DEFAULT '',
  site_area TEXT DEFAULT '',
  schedule_item TEXT DEFAULT '',
  location_breakdown JSONB DEFAULT '[]'::jsonb,
  technical_spec TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 10. GÖTÜRÜ BEDEL İŞ GRUPLARI VE PURSANTAJ
CREATE TABLE IF NOT EXISTS public.contract_pursantaj_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  work_group TEXT NOT NULL,
  description TEXT DEFAULT '',
  pursantaj_rate NUMERIC(6,2) NOT NULL DEFAULT 0,
  prev_progress_rate NUMERIC(6,2) NOT NULL DEFAULT 0,
  curr_progress_rate NUMERIC(6,2) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 11. ZEYİLNAME VE REVİZYONLAR
CREATE TABLE IF NOT EXISTS public.contract_amendments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  amendment_no TEXT NOT NULL,
  amendment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  amendment_type TEXT NOT NULL, -- 'yeni_poz' | 'miktar_artis' | 'miktar_azalis' | 'fiyat_degisiklik' | 'yeni_is_grubu' | 'bedel_artis' | 'bedel_azalis' | 'sure_uzatimi' | 'kapsam_degisiklik'
  description TEXT NOT NULL DEFAULT '',
  old_contract_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  amount_diff NUMERIC(18,2) NOT NULL DEFAULT 0,
  new_contract_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  extra_days INT DEFAULT 0,
  attachment_url TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'taslak', -- 'taslak' | 'onay_bekliyor' | 'onaylandi' | 'reddedildi'
  prepared_by TEXT DEFAULT '',
  approved_by TEXT DEFAULT '',
  approved_at TIMESTAMPTZ,
  created_version_no INT,
  items JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 12. FİYAT FARKI HESAPLAMALARI
CREATE TABLE IF NOT EXISTS public.contract_price_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  period_label TEXT NOT NULL,
  base_date DATE,
  current_date_val DATE,
  index_source TEXT NOT NULL DEFAULT 'TÜİK',
  base_index NUMERIC(14,4) NOT NULL DEFAULT 100,
  current_index NUMERIC(14,4) NOT NULL DEFAULT 100,
  weight_material NUMERIC(6,4) NOT NULL DEFAULT 0.5,
  weight_labor NUMERIC(6,4) NOT NULL DEFAULT 0.3,
  weight_machinery NUMERIC(6,4) NOT NULL DEFAULT 0.15,
  weight_other NUMERIC(6,4) NOT NULL DEFAULT 0.05,
  period_work_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  formula_type TEXT NOT NULL DEFAULT 'kamu_pn', -- 'kamu_pn' | 'ozel_oran'
  pn_coefficient NUMERIC(12,6) NOT NULL DEFAULT 1,
  adjustment_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 13. AVANS VE TEMİNAT HAREKETLERİ
CREATE TABLE IF NOT EXISTS public.contract_financial_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  movement_category TEXT NOT NULL, -- 'avans' | 'teminat'
  movement_type TEXT NOT NULL, -- 'odeme' | 'mahsup' | 'kesinti' | 'iade'
  movement_date DATE NOT NULL DEFAULT CURRENT_DATE,
  amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  hakedis_no TEXT DEFAULT '',
  description TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 14. DENETİM İZİ (AUDIT LOG)
CREATE TABLE IF NOT EXISTS public.contract_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL, -- 'contract' | 'position' | 'amendment' | 'analysis' | 'hakedis'
  entity_id UUID NOT NULL,
  action TEXT NOT NULL,
  changed_by TEXT DEFAULT '',
  old_value JSONB,
  new_value JSONB,
  description TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 15. MEVCUT HAKEDİŞ RAPORLARINA SÖZLEŞME BAĞLANTISI (Geriye dönük uyumlu)
ALTER TABLE public.hakedis_reports
  ADD COLUMN IF NOT EXISTS contract_id UUID REFERENCES public.erp_contracts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS contract_version INT DEFAULT 1,
  ADD COLUMN IF NOT EXISTS approval_status TEXT DEFAULT 'taslak',
  ADD COLUMN IF NOT EXISTS finance_transferred BOOLEAN DEFAULT false;

-- İndeksler
CREATE INDEX IF NOT EXISTS idx_erp_contracts_project ON public.erp_contracts(project_id);
CREATE INDEX IF NOT EXISTS idx_contract_positions_contract ON public.contract_positions(contract_id);
CREATE INDEX IF NOT EXISTS idx_contract_amendments_contract ON public.contract_amendments(contract_id);
CREATE INDEX IF NOT EXISTS idx_position_library_group ON public.position_library(main_group);
CREATE INDEX IF NOT EXISTS idx_contract_audit_entity ON public.contract_audit_logs(entity_type, entity_id);

-- Erişim izinleri (mevcut proje desenine uygun)
GRANT ALL ON public.position_library TO anon, authenticated;
GRANT ALL ON public.position_price_versions TO anon, authenticated;
GRANT ALL ON public.position_analyses TO anon, authenticated;
GRANT ALL ON public.position_analysis_resources TO anon, authenticated;
GRANT ALL ON public.erp_contracts TO anon, authenticated;
GRANT ALL ON public.contract_versions TO anon, authenticated;
GRANT ALL ON public.contract_deductions TO anon, authenticated;
GRANT ALL ON public.contract_documents TO anon, authenticated;
GRANT ALL ON public.contract_positions TO anon, authenticated;
GRANT ALL ON public.contract_pursantaj_items TO anon, authenticated;
GRANT ALL ON public.contract_amendments TO anon, authenticated;
GRANT ALL ON public.contract_price_adjustments TO anon, authenticated;
GRANT ALL ON public.contract_financial_movements TO anon, authenticated;
GRANT ALL ON public.contract_audit_logs TO anon, authenticated;
