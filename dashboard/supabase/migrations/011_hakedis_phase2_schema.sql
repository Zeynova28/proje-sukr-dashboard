-- ============================================================================
-- RAUMOPS HAKEDİŞ MODÜLÜ - İKİNCİ AŞAMA VERİTABANI ŞEMASI (011)
-- Mevcut tüm tabloları (projects, blocks, work_items, progress_entries,
-- erp_contracts, contract_positions, hakedis_*, materials, warehouses,
-- module_records, site_diaries) korur ve geriye dönük uyumlu şekilde genişletir.
-- ============================================================================

-- 1. SÖZLEŞMELERE İKİ YÖNLÜ TÜR (GELİR = İŞVEREN / GİDER = TAŞERON) EKLE
ALTER TABLE public.erp_contracts
  ADD COLUMN IF NOT EXISTS contract_direction TEXT NOT NULL DEFAULT 'gider'
    CHECK (contract_direction IN ('gelir', 'gider')),
  ADD COLUMN IF NOT EXISTS deduction_policy JSONB DEFAULT '{"allow_material_offset": true, "allow_labor_offset": true, "require_approval_for_offset": true}'::jsonb,
  ADD COLUMN IF NOT EXISTS retention_release_date DATE,
  ADD COLUMN IF NOT EXISTS warranty_months INT DEFAULT 12;

-- 2. HAKEDİŞ RAPORLARINA İKİ YÖNLÜ İŞLEM, FATURA, VADE VE FİNANS ALANLARI EKLE
ALTER TABLE public.hakedis_reports
  ADD COLUMN IF NOT EXISTS hakedis_direction TEXT NOT NULL DEFAULT 'gider'
    CHECK (hakedis_direction IN ('gelir', 'gider')),
  ADD COLUMN IF NOT EXISTS work_group TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS price_diff_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS extra_work_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS deduction_work_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS material_offset_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS labor_offset_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS penalty_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS other_tax_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gross_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS net_payable_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS invoice_no TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS invoice_date DATE,
  ADD COLUMN IF NOT EXISTS invoice_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS due_date DATE,
  ADD COLUMN IF NOT EXISTS collected_or_paid_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_payment_date DATE,
  ADD COLUMN IF NOT EXISTS accounting_ref TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS bank_account_ref TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS status_note TEXT DEFAULT '';

-- 3. METRAJ SATIRLARINA LOKASYON, EKSİLTME, ONAY, EKLER VE ÇİFT GİRİŞ ENGELİ EKLE
ALTER TABLE public.hakedis_metraj_rows
  ADD COLUMN IF NOT EXISTS measurement_type TEXT NOT NULL DEFAULT 'alan'
    CHECK (measurement_type IN ('adet', 'uzunluk', 'alan', 'hacim', 'agirlik', 'iscilik', 'yuzde', 'tutanak')),
  ADD COLUMN IF NOT EXISTS block_id UUID REFERENCES public.blocks(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS block_name TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS floor_name TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS mahal_name TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS poz_no TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS work_item_id UUID REFERENCES public.work_items(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS contract_position_id UUID REFERENCES public.contract_positions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_deduction BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS deduction_qty NUMERIC(14,3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS photo_url TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS document_url TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS prepared_by TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS checked_by TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS approved_by TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS approval_status TEXT NOT NULL DEFAULT 'taslak'
    CHECK (approval_status IN ('taslak', 'kontrol_edildi', 'onaylandi', 'reddedildi')),
  ADD COLUMN IF NOT EXISTS lock_key TEXT,
  ADD COLUMN IF NOT EXISTS hakedis_report_id UUID REFERENCES public.hakedis_reports(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_billed BOOLEAN NOT NULL DEFAULT false;

-- Aynı imalatın (lock_key) iki defa hakedişe girmesini engelleyen kısmi benzersiz indeks
CREATE UNIQUE INDEX IF NOT EXISTS uq_hakedis_metraj_lock_key
  ON public.hakedis_metraj_rows(project_id, lock_key)
  WHERE lock_key IS NOT NULL AND lock_key <> '';

-- 4. FATURA, KISMİ TAHSİLAT VE KISMİ ÖDEME KAYITLARI
CREATE TABLE IF NOT EXISTS public.hakedis_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  hakedis_report_id UUID REFERENCES public.hakedis_reports(id) ON DELETE CASCADE,
  contract_id UUID REFERENCES public.erp_contracts(id) ON DELETE SET NULL,
  direction TEXT NOT NULL CHECK (direction IN ('gelir', 'gider')),
  party_name TEXT DEFAULT '',
  invoice_no TEXT DEFAULT '',
  invoice_date DATE,
  payment_type TEXT NOT NULL DEFAULT 'kismi'
    CHECK (payment_type IN ('tahsilat', 'odeme', 'kismi', 'avans', 'mahsup', 'iade')),
  payment_method TEXT NOT NULL DEFAULT 'Havale / EFT',
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE,
  amount NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  bank_ref TEXT DEFAULT '',
  accounting_voucher_no TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hakedis_payments_proj_dir
  ON public.hakedis_payments(project_id, direction);
CREATE INDEX IF NOT EXISTS idx_hakedis_payments_report
  ON public.hakedis_payments(hakedis_report_id);

-- 5. DEPO -> TAŞERON MALZEME ÇIKIŞ VE MAHSUP ÖNERİLERİ
CREATE TABLE IF NOT EXISTS public.subcontractor_material_issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  contract_id UUID REFERENCES public.erp_contracts(id) ON DELETE SET NULL,
  warehouse_id UUID REFERENCES public.warehouses(id) ON DELETE SET NULL,
  material_id UUID REFERENCES public.materials(id) ON DELETE SET NULL,
  material_name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'adet',
  issued_qty NUMERIC(16,4) NOT NULL DEFAULT 0 CHECK (issued_qty >= 0),
  returned_qty NUMERIC(16,4) NOT NULL DEFAULT 0 CHECK (returned_qty >= 0),
  unit_cost NUMERIC(18,4) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  received_by TEXT DEFAULT '',
  subcontractor_name TEXT NOT NULL DEFAULT '',
  work_group TEXT DEFAULT '',
  poz_no TEXT DEFAULT '',
  offset_status TEXT NOT NULL DEFAULT 'bekliyor'
    CHECK (offset_status IN ('bekliyor', 'oneri', 'onaylandi', 'mahsup_edildi', 'reddedildi', 'iade')),
  applied_hakedis_id UUID REFERENCES public.hakedis_reports(id) ON DELETE SET NULL,
  contract_clause_verified BOOLEAN NOT NULL DEFAULT false,
  approved_by TEXT DEFAULT '',
  approved_at TIMESTAMPTZ,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sub_mat_issues_proj
  ON public.subcontractor_material_issues(project_id, contract_id);

-- 6. PROJE GERÇEKLEŞEN MALİYET GİRDİLERİ (GELİR-GİDER / KÂRLILIK ANALİZİ)
-- KDV hariç faaliyet maliyeti esasını korur.
CREATE TABLE IF NOT EXISTS public.project_cost_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  contract_id UUID REFERENCES public.erp_contracts(id) ON DELETE SET NULL,
  cost_category TEXT NOT NULL CHECK (
    cost_category IN (
      'malzeme_satin_alma',
      'malzeme_depo',
      'iscilik',
      'makine',
      'nakliye',
      'pompa_ekipman',
      'santiye_genel',
      'taseron',
      'diger'
    )
  ),
  work_group TEXT DEFAULT '',
  poz_no TEXT DEFAULT '',
  description TEXT NOT NULL,
  quantity NUMERIC(16,4) NOT NULL DEFAULT 1,
  unit TEXT DEFAULT 'adet',
  unit_cost_excl_vat NUMERIC(18,4) NOT NULL DEFAULT 0,
  amount_excl_vat NUMERIC(18,2) NOT NULL DEFAULT 0,
  vat_rate NUMERIC(5,2) NOT NULL DEFAULT 20,
  vat_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  is_vat_deductible BOOLEAN NOT NULL DEFAULT true,
  budget_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  party_name TEXT DEFAULT '',
  document_no TEXT DEFAULT '',
  source_module TEXT DEFAULT 'manuel',
  notes TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_proj_cost_entries_proj_cat
  ON public.project_cost_entries(project_id, cost_category);

-- 7. KESİN HESAP VE KABUL SÜREÇLERİ
CREATE TABLE IF NOT EXISTS public.contract_final_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  contract_id UUID NOT NULL REFERENCES public.erp_contracts(id) ON DELETE CASCADE,
  direction TEXT NOT NULL DEFAULT 'gider' CHECK (direction IN ('gelir', 'gider')),
  stage TEXT NOT NULL DEFAULT 'hazirlik' CHECK (
    stage IN (
      'hazirlik',
      'gecici_kabul',
      'eksik_kusurlu',
      'is_tamamlama',
      'kesin_hesap',
      'son_hakedis',
      'kesin_kabul',
      'garanti_suresi',
      'teminat_iadesi',
      'kapatildi'
    )
  ),
  provisional_acceptance_date DATE,
  defects_deadline DATE,
  defects_list JSONB DEFAULT '[]'::jsonb, -- [{title, block, severity, status, cost_estimate, resolved_at}]
  completion_date DATE,
  final_account_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  final_hakedis_no TEXT DEFAULT '',
  final_hakedis_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  remaining_receivable NUMERIC(18,2) NOT NULL DEFAULT 0,
  remaining_payable NUMERIC(18,2) NOT NULL DEFAULT 0,
  final_acceptance_date DATE,
  warranty_start_date DATE,
  warranty_end_date DATE,
  collateral_held_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  collateral_refunded_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
  collateral_refund_date DATE,
  closed_at TIMESTAMPTZ,
  closed_by TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(contract_id)
);

-- 8. PUANTAJ & İŞÇİLİK ÖZETİ (İK/PUANTAJ ENTEGRASYONU)
CREATE TABLE IF NOT EXISTS public.hakedis_labor_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  contract_id UUID REFERENCES public.erp_contracts(id) ON DELETE SET NULL,
  log_date DATE NOT NULL DEFAULT CURRENT_DATE,
  work_group TEXT DEFAULT '',
  poz_no TEXT DEFAULT '',
  worker_type TEXT NOT NULL DEFAULT 'kendi' CHECK (worker_type IN ('kendi', 'taseron')),
  subcontractor_name TEXT DEFAULT '',
  worker_count INT NOT NULL DEFAULT 0,
  regular_hours NUMERIC(10,2) NOT NULL DEFAULT 0,
  overtime_hours NUMERIC(10,2) NOT NULL DEFAULT 0,
  daily_cost_excl_vat NUMERIC(18,2) NOT NULL DEFAULT 0,
  planned_worker_count INT NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- İzinler (mevcut proje deseniyle uyumlu)
GRANT ALL ON public.hakedis_payments TO anon, authenticated;
GRANT ALL ON public.subcontractor_material_issues TO anon, authenticated;
GRANT ALL ON public.project_cost_entries TO anon, authenticated;
GRANT ALL ON public.contract_final_accounts TO anon, authenticated;
GRANT ALL ON public.hakedis_labor_logs TO anon, authenticated;
