-- ============================================================================
-- RAUMOPS - BÜTÇE VE MALİYET İLİŞKİ GÜNCELLEMESİ (013)
-- Benzersiz poz ID, proje ID, sözleşme ID, blok ID, maliyet türü ve kaynak kayıt ID
-- alanlarını mevcut budget_positions ve budget_cost_entries tablolarına ekler.
-- ============================================================================

-- 1. budget_positions tablosuna sözleşme ilişkisi (erp_contracts) ekle
ALTER TABLE public.budget_positions
  ADD COLUMN IF NOT EXISTS contract_id UUID REFERENCES public.erp_contracts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_budget_positions_contract
  ON public.budget_positions(contract_id)
  WHERE contract_id IS NOT NULL;

-- 2. budget_cost_entries tablosuna tam izlenebilirlik alanlarını ekle
ALTER TABLE public.budget_cost_entries
  ADD COLUMN IF NOT EXISTS company_name TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS contract_id UUID REFERENCES public.erp_contracts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS block_id UUID REFERENCES public.blocks(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cost_type TEXT DEFAULT 'dogrudan'
    CHECK (cost_type IN ('dogrudan', 'malzeme', 'iscilik', 'taseron', 'makine', 'nakliye', 'genel_gider', 'diger')),
  ADD COLUMN IF NOT EXISTS source_record_id UUID;

CREATE INDEX IF NOT EXISTS idx_budget_cost_entries_contract
  ON public.budget_cost_entries(contract_id)
  WHERE contract_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_budget_cost_entries_source_rec
  ON public.budget_cost_entries(source_module, source_record_id)
  WHERE source_record_id IS NOT NULL;

-- 3. Çift sayımı veritabanı seviyesinde de engellemek için unique index
CREATE UNIQUE INDEX IF NOT EXISTS idx_budget_cost_entries_unique_source
  ON public.budget_cost_entries(project_id, source_module, source_record_id, financial_stage)
  WHERE source_record_id IS NOT NULL;
