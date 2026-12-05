-- Tüm 12 ERP modülü için tek ortak proje/maliyet merkezi kayıt tablosu
CREATE TABLE IF NOT EXISTS public.module_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  module_key TEXT NOT NULL,
  code TEXT,
  title TEXT NOT NULL,
  party_name TEXT,
  category TEXT,
  quantity NUMERIC(14,2) DEFAULT 1,
  unit TEXT DEFAULT 'Adet',
  amount NUMERIC(15,2) DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Taslak',
  record_date DATE DEFAULT CURRENT_DATE,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_module_records_proj_mod
  ON public.module_records(project_id, module_key);

GRANT ALL ON public.module_records TO anon, authenticated;
